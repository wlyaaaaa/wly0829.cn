import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../site-v2/live/_lib/live-client.js', import.meta.url), 'utf8');
test('首页主读数先到即可撤下缓存时间，副卡先到不能替首页报新', () => {
  const at = new Date().toISOString(), old = new Date(Date.now() - 3600000).toISOString();
  const card = resource => ({ resource, at, data: {}, listeners: new Set([1]), token: 'sample', readId: 1 });
  const env = { previousDb: Promise.resolve(null), previousEpoch: 1, previousRows: new Map(), previousMain: 'home',
    liveRoute: '/live', lastHiddenRead: 0, lifetime: 86400000, window: {}, previousAt: old, setPreviousAt(v) { env.previousAt = v; },
    recordKey: e => e.resource, readingAt: e => e.at, displayCopy: (_, d) => d };
  const keep = runInNewContext(source.slice(source.indexOf('function keepReading('),
    source.indexOf('if (fixture === null && (publicView')) + 'keepReading', env);
  const viewer = { kind: 'owner', device: 'ok' };
  keep(card('tasks'), viewer);
  keep({ ...card('home'), warming: true }, viewer);
  assert.equal(env.previousAt, old);
  env.previousRows.set('tasks', { at: old });
  keep(card('home'), viewer);
  assert.equal(env.previousAt, null);
});
for (const [page, resource, query] of [['items','items'], ['automation','automation',{view:'summary'}],
  ['projects','home',{view:'header'}], ['records','projects/sample/records',{section:'days'}], ['','home']]) {
  test('late reading /live/' + page, async () => {
    const window = {}, document = {addEventListener() {}}, newer = '2026-12-16T15:01:00+08:00', older = '2026-12-16T14:01:00+08:00';
    let send, state, seq = 0;
    runInNewContext(source, {window, document, location: new URL('https://example.test/live/' + (page ? page + '/' : '') + '?section=days'),
      performance, URLSearchParams, Date, Intl, AbortSignal, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1,
      fetch: url => url.startsWith('/release-identity') ? Promise.resolve(Response.json({})) : new Promise(ok => send = ok)});
    const {Live} = window;
    Live.watch(resource, query, {phase(s) {state = s;}});
    async function deliver(at, manual = false, extra = {}, viewer = {kind:'public',device:'none'}) {
      const done = seq ? Live.refresh(false, manual) : Live.get(resource, query);
      const data = {at, projects:{at}, categories:[{id:'test',last_result:{at}}], items:[{at}], ...extra};
      send(Response.json({at:newer, now:newer, seq:++seq, rev:String(seq), viewer,data}));
      await done;
    }
    await deliver(newer);
    await deliver(older);
    assert.equal(Date.parse(state.conn.primaryAt || state.readingAt), Date.parse(newer));
    assert.equal(state.data.items[0].at, newer);
    await deliver(newer, false, {categories:[{id:'test',last_result:{at:older}}]});
    assert.equal(state.data.categories[0].last_result.at, newer);
    await deliver(older, true);
    assert.equal(state.data.items[0].at, older);
    if (!page) assert.equal(Date.parse(state.readingAt), Date.parse(newer));
    await deliver(newer);
    await deliver(older, false, {visibility:'owner'});
    assert.equal(state.data.visibility, 'owner');
    await deliver(newer, false, {}, {kind:'owner',device:'ok'});
    await deliver(older, false, {}, {kind:'public',device:'invalid'});
    assert.equal(state.data.items[0].at, older);
    const revoked = Live.refresh(false); send(Response.json({error:'live_missing'}, {status:410}));
    await revoked;
    assert.equal(state.data, null);
  });
}
