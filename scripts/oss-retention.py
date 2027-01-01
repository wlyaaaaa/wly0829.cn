"""Keep current, previous and in-flight keys; collect verified generated objects."""
import argparse
import hashlib
import importlib.util
import json
import re
import ssl
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from http.client import IncompleteRead, RemoteDisconnected
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
from xml.etree import ElementTree
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import oss_origins
sys.path.insert(0, str(ROOT / 'scripts/content-refresh'))
from editorial_ledger import atomic_write_text
BUCKET = 'wly0829-img-media-shanghai'
BASE = oss_origins.configured_base()
LOCK = r'E:\.agents\tools\Invoke-ShortLock.ps1'
GENERATED_KEY = re.compile(r'releases/[0-9a-f]{64}/.+')
# live/v1/* now lives in the dedicated no-logging wly0829-live-shanghai bucket; keep both keys here so predecessor manifests stay compatible.
UNMANAGED_REFERENCE_KEYS = {'_v.gif', 'live/v1/fallback.json', 'live/v1/visitor-content/index.json'}
ROLLBACK_PRUNE_DAYS = 30
STALE_PIN_TMP_SECONDS = 3600


def command(*args, timeout=None):
    return subprocess.check_output(args, cwd=ROOT, text=True, encoding='utf-8', timeout=timeout).strip()


def read(path):
    return json.loads(Path(path).read_text('utf-8-sig'))


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    atomic_write_text(path, json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def shared():
    return Path(command('git', 'rev-parse', '--path-format=absolute', '--git-common-dir')) / 'wly-oss'


def publication_record():
    path = shared()/'published.json'
    return read(path) if path.is_file() else {}


def committed_bytes(record, ref):
    # A selected-page release can differ from dist/. Read the actual Pages commit.
    root = record.get('site_dist', {}).get('root')
    if root and ref == record.get('commit') and re.fullmatch('[0-9a-f]{40}', ref or ''):
        try:
            return subprocess.check_output(['git', '-C', root, 'cat-file', 'blob', ref+':release-manifest.json'],
                                           stderr=subprocess.DEVNULL)
        except (OSError, subprocess.CalledProcessError):
            pass
    return None


def manifest(ref):
    if payload := committed_bytes(publication_record(), ref):
        return json.loads(payload)
    return json.loads(command('gh', 'api', 'repos/wlyaaaaa/wly0829.cn/contents/release-manifest.json?ref='+ref,
                              '-H', 'Accept: application/vnd.github.raw+json'))


def public_read(name):
    request = Request('https://wly0829.cn/'+name, headers={'Cache-Control': 'no-cache'})
    for delay in (0.5, 1, 2, 2, 2, 2, 2, 2, None):
        try:
            with urlopen(request, timeout=30) as response:
                if response.status != 200:
                    raise ValueError('Current public '+name+' GET is not 200')
                return response.read()
        except HTTPError:
            raise
        except (URLError, ConnectionError, TimeoutError, ssl.SSLError, RemoteDisconnected, IncompleteRead) as error:
            reason = error.reason if isinstance(error, URLError) else error
            if delay is None or (isinstance(reason, OSError) and reason.errno == 2 and reason.filename is not None):
                raise
        except OSError as error:
            if delay is None or error.errno != 2 or error.filename is not None:
                raise
        time.sleep(delay)


def predecessor():
    deployments = json.loads(command('gh', 'api', 'repos/wlyaaaaa/wly0829.cn/deployments?environment=github-pages&per_page=10'))
    for deployment in deployments:
        statuses = json.loads(command('gh', 'api', 'repos/wlyaaaaa/wly0829.cn/deployments/' + str(deployment['id']) + '/statuses?per_page=1'))
        if statuses and statuses[0]['state'] == 'success':
            identity = json.loads(public_read('release-identity.json'))
            record = publication_record()
            saved = record.get('manifest', {})
            payload = None
            if identity.get('release_id') and identity['release_id'] == saved.get('release_id'):
                payload = committed_bytes(record, record.get('commit'))
            if not payload or hashlib.sha256(payload).hexdigest() != identity.get('manifest_sha256'):
                payload = public_read('release-manifest.json')
            current = json.loads(payload)
            if identity.get('release_id') != current.get('release_id') or identity.get('manifest_sha256') != hashlib.sha256(payload).hexdigest():
                raise ValueError('Current public deployment identity is inconsistent')
            if current.get('finalized_dist'):
                if saved.get('release_id') == current['release_id']:
                    current['oss']['verification'] = oss_contract().verify_manifest(saved)['oss']['verification']
                else:
                    current = recover_predecessor(current)
            return oss_contract().verify_manifest(current)
    local_manifest = ROOT / 'site-release' / 'release-manifest.json'
    if deployments or (shared() / 'published.json').exists() or (local_manifest.exists() and read(local_manifest).get('oss')):
        raise ValueError('No confirmed successful publication; supply its exact previous-manifest')
    return None


def recover_predecessor(current):
    """Reuse bound HEAD evidence after deployment but before final acceptance."""
    contract = oss_contract()
    contract.verify_manifest(current, require_remote=False)
    for path in sorted((shared()/'pins').glob('*.json')):
        pin = read(path)
        if (pin.get('schema') != 'wly.oss-pin.v1' or pin.get('bucket') != BUCKET
                or pin.get('release_id') != current['release_id']):
            continue
        plan_path = Path(pin['plan'])
        proof_path = plan_path.parent/'remote-verification.json'
        if not proof_path.is_file():
            continue
        snapshot = pin.get('plan_snapshot')
        plan_sha = hashlib.sha256(snapshot.encode('utf-8')).hexdigest() if snapshot is not None else digest(plan_path)
        if plan_sha != pin['plan_sha256'] or (plan_path.is_file() and digest(plan_path) != plan_sha):
            raise ValueError('Deployed predecessor plan differs from its pinned snapshot')
        plan = json.loads(snapshot) if snapshot is not None else read(plan_path)
        proof = read(proof_path)
        if (proof.get('plan_sha256') != plan_sha or plan.get('release_id') != current['release_id']
                or plan.get('objects') != current['oss']['objects']):
            raise ValueError('Deployed predecessor HEAD evidence is not bound to its plan')
        candidate = {**current, 'oss': {**current['oss'], 'verification': proof}}
        return {**contract.verify_manifest(candidate), 'publication_readback_required': True}
    raise ValueError('Public finalized release lacks its same-release local HEAD verification')


def oss_contract():
    spec = importlib.util.spec_from_file_location('oss_retention_contract', ROOT/'scripts/prepare-oss-release.py')
    contract = importlib.util.module_from_spec(spec); spec.loader.exec_module(contract)
    return contract


def _prune_rollback_records(records, *, now=None, keep_keys=(), keep_releases=()):
    """Drop `objects` on expired records and delete >30d expired non-protected records."""
    now = now or datetime.now(timezone.utc)
    prune_before = now - timedelta(days=ROLLBACK_PRUNE_DAYS)
    protected_keys = {key for key in keep_keys if key}
    protected_releases = {rel for rel in keep_releases if rel}
    live = {key for key, row in records.items() if datetime.fromisoformat(row['expires_at']) > now}
    for key in list(records):
        if key in live:
            continue
        row = records[key]
        row.pop('objects', None)
        if (key not in protected_keys
                and row.get('release_id') not in protected_releases
                and datetime.fromisoformat(row['expires_at']) < prune_before):
            del records[key]
    return live


def sweep_stale_pin_tmps(pins_dir=None, *, now=None, max_age_seconds=STALE_PIN_TMP_SECONDS):
    """Remove orphaned pins/*.tmp files older than max_age_seconds."""
    pins_dir = Path(pins_dir) if pins_dir is not None else shared() / 'pins'
    if not pins_dir.is_dir():
        return []
    cutoff = (now if now is not None else time.time()) - max_age_seconds
    removed = []
    for path in sorted(pins_dir.glob('*.tmp')):
        try:
            if path.is_file() and not path.is_symlink() and path.stat().st_mtime < cutoff:
                path.unlink(missing_ok=True)
                removed.append(path.name)
        except OSError:
            continue
    return removed


def rollback_keep(preparation, plan, commit=None, persist=True, immediate_only=False):
    """Freeze the confirmed predecessor; moving rollback refs never replace it."""
    path = shared() / 'rollback-retention.json'
    state = read(path) if path.exists() else {'schema': 'wly.oss-rollback-retention.v1', 'bucket': BUCKET, 'records': {}}
    if state.get('schema') != 'wly.oss-rollback-retention.v1' or state.get('bucket') != BUCKET:
        raise ValueError('Unknown rollback retention inventory; collection is incomplete')
    for record in state['records'].values():
        retired = record.get('retired_objects', {})
        if not isinstance(retired, dict) or set(retired) & set(record.get('objects', {})):
            raise ValueError('Unknown or contradictory retired rollback objects')
    now = datetime.now(timezone.utc)
    snapshot_sha = plan.get('previous_publication_sha256')
    immediate = set()
    previous_release_id = None
    if snapshot_sha:
        snapshot = Path(preparation) / 'previous-publication.json'
        if digest(snapshot) != snapshot_sha:
            raise ValueError('Previous publication snapshot changed')
        previous = oss_contract().verify_manifest(read(snapshot))
        previous_release_id = previous.get('release_id')
        if previous['oss']['asset_base_url'] not in oss_origins.aliases(BASE):
            raise ValueError('Previous publication belongs to another object target')
        # Every split fallback body is an ordinary manifest object with its own key.
        objects = {row['key']: {'bytes': row['bytes'], 'sha256': row['sha256']} for row in previous['oss']['objects'].values()}
        for key in previous['oss'].get('reference_keys', []):
            objects.setdefault(key, {})
        immediate = set(objects)
        record = state['records'].get(snapshot_sha)
        for key, proof in (record or {}).get('retired_objects', {}).items():
            if key not in objects or objects[key] != proof:
                raise ValueError('Retired previous publication object differs: ' + key)
            del objects[key]
        if record and record.get('objects', objects) != objects:
            raise ValueError('Frozen previous publication objects changed')
        if not record:
            record = {'release_id': previous['release_id'], 'objects': objects, 'expires_at': (now + timedelta(days=7)).isoformat()}
            state['records'][snapshot_sha] = record
        if commit and record.get('published_commit') != commit:
            record.update(published_commit=commit, objects=objects, expires_at=(now + timedelta(days=7)).isoformat())
    live = _prune_rollback_records(
        state['records'],
        now=now,
        keep_keys=(snapshot_sha,) if snapshot_sha else (),
        keep_releases=(previous_release_id,) if previous_release_id else (),
    )
    if persist:
        write(path, state)
    if immediate_only:
        return immediate
    return {key for key_id in live for key in state['records'][key_id]['objects']}


def retired_predecessor_keys(previous):
    if not previous:
        return set()
    path = shared() / 'rollback-retention.json'
    if not path.is_file():
        return set()
    return {key for row in read(path)['records'].values() if row['release_id'] == previous['release_id']
            for key in row.get('retired_objects', {})}


def require_lock(holder):
    locks = json.loads(command('pwsh', '-NoProfile', '-File', LOCK, '-Mode', 'Inspect', '-Name', 'wly0829-publication', '-Json'))
    active = [row for row in locks.get('locks', []) if row.get('active')]
    if len(active) != 1 or active[0]['holder'] != holder:
        raise ValueError('The exact wly0829-publication holder must own the active lock')
    return active[0]


def plan_pin(preparation):
    preparation = Path(preparation).resolve()
    plan_path = preparation / 'oss-plan.json'
    plan = read(plan_path)
    if plan.get('schema') != 'wly.oss-release-plan.v1' or plan.get('test_only') or plan['asset_base_url'] not in oss_origins.aliases(BASE):
        raise ValueError('Only the existing Shanghai website generation is authorized')
    # Pin the index and each fallback body by its planned key, just like other assets.
    objects = {row['key']: {'bytes': row['bytes'], 'sha256': row['sha256']} for row in plan['objects'].values()}
    for key in plan.get('reference_keys', []):
        # The visitor pixel and PCConfig's mutable read endpoints are not release objects.
        if key in UNMANAGED_REFERENCE_KEYS: continue
        objects.setdefault(key, {})
    if not objects or any(not key.startswith('releases/') for key in objects):
        raise ValueError('Invalid website object keys')
    pin_id = hashlib.sha256(str(preparation).encode('utf-8')).hexdigest()
    immutable = {key: value for key, value in plan.items() if key != 'remote_verified'}
    immutable['github_files'] = {key: value for key, value in plan['github_files'].items() if key != 'release-manifest.json'}
    identity = hashlib.sha256(json.dumps(immutable, sort_keys=True, separators=(',', ':')).encode('utf-8')).hexdigest()
    return shared() / 'pins' / (pin_id + '.json'), {'schema': 'wly.oss-pin.v1', 'bucket': BUCKET, 'plan': str(plan_path),
        'plan_sha256': digest(plan_path), 'plan_snapshot': plan_path.read_bytes().decode('utf-8'),
        'identity_sha256': identity, 'release_id': plan['release_id'], 'objects': objects}, plan


def pin(preparation):
    path, value, plan = plan_pin(preparation)
    if path.exists() and read(path).get('identity_sha256') != value['identity_sha256']:
        raise ValueError('An existing in-flight plan changed; explicitly retire its previous pin')
    managed_path = shared() / 'managed.json'
    managed = read(managed_path) if managed_path.exists() else {'schema': 'wly.oss-managed.v1', 'bucket': BUCKET, 'objects': {}}
    if managed.get('schema') != 'wly.oss-managed.v1' or managed.get('bucket') != BUCKET:
        raise ValueError('Unknown managed inventory; no collection is permitted')
    receipt_path = Path(preparation) / 'remote-verification.json'
    receipt = read(receipt_path) if receipt_path.exists() else {}
    sealed = False
    if plan.get('remote_verified') is True:
        manifest_path = Path(preparation) / 'github' / 'release-manifest.json'
        published = read(manifest_path)
        oss_contract().verify_manifest(published)
        sealed = (published['oss']['verification'] == receipt and published['oss']['objects'] == plan['objects']
                  and digest(manifest_path) == plan['github_files']['release-manifest.json']['sha256'])
        if not sealed: raise ValueError('Sealed manifest does not bind this exact plan and receipt')
    verified = receipt.get('objects', {}) if sealed or receipt.get('plan_sha256') == value['plan_sha256'] else {}
    for rel, row in plan['objects'].items():
        item = value['objects'][row['key']]
        old = managed['objects'].get(row['key'])
        if old and any(old[field] != item[field] for field in ('bytes', 'sha256')):
            raise ValueError('An immutable managed key changed: ' + row['key'])
        proof = verified.get(rel, plan.get('retained_objects', {}).get(rel, {}))
        matches = proof.get('bytes') == item['bytes'] and proof.get('local_sha256', proof.get('sha256')) == item['sha256']
        etag = {name.lower(): value for name, value in proof.get('headers', {}).items()}.get('etag', '').strip('"') if proof.get('status') == 'pass' and matches else ''
        managed['objects'][row['key']] = {**item, 'etag': etag or (old or {}).get('etag', '')}
    rollback_keep(preparation, plan)
    write(managed_path, managed)
    write(path, value)
    sweep_stale_pin_tmps()
    return path


def retire_pin(pin_id, plan_sha256, lock_holder):
    require_lock(lock_holder)
    if not pin_id or len(pin_id) != 64 or any(char not in '0123456789abcdef' for char in pin_id):
        raise ValueError('Select one exact registered pin ID')
    path = shared() / 'pins' / (pin_id + '.json')
    if read(path)['plan_sha256'] != plan_sha256:
        raise ValueError('The exact retired pin changed')
    path.unlink()


def retire_superseded_pins(publication, previous_release_id, lock_holder):
    state = shared()
    accepted = read(state/'published.json')
    if accepted['commit'] != publication['commit']:
        raise ValueError('Successful publication changed before pin retirement')
    accepted_at = datetime.fromisoformat(accepted['verified_at_beijing'])
    result = {'retired': [], 'kept': []}
    for path in sorted((state/'pins').glob('*.json')):
        row = {'pin_id': path.stem}
        try:
            value = read(path)
            release = row['release_id'] = value['release_id']
            if release in (publication['publication_release_id'], previous_release_id):
                raise ValueError('Current or immediate previous release')
            preparation = Path(value['plan']).parent
            expected_path, expected, _ = plan_pin(preparation)
            if path != expected_path or value != expected:
                raise ValueError('Original plan, embedded snapshot or registered pin fields differ')
            attempt = read(preparation/'publish-receipt.json')
            row['commit'] = attempt.get('commit')
            proof = attempt['oss_retention_pin']
            if (attempt.get('schema') != 'wly.publish-receipt.v1' or attempt.get('dry_run') is not False
                    or attempt.get('output') != str(preparation) or attempt.get('publication_release_id') != release
                    or proof.get('path') != str(path) or proof.get('plan_sha256') != value['plan_sha256']):
                raise ValueError('Publication receipt does not bind this exact pin')
            if datetime.fromisoformat(attempt['started_at_beijing']) >= accepted_at:
                raise ValueError('Attempt is newer than the current successful publication')
            status = attempt['status']
            if status == 'published' or attempt.get('publication_status') == 'published':
                if datetime.fromisoformat(attempt.get('published_at_beijing') or attempt['completed_at_beijing']) >= accepted_at:
                    raise ValueError('Successful attempt is not older than the current publication')
                outcome = attempt['oss_retention']['status']
                if outcome == 'skipped_by_request':
                    reason = 'Successful release skipped retention and is outside the two retained releases'
                elif (outcome == 'incomplete' and status == 'published'
                      and attempt.get('publication_status') == 'published'
                      and datetime.fromisoformat(attempt['completed_at_beijing']) < accepted_at):
                    reason = 'Successful release with incomplete cleanup is outside the two retained releases'
                else:
                    raise ValueError('No completed, superseded publication with skipped or incomplete retention')
            elif status == 'failed' and datetime.fromisoformat(attempt['completed_at_beijing']) < accepted_at:
                reason = 'Failed attempt superseded by a later successful publication'
            elif status == 'running' and (datetime.fromisoformat(proof['registered_at_beijing']) <
                    datetime.fromisoformat(require_lock(lock_holder)['acquired_at_utc'])):
                reason = 'Interrupted attempt lost its publication lock before a later successful publication'
            else:
                raise ValueError('Attempt still in progress or lacks a superseded publication outcome')
            retire_pin(path.stem, value['plan_sha256'], lock_holder)
        except (AttributeError, KeyError, OSError, TypeError, ValueError) as error:
            reason = f'Missing required field {error}' if isinstance(error, KeyError) else str(error)
            result['kept'].append({**row, 'reason': reason})
        else:
            result['retired'].append({**row, 'reason': reason})
    return result


def versions(cli, profile, prefix=''):
    rows = {}; cursor = ''; seen = set()
    while True:
        args = [cli, 'oss', 'ls', 'oss://' + BUCKET + '/' + prefix, '--profile', profile, '--endpoint', 'oss-cn-shanghai.aliyuncs.com',
                '--all-versions', '--cli-output', 'json', '--limited-num', '1000']
        page = json.loads(command(*(args + (['--cli-cursor', cursor] if cursor else []))))
        if page.get('schema_version') != '1' or type(page.get('complete')) is not bool or not isinstance(page.get('items'), list):
            raise ValueError('Unknown OSS schema or completion state')
        if type(page.get('returned')) is not int or page['returned'] != len(page['items']):
            raise ValueError('OSS returned count does not match its exact item list')
        for item in page['items']:
            rows.setdefault(item['key'], []).append(item)
        if page['complete']:
            return rows
        cursor = page.get('next_cursor')
        if not cursor or cursor in seen:
            raise ValueError('Incomplete or repeating OSS pagination')
        seen.add(cursor)


def exact_versions(cli, profile, keys, *, recheck=None):
    """A key is a provider prefix; filter adjacent names after complete pagination."""
    if len(keys) > 32 and recheck is None:
        rows = versions(cli, profile, 'releases/')
        return {key: rows[key] for key in keys if key in rows}
    if len(keys) > 32:
        # A HEAD identifies the only version only on a never-versioned bucket.
        config = ElementTree.fromstring(command(cli, 'ossutil', 'api', 'get-bucket-versioning',
            '--bucket', BUCKET, '--profile', profile, '--region', 'cn-shanghai',
            '--endpoint', 'oss-cn-shanghai.aliyuncs.com', timeout=20))
        if config.tag.split('}')[-1] == 'VersioningConfiguration' and not len(config):
            with ThreadPoolExecutor(max_workers=12) as pool:
                pages = pool.map(lambda key: (key, head_version(cli, profile, key, recheck[key])), keys)
                return {key: rows for key, rows in pages if rows}
    with ThreadPoolExecutor(max_workers=8) as pool:
        pages = pool.map(lambda key: (key, versions(cli, profile, key)), keys)
        return {key: page[key] for key, page in pages if key in page}


def head_version(cli, profile, key, expected):
    """Confirm an unchanged null version or an explicit OSS NoSuchKey; list any ambiguity."""
    request = Request(BASE+'/'+quote(key), method='HEAD', headers={
        'Referer': 'https://wly0829.cn/', 'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'})
    try:
        try:
            response = urlopen(request, timeout=8)
        except HTTPError as error:
            response = error
        with response:
            headers = response.headers
            if (response.url == request.full_url and headers.get('x-oss-request-id')
                    and not headers.get('x-oss-delete-marker') and not headers.get('x-oss-version-id')):
                if response.status == 404 and headers.get('x-oss-ec') == '0026-00000001':
                    return []
                if response.status == 200:
                    item = expected[0]
                    if (headers.get('ETag', '').strip('"') == item['etag']
                            and int(headers.get('Content-Length', -1)) == item['size']
                            and headers.get('x-oss-storage-class') == item['storage_class']
                            and parsedate_to_datetime(headers['Last-Modified']) == datetime.fromisoformat(item['last_modified'])):
                        return expected
    except (OSError, URLError, ValueError, TypeError, IncompleteRead):
        pass
    return versions(cli, profile, key).get(key, [])


def bucket_stat(cli, profile, lock_holder=None):
    args = (cli, 'ossutil', 'api', 'get-bucket-stat', '--bucket', BUCKET, '--profile', profile,
            '--region', 'cn-shanghai', '--endpoint', 'oss-cn-shanghai.aliyuncs.com')
    try:
        raw = command(*args, timeout=20)
    except subprocess.TimeoutExpired:
        if not lock_holder:
            raise
        time.sleep(1)
        retry_seconds = 40
        if require_lock(lock_holder)['remaining_seconds'] <= retry_seconds:
            raise
        raw = command(*args, timeout=retry_seconds)
    root = ElementTree.fromstring(raw)
    return {field: int(root.findtext(f'{{*}}{tag}')) for field, tag in
            (('objects', 'ObjectCount'), ('bytes', 'Storage'), ('provider_updated_at', 'LastModifiedTime'))}


def delete_exact(cli, profile, keys, batch):
    body = '<Delete><Quiet>false</Quiet>' + ''.join('<Object><Key>' + escape(key) +
        '</Key><VersionId>null</VersionId></Object>' for key in keys) + '</Delete>'
    batch.write_text(body, encoding='utf-8')
    response = command(cli, 'ossutil', 'api', 'delete-multiple-objects', '--bucket', BUCKET,
                       '--delete', 'file://' + batch.as_posix(), '--profile', profile, '--region', 'cn-shanghai',
                       '--endpoint', 'oss-cn-shanghai.aliyuncs.com')
    batch.with_suffix('.result.txt').write_text(response, encoding='utf-8')


def collect(args):
    try:
        return collect_verified(args)
    except Exception as error:
        result = read(args.report) if args.report and args.report.exists() else {}
        if args.report:
            write(args.report, {**result, 'status': 'incomplete', 'reason': str(error),
                                'deleted_objects': result.get('deleted_objects'), 'deleted_bytes': result.get('deleted_bytes')})
        raise


def collect_verified(args):
    dry_run = getattr(args, 'dry_run', False)
    public = predecessor()
    current = manifest(args.commit)
    if command('git', 'ls-remote', 'origin', 'refs/heads/site-dist').split()[0] != args.commit:
        raise ValueError('Production site-dist changed; collection is incomplete')
    if current['oss']['asset_base_url'] not in oss_origins.aliases(BASE):
        raise ValueError('Publication or rollback identity does not match the existing target')
    if 'rollback_ref' in current:
        if current['rollback_ref'] != args.rollback:
            raise ValueError('The explicit rollback identity does not match the publication')
    elif (current.get('schema') != 'wly.hybrid-release.v1' or current.get('finalized_dist') is not True
          or args.rollback is not None):
        raise ValueError('Only the finalized hybrid contract may omit a named rollback reference')
    if not public or public.get('release_id') != current.get('release_id'):
        raise ValueError('Current public production does not match the selected site-dist release')
    keep = {row['key'] for row in current['oss']['objects'].values()}
    keep.update(current['oss'].get('reference_keys', []))
    own, own_value, plan = plan_pin(args.preparation)
    finalized = 'rollback_ref' not in current
    if finalized:
        saved = publication_record()
        if saved.get('oss_plan_sha256') and (saved.get('commit') != args.commit or saved['oss_plan_sha256'] != own_value['plan_sha256']):
            raise ValueError('OSS retention plan differs from the successful publication')
        if not plan.get('previous_publication_sha256') and not saved.get('oss_plan_sha256'):
            raise ValueError('Finalized publication requires its frozen predecessor fingerprint')
        if not (shared()/'rollback-retention.json').is_file():
            raise ValueError('Finalized publication requires its rollback inventory')
    rollback = rollback_keep(args.preparation, plan, args.commit, persist=not dry_run, immediate_only=finalized)
    if not dry_run:
        sweep_stale_pin_tmps()
    keep.update(rollback)
    protected = keep.copy()
    retired, pending, missing_plans = [], [], False
    for path in (shared() / 'pins').glob('*.json'):
        value = read(path)
        if value.get('schema') != 'wly.oss-pin.v1' or value.get('bucket') != BUCKET:
            raise ValueError('Unknown or changed in-flight pin; collection is incomplete')
        snapshot = value.get('plan_snapshot')
        try:
            source_sha = digest(value['plan'])
        except FileNotFoundError:
            source_sha = None
        plan_sha = hashlib.sha256(snapshot.encode('utf-8')).hexdigest() if snapshot is not None else source_sha
        if plan_sha is None:
            keep.update(value['objects'])
            pending.append({'pin_id': path.stem, 'plan_sha256': value['plan_sha256'], 'objects': len(value['objects']),
                            'reason': 'In-flight plan missing; registered objects retained'})
            missing_plans = True
            continue
        if plan_sha != value['plan_sha256'] or (source_sha is not None and source_sha != plan_sha):
            raise ValueError('Unknown or changed in-flight pin; collection is incomplete')
        same_plan = (path == own and value['plan_sha256'] == own_value['plan_sha256']
                     or value.get('identity_sha256') and value['identity_sha256'] == own_value.get('identity_sha256'))
        if finalized and same_plan and path != own:
            # An equivalent plan can also be another formal attempt that still needs its own pin.
            upload_receipt = Path(value['plan']).with_name('publish-receipt.json')
            same_plan = upload_receipt.is_file() and read(upload_receipt).get('status') == 'uploaded_only'
        if (same_plan and current.get('release_id') and value.get('release_id') == plan.get('release_id') == current['release_id']
                and set(value['objects']) <= keep):
            retired.append(path)
        else:
            keep.update(value['objects'])
            pending.append({'pin_id': path.stem, 'plan_sha256': value['plan_sha256'], 'objects': len(value['objects'])})
    managed = read(shared() / 'managed.json')
    if managed.get('schema') != 'wly.oss-managed.v1' or managed.get('bucket') != BUCKET:
        raise ValueError('Unknown managed inventory; collection is incomplete')
    candidates = sorted(set(managed['objects']) - keep)
    targets, deferred = [], {}
    eligible = []
    for key in candidates:
        proof = managed['objects'][key]
        if not key.startswith('releases/'):
            deferred[key] = 'Outside the registered generated release scope; retained'
        else:
            eligible.append(key)
    budget = getattr(args, 'max_keys', None)
    if budget is not None and budget < 1:
        raise ValueError('Exact-key read budget must be positive')
    if budget is not None:
        for key in eligible[budget:]:
            deferred[key] = 'Exact-key read budget reached; retained for the next on-demand update'
    inspected = eligible[:budget]
    before = exact_versions(args.cli, args.profile, inspected)
    absent = set(inspected) - set(before)
    for key in sorted(before):
        rows = before[key]; item = rows[0]; proof = managed['objects'][key]
        # A superseded upload can reach OSS before its verification receipt is written.
        # Its registered size and the fresh object version still identify it for deletion.
        etag = item.get('etag') or ''
        saved_etag = proof['etag']
        etag_matches = (etag.upper() == saved_etag.upper() if saved_etag
                        else finalized and GENERATED_KEY.fullmatch(key))
        if len(rows) != 1 or item['kind'] != 'version' or item['version_id'] != 'null' or item['is_latest'] is not True:
            deferred[key] = 'Unexpected object version; retained'
        elif item['size'] != proof['bytes'] or not etag or not etag_matches:
            deferred[key] = 'Missing or differing verification receipt; retained'
        else: targets.append(key)
    if protected.intersection(targets):
        raise ValueError('Deletion plan overlaps the current or previous publication; no objects deleted')
    args.report.parent.mkdir(parents=True, exist_ok=True)
    result = {'schema': 'wly.oss-collection.v1', 'status': 'incomplete' if deferred or missing_plans else 'complete',
              'dry_run': dry_run, 'deferred': deferred, 'pending_pins': pending,
              'retired_pin': own.stem if own in retired else None, 'retired_pins': sorted(path.stem for path in retired),
              'candidate_objects': len(candidates),
              'inspected_objects': len(inspected), 'max_keys': budget, 'already_absent_objects': len(absent),
              'planned_keys': targets, 'planned_bytes': sum(before[key][0]['size'] for key in targets),
              'deleted_keys': [], 'deleted_objects': 0, 'deleted_bytes': 0,
              'rollback_retained_objects': len(rollback), 'retained_objects': len(keep)}
    plan_path = args.report.with_name(args.report.stem+'-plan.json')
    result['plan'] = str(plan_path)
    write(plan_path, {**result, 'status': 'dry_run', 'dry_run': True})
    if dry_run:
        write(args.report, {**result, 'status': 'dry_run'})
        return 1 if deferred or missing_plans else 0
    try:
        result['bucket_before'] = bucket_stat(args.cli, args.profile, args.lock_holder)
    except Exception as error:
        write(args.report, {**result, 'status': 'incomplete', 'reason': str(error), 'bucket_stat_failed': True})
        raise
    write(args.report, {**result, 'status': 'planned'})
    if retired:
        require_lock(args.lock_holder)
        for path in retired:
            path.unlink()
    state_root = shared()

    def state_fingerprints():
        paths = (*state_root.glob('*.json'), *(state_root/'pins').glob('*.json'))
        return {str(path): digest(path) for path in paths}

    baseline = state_fingerprints()
    deleted = result['deleted_keys']
    try:
        for start in range(0, len(targets), 1000):
            keys = targets[start:start + 1000]
            require_lock(args.lock_holder)
            if baseline != state_fingerprints():
                raise ValueError('Retention inventory changed after the fresh collection plan')
            if command('git', 'ls-remote', 'origin', 'refs/heads/site-dist').split()[0] != args.commit:
                raise ValueError('Production site-dist changed after the fresh collection plan')
            fresh = exact_versions(args.cli, args.profile, keys, recheck=before)
            if fresh != {key: before[key] for key in keys}:
                raise ValueError('Exact object versions changed after the fresh collection plan')
            require_lock(args.lock_holder)
            write(args.report, {**result, 'status': 'deleting', 'unverified_keys': keys})
            delete_exact(args.cli, args.profile, keys, args.report.parent / f'oss-delete-{start}.xml')
            after = exact_versions(args.cli, args.profile, keys, recheck=before)
            deleted.extend(key for key in keys if key not in after)
            for key in after:
                deferred[key] = 'Exact target remains after deletion; retained'
            result.update(deleted_objects=len(deleted), deleted_bytes=sum(before[key][0]['size'] for key in deleted))
            write(args.report, {**result, 'status': 'planned'})
    finally:
        result = read(args.report)
        try:
            result['bucket_after'] = bucket_stat(args.cli, args.profile, args.lock_holder)
        except Exception as error:
            result['bucket_after_error'] = str(error)
        write(args.report, result)
        if deleted or absent:
            require_lock(args.lock_holder)
            if baseline != state_fingerprints():
                raise ValueError('Retention inventory changed before saving verified deletions')
            removed = set(deleted) | absent
            if finalized:
                rollback_path = state_root/'rollback-retention.json'
                rollback_log = read(rollback_path)
                for record in rollback_log['records'].values():
                    objects = record.get('objects', {})
                    verified = {key: objects.pop(key) for key in removed & objects.keys()}
                    if verified:
                        record.setdefault('retired_objects', {}).update(verified)
                prev_sha = plan.get('previous_publication_sha256')
                prev_row = rollback_log['records'].get(prev_sha) if prev_sha else None
                _prune_rollback_records(
                    rollback_log['records'],
                    keep_keys=(prev_sha,) if prev_sha else (),
                    keep_releases=tuple(r for r in (current.get('release_id'), current.get('previous_release_id'),
                                                    prev_row.get('release_id') if prev_row else None) if r),
                )
                write(rollback_path, rollback_log)
            for key in removed:
                managed['objects'].pop(key)
            write(state_root/'managed.json', managed)
    result['status'] = 'incomplete' if deferred or missing_plans or 'bucket_after_error' in result else 'complete'
    write(args.report, result)
    return int(result['status'] != 'complete')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('operation', choices=('pin', 'collect', 'retire'))
    for name in ('preparation', 'lock-holder', 'commit', 'rollback', 'cli', 'profile', 'pin-id', 'plan-sha256'):
        parser.add_argument('--' + name)
    parser.add_argument('--report', type=Path)
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--max-keys', type=int, help='limit exact managed keys inspected in this collection')
    args = parser.parse_args()
    try:
        if args.operation == 'retire':
            if not args.dry_run:
                retire_pin(args.pin_id, args.plan_sha256, args.lock_holder)
        else:
            require_lock(args.lock_holder)
            if args.operation == 'pin':
                print(pin(args.preparation))
            else:
                return collect(args)
    except Exception as error:
        if args.report and args.operation != 'collect':
            write(args.report, {'status': 'incomplete', 'reason': str(error), 'deleted_objects': None, 'deleted_bytes': None})
        print(str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
