// 总览最后一节“我拍的风景”（content.js 里的 project-10）：底图是留空相框的画，
// 这里把我拍的 10 张照片按相框的位置叠上去。整节滑到附近才取小图，点一张才取清楚的大图。
// 图的地址都写成完整的字符串：组装和发布时会换成阿里云上带内容指纹的地址，别改成拼接。
(() => {
  const SECTION = 'project-10';
  // box：相框里照片那一格在底图上的位置，按底图宽高的百分比写 [左, 上, 宽, 高]；底图重出了要重量。
  // size：大图的宽高，竖拍的才写，横拍的都是 2048×1536。
  // at：照片放进相框时露哪一段。横拍的靠下对齐，底边印着的手机型号和日期整行露出来；竖拍的露中间那段。
  const photos = [
    {small: 'assets/风景照/01-小.webp', large: 'assets/风景照/01-大.webp', caption: '沿着石墙，抬头看树。', box: [8.31, 27.74, 15.79, 17.85]},
    {small: 'assets/风景照/02-小.webp', large: 'assets/风景照/02-大.webp', caption: '维港的灯，落在水里。', box: [25.78, 27.74, 15.25, 18.07]},
    {small: 'assets/风景照/03-小.webp', large: 'assets/风景照/03-大.webp', caption: '走进一整条红灯笼。', box: [42.94, 27.84, 14.95, 17.96], at: '50% 42%', size: [1542, 2048]},
    {small: 'assets/风景照/04-小.webp', large: 'assets/风景照/04-大.webp', caption: '傍晚，从高处看陆家嘴。', box: [59.75, 27.84, 15.19, 17.85]},
    {small: 'assets/风景照/05-小.webp', large: 'assets/风景照/05-大.webp', caption: '店屋、棕榈和远处的金顶。', box: [76.50, 27.84, 16.03, 17.85]},
    {small: 'assets/风景照/06-小.webp', large: 'assets/风景照/06-大.webp', caption: '海面把天空接了下来。', box: [5.20, 55.26, 17.46, 20.51]},
    {small: 'assets/风景照/07-小.webp', large: 'assets/风景照/07-大.webp', caption: '中庭里的金色星球。', box: [24.46, 55.26, 15.79, 20.51], at: '50% 45%', size: [1536, 2048]},
    {small: 'assets/风景照/08-小.webp', large: 'assets/风景照/08-大.webp', caption: '缆车穿过桥与层层屋顶。', box: [42.40, 55.15, 15.97, 20.72]},
    {small: 'assets/风景照/09-小.webp', large: 'assets/风景照/09-大.webp', caption: '天还没黑，河边已经亮灯。', box: [60.35, 55.26, 16.57, 20.51]},
    {small: 'assets/风景照/10-小.webp', large: 'assets/风景照/10-大.webp', caption: '湖岸边，海鸥从眼前飞过。', box: [78.53, 55.15, 17.28, 20.62]},
  ].map(photo => ({...photo, small: new URL(photo.small, document.baseURI).href, large: new URL(photo.large, document.baseURI).href}));

  // 一层照片，叠在底图上；interactive 为假时是“展开细节”左边那张图里的，只看不点。
  function layer(section, interactive) {
    const image = section.querySelector(':scope > img');
    const box = document.createElement('div');
    box.className = 'picture-overlay photo-wall';
    box.style.aspectRatio = `${image.getAttribute('width')}/${image.getAttribute('height')}`;
    photos.forEach((photo, index) => {
      const cell = document.createElement(interactive ? 'button' : 'div');
      cell.className = 'photo-wall-cell';
      const [left, top, width, height] = photo.box;
      Object.assign(cell.style, {left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`});
      const img = document.createElement('img');
      img.alt = photo.caption;
      img.decoding = 'async';
      if (photo.at) img.style.objectPosition = photo.at;
      img.addEventListener('load', () => cell.classList.add('is-loaded'), {once: true});
      cell.append(img);
      if (interactive) {
        cell.type = 'button';
        cell.setAttribute('aria-label', `${photo.caption}看大图`);
        cell.addEventListener('click', () => openView(index));
      } else {
        img.src = photo.small;
      }
      box.append(cell);
    });
    return box;
  }

  function mount(section) {
    const wall = layer(section, true);
    section.querySelector(':scope > img').after(wall);
    const fetchSmall = () => wall.querySelectorAll('img:not([src])').forEach((img, index) => { img.src = photos[index].small; });
    if (!('IntersectionObserver' in window)) return fetchSmall();
    const near = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { near.disconnect(); fetchSmall(); }
    }, {rootMargin: '350px 0px'});
    near.observe(section);
  }

  // “展开细节”左边放的是本节底图，也把照片叠上，免得只剩空相框。
  function dressShot(shot) {
    const layerFor = shot.querySelector(`.shot-layer[data-picture="${SECTION}"]`);
    if (layerFor && !layerFor.querySelector('.photo-wall')) layerFor.querySelector(':scope > img').after(layer(layerFor, false));
  }

  let view, viewImage, viewCaption, current = -1;
  function buildView() {
    view = document.createElement('dialog');
    view.className = 'photo-view';
    view.setAttribute('aria-label', '看大图');
    view.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure>'
      + '<button class="photo-view-step" type="button" data-step="-1" aria-label="上一张">‹</button>'
      + '<button class="photo-view-step" type="button" data-step="1" aria-label="下一张">›</button>'
      + '<button class="photo-view-close" type="button" aria-label="收起大图">收起 ×</button>';
    viewImage = view.querySelector('img');
    viewCaption = view.querySelector('figcaption');
    view.addEventListener('click', event => {
      const step = event.target.closest('[data-step]');
      if (step) show(current + Number(step.dataset.step));
      else if (event.target !== viewImage) view.close();
    });
    addEventListener('resize', () => { if (view.open) fit(); });
    view.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') show(current - 1);
      if (event.key === 'ArrowRight') show(current + 1);
    });
    document.body.append(view);
  }
  // 大图按窗口放到最大、不拉变形；四周留出翻张和收起的位置。
  function fit() {
    const [w, h] = photos[current].size || [2048, 1536];
    const scale = Math.min((innerWidth - 160) / w, (innerHeight - 112) / h, 1);
    viewImage.style.width = `${Math.round(w * scale)}px`;
    viewImage.style.height = `${Math.round(h * scale)}px`;
  }
  function show(index) {
    current = (index + photos.length) % photos.length;
    const photo = photos[current];
    // 先摆上已经取到的小图，清楚的大图到了再换上。
    viewImage.src = photo.small;
    viewImage.alt = photo.caption;
    viewCaption.textContent = photo.caption;
    view.classList.add('is-small');
    fit();
    const large = new Image();
    large.src = photo.large;
    large.decode().catch(() => {}).then(() => {
      if (photos[current] !== photo || !large.naturalWidth) return;
      viewImage.src = photo.large;
      view.classList.remove('is-small');
    });
  }
  function openView(index) {
    if (!view) buildView();
    show(index);
    if (!view.open) view.showModal();
  }

  const pictures = document.getElementById('pictures');
  const shot = document.querySelector('.detail-shot');
  if (!pictures) return;
  const ready = () => {
    const section = document.getElementById(SECTION);
    if (!section || section.querySelector('.photo-wall')) return !!section;
    mount(section);
    return true;
  };
  if (!ready()) {
    const wait = new MutationObserver(() => { if (ready()) wait.disconnect(); });
    wait.observe(pictures, {childList: true});
  }
  if (shot) new MutationObserver(() => dressShot(shot)).observe(shot, {childList: true});
})();
