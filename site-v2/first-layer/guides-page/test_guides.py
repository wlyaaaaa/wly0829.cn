"""Run with python -B -X utf8 site-v2/first-layer/guides-page/test_guides.py."""
from base64 import b64encode
from hashlib import sha256
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from bs4 import BeautifulSoup

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / 'site-astro/tools'))
import publish_site
import guide_pages

assembly = runpy.run_path(str(ROOT / 'site-v2/site-assembly/组装.py'))


def private_image(level):
    return f'<svg xmlns="http://www.w3.org/2000/svg"><text>专用图{level}</text></svg>'.encode()


def fixtures(root):
    public, private = root / 'public', root / 'private'
    public.mkdir()
    private.mkdir()
    meta = dict(updated_at='2026-12-23', summary='核对设备维护顺序。', devices=[])
    def put(folder, slug, title, level, *, bundle=False, **fields):
        data = dict(meta, slug=slug, title=title, visibility=level, **fields)
        path = folder / slug / 'guide.json' if bundle else folder / f'{slug}.json'
        path.parent.mkdir(exist_ok=True)
        path.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
        return path.parent
    (public / 'shortcuts.json').write_bytes((HERE / 'content/shortcuts.json').read_bytes())
    ai = public / 'command-my-ai'
    ai.mkdir()
    for name in ('guide.json', 'body.css', 'body.html'):
        (ai / name).write_bytes((HERE / 'content/command-my-ai' / name).read_bytes())
    put(public, 'example-b', '个人设备维护备忘', 'B', subject='个人设备维护', item_count=12, maintenance='frozen', order=2)
    put(public, 'example-c', '网络环境日常排查', 'C', maintenance='on_change', watch_sources=['demo-source-key'], order=1,
        sections=[dict(title='设置', markdown='示例改写正文')])
    for level in 'ABC':
        folder = put(private, 'example-' + level.lower(), '示例原题' + level, level, bundle=True,
            layout='wide' if level == 'A' else 'canvas', style_file='body.css',
            sections=[dict(title='操作', id='setup', html='<img src="assets/local-sheet.svg" alt="配套原图">',
                           markdown=f'示例原文{level}\n\n1. 开始\n2. 完成\n\n'
                           '| 设备 | 结果 |\n| --- | --- |\n| 样例 | 好 |', rewritten=level == 'C')],
            public_diff_note='第一节示例已改写' if level == 'C' else '')
        (folder / 'assets').mkdir()
        (folder / 'assets/local-sheet.svg').write_bytes(private_image(level))
        (folder / 'body.css').write_text('.owner-style { background: url(./assets/local-sheet.svg) }', encoding='utf-8')
    wide = put(public, 'workflow', '设备与操作', 'D', bundle=True, layout='wide', style_file='body.css',
               devices=['laptop', 'desktop'])
    (wide / 'body.html').write_text('<section id="start"><h2><span class="number">01</span>接入设备</h2><img src="assets/parts.svg"></section>'
                                    '<div data-copy-section="检查结果" data-copy-text="指示灯常亮"></div>', encoding='utf-8')
    (wide / 'body.css').write_text('h2 { letter-spacing: .1em }', encoding='utf-8')
    (wide / 'assets').mkdir()
    (wide / 'assets/parts.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg"/>', encoding='utf-8')
    put(public, 'work-once', '一次设置', 'D', layout='canvas', temporary=True,
        done_when='机器回读成功', temporary_note='核对后撤下本篇。',
        sections=[dict(title='先核对', id='2-check', html='<svg viewBox="0 0 20 20"></svg>',
                       copy_text='选 "应用" & 回读\n确认成功'), dict(title='确认', markdown='检查读数。')])
    put(public, 'device', '设备说明', 'B', requires_privacy_unlock=False)
    original = put(private, 'device', '设备清单', 'B', bundle=True, body_file='custom.html', layout='wide')
    (original / 'custom.html').write_text('<p>示例设备清单</p>', encoding='utf-8')
    put(public, 'past', '操作记录', 'C', temporary=True,
        retired=dict(done_at='2026-12-23', summary='设置完成', archive_ref='设备说明第三节'),
        sections=[dict(title='旧步骤', markdown='已过期操作')])
    put(private, 'past', '原记录', 'C', sections=[dict(title='旧原文', markdown='已过期原文')])
    return public, private


class GuideBuild(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        env = patch.dict(os.environ, WLY_EDITORIAL_ROOT=str(self.root))
        env.start(); self.addCleanup(env.stop)
        self.dist, self.owner = self.root / 'dist', self.root / 'owner'
        self.dist.mkdir()
        public, private = fixtures(self.root)
        sections = json.loads((public / 'shortcuts.json').read_bytes())['sections']
        self.shortcut_count = sum(len(section['shortcuts']) for section in sections)
        self.public = guide_pages.read_guides(public)
        with patch.dict(os.environ, WLY_PRIVATE_GUIDES_DIR=str(private), WLY_OWNER_GUIDES_OUT=str(self.owner)):
            self.record = assembly['build_owner_guides'](self.dist, self.public)
        guide_pages.write_public(self.public, self.dist, assembly['make_header']('手册'), assembly['with_motion'])

    def test_missing_originals_and_public_only(self):
        build = assembly['build_owner_guides']
        with patch.dict(os.environ, WLY_PRIVATE_GUIDES_DIR='', WLY_ALLOW_PUBLIC_ONLY_GUIDES='',
                        WLY_OWNER_GUIDES_OUT=str(self.owner), WLY_EDITORIAL_ROOT=str(self.root / 'absent')):
            with self.assertRaisesRegex(ValueError, 'example-b.*example-c'):
                build(self.dist, self.public, check_only=True)
            with self.assertRaisesRegex(ValueError, 'example-b.*example-c'):
                guide_pages.owner_payload(self.public, {})
            before = (self.owner / 'current.json').read_bytes()
            os.environ['WLY_ALLOW_PUBLIC_ONLY_GUIDES'] = '1'
            record = build(self.dist, self.public)
            self.assertEqual(record['missing_restricted'], ['device', 'example-b', 'example-c'])
            self.assertEqual((self.owner / 'current.json').read_bytes(), before)
            unrestricted = {k: v for k, v in self.public.items() if v['visibility'] == 'D'}
            record = build(self.dist, unrestricted)
            self.assertFalse(record['installable'] or record['missing_restricted'])
            self.assertFalse(json.loads(Path(record['path']).read_bytes())['installable'])
            self.assertEqual(publish_site.install_owner_guides(record, self.owner)['status'], 'skipped')
            self.assertEqual((self.owner / 'current.json').read_bytes(), before)
            os.environ['WLY_PRIVATE_GUIDES_DIR'] = str(self.root / 'absent')
            with self.assertRaisesRegex(ValueError, 'WLY_PRIVATE_GUIDES_DIR'):
                build(self.dist, self.public)

    def test_stale_companion_recovers_full_bundle_without_editing_checkout(self):
        source = self.root / 'files/.publish/private/guides'
        source.parent.mkdir(parents=True)
        (self.root / 'private').rename(source)
        def git(*args):
            return subprocess.check_output(['git', *args], cwd=self.root).decode().strip()
        git('init', '-q')
        git('add', '-f', 'files')
        git('update-ref', 'refs/remotes/origin/main', git('write-tree'))
        (source / 'example-c').rename(self.root / 'away')
        (source / 'example-a').rename(self.root / 'away-a')
        (self.owner / 'current.json').unlink()
        with patch.dict(os.environ, WLY_PRIVATE_GUIDES_DIR='', WLY_ALLOW_PUBLIC_ONLY_GUIDES='',
                        WLY_OWNER_GUIDES_OUT=str(self.owner), WLY_EDITORIAL_ROOT=str(self.root)):
            with patch.dict(os.environ, WLY_PRIVATE_GUIDES_DIR=str(source), WLY_ALLOW_PUBLIC_ONLY_GUIDES='1'):
                with self.assertRaisesRegex(ValueError, 'example-c'):
                    assembly['build_owner_guides'](self.dist, self.public, check_only=True)
                (self.root / 'away').rename(source / 'example-c')
                with self.assertRaisesRegex(ValueError, '仅本人'):
                    assembly['build_owner_guides'](self.dist, self.public)
                (source / 'example-c').rename(self.root / 'away')
            record = assembly['build_owner_guides'](self.dist, self.public)
        self.assertEqual(record, self.record)
        self.assertFalse((source / 'example-c').exists())
        self.assertFalse((source / 'example-a').exists())

    def test_active_private_guide_requires_original_or_retirement(self):
        private = self.root / 'private'
        guide = private / 'example-a/guide.json'
        raw = json.loads(guide.read_bytes())
        guide.unlink()
        with patch.dict(os.environ, WLY_PRIVATE_GUIDES_DIR=str(private), WLY_OWNER_GUIDES_OUT=str(self.owner)):
            with self.assertRaisesRegex(ValueError, '仅本人'):
                assembly['build_owner_guides'](self.dist, self.public)
            guide.write_text(json.dumps(raw | {'retired': {'done_at': '2026-12-24'}}))
            record = assembly['build_owner_guides'](self.dist, self.public)
            self.assertNotIn('example-a', json.loads(Path(record['path']).read_bytes())['pages'])

    def test_static_pages(self):
        text = '\n'.join(file.read_text(encoding='utf-8') for file in self.dist.rglob('*') if file.is_file())
        for private in ('example-a', '示例原题', '示例原文', '第一节示例已改写', '配套原图', 'local-sheet',
                        '专用图', 'owner-style', '示例设备清单', '已过期操作', '已过期原文', 'demo-source-key'):
            self.assertNotIn(private, text)
        self.assertFalse(list(self.dist.rglob('local-sheet.svg')))
        for level in 'ABC':
            self.assertNotIn(b64encode(private_image(level)).decode(), text)
        self.assertFalse((self.dist / 'guides/example-a').exists())
        def page(route):
            return BeautifulSoup((self.dist / 'guides' / route / 'index.html').read_text('utf-8'), 'html.parser')
        b, c, d = page('example-b'), page('example-c'), page('shortcuts')
        self.assertIn('核对设备维护顺序', b.select_one('.summary').text)
        self.assertEqual(b.select_one('.live-veil .badge.B').text, '正文仅本人可见')
        self.assertIn('12 条', b.select_one('.live-veil b').text)
        self.assertFalse(b.select('.chapters a, article section'))
        self.assertIn('示例改写正文', c.article.text)
        self.assertIn('部分内容已对外改写', c.select_one('.mark:not([hidden])').text)
        self.assertEqual(c.select_one('.guides [aria-current] .badge.C').text, '已改写')
        self.assertEqual(d.select_one('a[href="/guides/"][aria-current]').text, '手册')
        self.assertFalse(d.select('.mark span, .guides [aria-current] .badge, input'))
        self.assertEqual(d.select_one('.visibility').text, '全部公开')
        self.assertEqual(len(d.select('.chapters a')), 6)
        self.assertEqual([s['id'] for s in d.select('article section')], [f'part-{i:02}' for i in range(1, 7)])
        self.assertEqual(d.select_one('.switcher [aria-current]')['href'], '/guides/shortcuts/')
        self.assertEqual(len(d.select('.shortcut')), self.shortcut_count)
        for keys in ('Ctrl+Win+/', 'Ctrl+Win+B', 'Ctrl+Alt+V', 'Shift+Win+H', 'Shift+Win+F3',
                     'Ctrl+Win+F1', 'Ctrl+Win+F2', 'Ctrl+Win+F3'):
            self.assertIn(keys, d.article.text)

    def collaboration_doc(self):
        doc = BeautifulSoup((self.dist / 'guides/index.html').read_text('utf-8'), 'html.parser')
        resource = doc.select_one('script[src="/guides/readings.js"]')['src']
        # 连同组装器发出的随页数据一起核对。实际交互另在浏览器中检查。
        script = (self.dist / resource.lstrip('/')).read_text('utf-8')
        content, _ = json.JSONDecoder().raw_decode(script.split('const data = ', 1)[1])
        doc.select_one('#task-grid').append(BeautifulSoup(content['proof'], 'html.parser'))
        for key, text in content['copies'].items():
            doc.find(id=key)['data-copy-text'] = text
        return doc

    def test_default_and_alias(self):
        root = self.dist / 'guides'
        doc = self.collaboration_doc()
        self.assertEqual(doc.h1.text, '如何和我的 AI 协作')
        self.assertEqual(doc.main['data-slug'], 'command-my-ai')
        self.assertEqual(doc.main['data-level'], 'D')
        self.assertEqual(doc.main['data-layout'], 'wide')
        self.assertEqual(doc.select_one('.switcher [aria-current]')['href'], '/guides/')
        self.assertFalse(doc.select('.mark span, .guides [aria-current] .badge, .filters:not([hidden])'))
        self.assertEqual([a['href'] for a in doc.select('.chapters a')],
                         ['#roster-matrix', '#collaboration-live', '#async-console',
                          '#evidence-failover', '#changelog-appendix'])
        self.assertEqual([svg.find_parent('section')['id'] for svg in doc.select('article svg')],
                         ['roster-matrix', 'collaboration-live', 'async-console', 'evidence-failover'])
        for svg, height in zip(doc.select('article svg'), (286, 228, 226, 220)):
            self.assertEqual(svg['viewbox'], f'0 0 1200 {height}')
            self.assertTrue(svg['aria-label'].strip() and svg.desc.get_text(strip=True))
        self.assertTrue(all(len(a.find_all('span')[-1].text) <= 11 for a in doc.select('.chapters a')))
        self.assertEqual(len(doc.select('.roster [data-group]')), 5)
        self.assertEqual([b['data-column'] for b in doc.select('.matrix [data-column]')], list('UWOSFARLNH'))
        rows = doc.select('.matrix tbody tr')
        topics = {row['data-proof']: row for row in rows}
        proofs = {item['data-proof-id']: item for item in doc.select('.roster [data-proof-id]')}
        self.assertEqual(set(topics), set(proofs))
        self.assertEqual({tr['data-category'] for tr in rows}, set('1234'))
        self.assertEqual(len(doc.select('.matrix td button')), len(rows) * 10)
        self.assertEqual(len(doc.select('.overview a')), 3)
        actions = len(doc.select('.matrix td:first-of-type .owner'))
        self.assertIn(f'{actions} 类出手 / {len(rows) - actions} 类自理', doc.select_one('.overview').text)
        for key, row in topics.items():
            self.assertTrue(row['data-say'] and row['data-route'] and row.th.button['data-reason'])
            self.assertTrue(all(button['data-reason'] for button in row.select('td button')))
            self.assertTrue(proofs[key].select_one('.proof-brief p').text and proofs[key].select_one('.proof-full p').text)
        self.assertEqual(len(topics['visual'].select('.main')), 3)
        self.assertEqual(len(topics['ideas'].select('.main')), 4)
        self.assertEqual(len(topics['check'].select('.branch')), 2)
        self.assertFalse(topics['check'].select('.main'))
        self.assertFalse(topics['jobs'].select('.main'))
        self.assertEqual([(b['data-role'], b['data-effort']) for b in topics['front'].select('td button:has(.alt)')],
                         [('第一后备', 'high'), ('第二后备', 'xhigh'), ('按条件接手', 'xhigh')])
        self.assertNotIn('Neon', topics['front']['data-route'])
        self.assertIn('Opus 5.6 high', topics['front']['data-route'])
        self.assertEqual(topics['front'].select_one('.main').text, 'xhigh')
        cells = [tr.select('td') for tr in rows]
        self.assertNotRegex(str(doc.article), r'免费调研|免费深研|Lyria|video-scaffold|chinese-asr|法院|机关|data-compare-switcher')
        for index in (5, 8):
            self.assertEqual(len(cells[-1][index].select('span')), 1)
            self.assertTrue(cells[-1][index].button['data-backup'])
            self.assertIn('后备', cells[-1][index].button['data-reason'])
        for button in doc.select('.matrix td button'):
            if button.select('.ban'):
                self.assertEqual(len(button.select('span')), 1)
        self.assertEqual(len(doc.select('.automation tbody tr')), 14)
        self.assertEqual(len(doc.select('.scenarios tbody tr')), len(self.ai_fixture()[0]['SCENES']))
        scenario_titles = [tr.th.text for tr in doc.select('.scenarios tbody tr')]
        self.assertTrue(any('声音生成' in t for t in scenario_titles))
        self.assertTrue(any('听音查错' in t for t in scenario_titles))
        appendix = doc.select_one('#changelog-appendix')
        self.assertEqual(len(appendix.select('.slash')), 1)
        self.assertEqual(len(appendix.select('.slash tbody tr')), 9)
        self.assertEqual(len(appendix.select('.extra-commands tbody tr')), 8)
        self.assertEqual(len(appendix.select('.command-index a')), 6)
        for link in appendix.select('.command-index a'):
            self.assertTrue(appendix.select_one('.slash tr' + link['href']))
        codex = {item.text for item in appendix.select('.slash tbody td:nth-of-type(2) code')}
        self.assertTrue(set('/side /review /fork /new /model /reasoning /status /compact'.split()) <= codex)
        self.assertFalse(codex.intersection('/undo /diff /resume /permissions /copy /mention'.split()))
        matrix_text = doc.section['data-copy-text']
        self.assertNotIn('清除选中', matrix_text)
        self.assertIn('任务｜本人｜', matrix_text)
        self.assertEqual(matrix_text.count('本人｜通常由 AI 自理'), len(rows) - actions)
        for head in doc.select('.matrix [data-column]'):
            self.assertIn(head['data-limit'], matrix_text)
        for tr in doc.select('.matrix tbody tr'):
            self.assertEqual(matrix_text.count(tr['data-result']), 1)
        for row in doc.select('.matrix tbody tr'):
            self.assertEqual(len(row.select('td')), 10)
            self.assertIn(row.th.text, matrix_text)
            for button in row.select('[data-reason]:not([data-role="通常不派"])'):
                self.assertIn(button['data-reason'], matrix_text)
        for section in doc.select('article section'):
            copied = section['data-copy-text']
            for link in section.select('a[href]'):
                if link.find_parent(attrs={'data-no-copy': True}):
                    continue
                self.assertIn(link['href'], copied)
                link.append('（' + link['href'] + '）')
            for item in section.select('.sheet td, .metric, svg desc, .lane td, .lane caption, .checks dt, .checks dd'):
                self.assertIn(item.get_text(), copied.replace('\n', ''))
        lanes = doc.select('#collaboration-live .swim [aria-controls]')
        self.assertEqual([b['aria-controls'] for b in lanes], ['lane-light', 'lane-cross', 'lane-large'])
        for button in lanes:
            table = doc.find(id=button['aria-controls'])
            active = table['id'] == 'lane-large'
            self.assertEqual(button['aria-pressed'], str(active).lower())
            self.assertFalse(table.has_attr('aria-hidden') or table.has_attr('hidden'))
            self.assertIn(button.text, table.caption.text)
            self.assertEqual([th.text for th in table.select('tbody th')], ['本人动作', '主持', '执行现场'])
            self.assertIn(len(table.select('tbody tr:first-child .act')), range(1, 4))
        self.assertEqual(len(doc.select('.record')), 0)
        self.assertEqual(len(doc.select('.checks dt')), 10)
        self.assertEqual(len(doc.select('#async-console .commands tbody tr')), 8)
        console = doc.select_one('#async-console')['data-copy-text']
        notice = '以下为口令示例，仅供参考，不代表已下达或授权。'
        self.assertLess(console.index(notice), console.index('这场只给我看'))
        self.assertTrue(doc.select_one('#changelog-appendix')['data-copy-text'].startswith(notice))
        self.assertNotIn('派API', doc.select_one('#changelog-appendix')['data-copy-text'])
        self.assertEqual(len(doc.select('#changelog-appendix details')), 1)
        self.assertEqual(len(doc.select('#changelog-appendix > table.hosts tbody tr')), 4)
        self.assertNotRegex(str(doc.article), r'(?i){{|hydrogen|temporary|暂停外派|临时分工')
        self.assertIsNone(doc.select_one('a[href="/guides/command-my-ai/"]'))
        alias = BeautifulSoup((root / 'command-my-ai/index.html').read_text('utf-8'), 'html.parser')
        self.assertEqual(alias.select_one('meta[http-equiv=refresh]')['content'], '0;url=/guides/')
        self.assertEqual(alias.head.select_one('link[rel=canonical]')['href'], 'https://wly0829.cn/guides/')
        self.assertIsNone(alias.script.string)
        self.assertEqual(alias.script['src'], '/guides/command-my-ai/redirect.js')
        self.assertIn('location.search + location.hash', (root / 'command-my-ai/redirect.js').read_text('utf-8'))
        self.assertIsNotNone(alias.body.a)
        self.assertEqual(alias.a['href'], '/guides/')
        self.assertIsNone(alias.main)

    def ai_fixture(self):
        source = HERE / 'content/command-my-ai'
        script = source / 'sync_from_roster.py'
        sync = runpy.run_path(str(script))
        template = (source / 'template.html').read_text('utf-8')
        cards = BeautifulSoup(template, 'html.parser').select('[data-evidence-for]')
        families = {sync['FAMILIES'][c['data-model']]: {'current_model': c['data-evidence-for']} for c in cards}
        for alias, level in zip('WOSFARLNH', 'medium xhigh low high high xhigh low high high'.split()):
            family = sync['FAMILIES'][sync['KEYS'][alias]]
            families[family].update(default_effort=level, wrapper=dict(allowed_efforts='low medium high xhigh max'.split()))
        defaults = dict(excerpt=dict(effort='low'), gpt_build=dict(effort='high'), review_checklist=dict(effort='medium'))
        routing = dict(model_families=families, profiles={}, current_generation_defaults=defaults,
                       scenarios=[dict(scenario=name) for name in sync['SCENES']],
                       automation_roles={'excerpt': dict(model_family='luna', effort='low')})
        return sync, template, dict(routing=routing, updated_beijing_date='2026-12-24',
                                    image_generation=dict(preferred_model_label='Test Image', fallback_model_label='Alternate'),
                                    sound_generation=dict(preferred_model_label='Test Sound (audio)'))

    def test_collaboration_quick_reference(self):
        page = self.collaboration_doc()
        matrix, live, console, reasons, appendix = page.select('article section')
        self.assertEqual(len(matrix.select('.quick-links a')), 6)
        for a in page.select('article a[href^="#"]'):
            self.assertTrue(page.select_one(a['href']), a['href'])
        for demo in page.select('article .demo'):
            self.assertGreater(len(demo.select('[data-demo]')), 1)
            self.assertEqual(len(demo.select('[aria-pressed=true]')), 1)
        self.assertEqual(len(page.select('article .demo')), 3)
        self.assertEqual(len(console.select('.alerts li')), 13)
        self.assertEqual(len(reasons.select('[data-fault]')), 5)
        self.assertEqual([len(reasons.select(f'[data-kind="{k}"]')) for k in ('connection', 'account', 'media', 'job')],
                         [1, 4, 2, 1])
        self.assertEqual(len(live.select('.thresholds li')), 7)
        self.assertEqual(len(live.select('.protocol dt')), 5)
        self.assertEqual(len(console.select('.around > div')), 3)
        self.assertEqual(len(console.select('.delivery > div')), 3)
        self.assertTrue(console.select_one('.around a[href="/live/ledger/?kind=promised"]'))
        for section, selector in [(console, '.around'), (appendix, '.hosts')]:
            self.assertIsNotNone(section.select_one(selector + ' a[href="/mcp/"]'))
            self.assertIn('/mcp/', section['data-copy-text'])
        self.assertIn('AI 约好的事', live.select_one('#lane-cross').text)
        for selector in ('.delivery > div:nth-child(2)', '.gates tbody tr:first-child'):
            answer = console.select_one(selector).text
            for word in ('复制', '原编号', '题号', '粘', '发'):
                self.assertIn(word, answer)
        self.assertIn('有后续只复制', console.select_one('.gates tbody tr:nth-child(3)').text)
        self.assertIn('「刚交的」', console.select_one('.delivery').text)
        self.assertFalse(console.select('.clients, .slash'))
        self.assertEqual(len(appendix.select('.timeline')), 0)
        self.assertEqual(len(appendix.select('table.hosts tbody tr')), 4)
        self.assertEqual(len(appendix.select('.links a')), 6)
        for section in page.select('article section'):
            for link in section.select('a[href]'):
                link.append('（' + link['href'] + '）')
            for item in section.select('summary, p, dt, dd, .thresholds b, .thresholds span'):
                if not item.find_parent(attrs={'data-no-copy': True}):
                    self.assertIn(item.get_text(), section['data-copy-text'])

    def test_continuous_evidence(self):
        page = self.collaboration_doc()
        section = page.select_one('#roster-matrix')
        failover = page.select_one('#evidence-failover')
        self.assertEqual(len(failover.select('.forks dt')), 6)
        evidence = section.select_one('#evidence-details')
        jobs = section.select_one('#job-list')
        self.assertIsNotNone(evidence.select_one('a[href="#job-list"]'))
        for part in [evidence, jobs, section.select_one('#all-scenes')]:
            self.assertNotEqual(part.name, 'details')
            self.assertIsNone(part.select_one('details'))
            self.assertIn(part.h3.text, section['data-copy-text'])
            self.assertNotIn(part.h3.text, failover['data-copy-text'])
            self.assertIn('#' + part['id'], failover['data-copy-text'])
        self.assertEqual(evidence['id'], 'evidence-details')
        self.assertEqual(len(evidence.select('.panel')), 6)
        self.assertEqual(len(jobs.select('.automation tbody tr')), 14)
        # 第 04 节的原有直达地址和列头引用仍指向对应实测。
        metrics = evidence.select('.metric[id^=ev-]')
        linked = {button['data-fact'] for button in page.select('.matrix [data-fact]')}
        self.assertEqual(len(metrics), 13)
        self.assertEqual(len(linked), 13)
        self.assertEqual(linked, {item['id'] for item in metrics})
        for item in metrics:
            self.assertIn(item.text, section['data-copy-text'])
        self.assertEqual(len(page.select('.matrix thead [data-fact]')), 9)

    def test_public_guide_boundaries(self):
        sync, template, data = self.ai_fixture()
        body = sync['render'](template, data)
        policy = self.root / 'review.json'
        policy.write_text(json.dumps({'guide': ['示例保留用语']}), 'utf-8')
        with patch.dict(os.environ, WLY_SITE_REVIEW_WORDS=str(policy)), self.assertRaisesRegex(ValueError, '非公开'):
            sync['validate'](body.replace('查证取料', '示例保留用语'))
        with self.assertRaisesRegex(ValueError, '第三人称'):
            sync['validate'](body.replace('查证取料', '<code>我来查</code>'))
        with self.assertRaisesRegex(ValueError, '实测依据'):
            sync['validate'](body.replace('data-fact="ev-auto"', 'data-fact="ev-gone"', 1))

    def test_routing_review(self):
        source = HERE / 'content/command-my-ai'
        for name in ('guide.json', 'template.html', 'sync_from_roster.py', 'evidence.py'):
            (self.root / name).write_bytes((source / name).read_bytes())
        script = self.root / 'sync_from_roster.py'
        sync, _, data = self.ai_fixture()
        routing = data['routing']
        roster = self.root / 'roster.json'

        def run(*options):
            roster.write_text(json.dumps(data), 'utf-8')
            return subprocess.run([sys.executable, '-B', '-X', 'utf8', script, '--roster', roster, *options],
                                  env=dict(os.environ, PYTHONPATH=str(ROOT / 'scripts')),
                                  capture_output=True, encoding='utf-8')

        run('--accept-routing').check_returncode()
        routing.update(temporary_claude_wrapper='changed', temporary_b={'example': 'new'})
        run('--check').check_returncode()
        before = sync['routing_sha'](data)
        for key in ['scenarios', 'profiles', 'basis', 'evals', 'model_families', 'current_generation_defaults', 'effort_rule',
                    'astra_dispatch', 'owner_wording', 'quota_fallbacks', 'quota_refusals', 'model_unavailable']:
            self.assertNotEqual(sync['routing_sha'](dict(data, routing={**routing, key: 'changed'})), before)
        for key in ['image_generation', 'sound_generation']:
            self.assertNotEqual(sync['routing_sha']({**data, key: {**data[key], 'dispatch': 'changed'}}), before)
        routing['automation_roles']['excerpt'].update(model_family='astra', effort='medium',
                                                      fallback=dict(model_family='opus_56', effort='xhigh'))
        for args in [('--check',), (), ('--check',)]:
            result = run(*args)
            self.assertEqual(result.returncode, 1)
            self.assertIn('本机清单正常分工已变动', result.stderr)
            self.assertIn('--accept-routing', result.stderr)
        run('--accept-routing').check_returncode()
        run('--check').check_returncode()
        doc = BeautifulSoup((self.root / 'body.html').read_text('utf-8'), 'html.parser')
        self.assertEqual([td.text for td in doc.select('.automation tbody td')][-2:],
                         ['Astra 6.3 medium', 'Opus 5.6 xhigh'])
        self.assertIn('medium', doc.select_one('.matrix tbody tr:last-child .branch').text)
        self.assertIn('Astra 6.3 medium｜Opus 5.6 xhigh', doc.select_one('#roster-matrix')['data-copy-text'])

    def test_ordered_automation_fallbacks(self):
        sync, template, data = self.ai_fixture()
        roles = data['routing']['automation_roles']
        neon = dict(model_family='gemini_neon', effort='high')
        opus = dict(model_family='opus_56', effort='medium')
        roles['owner-condition-review'] = dict(model_family='astra', effort='medium', fallbacks=[neon, opus])
        roles['weekly-laptop'] = dict(model_family='astra', effort='high', fallbacks=[], fallback=opus)
        roles['message-review'] = dict(opus, fallbacks=[neon])
        _, names = sync['substitutions'](data)
        self.assertEqual((names['JOBS_WITH_BACKUP'], names['JOBS_NO_BACKUP']), ('2', '2'))
        doc = BeautifulSoup(sync['render'](template, data), 'html.parser')
        chains = [row.select('td')[-1].text for row in doc.select('.automation tbody tr')]
        self.assertEqual(chains, ['未设 · 超时交原文', 'Neon 4 high → Opus 5.6 medium', '未设 · 等恢复', 'Neon 4 high'])
        self.assertIn(chains[1], doc.section['data-copy-text'])
        button = doc.select_one('.matrix [data-proof="jobs"] button[aria-label*="Opus 5.6"]')
        self.assertEqual(button['data-backup'], 'medium')
        self.assertIn('消息分拣', button['data-reason'])
        self.assertRegex(button['data-reason'], r'条件复核[^。]*2')

    def test_generation_change_drops_old_evidence(self):
        sync, template, data = self.ai_fixture()
        original = BeautifulSoup(sync['render'](template, data), 'html.parser')
        families = data['routing']['model_families']
        families['opus_56']['default_effort'] = 'high'
        families['astra']['current_model'] = 'gpt-7-astra'
        body = sync['render'](template, data)
        self.assertIn('Astra 7', body)
        for number in ('82.09', '43.13%', '43.2', '1951'):
            self.assertNotIn(number, body)
        doc = BeautifulSoup(body, 'html.parser')
        self.assertEqual(doc.select_one('.matrix tbody .main').text, 'high')
        self.assertIn('型号已换代，待补新一代实测', doc.select_one('#roster-matrix')['data-copy-text'])
        self.assertIn('62.4', doc.select_one('[data-model=SOL]').text)
        families['opus_56']['current_model'] = 'claude-opus-5-7'
        body = sync['render'](template, data)
        self.assertNotIn('82.10%', body)
        self.assertNotIn('1702', body)
        self.assertIn('Opus 5.7', body)
        self.assertEqual(len(BeautifulSoup(body, 'html.parser').select('.timeline')), 0)

    def test_all_compared_models_invalidate_scores(self):
        sync, template, data = self.ai_fixture()
        base = BeautifulSoup(sync['render'](template, data), 'html.parser')
        for key, compare in [('new', 'OPUS_56,OPUS_55'), ('fix', 'OPUS_56,ASTRA'), ('hard', 'OPUS_56,OPUS_55')]:
            self.assertEqual(base.find(id='ev-' + key)['data-compare'], compare)
        families = data['routing']['model_families']
        for key, family in sync['FAMILIES'].items():
            with self.subTest(family=family):
                old = families[family]['current_model']
                families[family]['current_model'] = 'future-model'
                result = BeautifulSoup(sync['render'](template, data), 'html.parser')
                families[family]['current_model'] = old
                self.assertEqual(result.select_one(f'[data-column="{list(sync["KEYS"])[list(sync["FAMILIES"]).index(key)]}"]').text,
                                 'future-model')
                for item in base.select('.metric'):
                    actual = result.find(id=item['id']).text
                    if key in [item['data-model'], *item.get('data-compare', '').split(',')]:
                        self.assertIn('型号已换代', actual)
                        self.assertNotIn(item.text, result.select_one('#roster-matrix')['data-copy-text'])
                    else:
                        self.assertEqual(actual, item.text)
                if key == 'GEMINI_NEON':
                    self.assertNotIn('8.06', result.select_one('#evidence-failover')['data-copy-text'])
                if key in ('OPUS_55', 'OPUS_56'):
                    self.assertNotIn('70.21%', str(result))
                    self.assertNotIn('1938', str(result))
                    self.assertNotIn('80.2', str(result))

    def test_media_names_and_template_diagrams(self):
        sync, template, data = self.ai_fixture()
        original = sync['routing_sha'](data)
        data['image_generation'].update(preferred_model_label='A & B', fallback_model_label='Second 4')
        data['sound_generation']['preferred_model_label'] = 'New Sound (studio)'
        self.assertNotEqual(sync['routing_sha'](data), original)
        body = sync['render'](template, data)
        page = BeautifulSoup(body, 'html.parser')
        for label in ('A & B', 'Second 4', 'New Sound'):
            self.assertIn(label, page.svg.desc.text)
            self.assertIn(label, page.select_one('.rain').text)
            self.assertIn(label, page.section['data-copy-text'])
            self.assertIn(label, page.select_one('#evidence-failover')['data-copy-text'])
        self.assertIn('New Sound（studio）', page.select_one('.tracks').text)
        self.assertNotRegex(body, 'Test Image|Alternate|Test Sound')
        for label in ('GPT Image 2.6', 'Nano Banana 3', 'Astra 6.3', 'Helium', 'OpenAI Sound', '5.7'):
            with self.subTest(label=label), self.assertRaisesRegex(ValueError, 'SVG'):
                sync['validate_template'](template.replace('<desc>', '<desc>' + label, 1))
        for bad in (body.replace('<desc>', '<desc></desc>', 1),
                    body.replace('aria-label="登录分流', 'aria-label="" data-invalid="登录分流', 1)):
            with self.assertRaisesRegex(ValueError, '图解'):
                sync['validate'](bad)
        with self.assertRaisesRegex(ValueError, '第三人称'):
            sync['validate'](body.replace('data-copy-text="', 'data-copy-text="我来读', 1))
        for bad in (body.replace(sync['NOTICE'], '', 1), body.replace(sync['NOTICE'], '')):
            with self.assertRaisesRegex(ValueError, '口令示例'):
                sync['validate'](bad)

    def test_owner_actions_and_quoted_commands(self):
        sync, template, data = self.ai_fixture()
        sync['ROWS'][0][-1]['U'] = ('定范围', '本人指定。')
        doc = BeautifulSoup(sync['render'](template, data), 'html.parser')
        total = len(sync['ROWS']) + 1
        count = len(doc.select('.matrix td:first-of-type .owner'))
        self.assertIn(f'{count} 类出手 / {total - count} 类自理', doc.select_one('.overview').text)
        sync['ROWS'].pop()
        shorter = BeautifulSoup(sync['render'](template, data), 'html.parser')
        self.assertIn(f'{count} 类出手 / {total - count - 1} 类自理', shorter.select_one('.overview').text)
        self.assertIn(f'{total - 1} 类任务', shorter.select_one('.matrix')['aria-label'])
        with self.assertRaisesRegex(ValueError, '第三人称'):
            sync['render'](template.replace('<code>这场只给我看</code>', '这场只给我看'), data)

    def test_layout_and_lifecycle(self):
        def page(route):
            return BeautifulSoup((self.dist / 'guides' / route / 'index.html').read_text('utf-8'), 'html.parser')
        standard, wide, canvas = page('example-c'), page('workflow'), page('work-once')
        self.assertEqual(standard.main['data-layout'], 'standard')
        self.assertEqual(standard.select('aside .guides a')[-1]['href'], '/guides/work-once/')
        self.assertEqual(standard.select_one('aside .guides .temporary').text, '临时')
        self.assertEqual([a['data-slug'] for a in standard.select('aside .guides a')[:3]],
                         ['command-my-ai', 'example-c', 'example-b'])
        self.assertEqual(standard.select_one('aside [aria-current]')['href'], '/guides/example-c/')
        shortcuts = page('shortcuts')
        self.assertFalse(shortcuts.select('aside .guides a'))
        self.assertEqual([b['data-filter'] for b in shortcuts.select('.filters:not([hidden]) button')],
                         ['all', 'desktop', 'laptop'])
        for doc, mode in ((shortcuts, 'wide'), (wide, 'wide'), (canvas, 'canvas')):
            self.assertEqual(doc.main['data-layout'], mode)
            self.assertEqual(doc.select_one('.eyebrow > :first-child summary').text, '全部手册 ▾')
            self.assertEqual(doc.select('.switcher .guides a')[-1]['data-slug'], 'work-once')
            self.assertEqual(doc.select_one('.switcher [aria-current]')['data-slug'], doc.main['data-slug'])
            self.assertIsNone(doc.select_one('a[href="/guides/past/"]'))
        self.assertEqual(wide.select_one('.guide-body')['data-slug'], 'workflow')
        style = (self.dist / wide.article.link['href'].lstrip('/')).read_text('utf-8')
        self.assertIn('@scope (.guide-body[data-slug="workflow"])', style)
        self.assertEqual(wide.select_one('.chapters a')['href'], '#start')
        self.assertEqual(wide.select_one('.chapters a').text, '01接入设备')
        self.assertEqual(wide.select_one('[data-copy-section]')['id'], 'part-02')
        self.assertEqual(wide.article.img['src'], '/guides/workflow/assets/parts.svg')
        self.assertTrue((self.dist / wide.article.img['src'].lstrip('/')).is_file())
        self.assertEqual(canvas.select_one('.eyebrow > .temporary:not([hidden])').text, '临时 · 改完自动撤')
        self.assertEqual(canvas.select_one('.temporary-note').text, '核对后撤下本篇。')
        self.assertEqual(canvas.select_one('.chapters a')['href'], '#2-check')
        self.assertEqual(canvas.article.section['data-copy-text'], '选 "应用" & 回读\n确认成功')
        self.assertIsNotNone(canvas.find(id='part-02'))
        self.assertIsNotNone(canvas.article.svg)
        past = page('past')
        for phrase in ('已完成并归档', '2026-12-23', '设置完成', '设备说明第三节'):
            self.assertIn(phrase, past.article.text)
        self.assertFalse(past.select('section, .guides, .temporary'))

    def test_owner_layout_and_privacy(self):
        payload = json.loads(Path(self.record['path']).read_bytes())
        catalog, pages = payload['catalog'], payload['pages']
        self.assertEqual(catalog[0]['slug'], 'command-my-ai')
        self.assertEqual(catalog[0]['href'], '/guides/')
        self.assertEqual(next(row for row in catalog if row['slug'] == 'shortcuts')['href'], '/guides/shortcuts/')
        self.assertEqual(catalog[-1]['slug'], 'work-once')
        self.assertTrue(catalog[-1]['temporary'])
        self.assertEqual(pages['work-once']['done_when'], '机器回读成功')
        self.assertNotIn('past', pages)
        self.assertEqual(pages['device']['body_html'], '<p>示例设备清单</p>')
        self.assertEqual(pages['device']['layout'], 'wide')
        for row in catalog:
            slug = row['slug']
            for record in (row, pages[slug]):
                self.assertIs(record['requires_privacy_unlock'], slug.startswith('example-'))
                self.assertEqual(record['layout'], pages[slug]['layout'])
        for level in 'ABC':
            data = pages['example-' + level.lower()]
            encoded = b64encode(private_image(level)).decode()
            self.assertEqual(data['body_html'].count('data:image/svg+xml;base64,' + encoded), 2)
            self.assertNotIn('local-sheet', data['body_html'])
        self.assertIn('#guide=example-a&amp;part=setup', pages['example-a']['toc_html'])

    def test_invalid_ids_and_duplicate_guide(self):
        guide = self.public['work-once']
        for part in ('', 'A', 'x&part=y', '-x', 'x' * 65, 'part-02'):
            with self.subTest(part=part), self.assertRaises(ValueError):
                guide_pages.render_sections(dict(guide, sections=[dict(id=part, title='甲'), dict(title='乙')]))
        root = self.root / 'public'
        (root / 'shortcuts').mkdir()
        (root / 'shortcuts/guide.json').write_bytes((root / 'shortcuts.json').read_bytes())
        with self.assertRaisesRegex(ValueError, '重复'):
            guide_pages.read_guides(root)
        bad = self.root / 'bad-maint'
        bad.mkdir()
        (bad / 'shortcuts.json').write_text(json.dumps(dict(json.loads((HERE / 'content/shortcuts.json').read_text('utf-8')), maintenance='weekly')), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, '维护方式'):
            guide_pages.read_guides(bad)
        (bad / 'shortcuts.json').write_text(json.dumps(dict(json.loads((HERE / 'content/shortcuts.json').read_text('utf-8')), watch_sources=[''])), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'watch_sources'):
            guide_pages.read_guides(bad)
        (bad / 'shortcuts.json').write_text(json.dumps(dict(json.loads((HERE / 'content/shortcuts.json').read_text('utf-8')), order=0)), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'order'):
            guide_pages.read_guides(bad)

    def test_originals_and_install(self):
        payload = Path(self.record['path']).read_bytes()
        self.assertEqual(sha256(payload).hexdigest(), self.record['sha256'])
        self.assertEqual((self.owner / 'current.json').read_bytes(), payload)
        data = json.loads(payload)
        self.assertRegex(data['version'], '^G-[0-9a-f]{12}$')
        self.assertEqual(data['schema'], 'wly.owner-guides.v1')
        self.assertEqual({row['visibility'] for row in data['catalog']}, set('ABCD'))
        self.assertEqual({row['slug'] for row in data['catalog']}, set(data['pages']))
        for level in 'ABC':
            page = data['pages']['example-' + level.lower()]
            self.assertIn('示例原文' + level, page['body_html'])
            self.assertIn('<table>', page['body_html'])
            self.assertIn('<ol>', page['body_html'])
            self.assertIn('操作', page['toc_html'])
        self.assertIn('对外换了说法', data['pages']['example-c']['body_html'])
        self.assertEqual(data['pages']['shortcuts']['item_count'], self.shortcut_count)
        dest = self.root / 'service'
        install = publish_site.install_owner_guides
        self.assertEqual(install(self.record, dest)['status'], 'installed')
        self.assertEqual((dest / (data['version'] + '.json')).read_bytes(), payload)
        Path(self.record['path']).write_bytes(payload + b' ')
        self.assertIn('SHA-256', install(self.record, dest)['reason'])
        self.assertEqual((dest / 'current.json').read_bytes(), payload)

    def test_private_data_cannot_target_site(self):
        originals = guide_pages.read_guides(self.root / 'private', private=True)
        with self.assertRaisesRegex(ValueError, '本人原稿'):
            guide_pages.write_public({'example-c': originals['example-c']}, self.dist, '', str)
        with patch.dict(os.environ, WLY_OWNER_GUIDES_OUT=str(self.dist / 'guides')):
            with self.assertRaises(ValueError):
                assembly['build_owner_guides'](self.dist, self.public)
        with self.assertRaises(ValueError):
            guide_pages.read_guides(self.root / 'private')

    def test_archived_lifecycle_sorting_and_compatibility(self):
        base = self.root / 'archived-case'
        public_dir, private_dir, out_dir = base / 'public', base / 'private', base / 'dist'
        public_dir.mkdir(parents=True)
        private_dir.mkdir()
        out_dir.mkdir()
        ai = public_dir / 'command-my-ai'
        ai.mkdir()
        for name in ('guide.json', 'body.css', 'body.html'):
            (ai / name).write_bytes((HERE / 'content/command-my-ai' / name).read_bytes())

        def put(folder, slug, title, level='D', *, bundle=False, **fields):
            data = dict(slug=slug, title=title, visibility=level, updated_at='2026-12-30',
                        summary=f'{title}简介', devices=['desktop'], **fields)
            path = folder / slug / 'guide.json' if bundle else folder / f'{slug}.json'
            path.parent.mkdir(exist_ok=True)
            path.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
            return path.parent

        put(public_dir, 'long-a', '长期手册甲', order=2, sections=[dict(title='步骤', markdown='长期正文。')])
        put(public_dir, 'temp-active', '进行中临时手册', layout='canvas', temporary=True,
            done_when='完成并回读', temporary_note='核实后转归档。',
            sections=[dict(title='临时步骤', markdown='临时正文。')])
        arch_dir = put(public_dir, 'arch-custom', '旧流程归档手册', layout='canvas', bundle=True,
                       temporary=True, done_when='旧判据', temporary_note='旧临时提示',
                       style_file='body.css',
                       archived=dict(at='2026-12-31', reason='这套旧流程已停用，改用新方案',
                                     archive_ref='E:\\PCConfig\\docs\\recovery\\bios-settings.md'))
        (arch_dir / 'body.html').write_text('<section id="steps"><h2><span class="number">01</span>保留步骤</h2>'
                                            '<img src="assets/photo.svg" alt="示意"></section>', encoding='utf-8')
        (arch_dir / 'body.css').write_text('section { opacity: 1 }', encoding='utf-8')
        (arch_dir / 'assets').mkdir()
        (arch_dir / 'assets/photo.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg"/>', encoding='utf-8')
        put(public_dir, 'arch-legacy-keys', '旧字段兼容归档', layout='standard',
            archived=dict(done_at='2026-12-30', summary='已完成主板设置并核实'),
            sections=[dict(title='核对', markdown='保留旧步骤。')])
        put(public_dir, 'arch-minimal', '无理由中性归档', layout='wide', archived={},
            sections=[dict(title='记录', markdown='中性归档正文。')])
        put(public_dir, 'arch-date-only', '仅日期归档', layout='wide', archived=dict(at='2026-12-29'),
            sections=[dict(title='记录', markdown='仅日期正文。')])
        put(public_dir, 'legacy-past', '彻底撤下旧册', temporary=True,
            retired=dict(done_at='2026-12-23', summary='已撤除', archive_ref='新文档'),
            sections=[dict(title='不输出', markdown='不应出现在站点。')])
        put(private_dir, 'arch-private-a', '本人归档备忘', level='A', temporary=True,
            archived=dict(at='2026-12-31', reason='阶段结束留档，不再维护'),
            sections=[dict(title='备忘', markdown='本人归档原文。')])

        public = guide_pages.read_guides(public_dir)
        private = guide_pages.read_guides(private_dir, private=True)
        guide_pages.write_public(public, out_dir, assembly['make_header']('手册'), assembly['with_motion'])

        def page(slug):
            return BeautifulSoup((out_dir / 'guides' / slug / 'index.html').read_text('utf-8'), 'html.parser')

        custom = page('arch-custom')
        legacy_keys = page('arch-legacy-keys')
        minimal = page('arch-minimal')
        date_only = page('arch-date-only')
        active_temp = page('temp-active')
        past = page('legacy-past')

        expected_public_order = ['command-my-ai', 'long-a', 'temp-active',
                                 'arch-custom', 'arch-date-only', 'arch-legacy-keys', 'arch-minimal']
        self.assertEqual([a['data-slug'] for a in custom.select('.switcher .guides a')], expected_public_order)
        self.assertEqual([a['data-slug'] for a in legacy_keys.select('aside .guides a')], expected_public_order)

        # Catalog badges and data attributes: archived supersedes temporary.
        temp_link = custom.select_one('.switcher .guides a[data-slug="temp-active"]')
        self.assertEqual(temp_link.get('data-temporary'), 'true')
        self.assertIsNone(temp_link.get('data-archived'))
        self.assertEqual(temp_link.select_one('.badge.temporary').text, '临时')

        arch_link = custom.select_one('.switcher .guides a[data-slug="arch-custom"]')
        self.assertEqual(arch_link.get('data-archived'), 'true')
        self.assertIsNone(arch_link.get('data-temporary'))
        self.assertEqual(arch_link.select_one('.badge.archived').text, '已归档')
        self.assertIsNone(arch_link.select_one('.badge.temporary'))

        # Page header, notice banner, full body & assets preserved; no hardcoded "已完成".
        self.assertEqual(custom.select_one('.eyebrow > .archived:not([hidden])').text, '已归档')
        self.assertIsNotNone(custom.select_one('.eyebrow > .temporary[hidden]'))
        self.assertEqual(custom.select_one('aside .archived:not([hidden])').text, '已归档')
        self.assertIsNotNone(custom.select_one('aside .temporary[hidden]'))
        self.assertEqual(custom.select_one('.temporary-note').text, '')
        custom_note = custom.select_one('.archived-note').text
        self.assertEqual(
            custom_note,
            '已归档（2026-12-31）：这套旧流程已停用，改用新方案；归档去向：E:\\PCConfig\\docs\\recovery\\bios-settings.md；通常不再维护。',
        )
        self.assertNotIn('已完成', custom_note)
        self.assertIn('保留步骤', custom.article.text)
        self.assertEqual(custom.article.img['src'], '/guides/arch-custom/assets/photo.svg')
        self.assertTrue((out_dir / 'guides/arch-custom/assets/photo.svg').is_file())
        self.assertTrue((out_dir / 'guides/arch-custom/body.css').is_file())

        # Legacy field fallback (done_at / summary) & neutral fallback when reason omitted.
        self.assertEqual(legacy_keys.select_one('.archived-note').text, '已归档（2026-12-30）：已完成主板设置并核实；通常不再维护。')
        self.assertEqual(minimal.select_one('.archived-note').text, '已归档，通常不再维护。')
        self.assertNotIn('已完成', minimal.select_one('.archived-note').text)
        self.assertEqual(date_only.select_one('.archived-note').text, '已归档（2026-12-29），通常不再维护。')
        self.assertNotIn('已完成', date_only.select_one('.archived-note').text)
        self.assertEqual(active_temp.select_one('.archived-note').text, '')
        self.assertIsNotNone(active_temp.select_one('.eyebrow > .archived[hidden]'))

        # Legacy retired tombstone remains intact and out of catalog.
        self.assertIn('已完成并归档', past.article.text)
        self.assertIsNone(custom.select_one('a[href="/guides/legacy-past/"]'))

        # Owner bundle keeps archived guides (public + A-level) sorted after active temporary guides.
        _, raw_owner = guide_pages.owner_payload(public, private)
        owner = json.loads(raw_owner)
        self.assertEqual([row['slug'] for row in owner['catalog']], [*expected_public_order, 'arch-private-a'])
        self.assertNotIn('legacy-past', owner['pages'])
        self.assertFalse(owner['pages']['arch-custom']['temporary'])
        self.assertEqual(owner['pages']['arch-custom']['archived'], {
            'at': '2026-12-31',
            'reason': '这套旧流程已停用，改用新方案',
            'archive_ref': 'E:\\PCConfig\\docs\\recovery\\bios-settings.md',
        })
        self.assertEqual(owner['pages']['arch-legacy-keys']['archived'], {
            'at': '2026-12-30',
            'reason': '已完成主板设置并核实',
        })
        self.assertEqual(owner['pages']['arch-minimal']['archived'], {})
        self.assertFalse(owner['pages']['arch-private-a']['temporary'])
        self.assertEqual(owner['pages']['arch-private-a']['archived']['reason'], '阶段结束留档，不再维护')

        # Invalid archived field types rejected cleanly.
        bad = base / 'bad-archived'
        bad.mkdir()
        (bad / 'command-my-ai').mkdir()
        for name in ('guide.json', 'body.css', 'body.html'):
            (bad / 'command-my-ai' / name).write_bytes((HERE / 'content/command-my-ai' / name).read_bytes())
        for bad_val, pattern in [(True, '对象'), ('2026-12-31', '对象'), ({'reason': 123}, 'archived.reason')]:
            put(bad, 'broken', '错误归档', archived=bad_val, sections=[dict(title='甲', markdown='正文')])
            with self.subTest(bad_val=bad_val), self.assertRaisesRegex(ValueError, pattern):
                guide_pages.read_guides(bad)

    def test_archived_js_runtime_and_update_skip(self):
        # 1. Verify guides.js runtime handles archived banner, supersedes temporary, and sorts catalog tiers.
        js_path = (HERE / 'guides.js').as_posix()
        probe = f"""
import vm from 'node:vm';
import {{ readFileSync }} from 'node:fs';
import assert from 'node:assert/strict';

const src = readFileSync({json.dumps(js_path)}, 'utf8');
const noop = () => {{}};
const makeEl = (tag = 'div') => ({{
  tagName: tag, className: '', textContent: '', innerHTML: '', hidden: false, style: {{}},
  dataset: {{}}, attrs: {{}}, children: [], childNodes: [], parentElement: {{}},
  addEventListener: noop, removeAttribute(k) {{ delete this.attrs[k]; }},
  setAttribute(k, v) {{ this.attrs[k] = v; }}, toggleAttribute: noop,
  append(...kids) {{ this.children.push(...kids); this.childNodes.push(...kids); }},
  replaceChildren(...kids) {{ this.children = [...kids]; this.childNodes = [...kids]; }},
  cloneNode() {{ return {{ ...this, dataset: {{ ...this.dataset }}, children: [...this.children], childNodes: [...this.childNodes] }}; }},
  isEqualNode() {{ return false; }},
  querySelectorAll: () => [],
  querySelector: () => null,
}});
const slots = new Map([
  ['.chapters', makeEl('nav')], ['.guide-body', makeEl('article')], ['.workspace > aside', makeEl('aside')],
  ['.eyebrow', makeEl('div')], ['.lock-note', makeEl('p')], ['.filters', makeEl('div')], ['.mark', makeEl('p')],
  ['.switcher', makeEl('details')], ['h1', makeEl('h1')], ['.summary', makeEl('p')], ['.level', makeEl('span')],
  ['.eyebrow > .temporary', makeEl('span')], ['.eyebrow > .archived', makeEl('span')],
  ['.eyebrow time', makeEl('time')], ['.applies', makeEl('span')],
  ['.guide > .temporary-note', makeEl('p')], ['.guide > .archived-note', makeEl('p')],
  ['.switcher .guides', makeEl('nav')],
]);
const asideTemp = makeEl('span'), asideArch = makeEl('span'), asideGuides = makeEl('nav');
const aside = slots.get('.workspace > aside');
aside.querySelector = s => ({{ '.temporary': asideTemp, '.archived': asideArch, '.guides': asideGuides,
  '.visibility': makeEl('span'), 'time': makeEl('time'), '.devices': makeEl('span') }})[s] || makeEl('span');
const eyebrow = slots.get('.eyebrow');
eyebrow.querySelector = () => slots.get('.eyebrow time');
const switcher = slots.get('.switcher');
switcher.querySelector = () => slots.get('.switcher .guides');
slots.get('.filters').querySelector = () => ({{ dataset: {{ filter: 'all' }} }});
const main = makeEl('main');
main.dataset = {{ slug: 'arch-demo', level: 'D', layout: 'canvas' }};
slots.get('.guide-body').dataset.slug = 'arch-demo';
main.querySelector = s => slots.get(s) || makeEl();
main.cloneNode = () => main;

const catalog = [
  {{ slug: 'arch-demo', title: '归档甲', visibility: 'D', layout: 'canvas', href: '/guides/arch-demo/', order: 2, temporary: true,
     archived: {{ at: '2026-12-31', reason: '旧流程已停用', archive_ref: 'E:\\\\PCConfig\\\\docs\\\\recovery\\\\bios-settings.md' }} }},
  {{ slug: 'temp-1', title: '临时甲', visibility: 'D', href: '/guides/temp-1/', temporary: true }},
  {{ slug: 'long-1', title: '长期甲', visibility: 'D', href: '/guides/long-1/', order: 1 }},
  {{ slug: 'arch-empty', title: '归档乙', visibility: 'D', href: '/guides/arch-empty/', archived: {{}} }},
];
const item = {{ ...catalog[0], updated_at: '2026-12-31', toc_html: '', body_html: '<p>正文</p>', devices: [] }};
const payload = {{ schema: 'wly.owner-guides.v1', version: 'G-0123456789ab', catalog, item }};
vm.runInNewContext(src, {{
  document: {{ querySelector: () => main, createElement: makeEl, addEventListener: noop, title: '' }},
  location: {{ hostname: 'wly0829.cn', hash: '', pathname: '/guides/arch-demo/', search: '' }},
  URLSearchParams, localStorage: {{ getItem: () => 'x'.repeat(43) }}, navigator: {{ onLine: true }},
  addEventListener: noop, requestAnimationFrame: noop, scrollTo: noop,
  window: {{ LiveView: {{ isPublic: () => false, shown: noop, owner: noop }} }},
  AbortController, AbortSignal, setTimeout: noop, clearTimeout: noop,
  fetch: async () => ({{ status: 200, json: async () => payload }}),
}});
await new Promise(setImmediate);
assert.equal(slots.get('.eyebrow > .archived').hidden, false);
assert.equal(slots.get('.eyebrow > .temporary').hidden, true);
assert.equal(asideArch.hidden, false);
assert.equal(asideTemp.hidden, true);
assert.equal(slots.get('.guide > .temporary-note').textContent, '');
assert.equal(
  slots.get('.guide > .archived-note').textContent,
  '已归档（2026-12-31）：旧流程已停用；归档去向：E:\\\\PCConfig\\\\docs\\\\recovery\\\\bios-settings.md；通常不再维护。'
);
const slugs = slots.get('.switcher .guides').children.map(a => a.dataset.slug);
assert.deepEqual(slugs, ['long-1', 'temp-1', 'arch-demo', 'arch-empty']);
const archLink = slots.get('.switcher .guides').children[2];
assert.equal(archLink.dataset.archived, 'true');
assert.equal(archLink.dataset.temporary, undefined);
assert.equal(archLink.children[1].className, 'badge archived');
assert.equal(archLink.children[1].textContent, '已归档');
"""
        proc = subprocess.run(['node', '--input-type=module', '-e', probe],
                              capture_output=True, text=True, encoding='utf-8')
        self.assertEqual(proc.returncode, 0, proc.stderr or proc.stdout)

        # 2. Verify tools/update.py skips archived guides in both guide_reviews and renames.
        sys.path.insert(0, str(ROOT / 'tools'))
        import update as update_tool
        sandbox = self.root / 'update-check'
        guides_dir = sandbox / 'site-v2/first-layer/guides-page/content'
        guides_dir.mkdir(parents=True)
        (guides_dir / 'arch-one.json').write_text(json.dumps({
            'slug': 'arch-one', 'title': '已归档样本', 'visibility': 'D', 'updated_at': '2026-12-30',
            'temporary': True, 'archived': {'at': '2026-12-31', 'reason': '旧方案停用'},
            'sections': [{'title': '节', 'markdown': '旧名字留档'}]
        }, ensure_ascii=False), encoding='utf-8')
        (guides_dir / 'active-one.json').write_text(json.dumps({
            'slug': 'active-one', 'title': '活跃样本', 'visibility': 'D', 'updated_at': '2026-12-30',
            'sections': [{'title': '节', 'markdown': '旧名字待替换'}]
        }, ensure_ascii=False), encoding='utf-8')
        import io
        buf = io.StringIO()
        with patch.object(update_tool, 'ROOT', sandbox), patch('sys.stdout', buf), \
                patch.dict(os.environ, WLY_PRIVATE_GUIDES_DIR=str(sandbox / 'no-priv')):
            update_tool.guide_reviews(sandbox / 'no-comp', paths={})
        output = buf.getvalue()
        self.assertIn('arch-one', output)
        self.assertIn('已归档，通常不再维护，跳过（2026-12-31：旧方案停用）', output)
        self.assertIn('| active-one |', output)
        self.assertIn('本轮核对', output)
        # Ensure active-one appears before arch-one in review checklist order.
        self.assertLess(output.index('| active-one |'), output.index('| arch-one |'))

        # Verify renames() also skips archived guides while still scanning active guides.
        rename_dir = sandbox / 'rename-out'
        rename_dir.mkdir()
        with patch.object(update_tool, 'ROOT', sandbox), \
                patch.object(update_tool, 'default_guide_slug', return_value='command-my-ai'), \
                patch.dict(os.environ, WLY_PRIVATE_GUIDES_DIR=str(sandbox / 'no-priv')):
            out_file = Path(update_tool.renames({'renames': [{'old': '旧名字', 'new': '新名字'}]}, rename_dir))
        found = json.loads(out_file.read_text('utf-8'))
        self.assertIn('/guides/active-one/', found)
        self.assertNotIn('/guides/arch-one/', found)


if __name__ == '__main__':
    unittest.main(verbosity=2)
