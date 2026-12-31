// 实况智能体页。两版共用 /computer-access/live/v1/agents，工期按允许范围算准。
(() => {
  'use strict';
  const T = window.LiveTape, U = window.LiveUI, { esc } = U;
  const { HOSTS, list, known, int, pct, dec, hours, ms, link, field, when, big } = T;
  const STATIONS = [
    ['start', '开场与接续'], ['message', '收到消息'], ['pre-tool', '动工具前'], ['post-tool', '动工具后'], ['compact', '压缩前'],
    ['helper', '派帮手时'], ['stop', '收工'], ['idle', '空等'], ['error', '出错停下'], ['push', '推手机'], ['other', '其他'],
  ];
  const STATION_OF = { SessionStart: 'start', Rules: 'start', PostCompactRewake: 'start', UserPromptSubmit: 'message', PreInvocation: 'message',
    PreToolUse: 'pre-tool', PermissionRequest: 'pre-tool', AutoReview: 'pre-tool', PostToolUse: 'post-tool', PreCompact: 'compact',
    SubagentStart: 'helper', SubagentStop: 'helper', Stop: 'stop', Notify: 'stop', Keepalive: 'idle', StopFailure: 'error', FailureRetry: 'error' };
  // 在用的钩子不在表格下面再列一遍：在用几条写进表格上方三家那一行，每条点表格格子看（M1620）
  const HOOK_GROUPS = [['disabled', '停用'], ['unconfirmed', '还不能确认是否生效'], ['passive', '不记录运行次数的钩子']];
  const REASONS = [['larger_orders', '单子比想的大'], ['rework', '返工'], ['missed_follow_up', '漏想的后续活'], ['long_tests', '长测试'], ['scope_added', '中途加需求']];
  const SIZES = [['small', '小单'], ['medium', '中单'], ['large', '大单']];

  // 三块各自选时段，打开时都选全部。
  let state, viewer = 'public', expanded = null, period = 'all', estPeriod = 'all', hookPeriod = 'all';
  // 家别筛选全页共用，普通打开默认全部；仅状态卡「今日实干」深链（#hours 且 ?only=1&family=）直筛对应家，保留既有 ?family=#hours 三家都在的高亮入口。
  const validHost = id => HOSTS.some(h => h.id === id) ? id : null;
  const urlHost = () => {
    if (location.hash !== '#hours') return null;
    const p = new URLSearchParams(location.search);
    return p.get('only') === '1' ? validHost(String(p.get('family') || p.get('host') || '').toLowerCase()) : null;
  };
  const returning = performance.getEntriesByType('navigation')[0]?.type === 'back_forward' && history.state?.agentsView;
  let only = returning ? validHost(returning.only) : urlHost();
  if (returning) window.AgentsHours?.setPeriod?.(returning.period);
  const modelsOpen = new Set();  // 哪几家的型号清单展开了全部
  const drawn = new Set();       // 图只在第一次出现时描线、长柱
  const cellsBefore = new Map(); // 每格按当前钩子集合保留各时段最近一次有时刻的读数
  const F = (v, name) => field(v, viewer, name);
  const keep = html => `<span class="ag-keep">${html}</span>`;
  const estimateWords = html => html.replace(/<[^>]*>|(?:[\d,]+ )件|全按中等|基础工时|没算进来/gu, part => part.startsWith('<') ? part : keep(part));
  const keepWords = html => window.LiveBoardWrap.html(html);
  const shown = () => only ? HOSTS.filter(h => h.id === only) : HOSTS;
  const dim = id => only && id !== only ? ' ag-dim' : '';   // 只看一家时，别家的卡、行、列变淡
  const dimAttr = id => only && id !== only ? ' class="ag-dim"' : '';
  // 公用读数由顶栏或页头报一次，只有同一批的时刻才拿来比；独立读数照写自己的截至。
  const asof = (at, ...covered) => {
    const stamp = T.stamp(at);
    return stamp == null || covered.some(value => T.stamp(value) === stamp) ? '' : `截至 ${when(at)}`;
  };
  const RULE_CHECK = '开场先读的规矩';
  const ruleHint = '每次采样时，拿三家开场要读的规矩文件跟本机现用的那版比一次，看是不是同一版。';
  const ruleMismatch = `${RULE_CHECK} · 没比对上`;
  const rulePart = text => `<span class="ag-rule-part">${text}</span>`;
  const ruleVersion = value => typeof value === 'string' && /^E[1-9]\d*$/.test(value) ? value : '';
  // 版本没读到：卡头写短的，设置表那格照页顶写什么时候补上（M1340）
  function ruleStatus(entry, unread = gone('版本'), header = false) {
    const version = ruleVersion(entry?.version);
    if (entry?.current === false) {
      const hint = version ? ` title="采样时拿这家开场读的文件跟本机现用的 ${version} 比，对不上。这家实际读的是哪版，这里看不出。"` : '';
      return `<span class="ag-rule-mismatch"${hint}>没比对上</span>`;
    }
    return entry?.current === true && version ? `${header ? `${rulePart(version)} <wbr>${T.lineDot}` : `${rulePart(`${version} · `)}<wbr>`}${rulePart('跟本机现用的一致')}` : unread;
  }
  // 页顶那一排：全部｜Claude｜Codex｜Antigravity，和本页切时段的按钮同一种样子，一眼看得出能点
  const picker = () => `<div class="tp-seg ag-pick" role="group" aria-label="看哪一家"><button type="button" data-only="all" aria-pressed="${!only}">全部</button>${HOSTS.map(h =>
    `<button type="button" data-only="${h.id}" style="--host:${h.color}" aria-pressed="${only === h.id}"><i class="tp-swatch"></i>${h.name}</button>`).join('')}</div>`;
  // 各块的图例：全部 + 三家，点一家整页只看它，再点一次或点“全部”回到三家
  const chips = (hint = true) => `<p class="ag-mlegend"><span class="ag-mchips"><button type="button" class="ag-chip ag-chip--all${only ? '' : ' is-on'}" data-only="all" aria-pressed="${!only}">全部</button>${HOSTS.map(h =>
    `<button type="button" class="ag-chip${only === h.id ? ' is-on' : only ? ' is-off' : ''}" data-pick="${h.id}" aria-pressed="${only === h.id}" style="--host:${h.color}"><i class="tp-swatch"></i>${h.name}</button>`).join('')}</span>
    ${hint ? `<span class="ag-mhint">${only ? `整页只看 ${HOSTS.find(h => h.id === only).name}，按它自己的数画 · 再点一次或点“全部”回到三家` : '点一家，整页只看它'}</span>` : ''}</p>`;
  const hostData = (d, h) => d.hosts?.[h.name] || {};
  const inventory = d => Array.isArray(d.hook_inventory) ? d.hook_inventory : null;
  const hostHooks = (d, h) => inventory(d)?.filter(hook => hook.host === h.name);
  const stationOf = hook => STATION_OF[hook.key?.split(':')[0]] || 'other';
  const compactStamp = x => x?.compact_stale_at ? `<small>这是 ${esc(when(x.compact_stale_at))} 读到的</small>` : '';
  const medianNote = '按压缩前最后一次模型调用的用量估算，含缓存，不是固定触发线。';
  function compactReadout(config, host) {
    if (host === 'antigravity' && known(config?.compact_median_tokens))
      return F(config.compact) + medianNote;
    const limit = config?.compact_tokens;
    if (config?.compact_tokens_basis === 'configured_estimate' || !Number.isSafeInteger(limit) || limit <= 0) {
      const value = F(config?.compact);
      if (host === 'antigravity' && /^(Antigravity 不记这个数|查不到)：本机只存压缩/u.test(value)) {
        return '这家不记这个数：本机只存压缩后的摘要，不存压缩那一刻装了多少 token。';
      }
      return value || keepWords(gone('压缩线'));
    }
    const count = limit % 10000 === 0 ? `${int(limit / 10000)} 万` : `${int(limit)} `;
    const scope = config.compact_scope === 'total' ? '总' : config.compact_scope === 'body_after_prefix' ? '新增' : '';
    return `${keep(`${count}${scope} token 就压缩`)} ${compactStamp(config)}`;
  }
  const firstTime = id => { const fresh = !drawn.has(id); drawn.add(id); return fresh; };

  function checks(d, h) {
    const x = hostData(d, h), rows = [];
    const add = (ok, good, bad, extra = {}) => rows.push({ ok, text: ok === false ? bad : good, ...extra });
    const entry = x.entry || {};
    // name、read：判不出时写哪一项、是读数里根本没有（没读到），还是读到了却看不出照不照规矩（待核实）
    add(entry.current ?? null, RULE_CHECK, ruleMismatch, { name: RULE_CHECK, read: x.entry != null });
    if (h.id !== 'antigravity') {
      const off = x.memory === false && Object.values(x.memory_options || {}).every(v => v !== true);
      add(x.memory === true ? false : x.memory === false ? off : null, '自带记忆关着', '自带记忆开着，和规矩不一样', { name: '自带记忆', read: x.memory != null });
    }
    const eager = typeof x.approval === 'string' && /EAGER/.test(x.approval);
    add(x.waits_for_owner === false || eager ? true : x.waits_for_owner === true ? false : null, '动手前不停下等批准', '动手前会停下等批准，和规矩不一样',
      { name: '动手前等不等批准', read: x.waits_for_owner != null || x.approval != null });
    const open = rows.filter(r => r.ok == null);
    return { pass: rows.filter(r => r.ok === true).length, fail: rows.filter(r => r.ok === false), unknown: open.length, total: rows.length,
      unread: open.filter(r => !r.read), pending: open.filter(r => r.read) };
  }
  // 按工时的北京自然日标注。昨天的截止是次日零点，不能当作统计日。
  function workDates(d) {
    const t = d.work_stats?.today, a = t?.activity, p = a?.periods?.today || a, y = a?.periods?.yesterday;
    const now = T.dayKey(window.Live?.clock?.() ?? new Date().toISOString());
    const previous = date => Number.isFinite(Date.parse(date)) ? T.dayKey(new Date(Date.parse(date) - 86400000).toISOString()) : '';
    const label = (date, target) => /^\d{4}-\d\d-\d\d$/.test(date) && date !== target ? (date.slice(0, 4) === now.slice(0, 4) ? date.slice(5) : date) : '';
    const day = p?.date || T.dayKey(p?.window_start) || t?.date || T.dayKey(p?.as_of || a?.as_of || t?.as_of || d.work_stats?.as_of || d.at);
    const before = y?.date || T.dayKey(y?.window_start) || previous(T.dayKey(y?.as_of) || day);
    return { today: label(day, now), yesterday: label(before, previous(now)) };
  }
  function scoreCard(d, h, dates) {
    const c = checks(d, h), x = hostData(d, h), health = list(d.health?.providers).find(p => p.id === h.id) || {};
    const issues = list(health.issues);
    const owner = health.status === 'owner', ignored = health.status === 'ignored', failed = issues.length || c.fail.length;
    const tone = failed ? (owner ? 'owner' : 'repair') : c.unknown ? 'off' : 'ok';
    const ringTone = c.fail.length ? (owner ? 'owner' : 'repair') : c.unknown ? 'off' : 'ok';
    const issueText = i => {
      const text = F(i.text);
      return text === `${h.name} 开场读到的规矩不是当前版` ? ruleMismatch : text;
    };
    const hookIssues = issues.filter(i => i.kind === 'hook' || i.category === 'hook' || /钩子/.test(issueText(i))).length;
    const allHookIssues = issues.length > 0 && hookIssues === issues.length;
    const issueSummary = !issues.length ? ''
      : allHookIssues ? `${int(issues.length)} 条钩子出错`
      : hookIssues > 0 ? `${int(hookIssues)} 条钩子出错、${int(issues.length - hookIssues)} 处异常`
      : `${int(issues.length)} 处异常`;
    const settingsOk = !c.fail.length && !c.unknown;
    const word = owner ? `要${T.you(viewer)}看`
      : settingsOk && issues.length ? keep(allHookIssues ? '钩子出错' : '运行异常')
      : failed ? keep(`差 ${failed} 处`)
      : c.unknown ? `${keep(`${c.unknown} 项设置`)}${keep(c.pending.length ? '待核实' : '没读到')}` : '全对上';
    // 一项都没核上时不写“0 项照规矩”、圆环不画 0/N；卡底写是哪几项、为什么、什么时候补上（M1340）
    const none = !c.pass && !c.fail.length && c.unknown, names = rows => rows.map(r => keep(r.name)).join('、');
    const later = `：${keepWords(gone(''))}。`;
    const open = [c.unread.length && `${names(c.unread)}${later}`, c.pending.length && `${names(c.pending)}${keepWords('读到了，还看不出照不照规矩。')}`].filter(Boolean).join('');
    const statusText = html => (h.id === 'codex' && !html.includes('<') ? html.replace(/\bPlugin\w+:[\w-]+@[\w-]+|钩子说明|钩子，?|说明|它是干什么的/g,
      word => word.startsWith('Plugin') ? `<span class="ag-truncate" title="${word}">${word}</span>` : `<span class="ag-status-word">${word}</span>`) : html).replace(/(^Codex |」)装着/, '$1' + keep('装着'));
    const fixer = i => F(i.handler_text, '谁在修') || (i.handler ? `${F(i.handler, '谁在修')}${i.repairing === false ? '' : '在修'}` : '');
    const fixText = i => [fixer(i), known(i.round) && keep(`第 ${int(i.round)} 轮`)].filter(Boolean).join(' · ');
    const fixLink = (i, html) => html && T.path(i.href) ? `<a href="${esc(T.path(i.href))}">${html} ›</a>` : html;
    const list1 = issues.length ? issues.map(i => `<li><span class="tp-dot" data-tone="${owner ? 'owner' : 'repair'}"></span><span>${keepWords(statusText(issueText(i)))}${issues.length > 1 && fixText(i)
        ? `<small>${fixLink(i, fixText(i))}</small>` : ''}</span></li>`).join('')
      : c.fail.map(r => `<li><span class="tp-dot" data-tone="repair"></span><span>${r.href ? `<a href="${esc(r.href)}">${keepWords(statusText(esc(r.text)))}</a>` : keepWords(esc(r.text))}</span></li>`).join('');
    const lead = issues.find(i => fixer(i)) || issues.find(i => known(i.round));
    const fix = !owner && lead ? `<p class="ag-fix">${fixLink(lead, fixText(lead))}</p>` : '';
    const hooks = hostHooks(d, h);
    const today = window.AgentsHours?.today?.(d, h.id);
    const todayVal = !today || today.state === 'missing' ? `<span class="tp-fog">${state?.offline ? '没存下来' : '没读到'}</span>`
      : today.state === 'unread' ? '<span class="tp-fog">没读到</span>'
      : today.state === 'empty' ? '<span class="tp-fog">没记录</span>'
      : `${today.least ? `<small>${today.tiny ? '已计' : '至少'}</small>` : ''}<b>${esc(today.text)}</b><small>小时</small>`;
    const todayHref = T.path(`/live/agents/?hours=today&family=${h.id}&only=1#hours`);
    const summaryText = none ? `${keep('照不照规矩')}${keep('还看不出')}`
      : c.unknown || c.fail.length ? `${keep(`${c.total} 项${!owner && !failed && c.unknown ? '' : '设置'}里`)} ${keep(`${c.pass} 项照规矩`)}${issueSummary ? ` · ${keep(issueSummary)}` : ''}`
      : `${keep(`${c.total} 项设置照规矩`)}${issueSummary ? ` · ${keep(issueSummary)}` : ''}`;
    return `<article class="ag-score tp-flashable${dim(h.id)}" data-host="${h.id}">
      <header><span>${h.name}</span><small>${ruleStatus(x.entry, undefined, true)} ${T.lineDot}${link('/rules/', '规则页 ›', 'ag-rulever')}${hooks ? ` ${T.lineDot}${keep(`登记钩子 ${int(hooks.length)} 条`)}` : ''}</small></header>
      <div class="ag-score__main"><div><p class="ag-score__word" data-tone="${tone}">${word}</p>${fix}
        <p class="tp-small">${summaryText}${ignored ? ` · ${T.you(viewer)}定了不管` : ''}${owner && health.href ? ` · ${link(health.href, '在等你的事里 ›')}` : ''}</p></div>
        ${T.ring(none ? null : c.pass, c.total, { label: none ? undefined : `设置 ${c.pass}/${c.total}`, color: T.TONE[ringTone] || T.TONE.repair })}</div>
      ${list1 ? `<ul class="ag-diff">${list1}</ul>` : `<p class="ag-ok">${h.id === 'antigravity' ? keepWords('无法设置自带记忆开关。') : ''}${c.unknown ? open : keepWords('没有需要处理的差异。')}</p>`}
      <a class="ag-score__today" href="${esc(todayHref)}" data-today-hours="${h.id}"><span>${dates.today ? dates.today + ' ' : '今日'}实干</span><span class="ag-score__todayval">${todayVal}<span class="ag-score__chev" aria-hidden="true">›</span></span></a></article>`;
  }
  // 首卡不另写“截至”：它就是这一轮的 d.at，顶栏“读到”或大标题区已经写过（页头同一时刻只说一次，本人 11-24 16:13 看图点头，M746）
  const statusSection = (d, dates) => `<section class="tp-panel" id="status"><div class="tp-panel__head"><h2>三家现在管得对不对</h2></div>
    <div class="tp-grid ag-scores">${HOSTS.map(h => scoreCard(d, h, dates)).join('')}</div></section>`;

  // —— 二、工期准不准 ——
  const stats = (d, h) => d.work_stats?.hosts?.[h.id] || {};
  const TIMES = [['all', '全部'], ['7d', '近 7 天'], ['30d', '近 30 天']];
  const timeLabel = p => TIMES.find(t => t[0] === p)?.[1] || '';
  const timeSeg = (key, cur) => `<div class="tp-seg ag-tseg" role="group" aria-label="看哪一段">${TIMES.map(([id, label]) =>
    `<button type="button" data-tseg="${key}:${id}" aria-pressed="${cur === id}">${label}</button>`).join('')}</div>`;
  // 某一段的某一家：全部读 hosts.<家>（后台说和 work_stats.periods.all 是同一份），近 7／30 天读 periods.<段>.hosts.<家>；
  // 后台还没给这一段的 work、estimate（旧后台每家只有五个数）时是 null，页面写“后台还没送来”，不拿别的数凑
  const inPeriod = (d, p, h) => {
    if (p === 'all') return stats(d, h);
    const x = d.work_stats?.periods?.[p]?.hosts?.[h.id];
    return x && typeof x.work === 'object' && typeof x.estimate === 'object' ? x : null;
  };
  const est = (d, h) => inPeriod(d, estPeriod, h)?.estimate || {};
  // 有派单却一件开工都没记下，是采集没采上，不是没干活（本人 11-23 08:11：“我最近肯定是和 antigravity 有对话的”）。按全部记录判断，近 7 天没开工不算没采上
  const missing = (d, h) => { const w = stats(d, h).work || {}; return !d.work_stats || w.starts === 0 || w.starts == null; };
  // 最上面一行“全部”：三家合起来准不准，和三家同一种写法、字更大（本人 16:35 照图点头）。件数按各家的件数加起来，比例按件数重算，不是三个百分比取平均
  function accuracyAll(d) {
    const rows = HOSTS.filter(h => !missing(d, h)).map(h => est(d, h)).filter(e => e.samples && known(e.accuracy));
    const n = rows.reduce((s, e) => s + e.samples, 0);
    if (!n) return '';
    const hits = rows.reduce((s, e) => s + Math.round(e.accuracy * e.samples), 0);
    const timed = rows.every(e => known(e.on_time)) ? rows.reduce((s, e) => s + Math.round(e.on_time * e.samples), 0) / n : null;
    return `<div class="ag-acc__row ag-acc__row--all${only ? ' ag-dim' : ''}"><span class="tp-hostname">全部</span><div><p class="tp-big">${big(hits / n * 100, 'acc-all')}<small>%</small></p>
      <p class="tp-small">${known(timed) ? `<span>按时 <b>${pct(timed)}</b></span>` : ''}<span>${int(n)} 件</span></p></div></div>`;
  }
  function accuracyColumn(d) {
    return `<div class="ag-acc">${accuracyAll(d)}${HOSTS.map(h => {
      const e = est(d, h), finishes = inPeriod(d, estPeriod, h)?.work?.finishes;
      const reason = finishes > 0 && !e.samples ? `完工 ${int(finishes)} 件，暂不评估`
        : missing(d, h) || finishes !== 0 ? '还没采上' : estPeriod === 'all' ? '没有完工记录' : '这段时间没有完工';
      const body = missing(d, h) || !e.samples ? `<p class="tp-mid" data-tone="off">${esc(reason)}</p>`
        : `<p class="tp-big">${big(e.accuracy * 100, 'acc-' + h.id)}<small>%</small></p><p class="tp-small"><span>按时 <b>${pct(e.on_time)}</b></span><span>${int(e.samples)} 件</span></p>`;
      return `<div class="ag-acc__row${dim(h.id)}" data-host="${h.id}"><span class="tp-hostname">${h.name}</span><div>${body}</div></div>`;
    }).join('')}</div>`;
  }
  function ratioPlot(d, band, bandLabel = '允许范围') {
    const W = 470, H = 214, pad = { l: 46, r: 62, t: 26, b: 28 }, w = W - pad.l - pad.r, h = H - pad.t - pad.b;
    const values = HOSTS.flatMap(hh => SIZES.map(([s]) => est(d, hh).size_ratios?.[s]).filter(r => r?.samples))
      .flatMap(r => [r.actual_over_estimate, r.p75]).filter(known);
    const lo = Math.min(.4, band?.[0] ?? .4), peak = Math.max(...values, band?.[1] ?? 1) + .2;
    const step = Math.ceil(peak / 3) / 2, hi = Math.max(5 * step, Math.ceil(peak * 2) / 2);
    const x = v => pad.l + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * w;
    const rowY = i => pad.t + (i + .5) * h / 3;
    let out = band ? `<rect class="tp-band" x="${x(band[0])}" y="${pad.t - 6}" width="${x(band[1]) - x(band[0])}" height="${h + 6}" rx="3"/>
      <text x="${Math.max(8 * bandLabel.length, (x(band[0]) + x(band[1])) / 2)}" y="${pad.t - 11}" text-anchor="middle" style="fill:#00813f;font-weight:700">${esc(bandLabel)}</text>` : '';
    out += `<line class="tp-bandline" x1="${x(1)}" x2="${x(1)}" y1="${pad.t - 6}" y2="${pad.t + h}"/>`;
    out += `<text x="${W - 4}" y="${pad.t - 11}" text-anchor="end" style="fill:#6b6a63">这档准的</text>`;
    for (let v = step; v <= hi; v += step) out += `<text x="${x(v)}" y="${H - 8}" text-anchor="middle">${dec(v)}×</text><line class="tp-gridline" x1="${x(v)}" x2="${x(v)}" y1="${pad.t}" y2="${pad.t + h}"/>`;
    SIZES.forEach(([size, label], i) => {
      const y0 = rowY(i);
      out += `<text x="${pad.l - 10}" y="${y0 + 4}" text-anchor="end" style="font-size:12.5px;fill:#3d3d3a;font-weight:700">${label}</text><line class="tp-gridline" x1="${pad.l}" x2="${pad.l + w}" y1="${y0}" y2="${y0}"/>`;
      const hosts = shown();
      hosts.forEach((hh, j) => {
        const r = est(d, hh).size_ratios?.[size];
        if (!r?.samples || !known(r.actual_over_estimate) || missing(d, hh)) return;
        const y = y0 + (hosts.length === 1 ? 0 : (j - 1) * 13), v = r.actual_over_estimate;
        if (known(r.p25) && known(r.p75)) out += `<line x1="${x(r.p25)}" x2="${x(r.p75)}" y1="${y}" y2="${y}" stroke="${hh.color}" stroke-width="3" stroke-linecap="round" opacity=".45"/>`;
        const flip = x(v) > pad.l + w - 48;
        out += `<circle cx="${x(v)}" cy="${y}" r="5.5" fill="${hh.color}" stroke="#fff" stroke-width="1.5"/><text x="${x(v) + (flip ? -9 : 9)}" y="${y + 4}" text-anchor="${flip ? 'end' : 'start'}" style="font-weight:700;fill:#3d3d3a">${dec(v, 2)}×</text>`;
        if (known(r.accuracy)) out += `<text x="${W - 4}" y="${y + 4}" text-anchor="end" style="font-weight:700;fill:${hh.color}">准 ${pct(r.accuracy)}</text>`;
      });
    });
    return `<svg class="tp-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="实际是估的几倍">${out}</svg>`;
  }
  function weekLabels(d) {
    const weeks = list(stats(d, HOSTS[0]).weeks);
    return weeks.map((w, i) => {
      const start = typeof w.week_start === 'string' ? w.week_start : '';
      const m = /^(\d{4})-(\d{2}-\d{2})$/.exec(start);
      const full = i === weeks.length - 1 ? '这周' : `${T.day(start + 'T00:00:00+08:00')} 周`;
      return {
        text: i === weeks.length - 1 ? '这周' : `${m ? m[2] : T.day(start + 'T00:00:00+08:00')} 周`,
        year: weeks.length > 1 && m ? m[1] : '',
        title: full,
      };
    });
  }
  function trend(d) {
    const labels = weekLabels(d);
    const series = shown().filter(h => !missing(d, h)).map(h => ({ color: h.color, values: list(stats(d, h).weeks).map(w => w.estimate?.samples >= 3 ? w.estimate.accuracy : null) }));
    const thin = shown().filter(h => !missing(d, h)).map(h => ({ h, w: list(stats(d, h).weeks).at(-1) })).filter(({ w }) => w && w.estimate?.samples > 0 && w.estimate.samples < 3);
    return labels.length ? T.line({ series, labels, width: 470, height: 214, max: 1, labelFontSize: 17, draw: firstTime('trend') })
      + `<p class="tp-small">一周可评估的完工单不到 3 件就不画点${thin.length ? `：这周 ${thin.map(({ h, w }) => `${h.name} ${w.estimate.samples} 件`).join('、')}` : ''}。</p>` : '<p class="tp-empty">还没有按周的记录。</p>';
  }
  function reasons(d) {
    const hosts = shown().filter(h => !missing(d, h));
    const rows = REASONS.map(([key, label]) => ({ label, parts: hosts.map(h => ({ h, n: est(d, h).overtime_reasons?.[key] || 0 })) }));
    const other = hosts.reduce((s, h) => { const r = est(d, h).overtime_reasons || {}; return s + (r.other || 0) + (r.unknown || 0); }, 0);
    const total = hosts.reduce((s, h) => s + (est(d, h).overtime_reasons?.overdue || 0), 0);
    const max = Math.max(1, ...rows.map(r => r.parts.reduce((s, p) => s + p.n, 0)));
    // 图例挪到标题下面（照 16:35 点头的图），看得出它管这一整块；柱子行距放宽一点，和右边“三种估法”分量匀一些（本人：“右多左少”）
    const note = `${only ? `${hosts[0]?.name || ''} ` : ''}超时共 ${int(total)} 件；“中途加需求”可能和别的原因同时算${other ? `，另有 ${int(other)} 件没写或写了别的原因` : ''}`;
    return `<p class="tp-sub ag-reason-head">超时原因 <small>${esc(note).replace(/原因/g, keep)}</small></p>
      ${chips()}
      <div class="tp-bars ag-reasons">${rows.map(r => { const sum = r.parts.reduce((s, p) => s + p.n, 0); return `<div class="tp-bar"><span>${r.label}</span>
        <span class="tp-bar__track"><span class="ag-stack" style="width:${sum / max * 100}%">${r.parts.filter(p => p.n).map(p => `<span class="tp-bar__fill" style="--fill:${p.h.color};flex:${p.n}">${p.n}</span>`).join('')}</span></span>
        <span class="tp-bar__num">${int(sum)}</span></div>`; }).join('')}</div>`;
  }
  // 估时比较区分开工推荐、实际报告和全按中等的对照。缺数时写在核。
  const BASES = [['program_at_start', '开工时程序推荐的'], ['ai_reported', `实际报给${'{you}'}的`], ['all_medium', '全按中等大小算（对照）']];
  function compare(d) {
    const b = estPeriod === 'all' ? d.work_stats?.estimate_baselines : d.work_stats?.periods?.[estPeriod]?.estimate_baselines;
    const name = label => label.replace('{you}', T.you(viewer));
    const find = (list_, id) => list(list_).find(r => r.id === id);
    const ok = rs => BASES.every(([id]) => { const r = find(rs, id); return r && known(r.hits) && known(r.samples) && r.samples > 0; });
    // 只看一家时换成这一家自己的三个数（后台 hosts.<家>.rows）；这一家没出数就照旧写三家合起来的
    const mine = only && ok(b?.hosts?.[only]?.rows) ? b.hosts[only].rows : null, rows = mine || list(b?.rows);
    const ready = ok(rows);
    if (!ready) {
      return `<p class="tp-sub">三种估法各对上几件 <small>对照口径在核</small></p>
        <div class="ag-bases">${BASES.map(([, label]) => `<p><span>${esc(name(label))}</span><b class="tp-fog">在核</b></p>`).join('')}</div>
        <p class="tp-small">后台正在把这三个数分开算，每个带口径和件数；出数以前不比哪种更准。</p>`;
    }
    const share = r => r.hits / r.samples;
    // 三条口径的相同后半句只在底下写一次（只按整句句号切分，不在逗号处半截切断），找不到就逐条写全。
    const normBasis = text => viewer === 'public' ? String(text).replace(/实际报给你的/g, '实际报给本人的') : String(text);
    const split = (() => {
      const texts = BASES.map(([id]) => { const s = find(rows, id)?.basis; return typeof s === 'string' && s ? normBasis(s) : null; });
      if (!texts.every(Boolean)) return null;
      let k = 0; const min = Math.min(...texts.map(t => t.length));
      while (k < min && texts.every(t => t[t.length - 1 - k] === texts[0][texts[0].length - 1 - k])) k++;
      const tail = texts[0].slice(texts[0].length - k), cut = tail.indexOf('。');
      if (cut < 0 || tail.length - cut - 1 < 8) return null;
      const heads = texts.map(t => t.slice(0, t.length - k + cut + 1));
      return heads.every(Boolean) ? { heads, tail: tail.slice(cut + 1) } : null;
    })();
    const bar = ([id, label], i) => { const r = find(rows, id);
      const rawNote = split ? split.heads[i] : r.basis ? normBasis(r.basis) : '';
      const note = rawNote ? F(rawNote, '口径') : '';
      return `<div class="ag-base${id === 'all_medium' ? ' is-ref' : ''}"><div class="tp-bar"><span>${esc(name(label))}</span><span class="tp-bar__track"><span class="tp-bar__fill" style="--fill:${id === 'all_medium' ? '#cfcdc5' : '#8f8d85'};width:${share(r) * 100}%"></span></span><span class="tp-bar__num">${int(r.hits)}/${int(r.samples)}</span></div>
        ${note ? `<p class="tp-small">${estimateWords(note)}</p>` : ''}</div>`; };
    const p = find(rows, 'program_at_start'), a = find(rows, 'ai_reported'), gap = a.hits - p.hits;
    const same = p.samples === a.samples, close = same && Math.abs(gap) <= Math.max(2, Math.round(p.samples * .03));
    const say = !same ? `两个数算的件数不一样（${int(p.samples)} 件对 ${int(a.samples)} 件），先不放在一起比。`
      : close ? `开工时程序推荐的和实际报的差不多：${int(p.hits)} 件对 ${int(a.hits)} 件。`
      : `同一批 ${int(p.samples)} 件里，实际报的比程序推荐的${gap > 0 ? '多' : '少'}对上 ${int(Math.abs(gap))} 件（${int(a.hits)} 对 ${int(p.hits)}）。`;
    const per = HOSTS.map(h => ({ h, r: b.hosts?.[h.id]?.rows })).filter(x => BASES.every(([id]) => known(find(x.r, id)?.hits)));
    const scope = mine ? `${HOSTS.find(h => h.id === only).name} 的 ${int(p.samples)} 件` : only ? `${HOSTS.find(h => h.id === only).name} 单独的数还没出，这里是三家合起来的` : b.scope ? F(b.scope, '口径') : `同一批 ${int(p.samples)} 件`;
    return `<p class="tp-sub">三种估法各对上几件 <small>${scope.replace(/完工记录/g, keep)}，落在允许范围内算对上${asof(b.at, d.work_stats?.as_of) ? ` · ${esc(asof(b.at, d.work_stats?.as_of))}` : ''}</small></p>
      <div class="tp-bars">${BASES.map(bar).join('')}</div>
      <p class="ag-say">${estimateWords(say)}</p>
      ${per.length ? `<p class="tp-small">${per.map(({ h, r }) => `<span class="ag-perhost${dim(h.id)}"><span data-host="${h.id}" class="tp-hostname">${h.name}</span> ${BASES.map(([id, label]) => keep(`${esc(name(label).replace('（对照）', ''))} ${int(find(r, id).hits)}/${int(find(r, id).samples)}`)).join(' ' + T.lineDot)}</span>`).join('<br>')}</p>` : ''}
      <p class="tp-small">${split ? `三种的口径一样：${estimateWords(F(split.tail, '口径'))}<br>` : ''}“全按中等大小算”只是对照：假设每件都按中等估，不是程序开工时真给的数。</p>`;
  }
  // 工时、工期统计整块没送来时写缺的是哪块、什么时候补上，和页顶三张卡同一说法（M1340）
  const gone = (what, reason = '') => `${what ? `${what}：` : ''}${state?.offline ? U.offlineCardText() : U.waitMissing(state?.nextAt, reason, state?.readFailed)}`;
  function estimateSection(d) {
    const ws = d.work_stats;
    if (!ws) return `<section class="tp-panel" id="estimate"><div class="tp-panel__head"><h2>工期准不准</h2></div><p class="tp-empty">${gone('工期统计')}</p></section>`;
    if (ws.unavailable_reason) return `<section class="tp-panel" id="estimate"><div class="tp-panel__head"><h2>工期准不准</h2></div><p class="tp-empty">${esc(ws.unavailable_reason === '工期账本还未生成。' ? ws.unavailable_reason : gone('', ws.unavailable_reason))}</p></section>`;
    // 时间那排在标题行右边（照 16:35 点头的图），准的比例、实际是估的几倍、超时原因、三种估法跟着换；按周走势本来就按周画，不跟着换
    // 施工账统计与本页同次生成，后端只在这项的时间戳省掉小数秒。
    const recordedAt = ws.as_of === d.at ? '' : asof(ws.as_of, typeof d.at === 'string' && d.at.replace(/\.\d+(?=Z|[+-]\d\d:\d\d$)/, ''));
    const head = `<div class="tp-panel__head"><h2>工期准不准<small>落在估算程序给的允许范围内才算准，估多估少都算偏</small></h2><div class="ag-mhead">${timeSeg('est', estPeriod)}${recordedAt ? `<span class="tp-asof">${esc(recordedAt)}</span>` : ''}</div></div>`;
    if (!HOSTS.every(h => inPeriod(d, estPeriod, h))) return `<section class="tp-panel" id="estimate">${head}<p class="tp-empty">${gone(`${timeLabel(estPeriod)}的工期数`)}，先看“全部”。</p></section>`;
    const { split_minutes: splitAt, short, long } = ws.estimate_tolerance || {};
    const band = [long?.early_fraction, long?.late_fraction, splitAt].every(known) ? [1 - long.early_fraction, 1 + long.late_fraction] : null;
    const limit = band ? T.duration(splitAt * 60) : '';
    const bandNote = band ? `绿带按估 ${limit}及以上的单子画：比估的早 ${pct(long.early_fraction)} 到晚 ${pct(long.late_fraction)} 都算准，正好在边上也算。`
      : '这次估算没有给出允许的误差范围。';
    const shortNote = limit && [short?.early_minutes, short?.late_minutes].every(known)
      ? `估不到 ${esc(limit)}的单子，早 ${int(short.early_minutes)} 分钟到晚 ${int(short.late_minutes)} 分钟算准。` : '';
    const weeks = weekLabels(d).length;
    return `<section class="tp-panel" id="estimate">${head}
      <div class="tp-grid ag-est">
        <div><p class="tp-sub">准的比例</p>${accuracyColumn(d)}</div>
        <div><p class="tp-sub">实际是估的几倍 <small>点是每档合起来的<span class="ag-keep">倍数</span>，准不准看右边</small></p>${ratioPlot(d, band, limit ? `估 ${limit}及以上的允许范围` : undefined)}<p class="tp-small">${bandNote}${shortNote}每个点是这一档的总用时除以总估时。准不准看右边，按每张单的标准算。等待时间没核清的完工单不参与统计。</p></div>
        <div><p class="tp-sub">按周走势${weeks ? ` <small>共列 ${weeks} 周</small>` : ''}</p>${trend(d)}</div>
      </div>
      <div class="tp-grid ag-est2"><div>${reasons(d)}</div><div>${compare(d)}</div></div></section>`;
  }

  // —— 三、报了估时的活（原名“三家各干了多少活”，本人 11-26 04:27 选 A 改名；和工期放一起） ——
  const MODEL = id => {
    const m = /^(claude|gpt|gemini)-(.+)$/.exec(String(id || ''));
    if (!m) return String(id || '');
    if (m[1] === 'claude') { const [name, ...v] = m[2].split('-'); return `${name[0].toUpperCase()}${name.slice(1)} ${v.join('.')}`; }
    if (m[1] === 'gpt') { const [ver, ...name] = m[2].split('-'); return `GPT-${ver} ${name.map(s => s[0].toUpperCase() + s.slice(1)).join(' ')}`; }
    return 'Gemini ' + m[2].split('-').map(s => /^\d/.test(s) ? s : s[0].toUpperCase() + s.slice(1)).join(' ');
  };
  // 各时段读取对应 work。工时沿用登记的完工用时，缺数写未送来。
  const workFor = (d, h) => inPeriod(d, period, h)?.work || null;
  function workCard(d, h) {
    const w = workFor(d, h), lost = missing(d, h);
    const legacy = !Array.isArray(w?.work_models);
    const legacySummary = m => m.model === 'gpt-6-luna' && m.effort === 'low';
    const models = (legacy ? list(w?.models).filter(m => !legacySummary(m)) : [...w.work_models]).sort((a, b) => b.count - a.count);
    const excluded = legacy ? list(w?.models).filter(legacySummary).reduce((s, m) => s + m.count, 0) : 0;
    const orders = known(w?.work_orders) ? w.work_orders : known(w?.orders) ? w.orders - excluded : null;
    // 一件没开工、也没有完工用时，就是 0 小时（沿 r79）
    const minutes = !w ? null : known(w.actual_minutes) ? w.actual_minutes : w.starts === 0 ? 0 : null;
    const cell = (label, value, unit, key, fmt) => `<div class="ag-work__row"><span>${label}</span>${!w || lost && key !== 'orders' || !known(value) ? `<b class="tp-fog">${gone('')}</b>`
      : `<b class="tp-mid">${big(value, `work-${h.id}-${key}-${period}`, fmt)}<small>${unit}</small></b>`}</div>`;
    // 型号是普通清单，不做成像按钮的圆角小签；超过 4 种的“另 N 种”是真按钮，就地展开全部、再点收起（本人 11-23 23:53：“这种怎么都按不了？”）
    const fold = U.shouldFold(models.length - 4), open = modelsOpen.has(h.id), shown = open || !fold ? models : models.slice(0, 4);
    const more = fold ? `<button type="button" class="ag-more" data-models="${h.id}" aria-expanded="${open}">${open ? '收起' : `另 ${models.length - 4} 种`}<span class="tp-chev" aria-hidden="true"></span></button>` : '';
    return `<article class="ag-work${dim(h.id)}" data-host="${h.id}"><header>${h.name}</header>
      ${cell('开工', w?.starts, '件', 'starts')}${cell('登记工时', known(minutes) ? minutes / 60 : null, '小时', 'hours', 'dec')}${cell('派出去', orders, '单', 'orders')}
      <div class="ag-modelbox">${!w ? `<p class="tp-muted ag-models__none">${gone('')}</p>` : shown.length ? `<ul class="ag-models">${shown.map(m => `<li><span>${esc(MODEL(m.model))} · ${esc(m.effort)}</span><b>${int(m.count)}</b></li>`).join('')}</ul>` : '<p class="tp-muted ag-models__none">没有派单</p>'}${more}</div>
      ${lost ? '<p class="tp-small">还没收到这家的开工时间和工时。任务数按分配记录统计。</p>' : ''}
      ${w?.unclassified_orders > 0 ? `<p class="tp-small">${estimateWords(`另有 ${int(w.unclassified_orders)} 单是早期记下的，看不出是不是干活派的，没算进来。`)}</p>` : ''}</article>`;
  }
  function workSection(d) {
    const ws = d.work_stats;
    if (!ws || ws.unavailable_reason) return '';
    const weeks = list(stats(d, HOSTS[0]).weeks), labels = weekLabels(d);
    // “几号起才有记录”只在选的这一段（近 7／30 天）起点早于最早一条记录时写；“全部”和记录全了的不写，后台没给起点判断不了也不写（M911）
    const earliest = ws.periods?.all?.from, start = ws.periods?.[period]?.from;
    const first = period !== 'all' && Date.parse(start) < Date.parse(earliest) ? earliest : null;
    // 只看一家时柱子只画这一家、按它自己的数定高（Antigravity 叠在三家里几乎看不见），图例点哪家整页跟着变（本人 11-24：“三家各干了多少活右下角不能点”）
    const rows = weeks.map((w, i) => ({ label: labels[i], parts: shown().filter(h => !missing(d, h)).map(h => ({ color: h.color, value: (list(stats(d, h).weeks)[i]?.work?.actual_minutes || 0) / 60 })) }));
    return `<section class="tp-panel" id="work"><div class="tp-panel__head"><h2>报了估时的活<small>派活时报过估时的活；登记工时是完工时记下的用时，和上面实际在干的总时间不是一回事</small></h2><div class="ag-mhead">${timeSeg('work', period)}${first ? `<span class="tp-asof">${esc(T.day(first))} 起才有记录</span>` : ''}</div></div>
      <div class="tp-grid ag-workgrid"><div class="tp-grid ag-works">${HOSTS.map(h => workCard(d, h)).join('')}</div>
      <div><p class="tp-sub">按周比 · 登记工时（小时）</p>${columns(rows, -1)}${chips()}</div></div><p class="tp-small ag-foot">这里是实际派过的单数，不代表现在的规定；${link('/rules/topic-execution-coordination.html#本人定的分工和型号规矩原约法-l22l23', '分工和选型号的规矩 ›')}</p></section>`;
  }
  const columns = (rows, highlight) => T.columns({ rows, width: 440, height: 236, fmt: v => v >= 10 ? int(v) : dec(v), grow: firstTime('cols'), highlight });

  // —— 四、开场和接续 · 动手和权限 ——
  function row(label, cells, { diff = [], note = '' } = {}) {
    // 相邻几家一样的合成一格只写一次；合成的格子和别的格子一样靠左，开头小字写是哪几家一样（本人 11-23 23:53：“怎么排版还奇形怪状的？”）
    const out = [];
    cells.forEach((c, i) => { const last = out.at(-1); if (last && last.html === c && !diff[i] && !last.diff) last.span++; else out.push({ html: c, span: 1, diff: diff[i], from: i }); });
    const same = c => c.span === HOSTS.length ? '三家一样' : `${HOSTS.slice(c.from, c.from + c.span).map(h => h.name).join('、')} 一样`;
    const off = c => only && !HOSTS.slice(c.from, c.from + c.span).some(h => h.id === only) ? ' ag-dim' : '';
    return `<tr><th scope="row">${label}${note ? `<small>${note}</small>` : ''}</th>${out.map(c => c.span > 1
      ? `<td colspan="${c.span}" class="ag-same${off(c)}"><span class="ag-same__who">${same(c)}</span>${c.html}</td>`
      : `<td${c.diff || off(c) ? ` class="${[c.diff && 'is-diff', off(c).trim()].filter(Boolean).join(' ')}"` : ''}>${c.html}</td>`).join('')}</tr>`;
  }
  function sandboxRow(d) {
    const result = d.automatic_results?.['38'];
    if (!result) return '';
    const reading = (name, value, missing) => {
      const r = window.Live.automaticResult(value);
      if (r?.state === 'ok' || r?.state === 'recovered') {
        const at = window.Live.automaticTime(value.recovered_at) || r.at;
        return `${name}在跑${at ? ` · ${at}` : ''}`;
      }
      if (r?.state === 'error') return `${name}${r.at ? ` ${r.at} 起` : ''}没在跑`;
      return missing;
    };
    const laptopMissing = result.laptop?.detail || (result.laptop?.registered ? '笔记本设了自动启动，没回报实际开没开' : '笔记本没回报');
    const status = [reading('台式机', result.desktop, '台式机没回报'), reading('笔记本', result.laptop, laptopMissing)].join('；');
    return row('沙箱服务', ['没有这项服务', esc(status), '没有这项服务']);
  }
  function configSection(d) {
    const x = h => hostData(d, h);
    const entries = HOSTS.map(h => x(h).entry || {});
    const tools = h => {
      const { tools, tools_scope } = x(h);
      if (!Array.isArray(tools)) return keepWords(gone('工具清单'));
      const scope = {
        claude: ['Claude Code 里没有', '查了 Claude Code 的本机设置；普通聊天、Cowork 的连接器在云端，本机看不到，没算进来。'],
        codex: ['用户设置里没有', tools.length ? F(tools_scope) : '只查了用户设置。'],
        antigravity: ['本机和插件设置里没有', '查了本机和插件设置。只看到运行痕迹的服务没算进来。'],
      };
      const [none, note] = scope[h.id];
      const value = tools.length ? tools.map((t, i) =>
        `<span class="ag-tool-name">${F(t.name)}${i < tools.length - 1 ? '、' : ''}</span>`).join('<wbr>') : none;
      return value + (note ? `<small>${note.replace(/为准|没算进来/g, keep)}</small>` : '');
    };
    const unlock = h => { const t = U.fieldText(d.unlock?.[h.name], viewer); return t ? esc(t.replace(/^已登记的 ?(Claude|Codex|Antigravity) ?桌面版/, '已登记的桌面版').replace(/^(Claude|Codex|Antigravity) ?/, '')).replace(/验证有效期/g, keep) : keepWords(gone('解除授权的说明')); };
    const memory = h => h.id === 'antigravity' ? `无法设置<small>无法设置自带记忆开关${known(x(h).knowledge?.count) ? `；知识目录 ${int(x(h).knowledge.count)} 条${x(h).knowledge.latest_write_day ? '，最近 ' + esc(x(h).knowledge.latest_write_day) + ' 写' : ''}` : ''}</small>`
      : x(h).memory === false ? '关着' : x(h).memory === true ? '开着，和规矩不一样' : keepWords(gone('记忆设置'));
    const coverage = h => {
      const surfaces = list(x(h).coverage);
      if (!surfaces.length) return keepWords(gone('入口核对记录'));
      const status = (value, old) => value === '生效' ? `<span><span class="ag-yes" role="img" aria-label="生效">✓</span>${old ? ' 旧版' : ''}</span>`
        : `<span>${value === '不生效' ? '不生效' : '没测过'}</span>`;
      const normAt = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(v) && !/(?:Z|[+-]\d\d:?\d\d)$/i.test(v) ? v.replace(' ', 'T') + '+08:00' : v;
      const formatAt = (v, dateOnly = false) => {
        const n = normAt(v), d = T.day(n);
        if (!d) return v;
        return dateOnly || /^\d{4}-\d\d-\d\d$/.test(v) ? d : `${d} ${T.clock(n)}`;
      };
      const rows = surfaces.map(s => {
        const version = ruleVersion(s.rules_version);
        const old = version && local && Number(version.slice(1)) < Number(local.slice(1));
        const used = old ? `<br><span>${version}（${esc(T.day(s.rules_at))}）</span>` : '';
        const at = s.hook_at || s.checked_on;
        const date = !at ? '还没跑过' : s.source === '官方说明' ? `<span>照官方说明，</span><time>${esc(formatAt(at, true))} 查的</time>`
          : `<time>${esc(formatAt(at))}</time>${used}`;
        return `<div class="ag-entry"><b>${F(s.surface, '入口')}</b>${status(s.rules, old)}${status(s.hooks)}<span>${date}</span></div>`;
      });
      return `<div class="ag-coverage"><div class="ag-entry-head"><span>入口</span><span>规矩</span><span>钩子</span><span>最近一次真跑到</span></div>${rows.join('')}</div>`;
    };
    const compact = h => compactReadout(x(h), h.id);
    const waits = HOSTS.map(h => {
      const { waits_for_owner, approval } = x(h);
      if (waits_for_owner === false || /EAGER/.test(String(approval || ''))) return false;
      return waits_for_owner === true || approval != null ? true : null;
    });
    const versions = entries.map(e => ruleVersion(e.version));
    const matches = new Set(entries.filter(e => e.current === true).map(e => ruleVersion(e.version)).filter(Boolean));
    const local = versions.every(v => v && v === versions[0]) ? versions[0]
      : matches.size === 1 ? [...matches][0] : '';
    const published = ruleVersion(d.published_rules_version);
    const update = d.rules_update;
    const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(update?.local_time) ? ` ${update.local_time} ` : '';
    const same = local && published === local;
    const scheduled = update?.enabled === false || Boolean(clock);
    const schedule = update?.enabled === false ? '每天自动查新的那项关着，规则页不会自己换新'
      : !clock ? gone('日更安排') : update.updates_on_version_change === false ? `每天${clock}只查不换`
      : `每天${clock}查一次、有新版${same ? '就' : '才'}换`;
    const parts = same ? [`规则页现在也是 ${local}，`, `${schedule} ›`]
      : published && local ? [`规则页现在是网站上发布的 ${published}，`, `比本机现用的 ${local} 旧；`, `${schedule} ›`]
      : scheduled ? ['规则页放的是网站上发布的那版，', `${schedule}，`, '所以可能比本机现用的旧 ›']
      : ['规则页放的是网站上发布的那版。', `${schedule} ›`];
    const rulesLink = link('/rules/', parts.map(rulePart).join('<wbr>'));
    const rows = [
      row(`<span title="${ruleHint}">${RULE_CHECK}</span> ${link('/live/project/?id=agents#rules', '现行规则版本 ›')}`, entries.map(e => ruleStatus(e, keepWords(gone('版本')))), { diff: entries.map(e => e.current === false) }),
      // 开场页那一格点进开场页，直接落在这一家（本人 11-24 01:36 定 FEDQ2 选 A）
      row('入口规则多少字', HOSTS.map((h, i) => `${known(entries[i].characters) ? `${int(entries[i].characters)} 字` : `<span class="ag-unread">${keepWords(gone('字数'))}</span>`}${link(`/live/agents/opening/?family=${h.id}`, '看开场页 ›')}`)),
      row('哪些入口生效', HOSTS.map(coverage), { note: '只看本机的规矩和钩子' }),
      row('自带记忆', HOSTS.map(memory), { diff: HOSTS.map(h => x(h).memory === true) }),
      row('对话装多满会压缩', HOSTS.map(compact)),
      row('动手前停不停下等批准', waits.map(w => w === false ? `不停，直接动手<a class="tp-link" href="#hooks-pre-tool">要拦的几样在钩子“动工具前” ›</a>`
        : w === true ? '会停下等批准' : keepWords(gone('审批设置'))), { diff: waits.map(w => w === true) }),
      row('谁能自己解开资料锁', HOSTS.map(unlock), { note: link('/rules/topic-authorization.html', '规则 ›') }),
      row('多接的工具', HOSTS.map(tools), { note: ['电脑接口、Google 以外', asof(d.tools_at, d.at)].map(esc).filter(Boolean).join('<br>') }),
      sandboxRow(d),
    ];
    const codexReview = x(HOSTS[1]).reviewer === 'auto_review';
    return `<section class="tp-panel" id="settings"><div class="tp-panel__head"><h2>开场和接续 · 动手和权限<small>三家一样的并成一格，不一样的标黄</small></h2></div>
      <table class="tp-table ag-config"><thead><tr><th scope="col">项目</th>${HOSTS.map(h => `<th scope="col" data-host="${h.id}"${dimAttr(h.id)}><i class="tp-swatch"></i>${h.name}</th>`).join('')}</tr></thead>
      <tbody>${rows.join('')}</tbody></table>
      <p class="tp-small ag-foot">${codexReview ? `Codex 使用工具前需要批准时，先由自带的审核模型检查。需要${U.you(viewer)}同意或验证的事，仍会请${U.you(viewer)}确认。` : ''}${rulesLink}</p></section>`;
  }

  // 拦、错各用后台给的样本数，比运行次数少时才写进说明。
  const outcomeShort = (samples, runs) => known(samples) && known(runs) && samples < runs;
  const unmeasuredErrors = t => t.errors === '未采到' || (t.errors === null && known(t.runs));
  function hookCell(d, hooks, station, h, hv, p) {
    if (station === 'push') {
      const status = F(hostData(d, h).error_stop?.status);
      return `<td data-host="${h.id}"${dimAttr(h.id)}>出错停下就推手机${status ? `<span class="ag-push-dot"> · </span><span class="tp-muted">${status}</span>` : ''}</td>`;
    }
    const units = /(\d[\d,.]*(?: 万)? (?:token|分钟|小时|秒|次))/u;
    const notes = list(d.hook_grid_notes?.[station]?.[h.id]).map(note =>
      F(note).split(units).map((part, i) => i % 2 ? `<span class="ag-keep ag-heat-unit">${part}</span>` : keepWords(part)).join('')).filter(Boolean);
    const cell = hv?.cells?.[station]?.[h.id];
    const group = hooks.filter(r => r.host === h.name && stationOf(r) === station);
    const count = group.length;
    const key = `${station}/${h.id}`;
    if (!count) {
      cellsBefore.delete(key);
      if (key === 'compact/antigravity' && notes.length && known(hostData(d, h).compact_median_tokens))
        notes[0] = `<strong>${notes[0]}</strong>${medianNote}`;
      return `<td class="ag-heat ag-heat--none${dim(h.id)}" data-host="${h.id}">${notes.join('<br>') || '这家没设这个钩子'}</td>`;
    }
    const retry = count === 1 && group[0].retry_receipts;
    const all = cell && hv.from_at && d.hook_stats?.periods?.all?.cells?.[station]?.[h.id];
    const measured = cell?.runs ?? (known(all?.runs) ? 0 : null);
    const source = { ...cell, errorsUnmeasured: cell && unmeasuredErrors(cell) };
    const sample = known(retry?.count) ? { ...source, runs: retry.count, days: retry.days, at: d.at }
      : known(measured) ? { ...source, runs: measured, at: hv?.at || d.at } : null;
    const noLog = group.every(r => r.no_run_log);
    const members = JSON.stringify(group.map(r => [r.key, r.group === 'disabled', !!r.no_run_log]).sort());
    let cached = cellsBefore.get(key);
    if (cached?.members !== members) cellsBefore.set(key, cached = { members, periods: new Map() });
    const before = cached.periods.get(p);
    if (sample && T.stamp(sample.at) != null) cached.periods.set(p, sample);
    const reading = sample || (!noLog && before) || {};
    const runs = reading.runs, old = !sample && U.cutoffStamp(reading.at);
    const max = Math.max(1, runs || 0, ...hooks.map(r => r.retry_receipts?.count).filter(known),
      ...HOSTS.flatMap(hh => STATIONS.map(([s]) => hv?.cells?.[s]?.[hh.id]?.runs).filter(known)));
    const heat = known(runs) && runs > 0 ? Math.log10(runs + 1) / Math.log10(max + 1) : 0;
    const flash = sample && before && before.runs !== runs ? ' tp-flash' : '';
    const showDays = known(reading.days) && (p === 'all' || parseInt(p, 10) > reading.days);
    const countText = `${showDays ? `近 ${int(reading.days)} 天 ` : ''}${int(runs)} 次`;
    const elapsed = ms(reading.median_ms);
    const loading = !known(runs) && !noLog;
    const stats = known(runs) ? `<span>${countText}</span>${elapsed ? ` <span>${elapsed}</span>` : ''}`
      : noLog ? `<span class="ag-heat-no-count">${key === 'other/claude'
        ? '<span class="ag-keep">跑的时候不留记录，</span><wbr><span class="ag-keep">没记次数</span>'
        : '跑的时候不留记录，没记次数'}</span>` : `<span class="ag-heat-note">${keepWords(gone('次数'))}</span>`;
    const badges = [known(reading.blocked) && reading.blocked > 0 && `<span class="ag-badge" data-tone="repair">拦 ${int(reading.blocked)}</span>`,
      known(reading.errors) && reading.errors > 0 ? `<span class="ag-badge" data-tone="bad">错 ${int(reading.errors)}</span>` : reading.errorsUnmeasured && '<span class="tp-small">未采到</span>'].filter(Boolean).join(' ');
    const markers = badges ? `<span class="ag-heat-badges">${badges}</span>` : '';
    const footer = old ? `<span>${markers}<span class="ag-heat-note">整格是 ${esc(old)} 的数，没算进合计</span></span>` : markers;
    return `<td class="ag-heat${loading ? ' ag-heat--none' : ''}${flash}${dim(h.id)}" style="--heat:${(.18 + heat * heat * .25).toFixed(3)}" data-host="${h.id}"><button type="button" data-cell="${key}" aria-expanded="${expanded === key}" aria-controls="hook-detail-${station}">
      <span class="ag-heat-stats"><span>${count} 条</span> ${stats}</span>${footer}${notes.length ? `<span class="tp-small ag-heat-copy">${notes.join('<br>')}</span>` : ''}<span class="tp-chev" aria-hidden="true">${expanded === key ? '收起' : ''}</span></button></td>`;
  }
  const HOOK_FIELDS = [['为什么有', 'why'], ['什么时候跑', 'when'], ['做什么', 'what'], ['交给 AI 多少字', 'char_count'],
    ['会不会拦下', 'blocking'], ['坏了会怎样', 'failure'], ['归哪条规矩', 'rule'], ['怎么关', 'disable'], ['最近一次结果', 'result']];
  function hookCard(d, hook, withSample = false) {
    const describe = (value, name) => U.addressed(F(value, name) || '', viewer);
    const id = HOSTS.find(h => h.name === hook.host)?.id;
    const sample = withSample && list(d.latest_context).find(r => r.host === hook.host && r.hook === hook.key);
    const { install_state, metrics_state, metrics, metrics_by_period } = list(d.hooks).find(row => row.host === hook.host && row.key === hook.key) || {};
    const noLog = hook.group === 'unconfirmed' && hook.no_run_log === true;
    const state = noLog ? '不留运行记录，无法按次数核实触发情况' : hook.wait_for_host ? '下次运行时确认' : ['已生效', '已停用', '生效未确认'].includes(install_state) && install_state;
    const notes = [state, hook.implementation?.description,
      hook.implementation?.evidence, metrics_state === '后台实现，未写入统一计时' && metrics_state,
      noLog && typeof hook.reason === 'string' ? hook.reason.replace(/。?跑的时候不留记录，没记次数$/, '') : hook.reason,
      hook.retry_receipts && `次数按重试回执来数，回执只留 ${int(hook.retry_receipts.days)} 天。`];
    const last = T.stamp(sample?.at) > T.stamp(hook.latest?.at) ? sample : hook.latest || sample;
    const count = last?.characters ?? (last?.at === sample?.at ? sample?.characters : null);
    const rule = /^docs\/contracts\/agents\.([a-z-]+)\.md(?:#.*)?$/.exec(hook.rule || '');
    const result = last?.at ? [esc(last.event || hook.key), esc(`${T.day(last.at)} ${T.clock(last.at)}`),
      last.error ? '出错' : '', known(count) ? `交给 AI ${int(count)} 字` : '未记注入字数'].filter(Boolean).join(' · ')
      : hook.no_run_log ? '跑的时候不留记录，没记次数' : [describe(hook.event), '没有留存的运行结果'].filter(Boolean).join(' · ');
    const continued = (metrics_by_period?.['7d'] || metrics)?.continued;
    const details = HOOK_FIELDS.map(([label, key]) => {
      const value = key === 'result' ? result : key === 'rule' && rule
        ? link(`/rules/topic-${rule[1]}.html${hook.rule.match(/#.*$/)?.[0] || ''}`,
          rule[1].endsWith('-adapter') ? `《${esc(hook.host)} 适配》` : '查看对应规矩 ›')
        : describe(hook[key]);
      const text = key === 'char_count' ? value.replace('最多1 万字', '最多 1 万字') : value;
      const extra = key === 'blocking' && known(continued) ? ` <b class="ag-keep">近 7 天让 AI 多跑了 ${int(continued)} 轮</b>` : '';
      return `<div><dt>${label}</dt><dd>${text || '无额外说明'}${extra}</dd></div>`;
    }).join('');
    return `<article class="ag-hook${dim(id)}" data-host="${esc(id || '')}"><h4><span class="ag-truncate" title="${esc(U.addressed(U.fieldText(hook.name, viewer), viewer))}">${describe(hook.name, '钩子名称')}</span><small class="tp-hostname">${describe(hook.host)}</small></h4>
      ${withSample && hook.when ? `<dl class="ag-hook-facts">${details}</dl>` : `<p class="tp-small">${keepWords(describe(hook.summary, '钩子说明') || '无额外说明')}</p>
      ${notes.filter(Boolean).map(note => `<p class="ag-hook__num">${keepWords(describe(note))}</p>`).join('')}`}
      ${sample?.text != null ? `<details class="tp-details" id="sample-${esc(hook.host + '-' + hook.key)}"><summary class="live-disclosure">最近一次塞给 AI 的原样 · ${esc(when(sample.at))}</summary><pre>${F(sample.text, '这次塞的内容')}</pre></details>` : ''}</article>`;
  }
  // 点开出过错的格子，说明卡上方先列这 7 天出错的几轮（HOOKERR1201，M1435）：句子是后台对照表给的，没有句子只写时间和技术码，网页不自己编
  const errorsOpen = new Set();
  function errorCard(d, station, h) {
    const hs = d.hook_stats || {}, cell = (hs.periods?.['7d'] || hs).cells?.[station]?.[h.id], runs = list(cell?.error_runs);
    if (!runs.length) {
      const selected = hs.periods?.[hookPeriod]?.cells?.[station]?.[h.id]?.errors;
      return hookPeriod !== '7d' && known(selected) && selected > 0 && hs.periods?.['7d'] && cell?.errors === 0
        ? '<p class="tp-small">这里只列近 7 天的明细，这段时间没有记录到报错。</p>' : '';
    }
    const key = `${station}/${h.id}`, open = errorsOpen.has(key), rest = runs.slice(1), at = r => `${T.day(r.at)} ${T.clock(r.at)}`;
    const run = r => {
      const reasons = list(r.reasons), text = reasons.map(x => keepWords(F(x.text))).filter(Boolean).join(' ');
      const codes = [...new Set(reasons.map(x => [x.last_step ?? x.step, x.error_type ?? x.reason_code ?? x.category].filter(Boolean).join(' · ')).filter(Boolean))];
      const tech = `技术：${esc([r.hook, codes.join('；')].filter(Boolean).join(' · '))}`;
      return `<div class="ag-errrun"><p><time>${esc(at(r))}</time><span${text ? '' : ' class="ag-errtech"'}>${text || tech}</span></p>${text ? `<p class="ag-errtech">${tech}</p>` : ''}</div>`;
    };
    const same = rest.every(r => r.same_reason_as_latest === true) && (rest.length > 1 ? '都是同样原因' : '同样原因');
    const label = [`还有 ${int(rest.length)} 次`, rest.length === 1 && at(rest[0]), same].filter(Boolean).join(' · ');
    // 其余几次用全站共用的展开（.fold 往下长开、.more 按钮），点了就地开合，读数重画时照记着的开合画
    const more = rest.length ? `<div class="fold${open ? ' is-open' : ''}"><div>${rest.map(run).join('')}</div></div><button type="button" class="more" data-errmore="${key}" aria-expanded="${open}"><span class="ag-errmore__shut">${label}</span><span class="ag-errmore__open">收起</span><span class="more__chev" aria-hidden="true">›</span></button>` : '';
    return `<article class="ag-errcard"><h4>这 7 天出错 ${int(known(cell.errors) ? cell.errors : runs.length)} 次</h4><p class="ag-errtech">按运行算：后台步骤出错也算，同一次运行里几步出错只算一次。</p>${run(runs[0])}${more}</article>`;
  }
  const hookGroups = (d, hooks) => HOOK_GROUPS.map(([id, label]) => {
    const rows = hooks.filter(hook => (hook.group === 'unconfirmed' && hook.no_run_log === true ? 'passive' : hook.group) === id);
    if (!rows.length) return '';
    return `<section aria-labelledby="hook-group-${id}"><h3 id="hook-group-${id}" class="tp-sub">${label} · ${int(rows.length)} 条</h3>
      <div class="ag-hooks">${rows.map(hook => hookCard(d, hook)).join('')}</div></section>`;
  }).join('');
  function hooksSection(d) {
    const hooks = inventory(d), hs = d.hook_stats || {}, p = hookPeriod;
    const hv = hs.periods ? hs.periods[p] : p === '7d' ? hs : null, totals = hv?.totals || {};
    const top = `<div class="tp-panel__head ag-hookhead"><h2>钩子</h2>${timeSeg('hook', p)}${d.hook_intro ? `<p class="ag-hooklead">${keepWords(F(d.hook_intro))}</p>` : ''}${asof(hv?.at || hs.at || d.at) ? `<span class="tp-asof">${esc(asof(hv?.at || hs.at || d.at))}</span>` : ''}</div>`;
    if (!hooks) return `<section class="tp-panel" id="hooks">${top}<p class="tp-empty">${gone('钩子清单')}</p></section>`;
    const head = HOSTS.map(h => {
      const t = totals[h.id] || {};
      const parts = [`登记 ${int(hostHooks(d, h).length)} 条`, `在用 ${int(hostHooks(d, h).filter(hook => hook.group === 'in_use').length)} 条`, known(t.runs) ? `跑 ${big(t.runs, 'hooks-' + h.id)} 次` : '', known(t.median_ms) && `中位 ${ms(t.median_ms)}`,
        known(t.blocked) && `拦 ${int(t.blocked)} 次`, known(t.errors) ? `出错 ${int(t.errors)} 次` : unmeasuredErrors(t) && '未采到'];
      return `<p class="ag-hooktotal${dim(h.id)}" data-host="${h.id}"><span class="tp-hostname">${h.name}</span> ${parts.map(part => `<span>${part || ''}</span>`).join(' ')}</p>`;
    }).join('');
    // 拦、错只算了记过的那部分时，各家记了几次写进下面那句灰字，三家那一行只放数，任何宽度都对齐（M1620）
    const shortSamples = key => HOSTS.filter(h => outcomeShort(totals[h.id]?.[key], totals[h.id]?.runs))
      .map(h => `${h.name} ${keep(`${int(totals[h.id][key])} 次`)}`).join('、');
    const blockedSamples = shortSamples('blocked_samples'), errorSamples = shortSamples('errors_samples');
    const sameSamples = HOSTS.every(h => totals[h.id]?.blocked_samples === totals[h.id]?.errors_samples);
    const sampled = sameSamples ? blockedSamples : [blockedSamples && `拦：${blockedSamples}`, errorSamples && `错：${errorSamples}`].filter(Boolean).join('；');
    const body = STATIONS.map(([id, label]) => {
      const host = expanded?.startsWith(id + '/') && HOSTS.find(h => h.id === expanded.split('/')[1]);
      const detail = host ? hostHooks(d, host).filter(r => stationOf(r) === id).map(hook => hookCard(d, hook, true)).join('') : '';
      return `<tr id="hooks-${id}"><th scope="row">${label}</th>${HOSTS.map(h => hookCell(d, hooks, id, h, hv, p)).join('')}</tr>
        ${id === 'push' ? '' : `<tr id="hook-detail-${id}" class="ag-detailrow"${host ? '' : ' hidden'}><td colspan="4">${host ? `<p class="tp-sub">${label} · <span class="tp-hostname" data-host="${host.id}">${host.name}</span></p><div class="ag-hooks">${errorCard(d, id, host)}${detail}</div>` : ''}</td></tr>`}`;
    }).join('');
    return `<section class="tp-panel" id="hooks">${top}
      <div class="ag-hooktotals">${head}</div>${HOSTS.some(h => totals[h.id]?.runs && totals[h.id].blocked == null && totals[h.id].errors == null) ? '<p class="tp-small">拦了几次、出错几次这两样还没采上，先只有次数和耗时。</p>' : ''}${sampled
        ? `<p class="tp-small">旧日志只记了次数和耗时，没记拦没拦、错没错；拦和错只按记了的那部分算（${sampled}），更早的那部分没采上，不算 0。</p>` : ''}
      <table class="tp-table ag-hooktable"><thead><tr><th scope="col">当口</th>${HOSTS.map(h => `<th scope="col" data-host="${h.id}"${dimAttr(h.id)}><i class="tp-swatch"></i>${h.name}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
      <p class="tp-small ag-foot">格子越深跑得越多；点开可看这个当口的钩子和最近一次塞给 AI 的原样。</p>${hookGroups(d, hooks)}</section>`;
  }

  // 快讯只列开工和完工，缺 feed 时用本周开工数。
  const WORK_KINDS = new Set(['work_start', 'work_finish']);
  const WORK_UNAVAILABLE = new Map([
    ['本次读不到工期账本。', '工期账本暂不可用，开工和完工记录会自动重试'],
    ['工期账本还未生成。', '三家开工、完工的记录还没生成，有了会出现在这里'],
  ]);
  function feed(d) {
    if (Array.isArray(d.feed)) return d.feed.filter(r => WORK_KINDS.has(r.kind))
      .map(r => ({ at: r.at, actor: U.fieldText(r.actor, viewer), text: U.fieldText(r.text, viewer), mark: U.visitorLabel(r, ['$', 'text'], '这条工作快讯', viewer), href: r.href, tone: r.tone }));
    const thisWeek = HOSTS.map(h => ({ h, w: list(stats(d, h).weeks).at(-1)?.work })).filter(r => r.w?.starts);
    return thisWeek.map(({ h, w }) => ({ actor: h.name, text: `这周开工 ${int(w.starts)} 件，干了 ${hours(w.actual_minutes)} 小时`, href: '#work', tone: 'info' }));
  }

  function measureCardSeparators() {
    T.fitDots(page.root, '.ag-score > header small');
  }
  function markNavView() {
    const entry = window.navigation?.currentEntry;
    if (entry) try { window.navigation.updateCurrentEntry({ state: { ...entry.getState(), livePublicView: window.LiveView?.isPublic() } }); } catch {}
  }
  const mergeState = agentsView => ({ ...(history.state && typeof history.state === 'object' ? history.state : {}), agentsView });
  function syncView() {
    try { history.replaceState(mergeState({ only, period: window.AgentsHours?.getPeriod?.() || 'all' }), ''); markNavView(); } catch {}
  }
  if (!returning) syncView();
  function draw() {
    const d = state?.data;
    const kind = T.viewerOf(state);
    const sameViewer = kind === viewer && !state?.meta?.publicationRevoked;
    if (!sameViewer) cellsBefore.clear();
    viewer = kind;
    if (!d) {
      T.paint(page.root, T.placeholder(state, '智能体'));
      page.tick.set([], { off: true, state });
      return;
    }
    const headerAt = state.offline || state.conn?.stage === 'retrying' ? state.conn?.shownAt : state.shownAt;
    const headAt = asof(d.at, headerAt), dates = workDates(d);
    const html = `<div class="tp-head"><div><h1>智能体</h1><p>三家 AI 被管得对不对、估工期准不准、干了多少活，再往下是三家怎么被管：设置和钩子。</p></div>
        <div class="tp-head__side ag-headside">${headAt ? `<span>${esc(headAt)}</span>` : ''}${picker()}</div></div>
      ${T.stateNote(state)}${statusSection(d, dates)}${window.AgentsHours?.html(d, viewer, { only, dates, asof: at => asof(at, headerAt, d.at), missing: gone('工时统计'), gone, offline: state?.offline, onPeriod() { syncView(); draw(); } }) || ''}${estimateSection(d)}${workSection(d)}${window.AgentsMoved?.html(d, viewer, { only, chips, asof, missing: gone, stale: state.offline || state.conn?.stage === 'retrying' }) || ''}${configSection(d)}${hooksSection(d)}`;
    const pointed = sameViewer && page.root.querySelector('.ag-h24-col.is-hi');
    T.paint(page.root, html, () => {
      measureCardSeparators();
      if (pointed?.isConnected) window.AgentsHours.restoreHour(pointed);
    }, 'p:not(.tp-big, .ag-mlegend), h2 > small, .ag-config :is(th, td), .ag-heat-copy, .ag-heat-no-count, .ag-heat--none, .ag-hook-facts dd');
    const rows = feed(d), reason = d.work_stats?.unavailable_reason;
    if (reason && !rows.some(row => row.text)) rows.push({ text: WORK_UNAVAILABLE.get(reason) ?? reason });
    page.tick.set(rows, { off: state.offline, backup: state.meta?.source === 'fallback' && state.meta.viewer?.kind === 'public', state });
    if (!landed && location.hash === '#hours') {
      const section = document.getElementById('hours');
      // 跨页过渡期间下一帧可能晚于锚点定位。工时区画出来就滚到同一个锚点。
      if (section) {
        section.scrollIntoView({ block: 'start' });
        landed = true;
      }
    } else if (!landed && location.hash) landed = T.reveal(location.hash.slice(1));
  }
  const hookId = location.hash.slice(1);
  let landed = hookId === 'hooks' || STATIONS.some(([id]) => hookId === `hooks-${id}`), pinHooks;
  const page = T.boot({ resource: 'agents', ask: () => '请看实况智能体页：三家规则、钩子和设置有没有对上，工期估得准不准。先用大白话说，别动手。',
    onState(next) { state = next; draw(); pinHooks?.(); } });
  U.onBeijingDayChange(() => { if (state?.data && !state.publicPaused && !state.meta?.publicationRevoked && !state.meta?.withdrawn) draw(); });
  let sepFrame = 0;
  const scheduleCardSeparators = () => {
    if (sepFrame) return;
    sepFrame = requestAnimationFrame(() => { sepFrame = 0; measureCardSeparators(); });
  };
  new ResizeObserver(scheduleCardSeparators).observe(page.root);
  document.fonts.ready.then(measureCardSeparators);
  if (landed && performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') {
    const input = new AbortController();
    let timer;
    const stop = () => { input.abort(); observer.disconnect(); clearTimeout(timer); pinHooks = undefined; };
    const align = () => {
      const target = !input.signal.aborted && document.getElementById(hookId);
      if (!target) return;
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      timer ??= setTimeout(stop, 10000);
    };
    const observer = new ResizeObserver(align);
    observer.observe(page.root);
    pinHooks = () => requestAnimationFrame(align);
    addEventListener('pagereveal', e => e.viewTransition?.finished.then(align, align), { once: true, signal: input.signal });
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown', 'hashchange', 'pagehide'])
      addEventListener(type, stop, { capture: true, passive: true, signal: input.signal });
  }
  addEventListener('popstate', e => {
    const saved = (e.state || history.state)?.agentsView;
    // 页内锚点新建的历史项沿用当前筛选，滚动位置由浏览器恢复。
    if (!saved) return syncView();
    if (only !== saved.only || window.AgentsHours?.getPeriod?.() !== saved.period) {
      only = validHost(saved.only);
      if (only && expanded && expanded.split('/')[1] !== only) expanded = null;
      window.AgentsHours?.setPeriod?.(saved.period);
      draw();
    }
    if (saved.anchor === '#hours') document.getElementById('hours')?.scrollIntoView({ block: 'start' });
    else if (Number.isFinite(saved.y)) window.scrollTo({ left: saved.x || 0, top: saved.y, behavior: 'instant' });
  });
  page.root.addEventListener('click', e => {
    const todayLink = e.target.closest('a[data-today-hours]');
    if (todayLink && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const href = todayLink.getAttribute('href'), next = todayLink.dataset.todayHours, curPeriod = window.AgentsHours?.getPeriod?.() || 'all';
      if (href && (location.pathname + location.search + location.hash !== href || only !== next || curPeriod !== 'today')) {
        try {
          history.replaceState(mergeState({ only, period: curPeriod, x: scrollX, y: scrollY }), '');
          markNavView();
          history.pushState(mergeState({ only: next, period: 'today', anchor: '#hours' }), '', href);
          markNavView();
        } catch {}
      }
      only = next;
      if (expanded && expanded.split('/')[1] !== only) expanded = null;
      window.AgentsHours?.setPeriod?.('today');
      draw();
      document.getElementById('hours')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    const set = e.target.closest('[data-only]'), pick = e.target.closest('[data-pick]');
    if (set || pick) {
      const next = set ? (set.dataset.only === 'all' ? null : set.dataset.only) : only === pick.dataset.pick ? null : pick.dataset.pick;
      if (next === only) return;
      const el = set || pick, sec = el.closest('section[id]');
      const anchor = !sec ? `.tp-head [data-only="${next || 'all'}"]` : el.closest('.ag-mlegend') ? `#${sec.id} .ag-mlegend [data-${set ? 'only' : 'pick'}="${set ? set.dataset.only : pick.dataset.pick}"]` : `#${sec.id} .tp-panel__head`;
      only = next;
      if (only && expanded && expanded.split('/')[1] !== only) expanded = null;   // 别家展开着的钩子格收起来
      T.keep(page.root, anchor, draw);
      syncView();
      return;
    }
    const moved = window.AgentsMoved?.click(e.target);
    if (moved) { T.keep(page.root, moved, draw); return; }
    const errMore = e.target.closest('[data-errmore]');
    if (errMore) {
      const id = errMore.dataset.errmore, open = !errorsOpen.delete(id);
      if (open) errorsOpen.add(id);
      errMore.setAttribute('aria-expanded', open); errMore.previousElementSibling.classList.toggle('is-open', open);
      return;
    }
    const cell = e.target.closest('[data-cell]'), seg = e.target.closest('[data-tseg]'), more = e.target.closest('[data-models]');
    if (cell) { expanded = expanded === cell.dataset.cell ? null : cell.dataset.cell; T.keep(page.root, `[data-cell="${cell.dataset.cell}"]`, draw); }
    if (more) { const id = more.dataset.models; modelsOpen.has(id) ? modelsOpen.delete(id) : modelsOpen.add(id); T.keep(page.root, `[data-models="${id}"]`, draw); }
    if (seg) {
      const [key, id] = seg.dataset.tseg.split(':');
      if (key === 'est') estPeriod = id; else if (key === 'work') period = id; else hookPeriod = id;
      T.keep(page.root, `[data-tseg="${seg.dataset.tseg}"]`, draw);
    }
  });
})();
