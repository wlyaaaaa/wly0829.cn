// 实况里面三页（智能体、自动任务、AI 账本）共用的“行情屏”零件：快讯条、跳数、细线图、页面开头那几步。
// 只给 body.page--tape 的三页用；读数照旧走 Live.watch，文字照旧过 LiveUI.fieldHtml（访客版的“仅本人可见”由它写）。
(() => {
  'use strict';
  const U = window.LiveUI, Live = window.Live, { esc } = U;
  const params = new URLSearchParams(location.search);
  const HOSTS = [
    { id: 'claude', name: 'Claude', color: '#e8913f' },
    { id: 'codex', name: 'Codex', color: '#16a6c4' },
    { id: 'antigravity', name: 'Antigravity', color: '#7a63e8' },
  ];
  const TONE = { ok: '#00a650', repair: '#d48806', owner: '#d48806', bad: '#d93b3b', off: '#9a988f' };
  const list = v => Array.isArray(v) ? v : [];
  const known = v => typeof v === 'number' && Number.isFinite(v);
  const stamp = at => { const t = Date.parse(at); return Number.isFinite(t) ? t : null; };
  const bj = at => { const t = stamp(at); return t == null ? null : new Date(t + 8 * 3600000); };
  const two = n => String(n).padStart(2, '0');
  const clock = at => { const d = bj(at); return d ? `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : ''; };
  const dayKey = at => { const d = bj(at); return d ? d.toISOString().slice(0, 10) : ''; };
  const today = () => dayKey(Live?.clock?.() ?? new Date().toISOString());
  const day = at => { const k = dayKey(at); return !k ? '' : k.slice(0, 4) === today().slice(0, 4) ? k.slice(5) : k; };
  // “11-23 08:02”；今天的只写钟点，跨年带四位年份
  const when = at => !stamp(at) ? '' : dayKey(at) === today() ? clock(at) : `${day(at)} ${clock(at)}`;
  const int = n => known(n) ? Math.round(n).toLocaleString('zh-CN') : '';
  const dec = (n, d = 1) => known(n) ? (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('zh-CN', { maximumFractionDigits: d }) : '';
  const pct = x => known(x) ? `${Math.round(x * 100)}%` : '';
  const hours = minutes => known(minutes) ? (minutes >= 600 ? int(minutes / 60) : dec(minutes / 60)) : '';
  const duration = seconds => {
    if (!known(seconds)) return '';
    if (seconds < 60) return `${Math.max(1, Math.round(seconds))} 秒`;
    if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟`;
    const h = Math.floor(seconds / 3600), m = Math.round(seconds % 3600 / 60);
    return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
  };
  const ms = n => !known(n) ? '' : n < 1000 ? `${Math.round(n)} ms` : n < 60000 ? `${dec(n / 1000)} s` : `${dec(n / 60000)} 分`;
  const path = (href, query = {}) => {
    if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return '';
    const url = new URL(href, location.origin);
    for (const [key, val] of Object.entries(query)) if (val != null && val !== '') url.searchParams.set(key, val);
    if (params.has('fixture') && url.pathname.startsWith('/live/')) url.searchParams.set('fixture', params.get('fixture'));
    return url.pathname + url.search + url.hash;
  };
  const link = (href, label, cls = 'tp-link') => path(href) ? `<a class="${cls}" href="${esc(path(href))}">${label}</a>` : label;
  const fog = (text = U.waitWord) => `<span class="tp-fog">${U.waitText(text)}</span>`;
  // 后台给的字一律过这里：访客版藏起来的写清“〈哪一样〉仅本人可见”
  const field = (value, viewer, name = '') => value == null || value === '' ? '' : U.fieldHtml(value, { name, kind: viewer });
  const plain = (value, viewer) => U.fieldText(value, viewer);
  const hostOf = id => HOSTS.find(h => h.id === String(id || '').toLowerCase() || h.name === id);

  // —— 大数跳：进页从 0 跳到当前值，之后读数变了从旧值跳到新值 ——
  // <span data-num="68" data-key="acc-claude" data-fmt="int|dec|pct100">68</span>
  const seen = new Map();
  function count(root) {
    for (const el of root.querySelectorAll('[data-num]')) {
      const target = Number(el.dataset.num), key = el.dataset.key || '', from = seen.has(key) ? seen.get(key) : 0;
      if (!Number.isFinite(target)) continue;
      seen.set(key, target);
      if (from === target) continue;
      const fmt = el.dataset.fmt || 'int', digits = fmt === 'dec' ? 1 : 0;
      const show = v => fmt === 'dec' ? dec(v, digits) : int(v);
      const start = performance.now(), span = 900;
      const step = now => {
        if (Number(el.dataset.num) !== target || !el.isConnected) return;
        const t = Math.min(1, (now - start) / span), e = 1 - (1 - t) ** 3;
        el.textContent = show(from + (target - from) * e);
        if (t < 1) requestAnimationFrame(step);
      };
      el.textContent = show(from);
      requestAnimationFrame(step);
      if (seen.size && key && from !== 0) el.closest('.tp-flashable')?.classList.add('tp-flash');
    }
  }
  const big = (value, key, fmt = 'int') => known(value)
    ? `<span data-num="${fmt === 'dec' ? Math.round(value * 10) / 10 : Math.round(value)}" data-key="${esc(key)}" data-fmt="${fmt}">${fmt === 'dec' ? dec(value) : int(value)}</span>` : '';

  const terminalNote = state => state?.publicPaused || state?.meta?.publicationRevoked ? state.say || state.text
    : [401, 403].includes(state?.meta?.status) ? '这部分只对本人开放' : state?.meta?.withdrawn ? '没有记录' : '';
  // —— 快讯条：一直从右往左滚；新来的一条从最前面推进来，10 分钟内的标“新” ——
  function ticker(host) {
    host.innerHTML = '<div class="tp-ticker" data-state="on" role="region" aria-label="实时快讯"><span class="tp-ticker__label"><span class="tp-ticker__dot" aria-hidden="true"></span>实时</span>' +
      '<div class="tp-ticker__window"><div class="tp-ticker__track"></div></div></div>';
    const bar = host.firstChild, track = bar.querySelector('.tp-ticker__track');
    // 字一直在走，松开时仍让浏览器点击按下的那条链接。
    track.addEventListener('pointerdown', e => {
      if (e.button === 0) e.target.closest('a[href]')?.setPointerCapture(e.pointerId);
    });
    let last = '', known = new Set(), retryAt, wasBackup = false;
    const retryLine = (at, missing = false) => U.waitMissingHtml(at, missing ? '快讯待补读数' : '快讯这次没读到');
    function item(row, fresh) {
      const t = stamp(row.at), isNew = t && Date.now() - t < 10 * 60000;
      const body = `${row.at ? `<b>${esc(wasBackup && t != null ? window.Live.stamp(row.at, true) : when(row.at))}</b>` : ''}${row.actor ? `<strong>${esc(row.actor)}</strong>` : ''}${row.html || esc(row.text || '')}${isNew ? '<i>新</i>' : ''}`;
      const cls = `tp-ticker__item${fresh ? ' is-new' : ''}`, tone = row.tone ? ` data-tone="${esc(row.tone)}"` : '';
      const href = path(row.href);
      if (href && body.includes('data-trust-view="private"')) return `<span class="${cls}"${tone}>${body} <a href="${esc(href)}" aria-label="看这一轮">›</a></span>`;
      if (row.mark) {
        const link = href ? `<a href="${esc(href)}" style="display:contents;color:inherit;text-decoration:none">${body}</a>` : body;
        return `<span class="${cls}"${tone}>${link}${row.mark}</span>`;
      }
      return href ? `<a class="${cls}"${tone} href="${esc(href)}">${body}</a>` : `<span class="${cls}"${tone}>${body}</span>`;
    }
    return {
      set(rows, { off = false, backup = false, state } = {}) {
        if (backup !== wasBackup) {
          const label = backup ? '备用' : '实时';
          bar.querySelector('.tp-ticker__label').lastChild.textContent = label;
          bar.setAttribute('aria-label', label + '快讯');
          wasBackup = backup;
        }
        rows = list(rows).filter(r => r && (r.text || r.html));
        const mode = off || backup ? 'off' : 'on';
        if (bar.dataset.state !== mode) bar.dataset.state = mode;
        const waiting = !rows.length && !!(off || state && !state.data), failed = waiting && !!state?.readFailed;
        const offline = waiting && !!(state?.offline || state?.hostOff), terminal = waiting && terminalNote(state), missing = waiting && !failed && state?.phase === 'none';
        const sign = JSON.stringify([backup, waiting, offline, terminal, failed, missing, rows.map(r => [r.at, r.actor, r.text, r.html, r.mark, r.tone, r.href])]);
        const nextAt = state?.nextAt, note = !offline && !terminal && (failed || missing);
        if (sign === last) {
          if (note && retryAt !== nextAt) track.querySelectorAll('[data-tp-retry]').forEach(el => { el.innerHTML = retryLine(nextAt, missing); });
          retryAt = nextAt;
          return;
        }
        retryAt = nextAt;
        last = sign;
        const focused = track.contains(document.activeElement) && document.activeElement.href;
        const keys = rows.map(r => `${r.at}|${r.actor}|${r.text || r.html}`);
        const first = known.size === 0;
        const html = rows.map((r, i) => item(r, !first && !known.has(keys[i]))).join('');
        known = new Set(keys);
        // 无快讯行（降级、离线、等数或空态）时静态单行清爽展示一句提示，不重复拼接也不开跑马灯动画。
        if (!rows.length) {
          bar.classList.add('tp-ticker--static');
          track.innerHTML = `<span class="tp-ticker__item"${note ? ' data-tp-retry' : ''}>${offline ? U.offlineCardText() : terminal ? esc(terminal) : note ? retryLine(nextAt, missing) : waiting ? U.waitLine(U.waitWord, '快讯') : '最近没有新动静，有新的会马上出现在这里'}</span>`;
          track.style.animation = 'none';
          return;
        }
        bar.classList.remove('tp-ticker--static');
        // 两遍拼起来，滚到一半无缝接回开头；内容不够一屏时多拼几遍
        track.innerHTML = html;
        const win = bar.querySelector('.tp-ticker__window').clientWidth;
        if (track.scrollWidth < win) track.innerHTML = `<span style="display:inline-flex;align-items:center;height:100%;padding-right:${win}px">${track.innerHTML}</span>`;
        const one = track.scrollWidth, need = Math.max(2, Math.ceil((bar.clientWidth * 2) / Math.max(1, one)));
        const unit = track.innerHTML;
        track.innerHTML = unit.repeat(need % 2 ? need + 1 : need);
        if (focused) [...track.querySelectorAll('a')].find(el => el.href === focused)?.focus({ preventScroll: true });
        const width = track.scrollWidth / 2;
        track.style.setProperty('--tp-dur', `${Math.max(20, width / 70)}s`);
        track.style.animation = 'none'; void track.offsetWidth; track.style.animation = '';
      },
    };
  }

  // —— 图 ——
  function ring(done, total, { size = 92, color = TONE.ok, label } = {}) {
    const r = size / 2 - 7, c = 2 * Math.PI * r, share = known(done) && total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
    const text = label ?? (known(done) && total ? `${done}/${total}` : '··');
    return `<svg class="tp-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(text)}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgb(20 20 19 / .08)" stroke-width="8"/>
      <circle class="tp-ring__arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - share)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central">${esc(text)}</text></svg>`;
  }
  // 横轴标签规整与防撞抽稀：跨年统一用紧凑短标（如 12-26 / 09-28 周），仅在首格与年界格补注 4 位年份，按槽宽动态抽稀防重叠
  const estWidth = (s, fs = 11) => [...String(s ?? '')].reduce((a, c) =>
    a + (/[\u3400-\u9fff\u3000-\u303f\uff00-\uffef]/.test(c) ? fs * 1.05 : fs * 0.64), 0);
  function axisTicks(rawLabels, { x, width, fontSize = 11, subFontSize = 10, minGap = 8, maxTicks = 0, forceLast = true } = {}) {
    const cy = today().slice(0, 4);
    const items = list(rawLabels).map((raw, i) => {
      if (raw && typeof raw === 'object') {
        const text = String(raw.text ?? '');
        const m = /^(\d{4})-(\d{2}-\d{2})(.*)$/.exec(text);
        return {
          i, text: m ? m[2] + m[3] : text,
          year: raw.year ? String(raw.year) : m ? m[1] : '',
          sub: raw.sub ? String(raw.sub) : '',
          title: String(raw.title ?? text),
        };
      }
      const s = String(raw ?? '');
      const m = /^(\d{4})-(\d{2}-\d{2})(.*)$/.exec(s);
      return { i, text: m ? m[2] + m[3] : s, year: m ? m[1] : '', sub: '', title: s };
    });
    const n = items.length;
    if (!n) return { items: [], ticks: [], hasSub: false };
    const explicitYears = new Set(items.map(it => it.year).filter(Boolean));
    const crossYear = explicitYears.size > 1 || [...explicitYears].some(y => y !== cy);
    if (crossYear) {
      for (const it of items) {
        if (!it.year && (/^\d{2}-\d{2}(?:$|\s)/.test(it.text) || it.text === '今天')) it.year = cy;
      }
    }
    const leftBound = 2, rightBound = Math.max(leftBound + 1, (width || 520) - 2);
    const boxOf = it => {
      const cx = x(it.i);
      const w = Math.max(estWidth(it.text, fontSize), it.sub ? estWidth(it.sub, subFontSize) : 0, crossYear && it.year ? estWidth(it.year, subFontSize) : 0);
      if (cx - w / 2 < leftBound) return { tx: leftBound, anchor: 'start', left: leftBound, right: leftBound + w };
      if (cx + w / 2 > rightBound) return { tx: rightBound, anchor: 'end', left: rightBound - w, right: rightBound };
      return { tx: cx, anchor: 'middle', left: cx - w / 2, right: cx + w / 2 };
    };
    const boxes = items.map(boxOf);
    const maxW = Math.max(1, ...boxes.map(b => b.right - b.left));
    const slot = n > 1 ? Math.abs(x(n - 1) - x(0)) / (n - 1) : (width || 520);
    const step = Math.max(1, maxTicks ? Math.ceil(n / maxTicks) : 1, Math.ceil((maxW + minGap) / Math.max(1, slot)));
    const picked = [];
    const lastBox = forceLast && n > 1 ? boxes[n - 1] : null;
    for (let i = 0; i < n; i++) {
      const isLast = i === n - 1;
      if (!isLast && i % step !== 0) continue;
      const b = boxes[i];
      if (!isLast && lastBox && b.right + minGap > lastBox.left) continue;
      if (picked.length && b.left < boxes[picked.at(-1)].right + minGap) {
        if (isLast) {
          while (picked.length && b.left < boxes[picked.at(-1)].right + minGap) picked.pop();
        } else continue;
      }
      picked.push(i);
    }
    let prevYear = '';
    const ticks = picked.map((idx, pos) => {
      const it = items[idx], b = boxes[idx];
      let sub = it.sub;
      if (!sub && crossYear && it.year) {
        if (pos === 0 || it.year !== prevYear) sub = it.year;
      }
      if (it.year) prevYear = it.year;
      return { ...it, ...b, sub };
    });
    return { items, ticks, hasSub: ticks.some(t => Boolean(t.sub)) };
  }
  // 折线：series [{color, name, values:[number|null]}]，labels 是横轴每一格的字（支持字符串或 {text, year?, sub?, title?}）
  function line({ series, labels, width = 520, height = 210, max, fmt = pct, draw = true, unit = '', labelFontSize = 11, minGap = 8 }) {
    const C = window.LiveChart, marks = [];
    const sc = C.limits(series.map(s => s.values.filter(known)), { ceil: max });
    const fixed = max != null;
    max ??= niceMax(Math.max(1, sc.max));
    const padL = 40, padR = 46, w = width - padL - padR, n = labels.length;
    const x = i => padL + (n <= 1 ? w / 2 : i * w / (n - 1));
    const subSize = width >= 440 ? 10.5 : 9.5, subDy = width >= 440 ? 14 : 12;
    const axis = axisTicks(labels, { x, width, fontSize: labelFontSize, subFontSize: subSize, minGap });
    const extraB = axis.hasSub ? (width >= 440 ? 15 : 13) : 0, svgH = height + extraB;
    const pad = { l: padL, r: padR, t: sc.upper ? 19 : 12, b: 26 + extraB }, h = svgH - pad.t - pad.b;
    const y = v => pad.t + h - Math.max(0, Math.min(1, v / max)) * h;
    const ticks = (fixed || max % 4 === 0 ? [0, .25, .5, .75, 1] : [0, .5, 1]).map(f => f * max);
    let out = ticks.map(v => `<line class="tp-gridline" x1="${pad.l}" x2="${pad.l + w}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end">${esc(fmt(v))}</text>`).join('');
    out += axis.ticks.map(t => `<text x="${t.tx}" y="${height - 6}" text-anchor="${t.anchor}">${esc(t.text)}${t.sub ? `<tspan x="${t.tx}" dy="${subDy}" style="font-size:${subSize}px;fill:#8a897f">${esc(t.sub)}</tspan>` : ''}</text>`).join('');
    const ends = [];
    for (const [index, s] of series.entries()) {
      const t = C.discrete(s.values, x, y, { min: 0, max }, { marks, color: s.color });
      if (t.band) out += `<path d="${t.band}" fill="${s.color}" opacity=".12"/>`;
      if (t.line) out += `<path class="tp-series${draw ? ' tp-draw' : ''}" pathLength="1" stroke="${s.color}" d="${t.line}"${index > 1 ? ' style="opacity:.62;stroke-width:1.5"' : ''}/>`;
      let lastPoint;
      s.values.forEach((v, i) => {
        if (!known(v)) return;
        lastPoint = [x(i), y(v), v];
        if (!t.dense) out += `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="#fff" stroke="${s.color}" stroke-width="2"><title>${esc(axis.items[i]?.title ?? labels[i])} · ${esc(fmt(v))}${unit}</title></circle>`;
      });
      if (lastPoint) {
        out += `<circle class="tp-pulse" cx="${lastPoint[0]}" cy="${lastPoint[1]}" r="4" fill="${s.color}"/><circle cx="${lastPoint[0]}" cy="${lastPoint[1]}" r="4" fill="${s.color}"/>`;
        ends.push({ y: lastPoint[1], v: lastPoint[2], color: s.color });
      }
    }
    out += C.extremes(marks, pad.l, pad.l + w, pad.t, pad.t + h, fmt);
    // 线末端的数，挤在一起时上下错开
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 15) ends[i].y = ends[i - 1].y + 15;
    out += ends.map(e => `<rect x="${pad.l + w + 7}" y="${e.y - 8}" width="38" height="16" rx="4" fill="${e.color}"/><text x="${pad.l + w + 26}" y="${e.y + 4}" text-anchor="middle" style="fill:#fff;font-weight:700">${esc(fmt(e.v))}${unit}</text>`).join('');
    return `<svg class="tp-chart" viewBox="0 0 ${width} ${svgH}" role="img">${out}</svg>`;
  }
  // 竖着的堆叠柱：rows [{label, parts:[{value,color}], total, text}]
  function columns({ rows, width = 520, height = 220, fmt = v => int(v), grow = true, highlight = -1, labelFontSize, minGap = 8 }) {
    const padL = 36, padR = 8, w = width - padL - padR, n = Math.max(1, rows.length);
    const xPos = i => padL + (i + .5) * w / n;
    const small = w / n < 62, fs = labelFontSize ?? (small ? 10.5 : 11);
    const subSize = width >= 440 ? 10 : 9.5, subDy = width >= 440 ? 13 : 12;
    const axis = axisTicks(rows.map(r => r.label), { x: xPos, width, fontSize: fs, subFontSize: subSize, minGap });
    const extraB = axis.hasSub ? (width >= 440 ? 14 : 13) : 0, svgH = height + extraB;
    const pad = { l: padL, r: padR, t: 22, b: 26 + extraB }, h = svgH - pad.t - pad.b;
    const max = Math.max(1e-9, ...rows.map(r => r.total || r.parts.reduce((s, p) => s + (p.value || 0), 0)));
    const nice = niceMax(max), bw = Math.min(46, w / n * .56);
    let out = [0, .5, 1].map(f => { const v = nice * f, yy = pad.t + h - f * h; return `<line class="tp-gridline" x1="${pad.l}" x2="${pad.l + w}" y1="${yy}" y2="${yy}"/><text x="${pad.l - 6}" y="${yy + 4}" text-anchor="end">${esc(fmt(v))}</text>`; }).join('');
    rows.forEach((r, i) => {
      const cx = xPos(i); let top = pad.t + h;
      const total = r.total ?? r.parts.reduce((s, p) => s + (p.value || 0), 0);
      out += `<g class="${grow ? 'tp-grow' : ''}" style="animation-delay:${i * 60}ms">`;
      for (const p of r.parts) {
        const ph = (p.value || 0) / nice * h; if (ph <= 0) continue;
        top -= ph; out += `<rect x="${cx - bw / 2}" y="${top}" width="${bw}" height="${ph}" fill="${p.color}"/>`;
      }
      out += '</g>';
      if (i === highlight) out += `<rect x="${cx - bw / 2 - 4}" y="${top - 4}" width="${bw + 8}" height="${pad.t + h - top + 4}" fill="none" stroke="#00a650" stroke-width="1.5" rx="4"/>`;
      if (total > 0 || r.text) out += `<text class="tp-val" x="${cx}" y="${top - 6}" text-anchor="middle">${esc(r.text ?? fmt(total))}</text>`;
    });
    out += axis.ticks.map(t => `<text x="${t.tx}" y="${height - 6}" text-anchor="${t.anchor}"${small ? ' style="font-size:10.5px"' : ''}>${esc(t.text)}${t.sub ? `<tspan x="${t.tx}" dy="${subDy}" style="font-size:${subSize}px;fill:#8a897f">${esc(t.sub)}</tspan>` : ''}</text>`).join('');
    out += `<line class="tp-axis" x1="${pad.l}" x2="${pad.l + w}" y1="${pad.t + h}" y2="${pad.t + h}"/>`;
    return `<svg class="tp-chart" viewBox="0 0 ${width} ${svgH}" role="img">${out}</svg>`;
  }
  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = 10 ** Math.floor(Math.log10(v)), f = v / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  // 30 天正负小柱：成朝上（绿），坏朝下（红），没记录的天画一道灰底线
  function posneg(days, { width = 150, height = 34 } = {}) {
    const n = Math.max(1, days.length), bw = width / n, mid = height * .62;
    const max = Math.max(1, ...days.map(d => d.success || 0)), maxBad = Math.max(1, ...days.map(d => d.failed || 0));
    let out = `<line x1="0" x2="${width}" y1="${mid}" y2="${mid}" stroke="rgb(20 20 19 / .12)"/>`;
    days.forEach((d, i) => {
      const x = i * bw + bw * .18, w = Math.max(1.5, bw * .64);
      if (d.success == null && d.failed == null) { out += `<rect x="${x}" y="${mid - 1}" width="${w}" height="2" fill="rgb(20 20 19 / .12)"/>`; return; }
      if (d.success > 0) { const hh = Math.max(3, d.success / max * (mid - 2)); out += `<rect class="tp-grow" style="animation-delay:${i * 18}ms" x="${x}" y="${mid - hh}" width="${w}" height="${hh}" fill="#00a650" rx="1"/>`; }
      if (d.failed > 0) { const hh = Math.max(4, d.failed / maxBad * (height - mid - 1)); out += `<rect x="${x}" y="${mid + 1}" width="${w}" height="${hh}" fill="#d93b3b" rx="1"/>`; }
    });
    return `<svg class="tp-chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">${out}</svg>`;
  }

  // —— 页面开头：页眉、回实况、快讯条、读数 ——
  function boot({ resource, query = {}, ask, back = '/live/', onState }) {
    const root = document.getElementById('tp-root'), backLink = document.querySelector('[data-back]');
    if (backLink) { backLink.href = path(back); backLink.addEventListener('click', U.restoreBack); }
    const bar = U.topbar({ ask });
    const tick = ticker(document.getElementById('tp-ticker'));
    // 节点会留到下一轮。动效播完撤下标记，下一次变化还能重新闪亮。
    root.addEventListener('animationend', ({ target, animationName }) => {
      if (animationName === 'tp-flash') target.classList.remove('tp-flash');
      if (animationName.startsWith('ag-hgrow') || animationName === 'ag-h24-peak-in') target.classList.remove('is-grow');
    });
    // 等调用方拿到返回值再开始读，免得缓存里的旧数同步回调时页面变量还没赋值
    queueMicrotask(() => Live.watch(resource, query, { phase(next) {
      bar?.set(next);
      window.LiveView?.owner?.(next.viewer);
      root.tapeViewer = viewerOf(next);
      onState(next);
    } }));
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
    return { root, tick };
  }
  const viewerOf = state => state?.meta?.viewer?.kind === 'owner' || state?.viewer?.kind === 'owner' ? 'owner' : 'public';
  // 连接状态统一由页顶横幅显示。暂停公开仍在这里说明。
  const stateNote = (state, label) => state?.publicPaused ? `<p class="tp-note" data-tone="off">${esc(state.text)}</p>` : '';
  const placeholder = (state, label) => `<p class="tp-placeholder">${state?.hostOff
    ? `<span role="status">${esc(state.say && /关机/.test(state.say) ? state.say : '电脑已关机，开机后可看。')}</span>`
    : state?.offline
      ? `<span role="status">${U.waitMissingHtml(state.nextAt, label + '暂时没读到，正在重连', true)}</span>`
    : state?.meta?.publicationRevoked ? U.waitLine(U.againWord, label, state.nextAt)
    : terminalNote(state) ? esc(terminalNote(state))
    : state?.readFailed || state?.phase === 'error'
      ? `<span role="status">${U.waitMissingHtml(state.nextAt, label + '暂时没读到，正在重连', true)}</span>`
    : state?.phase === 'none' ? U.waitMissingHtml(state.nextAt) : U.waitLine(U.waitWord, label)}</p>`;
  // 轮次、事项、日期会插队。按自己的标识找回原节点，其余同一格只改有变化的字和属性。
  const slot = n => n.nodeName + ':' + (n.id || n.dataset?.key || n.dataset?.pick || n.dataset?.day ||
    n.getAttribute?.('href') || n.classList?.[0] || '');
  function updateRows(parent, next) {
    let at = parent.firstChild;
    for (const part of [...next.childNodes]) {
      const key = slot(part);
      let node = at;
      while (node && slot(node) !== key) node = node.nextSibling;
      if (!node) { parent.insertBefore(part, at); continue; }
      if (node !== at) (parent.moveBefore || parent.insertBefore).call(parent, node, at);
      at = node.nextSibling;
      if (node.isEqualNode(part)) continue;
      if (node.nodeType !== 1) { node.nodeValue = part.nodeValue; continue; }
      if (node.dataset.num && node.dataset.num === part.dataset.num) continue; // 跳数途中
      if (node.classList.contains('notice-target')) part.classList.add('notice-target');
      for (const a of [...node.attributes]) if (!part.hasAttribute(a.name)) node.removeAttribute(a.name);
      for (const a of part.attributes) if (node.getAttribute(a.name) !== a.value) node.setAttribute(a.name, a.value);
      updateRows(node, part);
    }
    while (at) { const rest = at.nextSibling; at.remove(); at = rest; }
  }
  function paint(root, html, measure, words) {
    // 进场标记只给第一帧，不能让它们退场时把同一份读数再画一遍。
    const sign = html.replace(/<g class="(?:tp-grow)?" style="animation-delay:\d+ms">/g, '<g>')
      .replace(/ (?:is-grow|tp-draw|tp-flash)(?="| ag-dim")| data-fresh(?=>)/g, '');
    const switched = root.tapeViewer !== root.tapeAudience;
    if (!switched && root.tapeContent === sign) return false;
    const next = root.cloneNode(false);
    next.innerHTML = window.LiveWait.againMarksHtml(html);
    if (words) window.LiveBoardWrap.prose(next, words);
    const open = new Map([...root.querySelectorAll('details[id]')].map(el => [el.id, el.open]));
    for (const el of next.querySelectorAll('details[id]')) if (open.has(el.id)) el.open = open.get(el.id);
    const focus = document.activeElement, selection = window.getSelection();
    const anchor = window.scrollY > 0 && [!selection?.isCollapsed && selection?.anchorNode?.parentElement, focus, ...[...root.querySelectorAll(':hover')].reverse(),
      document.elementFromPoint(innerWidth / 2, 125)].find(el => {
        if (!el || !root.contains(el) || el === root) return false;
        const r = el.getBoundingClientRect();
        return r.top >= 80 && r.top < innerHeight && r.height;
      });
    const top = anchor && anchor.getBoundingClientRect().top;
    // 换身份不用上一版的节点，也不从上一版的数开始跳。
    if (switched) { seen.clear(); root.replaceChildren(...next.childNodes); }
    else updateRows(root, next);
    count(root);
    measure?.();
    root.tapeAudience = root.tapeViewer;
    root.tapeContent = sign;
    if (root.contains(focus) && document.activeElement !== focus) focus.focus({ preventScroll: true });
    if (anchor?.isConnected) {
      const delta = anchor.getBoundingClientRect().top - top;
      if (Math.abs(delta) > .5) window.scrollBy({ top: delta, behavior: 'instant' });
    }
    // 进页那一次柱子长出来、线描出来；之后每轮读数重画不再重播
    if (!root.dataset.painted) { root.dataset.painted = '1'; setTimeout(() => root.classList.add('tp-still'), 1600); }
    return true;
  }
  // 点了某个按钮整块重画时，让这个按钮停在原来的位置
  function keep(root, selector, update) {
    const top = root.querySelector(selector)?.getBoundingClientRect().top;
    update();
    const again = root.querySelector(selector);
    if (again && top != null) window.scrollBy(0, again.getBoundingClientRect().top - top);
    again?.focus({ preventScroll: true });
  }
  const reveal = id => {
    const target = id && document.getElementById(id);
    if (!target) return false;
    if (target.matches('details')) target.open = true;
    // 下一帧再按 id 找一次：进页时读数一来常常连画两遍，先找到的那个已经被换掉了
    requestAnimationFrame(() => (document.getElementById(id) || target).scrollIntoView({ block: 'start' }));
    return true;
  };

  const lineDot = '<span class="tp-line-dot" aria-hidden="true">·&nbsp;</span>';
  // 先照原宽度排一次。折了的点换成换行，点和空格都不再占下一行的宽度。
  function fitDots(root, scope) {
    const dots = [...root.querySelectorAll('.tp-line-dot')];
    dots.forEach(dot => dot.classList.remove('is-folded'));
    const before = new Range();
    dots.filter(dot => {
      before.selectNodeContents(dot.closest(scope) || dot.parentElement);
      before.setEndBefore(dot);
      const prev = [...before.getClientRects()].filter(r => r.width).at(-1), box = dot.getBoundingClientRect();
      return box.width && (!prev || Math.abs(prev.top - box.top) >= box.height / 2);
    }).forEach(dot => dot.classList.add('is-folded'));
  }
  window.LiveTape = { HOSTS, TONE, list, known, stamp, clock, day, dayKey, when, int, dec, pct, hours, duration, ms, path, link, fog, field, plain, you: U.you, lineDot, fitDots,
    hostOf, count, big, ticker, ring, axisTicks, line, columns, posneg, niceMax, boot, viewerOf, stateNote, placeholder, paint, keep, reveal, esc };
})();
