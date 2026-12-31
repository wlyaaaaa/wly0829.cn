// 实况 · AI 账本：AI 答应了、还没了结的每一件（实时），下面是最近了结的和反复出现的，更早的翻页看；点一件看它的完整经过。
// 本人 11-23 01:19 LED1123、ISS1123 定：首屏近 7 天新进和了结、平均几天了结、跟得最久那件；每件写第几次看、最多 3 次、怎么算完；
// 最近了结的按发生时间降序一件一行展示，单件详情内连续相同的事件轮次合并。读 /computer-access/live/v1/ledger（?project= 只看一个项目），一件的经过读 ledger/<id>。
(() => {
  'use strict';
  const T = window.LiveTape, U = window.LiveUI, Live = window.Live, { esc } = U;
  const { list, known, int, dec, big, stamp, day } = T, R = window.LiveRuns;
  const yearPrefix = at => {
    const year = T.dayKey(at).slice(0, 4);
    return year && year !== T.dayKey(Live?.clock?.() ?? new Date().toISOString()).slice(0, 4) ? year + '-' : '';
  };
  const dayText = at => {
    const text = day(at);
    return text && !/^\d{4}-/.test(text) ? yearPrefix(at) + text : text;
  };
  const when = at => {
    const text = T.when(at);
    return text && !/^\d{4}-/.test(text) ? yearPrefix(at) + text : text;
  };
  const readings = new Map();
  const retry = st => U.waitMissingHtml(st?.nextAt, '', st?.readFailed ?? true) + ' · 点这里重试 ›';
  function previous(key, value, at) {
    if (value == null) return readings.get(key) || [];
    if (stamp(at) != null) readings.set(key, [value, at]);
    return [value];
  }
  const readingNote = at => stamp(at) != null ? `（${esc(U.cutoffStamp(at))} 的数）` : '';
  const link = (href, ...args) => T.link(R.runPage(href), ...args);
  // 截至几点：回包里这一块自己的时刻，没有就用整包读到的时刻；都没有就不写“截至”两个字（M1095：右上角只剩“截至”）
  const readingAt = d => [d?.new_ledger?.as_of, d?.source_at, d?.at, d?.as_of, state?.meta?.at].find(at => stamp(at) != null);
  const publicBackup = () => state?.meta?.source === 'fallback' && state.meta.viewer?.kind === 'public';
  const asOf = d => {
    const at = readingAt(d);
    return esc(publicBackup() && at ? Live.stamp(at, true) : when(at));
  };
  const params = new URLSearchParams(location.search), project = params.get('project');
  const SETTLED = { fixed: '已办成', repo_cleanup: '整理仓库', repo_checked: '检查仓库', recovered: '已恢复', wont_fix: '定了不修', to_owner: '转给你' };
  const HISTORY_OUTCOMES = { ...SETTLED, handed_off: '交给别的线', not_worth: '不值得修', not_done: '没办成' };
  const filters = Object.keys(HISTORY_OUTCOMES).filter(k => k !== 'repo_cleanup' && k !== 'repo_checked');
  if (params.has('outcome') && !filters.includes(params.get('outcome'))) {
    params.delete('outcome');
    const search = params.toString();
    history.replaceState(history.state, '', location.pathname + (search ? '?' + search : '') + location.hash);
    U.markLiveView?.();
  }
  const TONE = { fixed: 'ok', repo_cleanup: 'blue', repo_checked: 'soft', recovered: 'blue', wont_fix: 'soft', to_owner: 'owner', handed_off: 'handoff', not_worth: 'not-worth', not_done: 'bad' };
  const EVENT = { Add: '登记', Reopen: '又出现', Review: '看了一次', attempt: '处理了一轮', Close: '了结', Claim: '接手', ReleaseClaim: '放手，等人接', Handoff: '交接', Defer: '改期', Snooze: '改期', Check: '看了一次' };
  const ROUND = { not_fixed: '这一轮没修好', not_done: '没办成', deferred: '先放一放', superseded: '并进了别的一件' };
  const DAY = 86400000;
  let state, viewer = 'public', filter = params.get('outcome') || '', kind = ['promised', 'repair'].includes(params.get('kind')) ? params.get('kind') : '', showAll = { owed: false, parked: false }, asked = params.get('id') || params.get('rep'), autoPick = !params.get('id'), landed = false;
  let projectRead;
  // 两张“点开一件”各记各的：up 跟着欠着、放着、最近了结的（网址 ?id=），low 跟着最下面的反复出现（网址 ?rep=）。id 点开的是哪件，state 读到的经过，read 正在读的那一次
  const up = { id: params.get('id') || null, key: 'id', panel: 'detail', state: null, read: null, draw: () => draw() };
  const low = { id: params.get('rep') || null, key: 'rep', panel: 'repeat-detail', state: null, read: null, draw: () => drawRepeats() };
  // 首页 AI 账本卡点进来的那几件：?view=open|opened|closed|due|overdue|opened_7d|closed_7d（数据约定-前端升级 §11）。读 ledger?view=…，
  // 后台返回 {view, started_at, items, total, next}，件数和卡上那个数是同一份；续页把 next 当 cursor，保留 view
  const VIEW = { open: '还没了结的', opened: '新账起进的', closed: '新账起了结的', due: '今天到日子的', overdue: '过期没看的', opened_7d: '近 7 天进的', closed_7d: '近 7 天了结的' };
  const view = Object.hasOwn(VIEW, params.get('view') || '') ? params.get('view') : '';
  const query = { ...(project ? { project } : {}), ...(view ? { view } : {}) };
  const field = view ? 'items' : 'history';
  let initialCursor = /^\d{1,6}$/.test(params.get('cursor') || '') ? Math.min(Number(params.get('cursor')), 500) : 0;
  let first, reading, failed = false, depth = 0, blockedHead, pendingRealign = null;
  // 只记阅读位置和已展开的范围。历史返回重建文档时，等本版首段确认后再补读，不把正文放进历史。
  const back = window.performance?.getEntriesByType?.('navigation')[0]?.type === 'back_forward';
  let resume = back && history.state?.ledger, restoreY = resume ? resume.y ?? history.state.liveUI?.y : null;
  let readingRow = resume?.row, returnDepth = 0;
  const rows = () => page.root.querySelectorAll('.lg-settled > li[data-key], li.lg-item[data-pick]');
  const rowId = el => el.dataset.key || el.dataset.pick;
  function visibleRow() {
    const edge = Math.max(0, document.getElementById('topbar')?.getBoundingClientRect().bottom || 0);
    let first;
    for (const el of rows()) {
      const rect = el.getBoundingClientRect();
      if (rect.top >= innerHeight) break;
      if (rect.bottom <= edge) continue;
      const row = { id: rowId(el), top: rect.top };
      if (row.id === up.id) return row;
      first ||= row;
    }
    return first;
  }
  function alignRow(point, fallback) {
    const row = point && [...rows()].find(el => rowId(el) === point.id);
    const top = row ? window.scrollY + row.getBoundingClientRect().top - point.top : fallback;
    window.scrollTo({ top, behavior: 'instant' });
    return Math.abs(window.scrollY - top) < 1;
  }
  // 跟随屏幕的「完整经过」链接被滚到中间时，左栏也会跟着走。主动翻动列表才重记位置。
  let pickedRow;
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) {
    window.addEventListener(type, e => {
      if (!e.target?.closest?.('#detail')) pickedRow = null;
      stopRestore();
    }, { capture: true, passive: true });
  }
  for (const type of ['touchstart', 'pagehide'])
    window.addEventListener(type, stopRestore, { capture: true, passive: true });
  let settling, settleTimer, settleLimit;
  function stopRestore() {
    restoreY = null;
    clearTimeout(settleTimer);
    clearTimeout(settleLimit);
    settling?.disconnect();
    settling = null;
  }
  if (resume) {
    landed = true;
    history.scrollRestoration = 'manual';
  }
  // 详情、字体和下方反复出现的卡片会分批撑开页面。每次重排按原行回位，行已移除才用绝对高度。
  function restoreReading() {
    if (settling || restoreY == null) return;
    let frame;
    const align = () => {
      if (frame || restoreY == null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (restoreY == null) return;
        clearTimeout(settleTimer);
        if (alignRow(readingRow, restoreY) && !up.state?.pending && !low.state?.pending)
          settleTimer = setTimeout(stopRestore, 1500);
      });
    };
    settling = new ResizeObserver(align);
    settling.observe(document.body);
    settling.observe(page.root);
    if (repeatBox) settling.observe(repeatBox);
    settleLimit = setTimeout(stopRestore, 8000);
    align();
  }
  function remember(leaving = false, detail = false, clicked) {
    const q = params.toString();
    const audience = Live.navigationAudience?.();
    // 点链接后续页仍可能赶在换页前返回，不能覆盖刚记下的行和滚动位置。
    const ledger = { ...(history.state?.ledger?.audience === audience && history.state?.ledger), depth, showAll, audience };
    if (leaving) {
      // 翻页失败或仍在路上时，不能让返回等一页从未显示过的记录。
      if (state.data.next) ledger.depth = Math.min(depth, list(state.data[field]).length);
      ledger.y = window.scrollY;
      ledger.row = clicked?.dataset?.key ? { id: rowId(clicked), top: clicked.getBoundingClientRect().top }
        : detail && pickedRow && pickedRow.id === up.id ? pickedRow : visibleRow();
      if (state.data.next && ledger.row && list(state.data[field]).some(it => it.id === ledger.row.id))
        ledger.depth = list(state.data[field]).length;
    }
    history.replaceState({ ...history.state, ledger }, '', location.pathname + (q ? '?' + q : '') + location.hash);
    U.markLiveView?.();
  }
  const F = (v, name) => T.field(v, viewer, name);
  const you = () => T.you(viewer);
  const publicText = text => text.replace(/“[^”]*”|你(?!们)/g, word => word === '你' ? '本人' : word);
  // 保留双引号内的显示字；标签本身只处理 title，链接地址照原值。
  function publicHtml(html, viewer) {
    if (viewer === 'owner' || !html.includes('你')) return html;
    return html.replace(/<[^>]+>|“(?:[^<”]|<\/?(?:span|a|b|strong|em|i|wbr|time)\b[^>]*>)*”|你(?!(?:<[^>]+>)*们)/g, part =>
      part === '你' ? '本人' : part.replace(/<[^>]+>/g, tag => tag.replace(/(\s[\w:.-]+=)(["'])([\s\S]*?)\2/g,
        (attribute, name, quote, value) => name.trim() === 'title=' ? name + quote + publicText(value) + quote : attribute)));
  }
  // 照后台 visitor_labels 在原位挂签：本人版两种（访客看不到、对外换了说法），访客版只挂“对外换了说法”（M930，全站共用的签自己分）
  const vtag = (obj, keys, what) => { const t = obj && typeof obj === 'object' ? U.visitorLabel(obj, keys, what, viewer) : ''; return t ? ` ${t}` : ''; };
  const titleKey = it => U.fieldText(it.plain_title, viewer).trim() ? 'plain_title' : it.text != null ? 'text' : 'title';
  const titleOf = it => it[titleKey(it)];
  const titleMark = it => U.itemAmountTag(it, titleKey(it), viewer) + vtag(it, ['$', titleKey(it)], '这件账本事项的标题');
  function detailTitle(summary, item, name) {
    // 标题和可见性签跟清单走，单件的经过可能还停在上一次。
    // 只在复发清单出现时，登记原话不盖过单件的新标题。受限或改写过的标题仍以清单为准。
    const originalOnly = summary?.repeat && titleKey(summary) !== 'plain_title' && titleKey(item) === 'plain_title'
      && !U.visitorWholeHidden(summary) && !U.visitorFieldKind(summary, ['$', 'plain_title', 'title', 'text'])
      && !U.privateField?.(titleOf(summary));
    const source = summary && titleOf(summary) != null && !originalOnly ? summary : item;
    return F(titleOf(source), name) + titleMark(source);
  }
  // 还欠着的只算在做、在等、暂时不修这三种（后台 summary.open 也这样算）；本人定了不修的不算欠着，放进“最近了结的”
  const owed = d => list(d.items).filter(it => it.state);
  const decided = d => list(d.items).filter(it => !it.state && it.outcome === 'wont_fix');
  const outcomeOf = row => row.resolution === 'recovered' || row.outcome === 'recovered' ? 'recovered' : row.resolution || row.outcome;
  const settledLabel = key => key === 'to_owner' ? `转给${you()}` : key === 'not_done' ? ROUND.not_done : HISTORY_OUTCOMES[key];
  function finalOf(row) {
    const out = outcomeOf(row);
    if (out === 'not_fixed' && (row.outcome === 'not_done' || row.event === 'Close' && ['ended', 'superseded'].includes(row.to))) return 'not_done';
    return out;
  }
  function waitText(it, source, name) {
    const v = source?.text || it.when, text = U.fieldText(v, viewer).trim();
    // 有复查时间的结果是要等的条件。没有时间的也可能是暂停说明或已发生的故障。
    const condition = source?.kind === 'wait_result' && stamp(nextOf(it));
    return (condition && text && !text.startsWith('等') ? '要等到' : '') + F(v, name) + vtag(source, 'text', name + '这句');
  }
  // check_count 是已经看过的次数；复看次数不代表修理轮数或处理结局
  const positive = n => Number.isInteger(n) && n > 0;
  const full = it => known(it.check_count) && positive(it.check_limit) && it.check_count >= it.check_limit;
  const maxChecks = it => positive(it.check_limit) ? `复看上限 ${int(it.check_limit)} 次` : '';
  const active = it => !it.settled && (it.running?.href || it.running?.round_id);
  const claimed = it => !active(it) && it.state === 'working' && /^AI\s*已接手。?$/.test(U.fieldText(it.fixer?.text ?? '', viewer).trim());
  const seenChecks = it => !known(it.check_count) ? '' : positive(it.check_limit) && it.check_count === it.check_limit
    ? `复看已满 ${int(it.check_limit)} 次${kindOf(it) === 'repair' ? '，修理另计' : ''}`
    : [`已复看 ${int(it.check_count)} 次`, !it.settled && maxChecks(it)].filter(Boolean).join('，');
  const checkText = it => !known(it.check_count) ? '' : full(it) || !stamp(nextOf(it)) ? seenChecks(it)
    : [`下次是第 ${int(it.check_count + 1)} 次看`, maxChecks(it)].filter(Boolean).join('，');
  const span = (a, b) => a === b || !b ? when(a) : T.dayKey(a) === T.dayKey(b) ? `${when(a)}–${T.clock(b)}` : `${when(a)} – ${when(b)}`;

  // —— 首屏四块 ——
  function top(d) {
    const s = d.summary || {}, items = owed(d);
    const open = known(s.open) ? s.open : items.length;
    const days = list(s.days_7);
    const pair = days.length ? pairBars(days)
      : `<div class="lg-pairs">${[['新进', s.opened_7d ?? s.new7, '#7a63e8'], ['了结', s.closed_7d, '#00a650']].map(([l, n, c]) =>
        `<div class="tp-bar"><span>${l}</span><span class="tp-bar__track"><span class="tp-bar__fill" style="--fill:${c};width:${known(n) ? Math.min(100, n / Math.max(1, (s.opened_7d || 0), (s.closed_7d || 0)) * 100) : 0}%"></span></span><span class="tp-bar__num">${known(n) ? int(n) : state?.offline ? '这块没存下来' : U.waitMissingHtml(state?.nextAt, '', state?.readFailed)}</span></div>`).join('')}</div>`;
    const gap = () => state?.offline ? '这块没存下来' : U.waitMissingHtml(state?.nextAt, '', state?.readFailed);
    const avg = s.average_days_to_close, trend = list(s.avg_close_days_7);
    // 后台按天给（三位小数）；不到一天写小时，不到一小时写分钟
    const peak = Math.max(avg || 0, ...trend.map(x => x.days || 0));
    const unit = peak >= 1 ? { per: 1, name: '天' } : peak * 24 >= 1 ? { per: 24, name: '小时' } : { per: 1440, name: '分钟' };
    // 跟得最久：后台只挑 AI 正在跟的事；一件都没有时 oldest 是 null，空着时先照写后台给的 oldest_text，没给再用原来那句。
    // 了结的记录不满 7 天（coverage.q=partial，from 晚于 7 天前）：写清从几点起才有，不拿不全的数比进出
    const cov = d.coverage, covFrom = cov?.q === 'partial' && T.stamp(cov.from) > Date.now() - 7 * DAY ? cov.from : null;
    if (d.summary && s.oldest == null && !s.read_error && !['partial', 'unknown', 'warming'].includes(s.q)) readings.delete('oldest');
    const [oldest, oldestAt] = previous('oldest', s.oldest || (s.open === 0 ? false : null), d.at || state?.shownAt);
    const oldestItem = oldest && (items.find(it => it.id === oldest.id) || oldest);
    const dots = oldest && known(oldest.check_count) && known(oldest.check_limit)
      ? `<span class="lg-dots">${Array.from({ length: oldest.check_limit }, (_, i) => `<i${i < oldest.check_count ? ' class="is-on"' : ''}></i>`).join('')}</span>${seenChecks(oldest)}` : '';
    return `<div class="tp-grid lg-top">
      <section class="tp-panel lg-cell"><h2>还没了结的</h2><p class="tp-big lg-hand">${big(open, 'open')}<small>件</small></p><p class="tp-small">${known(s.oldest_days) ? `最早一件记下 ${int(s.oldest_days)} 天了` : ''}</p></section>
      <section class="tp-panel lg-cell lg-stat-chart"><h2>近 7 天 · <span class="live-unit">新进 ${known(s.opened_7d ?? s.new7) ? int(s.opened_7d ?? s.new7) : gap()}</span> · <span class="live-unit">了结 ${known(s.closed_7d) ? int(s.closed_7d) : gap()}</span></h2>${pair}
        <p class="tp-legend"><span><i class="tp-swatch" style="background:#7a63e8"></i>新进</span><span><i class="tp-swatch" style="background:#00a650"></i>了结</span>${covFrom ? `<span>了结从 ${esc(when(covFrom))} 起才有记录，进出先不比</span>` : known(s.opened_7d) && known(s.closed_7d) ? `<span>${s.opened_7d > s.closed_7d ? '进的比出的多，在堆' : '出的不比进的少'}</span>` : ''}</p></section>
      <section class="tp-panel lg-cell lg-stat-chart"><h2>平均多久了结</h2><p class="tp-big lg-average">${known(avg) ? `${big(avg * unit.per, 'avg', unit.per === 1440 ? 'int' : 'dec')}<small>${unit.name}</small>` : s.closed_7d === 0 ? '近 7 天没有了结的事' : gap()}</p>
        ${trend.filter(x => known(x.days)).length > 1 ? T.line({ series: [{ color: '#00a650', values: trend.map(x => known(x.days) ? x.days * unit.per : null) }], labels: trend.map(x => ({ text: typeof x.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.date) ? x.date.slice(5) : day(x.date + 'T12:00:00+08:00'), year: typeof x.date === 'string' && /^\d{4}-/.test(x.date) ? x.date.slice(0, 4) : '', title: day(x.date + 'T12:00:00+08:00') })), width: 300, height: 110, labelFontSize: 12.5, fmt: v => dec(v), draw: !drawn }) + `<p class="tp-small">每天往前 7 天的平均，单位${unit.name}；没有了结的日子空着。</p>` : '<p class="tp-small">只算近 7 天了结的，从 AI 接手算到了结。</p>'}</section>
      <section class="tp-panel lg-cell lg-oldest"><h2>跟得最久</h2>${oldest ? `<p class="lg-oldest__t">${link(oldest.href, F(titleOf(oldestItem), '事项标题'))}${titleMark(oldestItem)}</p>
        <p class="tp-big">${big(oldest.days ?? oldest.age_days, 'oldest')}<small>天</small></p><p class="tp-small lg-oldest__n">${dots}${readingNote(oldestAt)}</p>` : `<p class="tp-empty">${s.oldest_text != null && U.fieldText(s.oldest_text, viewer).trim() && !(open > 0) ? F(s.oldest_text, '跟得最久') : s.open === 0 ? '没有未了结的事' : gap()}</p>`}</section></div>`;
  }
  function pairBars(days) {
    const today = T.dayKey(new Date(Date.now()).toISOString());
    const max = T.niceMax(Math.max(1, ...days.flatMap(x => [x.opened || 0, x.closed || 0])));
    const W = 368, H = 140, padL = 22, padR = 4, w = W - padL - padR, n = Math.max(1, days.length);
    const xPos = i => padL + (i + .5) * w / n;
    const labels = days.map(x => ({
      text: x.date === today ? '今天' : typeof x.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.date) ? x.date.slice(5) : day(x.date + 'T12:00:00+08:00'),
      year: typeof x.date === 'string' && /^\d{4}-/.test(x.date) ? x.date.slice(0, 4) : '',
      title: x.date === today ? '今天' : day(x.date + 'T12:00:00+08:00'),
    }));
    const axis = T.axisTicks(labels, { x: xPos, width: W, fontSize: 14, subFontSize: 10, minGap: 4 });
    const extraB = axis.hasSub ? 14 : 0, svgH = H + extraB;
    const pad = { l: padL, r: padR, t: 16, b: 22 + extraB }, h = svgH - pad.t - pad.b, bw = Math.min(14, w / n / 2.6);
    let out = [0, 1].map(f => `<line class="tp-gridline" x1="${pad.l}" x2="${pad.l + w}" y1="${pad.t + h - f * h}" y2="${pad.t + h - f * h}"/><text x="${pad.l - 5}" y="${pad.t + h - f * h + 4}" text-anchor="end">${int(max * f)}</text>`).join('');
    days.forEach((x, i) => {
      const cx = xPos(i);
      [[x.opened, '#7a63e8', -1], [x.closed, '#00a650', 1]].forEach(([v, c, side]) => {
        const bh = (v || 0) / max * h, bx = cx + (side < 0 ? -bw - 1 : 1);
        out += `<rect class="tp-grow" style="animation-delay:${i * 50}ms" x="${bx}" y="${pad.t + h - bh}" width="${bw}" height="${bh}" fill="${c}" rx="1.5"/>`;
        if (known(v)) out += `<text class="tp-val" x="${bx + bw / 2}" y="${pad.t + h - bh - 3}" text-anchor="middle">${int(v)}</text>`;
      });
    });
    out += axis.ticks.map(t => `<text x="${t.tx}" y="${H - 5}" text-anchor="${t.anchor}">${esc(t.text)}${t.sub ? `<tspan x="${t.tx}" dy="13" style="font-size:10px;fill:#8a897f">${esc(t.sub)}</tspan>` : ''}</text>`).join('');
    return `<svg class="tp-chart" viewBox="0 0 ${W} ${svgH}" role="img" aria-label="近 7 天每天新进和了结">${out}</svg>`;
  }

  // —— 筛选按钮：全部｜约好再查的｜修理暂缓的。点了下面“欠着”“放着”两块只列这一种，只在页面里筛、不调后台；网址 ?kind=promised|repair 进来先选好 ——
  // 自动修理记下、暂时放着的是“修理暂缓的”，其余是 AI 答应了再查的（和自动任务页“AI 约好的事 N 件在等”同一种分法）
  const KINDS = [['', '全部'], ['promised', '约好再查的'], ['repair', '修理暂缓的']];
  // 旧筛选清单只带事项编号。账本合入的自动修理保留 auto- 号，约好的事沿用 pending- 号。
  const kindOf = it => [it.registered_by, it.registered_by_text].some(v => U.fieldText(v ?? '', viewer).trim() === '自动修理')
    || !it.registered_by && !it.registered_by_text && /^auto-/.test(it.id) ? 'repair' : 'promised';
  function filteredGroups(all) {
    const shown = kind ? all.filter(it => kindOf(it) === kind) : all;
    const group = key => shown.filter(it => groupOf(it) === key).sort((a, b) =>
      Number(Boolean(b.overdue)) - Number(Boolean(a.overdue)) || (stamp(nextOf(a)) ?? 9e15) - (stamp(nextOf(b)) ?? 9e15));
    return { owed: group('owed'), parked: group('parked') };
  }
  function kinds(d) {
    const all = owed(d), n = k => k ? all.filter(it => kindOf(it) === k).length : all.length;
    return `<nav class="lg-kinds" id="kinds" aria-label="只看一种">${KINDS.map(([k, label]) =>
      `<button type="button" class="lg-kind" data-kind="${k}" aria-pressed="${kind === k}">${label} <b>${int(n(k))}</b></button>`).join('')}</nav>`;
  }

  // —— 还欠着的每一件：时间轨道。分“欠着”（在修的、到点还没了结的）和“放着”（等约好的时间或条件的、暂时不修的），按后台给的 group 分 ——
  function nextOf(it) { return it.next_at || it.wait?.at || null; }
  // 自动修理有自己的后续核对。约好的事满次后留下的日期不能算作新约。
  const nextLabel = it => full(it) ? kindOf(it) === 'repair' ? '下次核对' : '原定' : '下次看';
  const showProgress = it => full(it) || claimed(it) || it.wait?.kind === 'wait_claim';
  function pendingText(it) {
    const wait = it.park?.text || it.wait?.text || it.when;
    const claim = claimed(it) ? F(it.fixer.text, '接手情况') + vtag(it.fixer, 'text', '接手情况') : '';
    if (wait && U.fieldText(wait, viewer).trim() !== '等约好的时间再看。') {
      const note = waitText(it, it.park?.text ? it.park : it.wait, '在等什么');
      return [claim, full(it) && kindOf(it) === 'repair' ? '自动修理：' + note : note].filter(Boolean).join('，');
    }
    if (claim) return claim;
    if (it.wait?.kind === 'wait_claim') return '等 AI 接手';
    if (!full(it) || active(it) || !it.state || stamp(nextOf(it)) && kindOf(it) === 'repair') return '';
    return it.state === 'working' || kindOf(it) === 'repair' ? '账本还没有这次的处理结果' : '等 AI 判结局';
  }
  const groupOf = it => it.group === 'owed' || it.group === 'parked' ? it.group : it.running || it.state === 'working' || it.overdue || it.wait?.kind === 'wait_claim' ? 'owed' : 'parked';
  const paused = it => it.commitment?.mode === 'off' || U.fieldText(it.wait?.text ?? '', viewer).trim().startsWith('这件约定已暂停');
  // 谁记的：后台给了记下这件事的那场对话或那一轮的地址（registered_by_href）就做成链接；没有地址照原样写字，打不开的原因放在悬停说明里。
  // 没记下是谁登记的（registered_by 空，后台 registered_by_text 写“登记人未记下”）照现在的样子不写这一段
  const RECORDER_HIDDEN = '访客能看到是谁记的，但那场对话的内容看不到。';
  function recorder(it) {
    const name = it.registered_by_text ?? it.registered_by;
    if (!U.fieldText(name ?? '', viewer).trim() || !U.fieldText(it.registered_by ?? '', viewer).trim() && !T.path(it.registered_by_href)) return '';
    const label = `${typeof name === 'string' ? esc(name) : F(name, '谁记的')} 记的`;
    // 本人能点开原来源、访客点进那场对话看不到内容的（registered_by_visitor_labels.conversation = hidden），本人版紧挨着链接挂全站同一个“访客看不到”；
    // “谁记的”访客照样看得到（访客版同一行也写“Codex 记的”），签只说那场对话的内容看不到，点开的说明照这个意思写，免得读成谁记的被藏了（主控 11-26 10:27）
    const mark = U.visitorFieldKind({ visitor_labels: it.registered_by_visitor_labels }, 'conversation');
    // 签上的字写“对话访客看不到”（全站“访客看不到”那个样子），一眼看出藏的是对话、不是谁记的（主控 11-26 11:02）
    const tag = mark === 'hidden' && viewer === 'owner' ? U.visitorHiddenTag('记下这件事的那场对话', '', viewer).replace(/data-trust-explanation="[^"]*"/, `data-trust-explanation="${esc(RECORDER_HIDDEN)}"`)
      .replace('title="访客看不到 ·', 'title="对话访客看不到 ·').replace('<span class="live-mark__label">访客看不到</span>', '<span class="live-mark__label">对话访客看不到</span>')
      : U.visitorLabel({ visitor_labels: it.registered_by_visitor_labels }, 'conversation', '记下这件事的那场对话', viewer);
    if (T.path(it.registered_by_href)) return link(it.registered_by_href, `${label} ›`) + tag;
    const why = U.fieldText(it.registered_by_unavailable_reason ?? '', viewer).trim();
    return (why ? `<span title="${esc(why)}">${label}</span>` : label) + tag;
  }
  // 第二行：谁记的 · 为什么放着／在等什么（后台原句）· 下次几点看（到点没看的写后台那句“约好几点再看，到点还没了结”）· 第几次、最多几次
  function itemMeta(it, group, now) {
    const nx = stamp(nextOf(it)), over = it.overdue || (nx && nx <= now);
    const nth = known(it.check_count) ? [`第 ${int(it.check_count + 1)} 次复看`, maxChecks(it)].filter(Boolean).join('，') : '';
    const late = group === 'owed' && it.overdue && it.fixer?.text, wait = it.wait?.text || it.when;
    const why = late && it.wait?.kind === 'wait_date' ? '' : showProgress(it) ? pendingText(it) : group === 'parked' && it.park?.text ? `为什么放着：${waitText(it, it.park, '为什么放着')}`
      : wait ? waitText(it, it.wait, '在等什么') : group === 'owed' && active(it) && !late && it.fixer?.text ? F(it.fixer.text, '在等什么') + vtag(it.fixer, 'text', '在等什么这句') : '';
    const time = full(it) ? (nx ? `${over ? '原定' : nextLabel(it)} ${esc(when(nextOf(it)))}` : '') : late ? F(it.fixer.text, '到点还没了结')
      : nx ? (over ? `<b class="lg-over">该看了</b> 原定 ${esc(when(nextOf(it)))}` : `下次 ${esc(when(nextOf(it)))} 看`) : '';
    const count = !full(it) && (nx || late) ? nth : seenChecks(it);
    // 这一行放不下时只在“ · ”处折，段内不拆（“复看上限 3 次”“下次 12:35 看”“12-02 10:00”整段走）：谁记的、几点看、第几次这几段短的不断行，
    // 后台原句（为什么放着、在等什么、到点还没了结）太长照常折，接下去那行开头的字不被裁。“·”画在每段左边让开的那一截里（board.css 的 .lg-seg），
    // 折到下一行开头的那个“·”被裁掉，行尾不悬一个“·”、行首也不冒一个（主控 11-26 10:27、11:17）。
    // 段与段之间用零宽空格（能在这里折、不占宽），“·”左右一样宽（主控 11-26 11:02：原来左边多一个空格）
    const segs = [[recorder(it), true], [why, false], [time, !late], [count, true]].map(([s, keep]) => [s.replace(/。$/, ''), keep]).filter(([s]) => s);
    return `<span class="lg-line">${segs.map(([s, keep]) => `<span class="lg-seg${keep ? ' is-keep' : ''}">${s}</span>`).join('&#8203;')}</span>`;
  }
  // 一条轨道上挨得太近的点（记下、看过、下次看）以它们的中间为准左右摊开，两两至少隔一个点宽，不叠成一团；只挪几像素，真时刻看点上的提示。
  // 整串都留在轨道里。w 是轨道多宽（像素，取上一次画出来的，头一次按电脑宽约 640）
  function spread(pts, w) {
    const gap = 14 / Math.max(200, w) * 100, ends = g => { const a = g.c - (g.ps.length - 1) * gap / 2; return [a, a + (g.ps.length - 1) * gap]; };
    const groups = [...pts].sort((a, b) => a.x - b.x).map(p => ({ ps: [p], c: p.x }));
    for (let i = 1; i < groups.length;) {
      if (ends(groups[i])[0] - ends(groups[i - 1])[1] >= gap) { i++; continue; }
      const ps = groups[i - 1].ps.concat(groups[i].ps);
      groups.splice(i - 1, 2, { ps, c: (ps[0].x + ps.at(-1).x) / 2 }); i = Math.max(1, i - 1);
    }
    for (const g of groups) { const [a, b] = ends(g), s = a < 0 ? -a : b > 100 ? 100 - b : 0; g.ps.forEach((p, i) => { p.x = a + s + i * gap; }); }
    return pts;
  }
  const visibleGroup = (items, key) => showAll[key] || !U.shouldFold(items.length - 10) ? items : items.slice(0, 10);
  function track(d) {
    const limit = key => previous(key, positive(d.policy?.[key]) ? d.policy[key] : null, d.at || state?.shownAt);
    const [repairLimit, repairAt] = limit('repair_limit'), [checkLimit, checkAt] = limit('check_limit');
    const all = owed(d), blocks = filteredGroups(all);
    const now = Date.now(), today = Math.floor((now + 8 * 3600000) / DAY) * DAY - 8 * 3600000;
    const first = Math.min(...all.map(it => stamp(it.accepted)).filter(Boolean), today - 7 * DAY);
    const from = Math.max(first - DAY, today - 21 * DAY), baseTo = today + 5 * DAY;
    const laneW = page?.root?.querySelector('.lg-lane')?.clientWidth || Math.max(240, Math.min(800, (window.innerWidth || 1280) - 720));
    const shownItems = [...visibleGroup(blocks.owed, 'owed'), ...visibleGroup(blocks.parked, 'parked')];
    const farWidths = shownItems.filter(it => (stamp(nextOf(it)) ?? 0) > baseTo).map(it => dayText(nextOf(it)).length * 7 + 28);
    let to = baseTo;
    if (farWidths.length) {
      const needRatio = Math.min(.4, Math.max(...farWidths) / Math.max(200, laneW));
      const needTo = (Math.max(now, today + DAY) - needRatio * from) / (1 - needRatio);
      if (needTo > baseTo) to = baseTo + Math.min(5, Math.ceil((needTo - baseTo) / DAY)) * DAY;
    }
    const span = to - from, x = t => Math.max(0, Math.min(100, (t - from) / span * 100));
    const ticks = []; for (let t = from + DAY - (from + 8 * 3600000) % DAY; t <= to; t += DAY) ticks.push(t);
    const tickLabels = ticks.map(t => {
      const k = T.dayKey(new Date(t).toISOString());
      return { text: k.slice(5), year: k.slice(0, 4), title: k };
    });
    // board.css 的 @container (max-width: 360px) 会自动隐去偶数格；窄轨时预留偶数隐藏因子，避免双重抽稀或漏掉年界格
    const effW = laneW <= 360 ? Math.max(laneW * 2, 480) : laneW;
    const axisInfo = T.axisTicks(tickLabels, {
      x: i => x(ticks[i]) * effW / 100,
      width: effW,
      fontSize: 12,
      subFontSize: 9.5,
      minGap: 16,
      maxTicks: Math.max(3, Math.min(12, Math.floor(effW / 60))),
      forceLast: false,
    });
    const visibleTick = idx => laneW <= 240 ? idx % 6 === 0 : laneW <= 360 ? idx % 2 === 0 : true;
    let shownAxisYear = '';
    const axisSpans = axisInfo.ticks.map((t, idx) => {
      let sub = t.sub;
      if (axisInfo.hasSub && t.year) {
        if (visibleTick(idx)) {
          sub = !shownAxisYear || t.year !== shownAxisYear ? t.year : '';
          shownAxisYear = t.year;
        }
      }
      const pct = x(ticks[t.i]);
      const align = t.anchor === 'start' ? ';translate:0 0' : t.anchor === 'end' ? ';translate:-100% 0' : '';
      return `<span style="left:${pct.toFixed(2)}%${align};line-height:14px;text-align:center" title="${esc(t.title)}">${esc(t.text)}${sub ? `<small style="display:block;font-size:9.5px;line-height:12px;color:#8a897f">${esc(sub)}</small>` : ''}</span>`;
    });
    const axis = `<div class="lg-axis"${axisInfo.hasSub ? ' style="height:28px"' : ''}>${axisSpans.join('')}</div>`;
    const rightRoom = laneW * (100 - x(now)) / 100;
    const row = (it, group) => {
      const acc = stamp(it.accepted), nx = stamp(nextOf(it)), over = it.overdue || (nx && nx <= now);
      const checks = list(it.checks).filter(c => stamp(c.at));
      const pts = spread([acc && { k: 'start', x: x(acc) }, ...checks.map(c => ({ k: 'check', x: x(stamp(c.at)), c })), nx && { k: 'next', x: x(nx) }].filter(Boolean), laneW);
      const px = k => pts.find(p => p.k === k)?.x;
      const running = it.running?.href;
      const tag = running ? link(it.running.href, '正在办 ›', 'tp-tag lg-running') : active(it) ? '<span class="tp-tag lg-running">正在办</span>'
        : paused(it) ? '<span class="tp-tag" data-tone="soft">已暂停</span>' : it.state === 'deferred' && kindOf(it) === 'repair' ? '<span class="tp-tag" data-tone="soft">暂时不修</span>'
        : it.outcome === 'not_fixed' ? '<span class="tp-tag" data-tone="bad">没修好</span>' : it.outcome === 'wont_fix' ? `<span class="tp-tag" data-tone="soft">${you()}定了不修</span>` : '';
      const bar = acc ? `<i class="lg-bar" style="left:${px('start')}%;width:${Math.max(.6, x(now) - px('start'))}%"></i><i class="lg-start${acc < from ? ' is-cut' : ''}" style="left:${px('start')}%"></i>` : '';
      const dots = pts.filter(p => p.k === 'check').map(({ x: l, c }) => `<i class="lg-check" style="left:${l}%" title="${esc(when(c.at))} 看过${c.text ? '：' + esc(U.fieldText(c.text, viewer)) : ''}"></i>`).join('');
      const farText = nx > to ? dayText(nextOf(it)) : '';
      const farBefore = Boolean(farText) && rightRoom < farText.length * 7 + 24;
      const next = nx ? `${nx > now ? `<i class="lg-link" style="left:${x(now)}%;width:${Math.max(0, px('next') - x(now))}%"></i>` : ''}<i class="lg-next${over ? ' is-over' : ''}${nx > to ? ' is-far' : ''}" style="left:${px('next')}%" title="${full(it) && over ? '原定' : nextLabel(it)} ${esc(when(nextOf(it)))}"></i>${farText ? `<span class="lg-farlabel${farBefore ? ' is-before-now' : ''}">${esc(farText)} ›</span>` : ''}` : '';
      return `<li class="lg-item${up.id === it.id ? ' is-picked' : ''}" data-pick="${esc(it.id)}"><div class="lg-item__text"><button type="button" class="lg-title" data-pick="${esc(it.id)}">${F(titleOf(it), '事项标题')}</button>${titleMark(it)}${tag}<p>${itemMeta(it, group, now)}</p></div>
        <div class="lg-lane">${bar}${dots}${next}</div></li>`;
    };
    const legend = '<p class="tp-legend lg-key"><span><i class="lg-key__bar"></i>记下到现在</span><span><i class="lg-key__check"></i>看过</span><span><i class="lg-key__next"></i>下次看</span><span><i class="lg-key__over"></i>到了复看的日子，AI 还没看</span></p>';
    const keyIn = blocks.parked.length ? 'parked' : 'owed';
    const board = (group, empty) => {
      const items = blocks[group], fold = U.shouldFold(items.length - 10), shown = visibleGroup(items, group);
      const more = fold ? `<button type="button" class="lg-more" data-more="${group}" aria-expanded="${showAll[group]}"><span class="tp-chev">${showAll[group] ? '收起' : `再看 ${items.length - 10} 件`}</span></button>` : '';
      return items.length ? `<div class="lg-board"><div class="lg-head"><span></span>${axis}</div><div class="lg-tracks" style="--now-x:${x(now)}%"><ul class="lg-list">${shown.map(it => row(it, group)).join('')}</ul><div class="lg-now" style="--x:${x(now)}" data-from="${from}" data-span="${span}"><span>现在</span></div></div></div>${more}${keyIn === group ? legend : ''}`
        : `<p class="tp-empty">${kind ? `“${KINDS.find(([k]) => k === kind)[1]}”里` : 'AI 手上'}${empty}</p>`;
    };
    return `<section class="tp-panel lg-owed" id="owed"><div class="tp-panel__head"><h2>欠着 · ${int(blocks.owed.length)} 件${U.isStale(d) || U.offline() || publicBackup() ? '' : '<span class="lg-live">实时</span>'}<small>包括已接手、等接手和到点没了结的。按下次看的日子排，到点还没看的在最前${known(d.summary?.open) && d.summary.open !== all.length ? `；后台合计 ${int(d.summary.open)} 件，这里读到 ${int(all.length)} 件` : ''}${decided(d).length ? `；${you()}定了不修的 ${int(decided(d).length)} 件不算欠着，在下面“定了不修”里` : ''}</small></h2>${asOf(d) ? `<span class="tp-asof">截至 ${asOf(d)}</span>` : ''}</div>
      ${board('owed', '没有在修的事。')}</section>
      <section class="tp-panel lg-owed" id="parked"><div class="tp-panel__head"><h2>放着 · ${int(blocks.parked.length)} 件<small>先不动手的，每件写清为什么放着、等什么；${positive(repairLimit) ? `自动修理同一件修 ${int(repairLimit)} 轮还没好，也先放到这里${readingNote(repairAt)}；` : ''}到那天还没了结就挪进欠着。${positive(checkLimit) ? `约好的事看满 ${int(checkLimit)} 次要给结局${readingNote(checkAt)}。` : ''}</small></h2></div>
      ${board('parked', '没有放着的事。')}</section>`;
  }
  // “现在”竖线跟着时间往右走
  setInterval(() => {
    for (const line of document.querySelectorAll('.lg-now')) {
      const pct = Math.min(100, (Date.now() - Number(line.dataset.from)) / Number(line.dataset.span) * 100);
      line.style.setProperty('--x', pct);
      line.parentElement?.style?.setProperty('--now-x', `${pct}%`);
    }
  }, 30000);

  // —— 最近了结的 ——
  function settledRows(d) {
    const open = new Set(owed(d).map(it => it.issue || it.id)), seen = new Set(), rows = [];
    const kept = decided(d).map(it => ({ ...it, at: it.at || it.outcome_at || it.accepted }));
    for (const row of [...list(d.history), ...kept]) {
      const key = row.issue || row.id, out = finalOf(row);
      if (row.state || !settledLabel(out) || open.has(key) || seen.has(key)) continue;
      seen.add(key); rows.push({ ...row, settled: out });
    }
    return rows.sort((a, b) => (stamp(b.at) || 0) - (stamp(a.at) || 0));
  }
  // 一件只剩摘要、没有逐轮经过时，写一句为什么
  function gapText(s = up) {
    const got = s.state?.data;
    if (got === undefined) return U.waitLine(U.waitWord, '', null, s.startedAt);
    const why = U.fieldText(got?.gap || got?.coverage?.gap || '', viewer).trim();
    return why ? `没有逐轮经过：${esc(why)}` : '账本只留了这一件的摘要，逐轮经过没有记下来。';
  }
  // 后台给的口径说明 {text, from}：近 7 天修好几次和自动任务页的“修好”、自动修理的成坏数的不是一回事，照写后台那句；
  // text 里没写哪天起的才补“几号起”
  function basis(b) {
    const text = b ? U.fieldText(b.text, viewer).trim() : '';
    if (!text) return '';
    const d = day(b.from), said = !d || /\d{1,2} *[-月.\/] *\d{1,2}/.test(text);
    const end = /[。！？；…!?;.]$/u.test(text) ? ' ' : ' · ';
    return F(b.text, '口径说明') + (said ? '' : `${end}<span class="live-unit">${esc(d)} 起</span>`);
  }
  const unworthyReason = v => U.fieldText(v, viewer).trim().replace(/^AI 判不值得修(?:[：:]\s*|$)/, '');
  function settledNote(r) {
    if (r.settled === 'handed_off') {
      const who = U.fieldText(r.repair_summary || r.outcome_text, viewer).trim().replace(/^交给了/, '交给');
      const href = typeof r.evidence_ref === 'string' && r.evidence_ref.startsWith('/live/') ? T.path(r.evidence_ref) : '';
      const value = href.startsWith('/live/') ? link(href, `${esc(who || HISTORY_OUTCOMES.handed_off)} ›`) : esc(who);
      return value ? `<span class="lg-settled__note">${value}</span>` : '';
    }
    if (r.settled === 'not_worth') {
      const reason = [r.repair_summary, r.outcome_text, r.reason].map(unworthyReason).find(Boolean);
      return reason ? `<span class="lg-settled__note">AI 判不值得修：${esc(reason)}</span>` : '';
    }
    return '';
  }
  // 同一分钟内同名的多件事仍一件一行，按当前列表顺序编号，不显示内部编号。
  function distinguish(rows) {
    const groups = new Map(), labels = new Map();
    for (const row of rows) {
      const key = when(row.at) + '|' + U.fieldText(titleOf(row), viewer);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    for (const group of groups.values()) if (group.length > 1)
      group.forEach((row, i) => labels.set(row, ` · 第 ${i + 1} 件`));
    return row => F(titleOf(row), '事项标题') + (labels.get(row) || '');
  }
  function settled(d) {
    const rows = settledRows(d), shown = rows.filter(r => !filter || r.settled === filter || filter === 'fixed' && r.settled === 'repo_cleanup');
    const label = distinguish(rows);
    const week = d.counts?.outcomes7 || {}, why7 = basis(d.outcomes7_basis ?? d.counts?.outcomes7_basis);
    const weekly = [known(week.fixed) && `${known(week.repo_cleanup) ? '其他事项办成' : '未分类'} ${int(week.fixed)} 次`,
      known(week.repo_cleanup) && `整理仓库 ${int(week.repo_cleanup)} 次`].filter(Boolean).join('，');
    const next = d.next;
    // 旧版账本没有全量分项，没翻完时只在底下报已读件数。
    const counts = d.history_counts || (!next && !(d.history_total > rows.length) &&
      Object.fromEntries(Object.keys(HISTORY_OUTCOMES).map(k => [k, rows.filter(r => r.settled === k).length])));
    const count = key => counts ? ' ' + int(key ? counts[key] ?? 0 : Object.values(counts).reduce((sum, n) => sum + n, 0)) : '';
    const breakdown = counts && (known(week.repo_cleanup) || known(d.history_counts?.repo_cleanup) || counts.repo_cleanup > 0)
      ? `全部历史中，整理仓库${count('repo_cleanup')} 件，其他事项办成${count('fixed')} 件。其他事项包括故障修复、约定检查等。${counts.repo_checked ? `另有${count('repo_checked')} 件只检查了仓库。` : ''}` : '';
    return `<section class="tp-panel lg-done" id="history"><div class="tp-panel__head"><h2>最近了结的</h2></div>
      <div class="tp-seg" role="group" aria-label="按结果看" aria-describedby="lg-settled-basis"><button type="button" data-filter="" aria-pressed="${!filter}">全部${count()}</button>${filters.map(k =>
        `<button type="button" data-filter="${k}" aria-pressed="${filter === k}">${k === 'fixed' ? '已办成' : settledLabel(k) + count(k)}</button>`).join('')}</div>
      <p class="tp-small lg-basis" id="lg-settled-basis">每件按最后的结局算一次。${breakdown}转交只算原单了结，问题是否解决要看接手记录。</p>
      ${weekly ? `<p class="tp-small lg-basis">近 7 天${weekly}。${known(week.repo_cleanup) ? why7 : '旧记录没有单列仓库整理。'}</p>` : ''}
      <ul class="lg-settled">${shown.map(r => `<li data-key="${esc(r.id)}" class="${r.id === up.id ? 'is-picked' : ''}"><span class="tp-tag" data-tone="${TONE[r.settled]}">${settledLabel(r.settled)}</span>
        <span><button type="button" class="lg-title" data-pick="${esc(r.id)}">${label(r)}</button>${titleMark(r)}${settledNote(r)}</span>${r.settled === 'to_owner' && r.owner_href ? link(r.owner_href, `已放进等${you()}的事 ›`) : ''}<time>${esc(when(r.at))}</time></li>`).join('')
        || `<li class="tp-empty">${filter ? '已读到的记录里没有这一类。' : '已读到的记录里还没有了结的。'}</li>`}</ul>
      <div class="lg-done__foot">${moreButton(next)}<span class="tp-small">已读到 ${int(rows.length)} 件${next ? '，还有更早的' : ''}</span></div></section>`;
  }

  // —— 点开一件 ——
  function merge(events, item) {
    const groups = [];
    for (const e of events) {
      let text = U.fieldText(e.reason || e.outcome_text || e.repair_summary || '', viewer).trim();
      if (text === noDelivery && e.id === item.id) {
        const same = list(item.rounds).filter(r => stamp(r.end_at) != null && stamp(r.end_at) === stamp(e.at) && r.deliverable);
        const value = same.length === 1 ? U.fieldText(same[0].deliverable, viewer).trim() : '';
        if (value && !/^仅本人可见[。.]?$/.test(value)) text = value;
      }
      const key = `${e.event || ''}|${finalOf(e) || ''}|${text}`, last = groups.at(-1);
      if (last && last.key === key) { last.rows.push(e); continue; }
      groups.push({ key, text, rows: [e] });
    }
    return groups;
  }
  function summaryItem(d, id) {
    const repeat = list(d.repeat_fixes?.items).map(r => ({ ...r, repeat: true }));
    return [...owed(d), ...settledRows(d), ...list(d.items), ...repeat].find(r => r.id === id);
  }
  function detailKey(d, id) {
    const it = summaryItem(d, id);
    return [id, it?.changed, it?.last_at, it?.at, it?.check_count, it?.state, it?.outcome, it?.next_at, it?.running?.href, it?.running?.round_id, it?.wait?.kind, claimed(it || {}), it && U.fieldText(titleOf(it), viewer)].join('|');
  }
  // 经过里的一步（并成一组的几条事件）：什么时候、一句话、去哪一轮或哪场对话、是不是没修好
  function step(g) {
    const a = g.rows[0], z = g.rows.at(-1), n = g.rows.length, out = finalOf(a), result = settledLabel(out);
    const round = ROUND[out] ? out : a.to, label = result || ROUND[round] || EVENT[a.event] || '记了一笔';
    const failed = out === 'not_done' || !result && (round === 'not_fixed' || round === 'not_done');
    const gaps = g.rows.slice(1).map((r, i) => stamp(r.at) - stamp(g.rows[i].at));
    const even = n > 2 && gaps.every(x => Math.abs(x - gaps[0]) < 60000) ? gaps[0] : null;
    const every = even ? (even % 3600000 === 0 ? (even === 3600000 ? '每小时' : `每 ${even / 3600000} 小时`) : `每 ${Math.round(even / 60000)} 分钟`) : '';
    const head = esc(n > 1 ? span(a.at, z.at) : when(a.at));
    const body = n > 1 ? `${every ? every + '一次，' : ''}${a.event === 'attempt' && !result && !ROUND[out] ? `处理了 ${n} 轮` : `${label}，共 ${n} 次`}${g.text ? `，都是：${esc(g.text)}` : ''}` : `${label}${g.text ? `：${esc(g.text)}` : ''}`;
    // 这一步是哪一轮、哪场对话做的：后台给了地址（source_href）就挂“那一轮 ›”“那场对话 ›”；没地址照后台给的原因写一句小字（M722“点不进对话”）
    // 对话被藏的那一步：访客版后台给了那一轮的地址照给，原因（如“这一轮的对话仅本人可见。”）照字写在后面；本人版挂“访客看不到”
    const src = [...g.rows].reverse().map(r => {
      if (Object.hasOwn(r, 'source_href')) return r.source_href;
      const at = stamp(r.at), rounds = list(r.rounds), exact = rounds.find(x => x?.id && typeof r.evidence_ref === 'string' && r.evidence_ref.endsWith(`#${x.id}`));
      const matching = rounds.filter(x => x && at != null && stamp(x.at) != null && stamp(x.at) - 2000 <= at && at <= stamp(x.end_at || x.at) + 600000);
      return R.runHref(r.automation_run) || (exact || (matching.length === 1 ? matching[0] : null))?.source_href;
    }).find(h => T.path(h));
    const why = g.rows.map(r => U.fieldText(r.source_unavailable_reason ?? '', viewer).trim()).find(Boolean);
    const hidden = g.rows.flatMap(r => list(r.rounds)).find(x => x?.visitor_labels?.conversation === 'hidden');
    // 访客版：那一轮标了只给本人看、访客页头已经发布时，后台另给页头读口 source_header_href（/computer-access/live/v1/chats/{访客别名}），照 HEADLINK A 挂“看对话页头 ›”（M1078）
    const headerId = viewer === 'public' && !R.runPage(src)?.startsWith('/live/automation/run/')
      ? g.rows.map(r => /\/chats\/([^/?#]+)/.exec(String(r.source_header_href || ''))?.[1]).find(Boolean) : '';
    const header = headerId ? ` · ${link(T.path('/live/chat/', { id: decodeURIComponent(headerId) }), '看对话页头 ›')}` : '';
    const go = `${src ? ` ${link(src, /^\/live\/chat\//.test(src) ? '那场对话 ›' : '那一轮 ›')}` : ''}${hidden ? vtag(hidden, 'conversation', '这一轮的对话') : ''}${why ? ` <small class="lg-why">${esc(why)}</small>` : ''}${header}`;
    return { head, body, go, failed };
  }
  // 点开的这件为什么没有经过、正在读、读不到，写一句
  const endText = s => s.state?.denied ? U.fieldHtml({ visibility: 'owner' }, { name: '这件事的详情', kind: 'public' }) : s.state?.notFound ? '这件不在账上了，可能已经并进别的一件。' : '';
  const offlineText = s => s?.state?.hostOff || window.Live?.hostOff?.() ? '电脑已关机，开机后可看。' : '这件的详情暂时没读到，正在重连。';
  const again = s => `<button type="button" class="lg-more" data-${s === up ? 'pick' : 'rep'}="${esc(s.id)}">${retry(s.state)}</button>`;
  function readNote(s, lines) {
    const st = s.state, oldAt = when(st?.shownAt);
    return endText(s) || (oldAt && (st?.pending || st?.failed) ? readingNote(st.shownAt)
      : st?.pending ? U.waitLine(st?.readFailed ? U.againWord : U.waitWord, '', st.nextAt, s.startedAt) : st?.offlineMissing ? offlineText(s) : st?.failed ? again(s) : lines ? '' : gapText(s));
  }
  const chipsOf = (d, it) => [active(it) && '正在办', it.repeat && (known(it.broken_30d) ? `近 ${int(repeatDays(d))} 天坏了 ${int(it.broken_30d)} 次` : it.reopen_count > 0 && `又出现过 ${int(it.reopen_count)} 次`), seenChecks(it), it.done_when && `算完：${F(it.done_when, '怎么算完')}`].filter(Boolean);
  const relatedOf = it => [it.task_name && `自动任务「${F(it.task_name)}」`, it.conversation_title && `对话「${F(it.conversation_title)}」`, it.project_name && `项目「${F(it.project_name)}」`].filter(Boolean).join(' · ');
  const eventsOf = (d, it, s) => [...(list(s.state?.data?.history).length ? list(s.state.data.history) : list(d.history).filter(r => (r.issue || r.id) === (it.issue || it.id)))].sort((a, b) => (stamp(a.at) || 0) - (stamp(b.at) || 0));
  const noDelivery = '旧记录留了这轮的结论，没有写下做法或交付。';
  // 进展那句经过里已经写了就不再写一遍
  function progressOf(it, groups) {
    const progress = it.progress_summary || it.outcome_text, sentence = value => U.fieldText(value, viewer).trim().replace(/[。！？.!?]+$/u, '');
    return progress && !(groups.length && U.fieldText(progress, viewer).trim() === noDelivery) && !groups.some(group => sentence(group.text) === sentence(progress)) ? progress : '';
  }
  function detail(d) {
    const summary = summaryItem(d, up.id), fresh = up.state?.data?.item;
    const it = { ...summary, ...fresh };
    if (!it.id) return `<section class="tp-panel lg-detail" id="detail"><div class="tp-panel__head"><h2>点开一件</h2></div><p class="tp-empty">${!up.id ? kind ? '这一类没有还在跟进的事项。' : '点左边或上面任一件，这里看它的经过。'
      : endText(up) || (up.state?.pending ? U.waitLine(up.state?.readFailed ? U.againWord : U.waitWord, '', up.state.nextAt, up.startedAt)
      : up.state?.offlineMissing ? offlineText(up) : again(up))}</p></section>`;
    const groups = merge(eventsOf(d, it, up), it), progress = progressOf(it, groups);
    const lines = groups.map(g => { const { head, body, go, failed } = step(g); return `<li${failed ? ' data-tone="bad"' : ''}><b>${head}</b>${body}${go}</li>`; }).join('');
    if (!(fresh || it).state && settledLabel(finalOf(it))) it.settled = finalOf(it);
    const pending = !it.settled && showProgress(it) ? pendingText(it) : '';
    const next = nextOf(it), note = readNote(up, lines), related = relatedOf(it), chips = chipsOf(d, it);
    return `<section class="tp-panel lg-detail" id="detail"><div class="tp-panel__head"><h2>点开一件</h2>${link('/live/issue/?id=' + encodeURIComponent(it.id), '完整经过 ›')}</div>
      <p class="lg-detail__t">${detailTitle(summary, it, '事项标题')}</p><p class="lg-chips">${chips.map(c => `<span class="tp-pill">${c}</span>`).join('')}</p>
      ${progress ? `<p class="tp-small">${F(progress, '进展')}</p>` : ''}
      <ol class="lg-steps">${lines || (it.accepted || it.first_at ? `<li><b>${esc(when(it.accepted || it.first_at))}</b>${it.repeat ? '第一次出现' : 'AI 接手'}</li>${it.repeat && it.last_at ? `<li><b>${esc(when(it.last_at))}</b>最近一次又出现</li>` : ''}` : '')}${!lines && it.settled ? `<li><b>${it.at && stamp(it.at) !== stamp(it.accepted) ? esc(when(it.at)) : '哪天定的没记下'}</b>${settledLabel(it.settled)}</li>` : ''}${pending ? `<li class="is-next"><b>现在</b>${pending}</li>` : ''}
        ${it.settled || !stamp(next) ? '' : full(it) ? `<li class="is-next"><b>${esc(when(next))}</b>${it.overdue || stamp(next) <= Date.now() || kindOf(it) !== 'repair' ? '原定核对时间' : '下次核对'}</li>`
        : `<li class="is-next"><b>${esc(when(next))}</b>下次看${known(it.check_count) ? `，第 ${int(it.check_count + 1)} 次` : ''}</li>`}</ol>
      ${note ? `<p class="tp-small lg-gap">${note}</p>` : ''}${related ? `<p class="tp-small lg-rel">${related}</p>` : ''}</section>`;
  }

  // 老读口的 broken_30d 本来就是近 30 天；停手规则只展示读到的现行值。
  const repeatDays = d => positive(d.policy?.repeat_window_days) ? d.policy.repeat_window_days : 30;
  // 次数、色块和逐日明细共用这份账本的截止时刻，等下一批读数到了再移动窗口。
  const repeatAt = d => stamp(d.window?.to) ?? stamp(d.new_ledger?.as_of) ?? stamp(d.source_at)
    ?? stamp(d.at) ?? stamp(d.as_of) ?? stamp(state?.meta?.at) ?? Date.now();
  // —— 反复出现：一件一块，坏得越多块越大（本人 12-09 08:03 选的红绿大块，M1996）——
  // 每件按“近 30 天坏了几次”排（后台 broken_30d，每次坏的时刻是 broken_at）；后台没给这个数的旧包照旧按重开几次（reopen_count）。
  const broke = it => Number.isInteger(it.broken_30d) && it.broken_30d > 0 ? it.broken_30d : null;
  const reopened = it => Number.isInteger(it.reopen_count) && it.reopen_count > 0 ? it.reopen_count : null;
  const dayNo = t => Math.floor((t + 8 * 3600000) / DAY);   // 北京时间的第几天
  const dayOf = n => new Date(n * DAY).toISOString();   // 这一天北京 08:00，拿去写“12-06”
  function repeatRows(d) {
    const r = d.repeat_fixes || {}, now = repeatAt(d), days = repeatDays(d), from = now - days * DAY, today = dayNo(now);
    if (!list(r.items).length) return [];
    // 反复出现的记录有时只带登记时的原话，色块也要跟着主表改名。
    const titles = new Map();
    for (const row of [...list(d.items), ...list(d.history)]) {
      if (!titles.has(row.id) && titleKey(row) === 'plain_title') titles.set(row.id, row.plain_title);
    }
    // 后台给了“近 30 天坏了几次”就只列坏了 2 次以上的（或已转给本人的）；没给这个数的（比如约好再查的那几件只记了重开）不算坏，不进这一块
    const counted = list(r.items).some(it => Number.isInteger(it.broken_30d));
    return list(r.items).filter(it => it.handed_to_owner || (counted ? (broke(it) ?? 0) >= 2 : reopened(it) != null))
      .sort((a, b) => (broke(b) ?? -1) - (broke(a) ?? -1) || (stamp(b.last_at) || 0) - (stamp(a.last_at) || 0)).map(it => {
        const at = list(it.broken_at).length ? list(it.broken_at) : list(it.reopen_at).length ? list(it.reopen_at) : [it.first_at, it.last_at];
        const times = at.map(stamp).filter(t => t && t >= from && t <= now), bars = Array(days + 1).fill(0);
        for (const t of times) { const i = days - (today - dayNo(t)); if (i >= 0) bars[i]++; }
        // 近 3 天（连今天）比再往前 3 天
        const sum = (a, b) => bars.slice(a, b).reduce((x, y) => x + y, 0), near = sum(days - 2), past = sum(days - 5, days - 2);
        const named = U.fieldText(titles.get(it.id) ?? titleOf(it), viewer).trim() || '这一件', last = times.length ? day(new Date(Math.max(...times)).toISOString()) : '';
        return { it, id: it.id, n: broke(it) ?? reopened(it) ?? 0, bars, tone: near ? near < past ? 'less' : 'bad' : 'calm',
          name: viewer === 'owner' ? named : publicText(named), line: near ? `近 3 天 ${int(near)} 次，之前 3 天 ${int(past)} 次` : last && `${last} 以后没再坏` };
      });
  }
  // 名字只在词和词之间折行（数字跟着它的单位走）
  const words = window.Intl?.Segmenter && new Intl.Segmenter('zh', { granularity: 'word' });
  function soft(name) {
    const text = name.replace(/(\d) (?=[\u3400-\u9fff])/g, '$1\u00a0');
    if (!words) return text;
    let out = '', prev = '';
    for (const { segment } of words.segment(text)) {
      if (out && !/^[\s\u00a0，。；：、！？）》”’…·%,.:;!?)]/.test(segment) && !/[\s\u00a0（《“‘(]$/.test(prev)) out += '\u200b';
      out += segment; prev = segment;
    }
    return out;
  }
  // 排块：左边一两列竖着叠大块，右边剩下的一排排横着放小块，右下角留给没放进来的小方格。
  // 大图放几块、每列几块、每排几块都试一遍，挑块形最匀、每块都写得下名字的。W、H 已经多算一道缝宽。
  const GAP = 10, REST_HEAD = 58, MIN_W = 160, MIN_H = 118, BAND = { bad: 0, less: 1, calm: 2 };
  // 小方格一排几个：排数不变，挑最后一排最满的
  function dotCols(n, w, dot) {
    const most = Math.max(1, Math.floor((w - GAP + 5) / dot)), rows = Math.ceil(n / most), full = c => (n - 1) % c / c;
    let cols = most;
    for (let c = most - 1; c > 0 && Math.ceil(n / c) === rows; c--) if (full(c) > full(cols)) cols = c;
    return cols;
  }
  function arrange(counts, W, H) {
    const dot = W < 1000 ? 23 : 25, restHeight = (n, w) => n ? REST_HEAD + Math.ceil(n / dotCols(n, w, dot)) * dot : 0;
    const misfit = (w, h) => Math.log(w / h / 1.2) ** 2 + (w < MIN_W ? 4 + (MIN_W - w) / 4 : 0) + (h < MIN_H ? 4 + (MIN_H - h) / 4 : 0);
    let best = null;
    // 块的大小照次数走（.8 次方）；窗口小、次数又悬殊，小块写不下名字时，把大小差距收一点再试
    for (const power of [.8, .65, .5]) for (let n = Math.min(16, counts.length), size = counts.map(v => Math.max(1, v) ** power); n >= 1; n--) {
      const rest = counts.length - n;
      if (rest && rest < 4) continue;   // 只剩一两件就不单开一片小方格
      const add = (a, b) => size.slice(a, b).reduce((x, y) => x + y, 0);
      for (let one = 0; one <= Math.min(3, n); one++) for (let two = 0; two <= (one ? Math.min(4, n - one) : 0); two++) {
        const cut = one + two, left = n - cut;
        if (!left && rest) continue;
        const A = add(0, one), B = add(one, cut), C = add(cut, n);
        let wz = W, unit = 0;
        for (let k = 0; k < 8; k++) { unit = (W * H - wz * restHeight(rest, wz)) / (A + B + C); wz = W - (A + B) * unit / H; }
        const hz = H - restHeight(rest, wz);
        if (left ? wz < (rest ? 345 : MIN_W) || hz < MIN_H : Math.abs(wz) > 1) continue;
        const boxes = [];
        let x = 0, bad = 0;
        for (const [a, b, sum] of [[0, one, A], [one, cut, B]]) if (b > a) {
          const w = sum * unit / H;
          for (let i = a, y = 0; i < b; i++) { const h = size[i] / sum * H; boxes.push({ x, y, w, h }); bad += misfit(w, h); y += h; }
          x += w;
        }
        // 右边：从上往下分几排，挑最匀的分法
        const cost = Array(left + 1).fill(Infinity), from = Array(left + 1).fill(0);
        cost[0] = 0;
        for (let j = 1; j <= left; j++) for (let i = 0; i < j; i++) {
          const sum = add(cut + i, cut + j), h = sum / C * hz;
          let c = cost[i];
          for (let k = i; k < j; k++) c += misfit(size[cut + k] / sum * wz, h);
          if (c < cost[j]) { cost[j] = c; from[j] = i; }
        }
        const rows = [];
        for (let j = left; j > 0; j = from[j]) rows.unshift([from[j], j]);
        let y = 0;
        for (const [i, j] of rows) {
          const sum = add(cut + i, cut + j), h = sum / C * hz;
          let rx = x;
          for (let k = i; k < j; k++) { const w = size[cut + k] / sum * wz; boxes.push({ x: rx, y, w, h }); rx += w; }
          y += h;
        }
        const score = (bad + cost[left]) / n - Math.log(n) * .5 - (two ? .1 : 0) - (one === 2 ? .06 : 0) + (.8 - power) * .5;
        if (!best || score < best.score) best = { score, boxes, rest: rest && { x, y: hz, w: wz, h: H - hz, dot, cols: dotCols(rest, wz, dot) } };
      }
    }
    return best;
  }
  // 一块里写得下什么：字号从大到小试，先要名字、次数、近 3 天那句和小柱子都放得下；放不下先省那句，再省小柱子，次数最后省
  // 每档：名字字号、行高、次数字号。后一块的次数不比前一块大（cap），免得坏得少的反而字大
  const FITS = [[20, 28, 62], [18, 26, 50], [16, 23, 40], [14.5, 20, 32], [13.5, 19, 27]], SMALL = [15, 14, 13.5, 13, 12.5];
  let pen, face;
  function wide(text, px, weight) {
    pen ||= document.createElement('canvas').getContext('2d');
    pen.font = `${weight} ${px}px ${face ||= getComputedStyle(repeatBox).fontFamily}`;
    return pen.measureText(text).width;
  }
  // 这个名字照词折行要几行
  function linesOf(name, px, width) {
    let n = 1, x = 0;
    width = Math.max(40, width);
    for (const part of soft(name).split(/\u200b|(?<= )/)) {
      const w = wide(part, px, 700);
      if (x && x + wide(part.trimEnd(), px, 700) > width) { n++; x = 0; }
      x += w;
      while (x > width) { n++; x -= width; }
    }
    return n;
  }
  // 一行放不下的，行数不多出来就折在“：”后面、“（”前面，不折在半句里
  function folded(name, px, width) {
    const lines = linesOf(name, px, width), [a, b] = lines > 1 ? name.split(/(?<=：)|(?=（)/, 2) : [];
    return a && b && a + b === name && linesOf(a, px, width) + linesOf(b, px, width) <= lines ? [a + '\n' + b, lines] : [name, lines];
  }
  function fit(row, w, h, cap) {
    const pad = w >= 300 ? 22 : w >= 220 ? 18 : 14, iw = w - pad * 2, ih = h - pad * 2, top = [300, 230, 180, 160, 0].findIndex(v => w >= v);
    const small = row.line && SMALL.slice(top).find(px => wide(row.line, px, 500) <= iw - 4);
    for (const want of [2, 1, 0]) for (const [px, lh, big] of FITS.slice(top)) {
      const [name, lines] = folded(row.name, px, iw - 1), line = want === 2, num = Math.min(big, cap);
      if (lines > 3 || line && !small) continue;
      const used = lines * lh + 8 + num * 1.1 + (line ? small * 1.5 + 2 : 0), room = ih - used - 12;
      if (want ? room >= (h > 220 ? 32 : 18) : used <= ih) return { name, pad, px, lh, lines, num, small: small || 13, line, bars: want ? Math.min(room, h * .34, 120) : 0 };
    }
    const [px, lh, big] = FITS.at(-1), num = Math.min(big, cap);
    return { name: folded(row.name, px, w - 24)[0], pad: 12, px, lh, num, small: 13, lines: Math.max(1, Math.min(3, Math.floor((h - 24 - num * 1.1 - 6) / lh))), line: false, bars: 0 };
  }

  let repeatBox, boxOf, repeatOpen = 0, tiles = new Map(), dots = new Map(), extra = new Map();
  const put = (el, html) => { html = window.LiveWait.againMarksHtml(publicHtml(html, viewer)); if (el.put !== html) { el.put = html; el.innerHTML = html; } };
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function setBars(box, bars) {
    const top = Math.max(1, ...bars);
    if (box.childElementCount !== bars.length) box.innerHTML = '<i></i>'.repeat(bars.length);
    bars.forEach((n, i) => box.children[i].style.setProperty('--lg-v', (n / top).toFixed(3)));
  }
  // 这一块不跟着上面整块重画：自己一套节点，换数时块挪过去、数换掉，点开的、展开的、滚到哪都留着
  function repeatHost() {
    if (repeatBox) return repeatBox;
    repeatBox = document.createElement('div');
    repeatBox.className = 'tp lg-rep';
    repeatBox.innerHTML = `<section class="tp-panel lg-map" id="repeat"><div class="lg-map__screen"><div class="tp-panel__head"><h2></h2></div>
        <p class="lg-map__key"><span>块越大，坏得越多</span><span><i data-tone="bad"></i>还在坏，没见少</span><span><i data-tone="less"></i>还在坏，但少了</span><span><i data-tone="calm"></i>三天没再坏</span></p>
        <div class="lg-map__box"><div class="lg-map__rest"><p><span></span><button type="button" class="lg-more" data-rep-more aria-controls="repeat-more"><span class="tp-chev"></span></button></p><div class="lg-map__dots"></div></div></div></div>
        <div class="lg-map__more" id="repeat-more"></div><p class="lg-map__foot"><button type="button" class="lg-more" data-rep-more></button><button type="button" class="lg-more" data-rep-less aria-expanded="true"><span class="tp-chev">收起</span></button></p>
        <span class="lg-map__tip" aria-hidden="true"></span></section>
      <section class="tp-panel lg-detail lg-repcard" id="repeat-detail"><div class="tp-panel__head"><h2>点开一件</h2><span></span></div><div class="lg-repcard__top"></div>
        <div class="lg-repcard__chart"><div class="lg-bars"></div><div class="lg-repcard__axis" aria-hidden="true"></div></div><div class="lg-repcard__log"></div></section><section class="tp-panel lg-rep__empty"></section>`;
    page.root.after(repeatBox);
    boxOf = Object.fromEntries(Object.entries({ map: '.lg-map', h2: '.lg-map h2', box: '.lg-map__box', rest: '.lg-map__rest', say: '.lg-map__rest p > span', more: '.lg-map__rest [data-rep-more] span', dots: '.lg-map__dots',
      extra: '.lg-map__more', foot: '.lg-map__foot', tip: '.lg-map__tip', card: '.lg-repcard', link: '.lg-repcard .tp-panel__head span', top: '.lg-repcard__top', bars: '.lg-repcard .lg-bars', chart: '.lg-repcard__chart', axis: '.lg-repcard__axis', log: '.lg-repcard__log', empty: '.lg-rep__empty' })
      .map(([k, sel]) => [k, repeatBox.querySelector(sel)]));
    boxOf.next = boxOf.foot.querySelector('[data-rep-more]');
    repeatBox.addEventListener('click', e => {
      const b = e.target.closest('[data-rep]');
      if (b) { low.user = true; pick(b.dataset.rep, false, low); return; }
      if (e.target.closest('[data-rep-more]')) { repeatOpen += 24; drawRepeats(); return; }
      const less = e.target.closest('[data-rep-less]');
      if (less) { repeatOpen = 0; U.anchorFold(less, drawRepeats, () => boxOf.rest.querySelector('[data-rep-more]')); }
    });
    // 小方格指上去（或按 Tab 走到）写名字和次数
    const tip = e => {
      const dot = e.target.closest?.('.lg-dot'), on = dot && e.type !== 'pointerout' && e.type !== 'focusout';
      boxOf.tip.classList.toggle('is-on', Boolean(on));
      if (!on) return;
      boxOf.tip.textContent = dot.getAttribute('aria-label');
      const a = dot.getBoundingClientRect(), m = boxOf.map.getBoundingClientRect(), w = boxOf.tip.offsetWidth;
      boxOf.tip.style.left = `${Math.max(12, Math.min(m.width - w - 12, a.left + a.width / 2 - m.left - w / 2))}px`;
      boxOf.tip.style.top = `${a.top - m.top - boxOf.tip.offsetHeight - 8}px`;
    };
    for (const type of ['pointerover', 'pointerout', 'focusin', 'focusout']) boxOf.dots.addEventListener(type, tip);
    let width = 0, height = 0;
    boxOf.resize = new ResizeObserver(([{ contentRect: r }]) => {
      if (Math.abs(r.width - width) < .5 && Math.abs(r.height - height) < .5) return;
      ({ width, height } = r);
      if (!r.width) return;
      drawTiles(true);
    });
    boxOf.resize.observe(boxOf.box);
    document.fonts?.ready.then(() => { planned = {}; drawTiles(true); });
    // 快滚到了才读右边那张卡的经过
    boxOf.cancelNear = U.near(boxOf.map, () => { low.near = true; if (low.id && !low.read && state?.data) pick(low.id, true, low); }, false, 900);
    // 滚到这一块时块一块块落下、柱子长出来，只演一次
    boxOf.enter = new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); enter([...tiles.values()].map(t => t.el)); } }, { rootMargin: '0px 0px -16% 0px' });
    boxOf.enter.observe(boxOf.map);
    return repeatBox;
  }
  function enter(els) {
    const ease = 'cubic-bezier(.2,.8,.2,1)';
    els.forEach((el, i) => {
      el.animate([{ opacity: 0, transform: 'translateY(16px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: i * 35, easing: ease, fill: 'backwards' });
      [...el.querySelectorAll('.lg-bars i')].forEach((bar, j) => bar.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 520, delay: 220 + i * 35 + j * 9, easing: ease, fill: 'backwards' }));
    });
  }
  function tile(map, row, parent) {
    let t = map.get(row.id);
    if (!t) {
      const el = document.createElement('div');
      el.className = 'lg-tile';
      el.innerHTML = '<button type="button" class="lg-tile__b"><span class="lg-tile__t"></span><span class="lg-tile__n"><b></b>次</span><span class="lg-tile__l"></span><span class="lg-bars" aria-hidden="true"></span></button><span class="lg-tile__to"></span>';
      const [button, to] = el.children, [name, num, line, bars] = button.children;
      t = { el, button, to, name, num: num.firstChild, line, bars };
      map.set(row.id, t); parent.append(el);
    }
    if (t.button.dataset.rep !== row.id) t.button.dataset.rep = row.id;
    t.el.dataset.tone = row.tone;
    if (map !== tiles) setText(t.name, soft(row.name));
    setText(t.num, int(row.n)); setText(t.line, row.line || '');
    t.button.title = `${row.name}：近 ${int(row.bars.length - 1)} 天坏了 ${int(row.n)} 次${row.line ? `，${row.line}` : ''}`;
    t.button.setAttribute('aria-pressed', String(low.id === row.id));
    const it = row.it;
    put(t.to, it.handed_to_owner ? it.owner_href ? link(it.owner_href, `已转给${you()} ›`) : `已转给${you()}` : '');
    return t;
  }
  // 多出来的、换走的块淡出去
  function drop(map, keep) {
    for (const [id, t] of map) if (!keep.has(id)) {
      map.delete(id);
      t.el.style.pointerEvents = 'none';
      t.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).finished.finally(() => t.el.remove()).catch(() => {});
    }
  }
  let repeatList = [], planned = {};
  // still：拉窗口时当场排好，不慢慢挪
  function drawTiles(still) {
    const W = boxOf?.box.clientWidth, H = boxOf?.box.clientHeight;
    if (!W || !H || !repeatList.length) return;
    const counts = repeatList.map(r => r.n), key = `${counts}|${W}|${H}`;
    if (planned.key !== key) planned = { key, plan: arrange(counts, W + GAP, H + GAP) };
    const { plan } = planned, shown = plan ? repeatList.slice(0, plan.boxes.length) : [], others = repeatList.slice(shown.length);
    const focus = document.activeElement, first = !tiles.size, moves = [];
    let cap = Infinity;
    shown.forEach((row, i) => {
      const { x, y, w: bw, h: bh } = plan.boxes[i], w = bw - GAP, h = bh - GAP, fresh = !tiles.has(row.id), t = tile(tiles, row, boxOf.box), f = fit(row, w, h, cap), st = t.el.style;
      cap = f.num;
      const was = { left: st.left, top: st.top, width: st.width, height: st.height }, now = { left: `${x.toFixed(1)}px`, top: `${y.toFixed(1)}px`, width: `${w.toFixed(1)}px`, height: `${h.toFixed(1)}px` };
      Object.assign(st, now);
      for (const k of ['pad', 'px', 'lh', 'num', 'small', 'bars']) st.setProperty(`--lg-${k}`, `${f[k]}px`);
      st.setProperty('--lg-lines', f.lines); st.setProperty('--lg-to', `${f.pad + f.lines * f.lh + f.num * .55 - 5}px`);
      setText(t.name, soft(f.name)); t.line.hidden = !f.line; t.bars.hidden = !f.bars;
      if (f.bars) setBars(t.bars, row.bars);
      if (!still && !first && fresh) moves.push([t.el, { opacity: 0 }, { opacity: 1 }]);
      else if (!still && !fresh && Object.keys(now).some(k => now[k] !== was[k])) moves.push([t.el, was, now]);
    });
    // Tab 走的次序跟大小次序一样；换了次序的节点会丢焦点，补回去
    shown.forEach((row, i) => { const el = tiles.get(row.id).el; if (boxOf.box.children[i] !== el) boxOf.box.insertBefore(el, boxOf.box.children[i] || null); });
    if (focus !== document.activeElement && boxOf.box.contains(focus)) focus.focus({ preventScroll: true });
    for (const [el, from, to] of moves) el.animate([from, to], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' });
    drop(tiles, new Set(shown.map(r => r.id)));
    drawRest(others, plan?.rest);
  }
  function drawRest(rows, at) {
    boxOf.rest.hidden = !rows.length;
    if (at) for (const [k, v] of [['left', at.x], ['top', at.y], ['width', at.w - GAP], ['height', at.h - GAP]]) boxOf.rest.style[k] = `${v}px`;
    if (at) { boxOf.dots.style.setProperty('--lg-cell', `${at.dot - 5}px`); boxOf.dots.style.setProperty('--lg-cols', at.cols); }
    // 小方格按颜色归拢成三片：红、杏、绿
    [...rows].sort((a, b) => BAND[a.tone] - BAND[b.tone]).forEach((row, i) => {
      let b = dots.get(row.id);
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'lg-dot'; b.dataset.rep = row.id; dots.set(row.id, b); }
      b.dataset.tone = row.tone;
      b.setAttribute('aria-label', `${row.name}：坏了 ${int(row.n)} 次`); b.setAttribute('aria-pressed', String(low.id === row.id));
      if (boxOf.dots.children[i] !== b) boxOf.dots.insertBefore(b, boxOf.dots.children[i] || null);
    });
    const ids = new Set(rows.map(r => r.id));
    for (const [id, b] of dots) if (!ids.has(id)) { b.remove(); dots.delete(id); }
    const open = Math.min(repeatOpen, rows.length), more = rows.length - open, few = rows.map(r => r.n).sort((a, b) => a - b), top = few[Math.floor((few.length - 1) * .6)], all = few.at(-1) === top;
    if (rows.length) setText(boxOf.say, `还有 ${int(rows.length)} 件，${all ? '都' : '多数'}只坏过 ${few[0] === top ? int(top) : `${int(few[0])}–${int(top)}`} 次`);
    boxOf.more.parentElement.hidden = open > 0; setText(boxOf.more, `再看 ${int(more)} 件`);
    boxOf.foot.hidden = !open; boxOf.next.hidden = !more; put(boxOf.next, `<span class="tp-chev">再看 ${int(more)} 件</span>`);
    const listed = rows.slice(0, open), fresh = listed.filter(r => !extra.has(r.id));
    listed.forEach((row, i) => {
      const t = tile(extra, row, boxOf.extra);
      t.line.hidden = t.bars.hidden = true;
      if (boxOf.extra.children[i] !== t.el) boxOf.extra.insertBefore(t.el, boxOf.extra.children[i] || null);
    });
    for (const [id, t] of extra) if (!listed.some(r => r.id === id)) { t.el.remove(); extra.delete(id); }
    boxOf.extra.hidden = !open;
    if (fresh.length && fresh.length <= 24 && drawRest.drawn) enter(fresh.map(r => extra.get(r.id).el));
    drawRest.drawn = true;
  }
  // 右边那张卡：名字、坏了几次、每天几次的柱子、从最近一天往回一天一行（那天修过、恢复过的写在下面）
  function drawRepeatCard(d) {
    const row = repeatList.find(r => r.id === low.id), summary = summaryItem(d, low.id), fresh = low.state?.data?.item;
    const it = { ...summary, ...row?.it, ...fresh, ...(row ? { repeat: true, broken_30d: row.it.broken_30d } : null) };
    if (it.check_count === 0) it.check_count = null;   // 一次没看过就不写“看过 0 次”
    const days = repeatDays(d), today = dayNo(repeatAt(d)), bars = row?.bars || Array(days + 1).fill(0), turned = boxOf.card.dataset.id !== low.id;
    boxOf.card.dataset.id = low.id; boxOf.card.dataset.tone = row?.tone || 'calm';
    put(boxOf.link, link('/live/issue/?id=' + encodeURIComponent(low.id), '完整经过 ›'));
    const events = it.id ? eventsOf(d, it, low) : [], progress = progressOf(it, merge(events, it)), handed = it.handed_to_owner ? it.owner_href ? link(it.owner_href, `已转给${you()} ›`) : `已转给${you()}` : '';
    put(boxOf.top, `<p class="lg-detail__t">${it.id ? detailTitle(summary, it, '反复出现的问题') : ''}</p>
      <p class="lg-chips">${chipsOf(d, it).map(c => `<span class="tp-pill">${c}</span>`).join('')}${handed}</p>${progress ? `<p class="tp-small">${F(progress, '进展')}</p>` : ''}`);
    boxOf.chart.hidden = !row;
    setBars(boxOf.bars, bars);
    const top = Math.max(...bars), peak = bars.indexOf(top);
    bars.forEach((n, i) => {
      const bar = boxOf.bars.children[i], text = `${day(dayOf(today - days + i))} ${n ? `坏了 ${int(n)} 次` : '没坏'}`;
      if (bar.title !== text) bar.title = text;
      if (n && i === peak) bar.dataset.top = int(n); else delete bar.dataset.top;
    });
    const ticks = [0, 1, 2, 3].map(k => Math.round(k * days / 3));
    const repLabels = ticks.map(i => {
      const k = T.dayKey(dayOf(today - days + i));
      return { text: k.slice(5), year: k.slice(0, 4), title: k };
    });
    const repAxis = T.axisTicks(repLabels, { x: idx => (ticks[idx] + .5) / (days + 1) * 300, width: 300, fontSize: 12.5, subFontSize: 9.5, minGap: 8 });
    if (boxOf.axis.style) boxOf.axis.style.height = repAxis.hasSub ? '30px' : '';
    put(boxOf.axis, repAxis.ticks.map(t => `<span style="left:${(ticks[t.i] + .5) / (days + 1) * 100}%;line-height:14px;text-align:center" title="${esc(t.title)}">${esc(t.text)}${t.sub ? `<small style="display:block;font-size:9.5px;line-height:12px;color:#8a897f">${esc(t.sub)}</small>` : ''}</span>`).join(''));
    const byDay = new Map(), at = n => byDay.get(n) || byDay.set(n, { n: 0, events: [] }).get(n);
    bars.forEach((n, i) => { if (n) at(today - days + i).n = n; });
    for (const e of events) if (stamp(e.at)) at(dayNo(stamp(e.at))).events.push(e);
    const log = [...byDay].sort((a, b) => b[0] - a[0]).map(([n, x]) => {
      const steps = merge(x.events, it).map(step).reverse().map(s => `<p class="lg-day__s"${s.failed ? ' data-tone="bad"' : ''}>${s.body}${s.go}</p>`).join('');
      return `<li><b>${esc(day(dayOf(n)))}</b>${x.n ? `<strong>坏了 ${int(x.n)} 次</strong>` : ''}${steps}</li>`;
    }).join('');
    const note = low.read || low.state ? readNote(low, log) : '', related = relatedOf(it);
    put(boxOf.log, `${log ? `<ol class="lg-steps lg-days">${log}</ol>` : ''}${note ? `<p class="tp-small lg-gap">${note}</p>` : ''}${related ? `<p class="tp-small lg-rel">${related}</p>` : ''}`);
    if (turned) boxOf.log.scrollTop = 0;
  }
  function drawRepeats() {
    const d = state?.data, host = repeatHost(), r = d?.repeat_fixes;
    viewer = T.viewerOf(state);
    repeatList = d && !view ? repeatRows(d) : [];
    const none = d && !view && !repeatList.length && (!r ? state?.offline ? '这块没存下来' : U.waitMissingHtml(state?.nextAt, '', state?.readFailed) : r.missing ? '' : `近 ${int(repeatDays(d))} 天没有反复坏的。`);
    host.hidden = !repeatList.length && !none;
    boxOf.map.hidden = boxOf.card.hidden = !repeatList.length; boxOf.empty.hidden = !none;
    if (none) put(boxOf.empty, `<div class="tp-panel__head"><h2>反复出现</h2></div><p class="tp-empty">${none}</p>`);
    boxOf.empty.id = none ? 'repeat' : ''; boxOf.map.id = none ? '' : 'repeat';
    if (!repeatList.length) return;
    // 反复出现是次数统计，是否需要本人选择要等 AI 核对原因。
    put(boxOf.h2, `反复出现 · ${int(repeatList.length)} 件<small>同一处近 ${int(repeatDays(d))} 天坏了不止一次。修好又坏、隔天又出，或两次确认恢复后又坏，仍有故障、没人接手也没定好处理办法时，先停下普通修理和例行复查。AI 先核对前后两次的原因。证据不足就等 AI 复核，${you()}不用答。原因不同就从第一轮重修，确认原因相同才发卡请${you()}选撤掉、换做法还是接受。一直失败或重复上报同一份回执不算复发。</small>`);
    host.dataset.size = repeatList.length <= 3 ? 'few' : repeatList.length <= 9 ? 'some' : '';
    // 没点过就开着坏得最多的那件；点开过的不因为名次变了换掉
    if (!low.id || !low.user && !params.get('rep') && !repeatList.some(x => x.id === low.id)) { low.id = repeatList[0].id; low.state = low.read = null; if (low.near) { pick(low.id, true, low); return; } }
    drawTiles(); drawRepeatCard(d);
  }

  // —— 快讯 ——
  function feed(d) {
    if (Array.isArray(d.feed)) return d.feed.map(r => ({ at: r.at, actor: U.fieldText(r.actor, viewer), text: U.fieldText(r.text, viewer), mark: U.itemAmountTag(r, 'text', viewer) + U.visitorLabel(r, ['$', 'text'], '这条账本快讯', viewer), href: r.href, tone: r.tone }));
    const rows = [], short = v => { const t = U.fieldText(v, viewer); return t.length > 34 ? t.slice(0, 33) + '…' : t; };
    for (const e of list(d.history)) {
      const out = outcomeOf(e);
      if (e.event === 'Add') rows.push({ at: e.at, actor: '新进', text: short(titleOf(e)), tone: 'info' });
      else if (SETTLED[out]) rows.push({ at: e.at, actor: '了结', html: `<em>${settledLabel(out)}</em> ${esc(short(titleOf(e)))}`, tone: out === 'to_owner' ? 'owner' : 'ok' });
      else if (e.event === 'Reopen') rows.push({ at: e.at, actor: '又出现', text: short(titleOf(e)), tone: 'bad' });
    }
    for (const it of owed(d)) if (it.overdue) rows.push({ actor: '该看了', html: `<em>${esc(short(titleOf(it)))}</em> · 下次看是 ${esc(when(nextOf(it)))}`, tone: 'repair' });
    return rows.filter(r => !r.at || Date.now() - stamp(r.at) < 3 * DAY).sort((a, b) => (stamp(b.at) || 9e15) - (stamp(a.at) || 9e15)).slice(0, 30);
  }

  // —— 首页卡点进来的那几件（?view=） ——
  function viewList(d) {
    const rows = list(d.items), next = d.next;
    const total = known(d.total) ? d.total : rows.length, since = d.started_at || d.new_ledger?.started_at;
    const opened = view.startsWith('opened'), label = distinguish(rows);
    // 新账起算时间不随清单刷新。跨日或断线时，标题和各行都以这份清单的截至时刻为准。
    const at = readingAt(d), historical = state?.offline || publicBackup() || U.isStale(d) || T.dayKey(at) !== T.dayKey(new Date().toISOString());
    const now = historical ? stamp(at) : Date.now();
    const date = t => esc(dayText(t));
    let heading = VIEW[view];
    if (historical && view === 'due') heading = at ? `截至 ${date(at)} 到日子的` : '到日子的';
    if (historical && view.endsWith('_7d')) {
      const period = at ? `${date(new Date(now - 6 * DAY).toISOString())} 至 ${date(at)} ` : '7 天内';
      heading = period + (opened ? '进的' : '了结的');
    }
    const empty = historical ? (at ? '这一类当时一件都没有。' : '这一类一件都没有。') : '这一类现在一件都没有。';
    const positions = view === 'open' ? rows.flatMap((it, i) => groupOf(it) === 'owed' ? [i + 1] : []) : [];
    const hint = view === 'open' && rows.length ? `${total === rows.length ? '其中' : '已列出的事项中'}欠着 ${int(positions.length)} 件${positions.length && positions.length <= 5 ? `（第 ${positions.join('、')} 件）` : ''}，放着 ${int(rows.length - positions.length)} 件`
      : view === 'due' ? '过期的排最前' : view.startsWith('closed') ? '转交只算原单了结，是否解决看接手记录' : '';
    const row = it => {
      const out = finalOf(it), done = !it.state && Boolean(settledLabel(out)), nx = nextOf(it);
      const over = !done && (it.overdue || (now != null && stamp(nx) != null && stamp(nx) <= now));
      const group = opened ? '新进' : groupOf(it) === 'owed' ? '欠着' : '放着';
      const tag = done ? `<span class="tp-tag" data-tone="${TONE[out]}">${settledLabel(out)}</span>`
        : active(it) ? '<span class="tp-tag lg-running">正在办</span>'
        : `<span class="tp-tag" data-tone="${over ? 'bad' : 'soft'}">${paused(it) ? '已暂停' : group}</span>`;
      const meta = done || opened ? (it.at ? `${opened ? '记下' : out === 'handed_off' ? '转交' : '了结'} ${esc(when(it.at))}` : '') : stamp(nx) ? `${over ? '原定' : nextLabel(it)} ${esc(when(nx))}` : '';
      const sub = [!done && (active(it) || paused(it)) && group, over && !active(it) && '已过期', it.accepted && `${esc(when(it.accepted))} 记下`, !done && checkText(it), !done && (it.wait?.text || it.wait?.kind === 'wait_claim' || it.park?.text || claimed(it)) && pendingText(it)].filter(Boolean).join(' · ');
      const hidden = viewer === 'public' && !it.href && (it.restricted || it.content_locked || U.visitorWholeHidden(it));
      const title = hidden ? U.visitorPrivateTag('仅本人可见', viewer, '事项标题') : label(it) || '仅本人可见';
      return `<li data-key="${esc(it.id)}">${tag}<span>${it.href ? link(it.href, title) : title}${hidden ? '' : titleMark(it)}${sub ? `<small class="lg-view__sub">${sub}</small>` : ''}</span><time>${meta}</time></li>`;
    };
    return `<section class="tp-panel lg-done lg-view" id="view"><div class="tp-panel__head"><h2>${heading} ${int(total)} 件${hint ? `<small>${hint}</small>` : ''}</h2>
        <span class="tp-asof">${since ? `新账从 ${esc(dayText(since))} ${esc(T.clock(since))} 起算` : U.waitCell(U.waitWord, '新账')} · ${link('/live/ledger/', '看全部账本 ›')}</span></div>
      <ul class="lg-settled">${rows.map(row).join('') || `<li class="tp-empty">${!since ? '新账算好了这里列出来。' : d.view === view ? empty : U.waitMissingHtml(state?.nextAt, '清单待补读数', state?.readFailed)}</li>`}</ul>
      <div class="lg-done__foot">${moreButton(next)}<span class="tp-small">已列出 ${int(rows.length)} 件，共 ${int(total)} 件</span></div></section>`;
  }

  let drawn = false;
  function draw() {
    const d = state?.data;
    viewer = T.viewerOf(state);
    if (!d) { T.paint(page.root, T.placeholder(state, 'AI 自动任务账本')); page.tick.set([], { off: true, state }); return; }
    if (view) {
      T.paint(page.root, publicHtml(`<div class="tp-head"><div><h1>AI 自动任务账本</h1><p>这里只列选中的一类，点一件看它的完整经过。</p></div>
        <p class="tp-head__side">${asOf(d) ? `<span>截至 ${asOf(d)}</span>` : ''}</p></div>${T.stateNote(state)}${viewList(d)}`, viewer));
      page.tick.set([], { off: state.offline, backup: publicBackup(), state });
      return;
    }
    const projectName = projectRead?.data?.id === project && T.viewerOf(projectRead) === viewer ? U.fieldText(projectRead.data.name, viewer).trim() : '';
    const projectLink = project ? link(`/live/project/?id=${encodeURIComponent(project)}`, `${esc(projectName || project)}&nbsp;›`) : '';
    T.paint(page.root, publicHtml(`<div class="tp-head"><div><h1>AI 自动任务账本</h1><p>还没了结的分为“欠着”和“放着”。下面列最近了结的和反复出现的，更早的翻页看。点一件看它的完整经过。</p></div>
        <p class="tp-head__side">${projectLink ? `<span>只看项目 ${projectLink} · ${link('/live/ledger/', '看全部 ›')}</span>` : ''}${asOf(d) ? `<span>截至 ${asOf(d)}</span>` : ''}</p></div>
      ${T.stateNote(state)}${top(d)}${kinds(d)}${track(d)}<div class="tp-grid lg-split"><div class="lg-lists">${settled(d)}</div>${detail(d)}</div>`, viewer));
    drawRepeats();
    drawn = true;
    page.tick.set(feed(d), { off: state.offline, backup: publicBackup(), state });
    if (!landed && (location.hash || asked)) landed = T.reveal(location.hash.slice(1) || (params.get('id') ? 'detail' : 'repeat'));
  }
  async function pick(id, quiet = false, slot = up) {
    const audience = T.viewerOf(state), same = slot.id === id && slot.read?.audience === audience;
    const previous = same ? slot.state : null, pending = same ? slot.read.pending : null;
    const read = slot.read = { audience, key: detailKey(state.data, id), pending };
    if (!quiet || !same) slot.startedAt = Date.now();
    slot.id = id; slot.state = { ...previous, pending: true, failed: false };
    slot.draw();
    if (!quiet) {
      params.set(slot.key, id); remember();
      const panel = document.getElementById(slot.panel), top = panel?.getBoundingClientRect().top;
      if (top >= innerHeight) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      else if (slot === low && (top > innerHeight - 320 || top < -120)) panel.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    await pending?.promise;
    if (slot.read !== read) return;
    // 上下两栏同时选中同一件时共用这一轮请求，避免强制重读互相作废。
    const other = (slot === up ? low : up).read;
    read.pending = other?.audience === audience && other.pending?.key === read.key ? other.pending
      : { key: read.key, promise: Live.get(`ledger/${encodeURIComponent(id)}`, null, undefined, true).catch(() => null) };
    const s = await read.pending.promise;
    if (slot.read !== read) return;
    read.pending = null;
    const withdrawn = s?.publicPaused || s?.meta?.publicationRevoked || [401, 403, 404, 410].includes(s?.meta?.status);
    const retrying = !withdrawn && Boolean(s?.again);
    slot.state = s?.data?.item?.id === id && T.viewerOf(s) === audience && !withdrawn
      ? { data: s.data, shownAt: s.data.at || s.shownAt || s.meta?.at, pending: retrying } : { ...(withdrawn ? null : previous), pending: retrying, failed: !retrying,
        nextAt: s?.nextAt, readFailed: s?.readFailed, denied: [401, 403].includes(s?.meta?.status), notFound: [404, 410].includes(s?.meta?.status), offlineMissing: s?.phase === 'gone' && ![400, 401, 403, 404, 410].includes(s.meta?.status) };
    slot.draw();
    if (retrying) s.again.then(() => { if (slot.read === read) pick(id, true, slot); });
  }
  function moreButton(next) {
    const busy = reading && !reading.slow;
    const label = reading?.retrying ? '这一页没读到，正在补读 · 点这里重试 ›'
      : reading?.slow ? '这一页还没读到，点这里重试 ›'
      : failed ? '这一页没读到，点这里重试 ›' : view ? '再读 50 件 ›' : '看更早的 ›';
    return next || failed ? `<button type="button" class="lg-more" ${view ? 'data-viewmore' : 'data-older'}${busy ? ' disabled' : ''}>${busy ? U.busyHtml() : label}</button>` : '';
  }

  // 共用读口会在一次超时后继续补读。保留它的成功回包，但不让重试和换批反复锁住按钮。
  let unlockTimer;
  function allowRetry(retrying = false) {
    if (!reading || reading.slow) return;
    reading.slow = true;
    reading.retrying = retrying;
    draw();
    restoreReading();
  }
  function beginReading() {
    if (!reading) unlockTimer = setTimeout(allowRetry, Math.min(Live.readWait, 15000));
    return reading = { slow: !!reading?.slow };
  }
  function endReading() {
    clearTimeout(unlockTimer);
    reading = null;
  }
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    allowRetry();
    const saved = history.state?.ledger;
    if (saved?.y != null && saved.audience === Live.navigationAudience?.()) {
      readingRow = saved.row;
      restoreY = saved.y;
      restoreReading();
    }
  });

  // 返回时前面可能多了新账，原来一页的末行会落到下一批。仅在原深度还找不到它时多接一批。
  function needsPage(d) {
    if (!d.next || !Array.isArray(d[field])) return false;
    if (d[field].length < depth) return true;
    return restoreY != null && !!readingRow?.id && d[field].length <= returnDepth &&
      !d[field].some(it => it.id === readingRow.id) && (!!view || !owed(d).some(it => it.id === readingRow.id));
  }

  function show(next) {
    const reconnected = state?.offline && !next.offline;
    state = next;
    const d = next.data;
    const stale = (slot, id) => slot.read?.audience !== T.viewerOf(next) || slot.read.key !== detailKey(d, id) || reconnected && slot.state?.failed;
    let want = d && !view && up.id;
    if (d && !view && autoPick) {
      const items = owed(d), blocks = filteredGroups(items);
      const oldest = !kind && Object.entries(blocks).flatMap(([key, rows]) => visibleGroup(rows, key))
        .find(it => it.id === d.summary?.oldest?.id);
      want = (oldest || blocks.owed[0] || blocks.parked[0])?.id;
      if (!want) up.id = up.state = up.read = null;
    }
    if (want && stale(up, want)) pick(want, true);
    else draw();
    // 最下面那张卡快滚到了才读它的经过；读过的照常跟着账本更新
    if (d && !view && low.id && low.near && stale(low, low.id)) pick(low.id, true, low);
    if (d && restoreY != null && !needsPage(d)) {
      restoreReading();
    }
  }

  const cutoff = s => s?.data?.at || s?.meta?.at;
  const withdrawn = s => s?.publicPaused || s?.data?.withdrawn || s?.meta?.withdrawn || s?.meta?.publicationRevoked || [401, 403, 410].includes(s?.meta?.status);
  const audience = s => s?.meta?.viewer?.kind || s?.viewer?.kind;
  const invalid = (s, kind) => kind === 'owner' && s?.meta?.viewer?.device === 'invalid';
  const totalKey = view ? 'total' : 'history_total';
  // 新批有收紧标记时不等续读。行会移位，按事项标识比较，不能拿原位置的另一件作准。
  function tightened(row, old) {
    if (!row || typeof row !== 'object' || row === old) return false;
    if (row.withdrawn || row.restricted && !old?.restricted || row.hidden && !old?.hidden ||
        U.visitorWholeHidden(row) && !U.visitorWholeHidden(old) ||
        Object.entries(row.visitor_labels || {}).some(([key, label]) => label && label !== old?.visitor_labels?.[key])) return true;
    if (Array.isArray(row)) {
      const prior = new Map(list(old).map(it => [it?.id, it]));
      // 尚未展开的事项原本就不在画面上，它自己的标签不能使前一页消失。
      return row.some((it, i) => it?.id == null ? tightened(it, old?.[i]) : prior.has(it.id) && tightened(it, prior.get(it.id)));
    }
    return Object.keys(row).some(key => tightened(row[key], old?.[key]));
  }
  const narrowed = s => audience(s) === 'public' && tightened(s.data, state?.data);
  function clearDetails() {
    readings.clear();
    for (const slot of [up, low]) slot.read = slot.state = null;
    // 反复出现单独挂在正文后面。撤回或换版时一并移除，重新获准后再按新读数建。
    if (!repeatBox) return;
    boxOf.cancelNear?.(); boxOf.resize.disconnect(); boxOf.enter.disconnect();
    repeatBox.replaceChildren();
    repeatBox.remove();
    repeatBox = boxOf = null;
    low.near = false;
    repeatList = []; repeatOpen = 0; planned = {};
    tiles.clear(); dots.clear(); extra.clear();
  }
  function sameBatch(base, s) {
    if (!audience(s) || audience(s) !== audience(base) || !cutoff(base) || cutoff(s) !== cutoff(base) || s.meta?.generationRetryFailed) return false;
    if (known(base.data[totalKey]) && known(s.data?.[totalKey]) && base.data[totalKey] !== s.data[totalKey]) return false;
    if (s.meta?.source === 'fallback' || base.meta?.source === 'fallback') {
      // 公开备用随包带着原请求的失败状态，按这次实际用的备用版本核对。
      return audience(s) === 'public' && s.meta?.source === base.meta?.source && s.meta.rev && s.meta.rev === base.meta.rev;
    }
    return !s.readFailed && !s.meta?.readFailed && [200, 304].includes(s.meta?.status);
  }
  // 两种清单的游标都是本批里的位置。件数不变也会换行，换批后从新首段接到原深度，再一起换上。
  async function extend(base, clicked = false, realignsLeft = clicked ? 2 : 1, prefetched = null, retrying = false) {
    let d = base.data;
    const read = beginReading();
    if (clicked) depth = Math.max(depth, d[field].length + 1);
    if (clicked || failed || state?.data?.next) draw();
    const miss = () => { endReading(); failed = true; draw(); restoreReading(); };
    while (needsPage(d)) {
      const cursor = d.next;
      let s;
      const cached = extend.inflight;
      if (prefetched && prefetched.cursor === cursor && sameBatch(base, prefetched.state)) {
        s = prefetched.state;
        prefetched = null;
      } else if (cached?.state && cached.cursor === cursor && sameBatch(base, cached.state) &&
          (cached.state.data?.view || '') === view && Array.isArray(cached.state.data?.[field]) &&
          cached.state.data.next !== cursor && !withdrawn(cached.state) && !narrowed(cached.state)) {
        s = cached.state;
        extend.inflight = null;
      } else {
        if (prefetched && !sameBatch(base, prefetched.state)) prefetched = null;
        const prior = cached && cached.cursor === cursor && cached.audience === audience(base) && !cached.done ? cached : null;
        // 手动重试的首段已回源，续页也要重取；仍在途的同批请求若先给出有效回包也复用。
        const options = { originSync: clicked && (failed || retrying), onPageRetry() {
          if (reading === read) allowRetry(true);
        } };
        const req = { cursor, audience: audience(base), state: null, done: false, promise: null };
        req.promise = Live.get('ledger', { ...query, cursor }, undefined, true, cutoff(base), options)
          .catch(() => null)
          .then(res => {
            req.done = true;
            if (res?.data && !res.readFailed && !res.meta?.readFailed && [200, 304].includes(res.meta?.status) &&
                (res.data.view || '') === view && Array.isArray(res.data?.[field]) && res.data.next !== cursor) {
              req.state = res;
            }
            return res;
          });
        extend.inflight = req;
        s = prior ? await new Promise(resolve => {
          let settled = false;
          const finish = res => { if (!settled) { settled = true; resolve(res); } };
          prior.promise.then(res => {
            if (res && sameBatch(base, res) && (res.data?.view || '') === view &&
                Array.isArray(res.data?.[field]) && res.data.next !== cursor && !withdrawn(res) && !narrowed(res)) finish(res);
          });
          req.promise.then(finish);
        }) : await req.promise;
        if (extend.inflight === req && req.done) extend.inflight = null;
      }
      if (reading !== read) return;
      if (withdrawn(s) || invalid(s, audience(base)) ||
          s?.data && audience(s) && audience(s) !== audience(base)) return onState({ ...s, data: null });
      const tighter = s?.data && narrowed(s);
      if (!sameBatch(base, s) || (s.data?.view || '') !== view ||
          !Array.isArray(s.data?.[field]) || s.data.next === cursor) {
        if (tighter) return onState({ ...s, data: null });
        const validNext = s?.data && !s.readFailed && !s.meta?.readFailed &&
          [200, 304].includes(s.meta?.status);
        const shifted = validNext && (cutoff(s) && cutoff(s) !== cutoff(base) ||
          known(base.data[totalKey]) && known(s.data[totalKey]) && base.data[totalKey] !== s.data[totalKey]);
        if (realignsLeft > 0 && (s?.meta?.generationRetryFailed || shifted)) {
          // 首段可能来自较旧的访客成品。向源站同步最新首段，由订阅接手后只在同批时复用已读续页。
          const reusable = validNext && (s.data.view || '') === view &&
            Array.isArray(s.data[field]) && s.data.next !== cursor ? { cursor, state: s } : null;
          const sync = pendingRealign = { clicked, realignsLeft: realignsLeft - 1, prefetched: reusable };
          const head = await Live.get('ledger', query, undefined, true, undefined, { originSync: true }).catch(() => null);
          if (pendingRealign === sync) pendingRealign = null;
          if (reading !== read) return;
          if (head?.data && sameBatch(base, head)) return extend(head, clicked, 0);
        }
        return miss();
      }
      d = { ...d, [field]: d[field].concat(s.data[field]), next: s.data.next };
      if (tighter) {
        clearDetails();
        show({ ...base, data: d });
      }
    }
    if (!d.next && d[totalKey] > d[field].length) return miss();
    endReading();
    failed = false;
    // 近期与更早的分界每天移动。自动补到目标时多带回的几行不累加到下次目标里。
    if (!d.next) depth = Infinity;
    else if (clicked || restoreY != null || depth > state.data[field].length) depth = d[field].length;
    remember();
    // 新行接在列表末尾。共用重绘可能跟随焦点把页底按钮拉回来，按重绘前正在看的行校正。
    const point = clicked && visibleRow(), y = window.scrollY;
    show({ ...base, data: d });
    if (clicked) alignRow(point, y);
  }

  function onState(next) {
    const denied = withdrawn(next) || invalid(next, audience(next));
    // 续段失权后，连接提示也可能再通知一次曾经的首段。须等读口确认，不能凭提示把旧内容画回来。
    if (!denied && blockedHead && cutoff(next) === blockedHead && !next.refreshParts) return;
    const reset = denied || !state?.data || audience(next) !== audience(state) ||
      next.meta?.viewer?.device !== state.meta?.viewer?.device || next.data && narrowed(next);
    // 回源重读首段也会失败。仍是同一身份且没有撤回时，不拿空回执替换整份清单。
    if (!reset && !next.data && next.meta?.source !== 'fallback' && (next.readFailed || next.meta?.readFailed)) {
      allowRetry();
      return;
    }
    if (reset || !next.data) {
      blockedHead = denied || !next.data ? cutoff(first) || blockedHead : null;
      endReading();
      first = pendingRealign = extend.inflight = null;
      depth = 0;
      failed = false;
      clearDetails();
      if (denied || state?.data) { resume = null; stopRestore(); }
      if (denied || next.readFailed || next.meta?.readFailed || next.phase === 'gone' || state?.data) initialCursor = 0;
      if (denied || !next.data) return show({ ...next, data: null });
      if (resume && resume.audience === Live.navigationAudience?.()) {
        depth = resume.depth;
        returnDepth = depth || list(next.data[field]).length;
        showAll = resume.showAll;
      } else {
        restoreY = null;
        if (initialCursor > 0) depth = Math.max(depth, initialCursor + 1);
      }
      resume = null;
      initialCursor = 0;
      show(next);
    }
    if (first && cutoff(next) === cutoff(first) && next.meta?.source === first.meta?.source &&
        (next.meta?.rev ? next.meta.rev === first.meta?.rev : next.data === first.data)) {
      // 失败或慢速重试时 state 仍是屏上整批，first 是待补首段。只在主读口真正确认后重试（含 304）。
      if ((failed || pendingRealign?.retry) && (!reading || pendingRealign?.clicked) && next.refreshParts) {
        const sync = pendingRealign; pendingRealign = null;
        return extend(next, Boolean(sync?.clicked), sync ? sync.realignsLeft : 1, sync?.prefetched, Boolean(sync?.retry));
      }
      if (!reading && !failed) show({ ...next, data: state.data });
      return;
    }
    first = next;
    const sync = pendingRealign; pendingRealign = null;
    if (needsPage(next.data)) {
      return extend(next, Boolean(sync?.clicked), sync ? sync.realignsLeft : 1, sync?.prefetched, Boolean(sync?.retry));
    }
    endReading();
    failed = false;
    if (!reset) show(next);
  }

  const page = T.boot({ resource: 'ledger', query, back: '/live/#ledger',
    ask: () => 'AI 自动任务账本里还欠着哪些事、哪件该看了、最近了结了什么？先用大白话说，别动手。',
    onState });
  U.onBeijingDayChange(() => { if (state?.data) draw(); });
  document.addEventListener('click', e => {
    if (state?.data && e.target.closest('a[href]')) remember(true, !!e.target.closest('#detail a[href]'), e.target.closest('.lg-settled > li[data-key]'));
  }, true);
  if (project && !view) Live.watch(`projects/${encodeURIComponent(project)}`, null, { phase(next) {
    if (next.data === projectRead?.data && T.viewerOf(next) === T.viewerOf(projectRead)) return;
    projectRead = next;
    if (state?.data) draw();
  } });
  page.root.addEventListener('click', e => {
    const p = e.target.closest('button[data-pick]'), f = e.target.closest('[data-filter]');
    if (p) {
      const row = p.closest('li');
      pickedRow = row && { id: p.dataset.pick, top: row.getBoundingClientRect().top };
      autoPick = false; pick(p.dataset.pick); return;
    }
    if (f) {
      filter = f.dataset.filter;
      if (filter) params.set('outcome', filter); else params.delete('outcome');
      remember();
      T.keep(page.root, `[data-filter="${filter}"]`, draw); return;
    }
    const k = e.target.closest('[data-kind]');
    if (k) {
      kind = k.dataset.kind;
      autoPick = true;
      pickedRow = null;
      params.delete('id');
      // 网址跟着改（?kind=promised|repair），刷新后还是这一种；自动任务页“AI 约好的事 N 件在等 ›”就是带 ?kind=promised 进来的
      if (kind) params.set('kind', kind); else params.delete('kind');
      remember();
      T.keep(page.root, `[data-kind="${kind}"]`, () => show(state)); return;
    }
    const more = e.target.closest('[data-more]');
    if (more) {
      const key = more.dataset.more, selector = `[data-more="${key}"]`, close = showAll[key];
      showAll[key] = !close; remember();
      if (close) U.anchorFold(more, () => show(state), () => page.root.querySelector(selector));
      else T.keep(page.root, selector, draw);
      return;
    }
    if (e.target.closest('[data-older], [data-viewmore]') && (!reading || reading.slow)) {
      if (failed || reading?.slow) {
        const wasFailed = failed;
        endReading();
        const sync = pendingRealign = { clicked: true, retry: true, realignsLeft: 1, prefetched: null };
        const read = beginReading();
        draw();
        Live.get('ledger', query, undefined, true, undefined, { originSync: true })
          .catch(() => null)
          .finally(() => {
            if (pendingRealign === sync) pendingRealign = null;
            // 首段失败时没有确认通知，必须由这次请求自己恢复重试入口。
            if (reading === read) { failed = true; endReading(); draw(); }
            else if (!wasFailed && !reading) failed = false;
          });
      } else if (state?.data?.next) extend(state, true);
    }
  });
})();
