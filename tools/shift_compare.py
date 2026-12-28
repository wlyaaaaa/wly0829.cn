"""逐页比较两份已组装网站的访客画面；缺固定回包时从公网访客接口补齐。"""
import argparse
import base64
import hashlib
import io
import json
import mimetypes
import re
import sys
import time
from collections import deque
from datetime import datetime
from http.client import HTTPException
from pathlib import Path
from subprocess import CalledProcessError
from threading import Event, Thread
from types import SimpleNamespace
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from zoneinfo import ZoneInfo

import psutil
from PIL import Image
from playwright.sync_api import Error as BrowserError, sync_playwright

from shift_compare_report import compare

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from live_detail_samples import DETAILS, LISTS, OTHER_SAMPLE, candidates, detail_gap, listing, samples

SITE = 'https://wly0829.cn'
LOCAL = 'http://127.0.0.1:17382'  # All responses are fulfilled in the capture browser.
MCP = 'https://mcp.wly0829.cn/computer-access/'
LIVE = 'https://live.wly0829.cn/computer-access/live/v1/'
VIEWS = ((1920, 1080), (2560, 1440), (1440, 2560), (1440, 1000), (900, 1200))
VIEW_SCALE = {(2560, 1440): 1.5, (1440, 2560): 1.5}
CPU_LIMIT = 90
PAUSE_POLL_INTERVAL = 60
BUILD_SCRIPTS = ('/scripts/build-site.py', '/site-assembly/组装.py')
INIT = """try {
  localStorage.setItem('wly-site-self','1');
  sessionStorage.setItem('wly-live-view','public');
} catch {}
let seed = 18417;
Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
if (location.pathname === '/' && new URLSearchParams(location.search).has('p')) {
  // Take the already supported still-panel path before the shaders start.
  Object.defineProperty(window, 'HOME', {configurable: true, set(home) {
    Object.defineProperty(window, 'HOME', {configurable: true, writable: true, value: home});
    home?.screen?.still?.();
  }});
}
"""
SNAPSHOT_STYLE = '.card__glow > .glow, .piece__glow, .mo-dust { visibility: hidden !important; }'
# The root effects layer also contains DOM petals and dust outside its canvases.
ROOT_STYLE = SNAPSHOT_STYLE + '''
  .fx, canvas { opacity: 0 !important; }
  .screen-face { transition: none !important; }
  .screen-panel .screen-cell > span { animation: none !important; transition: none !important; }
'''


def read(path):
    return json.loads(path.read_text('utf-8-sig'))


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf8')


def route_name(rel):
    return '/' + (rel[:-10] if rel.endswith('index.html') else rel)


class Dist:
    def __init__(self, root):
        self.root = root.resolve()
        self.identity = read(root / 'release-identity.json')
        manifest = read(root / 'release-manifest.json')
        self.cloud = manifest.get('oss', {})
        self.references = {}
        self.objects = {row['url']: root / rel for rel, row in self.cloud.get('objects', {}).items()
                        if (root / rel).is_file()}
        self.pages = {route_name(rel) for rel in manifest['files'] if rel.endswith('.html')}

    def file(self, url):
        path = unquote(urlsplit(url).path)
        file = (self.root / path.lstrip('/')).resolve()
        if file.is_relative_to(self.root):
            if path.endswith('/') or file.is_dir():
                return file / 'index.html'
            return file


class Replay:
    def __init__(self, dist, objects, packets):
        self.dist, self.objects, self.packets = dist, objects, packets
        self.missing = set()
        self.clipped = None
        self.pending = set()
        self.last = time.monotonic()

    def begin(self, req):
        if req.resource_type != 'ping':
            self.pending.add(req)
            self.last = time.monotonic()

    def end(self, req):
        if req in self.pending:
            self.pending.remove(req)
            self.last = time.monotonic()

    def route(self, route):
        req = route.request
        if req.method not in ('GET', 'HEAD'):
            return route.abort()
        url = req.url.split('?')[0]
        parts = urlsplit(req.url)
        local = req.url.startswith(LOCAL + '/')
        if req.is_navigation_request() and not local:
            self.missing.add('非本机页面 ' + parts.path)
            return route.abort()
        file = self.objects.get(url)
        if not file and url in self.dist.references:
            file = self.dist.reference_file(url, self.dist.references[url])
            if not file:
                self.missing.add(url)
                return route.abort()
        if not file and (local or url.startswith((SITE + '/', 'https://www.wly0829.cn/'))):
            file = self.dist.file(req.url)
        if file and file.is_file():
            mime = mimetypes.guess_type(file.name)[0] or 'application/octet-stream'
            headers = {'Access-Control-Allow-Origin': '*', 'Content-Type': mime}
            if mime.startswith('text/') or mime in ('application/javascript', 'application/json'):
                headers['Content-Type'] += '; charset=utf-8'
            if req.method == 'HEAD':
                return route.fulfill(headers={**headers, 'Content-Length': str(file.stat().st_size)})
            # Range reads matter for local video controls and for seeking in preview.
            if match := re.fullmatch(r'bytes=(\d+)-(\d*)', req.headers.get('range', '')):
                size = file.stat().st_size
                start, end = int(match[1]), min(size - 1, int(match[2] or size - 1))
                if start > end:
                    return route.fulfill(status=416, headers={**headers, 'Content-Range': f'bytes */{size}'})
                with file.open('rb') as stream:
                    stream.seek(start)
                    body = stream.read(end - start + 1)
                return route.fulfill(status=206, headers={**headers, 'Content-Range': f'bytes {start}-{end}/{size}'}, body=body)
            return route.fulfill(path=file, headers=headers)

        target = req.url
        if local:
            path_query = parts.path + ('?' + parts.query if parts.query else '')
            if parts.path.startswith('/__live/'):
                target = LIVE + path_query.removeprefix('/__live/')
            elif parts.path.startswith('/__computer/'):
                target = MCP + 'api/' + path_query.removeprefix('/__computer/')
            elif parts.path == '/__status':
                target = MCP + 'api/status' + path_query.removeprefix('/__status')
            else:
                target = SITE + path_query
        if target.startswith(LIVE):
            parsed = urlsplit(target)
            query = urlencode(sorted((k, v) for k, v in parse_qsl(parsed.query, keep_blank_values=True) if k != 'opened'))
            target = parsed._replace(query=query).geturl()
        public_read = req.method == 'GET' and target.startswith(LIVE) and req.resource_type in ('xhr', 'fetch')
        if packet := self.packets.get(target):
            if packet['status'] in (202, 429) or packet['status'] >= 500:
                self.missing.add(target if public_read else f"固定回包 HTTP {packet['status']} {urlsplit(target).path}")
            headers = {**packet['headers'], 'access-control-allow-origin': '*'}
            return route.fulfill(status=packet['status'], headers=headers, body=base64.b64decode(packet['body']))
        if public_read:
            self.missing.add(target)
            return route.fulfill(status=404)
        if req.resource_type in ('document', 'stylesheet', 'script', 'font', 'image', 'media', 'xhr', 'fetch'):
            if (local or target.startswith((LIVE, MCP, SITE + '/')) or '.oss.aliyuncs.com' in parts.netloc):
                if not parts.path.endswith('/favicon.ico'):
                    self.missing.add(parts.netloc + parts.path + ('?' + parts.query if parts.query else ''))
        return route.fulfill(status=404) if local else route.abort()


def settle(page, replay, quiet=.45):
    deadline = time.monotonic() + 15
    while replay.pending or time.monotonic() - replay.last < quiet:
        if time.monotonic() > deadline:
            raise RuntimeError('固定回包或资源未完成加载')
        page.wait_for_timeout(60)
    page.evaluate('() => document.fonts.ready.then(() => true)')


def scroll_through(page):
    y = 0
    for _ in range(180):
        page.evaluate('visualCompare.eager()')
        actual, height, view = page.evaluate('y => visualCompare.scroll(y)', y)
        if actual + view >= height - 2:
            break
        y = actual + int(view * .86)
    # Drawing a long page at once can skip a card's intersection callback
    # during the scroll sweep. Visit any still-unrevealed, visible card.
    hidden_cards = page.locator('.wall .piece:visible:not(.is-in)')
    while hidden_cards.count():
        card = hidden_cards.first.element_handle()
        card.evaluate("el => el.scrollIntoView({block:'center', behavior:'instant'})")
        page.wait_for_function("el => el.classList.contains('is-in')", arg=card, timeout=5000)
    # 插画和按钮图都下完再拍：没下完时图位只剩米色底和黑字标题、按钮是白底字牌，拍下来会被当成改坏。
    # 等不到就落成这一场的 error（记“未拍全”），不当差别。
    page.wait_for_function("""() => [...document.querySelectorAll('img[data-cover-pending]')]
        .every(i => i.hasAttribute('data-cover-error') || !i.getClientRects().length) &&
      [...document.querySelectorAll('#pictures :is(.pill--art, .more.art)')]
        .every(c => c.classList.contains('has-button-art') || !c.getClientRects().length)""", timeout=30000)
    # 长页末图下载完时可能已经滚出视口。回顶前让它重新进入视口，等正文图淡入。
    hidden = page.locator('html.mo-hide #pictures > .picture:has(> .more):not([data-initial-cover], .mo-shown)')
    for section in hidden.element_handles():
        section.evaluate("el => el.scrollIntoView({block:'center', behavior:'instant'})")
        page.wait_for_function("""el => {
          const img = el.querySelector(':scope > img');
          return el.classList.contains('mo-shown') && img?.complete && img.naturalWidth > 0 &&
            parseFloat(getComputedStyle(img).opacity) > .999;
        }""", arg=section, timeout=6500)
    page.evaluate('visualCompare.scroll(0)')
    page.wait_for_function("""() => scrollY <= 1 &&
      document.querySelector('#topbar')?.dataset.state !== 'compact'""", timeout=5000)
    page.evaluate('visualCompare.note()')


def root_ready(page):
    page.wait_for_function("""() => document.querySelector('.stage.secondary-ready') &&
      !document.documentElement.classList.contains('home-opening') &&
      !document.querySelector('.screen-panel .held') &&
      [...document.querySelectorAll('img.screen-face')].every(i => i.hidden || i.classList.contains('shown'))""",
                           timeout=18000)


def frames(page, image, route, replay):
    root = route == '/' and page.locator('.stage').count() > 0
    observations, layout = {}, {}
    positions = page.evaluate("""() => {
      const max = document.documentElement.scrollHeight - innerHeight;
      return [0, Math.round(max / 2), max];
    }""") if root else [0]
    for i, position in enumerate(positions):
        page.evaluate('y => visualCompare.scroll(y)', position)
        offset = i * page.viewport_size['height']
        raw = page.evaluate('offset => visualCompare.observe(offset)', offset)
        prefix = f'{i + 1}/' if root else ''
        observations.update({prefix + key: value for key, value in raw.items()})
    if not root:
        page.add_style_tag(content=SNAPSHOT_STYLE)
        page.evaluate('visualCompare.freeze()')
        page.screenshot(path=image, full_page=True, caret='hide', scale='css', timeout=60000)
        if route.startswith('/live/') and page.viewport_size['width'] == 900:
            scanner = Path(__file__).resolve().parents[1] / 'site-astro/tools'
            page.evaluate((scanner / 'scan_glance_dom.js').read_text('utf8') + '\n;void 0;')
            layout, replay.clipped = page.evaluate(
                'config => [visualCompare.measure(0, false), window.scanGlance(config)]',
                dict(read(scanner / 'scan_glance.json'), clipOnly=True))
            return layout, observations
        return page.evaluate('visualCompare.measure(0, false)'), observations

    # The site's existing camera preview pins the authored composition without
    # changing the preceding observation of the normal, scroll-driven page.
    width, height = (page.viewport_size[key] for key in ('width', 'height'))
    merged = Image.new('RGB', (width, 3 * height), 'white')
    for i, progress in enumerate((0, .5, 1)):
        page.goto(f'{LOCAL}/?p={progress:g}', wait_until='load', timeout=35000)
        settle(page, replay)
        root_ready(page)
        if page.evaluate('window.HOME?.progress?.()') != progress:
            raise RuntimeError('首页未停在指定镜头进度')
        page.add_style_tag(content=ROOT_STYLE)
        page.evaluate('visualCompare.freeze()')
        stable = page.evaluate('offset => visualCompare.measure(offset, true)', i * height)
        layout.update({f'{i + 1}/{key}': value for key, value in stable.items()})
        data = page.screenshot(caret='hide', scale='css', timeout=60000)
        with Image.open(io.BytesIO(data)) as photo:
            merged.paste(photo, (0, i * height))
    merged.save(image)
    return layout, observations


def scene_row(requested, viewport):
    width, height = viewport
    return dict(key=f'{requested}|{width}x{height}', path=requested, width=width, height=height, actual=requested, ok=False,
                image=None, missing=[], cpu_before=None, cpu_after=None)


def scenario(ctx, dist, objects, packets, clock, row, image, listings, paired):
    requested = row['path']
    route_path = urlsplit(requested).path
    if route_path not in dist.pages and not dist.file(requested).is_file():
        return dict(row, absent=True, ok=True)
    replay = Replay(dist, objects, packets)
    def open_page():
        page = ctx.new_page()
        page.route('**/*', replay.route)
        page.on('request', replay.begin)
        for event in ('requestfinished', 'requestfailed'):
            page.on(event, replay.end)
        page.clock.set_fixed_time(clock)
        return page

    def visit(parent):
        with open_page() as source:
            response = source.goto(LOCAL + parent, wait_until='load', timeout=25000)
            settle(source, replay)
            row.setdefault('listings', []).append(dict(requested=parent, actual=source.url.removeprefix(LOCAL)))
            if not response or response.status != 200 or replay.missing:
                raise RuntimeError('取样列表缺页面、资源或固定回包')
            return listing(source, parent)

    page = open_page()
    try:
        choices = iter(())
        if route_path in DETAILS and requested == route_path:
            if row['key'] in paired:
                requested = paired[row['key']]
            else:
                choices = candidates(route_path, visit, listings)
                requested = next(choices, None)
                if not requested:
                    raise RuntimeError('所查上级列表未给出公开详情样例')
        while True:
            page.bring_to_front()  # This is the disposable, windowless Chrome.
            if route_path in DETAILS:
                row['sample'] = requested
            response = page.goto(LOCAL + requested, wait_until='load', timeout=35000)
            if not response or response.status != 200:
                raise RuntimeError(f"页面 HTTP {response.status if response else '无响应'}")
            settle(page, replay)
            if route_path not in DETAILS or replay.missing: break
            gap = detail_gap(page, route_path, requested)
            if gap not in OTHER_SAMPLE or not (alternate := next(choices, None)): break
            row.setdefault('other_samples', []).append(dict(sample=requested, landing=page.url.removeprefix(LOCAL), reason=gap))
            requested = alternate
        if page.locator('html.mo-on, html.mo-hide').count():
            # The shared motion runtime starts its ambient layer 1.8 s after opening.
            page.wait_for_function('() => performance.now() >= 3000', timeout=5000)
        if route_path == '/' and page.locator('.stage').count():
            root_ready(page)
        else:
            scroll_through(page)
        settle(page, replay)
        if page.locator('.wall .piece').count():
            page.wait_for_function("() => !document.querySelector('.wall .piece.mo-entering')", timeout=9000)
        row['actual'] = page.url.removeprefix(LOCAL)
        if route_path in LISTS and not replay.missing and urlsplit(page.url).path == route_path:
            if (route_path not in DETAILS or not detail_gap(page, route_path, requested)) and (links := samples(page)):
                listings.setdefault(requested.split('#')[0], {}).update(links)
        elements, animations = frames(page, image, urlsplit(row['actual']).path, replay)
        if replay.clipped is not None:
            row['clipped'] = replay.clipped
        row.update(elements=elements, animations=animations, image=image.name)
        if route_path in DETAILS and (gap := detail_gap(page, route_path, requested)):
            row['error'] = gap
    except (BrowserError, RuntimeError) as error:
        row['error'] = str(error).splitlines()[0]
    finally:
        row['actual'] = page.url.removeprefix(LOCAL)
        page.close()
    row['missing'] = sorted(replay.missing)
    row['ok'] = not (row.get('error') or row['missing'])
    return row


def build_running():
    for proc in psutil.process_iter():
        try:
            if proc.name().lower().startswith(('python', 'py.exe')) and any(
                    ('/' + arg.replace('\\', '/').lower()).endswith(BUILD_SCRIPTS) for arg in proc.cmdline()):
                return True
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            continue
    return False


def watch_build(stop, seen):
    while not stop.wait(.5):
        if build_running():
            seen.set()
            return


def wait_for_resume(pause_file):
    if pause_file and pause_file.exists():
        print(f'拍摄已暂停：{pause_file}', flush=True)
        while pause_file.exists():
            time.sleep(PAUSE_POLL_INTERVAL)
        print('暂停标记已删除，继续拍摄', flush=True)


def capture(browser, dist, rows, out, objects, packets, clock, pause_file, paired):
    began = time.monotonic()
    pending, listings = deque(rows), {}
    version = dist.identity['release_id']
    source = dist.identity.get('source_commit', 'Unknown')
    print(f'本机成品 {version} · 源码 {source} · Chrome {browser.version}', flush=True)
    script = Path(__file__).with_name('shift_compare_page.js').read_text('utf8')
    while pending:
        row = pending.popleft()
        width, height = row['width'], row['height']
        wait_for_resume(pause_file)
        cpu_before = psutil.cpu_percent(.25)
        build_before = build_running()
        image = out / (hashlib.sha256(row['key'].encode()).hexdigest()[:16] + '.png')
        stop, seen = Event(), Event()
        watcher = Thread(target=watch_build, args=(stop, seen))
        watcher.start()
        try:
            ctx = browser.new_context(viewport={'width': width, 'height': height}, locale='zh-CN',
                                      timezone_id='Asia/Shanghai', service_workers='block',
                                      device_scale_factor=VIEW_SCALE.get((width, height), 1))
            try:
                ctx.add_init_script(INIT)
                ctx.add_init_script(script)
                shot = scenario(ctx, dist, objects, packets, clock, dict(row), image, listings.setdefault((width, height), {}), paired)
                if shot.get('sample'):
                    paired.setdefault(row['key'], shot['sample'])
                cpu_after = psutil.cpu_percent(.25)
            finally:
                ctx.close()
        finally:
            stop.set()
            watcher.join()
        busy = (max(cpu_before, cpu_after) >= CPU_LIMIT or build_before
                or seen.is_set() or build_running())
        row.update(shot, cpu_before=cpu_before, cpu_after=cpu_after, busy=busy)
        if not row['ok']:
            print(f"未拍全 {row['path']} {width}×{height} {row.get('error', '')} 缺资源或回包 {len(row['missing'])}", flush=True)
        if not any((other['width'], other['height']) == (width, height) for other in pending):
            print(f'{width}×{height} 完成', flush=True)
    if read(dist.root / 'release-identity.json') != dist.identity:
        raise RuntimeError(f'拍摄期间成品已换版：{dist.root}')
    elapsed = round(time.monotonic() - began, 2)
    print(f"场景 {len(rows)} · 完整 {sum(row['ok'] for row in rows)} · 拍摄 {elapsed:.2f} 秒", flush=True)
    return dict(version=version, source=source, browser=browser.version, seconds=elapsed,
                rows=rows, session_kind='local_render', busy_ok=True)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def prepare_references(dists, out, offline):
    """Resolve preserved pages' exact object URLs only when Chrome asks for them."""
    if not any(dist.cloud.get('reference_keys') for dist in dists):
        return
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'site-astro/tools'))
    from publish_site import previous_objects, retention, selected_publish, verified_old_asset
    try:
        registered = previous_objects({'objects': {}})
    except (OSError, CalledProcessError, KeyError, ValueError):
        registered = {}
    opener = None if offline else build_opener(ProxyHandler({}), NoRedirect())
    evidence = {}

    def load(url, rel):
        key = unquote(urlsplit(url).path.lstrip('/'))
        path = out / key
        if url in evidence:
            return path if evidence[url].get('source') else None
        sha = registered.get(key, {}).get('sha256')
        try:
            if not sha or not retention.GENERATED_KEY.fullmatch(key):
                raise ValueError('缺少已登记的版本对象或内容指纹')
            for dist in dists:
                try:
                    local = SimpleNamespace(previous_site_dist=dist.root, dry_run=True)
                    raw = verified_old_asset(local, {}, rel, key, url, sha)
                    source = dist.identity['release_id']
                    break
                except ValueError:
                    continue
            else:
                if offline:
                    raise ValueError('离线副本缺少匹配的版本对象')
                with opener.open(Request(url, headers={'Accept-Encoding': 'identity'}), timeout=8) as response:
                    raw = response.read()
                if hashlib.sha256(raw).hexdigest() != sha:
                    raise ValueError('内容与发布登记的 SHA-256 不符')
                source = 'oss'
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(raw)
            evidence[url] = dict(sha256=sha, source=source)
            return path
        except (OSError, HTTPException, ValueError) as error:
            evidence[url] = dict(sha256=sha, error=str(error))
        finally:
            save(out / 'assets.json', evidence)

    for dist in dists:
        if retention.oss_origins.same_bucket(dist.cloud.get('asset_base_url'), retention.BASE):
            known = selected_publish.known_addresses(dict(dist.cloud, objects={}))
            dist.references = {url.decode(): rel for url, rel in known.items()}
            dist.reference_file = load


def get_public_packet(opener, url):
    request = Request(url, headers={'X-Wly-View': 'public', 'Origin': SITE, 'Accept': 'application/json'})
    try:
        with opener.open(request, timeout=8) as response:
            raw = response.read()
            body = json.loads(raw)
            if (response.status != 200 or body.get('data') is None or body.get('error') or body.get('q') == 'warming'
                    or (body.get('viewer') or {}).get('kind') != 'public' or response.headers.get('X-Live-Source') == 'oss'):
                return None
            headers = {k.lower(): v for k, v in response.headers.items()
                       if k.lower() in ('content-type', 'date', 'etag', 'access-control-expose-headers')
                       or k.lower().startswith('x-live-')}
            return dict(status=200, headers=headers, body=base64.b64encode(raw).decode('ascii'))
    except (OSError, HTTPException, ValueError, AttributeError):
        return None


def fill_packets(path, packets, runs, retake):
    opener = build_opener(NoRedirect())
    added, attempted = {}, set()
    while True:
        gaps = [(row['key'], url) for run in runs for row in run['rows']
                for url in row['missing'] if url.startswith(LIVE)]
        todo = {url for _, url in gaps} - attempted
        if not todo:
            break
        attempted.update(todo)
        batch = set()
        for url in sorted(todo):
            if packet := get_public_packet(opener, url):
                packets[url] = packet
                added[url] = datetime.now(ZoneInfo('Asia/Shanghai')).isoformat(timespec='seconds')
                batch.add(url)
        if not batch:
            break
        save(tmp := path.with_suffix('.tmp'), packets)
        tmp.replace(path)
        keys = {key for key, url in gaps if url in batch}
        print(f'固定回包补上 {len(batch)} 个 · 重拍 {len(keys)} 对场景', flush=True)
        retake(keys)
    return added, sorted(attempted - added.keys())


def select_routes(value, old, new):
    if value == 'all':
        return sorted(old.pages | new.pages)
    entries = Path(value[1:]).read_text('utf-8-sig').splitlines() if value.startswith('@') else value.split(',')
    routes = list(dict.fromkeys(s.strip() for s in entries if s.strip() and not s.strip().startswith('#')))
    if not routes or any(not r.startswith('/') or r.startswith('//') for r in routes):
        raise ValueError('请给出本站路径，例如 /live/,/rules/，或 @一行一路径的文件')
    unknown = [r for r in routes if all(urlsplit(r).path not in d.pages and not d.file(r).is_file() for d in (old, new))]
    if unknown:
        raise ValueError('两份成品都没有该页面：' + '、'.join(unknown))
    return routes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('old', 'new', 'fixture', 'out'):
        parser.add_argument('--' + name, required=True, type=Path)
    parser.add_argument('--pages', required=True, help='逗号分隔的本站路径、@路径文件或 all')
    parser.add_argument('--views', choices=('full', 'quick'), default='full',
                        help='小批改动用 quick（1920、900 两宽），默认 full 拍全套五种尺寸')
    parser.add_argument('--pause-file', type=Path, help='标记文件存在时暂停新场景，删除后继续')
    parser.add_argument('--no-fill', action='store_true', help='只离线回放，不联网或改固定回包')
    parser.add_argument('--busy-ok', action='store_true',
                        help='兼容旧命令；默认已在 CPU 满载或正在组装时照拍')
    args = parser.parse_args()
    views = (VIEWS[0], VIEWS[-1]) if args.views == 'quick' else VIEWS
    mode = '快速对照' if args.views == 'quick' else '全量对照'
    heading = f'{len(views)} 宽{mode}（' + '、'.join(f'{w}×{h}' for w, h in views) + '）'
    print(heading, flush=True)
    old, new = Dist(args.old), Dist(args.new)
    routes = select_routes(args.pages, old, new)
    packet_path = args.fixture / 'public.json'
    clock_bytes, packet_bytes = (args.fixture / 'clock.json').read_bytes(), packet_path.read_bytes()
    packets, clock = json.loads(packet_bytes), json.loads(clock_bytes)
    args.out.mkdir(parents=True, exist_ok=False)
    prepare_references((old, new), args.out, args.no_fill)
    before, after = args.out / 'old', args.out / 'new'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', headless=True,
            args=['--disable-sync', '--disable-background-networking', '--enable-unsafe-swiftshader',
                  '--disable-gpu-compositing', '--disable-lcd-text'])
        try:
            inputs = ((old, before, new.objects | old.objects), (new, after, old.objects | new.objects))
            for _, out, _ in inputs:
                out.mkdir()
            paired = {}  # 同一视口的新旧两版只拍同一个对象，补回包后成对重取。
            runs = [capture(browser, dist, [scene_row(r, v) for v in views for r in routes],
                            out, objects, packets, clock, args.pause_file, paired) for dist, out, objects in inputs]

            def retake(keys):
                paired.clear()
                for run, (dist, out, objects) in zip(runs, inputs):
                    rows = [scene_row(r['path'], (r['width'], r['height'])) for r in run['rows'] if r['key'] in keys]
                    shot = capture(browser, dist, rows, out, objects, packets, clock, args.pause_file, paired)
                    run['seconds'] = round(run['seconds'] + shot['seconds'], 2)
                    renewed = {r['key']: r for r in rows}
                    run['rows'] = [renewed.get(r['key'], r) for r in run['rows']]

            added, missing = ({}, []) if args.no_fill else fill_packets(packet_path, packets, runs, retake)
            fingerprint = hashlib.sha256(clock_bytes + b'\0' + packet_path.read_bytes()).hexdigest()
            for run, (_, out, _) in zip(runs, inputs):
                save(out / 'capture.json', dict(run, fixture=fingerprint, fixture_clock=clock,
                                               fixture_added=added, fixture_unfilled=missing))
        finally:
            browser.close()
    result = compare(before, after, args.out)
    report_path = args.out / 'compare.md'
    title, _, body = report_path.read_text('utf8').partition('\n')
    report_path.write_text(f'{title} · {heading}\n{body}', encoding='utf8')
    if added or missing:
        with report_path.open('a', encoding='utf8') as report:
            print(f'\n## 固定回包补齐\n\n回放时钟 {clock} 保持不变；补取的回包采集更晚。', file=report)
            for url, at in [*added.items(), *((url, None) for url in missing)]:
                print(f'- {"补上：" + at if at else "还缺："} `{url}`', file=report)
            if len(added) + len(missing) >= 20:
                print('\n缺项较多，建议整份重拍。', file=report)
    return result


if __name__ == '__main__':
    raise SystemExit(main())
