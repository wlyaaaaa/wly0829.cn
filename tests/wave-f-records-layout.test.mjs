import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { harness, src } from './live-client-harness.mjs';

const flush = () => new Promise(setImmediate);
const at = '2026-12-28T15:59:00Z', now = '2026-12-28T16:01:00Z';
const id = 'a'.repeat(32), policy = 'policy-11', rules = 'b'.repeat(64), audience = 'c'.repeat(64);
const json = value => Response.json(value, { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
const pc = 'projects/pcconfig/records', phone = 'projects/phone-collector/records';

function offlinePage(page, data) {
  const { live, env } = harness(page, true), seen = new Map(), files = new Map(), routes = {}, requests = [];
  for (const [key, body] of Object.entries(data)) {
    const file = (files.size + 1).toString(16).padStart(64, '0');
    routes[key] = file;
    files.set(file, body);
  }
  let hang = false;
  env.fetch = async (url, init) => {
    requests.push(url);
    if (!url.includes('.oss.')) return hang ? new Promise(() => {}) : new Response(null, { status: 429 });
    assert.equal(init.credentials, 'omit');
    assert.ok(!init.headers?.['X-Cockpit-Device']);
    if (url.endsWith('/index.json')) return json({ v: 1, policy, rules, offline_generation: id, generations: [{ id, at, routes }] });
    if (url.endsWith('/fallback.json')) return json({ v: 1, seq: 1, at, metadata_only: true, publication: { policy, rules, audience } });
    const body = files.get(url.match(/([a-f0-9]{64})\.json\.gz$/)?.[1]);
    return json({ v: 1, seq: 1, at, now, viewer: { kind: 'public', device: 'none' }, data: body, link: { state: 'online' } });
  };
  function watch(key) {
    const [path, query] = key.split('?');
    return live.watch(path, query, { data: d => seen.set(key, d) });
  }
  return { live, env, watch, seen, routes, requests, hang: () => { hang = true; } };
}

test('断网只拼接当代同一分组的连续记录，撤下一页就截断，主表和其他组照常显示', async () => {
  for (const [page, section, other] of [['environment/', 'software', 'runtimes'], ['startup/', 'startup_summary', 'startup_own']]) {
    const main = pc + '?section=' + section, next = pc + '?cursor=50&section=' + section, extra = pc + '?section=' + other;
    const p = offlinePage(page, {
      [main]: { items: [1], next: '50' }, [next]: { items: [2], next: '100' },
      [pc + '?cursor=100&section=' + section]: { items: [3], next: null }, [extra]: { items: [4] },
      [pc + '?limit=50&section=' + section]: { items: ['wrong'] }, 'projects/pcconfig': { title: 'detail' }
    });
    p.watch(main);
    p.watch('projects/pcconfig');
    p.watch(pc + '?limit=50&section=' + section);
    await flush();
    assert.deepEqual([...p.seen.get(main).items], [1, 2, 3]);
    assert.equal(p.seen.get(main).next, null);
    assert.equal(p.requests.filter(url => url.endsWith('.json.gz')).length, 3);
    const page2 = await p.live.get(pc, { section, cursor: 50 });
    assert.deepEqual([...page2.data.items], [2]);
    assert.equal(page2.meta.source, 'fallback');
    p.hang();
    p.watch(extra);
    await flush();
    assert.deepEqual([...p.seen.get(extra).items], [4]);
    delete p.routes[next];
    p.watch(pc + '?section=startup_changes');
    await flush();
    assert.deepEqual([...p.seen.get(main).items], [1]);
    assert.deepEqual([...p.seen.get(extra).items], [4]);
  }
});

test('手机断网后才点开 30 天也立即取数，明细撤回不清手机主卡', async () => {
  const key = phone + '?section=traffic_days30';
  const p = offlinePage('phone/', { phone: { tag: '手机' }, [key]: { items: [30] } });
  p.watch('phone');
  await flush();
  p.hang();
  p.watch(key);
  await flush();
  assert.deepEqual([...p.seen.get(key).items], [30]);
  delete p.routes[key];
  p.watch('phone/charts?group=usage&range=7d');
  await flush();
  assert.equal(p.seen.get(key), null);
  assert.equal(p.seen.get('phone').tag, '手机');
});

test('私人项目、额外参数和非摘录日期不查公开目录', async () => {
  for (const [page, key] of [['records/?project=private', 'projects/private/records?section=software'],
    ['environment/', pc + '?section=software&section=software'], ['environment/', pc + '?section=other'],
    ['phone/', phone + '?limit=1&section=traffic_days30'], ['automation/', 'automation/runs?category=translator&date=2026-12-28']]) {
    const p = offlinePage(page, { [key]: { items: [1] } });
    p.watch(key);
    await flush();
    assert.ok(!p.requests.some(url => url.includes('.oss.')), key);
  }
});

test('摘一句按主表的北京日改订阅，恢复后按校时查今天', async () => {
  const p = offlinePage('automation/', { 'automation?view=summary': { at, categories: [] },
    'automation/runs?category=excerpt&date=2026-12-28': { total: 6 } });
  const { window } = p.env;
  window.Live.clock = () => now;
  window.LiveTape = { dayKey: at => new Date(Date.parse(at) + 28800000).toISOString().slice(0, 10),
    viewerOf: s => s.viewer.kind, known: Number.isFinite, int: String };
  window.AutomationPresentation = { onDayChange() {}, retrying: () => true };
  vm.runInNewContext(src('automation/runs'), { window, queueMicrotask });
  p.watch('automation?view=summary');
  const text = window.AutomationRuns.watchDates(() => {}, { excerpt: true });
  await flush();
  assert.equal(text('public'), '2026-12-28 摘了 6 句');
  assert.ok(p.requests.some(url => url.includes('date=2026-12-29')));
  assert.ok(p.requests.some(url => url.includes('date=2026-12-28')));
  const restored = [];
  p.env.fetch = async url => {
    restored.push(url);
    return json({ v: 1, seq: 2, at: now, now, viewer: { kind: 'owner', device: 'ok' }, link: { state: 'online' },
      data: url.includes('date=') ? { total: 3 } : { at: now, categories: [] } });
  };
  await p.live.refreshPath('automation?view=summary', true);
  await flush();
  assert.ok(restored.some(url => url.includes('date=2026-12-29')));
  assert.equal(text('owner'), '今天摘了 3 句');
});

test('跨日时间标签随标线按自身宽度平移，整条轨道的首尾都能放下', () => {
  const window = { LiveUI: { esc: String, cutoffStamp: () => '2026-12-28 23:59' } };
  vm.runInNewContext(src('batch-home').replace('window.LiveBatchHome = {', 'window.LiveBatchHome = { timebar,'), { window });
  for (const width of [180, 300, 500]) for (const hour of ['00', '05', '12', '19', '23']) {
    const html = window.LiveBatchHome.timebar([], '2026-12-28T' + hour + ':59:00+08:00', String, '', true, width);
    const [, x, translate] = html.match(/left:([\d.]+)%"><small style="translate:-([\d.]+)% 0">当时 2026-12-28 23:59/);
    const left = (width * x - 145 * translate) / 100;
    assert.ok(left >= 0 && left + 145 <= width);
  }
});
