import importlib.util
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import tempfile
from threading import Barrier
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('assembly', ROOT / 'site-v2/site-assembly/组装.py')
assembly = importlib.util.module_from_spec(spec)
spec.loader.exec_module(assembly)


class AssemblyInputs(unittest.TestCase):
    def test_public_guide_names_in_page_heads(self):
        with tempfile.TemporaryDirectory() as temp:
            site = Path(temp) / 'site'
            table = Path(temp) / 'catalog.md'
            table.write_text('## 项目表\n|项目ID|中文名|状态|\n|---|---|---|\n'
                             '|p|名册项目|做完|\n|hidden|隐藏项目|做完|\n'
                             '## 技能表\n|技能ID|归属项目ID|中文名|状态|\n|---|---|---|---|\n'
                             '|s|p|技能|做完|\n|secret|p|隐藏技能|做完|\n', encoding='utf-8')
            scripts = [site / 'live/_lib/live-ui.js', site / 'live/agents/moved.js']
            for script in scripts:
                script.parent.mkdir(parents=True)
                script.write_text('start();', encoding='utf-8')
            with patch.multiple(assembly, SITE=site, TABLE=table, SITE_ICONS=(), list_thumbnails=lambda _: [],
                                make_art=lambda *_: ('', '', 0), write_projects_page=lambda *_: 0,
                                write_skills_page=lambda *_: 0):
                projects, skills = assembly.load_catalog(({'hidden'}, {'secret'}))
                pages = {}
                for row in projects:
                    pid = row['项目ID']
                    folder = site / pid
                    folder.mkdir()
                    (folder / 'project.json').write_text('{}', encoding='utf-8')
                    (folder / 'content.js').write_text('window.PAGE_DATA = {"page":[{"imageText":"","image":"a"}]};', encoding='utf-8')
                    pages[pid] = []
                    for key in ['project', *(s['技能ID'] for s in skills if s['归属项目ID'] == pid)]:
                        (folder / (key + '.html')).write_text('<title>Test</title><main data-page="page"></main>', encoding='utf-8')
                        pages[pid].append(dict(种类='主页' if key == 'project' else '技能页', 技能ID=key,
                            名字='' if key == 'project' else '讲解' + key, 地址=f'/{pid}/{key}.html',
                            它是什么='首句。次句。', 封面文件='a'))
                _, cards, _, _ = assembly.build_lists(projects, skills, pages)
                assembly.build_page_heads(pages, cards, projects)
            self.assertFalse((site / 'hidden').exists() or (site / 'p/secret.html').exists())
            for script, key, expected in zip(scripts, ['ProjectGuideTitles', 'AgentSkillGuides'],
                    [{'p': '名册项目'}, {'s': ['/p/s.html', '首句。', '讲解s']}]):
                prefix, body = script.read_text(encoding='utf-8').split(';\n', 1)
                self.assertEqual(body, 'start();')
                assignment, data = prefix.split(' = ', 1)
                self.assertEqual(assignment, 'window.' + key)
                self.assertEqual(json.loads(data), expected)

    def test_worktrees_share_keys_but_input_changes_miss(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            outside = root / 'middle'
            outside.write_bytes(b'outside')
            def key(name, data=b'same'):
                page = root / name / 'site-v2/index.html'
                page.parent.mkdir(parents=True, exist_ok=True)
                page.write_bytes(data)
                with patch.object(assembly, 'S', page.parent):
                    return assembly.input_key([page, outside])
            baseline = key('a')
            self.assertEqual(baseline, key('z'))
            self.assertNotEqual(baseline, key('z', b'changed'))
            outside.write_bytes(b'changed')
            self.assertNotEqual(baseline, key('a'))

    def test_parallel_writers_publish_only_complete_entries(self):
        with tempfile.TemporaryDirectory() as temp:
            root, barrier = Path(temp), Barrier(4)
            tree, entry = root / 'tree', root / 'font'
            def publish(i):
                with assembly.stage_tree(tree) as pending:
                    (pending / 'page').write_bytes(b'page')
                    barrier.wait(timeout=10)
                assembly.atomic_cache_write(entry, b'font')
            with ThreadPoolExecutor(4) as pool:
                list(pool.map(publish, range(4)))
            self.assertEqual((tree / 'page').read_bytes(), b'page')
            self.assertTrue((tree / '.complete').is_file())
            self.assertEqual(entry.read_bytes(), b'font')
            with patch.object(os, 'replace', side_effect=PermissionError):
                assembly.atomic_cache_write(entry, b'font')
                with patch.object(Path, 'read_bytes', side_effect=[PermissionError, PermissionError, b'font']):
                    assembly.atomic_cache_write(entry, b'font')
                with self.assertRaises(PermissionError):
                    assembly.atomic_cache_write(entry, b'other')
            self.assertEqual(entry.read_bytes(), b'font')
            self.assertFalse(list(root.glob('.tmp-*')))

    def test_assembled_reader_rechecks_missing_and_busy_trees(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(assembly, 'CACHE', Path(temp)):
            root, dst = Path(temp) / 'assembled', Path(temp) / 'out'
            for key in 'abcdef':
                with assembly.stage_tree(root / key) as pending:
                    (pending / 'files').mkdir()
                    (pending / 'files/page').write_text(key)
                for p in (root / key, root / key / '.complete'):
                    os.utime(p, (1, 1))
            for key in 'cdef':
                os.utime(root / key)
            def build():
                dst.mkdir()
                (dst / 'page').write_text('rebuilt')
            with patch.object(assembly.shutil, 'copytree', side_effect=PermissionError):
                assembly.cached_tree('assembled', 'a', dst, build)
            self.assertEqual((dst / 'page').read_text(), 'rebuilt')
            (root / 'b/.complete').unlink()
            assembly.cached_tree('assembled', 'b', dst.with_name('next'), lambda: dst.rename(dst.with_name('next')))
            self.assertEqual((root / 'b/files/page').read_text(), 'rebuilt')
            os.utime(root / 'a/.complete', (1, 1))
            lock = assembly.tree_lock
            def refresh(tree):
                os.utime(tree / '.complete')
                return lock(tree)
            with patch.object(assembly, 'tree_lock', refresh):
                assembly.keep_recent_trees(root, '[a-f]', marker='.complete')
            self.assertTrue((root / 'a/files/page').exists())

    def test_editor_notes_are_not_fingerprinted_but_build_inputs_are(self):
        editor = assembly.PIPE / 'agents'
        with tempfile.TemporaryDirectory(prefix='draft-fixture-', dir=editor) as scratch:
            draft = Path(scratch) / 'draft.md'
            draft.write_text('Synthetic private draft.', encoding='utf-8')
            inputs = set(assembly.source_files())
            self.assertNotIn(draft, inputs)
            self.assertIn(assembly.TABLE, inputs)
            self.assertIn(assembly.PIPE / '公开页禁用词.txt', inputs)
            self.assertIn(assembly.S / '配置/规则公开改写.json', inputs)
            self.assertIn(assembly.WEB / 'agents/content.js', inputs)


if __name__ == '__main__':
    unittest.main()
