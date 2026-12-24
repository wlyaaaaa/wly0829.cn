"""Cached WOFF2 subsets and mutually exclusive Unicode shards for site assembly."""
import hashlib
import subprocess
import sys
from io import BytesIO
from functools import lru_cache
from importlib.metadata import version
from pathlib import Path

from fontTools import subset, __version__ as FONTTOOLS_VERSION
from fontTools.ttLib import TTFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from 压图 import atomic_cache_write


@lru_cache(maxsize=1)
def _terminal_install_locations():
    # WindowsApps may allow reads from a known package path while hiding its directory listing.
    if sys.platform != 'win32':
        return ()
    command = ("$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.UTF8Encoding]::new(); "
               '(Get-AppxPackage -Name Microsoft.WindowsTerminal).InstallLocation')
    try:
        locations = subprocess.check_output(
            ['pwsh', '-NoProfile', '-NonInteractive', '-Command', command],
            encoding='utf-8', stderr=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW, timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return ()
    return tuple(Path(line.strip()) for line in locations.splitlines() if line.strip())


def fixed_source(record, directory):
    """Use the pinned local copy, or recover only identical bytes from this computer."""
    target = Path(directory) / record['file']
    expected, registered = record['sha256'], Path(record['source'])
    def matches(path):
        return path.is_file() and hashlib.sha256(path.read_bytes()).hexdigest() == expected
    if target.exists():
        if not matches(target):
            raise ValueError(f'原字体已变化：{target}；登记 SHA-256 {expected}；原路径 {registered}，未覆盖本机副本')
        return target
    candidates = [registered]
    terminal = registered.parent.name.startswith('Microsoft.WindowsTerminal_')
    if terminal:
        candidates.extend(sorted(registered.parent.parent.glob('Microsoft.WindowsTerminal_*/' + registered.name)))
    source = next((path for path in candidates if matches(path)), None)
    if source is None and terminal:
        installed = (location / registered.name for location in _terminal_install_locations())
        source = next((path for path in installed if matches(path)), None)
    if source is None:
        raise ValueError(f'找不到登记原字体 {record["file"]}；SHA-256 {expected}；查找 {registered}'
                         + ('、同级版本目录及已登记的 Windows Terminal 安装位置' if terminal else ''))
    target.parent.mkdir(parents=True, exist_ok=True)
    atomic_cache_write(target, source.read_bytes())
    print(f'原字体取回：{target.name} ← {source}', flush=True)
    return target


@lru_cache(maxsize=None)
def _source(source, cache, font_number):
    raw = source.read_bytes()
    key = hashlib.sha256(raw + f'{font_number}|{FONTTOOLS_VERSION}'.encode()).hexdigest()
    decoded = cache / 'sources' / (key + '.ttf')
    if not decoded.is_file():
        decoded.parent.mkdir(parents=True, exist_ok=True)
        with TTFont(source, fontNumber=font_number, recalcBBoxes=False,
                    recalcTimestamp=False) as font:
            font.flavor = None
            font.flavorData = None
            buffer = BytesIO()
            font.save(buffer)
        atomic_cache_write(decoded, buffer.getbuffer())
    with TTFont(decoded, recalcBBoxes=False, recalcTimestamp=False) as font:
        cmap = frozenset(font.getBestCmap())
    return key, decoded, cmap


def decoded_source(source, cache, font_number=-1):
    return _source(Path(source).resolve(), Path(cache).resolve().parent, font_number)[1]


def source_cmap(source, cache, font_number=-1):
    """The source's supported codepoints, before intersecting page characters."""
    return _source(Path(source).resolve(), Path(cache).resolve(), font_number)[2]


def partition(cmap, core):
    """Stable 128-codepoint buckets: changing core does not renumber other shards."""
    core = set(cmap) & set(core)
    parts = {'core': core}
    for codepoint in sorted(set(cmap) - core):
        parts.setdefault(f'u{codepoint // 128:04x}', set()).add(codepoint)
    return parts


def unicode_range(cmap):
    ranges = []
    for codepoint in sorted(cmap):
        if ranges and codepoint == ranges[-1][1] + 1:
            ranges[-1][1] = codepoint
        else:
            ranges.append([codepoint, codepoint])
    return ','.join(f'U+{start:X}' + (f'-{end:X}' if start != end else '')
                    for start, end in ranges)


@lru_cache(maxsize=1)
def _tool_key():
    return (FONTTOOLS_VERSION + '|' + version('brotli')).encode() + Path(__file__).read_bytes()


def build_font(source, chars, cache, font_number=-1):
    """Return (cached WOFF2, cmap). Caller can report source-external characters."""
    cache = Path(cache).resolve()
    source_key, decoded, available = _source(Path(source).resolve(), cache, font_number)
    requested = available if chars is None else {ord(c) if isinstance(c, str) else c for c in chars}
    expected = set(requested) & available
    glyphs = ','.join(f'{n:x}' for n in sorted(expected)).encode()
    key = hashlib.sha256(source_key.encode() + glyphs + _tool_key()).hexdigest()
    target = cache / (key + '.woff2')
    if not target.is_file():
        with TTFont(decoded, recalcBBoxes=False, recalcTimestamp=False) as font:
            font.flavor = 'woff2'
            options = subset.Options(layout_features=['*'], retain_gids=False, glyph_names=True,
                                     legacy_kern=True, notdef_outline=True, recommended_glyphs=True)
            tool = subset.Subsetter(options=options)
            tool.populate(unicodes=expected)
            tool.subset(font)
            # Bidi closure retains mirrored glyphs; they must not overlap another shard's cmap.
            for table in font['cmap'].tables:
                if table.isUnicode() and table.format != 14:
                    table.cmap = {u: g for u, g in table.cmap.items() if u in expected}
            buffer = BytesIO()
            font.save(buffer)
        data = buffer.getvalue()
        with TTFont(BytesIO(data)) as font:
            actual = set(font.getBestCmap())
        if actual != expected:
            raise ValueError(f'{Path(source).name} 字体子集 cmap 不符：'
                             f'缺 {sorted(expected - actual)}，多 {sorted(actual - expected)}')
        atomic_cache_write(target, data)
    return target, expected


def main():
    source, target, characters = map(Path, sys.argv[1:])
    cached, _ = build_font(source, characters.read_text(encoding='utf-8'), target.parent)
    if cached.resolve() != target.resolve():
        atomic_cache_write(target, cached.read_bytes())


if __name__ == '__main__':
    main()
