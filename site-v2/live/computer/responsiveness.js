(() => {
  'use strict';
  const RESOURCE = 'computer/responsiveness';
  const POLL_MS = 5000, FRESH_MS = 15000, MAX_POLL_MS = 60000;
  const remaining = (data, now) => Math.min(FRESH_MS, Date.parse(data.activity_last_sample_at) + FRESH_MS - now);
  const labels = ['近 5 分钟帧时间突增', '当前无响应', '近 5 分钟无响应'];

  function readings(data, fresh, { esc, time, cutoffStamp }) {
    const count = (n, unit) => `${esc(n)} ${unit}`;
    const formatTime = cutoffStamp || time;
    const clock = at => Number.isFinite(Date.parse(at)) ? esc(formatTime(at)) : '';
    const last = (n, at) => {
      const stamp = n > 0 && clock(at);
      return stamp ? ` · 最近一次 ${stamp}` : '';
    };
    const stamp = clock(data.activity_last_sample_at);
    const hung = fresh || stamp ? data.current_hung_count : null;
    const names = data.current_hung || [], recent = data.recent_hung || [];
    const spike = data.frametime_spike_samples, past = data.recent_hung_count;
    const rows = list => `<ul class="rows stability-events">${list.map(item => {
      const from = clock(item.first_observed_at), to = clock(item.last_observed_at);
      const period = from && to ? `${from} 至 ${to}` : from || to;
      return `<li class="row"><div class="row__text"><p class="row__main">${esc(item.process_name)} · 采到 ${esc(item.sample_count)} 次没响应</p>${period ? `<p class="row__sub">${period}</p>` : ''}</div></li>`;
    }).join('')}</ul>`;
    const more = recent.length > 5 ? `<details class="vz-more" data-fold-count="${recent.length - 5}"><summary class="more"><span class="stability-more">展开（还有 ${recent.length - 5} 条）</span><span class="stability-less">收起</span> <span class="more__chev">›</span></summary>${rows(recent.slice(5))}</details>` : '';
    const end = clock(data.window_end);
    // 已有的采样超过 15 秒后仍展示，标明采样时间。后台给出缺项原因时照常展示。
    const why = gap => typeof gap === 'string' ? esc(gap.trim())
      .replace(/读取|还没有结果/g, '<span class="computer-reaction-term">$&</span>') : '';
    const hungReading = hung == null ? why(data.current_hung_gap) || '当前无响应状态未读到'
      : (fresh && hung === 0 ? '现在没有' : count(hung, '个')) + (hung > 0 && names.length ? ` · ${names.map(esc).join('、')}` : '') + (!fresh && stamp ? ` · ${stamp} 的数` : '');
    const values = [spike == null ? why(data.frametime_gap) || '没有可统计的帧时间样本' : count(spike, '次') + last(spike, data.last_spike_at),
      hungReading, past == null ? why(data.recent_hung_gap) || '近 5 分钟无响应的程序未读到' : count(past, '个程序') + last(past, data.last_hung_at)];
    const gaps = [spike, hung, past].map((n, i) => n == null ? values[i] : '');
    const shared = gaps.find((text, i) => text && gaps.indexOf(text) < i);
    const same = shared ? gaps.flatMap((text, i) => text === shared ? [i] : []) : [];
    return {
      values: values.map((text, i) => same.includes(i) ? '' : text),
      shared: shared ? (same.length === labels.length ? '' : same.map(i => labels[i]).join('、') + ' · ') + shared : '',
      details: recent.length ? `<p class="l2-part">无响应明细 · 程序窗口不响应，和画面卡顿分开算</p>${rows(recent.slice(0, 5))}${more}` : '',
      end: end ? `近 5 分钟响应窗口 · 统计到 ${end}` : '',
    };
  }

  function markup({ values, shared, details, end }) {
    const fields = labels.map((label, i) => `<div><dt class="l2-part">${label}</dt><dd class="row__main"${values[i] ? '' : ' hidden'}>${values[i]}</dd></div>`).join('');
    return `<div class="card__glass glass"><dl>${fields}</dl><p class="row__main" data-shared-gap${shared ? '' : ' hidden'}>${shared}</p><div class="computer-responsiveness__detail"${details ? '' : ' hidden'}>${details}</div><p class="row__sub computer-responsiveness__end" data-window-end${end ? '' : ' hidden'}>${end}</p></div>`;
  }
  const render = (data, now, ui) => markup(readings(data, remaining(data, now) >= 0, ui));

  function track(data, now, previous) {
    if (!data) return null;
    if (previous?.data === data && (!now || previous.now === now)) return previous;
    return { data, now, expires: performance.now() + remaining(data, Date.parse(now)) };
  }

  function mount(host) {
    const { Live, LiveUI } = window;
    let embedded, fallback, latest, audience, pending, expiry, retry, nextAt, previous;
    let delay = POLL_MS, failed = false, started = false, blocked = false, generation = 0;
    let absent = false, mainBlocked = false, disconnected = false, hostOff = false;
    let inView = typeof IntersectionObserver !== 'function' || typeof host?.getBoundingClientRect !== 'function';
    const denied = meta => meta?.withdrawn || meta?.publicationRevoked || [401, 403, 410].includes(meta?.status);
    function clear() {
      latest = fallback = embedded = null;
      blocked = true;
      generation++;
    }
    host.hidden = false;
    const loading = `<div class="card__glass glass">${LiveUI.waitCell(LiveUI.waitWord, '近 5 分钟电脑响应', true)}</div>`;
    LiveUI.html(host, loading, false);
    function paint() {
      clearTimeout(expiry);
      const reading = latest || fallback;
      const data = reading?.data, freshFor = reading?.expires - performance.now();
      if (!data && !blocked && !absent && !failed && !hostOff && !previous) return;
      const view = data == null ? null : readings(data, freshFor >= 0, LiveUI);
      const values = host.querySelector('dl')?.querySelectorAll('dd');
      host.hidden = data == null && (blocked || absent);
      const changed = [];
      if (!previous || !view || !values?.length) {
        LiveUI.html(host, view ? markup(view) : host.hidden ? '' : !failed && !hostOff ? loading :
          `<div class="card__glass glass"><p class="l2-part">近 5 分钟电脑响应</p><p class="row__main">${hostOff ? '电脑已关机，开机后可看。' : LiveUI.waitMissingHtml(disconnected || LiveUI.offline?.() ? null : nextAt, '电脑响应没读到，' + LiveUI.againWord, true)}</p></div>`, false);
        const detail = host.querySelector('.computer-responsiveness__detail');
        if (detail && view) detail._html = view.details;
      } else {
        view.values.forEach((text, i) => {
          if (text === previous.values[i]) return;
          values[i].hidden = !text;
          LiveUI.html(values[i], text, false);
          changed.push(values[i]);
        });
        if (view.shared !== previous.shared) {
          const gap = host.querySelector('[data-shared-gap]');
          gap.hidden = !view.shared;
          LiveUI.html(gap, view.shared, false);
        }
        if (view.details !== previous.details) {
          const detail = host.querySelector('.computer-responsiveness__detail');
          const open = detail.querySelector('details[open]:not([data-fold-flat])');
          detail.hidden = !view.details;
          LiveUI.html(detail, open ? view.details.replace('<details ', '<details open ') : view.details, false);
        }
        if (view.end !== previous.end) {
          const end = host.querySelector('[data-window-end]');
          end.hidden = !view.end;
          LiveUI.html(end, view.end, false);
        }
      }
      previous = view;
      if (changed.length && !document.hidden && document.documentElement.classList.contains('mo-on')) {
        const style = getComputedStyle(document.documentElement);
        const duration = 200 * (parseFloat(style.getPropertyValue('--mo-speed')) || 1);
        const easing = style.getPropertyValue('--mo-out').trim() || 'cubic-bezier(.16,1,.3,1)';
        for (const node of changed) node.animate({ opacity: [.15, 1] }, { duration, easing });
      }
      if (freshFor >= 0 && data.current_hung_count != null) expiry = setTimeout(paint, freshFor + 1);
    }
    async function poll() {
      if (!hostOff && Live.hostOff?.()) { hostOff = true; paint(); }
      if (document.hidden || pending || absent || mainBlocked || hostOff || Live.hostOff?.() || !RESOURCE) return;
      clearTimeout(retry);
      pending = true;
      const viewer = audience, current = generation;
      let ok = false;
      try {
        const { data, meta, now, offline, publicPaused, hostOff: replyHostOff } = await Live.get(RESOURCE);
        if (current === generation && (audience === viewer || audience === meta.viewer?.kind)) {
          disconnected = !!offline;
          hostOff = !!(replyHostOff || Live.hostOff?.());
          if (meta.status === 404 && !publicPaused && !denied(meta)) {
            latest = null;
            absent = true;
          } else if (publicPaused || denied(meta) || viewer && meta.viewer?.kind && meta.viewer.kind !== viewer) {
            clear();
          } else if ([200, 304].includes(meta.status) && meta.source !== 'fallback' && data && 'window_end' in data) {
            blocked = false;
            audience = meta.viewer?.kind;
            if (data.read_status !== 'pending' || (latest || fallback)?.data.current_hung_count == null) latest = track(data, offline ? null : now, latest);
            ok = true;
          }
        }
      } catch { // 临时故障保留同一身份最后一次成功的数据。
      } finally {
        pending = false;
        delay = ok || !failed ? POLL_MS : Math.min(MAX_POLL_MS, delay * 2);
        failed = !ok;
        nextAt = new Date(Date.now() + delay).toISOString();
        const ready = Boolean(latest || fallback);
        if (!absent && !mainBlocked && !hostOff && !Live.hostOff?.() && (inView || !ready)) retry = setTimeout(poll, current !== generation && !blocked ? 0 : delay);
        paint();
      }
    }
    document.addEventListener('visibilitychange', () => { if (started && !document.hidden && !hostOff && !Live.hostOff?.() && (inView || !latest && !fallback)) { paint(); poll(); } });
    // 首开距视口 1200px 内即提前首读一次，避免滚到卡片后出现空卡等待；拿到首数且卡片尚未进视口时暂不续轮询，滚近即恢复 5 秒实时刷新。
    if (typeof IntersectionObserver === 'function' && typeof host?.getBoundingClientRect === 'function') {
      new IntersectionObserver(entries => {
        const seen = entries.some(e => e.isIntersecting);
        if (seen === inView) return;
        inView = seen;
        if (!seen && (latest || fallback)) clearTimeout(retry);
        else if (seen && started && !document.hidden && !absent && !mainBlocked && !hostOff && !Live.hostOff?.()) poll();
      }, { rootMargin: '200px 0px 200px 0px' }).observe(host);
    }
    // 和电脑页共用同一个请求，从 link 取得内嵌块所在回包的服务端时钟。
    Live?.watch?.('computer', null, { link(state) {
      const wasBlocked = mainBlocked;
      mainBlocked = !!(state.publicPaused || denied(state.meta));
      if (mainBlocked) { clearTimeout(retry); clear(); paint(); return; }
      const data = state.data?.responsiveness;
      const wasHostOff = hostOff;
      disconnected = !!state.offline;
      hostOff = !!(state.hostOff || Live.hostOff?.());
      if (hostOff) { clearTimeout(retry); }
      const current = !state.offline && !state.publicPaused && [200, 304].includes(state.meta.status)
        && !['copy', 'fallback'].includes(state.meta.source);
      const old = embedded;
      embedded = track(data, current ? state.now : null, old);
      if (current && data?.window_end && (!audience || !state.meta.viewer?.kind || audience === state.meta.viewer.kind) && (blocked || absent)) {
        blocked = false;
        fallback = embedded;
        paint();
      } else if (old && fallback === old && data === old.data && embedded !== old) {
        fallback = embedded;
        paint();
      }
      if (hostOff && !data) paint();
      if (wasHostOff && !hostOff && !data && !latest && !fallback && !blocked && !absent && !failed) LiveUI.html(host, loading, false);
      if (started && (wasBlocked || wasHostOff) && !hostOff && !absent) poll();
    } });
    LiveUI.onBeijingDayChange?.(paint);
    LiveUI.near(host, () => { started = true; poll(); }, false, 1200);
    return (data, viewer) => {
      if (audience !== viewer) {
        latest = null;
        if (audience != null) { blocked = mainBlocked; absent = false; if (started) poll(); }
      }
      audience = viewer;
      fallback = blocked ? null : embedded?.data === data ? embedded : track(data, data?.window_end, fallback);
      paint();
    };
  }

  window.ComputerResponsiveness = { mount, render };
})();
