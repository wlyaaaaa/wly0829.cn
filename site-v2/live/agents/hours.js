// 三家实际工时来自 /agents 的 work_stats.today.activity，与 /home 同源。家别跟整页，时段独立。
(() => {
  'use strict';
  const T = window.LiveTape, U = window.LiveUI, { esc } = U;
  const { HOSTS, known } = T;
  const DEFAULT_PERIOD = 'all';   // 打开时选哪一段：本人定默认“全部”，要改只改这一处
  const PERIODS = [['today', '今天'], ['yesterday', '昨天'], ['d7', '近 7 天'], ['d30', '近 30 天'], ['all', '全部']];
  const KINDS = [['conversation', '普通对话'], ['subagent', '子代理'], ['automatic', '自动任务']];
  const ALL = { id: 'all', name: '全部', color: '#00a650' };
  const COV_TEXT = { missing: '的分时记录没读到', partial: '的工时只记到一部分' };
  // 从首页智能体卡“今天三家干了 N 小时”点进来带 ?hours=today：先选“今天”，和首页那个数对得上；直接打开照旧是默认
  const asked = new URLSearchParams(location.search).get('hours');
  let period = PERIODS.some(([id]) => id === asked) ? asked : DEFAULT_PERIOD, last = null, lastOnly, grow = true;

  const sum = values => values.reduce((total, value) => total + (value ?? 0), 0);
  const pad2 = n => String(n).padStart(2, '0');
  const hrs = (n, raw) => n === 0 && raw === 0 ? '0' : n === 0 && raw > 0 ? '＜0.1' : (n / 10).toLocaleString('zh-CN', { minimumFractionDigits: n < 1000 ? 1 : 0, maximumFractionDigits: 1 });
  const minsText = m => `${T.dec(m, 2)} 分钟`;
  const fog = '<span class="tp-fog">没记录</span>', unread = '<span class="tp-fog">没读到</span>';
  const least = html => `<span class="ag-hleast"><small>至少</small> ${html}</span>`;
  // 某一家（或全部）这一段：合计、三类、没分出类的。已确认的分项（含 0）即使合计为空也保留显示。
  function scope(x, hosts = []) {
    const total = known(x?.actual_minutes) ? x.actual_minutes : null, split = !!(x?.by_activity && typeof x.by_activity === 'object');
    const kinds = Object.fromEntries(KINDS.map(([k]) => { const v = x?.by_activity?.[k]?.actual_minutes; return [k, known(v) ? v : null]; }));
    const restMissing = x?.unclassified_missing_timing || 0;
    const classified = total != null && Object.values(kinds).some(known) && Math.abs(sum(Object.values(kinds)) - total) < .05;
    const rawRest = !split ? total : known(x.unclassified_minutes) ? x.unclassified_minutes
      : classified && !restMissing && !x.unclassified_in_progress ? 0 : null;
    const rest = rawRest ?? (total != null ? 0 : null);
    const amounts = { ...kinds, rest };
    const parts = Object.fromEntries(Object.entries(amounts).map(([k, v]) =>
      [k, v == null ? null : hosts.length && Math.abs(sum(hosts.map(host => host.amounts[k])) - v) < .05 ? sum(hosts.map(host => host.parts[k])) : Math.round(v / 6)]));
    const reconciled = total != null && Math.abs(sum(Object.values(kinds)) + (rest || 0) - total) < .05;
    const display = total == null ? null : split && reconciled ? sum(Object.values(parts)) : Math.round(total / 6);
    return { total, kinds, amounts, by: x?.by_activity, rest: rest || 0, rawRest, restMissing, split, parts, display, running: known(x?.in_progress) ? x.in_progress : 0, missing: known(x?.missing_timing) ? x.missing_timing : 0, gaps: Array.isArray(x?.timing_gaps) ? x.timing_gaps : [] };
  }
  function model(d) {
    const a = d.work_stats?.today?.activity;
    if (!a || typeof a !== 'object') return null;
    const periods = a.periods && typeof a.periods === 'object' ? a.periods : { today: a };
    return { periods, todayGap: a.gap, earliest: periods.all?.earliest_record_at || periods.all?.window_start, source: a.chat_source_at || null };
  }

  // 来源缺口不等于缺起止时间的段数。只给受影响的家、类别和对应合计标下限。
  function sourceGaps(m, p, selected) {
    const gaps = Array.isArray(p.source_gaps) ? [...p.source_gaps] : [];
    if (period === 'all' && m.periods.d30 && !p.history_through && !gaps.some(g => g.source === '历史工时')) {
      gaps.push({ source: '历史工时', reason: '这份统计没有注明是否计入了近 30 天以前的工时，合计只算已确认的部分。', unconfirmed: true });
    }
    return gaps.flatMap(g => {
      const sourceHost = HOSTS.find(h => h.name === g.source);
      const hosts = selected.filter(h => sourceHost ? h === sourceHost : !g.hosts?.length || g.hosts.includes(h.id));
      if (!hosts.length) return [];
      const kind = g.activity === 'unclassified' ? 'rest' : g.activity || ({ 自动任务回执: 'automatic', 帮手: 'subagent' })[g.source];
      const label = KINDS.find(([k]) => k === kind)?.[1];
      const who = hosts.length === HOSTS.length ? '三家' : hosts.map(h => h.name).join('、') + ' ';
      const what = label ? label + '工时' : (!sourceHost && g.source) || '工时';
      const reason = g.reason || '记录不全';
      return [{ hosts, kind, text: g.unconfirmed ? reason : `${who}的${what}没算全，${reason}${/[。.]\s*$/.test(reason) ? '' : '。'}` }];
    });
  }
  const partMissing = (s, k) => s.by?.[k]?.missing_timing || s.sources.some(g => !g.kind || g.kind === k);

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
    const partial = s => lack.size || s.missing || s.sources.length;
    const detail = (s, x) => {
      const missing = partMissing(s, x.k), n = s.parts[x.k];
      const duration = missing && !n ? minsText(x.v) : `${hrs(n, x.v)} 小时`;
      return `${x.label} ${missing ? '至少 ' : ''}${duration}`;
    };
    const line = r => {
      const parts = segs(r.s, r.h.color), pick = r.h.id === 'all' ? 'data-only="all"' : `data-pick="${r.h.id}"`;
      const empty = r.s.total == null || (r.s.total === 0 && partial(r.s));
      const tiny = partial(r.s) && !r.s.display && r.s.total > 0;
      const width = r.s.total > 0 ? `max(3px, ${pct(r.s.total)})` : '0%';
      const hours = empty ? '' : tiny ? minsText(r.s.total) : hrs(r.s.display, r.s.total);
      const [none, noneWord] = partial(r.s) ? [unread, '没读到'] : [fog, '没记录'];
      const prefix = partial(r.s) ? '至少' : '';
      const value = empty ? none : prefix ? `<small>${prefix}</small> <b>${esc(hours)}</b>` : `<b>${esc(hours)}</b>`;
      return `<button type="button" class="ag-hbar${r.h.id === 'all' ? ' is-all' : ''}" data-hours-host="${r.h.id}" ${pick} style="--host:${r.h.color}" aria-label="${esc(`${title(r.h)} ${empty ? noneWord : `${prefix && prefix + ' '}${hours}${tiny ? '' : ' 小时'}`}`)}">
        <span class="ag-hbar__name">${esc(r.h.name)}</span>
        <span class="ag-hbar__track"><span class="ag-hbar__fill${grow ? ' is-grow' : ''}" style="width:${width}">${parts.map(x =>
          `<i class="ag-hseg" data-kind="${x.k}" style="flex:${x.v}" title="${esc(`${r.h.name} · ${detail(r.s, x)}`)}"></i>`).join('')}</span>
          <span class="ag-hbar__num" style="left:${width}">${value}</span></span></button>`;
    };
    const grid = ticks.map(t => `<i class="ag-hgrid" style="left:${t / (max / 60) * 100}%"><span>${esc(T.dec(t))}</span></i>`).join('');
    return `<div class="ag-hchart${rows.some(r => partial(r.s)) ? ' is-least' : ''}"><div class="ag-hplot"><div class="ag-hgrids" aria-hidden="true">${grid}</div>${rows.map(line).join('')}</div>
      <p class="ag-hunit" aria-hidden="true">小时</p></div>`;
  }
  const ROW_HREF = { conversation: '/live/chats/', subagent: '/live/chats/', automatic: '/live/automation/' };
  function table(cols, rest, lack, hourly) {
    // 空项的原因按本家、本类取。别家缺计时不影响这一格，只有来源确认的零才写 0。
    const value = (n, raw, partial) => {
      const small = raw > 0 && n === 0;
      if (!small) return partial ? least(esc(hrs(n, raw))) : esc(hrs(n, raw));
      const minutes = minsText(raw);
      if (partial) return `<span class="tp-fog">至少</span><br><small>${esc(minutes)}</small>`;
      return `<span role="math" aria-label="小于 0.1 小时" title="小于 0.1 小时，实际 ${minutes}">＜0.1</span><small>${minutes}</small>`;
    };
    const cell = ({ s, h }, k) => {
      if (k === 'total') {
        const missing = lack.size || s.missing || s.sources.length || (h === ALL ? HOSTS : [h]).some(host => hourly?.cov[host.id] === 'missing');
        if (s.total == null || (missing && s.total === 0)) return missing ? unread : fog;
        return value(s.display, s.total, missing);
      }
      const raw = k === 'rest' ? s.rawRest : s.kinds[k];
      const part = s.by?.[k], missing = k === 'rest' ? s.restMissing : part?.missing_timing;
      const partial = missing || partMissing(s, k);
      // 历史来源不全时，已统计的分钟仍可全部归类。不能把别的来源缺口算成这格漏读。
      if (k === 'rest' && raw === 0 && partial && !missing && !s.sources.some(g => g.kind === k))
        return '<span class="tp-fog" title="已统计的工时都分了类，部分来源还没核全">—</span>';
      if (raw != null && s.parts[k] != null && !(partial && raw === 0)) return value(s.parts[k], raw, partial);
      if (missing > 0) {
        const gaps = s.gaps.filter(g => k === 'rest' ? g?.activity == null || g?.activity === 'unclassified' : g?.activity === k);
        const why = gapNote({ missing, gaps });
        return `<span class="tp-fog">${esc(why)}</span>`;
      }
      if (lack.has(k) || partial) return unread;
      if (s.total != null && Object.hasOwn(s.kinds, k) && Object.values(s.kinds).every(v => v == null)) return '<span class="tp-fog">只记了合计</span>';
      return part?.actual_minutes === null && part.missing_timing === 0 ? '<span class="tp-fog">缺工时明细</span>' : fog;
    };
    const head = cols.map(c => `<th scope="col" class="${c.h.id === 'all' ? 'is-all' : ''}" style="--host:${c.h.color}"><button type="button" class="ag-hpick" ${c.h.id === 'all' ? 'data-only="all"' : `data-pick="${c.h.id}"`} aria-pressed="${cols.length === 1 || c.h.id === 'all'}">${c.h.id === 'all' ? '' : '<i class="tp-swatch"></i>'}${esc(c.h.name)}</button></th>`).join('');
    const name = (k, label) => ROW_HREF[k] ? `<a class="ag-hrowlink" href="${ROW_HREF[k]}">${label}<span aria-hidden="true">›</span></a>` : label;
    const row = ([k, label]) => `<tr${k === 'total' ? ' class="is-sum"' : ''}><th scope="row">${name(k, label)}</th>${cols.map(c => `<td class="${c.h.id === 'all' ? 'is-all' : ''}">${cell(c, k)}</td>`).join('')}</tr>`;
    return `<table class="tp-table ag-htable"><thead><tr><th scope="col">类别</th>${head}</tr></thead><tbody>${[...KINDS, ...(rest ? [['rest', '没分出类']] : []), ['total', '合计']].map(row).join('')}</tbody></table>`;
  }

  // 解析 24 小时逐小时合同（periods.{today,yesterday}.hourly），区分活动 / 确零 / 部分覆盖 / 缺数 / 未到
  function parseHourly(p, activeHosts, isToday) {
    const raw = p?.hourly;
    if (!raw || raw.hours !== 24 || !raw.hosts || typeof raw.hosts !== 'object') return null;
    const currentHour = isToday ? (Number.isInteger(raw.current_hour) ? raw.current_hour : Number.parseInt(T.clock(p.as_of), 10)) : null;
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
        return { state: mins > 0 ? 'active' : !partial ? 'zero' : missing > 0 ? 'missing' : 'partial', mins, missing, running, kinds, partial };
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
    return { cov, currentHour, agg, zeroHours: agg.filter(a => a.state === 'zero').map(a => a.i) };
  }
  function hourRanges(hours) {
    const out = [];
    for (const h of hours) { const tail = out.at(-1); if (tail && tail[1] + 1 === h) tail[1] = h; else out.push([h, h]); }
    const text = out.slice(0, 3).map(([a, b]) => `${pad2(a)}:00–${pad2(b + 1)}:00`).join('、');
    return out.length > 3 ? `${text} 等 ${hours.length} 个小时` : text;
  }
  function hourDetail(a, host, future) {
    const slot = `${pad2(a.i)}:00–${pad2(a.i + 1)}:00`;
    if (a.state === 'future') return `${slot} · ${future}`;
    const qty = a.mins < 3 ? minsText(a.mins) : `${hrs(Math.round(a.mins / 6), a.mins)} 小时`;
    const head = a.state === 'zero' ? '确无活动（0 分钟）' : a.state === 'missing' ? '有缺数'
      : a.state === 'partial' ? '部分记录，已知为 0' : `${a.partial ? '至少' : '合计'} ${qty}`;
    const notes = [a.running && `统计时仍有 ${a.running} 件在进行`, host && a.missing && `缺 ${a.missing} 段`].filter(Boolean);
    const parts = host ? [...KINDS, ['unclassified', '没分出类']].flatMap(([id, label]) => {
      const v = a.cells[0].c.kinds[id];
      return id === 'unclassified' && !v ? [] : [`${label} ${v == null ? '工时未确认' : minsText(v)}`];
    }) : a.cells.map(({ h, c }) => `${h.name} ${c.state === 'missing' ? (c.missing ? `缺 ${c.missing} 段` : '缺数') : c.state === 'partial' ? '记录不全'
      : `${minsText(c.mins)}${c.missing ? `（缺 ${c.missing} 段）` : c.partial ? '（部分）' : ''}`}`);
    return [[slot, head, ...notes].filter(Boolean).join(' · '), ...parts].join('\n');
  }

  function day24h(p, H, host, isToday, day) {
    const historical = isToday && day !== '今天', future = historical ? '统计时尚未到' : '今天未到时段';
    if (!H) return `<p class="tp-small">这一轮还没收到逐小时明细，先看${day}汇总。</p>`;
    const slots = H.agg;
    const peak = slots.reduce((a, b) => a.mins >= b.mins ? a : b), high = peak.mins / 60;
    const step = high <= 3 ? 1 : T.niceMax(high / 3);
    // 给峰值留出独立的字高，时刻签在绘图区上方。
    const top = Math.max(1, Math.ceil(high / step) * step), scale = Math.max(top, high * 1.18);
    const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
    const yHtml = ticks.map(t => `<span style="bottom:${t / scale * 100}%">${T.dec(t)}</span>`).join('');
    const lines = [...new Set([...ticks, 1])].map(t => `<i class="ag-h24-hline${t === 1 ? ' is-ref' : ''}" style="bottom:${t / scale * 100}%"></i>`).join('');
    const clock = isToday && T.clock(p.as_of);
    const at = clock && clock.split(':').map(Number), now = at && (at[0] + at[1] / 60) / 24 * 100;
    const overlay = clock ? `<div class="ag-h24-future" style="left:${now}%">${now < 78 ? `<span>${future}</span>` : ''}</div>
      <div class="ag-h24-now" style="--now:${now}%"><span>截至 ${clock}</span></div>` : '';
    const kinds = [...KINDS];
    if (host && slots.some(a => a.cells[0].c.kinds.unclassified > 0)) kinds.push(['unclassified', '没分出类']);
    const key = (id, color, height) => `<i class="ag-hseg" data-kind="${id === 'unclassified' ? 'rest' : id}" style="--host:${color}${height ? `;height:${height}%` : ''}"></i>`;
    const colsHtml = slots.map(a => {
      const tip = hourDetail(a, host, future);
      let inner = '', height;
      if (a.state === 'active') {
        const parts = host ? kinds.map(([id]) => [id, host.color, a.cells[0].c.kinds[id]]) : a.cells.map(({h, c}) => [h.id, h.color, c.mins]);
        const active = parts.filter(([, , v]) => v > 0);
        // 每段都有底线，当前小时另留绿纹的位置。峰值签跟着实际柱顶走。
        height = `max(${a.mins / 60 / scale * 100}%, calc(${active.length} * var(--segment-min) + var(--stripe)))`;
        inner = `<span class="ag-h24-bar${grow ? ' is-grow' : ''}" style="height:${height}">${active.map(([id, color, v]) => key(id, color, v / a.mins * 100)).join('')}</span>`;
      } else if (a.state === 'zero') inner = '<i class="ag-h24-zero"></i>';
      const badge = a === peak && high > 0 ? `<em class="ag-h24-peak${grow ? ' is-grow' : ''}" style="bottom:calc(${height} + 3px)">${high < .05 ? '&lt;0.1' : hrs(Math.round(a.mins / 6), a.mins)}</em>` : '';
      return `<button type="button" class="ag-h24-col is-${a.state}${a.hasGap ? ' has-gap' : a.partial ? ' has-part' : ''}${a.i === H.currentHour ? ' is-current' : ''}" data-h24="${a.i}" aria-label="${esc(tip)}">${inner}${badge}</button>`;
    }).join('');
    const xTicks = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(t => `<span style="left:${t / 24 * 100}%">${t === 0 || t === 24 ? `${t} 点` : t}</span>`).join('');
    const colors = host ? kinds.map(([id, label]) => `<span>${key(id, host.color)}${label}</span>`)
      : HOSTS.map(h => `<button type="button" data-hours-host="${h.id}" data-pick="${h.id}">${key(h.id, h.color)}${h.name}</button>`);
    const statuses = [
      [H.zeroHours.length, 'zero', '确无活动'], [slots.some(a => a.partial && !a.hasGap), 'part', '部分记录'],
      [slots.some(a => a.hasGap), 'gap', '有缺数'], [clock, 'run', historical ? '统计时所在小时' : '当前小时'], [clock, 'future', historical ? '统计时未到' : '未到'],
    ].filter(([show]) => show).map(([, id, label]) => `<span><i class="is-${id}"></i>${label}</span>`);
    const hint = host ? '再点表头的名字，回到三家' : '点表头的名字，只看这一家';
    const peakText = high > 0 ? `${slots.some(a => a.partial) ? '已记录的' : ''}峰值 ${peak.i} 点 · ${high < .05 ? minsText(peak.mins) : hrs(Math.round(peak.mins / 6), peak.mins) + ' 小时'}` : '';
    return `<div class="ag-h24">
      <div class="ag-h24-title"><strong>${day}${host ? ` ${host.name}` : ''} 24 小时分时工时</strong><span>虚线为 1 小时</span></div>
      <div class="ag-h24-legend">${colors.join('')}${statuses.join('')}</div>
      <div class="ag-h24-main"><div class="ag-h24-yaxis" aria-hidden="true"><small>小时</small>${yHtml}</div>
        <div class="ag-h24-plot">${lines}${overlay}<div class="ag-h24-cols">${colsHtml}</div>
          <div class="ag-h24-readout" aria-hidden="true"></div>
          <div class="ag-h24-xticks" aria-hidden="true">${xTicks}</div>
        </div></div>
      <div class="ag-h24-foot"><span>${hint}</span><span>${esc(peakText)}</span></div></div>`;
  }

  function dayCoverage(H, host) {
    if (!H) return '';
    const hosts = host ? [host] : HOSTS;
    const coverage = Object.entries(COV_TEXT).map(([state, label]) => {
      const group = hosts.filter(h => H.cov[h.id] === state);
      return group.length ? `${group.length === 3 ? '三家' : group.map(h => h.name).join('、') + ' '}${label}` : '';
    }).filter(Boolean);
    if (H.zeroHours.length) coverage.push(`${hourRanges(H.zeroHours)} 确无活动`);
    return coverage.length ? coverage.join('，') + '。' : '';
  }

  function gapNote(mine, gapHrs) {
    const verb = gapHrs ? '没记下' : '缺';
    if (!(mine.missing > 0)) return '';
    const by = { finished_at: 0, started_at: 0, both: 0, session: 0 };
    for (const g of mine.gaps) {
      const n = known(g?.count) ? g.count : 0, f = Array.isArray(g?.fields) ? g.fields : [];
      const key = f.includes('started_at') && f.includes('finished_at') ? 'both' : f[0];
      if (n > 0 && Object.hasOwn(by, key)) by[key] += n;
    }
    const parts = [['finished_at', '结束时间'], ['started_at', '开始时间'], ['both', '起止时间'], ['session', '对话编号']]
      .filter(([k]) => by[k] > 0).map(([k, lb]) => `${T.int(by[k])} 段${verb}${lb}`);
    const hrsTag = gapHrs?.length ? `（涉及 ${hourRanges(gapHrs)}）` : '';
    return (parts.length && sum(Object.values(by)) === mine.missing ? (gapHrs ? '有 ' : '') + parts.join('，') : `${T.int(mine.missing)} 段起止时间没记全`) + hrsTag;
  }

  function render(d, viewer, only) {
    if (only !== lastOnly) { grow = true; lastOnly = only; }
    const m = model(d), p = m?.periods?.[period], isDay = period === 'today' || period === 'yesterday', isToday = period === 'today';
    const host = only ? HOSTS.find(h => h.id === only) : null, who = host ? ` ${host.name} ` : '三家';
    const dates = last?.dates || {};
    const since = m?.earliest ? `${T.day(m.earliest)} 起` : '一共', lead = period === 'all' ? since : dates[period] || PERIODS.find(x => x[0] === period)[1];
    const title = `${lead}${who}干了多少`.replace(/\s+干/, ' 干');
    const seg = `<div class="tp-seg ag-hseg-pick" role="group" aria-label="看哪一段">${PERIODS.map(([id, label]) =>
      `<button type="button" data-hperiod="${id}" aria-pressed="${period === id}">${dates[id] || label}</button>`).join('')}</div>`;
    const first = p?.earliest_record_at || m?.earliest, gap = period !== 'all' && Date.parse(p?.window_start) < Date.parse(first);
    const lag = isToday && m?.source && p?.as_of && Date.parse(p.as_of) - Date.parse(m.source) > 6e5 ? `对话和帮手只记到 ${T.when(m.source)}` : '';
    const dayBadge = period === 'yesterday' && p?.date ? `${dates.yesterday || '昨日 ' + p.date.slice(5)} · 00:00–24:00` : '';
    const asof = [dayBadge || (p?.as_of && (last?.asof ? last.asof(p.as_of) : `截至 ${T.when(p.as_of)}`)), lag, gap && `${T.day(first)} 起才有记录`].filter(Boolean).join(' · ');
    const head = `<div class="tp-panel__head ag-hhead${isDay ? ' is-day' : ''}"><h2>${esc(title)}<small>${host ? '' : '三家'}实际在干的时间，同时在干的对话和帮手各算各的</small></h2>
      <div class="ag-hside">${seg}${asof ? `<span class="tp-asof">${esc(asof)}</span>` : ''}</div></div>`;
    grow = grow && !!p;
    let body;
    if (!m) body = `<p class="tp-empty">${esc(last?.missing || '工时没记录。')}</p>`;
    else if (!p) body = `<p class="tp-empty">${esc(period === 'yesterday' ? `${lead}的工时这一轮后台还没送来` : last?.gone?.(`${PERIODS.find(x => x[0] === period)[1]}的工时`) || U.waitMissing())}，先看“${dates.today || '今天'}”或“全部”。</p>`;
    else {
      const lack = lackKinds(m, p);
      const selected = host ? [host] : HOSTS;
      const sources = isDay ? [] : sourceGaps(m, p, selected);
      const cols = selected.map(h => ({ h, s: scope(p.hosts?.[h.id]) }));
      const measured = cols.map(c => c.s).filter(s => s.total != null);
      if (!host) cols.push({ h: ALL, s: scope(p.total, measured.every(s => s.split) ? measured : []) });
      for (const { h, s } of cols) s.sources = sources.filter(g => h === ALL || g.hosts.includes(h));
      const rows = host ? cols : [cols.at(-1), ...cols.slice(0, -1)], mine = host ? cols[0].s : cols.at(-1).s;
      const anyRest = rows.some(r => r.s.rest > 0 || r.s.restMissing > 0);
      const key = ([kind, label]) => `<span><span class="ag-hswatches">${rows.map(({ h }) => `<i class="ag-hseg" data-kind="${kind}" style="--host:${h.color}"></i>`).join('')}</span>${label}</span>`;
      const legend = `<p class="ag-hlegend" aria-hidden="true">${KINDS.map(key).join('')}${anyRest ? key(['rest', '没分出类']) : ''}</p>`;
      const span = (Date.parse(p.as_of) - Date.parse(period === 'all' ? first || p.window_start : p.window_start)) / 3600000;
      const one = v => v < 10 ? T.dec(Math.round(v * 10) / 10) : T.int(Math.round(v));
      const H = isDay ? parseHourly(p, host ? [host] : HOSTS, isToday) : null;
      const gone = last?.gone || (what => `${what}：${U.waitMissing()}`);
      const lackNote = lack.size ? `合计只算了${last?.offline ? '当时' : ''}读到的；${gone(`${host ? `${host.name} ` : '三家'}的${KINDS.filter(([k]) => lack.has(k)).map(([, label]) => label).join('、')}`)}` : '';
      const reason = isToday && m.todayGap, reasonNote = reason ? `没算全，因为 ${reason}${/[。.]\s*$/.test(reason) ? '' : '。'}` : '';
      const gapHrs = H ? H.agg.filter(a => a.missing > 0).map(a => a.i) : [];
      const runAt = period === 'yesterday' ? `${dates.yesterday || '昨日'} 24:00 统计时` : p.as_of ? `${T.when(p.as_of)} 统计时` : '统计时';
      const concurrent = mine.total / 60 / span;
      const avg = !sources.length && !lack.size && !mine.missing && mine.total > 0 && span >= .25 ? `这 ${one(span)} 小时里，平均同时有 ${concurrent < .05 ? '＜0.1' : one(concurrent)} 个在干。` : '';
      const running = mine.running > 0 ? `${runAt}还有 ${T.int(mine.running)} 件在进行。` : '';
      const how = (mine.total != null ? '只有确认还在做的才算到统计时刻，重启后没确认的只算到最后有记录的时刻。主对话等 Codex 这类帮手交回来的那段不算，帮手自己干的照算。没有对话编号的自动回执，只补同一家已经认出的时段以外的时间。' : '') + (mine.split ? '“自动任务”还包括各家定时和后台程序开的对话。自动任务页只算派活程序派出的轮次。'
        : mine.total != null ? '这一段只有合计，还没分出普通对话、子代理和自动任务。' : '');
      const gapText = gapNote(mine, gapHrs), gaps = gapText && gapText + '，这些工时没计入合计。';
      const explain = lackNote + (lackNote && !lackNote.endsWith('。') ? '。' : '') + reasonNote;
      const note = (...parts) => parts.filter(Boolean).map(esc).join('<br>');
      const general = note(avg + running, how), coverage = note(dayCoverage(H, host) + explain, gaps);
      const split = isDay && general && coverage;
      const incomplete = sources.length || lack.size || mine.missing || explain || gaps;
      const foot = isDay ? (split ? `<span>${general}</span><span>${coverage}</span>` : general || coverage)
        : note(...new Set(sources.map(g => g.text)), explain, avg + how + running + gaps);
      const right = isDay ? day24h(p, H, host, isToday, lead) : `${bars(rows, h => `${title} · ${h.name}`, lack)}${legend}`;
      body = `<div class="tp-grid ag-hgrid-wrap${host ? ' is-one' : ''}${isDay ? ' is-day' : ''}"><div>${table(cols, cols.some(({ s }) => s.split && (s.rest > 0 || s.restMissing > 0)), lack, H)}</div><div>${right}</div></div>
        ${foot ? `<details class="tp-small ag-basis"><summary class="live-disclosure">同时进行的工作分别计时${incomplete ? '，缺记录的时段未计入' : ''} · <span>查看口径 ›</span></summary><p class="tp-small ag-hnote${split ? ' has-sides' : ''}">${foot}</p></details>` : ''}`;
    }
    grow = false;
    return `<section class="tp-panel ag-hours" id="hours">${head}${body}</section>`;
  }

  function highlightHour(sec, el) {
    const out = sec.querySelector('.ag-h24-readout');
    if (!out) return;
    sec.querySelector('.ag-h24-col.is-hi')?.classList.remove('is-hi');
    out.replaceChildren();
    if (!el) return;
    el.classList.add('is-hi');
    const i = Number(el.dataset.h24), left = i >= 12;
    out.classList.toggle('on-left', left);
    out.style.setProperty('--edge', `${(left ? 24 - i : i + 1) / 24 * 100}%`);
    const [head, ...items] = el.getAttribute('aria-label').replace(/(\d) (小时|分钟|段|件)/g, '$1\u00a0$2').split('\n');
    const swatches = sec.querySelectorAll('.ag-h24-legend .ag-hseg');
    const summary = document.createElement('strong');
    summary.textContent = head;
    out.append(summary);
    items.forEach((item, j) => {
      const part = document.createElement('span');
      part.append(swatches[j].cloneNode(), item.replace('分钟', '分'));
      out.append(part);
    });
    // 单家工时低于一小时时，峰顶会落在图中间，明细让开它。
    out.style.top = '';
    const peak = sec.querySelector('.ag-h24-peak')?.getBoundingClientRect();
    if (peak) {
      const r = out.getBoundingClientRect();
      if (r.left < peak.right && r.right > peak.left && r.top < peak.bottom && r.bottom > peak.top) {
        const y = peak.top - out.offsetParent.getBoundingClientRect().top;
        out.style.top = `${y > r.height + 4 ? y - r.height - 4 : y + peak.height + 4}px`;
      }
    }
  }
  window.AgentsHours = {
    html(d, viewer, opts = {}) { last = opts; return render(d, viewer, opts.only || null); },
    getPeriod() { return period; },
    restoreHour(col) { highlightHour(col.closest('#hours'), col); },
    today(d, hostId) {
      const m = model(d), p = m?.periods?.today;
      if (!m || !p) return { state: 'missing' };
      const lack = lackKinds(m, p), s = scope(p.hosts?.[hostId]), cov = p.hourly?.host_coverage?.[hostId], miss = s.missing > 0 || lack.size > 0 || cov === 'missing';
      return s.total == null || (miss && s.total === 0) ? { state: miss ? 'unread' : 'empty' } : { state: 'ok', text: hrs(s.display, s.total), least: miss, tiny: !s.display && s.total > 0 };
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
    if (sec.querySelector('.ag-h24-col.is-hi')) highlightHour(sec);
    const b = e.target.closest?.('[data-hperiod]');
    if (!b || !last || !sec.contains(b) || b.dataset.hperiod === period) return;
    period = b.dataset.hperiod; grow = true;
    last.onPeriod?.(period);
    b.focus({ preventScroll: true });
  });
  for (const ev of ['mouseover', 'focusin']) document.addEventListener(ev, e => {
    const col = e.target.closest?.('[data-h24]'), sec = document.getElementById('hours');
    if (col && sec?.contains(col)) highlightHour(sec, col);
  });
  for (const ev of ['mouseout', 'focusout']) document.addEventListener(ev, e => {
    const plot = e.target.closest?.('.ag-h24-cols');
    if (!plot || plot.contains(e.relatedTarget)) return;
    highlightHour(plot.closest('#hours'), ev === 'mouseout' ? plot.querySelector(':focus') : null);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && e.target.closest?.('.ag-h24-col')) highlightHour(e.target.closest('#hours'));
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const col = e.target.closest?.('.ag-h24-col'), sec = document.getElementById('hours');
    if (!col || !sec?.contains(col)) return;
    const next = Math.max(0, Math.min(23, Number(col.dataset.h24) + (e.key === 'ArrowRight' ? 1 : -1)));
    const target = sec.querySelector(`.ag-h24-col[data-h24="${next}"]`);
    if (target) { e.preventDefault(); target.focus({ preventScroll: true }); highlightHour(sec, target); }
  });
})();
