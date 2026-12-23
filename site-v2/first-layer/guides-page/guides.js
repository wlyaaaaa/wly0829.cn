(() => {
  'use strict';
  const main = document.querySelector('.guide');
  const find = selector => main.querySelector(selector);
  const chapters = find('.chapters'), article = find('article');
  const filters = find('.filters'), mark = find('.mark');
  const initial = main.cloneNode(true), publicTitle = document.title;
  const publicSlug = main.dataset.slug;
  let pinned, frame, rendered, controller, timer;

  function highlight() {
    frame = null;
    const visible = [...chapters.querySelectorAll('a:not([hidden])')];
    const bottom = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
    const current = pinned || (bottom ? visible.at(-1) :
      visible.findLast(a => find(a.hash).getBoundingClientRect().top <= innerHeight * .4) || visible[0]);
    for (const a of visible) {
      if (a === current) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(highlight);
  }
  function release() { pinned = null; schedule(); }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', release);
  for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
    addEventListener(event, release, { passive: true });
  }
  chapters.addEventListener('click', event => {
    const a = event.target.closest('a');
    if (!a || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    pinned = a;
    highlight();
    // 私有手册保留选篇用的片段，点击章节不让它变成公开页地址。
    if (!selectedGuide()) history.pushState(null, '', a.hash);
    find(a.hash).scrollIntoView({ behavior: 'smooth' });
  });

  function filterBy(device) {
    for (const button of filters.children) button.setAttribute('aria-pressed', button.dataset.filter === device);
    for (const a of chapters.querySelectorAll('a')) {
      const section = find(a.hash);
      for (const row of section.querySelectorAll('[data-device]')) {
        row.hidden = device !== 'all' && !['both', device].includes(row.dataset.device);
      }
      a.hidden = section.hidden = !section.querySelector('.prose, .shortcut:not([hidden])');
      a.removeAttribute('aria-current');
    }
    release();
  }
  filters.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (/^#part-\d+$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    filterBy(button.dataset.filter);
  });
  schedule();

  const official = /(^|\.)wly0829\.cn$/i.test(location.hostname);
  const lanPort = Number(document.querySelector('meta[name="wly-lan-live-port"]')?.content);
  const lan = !official && location.protocol === 'http:' && location.port === '8829' && lanPort >= 1024 && lanPort <= 65535;
  const publicView = () => window.LiveView?.isPublic() ||
    (!official && /(?:^|;\s*)wly-preview-view=public(?:;|$)/.test(document.cookie)) ||
    new URLSearchParams(location.search).has('fixture');
  function deviceToken() {
    try {
      const key = localStorage.getItem('wly-cockpit-device');
      return /^[A-Za-z0-9_-]{43}$/.test(key || '') ? key : '';
    } catch { return ''; }
  }
  function selectedGuide() { return /^#guide=([a-z0-9-]+)$/.exec(location.hash)?.[1]; }
  function dropSelection() {
    if (location.hash.startsWith('#guide=')) {
      history.replaceState(null, '', location.pathname + location.search);
      scrollTo(0, 0);
    }
  }

  function showPublic(keepSelection = false) {
    if (!keepSelection) dropSelection();
    if (rendered) {
      const filter = main.dataset.slug === publicSlug ? find('[aria-pressed="true"]').dataset.filter : 'all';
      main.dataset.slug = publicSlug;
      main.dataset.level = initial.dataset.level;
      document.title = publicTitle;
      for (const name of ['h1', '.mark', '.summary', '.chapters', 'article', 'aside']) {
        const source = initial.querySelector(name);
        find(name).replaceChildren(...source.cloneNode(true).childNodes);
        find(name).hidden = source.hidden;
      }
      filters.hidden = initial.querySelector('.filters').hidden;
      rendered = null;
      filterBy(filter);
    }
    window.LiveView?.shown('public');
  }

  const labels = { A: '仅本人', B: '正文隐藏', C: '已改写' };
  const deviceNames = { desktop: '台式机', laptop: '笔记本', both: '双机' };
  function showOwner({ slug, title, visibility, updated_at, toc_html, body_html, public_diff_note, devices: keys },
                     { version, catalog }) {
    const id = version + ':' + slug;
    if (rendered === id) return;
    const switched = main.dataset.slug !== slug, first = !rendered;
    const filter = switched ? 'all' : find('[aria-pressed="true"]').dataset.filter;
    rendered = id;
    main.dataset.slug = slug;
    main.dataset.level = visibility;
    document.title = title + ' · 手册';
    find('h1').textContent = title;
    find('.summary').textContent = '';
    mark.replaceChildren();
    if (visibility !== 'D') {
      const badge = document.createElement('span'), note = document.createElement('span');
      badge.textContent = '本人版';
      note.textContent = visibility === 'C' ? public_diff_note || '标注处已对外改写' :
        visibility === 'B' ? '访客看不到正文' : '仅本人可见';
      mark.append(badge, note);
    }
    find('.visibility').textContent = { A: '仅本人可见', B: '正文仅本人可见', C: '部分内容已对外改写', D: '全部公开' }[visibility];
    find('time').textContent = updated_at;
    const names = find('.devices');
    names.textContent = keys.map(key => deviceNames[key]).join(' · ');
    names.parentElement.hidden = !keys.length;
    const links = new Map([...initial.querySelectorAll('.guides a')].map(a => [a.dataset.slug, a.cloneNode(true)]));
    for (const row of catalog) {
      const link = document.createElement('a'), caption = document.createElement('span');
      link.dataset.slug = row.slug;
      link.href = row.href;
      caption.textContent = row.title;
      link.append(caption);
      if (labels[row.visibility]) {
        const badge = document.createElement('small');
        badge.className = 'badge ' + row.visibility;
        badge.textContent = labels[row.visibility];
        link.append(badge);
      }
      links.set(row.slug, link);
    }
    for (const a of links.values()) {
      if (a.dataset.slug === slug) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    find('.guides').replaceChildren(...links.values());
    chapters.innerHTML = toc_html;
    article.innerHTML = body_html;
    filters.hidden = !article.querySelector('.shortcut');
    filterBy(filter);
    if (switched) scrollTo(0, 0);
    else if (first && /^#part-\d+$/.test(location.hash)) find(location.hash)?.scrollIntoView();
    window.LiveView?.owner({ kind: 'owner' });
    window.LiveView?.shown('owner');
  }

  function cancel() {
    clearTimeout(timer);
    controller?.abort();
    controller = null;
  }
  function clear() { cancel(); showPublic(); }
  async function read() {
    cancel();
    const token = deviceToken();
    if (publicView() || !navigator.onLine || (!token && !lan)) return showPublic();
    if (document.hidden) return showPublic(true);
    const request = controller = new AbortController();
    const base = official ? 'https://mcp.wly0829.cn/computer-access/live/v1/' :
      !token && lan ? 'http://' + location.hostname + ':' + lanPort + '/__live/' : '/__live/';
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8000)]);
    async function get(path) {
      const response = await fetch(base + 'guides/' + path, {
        signal, cache: 'no-store', credentials: official || !token ? 'omit' : 'same-origin',
        headers: token ? { 'X-Cockpit-Device': token } : {}
      });
      if (!response.ok) {
        if (path === 'catalog' && response.status === 404 && controller === request) {
          window.LiveView?.owner({ device: 'invalid' });
        }
        throw new Error('无法读取手册');
      }
      const data = await response.json();
      if (controller !== request || publicView() || token !== deviceToken() ||
          data.schema !== 'wly.owner-guides.v1' || !/^G-[a-f0-9]{12}$/.test(data.version)) {
        throw new Error('手册版本或设备已变更');
      }
      return data;
    }
    try {
      const index = await get('catalog');
      const selected = selectedGuide();
      const privateRow = index.catalog.find(row => row.slug === selected && row.visibility === 'A');
      if (!privateRow) dropSelection();
      const slug = privateRow?.slug || publicSlug;
      const row = index.catalog.find(row => row.slug === slug);
      if (!row) return showPublic();
      if (rendered === index.version + ':' + slug) return;
      const result = await get('item/' + encodeURIComponent(slug) + '?version=' + index.version);
      if (result.version !== index.version || result.item.slug !== slug || result.item.visibility !== row.visibility) {
        throw new Error('正文与目录不匹配');
      }
      showOwner(result.item, index);
    } catch {
      if (controller === request) showPublic();
    } finally {
      if (controller === request) timer = setTimeout(read, 15000);
    }
  }

  document.addEventListener('click', event => {
    if (event.target.closest('#wly-preview-view') && publicView()) clear();
  });
  document.addEventListener('visibilitychange', read);
  addEventListener('hashchange', () => {
    release();
    if (selectedGuide() || main.dataset.slug !== publicSlug) read();
  });
  addEventListener('storage', event => {
    if (event.key === 'wly-cockpit-device' || event.key === null) { clear(); read(); }
  });
  addEventListener('offline', clear);
  addEventListener('online', read);
  addEventListener('pagehide', () => { cancel(); showPublic(true); });
  addEventListener('pageshow', event => { if (event.persisted) read(); });
  read();
})();
