// 备份去处、容量与进度；缺值不补零，预测与实测分开。
(() => {
  'use strict';
  const U = window.LiveUI, { esc } = U;
  const emptyText = text => U.offline?.() ? '这块没存下来，连上后补上。' : text;
  // 大小自带来源和时刻（size_source）；整条没齐多半是缺份数或日期，没点名大小的不写“至少”（M1928）
  const partial = (o, key) => o?.q === 'partial' && (o.partial ? o.partial.includes(key) : key !== 'bytes' || !o.size_source);
  const bytes = n => { const power = Math.abs(n) >= 2 ** 30 ? 30 : Math.abs(n) >= 2 ** 20 ? 20 : Math.abs(n) >= 1024 ? 10 : 0, value = n / 2 ** power; return `${Number(value.toFixed(Math.abs(value) < 10 ? 2 : 1))} ${{ 30: 'GB', 20: 'MB', 10: 'KB', 0: 'B' }[power]}`; };
  const count = (o, key, format = String) => { if (o?.[key] == null) return U.offline?.() ? '' : U.collectionText(o?.label || '', o, null, key); const text = key === 'bytes' ? bytes(o[key]) : format(o[key]); return `${(o.lower_bound === true || partial(o, key)) && !/^(至少\s*|不到)/.test(text) ? '至少 ' : ''}${text}`; };
  const gap = o => o?.q === 'partial' && o.gap ? `<small>${esc(o.gap)}</small>` : '';
  const places = { local: '本机', g: 'G 盘', h: 'H 盘', photos: '照片云' };
  function sizeEvidence(o, stamp) {
    const place = o?.size_source === 'photos' && o.photos?.provider_name || places[o?.size_source];
    return !place ? '' : [o.size_source === 'local' ? `${place}原件` : `${place}副本`, o.size_at && stamp(o.size_at).trim()].filter(Boolean).join(' · ');
  }
  // 备份总表那格要一整段纯文字（表格自己按词排），单类详情页用下面的 sourceSubsetParts 分段排
  function sourceSubset(o, stamp) {
    if (!o?.source_subset_confirmed_at) return '';
    const files = Number.isFinite(o.source_subset_files) ? ` ${o.source_subset_files.toLocaleString('zh-CN')} 个文件` : '';
    // 日期时刻整段不拆，跟前面的“·”连着；放不下时只在“·”前面折
    const when = stamp(o.source_subset_confirmed_at).trim().replace(/(\d)-(\d)/g, '$1\u2011$2').replace(/ /g, '\u00a0');
    return `上次核对受管源树${files} ·\u00a0${when}`;
  }
  function sourceSubsetParts(o, stamp) {
    if (!o?.source_subset_confirmed_at) return [];
    const files = Number.isFinite(o.source_subset_files) ? ` ${o.source_subset_files.toLocaleString('zh-CN')} 个文件` : '';
    const when = stamp(o.source_subset_confirmed_at).trim();
    return [esc(`上次核对受管源树${files}`), when && `<span class="live-parts__keep">${esc(when)}</span>`];
  }
  const BACKUP_FAILURES = {
    cold_group_failed: '这轮冷备份没备齐',
    required_backup_previous_file_unavailable: '上一份备份文件不可用，这次没出新包',
    backup_process_interrupted: '备份做到一半被打断',
    backup_run_result_missing: '只记了开始时间，回执没写结果',
    wechat_hot_resource_busy: '微信正占着文件',
    backup_io_or_dependency_failure: '文件读写或依赖出错',
    backup_source_selection_changed_during_collection: '采集期间源文件清单变化',
    backup_sqlite_capture_failed: '没能备好数据库文件',
    backup_vss_cleanup_failed: '备份后没能清理卷影快照',
    backup_vss_delete_target_not_unique: '清理时无法确定唯一的卷影快照',
    wechat_drive_final_verification_failed: '云端文件没通过最后核对',
    wechat_hot_receipt_stale: 'G 盘的微信副本超过可上传的时限',
    complete_with_skipped_files: '备份完成，有文件跳过',
  };
  function backupFailureReason(value) {
    if (typeof value === 'string') {
      const code = value.trim();
      if (Object.hasOwn(BACKUP_FAILURES, code)) return BACKUP_FAILURES[code];
      return /^[a-z][a-z0-9_]*_[a-z0-9_]*$/i.test(code) ? '回执只给了错误代码，具体原因不明' : value;
    }
    if (value && typeof value === 'object') {
      const key = ['value', 'text', 'label'].find(k => typeof value[k] === 'string');
      if (key) return { ...value, [key]: backupFailureReason(value[key]) };
    }
    return value;
  }
  function imageBackupGaps(s) {
    if (s.id !== 'system_images') return {};
    const g = s.g, code = (o, k) => o?.[k] == null && (o?.missing?.[k]?.reason_code ?? o?.missing?.[k]);
    const count = code(g, 'count'), pending = g?.receipt_error === 'receipt_unconfirmed' && g.refresh_state === 'not_recorded';
    // 旧回包把这三项未确认都标作读失败。新回包已分开，按各项自己的原因显示。
    const old = pending && g.state === 'failed' && ['count', 'bytes', 'content_at'].every(k => code(g, k) === 'read_failed');
    const note = (reason, name) => reason === 'receipt_unconfirmed' || old && reason === 'read_failed' ? name + '未确认'
      : reason === 'read_failed' ? name + '这次没读到' : '';
    return { size: note(code(s, 'bytes'), '大小'), bytes: note(code(g, 'bytes'), '整条镜像链大小'),
      content_at: note(code(g, 'content_at'), '内容时间'), count: old ? '回执没写份数'
        : pending && count === 'not_applicable' ? g.missing.count.text : note(count, '份数') };
  }
  // 同轮警告回执给出这次的恢复点，旧点不说明本次生成结果。
  function imageBackupResult(id, key, copy, stamp) {
    if (id !== 'system_images' || key !== 'g' || copy?.state !== 'failed') return null;
    if (copy.status_text || copy.failure_code || copy.failure_reason || copy.failed > 0) return null;
    const warning = copy.restore_warning;
    if (Number.isFinite(Date.parse(warning?.point_at)) && Number.isFinite(Date.parse(warning.finished_at))) {
      const cause = warning.reason === 'disk_layout_changed' ? '磁盘布局有变，已重置增量跟踪' : '';
      return { label: '已生成恢复点，有警告，未通过核验',
        note: [`${stamp(warning.point_at)} 生成恢复点`, `${stamp(warning.finished_at)} 结束`, cause].filter(Boolean).join(' · ') };
    }
    if (copy.receipt_error && copy.receipt_error !== 'receipt_unconfirmed') return null;
    const last = copy.copy_evidence?.latest_usable;
    const known = last?.place === key && last.basis === 'restore_point' && Number.isFinite(Date.parse(last.at));
    return { label: '未通过核验，无法确认这次是否生成恢复点',
      note: [copy.last_attempt_at && `本次尝试 ${stamp(copy.last_attempt_at)}`, known && `最近记录的恢复点 ${stamp(last.at)}`].filter(Boolean).join(' · ') };
  }
  const backupRestoreNote = value => typeof value === 'string' ? value
    .replace(/恢复结果存在选定的还原目录旁，没有集中记录(?:，无法判断全部恢复经过)?/, '每次文件恢复的回执放在选定的恢复目录旁，这里查不全')
    .replace(/软件没有列出取回了哪些文件/, '没记取回了哪些文件')
    .replace(/现有记录只覆盖文件恢复操作，离线整机还原没有可查的记录/, '这页只记文件恢复，整机还原不在这里记') : value;
  const pending = c => { const values = [c.waiting, c.stable].filter(n => n != null); return { target: c.target, count: values.length ? values.reduce((a, n) => a + n, 0) : null, q: values.length < 2 || partial(c, 'waiting') || partial(c, 'stable') ? 'partial' : 'ok' }; };
  // 已传件数和整轮核对是两件事。旧清单只有已上传待核对数。
  function cloudPending(copy) {
    if (!copy || copy.failed > 0 || copy.error || copy.outcome?.state === 'failed' || copy.stale
        || ['failed', 'missing', 'gap', 'stale'].includes(copy.state)) return false;
    return copy.copy_evidence ? copy.copy_evidence.state === 'unknown' : copy.state === 'partial' && copy.unconfirmed > 0;
  }
  function copyState(copy) {
    if (copy?.required === false) return 'none';
    if (!copy || ['unknown', 'offline'].includes(copy.state)) return 'unknown';
    if (copy.failed > 0 || ['missing', 'failed'].includes(copy.state)) return 'gap';
    if (copy.state === 'stale') return 'stale';
    if (copy.waiting > 0 || copy.stable > 0 || ['waiting', 'stable', 'queued'].includes(copy.state)) return 'waiting';
    if (copy.q === 'partial' || !copy.content_at) return 'unknown';
    if (['ready', 'complete', 'completed'].includes(copy.state)) return 'complete';
    if (copy.state === 'partial') return 'gap';
    return copy.sent != null && copy.total != null ? (copy.sent === copy.total ? 'complete' : 'gap') : 'unknown';
  }
  function protection(s) {
    const states = ['g', 'h', 'photos'].map(k => copyState(s[k])).filter(x => x !== 'none');
    if (['local_copy_no_cloud', 'single', 'unknown', 'waiting'].includes(s.protection)) return s.protection;
    if (states.includes('gap')) return 'gap';
    if (states.includes('stale')) return 'stale';
    if (states.includes('unknown') || s.q === 'unknown' || s.q === 'partial' && s.protection === 'complete') return 'unknown';
    return states.includes('waiting') ? 'waiting' : s.protection === 'complete' ? 'complete' : 'unknown';
  }
  const tone = s => U.status(s).tone;
  function backupText(s) {
    const labels = { complete: '齐了', gap: '有缺', waiting: '在等', stale: '旧了', local_copy_no_cloud: '云端还没有', single: '只有一份', unknown: emptyText(U.collectionText("副本情况")) };
    const details = Object.entries(places).filter(([k]) => k !== 'local').flatMap(([k, name]) => {
      const c = s[k], state = copyState(c);
      if (k === 'photos' && c?.provider_name) name = c.provider_name;
      if (state === 'waiting') {
        const wait = pending(c);
        if (k === 'photos') return [photoUploadWait(wait)];
        return [wait.count == null ? `${name}在等${U.offline?.() ? '' : U.collectionText("，份数")}` : `${name} ${transferCount(wait, 'count', k)}在等`];
      }
      return state === 'gap' ? protection(s) === 'local_copy_no_cloud' && k === 'photos' ? [] : [`${name}${c?.state === 'missing' ? '没有副本' : '有缺'}`] : state === 'stale' ? [`${name}副本旧了`] : [];
    });
    return [labels[protection(s)], ...details].join(' · ');
  }
  const transferUnit = target => target === 'quark' ? '项媒体' : target === 'photos' ? '项照片或视频' : '份';
  const transferCount = (o, key, target) => count(o, key) + (o?.[key] == null ? '' : ` ${transferUnit(target === 'photos' ? o.target || target : target)}`);
  const photoUploadWait = wait => wait.count == null ? (wait.target === 'quark' ? '在等上传的媒体数没读到' : '在等上传的照片视频数没读到') : `${transferCount(wait, 'count', 'photos')}在等上传`;
  function photoQueue(o, wait) {
    const queued = o?.[wait.key || 'waiting'];
    if (!Number.isFinite(o?.external_unreadable) || !Number.isFinite(queued) || !(o.stable > 0) || wait.lower_bound || partial(wait, 'count')) return '';
    return `${queued} 项在排队上传，${o.stable} 项等文件稳定后再传`;
  }
  const photoReadFailure = o => Number.isFinite(o?.external_unreadable) && o.external_unreadable > 0
    ? `${o.external_unreadable} 项读不到外部原图，已停止重试` : '';
  function pair(o, target, nextAt) {
    const missingPart = (label, key) => {
      const text = U.collectionText(label, o, null, key);
      return text.endsWith(U.waitWord) ? `${label}：${U.waitMissing(nextAt, o?.gap, o?.read_error)}` : text;
    };
    if (o?.sent != null && o?.total != null) return `${o.lower_bound === true || partial(o, 'sent') || partial(o, 'total') ? '至少 ' : ''}${o.sent} / ${o.total}${target ? ' ' + transferUnit(target === 'photos' ? o.target || target : target) : ''}`;
    if (o?.sent == null && o?.total == null && !o?.missing?.sent && !o?.missing?.total) return U.offline?.() ? '' : missingPart('上传进度');
    return [['sent', '已传'], ['total', '总数']].map(([key, label]) => {
      if (o?.[key] == null) return U.offline?.() ? '' : missingPart(label, key);
      return `${label} ${target ? transferCount(o, key, target) : count(o, key)}`;
    }).filter(Boolean).join(' · ');
  }
  function backupCounts(sets) {
    return Object.fromEntries(['complete', 'gap', 'waiting', 'stale', 'local_copy_no_cloud', 'single', 'unknown'].map(k => [k, sets.filter(s => protection(s) === k).length]));
  }
  function backupTotals(sets, summary = {}, nextAt) {
    const latest = key => sets.map(s => s[key]?.content_at).filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1) || null;
    const clouds = sets.filter(s => s.photos && s.photos.required !== false).map(s => s.photos), keys = ['sent', 'total', 'waiting', 'failed', 'stable'];
    const sum = key => { const values = clouds.map(c => c[key]).filter(n => n != null); return values.length ? values.reduce((a, n) => a + n, 0) : null; };
    const photos = Object.fromEntries(keys.map(k => [k, summary.photos?.[k] ?? sum(k)]));
    const provider = summary.photos?.target ? summary.photos : clouds.find(c => c.target);
    if (provider) Object.assign(photos, {target: provider.target, provider_name: provider.provider_name, scope: provider.scope});
    photos.unconfirmed = sum('unconfirmed');
    photos.external_unreadable = Object.hasOwn(summary.photos || {}, 'external_unreadable') ? summary.photos.external_unreadable : sum('external_unreadable');
    photos.partial = keys.filter(k => partial(summary.photos, k) || clouds.some(c => c[k] == null || partial(c, k)));
    const unread = sets.filter(s => !s.private_count && s.photos?.required !== false && !s.photos?.retired && s.photos?.applicable !== false && s.photos?.state !== 'not_applicable' && keys.some(k => s.photos?.[k] == null));
    const missing = unread.filter(s => s.photos?.state === 'missing').map(s => `${s.name || s.id}云端还没有`);
    const waiting = unread.filter(s => s.photos?.state !== 'missing');
    photos.q = photos.partial.length ? 'partial' : 'ok';
    photos.gap = summary.photos?.gap || [...missing, photos.partial.length && waiting.length && !U.offline?.() && waiting.map(s => s.name || s.id).join('、') + '的云端份数：' + U.waitMissing(nextAt)].filter(Boolean).join('；');
    const out = { photos };
    for (const k of ['g', 'h']) { out[k] = summary[k + '_latest_at'] ?? latest(k); out[k + '_partial'] = partial(summary, k + '_latest_at') || summary[k + '_latest_at'] == null && (sets.some(s => s[k]?.required !== false && (!s[k]?.content_at || copyState(s[k]) === 'unknown'))); }
    return out;
  }
  const destination = (s, key) => s[key] ?? null;
  const stored = c => ['count', 'bytes', 'sent', 'total', 'content_at'].some(k => c?.[k] != null);
  function cell(s, key, unread = false) {
    const c = destination(s, key), state = copyState(c), labels = { complete: '齐了', gap: '有缺', stale: '旧了', waiting: '在等', none: '不需要', unknown: emptyText(U.collectionText()) };
    const cloud = key === 'photos', detail = [], missing = [];
    if (state === 'unknown' && unread && !U.offline?.()) return '<td data-state="unknown">—</td>';
    if (c?.state === 'missing') return `<td data-state="gap"><b>${cloud ? '云端还没有' : '缺'}</b></td>`;
    // 带归档数的副本，count 是核过的受管文件数，不写成份数（M781，同单类页）
    if (U.offline?.()) {
      const values = [c?.content_at ? U.date(c.content_at) : '', c?.count != null ? `${count(c, 'count')} ${Number.isInteger(c.archive_count) ? '个受管文件' : '份'}` : '', c?.bytes != null ? count(c, 'bytes') : '', c?.sent != null && c?.total != null ? pair(c, key) : [c?.sent != null ? `已传 ${transferCount(c, 'sent', key)}` : '', c?.total != null ? `共 ${transferCount(c, 'total', key)}` : ''].filter(Boolean).join(' · ') || (c?.waiting > 0 || c?.stable > 0 ? `在等 ${transferCount(pending(c), 'count', key)}` : '')].filter(Boolean);
      return `<td data-state="${state}">${state === 'unknown' ? '' : `<b>${labels[state]}</b>`}${(values.length ? values : state === 'unknown' ? [emptyText('')] : []).map(t => `<small>${esc(t)}</small>`).join('')}${gap(c)}</td>`;
    }
    if (state !== 'none') {
      if (c?.content_at) detail.push(U.date(c.content_at)); else if (c?.state !== 'missing') missing.push('日期');
      if (cloud) { if (c?.sent != null && c?.total != null) detail.push(pair(c, key)); else if (state === 'waiting') detail.push(photoUploadWait(pending(c))); else missing.push('份数'); }
      if (state !== 'unknown' && missing.length && !U.offline?.()) detail.push(`${missing.join('、')}${U.collectionText()}`);
    }
    return `<td data-state="${state}">${state === 'unknown' ? `<small>${labels[state]}</small>` : `<b>${labels[state]}</b>`}${detail.map(t => `<small>${esc(t)}</small>`).join('')}${gap(c)}</td>`;
  }
  function grid(host, sets, names, route, viewer) {
    const unread = Object.keys(names).filter(key => sets?.length && sets.every(s => U.offline?.() ? !stored(destination(s, key)) : copyState(destination(s, key)) === 'unknown'));
    if (U.offline?.()) names = Object.fromEntries(Object.entries(names).filter(([key]) => !unread.includes(key)));
    if (U.offline?.() && (!sets?.length || !Object.keys(names).length)) { host.innerHTML = `<p class="pj-note">${emptyText('')}</p>`; return; }
    const name = s => U.fieldHtml?.(s.name || s.id, { name: '资料', place: 'label', kind: viewer }) ?? esc(s.name || s.id);
    const note = s => name(s) !== esc(s.name || s.id) ? U.fieldHtml(s.name || s.id, { name: '资料', kind: viewer, marker: true }) : U.visibilityNote(s, viewer, '这类资料的名称');
    host.innerHTML = sets == null ? `<p class="pj-note">${U.collectionText()}</p>` : `<table class="backup-grid"><thead><tr><th>资料</th>${Object.entries(names).map(([key,n]) => `<th scope="col">${esc(n)}${unread.includes(key) ? `<small>${U.collectionText()}</small>` : key === 'photos' ? '<small>已传 / 共</small>' : ''}</th>`).join('')}</tr></thead><tbody>${sets.map(s => `<tr><th scope="row"><a href="${esc(route(`/live/backup/?id=${encodeURIComponent(s.id)}`))}">${name(s)} ›</a>${note(s) ? `<small>${note(s)}</small>` : ''}</th>${Object.keys(names).map(k => cell(s, k, unread.includes(k))).join('')}</tr>`).join('')}</tbody></table>`;

  }
  function progress(sent, total) {
    return Number.isFinite(sent) && Number.isFinite(total) && total > 0 ? `<progress class="data-progress" value="${Math.max(0, Math.min(sent, total))}" max="${total}" aria-label="已传 ${sent} / 共 ${total}"></progress>` : '';
  }
  function spaceData(v) {
    const h = v.space_history;
    if (!h?.points?.length) return null;
    const points = h.points.map(([t, n]) => [t, n == null ? null : n / 2 ** 30]), last = points.at(-1);
    const ahead = Math.min(v.days_to_full, 60), end = v.days_to_full > 0 && v.free != null && last[1] != null ? last[0] + ahead * 86400 : null;
    return { from: h.from, to: end ? new Date(end * 1000).toISOString() : h.to, series: [{ id: 'free', unit: 'GB', points }, { id: 'forecast', unit: 'GB', points: end ? [[last[0], v.free / 2 ** 30], [end, v.free / 2 ** 30 * (1 - ahead / v.days_to_full)]] : [] }] };
  }
  function nextBatch(target, total, shown, advance, nextPage = false) {
    target.querySelector?.('[data-batch-more]')?.remove();
    if (shown >= total && !nextPage) return;
    const button = document.createElement('button'); button.type = 'button'; button.className = 'more fe-l3b-more'; button.setAttribute('data-batch-more', '');
    button.textContent = nextPage ? '读下一批 ›' : `再看 ${Math.min(5, total - shown)} 条（还有 ${total - shown} 条）`;
    if (nextPage) button.setAttribute('data-needs-pc', '');
    button.addEventListener('click', advance); target.append(button);
  }
  // 同一份正文供页内查找和滚动。首批撑开阅读区，后文随它的实际高度排在下方，
  // 不用估行高，也能在折叠时排好。继续读时保留上文，外层最多长到两批。
  function warningBatches(host, groups, total, old) {
    const prose = total == null, tag = prose ? 'span' : 'div';
    const view = document.createElement(tag);
    (prose ? host.firstElementChild : host).replaceChildren(view);
    const place = { expanded: !!old?.expanded, top: old?.top || 0 };
    view.tabIndex = 0;
    view.setAttribute('aria-label', '备份说明');
    view.setAttribute('role', 'region');
    view.style.cssText = 'display:block;position:relative;overflow:auto;overflow-wrap:anywhere;min-width:0';
    const parts = groups.map(html => {
      const part = document.createElement(tag);
      part.style.display = 'block'; part.innerHTML = html;
      return part;
    });
    const tail = document.createElement(tag);
    tail.style.cssText = 'position:absolute;inset:100% 0 auto;display:block';
    view.replaceChildren(parts[0], tail);
    tail.append(...parts.slice(1));
    if (place.expanded) tail.before(parts[1]);
    const top = part => part.offsetTop + (part.parentElement === tail ? tail.offsetTop : 0);
    let shown = 0;
    function sync() {
      if (!view.isConnected || view.onscroll !== sync) return;
      let n = place.expanded ? 2 : 1;
      if (view.clientHeight) {
        place.top = view.scrollTop;
        const bottom = place.top + view.clientHeight + 1;
        let limit = parts.length;
        if (bottom >= view.scrollHeight) n = limit;
        while (n < limit) {
          const mid = (n + limit) >> 1, part = parts[mid];
          if (top(part) + part.offsetHeight <= bottom) n = mid + 1;
          else limit = mid;
        }
      }
      if (n === shown) return;
      shown = n;
      const focused = document.activeElement?.hasAttribute('data-batch-more') && host.contains(document.activeElement);
      nextBatch(host, prose ? parts.length : total, prose ? n : Math.min(total, 5 * n), advance, prose && n < parts.length);
      const more = host.querySelector('[data-batch-more]');
      more?.removeAttribute('data-needs-pc');
      if (focused) (more || view).focus({ preventScroll: true });
    }
    function advance() {
      sync();
      if (!view.isConnected || view.onscroll !== sync || shown >= parts.length) return;
      if (!place.expanded && !view.scrollTop) {
        tail.before(parts[1]); place.expanded = true;
      } else {
        const part = parts[shown], start = top(part);
        const end = start + part.offsetHeight - view.clientHeight;
        view.scrollTop = Math.min(end, Math.max(start, view.scrollTop + view.clientHeight));
      }
      sync();
    }
    view.onscroll = sync;
    place.restore = () => {
      // 浏览器查找也会自动展开详情，已定位到正文时不抢回原滚动位置。
      if (place.top && view.clientHeight && !view.scrollTop) view.scrollTop = place.top;
      sync();
    };
    place.restore();
    return place;
  }
  function reopenWarnings(event) {
    if (event.target.open) for (const list of event.target.querySelectorAll('[data-file-notes]')) list._place?.restore();
  }
  // 只拆本包按成员和去处拼入的逐件清单。旧包拼去重后的原句，新包只拼统计句。
  function backupMember(set, rows, kind) {
    if (!set || !rows?.length) return set;
    const member = { ...set };
    for (const target of ['g', 'h']) {
      const copy = set[target];
      const items = rows.filter(r => r.target === target && (r.set_id === set.id || set.id === 'recovery-kit' && r.set_id === 'recovery_kit'));
      if (!copy || !items.length) continue;
      const count = `跳过记录 ${items.length.toLocaleString('zh-CN')} 条`;
      let why = U.fieldText(copy.why, kind), status = U.fieldText(copy.status_text, kind);
      const summary = why.match(/^跳过记录 [\d,]+ 条（[^）]+）/)?.[0];
      const texts = summary ? [] : items.map(r => U.fieldText(r.text, kind));
      const block = summary || [...new Set(texts)].join(' ');
      while (block && (why === block || why.startsWith(block + ' '))) why = why.slice(block.length).trimStart();
      if (target === 'g' && !copy.source_removals_only && block && (status === block || status.endsWith('。' + block)))
        status = status.slice(0, -block.length).replace(/。+$/, '');
      const reasons = new Map();
      if (!summary) for (const text of texts) {
        const reason = text.split('跳过了 ', 1)[0].match(/因(目标盘空间不足|文件正在使用|源文件已不存在|源文件拒绝访问|安全软件移除|安全软件拦截|扣除预留后可用空间不足|目标盘写入返回空间不足|目标盘空间检查未通过)$/)?.[1] || '其他';
        reasons.set(reason, (reasons.get(reason) || 0) + 1);
      }
      const byReason = [...reasons].map(([reason, n]) => `${reason} ${n.toLocaleString('zh-CN')} 条`).join('、');
      const key = JSON.stringify([kind, set.id, target, copy.last_attempt_at, items[0].at]);
      const field = (raw, value) => U.fieldText(raw, kind) === value ? raw : value || null;
      const fileNotes = { key, items, count, summary: summary || `${count}（${byReason}）`, slot: `<div data-file-notes="${esc(key)}"></div>` };
      member[target] = { ...copy, fileNotes, why: field(copy.why, why), status_text: field(copy.status_text, status) };
    }
    return member;
  }
  // 刷新只续同一批、同一身份的展开范围，正文永远从眼下这份读。
  function backupTable(root, sets, kind, draw) {
    root.addEventListener('toggle', reopenWarnings, true);
    const saved = new Map();
    for (const list of root.querySelectorAll('[data-file-notes]')) {
      saved.set(list.dataset.fileNotes, { place: list._place, open: list.closest('details').open, outer: list.closest('.backup-info')?.open });
    }
    draw();
    const notes = new Map();
    for (const s of sets) for (const copy of [s.g, s.h]) if (copy?.fileNotes) notes.set(copy.fileNotes.key, copy.fileNotes.items);
    for (const list of root.querySelectorAll('[data-file-notes]')) {
      const key = list.dataset.fileNotes, rows = notes.get(key), old = saved.get(key);
      if (list._rows === rows && list.childElementCount) continue;
      list.replaceChildren(); list._rows = rows; list._place = null;
      if (!rows?.length) continue;
      if (old?.outer) list.closest('.backup-info').open = true;
      list.closest('details').open = !!old?.open;
      const groups = [];
      for (let i = 0; i < rows.length; i += 5) groups.push(rows.slice(i, i + 5).map(r => {
        const at = Number.isFinite(Date.parse(r.at)) ? `${U.date(r.at)} ${U.time(r.at)} · ` : '';
        return `<div>${esc(at)}${U.fieldHtml(r, { kind, name: '备份说明' })}</div>`;
      }).join(''));
      if (groups.length === 1) list.innerHTML = groups[0];
      else list._place = warningBatches(list, groups, rows.length, old?.place);
    }
  }
  window.LiveDataViz = { nextBatch, warningBatches, backupMember, backupTable, partial, bytes, count, gap, pair, transferUnit, transferCount, photoUploadWait, photoQueue, photoReadFailure, cloudPending, tone, backupText, copyState, protection, backupCounts, backupTotals, grid, cell, progress, spaceData, sizeEvidence, sourceSubset, sourceSubsetParts, imageBackupGaps, imageBackupResult, backupFailureReason, backupRestoreNote };
})();
