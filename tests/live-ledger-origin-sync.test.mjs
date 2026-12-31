import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import edge from './cloudflare-edge-loader.mjs';

const clientSource = readFileSync(new URL('../site-v2/live/_lib/live-client.js', import.meta.url), 'utf8');
const boardSource = readFileSync(new URL('../site-v2/live/ledger/board.js', import.meta.url), 'utf8');

const OSS_FALLBACK = 'https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com/live/v1/fallback.json';
const OSS_DIR = 'https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com/live/v1/visitor-content/index.json';
const EDGE_PREFIX = 'https://live.wly0829.cn/computer-access/live/v1/';
const ORIGIN_PREFIX = 'https://mcp.wly0829.cn/computer-access/live/v1/';

const POLICY = 'policy-11';
const RULES = 'a'.repeat(64);
const AUDIENCE = 'b'.repeat(64);
const GEN_ID = 'c'.repeat(32);
const FILE_HASH = 'd'.repeat(64);

function makeHistoryRow(id, at, title = `事项 ${id}`, extra = {}) {
  return { id, issue: id, at, resolution: 'fixed', outcome: 'fixed', title, plain_title: title, ...extra };
}

function makeLedgerPayload(at, { history, next, history_total, seq = 1, rev, viewer = { kind: 'public', device: 'none' }, extraData = {} }) {
  return {
    v: 1,
    at,
    now: at,
    seq,
    rev: rev ?? `rev-${at}`,
    viewer,
    link: { state: 'online', basis: 'response' },
    data: {
      at,
      summary: { open: 0, opened_7d: 0, closed_7d: history.length },
      items: [],
      history,
      history_total,
      next,
      repeat_fixes: { items: [] },
      ...extraData,
    },
  };
}

function flush() {
  return new Promise(resolve => setImmediate(resolve));
}

async function waitFor(predicate, label = 'condition', maxTicks = 80, detail = () => '') {
  for (let i = 0; i < maxTicks; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  const extra = detail();
  assert.fail(`Timed out waiting for ${label}${extra ? `: ${extra}` : ''}`);
}

const unrefTimeout = (fn, ms) => {
  const t = setTimeout(fn, ms);
  t?.unref?.();
  return t;
};

function browser(now) {
  return {
    URL, URLSearchParams, Response, Headers, Intl, performance, AbortSignal, AbortController,
    Date: class extends Date { static now() { return now; } },
    setTimeout: unrefTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {}, length: 0, key: () => null },
    document: { hidden: false, addEventListener() {} },
  };
}

test('live-client originSync bypasses browser-direct OSS, strips stale ETag/generation, and avoids custom header on local preview or owner mode', async () => {
  const tOss = '2026-12-25T10:00:00.000Z';
  const tOrigin = '2026-12-25T10:05:00.000Z';
  const now = Date.parse('2026-12-25T10:06:00.000Z');
  const ossPacket = makeLedgerPayload(tOss, { history: [makeHistoryRow('h1', tOss)], next: '50', history_total: 2, seq: 10, rev: 'oss-10' });
  const originPacket = makeLedgerPayload(tOrigin, { history: [makeHistoryRow('h1', tOrigin)], next: '50', history_total: 2, seq: 3, rev: 'origin-3' });
  const seen = [];

  const sandbox = {
    window: { __visitorDirectQA: { trace: [] } },
    navigator: { webdriver: true },
    location: new URL('https://wly0829.cn/live/ledger/'),
    ...browser(now),
    fetch: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      seen.push({ url: href, headers: { ...(init.headers || {}) } });
      if (href === OSS_DIR) {
        return Response.json({
          v: 1, policy: POLICY, rules: RULES, direct_read: true,
          generations: [{ id: GEN_ID, at: tOss, published_at: tOss, routes: { ledger: FILE_HASH } }],
        }, { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store', ETag: '"dir-1"' } });
      }
      if (href === OSS_FALLBACK) {
        return Response.json({ v: 1, seq: 1, metadata_only: true, at: tOss, publication: { policy: POLICY, rules: RULES, audience: AUDIENCE } });
      }
      if (href.includes(`/generations/${GEN_ID}/${FILE_HASH}.json.gz`)) {
        return Response.json(ossPacket);
      }
      if (href === EDGE_PREFIX + 'ledger') {
        return Response.json(originPacket, { headers: { Date: new Date(now).toUTCString(), ETag: '"live-origin-1"' } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50') {
        return Response.json(makeLedgerPayload(tOrigin, { history: [makeHistoryRow('h2', tOrigin)], next: null, history_total: 2, seq: 3, rev: 'origin-3-p2' }),
          { headers: { Date: new Date(now).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  };
  vm.runInNewContext(clientSource, sandbox);
  const live = sandbox.window.Live;
  const emitted = [];
  live.watch('ledger', {}, { phase: s => emitted.push(s) });
  await waitFor(() => emitted.some(s => s.data?.at === tOss), 'initial direct OSS load', 80,
    () => JSON.stringify({ seen, trace: sandbox.window.__visitorDirectQA.trace, emitted: emitted.map(s => ({ at: s.data?.at, status: s.meta?.status, text: s.text })) }));

  // Verify initial load used browser-direct OSS.
  assert.ok(seen.some(r => r.url === OSS_DIR));
  seen.length = 0;

  // originSync bypasses browser-direct OSS, omits If-None-Match and generation header, sends X-Live-Origin-Sync: 1.
  const synced = await live.get('ledger', {}, undefined, true, undefined, { originSync: true });
  assert.equal(synced.data.at, tOrigin);
  assert.equal(synced.meta.visitorAt, undefined);
  assert.equal(emitted.at(-1).data.at, tOrigin);
  const ledgerReq = seen.filter(r => !r.url.startsWith('/release-identity'));
  assert.equal(ledgerReq.length, 1);
  assert.equal(ledgerReq[0].url, EDGE_PREFIX + 'ledger');
  assert.equal(ledgerReq[0].headers['X-Live-Origin-Sync'], '1');
  assert.equal(ledgerReq[0].headers['If-None-Match'], undefined);
  assert.equal(ledgerReq[0].headers['X-Live-Visitor-Content-Generation'], undefined);

  // Subsequent cursor read no longer sends stale OSS generation header.
  seen.length = 0;
  const page2 = await live.get('ledger', { cursor: '50' }, undefined, true, tOrigin);
  assert.equal(page2.data.at, tOrigin);
  assert.equal(seen[0].headers['X-Live-Visitor-Content-Generation'], undefined);
  assert.equal(seen[0].headers['X-Live-Origin-Sync'], undefined);

  // Local preview (site === false) never attaches X-Live-Origin-Sync.
  const previewSeen = [];
  const previewSandbox = {
    ...sandbox,
    window: {},
    location: new URL('http://localhost:8829/live/ledger/'),
    fetch: async (url, init = {}) => {
      previewSeen.push({ url: String(url), headers: { ...(init.headers || {}) } });
      return Response.json(originPacket);
    },
  };
  vm.runInNewContext(clientSource, previewSandbox);
  const previewRes = await previewSandbox.window.Live.get('ledger', {}, undefined, true, undefined, { originSync: true });
  assert.equal(previewRes.data.at, tOrigin);
  assert.equal(previewSeen[0].url, '/__live/ledger');
  assert.equal(previewSeen[0].headers['X-Live-Origin-Sync'], undefined);

  // Owner request with X-Cockpit-Device never attaches X-Live-Origin-Sync.
  const ownerToken = 'a'.repeat(43);
  const ownerSeen = [];
  const ownerSandbox = {
    ...sandbox,
    window: {},
    location: new URL('https://wly0829.cn/live/ledger/'),
    localStorage: { getItem: k => k === 'wly-cockpit-device' ? ownerToken : null, setItem() {}, removeItem() {}, length: 1, key: () => 'wly-cockpit-device' },
    fetch: async (url, init = {}) => {
      ownerSeen.push({ url: String(url), headers: { ...(init.headers || {}) } });
      return Response.json(makeLedgerPayload(tOrigin, {
        history: [makeHistoryRow('h1', tOrigin)], next: null, history_total: 1,
        viewer: { kind: 'owner', device: 'ok' },
      }));
    },
  };
  vm.runInNewContext(clientSource, ownerSandbox);
  await ownerSandbox.window.Live.get('ledger', {}, undefined, true, undefined, { originSync: true });
  assert.equal(ownerSeen[0].url, ORIGIN_PREFIX + 'ledger?opened=page/ledger');
  assert.equal(ownerSeen[0].headers['X-Cockpit-Device'], ownerToken);
  assert.equal(ownerSeen[0].headers['X-Live-Origin-Sync'], undefined);
});

// Run the ledger or single issue page with the real reader and a test transport.
function mountLedgerPage({ now, fetchHandler, search = '', token, back, issue }) {
  const listeners = new Map();
  const events = new Map();
  let lastHtml = '';
  const root = {
    innerHTML: '',
    addEventListener(type, fn) { listeners.set(type, fn); },
    after(el) { sandbox.repeatBox = el; },
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const field = v => typeof v === 'string' ? v : (v?.text ?? '');
  const empty = () => '', waiting = text => text || '正在读';
  const LiveUI = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    fieldText: field, fieldHtml: field, cutoffStamp: at => LiveTape.clock(at),
    visitorLabel: empty, visitorFieldKind: (row, keys) => [].concat(keys).map(k => row.visitor_labels?.[k]).find(Boolean), visitorHiddenTag: empty, itemAmountTag: empty,
    markLiveView() { events.set('marked', sandbox.location.search); },
    visitorWholeHidden: row => Boolean(row?.whole_hidden),
    isStale: () => false, offline: () => false, shouldFold: () => false, near(_, fn) { events.set('near', fn); },
    onBeijingDayChange(fn) { events.set('midnight', fn); },
    waitWord: '正在读', againWord: '正在重读', waitLine: waiting, waitCell: waiting,
    waitMissingHtml: (_at, text) => text || '没读到',
    busyHtml: () => '正在读…',
    you: viewer => viewer === 'owner' ? '你' : '本人',
  };
  const LiveWait = { againMarksHtml: html => html };
  const LiveTape = {
    list: v => Array.isArray(v) ? v : [],
    known: Number.isFinite, int: n => String(Math.round(n)), dec: String, big: String,
    stamp: at => { const t = Date.parse(at); return Number.isFinite(t) ? t : null; },
    day: at => LiveTape.dayKey(at).slice(5), clock: () => '18:00',
    dayKey: at => Number.isFinite(Date.parse(at)) ? new Date(Date.parse(at) + 28800000).toISOString().slice(0, 10) : '',
    when: at => at ? String(at).slice(11, 16) : '',
    niceMax: v => Math.max(1, v),
    axisTicks(rawLabels, { x } = {}) {
      const cy = LiveTape.dayKey(new Date(sandbox.Date.now()).toISOString()).slice(0, 4);
      const items = LiveTape.list(rawLabels).map((raw, i) => {
        const obj = raw && typeof raw === 'object' ? raw : { text: String(raw ?? '') };
        const text = String(obj.text ?? ''), m = /^(\d{4})-(\d{2}-\d{2})(.*)$/.exec(text);
        return { i, text: m ? m[2] + m[3] : text, year: obj.year ? String(obj.year) : m ? m[1] : '', sub: obj.sub ? String(obj.sub) : '', title: String(obj.title ?? text) };
      });
      const years = new Set(items.map(it => it.year).filter(Boolean));
      const crossYear = years.size > 1 || [...years].some(y => y !== cy);
      let prev = '';
      const ticks = items.map((it, pos) => {
        let sub = it.sub;
        if (!sub && crossYear && it.year && (pos === 0 || it.year !== prev)) sub = it.year;
        if (it.year) prev = it.year;
        return { ...it, tx: x ? x(it.i) : 0, anchor: 'middle', sub };
      });
      return { items, ticks, hasSub: ticks.some(t => Boolean(t.sub)) };
    },
    line: () => '<svg></svg>',
    path: href => href || '',
    link: (_href, label) => label,
    field, you: LiveUI.you,
    viewerOf: s => s?.meta?.viewer?.kind === 'owner' || s?.viewer?.kind === 'owner' ? 'owner' : 'public',
    stateNote: () => '',
    placeholder: s => `<p class="tp-placeholder">${s?.publicPaused ? 'paused' : 'empty'}</p>`,
    paint(_root, html) { lastHtml = html; },
    keep(_root, _sel, fn) { fn(); },
    reveal: () => true,
    boot({ resource, query, onState }) {
      queueMicrotask(() => sandbox.window.Live.watch(resource, query, { phase: onState }));
      return { root, tick: { set() {} } };
    },
  };
  const LiveRuns = { runPage: h => h, runHref: () => '' };

  const makeEl = () => ({
    dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {} },
    parts: {}, children: [], addEventListener() {}, remove() { this.removed = true; },
    getBoundingClientRect: () => ({ top: 0 }),
    querySelector(key) { return this.parts[key] ??= makeEl(); },
    replaceChildren() { this.parts = {}; this.innerHTML = ''; },
    get innerHTML() { return this.html || ''; },
    set innerHTML(v) {
      this.html = v; this.content = { textContent: v };
      if (v.startsWith('<i></i>')) this.children = v.match(/<i>/g).map(makeEl);
    },
  });
  const el = makeEl(), byId = key => el.querySelector(key);
  const sandbox = {
    ...browser(now),
    window: { LiveUI, LiveTape, LiveRuns, LiveWait, scrollY: 0, addEventListener(type, fn) { events.set(type, fn); },
      scrollTo(p) { this.y = this.scrollY = p.top; },
      performance: { getEntriesByType: () => [{ type: back ? 'back_forward' : 'navigate' }] } },
    location: new URL('https://wly0829.cn/live/' + (issue ? 'issue/?id=' + issue : 'ledger/' + search)),
    history: { state: back, replaceState(state, _, url) { this.state = structuredClone(state); sandbox.location.href = new URL(url, sandbox.location).href; } },
    innerHeight: 900,
    ResizeObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(node) { if (node === root) events.set('resizeRows', this.fn); }
      disconnect() {}
    },
    IntersectionObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: fn => setImmediate(fn),
    document: { body: makeEl(), hidden: false, addEventListener(type, fn) { events.set('doc:' + type, fn); }, querySelector: byId, querySelectorAll: () => [],
      getElementById: byId, createElement: makeEl },
    fetch: fetchHandler,
  };
  sandbox.window.window = sandbox.window;
  if (back) sandbox.performance = { ...sandbox.window.performance, now: () => performance.now() };
  if (token) sandbox.localStorage.getItem = k => k === 'wly-cockpit-device' ? token : null;
  vm.runInNewContext(clientSource, sandbox);
  if (issue) {
    Object.assign(LiveUI, { html: (node, value) => node.innerHTML = value, topbar() {}, status: () => ({}), blockNote() {},
      reading: () => ({ set() {}, done() {} }), ghost: { card() {}, rows() {} } });
    Object.assign(LiveRuns, { timed: () => false, listHref: () => '', categoryName: () => '' });
    sandbox.window.LiveLight = { add() {}, lightUp() {}, offline() {}, tone() {} };
    sandbox.window.AutomationPresentation = { settingNotices() {}, onWideChange() {}, reading: () => [], keepRowWords: String };
    vm.runInNewContext(readFileSync(new URL('../site-v2/live/issue/page.js', import.meta.url), 'utf8'), sandbox);
  } else vm.runInNewContext(boardSource, sandbox);

  const clickButton = (attr = 'data-older', dataset = {}) => {
    const fn = listeners.get('click');
    assert.ok(fn, 'click listener registered');
    const closest = () => [...root.querySelectorAll('li')].find(row => row.dataset.key === dataset.pick);
    fn({ target: { closest: sel => sel.includes(`[${attr}]`) ? { dataset, closest } : null } });
  };
  return { sandbox, root, events, clickButton, html: () => lastHtml };
}

test('board.js + live-client + Cloudflare: OSS Page 1 -> click 看更早的 syncs head from origin and appends on FIRST click without 这一页没读到', async t => {
  const tOss = '2026-12-25T10:00:00.000Z';
  const tOrigin = '2026-12-25T10:05:00.000Z';
  const now = Date.parse('2026-12-25T10:06:00.000Z');
  t.mock.method(Date, 'now', () => now);

  const ossPage1 = makeLedgerPayload(tOss, {
    history: [makeHistoryRow('oss-1', tOss, '旧批第一条'), makeHistoryRow('oss-2', tOss, '旧批第二条')],
    next: '50', history_total: 4, seq: 10, rev: 'oss-10',
  });
  const originPage1 = makeLedgerPayload(tOrigin, {
    history: [makeHistoryRow('new-1', tOrigin, '源站第一条'), makeHistoryRow('new-2', tOrigin, '源站第二条')],
    next: '50', history_total: 4, seq: 11, rev: 'origin-11',
  });
  const originPage2 = makeLedgerPayload(tOrigin, {
    history: [makeHistoryRow('new-3', tOrigin, '源站第三条'), makeHistoryRow('new-4', tOrigin, '源站第四条')],
    next: null, history_total: 4, seq: 11, rev: 'origin-11',
  });

  const stats = { originHead: 0, originCursor50: 0, originHeaders: [], edgeOriginSyncHits: 0, edgeHeaders: [] };
  const upstreamFetch = async (url, init = {}) => {
    const href = String(url);
    if (href === OSS_DIR) {
      if (init?.headers?.['If-None-Match']) return new Response(null, { status: 304, headers: { ETag: '"dir-1"' } });
      return Response.json({
        v: 1, policy: POLICY, rules: RULES, direct_read: false,
        generations: [{ id: GEN_ID, at: tOss, published_at: tOss, routes: { ledger: FILE_HASH } }],
      }, { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store', ETag: '"dir-1"' } });
    }
    if (href === OSS_FALLBACK) {
      return Response.json({ v: 1, seq: 1, metadata_only: true, at: tOss, publication: { policy: POLICY, rules: RULES, audience: AUDIENCE } });
    }
    if (href.includes(`/generations/${GEN_ID}/${FILE_HASH}.json.gz`)) {
      return Response.json(ossPage1);
    }
    if (href === ORIGIN_PREFIX + 'ledger') {
      stats.originHead++;
      stats.originHeaders.push({ ...(init.headers || {}) });
      return Response.json(originPage1, { headers: { Date: new Date(now).toUTCString(), ETag: '"live-origin-11"' } });
    }
    if (href === ORIGIN_PREFIX + 'ledger?cursor=50') {
      stats.originCursor50++;
      stats.originHeaders.push({ ...(init.headers || {}) });
      return Response.json(originPage2, { headers: { Date: new Date(now).toUTCString(), ETag: '"live-origin-11-p2"' } });
    }
    throw Error('unexpected upstream fetch: ' + href);
  };
  t.mock.method(globalThis, 'fetch', upstreamFetch);

  const page = mountLedgerPage({
    now,
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href.startsWith(EDGE_PREFIX)) {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') stats.edgeOriginSyncHits++;
        const r = await edge({ request: new Request(href, init) });
        stats.edgeHeaders.push({ url: href, status: r.status, source: r.headers.get('X-Live-Source'), err: r.headers.get('X-Live-Edge-Error'), timing: r.headers.get('Server-Timing') });
        return r;
      }
      return upstreamFetch(href, init);
    },
  });

  // Page 1 loads from OSS at T_oss.
  await waitFor(() => page.html().includes('旧批第一条') && page.html().includes('看更早的 ›'), 'OSS page 1 render', 80,
    () => JSON.stringify({ stats, html: page.html().slice(0, 300) }));
  assert.equal(stats.originHead, 0);

  // User clicks 「看更早的」 once.
  page.clickButton('data-older');
  await waitFor(() => page.html().includes('源站第四条'), 'origin-synced page 2 render');

  // Verify clean first-click append: all 4 origin rows shown, zero error message, zero stale OSS rows spliced,
  // zero duplicate cursor=50 request, X-Live-Origin-Sync sent to Cloudflare but never leaked to origin.
  const html = page.html();
  assert.ok(html.includes('源站第一条') && html.includes('源站第二条') && html.includes('源站第三条') && html.includes('源站第四条'));
  assert.ok(!html.includes('旧批第一条'), 'must not splice stale OSS rows with origin rows');
  assert.ok(!html.includes('这一页没读到'), 'must not show error on first click');
  assert.equal(stats.edgeOriginSyncHits, 1);
  assert.equal(stats.originHead, 1);
  assert.equal(stats.originCursor50, 1, 'prefetched cursor=50 matching head batch should be reused without duplicate fetch');
  for (const h of stats.originHeaders) {
    assert.equal(h['X-Live-Origin-Sync'], undefined);
    assert.equal(h['x-live-origin-sync'], undefined);
  }
});

test('board.js never splices mismatched timestamps when origin rolls during realign, and bounds retries', async t => {
  const tOss = '2026-12-25T10:00:00.000Z';
  const t1 = '2026-12-25T10:05:00.000Z';
  const t2 = '2026-12-25T10:06:00.000Z';
  const now = Date.parse('2026-12-25T10:07:00.000Z');
  t.mock.method(Date, 'now', () => now);

  let cursorCalls = 0, headSyncCalls = 0, infiniteDrift = false, driftTick = 0;
  const page = mountLedgerPage({
    now,
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
        { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
      if (href === EDGE_PREFIX + 'ledger') {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') {
          headSyncCalls++;
          const at = infiniteDrift ? new Date(Date.parse(t2) + (++driftTick) * 1000).toISOString() : t2;
          return Response.json(makeLedgerPayload(at, {
            history: [makeHistoryRow('t2-1', at, '第二批首条'), makeHistoryRow('t2-2', at, '第二批二条')],
            next: '50', history_total: 3, seq: 20 + driftTick, rev: `rev-${at}`,
          }), { headers: { Date: new Date(now).toUTCString() } });
        }
        return Response.json(makeLedgerPayload(tOss, {
          history: [makeHistoryRow('oss-1', tOss, '旧批首条'), makeHistoryRow('oss-2', tOss, '旧批二条')],
          next: '50', history_total: 4, seq: 10, rev: 'oss-10',
        }), { headers: { Date: new Date(now).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': tOss, 'X-Live-Visitor-Content-Generation': GEN_ID } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50') {
        cursorCalls++;
        const at = infiniteDrift ? new Date(Date.parse(t2) + (++driftTick) * 1000).toISOString() : (cursorCalls === 1 ? t1 : t2);
        return Response.json(makeLedgerPayload(at, {
          history: [makeHistoryRow(`c-${cursorCalls}-1`, at, cursorCalls === 1 ? '第一批续页' : '第二批续页')],
          next: null, history_total: 3, seq: 20 + driftTick, rev: `rev-${at}-p2`,
        }), { headers: { Date: new Date(now).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  });

  await waitFor(() => page.html().includes('旧批首条'), 'initial OSS render');
  page.clickButton('data-older');
  await waitFor(() => page.html().includes('第二批续页'), 'realigned T2 render');
  assert.ok(!page.html().includes('第一批续页'), 'mismatched T1 prefetched page MUST NOT be spliced into T2 head');
  assert.ok(page.html().includes('第二批首条') && page.html().includes('第二批续页'));
  assert.equal(headSyncCalls, 1);
  assert.equal(cursorCalls, 2);

  // Now verify bounded realigns when every response has a different timestamp (no infinite loop).
  infiniteDrift = true;
  headSyncCalls = 0;
  cursorCalls = 0;
  const pageLoop = mountLedgerPage({
    now,
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
        { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
      if (href === EDGE_PREFIX + 'ledger') {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') {
          headSyncCalls++;
          const at = new Date(Date.parse(t2) + (++driftTick) * 1000).toISOString();
          return Response.json(makeLedgerPayload(at, {
            history: [makeHistoryRow('d-1', at, '漂移首条')],
            next: '50', history_total: 2, seq: 30 + driftTick, rev: `rev-${at}`,
          }), { headers: { Date: new Date(now).toUTCString() } });
        }
        return Response.json(makeLedgerPayload(tOss, {
          history: [makeHistoryRow('oss-1', tOss, '旧批首条')],
          next: '50', history_total: 2, seq: 10, rev: 'oss-10',
        }), { headers: { Date: new Date(now).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': tOss, 'X-Live-Visitor-Content-Generation': GEN_ID } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50') {
        cursorCalls++;
        const at = new Date(Date.parse(t2) + (++driftTick) * 1000).toISOString();
        return Response.json(makeLedgerPayload(at, {
          history: [makeHistoryRow('d-2', at, '漂移续页')],
          next: null, history_total: 2, seq: 30 + driftTick, rev: `rev-${at}-p2`,
        }), { headers: { Date: new Date(now).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  });
  await waitFor(() => pageLoop.html().includes('旧批首条'), 'initial drift page render');
  pageLoop.clickButton('data-older');
  await waitFor(() => pageLoop.html().includes('这一页没读到'), 'bounded miss after continuous batch drift');
  assert.equal(headSyncCalls, 2, 'click realign budget must be bounded to 2');
  assert.equal(cursorCalls, 3);
});

test('board.js retry button click sends X-Live-Origin-Sync and recovers cleanly from prior failure', async t => {
  const tOss = '2026-12-25T10:00:00.000Z';
  const tOrigin = '2026-12-25T10:05:00.000Z';
  const now = Date.parse('2026-12-25T10:06:00.000Z');
  t.mock.method(Date, 'now', () => now);

  let failCursor = true, syncSent = 0;
  const page = mountLedgerPage({
    now,
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
        { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
      if (href === EDGE_PREFIX + 'ledger') {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') {
          syncSent++;
          return Response.json(makeLedgerPayload(tOrigin, {
            history: [makeHistoryRow('r-1', tOrigin, '重读后首条')],
            next: '50', history_total: 2, seq: 12, rev: 'origin-12',
          }), { headers: { Date: new Date(now).toUTCString() } });
        }
        return Response.json(makeLedgerPayload(tOss, {
          history: [makeHistoryRow('o-1', tOss, '旧缓存首条')],
          next: '50', history_total: 2, seq: 10, rev: 'oss-10',
        }), { headers: { Date: new Date(now).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': tOss, 'X-Live-Visitor-Content-Generation': GEN_ID } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50') {
        if (failCursor) return Response.json({ error: 'live_source_unavailable' }, { status: 400 });
        return Response.json(makeLedgerPayload(tOrigin, {
          history: [makeHistoryRow('r-2', tOrigin, '重读后续页')],
          next: null, history_total: 2, seq: 12, rev: 'origin-12-p2',
        }), { headers: { Date: new Date(now).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  });

  await waitFor(() => page.html().includes('旧缓存首条'), 'initial OSS render');
  page.clickButton('data-older');
  await waitFor(() => page.html().includes('这一页没读到'), 'failed state shown');
  assert.equal(syncSent, 0);

  // Now origin is healthy; clicking retry sends X-Live-Origin-Sync: 1 and appends rows.
  failCursor = false;
  page.clickButton('data-older');
  await waitFor(() => page.html().includes('重读后续页'), 'retry recovery render');
  assert.equal(syncSent, 1);
  assert.ok(page.html().includes('重读后首条') && page.html().includes('重读后续页'));
  assert.ok(!page.html().includes('这一页没读到'));
});

test('board.js fails closed on withdrawn, cross-audience, and tightened responses during pagination and originSync', async t => {
  const tOss = '2026-12-25T10:00:00.000Z';
  const tOrigin = '2026-12-25T10:05:00.000Z';
  const now = Date.parse('2026-12-25T10:06:00.000Z');
  t.mock.method(Date, 'now', () => now);

  // (a) cursor=50 returns 403 / 410 / live_public_paused / live_publication_revoked / cross-audience -> fails closed without calling originSync.
  for (const [label, cursorReply] of [
    ['403 forbidden', () => Response.json({ error: 'forbidden' }, { status: 403 })],
    ['410 gone', () => Response.json({ error: 'gone' }, { status: 410 })],
    ['503 public paused', () => Response.json({ error: 'live_public_paused' }, { status: 503 })],
    ['503 publication revoked', () => Response.json({ error: 'live_publication_revoked' }, { status: 503 })],
    ['cross-audience owner on public base', () => Response.json(makeLedgerPayload(tOrigin, {
      history: [makeHistoryRow('x', tOrigin, '私密内容')], next: null, history_total: 2,
      viewer: { kind: 'owner', device: 'ok' },
    }))],
  ]) {
    let syncCalls = 0;
    const page = mountLedgerPage({
      now,
      fetchHandler: async (url, init = {}) => {
        const href = String(url);
        if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
        if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
          { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
        if (href === EDGE_PREFIX + 'ledger') {
          if (init?.headers?.['X-Live-Origin-Sync'] === '1') syncCalls++;
          return Response.json(makeLedgerPayload(tOss, {
            history: [makeHistoryRow('item-1', tOss, '原可见条目')],
            next: '50', history_total: 2, seq: 1, rev: 'oss-1',
          }), { headers: { Date: new Date(now).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': tOss, 'X-Live-Visitor-Content-Generation': GEN_ID } });
        }
        if (href === EDGE_PREFIX + 'ledger?cursor=50') return cursorReply();
        throw Error('unexpected fetch: ' + href);
      },
    });
    await waitFor(() => page.html().includes('原可见条目'), `initial render (${label})`);
    page.clickButton('data-older');
    await waitFor(() => page.html().includes('tp-placeholder'), `fail-closed placeholder (${label})`);
    assert.ok(!page.html().includes('原可见条目'), `old rows must be cleared (${label})`);
    assert.ok(!page.html().includes('私密内容'), `cross-audience data must never render (${label})`);
    assert.equal(syncCalls, 0, `must not trigger originSync on fail-closed cursor (${label})`);
  }

  // (b) originSync head returns tightened/narrowed Page 1 -> resets depth to 0, clears unredacted rows, does NOT reuse prefetched cursor=50.
  let prefetchedLeaked = false;
  const narrowedPage = mountLedgerPage({
    now,
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
        { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
      if (href === EDGE_PREFIX + 'ledger') {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') {
          return Response.json(makeLedgerPayload(tOrigin, {
            history: [makeHistoryRow('item-1', tOrigin, '对外改写后的标题', { visitor_labels: { plain_title: 'rewritten' } })],
            next: '50', history_total: 2, seq: 2, rev: 'origin-tight',
          }), { headers: { Date: new Date(now).toUTCString() } });
        }
        return Response.json(makeLedgerPayload(tOss, {
          history: [makeHistoryRow('item-1', tOss, '收紧前的旧标题')],
          next: '50', history_total: 2, seq: 1, rev: 'oss-1',
        }), { headers: { Date: new Date(now).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': tOss, 'X-Live-Visitor-Content-Generation': GEN_ID } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50') {
        return Response.json(makeLedgerPayload(tOrigin, {
          history: [makeHistoryRow('item-2', tOrigin, '不应自动拼入的续页')],
          next: null, history_total: 2, seq: 2, rev: 'origin-tight-p2',
        }), { headers: { Date: new Date(now).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  });
  await waitFor(() => narrowedPage.html().includes('收紧前的旧标题'), 'initial pre-narrowed render');
  narrowedPage.clickButton('data-older');
  await waitFor(() => narrowedPage.html().includes('对外改写后的标题'), 'tightened head reset render');
  await flush();
  prefetchedLeaked = narrowedPage.html().includes('不应自动拼入的续页');
  assert.equal(prefetchedLeaked, false, 'narrowed head must reset depth and NOT append prefetched page');
  assert.ok(!narrowedPage.html().includes('收紧前的旧标题'), 'old unredacted title must be cleared');

  // (c) originSync head returns 403/revoked -> fails closed completely.
  const revokedHeadPage = mountLedgerPage({
    now,
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
        { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
      if (href === EDGE_PREFIX + 'ledger') {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') {
          return Response.json({ error: 'live_publication_revoked' }, { status: 503 });
        }
        return Response.json(makeLedgerPayload(tOss, {
          history: [makeHistoryRow('item-1', tOss, '撤回前旧条目')],
          next: '50', history_total: 2, seq: 1, rev: 'oss-1',
        }), { headers: { Date: new Date(now).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': tOss, 'X-Live-Visitor-Content-Generation': GEN_ID } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50') {
        return Response.json(makeLedgerPayload(tOrigin, {
          history: [makeHistoryRow('item-2', tOrigin, '续页条目')],
          next: null, history_total: 2, seq: 2, rev: 'origin-2',
        }), { headers: { Date: new Date(now).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  });
  await waitFor(() => revokedHeadPage.html().includes('撤回前旧条目'), 'initial pre-revoked render');
  revokedHeadPage.clickButton('data-older');
  await waitFor(() => revokedHeadPage.html().includes('tp-placeholder'), 'revoked head fail-closed');
  assert.ok(!revokedHeadPage.html().includes('撤回前旧条目'));
  assert.ok(!revokedHeadPage.html().includes('续页条目'));

  // (d) cursor=50 returns tightened/narrowed item with mismatched timestamp -> fails closed without calling originSync.
  let tightenedCursorSyncCalls = 0;
  const tightenedCursorPage = mountLedgerPage({
    now,
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
        { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
      if (href === EDGE_PREFIX + 'ledger') {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') tightenedCursorSyncCalls++;
        return Response.json(makeLedgerPayload(tOss, {
          history: [makeHistoryRow('item-1', tOss, '旧条目')],
          next: '50', history_total: 2, seq: 1, rev: 'oss-1',
        }), { headers: { Date: new Date(now).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': tOss, 'X-Live-Visitor-Content-Generation': GEN_ID } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50') {
        return Response.json(makeLedgerPayload(tOrigin, {
          history: [makeHistoryRow('item-1', tOrigin, '收紧后的条目', { restricted: true })],
          next: null, history_total: 2, seq: 2, rev: 'origin-2',
        }), { headers: { Date: new Date(now).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  });
  await waitFor(() => tightenedCursorPage.html().includes('旧条目'), 'initial pre-tightened cursor render');
  tightenedCursorPage.clickButton('data-older');
  await waitFor(() => tightenedCursorPage.html().includes('tp-placeholder'), 'tightened cursor fail-closed');
  assert.equal(tightenedCursorSyncCalls, 0);
});

test('board.js ?view=closed mode and expanded background refresh also origin-sync cleanly without errors', async t => {
  const tOss = '2026-12-25T10:00:00.000Z';
  const tOrigin = '2026-12-25T10:05:00.000Z';
  const now = Date.parse('2026-12-25T10:06:00.000Z');
  t.mock.method(Date, 'now', () => now);

  let viewSyncCalls = 0, viewCursorCalls = 0;
  const viewPacket = (at, items, next, total, seq, rev) => ({
    v: 1, at, now: at, seq, rev,
    viewer: { kind: 'public', device: 'none' },
    link: { state: 'online', basis: 'response' },
    data: { at, view: 'closed', started_at: '2026-12-01T00:00:00Z', items, total, next },
  });
  const viewPage = mountLedgerPage({
    now,
    search: '?view=closed',
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
        { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
      if (href === EDGE_PREFIX + 'ledger?view=closed') {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') {
          viewSyncCalls++;
          return Response.json(viewPacket(tOrigin, [makeHistoryRow('v-1', tOrigin, '视图源站首条')], '50', 2, 2, 'v-origin-2'),
            { headers: { Date: new Date(now).toUTCString() } });
        }
        return Response.json(viewPacket(tOss, [makeHistoryRow('v-old', tOss, '视图旧缓存')], '50', 2, 1, 'v-oss-1'),
          { headers: { Date: new Date(now).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': tOss, 'X-Live-Visitor-Content-Generation': GEN_ID } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50&view=closed') {
        viewCursorCalls++;
        return Response.json(viewPacket(tOrigin, [makeHistoryRow('v-2', tOrigin, '视图源站续页')], null, 2, 2, 'v-origin-2-p2'),
          { headers: { Date: new Date(now).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  });
  await waitFor(() => viewPage.html().includes('视图旧缓存') && viewPage.html().includes('再读 50 件 ›'), 'initial view=closed render');
  viewPage.clickButton('data-viewmore');
  await waitFor(() => viewPage.html().includes('视图源站续页'), 'view=closed origin-synced append');
  assert.ok(viewPage.html().includes('视图源站首条') && viewPage.html().includes('视图源站续页'));
  assert.ok(!viewPage.html().includes('视图旧缓存'));
  assert.ok(!viewPage.html().includes('这一页没读到'));
  assert.equal(viewSyncCalls, 1);
  assert.equal(viewCursorCalls, 1);

  // Expanded background refresh: after user expanded to page 2, a newer OSS poll arrives at T_oss2 while origin is at T_origin3.
  const tOss2 = '2026-12-25T10:10:00.000Z';
  const tOrigin3 = '2026-12-25T10:12:00.000Z';
  const now2 = Date.parse('2026-12-25T10:13:00.000Z');
  let phase = 'oss1', bgSyncCalls = 0;
  const bgPage = mountLedgerPage({
    now: now2,
    fetchHandler: async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('/release-identity.json')) return Response.json({ release_id: 'test' });
      if (href === OSS_DIR) return Response.json({ v: 1, policy: POLICY, rules: RULES, direct_read: false, generations: [] },
        { headers: { Date: new Date(now2).toUTCString(), 'Cache-Control': 'no-store' } });
      if (href === EDGE_PREFIX + 'ledger') {
        if (init?.headers?.['X-Live-Origin-Sync'] === '1') {
          bgSyncCalls++;
          const at = phase === 'oss1' ? tOrigin : tOrigin3;
          return Response.json(makeLedgerPayload(at, {
            history: [makeHistoryRow(`bg-${at}-1`, at, at === tOrigin ? '首轮源站首条' : '后台刷新源站首条')],
            next: '50', history_total: 2, seq: at === tOrigin ? 2 : 4, rev: `rev-${at}`,
          }), { headers: { Date: new Date(now2).toUTCString() } });
        }
        const at = phase === 'oss1' ? tOss : tOss2;
        return Response.json(makeLedgerPayload(at, {
          history: [makeHistoryRow(`bg-${at}-1`, at, at === tOss ? '首轮缓存首条' : '后台缓存首条')],
          next: '50', history_total: 2, seq: at === tOss ? 1 : 3, rev: `rev-${at}`,
        }), { headers: { Date: new Date(now2).toUTCString(), 'X-Live-Source': 'visitor-content', 'X-Live-Visitor-Content-At': at, 'X-Live-Visitor-Content-Generation': GEN_ID } });
      }
      if (href === EDGE_PREFIX + 'ledger?cursor=50') {
        const at = phase === 'oss1' ? tOrigin : tOrigin3;
        return Response.json(makeLedgerPayload(at, {
          history: [makeHistoryRow(`bg-${at}-2`, at, at === tOrigin ? '首轮源站续页' : '后台刷新源站续页')],
          next: null, history_total: 2, seq: at === tOrigin ? 2 : 4, rev: `rev-${at}-p2`,
        }), { headers: { Date: new Date(now2).toUTCString() } });
      }
      throw Error('unexpected fetch: ' + href);
    },
  });
  await waitFor(() => bgPage.html().includes('首轮缓存首条'), 'initial bg OSS1 render');
  bgPage.clickButton('data-older');
  await waitFor(() => bgPage.html().includes('首轮源站续页'), 'first expansion to T_origin');
  assert.equal(bgSyncCalls, 1);

  // Background poll fetches newer T_oss2 from OSS while origin has moved to T_origin3.
  phase = 'oss2';
  await bgPage.sandbox.window.Live.refresh(false, false);
  await waitFor(() => bgPage.html().includes('后台刷新源站续页'), 'background poll origin-synced refresh');
  assert.ok(bgPage.html().includes('后台刷新源站首条') && bgPage.html().includes('后台刷新源站续页'));
  assert.ok(!bgPage.html().includes('这一页没读到'));
  assert.equal(bgSyncCalls, 2);
});

for (const owner of [true, false]) test(`${owner ? '本人' : '访客'}续页在单次超时或历史返回后可重试，迟到的旧请求不覆盖新页`, async () => {
  const now = Date.now(), at = new Date(now).toISOString();
  for (const restored of [false, true]) {
    let release;
    const page = mountLedgerPage({ now, token: owner ? 'x'.repeat(43) : null, fetchHandler: async (url, init) => {
      if (String(url) === OSS_DIR) return Response.json({ direct_read: false, generations: [] });
      if (String(url).includes('release-identity')) return Response.json({ release_id: 'test' });
      const more = String(url).includes('cursor=50');
      if (more && !release) return new Promise(resolve => { release = resolve; });
      if (more && !owner) {
        assert.equal(String(url), EDGE_PREFIX + 'ledger?cursor=50');
        assert.equal(init.headers['X-Cockpit-Device'], undefined);
      }
      return Response.json(makeLedgerPayload(at, {
        history: [makeHistoryRow(more ? 'b' : 'a', at)], history_total: 2, next: more ? null : '50',
        viewer: owner ? { kind: 'owner', device: 'paired' } : undefined,
      }));
    } });
    await waitFor(() => page.html().includes('事项 a'));
    if (!restored) page.sandbox.window.Live.readWait = 50;
    page.clickButton();
    await waitFor(() => release);
    if (restored) page.events.get('pageshow')({ persisted: true });
    await waitFor(() => page.html().includes('点这里重试'));
    assert.doesNotMatch(page.html(), /data-older disabled/);
    page.clickButton();
    await waitFor(() => page.html().includes('事项 b'), '重新取续页');
    release(Response.json({}, { status: 400 }));
    await flush();
    assert.match(page.html(), /事项 b/);
    assert.doesNotMatch(page.html(), /正在补读|点这里重试/);
  }
});

test('账本续页断网、重读首段失败后仍能再点，返回时只恢复已经显示的深度', async () => {
  const now = Date.now(), at = new Date(now).toISOString();
  let failure = 'cursor';
  const page = mountLedgerPage({ now, token: 'x'.repeat(43), fetchHandler: async url => {
    if (String(url).includes('release-identity')) return Response.json({ release_id: 'test' });
    const more = String(url).includes('cursor=50');
    if (more && failure === 'cursor') throw new TypeError('offline');
    if (!more && failure === 'head') return Response.json({}, { status: 500 });
    return Response.json(makeLedgerPayload(at, { history: [makeHistoryRow(more ? 'b' : 'a', at)],
      history_total: 2, next: more ? null : '50', viewer: { kind: 'owner', device: 'paired' } }));
  } });
  await waitFor(() => page.html().includes('事项 a'));
  page.sandbox.window.Live.readWait = 50;
  const retry = () => waitFor(() => /事项 a[\s\S]*data-older>[^<]*点这里重试/.test(page.html()));
  page.clickButton(); await retry();
  page.events.get('doc:click')({ target: { closest: () => true } });
  assert.equal(page.sandbox.history.state.ledger.depth, 1);
  failure = 'head'; page.clickButton(); await retry();
  failure = ''; page.clickButton(); await waitFor(() => page.html().includes('事项 b'));
});
test('选中行在右栏链接居中、缓存返回和加载更早时留在原处，主动滚动后以新位置为准', async () => {
  const now = Date.now(), at = new Date(now).toISOString();
  const page = mountLedgerPage({ now, token: 'x'.repeat(43), fetchHandler: async url => {
    if (String(url).includes('release-identity')) return Response.json({ release_id: 'test' });
    const more = String(url).includes('cursor=50');
    return Response.json(makeLedgerPayload(at, { history: (more ? ['c'] : ['a','b']).map(id => makeHistoryRow(id, at)),
      history_total: 3, next: more ? null : '50', viewer: { kind: 'owner', device: 'paired' } }));
  } });
  await waitFor(() => page.html().includes('事项 b'));
  const { window, history } = page.sandbox;
  const row = (key, y) => ({ dataset: { key }, getBoundingClientRect: () => ({
    top: y - window.scrollY, bottom: y + 40 - window.scrollY }) });
  page.root.querySelectorAll = () => [row('a', 1100), row('b', 1405)];
  window.scrollY = 1000;
  page.clickButton('data-pick', { pick: 'b' });
  const leave = () => page.events.get('doc:click')({ target: { closest: () => true } });
  window.scrollY -= 290;
  leave();
  assert.deepEqual(history.state.ledger.row, { id: 'b', top: 405 });
  page.events.get('pageshow')({ persisted: true });
  await flush();
  assert.equal(window.scrollY, 1000);
  page.events.get('wheel')({});
  window.scrollY += 160;
  leave();
  assert.deepEqual(history.state.ledger.row, { id: 'b', top: 245 });
  const paint = window.LiveTape.paint;
  window.LiveTape.paint = (root, html) => {
    if (!page.html().includes('事项 c') && html.includes('事项 c')) window.scrollY += 2164;
    paint(root, html);
  };
  page.clickButton();
  await waitFor(() => page.html().includes('事项 c'));
  assert.equal(window.scrollY, 1160);
});

test('本人续页断连后保留原稿，重连兑现一次点击，返回按身份恢复深度，撤权清空', async () => {
  const now = Date.now(), at = new Date(now).toISOString(), token = 'x'.repeat(43);
  let attempts = 0, forbidden = false, substitute = false, backup = 0;
  const fetchHandler = async url => {
    const path = String(url), more = path.includes('cursor=50');
    if (path.includes('visitor-content')) backup++;
    if (path.includes('release-identity')) return Response.json({ release_id: 'test' });
    if (forbidden) return Response.json({}, { status: 403 });
    if (substitute && path.endsWith('/ledger')) return Response.json(makeLedgerPayload(at, {
      history: [makeHistoryRow('public', at, '公开改写词')], history_total: 1, next: null, seq: 2,
    }), { headers: { 'X-Live-Source': 'visitor-content' } });
    if (more && !attempts++) return Response.json({ host_off_basis: 'external_dual_probe', host_off_at: at }, { status: 503 });
    const row = makeHistoryRow(more ? 'b' : 'a', at, '同名事项', { outcome: 'recovered', resolution: 'recovered' });
    return Response.json(makeLedgerPayload(at, { history: [row], history_total: 2, next: more ? null : '50',
      viewer: { kind: 'owner', device: 'paired' } }));
  };
  const page = mountLedgerPage({ now, token, fetchHandler });
  await waitFor(() => page.html().includes('同名事项'));
  page.clickButton('data-filter', { filter: 'recovered' });
  page.clickButton();
  await waitFor(() => attempts === 1);
  assert.match(page.html(), /同名事项[\s\S]*data-older disabled>正在读…<\/button>/);
  await waitFor(() => page.html().includes('第 2 件'), '补读成功', 450);
  assert.equal(backup, 0);
  assert.equal(page.sandbox.window.Live.viewerKind(), 'owner');
  page.clickButton('data-pick', { pick: 'b' });
  const { location, history } = page.sandbox;
  const mockRow = (p, y) => ({ dataset: { key: 'b' }, getBoundingClientRect: () => ({
    top: y - p.sandbox.window.scrollY, bottom: y + 70 - p.sandbox.window.scrollY }) });
  page.sandbox.window.scrollY = 4448;
  page.root.querySelectorAll = () => [mockRow(page, 4460)];
  page.events.get('doc:click')({ target: { closest: () => true } });
  assert.deepEqual(history.state.ledger.row, { id: 'b', top: 12 });
  const back = { ...history.state, liveUI: { y: 1250 } };
  const restored = mountLedgerPage({ now, token, fetchHandler, back, search: location.search });
  let top = 4170;
  restored.root.querySelectorAll = () => [mockRow(restored, top)];
  await waitFor(() => restored.sandbox.window.y === 4158);
  top += 290;
  restored.events.get('resizeRows')();
  await waitFor(() => restored.sandbox.window.y === 4448);
  top += 100;
  restored.events.get('resizeRows')();
  restored.events.get('wheel')({});
  await flush();
  assert.equal(restored.sandbox.window.y, 4448);
  assert.match(restored.html(), /data-filter="recovered" aria-pressed="true"[\s\S]*data-key="b" class="is-picked"/);
  const other = mountLedgerPage({ now, token: 'y'.repeat(43), fetchHandler, back, search: location.search });
  await waitFor(() => other.html().includes('同名事项'));
  assert.doesNotMatch(other.html(), /第 2 件/);
  substitute = true;
  await restored.sandbox.window.Live.get('ledger', {}, undefined, true);
  assert.equal(restored.sandbox.window.Live.viewerKind(), 'owner');
  assert.match(restored.html(), /同名事项 · 第 2 件/);
  assert.doesNotMatch(restored.html(), /公开改写词/);
  forbidden = true;
  await restored.sandbox.window.Live.get('ledger', {}, undefined, true);
  assert.doesNotMatch(restored.html(), /同名事项/);
});

test('后退重建后重选同一件等新经过，主表只改标题时两栏同步，旧详情不改回标题', async () => {
  const now = Date.now(), at = new Date(now).toISOString(), viewer = { kind: 'owner', device: 'paired' };
  let seq = 1, reads = 0, release;
  const delay = new Promise(resolve => { release = resolve; });
  const page = mountLedgerPage({ now, token: 't'.repeat(43), back: {}, fetchHandler: async url => {
    if (String(url).includes('release-identity')) return Response.json({ release_id: 'test' });
    const id = String(url).match(/\/ledger\/([ab])/)?.[1];
    const item = makeHistoryRow('a', at, '原名', { broken_30d: 3 });
    const row = { ...item, plain_title: seq === 1 ? '原名' : '新标题' };
    if (id === 'a' && ++reads === 3) await delay;
    return Response.json(makeLedgerPayload(at, { viewer, seq, rev: String(seq) + reads, history_total: 2,
      history: id ? [] : [row, makeHistoryRow('b', at)],
      extraData: id ? { item: { ...item, id, progress_summary: id + '经过' + reads } } : { repeat_fixes: { items: [item] } } }));
  } });
  const pick = id => page.clickButton('data-pick', { pick: id });
  await waitFor(() => page.html().includes('事项 b'));
  pick('a'); await waitFor(() => page.html().includes('a经过1'));
  pick('b'); await waitFor(() => page.html().includes('b经过1'));
  pick('a'); await waitFor(() => page.html().includes('a经过2'), '回到同一件时显示本次读数');
  seq++;
  await page.sandbox.window.Live.get('ledger', {}, undefined, true);
  await waitFor(() => reads === 3, '只改标题也重读经过');
  page.events.get('near')();
  const titles = () => {
    assert.match(page.html(), /lg-detail__t">新标题/);
    assert.match(page.sandbox.repeatBox.querySelector('.lg-repcard__top').innerHTML, /lg-detail__t">新标题/);
  };
  titles();
  release();
  await waitFor(() => page.html().includes('a经过3') && page.sandbox.repeatBox.querySelector('.lg-repcard__top').innerHTML.includes('a经过3'));
  titles();
  assert.equal(reads, 3);
});

test('仅在反复出现里登记的原话让位给单件新标题，公开改写仍用主表', async () => {
  const now = Date.now(), at = new Date(now).toISOString();
  for (const rewritten of [false, true]) {
    const row = { id: 'r', broken_30d: 2, text: '登记原话', visitor_labels: rewritten ? { text: 'rewritten' } : {} };
    const page = mountLedgerPage({ now, fetchHandler: async url => Response.json(makeLedgerPayload(at, { history: [],
      extraData: String(url).includes('/ledger/r') ? { item: { id: 'r', plain_title: '新标题', progress_summary: '已读取' } } : { repeat_fixes: { items: [row] } } })) });
    await waitFor(() => page.sandbox.repeatBox);
    page.events.get('near')();
    const title = () => page.sandbox.repeatBox.querySelector('.lg-repcard__top').innerHTML;
    await waitFor(() => title().includes('已读取'));
    assert.match(title(), rewritten ? /lg-detail__t">登记原话/ : /lg-detail__t">新标题/);
  }
});
test('账本过北京零点重画旧柱标，旧筛选链接回到全部并保留原地址、历史位置', async () => {
  const now = Date.parse('2026-12-25T15:59:59Z'), at = new Date(now).toISOString();
  const page = mountLedgerPage({ now, search: '?outcome=obsolete&kind=repair#history', back: { liveUI: { y: 180 } },
    fetchHandler: async () => Response.json(makeLedgerPayload(at, { history: [makeHistoryRow('ok', at)], history_total: 1,
      extraData: { summary: { days_7: [{ date: '2026-12-25', opened: 2, closed: 1 }] } } })) });
  await waitFor(() => page.html().includes('事项 ok'));
  assert.match(page.html(), /data-filter="" aria-pressed="true"/);
  assert.equal(page.sandbox.location.search + page.sandbox.location.hash, '?kind=repair#history');
  assert.equal(page.events.get('marked'), '?kind=repair');
  assert.equal(page.sandbox.history.state.liveUI.y, 180);
  assert.match(page.html(), />今天<\/text>/);
  page.sandbox.Date.now = () => now + 1000;
  page.events.get('midnight')();
  assert.doesNotMatch(page.html(), />今天<\/text>/);
  assert.match(page.html(), />12-25<\/text>/);
});

test('本人账本与单件轮询失权，移除反复出现和单件标题、状态、正文及原始记录', async () => {
  const now = Date.now(), at = new Date(now).toISOString(), viewer = { kind: 'owner', device: 'paired' };
  const item = { id: 'sample', plain_title: '本人标题', text: '原始正文', broken_30d: 3, last_at: at };
  for (const status of [401, 403]) {
    let denied = false;
    const fetchHandler = async url => String(url).includes('release-identity') ? Response.json({ release_id: 'test' })
      : denied ? Response.json({}, { status }) : Response.json(makeLedgerPayload(at, { viewer, history: [], history_total: 0,
        extraData: { item, repeat_fixes: { items: [item] } } }));
    const opts = { now, token: 't'.repeat(43), fetchHandler };
    const board = mountLedgerPage(opts).sandbox, issue = mountLedgerPage({ ...opts, issue: item.id }).sandbox;
    const { getElementById: el } = issue.document;
    await waitFor(() => board.repeatBox && issue.document.title?.includes(item.plain_title) && el('side').innerHTML.includes(item.text));
    const box = board.repeatBox, state = el('hero').querySelector('[data-part="state"]');
    assert.match(box.querySelector('.lg-repcard__top').innerHTML, /本人标题/);
    assert.ok(state.innerHTML && el('three').innerHTML && el('steps').innerHTML);
    denied = true;
    await Promise.all([board.window.Live.get('ledger', {}, undefined, true), issue.window.Live.get('ledger/sample', null, undefined, true)]);
    assert.equal(issue.document.title, '账本一件 · 实况');
    assert.doesNotMatch([board.document.title, el('hero').querySelector('[data-part="head"]').innerHTML].join(''), /本人标题|原始正文/);
    assert.ok(box.removed && !box.innerHTML && !Object.keys(box.parts).length);
    for (const node of [state, el('three'), el('steps'), el('side')]) assert.equal(node.innerHTML, '');
    assert.equal(el('steps-foot').textContent, '');
  }
});
