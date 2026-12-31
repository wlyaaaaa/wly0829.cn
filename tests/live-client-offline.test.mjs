import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import edge from './cloudflare-edge-loader.mjs';
const source = readFileSync(new URL('../site-v2/live/_lib/live-client.js', import.meta.url), 'utf8');
const directory = 'https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com/live/v1/visitor-content/index.json';

test('online directory and group references keep each route’s original approval through confirmation', async () => {
  const {harness} = await import('./live-client-harness.mjs');
  const now = Date.parse('2026-11-17T12:31:00Z'), at = '2026-11-17T12:30:00Z';
  const id = '1'.repeat(32), file = 'a'.repeat(64), rules = 'b'.repeat(64), policy = 'policy-11';
  const headers = {Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store'};
  const packet = {v: 1, seq: 1, at, viewer: {kind: 'public', device: 'none'}, link: {state: 'online'}};
  for (const group of [false, true]) {
    const path = group ? 'home?view=header' : 'backups';
    const read = async (approved, confirmed = approved, slow = false) => {
      const {live, env} = harness(group ? 'items/' : 'backups/', false, source, 'wly0829.cn');
      let bodies = 0;
      env.setTimeout = (fn, ms) => { if (ms === 16) queueMicrotask(fn); return 1; };
      env.fetch = async url => {
        const stamp = bodies ? confirmed : approved;
        if (url === directory) return Response.json({v: 1, policy, rules, direct_read: true, generations: [{
          id, at, routes: {[path]: file}, published_at: at, max_age_seconds: slow ? {[path]: 3600} : {},
          route_at: stamp === undefined ? {other: 'bad'} : {[path]: stamp},
        }]}, {headers});
        if (url.endsWith('items.state.json')) return Response.json({v: 1, state: 'ready', group: 'items',
          generation: id, rules, valid_until: now / 1000 + 300, shared: {[path]: [id, file, at, stamp]}}, {headers});
        if (url.endsWith('/fallback.json')) return Response.json({v: 1, seq: 1, metadata_only: true, at,
          publication: {policy, rules, audience: file}});
        if (url.endsWith(file + '.json.gz')) { bodies++; return Response.json({...packet, data: {via: 'cloud'}}); }
        return Response.json({...packet, data: {via: 'origin'}});
      };
      const result = group ? await live.get('home', {view: 'header'}) : await live.get(path);
      return [result.data.via, bodies];
    };
    const old = '2026-11-17T12:00:00Z';
    for (const stamp of [at, '2026-11-17T12:30:00+00:00', '2026-11-17T20:30:00.123456+08:00'])
      assert.deepEqual(await read(stamp), ['cloud', 1], path);
    for (const stamp of [old, null, 'bad', '2026-11-17T12:30:00', '2026-11-17T12:32:00Z']) {
      assert.deepEqual(await read(stamp), ['origin', 0], path);
      assert.deepEqual(await read(at, stamp), ['origin', 1], path);
    }
    if (!group) {
      assert.deepEqual(await read(undefined), ['cloud', 1]);
      assert.deepEqual(await read(old, old, true), ['cloud', 1]);
    }
  }
});

test('事项页没有页眉时仍用已核准的上海清单及跨日采时，撤回后清空', async () => {
  const {harness} = await import('./live-client-harness.mjs');
  const at = '2026-01-02T03:40:00Z', generation = 'd'.repeat(32);
  const head = {v: 1, state: 'ready', group: 'items', rules: 'b'.repeat(64), generation};
  const routes = Object.fromEntries(['items', 'items/closed', 'reports'].map(key => [key, {
    v: 1, seq: 1, at, viewer: {kind: 'public', device: 'none'}, link: {state: 'online'},
    data: {at, source_at: '2025-12-31T17:08:00Z', items: key === 'items' ? [{id: 'kept', kind: 'do'}] : []},
  }]));
  for (const owner of [false, true]) {
    const {live, env} = harness('items/', owner, source, 'wly0829.cn');
    let approved = true, header, list;
    env.fetch = async url => {
      if (url.endsWith('items.state.json')) return Response.json({...head, offline_generation: approved ? generation : null},
        {headers: {Date: new Date().toUTCString(), 'Cache-Control': 'no-store'}});
      if (url.endsWith('items-' + generation + '.json')) return Response.json({...head, prepared_at: at, routes});
      return Response.json({}, {status: 502});
    };
    live.watch('home', {view: 'header'}, {link: s => header = s});
    live.watch('items', {}, {link: s => list = s});
    await new Promise(setImmediate);
    assert.equal(header.data, null);
    assert.equal(list.meta.source, 'fallback');
    assert.equal(list.data.items[0].id, 'kept');
    assert.match(header.conn.say, /2026-01-01 01:08/);
    assert.doesNotMatch(header.conn.say, /暂无可用的缓存/);
    approved = false;
    await live.refreshPath('home?view=header', true);
    await new Promise(setImmediate);
    assert.equal(list.data, null);
    assert.equal(header.conn.bannerAt, null);
  }
});

test('items confirmation has only the applicable disabled hint', () => {
  const page = readFileSync(new URL('../site-v2/live/items/page.js', import.meta.url), 'utf8');
  const render = page.slice(page.indexOf('function renderSelection()'), page.indexOf('function markPicks()'));
  for (const [picked, planWriting, title] of [[0, false, '勾上的几行还没点办法'], [0, true, '正在保存选择'],
    [1, true, '正在保存选择'], [1, false, '']]) {
    const selectionActions = {dataset: {}};
    vm.runInNewContext(render + '\nrenderSelection()', {
      selected: new Map([['one', true]]), selectable: new Map([['one', {}]]), planWriting, selectionActions,
      planPicks: new Map(picked ? [['one', 'ack']] : []), rowIntents: () => ['ack'], markPicks() {},
      selection: {classList: {toggle() {}}, setAttribute() {}}, KIND: {}, reportCount: 0,
      document: {querySelectorAll: () => [{dataset: {selectItem: 'one'}}]},
      $: () => ({}), U: {html: (node, value) => { node.html = value; }},
    });
    const {html} = selectionActions;
    assert.deepEqual([...html.matchAll(/\btitle="([^"]*)"/g)].map(m => m[1]), title ? [title] : []);
    assert.equal(/\bdisabled\b/.test(html), !!title);
  }
});

test('after an access write, only a new access read can update subscribers and the ETag', async () => {
  const at = new Date().toISOString(), viewer = {kind: 'owner', device: 'ok'}, token = 'a'.repeat(43);
  const requests = [], replies = [], events = {}, shown = [];
  let tick, time = Date.parse(at);
  const document = {hidden: false, documentElement: {classList: {toggle() {}, contains: () => false}},
    addEventListener(event, fn) { events[event] = fn; }};
  const packet = (state, seq, audience = viewer) => Response.json({at, now: at, seq, rev: String(seq), viewer: audience,
    data: {personal_data: {state}}}, {headers: {ETag: `"${state}"`}});
  const window = {};
  vm.runInNewContext(source, {window, document, location: new URL('https://wly0829.cn/computer-access/'),
    URLSearchParams, Intl, Date: class extends Date { static now() { return time; } }, AbortSignal,
    localStorage: {getItem: key => key === 'wly-cockpit-device' ? token : null, setItem() {}},
    setTimeout: () => 1, clearTimeout() {}, setInterval(fn) { tick = fn; return 1; },
    fetch: (url, {headers = {}}) => {
      if (url.startsWith('/release-identity.json')) return Promise.resolve(Response.json({release_id: 'local-test'}));
      requests.push([url.split('/').at(-1), headers['If-None-Match']]);
      if (url.endsWith('/connect')) return Promise.resolve(packet('unrelated', 1));
      return new Promise(resolve => replies.push(resolve));
    }});
  const live = window.Live;
  live.watch('access', {}, {data: data => shown.push(data?.personal_data.state)});
  replies[0](packet('unlocked', 1)); await live.get('access');
  live.watch('connect', {}, {}); await live.get('connect'); requests.length = 0;
  time += 5000; tick();
  const old = live.get('access'), before = live.readSequence(); time += 3500;
  const refresh = live.refreshPath('access', true), readback = live.get('access');
  assert.deepEqual(requests, [['access', '"unlocked"'], ['access', undefined]]);
  replies[2](packet('locked', 2)); await refresh;
  assert.deepEqual(shown, ['unlocked', 'locked']);
  const confirmed = (await readback).meta.dataRead;
  assert.ok(confirmed > before);
  replies[1](packet('unlocked', 9, {kind: 'public', device: 'invalid'})); await old;
  assert.deepEqual(shown, ['unlocked', 'locked']);
  time += 1500; tick();
  assert.deepEqual(requests.at(-1), ['access', '"locked"']);
  const validation = live.get('access'); replies[3](new Response(null, {status: 304}));
  assert.equal((await validation).meta.dataRead, confirmed);
  document.hidden = true; time += 5000; tick();
  assert.equal(requests.length, 3);
  document.hidden = false; const foreground = events.visibilitychange();
  assert.deepEqual(requests.slice(3), [['access', undefined]]);
  replies[4](packet('unlocked', 3)); await foreground;
  assert.deepEqual(shown, ['unlocked', 'locked', 'unlocked']);
});

test('LAN reader is only selected for a direct unpaired owner view', () => {
  for (const [origin, publicMode, token, resource, expected] of [
    ['http://192.168.31.235:8829', false, '', 'screen', 'http://192.168.31.235:18829/__live/screen'],
    ['http://192.168.31.235:8829', true,  '', 'screen', '/__live/screen'],
    ['http://192.168.31.235:8829', false, 'A'.repeat(43), 'screen', '/__live/screen'],
    ['http://192.168.31.235:8829', false, '', 'access', '/__live/access'],
    ['https://tailnet.invalid:8829', false, '', 'screen', '/__live/screen'],
  ]) {
    const doc = {querySelector: () => ({content: '18829'}), addEventListener() {}};
    const view = {isPublic: () => publicMode, headers: value => value ? {'X-Cockpit-Device': value} : {}};
    const sandbox = {window: {LiveView: view}, location: new URL(origin + '/live/'), document: doc,
      localStorage: {getItem() {return null;}, setItem() {}}, URLSearchParams, Intl, Date, AbortSignal, setTimeout, clearTimeout};
    vm.runInNewContext(source, sandbox);
    const target = sandbox.window.Live.readRequest(resource, token);
    assert.equal(target.url, expected);
    if (target.lan) { assert.equal(target.credentials, 'omit'); assert.equal(Object.keys(target.headers).length, 0); }
  }
});

test('only live pages follow the public selection; home and computer connection read as the owner (M518)', () => {
  const device = 'A'.repeat(43);
  for (const [url, resource, expected, expectedHeader, owner] of [
    ['http://192.168.31.235:8829/live/', 'home', '/__live/home', 'public', false],
    ['http://192.168.31.235:8829/', 'screen', 'http://192.168.31.235:18829/__live/screen', undefined, true],
    ['http://192.168.31.235:8829/mcp/', 'connect', 'http://192.168.31.235:18829/__live/connect', undefined, true],
    ['https://wly0829.cn/mcp/', 'connect', 'https://live.wly0829.cn/computer-access/live/v1/connect', undefined, true],
  ]) {
    const window = {sessionStorage: {getItem: key => key === 'wly-live-view' ? 'public' : null}};
    vm.runInNewContext(source, {window, location: new URL(url), document: {
      querySelector: () => ({content: '18829'}), addEventListener() {},
    }, URLSearchParams, Intl, Date, AbortSignal, setTimeout, clearTimeout});
    const target = window.Live.readRequest(resource, '');
    assert.equal(target.url, expected);
    assert.equal(target.headers['X-Wly-View'], expectedHeader);
    const paired = window.Live.readRequest(resource, device);
    assert.equal(paired.headers['X-Cockpit-Device'], owner ? device : undefined);
    if (url.startsWith('https:')) assert.equal(paired.url, expected.replace('live.', 'mcp.'));
  }
});

test('conversation wait labels require an explicit visible waiting state', () => {
  const ui = readFileSync(new URL('../site-v2/live/_lib/live-wait.js', import.meta.url), 'utf8') + ';' + readFileSync(new URL('../site-v2/live/_lib/live-ui.js', import.meta.url), 'utf8');
  const window = {}, document = {documentElement: {childNodes: []}, addEventListener() {}, getElementById: () => null};
  vm.runInNewContext(ui, {window, document, location: {pathname: '/'}, Node: {TEXT_NODE: 3, ELEMENT_NODE: 1},
    matchMedia: () => ({}), MutationObserver: class {observe() {}}});
  const label = window.LiveUI.chatWaitLabel, waiting = {state: 'waiting'};
  for (const kind of ['owner', 'public']) {
    assert.equal(label({...waiting, wait_kind: 'tool'}, kind), '在提问');
    assert.equal(label({...waiting, wait_kind: 'final'}, kind), kind === 'owner' ? '等你回答' : '等本人回答');
    assert.equal(label({...waiting, text: 'asking'}, kind), '');
    assert.equal(label({...waiting, wait_kind: 'other'}, kind), '');
    assert.equal(label({state: 'running', wait_kind: 'tool'}, kind), '');
  }
  assert.equal(label({...waiting, wait_kind: 'tool', visibility: 'owner'}, 'public'), '');
  assert.equal(label({...waiting, wait_kind: 'tool', visibility: 'pending'}, 'public'), '');
  assert.equal(label({...waiting, wait_kind: 'tool', visibility: 'owner'}, 'owner'), '在提问');
  const progress = window.LiveUI.chatProgressText, question = {...waiting, wait_kind: 'tool'};
  assert.equal(progress('asking', question, 'owner'), '在提问');
  const rewritten = progress({text: 'asking', visibility: 'rewritten'}, question, 'public');
  assert.equal(rewritten.text, '在提问');
  assert.equal(rewritten.visibility, 'rewritten');
  assert.equal(progress('asking', {...waiting, wait_kind: 'final'}, 'owner'), 'asking');
  assert.equal(progress('asking about timing', question, 'owner'), 'asking about timing');
  assert.equal(progress('asking', {...question, visibility: 'owner'}, 'public'), 'asking');
});

test('offline screen holds readings only in its current page and drops them after device rejection', async () => {
  const at = '2026-11-19T00:00:00Z', viewer = {kind: 'owner', device: 'ok'};
  const stored = new Map([['wly-cockpit-device', 'a'.repeat(43)]]);
  const localStorage = {get length() {return stored.size;}, key: i => [...stored.keys()][i], getItem: key => stored.get(key),
    setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key)};
  const packet = (cells, rev) => Response.json({at, now: at, viewer, rev, seq: rev, data: {cells}});
  let reply = () => packet([{id: 'need', n: 0}, {id: 'computer', cpu_c: 52, uptime: 3600}], 1);
  const waits = [], lapse = () => waits.splice(0).forEach(fn => fn());
  const sandbox = {window: {}, location: new URL('https://example.test/'), URLSearchParams, Intl, Date, AbortSignal,
    setTimeout: (fn, ms) => ms === 10000 ? (waits.push(fn), 0) : setTimeout(fn, ms), clearTimeout, document: {addEventListener() {}}, localStorage, fetch: async () => reply()};
  vm.runInNewContext(source, sandbox);
  const read = () => sandbox.window.Live.get('screen');
  await read();
  reply = () => packet([{id: 'need', n: null}], 2); await read();
  reply = () => Response.json({}, {status: 503});
  assert.equal((await read()).offline, false);
  lapse();
  // 主数据 10 秒没到、已经画出来了：不挂连不上，标上是几点的数（M587、M588）
  const slow = await read();
  assert.equal(slow.offline, false); assert.equal(slow.fallbackNote, '这是 08:00 的数，这次刷新慢了，正在重读。');
  // 浏览器真断网才挂连不上，副屏照旧拼上读到过的读数
  sandbox.navigator = {onLine: false};
  reply = () => Promise.reject(new TypeError('offline'));
  const old = await read();
  delete sandbox.navigator;
  assert.equal(old.text, '当前设备未连接网络 · 下面是 08:00 的数据。');
  assert.equal(old.data.cells.find(c => c.id === 'computer').cpu_c, 52);
  assert.equal(old.data.cells.find(c => c.id === 'need').n, 0);
  assert.equal(old.data.observedCells.find(c => c.id === 'need').n, null);
  reply = () => Response.json({error: 'snapshot_metadata_only', at}, {status: 503, headers: {
    'X-Live-Source': 'oss', 'X-Live-Fallback-Policy': 'policy-11', 'X-Live-Fallback-Audience': 'a'.repeat(64)
  }});
  const reopened = {...sandbox, window: {}};
  vm.runInNewContext(source, reopened);
  await reopened.window.Live.get('screen'); lapse();
  const edge = await reopened.window.Live.get('screen');
  assert.equal(edge.viewer.kind, 'owner');
  assert.equal(edge.data, null);
  reply = () => Response.json({at, seq: 3, rev: 'public', viewer: {kind: 'public', device: 'invalid'}, data: {cells: []}},
    {headers: {'X-Wly-Preview-View': 'owner'}});
  const rejected = await read();
  assert.match(rejected.pageText, /配对已失效，正在显示公开版/);
  assert.equal(rejected.offline, false); assert.equal(rejected.data.cells.length, 0);
  assert.equal([...stored.keys()].some(key => key.endsWith(':owner:screen')), false);
  reply = () => packet([{id: 'need', n: 3}], 3);
  const recovered = await read();
  assert.equal(recovered.pageText, ''); assert.equal(recovered.data.cells[0].n, 3);
});

test('owner originals stay in the current page, and opening the client removes old copies', async () => {
  const at = new Date().toISOString(), viewer = {kind: 'owner', device: 'ok'};
  const stored = new Map([['wly-cockpit-device', 'a'.repeat(43)]]);
  const localStorage = {get length() {return stored.size;}, key: i => [...stored.keys()][i], getItem: key => stored.get(key),
    setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key)};
  const packet = title => ({at, now: at, viewer, seq: 1, rev: 'synthetic', data: {title}});
  let online = true, title = 'ordinary synthetic reading';
  function open(query = '') {
    const window = {};
    vm.runInNewContext(source, {window, location: new URL('https://wly0829.cn/live/chat/' + query),
      localStorage, document: {addEventListener() {}}, performance: {getEntriesByType: () => [{type: 'back_forward'}]},
      URLSearchParams, Intl, Date, AbortSignal, setTimeout: () => 0, clearTimeout() {},
      fetch: async (_, init) => {
        assert.equal(init.cache, 'no-store');
        if (!online) throw Error('synthetic offline');
        return Response.json(packet(title), {headers: {'Cache-Control': 'private, no-store'}});
      }});
    return window.Live;
  }
  const initial = open();
  const summaries = ['home', 'items/closed', 'projects/changes'];
  for (const resource of summaries) await initial.get(resource);
  assert.equal([...stored.keys()].some(k => k.includes(':owner:')), false);
  const key = 'wly-live-v2:net:none:owner:';
  const originals = ['chats/sample', 'items/sample', 'reports/sample', 'projects/sample/records'];
  for (const resource of summaries) stored.set(key + resource, JSON.stringify(packet('old summary')));
  for (const resource of originals) stored.set(key + resource + '?view=sample', JSON.stringify(packet('old original text')));

  online = false;
  const live = open();
  for (const resource of originals) assert.equal((await live.get(resource, 'view=sample')).data, null);
  assert.ok(originals.every(resource => !stored.has(key + resource + '?view=sample')));
  assert.ok(summaries.every(resource => !stored.has(key + resource)));
  for (const resource of summaries) assert.equal((await live.get(resource)).data, null);

  online = true;
  title = 'current original text';
  for (const resource of originals) assert.equal((await live.get(resource, 'view=sample')).data.title, title);
  assert.ok([...stored.values()].every(value => !value.includes(title)));
  online = false;
  assert.equal((await live.get('chats/sample', 'view=sample')).data.title, title);
  assert.equal((await open().get('chats/sample', 'view=sample')).data, null);

  online = true;
  title = 'illustrative fixture only';
  await open('?fixture=sample').get('chats/sample');
  online = false;
  assert.equal((await open('?fixture=sample').get('chats/sample')).data, null);
});

test('expired public directories go straight to origin and local previews keep only current-page data', async () => {
  const at = '2026-11-26T22:00:00Z', packedAt = '2026-11-26T21:23:00Z', viewer = {kind: 'public', device: 'none'};
  const packet = {seq: 1, rev: 'one', at, data: {text: 'stored in browser'}, viewer};
  const prefix = 'wly-live-v2:net:none:public:', stored = new Map([[prefix + 'backups', JSON.stringify(packet)]]);
  const localStorage = {get length() {return stored.size;}, key: i => [...stored.keys()][i], getItem: key => stored.get(key),
    setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key)};
  let paused = false, offline = false, hostOff = false, time = Date.parse(at);
  const requested = [];
  const sandbox = {window: {}, location: new URL('http://localhost:8829/live/backups/'), URLSearchParams, Intl,
    Date: class extends Date { static now() { return time; } }, AbortSignal, clearTimeout,
    setTimeout: () => 0, setInterval: () => 0, document: {addEventListener() {}}, localStorage,
    fetch: async url => {
      requested.push(url);
      if (url === directory) return Response.json({
        direct_read: true, generations: [{at: packedAt, published_at: packedAt, routes: {backups: 'b'.repeat(64)}}]
      }, {headers: {Date: new Date(at).toUTCString(), 'Cache-Control': 'no-store'}});
      if (paused) return Response.json({error: 'live_public_paused'}, {status: 503});
      if (!offline) return Response.json({...packet, data: {text: 'from computer'}});
      const headers = {'X-Live-Source': 'oss', 'X-Live-Connection': 'host-off'};
      const marker = hostOff ? {host_off_basis: 'windows_poweroff', host_off_at: '2026-11-27T08:00:00Z'} : {host_off_at: at};
      return Response.json({...packet, ...marker, data: {text: 'from edge'}}, {status: 503, headers});
    }};
  const site = {...sandbox, window: {}, location: new URL('https://wly0829.cn/live/backups/'), AbortController, performance};
  vm.runInNewContext(source, site);
  assert.equal((await site.window.Live.get('backups')).data.text, 'from computer');
  assert.deepEqual(requested.splice(0).filter(url => !url.startsWith('/release-identity.json')),
    [directory, 'https://live.wly0829.cn/computer-access/live/v1/backups']);

  vm.runInNewContext(source, sandbox);
  const client = sandbox.window.Live, shown = [];
  client.watch('backups', null, {data: data => shown.push(data?.text)});
  assert.equal((await client.get('backups')).data.text, 'from computer');
  assert.equal(requested[0], '/__live/backups');
  assert.equal(stored.has(prefix + 'backups'), false);
  offline = true;
  sandbox.navigator = {onLine: false};
  const unverified = await client.get('backups');
  assert.equal(unverified.data.text, 'from computer');
  assert.equal(unverified.conn.say, '连不上电脑，正在重连 · 这是 06:00 的数据');
  time += 1_200_000;
  assert.equal((await client.get('backups')).data.text, 'from computer');
  delete sandbox.navigator;
  hostOff = true;
  const reopened = {...sandbox, window: {}};
  vm.runInNewContext(source, reopened);
  const off = await reopened.window.Live.get('backups');
  assert.equal(off.data, null);
  assert.equal(off.conn.stage, 'off');
  assert.equal(off.link.basis, 'windows_poweroff');
  assert.equal(off.conn.say, '电脑关机了 · 16:00 起离线，暂无可用的缓存');
  assert.equal(off.link.offSince, '2026-11-27T08:00:00.000Z');
  hostOff = false;
  const noMarker = await reopened.window.Live.get('backups');
  assert.equal(noMarker.conn.say, '连不上电脑，正在重连');
  paused = true;
  assert.equal((await reopened.window.Live.get('backups')).data, null);
  assert.equal((await client.get('backups')).publicPaused, true);
  assert.deepEqual(shown, ['from computer', undefined]);
});

test('首开主读口一直不回头，先用已核准的公开稿，原请求和本人补读继续等新数', async () => {
  const { harness } = await import('./live-client-harness.mjs');
  const now = Date.now(), at = new Date(now - 31 * 60_000).toISOString(), policy = 'policy-11';
  const id = '1'.repeat(32), file = 'a'.repeat(64), rules = 'b'.repeat(64), audience = 'c'.repeat(64);
  const packet = { v: 1, seq: 1, at, viewer: { kind: 'public' }, link: { state: 'online' }, data: { text: '公开稿' } };
  for (const owner of [false, true]) {
    const { live, env } = harness('backup/', owner, source, 'wly0829.cn');
    const timers = new Map(), origin = [], shown = [];
    env.setTimeout = (fn, ms) => { timers.set(fn, ms); return fn; };
    env.clearTimeout = fn => timers.delete(fn);
    env.fetch = async url => {
      if (url === directory) return Response.json({ v: 1, policy, rules, direct_read: true, offline_generation: id,
        generations: [{ id, at, routes: { backups: file } }] }, { headers: { Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store' } });
      if (url.endsWith('/fallback.json')) return Response.json({ v: 1, seq: 2, metadata_only: true, at, publication: { policy, rules, audience } });
      if (url.endsWith(file + '.json.gz')) return Response.json(packet);
      if (url.startsWith('/release-identity')) return Response.json({});
      return new Promise(resolve => origin.push(resolve));
    };
    live.watch('backups', null, { link: state => shown.push(state) });
    await new Promise(setImmediate);
    assert.equal(origin.length, 1);
    for (const [fn, ms] of [...timers]) if (ms === 5000) fn();
    await new Promise(setImmediate);
    assert.equal(origin.length, owner ? 2 : 1);
    const saved = shown.at(-1);
    assert.equal(saved.data.text, '公开稿');
    assert.equal(saved.viewer.kind, 'public');
    assert.equal(saved.meta.at, at);
    assert.notEqual(saved.conn.stage, 'off');
    origin[0](Response.json({ ...packet, seq: 2, at: new Date(now).toISOString(),
      viewer: { kind: owner ? 'owner' : 'public' }, data: { text: '新读数' } }));
    await new Promise(setImmediate);
    assert.equal(shown.at(-1).data.text, '新读数');
    assert.equal(shown.at(-1).offline, false);
  }
});

test('一项在线读不到时独立核准末份，撤回后不留旧稿，恢复后接回原身份', async () => {
  const { harness } = await import('./live-client-harness.mjs');
  const at = new Date(Date.now() - 31 * 60_000).toISOString(), policy = 'policy-11';
  const id = '1'.repeat(32), file = 'a'.repeat(64), rules = 'b'.repeat(64), audience = 'c'.repeat(64);
  const viewer = { kind: 'public', device: 'none' }, link = { state: 'online' };
  const packet = { v: 1, seq: 1, at, viewer, link, data: { text: '公开稿' } };
  for (const owner of [false, true]) {
    const { live, env } = harness('backups/', owner, source, 'wly0829.cn');
    let shown, good, withdrawn = false, recovered = false, read = false;
    env.fetch = async url => {
      if (url === directory) return Response.json({ v: 1, policy, rules, offline_generation: id,
        generations: [{ id, at, routes: read && withdrawn ? {} : { backups: file } }] },
        { headers: { Date: new Date().toUTCString(), 'Cache-Control': 'no-store' } });
      if (url.endsWith('/fallback.json')) return Response.json({ v: 1, seq: 2, at, metadata_only: true, publication: { policy, rules, audience } });
      if (url.endsWith(file + '.json.gz')) { read = true; return Response.json(packet); }
      if (String(url).split('?')[0].endsWith('/backups') && !recovered) return Response.json({ error: 'live_source_unavailable' }, { status: 503 });
      return Response.json({ ...packet, seq: 2, rev: 'net', at: new Date().toISOString(),
        viewer: owner ? { kind: 'owner', device: 'ok' } : viewer, data: { text: '在线' } });
    };
    live.watch('home', { view: 'header' }, { link: state => good = state });
    live.watch('backups', null, { link: state => shown = state });
    await new Promise(setImmediate);
    assert.deepEqual([shown.data.text, shown.meta.source, shown.meta.at, shown.viewer.kind, shown.offline, shown.readFailed],
      ['公开稿', 'fallback', at, 'public', false, true]);
    assert.equal(good.data.text, '在线');
    read = false; withdrawn = true;
    await live.refreshPath('backups', true); await new Promise(setImmediate);
    assert.equal(shown.data, null);
    assert.equal(good.data.text, '在线');
    recovered = true;
    await live.refreshPath('backups', true);
    assert.equal(shown.data.text, '在线');
    assert.equal(shown.viewer.kind, owner ? 'owner' : 'public');
  }
});

test('only a confirmed shutdown shows the banner and uses the authorized offline generation', async t => {
  const at = '2026-12-01T00:00:00.000Z', now = Date.parse(at) + 20 * 60_000;
  const policy = 'policy-11', rules = 'a'.repeat(64), audience = 'b'.repeat(64);
  const id = 'c'.repeat(32), file = 'd'.repeat(64);
  const headers = {Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store', ETag: '"current"'};
  let basis, offline_generation, bodyReads;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async url => {
    if (url === directory) return Response.json({v: 1, policy, rules, direct_read: true, offline_generation,
      generations: [{id, at: basis ? '2026-11-30T23:49:00.000Z' : at, routes: {backups: file}}]}, {headers});
    if (url.endsWith('/fallback.json')) return Response.json({v: 1, seq: 2, metadata_only: true, at,
      publication: {policy, rules, audience}, ...(basis === 'windows_poweroff' && {host_off_basis: basis, host_off_at: at})});
    if (url.includes('wly-host-watch.')) return Response.json(basis === 'external_dual_probe'
      ? {state: 'offline', diagnosis: 'host_offline', checked_at: new Date(now).toISOString(), host_off_at: at}
      : {state: 'online', checked_at: new Date(now).toISOString()});
    if (url.endsWith('/generations/' + id + '/' + file + '.json.gz')) {
      bodyReads++;
      return Response.json({v: 1, seq: 1, at, viewer: {kind: 'public'}, link: {state: 'online'}, data: {text: 'last'}});
    }
    return new Response(null, {status: 502});
  });
  for ([basis, offline_generation] of [[null, null], ['windows_poweroff', id], ['external_dual_probe', id], ['windows_poweroff', null]]) {
    bodyReads = 0;
    const sandbox = {window: {}, location: new URL('https://wly0829.cn/live/backups/'), URL, URLSearchParams,
      Date, Intl, AbortSignal, AbortController, Headers, Response, performance, clearTimeout, setTimeout: (fn, ms) => ms === 16 ? setTimeout(fn, ms) : 0, setInterval: () => 0,
      document: {addEventListener() {}}, localStorage: {getItem: () => null, removeItem() {}},
      fetch: (url, init) => url.startsWith('https://live.wly0829.cn/')
        ? edge({request: new Request(url, init)}) : fetch(url, init)};
    vm.runInNewContext(source, sandbox);
    let shown;
    sandbox.window.Live.watch('backups', null, {link: state => { shown = state; }});
    await sandbox.window.Live.get('backups');
    await new Promise(setImmediate);
    if (!basis) {
      assert.equal(shown.offline, false);
      assert.equal(shown.data.text, 'last');
      assert.equal(shown.meta.source, 'net');
      assert.equal(bodyReads, 1);
      continue;
    }
    assert.equal(shown.conn.stage, 'off');
    assert.match(shown.conn.say, /电脑关机了/);
    assert.equal(shown.link.basis, basis);
    assert.equal(shown.link.offSince, at);
    assert.equal(bodyReads, offline_generation ? 1 : 0);
    assert.equal(shown.data?.text, offline_generation ? 'last' : undefined);
  }
});

test('offline home independently confirms cards and never dates a missing overview from them', async () => {
  const {harness} = await import('./live-client-harness.mjs');
  const at = new Date(Date.now() - 3_900_000).toISOString(), policy = 'policy-11';
  const rules = 'a'.repeat(64), audience = 'b'.repeat(64), id = 'c'.repeat(32);
  for (const paired of [false, true]) {
    const {live, env} = harness('', paired, source, 'wly0829.cn'), shown = {};
    const routes = {home: '1'.repeat(64), ledger: '2'.repeat(64), 'computer/traffic': '3'.repeat(64)};
    let confirm, generation = id;
    const held = new Promise(resolve => confirm = resolve);
    let checks = 0;
    env.fetch = async url => {
      if (url === directory) return Response.json({v: 1, policy, rules, direct_read: false, offline_generation: generation,
        generations: [{id, at, routes}]}, {headers: {Date: new Date().toUTCString(), 'Cache-Control': 'no-store'}});
      if (url.endsWith('/fallback.json')) {
        if (++checks === 2) await held;
        return Response.json({v: 1, seq: 2, metadata_only: true, at, publication: {policy, rules, audience}});
      }
      if (url.endsWith('.json.gz')) return url.includes(routes['computer/traffic']) ? new Response(null, {status: 404})
        : Response.json({v: 1, seq: 1, at, viewer: {kind: 'public'}, link: {state: 'online'}, data: {at}});
      return Response.json({host_off_basis: 'windows_poweroff', host_off_at: at}, {status: 503});
    };
    for (const key of ['home', 'ledger']) live.watch(key, null, {link: state => shown[key] = state});
    await new Promise(setImmediate);
    assert.ok(!shown.home?.data && !shown.ledger?.data);
    confirm(); await new Promise(setImmediate);
    assert.equal(shown.home.data.at, at);
    assert.equal(shown.home.viewer.kind, 'public');
    delete routes.home;
    await live.refreshPath('home', true); await new Promise(setImmediate);
    assert.equal(shown.home.data, null);
    assert.equal(shown.home.conn.bannerAt, null);
    assert.equal(shown.home.conn.homeCards.ledger.readingAt, at);
    generation = null;
    await live.refreshPath('home', true); await new Promise(setImmediate);
    assert.equal(shown.ledger.data, null);
    assert.ok(!shown.home.conn.homeCards);
  }
});

test('without a directory, home displays only independently confirmed public groups and drops late replies', async () => {
  const {harness} = await import('./live-client-harness.mjs');
  const at = new Date(Date.now() - 3_900_000).toISOString(), generation = 'c'.repeat(32), rules = 'd'.repeat(64);
  const routes = {items: ['items', 'items/closed', 'reports'], backups: ['backups'], automation: ['automation']};
  for (const owner of [false, true]) {
    const {live, env} = harness('', owner, source, 'wly0829.cn');
    const updates = [];
    let show, resume, checks = 0, restored = false;
    const slow = new Promise(resolve => resume = resolve);
    env.fetch = async url => {
      const [, group, part] = /groups\/v1\/(\w+)([.-])/.exec(url) || [];
      if (url === directory || group && !routes[group]) return new Response(null, {status: 404});
      if (!group) return restored ? Response.json({at, seq: 2, viewer: {kind: owner ? 'owner' : 'public'},
        link: {state: 'online'}, data: {live: true}}) : Response.json({}, {status: 502});
      const head = {v: 1, state: 'ready', group, generation, rules};
      if (part === '.') {
        if (group !== 'automation' || ++checks < 2) head.offline_generation = generation;
        return Response.json(head, {headers: {Date: new Date().toUTCString(), 'Cache-Control': 'no-store'}});
      }
      if (group === 'backups') await slow;
      return Response.json({...head, prepared_at: at, routes: Object.fromEntries(routes[group].map(key => [key, {
        v: 1, seq: 1, at, viewer: {kind: 'public', device: 'none'}, link: {state: 'online'}, data: {at, categories: []}
      }]))});
    };
    live.watch('home', null, {link: state => { show = state; updates.push(state.conn.homeCards?.items); }});
    await new Promise(setImmediate);
    assert.deepEqual(Object.keys(show.conn.homeCards), ['items']);
    assert.equal(checks, 2);
    assert.equal(show.conn.homeCards.items.readingAt, at);
    assert.equal(show.viewer.kind, 'public');
    assert.equal(show.data, null);
    updates.length = 0;
    await live.refreshPath('home', true); await new Promise(setImmediate);
    assert.ok(updates.length && updates.every(card => card?.readingAt === at));
    restored = true;
    await live.refreshPath('home', true);
    resume(); await new Promise(setImmediate);
    assert.equal(show.data.live, true);
    assert.equal(show.viewer.kind, owner ? 'owner' : 'public');
    assert.ok(!show.conn.homeCards);
  }
});

test('authority clears a withdrawn detail and never fills it from a saved public body', async () => {
  const at = new Date().toISOString(), storage = new Map();
  const localStorage = {get length() {return storage.size;}, key: i => [...storage.keys()][i],
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key)};
  const publicPacket = {at, now: at, seq: 8, rev: 'open', viewer: {kind: 'public'}, data: {title: 'synthetic title'}};
  let response = () => Response.json(publicPacket), requested = [];
  const sandbox = {window: {}, location: new URL('https://wly0829.cn/live/chat/?id=example'),
    localStorage, document: {addEventListener() {}}, URLSearchParams, Intl, Date, AbortSignal, AbortController, performance,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, fetch: async url => {requested.push(url); return response();}};
  vm.runInNewContext(source, sandbox);
  const client = sandbox.window.Live, shown = [];
  client.watch('chats/example', null, {data: value => shown.push(value?.title ?? null)});
  await client.get('chats/example');
  response = () => Response.json({error: 'live_detail_unavailable'}, {status: 503});
  const warming = await client.get('chats/example');
  assert.equal(warming.meta.withdrawn, false);
  assert.equal(warming.meta.publicationRevoked, false);
  assert.equal(warming.data.title, 'synthetic title');
  response = () => Response.json({error: 'live_missing'}, {status: 404});
  const gone = await client.get('chats/example');
  assert.equal(gone.meta.withdrawn, true);
  assert.equal(gone.meta.publicationRevoked, false);
  assert.equal(gone.phase, 'none');
  assert.equal(gone.data, null);
  assert.equal([...storage.values()].some(value => value.includes('synthetic title')), false);
  assert.deepEqual(shown, ['synthetic title', null]);
  response = () => Response.json(publicPacket);
  await client.get('chats/example');
  // 别的读口回“公开判定更新中”：只空那一块、写明为什么，已经显示的这一块照常留着（M970）
  response = () => Response.json({error: 'live_publication_revoked'}, {status: 503});
  const revoked = await client.get('home');
  assert.equal(revoked.meta.withdrawn, true);
  assert.equal(revoked.meta.publicationRevoked, true);
  assert.equal(revoked.data, null);
  assert.equal(revoked.text, '这块正在更新访客版，稍后自动补上。');
  assert.deepEqual(shown, ['synthetic title', null, 'synthetic title']);
  const api = 'https://live.wly0829.cn/computer-access/live/v1/';
  assert.deepEqual(requested.filter(url => !url.startsWith('/release-identity.json')),
    [...Array(4).fill(api + 'chats/example'), directory, api + 'home']);
});

test('an offline public preview cannot paint previous task names or conversation text', async () => {
  const at = new Date().toISOString(), viewer = {kind: 'public', device: 'none'};
  const packet = (name, seq = 39) => ({seq, rev: String(seq), at, now: at, data: {name}, viewer});
  const locations = ['tasks', 'tasks?group=backup&scope=scheduled', 'tasks?scope=automation', 'tasks/fixture',
    'chats', 'chats?window=72h', 'chats?window=30d', 'chats/fixture', 'home', 'home?project=fixture'];
  const prefixes = ['wly-live-v2:net:public:none:public:policy-9:names-v2:', 'wly-live-v2:net:none:public:policy-9:names-v2:'];
  const old = prefixes.flatMap(prefix => locations.map(path => prefix + path));
  const owner = 'wly-live-v2:net:none:owner:tasks/fixture', fixture = 'wly-live-v2:fixture:demo:none:public:home';
  const paired = 'wly-cockpit-device';
  const stored = new Map([...old.map(key => [key, JSON.stringify(packet('old name'))]),
    [owner, 'owner task'], [fixture, 'illustrative data'], [paired, 'synthetic device registration']]);
  const localStorage = {get length() {return stored.size;}, key: i => [...stored.keys()][i], getItem: key => stored.get(key),
    setItem: (key, data) => stored.set(key, data), removeItem: key => stored.delete(key)};
  const window = {sessionStorage: {getItem: () => 'public'}}, outputs = [];
  let online = false;
  vm.runInNewContext(source, {window, localStorage, location: new URL('http://localhost:8829/live/tasks/'),
    document: {hidden: false, addEventListener() {}}, URLSearchParams, Intl, Date, AbortSignal, setTimeout: () => 0, clearTimeout,
    setInterval: () => 0, fetch: async () => {
      if (!online) throw Error('fixture offline');
      return Response.json(packet('reviewed task', 40));
    }});
  const client = window.Live, scheduled = {scope: 'scheduled', group: 'backup'};
  client.watch('tasks', scheduled, {data: data => outputs.push(data?.name)});
  for (const entry of locations) {
    const [resource, query] = entry.split('?');
    assert.equal((await client.get(resource, query)).data, null, entry);
  }
  assert.deepEqual(outputs, []);
  assert.equal(old.some(key => stored.has(key)), false);
  assert.deepEqual([stored.get(owner), stored.get(fixture), stored.get(paired)], [undefined, undefined, 'synthetic device registration']);
  online = true;
  assert.equal((await client.get('tasks', scheduled)).data.name, 'reviewed task');
  assert.deepEqual(outputs, ['reviewed task']);
});

test('a public pause supersedes a project reading received before its artwork is ready', async () => {
  const at = new Date().toISOString();
  const sandbox = {window: {}, location: new URL('https://example.test/live/projects/'), URLSearchParams, Intl, Date, performance,
    AbortSignal, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
    document: {addEventListener() {}}, localStorage: {getItem() {return null;}, setItem() {}, removeItem() {}},
    fetch: async url => {
      const paused = url.endsWith('projects');
      return {ok: !paused, status: paused ? 503 : 200, headers: new Headers(), json: async () =>
        paused ? {error: 'live_public_paused'} : {at, seq: 1, rev: 'one', viewer: {kind: 'public'}, data: {name: '项目'}}};
    }};
  vm.runInNewContext(source, sandbox);
  const client = sandbox.window.Live, shown = [];
  let ready;
  const artwork = new Promise(resolve => { ready = resolve; });
  client.watch('home', null, client.afterReady(artwork, {data: d => shown.push(d)}));
  assert.equal((await client.get('home')).data.name, '项目');
  assert.deepEqual(shown, []);
  assert.equal((await client.get('projects')).publicPaused, true);
  ready();
  await artwork;
  assert.deepEqual(shown, [null]);
});

test('home waits for current public data and honors a pause during navigation', async () => {
  const at = new Date().toISOString(), token = 'a'.repeat(43), stored = new Map([['wly-cockpit-device', token]]);
  const localStorage = {get length() {return stored.size;}, key: i => [...stored.keys()][i],
    getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key)};
  const response = (status, body) => ({status, ok: status === 200, headers: new Headers(), json: async () => body});
  const packet = (kind, project, seq = 1) => ({at, seq, rev: String(seq), data: {text: kind + ' ' + project}, viewer: {kind, device: 'none'}});
  function page(kind, fetch) {
    const view = {isPublic: () => kind === 'public', owner() {},
      headers: token => ({'X-Wly-View': kind, ...(kind === 'owner' ? {'X-Cockpit-Device': token} : {})})};
    const sandbox = {window: {LiveView: view}, location: new URL('http://127.0.0.1/live/'), localStorage,
      URLSearchParams, Intl, Date, AbortSignal, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
      document: {addEventListener() {}}, fetch};
    vm.runInNewContext(source, sandbox);
    return sandbox.window.Live;
  }
  const seed = kind => page(kind, async (url, {headers}) => {
    assert.equal(headers['X-Wly-View'], kind);
    assert.equal(headers['X-Cockpit-Device'], kind === 'owner' ? token : undefined);
    return response(200, packet(kind, url.match(/project=([^&]+)/)[1]));
  });
  const owner = seed('owner'), visitor = seed('public');
  await owner.get('home', {project: 'first'});
  await visitor.get('home', {project: 'first'});
  await visitor.get('home', {project: 'second'});

  const trace = [], replies = new Map();
  const client = page('public', (url, options) => {
    assert.equal(options.headers['X-Wly-View'], 'public');
    assert.equal(options.headers['X-Cockpit-Device'], undefined);
    trace.push(url);
    return new Promise(resolve => replies.set(url, resolve));
  });
  const visit = () => ({data: value => trace.push(value?.text ?? null)});
  const initial = client.watch('home', {project: 'first'}, visit());
  const first = client.get('home', {project: 'first'});
  initial.stop();
  client.watch('home', {project: 'second'}, visit());
  const second = client.get('home', {project: 'second'});
  const requests = ['/__live/home?project=first', '/__live/home?project=second'];
  assert.deepEqual(trace, requests);
  replies.get('/__live/home?project=first')(response(503, {error: 'live_public_paused'}));
  assert.equal((await first).publicPaused, true);
  replies.get('/__live/home?project=second')(response(200, packet('public', 'second', 2)));
  assert.equal((await second).publicPaused, true);
  assert.deepEqual(trace, requests);
  assert.equal([...stored.keys()].filter(key => key.includes(':owner:home?project=first')).length, 0);
  assert.equal([...stored.keys()].filter(key => key.includes(':public:home?')).length, 0);
});

test('opening an Antigravity conversation keeps device checks and shows only fixed messages', async () => {
  const token = 'a'.repeat(43), id = 'antigravity:12345678-abcd-1234-abcd-1234567890ab';
  const at = '2026-11-19T00:00:00Z', requests = [];
  let reply = {error: 'antigravity_open_unavailable', message: 'Antigravity 没有确认已切到原对话，请在主驾驶上核对。'};
  const sandbox = {window: {}, location: new URL('https://example.test/live/'), URLSearchParams, Intl, Date, setTimeout, clearTimeout,
    AbortSignal: {timeout: milliseconds => milliseconds}, document: {addEventListener() {}},
    localStorage: {getItem: key => key === 'wly-cockpit-device' ? token : null, setItem() {}},
    fetch: async (url, options) => {
      if (!url.endsWith('/cockpit/open')) return Response.json({at, seq: 1, rev: '1', viewer: {kind: 'owner', device: 'ok'}, data: {}});
      requests.push(options);
      return Response.json(reply, {status: reply.status ?? 503});
    }};
  vm.runInNewContext(source, sandbox);
  const client = sandbox.window.Live;
  assert.equal((await client.open(id, 'conversation')).text, '仅本人设备可以打开');
  assert.equal(requests.length, 0);
  await client.get('home');
  assert.equal((await client.open(null, null, {item_id: id, target: 'conversation'})).text, 'Antigravity 没有确认已切到原对话，请在台式机上核对。');
  assert.equal(requests[0].signal, 18000);
  assert.equal(requests[0].headers['X-Cockpit-Device'], token);
  assert.deepEqual(JSON.parse(requests[0].body), {item_id: id, target: 'conversation'});
  reply = {error: 'antigravity_open_busy', message: '内部路径 C:/private/title'};
  assert.equal((await client.open(id, 'conversation')).text, '台式机正在打开另一段 Antigravity 对话，请稍后重试。');
  reply = {error: 'antigravity_unknown', message: '内部路径 C:/private/title', status: 400};
  assert.equal((await client.open('item-123', 'conversation')).text, '电脑没打开，稍后再试');
  assert.equal(requests.at(-1).signal, 12000);
  reply = {...reply, status: 403};
  assert.equal((await client.open(id, 'conversation')).text, '设备已失效，没打开，请重新连接电脑');
});

test('offline screen checks the public history pointer and renders only today’s confirmed counts', async () => {
  const home = readFileSync(new URL('../site-v2/home-build/site/home.js', import.meta.url), 'utf8');
  const part = (start, end) => home.slice(home.indexOf(start), home.indexOf(end));
  const script = part('const cellTargets =', 'const pct =') + part('function uptimeText', 'function paintCell') +
    part('const down =', 'renderScreen(null, null, true)') + part('function connectionTip', 'liveClient.src =') +
    part('let latestScreen,', 'const watchScreen =') +
    'down.offline = true; latestScreen = state; paintScreen(state);';
  const now = Date.parse('2026-12-24T00:05:00+08:00'), day = '2026-12-24';
  const at = '2026-12-23T16:03:00Z', old = '2026-12-23T15:59:00Z', earlier = '2026-12-23T16:01:00Z';
  const rules = 'a'.repeat(64), generation = 'b'.repeat(32), reading = {day, at, rules, generation};
  const group = {v: 1, group: 'screen', state: 'ready', generation, rules};
  const ids = ['ai', 'need', 'maintenance', 'computer'];
  const counts = (at, n, q = 'ok') => ids.map(id => ({id, at, n, q}));
  async function show({pointer = reading, local = counts(old, 8), cells = counts(at, 3), confirm, packetAt = at, observedCells, markerFields} = {}) {
    const marker = {...group, ...markerFields, last_today: pointer === false ? undefined : pointer};
    const screen = {v: 1, at: packetAt, seq: 1, viewer: {kind: 'public', device: 'none'},
      link: {state: 'online'}, data: {cells}};
    const packet = {...group, prepared_at: at, routes: {screen}};
    let reads = 0, history, tip;
    const views = [], window = {}, classList = {toggle() {}, add() {}, contains() { return false; }};
    const sandbox = {window, location: new URL('https://wly0829.cn/'), URLSearchParams, URL, AbortSignal,
      Date: class extends Date { static now() { return now; } }, performance, clearTimeout, setTimeout,
      document: {addEventListener() {}}, fetch: async url => {
        const state = url.endsWith('screen.state.json');
        return Response.json(state ? (++reads === 2 && confirm || marker) : packet,
          {headers: {Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store'}});
      }};
    vm.runInNewContext(source, sandbox);
    const read = window.Live.screenHistory;
    window.Live.screenHistory = async () => history = await read();
    vm.runInNewContext(script, {...sandbox, state: {offline: true, meta: {}, data: {cells: local, observedCells}},
      root: {classList}, tip: {classList}, tipHide: 0, liveClient: {}, paintAfterTip: null,
      tipText(value) { tip = value.at; }, panels: [{cells: [0, 1, 2, 3]}], panelState: {},
      paintCell(i, view) { views[i] = view; return -1; }});
    await new Promise(resolve => setImmediate(resolve));
    return {history, reads, tip, views, nums: views.slice(0, 3).map(v => v.num)};
  }
  for (const q of ['partial', 'warming', 'unknown']) {
    const cells = counts(at, 0, q);
    cells[1] = {id: 'need', n: 3, at};
    const mixed = await show({cells});
    assert.equal(mixed.reads, 2);
    assert.deepEqual(mixed.nums, ['', '3', '']);
    assert.equal(mixed.views[1].sub, '截至 00:03');
    assert.equal(mixed.tip, '右边屏上是 00:03 的数据');
    const all = await show({cells: counts(at, 0, q)});
    assert.deepEqual(all.nums, ['', '', '']);
    assert.match(all.tip, {partial: /不完整/, warming: /正在读/, unknown: /没读到/}[q]);
  }
  const saved = await show({local: counts(earlier, 7), cells: counts(at, 2, 'partial')});
  assert.deepEqual(saved.nums, ['7', '7', '7']);
  assert.match(saved.tip, /00:01/);
  const zero = await show({local: counts(at, 0), cells: counts(earlier, 7)});
  assert.ok(zero.views.slice(0, 3).every(v => v.num === '0' && v.sub === '截至 00:03'));
  for (const pointer of [false, {...reading, at: old, day: '2026-12-23'}]) {
    const empty = await show({pointer});
    assert.equal(empty.history.emptyToday, true);
    assert.ok(empty.views.slice(0, 3).every(v => v.num === '0' && v.sub === '今日暂无'));
    assert.match(empty.tip, /先写 0/);
  }
  const blocked = await show({pointer: false, local: counts(at, 0, 'partial')});
  assert.deepEqual(blocked.nums, ['', '', '']);
  assert.match(blocked.tip, /不完整/);
  const warming = await show({pointer: false, observedCells: counts(at, 0, 'warming')});
  assert.deepEqual(warming.nums, ['', '', '']);
  assert.match(warming.tip, /正在读/);
  const shutdown = {state: 'host_off', host_off_at: at, host_off_basis: 'windows_poweroff',
    rules: undefined, generation: undefined};
  assert.deepEqual((await show({markerFields: shutdown})).nums, ['3', '3', '3']);
  const invalid = await show({cells: counts(at, -1)});
  assert.deepEqual(invalid.nums, ['', '', '']);
  assert.match(invalid.tip, /没读到/);
  for (const bad of [{markerFields: shutdown, pointer: false}, {markerFields: {rules: undefined}},
    {pointer: null}, {pointer: {...reading, day: undefined}}, {pointer: {...reading, at: old}},
    {pointer: {...reading, rules: 'c'.repeat(64)}}, {pointer: {...reading, generation: ''}},
    {pointer: {...reading, day: '2026-12-23', at: 'bad'}}, {cells: []}, {cells: [null]},
    {cells: counts(at, 1).fill({id: 'ai', at, n: 1})}, {packetAt: earlier}, {confirm: group}]) {
    const failed = await show(bad);
    assert.equal(failed.history, null);
    assert.deepEqual(failed.nums, ['', '', '']);
    assert.match(failed.tip, /没读到/);
  }
});

test('离线首页独立对话组更新权限后接回新代，其他组一直可读', async () => {
  const {harness} = await import('./live-client-harness.mjs');
  const {live, env} = harness('', false, source, 'wly0829.cn');
  const at = new Date(Date.now() - 3_900_000).toISOString(), rules = 'd'.repeat(64);
  const routes = {items: ['items', 'items/closed', 'reports'], chats: ['chats', 'chats?window=72h']};
  let revision = '1'.repeat(64), show;
  env.fetch = async url => {
    const [, group, part] = /groups\/v1\/(\w+)([.-])/.exec(url) || [];
    if (url === directory || group && !routes[group]) return new Response(null, {status: 404});
    if (!group) return Response.json({}, {status: 502});
    const visibility = group === 'chats' ? {visibility_revision: revision} : {};
    const generation = group === 'chats' ? revision.slice(0, 32) : 'c'.repeat(32);
    const head = {v: 1, state: 'ready', group, generation, rules, ...visibility};
    if (part === '.') return Response.json({...head, offline_generation: generation},
      {headers: {Date: new Date().toUTCString(), 'Cache-Control': 'no-store'}});
    return Response.json({...head, prepared_at: at, routes: Object.fromEntries(routes[group].map(key => [key, {
      v: 1, seq: 1, at, ...visibility, viewer: {kind: 'public', device: 'none'}, link: {state: 'online'}, data: {at}
    }]))});
  };
  live.watch('home', null, {link: state => { show = state; }});
  await new Promise(setImmediate);
  assert.equal(show.conn.homeCards.chats.data.visibility_revision, revision);
  revision = '2'.repeat(64);
  await live.refreshPath('home', true); await new Promise(setImmediate);
  assert.equal(show.conn.homeCards.items.readingAt, at);
  assert.equal(show.conn.homeCards.chats.data.visibility_revision, revision);
});

test('本人版主读口断连且 fallback.json 无关机标记时，经 wly-host-watch 确认硬关机并可在线解除', async () => {
  const {harness} = await import('./live-client-harness.mjs');
  const hostWatchUrl = 'https://wly-host-watch.password-factor-service.workers.dev/';
  let now = Date.parse('2026-12-31T12:20:00.000Z');
  const at = '2026-12-31T11:50:00.000Z', offAt = '2026-12-31T11:55:00.000Z';
  const policy = 'policy-11', rules = 'a'.repeat(64), audience = 'b'.repeat(64);
  const id = 'c'.repeat(32), file = 'd'.repeat(64);
  const flush = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise(setImmediate); };

  // 1) 目录页（fallback.json 正常无 windows_poweroff）经 external_dual_probe 确认硬关机，30s 后回 online 解除
  {
    const {live, env} = harness('backups/', true, source, 'wly0829.cn');
    env.Date = class extends Date { static now() { return now; } };
    let watchMode = 'offline', watchCalls = 0, metaCalls = 0, shown;
    env.fetch = async (url, init = {}) => {
      if (String(url).startsWith('/release-identity')) return Response.json({});
      if (url === directory) return Response.json({v: 1, policy, rules, direct_read: true, offline_generation: id,
        generations: [{id, at, routes: {backups: file}}]},
        {headers: {Date: new Date(now).toUTCString(), 'Cache-Control': 'no-store'}});
      if (String(url).endsWith('/fallback.json')) {
        metaCalls++;
        return Response.json({v: 1, seq: 2, metadata_only: true, at, publication: {policy, rules, audience}});
      }
      if (String(url).endsWith('/' + file + '.json.gz')) {
        return Response.json({v: 1, seq: 1, at, viewer: {kind: 'public'}, link: {state: 'online'}, data: {text: 'offline-pack'}});
      }
      if (url === hostWatchUrl) {
        watchCalls++;
        assert.equal(init.cache, 'no-store');
        if (watchMode === 'offline') {
          return Response.json({state: 'offline', diagnosis: 'host_offline',
            checked_at: new Date(now + 30_000).toISOString(), host_off_at: offAt});
        }
        return Response.json({state: 'online', checked_at: new Date(now).toISOString()});
      }
      return new Response(null, {status: 502});
    };
    live.watch('backups', null, {link: state => { shown = state; }});
    await flush();
    assert.equal(watchCalls, 1);
    assert.equal(shown.hostOff, true);
    assert.equal(shown.conn.stage, 'off');
    assert.match(shown.conn.say, /电脑关机了/);
    assert.equal(shown.link.basis, 'external_dual_probe');
    assert.equal(shown.link.offSince, offAt);
    assert.equal(shown.data?.text, 'offline-pack');

    // 30 秒冷却内不再重探；超过 30 秒后 wly-host-watch 报 online 即解除关机态
    const beforeCooldown = watchCalls;
    await live.refreshPath('backups', true);
    await flush();
    assert.equal(watchCalls, beforeCooldown);

    now += 31_000;
    watchMode = 'online';
    await live.refreshPath('backups', true);
    await flush();
    assert.equal(watchCalls, beforeCooldown + 1);
    assert.equal(shown.hostOff, false);
    assert.notEqual(shown.conn.stage, 'off');
    assert.doesNotMatch(shown.conn.say, /电脑关机了/);
    assert.notEqual(shown.link.basis, 'external_dual_probe');
    assert.ok(metaCalls >= 1);
  }

  // 2) fallback.json 读失败时也继续查 wly-host-watch；CORS/网络异常静默兜底，且 fixture/非正式站/隐藏页/断网绝不发请求
  {
    const {live, env} = harness('chat/?id=demo', true, source, 'wly0829.cn');
    env.Date = class extends Date { static now() { return now; } };
    let watchCalls = 0, throwWatch = true, shown;
    env.fetch = async url => {
      if (String(url).startsWith('/release-identity')) return Response.json({});
      if (String(url).endsWith('/fallback.json')) return new Response(null, {status: 503});
      if (url === hostWatchUrl) {
        watchCalls++;
        if (throwWatch) throw new TypeError('Failed to fetch');
        return Response.json({state: 'offline', checked_at: new Date(now).toISOString(), host_off_at: offAt});
      }
      return new Response(null, {status: 502});
    };
    live.watch('chats/demo', null, {link: state => { shown = state; }});
    await flush();
    assert.equal(watchCalls, 1);
    assert.equal(shown.hostOff, false);

    throwWatch = false;
    await live.refreshPath('chats/demo', true);
    await flush();
    assert.equal(watchCalls, 2);
    assert.equal(shown.hostOff, true);
    assert.equal(shown.link.basis, 'external_dual_probe');
    assert.equal(shown.link.offSince, offAt);
  }

  for (const [label, route, host, mutate] of [
    ['fixture', 'chat/?id=demo&fixture=demo', 'wly0829.cn', () => {}],
    ['non-visitor-host', 'chat/?id=demo', 'example.test', () => {}],
    ['hidden', 'chat/?id=demo', 'wly0829.cn', env => { env.document.hidden = true; }],
    ['offline-navigator', 'chat/?id=demo', 'wly0829.cn', env => { env.navigator = {onLine: false}; }],
  ]) {
    let watchCalls = 0;
    const window = {}, document = {hidden: false, addEventListener() {}, querySelector: () => null};
    const env = {window, document, location: new URL('https://' + host + '/live/' + route),
      localStorage: {getItem: key => key === 'wly-cockpit-device' ? 'x'.repeat(43) : null, setItem() {}},
      performance, URL, URLSearchParams, Intl, Date: class extends Date { static now() { return now; } },
      AbortSignal, AbortController, Headers, Response, setInterval: () => 1, setTimeout: () => 1, clearTimeout() {},
      fetch: async url => {
        if (url === hostWatchUrl) { watchCalls++; return Response.json({state: 'offline'}); }
        if (String(url).startsWith('/release-identity')) return Response.json({});
        return new Response(null, {status: 502});
      }};
    mutate(env);
    vm.runInNewContext(source, env);
    await env.window.Live.get('chats/demo');
    await flush();
    assert.equal(watchCalls, 0, `${label} must never fetch wly-host-watch`);
  }
});
