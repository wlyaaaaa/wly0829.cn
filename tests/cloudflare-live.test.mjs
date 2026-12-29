import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import worker from '../edge/cloudflare/worker.js';

const base = 'https://live.wly0829.cn/computer-access/live/v1/';
const env = { LIVE_ORIGIN: 'https://origin.invalid' };
const device = 'x'.repeat(43), origin = 'https://wly0829.cn';
const headers = { Origin: origin, 'X-Cockpit-Device': device, Cookie: 'test=1', 'If-None-Match': 'W/"tag"' };
const quota = '<html>Edge function quota exceeded</html>';

test('Worker preserves the route, CORS and device header boundaries of the live handler', async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init });
    return Response.json({ ok: true }, { headers: { 'Set-Cookie': 'test=2', ETag: '"tag"' } });
  });
  for (const [path, method, expected] of [['home', 'OPTIONS', 204], ['home', 'POST', 405],
    ['/index.html', 'GET', 404], ['/computer-access/api/status', 'GET', 404], ['pages/home-v1', 'GET', 404],
    ['home?refresh=1', 'GET', 200]]) {
    const response = await worker.fetch(new Request(new URL(path, base), { method, headers }), env);
    assert.equal(response.status, expected);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.match(response.headers.get('Access-Control-Allow-Headers'), /X-Cockpit-Device/);
    assert.equal(response.headers.has('Set-Cookie'), false);
  }
  assert.equal(calls.length, 1);
  const [{ url, init }] = calls;
  assert.equal(url, env.LIVE_ORIGIN + '/computer-access/live/v1/home?refresh=1');
  assert.equal(init.headers['X-Cockpit-Device'], device);
  assert.equal(init.headers['If-None-Match'], '"tag"');
  assert.equal(new Headers(init.headers).has('Cookie'), false);
  assert.ok(!('eo' in init) && init.signal instanceof AbortSignal);
  const foreign = await worker.fetch(new Request(base + 'home', { headers: { ...headers, Origin: 'https://other.invalid',
    'X-Cockpit-Device': 'bad' } }), env);
  assert.equal(foreign.headers.has('Access-Control-Allow-Origin'), false);
  assert.equal(calls[1].init.headers['X-Cockpit-Device'], undefined);
});

test('Worker matches origin failures and never caches 429/502/503/504', async t => {
  let status, requests = 0;
  t.mock.method(Date, 'now', () => 1800000000000);
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.cache, 'no-store');
    if (!url.startsWith(env.LIVE_ORIGIN)) return new Response(null, { status: 404 });
    requests++;
    return status === 429 ? new Response(quota, { status, headers: { 'Content-Type': 'text/html' } })
      : Response.json({ error: 'live_source_unavailable' }, { status });
  });
  for (status of [429, 502, 503, 504]) {
    const request = new Request(base + 'home', { headers });
    const response = await worker.fetch(request, env);
    assert.equal(response.status, status === 429 ? 429 : 503);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    if (status === 429) assert.equal(await response.text(), quota);
    else if (status === 503) assert.deepEqual(await response.json(), { error: 'live_source_unavailable' });
    else {
      assert.equal(response.headers.get('X-Live-Connection'), 'unreachable');
      assert.equal((await response.json()).error, 'snapshot_unavailable');
    }
  }
  assert.equal(requests, 4);
});

test('Worker cancels an unresponsive origin and honors the original client gzip preference', async t => {
  const request = new Request(base + 'home', { headers: { ...headers, 'Accept-Encoding': 'br, gzip' } });
  const original = setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => original(fn, ms === 22000 ? 0 : ms));
  let cancelled = false;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (!url.startsWith(env.LIVE_ORIGIN)) return new Response(null, { status: 404 });
    if (cancelled) return new Response(gzipSync('{"ok":true}'), { headers: { 'Content-Encoding': 'gzip' } });
    return new Promise((_, reject) => init.signal.addEventListener('abort', () => { cancelled = true; reject(init.signal.reason); }));
  });
  assert.equal((await worker.fetch(request, env)).status, 503);
  assert.ok(cancelled);
  request.cf = {};
  const plain = await worker.fetch(request, env);
  assert.equal(plain.headers.get('Content-Encoding'), null);
  assert.deepEqual(await plain.json(), { ok: true });
  request.cf = { clientAcceptEncoding: 'identity' };
  assert.deepEqual(await (await worker.fetch(request, env)).json(), { ok: true });
  request.cf.clientAcceptEncoding = 'gzip';
  const packed = await worker.fetch(request, env);
  assert.equal(packed.headers.get('Content-Encoding'), 'gzip');
  assert.deepEqual(Buffer.from(await packed.arrayBuffer()), gzipSync('{"ok":true}'));
});
