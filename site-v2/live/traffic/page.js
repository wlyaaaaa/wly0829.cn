// 海外流量：两档请求独立；原始字节只由 Live 取，缺测不补零。
(() => {
  'use strict';
  const U = window.LiveUI, Light = window.LiveLight, $ = id => document.getElementById(id), { esc, sp } = U;
  U.date = window.LiveChart.date;
  const bjDay = at => { if (typeof at === 'string' && /^\d{4}-\d\d-\d\d$/.test(at)) return at; const n = typeof at === 'number' ? at : Date.parse(at); return Number.isFinite(n) ? new Date(n + 8 * 3600000).toISOString().slice(0, 10) : ''; };
  const showDay = at => { const d = bjDay(at); return !d ? U.date(at) : d.slice(0, 4) === bjDay(Date.now()).slice(0, 4) ? d.slice(5) : d; };
  const sameDay = (a, b) => { const x = bjDay(a), y = bjDay(b); return x && y ? x === y : U.date(a) === U.date(b); };
  const params = new URLSearchParams(location.search), hero = $('hero'), states = new Map();
  const route = href => { const url = new URL(href, location.href); if (params.has('fixture')) url.searchParams.set('fixture', params.get('fixture')); return url.pathname + url.search + url.hash; };
  document.querySelectorAll('.stage a[href^="/live/"]').forEach(a => { a.href = route(a.getAttribute('href')); });
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  Light.add(hero);
  document.querySelectorAll('.l2-board .card').forEach(card => Light.add(card));
  let viewer = 'public', traffic = null, today = null, days = params.get('days') === '7' ? '7' : '1', watch = null, lit = false, trafficReads = [];
  let shownDays = days;
  const missing = (name = 'traffic', reason = '') => { const s = states.get(name); return U.offline?.() ? U.offlineCardText() : U.waitMissing(s?.nextAt, reason, s?.readFailed); };
  const rangeStatus = $('traffic-range-status');
  const homeRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(1), name: '海外流量' });
  const bytes = (n, lower = false, unit = 'B') => {
    if (!Number.isFinite(n)) return U.offline?.() ? '' : missing();
    return `${lower ? '已记录 ' : ''}${U.trafficBytes(n, unit)}`;
  };
  const formatBytes = (n, unit) => Number.isFinite(n) ? bytes(n, false, unit) : null;
  const trend = window.LiveChart.create($('traffic-curve'), { size: 'mid', title: '上传与下载', lines: [{ id: 'proxy-upload', label: '上传', hue: 'pink' }, { id: 'proxy-download', label: '下载', hue: 'teal' }], unit: 'B/s', formatValue: formatBytes, bridge: 0, showEdgeDot: true });
  const curveRead = U.reading($('traffic-curve'), { ghost: U.ghost.chart(), slow: false, name: '流量走势' });
  const daily = window.LiveViz.bars($('traffic-days'), { title: '每天上传与下载', series: [{ id: 'upload', label: '上传', hue: 'pink' }, { id: 'download', label: '下载', hue: 'teal' }], unit: 'B', formatValue: formatBytes, stack: false });
  function curveGaps(curve, gaps) {
    const start = Date.parse(curve?.from) / 1000, end = Date.parse(curve?.to) / 1000;
    if (!(start < end) || !Array.isArray(gaps)) return [];
    return gaps.flatMap(gap => {
      const [gapStart, gapEnd, text] = Array.isArray(gap) ? gap : [Date.parse(gap?.from) / 1000, Date.parse(gap?.to) / 1000, gap?.text];
      const from = Math.max(start, gapStart), to = Math.min(end, gapEnd);
      if (!Number.isFinite(gapStart) || !Number.isFinite(gapEnd) || from >= to) return [];
      const reason = typeof text === 'string' ? text.trim() : '';
      return [reason && !['没记录', '没有记录', '未采到海外代理流量记录'].includes(reason) ? [from, to, reason] : [from, to]];
    });
  }
  function renderTrend(d) {
    curveRead.done(!!d);
    const explicit = [d?.curve?.missing_intervals, d?.curve?.gaps].find(Array.isArray);
    const missing = d?.curve ? curveGaps(d.curve, explicit ?? d.gaps) : [];
    const plotted = d?.series?.some(s => s.points?.some(p => p[1] != null));
    if (!plotted) trend.wait(U.offline?.() ? '这块没存下来，连上后补上。' : '流量曲线' + U.againWord);
    else {
      const chart = { from: d.curve?.from, to: d.curve?.to, series: d.series, bucket_seconds: 3600, off_spans: d.off_spans };
      // 旧包的顶层 gaps 只描述累计窗，曲线仍由实测点决定。
      if (explicit && (!explicit.length || missing.length) && Date.parse(chart.from) < Date.parse(chart.to)) chart.missing_intervals = missing;
      trend.set(chart);
    }
    const gapNote = $('traffic-gap-note');
    const inlineNotes = explicit ? [...$('traffic-curve').querySelectorAll('.chart__gap-note')].filter(n => !n.textContent.startsWith('关机 ')) : [];
    gapNote.textContent = missing.filter(([, , reason]) => reason).map(([from, to, reason], i) => {
      if (plotted && explicit && d.off_spans?.some(([a, b]) => from < b && a < to)) return ''; // 曲线已切段并说明。
      if (inlineNotes[i] && inlineNotes[i].style.position !== 'absolute') return '';
      const start = new Date(from * 1000).toISOString(), end = new Date(to * 1000).toISOString();
      return `${when(start)}–${when(end)} ${reason}`;
    }).filter(Boolean).join('；');
    gapNote.hidden = !gapNote.textContent;
    if (!d) { daily.set(null); $('days-quality').textContent = ''; $('days-note').hidden = true; return; }
    U.html($('curve-window'), [shownDays === '7' ? '近 7 天 · 小时均值' : `曲线画近 24 小时 · 小时均值，上面的总数从${totalDay(d)} 0 点算`, U.olderNote?.(d.curve?.at || d.at || d.curve?.to || d.to, d.curve || d)].filter(Boolean).map(esc).join(' · '));
    const keys = ['upload', 'download'], rows = d.days || [], quality = Object.fromEntries(keys.map(key => [key, rows.map(day => dayPartial(day, key, d) ? 'partial' : 'ok')]));
    daily.set(d.days == null ? null : { labels: rows.map(day => { const text = showDay(day.at || day.date); return { text, title: bjDay(day.at || day.date) || text }; }), values: Object.fromEntries(keys.map(key => [key, rows.map(day => day[key] ?? null)])), quality });
    let column = 0; const lower = rows.flatMap((day, i) => keys.flatMap(key => day[key] > 0 ? (++column, quality[key][i] === 'partial' ? [column] : []) : []));
    // 虚线框的柱子直接在图下说清：那天哪段没测到，实际只多不少（不用切到“近 7 天”看折线下的缺测）
    const gapsOf = day => { const start = Date.parse((day.date || day.at?.slice(0, 10)) + 'T00:00:00+08:00'), end = start + 86400000;
      return [...(d.curve?.gaps || []), ...(d.gaps || [])].map(g => [Math.max(start, Date.parse(g.from)), Math.min(end, Date.parse(g.to))]).filter(([a, b]) => a < b)
        .map(([a, b]) => `${U.time(new Date(a).toISOString())}–${b === end ? '24:00' : U.time(new Date(b).toISOString())}`); };
    const dashed = rows.filter((day, i) => keys.some(key => day[key] > 0 && quality[key][i] === 'partial')).map(day => {
      const spans = [...new Set(gapsOf(day))], why = spans.length ? `${spans.join('、')} 没测到` : sp(day.gap || '') || (sameDay(day.at || day.date, Date.now()) ? '今天还没过完、有一段还没测到' : '有一段没测到');
      return `${showDay(day.at || day.date)}（${why}）`; });
    const notes = dashed.length ? [`虚线框的柱子是那天没测全，实际只会比画出来的多：${dashed.join('；')}`] : [];
    if (rows.length && d.month?.gap_details?.length) notes.push('柱图按小时记录和采样是否中断来标缺口。月记还列出偶尔没记到是哪个程序在用的时段，即使柱子没有虚线，也可能有这类漏记。');
    $('days-note').textContent = notes.join('。');
    $('days-note').hidden = !notes.length;
    $('days-quality').textContent = lower.length ? `${lower.map(i => `.page--traffic #traffic-days .vz-bars__body path:nth-child(${i})`).join(',')}{fill-opacity:.4;stroke:var(--ink-soft);stroke-width:1;stroke-dasharray:3 3}` : '';
  }
  const bar = U.topbar({ ask: () => traffic ? `请看实况海外流量：上传 ${bytes(traffic.upload, partial(traffic, 'upload'))}，下载 ${bytes(traffic.download, partial(traffic, 'download'))}。请说明现在的情况。` : '' });
  const partial = (o, key) => o?.lower_bound === true || o?.at_least === true || o?.q === 'partial' && (!o.partial || o.partial.includes(key));
  const when = at => at ? `${showDay(at)} ${U.time(at)}` : (U.offline?.() ? '' : U.collectionText());
  const tightText = text => String(text).replace(/(\d) ([KMGT]?B(?:\/s)?)/g, '$1\u00a0$2').replace(/ · /g, '\u00a0· ');
  const dayLabel = at => at && !sameDay(at, Date.now()) ? showDay(at) : '今天';
  const totalDay = (d, cutoff) => dayLabel(d?.window?.from || d?.from || d?.window?.to || d?.to || d?.at || cutoff);
  function dayPartial(day, key, data) {
    if (partial(day, key) || day.partial?.includes(key)) return true;
    if (Array.isArray(day.partial) || day.lower_bound === false || day.at_least === false) return false;
    const start = Date.parse((day.date || day.at?.slice(0, 10)) + 'T00:00:00+08:00');
    if ([...(data.curve?.gaps || []), ...(data.gaps || [])].some(g =>
      Date.parse(g.from) < start + 86400000 && Date.parse(g.to) > start)) return true;
    return !!today?.to && sameDay(day.at || day.date, today.to) && partial(today, key);
  }
  const span = (from, to) => !from || !to ? U.collectionText("时间") : sameDay(from, to) ? `${U.time(from)}–${U.time(to)}` : `${when(from)}–${when(to)}`;
  const coverage = d => [...new Set([d.from && d.to ? `读到 ${span(d.from, d.to)}` : '', d.note, d.q === 'partial' && ![d.why, d.month?.note, d.month?.gap].filter(Boolean).some(note => sp(note) === sp(d.gap)) ? d.gap : ''].filter(Boolean))].join(' · ');
  const programs = window.LiveViz.rank($('program-rank'), { unit: 'GB', mark: true, top: false, empty: '没有程序流量记录' });
  const details = $('program-details'), summary = details.querySelector('summary'), detailRows = $('program-detail-rows');
  function clearPrograms() {
    details.open = false;
    details.hidden = true;
    summary.textContent = '';
    U.html(detailRows, '', false);
    $('program-rank').querySelector('.vz-rank__list').replaceChildren();
  }
  // AI 三家不管量多少都在列表里有自己的一行（本人 11-23 08:06：“Claude去哪了”；M025：“antigravity去哪里了”）
  const AI_FAMILIES = [/claude/i, /codex/i, /antigravity/i];
  const byTotal = (a, b) => (b.total ?? -1) - (a.total ?? -1);
  function renderPrograms(d) {
    const table = d?.program_table, source = table?.rows ?? d?.programs ?? [];
    // 和电脑页网络卡同一句人话（M042）：后台原话写的是“独立侧车实测……”
    const separate = U.separateTraffic(table?.separate && { ...table.separate, note: U.separateTrafficNote });
    if (!source.length && !separate) clearPrograms();
    const label = d?.window?.label || '';
    const week = /近\s*[7七]/.test(label) || !/今天|今日/.test(label) && shownDays === '7';
    const cutoff = [table?.cutoff_at, table?.at, d?.window?.to, d?.to, d?.measurement === 'attributed_proxy_counters' && d.at]
      .find(at => typeof at === 'string' && at.length > 10 && Number.isFinite(Date.parse(at)));
    const period = week ? '近 7 个自然日' : totalDay(d, cutoff);
    const basis = table?.basis?.replace(/^今日|^今天/, period) || `${period}已记录的海外代理流量`;
    $('program-title').textContent = [basis, '按代理计数归到程序'].join(' · ');
    $('program-window').textContent = cutoff ? `数据截至 ${showDay(cutoff)} ${U.time(cutoff)}` : d ? '这份统计未标采集时刻' : '';
    if (!source.length && !separate) { programs.wait(Array.isArray(table?.rows ?? d?.programs) && d.q === 'ok' && d.upload === 0 && d.download === 0 && !table?.gap ? '这段时间没有海外流量' : d ? missing('traffic', table?.gap) : U.waitWord); return; }
    const measuredBytes = (value, lower, reason) => Number.isFinite(value) ? bytes(value, lower) : missing('traffic', reason);
    const rows = source.map(p => {
      const total = Number.isFinite(p.upload) && Number.isFinite(p.download) ? p.upload + p.download : null;
      const original = U.fieldText(p.detail?.process_name ?? p.name, viewer).trim();
      const unassigned = '分不清是哪个程序';
      const display = typeof p.display_label === 'string' ? p.display_label.trim() : '';
      const name = p.id === 'unknown' || original === '未归到程序' ? unassigned : display || original;
      const process = original === '未归到程序' ? unassigned : original;
      const upload = measuredBytes(p.upload, partial(p, 'upload'), p.gap);
      const download = measuredBytes(p.download, partial(p, 'download'), p.gap);
      const text = measuredBytes(total, partial(p, 'upload') || partial(p, 'download'), p.gap);
      const proxyClaude = separate && [name, original].some(label => /^Claude(?:\.exe)?$/i.test(label));
      const note = [proxyClaude && '按代理计数', sp(p.gap)].filter(Boolean).join(' · ');
      const sub = tightText([`上传 ${upload}`, `下载 ${download}`, note].filter(Boolean).join(' · '));
      const brandName = window.LiveBrands?.slug(name) ? name : (name !== unassigned && window.LiveBrands?.slug(process) ? process : undefined);
      return { key: p.id, name, original: process, brandName, total, value: total == null ? null : total / 2 ** 30, text, sub, upload, download, note };
    });
    // Claude 单独实测的那笔和别的程序一样排进列表；不加进代理总数，行上一句话说清，计量时段放在明细的说明里
    if (separate) {
      const total = table.separate.upload + table.separate.download;
      rows.push({ key: 'claude-sidecar', name: separate.name, original: '—', total, value: total / 2 ** 30, text: separate.total, upload: separate.upload, download: separate.download,
        sub: tightText(`上传 ${separate.upload} · 下载 ${separate.download} · 单独实测，不计入代理总数`), note: separate.note });
    }
    rows.sort(byTotal);
    const family = r => AI_FAMILIES.findIndex(re => re.test(r.name) || re.test(r.original));
    const shown = rows.slice(0, 5);
    for (const i of AI_FAMILIES.keys()) if (!shown.some(r => family(r) === i)) { const hit = rows.find(r => family(r) === i); if (hit) shown.push(hit); }
    programs.set(shown.sort(byTotal));
    summary.textContent = `查看全部 ${rows.length} 个程序明细${rows.length > shown.length ? `（含其余 ${rows.length - shown.length} 个）` : ''}`;
    const body = rows.map(r => `<tr data-key="${esc(r.key)}">${[r.name, r.original, r.upload, r.download, r.text, r.note].map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('');
    U.html(detailRows, `<table><thead><tr><th>软件</th><th>原进程</th><th>上传</th><th>下载</th><th>合计</th><th>说明</th></tr></thead><tbody>${body}</tbody></table>`, false);
    details.hidden = false;
  }
  function link(name, s) {
    const was = !!U.offline?.();
    states.set(name, s); bar?.set(s); Light.offline([...states.values()].some(x => x.offline));
    const offline = [...states].find(([, x]) => x.offline); U.list($('notices'), offline ? [{ key: offline[0], cls: 'notice glass', html: `<span class="lamp" aria-hidden="true"></span><span>${esc(sp(offline[1].text))}</span>` }] : []);
    if (was !== !!U.offline?.()) { renderHead(today); render(traffic); }
  }
  function renderMonth(month) {
    const hasUpload = Number.isFinite(month?.upload), hasDownload = Number.isFinite(month?.download);
    const onlyOne = hasUpload !== hasDownload;
    const details = Array.isArray(month?.gap_details) ? month.gap_details : null;
    const amount = hasUpload && hasDownload ? `本月累计 ${bytes(month.upload + month.download, !details && (partial(month, 'upload') || partial(month, 'download')))}`
      : onlyOne ? `本月累计 ${bytes(hasUpload ? month.upload : month.download, true)}` : U.offline?.() ? '' : `本月累计：${missing(traffic ? 'traffic' : 'today', month?.gap)}`;
    const notes = [...new Set([month?.note, (details || partial(month, 'upload') || partial(month, 'download')) && month.gap].filter(Boolean))];
    const incomplete = onlyOne && !U.offline?.() && `本月累计只含${hasUpload ? '上传' : '下载'}`;
    const older = U.olderNote?.(month?.at || month?.to, month);
    const open = $('month-total').querySelector('details')?.open;
    const days = details?.length ? `<details${open ? ' open' : ''}><summary>查看部分时段漏记的小时</summary>${details.map(esc).join('<br>')}</details>` : '';
    U.html($('month-total'), `${amount ? `<span>${esc(amount)}</span>` : ''}<span>只算走代理的</span>${incomplete ? `<small>${incomplete}</small>` : ''}${notes.map(note => `<small>${esc(note)}</small>`).join('')}${days}${older ? `<small>${esc(older)}</small>` : ''}`);
  }
  function render(d, revoked = false) {
    const absent = !d && !revoked; $('traffic-empty').hidden = !absent; U.html($('traffic-empty'), absent ? `<span class="lamp" aria-hidden="true"></span>${esc(missing())}` : ''); document.querySelector('.l2-board').hidden = absent; hero.hidden = absent && !today;
    renderPrograms(d);
    renderTrend(d);
    if (!d) {
      if (today) renderMonth(today.month);
      if (revoked) {
        for (const key of ['upload-value', 'download-value', 'coverage']) U.html($(key), '', false);
        U.html($('curve-window'), days === '7' ? '近 7 天 · 小时均值' : '近 24 小时 · 小时均值');
      }
      else trafficReads.forEach(r => r.done(false));
      return;
    }
    for (const key of ['upload', 'download']) { const node = $(key + '-value'); node.parentElement.hidden = !!U.offline?.() && d[key] == null; U.html(node, `<b>${esc(bytes(d[key], partial(d, key)))}</b>`); }
    renderMonth(d.month);
    U.list($('coverage'), [{ key: 'range', cls: 'row row--flat', html: `<div class="row__text"><p class="row__sub">${esc(coverage(d))}</p></div>` }]);
    if (!lit) { lit = true; Light.lightUp([hero, ...document.querySelectorAll('.l2-board .card'), $('notices')]); }
  }
  function renderHead(d) {
    today = d;
    if (d) hero.hidden = false;
    const total = d?.upload != null && d?.download != null ? d.upload + d.download : null, status = U.status(d);
    const day = totalDay(d);
    const cutoff = d?.program_table?.cutoff_at || d?.to || d?.at;
    const title = total == null ? '海外流量' : `${day}${day === '今天' ? '' : ' '}海外流量 ${bytes(total, partial(d, 'upload') || partial(d, 'download'))}`;
    const savedAt = total != null && day !== '今天' && cutoff ? ` · 数据截止 ${when(cutoff)}` : '';
    U.html($('head'), status.lamp + U.head(title + savedAt, { lamp: false }));
    U.html($('traffic-why'), status.note); $('traffic-why').hidden = !status.note;
    Light.tone(hero, status.tone);
    if (d) {
      if (!traffic && ['none', 'gone', 'paused'].includes(states.get('traffic')?.phase)) renderMonth(d.month);
      homeRead.done(); Light.lightUp([hero]);
    }
    if (traffic) renderTrend(traffic);
  }
  window.Live.watch('computer/traffic', { days: '1' }, {
    phase(s) { if (s.data == null) { if (s.offline || ['none', 'gone'].includes(s.phase) && !s.meta?.publicationRevoked) { homeRead.done(false); renderHead(null); $('month-total').textContent = ''; } else homeRead.set(s); } },
    data(d, meta) { states.set('today', { ...states.get('today'), nextAt: meta.nextAt, readFailed: meta.readFailed }); renderHead(d); },
    link(s) { link('today', s); if (s.phase === 'none') renderHead(null); if (s.meta?.publicationRevoked) U.html($('month-total'), '', false); U.blockNote(hero.querySelector('.card__body'), s); },
  });
  function read() {
    watch?.stop();
    if (!traffic) {
      trafficReads.forEach(r => r.done(false));
      trafficReads = [U.reading($('totals'), { ghost: U.ghost.value(), slow: days === '7', name: '上传与下载' })];
      trafficReads.push(curveRead, U.reading($('program-rank'), { ghost: U.ghost.rows(4), slow: false, name: '按程序' }), U.reading($('coverage'), { ghost: U.ghost.rows(1), slow: false, name: '读数范围' }));
      renderPrograms(null);
    }
    document.querySelectorAll('[data-days]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.days === days)));
    const resource = params.has('fixture') && days === '7' ? 'computer/traffic7' : 'computer/traffic';
    watch = window.Live.watch(resource, { days }, {
      phase(s) {
        states.set('traffic', s);
        if (rangeStatus.textContent && ['ready', 'none', 'gone', 'paused'].includes(s.phase)) rangeStatus.textContent = '';
        if (s.data == null && !traffic) {
          if (s.offline || ['none', 'gone'].includes(s.phase) && !s.meta?.publicationRevoked) render(null);
          else trafficReads.forEach(r => r.set(s));
        }
      },
      data(d, meta) {
        states.set('traffic', { ...states.get('traffic'), nextAt: meta.nextAt, readFailed: meta.readFailed });
        if (!d && traffic && viewer === meta.viewer.kind && !meta.withdrawn && !meta.publicationRevoked && meta.status !== 403) return;
        if (viewer !== meta.viewer.kind) { clearPrograms(); viewer = meta.viewer.kind; }
        const shown = traffic != null; traffic = d; shownDays = days;
        if (shown) U.anchor(() => render(d)); else render(d);
        if (d) trafficReads.forEach(r => r.done());
      },
      link(s) {
        link('traffic', s);
        if (!s.offline && !s.data && s.meta?.publicationRevoked) { traffic = null; render(null, true); }
        else if (!s.data && ['none', 'gone', 'paused'].includes(s.phase) && (!traffic || s.offline || s.publicPaused || viewer !== s.viewer?.kind || s.meta?.withdrawn || s.meta?.status === 403)) { traffic = null; render(null); }
        document.querySelectorAll('.l2-col').forEach(el => U.blockNote(el, s));
      },
    });
  }
  document.querySelectorAll('[data-days]').forEach(button => button.addEventListener('click', () => {
    if (U.offline?.() || button.dataset.days === days) return;
    days = button.dataset.days;
    const at = traffic?.source_at ?? traffic?.to ?? traffic?.at;
    rangeStatus.innerHTML = traffic ? (Number.isFinite(Date.parse(at)) ? `${when(at)} 的数` : '') : U.waitCell();
    const url = new URL(location.href); url.searchParams.set('days', days); history.replaceState(null, '', url);
    read();
  }));
  U.onBeijingDayChange(() => { if (today) renderHead(today); if (traffic) render(traffic); });
  read(); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
