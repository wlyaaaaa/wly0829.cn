"""稳定画面扫描，包含横排卡片内容失衡；只读预览规则和用法见 docs/publish-and-scan.md。"""
import argparse, functools, hashlib, http.server, importlib.util, json, os, re, subprocess, sys, tempfile, threading, time
import urllib3
from collections import Counter, deque
from concurrent.futures import Future, ThreadPoolExecutor
from contextlib import ExitStack, nullcontext
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urljoin, urlsplit
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / 'scripts'))
import oss_origins
import live_detail_samples as details
from page_checks import issue, write_checks
BASELINE_POLICY = hashlib.sha256((HERE.parents[1] / "scripts/site_public_words.py").read_bytes()).hexdigest()
from site_public_words import scan_baseline as scan_sensitive_baseline
UPSTREAMS = {"mcp": "https://mcp.wly0829.cn", "live": "https://live.wly0829.cn", "oss": oss_origins.configured_base()}
UPSTREAMS.update({f"oss-{bucket}-{i}": origin for bucket in oss_origins.BUCKETS for i, origin in enumerate(
    oss_origins.aliases('https://'+bucket+'.cn-shanghai.oss.aliyuncs.com')) if origin != UPSTREAMS['oss']})
VIEWPORTS = ((1536, 860), (390, 844))
RETRY_NETWORK_ERRORS = ("ERR_NO_BUFFER_SPACE", "ERR_ABORTED", "ERR_CONNECTION_RESET")
def read_json(path): return json.loads(Path(path).read_text(encoding="utf-8-sig"))
def file_inventory(root):
    hashes = {}
    for file in sorted(f for f in root.rglob("*") if f.is_file()):
        with file.open("rb") as stream: hashes[file.relative_to(root).as_posix()] = hashlib.file_digest(stream, "sha256").hexdigest()
    return hashes
def route_name(path):
    value = "/" + str(path).replace("\\", "/").lstrip("/")
    return value[:-10] if value.endswith("index.html") else value
def published_manifest():
    spec = importlib.util.spec_from_file_location("glance_retention", HERE.parents[1] / "scripts/oss-retention.py")
    retention = importlib.util.module_from_spec(spec); spec.loader.exec_module(retention)
    path = retention.shared() / "published.json"
    return read_json(path)["manifest"] if path.is_file() else None

def select_pages(dist, mode, hashes, previous, allow_missing=False):
    if mode == "published-diff":
        published = published_manifest()
        if published is None:
            print("扫描范围：无已发布记录，回退 changed", flush=True); mode = "changed"
        else:
            previous = {route_name(rel): row["sha256"] for rel, row in published["files"].items() if rel.endswith(".html")}
            if (dist / "release-manifest.json").is_file():
                from publish_site import font_only_html_change, previous_roots
                current, roots, cache = read_json(dist / "release-manifest.json"), previous_roots(), {}
                for rel in published["files"]:
                    route = route_name(rel)
                    if (rel.endswith(".html") and route in hashes and previous[route] != hashes[route]
                            and font_only_html_change(rel, dist, published, current, roots, cache)):
                        previous[route] = hashes[route]
            mode = "changed"
    if mode == "all": selected = list(hashes)
    elif mode == "changed": selected = [r for r, h in hashes.items() if previous.get(r) != h]
    else: selected = [route_name(x.strip()) for x in mode.split(",") if x.strip()]
    missing = set(selected) - hashes.keys()
    if missing and not allow_missing: raise ValueError(f"成品缺少页面：{sorted(missing)}")
    # 跳转页的显示效果由落地页覆盖。
    return sorted(set(selected) - {"/cv/", "/cv/live/", "/system/"})

def successful_routes(selected, rows, unchanged=True):
    expected = {f"{w}x{h}" for w, h in VIEWPORTS}
    return {r for r in selected if unchanged
            and {row["viewport"] for row in rows if row["page"] == r} == expected
            and all(not row["failures"] for row in rows if row["page"] == r)}

def page_checks(selected, rows, unchanged=True, missing=()):
    complete = successful_routes(selected, rows, unchanged)
    results = []
    for route in selected:
        views = [row for row in rows if row["page"] == route]
        errors = [issue(item["category"], item.get("screen"), item["message"],
                        viewport=row["viewport"], **{k: v for k, v in item.items() if k not in {"category", "screen", "message", "viewport"}})
                  for row in views for item in row["failures"]]
        if route in missing: errors.append(issue("missing_output", None, "成品缺少页面：" + route))
        elif route not in complete and not errors:
            errors.append(issue("scan_incomplete", None, "扫描期间成品改变" if not unchanged else "未完成所有视口扫描"))
        warnings = [issue(item["category"], item.get("screen"), item["message"], viewport=row["viewport"], **{k: v for k, v in item.items() if k not in {"category", "screen", "message", "viewport"}})
                    for row in views for item in row["hints"]]
        results.append(dict(page=route, passed=not errors, errors=errors, warnings=warnings))
    return results

def scan_baseline(result):
    inputs = result.get("input_html_sha256", result.get("html_sha256", {}))
    previous = {r: h for r, h in inputs.items() if result.get("html_sha256", {}).get(r) == h}
    selected = set(result.get("selected_routes", []))
    complete = successful_routes(selected, result.get("pages", []), result.get("dist_files_unchanged", True))
    failed = {item.get("page") for item in result.get("failures", [])}
    return {r: h for r, h in previous.items() if (r not in selected or r in complete) and r not in failed}

def retryable_transport(row):
    failures = row["failures"]
    return bool(failures) and all(item.get("category") == "transport" for item in failures) and any(
        item.get("response_kind") == "proxy_transport" or any(code in item.get("message", "") for code in RETRY_NETWORK_ERRORS) for item in failures)

def original_url(url):
    parts = urlsplit(url)
    for key, host in UPSTREAMS.items():
        prefix = "/__proxy/" + key + "/"
        if parts.path.startswith(prefix): return host + parts.path[len(prefix) - 1:] + ("?" + parts.query if parts.query else "")
    return url

def classify_images(items, proxy_results):
    for item in items:
        if item.get("category") != "image": continue
        urls = item.get("imageSources") or [item.get("currentSrc") or item.get("src") or ""]
        evidence = [proxy_results.get(original_url(url), {}) for url in urls]
        if all(url and result.get("kind") == "transport" for url, result in zip(urls, evidence)):
            item.update(category="transport", response_kind="proxy_transport", proxy=evidence)
    return items

def make_server(dist, out, port=0, manifest=None, live_cache_ttl=120):
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Preview, directory=str(dist)))
    server.daemon_threads = True
    cache = Path(out).resolve() / "oss-cache"
    if any(cache.is_relative_to(root.resolve()) for root in (Path(dist), HERE.parents[1])):
        cache = Path(tempfile.gettempdir()) / "wly-scan-glance" / hashlib.sha256(str(Path(dist).resolve()).encode()).hexdigest()
    server.oss_cache = cache; server.oss_cache.mkdir(parents=True, exist_ok=True)
    server.oss_locks = {}; server.proxy_results = {}; server.proxy_stats = Counter(); server.proxy_disconnects = []
    server.upstream_pool = urllib3.PoolManager(maxsize=12, block=True)
    server.live_pool = urllib3.PoolManager(maxsize=4, block=True, timeout=urllib3.Timeout(connect=5, read=24, total=28),
        retries=urllib3.Retry(total=1, connect=1, read=0, status=0, redirect=0, other=1))
    server.live_cache_ttl = live_cache_ttl
    server.live_cache, server.inflight, server.cache_lock = {}, {}, threading.Lock()
    objects = (manifest or {}).get("oss", {}).get("objects", {})
    server.local_objects = {row["url"]: Path(dist) / rel for rel, row in objects.items() if (Path(dist) / rel).is_file()}
    server.object_hashes = {row["url"]: row["sha256"] for row in objects.values() if row.get("sha256")}
    server.base = f"http://127.0.0.1:{server.server_port}"
    return server

class Preview(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *args): pass
    def handle(self):
        try: super().handle()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError) as error:
            self.server.proxy_stats["client_disconnects"] += 1
            self.server.proxy_disconnects.append({"url": getattr(self, "path", ""), "error": type(error).__name__,
                "stage": "idle_read" if getattr(self, "reply_complete", False) else "response_write", "winerror": getattr(error, "winerror", None)})
            self.close_connection = True
    def upstream(self, url, headers, head):
        s = self.server
        if head or "Range" in headers or not is_live(url):
            return self.fetch(url, headers, head)
        def read_live():
            status, info, raw = self.fetch(url, headers, head)
            if status == 200 and urlsplit(url).path.startswith(("/computer-access/live/v1/", "/__live/")):
                try:
                    value = json.loads(raw.decode("utf-8"), parse_constant=reject_constant)
                    if not isinstance(value, (dict, list)):
                        raise ValueError
                except (ValueError, RecursionError):
                    return 502, {**info, "X-Glance-Object-Error": "invalid_live_json"}, b""
            return status, info, raw
        if not s.live_cache_ttl:
            return read_live()
        with s.cache_lock:
            expires, cached = s.live_cache.get(url, (0, None))
            if expires > time.monotonic():
                s.proxy_stats["live_cache_hits"] += 1
                return cached
            pending = s.inflight.get(url)
            if pending is None: s.inflight[url] = flight = Future()
        if pending is not None: return pending.result()
        try:
            result = read_live()
            if result[0] == 200:
                with s.cache_lock: s.live_cache[url] = time.monotonic() + s.live_cache_ttl, result
            flight.set_result(result)
            return result
        except BaseException as error:
            flight.set_exception(error)
            raise
        finally:
            with s.cache_lock: del s.inflight[url]
    def fetch(self, url, headers, head):
        canonical = url.split("?", 1)[0]
        objects = self.server.local_objects; local = objects.get(url) or objects.get(canonical)
        expected = self.server.object_hashes.get(url) or self.server.object_hashes.get(canonical)
        if local and local.is_file():
            self.server.proxy_stats["local_objects"] += 1
            raw = local.read_bytes()
            if expected and hashlib.sha256(raw).hexdigest() != expected:
                return 502, {"X-Glance-Object-Error": "sha256_mismatch"}, b""
            return 200, {"Content-Type": self.guess_type(str(local)), "X-Glance-Local-Object": "1"}, raw
        cacheable = not head and any(canonical.startswith(origin + "/releases/") for key, origin in UPSTREAMS.items() if key.startswith('oss'))
        key = hashlib.sha256((canonical + "\n" + (expected or "") + "\n" + headers.get("Range", "")).encode()).hexdigest() if cacheable else None
        lock = self.server.oss_locks.setdefault(key, threading.Lock()) if key else threading.Lock()
        with lock:
            file = self.server.oss_cache / key if key else None
            meta = file.with_suffix(".json") if file else None
            if meta and meta.is_file():
                try:
                    saved = read_json(meta); raw = file.read_bytes(); digest = hashlib.sha256(raw).hexdigest()
                    if digest == saved["sha256"] and (not expected or headers.get("Range") or digest == expected):
                        self.server.proxy_stats["cache_hits"] += 1
                        return saved["status"], saved["headers"], raw
                except (OSError, ValueError, KeyError): pass
            started = time.monotonic()
            try:
                if is_live(url):
                    response = self.server.live_pool.request("HEAD" if head else "GET", url, headers=headers,
                                                             pool_timeout=28, preload_content=True, redirect=False)
                else:
                    response = self.server.upstream_pool.request("HEAD" if head else "GET", url, headers=headers,
                        timeout=urllib3.Timeout(connect=3, read=10, total=15), pool_timeout=12, preload_content=True,
                        retries=urllib3.Retry(total=2, connect=2, read=2, status=0, redirect=0, other=2), redirect=False)
                raw = response.data
            except urllib3.exceptions.HTTPError as error:
                self.server.proxy_stats["upstream_transport"] += 1
                return 502, {"Content-Type": "text/plain", "X-Glance-Proxy-Error": type(error).__name__,
                             "X-Glance-Upstream-Seconds": str(round(time.monotonic() - started, 3))}, b""
            self.server.proxy_stats["upstream_requests"] += 1
            self.server.proxy_stats["upstream_retries"] += len(response.retries.history)
            info = {k: response.headers[k] for k in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges") if k in response.headers}
            info["X-Glance-Upstream-Status"] = str(response.status)
            info["X-Glance-Upstream-Seconds"] = str(round(time.monotonic() - started, 3))
            digest = hashlib.sha256(raw).hexdigest()
            if not head and response.status == 200 and expected and digest != expected:
                return 502, {"X-Glance-Object-Error": "sha256_mismatch"}, b""
            if file and response.status in (200, 206):
                staged = file.with_suffix(f".{time.time_ns()}.tmp"); staged.write_bytes(raw); staged.replace(file)
                staged = meta.with_suffix(f".{time.time_ns()}.tmp")
                staged.write_text(json.dumps({"status": response.status, "headers": info, "sha256": digest}), encoding="utf-8"); staged.replace(meta)
            return response.status, info, raw
    def rewrite(self, body, ctype):
        if any(t in ctype for t in ("text/", "javascript", "json", "svg")):
            text = body.decode("utf-8", "surrogateescape")
            for key, upstream in UPSTREAMS.items(): text = text.replace(upstream, self.server.base + "/__proxy/" + key)
            for host in ("https://www.wly0829.cn", "https://wly0829.cn"): text = text.replace(host, self.server.base)
            body = text.encode("utf-8", "surrogateescape")
        return body
    def headers_out(self, status, ctype, length, extra=None):
        self.send_response(status)
        headers = {"Content-Type": ctype, "Content-Length": str(length), "Cache-Control": "no-store",
                   "Access-Control-Allow-Origin": self.headers.get("Origin", "*"), "Access-Control-Allow-Credentials": "true"}
        for key, value in (headers | (extra or {})).items(): self.send_header(key, value)
        self.end_headers()
    def do_OPTIONS(self):
        self.headers_out(204, "text/plain", 0, {"Access-Control-Allow-Methods": "GET, HEAD",
            "Access-Control-Allow-Headers": self.headers.get("Access-Control-Request-Headers", "Content-Type")})
    def refuse(self): self.send_error(405, "Read-only preview: GET/HEAD only")
    do_POST = do_PUT = do_PATCH = do_DELETE = refuse
    def do_GET(self):
        self.reply_complete = False
        head = self.command == "HEAD"; upstream = None
        if self.path.startswith("/__status"): upstream = UPSTREAMS["mcp"] + "/computer-access/api/status" + self.path[len("/__status"):]
        # 新实况在非正式域名下读 /__live/<资源>（和 preview_site.py 一样），这里转给正式实况接口
        if self.path.startswith("/__live/"): upstream = UPSTREAMS["live"] + "/computer-access/live/v1/" + self.path[len("/__live/"):]
        for key, host in UPSTREAMS.items():
            prefix = "/__proxy/" + key
            if self.path.startswith(prefix + "/"): upstream = host + self.path[len(prefix):]
        if upstream:
            headers = {"Origin": "https://wly0829.cn", "Referer": "https://wly0829.cn/", "User-Agent": "wly-local-preview", "Accept": self.headers.get("Accept", "*/*")}
            # urllib3 decodes the live JSON before rewrite; media ranges and HEAD keep their byte semantics.
            if not head and not self.headers.get("Range") and any(upstream.startswith(UPSTREAMS[key] + "/") for key in ("mcp", "live")):
                headers["Accept-Encoding"] = "gzip"
            if self.headers.get("Range"): headers["Range"] = self.headers["Range"]
            status, info, raw = self.upstream(upstream, headers, head)
            self.server.proxy_results[upstream] = {"status": status, "kind": "transport" if info.get("X-Glance-Proxy-Error") else "object_error" if info.get("X-Glance-Object-Error") else "http", "error": info.get("X-Glance-Proxy-Error") or info.get("X-Glance-Object-Error")}
            ctype = info.get("Content-Type", "application/octet-stream"); body = self.rewrite(raw, ctype)
            length = int(info.get("Content-Length", 0)) if head and not info.get("X-Glance-Local-Object") else len(body)
            extra = {key: value for key, value in info.items() if key not in ("Content-Type", "Content-Length")}
            self.headers_out(status, ctype, length, extra)
        else:
            target = Path(self.translate_path(self.path))
            if target.is_dir(): target /= "index.html"
            if not target.is_file(): return super().do_HEAD() if head else super().do_GET()
            ctype = self.guess_type(str(target)); body = self.rewrite(target.read_bytes(), ctype)
            self.headers_out(200, ctype, len(body))
        if not head: self.wfile.write(body)
        self.reply_complete = True
    do_HEAD = do_GET
def is_live(url):
    parts = urlsplit(url)
    return (parts.hostname in ("mcp.wly0829.cn", "live.wly0829.cn")
            or url.startswith(UPSTREAMS["live"] + "/computer-access/live/v1/")
            or parts.path.startswith(("/__status", "/__live/", "/__proxy/mcp/", "/__proxy/live/")))

def reject_constant(value):
    raise ValueError(value)

def transient_live(item):
    if (item.get("http_status") not in (502, 503) or item.get("request_method") != "GET"
            or item.get("resource_type") not in ("fetch", "xhr")
            or item.get("response_kind") not in ("http", "proxy_transport")):
        return False
    url = item.get("request_url", "")
    parts = urlsplit(url)
    if parts.hostname in ("127.0.0.1", "localhost"):
        if parts.path == "/__status" or parts.path.startswith("/__live/"): return True
        parts = urlsplit(original_url(url))
    return (parts.hostname in ("mcp.wly0829.cn", "live.wly0829.cn")
            and (parts.path == "/computer-access/api/status" or parts.path.startswith("/computer-access/live/v1/")))

def gate_live(row, static):
    for item in row["live_unavailable"]:
        if static and transient_live(item):
            item.update(non_blocking=True, reason="非本次改动引起")
            row["hints"].append(item)
        else:
            row["failures"].append(item)

def finding(category, message, selector="html", rect=None):
    return {"category": category, "message": message, "selector": selector, "rect": rect}
def settle(page, activity, pending, all_images=False):
    page.evaluate("""async (allImages) => {
      const images = [...document.images].filter(i => {
        const r = i.getBoundingClientRect();
        return i.getAttribute('src') && i.getClientRects().length > 0 && r.width > 0 && r.height > 0
          && (allImages || r.bottom > 0 && r.top < innerHeight) && r.right > 0 && r.left < innerWidth;
      });
      if (allImages) for (const i of images) i.loading = 'eager';
      const ready = Promise.all([document.fonts.ready, ...images.map(i => i.complete ? null : new Promise(r => {i.addEventListener('load',r,{once:true});i.addEventListener('error',r,{once:true});}))]);
      await Promise.race([ready,new Promise((_, reject)=>setTimeout(()=>reject(new Error('字体或图片未完成')),20000))]);
    }""", all_images)
    deadline = time.monotonic() + 30
    while pending or time.monotonic() - activity[0] < 1:
        if time.monotonic() > deadline: raise TimeoutError("网络未静默 1 秒")
        page.wait_for_timeout(100)
def wait_meta_refresh(page, base, evidence=None):
    if evidence is None: evidence = []
    for _ in range(4):
        contents = page.eval_on_selector_all('meta[http-equiv]', "ms => ms.filter(m => m.httpEquiv.toLowerCase() === 'refresh').map(m => m.content)")
        if not contents: return evidence
        content = contents[0]
        match = re.fullmatch(r'\s*(\d+(?:\.\d+)?)\s*;\s*url\s*=\s*(.*?)\s*', content, re.I)
        if not match: raise RuntimeError('无法识别 meta refresh 声明：' + content)
        target = urljoin(page.url, match[2].strip('"\''))
        destination, origin = urlsplit(target), urlsplit(base)
        if (destination.scheme, destination.netloc) != (origin.scheme, origin.netloc) or destination.path.startswith('/__proxy/'):
            page.route(target, lambda request: request.abort())
            raise RuntimeError('不跟随非本机页面的 meta refresh：' + target)
        before = page.url
        evidence.append({'from': before, 'declared_target': target, 'declared_seconds': float(match[1])})
        page.wait_for_url(target, wait_until='load', timeout=30000)
        evidence[-1]['to'] = page.url
    raise RuntimeError('meta refresh 跳转超过 4 层')


def classify_alias_leaves(row):
    sources = {urlsplit(nav['from']).path for nav in row.get('navigation', []) if nav.get('to') and nav['to'] != nav['from']}
    for item in list(row['failures']):
        parts = urlsplit(original_url(item.get('request_url', ''))); query = parse_qs(parts.query)
        if (item.get('request_failure') == 'net::ERR_ABORTED' and item.get('request_method') == 'GET'
                and parts.path == '/_v.gif' and query.get('x-event') == ['leave'] and query.get('x-p', [None])[0] in sources):
            row.setdefault('navigation_diagnostics', []).append(item)
            row['failures'].remove(item)


def scan_context(chromium, profile, chrome, width, height):
    return chromium.launch_persistent_context(str(profile), executable_path=chrome, headless=True,
        viewport={"width": width, "height": height}, device_scale_factor=1,
        is_mobile=width == 390, has_touch=width == 390, reduced_motion="reduce", service_workers="block")


def scan_worker(worker, jobs, args, base, scratch, config, link_items, proxy_results=None, live_lock=None, save=None):
    from playwright.sync_api import sync_playwright
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    results = []; script = (HERE / "scan_glance_dom.js").read_text(encoding="utf-8")
    with sync_playwright() as pw, ExitStack() as active_route:
        contexts = {}
        listings = getattr(args, "detail_links", {})
        queue = deque((r, w, h, None, None) for r, w, h in jobs)
        while queue:
            route, width, height, bare, choices = queue.popleft()
            target = bare["sample"] if bare else quote(route, safe="/")
            if (width, height) not in contexts:
                context = scan_context(pw.chromium, scratch / f"chrome-{worker}-{width}", args.chrome, width, height)
                context.set_default_timeout(30000)
                if hasattr(context, "add_cookies"):
                    context.add_cookies([dict(name="wly-preview-view", value="public", domain=urlsplit(base).hostname, path="/guides/")])
                context.add_init_script("try { sessionStorage.setItem('wly-live-view','public'); localStorage.setItem('wly-site-self','1'); } catch {}")
                context.route("**/*", lambda route: route.continue_() if route.request.method in ("GET", "HEAD", "OPTIONS") else route.abort())
                contexts[width, height] = context
            browser = contexts[width, height]
            attempts = []
            for attempt in range(2):
                page = browser.new_page()
                row = {"page": route, "viewport": f"{width}x{height}", "failures": [], "hints": [], "live_unavailable": [], "seconds": {}}
                mark = [time.monotonic()]
                def tick(label):
                    now = time.monotonic(); row["seconds"][label] = round(now - mark[0], 3); mark[0] = now
                activity = [time.monotonic()]; pending = set(); resource_errors = {}; interrupted = set()
                def request(req):
                    # 同一读口报 502/503 后，静态版不再等其后台重试静默；响应和错误仍逐项记录。
                    if (req.url, req.method, req.resource_type) not in interrupted:
                        pending.add(req); activity[0] = time.monotonic()
                def finished(req):
                    if req in pending:
                        pending.remove(req); activity[0] = time.monotonic()
                def response(res):
                    if res.status == 202 and is_live(res.url): row["live_pending"] = True
                    error = res.headers.get("x-glance-proxy-error")
                    object_error = res.headers.get("x-glance-object-error")
                    resource_errors[original_url(res.url)] = {"kind": "transport" if error else "object_error" if object_error else "http", "status": res.status}
                    if res.status >= 400:
                        dest = row["live_unavailable"] if is_live(res.url) else row["failures"]
                        item = finding("读不到" if is_live(res.url) else "transport" if error else "image" if object_error else "404", f"{res.status} {res.url}")
                        item.update(exception_type=error or object_error, response_kind="proxy_transport" if error else "http")
                        if is_live(res.url):
                            item.update(http_status=res.status, request_url=res.url, request_method=res.request.method,
                                        resource_type=res.request.resource_type)
                            if object_error: item["response_kind"] = "object_error"
                            if transient_live(item):
                                # 页面可能只读取错误状态，不消费响应体，浏览器便不发 requestfinished。
                                finished(res.request)
                                if args.static_update:
                                    interrupted.add((res.url, res.request.method, res.request.resource_type))
                            item["observed_at_beijing"] = datetime.now(timezone(timedelta(hours=8))).isoformat()
                            item["proxy_seconds"] = res.headers.get("x-glance-upstream-seconds")
                        dest.append(item)
                def failed(req):
                    finished(req)
                    dest = row["live_unavailable"] if is_live(req.url) else row["failures"]
                    dest.append(dict(finding("读不到" if is_live(req.url) else "transport", f"{req.failure} {req.url}"),
                        request_url=req.url, request_failure=req.failure, request_method=req.method))
                    url = original_url(req.url)
                    if resource_errors.get(url, {}).get("status", 0) < 400:
                        resource_errors[url] = {"kind": "transport" if any(code in (req.failure or "") for code in RETRY_NETWORK_ERRORS) else "request_error", "error": req.failure}
                page.on("request", request); page.on("requestfinished", finished); page.on("requestfailed", failed); page.on("response", response)
                stem = hashlib.sha256((target if bare else route).encode()).hexdigest()[:12] + f"--{width}" + ("--retry" if attempt else "")
                if live_lock and (route in ("/", "/computer-access/", "/mcp/") or route.startswith(("/live/", "/cockpit/"))):
                    active_route.enter_context(live_lock)
                seam_positions = []
                try:
                    page.goto(base + target, wait_until="load", timeout=30000)
                    row['navigation'] = []
                    wait_meta_refresh(page, base, row['navigation'])
                    row['final_route'] = urlsplit(page.url).path
                    row['browser_context'] = dict(mobile=width == 390, **page.evaluate('({layout_width: innerWidth, visual_width: visualViewport.width, scale: visualViewport.scale})'))
                    page.evaluate("document.querySelectorAll('img[loading=lazy],img[data-ts-src]').forEach(i => {if(i.getClientRects().length && getComputedStyle(i).visibility !== 'hidden'){if(!i.getAttribute('src') && i.dataset.tsSrc)i.src=i.dataset.tsSrc;i.loading='eager';}})")
                    tick("load"); settle(page, activity, pending); tick("initial_settle")
                    measured = page.evaluate("window.innerHeight")
                    measured_height = int(measured) if isinstance(measured, (int, float)) and measured > 0 else height
                    if page.evaluate("document.documentElement.scrollHeight") > measured_height:
                        stride = max(200, int(measured_height * .8))
                        for y in range(stride, stride * 1501, stride):
                            if y >= page.evaluate("document.documentElement.scrollHeight"): break
                            page.evaluate("(y)=>window.scrollTo({top:y,left:0,behavior:'instant'})", y)
                            page.wait_for_timeout(50)
                        else: raise RuntimeError("滚动未覆盖整页")
                        # 到底和回顶均等两帧，激活懒图并恢复页眉。
                        page.evaluate("async () => {window.scrollTo({top:document.documentElement.scrollHeight,left:0,behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}")
                        settle(page, activity, pending, all_images=True)
                        page.evaluate("async () => {window.scrollTo({top:0,left:0,behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}")
                    settle(page, activity, pending, all_images=True)
                    page.evaluate("async () => {window.scrollTo({top:0,left:0,behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}")
                    # 等有限的页眉过渡和讲解图对焦播完；持续动效照常运行。
                    page.evaluate("""async () => {
                      const bar = document.querySelector('#topbar.topbar');
                      const animations = (bar?.getAnimations({subtree:true}) || []).filter(a => a instanceof CSSTransition);
                      for (const image of document.querySelectorAll('#pictures > .picture > img'))
                        animations.push(...image.getAnimations().filter(a => a.animationName === 'mo-focus'));
                      const moving = animations.filter(a => a.playState === 'running' || a.pending);
                      if (moving.length) await Promise.race([
                        Promise.allSettled(moving.map(a => a.finished)), new Promise(r => setTimeout(r, 3500))
                      ]);
                    }""")
                    active_route.close()
                    page.evaluate(script + "\n;void 0;"); dom = page.evaluate("(config)=>window.scanGlance(config)", config)
                    seam_positions = dom.get("seams") or []
                    row["failures"].extend(classify_images(dom["failures"], (proxy_results or {}) | resource_errors)); row["hints"].extend(dom["hints"])
                    for item in link_items:
                        if route_name(item["page"]) == route:
                            selector = "a[href=" + json.dumps(item["href"]) + "]"
                            rect = page.locator(selector).first.bounding_box() if page.locator(selector).count() else None
                            row["failures"].append(finding("404", item["problem"], selector, rect))
                except Exception as error:
                    active_route.close()
                    category = "transport" if ("load" not in row["seconds"] and any(code in str(error) for code in RETRY_NETWORK_ERRORS)) or retryable_transport(row) and any(t in str(error) for t in ("图片未完成", "网络未静默")) else "scan_error"
                    row["failures"].append(finding(category, str(error)))
                row['final_route'] = urlsplit(page.url).path
                if route in details.DETAILS:
                    row["landing"] = page.url.removeprefix(base)
                classify_alias_leaves(row)
                try:
                    shot = args.out / "screenshots" / (stem + ".png")
                    if width == 390:
                        mobile_shot = args.out / "screenshots" / (stem + "--viewport.png")
                        page.screenshot(path=str(mobile_shot), timeout=30000); row["viewport_screenshot"] = str(mobile_shot)
                    page.screenshot(path=str(shot), full_page=True, timeout=30000); row["screenshot"] = str(shot)
                    row["screens"] = []
                    for n, section in enumerate(page.locator("section.ts-screen").all()):
                        if not section.is_visible(): continue
                        screen = section.get_attribute("data-screen") or section.get_attribute("id")
                        path = args.out / "screenshots" / f"{stem}--screen-{n:03}.png"
                        section.screenshot(path=str(path), timeout=30000)
                        row["screens"].append(dict(screen=screen, screenshot=str(path), viewport=row["viewport"]))
                    tick("scroll_settle_dom_fullshot")
                    with Image.open(shot) as full:
                        for n, item in enumerate(row["failures"]):
                            r = item.get("rect") or {"x": 0, "y": 0, "width": width, "height": height}
                            x = max(0, min(r["x"] - 24, full.width - 1)); y = max(0, min(r["y"] - 24, full.height - 1))
                            w = min(r["width"] + 48, width, full.width - x); h = min(r["height"] + 48, height, full.height - y)
                            path = args.out / "screenshots" / f"{stem}--fail-{n:04}.png"
                            full.crop((int(x), int(y), int(x + w), int(y + h))).save(path); item["screenshot"] = str(path)
                        seam_width = getattr(args, "seam_width", 1536)
                        if (getattr(args, "seam_strips", True) and seam_positions
                                and (seam_width == 0 or width == seam_width or (seam_width == 1440 and width == 1536))):
                            seams_dir = args.out / "seams"
                            seams_dir.mkdir(parents=True, exist_ok=True)
                            crops = []
                            pad = 140
                            x0, x1 = 0, full.width
                            if seam_width == 1440 and full.width > 1440:
                                x0 = (full.width - 1440) // 2
                                x1 = x0 + 1440
                            for seam in seam_positions:
                                cy = int(round(seam["y"]))
                                top = max(0, cy - pad)
                                bottom = min(full.height, cy + pad)
                                if bottom > top:
                                    crops.append(full.crop((x0, top, x1, bottom)).convert("RGB"))
                            if crops:
                                divider = 2
                                total_h = sum(c.height for c in crops) + divider * (len(crops) - 1)
                                strip = Image.new("RGB", (x1 - x0, total_h), (0, 166, 80))
                                cursor = 0
                                for idx, crop in enumerate(crops):
                                    strip.paste(crop, (0, cursor))
                                    cursor += crop.height + (divider if idx + 1 < len(crops) else 0)
                                seam_path = seams_dir / f"{stem}--seams.jpg"
                                strip.save(seam_path, "JPEG", quality=86, optimize=True)
                                row["seam_strip"] = str(seam_path)
                    if bare:
                        row["detail_gap"] = details.detail_gap(page, route, target)
                    if (route in details.LISTS and row["final_route"] == route and (route not in details.DETAILS or bare)
                            and not (row.get("detail_gap") or row.get("live_pending") or row["live_unavailable"] or row["failures"])):
                        if links := details.samples(page):
                            listings.setdefault(target.split("#")[0], {}).update(links)
                except Exception as error:
                    row["failures"].append(finding("scan_error", f"截图失败：{error}"))
                    if bare: row["detail_gap"] = "未验详情，取证未完成"
                page.close()
                if row["live_unavailable"]: gate_live(row, args.static_update)
                attempts.append(row)
                if attempt or not retryable_transport(row): break
            if len(attempts) > 1: row = dict(row, attempts=attempts)
            if bare:
                bare["detail"] = row
                for key in ("failures", "hints", "live_unavailable"):
                    bare[key].extend(dict(item, sample=target) for item in row[key])
                row = bare
            if route in details.DETAILS and (not bare or row["detail"]["detail_gap"] in details.OTHER_SAMPLE):
                def visit(path):
                    errors = []
                    def check(res):
                        if res.status >= 400 or res.status == 202 and is_live(res.url):
                            errors.append(f"HTTP {res.status} {urlsplit(res.url).path}")
                            finished(res.request)
                    with browser.new_page() as parent:
                        pending.clear(); interrupted.clear()
                        parent.on("request", request); parent.on("requestfinished", finished)
                        parent.on("requestfailed", lambda req: (finished(req), errors.append(req.failure)))
                        parent.on("response", check)
                        parent.goto(base + path, wait_until="load", timeout=30000)
                        wait_meta_refresh(parent, base)
                        settle(parent, activity, pending)
                        row.setdefault("listings", []).append(dict(requested=path, actual=parent.url.removeprefix(base)))
                        if errors: raise RuntimeError(errors[0])
                        return details.listing(parent, path)
                try:
                    with live_lock or nullcontext():
                        if choices is None: choices = details.candidates(route, visit, listings)
                        sample = next(choices, None)
                except Exception as error:
                    row["detail_gap"] = f"未验详情，上级列表未读到：{error}"
                    sample = None
                if sample:
                    if bare:
                        row.setdefault("other_samples", []).append(dict(row.pop("detail"), sample=target))
                    row["sample"] = sample
                    queue.appendleft((route, width, height, row, choices))
                    continue
                if not bare: row.setdefault("detail_gap", "未验详情，所查上级列表没有可用的公开样本")
            if reason := row.get("detail_gap") or row.get("detail", {}).get("detail_gap"):
                row["hints"].append(finding("detail_unchecked", reason))
            results.append(row)
            if save: save(row)
        for browser in contexts.values(): browser.close()
    return results

def resume_rows(prior, links, static_update):
    # 视口是最小续扫单位；链接按本轮离线检查，不能让旧截图盖过新问题。
    bad_links = {route_name(link["page"]) for link in links}
    failures = {(item["page"], item["viewport"]) for item in prior["failures"]}
    views = {f"{w}x{h}" for w, h in VIEWPORTS}
    good = {}
    for row in prior["pages"]:
        key = row["page"], row["viewport"]
        if (key[1] in views and key[0] not in bad_links and key not in failures and (key[0], "offline") not in failures
                and not row["failures"] and Path(row.get("screenshot", "")).is_file()
                and not row["live_unavailable"] and (key[0] not in details.DETAILS or
                    row.get("detail") and not row["detail"]["detail_gap"] and Path(row["detail"]["screenshot"]).is_file())):
            good[key] = row
    return list(good.values())

def read_progress(path):
    with path.open("rb") as stream:
        prior = json.loads(next(stream))
        prior["pages"] = [json.loads(line) for line in stream if line.endswith(b"\n")]
    return prior

def replace_text(path, text):
    staged = path.with_suffix(path.suffix + ".tmp")
    staged.write_text(text, encoding="utf-8")
    staged.replace(path)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dist", required=True, type=Path)
    parser.add_argument("--pages", help="默认 published-diff，始终补入实况变动影响的页面")
    parser.add_argument("--rules-only", action="store_true", help="仅扫描规则页（配合规则日更 --rules-only-base），不因整站构建中的非规则变动补扫实况页")
    parser.add_argument("--retry-failed", action="store_true", help="续扫输出目录内上次失败或缺失的视口，保留原扫描范围")
    parser.add_argument("--live-cache-ttl", type=int, default=120, help="本次扫描内实况读口缓存秒数，0 关闭")
    parser.add_argument("--merge-from", type=Path, help="从指定 scan-result.json 续扫，不限原输出目录")
    parser.add_argument("--out", type=Path); parser.add_argument("--config", type=Path, default=HERE / "scan_glance.json")
    parser.add_argument("--seam-strips", action=argparse.BooleanOptionalAction, default=True, help="讲解页（>=2 屏）自动从全页截图裁剪相邻屏交界上下各 140px 拼成 seams/<stem>--seams.jpg")
    parser.add_argument("--seam-width", type=int, default=1536, help="导出连屏缝隙拼接图的视口宽（默认 1536；传 1440 按 1440 居中裁切；传 0 全部视口）")
    parser.add_argument("--chrome", default=r"C:\Program Files\Google\Chrome\Application\chrome.exe"); parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args(); args.dist = args.dist.resolve(); args.out = (args.out or args.dist.parent / "scan-glance").resolve()
    if not args.dist.is_dir(): parser.error("dist 不存在")
    if args.live_cache_ttl < 0: parser.error("缓存秒数不可为负")
    args.out.mkdir(parents=True, exist_ok=True); (args.out / "screenshots").mkdir(exist_ok=True)
    with (args.out / ".scan.lock").open("a+b") as lock:
        lock.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError: parser.error("此输出目录已有扫描在运行")
        return run_scan(args, parser)

BUILD_META_FILES = frozenset({".build-receipt.json", "release-identity.json", "release-manifest.json"})

def content_inventory(files):
    return {rel: digest for rel, digest in (files or {}).items() if rel not in BUILD_META_FILES}

def run_scan(args, parser):
    started = time.monotonic(); config = read_json(args.config); result_path = args.out / "scan-result.json"
    progress = args.out / "scan-progress.jsonl"
    identity_path = args.dist / "release-identity.json"
    if identity_path.is_file():
        source_commit = str(read_json(identity_path).get("source_commit") or "").strip()
        if not source_commit or source_commit == "Unknown":
            parser.error("release-identity.json 的 source_commit 无效（Unknown 或为空）：请先 git commit 干净工作树再重新构建，避免扫完无法发版")
    dist_files = file_inventory(args.dist)
    profile = dict(config=config, browser=args.chrome, live_cache_ttl=args.live_cache_ttl, scripts={path.name: hashlib.sha256(path.read_bytes()).hexdigest()
                   for path in (Path(__file__), HERE / "scan_glance_dom.js", Path(details.__file__))})
    prior = None
    if args.retry_failed or args.merge_from:
        source = args.merge_from or (progress if progress.is_file() else result_path)
        if not source.is_file(): parser.error("找不到续扫回执：" + str(source))
        prior = read_progress(source) if source == progress else read_json(source)
        if ((source != progress and not prior.get("dist_files_unchanged"))
                or content_inventory(prior.get("dist_files_sha256")) != content_inventory(dist_files)
                or prior.get("scan_profile") != profile):
            parser.error("成品、浏览器或扫描规则与上次不符，请重新扫描")
    args.pages = args.pages or (prior["page_mode"] if prior else "published-diff")
    if getattr(args, "rules_only", False) and args.pages in {"all", "changed", "published-diff"}:
        parser.error("--rules-only 仅允许显式指定 /rules/ 下的规则页")
    baseline = [] if prior and prior.get("baseline_policy_sha256") == BASELINE_POLICY else scan_sensitive_baseline(args.dist)
    if baseline:
        report = json.dumps({'status': 'blocked', 'failures': baseline}, ensure_ascii=False, indent=2)
        replace_text(result_path, report); print(report); return 1
    previous = scan_baseline(prior) if prior else scan_baseline(read_json(result_path)) if result_path.exists() else {}
    hashes = {route_name(rel): digest for rel, digest in dist_files.items() if rel.endswith(".html")}
    routes = set(select_pages(args.dist, args.pages, hashes, previous, allow_missing=True))
    if prior: routes.update(prior["selected_routes"])
    args.static_update = False
    if getattr(args, "rules_only", False):
        if not routes or any(not route.startswith("/rules/") for route in routes):
            parser.error("--rules-only 仅允许显式指定 /rules/ 下的规则页")
        args.static_update = True
    elif "release-manifest.json" in dist_files:
        from publish_site import live_scope
        args.static_update, live_routes = live_scope(args.dist)
        routes.update(live_routes)
    selected = sorted(routes)
    missing = set(selected) - hashes.keys()
    subprocess.run([sys.executable, "-B", "-X", "utf8", str(HERE / "link_check.py"), str(args.out / "links.json"), "--dist", str(args.dist), "--skip", ""], check=True, capture_output=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    links = read_json(args.out / "links.json")["items"]
    all_links = args.pages in {"all", "changed", "published-diff"} or bool(prior and prior["all_links"])
    offline = [dict(finding("404", item["problem"], "a[href=" + json.dumps(item["href"]) + "]"), page=route_name(item["page"]), viewport="offline") for item in links if route_name(item["page"]) not in selected] if all_links else []
    rows = resume_rows(prior, links, args.static_update) if prior else []
    reused = {(row["page"], row["viewport"]) for row in rows}
    header = dict(page_mode=args.pages, all_links=all_links, scan_profile=profile, selected_routes=selected,
                  dist_files_sha256=dist_files, baseline_policy_sha256=BASELINE_POLICY,
                  html_sha256=previous, input_html_sha256=hashes,
                  observed_at_beijing=datetime.now(timezone(timedelta(hours=8))).isoformat(), failures=[])
    replace_text(progress, "".join(json.dumps(item) + "\n" for item in [header, *rows]))
    write_lock = threading.Lock()
    def save(row):
        with write_lock, progress.open("a", encoding="utf-8") as stream:
            stream.write(json.dumps(row) + "\n")
    with tempfile.TemporaryDirectory(prefix="runtime-", dir=args.out) as temp:
        scratch = Path(temp); os.environ.update(TEMP=str(scratch), TMP=str(scratch), TMPDIR=str(scratch))
        http.server.ThreadingHTTPServer.request_queue_size = 256
        manifest = read_json(args.dist / "release-manifest.json") if "release-manifest.json" in dist_files else {}
        server = make_server(args.dist, args.out, args.port, manifest, args.live_cache_ttl)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            args.detail_links = {}
            order = sorted(selected, key=lambda r: (r not in details.LISTS, r in details.DETAILS))
            jobs = [[(route, w, h) for route in order[i::4] if route not in missing for w, h in VIEWPORTS
                     if (route, f"{w}x{h}") not in reused] for i in range(4)]
            live_lock = threading.Lock()
            with ThreadPoolExecutor(max_workers=4) as pool:
                futures = [pool.submit(scan_worker, i, batch, args, server.base, scratch, config, links,
                                       server.proxy_results, live_lock, save) for i, batch in enumerate(jobs) if batch]
                for future in futures: rows.extend(future.result())
        finally: server.shutdown(); server.server_close(); server.upstream_pool.clear(); server.live_pool.clear()
    for row in rows:
        for kind in ("failures", "hints", "live_unavailable"):
            for item in row[kind]: item.update(page=row["page"], viewport=row["viewport"])
    failures = offline + [item for row in rows for item in row["failures"]]
    unchanged = dist_files == file_inventory(args.dist)
    if not unchanged: failures.append(dict(finding("scan_error", "扫描期间 dist 文件增删或字节变化"), page="offline", viewport="offline"))
    complete = successful_routes(selected, rows, unchanged)
    checks_path = args.out / "page-checks.json"
    checks = write_checks(checks_path, "scan", page_checks(selected, rows, unchanged, missing))
    failures.extend(dict(finding(e["code"], e["message"]), page=p["page"], viewport="offline")
                    for p in checks["pages"] for e in p["errors"] if e["code"] in {"missing_output", "scan_incomplete"})
    result = {"observed_at_beijing": datetime.now(timezone(timedelta(hours=8))).isoformat(),
              "page_mode": args.pages, "all_links": all_links, "scan_profile": profile, "reused_views": len(reused),
              "seconds": round(time.monotonic() - started, 3), "pages": rows, "selected_routes": selected,
              "failures": failures, "counts": dict(Counter(item["category"] for item in failures)),
              "hints": [item for row in rows for item in row["hints"]],
              "live_unavailable": [item for row in rows for item in row["live_unavailable"]],
              "html_sha256": {r: h for r, h in previous.items() if r in hashes and r not in selected} | {r: hashes[r] for r in complete}, "input_html_sha256": hashes,
              "dist_files_sha256": dist_files, "dist_files_unchanged": unchanged,
              "browser": args.chrome,
              "page_checks_file": str(checks_path),
              "proxy_stats": dict(server.proxy_stats), "proxy_requests": server.proxy_results, "proxy_disconnects": server.proxy_disconnects}
    if unchanged: result["baseline_policy_sha256"] = BASELINE_POLICY
    if prior: result["resumed_from"] = prior["observed_at_beijing"]
    replace_text(result_path, json.dumps(result, ensure_ascii=False, indent=2))
    progress.unlink()
    print(json.dumps({"status": "failed" if failures else "pass", "seconds": result["seconds"],
        "detail_views": sum("detail" in r and not r["detail"]["detail_gap"] for r in rows), "detail_unchecked": sum(h["category"] == "detail_unchecked" for h in result["hints"]),
        "scanned": sum(map(len, jobs)), "reused": len(reused), "live_unavailable": len(result["live_unavailable"]),
        "live_notes": dict(Counter(item["reason"] for item in result["live_unavailable"] if item.get("non_blocking"))),
        "counts": result["counts"], "first_failures": failures[:3],
        "receipt": str(result_path)}, ensure_ascii=False))
    return int(bool(failures))
if __name__ == "__main__": sys.exit(main())
