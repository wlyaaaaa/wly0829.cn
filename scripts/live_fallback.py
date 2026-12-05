"""Validate the site's bundled visitor snapshot against the PCConfig exporter."""
import json
import os
import re
import sys
from datetime import datetime
from pathlib import Path

FALLBACK_POLICY = 'policy-11'
FALLBACK_PATH = 'live/_fallback.json'
PACK_PREFIX = 'live/_fallback/'
PACK_NAME = re.compile(r'([a-z0-9-]+)\.json')


def pack_files(paths):
    packs = {}
    for rel in paths:
        if rel.startswith(PACK_PREFIX):
            name = PACK_NAME.fullmatch(rel.removeprefix(PACK_PREFIX))
            if not name:
                raise ValueError('实况备用分包路径无效：' + rel)
            packs[name[1]] = rel
    return packs


def index_packs(data):
    if not isinstance(data, dict) or 'layout' not in data:
        return {}
    packs, routes = data.get('packs'), data.get('routes')
    if (data['layout'] != 'page-packs' or type(data.get('v')) is not int or data['v'] != 1
            or type(data.get('seq')) is not int or data.get('metadata_only') is not False
            or 'resources' in data or 'retained' in data or not isinstance(packs, dict) or not packs
            or not isinstance(routes, dict) or any(not isinstance(pack, str) for pack in routes.values())
            or set(routes.values()) != packs.keys()
            or any(not PACK_NAME.fullmatch(pack + '.json') or rel != f'_fallback/{pack}.json'
                   for pack, rel in packs.items())):
        raise ValueError('实况备用分包索引无效')
    return {pack: 'live/' + rel for pack, rel in packs.items()}


def load_exporter():
    root = os.environ.get('WLY_LIVE_PCCONFIG_ROOT')
    if not root:
        raise ValueError('请将 WLY_LIVE_PCCONFIG_ROOT 设为本次发布的 PCConfig 工作树根目录')
    directory = Path(root).resolve() / 'tools' / 'remote-computer-mcp'
    target = directory / 'export_public_fallback.py'
    if not target.is_file():
        raise ValueError('指定的 PCConfig 工作树缺少实况导出器')
    sys.path.insert(0, str(directory))
    try:
        import export_public_fallback
        if Path(export_public_fallback.__file__).resolve() != target.resolve():
            raise ValueError('本进程已经载入其它工作树的实况导出器')
        return export_public_fallback
    except ImportError as error:
        raise ValueError(f'读不到实况导出器：{error}') from error
    finally:
        sys.path.pop(0)


def valid_body(packet):
    if type(packet.get('v')) is not int or packet['v'] != 1 or not isinstance(packet.get('data'), dict):
        return False
    try:
        datetime.fromisoformat(packet.get('at'))
    except (TypeError, ValueError):
        return False
    return True


def read_checked_fallback(path, *, assembling=False, oss_objects=None):
    try:
        data = json.loads(path.read_text('utf-8'))
    except (OSError, ValueError) as error:
        raise ValueError('实况垫底文件 live/_fallback.json 缺失或读不出。发布用的构建要先设 '
                         'WLY_LIVE_FALLBACK_CMD 再 npm run build') from error
    packs = index_packs(data)
    disk_packs = pack_files('live/' + file.relative_to(path.parent).as_posix()
                            for file in (path.parent/'_fallback').rglob('*') if file.is_file())
    if packs != disk_packs:
        raise ValueError('实况备用分包索引和同目录的正文不一致')
    if oss_objects is not None and (FALLBACK_PATH not in oss_objects or packs != pack_files(oss_objects)):
        raise ValueError('实况备用分包索引和发布清单中的 OSS 对象不一致')
    exporter = load_exporter() if packs else None
    if packs:
        join = getattr(exporter, 'read_website_fallback', None)
        if join is None:
            raise ValueError('请用支持随站分包的同批 PCConfig 导出器')
        try:
            data = join(path)
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
            raise ValueError('实况备用分包正文读不出，或与索引不匹配') from error
    resources = data.get('resources') if isinstance(data, dict) else None
    if not isinstance(resources, dict):
        raise ValueError('实况垫底文件 live/_fallback.json 的 resources 不是对象')
    publication = data.get('publication')
    if not isinstance(publication, dict) or publication.get('policy') != FALLBACK_POLICY:
        raise ValueError(f'实况垫底文件需要 {FALLBACK_POLICY}，请用本次发布的后台重新导出')
    failures = {'缺少入口': [] if 'home' in resources else ['home'], '身份非公开': [], '正文无效': []}
    for name, packet in sorted(resources.items()):
        if not isinstance(packet, dict):
            failures['正文无效'].append(name)
            continue
        viewer = packet.get('viewer')
        if not isinstance(viewer, dict) or viewer.get('kind') != 'public':
            failures['身份非公开'].append(name)
        if not valid_body(packet):
            failures['正文无效'].append(name)
    errors = [f'{reason} {", ".join(names)}' for reason, names in failures.items() if names]
    if errors:
        raise ValueError('实况垫底文件 live/_fallback.json：' + '；'.join(errors))
    exporter = exporter or load_exporter()
    check = getattr(exporter, 'check_fallback_publication', None)
    if check is None:
        raise ValueError('实况导出器尚未更新到本次访客规则')
    changed = False
    if assembling:
        for name, packet in resources.items():
            resource = name.partition('?')[0]
            roster = packet['data'].get('projects') if resource == 'home' else packet['data'] if resource == 'projects' else None
            rows = roster.get('items') if isinstance(roster, dict) else None
            for row in rows or []:
                headline = row.get('headline') if isinstance(row, dict) else None
                if isinstance(headline, dict) and row.get('id') == 'work-delivery-copilot' and headline.get('id') == 'usage':
                    row['headline'] = None
                    changed = True
    # metadata_only 显式为 false 是带访客版正文的新包，交导出器按正文逐块复核；其余一律按只有时刻的旧包核（后台 11-25 06:56）
    check(data, require_metadata=data.get('metadata_only') is not False)
    if assembling and packs:
        exporter.write_website_packs(path, data)
    elif changed:
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    return data
