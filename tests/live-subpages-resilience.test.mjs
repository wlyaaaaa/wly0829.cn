import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext as run } from 'node:vm';
import { src } from './live-client-harness.mjs';

const noop = () => {}, flush = () => new Promise(setImmediate);
function part(path, start, end) {
  const code = src(path), a = code.indexOf(start), b = code.indexOf(end, a + 1);
  assert.ok(a >= 0 && b > a, start);
  return code.slice(a, b);
}

test('来访心跳区分嵌入页和访客，空闲暂停，四类交互均可恢复且不重复记打开', () => {
  for (const [userAgent, search, minutes] of [['Chrome Antigravity/2.0', '', 10], ['Chrome', '?monitor=1', 10], ['Chrome', '', 30]]) {
    const sent = [], events = {}, addEventListener = (name, fn) => { events[name] = fn; };
    let now = 0, tick;
    run(readFileSync(new URL('../scripts/visitor-beacon.js', import.meta.url), 'utf8'), {
      URL, URLSearchParams, window: {}, document: { addEventListener }, addEventListener,
      navigator: { userAgent, webdriver: false }, performance: { now: () => now },
      location: { hostname: 'wly0829.cn', pathname: '/', search },
      localStorage: { getItem: noop, setItem: noop }, setTimeout: fn => fn(), setInterval: fn => { tick = fn; },
      Image: class { set src(url) { sent.push(new URL(url).searchParams); } },
    });
    assert.equal(sent[0].get('x-monitor'), minutes === 10 ? '1' : '0');
    assert.equal(sent[0].get('x-audience'), minutes === 10 ? 'internal' : 'external');
    now = minutes * 60000 - 15000; tick();
    assert.equal(sent.at(-1).get('x-event'), 'heartbeat');
    for (const name of ['pointerdown', 'keydown', 'scroll', 'wheel']) {
      const n = sent.length;
      now += 15000; tick(); now += 30000; tick();
      assert.equal(sent.length, n);
      events[name](); now += 15000; tick();
      assert.equal(sent.length, n + 1);
      assert.equal(sent.at(-1).get('x-event'), 'heartbeat');
      now += minutes * 60000;
    }
  }
});

function liveUI() {
  const node = { style: { setProperty: noop }, children: [], querySelector: noop };
  const fog = { ...node, firstElementChild: { firstElementChild: node } };
  const document = { documentElement: { childNodes: [] }, addEventListener: noop, getElementById: noop,
    querySelector: noop, createElement: () => fog, referrer: 'https://example.test/live/items/?project=abc' };
  const window = {}, ctx = { window, document, URL, URLSearchParams, performance, clearTimeout,
    location: new URL('https://example.test/live/'), Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    matchMedia: () => ({}), MutationObserver: class { observe() {} } };
  for (const lib of ['live-wait', 'live-ui', 'live-runs']) run(src('_lib/' + lib), ctx);
  return { U: window.LiveUI, window, fog };
}

test('空白失败不再挂等待条，超时和限流可再读，撤回不误判为临时故障', () => {
  const { U, fog } = liveUI();
  const el = { dataset: {}, children: [], closest: noop, prepend: noop, setAttribute: noop, removeAttribute: noop };
  const reader = U.reading(el, { ghost: '', retry: true });
  for (const status of [408, 429, 503]) {
    const state = { phase: 'none', meta: { status } };
    assert.equal(U.detailFailure(state), true);
    assert.equal(U.detailFailure({ ...state, meta: { status, withdrawn: true } }), false);
    reader.set(state);
    assert.equal(reader.phase, 'retry');
  }
  reader.set({ phase: 'none', meta: { status: 404 } });
  assert.equal(reader.phase, 'unavailable');
  assert.match(fog.innerHTML, /fog__say/);
  assert.doesNotMatch(fog.innerHTML, /class="wait/);
  reader.set({ phase: 'none', meta: { status: 403 } });
  assert.match(fog.innerHTML, /仅本人可见/);
  reader.set({ phase: 'gone' });
  assert.match(fog.innerHTML, /连上后补上/);
});

test('返回事项保留筛选，身份确认前按访客称呼，卡头和处理说明跟随版本', () => {
  const { U, window } = liveUI(), link = { addEventListener: noop };
  assert.equal(window.LiveRuns.backToReferrer(link), true);
  assert.equal(link.href, '/live/items/?project=abc');
  assert.equal(link.textContent, '等本人的事');
  for (const [kind, who] of [['owner', '你'], ['public', '本人']]) {
    window.Live = { viewerKind: () => kind };
    const row = U.issueHandling({ state: 'owner' }, '等你处理');
    assert.equal(row.label, '等' + who + '办');
    assert.ok(row.html.includes('等' + who + '处理'));
    assert.ok(U.head('可信设备可见', { href: '/live/items/' }).includes('等' + who + '的事'));
  }
});

test('文档静默刷新遇到超时或限流保留现有内容并再读，确认为无权时清空', async () => {
  for (const status of [408, 429, 503, 403]) {
    const calls = [];
    const ctx = {
      AbortController, AbortSignal, active: () => true, connection: () => ({}), clearTimeout, window: { Live: { readWait: 1000 } },
      address: x => x, fetch: async () => ({ ok: false, status }), waiting: null, requested: null, timer: null,
      slot: {}, frame: {}, failures: 0, absent: false, clear() { ctx.waiting = null; calls.push('clear'); }, loadedNote: noop, showNote: noop,
      schedule: (url, failed) => calls.push([url, failed]),
    };
    const read = run(part('project/documents', 'async function read(url)', 'function update()') + 'read', ctx);
    await read('/report');
    assert.deepEqual(calls, status === 403 ? ['clear'] : [['/report', true]]);
  }
});

test('记录取全遇到拒绝、撤回、离线或循环游标立即停下，临时错误不追加旧页并能恢复', async () => {
  const code = part('records/page', 'const cursors =', 'const restCount =') +
    part('records/page', 'async function loadNext()', 'if (!id)') + '({ fillAll, active: () => !!fillOn })';
  const page = next => ({ data: { items: [1], next }, meta: { status: 200 } });
  for (const stop of [{ offline: true }, { publicPaused: true }, { meta: { withdrawn: true } },
    { meta: { error: 'live_invalid_cursor' } }, ...[401, 403, 404, 410].map(status => ({ meta: { status } })), page('a'), null]) {
    const reads = [], waits = [], gaps = [], accepted = [];
    const queue = stop ? [stop] : [{ ...page('b'), readFailed: true }, { ...page('b'), meta: { status: 429 } }, page('b'), page('a')];
    const ctx = { knowledge: true, groupPrivate: false, next: 'a', recordSource: {}, recordViewer: 'public',
      id: 'demo', section: 'list', sectionName: '明细', enc: String, $: noop, sourceTime: noop, withTime: d => d,
      recordsStaleAt: null, isStale: noop, updateCutoff: noop, drawToc: noop, drawRecordNote: noop, showRefreshNote: noop,
      missingRest: noop, missingHtml: (_, name) => { gaps.push(name); return name; },
      window: { Live: { get: async (_, q) => { reads.push(q.cursor); return queue.shift() || { offline: true }; } } },
      drawRecords(d) { accepted.push(d.next); ctx.next = d.next; },
      setTimeout(fn, ms) { waits.push(ms); if (waits.length < 4) fn(); } };
    const api = run(code, ctx);
    api.fillAll(); await flush();
    assert.equal(api.active(), false);
    assert.deepEqual(gaps, ['明细']);
    assert.deepEqual(accepted, stop ? [] : ['b']);
    assert.deepEqual(waits, stop ? [] : [2000, 4000]);
    assert.deepEqual(reads, stop ? ['a'] : ['a', 'a', 'a', 'b']);
  }
});

test('软件与环境不追加同游标或失败回包，重试取到新页才更新', async () => {
  const data = { runtime: { items: [1], next: 'a' } }, btn = { dataset: {}, addEventListener(_, fn) { this.go = fn; } };
  const el = { querySelector: noop, append: noop }, loading = new Set();
  const page = next => ({ items: [2], next });
  const queue = [{ data: page('a') }, { data: page('b'), readFailed: true }, { data: page('b'), meta: { status: 408 } },
    { data: { next: 'b' } }, { data: page(null) }];
  const more = run(part('environment/page', 'function moreRecords(', 'function group(') + 'moreRecords', {
    data, loading, document: { createElement: () => btn }, names: {}, resources: {}, offline: noop, repaint: noop,
    U: { waitBusy: (b, busy, label) => { b.textContent = label; }, isBusy: noop },
    recordResource: noop, window: { Live: { get: async () => queue.shift() } },
  });
  more(el, 'runtime');
  while (queue.length > 1) {
    await btn.go({});
    assert.equal(loading.size, 0);
    assert.deepEqual(data.runtime.items, [1]);
    assert.match(btn.textContent, /重试/);
  }
  await btn.go({});
  assert.deepEqual([...data.runtime.items], [1, 2]);
  assert.equal(data.runtime.next, null);
});

test('使用时间离线或明确无权时退出等待，在线超时和限流才提示再读', () => {
  const code = part('usage/page', 'if (!usage && empty)', 'if (!lit && (state.phase');
  const { U } = liveUI();
  const title = (status, phase = 'none', text = '原因') => {
    let shown;
    run(code, { usage: null, empty: true, state: { phase, meta: { status }, text },
      rangeLabel: () => '今天', usageRange: 'day', part: noop, heroRead: { done: noop }, board: { phase: noop },
      U: { ...U, head: x => x, html: (_, text) => { shown = text; }, offlineCardText: () => '离线' } });
    return shown;
  };
  assert.equal(title(429, 'gone'), '离线');
  for (const status of [401, 403, 404, 410]) assert.equal(title(status), '原因');
  for (const text of ['', U.waitWord, U.againWord]) assert.equal(title(404, 'none', text), '使用时间这次没读到');
  for (const status of [408, 429, 503]) assert.match(title(status), /重试/);
});
