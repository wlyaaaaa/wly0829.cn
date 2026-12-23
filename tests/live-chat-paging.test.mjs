import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../site-v2/live/_lib/live-chat-view.js', import.meta.url), 'utf8');
const data = (before, numbers, extra) => ({ id: 'chat', turns_before: before, turns: numbers.map(number => ({ number })), turn_count: 57, ...extra });
const packet = (data, status = 200, error) => ({ data, meta: { status, error, viewer: { kind: 'owner' } } });
function fixture(replies) {
  const queries = [];
  const window = { LiveUI: { chatFields: { contentLocked: d => !!d.content_locked } }, Live: { get(_path, query) {
    queries.push(query?.before ?? 'first');
    return Promise.resolve(replies.shift());
  } } };
  vm.runInNewContext(source, { window });
  const p = window.LiveChatView.turnPager('chats/chat', () => {});
  p.update(data('A', [38, 39]), 'owner');
  return [p, queries];
}

test('recent refresh merges by turn number and preserves the older cursor', async () => {
  const [p, queries] = fixture([packet(data('B', [37, 38])), packet(data(null, [1]))]);
  await p.more();
  p.update(data('C', [39, 40]), 'owner');
  assert.deepEqual([...p.state().turns.keys()].sort((a, b) => a - b), [37, 38, 39, 40]);
  await p.more();
  assert.deepEqual(queries, ['A', 'B']);
  assert.equal(p.state().before, null);
  p.update({ id: 'chat', content_locked: true }, 'public');
  assert.equal(p.state(), null);
});

test('expired cursor retries with the recent cursor and an incomplete page remains retryable', async () => {
  const [p, queries] = fixture([packet(null, 400, 'live_invalid_cursor'), packet(data('B', [39])),
    packet(data(null, [], { turn_count: null, field_gaps: { turns: '还在读' } })), packet(data(null, [1]))]);
  await p.more();
  assert.equal(p.state().gap, true);
  assert.equal(p.state().total, 57, '缺读的续页保留最新一批已确认的总轮数');
  await p.more();
  assert.deepEqual(queries, ['A', 'first', 'B', 'B']);
  assert.equal(p.state().gap, false);
});
