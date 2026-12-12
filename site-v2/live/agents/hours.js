// 三家实际工时来自 /agents 的 work_stats.today.activity，与 /home 同源。家别跟整页，时段独立。
(() => {
  'use strict';
  const T = window.LiveTape, U = window.LiveUI, { esc } = U;
  const { HOSTS, known } = T;
  const DEFAULT_PERIOD = 'all';   // 打开时选哪一段：本人定默认“全部”，要改只改这一处
  const PERIODS = [['today', '今天'], ['yesterday', '昨天'], ['d7', '近 7 天'], ['d30', '近 30 天'], ['all', '全部']];
  const KINDS = [['conversation', '普通对话'], ['subagent', '子代理'], ['automatic', '自动任务']];
  const ALL = { id: 'all', name: '全部', color: '#00a650' };
  const COV_TEXT = { missing: '没读到', partial: '部分覆盖' };
  // 从首页智能体卡“今天三家干了 N 小时”点进来带 ?hours=today：先选“今天”，和首页那个数对得上；直接打开照旧是默认
  const asked = new URLSearchParams(location.search).get('hours');
  let period = PERIODS.some(([id]) => id === asked) ? asked : DEFAULT_PERIOD, last = null, lastOnly, grow = true;

  const sum = values => values.reduce((total, value) => total + (value ?? 0), 0);
  const pad2 = n => String(n).padStart(2, '0');
  const hrs = (n, raw) => n === 0 && raw === 0 ? '0' : (n / 10).toLocaleString('zh-CN', { minimumFractionDigits: n < 1000 ? 1 : 0, maximumFractionDigits: 1 });
  const minsText = m => m === 0 ? '0 分钟' : m < 1 ? `${T.dec(m, 1)} 分钟` : `${T.int(m)} 分钟`;
  const fog = '<span class="tp-fog">没记录</span>', unread = '<span class="tp-fog">没读到</span>';
  const least = html => `<span class="ag-hleast"><small>至少</small> ${html}</span>`;
  // 某一家（或全部）这一段：合计、三类、没分出类的。已确认的分项（含 0）即使合计为空也保留显示。
  function scope(x, hosts = []) {
    const total = known(x?.actual_minutes) ? x.actual_minutes : null, split = !!(x?.by_activity && typeof x.by_activity === 'object');
    const kinds = Object.fromEntries(KINDS.map(([k]) => { const v = x?.by_activity?.[k]?.actual_minutes; return [k, known(v) ? v : null]; }));
    const rawRest = !split ? total : known(x.unclassified_minutes) ? x.unclassified_minutes : null;
    const rest = rawRest ?? (total != null ? 0 : null);
    const parts = Object.fromEntries(Object.entries({ ...kinds, rest }).map(([k, v]) =>
      [k, v == null ? null : hosts.length && hosts.every(host => host.parts[k] != null) ? sum(hosts.map(host => host.parts[k])) : Math.round(v / 6)]));
    const reconciled = total != null && Math.abs(sum(Object.values(kinds)) + (rest || 0) - total) < .05;
    const display = total == null ? null : split && reconciled ? sum(Object.values(parts)) : Math.round(total / 6);
    return { total, kinds, rest: rest || 0, rawRest, split, parts, display, running: known(x?.in_progress) ? x.in_progress : 0, missing: known(x?.missing_timing) ? x.missing_timing : 0, gaps: Array.isArray(x?.timing_gaps) ? x.timing_gaps : [] };
  }
  function model(d) {
    const a = d.work_stats?.today?.activity;
    if (!a || typeof a !== 'object') return null;
    const periods = a.periods && typeof a.periods === 'object' ? a.periods : { today: a };
    return { periods, todayGap: a.gap, earliest: Object.values(periods).map(p => p?.earliest_record_at).find(Boolean) || null, source: a.chat_source_at || null };
  }

  const nil = (q, k) => !!q?.total?.by_activity && typeof q.total.by_activity === 'object' && !known(q.total.by_activity[k]?.actual_minutes);
  const lackKinds = (m, p) => new Set(KINDS.map(([k]) => k).filter(k => nil(p, k) && nil(m.periods.all || p, k)));

  const segs = (s, color) => [...KINDS.map(([k, label], i) => ({ k, label, v: s.kinds[k] || 0, i })), { k: 'rest', label: '没分出类', v: s.rest, i: 3 }]
    .filter(x => x.v > 0).map(x => ({ ...x, color }));
  function axis(max) {
    const step = T.niceMax(Math.max(max / 60, 1) / 5), n = Math.max(4, Math.ceil(max / 60 / step - 1e-9));
    return { max: step * n * 60, ticks: Array.from({ length: n + 1 }, (_, i) => step * i) };
  }
  function bars(rows, title, lack) {
    const { max, ticks } = axis(Math.max(...rows.map(r => r.s.total || 0)));
    const pct = m => `${Math.min(100, m / max * 100)}%`;
    const [none, noneWord] = lack.size ? [unread, '没读到'] : [fog, '没记录'];
    const line = r => {
      const parts = segs(r.s, r.h.color), pick = r.h.id === 'all' ? 'data-only="all"' : `data-pick="${r.h.id}"`;
      const hours = r.s.total == null ? '' : hrs(r.s.display, r.s.total);
      const value = r.s.total == null ? none : lack.size ? `<small>至少</small> <b>${esc(hours)}</b>` : `<b>${esc(hours)}</b>`;
      return `<button type="button" class="ag-hbar${r.h.id === 'all' ? ' is-all' : ''}" ${pick} style="--host:${r.h.color}" aria-label="${esc(`${title(r.h)} ${r.s.total == null ? noneWord : `${lack.size ? '至少 ' : ''}${hours} 小时`}`)}">
        <span class="ag-hbar__name">${esc(r.h.name)}</span>
        <span class="ag-hbar__track"><span class="ag-hbar__fill${grow ? ' is-grow' : ''}" style="width:${r.s.total ? pct(r.s.total) : '0%'}">${parts.map(x =>
          `<i class="ag-hseg" data-kind="${x.k}" style="flex:${x.v}" title="${esc(`${r.h.name} · ${x.label} ${hrs(r.s.parts[x.k], x.v)} 小时`)}"></i>`).join('')}</span>
          <span class="ag-hbar__num" style="left:${r.s.total ? pct(r.s.total) : '0%'}">${value}</span></span></button>`;
    };
    const grid = ticks.map(t => `<i class="ag-hgrid" style="left:${t / (max / 60) * 100}%"><span>${esc(T.dec(t))}</span></i>`).join('');
    return `<div class="ag-hchart${lack.size ? ' is-least' : ''}"><div class="ag-hplot"><div class="ag-hgrids" aria-hidden="true">${grid}</div>${rows.map(line).join('')}</div>
      <p class="ag-hunit" aria-hidden="true">小时</p></div>`;
  }
  const ROW_HREF = { conversation: '/live/chats/', subagent: '/live/chats/', automatic: '/live/automation/' };
  function table(cols, rest, lack) {
    // 已确认的数字（含 0）一律照显；仅真实为 null 时区分没读到、只记了合计或没记录
    const cell = (s, k) => {
      if (k === 'total') return s.total == null ? (lack.size ? unread : fog) : lack.size ? least(esc(hrs(s.display, s.total))) : esc(hrs(s.display, s.total));
      const raw = k === 'rest' ? s.rawRest : s.kinds[k];
      if (raw != null && s.parts[k] != null) return esc(hrs(s.parts[k], raw));
      if (lack.has(k)) return unread;
      if (s.total != null && Object.hasOwn(s.kinds, k) && Object.values(s.kinds).every(v => v == null)) return '<span class="tp-fog">只记了合计</span>';
      return fog;
    };
    const head = cols.map(c => `<th scope="col" class="${c.h.id === 'all' ? 'is-all' : ''}" style="--host:${c.h.color}"><button type="button" class="ag-hpick" ${c.h.id === 'all' ? 'data-only="all"' : `data-pick="${c.h.id}"`} aria-pressed="${cols.length === 1 || c.h.id === 'all'}">${c.h.id === 'all' ? '' : '<i class="tp-swatch"></i>'}${esc(c.h.name)}</button></th>`).join('');
    const name = (k, label) => ROW_HREF[k] ? `<a class="ag-hrowlink" href="${ROW_HREF[k]}">${label}<span aria-hidden="true">›</span></a>` : label;
    const row = ([k, label]) => `<tr${k === 'total' ? ' class="is-sum"' : ''}><th scope="row">${name(k, label)}</th>${cols.map(c => `<td class="${c.h.id === 'all' ? 'is-all' : ''}">${cell(c.s, k)}</td>`).join('')}</tr>`;
    return `<table class="tp-table ag-htable"><thead><tr><th scope="col">类别</th>${head}</tr></thead><tbody>${[...KINDS, ...(rest ? [['rest', '没分出类']] : []), ['total', '合计']].map(row).join('')}</tbody></table>`;
  }

  // 解析 24 小时逐小时合同（periods.{today,yesterday}.hourly），区分活动 / 确零 / 部分覆盖 / 缺数 / 未到
  function parseHourly(p, activeHosts, isToday) {
    const raw = p?.hourly;
    if (!raw || raw.hours !== 24 || !raw.hosts || typeof raw.hosts !== 'object') return null;
    const currentHour = isToday && Number.isInteger(raw.current_hour) ? raw.current_hour : null;
    const cov = raw.host_coverage && typeof raw.host_coverage === 'object' ? raw.host_coverage : {};
    const byHost = Object.fromEntries(activeHosts.map(h => {
      const arr = Array.isArray(raw.hosts[h.id]) ? raw.hosts[h.id] : [];
      return [h.id, Array.from({ length: 24 }, (_, i) => {
        if (isToday && currentHour != null && i > currentHour) return { state: 'future', mins: 0, missing: 0, running: 0, kinds: {} };
        const s = arr[i];
        if (!s || typeof s !== 'object') return { state: 'missing', mins: 0, missing: 0, running: 0, kinds: {} };
        const kinds = Object.fromEntries(['conversation', 'subagent', 'automatic', 'unclassified'].map(k => [k, known(s[k]) ? s[k] : null]));
        const mins = sum(Object.values(kinds)), missing = known(s.missing) ? s.missing : 0, running = known(s.in_progress) ? s.in_progress : 0;
        const coreOk = KINDS.every(([k]) => kinds[k] != null), partial = missing > 0 || !coreOk;
        return { state: mins > 0 ? 'active' : !partial ? 'zero' : missing > 0 ? 'missing' : 'partial', mins, missing, running, kinds, partial, hasGap: missing > 0 };
      })];
    }));
    const agg = Array.from({ length: 24 }, (_, i) => {
      const cells = activeHosts.map(h => ({ h, c: byHost[h.id][i] }));
      if (isToday && currentHour != null && i > currentHour) return { i, state: 'future', mins: 0, missing: 0, running: 0, cells };
      const mins = sum(cells.map(x => x.c.mins)), missing = sum(cells.map(x => x.c.missing)), running = sum(cells.map(x => x.c.running));
      const allZero = cells.every(x => x.c.state === 'zero'), allMiss = cells.every(x => x.c.state === 'missing');
      const partial = cells.some(x => x.c.state === 'missing' || x.c.state === 'partial' || x.c.partial);
      return { i, state: mins > 0 ? 'active' : allZero ? 'zero' : (allMiss || missing > 0) ? 'missing' : 'partial', mins, missing, running, cells, partial, hasGap: missing > 0 || allMiss };
    });
    return { currentHour, cov, byHost, agg, zeroHours: agg.filter(a => a.state === 'zero').map(a => a.i) };
  }
  function hourRanges(hours) {
    const out = [];
    for (const h of hours) { const tail = out.at(-1); if (tail && tail[1] + 1 === h) tail[1] = h; else out.push([h, h]); }
    const text = out.slice(0, 3).map(([a, b]) => a === b ? pad2(a) : `${pad2(a)}–${pad2(b)}`).join('、');
    return out.length > 3 ? `${text} 等 ${hours.length} 个整点` : `${text} 点`;
  }
  function hourDetail(a, onlyHost) {
    const slot = `${pad2(a.i)}:00–${pad2(a.i + 1)}:00`;
    if (a.state === 'future') return `${slot} · 今天未到时段`;
    const head = a.state === 'zero' ? '确无活动（0 分钟）'
      : a.state === 'missing' ? (a.missing ? `缺数据（${a.missing} 段起止时间没记全）` : '没读到（缺数据）')
      : a.state === 'partial' ? '部分覆盖（已覆盖类别为 0，其余未读齐）'
      : `${a.partial ? '至少 ' : ''}${hrs(Math.round(a.mins / 6), a.mins)} 小时（${minsText(a.mins)}）${a.running ? ` · 进行中 ${a.running} 件` : ''}${a.missing ? ` · 缺 ${a.missing} 段` : ''}`;
    if (onlyHost) {
      const k = a.cells[0].c.kinds, parts = [...KINDS, ['unclassified', '没分出类']].filter(([id]) => k[id] > 0).map(([id, lb]) => `${lb} ${minsText(k[id])}`);
      return `${slot} · ${onlyHost.name} ${head}${parts.length ? `（${parts.join(' / ')}）` : ''}`;
    }
    const each = a.cells.map(({ h, c }) => `${h.name} ${c.state === 'missing' ? (c.missing ? `缺 ${c.missing} 段` : '没读到')
      : c.state === 'zero' ? '0' : c.state === 'partial' ? '部分覆盖' : `${minsText(c.mins)}${c.missing ? `(缺${c.missing})` : c.partial ? '(部分)' : ''}`}`).join(' · ');
    return `${slot} · ${head} ｜ ${each}`;
  }
  function daySummary(cols, mine, host, lack, span, one, isToday, H) {
    const activeCols = host ? cols : cols.slice(0, -1), cov = H?.cov || {};
    const anyMissHost = activeCols.some(c => cov[c.h.id] === 'missing'), anyPartHost = activeCols.some(c => cov[c.h.id] === 'partial');
    const pre = (lack.size || anyMissHost) && mine.total != null ? '<small class="ag-hpre">至少</small>' : '';
    const bigTotal = mine.total == null ? (lack.size || anyMissHost ? unread : fog) : `${pre}${esc(hrs(mine.display, mine.total))}<small>小时</small>`;
    const dayWord = isToday ? '今天' : '昨天', spanWord = isToday ? `${one(span)} 小时` : '24 小时', covTag = anyMissHost || anyPartHost ? ' · 部分覆盖' : '';
    const conc = !lack.size && mine.total != null && span >= .25
      ? `<div class="ag-hkpi"><div class="ag-hkpi__val">${esc(mine.total === 0 ? '0' : one(mine.total / 60 / span))}<small>个</small></div><div class="ag-hkpi__sub">${esc(spanWord)}平均同时在干</div></div>` : '';
    const past = H ? H.agg.filter(a => a.state !== 'future') : [];
    const noneKnown = H && past.length > 0 && past.every(a => a.state === 'missing' || a.partial);
    const zeroKpi = H ? `<div class="ag-hkpi"><div class="ag-hkpi__val">${noneKnown ? '<span class="tp-fog">待补全</span>' : `${H.zeroHours.length}<small>小时</small>`}</div>
      <div class="ag-hkpi__sub">${esc(noneKnown ? '尚无完整整点覆盖' : H.zeroHours.length ? `确无活动时段（${hourRanges(H.zeroHours)}）` : '已核整点均有活动')}</div></div>` : '';
    const items = host
      ? KINDS.map(([k, label]) => ({ name: label, color: host.color, kind: k, raw: mine.kinds[k], part: mine.parts[k], pick: 'data-only="all"', cov: cov[host.id] }))
      : activeCols.map(c => ({ name: c.h.name, color: c.h.color, kind: '', raw: c.s.total, part: c.s.display, pick: `data-pick="${c.h.id}"`, cov: cov[c.h.id] }));
    const maxV = Math.max(1, ...items.map(x => x.raw || 0));
    const shares = items.map(x => {
      const pct = x.raw > 0 ? Math.max(2, x.raw / maxV * 100) : 0;
      const val = x.raw == null ? (x.cov === 'missing' || lack.size ? unread : fog) : `${esc(hrs(x.part, x.raw))} h`;
      const fill = `<i class="${x.kind ? 'ag-hseg ' : ''}ag-hshare__fill${grow ? ' is-grow' : ''}"${x.kind ? ` data-kind="${x.kind}"` : ''} style="width:${pct}%"></i>`;
      return `<button type="button" class="ag-hbar ag-hshare" ${x.pick} style="--host:${x.color}" aria-label="${esc(`${x.name} ${x.raw == null ? '未读到' : `${hrs(x.part, x.raw)} 小时`}`)}">
        <span class="ag-hshare__name">${esc(x.name)}</span><span class="ag-hshare__track">${fill}</span><span class="ag-hshare__val">${val}</span></button>`;
    }).join('');
    return `<div class="ag-hday-side"><div class="ag-hkpis"><div class="ag-hkpi is-main"><div class="ag-hkpi__val">${bigTotal}</div><div class="ag-hkpi__sub">${esc(`${dayWord}${host ? ` ${host.name} ` : '叠加'}实干${covTag}`)}</div></div>${conc}${zeroKpi}</div><div class="ag-hshares">${shares}</div></div>`;
  }
  function day24h(p, H, host, isToday) {
    const dateTag = p?.date ? p.date.slice(5) : '', dayLabel = isToday ? '今天' : `昨天（${dateTag}）`;
    const subTitle = host ? `${dayLabel} ${host.name} 24 小时分时工时` : `${dayLabel} 24 小时总工时 + 三家各自时段`;
    if (!H) return `<div class="ag-h24 ag-h24--empty"><p class="tp-small">逐小时明细这一轮后台还没送来，暂只显示${isToday ? '今天' : '昨天'}汇总。</p></div>`;
    const peak = Math.max(...H.agg.map(a => a.mins / 60), 0), peakI = peak > 0 ? H.agg.findIndex(a => a.mins / 60 === peak) : -1;
    const yStep = peak <= 3 ? 1 : T.niceMax(peak / 3), yMax = Math.max(1, Math.ceil(peak / yStep - 1e-9) * yStep);
    const yTicks = Array.from({ length: Math.round(yMax / yStep) + 1 }, (_, i) => i * yStep);
    const ts = isToday && p?.as_of ? Date.parse(p.as_of) : NaN, bjNow = Number.isFinite(ts) ? new Date(ts + 8 * 3600000) : null;
    const nowClock = bjNow ? `${pad2(bjNow.getUTCHours())}:${pad2(bjNow.getUTCMinutes())}` : '';
    const nowPct = isToday ? Math.max(0, Math.min(100, (bjNow ? bjNow.getUTCHours() + bjNow.getUTCMinutes() / 60 : (H.currentHour ?? 0) + .5) / 24 * 100)) : null;
    const nowEdge = nowPct == null ? '' : nowPct < 8 ? ' is-left' : nowPct > 92 ? ' is-right' : '';
    const nowOverlay = nowPct != null ? `<div class="ag-h24-future" style="left:${nowPct}%">${100 - nowPct >= 14 ? '<span>今天未到时段</span>' : ''}</div>
      <div class="ag-h24-now${nowEdge}" style="left:${nowPct}%"><span>现在 ${esc(nowClock)}</span></div>` : '';
    const yHtml = yTicks.map(t => `<span style="bottom:${t / yMax * 100}%">${esc(T.dec(t))}</span>`).join('');
    const hLines = [...new Set([...yTicks, ...(yMax >= 1 ? [1] : [])])].map(t => `<i class="ag-h24-hline${t === 1 ? ' is-ref' : ''}" style="bottom:${t / yMax * 100}%"></i>`).join('');
    const colsHtml = H.agg.map(a => {
      const tip = hourDetail(a, host), hVal = a.mins / 60, barPct = hVal > 0 ? Math.min(100, hVal / yMax * 100) : 0;
      let inner = '';
      if (a.state === 'active') {
        const cap = a.running > 0 ? '<i class="ag-h24-cap" aria-hidden="true"></i>' : '';
        if (host) {
          const k = a.cells[0].c.kinds, segHtml = [...KINDS.map(([id]) => [id, k[id] || 0]), ['rest', k.unclassified || 0]]
            .filter(([, v]) => v > 0).map(([id, v]) => `<i class="ag-hseg" data-kind="${id}" style="flex:${v}"></i>`).join('');
          inner = `<span class="ag-h24-bar is-stack${grow ? ' is-grow' : ''}" style="height:${barPct}%;--host:${host.color}">${cap}${segHtml}</span>`;
        } else inner = `<span class="ag-h24-bar${grow ? ' is-grow' : ''}" style="height:${barPct}%">${cap}</span>`;
      } else if (a.state === 'zero') inner = '<i class="ag-h24-zero" aria-hidden="true"></i>';
      const peakIn = a.hasGap && barPct >= 66;
      const peakBadge = a.i === peakI && hVal >= .05 ? `<em class="ag-h24-peak${peakIn ? ' is-in' : ''}"${peakIn ? '' : ` style="bottom:calc(${barPct}% + 3px)"`}>${esc(hrs(Math.round(a.mins / 6), a.mins))}</em>` : '';
      const gapBadge = a.hasGap ? '<em class="ag-h24-gap" aria-hidden="true">缺</em>' : '';
      return `<button type="button" class="ag-h24-col is-${a.state}${a.hasGap ? ' has-gap' : ''}${a.partial && a.state === 'active' ? ' is-partial' : ''}" data-h24="${a.i}" data-tip="${esc(tip)}" aria-label="${esc(tip)}" title="${esc(tip)}">${gapBadge}${peakBadge}${inner}</button>`;
    }).join('');
    const xTicks = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(t => `<span class="${t % 6 ? 'is-sub' : ''}" style="left:${t / 24 * 100}%">${t === 0 || t === 24 ? `${t} 点` : t}</span>`).join('');
    const laneMax = Math.max(1, ...HOSTS.flatMap(h => (H.byHost[h.id] || []).map(c => c.mins / 60)));
    const lanesHtml = host ? '' : `<div class="ag-h24-lanes">${HOSTS.map(h => {
      const cells = H.byHost[h.id] || [], cTag = COV_TEXT[H.cov[h.id]];
      const strip = cells.map((c, i) => {
        const pct = c.mins > 0 ? Math.min(100, c.mins / 60 / laneMax * 100) : 0, tip = hourDetail(H.agg[i], null);
        const body = c.state === 'active' ? `<span class="ag-h24-lbar${grow ? ' is-grow' : ''}" style="height:${pct}%">${c.running ? '<i class="ag-h24-cap"></i>' : ''}</span>`
          : c.state === 'zero' ? '<i class="ag-h24-zero"></i>' : '';
        return `<span class="ag-h24-lcell is-${c.state}${c.hasGap ? ' has-gap' : ''}" data-h24="${i}" data-tip="${esc(tip)}" title="${esc(tip)}">${body}</span>`;
      }).join('');
      const lNow = nowPct != null ? `<div class="ag-h24-future" style="left:${nowPct}%"></div><i class="ag-h24-lnow" style="left:${nowPct}%"></i>` : '';
      return `<div class="ag-h24-lane" style="--host:${h.color}"><button type="button" class="ag-h24-lname" data-pick="${h.id}"><span><i class="tp-swatch"></i>${esc(h.name)}</span>${cTag ? `<small>${cTag}</small>` : ''}</button><div class="ag-h24-ltrack">${lNow}${strip}</div></div>`;
    }).join('')}</div>`;
    const hasRun = isToday || H.agg.some(a => a.running > 0);
    const legend = `<span class="ag-h24-legend" aria-hidden="true">${host
      ? KINDS.map(([id, lb]) => `<span><i class="ag-h24-sw ag-hseg" data-kind="${id}" style="--host:${host.color}"></i>${lb}</span>`).join('')
      : '<span><i class="ag-h24-sw is-all"></i>三家总叠加</span>'}<span><i class="ag-h24-sw is-zero"></i>确无活动 (0)</span><span><i class="ag-h24-sw is-part"></i>部分覆盖</span><span><i class="ag-h24-sw is-miss"></i>有缺数</span>${hasRun ? '<span><i class="ag-h24-sw is-run"></i>进行中</span>' : ''}${isToday ? '<span><i class="ag-h24-sw is-fut"></i>未到时段</span>' : ''}</span>`;
    return `<div class="ag-h24"><div class="ag-h24-head"><div class="ag-h24-title"><strong>${esc(subTitle)}</strong><span>${host ? '按普通对话 / 子代理 / 自动任务分色' : '上层正绿看三家合力，下层三条泳道对齐同一 0–24 点刻度看谁在干、谁在歇'}</span></div>${legend}</div>
      <div class="ag-h24-main"><div class="ag-h24-yaxis" aria-hidden="true"><small>小时</small>${yHtml}</div><div class="ag-h24-plot">${hLines}${nowOverlay}<div class="ag-h24-cols">${colsHtml}</div></div></div>
      <div class="ag-h24-xaxis" aria-hidden="true"><div></div><div class="ag-h24-xticks">${xTicks}</div></div>${lanesHtml}
      <div class="ag-h24-readout" role="status" aria-live="polite">悬停、点击或用方向键切到任意整点，看各家与三类明细（北京自然日 00:00–24:00）</div></div>`;
  }

  function gapNote(mine, gapHrs) {
    if (!(mine.missing > 0)) return '';
    const by = { finished_at: 0, started_at: 0, both: 0, session: 0 };
    for (const g of mine.gaps) {
      const n = known(g?.count) ? g.count : 0, f = Array.isArray(g?.fields) ? g.fields : [];
      const key = f.includes('started_at') && f.includes('finished_at') ? 'both' : f[0];
      if (n > 0 && Object.hasOwn(by, key)) by[key] += n;
    }
    const parts = [['finished_at', '缺结束时间'], ['started_at', '缺开始时间'], ['both', '缺开始和结束时间'], ['session', '缺原生会话归属']]
      .filter(([k]) => by[k] > 0).map(([k, lb]) => `${T.int(by[k])} 段${lb}`);
    const hrsTag = gapHrs.length ? `（涉及 ${gapHrs.slice(0, 3).join('、')}${gapHrs.length > 3 ? ' 等' : ''}）` : '';
    return (parts.length && sum(Object.values(by)) === mine.missing ? parts.join('，') : `${T.int(mine.missing)} 段起止时间没记全`) + hrsTag;
  }

  function render(d, viewer, only) {
    if (only !== lastOnly) { grow = true; lastOnly = only; }
    const m = model(d), p = m?.periods?.[period], isDay = period === 'today' || period === 'yesterday', isToday = period === 'today';
    const host = only ? HOSTS.find(h => h.id === only) : null, who = host ? ` ${host.name} ` : '三家';
    const since = m?.earliest ? `${T.day(m.earliest)} 起` : '一共', lead = period === 'all' ? since : PERIODS.find(x => x[0] === period)[1];
    const title = `${lead}${who}干了多少`.replace(/\s+干/, ' 干');
    const seg = `<div class="tp-seg ag-hseg-pick" role="group" aria-label="看哪一段">${PERIODS.map(([id, label]) =>
      `<button type="button" data-hperiod="${id}" aria-pressed="${period === id}">${label}</button>`).join('')}</div>`;
    const first = p?.earliest_record_at || m?.earliest, gap = period !== 'all' && Date.parse(p?.window_start) < Date.parse(first);
    const lag = isToday && m?.source && p?.as_of && Date.parse(p.as_of) - Date.parse(m.source) > 6e5 ? `对话和帮手只记到 ${T.when(m.source)}` : '';
    const dayBadge = period === 'yesterday' && p?.date ? `昨日 ${p.date.slice(5)} · 00:00–24:00` : '';
    const asof = [dayBadge || (p?.as_of && (last?.asof ? last.asof(p.as_of) : `截至 ${T.when(p.as_of)}`)), lag, gap && `${T.day(first)} 起才有记录`].filter(Boolean).join(' · ');
    const head = `<div class="tp-panel__head ag-hhead"><h2>${esc(title)}<small>三家实际在干的时间，同时在干的对话和帮手各算各的；只有确认还在做的才算到此刻，重启后没确认的只算到最后有记录的时刻</small></h2>
      <div class="ag-hside">${seg}${asof ? `<span class="tp-asof">${esc(asof)}</span>` : ''}</div></div>`;
    grow = grow && !!p;
    let body;
    if (!m) body = `<p class="tp-empty">${esc(last?.missing || '工时没记录。')}</p>`;
    else if (!p) body = `<p class="tp-empty">${esc(period === 'yesterday' ? '昨天的工时这一轮后台还没送来' : last?.gone?.(`${PERIODS.find(x => x[0] === period)[1]}的工时`) || U.waitMissing())}，先看“今天”或“全部”。</p>`;
    else {
      const lack = lackKinds(m, p);
      const cols = (host ? [host] : HOSTS).map(h => ({ h, s: scope(p.hosts?.[h.id]) }));
      const measured = cols.map(c => c.s).filter(s => s.total != null);
      if (!host) cols.push({ h: ALL, s: scope(p.total, measured.every(s => s.split) ? measured : []) });
      const rows = host ? cols : [cols.at(-1), ...cols.slice(0, -1)], mine = host ? cols[0].s : cols.at(-1).s;
      const anyRest = rows.some(r => r.s.rest > 0);
      const key = ([kind, label]) => `<span><span class="ag-hswatches">${rows.map(({ h }) => `<i class="ag-hseg" data-kind="${kind}" style="--host:${h.color}"></i>`).join('')}</span>${label}</span>`;
      const legend = `<p class="ag-hlegend" aria-hidden="true">${KINDS.map(key).join('')}${anyRest ? key(['rest', '没分出类']) : ''}</p>`;
      const span = (Date.parse(p.as_of) - Date.parse(period === 'all' ? first || p.window_start : p.window_start)) / 3600000;
      const one = v => v < 10 ? T.dec(Math.round(v * 10) / 10) : T.int(Math.round(v));
      const H = isDay ? parseHourly(p, host ? [host] : HOSTS, isToday) : null;
      const gone = last?.gone || (what => `${what}：${U.waitMissing()}`);
      const lackNote = lack.size ? `合计只算了${last?.offline ? '当时' : ''}读到的；${gone(`${host ? `${host.name} ` : '三家'}的${KINDS.filter(([k]) => lack.has(k)).map(([, label]) => label).join('、')}`)}` : '';
      const reason = isToday && m.todayGap, reasonNote = reason ? `没算全，因为 ${reason}${/[。.]\s*$/.test(reason) ? '' : '。'}` : '';
      const gapHrs = H ? H.agg.filter(a => a.missing > 0).map(a => `${pad2(a.i)}:00–${pad2(a.i + 1)}:00`) : [];
      const runAt = period === 'yesterday' ? '昨日 24:00 统计时' : p.as_of ? `${T.when(p.as_of)} 统计时` : '统计时';
      const notes = [
        !lack.size && mine.total > 0 && span >= .25 && `这 ${one(span)} 小时里平均同时 ${one(mine.total / 60 / span)} 个在干`,
        mine.total != null && '主对话等 Codex 这类帮手交回来的那段不算，帮手自己干的照算；没有对话编号的自动回执，只补同一家已经认出的时段以外的时间',
        mine.split && '自动任务这一行还算了各家自带的定时和后台程序开的对话；自动任务页只算派活程序派出的每一轮，所以两边的数可能对不上',
        mine.total != null && !mine.split && '这一段后台还没分出普通对话、子代理、自动任务，只有合计',
        mine.running > 0 && `${runAt}有 ${T.int(mine.running)} 件还在进行`,
        gapNote(mine, gapHrs),
      ].filter(Boolean);
      const said = [lackNote + (lackNote && reasonNote && !lackNote.endsWith('。') ? '。' : '') + reasonNote, notes.length ? `${notes.join('；')}。` : ''].filter(Boolean);
      const right = isDay ? daySummary(cols, mine, host, lack, span, one, isToday, H) : `${bars(rows, h => `${title} · ${h.name}`, lack)}${legend}`;
      body = `<div class="tp-grid ag-hgrid-wrap${host && !isDay ? ' is-one' : ''}${isDay ? ' is-day' : ''}"><div>${table(cols, cols.some(({ s }) => s.split && s.rest > 0), lack)}</div><div>${right}</div></div>
        ${isDay ? day24h(p, H, host, isToday) : ''}${said.length ? `<p class="tp-small ag-hnote">${said.map(esc).join('<br>')}</p>` : ''}`;
    }
    grow = false;
    return `<section class="tp-panel ag-hours" id="hours">${head}${body}</section>`;
  }

  function highlightHour(sec, el) {
    const idx = el?.dataset?.h24, box = sec?.querySelector('.ag-h24'), out = box?.querySelector('.ag-h24-readout');
    if (!box || idx == null) return;
    box.querySelectorAll('.is-hi').forEach(n => n.classList.remove('is-hi'));
    box.querySelectorAll(`[data-h24="${idx}"]`).forEach(n => n.classList.add('is-hi'));
    if (out && el.dataset.tip) out.textContent = el.dataset.tip;
  }
  window.AgentsHours = {
    html(d, viewer, opts = {}) { last = { d, viewer, only: opts.only || null, asof: opts.asof || null, missing: opts.missing || null, gone: opts.gone || null, offline: !!opts.offline, onPeriod: opts.onPeriod || null }; return render(d, viewer, last.only); },
    getPeriod() { return period; },
    today(d, hostId) {
      const m = model(d), p = m?.periods?.today;
      if (!m || !p) return { state: 'missing' };
      const lack = lackKinds(m, p), s = scope(p.hosts?.[hostId]), cov = p.hourly?.host_coverage?.[hostId], miss = lack.size > 0 || cov === 'missing';
      return s.total == null ? { state: miss ? 'unread' : 'empty' } : { state: 'ok', text: hrs(s.display, s.total), least: miss };
    },
    setPeriod(next) {
      const target = PERIODS.some(([id]) => id === next) ? next : DEFAULT_PERIOD;
      if (target !== period) { period = target; grow = true; }
    },
  };
  document.addEventListener('click', e => {
    const sec = document.getElementById('hours');
    if (!sec) return;
    const col = e.target.closest?.('[data-h24]');
    if (col && sec.contains(col)) { highlightHour(sec, col); return; }
    const b = e.target.closest?.('[data-hperiod]');
    if (!b || !last || !sec.contains(b) || b.dataset.hperiod === period) return;
    period = b.dataset.hperiod; grow = true;
    last.onPeriod?.(period);
    sec.outerHTML = window.LiveWait.againMarksHtml(render(last.d, last.viewer, last.only));
    const again = document.getElementById('hours');
    T.count(again);
    again.querySelector(`[data-hperiod="${period}"]`)?.focus({ preventScroll: true });
  });
  for (const ev of ['mouseover', 'focusin']) document.addEventListener(ev, e => {
    const col = e.target.closest?.('[data-h24]'), sec = document.getElementById('hours');
    if (col && sec?.contains(col)) highlightHour(sec, col);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const col = e.target.closest?.('.ag-h24-col'), sec = document.getElementById('hours');
    if (!col || !sec?.contains(col)) return;
    const next = Math.max(0, Math.min(23, Number(col.dataset.h24) + (e.key === 'ArrowRight' ? 1 : -1)));
    const target = sec.querySelector(`.ag-h24-col[data-h24="${next}"]`);
    if (target) { e.preventDefault(); target.focus({ preventScroll: true }); highlightHour(sec, target); }
  });
})();
