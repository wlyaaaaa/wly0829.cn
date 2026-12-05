"""Address-only migration, binary preservation, and remote-body verification."""
import importlib.util
import copy
import json
import os
from pathlib import Path
import threading
import shutil
import subprocess
import sys
import unittest
import uuid
from email.message import Message
from unittest.mock import patch
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('oss_release', ROOT/'scripts/prepare-oss-release.py')
oss = importlib.util.module_from_spec(spec)
spec.loader.exec_module(oss)


class OssReleaseTests(unittest.TestCase):
    def test_offline_previous_chunk_url_survives_absence_but_current_bytes_win(self):
        base = 'http://127.0.0.1:8765'; rel = 'assets/old.js'
        old_url = base+'/releases/previous/'+rel; original = b'void 0;'
        row = {'url': old_url, 'key': 'releases/previous/'+rel, 'bytes': len(original),
               'sha256': oss.hashlib.sha256(original).hexdigest(), 'content_type': 'application/javascript'}
        row['source'] = {name: row[name] for name in ('bytes', 'sha256')}
        for index, payload in enumerate((None, original, b'void 1;')):
            path = self.source/rel; path.unlink(missing_ok=True)
            if payload is not None: path.write_bytes(payload)
            (self.source/'index.html').write_bytes(('<script src="/'+rel+'?v=1#part"></script>'
                '<script src="'+old_url+'"></script>').encode())
            manifest = oss.read(self.source/oss.MANIFEST)
            manifest['files'] = {key: value for key, value in oss.inventory(self.source).items() if key != oss.MANIFEST}
            manifest['previous_oss'] = {'asset_base_url': base, 'objects': {rel: row}}
            oss.write(self.source/oss.MANIFEST, manifest)
            out = self.root/('old-chunk-'+str(index))
            plan = oss.prepare(self.source, base, 'releases/current', out, allow_test=True, offline=True)
            html = (out/'github/index.html').read_text('utf8')
            expected = old_url if payload in (None, original) else plan['objects'][rel]['url']
            self.assertIn('src="'+expected+'?v=1#part"', html)
            self.assertIn('src="'+expected+'"', html)
            if payload is None:
                self.assertIn('releases/previous/'+rel, plan['reference_keys'])
                self.assertNotIn(rel, plan['closure'].get('index.html', []))
            if payload not in (None, original): self.assertNotEqual(expected, old_url)
        rewrite = oss.Rewriter({'index.html': {}}, base, 'releases/current', 'https://wly0829.cn', version=8)
        rewrite.previous_urls = {old_url: rel}; rewrite.previous_assets = {rel: old_url}
        cache = oss.FinalizeCache(self.source, False, {}); raw = ('<script src="'+old_url+'"></script>').encode()
        self.assertIn(old_url.encode(), cache.rewrite(rewrite, raw, 'index.html'))
        rewrite.previous_assets[rel] = old_url.replace('/previous/', '/published/')
        self.assertIn(rewrite.previous_assets[rel].encode(), cache.rewrite(rewrite, raw, 'index.html'))

    def test_delta_reuses_virtual_inherited_text_but_rechecks_physical_text(self):
        from types import SimpleNamespace
        path = self.source/'assets/site.css'
        before = path.read_bytes()
        rewrite = SimpleNamespace(retained={'legacy/missing.css': {'sha256':'not-physical'},
            'assets/site.css': {'sha256':oss.hashlib.sha256(before).hexdigest()}}, rewrite=lambda data, owner:data)
        oss.validate_retained_text(rewrite, self.source, {'legacy/missing.css':{}})
        self.assertEqual(set(rewrite.retained), {'legacy/missing.css','assets/site.css'})
        path.write_bytes(before+b'/* changed */')
        oss.validate_retained_text(rewrite, self.source, {'legacy/missing.css':{}})
        self.assertEqual(set(rewrite.retained), {'legacy/missing.css'})

    def test_lazy_html_and_svg_images_migrate_with_their_no_js_originals(self):
        files={'index.html':{},'assets/photo.jpg':{},'assets/tile.webp':{}}
        base='https://example.oss.invalid'; prefix='releases/one'
        raw=(b'<head><meta http-equiv="Content-Security-Policy" content="img-src \'self\'"></head>'
             b'<img data-ts-src="/assets/photo.jpg"><noscript><img src="/assets/photo.jpg"></noscript>'
             b'<svg data-ts-lazy><image data-ts-src="/assets/tile.webp"></image></svg>'
             b'<noscript><svg><image href="/assets/tile.webp"></image></svg></noscript>'
             b'<div data-ts-src="symbolic-key" data-href="mcp-grants"></div>')
        rewrite=oss.Rewriter(files,base,prefix,'https://wly0829.cn',version=6)
        migrated=rewrite.rewrite(raw,'index.html')
        for rel,attribute in [('assets/photo.jpg','src'),('assets/tile.webp','href')]:
            url=(base+'/'+prefix+'/'+rel).encode()
            self.assertIn(b'data-ts-src="'+url+b'"',migrated)
            self.assertIn(attribute.encode()+b'="'+url+b'"',migrated)
        self.assertIn(b"img-src 'self' https://example.oss.invalid",migrated)
        self.assertIn(b'data-ts-src="symbolic-key" data-href="mcp-grants"',migrated)
        self.assertEqual(rewrite.references['index.html'],{'assets/photo.jpg','assets/tile.webp'})
        self.assertFalse(rewrite.missing)
        absent=oss.Rewriter({'index.html':{}},base,prefix,'https://wly0829.cn',version=6)
        absent.rewrite(b'<img data-ts-src="/assets/missing.webp">','index.html')
        self.assertTrue(any(row['url']=='/assets/missing.webp' and row['context']=='resource' for row in absent.missing))

    def test_viewer_original_image_migrates_but_live_keys_stay_symbolic(self):
        rewrite = oss.Rewriter({'index.html': {}, 'photo.jpg': {}}, 'https://example.oss.invalid', 'releases/one', 'https://wly0829.cn', version=6)
        raw = (b'<head><meta http-equiv="Content-Security-Policy" content="img-src \'self\'"></head>'
               b'<div class="slot-shot-frame" data-href="/photo.jpg"></div><div data-href="mcp-grants"></div>')
        migrated = rewrite.rewrite(raw, 'index.html')
        self.assertIn(b'data-href="https://example.oss.invalid/releases/one/photo.jpg"', migrated)
        self.assertIn(b'data-href="mcp-grants"', migrated)
        self.assertIn(b"img-src 'self' https://example.oss.invalid", migrated)
        self.assertEqual(rewrite.references['index.html'], {'photo.jpg'})
        self.assertFalse(rewrite.missing)

    def test_css_grid_strings_are_text_and_imports_are_resources(self):
        rewrite = oss.Rewriter({'style.css': {}, 'base.css': {}}, 'https://example.oss.invalid', 'releases/one', 'https://wly0829.cn')
        raw = b'@import "base.css";.grid{grid-template-areas:"annotation ."}'
        self.assertIn(b'grid-template-areas:"annotation ."', rewrite.rewrite(raw, 'style.css'))
        self.assertFalse(rewrite.missing)
        self.assertIn('base.css', rewrite.references['style.css'])
    def test_explicit_missing_or_invalid_predecessor_does_not_become_full_upload(self):
        invalid = self.root/'invalid-predecessor.json'; invalid.write_text('{"invalid":true}')
        for previous in (self.root/'missing.json', invalid):
            with self.subTest(previous=previous), self.assertRaisesRegex(ValueError, 'Explicit previous-manifest'):
                oss.prepare(self.source, 'https://fixture-bucket.oss-cn-beijing.aliyuncs.com', 'releases/fixture',
                            self.root/'must-not-exist', previous_manifest=previous)
            self.assertFalse((self.root/'must-not-exist').exists())

    def test_bird_atlas_literal_stays_relative_to_its_migrated_sprites_directory(self):
        owner='_living/_engine/bird.fixture/bird.js'
        text=b'const atlas={image:"bird-atlas.webp"}; img.src=base+atlas.image;'
        current=oss.Rewriter({owner:{},'_living/_engine/bird.fixture/bird-atlas.webp':{}},'https://example.oss.invalid','releases/one','https://wly0829.cn',version=6)
        self.assertEqual(current.rewrite(text,owner),text)
        cache = oss.FinalizeCache(self.source, False, {}); atlas = '_living/_engine/bird.fixture/bird-atlas.webp'
        current.asset_keys = {rel:'releases/new/'+rel for rel in (owner, atlas)}; current.retained = {rel:{'url':current.base+'/releases/old/'+rel} for rel in (owner, atlas)}
        self.assertEqual(cache.rewrite(current, text, owner), text)
        current.retained.pop(owner)
        self.assertEqual(cache.rewrite(current, text, owner), current.rewrite(text, owner))

    def test_retained_bird_fallback_does_not_replay_obsolete_changes(self):
        owner = '_living/_engine/bird.fixture/bird.js'; atlas = owner.replace('bird.js', 'bird-atlas.webp')
        text = b'const atlas={image:"bird-atlas.webp"}; img.src=base+atlas.image;'
        path = self.source/owner; path.parent.mkdir(parents=True); path.write_bytes(text)
        current = oss.Rewriter({owner:{}, atlas:{}}, 'https://example.oss.invalid', 'releases/new',
                               'https://wly0829.cn', version=6, source_root=self.source)
        current.asset_keys = {rel:'releases/new/'+rel for rel in (owner, atlas)}
        fallback = {'url':current.base+'/releases/local/'+owner, 'sha256':oss.hashlib.sha256(text).hexdigest()}
        current.retained = {owner:{**fallback, 'url':current.base+'/releases/remote/'+owner},
                            atlas:{'url':current.base+'/releases/local/'+atlas}}
        current.local_retained_candidates = {owner:fallback}
        cache = oss.FinalizeCache(self.source, False, {})
        with patch.object(oss, '_FINALIZE_CACHE', cache):
            oss.validate_retained_text(current, self.source, {})
            self.assertIs(current.retained[owner], fallback)
            current.changes.clear()
            replayed = cache.replayed
            self.assertEqual(cache.rewrite(current, text, owner), text)
            self.assertEqual(cache.replayed, replayed+1)
            self.assertNotIn(owner, current.changes)
            self.assertEqual(current.references[owner], {atlas})
            current.retained.pop(owner)
            edited = cache.rewrite(current, text, owner)
            self.assertNotEqual(edited, text)
            changes = copy.deepcopy(current.changes[owner])
            current.changes.clear()
            self.assertEqual(cache.rewrite(current, text, owner), edited)
            self.assertEqual(current.changes[owner], changes)

    def test_living_config_attribute_migrates_with_connect_csp_and_keeps_old_replay(self):
        config='_living/cockpit/bird-source.fixture/config.json'
        files={'cockpit/index.html':{},config:{}}
        base='https://example.oss.invalid'
        text=(b'<head><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'self\'"></head>'
              b'<div data-living-config="/_living/cockpit/bird-source.fixture/config.json?v=abc#first" data-living-first="h"></div>')
        old=oss.Rewriter(files,base,'releases/one','https://wly0829.cn',version=5)
        current=oss.Rewriter(files,base,'releases/one','https://wly0829.cn',version=6)
        self.assertEqual(old.rewrite(text,'cockpit/index.html'),text)
        rewritten=current.rewrite(text,'cockpit/index.html')
        self.assertIn(('data-living-config="'+base+'/releases/one/'+config+'?v=abc#first"').encode(),rewritten)
        self.assertIn(('connect-src \'self\' '+base).encode(),rewritten)
        self.assertIn(b'data-living-first="h"',rewritten)
        self.assertEqual(current.references,{'cockpit/index.html':{config}})
        self.assertFalse(current.missing)
        absent=oss.Rewriter({'cockpit/index.html':{}},base,'releases/one','https://wly0829.cn',version=6)
        absent.rewrite(text,'cockpit/index.html')
        self.assertTrue(any(row['url'].startswith('/_living/') and row['context']=='resource' for row in absent.missing))

    def test_image_preload_candidates_are_versioned_and_keep_browser_selection(self):
        files={'index.html':{},'assets/portrait.avif':{},'assets/wide.avif':{}}
        text=(b'<head><link rel="preload" as="image" type="image/avif" media="(orientation:landscape)" '
              b'imagesrcset="assets/portrait.avif 1280w, /assets/wide.avif?quality=full#hero 2880w" '
              b'imagesizes="(min-width:1648px) 1600px, calc(100vw - 48px)" fetchpriority="high"></head>')
        old=oss.Rewriter(files,'https://example.oss.invalid','releases/one','https://wly0829.cn',version=4)
        current=oss.Rewriter(files,'https://example.oss.invalid','releases/one','https://wly0829.cn',version=5)
        self.assertEqual(old.rewrite(text,'index.html'),text)
        rewritten=current.rewrite(text,'index.html')
        self.assertIn(b'imagesrcset="https://example.oss.invalid/releases/one/assets/portrait.avif 1280w, '
                      b'https://example.oss.invalid/releases/one/assets/wide.avif?quality=full#hero 2880w"',rewritten)
        self.assertIn(b'media="(orientation:landscape)"',rewritten)
        self.assertIn(b'imagesizes="(min-width:1648px) 1600px, calc(100vw - 48px)" fetchpriority="high"',rewritten)
        self.assertEqual(current.references,{'index.html':{'assets/portrait.avif','assets/wide.avif'}})
        self.assertFalse(current.missing)

    def test_preload_with_an_unknown_candidate_is_rejected_by_normal_preparation(self):
        page=self.source/'index.html'
        page.write_bytes(page.read_bytes()+b'<link rel="preload" as="image" imagesrcset="assets/not-present.avif 1920w">')
        manifest=oss.read(self.source/oss.MANIFEST)
        manifest['files']={key:value for key,value in oss.inventory(self.source).items() if key!=oss.MANIFEST}
        oss.write(self.source/oss.MANIFEST,manifest)
        with self.assertRaisesRegex(ValueError,'Missing local resources'):
            self.prepare()
        missing=oss.read(self.root/'output/unresolved-resources.json')
        self.assertTrue(any(row['url']=='assets/not-present.avif' and row['context']=='resource' for row in missing))

    def test_new_javascript_parser_preserves_comments_and_regex_and_maps_actual_assets(self):
        files={'_shared/comic.js':{},'_shared/scene.png':{}}
        text=("// painter's note \"/scene.png\" ---- 开场：左边还没\n"
              "/* quoted `scene.png` stays a comment */\n"
              "const pattern=/['\"\\/]/g; if(true) /[\\/]/.test('/');\n"
              "const image='scene.png'; const label='// 版权所有：原样保留';\n").encode('utf8')
        rewriter=oss.Rewriter(files,'https://example.oss.invalid','releases/one','https://wly0829.cn',version=3)
        expected=text.replace(b"const image='scene.png'",b"const image='https://example.oss.invalid/releases/one/_shared/scene.png'")
        self.assertEqual(rewriter.rewrite(text,'_shared/comic.js'),expected)
        self.assertEqual(rewriter.references,{'_shared/comic.js':{'_shared/scene.png'}})
        self.assertFalse(rewriter.missing)

    def test_new_javascript_parser_keeps_else_do_regex_and_helper_comments(self):
        files={'_shared/comic.js':{},'_shared/scene.png':{}}
        text=("if(flag) void 0; else /\"scene.png\"/.test(text);\n"
              "do /\"scene.png\"/.test(text); while(flag);\n"
              "outer: while(false){break outer\n/\"scene.png\"/.test(\"\");}\n"
              "outer2: while(false){continue outer2 // comment\n/\"scene.png\"/.test(\"\");}\n"
              "// new URL('assets/'+shot.src,location.href)\n"
              "// __vite__mapDeps= x=function(e){return`/`+e}\n"
              "const image=\"scene.png\";\n").encode()
        rewriter=oss.Rewriter(files,'https://example.oss.invalid','releases/one','https://wly0829.cn',version=3)
        expected=text.replace(b'const image="scene.png"',b'const image="https://example.oss.invalid/releases/one/_shared/scene.png"')
        self.assertEqual(rewriter.rewrite(text,'_shared/comic.js'),expected)

    def test_nested_templates_rewrite_expression_literals_and_following_images(self):
        text = br'''const view=`<li>${(() => {
          // } ` '/live/img/ignored.webp'
          /* } ` "/live/img/ignored.webp" */
          const pattern=/[}`"']/g;
          if(flag) /[}`]/.test('}');
          return ({items:[flag ? `/live/img/a.webp` : '/live/img/b.webp'], note:"}"}).items[0];
        })()}</li>`;
        const image='/live/img/after.webp';
        const escaped=`escaped \` \${'/live/img/ignored.webp'}`;'''
        files = {'live/page.js': {}, **{'live/img/'+name+'.webp': {} for name in ('a','b','after','ignored')}}
        rewrite = oss.Rewriter(files, 'https://example.oss.invalid', 'releases/one', 'https://wly0829.cn', version=9)
        expected = text
        for name in ('a','b','after'):
            path = ('/live/img/'+name+'.webp').encode()
            expected = expected.replace(path, b'https://example.oss.invalid/releases/one'+path)
        self.assertEqual(rewrite.rewrite(text, 'live/page.js'), expected)
        self.assertEqual(rewrite.references['live/page.js'], {'live/img/'+name+'.webp' for name in ('a','b','after')})
        self.assertFalse(rewrite.missing)
        excluded = []
        literals = list(oss.javascript_literals(text.decode(), excluded))
        outer = next(m for m in literals if m.start() == text.index(b'`'))
        self.assertEqual(outer[0], text[text.index(b'`'):text.index(b'</li>`')+6].decode())
        for match in literals:
            self.assertEqual(text[match.start('value'):match.end('value')].decode(), match['value'])
        masked = list(text.decode())
        for start, end in excluded: masked[start:end] = ' '*(end-start)
        self.assertIn('return ({items:[flag ?', ''.join(masked))
        self.assertNotIn('ignored.webp', ''.join(masked))

    def test_template_expressions_keep_constant_url_analysis_and_mask_raw_helpers(self):
        text = b'''const view=`new URL('assets/'+shot.src,location.href) ${(() => {
          const path='/live/img/'; const base=document.currentScript && document.currentScript.src || document.baseURI;
          return new URL(path+'a.webp',base);
        })()}`;'''
        rewrite = oss.Rewriter({'live/page.js':{}, 'live/img/a.webp':{}}, 'https://example.oss.invalid',
                               'releases/one', 'https://wly0829.cn', version=9)
        expected = text.replace(b"path+'a.webp'", b'"https://example.oss.invalid/releases/one/live/img/a.webp"')
        self.assertEqual(rewrite.rewrite(text, 'live/page.js'), expected)

    def test_template_parser_version_keeps_legacy_replay_and_ordinary_bytes(self):
        files = {'live/page.js':{}, 'live/img/a.webp':{}, 'live/img/b.webp':{}}
        raw = b"const view=`${flag ? '/live/img/a.webp' : '/live/img/b.webp'}`;"
        ordinary = br'''// '/live/img/b.webp'
        if(flag) /["'`]/.test(''); else /[}]/.test('}');
        const view=`<li>${count}</li>`; const image='/live/img/a.webp';'''
        for version in range(3, 10):
            with self.subTest(version=version):
                rewrite = oss.Rewriter(files, 'https://example.oss.invalid', 'releases/one', 'https://wly0829.cn', version=version)
                expected = raw if version<9 else raw.replace(b"'/live/img/", b"'https://example.oss.invalid/releases/one/live/img/")
                self.assertEqual(rewrite.rewrite(raw, 'live/page.js'), expected)
                expected = ordinary.replace(b"image='/live/img/", b"image='https://example.oss.invalid/releases/one/live/img/")
                self.assertEqual(rewrite.rewrite(ordinary, 'live/page.js'), expected)

    def test_lazy_picture_and_lazy_css_addresses_are_versioned(self):
        files={'index.html':{},'_shared/a.avif':{},'_shared/b.webp':{}}
        text=b'<source data-lazy-srcset="/_shared/a.avif 640w"><div data-lazy-style="background:url(\'/ _shared/b.webp\')"></div>'.replace(b'/ _shared',b'/_shared')
        old=oss.Rewriter(files,'https://example.oss.invalid','releases/one','https://wly0829.cn')
        current=oss.Rewriter(files,'https://example.oss.invalid','releases/one','https://wly0829.cn',version=2)
        self.assertEqual(old.rewrite(text,'index.html'),text)
        rewritten=current.rewrite(text,'index.html')
        self.assertIn(b'data-lazy-srcset="https://example.oss.invalid/releases/one/_shared/a.avif 640w"',rewritten)
        self.assertIn(b'background:url(\'https://example.oss.invalid/releases/one/_shared/b.webp\')',rewritten)
        self.assertFalse(current.missing)

    def setUp(self):
        # Kept under the task TEMP for the existing recycle-bin closeout tool.
        self.root = Path(os.environ.get('TEMP', ROOT/'.test-tmp')) / ('oss-test-' + uuid.uuid4().hex)
        cache_patch = patch.dict(os.environ, WLY_RELEASE_ASSET_CACHE=str(self.root/'asset-cache'))
        cache_patch.start()
        self.addCleanup(cache_patch.stop)
        self.source = self.root/'source'
        self.source.mkdir(parents=True)
        files = {
            'index.html': b'<link rel="stylesheet" href="/assets/site.css"><script type="module" src="/assets/main.js"></script><a href="/projects/demo/">demo</a><a href="https://mcp.wly0829.cn/status">status</a>',
            'projects/demo/index.html': b'<img src="assets/image.webp"><source srcset="assets/image.avif 1x, assets/image.webp 2x"><script type="application/json" id="page-data">{"video":{"src":"assets/hero.mp4","mask":"assets/mask.png"},"avif_assets":{"assets/image.webp":"assets/image.avif"},"shots":[{"src":"image.webp"}],"href":"/projects/demo/"}</script>',
            'assets/site.css': b'body{background:url(/projects/demo/assets/image.webp)} @import "./extra.css";',
            'assets/extra.css': b'body{color:green}',
            'assets/main.js': b'const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/mod.js"])))=>i.map(i=>d[i]);var y=function(e){return`/`+e};import "./mod.js";fetch("/__status");',
            'assets/mod.js': b'const r=new URL(\'assets/\'+shot.src,location.href);',
            'projects/demo/assets/image.webp': b'unchanged WebP bytes\x00\xff',
            'projects/demo/assets/image.avif': b'unchanged AVIF bytes',
            'projects/demo/assets/mask.png': b'unchanged mask bytes',
            'projects/demo/assets/hero.mp4': b'unchanged MP4 bytes' * 5,
            'search-index.js': b'window.records=[{"href":"/projects/demo/","detail":"assets/mod.js"}];',
            'CNAME': b'wly0829.cn\n', 'robots.txt': b'Sitemap: https://wly0829.cn/sitemap.xml\n',
            'sitemap.xml': b'<loc>https://wly0829.cn/projects/demo/</loc>',
        }
        for rel, body in files.items():
            p = self.source/rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(body)
        inventory = oss.inventory(self.source)
        oss.write(self.source/oss.MANIFEST, {'schema': 'wly.hybrid-release.v1', 'release_id': oss.hashlib.sha256(json.dumps(inventory, sort_keys=True).encode()).hexdigest(),
                                          'files': inventory, 'routes': ['/', '/projects/demo/'],
                                          'accepted_pages':['/', '/projects/demo/'], 'baseline_files':{}, 'release_overlay':{}})

    def hybrid(self):
        spec = importlib.util.spec_from_file_location('test_hybrid_oss', ROOT/'scripts/hybrid-release.py')
        module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
        module.ROOT = self.root/'mock-repo'
        (module.ROOT/'scripts').mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT/'scripts/prepare-oss-release.py', module.ROOT/'scripts/prepare-oss-release.py')
        return module


    def prepare(self, origin='https://fixture-bucket.oss-cn-beijing.aliyuncs.com', test=False):
        output = self.root/'output'
        plan = oss.prepare(self.source, origin, 'releases/fixture-001', output, allow_test=test)
        return output, plan

    def test_full_route_and_resource_closure_preserves_binaries(self):
        output, plan = self.prepare()
        self.assertEqual(plan['summary']['html_files'], 2)
        self.assertEqual(plan['summary']['mp4_files'], 1)
        html = (output/'github/projects/demo/index.html').read_text()
        url = 'https://fixture-bucket.oss-cn-beijing.aliyuncs.com/releases/fixture-001/'
        self.assertIn('"src":"' + url + 'projects/demo/assets/hero.mp4"', html)
        self.assertIn('"' + url + 'projects/demo/assets/image.webp":"' + url + 'projects/demo/assets/image.avif"', html)
        self.assertIn('"href":"/projects/demo/"', html)
        self.assertIn('href="/projects/demo/"', (output/'github/index.html').read_text())
        self.assertEqual((output/'github/robots.txt').read_bytes(), (self.source/'robots.txt').read_bytes())
        for rel, obj in plan['objects'].items():
            if Path(rel).suffix in ('.webp', '.avif', '.png', '.mp4'):
                self.assertTrue(obj['byte_preserved'])
                self.assertEqual((output/'oss'/rel).read_bytes(), (self.source/rel).read_bytes())
        self.assertIn(url + 'projects/demo/assets/image.webp', (output/'oss/assets/site.css').read_text())
        self.assertIn('return``+e', (output/'oss/assets/main.js').read_text())
        self.assertIn('new URL(shot.src,location.href)', (output/'oss/assets/mod.js').read_text())
        self.assertIn('fetch("/__status")', (output/'oss/assets/main.js').read_text())
        self.assertEqual((output/'oss/search-index.js').read_bytes(), (self.source/'search-index.js').read_bytes())
        oss.verify_local(output)

    def test_live_fallback_is_an_oss_asset_and_fetch_is_rewritten(self):
        fallback = self.source/'live/_fallback.json'
        fallback.parent.mkdir(parents=True, exist_ok=True)
        fallback.write_text('{"v":1,"resources":{"home":{"data":{}}}}', encoding='utf-8')
        client = self.source/'live/_lib/live-client.js'
        client.parent.mkdir(parents=True, exist_ok=True)
        client.write_text("fetch('/live/_fallback.json', {credentials: 'omit'})", encoding='utf-8')
        manifest = oss.read(self.source/oss.MANIFEST)
        manifest['files'] = {rel: row for rel, row in oss.inventory(self.source).items() if rel != oss.MANIFEST}
        oss.write(self.source/oss.MANIFEST, manifest)
        output, plan = self.prepare()
        self.assertIn('live/_fallback.json', plan['objects'])
        self.assertNotIn('live/_fallback.json', plan['github_files'])
        url = plan['objects']['live/_fallback.json']['url']
        self.assertIn(url, (output/'oss/live/_lib/live-client.js').read_text('utf-8'))
        self.assertIn("credentials: 'omit'", (output/'oss/live/_lib/live-client.js').read_text('utf-8'))
        oss.verify_local(output)

    def test_fallback_pack_index_stays_relative_and_identity_uses_each_object_key(self):
        index = self.source/'live/_fallback.json'
        part = index.parent/'_fallback/home.json'
        part.parent.mkdir(parents=True)
        body = {'v': 1, 'seq': 1, 'metadata_only': False, 'layout': 'page-packs',
                'packs': {'home': '_fallback/home.json'}, 'routes': {'home': 'home'}}
        oss.write(index, body)
        oss.write(part, {'resources': {'home': {}}})
        manifest = oss.read(self.source/oss.MANIFEST)
        manifest['files'] = {rel: row for rel, row in oss.inventory(self.source).items() if rel != oss.MANIFEST}
        oss.write(self.source/oss.MANIFEST, manifest)
        result = oss.finalize_dist(self.source)
        self.assertEqual(oss.read(index), body)
        copy = oss.read(self.source/'release-identity.json')['live_fallback']
        rel = 'live/_fallback/home.json'
        self.assertEqual(copy['packs']['home'], {'path': '/'+rel, 'origin': result['oss']['asset_base_url'],
                                               'key': result['oss']['objects'][rel]['key']})
        self.assertNotEqual(copy['key'].split('/')[1], copy['packs']['home']['key'].split('/')[1])

    def test_large_text_replays_the_same_bytes_and_dependencies_without_caching(self):
        owner = 'live/_fallback.json'
        asset = 'live/assets/cover.webp'
        files = {owner: {}, asset: {}}
        args = (files, 'https://assets.example.test', 'releases/example', 'https://wly0829.cn')
        plain = oss.Rewriter(*args, version=9)
        cached = oss.Rewriter(*args, version=9)
        cache = oss.FinalizeCache(self.source, True, {})
        small = b'{"first":"value"}'
        data = b'{"image":"/live/assets/cover.webp","padding":"0123456789012345"}'
        with patch.object(cache, 'MAX_REWRITE_BYTES', len(data) - 1):
            cache.rewrite(cached, small, 'other.json')
            results = [cache.rewrite(cached, data, owner) for _ in range(2)]
        expected = plain.rewrite(data, owner)
        self.assertEqual(results, [expected, expected])
        self.assertEqual(cached.references, plain.references)
        self.assertEqual(cached.absolute_references, plain.absolute_references)
        self.assertEqual(cached.changes, plain.changes)
        self.assertEqual(len(cache.kept), 1)

    def test_root_icons_stay_on_pages_while_svg_uses_oss(self):
        icons = {'favicon.ico': b'ICO fixture\x00\xff', 'icon-192.png': b'192 PNG fixture\x00\xff',
                 'apple-touch-icon.png': b'PNG fixture\x00\xff'}
        for name, raw in {**icons, 'favicon.svg': b'<svg xmlns="http://www.w3.org/2000/svg"/>'}.items():
            (self.source/name).write_bytes(raw)
        page = self.source/'index.html'
        page.write_bytes(b'<link rel="icon" href="/favicon.svg">'
                         b'<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">'
                         b'<link rel="apple-touch-icon" href="/apple-touch-icon.png">'+page.read_bytes())
        manifest = oss.read(self.source/oss.MANIFEST)
        manifest['files'] = {rel: row for rel, row in oss.inventory(self.source).items() if rel != oss.MANIFEST}
        manifest['release_id'] = oss.hashlib.sha256(json.dumps(manifest['files'], sort_keys=True).encode()).hexdigest()
        oss.write(self.source/oss.MANIFEST, manifest)
        base = 'https://fixture-bucket.oss-cn-beijing.aliyuncs.com'
        legacy = oss.prepare(self.source, base, 'releases/fixture', self.root/'legacy', rewriter_version=9, offline=True)
        output = self.root/'output'
        plan = oss.prepare(self.source, base, 'releases/fixture', output, offline=True)
        published = oss.read(output/'github'/oss.MANIFEST)
        self.assertEqual(legacy['objects']['icon-192.png']['content_type'], 'image/png')
        self.assertFalse('icon-192.png' in legacy['github_files'])
        self.assertEqual(plan['objects'], {rel: row for rel, row in legacy['objects'].items() if rel != 'icon-192.png'})
        for name, raw in icons.items():
            with self.subTest(name=name):
                self.assertIn(name, plan['github_files']); self.assertIn(name, published['files'])
                self.assertNotIn(name, plan['objects']); self.assertNotIn(name, published['oss']['objects'])
                self.assertEqual((output/'github'/name).read_bytes(), raw)
                self.assertFalse((output/'oss'/name).exists())
        self.assertIn('favicon.svg', plan['objects'])
        self.assertIn('href="/apple-touch-icon.png"', (output/'github/index.html').read_text())
        self.assertIn('type="image/png" sizes="192x192" href="/icon-192.png"', (output/'github/index.html').read_text())
        self.assertIn(legacy['objects']['icon-192.png']['url'], (self.root/'legacy/github/index.html').read_text())
        oss.verify_local(output)
        oss.verify_local(self.root/'legacy')
        oss.verify_manifest(published, require_remote=False)

    def test_unrecorded_source_or_target_change_is_rejected(self):
        output, _ = self.prepare()
        p = output/'oss/projects/demo/assets/hero.mp4'
        p.write_bytes(p.read_bytes() + b'changed')
        with self.assertRaisesRegex(ValueError, 'OSS inventory/bytes changed'):
            oss.verify_local(output)
        p.write_bytes(p.read_bytes()[:-7])
        source_image = self.source/'projects/demo/assets/image.webp'
        source_image.write_bytes(source_image.read_bytes() + b'changed')
        with self.assertRaisesRegex(ValueError, 'Source changed since preparation'):
            oss.verify_local(output)

    def test_share_images_move_with_assets_and_page_identity_stays_on_site(self):
        page=self.source/'index.html'
        page.write_text('<meta property="og:image" content="https://wly0829.cn/projects/demo/assets/image.webp">'
                        '<meta content="/projects/demo/assets/image.avif" name="twitter:image">'
                        '<meta property="og:url" content="https://wly0829.cn/">'
                        '<meta name="description" content="原简介完整保留">'
                        '<link rel="canonical" href="https://wly0829.cn/">',encoding='utf8')
        manifest=oss.read(self.source/oss.MANIFEST)
        manifest['files']={key:value for key,value in oss.inventory(self.source).items() if key!=oss.MANIFEST}
        oss.write(self.source/oss.MANIFEST,manifest)
        output,plan=self.prepare('https://fixture-bucket.oss-cn-shanghai.aliyuncs.com')
        html=(output/'github/index.html').read_text('utf8')
        prefix='https://fixture-bucket.oss-cn-shanghai.aliyuncs.com/releases/fixture-001/'
        self.assertIn('content="'+prefix+'projects/demo/assets/image.webp"',html)
        self.assertIn('content="'+prefix+'projects/demo/assets/image.avif"',html)
        self.assertIn('property="og:url" content="https://wly0829.cn/"',html)
        self.assertIn('name="description" content="原简介完整保留"',html)
        self.assertIn('rel="canonical" href="https://wly0829.cn/"',html)
        self.assertTrue(all((output/'oss'/rel).read_bytes()==(self.source/rel).read_bytes()
                            for rel in plan['objects'] if rel.endswith(('.webp','.avif'))))
        oss.verify_local(output)

    def test_missing_resources_and_new_output_requirement(self):
        p = self.source/'assets/site.css'
        p.write_bytes(b'body{background:url(/missing.webp)}')
        manifest = oss.read(self.source/oss.MANIFEST)
        manifest['files'] = {k:v for k,v in oss.inventory(self.source).items() if k != oss.MANIFEST}
        oss.write(self.source/oss.MANIFEST, manifest)
        with self.assertRaisesRegex(ValueError, 'Missing local resources'):
            self.prepare()
        with self.assertRaisesRegex(ValueError, 'new directory'):
            self.prepare()

    def test_remote_get_hash_cors_mime_and_video_range(self):
        served = {}
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                obj, body = served[self.path]
                byte_range = self.headers.get('Range')
                if byte_range:
                    end = int(byte_range.split('-')[1])
                    self.send_response(206)
                    self.send_header('Content-Range', f'bytes 0-{end}/{len(body)}')
                    body = body[:end+1]
                else:
                    self.send_response(200)
                self.send_header('Content-Type', obj['content_type'])
                self.send_header('Access-Control-Allow-Origin', self.headers['Origin'])
                self.send_header('x-oss-meta-sha256', obj['sha256'])
                self.send_header('Content-Length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            def log_message(self, *_):
                pass
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            output, plan = self.prepare(f'http://127.0.0.1:{server.server_port}', True)
            for rel, obj in plan['objects'].items():
                served['/' + obj['key']] = obj, (output/'oss'/rel).read_bytes()
            report = oss.verify_remote(output, workers=2)
            self.assertTrue(report['html_ready'])
            rel = 'projects/demo/assets/hero.mp4'
            self.assertEqual(report['objects'][rel]['range']['http'], 206)
            obj = plan['objects'][rel]
            served['/' + obj['key']] = obj, b'wrong remote content'
            with self.assertRaisesRegex(ValueError, 'remote objects failed'):
                oss.verify_remote(output, workers=2)
            self.assertFalse(oss.read(output/'remote-verification.json')['html_ready'])
        finally:
            server.shutdown()
            server.server_close()

    def test_release_requires_bound_get_evidence_and_rejects_changed_contract(self):
        icon = self.source/'icon-192.png'
        icon.write_bytes(b'192 PNG fixture')
        source_manifest = oss.read(self.source/oss.MANIFEST)
        source_manifest['files'][icon.name] = dict(bytes=icon.stat().st_size, sha256=oss.digest(icon))
        oss.write(self.source/oss.MANIFEST, source_manifest)
        output = self.root/'output'
        plan = oss.prepare(self.source, 'https://fixture-bucket.oss-cn-beijing.aliyuncs.com', 'releases/fixture', output,
                           rewriter_version=9, offline=True)
        self.assertIn(icon.name, plan['objects'])
        manifest = oss.read(output/'github'/oss.MANIFEST)
        with self.assertRaisesRegex(ValueError, 'GET evidence'):
            oss.verify_manifest(manifest)
        # The network/body verifier has separate real HTTP positive/negative
        # coverage. These cases verify that CI cannot accept stale or partial
        # receipts, metadata-only checks, a wrong target or a missing range.
        rows = {}
        for rel, obj in plan['objects'].items():
            row = {'status':'pass', 'http':200, 'bytes':obj['bytes'], 'sha256':obj['sha256'],
                   'content_type':obj['content_type'], 'headers':{'Access-Control-Allow-Origin':'https://wly0829.cn'}}
            if rel.endswith('.mp4'):
                body = (output/'oss'/rel).read_bytes()[:32]
                row['range'] = {'http':206, 'bytes':len(body), 'sha256':oss.hashlib.sha256(body).hexdigest(),
                                'content_range':f'bytes 0-{len(body)-1}/{obj["bytes"]}'}
            rows[rel] = row
        manifest['oss']['verification'] = {'schema':'wly.oss-remote-verification.v1',
            'release_id':plan['release_id'], 'verified_at_beijing':oss.stamp(), 'complete':True,
            'html_ready':True, 'failed':[], 'objects':rows,
            'method':'anonymous full GET body SHA256 plus MP4 byte range'}
        oss.verify_manifest(manifest)
        for change in ('stale', 'missing', 'body', 'cors', 'range', 'loopback', 'url'):
            altered = copy.deepcopy(manifest)
            proof = altered['oss']['verification']
            if change == 'stale': proof['release_id'] = 'another-release'
            elif change == 'missing': proof['objects'].pop('assets/main.js')
            elif change == 'body': proof['objects'][icon.name]['sha256'] = '0'*64
            elif change == 'cors': proof['objects']['assets/main.js']['headers'] = {}
            elif change == 'range': proof['objects']['projects/demo/assets/hero.mp4'].pop('range')
            elif change == 'loopback': altered['oss']['asset_base_url'] = 'http://127.0.0.1:8080'
            elif change == 'url': altered['oss']['objects']['assets/main.js']['url'] += '?wrong'
            with self.subTest(change=change), self.assertRaises(ValueError):
                oss.verify_manifest(altered)

    def test_receipt_binds_actual_report_and_retains_exact_object_bytes(self):
        output, plan = self.prepare()
        hybrid = self.hybrid()
        retention_spec = importlib.util.spec_from_file_location('lifecycle_retention', ROOT/'scripts/oss-retention.py')
        retention = importlib.util.module_from_spec(retention_spec); retention_spec.loader.exec_module(retention)
        with patch.object(retention, 'shared', return_value=self.root/'shared'), patch.object(retention, 'BASE', plan['asset_base_url']), patch.object(retention, 'BUCKET', 'fixture-bucket'):
            pin_path = retention.pin(output); before_pin = retention.read(pin_path)
        # Use actual prepared bytes through urllib's response contract. This
        # validates sealing/replay without claiming a cloud transfer occurred.
        class Response:
            def __init__(self, rel, request):
                ranged = request.has_header('Range')
                obj = plan['objects'][rel]
                self.headers = Message()
                self.headers['Content-Type'] = obj['content_type']
                self.headers['Access-Control-Allow-Origin'] = 'https://wly0829.cn'
                self.headers['Content-Length'] = str(obj['bytes'])
                self.headers['x-oss-hash-crc64ecma'] = '12005'
                self.headers['ETag'] = 'fixture-etag'
                self.body = (output/'oss'/rel).read_bytes()
                self.head = request.get_method() == 'HEAD'
                self.status = 206 if ranged else 200
                if ranged:
                    length = min(len(self.body),32)
                    self.headers['Content-Range'] = f'bytes 0-{length-1}/{len(self.body)}'
                    self.body = self.body[:length]
                self.offset = 0
            def read(self, n):
                if self.head: raise AssertionError('HEAD must never read response body')
                result = self.body[self.offset:self.offset+n]; self.offset += len(result); return result
            def __enter__(self): return self
            def __exit__(self, *_): pass
        addresses = {obj['url']:rel for rel,obj in plan['objects'].items()}
        serve = lambda req, timeout:Response(addresses[req.full_url], req)
        with patch.object(oss, 'urlopen', side_effect=serve):
            oss.verify_remote(output, workers=2)
        manifest = oss.read(output/'github'/oss.MANIFEST); manifest['oss']['verification'] = oss.read(output/'remote-verification.json'); oss.write(output/'github'/oss.MANIFEST, manifest)
        plan['github_files'][oss.MANIFEST] = {'bytes': (output/'github'/oss.MANIFEST).stat().st_size, 'sha256': oss.digest(output/'github'/oss.MANIFEST)}
        plan['remote_verified'] = True; oss.write(output/oss.PLAN, plan)
        with patch.object(retention, 'shared', return_value=self.root/'shared'), patch.object(retention, 'BASE', plan['asset_base_url']), patch.object(retention, 'BUCKET', 'fixture-bucket'):
            retention.pin(output)
            after_pin = retention.read(pin_path); managed = retention.read(self.root/'shared/managed.json')
            self.assertEqual(before_pin['identity_sha256'], after_pin['identity_sha256'])
            self.assertNotEqual(before_pin['plan_sha256'], after_pin['plan_sha256'])
            self.assertTrue(all(row['etag'] == 'fixture-etag' for row in managed['objects'].values()))
            sealed_plan = oss.read(output/oss.PLAN); changed_plan = copy.deepcopy(sealed_plan)
            changed_plan['source_files']['index.html']['sha256'] = '0'*64; oss.write(output/oss.PLAN, changed_plan)
            with self.assertRaisesRegex(ValueError, 'in-flight plan changed'): retention.pin(output)
            oss.write(output/oss.PLAN, sealed_plan)
        oss.verify_manifest(manifest)
        oss.verify_local(output)
        incremental = self.root/'incremental'
        next_plan = oss.prepare(self.source, plan['asset_base_url'], 'releases/fixture-002', incremental,
                                previous_manifest=output/'github'/oss.MANIFEST)
        self.assertEqual(set(next_plan['retained_objects']), set(plan['objects']))
        self.assertEqual(next_plan['objects'], plan['objects'])
        with patch.object(oss, 'verify_object_with_retries') as download:
            self.assertTrue(oss.verify_remote(incremental)['complete'])
        download.assert_not_called()
        (output/'github/index.html').write_bytes(b'changed after sealing')
        with self.assertRaisesRegex(ValueError, 'Prepared GitHub inventory/bytes changed'):
            oss.verify_local(output)


    def test_historical_asset_preparation_restores_only_named_home_entries(self):
        records=[{'id':identity,'href':'/'} for _ in range(2)
                 for identity in ('home-01-link-1-0','home-01-link-2-0')]
        home=('<header><a class="nav-link" href="/"><span data-label-text="怎么协作"></span></a>'
              '<a class="nav-link" href="/"><span data-label-text="驾驶舱"></span></a></header>'
              '<script id="page-data" type="application/json">'+json.dumps({'records':records},ensure_ascii=False)+'</script>'
              '<script src="/assets/main.js"></script>').encode()
        (self.source/'index.html').write_bytes(home)
        for route in ('projects/agents','cockpit'):
            path=self.source/route/'index.html';path.parent.mkdir(parents=True);path.write_bytes(b'<title>real target</title>')
        for case,target in (('fallback','/projects/agents/'),('restored','/how/')):
            if case=='restored':
                path=self.source/'how/index.html';path.parent.mkdir();path.write_bytes(b'<title>published how</title>')
            manifest=oss.read(self.source/oss.MANIFEST)
            manifest['files']={k:v for k,v in oss.inventory(self.source).items() if k!=oss.MANIFEST}
            oss.write(self.source/oss.MANIFEST,manifest)
            output=self.root/case
            plan=oss.prepare(self.source,'https://fixture-bucket.oss-cn-beijing.aliyuncs.com','releases/fixture-001',output,rewriter_version=3)
            proof=plan['home_entry_overlay']
            self.assertEqual(len(proof['changes']),6)
            self.assertEqual(proof['changes'][0]['target_href'],target)
            self.assertNotIn('native_navigation_changes',proof)
            self.assertEqual((self.source/'index.html').read_bytes(),home)
            oss.verify_local(output)

    def test_home_preparation_version_selects_exact_legacy_or_complete_current_navigation(self):
        records=[{'id':identity,'href':'/'} for _ in range(2)
                 for identity in ('home-01-link-1-0','home-01-link-2-0')]
        anchor=lambda label:'<a class="nav-link" href="/"><span data-label-text="'+label+'"></span></a>'
        home=('<header id="site-header">'+anchor('怎么协作')+anchor('驾驶舱')+'</header>'
              '<dialog id="menu">'+anchor('怎么协作')+anchor('驾驶舱')+'</dialog>'
              '<footer class="site-footer">'+anchor('怎么协作')+anchor('驾驶舱')+anchor('这个网页是怎么做的')+'</footer>'
              '<script id="page-data">'+json.dumps({'page':'home','url':'/','records':records},ensure_ascii=False)+'</script>'
              '<script src="/assets/main.js"></script>').encode()
        (self.source/'index.html').write_bytes(home)
        for route in ('how','cockpit','how-this-site','projects/agents'):
            path=self.source/route/'index.html';path.parent.mkdir(parents=True);path.write_bytes(('<title>'+route+'</title>').encode())
        manifest=oss.read(self.source/oss.MANIFEST)
        manifest['files']={k:v for k,v in oss.inventory(self.source).items()if k!=oss.MANIFEST};oss.write(self.source/oss.MANIFEST,manifest)
        previous=None
        for version in range(1, oss.REWRITER_VERSION + 1):
            with self.subTest(version=version):
                prepared,proof=oss.current_home_links(self.source,version)
                if version<4:
                    self.assertEqual(prepared.count(b'href="/"'),5)
                    self.assertNotIn('native_navigation_changes',proof)
                    if previous:self.assertEqual((prepared,proof),previous)
                    previous=(prepared,proof)
                else:
                    self.assertEqual(prepared.count(b'href="/"'),0)
                    self.assertEqual(len(proof['native_navigation_changes']),5)
                    self.assertIn(b'href="/how-this-site/"',prepared)
                output=self.root/('version-'+str(version))
                plan=oss.prepare(self.source,'https://fixture-bucket.oss-cn-beijing.aliyuncs.com','releases/fixture-001',output,rewriter_version=version)
                self.assertEqual(plan['home_entry_overlay'],proof)
                self.assertEqual(oss.verify_local(output)['rewriter_version'],version)
        self.assertEqual((self.source/'index.html').read_bytes(),home)


    def test_finalize_binds_build_source_before_scan_and_updates_noop_build_identity(self):
        self.addCleanup(oss.FinalizeCache(self.source, False, {}).path.unlink, missing_ok=True)
        oss.finalize_dist(self.source)
        self.assertEqual(oss.read(self.source/'release-identity.json')['source_commit'], 'Unknown')
        for source_commit in ('a'*40, 'b'*40, 'Unknown'):
            with self.subTest(source_commit=source_commit):
                final = oss.finalize_dist(self.source, source_commit=source_commit)
                self.assertEqual(final['source_commit'], source_commit)
                self.assertEqual(oss.read(self.source/'release-identity.json'), {
                    'release_id': final['release_id'], 'manifest_sha256': oss.digest(self.source/oss.MANIFEST),
                    'source_commit': source_commit})
                before = {p.relative_to(self.source): p.read_bytes() for p in self.source.rglob('*') if p.is_file()}
                oss.finalize_dist(self.source, source_commit=source_commit)
                self.assertEqual(before, {p.relative_to(self.source): p.read_bytes() for p in self.source.rglob('*') if p.is_file()})
        before = (self.source/oss.MANIFEST).read_bytes()
        with self.assertRaisesRegex(ValueError, 'source-commit'):
            oss.finalize_dist(self.source, source_commit='not-a-source-sha')
        self.assertEqual((self.source/oss.MANIFEST).read_bytes(), before)

    def test_finalize_cli_accepts_the_build_source_commit(self):
        self.addCleanup(oss.FinalizeCache(self.source, False, {}).path.unlink, missing_ok=True)
        subprocess.run([sys.executable, '-B', '-X', 'utf8', str(ROOT/'scripts/prepare-oss-release.py'),
                        'finalize-dist', '--dist', str(self.source), '--source-commit', 'c'*40],
                       check=True, capture_output=True, timeout=30,
                       creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        self.assertEqual(oss.read(self.source/'release-identity.json')['source_commit'], 'c'*40)

    def test_finalize_incremental_matches_full_and_rejects_changed_final_bytes(self):
        self.addCleanup(oss.FinalizeCache(self.source, False, {}).path.unlink, missing_ok=True)
        raw = {p.relative_to(self.source): p.read_bytes() for p in self.source.rglob('*') if p.is_file()}
        oss.finalize_dist(self.source); first = [(self.source/name).read_bytes() for name in (oss.MANIFEST, 'release-identity.json')]
        for rel, payload in raw.items(): (self.source/rel).write_bytes(payload)
        full = {}; oss.finalize_dist(self.source, full=True, timings=full)
        expected = [(self.source/name).read_bytes() for name in (oss.MANIFEST, 'release-identity.json')]
        self.assertEqual(first, expected)
        expected_files = oss.inventory(self.source)
        for rel, payload in raw.items(): (self.source/rel).write_bytes(payload)
        incremental = {}; oss.finalize_dist(self.source, timings=incremental)
        self.assertEqual(expected, [(self.source/name).read_bytes() for name in (oss.MANIFEST, 'release-identity.json')])
        self.assertEqual(expected_files, oss.inventory(self.source))
        self.assertGreater(incremental['replayed_rewrites'], 0)
        for stage in ('hash', 'inventory', 'copy', 'home', 'rewrite', 'verify', 'manifest', 'cache', 'total'):
            self.assertIn(stage, incremental)
        cached = {}; oss.finalize_dist(self.source, timings=cached)
        self.assertEqual(cached['hashed_files'], 0)
        p = self.source/'assets/main.js'; before = p.stat()
        p.write_bytes(p.read_bytes().replace(b'const', b'let  ', 1))
        os.utime(p, ns=(before.st_atime_ns, before.st_mtime_ns))
        with self.assertRaisesRegex(ValueError, 'Finalized dist bytes changed'):
            oss.finalize_dist(self.source)

    def test_partial_finalize_preserves_other_html_and_its_previous_asset_keys(self):
        self.addCleanup(oss.FinalizeCache(self.source, False, {}).path.unlink, missing_ok=True)
        first = oss.finalize_dist(self.source)
        preserved = (self.source/'index.html').read_bytes()
        old = first['oss']['objects']['assets/main.js']
        old_dependency = first['oss']['objects']['assets/mod.js']
        target = self.source/'projects/demo/index.html'
        target.write_bytes(('<script src="'+old['url']+'"></script>').encode())
        (self.source/'assets/mod.js').write_bytes(b'console.log("changed dependency");')
        manifest = oss.read(self.source/oss.MANIFEST)
        manifest.pop('finalized_dist')
        manifest['previous_oss'] = manifest.pop('oss')
        manifest['files'] = {k:v for k,v in oss.inventory(self.source).items() if k != oss.MANIFEST}
        oss.write(self.source/oss.MANIFEST, manifest)
        final = oss.finalize_dist(self.source, html_files=['projects/demo/index.html'])
        self.assertEqual((self.source/'index.html').read_bytes(), preserved)
        self.assertIn(old['key'], final['oss']['reference_keys'])
        self.assertIn(old_dependency['key'], final['oss']['reference_keys'])
        current = final['oss']['objects']['assets/main.js']
        self.assertNotEqual(current['url'], old['url'])
        self.assertIn(current['url'].encode(), target.read_bytes())
        self.assertNotIn(old['url'].encode(), target.read_bytes())
        self.assertIn(final['oss']['objects']['assets/mod.js']['url'].encode(),
                      (self.source/'assets/main.js').read_bytes())

    def test_finalize_resource_change_invalidates_rewrites_and_corrupt_cache_falls_back(self):
        cache = oss.FinalizeCache(self.source, False, {}).path; self.addCleanup(cache.unlink, missing_ok=True)
        raw = {p.relative_to(self.source): p.read_bytes() for p in self.source.rglob('*') if p.is_file()}
        warm = {}; oss.finalize_dist(self.source, timings=warm)
        for rel, payload in raw.items(): (self.source/rel).write_bytes(payload)
        (self.source/'assets/extra.css').write_bytes(b'body{color:blue}')
        source = oss.read(self.source/oss.MANIFEST)
        source['files'] = {k:v for k,v in oss.inventory(self.source).items() if k != oss.MANIFEST}
        oss.write(self.source/oss.MANIFEST, source)
        changed = {p.relative_to(self.source): p.read_bytes() for p in self.source.rglob('*') if p.is_file()}
        timing = {}; oss.finalize_dist(self.source, timings=timing)
        expected = [(self.source/name).read_bytes() for name in (oss.MANIFEST, 'release-identity.json')]
        self.assertGreater(timing['rewritten_files'], 0)
        self.assertLess(timing['rewritten_files'], warm['rewritten_files'])
        for rel, payload in changed.items(): (self.source/rel).write_bytes(payload)
        oss.finalize_dist(self.source, full=True)
        self.assertEqual(expected, [(self.source/name).read_bytes() for name in (oss.MANIFEST, 'release-identity.json')])
        cache.write_text('broken', encoding='utf8')
        oss.finalize_dist(self.source)


if __name__ == '__main__':
    unittest.main()
