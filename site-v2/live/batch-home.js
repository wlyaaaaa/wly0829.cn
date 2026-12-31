(() => {
  'use strict';
  const U = window.LiveUI, R = window.LiveRuns, { esc } = U;
  const entries = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity' };
  const OPENING = '/live/agents/opening/';
  // 卡底“钩子 ›”：智能体页的钩子那一块（id="hooks"）
  const HOOKS = '/live/agents/#hooks';
  const items = value => Array.isArray(value) ? value : [];
  const count = value => typeof value === 'number' && value >= 0;
  const num = value => count(value) ? esc(value) : U.waitCell();
  const time = value => value && Number.isFinite(Date.parse(value)) ? `${U.date(value)} ${U.time(value)}` : '';
  const timeInDay = value => U.cutoffStamp(value);
  const atThen = at => ['当时', time(at)].filter(Boolean).join(' ');
  const oldData = d => d.retained_at || d.stale || d.read_error || ['stale', 'old'].some(state => d.q === state || d.state === state);
  const dot = tone => `<i class="b6-dot" data-kind="${tone}" aria-hidden="true"></i>`;
  const cardTitle = (name, href, tone, status) => U.status({ level: { ok: 'green', owner: 'yellow', repair: 'blue', off: 'gray' }[tone] }).lamp + U.head(name, { href, lamp: false }) +
    (status ? `<span class="b6-status">${status}</span>` : '');

  // —— 后台给什么，转成三张卡要的样子（数据约定-前端升级 §5；旧包没有新字段就退回原字段） ——
  // 自动任务卡、账本卡共用的时间条（只这两张卡用，不给首页别的卡）：今天北京时间 0 点到 24 点一条线，“现在”一根绿竖线、下面写钟点；
  // 点 = [{at, kind, href, tip}]，kind：ok 做成（绿）、bad 没做成（橙）、late 到点没看（橙实点）、next 还没到（空心圈）。比今天早的点压在 0 点那头。
  const DAY_MS = 86400000;
  const dayStart = now => { const t = Date.parse(now) || Date.now(); return Math.floor((t + 8 * 3600000) / DAY_MS) * DAY_MS - 8 * 3600000; };
  function timebar(points, now, route, label, offline, width, ledger = false) {
    const start = dayStart(now), t = Date.parse(now) || Date.now();
    const x = at => Math.max(0, Math.min(100, (at - start) / DAY_MS * 100)), here = x(t);
    const dots = groupedDots(points, route, x, width, ledger);
    return `<div class="b6-tb" role="group" aria-label="${esc(label)}"><span class="b6-tb__from">0 点</span><span class="b6-tb__to">24 点</span>
      <div class="b6-tb__line">${dots}<span class="b6-tb__now" style="left:${here.toFixed(2)}%"><small style="translate:-${here.toFixed(2)}% 0">${offline ? '当时' : '现在'} ${esc(U.cutoffStamp(t, undefined, undefined, offline))}</small></span></div></div>`;
  }
  // 按实宽合并挤在一起的点。数字落在这些点的时间跨度正中，只有自动任务卡的预告不计入。
  function groupedDots(points, route, x, width, ledger) {
    const groups = [], next = !ledger && points.find(p => p.kind === 'next');
    const radius = g => g.rows.length === 1 ? 5.5 : 11;
    const at = row => x(Date.parse(row.at));
    const attrs = (pos, kind, reach = '') => `class="b6-tb__dot" data-kind="${kind}" style="left:${pos}%${reach}"`;
    const link = (p, body, extra = '') => homeSafe(p.href)
      ? `<a ${extra} href="${esc(route(p.href))}">${body}</a>` : `<span ${extra}>${body}</span>`;
    for (const row of points.filter(p => p !== next).sort((a, b) => at(a) - at(b))) {
      const group = { pos: at(row), rows: [row] };
      while (groups.length) {
        const prev = groups.at(-1);
        // 账本的单点只贴着件数时上下错开，保留原时刻和直达入口。
        const spacing = ledger && (group.rows.length === 1 || prev.rows.length === 1) ? 11 : radius(group) + radius(prev);
        if ((group.pos - prev.pos) * width / 100 >= spacing) break;
        group.rows.unshift(...groups.pop().rows);
        group.pos = (at(group.rows[0]) + at(row)) / 2;
      }
      groups.push(group);
    }
    const dots = groups.map(({ rows, pos }, i) => {
      const p = rows[0], failed = rows.filter(r => r.kind === (ledger ? 'late' : 'bad')).length;
      const id = `${ledger ? 'ledger' : 'run'}-list-${i}`;
      if (rows.length === 1) {
        const near = ledger && [groups[i-1], groups[i+1]].some(g => g?.rows.length > 1 && Math.abs(g.pos - pos) * width / 100 < 17);
        const reach = `${near ? ';--dy:11px' : ''};--gl:${(pos - (groups[i-1]?.pos ?? -100)) / 2};--gr:${((groups[i+1]?.pos ?? 200) - pos) / 2}`;
        return link(p, '', `${attrs(pos, p.kind, reach)} title="${esc(p.tip)}" aria-label="${esc(p.tip)}"`);
      }
      const action = ledger ? '选一件' : '选一轮';
      const mixed = failed > 0 && failed < rows.length;
      const dotKind = !failed ? 'ok' : mixed ? 'mixed' : 'bad';
      const mixStyle = mixed ? `;--bad:${Math.max(20, Math.min(80, Math.round(failed / rows.length * 100)))}%` : '';
      const label = ledger
        ? `${rows.length} 件，${!failed ? '' : mixed ? `${failed} 件到点未核、${rows.length - failed} 件未到点，` : '全部到点未核，'}${action}`
        : `${rows.length} 轮，${!failed ? '都做成了' : mixed ? `${rows.length - failed} 轮做成了、${failed} 轮没做成` : '都没做成'}，选一轮`;
      const choices = rows.map(r => {
        const same = rows.filter(o => o.clock === r.clock && o.name === r.name);
        const suffix = same.length > 1 ? `（${ledger ? '同名' : '同秒'}第 ${same.indexOf(r) + 1} 条）` : '';
        if (ledger) {
          const when = link(r, `<time>${esc(r.clock)}</time>`, `aria-label="${esc(r.tip)}${suffix}"`);
          return `<span data-kind="${r.kind}">${when}<span>${r.title}${suffix}</span><b>${homeSafe(r.href) ? '›' : ''}</b></span>`;
        }
        return link(r, `<time>${r.clock}</time><span>${esc(r.name)}${suffix}</span><b>${r.kind === 'bad' ? '没做成' : '做成了'}</b>`, `data-kind="${r.kind}"`);
      });
      return `<button type="button" ${attrs(pos, dotKind, mixStyle)} popovertarget="${id}" aria-label="${label}" title="${label}">${rows.length}</button>`
        + `<div popover id="${id}" class="b6-choices" role="group" aria-label="${action}"><div>${choices.join('')}</div></div>`;
    });
    if (next) {
      const near = groups.some(g => Math.abs(at(next) - g.pos) * width / 100 < radius(g) + 7);
      dots.push(link(next, '', `${attrs(at(next), 'next')} title="${esc(next.tip)}" aria-label="${esc(next.tip)}"${near ? ' data-near' : ''}`));
    }
    return dots.join('');
  }
  let choiceTrack;
  function positionChoices(panel) {
    const anchor = panel.previousElementSibling;
    if (!anchor || !panel.isConnected) return;
    const r = anchor.getBoundingClientRect(), center = r.left + r.width / 2;
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) {
      if (panel.matches(':popover-open')) panel.hidePopover();
      return;
    }
    const width = Math.min(316, innerWidth - 24), left = Math.max(12, Math.min(innerWidth - width - 12, center - width / 2));
    const above = innerHeight - r.bottom < Math.min(440, panel.firstChild.childElementCount * 46 + 44) && r.top > innerHeight / 2;
    panel.toggleAttribute('data-above', above);
    const offset = above ? innerHeight - r.top + 10 : r.bottom + 10;
    panel.style.cssText = `width:${width}px;left:${left}px;--tip:${center - left}px;${above ? 'bottom' : 'top'}:${offset}px`;
  }
  function trackOpenChoices() {
    if (choiceTrack) return;
    choiceTrack = true;
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        for (const open of document.querySelectorAll('.b6-choices:popover-open')) positionChoices(open);
      });
    };
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.visualViewport?.addEventListener('scroll', schedule, { passive: true });
    window.visualViewport?.addEventListener('resize', schedule, { passive: true });
    const board = document.querySelector('.board');
    if (board && window.ResizeObserver) new ResizeObserver(schedule).observe(board);
  }
  function paintTimeline(el, view, viewer, ledger = false) {
    trackOpenChoices();
    el._runWidth?.disconnect();
    if (!view.timeline) return U.html(el, ledger ? view.body : view.lead, ledger);
    if (!el._runWidth) {
      let press;
      const target = e => e.target.closest('.b6-tb__line a');
      el.addEventListener('pointerdown', e => { press = target(e) && { href: target(e).href, viewer: el._runViewer }; });
      el.addEventListener('pointercancel', () => { press = null; });
      el.addEventListener('click', e => {
        const old = press;
        press = null;
        if (!old || !e.detail || old.viewer === el._runViewer && old.href === target(e)?.href) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      }, true);
    }
    const draw = width => {
      const html = view.timeline(width);
      if (html === el._html && el._runViewer === viewer) return;
      // 普通更新按节点位置复用。这里认链接，原轮次消失或切版时不把焦点留给另一轮。
      const open = el.querySelector('.b6-choices:popover-open'), focus = document.activeElement;
      const button = focus.matches('button.b6-tb__dot') && el.contains(focus);
      const selected = el._runViewer === viewer && (button ? focus.nextElementSibling.querySelector('a')?.href :
        el.querySelector('.b6-tb__line')?.contains(focus) && focus.href);
      const first = open && el._runViewer === viewer && open.querySelector('a')?.href;
      const scroll = open?.firstChild.scrollTop;
      el._runViewer = viewer;
      U.html(el, html, ledger);
      const links = [...el.querySelectorAll('.b6-tb__line a')], active = links.find(a => a.href === selected);
      const panel = first && (active || links.find(a => a.href === first))?.closest('.b6-choices');
      if (open && open !== panel && open.matches(':popover-open')) open.hidePopover();
      for (const popup of el.querySelectorAll('.b6-choices')) {
        popup.onbeforetoggle = e => { if (e.newState === 'open') positionChoices(popup); };
        popup.onclick = e => { if (!e.target.closest('a,button')) e.stopPropagation(); };
      }
      if (panel) {
        if (!panel.matches(':popover-open')) panel.showPopover({ source: panel.previousElementSibling });
        positionChoices(panel);
        panel.firstChild.scrollTop = scroll;
      }
      const target = (button || !panel) && active?.closest('.b6-choices')?.previousElementSibling || active;
      if (target) target.focus({ preventScroll: true });
      else if (el.contains(focus) && focus.closest('.b6-tb__line')) focus.blur();
    };
    const width = Math.max(el.clientWidth - (ledger ? 0 : 8), 1);
    draw(width);
    el._runWidth = new ResizeObserver(([entry]) => { if (entry.contentRect.width) draw(entry.contentRect.width); });
    el._runWidth.observe(el.querySelector('.b6-tb__line'));
  }
  function spent(d, today) {
    const s = today.ai_seconds;
    // 旧版漏记用时也会给 0，只有分时段核过的读数能确认真零。
    const complete = today.ai_coverage_complete === true && (d.results_7d?.ai_coverage_complete != null || today.retained_fields?.ai_coverage_complete);
    if (!Object.hasOwn(today, 'ai_seconds') && count(d.today?.ai_minutes) && d.today.ai_minutes > 0) return `约用了 ${U.minutes(d.today.ai_minutes)}`;
    if (!count(s) || !s && !complete) return s === 0 ? '用时未确认' : '用时没记到';
    return (complete ? '已用 ' : '至少用了 ') + (s < 60 ? `${s} 秒` : U.minutes(complete ? s / 60 : Math.floor(s / 60)));
  }
  const automationHref = row => R.runHref(/^\/live\/chat(?:\/|\?|$)/.test(row.href || '') ? { ...row, href: '' } : row);

  function automationView(d) {
    const today = d.results_today && typeof d.results_today === 'object' ? d.results_today : {};
    // 今天跑完了几轮：后台 results_today.finished_runs，和自动任务页“今天跑完的”同一口径
    const finished = count(today.finished_runs) ? today.finished_runs : null;
    const failed = count(today.failed_runs) ? today.failed_runs : null;
    const runs = Array.isArray(today.runs_today)
      ? today.runs_today.filter(r => r && typeof r === 'object' && R.timed(r.finished_at)).map(r => ({ ...r, at: r.finished_at })) : null;
    const week = d.results_7d && typeof d.results_7d === 'object' ? d.results_7d : null;
    return { finished, failed, runs, week, aiTime: spent(d, today) };
  }

  // 首页智能体卡：今天三家干了多久、本人说了几句；每家一行（家色、小签、今天的数）。被拦几次本人 11-24 03:00 定了不写（别处也不放）。
  // 取数照数据约定-前端升级 §11：data.agents.today = {date, providers:[{id, actual_minutes, starts, messages, last_at, href}], total}
  // 工时按实际干活的时间算（本人 11-24 13:55 选 A，M728）：后台给了 today.activity（和智能体页“三家干了多少”同一份）就用它的 actual_minutes，没给照旧
  const HOST_COLOR = { claude: '#e8913f', codex: '#16a6c4', antigravity: '#7a63e8' };
  const hoursOf = m => count(m) ? m / 60 : null;
  // 工时的舍法照智能体页“三家干了多少”（agents/hours.js 的 scope），两页的数才对得上（M728、M839）：先把每家按分项（普通对话、子代理、
  // 自动任务、没分出类的）各舍到 0.1 小时，横加成这家，再竖加成合计。两边各写一份是暂时的，等两边都上线再合成一个共用函数。
  // parts、display 的单位是 0.1 小时；total 为 null 是后台没给（缺数），0 是后台确认没干活。
  const WORK_KINDS = [['conversation', '普通对话'], ['subagent', '子代理'], ['automatic', '自动任务']];
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const addUp = values => values.reduce((sum, value) => sum + (value ?? 0), 0);
  function workSplit(x, hosts = []) {
    const total = finite(x?.actual_minutes) ? x.actual_minutes : null, split = !!x?.by_activity && typeof x.by_activity === 'object';
    const kinds = Object.fromEntries(WORK_KINDS.map(([k]) => [k, finite(x?.by_activity?.[k]?.actual_minutes) ? x.by_activity[k].actual_minutes : null]));
    const rest = total == null ? 0 : !split ? total : finite(x.unclassified_minutes) ? x.unclassified_minutes : 0;
    const amounts = { ...kinds, rest };
    const parts = Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, v == null ? null
      : hosts.length && Math.abs(addUp(hosts.map(host => host.amounts[k])) - v) < .05 ? addUp(hosts.map(host => host.parts[k])) : Math.round(v / 6)]));
    // 后台每个分钟数各舍到两位小数，分项相加跟总数会差 0.01 分钟这类零头；这种也算分全了，不然这家改用总数舍入，
    // 卡头合计（用各家分项相加）就跟这家写的差 0.1 小时（M1334：Claude 791.64 分钟、分项和 791.63，写 13.2，合计却按 13.1 算）
    const reconciled = Math.abs(addUp(Object.values(kinds)) + rest - total) < .05;
    return { total, kinds, split, amounts, partial: x?.missing_timing > 0, display: split && reconciled ? addUp(Object.values(parts)) : Math.round(total / 6), parts };
  }
  // 写成几小时，照智能体页：后台确认的 0 写“0”，其余一位小数
  const workHours = s => s.display === 0 && s.total === 0 ? '0' : s.display === 0 && s.total > 0 ? '＜0.1'
    : (s.display / 10).toLocaleString('zh-CN', { minimumFractionDigits: s.display < 1000 ? 1 : 0, maximumFractionDigits: 1 });
  // 每家今天的时间带（本人 12-03 AGENTCARD1203 选 B、AGENTBAND1203 选 A）：后台 activity.time_band.<家> = [[对话分钟, 自动任务分钟], …]，
  // 第 0 格是北京时间 0 点起的一刻钟，到 as_of 所在那格为止；几个同时在干的分钟叠加，对话含它派出去的子代理。
  // 某家没给是这家暂缺，整个 {} 是三家都暂缺（不画成全 0）；旧包根本没有 time_band 就不画带子，卡跟原来一样。
  // 柱高三家用同一把尺：今天三家里最高那一格当满高，满高至少按 15 分钟算，干得少时柱子不会显得很高，三家能互相比；
  // 高度按分钟数的平方根算（一格 60 分钟、一格 10 分钟，后者也有满高的四成，不会贴着底线看不见），谁高谁矮不变，准数悬停柱子看。
  const SLOT_MIN = 15, SLOTS = 96;
  const slotMinutes = value => finite(value) && value > 0 ? value : 0;
  function bandView(act, ids, { now, offline }) {
    const raw = act?.time_band;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const asOf = R.timed(act.as_of) ? Date.parse(act.as_of) : null;
    const start = R.timed(act.window_start) ? Date.parse(act.window_start) : asOf != null ? dayStart(act.as_of) : dayStart(now);
    const hosts = Object.fromEntries(ids.map(id => [id, Array.isArray(raw[id])
      ? raw[id].slice(0, SLOTS).map(slot => [slotMinutes(slot?.[0]), slotMinutes(slot?.[1])]) : null]));
    const given = Object.values(hosts).filter(Boolean);
    const top = Math.max(SLOT_MIN, ...given.flat().map(([talk, auto]) => talk + auto));
    const at = ms => Math.max(0, Math.min(100, (ms - start) / DAY_MS * 100));
    // 柱子画到这一轮读数那一刻为止（as_of 所在那格只画到 as_of）；竖线在线时标此刻，断线或数不是今天的标读数那一刻
    const end = asOf != null ? at(asOf) : Math.min(100, Math.max(0, ...given.map(slots => slots.length)) / SLOTS * 100);
    const t = Date.parse(now), today = !offline && Number.isFinite(t) && dayStart(window.Live?.clock?.() ?? new Date(Date.now()).toISOString()) === start;
    const line = today ? Math.max(end, at(t)) : end;
    const lineAt = start + line / 100 * DAY_MS;
    return { hosts, top, start, end, line, any: given.length > 0,
      label: `${offline ? '当时' : today ? '现在' : '截至'} ${U.cutoffStamp(lineAt, undefined, undefined, offline)}` };
  }
  function agentsView(d, { now, offline }) {
    const today = d.today && typeof d.today === 'object' ? d.today : null, total = today?.total || {};
    const act = today?.activity && typeof today.activity === 'object' ? today.activity : null;
    const workAt = [act?.as_of, today?.as_of, d.source_at, d.at].find(R.timed);
    const date = /^\d{4}-\d\d-\d\d$/.test(today?.date || '') ? `${today.date}T12:00:00+08:00` : workAt;
    const historical = offline || (R.timed(date) && dayStart(date) < dayStart(now));
    const workHref = family => {
      const query = [!historical && 'hours=today', family && 'family=' + family].filter(Boolean).join('&');
      return `/live/agents/${query ? '?' + query : ''}#hours`;
    };
    // 各家和三家合计的小时数：取 activity 里跟智能体页选“今天”同一段（有 periods 用 periods.today），用上面同一种舍法，两页写的数一样。
    // 合计跟智能体页“全部”一列一样：有数的几家都分了项，就把各家舍好的分项加起来。
    // 整份 activity 没到（后台这一轮工时块没送到、在预热、旧包）就是缺数：不拿 providers 里的登记工时顶上来（那是另一本账，本人 11-24 定按实际干活算，
    // WORKHOURS1124 选 A），大字写缺数那句，三家写“工时统计暂缺”，跟智能体页一样（M728 对账报告第 5 节）。
    const ids = Object.keys(entries);
    const period = act ? (act.periods && typeof act.periods === 'object' ? act.periods.today : act) : null;
    const hostWork = Object.fromEntries(ids.map(id => [id, workSplit(period?.hosts?.[id])]));
    const measured = Object.values(hostWork).filter(s => s.total != null);
    const totalWork = workSplit(period?.total, measured.every(s => s.split) ? measured : []);
    const missingTiming = period?.total?.missing_timing;
    const missingHelpers = Object.entries(entries).flatMap(([id, name]) => {
      const n = period?.hosts?.[id]?.by_activity?.subagent?.missing_timing;
      return Number.isInteger(n) && n > 0 ? [`${name} 帮手 ${n} 段`] : [];
    });
    const timingNote = totalWork.total != null && Number.isInteger(missingTiming) && missingTiming > 0
      ? `${R.timed(period.as_of) ? `工时截至 ${timeInDay(period.as_of)}。` : ''}${missingTiming} 段计时不全${missingHelpers.length ? `，含 ${missingHelpers.join('、')}` : ''}。` : '';
    // 哪几类没读到，判法照智能体页（agents/hours.js，M728）：后台对 Claude、Codex 某一类没有记录也给 null，单看某家某类是 null 不算；
    // 今天这段和“全部”那段三家合计里这一类都是 null，才算这一类没读到（回包没有 periods.all 时只看今天这段）
    const nil = q => k => !!q?.total?.by_activity && typeof q.total.by_activity === 'object' && !finite(q.total.by_activity[k]?.actual_minutes);
    const lack = act ? WORK_KINDS.filter(([k]) => nil(period)(k) && nil(act.periods?.all || period)(k)).map(([, label]) => label) : [];
    const rows = Object.entries(entries).map(([key, name]) => {
      const p = items(d.providers).find(x => x.id === key) || { id: key, name, status: 'missing' };
      const t = items(today?.providers).find(x => x.id === key) || null, last = t?.last_at || {};
      const issues = items(p.issues);
      // 在修：只有 repairing 为真才算（约定 §10）；旧包没有 repairing 时写了谁在修就算。第几轮、点到哪一轮取在修那几处里第一处写明了的
      const busy = issues.filter(i => i.repairing === true || i.repairing == null && (i.handler || i.handler_text));
      const fix = busy.find(i => typeof i.href === 'string' && i.href.startsWith('/live/')) || {};
      // 点这一家那一行：这一行写的是这一家今天实际干了几小时，所以到智能体页“三家干了多少”那块（#hours），时间选好“今天”，亮这一家那条横条
      // （以前到“三家各干了多少活”，那块现在叫“报了估时的活”，数是登记工时，和这一行对不上；网址只看一家一律 ?family=，F1 定的）
      return { ...p, name: p.name || name, color: HOST_COLOR[key], issues, fixing: issues.length ? busy.length > 0 : p.status === 'repair',
        round: busy.map(i => i.round).find(r => count(r) && r > 0) || null, fixHref: R.runPage(fix.href) || null,
        workHref: workHref(key),
        // “上次”：这一家今天的数是证实的 0 时，用 last_at 里对应那一项（工时没有就看开工）
        today: t ? { work: hostWork[key], starts: t.starts, said: t.messages, last: last.work || last.starts || null } : null };
    });
    // 叠加的小时数一天能过 24：算出“今天到现在几小时里平均同时几个在干”，写在大字旁边，一眼看得出数合不合理（主控 11-26 03:50）
    const sumHours = act ? hoursOf(act.total?.actual_minutes) : null;
    const span = act ? (Date.parse(act.as_of) - Date.parse(act.window_start)) / 3600000 : NaN;
    const dateLabel = historical ? (date ? R.todayLabel(date).replace(/^今天\s*/, '') : '') : R.todayLabel(date || now);
    return { rows, date: dateLabel, historical, workAt, workHref: workHref(), band: bandView(act, ids, { now, offline: historical }),
      work: totalWork, timingNote, lack: totalWork.total == null ? [] : lack, together: sumHours > 0 && span >= .25 ? sumHours / span : null, said: total.messages, noToday: !today, noActivity: !!today && !act, at: time(d.at) };
  }
  // 首页 AI 账本卡：新账起（后台清零重算，从正式生效那一刻算），AI 在跟几件、今天到日子、跟得最久、新账起进了结。
  // 取数照数据约定 §11：data.ledger.new_ledger = {started_at, open, opened, closed, due, overdue, next_due, opened_7d?, closed_7d?}，每个数 {count, href}；
  // href 是账本页 ?view=…，点了到账本页筛好的那几件，件数和卡上一样。new_ledger 为 null 是还没生效。
  // 首页账本卡（照“首页账本卡-v1”，本人 11-26 01:04 批照图施工）：大字欠着几件、旁边放着几件 ›；时间条上今天要看的每一件一个点
  // （到点没看橙色实点、还没到空心圈）；今天要看的前 3 件；底行今天要看几件 · 近 7 天了结几件 ›。
  // 欠着、放着：后台 owed/parked 和 groups.{owed,parked}.href（账本页那两块）；今天要看的：due_today 和 items 里 next_at 落在今天的（按 id 并），
  // 件数用 new_ledger.due（点进去账本页 ?view=due 件数一样）；近 7 天了结：closed_7d，点进去优先用件数一样的那份清单。
  function ledgerCard(d, { now }) {
    const nl = d.new_ledger && typeof d.new_ledger === 'object' ? d.new_ledger : null;
    const site = h => typeof h === 'string' && h.startsWith('/live/') ? h : null;
    const rows = new Map();
    for (const r of [...items(d.due_today), ...items(d.items)]) if (r && typeof r === 'object' && r.id && !rows.has(r.id)) rows.set(r.id, { ...r, title: r.title ?? r.plain_title ?? r.text });
    const all = [...rows.values()], t = Date.parse(now) || Date.now(), start = dayStart(now), end = start + DAY_MS;
    const inGroup = g => items(d.items).length ? items(d.items).filter(r => r.group === g).length : null;
    const owed = count(d.owed) ? d.owed : count(d.summary?.owed) ? d.summary.owed : count(d.groups?.owed?.count) ? d.groups.owed.count : inGroup('owed');
    const parked = count(d.parked) ? d.parked : count(d.summary?.parked) ? d.summary.parked : count(d.groups?.parked?.count) ? d.groups.parked.count : inGroup('parked');
    // 今天要看的：约好今天看的，加上已经过了日子还没看的（overdue）；到点没看的排前面，其余照钟点
    const late = r => r.overdue === true || Date.parse(r.next_at) <= t;
    const today = all.filter(r => R.timed(r.next_at) && (Date.parse(r.next_at) < end && (Date.parse(r.next_at) >= start || r.overdue === true)))
      .sort((a, b) => late(b) - late(a) || Date.parse(a.next_at) - Date.parse(b.next_at));
    const after = all.filter(r => R.timed(r.next_at) && Date.parse(r.next_at) >= end).sort((a, b) => Date.parse(a.next_at) - Date.parse(b.next_at))[0];
    const closed = count(d.closed_7d) ? d.closed_7d : count(d.summary?.closed_7d) ? d.summary.closed_7d : count(nl?.closed_7d?.count) ? nl.closed_7d.count : null;
    const closedHref = site(nl?.closed_7d?.href) || (nl?.closed && nl.closed.count === closed ? site(nl.closed.href) : null) || site(d.closed_7d_link?.href) || '/live/ledger/#history';
    return { owed, parked, today, late, after, closed, closedHref,
      opened: count(nl?.opened?.count) ? nl.opened.count : null, openedHref: site(nl?.opened?.href),
      due: count(nl?.due?.count) ? nl.due.count : Array.isArray(d.due_today) ? today.length : null,
      dueHref: site(nl?.due?.href) || '/live/ledger/?view=due',
      owedHref: site(d.groups?.owed?.href) || '/live/ledger/#owed', parkedHref: site(d.groups?.parked?.href) || '/live/ledger/#parked' };
  }
  function ledgerView(d, { viewer }) {
    const nl = d.new_ledger && typeof d.new_ledger === 'object' ? d.new_ledger : null;
    const site = h => typeof h === 'string' && h.startsWith('/live/') ? h : null;
    const num = (x, view) => ({ n: count(x?.count) ? x.count : null, href: site(x?.href) || `/live/ledger/?view=${view}` });
    // 今天没有到日子的：写下一件哪天看，用后台给的 next_due={date（北京日期）, href}；没有下一件时后台给 null
    const nd = nl?.next_due, nextDay = nd && /^\d{4}-\d\d-\d\d/.test(nd.date || '') ? nd.date.slice(0, 10) : '';
    const next = nextDay ? { day: nextDay.slice(0, 4) === homeDay.format(new Date(window.Live?.clock?.() ?? Date.now())).slice(0, 4) ? nextDay.slice(5) : nextDay, href: site(nd.href) } : null;
    const oldest = d.oldest ? { ...d.oldest, title: d.oldest.title ?? d.oldest.plain_title ?? d.oldest.text } : null;
    // 一件也没有时卡上整句写“AI 暂无待跟事项”；手上有事但后台没挑出最久那件，就不写这一行（后台照给 oldest_text“现在没有 AI 正在跟的事”也不写，免得自相矛盾，M671）
    const oldestText = U.fieldHtml(d.oldest_text, { name: '跟得最久', kind: viewer });
    // 今天到日子那几件：后台 due_today=[{id, title|text, href, next_at, overdue}]，卡里最多列 3 件，过期的排最前，其余照下次看的时刻先后（本人定，主持 11-24 06:34 转）
    const at = r => Date.parse(r.next_at) || Infinity;
    const dueItems = items(d.due_today).filter(r => r && typeof r === 'object').map((r, i) => ({ ...r, i, title: r.title ?? r.plain_title ?? r.text }))
      .sort((a, b) => (b.overdue === true) - (a.overdue === true) || at(a) - at(b) || a.i - b.i);
    const base = { next, oldest, oldestText, dueItems };
    if (nl) {
      const since = R.timed(nl.started_at) ? nl.started_at : null;
      // 新账满 7 个整天后后台才给 opened_7d/closed_7d（同样 {count, href}，view=opened_7d/closed_7d），给了就改写“近 7 天进 · 了结”，没给照旧写新账起
      const week = !!nl.opened_7d && !!nl.closed_7d;
      return { ...base, since, week, open: num(nl.open, 'open'), due: num(nl.due, 'due'), overdue: num(nl.overdue, 'overdue'),
        opened: week ? num(nl.opened_7d, 'opened_7d') : num(nl.opened, 'opened'), closed: week ? num(nl.closed_7d, 'closed_7d') : num(nl.closed, 'closed') };
    }
    // 后台写了 new_ledger:null：新账还没生效，卡上写“正在重算”。旧包根本没有这个字段：照原来的字段画；账本页筛不出同样件数的数只写字、不带链接
    if (Object.hasOwn(d, 'new_ledger')) return { ...base, pending: true };
    const due = Array.isArray(d.due_today) ? d.due_today : null, plain = n => ({ n: count(n) ? n : null, href: null });
    return { ...base, legacy: true, since: null, open: { ...plain(d.open ?? d.summary?.open), href: '/live/ledger/' }, due: plain(due?.length), overdue: plain(due?.filter(r => r.overdue).length),
      opened: plain(d.opened_7d ?? d.summary?.opened_7d), closed: plain(d.closed_7d ?? d.summary?.closed_7d) };
  }

  // 首页整包没读到（实况在线、只是 home 这一项读不到，或电脑连不上又没存下来）时，l1.js 给的是空的：
  // 和别的卡一样只写一句“××暂时读不到”（电脑连不上时写“这块没存下来”），不画一张没有数的卡
  // 卡名和有数时的标题一样（账本卡叫“AI 自动任务账本”）；电脑连不上时这句不再带卡名，标题已经写了
  const MISSING = { agents: '智能体', ledger: 'AI 自动任务账本' };
  const publicText = text => text.replace(/“[^”]*”|你(?!们)/g, word => word === '你' ? '本人' : word);
  // 保留双引号内的显示字；标签本身只处理 title，链接地址照原值。
  function publicHtml(html, viewer) {
    if (viewer === 'owner' || !html.includes('你')) return html;
    return html.replace(/<[^>]+>|“(?:[^<”]|<\/?(?:span|a|b|strong|em|i|wbr|time)\b[^>]*>)*”|你(?!(?:<[^>]+>)*们)/g, part =>
      part === '你' ? '本人' : part.replace(/<[^>]+>/g, tag => tag.replace(/(\s[\w:.-]+=)(["'])([\s\S]*?)\2/g,
        (attribute, name, quote, value) => name.trim() === 'title=' ? name + quote + publicText(value) + quote : attribute)));
  }
  const homeNames = { backups: '备份', tasks: '计划任务', automation: '自动任务' };
  const homeProblems = new Set(['gap', 'failed', 'warn', 'late', 'problem']);
  function homeTone(row, now, problem = homeProblems.has(row.state)) {
    if (problem) {
      return row.state !== 'late' && row.consecutive_failures === 1 &&
        (Date.parse(row.retry_at) > Date.parse(now) || !!row.retry_trigger)
        ? 'off' : 'bad';
    }
    return ({ ok: 'ok', ready: 'ok', success: 'ok', running: 'running', transferring: 'repair', off: 'closed', paused: 'closed' })[row.state] || 'off';
  }
  const homeSafe = path => typeof path === 'string' && path.startsWith('/live/');
  const homePrivate = (row, viewer) => viewer !== 'owner' && (row.hidden || row.visibility === 'owner' || row.public === 'owner');
  const homeUnit = text => text ? `<span class="live-unit">${esc(text)}</span>` : '';
  function wrapPhrases(parts, firstClass = '') {
    const dot = '<span class="home-phrases__dot" aria-hidden="true">· </span>';
    const visible = parts.map(part => typeof part === 'string' ? { html: part } : part).filter(part => part?.html);
    if (visible.length < 2 && !firstClass) return visible[0]?.html || '';
    return `<span class="home-phrases">${visible.map((part, i) =>
      `<span${!i && firstClass ? ` class="${firstClass}"` : ''}>${i && part.separator !== false ? dot : ''}${part.html}</span>`).join(' ')}</span>`;
  }
  const emptyTimebar = html => `<div class="b6-lg-item b6-tb-empty">${dot('off')}<p>${html}</p></div>`;
  const priorReading = options => at => R.timed(at) ? homeUnit(`（${options.backup ? window.Live.stamp(at, true) : timeInDay(at)} 的数）`) : '';
  const homeDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' });
  const homeWeekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', timeZone: 'Asia/Shanghai' });
  function homeClock(value, { now, offline }, weekly = false) {
    if (!R.timed(value)) return '';
    const time = U.time(value), days = Math.round((dayStart(value) - dayStart(now)) / DAY_MS);
    if (offline || days < 0 || days > 1 && !weekly) return `${U.date(value)} ${time}`;
    if (weekly && days > 0) return `${homeWeekday.format(new Date(value))} ${time}`;
    const hour = Number(time.slice(0, 2)), labels = days ? ['明早', '明天', '明晚'] : ['今早', '今天', '今晚'];
    return `${labels[hour < 12 ? 0 : hour < 18 ? 1 : 2]} ${time}`;
  }
  function homeMarkup(options) {
    const { viewer, route } = options;
    const text = value => viewer === 'owner' ? U.fieldText(value, viewer) : publicText(U.fieldText(value, viewer));
    const field = value => esc(text(value));
    const link = (href, label, cls = '') => homeSafe(href) ? `<a class="${cls}" data-mo-press href="${esc(route(href))}">${label}</a>` : label;
    const name = row => text(row.name || row.title);
    const reason = row => text(row.reason_short) || text(row.reason_long);
    const ask = (row, label = '问情况') => homeSafe(row.question_ref?.href) ?
      U.actions({ id: row.issue_id || row.id, text: [name(row), reason(row), route(row.question_ref.href)].filter(Boolean).join(' · ') },
        [{ kind: 'copy', label, intent: 'ask' }]) : '';
    const point = (row, tone, href, tile) => {
      const label = esc(name(row)), attrs = `class="hc-light${tile ? ' hc-tile' : ''}" data-kind="${tone}"`;
      if (homeSafe(href)) return `<a ${attrs} data-mo-press title="${label}" aria-label="${label}" href="${esc(route(href))}"></a>`;
      return `<i ${attrs} aria-hidden="true"></i>`;
    };
    const nameTag = (row, what) => U.visitorLabel(row, ['$', row.name ? 'name' : 'title', 'display_name'], what, viewer);
    return { text, field, reason, link, name, ask, point, nameTag };
  }
  const homeShort = (text, limit) => ([...text].length + (text.match(/\p{Script=Han}/gu) || []).length) / 2 <= limit ? text : '';
  // 自动任务毛病行的题名：那件活的短标题，依次取后台 short_title、subject、headline（3b1953c1 起 headline 是关联工作的标题、当轮主题或类别名）。
  // 跟类别名、原因同字的不重写；对访客藏起来的、长到不像标题的（旧包把整段回执当 headline）不上首页，这一行只留类别名（M1263）。
  const homeSubject = (row, ui, viewer) => [row.short_title, row.subject, row.headline]
    .filter(value => viewer === 'owner' || !(value && typeof value === 'object' && U.privateField(value)))
    .map(value => ui.text(value).trim())
    .find(text => text && text !== ui.name(row) && text !== ui.reason(row) && !/[\r\n]/.test(text) && homeShort(text, 60));
  const taskScheduleNow = options => Date.parse(options.offline ? options.liveNow || options.now : options.now);
  // “下一个”后面的倒数：一天以内写还有几分钟、几小时几分，再远只写“下一个”。
  const soonText = ms => {
    const m = Math.max(1, Math.ceil(ms / 60000));
    return m >= 1440 ? '' : ` · 还有 ${m < 60 ? `${m} 分钟` : `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}`}`;
  };
  function homeFollowup(row, tone, kind, options, ui, active = false) {
    const { retry_at: retry, next_at: next } = row;
    const current = kind === 'tasks' ? taskScheduleNow(options) : Date.parse(options.now);
    const owner = row.owner_ref;
    const when = value => homeUnit(homeClock(value, options));
    const verb = { backups: '备', tasks: '跑', automation: '试' }[kind];
    const future = Date.parse(retry) > current, retryText = future && when(retry);
    const waiting = () => retryText ? `${retryText} 再${verb}` : ui.field(row.retry_trigger);
    if (tone === 'off' && kind !== 'backups') return waiting();
    const repair = text => ui.link(owner.href, text + (homeSafe(owner.href) ? ' ›' : ''), 'b6-go hc-repair');
    if (owner?.kind === 'automatic_repair') {
      const labels = { queued: '排队等 AI 修', running: 'AI 在修', waiting_verify: '修好了，等验收' };
      return repair(ui.field(owner.text) || labels[owner.state] || (row.repairing === true ? 'AI 在修' : '已交给自动修理'));
    }
    if (owner?.kind === 'owner') {
      if (options.viewer !== 'owner') return ui.ask(row, '要本人处理 ›');
      const action = homeShort(ui.text(row.owner_action), 10);
      const path = row.question_ref?.href;
      return ui.link(path, `要你做${action ? '：' + esc(action) : ''}${homeSafe(path) ? ' ›' : ''}`, 'b6-go hc-owner');
    }
    if (tone === 'off') return waiting();
    if (owner?.kind === 'automation_task') {
      if (owner.id === 'auto-repair') {
        const waiting = repair('等派给 AI');
        return kind === 'automation' && options.offline ? `${homeUnit(atThen(options.statusAt))} ${waiting}` : waiting;
      }
      return active ? '新一轮在跑' : when(next) ? `下一轮 ${when(next)}` : '';
    }
    if (owner?.kind === 'scheduled_task') {
      const scheduled = retryText || (Date.parse(next) > current && when(next));
      return scheduled ? `${scheduled} 再${verb}` : '';
    }
    return '';
  }
  function homeProblemText(row, tone, kind, options, cause) {
    if (kind === 'tasks' && row.state === 'warn') return cause ? `这次有警告：${cause}` : '这次有警告';
    if (tone === 'off') return cause;
    const current = Date.parse(options.now);
    const elapsed = value => R.timed(value) && Date.parse(value) <= current;
    const deadline = elapsed(row.retry_at) ? row.retry_at : kind === 'tasks' && row.state === 'late' && elapsed(row.next_at) ? row.next_at : '';
    const status = row.consecutive_failures >= 2 ? `连着 ${row.consecutive_failures} 次没成` : '这次没成';
    const missed = deadline ? `，${homeUnit(homeClock(deadline, options))}${kind === 'backups' ? ' 那份也没备' : ' 那次也没跑'}` : '';
    return `${status}${missed}${cause ? '：' + cause : ''}`;
  }
  function homeLine(row, ui, { tone, target, fact = '', reason = '', next = '', question = '', rounds = '', problem = false, colon = false }) {
    const label = esc(ui.name(row));
    const reasons = (Array.isArray(reason) ? reason : [reason]).filter(Boolean);
    const followups = (Array.isArray(next) ? next : [next]).filter(Boolean).map(html => `<span class="hc-next">${html}</span>`);
    const inRow = [...reasons, ...followups];
    if (fact && colon) inRow[0] = `<span class="hc-narrow">${fact}${inRow[0] ? '：' : ''}</span>${inRow[0] || ''}`;
    const meta = fact && !colon ? wrapPhrases([fact, ...inRow], 'hc-narrow') : wrapPhrases(inRow);
    return { key: row.id, cls: `hc-line${problem ? ' hc-problem' : ''}`, html:
      `${ui.point(row, tone)}<div class="hc-row-name" title="${label}">${ui.link(target, label)}${ui.nameTag(row, /\/backup\//.test(target) ? '备份资料名称' : '任务名称')}${fact ? `<span class="hc-wide hc-fact">${fact}</span>` : ''}</div>
       ${rounds || question ? `<div class="hc-controls">${rounds}${question}</div>` : ''}
       ${meta ? `<div class="hc-meta">${meta}</div>` : ''}` };
  }
  const homeTotal = (value, caption, href, ui, aside = '') => count(value) ?
    `<div class="b6-big b6-big--runs hc-big">${ui.link(href, `<em>${value}</em><span>${caption}</span>`)}${aside ? `<small>${aside}</small>` : ''}</div>` : '';
  const backupTarget = row => `/live/backup/?id=${encodeURIComponent(row.id)}`;
  const taskTarget = row => `/live/task/?id=${encodeURIComponent(row.id)}`;
  const gapRisk = row => Date.parse(row.latest_usable?.at) || 0;
  const gridOrder = { ok: 0, running: 1, repair: 2, bad: 3, closed: 4, off: 5 };
  function homeGrid(rows, toneOf, target, label, ui, tile = false) {
    const marks = rows.map(row => ({ row, tone: toneOf(row) })).sort((a, b) => gridOrder[a.tone] - gridOrder[b.tone]);
    return marks.length ? `<div class="hc-grid" aria-label="${label}">${marks
      .map(({ row, tone }) => ui.point(row, tone, target(row), tile)).join('')}</div>` : '';
  }
  function homeBackups(d, options, ui) {
    const card = d.card || {}, legacy = d.summary || d, restore = items(d.restore);
    const rows = Array.isArray(card.rows) ? card.rows : items(d.items).map(row => {
      const failed = restore.find(set => (set.set ?? set.id) === row.id)?.failed_points?.[0];
      const gap = !!failed || ['gap', 'local_copy_no_cloud', 'single'].includes(row.protection);
      return { ...row, state: gap ? 'gap' : ({ complete: 'ready', waiting: 'transferring' })[row.protection] || 'unknown',
        question_ref: gap ? { href: backupTarget(row) } : null, latest_bad: failed };
    });
    const visible = rows.filter(row => !homePrivate(row, options.viewer));
    const counts = card.counts || { ready: legacy.ready, gap: legacy.gaps, transferring: legacy.waiting, unknown: legacy.unknown };
    const gaps = visible.filter(row => row.state === 'gap').sort((a, b) => gapRisk(a) - gapRisk(b));
    const n = Math.max(counts.gap || 0, gaps.length), ready = counts.ready, total = card.rows?.length ?? legacy.sets;
    const aside = wrapPhrases([count(ready) && n > 0 && `齐了 ${ready}`, counts.transferring > 0 && `在补 ${counts.transferring}`, counts.unknown > 0 && `还没核对 ${counts.unknown} 类`]);
    const title = n ? homeTotal(n, '类没备齐', options.href, ui, aside) :
      count(total) && ready === total ? homeTotal(total, '类都备齐了', options.href, ui) : homeTotal(ready, '类齐了', options.href, ui, aside);
    const latest = card.latest || { g: { at: legacy.g_latest_at }, h: { at: legacy.h_latest_at } };
    const places = { g: 'G 盘', h: 'H 盘', drive: '云端', photos: '云端' };
    const when = at => homeUnit(homeClock(at, options));
    const writes = ['g', 'h'].map(key => R.timed(latest[key]?.at) && `${homeUnit(places[key])} ${when(latest[key].at)}`).filter(Boolean);
    if (writes.length) writes[0] = '最近一次备上：' + writes[0];
    const media = legacy.h_media === 'offline' ? '未接入' : legacy.h_media === 'locked' ? '已锁定' : '';
    const skipped = R.timed(legacy.h_skipped_at);
    if (media) writes.push(homeUnit('H 盘' + media));
    if (skipped) writes.push(`H 盘冷备 ${when(legacy.h_skipped_at)} 跳过`);
    if (writes.length) writes[writes.length - 1] = U.withChevron(writes.at(-1), true);
    const lines = gaps.slice(0, 7).map(row => {
      const tone = homeTone(row, options.now), cells = Object.entries(row.places || {}), bad = cells.filter(([, cell]) => cell.state === 'gap');
      const [key, missing] = bad[0] || [], good = cells.find(([, cell]) => cell.state === 'ready');
      const usable = row.latest_usable?.at, latestBad = row.latest_bad;
      const cause = ui.reason(row);
      let fact = '', extra = '', factHasCause = false;
      if (row.id === 'system_images' && latestBad?.at) {
        fact = `${when(latestBad.at)} ${esc(cause) || (latestBad.file_skips > 0 ? `那份缺 ${latestBad.file_skips} 项` : '那份坏了')}`;
        factHasCause = !!cause;
        if (usable) extra = `能用的是 ${when(usable)} 那份`;
      } else if (bad.length === 2 && bad.every(([, cell]) => cell.reason === 'missing_copy')) {
        fact = '两处都还没有一份';
      } else if (bad.length === 2 && bad.every(([, cell]) => cell.latest_usable?.at) && usable) {
        fact = `两份都旧了<span class="hc-extra-date">，最新 ${homeUnit(U.date(usable))}</span>`;
      } else if (missing?.latest_usable?.at) {
        fact = `${homeUnit(places[key] + '那份')}停在 ${homeUnit(U.date(missing.latest_usable.at))}`;
        if (good?.[1].last_success_at) extra = `${homeUnit(places[good[0]])} ${when(good[1].last_success_at)} 有一份`;
      }
      const shownCause = factHasCause || (tone === 'off' && (fact || cause === '临时快照没清掉')) ? '' : esc(cause);
      const disk = bad.length === 1 && ['g', 'h'].includes(key) && (!latestBad?.place || latestBad.place === key) && places[key];
      const failed = (missing?.reason || row.problem_reason) === 'backup_attempt_failed';
      const named = disk && cause.startsWith(disk);
      const detail = named ? esc(cause.slice(disk.length).trim()) : disk && !factHasCause ? esc(cause) : shownCause;
      const history = disk && key === 'h' && (media || skipped);
      let issue;
      if (disk && missing.reason === 'copy_files_skipped') issue = detail || '有文件跳过';
      else if (failed && !(row.consecutive_failures >= 2 || Date.parse(row.retry_at) <= Date.parse(options.now))) issue = detail || '上次备份没成';
      else issue = homeProblemText(row, tone, 'backups', options, failed && (named || detail === '上次备份没成') ? '' : detail);
      if (history && !issue.startsWith('上次')) issue = '上次记录：' + (detail || issue || '有缺');
      if (disk && issue) issue = homeUnit(disk) + issue;
      const reason = disk ? [issue, extra] : [extra, issue];
      const next = homeFollowup(row, tone, 'backups', options, ui);
      return homeLine(row, ui, { tone, target: backupTarget(row), fact, reason, next, question: ui.ask(row), problem: true });
    });
    const tileTone = row => row.state === 'gap' ? 'bad' : homeTone(row, options.now, false);
    const balance = (name, g) => {
      if (options.viewer !== 'owner' && g && (homePrivate(g, options.viewer) || g.content_locked)) return homeUnit(name + '仅本人可见');
      const n = g?.free_bytes, at = g?.observed_at || g?.at;
      if (!Number.isFinite(n)) return `${name} ` + (options.offline || options.backup ? U.offlineCardText() : U.waitMissingHtml(options.nextAt, '余量待补读数', g?.read_error));
      const size = n >= 2 ** 40 ? `${(n / 2 ** 40).toFixed(2)} TB` : U.gb.scaled(n);
      const old = g.q === 'stale' || Number.isFinite(g.stale_after) && Date.parse(options.liveNow || options.now) - Date.parse(at) > g.stale_after * 1000;
      const sampled = R.timed(at) && (options.backup || options.offline ? window.Live.stamp(at, true) : when(at));
      return homeUnit(`${name} ${size}`) + (old || options.offline || options.backup ? `（${sampled || '上次'}的数）` : '');
    };
    const quota = wrapPhrases(['云盘剩余　' + balance('夸克', d.quark), U.withChevron(balance('Google', d.google_drive), true)]);
    const footer = [writes.length && ui.link('/live/backups/#backup-summary', wrapPhrases(writes), 'head__tail--link'),
      ui.link('/live/storage/#cloud-card', quota, 'head__tail--link')].filter(Boolean).join('');
    return { tone: gaps.some(row => homeTone(row, options.now) === 'bad') ? 'owner' : counts.transferring ? 'repair' : ready === total ? 'ok' : 'off',
      lead: title + homeGrid(visible, tileTone, backupTarget, '备份资料', ui, true),
      flexible: lines, total: n, footer };
  }
  function homeTasks(d, options, ui) {
    const priorNumber = priorReading(options);
    const card = d.card, legacyCounts = d.state_counts || {};
    const counts = card?.scheduled_counts || d.scheduled_counts;
    const shared = counts && Object.hasOwn(counts, 'running') ? counts : null;
    const legacyRows = () => items(d.items).map(row => ({ ...row, name: row.display_name ?? row.name,
      state: !row.state && row.last?.result === 'failed' ? 'failed' : row.state }));
    const rows = items(card?.rows ?? legacyRows())
      .filter(row => !homePrivate(row, options.viewer) && row.state !== 'disabled' && row.enabled !== false);
    const legacyAttention = shared ? rows.filter(row => row.scheduled_attention).map(row => ({ ...row,
      state: row.state === 'late' ? 'late' : row.scheduled_attention,
      reason_short: row.reason_short || row.problem_reason || row.last?.reason }))
      : rows.filter(row => row.source_readable !== false && (row.problem === true || row.state === 'failed'));
    const failed = row => row.state === 'failed' || row.state === 'late';
    const attention = (card ? items(card.attention) : legacyAttention).filter(row =>
      !homePrivate(row, options.viewer) && (failed(row) || row.state === 'warn'));
    const problems = new Map(attention.map(row => [row.id, row]));
    const stateCounts = card?.state_counts || legacyCounts;
    const never = stateCounts.never ?? rows.filter(row => row.state === 'never' || row.not_running_reason === 'never').length;
    const n = shared ? shared.failed : attention.filter(failed).length;
    const warnings = shared ? count(n) && count(shared.attention) ? shared.attention - n : 0 : attention.length - n;
    const total = shared ? shared.in_use : Array.isArray(card?.rows) ? rows.length : count(d.total) && count(stateCounts.disabled) ? d.total - stateCounts.disabled : null;
    const runningReading = card ? null : d.running_reading;
    const running = shared ? shared.running : runningReading?.count ?? stateCounts.running;
    const unknown = shared ? shared.unverified : stateCounts.unknown ?? (!card && d.unreadable_total);
    const runningPrior = priorNumber(stateCounts.retained_fields?.running || (runningReading?.stale && runningReading?.at)
      || (options.offline && (card?.at || d.at)));
    const runningCount = `${runningReading?.partial ? '至少 ' : ''}${running} 项`;
    const named = attention.filter(row => !row.backup).sort((a, b) =>
      (b.consecutive_failures || 0) - (a.consecutive_failures || 0));
    const grouped = attention.filter(row => row.backup), kind = row => shared ? 'bad' : homeTone(row, options.now, true);
    const hasOrange = attention.some(row => kind(row) === 'bad');
    const old = card?.retained_fields, affected = priorNumber(old?.attention), roster = priorNumber(old?.rows);
    const other = shared ? wrapPhrases([
      n > 0 && warnings > 0 && homeUnit(`另 ${warnings} 项有警告`),
      named.length > 2 && homeUnit('下方先列 2 项'),
      count(total) && homeUnit(`在用 ${total} 项`) + (count(shared.registered)
        ? '（' + homeUnit(`登记 ${shared.registered} 项，`) + homeUnit(`停用的 ${shared.registered - total} 项不算`) + '）' : ''),
      count(running) && running > 0 && homeUnit(`${running} 项正在跑`),
      never > 0 && homeUnit(`${never} 项从未跑过`),
      unknown > 0 && homeUnit(`还没核对 ${unknown} 项`),
    ]) : wrapPhrases([count(total) && attention.length > 0 && homeUnit(`在用 ${total} 项`) + roster,
      n > 0 && warnings > 0 && homeUnit(`警告 ${warnings} 项`) + affected,
      count(running) && (running > 0 || runningPrior) && homeUnit(`${runningCount}正在跑`) + runningPrior,
      never > 0 && homeUnit(`${never} 项从未跑过`),
      unknown > 0 && homeUnit(`还没核对 ${unknown} 项`) + priorNumber(stateCounts.retained_fields?.unknown)]);
    const aside = shared ? other : [attention.length ? affected : roster || affected, other].filter(Boolean).join(' ');
    const retries = shared ? rows.filter(row => !problems.has(row.id) && R.timed(row.scheduled_retry_at)
      && Date.parse(row.scheduled_retry_at) > taskScheduleNow(options)) : [];
    const allGood = (!card || Array.isArray(card.attention)) && count(unknown) && unknown === 0 && !never && !retries.length;
    const title = n ? homeTotal(n, '项没跑成', options.href, ui, aside) :
      warnings ? homeTotal(warnings, '项有警告', options.href, ui, aside) :
      allGood ? homeTotal(total, '项都照常跑', options.href, ui, aside) :
        homeTotal(total, '项在用', options.href, ui, aside);
    // 只出一部分、几项没跑成还算不出来：大字位置写共用的小字等数句，不画 0、不画空圆点阵（TASKCARD1209）
    const big = title || (card ? `<p class="hc-big-wait">${U.waitText(`没跑成几项 · ${U.waitWord}`)}</p>` : '');
    if (shared) named.sort((a, b) => Number(failed(b)) - Number(failed(a)));
    const lines = named.slice(0, 2).map(row => {
      const tone = kind(row);
      // 访客跟旧卡一样能点公开的问题行，按钮走共用可信设备说明。
      const canAsk = tone === 'bad' && (row.question_ref || options.viewer !== 'owner' || !card && row.detail);
      const action = canAsk ? { href: taskTarget(row) } : null;
      const reason = U.labeledHtml(row, row.reason_short ? 'reason_short' : 'reason_long', '计划任务出错原因', options.viewer, homeProblemText(row, tone, 'tasks', options, esc(ui.reason(row))));
      const next = homeFollowup(row, tone, 'tasks', options, ui);
      return homeLine(row, ui, { tone, target: taskTarget(row), reason, next, question: ui.ask({ ...row, question_ref: action }), problem: true });
    });
    for (const row of retries.slice(0, 2)) {
      const at = row.scheduled_retry_at;
      const retryTime = timeInDay(at);
      lines.push(homeLine(row, ui, { tone: 'off', target: taskTarget(row),
        fact: `${homeUnit(retryTime)} 会自己再跑一次，先不算要处理` }));
    }
    if (grouped.length) {
      const group = { id: 'backups', name: `另 ${grouped.length} 项备份任务` }, target = '/live/backups/';
      lines.push(homeLine(group, ui, { tone: grouped.some(row => kind(row) === 'bad') ? 'bad' : 'off', target,
        reason: grouped.slice(0, 2).map(row => esc(ui.name(row))).join('、') + (grouped.length > 2 ? '等' : ''),
        question: ui.link(target, '看备份 ›', 'b6-go'), problem: true }));
    }
    // 到点的那条按这会儿的钟撤下，“下一个”换到下一条（TASKCARD1209）。
    const upcomingAfter = Math.max(taskScheduleNow(options), Date.parse(options.liveNow) || 0);
    const canShowUpcoming = row => !homePrivate(row, options.viewer) && Date.parse(row.next_at) > upcomingAfter
      && !retries.some(retry => retry.id === row.id);
    const byNext = (a, b) => Date.parse(a.next_at) - Date.parse(b.next_at);
    const upcoming = items(card?.upcoming).filter(canShowUpcoming).sort(byNext);
    const listed = new Set(upcoming.map(row => row.id));
    const lastUpcoming = Math.max(upcomingAfter, ...upcoming.map(row => Date.parse(row.next_at)));
    const extra = items(card?.rows).length ? rows.filter(row => !listed.has(row.id) && canShowUpcoming(row) && Date.parse(row.next_at) >= lastUpcoming)
      .sort(byNext) : [];
    // 接下来做成浅绿小时刻表（本人 12-09 21:51 选 TASKCARD1209 B 加 A 的倒数）：第一格“下一个”占一整行带倒数，其余两列；
    // 跟第一格同一天的只写时分，那天的说法（今晚、明早）写在表头，别的天在格里带上。
    const plan = [...upcoming, ...extra], clockOf = row => homeClock(row.next_at, options).split(' ');
    const [planDay] = plan.length ? clockOf(plan[0]) : [''];
    const flexible = plan.map((row, i) => {
      const [day, at] = clockOf(row), name = esc(ui.name(row)), live = !i && !options.offline;
      const soon = i ? '' : `<em class="hc-soon"${live ? ` data-soon-at="${esc(row.next_at)}"` : ''}>下一个${live ? soonText(Date.parse(row.next_at) - upcomingAfter) : ''}</em>`;
      return { key: row.id, cls: `hc-upcoming${i ? '' : ' is-next'}`, html: `<span class="hc-at">${day === planDay ? '' : `<small>${esc(day)}</small> `}${esc(at)}</span>`
        + `<span class="hc-name" title="${name}">${ui.link(taskTarget(row), name)}${ui.nameTag(row, '即将运行的任务名')}</span>${soon}` };
    });
    const planHead = plan.length ? `<span class="hc-plan__title">接下来${planDay ? ` · ${esc(planDay)}` : ''}${priorNumber(old?.upcoming)}</span>` : '';
    const markTone = row => problems.has(row.id) ? kind(problems.get(row.id)) : homeTone(row, options.now, false);
    // 运行状态没到时，回包已有的名册时刻照写
    const rosterAt = shared?.roster_at ?? card?.roster_at, stateAt = shared?.state_at;
    const sampledAt = value => options.backup ? window.Live.stamp(value, true) : homeClock(value, options);
    const sampled = wrapPhrases([
      R.timed(rosterAt) && homeUnit(`任务名册截至 ${sampledAt(rosterAt)}`),
      R.timed(stateAt) && Date.parse(stateAt) !== Date.parse(rosterAt) && homeUnit(`运行状态截至 ${sampledAt(stateAt)}`),
    ]);
    return { tone: hasOrange ? 'owner' : running > 0 || total != null && !attention.length && !unknown ? 'ok' : 'off',
      lead: big + homeGrid(rows, markTone, taskTarget, '在用计划任务', ui), lines, flexible, planHead, footer: sampled };
  }
  // 卡头和各类状态可能分两批跨日到达。轮次齐全时，按卡头同一份完成清单分组。
  function homeRoundLabels(view, categories, runsDay, cardDay) {
    const separate = id => id === 'excerpt' || id === 'weekly-live';
    const totals = new Map();
    let complete = view.finished === 0 || view.runs?.length === view.finished;
    for (const run of view.finished ? view.runs || [] : []) {
      const id = run.category || new URLSearchParams((run.href || '').split('?')[1]).get('type');
      if (!id || !R.timed(runsDay) || dayStart(run.at) !== dayStart(runsDay)) complete = false;
      else totals.set(id, (totals.get(id) || 0) + 1);
    }
    const sum = categories.reduce((n, row) => n + (separate(row.id) ? 0 : row.finished_runs || 0), 0);
    const mismatch = view.finished != null && sum !== view.finished;
    const dated = R.timed(cardDay) && (!R.timed(runsDay) || dayStart(cardDay) !== dayStart(runsDay));
    return row => {
      const extra = separate(row.id);
      const grouped = !extra && complete;
      const n = grouped ? view.finished && totals.get(row.id) : row.finished_runs;
      if (!(n > 0)) return '';
      const date = dated ? U.date(cardDay) : mismatch ? '上次统计' : R.timed(cardDay) ? U.date(cardDay) : '分项统计';
      const scope = extra ? `${date} 另计 ` : !grouped && (dated || mismatch) ? `${date} ` : '';
      return `${scope}${n} 轮`;
    };
  }
  function homeAutomation(d, options, ui) {
    const priorNumber = priorReading(options);
    const { now, viewer, route, offline } = options, v = automationView(d);
    const card = d.card, fallback = [
      ...items(d.running).map(row => ({ ...row, id: row.category, state: 'running', activity: row.title || row.summary })),
      ...items(d.problems).map(row => ({ ...row, id: row.category, state: 'problem', question_ref: { href: automationHref(row) } })),
      ...(d.next?.title ? [{ name: d.next.title, id: 'next', href: d.next.href, state: 'waiting', next_at: d.next.at, waiting_for: d.next.wait }] : []),
      ...items(d.disabled).map(row => ({ ...row, state: 'off' })),
    ];
    const statusAt = [card?.source_at, card?.at, d.source_at, d.at, d.results_today?.at].find(R.timed);
    const runsDay = [d.results_today?.from, d.results_today?.at, statusAt].find(R.timed);
    const oldRuns = R.timed(runsDay) && dayStart(runsDay) < dayStart(now);
    const runsAt = oldRuns ? [d.results_today?.source_at, d.results_today?.at, statusAt, runsDay]
      .find(t => R.timed(t) && dayStart(t) === dayStart(runsDay)) : now;
    const oldStatus = R.timed(statusAt) && dayStart(statusAt) < dayStart(now);
    const byId = new Map(), issues = new Map(items(card?.problem_rows).map(row => [row.id, row]));
    for (const row of card?.categories || fallback) {
      const id = row.id || ui.text(row.title);
      if (!id || homePrivate(row, viewer)) continue;
      const name = id === 'message-review' ? R.categoryName(id, viewer) : row.name || R.categoryName(id, viewer) || row.title;
      if (name) byId.set(id, { ...byId.get(id), ...row, id, name });
    }
    const categories = [...byId.values()];
    const roundLabel = homeRoundLabels(v, categories, runsDay, card?.results_today?.from || statusAt);
    const next = categories.filter(row => Date.parse(row.next_at) > Date.parse(now) && !['off', 'paused'].includes(row.state))
      .sort((a, b) => Date.parse(a.next_at) - Date.parse(b.next_at))[0];
    const repairPlan = (row, clock) => row.id === 'auto-repair' && clock
      ? ({ pickup: `最早 ${timeInDay(row.next_at)} 可接`, review: `${clock} 再核`, retry: `${clock} 重试` }[row.next_kind] || `${clock}（没注明做什么）`) : '';
    const planned = next && dayStart(next.next_at) === dayStart(now) ? next : null;
    const points = v.runs?.filter(row => !homePrivate(row, viewer)).map(row => {
      const href = automationHref(row), category = row.category || new URLSearchParams(href.split('?')[1]).get('type');
      const name = ui.name(byId.get(category) || {}) || R.categoryName(category, viewer) || ui.text(row.title);
      const clock = timeInDay(row.at) + ':' + String(new Date(row.at).getUTCSeconds()).padStart(2, '0');
      return { at: row.at, kind: row.ok === false ? 'bad' : 'ok', href, name, clock,
        tip: [homeClock(row.at, options), row.ok === false ? '没做成' : '做成了', name].filter(Boolean).join(' · ') };
    });
    if (points && planned && !oldRuns) {
      const clock = homeClock(planned.next_at, options);
      points.push({ at: planned.next_at, kind: 'next', href: planned.href, tip: (repairPlan(planned, clock) || clock) + ' ' + ui.name(planned) });
    }
    const stamp = offline || oldRuns ? R.timed(runsAt) && U.date(runsAt) : '今天';
    const queryDay = stamp && stamp !== '今天' ? homeDay.format(new Date(runsAt)) : 'today';
    const old = d.results_today?.retained_fields || {};
    const title = homeTotal(v.finished, `${stamp || ''}跑完的轮`, R.listHref({ date: queryDay }), ui, priorNumber(old.finished_runs));
    const failed = `${v.finished == null ? '' : '其中 '}${v.failed} 轮没做成`;
    const fail = v.failed == null ? '' : `<p class="b6-fail">${v.failed > 0
      ? ui.link(R.listHref({ date: queryDay, status: 'incomplete' }), `${failed} ›`, 'b6-go') : failed}${priorNumber(old.failed_runs)}</p>`;
    let bar = '', timeline;
    if (points?.length) {
      timeline = width => title + fail + timebar(points, runsAt, route, `${stamp || ''}每一轮`, offline || oldRuns, width);
    } else if (points) {
      const when = offline || oldRuns || oldData(d) || oldData(d.results_today || {}) ? '当时' : '今天';
      const clock = next && timeInDay(next.next_at);
      const upcoming = next && ui.link(next.href, esc(repairPlan(next, clock) || `下一轮 ${clock}`) + (homeSafe(next.href) ? ' ›' : ''), 'b6-go');
      bar = emptyTimebar(wrapPhrases([`${when}还没有一轮跑完`, upcoming]));
    }
    const lines = [], waiting = [], waitingNames = [];
    const running = new Map(items(d.running).map(row => [row.category, row]));
    let orange = false, healthy = false;
    for (const base of categories) {
      const row = { ...base, ...issues.get(base.id), name: base.name };
      const active = base.state === 'running' || running.has(base.id);
      const problem = !(base.id === 'auto-repair' && active) && (issues.has(base.id) || base.state === 'problem');
      const tone = homeTone(active && !problem ? { ...row, state: 'running' } : row, now, problem);
      const idle = !problem && base.state === 'waiting';
      orange ||= tone === 'bad'; healthy ||= idle || ['ok', 'running'].includes(tone);
      const run = running.get(base.id);
      // 类目 headline 也可能属于另一件故障；在干的标题用当前运行自己的值。
      const headline = ui.text(run?.headline || run?.title || base.activity || (issues.has(base.id) ? '' : base.headline));
      const activity = base.id === 'auto-repair' ? homeShort(headline, 14) : headline.replace(/^正在/, '');
      const clock = homeUnit(homeClock(row.started_at || row.problem_at, options));
      const [unit, verb] = ({ excerpt: ['条', '摘成'], 'ai-commitments': ['件', '做成'] })[row.id] || [row.counts_as_round === true ? '轮' : '次', '做完'];
      const subject = problem && homeSubject(row, ui, viewer);
      const namedFailure = row.id === 'ai-commitments' && !(row.consecutive_failures >= 2) && subject;
      const failure = row.consecutive_failures >= 2 ? `连着 ${row.consecutive_failures} ${unit}没${verb}` :
        namedFailure ? [clock, `没做成：${esc(subject)}`].filter(Boolean).join(' ') :
          clock ? `${clock} 那${unit}没${verb}` : `有一${unit}没${verb}`;
      const counting = problem && (row.id === 'excerpt' ? '摘一句不计入上方轮数' :
        row.counts_as_round === false && '还没叫 AI，不算一轮');
      const due = homeClock(row.next_at, options, ['weekly-rules', 'weekly-laptop', 'weekly-mcp', 'weekly-live'].includes(row.id));
      const fact = problem ? failure
        : active ? `${offline || oldStatus ? '当时在干' : '在干'}${activity ? `：${U.labeledHtml(run || base, run?.headline ? 'headline' : run?.title ? 'title' : base.activity ? 'activity' : 'headline', '自动任务当前进展', viewer, esc(activity))}` : ''}`
          : tone === 'closed' ? base.state === 'paused' ? '暂停' : '关着' : tone === 'ok' ? '照常'
            : homeUnit(repairPlan(row, due) || due) || ui.field(row.waiting_for);
      // 说明先写题名再写原因，合成一段，首页最多两行、超出用省略号（样式见首页 .hc-say）；
      // 后面的“修好了，等验收 ›”“下一轮…”另起一段照常露出，全文点进详情看（M1216、M1263）。
      const say = problem ? [esc(namedFailure ? '' : subject || ''), U.labeledHtml(row, row.reason_short ? 'reason_short' : 'reason_long', '自动任务出错原因', viewer, esc(ui.reason(row)))].filter(Boolean).join('：') : '';
      const reason = say && `<span class="hc-say">${say}</span>`;
      const follow = problem ? homeFollowup(row, tone, 'automation', { ...options, statusAt }, ui, active) : '';
      const previous = problem && count(row.previous_version)
        ? `${offline ? '当时用' : '先用'}${homeUnit(`第 ${row.previous_version} 版`)}` : '';
      const restarted = problem && row.id === 'translator' && active && tone === 'bad';
      const next = restarted ? [`新一轮在跑${previous ? `<span class="hc-previous">，${previous}</span>` : ''}`] : [previous, follow];
      const label = roundLabel(base);
      const rounds = label ? `<span class="hc-rounds">${esc(label)}</span>` : '';
      const line = homeLine(row, ui, { tone, target: automationHref(row), fact, reason, next: [homeUnit(counting), ...next], rounds, colon: row.id !== 'excerpt' && !counting,
        question: problem && tone === 'bad' ? ui.ask(row) : '', problem });
      (idle ? waiting : lines).push(line);
      if (idle) waitingNames.push(ui.name(row));
    }
    const week = v.week || {}, split = count(week.repo_cleanup);
    const done = [count(week.repaired) && `${split ? '修好故障' : '未分类'} ${week.repaired} 件` + priorNumber(week.retained_fields?.repaired),
      split && `整理仓库 ${week.repo_cleanup} 件` + priorNumber(week.retained_fields?.repo_cleanup)].filter(Boolean);
    const footer = wrapPhrases([`${stamp || ''} AI ${esc(v.aiTime)}${priorNumber(old.ai_seconds)}`,
      done.length && ui.link('/live/automation/?type=auto-repair', `近 7 天${done.join('，')}&nbsp;›`, 'b6-go b6-go--wrap')]);
    return { tone: orange ? 'owner' : healthy ? 'ok' : 'off', lead: title + fail + bar, timeline, lines, flexible: waiting, waitingNames, footer };
  }
  function homeCard(id, data, options) {
    const ui = homeMarkup(options), card = { backups: homeBackups, tasks: homeTasks, automation: homeAutomation }[id](data || {}, options, ui);
    card.head = cardTitle(homeNames[id], options.href, options.offline ? 'off' : card.tone, '');
    return card;
  }


  function render(id, data, options) {
    const { viewer, route, href, offline, now } = options;
    if (data == null && MISSING[id]) {
      const name = MISSING[id], say = offline ? U.offlineCardText() : options.failed ? U.waitMissingHtml(options.nextAt, `${name}这次没读到`, true) : U.waitCell(U.waitWord, name);
      return { tone: 'off', head: cardTitle(name, href, 'off', '') + `<br><span class="row__sub">${say}</span>`, body: '' };
    }
    const own = viewer === 'owner' ? '你' : '本人', field = (v, name) => U.fieldHtml(v, { name, kind: viewer });
    const link = (path, text) => typeof path === 'string' && path.startsWith('/live/')
      ? `<a href="${esc(route(path))}">${text}</a>` : text;
    // 能点过去的绿字（“第 2 轮 ›”“已交自动修理 ›”）；地址不在站内就只写字、不带箭头
    const go = (path, text) => typeof path === 'string' && path.startsWith('/live/')
      ? `<a class="b6-go" href="${esc(route(path))}">${text} ›</a>` : text;
    // 字长的绿链接（事项标题）：允许在词和词之间换行，免得窄卡里被截掉；“›”跟住末尾的词，句末的“。”不跟在“›”前面
    const goWrap = (path, text) => typeof path === 'string' && path.startsWith('/live/')
      ? `<a class="b6-go b6-go--wrap" href="${esc(route(path))}">${U.withChevron(text.replace(/。((?:<\/[a-z]+>)*)$/, '$1'), true)}</a>` : text;
    const attention = path => typeof path === 'string' && /^\/live\/(?:items?\/|[?#])/.test(path);
    const d = data || {};
    const miss = reason => offline ? U.offlineCardText() : U.waitMissingHtml(options.nextAt, reason, d.read_error || options.failed);
    if (id === 'agents') {
      const v = agentsView(d, { now, offline }), reading = v.historical ? atThen(v.workAt) : '今天';
      const need = row => !offline && row.status === 'owner' && attention(row.href);
      const repair = v.rows.filter(row => ['repair', 'owner'].includes(row.status) && !need(row));
      const ok = v.rows.filter(row => row.status === 'ok').length;
      const tone = offline ? 'off' : v.rows.some(need) ? 'owner' : repair.length ? 'repair' : ok === 3 ? 'ok' : 'off';
      // 标题右边写今天几号（本人 11-24 02:45 选 A，照 v3）；要本人看时照旧在标题后面写“要你看 ›”
      const status = tone === 'owner' ? link(v.rows.find(need).href, `要${own}看 ›`) : '';
      // 和智能体页一样，钩子运行出错不计作设置差异。
      const chip = row => {
        if (need(row)) return `<a class="b6-chip" data-kind="owner" href="${esc(route(row.href))}">要${own}看 ›</a>`;
        if (row.status === 'ok') return '<span class="b6-chip" data-kind="ok">照规矩</span>';
        if (['repair', 'owner'].includes(row.status)) {
          const hooks = row.issues.filter(i => i.kind === 'hook' || i.category === 'hook' || /钩子/.test(U.fieldText(i.text, viewer))).length;
          const n = row.issues.length - hooks;
          const gap = [n && `差 ${n} 处`, hooks && `${hooks} 条钩子出错`].filter(Boolean).join('、');
          if (!row.fixing) return gap ? `<span class="b6-chip" data-kind="off">${gap}</span>` : '';
          const text = `在修${row.round ? ` 第 ${row.round} 轮` : ''}`;
          return row.fixHref ? `<a class="b6-chip" data-kind="repair" href="${esc(route(row.fixHref))}">${wrapPhrases([gap, U.withChevron(text)])}</a>` : `<span class="b6-chip" data-kind="repair">${wrapPhrases([gap, text])}</span>`;
        }
        return `<span class="b6-chip" data-kind="off">${row.status === 'ignored' ? `${own}定了不管` : '没数据'}</span>`;
      };
      // 几小时：跟智能体页选“今天”写的一样；后台没给（缺数）是 null
      const hours = s => s && s.total != null ? workHours(s) : null;
      // 后台明确给了 0、也没登记开工才是“还没开工”；后台没给的是缺数，写“工时统计暂缺”，不当没开工（M839）
      const noWork = t => !t.work.partial && t.work.total === 0 && t.starts === 0;
      const totalHours = hours(v.work);
      const lowerBound = v.lack.length || v.work.partial;
      const sumText = lowerBound && !v.work.display ? (v.work.total ? `三家叠加干了 至少 ${v.work.total} 分钟` : '三家工时计时不全')
        : `三家叠加干了 ${lowerBound ? '<small>至少</small> ' : ''}<em>${esc(totalHours)}</em> 小时`;
      // 有一类没读到时，大数前面标灰色“至少”，大字下面一句写明这个数只算了读到的、缺哪几类、什么时候补上，免得读成全天的数；
      // 说法跟智能体页“干了多少”那句一样，只是开头用“这个数”（卡上只有一个大数）。平均同时几个在干这句也照智能体页先不写（M728、M1340）
      const lack = v.lack.length > 0, what = `三家的${v.lack.join('、')}`;
      const reason = d.today?.activity?.gap;
      const lackNote = lack ? `这个数只算了${offline ? '当时' : ''}读到的；${offline ? `${esc(what)}没读到：${esc(U.offlineCardText())}` : miss(`${what}没读到`)}` : '';
      const reasonNote = reason ? esc(`没算全，因为 ${reason}${/[。.]\s*$/.test(reason) ? '' : '。'}`) : '';
      const existingNote = `${lackNote}${lackNote && reasonNote && !lackNote.endsWith('。') ? '。' : ''}${reasonNote}`;
      const gapNote = existingNote || v.timingNote ? `<p class="b6-muted">${existingNote}${existingNote && v.timingNote && !existingNote.endsWith('。') ? '。' : ''}${esc(v.timingNote)}</p>` : '';
      // 回包里的版号是采集时的比较依据。规则页展示网站另行发布的正文。
      const ruleVersion = typeof d.rule_version === 'string' && /^E[1-9]\d*$/.test(d.rule_version) ? esc(d.rule_version) : '';
      const ruleAt = R.timed(d.at) ? timeInDay(d.at) : '';
      const ruleSample = wrapPhrases([
        ruleVersion && ruleAt && `<span class="b6-rule-part">三家开场读的规矩 ${ruleVersion}</span>`,
        ruleVersion && ruleAt && `<span class="b6-rule-part">${esc(ruleAt)} 读到</span>`,
        { html: '<a class="b6-go b6-rule-part" href="/rules/">规则页 ›</a>', separator: false },
      ]);
      const opening = options.openingHref || OPENING;
      const openingLink = homeSafe(opening) ? `<a class="b6-go" href="${esc(route(opening))}">${wrapPhrases(['开场页', U.withChevron('三家')])}</a>` : wrapPhrases(['开场页', '三家']);
      const saidText = (n, verb) => count(n)
        ? link('/live/agents/#talk', U.withChevron(`${own}${verb} ${num(n)} 句`)) : miss(`${own}说的句数没读到`);
      const work = row => {
        const t = row.today;
        if (!t) return `<span class="b6-host__work">${miss(`${row.name}的工时没读到`)}</span>`;
        if (noWork(t)) return `<span class="b6-host__work"><a href="${esc(route(row.workHref))}">${wrapPhrases([`${v.historical ? '当时' : '今天'}还没开工${t.last ? '' : ' ›'}`, t.last && `上次 ${esc(U.date(t.last))} ›`])}</a>${count(t.said) && t.said > 0 ? `&emsp;${saidText(t.said, '说')}` : ''}</span>`;
        // “开工 N 件”是报了估时登记开工的件数，跟前面实际在干的小时数不是一回事（Codex 26 小时、开工 0 件），本人 11-26 04:27 选 A 去掉
        const shown = hours(t.work);
        const amount = t.work.partial && shown != null && !t.work.display ? (t.work.total ? `至少 ${t.work.total} 分钟` : '计时不全') : `${t.work.partial ? '至少 ' : ''}${shown} 小时`;
        return `<span class="b6-host__work"><a href="${esc(route(row.workHref))}">${U.withChevron(shown == null ? miss(`${row.name}的工时没读到`) : esc(amount))}</a>&emsp;${saidText(t.said, '说')}</span>`;
      };
      const saidAll = saidText(v.said, '说了');
      // 平均同时几个在干：不到 10 写一位小数
      const together = x => x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
      // 每家那一行下面的时间带：每一刻钟一根小柱，下面深色是对话和帮手、上面浅色是自动任务，总高是两样加起来；绿竖线只画在带子里，到名字那行断开。
      // 带子点了跟这一行的小时数去同一处（智能体页“三家干了多少”，选好今天、只亮这一家）
      const b = v.band;
      const emptyBand = b?.any && !v.historical && !oldData(d) && v.rows.every(row =>
        b.hosts[row.id]?.length && b.hosts[row.id].every(([talk, auto]) => !talk && !auto));
      const showBand = b?.any && !emptyBand;
      const clock = i => i >= SLOTS ? '24:00' : U.time(new Date(b.start + i * SLOT_MIN * 60000).toISOString());
      const mins = m => m >= 1 ? `${Math.round(m)} 分钟` : '不到 1 分钟';
      // 三家都没给时不在每家下面各写一遍，只在三家下面写一行（见 axis）
      const band = row => {
        if (!showBand) return '';
        const slots = b.hosts[row.id];
        if (!slots) return `<span class="b6-band b6-band--gap">${miss(`${row.name}的工时时间带没读到`)}</span>`;
        const bars = slots.map(([talk, auto], i) => {
          const sum = talk + auto;
          if (!sum) return '';
          const tip = [`${clock(i)}–${clock(i + 1)}`, talk && `对话和帮手 ${mins(talk)}`, auto && `自动任务 ${mins(auto)}`].filter(Boolean).join(' · ');
          return `<i style="left:${(i / SLOTS * 100).toFixed(3)}%;height:${(Math.sqrt(sum / b.top) * 100).toFixed(1)}%;--talk:${(talk / sum * 100).toFixed(1)}%" title="${esc(tip)}"></i>`;
        }).join('');
        return `<a class="b6-band" href="${esc(route(row.workHref))}" aria-label="${esc(`${row.name} ${v.historical ? '当时' : '今天'}几点在干`)}">`
          + `<span class="b6-band__bars" style="--end:${b.end.toFixed(2)}%">${bars}</span><i class="b6-band__now" style="left:${b.line.toFixed(2)}%"></i></a>`;
      };
      // 三条带子下面一行刻度（跟带子同宽、两端对齐），竖线接下来、底下写“现在 HH:MM”；竖线贴着刻度字时只画到刻度线，不穿过字。图例在刻度下面靠右
      const near = b && [[0, 4.5], [25, 2], [50, 2], [75, 2], [100, 5]].some(([p, w]) => Math.abs(b.line - p) < w);
      const axis = showBand ? `<div class="b6-band-axis" aria-hidden="true">${[[0, '0 点'], [25, '6'], [50, '12'], [75, '18'], [100, '24 点']]
        .map(([p, text]) => `<span style="left:${p}%">${text}</span>`).join('')}<i class="b6-band-axis__now" style="left:${b.line.toFixed(2)}%"${near ? ' data-short' : ''}></i>`
        + `<small style="left:${b.line.toFixed(2)}%;translate:-${b.line.toFixed(2)}% 0">${esc(b.label)}</small></div>`
        + '<p class="b6-band-legend"><span><i></i>深色＝对话和帮手</span><span><i data-kind="auto"></i>浅色＝自动任务</span></p>'
        : b && !emptyBand ? `<p class="b6-band-none">${miss('三家的工时时间带没读到')}</p>` : '';
      return { tone, head: cardTitle('智能体', href, tone, status) + `<span class="b6-date">${esc(v.date)}</span>`, body:
        // 后台这一块没给今天的数（today 为空）：不画“··”免得像还在加载，写明没送到、最近一次是几点读到的（主持 11-24 06:12）
        (v.noToday ? `<div class="b6-big"><strong>${offline ? '当时的工时没有记录' : miss('今天的数还没送到')}</strong>${v.at ? `<span class="b6-big__aside">最近一次记录于 ${esc(v.at)}</span>` : ''}</div>`
          // 今天的数来了、工时统计（activity）这一块没到：写缺数那句，不写“0 小时”，话照智能体页（M728）
          : v.noActivity ? `<div class="b6-big"><strong>${miss('工时统计没读到')}</strong><span class="b6-big__aside">${saidAll}</span></div>`
          // 这句点进智能体页“三家干了多少”那块（#hours），时间直接选“今天”和这里对得上（?hours=today），不预先选哪一家（M738）
          // 小时数是叠加的（同时在干的分别算），写明“叠加”，旁边小字“平均同时 N 个在干”，一天过 24 小时也看得懂（主控 11-26 03:50 点名）
          : `<div class="b6-big"><strong><a href="${esc(route(v.workHref))}">${v.historical ? homeUnit(reading) + ' ' : '今天'}${totalHours == null ? U.withChevron(miss('三家工时统计没读到')) : U.withChevron(sumText)}</a></strong><span class="b6-big__aside">${wrapPhrases([!lowerBound && v.together && `平均同时 ${esc(together(v.together))} 个在干`, saidAll])}</span></div>${gapNote}`) + `
        <ul class="b6-hosts${showBand ? ' b6-hosts--band' : ''}">${v.rows.map(row => `<li class="b6-host" style="--host:${row.color}"><a class="b6-host__name" href="${esc(route(row.workHref))}"><i aria-hidden="true"></i>${esc(row.name)}</a>${chip(row)}${work(row)}${band(row)}</li>`).join('')}</ul>${axis}
        <p class="b6-foot b6-foot--split"><span>${ruleSample}</span>${openingLink}<a class="b6-go" href="${esc(route(HOOKS))}">钩子 ›</a></p>` };
    }

    // AI 自动任务账本卡（照“首页账本卡-v1”，本人 11-26 01:04 批照图施工）：欠着几件（大字）、放着几件 ›；今天要看的时间条；
    // 今天要看的前 3 件；底行写今天要看、近 7 天了结的件数。原卡的“新账起进”“跟得最久”图上没有，照图去掉（页面说明·账本 第一节 6）。
    const dueAt = [d.new_ledger?.as_of, d.source_at, d.at].find(R.timed);
    const historical = offline || (dueAt && dayStart(dueAt) < dayStart(now));
    const ledgerNow = historical && dueAt || now;
    const v = ledgerView(d, { viewer }), c = ledgerCard(d, { now: ledgerNow });
    const tone = d.repair && !offline ? 'repair' : !v.pending && (count(c.owed) || count(c.parked)) && !offline ? 'ok' : 'off';
    const head = cardTitle('AI 自动任务账本', href, tone, '');
    if (v.pending) return { tone, head, body: `<div class="b6-big"><strong>${U.waitLine(U.waitWord, '新账')}</strong></div><p class="b6-muted">新账从正式生效那一刻起算，算好了这里写欠着几件、放着几件。</p>` };
    const dueLabel = historical ? `${homeUnit(atThen(dueAt))} 要看` : '今天要看';
    const emptyBar = !historical && !oldData(d) && !c.today.length;
    const dueTotal = c.due == null ? miss(`${dueLabel}的件数没读到`)
      : emptyBar && c.due === 0 ? '' : `<a href="${esc(route(c.dueHref))}">${dueLabel} <b>${esc(c.due)}</b> 件</a>`;
    const week = d.outcomes7 || d.counts?.outcomes7;
    const breakdown = count(week?.repo_cleanup) && count(week.fixed)
      ? ['近 168 小时每件只算最后一次结果', `整理仓库 ${num(week.repo_cleanup)} 次，办成其他事 ${num(week.fixed)} 次`, '与了结件数不相加'] : [];
    const foot = `<p class="b6-foot b6-lg-foot">${wrapPhrases([dueTotal, go(c.closedHref, c.closed == null ? miss('近 7 天了结的件数没读到') : `近 7 个自然日了结 <b>${num(c.closed)}</b> 件（含未办成）`), ...breakdown])}</p>`;
    if (c.owed === 0 && c.parked === 0) return { tone, head, body: `<p class="b6-empty">AI 暂无待跟事项</p>${foot}` };
    const clock = x => timeInDay(x);
    const top = `<div class="b6-lg"><a class="b6-lg__owed" href="${esc(route(c.owedHref))}">${c.owed == null ? miss('欠着的件数没读到') : `欠着 <em>${num(c.owed)}</em> 件`}</a><i class="b6-lg__sep" aria-hidden="true"></i>`
      + `<a class="b6-lg__parked" href="${esc(route(c.parkedHref))}">${c.parked == null ? miss('放着的件数没读到') : `放着 <b>${num(c.parked)}</b> 件`}<span class="b6-lg__chev">›</span></a></div>`;
    const dueStatus = r => c.late(r) ? `过了原定 ${clock(r.next_at)} 还没核` : `${clock(r.next_at)} 看`;
    const noDue = wrapPhrases([`${historical ? '当时' : '今天'}没有要看的`, c.after && go(c.after.href, `下一件 ${esc(time(c.after.next_at))}`)]);
    if (emptyBar) return { tone, head, body: publicHtml(`${top}${emptyTimebar(noDue)}${foot}`, viewer) };
    // 这件对外换了说法的，标题后面挂“对外换了说法”（两版都挂，M930；本人版访客看不到的另挂“访客看不到”）
    const titleTag = r => { const t = U.visitorLabel(r, ['$', 'title', 'plain_title'], '这件事的说法', viewer); return t ? ` ${t}` : ''; };
    const keepWords = html => html.replace(/(<[^>]+>)|处理|证据|事务/g, (word, tag) => tag || `<span class="live-unit">${word}</span>`);
    const dueItem = r => `<div class="b6-lg-item">${dot(c.late(r) ? 'late' : 'ok')}<p>${goWrap(r.href, keepWords(U.fieldHtml(r.title, { name: '事项标题', kind: viewer, tag: !titleTag(r) })))}${titleTag(r)}</p>`
      + `<small class="b6-muted">${esc(dueStatus(r))}</small></div>`;
    const list = c.today.length ? c.today.slice(0, 3).map(dueItem).join('')
      : `<p class="b6-muted b6-lg-none">${noDue}</p>`;
    const points = c.today.map(r => {
      const name = U.fieldText(r.title, viewer), tag = titleTag(r);
      const seconds = new Date(r.next_at).getUTCSeconds();
      return { at: r.next_at, kind: c.late(r) ? 'late' : 'next', href: r.href, name,
        clock: clock(r.next_at) + (seconds ? ':' + String(seconds).padStart(2, '0') : ''),
        title: U.fieldHtml(r.title, { name: '事项标题', kind: viewer, tag: !tag }) + tag, tip: `${name} · ${dueStatus(r)}` };
    });
    const timeline = width => {
      const bar = timebar(points, ledgerNow, route, historical ? '当时要看的' : '今天要看的', historical, width, true);
      return publicHtml(`${top}${bar}<div class="b6-lg-list">${list}</div>${foot}`, viewer);
    };
    return { tone, head, timeline };
  }
  // AI 对话卡和 AI 对话页顶上那一行“后台另有 N 个在跑 ›”：数自动任务这会儿在跑的轮数（AI 对话不列后台的对话，本人定的）。
  function backgroundRunning(automation) {
    const d = automation && typeof automation === 'object' ? automation : null;
    if (!d) return null;
    const n = Number.isInteger(d.running_total) ? d.running_total : Array.isArray(d.running) ? d.running.length : null;
    return n == null ? null : { n, href: R.listHref() };
  }
  window.LiveBatchHome = { render, homeCard, paintTimeline, backgroundRunning, wrapPhrases, soonText };
})();
