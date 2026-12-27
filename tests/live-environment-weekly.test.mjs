import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// 软件与环境页“近 90 天变化”：有每周件数画小柱，没有就按列铺满整宽（M1748）
function load(now = '2026-12-04T18:00:00+08:00') {
  const node = () => ({ id: '', className: '', hidden: false, after() {}, addEventListener() {}, querySelector: () => null });
  const document = { createElement: node, getElementById: node };
  const md = s => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(s)).slice(5);
  const window = {
    LiveUI: { esc: s => String(s ?? ''), fieldHtml: s => String(s ?? ''), date: md, time: () => '00:00', refreshList: () => () => {} },
    Live: { now: () => Date.parse(now), watch() {}, get: async () => null },
  };
  const context = vm.createContext({ window, document, Intl, Date, Math, Number, String, Array, Set, requestAnimationFrame() {}, location: { hash: '' } });
  vm.runInContext(readFileSync(new URL('../site-v2/live/environment/draw10.js', import.meta.url), 'utf8'), context);
  return window.EnvironmentDraw10;
}

const weeks = [['2026-09-06', '2026-09-06'], ...Array.from({ length: 13 }, (_, i) => {
  const a = new Date(Date.UTC(2026, 8, 7 + 7 * i)), b = new Date(Date.UTC(2026, 8, 13 + 7 * i));
  return [a.toISOString().slice(0, 10), (i === 12 ? '2026-12-04' : b.toISOString().slice(0, 10))];
})];
const sparse = weeks.map(([from, to], i) => ({ from, to, count: i < 11 ? null : [15, 71, 23][i - 11] }));
const base = {
  window: { from: '2026-09-06T00:00:00+08:00', to: '2026-12-04T18:00:00+08:00' },
  coverage: { from: '2026-11-20T00:00:10+08:00' }, q: 'partial', total: 2, next: null,
  items: [{ date: '2026-12-04', kind: 'updated', name: 'OpenAI.Codex', previous_version: '1', version: '2', drive: 'C:' },
    { date: '2026-12-03', kind: 'installed', name: 'Antigravity', version: '2.37.0' }],
};

test('每周件数要整份都对才画', () => {
  const E = load();
  assert.equal(E.weeks(base), null);
  assert.equal(E.weeks({ weekly: [] }), null);
  assert.equal(E.weeks({ weekly: [{ from: '2026-11-30', to: '2026-12-04', count: -1 }] }), null);
  assert.equal(E.weeks({ weekly: sparse }).length, 14);
});

test('稀的：前面的 null 并成一段斜纹写记录起点，最高和本周标数', () => {
  const html = load().changes({ ...base, weekly: sparse }, 'public');
  assert.match(html, /env-changes--weekly/);
  assert.match(html, /env-weekly__hole" style="grid-column:1 \/ 12"><span>11-20 前/);
  assert.match(html, /title="11-23 到 11-29 · 71 条变化"><b>71<\/b>/);
  assert.match(html, /is-now" style="grid-column:14" title="11-30 到 12-04 · 23 条变化"><b>23<\/b>/);
  assert.match(html, /<span style="grid-column:14" class="is-now">本周<\/span>/);
  assert.match(html, /--weekly-tracks:repeat\(11, minmax\(0, 1fr\)\) repeat\(3, minmax\(0, [\d.]+fr\)\)/);
  assert.match(html, /env-weekly__x[^>]*><span style="grid-column:12">11 月<\/span>/);
  assert.doesNotMatch(html, /<b>15<\/b>/);
  assert.match(html, /<p class="row__sub env-change">12-04 · OpenAI\.Codex 1 → 2 · C: 盘<\/p>/);
});

test('同一周多次变更按条保留，软件按去掉版本后缀的名称计数', () => {
  const items = [
    { ...base.items[0], name: 'Foo 1.2', previous_version: '1.1', version: '1.2', source: 'registry' },
    { ...base.items[1], name: 'Foo', version: '1.2', source: 'managed' },
    { ...base.items[1], name: 'Foo 1.1', version: '1.1' },
    { ...base.items[1], name: 'Bar 1.2', version: '1.2' },
  ];
  const weekly = [{ ...sparse.at(-1), count: items.length }];
  const html = load().changes({ ...base, items, total: items.length, weekly }, 'owner');
  assert.match(html, /title="11-30 到 12-04 · 4 条变化（涉及 2 个软件）"><b>4<\/b>/);
  assert.equal(html.match(/class="row__sub env-change"/g).length, 4);
  assert.equal(html.match(/Foo /g).length, 3);
  assert.match(html, /Foo 1\.1 → 1\.2/);
});

test('只缺第一周：柱子等宽，月份从有记录的周起标', () => {
  const weekly = sparse.map((w, i) => i ? { ...w, count: w.count ?? 1 } : w);
  const html = load().changes({ ...base, weekly }, 'owner');
  assert.match(html, /--weekly-tracks:repeat\(14, minmax\(0, 1fr\)\)"/);
  assert.match(html, /env-weekly__x[^>]*><span style="grid-column:2">9 月<\/span>/);
});

test('没有每周件数：不画图，变化按列铺满', () => {
  const html = load().changes(base, 'public');
  assert.doesNotMatch(html, /env-weekly/);
  assert.match(html, /<table class="env-table env-table--changes">/);
  assert.match(html, /<tr class="env-change"><td>12-03<\/td><td>Antigravity<\/td><td>新装 2\.37\.0<\/td><td><\/td><\/tr>/);
});
