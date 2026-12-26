// 首页和电脑页共用重启建议。本人看各自的实时正文，访客看独立更新的公开名单。
(() => {
  const U = window.LiveUI;
  function jobLine(job, kind, route) {
    const chat = job.kind === 'chat' || job.live === true || job.open?.conversation;
    const key = chat ? 'title' : 'name', what = chat ? 'AI 对话' : '计划任务';
    if (kind === 'public' && U.visitorWholeHidden(job, ['$', key])) return U.visitorPrivateTag(what + '仅本人可见', kind);
    const label = U.fieldHtml(job[key] || job.text || what, { name: what, place: 'label', kind, tag: false });
    const href = job.href || (job.id && job.detail !== false && `/live/${chat ? 'chat' : 'task'}/?id=${encodeURIComponent(job.id)}`);
    const link = href ? `<a class="hero__item" href="${U.esc(route(href))}">${U.withChevron(label, true)}</a>` : label;
    return link + U.visitorLabel(job, ['$', key, 'text'], what, kind);
  }
  let panel, reading, pending, expiry, checkedAt;
  const deadline = value => typeof value === 'number' ? value * 1000 : Date.parse(value);
  function paint() {
    clearTimeout(expiry);
    if (!panel?.host.isConnected) return;
    const { host, route, archive, kind, basisGap } = panel;
    const home = host.classList.contains('kv-restart');
    const it = reading?.impact;
    const stamp = it && U.archiveStamp(it.at);
    const until = it?.valid_until == null ? reading?.until : Math.min(reading.until, deadline(it.valid_until));
    const left = until - Date.now();
    host.hidden = false;
    if (archive || window.Live.offline() || !stamp || !(left > 0) || U.isStale(it) || it.q === 'warming') {
      U.html(host, (basisGap ? U.esc(basisGap) + '。' : '') + '重启影响暂无实时状态，等待更新');
      return;
    }
    expiry = setTimeout(paint, left + 1);
    // 总状态也会因健康读数而降为 partial，只有工作名单缺项才把件数当作下限。
    const { health, ...work } = it.field_gaps || {};
    const fields = Object.values(work).filter(Boolean);
    const keys = Array.isArray(it.partial) ? it.partial : [];
    const missing = Array.isArray(it.health_gaps) ? it.health_gaps : Array.isArray(it.lamp_missing) ? it.lamp_missing : [];
    const healthGap = missing.filter(Boolean).join('、') || health || basisGap || (keys.includes('health') && '电脑健康状况暂缺最新依据');
    const workPartial = fields.length > 0 || keys.some(key => key !== 'health') ||
      it.q !== 'ok' && !(it.q === 'partial' && healthGap);
    const jobs = Array.isArray(it.items) ? it.items : [];
    const count = it.count ?? (Number.isInteger(it.chats) && Number.isInteger(it.tasks) ? it.chats + it.tasks : jobs.length || null);
    const known = count > 0, clear = count === 0 && !workPartial;
    const title = known ? '建议先别重启' : healthGap ? '暂时无法判断是否适合重启' : clear ? '可以重启' : '还不能判断能否重启';
    const impact = `重启${workPartial ? '至少' : ''}会打断 ${count} 项工作`;
    const reason = known ? impact : clear ? '没有会被打断的工作' : '工作名单还没齐';
    // 新包的 gap 合并了两类原因，不能把整句再当作工作缺项。
    if (!fields.length && workPartial) fields.push(!healthGap && it.gap || '对话和任务的运行情况还没核全');
    const gaps = [...new Set(fields.flatMap(x => typeof x === 'string' ? x.split('，').map(reason =>
      reason.replace(/部分对话没有可确认的本轮状态/g, '部分对话当前状态未确认')) : [x]))];
    const gap = gaps.map(x => U.fieldHtml(x, { name: '工作名单缺项', kind })).join('，');
    const links = jobs.map(job => jobLine(job, kind, route));
    const hidden = count - jobs.length;
    if (hidden > 0) links.push(kind === 'public' && it.count != null
      ? U.visitorPrivateTag(`${hidden} 项工作名称仅本人可见`, kind)
      : `这份记录缺 ${hidden} 项工作名称`);
    const rows = links.map(link => `<div>${link}</div>`).join('');
    const open = host.querySelector('details[open]') ? ' open' : '';
    const list = !rows ? '' : home ? `<details data-fold-anchor data-key="restart-jobs"${open}><summary class="more">查看受影响的工作 <span class="more__chev">›</span></summary>${rows}</details>` : rows;
    U.html(host, `<strong>${title}${stamp ? `　<time>${U.esc(stamp)}</time>` : ''}</strong><span>${healthGap ? U.fieldHtml(healthGap, { name: '电脑健康状况', kind }) + '。' : ''}${reason}。${gap}</span>${list}`, false);
  }
  function refresh(force = false) {
    if (!panel || panel.kind !== 'public' || document.hidden || pending || panel.archive || window.Live.offline()) return;
    if (!force && Date.now() - checkedAt < 29000) return;
    checkedAt = Date.now();
    const request = pending = window.Live.restartReading().catch(() => null).then(value => {
      if (pending !== request) return;
      pending = null;
      reading = !panel.archive && !window.Live.offline() ? value : null;
      paint();
    });
  }
  function clearReading() {
    reading = checkedAt = pending = null;
  }
  window.showRestart = (host, route, archive, viewer, impact, basisGap = '') => {
    // 本人名单只随本页实时正文更新。切换来源时，晚到的公开稿也不能盖掉它。
    const kind = viewer === 'owner' ? 'owner' : 'public';
    if (archive || window.Live.offline() || panel?.kind !== kind) clearReading();
    panel = { host, route, archive, kind, basisGap };
    if (kind === 'owner' && !archive && !window.Live.offline()) reading = impact ? { impact, until: deadline(impact.valid_until) } : null;
    paint();
    refresh();
  };
  // 共用页面的轮询和手动刷新，名单到期单独清除。
  window.showRestart.refresh = refresh;
  window.showRestart.clear = (detach = false) => {
    clearReading();
    if (detach) panel = null;
    paint();
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { paint(); refresh(); } });
})();
