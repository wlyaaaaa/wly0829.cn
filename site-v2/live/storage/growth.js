(() => {
  const U = window.LiveUI, K = window.StorageKit, { size } = K;
  function growthDays(item, volume, d) {
    const daily = new Map(volume ? K.trail(volume, d, true).filter(p => p[1] != null).map(p => [K.dayId(p[0]), p]) : []);
    return (item.days || []).map(day => {
      if (day.growth != null) return day;
      const previousDate = K.dayId(Date.parse(day.date + 'T00:00:00+08:00') - K.DAY);
      const current = daily.get(day.date), previous = daily.get(previousDate);
      if (!current || !previous) return { ...day,
        gap: current ? '缺前一天可比的空闲读数' : '缺当天可比的空闲读数',
        missing: [!previous && previousDate, !current && day.date].filter(Boolean) };
      return { ...day, at: new Date(current[0]).toISOString(), growth: previous[1] - current[1], fromFree: true };
    });
  }
  function dailyGrowth(growth7, kind, d) {
    const { visible: items, hidden } = K.splitRows(growth7?.items, kind);
    if (!items.length && !hidden) return '';
    const withheld = K.hiddenRows(hidden, '磁盘增长记录', '磁盘名称、增长量和说明');
    const totals = items.map(x => {
      const volume = d?.volumes?.find(v => K.letter(v) === K.letter(x));
      const days = growthDays(x, volume, d);
      const note = x.note === '没有记录' ? '' : x.note;
      return { ...x, days, note, total: days.length === 7 && days.every(row => Number.isFinite(row.growth)) ? days.reduce((n, row) => n + row.growth, 0) : null };
    });
    totals.sort((a, b) => (b.total ?? -Infinity) - (a.total ?? -Infinity));
    const volumeName = x => U.esc(K.volName(x, kind));
    const signed = n => `${n > 0 ? '+' : ''}${U.esc(size(n))}`;
    const notes = new Map();
    for (const x of totals) {
      if (!x.note) continue;
      if (!notes.has(x.note)) notes.set(x.note, []);
      notes.get(x.note).push(x);
    }
    const shared = [...notes].map(([note, volumes]) => {
      const text = K.field(note, '增长说明', kind).replace(/^从(\d{4}-\d{2}-\d{2})开始记/, '按当前容量统计的用量记录始于 $1');
      return `<p class="row__sub">${volumes.length === totals.length ? '' : `${volumes.map(volumeName).join('、')} · `}${U.esc(text)}</p>`;
    }).join('');
    const dates = [...new Set(totals.flatMap(x => x.days.map(day => day.date)))].sort();
    const heading = totals.map(x => `<th scope="col"><i style="background:${K.hue(x)}"></i>${volumeName(x)}</th>`).join('');
    const cell = (x, date) => {
      const day = x.days.find(row => row.date === date);
      if (!day) return '<td><small>当天没有记录</small></td>';
      const gap = day.missing?.length === 2 ? '两天都没有可比的空闲读数' : day.gap;
      const value = day.growth == null ? `<small>${U.esc(gap)}${day.missing ? `（${U.esc(day.missing.join('、'))}）` : ''}</small>` : signed(day.growth);
      return `<td>${day.fromFree ? '<small>推算</small>' : ''}${value}${day.at ? `<small class="st-time">截至 ${U.esc(U.cutoffStamp(day.at))}</small>` : ''}</td>`;
    };
    const rows = dates.map(date => `<tr><th scope="row">${U.esc(date)}</th>${totals.map(x => cell(x, date)).join('')}</tr>`).join('');
    const summary = totals.map(x => `<td>${x.total == null ? '<small>七天记录未齐</small>' :
      (x.days.some(day => day.fromFree) ? '<small>含推算</small>' : '') + signed(x.total)}</td>`).join('');
    return `<h3 id="growth-title">近 7 天增长 · 各盘每日净增</h3>
      <table class="st-growth-days" aria-labelledby="growth-title"><thead><tr><th scope="col">日期</th>${heading}</tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><th scope="row">七天合计</th>${summary}</tr></tfoot></table>
      ${withheld ? `<p class="pj-note">${U.esc(withheld)}</p>` : ''}${totals.some(x => x.days.some(day => day.fromFree)) ? '<p class="row__sub">标有「推算」的净增，用前一天最后读到的空闲量减去当天的。空闲量也取自自动清理回执。</p>' : ''}${shared}`;
  }
  function render(categories, kind, growth7, categoryNote, readings) {
    const host = document.getElementById('category-growth');
    if (!host) return;
    const daily = dailyGrowth(growth7, kind, readings);
    const note = categoryNote ? `<p class="pj-note">${U.esc(K.field(categoryNote, '分类增长说明', kind))}</p>` : '';
    K.put(document.getElementById('growth-table'), daily);
    const dailyLink = daily ? '<details class="st-detail" data-key="growth"><summary class="live-disclosure" aria-controls="growth-box">近 7 天增长 · 查看各盘每日净增</summary></details>' : '';
    const comparable = (categories || []).filter(c => !c.growth_excluded);
    const measured = comparable.filter(c => Number.isFinite(c.growth)).sort((a, b) => b.growth - a.growth);
    const top = measured[0], missing = comparable.length - measured.length;
    const name = c => U.esc(K.field(c.name || c.label, '分类名称', kind));
    const span = c => c.growth_from && c.growth_to ? `${U.date(c.growth_from)} 至 ${U.date(c.growth_to)}` : '';
    const group = (label, sign) => {
      const rows = measured.filter(c => c.growth * sign > 0);
      if (!rows.length) return '';
      if (sign < 0) rows.reverse();
      return `<p class="row__sub">${label}</p><ul class="rows">${rows.slice(0, 3).map(c => `<li class="row row--flat">
        <p class="row__main"><a href="#cleanup-${encodeURIComponent(c.id)}">${name(c)}</a>
        <span class="row__meta">${sign > 0 ? '+' : ''}${U.trafficBytes(c.growth)}</span></p>
        <p class="row__sub">${span(c)}</p></li>`).join('')}</ul>`;
    };
    const groups = group('增加最多', 1) + group('减少最多', -1);
    const result = !top ? '' : top.growth > 0 ? `${name(top)} 多占 ${U.trafficBytes(top.growth)}，在已比较的类别中最多`
      : measured.some(c => c.growth < 0) ? '已比较的类别都没有增加' : '已比较的类别占用都没变';
    const cutoff = top?.growth > 0 && U.cutoffStamp(top.growth_to);
    const heading = top ? `近 7 天 · ${result}（${span(top) || '没有记录对比日期'}${cutoff ? `，截至 ${cutoff}` : ''}）` : '';
    const overview = groups ? `<details class="st-detail" data-key="growth-rank"><summary class="live-disclosure">${heading}</summary>${groups}</details>`
      : heading ? `<p class="pj-note">${heading}</p>` : '';
    K.put(host, overview + (note || (missing ? `<p class="pj-note">近 7 天还缺 ${missing} 类的对比读数</p>` : '')) + dailyLink);
  }
  document.getElementById('category-growth').addEventListener('click', e => {
    const link = e.target.closest('a[href^="#cleanup-"]');
    if (!link) return;
    const row = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!row) return;
    const more = document.getElementById('categories-more');
    if (row.closest('#categories-rest') && more.getAttribute('aria-expanded') !== 'true') more.click();
    row.querySelector('details').open = true;
    e.preventDefault();
    row.scrollIntoView({ block: 'center' });
  });
  function supplementUsage(category, volumes, kind, nextAt) {
    if (category.bytes != null) return category;
    const recovery = category.id === 'recovery_versions';
    const parts = volumes.filter(v => recovery ? ['G', 'H'].includes(K.letter(v)) : K.letter(v) !== 'V').flatMap(v =>
      K.splitRows(v.categories, kind).visible.filter(row => row.id === category.id && Number.isFinite(row.bytes))
        .map(row => ({ ...row, drive: K.letter(v) })));
    if (!parts.length) return category;
    const drives = [...new Set(parts.map(row => row.drive))];
    const complete = recovery && drives.length === 2 && parts.every(row => row.complete === true);
    const missingDrive = recovery && drives.length < 2 || parts.some(row => row.complete === false);
    const note = complete ? '合计' : (missingDrive ? '部分盘缺容量记录，合计' : '全盘合计') +
      (U.offline?.() ? '待更新' : nextAt ? U.waitMissing(nextAt) : '待补读数');
    return { ...category, bytes: parts.reduce((sum, row) => sum + row.bytes, 0), complete,
      usage_note: `按 ${drives.join('、')} 盘已量到的${recovery ? '恢复包' : '同类目录'}${note}` };
  }
  window.StorageGrowth = { render, dailyGrowth, growthDays, supplementUsage };
})();
