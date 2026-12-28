function showImage(image, url, failed = null, retrying) {
  image.onerror = () => {
    image.onerror = failed;
    retrying?.();
    image.src = url + '?retry=1';
  };
  image.src = url;
}

let styleReady;
function loadStyle() {
  return styleReady ||= new Promise((resolve, reject) => {
    const style = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/live/project/interface.css' });
    style.onload = resolve;
    style.onerror = () => { style.remove(); styleReady = null; reject(new Error('interface.css')); };
    document.head.append(style);
  });
}

function imageView(shots, artifact = false) {
  const dialog = document.createElement('dialog');
  dialog.className = 'pj-interface-view';
  dialog.setAttribute('aria-label', artifact ? '成品大图' : '界面大图');
  dialog.innerHTML = `
      <p class="pj-interface-status" role="status" hidden></p>
      <figure><img decoding="async" alt="" hidden></figure>
      <p class="pj-interface-caption"></p>
      <p class="pj-interface-scroll" hidden>滚动看整张图 ↓</p>
      <form class="pj-interface-controls" method="dialog">
        ${artifact ? '<button type="button" class="btn btn--sm pj-interface-original" hidden>看原图</button>' : `
          <button type="button" class="btn btn--sm">上一张</button>
          <button type="button" class="btn btn--sm">下一张</button>
          <a class="btn btn--sm pj-interface-original" target="_blank" rel="noopener" hidden>看原图</a>`}
        <button type="submit" class="btn btn--sm" autofocus>关闭</button>
      </form>`;

  const [previous, next] = dialog.querySelectorAll('button');
  const frame = dialog.querySelector('figure');
  const full = frame.querySelector('img'), caption = dialog.querySelector('.pj-interface-caption');
  const status = dialog.querySelector('.pj-interface-status'), hint = dialog.querySelector('.pj-interface-scroll');
  const originalLink = dialog.querySelector('.pj-interface-original');
  let selected = 0;
  function showReady() {
    const scrollable = shots[selected][3] || full.naturalHeight >= 3 * full.naturalWidth;
    dialog.style.setProperty('--pj-interface-image-width', full.naturalWidth + 'px');
    frame.classList.toggle('is-scrollable', scrollable);
    if (scrollable) frame.tabIndex = 0;
    else frame.removeAttribute('tabindex');
    status.hidden = true;
    full.hidden = false;
    frame.scrollTop = 0;
    if (artifact) {
      const { width, height } = full.getBoundingClientRect();
      originalLink.hidden = width >= full.naturalWidth && height >= full.naturalHeight;
    } else {
      originalLink.href = full.currentSrc || full.src;
      originalLink.hidden = full.naturalWidth <= frame.clientWidth || !scrollable && !matchMedia('(max-width: 1100px)').matches;
    }
    hint.hidden = !scrollable || frame.scrollHeight <= frame.clientHeight;
  }
  full.addEventListener('load', showReady);
  function imageFailed() { status.innerHTML = window.LiveUI.waitMissingHtml(null, '', true); }
  function show(index) {
    const [, original, label] = shots[index];
    selected = index;
    full.hidden = hint.hidden = true;
    originalLink.hidden = true;
    frame.classList.remove('is-scrollable');
    frame.removeAttribute('tabindex');
    status.hidden = false;
    status.innerHTML = window.ProjectAdditions.readingHtml();
    full.removeAttribute('src');
    showImage(full, original, imageFailed, () => { status.innerHTML = window.ProjectAdditions.readingHtml(window.LiveUI.againWord); });
    full.alt = label;
    caption.textContent = label;
    if (!artifact) {
      previous.disabled = index === 0;
      previous.title = previous.disabled ? '已是第一张，不能再往前翻' : '';
      next.disabled = index === shots.length - 1;
      next.title = next.disabled ? '已是最后一张，不能再往后翻' : '';
    }
  }
  if (artifact) {
    originalLink.onclick = () => {
      frame.classList.add('is-original');
      frame.tabIndex = 0;
      frame.focus();
      originalLink.hidden = true;
    };
  } else {
    previous.onclick = () => show(selected - 1);
    next.onclick = () => show(selected + 1);
  }
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  return { dialog, show };
}

export async function openArtifactImage(trigger) {
  await loadStyle();
  if (!trigger.isConnected) return;
  const { dialog, show } = imageView([[null, trigger.dataset.artifactImage, trigger.dataset.imageLabel]], true);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  show(0);
  dialog.showModal();
}

export async function mountInterface(id, host, words = html => html, { embedded = false, framed = !embedded, note = '', pageSize, foldRest = false, foldLabel = '', headingIcon, figureHosts } = {}) {
  const unavailable = () => {
    const note = Object.assign(document.createElement('p'), { className: 'pj-note' });
    note.innerHTML = window.LiveUI.waitMissingHtml(null, '', true);
    if (embedded) host.append(note);
    else host.after(note);
  };
  const manifest = await fetch('/live/project/interface-data.json').then(r => r.ok ? r.json() : null).catch(() => null);
  if (!manifest) return unavailable();
  const shots = manifest[id];
  if (!shots?.length) return;
  try { await loadStyle(); } catch { return unavailable(); }

  const { esc } = window.LiveUI;
  foldRest = foldRest && shots.length > 1;
  const section = document.createElement('section');
  section.className = framed ? 'pj-interface pj-card glass' : 'pj-interface pj-interface--embedded';
  if (foldRest) section.classList.add('b2-gallery');
  const moreLabel = foldRest ? `另 ${shots.length - 1} 张${foldLabel ? '：' + foldLabel : ''}` : '';
  if (!embedded) section.setAttribute('aria-labelledby', 'pj-interface-title');
  section.innerHTML = `
    ${embedded ? '' : headingIcon
      ? `<div class="eq-gallery-head"><h2 id="pj-interface-title">${headingIcon}界面</h2><span>点图看大图</span></div>`
      : '<h2 id="pj-interface-title">界面</h2><p>点图看大图</p>'}
    <div class="pj-interface-grid${foldRest ? ' pj-interface-main' : ''}"></div>
    ${foldRest ? `<button type="button" class="more" aria-controls="aicli-interface-rest">${esc(moreLabel)} <span class="more__chev">›</span></button>
      <div class="fold" id="aicli-interface-rest"><div><div class="pj-interface-rest"></div></div></div>` : ''}
    ${pageSize && shots.length > pageSize ? `<nav class="pj-interface-pages" aria-label="截图分页">
      <button type="button" class="more" data-page-step="-1">‹ 上一页</button>
      <span aria-live="polite"></span>
      <button type="button" class="more" data-page-step="1">下一页 ›</button>
    </nav>` : ''}
    ${note ? `<p class="pj-interface-note">${esc(note)}</p>` : ''}`;
  const { dialog, show } = imageView(shots);
  section.append(dialog);

  const thumbVariants = new WeakMap();
  const thumbSizes = new ResizeObserver(entries => {
    for (const { target, contentRect: { width, height } } of entries) {
      if (!width || !height) continue;
      const variants = thumbVariants.get(target);
      const limit = 2 * window.devicePixelRatio;
      const fit = getComputedStyle(target).objectFit === 'contain' ? Math.max : Math.min;
      const [pixels, , url] = variants.find(([w, h]) => fit(w / width, h / height) >= limit) || variants.at(-1);
      if (pixels <= Number(target.dataset.thumbWidth || 0)) continue;
      target.dataset.thumbWidth = pixels;
      showImage(target, url);
    }
  });
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      const thumb = target.querySelector('img');
      if (isIntersecting) thumbSizes.observe(thumb, { box: 'device-pixel-content-box' });
      else thumbSizes.unobserve(thumb);
    }
  }, { rootMargin: '0px 0px 160px' });
  const grid = section.querySelector('.pj-interface-grid');
  const pager = section.querySelector('.pj-interface-pages');
  const size = pager ? pageSize : shots.length;
  const pages = Math.ceil(shots.length / size);
  let galleryPage = 0;
  const movedFigures = figureHosts && new WeakMap();
  function drawRange(target, start, end) {
    const moved = movedFigures && (movedFigures.get(target) || []);
    if (moved) {
      for (const figure of moved) figure.remove();
      moved.length = 0;
      movedFigures.set(target, moved);
    }
    target.innerHTML = shots.slice(start, end).map(([variants, , label, , short = label]) => {
      const [w, h] = variants.at(-1);
      return `
      <figure>
        <button type="button" class="pj-interface-thumb" aria-haspopup="dialog" aria-label="看大图：${esc(label)}">
          <img width="${w}" height="${h}" decoding="async" alt=""><span class="pj-interface-zoom" aria-hidden="true"></span>
        </button>
        <figcaption>${words(esc(embedded ? short : label))}</figcaption>
      </figure>`;
    }).join('');
    target.querySelectorAll('.pj-interface-thumb').forEach((button, offset) => {
      const index = start + offset, thumb = button.querySelector('img');
      thumbVariants.set(thumb, shots[index][0]);
      observer.observe(button);
      button.onclick = () => { show(index); dialog.showModal(); };
      const figureHost = figureHosts?.[target === grid ? offset : index];
      if (figureHost) {
        const figure = button.parentElement;
        figureHost.append(figure);
        moved.push(figure);
      }
    });
  }
  function draw() {
    const start = galleryPage * size;
    observer.disconnect();
    thumbSizes.disconnect();
    drawRange(grid, start, start + size);
    if (pager) {
      pager.querySelector('span').textContent = `${galleryPage + 1} / ${pages} · 共 ${shots.length} 张`;
      pager.firstElementChild.disabled = galleryPage === 0;
      pager.firstElementChild.title = pager.firstElementChild.disabled ? '已是第一页，不能再往前翻' : '';
      pager.lastElementChild.disabled = galleryPage === pages - 1;
      pager.lastElementChild.title = pager.lastElementChild.disabled ? '已到末页，不能再往后翻' : '';
    }
  }
  if (pager) pager.onclick = e => {
    const button = e.target.closest('[data-page-step]');
    if (!button) return;
    galleryPage += Number(button.dataset.pageStep);
    draw();
    if (e.detail === 0) grid.querySelector('.pj-interface-thumb')?.focus();
  };
  if (embedded) host.append(section);
  else host.after(section);
  if (!foldRest) { draw(); return; }
  drawRange(grid, 0, 1);
  const more = section.querySelector(':scope > .more'), rest = section.querySelector('.fold');
  const restGrid = rest.querySelector('.pj-interface-rest');
  window.LiveUI.fold(more, rest, () => drawRange(restGrid, 1, shots.length));
  more.addEventListener('click', () => {
    const open = more.getAttribute('aria-expanded') === 'true';
    movedFigures?.get(restGrid)?.forEach(figure => { figure.hidden = !open; });
    more.firstChild.textContent = open ? '收起 ' : `${moreLabel} `;
  });
}
