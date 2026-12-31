// 一类备份：内容时间、核对时间和恢复记录分开；校验通过不代表恢复过。
(() => {
  'use strict';
  const U = window.LiveUI, Light = window.LiveLight, D = window.LiveDataViz, { esc, sp } = U;
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search), id = params.get('id');
  let point = params.get('point'), pointShown = '';
  const route = path => path + (params.has('fixture') ? `${path.includes('?') ? '&' : '?'}fixture=${encodeURIComponent(params.get('fixture'))}` : '');
  let disconnected = false, nextAt = null;
  const offline = () => U.offline?.() ?? disconnected, missing = (name = '一类备份') => offline() ? U.offlineCardText('这块没存下来，连上后补上。') : `${name}${U.againWord}`;
  const stamp = (at, meta, label = '时刻') => at ? `${U.date(at)} ${U.time(at)}` : offline() ? '—' : U.collectionText(label, meta);
  const said = (value, what = '备份内容') => U.fieldHtml(value == null ? offline() ? '—' : U.waitMissing(nextAt) : value, { name: what, kind: viewer });
  const count = (item, key, format) => {
    if (item?.[key] != null) return D.count(item, key, format);
    if (offline()) return '—';
    const label = ({ count: '份数', total: '总份数', bytes: '大小', failed: '失败份数' })[key] || '';
    const known = U.collectionText(label, item, null, key);
    return known.endsWith(U.waitWord) || known.endsWith(U.againWord) ? U.waitMissing(nextAt, U.fieldText(item?.gap, viewer), known.endsWith(U.againWord)) : known;
  };
  function mediaSize(item, local) {
    const measured = item?.bytes_count, total = item?.count;
    if (Number.isInteger(measured) && Number.isInteger(total) && measured >= 0 && measured < total) {
      const subtotal = measured && item.bytes != null ? `，小计 ${D.bytes(item.bytes)}` : '';
      return `已统计 ${measured} / ${total} 件${subtotal}`;
    }
    if (item?.bytes == null && Number.isInteger(total)) {
      // 旧媒体清单只在本机原件行标记总大小未登记。没读到整行时仍跟随原来的重读。
      const why = item.missing?.bytes ?? item.missing_reason ?? (local?.refresh_state === 'read' && !item.q && !item.state && local.missing?.bytes);
      const code = why?.reason_code || why;
      if (code === 'read_failed' || item.read_error) return offline() ? '—' : U.waitMissing(nextAt, '大小这次没读到', true);
      if (code === 'not_recorded' || item.partial?.includes('bytes')) return U.fieldText(why?.text || item.gap, viewer) || '没有完整的大小记录';
    }
    return count(item, 'bytes', U.gb.scaled);
  }
  const gap = item => offline() && /还在采集|从 \d{2,4}-\d{2}(?:-\d{2})? 开始记|还没读到|未读/.test(item?.gap || '') ? '' : D.gap(item);
  let pointLimit = 5, assetLimit = 5, fileLimit = 5;
  const pathHtml = (value, what = '备份位置', showFull = false) => {
    const shown = said(value, what), plain = U.fieldText(value, viewer);
    if (!showFull && U.sp(value).length > 28) return `<details class="backup-path"><summary>${shown}</summary><div>${shown}</div></details>`;
    return shown === esc(plain) && /^[a-z]:[\\/]/i.test(plain)
      ? `<span class="backup-locator">${shown.replace(/([\\/])(?=[^\\/])/g, '$1<wbr>')}</span>` : shown;
  };
  const nextBatch = D.nextBatch;
  // 档案卡页头：灯放进左上那枚小签里；没有小签（旧样子）就照旧摆在标题前。
  function lampTo(html) { const slot = $('lamp'); if (!slot) return html; U.html(slot, html); slot.hidden = !html; return ''; }
  function evidenceTime(value, absence, name, notApplicableHtml = '—') {
    const [, time, label] = /^(\S+ \d{2}:\d{2}) (.+)$/u.exec(value) || [];
    return time ? `<span class="backup-time">${esc(time)}</span><small>${esc(label)}</small>` : esc(value) || (absence === '不适用' ? notApplicableHtml
      : absence === '没有记录' ? `${name}没记录到` : offline() ? `${name}没读到` : U.waitMissingHtml(nextAt, `${name}没读到`));
  }
  const table = (heads, rows, name = '副本各在哪里', caption = '') => {
    const absent = value => value == null || value === '' || /(?:还在采集|没有记录|没记录到)$|^从 .* 开始记$|^(?:(?:内容时间|核对时间)?没读到|还没读到|—)(?:\s*份)?$/.test(value);
    if (!rows.length || rows.every(row => row.slice(1).every(absent))) return `<p class="fe-l3b-note">${esc(offline() ? missing(name) : [...new Set(rows.flat().filter(v => /^从 .* 开始记/.test(v)))].join(' · ') || U.collectionText(name))}</p>`;
    const unread = heads.map((name, i) => i && !['本地文件夹', '核对时间'].includes(heads[i]) && rows.length && rows.every(row => absent(row[i])) ? i : -1).filter(i => i >= 0), indices = heads.map((_, i) => i).filter(i => !unread.includes(i));
    const missingNames = unread.map(i => heads[i]).join('、');
    const note = [caption, unread.length ? offline() ? `${missingNames}没存下来，连上后补上。`
      : unread.every(i => rows.every(row => /(?:没有记录|没记录到|未登记)$/.test(row[i]))) ? `${missingNames}没记录到` : U.waitMissing(nextAt, missingNames + '没读到') : ''].filter(Boolean).join(' · ');
    return `<table class="fe-l3b-table">${note ? `<caption>${esc(note)}</caption>` : ''}<thead><tr>${indices.map(i => `<th>${heads[i]}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${indices.map(i => `<td>${absent(row[i]) ? `<span class="row__sub">${row[i]}</span>` : row[i]}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  };

  const PROTECTION = { failed: '备份失败', missing: '没有副本', stale: '副本旧了', partial: '副本不齐' };
  const PLACES = [['local', '本机'], ['g', 'G 盘'], ['h', 'H 盘']], CLOUDS = { photos: '照片云' };
  const RUN_STATUS = { complete: '备好了', failed: '没备成', unfinished: '没做完' };
  const notApplicable = copy => copy?.state === 'not_applicable' || (Object.hasOwn(copy || {}, 'applicable') ? copy.applicable === false : copy?.required === false);
  function notApplicableLabel(s, key) {
    if (key === 'g' && s.mechanism?.schedule?.g?.kind === 'original') return '不适用：原件就在 G 盘';
    if (key === 'local') {
      const gap = s.local?.missing?.location, code = gap?.reason_code ?? gap;
      if (code === 'retained_on_g') return '不适用：历史存档只放在 G 盘';
      if (code === 'generated_from_system_inventory') return '不适用：按系统清单现生成';
      if (code === 'primary_on_g' || s.local_location_note === '恢复材料以 G 盘为准，H 盘保留离线副本。') return '不适用：以 G 盘那份为准';
    }
    return '不适用';
  }
  const absentReason = (data, key) => {
    const value = data?.missing?.[key], code = value?.reason_code || value;
    return ({ not_applicable: '不适用', read_failed: '等待读数更新', not_recorded: '没有记录' })[code] || (value?.text || value?.value ? value : value?.reason || (typeof value === 'string' ? value : ''));
  };
  const actionHtml = s => { const list = s.actions?.length ? s.actions : [{ kind: 'copy', label: '问情况', intent: 'ask' }]; return U.actions(s, list).replace(/<(button|a)\b([^>]*data-(?:act|open)="(\d+)"[^>]*)>/g, (tag, kind, attrs, i) => list[i].kind === 'open' || /^(我办完了|不办了|晚点提醒|在电脑上打开|打开对话|打开汇报|Grafana)/.test(list[i].label || '') ? `<${kind}${attrs} data-needs-pc>` : tag); };
  const pointTargets = p => [...new Set(Array.isArray(p.targets) && p.targets.length ? p.targets : [p.target])];
  const pointPlaces = p => pointTargets(p).map(target => PLACES.find(([key]) => key === target)?.[1] || CLOUDS[target]).filter(Boolean).join('、');
  function copyEvidence(copy, key, name, summary, gaps = {}) {
    const original = key === 'local', retired = key === 'g' && copy?.retired === true;
    const hState = key === 'h' && U.coldCopyState(copy);
    if (!retired && (hState === 'none' || notApplicable(copy) || original && copy?.original_state === 'not_applicable')) return { skip: true };
    const current = original ? copy?.original_state ?? copy?.state : hState || copy?.state;
    const media = key === 'h' && ({offline: '未接入', locked: '已锁定'})[copy?.h_media || copy?.state];
    const skipped = key === 'h' && Number.isFinite(Date.parse(copy?.h_skipped_at)) && `${stamp(copy.h_skipped_at)} 跳过冷备`;
    const cold = [media, skipped].filter(Boolean).join(' · ');
    const published = copy?.at_precision === 'h_recovery_set_published';
    const hasConfirmation = copy && (Object.hasOwn(copy, 'confirmed_state') || Object.hasOwn(copy, 'confirmed_at'));
    // 这一去处自己的副本证据（copy_evidence，M382）先算：证实有就算有，证据说还不能证实就不算；旧随站包没有这个字段时照原来的判法。
    // latest_usable.basis=backup_completed 是备份完成的时刻，单写“备份完成”，不当内容日期
    const ev = original ? null : copy?.copy_evidence, evReady = ev?.state === 'ready';
    const usable = ev?.latest_usable?.place === key && Number.isFinite(Date.parse(ev.latest_usable.at)) ? ev.latest_usable : null;
    const confirmed = hState ? hState === 'complete' : original ? current === 'confirmed' || current === 'ready' && copy.original_state == null
      : evReady || ev?.state !== 'unknown' && (hasConfirmation ? copy.confirmed_state === 'complete' && !!copy.confirmed_at
      : !published && ['ready', 'complete', 'completed'].includes(current) && !!copy?.content_at);
    const problems = original ? { failed: '原件读取失败', missing: '原件缺失', stale: '原件记录已过期', partial: '只核实部分原件' } : PROTECTION;
    // G、H 盘这一轮按备上、没备上的份数分了档（outcome.state）：少数没备上写“大部分成功”，较多没备上写“部分成功”，和备份总表一个说法（M780）
    const exact = copy?.outcome?.exact === true;
    const tier = (key === 'g' || key === 'h') && (hState || copy?.fileNotes || copy?.state === 'failed' || copy?.failed > 0) && ({
      mostly_successful: exact ? '大部分成功（没备上的不超过一半）' : '大部分成功（备份程序自己报的，份数没数全）',
      partial_success: exact ? '部分成功（没备上的超过一半）' : '部分成功（备份程序自己报的，份数没数全）',
    })[copy?.outcome?.state];
    // 括号里的分界。按需更新快核（M928）核法：E:/PCConfig/tools/remote-computer-mcp/run_outcomes.py 的 run_outcome，现备上数大于等于没备上数算大部分成功；变了改这句
    const image = D.imageBackupResult(id, key, copy, stamp);
    const checking = key === 'photos' && D.cloudPending(copy);
    const problem = image?.label || tier || (checking && (U.fieldText(copy.status_text, viewer) || '副本待确认'))
      || (copy?.failed > 0 ? (original ? problems.failed : `${key === 'photos' ? '上传失败' : '失败'} ${D.transferCount(copy, 'failed', key)}`)
      : problems[copy?.state] || problems[current] || (copy?.stale === true ? problems.stale : copy?.refresh_state === 'failed' ? '本次未刷新' : ''));
    const pending = hState === 'unknown' ? media === '已锁定' ? '等解锁后核实副本' : media ? '等接回后核实副本' : '副本待确认' : '';
    const anomaly = cold && problem && problem !== '本次未刷新' ? '上次记录：' + problem : problem || (hState === 'gap' ? '副本有缺' : pending);
    const priorText = text => cold && typeof text === 'string' ? text.replace(/这轮|本轮/g, '上次') : text;
    const status = retired ? '已停用，保留旧副本' : checking ? '' : copy?.status_text ? priorText(U.fieldText?.(copy.status_text, viewer) ?? sp(copy.status_text))
      : confirmed ? original ? '已确认有原件' : '上次确认有副本' : '';
    // 带归档数的副本（电脑使用记录的 H 盘）：count 是这一轮核过的受管文件数，归档另有 archive_count 和各自日期，两样分开写，不把文件数写成备份份数（M781、M1069）
    const archives = Number.isInteger(copy?.archive_count) ? copy.archive_count : null;
    const archiveDates = archives == null ? [] : (copy.archive_dates || []).filter(at => Number.isFinite(Date.parse(at)));
    // 归档日期是文件生成时间；逐份读大小，不用读数的新旧标记。
    const archiveBytes = new Map((copy?.archives || []).map(({ at, bytes }) => [at, bytes]));
    const allArchiveSizes = archiveDates.length > 0 && archiveDates.length === archives
      && archiveDates.every(at => Number.isFinite(archiveBytes.get(at)));
    const unit = ({ archive_payload_files: '个包内文件', verified_chain_files: '个镜像链文件',
      verified_managed_logical_files: '个受管文件' })[copy?.count_basis]
      || (archives != null || key === 'h' && ['devconfig', 'timeaudit'].includes(id) || id === 'wechat' && ['g', 'h'].includes(key) ? '个受管文件' : '份');
    const quantity = copy?.count == null ? '' : `${count(copy, 'count', n => n.toLocaleString('en-US'))} ${unit}`;
    const missingFields = [gaps.count, gaps.bytes].filter(Boolean).join(' · ').replace(/。 · /g, '。');
    const content = gaps.content_at || (copy?.content_at ? `${stamp(copy.content_at)} ${published ? '恢复集发布' : original ? '原件记录日期' : id === 'system_images' ? '镜像文件写入' : '内容日期'}` : evReady && absentReason(copy, 'content_at') !== '不适用' ? '副本内容是哪天的，没记下' : '');
    const rowContent = gaps.content_at && !missingFields ? U.waitMissing(nextAt, content, true) : content;
    const completed = !copy?.content_at && usable?.basis === 'backup_completed' ? `备份完成 ${stamp(usable.at)}` : '';
    const listedAt = (summary?.target === key ? summary.checked_at : null) ?? copy?.checked_at;
    const checked = cold && (copy.confirmed_at || listedAt) ? `${stamp(copy.confirmed_at || listedAt)} 上次核对`
      : confirmed && copy?.confirmed_at ? `${stamp(copy.confirmed_at)} 核对` : listedAt ? `${stamp(listedAt)} ${image && Date.parse(listedAt) < Date.parse(copy.last_attempt_at) ? '上次清单核对' : '清单核对'}` : '';
    const rest = [status, copy?.fileNotes?.summary, quantity && `${cold ? '上次记录' : archives != null ? '核对过' : '已读'} ${quantity}`, archives != null && `保留 ${count(copy, 'archive_count')} 份归档`, completed].filter(Boolean), lead = [anomaly, ...rest].filter(Boolean).join(' · ');
    const unverified = [['count', unit === '份' ? '份数' : '文件数'], ['bytes', '大小'], ['content_at', '内容日期'], ['checked_at', '核对时间']]
      .filter(([k]) => copy?.[k] == null && !gaps[k] && (k !== 'checked_at' || !checked) && !(k === 'content_at' && evReady) && !(k === 'bytes' && allArchiveSizes)).map(([k, label]) => [k, label, absentReason(copy, k)]).filter(([, , reason]) => reason !== '不适用');
    const unknown = unverified.filter(([key, , reason]) => key !== 'count' && !reason).map(([, label]) => label);
    if (!confirmed && !anomaly && !retired) unknown.push(original ? '原件' : '完整性');
    const reasons = unverified.filter(([key, , reason]) => key === 'count' || reason).map(([key, label, reason]) => {
      if (key === 'count') {
        if (reason === '等待读数更新') return U.waitMissing(nextAt);
        if (!reason || reason === '没有记录') return `${label}没记录到`;
      }
      return reason === '没有记录' ? `<span class="backup-evidence-label">${label}没记录到</span>`
        : `<span class="backup-evidence-label">${label}：</span>${said(reason, label)}`;
    });
    if (missingFields) {
      const retry = gaps.bytes || gaps.content_at || absentReason(copy, 'count') !== '不适用';
      reasons.unshift(esc(U.waitMissing(retry ? nextAt : null, missingFields, true)));
    }
    if (unknown.length) reasons.unshift(`${unknown.join('、').replace(/、([^、]+)$/, '和$1')}尚未核实`);
    // 本次结果、原因和下一步放在说明最前面（M376）。
    const failedAt = !image && !original && !tier && (current === 'failed' || copy?.failed > 0) && copy?.last_attempt_at
      && copy.last_attempt_at !== copy.last_success_at ? `${stamp(copy.last_attempt_at)} ${cold ? '上次' : '这次'}没备份成` : '';
    const cause = anomaly && !(copy?.failure_reason === 'cold_group_failed' && copy.status_text && status)
      ? priorText(D.backupFailureReason(copy?.failure_reason)) : null;
    const failure = [image?.note && esc(image.note), failedAt && esc(failedAt) + (cause != null ? '：' + said(cause, '失败原因') : ''),
      !failedAt && cause != null && `<span class="backup-evidence-label">失败原因：</span>${said(cause, '失败原因')}`,
      anomaly && copy?.next_step != null && `<span class="backup-evidence-label">下一步：</span>${said(priorText(copy.next_step), '下一步')}`].filter(Boolean).join(' · ');
    if (id === 'devconfig' && key === 'g' && copy?.status_note) reasons.unshift(said(copy.status_note, '备份任务说明'));
    if (failure) reasons.unshift(failure);
    const failureText = failedAt ? failedAt + (cause != null ? '：' + U.fieldText(cause, viewer) : '') : cause != null ? `失败原因：${U.fieldText(cause, viewer)}` : '';
    const first = anomaly || status ? `${name} ${lead}` : quantity ? `${cold ? '上次记录' : '已读'} ${name} ${quantity}` : checked || content ? name : '';
    const tone = tier ? copy.outcome.state === 'mostly_successful' ? 'mostly' : 'partial'
      : !retired && (current === 'failed' || copy?.failed > 0) ? 'failed' : '';
    const evidence = rest.map(value => value === '上次确认有副本'
      ? `<span class="backup-evidence-label">${esc(value)}</span>`
      : esc(value).replace(/^((?:已读|核对过) [\d,.]+ (?:份|个(?:受管|镜像链|包内)文件))|保留旧副本/g, '<span class="backup-phrase">$&</span>'));
    const archiveList = archiveDates.length ? `<span class="backup-evidence-label">归档日期：</span>${archiveDates.map(at => {
      const bytes = archiveBytes.get(at);
      return `<span class="live-unit">${esc(stamp(at))}${Number.isFinite(bytes) ? `（${esc(U.gb(bytes))}）` : ''}</span>`;
    }).join('、')}` : '';
    return { name, cold, tone, text: [first, failureText, checked, content].filter(Boolean).join(' · '), lead: [esc(cold), tone ? `<span class="backup-copy-state" data-state="${tone}">${esc(anomaly)}</span>` : esc(anomaly), ...evidence].filter(Boolean).join(' · '), checked, content: rowContent, quantity, archiveList, reasons, why: reasons.join(' · '), anomaly, confirmed, retired };
  }
  function copySummary(d) {
    const copies = PLACES.map(([key, name]) => copyEvidence(d[key], key, name, d.copy_summary, key === 'g' ? D.imageBackupGaps(d) : undefined));
    const h = copies[2];
    const unknownH = U.coldCopyState(d.h) === 'unknown';
    const state = U.status(h.anomaly && (!unknownH || d.level === 'green' || d.level === 'ok')
      ? { ...d, level: unknownH ? 'gray' : h.tone === 'failed' || d.level === 'red' ? 'red' : 'yellow' } : d);
    const available = [...copies].reverse().filter(c => !c.retired && c.text);
    const selected = available.find(c => c.anomaly) || available.find(c => c.confirmed) || available[0];
    const cloudProblems = Object.entries(CLOUDS).map(([key, name]) => copyEvidence(d[key], key, name)).filter(c => c.anomaly).map(c => c.text);
    const modern = !!d.copy_summary?.text, [headline, ...notes] = sp(d.copy_summary?.text).split('。'), checked = d.copy_summary?.checked_at && stamp(d.copy_summary.checked_at);
    const primary = modern ? copies[PLACES.findIndex(([key]) => key === d.copy_summary.target)] : selected;
    const extra = (!primary?.quantity || !primary?.checked) && available.find(c => c !== primary && !c.anomaly && c.quantity && c.checked);
    const reason = modern ? esc(notes.join('。').replace(/。$/, '')) : selected?.why;
    return { ...state, copies,
      text: [copies[2].cold && `H 盘 ${copies[2].cold}`, modern ? headline : selected?.text, modern && primary === copies[2] && primary.anomaly && !headline.includes(primary.anomaly) && primary.anomaly, modern && checked && !headline.includes(checked) && `${checked} 清单核对`,
        extra?.text && !headline.includes(extra.text) && extra.text, ...available.filter(c => c !== primary && c.anomaly).map(c => c.text), ...cloudProblems].filter(Boolean).join(' · '),
      why: [reason ? `${primary?.name ? esc(primary.name) + '：' : ''}${reason}` : (!(modern ? headline : selected) && esc(missing('副本情况'))), state.note].filter(Boolean).join('。') };
  }
  const STATE = { ready: '齐了', complete: '齐了', completed: '齐了', partial: '只核实了一部分', missing: '已确认没有副本', unknown: '尚未证实', queued: '在等', waiting: '在等', stable: '等文件稳定后再传', external_unreadable: '已停止重试', stale: '旧了', failed: '上传失败' };
  const VERIFIED = { sha256_verified: '完好（校验码对得上）', current_closure_and_sources_verified: '完好，用到的来源也都在', sha256_full_g_scope: 'G 盘上的全都核过', ok: '完好', failed: '没通过：文件坏了或对不上', reused: '上次核过、没动过，沿用' };
  // 恢复材料的技术原名（后台给的英文或内部名）换成看得懂的说法；没列到的照原名，只把内部代号换掉
  const KIT_NAMES = {
    'Veeam 系统镜像恢复 ISO': '系统整机恢复启动盘（Veeam）',
    '随 CoreRecovery 当前版本发布的 Veeam 整包校验工具': '检查恢复启动盘是否完好的工具',
    'Gigabyte X870E AORUS PRO ICE BIOS F4b fan profile backup': '主板风扇设置的备份',
    'Gigabyte X870E AORUS PRO ICE Rev 1.0 BIOS and local fan profile bundle': '主板 BIOS 和风扇设置整包',
    'Gigabyte X870E AORUS PRO ICE photo-derived core BIOS/UEFI settings record': '主板 BIOS 关键设置记录（照屏幕照片整理）',
    'Top-level recovery asset SHA256 manifest': '全部恢复材料的校验码清单',
    '备份区换新电脑的一条命令取回入口': '换新电脑时一条命令取回恢复材料',
  };
  const hero = $('hero'), heroRead = U.reading(hero.querySelector('.card__body'), { ghost: U.ghost.card(2), name: '一类备份' });
  const copiesRead = U.reading($('copies'), { ghost: U.ghost.rows(3), name: '各处的备份副本', retry: true });
  const MATERIAL = { current: '当前材料', retained_historical: '保留的历史材料', technical_snapshot: '技术快照', registered_manifest_snapshot: '清单快照' };
  const ASSET_CATEGORY = { boot_media: '启动介质', recovery_tools: '恢复工具', bios_settings: 'BIOS 设置', documentation: '使用说明', windows_iso: 'Windows 安装镜像', winpe_build_material: 'WinPE 制作材料', drivers: '驱动程序', bios_drivers: 'BIOS 与驱动', hash_manifest: '校验清单', core_recovery: '恢复包核心材料' };
  let set = null, bundle = null, bundleSource, verification = null, verificationAt = null, viewer = 'public', mainRevoked = false, verificationRevoked = false;
  const copyColumn = $('copies-section').parentElement, howColumn = $('how-section').parentElement;
  const summaryCards = [$('points-section'), $('files-section')], twoColumns = matchMedia('(min-width: 1100px)');
  function placeSummaryCards(left) {
    for (let i = summaryCards.length - 1; i >= 0; i--) {
      const card = summaryCards[i], column = left.includes(card) ? copyColumn : howColumn;
      const next = summaryCards[i + 1];
      const anchor = next?.parentElement === column ? next : column === howColumn ? $('media-section') : null;
      if (card.parentElement !== column || card.nextElementSibling !== anchor) {
        if (column.moveBefore) column.moveBefore(card, anchor);
        else column.insertBefore(card, anchor);
      }
    }
  }
  function balanceSummaryCards() {
    const grid = $('rec');
    grid.removeAttribute('data-bottom-aligned');
    if (!set || !twoColumns.matches) { placeSummaryCards([]); return; }
    if (grid.hidden) return;
    // 两栏宽度不同，同一张卡的高度也可能不同。按各个排法的实际高度比较。
    let best = [], gap = Infinity;
    for (const left of [[], summaryCards, [summaryCards[0]], [summaryCards[1]]]) {
      placeSummaryCards(left);
      const difference = Math.abs(copyColumn.offsetHeight - howColumn.offsetHeight);
      if (difference < gap) { best = left; gap = difference; }
      if (!gap) break;
    }
    placeSummaryCards(best);
    grid.setAttribute('data-bottom-aligned', '');
  }
  const balanceObserver = new ResizeObserver(() => requestAnimationFrame(balanceSummaryCards));
  for (const card of [...copyColumn.children, ...howColumn.children]) balanceObserver.observe(card);
  Light.add(hero);
  // 从备份总表带着筛选（如“有问题”attention=gap）点进来的：“‹ 备份”回到原来那张带筛选的总表，能后退就直接后退（M115）
  const backLink = document.querySelector('[data-back]'), cameFrom = (() => { try { const u = new URL(document.referrer); return u.origin === location.origin && u.pathname === '/live/backups/' && u.search ? u : null; } catch { return null; } })();
  backLink.href = cameFrom ? cameFrom.pathname + cameFrom.search : route('/live/backups/');
  backLink.addEventListener('click', U.restoreBack);
  const bar = U.topbar({ ask: () => set ? `请看实况备份 ${sp(set.name || '一类备份')}：${copySummary(set).text}。请说明这类资料的副本和校验情况。` : '' });
  function showUnavailable(text = offline() ? missing() : U.waitMissing(nextAt), clear = mainRevoked) {
    const title = U.head(text, { lamp: false });
    heroRead.done(false); copiesRead.done(false);
    U.html($('head'), lampTo('') + title);
    $('rec').hidden = true; Light.tone(hero, null);
    if (clear) {
      if (mainRevoked) document.title = '一类备份 · 实况';
      for (const key of ['meta', 'actions', 'copies', 'cloud', 'points', 'points-result', 'coverage', 'media-counts', 'how', 'how-note', 'verified']) U.html($(key), '', false);
      U.html($('copy-overview').querySelector('div'), '', false);
      for (const key of ['meta', 'coverage', 'copies-section', 'cloud-section', 'points-section', 'media-section', 'copy-overview', 'how-section']) $(key).hidden = true;
      $('rec').hidden = $('files-section').hidden = !filesWatch && !filesState;
      renderVerification();
    }
  }

  function waiting(cloud) {
    // 在队与稳定期互不重叠。合计用来判断是否有等待项，旧回包仍显示合计。
    const key = Object.hasOwn(set, 'transfer_summary') || Object.hasOwn(cloud || {}, 'queued') ? 'queued' : 'waiting';
    const values = [cloud?.[key], cloud?.stable].filter(Number.isFinite), count = values.length ? values.reduce((sum, n) => sum + n, 0) : null;
    return { count, key, target: cloud?.target, lower_bound: cloud?.lower_bound === true || cloud?.q === 'unknown' || values.length < 2 || D.partial(cloud, key) || D.partial(cloud, 'stable') };
  }
  function showCoverage() {
    const coverage = $('coverage'), cloud = set[filesTarget], pending = waiting(cloud), transfer = set.transfer_summary;
    if (!coverage) return;
    const stale = transfer?.q === 'stale' || cloud?.refresh_state === 'failed';
    const quantity = (source, key) => source?.[key] === 0 && (source.lower_bound || D.partial(source, key)) ? '已读范围内 0' : count(source, key);
    const photoCounts = filesTarget === 'photos' && Number.isFinite(cloud?.unconfirmed);
    const wait = D.photoQueue(cloud, pending) || (pending.count === 0 && !pending.lower_bound && !stale ? (photoCounts ? '没有在等上传的' : '没有在等的')
      : filesTarget === 'photos' ? (photoCounts && pending.count != null ? `${quantity(pending, 'count')} 项在等上传` : D.photoUploadWait(pending))
      : pending.count == null ? '待传份数：' + U.waitMissingHtml(nextAt) : `待传 ${quantity(pending, 'count')} ${D.transferUnit(filesTarget)}`);
    const failure = cloud?.failed == null ? '上传失败项数：' + U.waitMissingHtml(nextAt) : `上传失败 ${quantity(cloud, 'failed')} ${D.transferUnit(cloud.target || filesTarget)}`;
    const since = pending.count > 0 && cloud?.pending_oldest_at ? ` · 最早一份从 <span class="backup-time">${esc(U.date(cloud.pending_oldest_at))}</span> 起在等` : '';
    const reason = (pending.lower_bound || cloud?.failed == null || stale) && (absentReason(cloud, pending.key) || absentReason(cloud, 'stable') || absentReason(cloud, 'failed') || cloud?.gap || transfer?.reason);
    const unconfirmed = photoCounts && cloud.unconfirmed > 0 ? ` · ${cloud.unconfirmed} 项已上传、等下次备份核对` : '';
    const blocked = filesTarget === 'photos' && D.photoReadFailure(Number.isFinite(cloud?.external_unreadable) ? cloud : transfer);
    U.html(coverage, notApplicable(transfer) || notApplicable(cloud) ? '这类备份不往云端传' : `${CLOUDS[filesTarget]} · ${stale ? '上次记录 · ' : ''}${wait}${since}${unconfirmed} · ${failure}${blocked ? ' · ' + blocked : ''}${reason ? ` · ${said(reason, '云端传输说明')}` : ''}`);
    coverage.hidden = false;
  }

  function locationHtml(copy, paths, note, empty = U.collectionText('备份位置'), showFull = false) {
    const loc = copy?.location;
    const hiddenPath = viewer !== 'owner' && loc && Object.hasOwn(loc, 'path') && copy?.missing?.location == null;
    const entries = loc?.paths || paths || (loc?.path != null || hiddenPath ? [loc] : null);
    // 给配置搬家箱本机原件的“个”和原有展开箭头一个不断行的边界。
    const copyCountEnd = id === 'devconfig' && copy === set?.local ? '个&#8288;' : '个';
    // M1790：同 /live/backups/ 的“本地位置”：后台标了 visitor_labels.path=hidden 的本人版挂“访客看不到”，访客回包里这条路径是空的（空串或 null）写“这个位置仅本人可见”
    // 副本表和云端表直接按路径分隔符换行读全，不用单行省略号裁掉后半段目录名（明细表 #files 仍走 pathHtml 折叠）。
    const shown = value => showFull ? `<span class="backup-package-path">${pathHtml(value, '备份位置', true)}</span>` : pathHtml(value, '备份位置', true);
    const path = (value, p) => viewer !== 'owner' && (value == null || value === '') ? U.visitorPrivateTag('这个位置仅本人可见', viewer) : U.labeledHtml(p, ['$', 'path'], '这份备份的本地位置', viewer, shown(value));
    if (entries?.length) return `${path(entries[0].path, entries[0])}${entries.length > 1 ? `<details><summary>共 ${entries.length} 个位置，另有 ${entries.length - 1} ${copyCountEnd}</summary><ul class="backup-locations">${entries.slice(1).map(p => `<li>${path(p.path, p)}</li>`).join('')}</ul></details>` : ''}`;
    if (note) return said(note, '本机原件说明');
    const gap = copy?.missing?.location, reason = gap?.reason_code ?? gap;
    // 用户目录的提示缩短后，自动排版会挤窄位置列。保留原来 15 个全角字的宽度，窄处仍能折行。
    if (reason === 'task_profile_binding_unavailable') return '<span style="display:block;inline-size:15em;max-inline-size:100%">等待计划任务确认用户目录</span>';
    return said(({ generated_from_system_inventory: '由系统信息生成，没有原件目录', backup_manifest_unavailable: U.waitMissing(nextAt, '备份清单无法使用', true), source_config_unavailable: U.waitMissing(nextAt, '来源配置无法使用', true), not_recorded: '没有位置记录', read_failed: U.waitMissing(nextAt, '', true), not_applicable: '不适用' })[reason] || (offline() ? '—' : empty), '备份位置');
  }
  // 同一分钟内可能先生成包、几秒后整轮失败，两处都保留各自的时刻。
  const backupTime = at => id === 'devconfig' && /T\d\d:\d\d:\d\d/.test(at) && Number.isFinite(Date.parse(at))
    ? `${stamp(at)}:${String(new Date(at).getUTCSeconds()).padStart(2, '0')}` : stamp(at);
  const pointTime = at => id === 'devconfig' && at ? `包生成于 ${backupTime(at)}` : stamp(at);
  function backupHistory(runs) {
    if (!runs.length) return '';
    const time = run => `<time datetime="${esc(run.at)}">${esc(backupTime(run.at))}</time>`;
    const result = run => id === 'devconfig' ? ({ complete: '整轮成功', failed: '整轮失败', unfinished: '整轮未完成' })[run.status] : RUN_STATUS[run.status];
    const stages = { package: '打包', selection_recheck: '复核源文件清单', source_capture: '读取源文件', collection: '采集', hot: '写入 G 盘', retention: '清理旧包' };
    const tags = runs.map(run => `<li data-state="${run.status}">${time(run)}${result(run)}</li>`);
    const reasons = runs.map(run => {
      const reason = D.backupFailureReason(run.reason_text || run.reason_code);
      const stage = run.status === 'failed' && !run.reason_text && stages[run.failure_stage];
      const detail = [run.package_reused && !U.fieldText(reason, viewer).includes('复用') && '复用已有包',
        stage && `${stage}时出错`, reason || (run.status === 'failed' && !stage && '回执没写原因')]
        .filter(Boolean).map(text => said(text, '备份原因')).join(' · ');
      return detail && `<p class="fe-l3b-note">${time(run)} · ${result(run)}：${detail}</p>`;
    }).join('');
    return `<div class="dossier-card__part backup-history"><p class="dossier-card__sub">最近几次备份</p><ul aria-label="最近几次备份">${tags.join('')}</ul>${reasons}</div>`;
  }
  // 怎么备的（M928 讲清机制）：照后台 mechanism 写这类做什么用、各去处怎么备、留多久删什么；种类代号换成人话，
  // 没对上说法的代号不写、不猜，计划任务名、钟点、天数、大小都从字段取，不手抄。
  const RUN_KIND = {
    windows: (at, by) => by && `${at ? at + ' ' : ''}由${by} 跑`,
    with_cold_round: (at, by) => `${at ? at + ' ' : ''}跟着 H 盘冷备一起复制${by ? `（${by}）` : ''}`,
    with_task: (at, by) => by && `跟着${by} 一起备${at ? `（${at}）` : ''}`,
    after_task: (at, by) => by && `${by} 跑完后接着传${at ? `（${at}）` : ''}`,
    original: () => '原件就放在 G 盘，不另备', retired: () => '已停用，不再定时备',
    manual_on_change: () => '不定时跑，内容有改动时人工核对一遍', on_change: () => '内容一有变动就备',
    project_maintenance: () => '由所属项目自己上传和维护',
  };
  const KEEP_KIND = {
    g: { original: 'G 盘这份就是原件', package: '打成一个包', mirror: '跟本机保持一样', archive: '只留着旧的那份', verified_material: '存核对过的那份',
      image: '做整盘镜像', restore_points: '按恢复点存', inventory: '只存清单，不存软件本身', encrypted_recovery_set: '存密码中心自己加密过的恢复包',
      context_versions: '每次存成完整的一版，整份读回核对过才换成当前版，没成就留着旧版' },
    h: { source_follow_verified_prune: '先只加不删，G 盘上已经删掉、核对过的文件，H 盘才跟着删', veeam_chain_generation_v1: '把当前这条镜像链整条复制过去',
      content_addressed_point_v1: '按内容存恢复点，相同的内容只存一份', password_center_verified_recovery_set_v1: '由密码中心自己的入口写入并核对恢复包',
      context_versions: '复制 G 盘的当前版，复制前整份再核一遍', with_timeaudit: '跟着电脑使用记录那类一起复制' },
  };
  function runText(s) {
    if (!s) return [];
    const at = s.time_beijing ? `${Number(s.cadence_days) > 1 ? `每 ${s.cadence_days} 天` : '每天'} ${s.time_beijing}` : '', by = s.task_name ? `计划任务 ${s.task_name}` : '';
    return [RUN_KIND[s.kind]?.(at, by) || '', [s.enabled === false && '这个计划任务现在关着', s.maintenance_enabled === false && '这一步现在关着',
      Array.isArray(s.trigger_types) && s.trigger_types.includes('Logon') && '登录时也跑一次', s.requires_login === true && '要登录着才跑',
      s.catch_up === true && '错过了开机后补跑', Number(s.retry_count) > 0 && `没成重试 ${s.retry_count} 次`,
      s.native_schedule_enabled === false && 'Veeam 自己的定时关着，只由这个计划任务启动'].filter(Boolean)];
  }
  function keepText(p, target, run) {
    if (!p) return [];
    const n = value => Number(value) > 0 ? value : null, months = n(p.full_every_calendar_months);
    const folders = [...(p.excluded_directory_names || []), ...(p.media_excluded_directory_names || [])].filter(name => typeof name === 'string');
    return [!(p.kind === 'original' && run?.kind === 'original') && KEEP_KIND[target]?.[p.kind],
      ...(p.kind === 'image' ? [months && `${months == 1 ? '每个月' : `每 ${months} 个月`}做一次完整的，其余做增量`, n(p.retention_backup_days) && `保留最近 ${p.retention_backup_days} 天`,
        p.last_full_utc && `上次完整的是 ${U.date(p.last_full_utc)}`, p.next_full_due_utc && `下次完整的在 ${U.date(p.next_full_due_utc)} 前`] : []),
      n(p.retention_count) && `保留最近 ${p.retention_count} 份`, p.versioning === false && '不留旧版本',
      n(p.quarantine_days) && (target === 'h' ? `删之前先留 ${p.quarantine_days} 天` : `本机删掉的先留 ${p.quarantine_days} 天再删`),
      p.include_git_metadata === true && '连 Git 记录一起复制', folders.length && `不收这几个文件夹：${folders.join('、')}`,
      target === 'h' && n(p.minimum_free_bytes) && `H 盘至少留出 ${U.gb(p.minimum_free_bytes)} 空间`].filter(Boolean);
  }
  function renderHow() {
    const m = set.mechanism, section = $('how-section'), note = $('how-note');
    section.hidden = false;
    if (!m || typeof m !== 'object') {
      U.html($('how'), ''); $('how').hidden = true;
      U.html(note, offline() ? esc(missing('备份方式')) : U.waitMissingHtml(nextAt)); note.hidden = false;
      return;
    }
    const schedule = m.schedule || {};
    const line = target => {
      const [run, notes = []] = runText(schedule[target]);
      const main = [run, ...keepText(m[`${target}_policy`], target, schedule[target])].filter(Boolean).join('，');
      return [main, notes.join('，')].filter(Boolean).join('；');
    };
    const rows = [['做什么用', m.purpose != null && said(m.purpose, '这类备份的用途')],
      ...[...PLACES.filter(([key]) => key !== 'local'), ...Object.entries(CLOUDS)].map(([key, name]) => [name, esc(line(key))])]
      .filter(([, value]) => value);
    U.html($('how'), rows.map(([name, value]) => `<div class="rec-fact"><dt>${esc(name)}</dt><dd>${value}${/[。！？]$/.test(value.replace(/<[^>]*>/g, '').trim()) ? '' : '。'}</dd></div>`).join(''));
    $('how').hidden = !rows.length;
    const seen = Object.values(schedule).map(s => s?.observed_at).filter(at => Number.isFinite(Date.parse(at))).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    U.html(note, !rows.length ? offline() ? esc(missing('备份方式')) : U.waitMissingHtml(nextAt) : seen ? `计划任务的设置是 ${esc(stamp(seen))} 读到的` : '');
    note.hidden = !note.textContent;
  }
  function verificationTime(row) {
    return row.at && row.at_precision && !['run_completed', 'not_recorded'].includes(row.at_precision) ? stamp(row.at) : '';
  }
  function renderSet() {
    for (const key of ['copies-section', 'points-section', 'files-section']) $(key).hidden = false;
    document.title = `${sp(set.name || '一类备份')} · 实况`;
    const groups = bundle.restore?.filter(group => group.set === id);
    const points = groups?.flatMap(group => (group.points || []).map(p => ({ ...p, kind: group.kind }))).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const { copies, ...summary } = copySummary(set);
    U.html($('head'), lampTo(summary.lamp) + U.labeledHtml(set, ['$', 'name'], '这类备份资料的名称', viewer, U.head(set.name || '一类备份', { lamp: false })));
    const sizeGap = set.missing?.bytes, imageSize = D.imageBackupGaps(set).size;
    const size = set.bytes != null ? [count(set, 'bytes', U.gb), D.sizeEvidence(set, stamp)].filter(Boolean).join(' · ')
      : imageSize ? U.waitMissing(nextAt, imageSize, true)
      : offline() || sizeGap && sizeGap !== 'read_failed' ? U.collectionText('大小', set, null, 'bytes') : U.waitMissing(nextAt, '', sizeGap === 'read_failed');
    // 备份计划从计划任务和备份程序本身读（schedule）：只在每天定点跑一次时给钟点，保留几份是备份程序轮换已核对归档的上限（M1069）
    const keep = set.schedule?.retention_verified_count;
    const plan = [set.schedule?.time_local && `每天 ${set.schedule.time_local} 备份`, Number.isInteger(keep) && keep > 0 && `最多保留最近 ${keep} 份已核对的归档`].filter(Boolean);
    const explained = set.gap === '只显示有记录的部分'
      && set.g?.copy_evidence?.state === 'ready' && set.h?.copy_evidence?.state === 'ready'
      && (id === 'codex_memory' && set.g.retired || id === 'personal_media' && set.photos?.unconfirmed > 0);
    U.html($('meta'), `${size ? `<span>${esc(size)}</span>` : ''}${plan.map(text => `<span>${esc(text)}</span>`).join('')}${explained ? '' : gap(set)}`); $('meta').hidden = !$('meta').textContent;
    const overview = $('copy-overview');
    U.html(overview.querySelector('div'), [summary.text && `<p>${said(summary.text, '副本情况摘要')}</p>`, summary.why && `<p>${summary.why}</p>`].filter(Boolean).join(''));
    overview.hidden = !summary.text && !summary.why;
    renderHow();
    U.html($('actions'), actionHtml(set));
    Light.tone(hero, summary.tone);
    $('media-section').hidden = id !== 'personal_media';
    if (id === 'personal_media') U.html($('media-counts'), table(['类别', '个数', '大小'], [['photos', '照片'], ['videos', '视频'], ['music', '音乐'], ['audio', '录音']].map(([key, name]) => { const m = set.media?.find(m => m.id === key); return [name, count(m, 'count') + gap(m), esc(mediaSize(m, set.local))]; }), '照片、视频、音乐、录音'));
    const localPackage = set.local_package;
    const targets = notApplicable(set.transfer_summary) ? [] : Object.keys(CLOUDS).filter(key => !notApplicable(set[key]));
    const runs = (set.recent_runs || []).filter(run => run.target !== 'drive' &&
      Object.hasOwn(RUN_STATUS, run.status) && Number.isFinite(Date.parse(run.at))).slice(0, 5);
    const rows = PLACES.map(([key, name], i) => {
      if (key === 'local' && (localPackage || runs.length)) name = '本机原件';
      const copy = set[key], c = copies[i], localNote = key === 'local' && set.local_location_note;
      if (c.skip) return [name, localNote ? said(localNote, '本机原件说明') : '—', notApplicableLabel(set, key), '—', '—'];
      const source = key === 'local' && D.sourceSubsetParts(copy, stamp);
      const rest = [copy?.bytes != null && esc(count(copy, 'bytes', U.gb)), c.archiveList];
      if (id === 'system_images' && key !== 'local') {
        const listed = points?.filter(p => pointTargets(p).includes(key));
        const latest = listed?.find(p => p.at);
        if (listed?.length) rest.push(`清单列出 ${listed.length} 个恢复点${latest ? `，最近恢复点 ${esc(stamp(latest.at))}` : ''}`);
      }
      if (key === 'g' && ['documents_and_local_saves', 'downloads_personal_data'].includes(id) && copy?.bytes_at)
        rest.splice(1, 0, `大小测于 ${esc(stamp(copy.bytes_at).trim())}`);
      const retired = c.retired && copy.reason && said(copy.reason, '停用说明');
      const detail = source?.length ? U.dottedParts([...rest, ...c.reasons, ...source, retired])
        : [...rest, copy && c.why, retired].filter(Boolean).join(' · ');
      const project = key === 'local' && id === 'devconfig'
        ? `<a href="${esc(route('/live/project/?id=devconfig-backup') + '#config')}">看这个包收了什么 ›</a>`
        : key === 'g' && id === 'codex_conversations'
          ? `<a href="${esc(route('/live/project/?id=codex-memory') + '#growth')}">${U.withChevron('看比上一份多收了什么')}</a>` : '';
      const location = locationHtml(copy, key === 'local' ? set.local_paths : null, localNote, U.waitMissing(nextAt), id === 'codex_conversations' && (key === 'g' || key === 'h'));
      const contentGap = key === 'local' && id === 'system_images' ? copy?.missing?.content_at : null;
      const reason = contentGap?.text ?? contentGap?.reason;
      const notApplicableContent = contentGap ? `不适用${reason ? `<small>${said(reason, '内容时间说明')}</small>` : ''}` : '—';
      const why = copy?.fileNotes && copy.why && copy.why !== copy.gap ? said(copy.why, '副本说明') : '';
      const warnings = copy?.fileNotes ? `<details class="backup-note"><summary>副本说明</summary>${why}${copy.fileNotes.slot}</details>` : '';
      const note = c.cold && typeof copy?.gap === 'string' ? { ...copy, gap: copy.gap.replace(/这轮|本轮/g, '上次') } : copy;
      return [`${name}${copy?.scope ? `<small>${said(copy.scope === set.id ? set.name : copy.scope, '备份范围')}</small>` : ''}`, [location, project].filter(Boolean).join(' · '), `${c.lead}${detail ? `<small>${detail}</small>` : ''}${gap(note)}${warnings}` || (offline() ? '—' : U.waitMissingHtml(nextAt)), evidenceTime(c.content, absentReason(copy, 'content_at'), '内容时间', notApplicableContent), evidenceTime(c.checked, absentReason(copy, 'checked_at'), '核对时间')];
    });
    if (localPackage) {
      const completed = `<span class="backup-time">${esc(stamp(localPackage.completed_at))}</span>`;
      const path = `<span class="backup-package-path">${U.labeledHtml(localPackage, ['$', 'path'], '本机备份包的位置', viewer, pathHtml(localPackage.path, '备份位置', true))}</span>`;
      rows.splice(1, 0, ['本机备份包', path, `最近一次备好了 · ${U.trafficBytes(localPackage.bytes)}`, completed, completed]);
    }
    D.backupTable($('copies'), [set], viewer, () => U.html($('copies'), table(['去处', '本地文件夹', '情况', '内容时间', '核对时间'], rows) + backupHistory(runs)));
    const clouds = targets.filter(key => set[key]);
    $('cloud-section').hidden = !targets.length;
    const fullDate = at => at ? `${new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at))} ${U.time(at)}` : '';
    U.html($('cloud'), table(['去处', '位置', '已传 / 共', '在等', '上传失败'], clouds.map(key => {
      const cloud = set[key], pending = waiting(cloud), blocked = D.photoReadFailure(cloud);
      return [`${CLOUDS[key]}${cloud.scope ? `<small>${said(cloud.scope, '备份范围')}</small>` : ''}`, locationHtml(cloud, null, null, U.waitMissing(nextAt, cloud.location_gap)), `${offline() && cloud.sent == null && cloud.total == null ? '—' : esc(D.pair(cloud, key, nextAt))}${cloud.q === 'partial' ? '' : D.progress(cloud.sent, cloud.total)}${gap(cloud)}${blocked ? `<small>${blocked}</small>` : ''}`, `${esc(D.photoQueue(cloud, pending) || D.photoUploadWait(pending))}${cloud.eligible_at && pending.count > 0 ? `<small>${fullDate(cloud.eligible_at)} 后再传</small>` : ''}`, cloud.failed == null && !offline() ? U.waitMissingHtml(nextAt, cloud.missing?.failed?.text) : D.transferCount(cloud, 'failed', key)];
    }), '云端这一轮'));
    if (!targets.includes(filesTarget) && targets.length) resetFiles(clouds[0] || targets[0]);
    const latest = points?.find(p => p.at), restore = set.restore_summary;
    const hasRestorePoint = Number(restore?.count) > 0 && restore?.q !== 'unknown' || !!latest;
    $('points-section').querySelector('.dossier-icon').dataset.icon = hasRestorePoint ? 'restore' : 'clock';
    const dates = [...new Set([restore?.earliest_date, restore?.latest_date].filter(Boolean))].join(' 至 ');
    const restoreMissing = offline() ? U.offlineCardText('这块没存下来，连上后补上。') : U.waitMissing(nextAt, '恢复点清单没读到', restore?.read_error);
    const restoreResult = Object.hasOwn(set, 'restore_summary')
      ? restore?.count == null || restore.q === 'unknown' ? said(restore?.reason === '这次没有读到恢复点清单' ? U.waitMissing(nextAt, '', true) : restore?.reason || restoreMissing, '恢复点清单')
        : [restore.q === 'stale' && '上次记录', `恢复点 ${D.count(restore, 'count')} 个`, dates && `可退回 ${dates}`, restore.reason].filter(Boolean).map(value => said(value)).join(' · ')
      : esc(latest ? `最近可退回 ${stamp(latest.at)}` : groups?.length && groups.every(g => g.q === 'ok' && g.points?.length === 0 && !g.gap)
        ? '已核实没有恢复点' : Array.isArray(groups) ? '已读清单未列出这类恢复点' : restoreMissing);
    const oldMirror = point && id === 'system_images' && bundleSource === 'copy';
    const selectedPoint = !oldMirror && points?.find(p => p.id === point);
    const pointMissing = oldMirror ? '浏览器旧缓存不能确认书签指定的恢复点，下面只列缓存中的恢复点。'
      : point && id !== 'recovery-kit' && !selectedPoint
        ? groups?.some(group => group.q === 'ok') ? '这条链接无法定位原恢复点，下面是当前清单。' : '这次没有读到可供定位的恢复点清单。' : '';
    if (pointsResult) { U.html(pointsResult, [pointMissing, restoreResult].filter(Boolean).join(' · ')); pointsResult.hidden = false; }
    const seen = new Set(), notes = (...parts) => parts.filter(text => text && !seen.has(text) && seen.add(text)).map(text => sp(D.backupRestoreNote(text))).join(' · ');
    const restored = U.mergePrivateRows(points || [], { value: p => p.scope || p, kind: viewer }).map(p => {
      if (p.private_count) return { key: p.key, cls: 'run', html: U.privateSummary(p.private_count) };
      const history = p.restored_at ? `恢复过 · ${stamp(p.restored_at)}` : p.history_from ? `从 ${U.date(p.history_from)} 起没有整机恢复过` : '', group = groups.find(group => group.points?.some(pt => pt.id === p.id));
      const extra = p.id === group?.points?.[0]?.id ? notes(group.restore_sessions?.text, group.gap) : '', note = [history, notes(p.gap), extra].filter(Boolean).join(' · ');
      const picked = p === selectedPoint, kind = p.kind === 'system' ? '整机恢复' : '文件恢复';
      // 恢复点自己的范围和这类资料名不同才写，写成“范围：…”，不和页头的资料名抢名字。
      const scope = p.scope && sp(U.fieldText(p.scope, viewer)) !== sp(U.fieldText(set.name, viewer)) ? ` · 范围：${said(p.scope, '备份范围')}` : '';
      // 点了“这份 ›”或从别处带着这一份进来：这一份多写一行它在哪、哪一天，前面同一句没写过的说明也补上。
      const where = pointPlaces(p), gapText = p.gap ? sp(U.fieldText(p.gap, viewer)) : '';
      const pickedFacts = picked ? [p.at && `这一份：${fullDate(p.at)} 的${kind}点`, where && `存在 ${where}`, gapText && !note.includes(gapText) && gapText].filter(Boolean).join(' · ') : '';
      // 这一份多大（1024 进制）、核对到哪一步、要恢复怎么做：后台给的 bytes、bytes_note、verification、restore_how；大小每份都写，其余点开这一份再写
      const size = Number.isFinite(p.bytes) ? U.gb.scaled(p.bytes) : '';
      const pickedMore = picked ? [['大小', [size, p.bytes_note].filter(Boolean).join('。')], ['核对', p.verification], ['怎么恢复', p.restore_how]].filter(([, v]) => v).map(([k, v]) => `${k}：${U.fieldHtml(v, { name: '恢复点说明', kind: viewer })}`).join('<br>') : '';
      return { key: p.id, cls: `run${picked || (!point && p === points[0]) ? ' is-now' : ''}${picked ? ' is-picked' : ''}`, html: `${U.status(p, { small: true }).lamp}<p class="run__main"><a class="fe-l3b-point" ${picked ? 'aria-current="true"' : ''} href="${esc(route(`/live/backup/?id=${encodeURIComponent(id)}&point=${encodeURIComponent(p.id)}`))}">${esc(pointTime(p.at))} <span>${picked ? '就是这份' : '这份 ›'}</span></a></p><p class="fe-l3b-point-note">${kind}${size ? ` · ${esc(size)}` : ''}${scope}${note ? `<br>${U.fieldHtml(note, { name: '备份内容', kind: viewer })}` : ''}</p>${pickedFacts ? `<p class="fe-l3b-point-pick">${U.fieldHtml(pickedFacts, { name: '备份内容', kind: viewer })}</p>` : ''}${pickedMore ? `<p class="fe-l3b-point-pick">${pickedMore}</p>` : ''}` };
    });
    for (const group of groups || []) { const text = group.points?.length ? '' : notes(group.restore_sessions?.text, group.gap); if (text) restored.push({ key: `restore-history:${group.kind}`, cls: 'run', html: `<p class="fe-l3b-point-note">${U.fieldHtml(text, { name: '备份内容', kind: viewer })}</p>` }); }
    const failedRows = (groups || []).flatMap(group => (group.failed_points || []).map(p => {
      const status = p.state === 'unknown' ? '未核实' : '备份失败';
      const reason = p.reason ? `<p class="fe-l3b-point-note">${said(D.backupFailureReason(p.reason), '失败原因')}</p>` : '';
      return { key: `restore-failed:${group.kind}:${p.id ?? p.at}`, cls: 'run',
        html: `<p class="run__main">${stamp(p.at)} · <span class="backup-copy-state" data-state="${p.state === 'unknown' ? 'unknown' : 'failed'}">${status}</span></p>${reason}` };
    }));
    restored.splice(points?.length ? 1 : 0, 0, ...failedRows);
    if (point) pointLimit = Math.max(pointLimit, restored.findIndex(row => row.key === point) + 1);
    U.list($('points'), restored.length || pointsResult ? restored.slice(0, pointLimit) : [{ key: 'none', cls: 'run run--empty', html: `<p class="run__none">${restoreResult}</p>` }]);
    nextBatch($('points-section'), restored.length, pointLimit, () => { pointLimit += 5; renderSet(); });
    // 带着某一份进来（总表、首页、列表里的链接）：页面停稳后滚到这一份，它一直亮着。
    if (selectedPoint && pointShown !== point) {
      pointShown = point;
      const row = [...$('points').children].find(li => li.dataset.key === point), start = performance.now();
      const go = () => {
        if (document.documentElement.classList.contains('mo-hide') && performance.now() - start < 2000) { requestAnimationFrame(go); return; }
        row?.scrollIntoView({ block: 'center', behavior: 'instant' });
      };
      requestAnimationFrame(go);
    }
    showCoverage();
    for (const control of [filesButton, filesFold]) if (control) control.hidden = !targets.length;
    if (targets.length && filesOpen()) watchFiles();
    $('rec').hidden = false;
    if (verification) renderVerification();
    heroRead.done(); copiesRead.done();
    balanceSummaryCards();
    Light.lightUp([hero, ...$('points').children]);
  }

  function renderVerification(retryAt) {
    const d = verification;
    if (!d && !verificationRevoked) return;
    if (point && d?.point && d.point !== point) {
      U.html($('verified'), `<p class="fe-l3b-note">${esc(missing('这份备份核对的结果'))}</p>`);
      return;
    }
    if (!set) {
      $('rec').hidden = false;
      for (const key of ['copies-section', 'cloud-section', 'points-section', 'media-section', 'how-section']) $(key).hidden = key !== 'copies-section' || !mainRevoked;
      if (!mainRevoked) {
        $('files-section').hidden = true;
        U.html($('head'), lampTo(U.status(d).lamp) + U.head('恢复材料 · 校验结果', { lamp: false }));
        document.title = '恢复材料校验 · 实况'; Light.tone(hero, d);
      }
    }
    if (verificationRevoked) { U.html($('verified'), U.waitLine(U.againWord, '', retryAt)); return; }
    const results = d.rows?.flatMap(row => row.conclusions || []).map(c => c.status) || [], verified = ['sha256_verified', 'current_closure_and_sources_verified', 'reused', 'ok'];
    if (d.file_count == null && !results.length && !d.status) { U.html($('verified'), `<p class="fe-l3b-note">${esc(missing('这份备份核对的结果'))}</p>`); return; }
    const result = results.some(status => status === 'failed') ? '有文件没有通过核对' : results.length && results.every(status => verified.includes(status)) || verified.includes(d.status) ? '核对通过' : offline() ? '' : U.collectionText('核对结果', d);
    const fullDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
    const completed = d.at ? `${fullDate.format(new Date(d.at))} ${U.time(d.at)} 核完` : '';
    const gScope = d.scope === 'registered_g_assets_and_retained_technical_snapshot_integrity';
    const scope = gScope ? '范围：G 盘登记的恢复材料及保留的技术快照' : '';
    const excluded = gScope && d.excluded_non_g_count > 0 ? `另有 ${count(d, 'excluded_non_g_count')} 项未纳入本轮` : '';
    const text = [[result, completed].filter(Boolean).join(' · '), [scope, excluded].filter(Boolean).join(' · '),
      gScope && '只核对材料完整性，未做实际启动或恢复验证。',
      d.file_count == null ? offline() ? '' : U.collectionText('核对的文件数', d) : `这次核对了 ${count(d, 'file_count')} 份文件`,
      viewer === 'public' && Object.hasOwn(d, 'file_name_count') && nameSentence(d.file_name_count, '这次核对的'),
      d.freshly_hashed_file_count != null && d.reused_member_count != null ? (d.reused_member_count > 0 ? `其中 ${count(d, 'freshly_hashed_file_count')} 份这次重新算了一遍校验码；另外 ${count(d, 'reused_member_count')} 份上次核过以后没动过，沿用上次的结果` : `${count(d, 'freshly_hashed_file_count')} 份都重新算了一遍校验码`) : '', U.olderNote?.(d.at, d)].filter(Boolean);
    const summary = text.length ? `${point && !d.point ? `<p class="fe-l3b-note">${offline() ? '下面是最近一次核对，未对应到这份备份。' : `${U.collectionText('这一份的对应结果', d)}，下面是最近一次核对。`}</p>` : ''}${text.map(line => `<p class="fe-l3b-note">${said(line)}</p>`).join('')}` : `<p class="fe-l3b-note">${esc(missing('这份备份核对的结果'))}</p>`;
    const timed = d.rows?.some(row => verificationTime(row));
    // 每样恢复材料一行：先写看得懂的名字和核对结果；后台的技术原名、文件位置收在“原名和位置”里，要查再点开
    const kitName = row => { const raw = U.fieldText(row.name, viewer).trim(); return Object.hasOwn(KIT_NAMES, raw) ? KIT_NAMES[raw] : raw.replace(/CoreRecovery/g, '电脑恢复包'); };
    const kitOrigin = row => { const raw = U.fieldText(row.name, viewer).trim(), paths = (row.conclusions || []).filter(c => c.path), renamed = raw && kitName(row) !== raw;
      // 本人版：恢复材料的位置不给访客的，后台在这条结论的 visitor_labels.path 上标 hidden，位置旁挂签
      const pathTag = c => { const tag = U.visitorLabel(c, 'path', '这个位置', viewer); return tag ? ` ${tag}` : ''; };
      return renamed || paths.length ? `<details class="backup-path"><summary>原名和位置</summary><div>${[renamed && said(row.name, '资产名称'), ...paths.map(c => pathHtml(c.path, '恢复材料路径') + pathTag(c))].filter(Boolean).join('<br>')}</div></details>` : ''; };
    const assets = d.rows?.length ? table(['哪一类', '是什么', '核对结果', '几份文件', ...(timed ? ['核对时间'] : [])], d.rows.slice(0, assetLimit).map(row => [said(ASSET_CATEGORY[row.category] || row.category, '资产类别'), `${esc(kitName(row))}${(row.groups || []).length ? `<small>${(row.groups || []).map(group => said(MATERIAL[group] || group, '材料分组')).join('、')}</small>` : ''}${kitOrigin(row)}`, (row.conclusions || []).map(c => said(VERIFIED[c.status] || c.status, '校验结论')).join('<br>'), count(row, 'count'), ...(timed ? [verificationTime(row)] : [])]), '每样恢复材料核对得怎样', completed) : '';
    U.html($('verified'), summary + assets);
    nextBatch($('verified'), d.rows?.length || 0, assetLimit, () => { assetLimit += 5; renderVerification(); });
  }

  let filesWatch = null, filesHead = null, filesRequest = null, filesState = null, filesTarget = 'photos';
  const pointsResult = $('points-result'), filesButton = $('files-more'), filesFold = $('files-fold'), filesOpen = () => filesButton?.getAttribute('aria-expanded') === 'true';
  const files = $('files'), filesStatus = $('files-status');
  const fileName = value => viewer === 'public' && (value?.hidden_block || value?.hidden || value?.visibility === 'owner' || value?.public === 'owner') ? '—' : pathHtml(value, '文件名');
  // 本人版：后台在这一条文件的 visitor_labels 里标了文件名（name；旧条目用 file_name、filename、relative_path 同名键）的，文件名旁挂签，一条只挂一个；没标的不挂
  const fileTag = item => { const tag = U.visitorLabel(item, ['$', 'name', 'file_name', 'filename', 'relative_path'], '这个文件名', viewer); return tag ? ` ${tag}` : ''; };
  const countWords = n => n >= 10000 ? `${(Math.round(n / 1000) / 10).toLocaleString('zh-CN')} 万个` : `${n.toLocaleString('zh-CN')} 个`;
  const nameSentence = (n, what) => Number.isSafeInteger(n) ? n > 0 ? `这里是${what} ${countWords(n)}文件名，本人版能看到全部，所以不予展示` : '' : `这里是${what}文件名，本人版能看到全部，所以不予展示`;
  let filesPending, removedRevision, filesOffline = false;
  const fileRevision = s => s?.meta?.rev && JSON.stringify([U.listAudience(s.meta), s.meta.rev]);
  function stopFiles() {
    filesWatch?.stop();
    filesWatch = filesPending = filesRequest = null;
    filesStatus.textContent = '';
  }
  function clearFiles(removed = false) {
    removedRevision = removed ? fileRevision(filesState) ?? removedRevision : null;
    filesHead = filesPending = filesRequest = filesState = null; fileLimit = 5;
    filesStatus.textContent = '';
    U.html(files, '');
  }
  function resetFiles(target = filesTarget) {
    stopFiles();
    filesTarget = target;
    clearFiles();
    if (filesFold) filesFold._loaded = false;
  }
  const filesResource = () => `backups/${encodeURIComponent(id)}/files${params.has('fixture') && filesTarget === 'photos' ? '-photos' : ''}`;
  const filesQuery = cursor => ({ target: filesTarget === 'photos' ? set?.photos?.target || 'photos' : null, cursor });
  // 后台这次回 503（重启后首轮发布没齐这类）时手上有数就留着、由共用那句标几点的；只有真没数或 404 才写读不到（D6）
  const fileViewer = s => s.meta?.viewer?.kind || s.viewer?.kind;
  const filesUnavailable = s => !Array.isArray(s.data?.items) || !offline() && s.meta?.status === 404;
  // 首段和续页沿用同一套提示。换受众只接手新的首段，不把续页当首段。
  function removeFilesFor(s, prior, continuation = false) {
    const kind = fileViewer(s), meta = s.meta || {};
    // 无权回包也带 withdrawn。设备失效只撤掉本人份，仍可读本次返回的访客份。
    const forbidden = [401, 403].includes(meta.status);
    const gone = !forbidden && (meta.withdrawn || s.data?.withdrawn || [204, 410].includes(meta.status));
    const invalid = meta.viewer?.device === 'invalid' || s.viewer?.device === 'invalid';
    const denied = forbidden || invalid && kind !== 'public' || s.data?.visibility === 'owner' && kind !== 'owner' ||
      kind === 'owner' && viewer !== 'owner' || s.viewer?.kind && s.viewer.kind !== kind;
    const switched = prior && kind !== fileViewer(prior) && (invalid || s.data || [200, 304].includes(meta.status));
    if (!s.publicPaused && !meta.publicationRevoked && !denied && !gone && !switched) return false;
    clearFiles(true);
    if (s.publicPaused) return true;
    if (meta.publicationRevoked) U.html(files, U.waitLine(U.againWord, '', s.nextAt));
    else if (gone || denied) U.html(files, `<p class="fe-l3b-note">${gone ? '没有这份逐项明细'
      : U.fieldHtml({ visibility: 'owner' }, { name: '逐项明细', kind: 'public' })}</p>`);
    else return continuation;
    return true;
  }
  const fileSample = s => s.data?.source_at || s.data?.at || s.meta?.at;
  const namedFiles = d => d.items.filter(item => item.name != null);
  const fileSize = d => namedFiles(d).length;
  const fileTotal = d => d.listable_count ?? d.total;
  const truncated = d => !d.next && fileTotal(d) > d.items.length + (d.hidden_count || 0);
  // 访客首段可从云端读，续页从源站读，只有云端带发布时刻。
  const sameFiles = (a, b) => fileViewer(a) === fileViewer(b) &&
    (fileViewer(a) === 'public' ? !a.meta.visitorAt || !b.meta.visitorAt || a.meta.visitorAt === b.meta.visitorAt
      : U.listAudience(a.meta) === U.listAudience(b.meta) && a.meta.visitorAt === b.meta.visitorAt) &&
    fileSample(a) && fileSample(a) === fileSample(b) &&
    a.data.total === b.data.total && fileTotal(a.data) === fileTotal(b.data);
  // 续页的游标只表示文件位置。先核对采集时间，再按已展开的范围一次换整份。
  function readFiles(first, current, manual) {
    const depth = () => manual ? fileSize(first.data) + 1
      : Math.min(fileLimit, fileSize(filesState.data)) + (filesRequest ? 5 : 0);
    const obsolete = s => !current() || removeFilesFor(s, first, true);
    return U.refillList(first, depth, async cursor => {
      if (!current() || filesOffline || offline()) return null;
      const s = await window.Live.get(filesResource(), filesQuery(cursor), undefined, true, first.meta.at);
      if (obsolete(s) || s.offline || filesOffline || offline()) return null;
      if (s.again) return s;
      if (filesUnavailable(s) || s.readFailed || s.meta.readFailed || ![200, 304].includes(s.meta.status)) return null;
      if (!sameFiles(first, s)) {
        if (manual) {
          const head = await window.Live.get(filesResource(), filesQuery(null), undefined, true);
          if (!obsolete(head)) await filesPending?.read;
        }
        return null;
      }
      return s;
    }, current, fileSize, manual ? undefined : () => {
      filesStatus.textContent = U.olderNote(filesState.meta.at, { stale: true });
    }).then(data => data && !truncated(data) ? { ...first.data, items: data.items, next: data.next } : null);
  }
  function watchFiles() {
    if (!set || !filesOpen() || notApplicable(set.transfer_summary) || notApplicable(set[filesTarget])) return false;
    if (filesWatch) return true;
    if (!filesState) filesStatus.innerHTML = U.waitLine(U.waitWord, id === 'personal_media' ? `「${CLOUDS[filesTarget]}」的明细` : '逐项明细');
    const resource = filesResource(), query = filesQuery(null);
    filesWatch = window.Live.watch(resource, query, {
      async link(state) {
        if (removeFilesFor(state, filesState)) return;
        filesOffline = state.offline || offline();
        if (filesOffline) filesPending = filesRequest = null;
        if (state.data == null && ['idle', 'wait', 'slow'].includes(state.phase)) return;
        if (!filesState) filesStatus.textContent = '';
        if (filesState && (state.readFailed || state.meta.readFailed || state.meta.status >= 400)) {
          filesStatus.textContent = U.olderNote(filesState.meta.at, { stale: true });
          return;
        }
        if (filesUnavailable(state)) {
          if (!filesState) U.html(files, `<p class="fe-l3b-note">${state.offline ? esc(missing('在等、没传成的资料')) : U.waitMissingHtml(state.nextAt, U.fieldText(state.data?.gap, viewer), state.readFailed)}</p>`);
          return;
        }
        // 备用包只带首段时，保留同一受众已经展开的清单；离线不请求续页。
        if (filesState && (truncated(state.data) || filesOffline && (state.data.next ||
            fileSize(state.data) < Math.min(fileLimit, fileSize(filesState.data))))) {
          filesStatus.textContent = U.olderNote(filesState.meta.at, { stale: true });
          return;
        }
        // 连接状态变化也会重送缓存；撤回后要等原版本重新确认，或读到新版本。
        if (removedRevision && removedRevision === fileRevision(state) && !state.refreshParts) return;
        const head = JSON.stringify([U.listAudience(state.meta), fileSample(state), state.meta.visitorAt, state.data]);
        if (head === filesHead) { filesStatus.textContent = ''; return; }
        if (head === filesPending?.head) return;
        const pending = filesPending = { head };
        const current = () => filesPending === pending;
        let data = state.data;
        if (filesState && data.next) {
          pending.read = readFiles(state, current, false);
          data = await pending.read;
        }
        if (!current()) return;
        filesPending = null;
        if (!data) return;
        filesStatus.textContent = '';
        const changed = filesRequest || !filesState || JSON.stringify(data) !== JSON.stringify(filesState.data);
        if (filesRequest) fileLimit += 5;
        if (!data.next) fileLimit = Math.min(fileLimit, Math.max(5, fileSize(data)));
        filesHead = head; filesRequest = removedRevision = null;
        filesState = { ...state, data };
        if (changed) renderFiles(filesState);
      }
    });
    return true;
  }
  function loadFiles(cursor) {
    if (!cursor || cursor !== filesState?.data.next || filesOffline || offline()) return false;
    if (filesRequest) return filesRequest.promise;
    const request = filesRequest = {};
    return request.promise = readFiles(filesState, () => filesRequest === request, true).then(data => {
      if (filesRequest !== request) return false;
      filesRequest = null;
      if (!data) return false;
      fileLimit += 5;
      filesStatus.textContent = ''; filesState = { ...filesState, data }; renderFiles(filesState); return true;
    });
  }
  function renderFiles(state) {
    const d = state.data, files = d.items || [], named = namedFiles(d);
    if (notApplicable(d)) { U.html($('files'), '<p class="fe-l3b-note">这类备份不往云端传</p>'); return; }
    const dated = files.filter(item => ['waiting', 'queued', 'stable'].includes(item.state)).map(item => Date.parse(item.at)).filter(Number.isFinite), clock = offline() ? state.at : state.now, oldest = d.oldest_wait_days ?? (dated.length && clock ? Math.max(0, Math.floor((Date.parse(clock) - Math.min(...dated)) / 86400000)) : null);
    const { listable_count: total, hidden_count: hidden, scope } = d, pending = scope === 'pending_or_failed';
    const number = n => n.toLocaleString('zh-CN');
    // 访客版旧回包在全部收起时用可列 0 加已收数量。
    const allHidden = hidden > 0 && (hidden === total || total === 0);
    // M1790：文件名整份不给访客时，走全站“整块不给”的样子（共用部件 visitorBlock）；这页没配底图，照卡片本来的样子
    const blocked = D.photoReadFailure(d);
    const veil = allHidden ? U.visitorBlock(blocked ? '这份清单里的{n}文件名' : pending ? '{n}在等、没传成或还没核对的文件名' : '这次备份的{n}文件名', { count: hidden, unit: '个' }) : '';
    const size = allHidden ? '' : blocked ? (total == null ? '清单总数还没核实' : `这份清单共 ${number(total)} 个文件`)
      : `${pending ? '这份清单只列在等、没传成或还没核对的文件' : '这份清单列的是这次备份的文件'}，${total == null ? '共几个还没核实' : `共 ${number(total)} 个`}`;
    const hiddenText = hidden > 0 && hidden < total ? `其中 ${number(hidden)} 个的文件名只给本人看` : '';
    const showTime = id !== 'recovery-kit' || files.some(item => verificationTime(item));
    U.html($('files'), veil + `<p class="fe-l3b-note">${[id === 'personal_media' ? CLOUDS[filesTarget] : '', esc(size + (hiddenText ? `。${hiddenText}` : '')).replace(/本人版?/g, '<span class="backup-phrase">$&</span>'), blocked, oldest != null && `最早一份至少等了 ${said(oldest)} 天`].filter(Boolean).join(' · ')}${gap(d)}</p>`
      + (d.types?.length ? table(['资料类别', '份数'], d.types.filter(t => t.type).map(t => [said(t.type), count(t, 'count') + gap(t)]), '资料类别') : !Array.isArray(d.types) && !offline() ? `<p class="fe-l3b-note">${esc(U.collectionText('资料分类', d))}</p>` : '')
      + (named.length ? table(['资料', '去处', '情况 / 原因', ...(showTime ? ['时刻'] : [])], named.slice(0, fileLimit).map(item => [fileName(item.name) + fileTag(item), said(item.target === 'quark' ? '夸克网盘' : CLOUDS[item.target]), `${STATE[item.state] ? said(STATE[item.state]) : ''}${item.reason ? `<small>${U.labeledHtml(item, 'reason', '文件没传成的原因', viewer, said(item.reason, '没传成的原因'))}</small>` : ''}`, ...(showTime ? [id === 'recovery-kit' ? verificationTime(item) : stamp(item.at)] : [])]), '在等、没传成的资料') : '') + (U.olderNote?.(state.at, state) ? `<p class="fe-l3b-note">${esc(U.olderNote(state.at, state))}</p>` : ''));
    const nextPage = fileLimit >= named.length && Boolean(d.next);
    nextBatch($('files'), named.length, fileLimit, async event => {
      if (!nextPage) { fileLimit += 5; renderFiles(filesState); return; }
      const button = event.currentTarget;
      button.disabled = true;
      button.innerHTML = U.busyHtml();
      if (!await loadFiles(d.next) && button.isConnected) {
        button.disabled = false;
        button.textContent = '重试下一批 ›';
      }
    }, nextPage);
  }
  // 在本页点某一份的“这份 ›”：不重开整页，就地换成这一份亮着、多写它的那一行；地址照样带上这一份，复制出去还是它。
  $('points').addEventListener('click', e => {
    const link = e.target.closest('a.fe-l3b-point');
    if (!link || !set || id === 'recovery-kit' || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const next = new URL(link.href, location.href).searchParams.get('point');
    if (!next) return;
    e.preventDefault();
    point = pointShown = next; params.set('point', next);
    history.replaceState(history.state, '', `${location.pathname}?${params}${location.hash}`);
    renderSet();
    [...$('points').children].find(li => li.dataset.key === next)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  if (filesButton && filesFold) {
    U.fold(filesButton, filesFold, watchFiles, true);
    filesButton.addEventListener('click', () => { if (filesOpen()) watchFiles(); else stopFiles(); });
  }
  if (!id) showUnavailable('没有说是哪类备份');
  else {
    window.Live.watch('backups', null, {
      phase(state) { if (!set && !state.publicPaused && !state.meta?.publicationRevoked && state.meta?.status !== 404 && !U.detailFailure(state)) { heroRead.set(state); copiesRead.set(state); } },
      data(data, meta) {
        const next = data?.sets?.find(item => item.id === id) || null;
        if (viewer !== meta.viewer.kind || (next && set ? next.photos?.target !== set.photos?.target || notApplicable(next[filesTarget]) !== notApplicable(set[filesTarget])
          : !meta.publicationRevoked && !mainRevoked)) resetFiles();
        if (!next && set && viewer === meta.viewer.kind && !meta.withdrawn && !meta.publicationRevoked && !Array.isArray(data?.sets)) return;
        if (viewer !== meta.viewer.kind || meta.withdrawn || meta.publicationRevoked) {
          U.html($('copies'), '', false);
          U.html($('copy-overview').querySelector('div'), '', false);
        }
        viewer = meta.viewer.kind; bundle = data; set = D.backupMember(next, data?.file_warnings, viewer);
        CLOUDS.photos = set?.photos?.target === 'quark' ? '夸克网盘' : set?.photos?.target === 'photos' ? 'Google 相册' : '照片云';
      },
      link(state) {
        bundleSource = state.meta?.source; nextAt = state.nextAt; disconnected = state.offline; bar?.set(state); Light.offline(state.offline);
        const wasRevoked = mainRevoked;
        mainRevoked = !state.offline && state.meta?.publicationRevoked;

        if (state.publicPaused) { verification = verificationAt = null; verificationRevoked = false; showUnavailable(state.text, true); }
        else if (mainRevoked) {
          if (!wasRevoked) showUnavailable('一类备份');
          $('rec').hidden = $('copies-section').hidden = false;
          heroRead.set(state); copiesRead.set(state);
        }
        else if (!set && (state.meta?.status === 404 || U.detailFailure(state)))
          showUnavailable(state.meta?.status === 404 || state.meta?.withdrawn ? '没有这类备份记录' : state.hostOff ? '电脑已关机，开机后可看。' : U.reconnectDetail);
        else if (set) renderSet();
        else if (bundle || state.phase === 'none') {
          showUnavailable();
          if (verification || verificationRevoked) renderVerification();
        } else { heroRead.set(state); copiesRead.set(state); if (state.phase === 'gone') $('rec').hidden = true; }
        // 这页只有这一块：从几点起读不到、手上是几点的，页顶那张卡已经说了，块里不再说第二遍（和自动任务、开场页只留页顶卡一样；D6 复查）
        [hero.querySelector('.card__body'), $('copies-section')].forEach(el => U.blockNote(el, null));
      }
    });
    if (id === 'recovery-kit') {
      $('verification').hidden = false;
      const read = U.reading($('verified'), { ghost: U.ghost.rows(3), name: '这份备份核对的结果', retry: true });
      window.Live.watch('backups/recovery-kit/verification', point ? { point } : null, {
        phase(state) { if (!verification && !state.meta?.publicationRevoked && state.meta?.status !== 404 && !U.detailFailure(state)) read.set(state); },
        data(data, meta) { viewer = meta.viewer.kind; verification = data; verificationAt = meta.at; },
        link(state) {
          verificationRevoked = state.meta?.publicationRevoked;
          if (verificationRevoked) { assetLimit = 5; read.done(false); renderVerification(state.nextAt); }
          else if (!verification && (state.meta?.status === 404 || U.detailFailure(state))) {
            read.done(false);
            U.html($('verified'), `<p class="fe-l3b-note">${esc(state.meta?.status === 404 || state.meta?.withdrawn ? '没有这份核对记录' : state.hostOff ? '电脑已关机，开机后可看。' : U.reconnectDetail)}</p>`);
          }
          else if (verification) { renderVerification(); read.done(); }
          else { read.set(state); if (state.phase === 'none') U.html($('verified'), `<p class="fe-l3b-note">${state.offline ? esc(missing('这份备份核对的结果')) : U.waitMissingHtml(state.nextAt, '', state.readFailed)}</p>`); }
          U.blockNote($('verification'), state);
        }
      });
    }
  }
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('is-ready')));
})();

