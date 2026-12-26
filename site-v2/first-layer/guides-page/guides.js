(() => {
  'use strict';
  const main = document.querySelector('.guide');
  const find = selector => main.querySelector(selector);
  const chapters = find('.chapters'), article = find('.guide-body'), aside = find('.workspace > aside');
  const eyebrow = find('.eyebrow'), lockNote = find('.lock-note');
  const filters = find('.filters'), mark = find('.mark');
  const initial = main.cloneNode(true), publicTitle = document.title;
  const publicSlug = main.dataset.slug;
  const interactive = () => article.dataset.slug === publicSlug && window.GuideInteraction;
  const cleanup = [];
  function unmount() {
    while (cleanup.length) cleanup.pop()();
    pinned = null;
  }
  function oldShortcut() {
    if (publicSlug !== 'command-my-ai' || !/^#part-0[1-6]$/.test(location.hash) ||
        document.getElementById(location.hash.slice(1))) return false;
    location.replace('/guides/shortcuts/' + location.hash);
    return true;
  }
  if (oldShortcut()) return;
  let pinned, frame, rendered, controller, timer;
  const selection = () => /^#guide=([a-z0-9-]+)(?:&part=([a-z0-9][a-z0-9-]{0,63}))?$/.exec(location.hash);
  const selectedGuide = () => selection()?.[1];
  const escapeAttr = id => typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(id) : id.replace(/["\\]/g, '\\$&');
  const target = hash => {
    const id = hash.split('&part=').at(-1).replace(/^#/, '');
    return id ? article.querySelector('[id="' + escapeAttr(id) + '"]') : null;
  };
  // 以同一入口解析普通锚点与带册名的章节链接，只展开要看的明细。
  function revealPart(hash) {
    const item = target(hash);
    if (!item) return;
    if (interactive()) {
      for (let node = item; node !== article; node = node.parentElement) {
        if (node.matches('details')) node.open = true;
      }
      if (item.closest('section[hidden]')?.querySelector('.shortcut')) filterBy('all');
    }
    if (article.dataset.slug !== 'command-my-ai') return;
    const details = item.closest('details');
    if (details) details.open = true;
    for (const old of article.querySelectorAll('.located')) old.classList.remove('located');
    if (item.matches('.metric, .slash tr')) item.classList.add('located');
    for (const a of article.querySelectorAll('.command-index a')) {
      if (a.hash === '#' + item.id) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
  }
  function publicPart() {
    return (publicSlug === 'command-my-ai' || window.GuideInteraction) && selectedGuide() === publicSlug && !!selection()[2];
  }
  function locate() {
    if (!location.hash || (selectedGuide() && selectedGuide() !== main.dataset.slug)) return;
    if (selectedGuide() && !selection()[2]) return scrollTo(0, 0);
    revealPart(location.hash);
    target(location.hash)?.scrollIntoView();
  }
  function go(_number, id) {
    const hash = '#' + id;
    revealPart(hash);
    const item = target(hash);
    if (!item) return;
    if (location.hash !== hash) history.pushState(null, '', hash);
    pinned = [...chapters.querySelectorAll('a')].find(a => a.hash === '#' + item.closest('section[id]')?.id);
    highlight();
    item.scrollIntoView({behavior: 'smooth'});
  }

  function highlight() {
    frame = null;
    const visible = [...chapters.querySelectorAll('a:not([hidden])')];
    const bottom = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
    const atStart = !scrollY && article.dataset.slug === 'command-my-ai';
    const current = pinned || (atStart ? visible[0] : bottom ? visible.at(-1) :
      visible.findLast(a => target(a.hash)?.getBoundingClientRect().top <= innerHeight * .4) || visible[0]);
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
    history.pushState(null, '', a.hash);
    target(a.hash)?.scrollIntoView({ behavior: 'smooth' });
  });

  function filterBy(device) {
    for (const button of filters.children) button.setAttribute('aria-pressed', button.dataset.filter === device);
    for (const a of chapters.querySelectorAll('a')) {
      const section = target(a.hash);
      if (!section || !section.querySelector('.shortcut')) continue;
      for (const row of section.querySelectorAll('[data-device]')) {
        row.hidden = device !== 'all' && !['both', device].includes(row.dataset.device);
      }
      a.hidden = section.hidden = !section.querySelector('.shortcut:not([hidden]), :scope > :not(h2, ul, .rewrite, [data-demo])');
      a.removeAttribute('aria-current');
    }
    if (interactive() && !filters.hidden) article.dispatchEvent(new CustomEvent('guide-filter', { detail: device }));
    release();
  }
  filters.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search +
      (selectedGuide() ? '#guide=' + selectedGuide() : ''));
    filterBy(button.dataset.filter);
  });
  function selectLane(swim, selected) {
    for (const chip of swim.querySelectorAll('[aria-controls]')) {
      chip.setAttribute('aria-pressed', chip === selected);
      swim.querySelector('#' + chip.getAttribute('aria-controls')).setAttribute('aria-hidden', chip !== selected);
    }
  }
  // 读静态表格生成检查器；跨手册切换替换正文时，事件仍只绑定一次。
  article.addEventListener('click', event => {
    if (article.dataset.slug !== 'command-my-ai') return;
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      revealPart(link.hash);
      if (link.matches('.reading .source')) {
        const origin = article.querySelector('.matrix [aria-pressed=true]');
        const from = location.href;
        article.querySelector('.back-to-grid')?.remove();
        const back = document.createElement('button');
        back.type = 'button';
        back.className = 'back-to-grid';
        back.textContent = '↑ 返回选中的格子';
        back.onclick = () => {
          back.remove();
          history.replaceState(null, '', from);
          origin.focus({ preventScroll: true });
          origin.scrollIntoView({ block: 'center', inline: 'nearest' });
        };
        target(link.hash).after(back);
      }
      return;
    }
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[data-demo], [data-fault]')) {
      for (const chip of button.closest('.groups').querySelectorAll('button')) {
        chip.setAttribute('aria-pressed', chip === button);
      }
      if (button.hasAttribute('data-demo')) {
        const svg = button.closest('.demo').querySelector('svg');
        svg.setAttribute('class', button.dataset.demo);
      } else {
        const group = button.dataset.fault;
        for (const tr of button.closest('.failover-board').querySelectorAll('[data-kind]')) {
          tr.hidden = group !== 'all' && tr.dataset.kind !== group;
        }
      }
      return;
    }
    const swim = button.closest('.swim');
    if (swim && button.hasAttribute('aria-controls')) return selectLane(swim, button);
    const roster = button.closest('.roster');
    if (!roster) return;
    const grid = roster.querySelector('.matrix');
    const headers = [...grid.querySelectorAll('[data-column]')];
    const cell = button.closest('td, th');
    const row = cell?.closest('tbody tr');
    const column = cell?.matches('td') ? headers[cell.cellIndex - 1] : button.closest('[data-column]');
    const reading = roster.querySelector('.reading');
    const reset = !cell || button.getAttribute('aria-pressed') === 'true';
    if (button.hasAttribute('data-group')) {
      const group = button.dataset.group;
      for (const chip of roster.querySelectorAll('[data-group]')) {
        chip.setAttribute('aria-pressed', chip === button);
      }
      for (const tr of grid.tBodies[0].rows) tr.hidden = group !== '0' && tr.dataset.category !== group;
    }
    if (button.hasAttribute('data-clear')) grid.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    article.querySelector('.back-to-grid')?.remove();
    for (const old of grid.querySelectorAll('.picked')) old.classList.remove('picked');
    for (const old of grid.querySelectorAll('[aria-pressed="true"]')) old.setAttribute('aria-pressed', 'false');
    reading.replaceChildren();
    reading.hidden = roster.querySelector('[data-clear]').hidden = reset;
    roster.querySelector('.hint').hidden = !reset;
    if (reset) return;

    const rows = [...grid.tBodies[0].rows].filter(tr => !tr.hidden);
    button.setAttribute('aria-pressed', 'true');
    if (row) row.classList.add('picked');
    if (column) {
      column.parentElement.classList.add('picked');
      for (const tr of rows) tr.cells[headers.indexOf(column) + 1].classList.add('picked');
    }
    const title = document.createElement('h4');
    title.textContent = [row?.cells[0].textContent, column?.textContent].filter(Boolean).join('　/　');
    if (column && column.dataset.level) {
      title.textContent += row ? '　' + [...button.children].map(b => b.textContent).join(' · ') :
        '　默认 ' + column.dataset.level;
    }
    reading.append(title);
    function field(label, text) {
      const item = document.createElement('p');
      const heading = document.createElement('b');
      heading.textContent = label;
      item.append(heading, text);
      reading.append(item);
      return heading;
    }
    const names = { main: '主接', alt: '协同后备', ban: '明确禁区' };
    function proof(label, id) {
      const metric = target('#' + id);
      const sentences = metric.textContent.match(/[^。]+。?/g);
      const score = metric.querySelector('b')?.textContent;
      const last = sentences.findIndex(line => line.includes(score));
      const heading = field(label, sentences.slice(0, Math.max(last + 1, 2)).join(''));
      const link = document.createElement('a');
      link.className = 'source';
      link.href = '#' + id;
      link.textContent = '看完整依据 →';
      heading.append(link);
    }
    if (column?.dataset.column === 'U') {
      if (row) {
        field(button.textContent || '这一段 AI 自理', button.dataset.reason || row.dataset.result);
        if (button.dataset.reason) field('交付标准', row.dataset.result);
      } else {
        const active = [], direct = [];
        for (const tr of rows) {
          const action = tr.cells[1].textContent;
          (action ? active : direct).push(tr.cells[0].textContent + (action ? '（' + action + '）' : ''));
        }
        field('本人出手 ' + active.length + ' 类', active.join('；') || '无');
        field('AI 自理 ' + direct.length + ' 类', direct.join('；') || '无');
      }
      field('明确边界', column.dataset.limit);
    } else if (row && column) {
      const badges = [...button.children].map(b => names[b.className] + ' ' + b.textContent);
      if (button.dataset.backup) badges.push('固定后备 ' + button.dataset.backup);
      field(button.querySelector('.ban') ? '为何不选' : '为何选它', badges.join(' · ') + '　' + button.dataset.reason);
      field('何时换人', row.dataset.change);
      if (button.dataset.fact) proof('实测依据', button.dataset.fact);
      field('不可用后备', row.dataset.fallback);
    } else if (row) {
      const leads = headers.flatMap((head, i) => {
        const level = row.cells[i + 1].querySelector('.main');
        return level ? [head.textContent + ' ' + level.textContent] : [];
      });
      field('主接与档位', leads.join('、'));
      field('本人动作', row.cells[1].textContent || '通常由 AI 自理');
      field('升级与切换', row.dataset.change);
      field('不可用后备', row.dataset.fallback);
      field('交付标准', row.dataset.result);
    } else {
      const index = headers.indexOf(column) + 1;
      for (const kind of ['main', 'alt', 'ban']) {
        const list = rows.flatMap(tr => {
          const level = tr.cells[index].querySelector('.' + kind)?.textContent ||
            (kind === 'alt' && tr.cells[index].querySelector('button')?.dataset.backup);
          return level ? [tr.cells[0].textContent + ' ' + level] : [];
        });
        field(names[kind] + ' ' + list.length + ' 类', list.join('、') || '当前分类未列');
      }
      field('型号边界', column.dataset.limit);
      proof('实测拐点', column.dataset.fact);
    }
    // 大屏让说明完整入镜；窄屏保留被点的格子，避免滚出视野。
    const tray = reading.closest('.inspector').getBoundingClientRect();
    const room = button.getBoundingClientRect().top - 108;
    if (tray.bottom > innerHeight && room > 0) {
      scrollBy({ top: Math.min(room, tray.bottom - innerHeight + 16), behavior: 'smooth' });
    }
  });
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 局域网预览可能没有剪贴板接口 */ }
    const area = document.createElement('textarea');
    area.readOnly = true;
    area.value = text;
    area.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none';
    document.body.append(area);
    try { area.select(); return document.execCommand('copy'); }
    catch { return false; }
    finally { area.remove(); }
  }

  function sectionText(block, heading) {
    if (block.dataset.copyText) return block.dataset.copyText;
    if (interactive()) {
      const rows = block.querySelectorAll('.shortcut:not([hidden])');
      if (rows.length) return [...rows].map(row => [
        [...row.querySelectorAll('.keys kbd')].map(key => key.textContent).join(' / '),
        row.children[1].textContent, row.querySelector('small').textContent
      ].join('　')).join('\n');
      // 只在副本里展开折叠正文。剧情等有自定复制范围的章节优先读上面的文字稿。
      const copy = block.cloneNode(true);
      for (const el of copy.querySelectorAll('h2, [data-demo], .copy-section, [hidden], img, svg')) el.remove();
      for (const detail of copy.querySelectorAll('details')) detail.open = true;
      copy.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none';
      article.append(copy);
      const text = copy.innerText.trim();
      copy.remove();
      return text;
    }
    block.classList.add('copy-reading');
    const text = block.innerText.trim().replace(heading ? heading.innerText.trim() : '', '').trim();
    block.classList.remove('copy-reading');
    return text;
  }
  function enhanceArticle(owner = false) {
    if (interactive()) window.GuideInteraction(article, { owner, go, onCleanup: fn => cleanup.push(fn) });
    revealPart(location.hash);
    // 本册最长目录项为 11 字，留出编号与左右内边距；换册时恢复外壳默认字号。
    chapters.style.fontSize = article.dataset.slug === 'command-my-ai' ? 'clamp(13px, .9vw, 17px)' : '';
    const swim = article.querySelector('#collaboration-live .swim');
    if (swim) {
      selectLane(swim, swim.querySelector('[aria-pressed=true]'));
      swim.querySelector('.groups').hidden = false;
    }
    for (const block of article.querySelectorAll('section, [data-copy-section]')) {
      if (interactive() && block.closest('[data-demo]')) continue;
      const heading = block.querySelector('h1,h2,h3,h4,h5,h6');
      const titled = heading?.closest('section, [data-copy-section]') === block;
      if (!titled && !block.hasAttribute('data-copy-section')) continue;
      const button = document.createElement('button');
      button.className = 'copy-section';
      button.type = 'button';
      button.textContent = '复制给 AI';
      button.setAttribute('aria-live', 'polite');
      const title = titled ? [...heading.childNodes].filter(el => !el.matches?.('.number, [data-demo]'))
        .map(el => el.textContent).join('').trim() : block.dataset.copySection || block.getAttribute('aria-label') || '本节';
      if (titled) heading.append(button);
      else block.prepend(button);
      button.onclick = async () => {
        const devices = aside.querySelector('.devices').textContent || '不限设备';
        const name = article.dataset.slug === 'command-my-ai' ? 'AI 协作（/guides/）' : find('h1').textContent;
        const header = '手册：《' + name + '》｜适用：' + devices +
          '｜核对：' + eyebrow.querySelector('time').textContent + '｜章节：' + title;
        const text = sectionText(block, titled && heading);
        button.textContent = await copyText(header + '\n\n' + text) ? '已复制' : '复制失败';
        setTimeout(() => { button.textContent = '复制给 AI'; }, 1600);
      };
    }
  }
  const menu = find('.switcher');
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
  });
  enhanceArticle();
  if (interactive() && !filters.hidden) filterBy('all');
  if (publicPart() || (interactive() && location.hash)) requestAnimationFrame(locate);
  schedule();

  const official = /(^|\.)wly0829\.cn$/i.test(location.hostname);
  const local = !official && (location.hostname === '127.0.0.1' || location.hostname === 'localhost');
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
  function dropSelection() {
    if (location.hash.startsWith('#guide=') && !publicPart()) {
      history.replaceState(null, '', location.pathname + location.search);
      scrollTo(0, 0);
    }
  }

  function showPublic(keepSelection = false) {
    lockNote.textContent = '';
    mark.removeAttribute('data-diff');
    if (!keepSelection) dropSelection();
    if (rendered) {
      unmount();
      const filter = main.dataset.slug === publicSlug ? filters.querySelector('[aria-pressed="true"]').dataset.filter : 'all';
      Object.assign(main.dataset, initial.dataset);
      article.dataset.slug = publicSlug;
      document.title = publicTitle;
      menu.open = false;
      for (const name of ['h1', '.mark', '.summary', '.chapters', '.guide-body', '.workspace > aside',
                          '.switcher .guides', '.level', '.eyebrow > .temporary', '.eyebrow time', '.applies', '.guide > .temporary-note']) {
        const source = initial.querySelector(name);
        find(name).replaceChildren(...source.cloneNode(true).childNodes);
        find(name).hidden = source.hidden;
      }
      filters.hidden = initial.querySelector('.filters').hidden;
      rendered = null;
      enhanceArticle();
      filterBy(filter);
      if (interactive() && location.hash) locate();
    }
    window.LiveView?.shown('public');
  }

  const labels = { A: '仅本人', B: '正文隐藏', C: '已改写' };
  const deviceNames = { desktop: '台式机', laptop: '笔记本', both: '双机' };
  function showOwner({ slug, title, visibility, updated_at, toc_html, body_html, public_diff_note, devices: keys,
                       layout = 'standard', temporary, temporary_note, done_when }, id) {
    unmount();
    const switched = main.dataset.slug !== slug;
    const filter = switched ? 'all' : filters.querySelector('[aria-pressed="true"]').dataset.filter;
    rendered = id;
    Object.assign(main.dataset, { slug, level: visibility, layout });
    article.dataset.slug = slug;
    lockNote.textContent = '';
    menu.open = false;
    document.title = title + ' · 手册';
    find('h1').textContent = title;
    find('.summary').textContent = '';
    mark.replaceChildren();
    mark.toggleAttribute('data-diff', visibility === 'C' && !!public_diff_note);
    if (visibility !== 'D') {
      const badge = document.createElement('span'), note = document.createElement('span');
      badge.textContent = '本人版';
      note.textContent = visibility === 'C' ? public_diff_note || '标注处已对外改写' :
        visibility === 'B' ? '访客看不到正文' : '仅本人可见';
      mark.append(badge, note);
    }
    aside.querySelector('.visibility').textContent = { A: '仅本人可见', B: '正文仅本人可见', C: '部分内容已对外改写', D: '全部公开' }[visibility];
    find('.level').textContent = visibility + ' 档 · ' + ({ A: '仅本人', B: '正文仅本人可见', C: '部分改写', D: '全部公开' })[visibility];
    eyebrow.querySelector('time').textContent = aside.querySelector('time').textContent = updated_at;
    find('.eyebrow > .temporary').hidden = aside.querySelector('.temporary').hidden = !temporary;
    find('.guide > .temporary-note').textContent = temporary ? temporary_note || done_when || '' : '';
    const names = aside.querySelector('.devices');
    names.textContent = keys.map(key => deviceNames[key] || key).join(' · ');
    find('.applies').textContent = names.textContent;
    find('.applies').hidden = !keys.length;
    names.parentElement.hidden = !keys.length;
    // 公开图的最终地址由全站构建写入 HTML，D 档原样复用，不能用组装前的地址覆盖。
    chapters.innerHTML = visibility === 'D' ? initial.querySelector('.chapters').innerHTML : toc_html;
    article.innerHTML = visibility === 'D' ? initial.querySelector('.guide-body').innerHTML : body_html;
    if (visibility === 'A') {
      for (const a of main.querySelectorAll('.chapters a[href^="#"], .guide-body a[href^="#"]')) {
        if (target(a.hash) && !a.hash.startsWith('#guide=')) a.hash = 'guide=' + slug + '&part=' + a.hash.slice(1);
      }
    }
    enhanceArticle(true);
    filters.hidden = !article.querySelector('.shortcut');
    filterBy(filter);
    if (switched) scrollTo(0, 0);
    locate();
    window.LiveView?.shown('owner');
  }

  function showCatalog(catalog) {
    const links = new Map([...initial.querySelectorAll('.guides a')].map(a => [a.dataset.slug, a.cloneNode(true)]));
    for (const row of catalog) {
      if (row.privacy_locked || row.retired) continue;
      const link = document.createElement('a'), caption = document.createElement('span');
      link.dataset.slug = row.slug;
      link.dataset.order = String(row.order ?? 999);
      link.href = row.href;
      caption.textContent = row.title;
      link.append(caption);
      if (row.temporary) {
        link.dataset.temporary = 'true';
        const temp = document.createElement('small');
        temp.className = 'badge temporary';
        temp.textContent = '临时';
        link.append(temp);
      }
      if (labels[row.visibility]) {
        const badge = document.createElement('small');
        badge.className = 'badge ' + row.visibility;
        badge.textContent = labels[row.visibility];
        link.append(badge);
      }
      links.set(row.slug, link);
    }
    for (const a of links.values()) {
      if (a.dataset.slug === main.dataset.slug) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    const sorted = [...links.values()].sort((a, b) =>
      (Number(!!a.querySelector('.temporary')) - Number(!!b.querySelector('.temporary'))) ||
      (Number(a.dataset.order || 999) - Number(b.dataset.order || 999)) ||
      a.dataset.slug.localeCompare(b.dataset.slug)
    );
    const container = main.dataset.layout === 'standard' ? aside : menu;
    for (const slot of [aside, menu]) {
      const nav = slot.querySelector('.guides'), next = slot === container ? sorted : [];
      if (nav.children.length !== next.length || next.some((a, i) => !a.isEqualNode(nav.children[i]))) {
        nav.replaceChildren(...next);
      }
    }
    window.LiveView?.owner({ kind: 'owner' });
  }
  function showLocked(index, slug) {
    if (rendered !== 'locked') showPublic();
    else dropSelection();
    rendered = 'locked';
    showCatalog(index.catalog.filter(row => row.slug !== slug));
    lockNote.textContent = '个人资料已锁定，解锁后查看完整原文';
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
    if (publicView() || !navigator.onLine || (!token && !lan && !local)) return showPublic();
    if (document.hidden) return showPublic(true);
    const request = controller = new AbortController();
    const base = official ? 'https://mcp.wly0829.cn/computer-access/live/v1/' :
      !token && lan ? 'http://' + location.hostname + ':' + lanPort + '/__live/' : '/__live/';
    function checkDevice() {
      if (controller !== request || publicView() || !navigator.onLine || token !== deviceToken()) throw new Error('设备已变更');
    }
    async function get(path, retried = false) {
      checkDevice();
      // 整次阅读一起取消，但目录、正文和每次重试都从发出请求时单独计时。
      const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15000)]);
      let response, data;
      try {
        response = await fetch(base + 'guides/' + path, {
          signal, cache: 'no-store', credentials: official || !token ? 'omit' : 'same-origin',
          headers: token ? { 'X-Cockpit-Device': token } : {}
        });
        if (response.status === 200 || response.status === 403) data = await response.json();
      } catch (error) {
        if (request.signal.aborted || response?.status === 403 || retried) throw error;
        response = null;
      }
      checkDevice();
      if (!retried && (!response || [408, 429].includes(response.status) || response.status >= 500)) {
        await new Promise(resolve => setTimeout(resolve, 600));
        return get(path, true);
      }
      if (response.status === 403 && data?.error === 'privacy_locked') return null;
      if (response.status !== 200 || data?.schema !== 'wly.owner-guides.v1' || !/^G-[a-f0-9]{12}$/.test(data.version)) {
        throw new Error('手册版本或设备已变更');
      }
      return data;
    }
    try {
      const index = await get('catalog');
      const selected = selectedGuide();
      const privateRow = index.catalog.find(row => row.slug === selected && row.visibility === 'A');
      // 本册的带册名锚点仍是同一正文，定时核对目录时保留读者已选的操作。
      if (selected && !privateRow && !(window.GuideInteraction && publicPart())) showPublic();
      const slug = privateRow?.slug || publicSlug;
      const row = index.catalog.find(row => row.slug === slug);
      if (!row) return showPublic();
      if (row.privacy_locked) return showLocked(index, slug);
      const id = index.version + ':' + slug;
      if (rendered === id) return showCatalog(index.catalog);
      const result = await get('item/' + encodeURIComponent(slug) + '?version=' + index.version);
      if (!result) return showLocked(index, slug);
      if (result.version !== index.version || result.item.slug !== slug || result.item.visibility !== row.visibility) {
        throw new Error('正文与目录不匹配');
      }
      showOwner(result.item, id);
      showCatalog(index.catalog);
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
    if (oldShortcut()) return;
    release();
    if (article.dataset.slug === 'command-my-ai' && !target(location.hash)?.matches('.metric')) {
      article.querySelector('.back-to-grid')?.remove();
    }
    if (selectedGuide() === main.dataset.slug || (interactive() && !selectedGuide() && target(location.hash)) ||
        (article.dataset.slug === 'command-my-ai' && target(location.hash)?.matches('.metric, details, .slash tr'))) locate();
    else if (selectedGuide() || main.dataset.slug !== publicSlug) read();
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
