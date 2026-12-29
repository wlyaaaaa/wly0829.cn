// 约法页右栏“钩子”下面的“常见情形”：点了在右栏里往下展开全部情形，再点收起（本人 12-07 02:51，M1881）。
// 展开时右栏最高到窗口底、自己滚动（rules.css），并把这一行滚到右栏顶上，下面留给情形。
(() => {
  const button = document.querySelector('[data-common-toggle]');
  const list = document.getElementById('rules-common-list');
  const aside = button?.closest('.rules-meta');
  if (!button || !list || !aside) return;
  const row = button.closest('dl');
  button.addEventListener('click', () => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    list.hidden = !open;
    aside.classList.toggle('is-common-open', open);
    for (const card of list.children) card.classList.toggle('is-revealed', open);
    if (!open) return void (aside.scrollTop = 0);
    aside.scrollTo({ top: row.offsetTop, behavior: 'smooth' });
    // 页还在最上面、右栏没停住时，把页往下带一点让右栏停住，展开的整块都在窗口里
    const gap = aside.getBoundingClientRect().top - parseFloat(getComputedStyle(aside).top);
    if (gap > 1) scrollBy({ top: gap, behavior: 'smooth' });
  });
})();

// 规则文章页的目录：
// 1. 点目录，在本页滑到那一节，标题落在浮动页眉下面（位置由 CSS 的 scroll-margin-top 定）。
// 2. 往下读时标出读到的那一项：标题进到窗口上面四成就算读到；滑到底时标最后一个露出来的。
// 3. 点了哪项就先标哪项，直到读的人自己再滑。
(() => {
  const toc = document.querySelector('.rules-toc');
  if (!toc) return;

  const readItems = () => [...toc.querySelectorAll('a[href^="#"]')]
    .map(a => ({ a, el: document.getElementById(decodeURIComponent(a.hash.slice(1))) }))
    .filter(item => item.el);
  let items = readItems();

  let current = null;
  let pinned = null;
  let ticking = false;
  let entryHash = location.hash;
  let restoredHash = '';

  function mark(item) {
    if (item === current) return;
    if (current) {
      current.a.classList.remove('is-current');
      current.a.removeAttribute('aria-current');
    }
    current = item;
    if (item) {
      item.a.classList.add('is-current');
      item.a.setAttribute('aria-current', 'location');
    }
  }

  function pick() {
    const line = innerHeight * 0.4;
    const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    let found = null;
    let foundTop = -Infinity;
    for (const item of items) {
      const top = item.el.getBoundingClientRect().top;
      const limit = atBottom ? innerHeight - 40 : line;
      if (top <= limit && top > foundTop) {
        found = item;
        foundTop = top;
      }
    }
    return found;
  }

  // 前进、后退时浏览器会在 popstate 后恢复滚动位置。只有回到标题的落点才按目录标。
  function restoredItem() {
    if (!restoredHash) return;
    const item = items.find(({ a }) => a.hash === restoredHash);
    if (!item) return;
    const top = item.el.getBoundingClientRect().top;
    const margin = parseFloat(getComputedStyle(item.el).scrollMarginTop);
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 1;
    if (Math.abs(top - margin) <= 1 || (atEnd && top > margin)) return item;
  }

  function update() {
    ticking = false;
    mark(pinned || restoredItem() || pick());
  }

  function schedule() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }

  toc.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const item = items.find(entry => entry.a === link);
    if (!item) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    restoredHash = '';
    pinned = item;
    mark(item);
    item.el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  // 读的人自己动了（滚轮、触摸、键盘、拖滚动条），就回到按位置标
  const release = () => {
    entryHash = '';
    if (!pinned && !restoredHash) return;
    restoredHash = '';
    pinned = null;
    schedule();
  };
  for (const type of ['wheel', 'touchstart', 'keydown', 'mousedown']) {
    addEventListener(type, event => {
      if (type === 'mousedown' && toc.contains(event.target)) return;
      release();
    }, { passive: true });
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  addEventListener('popstate', () => { pinned = null; restoredHash = location.hash; schedule(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  update();

  const page = document.querySelector('[data-rule-release][data-rule-page]');
  const body = document.getElementById('rules-body'), count = page?.querySelector('[data-rule-count]');
  const title = page?.querySelector('[data-source-title]'), list = toc.querySelector('ol');
  if (!count || !title || !list || !body || !window.ruleAccess) return;
  const { ruleRelease: releaseId, rulePage } = page.dataset;
  const publicParts = [title.innerHTML, list.innerHTML, body.innerHTML, count.innerHTML];
  const path = 'rules/' + rulePage + '?release=' + encodeURIComponent(releaseId);
  // 公开版和本人版（本人 11-24 定稿）：访客只拿到页面里的公开版；本人设备默认读本人原文，
  // 用实况同一个“看公开版／回本人版”切换（live-view-switch.js，同一窗口记住）看公开版再切回。家网预览的公开入口也按公开版看。
  const publicMark = page.querySelector("[data-rule-public-mark]");
  const classes = document.documentElement.classList, pending = 'rules-owner-pending';
  let owner = false, ownerDevice, timer, active;
  // 断线和超时不等于撤销。只有同一台设备仍选本人版，才保留已经读到的原文。
  const sameOwner = () => owner && ownerDevice === window.ruleAccess()?.token;
  function reveal() {
    classes.remove(pending);
    if (entryHash && entryHash === location.hash) {
      let id = entryHash.slice(1);
      try { id = decodeURIComponent(id); } catch { /* 含单独的百分号，按原样找 */ }
      document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    entryHash = '';
  }
  function render(parts, original, disconnected = false) {
    // 右上角写现在这页是哪一版，跟着正文走（本人 12-03 02:25，M1619）
    window.LiveView?.shown?.(original ? 'owner' : 'public', true, disconnected);
    if (owner === original) {
      if (classes.contains(pending)) { reveal(); update(); }
      return;
    }
    owner = original;
    if (!owner) ownerDevice = undefined;
    [title, list, body, count].forEach((node, i) => { node.innerHTML = parts[i]; });
    if (publicMark) publicMark.hidden = original;
    items = readItems();
    reveal();
    pinned = null;
    current = null;
    update();
  }
  function cancel() {
    clearTimeout(timer);
    active?.abort();
    active = null;
  }
  async function readOwner(event) {
    if (event?.type === 'visibilitychange' && active && classes.contains(pending)) return;
    cancel();
    const access = window.ruleAccess();
    if (!access) return void render(publicParts, false);
    const { official, token, lanPort } = access;
    if (owner && token !== ownerDevice) render(publicParts, false);
    if (!navigator.onLine || event?.type === 'offline') {
      if (!owner) render(publicParts, false, true);
      return;
    }
    if (event?.persisted && !owner) classes.add(pending);
    if (document.hidden && !classes.contains(pending)) return;
    let request = null, deadline;
    try {
      request = active = new AbortController();
      if (!AbortSignal.any) deadline = window.LiveView.deadline(request.signal, 15000);
      const directLan = !token && lanPort;
      const base = official ? 'https://mcp.wly0829.cn/computer-access/live/v1/'
        : directLan ? 'http://' + location.hostname + ':' + lanPort + '/__live/' : '/__live/';
      const response = await fetch(base + path, {
        cache: 'no-store', credentials: official || directLan ? 'omit' : 'same-origin',
        headers: token ? { 'X-Cockpit-Device': token } : {},
        signal: deadline?.signal || AbortSignal.any([request.signal, AbortSignal.timeout(15000)])
      });
      const value = response.ok ? await response.json() : null;
      if (active !== request) return;
      const revoked = response.status === 401 || response.status === 403 || value?.viewer?.device === 'invalid';
      if (revoked) window.LiveView?.owner?.({ device: 'invalid' });
      if (!response.ok && !revoked && ![404, 410].includes(response.status) && sameOwner()) return;
      const heading = typeof value?.source_title === 'string'
        ? new DOMParser().parseFromString(value.source_title, 'text/html').querySelector('[data-source-title]') : null;
      if (revoked || !heading || token !== window.ruleAccess()?.token || value.release !== releaseId || value.error
          || value.viewer?.kind === 'public' || typeof value.body !== 'string' || !value.body || typeof value.toc !== 'string') {
        render(publicParts, false, [408, 429].includes(response.status) || response.status >= 500);
      } else {
        window.LiveView?.owner?.({ kind: 'owner' });
        ownerDevice = token;
        render([heading.innerHTML, value.toc, value.body, '约法 ' + value.charter_words + ' 字<br>' + value.topic_words + ' 字'], true);
      }
    } catch (error) {
      // 读到损坏的 JSON 要撤回，传输中断则等下一轮再核。
      if (active === request && (error instanceof SyntaxError || !sameOwner())) render(publicParts, false, !(error instanceof SyntaxError));
    } finally {
      deadline?.release();
      if (active === request) {
        classes.remove(pending);
        active = null;
        if (!document.hidden) timer = setTimeout(readOwner, 15000);
      }
    }
  }
  if (window.LiveView) window.LiveView.retryOwner = readOwner;
  document.addEventListener('visibilitychange', readOwner);
  document.addEventListener('click', event => {
    if (event.target.closest?.('#wly-preview-view') && !window.ruleAccess()) readOwner();
  });
  addEventListener('storage', event => { if (event.key === 'wly-cockpit-device' || event.key === null) readOwner(); });
  addEventListener('offline', readOwner);
  addEventListener('online', readOwner);
  addEventListener('pagehide', cancel);
  addEventListener('pageshow', event => { if (event.persisted) readOwner(event); });
  readOwner();
  window.ruleReaderStarted = true;
})();
