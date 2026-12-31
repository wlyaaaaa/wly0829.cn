// 只响应图片真正的 error；慢请求一直等待，不设加载超时，也不重复下载。
(() => {
  const enableFont = link => {
    if (!(link instanceof HTMLLinkElement) || !link.hasAttribute('data-async-font') || link.media === 'all') return;
    link.media = 'all';
    document.getElementById('topbar')?.dispatchEvent?.(new Event('topbar:font'));
  };
  for (const link of document.querySelectorAll('link[data-async-font]')) {
    if (link.sheet) enableFont(link);
    else { link.addEventListener('load', () => enableFont(link), { once: true }); link.addEventListener('error', () => enableFont(link), { once: true }); }
  }
  document.addEventListener('load', e => enableFont(e.target), true);
  document.addEventListener('error', e => enableFont(e.target), true);
  const retries = new WeakMap(), delays = [1000, 2500, 5000];
  const near = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    const img = entry.target; near.unobserve(img);
    const target = img.getBoundingClientRect().width * 2;
    img.src = JSON.parse(img.dataset.variants || '[]').find(([width]) => width >= target)?.[1] || img.dataset.src;
    delete img.dataset.src; watch(img);
  }), {rootMargin: '350px'});
  function failed(img) {
    if (!(img instanceof HTMLImageElement) || !img.getAttribute('src')) return;
    let state = retries.get(img);
    if (!state) { state = {src: img.currentSrc || img.src, count: 0, timer: 0}; retries.set(img, state); }
    if (state.timer || img.dataset.imageState === 'failed') return;
    img.dataset.imageState = state.count < delays.length ? 'retry' : 'failed';
    if (state.count >= delays.length) return;
    state.timer = setTimeout(() => {
      state.timer = 0;
      const url = new URL(state.src); url.searchParams.set('image-retry', `${++state.count}-${Date.now()}`);
      img.src = url.href;
    }, delays[state.count]);
  }
  function watch(img) {
    if (img.dataset.src) { img.dataset.imageState = 'pending'; near.observe(img); return; }
    if (!img.getAttribute('src')) return;
    if (img.complete) { if (!img.naturalWidth) failed(img); }
    else img.dataset.imageState = 'pending';
  }
  document.addEventListener('error', e => failed(e.target), true);
  document.addEventListener('load', e => {
    if (!(e.target instanceof HTMLImageElement)) return;
    const state = retries.get(e.target); if (state?.timer) clearTimeout(state.timer);
    retries.delete(e.target); delete e.target.dataset.imageState;
  }, true);
  document.querySelectorAll('img').forEach(watch);
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
    if (node.nodeType !== 1) return;
    if (node.matches('img')) watch(node);
    node.querySelectorAll('img').forEach(watch);
  }))).observe(document.documentElement, {childList: true, subtree: true});
})();
// 页眉会动的三件事：
// 1. 往下滑收起，往上滑出现；第一屏里不收，到第二屏才收。
// 2. 在页面最顶上是“小绿灯 + Inside a Personal Agent”；离开顶上，字一个个收进灯里，只剩灯。
// 3. 字收进去、放出来的那一下，灯跟着鼓一下。
(() => {
  const bar = document.getElementById('topbar');
  if (!bar) return;

  const word = bar.querySelector('.brand__word');
  const lamp = bar.querySelector('.brand__lamp');

  // 把那行字拆成一个个字母，才能一个接一个地动
  const text = word.textContent.trim();
  word.textContent = '';
  word.setAttribute('aria-hidden', 'true');
  const line = document.createElement('span');
  line.style.cssText = 'display:inline-flex;width:max-content;position:relative';
  word.appendChild(line);
  const chars = [...text].map((c, i) => {
    const s = document.createElement('span');
    s.className = 'ch';
    s.textContent = c;
    s.style.setProperty('--i', i);
    line.appendChild(s);
    return s;
  });
  word.style.setProperty('--n', chars.length);

  // 量这行字有多宽、每个字母离灯多远（字体载入后、窗口变了都重量一次）
  function unzoomedWidth(el, zoom) {
    if (typeof el.getBoundingClientRect !== 'function') return 0;
    const rectW = el.getBoundingClientRect().width;
    const baseW = Math.max(el.scrollWidth || 0, el.offsetWidth || 0);
    // WebKit 在 CSS zoom 下可能返回未缩放的包围盒宽；按元素自身未缩放宽比对，避免反复除以 zoom 放大。
    if (baseW > 0 && Math.abs(rectW - baseW) < Math.abs(rectW / zoom - baseW)) return rectW;
    return rectW / zoom;
  }
  function measure() {
    const first = chars[0];
    if (!first) return;
    const base = first.offsetLeft;
    const rawZoom = typeof getComputedStyle === 'function' ? parseFloat(getComputedStyle(bar).zoom) : 1;
    const zoom = rawZoom > 0 ? rawZoom : 1;
    const rectW = unzoomedWidth(line, zoom);
    const rawW = Math.max(line.scrollWidth || 0, line.offsetWidth || 0, rectW || 0);
    if (!rawW) return;
    const w = Math.ceil(rawW) + 2;
    word.style.setProperty('--w', w + 'px');
    for (const ch of chars) {
      ch.style.setProperty('--dx', (ch.offsetLeft - base + ch.offsetWidth / 2 + 6).toFixed(1));
    }
    fit();
  }

  // 栅格负责给两边按钮和站名留位置；三组加起来也放不下时，整条页眉才等比缩小。
  const groups = [...bar.querySelectorAll(':scope > .topbar__group')];
  const brand = bar.querySelector('.brand');
  const NAME_GAP = 11;   // 和 topbar.css 里 .brand__word 的 margin-left 一样
  function fit() {
    const w = parseFloat(word.style.getPropertyValue('--w'));
    if (!w || groups.length !== 2 || !brand || typeof getComputedStyle !== 'function' || !document.documentElement) return;
    const bs = getComputedStyle(bar), br = getComputedStyle(brand);
    const inset = (parseFloat(bs.left) || 0) + (parseFloat(bs.right) || 0);
    const frame = inset + (parseFloat(bs.paddingLeft) || 0) + (parseFloat(bs.paddingRight) || 0);
    const gaps = 2 * (parseFloat(bs.columnGap) || 0);
    const rawZoom = parseFloat(bs.zoom);
    const zoom = rawZoom > 0 ? rawZoom : 1;
    const [left, right] = groups.map(group => unzoomedWidth(group, zoom));
    const named = (parseFloat(br.paddingLeft) || 0) + (lamp.offsetWidth || 0) + NAME_GAP + w + (parseFloat(br.paddingRight) || 0);
    const needed = Math.ceil(frame + left + named + right + gaps);
    // 按固定页眉实际拿到的宽度算（含两侧边距），扣掉 scrollbar-gutter 预留的滚动条槽宽。
    const barW = typeof bar.getBoundingClientRect === 'function' ? bar.getBoundingClientRect().width : 0;
    const boxRoom = barW > 0 ? Math.floor(barW + inset * zoom) - 2 : Infinity;
    const vpRoom = Math.min(document.documentElement.clientWidth, window.innerWidth || Infinity) - 2;
    const room = Math.min(vpRoom, boxRoom);
    if (!(room > 0)) return;
    if (room >= needed) bar.style.removeProperty('--fit-zoom');
    // 放大时才容许取整误差。内容一旦超宽就重算，页眉连同站名一起缩。
    else if (needed * zoom > room + .01 || needed * zoom < room - 2) bar.style.setProperty('--fit-zoom', room / needed);
  }
  // 按钮换字、增减时只重算整条缩放，不观察 line/bar 以免 WebKit 缩放触发 ResizeObserver 死循环。
  let measureScheduled = false, fitScheduled = false;
  function scheduleMeasure() {
    if (measureScheduled) return;
    measureScheduled = true;
    const run = () => { measureScheduled = false; fitScheduled = false; measure(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else run();
  }
  function scheduleFit() {
    if (fitScheduled || measureScheduled) return;
    fitScheduled = true;
    const run = () => { fitScheduled = false; fit(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else run();
  }
  const sized = new ResizeObserver(scheduleFit);
  const pills = new MutationObserver(scheduleFit);
  groups.forEach(group => pills.observe(group, { childList: true, subtree: true, characterData: true }));
  groups.forEach(group => sized.observe(group));

  const TOP = 12;     // 离顶上这么近都算“在最顶上”
  const JITTER = 6;   // 小于这个的抖动不算滑动
  let lastY = Math.max(0, window.scrollY);
  let ticking = false;

  let animTimer = 0;
  function clearAnim() {
    if (typeof clearTimeout === 'function') clearTimeout(animTimer);
    animTimer = 0;
    delete bar.dataset.brandAnim;
  }
  word.addEventListener?.('transitionend', e => {
    if (e.target === word && e.propertyName === 'width' && bar.dataset.state === 'full') clearAnim();
  });

  function setState(next) {
    if (bar.dataset.state === next) return;
    if (typeof clearTimeout === 'function') clearTimeout(animTimer);
    animTimer = 0;
    if (next === 'compact') {
      bar.dataset.brandAnim = '1';
      measure();
      void word.offsetWidth; // 从页顶稳态切到数值 --w 再平滑收进灯里
    } else {
      bar.dataset.brandAnim = '1';
    }
    bar.dataset.state = next;
    lamp.classList.remove('is-gulp', 'is-emit');
    void lamp.offsetWidth; // 让动画能重新播
    lamp.classList.add(next === 'compact' ? 'is-gulp' : 'is-emit');
    if (next === 'full') {
      if (typeof setTimeout === 'function') animTimer = setTimeout(clearAnim, 820);
      else clearAnim();
    } else {
      delete bar.dataset.brandAnim;
    }
  }

  function update() {
    ticking = false;
    const y = Math.max(0, window.scrollY);
    const dy = y - lastY;

    setState(y <= TOP ? 'full' : 'compact');

    if (y <= TOP) {
      bar.dataset.hidden = 'false';
      lastY = y;
      return;
    }
    if (Math.abs(dy) < JITTER) return;
    // 第一屏里怎么滑都不收；滑过一整屏、到了第二屏，往下滑才收起
    const pastFirstScreen = y > window.innerHeight;
    // 鼠标点击也会留下焦点，只有键盘操作需要让按钮一直留在屏幕上。
    bar.dataset.hidden = dy > 0 && pastFirstScreen && !bar.querySelector(':focus-visible') ? 'true' : 'false';
    lastY = y;
  }

  // 跨很长一段的链接落点也是开始阅读的位置，下一次手动滚动照常收放。
  function landed() {
    lastY = Math.max(0, window.scrollY);
    setState(lastY <= TOP ? 'full' : 'compact');
    bar.dataset.hidden = 'false';
  }
  bar.addEventListener('live:anchor-landed', landed);
  bar.addEventListener('focusin', landed);
  bar.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ' || bar.querySelector(':focus-visible')) landed();
  });
  window.addEventListener('hashchange', landed);
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });

  function loadBrandFont() {
    try {
      document.fonts?.load?.('900 20px SiteBrand')?.then(scheduleMeasure, () => {});
    } catch {}
  }
  bar.addEventListener('topbar:font', () => { scheduleMeasure(); loadBrandFont(); });
  window.addEventListener('resize', scheduleMeasure);
  if (document.fonts) {
    document.fonts.ready?.then?.(scheduleMeasure, () => {});
    document.fonts.addEventListener?.('loadingdone', scheduleMeasure);
    loadBrandFont();
  }
  measure();
  update();

  // 给截图自查用：#shot=compact&at=某个元素的 id，直接摆成“滑到那里、往上滑了一下”的样子。
  // 无头浏览器真滚动后截图会是空白，所以这里不滚，只把内容整体往上挪。
  const shot = new URLSearchParams(location.hash.slice(1));
  if (shot.get('style')) bar.dataset.style = shot.get('style');
  if (shot.get('shot') === 'compact') {
    const target = document.getElementById(shot.get('at') || '');
    const y = target ? target.getBoundingClientRect().top - 8 : 700;
    const main = document.querySelector('main');
    if (main) main.style.transform = `translateY(${-y}px)`;
    bar.dataset.state = 'compact';
    bar.dataset.hidden = 'false';
  } else window.addEventListener('pageshow', landed);
})();
