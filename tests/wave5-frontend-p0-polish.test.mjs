import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { harness, src } from './live-client-harness.mjs';

const flush = () => new Promise(setImmediate);
const noop = () => {};
const take = (text, from, to) => {
  const start = text.indexOf(from), end = text.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `slice missing: ${from} -> ${to}`);
  return text.slice(start, end);
};

function uiEnv(clockIso = '2027-01-01T00:05:00+08:00', offline = false) {
  const window = { Live: { offline: () => offline, clock: () => clockIso }, addEventListener: noop, removeEventListener: noop };
  const ctx = vm.createContext({
    window,
    document: { documentElement: { childNodes: [], dataset: {} }, addEventListener: noop, removeEventListener: noop, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ className: '', textContent: '', innerHTML: '', content: { nodeType: 11, firstChild: null, childNodes: [], querySelectorAll: () => [] }, remove: noop }) },
    location: { pathname: '/live/', href: 'https://wly0829.cn/live/' },
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    matchMedia: () => ({}),
    MutationObserver: class { observe() {} },
    URL, URLSearchParams, Intl, Date, performance, queueMicrotask, requestAnimationFrame: fn => fn(), setTimeout, clearTimeout,
  });
  for (const name of ['live-wait', 'live-ui']) vm.runInContext(src('_lib/' + name), ctx);
  return { ctx, window, U: window.LiveUI };
}

test('Fix 1: 双向切版都清 previous；超过 24h 的旧 previous 拒绝使用；/live/chats/ 断连立即撤掉 previous', () => {
  // 1a. live-view-switch clears previous on both public -> owner and owner -> public switches.
  for (const startView of ['owner', 'public']) {
    const { env } = harness('backups/', true, '');
    const saved = new Map([['wly-live-view', startView]]);
    const button = { lastChild: {}, classList: { toggle: noop, add: noop, remove: noop }, setAttribute: noop, removeAttribute: noop, style: { setProperty: noop } };
    const bar = { dataset: {}, querySelector: s => s === '#wly-preview-view' ? button : { prepend: noop } };
    let cleared = 0;
    Object.assign(env.document, { head: { append: noop }, getElementById: () => bar, createElement: () => ({}) });
    Object.assign(env, {
      MutationObserver: class { disconnect() {} }, dispatchEvent: noop, Event, requestAnimationFrame: noop,
      setTimeout: noop,
      sessionStorage: { getItem: k => saved.get(k), setItem: (k, v) => saved.set(k, v), removeItem: k => saved.delete(k) },
    });
    env.window.Live = { clearPrevious: () => cleared++, rateLimited: () => false, offline: () => false };
    vm.runInNewContext(src('_lib/live-view-switch'), env);
    env.window.LiveView.shown(startView, true, false);
    button.onclick();
    assert.equal(cleared, 1, `direction from ${startView} must clear previous`);
  }

  // 1b. >24h stale previous rejected in attachPrevious, and /live/chats/ offline drops previous immediately.
  const instrumented = src('_lib/live-client').replace('window.Live = {', `window.Live = {
    entry, emit, attachPrevious,
    seedPrevious(e, row) { previousViewer = { kind: 'owner', device: 'ok' }; previousRows.set(recordKey(e), row); setPreviousAt(row.at); },
    setOffline(e) { observedConnection(e, { state: 'offline', basis: 'response', reason: 'unreachable' }); },`);
  {
    const { live, env } = harness('', true, instrumented);
    env.Event = Event; env.document.documentElement = { classList: { toggle: noop } }; env.window.dispatchEvent = noop;
    const e = live.entry('home');
    e.listeners.add({ callbacks: {} });
    const oldAt = new Date(Date.now() - 25 * 3600 * 1000).toISOString();
    live.seedPrevious(e, { page: '/live', key: 'home', path: 'home', identity: e.identity, at: oldAt, sampleAt: oldAt, data: { stale: true } });
    live.attachPrevious(e);
    assert.equal(e.previous, undefined, '>24h stale previous must not attach');
  }
  {
    const { live, env } = harness('chats/', true, instrumented);
    env.Event = Event; env.document.documentElement = { classList: { toggle: noop } }; env.window.dispatchEvent = noop;
    const e = live.entry('chats');
    e.listeners.add({ callbacks: {} });
    const recentAt = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    live.seedPrevious(e, { page: '/live/chats', key: undefined, path: 'chats', identity: e.identity, at: recentAt, sampleAt: recentAt, data: { old: true } });
    e.previous = { path: 'chats', at: recentAt, data: { old: true } };
    live.setOffline(e);
    const state = live.emit(e);
    assert.equal(state.offline, true);
    assert.equal(live.previousAt(), null, 'offline /live/chats/ must drop previous immediately');
    assert.equal(state.meta.source === 'previous', false);
  }
});

test('Fix 2: home HTTP 200 q=partial / 缺卡用 5s->10s 短周期快重读而非 60s，且页头诚实提示未齐', async () => {
  const { live, env } = harness('', false);
  const delays = [], callbacks = [];
  env.setTimeout = (fn, ms) => { delays.push(ms); callbacks.push({ fn, ms }); return { unref: noop }; };
  env.clearTimeout = noop;
  const now = new Date().toISOString();
  const fullData = {
    q: 'ok', at: now,
    computer: { q: 'ok' }, needs: { q: 'ok' }, ledger: { q: 'ok' }, tasks: { q: 'ok', card: { q: 'ok' } },
    chats: { q: 'ok' }, agents: { q: 'ok' }, automation: { q: 'ok' }, phone: { q: 'ok' }, backups: { q: 'ok' }, projects: { q: 'ok' },
  };
  const partialData = {
    ...fullData, q: 'partial',
    computer: { read_error: true }, phone: { q: 'error' }, backups: null,
  };
  let seq = 0, mode = 'partial';
  env.fetch = async url => {
    if (url.startsWith('/release-identity')) return Response.json({});
    seq++;
    return Response.json({ v: 1, seq, rev: String(seq), at: now, now, link: { state: 'online' },
      viewer: { kind: 'owner', device: 'ok' }, data: mode === 'partial' ? partialData : fullData });
  };
  let last;
  live.watch('home', null, { link: s => last = s });
  await flush();
  assert.ok(delays.includes(5000), 'first partial retry must schedule 5s backoff');
  assert.ok(!delays.includes(60000), 'must not fall back to 60s wait');
  assert.deepEqual([...last.conn.homeIncomplete.cards], ['电脑', '手机', '备份']);
  const firstNextDelta = Date.parse(last.nextAt) - Date.now();
  assert.ok(firstNextDelta > 0 && firstNextDelta <= 6000, `nextAt should be ~5s, got ${firstNextDelta}ms`);

  // Trigger 5s retry -> still partial -> backs off to 10s.
  const retry5s = callbacks.findLast(c => c.ms === 5000);
  retry5s.fn();
  await flush();
  assert.ok(delays.includes(10000), 'second partial retry must schedule 10s backoff');
  assert.deepEqual([...last.conn.homeIncomplete.cards], ['电脑', '手机', '备份']);

  // Trigger 10s retry -> now full -> clears homeIncomplete and returns to normal cadence.
  mode = 'full';
  const retry10s = callbacks.findLast(c => c.ms === 10000);
  retry10s.fn();
  await flush();
  assert.equal(last.conn.homeIncomplete, undefined);
  const fullNextDelta = Date.parse(last.nextAt) - Date.now();
  assert.ok(fullNextDelta > 50000, `full home should return to 60s cadence, got ${fullNextDelta}ms`);

  // Verify topbar honest incomplete label persists after manual refresh 5s expiry while still incomplete.
  let clickHandler = null;
  const uiTimers = [];
  const atEl = {
    nodeType: 1, firstChild: null, childNodes: [], matches: () => false, getAttribute: () => null,
    disabled: true, title: '', attrs: {}, classes: new Set(),
    classList: { toggle(c, v) { v ? atEl.classes.add(c) : atEl.classes.delete(c); }, add(c) { atEl.classes.add(c); }, remove(c) { atEl.classes.delete(c); } },
    setAttribute(k, v) { atEl.attrs[k] = v; }, removeAttribute(k) { delete atEl.attrs[k]; },
    addEventListener(type, fn) { if (type === 'click') clickHandler = fn; }, querySelector: () => null, append: noop,
  };
  const askEl = { disabled: true, addEventListener: noop };
  const barDom = { querySelector: s => s === '.live-at' ? atEl : s === '.live-ask' ? askEl : null, querySelectorAll: () => [] };
  const { ctx } = uiEnv('2026-12-30T14:30:00+08:00', false);
  ctx.document.querySelector = s => s === '.topbar__group--right' ? barDom : null;
  ctx.getComputedStyle = () => ({ getPropertyValue: () => '0ms' });
  ctx.setTimeout = (fn, ms) => { uiTimers.push({ fn, ms }); if (ms <= 0) fn(); return { unref: noop }; };
  ctx.clearTimeout = noop;
  ctx.window.Live.refresh = async () => ({
    ok: true, missed: 3, parts: [], readings: [{ path: 'home', at: '2026-12-30T14:30:00+08:00' }],
    homeMiss: { cards: ['电脑', '手机', '备份'], all: false, kept: false },
  });
  const bar = ctx.window.LiveUI.topbar({ ask: () => '' });
  bar.set({
    viewer: { kind: 'owner' }, meta: { source: 'net', status: 200 }, phase: 'ready', data: partialData,
    readingAt: '2026-12-30T14:30:00+08:00', readingPath: 'home',
    conn: { stage: 'online', homeIncomplete: { cards: ['电脑', '手机', '备份'], partial: true } },
  });
  assert.match(atEl.attrs['aria-label'], /14:30 读到 · 3 张卡未齐/);
  assert.match(atEl.title, /电脑、手机、备份暂未读齐/);
  // Click manual refresh -> 5s feedback shows card miss -> after 5s expiry still shows honest incomplete label!
  await clickHandler();
  assert.match(atEl.attrs['aria-label'], /电脑等 3 张卡没读到|电脑、手机、备份没读到/);
  const expiry = uiTimers.findLast(t => t.ms === 5000);
  assert.ok(expiry, '5s manual refresh result timer must be registered');
  expiry.fn();
  assert.match(atEl.attrs['aria-label'], /14:30 读到 · 3 张卡未齐/);
  assert.match(atEl.title, /电脑、手机、备份暂未读齐/);
  // Once full home arrives, topbar returns to clean HH:MM 读到.
  bar.set({
    viewer: { kind: 'owner' }, meta: { source: 'net', status: 200 }, phase: 'ready', data: fullData,
    readingAt: '2026-12-30T14:31:00+08:00', readingPath: 'home',
    conn: { stage: 'online' },
  });
  assert.equal(atEl.attrs['aria-label'], '14:31 读到');
  assert.equal(atEl.title, '点一下重读');
});

test('Fix 3: restartReading 访客未上架不发 404，非访客域不发请求，直读开启或显式上架后正常读数', async () => {
  // 3a. Non-visitor host sends 0 requests.
  {
    const { live, env } = harness('', false);
    const urls = [];
    env.fetch = async url => { urls.push(url); return new Response(null, { status: 404 }); };
    assert.equal(await live.restartReading(), null);
    assert.equal(urls.length, 0);
  }
  // 3b. Visitor host when direct_read is false OR explicit groups excludes restart sends 0 requests to restart.state.json.
  const now = '2026-12-30T08:00:00Z';
  const id = 'a'.repeat(32), rules = 'b'.repeat(64), policy = 'policy-11';
  const json = value => Response.json(value, { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
  for (const [route, dirBody] of [
    ['', { v: 1, policy, rules, direct_read: false, generations: [{ id, at: now, routes: { home: 'x'.repeat(64) } }] }],
    ['computer/', { v: 1, policy, rules, direct_read: true, groups: ['items'], generations: [{ id, at: now, routes: { home: 'x'.repeat(64) } }] }],
  ]) {
    const { live, env } = harness(route, true);
    const urls = [];
    env.fetch = async url => {
      urls.push(url);
      if (url.endsWith('/index.json')) return json(dirBody);
      throw Error('unexpected fetch: ' + url);
    };
    assert.equal(await live.restartReading(), null);
    assert.equal(urls.some(u => u.includes('restart')), false);
    // Second call within 25s reuses cachedDirectory with 0 extra fetches.
    assert.equal(await live.restartReading(), null);
    assert.equal(urls.length, 1);
  }
  // 3c & 3d. Visitor host reads groups/v1/restart.state.json both when groups explicitly lists restart AND on production index.json (direct_read: true, no groups bag).
  const validUntil = Math.floor(Date.parse(now) / 1000) + 120;
  for (const dirBody of [
    { v: 1, policy, rules, direct_read: true, groups: ['restart'], generations: [{ id, at: now, routes: {} }] },
    { v: 1, policy, rules, direct_read: true, generations: [{ id, at: now, routes: { home: 'x'.repeat(64) } }] },
  ]) {
    const { live, env } = harness('computer/', true);
    env.fetch = async url => {
      if (url.endsWith('/index.json')) return json(dirBody);
      if (url.endsWith('/groups/v1/restart.state.json')) return json({ v: 1, state: 'ready', group: 'restart', generation: id, rules, valid_until: validUntil });
      if (url.endsWith(`/groups/v1/restart-${id}.json`)) return json({
        v: 1, state: 'ready', group: 'restart', generation: id, rules, prepared_at: now, valid_until: validUntil,
        routes: { 'computer/restart': { v: 1, seq: 1, at: now, link: { state: 'online' }, viewer: { kind: 'public', device: 'none' }, data: { interrupt: { q: 'ok', count: 0, at: now } } } },
      });
      throw Error('unexpected url: ' + url);
    };
    const res = await live.restartReading();
    assert.equal(res.impact.count, 0);
    assert.equal(res.until, validUntil * 1000);
  }
});

test('Fix 4A: 全站跨北京零点与跨年（2026-12-31 -> 2027-01-01）日期对齐', () => {
  const newYearNow = '2027-01-01T00:05:00+08:00';
  const prevYearEve = '2026-12-31T23:59:00+08:00';
  const sameDay = '2027-01-01T00:02:00+08:00';
  const sameYearPrev = '2026-12-30T23:59:00+08:00';
  const sameYearNow = '2026-12-31T00:05:00+08:00';

  // live-ui: cutoffStamp, archiveStamp, ago
  const { U } = uiEnv(newYearNow, false);
  assert.equal(U.cutoffStamp(sameDay, undefined, newYearNow, false), '00:02');
  assert.equal(U.cutoffStamp(prevYearEve, undefined, newYearNow, false), '2026-12-31 23:59');
  assert.equal(U.cutoffStamp('2026-12-31', 'date', newYearNow, false), '2026-12-31');
  assert.equal(U.cutoffStamp(sameYearPrev, undefined, sameYearNow, false), '12-30 23:59');
  assert.equal(U.ago('2026-12-28T10:00:00+08:00', newYearNow), '2026-12-28');
  assert.equal(U.ago('2026-12-30T08:00:00+08:00', '2027-01-01T00:05:00+08:00'), '2026-12-30 08:00');
  assert.equal(U.ago('2026-12-31T00:01:00+08:00', '2027-01-01T00:05:00+08:00'), '昨天 00:01');

  // live-client: shortStamp
  const clientSrc = src('_lib/live-client');
  const shortStamp = vm.runInNewContext(
    `const clock = () => '${newYearNow}';` +
    take(clientSrc, 'const time = (() =>', 'const detailReadTime =') + 'shortStamp',
    { Intl, Date }
  );
  assert.equal(shortStamp(sameDay), '00:02');
  assert.equal(shortStamp(prevYearEve), '2026-12-31 23:59');

  // l1.js: recordStamp & dayLabel
  const homeSrc = src('l1');
  const recordStamp = vm.runInNewContext(
    `const U = window.LiveUI, source = 'net', home = {}, lastState = {}, join = a => a.filter(Boolean).join(' · ');` +
    take(homeSrc, 'const day = value =>', 'const reconnecting =') + 'recordStamp',
    { window: { Live: { clock: () => newYearNow, stamp: U.cutoffStamp }, LiveUI: U }, Intl, Date }
  );
  assert.equal(recordStamp(prevYearEve), '2026-12-31 23:59');
  assert.equal(recordStamp(sameDay), '00:02');
  const dayLabel = vm.runInNewContext(
    take(homeSrc, 'const day = value =>', ';') + ';' + take(homeSrc, 'const dayLabel = (row', 'const screenLabel') + 'dayLabel',
    { U, Intl, Date: class extends Date { static now() { return Date.parse(newYearNow); } } }
  );
  assert.equal(dayLabel({ at: prevYearEve }).trim(), '2026-12-31');
  assert.equal(dayLabel({ at: sameDay }), '今天');

  // computer/page.js: stampAt (online cross-day MUST include date, cross-year MUST include 4-digit year), dated, chartSummary
  const compSrc = src('computer/page');
  const compHelpers = vm.runInNewContext(
    take(compSrc, 'const iso = time =>', 'const gb = v =>') + '({ dateAt, dateTimeAt, stampAt, dated })',
    { U, offline: () => false, window: { Live: { clock: () => newYearNow } }, Date }
  );
  assert.equal(compHelpers.stampAt(sameDay), '00:02');
  assert.equal(compHelpers.stampAt(prevYearEve), '2026-12-31 23:59');
  assert.equal(compHelpers.dated('最近一次记录于 23:59', prevYearEve), '最近一次记录于 2026-12-31 23:59');
  const compSameYear = vm.runInNewContext(
    take(compSrc, 'const iso = time =>', 'const gb = v =>') + '({ stampAt, dated })',
    { U, offline: () => false, window: { Live: { clock: () => sameYearNow } }, Date }
  );
  assert.equal(compSameYear.stampAt(sameYearPrev), '12-30 23:59');
  assert.equal(compSameYear.dated('最近一次记录于 23:59', sameYearPrev), '最近一次记录于 12-30 23:59');

  // live-tape.js + ledger/board.js no double-year prefix
  const tapeSrc = src('_lib/live-tape');
  const tapeCtx = vm.createContext({
    window: { LiveUI: U, Live: { clock: () => newYearNow } },
    location: { search: '', origin: 'https://wly0829.cn' },
    document: { addEventListener: noop },
    URL, URLSearchParams, Intl, Date,
  });
  vm.runInContext(tapeSrc, tapeCtx);
  const T = tapeCtx.window.LiveTape;
  assert.equal(T.when(prevYearEve), '2026-12-31 23:59');
  assert.equal(T.day(prevYearEve), '2026-12-31');
  assert.equal(T.when(sameDay), '00:02');
  const ledgerSrc = src('ledger/board');
  const ledgerWhen = vm.runInNewContext(
    take(ledgerSrc, 'const yearPrefix =', 'const readings =') + 'when',
    { T, Live: { clock: () => newYearNow }, Date }
  );
  assert.equal(ledgerWhen(prevYearEve), '2026-12-31 23:59');

  // automation/board.js: pausedText, usageDay, zhDate, plan (plan keeps recurring schedule year-free!)
  const auBoardSrc = src('automation/board');
  const auHelpers = vm.runInNewContext(
    `const today = () => T.dayKey(Live.clock());` +
    take(auBoardSrc, 'const untilIso =', 'function setFilter') +
    take(auBoardSrc, 'const zhDate =', 'function timerNext') +
    '({ pausedText, zhDate, plan })',
    { T, Live: { clock: () => '2026-12-31T23:50:00+08:00' }, clock: T.clock, Date }
  );
  assert.match(auHelpers.pausedText('2027-01-01T08:00:00+08:00'), /2027 年 1 月 1 日/);
  assert.equal(auHelpers.zhDate('2027-01-01T08:00:00+08:00'), '2027 年 1 月 1 日');
  assert.equal(auHelpers.plan({ period: '每年', next_beijing_weekday: '周五', next_beijing_time: '08:00', next_nominal_at: '2027-01-01T08:00:00+08:00' }), '每年 1 月 1 日 08:00');

  // automation/page.js: time() cross-year
  const auPageSrc = src('automation/page');
  const auTime = vm.runInNewContext(
    `const clock = () => '${newYearNow}';` +
    take(auPageSrc, 'const bjDay =', 'function today(') + 'time',
    { U, esc: U.esc, viewer: 'public', Date }
  );
  assert.equal(auTime(prevYearEve), '2026-12-31 23:59');
  assert.equal(auTime(sameDay), '00:02');

  // project/equipment.js: dynamic currentYear across New Year
  const eqSrc = src('project/equipment');
  let nowClock = '2026-12-31T23:55:00+08:00';
  const eqDate = vm.runInNewContext(
    take(eqSrc, 'const fmt = new Intl', 'const icons =') +
    take(eqSrc, 'const date = (value', 'const number =') + 'date',
    { Intl, Date, window: { Live: { clock: () => nowClock } } }
  );
  assert.equal(eqDate('2026-12-31T23:50:00+08:00'), '12月31日 23:50');
  nowClock = '2027-01-01T00:05:00+08:00';
  assert.equal(eqDate('2026-12-31T23:50:00+08:00'), '2026年12月31日 23:50');
});

test('Fix 4B: 非首页多资源单卡撤回只清被撤资源及派生详情，保留同页其他获准公开备用；共享对话页仍立即全清', async () => {
  const instrumented = src('_lib/live-client').replace('window.Live = {', `window.Live = {
    entry, emit, backup(file) { fallbackFile = file; }, fallback() { return fallbackFile; },`);
  const at = '2026-12-30T10:00:00+08:00';
  const viewer = { kind: 'public', device: 'none' };
  const pkt = (data, seq = 1) => ({ v: 1, seq, rev: String(seq), at, now: at, viewer, link: { state: 'online' }, data });

  // 4B-1: /live/computer/ revoking computer/apps preserves computer & computer/exits fallback.
  {
    const { live, calls } = harness('computer/', false, instrumented);
    live.watch('computer', null, {});
    live.watch('computer/exits', null, {});
    live.watch('computer/apps', null, {});
    for (const call of calls.splice(0)) call.resolve(Response.json(pkt({ ok: 1 })));
    await flush();
    live.backup({
      last: 'gen1',
      resources: { computer: pkt({ card: 'computer' }), 'computer/exits': pkt({ card: 'exits' }), 'computer/apps': pkt({ card: 'apps' }) },
      selected: new Map([['computer', {}], ['computer/exits', {}], ['computer/apps', {}]]),
    });
    const rev = live.refreshPath('computer/apps');
    calls.shift().resolve(Response.json({ error: 'live_publication_revoked' }, { status: 503 }));
    await rev;
    assert.equal(live.entry('computer/apps').data, null);
    assert.equal(live.entry('computer/apps').publicationRevoked, true);
    assert.equal(live.fallback().resources['computer/apps'], undefined);
    assert.ok(live.fallback().resources.computer, 'computer fallback must remain intact');
    assert.ok(live.fallback().resources['computer/exits'], 'computer/exits fallback must remain intact');
  }

  // 4B-2: /live/items/ revoking items purges items + dependent public itemDetail, preserves reports & items/closed.
  {
    const { live, calls } = harness('items/', false, instrumented);
    live.watch('items', null, {});
    live.watch('reports', null, {});
    live.watch('items/item-1', null, {});
    for (const call of calls.splice(0)) call.resolve(Response.json(pkt({ id: 'item-1', items: [] })));
    await flush();
    live.backup({
      last: 'gen2',
      resources: { items: pkt({ items: [] }), reports: pkt({ items: [{ id: 'r1' }] }), 'items/closed': pkt({ items: [] }) },
    });
    const rev = live.refreshPath('items');
    calls.shift().resolve(Response.json({ error: 'live_publication_revoked' }, { status: 503 }));
    await rev;
    assert.equal(live.entry('items').data, null);
    assert.equal(live.entry('items/item-1').data, null, 'dependent public itemDetail must be cleared immediately');
    assert.equal(live.fallback().resources.items, undefined);
    assert.ok(live.fallback().resources.reports, 'independent reports fallback must stay intact');
    assert.ok(live.fallback().resources['items/closed'], 'independent items/closed fallback must stay intact');
  }

  // 4B-3: /live/chats/ shared chat revocation still immediately resets entire fallbackFile.
  {
    const { live, calls } = harness('chats/', false, instrumented);
    live.watch('chats', null, {});
    live.watch('chats', { window: '72h' }, {});
    for (const call of calls.splice(0)) call.resolve(Response.json(pkt({ items: [] })));
    await flush();
    live.backup({
      last: 'gen3',
      resources: { chats: pkt({ items: [] }), 'chats?window=72h': pkt({ items: [] }) },
    });
    const rev = live.refreshPath('chats?window=72h');
    calls.shift().resolve(Response.json({ error: 'live_publication_revoked' }, { status: 503 }));
    await rev;
    assert.equal(live.fallback(), null, 'shared chat page must still reset entire fallback on revocation');
  }
});

test('Fix 5B: computer/page.js throttle 离线不锁死 aria-busy，且 machine 同时观察 .grp__head 与 .grp__extra', () => {
  const compSrc = src('computer/page');
  const readStates = [];
  const throttleFn = vm.runInNewContext(
    take(compSrc, 'function throttle(el)', 'let exits = null') + 'throttle',
    {
      V: { timeline: () => ({ set: noop }) },
      U: { reading: () => ({ set: s => readStates.push(s), done: noop }), waitMissingHtml: () => '', ghost: { chart: () => '' } },
      chartStartedAt: () => undefined,
      series: () => null,
      chartStates: new Map(),
      shownChartGroups: new Map(),
      chartDone: new Set(),
      savedChartsRead: () => false,
      offline: () => true,
      charts: null,
    }
  );
  throttleFn({ innerHTML: '', lastElementChild: {} });
  assert.deepEqual(JSON.parse(JSON.stringify(readStates)), [{ phase: 'gone' }]);

  const targetsSrc = take(compSrc, 'function updateChartTargets()', 'function timedSeries(');
  assert.match(targetsSrc, /cpuCard\?\.querySelector\('\.grp__head'\),\s*cpuCard\?\.querySelector\('\.grp__extra'\)/);
});
