import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = path => readFileSync(new URL('../site-v2/live/' + path, import.meta.url), 'utf8');
function section(text, start, end) {
  const a = text.indexOf(start), b = text.indexOf(end, a);
  assert.ok(a >= 0 && b > a, start);
  return text.slice(a, b);
}
const noop = () => {};
const flush = () => new Promise(resolve => setImmediate(resolve));

test('首页展开两批变化后按原深度整批更新，失败可重试，收起换版再展开不读旧条目', async () => {
  const fold = vm.runInNewContext(section(source('_lib/live-ui.js'), 'function fold(btn', '// 鼠标悬停照旧') + 'fold',
    { foldKey: () => 'changes', folds: new Map(), returned: null, saveFolds: noop });
  const rows = {}, more = { hidden: true }, calls = [], replies = [];
  const toggle = { setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k]; }, addEventListener(_, fn) { this.click = fn; } };
  const box = { querySelector: s => s === '.rows' ? rows : more, setAttribute: noop, classList: { toggle: noop } };
  box.firstElementChild = box;
  const home = { projects: { changes_at: 'one', changes: [{ id: 'preview' }] } };
  const parts = { projects: { 'changes-box': box, 'more-changes': toggle, 'changes-status': {} } };
  const U = { fold, time: String, date: String, anchor: fn => fn(), isBusy: b => b.busy,
    waitBusy: (b, value) => b.busy = b.disabled = value, waitLine: () => '等候', waitMissingHtml: (_, reason) => reason };
  const Live = { get(name, query, _, fresh) {
    calls.push([name, query?.cursor, fresh]);
    return replies.shift();
  } };
  const check = vm.runInNewContext(section(source('l1.js'), 'function projectName(id)', 'function renderNotices(') + 'checkProjectChanges',
    { parts, U, home, viewer: 'public', project: null, window: { Live }, defaultCounts: { projectChanges: 3 },
      paintHTML: (el, value) => el.html = value, shortRow: c => c, paintList: (_, list) => rows.items = list });
  const batch = (at, id, next, q) => ({ data: { source_at: at, items: [{ id, text: id }], next, q } });
  const ids = () => rows.items.map(x => x.id).filter(Boolean).join(',');
  const update = at => { home.projects.changes_at = at; check(); };
  replies.push(batch('one', 'preview', 'p2', 'partial'), batch('one', 'before', null, 'partial'));
  await toggle.click();
  await more.onclick();
  check();
  assert.equal(ids(), 'before');
  assert.match(more.html, /重试/);
  assert.equal(calls.length, 2);
  replies.push(batch('two', 'new', 'p2'), { readFailed: true });
  update('two'); await flush();
  assert.equal(ids(), 'before');
  assert.match(more.html, /重试/);
  replies.push(batch('two', 'new', 'p2'), batch('two', 'after'));
  await more.onclick();
  assert.equal(ids(), 'new,after');
  assert.equal(more.hidden, true);
  let release;
  replies.push(new Promise(resolve => { release = resolve; }), batch('latest', 'current'));
  update('late'); update('latest'); await flush();
  release(batch('late', 'discard')); await flush();
  assert.equal(ids(), 'current');
  await toggle.click();
  update('closed');
  assert.ok(!box._loaded);
  assert.equal(calls.length, 8);
  replies.push(batch('closed', 'reopened', 'p2'));
  await toggle.click();
  assert.equal(ids(), 'reopened');
  assert.deepEqual(calls.map(x => x[1] || '-'), ['-', 'p2', '-', 'p2', '-', 'p2', '-', '-', '-']);
  assert.ok(calls.every(([name, , fresh]) => name === 'projects/changes' && fresh));
  replies.push(batch('other', 'wrong-batch'), batch('other', 'first', 'next'), batch('other', 'last'));
  await more.onclick();
  assert.equal(ids(), 'reopened');
  await more.onclick();
  assert.equal(ids(), 'first,last');
  assert.deepEqual(calls.slice(-3).map(x => x[1]), ['p2', undefined, 'next']);
  replies.push(batch('partial', 'head', 'tail', 'partial'), batch('partial', 'last', null, 'partial'));
  update('partial'); await flush();
  assert.equal(ids(), 'head,last');
  replies.push(batch('partial', 'corrected'));
  await more.onclick();
  assert.equal(calls.at(-1)[1], 'tail');
  assert.equal(ids(), 'head,corrected');
  replies.push(batch('single', 'new-only', null, 'partial'));
  update('single'); await flush();
  assert.equal(ids(), 'new-only');
  replies.push(batch('single', 'changed', null, 'stale'));
  home.projects.changes[0].text = '同一采时的公开改写';
  check(); await flush();
  assert.equal(ids(), 'changed');
  assert.match(more.html, /重试/);
  replies.push({ ...batch('revoked', 'not-visible'), meta: { publicationRevoked: true } });
  update('revoked'); await flush();
  assert.equal(ids(), '');
  assert.ok(!box._loaded && more.hidden);
});

test('项目日图只画读全的序列，遇到重复游标或失败回包就保留旧图', async () => {
  const script = source('project/page.js');
  const code = section(script, 'async function retryPage(', 'async function readChanges(')
    + section(script, 'async function loadGraph(', 'const cards = new Map()');
  for (const [pages, error] of [[['a', 'a']], [['a', 'b', 'a']], [['a', 'b'], {readFailed: true}],
    [['a', 'b'], {meta: {status: 503}}], [['a', 'b', null]]]) {
    const b = {chartLoaded: true, chartRequest: {viewerEpoch: 1, sourceAt: 'old'}, note: {}, explain: {}};
    let calls = 0, drawn;
    const Live = {get(_, {cursor}) {
      assert.ok(calls < pages.length);
      assert.equal(cursor, pages[calls - 1] ?? null);
      const data = {items: [calls], next: pages[calls++], at: 'new'};
      return {data, meta: {status: 200}, ...(calls === pages.length && error)};
    }};
    const load = vm.runInNewContext(code + 'loadGraph', {audience: 1, id: 'site', params: new URLSearchParams(),
      enc: encodeURIComponent, window: {Live, LiveProjectViz: {chart: (_, id, rows) => drawn = rows.join()}},
      sameViewer: () => true, isStale: () => false, lineOf: () => ({extra: []}), U: {html: noop},
      drawRecordCutoff: noop, balance: noop});
    await load(b, {id: 'daily', section: 'visits'});
    assert.equal(calls, pages.length);
    assert.equal(b.chartLoaded, !pages.at(-1));
    assert.equal(b.recordStaleAt, b.chartLoaded ? null : 'old');
    assert.equal(drawn, b.chartLoaded ? '0,1,2' : undefined);
  }
});

test('项目提交图在准备、失败和不完整名册时保留原采时，完整名册移除项目后撤图', async () => {
  const script = source('project/page.js'), days = ['2026-12-25'], at = days[0] + 'T12:00:00+08:00';
  const table = items => ({ at, activity: { days, items } }), row = { id: 'example', commits: [8] };
  const meta = { status: 200, viewer: { kind: 'public' } }, paints = [];
  let callbacks;
  const Live = { watch(_, query, handlers) { callbacks = handlers; assert.equal(query.state, 'active'); return {}; },
    get: async () => ({ data: table([row]), meta }) };
  const LiveChart = { limits: () => ({ max: 8 }), discrete: () => ({ line: '', dots: [] }), extremes: () => '' };
  const scriptParts = section(script, 'const isStale =', '\n') + section(script, 'const sameViewer =', '\n')
    + section(script, 'function observeActivity(', 'function changeRow(') + section(script, 'function commitsCell(', 'function fitStrip(');
  const scope = { id: row.id, proj: {}, first: false, projectViewer: 'public', window: { Live, LiveChart },
    readChanges: noop, dayStamp: String, esc: String, num: String, shortDate: String, custom: null, paints };
  const observe = vm.runInNewContext(scriptParts + `
    let activity, activityWatch, activityScope, activityRetryAt, openingActivity;
    function renderStrip() { paints.push(commitsCell((name, n) => name + n, activity)); }
    readSide(proj, [], null); observeActivity;`, scope);
  await flush();
  assert.match(paints.at(-1), /近 30 天提交<b>8/);
  for (const send of [
    () => callbacks.link({ warming: true, meta: { ...meta, status: 202 } }),
    () => callbacks.link({ readFailed: true, offline: false, meta: { ...meta, status: 0 } }),
    () => callbacks.link({ meta: { ...meta, status: 429 } }),
    () => callbacks.link({ meta: { ...meta, status: 503 } }),
    () => callbacks.data({ ...table([]), q: 'partial' }, meta),
    () => callbacks.data({ activity: { days } }, meta),
  ]) {
    send();
    assert.match(paints.at(-1), /<b>8.*数据截至 2026-12-25/);
    callbacks.link({ data: table([row]), refreshParts: [], meta: { ...meta, status: 304 } });
    assert.doesNotMatch(paints.at(-1), /数据截至/);
  }
  callbacks.data(table([]), { ...meta, viewer: { kind: 'owner' } });
  assert.match(paints.at(-1), /<b>8/);
  callbacks.data(table([]), meta);
  assert.equal(paints.at(-1), '');
  callbacks.data(table([row]), meta);
  callbacks.link({ meta: { ...meta, status: 403 } });
  assert.equal(paints.at(-1), '');
  for (const flag of ['warming', 'readFailed', 'offline']) {
    Live.get = async () => ({ [flag]: true, meta: { ...meta, status: 0 } });
    const start = observe('active');
    await start.read;
    start.listen((_, info) => assert.equal(info[flag], true, flag));
  }
});

test('海外流量开着跨过北京时间零点，旧总数、程序榜和曲线说明同时换成所属月日', () => {
  let now = Date.parse('2026-12-25T15:59:59Z'), midnight;
  const elements = new Map(), watches = [], chart = { set: noop, wait: noop };
  function el(key) {
    if (!elements.has(key)) elements.set(key, { querySelector: el, querySelectorAll: () => [], addEventListener: noop,
      replaceChildren: noop, parentElement: {}, classList: { add: noop } });
    return elements.get(key);
  }
  const document = { body: el('body'), getElementById: el, querySelector: el, querySelectorAll: () => [] };
  const LiveUI = { esc: String, sp: v => v || '', list: noop, time: () => '23:59', collectionText: noop, trafficBytes: String,
    separateTraffic: noop, topbar: noop, reading: () => ({ done: noop }), ghost: { card: noop, chart: noop, rows: noop, value: noop },
    waitMissing: noop, status: () => ({ lamp: '' }), head: String, html: (node, value) => node.textContent = value,
    onBeijingDayChange: fn => midnight = fn, anchor: fn => fn() };
  const LiveChart = { create: () => chart, date: at => new Date(+new Date(at) + 28800000).toISOString().slice(5, 10) };
  const window = { LiveUI, LiveChart, LiveLight: { add: noop, lightUp: noop, tone: noop }, LiveViz: { rank: () => chart, bars: () => chart },
    Live: { watch: (_, query, handlers) => watches.push(handlers) } };
  vm.runInNewContext(source('traffic/page.js'), { document, window, location: { search: '' }, URLSearchParams, requestAnimationFrame: noop,
    Date: class extends Date { static now() { return now; } } });
  const data = { upload: 5, download: 3, from: '2026-12-24T16:00:00Z', to: new Date(now).toISOString(), programs: [],
    days: [{ date: '2026-12-25', upload: 5, download: 3, q: 'partial' }] };
  for (const w of watches) w.data(data, { viewer: { kind: 'public' } });
  assert.match(el('curve-window').textContent, /从今天 0 点算/);
  now += 1000;
  midnight();
  for (const key of ['head', 'curve-window', 'program-title', 'days-note']) {
    assert.match(el(key).textContent, /12-25/);
    assert.doesNotMatch(el(key).textContent, /今天/);
  }
});

test('电脑页脚本到达前稳定性只留共用等待占位', () => {
  const block = section(source('computer/index.html'), 'id="stability-title"', '</section>');
  assert.match(block, /id="stability-summary">\s*<span data-wait><\/span>\s*<\/p>/);
  assert.doesNotMatch(block, /没有记录/);
});

test('首页等你卡只在可见事项里没有急留言、重要事项或红黄灯时标都不急', () => {
  const script = source('l1.js'), needs = { head: {}, messages: {}, closed: {}, foot: {} };
  const render = vm.runInNewContext(section(script, 'const urgent =', 'const cardHead =') +
    section(script, 'const allNotUrgent =', 'const MOBILE =') +
    section(script, 'function renderNeeds(', 'function oldestWait(') + 'renderNeeds', {
    parts: { needs }, project: 'a', viewer: 'owner', messageBodies: new Map(),
    U: { head: String, withChevron: String, collectionText: (_, __, value) => value },
    savedNeed: () => false, addressed: String, href: String, esc: String,
    paintHTML(el, html) { if (el === needs.head) el.html = html; },
    paintList: noop, needRow: it => it, needsPreview: rows => rows, fitCard: noop,
    recordStamp: noop, blockAt: noop, wrapPhrases: noop
  });
  const message = { id: '1', project: 'a', kind: 'know', is_ai_message: true, level: null };
  const urgent = { ...message, is_urgent_notice: true };
  function head(...items) {
    render({ items, counts: { choose: 0, do: 0, know: items.length, later: 0 }, closed7: 0 });
    assert.equal(needs.messages.hidden, false);
    return needs.head.html;
  }
  assert.doesNotMatch(head(urgent), /都不急/);
  assert.match(head(message), /都不急/);
  assert.match(head({ ...message, title: '急留言', is_urgent_notice: 'true' }), /都不急/);
  for (const flag of [{ level: 'important' }, { light: 'red' }, { light: 'yellow' }]) {
    assert.doesNotMatch(head({ ...message, ...flag }), /都不急/);
  }
  const other = { ...urgent, id: '2', project: 'b' };
  assert.match(head(message, other), /都不急/);
  assert.doesNotMatch(head(message, { ...other, project: 'a' }), /都不急/);
});

test('首页整包缺失只画本轮独立公开卡，收回其中一项后其余读数照常', () => {
  const script = source('l1.js'), viewer = { kind: 'public' }, seen = {};
  const read = n => ({ data: { n }, viewer, meta: { viewer, at: '2026-12-28T14:05:00Z', source: 'fallback' }, offline: true });
  const homeCards = { items: read(1), computer: read(2), ledger: read(3), 'tasks?scope=scheduled': read(4) };
  const lastState = { offline: true, viewer, phase: 'gone', meta: { publicationRevoked: true }, conn: { homePartial: true, homeCards } };
  const HOME_IDS = ['needs', 'computer', 'ledger', 'chats'];
  const paint = vm.runInNewContext(section(script, 'const partialHome =', 'function earlyState(') +
    section(script, 'function needsHidden(', 'const homeNeedsBlocked') +
    section(script, 'function paintHomeSection()', 'const bareHome =') +
    '() => { paintHomeSection(); seen.tasks = backupCard("tasks")?.data.n; }', {
    HOME_IDS, home: null, lastState, seen, U: { visitorWholeHidden: d => d?.visibility === 'owner' },
    cards: {}, early: new Map(), reads: Object.fromEntries(HOME_IDS.map(id => [id, { done: noop }])),
    timed: t => Number.isFinite(Date.parse(t)), hasCardData: (_, d) => !!d, earlyState: () => read(99),
    paintEarly(id, r) { if (!r) return false; seen[id] = r.data.n; return true; },
    emptyCard(id) { seen[id] = null; }, document: { body: { classList: { remove: noop } } },
    showHomeReadNotice: () => true, homeReadNotice: noop, readingNote: noop, labelCard: noop,
    balanceHome: noop, keepReader: noop, showHome: noop
  });
  paint();
  assert.deepEqual(seen, { needs: 1, computer: 2, ledger: 3, chats: null, tasks: 4 });
  homeCards.items.data.visibility = 'owner';
  homeCards.computer.meta.withdrawn = true;
  homeCards['tasks?scope=scheduled'].meta.viewer = { kind: 'owner' };
  paint();
  assert.deepEqual(seen, { needs: null, computer: null, ledger: 3, chats: null, tasks: undefined });
  delete homeCards.ledger;
  paint();
  assert.equal(seen.ledger, null);
  homeCards.ledger = read(5);
  lastState.publicPaused = true;
  paint();
  assert.equal(seen.ledger, null);
});
