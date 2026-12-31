import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('..', import.meta.url);
const read = rel => readFileSync(new URL(rel, ROOT), 'utf8');
const slice = (src, from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `missing slice: ${from} .. ${to}`);
  return src.slice(a, b);
};
const noop = () => {};

function estTextWidth(text, fs) {
  return [...String(text ?? '')].reduce((sum, ch) =>
    sum + (/[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch) ? fs * 1.0 : fs * 0.6), 0);
}

function parseSvgAxisTicks(svg, axisY) {
  const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  assert.ok(vb, 'SVG must have viewBox');
  const viewW = Number(vb[1]), viewH = Number(vb[2]);
  const re = /<text\s+x="([^"]+)"\s+y="([^"]+)"\s+text-anchor="([^"]+)"([^>]*)>([\s\S]*?)<\/text>/g;
  const ticks = [];
  for (const m of svg.matchAll(re)) {
    const x = Number(m[1]), y = Number(m[2]), anchor = m[3], attrs = m[4], body = m[5];
    if (Math.abs(y - axisY) > 1.5) continue;
    const tspan = body.match(/<tspan[^>]*dy="([^"]+)"[^>]*font-size:([\d.]+)px[^>]*>([^<]*)<\/tspan>/);
    const main = body.replace(/<tspan[\s\S]*?<\/tspan>/g, '').trim();
    const inlineFs = attrs.match(/font-size:([\d.]+)px/);
    ticks.push({
      x, y, anchor, main,
      inlineFs: inlineFs ? Number(inlineFs[1]) : null,
      sub: tspan ? tspan[3] : '',
      subDy: tspan ? Number(tspan[1]) : 0,
      subFs: tspan ? Number(tspan[2]) : 0,
    });
  }
  return { viewW, viewH, ticks };
}

function assertNoOverlapAndNoClip(svg, axisY, fontSizes, label) {
  const { viewW, viewH, ticks } = parseSvgAxisTicks(svg, axisY);
  assert.ok(ticks.length >= 2, `${label}: expected >= 2 axis ticks`);
  for (const t of ticks) {
    if (t.sub) {
      const bottom = t.y + t.subDy + t.subFs * 0.25;
      assert.ok(bottom <= viewH, `${label}: year tspan bottom ${bottom.toFixed(1)} exceeds viewBox height ${viewH}`);
    }
  }
  for (const fs of fontSizes) {
    const effFs = t => t.inlineFs ?? fs;
    const bounds = ticks.map(t => {
      const w = Math.max(estTextWidth(t.main, effFs(t)), t.sub ? estTextWidth(t.sub, t.subFs || 10) : 0);
      const left = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2;
      const right = left + w;
      return { left, right, text: t.main };
    });
    for (const b of bounds) {
      assert.ok(b.left >= -1 && b.right <= viewW + 1, `${label} @${fs}px: tick "${b.text}" [${b.left.toFixed(1)}, ${b.right.toFixed(1)}] out of [0, ${viewW}]`);
    }
    for (let i = 1; i < bounds.length; i++) {
      const gap = bounds[i].left - bounds[i - 1].right;
      assert.ok(gap > 0, `${label} @${fs}px: ticks "${bounds[i - 1].text}" and "${bounds[i].text}" overlap by ${gap.toFixed(1)}px`);
    }
  }
  return { viewW, viewH, ticks };
}

function loadTape(nowIso) {
  const tapeSrc = read('site-v2/live/_lib/live-tape.js');
  const LiveChart = {
    limits: vals => {
      const flat = vals.flat().filter(Number.isFinite);
      return { min: Math.min(0, ...flat), max: Math.max(1, ...flat), upper: false };
    },
    discrete: (values, x, y) => {
      const pts = values.map((v, i) => Number.isFinite(v) ? `${x(i)},${y(v)}` : null).filter(Boolean);
      return { line: pts.length ? 'M' + pts.join('L') : '', dense: false };
    },
    extremes: () => '',
  };
  const ctx = vm.createContext({
    window: {
      LiveUI: { esc: s => String(s ?? ''), you: v => v === 'owner' ? '你' : '本人' },
      Live: { clock: () => nowIso },
      LiveChart,
    },
    location: { search: '', origin: 'https://wly0829.cn' },
    document: { addEventListener: noop },
    URL, URLSearchParams, Intl, Date, Math, Number, Array, Object, Set, Map,
  });
  vm.runInContext(tapeSrc, ctx);
  return ctx.window.LiveTape;
}

// ============================================================================
// 1. P1-3: /live/computer/ 底部走势表动态盘符，永不硬编码 E 盘
// ============================================================================
test('P1-3 computer/page.js: 底部走势表 disk-free 动态跟随盘符，永不硬编码 E 盘', () => {
  const src = read('site-v2/live/computer/page.js');
  assert.doesNotMatch(src, /'disk-free'\s*:\s*'E 盘剩余'/, 'must not hardcode E 盘剩余 in WEAVE_LABEL');

  let currentMetric = null;
  let weaveOpts = null;
  const snippet =
    slice(src, 'const cleanUnit =', 'const NOW =') +
    slice(src, 'const WEAVE_LABEL =', 'function fitWeaveAxis()') +
    '({ WEAVE_LABEL, diskFreeLabel })';
  const env = {
    sp: s => String(s ?? '').replace(/([A-Za-z])([\u4e00-\u9fff])/g, '$1 $2'),
    knownSeriesNames: { 'disk-free': '最紧的盘剩余' },
    metric: id => id === 'disk-free' ? currentMetric : null,
    series: () => null,
    snapshot: () => null,
    sameBasis: () => true,
    historyName: () => '',
    pressureLine: () => 'mem-pressure',
    bucket: s => s?.id === 'disk-free' ? '日值' : '分钟均值',
    weaveBucket: () => '分钟均值',
    GROUPS: [{ group: '磁盘', palette: ['blue'] }],
    SERIES_HUE: {},
    sync: {},
    reading: () => ({}),
    $: () => ({}),
    V: { weave: (_host, opts) => { weaveOpts = opts; return {}; } },
    Map, Object,
  };
  const { WEAVE_LABEL, diskFreeLabel } = vm.runInNewContext(snippet, env);
  assert.equal(WEAVE_LABEL['disk-free'], '最紧的盘剩余');

  // metric('disk-free') 指出最紧盘为 D 盘
  currentMetric = { id: 'disk-free', note: 'D盘', value: 1050.3 };
  assert.equal(diskFreeLabel({ id: 'disk-free', label: '最紧的盘剩余' }), 'D 盘剩余');
  assert.equal(weaveOpts.label({ id: 'disk-free', label: '最紧的盘剩余' }), 'D 盘剩余 · 日值');

  // series 自身带盘符优先（如 C 盘或带单位的 F 盘）
  assert.equal(diskFreeLabel({ id: 'disk-free', drive: 'C' }), 'C 盘剩余');
  assert.equal(diskFreeLabel({ id: 'disk-free', label: 'F 盘剩余 (GB)' }), 'F 盘剩余');

  // 拿不到盘符时回退 '最紧的盘剩余'
  currentMetric = null;
  assert.equal(diskFreeLabel({ id: 'disk-free', label: '最紧的盘剩余' }), '最紧的盘剩余');
  assert.equal(weaveOpts.label({ id: 'disk-free', label: '最紧的盘剩余' }), '最紧的盘剩余 · 日值');

  // 受限对象原样透传，不拼成 [object Object]
  const priv = { visibility: 'owner', hidden: true };
  currentMetric = { id: 'disk-free', note: priv };
  assert.equal(weaveOpts.label({ id: 'disk-free', label: '最紧的盘剩余' }), priv);
});

// ============================================================================
// 2. P1-1: /live/agents/ 按周走势、按周比·登记工时、本人跟三家说了多少 跨年防叠与防裁
// ============================================================================
test('P1-1 agents/page.js & moved.js: 2027-01-01 跨年三张图紧凑短标 + 首格/年界双行年份 + 零叠字零裁切', () => {
  const now2027 = '2027-01-01T04:04:00+08:00';
  const T = loadTape(now2027);
  const agentsSrc = read('site-v2/live/agents/page.js');
  const movedSrc = read('site-v2/live/agents/moved.js');

  const HOSTS = T.HOSTS;
  const makeWeeks = starts => starts.map(week_start => ({
    week_start,
    estimate: { samples: 8, accuracy: 0.75 },
    work: { actual_minutes: 600 },
  }));

  const agentsApi = vm.runInNewContext(
    slice(agentsSrc, 'function weekLabels(d)', 'function reasons(d)') +
    '\nconst columns = (rows, highlight) => T.columns({ rows, width: 440, height: 236, fmt: v => v >= 10 ? int(v) : dec(v), grow: false, highlight });\n' +
    '({ weekLabels, trend, columns })',
    {
      T, HOSTS, list: T.list, int: T.int, dec: T.dec, esc: T.esc,
      stats: (d, h) => d.work_stats.hosts[h.id],
      shown: () => HOSTS,
      missing: () => false,
      firstTime: () => false,
    }
  );

  // 场景 A: 2027-01-01（10 周 2026-10-26..2026-12-28，最后一周为「这周」）
  const weeks10 = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'];
  const d10 = { work_stats: { hosts: Object.fromEntries(HOSTS.map(h => [h.id, { weeks: makeWeeks(weeks10) }])) } };
  const trendHtml = agentsApi.trend(d10);
  const trendSvg = trendHtml.match(/<svg[\s\S]*?<\/svg>/)[0];
  assert.doesNotMatch(trendSvg, />2026-\d\d-\d\d 周</, 'trend axis must not print 10-char YYYY-MM-DD 周');
  assert.match(trendSvg, /<title>2026-10-26 周 · 75%<\/title>/, 'circle title keeps full year');
  const trendParsed = assertNoOverlapAndNoClip(trendSvg, 208, [11, 17], 'agents trend 10w');
  assert.equal(trendParsed.ticks[0].main, '10-26 周');
  assert.equal(trendParsed.ticks[0].sub, '2026');
  assert.equal(trendParsed.ticks.at(-1).main, '这周');
  assert.equal(trendParsed.ticks.filter(t => t.sub === '2026').length, 1);

  const labels10 = agentsApi.weekLabels(d10);
  const colSvg = agentsApi.columns(weeks10.map((_, i) => ({ label: labels10[i], parts: [{ color: '#00a650', value: 10 }] })), -1);
  assert.doesNotMatch(colSvg, />2026-\d\d-\d\d 周</);
  const colParsed = assertNoOverlapAndNoClip(colSvg, 230, [10.5, 11], 'agents work columns 10w');
  assert.equal(colParsed.ticks[0].sub, '2026');
  assert.equal(colParsed.ticks.at(-1).main, '这周');

  // 场景 B: 跨过元旦后的多周（2026-11-30 .. 2027-01-11）——首格标 2026，年界首格标 2027
  const weeksCross = ['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'];
  const dCross = { work_stats: { hosts: Object.fromEntries(HOSTS.map(h => [h.id, { weeks: makeWeeks(weeksCross) }])) } };
  const crossTrendSvg = agentsApi.trend(dCross).match(/<svg[\s\S]*?<\/svg>/)[0];
  const crossParsed = assertNoOverlapAndNoClip(crossTrendSvg, 208, [11, 17], 'agents trend cross-boundary');
  assert.deepEqual(crossParsed.ticks.filter(t => t.sub).map(t => t.sub), ['2026', '2027']);

  // 场景 C: 同年（2027-03-15，全 2027 周）——不加年份副行，原 viewBox 高度 214/236 不变
  const T2027 = loadTape('2027-03-15T10:00:00+08:00');
  const sameYearSvg = T2027.line({
    series: [{ color: '#00a650', values: [0.5, 0.7, 0.8] }],
    labels: [
      { text: '02-22 周', year: '2027', title: '02-22 周' },
      { text: '03-01 周', year: '2027', title: '03-01 周' },
      { text: '这周', year: '2027', title: '这周' },
    ],
    width: 470, height: 214, max: 1, labelFontSize: 17, draw: false,
  });
  assert.match(sameYearSvg, /viewBox="0 0 470 214"/);
  assert.doesNotMatch(sameYearSvg, /<tspan/);

  // 场景 D: moved.js stackCols（本人跟三家说了多少）——30 天 & 7 天跨年
  const stackCols = vm.runInNewContext(
    'const only = null, sum = (v, ks) => ks.reduce((a, h) => a + (known(v?.[h.id]) ? v[h.id] : 0), 0), first = () => false, fam = id => HOSTS.find(h => h.id === id), dateKey = s => s;' +
    slice(movedSrc, 'const todayKey =', 'const sinceWord =') +
    slice(movedSrc, 'function stackCols(', 'const skillCount =') +
    'stackCols',
    { T, HOSTS, known: T.known, int: T.int, esc: T.esc, window: { Live: { clock: () => now2027 } }, Date, Math, Array, Object }
  );
  const makeDays = (startIso, count) => Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.parse(startIso + 'T12:00:00+08:00') + i * 86400000 + 8 * 3600000).toISOString().slice(0, 10);
    return { date: d, v: { claude: 10, codex: 8, antigravity: 5 } };
  });
  for (const [start, count, label] of [['2026-12-26', 7, 'talk 7d'], ['2026-12-03', 30, 'talk 30d'], ['2026-11-03', 60, 'talk 60d']]) {
    const svg = stackCols('talk', makeDays(start, count), HOSTS, '句');
    assert.doesNotMatch(svg, />2026-\d\d-\d\d</, `${label}: no 10-char tick`);
    const parsed = assertNoOverlapAndNoClip(svg, 243, [11], label);
    assert.equal(parsed.ticks[0].sub, '2026', `${label}: first tick carries 2026`);
    assert.equal(parsed.ticks.at(-1).main, '01-01', `${label}: last tick is 01-01`);
    assert.equal(parsed.ticks.at(-1).sub, '2027', `${label}: year-boundary tick carries 2027`);
    assert.equal(parsed.ticks.filter(t => t.sub).length, 2, `${label}: only 2 year annotations`);
  }
});

// ============================================================================
// 3. P1-1: /live/ledger/ pairBars、平均多久了结、.lg-axis 跨年防叠与防裁
// ============================================================================
test('P1-1 ledger/board.js: 2027-01-01 pairBars、平均多久了结与 .lg-axis 紧凑短标且零叠字零裁切', () => {
  const now2027 = '2027-01-01T04:04:00+08:00';
  const T = loadTape(now2027);
  const boardSrc = read('site-v2/live/ledger/board.js');

  const days7 = ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'];

  const fixedNow = Date.parse(now2027);
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [fixedNow])); }
    static now() { return fixedNow; }
  }

  // 3a. pairBars
  const pairBars = vm.runInNewContext(
    slice(boardSrc, 'function pairBars(days)', '// —— 筛选按钮：') + 'pairBars',
    { T, Date: FakeDate, Math, Array, Object, known: T.known, int: T.int, day: T.day, esc: T.esc }
  );
  const pairSvg = pairBars(days7.map(date => ({ date, opened: 5, closed: 4 })));
  assert.doesNotMatch(pairSvg, />2026-12-\d\d</);
  const pairParsed = assertNoOverlapAndNoClip(pairSvg, 135, [11, 14], 'ledger pairBars');
  assert.equal(pairParsed.ticks.length, 7);
  assert.equal(pairParsed.ticks[0].main, '12-26');
  assert.equal(pairParsed.ticks[0].sub, '2026');
  assert.equal(pairParsed.ticks[6].main, '今天');
  assert.equal(pairParsed.ticks[6].sub, '2027');
  assert.equal(pairParsed.ticks.filter(t => t.sub).length, 2);

  // 3b. 平均多久了结 (T.line width=300, height=110, labelFontSize=12.5)
  const avgSvg = T.line({
    series: [{ color: '#00a650', values: [1.2, 1.5, 1.1, 0.9, 1.4, 1.3, 1.0] }],
    labels: days7.map(date => ({ text: date.slice(5), year: date.slice(0, 4), title: T.day(date + 'T12:00:00+08:00') })),
    width: 300, height: 110, labelFontSize: 12.5, fmt: v => T.dec(v), draw: false,
  });
  assert.doesNotMatch(avgSvg, />2026-12-\d\d</);
  const avgParsed = assertNoOverlapAndNoClip(avgSvg, 104, [11, 12.5], 'ledger avgClose T.line');
  assert.equal(avgParsed.ticks[0].main, '12-26');
  assert.equal(avgParsed.ticks[0].sub, '2026');
  assert.equal(avgParsed.ticks.at(-1).main, '01-01');
  assert.equal(avgParsed.ticks.at(-1).sub, '2027');

  // 3c. .lg-axis 在 1440px (700px 轨)、1280px (540px 轨)、1024px (324px 轨) 都不叠字且保留 2026/2027
  const trackSnippet =
    slice(boardSrc, 'const yearPrefix =', 'const readings =') +
    'const DAY = 86400000; const viewer = "public"; const kind = ""; const showAll = { owed: false, parked: false }; const up = { id: null };' +
    'const you = () => "本人"; const F = v => String(v ?? ""); const titleOf = it => it.title; const titleMark = () => "";' +
    'const vtag = () => ""; const link = (h, t) => t; const publicBackup = () => false; const asOf = () => "04:04";' +
    'const previous = (k, v) => [v]; const readingNote = () => ""; const owed = d => d.items; const decided = () => [];' +
    'const KINDS = [["", "全部"]]; const kindOf = () => "repair"; const filteredGroups = all => ({ owed: [], parked: all });' +
    'const nextOf = it => it.next_at; const positive = n => Number.isInteger(n) && n > 0; const full = () => false;' +
    'const nextLabel = () => "下次看"; const active = () => false; const paused = () => false; const itemMeta = () => "自动修理 记的";' +
    slice(boardSrc, 'function spread(', '// “现在”竖线跟着时间往右走') +
    'track';

  const sample = {
    at: now2027,
    items: [{ id: 'a', title: '跨年事项', accepted: '2026-12-12T10:00:00+08:00', next_at: '2027-01-05T12:00:00+08:00', state: 'deferred' }],
  };
  for (const laneW of [700, 540, 324]) {
    const U = { esc: s => String(s ?? ''), fieldText: v => String(v ?? ''), shouldFold: () => false, isStale: () => false, offline: () => false };
    const track = vm.runInNewContext(trackSnippet, {
      T, U, Live: { clock: () => now2027 }, Date: FakeDate, Math, Number, Array, Object, Boolean,
      esc: U.esc, list: T.list, known: T.known, int: T.int, stamp: T.stamp, day: T.day,
      window: { innerWidth: laneW + 720 },
      page: { root: { querySelector: () => ({ clientWidth: laneW }) } },
      state: { meta: { at: now2027 } },
    });
    const html = track(sample);
    const axisMatch = html.match(/<div class="lg-axis"[^>]*>([\s\S]*?)<\/div>/);
    assert.ok(axisMatch, `laneW=${laneW}: .lg-axis must exist`);
    assert.match(axisMatch[0], /height:28px/, `laneW=${laneW}: cross-year .lg-axis must reserve 28px height`);
    const spans = [...axisMatch[1].matchAll(/<span style="left:([\d.]+)%([^"]*)"[^>]*>([^<]+)(?:<small[^>]*>([^<]*)<\/small>)?<\/span>/g)]
      .map((m, idx) => ({ idx, px: Number(m[1]) * laneW / 100, style: m[2], text: m[3], year: m[4] || '' }));
    // 模拟 board.css @container (max-width: 360px) 隐藏偶数子元素
    const visible = laneW <= 360 ? spans.filter(s => s.idx % 2 === 0) : spans;
    assert.ok(visible.every(s => /^\d{2}-\d{2}$/.test(s.text)), `laneW=${laneW}: all axis ticks compact MM-DD`);
    assert.deepEqual(visible.filter(s => s.year).map(s => s.year), ['2026', '2027'], `laneW=${laneW}: visible ticks annotate 2026 and 2027`);
    for (let i = 1; i < visible.length; i++) {
      const gap = visible[i].px - visible[i - 1].px - estTextWidth(visible[i].text, 11.5);
      assert.ok(gap > 4, `laneW=${laneW}: ticks ${visible[i - 1].text} and ${visible[i].text} too close (${gap.toFixed(1)}px)`);
    }
  }
});

// ============================================================================
// 4. P1-1 & P2-3: /live/chats/ 每天开了几个对话跨年轴 + 近 7 天型号表不重复副标题整句
// ============================================================================
test('P1-1 & P2-3 chats/page.js & live-viz.js: 跨年日柱紧凑短标防叠 + 型号表缺值列用 — 不重复副标题', () => {
  const now2027 = '2027-01-01T04:04:00+08:00';
  const fixedNow = Date.parse(now2027);
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [fixedNow])); }
    static now() { return fixedNow; }
  }

  // 4a. chats/page.js renderStats 传给 daily.set 的跨年标签 + 型号表重复文案修复
  const chatsSrc = read('site-v2/live/chats/page.js');
  const nodes = {};
  const $ = id => nodes[id] ??= { html: '', hidden: false, querySelector() {} };
  let dailyPayload = null;
  const U = {
    onBeijingDayChange: noop,
    html: (el, h) => { el.html = h; },
    fieldHtml: s => typeof s === 'object' ? `<span class="live-mark">私密</span>` : String(s ?? ''),
    fieldText: s => String(s ?? ''),
    collectionText: (_l, m, v, key) => {
      const lower = m?.lower_bound === true || m?.q === 'partial' && (!Array.isArray(m.partial) || m.partial.includes(key));
      return `${lower ? '至少 ' : ''}${v}`;
    },
    shouldFold: n => n > 1,
    date: at => {
      const d = new Date(Date.parse(at) + 8 * 3600000).toISOString().slice(0, 10);
      return d.startsWith('2027-') ? d.slice(5) : d;
    },
    waitMissingHtml: (_a, reason) => reason || '没读到',
    offline: () => false,
    offlineCardText: () => '离线',
  };
  const renderStats = vm.runInNewContext(
    slice(chatsSrc, 'let homeFull =', 'let activeChats =') + 'renderStats',
    {
      Date: FakeDate, U, viewer: 'public', esc: s => String(s ?? ''), route: s => s,
      $: $, recentState: null, dayClock: () => '', boardOf: () => null, fullVisitorAt: null,
      document: { querySelectorAll: () => [] },
      daily: { set: p => { dailyPayload = p; }, wait: noop },
      Object, Array, Map, Set, Number, Math, String,
    }
  );
  const days = ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']
    .map(d => ({ at: d + 'T00:00:00+08:00', claude: 3, gpt: 2, antigravity: 1 }));
  renderStats({
    today: { opened: 2, helpers: 5, manual_opened: 1, window: { to: now2027 }, models: [] },
    week: {
      opened: 40, helpers: 120, manual_opened: 25, window: { to: now2027 },
      models: [
        { model: 'Claude Opus 5.5', vendor: 'claude', opened: null, helpers: 18, q: 'partial', gap: '只显示有记录的对话和帮手' },
        { model: 'GPT-6 Luna', vendor: 'gpt', opened: null, helpers: 42, q: 'partial', gap: '只显示有记录的对话和帮手' },
        { model: 'GPT-6.2 Sol', vendor: 'gpt', opened: 12, helpers: 30, q: 'ok' },
        { model: 'Gemini 4 Neon', vendor: 'antigravity', opened: 0, helpers: 8, q: 'partial', partial: ['opened'] },
        { model: 'Secret Model', vendor: 'claude', opened: { visibility: 'owner', hidden: true }, helpers: 1, q: 'ok' },
      ],
    },
    days,
  });

  // 核对 daily.set 的紧凑跨年标签
  assert.deepEqual(dailyPayload.labels.map(l => l.text), ['12-26', '12-27', '12-28', '12-29', '12-30', '12-31', '01-01']);
  assert.deepEqual(dailyPayload.labels.map(l => l.sub), ['2026', '', '', '', '', '', '2027']);
  assert.deepEqual(dailyPayload.labels.map(l => l.title), ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);

  // 核对型号表：副标题保留原句，数字列用 — 绝不重复整句，已知数和私密标记保留
  const html = nodes['chat-counts'].html;
  const rows = [...html.matchAll(/<tr[^>]*><th scope="row">([\s\S]*?)<\/th><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><\/tr>/g)];
  assert.equal(rows.length, 5);
  // Claude Opus 5.5: th 含副标题，opened td 为 —，helpers td 为 至少 18
  assert.match(rows[0][1], /<small>只显示有记录的对话和帮手<\/small>/);
  assert.match(rows[0][2], />—<\/span>/);
  assert.doesNotMatch(rows[0][2], />只显示有记录的对话和帮手</);
  assert.match(rows[0][3], /<strong>18<\/strong>/);
  // GPT-6 Luna: 同上
  assert.match(rows[1][2], />—<\/span>/);
  assert.doesNotMatch(rows[1][2], />只显示有记录的对话和帮手</);
  assert.match(rows[1][3], /<strong>42<\/strong>/);
  // GPT-6.2 Sol: 正常数值
  assert.match(rows[2][2], /<strong>12<\/strong>/);
  assert.match(rows[2][3], /<strong>30<\/strong>/);
  // Gemini 4 Neon (opened=0 partial -> 至少 0): 表格单元格显示 —
  assert.match(rows[3][2], />—<\/span>/);
  assert.doesNotMatch(rows[3][2], /对话数还确认不了</);
  // Secret Model: 私密对象仍走 U.fieldHtml
  assert.match(rows[4][2], /live-mark/);

  // 4b. LiveViz.bars 在槽宽 48.2px 与极窄槽宽 32px 下的渲染与抽稀验证
  const vizSrc = read('site-v2/live/_lib/live-viz.js');
  function runBars(plotWidth, payload) {
    let xsHtml = '';
    const mkNode = (tag = 'div') => {
      const n = {
        tag, style: {}, dataset: {}, innerHTML: '', children: [],
        classList: { add: noop, remove: noop, toggle: noop },
        setAttribute: noop, append: noop, replaceChildren: noop,
        get clientWidth() { return plotWidth; },
        get clientHeight() { return 180; },
        get offsetWidth() { return 28; },
        get firstElementChild() { return n._svg ??= mkNode('svg'); },
        querySelector: sel => {
          if (sel === '.chart__vals') return n._vals ??= mkNode('span');
          if (sel === '.vz-bars__plot') return n._plot ??= mkNode('div');
          if (sel === '.vz-bars__x') return n._xs ??= mkNode('div');
          if (sel === '.chart__axis') return n._axis ??= mkNode('div');
          return null;
        },
        querySelectorAll: () => [],
      };
      return n;
    };
    const host = mkNode('div');
    const window = {
      Live: { clock: () => now2027 },
      LiveUI: {
        esc: s => String(s ?? ''),
        html: (el, h) => { el.innerHTML = h; if (el === host._xs) xsHtml = h; },
        pointing: noop,
        waitText: s => s,
        collectionText: () => '没记录',
      },
      LiveChart: { value: (v, u) => `${v} ${u}` },
    };
    vm.runInNewContext(vizSrc, {
      window,
      document: { createElement: mkNode, createElementNS: (_, tag) => mkNode(tag) },
      ResizeObserver: class { observe() {} },
      Date: FakeDate, Math, Number, Array, Object, Set, Map, String,
    });
    const chart = window.LiveViz.bars(host, {
      stack: true, unit: '个',
      series: [{ id: 'claude', label: 'Claude', hue: 'apricot' }, { id: 'gpt', label: 'Codex', hue: 'teal' }, { id: 'antigravity', label: 'Antigravity', hue: 'violet' }],
    });
    chart.set(payload);
    return [...xsHtml.matchAll(/<span class="vz-bars__lab">([\s\S]*?)<\/span>/g)].map(m => m[1]);
  }

  // 槽宽 48.2px（plotWidth = 46 + 7 * 48.2 = 383.4）：7 格全出紧凑短标，仅首格与 01-01 带年份
  const labs48 = runBars(383.4, dailyPayload);
  assert.deepEqual(labs48, ['12-26<small>2026</small>', '12-27', '12-28', '12-29', '12-30', '12-31', '01-01<small>2027</small>']);

  // 极窄槽宽 32px（plotWidth = 46 + 7 * 32 = 270）：自动隔格抽稀，仍保留首格 2026 与年界 2027
  const labs32 = runBars(270, dailyPayload);
  assert.deepEqual(labs32, ['12-26<small>2026</small>', '', '12-28', '', '12-30', '', '01-01<small>2027</small>']);

  // 防御兜底：即使其他调用方直接传 10 字 '2026-12-26'，LiveViz.bars 也自动规整为紧凑双行
  const rawPayload = {
    labels: days.map(d => ({ text: d.at.slice(0, 10) })),
    values: dailyPayload.values,
  };
  const labsRaw = runBars(383.4, rawPayload);
  assert.deepEqual(labsRaw, ['12-26<small>2026</small>', '12-27', '12-28', '12-29', '12-30', '12-31', '01-01<small>2027</small>']);
});

// ============================================================================
// 5. P1-1: /live/project/?id=wly0829.cn 近 7 天每天来访与打开 跨年防叠
// ============================================================================
test('P1-1 project/site-readings.js: dailyChart 2027-01-01 跨年用紧凑 MM-DD + 首格/年界双行年份', () => {
  const now2027 = '2027-01-01T04:04:00+08:00';
  const fixedNow = Date.parse(now2027);
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [fixedNow])); }
    static now() { return fixedNow; }
  }
  const src = read('site-v2/live/project/site-readings.js');
  const dailyChart = vm.runInNewContext(
    slice(src, 'const first5 = 5', 'const agoCut =') +
    slice(src, 'function dailyChart(', 'function pager(') +
    'dailyChart',
    {
      window: { Live: { clock: () => now2027 } },
      U: { html: (el, h) => { el.html = h; }, time: () => '00:00' },
      esc: s => String(s ?? ''),
      fmt: (v, u) => `${v} ${u}`,
      number: n => String(n),
      Date: FakeDate, Intl, Math, Number, Array, Object, Set, String,
    }
  );
  const host = { html: '' };
  const rows = ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']
    .map(date => ({ date, visitors: 5, pageviews: 12 }));
  dailyChart(host, rows, null);

  const smalls = [...host.html.matchAll(/<small[^>]*title="([^"]*)"[^>]*>([^<]+)(?:<span[^>]*>([^<]*)<\/span>)?<\/small>/g)]
    .map(m => ({ title: m[1], text: m[2], year: m[3] || '' }));
  assert.equal(smalls.length, 7);
  assert.deepEqual(smalls.map(s => s.text), ['12-26', '12-27', '12-28', '12-29', '12-30', '12-31', '01-01']);
  assert.deepEqual(smalls.map(s => s.year), ['2026', '', '', '', '', '', '2027']);
  assert.equal(smalls[0].title, '2026年12月26日');
  assert.equal(smalls[6].title, '1月1日');
  assert.match(host.html, /aria-label="2026年12月26日，来访 5 个，打开 12 次"/);
  assert.doesNotMatch(host.html, /<small[^>]*>2026年12月/);

  // 同年不加年份副行
  const sameRows = ['2027-03-01', '2027-03-02', '2027-03-03'].map(date => ({ date, visitors: 3, pageviews: 8 }));
  dailyChart(host, sameRows, null);
  const sameSmalls = [...host.html.matchAll(/<small[^>]*>([^<]+)(?:<span[^>]*>([^<]*)<\/span>)?<\/small>/g)]
    .map(m => ({ text: m[1], year: m[2] || '' }));
  assert.deepEqual(sameSmalls, [
    { text: '03-01', year: '' },
    { text: '03-02', year: '' },
    { text: '03-03', year: '' },
  ]);
});
