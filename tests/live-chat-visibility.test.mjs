import assert from 'node:assert/strict';
import { harness, src } from './live-client-harness.mjs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const client = src('_lib/live-client'), page = src('chats/page');
const portion = (start, end) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));
const old = 'f'.repeat(64), current = 'a'.repeat(64), viewer = { kind: 'public', device: 'none' };
const now = new Date().toISOString(), earlier = new Date(Date.now() - 60000).toISOString();
const packet = (data, revision = old, at = now, who = viewer) => Response.json({
  at, now, viewer: who, seq: 7, rev: 'same', visibility_revision: revision, data
});

test('paired list survives 503 and a visitor snapshot, explicit revocation still clears it', async () => {
  const { live, calls } = harness('chats/', true);
  let state;
  live.watch('chats', null, { link: s => state = s });
  const list = { board: { as_of: now, columns: { working: { items: [{ id: 'owner-test' }] } } } };
  const deliver = async (reply, i) => {
    const done = i ? live.refreshPath('chats', true) : live.get('chats');
    calls[i].resolve(reply);
    await done;
  };
  await deliver(packet(list, null, now, { kind: 'owner', device: 'paired' }), 0);
  await deliver(Response.json({}, { status: 503 }), 1);
  assert.equal(state.viewer.kind, 'owner');
  assert.deepEqual(state.data, list);
  const fallback = packet({ board: {} });
  fallback.headers.set('X-Live-Source', 'visitor-content');
  await deliver(fallback, 2);
  assert.equal(state.viewer.kind, 'owner');
  assert.deepEqual(state.data, list);
  await deliver(Response.json({}, { status: 403 }), 3);
  assert.equal(state.data, null);
  assert.equal(calls.length, 4);
});

test('new public revision beats sample time and retires loaded archive, pending paint and late pages', async () => {
  const { live, calls, env } = harness('chats/');
  let cleared = 0, painted = 0;
  Object.assign(env, { viewer: 'public', returning: null, archive: { items: [{ id: 'before', title: 'fixture' }], cursors: new Set([50]) },
    renderStats(d) { env.stats = d; }, drawBackground(d) { env.background = d; },
    doneCard: {}, lastHours: new Map(), drawSources() {}, document: { body: { classList: { remove() {} } } }, quotaReadings: new Map(), helperBatches: new Map(), clearPins() {}, clearBoards() { cleared++; }, setBar() {},
    updates: { cancel() { painted++; } }, U: { waitBusy() {} }, stopReturn() {}, missing() {}, renderRecent() {} });
  runInNewContext(portion('function resetArchive()', 'function readBoard(') +
    portion('function clearList(', 'async function reloadArchive('), env);
  const shown = [];
  live.watch('chats', null, { data: d => shown.push(d?.board?.pinned[0].id) });
  const first = live.get('chats');
  calls[0].resolve(packet({ board: { as_of: now, pinned: [{ id: 'before' }] } }));
  await first;
  const late = live.get('chats', { cursor: 100 });
  const fresh = live.refreshPath('chats');
  const cached = live.get('chats', { window: '72h' });
  calls[3].resolve(packet({ stats: [] }));
  await cached; // 后发的旧修订先回，不得挡住先发的新修订。
  calls[2].resolve(packet({ board: { as_of: earlier, pinned: [{ id: 'neutral', content_locked: true }] } }, current, earlier));
  await fresh;
  assert.equal(env.archive.items.length + env.archive.cursors.size, 0);
  assert.equal(env.archive.depth, 1);
  assert.equal(env.stats, null); assert.equal(env.background, null);
  assert.equal(cleared, 1);
  assert.equal(painted, 1);
  calls[1].resolve(packet({ items: [{ id: 'before' }] }));
  assert.equal((await late).data, null);
  const stale = live.refreshPath('chats', true);
  const cache = packet({ board: { as_of: now, pinned: [{ id: 'before' }] } });
  cache.headers.set('X-Live-Source', 'visitor-content');
  calls[4].resolve(cache.clone());
  await new Promise(setImmediate);
  calls[5].resolve(cache); // 回源仍是缓存，不能解除旧指纹，也不递归核验。
  await stale;
  assert.equal(calls.length, 6);
  assert.deepEqual(shown, ['before', 'neutral']);
});

test('public turns discard early batches and late replies, and restore depth using only fresh cursors', async () => {
  const { live, env, calls } = harness('chat/?id=fixture');
  env.window.LiveUI = { chatFields: { contentLocked: d => d.content_locked } };
  runInNewContext(src('_lib/live-chat-view'), env);
  const pager = env.window.LiveChatView.turnPager('chats/fixture', () => {});
  live.chatVisibilityChanged = () => pager.update(null);
  const turns = (before, number) => ({ id: 'fixture', turns_before: before, turn_count: 9, turns: [{ number }] });
  live.watch('chats/fixture', null, { data: d => pager.update(d, 'public') });
  const first = live.get('chats/fixture');
  calls[0].resolve(packet(turns('first', 9)));
  await first;
  const more = pager.more();
  calls[1].resolve(packet(turns('old', 8)));
  await more;
  assert.equal(pager.state().turns.size, 2);
  const late = pager.more();
  const fresh = live.refreshPath('chats/fixture');
  calls[3].resolve(packet(turns('new', 9), current, earlier));
  await fresh;
  assert.deepEqual([...pager.state().turns.keys()], [9]);
  const restore = pager.restore(() => 2);
  assert.match(calls[4].url, /before=new/);
  calls[4].resolve(packet(turns(null, 6), current, earlier));
  calls[2].resolve(packet(turns(null, 7)));
  await Promise.all([restore, late]);
  assert.deepEqual([...pager.state().turns.keys()], [9, 6]);
});

function boardRenderer() {
  const nodes = {}, $ = id => nodes[id] ??= {}, esc = s => String(s).replaceAll('<', '&lt;');
  const U = { esc, staleText: () => '', fieldText: v => v || '', date: () => '12-27', time: () => '11:30', html: (el, html) => el.html = html,
    list: (el, rows) => el.html = rows[0]?.html, waitMissingHtml: (at, text) => text + (at || ''),
    waitLine: (_, name) => '正在读' + name, shouldFold: () => false, collectionText: (_, col) => col.total };
  const env = { window: { LiveUI: U }, U, $, esc, viewer: 'public', quotaPick: null, refreshReason: () => false,
    bySortAt: rows => rows, archive: { items: [], cursors: new Set() }, ARCHIVED_DAYS: 7, archiveRule: {}, listWithdrawal: '',
    activeListState: null, colName: k => k, BOARD: { archived: {} }, fullBoard: null, baseBoard: null, homeChats: null,
    wait: html => [{ html }], placeRows: (card, rows) => U.list(card.main, rows) };
  env.document = {};
  runInNewContext(src('_lib/live-wait'), env);
  Object.assign(U, { waitBusy: env.window.LiveWait.waitBusy, isBusy: env.window.LiveWait.isBusy });
  runInNewContext(src('chats/draw10'), env);
  const { dayClock, quotaRecovery, quotaWindow, listedOf, totalOf, peopleIn, statusKind } = U.chatFields;
  Object.assign(env, { dayClock, quotaRecovery, quotaWindow, listedOf, totalOf, peopleIn, statusKind });
  runInNewContext(portion('const loadingPhase', 'const listGap') + portion('const phraseDot', 'const clockWithSeconds') + portion('const SOFT =', 'document.addEventListener') +
    portion('const { hasChatColumn }', 'function boardRowState') + portion('const stuckBy =', 'function workingCount(') +
    portion('function archivedRows(', 'document.addEventListener') + portion('function nextArchived(', 'function drawBoard'), env);
  return env;
}

test('quota rendering groups only complete results and aligns mixed states with the three pin sources', () => {
  const env = boardRenderer();
  const quotas = ['antigravity', 'codex', 'claude'].map(software => ({ software, state: 'no_denial', reason: '本轮未见对话因额度受限' }));
  const draw = () => { env.drawQuota({ quotas, as_of: now }); return env.$('chat-quota').html; };
  assert.match(draw(), /Claude 桌面对话.*Codex.*Antigravity.*均未见额度报错/);
  quotas[1].coverage = { gaps: ['自动任务是否因额度暂停还未确认'] };
  const mixed = draw();
  assert.equal(mixed.match(/chat-quota__cell/g).length, 3);
  assert.match(mixed, /Claude 桌面对话.*Codex.*对话未见额度报错.*自动任务是否因额度暂停还未确认.*Antigravity/);
  quotas[1] = { software: 'codex', state: 'denied', window: 'weekly', reset_at: now, automation_count: 2, chat_count: 1 };
  assert.match(draw(), /data-soft="codex".*本周额度.*预计 11:30 恢复.*卡住 1 场对话、2 个自动任务/);
  quotas[1] = { software: 'codex', state: 'no_denial', reason: '本轮未见对话因额度受限。自动任务因额度暂停' };
  assert.match(draw(), /Codex.*自动任务因额度暂停.*Antigravity/);
  env.drawPins({ pinned: [], pin_readings: { claude: { q: 'ok' }, codex: { q: 'partial', at: now }, antigravity: { q: 'warming' } } });
  assert.match(env.$('chat-pins-grid').html, /Claude.*现在没有置顶的对话.*Codex.*置顶名单没读全 · 上次读到 11:30.*Antigravity.*正在核对/);
});

test('archive distinguishes missing, count, failure and confirmed zero, and can take older detail independently', () => {
  const env = boardRenderer(), card = { title: {}, sub: {}, main: {}, rest: {}, more: {}, next: { dataset: {}, removeAttribute() {} }, el: { classList: { remove() {}, toggle() {} } } };
  const draw = col => { env.fillColumn(card, 'archived', col, { columns: {} }); return card.main.html; };
  assert.match(draw(), /正在读近 7 天的归档名单/);
  assert.match(draw({ total: 6 }), /共 6 场，正在读名单/);
  env.activeListState = { phase: 'ready' };
  assert.match(draw({ total: 6 }), /共 6 场.*立刻重读/);
  assert.doesNotMatch(draw({ total: 6, q: 'warming' }), /立刻重读/);
  env.activeListState = { readFailed: true };
  assert.match(draw(), /近 7 天归档名单这次没读到.*立刻重读/);
  assert.doesNotMatch(draw({ total: 0, q: 'partial' }), /没有归档/);
  assert.match(draw({ total: 0, items: [] }), /近 7 天没有归档/);
  env.extra = { as_of: earlier, archived7: { total: 1, items: [{ id: 'detail' }] }, pinned: [], pin_readings: { codex: { q: 'ok' } } };
  env.summary = { as_of: now, archived7: { total: 1 } };
  env.archivedOf = runInNewContext('supplement = extra; archivedOf', env);
  assert.equal(env.archivedOf(env.summary), env.extra.archived7);
  assert.equal(env.pinsOf(env.summary), env.extra);
  env.extra.archived7 = { total: 0, items: [] };
  assert.equal(env.archivedOf(env.summary), env.summary.archived7);
  env.archive.depth = 2; env.baseBoard = env.summary; env.boardOf = () => env.summary;
  runInNewContext(portion('async function reloadArchive(', 'function resumeList(') + 'reloadArchive(archive)', env);
  assert.equal(env.archive.depth, 0);
  assert.equal(env.archivedOf({ archived7: { total: 0 } }).total, 0);
});

test('an older home sample can withdraw a displayed card before a late header arrives', async () => {
  const { live, calls } = harness('');
  const events = [];
  live.chatVisibilityChanged = () => events.push('clear');
  live.watch('home', null, { data: d => events.push(d?.chats.items[0].id) });
  const first = live.get('home');
  const home = id => ({ chats: { items: [{ id }], board: { as_of: id === 'first' ? now : earlier } } });
  calls[0].resolve(packet(home('first')));
  await first;
  const late = live.get('home', { view: 'header' });
  const fresh = live.refreshPath('home');
  calls[2].resolve(packet(home('replacement'), current, earlier));
  await fresh;
  calls[1].resolve(packet(home('first')));
  assert.equal((await late).data, null);
  assert.deepEqual(events, ['first', 'clear', 'replacement']);
});

test('an earlier data-only revision bypasses the sample check, malformed revisions do not', () => {
  const lag = client.slice(client.indexOf('const lagging ='), client.indexOf('if (lagging()'));
  const helpers = client.slice(client.indexOf('const validAudience'), client.indexOf('  try {', client.indexOf('const validAudience')));
  const env = { originSync: false, response: { status: 200 }, publicReading: () => true, e: {}, tryBoard: false, manual: false, id: 1,
    readingAt: () => earlier, sampleClock: () => Date.parse(now), chatResource: () => true, visibility: old,
    restricted: () => false, offline: () => false, directVisitor: () => true };
  const lagging = runInNewContext(helpers + lag + 'lagging', env);
  for (const revision of ['', 'A'.repeat(64), 'x'.repeat(64), old]) {
    env.body = { visibility_revision: revision, data: {} };
    assert.equal(lagging(), true);
  }
  env.body = { data: { visibility_revision: current } };
  assert.equal(lagging(), false);
  env.body.visibility_revision = 'invalid';
  assert.equal(lagging(), false);
});

test('fallback validates the whole batch and stamps every chat resource, without accepting malformed or retired revisions', async () => {
  const { live } = harness('chats/', false, client.replace('window.Live = {', `window.Live = {
    supply(file) { lastPublic = async () => file; readLast({ path: 'chats', token: '' }); },
    saved: () => fallbackFile, revision: () => visibility,`));
  const provide = async resources => {
    live.supply({ last: 'fixture', resources });
    await new Promise(setImmediate);
    return live.saved()?.resources;
  };
  const part = revision => ({ visibility_revision: revision, data: {} });
  for (const bad of ['', 'Z'.repeat(64)]) assert.equal(await provide({ chats: part(bad) }), undefined);
  assert.equal(live.revision(), undefined);
  const rows = { home: part(old), 'home?view=header': part(old), chats: part(old), 'chats?window=72h': part(old), 'chats/demo': part(old) };
  assert.equal(await provide(rows), rows);
  for (const row of Object.values(rows)) assert.equal(row.data.visibility_revision, old);
  for (const bad of ['', 'Z'.repeat(64), current]) {
    assert.equal(await provide({ ...rows, 'chats?window=72h': part(bad) }), rows);
    assert.equal(live.revision(), old);
  }
  const next = { home: { data: { visibility_revision: current } }, chats: part(current) };
  assert.equal(await provide(next), next);
  assert.equal(await provide(rows), next);
});

test('detail refresh ignores owner notifications and empty data', () => {
  const detail = src('chat/page'), env = { window: { Live: {} }, viewer: 'owner', chat: { visibility_revision: old }, missing() {} };
  runInNewContext(detail.slice(detail.indexOf('let rereadTurns'), detail.indexOf('function missing(')) + 'window.Live.chatVisibilityChanged()', env);
  assert.ok(env.chat);
  env.viewer = 'public'; env.meta = { viewer }; env.data = null;
  const start = detail.indexOf('if (chat &&', detail.indexOf('data(data, meta)'));
  runInNewContext(detail.slice(start, detail.indexOf('const run = runOf(data)', start)), env);
  assert.ok(env.chat);
});

const flush = () => new Promise(setImmediate);

test('parallel first reads on the same public version do not suppress one another', async () => {
  const { live, calls } = harness('chats/');
  const header = live.get('home', { view: 'header' }), list = live.get('chats');
  calls[1].resolve(packet({ title: 'list' }));
  await list;
  calls[0].resolve(packet({ title: 'header' }));
  assert.equal((await header).data.title, 'header');
});

test('retired public fingerprints need a new origin read, even when the same text returns', async () => {
  for (const source of ['visitor-content', 'oss', null]) {
    const { live, calls } = harness('chats/', false, client, 'preview.wly0829.cn');
    const shown = [];
    live.chatVisibilityChanged = () => shown.push('clear');
    live.watch('chats', null, { data: d => shown.push(d?.title) });
    const first = live.get('chats');
    calls.shift().resolve(packet({ title: 'A' }));
    await first;
    const late = live.get('chats', { cursor: 50 }), delayed = calls.shift();
    const changed = live.refreshPath('chats', true);
    calls.shift().resolve(packet({ title: 'B' }, current));
    await changed;
    delayed.resolve(packet({ items: [{ id: 'old' }] }));
    assert.equal((await late).data, null);
    const restore = live.refreshPath('chats', true);
    if (source) {
      const stale = packet({ title: 'cache' });
      stale.headers.set('X-Live-Source', source);
      calls.shift().resolve(stale);
      await flush();
      assert.equal(calls[0].headers['X-Live-Origin-Sync'], '1');
      assert.equal(calls[0].headers['If-None-Match'], undefined);
      assert.equal(calls[0].headers['X-Live-Visitor-Content-Generation'], undefined);
    }
    assert.deepEqual(shown, ['A', 'clear', 'B']);
    calls.shift().resolve(packet({ title: 'restored A' }));
    await restore;
    const check = live.refreshPath('chats', true);
    const retiredB = packet({ title: 'cached B' }, current);
    retiredB.headers.set('X-Live-Source', 'visitor-content');
    calls.shift().resolve(retiredB);
    await flush();
    assert.equal(calls[0].headers['X-Live-Origin-Sync'], '1');
    calls.shift().resolve(packet({ title: 'restored A' }));
    await check;
    assert.deepEqual(shown, ['A', 'clear', 'B', 'clear', 'restored A']);
    assert.equal(calls.length, 0);
  }
});

test('a fresh owner archive read never joins an older request using the same cursor', async () => {
  const { live, calls } = harness('chats/', true);
  const read = () => live.get('chats', { window: '7d', state: 'archived', cursor: 13 }, undefined, true);
  const previous = read(), fresh = read();
  const reply = id => packet({ items: [{ id }] }, null, now, { kind: 'owner', device: 'paired' });
  assert.equal(calls.length, 2);
  calls[1].resolve(reply('fresh'));
  assert.equal((await fresh).data.items[0].id, 'fresh');
  calls[0].resolve(reply('obsolete'));
  assert.equal((await previous).data, null);
});

test('archive button advances through four batches and an owner refresh replaces the entire tail', async () => {
  const env = boardRenderer(), jobs = [];
  const button = { dataset: {}, setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; },
    querySelector() { return this.innerHTML.includes('class="wait '); } };
  const card = { title: {}, sub: {}, main: {}, rest: {}, more: {}, next: button, el: { classList: { remove() {}, toggle() {} } } };
  const row = (id, title = id) => ({ id, title, sort_at: id === 'one' ? now : earlier });
  const board = { columns: {}, archived7: { items: [row('one')], next: 1, total: 4 } };
  const show = () => env.fillColumn(card, 'archived', board.archived7, board);
  Object.assign(env, { viewer: 'owner', bySortAt: env.U.chatFields.bySortAt, doneCard: card, activeAt: now, boardOf: () => board, $: () => button,
    isPinned: () => false, countsOnlyText: '', chat: r => r, updateBoard: show, placeRows: (_, rows) => { env.rows = rows.map(r => r.title).join(); } });
  env.window.Live = { get: (_, { cursor }) => new Promise(resolve => jobs.push({ cursor, resolve })) };
  runInNewContext(portion('function resetArchive()', 'function readBoard(') +
    portion('function refreshArchive()', 'function clearBoards('), env);
  const resolve = (job, items, next) => job.resolve({ data: { items, next }, meta: { status: 200, viewer: { kind: 'owner' } } });
  show();
  for (let i = 1; i < 4; i++) {
    assert.equal(button.disabled, false);
    assert.equal(button.hidden, false);
    const page = env.readArchived();
    assert.equal(button.disabled, true);
    assert.equal(jobs[0].cursor, i);
    resolve(jobs.shift(), [row(String(i))], i < 3 ? i + 1 : null);
    await page;
    assert.equal(button['aria-busy'], undefined);
    assert.equal(button.disabled, false);
  }
  assert.equal(env.rows, 'one,1,2,3');
  assert.equal(button.hidden, true);
  board.archived7 = { items: [row('one')], next: 5, total: 3 };
  env.refreshArchive();
  const late = jobs.shift();
  board.archived7 = { items: [row('one')], next: 6, total: 3 };
  env.refreshArchive();
  resolve(late, [row('stale')], null);
  await flush();
  assert.equal(button.disabled, true);
  assert.equal(jobs[0].cursor, 6);
  resolve(jobs.shift(), [row('1', 'renamed')], 7);
  await flush();
  assert.equal(env.rows, 'one,1,2,3');
  resolve(jobs.shift(), [row('3')], null);
  await flush();
  assert.equal(env.rows, 'one,renamed,3');
  assert.deepEqual([...env.archive.cursors], [6, 7]);
  assert.equal(button.disabled, false);
  env.U.waitBusy(button, true);
  button.innerHTML = '新文字';
  assert.equal(env.U.isBusy(button), false);
  assert.equal(button.disabled, false);
  assert.equal(button['aria-busy'], undefined);

  env.resetArchive();
  const past = id => ({ ...row(String(id)), sort_at: new Date(Date.parse(now) - (79 + Math.min(id, 15)) * 3600000).toISOString() });
  board.as_of = now;
  const head = total => ({ items: Array.from({ length: 13 }, (_, i) => past(i + 1)), next: 13, total });
  board.archived7 = head(15);
  show();
  const all = env.readArchived();
  resolve(jobs.shift(), [past(14), past(15)], null);
  await all;
  assert.equal(env.rows.split(',').length, 15);
  assert.equal(button.hidden, true);
  for (const [total, tail, next] of [[15, [14, 17], null], [14, [14], null], [16, [14, 17], 15]]) {
    board.archived7 = head(total);
    env.refreshArchive();
    show();
    assert.equal(jobs[0].cursor, 13);
    resolve(jobs.shift(), tail.map(past), next);
    await flush();
    assert.deepEqual(env.rows.split(',').slice(13), tail.map(String));
    assert.equal(button.hidden, !next);
    assert.equal(button.disabled, false);
  }
  const more = env.readArchived();
  assert.equal(jobs[0].cursor, 15);
  resolve(jobs.shift(), [past(16)], null);
  await more;
  assert.match(env.rows, /,14,16,17$/);
  assert.equal(button.hidden, true);
});

test('配对设备首次失联能看核准的公开名单，恢复时等本人正文，备用不续页', async () => {
  const id = 'c'.repeat(32), policy = 'policy-11', rules = current, headers = { Date: new Date().toUTCString(), 'Cache-Control': 'no-store' };
  const off = { host_off_basis: 'windows_poweroff', host_off_at: earlier };
  for (const route of ['chats', 'ledger']) {
    const { live, env } = harness(route + '/', true);
    const row = (kind, at) => ({ v: 1, seq: 1, at, link: { state: 'online' }, viewer: { kind },
      data: route === 'ledger' ? { history: [{ id: kind }] } : { active: [{ id: kind }] } });
    const saved = row('public', earlier);
    let state, connected = false, countOnly = false, requests = 0;
    env.fetch = async url => {
      requests++;
      if (url.endsWith('chats.state.json')) return Response.json({ v: 1, group: 'chats', state: 'host_off',
        ...off, rules, generation: id, offline_generation: id }, { headers });
      if (url.endsWith('chats-' + id + '.json')) return Response.json({ v: 1, group: 'chats', state: 'ready',
        generation: id, rules, prepared_at: earlier, routes: { chats: saved, 'chats?window=72h': saved } });
      if (url.endsWith('/index.json')) return Response.json({ v: 1, policy, rules, offline_generation: id,
        generations: [{ id, at: earlier, routes: { ledger: old } }] }, { headers });
      if (url.endsWith('/fallback.json')) return Response.json({ v: 1, seq: 1, metadata_only: true, at: earlier,
        publication: { policy, rules, audience: old }, ...off });
      if (url.endsWith(old + '.json.gz')) return Response.json(saved);
      const header = url.includes('/home?');
      if (!connected && !(header && countOnly)) return Response.json(off, { status: 503 });
      const packet = row('owner', now);
      return Response.json(header ? { ...packet, data: { chats: { running: 1 } } } : packet);
    };
    if (route === 'chats') live.watch('home', { view: 'header' }, {});
    live.watch(route, null, { link: s => state = s });
    await new Promise(setImmediate);
    assert.deepEqual([state.viewer.kind, state.meta.source, state.meta.at, state.conn.stage], ['public', 'fallback', earlier, 'off']);
    assert.equal(live.canOwnerAct(), false);
    const before = requests;
    assert.equal((await live.get(route, { cursor: 50 })).data, null);
    assert.equal(requests, before);
    if (route === 'chats') {
      countOnly = true;
      await live.refreshPath('home?view=header', true);
      assert.equal(state.data.active[0].id, 'public');
    }
    connected = true; await live.refresh();
    assert.deepEqual([state.viewer.kind, state.meta.source, state.meta.at], ['owner', 'net', now]);
  }
});

test('首页对话换版只撤对话，九张卡和其余独立组继续可见，下一次读取接回新代', async () => {
  const { live, calls, env } = harness('', false, client.replace('window.Live = {', `window.Live = {
    cache(file) { fallbackFile = file; },
    held() { return entry('home', null).data; },`));
  const other = Object.fromEntries('computer needs ledger tasks agents automation phone backups projects'.split(' ').map(id => [id, { id }]));
  const timers = [];
  env.setTimeout = (fn, ms) => { if (!ms) timers.push(fn); };
  live.watch('home', null, {});
  const opened = live.get('home');
  calls[0].resolve(packet({ ...other, chats: { items: [{ id: '前一条' }] } }));
  await opened;
  const file = { resources: { home: { data: live.held() }, 'home?view=header': {}, 'chats?window=72h': {}, ledger: {} },
    homeGroups: { chats: {}, items: {}, automation: {}, backups: {}, 'projects?state=active': {} } };
  live.cache(file);
  const changed = live.get('chats');
  calls[1].resolve(packet({ items: [] }, current));
  await changed;
  const { chats, visibility_revision, ...rest } = live.held();
  assert.deepEqual(rest, other);
  assert.ok(chats.withdrawn);
  assert.deepEqual(Object.keys(file.resources), ['ledger']);
  assert.equal(file.homeRest.data.chats.items.length, 0);
  for (const [id, value] of Object.entries(other)) assert.deepEqual(file.homeRest.data[id], value);
  assert.deepEqual(Object.keys(file.homeGroups), ['items', 'automation', 'backups', 'projects?state=active']);
  live.cache(null);
  for (const timer of timers) timer();
  const next = live.get('home');
  calls[2].resolve(packet({ ...other, chats: { items: [{ id: '新一条' }] } }, current));
  assert.equal((await next).data.chats.items[0].id, '新一条');
  const oldBlock = { at: now, items: [{ id: 1 }, { id: 2 }] };
  assert.equal(live.olderBlock({ at: earlier, items: [{ id: 1 }] }, oldBlock), false);
  assert.equal(live.olderBlock({ at: earlier, items: [{ id: 1, content_locked: true }, { id: 2 }] }, oldBlock), false);
  assert.equal(live.olderBlock({ ...oldBlock, at: earlier }, oldBlock), true);
});

test('普通目录按逐路有效期在读取和确认时判龄，独立组按各自租期倒推', () => {
  const { live } = harness('', false, client.replace('window.Live = {', 'window.Live = { groupAge, directListed,'));
  const row = { id: '1'.repeat(32), at: now, routes: { home: old, backups: old, ledger: old },
    max_age_seconds: { home: 3600, backups: 3600 } };
  const index = { v: 1, policy: 'policy-11', rules: current, generations: [row] };
  const check = (path, age) => {
    const tick = Date.parse(now) - performance.now() + age * 1000;
    return live.directListed(index, { rules: current }, path, { lower: tick, upper: tick });
  };
  for (const path of ['home','ledger','backups']) {
    const seconds = path === 'backups' ? 3600 : 1800;
    assert.equal(check(path, seconds - 1).file, old);
    assert.throws(() => check(path, seconds), /publication-time/);
  }
  for (const name of 'security smooth smooth7d backups projects blackbox'.split(' ')) assert.equal(live.groupAge(name), 3_600_000);
  for (const name of 'items chats automation agents screen'.split(' ')) assert.equal(live.groupAge(name), 1_800_000);
  assert.equal(live.groupAge('restart'), 120_000);
});
