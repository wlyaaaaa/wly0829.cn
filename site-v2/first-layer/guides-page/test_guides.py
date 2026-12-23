"""Run with python -B -X utf8 site-v2/first-layer/guides-page/test_guides.py."""
from hashlib import sha256
import json
import os
from pathlib import Path
import runpy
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


def fixtures(root):
    public, private = root / 'public', root / 'private'
    public.mkdir()
    private.mkdir()
    meta = dict(updated_at='2026-12-23', summary='核对设备维护顺序。', devices=[])
    def put(folder, slug, title, level, **fields):
        data = dict(meta, slug=slug, title=title, visibility=level, **fields)
        (folder / f'{slug}.json').write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    (public / 'shortcuts.json').write_bytes((HERE / 'content/shortcuts.json').read_bytes())
    put(public, 'example-b', '个人设备维护备忘', 'B', subject='个人设备维护', item_count=12)
    put(public, 'example-c', '网络环境日常排查', 'C', sections=[dict(title='设置', markdown='示例改写正文')])
    for level in 'ABC':
        put(private, 'example-' + level.lower(), '示例原题' + level, level,
            sections=[dict(title='操作', markdown=f'示例原文{level}\n\n1. 开始\n2. 完成\n\n'
                           '| 设备 | 结果 |\n| --- | --- |\n| 样例 | 好 |', rewritten=level == 'C')],
            public_diff_note='第一节示例已改写' if level == 'C' else '')
    return public, private


class GuideBuild(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.dist, self.owner = self.root / 'dist', self.root / 'owner'
        self.dist.mkdir()
        public, private = fixtures(self.root)
        self.public = guide_pages.read_guides(public)
        with patch.dict(os.environ, WLY_PRIVATE_GUIDES_DIR=str(private), WLY_OWNER_GUIDES_OUT=str(self.owner)):
            self.record = assembly['build_owner_guides'](self.dist, self.public)
        guide_pages.write_public(self.public, self.dist, assembly['make_header']('手册'), assembly['with_motion'])

    def test_static_pages(self):
        text = '\n'.join(file.read_text(encoding='utf-8') for file in self.dist.rglob('*') if file.is_file())
        for private in ('example-a', '示例原题', '示例原文', '第一节示例已改写'):
            self.assertNotIn(private, text)
        self.assertFalse((self.dist / 'guides/example-a').exists())
        def page(route):
            return BeautifulSoup((self.dist / 'guides' / route / 'index.html').read_bytes(), 'html.parser')
        b, c, d = page('example-b'), page('example-c'), page('')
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
        self.assertEqual(len(d.select('.shortcut')), 29)
        self.assertIn('Ctrl+Win+/', d.article.text)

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
        self.assertEqual(data['pages']['shortcuts']['item_count'], 29)
        dest = self.root / 'service'
        install = publish_site.install_owner_guides
        self.assertEqual(install(self.record, dest)['status'], 'installed')
        self.assertEqual((dest / (data['version'] + '.json')).read_bytes(), payload)
        Path(self.record['path']).write_bytes(payload + b' ')
        self.assertIn('SHA-256', install(self.record, dest)['reason'])
        self.assertEqual((dest / 'current.json').read_bytes(), payload)

    def test_private_data_cannot_target_site(self):
        with patch.dict(os.environ, WLY_OWNER_GUIDES_OUT=str(self.dist / 'guides')):
            with self.assertRaises(ValueError):
                assembly['build_owner_guides'](self.dist, self.public)
        with self.assertRaises(ValueError):
            guide_pages.read_guides(self.root / 'private')


if __name__ == '__main__':
    unittest.main(verbosity=2)
