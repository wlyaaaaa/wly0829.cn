import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, src } from './live-client-harness.mjs';

const host = 'wly0829.cn', base = 'https://live.wly0829.cn/', direct = 'https://mcp.wly0829.cn/';
const policy = 'policy-11', rules = 'a'.repeat(64), audience = 'b'.repeat(64), id = 'c'.repeat(32), file = 'd'.repeat(64);
const quota = () => new Response('<html>Edge function quota exceeded</html>', { status: 429, headers: { 'Content-Type': 'text/html' } });
const flush = () => new Promise(setImmediate);
const clock = () => ({ headers: { Date: new Date().toUTCString(), 'Cache-Control': 'no-store' } });
const reading = (at, owner = false) => ({ v: 1, seq: 1, at, link: { state: 'online' }, data: { at },
  viewer: owner ? { kind: 'owner', device: 'ok' } : { kind: 'public', device: 'none' } });
function directory(path, at, approved = true) {
  return Response.json({ v: 1, policy, rules, direct_read: true, offline_generation: approved ? id : null,
    generations: [{ id, at, routes: { [path]: file } }] }, clock());
}
const proof = at => Response.json({ v: 1, seq: 1, metadata_only: true, at, publication: { policy, rules, audience } });

test('429 HTML and opaque CORS failures use only approved public data and recover the original identity', async () => {
  const at = new Date(Date.now() - 65 * 60_000).toISOString();
  for (const [page, path] of [['', 'home'], ['backups/', 'backups'], ['ledger/', 'ledger'], ['backup/', 'backups'],
    ['computer/', 'computer'], ['storage/', 'computer/storage'], ['laptop/', 'computer'], ['apps/', 'computer/apps'],
    ['tasks/', 'tasks?scope=scheduled'], ['traffic/', 'computer/traffic?days=1'], ['phone/', 'phone'],
    ['phone/apps/', 'phone/apps'], ['power/', 'computer/power'], ['notifications/', 'notifications/deliveries']]) {
    for (const owner of [false, true]) for (const opaque of [false, true]) {
      const { live, env } = harness(page, owner, undefined, host);
      let shown, recovered = false, approved = true, leaked = false;
      const waits = [];
      env.setTimeout = (fn, ms) => { waits.push(ms); return 1; };
      env.fetch = async (url, init) => {
        if (url.startsWith('/release-identity')) return Response.json({});
        if (url.startsWith(owner ? direct : base)) {
          if (recovered) return Response.json(reading(new Date().toISOString(), owner));
          if (opaque) throw new TypeError('Failed to fetch');
          return quota();
        }
        leaked ||= !!init.headers?.['X-Cockpit-Device'] || init.credentials !== 'omit';
        if (url.endsWith('/index.json')) return directory(path, at, approved);
        if (url.endsWith('/fallback.json')) return proof(at);
        return Response.json(reading(at));
      };
      const [resource, query] = path.split('?');
      live.watch(resource, query, { link: s => shown = s });
      await flush();
      assert.equal(shown.data?.at, at, page);
      assert.equal(shown.viewer.kind, 'public');
      assert.equal(shown.meta.source, 'fallback');
      assert.equal(leaked, false);
      assert.match(shown.conn.say, /公开备用/);
      if (!opaque) { assert.match(shown.conn.say, /访问已达上限/); assert.ok(waits.includes(60000)); }
      await live.refreshPath(path, true); await flush();
      assert.equal(shown.data?.at, at, 'a second failure must not clear the approved backup');
      assert.equal(shown.viewer.kind, 'public');
      approved = false;
      await live.refreshPath(path, true); await flush();
      assert.equal(shown.data, null);
      recovered = true;
      await live.refreshPath(path, true); await flush();
      assert.equal(shown.offline, false);
      assert.equal(shown.viewer.kind, owner ? 'owner' : 'public');
    }
  }
});

test('paired public view retains a slow first directory even when the parallel edge returns 429', async () => {
  const script = 'window.sessionStorage = { getItem: () => "public" };\n' + src('_lib/live-client');
  const { live, env } = harness('backups/', true, script, host);
  const at = new Date(Date.now() - 5000).toISOString(), pending = Promise.withResolvers();
  let hedge, shown, requests = 0, sent;
  env.setTimeout = (fn, ms) => { if (ms === 2800) hedge = fn; if (ms === 16) queueMicrotask(fn); return 1; };
  env.fetch = async (url, init) => {
    if (url.startsWith(base)) { requests++; sent = init.headers; return quota(); }
    if (url.endsWith('/index.json')) { await pending.promise; return directory('backups', at, false); }
    if (url.endsWith('/fallback.json')) return proof(at);
    return Response.json(reading(at));
  };
  live.watch('backups', null, { link: state => shown = state });
  hedge(); await flush(); pending.resolve(); await flush();
  assert.equal(requests, 1);
  assert.equal(sent['X-Cockpit-Device'], undefined);
  assert.equal(shown.data.at, at);
  assert.equal(shown.offline, false);
});

test('同页不同明细共享冷却，上海直读和手动刷新不等边缘，取消与上海不可达不算限流', async () => {
  for (const mode of ['429', 'timeout', 'abort', 'body', 'cancel', 'no-oss']) {
    const { live, env } = harness('project/?id=demo', false, undefined, host);
    let calls = 0, controller, recover = false, probes = 0;
    const at = new Date(Date.now() - 5000).toISOString();
    env.setTimeout = (fn, ms) => { if (ms === 16) queueMicrotask(fn); return 1; };
    env.AbortSignal = { timeout: ms => ms > 20000 ? (controller = new AbortController()).signal : AbortSignal.timeout(ms) };
    env.fetch = async url => {
      if (url.endsWith('/fallback.json')) { probes++; return !recover && mode === 'no-oss' ? new Response(null, { status: 503 }) : proof(at); }
      if (url.endsWith('/index.json')) return directory('backups', at);
      if (!url.startsWith(base)) return Response.json(reading(at));
      calls++;
      if (recover) return Response.json(reading(at));
      if (mode === '429') return quota();
      const error = new DOMException('network', mode === 'timeout' ? 'TimeoutError' : 'AbortError');
      if (mode === 'body') return new Response(new ReadableStream({ start(stream) { stream.error(error); } }));
      if (mode === 'timeout' || mode === 'cancel') controller.abort(error);
      throw error;
    };
    live.watch('projects/demo', null, {});
    await flush();
    await live.get('projects/second');
    await flush();
    assert.equal(probes, ['timeout', 'abort', 'body', 'no-oss'].includes(mode) ? 1 : 0, mode);
    recover = true;
    await live.get('projects/third');
    assert.equal(calls, mode === '429' ? 1 : ['cancel', 'no-oss'].includes(mode) ? 3 : 2, mode);
    const before = calls;
    assert.equal((await live.get('backups')).data.at, at);
    assert.equal(calls, before);
    assert.equal((await live.refresh(false, true)).ok, true);
    assert.equal(calls, before + 1);
    assert.equal(live.rateLimited(), false);
  }
});

test('429 retries a cursor and a bounded detail, and puts the root screen in history mode', async () => {
  for (const cursor of [false, true]) {
    const { live, env } = harness('item/', true);
    // The bounded retry subtracts elapsed time before scheduling. Hold the clock still for the exact delay.
    const now = Date.now();
    env.Date = class extends Date { static now() { return now; } };
    let n = 0;
    env.setTimeout = (fn, ms) => { if (ms === 60000) queueMicrotask(fn); return 1; };
    env.fetch = async url => !url.startsWith(direct) ? Response.json({})
      : ++n === 1 ? quota() : Response.json(reading(new Date().toISOString(), true));
    if (!cursor) live.watch('items/demo', null, { retrying() {} });
    const result = await live.get(cursor ? 'items/closed' : 'items/demo', cursor ? { cursor: '50' } : null);
    assert.equal(result.meta.status, 200);
    assert.equal(n, 2);
  }
  const { live, env } = harness('../', true);
  env.fetch = async url => url.startsWith(direct) ? quota() : Response.json({ v: 1, group: 'screen',
    state: 'ready', generation: id, rules }, clock());
  const state = await live.get('screen');
  assert.ok(state.offline && !state.hostOff);
  assert.equal((await live.screenHistory()).emptyToday, true);
});

test('connect and access treat 408 and 429 as unavailable, and manual refresh bypasses backoff', async () => {
  for (const [page, path] of [['../mcp/', 'connect'], ['../computer-access/', 'access']]) for (const status of [408, 429]) {
    const { live, env } = harness(page, true);
    let calls = 0, shown;
    const waits = [];
    env.setTimeout = (fn, ms) => { waits.push(ms); return 1; };
    env.fetch = async url => !url.startsWith(direct) ? Response.json({}) : ++calls > 1
      ? Response.json(reading(new Date().toISOString(), true)) : status === 429 ? quota() : new Response(null, { status });
    live.watch(path, null, { link: state => shown = state });
    await flush();
    assert.equal(shown.meta.status, status);
    assert.equal(shown.offline, true);
    if (status === 429) {
      assert.ok(waits.includes(60000));
      await live.refresh(true);
      await live.refresh();
      assert.equal(calls, 1);
    }
    await live.refresh(false, true);
    assert.equal(calls, 2);
    assert.equal(shown.offline, false);
  }
});

test('a timed-out cursor retries, and a filtered 503 never substitutes the unfiltered cloud list', async () => {
  const {live, env} = harness('items/?project=agents', true);
  let calls = 0;
  const waits = [];
  env.setTimeout = (fn, ms) => { if ([2000, 5000].includes(ms)) { waits.push(ms); queueMicrotask(fn); } return 1; };
  env.fetch = async () => ++calls <= 2 ? new Response(null, {status: 408}) : Response.json(reading(new Date().toISOString(), true));
  assert.equal((await live.get('items/closed', {cursor: '50'})).meta.status, 200);
  assert.equal(calls, 3);
  assert.deepEqual(waits, [2000, 5000]);
  const filtered = harness('tasks/?project=agents', true);
  const urls = [];
  filtered.env.fetch = async url => { urls.push(url); return new Response(null, {status: 503}); };
  const state = await filtered.live.get('tasks', {project: 'agents'});
  assert.equal(state.meta.status, 503);
  assert.equal(state.data, null);
  assert.equal(state.readFailed, true);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /tasks\?project=agents/);
});

test('408 ignores an unconfirmed online response and retains an approved backup during a directory timeout', async () => {
  const timeout = () => Response.json({text: 'timed out', link: {state: 'online'}}, {status: 408});
  const filtered = harness('items/?project=agents', true);
  filtered.env.fetch = async () => timeout();
  const failed = await filtered.live.get('items', {project: 'agents'});
  assert.equal(failed.text, '正在重试');
  assert.notEqual(failed.link.state, 'online');
  const {live, env} = harness('backups/', true);
  const at = new Date(Date.now() - 65 * 60_000).toISOString();
  let shown, unavailable = false;
  env.fetch = async url => {
    if (url.startsWith(direct)) return timeout();
    if (url.endsWith('/index.json')) return unavailable ? timeout() : directory('backups', at);
    if (url.endsWith('/fallback.json')) return proof(at);
    return Response.json(reading(at));
  };
  live.watch('backups', null, {link: state => shown = state});
  await flush();
  assert.equal(shown.meta.source, 'fallback');
  unavailable = true;
  await live.refreshPath('backups', true); await flush();
  assert.equal(shown.data?.at, at);
  assert.equal(shown.viewer.kind, 'public');
});

test('ordinary and embedded tabs pause after 15 idle minutes and resume without duplicate polls', async () => {
  for (const embedded of [true, false]) {
    const setup = `globalThis.navigator = {userAgent: "${embedded ? 'Chrome/134 Antigravity/1' : 'Chrome/134'}"};
      document.hidden = false; document.events = {};
      document.addEventListener = (type, fn) => { document.events[type] = fn; };`;
    const {live, env} = harness('', true, setup + src('_lib/live-client'));
    let now = Date.now(), calls = 0, tick;
    env.Date = class extends Date { static now() { return now; } };
    env.setInterval = fn => { assert.ok(!tick); return tick = fn; };
    env.clearInterval = () => { tick = null; };
    env.fetch = async url => {
      if (url.startsWith(direct)) calls++;
      return Response.json(reading(new Date(now).toISOString(), true));
    };
    live.watch('computer/hardware', null, {});
    await flush();
    assert.equal(calls, 1);
    now += 899000; tick(); await flush();
    assert.equal(calls, 2);
    env.document.events.scroll();
    now += 899000; tick(); await flush();
    assert.equal(calls, 3);
    for (const event of ['wheel', 'keydown', 'pointerdown', 'pointermove', 'touchstart', 'scroll', 'manual']) {
      const before = calls;
      now += 900000; tick(); await flush();
      assert.equal(tick, null);
      assert.equal(calls, before);
      if (event === 'manual') await live.refresh(false, true);
      else env.document.events[event]();
      await flush();
      assert.equal(calls, before + 1);
      now += 5000; tick(); await flush();
      assert.equal(calls, before + 2);
    }
  }
});
