"""Keep the rule sources for one site build in a disposable local snapshot."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
from shutil import copyfile
from tempfile import TemporaryDirectory

RELEASES = Path('E:/.agents/releases')
SCRATCH = Path('E:/Cache/wly-site-build')
ENV = 'WLY_RULES_SNAPSHOT'
PREFIX = '@rules-snapshot/'


def active_release():
    return json.loads((RELEASES / 'current-rules.json').read_text('utf-8-sig'))['current']['release_id']


@contextmanager
def capture(release_id=None):
    release_id = release_id or active_release()
    if not re.fullmatch(r'E[1-9]\d*', release_id):
        raise ValueError('规则版号要写成 E549 这样的版本号')
    source = RELEASES / release_id
    SCRATCH.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix='rules-snapshot-', dir=SCRATCH) as folder:
        snapshot = Path(folder) / release_id
        (snapshot / 'docs/contracts').mkdir(parents=True)
        for path in [source / 'release.json', source / 'AGENTS.md', *(source / 'docs/contracts').glob('agents.*.md')]:
            copyfile(path, snapshot / path.relative_to(source))
        if (source / 'rules-catalog.json').is_file():
            copyfile(source / 'rules-catalog.json', snapshot / 'rules-catalog.json')
        yield snapshot


@contextmanager
def for_build():
    if os.environ.get(ENV) or os.environ.get('WLY_RULES_SIGNED_PAGES'):
        yield
        return
    with capture(os.environ.get('WLY_RULES_RELEASE', '').strip()) as snapshot:
        os.environ[ENV] = str(snapshot)
        try:
            yield
        finally:
            del os.environ[ENV]


def source_key(path):
    snapshot = os.environ.get(ENV)
    if snapshot and path.is_relative_to(snapshot):
        return PREFIX + path.relative_to(Path(snapshot).parent).as_posix()
    return path.as_posix()
