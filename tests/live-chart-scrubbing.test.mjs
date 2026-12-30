import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

test('linked charts use the last position in a frame and catch up when scrolled into view', () => {
  const frames = [], observers = [], seen = [];
  const window = { LiveUI: { chartReadings(draw) { seen.push('batch'); draw(); } } };
  vm.runInNewContext(readFileSync(new URL('../site-v2/live/_lib/live-chart.js', import.meta.url), 'utf8'), {
    window, requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
    IntersectionObserver: class {
      constructor(update) { observers.push(update); }
      observe() {}
      unobserve() {}
    },
  });
  const group = window.LiveChart.sync();
  function chart(label) {
    let time = null;
    return { surface: { isConnected: true }, time: () => time,
      point(t) { time = t; seen.push([label, t]); }, mark(t) { seen.push([label + ' mark', t]); } };
  }
  const big = chart('big'), mini = chart('mini');
  group.add(big); group.add(mini);
  const view = (c, isIntersecting) => observers[0]([{ target: c.surface, isIntersecting }]);
  view(big, true);
  group.fromPointer(() => { assert.fail('replaced position should not be measured'); });
  group.fromPointer(() => { seen.push('measure'); return 12; });
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.deepEqual(seen.splice(0), ['measure', 'batch', ['big', 12]]);

  view(mini, true);
  assert.deepEqual(seen.splice(0), ['batch', ['mini', 12]]);
  group.at(23); group.at(null);
  frames.shift()();
  assert.deepEqual(seen.splice(0), ['batch', ['big', null], ['mini', null]]);

  group.remove(mini);
  group.mark(10);
  assert.deepEqual(seen.splice(0), [['big mark', 10]]);
  group.at(34);
  frames.shift()();
  assert.deepEqual(seen, ['batch', ['big', 34]]);
});

test('SMOOTHLOOK30 A: framePlot hero and tiny charts avoid full-height dark barcode, keep isolated dot r <= 2.2, keep idle blank with hover hints', () => {
  function makeNode(tag = 'div', attrs = {}) {
    const node = {
      tagName: tag.toUpperCase(), attrs: { ...attrs }, children: [], style: {}, dataset: {},
      textContent: '', hidden: false, title: '', clientWidth: 0, clientHeight: 0,
      classList: {
        _set: new Set(),
        add(...cs) { cs.forEach(c => this._set.add(c)); },
        remove(...cs) { cs.forEach(c => this._set.delete(c)); },
        toggle(c, on) { if (on === undefined ? !this._set.has(c) : on) this._set.add(c); else this._set.delete(c); },
        contains(c) { return this._set.has(c); },
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      removeAttribute(k) { delete this.attrs[k]; if (k === 'title') this.title = ''; },
      append(...els) { for (const e of els) { e.parentElement = this; this.children.push(e); } },
      appendChild(e) { e.parentElement = this; this.children.push(e); return e; },
      prepend(...els) { for (const e of els.reverse()) { e.parentElement = this; this.children.unshift(e); } },
      replaceChildren() { this.children = []; },
      remove() {
        if (!this.parentElement) return;
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
      },
      get firstElementChild() { return this.children[0] || null; },
      addEventListener() {},
      closest() { return null; },
      getComputedTextLength() { return this.textContent.length * 10; },
      insertAdjacentHTML() {},
      querySelector(sel) {
        if (sel.startsWith('.')) {
          const cls = sel.slice(1);
          const found = this.children.find(c => c.classList.contains(cls) || (c.attrs.class || '').split(' ').includes(cls));
          if (found) return found;
        }
        return this._slots?.[sel] || makeNode();
      },
      querySelectorAll() { return []; },
    };
    return node;
  }
  function walk(node, out = []) {
    out.push(node);
    for (const c of node.children) walk(c, out);
    return out;
  }
  function createHost(width, height) {
    const plot = makeNode('div');
    plot.clientWidth = width; plot.clientHeight = height;
    const slots = {
      '.chart__name': makeNode('span'), '.chart__vals': makeNode('span'), '.chart__plot': plot,
      '.chart__axis': makeNode('div'), '.chart__wait': makeNode('p'),
      '.chart__tip': makeNode('span'), '.chart__flag': makeNode('span'),
    };
    const host = makeNode('div');
    host._slots = slots;
    plot._slots = slots;
    return { host, plot };
  }
  const window = {
    addEventListener() {},
    LiveUI: {
      waitWord: '正在读',
      fieldText: s => (typeof s === 'string' ? s : ''),
      offline: () => false,
      pointing() {},
      isWait: () => false,
      isAgain: () => false,
      waitText: s => String(s || ''),
      collectionText: () => '',
      chartReadings: fn => fn(),
    },
    LiveWait: { tailWait: /^$/ },
  };
  const document = {
    hidden: false,
    documentElement: { classList: { contains: () => false } },
    addEventListener() {},
    createElement: tag => makeNode(tag),
    createElementNS: (_, tag) => makeNode(tag),
  };
  vm.runInNewContext(readFileSync(new URL('../site-v2/live/_lib/live-chart.js', import.meta.url), 'utf8'), {
    window, document, performance: { getEntriesByType: () => [] },
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} unobserve() {} },
    MutationObserver: class { observe() {} },
    requestAnimationFrame: fn => { fn(); return 1; },
  });

  const t0 = 1798533600, t1 = t0 + 86400; // 24h
  const from = new Date(t0 * 1000).toISOString(), to = new Date(t1 * 1000).toISOString();
  // Isolated points + short gaps (2m unmeasured, 3m raw null) + long unmeasured gap (40m) + long idle span (120m)
  const points = [];
  for (let t = t0; t <= t1; t += 60) {
    const m = (t - t0) / 60;
    const isShortUnm = m >= 10 && m < 12;
    const isShortNull = m >= 30 && m < 33;
    const isSingleIsolated = m === 12; // surrounded by gaps at 10-12 and 13-16
    const isShortUnm2 = m >= 13 && m < 16;
    const isLongUnm = m >= 120 && m < 160; // 40 min
    const isIdle = m >= 300 && m < 420; // 120 min
    const val = (isShortUnm || isShortNull || isShortUnm2 || isLongUnm || isIdle) ? null : (isSingleIsolated ? 120 : 140 + (m % 20));
    points.push([t, val]);
  }
  const payload = {
    from, to, bucket_seconds: 60, framePlot: true, exact_buckets: true,
    frame_idle_spans: [[t0 + 300 * 60, t0 + 420 * 60]],
    frame_unmeasured_spans: [[t0 + 10 * 60, t0 + 12 * 60], [t0 + 13 * 60, t0 + 16 * 60], [t0 + 120 * 60, t0 + 160 * 60]],
    series: [{ id: 'average', label: '平均帧率', unit: 'FPS', points }],
  };

  // 1. Hero framePlot
  const hero = createHost(900, 210);
  const heroChart = window.LiveChart.create(hero.host, {
    size: 'hero', lines: [{ id: 'average', label: '平均帧率', hue: '#00A650', primary: true }], unit: 'FPS',
  });
  heroChart.set(payload);
  const heroAll = walk(hero.plot);
  const heroGapRects = heroAll.filter(n => n.tagName === 'RECT' && n.parentElement?.attrs.class === 'chart__gap');
  assert.ok(heroGapRects.length > 0, 'hero should render non-idle gap markers');
  assert.equal(heroAll.filter(n => n.tagName === 'PATTERN').length, 0, 'hero non-session should not define hatch pattern');
  for (const r of heroGapRects) {
    assert.ok(!r.attrs.fill.includes('.44'), 'no dark opaque barcode bar: ' + r.attrs.fill);
    assert.ok(!r.attrs.fill.startsWith('url('), 'no hatch pattern fill: ' + r.attrs.fill);
  }
  const heroRails = heroGapRects.filter(r => r.parentElement.attrs['data-gap-style'] === 'rail');
  const heroBlocks = heroGapRects.filter(r => r.parentElement.attrs['data-gap-style'] === 'block');
  assert.ok(heroRails.length >= 3, 'short gaps must use bottom rail');
  for (const r of heroRails) {
    assert.equal(Number(r.attrs.height), 3);
    assert.equal(Number(r.attrs.y), 210 - 28 - 3);
    assert.equal(r.attrs.fill, 'rgba(100,99,91,.28)');
  }
  assert.equal(heroBlocks.length, 1, 'only the 40m non-idle gap draws a pale gray block (120m frame_idle stays blank)');
  assert.equal(heroBlocks[0].attrs.fill, 'rgba(100,99,91,.06)');
  const heroDots = heroAll.filter(n => n.tagName === 'CIRCLE' && n.attrs.class === 'chart__dot');
  assert.ok(heroDots.length >= 1, 'isolated point should render a dot');
  for (const d of heroDots) assert.ok(Number(d.attrs.r) <= 2.2, `isolated dot radius ${d.attrs.r} must be <= 2.2`);

  // Hover tooltips still report frame_idle and short/long gaps
  heroChart.point(t0 + 360 * 60);
  assert.match(hero.plot.title, /没检测到程序在出画面/);
  heroChart.point(t0 + 140 * 60);
  assert.match(hero.plot.title, /设备在采集，未测到帧率/);

  // 2. Tiny spark chart (right-side mini charts)
  const spark = createHost(240, 32);
  const sparkChart = window.LiveChart.create(spark.host, {
    size: 'spark', lines: [{ id: 'average', label: '帧时抖动', hue: '#8a37ef' }], unit: 'ms',
  });
  sparkChart.set(payload);
  const sparkAll = walk(spark.plot);
  const sparkGapRects = sparkAll.filter(n => n.tagName === 'RECT' && n.parentElement?.attrs.class === 'chart__gap');
  for (const r of sparkGapRects) {
    assert.ok(Number(r.attrs.height) <= 2, 'tiny spark chart must never draw tall gray bars, got height=' + r.attrs.height);
    assert.ok(!r.attrs.fill.includes('.44') && !r.attrs.fill.startsWith('url('));
  }
  const sparkDots = sparkAll.filter(n => n.tagName === 'CIRCLE' && n.attrs.class === 'chart__dot');
  assert.ok(sparkDots.length >= 1);
  for (const d of sparkDots) assert.ok(Number(d.attrs.r) <= 1.5, `tiny dot radius ${d.attrs.r} must be <= 1.5`);

  // 3. Smooth page legend & CSS updated cleanly
  const smoothJs = readFileSync(new URL('../site-v2/live/smooth/page.js', import.meta.url), 'utf8');
  const smoothHtml = readFileSync(new URL('../site-v2/live/smooth/index.html', import.meta.url), 'utf8');
  assert.match(smoothJs, /细灰底轨表示短缺段/);
  assert.match(smoothJs, /淡灰块表示较长缺段/);
  assert.doesNotMatch(smoothJs, /灰线表示短缺段|斜纹表示较长缺段/);
  assert.match(smoothHtml, /\.smooth-legend li\.smooth-rail::before/);
  assert.match(smoothHtml, /\.smooth-legend li\.smooth-gap-block::before/);
});

// Helper: rich mock DOM with proper nested HTML parser + className sync for LiveChart / LiveViz tests
function makeRichDom() {
  function parseAttrs(raw) {
    const attrs = {};
    for (const m of raw.matchAll(/([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g)) attrs[m[1]] = m[2] ?? '';
    return attrs;
  }
  function makeEl(tag = 'div', attrs = {}) {
    let _innerHTML = '';
    const el = {
      tagName: tag.toUpperCase(),
      attrs: { ...attrs },
      children: [],
      style: {},
      dataset: {},
      hidden: Boolean(attrs.hidden !== undefined),
      title: '',
      textContent: '',
      clientWidth: 0,
      clientHeight: 0,
      offsetWidth: 0,
      _rect: null,
      classList: {
        _set: new Set((attrs.class || '').split(/\s+/).filter(Boolean)),
        add(...cs) { cs.forEach(c => this._set.add(c)); },
        remove(...cs) { cs.forEach(c => this._set.delete(c)); },
        toggle(c, on) { if (on === undefined ? !this._set.has(c) : on) this._set.add(c); else this._set.delete(c); },
        contains(c) { return this._set.has(c); },
      },
      get className() { return [...this.classList._set].join(' '); },
      set className(v) { this.classList._set = new Set(String(v || '').split(/\s+/).filter(Boolean)); this.attrs.class = String(v || ''); },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === 'class') this.classList._set = new Set(String(v).split(/\s+/).filter(Boolean));
      },
      getAttribute(k) { return this.attrs[k] ?? null; },
      removeAttribute(k) { delete this.attrs[k]; if (k === 'title') this.title = ''; },
      toggleAttribute(k, on) { if (on) this.attrs[k] = ''; else delete this.attrs[k]; },
      append(...els) { for (const e of els) { e.parentElement = this; this.children.push(e); } },
      appendChild(e) { e.parentElement = this; this.children.push(e); return e; },
      prepend(...els) { for (const e of els.reverse()) { e.parentElement = this; this.children.unshift(e); } },
      replaceChildren() { this.children = []; },
      remove() {
        if (!this.parentElement) return;
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
      },
      get firstElementChild() { return this.children[0] || null; },
      get lastElementChild() { return this.children.at(-1) || null; },
      getBoundingClientRect() { return this._rect || { left: 0, top: 0, right: this.clientWidth, bottom: this.clientHeight, width: this.clientWidth, height: this.clientHeight }; },
      addEventListener() {},
      closest() { return null; },
      getComputedTextLength() { return this.textContent.length * 10; },
      insertAdjacentHTML() {},
      get innerHTML() { return _innerHTML; },
      set innerHTML(html) {
        _innerHTML = String(html ?? '');
        this.children = [];
        const stack = [this];
        const tokenRe = /<(\/)?([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
        for (const m of _innerHTML.matchAll(tokenRe)) {
          const [, closing, t, attrStr, text] = m;
          const parent = stack.at(-1);
          if (text !== undefined) {
            if (parent !== this) parent.textContent += text;
          } else if (closing) {
            if (stack.length > 1) stack.pop();
          } else {
            const parsed = parseAttrs(attrStr || '');
            const child = makeEl(t, parsed);
            for (const [k, v] of Object.entries(parsed)) {
              if (k.startsWith('data-')) child.dataset[k.slice(5)] = v;
            }
            child.hidden = /\bhidden\b/.test(attrStr || '');
            parent.append(child);
            if (!/\/\s*$/.test(attrStr || '')) stack.push(child);
          }
        }
      },
      querySelector(sel) {
        return this._slots?.[sel] || this.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        const match = n => {
          if (sel.startsWith('.')) return n.classList.contains(sel.slice(1));
          if (sel.startsWith('[')) {
            const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(sel);
            if (!m) return false;
            return m[2] === undefined ? m[1] in n.attrs : n.attrs[m[1]] === m[2];
          }
          return n.tagName.toLowerCase() === sel.toLowerCase();
        };
        const walk = node => {
          for (const c of node.children) {
            if (match(c)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
    };
    return el;
  }
  return { makeEl };
}

test('Bug 1: .chart__tip covers overlapping .chart__x ticks with opaque pill and restores on leave', () => {
  const { makeEl } = makeRichDom();
  const plot = makeEl('div');
  plot.clientWidth = 900; plot.clientHeight = 210;
  plot._rect = { left: 0, top: 0, right: 900, bottom: 210, width: 900, height: 210 };
  const axis = makeEl('div'), tip = makeEl('span'), vals = makeEl('span');
  tip.hidden = true;
  const host = makeEl('div');
  const slots = {
    '.chart__name': makeEl('span'), '.chart__vals': vals, '.chart__plot': plot,
    '.chart__axis': axis, '.chart__wait': makeEl('p'), '.chart__tip': tip, '.chart__flag': makeEl('span'),
  };
  host._slots = slots; plot._slots = slots;

  const window = {
    addEventListener() {},
    LiveUI: {
      waitWord: '正在读', fieldText: s => (typeof s === 'string' ? s : ''), offline: () => false,
      pointing() {}, isWait: () => false, isAgain: () => false, waitText: s => String(s || ''),
      collectionText: () => '', chartReadings: fn => fn(),
    },
    LiveWait: { tailWait: /^$/ },
  };
  const document = {
    hidden: false, documentElement: { classList: { contains: () => false } },
    addEventListener() {}, createElement: t => makeEl(t), createElementNS: (_, t) => makeEl(t),
  };
  vm.runInNewContext(readFileSync(new URL('../site-v2/live/_lib/live-chart.js', import.meta.url), 'utf8'), {
    window, document, performance: { getEntriesByType: () => [] },
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} unobserve() {} },
    MutationObserver: class { observe() {} },
    requestAnimationFrame: fn => { fn(); return 1; },
  });

  // Beijing 2026-12-30 00:00:00+08:00 to 2026-12-31 00:00:00+08:00
  const t0 = Date.parse('2026-12-30T00:00:00+08:00') / 1000;
  const t1 = t0 + 86400;
  const points = [];
  for (let t = t0; t <= t1; t += 600) points.push([t, 120]);
  const chart = window.LiveChart.create(host, {
    size: 'hero', lines: [{ id: 'average', label: '平均帧率', hue: '#00A650' }], unit: 'FPS',
  });
  chart.set({
    from: new Date(t0 * 1000).toISOString(), to: new Date(t1 * 1000).toISOString(),
    bucket_seconds: 600, series: [{ id: 'average', label: '平均帧率', unit: 'FPS', points }],
  });

  const ticks = axis.querySelectorAll('.chart__x');
  assert.ok(ticks.length >= 3, 'should render x-axis ticks including 18:00 and end label');
  const tick18 = ticks.find(n => n.textContent === '18:00');
  const tick06 = ticks.find(n => n.textContent === '06:00');
  const endTick = ticks.find(n => n.classList.contains('is-now'));
  assert.ok(tick18 && tick06 && endTick, 'expected 06:00, 18:00, and right-edge tick');

  // Hover at 17:40 (right next to 18:00 where `17:40` pill overlaps `18:00`)
  chart.point(t0 + 17 * 3600 + 40 * 60);
  assert.equal(tip.hidden, false);
  assert.equal(tick18.classList.contains('is-covered'), true, '18:00 tick must be covered when tip overlaps it');
  assert.equal(tick06.classList.contains('is-covered'), false, 'distant 06:00 tick stays visible');

  // Hover near right edge
  chart.point(t1 - 10 * 60);
  assert.equal(endTick.classList.contains('is-covered'), true, 'right-edge tick must be covered when tip is near end');
  assert.equal(tick18.classList.contains('is-covered'), false, '18:00 restores once tip moves away');

  // Leave chart -> all ticks restored immediately
  chart.point(null);
  assert.equal(tip.hidden, true);
  assert.ok(ticks.every(n => !n.classList.contains('is-covered')), 'all ticks restored on pointer leave');

  // CSS contract checks for opaque warm-paper pill + z-index + covered hiding
  const pageCss = readFileSync(new URL('../site-v2/live/_lib/live-page.css', import.meta.url), 'utf8');
  const vizCss = readFileSync(new URL('../site-v2/live/_lib/live-viz.css', import.meta.url), 'utf8');
  assert.match(pageCss, /\.chart__x\.is-covered\s*\{\s*opacity:\s*0;\s*\}/);
  assert.match(pageCss, /\.chart__tip\s*\{[\s\S]*z-index:\s*3;[\s\S]*background:\s*var\(--paper,\s*#fffefb\);/);
  assert.match(vizCss, /\.vz-tl__tick\.is-covered\s*\{\s*opacity:\s*0;\s*\}/);
  assert.match(vizCss, /\.vz-tip\s*\{[\s\S]*z-index:\s*4;[\s\S]*background:\s*var\(--paper,\s*#fffefb\);/);
});

test('Bug 2: multi-series shared gap/idle message collapses to 1 visible message while preserving full onRead array and LiveViz.chips dedup', () => {
  const { makeEl } = makeRichDom();
  const plot = makeEl('div');
  plot.clientWidth = 900; plot.clientHeight = 210;
  const vals = makeEl('span');
  const host = makeEl('div');
  const slots = {
    '.chart__name': makeEl('span'), '.chart__vals': vals, '.chart__plot': plot,
    '.chart__axis': makeEl('div'), '.chart__wait': makeEl('p'), '.chart__tip': makeEl('span'), '.chart__flag': makeEl('span'),
  };
  host._slots = slots; plot._slots = slots;

  const window = {
    addEventListener() {},
    LiveUI: {
      waitWord: '正在读', fieldText: s => (typeof s === 'string' ? s : ''), offline: () => false,
      pointing() {}, isWait: () => false, isAgain: () => false, waitText: s => String(s || ''),
      collectionText: () => '', chartReadings: fn => fn(),
    },
    LiveWait: { tailWait: /^$/ },
  };
  const document = {
    hidden: false, documentElement: { classList: { contains: () => false } },
    addEventListener() {}, createElement: t => makeEl(t), createElementNS: (_, t) => makeEl(t),
  };
  vm.runInNewContext(readFileSync(new URL('../site-v2/live/_lib/live-chart.js', import.meta.url), 'utf8'), {
    window, document, performance: { getEntriesByType: () => [] },
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} unobserve() {} },
    MutationObserver: class { observe() {} },
    requestAnimationFrame: fn => { fn(); return 1; },
  });

  const t0 = Date.parse('2026-12-30T17:00:00+08:00') / 1000;
  const t1 = t0 + 3600;
  const idleStart = t0 + 23 * 60, idleEnd = t0 + 26 * 60;
  const mkPts = base => {
    const out = [];
    for (let t = t0; t <= t1; t += 60) out.push([t, t >= idleStart && t < idleEnd ? null : base]);
    return out;
  };
  // Also make a mixed minute at t0 + 40*60 where only `low` is null
  const currentPts = mkPts(140), avgPts = mkPts(136), lowPts = mkPts(98);
  lowPts[40][1] = null;

  let lastRead = [];
  const chart = window.LiveChart.create(host, {
    size: 'hero', unit: 'FPS',
    lines: [
      { id: 'current', label: '帧率', hue: '#009cb6' },
      { id: 'average', label: '平均帧率', hue: '#00A650', primary: true },
      { id: 'low', label: '最低 1%', hue: '#ee941e' },
    ],
    onRead(out) { lastRead = out; },
  });
  chart.set({
    from: new Date(t0 * 1000).toISOString(), to: new Date(t1 * 1000).toISOString(),
    bucket_seconds: 60, framePlot: true, exact_buckets: true,
    frame_idle_spans: [[idleStart, idleEnd]],
    series: [
      { id: 'current', label: '帧率', unit: 'FPS', points: currentPts },
      { id: 'average', label: '平均帧率', unit: 'FPS', points: avgPts },
      { id: 'low', label: '最低 1%', unit: 'FPS', points: lowPts },
    ],
  });

  // 1) Hover shared idle span (17:24): must display ONCE, not 3 times
  chart.point(t0 + 24 * 60);
  assert.equal(lastRead.length, 3, 'onRead must still receive all 3 series entries');
  assert.ok(lastRead.every(r => r.value === null && /没检测到程序在出画面/.test(r.text)));
  assert.equal(vals.classList.contains('is-shared-gap'), true);
  const shared = vals.querySelector('.chart__head-shared');
  assert.ok(shared && shared.hidden === false, 'shared gap span should be visible');
  assert.match(shared.innerHTML, /没检测到程序在出画面/);
  const perSeriesB = vals.querySelectorAll('.chart__val').map(n => n.querySelector('b'));
  assert.equal(perSeriesB.length, 3, 'all 3 series legend items stay in DOM');
  assert.ok(perSeriesB.every(b => b.hidden === true && b.textContent === ''), 'duplicate per-series <b> nodes hidden and cleared');

  // 2) Move to normal value minute (17:10): restores all 3 values cleanly
  chart.point(t0 + 10 * 60);
  assert.equal(vals.classList.contains('is-shared-gap'), false);
  assert.equal(shared.hidden, true);
  assert.deepEqual(perSeriesB.map(b => [b.hidden, b.textContent]), [
    [false, '140 FPS'], [false, '136 FPS'], [false, '98 FPS'],
  ]);

  // 3) Move to mixed minute (17:40, only low is null): must NOT collapse
  chart.point(t0 + 40 * 60);
  assert.equal(vals.classList.contains('is-shared-gap'), false);
  assert.equal(shared.hidden, true);
  assert.equal(perSeriesB[0].textContent, '140 FPS');
  assert.equal(perSeriesB[2].hidden, false);
  assert.match(perSeriesB[2].innerHTML, /这一分钟没采到/);

  // 4) Empty non-game framePlot with all nulls and no collection gaps shows calm empty message
  const emptyPlot = makeEl('div');
  emptyPlot.clientWidth = 900; emptyPlot.clientHeight = 210;
  const emptyWait = makeEl('p'), emptyHost = makeEl('div');
  const emptySlots = {
    '.chart__name': makeEl('span'), '.chart__vals': makeEl('span'), '.chart__plot': emptyPlot,
    '.chart__axis': makeEl('div'), '.chart__wait': emptyWait, '.chart__tip': makeEl('span'), '.chart__flag': makeEl('span'),
  };
  emptyHost._slots = emptySlots; emptyPlot._slots = emptySlots;
  const emptyChart = window.LiveChart.create(emptyHost, {
    size: 'hero', unit: 'FPS', lines: [{ id: 'average', label: '平均帧率', hue: '#00A650' }],
  });
  emptyChart.set({
    from: new Date(t0 * 1000).toISOString(), to: new Date(t1 * 1000).toISOString(),
    bucket_seconds: 60, framePlot: true,
    frame_idle_spans: [[t0, t1]],
    series: [{ id: 'average', label: '平均帧率', unit: 'FPS', points: [[t0, null], [t1, null]] }],
  });
  assert.equal(emptyHost.classList.contains('is-empty'), true);
  assert.match(emptyWait.innerHTML, /近 24 小时未打游戏，无有效前台帧率样本/);
});

test('Bug 3: frameLabelRail excludes floating wallpaper labels while keeping games, real apps, and hover source readout', () => {
  const { makeEl } = makeRichDom();
  const smoothJs = readFileSync(new URL('../site-v2/live/smooth/page.js', import.meta.url), 'utf8');
  const section = (from, to) => smoothJs.slice(smoothJs.indexOf(from), smoothJs.indexOf(to));

  const t0 = Date.parse('2026-12-30T00:00:00+08:00') / 1000;
  const t1 = t0 + 86400;
  let synced = null;
  const plot = makeEl('div');
  const svg = makeEl('svg'); svg.classList.add('chart__svg'); plot.append(svg);

  const ctx = {
    document: {
      createElement: t => {
        const el = makeEl(t);
        el.clientWidth = 900;
        el.getBoundingClientRect = () => ({ width: Math.max(40, (el.textContent || '').length * 8) });
        return el;
      },
      fonts: { ready: Promise.resolve() },
    },
    ResizeObserver: class { observe() {} },
    MutationObserver: class { observe() {} },
    requestAnimationFrame: fn => { fn(); return 1; },
    CSS: { escape: s => s },
    finite: Number.isFinite,
    seconds: at => typeof at === 'number' ? at : Date.parse(at) / 1000,
    join: (...parts) => parts.filter(Boolean).join(' · '),
    missingProgram: '帧源未记录',
    playedTitle: h => h?.game_name ? `《${h.game_name}》` : '',
    activeSpans: g => [[g.start, g.end]],
    U: {
      sp: s => String(s ?? ''),
      nowrap: s => String(s ?? ''),
      programName: s => s === 'chrome.exe' ? 'Google Chrome' : String(s ?? ''),
      html(el, next) { el.innerHTML = next; },
    },
    sync: { add(obj) { synced = obj; } },
    sessions: [{ game_name: 'Counter-Strike 2', start: t0 + 36000, end: t0 + 43200 }],
    framePack: { from: new Date(t0 * 1000).toISOString(), to: new Date(t1 * 1000).toISOString() },
    data: {
      fps: {
        sources: [
          { start: new Date((t0 + 1000) * 1000).toISOString(), end: new Date((t0 + 30000) * 1000).toISOString(), process_name: 'wallpaper64.exe', fps: 440 },
          { start: new Date((t0 + 30000) * 1000).toISOString(), end: new Date((t0 + 35000) * 1000).toISOString(), process_name: 'wallpaperui.exe', fps: 60 },
          { start: new Date((t0 + 36000) * 1000).toISOString(), end: new Date((t0 + 43200) * 1000).toISOString(), process_name: 'cs2.exe', game_name: 'Counter-Strike 2', fps: 240 },
          { start: new Date((t0 + 50000) * 1000).toISOString(), end: new Date((t0 + 70000) * 1000).toISOString(), process_name: 'chrome.exe', fps: 60 },
        ],
      },
    },
  };
  const src = `
    const wallpaper = /^wallpaper(?:32|64)(?:\\.exe)?$/i;
    const wallpaperSettings = /^wallpaperui(?:\\.exe)?$/i;
    const wallpaperName = name => wallpaper.test(name || '') ? '动态壁纸' : wallpaperSettings.test(name || '') ? '壁纸设置窗口' : '';
    const frameSource = name => wallpaperName(name) || U.programName(name);
    ${section('function frameLabelRail(plot)', 'function foregroundPaint(plot)')}
    frameLabelRail
  `;
  const frameLabelRail = vm.runInNewContext(src, ctx);
  const update = frameLabelRail(plot);
  update({ id: 'average' });

  const rail = plot.children.find(c => c.classList.contains('smooth-frame-sources'));
  assert.ok(rail, 'label rail should be mounted');
  const stack = rail.firstElementChild, point = rail.lastElementChild;
  assert.doesNotMatch(stack.innerHTML, /动态壁纸|壁纸设置窗口/, 'static top rail must not show floating wallpaper labels');
  assert.match(stack.innerHTML, /《Counter-Strike 2》/, 'static top rail preserves actual game label');
  assert.match(stack.innerHTML, /Google Chrome/, 'static top rail preserves real foreground app');

  // Hovering the wallpaper period still reports actual source cleanly
  synced.point(t0 + 5000);
  assert.equal(point.hidden, false);
  assert.match(point.innerHTML, /动态壁纸 · 440 帧/);
  synced.point(null);
  assert.equal(point.hidden, true);
});

test('Bug 4: foreground timeline renders usage away/idle as clean neutral track (no hatch) and keeps genuine gaps hatched; desktop 0.0 pause detached without breaking game 0 FPS', () => {
  const { makeEl } = makeRichDom();
  const smoothJs = readFileSync(new URL('../site-v2/live/smooth/page.js', import.meta.url), 'utf8');
  const smoothHtml = readFileSync(new URL('../site-v2/live/smooth/index.html', import.meta.url), 'utf8');
  const section = (from, to) => smoothJs.slice(smoothJs.indexOf(from), smoothJs.indexOf(to));

  const t0 = Date.parse('2026-12-30T00:00:00+08:00') / 1000;
  const t1 = t0 + 86400;
  const fromIso = new Date(t0 * 1000).toISOString(), toIso = new Date(t1 * 1000).toISOString();

  const ctx = {
    document: { createElement: t => makeEl(t) },
    ResizeObserver: class { observe() {} },
    requestAnimationFrame: fn => { fn(); return 1; },
    finite: Number.isFinite,
    seconds: at => typeof at === 'number' ? at : Date.parse(at) / 1000,
    FRAME_MINUTE_SECONDS: 60,
    U: { html(el, next) { el.innerHTML = next; } },
    sessions: [{ game_name: 'Cyberpunk 2077', start: t0 + 7200, end: t0 + 10800 }],
    inFront: (g, at) => g.start <= at && at < g.end,
    data: { fps: { sources: [] } },
  };
  const helpers = vm.runInNewContext(`
    ${section('function awayStateLabel(state)', 'function frameLabelRail(plot)')}
    ${section('function foregroundPaint(plot)', '// 整段省略的空格')}
    ${section('function frametimePoints(points, step)', 'function weekFrames(raw)')}
    ${section('function plotFrameSeries(series, sparse)', 'LiveDetail.mount(')}
    ({ alignForeground, foregroundPaint, plotFrameSeries })
  `, ctx);

  // Foreground has 1 active app [10000, 12000), null everywhere else
  const fgPack = {
    states: [{ id: 'chrome', label: 'Google Chrome', hue: 'blue' }],
    rows: { day: { from: fromIso, to: toIso, spans: [[t0, null], [t0 + 10000, 0], [t0 + 12000, null], [t1, null]] } },
  };
  // Usage distinguishes away/idle states vs active vs null unrecorded gap
  const usage = {
    states: [
      { id: '正常使用', label: '正常使用' },
      { id: '键鼠静止', label: '键鼠静止' },
      { id: '睡眠', label: '睡眠' },
      { id: '屏幕关闭', label: '屏幕关闭' },
      { id: '屏幕锁定', label: '屏幕锁定' },
    ],
    rows: {
      day: {
        from: fromIso, to: toIso,
        spans: [
          [t0, 2],          // [0, 5000): 睡眠
          [t0 + 5000, 1],   // [5000, 10000): 键鼠静止
          [t0 + 10000, 0],  // [10000, 14000): 正常使用 (fg active 10000-12000, fg missing 12000-14000 -> genuine gap!)
          [t0 + 14000, 3],  // [14000, 20000): 屏幕关闭
          [t0 + 20000, 4],  // [20000, 30000): 屏幕锁定
          [t0 + 30000, null], // [30000, 36000): unrecorded usage gap -> genuine gap!
          [t0 + 36000, 1],  // [36000, 86400): 键鼠静止 (with off_span [50000, 54000] subtracted -> genuine gap!)
        ],
      },
    },
  };
  const unrecordedSpans = [[t0 + 50000, t0 + 54000]];
  const aligned = helpers.alignForeground(fgPack, { from: fromIso, to: toIso }, usage, unrecordedSpans);

  const labelAt = offset => {
    const t = t0 + offset;
    const spans = aligned.rows.day.spans;
    let idx = null;
    for (let i = 0; i < spans.length; i++) {
      if (spans[i][0] <= t) idx = spans[i][1]; else break;
    }
    return idx == null ? null : aligned.states[idx];
  };
  assert.equal(labelAt(1000)?.label, '睡眠，不计前台');
  assert.equal(labelAt(1000)?.away, true);
  assert.equal(labelAt(7000)?.label, '键鼠静止，不计前台');
  assert.equal(labelAt(7000)?.away, true);
  assert.equal(labelAt(11000)?.label, 'Google Chrome');
  assert.equal(labelAt(13000), null, 'active usage without foreground stays a genuine missing gap');
  assert.equal(labelAt(16000)?.label, '屏幕关闭，不计前台');
  assert.equal(labelAt(25000)?.label, '屏幕锁定，不计前台');
  assert.equal(labelAt(33000), null, 'usage === null stays a genuine missing gap');
  assert.equal(labelAt(52000), null, 'off_spans stays a genuine missing gap even if usage said idle');
  assert.equal(labelAt(70000)?.label, '键鼠静止，不计前台');

  // Paint foreground layer and verify data-away vs data-unknown
  const plot = makeEl('div');
  plot.clientWidth = 900;
  const paint = helpers.foregroundPaint(plot);
  paint(aligned.rows.day, aligned.states.map(st => st.away ? 'away' : '#a8d5f1'));
  const layer = plot.children.find(c => c.classList.contains('smooth-foreground-spans'));
  const awayEls = layer.children.filter(c => 'away' in c.dataset);
  const unknownEls = layer.children.filter(c => 'unknown' in c.dataset);
  const appEls = layer.children.filter(c => !('away' in c.dataset) && !('unknown' in c.dataset));
  assert.ok(awayEls.length >= 3, 'away/idle intervals rendered as clean data-away track segments');
  assert.equal(unknownEls.length, 3, 'ONLY the 3 genuine gap intervals (active-missing, usage-null, off_spans) get data-unknown hatch');
  assert.equal(appEls.length, 1, 'real foreground app rendered with app fill');
  assert.match(smoothHtml, /\.smooth-foreground-spans i\[data-away\]\s*\{\s*background:\s*transparent;\s*\}/);

  // Non-game isolated 0.0 pause between positive desktop frames detaches cleanly; game 0 FPS freeze stays connected
  const desktopT = t0 + 600, gameT = t0 + 7800;
  const plotted = helpers.plotFrameSeries({
    id: 'average', unit: 'FPS',
    points: [
      [desktopT - 60, 144], [desktopT, 0], [desktopT + 60, 144],
      [gameT - 60, 120], [gameT, 0], [gameT + 60, 120],
    ],
  }, new Set());
  assert.ok(plotted.break_before.includes(desktopT) && plotted.break_before.includes(desktopT + 60),
    'non-game desktop isolated 0.0 pause breaks into detached dot instead of vertical needle');
  assert.ok(!plotted.break_before.includes(gameT),
    'legitimate game 0 FPS freeze stays connected and unbroken');
});

test('LiveViz.timeline away hover + below-bar .vz-tl__tick coverage & LiveViz.chips shared null dedup', () => {
  const { makeEl } = makeRichDom();
  let pointCb = null, leaveCb = null, chipOnRead = null;
  const fakeCtx2d = {
    clearRect() {}, save() {}, restore() {}, beginPath() {}, roundRect() {}, clip() {},
    fillRect() {}, strokeRect() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {},
    drawImage() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createPattern() { return 'pattern'; },
  };
  const makeCanvas = () => {
    const c = makeEl('canvas');
    c.getContext = () => fakeCtx2d;
    return c;
  };
  const window = {
    addEventListener() {},
    LiveUI: {
      waitWord: '正在读', fieldText: s => (typeof s === 'string' ? s : ''), offline: () => false,
      isMissingText: () => false, waitText: s => String(s || ''), collectionText: () => '',
      sp: s => String(s ?? ''), fieldHtml: s => String(s ?? ''),
      html(el, next) { el.innerHTML = next; },
      pointing(_el, onMove, onLeave) { pointCb = onMove; leaveCb = onLeave; },
      onBeijingDayChange() {},
    },
    LiveChart: {
      hues: {},
      create(_el, opts) { chipOnRead = opts.onRead; return { set() {}, destroy() {} }; },
      value: (v, u) => `${v} ${u}`,
      html: (v, u) => `<b>${v}</b><small>${u}</small>`,
    },
  };
  const document = {
    body: makeEl('body'),
    createElement: t => t === 'canvas' ? makeCanvas() : makeEl(t),
    createElementNS: (_, t) => makeEl(t),
  };
  vm.runInNewContext(readFileSync(new URL('../site-v2/live/_lib/live-viz.js', import.meta.url), 'utf8'), {
    window, document,
    CSS: { escape: s => s },
    devicePixelRatio: 1,
    getComputedStyle: () => ({ overflowY: 'visible' }),
    ResizeObserver: class { observe() {} },
    MutationObserver: class { observe() {} },
  });

  // 1) Timeline: away hover tooltip + below-bar tick collision hiding & restore
  const host = makeEl('div');
  host.clientWidth = 900;
  host._rect = { left: 0, top: 0, right: 900, bottom: 60, width: 900, height: 60 }; // top=0 forces clipTop=0 so tip drops below bar
  const tl = window.LiveViz.timeline(host, { rows: [{ key: 'day', label: '前台程序' }], actualEnd: true });
  for (const canvas of host.querySelectorAll('canvas')) canvas.getContext = () => fakeCtx2d;
  const plot = host.querySelector('.vz-tl__plot');
  plot.clientWidth = 800; plot.clientHeight = 20;
  plot._rect = { left: 100, top: 0, right: 900, bottom: 20, width: 800, height: 20 };
  const axis = host.querySelector('.vz-tl__axis');
  axis._rect = { left: 100, top: 20, right: 900, bottom: 42, width: 800, height: 22 };
  const tip = host.querySelector('.vz-tip');
  tip.offsetWidth = 180;

  const t0 = Date.parse('2026-12-30T00:00:00+08:00') / 1000;
  const t1 = t0 + 86400;
  tl.set({
    states: [
      { id: 'chrome', label: 'Google Chrome', hue: 'blue' },
      { id: '__away:键鼠静止', label: '键鼠静止，不计前台', hue: 'stone', away: true },
    ],
    rows: {
      day: {
        from: new Date(t0 * 1000).toISOString(),
        to: new Date(t1 * 1000).toISOString(),
        spans: [[t0, 1], [t0 + 36000, 0], [t0 + 40000, 1]],
      },
    },
  });
  const ticks = axis.querySelectorAll('.vz-tl__tick');
  assert.ok(ticks.length >= 3, 'timeline should render axis ticks');
  // Hover near 18:00 (75% across the 800px bar => clientX = 100 + 600 = 700)
  pointCb({ clientX: 700 });
  assert.equal(tip.hidden, false);
  assert.match(tip.innerHTML, /vz-chip--off/, 'away state uses calm neutral chip');
  assert.match(tip.innerHTML, /键鼠静止，不计前台/, 'away hover shows clear idle explanation');
  assert.ok(ticks.some(t => t.classList.contains('is-covered')), 'below-bar timeline tip covers overlapping .vz-tl__tick');
  leaveCb();
  assert.equal(tip.hidden, true);
  assert.ok(ticks.every(t => !t.classList.contains('is-covered')), 'all timeline ticks restored on leave');

  // 2) LiveViz.chips: 3 series all returning identical null reason collapses to 1 message
  const chipsHost = makeEl('div');
  const chips = window.LiveViz.chips(chipsHost);
  chips.set([{ key: 'fps', label: '帧率', unit: 'FPS', lines: ['current', 'average', 'low'] }], { series: [] });
  const cellVal = chipsHost.querySelector('.vz-chip-cell__v');
  chipOnRead([
    { id: 'current', label: '帧率', value: null, reason: '没检测到程序在出画面 12-30 17:23–17:26' },
    { id: 'average', label: '平均帧率', value: null, reason: '没检测到程序在出画面 12-30 17:23–17:26' },
    { id: 'low', label: '最低 1%', value: null, reason: '没检测到程序在出画面 12-30 17:23–17:26' },
  ], t0 + 17 * 3600 + 24 * 60);
  const matches = cellVal.innerHTML.match(/没检测到程序在出画面/g) || [];
  assert.equal(matches.length, 1, 'mini-chip header collapses identical 3x null gap reason to 1 occurrence');
});
