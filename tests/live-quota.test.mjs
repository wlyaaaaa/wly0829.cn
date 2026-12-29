import test from 'node:test';
import assert from 'node:assert/strict';
import { harness, src } from './live-client-harness.mjs';

const host = 'wly0829.cn', base = 'https://live.wly0829.cn/';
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
        if (url.startsWith(base)) {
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
      if (!opaque) { assert.match(shown.conn.say, /访问已达上限/); assert.ok(waits.includes(30000)); }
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
  env.setTimeout = (fn, ms) => { if (ms === 1250) hedge = fn; if (ms === 16) queueMicrotask(fn); return 1; };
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

test('429 retries a cursor and a bounded detail, and puts the root screen in history mode', async () => {
  for (const cursor of [false, true]) {
    const { live, env } = harness('item/', true);
    let n = 0;
    env.setTimeout = (fn, ms) => { if ([2000, 5000].includes(ms)) queueMicrotask(fn); return 1; };
    env.fetch = async url => !url.startsWith(base) ? Response.json({})
      : ++n === 1 ? quota() : Response.json(reading(new Date().toISOString(), true));
    if (!cursor) live.watch('items/demo', null, { retrying() {} });
    const result = await live.get(cursor ? 'items/closed' : 'items/demo', cursor ? { cursor: '50' } : null);
    assert.equal(result.meta.status, 200);
    assert.equal(n, 2);
  }
  const { live, env } = harness('../', true);
  env.fetch = async url => url.startsWith(base) ? quota() : Response.json({ v: 1, group: 'screen',
    state: 'ready', generation: id, rules }, clock());
  const state = await live.get('screen');
  assert.ok(state.offline && !state.hostOff);
  assert.equal((await live.screenHistory()).emptyToday, true);
});
