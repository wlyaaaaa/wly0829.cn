import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
test('本人手册的目录、篇目和重试各有完整时限，撤权后立即退回公开稿', async () => {
  const source = readFileSync(new URL('../site-v2/first-layer/guides-page/guides.js', import.meta.url), 'utf8');
  const item = { slug: 'example', visibility: 'D', devices: [] };
  const data = { schema: 'wly.owner-guides.v1', version: 'G-0123456789ab', catalog: [item], item };
  const shown = [], budgets = [], paths = [], statuses = [200, 503, 200, 404];
  const noop = () => {}, node = { children: [], childNodes: [], parentElement: {}, style: {}, dataset: { slug: item.slug }, addEventListener: noop,
    querySelector: s => s.includes('.swim') ? null : node, querySelectorAll: () => [], cloneNode: () => node,
    append: noop, insertBefore: noop, removeAttribute: noop, setAttribute: noop, replaceChildren: noop, toggleAttribute: noop };
  let poll;
  vm.runInNewContext(source, {
    document: { ...node, createElement: () => node }, location: { hostname: 'wly0829.cn', hash: '' }, URLSearchParams,
    localStorage: { getItem: () => 'x'.repeat(43) }, navigator: { onLine: true }, addEventListener: noop, requestAnimationFrame: noop,
    window: { LiveView: { isPublic: () => false, shown: kind => shown.push(kind), owner: noop } },
    AbortController, AbortSignal: { any: AbortSignal.any, timeout(ms) { budgets.push(ms); return AbortSignal.timeout(ms); } },
    fetch: async url => { paths.push(url.split('guides/')[1]); return { status: statuses.shift(), json: async () => data }; },
    clearTimeout: noop, setTimeout: (fn, ms) => ms < 15000 ? queueMicrotask(fn) : (poll = fn)
  });
  await new Promise(setImmediate);
  assert.deepEqual(paths, ['catalog', ...Array(2).fill('item/example?version=' + data.version)]);
  assert.ok(budgets.length === 3 && budgets.every(ms => ms >= 8000));
  assert.deepEqual(shown, ['owner']);
  await poll();
  assert.deepEqual([shown, paths.length], [['owner', 'public'], 4]);
});
