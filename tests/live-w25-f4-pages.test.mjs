import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const turn = () => new Promise(resolve => setImmediate(resolve));
const noop = () => {};
const owner = { kind: 'owner', device: 'paired' };
const run = (script, context) => vm.runInNewContext(script, context);
function source(path) {
  const js = readFileSync(new URL('../site-v2/' + path + '.js', import.meta.url), 'utf8');
  return (from, to) => {
    const a = js.indexOf(from), b = js.indexOf(to, a);
    assert.ok(a >= 0 && b > a, from);
    return js.slice(a, b);
  };
}

const wait = run(readFileSync(new URL('../site-v2/live/_lib/live-wait.js', import.meta.url), 'utf8') + '\nwindow.LiveWait', { window: {}, document: {}, setTimeout: noop });
test('副屏在线补数后按格核采时，开机与测温分开，真零可替换，撤回不复用', () => {
  const part = source('home-build/site/home'), views = {};
  const render = run(part('function uptimeText', 'function paintCell') + part('const down =', 'renderScreen(null, null, true)') +
    '(cells, meta, cloud, now) => { cloudScreen = cloud; renderScreen({cells}, meta, meta.warming, now); }', {
    root: { classList: { contains: () => false } }, cellTargets: ['ai', 'need', 'maintenance', 'computer'].map(id => [id]),
    document: {}, panels: [{ cells: ['ai', 'need', 'maintenance', 'computer'] }], panelState: {},
    paintCell(id, view) { views[id] = view; return -1; },
  });
  const time = minute => '2026-12-27T10:' + minute + ':00+08:00';
  const cells = (at, n, cpu, uptime, cpu_at = at) => [
    ...['ai', 'need', 'maintenance'].map(id => ({ id, n, at })), { id: 'computer', on: true, cpu_c: cpu, at, uptime, cpu_at }];
  const show = (rows, at, cloud, meta) => render(rows, { at, viewer: owner, ...meta }, cloud, time(15));
  show(cells(time('04'), null, null, 3600), time('06'), { cells: cells(time('05'), 5, 55, 100) });
  show(cells(time('03'), 2, 48, 7200, time('03')), time('07'));
  assert.deepEqual(Object.values(views).map(v => v.num), ['5', '5', '5', '55']);
  for (const v of Object.values(views)) assert.match(v.sub, /10:05/);
  assert.match(views.computer.sub, /开机 2 小时/);
  show(cells(time('09'), 0, 45, 10800, time('08')), time(10));
  assert.equal(views.need.num, '0'); assert.match(views.need.sub, /10:09/);
  assert.match(views.maintenance.sub, /10:09/); assert.match(views.computer.sub, /开机 3 小时\n截至 10:08/);
  show(cells(time(11), 0, 40, 14400, time('07')), time(12));
  assert.equal(views.computer.num, '45'); assert.match(views.computer.sub, /开机 4 小时\n截至 10:08/);
  show(cells(time(15), 1, 43, 600), time(15));
  assert.ok([views.need, views.maintenance, views.computer].every(v => !v.cutoff && !v.sub.includes('截至')));
  show(cells(time('03'), 1, 49, 600), time(13), null, { viewer: { kind: 'public' } });
  assert.equal(views.need.num, '1'); assert.equal(views.computer.num, '49');
  render(cells(time('03'), 2, 48, 3600), { viewer: { kind: 'public' }, warming: true }, null, '2026-12-28T00:01:00+08:00');
  assert.ok([views.maintenance, views.computer].every(v => !v.num && !v.sub));
  show([], time(13), null, { withdrawn: true });
  assert.ok(Object.values(views).every(v => !v.num && !v.sub));
});

test('本人自动任务整批替换 52→51，首批同样、总数同样也能换末轮结果', async () => {
  const part = source('live/automation/board'), board = {}, calls = [];
  const api = run(part('const backPages =', 'const inWindow =') + '({readBack, collect, backPages})', {
    board, BOARD: ['finished'], viewer: 'owner', list: a => a || [], schedule: noop,
    Live: { get: (_, query) => new Promise(resolve => calls.push({ resolve, query })) },
    T: { viewerOf: s => s.meta.viewer.kind, stamp: Date.parse }, U: { listAudience: m => m.viewer.kind },
    R: { run: r => ({ ...r, id: r.run_id, key: r.run_id }) },
  });
  const rows = Array.from({ length: 52 }, (_, i) => ({ run_id: String(i), category: 'check', status: 'completed' }));
  async function change(total, at, rev, result, before) {
    const meta = { at, rev, viewer: owner }, data = { total, next_cursor: '50', items: rows.slice(0, 50) };
    board.finished = { data, meta };
    api.readBack('finished', board.finished, { scope: 'board', status: 'finished' });
    if (before) {
      assert.equal(api.collect().rows.length, before); assert.equal(api.collect().totals.finished, before);
      assert.equal(api.backPages.get('finished').visible.confirmed.meta.rev, rev - 1);
    }
    const call = calls.shift(); assert.equal(call.query.cursor, '50');
    call.resolve({ meta, data: { total, items: rows.slice(50, total).map(r => ({ ...r, result })) } });
    await turn();
    const shown = api.collect();
    assert.equal(shown.rows.length, total); assert.equal(shown.rows.at(-1).result, result);
  }
  await change(52, '10:00', 1, '原结果');
  await change(51, '10:01', 2, '第一次修订', 52);
  await change(51, '10:01', 3, '第二次修订', 51);
  api.readBack('finished', board.finished, { scope: 'board', status: 'finished' });
  assert.equal(calls.length, 0);
  board.finished = { data: { total: 50, items: rows.slice(0, 50) }, meta: { at: '10:02', rev: 4, viewer: owner } };
  api.readBack('finished', board.finished, { scope: 'board', status: 'finished' });
  await change(51, '10:03', 5, '再次增加', 50);
  const query = { scope: 'board', status: 'finished' }, meta = { viewer: owner, source: 'net', at: '10:04' };
  api.readBack('finished', { ...board.finished, meta }, query);
  calls.shift().resolve({ meta: { ...meta, at: '10:05' }, data: { items: rows.slice(50, 51) } }); await turn();
  assert.equal(calls.length, 1); assert.equal(calls.shift().query.cursor, undefined); assert.ok(api.backPages.get('finished').checkingHead);
});

test('手机切档跟随实际图表，双向失败可重试，旧订阅和撤回后的迟到包不回填', () => {
  const part = source('live/phone/page'), calls = [], status = {}, meta = { viewer: owner };
  const buttons = ['24h', '7d'].map(range => ({ dataset: { range }, setAttribute(_, v) { this.on = v === 'true'; } }));
  const nav = { querySelector: () => status, querySelectorAll: () => buttons, addEventListener(_, fn) { this.click = fn; } };
  let drawn;
  const chart = run(part('const denied =', 'function canReadDays') + part('const ranges =', 'const isPartial') +
    part('const chartsBlocked =', 'function chartMessage') + part('const rangeName =', 'function buildChapter') +
    part('function redrawCharts(', 'function watchBlock') +
    "rangeBar({append(){}}, 'usage', '用机'); watchCharts(['usage']); (s) => { if(s){phoneRead=s; syncPhoneCharts()} return chartPack('usage')?.id }", {
    U: { ...wait, blockNote: noop },
    viewer: 'owner', phone: null, phoneRead: null, pcOffline: () => false, C: { sync: noop }, document: { createElement: () => nav },
    $: () => ({ querySelector: () => nav }), board: { groupPhase: noop, data: d => { drawn = d; } }, refresh: noop,
    V: { watchChart(_, key, span, size, cb) { calls.push(cb); return { stop: noop }; } },
  });
  const click = index => nav.click({ target: { closest: () => buttons[index] } });
  const fail = () => calls.at(-1).phase({ phase: 'none', readFailed: true, meta: { ...meta, status: 503 } });
  const show = (id, cb = calls.at(-1), data = { id, series: [{ group: 'usage' }] }) => { cb.data(data, meta); cb.link({ data, meta }); };
  show('day'); click(1); assert.match(status.innerHTML, /wait--line.*近 7 天/); fail();
  const failure = { phase: 'none', nextAt: new Date(Date.now()+6000).toISOString(), meta };
  calls.at(-1).link(failure); assert.match(status.innerHTML, /wait__again/);
  calls.at(-1).link({ ...failure, offline: true }); assert.doesNotMatch(status.innerHTML, /wait__again/);
  assert.ok(buttons[0].on); assert.equal(chart(), 'day'); assert.match(status.innerHTML, /近 7 天没读到，图里仍是 24 小时/);
  click(1); assert.equal(calls.length, 3); show('week'); show('late', calls[1]);
  assert.equal(chart(), 'week'); assert.ok(buttons[1].on); assert.equal(status.innerHTML, '');
  click(0); fail(); assert.match(status.innerHTML, /24 小时没读到，图里仍是近 7 天/); assert.ok(buttons[1].on);
  show('day'); assert.ok(buttons[0].on); click(1); click(0); show('late', calls.at(-2)); assert.equal(chart(), 'day');
  const cb = calls.at(-1), raw = { id: '恢复', series: [{ group: 'usage', read_points: { values: [6], start: 1, step: 1 }, points: [] }] };
  const expand = run(source('live/_lib/live-viz')('function sourcePoints(', 'function watchChart(') + 'sourcePoints');
  cb.phase({ phase: 'gone', meta: { withdrawn: true } }); cb.data(raw, meta);
  assert.equal(chart({ publicPaused: true }), undefined); assert.equal(status.innerHTML, '');
  cb.data(expand(raw), meta); cb.link({ data: raw, meta }); assert.equal(chart(), undefined);
  assert.equal(chart({ meta }), '恢复'); assert.equal(drawn.series[0].points[0][1], 6);
});

test('手机当日无覆盖仍能展开近 7 天用机、上网和电量', () => {
  const part = source('live/phone/page'), keys = ['usage', 'network', 'battery'], map = v => Object.fromEntries(keys.map(k => [k, v]));
  let groups;
  run(part('function refresh()', 'const board = V.board') + 'refresh()', {
    chartsBlocked: () => false, phone: { blocks: map({ state: 'unavailable' }) }, done: true, chartDone: new Set(keys), chartStates: {}, names: map('图表'),
    shownRanges: map('7d'), figures: map([]), groupPics: {}, palettes: [], chartPrivate: () => false, pcOffline: () => false,
    chartPack: key => ({ series: [key === 'usage' ? { daily_states: { days: [{ phone: { on: 45 } }] } }
      : key === 'network' ? { timeline: { rows: { day: { spans: [[100, 1]] } } } } : { points: [[100, 45]] }] }),
    board: { set: a => { groups = a; }, cards: () => [] }, V: { blockState: () => ({ empty: true }) },
    U: { status: () => ({ tone: 'none' }), isCutoffNote: () => false }, distinctNotes: () => () => '', groupMetrics: () => [],
    weekScreen: noop, line: noop, partialSignals: () => [], receivedTimes: noop, seconds: () => NaN, metric: noop, val: noop,
    sp: () => '', networkPrivate: noop, networkTotals: [], buildChapter: noop, chartNames: {}, chartStarts: {},
  });
  for (const g of groups) { assert.equal(g.empty, false); assert.ok(!g.wait); assert.match(g.blocks.at(-1).text, /今天.*近 7 天/); }
  const days = Array.from({ length: 7 }, (_, i) => i === 6 ? {} : { phone: { on: 90 } });
  const week = run(part('function weekScreen()', 'function groupMetrics') + 'weekScreen()', {
    series: () => ({ daily_states: { days } }), chartPrivate: () => false,
  });
  assert.equal(week.value, 540); assert.equal(week.label, '近 7 天已记录亮屏');
});

test('同场游戏只接收结束时刻和实测秒数都相符的详情，重读一次，完成后复用', async () => {
  const part = source('live/smooth/page'), requests = [];
  const g = { session_id: 'a', game_name: 'A', start: 46800, end: 48600, covered_seconds: 1800, avg_fps: 90, frame_stats_version: 2 };
  const api = run(part('let sessions =', 'function markSession(') +
    '({load: () => loadSessions({at: 50000, sessions: [g]}), row: () => curveOf(selected)})', {
    g, U: { restoredHeaderPosition: noop }, finite: Number.isFinite, seconds: t => t, data: {}, linkedAt: NaN,
    window: { Live: { viewerKind: () => 'owner', get: () => new Promise(resolve => requests.push(resolve)) } },
  });
  const finish = async (index, extra) => {
    const row = { ...g, avg_fps: 60, frame_points: [[46800, 60]], ...extra };
    requests[index]({ data: { game_status: { history: { sessions: [row] } } }, meta: { viewer: owner } }); await turn();
  };
  api.load(); await finish(0, { end: 47400, covered_seconds: 600 });
  assert.equal(api.row().avg_fps, 90); assert.equal(requests.length, 2);
  await finish(1, { covered_seconds: 600 }); assert.equal(api.row().frame_points, undefined); assert.equal(requests.length, 2);
  api.load(); await finish(2, { end: 47400 }); assert.equal(api.row().avg_fps, 90);
  await finish(3, {}); api.load(); assert.equal(api.row().frame_points.length, 1); assert.equal(requests.length, 4);
});

test('安全页进程图刷新时按七天回包更新间隔，不沿用旧包或一天图的步长', () => {
  const data = {}, note = {};
  const build = run(source('live/security/page')('function lifecycleData', 'let hashDone') + 'lifecycle', {
    data, document: { createElement: () => note }, C: { create: () => ({ set: noop }) }, sync: {}, D: { merge: () => ({ series: [] }) },
  });
  const view = build({ classList: { add: noop }, append: noop });
  function interval(life) {
    data.lifecycle = life;
    view.set();
    return note.textContent.match(/每(?:\s*\d+\s*(?:分钟|秒)|小时)一个点/)?.[0];
  }
  assert.equal(interval({ label: '近 7 天', step: 3600 }), '每小时一个点');
  assert.equal(interval({ label: '近 7 天', step: 180 }), '每 3 分钟一个点');
  assert.equal(interval({ range: '7d', bucket_seconds: 90 }), '每 90 秒一个点');
  assert.equal(interval({ range: '7d' }), undefined);
  assert.equal(interval({ label: '近 24 小时', step: 60 }), undefined);
});
test('安全页短命进程 100 条预览不冒充总量，首读和续读都可点回', async () => {
  const part = source('live/security/page'), host = {}, id = 'short_lived|*', key = 'short_lived', replies = [];
  let click;
  const api = run(part('const AUDIT_STEP =', 'function auditPeriod') + '({auditPages, auditRows, auditShown, auditFill})', {
    document: { addEventListener(_, f) { click = f; }, querySelector: () => host }, CSS: { escape: String },
    window: { Live: { get: async () => replies.shift() } }, U: { esc: String, sp: () => '', busyHtml: () => '等' },
    viewer: () => 'owner', stamp: noop, S: { text: () => 1 },
  });
  const rows = Array.from({ length: 100 }, () => ({ name: 'app', count: 1 }));
  const page = api.auditPages[key] = { rows: null, first: 5 };
  api.auditRows({ key, paged: true, source: rows });
  const fail = { meta: { status: 503 } }, ok = { meta: { viewer: owner }, data: { rows, next: '100', total: 101 } };
  const press = retry => click({ target: { closest: () => ({ dataset: { auditMore: id, ...retry }, closest: () => host }) } });
  replies.push(fail, ok, fail, { meta: ok.meta, data: { rows: rows.slice(0, 1), total: 101 } });
  await api.auditFill(key); assert.match(host.innerHTML, /只读到一部分，重新读取/); assert.doesNotMatch(host.innerHTML, /还有 95/);
  assert.equal(host.innerHTML.match(/more__chev/g).length, 2); press({ retry: '' }); assert.match(host.innerHTML, /aria-busy="true">等/);
  await turn(); assert.equal(page.total, 101); assert.equal(api.auditShown.has(id), false);
  api.auditShown.set(id, 100); await api.auditFill(key); assert.match(host.innerHTML, /再取下一批/);
  press(); await turn(); assert.equal(page.rows.length, 101); assert.equal(api.auditShown.get(id), 100);
});

test('电脑响应首读 503 留卡重试，撤回与 403 清除', async () => {
  const host = { querySelector: noop }, window = {}, timers = [];
  let link, meta = { status: 503, viewer: owner };
  window.Live = { get: async () => ({ meta }), watch: (_, q, cb) => { link = cb.link; } };
  window.LiveUI = { ...wait, esc: String, time: String, near: (_, fn) => fn(), html: (el, html) => { el.innerHTML = html; } };
  run(readFileSync(new URL('../site-v2/live/computer/responsiveness.js', import.meta.url), 'utf8'), {
    window, document: { addEventListener: noop }, performance, clearTimeout, setTimeout: f => timers.push(f),
  });
  const push = window.ComputerResponsiveness.mount(host); await turn();
  assert.equal(host.hidden, false); assert.match(host.innerHTML, /近 5 分钟电脑响应.*电脑响应没读到，正在重试/);
  assert.match(host.innerHTML, /wait__again/);
  for (const denial of [{ status: 503, withdrawn: true }, { status: 403 }]) {
    meta = { ...denial, viewer: owner }; await timers.shift()(); push(null, 'owner');
    assert.equal(host.hidden, true); assert.equal(host.innerHTML, '');
  }
  meta = { status: 404, viewer: owner }; await timers.shift()();
  assert.ok(host.hidden); assert.equal(timers.length, 0);
  link({ publicPaused: true, meta }); push(null, 'owner'); assert.ok(host.hidden);
  const data = { responsiveness: { window_end: new Date().toISOString(), frametime_spike_samples: 27 } };
  link({ data, meta: { viewer: owner, status: 200 } }); assert.ok(!host.hidden); assert.match(host.innerHTML, /27 次/);
});

test('已完工但没有评估样本时给出真实件数', () => {
  const part = source('live/agents/page');
  const column = run(part('const stats =', 'function ratioPlot(') + '(d, est) => { estPeriod = est; return accuracyColumn(d); }', {
    HOSTS: [{ id: 'a' }], estPeriod: 'all', known: Number.isFinite, int: String, esc: String, dim: noop,
  });
  const show = finishes => column({ work_stats: { hosts: { a: { work: { starts: 5, finishes }, estimate: { samples: 0 } } } } }, 'all');
  assert.match(show(3), /完工 3 件，暂不评估/); assert.match(show(0), /没有完工记录/);
  assert.doesNotMatch(show(undefined), /没有完工/);
  const period = { hosts: { a: { work: { finishes: 2 }, estimate: { samples: 0 } } } };
  const work_stats = { hosts: { a: { work: { starts: 7, finishes: 4 } } }, periods: { '7d': period } };
  assert.match(column({ work_stats }, '7d'), /完工 2 件，暂不评估/);
});

test('通知同窗修订状态和游标都重取已展开历史，按 receipt_id 去重', async () => {
  const part = source('live/notifications/page'), calls = [], meta = { viewer: owner }, period = { from: 'a', to: 'b' };
  let events, shown;
  const Live = { watch: (_, q, cb) => { events = cb; }, get: (_, { cursor }) => new Promise(resolve => calls.push({ cursor, resolve })) };
  const collect = run(part('let page=null,all=', 'let historyPending') + part('const audience=meta', 'function updateHistoryControl') +
    part('window.Live.watch(resource,null,{', 'requestAnimationFrame(()=>requestAnimationFrame') + 'collect', {
    window: { Live }, resource: 'notifications/deliveries', fixture: false, renderDelivery: batch => { shown = batch; },
    $: () => ({}), you: noop, updateHistoryControl: noop, bar: null, L: { offline: noop }, U: { blockNote: noop },
    parse: Date.parse, hero: { querySelector: noop },
  });
  const head = (status, next_cursor) => {
    events.data({ window: period, rows: [{ receipt_id: '1', status }], next_cursor }, meta); events.link({ meta });
  };
  const finish = async cursor => {
    const call = calls.shift(); assert.equal(call.cursor, cursor);
    call.resolve({ meta, data: { window: period, rows: [{ receipt_id: '1' }, { receipt_id: cursor }] } }); await turn();
    assert.equal(shown.rows.length, 2); assert.equal(shown.rows.at(-1).receipt_id, cursor);
  };
  head('failed', 'a'); collect(); await finish('a');
  head('sent', 'a'); assert.equal(shown.rows[0].status, 'failed'); await finish('a'); assert.equal(shown.rows[0].status, 'sent');
  head('sent', 'b'); await finish('b'); head('sent', null); assert.equal(shown.rows.length, 1);
});
