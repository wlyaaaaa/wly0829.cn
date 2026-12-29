import json
import os
import runpy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from importlib.util import module_from_spec, spec_from_file_location
from site_font_text_test import ASSEMBLY


class ButtonConfigTests(unittest.TestCase):
    def test_only_illustrated_live_links_are_added_to_covers(self):
        path = Path(__file__).resolve().parents[1] / 'scripts/build-site.py'
        spec = spec_from_file_location('build_site', path)
        build = module_from_spec(spec)
        spec.loader.exec_module(build)
        label = '看本项目实况'
        explicit = {'label': '看实况', 'href': '/live/project/?id=timeaudit'}
        cases = [('chinese-asr', {label: ['cover.webp', '8rem']}, [],
                  [{'label': label, 'href': '/live/project/?id=chineseasr'}]),
                 ('github-index', {}, [], []),
                 ('timeaudit', {}, [explicit], [explicit])]
        with tempfile.TemporaryDirectory() as tmp:
            paths = []
            for slug, art, buttons, expected in cases:
                folder = Path(tmp) / slug
                folder.mkdir()
                (folder / 'project.html').touch()
                source = folder / 'content.js'
                source.write_text('window.PROJECT_CONFIG = ' + json.dumps({'buttonArt': art}) + ';\n'
                                  'window.PAGE_DATA = ' + json.dumps({'project': [{'buttons': buttons}]}),
                                  encoding='utf-8')
                paths.append((source, expected))
            self.assertEqual(build.connect_cockpit(Path(tmp)), 1)
            for source, expected in paths:
                cards = json.loads(source.read_text('utf-8').split('window.PAGE_DATA = ')[1])['project']
                self.assertEqual(cards[0]['buttons'], expected)

    def test_project_config_uses_content_thumbnails(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            web, site = root / 'web', root / 'site'
            (web / '公用').mkdir(parents=True)
            (web / '公用/button-art.js').write_text("document.querySelectorAll('.pill')")
            (web / '公用/page-loader.js').write_text('')
            (root / '项目页配页眉.css').write_text('')
            table = root / '归属表.md'
            table.write_text('## 项目表\n\n| 项目ID | 中文名 |\n| --- | --- |\n\n## 技能表\n\n| 技能ID | 归属项目ID |\n| --- | --- |\n', encoding='utf-8')
            project = web / 'demo'
            project.mkdir()
            (project / 'project.html').write_text('<head></head><body data-page="project"><header class="site-header"></header></body>')
            config = {'repository': 'Org/Example', 'buttonArt': {'go': ['original.webp', '10rem'],
                      '看源码': ['source.webp', '12rem']},
                      'detailArt': ['detail.webp', '12rem'], 'title': '保留'}
            sections = {'总览': {'slug': 'project'}}
            (project / 'project.json').write_text(json.dumps({**config, 'sections': sections}), encoding='utf-8')
            (project / 'content.js').write_text(
                'window.PROJECT_CONFIG = ' + json.dumps(config) + ';\nwindow.PAGE_DATA = {"project":[{"id":"project-01","title":"Cover","image":"cover.webp","width":48,"height":32,"buttons":[],"detail":[]}]};',
                encoding='utf-8')
            registry = root / 'repos.json'
            registry.write_text(json.dumps({'entries': [{'repo': 'org/example', 'visibility': 'private'}]}))
            def thumbnail(folder, value):
                value[0] = 'button-' + value[0]
            with patch.dict(os.environ, WLY_REPOSITORY_PATHS=str(registry)), \
                    patch.multiple(ASSEMBLY, WEB=web, SITE=site, MATERIAL=root, TABLE=table), \
                    patch.object(ASSEMBLY, 'button_thumbnail', thumbnail):
                ASSEMBLY.build_project_pages({'demo': [{'地址': '/demo/project.html', '种类': '项目', '它是什么': '示例项目'}]})
            actual = json.loads((site / 'demo/project.json').read_text(encoding='utf-8'))
            self.assertEqual(actual, {'buttonArt': {'go': ['button-original.webp', '10rem']},
                                     'detailArt': ['button-detail.webp', '12rem'], 'title': '保留', 'sections': sections})
            runtime, _ = json.JSONDecoder().raw_decode(
                (site / 'demo/content.js').read_text(encoding='utf-8').split(' = ', 1)[1])
            self.assertEqual(runtime['buttonArt']['go'][0], 'assets/buttons/button-original.webp')
            self.assertEqual(runtime['detailArt'][0], 'assets/buttons/button-detail.webp')
            self.assertNotIn('repository', runtime)
            self.assertNotIn('看源码', runtime['buttonArt'])

    def test_page_art_inherits_only_missing_keys_and_has_its_own_background(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            web, site = root / 'web', root / 'site'
            (web / '公用').mkdir(parents=True)
            (web / '公用/page-loader.js').touch()
            (root / '项目页配页眉.css').touch()
            table = root / '归属表.md'
            table.write_text('## 技能表\n| 技能ID | 状态 |\n|---|---|\n', encoding='utf-8')
            project = web / 'demo'
            project.mkdir()
            pages = {'project': {}, 'same': {}, 'solo': {
                'detailArt': ['detail.webp', '4rem'],
                'buttonArt': {'回去': ['assets/buttons/back.webp', '9rem'], '看源码': ['repo.webp', '8rem']}},
                'plain': {'detailArt': None}}
            config = {'title': '测试', 'repository': 'org/private', 'background': 'paper.webp',
                      'detailArt': ['default.webp', '4rem'], 'buttonArt': {'回去': ['parent.webp', '9rem']}}
            sections = {slug: {'slug': slug} for slug in pages}
            overrides = {'solo': {'background': 'solo.webp', 'theme': {'bg': '#fafafa'}}}
            (project / 'project.json').write_text(json.dumps({**config, 'sections': sections, 'pages': overrides}), encoding='utf-8')
            data, entries = {}, []
            for slug in pages:
                (project / (slug + '.html')).write_text(
                    f'<html lang="zh-CN"><head></head><body data-page="{slug}"><header class="site-header"></header></body></html>')
                data[slug] = [dict(id=slug, title=slug, image='cover.webp', width=32, height=18, detail=[], buttons=[])]
                entries.append({'地址': f'/demo/{slug}.html', '种类': '技能页', '它是什么': slug})
            (project / 'content.js').write_text(
                'window.PROJECT_CONFIG = ' + json.dumps({**config, 'pages': pages}) +
                ';\nwindow.PAGE_DATA = ' + json.dumps(data) + ';', encoding='utf-8')
            with patch.multiple(ASSEMBLY, WEB=web, SITE=site, MATERIAL=root, TABLE=table), \
                    patch.object(ASSEMBLY, 'page_glow', return_value={'mode': 'ink'}), \
                    patch.object(ASSEMBLY, 'button_thumbnail', lambda folder, v: v.__setitem__(0, 'thumb-' + v[0])):
                ASSEMBLY.build_project_pages({'demo': entries}, (set(), set()), {'org/private'})
            built = site / 'demo'
            cfg = json.JSONDecoder().raw_decode((built / 'content.js').read_text('utf-8').split(' = ', 1)[1])[0]
            self.assertEqual(cfg['buttonArt']['回去'][0], 'assets/buttons/thumb-parent.webp')
            solo = cfg['pages']['solo']
            self.assertEqual(solo['theme']['bg'], '#fafafa')
            self.assertEqual(solo['background'], 'solo.webp')
            self.assertEqual(solo['buttonArt'], {'回去': ['assets/buttons/thumb-back.webp', '9rem']})
            self.assertEqual(solo['detailArt'][0], 'assets/buttons/thumb-detail.webp')
            self.assertIsNone(cfg['pages']['plain']['detailArt'])
            self.assertNotIn('buttonArt', cfg['pages']['same'])
            section = json.loads((built / 'project.json').read_text('utf-8'))['sections']['solo']
            self.assertEqual(section['buttonArt'], {'回去': ['thumb-back.webp', '9rem']})
            ids = {s: (built / (s + '.html')).read_text('utf-8').split('data-bg-id="')[1][:12] for s in pages}
            self.assertEqual(ids['project'], ids['same'])
            self.assertNotEqual(ids['project'], ids['solo'])

    def test_source_without_a_live_cover(self):
        build = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts' / 'build-site.py'))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            project = root / 'no-live-cover'
            project.mkdir()
            (project / 'project.html').touch()
            page = project / 'content.js'
            page.write_text('window.PROJECT_CONFIG = {"repository":"org/demo"};\nwindow.PAGE_DATA = {"project":[{}]};')
            self.assertEqual(build['connect_cockpit'](root, set()), 1)
            self.assertEqual(build['connect_cockpit'](root, set()), 0)
            self.assertIn('https://github.com/org/demo', page.read_text('utf8'))
            self.assertNotIn('/live/project/', page.read_text('utf8'))

    def test_registry_flip_removes_source_buttons_and_details_without_touching_live_links(self):
        scripts = Path(__file__).resolve().parents[1] / 'scripts'
        build = runpy.run_path(str(scripts / 'build-site.py'))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            registry = root / 'repos.json'
            folder = root / 'timeaudit'
            folder.mkdir()
            (folder / 'project.html').touch()
            path = folder / 'content.js'
            url = 'https://GitHub.com/ORG/Demo/tree/main'
            config = {'repository': 'org/demo', 'buttonArt': {'看源码': [], '看本项目实况': []}}
            cards = {'project': [{'buttons': []}], 'other': [{'buttons': [
                {'label': '查看', 'href': url}, {'label': '讲解', 'href': '/more/'}, {'label': '看源码'}],
                'detail': ['源码：`ORG/Demo/tree/main`', '正文']}]}
            path.write_text('window.PROJECT_CONFIG = ' + json.dumps(config) + ';\nwindow.PAGE_DATA = ' +
                            json.dumps(cards) + ';', encoding='utf8')
            hashes = []
            with patch.dict(os.environ, WLY_REPOSITORY_PATHS=str(registry)), \
                    patch.object(ASSEMBLY, 'project_visibility', return_value={}), \
                    patch.object(ASSEMBLY, 'connect_fixed', return_value={}):
                for visibility in ('public', 'INTERNAL'):
                    registry.write_text(json.dumps({'entries': [{'repo': 'Org/DEMO', 'visibility': visibility}]}))
                    hashes.append(ASSEMBLY.external_values()['@assembly/repo-visibility'])
                    build['connect_cockpit'](root)
                    result = path.read_text(encoding='utf8')
                    if visibility == 'public':
                        self.assertIn('https://github.com/org/demo', result)
                self.assertNotEqual(*hashes)
                self.assertNotIn('repository', result)
                self.assertNotIn('看源码', result)
                self.assertNotIn('org/demo', result.lower())
                self.assertIn('看本项目实况', result)
                self.assertIn('/more/', result)
                self.assertIn('正文', result)
                nav = runpy.run_path(str(scripts / 'repair-release-navigation.py'))
                html = f'<a class="project-repo" href="{url}">看源码</a><a href="/more/">讲解</a>'
                self.assertEqual(nav['remove_private_links'](html), '<a href="/more/">讲解</a>')
