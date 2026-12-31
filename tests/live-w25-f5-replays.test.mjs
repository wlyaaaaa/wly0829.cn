import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext as run } from 'node:vm';
import { harness, src } from './live-client-harness.mjs';

const take = (s, start, end) => {
  const i = s.indexOf(start), j = s.indexOf(end, i + 1);
  assert.ok(i >= 0 && j > i, start);
  return s.slice(i, j);
};
const ui = src('_lib/live-ui'), client = src('_lib/live-client'), project = src('project/page');
const chats = src('chats/page'), home = src('l1'), ledger = src('ledger/board');
const noop = () => {}, same = x => x, flush = () => new Promise(setImmediate);
const ctx = { window: {}, document: { documentElement: { childNodes: [] }, addEventListener: noop, getElementById: noop },
  location: { pathname: '/' }, Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 }, matchMedia: () => ({}), MutationObserver: class { observe() {} } };
run(src('_lib/live-wait'), ctx);
run(ui, ctx);
const U = ctx.window.LiveUI;

test('有动作的成品照样说清预览范围，访客只得对外说明和获准的操作', () => {
  const open_note = '本地预览，线上尚未切换', title = '示例手册';
  const data = { title, recent_title: title, recent_detail: '点开可查看 23 类任务', open_note };
  function render(projectViewer, custom, row) {
    const make = run(take(project, 'function artifactRow(', 'function extraArtifactRows') + 'artifactRow', {
      U, window: { ProjectAdditions: { artifactName: same } }, id: 'example', projectViewer, proj: {}, custom,
      sp: U.sp, esc: U.esc, route: same, restricted: U.privateField, marker: noop, metricText: same, historyStamp: noop,
      artifactVersion: null, keepWords: same, dayStamp: noop, pcActions: (_, [a]) => '<button>' + a.label + '</button>' });
    return make(row, 1).html;
  }
  for (const custom of [{}, { artifactCompactRow: true }, { artifactTitles: true, headingIcon: noop }]) {
    const owner = render('owner', custom, { ...data, open: { target: 'preview', item_id: 'x', label: '读预览' } });
    assert.match(owner, /<p[^>]*>本地预览，线上尚未切换<\/p>/);
    assert.match(owner, /<button>读预览/);
    assert.doesNotMatch(owner, /正文仅本人可见/);
    const guest = render('public', custom, { ...data, open: { guard: 'owner', label: '在电脑上打开' } });
    assert.match(guest, /<button>在电脑上打开/);
    assert.match(guest, /本地预览，线上尚未切换/);
    assert.doesNotMatch(guest, /读预览|href=/);
    assert.doesNotMatch(render('public', custom, { ...data, open_note: { text: '不公开的说明', visibility: 'owner' } }), /不公开的说明/);
    for (const hidden of [{ open_note: '这里是这份材料的正文（8 页），所以不予展示。' },
      { open_note: '访客只能查看成品记录', visitor_labels: { open: 'hidden' } }]) {
      const row = { ...data, ...hidden, open: { target: 'document', item_id: 'x', label: '打开正文' } };
      const mine = render('owner', custom, row);
      assert.match(mine, /<button>打开正文<\/button>.*正文仅本人可见/);
      assert.ok(!mine.replace(/<[^>]*>/g, '').includes(hidden.open_note));
      const visitor = render('public', custom, { ...row, web_open: { href: '/preview/' } });
      assert.ok(visitor.includes(hidden.open_note));
      assert.doesNotMatch(visitor, /href=|<button|打开正文/);
      assert.doesNotMatch(render('public', custom, { ...row, open: { guard: 'owner' } }), /<button|href=/);
    }
  }
});

test('跨项目清单同名成品合并时，每次预览和正文限制跟随各自的按钮', () => {
  const draw = run(take(src('projects/page'), 'function drawRecentArtifacts(', 'const range = recent?.range') +
    'return cards[0].html; } drawRecentArtifacts', {
    U: { ...U, actions: (_, [a]) => `<button>${a.label}</button>` }, route: same, esc: U.esc, keepRosterUnits: same,
    projectTag: noop, miniPic: noop, reveals: { artifacts: new Map() }, stamp: same, states: new Map() });
  const preview = { recent_title: '示例手册', project: { id: 'demo' }, open_note: '本地预览，线上尚未切换',
    open: { target: 'preview', item_id: 'a', label: '读预览' } };
  const body = { ...preview, open_note: '这里是正文，所以不予展示', open: { ...preview.open, item_id: 'b', label: '打开正文' } };
  for (const items of [[preview], [preview, body]]) {
    const mine = draw({ items }, null, same, 'owner');
    assert.match(mine, /本地预览，线上尚未切换/);
    const visible = mine.replace(/<[^>]*>/g, '');
    assert.ok(visible.includes('正文仅本人可见') === items.includes(body));
    assert.doesNotMatch(visible, /所以不予展示/);
    const guest = draw({ items }, null, same, 'public');
    assert.match(guest, /读预览/);
    assert.match(guest, /本地预览，线上尚未切换/);
    assert.doesNotMatch(guest, /打开正文/);
    if (items.length > 1) assert.match(guest, /所以不予展示/);
  }
});

test('全部的第一页即说明留存范围，只有日期的记录和检查时间按北京零点比较', () => {
  const notes = take(project, "const scope = artifactRange !== 'all'", 'if (pageSize) b.preview');
  const note = run(notes + 'note', { U, projectViewer: 'public', artifactRange: 'all', custom: { artifactTitles: true, artifactNote: '设备说明' },
    arts: { next: 5, text: '只列近 30 天的成品，最多 500 份。' }, artifactVersion: null, cutoff: null, total: null });
  assert.match(note, /近 30 天.*500 份.*设备说明/);
  assert.equal(note.match(/500 份/g).length, 1);
  const { artifactAt, artifactTime } = run(take(project, 'const artifactTime =', 'function defaultArtifactRange') + '({artifactAt,artifactTime})');
  const start = Date.parse('2026-12-20T12:00:00+08:00');
  assert.ok(artifactAt({ at: '2026-12-20' }) < start && artifactTime('2026-12-20') < start);
  assert.ok(artifactAt({ at: '2026-12-20T12:01:00+08:00' }) > start);
});

test('项目有改动而主仓为零时，两项分开说明', () => {
  const note = run(take(project, 'const impactNote =', '// 读数条已画') + 'impactNote', {
    id: 'example', d: { changes7: 0, changes7_missing_note: 0, changed: { at: '2026-12-25' } },
    window: { ProjectAdditions: { personalDetail: () => false } } });
  assert.match(note, /主仓库.*配套库/);
});

test('首页旧手机统计跨北京零点，亮屏和流量各看自己的日期', () => {
  const now = Date.parse('2026-12-27T16:01:00Z'), at = '2026-12-27T23:57:00+08:00';
  const prevLive = ctx.window.Live;
  ctx.window.Live = { clock: () => now };
  try {
    const label = run(take(home, 'const day = value =>', ';') + ';' + take(home, 'const dayLabel = (row', 'const screenLabel') + 'dayLabel',
      { U, lastState: { now: at, offline: true }, Date: class extends Date { static now() { return now; } } });
    assert.equal(label({ at }).trim(), '12-27');
    assert.equal(label({ period_date: '2026-12-27', at: new Date(now).toISOString() }).trim(), '12-27');
    assert.equal(label({ at: new Date(now).toISOString() }), '今天');
  } finally {
    ctx.window.Live = prevLive;
  }
});
test('跨日回调不会重画已撤回的手机卡或访客不可见的整卡', () => {
  const day = take(home, 'U.onBeijingDayChange(() =>', 'function renderPhone(');
  const drawn = [];
  for (const viewer of ['owner', 'public']) for (const phone of [{ withdrawn: true }, { visibility: 'owner' }, {}]) {
    run(day, { U: { ...U, onBeijingDayChange: f => f(), anchor: f => f() }, viewer, home: { phone }, lastState: {},
      hasCardData: () => true, renderPhone: p => drawn.push([viewer, p]) });
  }
  assert.deepEqual(drawn, [['owner', { visibility: 'owner' }], ['owner', {}], ['public', {}]]);
});
test('近七天成品未读全仍能点，区分真零和已知下限', () => {
  const artifacts = { parentElement: { style: {} } };
  const paint = run(take(home, 'const isLower =', 'const quantity =') + take(home, 'function projectExtraLinks', 'const KIND =') +
    'projectExtraLinks', { parts: { projects: { artifacts, unpushed: {} } }, keepWord: same, route: same,
      wrapPhrases: a => a.join(' '), paintHTML: (el, html) => el.html = html });
  for (const [q, count_7d, expected] of [['partial', 0, /没读全/], ['partial', 3, /至少 3 件/], ['ok', 0, /7 天 0 件/]]) {
    paint({ recent_artifacts: { q, count_7d, href: '/live/projects/#recent-artifacts' } });
    assert.equal(artifacts.hidden, false);
    assert.match(artifacts.html, expected);
  }
});

test('重试转为永久失败或视图过期后撤掉补读提示', async () => {
  for (const invalidate of [false, true]) {
    const notes = [], meta = { viewer: { kind: 'owner' } };
    let held, valid = true, reads = 0;
    const { promise: again, resolve } = Promise.withResolvers();
    const refresh = U.refreshList(() => ++reads === 1 ? { again }
      : { readFailed: true }, d => held = d, () => held, undefined, () => valid, text => notes.push(text));
    refresh({ items: [1, 2] }, meta);
    const reading = refresh({ items: [3], next: 1 }, meta);
    await flush();
    valid = !invalidate; resolve();
    await reading;
    assert.match(notes[0], /补读/);
    assert.equal(notes.at(-1), '');
    assert.deepEqual(held.items, [1, 2]);
  }
});

test('帮手从在做变重连，再恢复。名单不完整时不从部分行推全数', () => {
  const reason = run(take(chats, 'function listedRunning', 'function statusReason(') + 'reasonParts', {
    U: { chatFields: { statusReasonText: c => c.status_reason } }, statusKind: r => r.status_kind, boardOf: noop,
    boardVisitorAt: noop, rowState: noop, esc: same, viewer: 'owner' });
  const c = { status_reason: '帮手在做 1 个', helpers: { items: [{ status_kind: 'reconnecting' }] } };
  assert.equal(reason(c).join(), '1 个帮手在重连');
  c.status_reason = '2 个帮手在重连';
  c.helpers.items[0].status_kind = 'running';
  assert.equal(reason(c).join(), '帮手在做 1 个');
  c.status_reason = '帮手在做 1 个 · 1 个帮手在重连';
  c.helpers.items.push({ status_kind: 'running' });
  assert.equal(reason(c).join(), '帮手在做 2 个');
  c.helpers.q = 'partial';
  assert.equal(reason(c).join(), c.status_reason);
  c.helpers.q = 'ok'; c.helpers.total = 3;
  assert.equal(reason(c).join(), c.status_reason);
});

test('已读到底时后台重取不露下一页，准备中的回包不重置下次点击的游标', async () => {
  const archive = { items: [{ id: 1 }], next: null, cursors: new Set([1]) }, first = { next: 2 };
  const jobs = [], env = { viewer: 'owner', archive, archivedOf: () => first, hasChatColumn: () => true, $: noop,
    U: { waitBusy: noop, isBusy: noop }, ARCHIVED_DAYS: 7,
    window: { Live: { get: (_, q) => new Promise(resolve => jobs.push({ resolve, cursor: q.cursor })) } } };
  run(take(chats, 'function nextArchived(', 'function drawBoard') + take(chats, 'function refreshArchive()', 'function clearBoards('), env);
  env.refreshArchive();
  assert.equal(jobs[0].cursor, 2);
  assert.equal(env.nextArchived(first), null);
  jobs.shift().resolve({ warming: true }); await flush();
  assert.equal(archive.rebuild, 0);
  archive.items = [{ id: 1 }, { id: 2 }, { id: 3 }]; archive.next = 3;
  const read = env.readArchived();
  assert.equal(jobs[0].cursor, 3);
  jobs.shift().resolve({ warming: true }); await read;
});

test('账本不拿编号拼链接，第 50 行被推到下一页时先补页再回位', async () => {
  const T = run(src('_lib/live-tape') + '\nwindow.LiveTape', { window: { LiveUI: U }, location: { search: '' }, URLSearchParams });
  const env = { view: 'closed', viewer: 'public', list: same, known: Number.isFinite, distinguish: () => it => it.title, finalOf: () => 'fixed',
    settledLabel: () => '已办成', groupOf: noop, nextOf: noop, TONE: {}, titleMark: () => '', VIEW: {}, U, T, stamp: T.stamp, state: null,
    esc: U.esc, int: String, link: (href, text) => href ? '<a href="' + href + '">' + text + '</a>' : text, moreButton: noop,
    field: 'items', restoreY: 10, readingRow: { id: '50' }, returnDepth: 50, depth: 50 };
  run(take(ledger, 'const readingAt =', 'const asOf =') + take(ledger, 'function viewList(d)', 'let drawn') +
    take(ledger, 'function needsPage(d)', 'function show(next)'), env);
  const d = { items: [{ id: 'x', title: '受限原题', restricted: true }, { id: 'y', title: '可看', href: '/live/issue/?id=y' }] };
  const html = env.viewList(d);
  assert.match(html, /仅本人可见/); assert.doesNotMatch(html, /受限原题|issue\/\?id=x/); assert.match(html, /issue\/\?id=y/);
  d.items = Array.from({ length: 50 }, (_, i) => ({ id: String(i) })); d.next = 50;
  assert.equal(env.needsPage(d), true);
  const meta = { viewer: { kind: 'public' }, status: 200 }, queries = [];
  Object.assign(env, { failed: false, query: { view: 'closed' }, reading: {}, beginReading: () => env.reading,
    endReading: noop, remember: noop, narrowed: () => false, window: { scrollY: 100 }, show: s => env.restored = s.data,
    Live: { async get(_, q) {
      queries.push(q.cursor);
      return { data: { at: at(1), view: 'closed', items: [{ id: '50' }], next: 100 }, meta };
    } } });
  run(take(ledger, 'const cutoff = s =>', '// 新批有收紧标记') + take(ledger, 'function sameBatch(', 'function onState('), env);
  await env.extend({ data: { ...d, view: 'closed', at: at(1) }, meta });
  assert.deepEqual(queries, [50]);
  assert.equal(env.restored.items[50].id, '50');
  env.depth = 50;
  d.items.push({ id: '50' });
  assert.equal(env.needsPage(d), false);
  d.items.shift();
  assert.equal(env.needsPage(d), false);
});

test('手册重复点同一章仍能回到该章，只后退一次就能到前一章', () => {
  const guide = readFileSync(new URL('../site-v2/first-layer/guides-page/guides.js', import.meta.url), 'utf8');
  const location = { hash: '#first' }, back = [], calls = [], env = { controller: null, location, highlight: noop,
    chapters: { addEventListener: (_, fn) => env.click = fn }, target: hash => ({ scrollIntoView: () => calls.push(hash) }),
    history: { pushState(_, __, hash) { back.push(location.hash); location.hash = hash; } } };
  run(take(guide, 'function setChapter(', 'const escapeAttr') + take(guide, "chapters.addEventListener('click'", 'function filterBy'), env);
  for (let i = 0; i < 2; i++) env.click({ preventDefault: noop, target: { closest: () => ({ hash: '#second' }) } });
  assert.equal(back.pop(), '#first');
  assert.deepEqual(calls, ['#second', '#second']);
});

const at = n => '2026-12-27T00:' + String(n).padStart(2, '0') + ':00+08:00';
const instrumented = client.replace('window.Live = {', `window.Live = {
  entry, emit, olderPacket, savedTime, acceptVisibility,
  backup(file) { fallbackFile = file; },
  previous(e, row) { previousViewer = e.viewer; e.previous = row; setPreviousAt(row.sampleAt); },
  finish(e) {
    e.readId = 1; e.data = {}; e.at = new Date().toISOString();
    keepReading(e, {kind: 'owner', device: 'ok'});
  },`);
test('分类与单套备份换参数后比较本行采时，A 的 27 分不挡 B 的 25 分', () => {
  for (const [route, path, rows] of [['automation/category/?type=b', 'automation', 'categories'], ['backup/?id=b', 'backups', 'sets']]) {
    const { live } = harness(route, false, instrumented);
    const row = (id, n) => ({ id, at: at(n), last_result: { at: at(n) } });
    const held = { path, resource: path, at: at(27), sampleAt: at(27), data: { [rows]: [row('a', 27), row('b', 21)] } };
    assert.equal(Date.parse(live.savedTime(held)), Date.parse(at(21)));
    for (const n of [20, 25]) assert.equal(live.olderPacket(held, { at: at(n), data: { [rows]: [row('b', n)] } }), n < 21);
  }
});

test('总览先恢复不回滚详情，旧备用不能恢复已撤修订', async () => {
  const { live, calls } = harness('computer/', false, instrumented);
  const viewer = { kind: 'public', device: 'none' }, seen = [], path = 'computer/apps';
  const block = n => ({ at: at(n), now: at(n), viewer, seq: n, rev: String(n), data: { at: at(n), n } });
  const main = live.entry('computer'), detail = live.entry(path);
  live.watch('computer', null, {});
  live.watch(path, null, { data: d => seen.push(d?.n) });
  for (const call of calls.splice(0)) call.resolve(Response.json(block(1)));
  await flush();
  live.backup({ last: 'two', resources: { computer: block(2), [path]: block(2) } });
  live.emit(main);
  const reconnect = live.refreshPath('computer');
  calls.shift().resolve(Response.json(block(3))); await reconnect;
  for (const response of [new Response(null, { status: 304 }), Response.json(block(1))]) {
    const check = live.refreshPath(path);
    calls.shift().resolve(response); await check;
  }
  assert.equal(detail.data.n, 1);
  const read = live.refreshPath(path);
  calls.shift().resolve(Response.json(block(3))); await read;
  assert.deepEqual(seen, [1, 2, 3]);
  const revoke = live.refreshPath(path);
  calls.shift().resolve(Response.json({ error: 'live_publication_revoked' }, { status: 503 })); await revoke;
  assert.equal(seen.at(-1), undefined);
  assert.equal(detail.data, null);
  const rev = c => ({ visibility_revision: c.repeat(64), data: {} });
  assert.ok(live.acceptVisibility(rev('a'), 10)); assert.ok(live.acceptVisibility(rev('b'), 11));
  assert.equal(live.acceptVisibility(rev('a'), 12), false);
  assert.ok(live.acceptVisibility(rev('a'), 13, null, true));
});

test('缓存原采时和 30 秒提醒随主读数、分块依次交接', () => {
  const { live, env } = harness('', true, instrumented);
  env.Event = Event; env.document.documentElement = { classList: { toggle: noop } }; env.window.dispatchEvent = noop;
  const main = live.entry('home'), sub = live.entry('tasks', { scope: 'scheduled' });
  const row = { at: at(29), sampleAt: at(22), path: sub.path, data: { n: 1 } };
  main.listeners.add({ callbacks: {} }); sub.listeners.add({ callbacks: {} });
  live.previous(main, { ...row, path: 'home' }); live.previous(sub, row);
  assert.equal(live.emit(sub).readingAt, at(22));
  const view = { window: { Live: live }, at: { classList: { toggle: noop }, setAttribute: (_, text) => view.text = text },
    date: U.date, time: U.time, CONN_ICON: '', esc: same, html: noop, pendingLabel: '', busy: false, paused: false, disconnected: false,
    setTimeout(fn, delay) { view.alarm = fn; assert.equal(delay, 30000); return 1; }, clearTimeout: noop, updatePending: () => view.show('新数') };
  run(take(ui, 'let previewTimer', "window.addEventListener('live-previous'") + 'this.show = show', view);
  view.show(''); view.alarm(); assert.match(view.text, /还没等到新数/);
  live.finish(main); view.show('新数'); assert.match(view.text, /新数.*部分读数还没更新/);
  live.finish(sub); view.show('新数'); assert.equal(view.text, '新数');
});
