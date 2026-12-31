// 功耗：正常的一组一行，点开看功耗曲线、场景和电源细项。
(() => {
  'use strict';
  const V = window.LiveViz, C = window.LiveChart, D = window.LiveDetail, S = window.LiveStat, U = window.LiveUI, $ = (id) => document.getElementById(id);
  const sync = C.sync();
  let data = null, at = null, read = {}, powerViewer, gameSession = null, gameViewer, renderGame;
  let foreground, renderActivity, peak, waitingForActivity = true;
  const off = () => !!window.LiveUI.offline?.();
  const unread = (source, nextAt = read.nextAt) => off() ? U.offlineCardText() : !data || source?.state === 'computing' || source?.q === 'warming' ? U.waitWord : U.waitMissing(nextAt, source?.gap || source?.reason, read.readFailed || failed(source));
  const energy = (v) => v == null ? unread() : `${v > 0 && v < 0.01 ? v : Number(v.toFixed(Math.abs(v) < 10 ? 2 : 1))} 度`;
  const unit = (v, u) => u === '度' || u === 'kWh' ? energy(v) : C.value(v, u) ?? unread();
  const fig = (key, label, value, u, source, field = key) => S.figure({ key, label: U.sp(label), value, unit: u, text: value == null ? unread(source) : ['度', 'kWh'].includes(u) ? energy(value) : undefined }, source, field);
  const row = (key, name, value, u, sub = '', source, field = key) => S.row({ key, name: U.sp(name), value, text: value == null ? unread(source) : unit(value, u), sub }, source, field);
  const L = (id, label) => ({ id, label });
  const basis = (d, key) => d?.[key]?.basis || d?.blocks?.[key]?.basis || 'components';
  const totalTitle = (d) => window.LiveUI.sp(d?.power?.series?.find((s) => s.id === 'total')?.label || (basis(d, 'power') === 'wall' ? '实时整机总功耗' : '部件功耗合计（估算）')).replace(/\s*[（(]W[)）]/g, '').replace(/^实时/, off() ? '' : '实时');
  const kind = (d, key) => basis(d, key) === 'wall' ? '整机' : '部件';
  const note = (el, text) => { const p = document.createElement('p'); p.className = 'vz-note'; p.textContent = text; p.hidden = true; el.append(p); return p; };
  function todayPeak(s) {
    const f = fig('peak', powerDay(data) + '峰时', s?.today_peak_kwh, '度', s, 'today_peak_kwh');
    const hour = new Date(instant(summaryCutoff(data)) + 8 * 3600000).getUTCHours();
    return s?.today_peak_kwh === 0 && hour < 8 ? { ...f, text: '还没到峰时' } : f;
  }
  function energyDays(d) {
    const pack = d?.days, block = blockMeta(d, 'days'), series = pack?.series?.find((s) => s.id === 'energy');
    const days = new Map(), lastRead = cutoff(block) ?? pack?.at ?? pack?.to, lastDay = dayOf(lastRead);
    for (const [t, value] of [...(series?.points || [])].sort((a, b) => a[0] - b[0])) {
      const day = beijing(t * 1000).slice(0, 10), asOf = pack.as_of_by_day?.[t];
      days.set(day, { day, value, asOf, at: dayOf(asOf) ? asOf : lastDay === day ? lastRead : null });
    }
    const list = [...days.values()].slice(-30), latest = list.at(-1), s = d?.summary, tag = blockMeta(d, 'summary');
    const read = cutoff(tag), window = tag.window, end = window?.to ?? read, commonBasis = tag.basis;
    if (!latest || !Number.isFinite(s?.today_kwh) || !['wall', 'components'].includes(commonBasis)
      || commonBasis !== (series?.basis ?? pack?.basis ?? block?.basis) || failed(s) || failed(tag)
      || [s, tag].some((b) => ['computing', 'stale', 'unknown'].includes(b?.state) || ['unknown', 'stale'].includes(b?.q) || b?.stale || S.partial(b, 'today_kwh'))
      || [read, end, latest.at].some((t) => dayOf(t) !== latest.day)
      || (window?.from != null && instant(window.from) !== instant(`${latest.day}T00:00:00+08:00`))) return list;
    if (instant(end) === instant(latest.at) && Number.isFinite(latest.value) && energy(s.today_kwh) !== energy(latest.value)) latest.source = '同一截止电量与当天摘要不一致，待复核';
    if (instant(end) > instant(latest.at) || latest.value == null && instant(end) === instant(latest.at)) Object.assign(latest, { value: s.today_kwh, at: end, source: '当天摘要' });
    return list;
  }
  const blockMeta = (d, key) => Array.isArray(d?.[key]) ? d?.blocks?.[key] : { ...d?.blocks?.[key], ...d?.[key] };
  const cutoff = (b) => b?.at ?? b?.source_at;
  const failed = (b) => !!b?.error || [b?.state, b?.q].some((v) => ['error', 'failed', 'unavailable'].includes(v));
  const instant = (v) => typeof v === 'string' && /T\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/.test(v) ? Date.parse(v) : NaN;
  const beijing = (ms) => new Date(ms + 28800000).toISOString();
  const dayOf = (v) => Number.isFinite(instant(v)) ? beijing(instant(v)).slice(0, 10) : '';
  function summaryCutoff(d) {
    const b = blockMeta(d, 'summary');
    return b.window?.to || cutoff(b) || d?.at || at;
  }
  const shortDay = (day, ref = beijing(Date.now()).slice(0, 10)) => day && ref && day.slice(0, 4) === ref.slice(0, 4) ? day.slice(5) : day;
  const powerDay = (d) => {
    const day = dayOf(summaryCutoff(d)), today = beijing(Date.now()).slice(0, 10);
    return day && day !== today ? shortDay(day, today) + ' ' : '今天';
  };
  function stamp(t, day = beijing(Date.now()).slice(0, 10)) {
    const date = dayOf(t), today = beijing(Date.now()).slice(0, 10);
    return date && `${date === day ? '' : shortDay(date, day || today) + ' '}${window.LiveUI.time(t)}`;
  }
  function dayParts(d) {
    const s = blockMeta(d, 'summary'), end = s.window?.to || cutoff(s);
    if (!dayOf(end)) return [];
    const start = instant(`${dayOf(end)}T00:00:00+08:00`) / 1000, stop = instant(end) / 1000;
    const morning = start + 8 * 3600, night = start + 22 * 3600;
    const time = beijing(instant(end)).slice(11, 19).replace(/:00$/, ''), hour = Number(time.slice(0, 2));
    const periods = [
      ['today_valley_kwh', hour < 8 ? `00:00–${time}` : stop <= night ? '00:00–08:00' : `00:00–08:00 和 22:00–${time} 合计`,
        [[start, Math.min(stop, morning)], ...(stop > night ? [[night, stop]] : [])]],
      ['today_peak_kwh', hour < 22 ? `08:00–${time}` : '08:00–22:00', [[morning, Math.min(stop, night)]]],
    ].filter(([key, , ranges]) => Number.isFinite(s[key]) && ranges[0][1] > ranges[0][0]);
    if (!periods.some(([key]) => S.partial(s, key))) periods.sort(([a], [b]) => s[b] - s[a]);
    return periods;
  }
  function dayUse(d) {
    const s = blockMeta(d, 'summary'), periods = dayParts(d);
    if (!periods.length) return `每日${kind(d, 'days')}用电从零点累计`;
    const scope = basis(d, 'summary') === 'wall' ? '整机用电' : 'CPU 和显卡估算用电';
    return `${powerDay(d)}${scope}，` + periods.map(([key, label]) => `${key === 'today_peak_kwh' ? '峰时' : '谷时'} ${label} ${S.text(s, key, energy)}`).join('，');
  }
  // 只对照同一版已给出的前台时间带。空段可能是人离开、程序不在前 15 或记录缺失。
  const currentDay = () => gameViewer && gameViewer === powerViewer && gameViewer === window.Live.viewerKind() ? foreground?.rows?.day : null;
  function activePrograms(ranges) {
    const day = currentDay();
    if (!day?.spans?.length) return null;
    const start = instant(day.from) / 1000, end = instant(day.to) / 1000;
    if (!(end > start)) return null;
    const seconds = new Map();
    let blank = 0;
    for (const [from, to] of ranges) {
      blank += to - from;
      const first = day.spans.findLastIndex(([t]) => t <= from);
      for (let i = Math.max(0, first); i < day.spans.length; i++) {
        const [t, id] = day.spans[i];
        if (t >= to) break;
        const duration = Math.min(to, end, day.spans[i + 1]?.[0] ?? end) - Math.max(t, start, from);
        if (!(duration > 0) || id == null || !foreground.states?.[id]) continue;
        seconds.set(id, (seconds.get(id) || 0) + duration);
        blank -= duration;
      }
    }
    const rows = [...seconds].map(([id, duration]) => {
      const state = foreground.states[id], label = state.display_label ?? state.label;
      const keys = ['$', state.display_label == null ? 'label' : 'display_label'];
      const hidden = U.privateField(state) || U.visitorFieldKind(state, keys) === 'hidden';
      const text = typeof label === 'string' ? U.sp(U.programName(label)) : label;
      const name = U.fieldHtml(hidden ? { visibility: 'owner', value: text } : text, { kind: gameViewer, name: '前台程序' });
      return { duration, name: name.includes('live-mark') ? name : name + U.visitorLabel(state, keys, '前台程序', gameViewer) };
    });
    return { rows, blank, start, end };
  }
  function dayActivity() {
    const day = currentDay();
    if (!day?.spans?.length || !data) return '';
    const parts = dayParts(data).map(([key, , spans]) => {
      const section = activePrograms(spans);
      if (!section) return '';
      const tag = key === 'today_peak_kwh' ? '峰时' : '谷时';
      const [top, second] = section.rows.sort((a, b) => b.duration - a.duration);
      if (!top) return `${tag}没标出前台程序`;
      return `${tag}前台最久${top.duration === second?.duration ? '（并列）' : ''} · ${top.name} ${V.dur(top.duration)}` +
        (section.blank > .001 ? `，另有 ${V.dur(section.blank)}没标程序` : '');
    }).filter(Boolean);
    const end = day.to;
    const until = instant(end) < instant(summaryCutoff(data)) || U.isStale(foreground) ? `，截至 ${stamp(end)}` : '';
    return ` 前台只列在用时长前 15 的程序，离开电脑时不计${until}。` + (parts.length ? parts.join('；') + '。' : '');
  }
  function minuteActivity(t) {
    const minute = Math.floor(t / 60) * 60, section = activePrograms([[minute, minute + 60]]);
    if (!section) return waitingForActivity && !off() ? '正在读前台记录' : '这份数据没有可对照的前台记录';
    if (minute >= section.end) return `前台记录只到 ${stamp(foreground.rows.day.to)}`;
    if (minute + 60 <= section.start) return `前台记录从 ${stamp(foreground.rows.day.from)} 开始`;
    if (!section.rows.length) return '这分钟没标出前台程序';
    return `前台 · ${section.rows.map(r => r.name).join('、')}` + (section.blank > .001 ? '（只覆盖部分时段）' : '');
  }
  function powerActivity(card) {
    const intro = card.querySelector('.grp__said'), summary = card.querySelector('.grp__say');
    const comparison = document.createElement('span');
    let pointedAt = null;
    const onCurve = t => t != null && t >= instant(data?.power?.from) / 1000 && t <= instant(data?.power?.to) / 1000;
    function point(t) {
      pointedAt = onCurve(t) ? t : null;
      const time = pointedAt ?? peak?.maxAt;
      if (!data?.power || !Number.isFinite(time)) return U.html(summary, '', false);
      const title = pointedAt != null ? '' : `${peak.id === 'total' ? '' : peak.label + ' '}平均 ${V.fmt(peak.avg, 'W')}，最高 ${V.fmt(peak.max, 'W')} · `;
      U.html(summary, `${U.esc(title)}${stamp(new Date(time * 1000).toISOString())} · ${minuteActivity(time)}`, false);
    }
    sync.add({ surface: card, point, mark() {} });
    renderActivity = () => {
      U.html(comparison, dayActivity(), false);
      if (intro.textContent && !intro.contains(comparison)) intro.append(comparison);
      V.cardLineTitle(intro.parentElement);
      if (pointedAt != null && !onCurve(pointedAt)) sync.at(null);
      point(pointedAt);
    };
    return () => queueMicrotask(renderActivity);
  }
  function interval(key) {
    const b = blockMeta(data, key), w = b?.window, sampled = b?.source_at || b?.at;
    // 旧回包给峰谷和场景套了整页的窗口，不能把刷新时刻当作采样时刻。
    if (key === 'scenes' || key === 'periods') {
      if (!dayOf(sampled)) return '近 24 小时';
      if (instant(w?.to) !== instant(sampled)) return `近 24 小时，截至 ${stamp(sampled)}`;
    }
    const to = w?.to || cutoff(b);
    if (dayOf(w?.from) && dayOf(to)) return `${stamp(w.from, '')} 至 ${stamp(to, dayOf(w.from))}`;
    return dayOf(to) ? `截至 ${stamp(to)}` : '近 24 小时';
  }
  function readingNote(b, label, has, t = cutoff(b), day) {
    const when = has && stamp(t, day);
    const state = failed(b) ? `${label}更新失败${when ? `，保留到 ${when}` : has ? '，保留上次读数' : ''}` : when && (off() || window.LiveUI.isStale?.(b)) ? `截至 ${when}` : '';
    return [state, b?.gap && window.LiveUI.sp(b.gap)].filter(Boolean).join(' · ');
  }
  const gameFailed = (b) => read.readFailed || b?.read_error || failed(b?.state === 'unavailable' ? { ...b, state: '' } : b);
  const gameDay = t => {
    const day = beijing(t * 1000);
    const year = day.slice(0, 4) !== beijing(Date.now()).slice(0, 4) ? `${day.slice(0, 4)} 年 ` : '';
    return `${year}${+day.slice(5, 7)} 月 ${+day.slice(8, 10)} 日`;
  };
  const gameReasons = {
    hardware_not_recorded: '没有电脑硬件采样，无法对照帧数和功率',
    no_qualified_frames: '缺少可用的出帧记录',
    no_attributed_game_frames: '有出帧记录，但无法确认来自这款游戏',
    no_game_frame_counts: '记录里缺少游戏实际送出的帧数',
    frame_power_not_read: '这次没取到游戏和功率记录',
  };
  function dayGap(day) {
    const f = day?.frame_power, state = day?.game_state;
    if (!f || state === 'not_read' || day.state === 'not_read') return gameReasons.frame_power_not_read;
    if (state === 'no_game') {
      const partial = instant(day.at) < (day.day_start + 86400) * 1000 - 1;
      return partial ? `截至 ${U.time(day.at)} 没打游戏` : '没打游戏';
    }
    if (state === 'played' || f.game_seconds > 0) {
      const names = f.game_names || [], session = gameViewer === powerViewer && gameSession;
      const date = beijing(day.day_start * 1000).slice(0, 10);
      const match = session && [dayOf(session.start), dayOf(session.end)].includes(date);
      const titles = names.length ? names.join('、') : match && session.game_name;
      const title = titles ? `玩了${U.sp(titles)}` : '打过游戏';
      if (['no_same_sample_power', 'no_paired_game_power'].includes(f.reason)) {
        const when = match && (!names.length || names.includes(session.game_name))
          ? [stamp(session.start, date), stamp(session.end, date)].filter(Boolean).join('–') : '';
        return `${when ? when + ' ' : ''}${title}，缺同一时刻的 CPU 或显卡功率，算不出能效`;
      }
      return `${title}，${gameReasons[f.reason] || '没有能同时核对的游戏帧数和用电量'}`;
    }
    if (state === 'pending' || !state && f.game_recording_pending_spans?.length)
      return '前台记录还在写入，写完才能确认是否玩过游戏';
    if (f.game_unrecognized_seconds > 0) return '有些时段认不出前台程序，无法确认是否玩过游戏';
    if (!state && day.state === 'read' && f.game_seconds === 0 && f.game_recording_basis === 'foreground_or_usage'
      && !f.game_uncovered_spans?.length) return '没打游戏';
    return '前台和用机记录不全，无法确认是否玩过游戏';
  }
  function gameGaps(coverage, points) {
    const days = new Map((coverage || []).map(d => [d.day_start, d]));
    for (const [t] of points) if (!days.has(t)) days.set(t, null);
    const known = new Set(points.filter(([, v]) => Number.isFinite(v)).map(([t]) => t));
    const grouped = new Map();
    for (const [t, day] of days) {
      if (known.has(t)) continue;
      const reason = dayGap(day);
      if (!grouped.has(reason)) grouped.set(reason, []);
      const spans = grouped.get(reason), tail = spans.at(-1);
      if (tail && tail[1] + 86400 === t) tail[1] = t;
      else spans.push([t, t]);
    }
    return [...grouped].map(([reason, spans]) => {
      const dates = spans.map(([a, b]) => {
        if (a === b) return gameDay(a);
        const end = a + 86400 === b ? '、' : ' 至 ';
        return gameDay(a) + end + gameDay(b);
      });
      return `<div><dt>${dates.join('、')}</dt><dd>${U.esc(reason)}</dd></div>`;
    }).join('');
  }
  function gameBars(points) {
    const top = Math.max(...points.map(([, v]) => v));
    const scale = 10 ** Math.floor(Math.log10(top || 1));
    const limit = Math.ceil(top / scale) * scale || 1;
    const avg = points.reduce((sum, [, v]) => sum + v, 0) / points.length;
    const value = v => v > 0 && v < .1 ? '不到 0.1' : v.toFixed(1);
    return `<div class="efficiency-bars"><div><strong>每用 1 千焦能画多少帧</strong>
      ${points.length > 1 ? `<span>两天平均 ${value(avg)} 帧</span>` : ''}</div>
      ${points.map(([t, v]) => `<div><span>${gameDay(t)}</span><i aria-hidden="true"><i style="width:${100 * v / limit}%;${v ? '' : 'min-width:0'}"></i></i><b>${value(v)}</b></div>`).join('')}</div>`;
  }
  function carbonMonth(d) {
    const month = dayOf(cutoff(blockMeta(d, 'carbon'))).slice(0, 7);
    return month && month !== beijing(Date.now()).slice(0, 7) ? `${month.replace('-', ' 年 ')} 月` : '本月';
  }
  function carbonNote(d, has) {
    const b = blockMeta(d, 'carbon'), w = b.window, from = dayOf(w?.from), to = dayOf(w?.to);
    const range = has && w?.label === '当月' && from && to;
    const todayYear = beijing(Date.now()).slice(0, 4);
    const offset = from.slice(0, 4) === to.slice(0, 4) && from.slice(0, 4) === todayYear ? 5 : 0;
    const U = window.LiveUI, until = stamp(w?.to);
    const notes = readingNote(b, '月碳排', has).split(' · ').filter(note => !range ||
      note !== `截至 ${until}` && !U.sameCutoffNote(note, `数据截至 ${until}`) && !U.sameCutoffNote(note, `数据截至 ${stamp(w.to, '')}`));
    return [range && `统计时段 ${from.slice(offset)} ${U.time(w.from)} 至 ${to.slice(offset)} ${U.time(w.to)}`, ...notes].filter(Boolean).join(' · ');
  }
  const appName = (a) => a?.display_label || a?.name || (a?.hidden || a?.hidden_block || a?.visibility === 'owner' ? a : undefined);
  const appEnergy = (v) => v < 0.01 ? energy(v) : `${v.toFixed(Math.abs(v) < 10 ? 2 : 1)} 度`;
  function appRow(r, index) {
    const name = appName(r), key = typeof name === 'string' && typeof r.name === 'string' ? r.name : `app-${index}`;
    const front = S.text(r, 'seconds', V.dur);
    const sub = [r.avg_w == null ? '' : `它在前台时 CPU＋显卡平均 ${S.text(r, 'avg_w', (v) => unit(v, 'W'))}`, r.seconds == null ? front : `窗口在前台共 ${front}`].filter(Boolean).join(' · ');
    return { ...r, ...row(key, name, r.kwh, '度', sub, r, 'kwh'), name, text: r.kwh == null ? unread(r) : `同期用电 ${S.text(r, 'kwh', appEnergy)}`, hue: V.categoryHues[r.category] || 'stone' };
  }
  function share(kwh, total) {
    if (!total || kwh == null) return '';
    const pct = 100 * kwh / total;
    return pct > 0 && pct < 1 ? '＜1%' : `${Math.round(pct)}%`;
  }
  function appsNote() {
    return [
      '前台时长是这个程序的窗口在最前面的时间。人离开电脑、窗口还开着也算，所以通常比“使用时间”页的同一程序长。确认是游戏时，键鼠暂时没动也算在玩，所以不一定比“卡顿和游戏帧率”页长',
      '平均功率和同期用电都按它在前台时 CPU 和显卡的读数算，包含后台程序用电，无法据此判断单个程序耗了多少电',
      '缺前台记录时，无法判断当时哪个程序在前台。缺功率读数时，那段用电量未知'].filter(Boolean).map(window.LiveUI.sp).join('。') + '。';
  }
  function supplyNote(x) {
    const state = typeof x.supply_state === 'string' ? x.supply_state.replace(/^✅️?\s*/u, '✓︎ ').replace(/\s*·\s*估算$/, '') : '', { capacity_a: amps, warning_pct: warn, critical_pct: crit } = x.thresholds ?? {};
    if (!Number.isFinite(warn) || !Number.isFinite(crit)) return state;
    const rules = { 危险: `估算负载 ≥ ${crit}%`, 吃紧: `${warn}% ≤ 估算负载 < ${crit}%`, 安全: `估算负载 < ${warn}%` };
    const rule = rules[state.match(/危险|吃紧|安全/)?.[0]];
    return [state, rule && !state.replace(/\s+/g, '').includes(rule.replace(/\s+/g, '')) && rule, rule && Number.isFinite(amps) && !state.replace(/\s+/g, '').includes(`${amps}A`) && `容量 ${amps} A`].filter(Boolean).join(' · ');
  }
  function gameRange(pack) {
    return pack && { ...pack, series: pack.series?.map((s) => {
      const points = s.points.filter(([, v]) => v != null && Number.isFinite(v));
      return points.length > 1 ? { ...s, from: new Date(points[0][0] * 1000).toISOString(), to: new Date(points.at(-1)[0] * 1000).toISOString() } : s;
    }) };
  }
  function ranks(el, sections, text) {
    el.innerHTML = `<div${sections.length > 1 ? ' class="grp-split"' : ''}>${sections.map((s, i) => `<div><p class="grp-split__k">${s.title}</p><div data-rank="${i}"></div></div>`).join('')}</div>`;
    const views = sections.map((s, i) => { const host = el.querySelector(`[data-rank="${i}"]`); if (s.key === 'apps') host.dataset.appRank = ''; return V.block(host, V.rank(host, { show: Infinity, mark: !!s.mark, bar: s.bar !== false, keepNameOnlyRows: s.key === 'apps', more: (n) => `还有 ${n} 个` }), () => data, s.key); });
    const p = text ? note(el, '') : null;
    const missing = note(el, '');
    return { set: () => {
      const rows = sections.map((s) => s.rows()), names = rows.flatMap((r) => r?.filter((x) => x.value == null).map((x) => x.name) || []);
      rows.forEach((r, i) => { const shown = off() ? r?.filter((x) => x.value != null) : r; views[i].set(r?.length && !shown?.length ? null : shown ?? null); });
      for (const label of el.querySelectorAll('[data-app-rank] .vz-rank__label')) {
        const node = label.firstChild;
        const icon = node?.nodeType === Node.TEXT_NODE && /^([\p{Extended_Pictographic}\p{Regional_Indicator}]\S*)\s+/u.exec(node.textContent);
        if (!icon) continue;
        const mark = document.createElement('span');
        mark.className = 'power-app-icon';
        mark.textContent = icon[0];
        node.splitText(icon[0].length);
        node.replaceWith(mark);
      }
      el.querySelectorAll('.grp-split__k').forEach((n, i) => {
        const { title, key } = sections[i];
        n.textContent = (off() ? title.replace(/^此刻的/, '') : title) + (['scenes', 'periods', 'apps'].includes(key) ? ` · ${interval(key)}` : '');
      });
      missing.hidden = off() || !names.length; U.html(missing, missing.hidden ? '' : U.esc(`${[...new Set(names)].map(U.sp).join('、')}：${unread()}`));
      if (p) { p.textContent = typeof text === 'function' ? text() : text; p.hidden = !p.textContent || rows.every((r) => r == null); }
    } };
  }
  function carbonConversion(carbon) {
    const factor = carbon?.factor_kg_per_kwh, absorption = carbon?.kg_per_tree;
    const energy = Number.isFinite(factor) ? `每度电 ${factor} 千克二氧化碳` : '';
    const trees = Number.isFinite(absorption) ? `每棵树一年吸收 ${absorption} 千克` : '';
    const values = [energy, trees].filter(Boolean).join('、');
    return values ? `按${values}折算` : '';
  }
  function buildCarbon(el) {
    return ranks(el, [{ key: 'carbon', title: '按统计月份累计', bar: false, rows: () => {
      const x = data?.carbon;
      return x ? [row('co2', '碳排估算', x.co2_kg, 'kg CO₂', carbonNote(data, x.co2_kg != null), x, 'co2_kg'), row('tree', '折合树木', x.co2_kg == null ? null : x.trees, '棵', '', x, 'trees')] : null;
    } }], () => carbonConversion(data?.carbon));
  }
  function group(g, has) {
    const given = data?.groups?.find((x) => x.key === g.key);
    const figures = off() ? g.figures?.filter((f) => f.value != null || f.line) : g.figures;
    return { ...given, ...g, figures: figures?.some((f) => f.value != null || f.line || f.text && f.text !== '还没读到') ? figures : [], line: has ? g.line : '', level: given?.level, reason: ['red', 'yellow'].includes(given?.level) ? window.LiveUI.sp(given.reason) : '' };
  }
  const board = V.board($('board'), { key: 'power', sync, keepChips: true, onCount(c) {
    D.count(c);
    const hero = $('hero');
    const status = window.LiveUI.status(data); window.LiveLight.tone(hero, status.tone);
    const note = hero.querySelector('[data-part="count"]'); note.hidden = !status.note; window.LiveUI.html(note, status.note);
    const measured = data?.summary?.today_kwh != null, day = powerDay(data);
    const title = day + kind(data, 'summary') + '用电';
    const archive = measured && day !== '今天' ? ` · 数据截止 ${stamp(summaryCutoff(data))}` : '';
    const U = window.LiveUI;
    const headline = measured ? `功耗 · ${title} ${S.text(data.summary, 'today_kwh', energy)}${basis(data, 'summary') === 'wall' ? '' : '（估算）'}${archive}` : '功耗';
    const waiting = !measured && !off() ? `<span class="row__sub">${U.waitText(unread(data?.summary), { name: title, block: true })}</span>` : '';
    U.html(hero.querySelector('[data-part="head"]'), status.lamp + U.head(headline, { lamp: false }) + waiting);
  } });
  function groups() {
    const d = data, s = d?.summary, ac = d?.ac, rails = d?.rails, five = d?.five_volt, carbon = d?.carbon;
    const scene = d?.scenes?.filter(r => Number.isFinite(r.kwh)).sort((a, b) => b.kwh - a.kwh)[0];
    const scenesEmpty = !!d && !scene && !d.periods?.some(r => Number.isFinite(r.kwh));
    const app = d?.apps?.slice().sort((a, b) => (b.kwh ?? -1) - (a.kwh ?? -1))[0];
    const gameSeries = d?.efficiency?.series?.find(s => s.id === 'efficiency'), game = gameSeries ? C.sum(gameSeries) : null;
    const gameState = d?.blocks?.efficiency, gameTiming = { ...gameState, gap: '' };
    const gameFigure = (key, label, value) => ({ ...fig(key, label, value, '帧/千焦耳'), text: String(+value.toFixed(1)), gap: key === 'efficiency' ? readingNote(gameTiming, '游戏能效', true) : '' });
    const month = { ...fig('month', `${carbonMonth(d)}${kind(d, 'carbon')}累计`, carbon?.month_kwh, '度', carbon, 'month_kwh'), gap: carbonNote(d, carbon?.month_kwh != null) };
    const known = [
      group({ key: 'power', name: '功耗与能耗', pic: '/live/img/grp-power.webp', palette: ['teal', 'violet', 'pink'],
        line: dayUse(d) + '。电量含后台用电。' + (basis(d, 'power') === 'components' ? '曲线以瓦计，合计另含主板和外设估算值。' : '曲线以瓦计。'),
        say: (chip, sums, payload) => {
          if (!chip?.stack) { peak = sums[0]; return; }
          const byTime = new Map();
          for (const line of chip.lines || []) {
            const s = payload?.series?.find(x => x.id === (line.id ?? line));
            for (const [t, v] of s?.points || []) {
              if (v != null && Number.isFinite(v)) byTime.set(t, (byTime.get(t) ?? 0) + v);
            }
          }
          const sum = byTime.size ? C.sum({ points: [...byTime.entries()].sort((a, b) => a[0] - b[0]) }) : null;
          peak = sum ? { id: 'parts', label: '各部分合计', unit: chip.unit, ...sum } : sums[0];
        },
        figures: [fig('today', `${powerDay(d)}${kind(d, 'summary')}累计`, s?.today_kwh, '度', s, 'today_kwh'), month, { key: 'total', label: totalTitle(d), line: 'total' }, { key: 'cpu', label: 'CPU', line: 'cpu' }, { key: 'gpu', label: '显卡', line: 'gpu' }],
        chips: [
          { key: 'parts', label: '各部分功耗', lines: [L('cpu', 'CPU'), L('gpu', '显卡'), L('platform', '主板和外设估算')], unit: 'W', stack: true, floor: 0 },
          { key: 'total', label: totalTitle(d), lines: [L('total', totalTitle(d))], unit: 'W', floor: 0 },
        ],
        build(el) {
          const updateActivity = powerActivity(el.closest('.grp'));
          const box = document.createElement('div'); el.append(box);
          const readings = V.figures(box);
          const daily = document.createElement('div'); el.append(daily);
          const bars = V.block(daily, V.bars(daily, { title: `近 30 天每天${kind(d, 'days')}用电`, unit: '度', formatValue: energy, series: [{ id: 'energy', label: '累计', hue: 'teal' }] }), () => data, 'days');
          const missing = note(el, '');
          return { set: () => {
            updateActivity();
            const x = data?.summary, c = data?.carbon, days = energyDays(data), b = blockMeta(data, 'days'), original = cutoff(b) ?? data?.days?.at ?? data?.days?.to;
            const stats = [fig('today', `${powerDay(data)}${kind(data, 'summary')}累计`, x?.today_kwh, '度', x, 'today_kwh'), todayPeak(x), fig('valley', powerDay(data) + '谷时', x?.today_valley_kwh, '度', x, 'today_valley_kwh'), { ...fig('month', `${carbonMonth(data)}${kind(data, 'carbon')}累计`, c?.month_kwh, '度', c, 'month_kwh'), sub: carbonNote(data, c?.month_kwh != null) }];
            const shown = off() ? stats.filter((f) => f.value != null) : stats; box.hidden = off() && !shown.length; readings.set(shown);
            daily.hidden = days.length < 2;
            const absent = stats.filter((f) => f.value == null).map((f) => f.label); if (daily.hidden) absent.push(`每日${kind(data, 'days')}用电`); missing.hidden = off() || !absent.length; U.html(missing, missing.hidden ? '' : U.esc(`${absent.join('、')}：${unread()}`));
            if (!daily.hidden) bars.set({
              labels: days.map(({ day }, i) => ({ text: i % 5 === 0 || i === days.length - 1 ? shortDay(day) : '', title: day })), values: { energy: days.map((r) => r.value) },
              quality: { energy: days.map((r) => r.source !== '当天摘要' && !(instant(r.asOf) > instant(original)) && (S.partial(data?.days, 'energy') || S.partial(b, 'energy')) ? 'partial' : '') },
              notes: { energy: days.map((r) => {
                const when = stamp(r.at, r.day), replaced = when && instant(r.at) !== instant(original);
                const status = r === days.at(-1) || dayOf(original) === r.day ? readingNote(b, replaced ? '历史日统计' : '日统计', r.value != null, original ?? null, r.day) : '';
                return [when && (replaced || !status.includes(when)) && `截至 ${when}`, r.source, replaced && status.startsWith('截至') ? `历史日统计${status}` : status].filter(Boolean).join(' · ');
              }) },
            });
          } };
        },
      }, !!(d?.power || d?.days || s)),
      group({ key: 'scenes', name: '前台活动与峰谷用电', pic: '/live/img/use-where.webp', palette: ['blue', 'apricot'],
        noReadings: scenesEmpty,
        line: scenesEmpty ? unread(blockMeta(d, 'scenes'))
          : '近 24 小时按前台活动和峰谷分别统计。场景用电包含后台工作，合计数看不出每小时哪个程序在前台。',
        figures: [fig('scene', scene?.label || '前台活动', scene?.kwh, 'kWh', scene, 'kwh'), ...['peak', 'valley'].map((key) => { const r = d?.periods?.find((r) => r.id === key); return fig(key, key === 'peak' ? '峰时' : '谷时', r?.kwh, '度', r, 'kwh'); })],
        build: (el) => ranks(el, [
          { key: 'scenes', title: '按前台活动归类的同期用电', rows: () => { const list = data?.scenes; const total = list?.length && list.every((r) => r.kwh != null && !S.partial(r, 'kwh')) ? list.reduce((a, r) => a + r.kwh, 0) : null; return list?.map((r) => ({ ...row(r.id, r.label, r.kwh, 'kWh', share(r.kwh, total), r, 'kwh'), hue: V.categoryHues[r.id] || 'stone' })) ?? null; } },
          { key: 'periods', title: '峰谷时段用电', rows: () => data?.periods?.map((r) => ({ ...row(r.id, r.id === 'peak' ? '峰时 08–22 点' : r.id === 'valley' ? '谷时 22–08 点' : r.label, r.kwh, '度', '', r, 'kwh'), hue: r.id === 'peak' ? 'apricot' : 'violet' })) ?? null },
        ], () => {
          const sum = (list) => list?.length && list.every((r) => Number.isFinite(r.kwh) && !S.partial(r, 'kwh')) ? list.reduce((a, r) => a + r.kwh, 0) : null;
          const sameRange = ['from', 'to'].every(k => instant(data?.blocks?.scenes?.window?.[k]) === instant(data?.blocks?.periods?.window?.[k]));
          const scenes = sum(data?.scenes), periods = sum(data?.periods), diff = sameRange && scenes != null && periods != null ? periods - scenes : null;
          return '场景和峰谷都用 CPU 封装和显卡板卡的实测功率，按实际采样间隔估算用电。'
            + '每段用电按当时的前台程序归类，包含后台程序用电。缺少前台记录时，无法判断这段用电属于哪类场景。'
            + '各类场景的工作量没有统一标准，只比较用电量。'
            + (diff > 0.05 ? `前台场景合计 ${energy(scenes)}，峰谷合计 ${energy(periods)}，相差 ${energy(diff)}。` : '');
        }),
      }, !!d),
      group({ key: 'apps', name: '前台程序与同期用电', pic: '/live/img/head-apps.webp', palette: ['violet', 'blue'],
        line: '程序在前台时，CPU 和显卡的用电也包含后台工作。这里看不出单个程序的耗电量。',
        figures: [{ ...fig('energy', appName(app) || '前台程序', app?.kwh, 'kWh', app, 'kwh'), label: appName(app) || '前台程序', text: app?.kwh == null ? unread(app) : S.text(app, 'kwh', appEnergy), gap: S.has(app) && app.gap }, fig('avg', '它在前台时的平均功率', app?.avg_w, 'W', app, 'avg_w'), fig('time', '它的前台时长', app?.seconds == null ? null : app.seconds / 3600, '小时', app, 'seconds')],
        build: (el) => ranks(el, [{ key: 'apps', title: '按程序在前台时的用电量排序', mark: false, show: 5, rows: () => data?.apps?.slice().sort((a, b) => (b.kwh ?? -1) - (a.kwh ?? -1)).map(appRow) ?? null }], appsNote),
      }, !!d?.apps),
      group({ key: 'efficiency', name: '游戏能效', pic: '/live/img/grp-cpu.webp', palette: ['violet', 'pink'],
        line: '只算前台游戏。用同一段的帧数和 CPU、显卡用电量估算，每千焦耳画的帧越多越省电。缺一项就跳过这段。平均只算有数的日子，每天权重相同。', figures: game?.last == null ? [] : [gameFigure('efficiency', '最近能效', game.last), gameFigure('game-average', '平均能效', game.avg), gameFigure('game-peak', '最高能效', game.max)],
        say: () => game?.maxAt == null ? '' : `最高 ${unit(game.max, '帧/千焦耳')}（${gameDay(game.maxAt)}），平均 ${unit(game.avg, '帧/千焦耳')}`,
        chips: [{ key: 'efficiency', label: '游戏能效', lines: [L('efficiency', '游戏能效')], unit: '帧/千焦耳', axisUnit: '', floor: 0 }],
        build(el) {
          const card = el.closest('.grp');
          const retry = document.createElement('span');
          retry.className = 'grp__cutoff power-efficiency-retry';
          card.querySelector('.grp__line').append(retry);
          renderGame = () => {
            const series = data?.efficiency?.series?.find(s => s.id === 'efficiency'), state = data?.blocks?.efficiency;
            const points = series?.points || [], measured = points.filter(([, v]) => Number.isFinite(v));
            const few = measured.length <= 2, has = measured.length > 0;
            const coverage = state?.day_coverage || data?.efficiency?.day_coverage;
            const gaps = coverage?.length ? gameGaps(coverage, points) : '';
            const failed = gameFailed(state);
            const status = failed ? (has ? readingNote({ ...state, error: true, gap: '' }, '游戏能效', true) : '这次更新游戏能效失败') : '';
            const why = coverage?.length ? '' : U.sp(state?.gap) || (!has && !failed ?
              off() ? U.offlineCardText() : !data || state?.state === 'computing' ? U.waitWord : '这份记录没有逐日的游戏帧数和功率，无法判断缺了哪一项' : '');
            const note = [why, status].filter(Boolean).join(' · ');
            card.querySelector('.grp__main').hidden = few;
            el.hidden = !(few && has || gaps || note);
            el.classList.toggle('power-efficiency-empty', !has && !gaps && /没认出玩过游戏/.test(note));
            const cutoffShown = card.querySelector('.grp__cutoff:not(.power-efficiency-retry)')?.textContent.trim();
            U.html(retry, !off() && (failed || !has && !U.isWait(note) || coverage?.some(d => d.state !== 'read' || d.game_state === 'pending'))
              ? U.againMark(read.nextAt, cutoffShown ? ' · ' : '') : '', false);
            U.html(el, (few && has ? gameBars(measured) : '') + (gaps ? `<dl class="efficiency-gaps">${gaps}</dl>` : '') +
              (note ? `<p class="vz-note">${U.waitText(note, { name: '游戏能效', block: true })}</p>` : ''), 'opacity');
          };
          return { set: renderGame };
        },
      }, !!(d?.efficiency || gameState)),
      group({ key: 'supply', name: '电源与供电余量', pic: '/live/img/card-power-supply.webp', palette: ['pink', 'apricot'],
        line: '墙上输入、各轨电流与 5V 余量，均为估算',
        figures: [fig('wall', '墙上输入', ac?.wall_w, 'W', ac, 'wall_w'), fig('current', '输入电流', ac?.current_a, 'A', ac, 'current_a'), fig('load', '电源负载', ac?.load_pct, '%', ac, 'load_pct'), fig('headroom', '5V 余量', five?.headroom_a, 'A', five, 'headroom_a')],
        build: (el) => ranks(el, [
          { key: 'ac', title: '此刻的墙上输入 · AC 220V 估算', bar: false, rows: () => { const x = data?.ac; return x ? [row('wall', '墙上输入', x.wall_w, 'W', '', x, 'wall_w'), row('current', '220V 输入电流', x.current_a, 'A', '', x, 'current_a'), row('load', '1000W 电源负载', x.load_pct, '%', '', x, 'load_pct')] : null; } },
          { key: 'rails', title: '电源各轨电流 · 估算', bar: false, rows: () => { const x = data?.rails; return x ? [row('12v', '+12V · CPU、显卡和风扇', x.v12_a, 'A', '', x, 'v12_a'), row('5v', '+5V · USB 和灯光', x.v5_a, 'A', '', x, 'v5_a'), row('3v3', '+3.3V · 主板和 M.2', x.v3_3_a, 'A', '', x, 'v3_3_a')] : null; } },
          { key: 'five_volt', title: '5V 供电余量 · 估算', bar: false, rows: () => { const x = data?.five_volt; return x ? [row('current', '电流', x.current_a, 'A', '', x, 'current_a'), row('load', '负载率', x.load_pct, '%', '', x, 'load_pct'), row('headroom', '余量', x.headroom_a, 'A', supplyNote(x), x, 'headroom_a')] : null; } },
        ], '墙上输入估算的是插座供给整机的功率，包含电源自身的损耗。'),
      }, !!(ac || rails || five)),
      group({ key: 'carbon', name: `${carbonMonth(d)}碳排足迹`, pic: '/live/img/grp-long.webp', palette: ['teal', 'blue'],
        figures: [{ ...fig('co2', '碳排估算', carbon?.co2_kg, 'kg CO₂', carbon, 'co2_kg'), gap: carbonNote(d, carbon?.co2_kg != null) }, fig('tree', '树木折合', carbon?.co2_kg == null ? null : carbon?.trees, '棵', carbon, 'trees')],
        build: buildCarbon,
      }, !!carbon),
    ];
    return window.LiveAdaptive?.groups(data, known, ['summary', 'ac', 'rails', 'five_volt', 'periods', 'days']) || known;
  }
  window.LiveUI.onBeijingDayChange(() => { if (data) board.set(groups()); });
  D.mount({ resource: 'computer/power', board: { ...board, blocks(d, map, offline) {
    // 即使所有日期都没有能效，依然要显示逐日的游戏、帧数和功率记录情况。
    const groups = d?.groups?.map(g => g.key === 'efficiency' ? { ...g, reason: '' } : g);
    board.blocks(groups ? { ...d, groups } : d, d?.blocks?.efficiency?.state === 'unavailable' && !offline ? { ...map, efficiency: [] } : map, offline);
  } },
    merge(d) { const pack = D.merge({ ...d, efficiency: gameRange(d?.efficiency) }, ['power', 'efficiency']); return { ...pack, series: pack.series.map((s) => ({
      ...s, label: ({ cpu: 'CPU', gpu: '显卡', platform: '主板和外设估算' })[s.id] || s.label,
      ...(s.id === 'efficiency' ? { chart_window: { ...s.chart_window, calendar_days: true, bucket_seconds: 86400, bucket_offset_seconds: -28800, off_spans: [], pre_login_spans: [], confirmed_off_spans: [], sleep_spans: [] } }
        : ['cpu', 'gpu', 'platform', 'total'].includes(s.id) ? { chart_window: { bucket_seconds: 60, ...s.chart_window } } : {}),
    })) }; },
    render(d, meta) {
      if (d !== data) powerViewer = window.Live.viewerKind();
      data = d; read = meta; at = meta?.at || d?.window?.to || null; const list = groups(); board.set(list); window.LiveAdaptive?.tail($('board'), list);
      $('board').querySelector('[data-key="scenes"]')?.classList.toggle('power-scenes-empty', !!list.find(g => g.key === 'scenes')?.noReadings);
      if (d?.note) { const U = window.LiveUI; U.html($('hero').querySelector('[data-part="note"]'), [].concat(d.note).filter(s => s !== d.cpu_power_gap?.text).map((s) => `<span>${U.esc(U.sp(s).replace(/(\d+(?:\.\d+)?)\s*kWh/g, (_, n) => energy(Number(n))))}</span>`).join('')); }
      S.finish(d, { power: ['summary', 'power', 'days', 'carbon'], scenes: ['scenes', 'periods'], supply: ['ac', 'rails', 'five_volt'] });
    },
  });
  window.Live.watch('computer/smooth', null, { data(d, meta) {
    const history = d?.game_history ?? d?.game_status?.history;
    gameSession = history?.played === true ? history.latest_session : null;
    gameViewer = meta?.viewer?.kind;
    waitingForActivity = false;
    foreground = meta?.withdrawn || meta?.publicationRevoked ? null : V.blockData(d, off())?.foreground;
    renderActivity?.();
    renderGame?.();
  }, phase(s) {
    if (waitingForActivity && (s.phase === 'none' || s.phase === 'gone')) {
      waitingForActivity = false;
      renderActivity?.();
    }
  } });
})();
