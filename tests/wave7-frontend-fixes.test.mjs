import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
const noop = () => {};
const flush = () => new Promise(setImmediate);

function slice(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `missing slice: ${from} .. ${to}`);
  return src.slice(a, b);
}

test('Wave 7-1: ledger 跨年日期不再重复拼接 2027-2027-01-04，且远期标签与现在竖线不重叠', () => {
  const tapeSrc = read('site-v2/live/_lib/live-tape.js');
  const boardSrc = read('site-v2/live/ledger/board.js');
  const boardCss = read('site-v2/live/ledger/board.css');

  const nowIso = '2026-12-30T09:15:00+08:00';
  const tapeCtx = vm.createContext({
    window: { LiveUI: { esc: s => String(s ?? '') }, Live: { clock: () => nowIso } },
    location: { search: '', origin: 'https://wly0829.cn' },
    document: { addEventListener: noop },
    URL, URLSearchParams, Intl, Date,
  });
  vm.runInContext(tapeSrc, tapeCtx);
  const T = tapeCtx.window.LiveTape;

  // dayText / when 对跨年日期只带一次四位年份，当年保持 MM-DD
  const helpers = vm.runInNewContext(
    slice(boardSrc, 'const yearPrefix =', 'const readings =') + '({ yearPrefix, dayText, when })',
    { T, day: T.day, Live: { clock: () => nowIso }, Date }
  );
  assert.equal(helpers.dayText('2027-01-04T12:15:00+08:00'), '2027-01-04');
  assert.equal(helpers.dayText('2026-12-31T10:00:00+08:00'), '12-31');
  assert.equal(helpers.when('2027-01-04T12:15:00+08:00'), '2027-01-04 12:15');
  // 源码不再直接拼接 yearPrefix(...) + day(...)
  assert.doesNotMatch(boardSrc, /yearPrefix\([^)]*\)\s*\+\s*day\(/);

  // 用真实 track() 渲染跨年远期项（如 2027-01-20），验证无重复年份且留足右侧净空/窄屏自动加 is-before-now
  const trackSnippet =
    slice(boardSrc, 'const yearPrefix =', 'const readings =') +
    'const DAY = 86400000; const viewer = "public"; const kind = ""; const showAll = { owed: false, parked: false }; const up = { id: null };' +
    'const you = () => "本人"; const F = v => String(v ?? ""); const titleOf = it => it.title; const titleMark = () => "";' +
    'const vtag = () => ""; const link = (h, t) => t; const publicBackup = () => false; const asOf = () => "09:15";' +
    'const previous = (k, v) => [v]; const readingNote = () => ""; const owed = d => d.items; const decided = () => [];' +
    'const KINDS = [["", "全部"]]; const kindOf = () => "repair"; const filteredGroups = all => ({ owed: [], parked: all });' +
    'const nextOf = it => it.next_at; const positive = n => Number.isInteger(n) && n > 0; const full = () => false;' +
    'const nextLabel = () => "下次看"; const active = () => false; const paused = () => false; const itemMeta = () => "自动修理 记的";' +
    slice(boardSrc, 'function spread(', '// “现在”竖线跟着时间往右走') +
    'track';

  const makeTrack = (laneWidth, innerWidth = 1280) => {
    const fixedNow = Date.parse(nowIso);
    class FakeDate extends Date {
      constructor(...args) { super(...(args.length ? args : [fixedNow])); }
      static now() { return fixedNow; }
    }
    const U = { esc: s => String(s ?? ''), fieldText: v => String(v ?? ''), shouldFold: () => false, isStale: () => false, offline: () => false };
    return vm.runInNewContext(trackSnippet, {
      T, U, Live: { clock: () => nowIso }, Date: FakeDate, Math, Number, Array, Object, Boolean,
      esc: U.esc, list: T.list, known: T.known, int: T.int, stamp: T.stamp, day: T.day,
      window: { innerWidth },
      page: { root: { querySelector: () => laneWidth ? { clientWidth: laneWidth } : null } },
      state: { meta: { at: nowIso } },
    });
  };

  const sample = {
    at: nowIso,
    items: [
      { id: 'near', title: '跨年 5 天后项', accepted: '2026-12-20T10:00:00+08:00', next_at: '2027-01-04T12:15:00+08:00', state: 'deferred' },
      { id: 'far', title: '跨年远期项', accepted: '2026-12-10T10:00:00+08:00', next_at: '2027-01-20T12:15:00+08:00', state: 'deferred' },
    ],
  };

  // 1280px 正常轨道（~540px）：无 2027-2027，且右侧空间 >= 标签估宽（不压现在竖线）
  const html1280 = makeTrack(540, 1280)(sample);
  assert.doesNotMatch(html1280, /\b\d{4}-\d{4}-/);
  assert.match(html1280, /<span class="lg-farlabel">2027-01-20 ›<\/span>/);
  const nowPct = Number(html1280.match(/style="--x:([\d.]+)"/)?.[1]);
  assert.ok(540 * (100 - nowPct) / 100 >= 94, `expected enough room right of now line, got ${540 * (100 - nowPct) / 100}px`);

  // 极窄轨道（260px）：右侧放不下时自动加 is-before-now 避让到竖线左侧
  const htmlNarrow = makeTrack(260, 900)(sample);
  assert.match(htmlNarrow, /<span class="lg-farlabel is-before-now">2027-01-20 ›<\/span>/);
  assert.match(boardCss, /\.lg-farlabel\s*\{[^}]*white-space:\s*nowrap/);
  assert.match(boardCss, /\.lg-farlabel\.is-before-now/);
});

test('Wave 7-2: /live/chat/ ResizeObserver 改走 rAF 防抖且顶卡计时项独立防裁字', () => {
  const chatJs = read('site-v2/live/chat/page.js');
  const routeCss = read('site-v2/live/_lib/live-route.css');
  const chatViewJs = read('site-v2/live/_lib/live-chat-view.js');

  // ResizeObserver 不再直接传 fitHelperRows 同步写样式，而是经 requestAnimationFrame 防抖
  let roCb, rafQueue = [], setCalls = 0, toggleCalls = 0;
  const snippet = slice(chatJs, 'const logBox =', '// —— 航线：');
  const columns = {
    style: { setProperty() { setCalls++; } },
  };
  const logBox = { parentElement: columns, getBoundingClientRect: () => ({ width: 320, bottom: 600 }) };
  const helpersBox = { getBoundingClientRect: () => ({ top: 400 }), toggleAttribute() { toggleCalls++; } };
  const thinkBox = {};
  const rec = { hidden: false, hasAttribute: () => true };
  vm.runInNewContext(snippet, {
    $: id => ({ 'log-box': logBox, 'helpers-box': helpersBox, 'think-box': thinkBox })[id],
    rec,
    matchMedia: () => ({ matches: true, addEventListener: noop }),
    getComputedStyle: () => ({ columnGap: '18px' }),
    ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} },
    requestAnimationFrame: fn => { rafQueue.push(fn); return rafQueue.length; },
    Math, parseFloat,
  });

  // 回调触发多次时，同一帧内不发生同步 DOM 写入，且合并为一次 rAF
  roCb();
  roCb();
  assert.equal(setCalls, 0);
  assert.equal(toggleCalls, 0);
  assert.equal(rafQueue.length, 1);

  rafQueue.shift()();
  assert.equal(setCalls, 2);
  assert.equal(toggleCalls, 1);

  // 尺寸未变再次触发时跳过重复写入
  roCb();
  rafQueue.shift()();
  assert.equal(setCalls, 2);
  assert.equal(toggleCalls, 1);

  // 同类 ResizeObserver（chats / agents / automation / computer）均已走 rAF 防抖
  assert.doesNotMatch(read('site-v2/live/chats/page.js'), /new ResizeObserver\(\(\)\s*=>\s*alignReturn/);
  assert.doesNotMatch(read('site-v2/live/agents/page.js'), /new ResizeObserver\(measureCardSeparators\)/);
  assert.doesNotMatch(read('site-v2/live/automation/board.js'), /new ResizeObserver\(measureResults\)/);
  assert.doesNotMatch(read('site-v2/live/computer/page.js'), /new ResizeObserver\(fitWeaveAxis\)/);
  assert.doesNotMatch(read('site-v2/live/computer/page.js'), /new ResizeObserver\(\(\)\s*=>\s*\{\s*if\s*\(computer\)\s*renderTags\(\)/);

  // live-chat-view.js pageMeta().meta 将历时 / 上次登记工时 / 本轮已运行拆分为独立项，不拼成超长单段
  const U = {
    esc: s => String(s ?? ''),
    date: () => '12-30',
    time: () => '09:11',
    cutoffStamp: () => '12-30 09:11',
    minutes: m => `${Math.floor(m / 60)} 小时 ${m % 60} 分钟`,
    fieldText: v => String(v ?? ''),
    fieldHtml: v => String(v ?? ''),
    visitorLabel: () => '',
    visitorWholeHidden: () => false,
    collectionText: () => '',
    chatShortName: () => '测试对话',
    chatStart: () => [],
    chatJoinedReply: v => v,
    chatProgressText: v => v,
    chatFields: {
      states: {},
      rowState: () => '正在做',
      stepState: () => '',
      stepWord: () => '',
      planInfo: () => ({ plan: [], current: 0, label: '', count: '' }),
      helperTotal: () => 687,
      contentLocked: () => false,
      detailReply: () => null,
      stageLabel: () => '',
      plain: v => String(v ?? ''),
      field: v => ({ text: v }),
      cell: v => String(v ?? ''),
      originLabel: () => '本人',
      appTag: () => '',
      duration: s => `${Math.floor(s / 3600)} 小时 ${Math.floor((s % 3600) / 60)} 分 ${s % 60} 秒`,
      turnTime: () => '本轮已运行 3 小时 35 分 12 秒',
    },
    draw10: { modelName: () => 'Gemini 4 Neon', bareModel: () => 'Gemini 4 Neon' },
  };
  const cvCtx = vm.createContext({ window: { LiveUI: U, Live: { clock: () => '2026-12-30T09:11:00+08:00' } }, Date, Number, Array, Object, Set, Map, Math });
  vm.runInContext(chatViewJs, cvCtx);
  const chat = {
    id: 'antigravity:test',
    title: '网页更新与额度说明',
    effort: 'xhigh',
    elapsed_seconds: 96997,
    worked_seconds: 49519,
    estimate: { planned_min: 640, over_min: 185 },
    session_started_at: '2026-12-29T06:17:00+08:00',
    turn_started_at: '2026-12-30T05:38:00+08:00',
    at: '2026-12-30T09:13:00+08:00',
    source_at: '2026-12-30T09:11:00+08:00',
  };
  const V = cvCtx.window.LiveChatView.create({ viewer: () => 'public', chat: () => chat, at: () => chat.source_at });
  const { meta } = V.pageMeta();
  assert.ok(meta.includes('历时 26 小时 56 分 37 秒'));
  assert.ok(meta.includes('上次登记工时 13 小时 45 分 19 秒'));
  assert.ok(meta.includes('本轮已运行 3 小时 35 分 12 秒'));
  assert.ok(!meta.some(s => String(s).includes('历时') && String(s).includes('本轮已运行')), '计时三项不应拼成同一超长 span');

  // CSS 兜底：.route-head__meta > span 允许单段超宽自然折行、不再强制 nowrap 裁字
  const spanRule = routeCss.match(/\.route-head__meta\s*>\s*span\s*\{[^}]*\}/)?.[0] || '';
  assert.match(spanRule, /max-width:\s*100%/);
  assert.doesNotMatch(spanRule, /white-space:\s*nowrap/);
});

test('Wave 7-3: /live/computer/ 响应卡首开带 1200px 预读边距提前出数，首读后视口外暂停轮询、滚近恢复', async () => {
  const src = read('site-v2/live/computer/responsiveness.js');
  let nearArgs, ioCallback, getCalls = 0, timers = [];
  const host = {
    hidden: true,
    innerHTML: '',
    getBoundingClientRect: () => ({ top: 1400, height: 65 }),
    querySelector: () => null,
  };
  const payload = {
    now: '2026-12-30T09:37:00+08:00',
    meta: { status: 200, source: 'net', viewer: { kind: 'public' } },
    data: {
      window_end: '2026-12-30T09:37:00+08:00',
      activity_last_sample_at: '2026-12-30T09:36:58+08:00',
      frametime_gap: '帧率采集处于空闲，这 5 分钟没有前台帧样本',
      frametime_spike_samples: null,
      current_hung_count: 0,
      recent_hung_count: 0,
      current_hung: [],
      recent_hung: [],
    },
  };
  const window = {
    Live: {
      get: async () => { getCalls++; return payload; },
      watch: noop,
    },
    LiveUI: {
      waitWord: '正在读',
      againWord: '正在重试',
      esc: s => String(s ?? ''),
      time: () => '09:37',
      waitCell: (_, name) => `<span>${name}</span>`,
      waitMissingHtml: (_, msg) => msg,
      near: (node, start, afterScroll, margin) => {
        nearArgs = { afterScroll, margin };
        start();
      },
      html: (el, html) => { el.innerHTML = html; },
    },
  };
  class FakeIO {
    constructor(cb) { ioCallback = cb; }
    observe() {}
  }
  vm.runInNewContext(src, {
    window,
    document: { hidden: false, addEventListener: noop, documentElement: { classList: { contains: () => false } } },
    IntersectionObserver: FakeIO,
    performance,
    Date,
    Math,
    Number,
    clearTimeout: noop,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
  });

  window.ComputerResponsiveness.mount(host);
  await flush();

  // 预加载边距设置合理且首开立即出齐三列正文
  assert.equal(nearArgs.afterScroll, false);
  assert.ok(nearArgs.margin >= 1000, `expected preload margin >= 1000, got ${nearArgs.margin}`);
  assert.equal(getCalls, 1);
  assert.match(host.innerHTML, /近 5 分钟帧时间突增/);
  assert.match(host.innerHTML, /现在没有/);
  assert.match(host.innerHTML, /0 个程序/);
  assert.match(host.innerHTML, /统计到 09:37/);

  // 卡片未进视口时，拿到首份数据后不安排 5s 续轮询（只允许 15s 过期重画计时器）
  assert.ok(!timers.some(t => t.ms === 5000), 'out-of-view card should not schedule 5s background polling after initial read');

  // 滚近视口后立即刷新并恢复 5s 实时轮询
  timers = [];
  ioCallback([{ isIntersecting: true }]);
  await flush();
  assert.equal(getCalls, 2);
  assert.ok(timers.some(t => t.ms === 5000), 'in-view card should resume 5s polling');
});
