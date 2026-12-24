/* 全站通用动效（预览版，照 demo\手感规格.md）。和 motion.css 一对，所有页面 head 里先样式表、后本脚本（普通阻塞脚本）。
   - 动效一直开着（见网站 AGENTS.md）：不做“减少动态”适配，也没有关掉的开关。
   - 一开头在 <html> 上加 mo-on、mo-hide；藏起来等着出现的东西由 motion.css 在第一次画之前藏好。
   - 出错就摘掉 mo-hide（全露出来）并停手；脚本没加载，mo-hide 就不在，内容照样看得见。
   - 时长、距离都在 motion.css 的 :root；这里顶部 T 里是“几个、几成、多快”这类数。
   - 按页面认类型：图片页 body[data-page] + #pictures；列表 .wall .piece；规则 .rules-page；首页 HOME_CONFIG / main > .screen；
     其余顶层页给大块写 data-mo-rise、成块能点的写 data-mo-press 就有。 */
(() => {
  'use strict';

  function activateAsyncFonts() {
    for (const link of document.querySelectorAll('link[data-async-font]')) {
      if (link.media === 'all') continue;
      const enable = () => { if (link.media !== 'all') link.media = 'all'; };
      if (link.sheet) enable();
      else { link.addEventListener('load', enable, { once: true }); link.addEventListener('error', enable, { once: true }); }
    }
  }
  document.addEventListener('load', e => {
    if (e.target instanceof HTMLLinkElement && e.target.hasAttribute('data-async-font') && e.target.media !== 'all') e.target.media = 'all';
  }, true);
  document.addEventListener('error', e => {
    if (e.target instanceof HTMLLinkElement && e.target.hasAttribute('data-async-font') && e.target.media !== 'all') e.target.media = 'all';
  }, true);
  activateAsyncFonts();

  const T = {
    cardStaggerCount: 6,     // 列表卡最多错开 6 张，后面的和第 6 张一起
    cardShowAt: 0.12,        // 列表卡露出 12% 才出现
    imageShowAt: 0.25,       // 图露出四分之一才开始（11-14 21:0x 从 15% 改：15% 时图才露个边，人眼还在上一张）
    fastScreensPerSec: 2.5,  // 每秒滚过两屏半以上算“滚得快”：演短的那一版（时长在 motion.css 的 --mo-focus-quick*）
    pastShare: 0.5,          // 图已经从屏幕上方滚过去一半以上、还没演过：直接显示
    // 2.5 光晕（主持 11-14 21:1x 重定：柔和七彩、以绿为主，和首页风扇光环一套；要让人找得到）
    dust: {
      min: 8, max: 10,             // 个数
      greens: ['rgb(134 232 178)', 'rgb(178 240 150)', 'rgb(120 222 214)'],   // 薄荷绿、嫩绿、青绿
      others: ['rgb(200 182 255)', 'rgb(255 184 214)', 'rgb(255 232 150)'],   // 淡紫、粉、淡黄
      greenShare: 0.58,            // 绿的三种合起来占一半多一点
      dMin: 160, dMax: 360,        // 直径（像素）
      aMin: 0.38, aMax: 0.55,      // 中心最浓处的透明度
      pulseLow: 0.6,               // 明暗在自己最浓值的 60%～100% 之间来回（这个数在 motion.css 的 mo-dust-pulse 里）
      pulseMin: 5, pulseMax: 8,    // 几秒明暗一次
      speedMin: 10, speedMax: 22,  // 每秒飘几像素
      travelMin: 120, travelMax: 260, // 一趟飘多远（像素），到头软着折回
      tilt: 25,                    // 以上下为主：方向离竖直最多偏这么多度
      nearEdge: 5,                 // 至少这么多个的中心落在图那一列左右边缘内外 edgeBand 像素以内
      edgeBand: 120,
      touchShare: 0.5              // 触屏上个数减半
    },
    // 2.2 回首页时首页脚本（home.js，defer）可能还没跑完（电脑忙时常见），过渡已经开始：照 home.js 的同一组数自己算第二屏玻璃的位置。
    // 这组数抄自 home.js 的 SRC_W、SRC_H、WINDOW 和 placement('screen2')；首页换图改了那边，这里跟着改。
    homeGlass: { srcW: 1672, srcH: 941, x: 497.6, y: 231.0, w: 1035.9, fitW: 0.94, fitH: 0.895, centerY: 0.5375, radius: 1.2 },
    navRecordMaxAge: 10000,  // 换页时旧页留给新页的话，10 秒内算数
    revealWait: 400          // 支持 pagereveal 的浏览器，最多等它这么久再开始出现
  };

  const root = document.documentElement;
  // WebKit 只在实况卡片、首页与实况之间走兼容；其它入口保留原生过渡。
  const webkit = /AppleWebKit/.test(navigator.userAgent) && !/(Chrome|Chromium|Edg|OPR)\//.test(navigator.userAgent);
  const crossDoc = 'onpagereveal' in window && 'onpageswap' in window;
  let routeStyle = null;
  function compatRoute(value) {
    if (!webkit) return;
    if (!routeStyle) { routeStyle = document.createElement('style'); (document.head || root).append(routeStyle); }
    routeStyle.textContent = `@view-transition { navigation: ${value ? 'none' : 'auto'}; }`;
  }
  const KEY = 'mo-nav';
  const VT_CLASSES = ['mo-vt', 'mo-vt-nav', 'mo-vt-top', 'mo-vt-same', 'mo-vt-other', 'mo-vt-cover', 'mo-vt-cover-handoff', 'mo-vt-uncover', 'mo-vt-home-in', 'mo-vt-home-out', 'mo-vt-open', 'mo-vt-close', 'mo-vt-local', 'mo-vt-lecture', 'mo-vt-lecture-gutter'];
  const supported = 'IntersectionObserver' in window && 'animate' in Element.prototype &&
    !!window.CSS && CSS.supports('translate', '1px') && CSS.supports('scale', '1');
  const on = supported;      // 浏览器缺功能才不起动画，内容照常显示
  let dead = !on;            // 缺功能、或出过错：不再起新的动画
  const cssVar = name => getComputedStyle(root).getPropertyValue(name).trim();
  const ms = name => {
    const v = cssVar(name), n = parseFloat(v);
    if (!isFinite(n)) return 0;
    return /ms$/.test(v) ? n : /s$/.test(v) ? n * 1000 : n;
  };
  const SPEED = (() => { const s = parseFloat(cssVar('--mo-speed')); return s > 0 ? s : 1; })();
  const stripHash = u => { try { const x = new URL(u, location.href); x.hash = ''; return x.href; } catch { return String(u); } };
  const dirOf = u => { const p = new URL(u, location.href).pathname; return p.slice(0, p.lastIndexOf('/') + 1); };
  const listURL = u => stripHash(u).replace(/\/index\.html(?=\?|$)/, '/');
  const projectOf = u => `/${new URL(u, location.href).pathname.split('/')[1]}/`;
  const inView = el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const coverArt = '[data-initial-cover] > img';
  const wallArt = '.wall .piece__frame > .piece__art';
  const artPreviews = new WeakMap();
  const displayedArt = img => img?.naturalWidth && !img.matches('[data-src],[data-image-state],[data-cover-pending],[data-cover-error]');

  // 只从已经显示的图取画面。按元素和当前网址保存，换图后就重新取。
  function smallArt(img) {
    const src = img.currentSrc, cached = artPreviews.get(img);
    if (cached?.src === src) return cached.preview;
    let preview = '';
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(384, img.naturalWidth);
      canvas.height = Math.max(1, Math.round(img.naturalHeight * canvas.width / img.naturalWidth));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      preview = canvas.toDataURL('image/jpeg', 0.78);
    } catch { /* 读不到图时仍传递位置和原网址 */ }
    artPreviews.set(img, { src, preview });
    return preview;
  }

  function prepareSmallArt(selector) {
    const prepare = img => (window.requestIdleCallback || window.setTimeout).call(window, () => {
      if (displayedArt(img) && inView(img)) smallArt(img);
    });
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) prepare(entry.target);
    });
    document.querySelectorAll(selector).forEach(img => observer.observe(img));
    document.addEventListener('load', e => {
      if (e.target.matches?.(selector)) prepare(e.target);
    }, true);
  }

  function fail(err) {
    console.error('[motion]', err);
    dead = true;
    root.classList.remove('mo-hide', 'mo-on');
    window.MOTION_DETAIL?.reset();
  }

  function readRecord() {
    try {
      const r = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (!r || stripHash(r.to) !== stripHash(location.href)) return null;
      const activation = window.navigation?.activation;
      if (r.reloadCover && activation?.navigationType !== 'reload') return null;
      if (r.cover?.entry) {
        if (activation?.navigationType !== 'push' || activation.from?.key !== r.cover.entry) return null;
      } else if (Date.now() - r.t > T.navRecordMaxAge) return null;
      return r;
    } catch { return null; }
  }

  // ———— 头部就做的事（第一次画之前） ————
  // 只管动效自己的错：别的脚本报错不关动效（关了背景会弹回、光斑会消失）
  const SELF = document.currentScript?.src || '';
  const mine = err => !!SELF && String(err?.stack || '').includes(SELF);
  const initialRecord = readRecord();
  if (on) {
    addEventListener('error', e => { if (e.error && (e.filename === SELF || mine(e.error))) fail(e.error); });
    addEventListener('unhandledrejection', e => { if (mine(e.reason)) fail(e.reason); });
    root.classList.add('mo-on', 'mo-hide');
    // 2.5 背景漂的位置按钟点算：每页同一个钟，换页不跳、不从头来
    const now = Date.now();
    root.style.setProperty('--mo-phase-x', `${-(now % ms('--mo-drift-x'))}ms`);
    root.style.setProperty('--mo-phase-y', `${-(now % ms('--mo-drift-y'))}ms`);
    // 2.3 同一个项目里换页：旧页把背景地址留下，新页一开头就铺上，第一帧就有背景
    const rec = initialRecord;
    if (rec?.reloadCover) {
      root.style.setProperty('--mo-refresh-cover', `url("${rec.reloadCover}")`);
      root.classList.add('mo-cover-refresh');
    }
    if (rec?.home === 'out' && location.pathname === '/live/') root.dataset.moHomeArrival = '';
    if (webkit && (rec?.open || rec?.close || rec?.compatHome)) compatRoute(true);
    if (location.pathname === '/') {
      if (rec?.home === 'in') window.__motionHomeAtEnd = true;
      else root.classList.add('home-opening');
    }
    if (rec && rec.bg && rec.fromKind === 'inner' && dirOf(rec.from) === dirOf(location.href)) {
      root.style.setProperty('--project-background', rec.bg);
    }
  }

  function pageKind() {
    const body = document.body;
    if (body && body.hasAttribute('data-page') && document.getElementById('pictures')) return 'inner';
    if (document.querySelector('.wall .piece')) return 'list';
    if (document.querySelector('.rules-page')) return 'rules';
    if (window.HOME_CONFIG || document.querySelector('main > .screen')) return 'home';
    return 'top';
  }

  // ———— 1.3 / 2.6 松手：回去用“松开”的时长 ————
  const PRESSABLE = 'main .picture-actions > .pill, main .more, .hotspot, [data-mo-press]';
  function released(e) {
    if (dead || !(e.target instanceof Element)) return;
    const el = e.target.closest(PRESSABLE);
    if (!el) return;
    el.classList.add('mo-rel');
    clearTimeout(el._moRel);
    el._moRel = setTimeout(() => el.classList.remove('mo-rel'), Math.max(ms('--mo-btn-release'), ms('--mo-release')) + 40);
  }
  addEventListener('pointerup', released, true);
  addEventListener('pointercancel', released, true);
  if (on) document.addEventListener('touchstart', () => {}, { passive: true }); // 苹果手机上让 :active 生效

  // ———— 换页（跨页面视图过渡）：旧页这边 ————
  let lastLink = null;
  let clickedCover = null;
  const projectWall = /^\/projects\/(index\.html)?$/;
  function coverFrame(frame, carry) {
    const art = frame.querySelector('.piece__art'), r = frame.getBoundingClientRect();
    const src = displayedArt(art) ? art.currentSrc : '';
    return {
      src, preview: carry && src ? smallArt(art) : undefined, title: art?.alt || '',
      left: r.left, top: r.top, width: r.width, height: r.height, radius: parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0
    };
  }
  addEventListener('click', e => { lastLink = e.target instanceof Element ? e.target.closest('a[href]') : null; }, true);
  addEventListener('click', e => {
    const link = lastLink;
    clickedCover = null;
    if (dead || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
        !link || link.origin !== location.origin || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const frame = link.closest('.wall .piece')?.querySelector('.piece__frame');
    if (!frame || !inView(frame)) return;
    const carry = projectWall.test(location.pathname);
    clickedCover = { frame, to: stripHash(link.href), data: {
      ...coverFrame(frame, carry), entry: window.navigation?.currentEntry?.key,
      visible: carry
        ? [...document.querySelectorAll('.wall a.piece.is-in > .piece__frame')].filter(el => el !== frame && inView(el)).map(el => coverFrame(el, carry))
        : []
    } };
  });

  const named = new Set();
  let coverCopy;
  function name(el, n) { el.style.viewTransitionName = n; named.add(el); }
  // 页眉右边那组按颗起名：链接按地址认（两页都有的配成一对、原地不动），按钮按自己的类名；
  // 只在一边有的成了单边的，原地淡出、淡入。同名的只起第一个（重名整段过渡会作废）。
  function nameBarRight() {
    const used = new Set();
    for (const el of document.querySelectorAll('.topbar .topbar__group--right > *')) {
      const key = (el.matches('a[href]') ? new URL(el.href, location.href).pathname : [...el.classList].find(c => c !== 'pill') || '')
        .replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
      if (!key || used.has(key)) continue;
      used.add(key);
      name(el, `mo-nav-r-${key}`);
    }
  }
  function clearNames() {
    for (const el of named) el.style.viewTransitionName = '';
    named.clear();
    coverCopy?.remove();
    coverCopy = null;
    root.classList.remove(...VT_CLASSES);
    root.style.removeProperty('--mo-exit-top');
    for (const el of document.querySelectorAll('.mo-now')) el.classList.remove('mo-now');
  }

  // 没拿到浏览器快照时，用离开页的静态画面缩回机箱玻璃。
  function pageSnapshot() {
    const copy = document.body.cloneNode(true), originals = document.body.querySelectorAll('*'), clones = copy.querySelectorAll('*');
    originals.forEach((el, i) => {
      if (!el.getAnimations().length) return;
      const css = getComputedStyle(el);
      for (const p of ['transform', 'translate', 'scale', 'opacity', 'filter', 'box-shadow']) clones[i].style.setProperty(p, css.getPropertyValue(p));
    });
    copy.querySelectorAll('script,iframe,.mo-sheet').forEach(el => el.remove());
    const styles = [...document.head.querySelectorAll('link[rel="stylesheet"],style')].map(el => el.outerHTML).join('');
    return { html: `<!doctype html><html class="${root.className}" style="${root.style.cssText}"><head><base href="${location.href}">${styles}<style>*,*::before,*::after{animation:none!important;transition:none!important}</style></head>${copy.outerHTML}</html>`, y: scrollY };
  }
  function snapshotSurface(snapshot, arrival = false) {
    const el = document.createElement('iframe');
    el.className = 'mo-home-snapshot'; el.setAttribute('aria-hidden', 'true'); el.tabIndex = -1;
    el.setAttribute('sandbox', 'allow-same-origin');
    if (arrival) el.dataset.moArrival = 'true';
    el.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:100;pointer-events:none;transform-origin:0 0;background:#faf9f6';
    const ready = new Promise(resolve => { el.onload = () => { el.contentWindow.scrollTo(0, snapshot.y); resolve(); }; });
    el.srcdoc = snapshot.html; root.append(el);
    return { el, ready };
  }

  addEventListener('pageswap', e => {
    const vt = e.viewTransition;
    vt?.ready.catch(() => {});   // 浏览器自己放弃过渡（手机上两页宽度不同时会这样）不报未处理的错
    vt?.finished.catch(() => {});
    vt?.updateCallbackDone.catch(() => {});
    // 浏览器把这一帧存进返回缓存，回来时脚本还没跑就先亮出它（M432）。正在长的板就停在这一帧，回来时从这里缩回（M1787）。
    if (pre?.el.isConnected) {
      const r = pre.el.getBoundingClientRect();
      frozenSheet = { el: pre.el, from: pre.from, at: Math.min(Number(pre.move.currentTime) || 0, pre.duration),
        rect: { left: r.left, top: r.top, width: r.width, height: r.height, radius: parseFloat(getComputedStyle(pre.el).borderTopLeftRadius) || 0 },
        opacity: Number(getComputedStyle(pre.el).opacity) };
      pre.el.getAnimations().forEach(a => a.pause());
    }
    if (dead || !e.activation) { vt?.skipTransition(); return; }
    // 浏览器返回只给 traverse 时，也保留原生快照，由到达页核对是否回到原卡。
    if (!e.activation.entry) return;
    try {
      const to = e.activation.entry.url, kind = pageKind(), bar = document.getElementById('topbar');
      const rec = { t: Date.now(), from: location.href, to, fromKind: kind, nav: e.activation.navigationType,
        bar: !!bar && bar.dataset.hidden !== 'true' };
      const piece = lastLink && lastLink.closest('.wall .piece');
      if (kind === 'list') {
        sessionStorage.setItem(`mo-list:${listURL(location.href)}`, String(scrollY));
        if (piece && stripHash(lastLink.href) === stripHash(to)) {
          sessionStorage.setItem(`mo-list-entry:${listURL(location.href)}:${projectOf(to)}`, String(scrollY));
          sessionStorage.setItem(`mo-list-page:${listURL(location.href)}:${new URL(to).pathname}`, String(scrollY));
        }
      }
      if (kind !== 'home' && new URL(to).pathname === '/' && (lastLink?.matches('.brand') || rec.nav === 'traverse')) {
        rec.home = 'in'; rec.bar = false;
        if (/^\/live(?:\/|$)/.test(location.pathname)) rec.snapshot = pageSnapshot();
      }
      if (kind === 'inner') rec.bg = root.style.getPropertyValue('--project-background');
      if (kind === 'inner' && rec.nav === 'reload' && stripHash(to) === stripHash(location.href)) {
        const art = document.querySelector(coverArt);
        if (displayedArt(art) && inView(art)) rec.reloadCover = smallArt(art);
      }
      if (kind === 'inner' && /^\/(projects|skills)\/(index\.html)?$/.test(new URL(to).pathname)) {
        rec.exit = { top: rec.bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0,
          width: innerWidth, height: innerHeight, animate: !document.body.classList.contains('reading') };
      }
      // 2.2 从首页进别的页：5 个按钮都一样，新页从被点的那个按钮的位置长到满屏（第一屏本人 11-14 21:05 定，第二屏 21:58 定“和那两个一样”）。
      // 回首页不变（仍缩进第二屏的玻璃）。算不出按钮位置（按钮不在屏幕里、没有大小）才按 1.1 普通换页。
      if (kind === 'home' && lastLink?.matches('.hotspot') && stripHash(lastLink.href) === stripHash(to)) {
        const b = lastLink.getBoundingClientRect(), cs = getComputedStyle(lastLink);
        if (b.width > 1 && b.height > 1 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth) {
          // 按钮的圆角写的是“横 / 竖”两个百分比：换成像素，取小的那个
          const [rh, rv = rh] = cs.borderTopLeftRadius.split(' ');
          const px = (v, side) => (v.endsWith('%') ? parseFloat(v) / 100 * side : parseFloat(v)) || 0;
          rec.home = 'out'; rec.bar = false;
          rec.pane = { left: b.left, top: b.top, width: b.width, height: b.height, radius: Math.min(px(rh, b.width), px(rv, b.height)) };
          if (vt && crossDoc && !webkit) leaveBoard(rec.pane);
        }
      }
      // 2.8 点开一块（页面在那一块上写 data-mo-open，值可以是里面真正看得见的那个框的选择器）：
      // 新页从这一块的位置、带着它的圆角长满页眉以下，和 2.2 首页按钮同一套时长和曲线；退回来时缩回这一块。
      // 位置按点的那一刻记下（回来时这一页会滚回同一处），记在 sessionStorage 里，按新页地址认。
      const opener = kind !== 'home' && lastLink && stripHash(lastLink.href) === stripHash(to) && lastLink.closest('[data-mo-open]');
      const top = rec.bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
      if (opener) {
        const box = (opener.dataset.moOpen && opener.querySelector(opener.dataset.moOpen)) || opener;
        const b = box.getBoundingClientRect();
        if (b.width > 1 && b.height > 1 && b.bottom > top && b.top < innerHeight) {
          const cs = getComputedStyle(box);
          const [rh, rv = rh] = cs.borderTopLeftRadius.split(' ');
          const px = (v, side) => (v.endsWith('%') ? parseFloat(v) / 100 * side : parseFloat(v)) || 0;
          rec.open = { left: b.left, top: b.top, width: b.width, height: b.height, radius: Math.min(px(rh, b.width), px(rv, b.height)), bar: top };
          sessionStorage.setItem(`mo-open:${stripHash(to)}`, JSON.stringify({ back: stripHash(location.href), y: scrollY, rect: rec.open }));
          // 点下去时板已经在长（2.8 点下去就开始长）：记下长了多久，新页沿同一条曲线从这一刻接着长；退回时仍缩回原来那一块
          if (pre && pre.el.isConnected) rec.open.elapsed = performance.now() - pre.t0;
        }
      }
      // 点下去以后、换页之前这一块被重画了（实况刷新）：照点下去那一刻记下的位置、圆角、滚动位置展开，退回也缩回这里。
      if (!rec.open && kind !== 'home' && clickedOpen?.to === stripHash(to)) {
        rec.open = { ...clickedOpen.rect };
        sessionStorage.setItem(`mo-open:${stripHash(to)}`, JSON.stringify({ back: stripHash(location.href), y: clickedOpen.y, rect: rec.open }));
        if (pre && pre.el.isConnected) rec.open.elapsed = performance.now() - pre.t0;
      }
      clickedOpen = null;
      let opened = null;
      try { opened = JSON.parse(sessionStorage.getItem(`mo-open:${stripHash(location.href)}`) || 'null'); } catch {}
      if (!rec.open && opened && opened.back === stripHash(to)) rec.close = { ...opened.rect, bar: top, y: opened.y };
      if (webkit && opened?.home && opened.back === stripHash(to)) { rec.home = 'in'; rec.bar = false; }
      if (kind === 'list' && rec.nav === 'push' && clickedCover?.to === stripHash(to)) {
        rec.cover = clickedCover.data;
        if (vt) {
          // 命名一层副本，保留旧目录原卡的画面。
          const frame = clickedCover.frame;
          coverCopy = frame.cloneNode(true);
          coverCopy.inert = true;
          coverCopy.style.pointerEvents = 'none';
          frame.after(coverCopy);
          name(coverCopy, 'mo-cover');
        }
      }
      if (webkit) {
        rec.compatHome = (rec.home === 'out' && new URL(to).pathname === '/live/') ||
          (rec.home === 'in' && /^\/live(?:\/|$)/.test(location.pathname));
        if (rec.open || rec.close || rec.compatHome) { compatRoute(true); vt?.skipTransition(); }
      }
      if (vt && rec.bar) { root.classList.add('mo-vt-nav'); nameBarRight(); }
      sessionStorage.setItem(KEY, JSON.stringify(rec));
    } catch (err) {
      console.error('[motion]', err);
      vt?.skipTransition();
    }
  });

  // ———— 换页：新页这边 ————
  let revealed = !('onpagereveal' in window) || !initialRecord;
  let arrivalAt = 0;        // 1.1：新内容从这一刻起出现（旧页开始退场后 --mo-page-in-at，和旧页交叠）
  const arrivalDelay = () => Math.max(0, arrivalAt - performance.now());   // 页面骨架晚于过渡开始齐了，就少等这么多
  let coverReleased;        // 2.1：目录画面交接结束后，首图按钮才落位
  let uncoverRect = null;
  let still = false;        // 2.8 退回来：第一屏不演 1.2，直接在位（页面要知道的话听 document 上的 motion:still）
  const homeReturn = rec => webkit && rec?.compatHome && rec.home === 'in' ? { home: true, snapshot: rec.snapshot } : null;
  let compatReturn = homeReturn(initialRecord);
  // Chrome 可能在首页正文到得晚时舍弃原生快照。趁解析首页，先把旧页的备用画面读齐。
  let homeCover = !webkit && initialRecord?.home === 'in' && initialRecord.snapshot ? snapshotSurface(initialRecord.snapshot) : null;
  if (homeCover) homeCover.el.style.opacity = '0';
  function returnHome(rec) {
    shrinkHome(homeCover || snapshotSurface(rec.snapshot));
    homeCover = null;
  }

  let fromCache = false;     // 这一次是从“返回秒开”缓存回来的（pageshow 先到，pagereveal 后到）
  addEventListener('pageshow', e => { fromCache = e.persisted; });
  addEventListener('pagereveal', e => {
    const vt = e.viewTransition, cached = fromCache;
    fromCache = false;
    vt?.ready.catch(() => {});   // 已经揭页、兼容跳过或浏览器取消过渡，都不用等待快照。
    vt?.finished.catch(() => {});
    vt?.updateCallbackDone.catch(() => {});
    if (webkit) document.querySelectorAll('.mo-home-snapshot').forEach(el => {
      if (el.dataset.moArrival) el.removeAttribute('data-mo-arrival'); else el.remove();
    });
    // 从“返回秒开”缓存回来：打开时留下的板不能进新快照（正在原路缩回的那块除外）
    document.querySelectorAll('.mo-sheet:not([data-mo-back])').forEach(x => x.remove());
    let rec = null;
    try { rec = readRecord(); sessionStorage.removeItem(KEY); } catch {}
    if (cached && crossDoc && !webkit && (location.pathname === '/' || /^\/live(?:\/|$)/.test(location.pathname))) {
      // 实况和根首页从返回缓存回来（M432、M1793）：浏览器在本页脚本跑之前就把离开时存下的那一帧亮出来了，跨页过场要等到这里才开始，
      // 再放就是本页先露出、旧页又整屏盖回来再缩。不放这段过场，页面停在离开时的位置；离开时停在那一帧里的板
      // （实况是点开时长到一半的板，根首页是 leaveBoard 铺的满屏板）由 pageshow 从原处缩回那一块。讲解页这类轻页实测照常接上原过场、没有盖回，照原过场。
      vt?.skipTransition();
      clearNames();
      revealed = true;
      maybeStart();
      return;
    }
    if (rec?.home === 'in') window.HOME?.showAtEnd?.();
    compatReturn = homeReturn(rec);
    const compatible = webkit && (rec?.open || rec?.close || rec?.compatHome);
    const departed = !rec && !webkit && previousOpen();
    if (departed && !departed.home) {
      sessionStorage.removeItem(SHEET_KEY);
      rec = { close: { ...departed.rect, y: departed.y } };
    }
    if (compatible) vt?.skipTransition();
    clearNames();
    if (rec?.home === 'out' && location.pathname === '/live/') root.dataset.moHomeArrival = '';
    if (!vt && rec?.exit && pageKind() === 'list') pairUncover(rec);
    if (vt && !compatible) {
      if (dead) vt.skipTransition();
      else {
        try { arrive(vt, rec); } catch (err) { console.error('[motion]', err); vt.skipTransition(); clearNames(); }
      }
    } else if (!dead && !compatible && rec?.home === 'in' && rec.snapshot) {
      returnHome(rec);
    } else if (!dead && !webkit && rec?.close) {
      still = true;
      const close = () => shrinkCard(rec.close, rec.close.y);
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', close, { once: true });
      else close();
    } else if (!dead && canReplayCover(rec)) {
      replayCover(rec);
    } else if (!dead && !compatible && rec?.home === 'out' && document.startViewTransition) {
      // 慢网让浏览器放弃跨页快照时，新页仍从按钮原位展开。
      root.classList.add('mo-vt-local');
      const local = document.startViewTransition(() => arrive(local, rec));
      local.ready.catch(() => {});
      local.updateCallbackDone.catch(() => {});
      local.finished.catch(clearNames);
    }
    revealed = true;
    maybeStart();
  });
  addEventListener('pageshow', e => { if (e.persisted && !root.classList.contains('mo-vt')) clearNames(); });

  // 上一次过渡里脚本加的动画是 fill: forwards，过渡结束后还挂在页面上；页面从“返回秒开”缓存里回来再过渡时，
  // 它们的终点（缩成卡片大小、透明）会盖到新的这一次上（第二次返回时缩回去那一片一出来就没了）。过渡一结束就摘掉。
  function dropVtAnims() {
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished' && String(a.effect?.pseudoElement || '').startsWith('::view-transition')) a.cancel();
    }
  }

  function arrive(vt, rec) {
    dropVtAnims();
    // 冷回首页保留原有的等待时限。
    const waitsForArt = rec?.home === 'in';
    const watchdog = setTimeout(() => { try { vt.skipTransition(); } catch {} }, waitsForArt ? T.navRecordMaxAge : 3000 * SPEED);
    vt.finished.then(() => clearTimeout(watchdog), () => clearTimeout(watchdog));
    if (rec?.home === 'in') window.__motionHomeReturnFinished = vt.finished.catch(() => {});
    const kind = pageKind();
    const paired = rec?.exit && kind === 'list' && pairUncover(rec);
    let type = 'top';
    if (rec?.home) type = `home-${rec.home}`;
    else if (rec?.open || rec?.close) type = rec.open ? 'open' : 'close';
    // 揭页可能早于正文解析；旧页已把对应目的地的封面位置留下。
    else if (rec?.cover) type = 'cover';
    else if (paired && rec.exit.animate) type = 'uncover';
    else if (rec && kind === 'inner' && rec.fromKind === 'inner') type = dirOf(rec.from) === dirOf(location.href) ? 'same' : 'other';
    root.classList.add('mo-vt', `mo-vt-${type}`);
    const lecture = kind === 'inner' || document.querySelector(
      'link[href$="/公用/page.css"], link[href$="/%E5%85%AC%E7%94%A8/page.css"]');
    if (lecture && (type === 'top' || type === 'same' || type === 'other')) {
      root.classList.add('mo-vt-lecture');
      if (innerWidth - root.getBoundingClientRect().width === 15) root.classList.add('mo-vt-lecture-gutter');
    }
    if (rec && rec.bar && document.getElementById('topbar')) { root.classList.add('mo-vt-nav'); nameBarRight(); }
    if (type === 'top') arrivalAt = performance.now() + ms('--mo-page-in-at') * SPEED;
    // 旧页先停着，等新页的内容真画出来了再退（最多等 --mo-page-hold），不留一段只剩背景的空当：
    // 图片页等第一张图开始显出来（图要解码）；别的页等新页画出第一帧（电脑忙时这一帧会晚）
    if (type === 'top' || type === 'same' || type === 'other') holdOld(vt);
    if (type === 'cover') {
      const hero = document.querySelector('[data-initial-cover]');
      hero?.querySelector(':scope > img')?.setAttribute('data-cover-carried', '');
      coverReleased = vt.ready.then(() => {
        flyCover(rec, hero, vt.finished);
        return vt.finished;
      }, () => canReplayCover(rec) && !rec.localCover ? vt.finished.then(() => replayCover(rec)) : undefined).catch(() => {});
    }
    if (type === 'uncover') {
      root.style.setProperty('--mo-exit-top', `${rec.exit.top}px`);
      vt.ready.then(() => roundUncover(rec)).catch(() => {});
    }
    if (rec?.home) vt.ready.then(() => {
      // 冷回首页时，Chrome 在原生过场刚就绪就拆掉备用画面可能崩溃。让它保持透明，等过场结束再拆。
      if (homeCover) {
        const { el } = homeCover;
        const remove = () => el.remove();
        vt.finished.then(remove, remove);
      }
      homeCover = null;
      flyHome(vt, rec);
    }, () => { if (rec.home === 'in' && rec.snapshot) returnHome(rec); }).catch(() => {});
    if (type === 'open' || type === 'close') {
      // 第一屏不演 1.2，直接在位：打开时长出来的那一片里就是新页本来的样子（不是一片空白再升上来）；退回来时这一页是静止的底图
      still = true;
      // 退回来：先滚回点开时的位置，那一块正好接住缩回来的页
      if (type === 'close' && Math.abs(scrollY - rec.close.y) > 1) scrollTo({ top: rec.close.y, behavior: 'instant' });
      vt.ready.then(() => flyOpen(rec)).catch(() => {});
    }
    vt.finished.then(() => {
      if (rec?.exit && rec.bar) document.getElementById('topbar').dataset.hidden = 'false';
      clearNames();
      dropVtAnims();
    }, () => { clearNames(); dropVtAnims(); });
  }

  // 1.1 / 2.3 旧页退场先按住；新页内容画出来时（init、initInner 里叫 letGo）或到点了放开
  let letGo = () => {};
  function holdOld(vt) {
    let held = [], done = false;
    const go = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      letGo = () => {};
      for (const a of held) { try { a.play(); } catch {} }
    };
    const timer = setTimeout(go, ms('--mo-page-hold') * SPEED);
    letGo = go;
    vt.ready.then(() => {
      if (done) return;
      held = document.getAnimations().filter(a => a.effect?.pseudoElement === '::view-transition-old(root)');
      held.forEach(a => a.pause());
    }).catch(go);
  }

  // 2.1 退出、2.2 机箱共用：把整页快照里的一块（src，视口坐标）等比缩放进一个圆角矩形（dst）。
  // 先铺满 dst，多出来的按 dst 的形状裁掉；横竖用同一个倍数，窗口不是 16:9、手机竖屏都不压扁。
  // 搬动（transform）和裁切（clip-path）分成两段动画：搬动那段只有 transform，浏览器放在合成线程上演，
  // 新页面正忙着排版、解码大图（首页刚打开时就是这样）或者电脑很忙时也照样顺；裁切跟不上只是晚一点裁到位。
  // （原来两样写在一段里，还带着 transform-origin，整段只能在主线程上演：CPU 压慢 6 倍时缩进机箱只剩一两帧。）
  // 两种伪元素的 transform-origin 都由 motion.css 定成 0 0。
  function fitFrames(src, dst, vw, vh) {
    const s = Math.max(dst.width / src.w, dst.height / src.h);
    const w = dst.width / s, h = dst.height / s;
    const L = src.x + (src.w - w) / 2, T0 = src.y + (src.h - h) / 2;
    const clip = (t, r, b, l, rad) => `inset(${t}px ${r}px ${b}px ${l}px round ${rad}px)`;
    return {
      move: [{ transform: 'translate(0px, 0px) scale(1)' }, { transform: `translate(${dst.left - L * s}px, ${dst.top - T0 * s}px) scale(${s})` }],
      clip: [{ clipPath: clip(src.y, vw - src.x - src.w, vh - src.y - src.h, src.x, 0) },
        { clipPath: clip(T0, vw - L - w, vh - T0 - h, L, (dst.radius || 0) / s) }]
    };
  }
  function playFrames(frames, reverse, options) {
    return ['move', 'clip'].map(k => root.animate(reverse ? [...frames[k]].reverse() : frames[k], options));
  }

  // home.js 还没跑时的第二屏玻璃矩形（和 home.js 的 paneAtEnd 同一个算法；舞台 = 整个可视区）
  function glassAtEnd() {
    if (location.pathname !== '/') return null;
    const G = T.homeGlass, w = root.clientWidth, h = innerHeight;
    let scale, top;
    if (w / h < G.srcW / G.srcH) { scale = Math.min(w / G.srcW, h / G.srcH); top = (h - G.srcH * scale) / 2; }
    else { scale = Math.min(w / (G.srcW * G.fitW), h / (G.srcH * G.fitH)); top = h / 2 - G.srcH * scale * G.centerY; }
    const left = (w - G.srcW * scale) / 2;
    return { left: Math.round(left) + G.x * scale, top: Math.round(top) + G.y * scale, width: G.w * scale,
      height: G.w * G.srcH / G.srcW * scale, radius: G.radius * G.w / G.srcW * scale };
  }

  // 2.2 用首页排好的玻璃矩形（首页脚本还没跑完就照同一组数自己算）；算不出时退回 1.1 普通换页（不硬切）。
  function flyHome(vt, rec) {
    const incoming = rec.home === 'in';
    let pane = null;
    try { pane = incoming ? (window.HOME?.paneAtEnd?.() || glassAtEnd()) : rec.pane; } catch {}
    if (!pane?.width || !pane.height) {
      root.classList.remove('mo-vt-home-in', 'mo-vt-home-out');
      root.classList.add('mo-vt-top');
      return;
    }
    const vw = innerWidth, vh = innerHeight;
    const frames = fitFrames({ x: 0, y: 0, w: vw, h: vh }, pane, vw, vh);
    const pseudoElement = `::view-transition-${incoming ? 'old' : 'new'}(root)`;
    const duration = ms('--mo-home') * SPEED, fade = ms('--mo-home-fade') * SPEED;
    const anims = playFrames(frames, !incoming, { duration, easing: cssVar('--mo-move'), fill: 'forwards', pseudoElement });
    if (!incoming) {
      // 新页长出按钮以后再盖住旧画，让原按钮的字随着换页渐隐。
      if (!root.classList.contains('mo-vt-local')) {
        root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, fill: 'both', pseudoElement });
      }
      return;
    }
    anims.push(root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, delay: duration - fade, fill: 'forwards', pseudoElement }));
    // 收回去之前保留原页快照，等第二屏机箱画好，不能先缩向一片空白。
    anims.forEach(a => a.pause());
    let holding = true;
    const release = () => { holding = false; };
    vt.finished.then(release, release);
    const start = () => Promise.resolve(window.HOME?.firstScreenReady).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (holding) anims.forEach(a => a.play());
    })));
    if (window.HOME || document.readyState === 'complete') start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  }

  // 2.8 点开一块 / 退回这一块：和 2.2 同一个算法、同一组时长和曲线（--mo-home、--mo-move、--mo-home-fade）。
  // 只动页眉以下那一片（页眉两页一样，原地不动）；打开时开头这么长淡入（像那一块化开），收回时最后这么长淡掉（和回首页一样）。
  function flyOpen(rec) {
    const opening = !!rec.open, r = rec.open || rec.close;
    const vw = innerWidth, vh = innerHeight, top = Math.min(r.bar || 0, vh - 1);
    const frames = fitFrames({ x: 0, y: top, w: vw, h: vh - top }, r, vw, vh);
    const pseudoElement = `::view-transition-${opening ? 'new' : 'old'}(root)`;
    const duration = ms('--mo-home') * SPEED, fade = ms('--mo-home-fade') * SPEED;
    const options = { duration, easing: cssVar('--mo-move'), fill: 'forwards', pseudoElement };
    const anims = ['move', 'clip'].map(k => root.animate(opening ? [...frames[k]].reverse() : frames[k], options));
    anims.push(root.animate(opening ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }],
      { duration: fade, delay: opening ? 0 : duration - fade, easing: 'linear', fill: opening ? 'backwards' : 'forwards', pseudoElement }));
    if (!opening) return;
    // 旧页上的板已经长了一段（2.8 点下去就开始长），旧页定格在那一刻：新页沿同一条曲线、同样的时长从那一刻接着长，
    // 不换成急停的曲线、不压短（压短了一揭开就弹满，淡入没完就盖过旧页，两页的字叠在一起）；板已经不透明了，新页照常淡入。
    if (r.elapsed != null) {
      anims[0].currentTime = anims[1].currentTime = Math.min(r.elapsed, duration);
      if (r.elapsed < fade) anims[2].currentTime = r.elapsed;
    }
    // 打开：新页的第一屏（字、图、读数）画出来再长，不然长出来的是一片空白、看不出是从卡片长出来的；最多等 --mo-page-hold。
    // 等的时候停在板定格的那一刻，旧页原样在，看着就是刚按下去。读数块在读时带 aria-busy（实况各页），第一屏里没有在读的才算画好。
    anims.forEach(a => a.pause());
    let go = false, watch = null;
    const start = () => { if (go) return; go = true; watch?.disconnect(); anims.forEach(a => { try { a.play(); } catch {} }); };
    setTimeout(start, ms('--mo-page-hold') * SPEED);
    const reading = () => [...document.querySelectorAll('main [aria-busy="true"]')].some(inView);
    const read = () => new Promise(resolve => {
      if (!reading()) return resolve();
      watch = new MutationObserver(() => { if (!reading()) { watch.disconnect(); resolve(); } });
      watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy'] });
    });
    const painted = () => {
      const imgs = [...document.querySelectorAll('main img')].filter(img => img.loading !== 'lazy' && inView(img)).slice(0, 6);
      Promise.all([...imgs.map(decoded), read()]).then(() => requestAnimationFrame(() => requestAnimationFrame(start)));
    };
    if (domReady) painted(); else document.addEventListener('DOMContentLoaded', painted, { once: true });
  }

  function canReplayCover(rec) {
    return rec?.cover?.entry && projectWall.test(new URL(rec.from).pathname) && document.startViewTransition;
  }

  function replayCover(rec) {
    root.classList.add('mo-vt-cover');
    const run = async () => {
      const stage = document.createElement('div');
      stage.className = 'mo-cover-replay-stage';
      stage.inert = true;
      function addCard(c) {
        const card = document.createElement('div');
        card.className = 'mo-cover-replay';
        card.style.cssText = `left:${c.left}px;top:${c.top}px;width:${c.width}px;height:${c.height}px;border-radius:${c.radius}px`;
        if (c.preview) {
          const preview = new Image();
          preview.decoding = 'sync';
          preview.src = c.preview;
          card.append(preview);
        } else card.textContent = c.title;
        stage.append(card);
        if (c.src) {
          const image = new Image();
          image.crossOrigin = 'anonymous';
          image.src = c.src;
          return image.decode().then(() => card.replaceChildren(image), () => {});
        }
      }
      // 可见的卡立即留在原位，原缩图解码后再替换临时小图。
      const art = [...(rec.cover.visible || []), rec.cover].map(addCard);
      document.body.append(stage);
      name(stage.lastElementChild, 'mo-cover');
      await Promise.all(art);
      const local = document.startViewTransition(() => {
        stage.remove();
        arrive(local, { ...rec, localCover: true });
      });
      local.ready.catch(() => {});
      local.updateCallbackDone.catch(() => {});
      return local.finished.catch(clearNames);
    };
    coverReleased = (document.body ? run() : new Promise(resolve => {
      document.addEventListener('DOMContentLoaded', () => resolve(run()), { once: true });
    })).catch(clearNames);
    return coverReleased;
  }

  // 两种过渡用同一份来源矩形，落到静态首图的实际位置。
  function flyCover(rec, hero, finished) {
    const art = hero?.querySelector(':scope > img');
    if (!art) {
      console.error('[motion] 缺少首图，不能完成封面交接');
      return;
    }
    const { left, top, width } = art.getBoundingClientRect();
    const c = rec.cover, options = { duration: ms('--mo-cover') * SPEED, easing: cssVar('--mo-move'), fill: 'forwards', pseudoElement: '::view-transition-group(mo-cover)' };
    const k = width / c.width;
    const move = root.animate([
      { transform: `matrix(1, 0, 0, 1, ${c.left}, ${c.top})` },
      { transform: `matrix(${k}, 0, 0, ${k}, ${left}, ${top})` }
    ], options);
    root.animate([{ borderRadius: `${c.radius}px` }, { borderRadius: '0px' }], options);
    // 旧目录和移动封面盖到同一刻，等新页首图（或失败文字）画好再一次淡换。
    const fades = ['root', 'mo-cover'].map(part => root.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: ms('--mo-cover-out') * SPEED, fill: 'both', pseudoElement: `::view-transition-old(${part})`
    }));
    fades.forEach(a => a.pause());
    // loader 在实图解码或确认失败后设置状态，等对应的画面有机会画出。
    const ready = () => art.hasAttribute('data-cover-error') || !art.hasAttribute('data-cover-pending');
    const imageReady = ready() ? Promise.resolve() : new Promise(resolve => {
      const observer = new MutationObserver(() => { if (ready()) { observer.disconnect(); resolve(); } });
      observer.observe(art, { attributeFilter: ['data-cover-pending', 'data-cover-error'] });
      const clean = () => { observer.disconnect(); if (!ready()) art.removeAttribute('data-cover-carried'); };
      finished.then(clean, clean);
    });
    const painted = imageReady.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    Promise.all([move.finished, painted]).then(() => {
      if (projectWall.test(new URL(rec.from).pathname)) root.classList.add('mo-vt-cover-handoff');
      fades.forEach(a => a.play());
    }).catch(() => {});
  }

  function pairUncover(rec) {
    const from = new URL(rec.from).pathname;
    const pieces = [...document.querySelectorAll('.wall a.piece')];
    const exact = pieces.find(x => x.pathname === from);
    const a = exact || pieces.find(x => projectOf(x.href) === projectOf(rec.from));
    const savedY = !a ? null : sessionStorage.getItem(exact
      ? `mo-list-page:${listURL(location.href)}:${from}`
      : `mo-list-entry:${listURL(location.href)}:${projectOf(rec.from)}`);
    const generalY = sessionStorage.getItem(`mo-list:${listURL(location.href)}`);
    if (savedY !== null) scrollTo({ top: Number(savedY), behavior: 'instant' });
    else if (a) a.scrollIntoView({ block: 'center', behavior: 'instant' });
    else if (generalY !== null) scrollTo({ top: Number(generalY), behavior: 'instant' });
    // 新列表是静止的底图，不能等入场动画才露出封面。
    for (const p of document.querySelectorAll('.wall .piece')) if (p === a || inView(p)) {   // 含“还在做”的空卡
      p.classList.remove('mo-entering');
      p.classList.add('mo-shown', 'is-in', 'mo-now');
    }
    const art = a && a.querySelector('.piece__art');
    if (!art) return false;
    const r = art.getBoundingClientRect();
    uncoverRect = { left: r.left, top: r.top, width: r.width, height: r.height,
      radius: parseFloat(getComputedStyle(a).borderTopLeftRadius) || 0 };
    return r.width > 0 && r.height > 0;
  }

  function roundUncover(rec) {
    const source = rec.exit;
    const duration = ms('--mo-cover-back') * SPEED, fade = ms('--mo-nav-swap') * SPEED;
    const pseudoElement = '::view-transition-old(root)';
    playFrames(fitFrames({ x: 0, y: source.top, w: source.width, h: source.height - source.top }, uncoverRect, source.width, source.height), false, {
      duration, easing: cssVar('--mo-move'), fill: 'forwards', pseudoElement
    });
    root.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: fade, delay: duration - fade, fill: 'forwards', pseudoElement
    });
  }

  // ———— 2.8 点下去就开始长：一块和页面同色的板从那一块的位置、带着圆角往外长（和 2.2 同一组时长和曲线） ————
  // Chrome、Edge：板在旧页上先长着，新页好了以后过渡从板长到的地方接着长，
  //   新页的字和图在长的过程中显出来，不先干等新页。
  // Firefox、WebKit：板长满再跳，新页照 1.1 出来；退回时这一页先被同色的板盖住，板缩回那一块、最后淡掉
  //   （没有新页快照可用，所以板是素的）。
  const SHEET_KEY = 'mo-left';
  function previousOpen() {
    try {
      const left = JSON.parse(sessionStorage.getItem(SHEET_KEY) || 'null');
      if (!left || Date.now() - left.t > T.navRecordMaxAge) return null;
      const opened = JSON.parse(sessionStorage.getItem(`mo-open:${left.from}`) || 'null');
      return opened && opened.back === stripHash(location.href) ? opened : null;
    } catch { return null; }
  }
  let pre = null;            // 正在长的板（跨页过渡接着用）
  let frozenSheet = null;    // 离开时停住的板：页面进了返回缓存，回来时从这里缩回
  let clickedOpen = null;    // 点下去那一刻记下的：去哪、哪一块（位置、圆角、页眉底）、滚动位置
  function sheet(from, to, { fadeIn = false, fadeOut = false } = {}) {
    const el = document.createElement('div');
    el.className = 'mo-sheet';
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;z-index:99;pointer-events:none;margin:0;box-sizing:border-box;' +
      `background:${getComputedStyle(root).backgroundColor || '#faf9f6'};box-shadow:0 18px 48px -24px rgb(20 20 19 / .28)`;
    (document.body || root).append(el);
    const k = r => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: `${r.radius || 0}px` });
    const duration = ms('--mo-home') * SPEED, fade = ms('--mo-home-fade') * SPEED;
    const animate = (frames, options) => {
      const a = el.animate(frames, options);
      // 替代路线立即对齐文档时钟，避免慢帧/返回缓存时一直 pending、尚未长大就跳页。
      if (!crossDoc || webkit) a.startTime = document.timeline.currentTime;
      return a;
    };
    const move = animate([k(from), k(to)], { duration, easing: cssVar('--mo-move'), fill: 'forwards' });
    if (fadeIn) animate([{ opacity: 0 }, { opacity: 1 }], { duration: fade, easing: 'linear', fill: 'backwards' });
    if (fadeOut) animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, delay: duration - fade, easing: 'linear', fill: 'forwards' });
    return { el, move, duration, t0: performance.now(), from, to };
  }
  const fullBelow = top => ({ left: 0, top, width: innerWidth, height: innerHeight - top, radius: 0 });
  let pendingOpenNotice;
  function closeOpenNotice() {
    pendingOpenNotice?.close();
    pendingOpenNotice = null;
  }
  const dropSheets = keep => { pre = null; clickedOpen = null; closeOpenNotice(); document.querySelectorAll('.mo-sheet').forEach(x => x !== keep && x.remove()); };
  const liveOpen = a => location.pathname.startsWith('/live/') && a.pathname.startsWith('/live/');
  function showOpenPending(a, destination) {
    // Chrome 取下一页期间仍在旧文档；例如收到无正文的响应时，旧文档不会收到导航完成事件。
    const text = '这页还没打开';
    pendingOpenNotice = window.SiteNotice?.(text);
    pendingOpenNotice?.set('busy', text, { retryLabel: '重试', retry: () => {
      if (a.isConnected && a.href === destination) a.click();
      else location.assign(destination);
    } });
  }
  // 从返回缓存回来（M432）：浏览器先亮出的那一帧里，板停在离开那一刻长到的位置，这一帧在脚本跑之前就亮着、摘不掉。
  // 页面自己画出第一帧起，板从停住的地方快速缩回点开的那一块、同时淡掉（M1787）：约 0.3 秒，只动 transform 和透明度，
  // 主线程忙着刷新读数时也照样在走。下一帧再起动画：回来那一刻页面时钟还停在离开时，当场起的动画会被跳到结尾。
  // 离开时板还没画出来（长了 0 毫秒）就直接摘掉。
  // 根首页点按钮或副屏一格离开（M1793）：首页没有点下去就长的板，新页由跨页过场从那一格长满屏。离开时铺一块满屏的板，
  // 就是新页长满后的样子：它单独起名，这次跨页过场里不露面（motion.css），只留在存进返回缓存的那一帧里。
  // 从返回缓存回来，浏览器先亮出的就是这块板，不再先露首页、旧页又盖回来；由 pageshow 照实况的板（shrinkBack）缩回点的那一格、同时淡掉。
  function leaveBoard(pane) {
    const el = document.createElement('div'), r = fullBelow(0);
    el.className = 'mo-sheet';
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;z-index:99;pointer-events:none;margin:0;box-sizing:border-box;background:#faf9f6;' +
      `left:0;top:0;width:${r.width}px;height:${r.height}px;view-transition-name:mo-home-board`;
    (document.body || root).append(el);
    frozenSheet = { el, from: pane, at: ms('--mo-home') * SPEED, rect: r, opacity: 1 };
  }
  function shrinkBack(s) {
    const { el, at, rect: r, from: c } = s;
    el.getAnimations().forEach(a => a.cancel());
    if (at < 1 || !(s.opacity > 0) || !(r.width > 1 && r.height > 1)) { el.remove(); return; }
    el.dataset.moBack = '';
    Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
      borderRadius: `${r.radius}px`, opacity: String(s.opacity), transformOrigin: '0 0', viewTransitionName: '' });
    const done = () => el.remove();
    const duration = Math.min(at, 2 * ms('--mo-home-fade') * SPEED);
    requestAnimationFrame(() => {
      if (!el.isConnected) return;
      const sx = c.width / r.width, sy = c.height / r.height;
      const end = `translate(${c.left - r.left}px, ${c.top - r.top}px) scale(${sx}, ${sy})`;
      const move = el.animate([{ transform: 'none' }, { transform: end }], { duration, easing: cssVar('--mo-move'), fill: 'forwards' });
      el.animate([{ opacity: s.opacity }, { opacity: 0 }], { duration, easing: 'linear', fill: 'forwards' });
      move.finished.then(done, done);
    });
    setTimeout(done, duration + 1000);
  }
  function barBottom() {
    const bar = document.getElementById('topbar');
    return bar && bar.dataset.hidden !== 'true' ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
  }
  function shrinkCard(rect, y) {
    if (Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' });
    const s = sheet(fullBelow(barBottom()), rect, { fadeOut: true });
    s.el.style.background = 'rgb(250 249 246 / .35)';
    const done = () => { s.el.remove(); compatRoute(false); };
    s.move.finished.then(done, done);
    setTimeout(done, s.duration + 200);
  }
  function boxRect(box) {
    const r = box.getBoundingClientRect();
    const [rh, rv = rh] = getComputedStyle(box).borderTopLeftRadius.split(' ');
    const px = (v, side) => (v.endsWith('%') ? parseFloat(v) / 100 * side : parseFloat(v)) || 0;
    return { left: r.left, top: r.top, width: r.width, height: r.height, radius: Math.min(px(rh, r.width), px(rv, r.height)) };
  }
  if (on) {
    document.addEventListener('click', e => {
      if (dead || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element && e.target.closest('a[href]');
      const home = webkit && pageKind() === 'home' && a?.matches('.hotspot') && a.pathname === '/live/';
      const opener = home ? a : a && a.closest('[data-mo-open]');
      if (webkit && a && !opener) compatRoute(false);
      if (!opener || (a.target && a.target !== '_self') || a.origin !== location.origin || a.hasAttribute('download')) return;
      const rect = boxRect((opener.dataset.moOpen && opener.querySelector(opener.dataset.moOpen)) || opener), top = home ? 0 : barBottom();
      if (rect.width < 2 || rect.height < 2 || rect.top + rect.height < top || rect.top > innerHeight) return;
      dropSheets();
      const destination = a.href, fromLive = liveOpen(a);
      if (crossDoc && !webkit) {
        pre = sheet(rect, fullBelow(top), { fadeIn: true });
        if (!home) clickedOpen = { to: stripHash(a.href), rect: { ...rect, bar: top }, y: scrollY };
        const mine = pre;
        setTimeout(() => {
          if (pre !== mine) return;
          if (!fromLive) { dropSheets(); return; }
          // 让浏览器继续加载；只撤过场遮片，保留刚点的落点和重试入口。
          mine.el.remove();
          pre = null;
          showOpenPending(a, destination);
        }, 10000);
        return;
      }
      e.preventDefault();
      compatRoute(true);
      try { sessionStorage.setItem(`mo-open:${stripHash(a.href)}`, JSON.stringify({ back: stripHash(location.href), y: scrollY, rect, home })); } catch {}
      const s = sheet(rect, fullBelow(top), { fadeIn: true });
      setTimeout(() => {
        if (fromLive && !s.el.isConnected) return;
        location.href = fromLive ? destination : a.href;
        if (fromLive) setTimeout(() => {
          if (!s.el.isConnected) return;
          s.el.remove();
          showOpenPending(a, destination);
        }, 10000);
      }, Math.max(0, s.duration - 60));
    });
    // 从“返回秒开”缓存回来：离开时停住的板原路缩回，别的板先摘掉
    addEventListener('pageshow', e => {
      if (!e.persisted) return;
      const back = frozenSheet;
      frozenSheet = null;
      dropSheets(back?.el);
      if (back?.el.isConnected) shrinkBack(back);
    });
  }
  if (on) {
    // 浏览器后退时不一定给 pageswap 目的地。保留离开的地址，回到打开它的页面再认父卡。
    addEventListener('pagehide', () => {
      closeOpenNotice();
      try { sessionStorage.setItem(SHEET_KEY, JSON.stringify({ from: stripHash(location.href), t: Date.now() })); } catch {}
    });
  }
  function shrinkHome(cover) {
    root.classList.add('mo-sheet-wait');
    if (cover) cover.el.style.removeProperty('opacity');
    const ready = () => {
      window.HOME?.showAtEnd?.();
      return Promise.all([cover?.ready, window.HOME?.firstScreenReady]);
    };
    const loaded = window.HOME || document.readyState === 'complete' ? ready() :
      new Promise(resolve => document.addEventListener('DOMContentLoaded', () => resolve(ready()), { once: true }));
    window.__motionHomeReturnFinished = loaded.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))).then(() => {
      const pane = window.HOME?.paneAtEnd?.() || glassAtEnd(), duration = ms('--mo-home') * SPEED, fade = ms('--mo-home-fade') * SPEED;
      root.classList.remove('mo-sheet-wait');
      if (!cover) {
        const s = sheet(fullBelow(0), pane, { fadeOut: true });
        return s.move.finished.finally(() => s.el.remove());
      }
      const frames = fitFrames({ x: 0, y: 0, w: innerWidth, h: innerHeight }, pane, innerWidth, innerHeight);
      const options = { duration, easing: cssVar('--mo-move'), fill: 'forwards' };
      const anims = ['move', 'clip'].map(k => cover.el.animate(frames[k], options));
      anims.push(cover.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, delay: duration - fade, fill: 'forwards' }));
      anims.forEach(a => { a.startTime = document.timeline.currentTime; });
      return anims[0].finished.finally(() => cover.el.remove());
    }).catch(() => {}).finally(() => compatRoute(false));
  }
  if (on && (!crossDoc || webkit)) {
    const backFrom = () => compatReturn || previousOpen();
    const shrink = opened => {
      compatReturn = null;
      sessionStorage.removeItem(SHEET_KEY);
      dropSheets();
      if (opened.home) {
        shrinkHome(opened.cover || (opened.snapshot && snapshotSurface(opened.snapshot)));
        return;
      }
      shrinkCard(opened.rect, opened.y);
    };
    // 新载入：页头就决定第一屏不演 1.2、先盖上，骨架齐了就缩回
    const opened = backFrom();
    if (opened) {
      still = true;
      root.classList.add('mo-sheet-wait');   // 第一帧就先盖上（motion.css），不先闪一下这一页
      if (opened.home && opened.snapshot) opened.cover = snapshotSurface(opened.snapshot, true);
      if (!opened.home) setTimeout(() => root.classList.remove('mo-sheet-wait'), 1500);
      const go = () => requestAnimationFrame(() => shrink(opened));
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go();
    }
    addEventListener('pageshow', e => {
      if (!e.persisted) return;
      const o = !dead && backFrom();
      if (o) shrink(o);
    });
  }

  // ———— 进页以后：等页面骨架齐了、页面露出来了，再开始出现 ————
  let started = false, domReady = document.readyState !== 'loading';
  function maybeStart() {
    if (started || !domReady || !revealed) return;
    started = true;
    if (dead) return;
    try { init(); } catch (err) { fail(err); }
  }
  function onDomReady() {
    activateAsyncFonts();
    domReady = true;
    maybeStart();
    if (!revealed) setTimeout(() => { revealed = true; maybeStart(); }, T.revealWait);
  }
  if (domReady) onDomReady();
  else document.addEventListener('DOMContentLoaded', onDomReady, { once: true });

  // 加一个动画类，演完摘掉（摘掉后的样子就是落定的样子）
  function play(el, cls, delay, length) {
    el.style.setProperty('--mo-d', `${Math.round(delay)}ms`);
    el.classList.add(cls);
    setTimeout(() => { el.classList.remove(cls); el.style.removeProperty('--mo-d'); }, delay + length + 60);
  }

  function init() {
    const kind = pageKind();
    const risen = initRise();
    if (kind === 'list') {
      initList(risen);
      if (projectWall.test(location.pathname)) prepareSmallArt(wallArt);
    }
    if (kind === 'inner') {
      initInner();
      prepareSmallArt(coverArt);
    }
    else requestAnimationFrame(() => requestAnimationFrame(() => letGo()));   // 新页第一帧画好了：旧页开始退
    document.addEventListener('visibilitychange', () => {
      root.classList.toggle('mo-bg-paused', document.hidden);
      if (!document.hidden) syncDust();   // 回到前台：光斑按钟点重新对相位，下一页接得上
    });
    if (kind === 'rules' || kind === 'list') ambient(kind);
    else if (kind === 'top' && !document.querySelector('.stage .field')) setTimeout(ambient, 1800, kind);
  }

  // 原理图自己的循环动效不替代纸面柔光。其他顶层页只在没有常驻动效时补上。
  function ambient(kind) {
    if (dead || document.querySelector('.mo-dust')) return;
    if (kind === 'top') {
      const looping = document.getAnimations().some(a => a.playState === 'running' && a.effect?.getTiming?.().iterations === Infinity &&
        !a.effect.target?.closest?.('.topbar,.site-header'));
      if (looping || window.LiveLight || [...document.querySelectorAll('video')].some(v => !v.paused)) return;
    }
    const layer = document.createElement('div');
    layer.className = 'mo-dust mo-ambient';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
    requestAnimationFrame(() => layer.classList.add('is-ready'));
  }

  // 1.2 顶层：几大块按阅读顺序错开出现
  function initRise() {
    const blocks = [...document.querySelectorAll('.rules-title, .rules-toc, .rules-body, .rules-meta, [data-mo-rise]')]
      .filter(el => {
        if (el.classList.contains('mo-shown')) return false;
        // 3 秒保险已经让它露出来了（慢网）：就这样留着，不再藏回去重演
        if (getComputedStyle(el).opacity === '1') { el.classList.add('mo-shown'); return false; }
        return true;
      });
    if (still) {
      blocks.forEach(el => el.classList.add('mo-shown'));
      document.dispatchEvent(new CustomEvent('motion:still'));
      return 0;
    }
    const step = ms('--mo-rise-step') * SPEED, length = ms('--mo-rise') * SPEED;
    const at = arrivalDelay();
    blocks.forEach((el, i) => {
      el.classList.add('mo-shown');
      play(el, 'mo-rise', at + i * step, length);
    });
    return blocks.length;
  }

  // 1.2 列表页的封面卡
  function initList(risen) {
    const pieces = [...document.querySelectorAll('.wall .piece')];
    if (root.classList.contains('no-anim')) { pieces.forEach(p => p.classList.add('mo-shown', 'is-in')); return; }
    const step = ms('--mo-card-step') * SPEED;
    const length = Math.max(ms('--mo-rise'), ms('--mo-glow-delay') + ms('--mo-glow')) * SPEED;
    let base = arrivalDelay() + risen * ms('--mo-rise-step') * SPEED;
    const show = (p, delay) => {
      p.style.setProperty('--mo-d', `${Math.round(delay)}ms`);
      p.classList.add('mo-entering', 'mo-shown', 'is-in');
      setTimeout(() => { p.classList.remove('mo-entering'); p.style.removeProperty('--mo-d'); }, delay + length + 60);
    };
    const io = new IntersectionObserver(entries => {
      if (dead) { io.disconnect(); return; }
      const batch = entries.filter(en => en.isIntersecting && en.intersectionRatio >= T.cardShowAt).map(en => en.target)
        .filter(p => !p.classList.contains('mo-shown'))
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      batch.forEach((p, i) => { io.unobserve(p); show(p, base + Math.min(i, T.cardStaggerCount - 1) * step); });
      if (batch.length) base = 0;
    }, { threshold: T.cardShowAt });
    pieces.forEach(p => { if (!p.classList.contains('mo-shown')) io.observe(p); });
  }

  // 2.4 / 2.6 图片页：每张图从模糊变清楚，按钮晚半拍落上去
  function initInner() {
    initDust();
    const sections = [...document.querySelectorAll('#pictures > .picture:has(> .more)')];
    // 首图按进场交接；正文图已解码且露出四分之一才淡入、对焦。
    let lastY = scrollY, lastT = performance.now(), vel = 0;
    addEventListener('scroll', () => {
      const t = performance.now(), y = scrollY, dt = t - lastT;
      if (dt > 0) { const v = Math.abs(y - lastY) / dt * 1000; vel = dt > 150 ? v : (vel + v) / 2; }
      lastY = y; lastT = t;
      for (const sec of sections) if (sec._mo !== 'done' && past(sec)) settle(sec);
    }, { passive: true });
    const fast = () => performance.now() - lastT < 150 && vel > T.fastScreensPerSec * innerHeight;
    const past = sec => { const r = sec.getBoundingClientRect(); return -r.top > r.height * T.pastShare; };
    const isBodyPicture = sec => !sec.hasAttribute('data-initial-cover');
    const visibleShare = sec => {
      const { left, right, top, bottom, width, height } = sec.getBoundingClientRect();
      const x = Math.max(0, Math.min(right, innerWidth) - Math.max(left, 0));
      const y = Math.max(0, Math.min(bottom, innerHeight) - Math.max(top, 0));
      return width && height ? x * y / (width * height) : 0;
    };

    const io = new IntersectionObserver(entries => {
      if (dead) { io.disconnect(); return; }
      for (const en of entries) if (en.isIntersecting && en.intersectionRatio >= T.imageShowAt) want(en.target);
    }, { threshold: T.imageShowAt });

    function settle(sec) {
      letGo();
      sec._mo = 'done'; io.unobserve(sec);
      if (isBodyPicture(sec)) sec.classList.add('mo-shown');
    }
    function want(sec) {
      if (sec._mo) return;
      const img = sec.querySelector(':scope > img'), body = isBodyPicture(sec);
      sec._mo = 'wait';
      const quick = fast();
      const begin = () => {
        if (dead || sec._mo !== 'wait') return;
        const ready = body && img.decode ? img.decode() : decoded(img);
        ready.then(() => {
          if (dead || sec._mo !== 'wait') return;
          if (past(sec)) settle(sec);
          else if (body ? visibleShare(sec) < T.imageShowAt : !inView(sec)) sec._mo = null;
          else landButtons(sec, body ? quick : fast());
        }, () => { if (sec._mo === 'wait') sec._mo = null; });
      };
      if (body && !img.naturalWidth) img.addEventListener('load', begin, { once: true });
      else begin();
    }
    function landButtons(sec, quick) {
      settle(sec);   // 第一张图已经开始显出来，放旧页退场。
      const fade = ms(quick ? '--mo-focus-quick-fade' : '--mo-focus-fade') * SPEED;
      const clear = ms(quick ? '--mo-focus-quick' : '--mo-focus') * SPEED;
      if (isBodyPicture(sec)) {
        sec.classList.toggle('mo-quick', quick);
        play(sec, 'mo-focus', 0, fade + clear);
      }
      dropButtons(sec, fade + Math.min(ms('--mo-btn-after') * SPEED, clear));
    }

    function observe(sec) {
      if (sec.hasAttribute('data-initial-cover') && coverReleased) {
        // 旧封面离开以后才开始按钮的动效，避免它们先露出、再被盖住。
        sec._mo = 'done';
        coverReleased.then(() => dropButtons(sec, 0));
      } else if (past(sec)) settle(sec);
      else io.observe(sec);
    }
    sections.forEach(observe);
    // 正文按需加载，之后加入的图也要接上按钮动效。
    const box = document.getElementById('pictures');
    if (box) new MutationObserver(() => {
      if (dead) return;
      for (const sec of box.querySelectorAll(':scope > .picture:has(> .more)')) {
        if (sections.includes(sec)) continue;
        sections.push(sec);
        observe(sec);
      }
    }).observe(box, { childList: true, subtree: true });
  }

  function decoded(img) {
    if (!img) return Promise.resolve();
    const dec = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve());
    if (img.complete) return dec();
    return new Promise(res => {
      img.addEventListener('load', () => dec().then(res), { once: true });
      img.addEventListener('error', res, { once: true });
    });
  }

  function dropButtons(sec, delay) {
    const pills = [...sec.querySelectorAll('.picture-actions > .pill')]
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    const more = sec.querySelector(':scope > .more');
    if (more) pills.push(more);   // “细节”小牌最后
    const step = ms('--mo-btn-step') * SPEED, length = ms('--mo-btn') * SPEED;
    pills.forEach((b, i) => play(b, 'mo-drop', delay + i * step, length));
  }

  // 2.5 光晕：柔和七彩、以绿为主；固定在窗口里，在背景和图之间那一层。
  // 至少 nearEdge 个落在图那一列左右边缘附近（两边露出的背景里，或从图后面探出半个），其余随便。
  // 用哪几个颜色、落在哪按项目目录定（同一个项目里各页一样），相位按钟点算，同一个项目换页接着飘。
  function initDust() {
    const cfg = window.PROJECT_CONFIG;
    if (!cfg || !cfg.background) return;
    const layer = document.createElement('div');
    layer.className = 'mo-dust';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
    const seenKey = `mo-dust-seen:${dirOf(location.href)}`;
    let seen = false;
    try { seen = sessionStorage.getItem(seenKey) === '1'; sessionStorage.setItem(seenKey, '1'); } catch {}
    build(layer, seen);   // 这个项目里已经看过：直接在，不再整层淡入
  }

  function build(layer, instant) {
    const D = T.dust;
    let seed = 0;
    for (const ch of dirOf(location.href)) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
    const rand = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const lerp = (a, b) => a + (b - a) * rand();
    const pick = list => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
    let n = D.min + Math.floor(rand() * (D.max - D.min + 1));
    let edge = D.nearEdge;
    if (matchMedia('(hover: none)').matches) { n = Math.max(1, Math.round(n * D.touchShare)); edge = Math.ceil(edge * D.touchShare); }
    const now = Date.now() / 1000;
    const side0 = rand() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const d = lerp(D.dMin, D.dMax), a = lerp(D.aMin, D.aMax), speed = lerp(D.speedMin, D.speedMax);
      const tilt = (rand() * 2 - 1) * D.tilt * Math.PI / 180, up = rand() < 0.5 ? -1 : 1;
      const travel = lerp(D.travelMin, D.travelMax), t = travel / speed;
      const p = lerp(D.pulseMin, D.pulseMax) / 2;
      const color = rand() < D.greenShare ? pick(D.greens) : pick(D.others);
      let x, y;
      if (i < edge) {
        // 左右轮流贴着图那一列的边：中心在边外 0～120、边内 0～40 像素之间（多半在露出的背景里），上下分散开
        const side = i % 2 ? -side0 : side0, out = lerp(-40, D.edgeBand);
        x = `calc(50% ${side < 0 ? '-' : '+'} var(--content-width, 1440px) / 2 ${side < 0 ? '-' : '+'} ${out.toFixed(1)}px)`;
        y = `${(((i + 0.15 + rand() * 0.7) / edge) * 100).toFixed(1)}%`;
      } else { x = `${(rand() * 100).toFixed(1)}%`; y = `${(rand() * 100).toFixed(1)}%`; }
      const s = document.createElement('i');
      const set = (k, v) => s.style.setProperty(k, v);
      set('--x', x); set('--y', y); set('--s', `${d.toFixed(0)}px`); set('--c', color); set('--a', a.toFixed(3));
      set('--dx', `${(Math.sin(tilt) * travel).toFixed(1)}px`); set('--dy', `${(up * Math.cos(tilt) * travel).toFixed(1)}px`);
      set('--t', `${t.toFixed(2)}s`); set('--p', `${p.toFixed(2)}s`);
      s.dataset.t = t.toFixed(2); s.dataset.p = p.toFixed(2);
      layer.append(s);
    }
    syncDust(now);
    if (instant) layer.classList.add('is-instant');
    requestAnimationFrame(() => layer.classList.add('is-ready'));
  }

  // 光斑的相位按钟点算：建好时、从后台回来时各对一次（后台时暂停过，不对就和下一页接不上）
  function syncDust(now = Date.now() / 1000) {
    for (const s of document.querySelectorAll('.mo-dust i')) {
      const t = Number(s.dataset.t), p = Number(s.dataset.p);
      s.style.setProperty('--td', `${-(now % (2 * t)).toFixed(2)}s`);
      s.style.setProperty('--pd', `${-(now % (2 * p)).toFixed(2)}s`);
      if (s.isConnected && s.getAnimations().length) { s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; }
    }
  }

  // ———— 2.7 细节栏：给 公用\page.js 用的几个口子（page.js 里没有这个对象时照原来瞬间开合） ————
  const detail = (() => {
    const running = new Set();
    let ghosts = [], hidden = null, openedId = null;
    const track = a => { running.add(a); a.finished.then(() => running.delete(a), () => running.delete(a)); return a; };
    const parts = drawer => [...drawer.children];   // 标题区、正文、翻张
    function stop() {
      for (const a of [...running]) a.cancel();
      running.clear();
      ghosts.forEach(g => g.remove());
      ghosts = [];
    }
    function hide(id) {
      show();
      const img = document.querySelector(`#${CSS.escape(id)} > img`);
      if (img) { img.style.visibility = 'hidden'; hidden = img; }
    }
    function show() { if (hidden) { hidden.style.visibility = ''; hidden = null; } }

    return {
      active: () => !dead,
      reset() { stop(); show(); document.body && document.body.classList.remove('mo-closing'); },

      // 打开：图从页面上的位置搬到左边，纸晚 60 毫秒从图的右边缘后面抽出来，字最后淡入；别的东西由 motion.css 暗下去
      open({ shot, drawer, from, item }) {
        stop();
        openedId = item.id;
        hide(item.id);
        const sheet = ms('--mo-sheet') * SPEED, lag = ms('--mo-sheet-lag') * SPEED, text = ms('--mo-sheet-text') * SPEED, move = cssVar('--mo-move');
        const end = getComputedStyle(shot).transform;
        const origin = shot.closest('dialog').getBoundingClientRect();
        const start = `translate(${from.left - origin.left}px, ${from.top - origin.top}px) scale(${from.width / item.width})`;
        const dx = shot.getBoundingClientRect().right - drawer.getBoundingClientRect().right;
        track(shot.animate([{ transform: start }, { transform: end }], { duration: sheet, easing: move }));
        track(drawer.animate([
          { transform: `translateX(${dx}px)`, opacity: 0 },
          { opacity: 1, offset: 0.3 },
          { transform: 'translateX(0)', opacity: 1 }
        ], { duration: sheet, delay: lag, easing: move, fill: 'backwards' }));
        parts(drawer).forEach(el => track(el.animate([{ opacity: 0 }, { opacity: 1 }],
          { duration: text, delay: lag + sheet - text, easing: 'ease', fill: 'backwards' })));
      },

      // 收起：反着演；图搬回的是收起前正在看的那张，翻过张的页面先挪到那张
      close({ shot, drawer, item }, done) {
        // 打开还没演完就收起：从这一刻的位置往回演，不先跳到终点
        const curShot = running.size ? getComputedStyle(shot).transform : null;
        const curDrawer = running.size ? { transform: getComputedStyle(drawer).transform, opacity: getComputedStyle(drawer).opacity } : null;
        stop();
        let finished = false, closing = [];
        const finish = () => {
          if (finished) return;
          finished = true;
          // 收起的几段动画是 fill: forwards，演完后已不在 running 里，stop() 摘不掉；
          // 不在这里摘掉，下次打开同一张时图会停在页面上的位置、纸一直是透明的。
          try { done(); } finally { document.body.classList.remove('mo-closing'); closing.forEach(a => a.cancel()); stop(); show(); }
        };
        // 看哪张收起就停在哪张（M723）：翻过张的，页面直接挪到那张、图的上沿露在页眉下面（.picture 的 scroll-margin-top），
        // 这时后面整页还是暗的，看不出跳；没翻过张的不挪，停在原处。图都朝收起前正在看的那张原位收回去
        const pic = document.getElementById(item.id);
        if (pic && item.id !== openedId) {
          pic.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' });
          // 这张是从看图层飞回原位的，页面上不再“从糊变清楚”演一遍（照 initInner 的 settle 当演完），不然落位后会先糊一下
          if (pic._mo !== 'done') { pic._mo = 'done'; if (!pic.hasAttribute('data-initial-cover')) pic.classList.add('mo-shown'); }
        }
        const img = pic && pic.querySelector(':scope > img');
        const r = img && img.getBoundingClientRect();
        hide(item.id);
        document.body.classList.add('mo-closing');
        const length = ms('--mo-sheet-close') * SPEED, move = cssVar('--mo-move');
        const cur = curShot || getComputedStyle(shot).transform;
        const origin = shot.closest('dialog').getBoundingClientRect();
        const target = r ? `translate(${r.left - origin.left}px, ${r.top - origin.top}px) scale(${r.width / item.width})` : cur;
        const dx = shot.getBoundingClientRect().right - drawer.getBoundingClientRect().right;
        const textOut = ms('--mo-sheet-text') * SPEED * length / (ms('--mo-sheet') * SPEED);
        const all = [
          track(shot.animate([{ transform: cur }, { transform: target }], { duration: length, easing: move, fill: 'forwards' })),
          track(drawer.animate([
            curDrawer ? { transform: curDrawer.transform, opacity: Number(curDrawer.opacity) } : { transform: 'translateX(0)', opacity: 1 },
            { opacity: 1, offset: 0.7 },
            { transform: `translateX(${dx}px)`, opacity: 0 }
          ], { duration: length, easing: move, fill: 'forwards' })),
          ...parts(drawer).map(el => track(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: textOut, easing: 'ease', fill: 'forwards' })))
        ];
        closing = all;
        Promise.all(all.map(a => a.finished)).then(finish, finish);
      },

      // 在细节栏里翻张：图淡换、朝翻的方向带一点；纸不动，字换
      flip({ dir, shot, drawer, apply }) {
        const curShot = running.size ? getComputedStyle(shot).transform : null;   // 打开还没演完就翻：旧图从这一刻的位置淡走
        stop();
        const ghost = shot.cloneNode(true);
        if (curShot && curShot !== 'none') ghost.style.transform = curShot;
        ghost.removeAttribute('title');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.pointerEvents = 'none';
        shot.before(ghost);
        ghosts.push(ghost);
        apply();
        const d = ms('--mo-flip') * SPEED;
        const x = parseFloat(cssVar('--mo-flip-x')) * dir, out = cssVar('--mo-out');
        track(ghost.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${-x}px 0` }], { duration: d, easing: out, fill: 'forwards' }))
          .finished.then(() => ghost.remove(), () => ghost.remove());
        track(shot.animate([{ opacity: 0, translate: `${x}px 0` }, { opacity: 1, translate: '0 0' }], { duration: d, easing: out }));
        const td = ms('--mo-flip-text') * SPEED;
        parts(drawer).forEach(el => track(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: td, easing: 'ease' })));
      }
    };
  })();
  if (on) window.MOTION_DETAIL = detail;
})();
