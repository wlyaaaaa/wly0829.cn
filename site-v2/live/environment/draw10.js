(() => {
  const U = window.LiveUI, DAY = 86400000;
  // 软件变化先摆最近 10 条，底下“再看 N 条（还有 M 条） ›”每点一次多摆 20 条；手里这一页露完、后台还有下一页（next）就接着取（本人 11-25：默认显示一部分，可以慢慢展开，M932）。
  // 标题天数照回包的 window 写（现在给 7 天就写 7 天，后台改成近 90 天就跟着变）；记录起点晚于窗口起点一天以上才写“从几号起才有”，写法同手机页（M911）。
  const FIRST = 10, STEP = 20, RESOURCE = 'projects/pcconfig/records', QUERY = { section: 'software_changes' };
  let shown = FIRST, last = null, paging = false, pageFailed = false;
  const span = d => { const a = Date.parse(d?.window?.from), b = Date.parse(d?.window?.to); return Number.isFinite(a) && Number.isFinite(b) && b > a ? Math.floor((b - a) / DAY) + 1 : 7; };
  const dayKey = at => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(at));
  const dateText = text => {
    const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Shanghai' }).format(new Date(window.Live.now?.() || Date.now()));
    return String(text ?? '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, day => day.startsWith(year + '-') ? day.slice(5) : day)
      .replace(/从\s*((?:\d{4}-)?\d{2}-\d{2})\s*开始记/g, '从 $1 开始记');
  };
  // 连着缺的日子并成“A 到 B”
  const ranges = list => [...new Set(list)].sort().reduce((out, day) => {
    const tail = out.at(-1);
    if (tail && Date.parse(day) - Date.parse(tail[1]) === DAY) tail[1] = day; else out.push([day, day]);
    return out;
  }, []).map(([a, b]) => a === b ? a : `${a} 到 ${b}`);
  // 记录从哪天起才有；窗口里起点之后零星缺的日子另写一句（起点之前那一大段由第一句说清，不逐日列）
  function coverage(d) {
    const start = Date.parse(d?.window?.from), first = Date.parse(d?.coverage?.from);
    const late = Number.isFinite(start) && Number.isFinite(first) && first - start >= DAY;
    const firstDay = late ? dayKey(first) : '';
    const inner = (Array.isArray(d?.missing_dates) ? d.missing_dates : []).filter(x => typeof x === 'string' && (!late || x > firstDay));
    const recordedFrom = late ? [U.date(d.coverage.from), U.time(d.coverage.from)].filter(Boolean).join(' ') : '';
    const note = late ? `软件变化从 ${recordedFrom} 开始记，之前的没有记录。` : '';
    return { late, note,
      inner: inner.length ? `${ranges(inner).join('、')} 那几天没抓到` : '' };
  }
  const visible = (d, viewer) => d.items.filter(r => r.visibility !== 'owner' || viewer === 'owner');
  // 每周件数（本人 12-04 ENVCHANGES1204 选 B：左边一列变化，右边一周一根小柱）。后台只在第一页给，字段名只在这里写：
  // [{ from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', count: 整数或 null }]，北京时间周一到周日、旧到新，头尾两周可能不满 7 天；
  // 整周早于记录起点的是 null（画斜纹“没记录”），0 是有过观察的那周未列出变化，确认无装卸还要查整段覆盖。周数不固定（13 或 14），没有这个字段就不画图、列表铺满整宽。
  const WEEKLY = 'weekly';
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  function weeks(d) {
    const list = Array.isArray(d?.[WEEKLY]) ? d[WEEKLY] : [];
    const ok = list.filter(w => DAY_RE.test(w?.from) && DAY_RE.test(w?.to) && (w.count === null || Number.isInteger(w.count) && w.count >= 0));
    return ok.length && ok.length === list.length ? ok : null;
  }
  function softwareName(r) {
    const versions = [...new Set([r.previous_version, r.version].filter(Boolean))];
    const suffix = typeof r.name === 'string' && versions.map(v => ' ' + v).find(v => r.name.endsWith(v));
    return { name: suffix ? r.name.slice(0, -suffix.length) : r.name, versions };
  }
  function weeklyChart(d, items) {
    const list = weeks(d);
    if (!list) return '';
    const year = new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Shanghai' }).format(new Date(window.Live.now?.() || Date.now()));
    const n = list.length, end = n - 1, md = day => day.startsWith(year + '-') ? day.slice(5) : day;
    const first = list.findIndex(w => w.count !== null);
    const startYear = first >= 0 ? list[first].from.slice(0, 4) : year;
    const month = day => `${day.slice(5, 7) === '01' && day.slice(0, 4) !== startYear ? `${day.slice(0, 4)}年` : ''}${+day.slice(5, 7)} 月`;
    const tracks = first > n / 5
      ? `repeat(${first}, minmax(0, 1fr)) repeat(${n - first}, minmax(0, ${4 * first / (n - first)}fr))`
      : `repeat(${n}, minmax(0, 1fr))`;
    const range = w => w.from === w.to ? md(w.from)
      : w.from.slice(0, 4) !== w.to.slice(0, 4) ? `${w.from} 到 ${w.to}` : `${md(w.from)} 到 ${md(w.to)}`;
    const counted = list.map(w => w.count).filter(c => c !== null), max = Math.max(0, ...counted);
    const today = dayKey(window.Live.now?.() || Date.now()), thisWeek = list[end].from <= today && today <= list[end].to;
    // 标数的柱：最高那根（并列取最近的）和最新这周
    const peak = max > 0 ? list.findLastIndex(w => w.count === max) : -1;
    const startDay = Number.isFinite(Date.parse(d?.coverage?.from)) ? dayKey(d.coverage.from) : '';
    const lastDay = Number.isFinite(Date.parse(d?.coverage?.to)) ? dayKey(d.coverage.to) : '';
    const coverageKnown = startDay && lastDay && Array.isArray(d.missing_dates);
    const changeText = w => {
      if (w.count === null) return '没采到软件变动';
      if (w.count !== 0 || !coverageKnown) {
        const rows = items.filter(r => w.from <= r.date && r.date <= w.to);
        const names = rows.length === w.count && rows.every(r => typeof r.name === 'string' && r.name.trim())
          ? new Set(rows.map(r => softwareName(r).name.trim())).size : 0;
        return `${w.count} 条变化${names ? `（涉及 ${names} 个软件）` : ''}`;
      }
      const fullyObserved = startDay <= w.from && w.to <= lastDay && !d.missing_dates.some(day => w.from <= day && day <= w.to);
      return fullyObserved ? '没装卸软件' : '没采到软件变动';
    };
    // 连着的 null 并成一段斜纹
    const holes = list.reduce((out, w, i) => {
      if (w.count !== null) return out;
      const tail = out.at(-1);
      if (tail && tail[1] === i - 1) tail[1] = i; else out.push([i, i]);
      return out;
    }, []).map(([a, b]) => {
      const len = b - a + 1, beforeStart = startDay && list[b].to < startDay;
      const text = beforeStart ? `${md(startDay)} 前没采到软件变动` : len >= 2 ? '没采到软件变动' : '';
      return `<span class="env-weekly__hole" style="grid-column:${a + 1} / ${b + 2}">${text ? `<span>${text}</span>` : ''}</span>`;
    });
    const cols = list.map((w, i) => {
      const tip = `${range(w)} · ${changeText(w)}`;
      if (w.count === null) return `<span class="env-weekly__col" style="grid-column:${i + 1}" title="${U.esc(tip)}"></span>`;
      const now = i === end, label = (i === peak || now) && (w.count > 0 || now) ? `<b>${w.count}</b>` : '';
      const bar = w.count > 0 ? `<i style="--h:${(w.count / max * 100).toFixed(2)}"></i>` : '<i class="is-zero"></i>';
      return `<span class="env-weekly__col${now ? ' is-now' : ''}" style="grid-column:${i + 1}" title="${U.esc(tip)}">${label}${bar}</span>`;
    });
    // 横轴只写几个字：每月 1 号所在那周写“N 月”，最后一根写“本周”；挨太近的让开
    const ticks = [];
    list.forEach((w, i) => {
      if (w.count === null) return;
      const text = i === end ? (thisWeek ? '本周' : md(w.from)) : i === first ? month(w.from) : w.from.slice(8) === '01' ? month(w.from) : w.from.slice(5, 7) !== w.to.slice(5, 7) ? month(w.to) : '';
      if (!text) return;
      if (i !== end && (ticks.length && i - ticks.at(-1)[0] < 3 || end - i < 2)) return;
      ticks.push([i, text]);
    });
    const said = list.filter(w => w.count !== null).map(w => `${range(w)} ${changeText(w)}`).join('，');
    const hidden = holes.length ? `；${list.filter(w => w.count === null).length} 周没记录` : '';
    return `<figure class="env-weekly" style="--weekly-tracks:${tracks}"><figcaption>近 ${span(d)} 天每周软件变化条数${thisWeek && list[end].count > 0 ? ` · 本周 ${changeText(list[end])}` : ''}</figcaption>` +
      `<div class="env-weekly__plot" role="img" aria-label="${U.esc(said + hidden)}">${holes.join('')}${cols.join('')}</div>` +
      `<div class="env-weekly__x" aria-hidden="true">${ticks.map(([i, t]) => `<span style="grid-column:${i + 1}"${i === end && thisWeek ? ' class="is-now"' : ''}>${t}</span>`).join('')}</div></figure>`;
  }
  function changes(d, viewer, limit = Infinity) {
    if (!Array.isArray(d?.items) || d.visibility === 'owner' && viewer !== 'owner') return '';
    const total = Number.isInteger(d.total) ? d.total : d.next ? null : visible(d, viewer).length;
    const title = `<h2 class="env-heading">近 ${span(d)} 天变化${total == null ? '' : ` · ${total} 条`}</h2>`;
    if (!d.items.length && !weeks(d)) return d.gap ? `${title}<p class="env-note">${U.fieldHtml(typeof d.gap === 'string' ? dateText(d.gap) : d.gap, { name: '软件变化记录', kind: viewer })}</p>` : `${title}<p class="env-note">这一段没有软件变化记录</p>`;
    const items = visible(d, viewer), chart = weeklyChart(d, items);
    const rows = items.map(r => {
      const { name, versions } = softwareName(r);
      const kind = r.kind === 'updated' && versions.length === 2 ? '' : ({ installed: '新装', updated: '升级／版本变化', uninstalled: '卸载' })[r.kind] || r.kind;
      const versionText = versions.map(v => U.fieldHtml(v, { name: '版本', kind: viewer })).join(' → ');
      const nameHtml = U.fieldHtml(name, { name: '软件', kind: viewer });
      // 有小柱图时照 B 图左边一列一句；没有每周件数时按列铺满整宽（日期｜软件｜怎么变｜在哪个盘），不让右边空一大片
      if (chart) return `<p class="row__sub env-change">${U.esc(dateText(r.date))} · ${kind ? `${U.esc(kind)} ` : ''}${nameHtml}${versionText ? ` ${versionText}` : ''}${r.drive ? ` · ${U.esc(r.drive)} 盘` : ''}</p>`;
      const how = [kind && U.esc(kind), versionText].filter(Boolean).join(' ');
      // 窄格里长包名在“.”后折，不从词中间断开
      const breakable = nameHtml.replace(/(^|>)([^<]+)/g, (m, a, t) => a + t.replace(/\.(?=[A-Za-z])/g, '.<wbr>'));
      return `<tr class="env-change"><td>${U.esc(dateText(r.date))}</td><td>${breakable}</td><td>${how}</td><td>${r.drive ? `${U.esc(r.drive)} 盘` : ''}</td></tr>`;
    });
    const head = rows.slice(0, limit);
    // 还没取的下一页：有总数就算进“还有几条”，没有总数也照样给“继续看”
    const unloaded = d.next ? Number.isFinite(d.total) ? Math.max(0, d.total - d.items.length) : null : 0;
    const left = rows.length - head.length + (unloaded || 0), fetch = head.length >= rows.length && unloaded !== 0;
    const label = paging ? U.busyHtml() : pageFailed ? '重试下一页 ›' : left > 0 ? `再看 ${Math.min(STEP, left)} 条（还有 ${left} 条） ›` : '继续看 ›';
    const more = left > 0 || fetch || pageFailed ? `<button type="button" class="more" data-change-more${fetch || pageFailed ? ' data-needs-pc' : ''}${paging ? ' disabled' : ''}>${label}</button>` : '';
    const cover = coverage(d);
    // 起点之前没记录造成的“快照缺口”已由上一句说清；起点之后真缺了日子才照后台原话说
    const gap = d.gap && !(d.q === 'partial' && cover.late && !cover.inner)
      ? d.gap === '所选日期有日快照缺口，无原始安装或更新日期的变化只能确认发生在前后两次观察之间'
        ? '所选日期有几天没拍快照，没有原始日期的变化只知道发生在前后两次查看之间' : d.gap
      : '';
    const note = `<p class="env-note">${U.esc(dateText([cover.late ? cover.note : d.text, d.q === 'stale' && '旧读数', cover.inner, gap].filter(Boolean).join(' · ')))}</p>`;
    const list = chart ? head.join('')
      : `<table class="env-table env-table--changes"><thead><tr><th>日期</th><th>软件</th><th>变化</th><th>位置</th></tr></thead><tbody>${head.join('')}</tbody></table>`;
    return `${title}<div class="env-changes${chart ? ' env-changes--weekly' : ''}"><div class="env-changes__list">${list}${more}${note}</div>${chart}</div>`;
  }
  const host = document.createElement('section'); host.id = 'software-changes'; host.className = 'card grp grp--quiet'; host.hidden = true; document.getElementById('daily-software').after(host);
  const shell = html => `<div class="card__glass glass"><div class="card__body"><div class="grp__chapter">${html}</div></div></div>`;
  let read, linked, attempt = 0, aligning = null;
  const withdrawn = (s, viewer = s?.meta?.viewer?.kind) => s?.publicPaused || s?.data?.withdrawn || s?.meta?.withdrawn || s?.meta?.publicationRevoked ||
    [204, 401, 403, 410].includes(s?.meta?.status) || s?.meta?.viewer?.device === 'invalid' && viewer === 'owner' ||
    s?.data?.visibility === 'owner' && s.meta?.viewer?.kind !== 'owner';
  const changedViewer = (s, viewer) => s?.meta?.viewer?.kind && s.meta.viewer.kind !== viewer &&
    (s.data || [200, 304].includes(s.meta.status));
  function clear() {
    ++attempt;
    last = aligning = null; paging = pageFailed = false;
    read?.done(false); read = null;
    draw();
  }
  function unavailable(state) {
    if (withdrawn(state, last?.viewer) || last && changedViewer(state, last.viewer)) return clear();
    if (Array.isArray(state.data?.items)) {
      // 续页被撤下或没读完后，同一版本的首段也要等读口重新确认才能接手。
      if ((!last || pageFailed) && !paging && state.refreshParts && usable(state)) refresh(state.data, state.meta);
      return;
    }
    if (last) return;
    if (!(['wait', 'slow', 'none', 'gone'].includes(state.phase) || state.meta?.status >= 400)) return;
    if (!read) {
      U.html(host, shell(''));
      read = U.reading(host.querySelector('.grp__chapter'), { name: '软件变化',
        ghost: '<p class="part">软件变化</p>' + U.ghost.rows(3), retry: true });
    }
    host.hidden = false;
    read.set(state);
  }
  function draw() {
    const html = last ? changes(last.d, last.viewer, shown) : ''; host.hidden = !html; U.html(host, html ? shell(html) : '');
    if (!linked && html && location.hash === '#software-changes') {
      linked = true;
      requestAnimationFrame(() => host.scrollIntoView());
    }
  }
  // 访客首段和续页能走不同渠道。核对软件快照和统计窗口，不拿传输时刻或单页版本作批号。
  const sample = s => s.data.source_at || s.data.at || (s.meta.viewer?.kind === 'public' && s.data.observed_at) || s.meta.at;
  const sameBatch = (a, b) => a.meta.viewer?.kind === b.meta.viewer?.kind &&
    (a.meta.viewer?.kind === 'public' || U.listAudience(a.meta) === U.listAudience(b.meta) && a.meta.visitorAt === b.meta.visitorAt) &&
    (sample(a) || a.data.observed_at) && sample(a) === sample(b) && a.data.observed_at === b.data.observed_at &&
    a.data.window?.from === b.data.window?.from && a.data.window?.to === b.data.window?.to && a.data.total === b.data.total;
  const usable = s => Array.isArray(s?.data?.items) && !s.readFailed && !s.meta?.readFailed &&
    [200, 304].includes(s.meta?.status) && !s.meta.generationRetryFailed && !withdrawn(s);
  function refresh(data, meta) {
    const first = { data, meta }, old = last?.first;
    if (withdrawn(first, meta.viewer?.kind)) return clear();
    if (!Array.isArray(data?.items) || !data.next && data.total > data.items.length) {
      if (last && (withdrawn(first, last.viewer) || changedViewer(first, last.viewer))) clear();
      return;
    }
    const sync = aligning;
    aligning = null;
    const held = old?.data?.next && last.d !== old.data && data?.next && U.listAudience(meta) === U.listAudience(old.meta) &&
      old.meta.rev === meta.rev && old.meta.visitorAt === meta.visitorAt && sameBatch(old, first) &&
      JSON.stringify(old.data) === JSON.stringify(data);
    return fill(first, held ? last.d : data, sync);
  }
  // 手点和后台补读都先在原列表之外接齐，周图只随首段一起换。
  async function fill(first, d, sync) {
    const id = ++attempt, current = () => id === attempt, viewer = first.meta.viewer?.kind;
    const size = data => visible(data, viewer).length;
    const show = data => {
      read?.done(false); read = null;
      last = { d: data, first, viewer }; paging = pageFailed = false; draw();
    };
    if (!d.next || shown <= size(d)) return show(d);
    if (!last || last.viewer !== viewer) show(d);
    if (U.offline?.()) {
      paging = false; pageFailed = { first, d }; draw();
      return;
    }
    paging = true; pageFailed = false; draw();
    let shifted;
    const readPage = async cursor => {
      if (!current()) return null;
      const s = sync?.cursor === cursor && usable(sync.state) && sameBatch(first, sync.state)
        ? sync.state : await window.Live.get(RESOURCE, { ...QUERY, cursor }, undefined, true, first.meta.at, { originSync: !!sync });
      if (!current()) return null;
      if (withdrawn(s, viewer) || changedViewer(s, viewer)) return clear();
      if (usable(s) && sameBatch(first, s)) return s;
      if (s?.again) s.again.then(() => { if (current() && pageFailed) fill(first, d); });
      if (s?.meta?.generationRetryFailed || s?.meta?.error === 'live_invalid_cursor' || usable(s)) shifted = { cursor, state: s };
      return null;
    };
    const full = await U.refillList({ data: d, meta: first.meta }, () => shown, readPage, current, size);
    if (!current()) return;
    if (full && (full.next || !Number.isInteger(full.total) || full.items.length === full.total))
      return show({ ...first.data, items: full.items, next: full.next });
    if (shifted && !sync) {
      // 新首段一般由订阅先接手；相同版本没触发回调时在这里续读。只重新对齐一次。
      aligning = shifted;
      const head = await window.Live.get(RESOURCE, QUERY, undefined, true, undefined, { originSync: true }).catch(() => null);
      if (aligning === shifted) aligning = null;
      if (!current()) return;
      if (withdrawn(head, viewer) || changedViewer(head, viewer)) return clear();
      if (usable(head)) return fill(head, head.data, shifted);
    }
    paging = false; pageFailed = { first, d }; draw();
  }
  host.addEventListener('click', e => {
    const btn = e.target.closest('[data-change-more]');
    if (!btn || btn.disabled || paging) return;
    if (!pageFailed) shown += STEP;
    const { first, d } = pageFailed || last;
    fill(first, d);
    host.querySelector('[data-change-more]')?.focus({ preventScroll: true });
  });
  function mount() {
    host.hidden = false;
    U.html(host, shell('<p class="part">软件变化</p>' + U.waitCell(U.waitWord)));
    if (location.hash === '#software-changes') requestAnimationFrame(() => host.scrollIntoView());
    U.near(host, () => window.Live.watch(RESOURCE, QUERY, {
      data: refresh, link: unavailable,
    }), false, 1000);
  }
  window.EnvironmentDraw10 = { changes, weeks, mount };
})();
