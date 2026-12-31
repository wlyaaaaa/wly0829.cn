import html, importlib.util, json, os, subprocess, sys, tempfile, unittest
import contextlib, hashlib, http.server, io, socket, struct, threading, time, urllib.error, urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from unittest import mock
ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("scan_glance", ROOT / "site-astro/tools/scan_glance.py")
scan = importlib.util.module_from_spec(SPEC); SPEC.loader.exec_module(scan)
class StatusCompressionTests(unittest.TestCase):
    def test_head_range_and_media_do_not_request_compression(self):
        for method, path, incoming in (("HEAD", "/__status", {}), ("GET", "/__status", {"Range": "bytes=0-3"}),
                                       ("GET", "/__proxy/oss/releases/test.png", {})):
            with self.subTest(method=method, path=path, incoming=incoming):
                handler = object.__new__(scan.Preview)
                handler.path = path; handler.command = method; handler.headers = incoming
                handler.wfile = io.BytesIO(); handler.server = SimpleNamespace(proxy_results={})
                handler.upstream = mock.Mock(return_value=(200, {"Content-Type": "application/octet-stream"}, b"test"))
                handler.headers_out = mock.Mock()
                handler.do_GET()
                sent = handler.upstream.call_args.args[1]
                self.assertNotIn("Accept-Encoding", sent)
                if "Range" in incoming: self.assertEqual(sent["Range"], incoming["Range"])

    def test_live_status_gzip_is_decoded_and_query_preserved(self):
        import gzip
        seen = []
        body = b'{"schema":"fixture","value":"' + b'x' * 10000 + b'"}'
        class Origin(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args): pass
            def do_GET(self):
                seen.append((self.path, self.headers.get("Accept-Encoding")))
                compressed = self.headers.get("Accept-Encoding") == "gzip"
                raw = gzip.compress(body) if compressed else body
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                if compressed: self.send_header("Content-Encoding", "gzip")
                self.end_headers(); self.wfile.write(raw)
        origin = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Origin)
        threading.Thread(target=origin.serve_forever, daemon=True).start()
        try:
            with tempfile.TemporaryDirectory(dir=r"E:\Cache") as temp:
                host = f"http://127.0.0.1:{origin.server_port}"
                with mock.patch.dict(scan.UPSTREAMS, {"mcp": host, "live": host}):
                    proxy = scan.make_server(Path(temp), Path(temp) / "out")
                    threading.Thread(target=proxy.serve_forever, daemon=True).start()
                    try:
                        for path in ("/__status?view=cockpit&refresh=1", "/__proxy/live/computer-access/state?view=cockpit",
                                     "/__live/home?project=agents"):
                            with urllib.request.urlopen(proxy.base + path, timeout=5) as response:
                                self.assertEqual(response.read(), body)
                                self.assertEqual(int(response.headers["Content-Length"]), len(body))
                                self.assertIsNone(response.headers.get("Content-Encoding"))
                        self.assertEqual(seen, [("/computer-access/api/status?view=cockpit&refresh=1", "gzip"),
                                                ("/computer-access/state?view=cockpit", "gzip"),
                                                ("/computer-access/live/v1/home?project=agents", "gzip")])
                        self.assertTrue(scan.is_live(proxy.base + "/__live/home"))
                        body = b'{"cut":'
                        with self.assertRaises(urllib.error.HTTPError) as bad:
                            urllib.request.urlopen(proxy.base + "/__live/cut", timeout=5)
                        bad.exception.close()
                        self.assertEqual(bad.exception.headers["X-Glance-Object-Error"], "invalid_live_json")
                        self.assertEqual(proxy.proxy_results[host + "/computer-access/live/v1/cut"]["kind"], "object_error")
                    finally:
                        proxy.shutdown(); proxy.server_close(); proxy.upstream_pool.clear()
        finally:
            origin.shutdown(); origin.server_close()

class ScanGlanceTests(unittest.TestCase):
    def test_progress_recovers_only_completed_views_and_rejects_drift(self):
        with tempfile.TemporaryDirectory() as temp, mock.patch.dict(os.environ), contextlib.redirect_stdout(io.StringIO()):
            root = Path(temp); dist = root / "dist"; dist.mkdir()
            page = dist / "index.html"; page.write_text("original")
            (dist / "old.html").write_bytes(b"old")
            old = json.dumps(dict(html_sha256={"/old.html": hashlib.sha256(b"old").hexdigest()}))
            progress = root / "scan-progress.jsonl"
            final = root / "scan-result.json"; final.write_text(old)
            def worker(_, jobs, args, *rest):
                rows = []
                for route, w, h in jobs:
                    row = dict(page=route, viewport=f"{w}x{h}", screenshot=__file__, hints=[], failures=[], live_unavailable=[])
                    rest[-1](row)
                    if not args.retry_failed: raise KeyboardInterrupt()
                    rows.append(row)
                return rows
            argv = ["scan", "--dist", str(dist), "--pages", "changed", "--out", str(root)]
            with mock.patch.object(scan, "scan_worker", worker), mock.patch.object(sys, "argv", argv):
                with self.assertRaises(KeyboardInterrupt): scan.main()
                self.assertEqual(final.read_text(), old)
                with progress.open("ab") as stream: stream.write(b'{"page":"\xe4')
                argv.append("--retry-failed")
                page.write_text("changed")
                with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()): scan.main()
                page.write_text("original")
                self.assertEqual(scan.main(), 0)
                self.assertEqual(scan.read_json(final)["reused_views"], 1)
                self.assertEqual(scan.read_json(final)["selected_routes"], ["/"])
                self.assertFalse(progress.exists())

    def test_guides_load_as_public_without_catalog_request(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); (root / "guides").mkdir(); (root / "screenshots").mkdir()
            (root / "rules").mkdir()
            (root / "rules/index.html").write_text("""<main>Rules</main><script>
                if (document.cookie.includes('wly-preview-view')) fetch('/unexpected-cookie');
                </script>""")
            (root / "guides/index.html").write_text("""<main>Public guide</main><script>
                if (!document.cookie.includes('wly-preview-view=public') || sessionStorage['wly-live-view'] !== 'public')
                    fetch('/__live/guides/catalog');
                </script>""")
            server = scan.make_server(root, root / "out")
            threading.Thread(target=server.serve_forever, daemon=True).start()
            args = SimpleNamespace(out=root, static_update=False, chrome=r"C:\Program Files\Google\Chrome\Application\chrome.exe")
            try:
                rows = scan.scan_worker(0, [("/guides/", 1536, 860), ("/rules/", 1536, 860)], args, server.base, root,
                                        scan.read_json(scan.HERE / "scan_glance.json"), [])
                self.assertIn("screenshot", rows[0])
                self.assertFalse(rows[0]["live_unavailable"] or server.proxy_results)
                self.assertFalse([f for row in rows for f in row["failures"] if f["category"] in ("404", "scan_error")])
            finally:
                server.shutdown(); server.server_close(); server.live_pool.clear(); server.upstream_pool.clear()

    def test_live_single_flight_success_only_and_ttl_off(self):
        with tempfile.TemporaryDirectory() as temp:
            handler = object.__new__(scan.Preview)
            server = handler.server = scan.make_server(temp, Path(temp) / "out")
            self.addCleanup(server.server_close)
            def fetch(url, headers, head):
                time.sleep(.03)
                return 502 if "bad" in url else 200, {}, b'{"data":[]}'
            handler.fetch = mock.Mock(side_effect=fetch)
            url = scan.UPSTREAMS["live"] + "/computer-access/live/v1/home"
            with ThreadPoolExecutor(4) as pool:
                self.assertEqual(list(pool.map(lambda _: handler.upstream(url, {}, False)[0], range(4))), [200]*4)
            handler.upstream(url, {}, False)
            self.assertEqual(handler.fetch.call_count, 1)
            self.assertGreater(server.proxy_stats["live_cache_hits"], 0)
            for _ in range(2): self.assertEqual(handler.upstream(url+"?bad", {}, False)[0], 502)
            server.live_cache_ttl = 0
            handler.upstream(url, {}, False)
            self.assertEqual(handler.fetch.call_count, 4)
            for ttl in (120, 0):
                server.live_cache_ttl = ttl
                for raw in (b'', b'{"a":', b'<html>', b'null', b'["a", NaN]'):
                    handler.fetch = mock.Mock(return_value=(200, {}, raw))
                    status, info, _ = handler.upstream(url + "?invalid", {}, False)
                    self.assertEqual((status, info["X-Glance-Object-Error"]), (502, "invalid_live_json"))
                    self.assertNotIn(url + "?invalid", server.live_cache)

    def test_only_static_read_failures_are_advisory(self):
        sample = dict(scan.finding("读不到", "503"), http_status=503, request_method="GET",
                      request_url="http://127.0.0.1:8900/__live/agents", response_kind="http", resource_type="fetch")
        for static, fields, allowed in [
                (True, {}, True), (True, dict(http_status=502, response_kind="proxy_transport"), True),
                (True, dict(request_url="https://live.wly0829.cn/computer-access/live/v1/home"), True),
                (True, dict(request_url="http://localhost/__proxy/mcp/computer-access/api/status?view=home"), True),
                (False, {}, False), (True, dict(http_status=500), False), (True, dict(resource_type="image"), False),
                (True, dict(response_kind="object_error"), False), (True, dict(request_method="POST"), False),
                (True, dict(request_url="https://outside.invalid/__live/home"), False),
                (True, dict(request_url="http://localhost/__proxy/oss/file.json"), False)]:
            item = sample | fields
            row = dict(live_unavailable=[item], failures=[scan.finding("image", "missing")], hints=[])
            scan.gate_live(row, static)
            self.assertEqual([i["category"] for i in row["failures"]], ["image"] if allowed else ["image", "读不到"])
            self.assertEqual([i["reason"] for i in row["hints"]], ["非本次改动引起"] if allowed else [])
        row = dict(page="/", viewport="390x844", failures=[], hints=[], live_unavailable=[sample], screenshot=__file__)
        prior = dict(pages=[row], failures=[])
        scan.gate_live(row, True)
        self.assertFalse(scan.resume_rows(prior, [], True))
        self.assertFalse(scan.resume_rows(prior, [], False))
        row["live_unavailable"].clear()
        self.assertEqual(scan.resume_rows(prior, [], True), [row])
        self.assertFalse(scan.resume_rows(prior, [dict(page="/index.html")], True))

    def test_resume_keeps_other_views_and_rejects_changed_dist(self):
        calls = []
        def worker(_, jobs, args, *rest):
            rows = []
            for route, w, h in jobs:
                calls.append((route, w))
                failed = route == "/" and w == 390 and args.out.name == "first"
                shot = args.out / ("image-%s.png" % w)
                shot.touch()
                rows.append(dict(page=route, viewport=f"{w}x{h}", screenshot=str(shot), hints=[], live_unavailable=[],
                                 failures=[scan.finding("scan_error", "timeout")] if failed else []))
            return rows
        with (tempfile.TemporaryDirectory() as temp, mock.patch.dict(os.environ),
              mock.patch.object(scan, "scan_worker", worker), contextlib.redirect_stdout(io.StringIO())):
            root = Path(temp); dist = root / "dist"; dist.mkdir()
            (dist / "index.html").write_text("<p>home</p>")
            (dist / "other.html").write_text("<p>other</p>")
            def run(out, *flags):
                with mock.patch.object(sys, "argv", ["scan", "--dist", str(dist), "--out", str(root / out), *flags]):
                    return scan.main()
            self.assertEqual(run("first", "--pages", "all"), 1)
            self.assertEqual(len(calls), 4)
            calls.clear()
            with mock.patch.object(scan, "scan_sensitive_baseline", side_effect=AssertionError):
                self.assertEqual(run("second", "--merge-from", str(root / "first/scan-result.json"), "--pages", "/"), 0)
            self.assertEqual(calls, [("/", 390)])
            receipt = scan.read_json(root / "second/scan-result.json")
            self.assertEqual(receipt["selected_routes"], ["/", "/other.html"])
            self.assertEqual(len(receipt["pages"]), 4)
            self.assertTrue(receipt["all_links"])
            self.assertEqual(receipt["failures"], [])
            self.assertEqual(receipt["reused_views"], 3)
            calls.clear()
            self.assertEqual(run("second", "--retry-failed"), 0)
            self.assertFalse(calls)
            (dist / "release-identity.json").write_text('{"source_commit":"0123456789abcdef0123456789abcdef01234567"}')
            (dist / ".build-receipt.json").write_text('{"built_at":"2026-12-31T04:45:00+08:00"}')
            self.assertEqual(run("meta", "--merge-from", str(root / "second/scan-result.json")), 0)
            self.assertFalse(calls)
            (dist / "release-identity.json").write_text('{"source_commit":"Unknown"}')
            with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()):
                run("dirty", "--pages", "/")
            (dist / "release-identity.json").unlink()
            (dist / ".build-receipt.json").unlink()
            (dist / "app.js").write_text("alert(0)")
            with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()):
                run("second", "--retry-failed")
            (dist / "release-manifest.json").write_text("{}")
            for slug in ("agents", "project"):
                page = dist / "live" / slug / "index.html"
                page.parent.mkdir(parents=True)
                page.write_text("<p>live</p>")
            module = SimpleNamespace(live_scope=lambda dist: (False, {"/live/agents/", "/live/project/"}))
            with mock.patch.dict(sys.modules, {"publish_site": module}):
                self.assertEqual(run("third", "--pages", "/"), 0)
            self.assertCountEqual(calls, [(p, w) for p in ("/", "/live/agents/", "/live/project/") for w, h in scan.VIEWPORTS])

    def test_rules_only_skips_live_scope_and_rejects_non_rules_routes(self):
        calls = []
        def worker(_, jobs, args, *rest):
            rows = []
            for route, w, h in jobs:
                calls.append((route, w))
                shot = args.out / f"shot-{len(calls)}.png"
                shot.touch()
                rows.append(dict(page=route, viewport=f"{w}x{h}", screenshot=str(shot), hints=[], live_unavailable=[], failures=[]))
            return rows
        with (tempfile.TemporaryDirectory() as temp, mock.patch.dict(os.environ),
              mock.patch.object(scan, "scan_worker", worker), contextlib.redirect_stdout(io.StringIO())):
            root = Path(temp); dist = root / "dist"
            for rel, body in (("index.html", "<p>home</p>"),
                              ("rules/index.html", "<p>rules</p>"),
                              ("rules/topic-authorization.html", "<p>auth</p>"),
                              ("live/agents/index.html", "<p>live</p>"),
                              ("release-manifest.json", "{}")):
                target = dist / rel
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(body, encoding="utf-8")
            live_scope = mock.Mock(return_value=(False, {"/live/agents/"}))
            module = SimpleNamespace(live_scope=live_scope)
            def run(out, *flags):
                with mock.patch.dict(sys.modules, {"publish_site": module}), \
                     mock.patch.object(sys, "argv", ["scan", "--dist", str(dist), "--out", str(root / out), *flags]):
                    return scan.main()
            self.assertEqual(run("rules", "--pages", "/rules/,/rules/topic-authorization.html", "--rules-only"), 0)
            live_scope.assert_not_called()
            self.assertCountEqual(calls, [(p, w) for p in ("/rules/", "/rules/topic-authorization.html") for w, h in scan.VIEWPORTS])
            for bad_pages in ("/", "/rules/,/", "all", "published-diff"):
                with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()):
                    run("bad-" + bad_pages.replace("/", "_").replace(",", "_"), "--pages", bad_pages, "--rules-only")
            calls.clear()
            self.assertEqual(run("normal", "--pages", "/rules/"), 0)
            live_scope.assert_called_once()
            self.assertCountEqual(calls, [(p, w) for p in ("/rules/", "/live/agents/") for w, h in scan.VIEWPORTS])

    def test_mobile_context_scales_fixed_width_and_still_detects_cover(self):
        from playwright.sync_api import sync_playwright
        from PIL import Image
        config = scan.read_json(ROOT / 'site-astro/tools/scan_glance.json')
        fixture = '<meta name="viewport" content="width=1440"><style>body{margin:0}main{width:1440px;height:4000px}button{position:absolute;left:1100px;top:2400px;width:200px;height:60px}</style><main><button id="action">Action</button></main>'
        with tempfile.TemporaryDirectory(prefix='scan-mobile-', dir=r'E:\Cache') as temp, sync_playwright() as pw:
            for width, height in scan.VIEWPORTS:
                context = scan.scan_context(pw.chromium, Path(temp) / str(width),
                    r'C:\Program Files\Google\Chrome\Application\chrome.exe', width, height)
                try:
                    page = context.new_page(); page.route('**/*', lambda route: route.abort()); page.set_content(fixture)
                    metrics = page.evaluate('({width:innerWidth,scale:visualViewport.scale,touch:navigator.maxTouchPoints})')
                    self.assertEqual(metrics['width'], 1440 if width == 390 else width)
                    self.assertAlmostEqual(metrics['scale'], 390 / 1440 if width == 390 else 1, places=5)
                    if width == 390: self.assertGreater(metrics['touch'], 0)
                    page.evaluate((ROOT / 'site-astro/tools/scan_glance_dom.js').read_text('utf8'))
                    self.assertEqual(page.evaluate('(c)=>scanGlance(c).failures', config), [])
                    page.locator('#action').evaluate("e => {e.disabled = true; e.style.pointerEvents = 'none'; e.dataset.disabledReason = 'Waiting for current state'}")
                    self.assertEqual(page.evaluate('(c)=>scanGlance(c).failures', config), [])
                    page.locator('#action').evaluate("e => {delete e.dataset.disabledReason}")
                    self.assertEqual(page.evaluate('(c)=>scanGlance(c).failures.map(f=>f.message)', config), ['禁用却没有说明原因'])
                    page.locator('#action').evaluate("e => {e.disabled = false; e.style.pointerEvents = ''}")
                    page.locator('#action').evaluate("e=>e.insertAdjacentHTML('afterend','<div style=\"position:absolute;left:1100px;top:2400px;width:200px;height:60px;background:white\"></div>')")
                    blocked = page.evaluate('(c)=>scanGlance(c).failures.filter(f=>f.category==="blocked")', config)
                    self.assertEqual([f['selector'] for f in blocked], ['#action'])
                    shot = Path(temp) / f'{width}.png'; page.screenshot(path=str(shot), full_page=True)
                    with Image.open(shot) as image:
                        self.assertEqual(image.width, 1440 if width == 390 else width)
                finally: context.close()

    def test_declared_local_meta_refresh_waits_for_destination(self):
        from playwright.sync_api import sync_playwright
        with tempfile.TemporaryDirectory(prefix='meta-refresh-', dir=r'E:\Cache') as temp, sync_playwright() as pw:
            root = Path(temp); (root/'alias').mkdir(); (root/'target').mkdir()
            (root/'alias/index.html').write_text('<meta http-equiv="refresh" content="2; url=/target/">alias')
            (root/'target/index.html').write_text('<main id="done">destination</main>')
            server = scan.make_server(root, root/'out')
            threading.Thread(target=server.serve_forever, daemon=True).start()
            browser = pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe', headless=True)
            try:
                page = browser.new_page(); page.goto(server.base+'/alias/', wait_until='load')
                evidence = scan.wait_meta_refresh(page, server.base)
                self.assertEqual(page.locator('#done').inner_text(), 'destination')
                self.assertEqual(evidence, [{'from': server.base+'/alias/', 'declared_target': server.base+'/target/',
                    'declared_seconds': 2.0, 'to': server.base+'/target/'}])
                for target, reason in [('https://outside.invalid/', '非本机页面')]:
                    fake = mock.Mock(url=server.base+'/alias/')
                    fake.eval_on_selector_all.return_value = ['2; url='+target]
                    with self.assertRaisesRegex(RuntimeError, reason): scan.wait_meta_refresh(fake, server.base)
                    fake.wait_for_url.assert_not_called(); self.assertTrue(fake.route.called)
                fake = mock.Mock(url=server.base+'/alias/'); fake.eval_on_selector_all.return_value = ['2; url=/target/']
                fake.wait_for_url.side_effect = TimeoutError('destination timed out')
                with self.assertRaisesRegex(TimeoutError, 'destination timed out'): scan.wait_meta_refresh(fake, server.base)
                leave = dict(scan.finding('transport', 'aborted'), request_method='GET', request_failure='net::ERR_ABORTED',
                    request_url=server.base+'/__proxy/oss/_v.gif?x-event=leave&x-p=%2Falias%2F')
                other = dict(leave, request_url=leave['request_url'].replace('%2Falias%2F', '%2Ftarget%2F'))
                row = {'navigation': evidence, 'failures': [leave, other, scan.finding('404', 'target failed')]}
                scan.classify_alias_leaves(row)
                self.assertEqual(row['navigation_diagnostics'], [leave]); self.assertEqual(row['failures'], [other, scan.finding('404', 'target failed')])
            finally:
                browser.close(); server.shutdown(); server.server_close(); server.upstream_pool.clear()

    def test_preview_status_forwards_query_and_headers(self):
        spec = importlib.util.spec_from_file_location("preview_site", ROOT / "tools/preview_site.py")
        preview = importlib.util.module_from_spec(spec); spec.loader.exec_module(preview)
        body = b'{"schema":"pcconfig.cockpit-view.v1"}'
        for query in ("", "?view=cockpit", "?view=cockpit&refresh=1"):
            with self.subTest(query=query):
                handler = object.__new__(preview.Preview)
                handler.path = "/__status" + query; handler.wfile = io.BytesIO()
                handler.headers = {}; handler.command = "GET"
                handler.send_response = mock.Mock(); handler.send_header = mock.Mock(); handler.end_headers = mock.Mock()
                upstream = mock.MagicMock(); response = upstream.__enter__.return_value
                response.status = 200; response.headers = {}; response.read.return_value = body
                with mock.patch.object(preview.STATUS_OPENER, "open", return_value=upstream) as opened:
                    handler.do_GET()
                opened.assert_called_once()
                request = opened.call_args.args[0]
                self.assertEqual(request.full_url, "https://mcp.wly0829.cn/computer-access/api/status" + query)
                self.assertEqual(request.get_header("User-agent"), "wly-local-preview")
                self.assertEqual(request.get_header("Origin"), "https://wly0829.cn")
                self.assertEqual(request.get_header("Referer"), "https://wly0829.cn/")
                self.assertEqual(request.get_header("Accept-encoding"), "gzip")
                self.assertEqual(opened.call_args.kwargs, {"timeout": 6})
                handler.send_response.assert_called_once_with(200)
                self.assertEqual(handler.wfile.getvalue(), body)
    def test_horizontal_content_imbalance_uses_pcconfig_12_text(self):
        from playwright.sync_api import sync_playwright
        # 固定本轮修改前 pcconfig-12 五个真实节点；生成 Markdown 随构建变化，不充当测试夹具。
        steps = [
            ("登记", "机器的事实只记一处：49 个登记文件，记着盘、端口、任务、软件、环境变量、恢复材料"),
            ("工具和自动任务", "读登记干活，用 PowerShell、Python、Node.js、C# 写成"),
            ("回执", "每次运行写一份结果：成功、失败、跳过都写清"),
            ("看板接口", "10 月 4 日起，电脑上原有的状态服务里，采集线程每 30 秒更新一次显示缓存（慢的来源按各自时效），读的是登记和回执；网站来取时直接给最近一份，不让页面干等，也没为它另起常驻程序。10 月 11 日起，同一份缓存还能给驾驶舱一个只带显示所需字段的精简包（约 105 KB，全量约 711 KB，授权页和 AI 照旧读全量）；“稳 / 留意 / 要你处理”的总分和六个信号（要你做、AI 在跟、电脑、备份、今天任务、安全授权）也只在这里算一次，首页和驾驶舱只显示不另算；资料锁着只挡新读取，已显示的上次结果按原时间照常变旧，不改成“等待解锁”"),
            ("驾驶舱", "把这些翻成人话显示在网站上"),
        ]
        cards = ''.join(f'<div class="card step" id="step-{i}"><div class="stepic">'
            f'<svg width="160" height="160"><rect width="160" height="160"/></svg></div>'
            f'<div class="stephead">{html.escape(name)}</div><div class="body">{html.escape(text)}</div></div>'
            for i, (name, text) in enumerate(steps, 1))
        fixture = '<style>body{margin:0}.steps{display:grid;grid-template-columns:repeat(5,1fr);gap:22px;width:1500px}' \
            '.step{padding:8px 14px 12px;min-width:0}.stepic{height:160px}.stephead{font:30px/1.25 sans-serif}' \
            '.body{font:23px/1.45 sans-serif;overflow-wrap:break-word}</style><main><div class="grid steps">' + cards + '</div></main>'
        config = scan.read_json(ROOT / "site-astro/tools/scan_glance.json")
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            browser = pw.chromium.launch_persistent_context(temp,
                executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                headless=True, viewport={"width": 1920, "height": 1080})
            try:
                page = browser.new_page(); page.set_content(fixture)
                page.evaluate((ROOT / "site-astro/tools/scan_glance_dom.js").read_text("utf8"))
                def measure():
                    dom = page.evaluate("config => scanGlance(config)", config)
                    self.assertFalse(any(f["category"] == "imbalance" for f in dom["failures"]))
                    return [f for f in dom["hints"] if f["category"] == "imbalance"]
                broken = measure()
                self.assertEqual([f["selector"] for f in broken], ["#step-4"])
                self.assertGreater(broken[0]["ratio"], 1.8); self.assertGreater(broken[0]["difference"], 200)
                heights = page.eval_on_selector_all('.step', 'es => es.map(e => e.getBoundingClientRect().height)')
                self.assertEqual(len(set(heights)), 1)  # grid 拉齐的框不能遮住内容高度差。
                self.assertEqual(scan.successful_routes(['/fixture/'],
                    [{"page": "/fixture/", "viewport": f"{w}x{h}", "failures": [], "hints": broken} for w, h in scan.VIEWPORTS]), {'/fixture/'})
                page.add_style_tag(content='.steps{grid-template-columns:1fr}')
                self.assertEqual(measure(), [])
                page.add_style_tag(content='.steps{display:flex;flex-direction:column}.step{width:250px}')
                self.assertEqual(measure(), [])
                page.set_content(fixture.replace(steps[3][1], steps[0][1]))
                self.assertEqual(measure(), [])
                page.set_content('<style>.sides{display:flex;gap:20px}.card{width:250px}p{margin:0;height:100px}</style>'
                    '<main><div class="sides"><div class="card"><p>A</p></div><div class="card"><p>B</p></div></div></main>')
                self.assertEqual(measure(), [])
                # 当前 comp-diagram 的真实外壳：sequence-row > sequence-item > sequence-card。
                sequence = ''.join(f'<div class="sequence-item" id="sequence-{i}"><div class="sequence-card card">'
                    f'<svg width="160" height="160"><rect width="160" height="160"/></svg><div class="sequence-copy">'
                    f'<div class="dg-name">{html.escape(name)}</div><div class="dg-body">{html.escape(text)}</div></div></div></div>'
                    for i, (name, text) in enumerate(steps, 1))
                sequence_fixture = '<style>.sequence-row{display:grid;grid-template-columns:repeat(5,1fr);gap:22px;width:1500px}.sequence-item{display:flex;min-width:0}.sequence-card{padding:8px 14px 12px;flex:1;min-width:0}.dg-name{font:30px/1.25 sans-serif}.dg-body{font:23px/1.45 sans-serif;overflow-wrap:break-word}</style><main><div class="c-diagram c-sequence c-flow"><div class="sequence-row">' + sequence + '</div></div></main>'
                page.set_content(sequence_fixture); self.assertEqual([f["selector"] for f in measure()], ["#sequence-4"])
                self.assertEqual(len(set(page.eval_on_selector_all('.sequence-card', 'es => es.map(e => e.getBoundingClientRect().height)'))), 1)
                page.add_style_tag(content='.sequence-row{grid-template-columns:1fr}')
                self.assertEqual(measure(), [])
                page.add_style_tag(content='.sequence-row{display:flex;flex-direction:column}.sequence-item{width:250px}')
                self.assertEqual(measure(), [])
                quotes = ''.join(f'<blockquote class="ct-card card ct-quote-card" id="quote-{i}"><p class="tb">{html.escape(text)}</p></blockquote>' for i, (_, text) in enumerate(steps, 1))
                quote_fixture = '<style>.ct-quote{display:grid;grid-template-columns:repeat(5,1fr);gap:22px;width:1500px}.ct-quote-card{margin:0;padding:12px;min-width:0;font:23px/1.45 sans-serif}</style><main><div class="c-text ct-quote ct-cols-5">' + quotes + '</div></main>'
                page.set_content(quote_fixture); self.assertEqual([f["selector"] for f in measure()], ["#quote-4"])
                page.add_style_tag(content='.ct-quote{grid-template-columns:1fr}')
                self.assertEqual(measure(), [])
                page.set_content('<style>.feature-group-grid{display:block;position:relative;width:550px;height:900px}.feature-item{position:absolute;width:260px;font:16px/30px sans-serif}</style><main><div class="feature-group-grid feature-masonry-grid"><article id="masonry-long" class="feature-item" style="left:0;top:0;height:900px">' + 'A<br>' * 30 + '</article>' + ''.join(f'<article class="feature-item" style="left:280px;top:{i*210}px;height:180px">' + 'B<br>' * 6 + '</article>' for i in range(4)) + '</div></main>')
                self.assertEqual(measure(), [])
                page.eval_on_selector('.feature-masonry-grid', "e => {e.className='feature-group-grid ct-source_text_card';e.dataset.flow='independent_columns'}")
                self.assertEqual([f["selector"] for f in measure()], ["#masonry-long"])
                for content, blocked in [("", True), ("<p>Some content above a local gap</p>", False)]:
                    page.set_content('<section class="ts-screen" style="width:1200px;height:2400px">' + content + '</section>')
                    dom = page.evaluate("config => scanGlance(config)", config)
                    self.assertEqual(any(f["category"] == "blank" for f in dom["failures"]), blocked)
                    self.assertEqual(any(f["category"] == "blank" for f in dom["hints"]), not blocked)
            finally:
                browser.close()
    def test_clip_uses_painted_boxes_and_reachable_clamp_lines(self):
        from playwright.sync_api import sync_playwright
        config = scan.read_json(scan.HERE / "scan_glance.json") | {"clipOnly": True}
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe', headless=True)
            try:
                page = browser.new_page()
                page.set_content("""<!doctype html><style>
                    body {margin:20px;overflow-x:clip;font:16px/24px sans-serif}
                    .flat {display:contents;overflow:hidden}
                    .crop {height:9px;overflow:hidden}
                    .hc-name {display:block;width:64px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
                    .preview {width:100px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden}
                    </style><div class="flat card"><span id="normal">Visible&#8203; words</span></div>
                    <div style="margin-left:-16px">Inside viewport</div>
                    <div style="overflow:hidden;width:100px;white-space:nowrap"><span id="long">A very long line across the whole viewport</span></div>
                    <div style="position:absolute;left:96vw;white-space:nowrap" id="outside">Real viewport overflow</div>
                    <div class="crop"><div class="flat"><span id="cropped">Cut&#8203; text</span></div></div>
                    <span class="hc-name" title="Full task name"><a href="/task">Full task name</a></span>
                    <span class="hc-name" title="Partial"><a id="partial" href="/task">Partial title only</a></span>
                    <span class="hc-name crop" title="Full task name"><a id="short" href="/task">Full task name</a></span>
                    <span class="hc-name" title="Missing link" id="noLink">Missing link</span>
                    <div class="card"><div class="preview" data-clip="a">Read all these words by expanding</div></div>
                    <button aria-expanded="false" data-clip-for="a">Expand</button>
                    <button data-rep="issue" title="A long question name"><span class="preview">A long ques&#8203;tion name</span></button>
                    <button data-rep="other" title="Different"><span class="preview" id="wrong">A long ques&#8203;tion name</span></button>
                    <div class="preview" id="noMore">No button to read the remaining words</div>
                    <div class="preview crop" id="tooShort" data-clip="b">Cut first line</div>
                    <button aria-expanded="false" data-clip-for="b">Expand</button>""")
                page.eval_on_selector('#long', 'e => e.textContent = e.textContent.repeat(8)')
                page.evaluate((scan.HERE / 'scan_glance_dom.js').read_text('utf8'))
                self.assertCountEqual(page.evaluate("c => scanGlance(c).map(f=>f.selector)", config),
                                      ["#long", "#outside", "#cropped", "#noMore", "#tooShort", "#wrong", "#partial", "#short", "#noLink"])
                page.set_content("""<!doctype html><style>
                    div {width:24px;margin-left:92vw;white-space:nowrap}
                    #flat {display:contents}
                    </style><div><span id="flat">Long text overflowing through contents</span></div>
                    <div id="narrow">Long text overflowing a narrow element</div>
                    <div style="overflow:auto">Long text reachable by scrolling</div>
                    <div style="overflow:hidden">Long text inside a clipping box</div>
                    <div class="tp-ticker__track">Long text on a moving ticker</div>""")
                hints = page.evaluate("c => scanGlance(c).hints.filter(h=>h.category==='overflow').map(h=>h.selector)",
                                      config | {"clipOnly": False})
                self.assertCountEqual(hints, ["#flat", "#narrow"])
            finally: browser.close()

    def test_native_scroll_visibility_keeps_real_clipping_and_blocking(self):
        from playwright.sync_api import sync_playwright
        fixture = '<style>body{margin:0;font:16px/20px sans-serif}.outer{width:160px;overflow:hidden;margin:10px}.scroller{width:160px;height:50px;overflow:auto hidden}.stage{position:relative;width:500px;height:50px}button{height:30px;white-space:nowrap}#panButton{position:absolute;left:120px;top:5px;width:100px}#unreachable{position:absolute;left:-30px;top:25px;white-space:nowrap}.cut{width:80px;height:24px;overflow:hidden;white-space:nowrap}.vertical{width:150px;height:8px;overflow:hidden}.covered{position:relative;width:150px;height:40px}#cover{position:absolute;inset:0;background:white}</style>' \
            '<div class="outer"><div class="scroller" id="scroll"><div class="stage"><button id="panButton"><span id="panText">Slide to read</span></button><span id="unreachable">Cannot reach</span></div></div></div>' \
            '<div class="cut"><span id="badText">Permanently clipped words</span></div>' \
            '<div class="outer" style="width:100px"><div class="scroller" style="width:200px"><div class="stage" style="width:400px"><span id="outerCut" style="position:absolute;left:350px">END</span></div></div></div>' \
            '<div class="outer"><div class="scroller"><div class="stage"><div class="cut"><span id="innerBad">Clipped inside scroll content</span></div><div class="vertical"><span id="verticalText">Vertically clipped</span></div></div></div></div>' \
            '<div class="covered"><button id="blockedButton">Really blocked</button><div id="cover"></div></div>' \
            '<div class="task-compact"><a class="row__title" href="/task/">Task detail</a>' \
            '<p id="taskPurpose" class="cut task-purpose" style="white-space:nowrap;text-overflow:ellipsis" title="Full purpose available in detail">Full purpose available in detail</p></div>'
        config = scan.read_json(ROOT / "site-astro/tools/scan_glance.json")
        with tempfile.TemporaryDirectory(prefix='scan-scroll-', dir=r'E:\Cache') as temp, sync_playwright() as pw:
            browser = pw.chromium.launch_persistent_context(temp, executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe', headless=True, viewport={"width":390,"height":844})
            try:
                page = browser.new_page(); page.route('**/*', lambda route: route.abort()); page.set_content(fixture)
                page.evaluate((ROOT / "site-astro/tools/scan_glance_dom.js").read_text("utf8"))
                dom = page.evaluate("config => scanGlance(config)", config)
                clipped = {f["selector"] for f in dom["failures"] if f["category"] == "clipped"}
                blocked = {f["selector"] for f in dom["failures"] if f["category"] == "blocked"}
                self.assertNotIn("#panText", clipped); self.assertNotIn("#panButton", blocked)
                self.assertNotIn("#taskPurpose", clipped)
                self.assertTrue({"#badText", "#innerBad", "#verticalText", "#unreachable", "#outerCut"}.issubset(clipped))
                self.assertIn("#blockedButton", blocked)
                page.eval_on_selector('#scroll', "e => {const a=e.getBoundingClientRect(),r=document.querySelector('#panText').getBoundingClientRect();e.scrollLeft+=(r.left+r.right-a.left-a.right)/2}")
                reachable = page.wait_for_function("() => {const a=document.querySelector('#scroll'),r=document.querySelector('#panText').getBoundingClientRect(),b=a.getBoundingClientRect();return a.scrollLeft>0&&r.left>=b.left&&r.right<=b.right}")
                self.assertTrue(reachable.json_value())
            finally:
                browser.close()
    def test_closed_details_rows_skipped_but_visible_overlap_and_clip_reported(self):
        from playwright.sync_api import sync_playwright
        # 驾驶舱任务清单的形状：收起的分组里嵌套 details 的 summary 行，排版位置落在下一组标题上，但画面上没画出来。
        fixture = '<style>body{margin:0;font:16px/20px sans-serif}details{display:block}.group{height:24px}'             '.box{width:60px;height:20px;overflow:hidden;white-space:nowrap;margin-top:80px}</style><main>'             '<details class="group" id="g-guard"><summary>守护</summary><div><details><summary><span>卡死自动留现场</span></summary>'             '<p>说明</p></details></div></details><details class="group" id="g-idle"><summary>今天没有安排的</summary></details>'             '<div class="box" id="cut">这一行文字很长一定会被容器裁掉</div></main>'
        config = scan.read_json(ROOT / "site-astro/tools/scan_glance.json")
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            browser = pw.chromium.launch_persistent_context(temp,
                executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                headless=True, viewport={"width": 800, "height": 600})
            try:
                page = browser.new_page()
                def found(prepare=""):
                    page.set_content(fixture); page.evaluate(prepare or "0")
                    page.evaluate((ROOT / "site-astro/tools/scan_glance_dom.js").read_text("utf8"))
                    return sorted((f["category"], f["selector"]) for f in page.evaluate("c => scanGlance(c)", config)["failures"]
                        if f["category"] in ("overlap", "clipped"))
                cut = ("clipped", "#cut")
                self.assertEqual(found(), [cut])
                self.assertEqual(found("delete Element.prototype.checkVisibility"), [cut])  # 没有 checkVisibility 时按 details 结构判断。
                opened = found("document.querySelectorAll('details').forEach(d => d.open = true)")
                self.assertIn(cut, opened)
                self.assertTrue(any(c == "overlap" and s.startswith("#g-guard") for c, s in opened), opened)
            finally:
                browser.close()
    def test_settle_ignores_hidden_lazy_images_and_reports_visible_broken_image(self):
        from playwright.sync_api import sync_playwright
        with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
            browser = pw.chromium.launch_persistent_context(temp,
                executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                headless=True, viewport={"width": 800, "height": 600})
            try:
                page = browser.new_page()
                from PIL import Image
                png = io.BytesIO(); Image.new("RGB", (1, 1)).save(png, format="PNG")
                page.route("https://example.invalid/deferred.png", lambda route: route.fulfill(body=png.getvalue(), content_type="image/png"))
                page.set_content("""<main>
                    <div hidden><img id="hidden" loading="lazy" src="https://example.invalid/hidden.png"></div>
                    <details><summary>Closed</summary><img id="closed" loading="lazy" src="https://example.invalid/closed.png"></details>
                    <img id="zero" loading="lazy" style="width:0;height:0" src="https://example.invalid/zero.png">
                    <img id="offscreen" loading="lazy" style="position:absolute;left:2000px" src="https://example.invalid/offscreen.png">
                    <img id="deferred" loading="lazy" width="20" height="20" style="position:absolute;top:10000px" src="https://example.invalid/deferred.png">
                    <img id="broken" width="120" height="100" src="data:image/png;base64,broken">
                    </main>""")
                self.assertFalse(page.eval_on_selector("#hidden", "i => i.complete"))
                scan.settle(page, [0], set())
                self.assertFalse(page.eval_on_selector("#deferred", "i => i.complete"))
                scan.settle(page, [0], set(), all_images=True)
                self.assertEqual(page.eval_on_selector("#deferred", "i => [i.loading, i.complete, i.naturalWidth]"), ["eager", True, 1])
                self.assertEqual(page.eval_on_selector("#hidden", "i => i.loading"), "lazy")
                page.evaluate((ROOT / "site-astro/tools/scan_glance_dom.js").read_text("utf8"))
                result = page.evaluate("config => window.scanGlance(config)",
                    scan.read_json(ROOT / "site-astro/tools/scan_glance.json"))
                images = [f for f in result["failures"] if f["category"] == "image"]
                self.assertEqual([f["selector"] for f in images], ["#broken"])
            finally:
                browser.close()
    def test_select_modes_include_home(self):
        with tempfile.TemporaryDirectory() as temp:
            dist = Path(temp); hashes = {"/": "a", "/x/": "b"}
            self.assertEqual(scan.select_pages(dist, "changed", hashes, {}), ["/", "/x/"])
            self.assertEqual(scan.select_pages(dist, "changed", hashes, {"/": "a"}), ["/x/"])
            self.assertEqual(scan.select_pages(dist, "all", hashes | {"/cv/": "r", "/cv/live/": "r", "/system/": "r"}, {}), ["/", "/x/"])
            self.assertEqual(scan.select_pages(dist, "/,x/index.html", hashes, {}), ["/", "/x/"])
            with self.assertRaisesRegex(ValueError, "成品缺少页面"):
                scan.select_pages(dist, "/missing/", hashes, {})
            published = {"files": {"index.html": {"sha256": "z"}, "x/index.html": {"sha256": "b"}}}
            with mock.patch.object(scan, "published_manifest", return_value=published):
                self.assertEqual(scan.select_pages(dist, "published-diff", hashes, {}), ["/"])
                self.assertEqual(scan.select_pages(dist, "published-diff", hashes | {"/new/": "c"}, {}), ["/", "/new/"])
            with mock.patch.object(scan, "published_manifest", return_value=None), mock.patch("builtins.print") as output:
                self.assertEqual(scan.select_pages(dist, "published-diff", hashes, {"/": "a"}), ["/x/"])
                self.assertIn("回退 changed", output.call_args.args[0])
    def test_published_uses_git_shared_record(self):
        with tempfile.TemporaryDirectory() as temp, mock.patch.object(scan.subprocess, "check_output", return_value=temp):
            shared = Path(temp) / "wly-oss"; shared.mkdir()
            self.assertIsNone(scan.published_manifest())
            (shared / "published.json").write_text(json.dumps({"manifest": {"files": {"x.html": {"sha256": "a"}}}}))
            self.assertEqual(scan.published_manifest()["files"], {"x.html": {"sha256": "a"}})
    def test_changed_accumulates_consecutive_builds(self):
        with tempfile.TemporaryDirectory() as temp:
            dist = Path(temp); initial = {"/x/": "x1", "/y/": "y1"}
            snapshot = {"html_sha256": initial, "input_html_sha256": initial}
            receipt = dist / ".build-receipt.json"
            receipt.write_text(json.dumps({"rebuilt_pages": ["/x/"]}))
            receipt.write_text(json.dumps({"rebuilt_pages": ["/y/"]}))
            self.assertEqual(scan.select_pages(dist, "changed", {"/x/": "x2", "/y/": "y2"}, scan.scan_baseline(snapshot)), ["/x/", "/y/"])
    def test_failed_and_incomplete_pages_are_rescanned(self):
        hashes = {r: r for r in ("/ok/", "/bad/", "/incomplete/", "/missing/", "/unscanned/")}
        rows = [{"page": r, "viewport": f"{w}x{h}", "failures": []} for r in ("/ok/", "/bad/") for w, h in scan.VIEWPORTS]
        rows[2]["failures"] = [scan.finding("404", "broken link")]
        rows.append({"page": "/incomplete/", "viewport": "1920x1080", "failures": []})
        selected = list(hashes)[:-1]
        result = {"html_sha256": {r: hashes[r] for r in selected}, "input_html_sha256": hashes, "selected_routes": selected, "pages": rows}
        self.assertEqual(scan.scan_baseline(result), {"/ok/": "/ok/"})
        self.assertEqual(scan.select_pages(Path("."), "changed", hashes, scan.scan_baseline(result)), sorted(set(hashes) - {"/ok/"}))
        self.assertEqual(scan.scan_baseline(result | {"failures": [{"page": "/ok/", "category": "404"}]}), {})
        self.assertEqual(scan.successful_routes(selected, rows, False), set())
    def test_retry_codes_require_transport_category(self):
        for code in ("ERR_NO_BUFFER_SPACE", "ERR_ABORTED", "ERR_CONNECTION_RESET"):
            self.assertTrue(scan.retryable_transport({"failures": [scan.finding("transport", code)]}))
            self.assertFalse(scan.retryable_transport({"failures": [scan.finding("scan_error", code)]}))
            for category in ("404", "geometry", "scan_error"):
                self.assertFalse(scan.retryable_transport({"failures": [scan.finding("transport", code), scan.finding(category, "real failure")]}))
    def test_page_receipts_keep_good_bad_and_missing_separate(self):
        selected = ["/good/", "/bad/", "/missing/", "/partial/"]
        rows = [dict(page=p, viewport=f"{w}x{h}", failures=[], hints=[scan.finding("imbalance", "short column")])
                for p in selected[:2] for w, h in scan.VIEWPORTS]
        rows[-1]["failures"] = [scan.finding("clipped", "text clipped")]
        rows.append(dict(page="/partial/", viewport=rows[0]["viewport"], failures=[], hints=[]))
        checks = scan.page_checks(selected, rows, missing={"/missing/"})
        self.assertEqual([p["passed"] for p in checks], [True, False, False, False])
        self.assertEqual([p["errors"][0]["code"] for p in checks[1:]], ["clipped", "missing_output", "scan_incomplete"])
        self.assertEqual(checks[0]["warnings"][0]["code"], "imbalance")
        self.assertFalse(scan.page_checks(["/good/"], rows, unchanged=False)[0]["passed"])
    def test_worker_retry_keeps_attempts_and_uses_second_result(self):
        cases = [("transport", "ERR_ABORTED", [], 2), ("transport", "ERR_CONNECTION_RESET", [scan.finding("transport", "ERR_ABORTED")], 2),
                 ("404", "ERR_ABORTED", [], 1), ("scan_error", "ERR_ABORTED", [], 1), ("transport", "ERR_TIMED_OUT", [], 1),
                 ("mixed", "ERR_ABORTED", [], 1), ("goto", "net::ERR_CONNECTION_RESET", [], 2), ("goto", "ordinary navigation error", [], 1)]
        for category, message, second, count in cases:
            with self.subTest(category=category, message=message), tempfile.TemporaryDirectory() as temp:
                context = mock.MagicMock(); browser = context.__enter__.return_value.chromium.launch_persistent_context.return_value
                pages = [mock.MagicMock(), mock.MagicMock()]; browser.new_page.side_effect = pages
                first = [scan.finding("transport" if category == "mixed" else category, message)]
                if category == "mixed": first.append(scan.finding("404", "real failure"))
                if category == "goto": pages[0].goto.side_effect = RuntimeError(message)
                for page, failures in zip(pages, (first, second)):
                    page.url = "http://127.0.0.1/x/"
                    page.eval_on_selector_all.return_value = []
                    page.evaluate.side_effect = lambda expr, *args, failures=failures: (0 if "scrollHeight" in expr else {"failures": failures, "hints": []})
                with mock.patch("playwright.sync_api.sync_playwright", return_value=context), mock.patch.object(scan, "settle"), mock.patch("PIL.Image.open") as opened:
                    opened.return_value.__enter__.return_value.width = 1920; opened.return_value.__enter__.return_value.height = 1080
                    rows = scan.scan_worker(0, [("/x/", 1920, 1080)], SimpleNamespace(chrome="chrome", out=Path(temp)), "http://127.0.0.1", Path(temp), {}, [])
                self.assertEqual(browser.new_page.call_count, count)
                self.assertTrue(pages[0].close.called)
                if count == 2:
                    self.assertEqual(rows[0]["failures"], second)
                    self.assertEqual(len(rows[0]["attempts"]), 2)
                    self.assertEqual(rows[0]["attempts"][0]["failures"][0]["message"], message)
                    self.assertEqual(rows[0]["attempts"][0]["failures"][0]["category"], "transport")
                    self.assertNotEqual(rows[0]["attempts"][0]["screenshot"], rows[0]["attempts"][1]["screenshot"])
                    json.dumps(rows)
                else: self.assertNotIn("attempts", rows[0])
    def test_links_include_absolute_local_single_quote_and_self_anchor(self):
        with tempfile.TemporaryDirectory() as temp:
            dist = Path(temp); result = dist / "result.json"
            (dist / "x.html").write_text("<p id='yes'>yes</p><a href='#yes'>self</a>"
                "<a href='https://www.wly0829.cn/x.html#yes'>local</a><a href='#missing'>bad</a><div data-href='run'></div>")
            subprocess.run([sys.executable, "-B", str(ROOT / "site-astro/tools/link_check.py"),
                str(result), "--dist", str(dist), "--skip", ""], check=True, capture_output=True)
            self.assertEqual([item["href"] for item in json.loads(result.read_text("utf8"))["items"]], ["#missing"])
    def test_links_accept_card_ids_drawn_from_page_data(self):
        # 项目页的卡片由同目录 content.js 的 PAGE_DATA 在运行时画出，id 写在数据里，不在静态 HTML 里
        with tempfile.TemporaryDirectory() as temp:
            dist = Path(temp); result = dist / "result.json"; (dist / "p").mkdir()
            (dist / "p" / "content.js").write_text('window.PAGE_DATA = {"卡": [{"id": "卡-02", "detail": ["一", "二"]}]};', encoding="utf-8")
            (dist / "p" / "卡.html").write_text('<body data-page="卡"></body>', encoding="utf-8")
            (dist / "x.html").write_text("<a href='/p/卡.html#卡-02'>card</a><a href='/p/卡.html#卡-02-detail-1'>detail</a>"
                "<a href='/p/卡.html#卡-09'>bad</a>", encoding="utf-8")
            subprocess.run([sys.executable, "-B", "-X", "utf8", str(ROOT / "site-astro/tools/link_check.py"),
                str(result), "--dist", str(dist), "--skip", ""], check=True, capture_output=True)
            self.assertEqual([item["href"] for item in json.loads(result.read_text("utf8"))["items"]], ["/p/卡.html#卡-09"])

    def test_links_check_anchors_created_by_live_page_scripts(self):
        with tempfile.TemporaryDirectory() as temp:
            dist = Path(temp); result = dist / "result.json"
            fixtures = {
                "chats": "board.card('done', {ids: {el: 'recent'}});",
                "items": "for (const kind of ['closed', 'reports']) {\n"
                         "  const c = board.card(kind, {ids: {el: kind}});\n}",
                "agents": "",
                "project": "function block(key, kind) { el.id = key; }\n"
                           "function graphBlock(key, label) { const b = block(key, 'figs'); }\n"
                           "// unused.js is not loaded\n"
                           "const legacy = ['./legacy.js', './legacy.css'];\n"
                           "const equipment = pair('https://oss.example/releases/deadbeef/live/project/equipment.js', 'https://oss.example/releases/deadbeef/live/project/equipment.css');\n"
                           "const backup = pair('/live/project/backup-and-launcher.js', '/live/project/backup-and-launcher.css');\n"
                           "const frost = { js: [...backup.js, '/live/project/frost.js'], css: [...backup.css, '/live/project/frost.css'] };\n"
                           "const site = pair('/live/project/site-readings.js');\n"
                           "plugin.js.map(script => import(script));\n"
                           "if (location.hash === '#artifacts') block('artifacts', 'rows');\n"
                           "if (location.hash === '#missing') showNotice();",
            }
            for route, script in fixtures.items():
                directory = dist / "live" / route; directory.mkdir(parents=True)
                (directory / "index.html").write_text(
                    f'<script defer src="/releases/current/live/{route}/page.js"></script>', encoding="utf-8")
                (directory / "page.js").write_text(script, encoding="utf-8")
            (dist / "live/agents/index.html").write_text('<script src="./hours.js"></script>', encoding="utf-8")
            (dist / "live/agents/hours.js").write_text('const s = `<section id="hours">`;', encoding="utf-8")
            (dist / "live/project/legacy.js").write_text('const s = `<section id="legacy">`;', encoding="utf-8")
            (dist / "live/project/equipment.js").write_text("const card = (key, title) => { const b = graph(key, title); }; card('now', 'status');", encoding="utf-8")
            (dist / "live/project/backup-and-launcher.js").write_text('const s = `<section id="backup">`;', encoding="utf-8")
            (dist / "live/project/frost.js").write_text('const s = `<section id="frost">`;', encoding="utf-8")
            (dist / "live/project/site-readings.js").write_text('const s = `<section id="readings">`;', encoding="utf-8")
            (dist / "live/project/unused.js").write_text('const s = `<section id="missing">`;', encoding="utf-8")
            links = ("/live/agents/#hours", "/live/project/?id=proxyclean#now", "/live/project/?id=legacy#legacy",
                     "/live/project/?id=backup#backup", "/live/project/?id=frost#frost", "/live/project/?id=wly0829.cn#readings",
                     "/live/chats/#recent", "/live/items/#closed", "/live/items/#reports",
                     "/live/project/?id=demo#artifacts", "/live/project/?id=demo#missing")
            (dist / "index.html").write_text("".join(f'<a href="{link}">read</a>' for link in links), encoding="utf-8")
            subprocess.run([sys.executable, "-B", "-X", "utf8", str(ROOT / "site-astro/tools/link_check.py"),
                str(result), "--dist", str(dist), "--skip", ""], check=True, capture_output=True)
            self.assertEqual([item["href"] for item in json.loads(result.read_text("utf8"))["items"]], [links[-1]])

class ScanProxyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="scan-proxy-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name); self.counts = Counter(); self.ports = set(); self.active = self.peak = 0
        self.dist = self.root / "dist"; self.dist.mkdir()
        self.lock = threading.Lock(); self.body = b"complete-object-bytes"; owner = self
        class Upstream(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            def log_message(self, *args): pass
            def do_GET(self):
                with owner.lock:
                    owner.counts[self.path] += 1; attempt = owner.counts[self.path]; owner.ports.add(self.client_address[1])
                    owner.active += 1; owner.peak = max(owner.peak, owner.active)
                try:
                    if "always-disconnect" in self.path or ("disconnect" in self.path and attempt == 1):
                        self.close_connection = True; self.connection.shutdown(socket.SHUT_RDWR); self.connection.close(); return
                    if "slow" in self.path and ("once" not in self.path or attempt == 1): time.sleep(.08)
                    status = 404 if "missing" in self.path else 200
                    body = b"not-found" if status == 404 else owner.body
                    if "large" in self.path: body = b"x" * (4 * 1024 * 1024)
                    self.send_response(status); self.send_header("Content-Type", "image/png")
                    self.send_header("Content-Length", str(len(body))); self.end_headers()
                    if "truncate" in self.path and attempt == 1:
                        self.wfile.write(body[:3]); self.wfile.flush()
                        self.close_connection = True; self.connection.shutdown(socket.SHUT_RDWR); self.connection.close(); return
                    self.wfile.write(body)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError): self.close_connection = True
                finally:
                    with owner.lock: owner.active -= 1
        self.upstream = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Upstream)
        threading.Thread(target=self.upstream.serve_forever, kwargs={"poll_interval": .01}, daemon=True).start()
        self.addCleanup(self.stop, self.upstream)
        self.host = f"http://127.0.0.1:{self.upstream.server_port}"
        patcher = mock.patch.dict(scan.UPSTREAMS, oss=self.host); patcher.start(); self.addCleanup(patcher.stop)
    @staticmethod
    def stop(server):
        server.shutdown(); server.server_close()
        if hasattr(server, "upstream_pool"): server.upstream_pool.clear()
    def proxy(self, manifest=None):
        server = scan.make_server(self.dist, self.root / "scan", manifest=manifest)
        threading.Thread(target=server.serve_forever, kwargs={"poll_interval": .01}, daemon=True).start()
        self.addCleanup(self.stop, server)
        return server
    @staticmethod
    def path(name): return "/releases/test/assets/_fingerprinted/" + name + ".png"
    def fetch(self, server, name):
        try: response = urllib.request.urlopen(server.base + "/__proxy/oss" + self.path(name), timeout=5)
        except urllib.error.HTTPError as error: response = error
        with response: return response.status, response.read()
    def test_upstream_disconnect_and_truncated_body_retry_transparently(self):
        server = self.proxy()
        for name in ("disconnect", "truncate"):
            with self.subTest(name=name):
                self.assertEqual(self.fetch(server, name), (200, self.body))
                self.assertEqual(self.counts[self.path(name)], 2)
                self.assertEqual(server.proxy_results[self.host + self.path(name)]["status"], 200)
    def test_real_404_is_not_retried_or_cached_as_success(self):
        server = self.proxy()
        self.assertEqual(self.fetch(server, "missing"), (404, b"not-found"))
        self.assertEqual(self.counts[self.path("missing")], 1)
        record = server.proxy_results[self.host + self.path("missing")]
        self.assertEqual((record["kind"], record["status"]), ("http", 404))
    def test_slow_upstream_retries_and_exhausted_timeout_stays_transport(self):
        timeout = scan.urllib3.Timeout
        with mock.patch.object(scan.urllib3, "Timeout", side_effect=lambda **kw: timeout(connect=.1, read=.02, total=.2)):
            server = self.proxy()
            self.assertEqual(self.fetch(server, "slow-once"), (200, self.body))
            self.assertEqual(self.counts[self.path("slow-once")], 2)
            self.assertEqual(self.fetch(server, "slow-always")[0], 502)
        self.assertEqual(self.counts[self.path("slow-always")], 3)
        self.assertEqual(server.proxy_results[self.host + self.path("slow-always")]["kind"], "transport")
    def test_manifest_hash_and_cross_server_cache_reuse(self):
        url = self.host + self.path("object")
        manifest = {"oss": {"objects": {"missing-local.png": {"url": url, "sha256": hashlib.sha256(self.body).hexdigest()}}}}
        first = self.proxy(manifest); self.assertEqual(self.fetch(first, "object"), (200, self.body))
        second = self.proxy(manifest); self.assertEqual(self.fetch(second, "object"), (200, self.body))
        self.assertEqual(self.counts[self.path("object")], 1)
        next(p for p in first.oss_cache.iterdir() if not p.suffix).write_bytes(b"corrupt-cache")
        self.assertEqual(self.fetch(second, "object"), (200, self.body))
        self.assertEqual(self.counts[self.path("object")], 2)
        missing = {"oss": {"objects": {"missing-local.png": {"url": self.host + self.path("missing"), "sha256": hashlib.sha256(self.body).hexdigest()}}}}
        missing_server = self.proxy(missing)
        self.assertEqual(self.fetch(missing_server, "missing"), (404, b"not-found"))
        self.assertEqual(self.counts[self.path("missing")], 1)
        manifest["oss"]["objects"]["missing-local.png"]["sha256"] = "0" * 64
        bad = self.proxy(manifest); status, _ = self.fetch(bad, "object")
        self.assertEqual(status, 502); self.assertEqual(bad.proxy_results[url]["kind"], "object_error")
    def test_exhausted_disconnect_is_transport_and_only_it_changes_image_category(self):
        server = self.proxy(); self.assertEqual(self.fetch(server, "always-disconnect")[0], 502)
        url = self.host + self.path("always-disconnect")
        self.assertEqual(server.proxy_results[url]["kind"], "transport")
        items = [scan.finding("image", "image not loaded") | {"currentSrc": u, "src": u}
                 for u in (server.base + "/__proxy/oss" + self.path("always-disconnect"), "http://wrong/image.png", "")]
        result = scan.classify_images(items, server.proxy_results)
        self.assertEqual([item["category"] for item in result], ["transport", "image", "image"])
        self.assertTrue(scan.retryable_transport({"failures": result[:1]}))
        self.assertFalse(scan.retryable_transport({"failures": result}))
        fallback = scan.finding("image", "src only") | {"currentSrc": "", "src": items[0]["src"]}
        self.assertEqual(scan.classify_images([fallback], server.proxy_results)[0]["category"], "transport")
        other = self.host + self.path("other")
        for kind, status, address in (("transport", 502, other), ("http", 200, other), ("http", 404, other), ("transport", 502, "")):
            frame = scan.finding("image", "image frame") | {"imageSources": [items[0]["src"], address]}
            records = server.proxy_results | {other: {"kind": kind, "status": status}}
            failures = scan.classify_images([frame], records)
            retry = kind == "transport" and bool(address)
            self.assertEqual(failures[0]["category"], "transport" if retry else "image")
            self.assertEqual(scan.retryable_transport({"failures": failures}), retry)
        for kind, status in (("http", 404), ("object_error", 502), ("http", 200)):
            image = scan.finding("image", "bad image") | {"currentSrc": url, "src": url}
            self.assertEqual(scan.classify_images([image], {url: {"kind": kind, "status": status}})[0]["category"], "image")
    def test_upstream_concurrency_is_bounded_and_connections_reused(self):
        server = self.proxy()
        self.assertEqual(server.upstream_pool.connection_pool_kw['maxsize'], 12)
        self.assertEqual(server.live_pool.connection_pool_kw['maxsize'], 4)
        with ThreadPoolExecutor(max_workers=16) as pool:
            results = list(pool.map(lambda n: self.fetch(server, "slow-" + str(n)), range(24)))
        self.assertEqual(results, [(200, self.body)] * 24)
        self.assertLessEqual(self.peak, 12); self.assertGreater(self.peak, 1)
        self.assertLessEqual(len(self.ports), 12)
    def test_client_disconnect_does_not_emit_server_traceback(self):
        server = self.proxy(); output = io.StringIO()
        with contextlib.redirect_stderr(output):
            client = socket.create_connection(("127.0.0.1", server.server_port))
            client.sendall(("GET /__proxy/oss" + self.path("large") + " HTTP/1.1\r\nHost: local\r\n\r\n").encode())
            deadline = time.monotonic() + 5
            while not self.counts[self.path("large")] and time.monotonic() < deadline: time.sleep(.01)
            client.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("HH", 1, 0)); client.close()
            deadline = time.monotonic() + 5
            while self.host + self.path("large") not in server.proxy_results and time.monotonic() < deadline: time.sleep(.01)
            while not server.proxy_stats["client_disconnects"] and time.monotonic() < deadline: time.sleep(.01)
        self.assertIn(self.host + self.path("large"), server.proxy_results)
        self.assertEqual(server.proxy_stats["client_disconnects"], 1)
        self.assertNotIn("Traceback", output.getvalue())

    def test_mobile_390_hash_and_sticky_topbar_probing(self):
        from playwright.sync_api import sync_playwright
        config = scan.read_json(ROOT / "site-astro/tools/scan_glance.json")
        # 1) End-to-end scan_worker on 390x844 with #hash scroll during load/settle + fixed #topbar.
        page_html = """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
        <style>
          body{margin:0;font:16px/24px sans-serif}
          #topbar{position:fixed;inset:0 0 auto 0;height:84px;z-index:100;background:#fff;display:flex;align-items:center;padding:0 12px;box-sizing:border-box}
          main{padding-top:100px}
          .sec{height:700px;padding:12px}
          button{height:36px}
        </style>
        <header id="topbar" class="topbar"><button id="nav-btn" type="button">Menu</button></header>
        <main>
          <section class="sec" id="section-1"><button id="btn-1" type="button">First</button></section>
          <section class="sec" id="section-2"><button id="btn-2" type="button">Second</button></section>
          <section class="sec" id="section-3"><button id="btn-3" type="button">Third</button></section>
        </main>
        <script>
          setTimeout(() => {
            location.hash = '#section-2';
            document.getElementById('section-2').scrollIntoView({ block: 'start', behavior: 'instant' });
          }, 50);
        </script>"""
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); dist = root / "dist"; (dist / "hash-page").mkdir(parents=True)
            (dist / "hash-page/index.html").write_text(page_html, encoding="utf-8")
            out = root / "out"; (out / "screenshots").mkdir(parents=True)
            server = scan.make_server(dist, out)
            threading.Thread(target=server.serve_forever, kwargs={"poll_interval": .01}, daemon=True).start()
            try:
                args = SimpleNamespace(
                    chrome=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
                    out=out, static_update=False, seam_strips=False, detail_links={},
                )
                rows = scan.scan_worker(0, [("/hash-page/", 390, 844)], args, server.base, root / "scratch", config, [])
                self.assertEqual(len(rows), 1)
                self.assertEqual(rows[0]["failures"], [])
            finally:
                server.shutdown(); server.server_close()

            # 2) Direct scanGlance on 390x320 where barBottom+16 (100px) > innerHeight*0.25 (80px), while scrolled to 1200.
            with sync_playwright() as pw:
                browser = scan.scan_context(pw.chromium, root / "ctx-320",
                    r"C:\Program Files\Google\Chrome\Application\chrome.exe", 390, 320)
                try:
                    page = browser.new_page()
                    page.set_content("""<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
                    <style>
                      body{margin:0;font:16px/24px sans-serif}
                      #topbar{position:fixed;inset:0 0 auto 0;height:84px;z-index:100;background:#fff}
                      #nav-btn{position:absolute;left:12px;top:16px;height:36px}
                      main{position:relative;height:2000px}
                      .probe-btn{position:absolute;left:20px;height:36px}
                    </style>
                    <header id="topbar" class="topbar"><button id="nav-btn" type="button">Nav</button></header>
                    <main>
                      <button id="b-165" class="probe-btn" style="top:150px" type="button">B1</button>
                      <button id="b-330" class="probe-btn" style="top:315px" type="button">B2</button>
                      <button id="b-650" class="probe-btn" style="top:635px" type="button">B3</button>
                    </main>""")
                    page.evaluate("window.scrollTo({top: 1200, left: 0, behavior: 'instant'})")
                    page.evaluate((ROOT / "site-astro/tools/scan_glance_dom.js").read_text("utf8"))
                    dom = page.evaluate("c => window.scanGlance(c)", config)
                    self.assertEqual([f for f in dom["failures"] if f["category"] == "blocked"], [])
                    # A fixed element failure must NOT have scrollY=1200 added to rect.y.
                    page.locator("#nav-btn").evaluate("e => { e.disabled = true; }")
                    dom2 = page.evaluate("c => window.scanGlance(c)", config)
                    nav_fail = next(f for f in dom2["failures"] if f["selector"] == "#nav-btn")
                    self.assertLess(nav_fail["rect"]["y"], 100)
                    # A normal-flow button truly sitting behind #topbar at page top must still be flagged as blocked.
                    page.locator("#nav-btn").evaluate("e => { e.disabled = false; }")
                    page.locator("main").evaluate("m => m.insertAdjacentHTML('afterbegin', '<button id=\"under-bar\" class=\"probe-btn\" style=\"top:20px\" type=\"button\">Hidden</button>')")
                    dom3 = page.evaluate("c => window.scanGlance(c)", config)
                    self.assertIn("#under-bar", [f["selector"] for f in dom3["failures"] if f["category"] == "blocked"])
                finally:
                    browser.close()

if __name__ == "__main__":
    unittest.main()
