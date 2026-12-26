import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = file => readFileSync(new URL('../site-v2/live/' + file + '.js', import.meta.url), 'utf8');

for (const page of ['item', 'issue', 'task']) test(`${page} 未指定编号时只订阅页眉确认身份，撤下等待胶囊`, () => {
  const nodes = {}, el = id => nodes[id] ??= { addEventListener() {}, setAttribute() {}, querySelector: el,
    dataset: {}, classList: { toggle() {} }, set href(path) { this.url = new URL(path, 'https://example.test').href; }, get href() { return this.url; } };
  let removed = 0;
  const document = { getElementById: el, querySelector: el, querySelectorAll: sel => sel.includes('.live-at') ? [{ remove() { removed++; } }] : [] };
  const reads = [];
  document.body = el('body');
  document.addEventListener = () => {};
  const window = { LiveUI: { esc: String, html: (e, html) => e.html = html, fold() {}, head: String, addressed: String,
      reading: () => ({ done() {} }), ghost: { card() {}, rows() {} } },
    addEventListener() {}, AutomationPresentation: { settingNotices() {}, onWideChange() {} }, LiveRuns: {}, LiveLight: { add() {}, tone() {}, lightUp() {} },
    Live: { watch(resource, query) { reads.push(resource + '?' + new URLSearchParams(query)); } } };
  vm.runInNewContext(source('_lib/live-board') + '\n' + source(page + '/page'), { window, document, URL, URLSearchParams,
    requestAnimationFrame() {}, location: { search: page === 'task' ? '' : '?id=%20', origin: 'https://example.test' } });
  assert.equal(removed, 1);
  assert.deepEqual(reads, ['home?view=header']);
  if (page !== 'task') return assert.match(nodes['[data-part="head"]'].html, /没有说/);
  assert.match(nodes.name.html, /任务编号/);
  assert.match(nodes['task-acts'].html, /href="\/live\/tasks\/"/);
  assert.equal(nodes['task-acts'].hidden, false);
});

test('专注窗口只截到空档时保留日期、时间和秒数，不借用窗口外程序', () => {
  const js = source('usage/page'), nodes = {}, el = id => nodes[id] ??= { querySelector: el, querySelectorAll: () => [],
    addEventListener() {}, classList: { toggle() {}, contains() {} } };
  const window = { LiveUI: { esc: String, sp: String, fieldHtml: String, programName: String, html: (e, v) => e.html = v },
    UsageUnion: { create: () => ({}) }, LiveChart: { sync() {} }, LiveLight: { add() {} }, LiveViz: { categoryHues: {}, categoryNames: {}, hues: {} },
    LiveStat: { text: (o, k, fmt) => fmt(o[k]) } };
  const span = { from: '2026-12-10T01:00:00Z', to: '2026-12-10T01:01:15Z' };
  const data = { focus_rule: { min_seconds: 900 }, focus_window: span, focus: [{ ...span, seconds: 75, programs: [], app: '外部程序' }] };
  vm.runInNewContext(js.slice(0, js.indexOf('const board = V.board')) + 'focusView(hero).set(usageForView(data)); })();',
    { window, data, URLSearchParams, location: {}, ResizeObserver: class { observe() {} },
      document: { ...el('doc'), getElementById: el, fonts: { ready: Promise.resolve() } } });
  assert.match(nodes.ol.html, /12-10 09:00–09:01.*75秒/);
  assert.match(nodes['.use-focus-key'].html, /other/);
  const chart = nodes['.focus-track'].html;
  assert.match(chart, /aria-label="09:00–09:01 · 75秒"/);
  assert.doesNotMatch(chart + nodes.ol.html, /undefined|专注片段|外部程序|data-label="program/);
});

test('七日格和可翻阅的明细分开计数，原定时间和触发证据各归其位', () => {
  const nodes = {}, el = id => nodes[id] ??= { dataset: {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const document = { body: { dataset: {}, classList: { toggle() {} } }, getElementById: el, querySelector: el, querySelectorAll: () => [] };
  const U = new Proxy({ html: (e, html) => e.html = html, esc: String, fieldHtml: v => v ?? '', fieldText: v => v ?? '',
    time: () => '12:22', reading: () => ({ done() {} }), date: () => '12-26' }, { get: (o, k) => o[k] || (() => undefined) });
  let watch;
  const window = { LiveUI: U, Live: { watch: (_, q, cb) => watch = cb } };
  vm.runInNewContext(source('_lib/live-board') + '\n' + source('task/page'), { window, document, URL, URLSearchParams, requestAnimationFrame() {},
    location: { search: '?id=test', origin: 'https://example.com' } });
  const days7 = Array.from({ length: 7 }, (_, i) => ({ date: '2026-12-' + (20 + i), coverage_complete: true,
    runs: i ? 1324 : 1328, outcome: { ok: i ? 1324 : 1297, failed: i ? 0 : 31 } }));
  watch.data({ days7, scheduler: 'windows', runs_summary: { total: 486, failed: 0 }, runs_page: { total: 486 },
    runs: [{ start: 1000, result: 'ok', trigger_text: '本轮日志读取失败，下次刷新再查' }],
    next_plan: { original_at: 2000, pending_text: '原定 12-26 12:22，结果待更新' } }, { viewer: { kind: 'public' } });
  watch.link({ now: Date.parse('2026-12-26T12:26+08:00') });
  assert.match(nodes['task-stats'].html, /9272.*出错.*31/);
  assert.doesNotMatch(nodes['task-stats'].html, /都没出错|486/);
  assert.match(nodes['task-week'].html, /可逐次查看 486/);
  assert.equal(nodes['task-status'].html.match(/原定/g).length, 1);
  assert.match(nodes.runs.html, /触发方式还没读到.*<details.*日志读取失败/);
  days7[0].outcome = { ok: 1295, failed: 31, warn: 1, running: 1 };
  watch.data({ days7, scheduler: 'windows', runs_summary: { total: 9272 }, runs: [],
    runs_detail_summary: { total: 486, duration_count: 480, avg_duration_ms: 12000 } }, { viewer: { kind: 'public' } });
  watch.link({ now: Date.parse('2026-12-26T12:26+08:00') });
  assert.match(nodes['task-stats'].html, /1 次部分完成，1 次还在跑.*9272.*480 次.*12/);
  assert.match(nodes['task-week'].html, /部分完成 1 次、还在跑 1 次.*近 7 天可逐次查看 486 次/);
  assert.doesNotMatch(nodes['task-week'].html, /未细分/);
});

test('手机分网按各自的北京统计日，连接正常也要显示逾期的采集', () => {
  const js = source('phone/page'), part = (a, b) => js.slice(js.indexOf('function ' + a), js.indexOf('function ' + b));
  const at = '2026-12-26T00:05:00+08:00', old = '2026-12-25T22:59:00+08:00';
  const data = { sim_seconds: { coverage: { from: old }, at }, network_switches: { at }, screen_on: { at: old }, changes7_count: { at: old, checked_at: at } };
  const api = vm.runInNewContext(part('readingDay', 'headText') + part('collectionLag', 'phoneStatusNote') + '({networkDay, collectionLag})',
    { metric: id => data[id], pcOffline: () => false, networkPrivate: () => false, marked: () => false, pendingSeconds: () => 2100,
      seconds: t => Date.parse(t) / 1000, readingStamp: t => t.slice(11, 16), Date: { parse: Date.parse, now: () => at }, U: { date: t => t.slice(5, 10) } });
  assert.equal(api.networkDay('sim_seconds'), '12-25');
  assert.equal(api.networkDay('network_switches'), '今天');
  assert.equal(api.collectionLag({ state: 'online', at }), '手机已连接，统计有缺口（使用记录停在 22:59）');
  assert.match(api.collectionLag({ state: 'online', at: '2026-12-26T01:11:00+08:00' }), /装机清单停在 00:05/);
});
