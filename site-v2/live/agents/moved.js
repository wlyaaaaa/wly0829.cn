// 实况智能体页的消息和技能统计，数据来自 /agents。时间段各自切换，家别跟随整页。
(() => {
  'use strict';
  const T = window.LiveTape, U = window.LiveUI, { esc } = U;
  const { HOSTS, list, known, int } = T;
  const PERIODS = [['all', '全部'], ['d7', '近 7 天'], ['d30', '近 30 天']], TOP = 5;
  const period = { talk: 'all', skills: 'all' };
  const drawn = new Set();
  let viewer = 'public', only = null, chips = () => '', skillsOpen = false, lastRefresh, asof = at => `截至 ${T.when(at)}`;
  const fam = id => HOSTS.find(h => h.id === id);
  const hostOf = v => HOSTS.find(h => h.id === String(v || '').toLowerCase() || h.name === v);
  const num = v => known(v) ? v : null;
  const you = () => T.you(viewer);
  const first = key => { const fresh = !drawn.has(key); drawn.add(key); return fresh; };
  const dateKey = s => typeof s !== 'string' || !s ? null : s.length > 10 ? T.dayKey(s) : s;

  const windowCount = w => !w ? { n: null, lower: false } : known(w.count) ? { n: w.count, lower: false } : known(w.recorded) ? { n: w.recorded, lower: true } : { n: null, lower: false };
  const earliest = dates => dates.filter(Boolean).sort()[0] || null;
  const startsOf = (providers, id) => Object.fromEntries(providers.map(p => [p.fam.id, dateKey(p.windows?.[id]?.start)]));
  function merge(providers) {
    const byDate = new Map();
    for (const p of providers) for (const r of list(p.days)) {
      const row = byDate.get(r.date) || { date: r.date, v: {} };
      row.v[p.fam.id] = num(r.count);
      byDate.set(r.date, row);
    }
    return [...byDate.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  const providersOf = s => list(s?.providers).filter(Boolean).map(p => ({ ...p, fam: hostOf(p.host) })).filter(p => p.fam);
  function talkModel(m) {
    const providers = providersOf(m), win = {};
    for (const [id] of PERIODS) {
      win[id] = { start: earliest(providers.map(p => dateKey(p.windows?.[id]?.start))), v: {}, lower: {}, starts: startsOf(providers, id) };
      for (const p of providers) { const c = windowCount(p.windows?.[id]); win[id].v[p.fam.id] = c.n; win[id].lower[p.fam.id] = c.lower; }
    }
    return { at: m.as_of, win, days: merge(providers.map(p => ({ ...p, days: list(p.days).filter(r => r.date) }))),
      today: { dates: Object.fromEntries(providers.map(p => [p.fam.id, dateKey(p.today?.date)])),
        v: Object.fromEntries(providers.map(p => [p.fam.id, num(p.today?.count)])) },
      last: Object.fromEntries(providers.map(p => [p.fam.id, p.last_at || null])), starts: Object.fromEntries(providers.map(p => [p.fam.id, dateKey(p.since)])),
      gaps: providers.filter(p => list(p.missing_months).length || list(p.unreadable_months).length).map(p => p.fam.name) };
  }
  const keepLabel = (labels, row) => {
    if (typeof row?.label !== 'string') return;
    const old = labels.get(row.label), kind = U.visitorFieldKind(row, ['$', 'label']);
    const secret = old?.secret || U.guideNameMasked(row, 'label');
    labels.set(row.label, { id: old?.id || row.skill_id, kind: old?.kind === 'hidden' ? 'hidden' : kind || old?.kind, secret });
  };
  function skillModel(s) {
    const providers = providersOf(s), win = {}, labels = new Map();
    const legacyLast = providers.some(p => 'last_recorded_at' in p) ? null : s.as_of;
    const time = value => Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T00:00:00+08:00' : value);
    for (const [id] of PERIODS) {
      const rows = new Map(), v = {}, own = {}, complete = {}, lower = {}, last = {}, onlyTop = [];
      for (const p of providers) {
        const w = p.windows?.[id], host = p.fam.id, covered = p.coverage_by_window?.[id];
        // 老回包只标整段历史是否有缺口，新回包逐段判断，首次使用日期不代表采集起点。
        lower[host] = covered == null ? p.lower_bound === true : !covered;
        v[host] = num(w?.count);
        const full = Array.isArray(w?.skills), items = list(full ? w.skills : w?.top).filter(t => t?.label);
        complete[host] = full && known(v[host]) && !s.invalid_ledger_rows && (covered ?? (p.lower_bound === false
          && (id === 'all' || time(p.since) <= time(w.start))));
        const stamp = p.last_recorded_at || legacyLast, at = Date.parse(stamp);
        if ((v[host] > 0 || items.length) && Number.isFinite(at) && (id === 'all' || at >= time(w.start))) {
          last[legacyLast ? 'all' : host] = stamp;
        }
        if (!full && items.length) onlyTop.push(p.fam.name);
        own[p.fam.id] = [...items].sort((a, b) => (num(b.count) || 0) - (num(a.count) || 0)).map(t => t.label);
        for (const t of items) { (rows.get(t.label) || rows.set(t.label, { name: t.label, v: {} }).get(t.label)).v[p.fam.id] = num(t.count); keepLabel(labels, t); }
        if (full) list(w?.top).forEach(t => keepLabel(labels, t));
      }
      const native = providers.find(p => p.fam.id === 'antigravity');
      const unverified = native?.windows?.[id]?.unverified_sources ?? (id === 'all' ? native?.unverified_sources : null);
      win[id] = { start: earliest(providers.map(p => dateKey(p.windows?.[id]?.start))), v, own, rows, complete, lower, last, onlyTop, unverified, starts: startsOf(providers, id) };
    }
    const cat = Array.isArray(s.catalog) ? s.catalog : Array.isArray(s.catalog?.skills) ? s.catalog.skills : null;
    const catalog = cat && [...new Set(cat.map(c => typeof c === 'string' ? c : c?.label).filter(c => typeof c === 'string' && c))];
    cat?.forEach(c => keepLabel(labels, c));
    return { refresh: num(s.refresh_seconds), win, catalog, labels,
      starts: Object.fromEntries(providers.map(p => [p.fam.id, dateKey(p.since)])),
      invalid: num(s.invalid_ledger_rows), href: '/live/records/?project=agents&section=skill_rows',
      through: Object.fromEntries(providers.map(p => [p.fam.id, p.recorded_through || null])), readAt: s.observed_at || s.as_of || null };
  }
  // —— 小零件 ——
  const sum = (v, keys) => keys.reduce((a, h) => a + (known(v?.[h.id]) ? v[h.id] : 0), 0);
  const partial = (v, keys, lower = {}) => keys.some(h => !known(v?.[h.id]) || lower[h.id]);
  const todayKey = () => T.dayKey(window.Live?.clock?.() ?? new Date().toISOString());
  const md = date => {
    const k = dateKey(date);
    if (!k) return '';
    return /^\d{4}-\d\d-\d\d$/.test(k) && k.slice(0, 4) === todayKey().slice(0, 4) ? k.slice(5) : k;
  };
  const sinceWord = start => start ? `${md(start)} 起` : '';
  const lead = (p, start) => p === 'all' ? (start ? sinceWord(start) : '一共') : PERIODS.find(x => x[0] === p)[1];
  const lastText = at => !at ? '' : /T/.test(at) ? `上次 ${T.when(at)}` : `上次 ${md(at)}`;
  const inWindow = (days, start) => start ? days.filter(r => r.date >= start) : days;
  function seg(key, start) {
    return `<div class="tp-seg" role="group" aria-label="看哪一段">${PERIODS.map(([id, label]) => `<button type="button" data-mperiod="${key}:${id}" aria-pressed="${period[key] === id}">${esc(id === 'all' && start ? `${label} · ${sinceWord(start)}` : label)}</button>`).join('')}</div>`;
  }
  const head = (key, title, start, cutoff) => `<div class="tp-panel__head"><h2>${title}</h2><div class="ag-mhead">${seg(key, start)}${cutoff ? `<span class="tp-asof">${esc(cutoff)}</span>` : ''}</div></div>`;
  const tone = id => only === id ? ' is-on' : only ? ' is-off' : '';
  function famRows(key, keys, v, unit, { lower = {}, last = {}, starts = {}, start = null } = {}) {
    return `<ul class="ag-fams">${keys.map(h => {
      const n = v?.[h.id], later = start && starts[h.id] && starts[h.id] > start ? `${md(starts[h.id])} 起才有记录` : '';
      const notes = [known(n) && n === 0 && last[h.id] && lastText(last[h.id]), later].filter(Boolean).join(' · ');
      return `<li><button type="button" class="ag-fam${tone(h.id)}" data-pick="${h.id}" data-host="${h.id}" aria-pressed="${only === h.id}" style="--host:${h.color}">
        <span class="ag-fam__name"><i class="tp-swatch"></i>${h.name}</span><span class="ag-fam__num">${known(n) ? `${lower[h.id] ? n ? '至少 ' : '已记 ' : ''}${int(n)} ${unit}` : esc(missingText())}${notes ? `<small>${esc(notes)}</small>` : ''}</span></button></li>`;
    }).join('')}</ul>`;
  }
  function stackCols(key, days, all, unit) {
    const W = 780, H = 250, padL = 36, padR = 8, w = W - padL - padR, n = Math.max(1, days.length);
    const f = only, keys = f ? all.filter(k => k.id === f) : all, max = T.niceMax(Math.max(1, ...days.map(r => sum(r.v, keys))));
    const xPos = i => padL + (i + .5) * w / n;
    const labels = days.map(r => ({
      text: /^\d{4}-\d\d-\d\d$/.test(r.date) ? r.date.slice(5) : md(r.date),
      year: /^\d{4}-/.test(r.date) ? r.date.slice(0, 4) : '',
      title: md(r.date),
    }));
    const axis = T.axisTicks(labels, { x: xPos, width: W, fontSize: 11, subFontSize: 10, minGap: 10, maxTicks: 12 });
    const extraB = axis.hasSub ? 14 : 0, svgH = H + extraB;
    const pad = { l: padL, r: padR, t: 24, b: 26 + extraB }, h = svgH - pad.t - pad.b;
    const y = v => pad.t + h - v / max * h, bw = Math.min(54, w / n * .62), grow = first(`cols-${key}`);
    let out = [0, .5, 1].map(k => `<line class="tp-gridline" x1="${pad.l}" x2="${pad.l + w}" y1="${y(max * k)}" y2="${y(max * k)}"/><text x="${pad.l - 6}" y="${y(max * k) + 4}" text-anchor="end">${int(max * k)}</text>`).join('');
    days.forEach((r, i) => {
      const cx = xPos(i); let top = pad.t + h;
      out += `<g${grow ? ` class="tp-grow" style="animation-delay:${i * 25}ms"` : ''}>`;
      for (const k of keys) {
        const v = known(r.v?.[k.id]) ? r.v[k.id] : 0, ph = v / max * h;
        if (ph <= 0) continue;
        top -= ph;
        out += `<rect class="ag-seg" data-pick="${k.id}" x="${cx - bw / 2}" y="${top}" width="${bw}" height="${ph}" fill="${k.color}"><title>${esc(`${md(r.date)} ${k.name} ${int(v)} ${unit}`)}</title></rect>`;
      }
      out += '</g>';
      const allSum = sum(r.v, keys), mine = f ? r.v?.[f] : null;
      const label = f ? (known(mine) ? int(mine) : '') : allSum > 0 ? int(allSum) : '';
      if (label !== '' && n <= 31) out += `<text class="ag-val${f ? ' is-focus' : ''}" x="${cx}" y="${top - 6}" text-anchor="middle"${f ? ` style="fill:${fam(f).color}"` : ''}>${label}</text>`;
    });
    out += axis.ticks.map(t => `<text x="${t.tx}" y="${H - 7}" text-anchor="${t.anchor}">${esc(t.text)}${t.sub ? `<tspan x="${t.tx}" dy="13" style="font-size:10px;fill:#8a897f">${esc(t.sub)}</tspan>` : ''}</text>`).join('');
    out += `<line class="tp-axis" x1="${pad.l}" x2="${pad.l + w}" y1="${pad.t + h}" y2="${pad.t + h}"/>`;
    return `<svg class="tp-chart ag-cols" viewBox="0 0 ${W} ${svgH}" role="img" aria-label="按天">${out}</svg>`;
  }
  const skillCount = (name, h, w) => {
    const n = w.rows.get(name)?.v[h.id];
    return n > 0 ? n : w.complete[h.id] && n !== null ? 0 : null;
  };
  const readSkillCount = (n, lower) => n == null ? '没采到' : `${n > 0 && lower ? '至少 ' : ''}${int(n)}`;
  function skillName(name, s, w) {
    const { id, kind, secret } = s.labels.get(name) || {}, tag = kind ? U.visitorLabel({ visitor_labels: { label: kind } }, 'label', '这个技能名', viewer) : '';
    const guide = !id || viewer === 'public' && secret ? null : window.AgentSkillGuides?.[id];
    const label = esc(name), href = Array.isArray(guide) ? T.path(guide[0]) : '';
    const alias = href && U.guideAlias(name, guide[2]);
    const note = alias ? `<span class="ag-guide-name">讲解：${esc(alias)} ›</span>` : '';
    const title = href ? `<a class="tp-link ag-skill-guide" href="${esc(href)}" data-guide-tip="${esc(guide[1])}">${label}${note}</a>` : label;
    return `<details id="skill-${esc(encodeURIComponent(name))}"><summary class="ag-hrow__name">${tag ? `<span class="ag-hrow__label">${title}</span>${tag}` : title}</summary>
      ${HOSTS.map(h => `<div>${h.name} ${readSkillCount(skillCount(name, h, w), w.lower[h.id])}</div>`).join('')}</details>`;
  }
  function bars(rows, keys, s, w) {
    const f = only, { lower } = w, max = Math.max(1, ...rows.map(r => sum(r.v, keys)));
    return `<div class="ag-hrows">${rows.map(r => {
      const all = sum(r.v, keys), missing = keys.some(h => skillCount(r.name, h, w) == null);
      const right = `<b${f ? ` style="color:${fam(f).color}"` : ''}>${readSkillCount(all || (missing ? null : 0), missing || keys.some(h => lower[h.id]))}</b>${f && (all || !missing) ? '<small>次</small>' : ''}`;
      const segs = keys.filter(k => r.v?.[k.id] > 0).map(k => {
        const tip = esc(`${r.name} · ${k.name} ${readSkillCount(r.v[k.id], lower[k.id])} 次`);
        return `<button type="button" class="ag-hseg${lower[k.id] ? ' is-lower' : ''}" data-pick="${k.id}" style="flex:${r.v[k.id]};--fill:${k.color}" title="${tip}" aria-label="${tip}"></button>`;
      }).join('');
      return `<div class="ag-hrow">${skillName(r.name, s, w)}
        <span class="ag-hrow__track"><span class="ag-hrow__fill" style="width:${all / max * 100}%">${segs}</span></span><span class="ag-hrow__num">${right}</span></div>`;
    }).join('')}</div>`;
  }
  const bigNum = (key, value, f, lower) => `<b${f ? ` style="color:${fam(f).color}"` : ''}>${lower ? '<small>至少</small>' : ''}${T.big(value, `${key}-${period[key]}-${f || 'all'}`)}</b>`;

  // —— 一、你跟三家说了多少 ——
  function talkSection(t, summaryAt) {
    const key = 'talk', p = period[key], w = t.win[p], f = only, days = inWindow(t.days, w.start);
    const hosts = f ? [fam(f)] : HOSTS, value = sum(w.v, hosts), lower = partial(w.v, hosts, w.lower);
    const incomplete = lower && !value && (hosts.some(h => known(w.v[h.id])) ? '已记 0 句，记录不全' : f ? `${fam(f).name} 的句数没读到` : '三家的句数没读到');
    const missing = hosts.filter(h => !known(t.today.v[h.id])).map(h => h.name);
    const read = hosts.filter(h => known(t.today.v[h.id]));
    const lastAt = f ? t.last[f] : Object.values(t.last).filter(Boolean).sort().at(-1);
    const to = f ? `跟 ${fam(f).name} ` : '';
    const now = T.dayKey(window.Live?.clock?.() ?? new Date().toISOString()), cutoff = T.dayKey(t.at);
    const fallback = Object.values(t.today.dates).some(Boolean) ? '' : cutoff;
    const dateOf = h => t.today.dates[h.id] || fallback;
    const daysRead = new Set((read.length ? read : hosts).map(dateOf));
    const date = daysRead.size === 1 && [...daysRead][0];
    const label = day => day === now ? '今天' : day ? md(day) : '日期未确认';
    const todayN = date && read.length ? sum(t.today.v, read) : null;
    const cutoffText = cutoff !== date ? label(date)
      : (date === now && !U.offline?.() ? '今天到 ' : '截至 ') + U.cutoffStamp(t.at);
    const todayText = !date ? hosts.map(h => known(t.today.v[h.id])
      ? `${h.name} ${label(dateOf(h))} ${int(t.today.v[h.id])} 句` : `${h.name} 的句数没读到`).join('，')
      : `${cutoffText} ` + (missing.length
        ? `${read.length ? `${read.map(h => h.name).join('、')} ${read.length > 1 ? '共 ' : ''}${int(todayN)} 句，` : ''}${missing.join('、')} 的句数没读到`
        : todayN > 0 || date !== now ? `${to}说了 ${int(todayN)} 句` : `还没${to}说${lastAt ? ` · ${lastText(lastAt)}` : ''}`);
    return `<section class="tp-panel ag-moved" id="talk">${head(key, `${you()}跟三家说了多少`, t.win.all.start, asof(t.at, summaryAt))}
      <div class="tp-grid ag-mgrid"><div class="ag-mleft">
        <p class="ag-mbig">${esc(lead(p, f ? w.starts[f] || w.start : w.start))}${incomplete ? ` ${esc(incomplete)}` : `${you()}${esc(to)}<span class="ag-mbig__tail">说了 ${bigNum(key, value, f, lower)} 句</span>`}</p>
        ${famRows(key, HOSTS, w.v, '句', { lower: w.lower, last: t.last, starts: t.starts, start: p === 'all' ? w.start : null })}
        ${todayText ? `<p class="tp-small ag-mtoday">${esc(todayText)}</p>` : ''}</div>
        <div>${days.length ? stackCols(key, days, HOSTS, '句') : '<p class="tp-empty">这段时间没有按天的记录。</p>'}${chips()}</div></div>
      <p class="tp-small ag-mnote">按原话存档里${you()}发给每家的消息算，一条算一句，北京时间零点分天。${days.length && w.start && days[0].date > w.start ? `按天的柱子从 ${esc(md(days[0].date))} 起，更早的只算在合计里。` : ''}${t.gaps.length ? `${esc(t.gaps.join('、'))} 有几个月的档案缺了或读不了，只算了读到的句数。` : ''}</p></section>`;
  }
  // —— 二、三家常用的技能 ——
  let missingText = () => U.waitMissing();
  function skillSection(s, summaryAt, stale) {
    const key = 'skills', p = period[key], w = s.win[p], f = only;
    const every = f ? (w.own[f] || []) : [...w.rows.values()].sort((a, b) => sum(b.v, HOSTS) - sum(a.v, HOSTS)).map(r => r.name);
    const hs = f ? HOSTS.filter(h => h.id === f) : HOSTS;
    const nativeCount = hs.some(h => h.id === 'antigravity') && known(w.v.antigravity) ? w.v.antigravity : null;
    const lower = hs.filter(h => w.lower[h.id] && w.v[h.id] > 0 && h.id !== 'antigravity').map(h => h.name);
    const partialZero = id => w.v[id] === 0 && (w.lower[id] || s.invalid > 0);
    const zeros = hs.filter(h => partialZero(h.id) && h.id !== 'antigravity').map(h => h.name);
    const missing = hs.filter(h => !known(w.v[h.id]) && !w.own[h.id]?.length).map(h => h.name);
    const names = missing.length === hs.length ? every : [...new Set([...every, ...(s.catalog || [])])];
    const unused = names.filter(n => hs.every(h => skillCount(n, h, w) === 0));
    const visible = names.filter(n => !unused.includes(n));
    const hidden = Math.max(0, visible.length - TOP) + unused.length, fold = U.shouldFold(hidden);
    const rows = (skillsOpen || !fold ? visible : visible.slice(0, TOP)).map(n => w.rows.get(n) || { name: n, v: {} });
    const total = f ? w.v[f] : null;
    const line = !f || partialZero(f) ? '' : known(total) ? `${fam(f).name} ${lead(p, w.starts[f] || w.start)}一共用了${w.lower[f] ? '至少' : ''} ${int(total)} 次技能${total === 0 ? '' : `，用到 ${every.length} 个`}` : rows.length ? `${fam(f).name} 这段时间的技能没采到` : '';
    const more = fold ? `<button type="button" class="ag-more ag-skillmore" data-skills-more aria-expanded="${skillsOpen}">${skillsOpen ? '收起' : `另 ${hidden} 个技能`}<span class="tp-chev" aria-hidden="true"></span></button>` : '';
    const never = (skillsOpen || !fold) && unused.length ? `<div class="ag-unused"><p class="ag-unused__head">没用过的 ${unused.length} 个</p><div class="ag-hrows">${unused.map(n =>
      `<div class="ag-hrow is-unused">${skillName(n, s, w)}<span class="ag-hrow__track"></span><span class="ag-hrow__num"><b>没用过</b></span></div>`).join('')}</div></div>` : '';
    const later = hs.filter(h => p === 'all' && s.starts[h.id] && w.start && s.starts[h.id] > w.start).map(h => `${h.name} ${md(s.starts[h.id])} 起才有记录`);
    const behind = hs.filter(h => Date.parse(s.readAt) - Date.parse(s.through[h.id]) > 864e5).map(h => `${h.name} 只记到 ${T.when(s.through[h.id])}`);
    const lag = behind.length ? `${behind.join('、')}，之后用的还没入账` : '';
    const native = nativeCount == null ? '' : `Antigravity 只算能对上会话的技能读取：已确认 ${int(nativeCount)} 次${w.unverified > 0 ? `，另有 ${int(w.unverified)} 条对不上、没算进来` : ''}`;
    // 各家记录都缺时上面空着那句已经说了，这里不再写一遍
    const scopeNote = viewer === 'public' && s.catalog ? '这一版的总数和用量只算能公开的技能' : '';
    const notes = [scopeNote, line, lag, ...later, native, w.onlyTop.length ? `${w.onlyTop.join('、')} 只给了用得最多的 5 个，别的技能这一家那一段没画` : '',
      zeros.length ? `${zeros.join('、')} 已确认 0 次，记录不全` : '',
      missing.length && missing.length < hs.length ? `${missing.join('、')} 的技能这段时间还没采到` : '', lower.length ? `${lower.join('、')} 只记得到能确认的，写的是至少` : '',
      known(s.invalid) && s.invalid > 0 ? `技能记录里有 ${int(s.invalid)} 行坏了，没算进来` : ''].filter(Boolean);
    if (s.refresh > 0) lastRefresh = { seconds: s.refresh, at: s.readAt };
    const seconds = lastRefresh?.seconds;
    const interval = seconds > 0 && (seconds % 60 ? `${seconds} 秒` : `${int(seconds / 60)} 分钟`);
    const old = (stale || !(s.refresh > 0)) && U.cutoffStamp(lastRefresh?.at);
    const cadence = interval ? `每 ${interval}汇总一次${old ? `（按 ${old} 的设置）` : ''}` : '';
    const latest = f ? w.last[f] : Object.values(w.last).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    const reading = [asof(s.readAt, summaryAt), cadence, latest && `${f ? fam(f).name + ' ' : ''}最近一条技能记录在 ${T.when(latest)}`].filter(Boolean).join(' · ');
    const title = s.catalog ? `三家常用的技能 · 共 ${int(s.catalog.length)} 个` : '三家常用的技能';
    return `<section class="tp-panel ag-moved" id="skills-used">${head(key, title, s.win.all.start, reading)}
      ${chips()}
      ${rows.length ? bars(rows, hs, s, w)
        : `<p class="tp-empty">${missing.length === hs.length ? esc(missingText('这段时间的技能统计')) : '这段时间没记到用过技能。'}</p>`}${never}${more}
      <div class="ag-mfoot"><p class="tp-small">${notes.length ? `${esc(notes.join('；')).replace(/(?:\d{4}-)?\d{2}-\d{2} 起才有记录|没算进来/g, '<span class="ag-keep">$&</span>')}。` : ''}</p>${T.link(s.href, '全部技能 ›')}</div></section>`;
  }
  window.AgentsMoved = {
    html(d, kind, opts = {}) {
      if (viewer !== kind) lastRefresh = undefined;
      viewer = kind; only = opts.only || null; chips = opts.chips || (() => ''); missingText = opts.missing || (() => U.waitMissing()); if (opts.asof) asof = opts.asof;
      return [d.message_stats && talkSection(talkModel(d.message_stats), d.at), d.skill_stats && skillSection(skillModel(d.skill_stats), d.at, opts.stale)].filter(Boolean).join('');
    },
    click(target) {
      const p = target.closest('[data-mperiod]'), more = target.closest('[data-skills-more]');
      if (p) { const [key, id] = p.dataset.mperiod.split(':'); period[key] = id; return `[data-mperiod="${key}:${id}"]`; }
      if (more) { skillsOpen = !skillsOpen; return '[data-skills-more]'; }
      return null;
    },
  };
})();
