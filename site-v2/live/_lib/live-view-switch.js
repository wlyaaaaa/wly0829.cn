// 当前窗口独立选公开版；设备配对与操作权限保持原样。
// 本人 11-24 禁令：公开版和本人版是同一套页面、同一套按钮，按权限给各自内容。访客也看到这颗切换按钮，
// 点了弹全站现成的“这台设备还不是可信设备”（trust-modal.js），不切换；本人照旧能切。
// 本人 11-24 15:30（M735）：按钮放进页眉，右边第一颗（“几点读到”左边）。实况、规则和手册页共用。
// 本人 12-03 02:25（M1619）：「右上角显示公开版=公开版，本人版=本人版」。字写现在正文是哪一版，不再写点了去哪一版
// （替换 11-28 01:17 M1151 的“写要去的那一版”）；左边一个切换图标，点一下像刷新那样转起来，切过去，切完停下。
// 图标是两道首尾相追的箭头（一黑一绿），不跟页眉“几点读到”那颗单箭头刷新图标同一个。
// 现在是哪一版只认页面正在画正文的那份数据：实况由 live-client.js 在本页主数据每次画出时报 shown()，规则页按自己读到的原文报；
// 旁路读口和上一次的结果都不改这个字。还说不准时写“确认中”，不先猜成本人版。
(() => {
  'use strict';
  const key = 'wly-live-view', site = /(^|\.)wly0829\.cn$/i.test(location.hostname);
  const bar = document.getElementById('topbar'), live = location.pathname.startsWith('/live/');
  // owner／invalid：这台设备核过是不是本人（只管点下去怎么办）；shown：正文现在是哪一版（只管字）
  function selectedPublic(fallback = false) {
    try { return sessionStorage.getItem(key) === 'public'; }
    catch { return fallback; }
  }
  let publicView = selectedPublic(), retryNotice;
  let owner = false, invalid = false, backup = false, shown = null, button, label;
  // 点下去先转半圈再重载。新页在固定位置接着转，角度从点下去那一刻算。
  const RESUME = 'wly-live-view-switch-at', TURN = 900;
  const resume = (() => { try { const v = JSON.parse(sessionStorage.getItem(RESUME)); sessionStorage.removeItem(RESUME); return v && Date.now() - (v.clicked ?? v.at) < 20000 ? v : null; } catch { return null; } })();
  let notifyOnFailure = !!resume && !publicView, notifySwitchedBack = notifyOnFailure;
  const navigation = window.performance?.getEntriesByType?.('navigation')[0]?.type;
  const switched = live && navigation === 'navigate' && window.history?.state?.liveUI?.switched;
  let spinning = (switched || navigation === 'reload') && resume?.at || 0, stopping = 0, reloadTimer = 0, nextView, finished, persistedChanged = false;
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke-width="2.25" stroke-linecap="round">'
    + '<g stroke="currentColor" fill="currentColor"><path d="M4.95 14.57A7.5 7.5 0 0 1 16.4 5.9" fill="none"/><path d="M18.5 7.4 14.3 7.7 17.5 3.4Z" stroke-width=".8" stroke-linejoin="round"/></g>'
    + '<g stroke="#00a650" fill="#00a650" transform="rotate(180 12 12)"><path d="M4.95 14.57A7.5 7.5 0 0 1 16.4 5.9" fill="none"/><path d="M18.5 7.4 14.3 7.7 17.5 3.4Z" stroke-width=".8" stroke-linejoin="round"/></g></svg>';
  const style = document.createElement('style');
  style.textContent = '#wly-preview-view{gap:6px;order:-1}#wly-preview-view svg{display:block;flex:none;width:16px;height:16px}'
    + '#wly-preview-view:active{transform:none}'
    + (live ? '#topbar #wly-preview-view.is-confirming{flex:none;justify-content:center}' : '')
    + (!live ? '#topbar[data-view-mount]:not(:has(#wly-preview-view)){visibility:hidden}' : '')
    + '#topbar[data-view-mount] :is(.brand__word,.ch){transition:none}'
    + `#wly-preview-view.is-switching svg{animation:wly-view-turn ${TURN}ms cubic-bezier(.45,.1,.45,.9) var(--wly-view-at,0ms) infinite}`
    + '@keyframes wly-view-turn{to{transform:rotate(1turn)}}';
  document.head.append(style);
  function turn(clicked) {
    clearTimeout(stopping);
    stopping = 0;
    if (spinning) return;
    spinning = clicked;
    button.style.setProperty('--wly-view-at', '0ms'); button.classList.add('is-switching'); button.setAttribute('aria-busy', 'true');
  }
  // 第一份结果到了：至少再转半圈，停在整圈（像“几点读到”那颗一样不停在半路）
  function settle() {
    if (!spinning || stopping || nextView) return;
    const elapsed = Date.now() - spinning;
    stopping = setTimeout(() => { spinning = 0; button?.classList.remove('is-switching'); button?.removeAttribute('aria-busy'); }, Math.ceil((elapsed + TURN / 2) / TURN) * TURN - elapsed);
  }
  const paired = () => { try { return /^[A-Za-z0-9_-]{43}$/.test(localStorage.getItem('wly-cockpit-device') || ''); } catch { return false; } };
  // 正文还没报到时：主动看公开版、正式站上没配对的设备，读口只会给公开版，直接写公开版；其余写“确认中”
  const version = () => shown || (publicView || site && !paired() && !location.hash.startsWith('#pair=') ? 'public' : null);
  // 配对过、没被判失效的设备看着公开版（断连用公开备用、本人版暂时读不到）：点一下重读本人版，不弹可信设备说明
  const mine = () => owner || paired() && !invalid;
  function explain(limited, switchedBack) {
    notifyOnFailure = false;
    const reason = limited ? '实况触发限流，稍后自动重试' : '暂时连不上电脑';
    const data = shown === 'public' ? live && backup ? '暂时显示公开备用数据。' : '暂时显示公开版。' : '';
    const title = (switchedBack ? '已切回本人模式' : '当前已是本人模式') + '，' + reason;
    retryNotice = window.SiteNotice?.(title, '本人数据只在电脑上，不上传云端。' + data + '连上后自动恢复本人版。');
    retryNotice?.set('ok', title);
  }
  function saveView(target) {
    try { sessionStorage.setItem(key, target); return true; }
    catch {
      const title = '浏览器限制了存储，没能切换版本';
      window.SiteNotice?.(title, '请允许本站保存会话数据后再试。')?.set('fail', title);
      return false;
    }
  }
  function render() {
    const group = bar?.querySelector('.topbar__group--right');
    if (!group) return;
    const now = version();
    const mounting = !button;
    if (!button) {
      button = bar.querySelector('#wly-preview-view') || document.createElement('button'); button.id = 'wly-preview-view'; button.type = 'button';
      button.className = 'pill live-view-pill';
      // 实况页右边按钮多，1440 宽时这颗照普通的左右各 15 会贴上居中的站名；左右各收 3，站名照样居中、字和按钮隔开约 16
      button.style.paddingInline = '12px';
      button.innerHTML = ICON + '<span></span>'; label = button.lastChild;
      if (spinning) {
        button.classList.add('is-switching'); button.setAttribute('aria-busy', 'true');
        button.style.setProperty('--wly-view-at', `${-((Date.now() - spinning) % TURN)}ms`);
      }
      button.onclick = () => {
        const now = version();
        // 看本人版只有可信设备能做：不是本人（访客、配对已失效）就弹现成的说明框，不切换、不转
        if (now !== 'owner' && !mine()) return void window.TrustModal?.show();
        const wasLimited = window.Live?.rateLimited?.();
        const offlineNow = backup || window.LiveUI?.offline?.() || window.Live?.offline?.() ||
          globalThis.navigator?.onLine === false || !shown && finished;
        const disconnected = offlineNow || wasLimited;
        if (!nextView && mine() && (disconnected && (live || now !== 'owner') ||
            !live && publicView && window.LiveView.retryOwner)) {
          const switchedBack = publicView;
          if (switchedBack && !saveView('owner')) return;
          publicView = false;
          if (live || switchedBack || wasLimited) window.Live?.resumeOwner?.();
          const limited = window.Live?.rateLimited?.();
          turn(Date.now());
          if (disconnected && (!wasLimited || limited)) { explain(limited, switchedBack); settle(); }
          else { notifyOnFailure = true; notifySwitchedBack = switchedBack; }
          render();
          if (!limited) {
            if (live) window.Live?.refresh?.(false, 'manual');
            else window.LiveView.retryOwner?.();
          }
          return;
        }
        // 确认中可直接看公开版。重载前再点就反转已选的目标，仍由同一次重载接过去。
        const reloadPending = Boolean(nextView);
        const target = (nextView || now) === 'public' ? 'owner' : 'public';
        // 写不进标签页时保留原选择，不能让未保存的目标阻断后续读取。
        if (!saveView(target)) return;
        nextView = target;
        window.Live?.clearPrevious?.();
        if (reloadPending) return;
        const clicked = Date.now(); // 再点从本次算交接时限，原来的起转时刻只用来接上角度。
        turn(clicked);
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => {
          reloadTimer = 0;
          // 两版各自在新文档取数，展开区只交接位置，不复用上一版正文。
          try { sessionStorage.setItem(RESUME, JSON.stringify({ at: spinning, clicked })); } catch { /* 记不下：新页面照常显示，只少接着转那一段 */ }
          // 同址替换让浏览器按原有效期取公共模板。带锚点（包括空 #）会留在旧文档，来源和配对也照原路。
          const replace = live && !location.href.includes('#') && !new URLSearchParams(location.search).has('via') && !window.Live?.paired;
          const switched = replace ? { release: window.Live?.release?.() } : null;
          if (live) window.LiveUI?.rememberHeaderPosition(switched, !shown);
          if (replace && history.state?.liveUI?.switched) {
            // 原重载没有跨页快照，不能让新身份的页面透出上一版正文。
            addEventListener('pageswap', e => {
              if (e.activation?.navigationType === 'replace' && e.activation.entry?.url === location.href) e.viewTransition?.skipTransition();
            }, { once: true });
            return location.replace(location.href);
          }
          location.reload();
        }, TURN / 2);
      };
    }
    // 字写现在这一版；点了怎么办写在提示里。配对失效的设备照样写公开版，失效的原因放提示（点了弹可信设备说明框）
    const [text, tip] = !now && finished ? ['未连接', '暂时连不上电脑，点一下重试本人版']
      : !now ? ['确认中', '正在确认这台设备可以查看哪一版']
      : now === 'owner' ? ['本人版', '现在是本人版，点一下切到公开版，看访客看到的样子']
      : invalid ? ['公开版', '这台设备配对已失效，当前是' + (backup ? '公开备用数据，只能查看' : '公开版') + '。重新配对后才能看本人版']
      : backup && live ? ['公开版', '当前显示公开备用数据，只能查看。' + (mine() ? '点一下重读本人版' : '连上后自动更新')]
      : publicView && mine() ? ['公开版', '现在是公开版，点一下切回本人版']
      : mine() ? ['公开版', '本人版暂时读不到，现在是公开版，只能查看。点一下重读本人版']
      : ['公开版', '现在是公开版，本人版只有可信设备能看'];
    label.textContent = text; button.title = tip; button.setAttribute('aria-label', tip);
    button.classList.toggle('is-confirming', !now);
    if (mounting) {
      button.disabled = false;
      if (!button.isConnected) group.prepend(button);
      // 顶栏按完整一排按钮做第一次排版，窄窗直接进入落定的位置。
      dispatchEvent(new Event('resize'));
      requestAnimationFrame(() => delete bar.dataset.viewMount);
    }
  }
  window.LiveView = {
    switched,
    // 旧 Safari 没有 AbortSignal.any。取消整次阅读和单笔超时都要中断正在读的正文。
    deadline(parent, ms) {
      const controller = new AbortController();
      const abort = () => controller.abort(parent.reason);
      if (parent.aborted) abort();
      else parent.addEventListener('abort', abort, { once: true });
      const timer = setTimeout(() => controller.abort(), ms);
      return { signal: controller.signal, release() {
        clearTimeout(timer);
        parent.removeEventListener('abort', abort);
      } };
    },
    selectionChanged: () => persistedChanged || selectedPublic(publicView) !== publicView,
    isPublic: () => publicView || nextView === 'public',
    headers: token => ({ ...(!site ? { 'X-Wly-View': publicView ? 'public' : 'owner' } : {}),
      ...(!publicView && token ? { 'X-Cockpit-Device': token } : {}) }),
    // 读口回包核过这台设备：只改点下去怎么办，不改右上角的字
    owner: viewer => {
      if (viewer?.device === 'invalid') { invalid = true; owner = false; }
      if (viewer?.kind === 'owner') { invalid = false; owner = true; }
      if (button) render();
    },
    // 正文画的是哪一版：'owner'／'public'；null 是还没有能显示的那一版
    shown: (kind, done = !!kind, fallback = false) => {
      // 版本文字和这次切换是否结束分开。重试中可仍是 null，明确失败也可能没有版本。
      const wasDone = finished;
      finished = done;
      if (finished) settle();
      const next = kind === 'owner' || kind === 'public' ? kind : null;
      if (next === 'owner') { retryNotice?.close(); retryNotice = null; notifyOnFailure = false; }
      if (next === shown && backup === fallback && !notifyOnFailure && wasDone === done) return;
      shown = next; backup = fallback;
      if (notifyOnFailure && mine() && (backup || !shown && done)) explain(window.Live?.rateLimited?.(), notifySwitchedBack);
      else if (done) notifyOnFailure = false;
      if (button) render();
    }
  };
  if (!bar) return;
  bar.dataset.viewMount = '';
  const ready = () => bar.querySelector('.live-at:not(:disabled)');
  const observer = new MutationObserver(() => { if (ready()) start(); });
  function start() {
    if (button) return;
    observer.disconnect();
    render();
    // 规则页沿用原等候。实况没有发起读取时才用原兜底，主读进行中由它自己收尾。
    if (finished || !live && publicView) settle();
    else if (spinning) setTimeout(() => {
      if (!live || finished == null && !window.Live?.readSequence?.()) settle();
    }, 8000);
  }
  function cancelPendingSwitch() {
    clearTimeout(reloadTimer);
    reloadTimer = 0;
    nextView = undefined;
    if (spinning) {
      clearTimeout(stopping);
      stopping = spinning = 0;
      button?.classList.remove('is-switching');
      button?.removeAttribute('aria-busy');
    }
  }
  const listen = window.addEventListener || globalThis.addEventListener;
  listen?.('pagehide', cancelPendingSwitch);
  listen?.('pageshow', event => {
    if (!event.persisted) return;
    cancelPendingSwitch();
    const fresh = selectedPublic(publicView);
    if (fresh !== publicView) {
      persistedChanged = true;
      Promise.resolve().then(() => { persistedChanged = false; });
      publicView = fresh;
      if (!live && !window.LiveView.retryOwner) return void location.reload();
      if (!live) {
        shown = publicView ? 'public' : null;
        finished = publicView;
      }
    }
    if (button) render();
  });
  if (live && document.readyState === 'loading' && !ready()) {
    observer.observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    addEventListener('DOMContentLoaded', start, { once: true });
  } else start();
})();
