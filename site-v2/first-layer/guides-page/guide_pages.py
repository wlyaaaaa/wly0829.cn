"""Build the public workbench exclusively from public files. Originals go to a separate archive."""
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
import shutil
from string import Template

from markdown_it import MarkdownIt

HERE = Path(__file__).resolve().parent
DEFAULT = 'shortcuts'
DEVICES = {'desktop': '台式机', 'laptop': '笔记本', 'both': '双机'}
BADGES = {'B': '正文隐藏', 'C': '已改写'}
STATUS = {'B': '正文仅本人可见', 'C': '部分内容已对外改写', 'D': '全部公开'}
MARKDOWN = MarkdownIt('commonmark', {'html': False}).enable('table')


def read_guides(folder, *, private=False):
    result = {}
    if not folder.is_dir():
        raise ValueError('手册源目录不存在')
    for path in sorted(folder.glob('*.json')):
        guide = json.loads(path.read_text(encoding='utf-8-sig'))
        slug, level = guide['slug'], guide['visibility']
        if not re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*', slug) or slug in result:
            raise ValueError('手册标识不合规或重复')
        if level not in (('A', 'B', 'C') if private else ('B', 'C', 'D')):
            raise ValueError('手册不属于当前目录的可见范围')
        if not private and level == 'B' and ('sections' in guide or not guide.get('summary')):
            raise ValueError('公开简介必须有用途说明且不能有正文')
        result[slug] = guide
    if not private:
        if result[DEFAULT]['visibility'] != 'D':
            raise ValueError('默认手册须全部公开')
        result = {DEFAULT: result[DEFAULT], **result}
    return result


def href(guide):
    slug = guide['slug']
    if guide['visibility'] == 'A':
        return f'/guides/#guide={slug}'
    return '/guides/' if slug == DEFAULT else f'/guides/{slug}/'


def shortcut(row):
    def keycap(combo):
        label = '+'.join(combo)
        return '<kbd>' + escape('Space（空格）' if label == 'Space' else label) + '</kbd>'
    keys = ''.join(map(keycap, row['keys']))
    device = row['device']
    label = DEVICES[device]
    return (f'<li class="shortcut" data-device="{device}"><span class="keys">{keys}</span>'
            f'<span>{escape(row["text"])}</span><small>{label}</small></li>')


def render_sections(guide):
    toc, body, count = [], [], 0
    for index, section in enumerate(guide['sections'], 1):
        number, title = f'{index:02}', escape(section['title'])
        mark = f'<span class="number">{number}</span>'
        current = ' aria-current="location"' if index == 1 else ''
        toc.append(f'<a href="#part-{number}"{current}>{mark}<span>{title}</span></a>')
        body.append(f'<section id="part-{number}"><h2>{mark}{title}</h2>')
        if section.get('rewritten'):
            body.append('<span class="rewrite">对外换了说法</span>')
        if prose := section.get('markdown'):
            body.append('<div class="prose">' + MARKDOWN.render(prose) + '</div>')
            count += 1
        if rows := section.get('shortcuts'):
            body.append('<ul>' + ''.join(map(shortcut, rows)) + '</ul>')
            count += len(rows)
        body.append('</section>')
    return ''.join(toc), ''.join(body), guide.get('item_count', count)


def owner_payload(public, private):
    # B/C 只从配套目录取原文，绝不把公开摘要或改写稿标成本人原文。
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
            originals[slug] = {**public[slug], **source, 'sections': source['sections']}
    catalog, pages = [], {}
    for slug in dict.fromkeys([*public, *private]):
        if slug not in originals:
            continue
        guide = originals[slug]
        toc, body, count = render_sections(guide)
        meta = {key: guide[key] for key in ('slug', 'title', 'visibility', 'updated_at')}
        meta.update(summary=guide.get('summary', ''), devices=guide.get('devices', []), item_count=count)
        note = guide.get('public_diff_note', '')
        if guide['visibility'] == 'C' and not note and not any(s.get('rewritten') for s in guide['sections']):
            raise ValueError('请指出公开稿改写了哪一处')
        pages[slug] = dict(meta, toc_html=toc, body_html=body, public_diff_note=note)
        catalog.append(dict(meta, href=href(guide)))
    payload = dict(schema='wly.owner-guides.v1', updated_at=max(row['updated_at'] for row in catalog),
                   catalog=catalog, pages=pages)
    def encode():
        return json.dumps(payload, ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode('utf-8')
    payload['version'] = 'G-' + sha256(encode()).hexdigest()[:12]
    return payload['version'], encode()


def write_owner(public, private_dir, output, atomic_write_bytes):
    private = read_guides(private_dir, private=True) if private_dir else {}
    version, data = owner_payload(public, private)
    output.mkdir(parents=True, exist_ok=True)
    target = output / f'{version}.json'
    for path in (target, output / 'current.json'):
        if not path.is_file() or path.read_bytes() != data:
            atomic_write_bytes(path, data)
    return dict(version=version, sha256=sha256(data).hexdigest(), path=str(target))


def catalog_link(guide, selected):
    level = guide['visibility']
    badge = f'<small class="badge {level}">{BADGES[level]}</small>' if level in BADGES else ''
    current = ' aria-current="page"' if selected else ''
    return (f'<a href="{href(guide)}" data-slug="{guide["slug"]}"{current}>'
            f'<span>{escape(guide["title"])}</span>{badge}</a>')


def veil(guide):
    # 静态版沿用 LiveUI.visitorBlock 的结构，只用空线条做底纹。
    count = int(guide.get('item_count') or 0)
    what = escape(guide.get('subject', guide['title']))
    heading = f'这里是 {count} 条关于{what}的操作清单' if count else f'这里是《{what}》的正文'
    return (f'<div class="live-veil" role="note"><span class="live-veil__ghost" aria-hidden="true">'
            + '<i></i>' * 10 + '</span><div class="live-veil__tag">'
            '<span class="badge B">正文仅本人可见</span>'
            f'<b>{heading}</b><span>本人版能看到全部内容，所以这里不予展示。</span></div></div>')


def write_public(public, site, header, with_motion):
    folder = site / 'guides'
    folder.mkdir()
    for name in ('guides.css', 'guides.js'):
        shutil.copyfile(HERE / name, folder / name)
    template = Template((HERE / 'template.html').read_text(encoding='utf-8'))
    for slug, guide in public.items():
        level, status = guide['visibility'], STATUS[guide['visibility']]
        if level == 'B':
            toc, body = '<p>本篇正文仅本人可见</p>', veil(guide)
        else:
            toc, body, _ = render_sections(guide)
        links = ''.join(catalog_link(g, key == slug) for key, g in public.items())
        devices = ' · '.join(DEVICES[key] for key in guide.get('devices', []))
        mark = '' if level == 'D' else f'<span>公开版</span><span>{status}</span>'
        text = template.substitute(
            header=header, slug=slug, title=escape(guide['title']), level=level, status=status,
            date=escape(guide['updated_at']), devices=devices, devices_hidden='' if devices else 'hidden',
            summary=escape(guide['summary']) if level == 'B' else '', mark=mark,
            filter_hidden='' if 'data-device=' in body else 'hidden', links=links, toc=toc, body=body)
        dest = site / href(guide).lstrip('/') / 'index.html'
        dest.parent.mkdir(exist_ok=True)
        dest.write_text(with_motion(text), encoding='utf-8')
