import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
test('power and stutter bars keep all rectangles within the plot while resizing', () => {
  let width, hover, highlight;
  const node = (_, tag) => ({
    get clientWidth() { return width; }, clientHeight: 140, style: {}, children: [],
    classList: { add() {}, remove() {}, toggle() {} }, get firstElementChild() { return node(); },
    append() {}, replaceChildren() {}, querySelector: s => s === '.vz-bars__hl' ? highlight : node(),
    querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, width }),
    setAttribute(k, v) {
      if (tag === 'rect' && k === 'width') assert.ok(v >= 0, 'negative width ' + v);
      if (v === 'vz-bars__hl') highlight = this;
      this[k] = v;
    },
  });
  const window = { LiveUI: { esc: String, html() {}, pointing(_, fn) { hover = fn; } } };
  vm.runInNewContext(readFileSync(new URL('../site-v2/live/_lib/live-viz.js', import.meta.url), 'utf8'),
    { window, document: { createElementNS: node }, ResizeObserver: class { observe() {} } });
  for (const [n, w] of [[30, 132], [7, 52], [7, 413], [30, 32]]) {
    width = w; highlight = null;
    window.LiveViz.bars(node(), { unit: n === 7 ? '次' : '度', stack: n === 7, series: [{ id: 'a' }] })
      .set({ labels: Array(n).fill({}), values: { a: [0, 1] } });
    hover({ clientX: w - .1 });
    assert.ok(w <= 46 ? !highlight : highlight.width > 0 && highlight.x + highlight.width <= w);
  }
});
