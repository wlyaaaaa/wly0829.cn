"""Prune unused assembly assets and optimize the remaining images by format."""
import argparse
import hashlib
import html
import os
import re
import struct
import time
import zlib
from contextlib import suppress
from concurrent.futures import ThreadPoolExecutor
from functools import cache as memoize
from io import BytesIO
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import unquote

from PIL import Image, __version__ as PILLOW_VERSION, features

IMAGE_REF = re.compile(r"""(?<=["'`(])[^"'`\r\n<>(){}]+?\.(?:png|webp|jpe?g|gif|svg|avif|ico|json)\b""", re.I)
IMAGE_EXT = {'.png', '.webp', '.jpg', '.jpeg', '.gif', '.svg', '.avif', '.ico'}


def is_lossless_webp(path):
    with path.open('rb') as source:
        riff = source.read(12)
        if riff[:4] != b'RIFF' or riff[8:] != b'WEBP':
            return False
        # Extended WebP can put ICC or alpha chunks before the actual image.
        while len(chunk := source.read(8)) == 8:
            tag = chunk[:4]
            if tag == b'VP8L':
                return True
            if tag in (b'VP8 ', b'ANIM', b'ANMF'):
                return False
            length = int.from_bytes(chunk[4:], 'little')
            source.seek(length + length % 2, 1)
    return False


def atomic_cache_write(path, data):
    stream = NamedTemporaryFile(dir=path.parent, prefix='.tmp-', delete=False)
    temporary = Path(stream.name)
    try:
        with stream:
            stream.write(data)
        try:
            os.replace(temporary, path)
        except PermissionError:
            # Windows 并发替换时连读回也可能短暂被拒。只重试核对，不覆盖不同的内容。
            for delay in (0.01, 0.02, 0.04, 0.08, 0.16):
                time.sleep(delay)
                try:
                    existing = path.read_bytes()
                except (PermissionError, FileNotFoundError):
                    continue
                if existing == data:
                    return
                break
            raise
    finally:
        temporary.unlink(missing_ok=True)


def replace_smaller(path, data):
    saved = path.stat().st_size - len(data)
    if saved <= 0:
        return 0
    atomic_cache_write(path, data)
    return saved


def compress_webp(path):
    output = BytesIO()
    with Image.open(path) as image:
        metadata = {key: image.info[key] for key in ('icc_profile', 'exif', 'xmp') if image.info.get(key)}
        image.save(output, 'WEBP', quality=90, method=6, alpha_quality=100, exact=True, **metadata)
    return replace_smaller(path, output.getbuffer())


def compress_png(path):
    # Recompress only the PNG image stream, preserving its exact pixels and other chunks.
    source = path.read_bytes()
    cursor = 8  # PNG signature
    chunks = []
    while cursor < len(source):
        size, tag = struct.unpack_from('>I4s', source, cursor)
        end = cursor + 12 + size
        if tag == b'IDAT':
            if not chunks:
                first = cursor
            last = end
            chunks.append(source[cursor + 8:end - 4])
        elif chunks:
            break
        cursor = end
    if not chunks:
        raise ValueError(f'PNG 缺少图像数据：{path}')
    compressed = zlib.compress(zlib.decompress(b''.join(chunks)), level=9)
    chunk = b'IDAT' + compressed
    data = source[:first] + struct.pack('>I', len(compressed)) + chunk + struct.pack('>I', zlib.crc32(chunk)) + source[last:]
    return replace_smaller(path, data)


def compress_images(paths, *, site=None, cache=None):
    encoders = {'.webp': compress_webp, '.png': compress_png}
    # JPEG、已有损或动图 WebP、SVG、GIF、AVIF 和 ICO 按现有编码原样发布。
    unique = {path.resolve() for path in paths if path.suffix.lower() in encoders}
    ordered = sorted(unique)
    if cache is not None:
        cache.mkdir(parents=True, exist_ok=True)
        versions = (PILLOW_VERSION, features.version('webp'), zlib.ZLIB_RUNTIME_VERSION)
        recipe = hashlib.sha256(Path(__file__).read_bytes() + repr(versions).encode('ascii'))

    def compress(path):
        suffix = path.suffix.lower()
        if suffix == '.webp' and not is_lossless_webp(path):
            return None, None, False
        if cache is None:
            return encoders[suffix](path), None, False
        # One writer per assembly path, even when two paths start with identical bytes.
        digest = recipe.copy()
        digest.update(path.relative_to(site).as_posix().encode('utf-8') + b'\0')
        with path.open('rb') as source:
            key = hashlib.file_digest(source, lambda: digest).hexdigest()
        entry = cache / (key + suffix)
        try:
            os.utime(entry)
            # 空记录表示这次编码没有缩小；只保存确实变小的副本。
            data = entry.read_bytes()
            return (replace_smaller(path, data) if data else 0), entry, True
        except FileNotFoundError:
            pass
        saved = encoders[suffix](path)
        atomic_cache_write(entry, path.read_bytes() if saved else b'')
        return saved, entry, False

    current = set()
    reused = encoded = 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        savings = 0
        count = 0
        for path, (saved, entry, hit) in zip(ordered, pool.map(compress, ordered)):
            if saved is None:
                continue
            if entry is not None:
                current.add(entry)
            reused += hit
            encoded += not hit
            savings += saved
            count += saved > 0
            if site is not None and not hit:
                status = f'省 {saved} 字节' if saved else '未变小，原样保留'
                print(f'压图：{path.relative_to(site).as_posix()}，{status}', flush=True)
    if cache is not None:
        cutoff = time.time() - 14 * 86400
        for entry in cache.iterdir():
            with suppress(FileNotFoundError, PermissionError):
                if entry not in current and not entry.name.startswith('.tmp-') and entry.is_file() and entry.stat().st_mtime < cutoff:
                    entry.unlink()
        print(f'压图缓存：复用 {reused} 张，编码 {encoded} 张', flush=True)
    print(f'压图：压小 {count} 张，省 {savings} 字节', flush=True)
    return count, savings


def optimize(site, _illustrations=(), cache=None):
    resolve = memoize(Path.resolve)
    site = resolve(site)
    paths = tuple(site.rglob('*'))
    images = {resolve(p) for p in paths if p.suffix.lower() in IMAGE_EXT}
    jsons = {resolve(p) for p in site.rglob('*.json')}
    assets = images | jsons
    texts = {p: p.read_bytes().decode('utf-8') for p in paths
             if (p.suffix in ('.html', '.css', '.js') or p.name == 'project.json') and not p.name.endswith('.b64.js')}

    def target(file, token):
        ref = unquote(html.unescape(token)).replace('\\/', '/')
        if ':' in ref or '${' in ref:
            return None
        base = site if ref.startswith('/') else file.parent
        path = resolve(base / ref.lstrip('/'))
        if path in assets:
            return path
        if '/' not in ref:
            path = resolve(file.parent / 'assets/buttons' / ref)
            if path in assets:
                return path
        return None

    used = {p for f, text in texts.items() for m in IMAGE_REF.finditer(text) if (p := target(f, m[0]))}
    # 被引用的 JSON 里写全的图和 JSON 也算有人用（例如实况项目外观表 looks.json 列的 47 幅画），顺着引用一层层找。
    scanned = {resolve(f) for f in texts if f.name == 'project.json'}
    pending = [p for p in used if p in jsons and p not in scanned]
    while pending:
        found = pending.pop()
        scanned.add(found)
        for m in IMAGE_REF.finditer(found.read_bytes().decode('utf-8')):
            if (p := target(found, m[0])) and p not in used:
                used.add(p)
                if p in jsons and p not in scanned:
                    pending.append(p)
    json_removed = []
    for p in sorted(jsons - used):
        if p.name == 'project.json' or p == (site / '公用/页名到地址.json').resolve():
            continue  # project.json 是页面配置；页名到地址.json 还供组装的灰按钮检查使用。
        json_removed.append(dict(path=p.relative_to(site).as_posix(), bytes=p.stat().st_size))
        p.unlink()
    removed = []
    home_images = resolve(site / 'images')
    for p in sorted(images - used):
        if p.is_relative_to(home_images):
            continue
        removed.append(dict(path=p.relative_to(site).as_posix(), bytes=p.stat().st_size))
        p.unlink()
        images.remove(p)
    print(f'素材整理：拿掉未引用图 {len(removed)} 张、未引用 JSON {len(json_removed)} 份')
    # 根首页的透明标题图层沿用已验收的原图。
    return compress_images(images - {site / 'images/screen1-textlayer-v2.webp'}, site=site, cache=cache)


if __name__ == '__main__':
    class PathListParser(argparse.ArgumentParser):
        def convert_arg_line_to_args(self, line):
            line = line.lstrip('\ufeff')
            return [line] if line else []

    parser = PathListParser(description='把指定的无损 WebP 正文图原尺寸压小，只有变小才替换。', fromfile_prefix_chars='@')
    parser.add_argument('paths', type=Path, nargs='+', help='WebP 路径，或 @清单.txt（每行一条路径）')
    args = parser.parse_args()
    if any(path.suffix.lower() != '.webp' for path in args.paths):
        parser.error('只接受 .webp 文件路径')
    compress_images(args.paths)
