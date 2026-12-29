"""Build the new website and seal an offline release.

The old frontend is retired. Legacy addresses are built as redirects.
"""
import argparse
import hashlib
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
from importlib.metadata import version
from pathlib import Path
from urllib.parse import quote
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site-astro'
CV_ENTRIES = {'cv/index.html': ('/', '首页'), 'cv/live/index.html': ('/live/', '实况首页')}
LEGACY_REDIRECTS = {
    '/cockpit/': '/live/', '/cockpit/storage/': '/live/storage/',
    '/cockpit/stutter/': '/live/computer/#stutters', '/cockpit/ai/': '/live/ledger/',
    '/system/': '/', '/how/': '/principles/', '/principle/': '/principles/',
    '/learning/': '/learning/project.html',
    '/projects/remote-control/': '/pcconfig/remote.html',
    '/projects/pcconfig/remote-computer-mcp/': '/pcconfig/remote.html',
    '/projects/pcconfig/recovery-backup/': '/pcconfig/backup.html',
    '/projects/vault-tool/dual-password/': '/vault-tool/双层密码.html',
    '/projects/pc-panel-hub/hs2-overlay/': '/pc-panel-hub/曲面屏.html',
    '/projects/daily-preferences/current-corrections/': '/daily-preferences/说错就改.html',
    '/projects/chinese-asr/desktop-dictation/': '/chinese-asr/开口输入.html',
    '/projects/chinese-asr/long-batch/': '/chinese-asr/长录音接力.html',
    '/agents/原话为凭.html': '/agents/原话存档.html',
}
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'scripts/content-refresh'))
import oss_origins
import rules_snapshot
from selected_publish import private_repos, strip_private_sources


def load(name, relative):
    spec = importlib.util.spec_from_file_location(name, ROOT / relative)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def run(*args, cwd=ROOT, env=None):
    subprocess.run(args, cwd=cwd, env=env, check=True)


def fingerprints(paths, runtime):
    def record(row):
        name, path = row
        return name, runtime.oss.digest(path) if path.is_file() else 'missing'
    with ThreadPoolExecutor(max_workers=8) as pool:
        return dict(pool.map(record, sorted(paths.items())))


def inventory(folder, runtime):
    paths = sorted(folder.rglob('*'))
    if any(path.is_symlink() for path in paths):
        raise ValueError('Release must not contain symlinks')
    files = {p.relative_to(folder).as_posix(): p for p in paths
             if p.is_file() and p.name not in ('.build-receipt.json', 'release-identity.json')}
    return {name: {'bytes': files[name].stat().st_size, 'sha256': digest}
            for name, digest in fingerprints(files, runtime).items()}


def sync_output(source, target):
    """Publish final bytes locally; unchanged pages keep their modification time."""
    updated, removed = [], []
    target.mkdir(parents=True, exist_ok=True)
    files = {p.relative_to(source): p for p in source.rglob('*') if p.is_file()}
    def copy(row):
        relative, path = row
        destination = target / relative
        if destination.is_file() and path.read_bytes() == destination.read_bytes():
            return None
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, destination)
        return relative.as_posix()
    with ThreadPoolExecutor(max_workers=8) as pool:
        updated = sorted(name for name in pool.map(copy, sorted(files.items())) if name)
    for path in sorted(target.rglob('*'), reverse=True):
        if path.is_file() and path.relative_to(target) not in files and path.name != '.build-receipt.json':
            removed.append(path.relative_to(target).as_posix())
            path.unlink()
        elif path.is_dir() and not any(path.iterdir()):
            path.rmdir()
    return {'updated': updated, 'removed': removed}


def environment(runtime):
    return {'python': sys.version, 'asset_base_url': runtime.oss.oss_origins.configured_base(),
            'packages': {name: version(name) for name in ('Pillow', 'fonttools', 'brotli',
                        'beautifulsoup4', 'markdown', 'markdown-it-py', 'mistune')}}



def project_head(names):
    # 所有项目共用一个 HTML，等到知道 id 再写唯一的正式网址，不等实况读数。
    projects = json.dumps(names, ensure_ascii=False, sort_keys=True).replace('<', '\\u003c')
    return '''<script id="project-head">
(() => {
  const names = ''' + projects + ''';
  const id = new URLSearchParams(location.search).get('id');
  if (!Object.hasOwn(names, id)) return;
  const url = 'https://wly0829.cn/live/project/?id=' + encodeURIComponent(id);
  const canonical = document.createElement('link');
  canonical.rel = 'canonical';
  canonical.href = url;
  const share = document.createElement('meta');
  share.setAttribute('property', 'og:url');
  share.content = url;
  document.head.append(canonical, share);
  document.title = names[id] + ' · 实况';
  document.querySelector('meta[property="og:title"]').content = document.title;
  const description = '查看「' + names[id] + '」的当前状态、相关事项和最近进展。';
  document.querySelector('meta[name="description"]').content = description;
  document.querySelector('meta[property="og:description"]').content = description;
})();
</script>
'''


def controls(dist, live_projects=None):
    verification_files = ('baidu_verify_codeva-DRgaQnAmTK.html', 'sogousiteverification.txt')
    for name in (*verification_files, 'wly0829-cn-indexnow.txt', 'llms.txt'):
        shutil.copy2(ROOT / 'public' / name, dist / name)
    (dist / 'CNAME').write_text('wly0829.cn\n', encoding='utf-8')
    (dist / '.nojekyll').write_text('', encoding='utf-8')
    source = (ROOT / 'scripts/visitor-beacon.js').read_text('utf-8')
    boundary = source.index('  // Page listeners (omitted from the inline redirect script).')
    beacon = (source[:boundary] + '})();').replace('</script', r'<\/script')
    for name, (target, label) in CV_ENTRIES.items():
        path = dist / name
        path.parent.mkdir(parents=True, exist_ok=True)
        fallback = '"/" + location.search' if target == '/' else json.dumps(target)
        path.write_text(
            '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
            '<title>吴乐阳 · 个人网站</title><meta name="robots" content="noindex">'
            f'<noscript><meta http-equiv="refresh" content="0;url={target}"></noscript>'
            f'<script data-site-visitors>{beacon}</script>'
            f'<script>setTimeout(() => location.replace({fallback}), 250)</script>'
            f'</head><body><p>正在打开{label}… <a href="{target}">打开{label}</a></p></body></html>\n',
            encoding='utf-8',
        )
    detail_pages = {f'live/{name}/index.html' for name in (
        'item', 'issue', 'chat', 'task', 'backup', 'records',
        'automation/run', 'automation/category', 'automation/how', 'automation/work')}
    urls = []
    for path in sorted(dist.rglob('*.html')):
        rel = path.relative_to(dist).as_posix()
        if rel in verification_files or rel in detail_pages:
            continue
        text = path.read_text(encoding='utf-8')
        if re.search(r'<meta\b[^>]*name=["\']robots["\'][^>]*content=["\'][^"\']*noindex', text, re.I):
            continue
        if rel == 'live/project/index.html':
            names = live_projects or {}
            path.write_text(text.replace('</head>', project_head(names) + '</head>', 1), encoding='utf-8', newline='')
            urls.extend('https://wly0829.cn/live/project/?id=' + quote(key, safe='') for key in sorted(names))
            continue
        urls.append('https://wly0829.cn/' + (rel[:-10] if rel.endswith('index.html') else rel))
    sitemap = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ''.join('<url><loc>' + escape(url) + '</loc></url>' for url in urls) + '</urlset>\n'
    (dist / 'sitemap.xml').write_text(sitemap, encoding='utf-8')
    (dist / 'robots.txt').write_text('User-agent: *\nAllow: /\nSitemap: https://wly0829.cn/sitemap.xml\n', encoding='utf-8')




def legacy_routes(dist, runtime):
    catalog = load('v2_catalog', 'site-v2/site-assembly/组装.py')
    hidden = catalog.hidden_ids()
    _, skills = catalog.load_catalog(hidden)
    owners = {row['技能ID']: row['归属项目ID'] for row in skills}
    projects = {p.name for p in dist.iterdir() if (p / 'project.html').is_file()}
    preferred = {'/rules/charter/': '/rules/'}
    preferred.update({f'/rules/{p.stem.removeprefix("topic-")}/': '/rules/' + p.name
                      for p in (dist / 'rules').glob('topic-*.html')})
    preferred.update({f'/skills/{page["技能ID"]}/': page['地址'] for pid in set(owners.values()) & projects
                      for page in catalog.project_pages(pid) if page['种类'] == '技能页'})
    routes = set(read(SITE / 'sources/frozen-site/manifest.json')['routes'])
    routes.update(LEGACY_REDIRECTS)
    for page in read(ROOT / 'config/legacy-page-routes.json')['pages'].values():
        addresses = [page['url'], *page.get('old_urls', [])]
        routes.update(addresses)
        if page['url'].startswith('/skills/') and (target := preferred.get(page['url'])):
            for alias in addresses[1:]:
                if alias.startswith('/skills/'):
                    preferred.setdefault(alias, target)
        for address in addresses:
            match = re.fullmatch(r'/projects/([^/]+)/', address)
            if match and (project_id := page.get('project_id', match[1])) in projects:
                preferred.update({alias: f'/{project_id}/project.html' for alias in addresses
                                  if re.fullmatch(r'/projects/[^/]+/', alias)})
                break
    redirects, route_targets = {}, {}
    for route in sorted(routes - {'/rescue/'}):
        path = dist / runtime.nav.route_file(route)
        if path.exists() or catalog.hidden_route(route, hidden):   # 不给访客看的项目连旧地址跳转也不留
            continue
        parts = route.strip('/').split('/')
        project = (parts[1] if len(parts) > 1 and parts[0] == 'projects' else
                   owners.get(parts[1]) if len(parts) > 1 and parts[0] == 'skills' else parts[0])
        target = (LEGACY_REDIRECTS.get(route) or preferred.get(route)
                  or ('/' + project + '/project.html' if project in projects else '/projects/'))
        if parts[0] == '404':
            target = '/404.html'
        title = re.search(r'<title>(.*?)</title>', (dist / runtime.nav.route_file(target.split('#', 1)[0])).read_text('utf-8'), re.S)[1]
        path.parent.mkdir(parents=True, exist_ok=True)
        extra_attr = ' data-rename-anchor="yuanhua"' if route == '/agents/原话为凭.html' else ''
        # 外置脚本保留 query/hash，避免内联脚本在严格 CSP 下被拦；同时保留 meta refresh 与正文链接兜底。
        path.write_text('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=1440"><title>' + title +
            '</title><meta property="og:title" content="' + title + '"><meta name="robots" content="noindex">' +
            '<link rel="canonical" href="https://wly0829.cn' + target + '"><meta http-equiv="refresh" content="0;url=' +
            target + '"><script src="/_site/legacy-redirect.js" data-target="' + escape(target, {'"': '&quot;'}) + '"' + extra_attr +
            '></script></head><body><a href="' + target + '">打开页面</a></body></html>\n', encoding='utf-8', newline='')
        rel = path.relative_to(dist).as_posix()
        redirects[rel] = target
        route_targets[route] = target
        route_targets['/' + rel] = target
    if redirects:
        script_path = dist / '_site' / 'legacy-redirect.js'
        script_path.parent.mkdir(parents=True, exist_ok=True)
        rename_from = f'#{quote("原话为凭")}-'
        rename_to = f'#{quote("原话存档")}-'
        script_path.write_text(
            '(() => {\n'
            f'  const routes = {json.dumps(route_targets, ensure_ascii=False, separators=(",", ":"))};\n'
            '  const cur = typeof document !== "undefined" ? document.currentScript : null;\n'
            '  const pathname = new URL(location.href).pathname;\n'
            '  const decoded = (() => { try { return decodeURIComponent(pathname); } catch { return pathname; } })();\n'
            '  const target = cur?.dataset?.target || routes[pathname] || routes[pathname.replace(/\\/index\\.html$/, "/")] || routes[decoded] || routes[decoded.replace(/\\/index\\.html$/, "/")];\n'
            '  if (!target) return;\n'
            '  const u = new URL(target, location.href);\n'
            '  u.search = location.search;\n'
            '  u.hash = location.hash || u.hash;\n'
            f'  if (cur?.dataset?.renameAnchor === "yuanhua" || decoded === "/agents/原话为凭.html") {{\n'
            f'    u.hash = u.hash.replace(/^{re.escape(rename_from)}(?=\\d)/i, {json.dumps(rename_to)});\n'
            '  }\n'
            '  location.replace(u.href);\n'
            '})();\n',
            encoding='utf-8', newline='')
    return redirects


def connect_cockpit(dist, live_ids=None):
    private = private_repos()
    project_ids = {'chinese-asr': 'chineseasr'}
    cover_links = read(ROOT / 'site-v2/live/project/cover-links.json')
    decode = json.JSONDecoder().raw_decode
    cover_label = '看本项目实况'
    count = 0
    for path in dist.glob('*/content.js'):
        target = '/live/project/?id=' + project_ids.get(path.parent.name, path.parent.name)
        raw = path.read_text('utf-8')
        start = raw.index('window.PAGE_DATA = ') + len('window.PAGE_DATA = ')
        data, end = decode(raw[start:])
        prefix = raw[:start]
        head, marker, text = prefix.partition('window.PROJECT_CONFIG = ')
        config, size = decode(text) if marker else ({}, 0)
        stripped = strip_private_sources(config, data, private)
        if stripped and marker:
            prefix = head + marker + json.dumps(config, ensure_ascii=False, indent=2) + text[size:]
        buttons = [button for cards in data.values() for card in cards for button in card.get('buttons', [])
                   if button['label'] == '看实况' and not button.get('href')]
        for button in buttons:
            button['href'] = target
        cover_id = cover_links.get(path.parent.name)
        if path.with_name('project.html').is_file():
            cover_buttons = data['project'][0].setdefault('buttons', [])
            # 专用按钮图由讲解页在核过实况内容后登记。
            if (cover_id and cover_label in config.get('buttonArt', {})
                    and not any(button['label'] in {'看实况', cover_label} for button in cover_buttons)):
                button = {'label': cover_label, 'href': '/live/project/?id=' + cover_id}
                cover_buttons.append(button)
                buttons.append(button)
            if cover_id and live_ids is not None and any(b.get('href') == '/live/project/?id=' + cover_id for b in cover_buttons):
                live_ids.add(cover_id)
            if config.get('repository') and not any(b['label'] == '看源码' for b in cover_buttons):
                button = {'label': '看源码', 'href': 'https://github.com/' + config['repository']}
                cover_buttons.append(button)
                buttons.append(button)
        if buttons or stripped:
            path.write_text(prefix + json.dumps(data, ensure_ascii=False, indent=2) + raw[start + end:], encoding='utf-8', newline='')
            count += len(buttons)
    return count


def visitors(dist, runtime, redirects):
    """Keep the existing visitor and email behavior in byte-identical OSS assets."""
    scripts = {'data-site-visitors': 'visitor-beacon.js', 'data-footer-email-copy': 'footer-email-copy.js'}
    origin = oss_origins.configured_base()
    hint = f'<link rel="preconnect" href="{origin}" crossorigin>'
    for name in scripts.values():
        runtime.copy(ROOT / 'scripts' / name, dist / '_site' / name)
    for path in dist.rglob('*.html'):
        relative = path.relative_to(dist).as_posix()
        if relative == 'baidu_verify_codeva-DRgaQnAmTK.html':
            continue
        body = path.read_text(encoding='utf-8')
        if relative not in CV_ENTRIES and relative not in redirects:
            body = runtime.visitor_html(body)
            for marker, name in scripts.items():
                body = re.sub(r'<script ' + marker + r'>[\s\S]*?</script>',
                              f'<script {marker} defer src="/_site/{name}"></script>', body)
        if not re.search(r'<link\b(?=[^>]*\brel=["\x27]preconnect["\x27])[^>]*\bhref=["\x27]' +
                         re.escape(origin) + r'/?["\x27]', body, re.I):
            body = re.sub(r'<head\b[^>]*>', lambda m: m[0] + hint, body, count=1, flags=re.I)
        path.write_text(body, encoding='utf-8', newline='')


def source_inputs(runtime):
    names = subprocess.check_output(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], cwd=ROOT).decode('utf-8').split('\0')
    paths = {name: ROOT / name for name in names if name}
    catalog = load('sealed_catalog', 'site-v2/site-assembly/组装.py')
    paths.update({p.relative_to(ROOT).as_posix(): p for p in catalog.source_files()})
    paths.update({rules_snapshot.source_key(p): p for p in catalog.rule_inputs()})
    if catalog.CONNECT_VIEWS.is_file():
        paths[catalog.CONNECT_VIEWS.as_posix()] = catalog.CONNECT_VIEWS
    policy = Path('E:/PCConfig/registries/site_public_words.json')
    paths[policy.as_posix()] = policy
    sources = fingerprints(paths, runtime) | catalog.external_fingerprints()
    identity = runtime.source_identity(ROOT)
    return sources, identity


def seal(dist, runtime, timings, full, sources, identity):
    """Finalize offline and bind output bytes to actual public and companion inputs."""
    started = time.monotonic()
    files = {name: row for name, row in inventory(dist, runtime).items() if name != runtime.oss.MANIFEST}
    routes = sorted(runtime.file_route(name) for name in files if name.endswith('.html'))
    runtime.oss.write(dist / runtime.oss.MANIFEST, {'schema': 'wly.hybrid-release.v1', 'files': files, 'routes': routes,
        'release_id': runtime.value_sha(files)})
    timings['inventory'] = round(time.monotonic() - started, 3)
    final_timings = {}
    final = runtime.oss.finalize_dist(dist, source_commit=identity['source_commit'], timings=final_timings, full=full)
    timings['finalize'] = final_timings
    started = time.monotonic()
    common = {'@source-set': runtime.value_sha(sources), '@source-identity': runtime.value_sha(identity),
              '@build-environment': runtime.value_sha(environment(runtime))}
    route_inputs, site_inputs = {}, {}
    for name in files:
        if name.endswith('.html') or name in runtime.oss.HOST_CONTROLS:
            row = {**runtime.input_record(common), 'output_sha256': runtime.oss.digest(dist / name)}
            if name.endswith('.html'):
                route_inputs[runtime.file_route(name)] = row
            else:
                site_inputs[name] = row
    metadata = {**common, '@content-files': runtime.value_sha({**final['files'], **final['oss']['objects']})}
    site_inputs[runtime.oss.MANIFEST] = runtime.input_record(metadata)
    site_inputs['release-identity.json'] = runtime.input_record({**metadata, '@release-id': final['release_id']})
    inputs = {'schema': 'wly.site-input-fingerprints.v1', 'routes': route_inputs, 'site_files': site_inputs,
              'source_files_sha256': sources, 'source_identity': identity, 'build_environment': environment(runtime)}
    if any(name.startswith(rules_snapshot.PREFIX) for name in sources):
        privacy = Path(os.environ[rules_snapshot.ENV]) / runtime.PRIVACY_RULE
        inputs['rules_public_boundary_sha256'] = runtime.value_sha(runtime.public_boundary(privacy))
    current, current_identity = source_inputs(runtime)
    changed = [name for name in sorted(sources.keys() | current.keys()) if sources.get(name) != current.get(name)]
    if changed:
        raise ValueError('组装期间输入改变，未封存，请重新构建：' + ', '.join(changed))
    if current_identity != identity:
        raise ValueError('组装期间源码身份改变，未封存，请重新构建')
    runtime.seal_inputs(dist, inputs)
    timings['input_proofs'] = round(time.monotonic() - started, 3)
    return identity, inputs


def check_site_links(dist, cached_warnings=None):
    assembly = load('whole_site_links', 'site-v2/site-assembly/组装.py')
    if cached_warnings is not None:
        assembly.report_page_links(cached_warnings)
        return cached_warnings
    assembly.OUT = dist
    bad, page_warnings = assembly.check_links()
    assembly.report_page_links(page_warnings)
    if bad: raise ValueError('站内检查失败：' + json.dumps(bad, ensure_ascii=False))
    return page_warnings


def rule_preflight():
    if os.environ.get('WLY_RULES_SIGNED_PAGES'):
        load('signed_rules', 'site-v2/site-assembly/组装.py').signed_rule_pages()
        return
    release = Path(os.environ[rules_snapshot.ENV])
    expected = os.environ.get('WLY_RULES_RELEASE', '').strip() or rules_snapshot.active_release()
    actual = json.loads((release / 'release.json').read_text('utf-8-sig'))['release_id']
    if release.name != expected or actual != expected:
        raise ValueError(f'规则版号不一致：本轮 {expected}，快照 {release.name}，发布记录 {actual}')

    # 用生成器的原始替换顺序和收句规则，不渲染 Markdown，也不在日志中打印私有词句。
    rules = load('rule_preview', 'site-v2/first-layer/rules-page/demo/build.py')
    path = ROOT / 'site-v2/配置/规则公开改写.json'
    policy = rules.load_policy(json.loads(path.read_text('utf-8-sig')))
    if not (policy['replace'] or policy['hide']):
        raise ValueError('规则公开改写表为空')
    pages = {'index.html': release / 'AGENTS.md'}
    for topic, _ in rules.TOPICS:
        source = release / f'docs/contracts/agents.{topic}.md'
        if topic != 'antigravity-adapter' or source.is_file():
            pages[f'topic-{topic}.html'] = source
    matched = set()
    for output, source in pages.items():
        rules.REWRITE_RESULTS.clear()
        public = rules.public_source(source.read_text('utf-8-sig'), output, policy)
        if any(word in public for word in policy['hide']):
            raise ValueError(f'{output} 改写后仍含应收起的词')
        indices = (i for i, row in enumerate(policy['replace'], 1) if row.get('file', output) == output)
        results = (r for r in rules.REWRITE_RESULTS if not r.get('kind'))
        matched.update(i for i, r in zip(indices, results, strict=True) if r['occurrences'])
    total = len(policy['replace'])
    missing = sorted(set(range(1, total + 1)) - matched)
    print(f'规则预检 {expected}：{len(pages)} 页，公开改写匹配 {total - len(missing)}/{total}', flush=True)
    if missing:
        raise ValueError(f'规则公开改写未覆盖，请核对替换表第 {missing} 项')


def build(dist, full=False, cache_dir=None, *, record_local=False):
    with rules_snapshot.for_build():
        rule_preflight()
        return build_pinned(dist, full, cache_dir, record_local=record_local)


def build_pinned(dist, full, cache_dir, *, record_local):
    started = time.monotonic()
    destination = dist
    dist = ROOT / '.cache/site-build' / hashlib.sha256(str(destination).encode()).hexdigest()[:16]
    assembly = load('assembly_cache', 'site-v2/site-assembly/组装.py')
    assembly.build_owner_guides(destination, check_only=True)
    cache_dir = (ROOT / cache_dir if cache_dir is not None else assembly.CACHE).resolve()
    assembled = cache_dir / 'assembled'

    def trim_caches(key=None, stage=None):
        assembly.keep_recent_trees(assembled, r'[0-9a-f]{64}', key, marker='.complete')
        assembly.keep_recent_trees(dist.parent, r'[0-9a-f]{16}|finalize-[a-z0-9_]+', stage,
                                   marker='release-identity.json')

    timings = {}
    def step(name, operation):
        before = time.monotonic()
        result = operation()
        timings[name] = round(time.monotonic() - before, 3)
        return result
    runtime = load('site_build_runtime', 'site-astro/tools/build_runtime.py')
    word_policy = load('site_public_words', 'scripts/site_public_words.py')
    def report_legal_words(path):
        print('讲解页、规则页、原理页词句提示：' + json.dumps(word_policy.legal_review_report(path), ensure_ascii=False))
    previous = destination / '.build-receipt.json'
    # A fresh worktree may need to restore registered fonts before pinning its inputs.
    assembly.font_sources()
    sources, identity = step('source_fingerprints', lambda: source_inputs(runtime))
    if not full and not record_local and previous.is_file():
        cached = read(previous)
        if owner := cached.get('owner_rules'):
            owner_file = Path(owner['path'])
            owner_fresh = (owner_file.parent == assembly.OWNER_RULES and owner_file.is_file()
                           and runtime.oss.digest(owner_file) == owner['sha256'])
        else:
            owner_fresh = bool(assembly.signed_rule_pages())
        proof = cached.get('input_fingerprints', {})
        if (owner_fresh and proof.get('source_files_sha256') == sources and proof.get('source_identity') == identity
                and proof.get('build_environment') == environment(runtime)):
            actual = step('verify_output', lambda: inventory(destination, runtime))
            identity_file = destination / 'release-identity.json'
            if identity_file.is_file():
                actual[identity_file.name] = {'bytes': identity_file.stat().st_size, 'sha256': runtime.oss.digest(identity_file)}
            verified_sources, verified_identity = step('verify_inputs', lambda: source_inputs(runtime))
            if (actual == {row['path']: {k: row[k] for k in ('bytes', 'sha256')} for row in cached['files']}
                    and verified_sources == sources and verified_identity == identity):
                check_site_links(destination, cached.get('page_link_warnings'))
                report_legal_words(destination)
                # 本人手册独立于公开成品缓存，私有文件名和正文均不参与公开输入清单。
                cached['owner_guides'] = assembly.build_owner_guides(destination)
                guide_sync_notes = assembly.check_guide_syncs()
                for note in guide_sync_notes:
                    print('手册同步提示：' + note, file=sys.stderr)
                if guide_sync_notes:
                    cached['guide_sync_notes'] = guide_sync_notes
                else:
                    cached.pop('guide_sync_notes', None)
                cached.update(prepared_at_beijing=datetime.now(timezone(timedelta(hours=8))).isoformat(),
                              seconds=round(time.monotonic() - started, 3), timings=timings,
                              output_changes={'updated': [], 'removed': []})
                runtime.oss.write(previous, cached)
                trim_caches()
                print(json.dumps({'status': 'built', 'cache': 'sealed-output', 'seconds': cached['seconds'],
                                  'timings': timings, 'output': str(destination)}, ensure_ascii=False))
                return cached
    options = (['--full'] if full else []) + ['--cache-dir', str(cache_dir)]
    dist.mkdir(parents=True, exist_ok=True)
    step('assembly', lambda: run(sys.executable, '-B', '-X', 'utf8', str(ROOT / 'site-v2/site-assembly/组装.py'),
                                 '--output', str(dist), '--不检查', '--defer-cache-prune', *options))
    key_file = dist / '.assembly-cache-key'
    key = key_file.read_text(encoding='ascii')
    key_file.unlink()
    assembly_receipt = dist / '.build-receipt.json'
    assembly_proof = read(assembly_receipt) if assembly_receipt.is_file() else {}
    for name, digest in assembly_proof.get('assembly_inputs', {}).items():
        if sources.get(name) != digest:
            raise ValueError('组装期间外部输入改变，未封存，请重新构建：' + name)
    owner_rules = assembly_proof.get('owner_rules')
    assembly_receipt.unlink(missing_ok=True)
    redirects = step('redirects', lambda: legacy_routes(dist, runtime))
    live_ids = set()
    connected = step('buttons', lambda: connect_cockpit(dist, live_ids))
    names = assembly.project_visibility()['live_names']
    step('controls', lambda: controls(dist, {key: names[key] for key in live_ids if key in names}))
    step('visitors', lambda: visitors(dist, runtime, redirects))
    page_link_warnings = step('links', lambda: check_site_links(dist))
    hits = word_policy.scan_baseline(dist)
    if hits: raise ValueError('公开底线命中：' + json.dumps(hits, ensure_ascii=False))
    step('legal_review', lambda: report_legal_words(dist))
    identity, inputs = step('seal', lambda: seal(dist, runtime, timings, full, sources, identity))
    files = [{'path': name, **row} for name, row in inventory(dist, runtime).items()]
    identity_path = dist / 'release-identity.json'
    files.append({'path': identity_path.name, 'bytes': identity_path.stat().st_size, 'sha256': runtime.oss.digest(identity_path)})
    files.sort(key=lambda row: row['path'])
    changes = step('sync_output', lambda: sync_output(dist, destination))
    receipt = {'schema': 'wly.site-build-receipt.v1', 'status': 'built', 'source_commit': identity['source_commit'],
               'prepared_at_beijing': datetime.now(timezone(timedelta(hours=8))).isoformat(),
               'seconds': round(time.monotonic() - started, 3), 'output': str(destination), 'output_changes': changes,
               'html_files': sum(row['path'].endswith('.html') for row in files), 'files': files,
               'input_fingerprints': inputs, 'preserved_cockpit_files': {}, 'timings': timings,
               'legacy_redirects': redirects, 'connected_cockpit_buttons': connected,
               'page_link_warnings': page_link_warnings}
    if owner_rules:
        receipt['owner_rules'] = owner_rules
    if owner_guides := assembly_proof.get('owner_guides'):
        receipt['owner_guides'] = owner_guides
    if guide_sync_notes := assembly_proof.get('guide_sync_notes'):
        receipt['guide_sync_notes'] = guide_sync_notes
    runtime.oss.write(destination / '.build-receipt.json', receipt)
    try:
        import live_project
        live_project.record('build', ROOT, destination, receipt, record_local=record_local)
    except Exception as error:
        print('构建已成功，实况登记失败：' + str(error), file=sys.stderr)
    trim_caches(key, dist.name)
    print(json.dumps({'status': 'built', 'html_files': receipt['html_files'], 'preserved_cockpit_files': 0,
                      'seconds': receipt['seconds'], 'timings': timings, 'output': str(destination)}, ensure_ascii=False))
    return receipt


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dist', type=Path, default=ROOT / 'dist')
    parser.add_argument('--full', action='store_true', help='Bypass assembly and finalization caches')
    parser.add_argument('--cache-dir', type=Path, help='Isolated assembly cache for a cold build')
    parser.add_argument('--record-local', action='store_true', help='登记本人本地组装成品和实际输出路径')
    parser.add_argument('--preflight', action='store_true', help='仅校验规则版号和公开改写，不组装')
    args = parser.parse_args()
    if args.preflight:
        with rules_snapshot.for_build():
            rule_preflight()
    else:
        build(args.dist.resolve(), args.full, args.cache_dir, record_local=args.record_local)
