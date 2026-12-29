import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const fonts = new URL('../dist/公用/fonts/', import.meta.url);
const read = name => readFileSync(new URL(name, fonts), 'utf8');

test('实况固定文字不用补字表，新增汉字按范围取一次，并保留全部字重', () => {
  const files = readdirSync(fonts);
  const loader = files.find(name => /^live-[a-f0-9]+\.js$/.test(name));
  const html = readFileSync(new URL('../dist/live/index.html', import.meta.url), 'utf8');
  assert.ok(html.includes(loader));
  assert.doesNotMatch(html, /live-[a-f0-9]{16}\.css/);
  let observe, input;
  const links = [];
  const text = data => ({ nodeType: 3, data });
  runInNewContext(read(loader), {
    Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    MutationObserver: class { constructor(fn) { observe = fn; } observe() {} },
    document: {
      body: text('实况首页 123'),
      createElement: () => ({ addEventListener() {} }),
      head: { append(link) { links.push(link.href); } },
      addEventListener(type, fn) { if (type === 'input') input = fn; }
    }
  });
  assert.deepEqual(links, []);
  const sheets = files.filter(name => /^live-[a-f0-9]+\.css$/.test(name));
  for (const name of sheets) {
    const css = read(name);
    assert.ok(Buffer.byteLength(css) < 15 * 1024, name);
    const cp = parseInt(css.match(/unicode-range:U\+([\dA-F]+)/)[1], 16);
    if (cp < 32) continue;
    const char = String.fromCodePoint(cp);
    const count = links.length;
    observe([{ type: 'childList', addedNodes: [text(char)] }]);
    observe([{ type: 'characterData', target: text(char) }]);
    input({ target: { matches: () => true, value: char } });
    assert.equal(links.length, count + 1, name);
    assert.ok(links.at(-1).endsWith(name), name);
    for (const weight of ['400 500', '600 700', '800 900']) assert.ok(css.includes('font-weight:' + weight));
    assert.ok(css.includes('SiteSansBlack'));
  }
  assert.ok(links.length);
});
