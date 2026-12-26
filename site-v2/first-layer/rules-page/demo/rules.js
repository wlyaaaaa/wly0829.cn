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

  function update() {
    ticking = false;
    mark(pinned || pick());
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
    history.pushState(null, '', link.hash);
    pinned = item;
    mark(item);
    item.el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  // 读的人自己动了（滚轮、触摸、键盘、拖滚动条），就回到按位置标
  const release = () => {
    entryHash = '';
    if (!pinned) return;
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
  addEventListener('popstate', () => { pinned = null; schedule(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  update();

  const page = document.querySelector('[data-rule-release][data-rule-page]');
  const body = document.getElementById('rules-body'), count = page?.querySelector('[data-rule-count]');
  const title = page?.querySelector('[data-source-title]'), list = toc.querySelector('ol');
  if (!count || !title || !list || !body) return;
  const { ruleRelease: releaseId, rulePage } = page.dataset;
  const publicParts = [title.innerHTML, list.innerHTML, body.innerHTML, count.innerHTML];
  const official = /(^|\.)wly0829\.cn$/i.test(location.hostname);
  const path = 'rules/' + rulePage + '?release=' + encodeURIComponent(releaseId);
  const lanPort = Number(document.querySelector('meta[name="wly-lan-live-port"]')?.content);
  const lan = !official && location.protocol === 'http:' && location.port === '8829' && lanPort >= 1024 && lanPort <= 65535;
  // 公开版和本人版（本人 11-24 定稿）：访客只拿到页面里的公开版；本人设备默认读本人原文，
  // 用实况同一个“看公开版／回本人版”切换（live-view-switch.js，同一窗口记住）看公开版再切回。家网预览的公开入口也按公开版看。
  const publicMark = page.querySelector("[data-rule-public-mark]");
  // 历史页里的 LiveView 仍记着离开前的选择，回到这页时也要认专题里刚切的版。
  const isPublic = () => {
    if (!official && /(?:^|;\s*)wly-preview-view=public(?:;|$)/.test(document.cookie)) return true;
    try {
      const selected = sessionStorage.getItem('wly-live-view');
      if (selected) return selected === 'public';
    } catch { /* 不允许存储时沿用页眉状态 */ }
    return window.LiveView?.isPublic?.() === true;
  };
  const device = () => {
    try {
      const token = localStorage.getItem('wly-cockpit-device');
      return /^[A-Za-z0-9_-]{43}$/.test(token || '') ? token : '';
    } catch { return ''; }
  };
  let owner = false, ownerDevice, timer, active;
  function render(parts, original) {
    // 右上角写现在这页是哪一版，跟着正文走（本人 12-03 02:25，M1619）
    window.LiveView?.shown?.(original ? 'owner' : 'public');
    if (owner === original) return;
    owner = original;
    if (!owner) ownerDevice = undefined;
    [title, list, body, count].forEach((node, i) => { node.innerHTML = parts[i]; });
    if (publicMark) publicMark.hidden = original;
    items = readItems();
    if (original && entryHash && entryHash === location.hash) items.find(({ a }) => a.hash === entryHash)?.el.scrollIntoView({ block: 'start', behavior: 'instant' });
    entryHash = '';
    pinned = null;
    current = null;
    update();
  }
  function cancel() {
    clearTimeout(timer);
    active?.abort();
    active = null;
  }
  async function readOwner() {
    cancel();
    const token = device();
    if (owner && token !== ownerDevice) render(publicParts, false);
    // 不读原文的（看公开版、示意数、没配对）就停在公开正文上
    if (isPublic() || new URLSearchParams(location.search).has('fixture') || !token && !lan) return void render(publicParts, false);
    if (document.hidden || !navigator.onLine) {
      if (!navigator.onLine && !owner) render(publicParts, false);
      return;
    }
    const request = active = new AbortController();
    const directLan = !token && lan;
    const base = official ? 'https://mcp.wly0829.cn/computer-access/live/v1/'
      : directLan ? 'http://' + location.hostname + ':' + lanPort + '/__live/' : '/__live/';
    try {
      const response = await fetch(base + path, {
        cache: 'no-store', credentials: official || directLan ? 'omit' : 'same-origin',
        headers: token ? { 'X-Cockpit-Device': token } : {},
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)])
      });
      const value = response.ok ? await response.json() : null;
      if (active !== request) return;
      const revoked = response.status === 401 || response.status === 403 || value?.viewer?.device === 'invalid';
      if (revoked) window.LiveView?.owner?.({ device: 'invalid' });
      const heading = response.ok && value?.source_title
        ? new DOMParser().parseFromString(value.source_title, 'text/html').querySelector('[data-source-title]') : null;
      if (revoked || [404, 410].includes(response.status) || isPublic() || token !== device()
          || response.ok && (value?.release !== releaseId || value?.error || value?.viewer?.kind === 'public' || !heading)) {
        render(publicParts, false);
      } else if (response.ok) {
        window.LiveView?.owner?.({ kind: 'owner' });
        ownerDevice = token;
        render([heading.innerHTML, value.toc, value.body, '约法 ' + value.charter_words + ' 字<br>' + value.topic_words + ' 字'], true);
      } else if (!owner) {
        render(publicParts, false);
      }
    } catch {
      // 超时和短时断线不等于撤销。只保留同一台设备已读到的原文，下一轮再核。
      if (active === request && (!owner || isPublic() || token !== device())) render(publicParts, false);
    } finally {
      if (active === request) timer = setTimeout(readOwner, 15000);
    }
  }
  document.addEventListener('visibilitychange', readOwner);
  document.addEventListener('click', event => {
    if (event.target.closest?.('#wly-preview-view') && isPublic()) readOwner();
  });
  addEventListener('storage', event => { if (event.key === 'wly-cockpit-device' || event.key === null) readOwner(); });
  addEventListener('offline', readOwner);
  addEventListener('online', readOwner);
  addEventListener('pagehide', cancel);
  addEventListener('pageshow', event => { if (event.persisted) readOwner(); });
  readOwner();
})();
