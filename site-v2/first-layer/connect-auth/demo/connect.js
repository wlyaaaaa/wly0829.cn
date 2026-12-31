// 连接参数来自现役登记；页面只显示、复制，不登录客户端。
(async () => {
  const syncGlow = () => document.body.classList.toggle('connect-glow-paused', document.hidden);
  document.addEventListener('visibilitychange', syncGlow);
  syncGlow();

  let data = null, offlineNote = '', sampleNote = '', reading = true;   // 第一次回话之前写“正在读…”，不写像没有这种接法的“还没读到”
  let scriptRetryAt, connectRead;
  const pick = { who: 'chatgpt', pc: 'main' };
  // 固定的接法（地址、认证、客户端 ID、命令）构建时已从现役登记写进页面（组装.py 的 connect_fixed）：
  // 进页先照它画，不等实时读数；读到以后照读到的。没写进来的（试看页）照旧等读数。
  const fixed = (() => { try { return JSON.parse(document.getElementById('connect-fixed')?.textContent || 'null'); } catch { return null; } })();
  const known = () => data || fixed;
  const plans = () => known()?.endpoints?.[pick.pc]?.plans || {};

  const segs = {};
  for (const el of document.querySelectorAll('.seg')) segs[el.dataset.name] = el;
  const mainUptime = document.createElement('span');
  mainUptime.className = 'seg__label';
  mainUptime.hidden = true;
  segs.pc.append(mainUptime);

  function uptimeText(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '';
    const hours = Math.floor(seconds / 3600);
    return hours >= 24
      ? `主机已开机 ${Math.floor(hours / 24)} 天 ${hours % 24} 小时`
      : `主机已开机 ${hours} 小时 ${Math.floor(seconds / 60) % 60} 分钟`;
  }
  // “主机已开机”照回包 main.probe_method 说怎么测的、main.stale_after 说多久算失效；
  // 过了有效期照常显示上次的开机时长，标几点的数；回包没给的那一半不写（M1073）
  const HOST_PROBES = { hardware_sample: '主机硬件采样' };
  const hostLimit = main => Number.isFinite(main?.stale_after) && main.stale_after > 0 ? main.stale_after : null;
  const spanText = n => n % 60 || n < 120 ? `${n} 秒` : `${n / 60} 分钟`;
  function showUptime(main) {
    const text = uptimeText(main?.uptime_seconds), limit = hostLimit(main), seen = main?.observed_at_unix;
    const old = text && limit && Number.isFinite(seen) && Date.now() / 1000 - seen > limit;
    mainUptime.textContent = old ? `${text} · ${window.Live.stamp(new Date(seen * 1000).toISOString())} 的数` : text;
    mainUptime.hidden = !mainUptime.textContent;
  }
  function hostNote() {
    const main = data?.main;
    if (mainUptime.hidden || !main) return '';
    const how = HOST_PROBES[main.probe_method], limit = hostLimit(main);
    if (!how && !limit) return '';
    return `“主机已开机”${[how && `是按${how}判断的`, limit && `超过 ${spanText(limit)}没有新采样就不算数`].filter(Boolean).join('，')}，不代表 AI 一定连得上`;
  }

  // —— 分段选择：黑色的那块滑到选中的一格 ——
  function place(seg, instant) {
    const thumb = seg.querySelector('.seg__thumb');
    const on = seg.querySelector('.seg__opt[aria-checked="true"]');
    if (!on) return;
    thumb.classList.toggle('is-instant', !!instant);
    thumb.style.setProperty('--x', on.offsetLeft + 'px');
    thumb.style.setProperty('--w', on.offsetWidth + 'px');
    if (instant) { void thumb.offsetWidth; thumb.classList.remove('is-instant'); }
  }

  function markSegs(instant) {
    const supported = pc => known()?.endpoints?.[pc]?.plans?.[pick.who];
    // 两台都没有这家的接法：不把选中推到副机冒充能选；两格都置灰、黑块收起，下面照实写两台都接不了这个软件
    const none = !!known() && !supported('main') && !supported('sub');
    if (known() && !none && !supported(pick.pc)) pick.pc = supported('main') ? 'main' : 'sub';
    for (const [name, seg] of Object.entries(segs)) {
      const empty = name === 'pc' && none;
      seg.classList.toggle('is-none', empty);
      for (const opt of seg.querySelectorAll('.seg__opt')) {
        const v = opt.dataset.v, on = pick[name] === v && !empty;
        opt.setAttribute('aria-checked', String(on));
        opt.tabIndex = on ? 0 : -1;
        if (name === 'pc') opt.disabled = !!known() && !supported(v);
      }
      place(seg, instant);
    }
  }

  // —— 复制：真能复制，点了出“已复制” ——
  async function writeClip(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove();
      return ok;
    }
  }

  // 浏览器不让写剪贴板时把原文选中，还可以手动复制。
  function copyBtn(text, source) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn copy';
    b.dataset.moPress = '';
    b.textContent = '复制';
    const copyOnce = async () => {
      const ok = await writeClip(text);
      if (!ok && source) getSelection()?.selectAllChildren(source);
      window.SiteNotice().set(ok ? 'ok' : 'fail', ok ? '已复制' : '没复制上，请手动复制', { retry: ok ? null : copyOnce });
    };
    b.addEventListener('click', copyOnce);
    return b;
  }

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function waitingForStatus() {
    const W = window.LiveWait, next = scriptRetryAt || connectRead?.nextAt;
    if (!W || connectRead?.hostOff || connectRead?.offline || connectRead?.publicPaused) return '';
    if (scriptRetryAt || connectRead?.readFailed) return next ? W.waitLine(W.againWord, '连接状态', next) : W.waitMissingHtml(null, '', true);
    return reading && connectRead && connectRead.phase !== 'idle' ? W.waitLine(W.waitWord, '连接状态') : '';
  }

  // —— 画出这一种组合 ——
  function build() {
    const plan = plans()[pick.who];
    const out = [];
    if (!plan) {
      // 读到了、两台都没有这家的接法：照实说接不了，别写成像还在读（访客会干等）
      const none = !!known() && !known().endpoints?.main?.plans?.[pick.who] && !known().endpoints?.sub?.plans?.[pick.who];
      const label = segs.who?.querySelector(`.seg__opt[data-v="${pick.who}"]`)?.textContent.trim();
      // 还在读、读不到时用实况共用的整块一行（live-wait.js）：等过 10 秒写已等多久。
      const W = window.LiveWait, said = offlineNote || (none && label ? `两台电脑现在都接不了“${label}”。` : connectRead?.meta?.status === 403 && connectRead.viewer?.kind === 'public' ? '可信设备可见' : '');
      const p = el('p', 'say', said);
      if (!said && W) p.innerHTML = scriptRetryAt || connectRead?.readFailed ? W.waitLine(W.againWord, '连接状态', scriptRetryAt || connectRead.nextAt)
        : reading ? W.waitLine(W.waitWord, '这个接法') : W.waitMissingHtml(connectRead?.nextAt, connectRead?.data?.gap);
      return [p];
    }
    // Claude、Codex：先写明是哪台上的程序去连
    if (plan.where) {
      const box = el('div', 'rows');
      const row = el('div', 'row');
      row.append(el('span', 'row__k', '在哪运行'), el('span', 'row__v row__v--plain', plan.where), el('span'));
      box.append(row);
      out.push(box);
    }
    if (plan.rows) {
      const box = el('div', 'rows');
      for (const [k, v, copy, word] of plan.rows) {
        const row = el('div', 'row'), value = el('span', word ? 'row__v row__v--word' : 'row__v', v);
        row.append(el('span', 'row__k', k), value);
        row.append(copy ? copyBtn(v, value) : el('span'));
        box.append(row);
      }
      out.push(box);
    }
    if (plan.cmds) {
      const box = el('div', 'cmds');
      for (const c of plan.cmds) {
        const row = el('div', 'cmd'), value = el('pre', 'cmd__v', c);
        row.append(value, copyBtn(c, value));
        box.append(row);
      }
      out.push(box);
    }
    if (plan.say) out.push(el('p', 'say', pick.who === 'self' ? plan.say.split('；')[0] : plan.say));
    // 自己看桌面没有“它”，这一句不出
    const host = hostNote(), tail = plan.quiet ? '' : '让它报出电脑名，报得出就是连上了。';
    const foot = offlineNote || sampleNote || (host ? `${host}${tail ? `；${tail}` : '。'}` : tail);
    const wait = waitingForStatus();
    if (foot || wait) {
      const note = el('p', 'sheet__foot', !wait || connectRead?.data || offlineNote ? foot : '');
      if (wait) note.insertAdjacentHTML('beforeend', (note.textContent ? ' · ' : '') + wait);
      out.push(note);
    }
    return out;
  }

  const body = document.querySelector('.sheet__body');
  const sheet = document.getElementById('sheet');
  let swapT = 0;

  function show(animate) {
    if (!animate) {
      sheet.replaceChildren(...build());
      return;
    }
    clearTimeout(swapT);
    const from = body.offsetHeight;
    body.style.height = from + 'px';
    sheet.classList.add('is-leaving');
    swapT = setTimeout(() => {
      sheet.replaceChildren(...build());
      sheet.classList.remove('is-leaving');
      sheet.classList.add('is-entering');
      const to = sheet.offsetHeight;
      requestAnimationFrame(() => {
        body.style.height = to + 'px';
        [...sheet.children].forEach((c, i) => { c.style.transitionDelay = i * 40 + 60 + 'ms'; });
        sheet.classList.remove('is-entering');
      });
      const done = (e) => {
        if (e.target !== body) return;
        body.style.height = '';
        body.removeEventListener('transitionend', done);
      };
      body.addEventListener('transitionend', done);
    }, 140);
  }

  for (const [name, seg] of Object.entries(segs)) {
    seg.addEventListener('click', (e) => {
      const opt = e.target.closest('.seg__opt');
      if (!opt || opt.disabled || pick[name] === opt.dataset.v) return;
      const before = plans()[pick.who];
      pick[name] = opt.dataset.v;
      markSegs(false);
      if (plans()[pick.who] !== before) show(true);
    });
    // 左右键在一条里挪
    seg.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const opts = [...seg.querySelectorAll('.seg__opt:not(:disabled)')];
      if (!opts.length) return;
      const i = opts.findIndex((o) => o.dataset.v === pick[name]);
      const next = opts[(i + (e.key === 'ArrowRight' ? 1 : -1) + opts.length) % opts.length];
      e.preventDefault();
      next.click();
      next.focus();
    });
  }

  // 先画固定的接法，不等实况脚本下载完
  markSegs(true);
  show(false);
  // 共用的实况脚本第一次没下到（断网、被拦）：已经画好的固定接法照旧留着，能看能复制；
  // 网络回来、页面回到前台，或在前台每过一分钟，再取一次，取到了照常读实时接法（M983）
  if (!window.Live) await new Promise(resolve => {
    let fetching = false, retry = 0;
    const done = () => {
      clearInterval(retry);
      removeEventListener('online', fetchClient);
      document.removeEventListener('visibilitychange', fetchClient);
      if (scriptRetryAt) { scriptRetryAt = null; reading = true; show(false); }
      resolve();
    };
    function fetchClient(first) {
      if (window.Live) return done();
      if (fetching || (document.hidden && first !== true)) return;
      fetching = true;
      const s = document.createElement('script');
      s.src = '/live/_lib/live-client.js';
      s.onload = done;
      s.onerror = () => {
        fetching = false; s.remove(); reading = false;
        if (!retry) { scriptRetryAt = new Date(Date.now() + 60000).toISOString(); retry = setInterval(() => { scriptRetryAt = new Date(Date.now() + 60000).toISOString(); fetchClient(); }, 60000); }
        show(false); document.body.classList.add('is-ready');
      };
      document.head.append(s);
    }
    addEventListener('online', fetchClient);
    document.addEventListener('visibilitychange', fetchClient);
    fetchClient(true);
  });
  function renderLink(s) {
    if (connectRead === s) return;
    connectRead = s;
    const at = s.shownAt || s.cutoffAt;
    reading = ['idle', 'wait', 'slow'].includes(s.phase) || s.warming ||
      (!s.data && !s.meta?.status && !s.readFailed && !!s.nextAt && navigator.onLine);
    offlineNote = s.offline || s.hostOff ? (s.hostOff ? '电脑关机了' : '电脑连不上') + (at ? ` · 北京时间 ${window.Live.stamp(at)} 的状态` : '') : '';
    sampleNote = s.data && !s.offline && at && (s.warming || s.conn?.stage === 'retrying') ? `北京时间 ${window.Live.stamp(at)} 的状态` : '';
    document.body.classList.toggle('live-off', s.offline);
    showUptime(s.offline ? null : data?.main);
    show(false);
  }
  window.Live.watch('connect', {}, { data(value) { data = value; markSegs(true); }, phase: renderLink, link: renderLink });
  window.addEventListener('focus', () => window.Live.refresh('resume'));
  markSegs(true);
  show(false);
  window.addEventListener('resize', () => markSegs(true));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => markSegs(true));

  const ready = () => document.body.classList.add('is-ready');
  requestAnimationFrame(() => requestAnimationFrame(ready));
})().catch(() => {
  document.body.classList.add('is-ready');
  // 已经画出能用的接法就留着，不拿一句“没读到”盖掉
  const sheet = document.getElementById('sheet');
  if (!sheet.querySelector('.rows, .cmds')) sheet.textContent = '连接页面加载失败，请重新加载。';
});
