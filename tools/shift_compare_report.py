"""Turn visual measurements into a local list for an independent reviewer."""
import json
from collections import Counter
from math import ceil, floor
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

PIXEL_TOLERANCE = 12
LAYOUT_TOLERANCE = 1
TILE = 48
LUT = [0 if i <= PIXEL_TOLERANCE else 255 for i in range(256)]


def box(row):
    if not row or not row.get('box'):
        return None
    x, y, width, height = row['box']
    return floor(x), floor(y), ceil(x + width), ceil(y + height)


def union(boxes):
    boxes = [b for b in boxes if b]
    return (min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes)) if boxes else None


def delta(old, new):
    return [round(b - a, 2) for a, b in zip(old['box'], new['box'])]


def geometry(old, new):
    for key in old.keys() | new.keys():
        a, b = old.get(key), new.get(key)
        if not a or not b:
            element = a or b
            if element.get('text') or key.endswith(('/img[1]', '/canvas[1]')):
                yield element['label'], '元素移除' if a else '元素新增', box(a), box(b)
            continue
        changes = []
        x, y, w, h = delta(a, b)
        if a.get('lines') and b.get('lines') and a['lines'] != b['lines']:
            changes.append(f"文字 {a['lines']} 行 → {b['lines']} 行")
        if a.get('text') and b.get('text') and a['text'] != b['text']:
            changes.append(f"文字「{a['text'][:56]}」→「{b['text'][:56]}」")
        if max(abs(w), abs(h)) >= LAYOUT_TOLERANCE:
            changes.append(f"尺寸 {a['box'][2]:g}×{a['box'][3]:g} → {b['box'][2]:g}×{b['box'][3]:g}")
        if max(abs(x), abs(y)) >= LAYOUT_TOLERANCE:
            parent = key.rpartition('/')[0]
            while parent and (parent not in old or parent not in new):
                parent = parent.rpartition('/')[0]
            # Keep the cause on its container when descendants move with it.
            inherited = parent and max(abs(p - c) for p, c in zip(delta(old[parent], new[parent])[:2], (x, y))) < LAYOUT_TOLERANCE
            if not inherited or changes:
                changes.append(f"位置 ({a['box'][0]:g}, {a['box'][1]:g}) → ({b['box'][0]:g}, {b['box'][1]:g})")
        if changes:
            yield b['label'], ' · '.join(changes), box(a), box(b)


def motion(old, new):
    for key in old.keys() | new.keys():
        a, b = old.get(key), new.get(key)
        if not a or not b:
            change = '动画移除' if a else '动画新增'
        elif a['moving'] != b['moving']:
            change = '动画开始运动' if b['moving'] else '动画停止运动'
        elif (a['name'], a.get('timing')) != (b['name'], b.get('timing')):
            change = f"动画改动（原为 {a['name']}）"
        else:
            continue
        element = b or a
        yield element['label'], f"{change} · {element['name']}", box(a), box(b)


def peak(difference):
    r, g, b = difference.split()
    return ImageChops.lighter(ImageChops.lighter(r, g), b)


def outside_neighborhood(image, other):
    lo = other.filter(ImageFilter.MinFilter(3))
    hi = other.filter(ImageFilter.MaxFilter(3))
    return ImageChops.lighter(ImageChops.subtract(lo, image), ImageChops.subtract(image, hi))


def pixels(a, b, header):
    if not a or not b:
        return
    width, height = max(a.width, b.width), max(a.height, b.height)
    cells = {}
    for top in range(0, height, TILE):
        bottom = min(top + TILE, height)
        start = max(0, top - 1)
        area = (0, start, width, min(bottom + 1, height))
        left, right = a.crop(area).convert('RGB'), b.crop(area).convert('RGB')
        raw = peak(ImageChops.difference(left, right)).point(LUT)
        if not raw.getbbox():
            continue
        # A one-pixel antialiasing shift can match its immediate neighborhood.
        mask = peak(ImageChops.lighter(outside_neighborhood(left, right),
                                          outside_neighborhood(right, left))).point(LUT)
        if header and header[1] < area[3] and header[3] > start:
            x, y, end_x, end_y = header
            band = (max(x, 0), max(y - start, 0), min(end_x, width), min(end_y - start, mask.height))
            if band[0] < band[2] and band[1] < band[3]:
                # The shared bar is rendered at fractional zoom in narrow views.
                # Keep its silhouette/color changes and use DOM for exact type and positions.
                l, r = (im.crop(band).filter(ImageFilter.GaussianBlur(2)) for im in (left, right))
                coarse = peak(ImageChops.difference(l, r)).point([0 if i <= 18 else 255 for i in range(256)])
                mask.paste(coarse, band)
        mask = mask.crop((0, top - start, width, bottom - start))
        for x in range(0, width, TILE):
            if bounds := mask.crop((x, 0, min(width, x + TILE), mask.height)).getbbox():
                x1, y1, x2, y2 = bounds
                cells[x // TILE, top // TILE] = (x + x1, top + y1, x + x2, top + y2)
    while cells:
        point = next(iter(cells))
        group = [cells.pop(point)]
        opened = [point]
        while opened:
            x, y = opened.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                neighbor = x + dx, y + dy
                if neighbor in cells:
                    group.append(cells.pop(neighbor))
                    opened.append(neighbor)
        yield union(group)


def position(bounds):
    if not bounds:
        return ''
    x, y, right, bottom = bounds
    return f'({x}, {y}) {right-x}×{bottom-y}'


def focus(images, bounds, target):
    picture = Image.new('RGB', (824, 350), 'white')
    draw = ImageDraw.Draw(picture)
    for i, (image, bounds) in enumerate(zip(images, bounds)):
        corner = 4 + i * 412
        draw.text((corner, 4), ('OLD', 'NEW')[i], fill='#404040')
        if image is None:
            continue
        if bounds is None:
            bounds = (0, 0, min(image.width, 820), min(image.height, 650))
        x1, y1, x2, y2 = bounds
        area = (max(0, x1 - 28), max(0, y1 - 24), min(image.width, x2 + 28), min(image.height, y2 + 24))
        if area[0] >= area[2] or area[1] >= area[3]:
            continue
        crop = image.crop(area).convert('RGB')
        marker = tuple(v - area[j % 2] for j, v in enumerate(bounds))
        if marker[0] < marker[2] and marker[1] < marker[3]:
            ImageDraw.Draw(crop).rectangle(marker, outline='#00A650', width=max(2, crop.width // 400))
        crop.thumbnail((405, 328), Image.Resampling.LANCZOS)
        picture.paste(crop, (corner, 20))
    picture.save(target)


def field(value):
    return str(value).replace('|', r'\|').replace('\n', ' ').replace('<', '&lt;')


def findings(old, new, images):
    if old.get('absent') or new.get('absent'):
        if old.get('absent') != new.get('absent'):
            yield '整页', '页面新增' if old.get('absent') else '页面移除', None, None
        return
    if old['actual'] != new['actual']:
        yield '页面入口', f"{old['actual']} → {new['actual']}", None, None
    if images[0].size != images[1].size:
        yield '整页', f'图幅 {images[0].size} → {images[1].size}', None, None
    elements = old.get('elements', {}), new.get('elements', {})
    structural = [*geometry(*elements), *motion(old.get('animations', {}), new.get('animations', {}))]
    structural.sort(key=lambda item: ((item[2] or item[3] or (0, 0))[1], (item[2] or item[3] or (0, 0))[0], item[:2]))
    yield from structural
    covered = [bounds for _, _, a, b in structural if (bounds := union([a, b])) and bounds[3] - bounds[1] < 450]
    header = union([box(side.get('#topbar')) for side in elements])
    for x1, y1, x2, y2 in pixels(*images, header):
        region = x1, y1, x2, y2
        if any(a-2 <= x1 and b-2 <= y1 and x2 <= c+2 and y2 <= d+2 for a, b, c, d in covered):
            continue
        nearby = [(row['label'], b) for row in elements[1].values()
                  if (b := box(row)) and b[0] <= x1 and b[1] <= y1 and x2 <= b[2] and y2 <= b[3]]
        block = min(nearby, default=('画面区域', (0, 0, 0, 0)), key=lambda item:
                    (item[1][3] - item[1][1]) * (item[1][2] - item[1][0]))[0]
        yield block, '像素变化 ' + position(region), region, region


def compare(old_dir: Path, new_dir: Path, out: Path) -> int:
    previous, current = (json.loads((d / 'capture.json').read_text('utf8')) for d in (old_dir, new_dir))
    if any(previous[k] != current[k] for k in ('fixture', 'browser')):
        raise ValueError('前后回包、时钟或浏览器不同')
    before, after = ({r['key']: r for r in run['rows']} for run in (previous, current))
    (out / 'changes').mkdir()
    changes, incomplete, scenes = [], [], []
    totals = Counter()
    for key in dict.fromkeys([*before, *after]):
        old, new = before.get(key), after.get(key)
        row = new or old
        location = f"| {field(row['path'])} | {row['width']}×{row['height']}"
        files = [d / r['image'] if r and r.get('image') else None for d, r in ((old_dir, old), (new_dir, new))]
        links = ' · '.join(f"[{label}]({f.relative_to(out).as_posix()})" for label, f in zip(('旧版原图', '新版原图'), files) if f)
        if new and 'clipped' in new:
            prior = len(old['clipped']) if old and 'clipped' in old else '未取'
            links += f" · 裁字待核 {prior} → [{len(new['clipped'])}]({(new_dir / 'capture.json').relative_to(out).as_posix()})"
        complete = all(r and r['ok'] and (r.get('absent') or f and f.is_file()) for r, f in zip((old, new), files))
        if not complete:
            message = ' · '.join(
                f"{label} {r.get('error') or '、'.join(r.get('missing') or []) or '缺原图'}" if r else f'{label} 缺场景'
                for label, r, f in zip(('旧版', '新版'), (old, new), files)
                if not r or not r['ok'] or (not r.get('absent') and (not f or not f.is_file())))
            incomplete.append(f'{location} | {field(message)} | {links} |')
            continue
        images = tuple(Image.open(f) if f else None for f in files)
        found = False
        try:
            for block, change, a, b in findings(old, new, images):
                found = True
                path = out / 'changes' / f'{len(changes)+1:04d}.png'
                focus(images, (a, b), path)
                changes.append(f"{location} | {field(block)} | {field(change)} | ![旧版、 新版]({path.relative_to(out).as_posix()}) | |")
        finally:
            for image in images:
                if image:
                    image.close()
        totals['changed' if found else 'same'] += 1
        scenes.append(f"{location} | {'有变化' if found else '一致'} | {links} |")
    summary = f"场景 {len(before.keys() | after.keys())} · 一致 {totals['same']} · 差异场景 {totals['changed']} · 未拍全 {len(incomplete)} · 差异 {len(changes)} 处"
    lines = ['# 发版前逐页比对', '', summary, '',
             f"旧版 {previous['version']}（{previous['source']}），拍摄 {previous['seconds']} 秒。",
             f"新版 {current['version']}（{current['source']}），拍摄 {current['seconds']} 秒。", '',
             '并排图左旧右新。复核人逐处填「说好要改的／顺带修好的／无关紧要的／改坏了的」。', '',
             '| 页面 | 宽高 | 区块 | 变化 | 并排图 | 复核判断 |', '| --- | --- | --- | --- | --- | --- |',
             *changes, '', '## 未拍全', '', '| 页面 | 宽高 | 原因 | 原图 |', '| --- | --- | --- | --- |',
             *incomplete, '', '## 场景和原图', '', '| 页面 | 宽高 | 状态 | 原图 |', '| --- | --- | --- | --- |',
             *scenes, '']
    (out / 'compare.md').write_text('\n'.join(lines), encoding='utf8')
    print(summary, flush=True)
    print(f'清单 {out / "compare.md"}', flush=True)
    return 2 if incomplete else int(previous['version'] == current['version'] and bool(changes))
