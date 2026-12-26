import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../site-v2/live/project/finance.js', import.meta.url), 'utf8');

function financePage(viewer) {
  const panel = {}, wide = {
    addEventListener(_, fn) { this.click = month => fn({ target: { closest: () => ({ dataset: { month } }) } }); },
    querySelectorAll: () => [], querySelector: () => panel,
  };
  const window = { LiveUI: { esc: String, hiddenReadingTag: () => '', html() {} }, ProjectAdditions: { missing: () => '' } };
  const document = { createElement: () => wide, addEventListener() {} };
  vm.runInNewContext(script, { window, document });
  const page = window.ProjectPages['personal-finance'];
  const text = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return {
    render(spending, headline) {
      const data = page.adapt({ sections: [{ id: 'spending', metrics: [{ id: 'spending', value: spending }, { id: 'headline', value: headline }] }] });
      page.board(data, viewer, () => ({ head: { querySelector: () => null } }), { classList: { add() {} }, before() {} });
      return text(page.strip(data, viewer));
    },
    read(month) { if (month) wide.click(month); return text(panel.innerHTML); },
    chart: () => text(wide.innerHTML),
  };
}

function monthlyPanel(viewer, direction, top) {
  const delta = { less: -50, more: 50, same: 0 }[direction];
  const month = { month: '2026-09', total: 600 + delta, height: 1,
    vs_prev3: { direction, delta: viewer === 'owner' ? delta : null, top } };
  const spending = { months: [month], provisional: [{ ...month, month: '2026-10' }], current: { ...month, month: '2026-11' } };
  const page = financePage(viewer);
  page.render(spending);
  return page.read;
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

test('跨年暂计不重加通知，日报缺口不改变正式账期，补齐后首格和所选月一起更新', () => {
  const page = financePage('owner');
  const nov = { month: '2026-11', total: 610 };
  const dec = { month: '2026-12', total: 830, notice_total: 70,
    sources: [{ name: '银行卡', through: '2026-12-30', basis: '银行每日邮件（末笔）' },
      { name: '支付宝', through: '2026-12-28', basis: '已计入手机付款通知，等正式账单补齐' }] };
  const jan = { month: '2027-01', total: 320, notice_total: 30, foreign_totals: { USD: 23 },
    sources: [{ name: '甲卡', through: '2026-12-30', basis: '银行每日邮件' },
      { name: '乙卡', through: '2026-12-31', basis: '银行每日邮件' }] };
  const pending = { complete_through: '2026-11-30', pending_sources: [{ name: '银行卡', through: '2026-11-30' }] };
  assert.match(page.render({ ...pending, months: [nov], provisional: [dec], current: jan, daily_gap: true },
    { label: '11月花了', amount: 610 }), /11月花了¥610/);
  assert.match(page.chart(), /正式账单已齐至2026年11月30日.*银行日报暂时读不到.*银行卡只齐到2026年11月30日/);
  assert.match(page.read(), /11月¥610/);
  assert.match(page.read('2027-01'), /已含手机通知暂计的 ¥30\.00.*USD 23\.00.*1 月到目前¥320/);
  assert.match(page.read(), /甲卡按银行每日邮件暂计到 12月30日.*乙卡按银行每日邮件暂计到 12月31日/);
  assert.match(page.read('2026-12'), /银行卡按银行每日邮件暂计，最近一笔在2026年12月30日.*已含手机通知暂计的 ¥70\.00.*12月暂计¥830/);
  assert.match(page.read(), /支付宝（已计入手机付款通知，等正式账单补齐），最近一笔在2026年12月28日。/);
  const closed = { month: dec.month, total: 854 };
  assert.match(page.render({ months: [nov, closed], current: { ...jan, sources: [] }, complete_through: '2026-12-31' },
    { label: '12月花了', amount: 854 }), /12月花了¥854/);
  assert.match(page.read(), /12月¥854/);
  assert.doesNotMatch(page.read() + page.chart(), /暂计|日报暂时读不到|¥830/);

  const visitor = financePage('public');
  const spendingPublic = { ...pending, months: [{ month: nov.month, height: 0.7 }],
    provisional: [{ month: dec.month, height: 1, sources: dec.sources }], current: { month: jan.month, height: 0.4 } };
  const strip = visitor.render(spendingPublic, { label: '11月花了' });
  assert.match(strip, /11月花了••••/);
  assert.match(visitor.read(dec.month), /支付宝（已计入手机付款通知，等正式账单补齐）.*12月暂计••••/);
  assert.doesNotMatch(strip + visitor.chart() + visitor.read() + visitor.read(jan.month), /¥|USD|已含手机通知|银行日报暂时读不到/);
});
