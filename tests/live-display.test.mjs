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

test('disabled Grafana leaves no link on computer, smooth or usage; a live URL still works', () => {
  for (const href of [null, 'https://example.invalid/graphs']) {
    const grafana = { href }, data = { grafana }, html = [];
    const ctx = { data, grafana, charts: null, U: { html: (_, value) => html.push(value) }, route: String, part: String, esc: String, extraLinks: '' };
    vm.runInNewContext(section('computer/page.js', 'const grafanaHref =', 'function gfState(') +
      section('computer/page.js', 'function renderGrafana()', '// ================= 组') + '\nrenderGrafana()', ctx);
    vm.runInNewContext(section('smooth/detail.js', 'function links()', 'const bar = U.topbar') + '\nlinks()', ctx);
    vm.runInNewContext(section('usage/page.js', 'function renderLinks(d)', '\n  }') + '\n}\nrenderLinks(data)', ctx);
    assert.equal(html.length, 3);
    for (const value of html) assert.equal(value.includes('Grafana'), !!href);
    if (!href) assert.equal(html[0], '');
  }
});

test('frametime: null and omitted minutes split actual chart runs; measured zero survives', () => {
  const points = [[0, 0], [60, null], [120, 20], [480, 8]];
  const runs = vm.runInNewContext(section('smooth/page.js', 'function frametimePoints(', 'function weekFrames(') +
    section('_lib/live-chart.js', 'function gapsFor(', 'function limits(') +
    '\nconst values = frametimePoints(points, 60); time.missingIntervals = gapsFor(values, time); segments(values, { time, series: {} })',
    { finite: Number.isFinite, points, time: { t0: 0, t1: 540, bucketSeconds: 60, missingIntervals: [], offSpans: [] } });
  assert.deepEqual(JSON.parse(JSON.stringify(runs)), [[[0, 0]], [[120, 20]], [[480, 8]]]);
});
