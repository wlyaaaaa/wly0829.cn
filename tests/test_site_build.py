import importlib.util
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest


spec = importlib.util.spec_from_file_location(
    'assembly', Path(__file__).resolve().parents[1] / 'site-v2/site-assembly/组装.py')
assembly = importlib.util.module_from_spec(spec)
spec.loader.exec_module(assembly)


def test_rule_preflight(tmp_path, monkeypatch):
    spec = importlib.util.spec_from_file_location('preflight', assembly.S.parent/'scripts/build-site.py')
    build = importlib.util.module_from_spec(spec); spec.loader.exec_module(build)
    rules = build.load('generator', 'site-v2/first-layer/rules-page/demo/build.py')
    monkeypatch.setattr(build, 'load', lambda *_: rules)
    monkeypatch.setattr(build, 'ROOT', tmp_path)
    monkeypatch.setenv(build.rules_snapshot.ENV, str(tmp_path/'E1'))
    monkeypatch.setenv('WLY_RULES_RELEASE', 'E1')
    monkeypatch.delenv('WLY_RULES_SIGNED_PAGES', raising=False)
    rules.TOPICS = []
    (tmp_path/'E1').mkdir()
    (tmp_path/'E1/release.json').write_text('{"release_id":"E1"}')
    (tmp_path/'E1/AGENTS.md').write_text('sample')
    policy = tmp_path/'site-v2/配置/规则公开改写.json'
    policy.parent.mkdir(parents=True)
    policy.write_text('[{"old":"sample","new":"public"}]')
    build.rule_preflight()
    (tmp_path/'E1/AGENTS.md').write_text('changed')
    with pytest.raises(ValueError, match='未覆盖'):
        build.rule_preflight()
    monkeypatch.setenv('WLY_RULES_RELEASE', 'E2')
    with pytest.raises(ValueError, match='版号不一致'):
        build.rule_preflight()


def test_whole_build_checks_links_and_survives_record_failure(tmp_path, monkeypatch, capsys):
    from unittest.mock import Mock
    root = Path(__file__).resolve().parents[1]
    spec = importlib.util.spec_from_file_location('whole_build', root/'scripts/build-site.py')
    build = importlib.util.module_from_spec(spec); spec.loader.exec_module(build)
    runtime = build.load('unit_runtime', 'site-astro/tools/build_runtime.py')
    policy = build.load('unit_policy', 'scripts/site_public_words.py')
    monkeypatch.setattr(build, 'ROOT', tmp_path/'repo')
    preflight = Mock()
    monkeypatch.setattr(build, 'rule_preflight', preflight)
    monkeypatch.setattr(assembly, 'CACHE', tmp_path/'assembly-cache')
    monkeypatch.setattr(assembly, 'font_sources', lambda: None)
    monkeypatch.setattr(build, 'source_inputs', lambda runtime: ({}, {'source_commit': 'a'*40}))
    monkeypatch.setattr(build, 'load', lambda name, rel: runtime if rel.endswith('build_runtime.py') else policy if rel.endswith('site_public_words.py') else assembly)
    def assemble(*args):
        folder = Path(args[args.index('--output') + 1]); (folder/'公用').mkdir(parents=True)
        (folder/'.assembly-cache-key').write_text('a'*64, 'ascii')
        (folder/'公用/页名到地址.json').write_text('{}', 'utf-8')
        (folder/'index.html').write_text('<h1>public</h1>', 'utf-8')
    monkeypatch.setattr(build, 'run', assemble)
    for name in ('legacy_routes', 'connect_cockpit', 'controls', 'visitors'):
        monkeypatch.setattr(build, name, lambda *args: {})
    def seal(folder, *args):
        runtime.oss.write(folder/'release-manifest.json', {'release_id': 'test'})
        runtime.oss.write(folder/'release-identity.json', {'release_id': 'test'})
        return {'source_commit': 'a'*40}, {}
    monkeypatch.setattr(build, 'seal', seal)
    record = Mock(side_effect=RuntimeError('record fixture failed'))
    monkeypatch.setitem(sys.modules, 'live_project', SimpleNamespace(record=record))
    checked = Mock(wraps=assembly.check_links); monkeypatch.setattr(assembly, 'check_links', checked)
    result = build.build(tmp_path/'output', full=True)
    preflight.assert_called_once()
    assert result['status'] == 'built'
    assert json.loads((tmp_path/'output/.build-receipt.json').read_text('utf-8'))['status'] == 'built'
    checked.assert_called_once(); record.assert_called_once()
    assert '构建已成功，实况登记失败' in capsys.readouterr().err
    # Page links warn, missing assets still fail.
    folder = tmp_path/'checks'; (folder/'公用').mkdir(parents=True); (folder/'live/_lib').mkdir(parents=True)
    (folder/'公用/页名到地址.json').write_text('{}', 'utf-8')
    (folder/'live/_lib/live-client.js').write_text("fetch('/release-identity.json')", 'utf-8')
    build.check_site_links(folder)
    (folder/'index.html').write_text('<a href="/missing/">broken</a><a href="https://wly0829.cn/retired.html">old</a>', 'utf-8')
    assert build.check_site_links(folder) == [
        ('index.html', '/missing/（文件不存在）'),
        ('index.html', 'https://wly0829.cn/retired.html（文件不存在）'),
    ]
    (folder/'index.html').write_text('<img src="/missing.png">', 'utf-8')
    with pytest.raises(ValueError, match='文件不存在'): build.check_site_links(folder)


def test_redirect_shell_skips_deferred_scripts_and_duplicate_canonical(tmp_path, monkeypatch):
    root = Path(__file__).resolve().parents[1]
    spec = importlib.util.spec_from_file_location('redirect_build', root / 'scripts/build-site.py')
    build = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(build)
    runtime = build.load('unit_runtime_redirect', 'site-astro/tools/build_runtime.py')

    dist = tmp_path / 'dist'
    (dist / 'guides/command-my-ai').mkdir(parents=True)
    redirect_html = (
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
        '<title>已合并到手册</title>'
        '<link rel="canonical" href="https://wly0829.cn/guides/">'
        '<meta http-equiv="refresh" content="0;url=/guides/">'
        '<script src="/guides/command-my-ai/redirect.js"></script></head>'
        '<body><p><a href="/guides/">手册</a></p></body></html>'
    )
    normal_html = (
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'
        '<title>普通页</title></head><body><main><p>内容</p></main>'
        '<footer class="site-foot"></footer></body></html>'
    )
    (dist / 'guides/command-my-ai/index.html').write_text(redirect_html, encoding='utf-8')
    (dist / 'guides/index.html').write_text(normal_html, encoding='utf-8')

    build.visitors(dist, runtime, redirects=set())

    shell = (dist / 'guides/command-my-ai/index.html').read_text(encoding='utf-8')
    normal = (dist / 'guides/index.html').read_text(encoding='utf-8')
    assert 'visitor-beacon.js' not in shell
    assert 'footer-email-copy.js' not in shell
    assert 'visitor-beacon.js' in normal
    assert 'footer-email-copy.js' in normal

    # Verify assembly.build_page_heads does not emit a duplicate <link rel="canonical"> on redirect shells.
    (dist / 'live/agents').mkdir(parents=True)
    (dist / 'live/_lib').mkdir(parents=True)
    (dist / 'live/agents/moved.js').write_text('', encoding='utf-8')
    (dist / 'live/_lib/live-ui.js').write_text('', encoding='utf-8')
    monkeypatch.setattr(assembly, 'SITE', dist)
    monkeypatch.setattr(assembly, 'SITE_ICONS', [])
    assembly.build_page_heads({}, [])
    final_shell = (dist / 'guides/command-my-ai/index.html').read_text(encoding='utf-8')
    final_normal = (dist / 'guides/index.html').read_text(encoding='utf-8')
    assert final_shell.count('rel="canonical"') == 1
    assert 'href="https://wly0829.cn/guides/"' in final_shell
    assert final_normal.count('rel="canonical"') == 1
    assert 'href="https://wly0829.cn/guides/"' in final_normal
