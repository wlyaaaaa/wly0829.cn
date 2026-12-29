// 手机全部应用：完整清单在本页按名称和类别搜索；可见性由后端给。
(() => {
  'use strict';
  const U = window.LiveUI, L = window.LiveLight, { esc } = U, $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search), hero = $('hero'), search = $('search');
  const back = new URL($('back').href);
  if (params.has('fixture') && !back.searchParams.has('fixture')) back.searchParams.set('fixture', params.get('fixture'));
  $('back').href = back.pathname + back.search + '#grp-apps';
  let data = null, viewer = 'public', lit = false, linkOff = false, shown = 30;
  const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  let read;
  const pcOffline = () => linkOff || !!U.offline?.(), blank = (reason = '') => pcOffline() ? U.offlineCardText() : U.waitMissing(read?.nextAt, reason, read?.readFailed);
  const column = key => !pcOffline() || data?.items?.some(a => a[key] != null || key === 'installed_at' && a.installed_at_label);
  const stamp = at => at ? clock.format(new Date(at)).replaceAll('/', '-').replace(new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(new Date()).replace('年', '') + '-', '') : blank();
  const isPartial = (d, key) => d?.lower_bound === true || d?.at_least === true || d?.q === 'partial' && (d.partial == null || d.partial.includes(key));
  const hasReading = a => ['category', 'usage_seconds', 'installed_at', 'updated_at'].some(k => a[k] != null && a[k] !== '—');
  const byUsage = items => [...items].sort(items.some(a => a.usage_seconds != null)
    ? (a, b) => Number(hasReading(b)) - Number(hasReading(a)) || (b.usage_seconds ?? -1) - (a.usage_seconds ?? -1)
    : (a, b) => Number(hasReading(b)) - Number(hasReading(a)) || (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0));
  const orderText = d => d?.items?.some(a => a.usage_seconds != null) ? d.usage_from && d.usage_to ? `按近 ${Math.max(1, Math.ceil((Date.parse(d.usage_to) - Date.parse(d.usage_from)) / 86400000))} 天用得多少排` : '按用得多少排' : '按最近更新排';
  const usageHtml = a => {
    if (a.usage_seconds == null) return '使用时长没读到';
    const minutes = esc(U.minutes(a.usage_seconds / 60));
    if (a.usage_coverage_complete === false) return U.dottedParts([minutes, '只统计<span class="live-parts__keep">有记录的部分</span>']);
    return isPartial(a, 'usage_seconds') ? `至少 ${minutes}` : minutes;
  };
  const categoryName = (a, fallback = blank()) => {
    const category = a.category, id = category && typeof category === 'object' ? category.id || category.key : category;
    if (isPrivate(category) || category?.visibility === 'pending' || category?.value != null) return category;
    return a.category_label || a.category_name || (category && typeof category === 'object' ? category.label || category.name || category.title || category.text || id || category : category) || fallback;
  };
  const isPrivate = field => field?.visibility === 'owner' || field?.public === 'owner' || field?.hidden || field?.hidden_block;
  const hiddenName = a => isPrivate(a) || isPrivate(a.name);
  // 新私事规则（本人 11-24 02:56）：应用名不再上锁（原来标过的 11 个由后台程序换成“（一个手机应用）”），类别照给。
  const publicCategory = (a, kind, fallback) => categoryName(a, fallback);
  function readable(value, kind) {
    if (typeof value === 'string') return value;
    if (!value || kind !== 'owner' && isPrivate(value) || value.visibility === 'pending') return '';
    return readable(value.value ?? value.text ?? value.label, kind);
  }
  function filtered(items, query, kind) {
    const normalize = text => text.toLocaleLowerCase('zh-CN').replace(/\s+/g, '');
    const q = normalize(query);
    if (!q) return items;
    return items.filter(a => {
      const name = kind !== 'owner' && hiddenName(a) ? '' : readable(a.name, kind);
      const category = readable(publicCategory(a, kind, ''), kind);
      const known = /^(?:不公开的类别|—|(?:分类|类别)：可信设备可见)$|仅本人可见$/.test(category.trim()) ? '' : category;
      return [name, known].some(text => normalize(text).includes(q));
    });
  }
  const privateApps = () => (data?.items || []).filter(hiddenName);
  function hiddenApps(searching) {
    // 新私事规则：访客侧不再画“其中 N 个应用的名称仅本人可见”这把应用名锁。
    void searching; return '';
  }
  function appRow(a) {
    const name = a.name, field = name != null && typeof name === 'object', hidden = hiddenName(a) && (viewer !== 'owner' || name == null);
    const rowMark = isPrivate(a) && !isPrivate(name) && name?.visibility !== 'pending' && name?.rewrite !== 'pending';
    // 后台在这一行标了 visitor_labels（应用名换了说法：name=rewritten）的，名字旁挂签；本人版、访客版都挂“对外换了说法”（M930），“访客看不到”只本人版挂
    const mark = (field && !rowMark ? '' : U.visibilityNote(a, viewer, a.hidden_what || '应用名')) || U.visitorLabel(a, ['$', 'name'], '应用名', viewer);
    const label = hidden && rowMark ? '' : field ? U.fieldHtml(name, { name: '应用名', kind: viewer, tag: !mark }) : U.trustText(U.sp(name ?? blank()), viewer);
    // 不在装机清单的应用也可能有类别或时间；保留真正读到的值，缺项在对应表格里说清（M380）。
    const outside = a.in_inventory === false;
    const category = publicCategory(a, viewer, read?.readFailed || a.read_error || a.q === 'unknown'
      ? blank(a.category_gap || '这次未能读取应用类别') : U.isStale(a) ? '分类记录已过期' : '未分类');
    return `<tr><td>${label ? `<b>${label}</b>` : ''}${mark ? ` <span class="phone-mark">${mark}</span>` : ''}${outside ? ' <span class="phone-mark">不在装机清单</span>' : ''}</td>
      ${column('category') ? `<td>${U.fieldHtml(typeof category === 'string' ? U.sp(category) : category, { name: '类别', kind: viewer })}</td>` : ''}${column('usage_seconds') ? `<td>${usageHtml(a)}</td>` : ''}${column('installed_at') ? `<td>${esc(a.installed_at_hidden ? '' : a.installed_at_label || (a.installed_at ? stamp(a.installed_at) : a.installed_at_gap || '安装时间没读到'))}</td>` : ''}${column('updated_at') ? `<td>${esc(a.updated_at ? stamp(a.updated_at) : '最近更新时间没读到')}</td>` : ''}</tr>`;
  }
  // 使用时长没有值时，当前回包不能证明这个应用没打开过。
  function blanks(items) {
    // 装机清单里有、但安装时间被认成默认值的（有“最近更新”）；装机清单里没有、只在用量记录里出现的（两样时间都没有）。
    const preset = column('installed_at') ? items.filter(a => a.installed_at_missing && !a.installed_at_hidden && !a.installed_at_label && !a.installed_at && a.updated_at && a.in_inventory !== false).length : 0;
    const marked = items.some(a => a.in_inventory != null) ? items.filter(a => a.in_inventory === false).length : null;
    const outside = marked ?? (data?.total != null && (data?.loaded ?? items.length) > data.total ? (data.loaded ?? items.length) - data.total : 0);
    const noUsage = column('usage_seconds') ? items.filter(a => a.usage_seconds == null).length : 0;
    const since = data?.usage_from ? stamp(data.usage_from) : '';
    const lines = [preset && `装机清单里安装时间写“安装时间没读到”的 ${preset} 个：手机给它们报的是出厂或系统统一写入的默认时间，看不出真正哪天装的。`,
      outside && `标“不在装机清单”的 ${outside} 个（系统应用或应用分身）是从近 7 天用量里补出来的行，不算进现装总数；装机总数只算主用户自己装的非系统应用。这些行另有凭据时才补上类别、安装和更新时间；确认已经卸载的不放进当前这张表，以前的用量照留。`,
      noUsage && `写“使用时长没读到”的 ${noUsage} 个：${since ? `${since} 起，` : ''}用量没采到，不等于没打开过。`].filter(Boolean);
    return lines.map(line => `<p class="use-note">${esc(line)}</p>`).join('');
  }
  function render() {
    const partial = data?.q === 'partial';
    U.html($('head'), U.status(data).lamp + U.head(data?.total == null ? '全部应用' : `装了 ${isPartial(data, 'total') ? '至少 ' : ''}${data.total} 个应用`, { lamp: false }));
    const items = data?.items, hasUsage = items?.some(a => a.usage_seconds != null), searching = Boolean(search.value.trim());
    const allMissing = items?.length && !hasUsage;
    let usageGap = data?.usage_gap || '';
    if (pcOffline() && (usageGap || allMissing)) usageGap = allMissing ? '这份清单没有保存应用使用时长。' : '部分应用的使用时长没存下来，连上后补上。';
    else if (allMissing && typeof usageGap === 'string') {
      if (usageGap === '记录的统计时段不完整，缺少用量的应用留空') usageGap = '用时统计时段不完整。';
      if (usageGap === '部分应用的用量没有记录') usageGap = '';
      usageGap = [usageGap, '清单里所有应用的使用时长都没读到。'].filter(Boolean).join(' ');
    }
    const gap = partial && data.gap || usageGap, stateNote = U.fieldHtml(data?.stale_text || U.staleText(data), {name:'清单截止时间', kind:viewer});
    $('partial').hidden = !(gap || stateNote); U.html($('partial'), (stateNote && gap ? stateNote+' · ' : stateNote) + (gap ? U.trustText(gap, viewer) : ''));
    const rows = items == null ? null : filtered(byUsage(items), search.value, viewer);
    const displayed = rows?.slice(0, shown), remaining = (rows?.length ?? 0) - (displayed?.length ?? 0);
    $('ordering').textContent = items == null && pcOffline() ? '' : `${orderText(data)}${hasUsage && data.usage_from && data.usage_to ? ` · ${stamp(data.usage_from)}—${stamp(data.usage_to)}` : ''}`;
    // 装了几个读 total（装机清单）；表里的行数读 loaded，多出来的是装机清单不列、只在用量记录里出现的应用。
    const loaded = data?.loaded ?? items?.length, extra = data?.total != null && loaded > data.total ? loaded - data.total : 0;
    const total = data?.total == null ? `已读到 ${loaded} 个` : extra ? `表里 ${loaded} 个（装机清单 ${data.total} 个，另 ${extra} 个只在用量记录里）` : `${isPartial(data, 'total') ? '至少' : '共'} ${data.total} 个`;
    $('count').textContent = rows == null ? '' : `${searching ? `找到 ${rows.length} 个` : total}，当前显示 ${displayed.length} 个`;
    const sheet = list => `<div class="phone-apps__sheet"><table class="phone-apps__table"><thead><tr><th scope="col">应用</th>${column('category') ? '<th scope="col">类别</th>' : ''}${column('usage_seconds') ? '<th scope="col">使用时长</th>' : ''}${column('installed_at') ? '<th scope="col">安装时间</th>' : ''}${column('updated_at') ? '<th scope="col">最近更新</th>' : ''}</tr></thead><tbody>${list.map(appRow).join('')}</tbody></table></div>`;
    const content = rows == null ? `<p class="use-note">${!data && !pcOffline() && !read?.readFailed && !['none', 'gone'].includes(read?.phase) ? U.waitLine(U.waitWord, '应用列表') : esc(blank(data?.gap))}</p>` : !rows.length
      ? `<p class="use-note">${searching ? `${partial ? '已读到的应用中' : ''}没有匹配的应用` : partial ? esc(blank(data.gap)) : '没有应用'}</p>`
      : sheet(displayed) + (remaining ? `<button type="button" class="more" data-app-more>再看 ${Math.min(30, remaining)} 个（还有 ${remaining} 个应用） ›</button>` : '') + blanks(items);
    U.html($('apps-list'), content, false);
    for (const cell of $('apps-list').querySelectorAll('td')) cell.title = cell.textContent.trim();
    if (items == null) { $('ordering').textContent = ''; $('count').textContent = ''; }
    const hidden = hiddenApps(searching); $('hidden').hidden = !hidden; $('hidden').textContent = hidden;
  }
  search.addEventListener('input', () => { shown = 30; render(); });
  $('apps-list').addEventListener('click', e => { if (e.target.closest('[data-app-more]')) { shown += 30; render(); } });
  L.add(hero);
  const headRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(1), name: '全部应用' });
  const listRead = U.reading($('apps-list'), { ghost: U.ghost.rows(4), name: '应用列表', slow: false, retry: true });
  const bar = U.topbar({ ask: () => `请看手机全部应用${data?.total == null ? '' : `，${isPartial(data, 'total') ? '至少' : '共'} ${data.total} 个`}${search.value.trim() ? `，搜索“${search.value.trim()}”` : ''}，说明现在的情况。` });
  function lightUp() { if (!lit) { lit = true; L.lightUp([hero]); } }
  window.Live.watch('phone/apps', null, {
    phase(s) { read = s; if (s.data == null) { headRead.set(s); listRead.set(s); } },
    data(d, meta) {
      read = meta; data = d; viewer = meta.viewer?.kind || 'public'; render(); headRead.done(); listRead.done();
      L.tone(hero, d); lightUp();
    },
    link(s) {
      read = s;
      bar?.set(s); L.offline(s.offline);

      if (linkOff !== !!s.offline) { linkOff = !!s.offline; if (data) render(); }
      if (s.data == null && ['none', 'gone'].includes(s.phase)) {
        render(); headRead.done(); listRead.done(); L.tone(hero, data); lightUp();
      }
      [hero.querySelector('.card__body'), $('apps-list').parentElement].forEach(el => U.blockNote(el, s));
    },
  });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
