import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const page = readFileSync(new URL('../site-v2/live/smooth/page.js', import.meta.url), 'utf8');
const section = (from, to) => page.slice(page.indexOf(from), page.indexOf(to));
const at = 30 * 86400;
const rows = Array.from({ length: 100 }, (_, i) => ({
  game_name: 'A', session_id: String(i), start: i * 600, end: i * 600 + 300,
  frame_stats_version: 2, fps_source: 'frames', avg_fps: 100, frame_count: 30000, covered_seconds: 300,
}));

function mount() {
  const requests = [];
  const Live = {
    viewerKind: () => 'public',
    get(resource, { session }) {
      assert.equal(resource, 'computer/smooth');
      return new Promise(resolve => requests.push({ session, resolve }));
    },
  };
  const api = vm.runInNewContext(`
    const finite = Number.isFinite, measured = s => s.points?.some(([,v]) => finite(v));
    const seconds = t => t, U = { restoredHeaderPosition: () => false };
    const data = {}, linkedAt = NaN, host = { querySelector: () => null };
    ${section('let sessions =', 'function markSession(')}
    ${section('function choose(g,', 'function historyChapter(')}
    showSession = () => {};
    ({
      load: (rows, choice) => { carry = choice; loadSessions({ at, sessions:rows, sessions_from:0 }); },
      select: i => choose(sessions[i]),
      active: () => curveOf(selected),
      total: () => totalGame(totals[0]),
      choice: () => ({ session: tag(sessionKey(selected)) }),
      cached: () => curves.size,
    })
  `, { at, window: { Live } });
  async function finish(index, row, kind = 'public') {
    const session = { ...row, frame_points: [[row.start, 95, 96, 70, 8, 2]] };
    requests[index].resolve({ data: { game_status: { history: { sessions: [session] } } }, meta: { viewer: { kind } } });
    await new Promise(resolve => setImmediate(resolve));
  }
  return { api, Live, requests, finish };
}

test('100 rounds: load only the latest measured round; a late reply cannot change selection', async () => {
  const { api, requests, finish } = mount();
  api.load(rows);
  assert.equal(api.total().rounds.length, 100);
  assert.deepEqual(requests.map(r => r.session), ['99']);
  api.select(3);
  await finish(1, rows[3]);
  await finish(0, rows[99]);
  assert.equal(api.active().session_id, '3');
  assert.equal(api.active().frame_points[0][0], rows[3].start);
  api.select(99);
  assert.equal(api.active().frame_points[0][0], rows[99].start);
  assert.equal(requests.length, 2);
  assert.equal(api.total().frame_points, undefined);
});

test('changing audience restores the matching round, not the previous points; revocation clears pending reads', async () => {
  const { api, Live, requests, finish } = mount();
  api.load(rows);
  api.select(5);
  await finish(1, rows[5]);
  Live.viewerKind = () => 'owner';
  api.load([...rows].reverse(), api.choice());
  assert.equal(api.active().session_id, '5');
  assert.equal(api.active().frame_points, undefined);
  assert.equal(requests.length, 3);
  await finish(0, rows[99]);
  assert.equal(api.cached(), 1);
  api.load([]);
  await finish(2, rows[5], 'owner');
  assert.equal(api.cached(), 0);
  assert.equal(api.active(), undefined);
});

test('30-day average weights frame counts by measured seconds, clipping the first round and skipping instant estimates', () => {
  const { api } = mount();
  api.load([
    { ...rows[0], start: -100, frame_count_30d: 3000, covered_seconds_30d: 60 },
    rows[1],
    { ...rows[2], fps_source: 'instant' },
    { ...rows[3], avg_fps: null, frame_count: null },
  ]);
  assert.equal(api.total().avg_fps, 33000 / 360);
  assert.equal(api.total().covered_seconds, 360);
  assert.equal(api.total().seconds, 1200);
  assert.equal(api.active().session_id, '2');
});

test('同一场延长或补帧时保留旧曲线，补读失败不清空，撤回立刻清空', async () => {
  const { api, requests, finish } = mount();
  const first = rows[12], next = { ...first, end: first.end + 60 };
  api.load([first]);
  await finish(0, first);
  const before = api.active();
  api.load([next]);
  assert.equal(api.active(), before);
  requests[1].resolve({ readFailed: true, meta: { status: 503 } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(api.active(), before);
  api.select(0);
  await finish(2, next);
  assert.equal(api.active().end, next.end);
  assert.ok(api.active().frame_points.length);
  api.load([{ ...next, withdrawn: true }]);
  assert.equal(api.cached(), 0);
  assert.equal(api.active(), undefined);
});
