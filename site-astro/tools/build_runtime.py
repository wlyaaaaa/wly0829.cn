"""Local sealing and publication helpers for the assembled site."""
import hashlib
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RULES_POINTER = Path('E:/.agents/releases/current-rules.json')
PRIVACY_RULE = 'docs/contracts/agents.privacy-data.md'
RULE_RELEASE = r'E[1-9]\d*'
sys.path.insert(0, str(ROOT / 'scripts'))
sys.path.insert(0, str(ROOT / 'scripts/content-refresh'))
from editorial_ledger import atomic_write_bytes, atomic_write_text
import rules_snapshot

def load(name, filename, root=ROOT):
    spec = importlib.util.spec_from_file_location(name, root / filename)
    value = importlib.util.module_from_spec(spec); spec.loader.exec_module(value); return value
nav = load('build_navigation', 'scripts/repair-release-navigation.py')
retention = load('build_retention', 'scripts/oss-retention.py')
oss = load('build_oss', 'scripts/prepare-oss-release.py')
def read(path): return json.loads(Path(path).read_text('utf8'))

def value_sha(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()).hexdigest()

def input_record(inputs): return {'fingerprint': value_sha(inputs), 'inputs': dict(inputs)}

def assembly_fingerprints(root=ROOT, *, keys=None):
    return load('build_catalog', 'site-v2/site-assembly/组装.py', root).external_fingerprints(keys=keys)

def source_identity(root=ROOT):
    head = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root, text=True).strip()
    status = subprocess.check_output(['git', 'status', '--porcelain', '--untracked-files=all'], cwd=root)
    return {'head': head, 'status_sha256': hashlib.sha256(status).hexdigest(), 'source_commit': head if not status else 'Unknown'}

def public_boundary(path):
    section = re.search(r'^## 对外公开的边界[ \t]*\n(.*?)(?=^## |\Z)',
                        path.read_text('utf-8-sig'), re.M | re.S)
    if section is None: raise ValueError('未找到规则的对外公开边界：'+str(path))
    return section[1].strip()

def verify_public_boundary(sources, frozen_hash=None):
    releases = RULES_POINTER.parent
    pattern = re.escape(releases.as_posix()) + '/' + RULE_RELEASE + '/' + re.escape(PRIVACY_RULE)
    frozen = next((Path(name) for name in sources if re.fullmatch(pattern, name)), None)
    if frozen is None and frozen_hash is None:  # A build from signed pages does not use the active pointer.
        if RULES_POINTER.as_posix() in sources or any(name.startswith(rules_snapshot.PREFIX) for name in sources):
            raise ValueError('成品缺少冻结的对外公开边界；请重新构建')
        return
    active = read(RULES_POINTER)['current']['release_id']
    if not re.fullmatch(RULE_RELEASE, active): raise ValueError('活动规则版号无效')
    expected = frozen_hash if frozen is None else value_sha(public_boundary(frozen))
    if value_sha(public_boundary(releases / active / PRIVACY_RULE)) != expected:
        raise ValueError('对外公开边界在组装后改变；请按现行规则重新构建')

def verify_inputs(inputs, root=ROOT):
    sources = inputs['source_files_sha256']
    derived = {name: digest for name, digest in sources.items() if name.startswith('@assembly/')}
    changed = [name for name, expected in sources.items()
               if name not in derived and not name.startswith(rules_snapshot.PREFIX) and Path(name) != RULES_POINTER
               and (oss.digest(root / name) if (root / name).is_file() else 'missing') != expected]
    if not changed and derived:
        current = assembly_fingerprints(root, keys=derived)
        changed = [name for name, expected in derived.items() if current.get(name) != expected]
    if changed: raise ValueError('构建输入在冻结后改变：' + ', '.join(changed))
    verify_public_boundary(sources, inputs.get('rules_public_boundary_sha256'))
    if source_identity(root) != inputs['source_identity']:
        raise ValueError('源码身份在构建输入冻结后改变；请重新构建')

def reconcile(dist, inputs, previous):
    actual = {p.relative_to(dist).as_posix(): oss.digest(p) for p in Path(dist).rglob('*')
              if p.is_file() and p.name != '.build-receipt.json'}
    manifest = read(Path(dist) / 'release-manifest.json') if (Path(dist) / 'release-manifest.json').is_file() else {}
    actual = {**{rel: row['sha256'] for rel, row in manifest.get('oss', {}).get('objects', {}).items()}, **actual}
    prior = {rel: row['sha256'] for rel, row in {**previous.get('files', {}),
             **previous.get('oss', {}).get('objects', {}), **previous.get('_build_files', {})}.items()}
    old_inputs = previous.get('input_fingerprints', {})
    rows = {nav.route_file(route): row for route, row in inputs['routes'].items()}
    old_rows = {nav.route_file(route): row for route, row in old_inputs.get('routes', {}).items()}
    rows.update(inputs['site_files']); old_rows.update(old_inputs.get('site_files', {}))
    global_files = inputs['site_files'].keys() | old_inputs.get('site_files', {}).keys()
    changes = []; drift = []
    for rel in sorted(actual.keys() | prior.keys()):
        if actual.get(rel) == prior.get(rel): continue
        now, old = rows.get(rel, {}), old_rows.get(rel, {})
        a, b = now.get('inputs', {}), old.get('inputs', {})
        causes = sorted(key for key in a.keys() | b.keys() if a.get(key) != b.get(key))
        if '@source-files' in causes:
            a, b = inputs['source_files_sha256'], old_inputs.get('source_files_sha256', {})
            causes = sorted(set(causes) - {'@source-files'} | {key for key in a.keys() | b.keys() if a.get(key) != b.get(key)})
        if now and old and now['fingerprint'] == old['fingerprint']: drift.append(rel)
        labels = {'@indexable-routes': '可收录路由集合', '@search-aliases': '搜索别名', '@content-files': '成品文件清单',
                  '@pages': '逐页输入及成品', '@site-files': '搜索与站点地图', '@source-identity': '源码身份', '@rules-pin': '规则版本', '@previous-release': '上次成功发布版本', '@release-id': '成品版本'}
        changes.append({'path': rel, 'inputs_changed': causes, 'status': 'added' if rel not in prior else 'removed' if rel not in actual else 'changed',
                        'cause': '、'.join(labels.get(key, key) for key in causes) if causes else '输入未变' if old else '上次发布没有输入指纹'})
    result = {'baseline': 'published' if old_inputs else 'legacy' if previous else 'missing',
              'pages': [row for row in changes if row['path'].endswith('.html') and row['path'] not in global_files],
              'site_files': [row for row in changes if row['path'] in global_files],
              'other_files': [row for row in changes if not row['path'].endswith('.html') and row['path'] not in global_files], 'drift': drift}
    print('发布对账：变了 ' + str(len(result['pages'])) + ' 页', flush=True)
    if not old_inputs: print('上次成功发布没有输入指纹；本轮只核成品差异' if previous else '没有成功发布基线', flush=True)
    for row in result['pages'] + result['site_files']: print(row['path'] + '：' + row['cause'], flush=True)
    return result

def seal_inputs(dist, inputs):
    manifest = read(dist / 'release-manifest.json'); manifest['input_fingerprints'] = inputs
    oss.write(dist / 'release-manifest.json', manifest)
    identity = read(dist / 'release-identity.json'); identity['manifest_sha256'] = oss.digest(dist / 'release-manifest.json')
    oss.write(dist / 'release-identity.json', identity)

def file_route(rel): return '/' if rel == 'index.html' else '/' + rel[:-10] if rel.endswith('/index.html') else '/' + rel
def copy(source, target):
    raw = Path(source).read_bytes(); target = Path(target); target.parent.mkdir(parents=True, exist_ok=True)
    if not target.is_file() or target.read_bytes() != raw: atomic_write_bytes(target, raw)
    return raw

def visitor_html(body):
    script = (ROOT / 'scripts/visitor-beacon.js').read_text('utf8').strip()
    body = re.sub(r'<script\b[^>]*\bdata-site-visitors\b[^>]*>[\s\S]*?</script>\s*', '', body)
    email = (ROOT / 'scripts/footer-email-copy.js').read_text('utf8').strip()
    body = re.sub(r'<script data-footer-email-copy>[\s\S]*?</script>\s*', '', body)
    body = re.sub(r'<script data-header-menu>[\s\S]*?</script>\s*', '', body)
    home = re.search(r'''<link\b(?=[^>]*\srel=["']canonical["'])(?=[^>]*\shref=["']https://wly0829\.cn/["'])[^>]*>''', body, re.I)
    has_menu = re.search(r'''<dialog\b[^>]*\sid=["']menu["'][\s>]''', body, re.I)
    menu = '<script data-header-menu>' + (ROOT / 'scripts/header-menu.js').read_text('utf8').strip() + '</script>\n' if has_menu and not home else ''
    return body.replace('</body>', '<script data-site-visitors>' + script + '</script>\n<script data-footer-email-copy>' + email + '</script>\n' + menu + '</body>')
