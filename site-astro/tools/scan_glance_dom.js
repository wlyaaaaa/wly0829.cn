// Migrated from rescue-sweep-dom.js; run only after the runner has settled fonts, images and lazy content.
window.scanGlance = config => {
  const t = config.thresholds, q = config.selectors, allow = e => !!e.closest(q.overlap_allow);
  const body = document.body || document.documentElement, vw = document.documentElement.clientWidth || innerWidth;
  const norm = s => String(s || '').replace(/\s+/gu, ' ').trim(), styles = new WeakMap(), selectors = new WeakMap(), states = new WeakMap();
  const css = e => { if (!styles.has(e)) styles.set(e, getComputedStyle(e)); return styles.get(e); };
  const sel = e => { if (selectors.has(e)) return selectors.get(e); const parts = []; let a = e;
    while (a) { if (a.id) { parts.unshift('#' + CSS.escape(a.id)); break; } const tag = a.tagName.toLowerCase(); const siblings = a.parentElement ? [...a.parentElement.children].filter(x => x.tagName === a.tagName) : [a]; parts.unshift(tag + (siblings.length > 1 ? ':nth-of-type(' + (siblings.indexOf(a) + 1) + ')' : '')); a = a.parentElement; }
    const value = parts.join(' > '); selectors.set(e, value); return value; };
  const isFixed = e => { for (let a = e; a; a = a.parentElement) if (css(a).position === 'fixed') return true; return false; };
  const rect = (r, fixed = false) => ({ x: Math.round((r.left + (fixed ? 0 : scrollX)) * 10) / 10, y: Math.round((r.top + (fixed ? 0 : scrollY)) * 10) / 10, width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 });
  const pack = (e, text, why, extra = {}, r = e.getBoundingClientRect()) => ({ selector: sel(e), screen: e.closest('section.ts-screen')?.dataset.screen || null, text: norm(text).slice(0, t.excerpt_chars), rect: rect(r, isFixed(e)), message: why, ...extra });
  // 收起的 details 里，只有它自己的 summary 会画出来；嵌套 details 的 summary 也算被收起。浏览器能判时再用 checkVisibility 复核（display:contents 没有盒子，取最近有盒子的祖先）。
  const folded = e => { for (let d = e.closest('details:not([open])'); d; d = d.parentElement && d.parentElement.closest('details:not([open])')) { const own = [...d.children].find(c => c.tagName === 'SUMMARY'); if (!own || !own.contains(e)) return true; }
    let a = e; while (a && css(a).display === 'contents') a = a.parentElement; return !!a && typeof a.checkVisibility === 'function' && !a.checkVisibility({ contentVisibilityAuto: true }); };
  const state = e => { if (states.has(e)) return states.get(e); let skip = !!e.closest('script,style,noscript,template') || folded(e), why = [], alpha = 1;
    for (let a = e; a; a = a.parentElement) { const s = css(a); if (s.display === 'contents') continue; const r = a.getBoundingClientRect(); if (s.display === 'none' || (r.width <= t.clip_px && r.height <= t.clip_px && /absolute|fixed/u.test(s.position) && /hidden|clip/u.test(s.overflow))) skip = true; alpha *= Number(s.opacity); if (Number(s.opacity) === 0) why.push('opacity=0: ' + sel(a)); if (/hidden|collapse/u.test(s.visibility)) why.push('visibility=' + s.visibility); }
    const value = { skip, why, alpha }; states.set(e, value); return value; };
  const visible = e => { const s = state(e), r = e.getBoundingClientRect(); return !s.skip && !s.why.length && r.width > 0 && r.height > 0 && r.right > 0 && r.left < vw && !!paint(r, e); };
  // 根元素和传递 overflow 给视口的 body 使用视口边界，不能拿 body 的外边距当裁剪线。
  const root = document.documentElement;
  const viewportBody = css(root).overflowX === 'visible' && css(root).overflowY === 'visible' && document.body;
  const clipBox = (a, s) => {
    if (s.display === 'contents') return null;
    if (a !== root && a !== viewportBody) return a.getBoundingClientRect();
    const height = /^(hidden|clip)$/u.test(s.overflowY) ? root.clientHeight || innerHeight : root.scrollHeight;
    return new DOMRect(0, 0, vw, height);
  };
  const paint = (q, e) => { let left = q.left, right = q.right, top = q.top, bottom = q.bottom;
    for (let a = e; a; a = a.parentElement) { const s = css(a), b = clipBox(a, s); if (!b) continue; if (/^(hidden|clip|auto|scroll)$/u.test(s.overflowX)) { left = Math.max(left, b.left + parseFloat(s.borderLeftWidth || 0)); right = Math.min(right, b.right - parseFloat(s.borderRightWidth || 0)); } if (/^(hidden|clip|auto|scroll)$/u.test(s.overflowY)) { top = Math.max(top, b.top + parseFloat(s.borderTopWidth || 0)); bottom = Math.min(bottom, b.bottom - parseFloat(s.borderBottomWidth || 0)); } }
    return right > left && bottom > top ? { left, right, top, bottom, width: right - left, height: bottom - top } : null; };
  const controlRect = e => [...e.getClientRects()].map(r => paint(r, e)).filter(Boolean).sort((a,b) => b.width*b.height-a.width*a.height)[0];
  const marquee = e => !!(q.marquee && e.closest(q.marquee));
  const shown = e => !!e && visible(e) && state(e).alpha > 0;
  const shownArt = e => { const img = e.querySelector(':scope > img'); return img?.complete && img.naturalWidth > 0 && shown(img); };
  const expectedHidden = e => {
    const parent = e.parentElement;
    if (e.matches('.picture > .picture-title-fallback')) return shownArt(parent);
    if (e.matches('.pill--art.has-button-art > .button-label, .more.art.has-button-art > .more-label')) return shownArt(parent);
    // 未切到图牌时，按钮靠备用字牌，数字跟图牌一起出现。
    return e.matches('.more.art:not(.has-button-art) > b') && shown(parent.querySelector(':scope > .more-label'));
  };
  const owner = e => { let a = e; while (a.parentElement && a !== body && /^(inline|contents)$/u.test(css(a).display)) a = a.parentElement; return a; };
  const hidden = [], clipped = [], overlaps = [], blank = [], placeholders = [], dates = [], duplicateHeadings = [], duplicateCards = [], overflowElements = [], records = [];
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT); let node;
  const textRects = range => [...range.getClientRects()].filter(r => r.width > t.text_rect_px && r.height > t.text_rect_px);
  while ((node = walker.nextNode())) { const e = node.parentElement, text = norm(node.nodeValue); if (!e || !/[\p{L}\p{N}\uFFFD]|\{\{/u.test(text) || e.closest('svg,[aria-hidden="true"],[role="presentation"],[role="none"],.sr-only,.visually-hidden,.visuallyhidden,.screen-reader-only,.screen-reader-text,.sr_only,.visually-hidden-focusable:not(:focus-within)') || state(e).skip) continue;
    const range = document.createRange(); range.selectNodeContents(node); const rs = textRects(range); if (!rs.length) continue;
    const why = [...state(e).why]; if (/rgba\([^)]*,\s*0\)/u.test(css(e).color) && !parseFloat(css(e).webkitTextStrokeWidth)) why.push('文字颜色完全透明'); if (rs.every(r => r.right <= 0 || r.left >= vw)) why.push('全部文字位于页面左右范围之外'); records.push({ e, node, text, rs, r: range.getBoundingClientRect(), block: owner(e), why }); }
  // 裁切和重叠都按实际字形判断：先用文字行框找候选，再逐字用 Range 取字框，按 canvas 字形度量缩到墨迹范围复核。
  const ink = document.createElement('canvas').getContext('2d'), inkCache = new WeakMap();
  const glyphs = r => { if (inkCache.has(r.node)) return inkCache.get(r.node); const s = css(r.e), text = r.node.nodeValue, range = document.createRange(), out = []; ink.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    for (let i = 0; i < text.length;) { const ch = String.fromCodePoint(text.codePointAt(i)); if (/[^\s\u200B-\u200D\u2060\uFEFF]/u.test(ch)) { range.setStart(r.node, i); range.setEnd(r.node, i + ch.length); const m = ink.measureText(ch), fa = m.fontBoundingBoxAscent, fd = m.fontBoundingBoxDescent;
      for (const z of range.getClientRects()) { if (z.width <= 0 || z.height <= 0) continue; const ky = fa + fd > 0 ? z.height / (fa + fd) : 1, kx = m.width > 0 ? z.width / m.width : 1;
        out.push({ left: z.left - m.actualBoundingBoxLeft * kx, right: z.left + m.actualBoundingBoxRight * kx, top: z.top + (fa - m.actualBoundingBoxAscent) * ky, bottom: z.top + (fa + m.actualBoundingBoxDescent) * ky }); } } i += ch.length; }
    inkCache.set(r.node, out); return out; };
  const inkPaint = r => glyphs(r).map(p => paint(p, r.e)).filter(Boolean), inkOverlap = (a, b) => inkPaint(a).some(p => inkPaint(b).some(q => Math.min(p.right, q.right) - Math.max(p.left, q.left) > t.glyph_overlap_px && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > t.glyph_overlap_px));
  const texts = records.filter(r => !r.why.length), hiddenSeen = new Set(), clippedSeen = new Set(), textMap = new Map(), groups = new Map();
  const exposed = new Set(texts.filter(r => r.rs.some(q => { const p = paint(q, r.e); return p && p.right > 0 && p.left < vw; })));
  for (const r of records) if (r.why.length && !hiddenSeen.has(r.e) && !expectedHidden(r.e)) {
    const why = r.why.filter(w => !marquee(r.e) || w !== '全部文字位于页面左右范围之外');
    if (!why.length) continue;
    const bar = r.e.closest('#topbar.topbar[data-hidden="true"]'), target = bar || r.e;
    if (hiddenSeen.has(target)) continue;
    hiddenSeen.add(target); hidden.push(bar ? pack(bar, '', '回到页顶后页眉仍未展开') : pack(r.e, r.text, why.join('; '), {}, r.r));
  }
  for (const r of texts) { if (exposed.has(r)) { for (let a = r.e; a; a = a.parentElement) if (/^(A|ARTICLE|LI|SECTION|H1|H2|H3)$/u.test(a.tagName)) { if (!textMap.has(a)) textMap.set(a, []); textMap.get(a).push(r.text); }
    for (const a of new Set([r.block, r.block.parentElement].filter(Boolean))) { if (!groups.has(a)) groups.set(a, []); groups.get(a).push(r.text); } }
    // 走马灯（实况页顶上的实时快讯）靠位移让字从窗口里滚过，横向露半截是设计如此，只免横向；纵向裁字照查。
    const inMarquee = marquee(r.e);
    let scrollLeft = -Infinity, scrollRight = Infinity, verticalPort;
    let inkLeft = -Infinity, inkRight = Infinity, inkTop = -Infinity, inkBottom = Infinity;
    for (let a = r.e; a; a = a.parentElement) { const s = css(a), b = clipBox(a, s); if (!b) continue;
      const left = b.left + parseFloat(s.borderLeftWidth || 0), right = b.right - parseFloat(s.borderRightWidth || 0), top = b.top + parseFloat(s.borderTopWidth || 0), bottom = b.bottom - parseFloat(s.borderBottomWidth || 0);
      // 文字必须在原生横滚的完整范围内可达；只裁当前窗口之外的横向部分，内部及纵向裁字照查。
      if (/^(auto|scroll)$/u.test(s.overflowX) && a.scrollWidth > a.clientWidth + t.clip_tolerance_px && r.rs.every(z => z.left >= left - a.scrollLeft - t.clip_tolerance_px && z.right <= right + a.scrollWidth - a.clientWidth - a.scrollLeft + t.clip_tolerance_px)) {
        scrollLeft = Math.max(scrollLeft, left); scrollRight = Math.min(scrollRight, right);
      }
      // 内层纵向列表里的字能滚到，且滚动窗口完整落在当前边界内，才免报这一层的纵向裁字。
      if (!verticalPort && /^(auto|scroll)$/u.test(s.overflowY) && a.scrollHeight > a.clientHeight &&
          r.rs.every(z => z.height <= a.clientHeight && z.top >= top - a.scrollTop - t.clip_tolerance_px && z.bottom <= top - a.scrollTop + a.scrollHeight + t.clip_tolerance_px)) {
        verticalPort = { top, bottom: top + a.clientHeight };
      }
      // 只认能展开的完整行预览。固定高度压到行中间、无入口或按钮禁用，仍查裁字。
      const lines = Number(s.webkitLineClamp), lineHeight = s.lineHeight === 'normal' ? r.rs[0].height : parseFloat(s.lineHeight);
      const padY = parseFloat(s.paddingTop) + parseFloat(s.paddingBottom), maxH = parseFloat(s.maxHeight);
      const wholeLines = lines > 0
        ? a.clientHeight >= lines * lineHeight + padY - 1
        : Boolean(a.dataset.clip) && Number.isFinite(maxH) && lineHeight > 0 && maxH >= lineHeight + padY - 1 &&
          Math.min((maxH - padY) % lineHeight, lineHeight - (maxH - padY) % lineHeight) <= 1.5 &&
          a.clientHeight >= maxH - 1;
      let expandable = false;
      if (wholeLines) {
        const toggle = a.matches('.au-last-summary.is-clipped[id]') && [...(a.parentElement?.querySelectorAll('button[data-last-result]') || [])].find(b => b.getAttribute('aria-controls')?.split(/\s+/u).includes(a.id));
        const more = a.dataset.clip && document.querySelector('button[data-clip-for="' + CSS.escape(a.dataset.clip) + '"]');
        const book = a.matches('.book-clip,.book-cell--say > p:first-child') && a.closest('.book-row')?.querySelector('button[data-book-open]');
        const control = more || book || (toggle && toggle.matches('button[data-last-result]') &&
          toggle.getAttribute('aria-controls')?.split(/\s+/u).includes(a.id) && toggle);
        const details = a.closest('button:enabled[data-rep][title]');
        // 问题卡用零宽空格和换行指定折行点，按钮标题和点开后的详情保留全名。
        const name = value => value.replace(/[\u200b\r\n]/gu, '').replace(/\s+/gu, ' ').trim();
        expandable = control && control.matches(':enabled[aria-expanded="false"]') && visible(control) ||
          details && visible(details) && name(details.title).startsWith(name(a.textContent));
      }
      const reachableY = verticalPort && verticalPort.top >= top - t.clip_tolerance_px && verticalPort.bottom <= bottom + t.clip_tolerance_px;
      // 标签有意省略，所属按钮仍提供完整名称；只豁免横向省略，不放过纵向裁字。
      const buttonLabel = norm(a.closest('button[aria-label]')?.getAttribute('aria-label'));
      const taskRow = a.matches('.task-purpose[title]') && a.closest('.task-compact');
      const taskTooltip = taskRow && taskRow.querySelector('a.row__title[href]') ? norm(a.title) : '';
      const homeLink = a.matches('.hc-name[title]') && s.whiteSpace === 'nowrap' && r.e.closest('a[href]');
      const homeTooltip = homeLink && a.contains(homeLink) && norm(a.title) === norm(homeLink.textContent);
      const ellipsis = s.textOverflow === 'ellipsis' && (buttonLabel.includes(r.text) || taskTooltip.includes(r.text) || homeTooltip);
      const withinScroll = scrollLeft >= left - t.clip_tolerance_px && scrollRight <= right + t.clip_tolerance_px;
      const bounded = a.matches(q.clip_bounds), x = !ellipsis && !inMarquee && (bounded || /^(hidden|clip)$/u.test(s.overflowX));
      const y = !reachableY && (bounded || /^(hidden|clip)$/u.test(s.overflowY));
      // Range 包含内层已裁去的字。外层只检查还能画出来的部分，滚动区则保留可滚到的范围。
      const out = z => {
        const l = Math.max(z.left, inkLeft), r = Math.min(z.right, inkRight);
        const u = Math.max(z.top, inkTop), d = Math.min(z.bottom, inkBottom);
        if (r <= l || d <= u) return false;
        const x1 = withinScroll ? Math.max(l, scrollLeft) : l, x2 = withinScroll ? Math.min(r, scrollRight) : r;
        return (x && x2 > x1 && (x1 < left - t.clip_tolerance_px || x2 > right + t.clip_tolerance_px)) ||
          (y && (u < top - t.clip_tolerance_px || (!expandable || u < bottom - t.clip_tolerance_px) &&
            d > bottom + t.clip_tolerance_px));
      };
      const escaped = (x || y) && r.rs.some(out) && glyphs(r).some(out);
      if (/^(hidden|clip)$/u.test(s.overflowX)) { inkLeft = Math.max(inkLeft, left); inkRight = Math.min(inkRight, right); }
      if (/^(hidden|clip)$/u.test(s.overflowY)) { inkTop = Math.max(inkTop, top); inkBottom = Math.min(inkBottom, bottom); }
      if (escaped) { const key = sel(r.e) + '|' + sel(a); if (!clippedSeen.has(key)) { clippedSeen.add(key); clipped.push(pack(r.e, r.text, '文字越出画布、卡片或裁剪容器: ' + sel(a), { clipSelector: sel(a), clipRect: rect(b, isFixed(a)), scrollWidth:a.scrollWidth,clientWidth:a.clientWidth,scrollHeight:a.scrollHeight,clientHeight:a.clientHeight }, r.r)); } } }
    if (!exposed.has(r)) continue; const rx = /(?<![\p{L}\p{N}_])(?:TODO|undefined|NaN|null|lorem)(?![\p{L}\p{N}_])|\{\{|\uFFFD/giu; let match;
    while ((match = rx.exec(r.text))) placeholders.push(pack(r.e, r.text.slice(Math.max(0, match.index - 75), match.index + match[0].length + 90), '可见正文中的占位词或损坏字符', { match: match[0] }, r.r)); }
  if (config.clipOnly) return clipped;
  const flat = [...exposed].flatMap(r => r.rs.map(q => paint(q, r.e)).filter(Boolean).map(q => ({ ...r, q }))).sort((a, b) => a.q.top - b.q.top), overlapSeen = new Set();
  for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length && flat[j].q.top < flat[i].q.bottom - t.overlap_px; j++) { const a = flat[i], b = flat[j];
    if (a.e === b.e || a.block === b.block || a.e.contains(b.e) || b.e.contains(a.e) || allow(a.e) || allow(b.e)) continue; const width = Math.min(a.q.right, b.q.right) - Math.max(a.q.left, b.q.left), height = Math.min(a.q.bottom, b.q.bottom) - Math.max(a.q.top, b.q.top);
    if (width <= t.overlap_px || height <= t.overlap_px || !inkOverlap(a, b)) continue; const key = [sel(a.e), sel(b.e)].sort().join('|'); if (overlapSeen.has(key)) continue; overlapSeen.add(key); overlaps.push(pack(a.e, a.text, '两段文字的实际字形相交', { otherSelector: sel(b.e), otherText: b.text.slice(0, t.excerpt_chars), otherRect: rect(b.q, isFixed(b.e)), intersection: { width, height } }, a.q)); }
  const media = [...body.querySelectorAll('img,svg,canvas,video,' + q.cards)].filter(visible).map(e => ({ e, rs: [e.getBoundingClientRect()] })), painted = [...texts, ...media].map(r => ({ e: r.e, rs: r.rs.map(z => paint(z, r.e)).filter(Boolean) }));
  for (const e of body.querySelectorAll('section.ts-screen')) { if (!visible(e)) continue; const b = e.getBoundingClientRect(), occupied = [];
    for (const r of painted) if (e.contains(r.e)) for (const z of r.rs) { const top = Math.max(b.top, z.top), bottom = Math.min(b.bottom, z.bottom); if (bottom > top && z.right > Math.max(0, b.left) && z.left < Math.min(vw, b.right)) occupied.push([top, bottom]); }
    occupied.sort((a, c) => a[0] - c[0]); let end = b.top; const gap = to => { const height = to - end; if (height > innerHeight * t.screen_blank_viewport_fraction) blank.push(pack(e, (textMap.get(e) || []).join(' '), '屏内连续竖向空带超过视口高度阈值', { gapHeight: Math.round(height), viewportFraction:height/innerHeight,emptyScreen:!occupied.length }, { left: b.left, top: end, width: b.width, height })); };
    for (const interval of occupied) { gap(interval[0]); end = Math.max(end, interval[1]); } gap(b.bottom); }
  for (const row of body.querySelectorAll('.row')) { if (!visible(row)) continue; const b=row.getBoundingClientRect(), scope=row.closest('.ts-o') || row;
    if (css(row).display === 'flex' && css(row).flexDirection === 'column') continue; // 顺序堆叠没有横向短栏；屏级空带仍照常测量。
    for(const e of [...row.children].filter(e=>!state(e).skip&&!state(e).why.length&&e.getBoundingClientRect().width>0)) { const c=e.getBoundingClientRect(); let bottom=b.top;
      for(const r of painted) if(e.contains(r.e) || (scope.contains(r.e) && !row.contains(r.e))) for(const z of r.rs) if((z.left+z.right)/2>=c.left && (z.left+z.right)/2<=c.right && z.bottom>b.top && z.top<b.bottom) bottom=Math.max(bottom,Math.min(b.bottom,z.bottom));
      const height=b.bottom-bottom; if(height>t.row_blank_px && height>b.height*t.row_blank_fraction) blank.push(pack(e,'','栏底空白同时超过像素与行高比例阈值',{rowSelector:sel(row),gapHeight:height,rowHeight:b.height,fraction:height/b.height},{left:c.left,top:bottom,width:c.width,height})); } }
  // 比较横排文字卡的真实内容，不把拉齐后的卡框高度算作内容。
  const imbalance = [], imbalanceSeen = new Set(), content = [...texts, ...media.filter(r => r.e.matches('img,svg,canvas,video'))];
  for (const row of body.querySelectorAll(q.imbalance_rows)) {
    if (!visible(row) || row.matches('.feature-masonry-grid') || (css(row).display === 'flex' && css(row).flexDirection.startsWith('column'))) continue;
    const bands = [];
    for (const e of row.children) {
      if (!visible(e) || !texts.some(r => e.contains(r.e))) continue;
      const b = e.getBoundingClientRect(), boxes = content.filter(r => e.contains(r.e)).flatMap(r => r.rs.map(z => paint(z, r.e)).filter(Boolean));
      if (!boxes.length) continue;
      const bottom = Math.max(...boxes.map(z => z.bottom)), height = bottom - b.top;
      if (height <= 0) continue;
      const item = { e, b, height, bottom }, band = bands.find(g => g.some(a =>
        Math.min(a.b.bottom, b.bottom) > Math.max(a.b.top, b.top) &&
        Math.min(a.b.right, b.right) <= Math.max(a.b.left, b.left) + t.clip_px));
      if (band) band.push(item); else bands.push([item]);
    }
    for (const band of bands) {
      if (band.length < 2) continue;
      band.sort((a, b) => b.height - a.height);
      const [high, next] = band, ratio = high.height / next.height, difference = high.height - next.height;
      if (ratio <= t.imbalance_ratio || difference <= t.imbalance_px || imbalanceSeen.has(high.e)) continue;
      imbalanceSeen.add(high.e);
      imbalance.push(pack(high.e, high.e.textContent, '横排卡片最高内容与次高内容同时超过比例和像素差阈值',
        { rowSelector: sel(row), contentHeight: high.height, nextContentHeight: next.height, ratio, difference,
          peers: band.map(a => ({ selector: sel(a.e), contentHeight: a.height, contentBottom: a.bottom + scrollY, frameRect: rect(a.b) })) },
        { left: high.b.left, top: high.b.top, width: high.b.width, height: high.height }));
    }
  }
  const dateSeen = new Set(), datePattern = /(?:19|20)\d{2}(?:[年./-]\d{1,2})?(?:[月./-]\d{1,2}日?)?|\d{1,2}月\d{1,2}日|\d{1,2}:\d{2}/u;
  for (const [e, pieces] of groups) { const text = norm(pieces.join(' ')), rx = /最新|截至|更新时间|数据时间|今日|当前/gu; let match;
    while ((match = rx.exec(text))) {
      const context = text.slice(Math.max(0, match.index - 70), match.index + 110);
      if (e.closest('#rules-body') && !/^(?:最新|截至|更新时间|数据时间|今日|当前)[：:\s]*(?:20\d{2}|\d{1,2}月\d{1,2}日)/u.test(text.slice(match.index))) continue;
      if (match[0] === '截至' && location.pathname === '/live/agents/' && e.closest('#hours,#estimate,#settings,#hooks,#talk') && !/只记到/u.test(context)) continue;
      if (!datePattern.test(context) || dateSeen.has(context)) continue;
      dateSeen.add(context); dates.push(pack(e, context, '原文包含时点词及邻近日期，需按文章语义核对'));
    } }
  const fullText = e => norm((textMap.get(e) || []).join(' ')), headings = new Map();
  for (const e of body.querySelectorAll('h1,h2,h3')) { const text = fullText(e); if (!text || !visible(e)) continue; if (!headings.has(text)) headings.set(text, []); headings.get(text).push(e); }
  for (const [text, es] of headings) if (es.length > 1) duplicateHeadings.push(pack(es[0], text, '可见标题原文相同', { count: es.length, selectors: es.map(sel), rects: es.map(e => rect(e.getBoundingClientRect(), isFixed(e))) }));
  const parents = new Map(); for (const e of body.querySelectorAll('a,article,li,section')) { const text = fullText(e); if (text.length <= t.duplicate_card_chars || !visible(e)) continue; if (!parents.has(e.parentElement)) parents.set(e.parentElement, new Map()); const map = parents.get(e.parentElement), key = e.tagName + '\u0000' + text; if (!map.has(key)) map.set(key, []); map.get(key).push(e); }
  for (const map of parents.values()) for (const es of map.values()) if (es.length > 1) duplicateCards.push(pack(es[0], fullText(es[0]), '同父、同类型卡片完整可见文字相同', { count: es.length, selectors: es.map(sel), rects: es.map(e => rect(e.getBoundingClientRect(), isFixed(e))) }));
  const outside = p => p && (p.left < -t.clip_px || p.right > vw + t.clip_px);
  const overflowSeen = new Set();
  for (const r of exposed) {
    if (overflowSeen.has(r.e) || marquee(r.e) || !r.rs.some(outside)) continue;
    // 行框可能越过窄块，甚至没有父盒。只报穿过内层裁剪和滚动窗口后仍在视口外的字。
    if (inkPaint(r).some(outside)) {
      overflowSeen.add(r.e);
      overflowElements.push(pack(r.e, r.text, '可见正文越出页面左右范围', {}, r.r));
    }
  }
  for (const e of body.querySelectorAll('img')) {
    if (visible(e) && !marquee(e) && !e.matches('img.piece__glow[aria-hidden="true"]') && outside(paint(e.getBoundingClientRect(), e)))
      overflowElements.push(pack(e, e.alt, '可见图片越出页面左右范围'));
  }
  const images = [...body.querySelectorAll('img')].filter(e => visible(e) && (!e.complete || !e.naturalWidth)).map(e => pack(e, e.alt || '', '稳定后可见 img 未加载成功', { currentSrc: e.currentSrc, src: e.getAttribute('src') ? e.src : '', complete: e.complete, naturalWidth: e.naturalWidth }));
  const imageSources = e => [...(e.matches('img') ? [e] : e.querySelectorAll('img'))].filter(i => visible(i) && (!i.complete || !i.naturalWidth)).map(i => i.currentSrc || (i.getAttribute('src') ? i.src : ''));
  for(const e of body.querySelectorAll(q.loading)) if(visible(e)) images.push(pack(e,e.textContent,'稳定后加载占位仍可见',{imageSources:imageSources(e.parentElement)}));
  for(const e of body.querySelectorAll(q.image_frames)) { const b=e.getBoundingClientRect(); if(!visible(e) || b.width<=t.image_frame_px || b.height<=t.image_frame_px) continue;
    const content=[e,...e.querySelectorAll('img,svg,canvas,video')].some(a=>visible(a) && ((a.tagName==='IMG' && a.complete && a.naturalWidth>0) || /^(SVG|CANVAS|VIDEO)$/iu.test(a.tagName) || /url\(/u.test(css(a).backgroundImage))); if(!content) images.push(pack(e,e.textContent,'超过图框尺寸阈值但没有可见图像',{imageSources:imageSources(e)})); }
  const links = [...body.querySelectorAll('a[href]')].map(e => ({ href: e.href, text: norm(e.innerText || e.textContent).slice(0, t.excerpt_chars) }));
  const imageGroups=new Map(); for(const e of body.querySelectorAll('main img')){const b=e.getBoundingClientRect();if(!visible(e)||b.width<t.duplicate_image_width||b.height<t.duplicate_image_height||!e.currentSrc)continue;const key=e.currentSrc;if(!imageGroups.has(key))imageGroups.set(key,[]);imageGroups.get(key).push(e);}
  const duplicateImages=[...imageGroups].filter(([src,es])=>es.length>1).map(([src,es])=>pack(es[0],es[0].alt,'同一页重复可见大图',{src,count:es.length,rects:es.map(e=>rect(e.getBoundingClientRect(), isFixed(e)))}));
  const blocked = [], origin = { x: scrollX, y: scrollY }, coveredSeen = new Set(), lineRange = document.createRange();
  const topbar = document.getElementById('topbar'), barStyle = topbar ? css(topbar) : null;
  const barPinned = !!(barStyle && /fixed|sticky/u.test(barStyle.position) && barStyle.display !== 'none' && barStyle.visibility !== 'hidden');
  const barBottom = barPinned ? Math.max(0, barStyle.position === 'fixed' ? topbar.getBoundingClientRect().bottom : 0, topbar.offsetHeight + (parseFloat(barStyle.top) || 0)) : 0;
  const inTopbar = e => !!(topbar && topbar.contains(e));
  const probeMargin = Math.max(barBottom + 16, innerHeight * t.probe_margin_fraction);
  const probeBand = Math.max(40, Math.min(innerHeight * t.probe_band_fraction, Math.max(40, innerHeight - probeMargin - 16)));
  const probes = [...exposed].filter(r => !allow(r.e)).flatMap(r => {
    const fixed = isFixed(r.e), bar = inTopbar(r.e);
    return r.rs.map((z, line) => ({
      e: r.e, node: r.node, text: r.text, r: z, line, kind: 'text', fixed, inTopbar: bar,
      y: (z.top + z.bottom) / 2 + (fixed || bar ? 0 : scrollY)
    }));
  });
  for (const e of body.querySelectorAll('a,button,[role="button"]')) if (visible(e)) {
    const r = controlRect(e);
    if (r) {
      const fixed = isFixed(e), bar = inTopbar(e);
      probes.push({ e, r, kind: 'control', fixed, inTopbar: bar, y: (r.top + r.bottom) / 2 + (fixed || bar ? 0 : scrollY) });
    }
  }
  probes.sort((a, b) => a.y - b.y); let bucket = -1;
  for (const p of probes) {
    const next = p.inTopbar ? 0 : Math.floor(p.y / probeBand);
    if (next !== bucket) {
      bucket = next;
      const margin = p.inTopbar ? innerHeight * t.probe_margin_fraction : probeMargin;
      scrollTo({ top: Math.max(0, next * probeBand - margin), left: origin.x, behavior: 'instant' });
    }
    // 原坐标用于分屏和截图定位。吸顶层不随文档等距移动，命中测试要重取这一行的视口坐标。
    if (p.kind === 'text') lineRange.selectNodeContents(p.node);
    const current = p.kind === 'control' ? controlRect(p.e) : textRects(lineRange)[p.line];
    if (!current) continue;
    const x = (current.left + current.right) / 2, y = (current.top + current.bottom) / 2;
    if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) continue;
    if (p.kind === 'control') {
      const hit = document.elementFromPoint(x,y);
      const e = p.e, disabled = e.disabled || e.getAttribute('aria-disabled') === 'true';
      const reason = norm(e.dataset.disabledReason || e.getAttribute('aria-description') || (e.getAttribute('aria-describedby') || '').split(/\s+/u).map(id => document.getElementById(id)?.textContent).join(' '));
      const written = reason || new RegExp(q.disabled_reason_pattern, 'u').test(norm(e.title + ' ' + e.textContent));
      if (disabled && written) continue;
      // 时间线用伪元素扩大圆点可点范围，命中链接本身也能正常跳转。
      const reaches = hit && (hit === e || e.contains(hit));
      const message = disabled ? '禁用却没有说明原因' : reaches ? null : css(e).pointerEvents === 'none' ? 'pointer-events 为 none' : '中心点被其他元素挡住';
      if (message) blocked.push(pack(e, e.textContent, message, {blocker:hit?sel(hit):null}, {left:p.fixed?p.r.left:p.r.left+origin.x-scrollX,top:p.fixed?p.r.top:p.r.top+origin.y-scrollY,width:p.r.width,height:p.r.height}));
    } else {
      const layers = media.filter(({e}) => {
        if (css(e).pointerEvents !== 'none' || allow(e) || !e.matches('img,canvas,video,' + q.cards)) return false;
        const z = e.getBoundingClientRect();
        return x >= z.left && x <= z.right && y >= z.top && y <= z.bottom;
      }).map(r => r.e);
      // 穿透点击的文字也要参与层叠比较，否则只能命中它背后的图。
      if (css(p.e).pointerEvents === 'none' && !layers.includes(p.e)) layers.push(p.e);
      const disabledPaint = layers.map(e => [e, e.getAttribute('style')]);
      try {
        for (const [e, style] of disabledPaint) e.setAttribute('style', (style || '') + ';pointer-events:auto!important');
        const cover = document.elementFromPoint(x, y)?.closest('img,canvas,video,' + q.cards);
        if (!cover || cover.contains(p.e) || p.e.contains(cover) || allow(cover) || state(cover).alpha < t.opaque_alpha) continue;
        const s = css(cover), key = sel(p.e) + '|' + sel(cover);
        const opaque = /^(IMG|CANVAS|VIDEO)$/u.test(cover.tagName) || s.backgroundImage !== 'none'
          || /rgb\(/u.test(s.backgroundColor) || /rgba\([^,]+,[^,]+,[^,]+,\s*1\)/u.test(s.backgroundColor);
        if (opaque && !coveredSeen.has(key)) {
          coveredSeen.add(key);
          overlaps.push(pack(p.e, p.text, '文字中心被不透明图片或卡片盖住', { otherSelector: sel(cover) },
            { left: p.fixed ? p.r.left : p.r.left + origin.x - scrollX, top: p.fixed ? p.r.top : p.r.top + origin.y - scrollY, width: p.r.width, height: p.r.height }));
        }
      } finally {
        for (const [e, style] of disabledPaint) style === null ? e.removeAttribute('style') : e.setAttribute('style', style);
      }
    }
  }
  scrollTo({top:origin.y,left:origin.x,behavior:'instant'});
  // 门禁2（DOM）：封面与连接器入口卡禁止网页普通黑体字（.piece__caption）或发白渐变遮罩叠加在插画上。
  const overlayFallbacks = [];
  const isWhiteMist = bg => {
    if (!bg || !/gradient\(/iu.test(bg)) return false;
    return [...bg.matchAll(/rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d*\.?\d+%?))?\s*\)/giu)].some(([, r, g, b, a]) => {
      const alpha = a == null ? 1 : a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a);
      return Number(r) >= 235 && Number(g) >= 235 && Number(b) >= 235 && alpha >= 0.15;
    });
  };
  const checkMistOn = (target, label) => {
    if (isWhiteMist(css(target).backgroundImage)) {
      overlayFallbacks.push(pack(target, target.textContent, label + '禁止使用发白渐变遮罩'));
    }
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(target, pseudo);
      if (ps.content !== 'none' && ps.display !== 'none' && Number(ps.opacity) > 0 && isWhiteMist(ps.backgroundImage)) {
        overlayFallbacks.push(pack(target, target.textContent, label + '伪元素（' + pseudo + '）禁止使用发白渐变遮罩'));
      }
    }
  };
  for (const card of body.querySelectorAll('#wall .piece:not(.piece--todo):not(.piece--sample), .connector-card, .project-cover')) {
    if (!visible(card)) continue;
    const caption = card.querySelector('.piece__caption');
    if (caption && visible(caption)) {
      overlayFallbacks.push(pack(caption, caption.textContent, '封面或连接器卡禁止叠加网页普通黑体字（.piece__caption）'));
    }
    checkMistOn(card, '封面或连接器卡');
    const frame = card.querySelector(':scope > .piece__frame');
    if (frame && visible(frame)) checkMistOn(frame, '封面或连接器卡画框');
    for (const child of card.querySelectorAll(':scope > *:not(img):not(.piece__frame):not(.piece__find-label):not(.piece__tag), :scope > .piece__frame > *:not(img):not(.piece__find-label):not(.piece__tag)')) {
      if (visible(child)) checkMistOn(child, '封面或连接器卡叠层');
    }
  }
  // 门禁4（DOM）：讲解页相邻屏白带/buttons-below、同排按钮等高差、「细节」按钮碰撞，并收集缝隙坐标供门禁5裁图。
  const seamGaps = [], buttonHeightMismatches = [], detailCollisions = [], seamPositions = [];
  const picturesEl = body.querySelector('#pictures');
  const pics = picturesEl ? [...picturesEl.querySelectorAll(':scope > .picture')].filter(visible) : [];
  if (pics.length) {
    const firstCover = pics[0];
    checkMistOn(firstCover, '讲解页封面');
    const draftCopy = firstCover.querySelector(':scope > .picture-overlay > .picture-copy');
    if (draftCopy && visible(draftCopy)) {
      overlayFallbacks.push(pack(draftCopy, draftCopy.textContent, '讲解页封面禁止叠加普通网页文字底纸（.picture-copy）'));
    }
    const seamGapPx = t.seam_gap_px ?? 8;
    const rowCyPx = t.button_row_cy_px ?? 12;
    const heightRatioMax = t.button_height_ratio ?? 1.45;
    const heightDiffMax = t.button_height_diff_px ?? 16;
    const collisionPx = t.detail_collision_px ?? 4;
    const overlapBox = (a, b) => {
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return w > collisionPx && h > collisionPx ? { width: Math.round(w * 10) / 10, height: Math.round(h * 10) / 10 } : null;
    };
    const picMeta = pics.map(pic => {
      const img = pic.querySelector(':scope > img');
      const more = pic.querySelector(':scope > .more');
      const groups = [...pic.querySelectorAll(':scope > .picture-actions')].filter(visible);
      const pills = groups.flatMap(g => [...g.querySelectorAll(':scope > .pill')].filter(visible));
      return { pic, r: pic.getBoundingClientRect(), imgR: img && visible(img) ? img.getBoundingClientRect() : pic.getBoundingClientRect(), more: more && visible(more) ? more : null, groups, pills };
    });
    for (let i = 0; i < picMeta.length; i++) {
      const cur = picMeta[i];
      if (cur.pic.classList.contains('buttons-below')) {
        seamGaps.push(pack(cur.pic, cur.pic.id || '', '讲解页图节禁止使用 buttons-below 外挂按钮白条', { pictureId: cur.pic.id || null }, cur.r));
      }
      if (i + 1 < picMeta.length) {
        const nxt = picMeta[i + 1];
        const boxGap = nxt.r.top - cur.r.bottom;
        const imgGap = nxt.imgR.top - cur.imgR.bottom;
        seamPositions.push({
          index: i,
          prev_id: cur.pic.id || null,
          next_id: nxt.pic.id || null,
          y: Math.round(((cur.imgR.bottom + nxt.imgR.top) / 2 + scrollY) * 10) / 10,
          prev_bottom: Math.round((cur.imgR.bottom + scrollY) * 10) / 10,
          next_top: Math.round((nxt.imgR.top + scrollY) * 10) / 10,
          gap: Math.round(Math.max(boxGap, imgGap) * 10) / 10
        });
        if (boxGap > seamGapPx || (imgGap > seamGapPx && !cur.pic.classList.contains('buttons-below'))) {
          const gapTop = Math.min(cur.r.bottom, cur.imgR.bottom);
          const gapH = Math.max(boxGap, imgGap, 16);
          seamGaps.push(pack(cur.pic, `${cur.pic.id || i} → ${nxt.pic.id || (i + 1)}`, '相邻讲解屏之间存在超过阈值的空白间隙', {
            prevId: cur.pic.id || null, nextId: nxt.pic.id || null,
            boxGap: Math.round(boxGap * 10) / 10, imgGap: Math.round(imgGap * 10) / 10
          }, { left: Math.min(cur.r.left, nxt.r.left), top: gapTop, width: Math.max(cur.r.width, nxt.r.width), height: gapH }));
        }
      }
      for (const group of cur.groups) {
        const items = [...group.querySelectorAll(':scope > .pill')].filter(visible).map(el => {
          const r = el.getBoundingClientRect();
          return { el, r, h: r.height, cy: (r.top + r.bottom) / 2 };
        });
        let worst = null;
        for (let a = 0; a < items.length; a++) {
          for (let b = a + 1; b < items.length; b++) {
            if (Math.abs(items[a].cy - items[b].cy) >= rowCyPx) continue;
            const tall = items[a].h >= items[b].h ? items[a] : items[b];
            const short = items[a].h >= items[b].h ? items[b] : items[a];
            if (short.h <= 0) continue;
            const ratio = tall.h / short.h, diff = tall.h - short.h;
            if (ratio > heightRatioMax && diff > heightDiffMax && (!worst || ratio > worst.ratio)) {
              worst = { tall, short, ratio, diff };
            }
          }
        }
        if (worst) {
          buttonHeightMismatches.push(pack(worst.tall.el, worst.tall.el.textContent, '同一行可见按钮高度比与像素差同时超阈值', {
            pictureId: cur.pic.id || null,
            tallText: norm(worst.tall.el.textContent).slice(0, t.excerpt_chars),
            shortText: norm(worst.short.el.textContent).slice(0, t.excerpt_chars),
            tallHeight: Math.round(worst.tall.h * 10) / 10,
            shortHeight: Math.round(worst.short.h * 10) / 10,
            ratio: Math.round(worst.ratio * 100) / 100,
            diff: Math.round(worst.diff * 10) / 10
          }, worst.tall.r));
        }
      }
      if (cur.more) {
        const mr = cur.more.getBoundingClientRect();
        const targets = [
          ...cur.pills,
          ...(i > 0 ? picMeta[i - 1].pills : []),
          ...(i + 1 < picMeta.length ? picMeta[i + 1].pills : []),
          ...picMeta.slice(i + 1).map(m => m.more).filter(Boolean)
        ];
        for (const other of targets) {
          const or = other.getBoundingClientRect();
          const hit = overlapBox(mr, or);
          if (hit) {
            detailCollisions.push(pack(cur.more, cur.more.textContent, '「细节」按钮与同屏/邻屏按钮或其他「细节」发生重叠', {
              pictureId: cur.pic.id || null,
              otherSelector: sel(other),
              otherText: norm(other.textContent).slice(0, t.excerpt_chars),
              otherRect: rect(or),
              intersection: hit
            }, mr));
          }
        }
      }
    }
  }
  const classify=(category,rows)=>rows.map(r=>({category,...r}));
  return {title:document.title,height:Math.max(body.scrollHeight,document.documentElement.scrollHeight),links,seams:seamPositions,failures:[...classify('blank',blank.filter(r=>r.emptyScreen)),...classify('overlap',overlaps),...classify('clipped',clipped),...classify('image',images),...classify('blocked',blocked),...classify('overlay_fallback',overlayFallbacks),...classify('seam_gap',seamGaps),...classify('button_height_mismatch',buttonHeightMismatches),...classify('detail_collision',detailCollisions)],hints:[...classify('blank',blank.filter(r=>!r.emptyScreen)),...classify('imbalance',imbalance),...classify('hidden',hidden),...classify('placeholder',placeholders),...classify('duplicate_heading',duplicateHeadings),...classify('duplicate_card',duplicateCards),...classify('duplicate_image',duplicateImages),...classify('overflow',overflowElements),...classify('date',dates)]};
};
void 0;
