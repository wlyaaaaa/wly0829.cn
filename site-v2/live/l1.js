// 实况第一层用 /home 画各卡；从通知进入时再单独读目标事项。
// 灯照后端 level 画；光和灯怎么动在 _lib/live-light.js；字、按钮、列表更新在 _lib/live-ui.js。
(() => {
  'use strict';
  const U = window.LiveUI;
  const Light = window.LiveLight;
  const { esc, sp } = U;
  const { wrapPhrases } = window.LiveBatchHome;
  // 只切展示文字，保留原来的标签、标点和时刻。词之间给换行点，词里面不断。
  const wordSegmenter = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const wordUnit = /[\p{L}\p{N}]/u;
  const oneHan = /^\p{Script=Han}$/u, longToken = /^[A-Za-z0-9_]{17,}$/;
  // 卡名和读数短标签按一个单元走，标签之外仍可按词换行。
  const protectedUnit = /(AI[ \t]*(?:自动任务账本|使用记录|对话)|(?:计划|自动)任务|停下(?:\s*·\s*)?没归档|上次(?:运行失败|读到在跑)|运行状态(?:未读到|没读到)|读数暂缺|读不准|磁盘余量|网络丢包|防护状态|住宅线路|手机流量|文件夹|验证码|密码中心|子任务(?:产物)?|(?:公开|访客)版|\b[A-Z][ \t]*盘(?:软件原件|项目原件)?|(?:(?:上次(?:截至)?|记录到|截至) )?(?:(?:\d{4}-)?\d{1,2}-\d{2} )?\d{1,2}:\d{2}(?::\d{2})?|(?:\d{4}-)?\d{1,2}-\d{2}|\d+(?:[.,]\d+)*[ \t]*(?:批次|毫秒|微秒|分钟|小时|个月|GiB|MiB|KiB|TB|GB|MB|KB|℃|%|项|件|天|年|秒|份|个|台|条|次|轮|处|部|组|类|页|字|张|本|套|块|笔|段|种|人|家|场|枚|批|名|位|步|行|遍|样|包|卷|箱|倍|元))/g;
  const keepWord = word => '<span class="l1-unit">' + esc(word) + '</span>';
  const fittedLine = (html, style = '') => `<span style="display:inline-block;max-inline-size:100%;vertical-align:top${style}">${html}</span>`;
  function connectionLine(text, noteSize = '') {
    const parts = text.match(/^(.*?)(（[^（）]+）)$/);
    const note = parts ? `<wbr><span class="l1-unit"${noteSize ? ` style="font-size:${noteSize}"` : ''}>${esc(parts[2])}</span>` : '';
    return fittedLine(esc(parts ? parts[1] : text)) + note;
  }
  function keepWords(html) {
    if (!wordSegmenter || !html) return html;
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const unit of template.content.querySelectorAll('.live-unit')) unit.classList.add('l1-unit');
    const walk = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT), nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const node of nodes) {
      if (node.parentElement?.closest('.l1-unit,svg,button,code,pre')) continue;
      const pieces = node.data.split(protectedUnit).flatMap((part, i) => i % 2 ? [part] :
        Array.from(wordSegmenter.segment(part), entry => entry.segment));
      const words = [];
      for (let i = 0; i < pieces.length; i++) {
        let word = pieces[i];
        const previous = pieces[i - 1] || '';
        // 单字和相邻的词一起换行，只在两个多字词之间留断点。
        if (wordUnit.test(previous) && wordUnit.test(word) && (oneHan.test(previous) || oneHan.test(word))) {
          words[words.length - 1] += word;
          continue;
        }
        if (/^[，。！？、；：）】”’·]$/u.test(word) && words.length) {
          if (words.length > 1 && /^\s+$/.test(words.at(-1))) word = words.pop() + word;
          words[words.length - 1] += word;
        } else words.push(word);
      }
      // 比一行还长的英文串（任务名里的长标识）不包成一块，放不下时照常在串里折，不伸到插画底下被盖住。
      const markup = words.map((word, i) => wordUnit.test(word) ?
        (i && wordUnit.test(words[i - 1]) ? '<wbr>' : '') + (longToken.test(word) ? esc(word) : keepWord(word)) : esc(word)).join('');
      const text = document.createElement('template');
      text.innerHTML = markup;
      node.replaceWith(text.content);
    }
    return template.innerHTML;
  }
  // 等你的事里的日期（“12 月”“12 月 10 日”）整块不断开，跟住后面紧接着的那个词一起走，不单挂在上一行末尾（“要你做 · 12 月／在笔记本试一次……”）：
  // 日期连同紧跟的单字和第一个词包成一块（“12 月在笔记本”“12 月 10 日上午”，最多带到第一个词和它后面的单字、四个字为止），块前可以换行，块后接着是字时也可以换行，接着是标点时不换
  const needsDate = /(<[^>]*>)|(?<!\d)(\d{1,2}[ \t]*(?:月(?:[ \t]*\d{1,2}[ \t]*日)?|日))(\p{Script=Han}{0,8})/gu;
  function dateHead(run) {
    let head = '', word = false;
    for (const { segment } of wordSegmenter && run ? wordSegmenter.segment(run) : []) {
      const long = [...segment].length > 1;
      if (long && word || [...head].length >= 4) break;
      head += segment;
      word ||= long;
    }
    return head;
  }
  function keepDate(all, tag, date, run, offset, html) {
    if (tag) return tag;
    const head = dateHead(run), tail = run.slice(head.length), next = tail || html.charAt(offset + all.length);
    return '<wbr>' + keepWord(date + head) + (wordUnit.test(next) ? '<wbr>' : '') + tail;
  }
  const unitsFor = (el, html) => keepWords(el.closest('#needs') && html ? html.replace(needsDate, keepDate) : html);
  // 状态句里“几秒后再读”的记号先换成会走字的那一段，再按词排（不然记号会被拆进好几个词块）。
  const paintHTML = (el, html, fade) => U.html(el, unitsFor(el, typeof html === 'string' && window.LiveWait.hasAgainMark(html) ? window.LiveWait.againMarksHtml(html) : html), fade);
  let viewer = 'public', addressKind = 'public';
  const viewerKind = state => (state.viewer?.kind ?? state.meta?.viewer?.kind) === 'owner' ? 'owner' : 'public';
  function setViewer(state) {
    viewer = viewerKind(state);
    addressKind = (state.addressKind ?? state.meta?.addressKind) || viewer;
  }
  const addressed = text => addressKind === 'public' ? sp(text).replaceAll('你', '本人') : text;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let project = params.get('project'), focusId = params.get('item'), focused = false;
  const PAGES = [
    { id: 'needs', name: '等你的事', href: '/live/items/', scoped: true },
    { id: 'chats', name: 'AI 对话', href: '/live/chats/' },
    { id: 'agents', name: '智能体', href: '/live/agents/' },
    { id: 'ledger', name: 'AI 自动任务账本', href: '/live/ledger/', scoped: true },
    { id: 'automation', name: '自动任务', href: '/live/automation/', scoped: true },
    { id: 'computer', name: '电脑', href: '/live/computer/' },
    { id: 'phone', name: '手机', href: '/live/phone/' },
    { id: 'tasks', name: '计划任务', href: '/live/tasks/', scoped: true },
    { id: 'backups', name: '备份', href: '/live/backups/' },
    { id: 'projects', name: '项目', href: '/live/projects/' },
  ];
  // 旧通知是 /cockpit/#<原ID>，兼容页照原样带着 hash 跳到 /live/#<原ID>：不是七块名（也不是配对码）的 hash 当条目，换成 ?item=（设计 §9）
  const oldHash = location.hash.slice(1);
  if (!focusId && oldHash && !oldHash.startsWith('pair=') && !PAGES.some(p => p.id === oldHash)) {
    try { focusId = decodeURIComponent(oldHash); } catch { focusId = oldHash; }
    params.set('item', focusId);
    history.replaceState(history.state, '', `${location.pathname}?${params}`);
  }
  const route = path => { const u = new URL(path, location.origin); if (params.has('fixture')) u.searchParams.set('fixture', params.get('fixture')); return u.pathname + u.search + u.hash; };
  const href = id => { const entry = PAGES.find(p => p.id === id); return route(entry.href + (project && entry.scoped ? `?project=${encodeURIComponent(project)}` : '')); };

  $('backups').classList.remove('board__wide');
  const phoneCard = $('computer').cloneNode(true);
  phoneCard.id = 'phone';
  phoneCard.querySelectorAll('img').forEach(img => { img.src = '/live/img/phone.webp'; });
  $('computer').after(phoneCard);
  for (const entry of PAGES) if (!$(entry.id)) {
    const card = phoneCard.cloneNode(true); card.id = entry.id;
    card.querySelectorAll('img').forEach(img => { img.src = entry.img || '/live/img/projects.webp'; });
    $('backups').after(card);
  }
  const IDS = PAGES.map(p => p.id);
  const TASK_PAGES = PAGES.filter(p => p.id === 'tasks');
  const HOME_IDS = PAGES.filter(p => !TASK_PAGES.includes(p)).map(p => p.id);
  const cards = Object.fromEntries(IDS.map((id) => [id, $(id)]));
  const columns = [...document.querySelectorAll('.board__col')];
  // 首页默认预览：先满足已有下限，只有两栏无法用默认条数贴齐时才考虑加行。
  // 左栏有智能体、AI 账本两张卡（本人 11-22 23:33）：做完的对话最少可以只列 1 条来配平两栏；在干的对话照旧全列（M489，第 6 批原样）
  const previewRange = { needs: [3, 5], active: [3, 5], done: [1, 5], tasks: [0, 5], backups: [1, 3], autoWaiting: [0, 7], projectChanges: [3, 5], projectGroup: [5, 5] };
  const cardGroups = { needs: ['needs'], chats: ['active', 'done'], tasks: ['tasks'], backups: ['backups'], automation: ['autoWaiting'] };
  const defaultCounts = Object.fromEntries(Object.entries(previewRange).map(([id, [, max]]) => [id, max]));
  const previewCards = [cards.chats, cards.tasks], alignTolerance = 8, maxBalancePadding = 56;
  const narrowBoard = matchMedia('(max-width: 1024px)');
  const fitChatSummary = () => {
    cards.chats.style.setProperty('--chat-summary-width', narrowBoard.matches ? 'calc(100% + 20px - var(--win))' : 'none');
    cards.chats.style.setProperty('--chat-reply-spacing', narrowBoard.matches ? '-.01em' : 'normal');
  };
  narrowBoard.addEventListener('change', fitChatSummary);
  fitChatSummary();
  let shown = defaultCounts, chatMode = 'idle', chatActiveTotal = 0, chatStoppedTotal = 0, chatAllZero = false, needsTotal = 0;
  const activeCap = () => chatMode === 'idle' ? 3 : defaultCounts.active;
  const directRows = list => [...list.children].filter(row => row.dataset.key && !row.classList.contains('row--preview-note'));
  const cardPart = (card, key) => card.querySelector('[data-part="' + key + '"]');
  function previewGroups(card) {
    const rows = key => directRows(cardPart(card, key));
    if (card.id === 'chats') return [[...rows('working'), ...rows('waiting'), ...rows('stopped')], [...rows('done'), ...rows('recent-rest')]];
    return [rows('main')];
  }
  const expandedReplies = new Set();
  function sizeChatReplies(card, expanded) {
    let reading = false;
    for (const button of card.querySelectorAll('.chat-preview__toggle')) {
      const text = button.previousElementSibling;
      if (!text.clientHeight) continue;
      const row = text.closest('.row'), id = row.dataset.key;
      button.setAttribute('aria-expanded', 'false');
      const clipped = text.scrollHeight > text.clientHeight + 1, open = clipped && expanded?.has(id);
      button.hidden = !clipped;
      button.setAttribute('aria-expanded', String(!!open));
      button.textContent = open ? '收起' : '展开全文';
      row.classList.toggle('is-expanded', !!open);
      const bottom = text.getBoundingClientRect().bottom;
      for (const control of text.querySelectorAll('a[href],button')) control.inert =
        !open && clipped && control.getBoundingClientRect().bottom > bottom + 1;
      reading ||= !!open;
    }
    return reading;
  }
  let balanceFrame = 0;
  function balanceHome() {
    if (balanceFrame) return;
    balanceFrame = requestAnimationFrame(() => {
      balanceFrame = 0;
      for (const card of mainCards) if (growth.has(card)) growth.get(card).animation.effect.target = null;   // 正在长的卡先放回真高度，才排得准
      arrangeHome();
      growHome();
    });
  }
  function arrangeHome() {
    const reading = sizeChatReplies(cards.chats, expandedReplies);
    const anchor = settling() ? update => update() : U.anchor;
    const unreadable = document.body.classList.contains('live-unreadable'), narrow = !unreadable && columns[0].offsetLeft === columns[1].offsetLeft;
    if (reading || !unreadable && !narrow && (parts.chats['recent-more'].open && !parts.chats['recent-more'].hidden || parts.needs.main.querySelector('details[open]'))) return;
    previewCards.forEach(card => card.style.removeProperty('min-height'));
    parts.tasks.main.style.removeProperty('min-height');
    if (unreadable) return;
    // 首页正文还没到：旁边的卡还在等数，没有可对齐的高度，先到的卡照默认条数摆，不跟着等数的卡一会儿多几行一会儿少几行。
    if (narrow || !home) {
      applyCounts(defaultCounts);
      sizeChatReplies(cards.chats, expandedReplies);
      return;
    }
    const gap = parseFloat(getComputedStyle(columns[0]).rowGap) || 0;
    // 手机沿用固定宽度的双栏外观，条数上限仍按设备屏幕判断。
    const narrowTouch = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) <= 700;
    const fill = !lastState?.offline && [...previewCards, cards.backups, cards.automation]
      .every(card => !card.matches('.card--empty,.card--warming'));
    applyBalancedCounts(balanceDesktopCards(gap, !narrowTouch, fill), anchor);
    sizeChatReplies(cards.chats, expandedReplies);
    const [left, right] = columns.map(column => column.getBoundingClientRect().bottom);
    const diff = left - right;
    // 左栏由 AI 对话收尾，右栏由计划任务收尾，备份按内容自然排。
    const card = previewCards[Number(diff > 0)];
    const rest = Math.abs(diff);
    // 计划任务收尾时，补的高摊进「接下来」各行之间，不在卡底空一块（TASKCARD1209）
    const plan = card === cards.tasks && parts.tasks.main.offsetHeight ? parts.tasks.main : card;
    if ((fill || lastState?.offline) && rest > 0 && rest <= maxBalancePadding)
      plan.style.minHeight = (parseFloat(getComputedStyle(plan).height) + rest) + 'px';
  }
  // —— 首次打开，数到的那一下（M230）：正文当场换好，各卡从上一帧画着的高度平滑长到真高度，后面的卡跟着挪，页顶那条一起收走。
  // body.live-arriving 在等首份读数时挂着，首页正文画上 2 秒后摘掉，平时刷新不走这里。
  // 从下一层回来、带 #卡名 或 ?item= 进来的照旧一次到位；等数时已经往下翻的也不动，眼前那张卡留在原处。
  const growth = new Map(), drawn = new Map();   // 正在长的；上一帧画出来的卡高
  const drawnSizes = new ResizeObserver(rows => { for (const { target } of rows) drawn.set(target, target.offsetHeight); });
  const arriving = () => document.body.classList.contains('live-arriving');
  const still = () => !arriving() || scrollY >= 1 || settling() || document.body.classList.contains('live-unreadable');
  let reader = null;
  function awaitArrival() {
    document.body.classList.add('live-arriving');
    for (const card of mainCards) drawnSizes.observe(card);
    window.addEventListener('scroll', stopGrowing, { passive: true });
    U.connection.leave = (box, drop) => {
      if (still()) { keepReader(); drop(); }
      else grow(box, [{ height: box.offsetHeight + 'px' }, { height: 0, marginBlock: 0, paddingBlock: 0, opacity: 0 }], { drop });
    };
  }
  function endArrival() {
    document.body.classList.remove('live-arriving');
    drawnSizes.disconnect();
    window.removeEventListener('scroll', stopGrowing);
  }
  function grow(box, frames, more) {
    const css = getComputedStyle(root), animation = box.animate(frames, {
      duration: 900 * (parseFloat(css.getPropertyValue('--mo-speed')) || 1), easing: css.getPropertyValue('--mo-move').trim() || 'ease' });
    // 让浏览器按时间推进。低帧率下逐帧累加会让卡片在数到后仍被旧高度截住。
    growth.set(box, { animation, ...more });
    animation.onfinish = () => {
      if (growth.get(box)?.animation !== animation) return;
      growth.delete(box);
      more.drop?.();
    };
  }
  function settleGrowth() {
    for (const { animation, drop } of growth.values()) { animation.cancel(); drop?.(); }
    growth.clear();
    const dy = reader ? reader.card.getBoundingClientRect().top - reader.top : 0;
    reader = null;
    if (Math.abs(dy) > .5) scrollBy({ top: dy, behavior: 'instant' });
  }
  function stopGrowing() {
    if (!growth.size) return;
    keepReader();
    settleGrowth();
  }
  // 往下翻过的人眼前那张：鼠标停着的，没有就挑已经有数的、最靠上还露着一截的
  function keepReader() {
    if (!arriving() || reader || scrollY < 1 || settling()) return;
    const bar = $('topbar').getBoundingClientRect().bottom + 120;
    const [first] = mainCards.map(card => ({ card, top: card.getBoundingClientRect().top, rank: card.matches(':hover') ? 0 : card.classList.contains('is-fogged') ? 2 : 1 }))
      .filter(({ card, top }) => top < innerHeight && top + card.offsetHeight > bar)
      .sort((a, b) => a.rank - b.rank || a.top - b.top);
    reader = first || null;
  }
  function growHome() {
    if (still()) { settleGrowth(); return; }
    reader = null;
    for (const { card, to, near } of mainCards.map(card => ({ card, to: card.offsetHeight, near: card.getBoundingClientRect().top < innerHeight * 2 }))) {
      const going = growth.get(card), from = drawn.get(card);
      if (going?.to === to) { going.animation.effect.target = card; continue; }
      going?.animation.cancel();
      growth.delete(card);
      if (!near || !from || Math.abs(from - to) < 4) continue;   // 离屏幕远的直接到位
      grow(card, [from, to].map(height => ({ height: height + 'px', minHeight: height + 'px', gridTemplateRows: 'minmax(0, 1fr)' })), { to });
    }
  }
  function fitCard(id, counts = shown, card = cards[id], p = parts[id]) {
    const [rows, done] = previewGroups(card), [key] = cardGroups[id];
    const count = id === 'chats' ? Math.min(counts[key], activeCap()) : counts[key];
    rows.forEach((row, i) => { row.hidden = i >= count && !(id === 'needs' && row.querySelector('details[open]')); });
    if (id === 'needs') compactMore(id, p.more, needsTotal - Math.min(count, rows.length), '条');
    if (id === 'backups') compactMore(id, p.more, Number(card.dataset.homeTotal) - Math.min(count, rows.length), '类没备齐');
    if (id === 'automation') p.more.hidden = count > 0 || !rows.length;
    if (id !== 'chats') return;
    for (const row of done.slice(0, counts.done)) if (row.parentElement !== p.done) p.done.append(row);
    for (const row of done.slice(counts.done).reverse()) if (row.parentElement === p.done) p['recent-rest'].prepend(row);
    p['recent-more'].hidden = done.length <= counts.done;
    const visibleOf = list => directRows(list).filter(row => !row.hidden).length;
    const workingShown = visibleOf(p.working);
    const waitingShown = visibleOf(p.waiting);
    const stoppedShown = visibleOf(p.stopped);
    const doneShown = directRows(p.done).length;
    p['working-label'].hidden = !workingShown;
    p.working.hidden = !workingShown;
    p['waiting-label'].hidden = !waitingShown;
    p.waiting.hidden = !waitingShown;
    p['stopped-label'].hidden = !stoppedShown;
    p.stopped.hidden = !stoppedShown;
    p['done-label'].hidden = !doneShown;
    p.done.hidden = !doneShown;
    p.empty.hidden = !chatAllZero || workingShown > 0 || waitingShown > 0 || stoppedShown > 0 || doneShown > 0;
    // 活跃态“还有 N 个对话”紧跟活跃区末尾，空闲态“还有 N 个停下没归档”紧跟停下区末尾，均不排到已完成后面。
    const overflow = chatMode === 'active'
      ? Math.max(chatActiveTotal - (workingShown + waitingShown), 0)
      : Math.max(chatStoppedTotal - stoppedShown, 0);
    const moreAfter = chatMode === 'active'
      ? (waitingShown ? p.waiting : p.working)
      : p.stopped;
    if (moreAfter.nextElementSibling !== p.more) moreAfter.after(p.more);
    compactMore(id, p.more, overflow, chatMode === 'active' ? '个对话' : '个停下没归档', chatMode === 'active' ? '' : '#stopped');
  }
  function applyCounts(counts) {
    shown = counts;
    for (const id of Object.keys(cardGroups)) fitCard(id);
  }
  function measurePreview(card, width) {
    // 同宽副本走正式的预览显示规则，计入插画最小高度、「还有」换行和折叠提示。
    const clone = card.cloneNode(true), id = card.id, keys = cardGroups[id], heights = new Map();
    Object.assign(clone.style, { position: 'absolute', visibility: 'hidden', width });
    const p = Object.fromEntries([...clone.querySelectorAll('[data-part]')].map(el => [el.dataset.part, el]));
    p.more ??= clone.querySelector('.card__body > a.more');
    if (p['recent-more']) p['recent-more'].open = false;
    card.parentElement.append(clone);
    const keyOf = counts => keys.map(key => counts[key]).join(',');
    const fit = counts => fitCard(id, counts, clone, p);
    const adjust = () => { if (id === 'chats') sizeChatReplies(clone); };
    const read = counts => heights.set(keyOf(counts), clone.getBoundingClientRect().height);
    return { clone, fit, adjust, read, height(counts) {
      const key = keyOf(counts);
      if (!heights.has(key)) { fit(counts); adjust(); read(counts); }
      return heights.get(key);
    } };
  }
  function measureDefaults(previews) {
    const rounds = Math.max(...previews.map(p => p.cases.length));
    // 同一轮先摆好各卡，再一起量。每种条数用原样量出的高度来配平。
    for (let i = 0; i < rounds; i++) {
      const batch = previews.filter(p => p.cases[i]);
      for (const p of batch) p.fit(p.cases[i]);
      for (const p of batch) p.adjust();
      for (const p of batch) p.read(p.cases[i]);
    }
  }
  function balanceDesktopCards(gap, allowOverflow, fill) {
    const layout = columns.map(column => [...column.children]), previews = [];
    const sizes = layout.map(items => items.map(card => cardGroups[card.id] ? getComputedStyle(card).width : card.getBoundingClientRect().height));
    const keepTaskPreview = narrowBoard.matches || navigator.maxTouchPoints > 0 && screen.width <= 1024;
    const available = Object.fromEntries(Object.entries(cardGroups).flatMap(([id, keys]) => {
      const groups = previewGroups(cards[id]);
      return keys.map((key, i) => [key, keepTaskPreview && key === 'tasks'
        ? Math.min(defaultCounts.tasks, groups[i].length)
        : key === 'active' ? Math.min(activeCap(), groups[i].length)
        : groups[i].length]);
    }));
    const keys = Object.keys(available);
    const candidate = counts => {
      const [left, right] = measured.map(items => items.reduce((sum, height) => sum + height(counts), (items.length - 1) * gap));
      const diff = left - right, rows = keys.reduce((sum, key) => sum + counts[key], 0);
      return { counts, diff, gap: Math.abs(diff), height: Math.max(left, right), rows };
    };
    const better = (a, b) => !b || Number(a.gap > alignTolerance) < Number(b.gap > alignTolerance) ||
      (a.gap <= alignTolerance && b.gap <= alignTolerance
        ? a.rows > b.rows || a.rows === b.rows && a.gap < b.gap
        : a.gap > alignTolerance && b.gap > alignTolerance && (a.gap < b.gap || a.gap === b.gap && a.rows > b.rows));
    // 补短栏就够，不为多露几行同时把两边拉长。
    const fits = c => c.gap <= (fill ? maxBalancePadding : alignTolerance);
    const betterPreview = (a, b) => {
      if (!b || !fill || !fits(a) && !fits(b)) return better(a, b);
      if (fits(a) !== fits(b)) return fits(a);
      const space = a.height + a.gap - b.height - b.gap;
      return space < 0 || space === 0 && better(a, b);
    };
    const max = key => Math.min(available[key], defaultCounts[key]);
    // 在干的对话不拿来配平高度：最多 5 行一直列全。
    // 在线时备份保持定稿的三项预览；断线时沿用原先的伸缩范围。
    const min = key => key === 'active' || key === 'backups' && !lastState?.offline
      ? max(key) : Math.min(available[key], previewRange[key][0]);
    // 计划任务「接下来」第一格占一整行、其余两列：一次补一行两项，摆单数格或全部（TASKCARD1209）。
    const whole = (key, n) => key !== 'tasks' || n % 2 || !n || n === available[key];
    const options = Object.fromEntries(keys.map(key => {
      const values = [];
      for (let n = max(key); n >= min(key); n--) {
        if ((key !== 'autoWaiting' || n === max(key) || n === 0) && whole(key, n)) values.push(n);
      }
      return [key, values];
    }));
    const measured = layout.map((items, column) => items.map((card, i) => {
      const size = sizes[column][i], localKeys = cardGroups[card.id];
      if (!localKeys) return () => size;
      const probe = measurePreview(card, size);
      const cases = localKeys.reduce((rows, key) => rows.flatMap(counts => options[key].map(n => ({ ...counts, [key]: n }))), [{}]);
      previews.push({ ...probe, cases });
      return probe.height;
    }));
    const defaults = [];
    let best;
    function searchDefault(index, counts) {
      if (index === keys.length) {
        const c = candidate(counts);
        if (betterPreview(c, best)) best = c;
        if (allowOverflow && !fits(best)) defaults.push(c);
        return;
      }
      const key = keys[index];
      for (const n of options[key]) searchDefault(index + 1, { ...counts, [key]: n });
    }
    try {
      measureDefaults(previews);
      searchDefault(0, {});
      if (!allowOverflow || fits(best)) return best.counts;
      // 只给短侧加行。右栏可以接着给另一张卡加行，按超出的总条数逐层找。
      const queue = [], seen = new Set();
      const grow = (c, id, side, extra) => {
        for (const key of cardGroups[id] || []) if (c.counts[key] >= (options[key][0] ?? max(key)) && c.counts[key] < available[key]) {
          const counts = { ...c.counts, [key]: Math.min(c.counts[key] + (key === 'tasks' ? 2 : 1), available[key]) };
          const token = keys.map(k => counts[k]).join(',');
          if (!seen.has(token)) { seen.add(token); queue.push({ ...candidate(counts), id, side, extra }); }
        }
      };
      for (const c of defaults) {
        const short = Number(c.diff > 0);
        for (const card of layout[short]) grow(c, card.id, short, 1);
      }
      let aligned;
      for (let i = 0; i < queue.length; i++) {
        const c = queue[i];
        if (aligned && c.extra > aligned.extra) break;
        if (betterPreview(c, best)) best = c;
        if (fits(c)) {
          const beyond = Number(c.diff > 0) !== c.side && c.gap > 0;
          if (!aligned || (fill ? betterPreview(c, aligned) : c.gap < aligned.gap || c.gap === aligned.gap && !beyond && aligned.beyond)) aligned = { ...c, beyond };
        } else if (!aligned && Number(c.diff > 0) === c.side) {
          if (c.side === 1) {
            for (const card of layout[1]) grow(c, card.id, 1, c.extra + 1);
          } else grow(c, c.id, 0, c.extra + 1);
        }
      }
      return (aligned || best).counts;
    } finally {
      previews.forEach(({ clone }) => clone.remove());
    }
  }
  function applyBalancedCounts(counts, anchor) {
    const resized = Object.keys(counts).some(key => counts[key] !== shown[key]);
    if (!resized) return;
    const hidesVisible = scrollY > 0 && Object.entries(cardGroups).some(([id, keys]) =>
      previewGroups(cards[id]).some((rows, i) => rows.slice(counts[keys[i]], shown[keys[i]]).some(row => {
        const top = row.getBoundingClientRect().top;
        return top >= 95 && top < innerHeight - 30;
      })));
    const update = hidesVisible ? apply => apply() : anchor, focused = document.activeElement;
    update(() => {
      applyCounts(counts);
      if (focused?.isConnected && !focused.closest('[hidden]')) focused.focus({ preventScroll: true });
    });
  }
  window.addEventListener('resize', balanceHome);
  const notices = $('notices');
  const ISSUE_SECTIONS = [['fixing', 'AI 在修'], ['queued', '排着'], ['none', '没人接手']];

  // 每块先搭好骨架（只搭一次），以后只换里面变了的地方
  const SHELL = {
    needs: `<p class="card__head" data-part="head"></p>
      <div class="needs-focus">
      <ul class="rows" data-part="main"></ul>
      <ul class="rows" data-part="messages" hidden></ul>
      <p class="row__sub needs-summary" data-part="summary"></p>
      </div>
      <button class="more" type="button" data-part="more" hidden></button>
      <div class="card__foot" data-part="foot">
        <button class="more" type="button" data-part="closed" hidden></button>
      </div>
      <p class="row__sub" data-part="issues" hidden></p>
      <div data-part="issue-fold" hidden>${ISSUE_SECTIONS.map(([key]) => `<div class="fold" id="needs-issues-${key}" inert aria-hidden="true"><ul class="rows"></ul></div>`).join('')}</div>`,
    chats: `<p class="card__head" data-part="head"></p>
      <p class="row__sub chat-background" data-part="background" hidden></p>
      <div data-part="sources" style="overflow-wrap:anywhere" hidden></div>
      <span class="part" data-part="working-label" hidden></span>
      <ul class="rows" data-part="working"></ul>
      <span class="part" data-part="waiting-label" hidden></span>
      <ul class="rows" data-part="waiting"></ul>
      <span class="part" data-part="stopped-label" hidden></span>
      <ul class="rows" data-part="stopped"></ul>
      <p class="row__sub chat-empty" data-part="empty" hidden></p>
      <span class="part" data-part="done-label" hidden></span>
      <ul class="rows" data-part="done"></ul>
      <details data-part="recent-more" hidden><summary class="more">再看已完成的 <span class="more__chev">›</span></summary><ul class="rows" data-part="recent-rest"></ul></details>
      <button class="more" type="button" data-part="more" hidden></button>`,
    computer: `<p class="card__head" data-part="head" data-steady></p>
      <dl class="kv" data-part="kv"></dl>
      <dl class="kv kv--lines" data-part="lines"></dl>
      <div class="kv-restart" data-part="restart" hidden></div>
      <p class="row__sub" data-part="why" hidden></p>`,
    phone: `<p class="card__head" data-part="head"></p><dl class="kv" data-part="kv"></dl><p class="card__note" data-part="note"></p>`,
    ...Object.fromEntries(['backups', 'tasks', 'automation'].map(id => [id,
      `<p class="card__head" data-part="head"></p><div class="hc-body" data-part="lead"></div>
      <ul class="hc-rows" data-part="fixed"></ul>${id === 'tasks' ? '<div class="hc-plan"><p class="hc-plan__head" data-part="plan"></p><ul class="hc-rows" data-part="main"></ul></div>' : '<ul class="hc-rows" data-part="main"></ul>'}
      ${id === 'backups' ? '<a class="more" data-part="more" hidden></a>' : id === 'automation' ? '<p class="hc-fold" data-part="more" hidden></p>' : ''}
      <p class="card__note hc-foot" data-part="summary" hidden></p>`])),
    ...Object.fromEntries(['agents','ledger'].map(id => [id,
      '<p class="card__head" data-part="head"></p><div class="b6-body" data-part="batch"></div>'])),
    projects: `<p class="card__head" data-part="head"></p><ul class="rows project-changes" data-part="changes"></ul>
      <p class="row__sub" data-part="changes-status" hidden></p>
      <button class="more" type="button" data-part="more-changes" hidden>${wrapPhrases(['全部变化', '近 7 天 <span class="more__chev">›</span>'])}</button>
      <div class="fold" data-part="changes-box"><div><ul class="rows project-changes"></ul><button class="more" type="button" hidden>再看一些 ›</button></div></div>
      <div class="project-groups" data-part="main"></div>
      <nav class="card__foot project-footer" aria-label="项目卡相关入口">
        <div style="display:flex;flex:auto;flex-wrap:inherit;align-items:inherit;gap:inherit">
          <a class="more" data-part="artifacts" hidden></a>
          <a class="more" data-part="unpushed" hidden></a><a class="more" data-part="frozen"></a>
          <span data-part="published" hidden></span>
        </div>
      </nav>`,
  };
  const parts = {};
  for (const id of IDS) {
    const body = cards[id].querySelector('.card__body');
    if (SHELL[id]) {
      body.innerHTML = keepWords(SHELL[id]);
      body.querySelector('[data-part="head"]').insertAdjacentHTML('afterend', '<p class="row__sub" data-part="gap" hidden></p><p class="row__sub" data-part="status" hidden></p>');
    }
    if (!SHELL[id]) {
      const head = body.querySelector('[data-part=head]');
      paintHTML(head, head.innerHTML, false);
    }
    parts[id] = Object.fromEntries([...body.querySelectorAll('[data-part]')].map((el) => [el.dataset.part, el]));
  }

  for (const id of ['needs', 'chats']) {
    let more = parts[id].more;
    if (more) { const a = document.createElement('a'); a.className = more.className; more.replaceWith(a); parts[id].more = more = a; }
    else { more = document.createElement('a'); more.className = 'more'; cards[id].querySelector('.card__body').append(more); parts[id].more = more; }
  }
  parts.chats['recent-more'].addEventListener('toggle', balanceHome);
  // 按下之后仍按新状态重排。松开时目标变了，只认仍在卡里的原链接。
  const chatTarget = el => el.closest('a[href],button,summary') || el.closest('.row[data-key]')?.querySelector('a.home-detail-link');
  let chatPress;
  cards.chats.addEventListener('pointerdown', e => {
    const target = chatTarget(e.target);
    chatPress = e.button === 0 && target && { target, header: parts.chats.head.contains(target), href: target.href, x: e.clientX, y: e.clientY };
  });
  cards.chats.addEventListener('pointercancel', () => { chatPress = null; });
  cards.chats.addEventListener('click', e => {
    const press = chatPress;
    chatPress = null;
    if (!press || !e.detail || !press.cancelled && press.target === chatTarget(e.target) && press.target.href === press.href) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!press.cancelled && press.href && Math.hypot(press.x - e.clientX, press.y - e.clientY) < 8 &&
        !window.getSelection()?.toString().trim()) {
      const original = [...cards.chats.querySelectorAll('a[href]')].find(link => link.href === press.href);
      if (original) original.click();
      else if (press.header) location.assign(press.href);
    }
  }, true);
  const paintChatHead = html => paintHTML(parts.chats.head, html, 'opacity');
  cards.chats.addEventListener('click', event => {
    const button = event.target.closest('.chat-preview__toggle');
    if (!button) return;
    const id = button.closest('.row').dataset.key;
    if (!expandedReplies.delete(id)) expandedReplies.add(id);
    sizeChatReplies(cards.chats, expandedReplies);
    balanceHome();
  });
  document.fonts.ready.then(balanceHome);
  document.fonts.addEventListener('loadingdone', balanceHome);
  parts.needs.main.addEventListener('toggle', balanceHome, true);
  function compactMore(id, more, n, unit, hash = '') {
    more.hidden = !(n > 0); more.href = href(id) + hash;
    const text = `还有 ${n} ${unit} ›`;
    paintHTML(more, id === 'backups' ? `<span>${text}</span>` : text, more === parts[id].more);
  }
  // 卡片和卡内读数分别写清是哪一项；有读口已经安排的重读时间才接倒数。
  function readStateText(d, arrived, name, why = '') {
    const failed = d?.read_error || lastState?.readFailed;
    if (!arrived && !failed && !lastState?.warming) return U.waitWord;
    // 只写还没到的那次：数据回调比状态回调先到时，手上的 nextAt 可能是上一轮的、已经过了
    return U.waitMissing(lastState?.nextAt, why || `${name}${failed ? '这次' : ''}没读到`, failed);
  }
  function statusReadNotice(d, arrived, name) {
    if (lastState?.offline) return null;
    if (!d?.read_error && !lastState?.readFailed && (d?.q === 'warming' || !arrived && lastState?.warming)) return U.waitWord;
    const gap = String(U.fieldText(d?.gap ?? '', viewer) || '').trim();
    const why = gap && !/没读到|读不到|没读全|状态不明/.test(gap) && !U.isMissingText(gap) && !U.isCutoffNote(gap) ? gap : '';
    return readStateText(d, arrived, name, why);
  }
  const showHomeReadNotice = () => !lastState?.publicPaused && !lastState?.conn?.homePublication;
  const homeReadNotice = () => statusReadNotice(null, false, '实况首页') ?? U.offlineCardText();
  function emptyCard(id, d, readNotice = null) {
    if (id === 'computer') window.showRestart.clear(true);
    const card = cards[id], p = parts[id], warming = d?.q === 'warming';
    card.classList.add('card--empty'); card.classList.toggle('card--warming', warming);
    // 行由列表单独更新，旧的空字符串标记不能代替本次清空。宽度变化也不能重画已撤回的时间条。
    for (const list of card.querySelectorAll('.rows,.hc-rows')) { list.replaceChildren(); delete list._html; }
    (p.lead || p.batch)?._runWidth?.disconnect();
    if (id === 'chats') { chatMode = 'idle'; chatActiveTotal = 0; chatStoppedTotal = 0; chatAllZero = false; }
    if (id === 'needs') needsTotal = 0;
    delete card.dataset.homeTotal;
    card.removeAttribute('aria-label');
    card.querySelectorAll('.card__head[title],.card__note[title]').forEach(el => el.removeAttribute('title'));
    const named = id === 'chats', name = addressed(NAME[id]);
    const statusCard = ['backups', 'tasks', 'automation'].includes(id);
    const caption = statusCard ? name : d?.text || `${name} · ${d?.read_error ? U.againWord : U.waitWord}`;
    // 电脑连不上、这块又没存下来：标题照常写卡名，下面一行灰色小字说没存下来；卡名不在这句里再写一遍，每张卡同一个字号（r83 返修）
    // AI 对话卡分清还在路上、回包到了没数、读失败三种，带几点再读（M1568）；对话卡断线照原样
    const gone = (named || !warming) && !!lastState?.offline;
    const text = gone ? U.offlineCardText() : named ? (typeof d?.text === 'object' && d.text ? d.text : statusReadNotice(d, !!d, name)) : warming ? U.waitWord : caption;
    const header = U.head(name, { lamp: false, href: href(id) });
    const head = readNotice !== null ? header + (readNotice ? `<br><span class="row__sub">${esc(readNotice)}</span>` : '') : named ? chatCardHead({ marker: typeof text === 'object' && text, url: href('chats'), showArrow: false }) + `<br><span class="row__sub">${U.fieldHtml(typeof text === 'string' ? text : '', { name })}</span>`
      : gone ? U.head(name) + `<br><span class="row__sub">${esc(text)}</span>`
      : d?.read_error && !d.text ? header + `<br><span class="row__sub">${U.waitMissingHtml(lastState?.nextAt, `${name}这次没读到`, true)}</span>` : cardHead(text, name);
    if (named) paintChatHead(head);
    else paintHTML(p.head, head);
    // 项目变化折叠的内框和翻页按钮是常驻结构；等数时只藏起来，读回来仍用原来的展开入口。
    for (const [key, el] of Object.entries(p)) if (key !== 'head') { if (!['more-changes', 'changes-box', 'issues', 'issue-fold'].includes(key) && !el.querySelector?.('[data-part]')) paintHTML(el, ''); el.hidden = true; }
    if (!statusCard) paintStatus(id, d);
    else Light.tone(card, 'off');
  }

  // —— 第一次读或电脑离线且没有数时，各卡留标题并沿用加载雾；数到了由糊变清 ——
  const NAME = Object.fromEntries(PAGES.map(p => [p.id, p.name || p.id]));
  let projectLooks = null;
  const LINES = { needs: 3, chats: 3, computer: 3 };
  const reads = Object.fromEntries(HOME_IDS.map((id) => {
    const body = cards[id].querySelector('.card__body');
    if (id === 'ledger' || id === 'projects') body.classList.add('fog-bare');   // 没灯的卡：雾里也不摆灯
    return [id, U.reading(body, { ghost: name => U.ghost.card(LINES[id] || 2, name), name: NAME[id], publicName: id === 'needs' ? U.addressed(NAME[id], 'public') : '', slow: id === 'needs' })];
  }));

  // 灯由后端给定；行灯使用该行自己的状态。
  const day = value => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(value));
  const timed = value => Number.isFinite(Date.parse(value));
  const blockAt = d => Object.hasOwn(d || {}, 'source_at') ? d.source_at : d?.at;
  // 是不是今天按眼下的时刻比，不拿数据包自己的时刻比：首屏先画和数据到了以后再画，写法一样；不是今天的一定带日期。
  const recordStamp = (value, precision) => {
    if (!timed(value)) return '';
    if (source === 'fallback' || lastState?.offline || !home && lastState?.meta?.source === 'fallback')
      return U.time(value, precision) ? window.Live.stamp(value, true) : day(value);
    const d = day(value), nowDay = day(window.Live?.clock?.() ?? Date.now());
    const datePart = d.slice(0, 4) !== nowDay.slice(0, 4) ? d : U.date(value);
    return join([d !== nowDay && datePart, U.time(value, precision)]).replace(' · ', ' ') || datePart;
  };
  const reconnecting = '连不上，正在重连';
  const cardBody = id => cards[id].querySelector('.card__body');
  const readingNote = (id, value) => U.blockNote(cardBody(id), timed(value) ? { fallbackNote: `这是 ${recordStamp(value)} 的数。` } : null, keepWords);
  // AI 对话卡手上是上次的数时（M1568）：卡头已经写着这些数自己的时刻（“几点记录”“截至几点”）就不再写；没写才写“这是 HH:MM 的数。”，时刻用对话自己的采时
  const chatsOldNote = () => /\d{1,2}:\d{2}/.test(parts.chats.head?.textContent || '') ? U.blockNote(cardBody('chats'), null) : readingNote('chats', cutoffAt('chats', home?.chats));
  const chatHistoryReady = d => Number.isInteger(d?.board?.columns?.archived?.total) ||
    [d, d?.last_counts].some(sample => sample?.done72 != null && timed(sample.window?.to));
  const cardWarming = (id, data) => data?.q === 'warming' && !(id === 'chats' && chatHistoryReady(data));
  const warmingHome = ['needs', 'chats', 'computer', 'phone', 'agents', 'projects', 'tasks', 'automation'];
  const homeWaiting = s => !s?.offline && !!(s?.warming || s?.data && s.conn?.stage === 'retrying');
  function hasCardData(id, d) {
    if (!d || cardWarming(id, d) || id === 'computer' && computerHidden(d, viewer)) return false;
    if (id === 'chats') return chatHistoryReady(d) || d.board?.columns || d.unconnected_source_count === null || Number.isInteger(d.unconnected_source_count) && d.unconnected_source_count > 0 || [d.running, d.waiting, d.done72, d.last_counts?.running, d.last_counts?.done72, d.running_sample?.n].some(v => v != null) || [...d.active || [], ...d.recent || [], ...d.fallback || []].length > 0;
    if (id === 'backups') return Array.isArray(d.card?.rows) || (d.summary?.sets ?? d.sets) != null || (d.items || []).length > 0 || d.restore?.some(set => set.points?.length || set.failed_points?.length);
    if (id === 'needs') return d.counts != null || (d.items || []).length > 0;
    if (id === 'automation') return hasAutomation(d);
    if (id === 'tasks') return !!d.card || d.readable_total != null;
    if (id === 'agents') return !!d.today || Array.isArray(d.providers);
    if (id === 'ledger') return Object.hasOwn(d, 'new_ledger') || d.open != null || d.summary?.open != null || d.items?.length > 0;
    if (id === 'projects') return !!d.recent_artifacts?.href || d.total != null || d.active != null || d.frozen != null || d.items?.length || d.changes?.length;
    if (id === 'phone') return d.state === 'offline' || !!d.link?.route || !!d.received?.last_at || (d.metrics || []).some(m => m.value != null);
    return !!d.why || typeof d.text === 'object' && !!d.text || /开机|主机开了|\d\s*(?:℃|°C)/.test(d.text) || (d.metrics || []).some(computerHasValue) || Number.isFinite(home?.screen?.uptime);
  }
  const urgent = it => it.is_urgent_notice === true || it.level === 'important' || ['red', 'yellow'].includes(it.light);
  const isLower = (object, key) => [object, object?.[key]].some(o => o?.lower_bound === true || o?.at_least === true || o?.isPartial === true) || (Array.isArray(object?.partial) ? object.partial.includes(key) : object?.q === 'partial');
  const quantity = (object, key, format = String) => { if (object?.q === 'warming') return U.waitWord; if (object?.[key] == null) return U.collectionText(object?.label || '', object, null, key); const text = U.collectionText('', object, format(object[key]), key); return isLower(object, key) && !/^(至少\s*|不到)/.test(text) ? `至少 ${text}` : text; };
  const cardHead = (text, name, options) => {
    if (Array.isArray(text)) return cardHead(text.filter(v => !v || typeof v !== 'object').filter(Boolean).join(' · '), name, options) + text.filter(v => v && typeof v === 'object').map(v => `<span class="head__marker">${U.fieldHtml(v, { name, kind: viewer })}</span>`).join('');
    if (text && typeof text === 'object') return U.head(name, options) + `<span class="head__marker">${U.fieldHtml(text, { name, kind: viewer })}</span>`;
    const pieces = sp(text).split(' · '), cutoff = pieces.filter(U.isCutoffNote);
    const gap = pieces.filter(s => !cutoff.includes(s) && (U.isMissingText(s) || /暂时读不到|没存下来/.test(s))), known = pieces.filter(s => !gap.includes(s) && !cutoff.includes(s));
    const note = [...gap, ...cutoff];
    const named = ['电脑', 'AI 自动任务账本', '项目'].includes(name);
    // arrowInTail：箭头放进最后一段，跟住末尾的词，不在窄栏里单独掉一行（手机卡）。
    const head = U.head((named ? [name, ...known, ...note] : known).filter(Boolean).join(' · ') || name, options)
      .replace(/(<span class="head__tail">)([\s\S]*?)(<\/span>)(<span class="head__tail">›<\/span>)/, (_, start, tail, end, arrow) => {
        const phrases = tail.split(' · ');
        if (!options?.arrowInTail) return start + wrapPhrases(phrases) + end + arrow;
        phrases[phrases.length - 1] = U.withChevron(phrases.at(-1), true).replace(/ ›<\/span>$/, `${arrow}</span>`);
        return start + wrapPhrases(phrases) + end;
      });
    return head + (!named && note.length ? `<br><span class="row__sub">${textPhrases(note)}</span>` : '');
  };
  const daysText = n => n < 1 ? '不到 1 天' : n < 365 ? `${Math.round(n)} 天` : `${Math.round(n / 365)} 年`;
  const waitDays = (it, end) => {
    if (!it.waiting_at && Number.isInteger(it.age_days) && it.age_days >= 0) return it.age_days;
    const days = (Date.parse(end) - Date.parse(it.waiting_at || it.born || it.episode_at)) / 86400000;
    return Number.isFinite(days) ? Math.max(0, Math.floor(days)) : null;
  };
  const waitText = n => n === 0 ? '不到 1 天' : `${n} 天`;
  const projectCount = d => d.active == null ? U.collectionText("在用项目数", d) : `${quantity(d, 'active')} 个在用`;
  const statContainers = d => [d, d?.counts, d?.summary, d?.summary?.drive, d?.traffic, d?.storage_growth_top, d?.outcomes7, ...(d?.metrics || [])].filter(Boolean);
  const cardTone = (id, d, status = U.status(d)) => ['ledger', 'projects'].includes(id) ? 'none' : status.tone;
  function projectGroups(items = []) {
    // 带 group: "personal" 的在用项目进“个人”组，排在日用、偶用之间（本人 11-27 批准）；其余照旧按 phase
    const groups = { daily: [], personal: [], occasional: [], archived: [], unknown: [] };
    // 这几对在分组前对调位置，日用前排照旧露这几个；其中一个分进个人组时，另一个仍站它原来的位子
    const list = [...items];
    for (const [first, second] of [
      ['ai-cli-profile-manager', 'pcconfig'],
      ['career-development', 'passwordcenter'],
      ['codex-memory', 'localocr'],
    ]) {
      const a = list.findIndex(item => item.id === first);
      const b = list.findIndex(item => item.id === second);
      if (a >= 0 && b >= 0) [list[a], list[b]] = [list[b], list[a]];
    }
    for (const item of list) groups[item.group === 'personal' && item.phase !== 'archived' ? 'personal' : ['daily', 'occasional', 'archived'].includes(item.phase) ? item.phase : 'unknown'].push(item);
    return groups;
  }
  function projectIcon(it) {
    // 复用 live-board / live-route 的线条路径，不带徽章底色。
    const paths = {
      project: '<path d="M12 3.4l7.6 4v9.2L12 20.6l-7.6-4V7.4z"/><path d="M4.4 7.4L12 11.4l7.6-4M12 11.4v9.2"/>',
      ai: '<path d="M12 3 3 7.5l9 4.5 9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
      computer: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.2"/><rect x="9.6" y="9.6" width="4.8" height="4.8" rx=".8"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>',
      network: '<path d="M3.6 9.4a12 12 0 0 1 16.8 0M6.6 12.6a7.6 7.6 0 0 1 10.8 0M9.6 15.7a3.4 3.4 0 0 1 4.8 0"/><circle cx="12" cy="18.6" r="1.2"/>',
      media: '<path d="M8.4 5.6v12.8L18.6 12z"/>',
      note: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
      rocket: '<path d="M9 15C9 9 14 4 21 3c0 7-5 12-11 12l-4-4 3-2m6 6-2 4-3-4M7 16l-4 5 5-2"/><circle cx="15.5" cy="8.5" r="1.5"/>',
      school: '<path d="m2 9 10-5 10 5-10 5-10-5Zm4 2v6c3 3 9 3 12 0v-6m4-2v7"/>',
      notebook: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8m-8 4h5"/>',
      archive: '<path d="M5 4h14l2 9v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5l2-9Zm-2 9h5l2 2h4l2-2h5"/>',
      book: '<path d="M12 6C9 4 5 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-2-1-6-1-9 1v14"/>',
      frame: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m4 17 6-6 4 4 2-2 4 4"/><circle cx="16" cy="8" r="1"/>',
      key: '<path d="M14.5 3A5.5 5.5 0 0 0 9 8.5c0 1 .3 2 .8 2.8L3 18v3h3l2-2v-2h2l3.8-3.8A5.5 5.5 0 1 0 14.5 3Z"/><circle cx="16" cy="7" r="1"/>',
      lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v2"/>',
      monitor: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/>',
      wallet: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 8V5l13-2v2m3 6h-5v5h5m-3-2.5h.1"/>',
      pulse: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
      library: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 8v8m4-8v8m4-8 2 8"/>',
      play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/>',
      heart: '<path d="M12 20 4 12a4.8 4.8 0 0 1 8-5 4.8 4.8 0 0 1 8 5Z"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
      pointer: '<path d="M4 19 3 14l4-4h5l4-5a2 2 0 0 1 3 2l-2 4 3 1a2 2 0 0 1 0 4l-6 1-2 4Z"/>',
      controller: '<path d="M8 7h8c3 0 5 4 5 8 0 4-3 4-5 1H8c-2 3-5 3-5-1 0-4 2-8 5-8Zm0 3v4m-2-2h4m5 0h.1m2 2h.1"/>',
      smile: '<circle cx="12" cy="12" r="9"/><path d="M8 13c2 3 6 3 8 0m-7-4h.1m6 0h.1"/>',
      film: '<path d="m3 6 9 7 9-7m-18 5 9 7 9-7"/>',
      shield: '<path d="m12 3 8 4v6c0 4-5 7-8 8-3-1-8-4-8-8V7l8-4Zm-4 9 3 3 5-6"/>',
      house: '<path d="m2 11 10-8 10 8M5 10v10h5v-6h4v6h5V10"/>',
      compass: '<circle cx="12" cy="12" r="9"/><path d="m9 15 2-5 5-2-2 5-5 2Z"/>',
    }, name = U.sp(it.name);
    const icons = {
      agents: 'ai', 'ai-cli-profile-manager': 'rocket', 'career-development': 'school', chineseasr: 'notebook', 'codex-memory': 'archive',
      'daily-preferences': 'book', 'devconfig-backup': 'project', 'emerald-veil': 'frame', key: 'key', localocr: 'lock',
      passwordcenter: 'monitor', 'pc-panel-hub': 'book', pcconfig: 'school', 'personal-finance': 'wallet', 'personal-formal-documents': 'note',
      'personal-health': 'pulse', 'personal-materials': 'library', 'personal-media': 'play', 'phone-collector': 'calendar',
      proxyclean: 'pointer', 'public-project-private-backup': 'ai', 'steam-millennium-config-backup': 'controller', 'sunshine-remote-streaming': 'monitor', timeaudit: 'smile',
      'typora-theme-pack': 'calendar', 'vault-tool': 'archive', 'video-scaffold': 'film', wechatdirect: 'shield', 'wly0829.cn': 'house', wlyaaaaa: 'compass',
    };
    const icon = (typeof projectLooks === 'undefined' ? null : projectLooks?.[window.LiveProjectLook?.key(it.id)]?.icon) || it.icon;
    if (typeof icon === 'string' && /^(?:https?:\/\/|\/)/.test(icon)) return `<img class="project-icon" src="${esc(icon)}" alt="" aria-hidden="true">`;
    const kind = Object.hasOwn(paths, icon) ? icon : icons[it.id?.split('/').at(-1).replace(/^\./, '').toLowerCase()]
      ?? (/AI|智能|助手/i.test(name) ? 'ai' : /电脑|系统|配置|机/.test(name) ? 'computer' : /网络|代理|连接/.test(name) ? 'network' : /音|影|相|媒体/.test(name) ? 'media' : /记录|笔记|日记|记事/.test(name) ? 'note' : 'project');
    return `<svg class="project-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[kind]}</svg>`;
  }
  function newProjectLabel(it) { return it.new === true ? '<span class="tag tag--new">新项目</span>' : ''; }
  function projectTile(it) {
    const changed = it.changed?.at, h = it.headline, amount = U.projectAmount(it, viewer);
    const value = headline(it, amount?.label);
    // 代表数的时刻是“这件事最后一次发生”的（账本最后整理、片子最后变动……）：写那一句，不拿它当整张卡的“数据截至”（M769）
    const moment = window.LiveProjectMoments?.headline(it, true) || '';
    const cutoff = !moment && (h?.at || h?.source_at) && recordStamp(blockAt(h), h?.at_precision);
    const recent = changed && !lastState?.offline && fresh('project-changes', changed) ? '<span class="project-recent">刚改</span>' : '';
    // 访客版项目名整个藏着时，原位用“仅本人可见”小签；下面不重复，箭头及详情入口照旧。
    const n = it.name && typeof it.name === 'object' ? it.name : null;
    const hiddenName = viewer === 'public' && !!n && (U.privateField(n) || n.visibility === 'pending' || n.rewrite === 'pending' && n.value == null && n.text == null);
    const nameNote = !hiddenName && viewer === 'public' && n ? U.fieldHtml({ ...n, text: null, value: null }, { name: '项目名', kind: viewer }) : '';
    // M767：本人版里后台标了 visitor_labels.name 的项目（hidden／rewritten），格子里项目名下面挂同一种小签；访客版只挂其中的“对外换了说法”（M930），没标的不挂
    const nameTag = nameNote || hiddenName ? '' : U.projectNameTag(it, viewer);
    const look = typeof projectLooks === 'undefined' || projectLooks === null ? null : window.LiveProjectLook?.of(it.id, projectLooks);
    const style = look && !look.known ? ` style="background:linear-gradient(135deg,${look.glow[0]},${look.glow[1]})"` : '';
    // AI 百工谱这格的读数是现役规则版本号（E 加数字）：点了去规则页，绿字带箭头（本人 11-24 13:00）
    const rule = it.id === 'agents' && h?.id === 'release' && typeof value === 'string' && /^E\d+$/.test(String(h.value ?? h.text ?? ''));
    const formats = h?.id === 'capability' && h.scope ? '<br>' + (typeof h.scope === 'string'
      ? textPhrases(h.scope.split(' · ')) : U.fieldHtml(h.scope, { name: '输出格式', kind: viewer })) : '';
    const quiet = viewer === 'owner' && U.visitorWholeHidden(it, '$');
    const plain = quiet || (amount && viewer === 'owner') ? U.fieldText(value, viewer) : amount?.text ?? value;
    let reading = rule ? '' : (typeof plain === 'string' ? esc(sp(plain)) : U.fieldHtml(plain, { name: '项目读数', kind: viewer })) + formats;
    if (reading && !quiet && !reading.includes('live-mark')) {
      reading += amount?.tag || U.visitorLabel(h, ['$', 'text', 'value'], '项目读数', viewer);
      reading += U.visitorLabel(h, 'label', '项目读数的名称', viewer);
      if (formats) reading += U.visitorLabel(h, 'scope', '项目支持的输出格式', viewer);
    }
    const projectHref = esc(route(it.href || `/live/project/?id=${encodeURIComponent(it.id)}`));
    const link = hiddenName ? `<div class="home-project-hidden">${projectIcon(it)}${newProjectLabel(it)}${U.visitorPrivateTag('仅本人可见', viewer, '项目名称')}<a class="home-detail-link" href="${projectHref}" aria-label="看项目详情"><span aria-hidden="true">›</span></a></div>`
      : `<a class="home-detail-link" href="${projectHref}">${projectIcon(it)}${newProjectLabel(it)}<span class="project-name">${U.fieldHtml(it.name || it.label || it.title || it.id, { name: '项目', place: 'label', kind: viewer })}</span><span aria-hidden="true">›</span></a>`;
    return `<li class="project-cell" data-key="${esc(it.id)}"${style}>${link}${nameTag ? `<small class="project-mark">${nameTag}</small>` : ''}<small class="project-reading">${rule ? `<a class="b6-go" href="/rules/">${esc(sp(value))} ›</a>${U.visitorLabel(h, ['$', 'value', 'text'], '规则版本号', viewer)}` : reading}</small>${cutoff || moment ? `<small class="project-cutoff">${U.nowrap(moment || `数据截至 ${cutoff}`)}</small>` : ''}${nameNote ? `<small>${nameNote}</small>` : ''}${changed ? `<small class="project-changed">${U.nowrap(`最近改动：${[U.date(changed), U.time(changed)].filter(Boolean).join(' ')}`)}${recent}</small>` : ''}${it.phase == null && it.phase_gap ? `<small>${U.fieldHtml(it.phase_gap, { name: '项目分档', kind: viewer })}</small>` : ''}</li>`;
  }
  function renderProjectGroups(data) {
    projectExtraLinks(data);
    const limit = defaultCounts.projectGroup;
    const moreOpen = key => parts.projects.main.querySelector?.('.project-group--' + key + ' .project-more[open]:not([data-fold-flat])') ? ' open' : '';
    const groups = projectGroups(data.items), labels = { daily: ['日用', U.lineIcon('screen')], personal: ['个人', U.lineIcon('person')], occasional: ['偶用', U.lineIcon('globe')], unknown: ['分档<wbr><span class="live-unit">' + U.waitCell() + '</span>', ''] };
    paintHTML(parts.projects.main, Object.entries(labels).filter(([key]) => groups[key].length).map(([key, [label, icon]]) => {
      const heading = key === 'unknown' ? `<span style="font:inherit;max-width:100%">${label}</span>` : `<span aria-hidden="true">${icon}</span>${label}`;
      return `<section class="project-group project-group--${key}"><h3>${heading}</h3><ul class="project-grid">${groups[key].slice(0, limit).map(projectTile).join('')}</ul>${groups[key].length > limit ? `<details class="project-more" data-fold-count="${groups[key].length - limit}"${moreOpen(key)}><summary>展开（还有 ${groups[key].length - limit} 个）</summary><ul class="project-grid">${groups[key].slice(limit).map(projectTile).join('')}</ul></details>` : ''}</section>`;
    }).join(''));
    const count = Number.isFinite(data.frozen) ? quantity(data, 'frozen') : null;
    paintHTML(parts.projects.frozen, keepWord(`${count == null ? '看冻结项目' : `冻结 ${count} 个`} ›`));
    parts.projects.frozen.href = route('/live/projects/?state=frozen');
  }
  function projectExtraLinks(data) {
    const { unpushed, artifacts } = parts.projects;
    unpushed.hidden = !data?.unpushed?.items?.some(it => it.commits > 0 || it.files > 0);
    if (!unpushed.hidden) {
      unpushed.href = route('/live/projects/#unpushed');
      paintHTML(unpushed, keepWord('本地还有没推的改动 ›'));
    }
    const recent = data?.recent_artifacts;
    artifacts.hidden = !recent?.href;
    // Keep the original inset when this first footer link is absent.
    artifacts.parentElement.style.marginLeft = artifacts.hidden ? '0' : '';
    if (!artifacts.hidden) {
      artifacts.href = route(recent.href);
      const count = recent.count_7d;
      const partial = isLower(recent, 'count_7d') || ['warming', 'unknown', 'partial'].includes(recent.q ?? data.q);
      const amount = !Number.isInteger(count) || partial && !count ? '件数还没读全' : `${partial ? '至少 ' : ''}${count} 件`;
      paintHTML(artifacts, wrapPhrases(['成品', keepWord(`近 7 天 ${amount} ›`)]));
    }
  }


  const KIND = { choose: '要你选', do: '要你做', later: '你放着', know: '要你知道' };
  const allNotUrgent = d => {
    const items = d.items.filter(it => !project || it.project === project);
    return !d.phone && !items.some(urgent) && items.length > 0 && items.every(it => it.kind === 'later' || (it.kind === 'know' || ['choose', 'do'].includes(it.kind) && Object.hasOwn(it, 'due')));
  };
  const MOBILE = { phone: '手机能办', computer: '要在电脑上办', in_person: '要本人到场' };
  const NET = { bilibili: '哔哩哔哩', claude: 'Claude', openai: 'OpenAI' };

  const lamp = data => U.status(data, { small: true }).lamp;
  const tags = (list) => list.filter(Boolean).map(([t, cls]) => `<span class="tag${cls ? ' ' + cls : ''}">${t}</span>`).join('');
  const join = (list) => list.filter(Boolean).map(sp).join(' · ');
  const textPhrases = parts => wrapPhrases(parts.filter(Boolean).map(text => esc(sp(text))));
  function title(it, text, resource) {
    const chat = resource === 'chats';
    const field = { visibility: it.visibility, public: it.public, rewrite: it.rewrite, hidden_what: it.hidden_what, ...(text && typeof text === 'object' ? text : { text }) };
    const hidden = viewer === 'public' && (field.visibility === 'owner' || field.public === 'owner' || field.hidden);
    const words = U.fieldHtml(field, { name: chat ? 'AI 对话' : '事项', place: 'title', kind: viewer }) || (lastState?.offline ? '' : U.collectionText());
    const note = hidden || (field.rewrite === 'pending' || field.hidden) && !field.text && !field.value
      ? U.fieldHtml(field, { name: field.hidden_what || (chat ? '这场对话的内容' : '这件事'), kind: viewer }) : '';
    const url = chat ? route(`/live/chat/?id=${encodeURIComponent(it.id)}`) : href('needs');
    const heading = hidden && chat ? `<span class="row__title">${words}</span>`
      : `<a class="row__title home-detail-link" href="${esc(url)}">${words}</a>`;
    return heading + (note ? `<span class="row__meta">${note}</span>` : '');
  }
  let home = null, at = null, source = null, seen = null, lastState = null, laptopState, homeProject;
  const messageBodies = new Map();
  const newMarks = new Map();
  const fresh = (scope, born, readAt = at, readSource = source) => {
    if (!newMarks.has(scope)) newMarks.set(scope, U.seen(scope, readSource));
    return newMarks.get(scope).isNew(born, readAt) ? tags([['新', 'tag--new']]) : '';
  };
  const headerReturning = U.restoredHeaderPosition();
  if (headerReturning) focused = true;
  const returning = performance.getEntriesByType('navigation')[0]?.type === 'back_forward' || headerReturning;
  // 后退、前进回来时以离开时存下的位置为准：地址里的“#卡片”是当初点进来时的，不再把页面拉回那张卡（M598）。
  const leftAt = returning ? history.state?.liveUI : null;
  const direct = () => !headerReturning && (focusId || (!leftAt && cards[location.hash.slice(1)]));
  const saved = returning && !direct() ? history.state?.liveUI : null;
  let restoreY = saved?.y ?? (returning && !direct() ? history.state?.liveY : null);
  let restoreCard = saved?.homeCard, restoreTimer, paintedRev, pinned = false, netPainted = false;
  function restoreHome() {
    clearTimeout(restoreTimer);
    if (restoreY == null) return;
    const card = restoreCard && cards[restoreCard.key];
    const y = card ? scrollY + card.getBoundingClientRect().top - restoreCard.top : restoreY;
    restoreY = null;
    if (Math.abs(scrollY - y) > .5) scrollTo({ top: y, behavior: 'instant' });
    if (card) pinCard(card, restoreCard.top);
  }
  // 返回总览以后，数据分几次到、卡片跟着长高或换栏：网上的数据画上以后停稳 1.5 秒、本人自己动了或过了 8 秒之前，每一帧都把点开的那张卡留在离开时的位置，
  // 和全站动效缩回去的那一块对上；这段时间里换数据不再按可见那一行顶住位置（M229）。
  function settling() { return restoreY != null || pinned; }
  function pinCard(card, top) {
    if (pinned) return;
    pinned = true;
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'], begin = performance.now();
    let still = begin, last = null;
    const stop = () => { pinned = false; inputs.forEach(type => removeEventListener(type, stop, true)); };
    inputs.forEach(type => addEventListener(type, stop, true));
    const hold = () => {
      if (!pinned) return;
      const now = performance.now(), rect = card.getBoundingClientRect(), offset = Math.round(rect.top + scrollY), height = document.documentElement.scrollHeight;
      if (!last || last.offset !== offset || last.height !== height) { still = now; last = { offset, height }; }
      if (Math.abs(rect.top - top) > .5) scrollBy({ top: rect.top - top, behavior: 'instant' });
      if (netPainted && now - still > 1500 || now - begin > 8000) { stop(); return; }
      requestAnimationFrame(hold);
    };
    hold();
  }
  if (restoreY != null && restoreCard && cards[restoreCard.key]) pinCard(cards[restoreCard.key], restoreCard.top);
  for (const event of ['wheel', 'touchmove', 'keydown']) window.addEventListener(event, e => {
    if (e.type !== 'keydown' || ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) restoreY = null;
  }, { passive: true });
  window.addEventListener('pageshow', e => {
    const saved = history.state?.liveUI;
    if (!e.persisted || !saved || focusId) return;
    restoreY = saved.y;
    restoreCard = saved.homeCard;
    restoreTimer = setTimeout(() => requestAnimationFrame(restoreHome), 650);
  });
  // 返回时先把列表放到完整高度，再恢复位置；逐行长高会把目标位置夹住。
  const paintList = (ul, rows, options) => U.list(ul, rows, { format: html => unitsFor(ul, html), animate: entered && restoreY == null && (focused || !(focusId || home?.focus)), ...options });
  const elapsed = value => lastState?.offline ? recordStamp(value) : U.ago(value, at);

  // —— 等你的事 ——
  function needRow(it, detail = '', end) {
    const loud = it.kind === 'choose' || it.kind === 'do';
    // 卡上不单独放“复制给 AI”，问情况就是复制给 AI（M458，定稿卡-等你的事）
    const actions = (it.actions || []).filter(a => a.intent !== 'done').map(a => a.intent === 'ask' ? { ...a, label: '问情况' } : a);
    const value = (v, label, format = v => v) => v == null ? '' : U.fieldHtml(v && typeof v === 'object' ? { ...v, value: format(v.value) ?? v.value, text: format(v.text) ?? v.text } : format(v), { name: label, kind: viewer });
    let sub = [];
    if (loud) {
      const age = waitDays(it, end);
      sub = [age != null && (age ? `等了 ${waitText(age)}` : '等了不到 1 天'), it.minutes != null && `约 ${it.minutes} 分钟`, it.due && `${U.date(it.due)} 前`, U.itemExplanation(it, 'now', value(U.capText(it.now, 60, true), '为什么'), viewer, true), value(it.mobile, '在哪办', v => MOBILE[v])].filter(Boolean);
      if (!sub.length && !lastState?.offline) sub = [U.collectionText('等待时间、用时和办理说明')];
    }
    if (it.kind === 'later') {
      const from = it.act_from || it.due;
      sub = [from ? `${U.date(from)} 起办` : '有空再办', it.minutes && `约 ${it.minutes} 分钟`];
    }
    const message = it.is_ai_message === true;
    if (it.kind === 'know') sub = [message ? recordStamp(it.episode_at || it.born) : elapsed(it.episode_at || it.born)];
    if (it.rewrite === 'pending' && it.at) sub.push(`${U.date(it.at)} ${U.time(it.at)}`);
    // 标题和来源整句显示，放不下就换行，不按字数截成“…”（M760）
    const origin = U.itemOrigin(it, viewer);
    sub.push(U.itemOriginHtml({ ...origin, mark: origin.mark ? `<span class="head__rewrite">${origin.mark}</span>` : '' }));
    const description = viewer === 'public' && it.visibility === 'owner' ? '' : message ? sub.filter(Boolean).join(' · ') : wrapPhrases(sub.filter(Boolean).map((text, i, parts) =>
      i < parts.length - 1 ? String(text).replace(/。((?:<\/[a-z]+>)*)$/, '$1') : String(text)));
    const fresh = !message && seen.isNew(it.episode_at || it.born, at) ? tags([['新', 'tag--new']]) : '';
    // 本人版给完整版，不挂“仅你可见”；访客版整件藏掉的，本人版挂“访客看不到”（M648）。
    // M684：后台在 visitor_labels 里标了这件事（'$'、text、title）的，照它挂两种签之一；没标的照旧。
    const reworded = it.visibility === 'rewritten' || it.public === 'rewrite';
    const marks = U.itemTitleMark(it, viewer, viewer === 'owner' || reworded ? U.visibilityNote(it, viewer) : '');
    const label = message && typeof it.text === 'string' ? it.text.replace(/^AI\s*留言\s*[｜|:：]\s*/u, '') : it.text;
    const heading = title(it, U.capText(label, Infinity, true), 'items');
    const headingWords = heading.replace(/(?:Chrome 打开|副号|\d{1,2} 月 \d{1,2} 日)(?![^<>]*>)/g,
      word => viewer === 'owner' || word === 'Chrome 打开' ? keepWord(word) : word);
    const linkTag = U.visitorFieldKind(it, 'href') && !U.visitorWholeHidden(it, '$')
      ? ` <span class="head__rewrite">${U.visitorLabel(it, 'href', '事项链接', viewer, '链接')}</span>` : '';
    const buttons = U.goActions(it, loud && !actions.some(a => a.label === '问情况') ? [{ kind: 'copy', label: '问情况', intent: 'ask' }, ...actions] : actions);
    return {
      key: it.id,
      cls: 'row',
      html: `${message ? '' : lamp({ ...it, level: it.light })}<div class="row__text">
          <p class="row__main"><span class="row__kind">${addressed(KIND[it.kind])}</span>${headingWords}${linkTag}${fresh}${marks ? `<span class="head__rewrite">${marks}</span>` : ''}</p>
          ${message ? messageDetail(it, description) : description ? `<p class="row__sub">${description}</p>` : ''}${detail}
        </div>${buttons ? `<div class="row__acts">${buttons}</div>` : ''}`,
    };
  }

  function messageDetail(it, description) {
    if (viewer !== 'owner' && U.visitorWholeHidden(it)) return '';
    const state = messageBodies.get(it.id);
    const body = `<p class="row__sub message-text"${state?.open ? '' : ' hidden'}>${state?.open ? state.text : ''}</p>`;
    return `<div class="row__sub">${description} <button type="button" class="message-full" aria-expanded="${!!state?.open}">全文</button></div>${body}`;
  }
  parts.needs.messages.addEventListener('click', async event => {
    const button = event.target.closest('.message-full');
    if (!button) return;
    const row = button.closest('[data-key]'), id = row.dataset.key;
    const state = messageBodies.get(id);
    if (!state) return;
    state.open = !state.open;
    const paint = () => {
      button.setAttribute('aria-expanded', String(state.open));
      const p = row.querySelector('.message-text');
      p.hidden = !state.open;
      p.innerHTML = state.text;
      balanceHome();
    };
    state.text = state.open ? U.waitLine(U.waitWord, '留言') : '';
    paint();
    if (!state.open) return;
    const read = await window.Live.get(`items/${encodeURIComponent(id)}`, null, null, true).catch(() => null);
    if (state !== messageBodies.get(id) || !state.open || state.kind !== viewer) return;
    const data = read?.data;
    const text = !read?.meta?.publicationRevoked && (!read?.viewer?.kind || read.viewer.kind === viewer) &&
      (viewer === 'owner' || !U.visitorWholeHidden(data)) && data?.explanation?.why?.text;
    state.text = text ? U.fieldHtml(text, { name: 'AI 留言', kind: viewer }) : '没有读到正文，收起再点全文重试。';
    if (row.isConnected && button.isConnected) paint();
    else if (home) redrawNeeds();
  });

  const savedNeed = item => viewer === 'owner' && U.justSaved(item);
  function renderIssueSummary(d, reviews) {
    const p = parts.needs;
    const ready = Number.isInteger(d?.total);
    p.issues.hidden = p['issue-fold'].hidden = !ready;
    if (!ready) return;
    // 先剔除待复跑，再按剩余待修项算可派信息与件数，避免把待复跑混进排着件数（R78 / HOMENEED23）。
    const pending = new Set((reviews?.items || []).map(item => item.id));
    for (const [key] of ISSUE_SECTIONS) {
      for (const item of d[key].items || []) if (item.awaiting_review) pending.add(item.id);
    }
    const groups = {}, rows = [];
    for (const [key] of ISSUE_SECTIONS) {
      groups[key] = (d[key].items || []).filter(item => !pending.has(item.id));
    }
    // 逐件的 next_at 也可能是复查或等回执，不能据此推断何时接手。
    const queue = d.queued, queuedCount = groups.queued.length, at = recordStamp(queue.pickup_at);
    const valid = n => Number.isInteger(n) && n > 0 && n <= queuedCount;
    const n = queue.pickup_count, scheduled = queue.pickup_total;
    const known = valid(scheduled) ? `${scheduled} 件有可派时间，` : '';
    let pickup;
    if (at) {
      const first = valid(n) ? `有 ${n} 件可接` : '可接，没注明几件';
      pickup = (scheduled === n ? '' : known) + `最早 ${at} ${first}，一轮最多接 1 件`;
    } else if (known) pickup = known + '没注明最早几点可接';
    else pickup = scheduled === 0 ? '还没定几点能接' : '没注明几点能接';
    for (const [key, label] of ISSUE_SECTIONS) {
      const count = groups[key].length;
      if (!count) continue;
      const when = key === 'queued' ? (at ? `（最早 ${esc(at)} 可接）` : '（时间待定）') : '';
      rows.push(`<span class="issue-group"><button class="more" type="button" data-issues="${key}" aria-controls="needs-issues-${key}">${label} ${count} 样${when}</button></span>`);
    }
    const remaining = Math.max(0, d.total - pending.size);
    if (!rows.length) rows.push(remaining ? `还没修好的 ${remaining} 件` : '没有待修的事');
    const previous = p.issues.querySelector('[data-issues][aria-expanded="true"]');
    const open = previous?.dataset.issues;
    const html = `<span>后台自动维护</span>${rows.join(' · ')}<a href="${esc(route('/live/ledger/'))}">查看明细 ›</a>`;
    if (open && !groups[open].length) previous.click();
    paintHTML(p.issues, html, false);
    const buttons = [...p.issues.querySelectorAll('[data-issues]')];
    for (const btn of buttons) {
      const items = groups[btn.dataset.issues], box = $(btn.getAttribute('aria-controls'));
      if (!btn.hasAttribute('aria-expanded')) {
        U.fold(btn, box, null, true);
        btn.parentElement.onclick = event => {
          if (!event.target.closest('button, a')) btn.click();
        };
        btn.addEventListener('click', () => {
          if (btn.getAttribute('aria-expanded') === 'true') buttons.find(other => other !== btn && other.getAttribute('aria-expanded') === 'true')?.click();
        });
      }
      if (open === btn.dataset.issues && btn.getAttribute('aria-expanded') !== 'true') btn.click();
      const rows = items.map(item => {
        const name = U.fieldHtml(item.title, { name: '待处理事项', kind: viewer, place: 'label' });
        const mark = U.visitorLabel(item, ['$', 'title'], '事项名', viewer);
        const { words, lamp } = U.issueHandling(item.handling, item.text);
        const href = typeof item.href === 'string' && /^\/live\//.test(item.href) ? route(item.href) : '';
        const link = text => href ? `<a class="head__tail--link" href="${esc(href)}">${text}</a>` : text;
        const line = link(href && !words ? U.withChevron(name, true) : name) + mark;
        const html = words ? wrapPhrases([line, link(href ? U.withChevron(words, true) : words)]) : line;
        return { key: item.id, cls: 'row row--preview-note', html: `${lamp || '<span></span>'}<div class="row__sub">${html}</div>` };
      });
      const queued = btn.dataset.issues === 'queued' ? items.length : 0;
      if (queued) {
        rows.push({ key: 'pickup', cls: 'row row--preview-note', html: `<span></span><div class="row__sub">这里有 ${queued} 件排着。${pickup}</div>` });
      }
      paintList(box.firstElementChild, rows, { animate: false });
    }
  }
  function renderNeeds(d, target, end = d.at, preview = false) {
    const p = parts.needs;
    if (!preview && !project && viewer === 'owner') U.pruneReceipts(d.items);
    const counts = { ...d.counts };
    const scoped = (project ? d.items.filter(it => it.project === project) : d.items).filter(it => {
      if (!savedNeed(it)) return true;
      if (Number.isInteger(counts[it.kind])) counts[it.kind] = Math.max(0, counts[it.kind] - 1);
      if (Number.isInteger(counts.later) && U.savedReminder(it)) counts.later++;
      return false;
    });
    const focus = target?.section === 'needs' && (target.closed || !savedNeed(target.item)) ? target : null;
    const extra = !focus?.closed && ['choose', 'do'].includes(focus?.item?.kind) && !scoped.some(it => it.id === focus.id) ? focus.item : null;
    const by = k => scoped.filter(it => it.kind === k);
    const { count, exact, text } = waitingCount(counts, extra ? [...scoped, extra] : scoped);
    paintHTML(p.head, U.head(addressed(text), { href: href('needs') }).replace(/(<span class="live-unit">(?:至少 )?)(\d+)/, '$1<span class="needs-num">$2</span>') + (allNotUrgent(d) ? '<span class="head__rewrite">都不急</span>' : ''));
    const newest = (a, b) => Date.parse(b.episode_at || b.born) - Date.parse(a.episode_at || a.born);
    // 刚在本页点过、已经办成的，后台读数跟上前先不显示
    const all = [...by('choose').sort(newest), ...by('do').sort(newest)];
    const messages = by('know').filter(it => it.is_ai_message === true).sort(newest);
    for (const id of messageBodies.keys()) if (!messages.some(it => it.id === id)) messageBodies.delete(id);
    for (const it of messages) {
      const old = messageBodies.get(it.id), version = it.item_version || it.changed;
      if (!old || old.version !== version || old.kind !== viewer) messageBodies.set(it.id, { version, kind: viewer });
    }
    p.messages.hidden = !messages.length;
    paintList(p.messages, messages.map(it => needRow(it)), { animate: false });
    const detail = focus ? noticeDetail(focus.detail, focus.id, focus.detailRevoked) : '';
    const rows = needsPreview(all).map(it => needRow(it, it.id === focus?.id ? detail : '', end));
    const closed = focus && closedNoticeRow(focus), targetIndex = rows.findIndex(row => row.key === focus?.id);
    const focusedRow = closed || (targetIndex < 0 && focus?.item?.kind && !messages.some(it => it.id === focus.id) && !focus.closed && needRow(focus.item, detail, end));
    if (focusedRow) rows.splice(Math.max(0, targetIndex), targetIndex < 0 ? 0 : 1, focusedRow);
    // 新私事规则（本人 11-24 02:56）：访客版不再按件藏，也不再写“另有 N 件……只有本人看得到”。
    const hidden = 0;
    if (!rows.length && count != null && (count || !messages.length)) {
      const note = count === 0 ? '没有在等的事' : wrapPhrases([exact && `有 ${count} 件`, '电脑开机后自动补上是哪几件']);
      rows.push({ key: 'empty', cls: 'row row--flat row--preview-note', html: `<span></span><p class="row__sub">${note}</p>` });
    }
    paintList(p.main, rows, { animate: false });
    needsTotal = (project ? all.length : count - hidden - (extra ? 1 : 0)) + Number(!!focusedRow && targetIndex < 0);
    fitCard('needs');
    const summary = [['know', '要你知道'], ['later', '你放着']].map(([k, label]) => {
      const text = needsQuantity(addressed(label), counts, k, '件');
      const html = counts[k] > 0 ? `<a class="head__tail--link" href="${esc(href('needs') + '#' + k)}">${U.withChevron(text)}</a>` : text;
      return { html, separator: counts.know <= 0 };
    });
    const recorded = recordStamp(blockAt(d), d.at_precision);
    paintHTML(p.summary, wrapPhrases([...summary, { html: `<a class="head__tail--link" href="${esc(href('needs') + '#reports')}">等答的汇报 ›</a>`, separator: false }, { html: count !== 0 && oldestWait(d, all, end), separator: counts.later <= 0 },
      recorded && keepWord(`最近一次记录于 ${recorded}`)]));
    p.closed.hidden = p.foot.hidden = !(project && !all.length);
    if (!p.closed.hidden) {
      paintHTML(p.closed, needsQuantity('近 7 天下去的', d, 'closed7', '条'));
      p.closed.onclick = () => { location.href = href('needs') + '#closed'; };
    }
  }
  function needsQuantity(label, d, key, unit) {
    const value = quantity(d, key);
    return d?.q !== 'warming' && Number.isInteger(d?.[key]) ? `${label} ${value} ${unit}` : `${label}：${value}`;
  }
  function waitingCount(counts, items) {
    let count = 0, exact = true;
    for (const kind of ['choose', 'do']) {
      const listed = items.filter(it => it.kind === kind).length;
      const value = counts?.[kind];
      const known = Number.isInteger(value) && value >= 0;
      count += Math.max(listed, known ? value : 0);
      exact = exact && known && value >= listed && !isLower(counts, kind);
    }
    const text = count || exact ? `等你 ${exact ? '' : '至少 '}${count} 件` : '等你的事 · ' + U.waitWord;
    return { count: count || exact ? count : null, exact, text };
  }
  function oldestWait(d, rows, end) {
    const age = (d.waiting_scope && d.waiting_scope !== 'choose_do' ? null : d.waiting_oldest_days) ?? Math.max(-1, ...rows.map(it => waitDays(it, end) ?? -1));
    return age >= 0 ? keepWord(`等着办的最久 ${waitText(age)}`) : '';
  }
  const CLOSED = { done: '你办完了', declined: '你说不办了', expired: '展示期已到', ai_closed: 'AI 关的', acknowledged: '本人已知', merged: '并进了别的条', unknown: '当时只记了关闭' };
  function closedNoticeRow({ id, item, closed }) {
    const outcome = closed?.text || addressed(CLOSED[closed?.kind] || '');
    if (!outcome || !Number.isFinite(Date.parse(closed.at))) return null;
    const label = U.fieldHtml(outcome, { name: '了结情况', kind: viewer })
      .replace(/(<[^>]*>)|(?:你|本人)?办完了|已?核实/g, (word, tag) => tag || `<span class="live-unit">${word}</span>`);
    const link = title({ ...item, id: item?.id || id }, item?.text || '查看原事项', 'items');
    return { key: id, cls: 'row row--flat', html: `<div class="row__text"><p class="row__main" style="margin-inline-end: clamp(0px, calc(1280px - 100vw), 14px)">${wrapPhrases([`${U.date(closed.at)} ${U.time(closed.at)}`, label, link])}</p></div>` };
  }
  // 展开后的事项详情整段照原文显示，不按字数截（M690）；卡面收起时那一行摘要的字数限制不动
  function noticeDetail(item, id, revoked) {
    if (!revoked && (!item?.detail_text || viewer === 'public' && (item.visibility === 'owner' || item.public === 'owner'))) return '';
    const detail = revoked ? '这件事正在更新访客版，<span class="l1-unit">稍后</span>自动补上。' : U.itemExplanation(item, 'detail_text', U.fieldHtml(U.capText(item.detail_text, Infinity), { name: '事项详情', kind: viewer }), viewer);
    const opened = parts.needs.main.querySelector(`[data-key="${CSS.escape(id)}"] .notice-detail`)?.open;
    // 展开里最后一行“看这件的详情 ›”，进这件事自己的详情页（和等你的事页卡展开后那行同一处；本人 SHIP10 选 A）
    const open = revoked ? '' : `<a class="more item-open" href="${esc(route('/live/item/?id=' + encodeURIComponent(id)))}">看这件的详情 ›</a>`;
    return detail ? `<details class="row__sub notice-detail"${opened ? ' open' : ''}><summary>事项详情</summary><p style="white-space: pre-line">${detail}</p>${open}</details>` : '';
  }

  // —— AI 对话 ——
  // 对话行的型号、状态是短句，照原样排在同一行里；点两边用不断行空格，折行只落在各段之间，点不会挂在行首行尾。
  const metaJoin = parts => parts.filter(Boolean).join('&nbsp;·&nbsp;');
  const who = c => metaJoin([(U.draw10.bareModel || U.draw10.modelName)(c), c.effort].filter(Boolean).map(v => U.fieldHtml(v, { name: '型号', kind: viewer })));
  function chatActions(c) {
    const label = value => typeof value === 'string' && value ? value : !value?.hidden && value?.visibility !== 'owner' && typeof (value?.text ?? value?.value) === 'string' ? value.text ?? value.value : '打开对话';
    const actions = (c.actions?.length ? c.actions : [{ kind: 'copy', label: '问情况', intent: 'ask' }]).map(a => a.kind === 'open' ? { ...a, label: label(a.label) } : a);
    const open = typeof c.open === 'string' ? { label: '打开对话', target: c.open } : c.open;
    return U.actions(c, !open || actions.some(a => a.kind === 'open') ? actions : [...actions, { ...open, label: label(open.label), kind: 'open' }]);
  }
  const chatField = (value, item = {}) => ({ ...(value && typeof value === 'object' ? value : { text: value }), visibility: value?.visibility ?? item.visibility, rewrite: value?.rewrite ?? item.rewrite, hidden_what: value?.hidden_what ?? item.hidden_what });
  function chatWords(value, item = {}, plain = false) {
    const field = chatField(value, item);
    if (viewer === 'public' && (item.visibility === 'owner' || item.public === 'owner' || field.visibility === 'owner')) return '';
    if (field.text == null && field.value == null && field.rewrite !== 'pending' && !field.hidden && !field.hidden_block && field.public !== 'owner') return '';
    const words = U.chatFields.cell(field, '对话内容', item, viewer, 0, true, plain);
    return field.rewrite === 'pending' ? `<span class="rewrite-pending">${words}</span>` : words;
  }
  const chatStart = chat => U.chatStart(chat.sort_at_source === 'turn_started' && timed(chat.sort_at)
    ? { ...chat, turn_started_at: chat.sort_at } : chat);
  function chatHeading(c) {
    const field = chatField(c.title, c);
    const hidden = field.visibility === 'owner' && field.text == null && field.value == null || viewer === 'public' && (c.visibility === 'owner' || c.public === 'owner' || field.visibility === 'owner' || field.public === 'owner' || field.hidden);
    if (hidden) return { field, hidden };
    const label = field.rewrite === 'pending' && !field.text && !field.value || field.hidden ? field : (c.title_missing || field.text === '没有标题' ? '' : U.chatFields.plain(U.fieldText(field, viewer))) || '无标题';
    return { field, label };
  }
  function chatTitle(c, { field, hidden, label } = chatHeading(c)) {
    if (viewer === 'public' && c.content_locked) {
      const url = c.detail === false ? '' : route(`/live/chat/?id=${encodeURIComponent(c.id)}`);
      return U.visitorPrivateTag('仅本人可见', viewer, '这场对话的标题', url) +
        (url ? ` <a class="row__title home-detail-link" href="${esc(url)}" aria-label="看对话详情"><span aria-hidden="true">›</span></a>` : '');
    }
    // 本人版里标题只给本人、后台又没给字（内容锁着的对话）：照 AI 对话页本人版写“无标题”，不拿卡名“AI 对话”当标题（r83 返修第三轮）
    const untitled = viewer !== 'public' && !field.hidden && field.rewrite !== 'pending' && field.text == null && field.value == null;
    if (hidden) {
      const words = untitled ? '无标题' : U.fieldHtml(field, { name: 'AI 对话', place: 'title', kind: viewer });
      return U.visitorPrivateText(words, viewer, '这场对话的标题') || `<span class="row__title">${words}</span><span class="row__meta">${U.fieldHtml(field, { name: '对话名', kind: viewer })}</span>`;
    }
    const note = U.visitorHiddenMark(c, '这场对话', viewer) ||
      (field.visibility === 'rewritten' || field.public === 'rewrite' ? U.visitorRewrittenTag('对话名', '', viewer) : '');
    if (c.detail === false) return `<span class="row__title">${U.fieldHtml(label, { kind: viewer, place: 'title', name: '对话' })}</span>${note}`;
    return `${title(c, label, 'chats')}${note ? ` <span class="head__rewrite">${note}</span>` : ''}`;
  }
  // 两版同一套：后台给了帮手详情就照画（访客回包里没有就不出这一块），被标的字由 fieldHtml 按回包里的标记处理
  function chatHelperDetails(helpers, kind, chatId) {
    const key = `home-chat-helpers-${chatId}`;
    const rows = helpers.filter(h => U.fieldText(h.owner_detail, kind).trim()).map(h => {
      const label = U.fieldHtml(h.title ?? h.model_text ?? h.model, { name: '帮手名', kind });
      const detail = U.fieldHtml(h.owner_detail, { name: '帮手详情', kind });
      return `<li>${wrapPhrases([label, esc(U.chatFields.turnTime(h, true)), detail])}</li>`;
    });
    return rows.length ? `<details id="${esc(key)}"${$(key)?.open ? ' open' : ''} class="row__sub" style="overflow-wrap:anywhere"><summary>帮手详情</summary><ul class="helpers" style="white-space:normal">${rows.join('')}</ul></details>` : '';
  }
  function chatWhen(value, precision) {
    if (!timed(value)) return '';
    const nowRef = window.Live?.clock?.() ?? (timed(lastState?.now) ? lastState.now : timed(at) ? at : Date.now());
    const ref = timed(lastState?.now) ? lastState.now : timed(at) ? at : nowRef;
    const sameDay = day(value) === day(nowRef);
    const seconds = Math.floor((Date.parse(ref) - Date.parse(value)) / 1000);
    if (!sameDay || lastState?.offline || !(seconds >= 0 && seconds < 86400) || ['minute', 'date'].includes(precision))
      return recordStamp(value, precision);
    if (seconds < 60) return seconds ? seconds + ' 秒前' : '刚刚';
    return seconds < 3600 ? Math.floor(seconds / 60) + ' 分钟前' : Math.floor(seconds / 3600) + ' 小时前';
  }
  function chatEvent(c) {
    const archived = c.status_kind ? c.status_kind === 'archived' : c.archived === true;
    const archiveTime = archived && c.sort_at_source === 'archived_at' && timed(c.sort_at);
    const unknown = (c.status_kind || c.state) === 'unknown';
    const running = !archived && U.chatFields.isRunning(c);
    const value = running
      ? (timed(c.last_activity_at) ? c.last_activity_at : timed(c.at) ? c.at : timed(c.sort_at) ? c.sort_at : c.stopped_at)
      : archiveTime ? c.sort_at
      : timed(c.sort_at) ? c.sort_at
      : timed(c.stopped_at) ? c.stopped_at
      : timed(c.last_activity_at) ? c.last_activity_at : c.at;
    const precision = value === c.at ? c.at_precision : undefined;
    return { archived, archiveTime, unknown, value, precision };
  }
  function chatRow(c, { heading, finished, hint } = {}) {
    const { archived, archiveTime, unknown, value, precision } = chatEvent(c);
    const when = finished || chatWhen(value, precision);
    const action = archiveTime ? '归档' : !archived && U.chatFields.isRunning(c) ? '有活动' : '有记录';
    const ago = when && (unknown ? '最后记录 ' + when : when + action);
    const quota = !U.chatFields.statusKind(c) && U.chatFields.quota(c, viewer);
    const word = archived && !archiveTime ? '已归档' : quota ? U.fieldText(U.chatProgressText(c.text, c, viewer), viewer) : U.chatFields.rowState(c, viewer);
    const plainParts = parts => metaJoin(parts.filter(Boolean).map(text => esc(sp(text))));
    const nowRef = window.Live?.clock?.() ?? (timed(lastState?.now) ? lastState.now : timed(at) ? at : Date.now());
    const crossDay = timed(value) && day(value) !== day(nowRef);
    const showAgo = !!(ago && (archived || unknown || c.content_locked || crossDay ||
      ['stopped', 'done', 'running', 'failed'].includes(c.state) ||
      U.chatFields.KINDS[c.status_kind]?.col === 'stopped'));
    const state = lastState?.offline ? plainParts([`离线前${word}`, ago]) : showAgo ? plainParts([word, ago]) : esc(word);
    const helperRows = U.chatFields.helperList ? U.chatFields.helperList(c) : Array.isArray(c.helpers) ? c.helpers : c.helpers?.active || [];
    const helpers = U.chatFields.workingHelpers(c);
    const detail = helperRows.some(h => h.owner_detail != null) ? chatHelperDetails(helperRows, viewer, c.id) : '';
    const e = c.estimate, work = [e?.planned_min != null && `报 ${Math.round(e.planned_min)} 分钟`, e?.worked_min != null && `上次登记工时 ${Math.round(e.worked_min)} 分钟`, Math.round(e?.over_min) > 0 && `超 ${Math.round(e.over_min)} 分钟`].filter(Boolean);
    const gap = (key, label) => {
      const g = Array.isArray(c.field_gaps) ? c.field_gaps.find(g => g.field === key) : c.field_gaps?.[key];
      return U.fieldText(typeof g === 'string' ? g : g?.reason || g?.gap, viewer).trim() || U.collectionText(label);
    };
    const modern = Object.hasOwn(c, 'worked_seconds');
    const span = U.chatFields.duration;
    const timings = [Number.isFinite(c.elapsed_seconds) && `历时 ${span(c.elapsed_seconds)}`, Number.isFinite(c.worked_seconds) && `上次登记工时 ${span(c.worked_seconds)}`].filter(Boolean);
    if (!modern && timings.length && Number.isFinite(e?.worked_min)) timings.push(`上次登记工时 ${Math.round(e.worked_min)} 分钟`);
    const workParts = timings.length ? timings : modern ? [] : !Object.hasOwn(c, 'elapsed_seconds') && work.length ? work : [gap('elapsed_seconds', '历时')];
    const turn = U.chatFields.turnTime(c);
    if (turn) workParts.push(turn);
    const { plan, current, label } = U.chatFields.planInfo(c);
    const locked = viewer === 'public' && c.content_locked;
    const progress = locked ? esc(label) : c.detail && plan[current] && label ? `<a class="more" href="${esc(route(`/live/chat/?id=${encodeURIComponent(c.id)}`) + '#plan-box')}">${U.withChevron(esc(label))}</a>` : '';
    const worked = [...new Set(workParts.map(text => chatWords(text, c)))];
    const timing = wrapPhrases([{ html: progress }, ...worked.map((html, i) => ({ html, separator: i > 0 || !!locked }))]);
    // 有当前计划才用当前一步，旧回复从对话详情的原始记录展开。
    const currentStep = c.state === 'running' && plan[current];
    const stepField = currentStep && currentStep.text != null && !c.content_locked && U.chatFields.field(currentStep.text, currentStep, c);
    const step = stepField ? U.chatFields.cell({ ...stepField, hidden: stepField.hidden || currentStep.hidden,
      hidden_block: stepField.hidden_block || currentStep.hidden_block }, '当前一步', c, viewer, 0, true) : '';
    const stepTag = step && !U.visitorWholeHidden(c) ? U.visitorLabel(c, 'plan', '当前一步', viewer) : '';
    const preview = step ? `<div class="row__sub chat-preview"><p class="chat-preview__text">${step}${stepTag}</p></div>` : '';
    const helperText = helpers && (c.state === 'done' ? `后台帮手另在处理（${helpers} 个）` : `帮手 ${helpers} 个在干`);
    const [startAt, scope] = locked ? chatStart(c) : [];
    const started = recordStamp(startAt);
    const lockedMeta = locked ? [c.stage, c.project_name, started && (scope.replace(/开始$/, '开始于') + ' ' + started),
      c.compaction?.count > 0 && ('压缩 ' + c.compaction.count + ' 次'),
      ...new Set(helperRows.map(h => {
        const model = h.model || h.model_text, effort = typeof h.effort === 'string' && h.effort.trim();
        return typeof model === 'string' && model.trim() && [`帮手 ${model.trim()}`, effort].filter(Boolean).join(' · ');
      }))].filter(Boolean).map(esc) : [];
    const metaParts = [[U.chatFields.appTag(c), who(c)].filter(Boolean).join(' '), state, hint && esc(hint), helperText && esc((lastState?.offline ? '离线前' : '') + helperText), ...lockedMeta].filter(Boolean);
    const meta = metaParts.map(part => `<span class="chat-meta-part">${part}</span>`).join(' ');
    return { key: c.id, cls: 'row row--chat row--compact', html: `${lamp(c)}<div class="row__text"><p class="row__main">${chatTitle(c, heading)}<span class="row__meta">${meta}</span></p>${preview}${timing ? `<p class="row__sub chat-progress-line">${timing}</p>` : ''}${detail}</div><div class="row__acts">${chatActions(c)}</div>` };
  }

  function chatSecondStamp(at, precision) {
    if (typeof at !== 'string' || !timed(at)) return '';
    const stamp = recordStamp(at, precision);
    return precision !== 'minute' && precision !== 'date' && /T\d\d:\d\d:\d\d/.test(at) ? `${stamp}:${String(new Date(at).getUTCSeconds()).padStart(2, '0')}` : stamp;
  }
  function chatPreviewRows(chats) {
    const completion = c => {
      const { archived, value, precision } = chatEvent(c);
      return archived || c.status_kind === 'side_done' || !c.status_kind && c.state === 'done' ? chatSecondStamp(value, precision) : '';
    };
    const start = c => chatSecondStamp(chatStart(c)[0]);
    const source = c => ({ __proto__: null, manual: '本人发起', scheduled: '定时任务', automation: '自动任务' })[c.source];
    const rows = chats.map(chat => {
      const heading = chatHeading(chat);
      const label = typeof heading.label === 'string' && !heading.field.hidden_block && heading.field.visibility !== 'pending' ? heading.label.trim() : '';
      return { chat, heading, label };
    });
    return rows.map(row => {
      const { chat, heading, label } = row;
      const peers = label ? rows.filter(other => other.label === label) : [];
      if (peers.length < 2) return chatRow(chat, { heading });
      const finished = completion(chat), tied = peers.filter(other => completion(other.chat) === finished);
      if (finished && tied.length === 1) return chatRow(chat, { heading, finished });
      const started = start(chat), sameStart = tied.filter(other => start(other.chat) === started);
      const origin = source(chat), indistinguishable = sameStart.filter(other => source(other.chat) === origin);
      const hint = join([started && `${chatStart(chat)[1]} ${started}`, (!started || sameStart.length > 1) && origin,
        indistinguishable.length > 1 && `第 ${tied.indexOf(row) + 1} 场`]);
      return chatRow(chat, { heading, finished, hint });
    });
  }

  function renderChatSources(host, d) {
    const count = d.unconnected_source_count, positive = Number.isInteger(count) && count > 0;
    const label = count === null ? '对话来源没记录到' : positive ? '还有 ' + count + ' 个没接上' : '';
    const list = positive && Array.isArray(d.unconnected_sources) ? d.unconnected_sources : [];
    const rows = list.map(item => `<li>${textPhrases([item.tool, item.path, item.reason])}</li>`).join('');
    host.hidden = !label;
    paintHTML(host, rows ? '<details class="row__sub"><summary class="more">' + label + '</summary><ul>' + rows + '</ul></details>' : label ? '<p class="row__sub">' + label + '</p>' : '', false);
  }

  let homeVisitorAt;
  const homeReadingNow = () => homeVisitorAt || lastState?.now || Date.now();
  const oldReading = d => d?.stale || ['stale', 'old'].includes(d?.q) || ['stale', 'old'].includes(d?.state) || d?.read_error || /最近一次记录于/.test(sp(d?.stale_text || d?.text));
  // 在干、等回答按新样本自己的时刻（source_at）写，和根首页一样；完整统计（近 72 小时那一窗）的时刻不拿来顶（M606）
  function chatSnapshot(d) {
    const observed = blockAt(d);
    const old = lastState?.offline || oldReading(d) || timed(observed) && new Date(homeReadingNow()) - Date.parse(observed) >= 120000;
    const counts = d.last_counts && d.running == null && d.waiting == null && d.done72 == null ? d.last_counts : d;
    return { counts, observed: counts === d ? observed : counts.at, old: old || counts !== d };
  }
  function chatCardHead({ summary = [], recorded, marker, url, stamps, stopped, reply, showArrow = true }) {
    const arrow = url && showArrow ? ' <span class="head__tail chat-head-arrow" aria-hidden="true">›</span>' : '';
    const title = `<span class="chat-head-title"><span class="head__lead">AI 对话</span> <small class="chat-head-scope">不含定时和自动</small>${arrow}</span>`;
    const stamp = recorded ? `<span data-recorded="${esc(recorded)}">${esc(recorded)} 记录：</span> ` : '';
    // 「停下没归档 4（其中额度用完 1）」和「（11:42 记录）」各自整块，放不下时在两块之间折，不把括号里的数拆到下一行。
    const words = text => esc(sp(text)).replace(/(?:在干|停下没归档) [^（\s]+（[^（）]+）|（[^（）]+ 记录）|截至 (?:\d{1,2}-\d{2} )?\d{2}:\d{2}|近 72 小时/g, '<span class="live-unit">$&</span>');
    const regular = text => text && `<a class="head__link" style="display:inline" href="${esc(url)}">${text}</a>`;
    const first = summary.filter(Boolean).map(words);
    const last = reply && fittedLine(sp(reply).split(/(?<=的)(?=近 72 小时)/).map(keepWord).join('<wbr>'), ';letter-spacing:var(--chat-reply-spacing)');
    const stoppedText = stopped && U.withChevron(esc(stopped), true).replace(' ›</span>', '&nbsp;›</span>');
    const stoppedLink = stopped && `<a class="head__tail--link" href="${esc(url + '#stopped')}">${fittedLine(stoppedText)}</a>`;
    const counts = wrapPhrases([...first.map(regular), stoppedLink, { html: regular(last), separator: !stopped }]);
    const stats = counts ? ` <span class="head__tail chat-head-summary" style="${stopped ? 'max-inline-size:var(--chat-summary-width);' : ''}font-size:13.5px;white-space:normal;overflow-wrap:anywhere"${stamps ? ` data-stamps="${esc(stamps.join('|'))}"` : ''}>${stamp}${counts}</span>` : '';
    // 卡头链接留在原节点；开始重读或多一项“停下没归档”时只更新旁边的数字区域。
    const link = url ? `<span${showArrow ? ' class="head__link chat-head-link"' : ''}><a class="head__link" href="${esc(url)}">${title}</a>${stats}</span>` : title;
    return link + (marker ? `<span class="head__marker">${U.fieldHtml(marker, { name: 'AI 对话', kind: viewer })}</span>` : '');
  }
  function renderChats(d) {
    if (pendingChats) return;
    if (!hasCardData('chats', d)) { emptyCard('chats', d); return; }
    const p = parts.chats, { counts, observed, old } = chatSnapshot(d);
    // 在干数用后台的新样本 running_sample {n, at, q}（和根首页同一个读数、同一个时刻）；旧包没有才退回原字段（M606）
    const sample = d.running_sample && typeof d.running_sample === 'object' ? d.running_sample : null;
    const runningPartial = sample ? sample.q === 'partial' || sample.q === 'stale' && sample.gap === '只显示有记录的部分'
      : isLower(counts, 'running');
    const running = sample ? { n: Number.isInteger(sample.n) && !['unknown', 'warming'].includes(sample.q) ? sample.n : null, at: sample.source_at ?? sample.at } : { n: counts.q === 'warming' ? null : counts.running, at: observed };
    if (runningPartial && !running.n) running.n = null;
    const runningOld = sample ? lastState?.offline || sample.q === 'stale' || timed(running.at) && new Date(homeReadingNow()) - Date.parse(running.at) >= 120000 : old;
    const history = counts.done72 != null && timed(counts.window?.to) ? counts :
      d.last_counts?.done72 != null && timed(d.last_counts.window?.to) ? d.last_counts : counts;
    // 只有每个实际显示的数字都同一时间，开头才共用“几点记录”。
    const runningAt = recordStamp(running.at), waitingAt = recordStamp(observed), doneAt = recordStamp(history.window?.to);
    const has = { running: running.n != null, waiting: counts.q !== 'warming' && counts.waiting != null, done: history.done72 != null };
    const times = [has.running && running.at, has.waiting && observed, has.done && history.window?.to].filter(at => at !== false);
    const stamps = [...new Set(times.map(at => recordStamp(at)).filter(Boolean))];
    const recorded = timed(times[0]) && times.every(at => Date.parse(at) === Date.parse(times[0])) ? recordStamp(times[0]) : '';
    const confirmed = n => `已确认 ${n} 场`;
    const runningText = sample ? running.n : quantity(counts, 'running');
    const { peopleIn, totalOf, listedOf, earlierCount, bySortAt } = U.chatFields;
    const olderRows = (key, n, at) => {
      const earlier = earlierCount(d.active, key, n);
      if (!earlier) return '';
      const label = key === 'running' ? '在干' : addressed('等你回答');
      return at && waitingAt && at !== waitingAt ? `${label}名单是 ${waitingAt} 的 ${peopleIn(d.active.filter(c => c.state === key))} 场`
        : `${label}另有 ${earlier} 场是上次读到的，这次没核对到`;
    };
    const concurrent = has.running && (runningPartial ? `至少 ${running.n} 个在干` : `${runningText} 个${runningOld && !runningAt ? '当时' : ''}在干`);
    const waiting = has.waiting && addressed(`${quantity(counts, 'waiting')} 个等你回答`);
    const done = has.done && `近 72 小时已回复 ${quantity(history.q === 'warming' ? { ...history, q: 'stale' } : history, 'done72')} 个`;
    const own = (piece, at, label) => !piece || !at || recorded ? piece : label(piece, at);
    const pieces = [own(concurrent, runningAt, (t, at) => `${t}（${at} 记录）`), own(waiting, waitingAt, (t, at) => `${t}（${at} 记录）`), own(done, doneAt, (t, at) => `截至 ${at} 的${t}`)];
    const missing = [running.n == null && '在干数', !has.done && '近 72 小时已回复数'].filter(Boolean);
    const marker = typeof d.text === 'object' && d.text;
    // M915 的四栏数照 AI 对话页。当前对话沿用四栏口径，近 72 小时只报有回复的场数和它自己的截止。
    const board = d.board?.columns && typeof d.board.columns === 'object' ? d.board : null;
    const colItems = key => Array.isArray(board?.columns[key]?.items) ? board.columns[key].items : [];
    // 在干、等你两栏的计数和下面列出的是同一份回包同一刻的：后台按列出的行数算计数，清单比计数多时按清单算，卡头只写一个数，
    // 跟卡上“还有 N 个”和列出来的行对得上；不再另起一行写“在干清单列出 N 场”，免得同一张卡上两个数打架（M1558）
    const workingColumn = board?.columns.working;
    const partialWork = workingColumn?.q === 'partial';
    const colTotal = key => {
      const n = totalOf(board?.columns[key]), listed = ['working', 'waiting'].includes(key) ? listedOf(board?.columns[key]) : null;
      if (key === 'working' && partialWork) return Math.max(n ?? 0, listed ?? 0) || null;
      return n == null ? n : Math.max(n, listed ?? 0);
    };
    const boardSeen = board && colTotal('working') != null && recordStamp(board.as_of ?? blockAt(d));
    const boardReply = done && doneAt ? `截至 ${doneAt} 的${done}` : done;
    const boardCount = key => {
      const n = colTotal(key);
      if (n == null) {
        const col = board.columns[key], text = U.collectionText('', col);
        return key !== 'stopped' && text === U.waitWord && col?.q !== 'warming' ? '场数还没确认' : text;
      }
      return key === 'working' && partialWork ? confirmed(n) : n;
    };
    const isStoppedKind = c => U.chatFields.KINDS[c.status_kind]?.col === 'stopped';
    const rows = board && (partialWork || ['working', 'waiting', 'stopped', 'archived'].some(key => Array.isArray(board.columns[key]?.items)));
    const rawWorking = rows ? colItems('working') : (d.active || []).filter(c => {
      const col = U.chatFields.KINDS[c.status_kind]?.col;
      return col ? col === 'working' : ['running', 'queued', 'reconnecting'].includes(c.state);
    });
    const misplacedStopped = rows ? rawWorking.filter(isStoppedKind) : [];
    const workingList = bySortAt(rows ? rawWorking.filter(c => !isStoppedKind(c)) : rawWorking);
    const waitingList = bySortAt(rows ? colItems('waiting') : (d.active || []).filter(c => {
      const col = U.chatFields.KINDS[c.status_kind]?.col;
      return col ? col === 'waiting' : c.state === 'waiting';
    }));
    const stoppedList = bySortAt(rows
      ? [...new Map([...colItems('stopped'), ...misplacedStopped].map(c => [c.id, c])).values()]
      : (d.active || []).filter(c => {
        const col = U.chatFields.KINDS[c.status_kind]?.col;
        return col ? col === 'stopped' : !['running', 'queued', 'reconnecting', 'waiting', 'done'].includes(c.state);
      }));
    const misplacedCount = peopleIn(misplacedStopped);
    const rawWorkingTotal = board ? colTotal('working') : null;
    const effectiveWorkingTotal = rawWorkingTotal == null ? null : Math.max(peopleIn(workingList), rawWorkingTotal - misplacedCount);
    const effectiveWaitingTotal = board ? colTotal('waiting') : null;
    const rawStoppedTotal = board ? colTotal('stopped') : null;
    const effectiveStoppedTotal = rawStoppedTotal == null ? null : Math.max(peopleIn(stoppedList), rawStoppedTotal + misplacedCount);
    let summary = pieces, stopped = '', reply = null, headStamps = stamps;
    if (board) {
      const quotaN = Number.isInteger(board.quota_exhausted) && board.quota_exhausted > 0 ? board.quota_exhausted : 0;
      // Track 6 起 quota_exhausted 与 login_failed 归入 stopped（停下没归档），不再归入 working（在干），
      // 避免出现“在干 0（其中额度用完 1）”或重复计数。
      const quotaInStopped = quotaN > 0 && Number.isInteger(effectiveStoppedTotal) && effectiveStoppedTotal >= quotaN;
      const stoppedCountText = effectiveStoppedTotal == null ? boardCount('stopped') : effectiveStoppedTotal;
      const stoppedLabel = `停下没归档 ${stoppedCountText}${quotaInStopped ? `（其中额度用完 ${quotaN}）` : ''}`;
      stopped = (effectiveStoppedTotal || 0) > 0 ? stoppedLabel : '';
      // “在干”计数统一对齐 running_sample.n（真正在干），避免拿分栏总数 working.total（含排队/重连）导致与首页打架。
      const sampleRunning = sample && running.n != null;
      const workingCount = sampleRunning ? (runningPartial ? confirmed(running.n) : running.n)
        : effectiveWorkingTotal == null ? boardCount('working') : (partialWork ? confirmed(effectiveWorkingTotal) : effectiveWorkingTotal);
      const workingSeen = sampleRunning ? (runningAt || boardSeen) : boardSeen;
      const quotaSeparate = quotaN > 0 && !quotaInStopped ? `额度用完 ${quotaN}` : '';
      summary = [`在干 ${workingCount}${workingSeen ? `（${workingSeen} 记录）` : ''}`,
        quotaSeparate, source !== 'previous' && addressed(`等你 ${boardCount('waiting')}`), !stopped && stoppedLabel];
      const pendingText = (text, name) => text === U.waitWord ? readStateText(d, true, name) : `${name}：${text}`;
      reply = boardReply || pendingText(U.collectionText('', history), '近 72 小时已回复数');
      headStamps = [workingSeen, boardSeen, done && doneAt].filter(Boolean);
    }
    const heading = chatCardHead({ summary, recorded: board ? '' : recorded, marker, url: href('chats'), stamps: headStamps, stopped, reply });
    const note = textPhrases(board ? [] : [olderRows('running', running.n, runningAt),
      olderRows('waiting', counts.waiting, recordStamp(counts === d ? observed : counts.at))]);
    // 这张卡不列后台的对话（本人定的）；后台自动任务这会儿在跑的另起一行，点了到自动任务页
    const background = !lastState?.offline && window.LiveBatchHome.backgroundRunning(home?.automation);
    p.background.hidden = !(background?.n > 0);
    paintHTML(p.background, background?.n > 0 ? `<a class="b6-go" href="${esc(route(background.href))}">后台另有 ${background.n} 个在跑 ›</a>` : '');
    if (p.sources) renderChatSources(p.sources, d);
    const runningNow = sample ? running.n : d.q === 'warming' ? null : d.running;
    // HOMEAI1230（方案 A 增强版）：活跃态（在干或等你 > 0）分节列「在干」→「等你/等本人」→「已完成」，停下没归档留在卡头链接；
    // 空闲态（在干与等你皆为 0）分节列「停下没归档」（最多 3 条）→「已完成」（由 balanceDesktopCards 补齐高度）；四项全零给平静空态。
    const hasActive = workingList.length > 0 || waitingList.length > 0 ||
      (board ? (effectiveWorkingTotal || 0) > 0 || (effectiveWaitingTotal || 0) > 0 : (runningNow || 0) > 0 || (d.waiting || 0) > 0);
    const mode = hasActive ? 'active' : 'idle';
    const topWorking = hasActive ? workingList : [];
    const topWaiting = hasActive ? waitingList : [];
    const topStopped = hasActive ? [] : stoppedList;
    const excludeFromDone = new Set([...workingList, ...waitingList, ...stoppedList].map(c => c.id));
    // 归档栏只有计数时，用同包已确认的归档时刻补全预览。最近活动与归档先后可能不同。
    function completedPreview() {
      if (Array.isArray(board?.columns.archived?.items)) {
        return bySortAt(colItems('archived').filter(c => !excludeFromDone.has(c.id))).slice(0, 13);
      }
      const archived = c => c.status_kind ? ['archived', 'side_done'].includes(c.status_kind) : c.archived === true && c.state === 'done';
      const byId = new Map([...(d.recent || []), ...(d.fallback || [])]
        .filter(c => rows ? archived(c) : c.state === 'done')
        .map(c => [c.id, c]));
      if (rows) {
        const week = board.archived7, end = Date.parse(week?.as_of ?? board.as_of);
        for (const c of week?.items || []) {
          const age = end - Date.parse(c.sort_at);
          if (age >= 0 && age <= 72 * 3600000 && !byId.has(c.id)) byId.set(c.id, c);
        }
      }
      for (const id of excludeFromDone) byId.delete(id);
      return bySortAt([...byId.values()]).slice(0, 13);
    }
    const recent = completedPreview();
    const previewChats = [...topWorking, ...topWaiting, ...topStopped, ...recent];
    const lockedNote = viewer === 'public' && previewChats.some(c => c.content_locked) ? '计划、思考摘要和回复仅本人可见' : '';
    const notes = [note, lockedNote].filter(Boolean).map(text => `<span class="row__sub chat-count-note">${text}</span>`).join('');
    paintChatHead(heading + notes + (!board && missing.length && !marker ? `<br><span class="row__sub">${esc(readStateText(d, true, missing.join('、')))}</span>` : ''));
    if (source === 'previous') {
      for (const key of ['working', 'waiting', 'stopped', 'done', 'recent-rest']) p[key].replaceChildren();
      for (const key of ['working-label', 'waiting-label', 'stopped-label', 'done-label', 'waiting', 'stopped', 'done', 'empty', 'recent-more', 'more']) p[key].hidden = true;
      p.working.hidden = false;
      const space = parseFloat(cards.chats.style.getPropertyValue('--previous-height')) || 225;
      // 等新名单时只留高度。占位行也交给同一份列表管理，新行到了就一起撤下。
      const html = U.waitCell(U.waitWord, '对话');
      paintList(p.working, Array.from({ length: Math.max(1, Math.floor((space - 125) / 72)) },
        (_, i) => ({ key: 'waiting-' + i, cls: 'row row--preview-note', html })), { animate: false });
      return;
    }
    const preview = chatPreviewRows(previewChats);
    for (const id of expandedReplies) if (!preview.some(row => row.key === id)) expandedReplies.delete(id);
    const wEnd = topWorking.length, waEnd = wEnd + topWaiting.length, sEnd = waEnd + topStopped.length;
    const focus = document.activeElement;
    const groups = [
      [p.working, preview.slice(0, wEnd)],
      [p.waiting, preview.slice(wEnd, waEnd)],
      [p.stopped, preview.slice(waEnd, sEnd)],
      [p.done, preview.slice(sEnd, sEnd + shown.done)],
      [p['recent-rest'], preview.slice(sEnd + shown.done)],
    ];
    // 跨组也用回同一行，滚动锚点和按下的链接才能继续指向原对话。
    const hosts = new Map(groups.flatMap(([list, rows]) => rows.map(r => [r.key, list])));
    for (const [list] of groups) for (const row of directRows(list)) {
      const dest = hosts.get(row.dataset.key);
      if (dest && dest !== list) dest.append(row);
    }
    for (const [list, rows] of groups) paintList(list, rows, { animate: false, keepRank: false });
    chatMode = mode;
    const activeRowsCount = topWorking.length + topWaiting.length;
    // 活跃态溢出只算在干与等你，不把隐藏在卡头链接里的停下没归档计入活跃溢出。
    chatActiveTotal = hasActive
      ? (board
        ? Math.max((effectiveWorkingTotal || 0) + (effectiveWaitingTotal || 0), activeRowsCount)
        : Math.max(sample ? (runningNow || 0) + (d.waiting || 0) : d.total ?? (d.running || 0) + (d.waiting || 0), activeRowsCount))
      : 0;
    chatStoppedTotal = !hasActive
      ? (board
        ? (Array.isArray(board.columns.stopped?.items) || topStopped.length > 0 ? Math.max(effectiveStoppedTotal || 0, topStopped.length) : 0)
        : topStopped.length)
      : 0;
    const archivedTotal = board ? (totalOf(board.columns.archived) ?? totalOf(board.archived7)) : null;
    const doneKnownZero = archivedTotal != null ? archivedTotal === 0 : history.done72 === 0;
    const countsConfirmZero = board ? effectiveWorkingTotal === 0 && effectiveWaitingTotal === 0 && effectiveStoppedTotal === 0 : runningNow === 0 && d.waiting === 0 && !topStopped.length;
    chatAllZero = !hasActive && !topStopped.length && !(effectiveStoppedTotal > 0) && !recent.length && doneKnownZero && countsConfirmZero;
    paintHTML(p['working-label'], '在干', false);
    paintHTML(p['waiting-label'], addressed('等你'), false);
    paintHTML(p['stopped-label'], '停下没归档', false);
    paintHTML(p['done-label'], '已完成', false);
    paintHTML(p.empty, '近 72 小时暂无对话记录', false);
    shown = { ...shown, active: activeCap() };
    fitCard('chats');
    if (focus !== document.activeElement && cards.chats.contains(focus) && !focus.closest('[hidden]')) focus.focus({ preventScroll: true });
    balanceHome();
  }

  // —— 电脑、手机两张卡的读数：两列大数字，有总量的带一根彩条，每格右上角写读数时刻（HOMECARD1209B）——
  const bigNumber = (text, hot) => `<span class="kv-num${hot ? ' is-hot' : ''}">${esc(text).replace(/(\d[\d.,]*)\s*(%|℃|[KMGT]?B(?![A-Za-z])|小时|分钟|秒)?/g,
    (_, n, unit) => `<b>${n}</b>${unit ? ` <i>${unit}</i>` : ''}`)}</span>`;
  // 总量没给就不画条
  const meter = (value, total, kind) => Number.isFinite(value) && total > 0
    ? `<span class="kv-bar" data-kind="${kind}"><i style="--v:${(Math.min(Math.max(value / total, 0), 1) * 100).toFixed(1)}"></i></span>` : '';
  // samples 是 [名字, 读数时刻]：前后不到一分钟的算同一次读，写早的那个；再远的各写各的。newest 是这张卡最新的读数，比它旧一小时以上的变橙
  function sampleMark(samples, newest, note = '') {
    const rows = samples.filter(([, at]) => timed(at)), times = rows.map(([, at]) => Date.parse(at)), first = Math.min(...times);
    const marks = rows.length && Math.max(...times) - first < 60000 ? [['', rows[times.indexOf(first)][1]]] : rows;
    const html = [...marks.map(([label, at]) => `<span class="l1-unit${newest - Date.parse(at) >= 3600000 ? ' is-late' : ''}">${label ? `${esc(label)} ` : ''}${esc(recordStamp(at))}</span>`), note].filter(Boolean).join(' · ');
    return html && `<span class="kv-at">${html}</span>`;
  }
  const newestOf = list => Math.max(...list.filter(timed).map(Date.parse));
  // 整格能点，到电脑页、手机页对应那一组（M708）；落单的最后一格占满一行
  function readingCells(cells) {
    const odd = cells.filter(c => !c.wide).length % 2;
    return cells.map((c, i) => `<div class="kv__row kv-cell${c.wide || odd && i === cells.length - 1 ? ' kv-cell--wide' : ''}"><dt>${c.lamp || ''}<span class="kv__label">${esc(c.label)} ›</span>${c.at || ''}</dt><dd><a class="kv__link" href="${esc(c.link)}" aria-label="${esc(c.label)}，查看详情">${/<span class="kv-/.test(c.main) ? `<span class="kv-main${c.size ? ` kv-main--${c.size}` : ''}">${c.main}</span>` : c.main}${c.bar || ''}${(c.notes || []).filter(Boolean).map(note => `<small>${note}</small>`).join('')}</a>${c.after || ''}</dd></div>`).join('');
  }
  // —— 电脑 ——
  function phoneConnection(d, device) {
    const link = d?.link ?? device?.link, status = d?.connection ?? device?.connection;
    const name = { lan: '局域网', tailscale: 'Tailscale', bluetooth: '蓝牙' }[link?.route];
    const stamp = recordStamp(status?.at || link?.at || blockAt(d) || d?.received?.last_at);
    const old = lastState?.offline || (status ? status.state !== 'online' || oldReading(status) : oldReading(d)) || oldReading(link);
    // 和手机卡同一套说法：电脑的调试连接和 Tailscale 都找不到手机才叫“手机离线”，只有调试连接断叫“电脑连不上手机”（主持 11-26 定）
    if (d?.presence?.state === 'offline') return lastState?.offline || oldReading(status) ? `手机调试连接上次未连通${stamp ? `（${stamp} 记录）` : ''}` : '手机离线';   // 旧记录照原意说是那一次调试连接没连上，免得旁边手机卡有新读数时读成手机现在离线（r83 返修第二轮）
    if (status?.state === 'offline' || d?.state === 'offline' || d?.offline === true) return lastState?.offline || oldReading(status) ? `电脑上次连不上手机${stamp ? `（${stamp} 记录）` : ''}` : '电脑连不上手机';
    // 后台给了 presence、两条路的证据都不够（unknown），调试连接也不是确实断了：写“手机连接状态暂时读不到”（主持 11-26 定）
    if (d?.presence?.state === 'unknown') return lastState?.offline ? `手机连接待确认${stamp ? `（${stamp} 记录）` : ''}` : '手机连接状态' + U.againWord;
    if (name) return old ? `手机上次经${name}连接${stamp ? `（${stamp} 记录）` : ''}` : `手机经${name}连接`;
    if (!old && (status?.state === 'online' || !status && device?.state === 'online')) return '手机调试已连接，线路未记录';
    return d?.received?.last_at || d?.metrics?.some(v => v.id === 'battery' && v.value != null) ? '手机连接线路未记录' : null;
  }
  function computerTemperature(data) {
    const reading = data?.metrics?.find(m => m.id === 'cpu-temp');
    if (reading) return reading;
    if (Object.hasOwn(data || {}, 'cpu_c')) return { value: data.cpu_c, at: data.cpu_at, q: data.cpu_q };
    const legacy = typeof data?.text === 'string' && data.text.match(/(?:CPU\s*)?(-?\d+(?:\.\d+)?)\s*(?:℃|°C)/)?.[1];
    return legacy ? { value: Number(legacy) } : null;
  }
  const computerSampleAt = blockAt;
  const computerHidden = (data, kind) => data?.withdrawn || kind === 'public' && U.visitorWholeHidden(data);
  const computerRevoked = read => read && (read.meta?.withdrawn || read.meta?.publicationRevoked ||
    !read.data && read.viewer?.device === 'invalid' || computerHidden(read.data, viewerKind(read)));
  const computerFailed = row => row?.read_error || row?.refresh_error || ['unknown', 'unavailable', 'error', 'failed'].includes(row?.q) ||
    ['unknown', 'unavailable', 'error', 'failed'].includes(row?.state);
  function computerHasValue(row) {
    return Number.isFinite(row?.value) && (!computerFailed(row) || row.q === 'stale' && timed(computerSampleAt(row)));
  }
  function oldComputerSample(row, visitorAt = hardwareReadAt.has(row) ? hardwareReadAt.get(row) : homeVisitorAt) {
    const age = Date.parse(visitorAt || window.Live.clock()) - Date.parse(computerSampleAt(row));
    return lastState?.offline || oldReading(row) || computerFailed(row) || age < 0 || age > (row?.stale_after > 0 ? row.stale_after : 86400) * 1000;
  }
  const freshTemperature = row => Number.isFinite(row?.value) && timed(computerSampleAt(row)) && row.stale_after > 0 && row.q === 'ok' && !oldComputerSample(row);
  let temperatureCurrent;
  const fastHardwareIds = ['cpu', 'cpu-temp', 'memory', 'memory-total', 'memory-available'];
  const homeMetricIds = new Set([...fastHardwareIds, 'gpu', 'gpu-temp', 'disk-free', 'uptime']);
  // 小包只改画出来的行。保留最近主包的原始读数供撤回时复原。
  const copyFastHardware = metrics => metrics?.map(row => fastHardwareIds.includes(row.id) ? { ...row } : row);
  let mainHardware, hardwareOverlay = false;
  const cpuPair = (row, top) => Number.isFinite(row?.value) && timed(computerSampleAt(row)) &&
    Array.isArray(top) && top.length > 0 && top.every(app => Number.isFinite(app?.value) &&
      (app.display_label || app.name) && Date.parse(app.at) === Date.parse(computerSampleAt(row)));
  const hardwareReadAt = new WeakMap();
  function preserveComputerSamples(current, previous) {
    if (!previous?.metrics) return;
    const samples = new Map((current.metrics || []).map(row => [row.id, row]));
    for (const prior of previous.metrics) {
      if (!homeMetricIds.has(prior.id) || !computerHasValue(prior) || !timed(computerSampleAt(prior))) continue;
      const row = samples.get(prior.id);
      const valid = computerHasValue(row), missing = !valid || computerFailed(row);
      const paired = prior.id === 'cpu' && cpuPair(prior, previous.apps_now?.cpu);
      if (prior.id === 'cpu' && !paired && cpuPair(row, current.apps_now?.cpu)) continue;
      if (valid && Date.parse(computerSampleAt(row)) >= Date.parse(computerSampleAt(prior)) &&
          (!paired || cpuPair(row, current.apps_now?.cpu))) continue;
      if (prior.id === 'cpu') current.apps_now = { ...current.apps_now, cpu: paired ? previous.apps_now.cpu : [] };
      const kept = missing ? { ...prior, q: 'stale', read_error: true } : { ...prior };
      hardwareReadAt.set(kept, hardwareReadAt.has(prior) ? hardwareReadAt.get(prior) : homeVisitorAt);
      samples.set(prior.id, kept);
    }
    current.metrics = [...samples.values()];
  }
  const keepComputerWords = html => html
    .replace(/(?:明细|记录到)(?![^<>]*>)/g, '<span class="live-unit">$&</span>')
    .replace(/(?:正在|上次|总容量|(?:\d{4}-)?\d{2}-\d{2}(?: \d{2}:\d{2}(?::\d{2})?)?)(?![^<>]*>)/g, '<span class="l1-unit">$&</span>');
  function renderComputer(d, screen, phoneData, visitorAt = homeVisitorAt) {
    if (computerHidden(d, viewer)) return emptyCard('computer', d);
    const trafficBytes = bytes => U.trafficBytes(bytes);  // 按 1024 进位，和海外流量页同一个函数
    const p = parts.computer;
    const offline = lastState?.offline;
    const shutdown = lastState?.hostOff && source === 'fallback';
    const hasTraffic = row => [row?.upload, row?.download, row?.hour_bytes].some(Number.isFinite);
    const m = Object.fromEntries((d.metrics || []).map((x) => [x.id, x]));
    const val = (x, f) => computerHasValue(x) ? f(x) : null;
    const missing = (label, row) => offline ? '' : row?.q === 'warming' ? U.waitCell(U.waitWord, label, true)
      : U.waitMissingHtml(null, `${label}${computerFailed(row) ? '这次' : ''}没读到`, computerFailed(row));
    const fmtTemp = n => `${Math.round(n)}℃`;
    const sampleAt = node => computerHasValue(node) && timed(computerSampleAt(node)) ? computerSampleAt(node) : null;
    const uptime = screen?.uptime ?? val(m.uptime, x => x.value);
    const summary = typeof d.text === 'string' ? d.text : '';
    const boot = Number.isFinite(uptime) ? `开机 ${U.minutes(Math.floor(uptime / 60))}` : summary.match(/(?:开机|主机开了)\s*\d+\s*小时(?:\s*[1-9]\d*\s*分钟)?/)?.[0].replace(/^主机开了/, '台式机开了');
    const cpu = computerTemperature(d);
    const bootAt = screen?.uptime != null ? screen.computer_at : computerSampleAt(m.uptime);
    paintHTML(p.head, U.itemTextUnits(keepComputerWords(cardHead([typeof d.text === 'object' && d.text], '电脑', { href: href('computer') }))));
    const isLaptop = x => x.id === 'secondary' || x.id === 'secondary_laptop';
    const devices = (d.devices || []).map(x => shutdown && isLaptop(x) ? x : U.laptopConnection(x, visitorAt));
    const laptopReading = x => {
      if (!x) return '';
      const stamp = recordStamp(x.observed_at) || recordStamp(x.at);
      if (stamp && ['online', 'offline'].includes(x.state)) return `上次读到${x.state === 'online' ? '在线' : '连不上'} · ${stamp}`;
      const lastOnline = recordStamp(x.last_online);
      return lastOnline ? `上次在线 ${lastOnline}` : '';
    };
    const savedLaptop = shutdown && (devices.filter(isLaptop).map(laptopReading).find(Boolean) ||
      window.Live.fallbackResource('computer')?.devices?.filter(isLaptop).map(laptopReading).find(Boolean));
    if (shutdown && !devices.some(isLaptop)) devices.push({ id: 'secondary_laptop' });
    laptopState = devices.find(x => x.id === 'secondary_laptop')?.state;
    const phone = phoneData || devices.some(x => x.id === 'phone') ? phoneConnection(phoneData, devices.find(x => x.id === 'phone')) : null;
    if (phone && !devices.some(x => x.id === 'phone')) devices.push({ id: 'phone' });
    const diskGrowth = x => x.growth == null ? '' : x.growth === 0 ? '本周已用无变化'
      : `本周已用${x.growth < 0 ? '减少' : '增加'} ${quantity(x, 'growth', n => U.gb(Math.abs(n)))}`;
    const growthTop = d.storage_growth_top;
    const savedTraffic = shutdown && !hasTraffic(d.traffic) && window.Live.fallbackResource('computer/traffic');
    const traffic = shutdown ? [d.traffic, savedTraffic].find(hasTraffic) : d.traffic;
    const fileGrowth = value => U.fieldHtml(value, { name: '分类占用', kind: viewer });
    const growthHidden = viewer === 'public' && U.privateField(growthTop);
    const grown = !growthHidden && Number.isFinite(growthTop?.bytes);
    const growthGap = !growthHidden && (d.storage_growth_gap || growthTop?.gap);
    const growthSpan = grown && timed(growthTop.growth_from) && timed(growthTop.at)
      && `${U.date(growthTop.growth_from)} 至 ${U.date(growthTop.at)}`;
    const growthReading = growthHidden ? fileGrowth(growthTop)
      : !grown ? '还不能比较' : growthTop.bytes > 0
        ? `<strong>${fileGrowth(growthTop.name)}</strong> ${bigNumber('+' + U.trafficBytes(growthTop.bytes))}`
        : '已比较的类别都没有增加';
    // 读数不是今天的（离线旧页过了半夜）写日期，不叫“今天”（M062）
    const trafficAt = traffic?.from || traffic?.to, trafficDay = timed(trafficAt) && day(trafficAt) !== day(window.Live?.clock?.() ?? Date.now()) ? U.date(trafficAt) : '今天';
    const trafficReading = traffic?.upload != null && traffic?.download != null
      ? `<span class="kv-lead">${trafficDay}</span> ${bigNumber(quantity({ value: traffic.upload + traffic.download, q: isLower(traffic, 'upload') || isLower(traffic, 'download') ? 'partial' : 'ok' }, 'value', trafficBytes))}`
      : traffic?.upload != null || traffic?.download != null ? textPhrases([`上传 ${quantity(traffic, 'upload', trafficBytes)}`, `下载 ${quantity(traffic, 'download', trafficBytes)}`]) : '';
    const diskFree = m['disk-free'];
    const drive = [diskFree?.drive, diskFree?.note, diskFree?.label].find(value => typeof value === 'string' && /^[A-Z]\s*[:：]?\s*(?:盘(?:剩余)?)?$/i.test(value.trim()))?.trim()[0].toUpperCase();
    const diskHref = drive ? `/live/storage/#storage-disk-${drive}` : '/live/storage/#disks-card';
    const trafficTo = timed(traffic?.to) ? traffic.to : shutdown && traffic ? blockAt(traffic) || at : null;
    const trafficHour = timed(traffic?.to) && day(traffic.to) !== day(Date.parse(traffic.to) - 3600000) ? '近一小时（含昨晚）' : '近一小时';
    const trafficNotes = [...new Set([traffic?.note, traffic?.q === 'partial' && traffic.gap].filter(Boolean))];
    const memorySpec = U.memorySpec?.(d?.hardware?.memory ?? d?.memory?.spec, d?.hardware?.source_at);   // 频率、时序、同步：回包里有才写（M654）
    const newest = newestOf([m.cpu, cpu, m.gpu, m['gpu-temp'], m.memory, m['memory-total'], diskFree].map(sampleAt).concat(grown && growthTop.at, trafficTo, bootAt));
    // 这次没读到、先摆着上一次的数：时刻后面照共用说法写一句
    const mark = (...samples) => {
      const failed = !offline && samples.filter(([, node]) => computerHasValue(node) && computerFailed(node)).map(([label]) => label);
      return sampleMark(samples.map(([label, node]) => [label, sampleAt(node)]), newest,
        failed?.length ? U.waitMissingHtml(null, `${failed.join('、')}这次没读到`, true) : '');
    };
    const miss = (label, row) => (html => html && `<span class="kv-miss">${html}</span>`)(missing(label, row));
    // 占用到九成算高：数字橙色，条橙到红
    const load = (label, use, heat) => {
      const hot = use?.value >= 90;
      return { label, link: route('/live/computer/#grp-cpu'), at: mark(['占用', use], ['温度', heat]), size: 'lg',
        main: [val(use, x => bigNumber(quantity(x, 'value', n => `${Math.round(n)}%`), hot)) || miss('占用', use),
          val(heat, x => `<span class="kv-side">${quantity(x, 'value', fmtTemp)}</span>`) || miss('温度', heat)].filter(Boolean).join(' '),
        bar: val(use, x => meter(x.value, 100, hot ? 'hot' : 'green')) };
    };
    // 没数的格照共用的等数、读不到说法
    const unread = (label, row) => `<span class="row__sub">${row?.q === 'warming' ? U.waitCell(U.waitWord, label) : U.waitMissingHtml(lastState?.nextAt, `${label}${computerFailed(row) ? '这次' : ''}没读到`, computerFailed(row))}</span>`;
    const spec = memorySpec ? memorySpec.split(' · ') : [], specAt = /^截至 /.test(spec.at(-1)) ? spec.pop().slice(3) : '';
    const specGroups = spec.length > 1 && /^(同步|异步)$/.test(spec.at(-1))
      ? [...spec.slice(0, -2), spec.slice(-2).join(' · ')] : spec;
    const specLine = specGroups.map((part, i) => `<span>${i ? '· ' : ''}${esc(sp(part))}</span>`).join(' ');
    const occupants = key => {
      if (key === 'cpu' && !cpuPair(m.cpu, d.apps_now?.cpu)) return '';
      const rows = (d.apps_now?.[key] || []).filter(row => Number.isFinite(row.value) && (row.display_label || row.name));
      if (!rows.length) return '';
      const apps = rows.slice(0, 2).map(row => {
        const name = U.fieldHtml(row.display_label || row.name, { kind: viewer, name: '程序名', place: 'label' });
        const n = key === 'cpu' ? Math.round(row.value) + '%' : U.gb(row.value);
        return `${name} <span class="live-unit">${esc(n)}</span>`;
      });
      const at = rows[0].at;
      const stamp = timed(at) && Math.abs(Date.parse(at) - Date.parse(sampleAt(m[key]))) >= 60000
        ? ` <span class="kv-at">${esc(recordStamp(at))}</span>` : '';
      apps[apps.length - 1] += stamp;
      const names = apps.map(app => `<span class="kv-app">${app}</span>`);
      return `<span class="kv-occupants"><b>${rows.length > 1 ? '占用前两名' : '占用最多'}</b><span class="kv-apps">${names.join('')}</span></span>`;
    };
    const diskHot = ['amber', 'red'].includes(U.status(diskFree).tone) || ['yellow', 'red'].includes(d.groups?.find(g => g.key === 'disk')?.level);
    const cells = [
      { ...load('CPU', m.cpu, cpu), lamp: lamp(m.cpu), notes: [occupants('cpu')] },
      load('显卡', m.gpu, m['gpu-temp']),
      { label: '内存', link: route('/live/computer/#grp-memory'), at: mark(['已用', m.memory], ['总量', m['memory-total']]),
        main: [val(m.memory, x => `<span class="kv-lead">用了</span> ${bigNumber(quantity(x, 'value', U.gb))}`) || miss('已用', m.memory),
          val(m['memory-total'], x => `<span class="kv-total">共 ${quantity(x, 'value', U.gb)}</span>`) || miss('总容量', m['memory-total'])].filter(Boolean).join(' '),
        bar: val(m.memory, x => val(m['memory-total'], all => meter(x.value, all.value, 'violet'))),
        notes: [spec.length && `<span class="kv-memory-spec">${specLine}</span>${specAt ? ` <span class="kv-at">${specAt}</span>` : ''}`, occupants('memory')] },
      { label: '最紧的盘', link: route(diskHref), lamp: lamp(diskFree), at: mark(['', diskFree]), row: diskFree,
        main: val(diskFree, x => { const label = x.note || (x.drive ? sp(x.drive).replace(/([A-Za-z]):?\s*(?:盘)?/g, '$1 盘') : x.label === '最紧的盘' ? '' : typeof x.label === 'string' ? x.label.replace(/剩余$/, '') : x.label) || ''; return `<span class="kv-lead"><span class="disk-note">${U.fieldHtml(label, { name: '磁盘', kind: viewer })}</span>还剩</span> ${bigNumber(quantity(x, 'value', U.gb), diskHot)}`; }),
        bar: val(diskFree, x => meter(x.used ?? x.total - x.value, x.total, diskHot ? 'hot' : 'blue')),
        notes: [val(diskFree, x => esc(diskGrowth(x)))] },
      { label: '近 7 天占空间涨得最多', link: route('/live/storage/#category-growth'), at: grown ? sampleMark([['', growthTop.at]], newest) : '', size: 'sm',
        main: `<span class="kv-growth">${growthReading}</span>`,
        notes: [growthSpan, growthGap ? fileGrowth(growthGap) : !growthHidden && !grown && '缺少分类占用的起止读数'] },
      { label: '海外流量', link: route('/live/traffic/'), at: trafficReading ? sampleMark([['', trafficTo]], newest) : '', size: 'sm', main: traffic ? trafficReading : null,
        notes: [traffic?.hour_bytes != null && `${trafficHour} ${U.nowrap(quantity(traffic, 'hour_bytes', trafficBytes))}`, ...trafficNotes.map(note => U.fieldHtml(note, { name: '流量说明', kind: viewer }))] },
    ].filter(c => !offline || c.main).map(c => ({ ...c, main: c.main ? U.itemTextUnits(c.main) : unread(c.label, c.row) }));
    paintHTML(p.kv, readingCells(cells));
    // 开机时长和重启判断分别用自己的采时。
    const deviceLine = devices.filter(x => x.id !== 'main').map(x => {
        if (x.id === 'phone') {
          const text = phone || '手机连接线路未记录';
          const line = connectionLine(text, 'clamp(12px,7.8cqi,1em)');
          return `<a class="kv__link kv-device-state" style="flex:none;max-inline-size:100%;font-size:clamp(13px,8.5cqi,1em);white-space:normal;overflow-wrap:anywhere" href="${esc(route('/live/phone/'))}">${line}</a>`;
        }
        const name = { secondary: '笔记本', secondary_laptop: '笔记本', remote: '远程' }[x.id] || sp(x.label || x.name || x.title || x.text) || x.id;
        // 笔记本连不上时和旁边手机一样写从几点起（后台 offline_since，M918）
        const offSince = x.state === 'offline' && x.id === 'secondary_laptop' && Number.isFinite(Date.parse(x.offline_since))
          ? `\u00a0· ${day(x.offline_since) !== day(window.Live?.clock?.() ?? Date.now()) ? `${U.date(x.offline_since)} ` : ''}${U.time(x.offline_since)} 起` : '';
        // 笔记本的本轮连接读数晚了，还能显示后台留的最近一次在线时间。
        const lastOnline = x.availability === 'unavailable' && ['secondary', 'secondary_laptop'].includes(x.id) && recordStamp(x.last_online);
        // 状态内部的“·”照旧，各台设备之间由设备行的间距分开。
        const since = x.availability === 'unavailable' && timed(x.unavailable_since) ? `\u00a0· 自 ${U.date(x.unavailable_since)} ${U.time(x.unavailable_since)} 起` : '';
        const status = shutdown && isLaptop(x) ? savedLaptop || '状态在关机时读不到'
          : x.state === 'online' ? x.id === 'remote' ? '连得上' : '在线' : x.state === 'offline' ? '连不上' + offSince
          : lastOnline ? `上次在线 ${lastOnline}` : x.availability === 'unavailable' ? `状态还没读到${since}` : U.collectionText('状态');
        if (x.id === 'secondary' || x.id === 'secondary_laptop') {
          // 读不到状态是结论、不是在等，不放细条；“（自 几点 起）”不拆开，放不下整段折到下一行，跟卡头“（上次 几点）”一个写法；这一台单独占一行，下一台从新行接。
          if (status.startsWith('状态还没读到')) {
            const tail = status.slice('状态还没读到'.length).replace(/^\u00a0·\s*/, '');
            return `<a class="kv__link kv-device-state" style="display:block;max-inline-size:100%;white-space:normal" href="${esc(route('/live/laptop/'))}">${tail ? `${esc(name + '状态还没读到')}<wbr><span class="live-unit">（${esc(tail)}） ›</span>` : U.withChevron(esc(name + '状态还没读到'), true)}</a>`;
          }
          const reading = (name + status).match(/^(.*?) ((?:(?:\d{4}-)?\d{1,2}-\d{2} )?\d{1,2}:\d{2}(?::\d{2})?(?: 起)?)$/);
          const label = reading ? `${fittedLine(esc(reading[1]))} <wbr>${U.withChevron(esc(reading[2]))}`
            : U.withChevron(shutdown && !savedLaptop
              ? esc(name + status).replace(/读不到$/, '<span class="live-unit">读不到</span>') : esc(name + status), true);
          return `<a class="kv__link kv-device-state" style="flex:none;max-inline-size:100%;white-space:normal" href="${esc(route('/live/laptop/'))}">${label}</a>`;
        }
        return `<span class="kv-device-state">${esc(name + status)}</span>`;
      }).join('');
    const bootLine = boot && esc(boot.replace(/^(?:开机|台式机开了)\s*/, ''));
    const line = (label, html, at = '') => html ? `<div class="kv__row kv-line"><dt>${label}</dt><dd><span class="kv-line__v">${html}</span>${at}</dd></div>` : '';
    const lines = line(`<a href="${esc(route('/live/computer/'))}">设备 ›</a>`, deviceLine && U.itemTextUnits(deviceLine))
      + line('开机', bootLine, boot ? sampleMark([['', bootAt]], newest) : '');
    p.lines.hidden = !lines;
    paintHTML(p.lines, lines);
    window.showRestart(p.restart, route, offline || source === 'fallback', viewer, d.interrupt);
    computerStability(p.why, d.stability_note);
    readingTitles(cards.computer);
  }

  function computerStability(host, note) {
    const text = typeof note === 'string' ? note.replace(/\b\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?/g, at => `${U.date(at)} ${U.time(at)}`) : note;
    host.hidden = !text; paintHTML(host, U.fieldHtml(text, { name: '严重异常', kind: viewer }));
  }
  // 手机离线怎么说（主持 11-26 照 C2 建议定，手机页同一套）：电脑的调试连接和 Tailscale 都找不到手机 →“手机离线 · HH:MM 起”，
  // 时刻是和 presence 同级的 offline_since；只有电脑到手机的调试连接断 →“电脑连不上手机 · HH:MM 起”，时刻是 offline.since
  function phoneOffText(d) {
    // 带不带日期拿现在的北京日期比（和手机页、电脑页一致），不拿这份数的时刻当今天
    const at = value => Number.isFinite(Date.parse(value)) ? U.cutoffStamp(value, undefined, window.Live?.clock?.() ?? Date.now(), false) : '';
    // 卡上大字只放“手机离线”，时刻跟在后面一行小字里（和原来“手机连不上 · 几点起”一样的排法，大字不折行）
    if (d?.presence?.state === 'offline') { const since = at(d.offline_since); return `手机离线${since ? ` · ${since} 起` : ''}`; }
    const since = at(d?.offline?.since);
    return `电脑连不上手机${since ? ` · ${since} 起` : ''}`;
  }
  // —— 手机：每样数自己的时刻；连不上时保留上一次，缺数不补零 ——
  let phoneGapSkip = [];   // renderPhone 定：这几块的统计说明已挪到别处或不该接在卡头下，卡头下那句读数说明（renderCards 末尾）不再写
  const phoneScopeNote = m => m.lower_bound && /^(screen_on|unlocks|traffic_today(?:_mobile)?)$/.test(m.id) && m.note;
  U.onBeijingDayChange(() => {
    if (home?.phone && !lastState?.publicPaused && !lastState?.meta?.withdrawn && !home.phone.withdrawn &&
        !(viewer === 'public' && U.visitorWholeHidden(home.phone)) && hasCardData('phone', home.phone))
      U.anchor(() => renderPhone(home.phone));
  });
  function renderPhone(d) {
    const p = parts.phone, unknown = !d || d.state === 'unknown';
    const offline = d?.state === 'offline' || d?.offline === true, metrics = d?.metrics || [];
    // 后台给了 presence、两条路的证据都不够（unknown），调试连接也不是确实断了：写“手机连接状态暂时读不到”（主持 11-26 定）。
    // 手机真采到的亮屏、解锁照旧留在大字（主持 01:56 定）；这句在卡底那行连接说明里（phoneConnection，小字）已经写了，卡头不再重复。一样数都没有时才由它当整句
    const unclear = !offline && d?.presence?.state === 'unknown';
    const m = Object.fromEntries(metrics.map(x => [x.id, x]));
    const value = id => ['unavailable', 'computing'].includes(m[id]?.state) ? null : m[id]?.value;
    const dayLabel = (row, fallback) => {
      const at = row?.period_date || row?.coverage?.from || row?.at;
      if (!Number.isFinite(Date.parse(at))) return fallback;
      const d = day(at), today = day(Date.now());
      return d === today ? '今天' : `${d.slice(0, 4) !== today.slice(0, 4) ? d : U.date(at)} `;
    };
    const screenLabel = `${dayLabel(m.screen_on, '上次')}亮屏`;
    const duration = value('screen_on') == null ? U.collectionText("亮屏", m.screen_on)
      : quantity(m.screen_on, 'value', n => n > 0 && n < 60 ? `${Math.floor(n)} 秒` : U.minutes(Math.floor(n / 60)));
    const usage = value('screen_on') == null ? duration : `${screenLabel} ${duration}`;
    const unlocks = value('unlocks') == null ? U.collectionText("解锁", m.unlocks) : `解锁 ${quantity(m.unlocks, 'value')} 次`;
    const low = U.lowBatteryLevel(m.battery, m.charging);
    const battery = low && !['red', 'blue'].includes(m.battery.level) ? { ...m.battery, level: low } : m.battery;
    const batteryStatus = U.status(battery), storageStatus = U.status(m.storage_free);
    const batteryHot = ['amber', 'red'].includes(batteryStatus.tone), storageHot = ['amber', 'red'].includes(storageStatus.tone);
    const received = d?.received;
    const connection = phoneConnection(d)?.replace(/^手机((?:上次)?经)/, '电脑$1');
    const collectionGap = received?.gap;
    const gapStart = recordStamp(collectionGap?.from), gapEnd = recordStamp(collectionGap?.to);
    const lostPeriod = collectionGap?.text === '数据有缺口，原因没查到' && gapStart && gapEnd
      ? `${gapStart}–${gapEnd} 这段时间缺少记录，原因还不知道` : collectionGap?.text;
    const reason = offline ? d.offline?.cause : lostPeriod || (!(batteryHot || storageHot) && ['yellow', 'red'].includes(d?.level) ? d?.reason : null);
    // 卡底那行有原因时会写成“手机连接状态暂时读不到 · 原因”：卡头就不再说这句，照读不到的老说法写（判 C2b 末尾；留卡底原有那行，同 7ad0f7f13）
    const text = unknown ? unclear && !(reason && connection) ? '手机连接状态' + U.againWord : U.collectionText("手机", d) : offline ? phoneOffText(d) : value('screen_on') != null ? `手机${usage}${value('unlocks') == null ? '' : ` · ${unlocks}`}` : d.text || `手机${usage} · ${unlocks}`;
    const primary = metrics.find(x => typeof value(x.id) === 'number');
    const screenGap = !offline && !unknown && value('screen_on') == null ? m.screen_on?.gap || d?.blocks?.usage?.reason || d?.reason || usage : '';
    // 读不到亮屏时卡头照原来整句；电量（或别的读数）下面各行已经写了，不再提到卡头写第二遍，剩不下字就写“手机”，后面照常接型号（M1805）。
    // 状态不明时下面不画各行，照旧提到卡头
    const fallbackHead = !offline && (screenGap || U.isMissingText(text)) ? join([value('screen_on') != null && usage, value('unlocks') != null && unlocks, unknown && (value('battery') != null ? `电量 ${quantity(m.battery, 'value', n => `${n}%`)}` : primary && `${primary.label || ''} ${quantity(primary, 'value')} ${primary.unit || ''}`), !screenGap && text]) || '手机' : text;
    // 手机型号：回包里手机的市场名（data.device，没有就用电脑那块登记的手机名 hw），接在“解锁 N 次”那一行后面；都没有就不写。
    const model = d?.device?.market_name ?? home?.computer?.devices?.find(x => x.id === 'phone')?.hw;
    const phoneHead = !unknown && typeof model === 'string' && model.trim() ? `${fallbackHead} · ${model.trim()}` : fallbackHead;
    const readingTimes = ids => [...new Set(ids.map(id => {
      const metric = m[id], sampled = metric?.source_at ?? metric?.at;
      if (!timed(sampled) || value(id) == null) return '';
      return `截至 ${recordStamp(sampled)}`;   // 读数时刻全站只写“截至”，手机离线、断线看旧数也一样，同一张卡不混用“上次”（M1664）
    }))].filter(Boolean).map(text => `<span class="phone-reading-time">${esc(text)}</span>`);
    const usageCutoff = !unknown && readingTimes(['screen_on', 'unlocks']);
    // 亮屏读到了：标题照别的卡只写“手机 ›”，亮屏时长当这张卡的重点数字，用智能体卡那套深绿大字放一行；解锁和型号跟在旁边小字（M1706）。
    // 读不到亮屏、离线、状态不明时照原来的整句，只是字号跟别的卡标题一样
    const big = !offline && !unknown && !screenGap && value('screen_on') != null && !U.isMissingText(text);
    // 卡头写整句时（离线、亮屏没读到），整块那句统计说明（回包 gap，取的是手机几组里头一组的原因，常是手机页应用改动、采集那几组的）不再接在卡头下：
    // 亮屏没读到时它跟“亮屏统计这一轮没读到”两句打架；离线时亮屏、解锁自己的统计覆盖说明跟着那两个数挪到下面“今天亮屏”那格（M1804、M1805）。
    // 亮屏、解锁真有漏（统计时段里没记到的满 1 分钟）才说只算了有记录的部分，写在这两个数旁边；没漏就不写，整块那句也不挂在亮屏下面（M1807）
    phoneGapSkip = [d, ...(big || offline ? [m.screen_on, m.unlocks] : [])];
    const usageGaps = big || offline ? [...new Set([m.screen_on, m.unlocks].filter(Boolean).flatMap(x => {
      const missed = (Date.parse(x.coverage?.to) - Date.parse(x.coverage?.from)) / 1000 - x.coverage?.observed_s;
      const said = [phoneScopeNote(x), x.q === 'partial' && x.gap].filter(Boolean);
      return !Number.isFinite(missed) ? said : missed < 60 ? [] : said.length ? said : ['只显示有记录的部分'];
    }))] : [];
    const usageNotes = usageGaps.map(g => U.fieldHtml(g, { name: '读数说明', kind: viewer }));
    const sampled = id => value(id) == null ? null : m[id].source_at ?? m[id].at;
    const firstAt = ids => ids.map(sampled).filter(timed).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
    const newest = newestOf(metrics.map(x => sampled(x.id)));
    const usageAt = sampleMark([['亮屏', sampled('screen_on')], ['解锁', sampled('unlocks')]], newest);
    const bigLine = big ? `${typeof model === 'string' && model.trim() ? ` <span class="phone-model">${esc(model.trim())}</span>` : ''}<span class="b6-big phone-big"><strong><span class="phone-big__label">${esc(screenLabel)}</span> <span class="phone-big__value">${esc(duration).replace(/\d+(?:\.\d+)?/g, '<em>$&</em>').replace(/^至少\s*/, '<small>至少</small> ')}</span></strong></span><span class="phone-usage"><span>${wrapPhrases([value('unlocks') != null && esc(unlocks), ...usageNotes])}</span>${usageAt}</span>` : '';
    // 整句卡头（改版前的样子）：亮屏没读到时照它画；读到了也拿它的字给顶栏“问情况”，复制出去的跟改版前一字不差（含截至、上次时刻和缺数原因）
    const cutoffHtml = usageCutoff?.length ? `<span class="row__sub phone-head-cutoffs">${wrapPhrases(usageCutoff)}</span>` : '';
    const gapHtml = screenGap ? `<br><span class="row__sub">${U.fieldHtml(screenGap, { name: '亮屏情况', kind: viewer })}</span>` : '';
    const headLine = cardHead(phoneHead, '手机', { href: href('phone'), arrowInTail: true }).replace(/(<span class="head__tail">[\s\S]*?)(<\/a>)/, '<span class="phone-head-tail">$1</span>$2');
    const sentenceHead = headLine + (cutoffHtml ? `<br>${cutoffHtml}` : '') + gapHtml;
    const askBox = document.createElement('template');
    askBox.innerHTML = unitsFor(p.head, sentenceHead);
    p.head.dataset.ask = askBox.content.textContent.replace(/›/g, '').trim();
    // 手机离线时亮屏、解锁挪到下面“今天亮屏”那行，那行自己标了截至：卡头只留“手机离线 · 几点起 · 型号”，不再写同一个时刻（M1799）；“问情况”复制的字照旧
    paintHTML(p.head, big ? cardHead('手机', '手机', { href: href('phone') }) + bigLine : offline ? headLine : sentenceHead);
    cards.phone.dataset.phoneState = d?.state || 'unknown';
    const charging = value('charging'), temp = value('battery_temp');
    const kind = value('net_kind'), trafficId = m.traffic_today ? 'traffic_today' : 'traffic_today_mobile';
    const wifiField = value('ssid') && typeof value('ssid') === 'object' ? { visibility: m.ssid?.visibility, ...value('ssid') } : m.ssid;
    const wifiName = value('ssid') != null || m.ssid?.visibility ? U.fieldHtml(wifiField, { name: 'WiFi 名称', kind: viewer }) : U.collectionText("WiFi 名称", m.ssid);
    const carrier = value('carrier');
    const net = kind === 'wifi' ? ['WiFi', wifiName] : kind && typeof kind === 'object' ? [U.fieldHtml(kind, { name: '联网方式', kind: viewer })] : kind === 'none' ? ['没网']
      : ['sim1', 'sim2'].includes(kind) ? [kind.toUpperCase(), carrier ? U.fieldHtml(typeof carrier === 'object' ? { visibility: m.carrier?.visibility, ...carrier } : m.carrier, { name: '运营商', kind: viewer }) : U.collectionText('运营商', m.carrier)] : [U.collectionText()];
    // 上网那行末尾写 VPN 开没开（M1494，本人 12-03 02:58 同意，两版都写）：测到的是手机现在上网走没走 VPN，不一定是出海；没网或这一项读不到就不写
    const vpn = typeof value('vpn_active') === 'boolean' && kind && kind !== 'none' ? [value('vpn_active') ? 'VPN 开着' : 'VPN 没开'] : [];
    const days = value('storage_days_to_full');
    const growth = days != null && days <= 60 ? textPhrases([value('storage_week_growth') != null && `这周涨 ${quantity(m.storage_week_growth, 'value', U.gb.scaled)}`, `照这样${isLower(m.storage_days_to_full, 'value') || days < 1 ? '' : '约'} ${quantity(m.storage_days_to_full, 'value', daysText)}满`]) : '';
    const pendingStorage = textPhrases([...new Set(['storage_week_growth', 'storage_days_to_full'].filter(id => m[id]?.value === null && m[id]?.accumulating).map(id => U.accumulatingText(m[id].accumulating)))]);
    // 没有总量的不画条；电量、存储按提醒灯变橙；只有确定没在充电时才按电量补灯
    const read = (id, format) => quantity(m[id], 'value', format), gap = (label, id) => `<span class="kv-miss">${esc(sp(U.collectionText(label, m[id])))}</span>`;
    const total = id => `<span class="kv-total">共 ${read(id, U.gb.scaled)}</span>`;
    const batterySide = join([charging == null ? '' : charging ? '在充电' : '没充电', temp == null ? '' : read('battery_temp', n => `${n}℃`)]);
    const netLine = wrapPhrases([...net, ...vpn]), hasTraffic = value(trafficId) != null;
    const used = [value('storage_total') - value('storage_free'), value('storage_total')];
    const cells = [
      offline && { label: screenLabel, group: 'usage', wide: true, at: usageAt, size: 'sm', notes: usageNotes,
        main: [value('screen_on') == null ? gap('亮屏', 'screen_on') : bigNumber(duration), value('unlocks') == null ? gap('解锁', 'unlocks') : `<span class="kv-side">${esc(unlocks)}</span>`].join(' ') },
      { label: '电量', group: 'battery', id: 'battery', status: battery, at: sampleMark([['电量', sampled('battery')], ['充电', sampled('charging')], ['温度', sampled('battery_temp')]], newest),
        main: (value('battery') == null ? gap('电量', 'battery') : bigNumber(read('battery', n => `${n}%`), batteryHot)) + (batterySide && ` <span class="kv-side kv-side--plain">${esc(batterySide)}</span>`),
        bar: value('battery') != null && meter(value('battery'), 100, batteryHot ? 'hot' : 'green') },
      { label: '存储', group: 'storage', id: 'storage_free', status: m.storage_free, at: sampleMark([['剩余', sampled('storage_free')], ['总量', sampled('storage_total')]], newest),
        main: (value('storage_free') == null ? gap('剩余空间', 'storage_free') : `<span class="kv-lead">还剩</span> ${bigNumber(read('storage_free', U.gb.scaled), storageHot)}`) + ' ' + (value('storage_total') == null ? gap('总容量', 'storage_total') : total('storage_total')),
        bar: value('storage_free') != null && value('storage_total') != null && meter(...used, storageHot ? 'hot' : 'blue'),
        notes: [growth, pendingStorage] },
      (value('memory_used') != null || value('memory_total') != null) && { label: '内存', group: 'storage', id: 'memory_used', status: m.memory_used, at: sampleMark([['已用', sampled('memory_used')], ['总量', sampled('memory_total')]], newest),
        main: [value('memory_used') != null && `<span class="kv-lead">已用</span> ${bigNumber(read('memory_used', U.gb.scaled))}`, value('memory_total') != null && total('memory_total')].filter(Boolean).join(' '),
        bar: value('memory_used') != null && meter(value('memory_used'), value('memory_total'), 'violet') },
      { label: '上网', group: 'network', size: 'sm', at: sampleMark([['流量', sampled(trafficId)], ['连接', firstAt(['net_kind', 'carrier', 'ssid', 'vpn_active'])]], newest),
        main: hasTraffic ? `<span class="kv-lead">${esc(sp(`${dayLabel(m[trafficId], '上次')}手机流量`))}</span> ${bigNumber(read(trafficId, U.gb.scaled))}` : netLine, notes: [hasTraffic && netLine] },
    ].filter(Boolean);
    paintHTML(p.kv, unknown ? '' : readingCells(cells.map(c => ({ ...c, link: `${href('phone')}#grp-${c.group}`, lamp: lamp(c.status),
      // “问情况”按钮放在链接外面（M708）
      after: ['amber', 'red'].includes(U.status(c.status).tone) ? U.actions({ id: `phone-${c.id}`, text: `${c.label} ${sp(c.main.replace(/<[^>]*>/g, ''))}` }, [{ kind: 'copy', label: '问情况', intent: 'ask' }]) : '' }))));
    const receivedAt = received?.last_at;
    const arrival = receivedAt ? lastState?.offline ? `上次收到 ${recordStamp(receivedAt)}` : `${U.ago(receivedAt, lastState?.now || at)}收到` : '还没收到数据';
    const connected = !offline && (!unknown || reason) && (connection || !reason && U.collectionText('连接线路'));
    const notes = reason ? [reason] : offline || unknown ? [] : [arrival,
      received?.complete30 === true ? '近 30 天收全了' : received?.complete30 === false ? '' : U.collectionText('近 30 天', received)];
    const noteParts = notes.filter(Boolean).map(value => U.fieldHtml(typeof value === 'string'
      ? sp(value).replace(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, (_, m, d) => `${m.padStart(2, '0')}-${d.padStart(2, '0')}`) : value, { name: '手机情况', kind: viewer })).filter(Boolean);
    if (connected) noteParts.unshift(connectionLine(sp(connected)));
    p.note.hidden = !noteParts.length;
    const canLink = noteParts.length && !noteParts.some(part => part.includes('<button'));
    if (canLink) noteParts[noteParts.length - 1] = U.withChevron(noteParts.at(-1), true);
    const noteText = wrapPhrases(noteParts);
    const noteLink = canLink ? `<a class="card__note-text head__tail--link" href="${esc(route('/live/phone/#grp-collect'))}">${noteText}</a>`
      : `<span class="card__note-text">${noteText}</span>`;
    paintHTML(p.note, `${reason && !offline ? lamp(received?.gap) : ''}${noteLink}${reason ? U.actions({ id: 'phone', text: reason }, [{ kind: 'copy', label: '问情况', intent: 'ask' }]) : ''}`);
  }

  function shortRow(it, sub, link, status = it, { fresh = '', ask = false } = {}) {
    const own = /\/backup\//.test(link || '') ? '资料' : /\/issue\//.test(link || '') ? 'AI 事项' : /\/project\//.test(link || '') ? '项目变化' : '自动任务';
    const fields = (Array.isArray(it.name) ? it.name : [it.name || it.text || it]).map(v => ({ visibility: it.visibility, public: it.public, rewrite: it.rewrite, ...(v && typeof v === 'object' ? v : { text: v }) }));
    const parts = fields.map((field, i) => U.fieldHtml(field, { name: fields.length > 1 ? i ? '变化' : '项目' : own, place: 'label', kind: viewer }));
    const names = wrapPhrases(parts), hidden = viewer === 'public' && fields.some(f => f.visibility === 'owner' || f.public === 'owner' || f.hidden);
    const change = !hidden && own === '项目变化' && parts.length === 2 && parts[1];
    const withArrow = parts.map((part, i) => i === parts.length - 1 ? own === '资料'
      ? part.replace(/(AI 恢复上下文|&[\w#]+;|.)?$/u, '<span class="l1-unit">$1 ›</span>') : `${part} ›` : part);
    const label = hidden ? `<span class="row__title">${names}</span>`
      : change ? wrapPhrases([`<a href="${esc(route(link))}">${parts[0]}</a>${projectTag(it.project)}`, `<a class="home-detail-link" href="${esc(route(link + '#changes'))}">${parts[1]}&nbsp;<span class="live-unit">›${fresh}</span></a>`])
      : link ? `<a class="home-detail-link" href="${esc(route(link))}">${wrapPhrases(withArrow)}</a>` : names;
    const note = U.changeMark(it, viewer), subHtml = wrapPhrases((Array.isArray(sub) ? sub : [sub]).filter(Boolean).map(v => U.fieldHtml(v, { name: '说明', kind: viewer })));
    return { key: it.id, cls: 'row row--flat', html: `${lamp(status)}<div class="row__text"><p class="row__main">${label}${note ? ` <span class="head__rewrite">${note}</span>` : ''}${change ? '' : fresh}</p>${subHtml ? `<p class="row__sub">${subHtml}</p>` : ''}</div><div class="row__acts">${U.actions(it, ask && !it.actions?.length ? [{ kind: 'copy', label: '问情况', intent: 'ask' }] : it.actions)}</div>` };
  }
  function paintBatchCards(data, ids = ['agents', 'automation', 'ledger']) {
    for (const id of ids) {
      if (id === 'automation') {
        const d = data[id];
        if (hasAutomation(d)) paintHomeStatusCard(id, d);
        else emptyCard(id, d, statusReadNotice(d, !!data && 'automation' in data, '自动任务'));
        continue;
      }
      const card = cards[id], p = parts[id];
      const block = data[id], ready = hasCardData(id, block);
      card.classList.toggle('card--empty', !ready);
      const view = window.LiveBatchHome.render(id, ready ? block : null, { viewer, route, href: href(id), offline: !!lastState?.offline,
        now: lastState?.offline ? lastState.now || data.at : window.Live.clock(), nextAt: lastState?.nextAt, failed: block?.read_error || lastState?.readFailed });
      U.html(p.head, view.head);
      if (id === 'ledger') window.LiveBatchHome.paintTimeline(p.batch, view, viewer, true);
      else U.html(p.batch, view.body);
      p.batch.hidden = false;
      Light.tone(card, view.tone === 'repair' ? 'blue' : view.tone === 'owner' ? 'amber' : view.tone === 'ok' ? 'green' : 'off');
    }
  }
  // 后台读不到自动任务时给的兜底（今天几轮这些数全是 null、status“没数据”）不算有数，照没数那样写（M850）
  const countedToday = r => !!r && Object.entries(r).some(([k, v]) => /^(?:finished_runs|failed_runs|runs_today|repaired|repo_cleanup)$/.test(k) && v != null);
  const hasAutomation = d => d && d.q !== 'warming' && (d.card?.categories || countedToday(d.results_today) || d.running || d.problems);
  function paintHomeStatusCard(id, data, config = lastState, audience = viewer, tail = '') {
    const card = cards[id], p = parts[id], offline = !!config?.offline;
    // 访客成品里的 now 是做那份成品的时刻，时间条上的「现在」用这会儿（M1968）。
    const now = (offline ? data?.results_today?.at || data?.card?.at || data?.at || home?.at || at : !config?.meta?.visitorAt && config?.now || window.Live.clock())
      || new Date().toISOString();
    const view = window.LiveBatchHome.homeCard(id, data, { viewer: audience, route, href: href(id), offline, now,
      backup: offline || (home?.[id] === data ? source : config?.meta?.source) === 'fallback',
      liveNow: window.Live.clock(), nextAt: config?.nextAt });
    card.classList.remove('card--empty', 'card--warming');
    card.dataset.homeTotal = view.total ?? view.flexible.length;
    paintHTML(p.head, view.head, false);
    const block = id === 'tasks' ? data.card || data : data;
    const sample = block?.source_at || block?.at;
    const reference = config?.meta?.visitorAt || now;
    const stamp = !offline && (timed(data.retained_at) ? `（${recordStamp(data.retained_at)} 的数）`
      : timed(sample) && (day(sample) < day(reference) || oldReading(block) && Date.parse(reference) - Date.parse(sample) >= 15 * 60000)
        && `数据截至 ${U.date(sample)} ${U.time(sample)}`);
    p.status.hidden = !stamp;
    paintHTML(p.status, stamp ? U.nowrap(stamp) : '', false);
    p.lead.hidden = !view.lead;
    // 图格的标题、ARIA 标签和链接不分词，行内显示的文字按现有规则保词。
    if (id === 'automation') window.LiveBatchHome.paintTimeline(p.lead, view, audience);
    else U.html(p.lead, view.lead, false);
    for (const [el, rows] of [[p.fixed, view.lines || []], [p.main, view.flexible]]) {
      el.hidden = !rows.length;
      paintList(el, rows, { animate: false });
    }
    if (id === 'automation' && !view.waitingNames?.length) paintHTML(p.more, '', false);
    if (view.waitingNames?.length) paintHTML(p.more, `另 ${view.waitingNames.length} 类在等：${view.waitingNames.map((name, i, names) =>
      keepWord(name + (i < names.length - 1 ? '、' : ''))).join('<wbr>')}`, false);
    if (p.plan) { p.plan.hidden = !view.planHead; paintHTML(p.plan, view.planHead || '', false); }
    // 计划任务卡底行居中，“这次没读到”的小签挂在“截至”后面，放不下另起一行（TASKCARD1209）
    const foot = (id === 'tasks' && view.footer ? `<span class="hc-foot__at">${view.footer}</span>` : view.footer || '') + tail;
    p.summary.hidden = !foot;
    paintHTML(p.summary, foot, false);
    Light.tone(card, offline ? 'off' : { owner: 'amber', ok: 'green', repair: 'blue', off: 'off' }[view.tone]);
    fitCard(id);
    if (id === 'tasks') tickSoon();
  }
  // “下一个 · 还有 N 分钟”按这会儿的钟走字；到点重画这张卡，撤下这一条，下一条接上“下一个”。
  let soonTimer = 0, soonPassed = '';
  function tickSoon() {
    clearTimeout(soonTimer);
    const tag = parts.tasks.main.querySelector('.hc-soon[data-soon-at]'), at = tag?.dataset.soonAt;
    if (!at || !tag.isConnected) return;
    const left = Date.parse(at) - Date.parse(window.Live.clock());
    if (left <= 0) {
      if (soonPassed !== at) { soonPassed = at; paintTaskCard(); }
      return;
    }
    const text = '下一个' + window.LiveBatchHome.soonText(left);
    if (tag.textContent !== text) tag.textContent = text;
    soonTimer = setTimeout(tickSoon, (left % 60000 || 60000) + 50);
  }
  let scheduledState, taskRead, taskAgainKey = '', againTimer = 0;
  const againKey = s => !s?.offline && (s?.readFailed || s?.meta?.readFailed) ? String(s.nextAt || s.meta?.nextAt || 'failed') : '';
  function paintTaskCard(state = scheduledState) {
    const independent = partialHome(lastState);
    if (independent) {
      const task = backupCard('tasks');
      state = task ? { ...task, shownAt: task.readingAt || task.shownAt } : lastState;
    }
    const taskViewer = viewerKind(state || {}), sameViewer = taskViewer === viewer;
    const revoked = state?.meta?.publicationRevoked, scheduledFallback = state?.meta?.source === 'fallback';
    const primary = !revoked && !(source === 'previous' && state?.data && state.meta.source === 'net') && home?.tasks?.q !== 'warming' && home?.tasks?.card && home.tasks;
    const alternate = !revoked && (sameViewer || scheduledFallback) && state?.data;
    const d = primary || alternate, p = parts.tasks, card = cards.tasks;
    const config = primary ? { ...lastState, now: sameViewer && timed(state?.now) &&
      Date.parse(state.now) > Date.parse(lastState?.now || d.at) ? state.now : lastState?.now } : state;
    const offline = !!config?.offline;
    const ready = d && d.q !== 'warming' && (d.card || Object.hasOwn(d, 'readable_total') && Object.hasOwn(d, 'unreadable_total'));
    const sectionFailure = sameViewer && state?.meta?.sectionUnavailable;
    const loadingSection = sectionFailure && state.meta.sectionLoading;
    const withdrawn = revoked && !offline;
    // 这次没读到、先摆着上一次的数：不另起一行写“上次几点的数”，在“截至”后面挂小签，照读口安排的时刻倒数，1 分钟还没读到变橙（TASKCARD1209）
    const failedNow = ready && !offline && !sectionFailure && !config?.publicPaused && !!(config?.fallbackNote || config?.meta?.fallbackNote)
      && !!(config?.readFailed || config?.meta?.readFailed);
    const failingFor = Date.parse(window.Live.clock()) - Date.parse(config?.meta?.failingSince || config?.failingSince);
    if (primary) taskAgainKey = againKey(lastState);
    clearTimeout(againTimer);
    if (failedNow && failingFor < 60000) againTimer = setTimeout(() => cards.tasks.querySelector('.hc-again')?.toggleAttribute('data-long', true), 60000 - failingFor);
    const again = failedNow ? `<span class="hc-again"${failingFor >= 60000 ? ' data-long' : ''}>${U.waitMissingHtml(config.nextAt || config.meta?.nextAt, '这次没读到', true)}</span>` : '';
    const update = () => {
      const homePublication = !ready && lastState?.conn?.homePublication, first = !home && !offline;
      if (!ready && !independent && (withdrawn || homePublication || loadingSection || first || window.Live.offlineLoading() || window.Live.fallbackLoading())) {
        taskRead ||= U.reading(card.querySelector('.card__body'), { ghost: U.ghost.card(2, NAME.tasks), name: NAME.tasks });
        taskRead.set(withdrawn ? state : first ? waitState(state) : { phase: 'wait' });
      } else taskRead?.done(first && arriving());
      if (ready) {
        paintHomeStatusCard('tasks', d, config, primary ? viewer : taskViewer, again);
        if (!primary && scheduledFallback && timed(state.shownAt) &&
            Date.parse(state.shownAt) !== Date.parse(state.conn?.bannerAt)) {
          p.status.hidden = false;
          paintHTML(p.status, U.nowrap(`这是 ${recordStamp(state.shownAt)} 的数。`), false);
        }
      } else {
        emptyCard('tasks', { q: 'warming' });
        card.classList.remove('card--warming');
        paintHTML(p.head, U.head('计划任务', { href: href('tasks') }), false);
        const note = offline ? U.offlineCardText() : withdrawn ? ''
          : sectionFailure ? (loadingSection ? '' : reconnecting)
          : d?.q === 'warming' || ['idle', 'wait', 'slow', undefined].includes(state?.phase) ? U.waitWord
          : state?.meta?.status === 403 ? U.fieldText(state.text, viewer) : U.waitMissing(state?.nextAt, state?.readFailed ? '计划任务这次没读到' : '计划任务没读到', state?.readFailed);
        p.status.hidden = !note;
        if (withdrawn) p.status.dataset.withdrawnText = note;
        paintHTML(p.status, withdrawn ? `<span>${esc(note)}</span>` : esc(note), false);
      }
      if (!withdrawn) p.status.removeAttribute('data-withdrawn-text');
      card.dataset.hasReadings = ready || withdrawn ? 'yes' : '';
      if (sectionFailure) readingNote('tasks', ready ? cutoffAt('tasks', d) || state.shownAt : null);
      else U.blockNote(cardBody('tasks'), offline && !ready || failedNow ? null : config, keepWords);
      labelCard(card);
    };
    if (ready) keepReader();
    if (!home || settling()) update(); else U.anchor(update);
    balanceHome();
  }
  function renderRest(d) {
    if (hasCardData('backups', d.backups)) paintHomeStatusCard('backups', d.backups);
    else emptyCard('backups', d.backups, statusReadNotice(d.backups, true, '备份'));
    const withdrawn = d.projects?.withdrawn || viewer === 'public' && U.visitorWholeHidden(d.projects);
    if (changesPage && (changesPage.kind !== viewer || changesPage.scope !== project || withdrawn)) resetProjectChanges();
    if (withdrawn || !hasCardData('projects', d.projects)) { emptyCard('projects', d.projects); return; }
    parts.projects.changes.hidden = parts.projects.main.hidden = parts.projects.frozen.hidden = false;
    if (d.projects.q !== 'warming') {
      const text = d.projects.text;
      const counts = isLower(d.projects, 'active') || !text ? projectCount(d.projects) : text;
      const title = Number.isInteger(d.projects.total) ? [`共 ${d.projects.total} 个项目`, counts] : counts;
      paintHTML(parts.projects.head, cardHead(typeof title === 'string' ? title.replace(/\s*·\s*\d+\s*个冻结/, '') : title, '项目', { lamp: false, href: href('projects') }));
    }
    const changes = (d.projects.changes || []).slice(0, defaultCounts.projectChanges).map(c => shortRow({ ...c, name: changeName(c) }, [changeTime(c.at)], `/live/project/?id=${encodeURIComponent(c.project)}`, '',
      { fresh: fresh('project-changes', c.at) }));
    if (!changes.length && ['unknown', 'partial', 'stale'].includes(d.projects.changes_q)) changes.push({ key: 'unread', cls: 'row row--flat', html: '<p class="row__text row__sub">项目变化' + U.againWord + '</p>' });
    paintList(parts.projects.changes, changes);
    checkProjectChanges();
    renderProjectGroups(d.projects);
  }
  function renderCards(d) {
    for (const id of HOME_IDS) if (!['needs', 'backups', 'automation'].includes(id) && cards[id].classList.contains('card--empty') && hasCardData(id, d[id])) for (const el of Object.values(parts[id])) el.hidden = false;
    renderHomeNeeds(d);
    for (const [id, render] of [['chats', renderChats], ['computer', renderComputer], ['phone', renderPhone]]) if (!cardWarming(id, d[id])) render(d[id], d.screen, d.phone);
    renderRest(d);
    paintBatchCards(d);
    paintTaskCard();
    for (const id of HOME_IDS) { if (['needs', 'automation', 'backups'].includes(id)) continue; const warming = cardWarming(id, d[id]); cards[id].classList.toggle('card--warming', warming); if (warming && !parts[id].batch) paintHTML(parts[id].head, U.head(U.waitWord, { href: href(id) })); const gaps = [...new Set(statContainers(d[id]).filter(x => !(id === 'computer' && (x === d[id].traffic || x === d[id].storage_growth_top)) && !(id === 'phone' && phoneGapSkip.includes(x))).flatMap(x => [id === 'phone' && phoneScopeNote(x), x.q === 'partial' && x.gap]).filter(Boolean))]; const shown = (parts[id].head?.textContent || '') + (parts[id].note?.textContent || ''); const unique = gaps.filter(g => !shown.includes(sp(g))); parts[id].gap.hidden = warming || !unique.length || ['chats','ledger','backups'].includes(id); paintHTML(parts[id].gap, unique.map(g => U.fieldHtml(g, { name: '读数说明', kind: viewer })).join(' · ')); if (!parts[id].batch && id !== 'projects' && !hasCardData(id, d[id])) emptyCard(id, d[id]); else cards[id].classList.remove('card--empty'); if (!parts[id].batch) paintStatus(id, d[id]); }
  }
  function renderHomeNeeds(d) {
    const needs = d.needs, focus = noticeFocus(d, viewer), card = cards.needs;
    const hasTarget = focus?.section === 'needs' && (focus.item?.kind || focus.closed);
    if (needs.q === 'warming' || !hasTarget && !hasCardData('needs', needs)) {
      emptyCard('needs', needs);
      if (Number.isInteger(d.issue_summary?.total)) {
        card.classList.remove('card--empty', 'card--warming');
        renderIssueSummary(d.issue_summary, d.recovery_reviews);
      }
      return;
    }
    if (card.classList.contains('card--empty')) for (const [key, el] of Object.entries(parts.needs)) el.hidden = key === 'gap';
    card.classList.remove('card--empty', 'card--warming');
    renderNeeds(needs, focus, cutoffAt('needs', needs));
    renderIssueSummary(d.issue_summary, d.recovery_reviews);
    paintStatus('needs', { ...needs, ai_fixing_count: d.issue_summary?.fixing?.count ?? d.ai_fixing_count ?? needs.ai_fixing_count });
  }
  function cutoffAt(id, data) {
    if (id === 'chats') {
      return chatSnapshot(data || {}).observed;
    }
    if (id === 'phone' && data?.state === 'offline' && !Object.hasOwn(data, 'source_at')) return data.received?.last_at || data.at;
    if (!data || Object.hasOwn(data, 'source_at') || Object.hasOwn(data, 'at') || oldReading(data)) return blockAt(data);
    return home?.at ?? at;
  }
  // 卡头下只列回包能指认的读数；小包只带刷新标记时，用仍沿用上次窗口的近 72 小时统计。
  function chatGapNote(d, shown) {
    const tried = recordStamp(blockAt(d), d.at_precision);
    if (U.offline()) return esc(shown && shown !== tried ? `上次 ${shown} 的统计` : tried ? `上次记录于 ${tried}` : U.offlineCardText());
    const gray = d.gray_items || [], missing = Object.entries(d.missing || {});
    if (cards.chats.classList.contains('card--empty')) {
      const reasons = [...gray.map(g => g?.reason), ...missing.map(([, r]) => r?.reason_code ?? r?.reason ?? r)]
        .map(r => sp(U.fieldText(r, viewer))).filter(Boolean);
      const failed = d.read_error || d.refresh_error || reasons.some(r => !/还在读|正在读|warming/.test(r));
      return failed || reasons.length ? U.waitCell(failed ? U.againWord : U.waitWord, 'AI 对话读数', false, lastState?.nextAt) : '';
    }
    // missing 也把分轮未完、部分记录缺失列为 read_failed，先合起同一来源的具体原因。
    const sources = new Map(), updating = new Map(), failed = new Map(), partial = [];
    const gaps = [...d.source_gaps || [], ...d.board?.source_gaps || []];
    for (const [key, row, gap] of [...missing, ...gray.map(g => [g?.name, g]), ...gaps.map(g => [g?.source, g, true])]) {
      const name = sp(U.fieldText(key, viewer)).trim();
      if (!name || /^(AI 对话读数|readings)$/.test(name)) continue;
      const source = sources.get(name) || { reasons: [] };
      source.reasons.push(sp(U.fieldText(row?.reason ?? row, viewer)), row?.reason_code);
      source.at = row?.source_at ?? row?.at ?? source.at;
      source.listed ||= !gap;
      sources.set(name, source);
    }
    const { counts, observed } = chatSnapshot(d);
    const history = [counts, d.last_counts].find(row => row?.done72 != null && timed(row.window?.to));
    const sampleAt = d.board?.as_of ?? d.running_sample?.source_at ?? d.running_sample?.at ?? observed;
    // 已列出这轮确认的对话，不等于整栏都核完。空场数也不能按已确认的 0 算。
    const { working, waiting } = d.board?.columns || {};
    const hasKnownRows = col => {
      const total = U.chatFields.totalOf(col);
      return total === 0 ? col.q !== 'partial' : total > 0 && U.chatFields.listedOf(col) >= total;
    };
    const work = hasKnownRows(working), wait = hasKnownRows(waiting);
    const missingList = !work && !wait ? '对话名单' : !work ? '在干名单' : !wait ? addressed('等你回答的名单') : '';
    const unconfirmed = [work && working.q === 'partial' && '在干', wait && waiting.q === 'partial' && addressed('等你回答的')].filter(Boolean);
    if (unconfirmed.length) partial.push(unconfirmed.join('和') + '场数还没核全');
    const stats = '近 72 小时统计', blockFailed = d.read_error || d.refresh_error;
    const labels = { 对话采集: missingList || (history ? stats : '对话采集'), 对话详情: '对话正文', 帮手: '帮手名单' };
    if (d.lamp_state === 'refreshing' && history) (blockFailed ? failed : updating).set(stats, history.window.to);
    for (const [source, { reasons, at, listed }] of sources) {
      const name = labels[source] ?? source;
      const reading = reasons.some(s => /还在读|正在读|还在更新|warming/.test(s));
      const records = ['部分记录暂时读不到', '部分对话缺少可读的运行记录'].filter(text => reasons.includes(text)).join('，');
      const uncertain = reasons.some(s => /部分对话没有可确认的本轮状态|部分对话当前状态未确认/.test(s));
      if (records || uncertain) partial.push(name + ' ' + [records,
        uncertain && '部分对话状态还不能确认'].filter(Boolean).join('，'));
      if (reading && !blockFailed) updating.set(name, at);
      else if (!records && !uncertain) {
        if (blockFailed || reasons.some(s => /read_failed|读取失败|这次没读到/.test(s))) failed.set(name, at);
        else if (listed && source !== '对话采集') updating.set(name, at);
      }
    }
    if (blockFailed && !failed.size) failed.set('AI 对话', null);
    const latest = Math.max(...[observed, sampleAt, history?.window.to].filter(timed).map(Date.parse));
    const describe = (items, note) => {
      if (!items.size) return '';
      const names = [...items.keys()];
      if (names.length > 1) return names.slice(0, 2).join('、') + (names.length > 2 ? '等' : '') + note;
      const [name, sourceAt] = items.entries().next().value;
      const previous = name === '在干名单' ? sampleAt : sourceAt;
      const cutoff = name !== stats && timed(previous) && Date.parse(previous) < latest && recordStamp(previous);
      return cutoff ? `${name}截至 ${cutoff}，${note}` : name + note;
    };
    return esc(sp([describe(updating, '还在读，读到就换'), describe(failed, '这次没读到'), ...partial].filter(Boolean).join('。')));
  }
  const stutterGroup = data => data?.groups?.find(g => g.key === 'stutter');
  const stutterUnread = data => data?.attention_summary?.unread?.find(g => g.key === 'stutter');
  const noStutterFrames = (row, unread) => [row?.missing?.['卡顿采样'], unread?.missing?.['卡顿采样'], unread?.reason]
    .some(value => sp(U.fieldText(value, viewer)).trim() === '最近一段在用时没有采到合格帧');
  const stutterThrough = (row, unread) => [row?.observed_at, row?.at, unread?.observed_at,
    !Object.hasOwn(unread || {}, 'recorded_at') && unread?.at].find(timed);
  function stutterGapNote(data) {
    const row = stutterGroup(data), unread = stutterUnread(data);
    const last = [row?.recorded_at, unread?.recorded_at].find(timed), until = stutterThrough(row, unread);
    const unit = text => `<span class="live-unit">${esc(text)}</span>`;
    if (row?.read_error || unread?.read_error) {
      if (last) return [unit(`卡顿上次有效帧 ${recordStamp(last)}`)];
    } else if (noStutterFrames(row, unread)) {
      const reason = '<span class="stutter-frame-note">卡顿判不了：<wbr>这段前台程序<wbr>没出合格的帧</span>';
      return until ? [reason, unit(`数据到 ${recordStamp(until)}`)] : [];
    } else if (last || until) return [];
    return ['卡顿', row?.read_error || unread?.read_error ? U.againWord : U.waitWord];
  }
  function paintStatus(id, data) {
    const p = parts[id], end = cutoffAt(id, data), stamp = recordStamp(end, data?.at_precision);
    const staleText = U.fieldHtml(data?.stale_text, { name: '数据截止时刻', kind: viewer });
    const endNote = stamp ? `数据截至 ${stamp}` : '';
    const cardReading = id === 'needs' || id === 'backups';
    const sameSample = cardReading && timed(end) && Date.parse(end) === Date.parse(data?.at);
    // 有更早的灰项时，不拿名册的时刻替代单项采时。
    const sameGraySample = sameSample && !(id === 'needs' &&
      data.items?.some(row => row.light === 'gray' && Date.parse(blockAt(row)) !== Date.parse(end)));
    const shortEnd = cardReading && timed(end) && `数据截至 ${U.time(end, data.at_precision)}`;
    const cardCutoff = text => shortEnd && (U.sameCutoffNote(shortEnd, text) || U.sameCutoffNote(endNote, text));
    const sameNote = (a, b) => (!cardReading || sameGraySample) && (U.sameCutoffNote(a, b) || cardCutoff(a) && cardCutoff(b));
    const describedAt = U.fieldText(data?.why, viewer).match(/^最后读到\s+((?:(?:\d{4}-)?\d\d-\d\d\s+)?\d\d:\d\d)\s*时/)?.[1];
    const describedReading = `最后读到 ${describedAt}`;
    // 备份名册的原采时和卡底截至可以落在同一分钟。昨日前的独立截至保留日期，告警和灰项的同源时刻仍只报一次。
    const datedBackupCutoff = id === 'backups' && !sameSample && timed(data?.at) && timed(end) &&
      day(data.at) === day(end) && stamp !== U.time(end, data.at_precision) && cardCutoff(describedReading);
    const matchesCutoff = text => endNote && (U.sameCutoffNote(endNote, text) || sameSample && cardCutoff(text));
    const chatSummary = id === 'chats' && p.head.querySelector('.chat-head-summary');
    const chatReading = chatSummary && chatSummary.querySelector('[data-recorded]')?.dataset.recorded;
    // 卡头分时写的（在干、等回答、做完数各自几点）：截止时刻卡头里有就不重复；读不全的说明不再说“先显示几点的统计”
    const chatStamps = chatSummary?.dataset?.stamps?.split('|') || [];
    const existing = endNote && (chatReading === stamp || chatStamps.includes(stamp) || [p.head, p.note].some(el => el && !el.hidden &&
      [...el.querySelectorAll('.head__cutoff'), el].some(node => node.textContent.split(' · ').some(matchesCutoff))));
    const difference = Date.parse(home?.at ?? at) - Date.parse(end);
    const cutoff = endNote && !existing && (datedBackupCutoff || !cardCutoff(describedReading)) && data?.q !== 'warming' && difference >= 15 * 60 * 1000 ? esc(endNote) : '';
    // 手机离线时这个时刻取的是电脑最后一次收到手机传来的数（received.last_at，见 cutoffAt）：照本卡卡底“N 分钟前收到”的说法写“上次收到”，
    // 不写成“数据截至”，免得跟各行读数自己的“截至”分不清（M1799）；判重复照旧拿“数据截至”那句比
    const cutoffText = cutoff && id === 'phone' && data?.state === 'offline' && !Object.hasOwn(data, 'source_at') && timed(data.received?.last_at) ? esc(`上次收到 ${stamp}`) : cutoff;
    const gray = Array.isArray(data?.gray_items) && data.gray_items.length ? data.gray_items : null, grayWhy = new Map();
    const temperature = id === 'computer' && computerTemperature(data);
    const temperatureFresh = freshTemperature(temperature);
    if (id === 'computer') temperatureCurrent = temperatureFresh;
    // 在线时只有温度本身有有效的新读数才收起它的缺读说明。
    const hasReadingGroups = id === 'computer' || id === 'phone';
    const readingLabel = html => hasReadingGroups ? `<span class="l1-unit">${html}</span>` : html;
    const plain = text => sp(String(text).replace(/<[^>]*>/g, '')).trim();
    const savedReading = text => plain(text).match(/^(最近一次记录于\s+(?:(?:\d{4}-)?\d\d-\d\d\s+)?\d\d:\d\d)(?:[，,](?:此后没有新读数))?[。.]?$/)?.[1] || '';
    // 断线时，卡头和只有文字说明的组沿用原来的时刻去重。
    const snapshotMinute = hasReadingGroups && lastState?.offline && timed(end) ? Math.floor(Date.parse(end) / 60000) : null;
    const atSnapshot = text => {
      const m = snapshotMinute != null && savedReading(text).match(/(?:(\d{4})-)?(?:(\d\d)-(\d\d)\s+)?(\d\d):(\d\d)$/);
      if (!m) return false;
      const base = new Date(Date.parse(end) + 8 * 3600000);
      let y = m[1] ? +m[1] : base.getUTCFullYear();
      const mo = m[2] ? m[2] - 1 : base.getUTCMonth();
      let d = m[3] ? +m[3] : base.getUTCDate();
      let minute = (Date.UTC(y, mo, d, +m[4], +m[5]) - 8 * 3600000) / 60000;
      if (!m[1] && minute > snapshotMinute + 60) {
        if (m[2]) y -= 1;
        else d -= 1;
        minute = (Date.UTC(y, mo, d, +m[4], +m[5]) - 8 * 3600000) / 60000;
      }
      return minute >= snapshotMinute - 2;
    };
    // 手机连不上是总原因，卡头已经写了“电脑连不上手机 · 几点起”，各行自己标了截至：不再一组组列待补读数（M1841）
    const phoneAway = id === 'phone' && (data?.state === 'offline' || data?.presence?.state === 'offline');
    const current = new Set((gray || []).filter(g => phoneAway || atSnapshot(U.fieldText(g?.reason, viewer))).map(g => sp(U.fieldText(g?.name, viewer)).trim()));
    // 这三组有采时和缺项，按留存读数判断，不能从“几点的数”推断这次是否读到了（M1029）。
    const sensors = id === 'computer' && data ? [
      ['CPU 温度', 'cpu', temperature], ['磁盘余量', 'disk', data.metrics?.find(m => m.id === 'disk-free')],
      ['网络丢包', 'network', data.metrics?.find(m => m.id === 'net-loss')]
    ] : [];
    if (id === 'computer' && snapshotMinute != null) {
      const stored = row => ['ok', 'stale'].includes(row?.lamp_q ?? row?.q) && !computerFailed(row) &&
        !row.error && !row.partial?.length && !Object.keys(row.missing || {}).length &&
        Math.abs(Date.parse(blockAt(row)) - Date.parse(end)) <= 120000;
      for (const [name, key, metric] of sensors) {
        const group = data.groups?.find(g => g.key === key);
        // 首页通常不带丢包率，网络组仍有探测次数和丢包率是否缺失的标记。
        const measured = metric ? Number.isFinite(metric.value) && stored(metric) : key === 'network' && group?.sample_count > 0;
        if (measured && stored(group) && group.gray_reason === 'stale' && group.lamp_missing?.length === 0) current.add(name);
        else current.delete(name);
      }
    }
    const lacking = hasReadingGroups && !phoneAway && Array.isArray(data?.missing_readings) ? [...new Set(data.missing_readings.map(g => sp(U.fieldText(g?.name ?? g, viewer)).trim()).filter(name => name && !(temperatureFresh && name === 'CPU 温度') && !current.has(name)))] : [];
    const earlier = [];
    if (!lastState?.offline) for (const [name, key, row] of sensors) {
      if (!lacking.includes(name)) continue;
      const failed = computerFailed(row), measured = Number.isFinite(row?.value);
      const sampled = measured && recordStamp(row.last_success_at ?? row.sampled_at ?? (!failed || U.isStale(row) ? computerSampleAt(row) : row.source_at));
      const group = data.groups?.find(g => g.key === key);
      if (sampled && (failed || oldComputerSample(row))) earlier.push(keepWord(name + (failed ? '这次没读到，' : '') + '上次实测 ' + sampled));
      else if (row?.value == null && [row?.why, row?.reason, group?.why, group?.reason, gray?.find(g => g.name === name)?.reason].includes('没有记录')) earlier.push(keepWord(name + '没有记录'));
      else continue;
      current.add(name); lacking.splice(lacking.indexOf(name), 1);
    }
    const stutterMissing = id === 'computer' && lacking.includes('卡顿');
    const stutterNote = stutterMissing ? stutterGapNote(data) : [];
    if (stutterMissing) lacking.splice(lacking.indexOf('卡顿'), 1);
    const oldDetails = new Set();
    const lackWhy = new Map();
    for (const g of gray || []) {
      const name = sp(U.fieldText(g?.name, viewer)).trim(), reason = U.fieldText(g?.reason, viewer) || '原因没记下';
      // 事项的登记时间不代表读数过期。旧回包里只有名册整体的“事项状态”属于读取结果。
      if (id === 'needs' && (name !== '事项状态' || data.items?.some(row =>
        sp(U.fieldText(row.text ?? row.title, viewer)).trim() === name))) continue;
      if (name === 'CPU 温度' && temperatureFresh || current.has(name)) continue;
      if (stutterMissing && name.startsWith('卡顿')) continue;
      const recorded = savedReading(reason), lack = lacking.find(label => name === label || name.startsWith(label));
      if (recorded) oldDetails.add(recorded);
      const latest = name === 'CPU 温度' && recordStamp(computerSampleAt(temperature));
      const why = id === 'computer' && recorded ? latest ? `上次读到 ${latest}` : recorded.replace(/^最近一次记录于/, '上次读到') : reason;
      if (lack) { if (!lackWhy.has(lack)) lackWhy.set(lack, why === reason ? g?.reason : why); continue; }
      const repeatsReading = sameNote(recorded, describedReading) || datedBackupCutoff && U.sameCutoffNote(recorded, describedReading);
      const detail = describedAt && repeatsReading ? '' : why;
      if (!grayWhy.has(detail)) grayWhy.set(detail, []);
      grayWhy.get(detail).push(g?.name);
    }
    // 同一原因写一次，点名的数量按整个卡头算，避免每种原因都铺一段。
    const grayTotal = [...grayWhy.values()].reduce((total, names) => total + names.length, 0);
    let remaining = 2;
    const graySummary = [];
    for (const [why, names] of grayWhy) {
      if (!remaining) break;
      const shown = names.slice(0, remaining);
      remaining -= shown.length;
      const labels = shown.map(name => readingLabel(U.fieldHtml(name, { name: '读数名称', kind: viewer })));
      graySummary.push(labels.join('、') + (why ? `（${esc(why)}）` : ''));
    }
    const grayNote = grayTotal > 0 && `读不准：${graySummary.join('；')}${grayTotal > 2 ? ` 等 ${grayTotal} 项` : ''}`;
    // M1010：电脑卡的“N 项要处理”写出是什么事；卡小，一件时写“要处理：”加那句说明（和电脑页页顶同一句，如“有防火墙配置未启用”），没说明写组名，几件时只列组名
    const sure = id === 'computer' && Array.isArray(data?.attention_summary?.confirmed) ? data.attention_summary.confirmed : [];
    const groupsByHandling = id === 'computer' ? [...new Map(
      [...data?.attention_summary?.unread || [], ...data?.attention_summary?.review || [], ...sure]
        .filter(g => g.handling?.state).map(g => [g.key, g])
    ).values()] : [];
    const showGroups = groupsByHandling.length && groupsByHandling.length >= (data.attention_count || 0);
    // 「等你」卡有了总账那行（还没修好的 N 件：AI 在修 · 排着 · 没人接手），原来那行「AI 在修 N 件」就由它代替，不再另写一遍；
    // 首页有几条路会重画这块，以前哪条最后画就时有时无（HOMELINE1203、M1679）
    const issueLine = id === 'needs' && Number.isInteger(home?.issue_summary?.total);
    const state = U.status(['ledger', 'projects'].includes(id) ? null : gray || id === 'needs' ? { ...data, gray_count: 0, ...(issueLine && { ai_fixing_count: null }) } : data,
      { showZeroFixing: id === 'needs', showHandling: !showGroups && !(id === 'needs' && home?.issue_summary) });
    let statusParts = (state.note || staleText).split(/ · (?![^<]*>)/);
    if (id === 'computer' && data?.gray_reason === 'stale' && statusParts.some(matchesCutoff)) {
      // 总灯与每项读数各有采时，避免把总灯时间误作刚换上的硬件读数时间。
      statusParts = statusParts.filter(part => plain(part) !== `${stamp} 的数` && plain(part) !== `${U.time(end)} 的数`)
        .map(part => !lastState?.offline && !cutoff && matchesCutoff(part) ? `总状态截至 ${stamp}` : part);
    }
    if (id === 'computer' && (earlier.length || temperatureFresh)) statusParts = statusParts.map(text => {
      const rest = text.startsWith('缺：') && text.slice(2).split('、').filter(part => !current.has(plain(part)) && !(temperatureFresh && plain(part) === 'CPU 温度'));
      return rest ? rest.length ? '缺：' + rest.join('、') : '' : text;
    });
    if (showGroups) {
      const buckets = new Map();
      for (const g of groupsByHandling) {
        const key = g.handling.state;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(g);
      }
      const grouped = ['fixing', 'queued', 'retry', 'owner', 'none'].flatMap(key => {
        const items = buckets.get(key);
        if (!items?.length) return [];
        const { label } = U.issueHandling({ state: key });
        const next = items.map(g => g.handling.next_at).filter(timed).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
        const at = recordStamp(next), schedule = at && (key === 'queued' ? at + ' 接' : key === 'retry' ? at : '');
        const names = items.map(g => {
          const section = { cpu: 'grp-power', stutter: 'stutters', protection: 'attention-protection', 'audits.impersonation': 'attention-impersonation' }[g.key] || `grp-${encodeURIComponent(g.key)}`;
          const name = U.fieldHtml(g.name, { name: '检测分组', kind: viewer, place: 'label' });
          return `<a class="head__tail--link" href="${esc(route('/live/computer/#' + section))}">${U.withChevron(name)}</a>`;
        });
        return [`<b>${items.length} 项${key === 'fixing' ? ' ' : ''}${addressed(label)}${schedule ? `（${schedule}）` : ''}：${names.join('　')}</b>`];
      });
      statusParts = [...statusParts.filter(part => !/^\d+ 项要处理$|^AI 在修 \d+ 件$/.test(plain(part))), ...grouped];
    } else if (sure.length && sure.length === data.attention_count && state.note) {
      const name = g => readingLabel(U.fieldHtml(g.name, { name: '检测分组', kind: viewer }));
      const said = g => {
        const detail = g.key === 'protection' ? data.groups?.find(row => (row.key ?? row.id) === g.key) : null;
        const related = ['red', 'yellow', 'blue'].includes(detail?.level) ? detail : null;
        const why = [g.reason, g.why, related?.reason, related?.why].find(value => {
          const text = U.fieldText(value, viewer).trim();
          return text && text !== U.fieldText(g.name, viewer).trim();
        });
        return why == null ? name(g) : U.fieldHtml(why, { name: '异常说明', kind: viewer });
      };
      // 这一句用电脑页页顶“已确认异常”那行同一个颜色和字重，一眼看得出；旁边的说明照旧浅灰
      const destinations = { stutter: '/live/computer/#grp-stutter', network: '/live/computer/#grp-network', disk: '/live/storage/#disks-card', protection: '/live/security/#grp-protection' };
      const linked = (g, html, wrap = false) => destinations[g.key] && !html.includes('<button')
        ? `<a class="head__tail--link" href="${esc(route(destinations[g.key]))}"${wrap ? ' style="display:inline-block;max-inline-size:100%;vertical-align:top"' : ''}>${U.withChevron(html, wrap)}</a>` : html;
      const groups = sure.slice(0, 3).map(g => linked(g, name(g)));
      // 冒号标签跟着第一组读；带箭头的组之后另起一段，同行时隔一个分隔空当，折行时整组换到下一行。
      const pieces = [`${sure.length} 项要处理：${groups[0]}`];
      for (let i = 1; i < groups.length; i++) {
        if (groups[i - 1].startsWith('<a ')) pieces.push(groups[i]);
        else pieces[pieces.length - 1] += '、' + groups[i];
      }
      if (sure.length > 3) pieces[pieces.length - 1] += ' 等';
      const one = sure[0], description = sure.length === 1 ? said(one) : '';
      const at = one.key === 'protection' && description !== name(one) && recordStamp(one.at);
      const text = sure.length === 1 ? [`<b>要处理：${linked(one, description, true)}${at ? U.nowrap(`（${at} 读到）`) : ''}</b>`] : pieces.map(piece => `<b>${piece}</b>`);
      const reason = plain(U.fieldHtml(data.why, { name: '状态说明', kind: viewer }));
      const repeatedReason = sure.length === 1 && reason === plain(description);
      statusParts = statusParts.flatMap(part => /^\d+ 项要处理$/.test(sp(part).trim()) ? text : repeatedReason && plain(part) === reason ? [] : [part]);
    }
    // M666：缺读数两版都写出缺的组名：“2 组待补读数 · 卡顿、程序身份筛查”（字段 data.computer / data.phone 的 missing_readings）
    // 相邻几组原因一样时并成一句，写在最后一组后面（“CPU 温度、磁盘余量、网络丢包（最近一次记录于 10:26，此后没有新读数）”），不每组各写一遍（r83 返修第三轮）
    const lackReasons = lacking.map(name => lackWhy.get(name) && U.fieldText(lackWhy.get(name), viewer).trim() ? U.fieldHtml(lackWhy.get(name), { name: '缺数原因', kind: viewer }) : '');
    const lackTitle = `${lacking.length} 组读数没读到`;
    const canRetryLack = !lastState?.offline && lacking.some(name => !/^(?:不适用|(?:没有|未)登记|没有记录|尚未采集|暂未统计|盘未挂载|(?:已)?离线|仅本人可见)/.test(U.fieldText(lackWhy.get(name), viewer)));
    const lackLead = canRetryLack ? U.waitMissingHtml(lastState?.nextAt, lackTitle) : lackTitle;
    // 每组（连同它的括号原因和顿号）各是一段，跟在标题后面照常接排，放不下时整组换行；顿号后面不画分隔点，顿号收窄半字，免得和段间空当叠成一大块空白。
    const lackNote = lacking.length ? [lackLead, ...lacking.map((name, i) => fittedLine(keepWord(name) +
      (lackReasons[i] && lackReasons[i] !== lackReasons[i + 1] ? `（${lackReasons[i]}）` : '') + (i < lacking.length - 1 ? '<span style="letter-spacing:-.5em">、</span>' : '')))] : [];
    // 卡头另写的“最近一次记录于 10:26”这类话，某组待补读数的原因里已经写过，就不再单独写一遍（一项只说一次）
    const lackSaid = lackReasons.map(r => sp(String(r).replace(/<[^>]*>/g, ''))), saidInLack = text => { const t = sp(String(text).replace(/<[^>]*>/g, '')).trim(); return !!t && lackSaid.some(r => r.includes(t)); };
    const phoneLevel = id === 'phone' ? U.phoneLampLevel(data, !!lastState?.offline) : null;
    const phoneTone = phoneLevel ? ({ green: 'green', yellow: 'amber', amber: 'amber', red: 'red', gray: 'gray', blue: 'blue' })[phoneLevel] : null;
    p.head.querySelector(':scope > .lamp')?.remove();
    if (state.lamp || phoneTone) {
      const lampHtml = state.lamp || `<span class="lamp" data-tone="${phoneTone}" aria-hidden="true"></span>`;
      p.head.insertAdjacentHTML('afterbegin', lampHtml);
      if (phoneTone) p.head.firstElementChild.dataset.tone = phoneTone;
    }
    if (id === 'backups' && data?.attention_count > 1 && U.fieldText(data.why, viewer).trim().endsWith(`等 ${data.attention_count} 项`)) {
      statusParts = statusParts.filter(part => part !== `${data.attention_count} 项要处理`);
    }
    const chatGap = id === 'chats' && data && (state.tone === 'gray' || gray || data.missing || data.read_error || data.refresh_error ||
      data.source_gaps?.length || data.board?.source_gaps?.length || data.lamp_state === 'refreshing') &&
      chatGapNote(data, chatStamps.length ? '' : chatReading);
    const alreadyDated = text => [...oldDetails].some(reason => sameNote(reason, text));
    const shownCutoffs = [];
    const redundantCutoff = text => {
      const value = plain(text);
      if (alreadyDated(value) || (existing || cutoff) && matchesCutoff(value) || cutoff && !cardReading && cardCutoff(value)) return true;
      if (!sameSample || !U.isCutoffNote(value)) return false;
      if (shownCutoffs.some(shown => U.sameCutoffNote(shown, value) || cardCutoff(shown) && cardCutoff(value))) return true;
      shownCutoffs.push(value);
      return false;
    };
    const note = typeof chatGap === 'string' ? [chatGap, ...statusParts.filter(text => state.note && /项要处理$|^AI 在修/.test(sp(text))), !chatGap && cutoff]
      : [...lackNote, ...earlier, ...stutterNote, ...statusParts.filter(text => !redundantCutoff(text) && !((lackNote.length || stutterMissing) && /^缺：/.test(text)) && !saidInLack(text) && !atSnapshot(text) && !(phoneAway && /最近一次记录于/.test(plain(text)))), grayNote, alreadyDated(cutoff) ? '' : cutoffText];
    p.status.dataset.missingGroups = lackNote.length || stutterNote.length ? 'yes' : '';
    const alarm = id === 'computer' && ['amber', 'red'].includes(state.tone) ? plain(U.fieldHtml(data.why, { name: '状态说明', kind: viewer })).split(' · ') : [];
    const statusHtml = wrapPhrases(note.filter(text => text && !(id === 'needs' && !cards.needs.classList.contains('card--empty') &&
      recordStamp(blockAt(data), data?.at_precision) && /^最近一次记录于/.test(plain(text)))).map((text, i, phrases) => ({
      html: alarm.includes(plain(text)) ? `<span class="status-why">${U.itemTextUnits(text)}</span>` : ['computer', 'needs'].includes(id) ? U.itemTextUnits(text) : text,
      separator: (id !== 'computer' || !/›(?:<\/span>)?<\/a><\/b>$/.test(phrases[i - 1])) && !/、(?:<\/span>)*$/.test(phrases[i - 1] || ''),
    })));
    p.status.hidden = !statusHtml; paintHTML(p.status, id === 'computer' ? keepComputerWords(statusHtml) : statusHtml);
    Light.tone(cards[id], phoneTone || cardTone(id, data, state));
  }
  const headline = (it, readingLabel) => {
    const h = U.projectHeadline(it, viewer);
    if (!h || typeof h !== 'object') return h ?? '';
    const protectedField = v => v && typeof v === 'object' && (v.hidden || v.hidden_block || v.visibility && v.visibility !== 'public' || v.public === 'owner' || v.public === 'rewrite' || v.rewrite);
    if (protectedField(h.value) || protectedField(h.text) || protectedField(h.label)) return [h.value, h.text, h.label].find(protectedField);
    if (it.id === 'vault-tool' && h.id === 'local_file' && h.short_text && !protectedField(h)) return h.short_text;
    const label = h.id === 'release' || h.label === '现役版本、几时生效' ? '现役版本' : h.id === 'menus' || h.label === '上次核对接好的导出菜单' ? '导出菜单接好' : readingLabel ?? h.label;
    const value = h.value != null && typeof h.value === 'object' ? h.value.text ?? h.text ?? h.value.value : h.value ?? h.text;
    if (value == null || typeof value === 'object' || !label && !h.unit && h.text == null && value !== 0 || /^[a-z]+_[a-z0-9_]+$/.test(String(value))) return protectedField(h) ? h : '';
    const raw = String(value), isDate = /^\d{4}-\d\d-\d\d(?:$|T)/.test(raw) && Number.isFinite(Date.parse(raw));
    const words = isDate ? [U.date(raw), U.time(raw, h.at_precision)].filter(Boolean).join(' ') : raw.replace(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, (_, m, d) => m.padStart(2, '0') + '-' + d.padStart(2, '0'));
    const labelNeeded = label && !['现在在干什么', '做什么'].includes(label) && !words.startsWith(sp(label)) && h.id !== 'remote' && (h.value != null || /^\d/.test(words));
    const unit = h.value != null && !isDate && h.unit && !words.includes(sp(h.unit)) && !U.isMissingText(words) ? h.unit : '';
    const through = h.data_through && Number.isFinite(Date.parse(h.data_through)) && h.value != null ? `（图上数据到 ${U.date(h.data_through)}）` : '';
    const text = [labelNeeded && label, words, unit].filter(Boolean).map(sp).join(' ') + through;
    return protectedField(h) ? { ...h, value: text, text } : text;
  };
  function projectName(id) { return (home?.projects?.items || []).find(p => p.id === id)?.name || id; }
  // M767：本人版里访客看不到的项目（名册这一行标 visitor_labels.name=hidden），项目变化行的项目名后挂“访客看不到”
  function projectTag(id) { const tag = U.projectNameTag((home?.projects?.items || []).find(p => p.id === id), viewer); return tag ? ` <span class="head__rewrite">${tag}</span>` : ''; }
  const changeName = c => [projectName(c.project), typeof c.text === 'string' ? c.text.trimEnd().replace(/。$/, '') : c.text];
  const changeTime = at => [U.date(at), U.time(at)].filter(Boolean).join(' ');
  let changesPage;
  const changesVersion = p => JSON.stringify([p.changes_rev, p.changes_at, p.changes_q, p.changes]);
  function newChangesPage(previous) {
    return { kind: viewer, scope: project, version: changesVersion(home.projects), depth: 0,
      target: previous?.target || 1, items: previous?.items || new Map() };
  }
  function projectChangesStatus(projects) {
    const p = parts.projects, cutoff = projects?.changes_at;
    const lastRead = projects?.changes_q === 'stale' && timed(cutoff) ? changeTime(cutoff) : '';
    const note = lastRead ? `项目变化 · ${esc(lastRead)} 的数` : '';
    p['changes-status'].hidden = !note;
    paintHTML(p['changes-status'], note);
  }
  function resetProjectChanges(box = parts.projects['changes-box']) {
    changesPage = null;
    delete box._loaded;
    paintList(box.querySelector('.rows'), [], { animate: false });
    const more = box.querySelector('button');
    more.onclick = null;
    U.waitBusy(more, false, '再看一些 ›');
    more.hidden = true;
  }
  function checkProjectChanges() {
    const p = parts.projects, box = p['changes-box'];
    box.hidden = p['more-changes'].hidden = false;
    const open = p['more-changes'].getAttribute('aria-expanded') === 'true';
    const changed = changesPage && changesPage.version !== changesVersion(home.projects);
    if (changed && !open) resetProjectChanges(box);
    else if (changed) {
      // 先保留已展开的行。新一轮从第一页读到原深度，齐了才整批替换。
      changesPage = newChangesPage(changesPage);
      delete box._loaded;
    }
    projectChangesStatus(home?.projects);
    if (open && (!changesPage || changed)) box._liveOpen();
    else if (changesPage?.loaded && !changesPage.loading) paintProjectChanges(box.querySelector('.rows'), changesPage.items, changesPage.status);
  }
  function paintProjectChanges(ul, items, status) {
    const top = new Set((home.projects.changes || []).slice(0, defaultCounts.projectChanges).map(c => c.id));
    const extra = [...items.values()].filter(c => !top.has(c.id));
    const rows = extra.map(c => shortRow({ ...c, name: changeName(c) }, [changeTime(c.at)], `/live/project/?id=${encodeURIComponent(c.project)}`));
    if (status || !rows.length) {
      const text = status?.loading ? U.waitLine(U.waitWord, '近 7 天的变化')
        : status ? U.waitMissingHtml(status.nextAt, status.failed ? '近 7 天的变化这次没读到' : '近 7 天的变化没读到', status.failed)
        : items.size ? '近 7 天的变化已在上面列出' : '近 7 天没有变化';
      rows.push({ key: 'empty', cls: 'row row--flat', html: `<p class="row__text row__sub">${text}</p>` });
    }
    paintList(ul, rows, { animate: false });
  }
  U.fold(parts.projects['more-changes'], parts.projects['changes-box'], async box => {
    if (!home) return false;
    const ul = box.querySelector('.rows'), more = box.querySelector('button');
    const page = changesPage ||= newChangesPage();
    async function load() {
      if (page !== changesPage || page.loading) return !!page.loaded;
      more.disabled = page.loading = true;
      projectChangesStatus(home.projects);
      if (!more.hidden) U.waitBusy(more, true);
      else paintProjectChanges(ul, page.items, { loading: true });
      const items = page.depth ? new Map(page.beforeTail || page.items) : new Map();
      let r, cursor = page.cursor, depth = page.depth, batch = depth ? page.batch : undefined, incomplete, failed, beforeTail;
      page.target = Math.max(page.target, depth + 1);
      do {
        try { r = await window.Live.get('projects/changes', cursor ? { cursor } : null, undefined, true, batch); }
        catch { r = { readFailed: true }; }
        if (page !== changesPage || !home || page.kind !== viewer || page.scope !== project) return !!changesPage?.loaded;
        const kind = r.viewer?.kind || r.meta?.viewer?.kind;
        const at = r.data?.source_at || r.data?.at || r.meta?.at;
        const withdrawn = r.publicPaused || r.meta?.publicationRevoked || r.meta?.withdrawn || [401, 403, 410].includes(r.meta?.status);
        if (withdrawn || kind && kind !== page.kind) {
          resetProjectChanges();
          return false;
        }
        // 续页已经换批，旧游标不能再用。重试时从新首批补到本次要看的页。
        if (batch && at && at !== batch) {
          page.depth = 0;
          page.cursor = page.batch = undefined;
          failed = true;
          break;
        }
        failed = !Array.isArray(r.data?.items) || r.readFailed || r.warming && r.again || r.meta?.status >= 400 ||
          batch && !at || cursor && r.data.next === cursor;
        if (failed) break;
        batch = at;
        incomplete = ['warming', 'unknown', 'partial', 'stale'].includes(r.data.q);
        // 个别仓库缺读时仍有有效末页。重试用同一游标，从末页之前的内容重新接，避免留着已撤掉的行。
        if (incomplete && !r.data.next) beforeTail = new Map(items);
        for (const item of r.data.items) items.set(item.id, item);
        if (beforeTail) break;
        cursor = r.data.next;
        depth++;
      } while (cursor && depth < page.target);
      more.disabled = page.loading = false;
      if (U.isBusy(more)) U.waitBusy(more, false, '');
      if (failed || beforeTail) {
        if (!failed && (items.size || ['partial', 'stale'].includes(r.data.q))) {
          Object.assign(page, { items, beforeTail, batch, cursor, depth, target: depth + 1, loaded: true });
        }
        const status = page.status = { nextAt: r.nextAt, failed: !!failed && (!!r.readFailed || !r.warming) };
        paintProjectChanges(ul, page.items, status);
        paintHTML(more, '点此重试 ›', false);
        more.hidden = false;
        // 首页主数据确认接通后，这一批（同一个翻页位置）自己再取一次，不用点；收起着就等下次展开再读（M982）
        r.again?.then(() => {
          if (page !== changesPage || page.status !== status || page.loading || parts.projects['more-changes'].getAttribute('aria-expanded') !== 'true') return;
          load().then(ok => { if (ok) parts.projects['changes-box']._loaded = true; });
        });
        return false;
      }
      Object.assign(page, { items, beforeTail, batch, depth, target: depth, cursor, loaded: true, status: incomplete ? { nextAt: r.nextAt } : null });
      U.anchor(() => paintProjectChanges(ul, page.items, page.status));
      paintHTML(more, '再看一些 ›', false);
      more.hidden = !page.cursor;
      return true;
    }
    more.onclick = async () => { if (await load() && page === changesPage) parts.projects['changes-box']._loaded = true; };
    return load();
  });

  // —— 出事时才有的横条 ——
  function renderNotices(state) {
    const rows = [];
    const revoked = state.meta?.publicationRevoked;
    if (!state.offline && state.conn?.homePartial && !home) {
      rows.push({ key: 'link', cls: 'l1-unreadable-note', html: '首页汇总这次没更新，' + U.againWord + '。' });
    } else if (!revoked && !state.offline && state.conn?.stage !== 'retrying' && !home && state.text && state.phase === 'none') {
      rows.push({ key: 'link', cls: 'l1-unreadable-note', html: U.fieldHtml(state.text, { name: '连接情况', kind: viewer }) });
    }
    if (project && source !== 'previous') {
      const f = home?.filter || { name: home?.projects?.items?.find(it => it.id === project)?.name || project, count: Array.isArray(home?.needs?.items) ? home.needs.items.filter(it => it.project === project && ['choose', 'do'].includes(it.kind)).length : null };
      rows.push({ key: 'filter', cls: 'notice glass notice--filter', enter: false, html: `<span>只看：${U.fieldHtml(f.name, { name: '项目', place: 'label', kind: viewer })}${f.count == null ? '' : ` · ${f.count} 件`}</span><button class="btn btn--sm notice__x" type="button" data-clear-project aria-label="不只看这个项目">×</button>` });
    }
    if (home?.network?.length) {
      const first = home.network.map((n) => n.at).filter(Boolean).sort()[0];
      const text = `AI 出口：${home.network.map((n) => `${NET[n.id] || n.id} 不通`).join('、')}${first ? ` · ${recordStamp(first)} 起` : ''}`;
      const item = { id: 'network', text, actions: [{ kind: 'copy', label: '问情况', intent: 'ask' }] };
      rows.push({ key: 'net', cls: 'notice glass', html: `${lamp('red')}<a class="head__tail--link" href="${esc(route('/live/computer/#exits'))}">${esc(text)} <span class="more__chev">›</span></a>${U.actions(item, item.actions)}` });
    }
    if (home?.needs?.phone) {
      const item = { id: 'phone', text: viewer === 'public' && typeof home.needs.phone.text === 'string' ? addressed(home.needs.phone.text) : home.needs.phone.text, actions: [{ kind: 'copy', label: '问情况', intent: 'ask' }] };
      rows.push({ key: 'phone', cls: 'notice glass', html: `${lamp('red')}<a class="head__tail--link" href="${esc(route('/live/notifications/'))}">${U.fieldHtml(item.text, { name: '提醒', kind: viewer })} <span class="more__chev">›</span></a>${U.actions(item, item.actions)}` });
    }
    paintList(notices, rows, revoked ? { animate: false } : undefined);
  }

  // —— 页眉右边的〔问情况〕：把页上几块的第一行拼成一句 ——
  function ask() {
    if (!home) return '';
    const said = ['needs', 'chats', 'computer', 'phone', 'tasks', 'automation'].map(k =>
      k === 'phone' ? parts.phone.head.dataset.ask || parts.phone.head.textContent.replace(/›/g, '').trim()
        : TASK_PAGES.some(page => page.id === k) ? join([NAME[k], parts[k].status.textContent]) : home[k]?.text
    ).filter(Boolean).map(sp);
    return `请看实况${at ? `（${recordStamp(at)} 的数）` : ''}：${said.join('；')}。请说明现在的情况。`;
  }
  const bar = U.topbar({ ask });

  document.addEventListener('click', e => {
    if (!e.target.closest('[data-clear-project]')) return;
    project = null; params.delete('project');
    history.replaceState(history.state, '', `${location.pathname}${params.size ? '?' + params : ''}`);
    if (lastState) renderNotices(lastState);
    subscribe();
  });
  const cardControl = 'a,button,input,select,textarea,summary,[contenteditable],[role="button"],[role="link"]';
  for (const card of Object.values(cards)) {
    const headLink = () => card.querySelector(card.id === 'chats' ? '.card__head a.head__link' : '.head__link');
    card.addEventListener('pointerdown', e => {
      const control = e.target.closest(cardControl);
      if (e.button !== 0 || (control && control !== card)) return;
      card.classList.add('is-pressed');
      const release = () => { card.classList.remove('is-pressed'); window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', release); };
      window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
    });
    card.addEventListener('click', e => {
      // 按钮可能已把点中的字换成了读数细条。用点击发生时的路径判断谁接了这次点击。
      const path = e.composedPath();
      const inside = path.slice(0, path.indexOf(card));
      if (e.defaultPrevented || inside.some(n => n.matches?.(`${cardControl},.project-cell`)) || window.getSelection()?.toString().trim()) return;
      const row = inside.find(n => n.matches?.('.row[data-key]'));
      if (row) {
        if (card.id === 'chats') row.querySelector('a.home-detail-link')?.click();
        return;
      }
      headLink()?.click();
    });
    card.addEventListener('keydown', e => {
      if (e.target === card && e.key === 'Enter') { e.preventDefault(); headLink()?.click(); }
    });
  }
  async function focusItem() {
    const focus = home?.focus, id = focus?.id || focusId;
    if (!home || !id || focused) return;
    const target = noticeFocus(home, viewer);
    if (target?.section === 'needs' && !target.closed && savedNeed(target.item)) return;
    focused = true;
    const row = [...document.querySelectorAll('[data-key]')].find(el => el.dataset.key === id && !el.hidden);
    if (!row) { const page = { chats: 'chat', tasks: 'task', ledger: 'issue' }[focus?.section] || 'item'; location.assign(route(`/live/${page}/?id=${encodeURIComponent(id)}`)); return; }
    const opened = openFocusedRow(row);
    if (opened.length) await new Promise(resolve => {
      const until = performance.now() + 500;
      const wait = () => {
        const bottom = row.getBoundingClientRect().bottom;
        if (!row.isConnected || opened.some(el => !el.open) || performance.now() >= until ||
            opened.every(el => el.getBoundingClientRect().bottom >= bottom - 1)) resolve();
        else requestAnimationFrame(wait);
      };
      wait();
    });
    if (!row.isConnected || opened.some(el => !el.open)) return;
    row.scrollIntoView({ block: 'center', behavior: 'instant' }); row.classList.add('notice-target');
  }
  function needsPreview(rows) {
    const target = rows.find(it => it.id === (home?.focus?.id || focusId));
    return target ? [target, ...rows.filter(it => it !== target)] : rows;
  }
  function openFocusedRow(row) {
    const opened = [];
    for (let parent = row.parentElement; parent; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS' && !parent.open) { parent.open = true; opened.push(parent); }
      if (parent.classList.contains('fold')) {
        const toggle = parent.previousElementSibling;
        if (!toggle || toggle.getAttribute('aria-expanded') === 'true') continue;
        toggle.click();
        parent.getAnimations?.().forEach(animation => animation.finish());
      }
    }
    const detail = row.querySelector?.(':scope > .row__text > details:not([open]), button[data-detail][aria-expanded="false"]');
    if (detail?.tagName === 'DETAILS') detail.open = true;
    else detail?.click();
    return opened;
  }
  let hashFocused = !!saved;
  // 从这张卡点开的下一层退回来时，全站动效会把总览滚回点开那一刻的位置、让那一页缩回这张卡：这时只画框，不再挪页面，
  // 不然先挪的这一下会被列表的位置保持带着走，纸面就缩到别的卡上（M229）。
  const shrinkingBack = (() => {
    try {
      const plain = url => { const u = new URL(url, location.href); u.hash = ''; return u.href; };
      const from = window.navigation?.activation?.from?.url;
      const opened = from && JSON.parse(sessionStorage.getItem(`mo-open:${plain(from)}`) || 'null');
      return !!opened && opened.back === plain(location.href);
    } catch { return false; }
  })();
  function focusCard() {
    const card = cards[location.hash.slice(1)];
    if (!card || hashFocused || focusId || home?.focus) return;
    hashFocused = true;
    if (shrinkingBack) { card.classList.remove('notice-target'); void card.offsetWidth; card.classList.add('notice-target'); return; }
    // 先前几批数据画上时锁住的那一行不再把页面拉走（从讲解页点进来落到别处，M267）。
    U.anchor.stop?.();
    const view = window.visualViewport?.height || innerHeight;
    // 回到首屏本来就能看完的卡片时，保留完整的总览和锚点。
    if (card.getBoundingClientRect().bottom + scrollY <= view) {
      scrollTo({ top: 0, behavior: 'instant' });
    } else {
      // 比一屏高的卡标题对齐页眉下面，不居中把标题挤出屏；数据还在一批批到、卡片长高换栏，先把它钉在落下的位置
      const tall = card.getBoundingClientRect().height > view - ($('topbar')?.getBoundingClientRect().bottom || 0) - 40;
      card.scrollIntoView({ block: tall ? 'start' : 'center', behavior: 'instant' });
      pinCard(card, card.getBoundingClientRect().top);
    }
    card.classList.remove('notice-target'); void card.offsetWidth; card.classList.add('notice-target');
  }
  window.addEventListener('hashchange', () => { hashFocused = false; if (home) focusCard(); });

  const mainCards = IDS.map(id => cards[id]);
  const root = document.documentElement;
  // 连不上也照常入场：连接状态由灯的颜色和文字说，不停动效
  const canEnter = () => root.classList.contains('mo-on') && !returning && !direct() && !home?.focus && !document.hidden;
  for (const card of mainCards) Light.add(card, { defer: canEnter() });

  // 等首包和分栏落定再量视口，用全站的 mo-rise。数据更新不会重新入场。
  const inView = el => {
    const r = el.getBoundingClientRect();
    return r.width && r.height && r.bottom > ($('topbar')?.offsetHeight || 0) && r.top < (window.visualViewport?.height || innerHeight);
  };
  let entered = false;
  async function enterHome(restored) {
    if (entered) return;
    entered = true;
    const blocks = project ? mainCards : [notices, ...mainCards];
    const firstScreen = !restored && canEnter() ? blocks.filter(inView).sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return Math.round(ra.top / 40) - Math.round(rb.top / 40) || ra.left - rb.left;
    }) : [];
    Light.lightUp([notices, ...mainCards].filter(card => !firstScreen.includes(card)), true);
    firstScreen.forEach((el, i) => {
      el.style.setProperty('--mo-d', `calc(var(--mo-rise-step) * var(--mo-speed) * ${i})`);
      if (!root.hasAttribute('data-mo-home-arrival')) el.classList.add('mo-rise');
    });
    await firstScreen.at(-1)?.getAnimations().find(a => a.animationName === 'mo-rise')?.finished.catch(() => {});
    for (const el of firstScreen) { el.classList.remove('mo-rise'); el.style.removeProperty('--mo-d'); }
    const order = firstScreen.filter(inView);
    Light.lightUp(firstScreen.filter(card => !order.includes(card)), true);
    Light.lightUp(order);
  }
  function showHome(restored) {
    // 把入场的首帧和第一份可读内容一起交给浏览器，空卡从未露出来。
    enterHome(restored);
    document.body.classList.remove('live-first-read');
  }

  // —— 取数 ——
  let watch, notice, scheduledWatch;
  const early = new Map(), earlyReads = new Map();
  function noticeFocus(data, kind) {
    const focus = data.focus, id = focus?.id || focusId;
    if (!id || (focus?.section && focus.section !== 'needs') || focus?.closed) return focus;
    const item = focus?.item || data.needs.items.find(it => it.id === id);
    const read = notice?.id === id && notice.kind === kind ? notice : null;
    const detail = read?.detail;
    if (!item && !detail?.closed && !detail?.kind) return focus;
    return { id, section: 'needs', item: detail ? { ...detail, ...item } : item, detail, detailRevoked: read?.revoked, closed: detail?.closed };
  }
  const readingTitles = root => root.querySelectorAll('.board .card__head,.board .row__text,.board .row__main,.board .rows>.row>.row__sub,.board .kv__row,.board .card__note,.board .project-cell small').forEach(el => { el.title = (el.matches('#chats .row__text') ? el.querySelector('.row__main')?.textContent || '' : el.textContent).trim(); });
  // 硬件数字会逐帧走到新值，悬浮提示只跟着变动的电脑读数行走。
  new MutationObserver(changes => {
    for (const { target } of changes) {
      const row = target.parentElement?.closest('.kv__row');
      if (row) row.title = row.textContent.trim();
    }
  }).observe(cards.computer, { subtree: true, characterData: true });
  function labelCard(card) {
    const link = card.querySelector('.head__link');
    if (!link) return;
    card.classList.add('card--link'); card.tabIndex = 0; card.setAttribute('role', 'link');
    card.setAttribute('aria-label', `${link.textContent.replace(/›/g, '').trim()}，查看详情`);
  }
  const redrawNeeds = () => U.anchor(() => {
    renderHomeNeeds(home);
    labelCard(cards.needs);
    balanceHome();
  });
  document.getElementById('item-action-receipts')?.addEventListener('item-write', ({ detail }) => {
    if (home && viewer === 'owner' && detail.saved?.length) redrawNeeds();
  });
  function watchNotice(data) {
    const focus = data.focus, id = focus?.id || focusId;
    if (!id) return;
    const otherSection = focus?.section && focus.section !== 'needs';
    const loaded = notice?.id === id && notice.kind === viewer && (notice.detail?.kind || notice.detail?.closed || notice.detail?.detail_text);
    if (!focused && (otherSection || data.needs.q !== 'warming' && (loaded || focus?.closed))) {
      requestAnimationFrame(focusItem);
    }
    if (otherSection || notice?.id === id) return;
    notice?.watch?.stop();
    const current = notice = { id };
    const update = (detail, kind, revoked) => {
      Object.assign(current, { detail: revoked ? null : detail, kind, revoked });
      if (!home || current !== notice || kind !== viewer) return;
      redrawNeeds();
      if ((detail?.kind || detail?.closed || detail?.detail_text) && !focused && home.needs.q !== 'warming') requestAnimationFrame(focusItem);
    };
    // 独立订阅：沿用 Live 的在途合并、重读和关机副本。
    current.watch = window.Live.watch(`items/${encodeURIComponent(id)}`, {}, {
      data(detail, meta) { update(detail, viewerKind(meta), !!meta.publicationRevoked); },
      link(state) {
        const kind = viewerKind(state), revoked = !!state.meta?.publicationRevoked;
        if (revoked !== !!current.revoked) update(current.detail, kind, revoked);
        if (current !== notice || kind !== viewer || !home || home.needs.q === 'warming' || focused) return;
        if (['none', 'gone'].includes(state.phase) && noticeFocus(home, viewer)?.item) requestAnimationFrame(focusItem);
      }
    });
  }
  // 整包缺失时只读客户端本轮核准的独立公开稿，不从在线预览或上一轮卡片取值。
  const partialHome = state => !home && state?.offline && !state.publicPaused && state.viewer?.kind === 'public' &&
    state.conn?.homePartial && state.conn.homeCards;
  const backupPaths = { needs: 'items', ledger: 'ledger', computer: 'computer', tasks: 'tasks?scope=scheduled',
    chats: 'chats', automation: 'automation', backups: 'backups', projects: 'projects?state=active',
    phone: 'phone', agents: 'agents' };
  function backupAgents(data) {
    if (!data || typeof data !== 'object') return null;
    if (data.today || Array.isArray(data.providers)) return data;
    const rawToday = data.work_stats?.today && typeof data.work_stats.today === 'object' ? data.work_stats.today : null;
    const msgProviders = Array.isArray(data.message_stats?.providers) ? data.message_stats.providers : [];
    const healthProviders = Array.isArray(data.health?.providers) ? data.health.providers : null;
    if (!rawToday && !msgProviders.length && !healthProviders) return null;
    const ids = ['claude', 'codex', 'antigravity'];
    const msgById = new Map(msgProviders.map(row => [String(row?.id || row?.host || '').toLowerCase(), row]));
    const todayDate = rawToday?.date || msgProviders.find(row => row?.today?.date)?.today?.date || null;
    const numOrNull = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
    let today = null;
    if (rawToday || msgProviders.length) {
      const todayProviders = Array.isArray(rawToday?.providers) ? rawToday.providers : ids.map(id => {
        const host = rawToday?.hosts?.[id] || {};
        const msg = msgById.get(id) || {};
        const msgToday = msg.today && (!todayDate || !msg.today.date || msg.today.date === todayDate) ? numOrNull(msg.today.count) : null;
        return {
          id,
          actual_minutes: numOrNull(host.actual_minutes),
          starts: numOrNull(host.starts),
          messages: msgToday,
          last_at: { work: host.previous_actual_at ?? null, starts: host.previous_start_at ?? null, messages: msg.last_at ?? null },
          href: `/live/agents/?family=${id}#work`,
        };
      });
      const sumAll = key => {
        const vals = todayProviders.map(row => numOrNull(row?.[key]));
        return vals.length && vals.every(v => v != null) ? Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100 : null;
      };
      const rawTotal = rawToday?.total && typeof rawToday.total === 'object' ? rawToday.total : {};
      today = {
        ...(rawToday || {}),
        ...(todayDate ? { date: todayDate } : {}),
        as_of: rawToday?.as_of || data.message_stats?.as_of || data.health?.at || data.at || null,
        providers: todayProviders,
        total: {
          ...rawTotal,
          actual_minutes: numOrNull(rawTotal.actual_minutes) ?? sumAll('actual_minutes'),
          starts: numOrNull(rawTotal.starts) ?? sumAll('starts'),
          messages: numOrNull(rawTotal.messages) ?? sumAll('messages'),
        },
      };
    }
    return {
      ...data,
      at: data.health?.at || data.at,
      rule_version: data.rule_version || data.health?.rule_version || data.published_rules_version || null,
      hooks_7d: data.hooks_7d || data.health?.hooks_7d || null,
      today,
      providers: healthProviders || [],
    };
  }
  function backupCard(id) {
    const read = partialHome(lastState)?.[backupPaths[id]];
    const payload = id === 'automation' ? read?.data?.card : id === 'agents' ? backupAgents(read?.data) : read?.data;
    return read?.offline && !read.publicPaused && read.meta?.source === 'fallback' &&
      read.viewer?.kind === 'public' && read.meta.viewer?.kind === 'public' && timed(read.meta.at) &&
      !needsRestricted(read) && hasCardData(id, payload) ? read : null;
  }
  function earlyState(id) {
    const read = early.get(id);
    if (id === 'needs' && (homeNeedsBlocked() || needsRestricted(read))) return null;
    if ((id === 'computer' || id === 'ledger') && (computerHidden(home?.[id], viewer) || computerRevoked(read))) return null;
    return read && !read.offline && !read.publicPaused && !read.meta?.withdrawn &&
      viewerKind(read) === viewer && hasCardData(id, read.data) ? read : null;
  }
  function needsHidden(data) { return data?.withdrawn || U.visitorWholeHidden(data); }
  const needsRestricted = read => read?.meta?.withdrawn || read?.meta?.publicationRevoked ||
    [403, 410].includes(read?.meta?.status) || needsHidden(read?.data);
  const homeNeedsBlocked = () => needsHidden(home?.needs) ||
    !home && (lastState?.publicPaused || needsRestricted({ meta: lastState?.meta }));
  let validEarlyNeeds;
  function paintEarly(id, read = earlyState(id)) {
    if (!read) return false;
    const card = cards[id];
    const data = id === 'needs' && validEarlyNeeds?.viewer === viewer && read.meta.source !== 'fallback' &&
      Date.parse(blockAt(read.data)) < Date.parse(blockAt(validEarlyNeeds.data)) ? validEarlyNeeds.data : read.data;
    if (id === 'projects') {
      // 独立名册只含在用项目，不能拿 total 当项目总数，也没有变化、成品或冻结数。
      if (!Array.isArray(data.items) || data.items.length !== data.total || data.next) return false;
      const p = parts.projects;
      p.main.hidden = p.frozen.hidden = false;
      paintHTML(p.head, cardHead(projectCount({ ...data, active: data.total }), '项目', { lamp: false, href: href(id) }));
      renderProjectGroups({ items: data.items });
    } else if (id === 'backups') {
      if (!Number.isInteger(data.summary?.sets) || !Array.isArray(data.sets)) return false;
      const items = data.sets.filter(row => ['gap', 'local_copy_no_cloud'].includes(row.protection))
        .map(({ id, name, q, protection }) => ({ id, name, q, protection }));
      paintHomeStatusCard(id, { summary: data.summary, at: data.source_at, items, restore: data.restore }, read);
    } else if (id === 'automation') {
      // 整页的 categories 是详情结构，首页用同份回包里已有的运行、问题与统计。
      if (!data.card || needsHidden(data.card)) return false;
      paintHomeStatusCard(id, data.card, read);
    } else {
      for (const el of Object.values(parts[id])) el.hidden = false;
    }
    if (id === 'chats') renderChats(data);
    if (id === 'computer') {
      // 独立电脑卡先画时只更新显示副本，硬件撤回后仍有独立读口的原值。
      const hardware = early.get('hardware');
      const shown = hardware && viewerKind(hardware) === viewer && read.meta.source === 'net'
        ? { ...data, metrics: copyFastHardware(data.metrics) } : data;
      if (shown !== data) mergeHomeHardware(shown, hardware, 'preview');
      renderComputer(shown, undefined, undefined, read.meta.visitorAt || null);
    }
    if (id === 'phone') renderPhone(data);
    if (id === 'agents') {
      const adapted = backupAgents(data);
      if (!adapted) return false;
      paintBatchCards({ agents: adapted, at: read.shownAt }, [id]);
    }
    if (id === 'ledger') paintBatchCards({ ledger: data, at: read.shownAt }, [id]);
    if (id === 'needs') {
      if (!Array.isArray(data.items)) return false;
      const header = !read.offline && early.get('header');
      const summary = viewerKind(header || {}) === viewer ? header?.data : null;
      seen ||= U.seen('needs', read.meta.source);
      renderNeeds(data, null, blockAt(data) || read.shownAt, true);
      renderIssueSummary(summary?.issue_summary, summary?.recovery_reviews);
    }
    if (!['ledger', 'agents', 'automation', 'backups'].includes(id)) paintStatus(id, data);
    card.classList.remove('card--empty', 'card--warming');
    reads[id].done(!home && arriving());
    const recorded = id === 'needs' && timed(blockAt(data)) ||
      id === 'chats' && /\d{1,2}:\d{2}/.test(parts.chats.head.textContent);
    if (read.offline) readingTitles(card);
    readingNote(id, read.offline ? !recorded && (read.readingAt || read.shownAt)
      : (oldReading(data) || read.readFailed) ? blockAt(data) || read.shownAt : null);
    labelCard(card);
    return true;
  }
  // 首页正文还没到过时，等数的卡跟着读口走：没读到就倒数再读，只对本人开放的照说明，其余一律等着
  const waitState = state => state?.meta?.status === 403 && state.phase === 'none' ? state
    : state?.readFailed || state?.phase === 'none' ? { ...state, phase: 'retry' } : { phase: 'wait', viewer: state?.viewer };
  // 还没数的卡照平时的两栏、次序用共用的等数样子，先到的卡先画。首页正文一次都没到过（电脑连着）就一直是这个样子，读失败在卡里倒数。
  function paintHomeSection() {
    const publication = !!lastState?.conn?.homePublication, first = !home && !publication && !lastState?.offline;
    const loading = !lastState || ['idle', 'wait', 'slow'].includes(lastState.phase) || lastState.meta.sectionLoading;
    document.body.classList.remove('live-empty-home', 'live-unreadable');
    keepReader();
    for (const id of HOME_IDS) {
      const card = cards[id], d = home?.[id];
      const saved = hasCardData(id, d) && !card.matches('.card--empty,.card--warming');
      if (saved) {
        reads[id].done(false);
        if (id === 'chats') chatsOldNote(); else readingNote(id, cutoffAt(id, d) || at);
        continue;
      }
      if (paintEarly(id, lastState?.offline ? backupCard(id) : earlyState(id))) continue;
      const ownNotice = showHomeReadNotice(), waiting = publication || first || loading && !(ownNotice && (lastState?.readFailed || lastState?.offline));
      emptyCard(id, null, waiting ? '' : ownNotice ? homeReadNotice() : reconnecting);
      readingNote(id, null);
      const read = early.get(id) || lastState;
      if (waiting) {
        delete card.dataset.tone;   // 还没有状态：标题灯照等数的珍珠白慢慢呼吸，不画成灭灯
        reads[id].set(publication && read?.meta?.publicationRevoked ? read
          : first ? waitState(lastState) : { phase: 'wait', viewer: { kind: viewer } });
      } else reads[id].done(false);
      labelCard(card);
    }
    balanceHome();
    showHome();
  }
  // 连不上或关机、又没存下首页：各卡收成只有标题的细条
  const bareHome = state => !!state?.conn?.emptyHome && ['lost', 'off'].includes(state.conn.stage);
  function unreadable(compact = bareHome(lastState)) {
    const usingFallback = window.Live.fallbackLoading();
    const waiting = !usingFallback && window.Live.offlineLoading();
    if (!usingFallback) endArrival();
    if (waiting || usingFallback) {
      document.body.classList.toggle('live-unreadable', waiting);
      document.body.classList.toggle('live-empty-home', waiting);
      for (const id of HOME_IDS) reads[id].set({ phase: 'wait', viewer: { kind: viewer } });
      balanceHome();
      showHome();
      return;
    }
    document.body.classList.add('live-unreadable');
    for (const id of HOME_IDS) reads[id].done(false);
    if (compact) {
      for (const id of IDS) {
        const title = U.head(addressed(NAME[id]), { lamp: false, href: href(id) });
        const say = showHomeReadNotice() && (lastState?.readFailed || lastState?.warming || lastState?.offline) ? homeReadNotice() : '';
        paintHTML(parts[id].head, title + (say ? `<br><span class="row__sub">${esc(say)}</span>` : ''));
        labelCard(cards[id]);
      }
    } else {
      for (const id of HOME_IDS) emptyCard(id, null, showHomeReadNotice() ? homeReadNotice() : null);
      paintBatchCards({});
      if (!home) paintTaskCard();
    }
    balanceHome(); // 读数前配平两栏时给 AI 对话或自动任务卡设的最小高度去掉，不然收成一句话的卡还撑成大空卡
    Light.offline(!!lastState?.offline);
    showHome();
  }
  function retainCardFields(current, previous, keys, sampled) {
    const retained = {};
    for (const key of keys) {
      const stamp = previous?.retained_fields?.[key] || sampled;
      if (current?.[key] == null && previous?.[key] != null && timed(stamp)) retained[key] = stamp;
    }
    return Object.keys(retained).length ? { ...current,
      ...Object.fromEntries(Object.keys(retained).map(key => [key, previous[key]])), retained_fields: retained } : current;
  }
  function retainTasks(current, previous) {
    if (!current?.card || !previous?.card) return current;
    const old = previous.card, stamp = blockAt(old) || blockAt(previous);
    const card = retainCardFields(current.card, old, ['rows', 'attention', 'upcoming'], stamp);
    return { ...current, card: { ...card,
      state_counts: retainCardFields(card.state_counts, old.state_counts, ['running', 'unknown'], stamp) } };
  }
  function retainAutomation(current, previous, now) {
    const today = current.results_today, old = previous.results_today, activeDay = today?.from || now;
    const oldDay = old?.from || blockAt(old), week = previous.results_7d;
    if (timed(oldDay) && timed(activeDay) && day(oldDay) === day(activeDay)) {
      const fields = ['finished_runs', 'failed_runs'];
      if (today?.ai_seconds == null && today?.ai_coverage_complete == null && old?.ai_seconds != null) {
        const checked = week?.ai_coverage_complete != null || old.retained_fields?.ai_coverage_complete;
        if (old.ai_seconds > 0 || checked && old.ai_coverage_complete) fields.push('ai_seconds');
        if (checked) fields.push('ai_coverage_complete');
      }
      current.results_today = retainCardFields(today, old, fields, blockAt(old) || blockAt(previous));
    }
    // 换版前的合计没有拆出仓库整理，不能和分开后的数互补。
    if (current.results_7d?.repaired == null && current.results_7d?.repo_cleanup == null ||
        week?.repo_cleanup != null && Object.hasOwn(current.results_7d || {}, 'repo_cleanup')) {
      current.results_7d = retainCardFields(current.results_7d, week, ['repaired', 'repo_cleanup'], blockAt(week) || blockAt(previous));
    }
  }
  const chatUpdates = U.chatFields.makeChatUpdates();
  let pendingChats, chatSeq;
  function resetChats() {
    chatUpdates.cancel();
    pendingChats = null;
    if (chatPress) chatPress.cancelled = true;
  }
  const tightened = (next, prior) => viewer === 'public' && prior && window.Live.takesPriority(next, prior);
  window.Live.chatVisibilityChanged = () => {
    resetChats();
    if (viewer !== 'public' || !home && !partialHome(lastState)) return;
    if (home) home.chats = { withdrawn: true, items: [] };
    else readingNote('chats', null);
    chatSeq = -1;
    emptyCard('chats', home?.chats);
    labelCard(cards.chats);
    readingTitles(cards.chats);
  };
  function stageChats(packet, meta, next = packet.chats) {
    if (next !== home?.chats) chatSeq = meta.seq;
    if (meta.withdrawn || meta.publicationRevoked || next.withdrawn || viewerKind(meta) === 'public' && U.visitorWholeHidden(next)) {
      resetChats();
      packet.chats = { withdrawn: true, items: [] };
      for (const list of cards.chats.querySelectorAll('.rows')) list.replaceChildren();
      if (packet === home) {
        emptyCard('chats', packet.chats);
        labelCard(cards.chats);
        readingTitles(cards.chats);
      }
      return;
    }
    const reset = !home || homeProject !== project || viewerKind(meta) !== viewer || meta.source !== source ||
      !!meta.visitorAt !== !!homeVisitorAt;
    if (reset) resetChats();
    const immediate = reset || meta.source === 'fallback' || next.read_error || next.retained_at ||
      !hasCardData('chats', next) || !hasCardData('chats', home.chats) || packet.focus?.section === 'chats';
    // 其余卡照常画。比较下一份采时用已收到的最新板，重画、滚动和提示仍看眼前这份。
    pendingChats = next;
    if (!immediate) packet.chats = home.chats;
    chatUpdates.update(next.board, () => {
      pendingChats = null;
      packet.chats = next;
      if (home !== packet) return; // 当场更新时由外层整页一起画
      U.anchor(() => {
        renderChats(next);
        paintStatus('chats', next);
        labelCard(cards.chats);
        readingTitles(cards.chats);
      });
    }, immediate);
  }
  // 目录仍有效时先呈现十张卡。只为过时的公开对话取一次独立新名单。
  let checkedChats;
  async function catchUpChats(packet, meta) {
    const prior = pendingChats || packet.chats;
    const sample = blockAt(prior) || prior.board?.as_of;
    if (!meta.visitorAt || meta.source !== 'net' || viewer !== 'public' || project || prior.withdrawn ||
        U.visitorWholeHidden(prior) || !timed(sample) || checkedChats === sample ||
        Date.parse(window.Live.clock()) - Date.parse(sample) < 15 * 60_000) return;
    checkedChats = sample;
    const read = await window.Live.get('chats', null, null, true, null, { originSync: true, single: true }).catch(() => null);
    if (!read || home !== packet || prior !== (pendingChats || home.chats) || viewer !== 'public' ||
        read.meta?.viewer?.kind !== 'public' || read.offline || read.publicPaused || read.discarded) return;
    const next = read.data;
    if (needsRestricted(read) || next?.board?.withdrawn) return window.Live.chatVisibilityChanged();
    if (read.meta.status !== 200 || read.readFailed || read.warming || oldReading(next) ||
        !U.chatFields.hasChatList(next?.board) || !(Date.parse(next.board.as_of) > Date.parse(prior.board?.as_of || sample))) return;
    stageChats(home, { ...read.meta, visitorAt: meta.visitorAt }, next);
  }
  function newerChatCard({ homeChats: part, meta }) {
    if (!home || homeProject !== project || source !== 'net' || viewerKind(meta) !== viewer ||
        meta.withdrawn || meta.publicationRevoked) return;
    const next = U.withoutSnapshotCutoff(part.data, part.at), prior = pendingChats || home.chats;
    if (tightened(next, prior)) {
      window.Live.chatVisibilityChanged();
      stageChats(home, { ...meta, seq: part.seq, visitorAt: part.visitorAt }, next);
      return;
    }
    if (!(part.seq > chatSeq)) return;
    const hidden = next.withdrawn || viewer === 'public' && U.visitorWholeHidden(next);
    if (!hidden) {
      const board = next.board, stamp = Date.parse(board?.as_of);
      if (!part.current || prior.withdrawn || next.q !== 'ok' || oldReading(next) || next.refresh_error ||
          !(stamp > Date.parse(prior.board?.as_of || blockAt(prior))) || stamp !== Date.parse(next.root_counts?.at) ||
          !U.chatFields.hasChatList(board) || [board.columns.working, board.columns.waiting, next.root_counts]
            .some(row => row.q && row.q !== 'ok')) return;
      const through = card => [card, card.last_counts].find(row => row?.done72 != null && timed(row.window?.to))?.window.to;
      if (through(prior) && !(Date.parse(through(next)) >= Date.parse(through(prior)))) return;
    }
    stageChats(home, { ...meta, seq: part.seq, visitorAt: part.visitorAt }, next);
  }
  // 只在手点重读时比本次画出的数。用动效的目标值，跳过读数时刻、倒数和没显示的项。
  function checkReadings(meta, ids) {
    if (meta.source !== 'net' || viewerKind(meta) !== viewer || meta.withdrawn || meta.publicationRevoked ||
        !document.querySelector('.live-at[aria-busy="true"]')) return;
    const fields = ids.flatMap(id => ['head', 'issues', 'lead', 'kv', 'restart', 'batch', 'background', 'summary']
      .map(key => parts[id][key]).filter(Boolean));
    const rows = () => ids.flatMap(id => [...cards[id].querySelectorAll('.row__title,.row__kind,.hc-row-name,.hc-rounds,.hc-say,.hc-name')]
      .filter(el => !el.closest('[hidden],[inert],details:not([open])')).map(el => el.textContent)).join('\n');
    const shown = el => el.hidden ? '' : el._html || '';
    const before = fields.map(shown), priorRows = rows();
    const readings = html => {
      const box = document.createElement('template');
      box.innerHTML = html;
      box.content.querySelectorAll('[hidden],.kv-at,.wait,[data-wait-at],.hc-again,.hc-foot__at,.b6-tb__now,.b6-band-axis').forEach(el => el.remove());
      return box.content.textContent.replace(/(?:\d\d-\d\d )?\d{1,2}:\d\d(?::\d\d)?/g, '').trim();
    };
    return s => {
      if (s.meta !== meta || !s.refreshParts || s.offline || s.publicPaused || s.readFailed || s.warming) return;
      if (rows() !== priorRows || fields.some((el, i) => shown(el) && shown(el) !== before[i] && readings(shown(el)) !== readings(before[i])))
        s.refreshParts.push({ changed: true });
    };
  }
  function subscribe() {
    resetChats();
    watch?.stop();
    scheduledWatch?.stop();
    scheduledState = null;
    earlyReads.forEach(read => read.stop());
    earlyReads.clear(); early.clear();
    notice?.watch?.stop();
    notice = null;
    validEarlyNeeds = null;
    // 连接变化或读失败会重发原对象；撤回后只接受新取回的正文。
    const discardedNeeds = new WeakSet();
    const discardNeeds = () => {
      const data = early.get('needs')?.data;
      if (data) discardedNeeds.add(data);
      early.delete('needs');
      validEarlyNeeds = null;
    };
    const freshEarlyNeeds = read => read && !read.offline && !read.publicPaused && !needsRestricted(read) &&
      read.meta?.source !== 'fallback' && [200, 304].includes(read.meta?.status) && !read.readFailed && !read.meta?.readFailed &&
      hasCardData('needs', read.data) && !oldReading(read.data) && !read.data.refresh_error &&
      Array.isArray(read.data.items) && timed(blockAt(read.data));
    let checkHome;
    const callbacks = {
    async data(d, meta) {
      const kind = viewerKind(meta);
      if (!d) {
        resetChats();
        if (needsRestricted({ meta })) discardNeeds();
        setViewer(meta);
        home = null;
        resetProjectChanges();
        mainHardware = undefined;
        hardwareOverlay = false;
        for (const id of HOME_IDS) {
          emptyCard(id, null);
          cards[id].querySelectorAll('.rows,.row__sub,.card__note,.kv').forEach(el => { el.replaceChildren(); delete el._html; });
        }
        for (const card of Object.values(cards)) {
          card.removeAttribute('aria-label');
          card.querySelectorAll('.card__head[title],.card__note[title]').forEach(el => el.removeAttribute('title'));
        }
        paintHTML(parts.needs.issues, '', false);
        paintTaskCard();
        return;
      }
      // 真垫底里的计数仍在，没存下来的行列表不一定随包；保留已有行，只补空数组。
      d = { ...d };
      const missing = HOME_IDS.filter(id => d[id] == null), absent = meta.source === 'fallback' ? missing : [];
      for (const id of HOME_IDS) d[id] = { ...U.withoutSnapshotCutoff(d[id], meta.at),
        ...(meta.source !== 'fallback' && missing.includes(id) && { read_error: true }),
        items: Array.isArray(d[id]?.items) ? d[id].items : [] };
      if (kind === 'public' && tightened(d.chats, pendingChats || home?.chats)) window.Live.chatVisibilityChanged();
      if (meta.source !== 'fallback' && source !== 'previous' && kind === viewer && home && homeProject === project) {
        // 访客成品和电脑现给的轮着来：整份新了、里面某一块反而更旧时，留着页面上那块；电脑卡下面逐个读数比（M1968）。
        const prior = pendingChats ? { ...home, chats: pendingChats } : home;
        if (prior.chats.withdrawn && meta.seq < chatSeq && Date.parse(meta.at) <= Date.parse(at)) d.chats = prior.chats;
        const blockTime = (id, block) => Date.parse(id === 'chats' && block.board?.as_of || cutoffAt(id, block));
        for (const id of HOME_IDS) if (id !== 'computer' && blockTime(id, d[id]) < blockTime(id, prior[id]) &&
            !d[id].withdrawn && !U.visitorWholeHidden(d[id]) && !tightened(d[id], prior[id])) d[id] = prior[id];
        for (const id of new Set([...warmingHome, 'backups', ...missing])) {
          // 对话和备份这轮没读数时留上次的数和采时；有效的 0 算新数。
          if (!missing.includes(id) && !cardWarming(id, d[id]) && !(['chats', 'backups'].includes(id) && !hasCardData(id, d[id]))) continue;
          const previous = prior[id], stamp = missing.includes(id) && id !== 'chats' ? blockAt(previous) : cutoffAt(id, previous);
          const hasPrevious = id === 'projects' ? previous?.items?.length || Number.isInteger(previous?.active)
            : id === 'agents' ? previous?.today || previous?.providers?.length : hasCardData(id, previous);
          if (hasPrevious && timed(stamp) && !d[id].withdrawn && !U.visitorWholeHidden(d[id]) &&
              (missing.includes(id) || !tightened(d[id], previous)))
            d[id] = { ...previous, stale: true, source_at: stamp, retained_at: stamp };
        }
        if (!d.automation.retained_at) retainAutomation(d.automation, home.automation, meta.now || meta.at);
        if (!d.tasks.retained_at) d.tasks = retainTasks(d.tasks, home.tasks);
      }
      // 快首页若只返回卡顿缺读占位，保留同一受众上一次的有效帧和覆盖截止。
      if (meta.source !== 'fallback' && kind === viewer && d.computer.missing_readings?.some(g => sp(U.fieldText(g?.name ?? g, viewer)).trim() === '卡顿')) {
        const next = stutterGroup(d.computer), unread = stutterUnread(d.computer), previous = stutterGroup(home?.computer);
        if (timed(previous?.recorded_at) && stutterThrough(previous) && !stutterThrough(next, unread) &&
            !timed(next?.recorded_at) && !timed(unread?.recorded_at) && !noStutterFrames(next, unread)) {
          d.computer.groups = [...(d.computer.groups || []).filter(g => g.key !== 'stutter'), { ...previous, read_error: true }];
        }
      }
      const waiting = d.needs.waiting || [], ages = new Map(waiting.map(it => [it.id, it.age_days]));
      d.needs.items = d.needs.items.length ? d.needs.items.map(it => ages.has(it.id) ? { ...it, age_days: ages.get(it.id) ?? it.age_days } : it) : waiting;
      const earlyRead = early.get('needs');
      if (needsHidden(d.needs) || earlyRead && viewerKind(earlyRead) !== kind) discardNeeds();
      // 首页头一份整包到得晚时，早到的事项行和件数仍用自己这一轮已验的有效读数，不因中途临时失败退回。
      const firstNeeds = !home || homeProject === project && !hasCardData('needs', home.needs);
      const earlyNeeds = firstNeeds && kind === viewer && meta.source !== 'fallback' && !meta.withdrawn && !meta.publicationRevoked &&
        !needsHidden(d.needs) && hasCardData('needs', d.needs) && !homeNeedsBlocked() &&
        !needsRestricted(earlyRead) && !earlyRead?.publicPaused && validEarlyNeeds?.viewer === kind && validEarlyNeeds;
      if (earlyNeeds && (missing.includes('needs') || !tightened(d.needs, earlyNeeds.data)) && Date.parse(blockAt(earlyNeeds.data)) > Date.parse(blockAt(d.needs))) {
        const { phone, closed7, text } = d.needs;
        d.needs = { phone, closed7, text, ...earlyNeeds.data };
      }
      for (const key of ['active', 'recent', 'fallback']) d.chats[key] = Array.isArray(d.chats[key]) ? d.chats[key] : [];
      if (project && meta.source === 'fixture') {
        const closed = await window.Live.get('items/closed');
        const scoped = rows => (rows || []).filter(it => it.project === project);
        const needs = scoped(d.needs.items), ledger = scoped(d.ledger.items);
        const counts = Object.fromEntries(Object.keys(KIND).map(k => [k, needs.filter(it => it.kind === k).length]));
        d = { ...d, needs: { ...d.needs, items: needs, counts, waiting_oldest_days: null, closed7: scoped(closed.data?.items).length }, ledger: { ...d.ledger, items: ledger, open: ledger.length, text: `AI 手上 ${ledger.length} 件` } };
      }
      const metrics = d.computer.metrics, cpuTop = d.computer.apps_now?.cpu;
      const hidden = computerHidden(d.computer, kind);
      if (hidden) { d.computer = { withdrawn: true }; early.delete('computer'); }
      else d.computer.metrics = copyFastHardware(metrics);
      const sameComputer = !hidden && meta.source !== 'fallback' && kind === viewer;
      if (sameComputer && !d.computer.retained_at && d.computer.q !== 'warming')
        preserveComputerSamples(d.computer, home?.computer || earlyState('computer')?.data);
      else if (!sameComputer || !d.computer.retained_at) hardwareOverlay = false;
      const hardware = early.get('hardware');
      if (hardware) {
        const usable = viewerKind(hardware) === kind && meta.source === 'net' && !window.Live.offline() && !hidden;
        if (usable && d.computer.q !== 'warming' && !d.computer.retained_at) mergeHomeHardware(d.computer, hardware, 'first');
        if (!usable || hasCardData('computer', d.computer)) early.delete('hardware');
      }
      if (d.focus && !headerReturning) restoreY = null, pinned = false;
      const render = () => {
      document.body.classList.remove('live-unreadable', 'live-empty-home');
      balanceHome();
      stageChats(d, meta);
      home = d;
      homeProject = project;
      if (!d.computer.retained_at || !hardwareOverlay) mainHardware = hidden ? undefined : { metrics, cpuTop };
      homeVisitorAt = meta.visitorAt;
      at = meta.at;
      source = meta.source;
      setViewer(meta);
      seen ||= U.seen('needs', source);
      renderCards(d);
      void catchUpChats(d, meta);
      const published = timed(d.published) ? `网站上次发布 ${changeTime(d.published)}` : '';
      parts.projects.published.hidden = !published;
      paintHTML(parts.projects.published, published && d.projects.site_project_id ? `<a class="more" href="${esc(route(`/live/project/?id=${encodeURIComponent(d.projects.site_project_id)}#website-status`))}">${keepWord(published + ' ›')}</a>` : published);
      for (const card of Object.values(cards)) labelCard(card);
      readingTitles(document);
      if (meta.source !== 'previous') {
        seen.done(at);
        for (const mark of newMarks.values()) mark.done(at);
      }
      if (lastState) renderNotices(lastState);
      // 出雾：回第一层恢复位置、从通知或 #needs 这类落点进来时不做动画（位置要一次到位，落点自己有先糊后清）
      for (const id of HOME_IDS) {
        if (id === 'needs' && meta.source === 'previous' && !hasCardData(id, d.needs)) {
          if (!paintEarly(id)) {
            emptyCard(id, null, '');
            reads[id].set({ phase: 'wait' });
          }
          continue;
        }
        if (absent.includes(id)) {
          emptyCard(id, d[id], U.offlineCardText());
          reads[id].done(false);
        } else reads[id].done(fade);
        if (meta.source !== 'fallback' && !hasCardData(id, d[id])) paintEarly(id);
      }
      };
      checkHome = meta.source === 'previous' ? null : checkReadings(meta, IDS);
      const fade = entered && restoreY == null && !direct() && !d.focus;
      keepReader();
      if (!home) setTimeout(endArrival, 2000);
      if (!settling() && (focused || !(focusId || d.focus))) U.anchor(render); else render();
      showHome(meta.source === 'copy' && window.Live.returningHome);
      paintedRev = meta.rev;
      if (meta.status) netPainted = true;
      // 让共享客户端先完成首页订阅和打开计数的登记，再订阅详情。
      queueMicrotask(() => {
        if (home !== d || meta.source === 'previous') return;
        watchNotice(d);
        if (meta.source === 'fallback') return;
        for (const [id, read] of earlyReads) {
          if (!hasCardData(id === 'header' ? 'needs' : id, d[id === 'header' ? 'needs' : id])) continue;
          earlyReads.delete(id); early.delete(id); read.stop();
          if (id === 'needs') validEarlyNeeds = null;
        }
      });
      focusCard();
      if (restoreY != null) {
        if (meta.status) requestAnimationFrame(restoreHome);
        else restoreTimer ||= setTimeout(() => requestAnimationFrame(restoreHome), 650);
      }
    },
    phase(state) {
      if (!home) setViewer(state);
      if (state.meta?.sectionUnavailable || state.conn?.homePublication || partialHome(state)) return;
      if (!home && state.phase === 'gone') { unreadable(); return; }
      if (!home && !state.offline && !state.publicPaused) { paintHomeSection(); return; }
      if (!home && !state.conn?.emptyHome) {
        for (const id of HOME_IDS) reads[id].set(state);
        if ((state.meta?.status === 503 && state.conn?.stage === 'retrying') || ['wait', 'slow'].includes(state.phase)) showHome();
      }
    },
    link(state) {
      // 第一次画的时候没有“正在看的那一行”，不锚视口；锚了会跟着页顶横条长出来往下滚，把横条和页眉标题挤走
      const changed = !!lastState?.offline !== !!state.offline, firstLink = !lastState, oldNow = lastState?.now;
      const compact = bareHome(state);
      if (partialHome(lastState) && !partialHome(state) && !home) {
        for (const id of Object.keys(backupPaths)) {
          emptyCard(id, null, '');
          readingNote(id, null);
          labelCard(cards[id]);
        }
      }
      const wasCompact = !!lastState?.conn?.emptyHome && !lastState?.conn?.homePublication;
      const shutdownChanged = !!lastState?.hostOff !== !!state.hostOff;
      const restoredSection = lastState?.meta?.sectionUnavailable && lastState.meta.rev === state.meta?.rev;
      const warmingChanged = homeWaiting(lastState) !== homeWaiting(state);
      if (state.publicPaused || state.meta?.withdrawn || state.meta?.publicationRevoked) resetChats();
      else if (changed) chatUpdates.flush();
      if (state.offline || state.publicPaused || state.meta?.withdrawn || state.meta?.publicationRevoked) early.delete('hardware');
      if (state.publicPaused || needsRestricted({ meta: state.meta }) && !needsRestricted({ meta: lastState?.meta })) discardNeeds();
      lastState = state;
      if (state.homeChats) { checkHome = checkReadings(state.meta, ['chats']); newerChatCard(state); }
      checkHome?.(state);
      checkHome = null;
      if (!home) setViewer(state);
      document.body.classList.toggle('live-empty-home', compact);
      document.body.classList.toggle('live-home-summary', !!state.conn?.homeSummary);
      if (state.publicPaused && paintedRev === undefined) {   // 一打开就是暂停公开：各卡照旧收成矮条写说明
        endArrival();
        document.body.classList.add('live-unreadable');
      }
      U.connection(state, true);
      bar?.set(state);
      Light.offline(state.offline);
      if (state.meta?.sectionUnavailable) {
        paintHomeSection();
        renderNotices(state);
        return;
      }
      if (!compact && (changed || wasCompact || restoredSection) && home) {
        document.body.classList.remove('live-unreadable');
        const render = () => {
          if (restoredSection) for (const id of HOME_IDS) reads[id].done(false);
          balanceHome(); renderCards(home);
          for (const id of earlyReads.keys()) if (id !== 'header' && !hasCardData(id, home[id])) paintEarly(id);
        };
        if (!settling() && !firstLink) U.anchor(render); else render();
      }
      if (home && !compact && !changed && !wasCompact && warmingChanged) {
        for (const id of warmingHome) paintStatus(id, home[id]);
        balanceHome();
      }
      const laptop = home?.computer?.devices?.find(x => x.id === 'secondary_laptop');
      const shutdownFallback = state.hostOff && source === 'fallback';
      if (!changed && home && home.computer.q !== 'warming' && (shutdownChanged && source === 'fallback' ||
          !shutdownFallback && laptop && U.laptopConnection(laptop, homeVisitorAt).state !== laptopState)) {
        const render = () => renderComputer(home.computer, home.screen, home.phone);
        if (firstLink || settling()) render(); else U.anchor(render);
      }
      renderNotices(state);
      if (home && !changed && !state.offline && timed(state.now) && Math.floor(Date.parse(oldNow) / 60000) !== Math.floor(Date.parse(state.now) / 60000)) {
        const render = () => {
          if (!cardWarming('chats', home.chats)) { renderChats(home.chats); paintStatus('chats', home.chats); }
        };
        if (firstLink || settling()) render(); else U.anchor(render);
      }
      if (partialHome(state)) {
        source = 'fallback';
        at = homeVisitorAt = null;
        early.clear();
        validEarlyNeeds = scheduledState = null;
        messageBodies.clear();
        resetChats();
        paintHomeSection();
        paintTaskCard();
        return;
      }
      if (state.conn?.homePublication) {
        paintHomeSection();
        paintTaskCard();
      } else if (compact || !home && state.offline) {
        unreadable();
      }
      // AI 对话卡还没数、或近 72 小时那一项还写着待补读数／正在重试时，每次读完照最新情况重写那一句和几点再读（M1568）
      if (home && !compact && !state.offline && cards.chats.classList.contains('card--empty')) emptyCard('chats', home.chats);
      else if (home && !compact && !state.offline && !cardWarming('chats', home.chats) && /没读到|再读/.test(parts.chats.head?.textContent || '')) {
        const render = () => renderChats(home.chats);
        if (firstLink || settling()) render(); else U.anchor(render);
      }
      // 自动任务、备份及其他读失败空卡还没数时每次读完重写倒数（M850）
      if (home && !compact && !state.offline) {
        if (cards.automation.classList.contains('card--empty') && !hasAutomation(home.automation)) emptyCard('automation', home.automation, statusReadNotice(home.automation, true, '自动任务'));
        if (cards.backups.classList.contains('card--empty') && !hasCardData('backups', home.backups)) emptyCard('backups', home.backups, statusReadNotice(home.backups, true, '备份'));
        for (const id of HOME_IDS) {
          if (['chats', 'automation', 'backups'].includes(id)) continue;
          if (cards[id].classList.contains('card--empty') && !hasCardData(id, home[id]) && home[id]?.read_error && !home[id].text) emptyCard(id, home[id]);
        }
      }
      if (home && !changed && !state.offline && timed(oldNow) && timed(state.now)) {
        const passed = row => Date.parse(oldNow) < Date.parse(row.retry_at) && Date.parse(row.retry_at) <= Date.parse(state.now);
        if (home.tasks.card?.attention?.some(passed)) paintTaskCard();
        for (const [id, rows] of [['backups', home.backups.card?.rows], ['automation', home.automation.card?.problem_rows]]) {
          if (rows?.some(passed)) {
            paintHomeStatusCard(id, home[id]);
            balanceHome();
          }
        }
      }
      const fallbackNote = state.fallbackNote || state.meta?.fallbackNote;
      for (const id of HOME_IDS) {
        const retained = home?.[id]?.retained_at;
        if (!state.offline && !state.publicPaused && timed(retained)) {
          U.blockNote(cardBody(id), { fallbackNote: `这是 ${recordStamp(retained)} 的数。 · ${U.waitMissing(state.nextAt, `${NAME[id]}这次没读到`, true)}` },
            html => keepWords(window.LiveWait.againMarksHtml(html)));
          continue;
        }
        const shortDelay = warmingHome.includes(id) && homeWaiting(state) && hasCardData(id, home?.[id]) && timed(cutoffAt(id, home[id]));
        // 对话、自动任务、备份这块是空卡时卡上没有数，不挂“这是 HH:MM 的数。”，标题下那句已经写着正在重试或待补读数（M850）
        const blank = ['chats', 'automation', 'backups'].includes(id) && cards[id].classList.contains('card--empty');
        const note = shortDelay || blank ? '' : /^数据截止\s/.test(fallbackNote) ? '' : fallbackNote;
        if (id === 'chats' && note && hasCardData(id, home?.[id]) && !cards[id].classList.contains('card--empty')) { chatsOldNote(); continue; }
        U.blockNote(cards[id].querySelector('.card__body'), { fallbackNote: note }, keepWords);
      }
      // 计划任务卡用的是首页包时，这次没读到、再读时刻变了也重画，“截至”后面的小签跟上（TASKCARD1209）
      if (home?.tasks?.card && againKey(state) !== taskAgainKey) paintTaskCard();
      if (restoreY != null && home && state.meta?.status && state.meta.rev === paintedRev) requestAnimationFrame(restoreHome);
    },
    };
    paintTaskCard();
    watch = window.Live.watch('home', { project }, callbacks);
    scheduledWatch = window.Live.watch('tasks', { scope: 'scheduled', project }, { phase: state => {
      if (partialHome(lastState) && state.offline) return;
      scheduledState = state;
      if (!home && state.data && !state.offline && viewerKind(state) === window.Live.viewerKind()) setViewer(state);
      const check = checkReadings(state.meta, ['tasks']);
      paintTaskCard(state);
      check?.(state);
      if (!home && state.data && !state.offline && cards.tasks.dataset.hasReadings === 'yes') paintHomeSection();
    } });
    for (const [id, resource, query] of [['computer', 'computer', null], ['needs', 'items', { project }],
      ['ledger', 'ledger', { project }], ['header', 'home', { project, view: 'header' }]]) {
      earlyReads.set(id, window.Live.watch(resource, query, { link(read) {
        if (partialHome(lastState) && read.offline) return;
        if (id === 'needs' && discardedNeeds.has(read.data)) return;
        if ((id === 'computer' || id === 'ledger') && computerRevoked(read)) {
          early.delete(id);
          if (!hasCardData(id, home?.[id])) {
            emptyCard(id, null);
            readingNote(id, null);
            reads[id].set(read);
            labelCard(cards[id]);
            balanceHome();
          }
          return;
        }
        early.set(id, read);
        if (id === 'needs') {
          const readViewer = viewerKind(read);
          if (needsRestricted(read) || read.publicPaused || validEarlyNeeds && validEarlyNeeds.viewer !== readViewer) validEarlyNeeds = null;
          // 先记本轮新读数；能否首画、补画或交给整包，都按首页当时的公开状态。
          if (freshEarlyNeeds(read) &&
              (!validEarlyNeeds || Date.parse(blockAt(read.data)) >= Date.parse(blockAt(validEarlyNeeds.data)))) {
            validEarlyNeeds = { viewer: readViewer, data: read.data };
          }
          if (needsRestricted(read) && !hasCardData(id, home?.needs)) {
            emptyCard(id, read.data);
            readingNote(id, null);
            if (read.data) reads[id].done(false); else reads[id].set(read);
            labelCard(cards[id]);
            balanceHome();
            return;
          }
        }
        if (!home && read.data && viewerKind(read) === window.Live.viewerKind() &&
            ['net', 'fixture'].includes(read.meta.source)) setViewer(read);
        const check = checkReadings(read.meta, [id === 'header' ? 'needs' : id]);
        if (!home && !lastState?.offline && !lastState?.publicPaused &&
            (lastState?.conn?.homePublication || ['computer', 'needs', 'ledger'].some(earlyState))) paintHomeSection();
        else if (home && id !== 'header' && (source === 'previous' || !hasCardData(id, home[id]))) paintEarly(id);
        check?.(read);
      } }));
    }
  }
  window.LiveProjectLook?.load().then(looks => { projectLooks = looks; if (home?.projects) renderProjectGroups(home.projects); });
  U.connection({ conn: { stage: 'loading' } }, true);
  if (!returning && !direct()) awaitArrival();
  paintHomeSection();
  subscribe();
  // 只并硬件小包自己的五项。过期的真值可续作历史，缺值不盖最后一次成功读数。
  function mergeHomeHardware(computer, state, stage = 'update') {
    const revoked = computerRevoked(state);
    let changed = false;
    if (revoked && hardwareOverlay) {
      computer.metrics = copyFastHardware(mainHardware?.metrics);
      computer.apps_now = { ...computer.apps_now, cpu: mainHardware?.cpuTop };
      hardwareOverlay = false;
      changed = true;
    }
    const metrics = !revoked && [200, 304].includes(state.meta?.status) ? state.data?.metrics : null, now = Date.parse(window.Live.clock());
    // 硬件图表里的 CPU 占用与程序排行不一定同刻，首页只用同窗采到的整对。
    const pair = metrics && state.data.home_cpu;
    const samples = (metrics || []).filter(m => m.id !== 'cpu' && fastHardwareIds.includes(m.id));
    if (cpuPair(pair, pair?.top)) {
      const cpu = metrics.find(m => m.id === 'cpu');
      samples.push({ id: 'cpu', value: pair.value, at: pair.at, q: 'ok', stale_after: pair.top[0].stale_after ?? cpu?.stale_after,
        refresh_seconds: pair.top[0].refresh_seconds ?? cpu?.refresh_seconds, source: 'Windows', timestamp_basis: 'sample' });
    }
    for (const sample of samples) {
      if (stage !== 'update' && oldComputerSample(sample, state.meta.visitorAt || null)) continue;
      let row = computer.metrics?.find(m => m.id === sample.id);
      if (!row && sample.id !== 'cpu') continue;
      if (sample.state === 'unavailable' && row?.value != null && !row.read_error) {
        Object.assign(row, { q: 'stale', state: 'unavailable', read_error: true });
        changed = true;
      }
      const stamp = Date.parse(computerSampleAt(sample));
      if (sample.read_error || !Number.isFinite(sample.value) || !Number.isFinite(stamp) || stamp > now || !['ok', 'stale'].includes(sample.q)) continue;
      // 首屏可能只有图表总量，不能用它的时刻挡住实际配对的读数。
      const target = sample.id === 'cpu' && !cpuPair(row, computer.apps_now?.cpu)
        ? { ...row, id: 'cpu', at: null, source_at: null } : row;
      if (!window.Live.mergeHardware([target], [{ ...sample, at: computerSampleAt(sample) }])) continue;
      if (!row) (computer.metrics ||= []).push(row = target);
      else if (target !== row) {
        computer.metrics[computer.metrics.indexOf(row)] = target;
        row = target;
      }
      if (sample.id === 'cpu') computer.apps_now = { ...computer.apps_now, cpu: pair.top };
      Object.assign(row, { source: sample.source, timestamp_basis: sample.timestamp_basis });
      hardwareReadAt.set(row, state.meta?.visitorAt || null);
      if (oldComputerSample(sample, state.meta?.visitorAt || null)) Object.assign(row, { q: 'stale', state: 'stale' });
      changed = true;
    }
    if (!revoked && stage !== 'preview') hardwareOverlay ||= changed;
    return changed;
  }
  window.Live.watch('computer/hardware', null, { link(state) {
    const computer = home?.computer;
    const check = checkReadings(state.meta, ['computer']);
    if (!computer || !computerHidden(computer, viewer) && !hasCardData('computer', computer)) {
      // 正常接到主包不会重发小包通知。主卡还在等时，独立电脑卡也用这份。
      const pending = early.get('hardware');
      if (state.offline || state.publicPaused || computerRevoked(state) || state.meta.source !== 'net' ||
          lastState?.meta?.withdrawn || lastState?.meta?.publicationRevoked) early.delete('hardware');
      else if ([200, 304].includes(state.meta.status) && !state.readFailed && !state.warming && state.data?.metrics) {
        const prior = pending?.data?.home_cpu, pair = state.data.home_cpu;
        const keep = cpuPair(prior, prior?.top) && viewerKind(pending) === viewerKind(state) &&
          (!cpuPair(pair, pair?.top) || Date.parse(pair.at) < Date.parse(prior.at));
        early.set('hardware', keep ? { ...state, data: { ...state.data, home_cpu: prior } } : state);
      } else if (pending && (pending.data !== state.data || viewerKind(pending) !== viewerKind(state))) early.delete('hardware');
      if (early.has('computer') && pending !== early.get('hardware') && !state.offline && !state.publicPaused) paintEarly('computer');
      check?.(state);
      return;
    }
    if (computerHidden(computer, viewer) || computer.q === 'warming' || viewerKind(state) !== viewer || !computerRevoked(state) && lastState?.offline) return;
    const changed = mergeHomeHardware(computer, state);
    if (!changed && temperatureCurrent === freshTemperature(computerTemperature(computer))) return;
    const render = () => {
      const height = cards.computer.offsetHeight;
      renderComputer(computer, home.screen, home.phone);
      paintStatus('computer', computer);
      if (cards.computer.offsetHeight !== height) balanceHome();
    };
    if (settling()) render(); else U.anchor(render);
    check?.(state);
  } });

  U.onBeijingDayChange(() => {
    if (!home || lastState?.publicPaused || lastState?.meta?.withdrawn || lastState?.meta?.publicationRevoked) return;
    U.anchor(() => {
      renderCards(home);
      for (const id of HOME_IDS) {
        const retained = home?.[id]?.retained_at;
        if (!lastState?.offline && timed(retained)) {
          U.blockNote(cardBody(id), { fallbackNote: `这是 ${recordStamp(retained)} 的数。 · ${U.waitMissing(lastState?.nextAt, `${NAME[id]}这次没读到`, true)}` },
            html => keepWords(window.LiveWait.againMarksHtml(html)));
        }
      }
    });
  });

  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
