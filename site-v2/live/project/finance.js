// 账房先生（/live/project/?id=personal-finance）自己的几块；page.js 只在三处接进来：adapt 改这一页的数据、strip 加关键数字第一格、board 加卡。
// 第一格“〈最近整月〉花了”；通栏“每月花多少、花在哪”（整月堆叠柱、暂计月和本月虚线柱，点柱子看这个月）；
// 左下“钱现在有多少”（三个大数、五行账户、长期分期、对账）；右下照旧“最近改动”（page.js 画）。原来“各部分新到哪天”“账上管着什么”“更多数据”三张卡不画。
// 来源不同、新到日子不一样的数，每个都写“截止 X月X日”。访客版同一套页面、同一份接口：后台给访客的金额是 null，这里在原位画“••••”（柱顶金额也是，本人 11-27 22:55；纵轴照旧不写数）；
// 三处沿用原位紫签，分别说明对方看不到哪项金额。
// 数在哪：项目详情 sections 里 id="spending" 那一节的 spending、headline 两项的 value；id="balance" 那一节的 balance 一项的 value（字段见单子）。
(() => {
  'use strict';
  const U = window.LiveUI, esc = U.esc;
  const DROP = new Set(['freshness', 'coverage', 'more-data', 'spending', 'balance']);   // 这页不按通用卡画的几节
  const DOTS = '<span class="fin-dots">••••</span>';

  // —— 数怎么写 ——
  const finite = n => typeof n === 'number' && Number.isFinite(n);
  const yuan = n => `${n < 0 ? '−' : ''}¥${Math.round(Math.abs(n)).toLocaleString('zh-CN')}`;
  // 金额：有数写数；访客那份是 null，画“••••”；本人回包缺数时标待补
  const money = (n, viewer) => viewer !== 'owner' ? DOTS : finite(n) ? esc(yuan(n)) : `<span class="fin-miss">${esc(window.ProjectAdditions.missing())}</span>`;
  const kilo = n => n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n));
  const ymd = s => /^(\d{4})-(\d\d)-(\d\d)/.exec(s || '');
  const md = s => { const m = ymd(s); return m ? `${+m[2]}月${+m[3]}日` : ''; };
  const cutoff = s => md(s) ? `截止 ${md(s)}` : '';
  const isMonth = s => /^\d{4}-\d\d$/.test(s || '');
  const monthNo = ym => +String(ym).slice(5, 7);
  const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  const pct = share => !finite(share) ? '' : share > 0 && share < 0.005 ? '<1%' : `${Math.round(Math.max(0, share) * 100)}%`;
  const nice = x => { const p = 10 ** Math.floor(Math.log10(x)), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };

  // —— 访客看不到：用全站那个紫色小签；访客版也挂（本人 11-27 05:43），说明里写清藏的是什么 ——
  const TAGS = {
    spend: ['消费金额', '月份、柱子的高低和各类占比', '具体金额'],
    month: ['当月各类金额', '月份和各类消费占比', '每一类的金额'],
    balance: ['余额和欠款', '账户类别和截止日期，有公开依据时也能查看', '余额和欠款'],
  };
  const tag = (key, viewer) => {
    const [what, visible, hidden] = TAGS[key];
    return U.hiddenReadingTag(what, viewer, `访客能看到${visible}${key === 'balance' ? '。' : '，'}${hidden}只给${viewer === 'owner' ? '你' : '本人'}看。`, '访客看不到' + what);
  };

  // —— 类别颜色：彩色但柔和；同一类在每根柱子、图例、面板里一个颜色；“没分清”灰色、总在最上面 ——
  const ORDER = ['餐饮', '交通', '休闲娱乐', '旅行住宿', '购物', 'AI 订阅和海外', '医疗', '分期每月还的'];
  const COLOR = { 餐饮: '#f2a1a7', 交通: '#92b7ee', 休闲娱乐: '#b9a3ef', 旅行住宿: '#f4cf73', 购物: '#f2afd3', 'AI 订阅和海外': '#85d5bd', 医疗: '#8ed0e6', 分期每月还的: '#dcc2a2', 没分清: '#cccbd3' };
  const SPARE = ['#f0b98a', '#a8d08d', '#6fc2bd', '#c79fc8', '#a9b3c9', '#d9c38a', '#e6a28f', '#9bc7a6'];   // 后台新出的类（课程、房租水电……）按出现先后配
  const gapText = reason => typeof reason === 'string' && reason.trim()
    ? `${reason.trim()}，暂时没法按类拆。` : '这个月暂时没法按类拆。';
  const GAP_COLOR = '#d9d8de';
  function palette(months) {
    const seen = [];
    for (const m of months) for (const c of m.categories || []) if (c?.name && !seen.includes(c.name)) seen.push(c.name);
    const rank = name => name === '没分清' ? 1e3 : ORDER.includes(name) ? ORDER.indexOf(name) : 100 + seen.indexOf(name);
    const names = seen.sort((a, b) => rank(a) - rank(b));
    let spare = 0;
    const color = Object.fromEntries(names.map(name => [name, COLOR[name] || SPARE[spare++ % SPARE.length]]));
    return { names, color, rank };
  }

  // —— 数据：取出这页的三样（消费在 sections 的 spending 一节；余额在详情顶层 balance，没有再找 sections 的 balance 一节），再去掉不按通用卡画的几节 ——
  function metricValue(sections, sectionId, metricId, test) {
    const metrics = sections.find(s => s?.id === sectionId)?.metrics || [];
    const m = metrics.find(x => x?.id === metricId) || (test ? metrics.find(x => test(x?.value)) : null);
    return m?.value && typeof m.value === 'object' ? m.value : null;
  }
  const isBalance = v => !!v && typeof v === 'object' && Array.isArray(v.accounts);
  function adapt(raw) {
    const sections = Array.isArray(raw.sections) ? raw.sections : [];
    const finance = {
      spending: metricValue(sections, 'spending', 'spending', v => Array.isArray(v?.months)),
      headline: metricValue(sections, 'spending', 'headline'),
      balance: isBalance(raw.balance) ? raw.balance : metricValue(sections, 'balance', 'balance', isBalance),
    };
    const dropped = sections.filter(s => DROP.has(s?.id));
    return {
      ...raw, headline: null, finance,   // 首格由 strip 画；data.headline 指向的那项在 spending 一节里
      links: (raw.links || []).filter(l => l?.id !== 'spending'),   // “消费记录在我的说明书 ›”不要了（本人批准的图）
      sections: sections.filter(s => !DROP.has(s?.id)),
      hidden: finite(raw.hidden) ? Math.max(0, raw.hidden - dropped.reduce((n, s) => n + (finite(s.hidden) ? s.hidden : 0), 0)) : raw.hidden,
    };
  }

  // —— 关键数字第一格：“10月花了 ¥14,722”（整月的数，截止日期写在消费卡底，不在这里重复）——
  function strip(d, viewer) {
    const h = d.finance?.headline, sp = d.finance?.spending, last = Array.isArray(sp?.months) ? sp.months.filter(m => isMonth(m?.month)).at(-1) : null;
    if (!h && !last) return '';
    const label = h?.label || `${monthNo(last.month)}月花了`;
    const amount = finite(h?.amount) ? h.amount : h ? null : last.total;
    const v = viewer === 'owner' && finite(amount) ? `<b>${esc(yuan(amount))}</b>` : money(null, viewer);
    return `<div class="pj-cell fin-cell" title="${esc(label)}"><span class="pj-cell__k">${esc(label)}${viewer === 'owner' && !finite(amount) ? '' : tag('spend', viewer)}</span><span class="pj-cell__v">${v}</span></div>`;
  }

  // —— 本月各处新到哪天：同一天、同一依据的合成一句；本月一笔都没算进去的那处（through 早于本月 1 号）照后台那句原样写 ——
  function sourceLines(cur) {
    const start = `${cur.month}-01`, groups = [];
    for (const s of cur.sources || []) {
      if (!s?.name) continue;
      const early = !ymd(s.through) || s.through < start, key = `${s.through || ''}|${s.basis || ''}`;
      const g = groups.find(x => x.key === key);
      if (g) g.names.push(s.name); else groups.push({ key, early, names: [s.name], through: s.through, basis: s.basis });
    }
    return groups.map(({ names, early, through, basis }) => {
      const who = names.join('、');
      if (basis?.startsWith('正式账单到')) return `${who}的${basis}`;
      if (basis === '银行每日邮件' && md(through)) return `${who}按${basis}暂计到 ${md(through)}${early ? '，本月还没算进去' : ''}`;
      if (early) return who + (basis || `${cutoff(through)}，本月还没算进去`);
      return `${who}${cutoff(through)}${!basis ? '' : /[（(]/.test(basis) ? `，${basis}` : `（${basis}）`}`;
    });
  }

  // —— 卡名下两行笔数（本人 11-27 14:54 照图）：近 13 个月、有记录以来；后台 purchase_counts 两组 {from, through, count, count_at_least_100}，哪组缺就不写那行 ——
  const ym = s => { const m = ymd(s); return m ? `${m[1]}年${+m[2]}月起` : ''; };
  function dated(s, cur) {
    const date = md(s);
    return date && cur && !s.startsWith(cur.month.slice(0, 4)) ? s.slice(0, 4) + '年' + date : date;
  }
  function countLines(pc, cur) {
    const ok = g => g && finite(g.count) && finite(g.count_at_least_100);
    const n = x => Math.round(x).toLocaleString('zh-CN');
    const r = pc?.recent_13_months, all = pc?.since_first_purchase, lines = [];
    const through = dated(r?.through, cur);
    if (ok(r)) lines.push(`近 13 个月 ${n(r.count)} 笔消费，其中 100 元以上 ${n(r.count_at_least_100)} 笔${through ? ` · 最近一笔 ${through}` : ''}`);
    if (ok(all)) lines.push(`有记录以来 ${n(all.count)} 笔消费，其中 100 元以上 ${n(all.count_at_least_100)} 笔${ym(all.from) ? `（${ym(all.from)}）` : ''}`);
    return lines.map(t => `<p class="fin-count">${esc(t)}</p>`).join('');
  }

  // 正式账单只认连续覆盖的日期。每日邮件即使有月底的消费，也不代表整月对齐。
  function shortfalls(sp, month, cur) {
    const end = new Date(Date.UTC(+month.slice(0, 4), monthNo(month), 0)).toISOString().slice(0, 10);
    return (sp.pending_sources || []).filter(s => s?.name && (!ymd(s.through) || s.through < end))
      .map(s => ymd(s.through) ? `${s.name}只齐到${dated(s.through, cur)}` : `${s.name}账单还没齐`);
  }
  function pendingNote(sp, cur, provisional) {
    if (!cur || !ymd(sp.complete_through)) return '';
    const offset = (s, n) => new Date(Date.UTC(+s.slice(0, 4), monthNo(s) - 1 + n, 1)).toISOString().slice(0, 7);
    const first = offset(sp.complete_through, 1), last = offset(cur.month, -1);
    if (first > last) return '';
    const sameYear = first.slice(0, 4) === cur.month.slice(0, 4);
    const label = s => `${sameYear ? '' : s.slice(0, 4) + '年'}${monthNo(s)}月`;
    const range = first === last ? label(first) : `${label(first)}至${label(last)}`;
    const gaps = shortfalls(sp, last, cur);
    return `${range}正式账单未齐，${provisional.length ? '按已有记录暂计' : '暂未列入图中'}${gaps.length ? '（' + gaps.join('，') + '）' : ''}`;
  }

  // —— 每月花多少、花在哪：一张通栏卡，放在两栏卡片上面 ——
  let wide = null, drawn = '', picked = null, shown = null;
  function spending(d, viewer, board) {
    const sp = d.finance?.spending;
    const months = Array.isArray(sp?.months) ? sp.months.filter(m => isMonth(m?.month)) : [];
    const cur = isMonth(sp?.current?.month) ? sp.current : null;
    const provisional = Array.isArray(sp?.provisional) ? sp.provisional.filter(m => isMonth(m?.month)) : [];
    const all = [...months, ...provisional];
    if (cur) all.push(cur);
    if (!all.length) { wide?.remove(); wide = null; drawn = ''; return; }
    if (!wide) {
      wide = document.createElement('section');
      wide.className = 'pj-card glass fin-spend is-in'; wide.id = 'finance-spending';
      wide.addEventListener('click', e => { const bar = e.target.closest?.('.fin-bar'); if (bar && shown) { picked = bar.dataset.month; pick(); } });
    }
    if (wide.nextElementSibling !== board || wide.parentNode !== board.parentNode) board.before(wide);
    const sig = JSON.stringify([sp, viewer]);
    if (sig === drawn) return;
    drawn = sig;
    const pal = palette(all), partial = new Set(provisional);
    shown = { sp, all, cur, partial, viewer, pal, defaultMonth: (months.at(-1) || all.at(-1)).month };
    if (picked && !all.some(m => m.month === picked)) picked = null;
    const legend = pal.names.map(name => `<li><i class="fin-chip" style="--c:${pal.color[name]}"></i>${esc(name)}</li>`).join('');
    const currentSources = cur ? sourceLines(cur) : [];
    const foot = [sp.complete_through && `四处正式账单已齐至${dated(sp.complete_through, cur)}`,
      viewer === 'owner' && sp.daily_gap && '本地银行日报暂时读不到，暂计金额可能不全',
      pendingNote(sp, cur, provisional), currentSources.length && `${monthNo(cur.month)}月：${currentSources.join('；')}`].filter(Boolean).map(esc).join(' · ');
    const counts = countLines(sp.purchase_counts, cur);
    wide.innerHTML = `<div class="fin-head${counts ? ' has-counts' : ''}"><div class="fin-head__main"><b class="fin-title">每月花多少、花在哪（图中共 ${all.length} 个月）</b>${counts}</div>${legend ? `<ul class="fin-legend">${legend}</ul>` : ''}</div>
      <div class="fin-body">${chart(shown)}<div class="fin-panel" aria-live="polite"></div></div>${foot ? `<p class="fin-foot">${foot}</p>` : ''}`;
    pick();
  }
  function chart({ all, cur, partial, viewer, pal }) {
    const owner = viewer === 'owner';
    // 本人按人民币原额定纵轴，访客用后台给的相对高度。整月、暂计月和本月共用一个比例。
    const value = m => Math.max(0, (owner ? m.total : m.height) ?? 0);
    const peak = Math.max(...all.map(value)), fill = 0.88;
    const frac = m => peak ? value(m) / peak * fill : 0;
    const top = owner ? peak / fill : 0, step = top ? nice(top / 10) : 0, ticks = [];
    if (step) for (let v = 0; v <= top + 1e-6; v += step) ticks.push(v);
    const lines = step ? ticks.map(v => v / top) : [1, 2, 3, 4, 5, 6, 7, 8].map(i => i / 8);
    const yAxis = `<div class="fin-y" aria-hidden="true">${step ? ticks.map(v => `<span style="--y:${(v / top * 100).toFixed(2)}%">${v ? kilo(v) : '0'}</span>`).join('') : ''}</div>`;
    const grid = `<div class="fin-grid" aria-hidden="true">${lines.filter(y => y > 0).map(y => `<i style="--y:${(y * 100).toFixed(2)}%"></i>`).join('')}</div>`;
    const bar = (m, i) => {
      const cats = (m.categories || []).filter(c => c?.name).map(c => {
        const share = finite(c.share) ? c.share : finite(c.amount) && finite(m.total) && m.total > 0 ? c.amount / m.total : 0;
        return { name: c.name, w: finite(c.amount) && c.amount < 0 ? 0 : Math.max(0, share) };   // 万一出现负数：按 0 画，面板里写原数
      }).filter(c => c.w > 0).sort((a, b) => pal.rank(a.name) - pal.rank(b.name));
      const sum = cats.reduce((n, c) => n + c.w, 0), gap = !cats.length && m.category_gap;   // 没法按类拆的月：一整根浅灰
      const segs = gap ? `<i style="--c:${GAP_COLOR};--s:100%" title="${esc(gapText(gap))}"></i>` : cats.map(c => `<i style="--c:${pal.color[c.name]};--s:${(c.w / sum * 100).toFixed(2)}%" title="${esc(c.name)}"></i>`).join('');
      const state = m === cur ? '未过完' : partial.has(m) ? '暂计' : '';
      const year = !i || monthNo(m.month) === 1 ? `<span class="fin-bar__year">${m.month.slice(0, 4)}</span>` : '';
      const label = `<span>${monthNo(m.month)}月</span>${state ? `<span>${state}</span>` : ''}${year}`;
      const amount = owner && finite(m.total) ? `，${yuan(m.total)}` : '';
      const topText = !owner ? DOTS : finite(m.total) ? kilo(m.total) : '待补';
      const style = m === cur ? ' is-current' : state ? ' is-provisional' : '';
      return `<button type="button" class="fin-bar${style}${gap ? ' is-gap' : ''}" data-month="${m.month}" aria-pressed="false" aria-label="${esc(m.month + state + amount)}">
        <span class="fin-bar__plot"><span class="fin-bar__top">${topText}</span><span class="fin-bar__stack" style="--h:${(frac(m) * 100).toFixed(2)}%">${segs}</span></span>
        <span class="fin-bar__x">${label}</span></button>`;
    };
    return `<div class="fin-chart${step ? '' : ' is-bare'}">${yAxis}<div class="fin-bars" style="--n:${all.length}">${grid}${all.map(bar).join('')}</div></div>`;
  }
  // 选中一根：描边、右边面板换成这个月
  function pick() {
    if (!wide || !shown) return;
    const month = picked ?? shown.defaultMonth;
    for (const b of wide.querySelectorAll('.fin-bar')) b.setAttribute('aria-pressed', String(b.dataset.month === month));
    const m = shown.all.find(x => x.month === month);
    const panel = wide.querySelector('.fin-panel');
    if (panel) panel.innerHTML = m ? panelHtml(m, shown) : '';
  }
  function panelHtml(m, { sp, all, cur, partial, viewer, pal }) {
    const owner = viewer === 'owner', pending = partial.has(m), isCur = m === cur;
    const sameYear = all.at(-1).month.slice(0, 4) === m.month.slice(0, 4);
    const name = `${sameYear ? `${monthNo(m.month)} 月` : `${m.month.slice(0, 4)}年${monthNo(m.month)}月`}${isCur ? '到目前' : pending ? '暂计' : ''}`;
    const sources = isCur ? sourceLines(m) : [];
    if (pending) {
      const gaps = shortfalls(sp, m.month, cur);
      sources.push(`正式账单未齐${gaps.length ? '，' + gaps.join('，') : ''}。`);
      for (const s of m.sources || []) if (s?.name && ymd(s.through)) {
        const basis = (s.basis || '日报').replace('（末笔）', '').trim();
        const note = /^已|[，,。；;！？]/.test(basis) ? `（${basis.replace(/。$/, '')}）` : `按${basis}暂计`;
        sources.push(`${s.name}${note}，最近一笔在${dated(s.through, cur)}。`);
      }
    }
    if (owner && (isCur || pending) && finite(m.notice_total) && m.notice_total > 0)
      sources.push(`人民币合计已含手机通知暂计的 ¥${m.notice_total.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}。`);
    const foreign = owner ? Object.entries(m.foreign_totals || {}).filter(([, n]) => finite(n))
      .map(([code, n]) => `${code} ${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`) : [];
    if (foreign.length) sources.push(`外币另计，图中不含 ${foreign.join('、')}。`);
    const total = owner && pending && !finite(m.total) ? '<span class="fin-miss">人民币待补</span>' : money(m.total, viewer);
    const cats = (m.categories || []).filter(c => c?.name).slice().sort((a, b) => (a.name === '没分清') - (b.name === '没分清')
      || (finite(b.share) ? b.share : finite(b.amount) ? b.amount : 0) - (finite(a.share) ? a.share : finite(a.amount) ? a.amount : 0));
    const rows = cats.map(c => `<li><i class="fin-chip" style="--c:${pal.color[c.name] || '#cccbd3'}"></i><span class="fin-row__name">${esc(c.name)}</span><span class="fin-row__amt">${money(c.amount, viewer)}</span><span class="fin-row__pct">${pct(finite(c.share) ? c.share : finite(c.amount) && finite(m.total) && m.total > 0 ? c.amount / m.total : null)}</span></li>`).join('');
    // direction 只描述整月总额，top 按各类变动的绝对值排序，两者方向可能相反。
    const v = m.vs_prev3, way = { more: 1, less: -1, same: 0 }[v?.direction], dir = way ?? (finite(v?.delta) ? Math.sign(v.delta) : undefined);   // 多还是少照后台的 direction（本人、访客都给），没给再看 delta 的正负
    const top = v?.top ? `<b class="fin-em">${esc(v.top)}</b>` : '';
    const delta = owner && finite(v?.delta) ? `<b class="fin-em">${esc(yuan(Math.abs(v.delta)))}</b>` : `<b class="fin-em">${DOTS}</b>`;
    // 不够 3 个整月可比时 direction、delta 都是 null，不写这行；top 是 null 时只写前半句
    const comparison = dir ? `比前 3 个月平均${dir > 0 ? '多' : '少'} ${delta}。` : '和前 3 个月平均差不多。';
    const cmp = isCur || pending || dir === undefined ? ''
      : comparison + (top ? `金额变化最大的是 ${top}。` : '');
    const unsure = m.unsure && finite(m.unsure.count) && m.unsure.count > 0 ? `另有 ${m.unsure.count} 笔 ${money(m.unsure.amount, viewer)} 认不清是不是重复，没算进去。` : '';
    return `${sources.length ? `<ul class="fin-src">${sources.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <p class="fin-panel__head"><span class="fin-panel__month">${esc(name)}</span><span class="fin-panel__total">${total}</span>${tag('month', viewer)}</p>
      ${rows ? `<ul class="fin-rows">${rows}</ul>` : `<p class="fin-empty">${m.category_gap ? esc(gapText(m.category_gap)) : pending || isCur ? '暂时没有可按类列出的人民币消费。' : '这个月没有记到人民币消费。'}</p>`}
      ${cmp ? `<p class="fin-cmp">${cmp}</p>` : ''}${unsure ? `<p class="fin-unsure">${unsure}</p>` : ''}`;
  }

  // —— 钱现在有多少：左下一张卡（page.js 的卡片骨架，和“最近改动”两栏摆齐）——
  const bjYear = () => String(new Date((Date.parse(window.Live?.clock?.() || '') || Date.now()) + 8 * 3600000).getUTCFullYear());
  const balanceMd = s => { const m = ymd(s); return m ? `${m[1] !== bjYear() ? `${m[1]}年` : ''}${+m[2]}月${+m[3]}日` : ''; };
  const balanceCutoff = s => balanceMd(s) ? `截止 ${balanceMd(s)}` : '';
  function balanceHtml(b, viewer) {
    if (!b) return `<p class="pj-note">${esc(window.ProjectAdditions.missing())}</p>`;
    const accounts = (Array.isArray(b.accounts) ? b.accounts : []).filter(a => a?.name);
    const big = [['能用的', b.usable], ['欠着的', b.owing], ['扣完还剩', b.remaining]]
      .map(([k, n]) => `<div><span>${k}</span><b><small>约</small>${money(n, viewer)}</b></div>`).join('');
    const asOf = (at, basis) => !balanceMd(at) ? '' : basis
      ? `<button type="button" class="fin-asof" aria-expanded="false">截止 ${balanceMd(at)}<span class="fin-tip" role="tooltip">依据：${esc(basis)}</span></button>`
      : `<span class="fin-asof is-plain">截止 ${balanceMd(at)}</span>`;
    const rows = accounts.map(a => `<li><span class="fin-acct__name">${esc(a.name)}</span>${asOf(a.as_of, a.basis)}${a.flag ? `<span class="fin-flag">${esc(a.flag)}</span>` : ''}<span class="fin-acct__amt">${money(a.amount, viewer)}</span></li>`).join('');
    // 长期分期：同名的几笔合成一项（“信用卡两笔”，剩的、每月的相加，到哪个月取最晚的），一项一行；各项截止同一天就在标题后写一次，不同就各写各的
    const groups = [];
    for (const x of Array.isArray(b.long_term) ? b.long_term : []) {
      if (!x?.name) continue;
      const g = groups.find(y => y.name === x.name);
      if (g) g.items.push(x); else groups.push({ name: x.name, items: [x] });
    }
    const sum = (items, key) => items.every(x => finite(x[key])) ? items.reduce((n, x) => n + x[key], 0) : null;
    const earliest = items => items.map(x => x.as_of).filter(md).sort()[0] || '';
    const days = groups.map(g => earliest(g.items)), sameDay = days.length > 1 && days.every(t => t && t === days[0]);
    const long = groups.map((g, i) => {
      const n = g.items.length, ends = g.items.map(x => typeof x.ends === 'string' && x.ends ? x.ends : null);
      const last = ends.every(Boolean) ? ends.slice().sort().at(-1) : null, differ = last && new Set(ends).size > 1;
      const to = last ? ` ${differ ? '最晚到' : '到'} ${esc(last)}` : viewer === 'owner' ? '' : ` 到 ${DOTS}`;
      const name = n > 1 ? `${g.name}${n === 2 ? '两' : n <= 10 ? CN[n] : n}笔` : g.name;
      return `<span class="fin-long__item"><b>${esc(name)}</b> 剩 ${money(sum(g.items, 'remaining'), viewer)} 每月 ${money(sum(g.items, 'monthly'), viewer)}${to}${!sameDay && days[i] ? `<small>${esc(balanceCutoff(days[i]))}</small>` : ''}</span>`;
    }).join('');
    const check = b.last_check && balanceMd(b.last_check.date)
      ? `上次对账（${balanceMd(b.last_check.date)}）：${(b.last_check.diffs || []).filter(x => x?.name).map(x => `${esc(x.name)}差 ${money(x.amount, viewer)}`).join('、') || '各账户都对得上'}`
      : '对账：12月更新个人项目时第一次逐个账户对，以后每月一次';
    const n = accounts.length;
    return `<div class="fin-big">${big}</div>
      ${n ? `<p class="fin-sub">${n <= 10 ? CN[n] : n}行加起来；各行截止的日子不一样，写在每行</p><ul class="fin-accts">${rows}</ul>` : ''}
      ${long ? `<p class="fin-long"><span class="fin-long__k">长期分期（不算进欠着的）：${sameDay ? `<small>${esc(balanceCutoff(days[0]))}</small>` : ''}</span>${long}</p>` : ''}
      <p class="fin-check">${check}</p>`;
  }
  // 截止日期：鼠标悬停看依据；手机上点一下打开、再点或点别处收起
  document.addEventListener('click', e => {
    const hit = e.target.closest?.('button.fin-asof');
    for (const el of document.querySelectorAll('button.fin-asof.is-open')) if (el !== hit) { el.classList.remove('is-open'); el.setAttribute('aria-expanded', 'false'); }
    if (hit) { const open = !hit.classList.contains('is-open'); hit.classList.toggle('is-open', open); hit.setAttribute('aria-expanded', String(open)); }
  });

  function board(d, viewer, graphBlock, boardEl) {
    boardEl?.classList.add('pj-board--finance');
    spending(d, viewer, boardEl);
    const b = graphBlock('finance-balance', '钱现在有多少');
    b.group = 'finance-balance';
    // 卡名不会随版本重画，切换时同步换签。没有读到余额卡时不把缺数当成受限。
    const mark = b.head.querySelector('.live-mark');
    if (!d.finance?.balance) mark?.remove();
    else if (!mark) b.head.insertAdjacentHTML('beforeend', tag('balance', viewer));
    else if ((mark.dataset.trustView === 'private') !== (viewer === 'public')) mark.outerHTML = tag('balance', viewer);
    U.html(b.viz, balanceHtml(d.finance?.balance, viewer), false);
    return [b];
  }

  window.ProjectPages = Object.assign(window.ProjectPages || {}, { 'personal-finance': { adapt, strip, board } });
})();
