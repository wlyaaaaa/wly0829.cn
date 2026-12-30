import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = rel => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
const noop = () => {};

function slice(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, `missing slice: ${from} .. ${to}`);
  return src.slice(a, b);
}

test('Wave 8-1: 剩余 5 处 ResizeObserver 均改走 rAF 合并防抖，防叠帧、防卸载写入且首屏同步渲染', () => {
  // 1. phone/page.js — paintUsageShare
  {
    const src = read('site-v2/live/phone/page.js');
    assert.doesNotMatch(src, /shareWidth\s*=\s*width;\s*paintUsageShare\(\)/);
    let roCb, rafQueue = [], paints = 0;
    const shareHost = { isConnected: true };
    const snippet = slice(src, 'new ResizeObserver(([entry]) => {', 'const heatHost =');
    vm.runInNewContext(
      `let shareWidth, shareFrame = 0; ${snippet}`,
      {
        shareHost,
        paintUsageShare: () => { paints++; },
        ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} },
        requestAnimationFrame: fn => { rafQueue.push(fn); return rafQueue.length; },
      }
    );
    roCb([{ contentRect: { width: 420 } }]);
    roCb([{ contentRect: { width: 480 } }]);
    assert.equal(paints, 0, 'phone RO 不应同步调用 paintUsageShare');
    assert.equal(rafQueue.length, 1, 'phone RO 同帧多次触发应合并为 1 次 rAF');
    rafQueue.shift()();
    assert.equal(paints, 1);
    // 卸载后不执行回调
    roCb([{ contentRect: { width: 520 } }]);
    shareHost.isConnected = false;
    rafQueue.shift()();
    assert.equal(paints, 1);
  }

  // 2. project/page.js — fitStrip
  {
    const src = read('site-v2/live/project/page.js');
    assert.doesNotMatch(src, /stripWidth\s*=\s*w;\s*fitStrip\(\)/);
    let roCb, rafQueue = [], fits = 0;
    const stripBox = { isConnected: true };
    const snippet = slice(src, 'let stripWidth =', 'if (!id) {');
    vm.runInNewContext(snippet, {
      part: () => stripBox,
      window: { ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} } },
      ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} },
      requestAnimationFrame: fn => { rafQueue.push(fn); return rafQueue.length; },
      fitStrip: () => { fits++; },
      Math,
    });
    roCb([{ contentRect: { width: 800.4 } }]);
    roCb([{ contentRect: { width: 920.2 } }]);
    assert.equal(fits, 0, 'project RO 不应同步调用 fitStrip');
    assert.equal(rafQueue.length, 1);
    rafQueue.shift()();
    assert.equal(fits, 1);
    // 相同整数宽度不重排
    roCb([{ contentRect: { width: 920.4 } }]);
    assert.equal(rafQueue.length, 0);
    // 卸载后跳过
    roCb([{ contentRect: { width: 640 } }]);
    stripBox.isConnected = false;
    rafQueue.shift()();
    assert.equal(fits, 1);
  }

  // 3. smooth/page.js — paint
  {
    const src = read('site-v2/live/smooth/page.js');
    assert.doesNotMatch(src, /new ResizeObserver\(\(\)\s*=>\s*\{\s*if\s*\(root\.clientWidth\s*!==\s*paintedWidth\)\s*paint\(\);/);
    let roCb, rafQueue = [], paints = 0;
    const root = { clientWidth: 600, isConnected: true };
    const snippet = slice(src, 'let paintFrame = 0;', 'return (g, worst) => {');
    vm.runInNewContext(
      `let paintedWidth = 400; const paint = () => { paintedWidth = root.clientWidth; onPaint(); }; ${snippet}`,
      {
        root,
        onPaint: () => { paints++; },
        ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} },
        requestAnimationFrame: fn => { rafQueue.push(fn); return rafQueue.length; },
      }
    );
    roCb();
    roCb();
    assert.equal(paints, 0, 'smooth RO 不应同步调用 paint');
    assert.equal(rafQueue.length, 1);
    rafQueue.shift()();
    assert.equal(paints, 1);
    // 宽度已同步，不再排队
    roCb();
    assert.equal(rafQueue.length, 0);
    // 卸载后跳过
    root.clientWidth = 720;
    roCb();
    root.isConnected = false;
    rafQueue.shift()();
    assert.equal(paints, 1);
  }

  // 4. projects/page.js — renderChanges
  {
    const src = read('site-v2/live/projects/page.js');
    assert.doesNotMatch(src, /if\s*\(width\s*&&\s*resized\s*&&\s*changesPack\)\s*renderChanges\(\)/);
    let roCb, rafQueue = [], renders = 0;
    const changesList = { isConnected: true };
    const snippet = slice(src, 'let changesPack = null;', 'function balancedChanges(');
    vm.runInNewContext(
      `${snippet} changesPack = { fit() {} };`,
      {
        $: () => changesList,
        renderChanges: () => { renders++; },
        ResizeObserver: class { constructor(cb) { roCb = cb; } observe() {} },
        requestAnimationFrame: fn => { rafQueue.push(fn); return rafQueue.length; },
      }
    );
    // 首次回调仅记录初始宽度，不额外触发
    roCb([{ contentRect: { width: 1000 } }]);
    assert.equal(rafQueue.length, 0);
    // 连续宽度变化合并为一帧
    roCb([{ contentRect: { width: 1120 } }]);
    roCb([{ contentRect: { width: 1200 } }]);
    assert.equal(renders, 0);
    assert.equal(rafQueue.length, 1);
    rafQueue.shift()();
    assert.equal(renders, 1);
    // 卸载后跳过
    roCb([{ contentRect: { width: 900 } }]);
    changesList.isConnected = false;
    rafQueue.shift()();
    assert.equal(renders, 1);
  }

  // 5. project/health.js — renderBriefs maxHeight
  {
    const src = read('site-v2/live/project/health.js');
    assert.doesNotMatch(src, /host\.briefResize\s*=\s*new ResizeObserver\(size\)/);
    const snippet = slice(src, 'function renderBriefs(host, html) {', '// 原地展开种类排行');
    let roCb, disconnects = 0, cancels = 0;
    const rafMap = new Map();
    let nextId = 1;
    const makeScroll = height => {
      let maxHeight = '', writes = 0;
      const firstList = { offsetHeight: height, isConnected: true };
      const scroll = {
        firstElementChild: firstList,
        scrollTop: 0,
        isConnected: true,
        style: {
          get maxHeight() { return maxHeight; },
          set maxHeight(v) { maxHeight = v; writes++; },
        },
        get writes() { return writes; },
        querySelector: () => null,
      };
      return { scroll, firstList };
    };
    let current = makeScroll(320);
    const host = {
      _html: '',
      querySelectorAll: () => [],
      querySelector: sel => sel === '.hl-brief-scroll' ? current.scroll : null,
    };
    const renderBriefs = vm.runInNewContext(`${snippet} renderBriefs`, {
      U: { html: (el, h) => { el._html = h; }, fold: noop },
      ResizeObserver: class {
        constructor(cb) { roCb = cb; }
        observe() {}
        disconnect() { disconnects++; }
      },
      requestAnimationFrame: fn => { const id = nextId++; rafMap.set(id, fn); return id; },
      cancelAnimationFrame: id => { if (rafMap.delete(id)) cancels++; },
      Set, Promise,
    });

    // 首屏同步设置 maxHeight，不闪屏
    renderBriefs(host, '<div class="hl-brief-scroll">v1</div>');
    assert.equal(current.scroll.style.maxHeight, '320px');
    assert.equal(current.scroll.writes, 1);

    // RO 多次触发只排 1 帧，不发生同步写样式
    current.firstList.offsetHeight = 360;
    roCb();
    roCb();
    assert.equal(current.scroll.style.maxHeight, '320px');
    assert.equal(rafMap.size, 1);

    // 若在 rAF 执行前重绘（元素替换），应取消旧帧、断开旧 RO，不写入旧节点
    const staleScroll = current.scroll;
    staleScroll.isConnected = false;
    current = makeScroll(410);
    renderBriefs(host, '<div class="hl-brief-scroll">v2</div>');
    assert.equal(cancels, 1, '重绘时应取消上一轮尚未执行的 rAF');
    assert.equal(disconnects, 1, '重绘时应断开旧 ResizeObserver');
    assert.equal(staleScroll.style.maxHeight, '320px', '旧节点不再被写入');
    assert.equal(current.scroll.style.maxHeight, '410px', '新节点首屏同步到位');

    // 新节点 RO 生效且相同高度不重复写 style
    current.firstList.offsetHeight = 450;
    roCb();
    for (const [id, fn] of [...rafMap]) { rafMap.delete(id); fn(); }
    assert.equal(current.scroll.style.maxHeight, '450px');
    const writesAfterGrow = current.scroll.writes;
    roCb();
    for (const [id, fn] of [...rafMap]) { rafMap.delete(id); fn(); }
    assert.equal(current.scroll.writes, writesAfterGrow, '高度未变时跳过冗余写入');
  }
});

test('Wave 8-2: LASTREAD1229 responsiveness.js 与 agents/opening/page.js 跨日带日期、跨年带四位年份', () => {
  // 1. computer/responsiveness.js 使用真实 LiveUI.cutoffStamp
  const uiSrc = read('site-v2/live/_lib/live-ui.js');
  const respSrc = read('site-v2/live/computer/responsiveness.js');
  const cutoffSrc = slice(uiSrc, 'function cutoffStamp(', 'function staleText(');

  let fakeNowIso = '2026-12-30T09:37:00+08:00';
  const cutoffStamp = vm.runInNewContext(`${cutoffSrc} cutoffStamp`, {
    window: { Live: { clock: () => fakeNowIso } },
    offline: () => false,
    Date, Number,
  });

  const respCtx = { window: {}, document: { addEventListener: noop }, performance, Date, Math, Number, clearTimeout: noop };
  vm.runInNewContext(respSrc, respCtx);
  const { render } = respCtx.window.ComputerResponsiveness;
  const ui = { esc: s => String(s ?? ''), time: () => 'SHOULD_NOT_USE_TIME', cutoffStamp };

  // 当天仅显示 HH:MM
  const todayHtml = render({
    window_end: '2026-12-30T09:37:00+08:00',
    activity_last_sample_at: '2026-12-30T09:35:00+08:00',
    frametime_spike_samples: 2,
    last_spike_at: '2026-12-30T09:34:00+08:00',
    current_hung_count: 0,
    recent_hung_count: 1,
    last_hung_at: '2026-12-30T09:33:00+08:00',
    recent_hung: [{ process_name: 'demo.exe', sample_count: 2, first_observed_at: '2026-12-30T09:32:00+08:00', last_observed_at: '2026-12-30T09:33:00+08:00' }],
  }, Date.parse(fakeNowIso), ui);
  assert.match(todayHtml, /统计到 09:37/);
  assert.match(todayHtml, /09:35 的数/);
  assert.match(todayHtml, /最近一次 09:34/);
  assert.match(todayHtml, /09:32 至 09:33/);
  assert.doesNotMatch(todayHtml, /12-30/);

  // 昨天旧数自动带 MM-DD 日期
  const yesterdayHtml = render({
    window_end: '2026-12-29T23:50:00+08:00',
    activity_last_sample_at: '2026-12-29T23:49:00+08:00',
    frametime_spike_samples: 1,
    last_spike_at: '2026-12-29T23:48:00+08:00',
    current_hung_count: 0,
    recent_hung_count: 1,
    last_hung_at: '2026-12-29T23:47:00+08:00',
    recent_hung: [{ process_name: 'demo.exe', sample_count: 1, first_observed_at: '2026-12-29T23:46:00+08:00', last_observed_at: '2026-12-29T23:47:00+08:00' }],
  }, Date.parse(fakeNowIso), ui);
  assert.match(yesterdayHtml, /统计到 12-29 23:50/);
  assert.match(yesterdayHtml, /12-29 23:49 的数/);
  assert.match(yesterdayHtml, /最近一次 12-29 23:48/);
  assert.match(yesterdayHtml, /12-29 23:46 至 12-29 23:47/);

  // 跨年自动带四位年份
  fakeNowIso = '2027-01-01T00:05:00+08:00';
  const crossYearHtml = render({
    window_end: '2026-12-31T23:58:00+08:00',
    activity_last_sample_at: '2026-12-31T23:57:00+08:00',
    frametime_spike_samples: 0,
    current_hung_count: 0,
    recent_hung_count: 0,
    recent_hung: [],
  }, Date.parse(fakeNowIso), ui);
  assert.match(crossYearHtml, /统计到 2026-12-31 23:58/);
  assert.match(crossYearHtml, /2026-12-31 23:57 的数/);

  // 2. agents/opening/page.js — staleNote 与旧字节回退走 T.when(...)
  const tapeSrc = read('site-v2/live/_lib/live-tape.js');
  const openSrc = read('site-v2/live/agents/opening/page.js');
  assert.doesNotMatch(openSrc, /staleNote\s*=\s*x\s*=>[^;\n]*T\.clock\(/);
  assert.doesNotMatch(openSrc, /old\.full[^;\n]*T\.clock\(/);

  let tapeNow = '2026-12-30T09:37:00+08:00';
  const tapeCtx = vm.createContext({
    window: { LiveUI: { esc: s => String(s ?? '') }, Live: { clock: () => tapeNow } },
    location: { search: '', origin: 'https://wly0829.cn' },
    document: { addEventListener: noop },
    URL, URLSearchParams, Intl, Date,
  });
  vm.runInContext(tapeSrc, tapeCtx);
  const T = tapeCtx.window.LiveTape;

  const openingHelpers = vm.runInNewContext(
    slice(openSrc, 'const modeOf =', 'const EV =') +
    slice(openSrc, 'function filesCard(', 'function tabs(') +
    '({ staleNote, filesCard, byteTotals })',
    {
      T, esc: s => String(s ?? ''), known: T.known, int: T.int, words: n => `${n} 字`,
      mode: 'no_project', fresh: false, byteTotals: new Map(),
      state: { shownAt: '2026-12-29T23:50:00+08:00', meta: { at: '2026-12-29T23:50:00+08:00' } },
      fileRow: () => '', howCounted: () => '', ev: () => '', Object, Math, Map,
    }
  );

  // staleNote：当天 / 跨日 / 跨年
  assert.equal(openingHelpers.staleNote({ staleAt: '2026-12-30T09:35:00+08:00' }), '<small class="op-stale">（09:35 的数）</small>');
  assert.equal(openingHelpers.staleNote({ staleAt: '2026-12-29T23:50:00+08:00' }), '<small class="op-stale">（12-29 23:50 的数）</small>');
  tapeNow = '2027-01-01T00:05:00+08:00';
  assert.equal(openingHelpers.staleNote({ staleAt: '2026-12-31T23:58:00+08:00' }), '<small class="op-stale">（2026-12-31 23:58 的数）</small>');

  // filesCard 旧字节数回退：跨日 / 跨年
  const host = { id: 'claude', name: 'Claude' };
  const makeModel = (bytes, staleAt) => ({
    modes: [{
      id: 'no_project', name: '无项目',
      hosts: { claude: { count: 2, bytes, characters: 1000, tokens: 500, files: [], method: 'o200k_base_estimate', limit: null, staleAt } },
    }],
  });
  tapeNow = '2026-12-30T09:37:00+08:00';
  openingHelpers.byteTotals.set('no_project:claude', { full: 12345, asOf: '2026-12-29T23:50:00+08:00' });
  const fallbackYesterday = openingHelpers.filesCard(makeModel(null, '2026-12-29T23:50:00+08:00'), host);
  assert.match(fallbackYesterday, /12,345 字节（12-29 23:50 的数）/);
  assert.match(fallbackYesterday, /（12-29 23:50 的数）<\/small>/);

  tapeNow = '2027-01-01T00:05:00+08:00';
  openingHelpers.byteTotals.set('no_project:claude', { full: 12345, asOf: '2026-12-31T23:58:00+08:00' });
  const fallbackCrossYear = openingHelpers.filesCard(makeModel(null, '2026-12-31T23:58:00+08:00'), host);
  assert.match(fallbackCrossYear, /12,345 字节（2026-12-31 23:58 的数）/);
});

test('Wave 8-3: 次屏 LiveUI.near 加上合理预读边距（900-1200px）且不增加后台空轮询', () => {
  // 1. LiveUI.near 本身按传入 margin 设置 rootMargin，且仅触发一次 start
  const uiSrc = read('site-v2/live/_lib/live-ui.js');
  const nearSrc = slice(uiSrc, 'function near(', 'let lampOffset = 0;');
  let ioOpts, ioCb, starts = 0;
  const near = vm.runInNewContext(`${nearSrc} near`, {
    window: { addEventListener: noop, removeEventListener: noop },
    IntersectionObserver: class {
      constructor(cb, opts) { ioCb = cb; ioOpts = opts; }
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame: fn => fn(),
    scrollY: 0,
    innerHeight: 900,
  });
  near({ isConnected: true, getBoundingClientRect: () => ({ top: 1500, height: 200 }) }, () => { starts++; }, false, 1000);
  assert.equal(ioOpts.rootMargin, '0px 0px 1000px 0px');
  ioCb([{ isIntersecting: true, intersectionRect: { height: 20 } }]);
  ioCb([{ isIntersecting: true, intersectionRect: { height: 20 } }]);
  assert.equal(starts, 1, 'near 只应触发一次加载');

  // 2. 核对 5 个受影响文件里的次屏 U.near 调用都带 900-1200 预读边距
  const computerJs = read('site-v2/live/computer/page.js');
  assert.match(computerJs, /U\.near\(card,\s*\(\)\s*=>\s*drawNear\(card\),\s*false,\s*(?:9\d\d|1[01]\d\d|1200)\)/);
  assert.match(computerJs, /U\.near\(board\.cards\(\)\.find\(card => card\.dataset\.key === 'apps'\),\s*\(\)\s*=>\s*\{[\s\S]*?\},\s*false,\s*(?:9\d\d|1[01]\d\d|1200)\)/);
  assert.match(computerJs, /U\.near\(weaveCard,\s*\(\)\s*=>\s*\{\s*weaveNear = true; paintWeave\(charts\); updateChartTargets\(\);\s*\},\s*false,\s*(?:9\d\d|1[01]\d\d|1200)\)/);
  // exitsNear 会启动 15s/30s 定时轮询，且首开已探测一次，不得提前加预读边距触发空轮询
  assert.match(computerJs, /U\.near\(board\.cards\(\)\.find\(card => card\.dataset\.key === 'network'\),\s*\(\)\s*=>\s*\{\s*exitsNear = true;\s*scheduleExits\(\);\s*\}\);/);

  const envJs = read('site-v2/live/environment/page.js');
  assert.match(envJs, /U\.near\(\$\('daily-software'\),\s*watchDaily,\s*false,\s*(?:9\d\d|1[01]\d\d|1200)\)/);
  assert.match(envJs, /U\.near\(hosts\[k\],\s*\(\)\s*=>\s*watchSection\(k,\s*resources\[k\]\),\s*false,\s*(?:9\d\d|1[01]\d\d|1200)\)/);

  const envDraw10 = read('site-v2/live/environment/draw10.js');
  assert.match(envDraw10, /U\.near\(host,\s*\(\)\s*=>\s*window\.Live\.watch\(RESOURCE,\s*QUERY,\s*\{[\s\S]*?\}\),\s*false,\s*(?:9\d\d|1[01]\d\d|1200)\)/);

  const startupJs = read('site-v2/live/startup/page.js');
  assert.match(startupJs, /U\.near\(el,\s*\(\)\s*=>\s*\{[\s\S]*?watch\(key\);[\s\S]*?\},\s*false,\s*(?:9\d\d|1[01]\d\d|1200)\)/);

  const phoneJs = read('site-v2/live/phone/page.js');
  assert.match(phoneJs, /if\s*\(first\)\s*for\s*\(const key of Object\.keys\(names\)\)\s*U\.near\(\$\(`grp-\$\{key\}`\),\s*\(\)\s*=>\s*watchBlock\(key\),\s*false,\s*(?:9\d\d|1[01]\d\d|1200)\)/);
  assert.match(phoneJs, /for\s*\(const key of Object\.keys\(names\)\)\s*U\.near\(\$\(`grp-\$\{key\}`\),\s*\(\)\s*=>\s*watchBlock\(key\),\s*key !== 'usage',\s*(?:9\d\d|1[01]\d\d|1200)\)/);
});

test('Wave 8-4: 实况首页 1280px 宽屏放开 #backups .hc-fact 自动换行并恢复 wbr', () => {
  const html = read('site-v2/live/index.html');
  const mediaBlocks = [...html.matchAll(/@media\s*\(min-width:\s*1025px\)\s*\{([\s\S]*?)\n\}/g)].map(m => m[1]);
  const wideRules = mediaBlocks.join('\n');
  assert.match(wideRules, /#backups\s+\.hc-fact\s*\{[^}]*white-space:\s*normal[^}]*overflow-wrap:\s*anywhere/);
  assert.match(wideRules, /#backups\s+\.hc-fact\s+wbr\s*\{[^}]*display:\s*revert/);
  // 同块里的 #automation .hc-fact 与窄屏 .hc-wide 规则保持完好
  assert.match(wideRules, /#automation\s+\.hc-fact[\s\S]*white-space:\s*normal/);
  assert.match(html, /@media\s*\(max-width:\s*1024px\)[\s\S]*\.hc-wide\s*\{\s*display:\s*none;\s*\}/);
});
