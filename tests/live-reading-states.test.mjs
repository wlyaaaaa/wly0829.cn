import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const src = path => readFileSync(new URL('../site-v2/live/' + path + '.js', import.meta.url), 'utf8');
const window = {}, document = {documentElement: {childNodes: []}, addEventListener() {}, getElementById: () => null};
const env = {window, document, location: {pathname: '/', href: 'https://example.test/'}, URL, Node: {TEXT_NODE: 3, ELEMENT_NODE: 1},
  matchMedia: () => ({}), MutationObserver: class {observe() {}}};
for (const file of ['_lib/live-wait', '_lib/live-ui']) vm.runInNewContext(src(file), env);
const U = {...window.LiveUI, html(el, html) { el.html = html; return true; }, ghost: {card: () => '', value: () => ''}};
function part(path, from, to, expr, vars = {}) {
  const js = src(path), start = js.indexOf(from), end = js.indexOf(to, start);
  assert.ok(start >= 0 && end > start);
  return vm.runInNewContext(js.slice(start, end) + '\n' + expr, {...env, U, esc: U.esc, ...vars});
}
const {skillGuides, links} = part('project/page', 'const skillGuides =', 'function heroCells', '({skillGuides,links})',
  {custom: null, metricArrow: '', enc: encodeURIComponent, route: String, countFromArtifacts: false, projectViewer: 'public', lower: () => false});
Object.assign(window, {LiveUI: U, Live: {watch: () => ({})}, LiveProjectViz: {lower: () => false}, ProjectAdditions: {missing: () => '-'}});
for (const file of ['project/agents', 'project/pcconfig']) vm.runInNewContext(src(file), env);
function board(id, data, additions) {
  const make = key => ({key, head: {}, viz: {querySelector() {}}, explain: {}});
  const blocks = window.ProjectPages[id].board(data, 'public', make, {classList: {add() {}}},
    {additions, records: String, route: String, stamp: x => x || '', dayStamp: String, skillGuides});
  return key => blocks.find(b => b.key === key).viz;
}

test('project cards count only distinct linked guides and keep the previous issue accessible', () => {
  const data = {counts: {skills: 2}, skills_href: '/skills/?project=x&skill=a&skill=a', sections: [{metrics: [{id: 'supplied', value: 38}]}]};
  assert.match(links(data), /名下 2 个技能，可看 1 篇讲解/);
  const page = weekly => board('agents', data, {weekly});
  assert.match(page()('skills').html, /38 个.*看这 1 篇讲解/);
  assert.match(page()('weekly-new').html, /正在读本期/);
  assert.match(page(null)('weekly-new').html, /本期清单没取到/);
  const issue = page({items: [], history: [{items: [{change: '旧功能', say: '试试'}]}]})('weekly-new');
  assert.match(issue.html, /这期没有新增/);
  issue.onclick({target: {closest: () => ({dataset: {weekStep: '1'}})}});
  assert.match(issue.html, /<ul class="ab-new"><li><b>旧功能/);
});

test('daily inventory and weekly tools remain independent, skipped checks do not count as matches', () => {
  const data = {sections: [{metrics: [{id: 'config_checks', value: {checked: 35, mismatched: 0, unavailable: 0,
    skipped: 119, skipped_by_reason: {not_provably_read_only: 78}}}]}]};
  const page = opts => board('pcconfig', data, {managedSoftware: [{component_id: 'git', name: 'Git', current_version: '2.5'}], ...opts});
  const tools = opts => page(opts)('software-versions').html;
  assert.match(tools({}), /正在读台式机/);
  assert.match(tools({softwareRead: {phase: 'none'}}), /每日清单这次没取回来.*Git/s);
  assert.match(tools({software: {items: []}}), /清单里没有工具/);
  assert.match(tools({software: {items: [{name: '程序'}]}}), /程序.*版本没取到/);
  assert.match(page({})('pc-register').html, /核对 35 项.*都相符.*119 项按条件跳过.*78/s);
});

test('missing, past gaps, stale readings and transient retry have distinct states', () => {
  const next = new Date(Date.now() + 30000).toISOString();
  assert.match(U.collectionText(), /加载中/);
  assert.match(U.collectionText('', {q: 'unknown'}), /未核实|没有核实/);
  assert.match(U.collectionText('', {q: 'stale', last_success_at: '2026-01-01T00:00:00Z'}), /上次记录于.*没有新的读数/);
  const reason = '历史记录有缺口';
  assert.equal(U.collectionText('', {q: 'unknown', gap: reason}), reason);
  assert.equal(U.waitMissing(next, reason, false), reason);
  assert.notEqual(U.waitMissing(next, '这次没读到', true), '这次没读到');
});

test('task list stays partial until last group page and a missing receipt differs from a missing end', () => {
  const group = {remote: true}, page = {groups: [{id: 'a'}]};
  const partial = part('tasks/page', 'function partialList', 'function statChip', 'partialList', {sections: new Map([['a', group]])});
  assert.equal(partial(page), true);
  Object.assign(group, {loadedRows: [], cursor: 1});
  assert.equal(partial(page), true);
  group.cursor = null;
  assert.equal(partial(page), false);
  const result = part('task/page', 'const monitorReason =', 'const scheduleResult', 'unknownRun');
  assert.match(result({start: 1}), /没有结束记录/);
  assert.match(result({start: 1, end: 2}), /程序已退出.*回执/);
});

test('missing app samples use Beijing days with exclusive interval ends', () => {
  const phone = {at: '2026-11-12T16:00:00Z', collect: {gaps: [
    {source: 'packages', kind: 'data_gap', from: '2026-11-10T15:59:00Z', to: '2026-11-11T16:00:00Z'},
    {source: 'packages', kind: 'data_gap', from: '2026-11-06T15:00:00Z', to: '2026-11-07T16:00:00Z', recovered: true}]}};
  const coverage = part('phone/page', 'function packageCoverage', 'function line(key)', 'packageCoverage',
    {phone, chartPrivate: () => false, series: () => null, waitingGap: () => false, seconds: t => Date.parse(t)/1000, iso: t => new Date(t*1000).toISOString()});
  assert.match(coverage({}), /10、.*11 有时段/);
  assert.doesNotMatch(coverage({}), /06|07|12/);
});

test('H failures, waiting and unverified copies agree across detail, attention rows and grouped totals', () => {
  const D = {imageBackupResult: () => null, imageBackupGaps: () => ({}), backupFailureReason: () => null, backupTotals: () => ({})};
  const vars = {D, viewer: 'public', id: 'x', sp: U.sp, stamp: String, nextAt: null, missing: String, said: String};
  const detail = part('backup/page', 'const PROTECTION =', 'const STATE =', 'copySummary', vars);
  const cells = new Map(), confirmedH = new Set(), hMedia = h => h?.h_media, hSkipped = () => false;
  const copyCell = part('backups/page', 'const copyCell =', 'cells.clear()', 'copyCell', {...vars, cells, hMedia, hSkipped,
    confirmedH, d: {}, batchFailed: false, copyNotChecked: '待确认', receiptField: () => '', tierSeen: false,
    TIER: part('backups/page', 'const TIER =', 'const legacy =', 'TIER'), tableText: String, disclose: String});
  const qualify = part('backups/page', 'function qualify', 'const disclose', 'qualify', {...vars,
    names: {h: 'H 盘'}, BAD: ['gap', 'failed'], cellOf: (id, key) => cells.get(id + ':' + key),
    hMedia, hSkipped, protection: () => 'complete', hasBackupProblem: () => false});
  const note = {}, head = {};
  const summary = part('backups/page', 'function summary(d, groups', 'const notice = ({s, g', '\n}\nsummary', {...vars,
    $: key => key === 'note' ? note : head, wrapSummary: String, headline: '', L: {tone() {}}, hero: {}, homeRead: {done() {}}});
  for (const [h, expected, tone, reason] of [
    [{state: 'complete', outcome: {state: 'failed'}, h_media: 'offline'}, '1 故障', 'red', /上次记录.*失败/],
    [{state: 'complete', h_media: 'offline'}, '1 齐了', 'green', /上次确认/],
    [{state: 'unknown'}, '0 故障 · 1 待确认', 'gray', /待确认/],
    [{state: 'unknown', h_media: 'locked'}, '1 在等 · 0 故障', 'gray', /解锁/],
  ]) {
    const s = {h, id: U.coldCopyState(h), g: {required: false}, local: {required: false}, level: 'green'};
    if (s.id === 'complete') confirmedH.add(s.id);
    copyCell(s, 'h');
    const item = qualify({members: [s]}, s, {}), problems = item.tone ? [item] : [];
    const why = '1类资料 · 0类齐了 · 0类在等 · 0类有备份问题 · 1类备份结果待确认';
    summary({sets: [s], level: 'yellow', why, summary: {local_only: 0}}, [{problems, fault: item.fault, waiting: item.waiting}]);
    assert.ok(note.html.includes(expected), note.html);
    assert.doesNotMatch(note.html, /类有备份问题/);
    const card = detail(s);
    assert.equal(card.tone, tone);
    assert.match(card.text, reason);
  }
});

test('translator explains known errors and does not leak unknown error identifiers', () => {
  const translate = part('automation/board', 'const translatorFailures =', 'const endText =', 'translatorText');
  assert.match(translate('出错了（model_timeout）'), /超时/);
  assert.doesNotMatch(translate('出错了（translator_unexpected）'), /translator/);
});

test('obsolete skill and project filters remove unrelated entries and preserve the full-list link', () => {
  for (const search of ['?skill=gone', '?project=none', '?project=some&skill=gone']) {
    const shown = [], groups = new Set(['连接器', '技能']);
    const wall = {classList: {contains: () => true}, prepend: el => shown.unshift(el),
      querySelectorAll: () => [...groups].map(label => ({remove: () => groups.delete(label)}))};
    let removed = false;
    const piece = {id: 's-ok', dataset: {group: 'some'}, remove() { removed = true; }};
    vm.runInNewContext(src('../first-layer/list-pages/demo/wall'), {URLSearchParams, location: {hash: '', search},
      document: {querySelectorAll: () => [piece], getElementById: () => wall, createElement: () => ({})}});
    assert.ok(removed);
    assert.equal(groups.size, 0);
    assert.match(shown[0].textContent, search.includes('skill') ? /已经不在列表/ : /没找到这个项目/);
    assert.equal(shown[1].href, '/skills/');
  }
});
