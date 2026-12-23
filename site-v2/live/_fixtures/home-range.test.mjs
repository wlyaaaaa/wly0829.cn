import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
function section(file, from, to) {
  const text = source(file), start = text.indexOf(from), end = text.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return text.slice(start, end);
}
const noop = () => {};
test('restart uses the live owner list, ignores late public replies and clears on expiry or disconnect', async () => {
  let finish, calls = 0, now = Date.now(), expire;
  const host = { isConnected: true, classList: { contains: () => true }, querySelector: noop };
  const window = {
    Live: { offline: () => false, restartReading: () => { calls++; return new Promise(resolve => { finish = resolve; }); } },
    LiveUI: { html: (el, value) => el.content = value, fieldHtml: x => x, visitorLabel: () => '',
      visitorWholeHidden: () => false, visitorPrivateTag: x => x, archiveStamp: x => x, esc: x => x, isStale: () => false },
  };
  vm.runInNewContext(source('_lib/live-restart.js'), { window, document: { addEventListener: noop },
    clearTimeout: noop, setTimeout: fn => { expire = fn; }, Date: { now: () => now, parse: Date.parse } });
  const impact = { at: '12:00', q: 'ok', count: 1, items: [{ name: '完整任务' }], valid_until: (now + 60000) / 1000 };
  const guest = { impact: { ...impact, items: [] }, until: now + 60000 };
  const show = (kind, archive = false) => window.showRestart(host, noop, archive, kind, impact);
  show('public');
  assert.doesNotMatch(host.content, /完整任务/);
  show('owner');
  finish(guest);
  await new Promise(setImmediate);
  window.showRestart.refresh(true);
  assert.equal(calls, 1);
  assert.match(host.content, /完整任务/);
  show('public');
  assert.doesNotMatch(host.content, /完整任务/);
  finish(guest);
  await new Promise(setImmediate);
  assert.match(host.content, /1 项工作名称仅本人可见/);
  show('owner', true);
  assert.match(host.content, /暂无实时状态/);
  show('owner');
  window.showRestart.clear(true);
  host.content = '';
  expire();
  assert.equal(host.content, '');
  show('owner');
  now += 60001;
  expire();
  assert.match(host.content, /暂无实时状态/);
});

for (const key of ['artifacts', 'changes']) test(key + ': one click crosses a new snapshot without skipping or duplicating rows', async () => {
  const meta = { viewer: { kind: 'owner' }, source: 'net', status: 200 };
  const ranged = { [key]: {} }, pick = { [key]: 'all' }, draws = [], requests = [];
  let listener, batch = 1;
  const read = (cursor = 0) => {
    const items = Array.from({ length: 200 }, (_, i) => 1000 + batch - cursor - i);
    return { meta, viewer: meta.viewer, refreshParts: [], data: { items, at: batch, range: 'all',
      groups: [{ items: [-1] }], next: cursor >= 800 ? null : String(+cursor + 200) } };
  };
  const Live = { watch: (_, query, callbacks) => { listener = callbacks; }, async get(_, { cursor }) {
    requests.push(cursor);
    const state = read(cursor);
    if (cursor == null) listener.link(state);
    return state;
  } };
  const U = vm.runInNewContext(section('_lib/live-ui.js', 'const listAudience =', 'function refreshList(') +
    '({ listAudience, refillList })');
  Object.assign(U, { waitBusy: noop, anchor: fn => fn(), fieldText: noop });
  const api = vm.runInNewContext(section('projects/page.js', 'const incompleteGroup =', 'function drawRange(') +
    section('projects/page.js', 'const pageWord =', 'function drawUnpushed(') +
    '({ watchRange, moreRange, rangeReads })', { window: { Live }, U, pick, ranged, viewer: 'owner', frozenOnly: false,
      restrictedRead: () => false, changeAt: d => d?.at, isStale: () => false, missingReading: () => '缺读',
      reveals: { artcards: new Map() }, MORE: { artcards: 6 }, groupsShown: 0, GROUPS: { more: 4 },
      drawRange: () => draws.push(ranged[key].all?.pageGap || ranged[key].all?.state) });
  api.watchRange(key);
  listener.link(read());
  await api.rangeReads[key].paint;
  for (let page = 0; page < 3; page++) await api.moreRange(key, {});
  batch++;
  await api.moreRange(key, {});
  assert.deepEqual(requests, ['200', '400', '600', '800', undefined, '200', '400', '600', '800']);
  const result = ranged[key].all;
  assert.ok(draws.every(d => d === 'ok'));
  assert.equal(result.next, null);
  assert.equal(result.data.groups, null);
  assert.deepEqual([...result.rows], Array.from({ length: 1000 }, (_, i) => 1002 - i));
  result.next = '1000';
  Live.get = async () => ({ ...read(1000), meta: { ...meta, viewer: { kind: 'public' } } });
  await api.moreRange(key, {});
  assert.match(result.pageGap, /缺读/);
  assert.equal(result.rows.length, 1000);
});

test('home CPU and top programs move together through preview, updates, retention and revocation', () => {
  const at = second => new Date(1700000000000 + second * 1000).toISOString();
  const pair = i => ({ value: i, at: at(i), top: [{ name: 'app' + i, value: i, at: at(i) }] });
  const card = i => ({ metrics: [{ id: 'cpu', value: i, at: at(i) }], apps_now: { cpu: pair(i).top } });
  const Live = { clock: () => at(30), mergeHardware: vm.runInNewContext('(' +
    section('_lib/live-client.js', 'function mergeHardware(', '// 页面上调 Live.refresh') + ')') };
  const base = card(1);
  const api = vm.runInNewContext(section('l1.js', 'const computerSampleAt =', 'const keepComputerWords =') +
    section('l1.js', 'function mergeHomeHardware(', "window.Live.watch('computer/hardware'") +
    'mainHardware = { metrics: base.metrics, cpuTop: base.apps_now.cpu }; ({mergeHomeHardware, preserveComputerSamples, cpuPair})',
    { base, window: { Live }, blockAt: x => x?.source_at || x?.at, timed: x => Number.isFinite(Date.parse(x)),
      viewerKind: () => 'owner', oldReading: () => false, lastState: {}, homeVisitorAt: null });
  const current = card(1);
  const apply = (home_cpu, stage) => api.mergeHomeHardware(current, { meta: { status: 200 },
    data: { metrics: [{ id: 'cpu', value: 99, at: at(25), q: 'ok' }], home_cpu } }, stage);
  const check = (d, i) => {
    assert.equal(d.metrics[0].value, i);
    assert.equal(d.apps_now.cpu[0].name, 'app' + i);
    assert.ok(api.cpuPair(d.metrics[0], d.apps_now.cpu));
  };
  apply(pair(2), 'preview');
  check(current, 2);
  apply(pair(5), 'first');
  apply(undefined);
  apply({ ...pair(9), top: pair(8).top });
  apply(pair(3));
  check(current, 5);
  const unpaired = card(10);
  unpaired.apps_now.cpu = pair(6).top;
  assert.equal(api.cpuPair(unpaired.metrics[0], unpaired.apps_now.cpu), false);
  api.preserveComputerSamples(unpaired, current);
  check(unpaired, 5);
  api.mergeHomeHardware(current, { meta: { withdrawn: true } });
  check(current, 1);
  current.metrics = card(20).metrics;
  apply(pair(7), 'preview');
  check(current, 7);
  current.metrics = [];
  apply(pair(11));
  check(current, 11);
});
