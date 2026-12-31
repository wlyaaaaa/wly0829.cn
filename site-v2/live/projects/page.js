// 在用、冻结名册和近七天变化各自取，慢的一块单独等。
(async () => {
  'use strict';
  const isStale = data => data?.stale === true || data?.q === 'stale' || data?.state === 'stale';
  function staleText(data, at, now = Date.now()) {
    return window.LiveUI.staleText(data, at || data?.at, now);
  }
  const U = window.LiveUI, L = window.LiveLight, $ = id => document.getElementById(id), { esc, sp } = U;
  const p = new URLSearchParams(location.search), hero = $('hero'), states = new Map();
  const restrictedRead = s => s?.meta?.status === 403 && s.meta.viewer?.kind === 'public';
  const missingReading = (s, reason = '', failed = s?.readFailed) => restrictedRead(s) || s?.restricted ? U.visitorPrivateTag('仅本人可见', 'public')
    : s?.offline || s?.hostOff || U.offline?.() ? esc(reason || '待补读数') : U.waitMissingHtml(s?.nextAt, reason, failed);
  const readFrozenView = () => new URLSearchParams(location.search).get('state') === 'frozen';
  let frozenOnly = readFrozenView();
  const route = href => { const u = new URL(href, location.origin); if (u.origin !== location.origin) return href; if (p.has('fixture') && u.pathname.startsWith('/live/')) u.searchParams.set('fixture', p.get('fixture')); return u.pathname + u.search + u.hash; };
  let looks = {}, looksReady = false;
  // 画册卡片、变化卡片顶上的插画横幅：先铺占位色、字照常先出；外观表到了才放图。
  // 图只在滑到离屏幕 350 像素以内才下（和页眉那份共用懒加载同一距离；首屏以下不先下）。
  // 用自己的 data-pj-src，不用 data-src：共用懒加载会删掉 data-src，列表按条目重画时又写回来，图就丢了。
  // 下过的地址记住，重画时直接带上 src，不会闪回占位色；坏图重试仍由共用那份管。
  const bandsShown = new Set();
  const bandWatch = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { const url = e.target.dataset.pjSrc; bandsShown.add(url); e.target.src = url; bandWatch.unobserve(e.target); }
  }, { rootMargin: '350px' }) : null;
  const watchBands = box => { for (const img of box.querySelectorAll('img[data-pj-src]:not([src])')) if (bandWatch) bandWatch.observe(img); else { bandsShown.add(img.dataset.pjSrc); img.src = img.dataset.pjSrc; } };
  const lazyImg = (url, w, h = w) => `<img data-pj-src="${esc(url)}"${bandsShown.has(url) ? ` src="${esc(url)}"` : ''} width="${w}" height="${h}" alt="" decoding="async">`;
  function band(look, href, cls, card = false) {
    const ready = looksReady && look, bg = ready ? `linear-gradient(135deg,${look.glow[0]},${look.glow[1]})` : 'linear-gradient(135deg,#f1ece2,#ebe8f0)';
    const pic = `<span class="pj-band ${cls}" style="background:${bg}">${ready ? card ? lazyImg(look.band, 960, 240) : lazyImg(look.banner, 720, 405) : ''}</span>`;
    return href ? `<a class="pj-band-link" href="${esc(route(href))}" tabindex="-1" aria-hidden="true">${pic}</a>` : `<span class="pj-band-link" aria-hidden="true">${pic}</span>`;
  }
  function withLook(key, rows) {
    return rows.map(row => {
      // 名字不公开的项目放项目页通用的那张画（没登记专门画的项目本来就用它），认不出是哪个项目，也不再是一块像没加载出来的空底（M1007）。
      const look = window.LiveProjectLook?.of(row.secret ? '' : row.project || row.key, looks);
      if (key === 'changes') return { ...row, band: band(look, row.href, 'pj-band--strip') };
      return { ...row, cls: `${row.cls} pj-card`, html: `${band(look, row.href, 'pj-band--card', true)}<div class="pj-card__body">${keepRosterUnits(row.html)}</div>` };
    });
  }
  let changesReadEmpty = false, visibleChanges = null;
  const rosterAt = row => row && (Object.hasOwn(row, 'source_at') ? row.source_at : row.at);
  function updateCutoff(key, data) {
    const section = $(key === 'changes' ? 'changes-footer' : key), at = stamp(key === 'changes' ? data?.source_at || data?.at : rosterAt(data));
    // 冻结名册的截至时刻跟着左侧入口；只看冻结的时候写在名册底下。
    const host = key === 'frozen' && !frozenOnly ? $('frozen-head') : section;
    const label = { active: '在用项目名册截止', frozen: '冻结项目名册截止', changes: '项目变化截止' }[key];
    const legacy = !at && isStale(data) && staleText(data);
    const merged = key === 'active' && homeViewer === viewer && !hero.hidden && Date.parse(rosterAt(data)) === Date.parse(rosterAt(home));
    const time = at && !merged ? `${label.replace(/截止$/, '截至')} ${at}` : legacy ? `${label.replace(/截止$/, '')} · ${dateWords(legacy)}` : '';
    const text = key === 'changes' && changesReadEmpty ? [U.waitMissing(U.offline?.() ? null : states.get(key)?.nextAt), time].filter(Boolean).join(' · ') : time;
    let note = section.querySelector('[data-source-cutoff]');
    if (!text) { note?.remove(); return; }
    if (!note) { note = document.createElement('p'); note.className = 'row__sub'; note.dataset.sourceCutoff = ''; }
    if (note.parentElement !== host) host.append(note);
    U.html(note, esc(text), false);
  }
  let disconnected;
  const repaints = new Map(), remember = (key, draw) => (d, meta) => { repaints.set(key, () => draw(d, meta)); draw(d, meta); };
  let viewer = 'public', homeViewer = 'public', home = null, changes = null, changeRows = null, changeViewer = 'public', next = null;
  const homeRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(1), name: '项目' });
  const projectGhost = `<div class="pj-figs pj-grid-ghost">${Array.from({ length: 4 }, () => '<div class="pj-fig"><span class="pj-fig__k fog__text">正在读项目</span><span class="pj-fig__v fog__text">正在读这一项</span></div>').join('')}</div>`;
  const reads = Object.fromEntries(['active', 'frozen', 'changes'].map(key => [key, U.reading($(key), {
    ghost: key === 'changes' ? U.ghost.rows(4) : (key === 'frozen' ? '<p class="part">冻结的</p>' : '') + projectGhost,
    waitName: key === 'changes' ? () => '全部变化' : undefined,
    retry: true,
  })]));
  // 冻结那组平常收在“冻结 N 个”按钮后面、没有自己的小标题：连不上又没存下来时不另写“这块没存下来”，
  // 不然紧接在“在用的”那句下面再写一遍，读着像同一句连写两遍（D6 复查）；列表那边同样不写
  const headerUpdating = s => s?.meta?.publicationRevoked && !s.offline;
  const phase = (key, s) => {
    if (s.data != null) return;
    if (key === 'home') {
      if (headerUpdating(s)) homeRead.done(false); else homeRead.set(s);
      if (p.has('fixture') && !frozenOnly) reads.active.set(s);
    } else if (key === 'frozen' && !frozenOnly && (s.offline || s.phase === 'gone')) reads.frozen.done();
    else {
      reads[key].set(s);
      if (key === 'changes' && !s.offline && s.phase === 'none' && s.meta?.status !== 403) {
        const text = $('changes').querySelector(':scope > .fog .fog__say')?.lastChild;
        if (text?.nodeValue === U.againWord) text.nodeValue = '项目变化' + U.againWord;
      }
    }
  };
  const primed = new Set(), update = (key, paint) => { if (primed.has(key)) U.anchor(paint); else paint(); primed.add(key); };
  L.add(hero);
  let shownReading;
  const bar = U.topbar({ readPrimary: kind => kind === viewer ? shownReading : undefined, ask: () => `请看实况项目：${homeViewer === viewer && home?.text ? U.fieldText(home.text) : '请说明现在的情况'}。` });
  document.querySelectorAll('.stage a[href^="/live/"]').forEach(a => a.href = route(a.getAttribute('href')));
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  for (const key of ['active', 'frozen']) { U.fold($(`${key}-more`), $(`${key}-box`), null, true); $(`${key}-more`).addEventListener('click', () => foldLabel(key)); }
  // 分批展开（R97“逐步展开”、R147）：名册各组、冻结名册、全部变化的组和组里的行，先露一批，点“展开（还有 N …）”一次多露一批，露到底变“收起”。
  // 露到第几批按块记着（名册约每分钟重画、变化翻页后重画都照着露）；切时间档时全部变化从头露。
  const STEP = { active: 6, frozen: 6, changes: 5, artifacts: 3 }, MORE = { active: 6, frozen: 6, changes: 5, artifacts: 5, artcards: 6 }, GROUPS = { first: 5, more: 4 }, CARDS = 9;
  const reveals = { active: new Map(), frozen: new Map(), changes: new Map(), artifacts: new Map(), artcards: new Map() };
  let groupsShown = 0;
  // 只记档位、各组展开数和列表深度。回来后沿用当前名单和新首批的游标。
  const saved = U.rememberList(() => ({
    viewer, pick, groupsShown, unpushed: Number($('unpushed')?.dataset.shown),
    reveals: Object.fromEntries(Object.entries(reveals).map(([key, map]) => [key, [...map]])),
    depth: { changes: pick.changes === '7d' ? changeRows?.length : ranged.changes[pick.changes]?.rows?.length,
      artifacts: ranged.artifacts[pick.artifacts]?.rows?.length }
  }));
  let restoreDepth = {}, restoreUnpushed, firstViewer = true;
  const redraw = key => key === 'artifacts' || key === 'artcards' ? drawProjectExtras(lastOverview) : key === 'changes' ? renderChanges() : key === 'frozen' ? renderFrozen(states.get('frozen')?.data?.items) : renderActive(p.has('fixture') ? home : states.get('active')?.data);
  $('stage').addEventListener('click', async e => {
    const b = e.target.closest('button.pj-step[data-step-of]');
    if (!b) return;
    const key = b.dataset.stepOf, map = reveals[key], label = b.dataset.step, close = b.hasAttribute('data-open');
    if (b.hasAttribute('data-page')) {
      const range = pick[key];
      if (!await moreGroup(key, range, label, b) || pick[key] !== range) return;
    }
    const paint = () => {
      map.set(label, close ? 0 : (map.get(label) || 0) + MORE[key]);
      redraw(key);
    };
    const find = () => [...document.querySelectorAll(`button.pj-step[data-step-of="${key}"]`)].find(x => x.dataset.step === label);
    if (close && !(key === 'active' && label === '个人')) U.anchorFold(b, paint, find);
    else if (close) {
      U.anchor(paint);
      const again = find();
      if (again && again.getBoundingClientRect().top < 0) again.scrollIntoView({ block: 'center' });
    }
    else U.anchor(paint);
  });
  $('changes-more').addEventListener('click', () => {
    const more = $('changes-more');
    if (more.getAttribute('aria-expanded') === 'true') U.anchorFold(more, () => { groupsShown = 0; renderChanges(); });
    else { groupsShown += GROUPS.more; U.anchor(renderChanges); }
  });
  function setRosterVisibility() {
    $(frozenOnly ? 'all-link' : 'frozen-link').removeAttribute('aria-current');
    $(frozenOnly ? 'frozen-link' : 'all-link').setAttribute('aria-current', 'page');
    for (const id of ['board', 'activity', 'active', 'changes']) $(id).hidden = frozenOnly;
    $('active').parentElement.hidden = frozenOnly;
    $('board').classList.toggle('is-single', frozenOnly);
  }
  setRosterVisibility();
  const empty = (text, grid, html = false) => ({ key: 'empty', cls: grid ? 'pj-empty' : 'row row--flat row--empty', html: `${grid ? '' : '<span></span>'}<p class="row__sub">${html ? text : U.fieldHtml(text, { name: '项目', kind: viewer })}</p>` });
  function foldLabel(key, count) {
    const button = $(`${key}-more`); if (count != null) button.dataset.count = count;
    U.html(button, `${button.getAttribute('aria-expanded') === 'true' ? '收起' : key === 'frozen' ? `冻结 ${button.dataset.count} 个` : key === 'changes' ? `展开（还有 ${button.dataset.count} 个项目组）` : `还有 ${button.dataset.count} 个`} <span class="more__chev">›</span>`);
  }
  function sizeLine(label, size, active = false) {
    const count = active ? size?.active : size?.total;
    const value = (key, unit) => {
      const format = n => `${n.toLocaleString('zh-CN')} ${unit}`;
      if (Number.isFinite(size?.[key])) return { text: format(size[key]), prefix: '', coverage: '' };
      const observed = size?.[`observed_${key}`], covered = size?.coverage?.[key];
      if (!Number.isFinite(observed)) return { text: '', prefix: '', coverage: '' };
      const coverage = Number.isInteger(covered) && Number.isInteger(count) ? `（已读 ${covered}/${count} 个）` : '';
      return { text: format(observed), prefix: '至少 ', coverage };
    };
    const docs = value('docs_chars', '字'), code = value('code_chars', '字'), lines = value('code_lines', '行');
    const unavailable = !docs.text && !code.text && !lines.text;
    const at = active && stamp(size?.at || size?.collected_at || size?.date);
    const cutoff = at ? `${unavailable || U.isStale(size) || U.offline?.() ? '上次截止' : '截止'} ${at}` : '';
    const reading = ({ text, prefix, coverage }) => {
      if (!text) return `<small>${missingReading(states.get(active ? 'active' : 'frozen'), '统计待更新')}</small>`;
      const note = coverage && active && viewer === 'public' ? `<small>${esc(coverage)}</small>` : esc(coverage);
      return `<b>${prefix}<span class="live-unit">${esc(text)}</span>${note}</b>`;
    };
    const codeReading = code.text ? reading(code) + `<small>${lines.text ? esc(lines.prefix + lines.text + lines.coverage) : missingReading(states.get(active ? 'active' : 'frozen'), '代码行数待统计')}</small>`
      : lines.text ? `<small>${esc(lines.prefix + lines.text + lines.coverage)}</small>` : reading(code);
    const cutoffNote = cutoff ? `<small class="pj-summary__cutoff">${esc(cutoff)}</small>` : '';
    return `<tr><th scope="row">${label}</th>${unavailable ? `<td colspan="2">${reading(docs)}${cutoffNote}</td>`
      : `<td>${reading(docs)}</td><td>${codeReading}${cutoffNote}</td>`}</tr>`;
  }
  // 规模表下面单独一行小字写排期，跟项目详情读数条同一句（M1610）：在用名册 code_size 的 daily_at（北京时间“03:00”）和 next_run_at；都没给的不写
  // 两半各自不断开，窄了只在逗号后折行
  function sizePlan(size) {
    const daily = /^\d\d:\d\d$/.test(size?.daily_at || '') ? size.daily_at : '', next = stamp(size?.next_run_at);
    const halves = [daily && `每天 ${daily} 开始量`, next && `下次 ${next}${daily ? '' : ' 开始量'}`].filter(Boolean);
    return halves.length ? `<small class="pj-summary__plan">${halves.map((t, i) => `<span class="live-unit">${esc(t)}${i < halves.length - 1 ? '，' : ''}</span>`).join('')}</small>` : '';
  }
  function renderSummary(summary, activeSize, frozenSize) {
    const changed = summary?.changed_7d;
    const partial = summary?.q === 'partial' && summary.partial?.includes('changed_7d');
    const hidden = viewer === 'public' && summary?.changed_7d_visibility === 'owner';
    const activity = hidden ? U.visibilityNote({ visibility: 'owner', hidden_what: summary.hidden_what }, viewer, '近 7 天项目统计')
      : Number.isFinite(changed) ? `<b>${partial ? '至少 ' : ''}${esc(changed)}</b><small>个项目动过</small>`
      : esc(U.collectionText('近 7 天', summary));
    const note = !hidden && Number.isFinite(changed)
      ? `<small>${esc(window.LiveProjectViz.projectActivityNote(summary.changed_7d_scope))}</small>` : '';
    const activityRow = hidden || Number.isFinite(changed) ? `<span><small>近 7 天</small>${activity}</span>` : `<small>${activity}</small>`;
    U.html($('pj-summary'), (frozenOnly ? '' : activityRow + note)
      + `<table class="pj-summary__sizes" aria-describedby="pj-size-count-note"><colgroup><col><col><col></colgroup>
        <thead><tr><td><small id="pj-size-count-note">不计空格</small></td><th scope="col">文档</th><th scope="col">代码</th></tr></thead>
        <tbody>${frozenOnly ? '' : sizeLine('在用', activeSize, true)}${sizeLine('冻结<wbr><span class="live-unit">（单独计算）</span>', frozenSize)}</tbody></table>`
      + (frozenOnly ? '' : sizePlan(activeSize)));
  }
  function renderHead() {
    const roster = key => { const state = states.get(key); return state?.viewer?.kind === viewer ? state.data : null; };
    const activeRoster = roster('active'), frozenRoster = roster('frozen');
    const summaryHome = homeViewer === viewer ? home : null;
    // 手点时两路都能更新。比这两份的名册原采时，规模表的每日统计不能替代在用数。
    const newer = (row, prior) => Number.isFinite(Date.parse(rosterAt(row))) &&
      (!Number.isFinite(Date.parse(rosterAt(prior))) || window.Live.olderBlock(prior, row));
    const matchingHome = newer(activeRoster, summaryHome) ? null : summaryHome;
    const latestCount = (...choices) => choices.reduce((picked, [row, count]) =>
      Number.isFinite(count) && (!picked || newer(row, picked.row)) ? { row, count } : picked, null);
    const active = latestCount([summaryHome, summaryHome?.active], [activeRoster, activeRoster?.total]);
    const source = frozenOnly ? frozenRoster : active?.row || matchingHome || activeRoster;
    L.tone(hero, source);
    const inUse = active?.count;
    const fromTotal = Number.isFinite(activeRoster?.portfolio_total) && Number.isFinite(activeRoster.total)
      ? activeRoster.portfolio_total - activeRoster.total : null;
    const cold = latestCount([summaryHome, summaryHome?.frozen], [frozenRoster, frozenRoster?.total], [activeRoster, fromTotal])?.count;
    const total = matchingHome?.total ?? activeRoster?.portfolio_total ?? frozenRoster?.portfolio_total;
    const privateSummary = matchingHome?.text && typeof matchingHome.text === 'object';
    const summary = privateSummary ? '' : sp(matchingHome?.text).split(' · ').filter(s => !/^数据截止\s/.test(s)).join(' · ');
    const size = matchingHome?.code_size || activeRoster?.code_size;
    renderSummary(matchingHome?.summary || activeRoster?.summary, size,
      frozenRoster?.frozen_code_size || activeRoster?.frozen_code_size || matchingHome?.frozen_code_size);
    const counts = [Number.isFinite(inUse) && `共 ${inUse} 个在用项目`, Number.isFinite(cold) && cold > 0 && `另有 ${cold} 个冻结，不算在内`].filter(Boolean).join(' · ');
    const text = frozenOnly ? Number.isFinite(frozenRoster?.total) ? `共 ${frozenRoster.total} 个冻结项目` : '冻结的项目'
      : Number.isFinite(inUse) ? counts : [Number.isFinite(total) && `共 ${total} 个项目`, summary].filter(Boolean).map(sp).join(' · ');
    const sourceAt = rosterAt(source);
    const at = sourceAt && stamp(sourceAt), sameRoster = !frozenOnly && at && Date.parse(rosterAt(summaryHome)) === Date.parse(rosterAt(activeRoster));
    shownReading = at ? { at: new Date(sourceAt).toISOString(), path: source === summaryHome ? states.get('home')?.readingPath :
      frozenOnly ? 'projects?state=frozen' : 'projects?state=active' } : undefined;
    const cutoff = at ? ` <span class="row__meta">${U.isStale(source) ? '上次项目汇总' : '项目汇总截至'} ${esc(at)}${sameRoster ? '（含在用名册）' : ''}</span>` : '';
    // 页头已写“项目汇总截至／上次项目汇总 …”时，状态说明里同一时刻的“最近一次记录于／数据截止 …”不再说第二遍（M746）
    const status = U.status(source, { cutoffShown: text => !!at && U.sameCutoffNote(U.fieldText(text), U.staleText({ stale: true }, sourceAt)) });
    const empty = U.offline?.() ? '这块没存下来，连上后补上。' : '项目' + U.againWord;
    const header = states.get('home'), revoked = headerUpdating(header);
    const title = text || (privateSummary || revoked ? '项目' : empty);
    const wait = revoked ? U.waitCell(U.againWord, '项目汇总', !!text, header.nextAt) : '';
    U.html($('head'), status.lamp + U.head(title, { lamp: false }) + wait + cutoff + (status.note ? ` <span class="row__meta">${dateHtml(status.note)}</span>` : '') + (!frozenOnly && privateSummary ? ` <span class="row__meta">${dateHtml(U.fieldHtml(matchingHome.text, { name: '项目说明', kind: viewer }))}</span>` : ''));
  }
  let changesPack = null;
  let changesWidth, changesFrame = 0;
  const changesList = $('changes-list');
  new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width, resized = changesWidth && width !== changesWidth;
    changesWidth = width;
    if (!width || !resized || !changesPack || changesFrame) return;
    changesFrame = requestAnimationFrame(() => {
      changesFrame = 0;
      if (changesList.isConnected === false || !changesPack) return;
      renderChanges();
    });
  }).observe(changesList);
  function balancedChanges(rows) {
    const first = GROUPS.first, gap = 24;
    if (!U.shouldFold(rows.length - first)) return rows.length;
    // 在原有收着的第二张清单里量同栏宽的卡，不打断第一张清单的排版和动画。
    const probe = $('changes-rest');
    Object.assign(probe.style, { columns: 'auto', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' });
    U.list(probe, rows, { animate: false });
    const sizes = [...probe.children].map(card => card.offsetHeight + gap);
    U.list(probe, [], { animate: false });
    for (const prop of ['columns', 'display', 'grid-template-columns']) probe.style.removeProperty(prop);
    const heights = [0, 0];
    let cut = 0;
    for (const size of sizes) {
      const col = heights[0] <= heights[1] ? 0 : 1;
      const difference = heights[1 - col] - heights[col];
      if (cut >= first && Math.abs(difference - size) >= difference) break;
      heights[col] += size;
      cut++;
    }
    return U.shouldFold(rows.length - cut) ? cut : rows.length;
  }
  function fill(key, rows, none, html = false, groups, groupTotals = false) {
    if (rows == null) { rows = []; const s = states.get(key); html = !U.offline?.(); none = html ? missingReading(s) : key === 'frozen' && !frozenOnly ? '' : '这块没存下来，连上后补上。'; $(`${key}`).style.minHeight = '0'; }
    rows = withLook(key, rows);
    const total = rows.length;
    if (key !== 'frozen' || rows.length > STEP.frozen) rows = groupedRows(rows, key, groups, groupTotals);
    const first = key === 'changes' ? balancedChanges(rows) : key === 'frozen' && !frozenOnly ? 0 : Infinity;
    const limit = first + groupsShown, n = key !== 'changes' ? first : U.shouldFold(rows.length - limit) ? limit : rows.length;
    U.list($(`${key}-list`), rows.length ? rows.slice(0, n) : none ? [empty(none, key !== 'changes', html)] : []); U.list($(`${key}-rest`), key === 'changes' ? [] : rows.slice(n));
    watchBands($(key));
    // 项目变化：先列的几组和展开后的其余几组接着排两栏，展开后不在两块之间空一截（M486/M487）
    if (key === 'changes') (changesPack ||= window.LivePack.create([$('changes-list'), $('changes-rest')], { cols: 2, gap: 24 })).fit();
    if (key === 'changes') {
      // 先露到两栏尽量齐平，点一次再露 4 组，露到底变“收起”。
      const more = $('changes-more'), left = Math.max(0, rows.length - n);
      more.hidden = rows.length <= first; more.setAttribute('aria-expanded', String(!left));
      U.html(more, `${left ? `展开（还有 ${left} 个项目组）` : '收起'} <span class="more__chev">›</span>`);
    } else { $(`${key}-more`).hidden = rows.length <= n; foldLabel(key, key === 'frozen' ? total : Math.max(0, rows.length - n)); }
    L.lightUp([hero, $('board'), $('notices')]);
  }
  function groupedRows(rows, key, byProject, groupTotals) {
    const groups = new Map(), cls = key === 'changes' ? 'rows list' : 'pj-figs';
    for (const row of rows) { const label = row.group || ''; if (!groups.has(label)) groups.set(label, []); groups.get(label).push(row); }
    const list = items => `<ul class="${cls}">${items.map(r => `<li class="${r.cls}" data-key="${esc(r.key)}">${r.html}</li>`).join('')}</ul>`;
    return [...groups].map(([label, items]) => {
      const group = byProject?.get(label);
      const first = items[0], title = key === 'changes' ? name({ ...first.projectInfo, name: first.groupLabel, href: first.href }, changeViewer) : U.fieldHtml(first.groupLabel ?? label, { name: '项目分类', kind: viewer });
      // 名册排三列，先露两整排、点一次再露两排；变化每组先 5 条、点一次再 5 条
      const extra = Math.max(0, items.length - STEP[key]), reveal = Math.min(extra, reveals[key].get(label) || 0);
      const personal = key === 'active' && label === '个人';
      const fold = personal ? extra > 0 : U.shouldFold(extra);
      const left = group ? groupLeft(group, extra, reveal) : (personal || U.shouldFold(extra - reveal)) && fold ? extra - reveal : 0;
      const step = group ? groupStep(key, group, extra, reveal) : fold ? `<button class="more pj-step" type="button" data-step-of="${key}" data-step="${esc(label)}"${left ? '' : ' data-open'}>${left ? `展开（还有 ${left} 条）` : '收起'} <span class="more__chev">›</span></button>` : '';
      const count = groupTotals && label !== '未分档' ? ` · 共 ${items.length} 个` : '';
      return { key: `group:${label}`, cls: 'pj-list-group', html: `${key === 'changes' ? first.band || '' : ''}${label ? `<p class="part">${title}${count}</p>` : ''}${list(items.slice(0, items.length - left))}${step}` };
    });
  }
  // M767：本人版里访客看不到的项目（后台标 visitor_labels.name=hidden），名字旁挂“访客看不到”；访客版只挂其中的“对外换了说法”（M930），没标的不挂
  const projectTag = (it, kind = viewer) => U.projectNameTag(it, kind);
  // M1600：访客版名字遮住的卡，标题已写“项目名称仅本人可见”，下面不再拿同一个名字对象写第二遍；别的可见范围说明照旧
  const nameNote = (it, hidden, kind = viewer) => hidden ? '' : U.visibilityNote(it, kind, it.hidden_what || '这个项目') || projectTag(it, kind);
  const name = (it, kind = viewer) => { const field = it.name || it.label || '', hidden = kind === 'public' && (field?.hidden || field?.visibility === 'owner' || field?.public === 'owner'), text = U.fieldHtml(field, { name: '项目', place: 'label', kind }), note = nameNote(it, hidden, kind); const hiddenTitle = U.visitorPrivateText(text, kind); return hiddenTitle ? `<span class="pj-private-title">${hiddenTitle}${it.href ? `<a class="row__title" href="${esc(route(it.href))}" aria-label="看项目详情"><span class="more__chev" aria-hidden="true">›</span></a>` : ''}</span>` : (it.href ? `<a class="row__title" href="${esc(route(it.href))}">${text} <span class="more__chev">›</span></a>` : `<span class="row__title">${text}</span>`) + (note ? `<span class="row__meta">${note}</span>` : ''); };
  const beijingOffset = 8 * 60 * 60 * 1000;
  const localYear = () => new Date(Date.now() + beijingOffset).getUTCFullYear();
  const stamp = at => {
    if (typeof at !== 'string' || !at) return '';
    const dayOnly = /^\d{4}-\d\d-\d\d$/.test(at);
    if (dayOnly) at += 'T00:00';
    at = at.replace(' ', 'T');
    if (!/(?:Z|[+-]\d\d:\d\d)$/.test(at)) at += '+08:00';
    const date = Date.parse(at);
    if (!Number.isFinite(date)) return '';
    const [day, time] = new Date(date + beijingOffset).toISOString().slice(0, 16).split('T');
    const [year, month, dayOfMonth] = day.split('-').map(Number);
    return `${year === localYear() ? '' : year + '年'}${month}月${dayOfMonth}日${dayOnly ? '' : ' ' + time}`;
  };
  const dateWords = text => text.replace(/\b(?:\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?|(?:0[1-9]|1[0-2])-\d\d(?: +\d\d:\d\d|(?=\s*(?:以前|以后|以来|之前|之后))))\b/g,
    raw => stamp(/^\d{4}-/.test(raw) ? raw : `${localYear()}-${raw.replace(/ +/, ' ')}`) || raw);
  const dateHtml = html => html.replace(/(^|>)([^<]+)/g, (_, prefix, text) => prefix + dateWords(text)
    .replace(/(?:\d{4}年)?\d{1,2}月\d{1,2}日(?: \d\d:\d\d)?/g, date => `<span class="live-unit">${date}</span>`));
  const display = s => dateWords(sp(s)).replaceAll('登记', '记录');
  const headline = (it, short = '') => {
    const h = U.projectHeadline(it, viewer), v = h?.value, seconds = v?.window?.seconds;
    const days = h?.id === 'contribution_days' || h?.data_through;
    const supplied = v?.window ? v.text || h?.text : h?.text || v?.text;
    let value = short || (days && Number.isFinite(v) ? v : supplied || (v ?? (h?.rewrite === 'pending' ? sp(h) : null)));
    // 电脑大本营远程次数：后台数主机日志，服务重载时旧日志留 25 小时接着算；记满 24 小时写“近 24 小时”，不满照实写覆盖的整分钟数。后台没给原句时照它的说法补，不加“约”
    if (v?.window && typeof value === 'object' && Number.isFinite(seconds) && seconds >= 0 && Number.isFinite(v.total)) {
      value = seconds >= 86400 ? `近 24 小时 ${v.total} 次` : `现有日志覆盖 ${Math.floor(seconds / 60)} 分钟，共 ${v.total} 次`;
    }
    if (value == null) return '';
    if (typeof value === 'object') return sp(value);
    let reading = sp(value).trim().replace(/^现存日志内/, '现有日志内');
    // M316：AI 发射台这一项后台写成“09-16 01:09 用过旧版本”，意思是那次测的不是现在装的版本。
    if (it.id === 'ai-cli-profile-manager' && h?.id === 'latest_agent') reading = reading.replace(/\s*用过旧版本$/, '（当时还是旧版本）');
    if (!reading) return '';
    const numeric = /^[+-]?\d+(?:[,.]\d+)*(?:\/\d+)?$/.test(reading);
    const unit = !numeric ? '' : days ? (Number.isFinite(v) && (h.unit || '天')) : h.unit;
    const text = [reading, unit].filter(Boolean).map(sp).join(' ');
    return window.LiveProjectViz.lower(h, 'value') && !text.includes('至少') && /\d/.test(reading) ? `至少 ${text}` : text;
  };
  // 字包进一个 span：卡上这行是 flex，不包的话“2 天”和“前改动”各算一格，中间被 gap 撑出空（M1580）
  const recent = it => !it.changed?.at ? '' : `<small class="pj-recent" title="${esc(stamp(it.changed?.at))}"><span>${esc(window.LiveProjectViz.ago(it.changed?.at, window.Live.now?.() || Date.now()))}</span></small>`;
  const rosterStat = text => display(text).replace(/(?<![\d.,])\d{4,}(?=\s*(?:笔|件))/g, n => n.replace(/\B(?=(\d{3})+(?!\d))/g, ',')).split(/(\d[\d,.]*\s*(?:万)?\s*(?:项|份|个|字|行|次|笔|件))/).filter(Boolean).map(part => `<span class="pj-stat-piece">${dateHtml(U.fieldHtml(part, { name: '项目读数', kind: viewer }))}</span>`).join('');
  // 只包读数里的文字，像“共 77 分钟”这样一整块换行。
  const rosterUnit = /(?<![\d.,:])(?:(?:至少|大约|共|约)\s*)?[+-]?\d+(?:[.,]\d+)*(?:\/\d+)?\s*(?:(?:万|亿)?\s*(?:毫秒|分钟|小时|[项份个字行次笔件部天秒分条页期倍万亿处种组])|(?:TB|GB|MB|KB|B)(?:\/s)?|[%％])(?![a-z])/gi;
  const keepRosterUnits = html => html.replace(/(^|>)([^<]+)/g, (_, prefix, text) =>
    prefix + text.replace(rosterUnit, '<span class="live-unit">$&</span>'));
  const readingWords = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('zh', { granularity: 'word' });
  const keepReadingWords = html => readingWords ? html.replace(/<[^>]+>|[\u3400-\u9fff]{2,}/g, part =>
    part.startsWith('<') ? part : Array.from(readingWords.segment(part), ({ segment }) =>
      segment.length > 1 ? `<span class="live-unit">${segment}</span>` : segment).join('')) : html;
  function newProjectLabel(it) { return it.new === true ? '<span class="tag tag--new">新项目</span> ' : ''; }
  // 名册按组排：日用、个人（带 group: "personal" 的在用项目，本人 11-27 批准）、偶用，读不到分档的放最后；组内照旧按最近改动
  const PHASE_GROUPS = { daily: '日用', personal: '个人', occasional: '偶用' };
  const groupOf = it => it.group === 'personal' && it.phase !== 'archived' ? 'personal' : it.phase;
  const groupRank = it => { const i = Object.keys(PHASE_GROUPS).indexOf(groupOf(it)); return i < 0 ? 9 : i; };
  function renderActive(data) {
    const items = data?.items, total = p.has('fixture') ? data?.active : data?.total;
    const groupTotals = Array.isArray(items) && items.length === total && !data.next && !['partial', 'unknown'].includes(data.q);
    fill('active', items?.filter(it => it.name || it.label).sort((a, b) => groupRank(a) - groupRank(b) || (Date.parse(b.changed?.at) || 0) - (Date.parse(a.changed?.at) || 0)).map(it => {
      const status = U.status(it, { small: true }), phase = it.phase === 'archived' ? '冻结' : it.phase_gap;
      const hidden = viewer === 'public' && (it.name?.hidden || it.name?.visibility === 'owner' || it.name?.public === 'owner');
      const words = U.fieldHtml(it.name || it.label || it.title || it.id, { name: '项目', place: 'label', kind: viewer });
      const privateName = U.visitorPrivateText(words, viewer, '项目名称');
      const shown = newProjectLabel(it) + (privateName || words.replace(/名册(?![^<>]*>)/g, '<span style="white-space:nowrap">$&</span>'));
      const note = privateName ? '' : nameNote(it, hidden);
      const h = U.projectHeadline(it, viewer), amount = U.projectAmount(it, viewer), fields = [h?.text, h?.value?.text, h?.value, h];
      const quiet = viewer === 'owner' && U.visitorWholeHidden(it, '$');
      const marked = !quiet && !amount && fields.find(v => v && typeof v === 'object' && (v.hidden || v.hidden_block || ['owner', 'pending', 'rewritten'].includes(v.visibility) || v.public === 'owner' || v.public === 'rewrite' || v.rewrite));
      const original = dateWords(String(headline(it)).trim());
      // 两个新字符串沿用原读数的可见范围，锁和改写标记仍从原读数来。
      const restricted = viewer === 'public' && (hidden
        || fields.some(v => U.privateField(v) || v?.visibility === 'pending' || v?.rewrite === 'pending')
        || /^(?:〔这句可信设备可见〕|文件名可信设备可见)|(?:可信设备可见|仅本人可见)$/.test(original));
      const short = !restricted && typeof h?.short_text === 'string' ? h.short_text.trim() : '';
      const text = amount ? amount.text : short ? dateWords(headline(it, short)) : original;
      const explanation = !restricted && text && typeof h?.explanation_text === 'string' ? dateWords(h.explanation_text.trim()) : '';
      const mentionsTime = stamp => text.includes(stamp) || explanation.includes(stamp);
      const remote = it.id === 'pcconfig' && (h?.id === 'remote' || h?.value?.window);
      const hasText = !!(text || marked);
      const valueField = marked && short ? { ...marked, value: text, text } : marked || text;
      const valueHtml = marked || remote ? dateHtml(U.fieldHtml(valueField, { name: '项目读数', kind: viewer })) : rosterStat(text);
      let label = amount?.label ?? h?.label, scope = h?.scope;
      if (typeof scope === 'string') scope = dateWords(scope);
      const observed = typeof h?.at === 'string' && stamp(h.at), through = h?.data_through && stamp(h.data_through);
      if (through && !marked && !mentionsTime(through) && (!scope || typeof scope === 'string' && !scope.includes(through))) scope = [`截至 ${through}`, scope].filter(Boolean).join(' · ');
      if (remote && !marked) {
        const w = h.value?.window, from = stamp(w?.from), to = stamp(w?.to);
        if (/现有日志/.test(original) || Number.isFinite(w?.seconds) && w.seconds < 86400) label = 'AI 远程用电脑';
        const range = from && to ? `现有日志从 ${from} 到 ${to}` : from ? `现有日志自 ${from} 起` : to ? `现有日志截至 ${to}` : '';
        if (range && (!scope || typeof scope === 'string' && !(scope.includes(from) && scope.includes(to)))) scope = [range, scope].filter(Boolean).join(' · ');
      }
      if (it.id === 'sunshine-remote-streaming' && h?.id === 'switches7' && !restricted && !marked) {
        label = '近 7 天远程桌面自动换屏';
        if (!scope || typeof scope === 'string') scope = ['手机远程用电脑时，主屏不可用就换到备用屏。按日志统计，连续选中同一类屏只算一次。', scope].filter(Boolean).join(' ');
      }
      if (it.id === 'typora-theme-pack' && h?.id === 'menus' && scope === 'Current installed theme and configured menus; export was not run') scope = '当前已安装的主题和已配置的菜单，本次未执行导出';
      // M316：项目自己起的读数名和说明，外人读不懂的几句换成人话；只换说法，数照后台给的。
      if (it.id === 'ai-cli-profile-manager' && h?.id === 'latest_agent' && label === '最后一次实战（含旧版）') label = '最近一次让 AI 真干活的测试';
      if (it.id === 'video-scaffold' && h?.id === 'films' && typeof scope === 'string') {
        const shownFilms = Number.isFinite(h?.value?.count) ? String(h.value.count) : '$1';
        scope = scope.replace(/^已选的 (\d+) 组本地完整长版及各自成片目录；不是全历史或发布总数。.*$/s, `只算这台电脑上存着成片的 ${shownFilms} 部，不是做过的全部片子，也不是发出去的数量。`);
      }
      const labelHtml = label ? U.fieldHtml(label, { name: '项目读数', place: 'label', kind: viewer }) : '', labelBody = label ? U.fieldHtml(label, { kind: viewer }) : '';
      const scopeText = scope ? U.fieldHtml(scope, { name: '项目说明', kind: viewer }) : '';
      const scopeTag = !quiet && scopeText && !scopeText.includes('live-mark--reworded') && !scopeText.includes('data-trust-view="private"') && (U.visitorLabel(h, 'scope', '这个读数的说明', viewer) || U.visitorRewrittenField(h, 'scope', '这个读数的说明', viewer));
      const scopeHtml = scope ? `<small class="pj-fig__sub pj-fig__scope" title="${esc(typeof scope === 'string' ? scope : '')}">${dateHtml(scopeText)}${scopeTag ? ` ${scopeTag}` : ''}</small>` : '';
      // 代表数的时刻是“这件事最后一次发生”的：写那一句，不写“读取于”（M769）
      const moment = !marked && window.LiveProjectMoments?.headline(it);
      const readAt = amount && h.at_kind === 'event' && observed && observed !== through ? `<small class="pj-fig__sub">截至 ${esc(observed)}</small>` : moment ? `<small class="pj-fig__sub">${dateHtml(esc(moment))}</small>`
        : observed && observed !== through && !marked && !mentionsTime(observed) && !(typeof scope === 'string' && scope.includes(observed)) ? `<small class="pj-fig__sub">读取于 ${esc(observed)}</small>` : '';
      const labelHidden = viewer === 'public' && /live-mark--owner|data-trust-view="private"/.test(labelBody) && (label?.hidden || label?.visibility === 'owner' || label?.public === 'owner' || /^〔?[^〔〕<>]*(?:仅本人可见|可信设备可见)〕?$/.test(labelHtml.trim()));
      // AI 百工谱的读数是现役规则版本号（E 加数字）：读数名和版本号点了去规则页，名字后带箭头，和项目页能点的读数一个样子（本人 11-24 13:00）
      const rule = it.id === 'agents' && h?.id === 'release' && !marked && /^E\d+$/.test(text);
      const labelLine = label && !labelHidden ? `<small class="pj-fig__sub" title="${esc(typeof label === 'string' ? label : '')}">${rule ? `<a class="row__title" href="/rules/">${labelHtml} <span class="more__chev">›</span></a>` : labelHtml}</small>` : '';
      // M1601：同一个代表读数只挂一颗“对外换了说法”，照实际改写的字段放：只改了名挂名旁，只改了值挂值旁，名和值都改了在值旁挂一颗说两处；没有改写标记不挂
      const labelOwn = labelBody !== labelHtml ? labelBody : '', valueOwn = valueHtml.includes('live-mark--reworded') || labelOwn.includes('live-mark--reworded');
      const labelRewritten = !amount && !labelOwn && !!label && !!U.visitorRewrittenField(h, 'label', '这个读数名', viewer);
      const valueHidden = U.visitorFieldKind(h, ['$', 'value', 'text']) === 'hidden';
      const valueRewritten = !amount && !valueOwn && !valueHtml.includes('data-trust-view="private"') && !!U.visitorRewrittenField(h, ['$', 'value', 'text'], '这个读数', viewer);
      const labelTag = quiet ? '' : labelOwn || (U.visitorFieldKind(h, 'label') === 'hidden' && U.visitorLabel(h, 'label', '这个读数名', viewer)) || (labelRewritten && !valueRewritten && !valueHtml.includes('live-mark--reworded') ? U.visitorRewrittenTag('这个读数名', '', viewer) : '');
      const labelMark = labelTag ? `<small class="pj-fig__mark">${labelTag}</small>` : '';
      const valueLine = rule ? `<a class="pj-fig__link pj-fig__v" title="${esc(text)}" href="/rules/">${valueHtml}</a>`
        : `<span class="pj-fig__v${/还没读到|还在采集|开始记|没有记录/.test(text) ? ' row__sub' : ''}${[...text].length > 11 ? ' is-long' : ''}" title="${esc(marked ? '' : text)}">${valueHtml}</span>`;
      const valueTag = quiet || valueHtml.includes('live-mark') ? '' : amount?.tag ||
        (valueHidden ? U.visitorLabel(h, ['$', 'value', 'text'], h.hidden_what || '这个读数', viewer) :
          valueRewritten && U.visitorRewrittenTag(labelRewritten ? '这个读数的名字和数' : '这个读数', '', viewer));
      const valueMark = valueTag ? `<small class="pj-fig__mark">${valueTag.replace('<button ', '<button style="margin-left:0" ')}</small>` : '';
      const reading = (hasText ? labelLine + labelMark + valueLine + valueMark : '') + (hasText || through ? scopeHtml + readAt : '');
      return { key: it.id, href: it.href, secret: hidden, group: PHASE_GROUPS[groupOf(it)] || '未分档', cls: 'pj-fig', html: `${status.lamp}${privateName ? `<span class="pj-fig__k">${shown}${it.href ? ` <a href="${esc(route(it.href))}" aria-label="看项目详情">›</a>` : ''}</span>` : it.href ? `<a class="pj-fig__link" title="${esc(it.name || it.label || it.title || it.id)}" href="${esc(route(it.href))}">${shown} ›</a>` : `<span class="pj-fig__k">${shown}</span>`}${reading}${hasText && window.LiveProjectViz.lower(h, 'value') && window.LiveProjectViz.gap(h) ? `<small class="pj-fig__sub">${dateHtml(U.fieldHtml(window.LiveProjectViz.gap(h), { name: '读数说明', kind: viewer }))}</small>` : ''}${recent(it)}${phase ? `<small class="pj-fig__sub">${U.fieldHtml(phase, { name: '项目分档', kind: viewer })}</small>` : ''}${status.note ? `<small class="pj-fig__sub">${dateHtml(status.note)}</small>` : ''}${note ? `<small class="pj-fig__mark">${note}</small>` : ''}` };
    }), '没有在用的项目', false, undefined, groupTotals);
  }
  function shortText(value, { keepChangeWords = false, changeHref, ...options }) {
    const html = dateHtml(U.fieldHtml(value, options)), plain = dateWords(U.fieldText(value, options.kind));
    const full = keepChangeWords
      ? html.replace(/<[^>]+>|一次|讲解页|收工|补跑一轮/g, word => word.startsWith('<') ? word : `<span class="pj-change-word">${word}</span>`)
      : html;
    const first = plain.match(/^[^。！？\n]*[。！？]?/)?.[0] || plain;
    const preview = keepChangeWords ? first : [...first].slice(0, 80).join('');
    const link = text => changeHref ? `<a href="${esc(route(changeHref))}">${text}&nbsp;<span class="more__chev" aria-hidden="true">›</span></a>` : text;
    if (preview === plain) return link(full);
    return `<details class="pj-short" data-fold-anchor><summary><span>${link(esc(preview) + (preview.length < first.length ? '…' : ''))}</span><span class="more"><span class="disclosure-closed">展开全文</span><span class="disclosure-open">收起全文</span> <span class="more__chev" aria-hidden="true">›</span></span></summary><div class="row__sub">${full}</div></details>`;
  }
  function renderFrozen(items) {
    fill('frozen', items?.filter(it => it.name || it.label).map(it => {
      const status = U.status(it, { small: true }), phase = { daily: '日用', occasional: '偶用', archived: '冻结' }[it.phase] || it.phase_gap;
      const detail = [phase && !(frozenOnly && it.phase === 'archived') && U.fieldHtml(phase, { name: '项目分档', kind: viewer }), it.reason && shortText(it.reason, { name: '冻结原因', kind: viewer }), dateHtml(status.note)]
        .filter(Boolean).map(line => `<div class="pj-fig__sub">${line}</div>`).join('');
      // 冻结项目的详情页照样打得开（/live/project/?id=…）；后台名册没给链接时按编号接上
      const secret = secretName(it.name || it.label), href = secret ? '' : it.href || (it.id ? `/live/project/?id=${encodeURIComponent(it.id)}` : '');
      return { key: it.id, cls: 'pj-fig', href, secret,
        html: `<p class="row__main">${status.lamp}${name({ ...it, href })}</p>${detail}` };
    }), '没有冻结的项目');
  }
  const changesNote = document.createElement('p'); changesNote.className = 'row__sub'; changesNote.hidden = true; $('changes-footer').append(changesNote);
  const changeRow = it => ({ key: it.id, project: it.project, group: it.groupKey || it.project || it.id, groupLabel: it.name, projectInfo: it.projectInfo, secret: secretName(it.name, changeViewer),
    href: it.href || (it.project ? `/live/project/?id=${encodeURIComponent(it.project)}` : ''),
    cls: 'row row--flat pj-item pj-item--change',
    html: `<div class="row__text"><div class="row__sub">${keepRosterUnits(shortText((typeof it.text === 'string' ? display(it.text) : it.text) || (U.offline?.() ? '' : '这条变化缺说明'), { name: '这条项目变化', kind: changeViewer, keepChangeWords: true, place: 'label',
      changeHref: it.project && it.text && !secretName(it.name, changeViewer) && !secretName(it.text, changeViewer) ? `/live/project/?id=${encodeURIComponent(it.project)}#changes` : '' }))}${changeViewer === 'owner' && it.projectInfo?.visibility === 'owner'
        ? U.visitorRewrittenField(it, ['$', 'text'], '这条项目变化', changeViewer) : U.changeMark(it, changeViewer)}</div></div><span class="pj-at">${it.at ? stamp(it.at) : ''}</span>` });
  // 全部变化、成品两块标题右边一排“近 7 天｜近 30 天｜全部”，默认近 7 天（本人 11-24 20:34）；样子和智能体页工期、工作量、钩子那三排一样（index.html 的 .pj-tseg）。
  // 近 7 天照旧用变化接口和名册送来的那份；近 30 天、全部点了才读 projects/changes?range=、projects/artifacts?range=（翻页同样带 cursor）。
  // 回包里 range 和点的那档对得上才用；后台还没给就写“后台还没送来”，不拿近 7 天的数顶上。
  const RANGES = [['7d', '近 7 天'], ['30d', '近 30 天'], ['all', '全部']], rangeLabel = id => RANGES.find(r => r[0] === id)?.[1] || '';
  const rangeSeg = key => `<span class="tp-seg pj-tseg" role="group" aria-label="看哪一段">${RANGES.map(([id, label]) => `<button type="button" data-range-of="${key}" data-range="${id}" aria-pressed="${id === '7d'}">${label}</button>`).join('')}</span>`;
  const pick = { changes: '7d', artifacts: '7d' }, ranged = { changes: {}, artifacts: {} };
  const rangeWord = (key, range, reading) => { const what = `${range === 'all' ? '全部时间' : rangeLabel(range)}的${key === 'changes' ? '变化' : '成品'}`;
    return reading.state === 'loading' && !U.offline?.() ? U.waitLine(U.waitWord, what) : `${what} · ${missingReading(reading, reading.reason, reading.failed)}`; };
  // 切档等数时，上一份画好的照旧留在页上，标“加载中 · 下面先留着近 7 天的”；同一档重读写“正在刷新”（页面说明：切换立即标亮，加载旧行保留并标当前读数范围）
  const shown = { changes: null, artifacts: null };
  const waitingNote = (key, range, kept) => {
    const data = key === 'changes' ? kept.own?.data : kept.recent;
    const at = stamp(data?.source_at ?? data?.at);
    const label = kept.range !== range ? `${rangeLabel(kept.range)}的${key === 'changes' ? '变化' : '成品'}` : '';
    return [rangeWord(key, range, ranged[key][range] || { state: 'loading' }), [label, at && `${at} 的数`].filter(Boolean).map(esc).join(' · ')].filter(Boolean).join(' · ');
  };
  const partialGroup = d => d?.q === 'partial' || d?.q === 'unknown' || d?.partial?.includes?.('total');
  const incompleteGroup = d => partialGroup(d) || isStale(d);
  const groupPack = d => Array.isArray(d?.groups) ? { ...d, groups: d.groups.map(g => ({ ...g, paged: g.paged || !!g.next, incomplete: incompleteGroup(d) })) } : d;
  async function refillRange(key, range, old, first, current) {
    const { data, meta } = first, query = range === '7d' ? {} : { range };
    const read = (cursor, project) => window.Live.get(`projects/${key}`, { ...query, project, cursor, ...(project && key === 'changes' ? { view: 'groups' } : {}) });
    if (!Array.isArray(data.groups)) return Array.isArray(data.items) ? U.refillList(first, () => old.depth || old.items?.length || 0, async cursor => {
      const s = await window.Live.get(`projects/${key}`, { ...query, cursor }, undefined, true, changeAt(data));
      if ((s.data?.range ?? '7d') !== range || changeAt(s.data) !== changeAt(data)) return null;
      return range === 'all' ? { ...s, data: { ...s.data, groups: null } } : s;
    }, current) : data;
    const groups = await Promise.all(data.groups.map(g => U.refillList(
      { data: { at: data.at, source_at: data.source_at, ...g, paged: !!g.next }, meta },
      () => Math.min(old.restore ? Infinity : old.groups?.find(x => x.key === g.key)?.items.length || 0, STEP[key] + (reveals[key].get(g.key) || 0)),
      cursor => read(cursor, g.key), current)));
    return groups.every(Boolean) ? { ...data, groups } : null;
  }
  const groupLeft = (g, extra, reveal) => g.next || g.paged && !reveal || U.shouldFold(extra - reveal) ? extra - reveal : 0;
  function groupStep(key, group, extra, reveal) {
    const left = groupLeft(group, extra, reveal);
    const paged = group.next && left < MORE[key];
    const remaining = group.next && key === 'changes' && !group.incomplete ? left + group.total - group.items.length : left;
    const text = remaining ? `展开（还有 ${remaining} 条）` : group.next ? key === 'changes' ? '更多变化' : '更多成品' : '收起';
    const button = group.next || group.paged && extra > 0 || U.shouldFold(extra) ? `<button class="more pj-step" type="button" data-step-of="${key}" data-step="${esc(group.key)}"${paged ? ' data-page' : !left && !group.next ? ' data-open' : ''}>${text} <span class="more__chev">›</span></button>` : '';
    return button + (group.note ? `<p class="row__sub">${group.note}</p>` : '');
  }
  async function moreGroup(key, range, label, button) {
    const kind = viewer, resource = `projects/${key}`, query = range === '7d' ? {} : { range };
    const locate = () => {
      const data = range === '7d' ? (changeViewer === viewer ? changes : null) : ranged[key][range]?.data;
      return [data, data?.groups?.find(g => g.key === label)];
    };
    let [data, group] = locate();
    if (!group?.next || group.busy) return false;
    const pending = group;
    group.busy = true;
    U.waitBusy(button, true);
    try {
      for (const refreshed of [false, true]) {
        const cursor = group.next;
        const s = await window.Live.get(resource, { ...query, ...(key === 'changes' ? { view: 'groups' } : {}), project: label, cursor });
        if (kind !== viewer || locate()[1] !== group) return false;
        const d = s?.data, valid = !s?.readFailed && s?.meta?.status < 400 && s.meta.viewer?.kind === kind && Array.isArray(d?.items) && (d.key ?? label) === label;
        if (valid && changeAt(data) !== changeAt(d) && !refreshed) {
          await window.Live.get(resource, range === '7d' ? null : { range }, undefined, true);
          if (range !== '7d') await rangeReads[key]?.paint;
          [data, group] = locate();
          if (pick[key] !== range || kind !== viewer || !group?.next) return !!group && kind === viewer;
          continue;
        }
        if (valid && changeAt(data) === changeAt(d) && d.next !== cursor) {
          group.items = group.items.concat(d.items); group.total = d.total; group.next = d.next;
          group.incomplete = incompleteGroup(d);
          group.note = group.incomplete && d.gap ? dateHtml(U.fieldHtml(d.gap, { kind })) : '';
          return true;
        }
        group.note = `${missingReading({ ...s, nextAt: s?.readFailed ? s.nextAt : null }, U.fieldText(d?.gap, kind), true)} · 当前记录仍可查看。`;
        if (pick[key] === range) drawRange(key);
        return false;
      }
    } finally { pending.busy = false; U.waitBusy(button, false); }
  }
  // 非默认档只有正在看的那一份跟随本页重读；离开该档或只看冻结时停止。
  const rangeReads = {};
  function watchRange(key) {
    rangeReads[key]?.subscription.stop();
    delete rangeReads[key];
    const range = pick[key];
    if (frozenOnly || range === '7d') return;
    const reading = rangeReads[key] = {};
    ranged[key][range] ||= { state: 'loading' };
    reading.subscription = window.Live.watch(`projects/${key}`, { range }, { link(s) {
      if (!s.refreshParts && !s.readFailed && !s.meta.withdrawn && !s.meta.publicationRevoked && !s.publicPaused && !restrictedRead(s)) return;
      reading.paint = receiveRange(key, range, s, reading);
    } });
  }
  async function receiveRange(key, range, s, reading) {
    const prior = ranged[key][range], prev = prior?.state === 'ok' ? prior : prior?.prev;
    const restricted = restrictedRead(s), scope = U.listAudience(s.meta);
    const reset = restricted || s.meta.withdrawn || s.meta.publicationRevoked || s.publicPaused || s.viewer?.kind !== viewer;
    const failed = reset || s.readFailed || s.meta.status >= 400;
    // 全部的 90 天／200 条与全量总数按整张表算。每个项目还会随包带一小份独立预览，
    // 不能拿这些预览拼首批或补续页（同日同文的变化在全表只算一次）。
    let d = range === 'all' && Array.isArray(s.data?.items) ? { ...s.data, groups: null } : s.data;
    if (!failed && prior?.state === 'ok' && prev.first === s.data && prev.scope === scope) return;
    if (reset) { shown[key] = null; delete restoreDepth[key]; }
    const current = () => rangeReads[key] === reading && reading.sample === s;
    reading.sample = s;
    if (!failed && d?.range === range && !s.offline && s.meta.source !== 'fallback') {
      if (Object.hasOwn(restoreDepth, key)) {
        d = await refillRange(key, range, { restore: true, depth: restoreDepth[key] }, { data: d, meta: s.meta }, current) || d;
        if (current()) delete restoreDepth[key];
      } else if (prev?.scope === scope) d = await refillRange(key, range, { ...prev.data, items: prev.rows }, { data: d, meta: s.meta }, current);
    }
    if (!current()) return;
    const ok = !failed && d?.range === range && (Array.isArray(d.groups) || Array.isArray(d.items));
    ranged[key][range] = ok ? { state: 'ok', first: s.data, data: groupPack(d), rows: d.items, next: d.next ?? null, scope } :
      { state: 'missing', prev: reset ? null : prev, failed, offline: s.offline || s.hostOff, restricted, nextAt: s.readFailed && !restricted ? s.nextAt : null, reason: reset ? '' : U.fieldText(d?.gap, viewer) };
    if (ok && prev && changeAt(prev.data) !== changeAt(d)) s.refreshParts?.push({ changed: true });
    drawRange(key);
  }
  let lastOverview = null, changeInput;
  let overviewRead;
  function drawRange(key) { if (key === 'changes') renderChanges(); else drawProjectExtras(lastOverview); }
  const changesHeading = $('changes').querySelector('.part');
  const changesTitle = changesHeading.firstChild;
  changesHeading.insertAdjacentHTML('beforeend', rangeSeg('changes'));
  // 切时间档还在加载时，“加载中 · 下面先留着…”写在时间按钮下面、列表上面（和成品那块同一个位置），点了马上看得到
  const changesWaiting = document.createElement('p'); changesWaiting.className = 'pj-extra__note'; changesWaiting.hidden = true; $('changes').querySelector('.part').after(changesWaiting);
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-range-of]');
    if (!button) return;
    const key = button.dataset.rangeOf, range = button.dataset.range;
    for (const b of document.querySelectorAll(`[data-range-of="${key}"]`)) b.setAttribute('aria-pressed', String(b === button));
    if (pick[key] === range) return;
    delete restoreDepth[key];
    pick[key] = range;
    if (key === 'changes') { groupsShown = 0; reveals.changes.clear(); }   // 换了时间档，从头一批批露
    else { reveals.artifacts.clear(); reveals.artcards.clear(); }
    ranged[key] = {};
    watchRange(key);
    drawRange(key);
  });
  function changeProject(projects, g) {
    const info = { ...projects.get(g.project?.id || g.key) };
    for (const [key, value] of Object.entries(g.project || {}))
      if (value != null && value !== '') info[key] = value;
    return info;
  }
  function renderChanges() {
    const picked = pick.changes, mine = picked === '7d' ? changeViewer === viewer ? { data: changes, rows: changeRows, next } : { state: 'loading' } : ranged.changes[picked] || { state: 'loading' };
    const kept = !mine.restricted && ['loading', 'missing'].includes(mine.state) && (mine.prev ? { range: picked, own: mine.prev } : shown.changes?.viewer === viewer && shown.changes);
    const range = kept ? kept.range : picked, own = kept ? kept.own : mine;
    if (!kept && own.state !== 'loading' && own.state !== 'missing' && (own.rows || own.data?.groups)) shown.changes = { range, own, viewer };
    const roster = p.has('fixture') ? home?.items || [] : ['active', 'frozen'].flatMap(key => {
      const state = states.get(key);
      return state?.viewer?.kind === changeViewer ? state.data?.items || [] : [];
    });
    const projects = new Map(roster.map(it => [it.id, it]));
    if (range === 'all') for (const g of own.first?.groups || []) if (g.project) projects.set(g.key, changeProject(projects, g));
    const data = own.data;
    const groups = data?.groups && new Map(data.groups.map(g => [g.key, g]));
    const rows = groups ? data.groups.flatMap(g => {
      const projectInfo = changeProject(projects, g);
      return g.items.map(it => ({ ...it, projectInfo, project: projectInfo.id || g.key, name: projectInfo.name, href: projectInfo.href, groupKey: g.key }));
    }) : own.rows?.map(it => ({ ...it, projectInfo: projects.get(it.project) || { visitor_labels: { name: it.visitor_labels?.name } }, name: it.name || projects.get(it.project)?.name || '项目变化', href: it.href || projects.get(it.project)?.href }));
    const partial = data?.q === 'partial' || Array.isArray(data?.partial) && data.partial.includes('total');
    const gap = data?.gap && (partial || isStale(data)) ? dateHtml(U.fieldHtml(data.gap, { kind: changeViewer })) : '';
    const lastFull = !partial && (isStale(data) || U.offline?.()) && Number.isInteger(data?.total)
      && stamp(data?.source_at);
    changesTitle.textContent = partial && rows?.length ? '已读到的变化' : '全部变化';
    const hidden = data?.hidden;   // 两版同一套（本人禁令 11-24 14:16）：没列出的条数两版都写
    const quiet = range === 'all' && !incompleteGroup(data) && own.next != null ? '近 90 天没有实质变化，可加载更早的记录' : { '7d': '近 7 天没有实质变化', '30d': '近 30 天没有实质变化', all: '还没有记下实质变化' }[range];
    const incomplete = partial || data?.q === 'unknown' || isStale(data);
    changesReadEmpty = partial && !rows?.length && !hidden && !gap && !U.offline?.();
    if (['loading', 'missing'].includes(own.state)) fill('changes', [], rangeWord('changes', range, own), true);
    else if (changesReadEmpty) fill('changes', [], '');
    else fill('changes', rows?.filter(it => it.name).map(changeRow), hidden || gap ? '' : incomplete ? '项目变化' + U.againWord : quiet, false, groups);
    visibleChanges = data;
    updateCutoff('changes', visibleChanges);
    // 「全部」随时能翻页，卡内展开与向后续读互不影响。
    const groupsLeft = !$('changes-more').hidden && $('changes-more').getAttribute('aria-expanded') !== 'true';
    $('next').hidden = !!kept || !!groups || own.next == null || range !== 'all' && groupsLeft;
    pageLabel('changes', $('next'));
    // 近 30 天、全部的头一页和近 7 天一样从最新的排起：写清这一档一共几条、列了几条，看得出点了哪档（和成品那块“已列出 N 件，近 30 天共 M 件”一样）
    const listed = rows?.length || 0, total = groups ? data.groups.reduce((sum, g) => sum + g.total, 0) : data?.total;
    const count = !(groups || range === 'all' ? incomplete : partial) && range !== '7d' && own.state === 'ok' && Number.isInteger(total) && (range === 'all' || total > listed)
      ? `${range === 'all' ? '已加载' : '已列出'} ${listed} 条，${rangeLabel(range)}共 ${total.toLocaleString('zh-CN')} 条` : '';
    const waiting = kept ? waitingNote('changes', picked, kept) : '';
    changesWaiting.hidden = !waiting; U.html(changesWaiting, waiting);
    const note = [lastFull ? `这是 ${esc(lastFull)} 读全的那一批` : gap, hidden && `另有 ${esc(hidden)} 个${esc(data.hidden_what || '项目变化')}没列在这里`, count, own.pageGap].filter(Boolean).join(' · ');
    changesNote.hidden = !note; U.html(changesNote, note);
  }
  // 名册可留给切回时用，页顶提示和离线状态只看仍在订阅的栏目。
  const connections = new Map();
  function renderConnection(conn) {
    L.offline([...connections.values()].some(x => x.offline));
    const notice = [...connections].find(([name, x]) => x.offline || (!(name === 'home' && headerUpdating(x)) && !x.data && !x.warming && x.text && (x.text !== '没有记录' || conn?.stage !== 'retrying')));
    const connection = notice?.[1].offline ? notice[1].text.split(' · ')[0] : notice?.[1].text;
    const text = connection === U.againWord ? `这次没读到${({ active: '在用项目', frozen: '冻结项目', changes: '项目变化' })[notice[0]] || (frozenOnly ? '冻结项目页汇总' : '项目汇总')}` : '';
    U.list($('notices'), notice ? [{ key: notice[0], cls: 'notice glass', html: `<span>${restrictedRead(notice[1]) ? missingReading(notice[1]) : text ? missingReading(notice[1], text, true) : U.fieldHtml(connection, { name: '连接情况', kind: viewer })}</span>` }] : []);
  }
  function clearPublished(key, paused) {
    shown.changes = shown.artifacts = lastOverview = null;
    restoreDepth = {};
    if (paused || key === 'home') home = null;
    if (paused || key === 'changes') changes = changeRows = next = changeInput = visibleChanges = null;
    if (paused) { repaints.clear(); states.clear(); connections.clear(); }
    else repaints.delete(key);
    for (const name of Object.keys(ranged)) {
      if (!paused && key !== (name === 'artifacts' ? 'active' : 'changes')) continue;
      ranged[name] = {};
      if (rangeReads[name]) rangeReads[name].sample = null;
    }
  }
  function link(key, s) {
    const revoked = s.publicPaused || s.meta?.withdrawn || s.meta?.publicationRevoked;
    if (revoked) clearPublished(key, s.publicPaused);
    const rosterChanged = ['active', 'frozen'].includes(key) && states.get(key)?.data !== s.data;
    states.set(key, s);
    if (s.data || revoked || ['none', 'gone'].includes(s.phase)) renderHead();
    const header = states.get('home');
    if (key === 'home' || key !== 'changes' && header?.viewer?.kind === viewer)
      bar?.set({ ...header, conn: s.conn, cutoffAt: header.shownAt });
    if (key === 'home' || key === 'active') updateCutoff('active', states.get('active')?.data);
    else updateCutoff(key, key === 'changes' ? visibleChanges : s.data);
    if (rosterChanged && (changeRows?.length || changes?.groups || shown.changes)) renderChanges();
    if (disconnected !== undefined && disconnected !== s.offline) for (const draw of repaints.values()) draw();
    disconnected = s.offline;
    connections.set(key, s);
    renderConnection(s.conn);
    if (revoked || !s.data && ['none', 'gone'].includes(s.phase)) {
      if (key === 'home' || key === 'active') renderOverview(revoked ? null : states.get('active')?.data || home);
      if (key === 'changes') { changes = changeRows = next = null; renderChanges(); }
      if (key === 'active') renderActive(null);
      else if (key === 'frozen') renderFrozen(null);
    }
    const fallback = s.fallbackNote || s.meta?.fallbackNote || '';
    const fallbackNote = /^数据截止\s/.test(fallback) && (key === 'home' ? s.shownAt : s.data?.at) ? '' : fallback;
    U.blockNote(key === 'home' ? hero.querySelector('.card__body') : $(key), { fallbackNote: key === 'home' && fallbackNote ? `页头 · ${fallbackNote}` : fallbackNote });
  }
  // 近 30 天项目活跃：左右两半所有项目一次列全，不折（本人 11-26 19:38 选“全列不折”：要不要展开是审美，这张图本来就好看）。
  // 热图本身是共用的 live-project-viz.js，不动它；时间轴、图例和点格子照旧。
  let activityView;
  function renderActivity(data, roster) {
    // 项目行和上面画册卡同一个顺序：最近一次改动在前（主持 11-26 10:3x 定，照同页已有顺序）
    const changedAt = new Map((roster || []).map(it => [it.id, Date.parse(it.changed?.at) || 0]));
    const host = $('activity-chart'), rows = (data?.items || []).map((r, i) => [r, i]).sort(([a, i], [b, j]) => (changedAt.get(b.id) ?? -1) - (changedAt.get(a.id) ?? -1) || i - j).map(([r]) => r);
    // 名册补画插画或只换汇总时刻时，图里每个读数都没变就保留原格和选择。
    const view = data && JSON.stringify([viewer, U.offline?.(), data.days, rows, data.hidden, data.hidden_what]);
    if (view && activityView === view) return;
    activityView = view;
    if (!data || rows.length < 2 || U.offline?.() && !rows.some(r => r.commits?.some(Number.isFinite))) {
      window.LiveProjectViz.heatmap(host, data, viewer, route); labelActivityGap(host); return;
    }
    const days = data.days || [], first = days.findIndex((_, i) => rows.some(r => Number.isFinite(r.commits?.[i]))), start = first < 0 ? days.length : first;
    host.innerHTML = '<div class="pj-heat-halves"><div></div><div></div></div><div class="pj-heat-footer"></div>';
    // 左半是排在前面的一半，右半接着往下排
    const halves = [...host.firstElementChild.children], midpoint = Math.ceil(rows.length / 2);
    halves.forEach((half, i) => window.LiveProjectViz.heatmap(half, { ...data, days: days.slice(start), items: (i ? rows.slice(midpoint) : rows.slice(0, midpoint)).map(r => ({ ...r, commits: r.commits?.slice(start) })) }, viewer, route, { aligned: true }));
    const footer = host.lastElementChild;
    footer.append(...[...halves[0].children].slice(1));
    labelActivityGap(host);
    [...halves[1].children].slice(1).forEach(el => el.remove());
    // 两半各自管点格子（heatmap 里已接好）；整块只留一格选中：点了这半的格子，另一半选着的那格取消。
    // 原来在整块上再接一遍 bindHeat，点右半的格子时左半同一位置会多冒一个读数小条。
    halves.forEach((half, i) => half.addEventListener('click', e => { if (e.isTrusted && e.target.closest('button.pj-heat-cell')) halves[1 - i].querySelector('button.pj-heat-cell.is-picked')?.click(); }));
  }
  function labelActivityGap(host) {
    const level = cell => cell.classList.contains('is-unknown') ? 'gap' : cell.style.getPropertyValue('--heat');
    const shown = new Set([...host.querySelectorAll('button.pj-heat-cell')].map(level));
    for (const cell of host.querySelectorAll('.pj-heat-legend i')) {
      if (!shown.has(level(cell))) cell.parentElement.remove();
      else if (level(cell) === 'gap') cell.nextSibling.nodeValue = '没记到';
    }
  }
  function renderOverview(d) {
    if (frozenOnly) return;
    lastOverview = d; drawProjectExtras(d);
    const activity = $('activity-chart'), offline = U.offline?.();
    $('activity').querySelector('.part').hidden = false;
    if (!offline && !d?.activity) { activityView = null; U.html(activity, `<p class="pj-note">近 30 天项目活跃统计 · ${U.waitMissingHtml(overviewRead?.nextAt, '', overviewRead?.readFailed)}</p>`); }
    else { delete activity._html; renderActivity(d?.activity, d?.items); }

  }
  // 下面两块（本地还没推的改动、成品）和上面画册一套：大标题加绿条，白卡、深色正文，配项目小图。
  const secretName = (field, kind = viewer) => kind === 'public' && !!field && typeof field === 'object' && !!(field.hidden || field.hidden_block || field.visibility === 'owner' || field.public === 'owner' || field.visibility === 'pending' || field.rewrite === 'pending');
  // 项目小图：名字不公开的放通用的那张画，认不出是哪个项目（M1007，和画册卡同一张）；外观表没到先铺占位色。
  function miniPic(id, nameField, kind = viewer) {
    const secret = !id || secretName(nameField, kind), look = window.LiveProjectLook?.of(secret ? '' : id, looks);
    const ready = looksReady && look, bg = ready ? `linear-gradient(135deg,${look.glow[0]},${look.glow[1]})` : 'linear-gradient(135deg,#f1ece2,#ebe8f0)';
    return `<span class="pj-mini__pic" style="background:${bg}" aria-hidden="true">${ready ? lazyImg(look.thumb, 160) : ''}</span>`;
  }
  function drawProjectExtras(d) {
    const field = v => dateHtml(U.fieldHtml(v, { kind: viewer }));
    const section = (id, title, rows, note = '', rest = []) => {
      let box = $(id);
      if (!rows.length && !note) {
        if (box) { box.hidden = true; for (const list of box.querySelectorAll('ul')) U.list(list, []); U.html(box.querySelector('[data-extra-note]'), ''); }
        return;
      }
      if (!box) {
        box = document.createElement('section'); box.id = id; box.className = `pj-sec pj-extra pj-extra--${id}`;
        box.innerHTML = '<p class="part"><span></span></p><p class="pj-extra__note" data-extra-note></p><ul class="pj-extra__list"></ul><details class="pj-extra__more"><summary class="live-disclosure"><span class="disclosure-closed"></span><span class="disclosure-open">收起</span><span class="disclosure-chev">›</span></summary><ul class="pj-extra__list" data-extra-rest></ul></details>';
        if (id === 'recent-artifacts') {
          box.querySelector('.part').insertAdjacentHTML('beforeend', rangeSeg('artifacts'));
          for (const b of box.querySelectorAll('[data-range-of]')) b.setAttribute('aria-pressed', String(b.dataset.range === pick.artifacts));
          // 近 30 天、全部一页读不完时接着翻（和全部变化的“更多变化 ›”一样）
          box.insertAdjacentHTML('beforeend', '<button class="more pj-extra__next" id="artifacts-next" type="button" hidden>更多成品 ›</button>');
          box.querySelector('#artifacts-next').addEventListener('click', e => moreRange('artifacts', e.currentTarget));
        }
        // 顺序：近 30 天项目活跃 → 全部变化 → 本地还没推的改动 → 成品（本人 11-24 20:34，汇报页选 A）
        (id === 'recent-artifacts' && $('unpushed') || $('changes')).after(box);
      }
      box.hidden = frozenOnly; box.querySelector('.part > span').textContent = title;
      U.list(box.querySelector('ul'), rows); U.html(box.querySelector('[data-extra-note]'), note);
      const more = box.querySelector('.pj-extra__more');
      more.hidden = !rest.length; more.querySelector('.disclosure-closed').textContent = `再看 ${rest.length} 个项目`;
      U.list(box.querySelector('[data-extra-rest]'), rest);
      // 最近成品：卡按顺序放进最矮的一栏，“再看几个项目”展开后接着排（M487，共用 LivePack）
      if (id === 'recent-artifacts') (box.pack ||= window.LivePack.create([...box.querySelectorAll('.pj-extra__list')], { min: 330, gap: 24 })).fit();
      watchBands(box);
    };
    const range = pick.artifacts, own = ranged.artifacts[range] || { state: 'loading' };
    // 名册到了却没带成品这一块：写“成品暂时读不到”，不整块消失（页面说明第 12 条）
    const asRecent = (r, o) => r === '7d' ? d?.recent_artifacts || (d && !U.offline?.() ? { state: 'unread' } : undefined) : o.state === 'ok' ? { ...o.data, items: o.rows, next: o.next, page_gap: o.pageGap } : o;
    const kept = range !== '7d' && !own.restricted && ['loading', 'missing'].includes(own.state) && (own.prev ? { range, recent: asRecent(range, own.prev) } : shown.artifacts?.viewer === viewer && shown.artifacts);
    let recent = kept ? { ...kept.recent, range: kept.range, waiting: waitingNote('artifacts', range, kept) } : asRecent(range, own);
    if (!kept && recent && !recent.state) shown.artifacts = { range, recent, viewer };
    drawUnpushed(d?.unpushed, section, field, d?.items); drawRecentArtifacts(recent && { range, ...recent }, section, field, viewer, d?.items);
  }
  const pageWord = key => pick[key] === 'all' ? '加载更早 ›' : key === 'changes' ? '更多变化 ›' : '更多成品 ›';
  function pageLabel(key, button) {
    if (!button.disabled) button.textContent = pageWord(key);
  }
  async function moreRange(key, button) {
    const range = pick[key], reading = rangeReads[key], kind = viewer, resource = `projects/${key}`;
    const current = () => rangeReads[key] === reading && pick[key] === range && viewer === kind;
    if (!reading || ranged[key][range]?.next == null) return;  // "0" 也是有效游标。
    U.waitBusy(button, true);
    try {
      for (const refreshed of [false, true]) {
        const start = ranged[key][range], cursor = start?.next;
        if (cursor == null) return;
        const s = await window.Live.get(resource, { range, cursor }, undefined, true, changeAt(start.data)), d = s.data;
        await reading.paint;
        if (!current()) return;
        const own = ranged[key][range];
        if (own?.next == null) return;
        const valid = !s.readFailed && s.meta?.status < 400 && s.meta.viewer?.kind === kind &&
          Array.isArray(d?.items) && d.range === range;
        // 后台换批时，先用新首批补齐已展开的深度，再按新游标续读，不能跨批拼接。
        if (valid && !refreshed && (changeAt(own.data) !== changeAt(d) || own.next !== cursor)) {
          if (own === start) {
            await window.Live.get(resource, { range }, undefined, true);
            await reading.paint;
          }
          if (!current()) return;
          continue;
        }
        if (valid && own.next === cursor && changeAt(own.data) === changeAt(d) && d.next !== cursor) {
          own.rows = own.rows.concat(d.items);
          own.next = d.next;
          own.pageGap = '';
          if (key === 'changes') groupsShown += GROUPS.more;
          else reveals.artcards.set('', (reveals.artcards.get('') || 0) + MORE.artcards);
        } else own.pageGap = `${missingReading({ ...s, nextAt: s.readFailed ? s.nextAt : null }, U.fieldText(d?.gap, viewer), true)} · 当前记录仍可查看。`;
        U.anchor(() => drawRange(key));
        return;
      }
    } finally { U.waitBusy(button, false, pageWord(key)); }
  }
  function drawUnpushed(unpushed, section, field, roster) {
    // 有没推提交的排前面；零值不写，只写有的。
    const items = (unpushed?.items || []).filter(it => it.commits > 0 || it.files > 0)
      .sort((a, b) => (b.commits > 0) - (a.commits > 0) || (b.commits || 0) - (a.commits || 0) || (b.files || 0) - (a.files || 0));
    const rows = items.map(it => {
      const seconds = it.age_seconds, mins = Math.floor(seconds / 60), remainder = seconds % 60;
      const age = Number.isInteger(seconds) && seconds >= 0 && (mins < 60 && remainder ? [mins && `${mins} 分`, `${remainder} 秒`].filter(Boolean).join(' ') : U.minutes(Math.round(seconds / 60)));
      const words = [it.files > 0 && `${it.files} 个文件没提交`, age && `已放 ${age}`, it.local_only === true && `按${U.you(viewer)}的要求只留本地`, it.note && !/^按(?:你|本人)说的只留本地$/.test(it.note) && field(it.note)].filter(Boolean);
      const lead = it.commits > 0 ? `<p class="pj-mini__big"><span class="live-unit"><b>${esc(it.commits)}</b> 个</span>提交没推</p>` : '';
      const detail = words.map((word, index) => `<span>${index ? '·&nbsp;' : ''}${keepRosterUnits(word)}</span>`).join(' ');
      const tag = projectTag(roster?.find(row => it.id && row.id === it.id) || it);
      return { key: it.id, cls: 'pj-mini', html: `${miniPic(it.id, it.name)}<div class="pj-mini__text"><p class="pj-mini__name">${field(it.name)}${tag ? ` ${tag}` : ''}</p>${lead}${words.length ? `<p class="pj-mini__sub">${detail}</p>` : ''}</div>` };
    });
    // 多了才分批，每次多露八张，四列时正好两排。
    const UNITS = 8, total = items.length;
    const fold = U.shouldFold(total - UNITS);
    const shown = fold ? Number($('unpushed')?.dataset.shown) || restoreUnpushed || UNITS : UNITS;
    const cut = U.shouldFold(total - shown) ? shown : total;
    // 读不到和真没有分开（页面说明第 12 条）：名册到了、这一块没给或标了读不到，又一项改动都没读到，就写“本地改动暂时读不到”和后台给的原因；真没有改动不留空卡
    const unread = !items.length && (!unpushed || unpushed.q === 'unknown' || unpushed.q === 'error' || isStale(unpushed) || !Array.isArray(unpushed.items)) && !U.offline?.();
    const note = unread ? [U.waitMissingHtml(overviewRead?.nextAt, U.fieldText(unpushed?.gap, viewer), unpushed?.q === 'error' || overviewRead?.readFailed), unpushed?.at && `上次读到 ${stamp(unpushed.at)}`].filter(Boolean).join(' · ')
      : unpushed?.items?.length ? [unpushed.at && `数据截至 ${stamp(unpushed.at)}`, unpushed.gap && field(unpushed.gap)].filter(Boolean).join(' · ') : '';
    section('unpushed', '本地还没推的改动', rows.slice(0, Math.max(cut, 1)), note);
    const box = $('unpushed');
    if (!box) return;
    restoreUnpushed = null;
    box.dataset.shown = fold ? shown : UNITS;
    let more = box.querySelector(':scope > .pj-unpushed-more');
    if (!fold) { more?.remove(); return; }
    if (!more) {
      more = document.createElement('button'); more.type = 'button'; more.className = 'more pj-unpushed-more';
      more.addEventListener('click', () => {
        const close = more.getAttribute('aria-expanded') === 'true';
        const paint = () => { box.dataset.shown = close ? UNITS : Number(box.dataset.shown) + UNITS; box.redrawUnpushed(); };
        if (close) U.anchorFold(more, paint);
        else paint();
      });
    }
    box.redrawUnpushed = () => drawUnpushed(unpushed, section, field, roster);
    box.querySelector(':scope > .pj-extra__list').after(more);
    const left = items.length - Math.max(cut, 1);
    more.setAttribute('aria-expanded', String(!left));
    U.html(more, `${left ? `展开（还有 ${left} 个项目）` : '收起'} <span class="more__chev">›</span>`);
  }
  function drawRecentArtifacts(recent, section, field, audience = 'public', roster = []) {
    const concealed = v => v?.visibility === 'pending' || v?.rewrite === 'pending' || audience === 'public' && (v?.hidden || v?.hidden_block || v?.visibility === 'owner' || v?.public === 'owner');
    // 按项目一张卡；同一项目里标题和说明都一样的几件合成一行写“×N”，每件的时刻各是一个按钮，去向和原来一样。不公开的成品单独一张、不带项目和图。
    const byProject = recent?.range === '7d' ? null : recent?.groups, groups = new Map();
    const entries = byProject ? byProject.flatMap(g => g.items.map(it => [it, g])) : (recent?.items || []).map(it => [it]);
    entries.forEach(([it, packet], index) => {
      const fields = [it, it.recent_title, it.title];
      if (audience === 'owner') fields.push(it.project, it.project?.name);
      // 整件藏起来（content_locked 或整件标了不公开）才归进“不公开的成品”；只藏了标题的照常列，说明和打开链接都给，标题处写清藏了名称。
      const hidden = fields.some(concealed);
      const secret = packet ? packet.key === '_private' : it.title === '一样私事成品' || concealed(it) || audience === 'owner' && hidden || audience === 'public' && it.content_locked;
      const gkey = packet?.key || (secret ? 'private' : `p:${it.project?.id || (typeof it.project?.name === 'string' ? it.project.name : index)}`);
      if (!groups.has(gkey)) groups.set(gkey, { key: gkey, secret, project: secret ? null : packet ? packet.project : it.project, rows: [], packet });
      const group = groups.get(gkey);
      let title, sub = '', item = { ...it, id: `recent-artifact-${it.project?.id || ''}-${index}` }, open = null;
      if (secret) {
        title = audience === 'public' ? '仅本人可见' : esc(['一样私事成品', !hidden && stamp(it.at).split(' ')[0]].filter(Boolean).join(' · '));
        item = { id: `recent-artifact-hidden-${index}` };
      } else {
        const project = it.project?.name, raw = it.recent_title || '已登记的成品';
        const duration = text => text.replace(/(\d+\.\d+)\s*秒/g, (_, n) => Number(n) < 1 ? '不到 1 秒' : Math.round(n) + ' 秒');
        const prefix = typeof project === 'string' ? `${project} · ` : '';
        const label = typeof raw === 'string' && prefix && raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
        const privateTitle = audience === 'public' && [it.recent_title, it.title].some(v => concealed(v) ||
          typeof v === 'string' && /(?:仅本人可见|可信设备可见)$/.test(v));
        const film = !privateTitle && typeof label === 'string' && /^成片摘要 · (.+?) · (\d+(?:\.\d+)?) 秒 · (.+)$/.exec(label);
        title = privateTitle ? '成品名称仅本人可见' : film ? field(`${film[1]} · 成片摘要`) : duration(field(label));
        const publicLink = audience === 'public' && typeof it.open === 'string' && !it.web_open ? { href: it.open, label: '打开成品' } : it.web_open;
        const opening = U.artifactOpenNote(it, audience), openNote = opening.line;
        if (audience === 'owner' || !opening.hidden) open = U.artifactAction({ ...it, web_open: publicLink }, audience, route);
        const pairedOnly = audience === 'public' && it.open?.guard === 'owner' && typeof open?.href !== 'string' && !openNote;
        const detail = pairedOnly && typeof it.recent_detail === 'string'
          ? it.recent_detail.replace(/^点开可查看/, '仅本人可在已配对设备上查看') : it.recent_detail;
        sub = detail ? U.labeledHtml(it, 'recent_detail', '这份成品的说明', audience, keepRosterUnits(duration(field(detail)))) : '';   // 没写说明就不写这一行，不再补兜底句
        if (film) {
          const seconds = Math.round(Number(film[2])), minutes = Math.floor(seconds / 60);
          const length = seconds ? `${minutes ? minutes + ' 分 ' : ''}${seconds % 60} 秒` : '不到 1 秒';
          sub = [keepRosterUnits(field(`${length} · ${film[3]}`)), sub].filter(Boolean).join(' · ');
        }
        if (openNote) item.openNote = openNote;
        if (audience === 'owner') {
          // 整条访客看不到的成品只在名称旁挂一个“访客看不到”，“在电脑上打开”旁不再重复挂（LOOKS1126 ②，全站同一个口径）
          const whole = U.visitorWholeHidden(it, ['$']);
          const ownerNote = whole ? '' : U.artifactOpenTag(it, audience, opening);
          if (ownerNote) item = { ...item, ownerNote };
          const renamed = typeof it.public_title === 'string' && it.public_title.trim() && it.public_title.trim() !== U.fieldText(raw, audience).trim();
          // 整条只给本人的成品（visibility: 'owner'，或后台标了整块 hidden）：名称后挂“访客看不到”，点开写访客版看不到这份成品的标题和内容
          const wholeTag = whole ? U.visitorHiddenMark(it, '这份成品', audience, { keys: ['$'] }) : '';
          const nameTag = wholeTag || U.visitorLabel(it, ['$', 'title', 'recent_title'], '这份成品的名称', audience, '名称') || (renamed ? U.visitorRewrittenTag('这份成品的名称', '', audience, '名称对外改写') : '');
          if (nameTag) item = { ...item, nameTag };
        }
        if (audience !== 'owner') {
          // M930：访客版只挂“对外换了说法”（后台在访客回包里标了 rewritten 才有）
          const openTag = U.artifactOpenTag(it, audience, opening), nameTag = U.visitorLabel(it, ['$', 'title', 'recent_title'], '这份成品的名称', audience, '名称');
          if (openTag) item = { ...item, ownerNote: openTag };
          if (nameTag) item = { ...item, nameTag };
        }
      }
      const sig = secret && audience === 'public' ? item.id : `${title}\u0000${item.nameTag || ''}\u0000${sub}`;
      let row = group.rows.find(r => r.sig === sig);
      if (!row) group.rows.push(row = { sig, title, tag: item.nameTag || '', sub, members: [] });
      row.members.push({ item, open, at: it.at });
    });
    const openAction = (item, action) => audience === 'public' && typeof action.href === 'string'
      ? `<a class="btn btn--sm" href="${esc(action.href)}"${/^https?:/i.test(action.href) ? ' target="_blank" rel="noopener"' : ''} data-mo-press>${esc(action.label)}</a>`
      : U.actions(item, [action]);
    // quiet：整张卡（这个项目）访客看不到时，卡头项目名旁已挂一个“访客看不到”，卡里各行的名称旁、“在电脑上打开”旁一个签都不再挂
    const rowHtml = (r, quiet = false) => {
      const one = r.members.length === 1, m = r.members[0], when = x => x.at ? stamp(x.at) : '', note = x => quiet ? '' : x.item.ownerNote || '';
      const title = U.visitorPrivateText(r.title, audience, '这份成品的名称') || r.title + (quiet ? '' : r.tag);
      if (one) {
        const date = `<span class="pj-at">${esc(when(m))}</span>`;
        return `<li class="pj-art__row"><div class="pj-art__text"><p class="pj-art__title">${title}</p>${date}${r.sub ? `<p class="pj-art__sub">${r.sub}</p>` : ''}${m.item.openNote ? `<p class="pj-art__sub">${keepRosterUnits(esc(m.item.openNote))}</p>` : ''}${m.open ? `<div class="acts">${openAction(m.item, m.open)}${note(m)}</div>` : note(m) ? `<div class="acts">${note(m)}</div>` : ''}</div></li>`;
      }
      const caption = r.members.find(x => x.open)?.open.label;
      // 本人版的“访客看不到”签跟着自己的日期，成组不拆行；整组每份都挂同一个签时，只在组名旁挂一个
      const groupNote = r.members.every(x => note(x) && note(x) === note(m)) ? note(m) : '';
      const times = r.members.map(x => `<span class="pj-art__time">${x.open ? openAction(x.item, { ...x.open, label: when(x) || x.open.label }) + (groupNote ? '' : note(x)) + (x.item.openNote ? `<span class="pj-at">${keepRosterUnits(esc(x.item.openNote))}</span>` : '') : `<span class="pj-at">${keepRosterUnits(esc([when(x), x.item.openNote].filter(Boolean).join(' · ')))}</span>`}</span>`).join('');
      return `<li class="pj-art__row is-many"><div class="pj-art__text"><p class="pj-art__title">${title} <span class="pj-art__count">×${r.members.length}</span>${groupNote}</p>${r.sub ? `<p class="pj-art__sub">${r.sub}</p>` : ''}<div class="acts pj-art__times">${typeof caption === 'string' ? `<span class="pj-art__caption">${esc(caption)}</span>` : ''}${times}</div></div></li>`;
    };
    const SHOW = 3;
    const cards = [...groups.values()].map(g => {
      const p = g.project, name = g.secret ? '不公开的成品' : field(p?.name || '项目');
      // 本人版：整项不给访客看的项目（名册里标 visitor_labels.name=hidden 或 visibility: 'owner'），卡头项目名后挂“访客看不到”；成品行里的项目只带 id 和名字，标记到名册里找
      const listed = audience === 'owner' && !g.secret && p?.id ? [...(Array.isArray(roster) ? roster : []), ...['active', 'frozen'].flatMap(key => states.get(key)?.data?.items || [])].find(r => r?.id === p.id) || p : null;
      const headTag = listed ? projectTag(listed, audience) : '';
      const quiet = !!listed && U.visitorWholeHidden(listed, '$');
      const head = (g.secret ? `<span class="row__title">${name}</span>` : p?.href ? `<a class="row__title" href="${esc(route(p.href))}">${name} <span class="more__chev">›</span></a>` : `<span class="row__title">${name}</span>`) + (headTag ? ` ${headTag}` : '');
      // 卡里先 3 行，“展开（还有 N 条）”一次再露 5 行，露到底变“收起”（R97、R147；长列表表第 112 项）
      const extra = Math.max(0, g.rows.length - SHOW), reveal = Math.min(extra, reveals.artifacts.get(g.key) || 0);
      const left = g.packet ? groupLeft(g.packet, extra, reveal) : U.shouldFold(extra - reveal) ? extra - reveal : 0, open = extra - left;
      const step = g.packet ? groupStep('artifacts', g.packet, extra, reveal) : U.shouldFold(extra) ? `<button class="more pj-step" type="button" data-step-of="artifacts" data-step="${esc(g.key)}"${left ? '' : ' data-open'}>${left ? `展开（还有 ${left} 条）` : '收起'} <span class="more__chev">›</span></button>` : '';
      const header = g.secret && audience === 'public' ? '' : `<div class="pj-art__head">${g.secret ? miniPic('', null) : miniPic(p?.id, p?.name)}${head}</div>`;
      return { key: g.key, cls: 'pj-art', html: `${header}<ul class="pj-art__rows">${g.rows.slice(0, SHOW + open).map(r => rowHtml(r, quiet)).join('')}</ul>${step}` };
    });
    const range = recent?.range || '7d', count = range === '7d' ? recent?.count_7d : recent?.count;
    const read = entries.length, next = byProject ? byProject.some(g => g.next != null) : recent?.next != null;
    const incomplete = byProject || range === 'all' ? incompleteGroup(recent) : partialGroup(recent);
    // 还能往下翻的不算“未读到”；翻完了还比登记的少才写
    const missing = !next && !incomplete && Number.isInteger(count) && count > read
      ? `${rangeLabel(range)}登记 ${count} 件，还有至少 ${count - read} 件未读到`
      : '';
    // 已确认没有时仍保留成品入口和时间档，清单没读齐时不能据此报零。
    const quiet = !read && next && !incomplete && range === 'all' ? '近 90 天没有登记成品，可加载更早的记录' : !read && !recent?.hidden && !missing && !incomplete && (range !== '7d' || count === 0 || recent?.total > 0)
      ? range === 'all' ? '还没有登记过成品' : `${rangeLabel(range)}没有新登记的成品` : '';
    const exact = !next && !incomplete && read > 0 && count === read && recent.at;
    const gap = !read && !next && !recent?.hidden && partialGroup(recent)
      ? missingReading(range === '7d' ? overviewRead : recent, U.fieldText(recent.gap, audience) || '有项目的成品清单没读到')
      : incomplete && ['只列已读到的成品', recent.gap && field(recent.gap)].filter(Boolean).join(' · ');
    const note = recent?.state === 'unread' ? '成品列表 · ' + missingReading(overviewRead) : ['loading', 'missing'].includes(recent?.state) ? rangeWord('artifacts', range, recent) : read || next || recent?.hidden || missing || quiet || incomplete ? [
      recent.waiting, recent.at && `成品数据截至 ${stamp(recent.at)}`, missing || gap, quiet,
      // 近 30 天、全部一页没列完：写清列了几件、这一档一共几件，下面“更多成品 ›”接着翻
      next && !incomplete && Number.isInteger(count) && `${range === 'all' ? '已加载' : '已列出'} ${read} 件，${rangeLabel(range)}共 ${count} 件`,
      exact && `${rangeLabel(range)}共 ${count} 件`, recent.page_gap,
    ].filter(Boolean).join(' · ') : '';
    const cut = CARDS + (reveals.artcards.get('') || 0);
    const cardsLeft = U.shouldFold(cards.length - cut) ? cards.length - cut : 0, cardsShown = cards.length - cardsLeft;
    section('recent-artifacts', '成品', cards.slice(0, cardsShown), note, []);
    const box = $('recent-artifacts');
    if (box) {
      // 项目卡先 9 张，展开一次再露 6 张，露到底变“收起”。
      let more = box.querySelector(':scope > .pj-art-more');
      if (!U.shouldFold(cards.length - CARDS)) more?.remove();
      else {
        if (!more) { more = document.createElement('button'); more.type = 'button'; more.className = 'more pj-step pj-art-more'; more.dataset.stepOf = 'artcards'; more.dataset.step = ''; box.querySelector(':scope > .pj-extra__list').after(more); }
        more.toggleAttribute('data-open', !cardsLeft);
        U.html(more, `${cardsLeft ? `展开（还有 ${cardsLeft} 个项目）` : '收起'} <span class="more__chev">›</span>`);
      }
    }
    if ($('artifacts-next')) {
      $('artifacts-next').hidden = !!recent?.waiting || !!byProject || recent?.next == null || range !== 'all' && cardsLeft > 0;
      pageLabel('artifacts', $('artifacts-next'));
    }
  }
  const acceptViewer = meta => {
    const kind = meta.viewer?.kind || 'public';
    if (firstViewer) {
      firstViewer = false;
      if (saved?.viewer === kind && !meta.withdrawn && !meta.publicationRevoked) {
        viewer = kind;
        groupsShown = saved.groupsShown;
        restoreDepth = { ...saved.depth };
        restoreUnpushed = saved.unpushed;
        for (const key of Object.keys(reveals)) reveals[key] = new Map(saved.reveals[key]);
        Object.assign(pick, saved.pick);
        for (const b of document.querySelectorAll('[data-range-of]')) b.setAttribute('aria-pressed', String(b.dataset.range === pick[b.dataset.rangeOf]));
        for (const key of Object.keys(pick)) watchRange(key);
      }
    }
    if (kind === viewer) return;
    restoreDepth = {};
    viewer = kind;
    lastOverview = null;
    for (const key of Object.keys(ranged)) {
      ranged[key] = {}; shown[key] = null;
      if (pick[key] !== '7d') { pick[key] = '7d'; watchRange(key); drawRange(key); }
    }
    for (const b of document.querySelectorAll('[data-range-of]')) b.setAttribute('aria-pressed', String(b.dataset.range === '7d'));
  };
  window.LiveHeader.watch(null, {
    phase: s => phase('home', s),
    data: remember('home', (d, meta) => {
      acceptViewer(meta); homeViewer = viewer; home = d?.projects; if (p.has('fixture')) { overviewRead = meta; renderOverview(home); } renderHead();
      if (changeRows?.length || changes?.groups || shown.changes) renderChanges();  // 变化先到时，等名册补齐组头
      const published = d?.published ? `网站上次发布 ${stamp(d.published)}` : '';
      const site = home?.site_project_id || 'wly0829.cn';
      U.html($('published'), published
        ? `<a class="head__tail--link" href="${esc(route(`/live/project/?id=${encodeURIComponent(site)}#website-status`))}">${U.withChevron(esc(published))}</a>`
        : esc(published));
      if (d) homeRead.done();
      if (p.has('fixture') && !frozenOnly) {
        update('active', () => renderActive(home)); if (d) reads.active.done();
      }
    }), link: s => link('home', s),
  });
  const activeRoster = { phase: s => phase('active', s), data: remember('active', (d, meta) => { acceptViewer(meta); overviewRead = meta;
    renderHead(); renderOverview(d); update('active', () => renderActive(d));
    if (d) reads.active.done();
  }), link: s => link('active', s) };
  window.Live.watch('projects', { state: 'frozen' }, { phase: s => phase('frozen', s), data: remember('frozen', (d, meta) => { acceptViewer(meta); update('frozen', () => renderFrozen(d?.items)); if (d) reads.frozen.done(); }), link: s => link('frozen', s) });
  const changeAt = d => d?.source_at || d?.at;
  const rosterChanges = { phase: s => phase('changes', s), data: remember('changes', async (d, meta) => {
    if (changeInput === meta) { renderChanges(); return; }
    const prev = changeInput; changeInput = meta;
    if (!d) { changes = changeRows = next = shown.changes = null; renderChanges(); return; }
    acceptViewer(meta);
    if (pick.changes === '7d' && Object.hasOwn(restoreDepth, 'changes') && meta.source !== 'fallback') {
      d = await refillRange('changes', '7d', { restore: true, depth: restoreDepth.changes }, { data: d, meta }, () => changeInput === meta) || d;
      if (changeInput !== meta) return;
      delete restoreDepth.changes;
    }
    const fresh = changes && (changeAt(d) !== changeAt(changes) || prev?.rev !== meta.rev), same = U.listAudience(meta) === U.listAudience(prev);
    if (changes && same && fresh) d = await refillRange('changes', '7d', { ...changes, items: changeRows }, { data: d, meta }, () => changeInput === meta);
    if (!d || changeInput !== meta) return;
    update('changes', () => {
      const kind = meta.viewer?.kind || 'public';
      if (d.items == null || !same || kind !== changeViewer || !changeAt(d) || fresh || changes?.next !== d.next) {
        changeRows = d.items; next = d.next;
      }
      const groups = same && kind === changeViewer && !fresh && changeAt(d) && changes?.groups;
      changes = Array.isArray(d.groups) && groups ? { ...d, groups } : groupPack(d); changeViewer = kind; renderChanges();
    });
    reads.changes.done();
  }), link: s => link('changes', s) };
  let overviewWatches = [], rosterMotion;
  function watchOverview() {
    for (const watch of overviewWatches) watch.stop();
    overviewWatches = [];
    connections.delete('active');
    connections.delete('changes');
    if (frozenOnly) return;
    if (!p.has('fixture')) overviewWatches.push(window.Live.watch('projects', { state: 'active' }, activeRoster));
    overviewWatches.push(window.Live.watch('projects/changes', null, rosterChanges));
  }
  watchOverview();
  function switchRoster() {
    const nextView = readFrozenView();
    if (nextView === frozenOnly) return;
    frozenOnly = nextView;
    setRosterVisibility();
    for (const key of Object.keys(ranged)) watchRange(key);
    updateCutoff('frozen', states.get('frozen')?.data);
    for (const id of ['unpushed', 'recent-artifacts']) if (frozenOnly && $(id)) $(id).hidden = true;
    const overview = p.has('fixture') ? home : states.get('active')?.data;
    if (!frozenOnly && overview) renderOverview(overview);
    repaints.get('frozen')?.();
    renderHead();
    watchOverview();
    renderConnection(states.get('home')?.conn);
    rosterMotion?.cancel();
    if (document.documentElement.classList.contains('mo-on')) {
      rosterMotion = $(frozenOnly ? 'frozen' : 'board').animate([{ opacity: .65, translate: '0 6px' }, { opacity: 1, translate: '0 0' }],
        { duration: 240, easing: 'ease-out' });
    }
  }
  // 两个名册地址共用同一页，只切页面内的视图，快速切换不用重启跨文档快照。
  for (const id of ['all-link', 'frozen-link']) $(id).addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (e.currentTarget.href === location.href) return;
    history.pushState(null, '', e.currentTarget.href);
    scrollTo({ top: 0, behavior: 'instant' });
    switchRoster();
  });
  addEventListener('popstate', switchRoster);
  $('next').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (pick.changes !== '7d') return moreRange('changes', button);
    if (!next) return;
    U.waitBusy(button, true);
    try {
      const cursor = next, source = changeAt(changes), s = await window.Live.get('projects/changes', { cursor });
      if (cursor !== next || source !== changeAt(changes)) return;
      if (s.data?.items && (s.meta.viewer?.kind || 'public') === changeViewer && source === changeAt(s.data) && s.data.next !== cursor) {
        U.anchor(() => { changeRows = [...new Map([...changeRows, ...s.data.items].map(it => [it.id, it])).values()]; next = s.data.next; groupsShown += GROUPS.more; if (pick.changes === '7d') renderChanges(); });
      } else { changesNote.hidden = false; U.html(changesNote, `${missingReading({ ...s, nextAt: s.readFailed ? s.nextAt : null }, U.fieldText(s.data?.gap, viewer), s.readFailed || s.meta?.status >= 400)} · 当前记录仍可查看。`); }
    } finally { U.waitBusy(button, false, pageWord('changes')); }
  });
  window.LiveProjectLook?.load().then(data => {
    looks = data || {}; looksReady = true;
    for (const draw of repaints.values()) draw();
  });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
