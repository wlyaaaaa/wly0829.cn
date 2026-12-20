// 首页和电脑页共用同一份工作名单。到期只更新这块，不等整页读到下一批。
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
  window.showRestart = function showRestart(host, it, kind, route, archive) {
    clearTimeout(host._restartTimer);
    const home = host.classList.contains('kv-restart');
    host.hidden = home && archive;
    if (host.hidden || !it || it.q === 'warming') {
      U.html(host, host.hidden ? '' : it ? U.waitCell(U.waitWord, '重启影响', true) : '重启影响未确认，这次没有工作名单');
      return;
    }
    const stamp = U.archiveStamp(it.at);
    const left = Date.parse(it.valid_until) - Date.parse(window.Live.clock());
    const old = archive || U.isStale(it) || !stamp || !(left > 0);
    const fields = Object.values(it.field_gaps || {}).filter(Boolean);
    const partial = it.q !== 'ok' || it.partial?.length || fields.length;
    const jobs = it.items || [];
    const count = it.count ?? (Number.isInteger(it.chats) && Number.isInteger(it.tasks) ? it.chats + it.tasks : jobs.length || null);
    const known = count > 0, clear = count === 0 && !partial;
    const title = !old && known ? '建议先别重启' : !old && clear ? '可以重启' : '还不能判断能否重启';
    const impact = `重启${partial ? '至少' : ''}会打断 ${count} 项工作`;
    const last = Object.values(it.source_at || {}).filter(t => Number.isFinite(Date.parse(t))).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    const timing = stamp ? (archive ? '这是断线前的记录' : '名单已过期') : last ? `最后一份名单只到 ${U.archiveStamp(last)}` : '还没有带时间的工作名单';
    const reason = old ? timing + (known ? `，当时${impact}` : clear ? '，当时没有会被打断的工作' : '')
      : known ? impact : clear ? '没有会被打断的工作' : '工作名单还没齐';
    const gaps = fields.length ? [...new Set(fields.flatMap(x => typeof x === 'string' ? x.split('，').map(reason =>
      reason.replace(/部分对话没有可确认的本轮状态/g, '部分对话当前状态未确认')) : [x]))] : [it.gap || (partial && '对话和任务的运行情况还没核全')].filter(Boolean);
    const gap = gaps.map(x => U.fieldHtml(x, { name: '工作名单缺项', kind })).join('，');
    const links = jobs.map(job => jobLine(job, kind, route));
    const hidden = count - jobs.length;
    if (hidden > 0) links.push(kind === 'public' && it.count != null
      ? U.visitorPrivateTag(`${hidden} 项工作名称仅本人可见`, kind)
      : `这份记录缺 ${hidden} 项工作名称`);
    const rows = links.map(link => `<div>${link}</div>`).join('');
    const open = host.querySelector('details[open]') ? ' open' : '';
    const list = !rows ? '' : home ? `<details data-fold-anchor data-key="restart-jobs"${open}><summary class="more">${old ? '查看当时的工作' : '查看受影响的工作'} <span class="more__chev">›</span></summary>${rows}</details>` : rows;
    U.html(host, `<strong>${title}${stamp ? `　<time>${U.esc(stamp)}</time>` : ''}</strong><span>${reason}。${gap}</span>${list}`, false);
    if (!old) host._restartTimer = setTimeout(() => {
      if (host.isConnected && host.querySelector('strong')) showRestart(host, it, kind, route, archive);
    }, left + 1);
  };
})();
