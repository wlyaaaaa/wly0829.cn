import test from 'node:test';
import assert from 'node:assert/strict';
import edge from '../edge/edgeone/edge-functions/[[path]].js';
import { harness } from './live-client-harness.mjs';

const host = 'wly0829.cn', base = 'https://live.wly0829.cn/computer-access/live/v1/';
const call = (path, headers) => edge({ request: new Request(base + path, { headers }) });
const iso = ms => new Date(ms).toISOString();
const publication = { policy: 'policy-11', rules: 'a'.repeat(64), audience: 'b'.repeat(64) };
const snapshot = () => Response.json({ v: 1, seq: 1, metadata_only: true, at: iso(Date.now()), publication });
const viewer = { kind: 'public', device: 'none' };
const ok = () => Response.json({ v: 1, viewer, data: {}, at: iso(Date.now()), seq: 1, rev: '1' });

test('智能体来源 503 原样通过边缘，网页仍在线，其他 503 仍判服务故障', async t => {
  let body;
  t.mock.method(globalThis, 'fetch', async url => url.endsWith('fallback.json') ? snapshot() : Response.json(body, { status: 503 }));
  for (const [path, error] of [['agents/startup', 'agents_startup_unavailable'], ['agents', 'agent_hooks_source_unavailable']]) {
    body = { error, text: '来源暂不可用', data: null };
    const response = await call(path, path === 'agents' ? { 'X-Cockpit-Device': 'x'.repeat(43) } : {});
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('X-Live-Connection'), null);
    assert.deepEqual(await response.clone().json(), body);
    const { live, env } = harness('agents/opening/', path === 'agents', undefined, host);
    env.fetch = async () => response;
    const state = await live.get(path);
    assert.equal(state.link.state, 'online');
    assert.equal(state.offline, false);
  }
  body = { error: 'unknown' };
  const failed = await call('agents/startup');
  assert.equal(failed.headers.get('X-Live-Connection'), 'service');
  assert.equal((await failed.json()).error, 'snapshot_metadata_only');
});

test('在线详情不占目录时间，回电脑可用 22 秒，断连仍查关机', async t => {
  const calls = [], timers = [], original = setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { timers.push(ms); return original(fn, ms); });
  let down = false;
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url.endsWith('fallback.json')) return snapshot();
    if (url.includes('host-watch')) return Response.json({ state: 'offline', diagnosis: 'host_offline',
      checked_at: iso(Date.now()), host_off_at: iso(Date.now() - 60000) });
    return down ? new Response(null, { status: 502 }) : ok();
  });
  for (const path of ['projects/example', 'projects/example/records?section=days',
    'projects/wly0829.cn/records?section=days&cursor=1', 'projects/changes?project=phone-collector',
    'projects/changes?project=personal-finance', 'automation/types/auto-repair', 'agents/startup']) {
    assert.equal((await call(path)).status, 200);
    assert.deepEqual(calls.splice(0), [base.replace('live.', 'mcp.') + path]);
    assert.deepEqual(timers.splice(0), [22000]);
  }
  down = true;
  assert.equal((await call('projects/example')).headers.get('X-Live-Connection'), 'host-off');
  assert.equal(calls.some(url => url.endsWith('index.json')), false);
});

test('初查、502 和同步 504 重读按解析完成时刻判龄，仍拒未来目录并终检', async t => {
  let now = Date.now(), status, future, confirms, origin;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('fallback.json')) return snapshot();
    if (url.includes('host-watch')) return Response.json({ state: 'online', checked_at: iso(now) });
    if (url.includes('/generations/')) return ok();
    if (!url.endsWith('index.json')) { origin++; return new Response(null, { status: status || 503 }); }
    const headers = { ETag: `"index-${status}-${future}-${origin}"` };
    if (init.headers['If-None-Match'] === headers.ETag) { confirms++; return new Response(null, { status: 304, headers }); }
    const stamp = iso(now + (future ? 1201 : 200)), listed = !status || origin;
    const index = Response.json({ v: 1, ...publication, generations: [{ id: '1'.repeat(32), at: stamp,
      published_at: stamp, routes: listed ? { items: 'f'.repeat(64) } : {} }] }, { headers });
    const read = index.arrayBuffer.bind(index);
    index.arrayBuffer = () => { now += 1200; return read(); };
    return index;
  });
  for (status of [0, 502, 504]) for (future of [false, true]) {
    confirms = origin = 0;
    const response = await call('items', status === 504 ? { 'X-Live-Origin-Sync': '1' } : {});
    assert.equal(response.status, future ? 503 : 200);
    assert.equal(response.headers.get('X-Live-Source'), future ? 'oss' : 'visitor-content');
    assert.equal(origin, status || future ? 1 : 0);
    assert.equal(confirms, future ? 0 : 1);
  }
});

test('分组失败、七天摘要与明细、旧接口共用首次读取的 28 秒', async () => {
  for (const [page, path, group] of [['items/', 'items', 'items'], ['chats/', 'chats', 'chats'],
    ['security/', 'computer/security', 'security'], ['project/?id=timeaudit', 'projects/timeaudit', 'blackbox'],
    ['automation/', 'automation']]) {
    const { live, env } = harness(page, !group, undefined, host);
    let ms = 0;
    const calls = [], start = Date.now();
    env.Date = class extends Date { static now() { return start + ms; } };
    env.AbortSignal = { timeout: delay => ({ end: ms + delay }), any: signals => signals.reduce((a, b) => a.end < b.end ? a : b) };
    env.fetch = async (url, { signal }) => {
      if (url.startsWith('/release-identity.json')) return Response.json({});
      const endpoint = group ? base : base.replace('live.', 'mcp.');
      const route = url.startsWith(endpoint) ? url.slice(endpoint.length).split('&opened=')[0] : url.split('/').at(-1);
      calls.push([route, signal.end]);
      if (route.endsWith('.state.json')) { ms += 4200; throw Error('timeout'); }
      if (route === 'automation?view=summary') { ms += 12000; return new Response(null, { status: 404 }); }
      ms += 1000;
      return ok();
    };
    await live.get(path, group ? {} : { view: 'summary' });
    const first = group ? [group + '.state.json', 4200] : ['automation?view=summary', 28000];
    const days = group === 'blackbox' ? [['projects/timeaudit/records?section=days', 28000]] : [];
    assert.deepEqual(calls, [first, [path, 28000], ...days], page);
  }
});

test('网页跳过在线详情的目录，事项组只共享页眉，对话组仍共享两份首页', async () => {
  for (const [page, path, query, first] of [
    ['', 'home', { project: 'sample' }], ['project/', 'projects/changes', { project: 'personal-finance' }],
    ['automation/work/', 'automation/types/auto-repair'], ['agents/opening/', 'agents/startup'],
    ['items/', 'home', {}, 'index.json'], ['items/', 'home', { view: 'header' }, 'items.state.json'],
    ['chats/', 'home', {}, 'chats.state.json'], ['chats/', 'home', { view: 'header' }, 'chats.state.json'],
    ['automation/category/', 'automation/runs', { category: 'ai-commitments' }, 'index.json']]) {
    const { live, env } = harness(page, false, undefined, host);
    const calls = [];
    env.fetch = async url => {
      if (url.startsWith('/release-identity.json')) return Response.json({});
      calls.push(url.startsWith(base) ? url.slice(base.length) : url.split('/').at(-1));
      return url.startsWith(base) ? ok() : new Response(null, { status: 404 });
    };
    await live.get(path, query);
    const target = path + (new URLSearchParams(query).size ? '?' + new URLSearchParams(query) : '');
    assert.deepEqual(calls, first ? [first, target] : [target], page + target);
  }
});
