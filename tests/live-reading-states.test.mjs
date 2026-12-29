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
  const guides = links({...data, id: 'agents', counts: {skills: null}});
  assert.match(guides, /<a href="\/skills\/\?project=x&amp;skill=a&amp;skill=a".*可看 1 篇讲解/);
  assert.doesNotMatch(guides, /个技能|null/);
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

vm.runInNewContext(src('_lib/live-viz-grid'), env);
const D = window.LiveDataViz;
function backupPanel() {
  const BAD = part('backups/page', 'const BAD =', 'const plain =', 'BAD');
  const vars = {D, BAD, viewer: 'public', id: 'x', sp: U.sp, stamp: String, nextAt: null, missing: String, said: String, count: D.count, emptyWord: () => false};
  const detail = part('backup/page', 'const PROTECTION =', 'const STATE =', 'copySummary', vars);
  const cells = new Map(), confirmedH = new Set(), hMedia = h => h?.h_media, hSkipped = () => false;
  const copyCell = part('backups/page', 'const copyCell =', 'cells.clear()', 'copyCell', {...vars, cells, hMedia, hSkipped,
    confirmedH, d: {}, batchFailed: false, copyNotChecked: '待确认', receiptField: () => '', tierSeen: false,
    ...part('backups/page', 'const waiting = cloud', 'const gap = (item', '({waiting,photoWait})', vars),
    photoTag: part('backups/page', 'function photoCounts', 'const toggle =', 'photoTag', {D, BAD, tableText: String}),
    refreshLabels: {}, retiredG: () => false, keptWechat: part('backups/page', 'const keptWechat =', 'const detail =', 'keptWechat'), textField: U.esc,
    TIER: part('backups/page', 'const TIER =', 'const legacy =', 'TIER'), tableText: String, disclose: (a,b) => a+b});
  const qualify = part('backups/page', 'function qualify', 'const disclose', 'qualify', {...vars,
    names: {g: 'G 盘', h: 'H 盘', photos: '照片云'}, cellOf: (id, key) => cells.get(id + ':' + key),
    hMedia, hSkipped, protection: () => 'complete', hasBackupProblem: () => false});
  const note = {}, head = {};
  const summary = part('backups/page', 'function summary(d, groups', 'const notice = ({s, g', '\n}\nsummary', {...vars,
    $: key => key === 'note' ? note : head, wrapSummary: String, headline: '', L: {tone() {}}, hero: {}, homeRead: {done() {}}});
  return {detail, row(s, key) {
    cells.clear(); confirmedH.clear();
    if (U.coldCopyState(s.h) === 'complete') confirmedH.add(s.id);
    const html = copyCell(s, key);
    const item = qualify({members: [s]}, s, {}), problems = item.tone ? [item] : [];
    const why = '1类资料 · 0类齐了 · 0类在等 · 0类有备份问题 · 1类备份结果待确认';
    summary({sets: [s], level: 'yellow', why, summary: {local_only: 0}}, [{problems, fault: item.fault, waiting: item.waiting}]);
    assert.doesNotMatch(note.html, /类有备份问题/);
    return note.html + html;
  }};
}
test('H failures, waiting and unverified copies agree across detail, attention rows and grouped totals', () => {
  const {row, detail} = backupPanel();
  for (const [h, expected, tone, reason] of [
    [{state: 'complete', outcome: {state: 'failed'}, h_media: 'offline'}, '1 故障', 'red', /上次记录.*失败/],
    [{state: 'complete', h_media: 'offline'}, '1 齐了', 'green', /上次确认/],
    [{state: 'unknown'}, '0 故障 · 1 待确认', 'gray', /待确认/],
    [{state: 'unknown', h_media: 'locked'}, '1 在等 · 0 故障', 'gray', /解锁/],
  ]) {
    const s = {h, id: U.coldCopyState(h), g: {required: false}, local: {required: false}, level: 'green'};
    assert.ok(row(s, 'h').includes(expected));
    const card = detail(s);
    assert.equal(card.tone, tone);
    assert.match(card.text, reason);
  }
  const wechat = {id: 'wechat', h: {state: 'waiting', receipt_status: 'retained_previous', copy_evidence: {state: 'ready'}, count: 120, status_text: '保留上次完整副本'}, g: {required: false}, local: {required: false}, level: 'green'};
  assert.match(row(wechat, 'h'), /1 在等 · 0 故障.*保留上次完整副本，等 G 盘备齐.*120 个受管文件/);
});

test('账本副本按各盘证据计数，待收说明照留，云端核对与实际失败分开', () => {
  const {row, detail} = backupPanel();
  for (const key of ['g','h']) {
    const ledger = copy => row({id: 'ai_usage_ledger', [key]: {state: 'complete', copy_evidence: {state: 'ready'},
      status_text: '使用记录还没收齐', why: '本轮热备正在补收', ...copy}}, key);
    assert.match(ledger(), /1 齐了.*0 故障.*使用记录还没收齐.*本轮热备正在补收/);
    assert.match(ledger({outcome: {state: 'success'}, status_text: '冷备时没确认使用记录收齐'}), /1 齐了.*冷备时没确认/);
    assert.match(ledger({outcome: {state: 'failed'}}), /1 故障.*备份失败/);
    assert.match(ledger({outcome: {state: 'partial_success'}}), /1 故障.*部分成功/);
    assert.match(ledger({copy_evidence: {state: 'gap'}}), /1 故障/);
  }
  const photos = {state: 'partial', sent: 7, total: 7, unconfirmed: 0, failed: 0, copy_evidence: {state: 'unknown', reason: 'inventory_unverified'}};
  const media = {id: 'personal_media', photos, h: {required: false}, g: {required: false}, local: {required: false}};
  assert.match(row(media, 'photos'), /0 故障 · 1 待确认.*副本待确认.*已传 7 \/ 7/);
  assert.match(detail(media).text, /副本待确认/);
  photos.status_text = '仅核对了所选范围，整轮上传待确认';
  assert.match(detail(media).text, /仅核对了所选范围，整轮上传待确认/);
  photos.failed = 1;
  assert.match(row(media, 'photos'), /1 故障.*上传失败/);
});

test('开发配置分开标记包生成与整轮结果，媒体大小区分小计、未记录和重读', () => {
  const vars = {id: 'devconfig', D, stamp: at => U.time(at), viewer: 'public', said: U.esc, offline: () => false, nextAt: new Date(Date.now()+30000).toISOString()};
  const {backupHistory, pointTime} = part('backup/page', 'const backupTime =', 'const RUN_KIND =', '({backupHistory, pointTime})', vars);
  const at = '2026-01-01T08:08:46+08:00', failed = {at, status: 'failed', reason_code: 'backup_io_or_dependency_failure'};
  assert.match(pointTime(at.replace('46+', '38+')), /包生成于 08:08:38/);
  assert.match(backupHistory([failed]), /08:08:46.*整轮失败.*文件读写或依赖出错/);
  assert.match(backupHistory([{...failed, failure_stage: 'package'}]), /打包时出错.*文件读写或依赖出错/);
  assert.match(backupHistory([{...failed, reason_text: '打包时文件被占用'}, {at, status:'complete', package_reused:true}]), /打包时文件被占用.*复用已有包/);
  assert.match(D.backupFailureReason('backup_source_selection_changed_during_collection'), /源文件清单变化/);
  assert.doesNotMatch(U.fieldText(D.backupFailureReason({value: 'new_unknown_error'})), /new_unknown_error/);
  const size = part('backup/page', 'const count =', 'const gap = item', 'mediaSize', vars);
  assert.match(size({count: 3, bytes_count: 2, bytes: 1024}), /已统计 2 \/ 3 件.*小计 1 KB/);
  assert.match(size({count: 3, bytes: null}, {refresh_state: 'read', missing: {bytes: 'not_recorded'}}), /大小记录/);
  assert.ok(window.LiveWait.hasAgainMark(size({count: null, bytes: null})));
  assert.ok(window.LiveWait.hasAgainMark(size({count: 3, missing: {bytes: 'read_failed'}})));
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

test('云盘余量公开备用沿用采样日，跨年和北京时间跨日都写全日期', () => {
  const stamp = part('_lib/live-client', 'const time = (() =>', 'const shortStamp =', 'stamp');
  const balance = part('batch-home', 'const balance = (name, g)', 'const quota = wrapPhrases', 'balance',
    { options: { backup: true, viewer: 'public' }, window: { Live: { stamp } }, homePrivate: () => false,
      homeUnit: String, R: { timed: Boolean }, U: { offlineCardText: () => '没有记录' } });
  for (const [observed_at, text] of [['2025-12-31T15:59:00Z', '2025-12-31 23:59'], ['2025-12-31T16:00:00Z', '2026-01-01 00:00']])
    assert.ok(balance('云盘', { free_bytes: 2 ** 40, observed_at }).includes(text));
  assert.match(balance('云盘'), /没有记录/);
});

test('项目暂停后切回近 30 天或全部不再取到旧标题，也不能让迟到的续页盖回来', () => {
  const row = { title: '过往标题' }, ranged = { changes: { all: row, '30d': row }, artifacts: { all: row } };
  const shown = { changes: row, artifacts: row }, rangeReads = { changes: { sample: row } }, calls = [];
  const noop = () => {};
  const ctx = { shown, ranged, rangeReads, states: new Map(), connections: new Map(), repaints: new Map(),
    restoreDepth: {}, lastOverview: row, changes: row, changeRows: [row], home: row, next: row, visibleChanges: row,
    disconnected: false, changeInput: row, viewer: 'public', renderHead: noop, renderConnection: noop, bar: null,
    renderActive: noop, renderChanges: noop, renderFrozen: d => calls.push(d), renderOverview: noop,
    updateCutoff: noop, $: noop, U: { blockNote: noop } };
  const run = part('projects/page', 'function clearPublished(', 'let activityView;', 'key => { link(key, { phase:"paused", publicPaused:true, meta:{} }); return [lastOverview,changes,changeInput]; }', ctx);
  assert.ok(run('frozen').every(x => x === null));
  assert.deepEqual(calls, [null]);
  assert.ok(Object.values(shown).every(x => !x));
  assert.deepEqual(Object.values(ranged).flatMap(Object.values), []);
  assert.equal(rangeReads.changes.sample, null);
});

test('毛病账完整摘要明确无最长项后，后续缺读也不能复活原链接', () => {
  const readings = new Map(), previous = part('ledger/board', 'function previous(', 'const readingNote =', 'previous', { readings, stamp: Number });
  const old = { title: '旧标题', href: '/live/issue/?id=1' };
  previous('oldest', old, 1);
  const read = s => part('ledger/board', 'if (d.summary && s.oldest', 'const oldestItem =', 'oldest', { readings, previous, s, d: { summary: s, at: 2 } });
  assert.equal(read({ q: 'partial' }), old);
  assert.equal(read({ open: 1, oldest: null }), undefined);
  assert.equal(read({ q: 'partial' }), undefined);
});

test('任务详情首读失败，link 后的 phase 不重挂加载占位，后台重连换出正文', async () => {
  const { harness } = await import('./live-client-harness.mjs');
  for (const status of [502,503]) {
    const { live, calls, env } = harness('task/?id=demo'), timers = [];
    env.setTimeout = (fn, ms) => { if (ms === 2000) timers.push(fn); };
    const el = { dataset: { read: 'idle' }, 'aria-busy': true, children: [], getClientRects: () => [], removeAttribute(name) { delete this[name]; } };
    const done = part('_lib/live-ui', 'function done(animate = true)', 'show(offline()', 'done',
      { el, seen: false, stage: 'wait', born: 0, state: null, retryingRead: () => false, stop() {}, card: null, fog: { remove() {} } });
    const reading = { set(s) { el.dataset.read = s.phase; el['aria-busy'] = true; }, done };
    let body;
    const noop = () => {};
    part('task/page', 'window.Live.watch(`tasks/', '\n  }\n  requestAnimationFrame(() => requestAnimationFrame(() => document.body', '',
      { window: { Live: live }, id: 'demo', reading, document: { body: { classList: { toggle: noop } } },
        offline: false, changed: false, task: null, bar: null, time: noop, valid: noop, stage: {}, viewer: 'public',
        pageOf: noop, olderViewer: 'public', readingNote: noop, protectedField: noop, empty: msg => body = msg, render: d => body = d.name,
        nextReadAt: null, packetAt: null });
    assert.equal(el['aria-busy'], true);
    const first = live.get('tasks/demo');
    calls[0].resolve(Response.json({}, {status})); await first;
    assert.match(body, /自动重连/);
    assert.equal(el['aria-busy'], undefined);
    assert.equal(timers.length, 1);
    timers[0]();
    const next = live.get('tasks/demo');
    calls[1].resolve(Response.json({ viewer: { kind: 'public' }, at: new Date().toISOString(), seq: 1, data: { name: '正文' } }));
    await next;
    assert.equal(body, '正文');
    assert.equal(el['aria-busy'], undefined);
  }
});

test('单卡采时落后只追一次新名单，新名单未到保留其余卡，撤回后不接迟到的旧回包', async () => {
  const home = { chats: { source_at: '2026-12-01T00:00:00Z' }, phone: { at: 10 } };
  const calls = [], result = Promise.withResolvers(), stage = [];
  const Live = { get: (resource, ...args) => { calls.push(resource); return result.promise; }, clock: () => '2026-12-01T00:21:00Z' };
  const chase = part('l1', 'let checkedChats;', 'function newerChatCard(', 'catchUpChats', { window: { Live }, home, pendingChats: null,
    U: { visitorWholeHidden: () => false, chatFields: { hasChatList: () => true } }, viewer: 'public', project: null, timed: Boolean,
    blockAt: d => d.source_at, stageChats: (...args) => stage.push(args), oldReading: () => false, needsRestricted: () => false });
  const meta = { visitorAt: Live.clock(), source: 'net' };
  const first = chase(home, meta);
  await chase(home, meta);
  assert.deepEqual(calls, ['chats']);
  assert.equal(home.phone.at, 10);
  home.chats = { withdrawn: true };
  result.resolve({ meta: { status: 200, viewer: { kind: 'public' } }, data: { board: { as_of: Live.clock() } } });
  await first;
  assert.equal(stage.length, 0);
});
