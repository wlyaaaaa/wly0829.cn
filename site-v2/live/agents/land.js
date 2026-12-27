// 实况 · 智能体页：从首页智能体卡点某一家进来（?family=claude|codex|antigravity；后台旧链接带 ?host= 的也认）时，把这一家亮成绿框：
// 落在“三家干了多少”（#hours，首页那一行写的是这一家今天实际干了几小时）就亮分时图里这一家的图例或对应的横条；落在“报了估时的活”（#work）就亮这一家那张卡。
// 滚动由 page.js 认网址里的 #。页面每轮读数整块重画，重画后再亮回去；只第一次淡入，之后不再重播，免得每轮闪一下。
(() => {
  'use strict';
  const entrySearch = location.search;
  const p = new URLSearchParams(entrySearch), host = String(p.get('family') || p.get('host') || '').toLowerCase();
  if (!/^(claude|codex|antigravity)$/.test(host) || p.get('only') === '1') return;
  const root = document.getElementById('tp-root');
  if (!root) return;
  const hours = location.hash === '#hours';
  const target = hours ? `#hours [data-hours-host="${host}"]` : `#work .ag-work[data-host="${host}"]`;
  let first = true, marked;
  const mark = () => {
    // 「今日实干」在同一页切到单家，前进、后退时筛选相同的两条记录也可能不重画。
    const el = location.search === entrySearch
      ? root.querySelector(target) ?? (hours ? root.querySelector(`#hours .ag-hpick[data-pick="${host}"]`) : null) : null;
    if (marked && marked !== el) marked.classList.remove('notice-target');
    marked = el;
    if (!el || el.classList.contains('notice-target')) return;
    if (!first) el.style.animation = 'none';
    el.classList.add('notice-target');
    first = false;
  };
  new MutationObserver(mark).observe(root, { childList: true, subtree: true });
  addEventListener('popstate', mark);
  mark();
})();
