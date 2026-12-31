import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import handle from './cloudflare-edge-loader.mjs';

const oss = 'https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com/live/v1/fallback.json';
const index = new URL('visitor-content/index.json', oss).href;
const origin = 'https://live.wly0829.cn/computer-access/live/v1/';
const isProbe = url => url === 'https://wly-host-watch.password-factor-service.workers.dev/';
const at = '2026-11-17T12:00:00.000Z';
const policy = 'policy-11';
const audience = 'a'.repeat(64);
const call = (path = 'home', method = 'GET', headers = {}) =>
  handle({request: new Request(origin + path, {method, headers})});

// Both directory reads may now be conditional. Each visitor attempt has its own signal.
const started = new WeakSet();
function confirming({signal}) {
  if (started.has(signal)) return true;
  started.add(signal);
  return false;
}

test('computer response wins; an unverifiable cloud bundle only gives the public timestamp', async () => {
  const restore = globalThis.fetch;
  let online = true, cloudReads = 0, generation = audience;
  const title = 'old synthetic private title';
  const packet = {v: 1, at, viewer: {kind: 'public'}, data: {title}};
  const ownerPacket = {viewer: {kind: 'owner'}, data: {title: 'current owner original'}};
  globalThis.fetch = async (url, init) => {
    if (isProbe(url)) return Response.json({state: 'online'});
    if (url === oss) {
      cloudReads++;
      assert.equal(init.cache, 'no-store');
      assert.deepEqual(init.headers, {'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'});
      return Response.json({metadata_only: true, at, publication: {policy, audience: generation},
        resources: {'chats/synthetic': packet}});
    }
    assert.equal(init.headers['X-Cockpit-Device'], 'a'.repeat(43));
    assert.equal(init.cache, 'no-store');
    if (online) {
      assert.equal(new URL(url).search, '?opened=page%2Fchat');
      return Response.json(ownerPacket, {headers: {'Cache-Control': 'private, no-store'}});
    }
    return new Response('offline', {status: 502});
  };
  const headers = {Origin: 'https://wly0829.cn', 'X-Cockpit-Device': 'a'.repeat(43)};
  try {
    const direct = await call('chats/synthetic?opened=page%2Fchat', 'GET', headers);
    assert.deepEqual(await direct.json(), ownerPacket);
    assert.equal(direct.headers.get('Cache-Control'), 'no-store');
    assert.equal(cloudReads, 0);
    online = false;
    const prior = await call('chats/synthetic', 'GET', headers);
    assert.equal(prior.status, 503);
    assert.equal(prior.headers.get('X-Live-Source'), 'oss');
    assert.equal(prior.headers.get('X-Live-Fallback-Policy'), policy);
    assert.equal(prior.headers.get('X-Live-Fallback-Audience'), audience);
    assert.match(prior.headers.get('Access-Control-Expose-Headers'), /X-Live-Fallback-Audience/);
    assert.equal(prior.headers.get('Cache-Control'), 'no-store');
    const safe = await prior.json();
    assert.deepEqual(safe, {at, error: 'snapshot_metadata_only', now: safe.now});
    generation = 'b'.repeat(64);
    const current = await call('chats/synthetic', 'HEAD', headers);
    assert.equal(current.status, 503);
    assert.equal(current.body, null);
    assert.equal(current.headers.get('X-Live-Fallback-Audience'), generation);
    assert.notEqual(prior.headers.get('ETag'), current.headers.get('ETag'));
    assert.equal(cloudReads, 2);
  } finally { globalThis.fetch = restore; }
});

test('reject broken or old fallback packages', async () => {
  const restore = globalThis.fetch;
  try {
    for (const reply of [
      () => new Response('', {status: 404}),
      () => {throw Error('network');},
      () => new Response('{bad'),
      () => Response.json({at, publication: {policy, audience}}),
      () => Response.json({v: 1, seq: 1, metadata_only: false, at, publication: {policy, audience},
        resources: {home: {at, seq: 1, viewer: {kind: 'public'}, data: {text: 'synthetic body'}}}}),
      () => Response.json({metadata_only: true, at, publication: {policy: 'policy-9', audience}}),
      () => Response.json({metadata_only: true, at, publication: {policy}}),
    ]) {
      globalThis.fetch = async url => {if (url === oss) return reply(); throw Error('origin offline');};
      const response = await call();
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('X-Live-Source'), null);
      assert.equal(response.headers.get('X-Live-Connection'), 'unreachable');
      assert.equal((await response.json()).error, 'snapshot_unavailable');
    }
  } finally { globalThis.fetch = restore; }
});

test('shutdown marker, OSS receipt and resource time stay independent', async t => {
  const value = {v: 1, seq: 1, metadata_only: true, at, publication: {policy, audience}, resources: {home: {at: '2026-11-17T11:50:00.000Z'}}};
  let status = 502;
  t.mock.method(globalThis, 'fetch', async url => url === oss ? Response.json(value, {headers: {'Last-Modified': 'Tue, 17 Nov 2026 12:00:05 GMT'}}) : new Response('{}', {status}));
  for (const [marker, basis, originStatus, connection] of [
    [undefined, undefined, 502, 'unreachable'], [true, 'windows_poweroff', 502, 'unreachable'],
    [at, undefined, 502, 'unreachable'], [at, 'network_timeout', 502, 'unreachable'],
    [at, 'windows_poweroff', 502, 'host-off'], [at, 'windows_poweroff', 503, 'service'],
  ]) {
    [value.host_off_at, value.host_off_basis, status] = [marker, basis, originStatus];
    const response = await call();
    const body = await response.json(), confirmed = connection === 'host-off';
    assert.equal(response.status, 503);
    assert.deepEqual([response.headers.get('X-Live-Connection'), response.headers.get('X-Live-Offline-Since'), response.headers.get('X-Live-Last-Seen'), body.at], [connection, confirmed ? at : null, '2026-11-17T12:00:05.000Z', value.resources.home.at]);
    assert.deepEqual([body.host_off_basis, body.host_off_at], confirmed ? ['windows_poweroff', at] : [undefined, undefined]);
  }
});

test('only a fresh, confirmed host outage counts, even before twenty minutes', async t => {
  const now = Date.parse(at) + 30 * 60_000;
  t.mock.method(Date, 'now', () => now);
  let probe;
  t.mock.method(globalThis, 'fetch', async url => {
    if (isProbe(url)) return Response.json(probe);
    throw Error('unreachable');
  });
  for (const [state, diagnosis, age, duration, accepted] of [
    ['offline', 'host_offline', 0, 2, true],
    ['offline', 'host_offline', 600_001, 2, false],
    ['offline', 'host_offline', 0, -1, false],
    ['online', 'host_offline', 0, 30, false],
    ['online', 'tunnel_degraded', 0, 30, false],
    ['offline', 'tunnel_degraded', 0, 30, false],
    ['offline', 'service_error', 0, 30, false],
  ]) {
    const checked = now - age, off = new Date(checked - duration * 60_000).toISOString();
    probe = {state, diagnosis, checked_at: new Date(checked).toISOString(), host_off_at: off};
    const {headers} = await call('screen');
    assert.equal(headers.get('X-Live-Connection'), accepted ? 'host-off' : 'unreachable', JSON.stringify(probe));
    assert.equal(headers.get('X-Live-Offline-Since'), accepted ? off : null);
  }
});

test('the legacy probe needs twenty minutes; the root screen only gets the shutdown signal', async t => {
  const time = Date.parse(at) + 20 * 60_000;
  t.mock.method(Date, 'now', () => time);
  let checked = time - 1;
  t.mock.method(globalThis, 'fetch', async url => {
    if (isProbe(url)) return Response.json({state: 'offline', checked_at: new Date(checked).toISOString(), host_off_at: at});
    if (url === oss) return Response.json({metadata_only: true, at, publication: {policy, audience},
      resources: {home: {at}, screen: {at, data: {synthetic: true}}}});
    throw Error('origin offline');
  });
  const reconnecting = await call();
  assert.equal(reconnecting.headers.get('X-Live-Connection'), 'unreachable');
  checked = time;
  for (const path of ['home', 'screen']) {
    const off = await call(path);
    assert.equal(off.status, 503);
    assert.equal(off.headers.get('X-Live-Connection'), 'host-off');
    assert.equal(off.headers.get('X-Live-Offline-Since'), at);
    assert.equal(off.headers.get('X-Live-Source'), path === 'home' ? 'oss' : null);
    const marker = {host_off_basis: 'external_dual_probe', host_off_at: at, now: new Date(time).toISOString()};
    assert.deepEqual(await off.json(), path === 'home' ? {...marker, error: 'snapshot_metadata_only', at} : marker);
  }
  const old = await handle({request: new Request(new URL('/computer-access/state', origin))});
  assert.equal(old.status, 504);
});

test('origin withdrawals, missing details, temporary unavailability and empty statuses pass through', async () => {
  const restore = globalThis.fetch;
  let upstream, cloudReads = 0, directoryReads = 0;
  globalThis.fetch = async (url, opts) => {
    if (url === oss) {cloudReads++; return new Response(null, {status: 404});}
    if (url === index) {directoryReads++; return new Response(null, {status: 404});}
    assert.equal(opts.headers['If-None-Match'], '"same"');
    return upstream;
  };
  const headers = {'If-None-Match': '"same"'};
  try {
    for (const status of [204, 205, 304]) {
      upstream = new Response(null, {status, headers: {ETag: '"same"'}});
      const response = await call('home', 'GET', headers);
      assert.equal(response.status, status);
      assert.equal(response.body, null);
      assert.equal(response.headers.get('ETag'), '"same"');
    }
    for (const [status, error] of [[403, 'live_origin'], [404, 'live_missing'], [503, 'live_public_paused'],
      [503, 'live_detail_unavailable'], [503, 'live_publication_revoked']]) {
      const payload = {error, text: 'synthetic response'};
      upstream = Response.json(payload, {status});
      const response = await call('chats/synthetic', 'GET', headers);
      assert.equal(response.status, status);
      assert.equal(response.headers.get('X-Live-Source'), null);
      assert.deepEqual(await response.json(), payload);
    }
    assert.deepEqual([directoryReads, cloudReads], [3, 3]);
  } finally { globalThis.fetch = restore; }
});

test('initial and renewed directories accept plain or precompressed JSON across a rollout', async t => {
  const rules = 'test-rules', id = '1'.repeat(32), file = 'f'.repeat(64);
  t.mock.method(Date, 'now', () => Date.parse(at) + 1_000);
  let initial, renewed, withdrawn, reads;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === oss) return Response.json({at, metadata_only: true, publication: {policy, audience, rules}});
    if (url !== index) return Response.json({via: url.includes('/generations/') ? 'oss' : 'origin'});
    const confirm = reads++ === 1;
    assert.equal(options.headers['Accept-Encoding'], 'identity');
    if (confirm) assert.equal(options.headers['If-None-Match'], '"first"');
    const routes = confirm && withdrawn ? {} : {items: file};
    const body = JSON.stringify({v: 1, policy, rules, generations: [{id, at, routes}]});
    const headers = {ETag: confirm ? '"next"' : '"first"'};
    if (confirm ? renewed : initial) return new Response(gzipSync(body), {headers: {...headers, 'Content-Encoding': 'gzip'}});
    return new Response(body, {headers});
  });
  for ([initial, renewed, withdrawn] of [[false, false], [false, true], [true, false], [true, true], [true, true, true]]) {
    reads = 0;
    const response = await call('items');
    assert.equal(response.headers.get('X-Live-Edge-Error'), null);
    assert.equal((await response.json()).via, withdrawn ? 'origin' : 'oss');
    assert.equal(reads, 2);
  }
});

test('OSS revalidates both versions on every read, replaces a changed directory and drops failed proofs', async t => {
  const rules = 'rules', file = 'f'.repeat(64), seen = [], reads = [];
  let version = 1, fail, revoke = false;
  t.mock.method(Date, 'now', () => Date.parse(at) + 1000);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.includes('/generations/')) {
      if (revoke) version++;
      return Response.json({id: url.split('/').at(-2)});
    }
    if (url !== oss && url !== index) return Response.json({via: 'origin'});
    const meta = url === oss, key = meta ? 'meta' : 'dir', tag = '"' + key + (meta ? 0 : version) + '"';
    const prior = init.headers['If-None-Match'];
    seen.push([key, init.cache, prior]);
    if (fail === key) return new Response(null, {status: 404});
    if (fail === key + '-network') throw TypeError('fetch failed');
    if (fail === key + '-wrong') return new Response(null, {status: 304, headers: {ETag: '"wrong"'}});
    if (prior === tag) return new Response(null, {status: 304, headers: {ETag: tag}});
    const value = meta ? {at, metadata_only: true, publication: {policy, rules, audience}} :
      {v: 1, policy, rules, generations: [{id: String(version).repeat(32), at, routes: {home: file}}], pad: 'x'.repeat(143 * 1024)};
    const result = new Response(gzipSync(JSON.stringify(value)), {headers: {ETag: tag}});
    const read = result.arrayBuffer.bind(result);
    result.arrayBuffer = () => { reads.push(tag); return read(); };
    return result;
  });
  const via = async () => (await call()).json();
  assert.equal((await via()).id, '1'.repeat(32));
  seen.length = 0;
  assert.equal((await via()).id, '1'.repeat(32));
  assert.deepEqual(seen, [['meta', 'no-store', '"meta0"'], ['dir', 'no-store', '"dir1"'], ['dir', 'no-store', '"dir1"']]);
  assert.deepEqual(reads, ['"meta0"', '"dir1"']);
  version++;
  assert.equal((await via()).id, '2'.repeat(32));
  revoke = true;
  assert.equal((await via()).via, 'origin');
  revoke = false;
  assert.equal((await via()).id, '3'.repeat(32));
  assert.deepEqual(reads.slice(2), ['"dir2"', '"dir3"']);
  for (const key of ['dir', 'meta']) for (const reason of ['', '-network', '-wrong']) {
    fail = key + reason;
    assert.equal((await via()).via, 'origin', fail);
    seen.length = 0;
    fail = null;
    assert.equal((await via()).id, '3'.repeat(32));
    assert.equal(seen.find(([name]) => name === key)[2], undefined, 'no validator after failure');
  }
});

test('a missing route goes to the origin; an unavailable generation asks for the first page', async t => {
  let now = Date.parse(at) + 1_000;
  const id = '1'.repeat(32), file = 'f'.repeat(64), rules = 'test-rules';
  const route = 'projects/changes';
  const direct = {viewer: {kind: 'public'}, data: {via: 'origin'}};
  let bodyReads = 0, invalidated = false, withdrawDuringBody = false, directoryRenewed = false, homeReading;
  const directoryHeaders = {ETag: '"current-directory"'};
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === oss) return Response.json({at, metadata_only: true, publication: {policy, audience, rules}});
    if (url === index) {
      assert.equal(options.cache, 'no-store');
      assert.equal(options.headers['Cache-Control'], 'no-cache');
      assert.equal(options.headers['Accept-Encoding'], 'identity');
      if (invalidated) return new Response(null, {status: 404});
      const etag = confirming(options) && options.headers['If-None-Match'];
      assert.notEqual(options.method, 'HEAD');
      if (etag && !directoryRenewed) {
        assert.equal(etag, directoryHeaders.ETag);
        return new Response(null, {status: 304, headers: directoryHeaders});
      }
      return Response.json({v: 1, policy, rules, generations: [{id, at, max_age_seconds: {
        'computer/charts?group=cpu&points=480&range=24h': etag ? 1800 : 3600, home: 3600,
      }, routes: {
        home: file, 'home?view=header': file, 'pages/home-v1': file,
        [route]: file, 'computer/charts?group=cpu&points=480&range=24h': file,
        'phone/charts?group=usage&points=960&range=7d': file,
        ...Object.fromEntries([...recordRoutes, ...onlineRoutes].map(key => [key, file])),
        'automation/types/auto-repair': file,
        'projects/wly0829.cn/records?section=daily': file,
        'projects/pcconfig/records': file, 'tasks?section=daily': file,
        'computer/charts?group=cpu&points=480&range=30d': file,
        'computer/charts?points=480&range=24h': file,
        ...Object.fromEntries(['', ...[240, 480, 960, 1920, 2560].map(n => 'points=' + n + '&')].map(p =>
          ['computer/charts?group=%E9%95%BF%E6%9C%9F&' + p + 'range=24h', file])),
        'computer/charts?group=%E9%95%BF%E6%9C%9F&range=7d': file,
        'computer/charts?group=%E9%95%BF%E6%9C%9F&points=960&range=7d': file,
      }}]},
        {headers: etag ? {ETag: '"renewed-directory"'} : directoryHeaders});
    }
    if (url.includes('/visitor-content/generations/')) {
      bodyReads++;
      if (partial) return new Response('{', { status: 206 });
      if (withdrawDuringBody) invalidated = true;
      const home = {data: {chats: {source_at: at, board: {as_of: at}, ...homeReading}}};
      return Response.json({viewer: {kind: 'public'}, data: {...home.data, via: 'oss', resources: {home, 'home?view=header': home}}});
    }
    return Response.json(direct);
  });
  const header = 'X-Live-Visitor-Content-Generation', pinned = {[header]: id};
  const recordRoutes = ['software', 'runtimes', 'startup', 'software_changes', 'software_versions',
    'startup_summary', 'startup_own', 'startup_windows', 'startup_other', 'startup_changes']
    .map(section => 'projects/pcconfig/records?section=' + section)
    .concat('projects/phone-collector/records?section=traffic_days30')
    .flatMap(path => [path, path.replace('?', '?cursor=50&')])
    .concat('automation/runs?category=excerpt&date=2026-12-29', 'automation/runs?category=excerpt&cursor=50&date=2026-12-29');
  const onlineRoutes = ['projects/pcconfig/records?section=private', 'projects/phone-collector/records?section=software',
    'projects/pcconfig/records?limit=50&section=software', 'projects/pcconfig/records?cursor=x&section=software',
    'automation/runs?category=excerpt&date=2026-12-2', 'automation/runs?category=excerpt&date=2026-12-29&limit=1',
    'automation/runs?category=translator&date=2026-12-29', 'tasks?category=excerpt&date=2026-12-29'];
  let partial = true;
  assert.deepEqual(await (await call(route)).json(), direct);
  partial = false;
  const ready = await call(route);
  assert.equal(ready.headers.get(header), id);
  assert.equal((await ready.json()).data.via, 'oss');
  for (const route of [...recordRoutes, 'computer/charts?range=24h&points=480&group=cpu',
    'computer/charts?group=长期&range=24h', ...[240, 480, 960, 1920, 2560].map(n => 'computer/charts?group=长期&points=' + n + '&range=24h'),
    'phone/charts?range=7d&points=960&group=usage']) {
    assert.equal((await (await call(route)).json()).data.via, 'oss', route);
  }
  for (const route of ['projects/wly0829.cn/records?section=daily',
    'automation/types/auto-repair']) {
    assert.deepEqual(await (await call(route)).json(), direct, route);
    assert.equal((await (await call(route, 'GET', pinned)).json()).data.via, 'oss', route);
  }
  for (const route of [...onlineRoutes, 'computer/charts?range=24h&points=481&group=cpu',
    'computer/charts?range=24h&points=240&group=cpu', 'computer/charts?range=24h&points=480&group=cpu&since=1700000000',
    'computer/charts?group=cpu&points=480&range=30d', 'computer/charts?points=480&range=24h',
    'computer/charts?group=长期&range=7d', 'computer/charts?group=长期&points=960&range=7d',
    'projects/pcconfig/records', 'tasks?section=daily']) {
    assert.deepEqual(await (await call(route)).json(), direct, route);
  }
  assert.deepEqual(await (await call('tasks?scope=scheduled&cursor=351', 'GET', pinned)).json(), direct);
  assert.equal((await call(route, 'GET', {[header]: '2'.repeat(32)})).status, 409);
  directoryRenewed = true;
  assert.equal((await (await call(route)).json()).data.via, 'oss');
  directoryRenewed = false;
  const readsBeforeWithdrawal = bodyReads;
  withdrawDuringBody = true;
  assert.deepEqual(await (await call(route)).json(), direct);
  assert.deepEqual(await (await call(route)).json(), direct);
  assert.equal((await call(route, 'GET', pinned)).status, 409);
  assert.equal(bodyReads, readsBeforeWithdrawal + 1);
  withdrawDuringBody = invalidated = false;
  for (const path of ['home', 'home?view=header', 'pages/home-v1']) {
    const reading = path === 'home' ? at => ({root_counts: {at}}) : as_of => ({board: {as_of}});
    homeReading = reading(at);
    const first = await call(path);
    const match = {'If-None-Match': first.headers.get('ETag')};
    assert.equal((await call(path, 'GET', match)).status, 304, path);
    homeReading = reading(new Date(now - 42 * 60_000).toISOString());
    for (const headers of [{}, match]) assert.equal((await call(path, 'GET', headers)).headers.get('X-Live-Source'), 'visitor-content', path);
  }
  const slow = 'computer/charts?range=24h&points=480&group=cpu';
  const served = async path => (await (await call(path)).json()).data.via;
  now = Date.parse(at) + 1_800_000 - 1;
  assert.equal(await served(route), 'oss');
  now++;
  for (const key of [route, 'home', 'home?view=header', 'pages/home-v1'])
    assert.notEqual((await call(key)).headers.get('X-Live-Source'), 'visitor-content', key);
  now += 1_800_000 - 1;
  assert.equal(await served(slow), 'oss');
  directoryRenewed = true;
  assert.equal(await served(slow), 'origin');
  directoryRenewed = false;
  now++;
  assert.equal(await served(slow), 'origin');
});

test('only a transport failure with matching, still published visitor content can bridge a restart', async t => {
  const rules = 'b'.repeat(64), id = '1'.repeat(32), file = 'c'.repeat(64);
  const now = Date.parse(at) + 20 * 60_000, checked_at = new Date(now).toISOString();
  const packet = {viewer: {kind: 'public'}, data: {chats: {source_at: at}, text: 'visitor copy'}};
  const marker = {host_off_at: at, host_off_basis: 'windows_poweroff'};
  const probe = {state: 'offline', diagnosis: 'host_offline', host_off_at: at, checked_at};
  const device = 'X-Cockpit-Device', generation = 'X-Live-Visitor-Content-Generation';
  let scenario, calls, time;
  t.mock.method(Date, 'now', () => time);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url === oss) {
      calls.metadata++;
      return Response.json({v: 1, seq: 2, metadata_only: true, at, ...scenario.marker,
        publication: {policy, audience, rules: scenario.badSnapshot ? undefined : rules}});
    }
    if (isProbe(url)) {
      if (scenario.noProbe) throw Error('probe unavailable');
      return Response.json(scenario.probe || {state: 'online', checked_at});
    }
    if (url === index) {
      const headers = {ETag: '"version"'};
      if (confirming(init)) {
        assert.equal(init.headers['If-None-Match'], headers.ETag);
        calls.confirm++;
        if (scenario.expires) time += 10 * 60_000;
        return new Response(null, {status: scenario.revoked ? 404 : 304, headers});
      }
      calls.directory++;
      if (calls.directory === 1) throw new TypeError('first directory unavailable');
      if (scenario.missing) return new Response(null, {status: 404});
      const published_at = scenario.old ? new Date(now - 31 * 60_000).toISOString() : at;
      return Response.json({v: 1, policy: scenario.policy ?? policy, rules: scenario.rules ?? rules,
        generations: [{id, at: published_at, published_at, routes: {home: file}}]}, {headers});
    }
    if (url.endsWith('/generations/' + id + '/' + file + '.json.gz')) {
      calls.body++;
      return Response.json(packet);
    }
    calls.origin++;
    if (scenario.network) { time += 22_000; throw new TypeError('fetch failed'); }
    if (scenario.broken503) return new Response(new ReadableStream({start(c) { c.error(Error('lost')); }}), {status: 503});
    return Response.json({error: scenario.error}, {status: scenario.error ? 503 : scenario.status ?? 502});
  });
  for (scenario of [
    {network: true, ok: true}, {status: 502, ok: true}, {status: 504, ok: true},
    {status: 520, ok: true}, {status: 521, ok: true}, {status: 522, ok: true},
    {status: 523, ok: true}, {status: 524, ok: true}, {status: 530, ok: true},
    {status: 530, marker},
    {marker}, {probe}, {marker, probe}, {noProbe: true}, {badSnapshot: true},
    {probe: {state: 'online', checked_at: at}}, {probe: {}},
    {probe: {state: 'online'}}, {probe: {state: 'online', checked_at, host_off_at: at}},
    {method: 'HEAD'}, {headers: {[device]: 'a'.repeat(43)}}, {headers: {[device]: ''}},
    {rules: rules.toUpperCase()}, {policy: 'policy-10'}, {missing: true}, {revoked: true},
    {old: true}, {expires: true}, {status: 500}, {broken503: true}, {error: 'unknown'},
    ...['live_public_paused', 'live_publication_revoked', 'live_detail_unavailable',
      'live_source_unavailable', 'live_variant_unavailable'].map(error => ({error, preserved: true})),
    {method: 'HEAD', status: 503, preserved: true},
  ]) {
    time = now;
    calls = {directory: 0, metadata: 0, origin: 0, body: 0, confirm: 0};
    const label = JSON.stringify(scenario), response = await call('home', scenario.method, scenario.headers);
    const header = key => response.headers.get(key);
    assert.equal(calls.origin, 1, label);
    assert.equal(response.status, scenario.ok ? 200 : 503, label);
    if (scenario.ok) {
      assert.deepEqual(calls, {directory: 2, metadata: 2, origin: 1, body: 1, confirm: 1}, label);
      assert.equal(header('X-Live-Source'), 'visitor-content');
      assert.equal(header('X-Live-Connection'), null);
      assert.equal(header('X-Live-Edge-Error'), null);
      assert.equal(header('Date'), new Date(time).toUTCString());
      assert.equal(header(generation), id);
      assert.deepEqual(await response.json(), packet);
      continue;
    }
    assert.notEqual(header('X-Live-Source'), 'visitor-content', label);
    assert.equal(calls.body, scenario.revoked || scenario.expires ? 1 : 0, label);
    const body = scenario.method === 'HEAD' ? null : await response.json();
    if (!body) assert.equal(response.body, null);
    if (scenario.preserved) {
      assert.equal(header('X-Live-Source'), null);
      if (body) assert.equal(body.error, scenario.error);
    } else {
      const off = scenario.marker || scenario.probe === probe;
      assert.equal(header('X-Live-Connection'), off ? 'host-off' :
        scenario.status === 500 || scenario.error ? 'service' : 'unreachable', label);
      assert.equal(header('X-Live-Offline-Since'), off ? at : null);
      if (body) assert.equal(body.error, 'snapshot_metadata_only');
      if (off) assert.equal(body.host_off_basis, scenario.marker ? 'windows_poweroff' : 'external_dual_probe');
    }
  }
});

test('origin fetch forwards allowed Origin and safe Sec-Fetch-Mode for REL2 viewer wake-up', async t => {
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (!String(url).startsWith('https://mcp.wly0829.cn/')) return new Response('', {status: 404});
    seen.push(init?.headers || {});
    return Response.json({ok: true});
  });
  await call('home', 'GET', {Origin: 'https://wly0829.cn', 'Sec-Fetch-Mode': 'cors'});
  await call('home', 'GET', {Origin: 'https://evil.example', 'Sec-Fetch-Mode': 'bogus'});
  assert.equal(seen.length, 2);
  assert.equal(seen[0].Origin, 'https://wly0829.cn');
  assert.equal(seen[0]['Sec-Fetch-Mode'], 'cors');
  assert.equal(seen[1].Origin, undefined);
  assert.equal(seen[1]['Sec-Fetch-Mode'], undefined);
});

function visitorFixture(t, route, age = 0) {
  const start = Date.parse(at) + age, rules = 'd'.repeat(64);
  const generation = {id: '1'.repeat(32), at, routes: {[route]: 'f'.repeat(64)}};
  const state = {start, generation, marker: {}, reads: [], origin: () => Response.json({via: 'origin'})};
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now: start});
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const step = url === oss ? 'metadata' : isProbe(url) ? 'probe' :
      url === index ? confirming(init) ? 'confirm' : 'index' :
      url.includes('/generations/') ? 'body' : 'origin';
    state.reads.push(step);
    if (step === 'origin') state.budget = init.headers['X-Live-Origin-Budget-Ms'];
    const reply = await state.onFetch?.(step, init.signal);
    if (init.signal.aborted) throw Error('aborted');
    if (reply instanceof Response) return reply;
    if (step === 'origin') return state.origin(init);
    if (step === 'probe') return Response.json({state: 'online', checked_at: new Date().toISOString()});
    if (step === 'metadata') {
      if (state.unavailable) throw Error('no snapshot');
      return Response.json({v: 1, seq: 1, metadata_only: true, at, ...state.marker,
        publication: {policy, audience, rules}});
    }
    if (step === 'body') return Response.json({via: 'visitor'});
    const headers = {ETag: '"directory"'};
    if (step === 'confirm' && !state.renew) return new Response(null, {status: 304, headers});
    if (step === 'confirm') headers.ETag = '"renewed"';
    const listed = step === 'confirm' ? {...generation, published_at: new Date().toISOString(), ...state.renew} : generation;
    return Response.json({v: 1, policy, rules, generations: [listed]}, {headers});
  });
  return state;
}

test('a renewed directory cannot extend a carried route or admit an invalid approval time', async t => {
  const f = visitorFixture(t, 'home', 31 * 60_000), row = f.generation;
  const recent = '2026-11-17T12:30:00Z';
  row.published_at = recent;
  const via = async () => (await (await call('home')).json()).via;
  for (row.route_at of [undefined, {other: at}, {home: recent}, {home: '2026-11-17T12:30:00+00:00'},
    {home: '2026-11-17T20:30:00.000001+08:00'}]) assert.equal(await via(), 'visitor');
  for (const home of [at, null, 1, 'bad', '2026-11-17T12:30:00', '2026-11-17T20:31:01+08:00']) {
    row.route_at = {home};
    assert.equal(await via(), 'origin', String(home));
  }
  row.route_at = {home: recent};
  row.published_at = at;
  assert.equal(await via(), 'origin');
  row.published_at = recent;
  f.renew = {route_at: {home: at}};
  for (const [method, headers] of [['GET'], ['HEAD'], ['GET', {'If-None-Match': '*'}]])
    assert.equal((await call('home', method, headers)).headers.get('X-Live-Source'), null);
});

test('a 40-minute backup survives a transport retry only with a current approval and matching final check', async t => {
  const f = visitorFixture(t, 'backups', 40 * 60_000), row = f.generation;
  row.max_age_seconds = {backups: 3600};
  f.origin = () => new Response(null, {status: 502});
  const retry = () => call('backups', 'GET', {'X-Live-Origin-Sync': '1'});
  assert.deepEqual(await (await retry()).json(), {via: 'visitor'});
  row.published_at = new Date().toISOString();
  row.route_at = {backups: at};
  assert.equal((await retry()).status, 200);
  const expired = new Date(Date.now() - 3_600_000).toISOString();
  f.renew = {route_at: {backups: expired}};
  assert.equal((await retry()).status, 503);
  assert.equal(f.reads.at(-1), 'confirm');
  f.renew = false;
  row.route_at.backups = expired;
  assert.equal((await retry()).status, 503);
  assert.equal(f.reads.at(-1), 'index');

  // Body arrives first. A delayed, different publication must still veto delivery.
  row.route_at.backups = at;
  f.reads.length = 0;
  let release;
  f.onFetch = step => step === 'metadata' ? new Promise(resolve => { release = resolve; }) : undefined;
  const pending = retry();
  await new Promise(setImmediate);
  t.mock.timers.tick(1000);
  await new Promise(setImmediate);
  assert.equal(f.reads.at(-1), 'body');
  release(Response.json({v: 1, seq: 1, metadata_only: true, at, publication: {policy, audience, rules: audience}}));
  assert.equal((await pending).status, 503);
  assert.ok(!f.reads.includes('confirm'));
});

// Advance the actual abort timers and allow each resulting fetch/read to settle.
async function timedResponse(t, pending) {
  let done = false;
  const settled = () => { done = true; };
  pending.then(settled, settled);
  for (let ms = 0; ms <= 42_000; ms += 100) {
    await new Promise(setImmediate);
    if (done) return pending;
    t.mock.timers.tick(100);
  }
  assert.fail('request still pending');
}

test('visitor retries finish before the browser deadline even after slow directory and origin timeout', async t => {
  const f = visitorFixture(t, 'chats', 16 * 60_000), aborted = [];
  const request = (...args) => { f.reads.length = 0; return call(...args); };
  f.onFetch = (step, signal) => {
    if (step === 'origin') return new Promise(resolve => signal.addEventListener('abort', () => {
      aborted.push(Date.now());
      resolve();
    }));
    const ms = f.reads.includes('origin') ? {metadata: 4900, probe: 2400, index: 3000, body: 3000, confirm: 900}
      : {index: 6500};
    if (ms[step]) return new Promise(resolve => setTimeout(() =>
      resolve(ms[step] === 6500 ? new Response(null, {status: 503}) : undefined), ms[step]));
  };
  for (const sync of [false, true]) {
    const began = Date.now();
    const response = await timedResponse(t, request('chats', 'GET',
      {'X-Live-Origin-Budget-Ms': '99999', ...(sync ? {'X-Live-Origin-Sync': '1'} : {})}));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {via: 'visitor'});
    assert.deepEqual(f.reads, [...(sync ? [] : ['metadata', 'index']), 'origin', 'probe', 'metadata', 'index', 'body', 'confirm']);
    assert.ok(Date.now() - began < 26_000, 'elapsed ' + (Date.now() - began));
    const originMs = aborted.pop() - began - (sync ? 0 : 6500);
    assert.equal(originMs, sync ? 18_000 : 11_500);
    assert.equal(f.budget, String(originMs));
    for (const key of ['Access-Control-Allow-Headers', 'Access-Control-Expose-Headers', 'Vary'])
      assert.doesNotMatch(response.headers.get(key), /X-Live-Origin-Budget-Ms/i);
    t.diagnostic(`${sync ? 'sync' : 'unavailable directory'}: origin ${originMs} ms, total ${Date.now() - began} ms, HTTP ${response.status}`);
  }
  for (const [path, headers, limit, method = 'GET'] of [['chats', {'X-Cockpit-Device': 'a'.repeat(43)}, 22_000],
    ['computer/hardware', {}, 22_000], ['../../state', {}, 10_000], ['chats', {}, 22_000, 'HEAD']]) {
    const began = Date.now();
    await timedResponse(t, request(path, method, headers));
    assert.equal(aborted.pop() - began - (method === 'HEAD' ? 6500 : 0), limit, path);
    assert.equal(f.reads.includes('index'), method === 'HEAD');
  }
  for (const [delay, wait] of [[17_995, 5], [18_020, 1]]) {
    const pending = request('chats');
    await new Promise(setImmediate);
    t.mock.timers.tick(delay); // Late event loop resumes after the directory timer has fired.
    await new Promise(setImmediate);
    const began = Date.now();
    t.mock.timers.tick(wait);
    assert.equal(aborted.pop() - began, wait);
    assert.equal(f.budget, '1000');
    assert.equal((await timedResponse(t, pending)).status, 200);
  }
});

for (const route of ['chats', 'automation', 'home', 'home?view=header', 'pages/home-v1']) test(`${route} streams large JSON without buffering`, async t => {
  const f = visitorFixture(t, route);
  const json = JSON.stringify({route, text: '大'.repeat(route === 'chats' ? 1_981_970 : 367_345)});
  assert.ok(Buffer.byteLength(json) > 1024 * 1024);
  let buffered = 0;
  for (const source of ['origin', 'body']) for (const gzip of [false, true]) {
    if (route === 'pages/home-v1' && source === 'origin') continue;
    f.reads.length = 0;
    f.onFetch = step => {
      if (step !== source) return;
      // fetch has already decoded the body but kept the upstream encoding.
      const res = new Response(json, {headers: {'Content-Encoding': 'gzip', 'Content-Type': 'application/json'}});
      res.arrayBuffer = async () => { buffered++; throw RangeError('1 MB limit'); };
      return res;
    };
    const response = await call(route, 'GET', {
      ...(source === 'origin' ? {'X-Live-Origin-Sync': '1'} : {}),
      'Accept-Encoding': gzip ? 'br, gzip' : 'gzip;q=0, *',
    });
    assert.equal(buffered, 0);
    assert.equal(response.status, 200);
    assert.deepEqual(f.reads, source === 'origin' ? ['origin'] : ['metadata', 'index', 'body', 'confirm']);
    assert.match(response.headers.get('Server-Timing'), source === 'origin' ? /live_upstream_headers;/ : /live_body_headers;/);
    assert.equal(response.headers.get('Content-Encoding'), null);
    assert.equal(response.headers.get('X-Live-Compression'), 'identity-stream');
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.ok(bytes.equals(Buffer.from(json)), 'complete original JSON');
  }
});

test('visitor gzip without a header is recognized even across chunk boundaries', async t => {
  const f = visitorFixture(t, 'chats'), packed = gzipSync('[123]');
  f.onFetch = step => step === 'body' ? new Response(new ReadableStream({start(c) {
    c.enqueue(packed.subarray(0, 1));
    c.enqueue(new Uint8Array());
    c.enqueue(packed.subarray(1));
    c.close();
  }})) : undefined;
  for (const gzip of [true, false]) {
    const response = await call('chats', 'GET', gzip ? {'Accept-Encoding': 'gzip'} : {});
    assert.equal(response.headers.get('X-Live-Source'), 'visitor-content');
    assert.equal(response.headers.get('Content-Encoding'), gzip ? 'gzip' : null);
    assert.equal(response.headers.get('X-Live-Compression'), gzip ? 'gzip-stream' : 'identity-stream');
    if (gzip) assert.deepEqual(Buffer.from(await response.arrayBuffer()), packed);
    else assert.deepEqual(await response.json(), [123]);
  }
});

test('decoded JSON never starts a gzip encoder', async t => {
  visitorFixture(t, 'automation');
  const encoder = t.mock.method(globalThis, 'CompressionStream');
  const response = await call('automation', 'GET', {'Accept-Encoding': 'gzip'});
  assert.equal(encoder.mock.callCount(), 0);
  assert.equal(response.headers.get('Content-Encoding'), null);
  assert.equal(response.headers.get('X-Live-Compression'), 'identity-stream');
  assert.deepEqual(await response.json(), {via: 'visitor'});
});

test('a stalled gzip prefix is cancelled when the visitor read times out', async t => {
  const f = visitorFixture(t, 'chats');
  let cancelled = false;
  f.onFetch = step => step === 'body' ? new Response(new ReadableStream({
    start(c) { c.enqueue(Uint8Array.of(0x1f)); },
    cancel() { cancelled = true; },
  })) : undefined;
  const response = await timedResponse(t, call('chats'));
  assert.ok(cancelled);
  assert.deepEqual(f.reads, ['metadata', 'index', 'body', 'origin']);
  assert.deepEqual(await response.json(), {via: 'origin'});
});

for (const route of ['computer/charts', 'chats']) test(`failed confirmation cancels the open ${route} stream before fallback`, async t => {
  const f = visitorFixture(t, route);
  for (const status of [0, 404]) {
    let cancelled = false, signal;
    f.onFetch = (step, current) => {
      if (step === 'body') return new Response(new ReadableStream({
        start(c) { signal = current; c.enqueue(Uint8Array.of(91)); }, cancel() { cancelled = true; }
      }));
      if (step === 'confirm') { if (!status) throw TypeError('fetch failed'); return new Response(null, {status}); }
    };
    const response = await call(route, 'GET', route === 'chats' ? {'Accept-Encoding': 'gzip'} : {});
    assert.equal(response.headers.get('X-Live-Source'), null);
    assert.deepEqual(await response.json(), {via: 'origin'});
    assert.deepEqual(f.reads.slice(-2), ['confirm', 'origin']);
    assert.ok(cancelled && signal.aborted);
  }
});

test('curve first byte must arrive before committing origin headers or bypassing the visitor retry', async t => {
  const route = 'computer/charts', f = visitorFixture(t, route);
  const headers = {'X-Live-Origin-Sync': '1'};
  const upstream = {ETag: '"success"', Date: 'Tue, 17 Nov 2026 11:00:00 GMT', 'Content-Type': 'application/x-origin'};
  for (const mode of ['error', 'empty', 'no-body', 'timeout']) {
    f.origin = () => new Response(mode === 'no-body' ? null : new ReadableStream({start(c) {
      if (mode === 'error') c.error(Error('lost'));
      if (mode === 'empty') { c.enqueue(new Uint8Array()); c.close(); }
    }}), {headers: {...upstream, ...(mode === 'error' ? {'Content-Encoding': 'gzip'} : {})}});
    for (f.unavailable of [false, true]) for (const accept of [headers, {...headers, 'Accept-Encoding': 'gzip'}]) {
      const response = await timedResponse(t, call(route, 'GET', accept));
      assert.equal(response.status, f.unavailable ? 503 : 200, mode);
      assert.notEqual(response.headers.get('Date'), upstream.Date);
      assert.match(response.headers.get('Content-Type'), /^application\/json/);
      if (f.unavailable) {
        for (const key of ['ETag', 'Content-Encoding', 'X-Live-Compression']) assert.equal(response.headers.get(key), null, key);
        assert.equal((await response.json()).error, 'snapshot_unavailable');
      } else {
        assert.equal(response.headers.get('X-Live-Source'), 'visitor-content');
        assert.deepEqual(await response.json(), {via: 'visitor'});
      }
    }
  }
  let writer;
  f.origin = () => new Response(new ReadableStream({start(c) {
    writer = c;
    c.enqueue(new TextEncoder().encode('['));
  }}), {headers: upstream});
  const stream = await timedResponse(t, call(route, 'GET', headers));
  assert.equal(stream.headers.get('ETag'), upstream.ETag);
  writer.enqueue(new TextEncoder().encode('1]'));
  writer.close();
  assert.deepEqual(await stream.json(), [1]);
  const packed = gzipSync('[2]');
  f.origin = () => new Response(packed, {headers: {'Content-Encoding': 'gzip'}});
  const gzip = await call(route, 'GET', {...headers, 'Accept-Encoding': 'gzip'});
  assert.equal(gzip.headers.get('Content-Encoding'), 'gzip');
  assert.deepEqual(Buffer.from(await gzip.arrayBuffer()), packed);
  assert.deepEqual(await (await call(route, 'GET', headers)).json(), [2]);
});

test('an unverifiable Windows marker permits neither a direct visitor read nor an online retry', async t => {
  const f = visitorFixture(t, 'chats');
  const marker = {host_off_basis: 'windows_poweroff', host_off_at: at};
  const future = new Date(f.start + 1000).toISOString();
  f.origin = () => new Response(null, {status: 502});
  for (f.marker of [{...marker, at: future, host_off_at: future}, {...marker, seq: '1'}, {...marker, v: 2},
    {host_off_at: at}, {host_off_basis: 'windows_poweroff'}, {...marker, host_off_at: null}]) {
    f.reads.length = 0;
    const response = await call('chats');
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('X-Live-Connection'), 'unreachable');
    assert.equal(response.headers.get('X-Live-Offline-Since'), null);
    assert.equal((await response.json()).host_off_basis, undefined);
    assert.ok(f.reads.includes('origin'));
    assert.equal(f.reads.filter(step => step === 'index').length, 1);
  }
});

test('directory confirmation rechecks the final publication time for GET, HEAD and conditional reads', async t => {
  const f = visitorFixture(t, 'chats', 1_799_000);
  f.onFetch = step => { if (step === 'confirm') t.mock.timers.tick(2000); };
  for (const [method, headers] of [['GET', {'If-None-Match': '*'}], ['GET', {}], ['HEAD', {}]]) {
    t.mock.timers.setTime(f.start);
    const response = await call('chats', method, headers);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('X-Live-Source'), null);
    assert.equal(f.reads.at(-1), 'origin');
  }
  t.mock.timers.setTime(f.start);
  f.renew = true;
  assert.equal((await call('chats', 'GET', {'If-None-Match': '*'})).status, 304);
  t.mock.timers.setTime(Date.parse(at) + 1_799_000);
  f.renew = false;
  f.origin = () => new Response(null, {status: 502});
  assert.equal((await call('chats', 'GET', {'X-Live-Origin-Sync': '1'})).status, 503);
  assert.equal(f.reads.at(-1), 'confirm');
});

test('X-Live-Origin-Sync bypasses initial OSS visitor content without leaking upstream and preserves offline fallback', async t => {
  const now = Date.parse(at) + 1_000;
  const id = '1'.repeat(32), file = 'f'.repeat(64), rules = 'b'.repeat(64);
  const syncHeader = 'X-Live-Origin-Sync';
  t.mock.method(Date, 'now', () => now);
  let originStatus = 200, hostOff = false;
  const calls = {directory: 0, metadata: 0, body: 0, origin: 0, upstreamHeaders: [], upstreamUrls: []};
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url === oss) {
      calls.metadata++;
      return Response.json({v: 1, seq: 2, metadata_only: true, at,
        ...(hostOff ? {host_off_at: at, host_off_basis: 'windows_poweroff'} : {}),
        publication: {policy, audience, rules}});
    }
    if (isProbe(url)) return Response.json({state: 'online', checked_at: new Date(now).toISOString()});
    if (url === index) {
      calls.directory++;
      if (init.headers['If-None-Match'] === '"dir"') return new Response(null, {status: 304, headers: {ETag: '"dir"'}});
      return Response.json({v: 1, policy, rules, generations: [{id, at, published_at: at, routes: {
        ledger: file, 'pages/home-v1': file,
      }}]}, {headers: {ETag: '"dir"'}});
    }
    if (String(url).includes('/visitor-content/generations/')) {
      calls.body++;
      return Response.json({viewer: {kind: 'public'}, data: {via: 'oss', at}});
    }
    calls.origin++;
    calls.upstreamHeaders.push(init?.headers || {});
    calls.upstreamUrls.push(String(url));
    if (originStatus !== 200) return new Response('bad gateway', {status: originStatus});
    return Response.json({viewer: {kind: 'public'}, data: {via: 'origin', at: '2026-11-17T12:00:01.000Z'}});
  });

  // Preflight exposes X-Live-Origin-Sync in Allow-Headers and Vary.
  const pre = await call('ledger', 'OPTIONS', {Origin: 'https://wly0829.cn', 'Access-Control-Request-Headers': 'x-live-origin-sync'});
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('Access-Control-Allow-Headers'), /\bX-Live-Origin-Sync\b/);
  assert.match(pre.headers.get('Vary'), /\bX-Live-Origin-Sync\b/);

  // Explicit X-Live-Origin-Sync: 1 skips initial OSS visitorReadout and does not forward the header upstream.
  const synced = await call('ledger?view=closed', 'GET', {Origin: 'https://wly0829.cn', [syncHeader]: '1'});
  assert.equal(synced.status, 200);
  assert.equal(synced.headers.get('X-Live-Source'), null);
  assert.match(synced.headers.get('Vary'), /\bX-Live-Origin-Sync\b/);
  assert.deepEqual((await synced.json()).data, {via: 'origin', at: '2026-11-17T12:00:01.000Z'});
  assert.deepEqual([calls.directory, calls.metadata, calls.body, calls.origin], [0, 0, 0, 1]);
  assert.equal(calls.upstreamHeaders[0][syncHeader], undefined);
  assert.equal(calls.upstreamHeaders[0][syncHeader.toLowerCase()], undefined);
  assert.equal(calls.upstreamUrls[0], 'https://mcp.wly0829.cn/computer-access/live/v1/ledger?view=closed');

  // Non-'1' value keeps normal OSS visitorReadout behavior.
  const normal = await call('ledger', 'GET', {[syncHeader]: '0'});
  assert.equal(normal.status, 200);
  assert.equal(normal.headers.get('X-Live-Source'), 'visitor-content');
  assert.equal(calls.origin, 1);

  // homePack stays strict when X-Live-Origin-Sync is present.
  for (const value of ['1', '0']) {
    const pack = await call('pages/home-v1', 'GET', {[syncHeader]: value});
    assert.equal(pack.status, 404);
    assert.equal((await pack.json()).error, 'live_missing');
  }
  assert.equal(calls.origin, 1);

  // When origin is down while host is confirmed online, restart-bridge OSS fallback still works.
  originStatus = 502;
  const bridged = await call('ledger', 'GET', {[syncHeader]: '1'});
  assert.equal(bridged.status, 200);
  assert.equal(bridged.headers.get('X-Live-Source'), 'visitor-content');
  assert.equal((await bridged.json()).data.via, 'oss');

  // When host is confirmed offline, offline fallback still reports host-off.
  hostOff = true;
  const off = await call('ledger', 'GET', {[syncHeader]: '1'});
  assert.equal(off.status, 503);
  assert.equal(off.headers.get('X-Live-Connection'), 'host-off');
  assert.equal(off.headers.get('X-Live-Offline-Since'), at);
});
