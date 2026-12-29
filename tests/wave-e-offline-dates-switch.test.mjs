import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { harness, src } from './live-client-harness.mjs';

const flush = () => new Promise(setImmediate), noop = () => {};
const at = '2026-12-28T15:59:00Z', now = '2026-12-28T16:01:00Z';
const id = 'a'.repeat(32), rules = 'b'.repeat(64), audience = 'c'.repeat(64), file = 'd'.repeat(64), policy = 'policy-11';
const json = value => Response.json(value, { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
const packet = (data, owner = false) => ({ v: 1, seq: 2, at, now, data, link: { state: 'online' },
  viewer: owner ? { kind: 'owner', device: 'ok' } : { kind: 'public', device: 'none' } });
const proof = () => json({ v: 1, at, seq: 2, metadata_only: true, publication: { policy, rules, audience } });
const index = routes => json({ v: 1, policy, rules, offline_generation: id, generations: [{ id, at, routes }] });
const limit = () => new Response(null, { status: 429 });

function page(view, path = 'backups/') {
  const { env } = harness(path, true, '');
  const saved = new Map([['wly-live-view', view]]), notices = [], timers = new Map();
  const button = { lastChild: {}, classList: { toggle: noop, add: noop, remove: noop }, setAttribute: noop,
    removeAttribute: noop, style: { setProperty: noop } };
  const bar = { dataset: {}, querySelector: s => s === '#wly-preview-view' ? button : { prepend: noop } };
  Object.assign(env.document, { head: { append: noop }, getElementById: () => bar, createElement: () => ({}) });
  Object.assign(env, { MutationObserver: class { disconnect() {} }, dispatchEvent: noop, Event, requestAnimationFrame: noop,
    setTimeout: (fn, ms) => { timers.set(ms, fn); }, sessionStorage: {
      getItem: k => saved.get(k), setItem: (k, v) => saved.set(k, v), removeItem: k => saved.delete(k) } });
  env.window.SiteNotice = (head, text) => { notices.push(head + text); return { set: noop, close: noop }; };
  vm.runInNewContext(src('_lib/live-view-switch'), env);
  vm.runInNewContext(src('_lib/live-client'), env);
  return { env, button, saved, notices, timers, live: env.window.Live, view: env.window.LiveView };
}

test('断线没拿到任何版本时重读本人版，真实确认期间仍可切公开版，失效配对不切版', () => {
  const p = page('owner', 'usage/');
  const calls = [];
  p.live.refresh = (...args) => calls.push(args);
  p.view.shown(null, true);
  p.button.onclick();
  assert.equal(p.saved.get('wly-live-view'), 'owner');
  assert.deepEqual(calls, [[false, 'manual']]);
  assert.match(p.notices[0], /已是本人模式.*只在电脑上.*自动恢复/);
  assert.ok(!p.timers.has(450));
  p.view.owner({ device: 'invalid' });
  p.button.onclick();
  assert.equal(calls.length, 1);
  const other = page('owner');
  other.view.shown(null, false);
  other.button.onclick();
  assert.equal(other.saved.get('wly-live-view'), 'public');
  assert.ok(other.timers.has(450));
});

test('主动公开后点回本人，实况、手册和规则都留在原页，并在直连失败时说明', () => {
  for (const path of ['backups/', '../guides/', '../rules/']) {
    const p = page('public', path);
    let reads = 0;
    p.live.refresh = p.view.retryOwner = () => { reads++; p.view.shown('public', true, true); };
    p.view.shown('public', true, path === 'backups/');
    p.button.onclick();
    assert.equal(p.saved.get('wly-live-view'), 'owner');
    assert.equal(reads, 1);
    assert.match(p.notices[0], /已切回本人模式.*本人数据只在电脑上.*自动恢复/);
    assert.ok(!p.timers.has(450));
  }
});

test('访客或本人命中边缘限流时，点击切回/重连都立即清限流直连且不误报限流，都不刷新文档', async () => {
  for (const choice of ['owner', 'public']) {
    const p = page(choice);
    const reads = [];
    let recovered = false, state, connPushes = 0;
    p.env.fetch = async (url, init) => {
      if (url.endsWith('/index.json')) return index({ backups: file });
      if (url.endsWith('/fallback.json')) return proof();
      if (url.endsWith('.json.gz')) return json(packet({ at }));
      if (url.startsWith('/release-identity')) return json({});
      reads.push(init.headers['X-Cockpit-Device']);
      return recovered ? json(packet({ at: now }, true)) : limit();
    };
    p.live.watch('backups', null, { link: s => state = s });
    await flush();
    assert.equal(state.viewer.kind, 'public');
    assert.equal(p.button.lastChild.textContent, '公开版');
    if (choice === 'owner') assert.match(state.conn.say, /2026-12-28 23:59.*公开备用.*本人数据只在电脑上.*自动恢复本人版/);
    recovered = true;
    const pushedDuringSync = [];
    p.env.window.LiveUI = { connection: s => { state = s; connPushes++; pushedDuringSync.push(s.conn?.say || ''); } };
    p.button.onclick();
    // resumeOwner 同步清理旧公开备用，本人主包返回前不会把旧公开备用横幅重推上屏。
    assert.ok(!pushedDuringSync.some(text => /公开备用/.test(text)));
    await flush();
    assert.equal(p.notices.length, 0);
    assert.equal(p.saved.get('wly-live-view'), 'owner');
    assert.equal(p.view.isPublic(), false);
    assert.ok(!p.timers.has(450));
    assert.equal(reads.length, 2);
    assert.equal(p.live.rateLimited(), false);
    assert.equal(reads[1], 'x'.repeat(43));
    assert.equal(state.viewer.kind, 'owner');
    assert.equal(p.button.lastChild.textContent, '本人版');
    assert.ok(connPushes >= 1);
  }
});

test('主组和目录分别核准，缺键补取、目录撤回及新组合包都保住主表', async () => {
  for (const [page, group, main, detail, data] of [
    ['projects/', 'projects', 'projects?state=active', 'projects?state=frozen', { items: [], total: 0 }],
    ['projects/', 'projects', 'projects?state=active', 'projects/changes', { items: [], total: 0 }],
    ['security/', 'security', 'computer/security', 'computer/security?range=7d', { audit_pages: {} }],
    ['automation/category/', 'automation', 'automation', 'automation/runs?category=ai-commitments', { categories: [] }]
  ]) {
    const { live, env } = harness(page, true);
    const seen = new Map(), alias = packet({ tag: '明细' });
    let outage = false, revoked = false, both = false, dirs = 0, leaked = false;
    env.fetch = async (url, init) => {
      if (!url.includes('.oss.')) return limit();
      leaked ||= init.credentials !== 'omit' || !!init.headers?.['X-Cockpit-Device'];
      if (outage && url.endsWith('/index.json')) return new Response(null, { status: 503 });
      if (url.endsWith('/index.json')) { dirs++; return index(revoked ? {} : { [detail]: file }); }
      if (url.endsWith('/fallback.json')) return proof();
      if (url.endsWith('.json.gz')) return json(alias);
      const generation = both ? 'e'.repeat(32) : id;
      return json({ v: 1, group, generation, rules, state: 'ready', prepared_at: at, offline_generation: generation,
        routes: { [main]: packet({ ...data, tag: '主表' }), ...(both && { [detail]: alias }) } });
    };
    for (const key of [main, detail]) {
      const [path, params] = key.split('?');
      live.watch(path, params, { link: s => seen.set(key, s.data?.tag) });
    }
    await flush();
    assert.equal(seen.get(main), '主表', main);
    assert.equal(seen.get(detail), '明细', detail);
    assert.equal(leaked, false);
    assert.equal(dirs, 2);
    outage = true;
    await live.refreshPath(main, true); await flush();
    assert.equal(seen.get(detail), '明细');
    outage = false; revoked = true;
    await live.refreshPath(main, true); await flush();
    assert.equal(seen.get(detail), undefined);
    assert.equal(seen.get(main), '主表');
    if (group === 'automation') continue;
    both = true; dirs = 0;
    await live.refreshPath(main, true); await flush();
    assert.equal(seen.get(detail), '明细');
    assert.equal(dirs, 0);
  }
});

test('智能体开场不读离线目录', async () => {
  const { live, env } = harness('agents/opening/', true);
  const urls = [];
  env.fetch = async url => { urls.push(url); return limit(); };
  live.watch('agents/startup', {}, {});
  await flush();
  assert.ok(urls.some(url => url.endsWith('/agents/startup')));
  assert.ok(!urls.some(url => url.endsWith('/index.json')));
});

test('跨北京零点，离线活动、复制回执、图表和首页都保留原日期，在线当日仍简写', () => {
  const window = { Live: { offline: () => true, clock: () => now, upTo: () => at } };
  const ctx = vm.createContext({ window, document: { documentElement: { childNodes: [] }, addEventListener: noop, getElementById: () => null },
    location: { pathname: '/' }, Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 }, matchMedia: () => ({}), MutationObserver: class { observe() {} } });
  for (const name of ['live-wait', 'live-ui']) vm.runInContext(src('_lib/' + name), ctx);
  const U = window.LiveUI;
  assert.equal(U.ago(at, at), '2026-12-28 23:59');
  assert.match(U.chatActivity({ at, state: 'waiting' }, at), /最后提问 2026-12-28 23:59/);
  assert.match(U.receiptText({ intent: 'done', at: Date.parse(at) - 7200000 }), /12-28 21:59.*12-28 23:59/);
  const chart = src('_lib/live-chart').replace('function when(t, data)', 'window.when = when; function when(t, data)');
  vm.runInContext(chart, ctx);
  const t1 = Date.parse(at) / 1000;
  assert.match(window.when(t1, { t1, t0: t1 - 3600 }), /12-28 23:59/);
  const home = src('l1');
  const stamp = vm.runInContext("const U = window.LiveUI, source = 'net', home = {}, lastState = { now: '" + at +
    "' }, join = parts => parts.filter(Boolean).join(' · ');" + home.slice(home.indexOf('  const day = value =>'), home.indexOf('  const reconnecting =')) + 'recordStamp', ctx);
  window.Live.offline = () => false;
  assert.equal(stamp(at), '12-28 23:59');
  assert.equal(U.cutoffStamp(now), '00:01');
  assert.equal(U.cutoffStamp('2026-12-28'), '12-28');
});
