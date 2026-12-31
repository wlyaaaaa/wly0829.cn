"""Build the public workbench exclusively from public files. Originals go to a separate archive."""
from base64 import b64encode
from hashlib import sha256
from html import escape, unescape
import json
import mimetypes
import os
from pathlib import Path
import re
import shutil
from string import Template
from urllib.parse import unquote

from bs4 import BeautifulSoup
from markdown_it import MarkdownIt

HERE = Path(__file__).resolve().parent
DEFAULT = 'command-my-ai'
DEVICES = {'desktop': '台式机', 'laptop': '笔记本', 'both': '双机'}
BADGES = {'B': '正文隐藏', 'C': '已改写'}
STATUS = {'B': '正文仅本人可见', 'C': '部分内容已对外改写', 'D': '全部公开'}
MARKDOWN = MarkdownIt('commonmark', {'html': False}).enable('table')
LEVELS = {'A': '仅本人', 'B': '正文仅本人可见', 'C': '部分改写', 'D': '全部公开'}
TEMP = '<small class="badge temporary">临时</small>'
ARCH = '<small class="badge archived">已归档</small>'
PART = re.compile('[a-z0-9][a-z0-9-]{0,63}')


def local_file(root, name):
    path = (root / name).resolve()
    if not path.is_relative_to(root.resolve()) or not path.is_file():
        raise ValueError('正文、样式和资源须在本册目录内')
    return path


def load_content(guide, folder, private):
    if any(k.startswith('_') for k in guide):
        raise ValueError('手册字段不能以下划线开头')
    if not folder and ('body_file' in guide or 'style_file' in guide):
        raise ValueError('独立正文与样式请放入本册子目录')
    if folder:
        if guide.get('body_file') or (folder / 'body.html').is_file():
            guide['body_html'] = local_file(folder, guide.get('body_file', 'body.html')).read_text('utf-8-sig')
        if style := guide.get('style_file'):
            guide['_style'] = local_file(folder, style).read_text('utf-8-sig')
        assets = folder / 'assets'
        if assets.is_dir() and not private:
            if not assets.resolve().is_relative_to(folder.resolve()):
                raise ValueError('资源目录须在本册内')
            guide['_assets'] = assets
    if not private and guide['visibility'] == 'B':
        if not guide.get('summary') or any(k in guide for k in ('sections', 'body_html', '_assets', '_style')):
            raise ValueError('公开简介必须有用途说明且不能有正文或资源')
    elif not (guide.get('sections') or guide.get('body_html')):
        raise ValueError('缺少手册正文')
    if private:
        guide['_private'] = folder


def resolve_assets(guide, text):
    # 本人原稿直接携带图片字节，不把私有资源名当作站内请求发出去。
    def replace(match):
        name = match[1]
        if '_private' in guide:
            if not guide['_private']:
                raise ValueError('私有图片须放入本册子目录')
            path = local_file(guide['_private'], 'assets/' + unquote(name))
            mime = mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
            return f'data:{mime};base64,' + b64encode(path.read_bytes()).decode('ascii')
        return f'/guides/{guide["slug"]}/assets/{name}'
    def attribute(match):
        return match[1] + re.sub(r'(?:^|(?<=\s)|(?<=,))(?:\./)?assets/([^,\s?#]+)(?:\?[^,\s#]*)?', replace, match[2])
    return re.sub(r'''((?:\b(?:src|srcset|href|poster)\s*=\s*|url\(\s*)["']?)([^"')>]+)''',
                  attribute, text, flags=re.I)


def normalize_archived(guide):
    raw = guide.get('archived')
    if not isinstance(raw, dict) or 'retired' in guide:
        return None
    info = {}
    if at := (raw.get('at') or raw.get('done_at') or '').strip():
        info['at'] = at
    if reason := (raw.get('reason') or raw.get('summary') or '').strip():
        info['reason'] = reason
    if ref := (raw.get('archive_ref') or '').strip():
        info['archive_ref'] = ref
    return info


def is_archived(guide):
    return isinstance(guide.get('archived'), dict) and 'retired' not in guide


def is_temporary(guide):
    return bool(guide.get('temporary')) and not is_archived(guide)


def archived_note_text(info):
    if info is None:
        return ''
    at = (info.get('at') or info.get('done_at') or '').strip()
    reason = (info.get('reason') or info.get('summary') or '').strip()
    ref = (info.get('archive_ref') or '').strip()
    head = f'已归档（{at}）' if at else '已归档'
    if not reason and not ref:
        return f'{head}，通常不再维护。'
    parts = [f'{head}：{reason.rstrip("。；")}' if reason else head]
    if ref:
        parts.append(f'归档去向：{ref.rstrip("。；")}')
    if '不再维护' not in reason:
        parts.append('通常不再维护')
    return '；'.join(parts) + '。'


def order(guide):
    tier = 2 if is_archived(guide) else 1 if is_temporary(guide) else 0
    return tier, guide.get('order', 999), guide['slug'] != DEFAULT, guide['slug']


def read_guides(folder, *, private=False):
    result = {}
    if not folder.is_dir():
        raise ValueError('手册源目录不存在')
    for path in [*folder.glob('*.json'), *folder.glob('*/guide.json')]:
        local_file(folder, path.relative_to(folder))
        guide = json.loads(path.read_text(encoding='utf-8-sig'))
        slug, level = guide['slug'], guide['visibility']
        if not re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*', slug) or len(slug) > 64 or slug in result:
            raise ValueError('手册标识不合规或重复')
        if path.parent != folder and path.parent.name != slug:
            raise ValueError('手册子目录须与标识一致')
        if level not in (('A', 'B', 'C') if private else ('B', 'C', 'D')):
            raise ValueError('手册不属于当前目录的可见范围')
        if guide.get('layout', 'standard') not in ('standard', 'wide', 'canvas'):
            raise ValueError('未知手册布局')
        if guide.get('maintenance', 'on_change') not in ('frozen', 'on_change'):
            raise ValueError('未知手册维护方式')
        if 'watch_sources' in guide:
            sources = guide['watch_sources']
            if not isinstance(sources, list) or not all(isinstance(s, str) and s.strip() for s in sources):
                raise ValueError('watch_sources 须为非空字符串列表')
        if 'order' in guide:
            rank = guide['order']
            if isinstance(rank, bool) or not isinstance(rank, int) or rank < 1:
                raise ValueError('order 须为正整数')
        for key in ('temporary', 'requires_privacy_unlock'):
            if key in guide and not isinstance(guide[key], bool):
                raise ValueError(f'{key} 须为布尔值')
        if 'archived' in guide:
            arch = guide['archived']
            if not isinstance(arch, dict):
                raise ValueError('archived 须为对象')
            for key in ('at', 'done_at', 'reason', 'summary', 'archive_ref'):
                if key in arch and not isinstance(arch[key], str):
                    raise ValueError(f'archived.{key} 须为字符串')
        if 'retired' not in guide:
            load_content(guide, path.parent if path.parent != folder else None, private)
        result[slug] = guide
    if not private:
        if DEFAULT not in result or result[DEFAULT]['visibility'] != 'D' or 'retired' in result[DEFAULT]:
            raise ValueError('默认手册须全部公开')
    return dict(sorted(result.items(), key=lambda pair: order(pair[1])))


def href(guide):
    slug = guide['slug']
    if guide['visibility'] == 'A':
        return f'/guides/#guide={slug}'
    return '/guides/' if slug == DEFAULT else f'/guides/{slug}/'


def shortcut(row):
    def keycap(combo):
        key = '+'.join(combo)
        label = {'Space': 'Space（空格）', '双击+Ctrl': '双击 Ctrl', '后侧键': '鼠标后侧键'}.get(key, key)
        name = row.get('key_names', {}).get(key)
        attr = f' data-name="{escape(name)}"' if name else ''
        return f'<kbd{attr}>{escape(label)}</kbd>'
    keys = ''.join(map(keycap, row['keys']))
    device = row['device']
    attrs = ''.join(f' data-{k}="{escape(str(row[k]))}"' for k in ('tip', 'example', 'short', 'remote') if row.get(k))
    if row.get('initial'):
        attrs += ' data-initial'
    title = f'<strong>{escape(row["name"])}</strong>　' if row.get('name') else ''
    text = escape(row['text'])
    if esc := row.get('esc'):
        text = text.replace('Esc', f'<span class="g3-esc" tabindex="-1" data-name="{escape(esc["name"])}" '
                                   f'data-tip="{escape(esc["tip"])}">Esc</span>', 1)
    return (f'<li class="shortcut" data-device="{device}"{attrs}><span class="keys">{keys}</span>'
            f'<span>{title}<span class="g3-detail">{text}</span></span><small>{DEVICES[device]}</small></li>')


def render_sections(guide, *, public_dir=None):
    toc, body, seen, count = [], [], set(), 0
    def chapter(part, title):
        if not isinstance(part, str) or not PART.fullmatch(part) or part in seen:
            raise ValueError('章节标识不合规或重复')
        seen.add(part)
        number = f'{len(toc) + 1:02}'
        mark = f'<span class="number">{number}</span>'
        current = ' aria-current="location"' if not toc else ''
        target = f'guide={guide["slug"]}&amp;part={part}' if guide['visibility'] == 'A' else part
        toc.append(f'<a href="#{target}"{current}>{mark}<span>{escape(title)}</span></a>')
        return mark
    if css := guide.get('_style'):
        scoped = f'@scope (.guide-body[data-slug="{guide["slug"]}"]) {{\n{css}\n}}'
        if public_dir:
            (public_dir / 'body.css').write_text(resolve_assets(guide, scoped), encoding='utf-8')
            body.append(f'<link rel="stylesheet" href="{href(guide)}body.css">')
        else:
            body.append(f'<style>{scoped}</style>')
    if html := guide.get('body_html'):
        # 只补缺省锚点，不把 SVG 重新序列化，以免丢失大小写。
        lines = html.splitlines(keepends=True)
        additions = []
        for block in BeautifulSoup(html, 'html.parser').select('section, [data-copy-section]'):
            heading = block.find(re.compile('^h[1-6]$'))
            if heading and heading.find_parent(lambda p: p.name == 'section' or p.has_attr('data-copy-section')) is not block:
                heading = None
            title = (''.join(t for t in heading.strings if not t.find_parent(class_='number')).strip()
                     if heading else block.get('data-copy-section') or block.get('aria-label'))
            if title:
                part = block.get('id', f'part-{len(toc)+1:02}')
                chapter(part, title)
                if 'id' not in block.attrs:
                    additions.append((block.sourceline - 1, block.sourcepos + 1 + len(block.name), part))
        for line, pos, part in reversed(additions):
            lines[line] = lines[line][:pos] + f' id="{part}"' + lines[line][pos:]
        body.extend(lines)
        count += 1
    for section in guide.get('sections', []):
        part = section.get('id', f'part-{len(toc)+1:02}')
        mark = chapter(part, section['title'])
        copy = f' data-copy-text="{escape(section["copy_text"])}"' if section.get('copy_text') else ''
        body.append(f'<section id="{part}"{copy}><h2>{mark}{escape(section["title"])}</h2>')
        if section.get('rewritten'):
            body.append('<span class="rewrite">对外换了说法</span>')
        if custom := section.get('html'):
            body.append(custom)
            count += 1
        if prose := section.get('markdown'):
            body.append('<div class="prose">' + MARKDOWN.render(prose) + '</div>')
            count += 1
        if rows := section.get('shortcuts'):
            body.append('<ul>' + ''.join(map(shortcut, rows)) + '</ul>')
            count += len(rows)
        body.append('</section>')
    return ''.join(toc), resolve_assets(guide, ''.join(body)), guide.get('item_count', count)


def missing_restricted(public, private):
    return sorted(slug for slug, item in public.items()
                  if item['visibility'] in ('B', 'C') and 'retired' not in item
                  and (private.get(slug, {}).get('visibility') != item['visibility'] or 'retired' in private[slug]))


def public_only():
    return not os.getenv('WLY_PRIVATE_GUIDES_DIR') and os.getenv('WLY_ALLOW_PUBLIC_ONLY_GUIDES') == '1'


def check_restricted(public, private):
    missing = missing_restricted(public, private)
    if missing and not public_only():
        raise ValueError('缺少手册本人原稿：' + '、'.join(missing) + '；请核对 WLY_PRIVATE_GUIDES_DIR 或配套库')


def owner_payload(public, private):
    # B/C 只从配套目录取原文，绝不把公开摘要或改写稿标成本人原文。
    check_restricted(public, private)
    originals = {key: guide for key, guide in public.items() if guide['visibility'] == 'D'}
    for slug, source in private.items():
        level = source['visibility']
        if level == 'A':
            if slug in public:
                raise ValueError('仅本人手册与公开手册标识重复')
            originals[slug] = source
        else:
            if public.get(slug, {}).get('visibility') != level:
                raise ValueError('受限原文缺少同档的公开定义')
            if 'retired' in public[slug]:
                continue
            base = {k: v for k, v in public[slug].items() if not k.startswith('_') and k not in
                    ('sections', 'body_html', 'body_file', 'style_file')}
            originals[slug] = {**base, **source}
    catalog, pages = [], {}
    for guide in sorted(originals.values(), key=order):
        if 'retired' in guide:
            continue
        slug = guide['slug']
        toc, body, count = render_sections(guide)
        archived = normalize_archived(guide)
        meta = {key: guide[key] for key in ('slug', 'title', 'visibility', 'updated_at')}
        meta.update(summary=guide.get('summary', ''), devices=guide.get('devices', []), item_count=count)
        meta.update(layout=guide.get('layout', 'standard'), temporary=is_temporary(guide),
                    order=guide.get('order', 999),
                    requires_privacy_unlock=guide.get('requires_privacy_unlock', guide['visibility'] != 'D'))
        if archived is not None:
            meta['archived'] = archived
        note = guide.get('public_diff_note', '')
        if guide['visibility'] == 'C' and not note and not any(s.get('rewritten') for s in guide.get('sections', [])):
            raise ValueError('请指出公开稿改写了哪一处')
        pages[slug] = dict(meta, toc_html=toc, body_html=body, public_diff_note=note)
        for key in ('done_when', 'temporary_note'):
            if key in guide:
                pages[slug][key] = guide[key]
        catalog.append(dict(meta, href=href(guide)))
    payload = dict(schema='wly.owner-guides.v1', updated_at=max(row['updated_at'] for row in catalog),
                   catalog=catalog, pages=pages)
    if public_only():
        payload['installable'] = False
    retired = sorted(k for k, v in private.items() if v['visibility'] == 'A' and 'retired' in v)
    if retired:
        payload['retired_private'] = retired
    def encode():
        return json.dumps(payload, ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode('utf-8')
    payload['version'] = 'G-' + sha256(encode()).hexdigest()[:12]
    return payload['version'], encode()


def _prune_owner_versions(output, *, keep=5, protect=()):
    protected = set(protect)
    current = output / 'current.json'
    if current.is_file():
        try:
            ver = json.loads(current.read_bytes()).get('version')
            if isinstance(ver, str) and re.fullmatch(r'G-[a-f0-9]{12}', ver):
                protected.add(f'{ver}.json')
        except (OSError, ValueError, TypeError, AttributeError):
            pass
    files = [p for p in output.iterdir()
             if p.is_file() and not p.is_symlink() and re.fullmatch(r'G-[a-f0-9]{12}\.json', p.name)]
    files.sort(key=lambda p: (p.stat().st_mtime_ns, p.name), reverse=True)
    kept = {p.name for p in files if p.name in protected}
    for p in files:
        if len(kept) >= keep:
            break
        kept.add(p.name)
    for p in files:
        if p.name not in kept:
            try:
                p.unlink(missing_ok=True)
            except OSError:
                pass


def write_owner(public, private, output, atomic_write_bytes):
    version, data = owner_payload(public, private)
    missing = missing_restricted(public, private)
    output.mkdir(parents=True, exist_ok=True)
    target = output / f'{version}.json'
    installable = not missing and not public_only()
    for path in ([target, output / 'current.json'] if installable else [target]):
        if not path.is_file() or path.read_bytes() != data:
            atomic_write_bytes(path, data)
        else:
            try:
                os.utime(path)
            except OSError:
                pass
    _prune_owner_versions(output, keep=5, protect=(target.name,))
    return dict(version=version, sha256=sha256(data).hexdigest(), path=str(target),
                missing_restricted=missing, installable=installable)


def catalog_link(guide, selected):
    level = guide['visibility']
    badge = f'<small class="badge {level}">{BADGES[level]}</small>' if level in BADGES else ''
    current = ' aria-current="page"' if selected else ''
    rank = guide.get('order', 999)
    archived = is_archived(guide)
    temporary = is_temporary(guide)
    state_attr = ' data-archived="true"' if archived else ' data-temporary="true"' if temporary else ''
    state_badge = ARCH if archived else TEMP if temporary else ''
    return (f'<a href="{href(guide)}" data-slug="{guide["slug"]}" data-order="{rank}"{state_attr}{current}>'
            f'<span>{escape(guide["title"])}</span>{state_badge}{badge}</a>')


def veil(guide):
    # 静态版沿用 LiveUI.visitorBlock 的结构，只用空线条做底纹。
    count = int(guide.get('item_count') or 0)
    what = escape(guide.get('subject', guide['title']))
    heading = f'这里是 {count} 条关于{what}的操作清单' if count else f'这里是《{what}》的正文'
    return (f'<div class="live-veil" role="note"><span class="live-veil__ghost" aria-hidden="true">'
            + '<i></i>' * 10 + '</span><div class="live-veil__tag">'
            '<span class="badge B">正文仅本人可见</span>'
            f'<b>{heading}</b><span>本人版能看到全部内容，所以这里不予展示。</span></div></div>')


def write_interaction(guide, dest):
    # 只按公开目录中有正文的册名取增强脚本，原稿和本人资源仍归独立包。
    if guide['visibility'] not in ('C', 'D'):
        return ''
    source = HERE / 'interactions' / guide['slug']
    script = source.with_suffix('.js')
    if not script.is_file():
        return ''
    style = source.with_suffix('.css')
    shutil.copyfile(style, dest / 'interaction.css')
    code = script.read_text(encoding='utf-8-sig')
    (dest / 'interaction.js').write_text(
        "window.GuideInteraction = (body, api) => {\n'use strict';\n" + code + "\n};\n", encoding='utf-8')
    return (f'<link rel="stylesheet" href="{href(guide)}interaction.css">\n'
            f'<script src="{href(guide)}interaction.js"></script>')


def split_readings(body, folder):
    """将协作册点击才用的依据和复制稿随页交付。无脚本时仍能直接读表和五节正文。"""
    copies = {}
    def take_copy(m):
        copies[m[1]] = unescape(m[2])
        return f'<section id="{m[1]}">'
    body = re.sub(r'<section id="([^"]+)" data-copy-text="([^"]*)">', take_copy, body)
    proof = re.search(r'<aside hidden data-no-copy data-proof-library>.*?</aside>', body, re.S)
    if not proof:
        raise ValueError('协作手册缺少行内依据')
    payload = json.dumps(dict(copies=copies, proof=proof[0]), ensure_ascii=False, separators=(',', ':'))
    script = (f'(() => {{\nconst data = {payload};\n'
              'for (const [id, text] of Object.entries(data.copies)) document.getElementById(id).dataset.copyText = text;\n'
              'document.querySelector("#task-grid").insertAdjacentHTML("beforeend", data.proof);\n})();\n')
    (folder / 'readings.js').write_text(script, encoding='utf-8')
    return body[:proof.start()] + body[proof.end():] + '<script src="/guides/readings.js"></script>'


def write_public(public, site, header, with_motion):
    if any('_private' in guide or guide['visibility'] not in STATUS for guide in public.values()):
        raise ValueError('本人原稿不能写入公开目录')
    folder = site / 'guides'
    folder.mkdir()
    # 旧的册名地址只保留跳转；目录始终指向唯一正文。
    alias = folder / DEFAULT
    alias.mkdir()
    (alias / 'redirect.js').write_text('location.replace("/guides/" + location.search + location.hash);\n', encoding='utf-8')
    (alias / 'index.html').write_text(
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=1440">'
        '<title>手册</title><meta name="robots" content="noindex">'
        '<link rel="canonical" href="https://wly0829.cn/guides/">'
        f'<script src="/guides/{DEFAULT}/redirect.js"></script>'
        '<meta http-equiv="refresh" content="0;url=/guides/">'
        '</head><body><a href="/guides/">打开手册</a></body></html>', encoding='utf-8')
    for name in ('guides.css', 'guides.js'):
        shutil.copyfile(HERE / name, folder / name)
    template = Template((HERE / 'template.html').read_text(encoding='utf-8'))
    for slug, guide in public.items():
        level, status = guide['visibility'], STATUS[guide['visibility']]
        dest = site / href(guide).lstrip('/') / 'index.html'
        dest.parent.mkdir(exist_ok=True)
        title = escape(guide['title'])
        if 'retired' in guide:
            done = guide['retired']
            head = Template(template.template.partition('<main ')[0]).substitute(header=header, title=title)
            card = (f'<main class="guide archive" data-mo-rise><h1>{title}</h1><article>'
                    f'<h2>已完成并归档</h2><time>{escape(done["done_at"])}</time>'
                    f'<p>{escape(done["summary"])}</p><p>归档至 {escape(done["archive_ref"])}</p>'
                    '<a href="/guides/">返回手册</a></article></main>'
                    '<script src="/header/topbar.js"></script></body></html>')
            dest.write_text(with_motion(head + card), encoding='utf-8')
            continue
        if level == 'B':
            toc, body = '<p>本篇正文仅本人可见</p>', veil(guide)
        else:
            toc, body, _ = render_sections(guide, public_dir=dest.parent)
            if slug == DEFAULT:
                body = split_readings(body, dest.parent)
            if assets := guide.get('_assets'):
                for source in assets.rglob('*'):
                    if source.is_file():
                        relative = source.relative_to(assets)
                        target = folder / slug / 'assets' / relative
                        target.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copyfile(local_file(assets, relative), target)
        links = ''.join(catalog_link(g, key == slug) for key, g in public.items() if 'retired' not in g)
        devices = escape(' · '.join(DEVICES.get(key, key) for key in guide.get('devices', [])))
        mark = '' if level == 'D' else f'<span>公开版</span><span>{status}</span>'
        layout = guide.get('layout', 'standard')
        archived = normalize_archived(guide)
        temporary = is_temporary(guide)
        note = guide.get('temporary_note') or guide.get('done_when', '')
        text = template.substitute(
            header=header, slug=slug, title=title, level=level, status=status, layout=layout,
            label=LEVELS[level], temp_hidden='' if temporary else 'hidden',
            archived_hidden='' if archived is not None else 'hidden',
            note=escape(note) if temporary else '',
            archived_note=escape(archived_note_text(archived)) if archived is not None else '',
            menu=links if layout != 'standard' else '', links=links if layout == 'standard' else '',
            date=escape(guide['updated_at']), devices=devices, devices_hidden='' if devices else 'hidden',
            summary=escape(guide['summary']) if level == 'B' else '', mark=mark,
            filter_hidden='' if 'class="shortcut"' in body else 'hidden', toc=toc, body=body,
            interaction=write_interaction(guide, dest.parent))
        dest.write_text(with_motion(text), encoding='utf-8')
