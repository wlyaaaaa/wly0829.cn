import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const window = {}, document = {documentElement: {childNodes: []}, addEventListener() {}, getElementById: () => null};
const sandbox = {window, document, location: {pathname: '/'}, Node: {TEXT_NODE: 3, ELEMENT_NODE: 1},
  matchMedia: () => ({}), MutationObserver: class {observe() {}}};
vm.runInNewContext(await readFile(new URL('../site-v2/live/_lib/live-wait.js', import.meta.url), 'utf8'), sandbox);
vm.runInNewContext(await readFile(new URL('../site-v2/live/_lib/live-ui.js', import.meta.url), 'utf8'), sandbox);
const U = window.LiveUI;
const plain = html => html.replace(/<[^>]*>/g, '');

test('choice answers copied to AI name the card and the question, so same-titled cards differ', () => {
  const question = {id: 'Q1', text: '寄哪一版？', options: ['甲', '乙']};
  const first = U.choiceText({id: 'pending-a', owner_source_id: 'card-1'}, '准备寄送一份说明', question, '甲');
  const second = U.choiceText({id: 'pending-b', owner_source_id: 'card-2'}, '准备寄送一份说明', {...question, id: 'Q2'}, '甲');
  assert.equal(first, '事项原编号 card-1（准备寄送一份说明），题号 Q1「寄哪一版」，我选：甲。请按编号接着办，要我做什么直接问我。');
  assert.notEqual(first, second);
  assert.match(U.choiceText({id: 'pending-c'}, '没有原编号的卡', question, '乙'), /^实况事项 pending-c（没有原编号的卡），题号 Q1/);
});

test('visitors see plain words where something is still withheld: no lock, no "另有 N 条" summary (new privacy rule 11-24)', () => {
  const pending = {value: null, visibility: 'pending', rewrite: 'pending', hidden_what: '事项内容'};
  assert.equal(U.fieldText(pending, 'public'), '事项内容仅本人可见');
  assert.equal(U.fieldHtml(pending, {name: '待办事项', place: 'title', kind: 'public'}), '事项内容仅本人可见');
  assert.equal(plain(U.fieldHtml(pending, {name: '这件事的内容', kind: 'public'})), '事项内容仅本人可见');
  assert.equal(U.fieldHtml({visibility: 'owner'}, {name: '待办事项', place: 'title', kind: 'public'}), '标题仅本人可见');
  assert.equal(plain(U.fieldHtml({value: null, visibility: 'owner', hidden_what: '对话标题'}, {kind: 'public'})), '对话标题仅本人可见');
  const tag = U.fieldHtml({value: null, visibility: 'owner', hidden_what: '对话标题'}, {kind: 'public'});
  assert.doesNotMatch(tag, /🔒/);
  assert.match(tag, /<button type="button" class="trust-note live-mark live-mark--rewritten"[^>]*data-trust-view="private"><span class="live-mark__label">对话标题仅本人可见<\/span><\/button>/);
  assert.equal(U.privateSummary(3, {unit: '项', what: '记录'}), '');
  assert.equal(U.hiddenMore(3, '项', '记录'), '');
  assert.equal(U.fieldHtml('来电号码：可信设备可见', {place: 'label', kind: 'public'}), '来电号码仅本人可见');
  // 一大块：原位一句普通字“这里是……，所以不予展示”
  const block = {value: null, visibility: 'owner', hidden_block: '这份材料的正文（8 页）'};
  assert.equal(plain(U.fieldHtml(block, {kind: 'public'})), '这里是这份材料的正文（8 页），所以不予展示');
  assert.equal(U.fieldText(block, 'public'), '这里是这份材料的正文（8 页），所以不予展示');
});

test('the owner version marks what visitors cannot see with the shared "访客看不到" tag', () => {
  assert.match(plain(U.visitorHiddenTag('这批文件的文件名', '量大', 'owner')), /^访客看不到$/);
  assert.match(U.visitorHiddenTag('这批文件的文件名', '量大', 'owner'), /访客版看不到这批文件的文件名。原因：量大。/);
  assert.equal(U.visitorHiddenTag('这批文件的文件名', '量大', 'public'), '');
  assert.match(plain(U.visitorHiddenMark({content_locked: true}, '这场对话', 'owner')), /^访客看不到$/);
});

test('the owner version shows the original words with no lock, and marks owner-only fields once with the shared tag (M1790)', () => {
  // 本人 12-05：访客那边少了什么，本人版原位挂“访客看不到”，由共用的字段渲染一处管；页面自己已挂过签的传 tag: false。
  assert.equal(plain(U.fieldHtml({text: '原文在这里', visibility: 'owner'}, {name: '事项', kind: 'owner'})), '原文在这里 访客看不到');
  assert.equal(U.fieldHtml({text: '原文在这里', visibility: 'owner'}, {name: '事项', kind: 'owner', tag: false}), '原文在这里');
  assert.equal(U.fieldText({text: '原文在这里', visibility: 'pending', rewrite: 'pending'}, 'owner'), '原文在这里');
  assert.equal(U.visibilityNote({visibility: 'owner'}, 'owner', '事项'), '');
  assert.doesNotMatch(U.fieldHtml({value: null, visibility: 'pending', rewrite: 'pending'}, {name: '这件事的内容', kind: 'owner'}), /仅本人可见|仅你可见|🔒/);
});

test('a batch write-back lists every failed card with its own reason and counts unconfirmed ones apart', async () => {
  // 假设的写回返回：applyOwnerItems([一件]) → { saved: [id], pending: 0|1, unconfirmed: 0|1, message }
  const replies = {
    a: {saved: ['a'], pending: 0, unconfirmed: 0},
    b: {saved: [], pending: 0, unconfirmed: 1, message: '还没收到结果，请重读这件事。'},
    c: {saved: [], pending: 0, unconfirmed: 0, message: '这条事项已经变化，请刷新后再处理。'},
    d: {saved: [], pending: 0, unconfirmed: 0, message: '这条事项不能这样处理，请刷新页面。'},
  };
  const calls = [];
  const live = {async applyOwnerItems(items, action) { calls.push([items.map(i => i.id), action]); return replies[items[0].id]; }};
  const cards = ['a', 'b', 'c', 'd'].map(id => ({id, text: `合成事项${id}`}));
  const result = await U.writeItems(live, cards, 'ack');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [[['a'], 'ack'], [['b'], 'ack'], [['c'], 'ack'], [['d'], 'ack']]);
  assert.deepEqual([[...result.saved], result.pending, result.unconfirmed, result.failed.length], [['a'], 0, 1, 2]);
  assert.equal(result.text('已生效'), '已生效 1 件。\n还没确认 1 件，再点一次可继续核对。\n'
    + '没生效 2 件：「合成事项c」：这条事项已经变化，请刷新后再处理；「合成事项d」：这条事项不能这样处理，请刷新页面。');
});

const liveScript = path => readFile(new URL('../site-v2/live/' + path + '.js', import.meta.url), 'utf8');
for (const script of ['project/additions', 'project/precise-projects']) vm.runInNewContext(await liveScript(script), sandbox);
const A = window.ProjectAdditions;

test('正常轮询不会把空值变成读失败，只有重试用倒数', () => {
  const state = { nextAt: new Date(Date.now() + 50000).toISOString(), readFailed: false, meta: {status: 200} };
  for (const text of ['', '默认目录下没有独立加密文件', '已停用', '暂无版本记录', '仅本人可见', '本轮未触发挪窗']) {
    assert.equal(window.LiveWait.hasAgainMark(A.missing(text, state)), false);
  }
  for (const reason of ['0 次', '本机文件仅本人可见', '未安装']) {
    assert.equal(U.waitMissing(state.nextAt, reason, false), reason);
    assert.equal(U.waitMissingHtml(state.nextAt, reason, false), reason);
  }
  for (const key of ['readFailed', 'again']) assert.ok(window.LiveWait.hasAgainMark(A.missing('读取来源超时', {...state, [key]: true})));
});

function renderProject(id, viewer, metrics, failed = false) {
  const timeline = {}, graph = () => ({ el: {classList: {toggle() {}}}, head: {}, cut: {}, explain: {},
    viz: {dataset: {}, toggleAttribute() {}, querySelector: () => timeline} });
  const old = U.html;
  U.html = (el, html) => { el.html = html; };
  A.setMainRead({ nextAt: new Date(Date.now() + 50000).toISOString(), readFailed: failed });
  try {
    const blocks = window.ProjectPages[id].board({sections: [{metrics}]}, viewer, graph, {dataset: {}},
      {dayStamp: String, route: String, records: String, arts: {items: []}, changeLog: {items: []}});
    return blocks[0].viz.html + (timeline.html || '');
  } finally { U.html = old; A.setMainRead(null); }
}

test('保险箱按实际回包区分两版可见、受限、真失败、过时与文件存在', () => {
  const file = {id: 'local_file', value: {exists: false, bytes: null, text: '不在'}, q: 'ok'};
  const modified = {id: 'modified', value: null, q: 'unknown'};
  const key = {id: 'key_backup', value: {versions: 8, changed: '12-24'}};
  const vault = (mode, a, b, failed) => renderProject('vault-tool', mode, [a, b, key], failed);
  for (const mode of ['owner', 'public']) {
    const html = vault(mode, file, modified);
    assert.match(html, /默认目录下没有独立加密文件/);
    const image = {...file, value: {kind: 'image', exists: true, bytes: 97749, standalone: file.value}};
    const current = plain(vault(mode, image, {...modified, value: '12-24', q: 'ok'}));
    assert.match(current, /本机加密图片在 · 95.5 KB图片最后改动 12-24/);
    assert.match(current, /没有另存独立加密文件/);
    const missing = plain(vault(mode, {...file, value: {...file.value, kind: 'image', standalone: {exists: true, bytes: 1024}}}, modified));
    assert.match(missing, /未找到加密图片.*另有独立加密文件 · 1 KB/s);
    assert.doesNotMatch(missing, /保险箱存在图片里/);
    assert.match(plain(html), /Key 仓密钥备份存了 8 版 · 最后入库 12-24/);
    assert.doesNotMatch(html, /待补读数|没读到|再读|\u2063/);
    assert.equal(U.projectHeadline({id: 'vault-tool', headline: file}, mode).text, '未找到本机文件');
  }
  const hidden = [file, modified].map(m => ({...m, value: null, visibility: 'owner'}));
  const html = vault('public', ...hidden);
  assert.equal(plain(html).match(/仅本人可见/g).length, 2);
  assert.doesNotMatch(html, /文件不在|待补读数|\u2063/);
  const failed = vault('owner', {...file, q: 'unknown', value: null, gap: '读取来源超时'}, modified, true);
  assert.match(failed, /读取来源超时/);
  assert.ok(window.LiveWait.hasAgainMark(failed));
  assert.doesNotMatch(failed, /未找到|文件不在/);
  assert.match(vault('owner', {...file, q: 'stale'}, modified), /过期/);
  const present = vault('owner', {...file, value: {exists: true, bytes: 1024}}, {...modified, q: 'ok', value: '12-26'});
  assert.match(plain(present), /在 · 1 KB最后改动 12-26/);
});

test('Key 的图片数来自当前快照，第五版只显示历史日期', () => {
  const metrics = dates => [{id: 'archived_file', value: {count: 1}}, {id: 'versions', value: dates.length},
    {id: 'archive_history', value: {dates}}, {id: 'remote_match', value: {state: 'match'}}];
  const text = plain(renderProject('key', 'owner', metrics(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])));
  assert.match(text, /1 张当前加密图片/);
  assert.match(text, /第 5 版e/);
  assert.doesNotMatch(text, /三张/);
  assert.match(renderProject('key', 'owner', metrics([])), /暂无版本记录/);
});

test('手机系统限额区分超额、部分时段和账期用量缺失', async () => {
  const source = await liveScript('phone/page');
  const limit = vm.runInNewContext(source.slice(source.indexOf('  function trafficLimit('), source.indexOf('  const temperature =')) + '\ntrafficLimit',
    {formattedHtml: (_, text) => text, bytes: U.trafficBytes, sp: String, fh: String});
  const row = {sim: 'sim1', limit: 4096, remaining: 0, kind: 'android_system_limit', exceeded_bytes: 1024};
  assert.match(limit(row), /系统流量限额 4 KB · 已超额 1 KB/);
  assert.match(limit({...row, q: 'partial', exceeded_bytes: 0, remaining: 2048}), /最多还剩 2 KB/);
  const unknown = limit({...row, q: 'unknown', gap: '未读到本账期系统限额用量'});
  assert.match(unknown, /未读到本账期系统限额用量/);
  assert.doesNotMatch(unknown, /超额|还剩|上限/);
  assert.doesNotMatch(limit({...row, q: 'unknown', gap: '账期用量未读全，剩余数只是上限'}), /超额|还剩|上限/);
});

test('副本按任务读数识别停用、正在跑、未排期、过期和漏字段', async () => {
  const source = await liveScript('project/backup-and-launcher');
  const common = vm.runInNewContext(source.slice(source.indexOf('  function common('), source.indexOf('  function diskCopy(')) + '\ncommon',
    {window, esc: String, dated: (_, s) => s});
  const next = (g, tasks = []) => common({}, null, {dataset: {}}, {route: String, additions: {
    backups: {sets: [{id: 'demo', g}]}, tasks: {items: tasks},
  }}).next('demo', 'g');
  assert.equal(next({enabled: false, task_state: 'disabled'}), '已停用');
  assert.equal(next({enabled: true, task_state: 'running'}), '本轮进行中');
  assert.equal(next({enabled: true, next_run_at: null}), '待排下次');
  assert.match(next({enabled: true}), /未提供下次排程/);
  assert.match(next({enabled: true, q: 'stale', next_run_at: null}), /过期/);
  assert.match(next({task_id: 'id'}, [{id: 'id', scheduler_readable: false}]), /未能读取备份排程/);
  assert.match(next({task_id: 'id'}, [{id: 'id', next_at: '2080-01-01'}]), /2080-01-01/);
});

test('中文速记员两版区分运行时显卡冲突缺数、实测零次和按需待机', async () => {
  const page = { ProjectAdditions: A, LiveUI: { ...U, html(el, text) { el.text = text; } } };
  vm.runInNewContext(await liveScript('project/equipment'), {window: page, document: {body: {dataset: {}}},
    location: {search: '?id=chineseasr'}, URLSearchParams});
  const graph = key => ({key, head: {classList: {add() {}}}, viz: {}, cut: {}, explain: {}});
  for (const viewer of ['owner', 'public']) {
    const ready = value => {
      const data = {sections: [{metrics: [{id: 'file_service', value}]}]};
      return plain(page.ProjectPages.chineseasr.board(data, viewer, graph, {dataset: {}}, {route: String})[0].viz.text);
    };
    for (const file of [{status: 'ok'}, {status: 'ok', gpu_conflict_count: null}])
      assert.ok(ready(file).includes('显卡冲突 ' + A.missing()));
    assert.match(ready({status: 'ok', gpu_conflict_count: 0}), /显卡冲突 0/);
    assert.doesNotMatch(ready({status: 'on_demand', gpu_conflict_count: 0, busy: false, queue_length: 0}), /显卡冲突|排队|正在处理/);
  }
});

test('配置包完成时间只在采集回执与包一致时用于整卡', async () => {
  const page = { ProjectAdditions: A, LiveUI: { ...U, html(el, text) { el.text = text; } } };
  vm.runInNewContext(await liveScript('project/backup-and-launcher'), {window: page});
  const completed = '2026-12-27T05:34:46.189+08:00', captured = '2026-12-26T21:34:51.052Z', later = '2026-12-28T05:34:51+08:00';
  const stamp = s => new Date(Date.parse(s) + 8 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
  const graph = key => ({key, viz: {querySelectorAll: () => []}, cut: {}, explain: {}});
  function render(at, filesAt = completed, warnings = 2) {
    const metrics = [{id: 'config_completed', value: completed}, {id: 'files', value: 2, at: filesAt},
      {id: 'capture_boundary', at, value: {changed_after_capture_count: 4, skipped_file_count: 1, warning_count: warnings}}];
    const [card] = page.ProjectPages['devconfig-backup'].board({sections: [{metrics}]}, 'public', graph, {dataset: {}}, {route: String, stamp, additions: {}});
    return plain(card.viz.text) + card.cut.text;
  }
  for (const text of [render(null), render(later, completed, 0), render(captured, later), render('2026-12-26T22:34:51Z'), render('2026-12-26T21:34:40Z')]) {
    assert.doesNotMatch(text, /这包|截至/);
    assert.match(text, /最新一包 2026年12月27日 05:34.*采完又变化4 个/s);
  }
  assert.match(render(null), /未提供采集时刻 · 有文件跳过 · 2 条文件警告/);
  assert.match(render(later, completed, 0), /采集与恢复的边界 · 2026年12月28日 05:34 · 有文件跳过/);
  assert.match(render(captured, later), /包里实际文件2 个2026年12月28日 05:34/);
  for (const at of [completed, captured]) assert.match(render(at), /这包有文件跳过.*截至 2026年12月27日 05:34$/s);
  assert.doesNotMatch(render(captured), /采集与恢复的边界 ·/);
  assert.match(render('2026-12-26T21:37:51Z'), /截至 2026年12月27日 05:37$/);
});

test('零毫秒和分段耗时没采全分开显示', async () => {
  const source = await liveScript('project/pc-panel-hub');
  const timing = vm.runInNewContext(source.slice(source.indexOf('function timing('), source.indexOf('function screen(')) + '\ntiming', {window, esc: String});
  const times = new Map(['fetch_ms', 'render_ms', 'send_ms', 'sleep_ms', 'elapsed_ms'].map(k => [k, {value: 0}]));
  assert.match(timing(times), /用时 0 毫秒/);
  times.delete('fetch_ms');
  assert.match(timing(times), /缺少有效的分段耗时/);
});

test('只在真实缺读时保留该字段的重读时间，不用主页面的轮询时间', () => {
  const at = new Date(Date.now() + 45000).toISOString();
  A.setMainRead({readFailed: false, nextAt: at});
  try {
    assert.equal(A.readingGap({q: 'ok'}, '交付记录'), '');
    assert.equal(A.readingGap({q: 'stale'}, '交付记录'), '交付记录的读数已过期');
    const failure = A.readingGap({read_error: 'source_timeout', gap: '读取来源超时', nextAt: at}, '交付记录');
    assert.match(failure, /读取来源超时/);
    assert.ok(window.LiveWait.hasAgainMark(failure));
  } finally { A.setMainRead(null); }
});
