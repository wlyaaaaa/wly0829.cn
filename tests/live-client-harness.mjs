import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

export const src = path => readFileSync(new URL('../site-v2/live/' + path + '.js', import.meta.url), 'utf8');
export function harness(route, owner = false, script = src('_lib/live-client'), host = 'example.test') {
  const calls = [], window = {}, document = { addEventListener() {}, querySelector: () => null };
  const env = { window, document, location: new URL('https://' + (owner ? 'wly0829.cn' : host) + '/live/' + route),
    localStorage: { getItem: key => owner && key === 'wly-cockpit-device' ? 'x'.repeat(43) : null, setItem() {} },
    performance, URL, URLSearchParams, Intl, Date, AbortSignal, AbortController, Headers, Response,
    setInterval: () => 1, setTimeout: () => 1, clearTimeout() {},
    fetch: (url, init) => String(url).startsWith('/release-identity') ? Promise.resolve(Response.json({}))
      : new Promise(resolve => calls.push({ url: String(url), headers: init.headers, resolve })) };
  runInNewContext(script, env);
  return { live: window.Live, calls, env };
}
