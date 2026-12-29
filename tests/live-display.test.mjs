import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../site-v2/' + path, import.meta.url), 'utf8');
function section(path, from, to) {
  const src = read('live/' + path), i = src.indexOf(from), j = src.indexOf(to, i + 1);
  assert.ok(i >= 0 && j > i, path);
  return src.slice(i, j);
}

test('项目成品标题只缩写完整的 40 和 64 位编号，悬停保留本版全名', () => {
  const format = vm.runInNewContext(section('project/additions.js', 'function artifactName(', 'function recordCountUnit(') + 'value => artifactName(value, "public", String)',
    { U: { fieldText: String }, e: s => s.replaceAll('"', '&quot;') });
  for (const n of [40, 64]) {
    const hash = 'aB'.repeat(n / 2);
    const name = '报告_"' + hash + '.zip';
    assert.equal(format(name), '<span title="报告_&quot;' + hash + '.zip">报告_"aBaBaBaB…aBaB.zip</span>');
    assert.ok(format(hash).endsWith('>aBaBaBaB…aBaB</span>'));
    assert.equal(format(hash + '0'), hash + '0');
  }
});

test('长期只取公开成品的 960 档，CPU 卡未展开也订阅降频原因', () => {
  const query = vm.runInNewContext(section('_lib/live-viz.js', 'const chartPointSteps', 'function sourcePoints') + 'chartQuery');
  for (const width of [180, 900, 1440, 2560]) assert.equal(query('长期', '24h', width).points, 960);
  assert.equal(query('电源和温度', '24h', 1440).points, 1920);
  const cpu = { dataset: { key: 'cpu' }, querySelector: sel => sel === '.grp__head' ? '标题' : null };
  let targets;
  vm.runInNewContext(section('computer/page.js', 'function updateChartTargets()', 'function timedSeries(') + 'updateChartTargets()',
    { chartsWatch: { targets: fn => targets = fn }, chartsLayoutReady: true, charts: null, chartDone: new Set(),
      board: { cards: () => [cpu] }, $: () => ({ querySelectorAll: () => [] }) });
  assert.ok(targets({ key: 'machine' }).includes('标题'));
});

test('电脑响应卡已在视口时不等第一次滚动就取数', () => {
  let request;
  const window = { Live: { get: resource => { request = resource; return new Promise(() => {}); } },
    LiveUI: { html() {}, waitCell() {}, near: (_, start, afterScroll) => { if (!afterScroll) start(); } } };
  vm.runInNewContext(read('live/computer/responsiveness.js'), { window, document: { addEventListener() {} }, clearTimeout });
  window.ComputerResponsiveness.mount({});
  assert.equal(request, 'computer/responsiveness');
});

test('estimate chart keeps the axis readable and the rightmost value clear of accuracy', () => {
  const HOSTS = [{ color: 'blue' }], SIZES = [['small', '小单']];
  const plot = vm.runInNewContext(section('agents/page.js', 'function ratioPlot(', 'function weekLabels(') + '\nratioPlot',
    { HOSTS, SIZES, shown: () => HOSTS, missing: () => false, est: d => d, esc: String, known: Number.isFinite,
      pct: v => v * 100 + '%', dec: (v, digits = 1) => +v.toFixed(digits) });
  for (const v of [1, 2.95, 4, 6.1, 10.19, 22, 104]) {
    const svg = plot({ size_ratios: { small: { samples: 1, actual_over_estimate: v, accuracy: 0 } } }, [.8, 1.2], '估 20 分钟及以上的允许范围');
    const ticks = [...svg.matchAll(/<text x="([^"]+)" y="206"/g)].map(m => +m[1]);
    assert.ok(ticks.length >= 5 && ticks.length <= 7 && ticks.every((x, i) => !i || x - ticks[i-1] > 45));
    assert.ok(+svg.match(/<text x="([^"]+)" y="15"/)[1] >= 100);
    if (v === 10.19) {
      const [, dot, text] = svg.match(/<circle cx="([^"]+)"[^>]*\/><text x="([^"]+)"[^>]*text-anchor="end"[^>]*>10\.19×/);
      assert.ok(+text < +dot && svg.includes('准 0%'));
    }
  }
});

test('ticker: empty starts have no separator; linked runs and older feed use a space', () => {
  const window = { LiveTape: { stamp: Date.parse }, LiveUI: { fieldText: x => x, esc: String, visitorPrivateText: () => '' },
    AutomationPresentation: { resultTag: () => '' } };
  vm.runInNewContext(read('live/automation/runs.js'), { window });
  const { ticker } = window.AutomationRuns, at = new Date().toISOString();
  const start = { category: 'translator', status: 'running', startedAt: at, href: '/run' };
  const rows = ticker({}, [{ ...start, summary: '翻译官' }, { ...start, summary: '《他要什么》' },
    { ...start, status: 'completed', finishedAt: at, summary: '已完成' }], 'public');
  assert.equal(rows[0].html, '<span><em>开始</em></span>');
  assert.equal(rows[1].html, '<span><em>开始</em> 《他要什么》</span>');
  assert.equal(rows[1].href, '/run');
  const feed = ticker({ feed: [{ kind: 'done', at, actor: '翻译官', text: '已跑完：已完成' }] }, [], 'owner');
  assert.equal(feed[0].html, rows[2].html);
  assert.doesNotMatch(rows[2].html, /<\/em>：/);
});

test('vendor background is collapsed, survives refreshed counts, and clears when absent', () => {
  const summary = {}, span = {}, box = { open: false, querySelector: k => ({ summary, span })[k] };
  const render = vm.runInNewContext(section('tasks/page.js', 'function vendorBackground(', 'function waiting(') + '\nvendorBackground',
    { $: id => id === 'vendor-background' && box });
  assert.match(read('live/tasks/index.html'), /<details id="vendor-background"[^>]* hidden><summary>/);
  render({ count: 41, label: 'Office 和浏览器' });
  assert.ok(!box.hidden && !box.open && summary.textContent.includes('41') && span.textContent === 'Office 和浏览器');
  box.open = true;
  render({ count: 42, label: '新读数' });
  assert.ok(box.open && summary.textContent.includes('42'));
  for (const value of [{ count: 0 }, undefined]) {
    render(value);
    assert.ok(box.hidden && !box.open && !span.textContent && !summary.textContent);
  }
});

test('topbar synchronizes on first paint, history restore and hash navigation without a scroll frame', () => {
  const events = {}, window = { scrollY: 800, addEventListener: (k, fn) => { events[k] = fn; } };
  const node = () => ({ style: { setProperty() {} }, appendChild() {}, setAttribute() {}, classList: { add() {}, remove() {} } });
  const bar = { dataset: { state: 'full' }, addEventListener() {}, querySelectorAll: () => [], querySelector: () => ({ ...node(), textContent: 'AI' }) };
  const document = { addEventListener() {}, getElementById: () => bar, querySelectorAll: () => [], createElement: node };
  class Observer { observe() {} }
  vm.runInNewContext(read('first-layer/header/demo/topbar.js'), { window, document, location: { hash: '#topic' },
    MutationObserver: Observer, IntersectionObserver: Observer, ResizeObserver: Observer, URLSearchParams });
  assert.equal(bar.dataset.state, 'compact');
  window.scrollY = 0; events.pageshow();
  assert.equal(bar.dataset.state, 'full');
  window.scrollY = 900; events.hashchange();
  assert.equal(bar.dataset.state, 'compact');
  assert.equal(bar.dataset.hidden, 'false');
});

function grafanaLinks(grafana) {
  const window = {}, html = [];
  vm.runInNewContext(read('live/_lib/live-viz.js'), { window });
  const ctx = { window, V: window.LiveViz, data: { grafana }, grafana, URL, location: { href: 'https://example.invalid/' },
    charts: { from: '2026-01-01', to: '2026-01-02' }, U: { html: (_, value) => html.push(value) },
    route: String, part: String, esc: String, extraLinks: '' };
  const group = vm.runInNewContext(section('computer/page.js', 'const grafanaHref =', 'function gfState(') +
    section('computer/page.js', 'function renderGrafana()', '// ================= 组') + '\nrenderGrafana(); range(grafanaHref())', ctx);
  vm.runInNewContext(section('smooth/detail.js', 'function links()', 'const bar = U.topbar') + '\nlinks()', ctx);
  vm.runInNewContext(section('usage/page.js', 'function renderLinks(d)', '\n  }') + '\n}\nrenderLinks(data)', ctx);
  assert.equal(html.length, 3);
  return { html, group, detailGroup: ctx.V.grafanaGroup(grafana) };
}

test('paused Grafana has one public explanation link per page, even with stale dashboard URLs', () => {
  const root = 'https://grafana.wly0829.cn';
  for (const state of [{ state: 'paused', href: null }, { service_state: 'paused', href: root }]) {
    const { html, group, detailGroup } = grafanaLinks({ ...state, reachable: false, dashboards: [{ title: '整机硬件', url: root + '/d/old' }] });
    assert.ok(!group && !detailGroup);
    for (const value of html) {
      assert.equal(value.split('Grafana（平时停用）').length, 2);
      assert.ok(value.includes(`href="${root}" target="_blank" rel="noopener"`));
      assert.match(value, /gf--paused/);
      assert.doesNotMatch(value, /[?&](from|to)=|data-needs-pc|data-gf|没连上/);
    }
  }
});

test('running Grafana keeps dashboard ranges, PC requirements and connection notices', () => {
  const href = 'https://example.invalid/graphs';
  const { html: [computer, detail, usage], group, detailGroup } = grafanaLinks({ href });
  assert.ok(computer.includes(`href="${href}?from=1767225600000&to=1767312000000"`));
  assert.match(computer, /data-gf>Grafana /);
  assert.equal(group, href + '?from=1767225600000&to=1767312000000');
  const preset = href + '?from=now-90d&to=now';
  assert.equal(grafanaLinks({ href: preset }).group, preset);
  assert.equal(detailGroup, href);
  for (const value of [detail, usage]) assert.ok(value.includes(`data-needs-pc href="${href}"`));
  assert.match(grafanaLinks({ href, service_state: 'unavailable' }).html[0], /图表服务暂不可用/);
  assert.match(grafanaLinks({ href, reachable: false }).html[0], /没连上 Grafana 登录页/);
  for (const value of grafanaLinks({ href: null }).html) assert.doesNotMatch(value, /Grafana/);
});

test('frametime: null and omitted minutes split actual chart runs; measured zero survives', () => {
  const points = [[0, 0], [60, null], [120, 20], [480, 8]];
  const runs = vm.runInNewContext(section('smooth/page.js', 'function frametimePoints(', 'function weekFrames(') +
    section('_lib/live-chart.js', 'function gapsFor(', 'function limits(') +
    '\nconst values = frametimePoints(points, 60); time.missingIntervals = gapsFor(values, time); segments(values, { time, series: {} })',
    { finite: Number.isFinite, points, time: { t0: 0, t1: 540, bucketSeconds: 60, missingIntervals: [], offSpans: [] } });
  assert.deepEqual(JSON.parse(JSON.stringify(runs)), [[[0, 0]], [[120, 20]], [[480, 8]]]);
});

test('翻页回填失败保留旧行，同对象 304 能再补，迟到的失败不动新请求', async () => {
  const U = vm.runInNewContext(section('_lib/live-ui.js', 'const listAudience =', 'function refreshList(') + '({ listAudience, refillList })');
  for (const kind of ['owner', 'public']) {
    const batch = (item, next) => ({ data: { items: [item], next }, meta: { viewer: { kind }, status: 200, at: 1 }, refreshParts: [] });
    const Live = { get: async () => null };
    const list = vm.runInNewContext(`let state, resume, runs = batch('旧', 1), shown = 2, more = ['旧尾'], cursor, pendingRuns, pageFailed, pageRetry;
      ${section('automation/category/page.js', 'const runPageKey =', 'let watchingRuns')}
      ({ refreshRuns, rows: () => runs.data.items.concat(more).join(), busy: () => !!pendingRuns })`,
      { U, Live, id: 'auto-repair', batch, T: { viewerOf: () => kind }, schedule() {} });
    const head = batch('新', 1);
    await list.refreshRuns(head);
    assert.equal(list.rows(), '旧,旧尾');
    Live.get = async () => batch('新尾');
    await list.refreshRuns({ ...head, meta: { ...head.meta, status: 304 } });
    assert.equal(list.rows(), '新,新尾');
    const pending = [];
    Live.get = () => new Promise(resolve => pending.push(resolve));
    const old = list.refreshRuns(batch('迟到', 1)), current = list.refreshRuns(batch('最新', 1));
    await Promise.resolve();
    pending[0](null); await old;
    assert.ok(list.busy());
    pending[1](batch('最新尾')); await current;
    assert.equal(list.rows(), '最新,最新尾');
    Live.get = () => assert.fail('公开备用不能再读续页');
    const backup = batch('备用', 1); backup.meta.source = 'fallback';
    await list.refreshRuns(backup);
    assert.equal(list.rows(), '备用');
  }
});

test('自动修理按故障结论判断解决，断线不判未存', () => {
  const result = vm.runInNewContext(section('automation/runs.js', 'function repairResult(', 'function run(raw') + 'repairResult',
    { U: { visitorWholeHidden: () => false } });
  const row = { category: 'auto-repair', subject: {}, status: 'completed' };
  assert.match(result({ ...row, outcome: 'not_fixed' }), /程序这轮跑完.*还没解决/);
  assert.match(result({ ...row, outcome: 'fixed' }), /原问题已解决/);
  assert.match(result(row), /还没确认/);
  const placeholder = vm.runInNewContext(section('_lib/live-tape.js', 'const placeholder =', 'function paint(') + 'placeholder',
    { terminalNote: () => '', U: { waitMissingHtml: (_, reason) => reason } });
  assert.match(placeholder({ offline: true }, '这一轮'), /这一轮暂时没读到，正在重连/);
});

test('缺合格帧与工作名单缺项分开判断，首页与电脑页保留已知的重启影响', () => {
  const reason = '卡顿统计到 12:05，近一小时没有合格前台帧', names = { stutter: '卡顿' };
  const packet = { blocks: { stutters: { recorded_at: null } }, stutters: [] };
  const host = { isConnected: true, classList: { contains: () => false }, querySelector: () => null };
  const U = { fieldText: String, fieldHtml: String, esc: String, archiveStamp: String, isStale: () => false,
    html: (node, html) => node.html = html };
  const window = { LiveUI: U, Live: { offline: () => false } };
  const gaps = vm.runInNewContext(section('computer/page.js', 'function readingGaps(', 'function renderCount(') + 'readingGaps',
    { U, offline: window.Live.offline, judge: () => null, expired: () => false, stale: () => false, LIGHT_READINGS: {}, computerVisitorAt: null });
  assert.deepEqual([...gaps(packet, [], names).givenMissing], ['卡顿']);
  const { healthGap } = gaps({ ...packet, health_gaps: [reason] }, [], names);
  assert.equal(healthGap, reason);
  vm.runInNewContext(read('live/_lib/live-restart.js'), { window, document: { addEventListener() {} }, setTimeout() {}, clearTimeout() {} });
  const impact = { at: '12:05', valid_until: Date.now() / 1000 + 60, q: 'partial', partial: ['health'],
    health_gaps: [reason], field_gaps: { health: reason }, gap: reason };
  for (const count of [0, 2]) {
    for (const [overrides, basis] of [[{}, healthGap], [{ field_gaps: {} }, ''], [{ health_gaps: [] }, '']]) {
      window.showRestart(host, null, false, 'owner', { ...impact, count, ...overrides }, basis);
      assert.match(host.html, count ? /建议先别重启.*合格前台帧。重启会打断 2 项工作/ : /暂时无法判断.*没有会被打断的工作/);
      assert.doesNotMatch(host.html, /工作名单还没齐|至少|可以重启/);
      assert.equal(host.html.split(reason).length, 2);
    }
    for (const work of [{ partial: ['health', 'tasks'] }, { field_gaps: { tasks: '任务未核全' } }]) {
      window.showRestart(host, null, false, 'owner', { ...impact, count, ...work });
      assert.match(host.html, count ? /建议先别重启.*至少会打断 2 项工作/ : /工作名单还没齐/);
    }
  }
});

const before = '2026-12-31T15:59:59Z', after = '2026-12-31T16:00:00Z';
const newYearClock = () => class extends Date {
  static at = Date.parse(before);
  static now() { return this.at; }
};

test('北京元旦一到，项目、逐项记录和微信档案都只省略当年年份', () => {
  const Date = newYearClock(), run = (code, names) => vm.runInNewContext(code + names, { Date, sp: String });
  const { stamp, metricText } = run(section('project/page.js', 'const historyYear =', 'const SCOPE_WORDS'), '({stamp, metricText})');
  const human = run(section('records/page.js', 'function humanTime(', 'const bytes ='), 'humanTime');
  const { md, dash } = run(section('project/wechat.js', 'const year =', 'const n2 ='), '({md, dash})');
  for (const format of [stamp, human, dash, metricText]) {
    assert.equal(format(before), '12-31 23:59');
    assert.equal(format(after), '2027-01-01 00:00');
  }
  assert.equal(md(before), '12月31日');
  Date.at = Date.parse(after);
  for (const format of [stamp, human, dash, metricText]) {
    assert.equal(format('2026-12-31'), '2026-12-31');
    assert.equal(format(before), '2026-12-31 23:59');
    assert.equal(format(after), '01-01 00:00');
  }
  assert.equal(md(after), '1月1日');
  assert.equal(md(before), '2026年12月31日');
});

test('对话统计跨北京零点沿用真实日期，首页分批换日不串数', () => {
  const Date = newYearClock(), card = { querySelector() {} }, links = { dataset: { links: 'today' } };
  const data = { opened: 1, manual_opened: 1, helpers: 0, window: { to: before } };
  const agents = { date: '2026-12-31', activity: { periods: { today: { as_of: before, total: {
    by_activity: { conversation: { actual_minutes: 60 }, subagent: { actual_minutes: 0 } } } } } } };
  const runs = { from: '2026-12-30T16:00:00Z', at: after, finished_runs: 3 };
  let midnight;
  const U = { onBeijingDayChange: f => midnight = f, html: (el, html) => el.html = html,
    fieldHtml: String, collectionText: (_, d, n) => String(n) };
  const render = vm.runInNewContext(section('chats/page.js', 'let homeFull =', 'let activeChats =') +
    'homeFull = home; homeFullKind = viewer; renderStats', { Date, U, viewer: 'public', esc: String, route: String,
      home: { agents: { today: agents }, automation: { results_today: runs } }, $: () => card, recentState: null,
      dayClock: String, boardOf() {}, fullVisitorAt: null, document: { querySelectorAll: () => [links] }, daily: { set() {}, wait() {} } });
  render({ today: data, week: data });
  assert.match(card.html, /<h2>今天<\/h2>/);
  assert.match(links.html, /hours=today.*date=today/);
  Date.at = Date.parse(after);
  midnight();
  assert.match(card.html, /<h2>2026-12-31<\/h2>/);
  assert.match(links.html, /hours=yesterday.*2026-12-31 干了.*date=2026-12-31.*自动任务另跑了/);
  render({ today: { ...data, window: { to: after } }, week: data });
  assert.match(card.html, /<h2>今天<\/h2>/);
  assert.doesNotMatch(links.html, /hours=today|date=today/);
  delete runs.from;
  agents.date = '2027-01-01';
  render({ today: data, week: data });
  assert.match(links.html, /今天 干了.*date=today.*今天 自动任务/);
});

test('使用时间跨北京零点不等新包，两个图和截止说明一起换日', () => {
  const Date = newYearClock(), nodes = {}, el = key => nodes[key] ??= { set(d) { this.last = d.labels.at(-1); } };
  let midnight;
  const usage = { days: Array.from({ length: 14 }, (_, i) => ({ day: '2026-12-' + (18 + i), active: 60 })), window: { to: before } };
  const part = (a, b) => section('usage/page.js', a, b);
  const env = { Date, usage: null, renderHero() {}, esc: String, S: { partial: () => false }, IN_USE_HUE: '', LAST_WEEK_HUE: '',
    U: { onBeijingDayChange: f => midnight = f, html: (e, v) => e.html = v }, host: { querySelector: el },
    V: { bars: e => e, dayLabel: day => ({ md: day.slice(5), wd: '周四' }) } };
  const draw = vm.runInNewContext(part('const BJ =', 'const FOCUS_MIN_SECONDS') + part('function cutStart(', 'const span =') +
    part('function yearDays(', 'const focusMinutes =') + 'const renderBoard = [' + part("{ key: 'days'", "{ key: 'where'") +
    '][0].build(host).set;\n' + part('U.onBeijingDayChange(', 'watchUsage();') + 'renderBoard', env);
  midnight();
  assert.equal(el('[data-x="days"]').last, undefined);
  env.usage = usage;
  draw();
  const plots = ['days', 'cmp'].map(key => el(`[data-x="${key}"]`)), key = el('[data-x="cmp-key"]');
  assert.ok(plots.every(p => p.last.text === '今天'));
  assert.match(key.html, /今天只算到 23:59/);
  Date.at = Date.parse(after);
  midnight();
  assert.ok(plots.every(p => !p.last.title.includes('今天') && p.last.text !== '今天'));
  assert.doesNotMatch(key.html, /今天只算到/);
});
