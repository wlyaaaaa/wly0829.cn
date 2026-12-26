import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../site-v2/live/project/finance.js', import.meta.url), 'utf8');

function monthlyPanel(viewer, direction, top) {
  const panel = {}, wide = {
    addEventListener(_, fn) { this.click = month => fn({ target: { closest: () => ({ dataset: { month } }) } }); },
    querySelectorAll: () => [], querySelector: () => panel,
  };
  const window = { LiveUI: { esc: String, hiddenReadingTag: () => '', html() {} }, ProjectAdditions: { missing: () => '' } };
  const document = { createElement: () => wide, addEventListener() {} };
  vm.runInNewContext(script, { window, document });
  const delta = { less: -50, more: 50, same: 0 }[direction];
  const month = { month: '2026-09', total: 600 + delta, height: 1,
    vs_prev3: { direction, delta: viewer === 'owner' ? delta : null, top } };
  const spending = { months: [month], provisional: [{ ...month, month: '2026-10' }], current: { ...month, month: '2026-11' } };
  window.ProjectPages['personal-finance'].board({ finance: { spending } }, viewer,
    () => ({ head: { querySelector: () => null } }), { classList: { add() {} }, before() {} });
  return month => {
    if (month) wide.click(month);
    return panel.innerHTML.replace(/<[^>]+>/g, '');
  };
}

test('整月总额和变动最大的类别分开讲，两版都不推断类别方向', () => {
  // 餐饮 +100、出行 −80、日用 −70，合计 −50。反向时仍然是餐饮的变动最大。
  for (const viewer of ['owner', 'public']) {
    for (const [direction, word] of [['less', '少'], ['more', '多'], ['same', '差不多']]) {
      const read = monthlyPanel(viewer, direction, '餐饮');
      const amount = viewer === 'owner' ? '¥50' : '••••';
      assert.ok(read().includes(`平均${word}${direction === 'same' ? '' : ' ' + amount}。金额变化最大的是 餐饮。`));
      if (viewer === 'public') assert.doesNotMatch(read(), /¥|550|650/);
      for (const month of ['2026-10', '2026-11']) assert.doesNotMatch(read(month), /平均|变化最大/);
    }
    assert.doesNotMatch(monthlyPanel(viewer, 'less', null)(), /变化最大/);
  }
});
