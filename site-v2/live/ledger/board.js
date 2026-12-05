// 实况 · AI 账本：AI 答应了、还没了结的每一件（实时），下面是最近了结的和反复出现的，更早的翻页看；点一件看它的完整经过。
// 本人 11-23 01:19 LED1123、ISS1123 定：首屏近 7 天新进和了结、平均几天了结、跟得最久那件；每件写第几次看、最多 3 次、怎么算完；
// 一模一样的轮次并成一行。读 /computer-access/live/v1/ledger（?project= 只看一个项目），一件的经过读 ledger/<id>。
(() => {
  'use strict';
  const T = window.LiveTape, U = window.LiveUI, Live = window.Live, { esc } = U;
  const { list, known, int, dec, when, big, stamp, day } = T, R = window.LiveRuns;
  const readings = new Map();
  const retry = st => U.waitMissingHtml(st?.nextAt, '', st?.readFailed ?? true) + ' · 点这里重试 ›';
  function previous(key, value, at) {
    if (value == null) return readings.get(key) || [];
    if (stamp(at) != null) readings.set(key, [value, at]);
    return [value];
  }
  const readingNote = at => stamp(at) != null ? `（${esc(T.clock(at))} 的数）` : '';
  const link = (href, ...args) => T.link(R.runPage(href), ...args);
  // 截至几点：回包里这一块自己的时刻，没有就用整包读到的时刻；都没有就不写“截至”两个字（M1095：右上角只剩“截至”）
  const asOf = d => esc([d?.at, d?.as_of, state?.meta?.at].map(when).find(Boolean) || '');
  const params = new URLSearchParams(location.search), project = params.get('project');
  const SETTLED = { fixed: '修好', recovered: '已恢复', wont_fix: '定了不修', to_owner: '转给你' };
  const HISTORY_OUTCOMES = { ...SETTLED, handed_off: '交给别的线', not_worth: '不值得修' };
  const TONE = { fixed: 'ok', recovered: 'blue', wont_fix: 'soft', to_owner: 'owner', handed_off: 'handoff', not_worth: 'not-worth' };
  const EVENT = { Add: '登记', Reopen: '又出现', Review: '看了一次', attempt: '处理了一轮', Close: '了结', Claim: '接手', ReleaseClaim: '放手，等人接', Handoff: '交接', Defer: '改期', Snooze: '改期', Check: '看了一次' };
  const ROUND = { not_fixed: '这一轮没修好', not_done: '没办成', deferred: '先放一放', superseded: '并进了别的一件' };
  const DAY = 86400000;
  let state, viewer = 'public', filter = params.get('outcome') || '', kind = ['promised', 'repair'].includes(params.get('kind')) ? params.get('kind') : '', showAll = { owed: false, parked: false }, picked = params.get('id') || null, asked = picked, autoPick = !picked, pickedState = null, landed = false;
  let older = [], olderNext, olderBusy = false, pickedRead, projectRead;
  // 首页 AI 账本卡点进来的那几件：?view=open|opened|closed|due|overdue|opened_7d|closed_7d（数据约定-前端升级 §11）。读 ledger?view=…，
  // 后台返回 {view, started_at, items, total, next}，件数和卡上那个数是同一份；续页把 next 当 cursor，保留 view
  const VIEW = { open: 'AI 在跟的', opened: '新账起进的', closed: '新账起了结的', due: '今天到日子的', overdue: '过期没看的', opened_7d: '近 7 天进的', closed_7d: '近 7 天了结的' };
  const view = Object.hasOwn(VIEW, params.get('view') || '') ? params.get('view') : '';
  let viewMore = [], viewNext, viewBusy = false;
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
  const titleOf = it => it.plain_title != null && U.fieldText(it.plain_title, viewer).trim() ? it.plain_title : it.text;
  // 还欠着的只算在做、在等、暂时不修这三种（后台 summary.open 也这样算）；本人定了不修的不算欠着，放进“最近了结的”
  const owed = d => list(d.items).filter(it => it.state);
  const decided = d => list(d.items).filter(it => !it.state && it.outcome === 'wont_fix');
  const outcomeOf = row => row.resolution === 'recovered' || row.outcome === 'recovered' ? 'recovered' : row.resolution || row.outcome;
  const settledLabel = key => key === 'to_owner' ? `转给${you()}` : HISTORY_OUTCOMES[key];
  const waitText = v => { const t = U.fieldText(v, viewer).trim(); return t && !t.startsWith('等') ? `等：${F(v, '等的原因')}` : F(v, '等的原因'); };
  // check_count 是已经看过的次数；看满了 AI 停手
  const positive = n => Number.isInteger(n) && n > 0;
  const full = it => known(it.check_count) && positive(it.check_limit) && it.check_count >= it.check_limit;
  const maxChecks = it => positive(it.check_limit) ? `最多 ${int(it.check_limit)} 次` : '';
  const checkText = it => !known(it.check_count) ? '' : full(it) ? `<b class="lg-over">${int(it.check_limit)} 次看满了，AI 停手</b>`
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
    const [oldest, oldestAt] = previous('oldest', s.oldest || (s.open === 0 ? false : null), d.at || state?.shownAt);
    const dots = oldest && known(oldest.check_count) && known(oldest.check_limit)
      ? `<span class="lg-dots">${Array.from({ length: oldest.check_limit }, (_, i) => `<i${i < oldest.check_count ? ' class="is-on"' : ''}></i>`).join('')}</span>看过 ${int(oldest.check_count)} 次 · 最多 ${int(oldest.check_limit)} 次` : '';
    return `<div class="tp-grid lg-top">
      <section class="tp-panel lg-cell"><h2>AI 手上</h2><p class="tp-big lg-hand">${big(open, 'open')}<small>件</small></p><p class="tp-small">${known(s.oldest_days) ? `最早一件记下 ${int(s.oldest_days)} 天了` : ''}</p></section>
      <section class="tp-panel lg-cell lg-stat-chart"><h2>近 7 天 · <span class="live-unit">新进 ${known(s.opened_7d ?? s.new7) ? int(s.opened_7d ?? s.new7) : gap()}</span> · <span class="live-unit">了结 ${known(s.closed_7d) ? int(s.closed_7d) : gap()}</span></h2>${pair}
        <p class="tp-legend"><span><i class="tp-swatch" style="background:#7a63e8"></i>新进</span><span><i class="tp-swatch" style="background:#00a650"></i>了结</span>${covFrom ? `<span>了结从 ${esc(when(covFrom))} 起才有记录，进出先不比</span>` : known(s.opened_7d) && known(s.closed_7d) ? `<span>${s.opened_7d > s.closed_7d ? '进的比出的多，在堆' : '出的不比进的少'}</span>` : ''}</p></section>
      <section class="tp-panel lg-cell lg-stat-chart"><h2>平均多久了结</h2><p class="tp-big lg-average">${known(avg) ? `${big(avg * unit.per, 'avg', unit.per === 1440 ? 'int' : 'dec')}<small>${unit.name}</small>` : s.closed_7d === 0 ? '近 7 天没有了结的事' : gap()}</p>
        ${trend.filter(x => known(x.days)).length > 1 ? T.line({ series: [{ color: '#00a650', values: trend.map(x => known(x.days) ? x.days * unit.per : null) }], labels: trend.map(x => day(x.date + 'T12:00:00+08:00')), width: 300, height: 110, max: T.niceMax(Math.max(...trend.map(x => (x.days || 0) * unit.per), 1)), fmt: v => dec(v), draw: !drawn }) + `<p class="tp-small">每天往前 7 天的平均，单位${unit.name}；没有了结的日子空着。</p>` : '<p class="tp-small">只算近 7 天了结的，从 AI 接手算到了结。</p>'}</section>
      <section class="tp-panel lg-cell lg-oldest"><h2>跟得最久</h2>${oldest ? `<p class="lg-oldest__t">${link(oldest.href, F(titleOf(items.find(it => it.id === oldest.id) || oldest), '事项标题'))}</p>
        <p class="tp-big">${big(oldest.days ?? oldest.age_days, 'oldest')}<small>天</small></p><p class="tp-small lg-oldest__n">${dots}${readingNote(oldestAt)}</p>` : `<p class="tp-empty">${s.oldest_text != null && U.fieldText(s.oldest_text, viewer).trim() && !(open > 0) ? F(s.oldest_text, '跟得最久') : s.open === 0 ? '没有未了结的事' : gap()}</p>`}</section></div>`;
  }
  function pairBars(days) {
    const max = T.niceMax(Math.max(1, ...days.flatMap(x => [x.opened || 0, x.closed || 0])));
    const W = 330, H = 140, pad = { l: 22, r: 4, t: 16, b: 22 }, w = W - pad.l - pad.r, h = H - pad.t - pad.b, n = days.length, bw = Math.min(14, w / n / 2.6);
    let out = [0, 1].map(f => `<line class="tp-gridline" x1="${pad.l}" x2="${pad.l + w}" y1="${pad.t + h - f * h}" y2="${pad.t + h - f * h}"/><text x="${pad.l - 5}" y="${pad.t + h - f * h + 4}" text-anchor="end">${int(max * f)}</text>`).join('');
    days.forEach((x, i) => {
      const cx = pad.l + (i + .5) * w / n;
      [[x.opened, '#7a63e8', -1], [x.closed, '#00a650', 1]].forEach(([v, c, side]) => {
        const bh = (v || 0) / max * h, bx = cx + (side < 0 ? -bw - 1 : 1);
        out += `<rect class="tp-grow" style="animation-delay:${i * 50}ms" x="${bx}" y="${pad.t + h - bh}" width="${bw}" height="${bh}" fill="${c}" rx="1.5"/>`;
        if (known(v)) out += `<text class="tp-val" x="${bx + bw / 2}" y="${pad.t + h - bh - 3}" text-anchor="middle">${int(v)}</text>`;
      });
      out += `<text x="${cx}" y="${H - 5}" text-anchor="middle">${esc(i === n - 1 ? '今天' : day(x.date + 'T12:00:00+08:00'))}</text>`;
    });
    return `<svg class="tp-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="近 7 天每天新进和了结">${out}</svg>`;
  }

  // —— 筛选按钮：全部｜约好再查的｜修理暂缓的。点了下面“欠着”“放着”两块只列这一种，只在页面里筛、不调后台；网址 ?kind=promised|repair 进来先选好 ——
  // 自动修理记下、暂时放着的是“修理暂缓的”，其余是 AI 答应了再查的（和自动任务页“AI 约好的事 N 件在等”同一种分法）
  const KINDS = [['', '全部'], ['promised', '约好再查的'], ['repair', '修理暂缓的']];
  const kindOf = it => [it.registered_by, it.registered_by_text].some(v => U.fieldText(v ?? '', viewer).trim() === '自动修理') ? 'repair' : 'promised';
  function kinds(d) {
    const all = owed(d), n = k => k ? all.filter(it => kindOf(it) === k).length : all.length;
    return `<nav class="lg-kinds" id="kinds" aria-label="只看一种">${KINDS.map(([k, label]) =>
      `<button type="button" class="lg-kind" data-kind="${k}" aria-pressed="${kind === k}">${label} <b>${int(n(k))}</b></button>`).join('')}</nav>`;
  }

  // —— 还欠着的每一件：时间轨道。分“欠着”（在修的、到点还没了结的）和“放着”（等约好的时间或条件的、暂时不修的），按后台给的 group 分 ——
  function nextOf(it) { return it.next_at || it.wait?.at || null; }
  const groupOf = it => it.group === 'owed' || it.group === 'parked' ? it.group : it.running || it.state === 'working' || it.overdue ? 'owed' : 'parked';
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
    const tag = mark === 'hidden' ? U.visitorHiddenTag('记下这件事的那场对话', '', viewer).replace(/data-trust-explanation="[^"]*"/, `data-trust-explanation="${esc(RECORDER_HIDDEN)}"`)
      .replace('title="访客看不到 ·', 'title="对话访客看不到 ·').replace('<span class="live-mark__label">访客看不到</span>', '<span class="live-mark__label">对话访客看不到</span>')
      : U.visitorLabel({ visitor_labels: it.registered_by_visitor_labels }, 'conversation', '记下这件事的那场对话', viewer);
    if (T.path(it.registered_by_href)) return link(it.registered_by_href, `${label} ›`) + tag;
    const why = U.fieldText(it.registered_by_unavailable_reason ?? '', viewer).trim();
    return (why ? `<span title="${esc(why)}">${label}</span>` : label) + tag;
  }
  // 第二行：谁记的 · 为什么放着／在等什么（后台原句）· 下次几点看（到点没看的写后台那句“约好几点再看，到点还没了结”）· 第几次、最多几次
  function itemMeta(it, group, now) {
    const nx = stamp(nextOf(it)), over = it.overdue || (nx && nx < now), limit = int(it.check_limit);
    const nth = known(it.check_count) ? `第 ${int(it.check_count + 1)} 次，${maxChecks(it)}` : '';
    const late = group === 'owed' && it.overdue && it.fixer?.text, wait = it.wait?.text || it.when;
    const why = group === 'parked' && it.park?.text ? `为什么放着：${F(it.park.text, '为什么放着')}${vtag(it.park, 'text', '为什么放着这句')}`
      : wait ? waitText(wait) + (it.wait?.text ? vtag(it.wait, 'text', '在等什么这句') : '') : group === 'owed' && !late && it.fixer?.text ? F(it.fixer.text, '在等什么') + vtag(it.fixer, 'text', '在等什么这句') : '';
    const time = full(it) ? `<b class="lg-over">${limit} 次看满了，AI 停手</b>` : late ? F(it.fixer.text, '到点还没了结')
      : nx ? (over ? `<b class="lg-over">该看了</b> 原定 ${esc(when(nextOf(it)))}` : `下次 ${esc(when(nextOf(it)))} 看`) : '';
    const count = full(it) ? '' : nx || late ? nth : known(it.check_count) ? `看过 ${int(it.check_count)} 次，${maxChecks(it)}` : '';
    // 这一行放不下时只在“ · ”处折，段内不拆（“最多 3 次”“下次 12:35 看”“12-02 10:00”整段走）：谁记的、几点看、第几次这几段短的不断行，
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
  function track(d) {
    const limit = key => previous(key, positive(d.policy?.[key]) ? d.policy[key] : null, d.at || state?.shownAt);
    const [repairLimit, repairAt] = limit('repair_limit'), [checkLimit, checkAt] = limit('check_limit');
    const all = owed(d), shown = kind ? all.filter(it => kindOf(it) === kind) : all;
    const sort = rows => rows.sort((a, b) => Number(Boolean(b.overdue)) - Number(Boolean(a.overdue)) || (stamp(nextOf(a)) ?? 9e15) - (stamp(nextOf(b)) ?? 9e15));
    const blocks = { owed: sort(shown.filter(it => groupOf(it) === 'owed')), parked: sort(shown.filter(it => groupOf(it) === 'parked')) };
    const now = Date.now(), today = Math.floor((now + 8 * 3600000) / DAY) * DAY - 8 * 3600000;
    const first = Math.min(...all.map(it => stamp(it.accepted)).filter(Boolean), today - 7 * DAY);
    const from = Math.max(first - DAY, today - 21 * DAY), to = today + 5 * DAY;
    const span = to - from, x = t => Math.max(0, Math.min(100, (t - from) / span * 100));
    const ticks = []; for (let t = from + DAY - (from + 8 * 3600000) % DAY; t <= to; t += DAY) ticks.push(t);
    const step = Math.ceil(ticks.length / 14);
    const axis = `<div class="lg-axis">${ticks.map((t, i) => i % step ? '' : `<span style="left:${x(t)}%">${esc(day(new Date(t).toISOString()))}</span>`).join('')}</div>`;
    const laneW = page?.root?.querySelector('.lg-lane')?.clientWidth || 640;
    const row = (it, group) => {
      const acc = stamp(it.accepted), nx = stamp(nextOf(it)), over = it.overdue || (nx && nx < now);
      const checks = list(it.checks).filter(c => stamp(c.at));
      const pts = spread([acc && { k: 'start', x: x(acc) }, ...checks.map(c => ({ k: 'check', x: x(stamp(c.at)), c })), nx && !full(it) && { k: 'next', x: x(nx) }].filter(Boolean), laneW);
      const px = k => pts.find(p => p.k === k)?.x;
      const running = it.running?.href;
      const tag = running ? link(it.running.href, '正在办 ›', 'tp-tag lg-running') : it.state === 'working' ? '<span class="tp-tag lg-running">正在办</span>' : it.state === 'deferred' ? '<span class="tp-tag" data-tone="soft">暂时不修</span>'
        : it.outcome === 'not_fixed' ? '<span class="tp-tag" data-tone="bad">没修好</span>' : it.outcome === 'wont_fix' ? `<span class="tp-tag" data-tone="soft">${you()}定了不修</span>` : '';
      const bar = acc ? `<i class="lg-bar" style="left:${px('start')}%;width:${Math.max(.6, x(now) - px('start'))}%"></i><i class="lg-start${acc < from ? ' is-cut' : ''}" style="left:${px('start')}%"></i>` : '';
      const dots = pts.filter(p => p.k === 'check').map(({ x: l, c }) => `<i class="lg-check" style="left:${l}%" title="${esc(when(c.at))} 看过${c.text ? '：' + esc(U.fieldText(c.text, viewer)) : ''}"></i>`).join('');
      const next = nx && !full(it) ? `${nx > now ? `<i class="lg-link" style="left:${x(now)}%;width:${Math.max(0, px('next') - x(now))}%"></i>` : ''}<i class="lg-next${over ? ' is-over' : ''}${nx > to ? ' is-far' : ''}" style="left:${px('next')}%" title="下次看 ${esc(when(nextOf(it)))}"></i>${nx > to ? `<span class="lg-farlabel">${esc(day(nextOf(it)))} ›</span>` : ''}` : '';
      return `<li class="lg-item${picked === it.id ? ' is-picked' : ''}" data-pick="${esc(it.id)}"><div class="lg-item__text"><button type="button" class="lg-title" data-pick="${esc(it.id)}">${F(titleOf(it), '事项标题')}</button>${vtag(it, ['$', 'title', 'plain_title'], '这件事的说法')}${tag}<p>${itemMeta(it, group, now)}</p></div>
        <div class="lg-lane">${bar}${dots}${next}</div></li>`;
    };
    const legend = '<p class="tp-legend lg-key"><span><i class="lg-key__bar"></i>记下到现在</span><span><i class="lg-key__check"></i>看过</span><span><i class="lg-key__next"></i>下次看</span><span><i class="lg-key__over"></i>到了日子还没看</span></p>';
    const keyIn = blocks.parked.length ? 'parked' : 'owed';
    const board = (group, empty) => {
      const items = blocks[group], fold = U.shouldFold(items.length - 10), shown = showAll[group] || !fold ? items : items.slice(0, 10);
      const more = fold ? `<button type="button" class="lg-more" data-more="${group}" aria-expanded="${showAll[group]}"><span class="tp-chev">${showAll[group] ? '收起' : `再看 ${items.length - 10} 件`}</span></button>` : '';
      return items.length ? `<div class="lg-board"><div class="lg-head"><span></span>${axis}</div><div class="lg-tracks"><ul class="lg-list">${shown.map(it => row(it, group)).join('')}</ul><div class="lg-now" style="--x:${x(now)}" data-from="${from}" data-span="${span}"><span>现在</span></div></div></div>${more}${keyIn === group ? legend : ''}`
        : `<p class="tp-empty">${kind ? `“${KINDS.find(([k]) => k === kind)[1]}”里` : 'AI 手上'}${empty}</p>`;
    };
    return `<section class="tp-panel lg-owed" id="owed"><div class="tp-panel__head"><h2>欠着 · AI 在修和到点没了结的 ${int(blocks.owed.length)} 件${U.isStale(d) || U.offline() ? '' : '<span class="lg-live">实时</span>'}<small>按下次看的日子排，到点还没看的在最前${known(d.summary?.open) && d.summary.open !== all.length ? `；后台合计 ${int(d.summary.open)} 件，这里读到 ${int(all.length)} 件` : ''}${decided(d).length ? `；${you()}定了不修的 ${int(decided(d).length)} 件不算欠着，在下面“定了不修”里` : ''}</small></h2>${asOf(d) ? `<span class="tp-asof">截至 ${asOf(d)}</span>` : ''}</div>
      ${board('owed', '没有在修的事。')}</section>
      <section class="tp-panel lg-owed" id="parked"><div class="tp-panel__head"><h2>放着 · ${int(blocks.parked.length)} 件<small>先不动手的，每件写清为什么放着、等什么；${positive(repairLimit) ? `自动修理同一件修 ${int(repairLimit)} 轮还没好，也先放到这里${readingNote(repairAt)}；` : ''}到那天还没了结就挪进欠着。${positive(checkLimit) ? `看满 ${int(checkLimit)} 次就了结${readingNote(checkAt)}。` : ''}</small></h2></div>
      ${board('parked', '没有放着的事。')}</section>`;
  }
  // “现在”竖线跟着时间往右走
  setInterval(() => {
    for (const line of document.querySelectorAll('.lg-now')) line.style.setProperty('--x', Math.min(100, (Date.now() - Number(line.dataset.from)) / Number(line.dataset.span) * 100));
  }, 30000);

  // —— 最近了结的 ——
  function settledRows(d) {
    const open = new Set(owed(d).map(it => it.issue || it.id)), seen = new Set(), rows = [];
    const kept = decided(d).map(it => ({ ...it, at: it.at || it.outcome_at || it.accepted }));
    for (const row of [...list(d.history), ...older, ...kept]) {
      const key = row.issue || row.id, out = outcomeOf(row);
      if (!HISTORY_OUTCOMES[out] || open.has(key) || seen.has(key)) continue;
      seen.add(key); rows.push({ ...row, settled: out });
    }
    return rows.sort((a, b) => (stamp(b.at) || 0) - (stamp(a.at) || 0));
  }
  // 标题一样、结果一样的几件并成一行；交接目标、不修理由各自展示。
  function groupRows(rows) {
    const groups = [], byKey = new Map();
    for (const r of rows) {
      const t = titleOf(r), key = typeof t === 'string' && !['handed_off', 'not_worth'].includes(r.settled) ? `${r.settled}|${t.trim()}` : null;
      const g = key && byKey.get(key);
      if (g) g.rows.push(r); else { const n = { rows: [r] }; groups.push(n); if (key) byKey.set(key, n); }
    }
    return groups;
  }
  // 一件只剩摘要、没有逐轮经过时，写一句为什么
  function gapText() {
    const got = pickedState?.data;
    if (got === undefined) return U.waitLine();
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
  function settled(d) {
    const rows = settledRows(d), shown = rows.filter(r => !filter || r.settled === filter);
    const fixed7 = d.counts?.outcomes7?.fixed, why7 = basis(d.outcomes7_basis ?? d.counts?.outcomes7_basis);
    const counts = Object.fromEntries(Object.keys(HISTORY_OUTCOMES).map(k => [k, rows.filter(r => r.settled === k).length]));
    const next = older.length ? olderNext : d.next;
    return `<section class="tp-panel lg-done" id="history"><div class="tp-panel__head"><h2>最近了结的</h2></div>
      <div class="tp-seg" role="group" aria-label="按结果看" aria-describedby="lg-settled-basis"><button type="button" data-filter="" aria-pressed="${!filter}">全部 ${int(rows.length)}</button>${Object.keys(HISTORY_OUTCOMES).map(k =>
        `<button type="button" data-filter="${k}" aria-pressed="${filter === k}">${settledLabel(k)} ${int(counts[k])}</button>`).join('')}</div>
      <p class="tp-small lg-basis" id="lg-settled-basis">按每件最后的结局算，一件只算一次。</p>
      ${why7 && known(fixed7) ? `<p class="tp-small lg-basis">近 7 天修好 ${int(fixed7)} 次：${why7}</p>` : ''}
      <ul class="lg-settled">${groupRows(shown).map(({ rows: [r, ...rest] }) => `<li class="${[r, ...rest].some(x => x.id === picked) ? 'is-picked' : ''}"><span class="tp-tag" data-tone="${TONE[r.settled]}">${settledLabel(r.settled)}</span>
        <span><button type="button" class="lg-title" data-pick="${esc(r.id)}">${F(titleOf(r), '事项标题')}</button>${vtag(r, ['$', 'title', 'plain_title'], '这件事的说法')}${rest.length ? `<span class="lg-x">同样的 ${int(rest.length + 1)} 件</span>` : ''}${settledNote(r)}</span>${r.settled === 'to_owner' && r.owner_href ? link(r.owner_href, `已放进等${you()}的事 ›`) : ''}<time>${esc(rest.length ? span(rest.at(-1).at, r.at) : when(r.at))}</time></li>`).join('')
        || `<li class="tp-empty">${filter ? '已读到的记录里没有这一类。' : '已读到的记录里还没有了结的。'}</li>`}</ul>
      <div class="lg-done__foot">${next ? `<button type="button" class="lg-more" data-older${olderBusy ? ' disabled' : ''}>${olderBusy ? U.busyHtml() : '看更早的 ›'}</button>` : ''}<span class="tp-small">已读到 ${int(rows.length)} 件${next ? '，还有更早的' : ''}</span></div></section>`;
  }

  // —— 点开一件 ——
  function merge(events) {
    const groups = [];
    for (const e of events) {
      const text = U.fieldText(e.reason || e.outcome_text || e.repair_summary || '', viewer).trim();
      const key = `${e.event || ''}|${e.outcome || ''}|${text}`, last = groups.at(-1);
      if (last && last.key === key) { last.rows.push(e); continue; }
      groups.push({ key, text, rows: [e] });
    }
    return groups;
  }
  function summaryItem(d, id) {
    const repeat = list(d.repeat_fixes?.items).map(r => ({ ...r, repeat: true }));
    return [...owed(d), ...settledRows(d), ...list(d.items), ...repeat].find(r => r.id === id)
      || (!id ? owed(d).find(r => r.id === d.summary?.oldest?.id) || owed(d)[0] : null);
  }
  function detailKey(d, id) {
    const it = summaryItem(d, id);
    return [id, it?.changed, it?.last_at, it?.at, it?.check_count, it?.state, it?.outcome, it?.next_at, it?.running?.href].join('|');
  }
  function detail(d) {
    const summary = summaryItem(d, picked), fresh = pickedState?.data?.item;
    const it = { ...summary, ...fresh };
    const offlineGap = pickedState?.offlineMissing && (viewer === 'owner' ? '离线时没存这件的详情' : '');
    const endNote = pickedState?.denied ? U.fieldHtml({ visibility: 'owner' }, { name: '这件事的详情', kind: 'public' })
      : pickedState?.notFound ? '这件不在账上了，可能已经并进别的一件。' : '';
    if (!it.id) return `<section class="tp-panel lg-detail" id="detail"><div class="tp-panel__head"><h2>点开一件</h2></div><p class="tp-empty">${!picked ? '点左边或上面任一件，这里看它的经过。'
      : endNote || (pickedState?.pending ? U.waitLine(pickedState?.readFailed ? U.againWord : U.waitWord, '', pickedState.nextAt)
      : pickedState?.offlineMissing ? offlineGap : `<button type="button" class="lg-more" data-pick="${esc(picked)}">${retry(pickedState)}</button>`)}</p></section>`;
    const events = list(pickedState?.data?.history).length ? list(pickedState.data.history) : list(d.history).filter(r => (r.issue || r.id) === (it.issue || it.id));
    const sorted = [...events].sort((a, b) => (stamp(a.at) || 0) - (stamp(b.at) || 0));
    const groups = merge(sorted);
    const progress = it.progress_summary || it.outcome_text;
    const sentence = value => U.fieldText(value, viewer).trim().replace(/[。！？.!?]+$/u, '');
    const repeatedProgress = progress && groups.some(group => sentence(group.text) === sentence(progress));
    const lines = groups.map(g => {
      const a = g.rows[0], z = g.rows.at(-1), n = g.rows.length, out = outcomeOf(a);
      const round = ROUND[out] ? out : a.to, label = SETTLED[out] ? settledLabel(out) : ROUND[round] || EVENT[a.event] || '记了一笔';
      const failed = !SETTLED[out] && (round === 'not_fixed' || round === 'not_done');
      const gaps = g.rows.slice(1).map((r, i) => stamp(r.at) - stamp(g.rows[i].at));
      const even = n > 2 && gaps.every(x => Math.abs(x - gaps[0]) < 60000) ? gaps[0] : null;
      const every = even ? (even % 3600000 === 0 ? (even === 3600000 ? '每小时' : `每 ${even / 3600000} 小时`) : `每 ${Math.round(even / 60000)} 分钟`) : '';
      const head = esc(n > 1 ? span(a.at, z.at) : when(a.at));
      const body = n > 1 ? `${every ? every + '一次，' : ''}${a.event === 'attempt' && !SETTLED[out] && !ROUND[out] ? `处理了 ${n} 轮` : `${label}，共 ${n} 次`}${g.text ? `，都是：${esc(g.text)}` : ''}` : `${label}${g.text ? `：${esc(g.text)}` : ''}`;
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
      return `<li${failed ? ' data-tone="bad"' : ''}><b>${head}</b>${body}${go}</li>`;
    }).join('');
    const next = nextOf(it), oldAt = when(pickedState?.shownAt);
    const note = endNote || (oldAt && (pickedState?.pending || pickedState?.failed) ? readingNote(pickedState.shownAt)
      : pickedState?.pending ? U.waitLine(pickedState?.readFailed ? U.againWord : U.waitWord, '', pickedState.nextAt) : pickedState?.offlineMissing ? offlineGap : pickedState?.failed
        ? `<button type="button" class="lg-more" data-pick="${esc(picked)}">${retry(pickedState)}</button>` : lines ? '' : gapText());
    const related = [it.task_name && `自动任务「${F(it.task_name)}」`, it.conversation_title && `对话「${F(it.conversation_title)}」`, it.project_name && `项目「${F(it.project_name)}」`].filter(Boolean).join(' · ');
    const chips = [it.state === 'working' && '正在办', it.repeat && (known(it.broken_30d) ? `近 ${int(repeatDays(d))} 天坏了 ${int(it.broken_30d)} 次` : it.reopen_count > 0 && `又出现过 ${int(it.reopen_count)} 次`), known(it.check_count) && `看过 ${int(it.check_count)} 次`, !it.settled && known(it.check_count) && maxChecks(it), it.done_when && `算完：${F(it.done_when, '怎么算完')}`].filter(Boolean);
    return `<section class="tp-panel lg-detail" id="detail"><div class="tp-panel__head"><h2>点开一件</h2>${link('/live/issue/?id=' + encodeURIComponent(it.id), '完整经过 ›')}</div>
      <p class="lg-detail__t">${F(titleOf(it), '事项标题')}${vtag(it, ['$', 'title', 'plain_title'], '这件事的说法')}</p><p class="lg-chips">${chips.map(c => `<span class="tp-pill">${c}</span>`).join('')}</p>
      ${progress && !repeatedProgress ? `<p class="tp-small">${F(progress, '进展')}</p>` : ''}
      <ol class="lg-steps">${lines || (it.accepted || it.first_at ? `<li><b>${esc(when(it.accepted || it.first_at))}</b>${it.repeat ? '第一次出现' : 'AI 接手'}</li>${it.repeat && it.last_at ? `<li><b>${esc(when(it.last_at))}</b>最近一次又出现</li>` : ''}` : '')}${!lines && it.settled ? `<li><b>${it.at && stamp(it.at) !== stamp(it.accepted) ? esc(when(it.at)) : '哪天定的没记下'}</b>${settledLabel(it.settled)}</li>` : ''}${it.settled ? '' : full(it) ? `<li class="is-next"><b>现在</b>${int(it.check_limit)} 次看满了，AI 停手${it.when ? `，${waitText(it.when)}` : ''}</li>`
        : next ? `<li class="is-next"><b>${esc(when(next))}</b>下次看${known(it.check_count) ? `，第 ${int(it.check_count + 1)} 次` : ''}</li>` : ''}</ol>
      ${note ? `<p class="tp-small lg-gap">${note}</p>` : ''}${related ? `<p class="tp-small lg-rel">${related}</p>` : ''}</section>`;
  }

  // 老读口的 broken_30d 本来就是近 30 天；停手规则只展示读到的现行值。
  const repeatDays = d => positive(d.policy?.repeat_window_days) ? d.policy.repeat_window_days : 30;
  // 每件写“近 30 天坏了几次”（后台 broken_30d，点是 broken_at 每次坏的时刻），本人 11-24 选的规矩按坏了几次数；
  // 以前写的是“又发生几次”（reopen_count，修好后又重开的次数，大半是 0，满屏红字“又发生 0 次”）。后台没给坏了几次的旧包照旧写重开几次。
  function repeats(d) {
    const r = d.repeat_fixes || {}, now = Date.now(), days = repeatDays(d), from = now - days * DAY;
    // 反复坏不再按次数转本人（后台 14:00 起改了，跟本人 11-22 定的“转本人只限花钱、登录、拍板这类”一致）
    const rule = `反复坏也照常交 AI 修，修的时候查为什么修不住；要${you()}定、亲手做或补只有${you()}知道的，才转给${you()}`;
    const broke = it => Number.isInteger(it.broken_30d) && it.broken_30d > 0 ? it.broken_30d : null;
    const reopened = it => Number.isInteger(it.reopen_count) && it.reopen_count > 0 ? it.reopen_count : null;
    // 后台给了“近 30 天坏了几次”就只列坏了 2 次以上的（或已转给本人的）；没给这个数的（比如约好再查的那几件只记了重开）不算坏，不进这一块
    const counted = list(r.items).some(it => Number.isInteger(it.broken_30d));
    const rows = list(r.items).filter(it => it.handed_to_owner || (counted ? (broke(it) ?? 0) >= 2 : reopened(it) != null))
      .sort((a, b) => (broke(b) ?? -1) - (broke(a) ?? -1) || (stamp(b.last_at) || 0) - (stamp(a.last_at) || 0));
    if (!rows.length) return '';
    const said = it => broke(it) != null ? `近 ${int(days)} 天坏了 ${int(broke(it))} 次` : reopened(it) != null ? `修好后又出现 ${int(reopened(it))} 次` : '';
    const ticks = [...new Set(Array.from({ length: 7 }, (_, i) => Math.round(i * days / 6)))];
    let dotted = 0;   // 图上实际画了几个时点，脚注照这个说
    return `<section class="tp-panel lg-repeat" id="repeat"><div class="tp-panel__head"><h2>反复出现<small>同一个东西近 ${int(days)} 天坏了不止一次的；${esc(rule)}</small></h2></div>
      <ul class="lg-replist">${rows.map(it => {
        const at = list(it.broken_at).length ? list(it.broken_at) : list(it.reopen_at).length ? list(it.reopen_at) : [it.first_at, it.last_at];
        const times = at.map(stamp).filter(t => t && t >= from && t <= now);
        dotted += times.length;
        // 从现在往回每 24 小时一格，同一格里的点合在格子正中。
        const slots = new Map();
        for (const t of times) { const k = Math.min(days - 1, Math.floor((now - t) / DAY)); slots.set(k, [...(slots.get(k) || []), t]); }
        const dots = [...slots].map(([k, ts]) => `<i style="left:${100 - (k + .5) / days * 100}%"${ts.length > 1 ? ' data-n' : ''} title="${ts.map(t => esc(when(new Date(t).toISOString()))).join('、')} 坏了${ts.length > 1 ? ` ${ts.length} 次` : '一次'}">${ts.length > 1 ? ts.length : ''}</i>`).join('');
        const handed = it.handed_to_owner ? ` ${it.owner_href ? link(it.owner_href, `已转给${you()} ›`) : `已转给${you()}`}` : '';
        return `<li${picked === it.id ? ' class="is-picked"' : ''}><button type="button" class="lg-title" data-pick="${esc(it.id)}">${F(titleOf(it), '反复出现的问题')}</button><span class="lg-rep__n">${said(it)}${handed}</span>
          <div class="lg-rep__axis">${ticks.map(n => `<span style="left:${n / days * 100}%"${n === 0 ? ' data-edge="start"' : n === days ? ' data-edge="end"' : ''}>${esc(day(new Date(from + n * DAY).toISOString()))}</span>`).join('')}${dots}</div></li>`;
      }).join('')}</ul>${rows.some(it => list(it.broken_at).length || list(it.reopen_at).length) ? '' : `<p class="tp-small">${dotted ? '每次坏的日子还没采上，图上只画第一次和最近一次。' : `每次坏的日子还没采上；第一次和最近一次也不在这 ${int(days)} 天里，所以图上没有点。`}</p>`}</section>`;
  }

  // —— 快讯 ——
  function feed(d) {
    if (Array.isArray(d.feed)) return d.feed.map(r => ({ at: r.at, actor: U.fieldText(r.actor, viewer), text: U.fieldText(r.text, viewer), href: r.href, tone: r.tone }));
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
    const rows = [...list(d.items), ...viewMore], next = viewMore.length ? viewNext : d.next;
    const total = known(d.total) ? d.total : rows.length, since = d.started_at || d.new_ledger?.started_at;
    const row = it => {
      const out = outcomeOf(it), done = Boolean(SETTLED[out]), nx = nextOf(it);
      const over = !done && (it.overdue || (stamp(nx) && stamp(nx) < Date.now()));
      const tag = done ? `<span class="tp-tag" data-tone="${TONE[out]}">${settledLabel(out)}</span>` : over ? '<span class="tp-tag" data-tone="bad">过期</span>'
        : it.state === 'working' ? '<span class="tp-tag lg-running">正在办</span>' : '<span class="tp-tag" data-tone="soft">在跟</span>';
      const meta = done ? (it.at ? `了结 ${esc(when(it.at))}` : '') : nx && !full(it) ? `${over ? '原定' : '下次看'} ${esc(when(nx))}` : full(it) ? '看满了' : '';
      const sub = [it.accepted && `${esc(when(it.accepted))} 记下`, !done && checkText(it)].filter(Boolean).join(' · ');
      return `<li>${tag}<span>${link(it.href || (it.id ? `/live/issue/?id=${encodeURIComponent(it.id)}` : ''), F(titleOf(it), '事项标题'))}${vtag(it, ['$', 'title', 'plain_title'], '这件事的说法')}${sub ? `<small class="lg-view__sub">${sub}</small>` : ''}</span><time>${meta}</time></li>`;
    };
    return `<section class="tp-panel lg-done lg-view" id="view"><div class="tp-panel__head"><h2>${VIEW[view]} ${int(total)} 件${view === 'due' ? '<small>过期的排最前</small>' : ''}</h2>
        <span class="tp-asof">${since ? `新账从 ${esc(day(since))} ${esc(T.clock(since))} 起算` : U.waitCell(U.waitWord, '新账')} · ${link('/live/ledger/', '看全部账本 ›')}</span></div>
      <ul class="lg-settled">${rows.map(row).join('') || `<li class="tp-empty">${!since ? '新账算好了这里列出来。' : d.view === view ? '这一类现在一件都没有。' : U.waitMissingHtml(state?.nextAt, '清单待补读数', state?.readFailed)}</li>`}</ul>
      <div class="lg-done__foot">${next ? `<button type="button" class="lg-more" data-viewmore${viewBusy ? ' disabled' : ''}>${viewBusy ? U.busyHtml() : '再读 50 件 ›'}</button>` : ''}<span class="tp-small">已列出 ${int(rows.length)} 件，共 ${int(total)} 件</span></div></section>`;
  }
  async function readViewMore() {
    const d = state?.data, cursor = viewMore.length ? viewNext : d?.next;
    if (!cursor || viewBusy) return;
    viewBusy = true; draw();
    const s = await Live.get('ledger', { ...(project ? { project } : {}), view, cursor }).catch(() => null);
    viewBusy = false;
    if (Array.isArray(s?.data?.items)) { viewMore = viewMore.concat(s.data.items); viewNext = s.data.next; }
    T.keep(page.root, '[data-viewmore], .lg-view .lg-done__foot', draw);
  }

  let drawn = false;
  function draw() {
    const d = state?.data;
    viewer = T.viewerOf(state);
    if (!d) { T.paint(page.root, T.placeholder(state, 'AI 自动任务账本')); page.tick.set([], { off: true, state }); return; }
    if (view) {
      T.paint(page.root, publicHtml(`<div class="tp-head"><div><h1>AI 自动任务账本</h1><p>从首页 AI 自动任务账本卡点进来的那几件；点一件看它的完整经过。</p></div>
        <p class="tp-head__side">${asOf(d) ? `<span>截至 ${asOf(d)}</span>` : ''}</p></div>${T.stateNote(state)}${viewList(d)}`, viewer));
      page.tick.set([], { off: state.offline, state });
      return;
    }
    const projectName = projectRead?.data?.id === project && T.viewerOf(projectRead) === viewer ? U.fieldText(projectRead.data.name, viewer).trim() : '';
    const projectLink = project ? link(`/live/project/?id=${encodeURIComponent(project)}`, `${esc(projectName || project)}&nbsp;›`) : '';
    T.paint(page.root, publicHtml(`<div class="tp-head"><div><h1>AI 自动任务账本</h1><p>上面是 AI 还欠着的每一件，实时；下面是最近了结的和反复出现的，更早的翻页看。点一件看它的完整经过。</p></div>
        <p class="tp-head__side">${projectLink ? `<span>只看项目 ${projectLink} · ${link('/live/ledger/', '看全部 ›')}</span>` : ''}${asOf(d) ? `<span>截至 ${asOf(d)}</span>` : ''}</p></div>
      ${T.stateNote(state)}${top(d)}${kinds(d)}${track(d)}<div class="tp-grid lg-split"><div class="lg-lists">${settled(d)}${repeats(d)}</div>${detail(d)}</div>`, viewer));
    drawn = true;
    page.tick.set(feed(d), { off: state.offline, state });
    if (!landed && (location.hash || asked)) landed = T.reveal(location.hash.slice(1) || 'detail');
  }
  async function pick(id, quiet = false) {
    const audience = T.viewerOf(state), same = picked === id && pickedRead?.audience === audience;
    const previous = same ? pickedState : null, pending = same ? pickedRead.pending : null;
    const read = pickedRead = { audience, key: detailKey(state.data, id), pending };
    picked = id; pickedState = { ...previous, pending: true, failed: false };
    draw();
    if (!quiet) {
      params.set('id', id); history.replaceState(null, '', `${location.pathname}?${params}${location.hash}`);
      const panel = document.getElementById('detail');
      if (panel && panel.getBoundingClientRect().top >= innerHeight) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    await pending;
    if (pickedRead !== read) return;
    read.pending = Live.get(`ledger/${encodeURIComponent(id)}`, null).catch(() => null);
    const s = await read.pending;
    if (pickedRead !== read) return;
    read.pending = null;
    const withdrawn = s?.publicPaused || s?.meta?.publicationRevoked || [403, 404, 410].includes(s?.meta?.status);
    const retrying = !withdrawn && Boolean(s?.again);
    pickedState = s?.data?.item?.id === id && T.viewerOf(s) === audience && !withdrawn
      ? { data: s.data, shownAt: s.data.at || s.shownAt || s.meta?.at, pending: retrying } : { ...(withdrawn ? null : previous), pending: retrying, failed: !retrying,
        nextAt: s?.nextAt, readFailed: s?.readFailed, denied: s?.meta?.status === 403, notFound: [404, 410].includes(s?.meta?.status), offlineMissing: s?.phase === 'gone' && !(s.meta?.status >= 400 && s.meta?.status < 500) };
    draw();
    if (retrying) s.again.then(() => { if (pickedRead === read) pick(id, true); });
  }
  async function readOlder() {
    const d = state?.data, cursor = older.length ? olderNext : d?.next;
    if (!cursor || olderBusy) return;
    olderBusy = true; draw();
    const s = await Live.get('ledger', { project, cursor }).catch(() => null);
    olderBusy = false;
    // 新一轮读数来了也不清已翻到的更早记录；同一件按最新一条只算一次
    if (Array.isArray(s?.data?.history)) { older = older.concat(s.data.history); olderNext = s.data.next; }
    T.keep(page.root, '[data-older], .lg-done__foot', draw);
  }

  let page;
  page = T.boot({ resource: 'ledger', query: { ...(project ? { project } : {}), ...(view ? { view } : {}) }, back: '/live/#ledger',
    ask: () => 'AI 自动任务账本里还欠着哪些事、哪件该看了、最近了结了什么？先用大白话说，别动手。',
    onState(next) {
      const reconnected = state?.offline && !next.offline;
      if (T.viewerOf(next) !== T.viewerOf(state) || next.meta?.publicationRevoked) readings.clear();
      state = next;
      const d = next.data;
      const want = d && !view && (autoPick ? d.summary?.oldest?.id || owed(d)[0]?.id || picked : picked);
      if (want && (pickedRead?.audience !== T.viewerOf(next) || pickedRead.key !== detailKey(d, want) || reconnected && pickedState?.failed)) {
        pick(want, true);
      } else draw();
    } });
  if (project && !view) Live.watch(`projects/${encodeURIComponent(project)}`, null, { phase(next) {
    if (next.data === projectRead?.data && T.viewerOf(next) === T.viewerOf(projectRead)) return;
    projectRead = next;
    if (state?.data) draw();
  } });
  page.root.addEventListener('click', e => {
    const p = e.target.closest('button[data-pick]'), f = e.target.closest('[data-filter]');
    if (p) { autoPick = false; pick(p.dataset.pick); return; }
    if (f) { filter = f.dataset.filter; T.keep(page.root, `[data-filter="${filter}"]`, draw); return; }
    const k = e.target.closest('[data-kind]');
    if (k) {
      kind = k.dataset.kind;
      // 网址跟着改（?kind=promised|repair），刷新后还是这一种；自动任务页“AI 约好的事 N 件在等 ›”就是带 ?kind=promised 进来的
      if (kind) params.set('kind', kind); else params.delete('kind');
      const q = params.toString(); history.replaceState(history.state, '', `${location.pathname}${q ? `?${q}` : ''}${location.hash}`);
      T.keep(page.root, `[data-kind="${kind}"]`, draw); return;
    }
    const more = e.target.closest('[data-more]');
    if (more) {
      const key = more.dataset.more, selector = `[data-more="${key}"]`, close = showAll[key];
      showAll[key] = !close;
      if (close) U.anchorFold(more, draw, () => page.root.querySelector(selector));
      else T.keep(page.root, selector, draw);
      return;
    }
    if (e.target.closest('[data-older]')) readOlder();
    if (e.target.closest('[data-viewmore]')) readViewMore();
  });
})();
