import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { harness, src } from './live-client-harness.mjs';

const ui = src('_lib/live-ui');
const refreshList = runInNewContext(ui.slice(ui.indexOf('const listAudience ='), ui.indexOf('window.LiveUI = { guideNameMasked')) + 'refreshList');
const flush = () => new Promise(setImmediate);
const viewer = { kind: 'owner', device: 'paired' };

test('a 304 for the first page resumes the failed batch without replacing the list early', async () => {
  const { live, calls, env } = harness('items/', true);
  const notes = [], at = new Date().toISOString();
  const packet = (items, next) => Response.json({ at, viewer, data: { items, next }, seq: 2, rev: 'new' });
  const send = async response => { calls.shift().resolve(response); await flush(); };
  const timers = [];
  env.setTimeout = (fn, ms) => { if (ms === 2000 || ms === 5000) timers.push(fn); return 1; };
  let held;
  const refresh = refreshList(cursor => live.get('items/closed', { cursor }), d => held = d, () => held,
    undefined, undefined, note => notes.push(note));
  live.watch('home', null, {});
  await send(packet([], null));
  live.watch('items/closed', null, { data: refresh });
  await send(Response.json({ at, viewer, data: { items: ['old', 'tail'] }, seq: 1, rev: 'old' }));
  const change = live.refreshPath('items/closed');
  await send(packet(['new'], '2'));
  await change;
  for (let n = 0; n < 3; n++) {
    assert.match(calls[0].url, /closed\?cursor=2/);
    await send(Response.json({}, { status: 503 }));
    if (n < 2) { timers.pop()(); await flush(); }
  }
  assert.equal(held.items.join(), 'old,tail');
  assert.match(notes.at(-1), /自动补读/);
  const back = live.refreshPath('items/closed');
  await send(new Response(null, { status: 304 }));
  await back;
  assert.match(calls[0].url, /closed\?cursor=2/);
  await send(packet(['replacement'], null));
  assert.equal(held.items.join(), 'new,replacement');
  assert.equal(notes.at(-1), '');
});

test('a superseded list stops retrying its previous cursor', async () => {
  const { promise: again, resolve } = Promise.withResolvers();
  let reads = 0, held;
  const refresh = refreshList(() => { reads++; return { again, readFailed: true }; }, d => held = d, () => held);
  refresh({ items: [1, 2] }, { viewer });
  const waiting = refresh({ items: [3], next: 1 }, { viewer });
  await flush();
  refresh(null, { viewer: { kind: 'public' }, withdrawn: true });
  resolve();
  await waiting;
  assert.equal(reads, 1);
  assert.equal(held, null);
});

test('invalid record cursor stops the watch, clears initial waiting and links to all records', async () => {
  const { live, calls, env } = harness('records/?id=pcconfig&section=inventory_report&record=then&cursor=expired');
  const nodes = {}, el = id => nodes[id] ??= { parentElement: { toggleAttribute() {} }, querySelector() {}, addEventListener() {} };
  let done = false;
  env.document.getElementById = el;
  env.requestAnimationFrame = () => {};
  Object.assign(env.window, {
    LiveLight: { add() {}, tone() {}, offline() {} }, LiveBook: { create: () => ({ set() {} }) },
    ProjectAdditions: { recordCountUnit: () => '次' },
    LiveUI: { refreshList, topbar() {}, ghost: { rows() {}, card() {} }, collectionText: () => '', esc: String,
      reading: () => ({ done() { done = true; }, set() { done = false; } }), blockNote() {},
      html(node, html) { node.textContent = html; } },
  });
  runInNewContext(src('records/page'), env);
  const path = 'projects/pcconfig/records?cursor=expired&section=inventory_report';
  const first = live.get('projects/pcconfig/records', { cursor: 'expired', section: 'inventory_report' });
  calls.find(c => c.url.endsWith(path)).resolve(Response.json({ error: 'live_invalid_cursor' }, { status: 400 }));
  assert.equal((await first).phase, 'none');
  assert.ok(done);
  assert.match(el('record-note').textContent, /定位链接已失效/);
  assert.match(el('record-title').textContent, /href="\/live\/records\/\?id=pcconfig&section=inventory_report">看全部/);
  await live.refreshPath(path);
  assert.equal(calls.filter(c => c.url.endsWith(path)).length, 1);
});
