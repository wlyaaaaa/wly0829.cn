import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

test('linked charts use the last position in a frame and catch up when scrolled into view', () => {
  const frames = [], observers = [], seen = [];
  const window = { LiveUI: { chartReadings(draw) { seen.push('batch'); draw(); } } };
  vm.runInNewContext(readFileSync(new URL('../site-v2/live/_lib/live-chart.js', import.meta.url), 'utf8'), {
    window, requestAnimationFrame(fn) { frames.push(fn); return frames.length; },
    IntersectionObserver: class {
      constructor(update) { observers.push(update); }
      observe() {}
      unobserve() {}
    },
  });
  const group = window.LiveChart.sync();
  function chart(label) {
    let time = null;
    return { surface: { isConnected: true }, time: () => time,
      point(t) { time = t; seen.push([label, t]); }, mark(t) { seen.push([label + ' mark', t]); } };
  }
  const big = chart('big'), mini = chart('mini');
  group.add(big); group.add(mini);
  const view = (c, isIntersecting) => observers[0]([{ target: c.surface, isIntersecting }]);
  view(big, true);
  group.fromPointer(() => { assert.fail('replaced position should not be measured'); });
  group.fromPointer(() => { seen.push('measure'); return 12; });
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.deepEqual(seen.splice(0), ['measure', 'batch', ['big', 12]]);

  view(mini, true);
  assert.deepEqual(seen.splice(0), ['batch', ['mini', 12]]);
  group.at(23); group.at(null);
  frames.shift()();
  assert.deepEqual(seen.splice(0), ['batch', ['big', null], ['mini', null]]);

  group.remove(mini);
  group.mark(10);
  assert.deepEqual(seen.splice(0), [['big mark', 10]]);
  group.at(34);
  frames.shift()();
  assert.deepEqual(seen, ['batch', ['big', 34]]);
});
