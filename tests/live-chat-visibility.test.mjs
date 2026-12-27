import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const src = path => readFileSync(new URL('../site-v2/live/' + path + '.js', import.meta.url), 'utf8');
const client = src('_lib/live-client'), page = src('chats/page');
const portion = (start, end) => page.slice(page.indexOf(start), page.indexOf(end, page.indexOf(start)));
const old = 'f'.repeat(64), current = 'a'.repeat(64), viewer = { kind: 'public', device: 'none' };
const now = new Date().toISOString(), earlier = new Date(Date.now() - 60000).toISOString();
const packet = (data, revision = old, at = now, who = viewer) => Response.json({
  at, now, viewer: who, seq: 7, rev: 'same', visibility_revision: revision, data
});
function harness(route, owner = false) {
  const calls = [], window = {}, document = { addEventListener() {}, querySelector: () => null };
  const env = { window, document, location: new URL('https://' + (owner ? 'wly0829.cn' : 'example.test') + '/live/' + route),
    localStorage: { getItem: key => owner && key === 'wly-cockpit-device' ? 'x'.repeat(43) : null, setItem() {} },
    performance, URL, URLSearchParams, Intl, Date, AbortSignal, AbortController, Headers, Response,
    setInterval: () => 1, setTimeout: () => 1, clearTimeout() {},
    fetch: url => String(url).startsWith('/release-identity') ? Promise.resolve(Response.json({}))
      : new Promise(resolve => calls.push({ url: String(url), resolve })) };
  runInNewContext(client, env);
  return { live: window.Live, calls, env };
}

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
  calls[2].resolve(packet({ board: { as_of: earlier, pinned: [{ id: 'neutral', content_locked: true }] } }, current, earlier));
  await fresh;
  assert.equal(env.archive.items.length + env.archive.cursors.size, 0);
  assert.equal(env.archive.depth, 1);
  assert.equal(cleared, 1);
  assert.equal(painted, 1);
  calls[1].resolve(packet({ items: [{ id: 'before' }] }));
  assert.equal((await late).data, null);
  const stale = live.refreshPath('chats', true);
  calls[3].resolve(packet({ board: { as_of: now, pinned: [{ id: 'before' }] } }));
  await stale;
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
  runInNewContext(src('chats/draw10'), env);
  const { dayClock, quotaRecovery, quotaWindow, listedOf, totalOf, peopleIn } = U.chatFields;
  Object.assign(env, { dayClock, quotaRecovery, quotaWindow, listedOf, totalOf, peopleIn });
  runInNewContext(portion('const loadingPhase', 'const listGap') + portion('const phraseDot', 'const clockWithSeconds') + portion('const SOFT =', 'document.addEventListener') +
    portion('const { hasChatColumn }', 'function boardRowState') + portion('function columnRows(', 'const loginFailures') +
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
  const env = boardRenderer(), card = { title: {}, sub: {}, main: {}, rest: {}, more: {}, next: { dataset: {} }, el: { classList: { remove() {}, toggle() {} } } };
  const draw = col => { env.fillColumn(card, 'archived', col, { columns: {} }); return card.main.html; };
  assert.match(draw(), /正在读近 7 天的归档名单/);
  assert.match(draw({ total: 6 }), /共 6 场，正在读名单/);
  env.activeListState = { readFailed: true };
  assert.match(draw(), /近 7 天归档名单这次没读到.*立刻重读/);
  assert.doesNotMatch(draw({ total: 0, q: 'partial' }), /没有归档/);
  assert.match(draw({ total: 0, items: [] }), /近 7 天没有归档/);
  env.extra = { as_of: earlier, archived7: { total: 1, items: [{ id: 'detail' }] }, pinned: [], pin_readings: { codex: { q: 'ok' } } };
  env.summary = { as_of: now, archived7: { total: 1 } };
  env.archivedOf = runInNewContext('supplement = extra; archivedOf', env);
  assert.equal(env.archivedOf(env.summary), env.extra.archived7);
  assert.equal(env.pinsOf(env.summary), env.extra);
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
