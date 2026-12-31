// 存储：页首一句话（存储页自己判断最要紧的事），自动清理大卡（cleanup.js）、每块盘合并卡（disks.js），下面一排小卡。
(() => {
  'use strict';
  const U = window.LiveUI, Light = window.LiveLight, K = window.StorageKit, $ = id => document.getElementById(id), { esc, sp } = U;
  U.date = window.LiveChart.date;
  const params = new URLSearchParams(location.search), hero = $('hero');
  const route = href => { const url = new URL(href, location.href); if (params.has('fixture')) url.searchParams.set('fixture', params.get('fixture')); return url.pathname + url.search + url.hash; };
  document.querySelectorAll('.stage a[href^="/live/"]').forEach(a => { a.href = route(a.getAttribute('href')); });
  document.querySelector('[data-back]').addEventListener('click', U.restoreBack);
  Light.add(hero); document.querySelectorAll('.l2-board .card').forEach(card => Light.add(card));
  let storage = null, viewer = 'public', lit = false;
  let nextAt, readFailed, refreshing;
  const field = (value, label) => K.field(value, label, viewer);
  const waitMissing = (item, key, reason, block) => refreshing && !readFailed && !U.offline?.()
    ? (block ? U.waitLine(U.waitWord, '数据库规模') : U.waitCell(U.waitWord, key || '读数'))
    : K.waitMissing(nextAt, readFailed ? null : item, key, viewer, readFailed ? '' : reason, readFailed);
  const fieldDisplay = (text, item, key) => text ? U.visitorPrivateText(text, viewer) || esc(text) : waitMissing(item, key);
  const htmlField = (value, label) => esc(field(value, label));
  const keepTotal = html => html.replace(/全盘(?:合计)?|合计/g, '<span style="white-space:nowrap">$&</span>');
  const hiddenCount = (id, text) => { $(id).textContent = text; $(id).hidden = !text; };
  function fieldValue(value, label, format) {
    const text = field(value, label), raw = K.raw(value);
    return text && !K.isPlaceholder(text) && Number.isFinite(raw) ? format(raw) : text;
  }
  const missed = '这块没存下来，连上后补上。';
  const loadingRow = '<p class="pj-note">' + U.waitWord + '</p>';
  const homeRead = U.reading(hero.querySelector('.card__body'), { ghost: '', retry: true });
  const cardRead = (id, name) => U.reading($(id).closest('.grp__chapter'), { ghost: loadingRow, name, retry: true });
  const storageReads = [homeRead, cardRead('cleanup-body', '自动清理'), cardRead('disks-box', '每块盘'),
    cardRead('categories', '按用途'), ...['storage-totals', 'database-summary', 'disk-health', 'cloud-draw10'].map(id => cardRead(id))];
  const rank = document.createElement('ul');
  rank.className = 'vz-rank__list';
  $('ssd-rank').classList.add('vz-rank', 'vz-rank--pill');
  // 排行先露 4 个，底下“再看 20 个”每点一次多摆 20 个，摆到底按钮就没了（L1；本人 11-26 02:12：默认展开一部分，多了点一次再展开一部分，一直能展开到底）。
  // 回包一次给全表（这次 208 行），不用再向后台分批取。
  const RANK_FIRST = 4, RANK_STEP = 20;
  let rankShown = RANK_FIRST, rankRows = [], rankEmpty = [];
  const rankMore = document.createElement('button');
  rankMore.type = 'button'; rankMore.className = 'more'; rankMore.hidden = true;
  $('ssd-rank').append(rank, rankMore);
  function drawRank() {
    const left = rankRows.length - rankShown;
    U.list(rank, rankRows.length ? rankRows.slice(0, rankShown) : rankEmpty);
    rankMore.hidden = left <= 0;
    U.html(rankMore, left > RANK_STEP ? `再看 ${RANK_STEP} 个（还有 ${left} 个） <span class="more__chev">›</span>` : `再看剩下 ${left} 个 <span class="more__chev">›</span>`);
  }
  rankMore.addEventListener('click', () => { rankShown += RANK_STEP; drawRank(); });
  const ssdRead = cardRead('ssd-panel', '程序写入量排行');
  const ssdMore = $('ssd-more'), ssdTable = $('ssd-table');
  const ssdOpen = () => ssdMore.getAttribute('aria-expanded') === 'true';
  let drawSsdTable;
  // 收起时新回包只准备下次绘制，展开后照常更新。
  U.fold(ssdMore, $('ssd-box'), () => { drawSsdTable?.(); return false; }, true);
  const ssdMoreLabel = () => U.html(ssdMore, ssdOpen() ? '收起原表 ‹' : '展开原表 ›');
  ssdMore.addEventListener('click', ssdMoreLabel);
  // 旁边的长列表或另一张表可能把刚点开的表推到屏外。只跟这次点击，不跟刷新或恢复展开状态。
  document.querySelector('.st-overview').addEventListener('click', event => {
    const trigger = event.target.closest('#ssd-more, #category-growth summary[aria-controls]');
    if (!event.isTrusted || !trigger) return;
    const box = $(trigger.getAttribute('aria-controls')), y = scrollY;
    requestAnimationFrame(() => {
      if (scrollY !== y || !(trigger === ssdMore ? ssdOpen() : trigger.parentElement?.open)) return;
      if (box.querySelector('h3')?.getBoundingClientRect().top >= innerHeight)
        box.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  });
  const storageColumns = (table, rows) => table?.columns?.length && table.columns.every(key => typeof key === 'string')
    ? [...table.columns] : Object.keys(rows[0] || {}).filter(key => !['rewrite', 'content_locked', 'visibility', 'public', 'hidden'].includes(key));
  const columnLabel = key => key === '进程' ? '进程名称' : key.replace(/\s*\([^)]+\)$/, '').replace(/\s*IOPS/, '每秒读写次数');
  const ssdTotals = { '平均写速 (MB/s)': '累计写入 (GB)', '平均读速 (MB/s)': '累计读取 (GB)' };
  function renderssd(table) {
    const tableLocked = viewer !== 'owner' && K.locked(table);
    const { visible: rows, hidden } = K.splitRows(tableLocked ? [] : table?.rows, viewer);
    hiddenCount('ssd-private', tableLocked ? '程序读写排行内容仅本人可见' : K.hiddenRows(hidden, '程序读写记录', '进程名称、读写数据和程序路径'));
    const { sampleNote, sampleCount, sampleSeconds } = window.StorageDraw10;
    const seconds = sampleSeconds(table);
    const rateValue = (row, key) => {
      const label = columnLabel(key), source = row[ssdTotals[key]];
      const placeholder = [field(source, label), field(row[key], label)].find(K.isPlaceholder);
      const total = K.raw(source);
      return placeholder || (seconds && Number.isFinite(total) ? `${K.size(total * K.GiB / seconds, 2)}/s` : '');
    };
    const value = (row, key) => key in ssdTotals ? rateValue(row, key) :
      fieldValue(row[key], columnLabel(key), n => key.endsWith('(MB/s)') ? `${K.size(n * K.MiB, 2)}/s`
        : key.endsWith('(GB)') ? bytes(n * K.GiB, row, key) : String(Number(n.toFixed(Math.abs(n) < 10 ? 2 : 1))));
    const written = '累计写入 (GB)';
    const amounts = rows.map(row => fieldValue(row[written], columnLabel(written), n => n)).map(n => Number.isFinite(n) ? n : 0);
    const max = Math.max(1, ...amounts);
    const ranked = rows.map((row, i) => {   // 两版同一套（本人禁令 11-24 14:16）：两版排行一样长
      const name = field(row['进程'], '进程名称') || '程序', shown = value(row, written);
      const color = window.LiveViz.hues[['teal', 'violet', 'pink', 'blue'][i % 4]];
      return { key: `${name}:${i}`, cls: 'vz-rank__row', html: `<span class="vz-rank__bar" aria-hidden="true"><i style="--c:${color};--v:${Math.max(amounts[i] / max, 0)}"></i></span><span class="vz-rank__name"><span class="vz-rank__label">${fieldDisplay(name)}</span></span><span class="vz-rank__v">${fieldDisplay(shown, row, written)}</span>` };
    });
    rankRows = rows.length ? ranked : [];
    const emptySsd = Array.isArray(table?.rows) && Number.isFinite(Date.parse(table.at)) && table.state === 'ok';
    rankEmpty = rows.length || tableLocked || hidden ? [] : [{ key: 'empty', cls: 'vz-rank__row vz-rank__row--empty', html: `<span class="vz-rank__none">${emptySsd ? '还没有程序写入统计' : waitMissing(table)}</span>` }];
    drawRank();
    U.html($('ssd-period'), tableLocked ? '' : esc(field(table?.window?.label, '统计期间').split(/[，,]/)[0]));
    U.html($('ssd-count'), tableLocked ? '' : sampleCount(table, rows.length + hidden, ranked.length));
    drawSsdTable = () => {
      if (!rows.length) return K.put(ssdTable, '');
      const original = storageColumns(table, rows);
      const totals = Object.entries(ssdTotals).flatMap(([rate, total]) => original.includes(total) ? [total, rate] : []);
      const first = [...original.filter(key => key === '进程'), ...totals];
      const columns = [...first, ...original.filter(key => !first.includes(key))];
      const noPath = rows.filter(row => !field(row['程序路径'], '程序路径')).length;
      if (noPath && !columns.includes('程序路径')) columns.push('程序路径');
      const notes = [sampleNote(table),
        seconds ? '读写均速按表内估算累计量除以同一统计区间的秒数。'
          : '缺统计区间的起止时间，读写均速无法计算。',
        noPath && `${noPath} 行没有程序路径。后台合并同名程序时会省略不一致的路径，这次未给各行缺失的原因。`].filter(Boolean);
      const fields = columns.filter(key => key !== '程序路径');
      const label = key => esc(key in ssdTotals ? `全时段${columnLabel(key)}` : table.column_labels?.[key] ?? columnLabel(key));
      const body = rows.map(row => {
        const cells = fields.map(key => `<td>${fieldDisplay(value(row, key), row, key)}</td>`).join('');
        const paths = columns.includes('程序路径') ? `<tr><td class="ssd-path-cell" colspan="${fields.length}"><div>
          <span>${label('程序路径')}</span><span>${fieldDisplay(value(row, '程序路径') || '未给程序路径', row, '程序路径')}</span>
        </div></td></tr>` : '';
        return `<tr>${cells}</tr>${paths}`;
      }).join('');
      K.put(ssdTable, `${notes.map(note => `<p class="pj-note">${esc(note)}</p>`).join('')}<table><thead><tr>${fields.map(key => `<th scope="col">${label(key)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`);
    };
    if (ssdOpen()) drawSsdTable(); else K.put(ssdTable, '');
    ssdMore.hidden = !rows.length;
    ssdMoreLabel();
  }
  const bar = U.topbar({ ask: () => storage && (viewer === 'owner' || !K.locked(storage)) ? `请看实况存储：${K.splitRows(storage.volumes, viewer).visible.map(v => `${volumeName(v, viewer)}还剩${bytes(v.free, v, 'free')}`).join('；')}。请说明现在的情况。` : '' });
  $('hero-note').addEventListener('click', e => {
    const link = e.target.closest('a[href^="#storage-disk-"]');
    const row = link && $(link.hash.slice(1));
    if (row) row.open = true;
  });
  const when = at => at ? `${U.date(at)} ${U.time(at)}` : U.offline?.() ? '' : U.collectionText();
  const isPartial = (item, key) => item?.lower_bound === true || item?.at_least === true || item?.q === 'partial' && (item.partial === undefined || item.partial.includes(key));
  const bytes = (n, item, key) => { const text = n == null ? U.offline?.() ? '' : U.collectionText(item?.label || '', item) : K.size(n); return `${n != null && (item?.at_least || isPartial(item, key) || item?.complete === false && key === 'bytes') ? '至少 ' : ''}${text}`; };
  const volumeName = K.volName;
  const growth = c => fieldValue(c.growth, '分类增长', n => n === 0 ? '近 7 天占用没变'
    : `近 7 天${n < 0 ? '减少' : '增加'} ${U.trafficBytes(Math.abs(n))}`);
  const categoryNote = c => c.gap || (c.bytes != null && isPartial(c, 'bytes') ? '只测到一部分' : '');
  const byteBasis = basis => ({ logical: '按文件大小', allocated: '按磁盘实际占用' })[basis] || '';
  const categoryScope = scope => scope === 'whole_volume' ? '整块盘' : '按登记的目录统计';
  const hasDiskVolumes = disk => Array.isArray(disk.volume) && disk.volume.length > 0 && disk.volume.every(id => typeof id === 'string' && /^[a-z]:?$/i.test(id));
  const hasDiskReading = disk => disk.life_remaining_pct != null || disk.written_tb != null;
  const diskLifeHeading = '<span style="white-space:nowrap">剩余寿命</span>';
  const diskHealthMissing = () => waitMissing(null, null, 'SSD 剩余寿命与累计写入待补读数');
  function renderHealth(disks) {
    const { visible, hidden } = K.splitRows(disks, viewer);
    const rows = visible.filter(hasDiskReading).map(disk => {
      const drives = hasDiskVolumes(disk) ? disk.volume.map(K.letter).join(' + ') + ' 盘' : '';
      const model = field(disk.model, '磁盘型号');
      const name = [drives, model].filter(Boolean).join(' · ') || field(disk.name, '磁盘名称') || 'SSD';
      const life = fieldValue(disk.life_remaining_pct, '剩余寿命', n => `${n}%`);
      // 后台字段是硬件记录的十进制 TB。
      const written = fieldValue(disk.written_tb, '累计写入', n => K.size(n * 1e12));
      const detail = [['剩余寿命', disk.life_remaining_pct_read_at], ['累计写入', disk.written_tb_read_at]]
        .filter(([, at]) => Number.isFinite(Date.parse(at)))
        .map(([label, at]) => `${label} ${when(at)} 读到`).join(' · ');
      return `<tr><th scope="row" title="${esc(detail)}">${esc(name)}</th><td>${fieldDisplay(life, disk, 'life_remaining_pct')}</td><td>${fieldDisplay(written, disk, 'written_tb')}</td></tr>`;
    });
    const gap = visible.find(disk => !hasDiskReading(disk) && hasDiskVolumes(disk) && disk.volume.some(id => K.letter(id) === 'D'))?.health_gap;
    const explain = field(gap, 'D 盘健康读数说明');
    const withheld = K.hiddenRows(hidden, '磁盘健康记录', '磁盘名称、型号、寿命和累计写入');
    K.put($('disk-health'), [
      rows.length && `<table class="st-health"><thead><tr><th scope="col">磁盘</th><th scope="col">${diskLifeHeading}</th><th scope="col">累计写入</th></tr></thead><tbody>${rows.join('')}</tbody></table>`,
      explain && `<p class="pj-note">${esc(K.isPlaceholder(explain) ? explain : `D 盘 · ${explain}`)}</p>`,
      withheld && `<p class="pj-note">${esc(withheld)}</p>`,
      !rows.length && !withheld && !explain && `<p class="pj-note">${diskHealthMissing()}</p>`,
    ].filter(Boolean).join(''));
  }
  // 页首一句话由存储页自己的数据定，轻重顺序：保护名单被删（红）> 自动清理出错或没按时跑（橙）> 有盘 14 天内会满（橙）> 都够用（绿）。
  // 多久满用 StorageKit.forecast（近 14 天空闲的实际变化，和走势图同一条线），不用后台的 days_to_full。
  function headline(d) {
    const alarm = window.StorageCleanup?.alarm(d);
    if (alarm) return alarm;
    const readings = (d?.volumes || []).filter(v => v.state !== 'offline')
      .map(v => ({ v, f: K.forecast(v, d) }));
    if (!readings.length) return null;
    const predicted = readings.filter(x => x.f.days != null).sort((a, b) => a.f.days - b.f.days);
    const t = predicted[0];
    if (t?.f.days < 14) return { tone: K.tone(t.v, t.f), text: `${volumeName(t.v)}${t.f.text} · 还剩 ${K.size(t.v.free)}` };
    const unknown = readings.filter(x => x.f.days == null);
    const unknownNames = unknown.map(x => volumeName(x.v, viewer)).filter(Boolean).join('、');
    const forecast = t?.f.days <= K.HORIZON ? `最紧的 ${volumeName(t.v)}${t.f.text}`
      : t && (unknown.length ? `在线盘里能预测的 ${K.HORIZON} 天内都不会满` : `所有在线盘 ${K.HORIZON} 天内不会满`);
    const detail = unknown.length ? [forecast, `${unknownNames || '其余在线盘'}数据还不够预测`].filter(Boolean).join('。') : forecast;
    return { tone: 'green', text: ['磁盘都够用', detail].filter(Boolean).join(' · ') };
  }
  // 读数过期或不全时，页首先说读数的问题，点出哪几块盘没读到、哪几项读不准，不下“都够用”的结论。
  function readingProblem(d, status) {
    const vols = (d?.volumes || []).filter(v => K.letter(v) !== 'F');
    const stale = staleStorage(d);
    const unread = vols.filter(v => !Number.isFinite(v.free) || !(v.total > 0));
    const offline = unread.filter(v => v.state === 'offline'), lost = unread.filter(v => v.state !== 'offline');
    const marked = (d?.volumes || []).filter(v => v.level === 'gray');
    if (!stale && status.tone !== 'gray' && !marked.length && !d?.gray_count && !unread.length) return null;
    const names = list => list.map(v => K.letter(v) || K.volName(v)).join('、') + ' 盘';
    const at = d?.at || d?.measured;
    const tail = [offline.length && `${names(offline)}离线`, lost.length && `${names(lost)}容量缺项` + U.againMark(nextAt, ' · ')].filter(Boolean);
    const lead = stale ? (at ? `${when(at)} 的磁盘读数` : '磁盘读数已过期') : '磁盘读数不全';
    const count = Number(d?.gray_count) || 0;
    const grayNote = marked.length ? `${count || marked.length} 项读数还不能确认 · 灰灯已标出 ${names(marked)}`
      : count ? `${count} 项读数还不能确认，读数里没标明具体是哪几项` : '';
    return { text: [lead, ...tail].join(' · '), note: grayNote };
  }
  const staleStorage = d => d?.stale || d?.q === 'stale' || d?.gray_reason === 'stale';
  const storageStatus = d => U.status(d && { ...d, attention_count: 0, ai_fixing_count: undefined, why: field(d.why, '状态说明'), stale_text: field(d.stale_text, '读数说明') }, { showHandling: false });
  // 页首说了自动清理出事，旁边直接写出了什么事、点了跳到下面“自动清理”那张卡
  function cleanupWhy(d, item) {
    const alarm = window.StorageCleanup?.alarm(d), g = alarm && window.StorageCleanup.digest(d);
    const handling = U.issueHandling(item?.handling ?? d?.cleanup?.handling, item?.text).html;
    const who = handling ? `<br class="storage-cleanup-followup">${handling}` : '';
    if (!g) return (item || handling) && `<a href="#cleanup-card">${esc(field(item?.reason, '清理出错原因') || '自动清理')} ›</a>${who}`;
    // 有出错明细时页首直接写最多的两条原因，其余说“还有 N 项”；旧回执没有明细照旧写件数（M328）
    const fails = g.last?.result === 'error' && window.StorageCleanup.failures?.(g.last, viewer), restFails = fails ? fails.slice(2).reduce((n, f) => n + f.n, 0) : 0;
    const why = fails ? fails.slice(0, 2).map(f => f.text).join('；') + (restFails ? `；还有 ${restFails} 项` : '') : K.field(g.last?.error, '清理出错原因', viewer) || '这一轮没写原因';
    const reason = g.deleted > 0 ? '看被删的是哪几件' : g.last?.result === 'error' ? `出错原因：${why}` : `每 ${g.hours} 小时该跑一轮，上次是 ${when(g.last.finished_at)}`;
    return `<a href="#cleanup-card">${esc(reason)}，看下面<span class="cleanup-link-name">“自动清理”</span> ›</a>${who}`;
  }
  function attention(d) {
    const volumes = d?.volumes || [];
    const disks = staleStorage(d) ? [] : volumes.filter(v => v.level !== 'gray' && K.letter(v) !== 'F')
      .map(v => ({ v, key: K.letter(v), f: K.forecast(v, d) })).filter(x => x.key && x.f.days < 14);
    const { visible: items, hidden } = K.splitRows(d?.attention_items, viewer);
    const rows = new Map(items.filter(item => K.letter(item)).map(item => [K.letter(item), item]));
    for (const { key, f } of disks) if (!rows.get(key)?.reason) rows.set(key, { ...rows.get(key), reason: f.text });
    const links = [...rows].map(([key, item]) => {
      const reason = field(item.reason, '磁盘预警原因'), label = `${key} 盘${reason ? ` · ${reason}` : '需要留意'}`;
      const target = volumes.some(v => K.letter(v) === key)
        ? `<a href="#storage-disk-${key}">${esc(label)}，查看余量和估算 ›</a>` : esc(label);
      const who = U.issueHandling(item.handling, item.text).html;
      return target + (who ? `（${who}）` : '');
    });
    const cleanup = cleanupWhy(d, items.find(item => item.id === 'cleanup'));
    if (cleanup) links.push(cleanup);
    const withheld = K.hiddenRows(hidden, '磁盘预警', '磁盘名称和预警原因');
    if (withheld) links.push(esc(withheld));
    const known = rows.size + Number(!!cleanup) + hidden;
    const unexplained = Math.max(0, (Number(d?.attention_count) || 0) - known);
    if (unexplained) links.push(`后台标了 ${unexplained} 项要留意，这次没给出项目和原因`);
    const total = known + unexplained;
    return links.length ? `<b>要留意 ${total || links.length} 项</b>：${links.join(' · ')}` : '';
  }
  function storageSummary(d) {
    if (!d || !d.volumes?.length && !d.categories?.length && !d.disks?.length && !d.ssd_writers?.rows?.length && !d.database?.rows?.length && !d.totals?.metrics?.length && !Object.values(d.periods || {}).some(p => p.metrics?.length)) return { text: U.offline?.() ? '存储' : '存储' + U.againWord, ...storageStatus(d) };
    const healthMissing = !d.disks?.some(hasDiskReading), mappingMissing = !d.disks?.length || d.disks.some(disk => !hasDiskVolumes(disk));
    const status = storageStatus(d), own = headline(d), problem = !U.offline?.() && readingProblem(d, status);
    // 读数问题放在标题，另有自动清理警报时把它一并显示。
    if (problem) {
      const alarm = window.StorageCleanup?.alarm(d), tone = alarm?.tone || 'gray';
      return { ...status, tone, lamp: K.lamp(tone, false), text: [problem.text, alarm?.text].filter(Boolean).join(' · '), note: problem.note || status.note };
    }
    const tone = own && !(own.tone === 'green' && status.tone === 'gray') ? own.tone : status.tone;
    const lamp = own ? `<span class="lamp" data-tone="${tone}" aria-hidden="true"></span>` : status.lamp;
    return { ...status, tone, lamp, text: own?.text || '存储', note: status.note || (U.offline?.() ? '' : [healthMissing && diskHealthMissing(), mappingMissing && waitMissing(null, null, '盘符映射待更新')].filter(Boolean).join(' · ')) };
  }
  const countFormat = new Intl.NumberFormat('zh-CN');
  const lastDatabase = new Map(), lastNumbers = new Map();
  const databaseDetails = $('database-details'), databaseTable = $('database-table');
  let drawDatabaseTable;
  databaseDetails.addEventListener('toggle', () => { if (databaseDetails.open) drawDatabaseTable?.(); });
  let storagePeriod = '24h';
  const figure = (label, html, title = '') => `<div class="pj-fig"><span class="pj-fig__k">${esc(label)}</span><span class="pj-fig__v" title="${esc(title)}">${html}</span></div>`;
  const statNote = html => `<small class="pj-note" style="display:block">${html}</small>`;
  const previousAt = at => at ? '上次 ' + when(at) + ' 读到' : '';
  function keepNumber(key, value, at) {
    const id = viewer + ':' + key;
    if (K.isPlaceholder(value)) { lastNumbers.delete(id); return { value }; }
    if (value && !U.offline?.()) { const next = { value, at }; lastNumbers.set(id, next); return next; }
    return value || U.offline?.() || !lastNumbers.has(id) ? { value } : { ...lastNumbers.get(id), old: true };
  }
  const markHeld = at => at ? ` · ${U.nowrap(previousAt(at))}` : '';
  function databaseValue(row, key, label = key) {
    const text = key === '记录行数 (估算)' ? fieldValue(row?.[key], label, n => countFormat.format(n)) : field(row?.[key], label);
    if (key !== '占用物理空间') return text;
    // 旧接口给数据库体积的是已经按 1024 换算过的字符串。
    const match = /^(\d+(?:\.\d+)?)\s*(bytes?|[KMGT]?B)$/i.exec(text.trim());
    const divisor = match && ({ KB: K.KiB, MB: K.MiB, GB: K.GiB, TB: K.TiB }[match[2].toUpperCase()] || 1);
    return match ? K.size(Number(match[1]) * divisor) : text;
  }
  function renderDatabase(table) {
    const current = table, row = table?.rows?.[0];
    const tableLocked = viewer !== 'owner' && (K.locked(table) || K.locked(row));
    const retained = !tableLocked && !row && !U.offline?.() && lastDatabase.get(viewer);
    if (tableLocked) lastDatabase.delete(viewer);
    else if (table?.rows?.length) lastDatabase.set(viewer, table);
    if (retained) table = retained;
    const { visible: rows, hidden } = K.splitRows(tableLocked ? [] : table?.rows, viewer);
    const columns = table?.columns || [], total = !tableLocked ? row : null;
    const withheld = tableLocked ? '数据库规模和分区明细仅本人可见' : K.hiddenRows(hidden, '数据库记录', '表与分区名称、占用和行数');
    const countKey = '记录行数 (估算)';
    const count = K.raw(total?.[countKey]);
    const estimate = fieldValue(total?.[countKey], countKey, n => n >= 1e8 ? `约 ${Number((n / 1e8).toFixed(2))} 亿行` : `约 ${countFormat.format(n)} 行`);
    const at = table?.at ? (retained || readFailed ? previousAt(table.at) : when(table.at) + ' 读到') : '';
    const space = keepNumber('db-space', withheld || databaseValue(total, '占用物理空间'), current?.at);
    const lines = keepNumber('db-lines', withheld || estimate, current?.at);
    const note = waitMissing(current, null, '数据库规模待补读数', true) + markHeld(retained || readFailed ? table?.at : space.old && space.at || lines.old && lines.at);
    K.put($('database-summary'), withheld ? `<p class="pj-note">${esc(withheld)}</p>` : total || space.value || lines.value
      ? figure('占用', space.value ? fieldDisplay(space.value) : statNote(waitMissing(current, '占用物理空间')), previousAt(space.old ? space.at : '') || at)
        + figure('记录行数', lines.value ? fieldDisplay(lines.value) : statNote(waitMissing(current, countKey)), previousAt(lines.old ? lines.at : '') || (estimate && !K.isPlaceholder(estimate) ? `估算 ${countFormat.format(count)} 行` : ''))
        + (!total || space.old || lines.old || readFailed ? `<p class="pj-note" style="grid-column:1/-1">${note}</p>` : '')
      : `<p class="pj-note" style="grid-column:1/-1">${note}</p>`);
    drawDatabaseTable = () => K.put(databaseTable, rows.length ? `${at ? `<p class="pj-note">${esc(at)}</p>` : ''}<table><thead><tr>${columns.map(c => `<th scope="col">${htmlField(c.label, '列名')}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${columns.map(c => `<td>${fieldDisplay(databaseValue(row, c.key, field(c.label, '记录内容')), row, c.key)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '');
    if (databaseDetails.open) drawDatabaseTable(); else K.put(databaseTable, '');
    databaseDetails.hidden = !rows.length;
  }
  function renderTotals(d) {
    const getPeriod = key => d?.periods?.[key] || (key === '24h' ? d?.totals : null);
    const labels = ['估算累计磁盘写入', '估算累计磁盘读取'];
    const period = getPeriod(storagePeriod), locked = viewer !== 'owner' && K.locked(period);
    const isPhysical = period?.io_basis === 'physical_disk';
    const titleEl = $('storage-totals-title'), basisEl = $('storage-totals-basis'), discEl = $('storage-totals-disclosure');
    if (titleEl) titleEl.textContent = isPhysical ? '物理磁盘读写' : '程序逻辑读写';
    if (discEl) discEl.textContent = isPhysical ? '实测时段' : '估算时段';
    if (basisEl) {
      basisEl.hidden = locked || !period;
      basisEl.textContent = isPhysical
        ? '本机全部物理硬盘硬件计数累计（不含内存页缓存命中与管道通信）。'
        : '按 Windows 进程逻辑 I/O 估算（含内存页缓存与进程通信管道，常高于物理硬盘读写；SSD 实写见下方“磁盘健康”）。';
    }
    const figures = key => labels.map(label => {
      const p = getPeriod(key);
      const metric = p?.metrics?.find(m => K.raw(m.label) === label);
      const value = viewer !== 'owner' && (K.locked(p) || K.locked(metric)) ? `${label}仅本人可见` : fieldValue(metric?.value, label, n => bytes(n, metric, 'value'));
      const kept = keepNumber(key + ':' + label, value, p?.to || p?.at || d?.at);
      if (key !== storagePeriod) return '';
      const note = !K.isPlaceholder(kept.value) && kept.value && (kept.old || readFailed)
        ? statNote(waitMissing(metric || p, 'value') + markHeld(kept.at)) : '';
      const figLabel = (p?.io_basis === 'physical_disk' ? '物理' : '逻辑') + label.slice(-2);
      return figure(figLabel, kept.value ? fieldDisplay(kept.value) + note : statNote(waitMissing(metric || p, 'value')));
    }).join('');
    figures(storagePeriod === '24h' ? '7d' : '24h');
    U.html($('storage-totals'), figures(storagePeriod));
    U.html($('storage-totals-period'), locked ? '统计期间仅本人可见' : period?.from && period?.to ? `${when(period.from)} — ${when(period.to)}` : waitMissing(period));
    document.querySelectorAll('[data-storage-period]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.storagePeriod === storagePeriod)); b.disabled = !!U.offline?.(); b.title = b.disabled ? '需要连上电脑才能切换时段' : ''; });
  }
  document.querySelectorAll('[data-storage-period]').forEach(b => b.addEventListener('click', () => { storagePeriod = b.dataset.storagePeriod; renderTotals(storage); }));
  function measurement(d) {
    const next = d?.next_measure, at = Date.parse(next);
    const schedule = Number.isFinite(at) && (at >= Date.now() ? `下次预计 ${U.date(next) === U.date(d.measured) ? U.time(next) : when(next)}`
      : (!d.measured || d.category_read_error === true && at > Date.parse(d.measured)) && `原定 ${when(next)} 补测，等待结果`);
    const sweep = [d?.measured && when(d.measured), schedule].filter(Boolean).join(' · ');
    return sweep ? `清扫测量 ${sweep} · 盘点时间见明细` : '';
  }
  function link(state) {
    bar?.set({ ...state, cutoffAt: null }); Light.offline(state.offline);

  }
  function categoryRows(list, row, hidden) {
    // 本人版也先露 5 类，其余收进“还有 N 类”，免得这张卡比旁边两张长出一大截（M460）
    const limit = U.shouldFold(list.length - 5) ? 5 : list.length;
    K.put($('categories'), list.length ? list.slice(0, limit).map(row).join('') : hidden ? '' :
      `<li class="pj-note">${waitMissing(null)}</li>`);
    K.put($('categories-rest'), list.slice(limit).map(row).join(''));
    $('categories-more').hidden = list.length <= limit;
    moreCategories();
  }
  const moreCategories = () => U.html($('categories-more'), $('categories-more').getAttribute('aria-expanded') === 'true' ?
    '收起 ‹' : `还有 ${$('categories-rest').children.length} 类 ›`);
  U.fold($('categories-more'), $('categories-box'), null, true);
  $('categories-more').addEventListener('click', moreCategories);
  $('disks-foot').addEventListener('click', e => {
    if (!e.target.closest('a[href="#categories-card"]') || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const more = $('categories-more');
    if (more && !more.hidden && more.getAttribute('aria-expanded') !== 'true') more.click();
  });
  function render(d, meta) {
    const locked = viewer !== 'owner' && K.locked(d);
    if (locked) { d = null; lastDatabase.delete(viewer); lastNumbers.clear(); }
    const cleanupLocked = viewer !== 'owner' && K.locked(d?.cleanup);
    const runs = K.splitRows(d?.cleanup?.runs, viewer);
    const gray = new Set(d?.gray_items?.map(K.letter));
    const visible = d && { ...d, volumes: K.splitRows(d.volumes, viewer).visible
      .map(v => gray.has(K.letter(v)) ? { ...v, level: 'gray' } : v),
      cleanup: !cleanupLocked && d.cleanup && { ...d.cleanup, runs: runs.visible } };
    const cleanupPrivate = cleanupLocked ? '自动清理结果仅本人可见' : K.hiddenRows(runs.hidden, '自动清理记录', '清理结果、腾出量和规则明细');
    renderDatabase(d?.database); renderTotals(d); window.StorageDraw10?.render(d, viewer, nextAt);
    window.StorageCleanup?.render(visible, viewer, cleanupPrivate, nextAt, meta); window.StorageDisks?.render(d, viewer, visible, nextAt);
    renderssd(d?.ssd_writers);
    renderHealth(d?.disks);
    const available = !!(d?.cleanup || d?.volumes?.length || d?.disks?.length || d?.categories?.length || d?.ssd_writers || d?.database || d?.totals?.metrics?.length || Object.values(d?.periods || {}).some(p => p.metrics?.length)), summary = storageSummary(visible);
    document.querySelector('.l2-board').hidden = locked || !available && !!U.offline?.();
    $('ssd-box').hidden = !available || ssdMore.hidden; hero.classList.toggle('is-unavailable', !available && !U.offline?.());
    const title = field(d?.text, '存储标题');
    U.html($('head'), summary.lamp + U.head(locked ? '存储 · 存储读数内容仅本人可见' : K.isPlaceholder(title) ? `存储 · ${title}` : summary.text, { lamp: false }));
    const heroNote = [attention(visible), summary.note].filter(Boolean).join(' · ');
    U.html($('hero-note'), heroNote); $('hero-note').hidden = !heroNote;
    Light.tone(hero, summary.tone);
    const { visible: listed, hidden } = K.splitRows(d?.categories, viewer);
    const usageBytes = c => {
      const value = K.raw(c.bytes);
      return Number.isFinite(value) && !K.isPlaceholder(field(c.bytes, '分类占用')) ? value : -1;
    };
    const all = listed.map(c => window.StorageGrowth.supplementUsage(c, visible.volumes, viewer, nextAt))
      .sort((a, b) => usageBytes(b) - usageBytes(a));
    window.StorageGrowth.render(all, viewer, d?.growth7, d?.category_growth_note, visible);
    const table = $('growth-table'), growthDrives = K.splitRows(d?.growth7?.items, viewer).visible.map(K.letter);
    const omitV = visible?.volumes.some(v => K.letter(v) === 'V') && growthDrives.includes('E') && !growthDrives.includes('V');
    const note = table.querySelector('[data-growth-v]');
    if (omitV && !note) table.insertAdjacentHTML('beforeend', '<p class="row__sub" data-growth-v>V 盘占用的空间已计入 E 盘，表里不重复计算。</p>');
    if (!omitV) note?.remove();
    const categories = U.offline?.() ? all.filter(c => c.bytes != null || c.growth != null) : all;
    const directories = categories.filter(c => c.bytes_scope !== 'whole_volume');
    const volumes = categories.filter(c => c.bytes_scope === 'whole_volume');
    $('folders-title').hidden = !directories.length;
    $('categories-note').hidden = !directories.length;
    $('volume-usage').hidden = !volumes.length;
    hiddenCount('categories-private', K.hiddenRows(hidden, '存储分类', '分类名称、占用、增长和清理与测量说明'));
    // 老回包只在说明里给了按十亿字节折算的预算，且新增临时目录后没更新项数。
    const budgetMembers = ['claude_temp', 'codex_temp', 'antigravity_temp', 'shared_temp', 'legacy_temp', 'codex_workspaces', 'ai_reports']
      .map(id => listed.find(row => row.id === id)).filter(Boolean).map(row => field(row.name || row.label, '分类名称'));
    const usageRow = (c, maxUsage) => {
      const usage = c.usage_note || [c.q === 'stale' && c.bytes != null && !c.at && '沿用上次量全的数据', categoryScope(c.bytes_scope), byteBasis(c.bytes_basis), c.bytes != null && c.at && `${when(c.at)} 量的数据`].filter(Boolean).join(' · ');
      const change = c.growth == null ? field(c.growth_gap, '分类增长说明') : [growth(c), byteBasis(c.growth_basis), c.growth_from && `基准 ${when(c.growth_from)}`, c.growth_to && `截至 ${when(c.growth_to)}`].filter(Boolean).join(' · ');
      const cleaner = c.id === 'ai_cache_total' && typeof c.cleaner === 'string' && c.cleaner.includes('只算其余六项')
        ? c.cleaner.replace(/只算其余六项(?:的实际占用)?/, budgetMembers.length >= 6
          ? '只算 ' + budgetMembers.join('、') + ' 的实际占用' : '不含 Codex 代码工作副本，分类清单没读全')
          .replace(/预算为 ([\d.]+) GB/, (_, n) => '预算约 ' + U.trafficBytes(Number(n) * 1e9)) : c.cleaner;
      const local = [...new Set([cleaner, c.cleanup, categoryNote(c)].map(v => htmlField(v, '清理与测量说明')).filter(Boolean))];
      const tag = c.auto_clean === true ? '自动清' : c.auto_clean === false ? '不自动删' : field(c.auto_clean, '自动清理状态');
      const bar = Math.max(0, usageBytes(c)) / maxUsage * 100;
      const amount = fieldDisplay(fieldValue(c.bytes, '分类占用', n => bytes(n, c, 'bytes')), c, 'bytes');
      return `<li id="cleanup-${esc(c.id)}"><details data-key="${esc(c.id)}"><summary class="st-use"><span>${keepTotal(htmlField(c.name || c.label, '分类名称'))}</span><span class="st-use__bar" aria-hidden="true"><i style="width:${bar}%"></i></span><strong>${amount}</strong>${tag ? `<span class="st-tag">${esc(tag)}</span>` : '<span></span>'}<span class="st-use__arrow" aria-hidden="true">›</span></summary>
        <div class="st-use__detail">${[keepTotal(esc(usage)), esc(change), ...local].filter(Boolean).map(note => `<p class="row__sub">${note}</p>`).join('')}</div></details></li>`;
    };
    const scale = group => Math.max(1, ...group.map(usageBytes));
    const directoryMax = scale(directories), volumeMax = scale(volumes);
    categoryRows(directories, c => usageRow(c, directoryMax), hidden || volumes.length);
    K.put($('whole-volumes'), volumes.map(c => usageRow(c, volumeMax)).join(''));
    U.html($('measured'), measurement(d));
    if (!lit) { lit = true; Light.lightUp([hero, $('cleanup-card'), $('disks'), $('categories'), $('notices')]); }
  }
  const resource = 'computer/storage';
  // 容量由 Live.watch 统一重读。只在有缺数倒计时时，到点把提示换成等数样式。
  let waitTimer;
  function scheduleWait(s) {
    clearTimeout(waitTimer);
    if (!s.nextAt || s.readFailed || s.offline || s.meta.source !== 'net' || storage?.refresh_mode !== 'realtime' ||
        !document.querySelector('#database-card [data-wait-at], #storage-totals-card [data-wait-at]')) return;
    waitTimer = setTimeout(() => {
      if (document.hidden || !storage || U.offline?.()) return;
      refreshing = true;
      renderDatabase(storage.database); renderTotals(storage);
    }, Date.parse(s.nextAt) - Date.now());
  }
  U.connection({ conn: { stage: 'loading', say: U.waitWord } });
  window.Live.watch(resource, null, {
    phase(s) {
      if (s.data != null || s.phase === 'none' && !s.readFailed && s.meta.status === 200) return;
      ssdRead.set(s); storageReads.forEach(r => r.set(s));
    },
    data(d, meta) {
      viewer = meta.viewer.kind;
      refreshing = false;
      nextAt = meta.nextAt; readFailed = meta.readFailed;
      if (meta.withdrawn || meta.publicationRevoked) { lastDatabase.clear(); lastNumbers.clear(); }
      if (d) { ssdRead.done(); storageReads.forEach(r => r.done()); }
      const shown = storage != null; storage = d; if (shown) U.anchor(() => render(d, meta)); else render(d, meta);
    },
    link(s) {
      link(s);
      const changed = refreshing || readFailed !== s.readFailed || nextAt !== s.nextAt;
      refreshing = false; nextAt = s.nextAt; readFailed = s.readFailed;
      if (s.publicPaused || s.meta.withdrawn || s.meta.publicationRevoked) {
        storage = null; lastDatabase.clear(); lastNumbers.clear(); render(null);
        document.querySelector('.l2-board').hidden = !s.meta.publicationRevoked || s.offline;
      } else if (s.offline) render(storage);
      else if (!storage && s.phase === 'none' && !readFailed && s.meta.status === 200) {
        ssdRead.done(); storageReads.forEach(r => r.done()); renderDatabase(null); renderTotals(null);
      } else if (storage && changed) { renderDatabase(storage.database); renderTotals(storage); }
      scheduleWait(s);
      const at = s.meta?.at;
      const copy = s.meta?.source === 'fallback' && (s.fallbackNote || s.meta.fallbackNote);
      U.blockNote(hero.querySelector('.card__body'), { fallbackNote: s.offline ? '' : copy || (at ? `页面数据快照 ${when(at)}` : '') });
    },
  });
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();
