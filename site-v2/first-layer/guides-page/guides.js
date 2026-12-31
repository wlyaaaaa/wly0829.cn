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
  let pinned, frame, rendered, controller, requestedSlug, timer, bookmark;
  const selection = () => /^#guide=([a-z0-9-]+)(?:&part=([a-z0-9][a-z0-9-]{0,63}))?$/.exec(location.hash);
  const selectedGuide = () => selection()?.[1];
  const targetSlug = () => selectedGuide() || publicSlug;
  // pushState / replaceState 不发 hashchange，读者也可能在等下一册时点回当前章节。
  function setChapter(hash, replace = false) {
    if (location.hash === hash) return;
    if (replace) history.replaceState(null, '', hash || location.pathname + location.search);
    else history.pushState(null, '', hash);
    if (controller && requestedSlug !== targetSlug()) read();
  }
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
    const grid = article.querySelector('.roster');
    if (grid && (item === grid || item.closest('#reasons-list'))) {
      showReasons(grid, item !== grid);
    }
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
    setChapter(hash);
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
    addEventListener(event, () => {
      if (bookmark) bookmark.moved = true;
      release();
    }, { passive: true });
  }
  chapters.addEventListener('click', event => {
    const a = event.target.closest('a');
    if (!a || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    pinned = a;
    highlight();
    setChapter(a.hash);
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
    if (location.hash) setChapter(selectedGuide() ? '#guide=' + selectedGuide() : '', true);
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
      const item = target(link.hash);
      if (item?.closest('#reasons-list')) {
        event.preventDefault();
        revealPart(link.hash);
        setChapter(link.hash);
        item.scrollIntoView({behavior: 'instant'});
      } else revealPart(link.hash);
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
    if (roster && button.hasAttribute('data-view')) {
      const opening = button.dataset.view === 'reasons';
      const list = roster.querySelector('#reasons-list');
      if (opening && !list.hidden) {
        roster.scrollIntoView({block: 'start'});
      } else if (opening === list.hidden) {
        showReasons(roster, opening);
        if (!opening) {
          if (target(location.hash)?.closest('#reasons-list')) setChapter('#task-grid', true);
          roster.querySelector('[data-view="matrix"]').focus({preventScroll:true});
          const saved = viewPosition.get(roster);
          if (saved) {
            roster.querySelector('.table-pan').scrollLeft = saved.left;
            scrollBy({top: roster.getBoundingClientRect().top - saved.top, behavior:'instant'});
          } else roster.scrollIntoView({block:'start', behavior:'instant'});
        }
      }
      return;
    }
    if (roster && button.matches('[data-group], [data-clear], .matrix [aria-pressed]')) {
      inspectGrid(roster, button);
    }
  });

  // 表格只占一个 Tab 停靠点。方向键在可见行里走，Tab 直接进入本行说明。
  function gridStop(grid, button) {
    const old = grid.querySelector('button[tabindex="0"]');
    if (old) old.tabIndex = -1;
    button.tabIndex = 0;
  }
  article.addEventListener('keydown', event => {
    if (article.dataset.slug !== 'command-my-ai') return;
    const grid = event.target.closest('.matrix');
    if (!grid) return;
    if (event.key === 'Escape') {
      grid.querySelector('[data-clear]')?.click();
      return;
    }
    const cell = event.target.closest('button[aria-pressed]');
    if (!cell || event.ctrlKey || event.metaKey || event.altKey) return;
    const rows = [null, ...grid.querySelectorAll('tr[data-category]:not([hidden])')];
    const headers = [null, ...grid.querySelectorAll('[data-column]')];
    let y = rows.indexOf(cell.closest('tr[data-category]'));
    let x = y ? cell.parentElement.cellIndex : headers.indexOf(cell);
    switch (event.key) {
      case 'ArrowUp': y--; break;
      case 'ArrowDown': y++; break;
      case 'ArrowLeft': x--; break;
      case 'ArrowRight': x++; break;
      case 'Home': x = y ? 0 : 1; break;
      case 'End': x = headers.length - 1; break;
      default: return;
    }
    event.preventDefault();
    const next = y ? rows[y]?.cells[x]?.querySelector('button') : headers[Math.max(1, x)];
    if (next) {
      gridStop(grid, next);
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });

  // 场景、后台和选档说明只保留一份，原章节的直达地址仍然可用。
  const viewPosition = new WeakMap();
  function sourceLine(parent, card) {
    const line = document.createElement('div');
    line.className = 'source-line';
    const ref = card.dataset.scene;
    if (ref) {
      const anchor = document.createElement('a');
      anchor.href = '#' + ref;
      anchor.textContent = '正式分工 · ' + card.dataset.rule;
      line.append(anchor);
    }
    const source = document.createElement('span');
    source.textContent = card.dataset.source;
    line.append(source);
    const links = card.querySelector('.proof-links');
    if (links) line.append(links.cloneNode(true));
    parent.append(line);
  }
  function showReasons(roster, opening) {
    const list = roster.querySelector('#reasons-list');
    if (opening !== list.hidden) return;
    const grid = roster.querySelector('.matrix');
    if (opening) {
      const top = roster.getBoundingClientRect().top;
      if (top > -innerHeight && top < innerHeight) {
        viewPosition.set(roster, {top, left: grid.parentElement.scrollLeft});
      } else viewPosition.delete(roster);
    }
    const section = list.querySelector('#task-reasons');
    if (opening && !section.querySelector('.basis-table')) {
      const add = (parent, tag, content, cls) => {
        const n = document.createElement(tag);
        if (content) n.textContent = content;
        if (cls) n.className = cls;
        parent.append(n);
        return n;
      };
      const rows = grid.querySelectorAll('tr[data-category]');
      const headers = [...grid.querySelectorAll('[data-column]')];
      const table = add(section, 'table', '', 'basis-table');
      const header = table.createTHead().insertRow();
      for (const name of ['任务与主选', '选型理由与对照', '档位和后备', '依据与局限']) {
        add(header, 'th', name).scope = 'col';
      }
      const body = table.createTBody();
      for (const row of rows) {
        const data = row.dataset;
        const card = roster.querySelector('[data-proof-id="' + escapeAttr(data.proof) + '"]');
        const tr = body.insertRow();
        const task = add(tr, 'th');
        task.scope = 'row';
        add(task, 'b', row.cells[0].textContent);
        const role = data.proof === 'jobs' ? '按各任务分别派发' :
          row.querySelector('.branch') ? '任选其一' :
          row.querySelectorAll('.main').length > 1 ? '同时派出' : '常规主选';
        add(task, 'small', role);
        if (data.proof !== 'jobs') {
          for (const lead of row.querySelectorAll('td :is(.main,.branch)')) {
            const btn = lead.parentElement;
            add(task, 'span', headers[btn.parentElement.cellIndex - 1].textContent + ' ' + btn.dataset.effort);
          }
        }
        const why = tr.insertCell();
        add(why, 'p', card?.dataset.why || row.querySelector('[data-row]').dataset.reason);
        const scores = card?.querySelector('.proof-table')?.cloneNode(true);
        if (scores) {
          // 接手条件放第三列。这里只比较同一项指标。
          if (scores.rows[0].cells.length > 2) {
            for (const line of scores.rows) line.deleteCell(-1);
          }
          why.append(scores);
        }
        const route = tr.insertCell();
        add(route, 'p', data.change);
        add(route, 'p', data.fallback, 'basis-fallback');
        const bans = [...row.querySelectorAll('.ban')].map(x => headers[x.closest('td').cellIndex - 1].textContent);
        if (bans.length) add(route, 'small', '本项禁用　' + bans.join('、'));
        const limit = tr.insertCell();
        add(limit, 'strong', card?.dataset.kind || '待补同题对照');
        add(limit, 'p', card?.dataset.limit || card?.querySelector('.proof-brief p')?.textContent);
        if (card) sourceLine(limit, card);
        const note = card?.querySelector('.proof-full > p')?.textContent;
        if (scores && note) add(why, 'small', note.replace('「—」表示该档缺可比数据。', ''));
      }
    }
    list.hidden = !opening;
    roster.classList.toggle('show-reasons', opening);
    for (const chip of roster.querySelectorAll('.roster-view button')) {
      chip.setAttribute('aria-pressed', (chip.dataset.view === 'reasons') === opening);
    }
  }

  function inspectGrid(roster, button) {
    const grid = roster.querySelector('.matrix');
    const selected = grid.querySelector('button[aria-pressed=true]');
    const origin = button.hasAttribute('data-clear') ? selected : button;
    const before = origin.getBoundingClientRect().top;
    const margin = parseFloat(getComputedStyle(article).getPropertyValue('--stick')) + 8;
    grid.querySelector('.roster-detail')?.remove();
    for (const old of grid.querySelectorAll('.picked')) old.classList.remove('picked');
    if (selected) {
      selected.setAttribute('aria-pressed', 'false');
      selected.removeAttribute('aria-controls');
    }
    const inspector = roster.querySelector('.inspector');
    inspector.hidden = false;
    const headers = [...grid.querySelectorAll('[data-column]')];
    if (button.hasAttribute('data-group')) {
      const group = button.dataset.group;
      for (const chip of roster.querySelectorAll('[data-group]')) chip.setAttribute('aria-pressed', chip === button);
      for (const tr of grid.tBodies[0].rows) tr.hidden = group !== '0' && tr.dataset.category !== group;
      const task = grid.querySelector('.task-col');
      if (!task.dataset.all) task.dataset.all = task.innerHTML;
      if (group === '0') task.innerHTML = task.dataset.all;
      else task.textContent = button.textContent;
      gridStop(grid, headers[0]);
      return;
    }
    gridStop(grid, origin);
    if (origin === selected) {
      origin.focus({ preventScroll: true });
      origin.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }
    const cell = button.parentElement;
    const row = cell.closest('tr[data-category]');
    const column = row ? headers[cell.cellIndex - 1] : button;
    const rows = [...grid.tBodies[0].rows].filter(tr => !tr.hidden);
    inspector.hidden = true;
    button.setAttribute('aria-pressed', 'true');
    button.setAttribute('aria-controls', 'roster-reading');
    if (row) row.classList.add('picked');
    if (column) {
      column.parentElement.classList.add('picked');
      for (const tr of rows) tr.cells[headers.indexOf(column) + 1].classList.add('picked');
      const pan = grid.parentElement;
      if (pan.scrollWidth > pan.clientWidth) {
        const edge = grid.querySelector('.task-col').getBoundingClientRect().right;
        const rect = cell.getBoundingClientRect();
        pan.scrollLeft += Math.min(0, rect.left - edge) + Math.max(0, rect.right - pan.getBoundingClientRect().right + 1);
      }
    }
    const detail = document.createElement('tr');
    detail.className = 'roster-detail';
    const box = detail.insertCell();
    box.colSpan = headers.length + 1;
    const reading = add(box, 'div', 'reading');
    reading.id = 'roster-reading';
    reading.setAttribute('role', 'region');
    reading.setAttribute('aria-labelledby', 'roster-title');
    function add(parent, tag, name, text) {
      const node = document.createElement(tag);
      if (name) node.className = name;
      if (text) node.textContent = text;
      parent.append(node);
      return node;
    }
    function field(parent, heading, value) {
      if (!value) return;
      const item = add(parent, 'div', 'grid-field');
      add(item, 'h5', '', heading);
      add(item, 'p', '', value);
    }
    const header = add(reading, 'div', 'reading-title');
    const owner = column?.dataset.column === 'U';
    const label = [column?.textContent, row && button.dataset.effort].filter(Boolean).join(' ');
    const title = add(header, 'h4', '', [row?.cells[0].textContent, label].filter(Boolean).join('　/　'));
    title.id = 'roster-title';
    const role = row ? button.dataset.role : owner ? '' : '默认 ' + column.dataset.level;
    if (role) add(title, 'small', '', role);
    const close = add(header, 'button', '', '收起');
    close.type = 'button';
    close.dataset.clear = '';
    const body = add(reading, 'div', 'reading-body');
    const left = add(body, 'div', 'reading-why');
    const right = add(body, 'div', 'reading-proof');
    if (!row) {
      // 表头只统计筛选后的任务。后台同一型号可能兼任不同任务的主选和后备。
      const col = headers.indexOf(column) + 1;
      const kinds = owner ? { owner: '本人出手', direct: 'AI 自理' } :
        { main: '主接', assist: '协同', alt: '后备', branch: '按条件或分项', ban: '禁区' };
      for (const [kind, name] of Object.entries(kinds)) {
        const list = [];
        for (const tr of rows) {
          const item = tr.cells[col];
          const level = item.querySelector('.' + kind)?.textContent;
          const backup = kind === 'alt' && item.querySelector('button')?.dataset.backup;
          if (level || backup || (kind === 'direct' && !item.textContent)) {
            list.push([tr.cells[0].textContent, level || backup]);
          }
        }
        if (!list.length) continue;
        const group = add(left, 'div', 'grid-field');
        add(group, 'h5', '', name + ' ' + list.length + ' 类');
        const items = add(group, 'ul', 'reading-list');
        for (const [task, level] of list) {
          const entry = add(items, 'li', '', task);
          if (level && kind !== 'ban') add(entry, 'em', '', level);
        }
      }
      if (!left.children.length) field(left, '当前分类', '这些任务通常不派给这个型号。');
      field(right, owner ? '什么时候要本人决定' : '使用限制', column.dataset.limit);
      const metric = column.dataset.fact && target('#' + column.dataset.fact);
      if (metric) field(right, '相关实测', metric.textContent);
    } else {
      const data = row.dataset;
      const card = roster.querySelector('[data-proof-id="' + escapeAttr(data.proof) + '"]');
      const action = row.cells[1].querySelector('button');
      const isReader = data.proof === 'reader';
      const isJobs = data.proof === 'jobs';
      const scores = card?.querySelector('.proof-table');
      const primary = !column || button.querySelector('.main,.branch');
      const excluded = button.dataset.role === '通常不派' || button.querySelector('.ban');
      if (primary && !owner && !isJobs) title.textContent = row.cells[0].textContent;
      if (card) add(title, 'small', 'kind', card.dataset.kind || '待补对照');
      const plan = add(header, 'div', 'reading-plan');
      header.insertBefore(plan, close);
      add(plan, 'b', '', data.plan === '接手顺序' ? '主选' : data.plan);
      const route = add(plan, 'p');
      const levels = button.dataset.effort?.split('/') || [];
      const names = levels.map(level => column.textContent + ' ' + level);
      for (const [index, bit] of data.route.split(/【([^】]+)】/).entries()) {
        if (!bit) continue;
        if (index % 2) add(route, !excluded && (names.includes(bit) || bit === label) ? 'mark' : 'span', '', bit);
        else route.append(bit);
      }
      // 主选与整表取同一个判断；后备、空格和并行任务还要讲清本格的角色。
      if (owner || action.textContent) field(left, '本人要做的', action.dataset.reason);
      const shared = primary && !isReader && !isJobs &&
        (!column || (data.plan !== '同时派出' && data.plan !== '二选一') ||
         (data.proof === 'ideas' && column.dataset.column === 'O'));
      if (!owner) {
        const reason = (shared && card?.dataset.why) || button.dataset.reason;
        field(left, excluded ? '为什么不派' : isReader && primary ? '怎么试读' :
          !column ? '为什么这样分' : primary ? '为什么选它' : '什么时候用它', reason);
      }
      if (!isJobs) {
        if (isReader && primary) left.lastElementChild.querySelector('p').append(data.change);
        else field(left, '选档与例外', data.change);
      }
      if (!isReader || !primary) field(left, '交付标准', data.result);
      if (scores) {
        body.classList.add('measured');
        const full = add(right, 'div', 'proof-full');
        const table = scores.cloneNode(true);
        for (const item of table.querySelectorAll('[data-model]')) {
          if (column && !excluded && item.dataset.model === column.dataset.column && levels.includes(item.dataset.effort)) {
            item.classList.add('matched');
          }
        }
        full.append(table);
        add(full, 'p', '', card.querySelector('.proof-full > p').textContent);
        const context = shared ? '' : card.dataset.why || '';
        field(right, '依据与局限', context + card.dataset.limit);
      } else {
        field(right, '选型依据', card?.dataset.limit || card?.querySelector('.proof-brief p')?.textContent);
      }
      if (!isReader && !isJobs) field(left, '接手条件', data.fallback);
      if (isJobs) {
        field(right, '接手条件', data.fallback);
        reading.append(article.querySelector('#job-list table.automation').cloneNode(true));
      }
      if (card) sourceLine(reading, card);
      const say = add(reading, 'div', 'reading-say');
      field(say, '可以这样说', data.say);
      const copy = add(say, 'button', '', '复制这句话');
      copy.type = 'button';
      copy.setAttribute('aria-live', 'polite');
      copy.onclick = async () => {
        copy.textContent = await copyText(data.say) ? '已复制' : '复制失败，请选中文字';
        if (document.activeElement === document.body) copy.focus({ preventScroll: true });
        setTimeout(() => { copy.textContent = '复制这句话'; }, 1800);
      };
    }
    if (row) row.after(detail);
    else grid.tBodies[0].prepend(detail);
    // 移除上方的长说明后先原地稳住所点的格子，只再滚动读完面板所需的距离。
    const shift = button.getBoundingClientRect().top - before;
    if (shift) scrollBy({ top: shift, behavior: 'instant' });
    function fit() {
      const room = button.getBoundingClientRect().top - margin;
      const spill = reading.getBoundingClientRect().bottom - innerHeight + 12;
      if (room > 0 && spill > 0) scrollBy({ top: Math.min(room, spill), behavior: 'smooth' });
    }
    fit();
  }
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
    const list = article.querySelector('#reasons-list');
    if (list) {
      const back = list.querySelector('.basis-back');
      for (const id of ['job-list', 'all-scenes', 'evidence-details']) {
        const block = article.querySelector('#' + id);
        if (block) list.insertBefore(block, back);
      }
    }
    revealPart(location.hash);
    // 本册最长目录项为 11 字，留出编号与左右内边距；换册时恢复外壳默认字号。
    chapters.style.fontSize = article.dataset.slug === 'command-my-ai' ? 'clamp(13px, .9vw, 17px)' : '';
    if (article.dataset.slug === 'command-my-ai') {
      const stops = article.querySelectorAll('.matrix button[aria-pressed]');
      stops.forEach((button, index) => { button.tabIndex = index ? -1 : 0; });
    }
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
  if (target(location.hash)?.closest('#reasons-list')) requestAnimationFrame(locate);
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

  function showPublic(keepSelection = false, disconnected = false) {
    lockNote.textContent = '';
    mark.removeAttribute('data-diff');
    if (!keepSelection) { bookmark = null; dropSelection(); }
    if (rendered) {
      // 切走时只记阅读位置。D 档两版共用公开正文，保留已展开的内容，其他档照常撤下。
      const keepBody = keepSelection && main.dataset.level === 'D' && main.dataset.slug === publicSlug;
      if (keepSelection) bookmark = { id: rendered, hash: location.hash, y: scrollY, keepBody };
      if (!keepBody) unmount();
      const filter = main.dataset.slug === publicSlug ? filters.querySelector('[aria-pressed="true"]').dataset.filter : 'all';
      Object.assign(main.dataset, initial.dataset);
      article.dataset.slug = publicSlug;
      document.title = publicTitle;
      menu.open = false;
      for (const name of ['h1', '.mark', '.summary', '.chapters', '.guide-body', '.workspace > aside',
                          '.switcher .guides', '.level', '.eyebrow > .temporary', '.eyebrow > .archived',
                          '.eyebrow time', '.applies', '.guide > .temporary-note', '.guide > .archived-note']) {
        if (keepBody && (name === '.guide-body' || name === '.chapters')) continue;
        const source = initial.querySelector(name), dest = find(name);
        if (!source || !dest) continue;
        dest.replaceChildren(...source.cloneNode(true).childNodes);
        dest.hidden = source.hidden;
      }
      filters.hidden = initial.querySelector('.filters').hidden;
      rendered = null;
      if (!keepBody) {
        enhanceArticle();
        filterBy(filter);
        if (!keepSelection && interactive() && location.hash) locate();
      }
    }
    window.LiveView?.shown('public', true, disconnected);
  }

  const labels = { A: '仅本人', B: '正文隐藏', C: '已改写' };
  const deviceNames = { desktop: '台式机', laptop: '笔记本', both: '双机' };
  function archivedNoteText(info) {
    if (!info || typeof info !== 'object') return '';
    const at = (info.at || info.done_at || '').trim();
    const reason = (info.reason || info.summary || '').trim();
    const ref = (info.archive_ref || '').trim();
    const head = at ? `已归档（${at}）` : '已归档';
    if (!reason && !ref) return `${head}，通常不再维护。`;
    const parts = [reason ? `${head}：${reason.replace(/[。；]+$/, '')}` : head];
    if (ref) parts.push(`归档去向：${ref.replace(/[。；]+$/, '')}`);
    if (!reason.includes('不再维护')) parts.push('通常不再维护');
    return parts.join('；') + '。';
  }
  function showOwner({ slug, title, visibility, updated_at, toc_html, body_html, public_diff_note, devices: keys,
                       layout = 'standard', temporary, temporary_note, done_when, archived }, id) {
    const resume = bookmark?.id === id && bookmark.hash === location.hash ? bookmark : null;
    bookmark = null;
    const keepBody = resume?.keepBody && visibility === 'D';
    if (!keepBody) unmount();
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
    const isArchived = Boolean(archived && typeof archived === 'object');
    const isTemp = Boolean(temporary) && !isArchived;
    const tempMark = find('.eyebrow > .temporary'), asideTemp = aside.querySelector('.temporary');
    if (tempMark) tempMark.hidden = !isTemp;
    if (asideTemp) asideTemp.hidden = !isTemp;
    const archMark = find('.eyebrow > .archived'), asideArch = aside.querySelector('.archived');
    if (archMark) archMark.hidden = !isArchived;
    if (asideArch) asideArch.hidden = !isArchived;
    const tempNote = find('.guide > .temporary-note'), archNote = find('.guide > .archived-note');
    if (tempNote) tempNote.textContent = isTemp ? temporary_note || done_when || '' : '';
    if (archNote) archNote.textContent = isArchived ? archivedNoteText(archived) : '';
    const names = aside.querySelector('.devices');
    names.textContent = keys.map(key => deviceNames[key] || key).join(' · ');
    find('.applies').textContent = names.textContent;
    find('.applies').hidden = !keys.length;
    names.parentElement.hidden = !keys.length;
    if (keepBody) return window.LiveView?.shown('owner');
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
    if (!resume) {
      if (switched) scrollTo(0, 0);
      locate();
    } else if (!resume.moved) scrollTo({ top: resume.y, behavior: 'instant' });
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
      const isArchived = Boolean(row.archived && typeof row.archived === 'object');
      const isTemp = Boolean(row.temporary) && !isArchived;
      if (isArchived) {
        link.dataset.archived = 'true';
        const arch = document.createElement('small');
        arch.className = 'badge archived';
        arch.textContent = '已归档';
        link.append(arch);
      } else if (isTemp) {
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
    const tier = a => a.dataset.archived ? 2 : a.dataset.temporary ? 1 : 0;
    const sorted = [...links.values()].sort((a, b) =>
      (tier(a) - tier(b)) ||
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
    // 恢复文档时，visibilitychange 可能先于 pageshow。旧文档不抢先按旧选择取数。
    if (window.LiveView?.selectionChanged?.()) return;
    const token = deviceToken();
    if (publicView() || !navigator.onLine || (!token && !lan && !local)) return showPublic();
    if (document.hidden) return showPublic(true);
    const request = controller = new AbortController();
    let disconnected = false;
    requestedSlug = targetSlug();
    const current = () => controller === request && requestedSlug === targetSlug();
    const base = official ? 'https://mcp.wly0829.cn/computer-access/live/v1/' :
      !token && lan ? 'http://' + location.hostname + ':' + lanPort + '/__live/' : '/__live/';
    function checkDevice() {
      if (!current() || publicView() || !navigator.onLine || token !== deviceToken()) throw new Error('手册或设备已变更');
    }
    async function get(path, retried = false) {
      checkDevice();
      // 整次阅读一起取消，但目录、正文和每次重试都从发出请求时单独计时。
      const deadline = !AbortSignal.any && window.LiveView.deadline(request.signal, 15000);
      const signal = deadline.signal || AbortSignal.any([request.signal, AbortSignal.timeout(15000)]);
      let response, data;
      try {
        response = await fetch(base + 'guides/' + path, {
          signal, cache: 'no-store', credentials: official || !token ? 'omit' : 'same-origin',
          headers: token ? { 'X-Cockpit-Device': token } : {}
        });
        if (response.status === 200 || response.status === 403) data = await response.json();
      } catch (error) {
        disconnected = !(error instanceof SyntaxError);
        if (request.signal.aborted || response?.status === 403 || retried) throw error;
        response = null;
      } finally { deadline.release?.(); }
      checkDevice();
      disconnected = !response || [408, 429].includes(response.status) || response.status >= 500;
      if (!retried && disconnected) {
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
      if (!current()) return;
      const selected = selectedGuide();
      const privateRow = index.catalog.find(row => row.slug === selected && row.visibility === 'A');
      // 本册的带册名锚点仍是同一正文，定时核对目录时保留读者已选的操作。
      if (selected && !privateRow && !publicPart()) {
        showPublic();
        requestedSlug = publicSlug;
      }
      const slug = privateRow?.slug || publicSlug;
      const row = index.catalog.find(row => row.slug === slug);
      if (!row) return showPublic();
      if (row.privacy_locked) return showLocked(index, slug);
      const id = index.version + ':' + slug;
      if (rendered === id) return showCatalog(index.catalog);
      const result = await get('item/' + encodeURIComponent(slug) + '?version=' + index.version);
      if (!current() || slug !== targetSlug()) return;
      if (!result) return showLocked(index, slug);
      if (result.version !== index.version || result.item.slug !== slug || result.item.visibility !== row.visibility) {
        throw new Error('正文与目录不匹配');
      }
      showOwner(result.item, id);
      showCatalog(index.catalog);
    } catch {
      if (current()) showPublic(false, disconnected);
    } finally {
      if (controller === request) {
        controller = null;
        timer = setTimeout(read, 15000);
      }
    }
  }

  document.addEventListener('click', event => {
    if (event.target.closest('#wly-preview-view') && publicView()) clear();
  });
  if (window.LiveView) window.LiveView.retryOwner = read;
  document.addEventListener('visibilitychange', read);
  addEventListener('hashchange', () => {
    if (oldShortcut()) return cancel();
    release();
    const slug = targetSlug();
    if (controller ? requestedSlug !== slug : main.dataset.slug !== slug) read();
    if (slug !== main.dataset.slug) return;
    if (selectedGuide() === main.dataset.slug || (interactive() && !selectedGuide() && target(location.hash)) ||
        (article.dataset.slug === 'command-my-ai' && target(location.hash)?.closest('#reasons-list, #task-grid, details, .slash tr'))) locate();
  });
  addEventListener('storage', event => {
    if (event.key === 'wly-cockpit-device' || event.key === null) { clear(); read(); }
  });
  addEventListener('offline', clear);
  addEventListener('online', read);
  addEventListener('pagehide', () => { cancel(); showPublic(true); });
  addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (window.LiveView?.selectionChanged?.()) return location.reload();
    read();
  });
  read();
})();
