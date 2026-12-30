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
