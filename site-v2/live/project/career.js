(() => {
  'use strict';
  const U = window.LiveUI, { esc } = U, ID = 'career-development', MISSING = () => window.ProjectAdditions.missing(), PAGE = 5;
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const iso = at => at?.length === 10 || /(?:Z|[+-]\d\d:\d\d)$/.test(at || '') ? at : at && `${at}+08:00`;
  const parts = at => Number.isFinite(Date.parse(iso(at))) && Object.fromEntries(fmt.formatToParts(new Date(iso(at))).map(p => [p.type, p.value]));
  const nowYear = () => parts(window.Live?.clock?.() || new Date().toISOString())?.year;
  const date = (at, time = false) => { const p = parts(at); return p ? `${p.year !== nowYear() ? `${p.year}年` : ''}${+p.month}月${+p.day}日${time && at.length > 10 ? ` ${p.hour}:${p.minute}` : ''}` : ''; };
  const day = at => { const p = parts(at); return p ? Date.UTC(p.year, p.month - 1, p.day) : NaN; };
  const age = at => { const n = (day(new Date().toISOString()) - day(at)) / 86400000; return n > 0 ? `${n} 天前` : Number.isFinite(n) ? '今天' : ''; };
  const count = (value, unit) => Number.isFinite(value) ? `<span class="career-number">${value.toLocaleString('zh-CN')}${unit ? ` <small>${esc(unit)}</small>` : ''}</span>` : MISSING();
  const cutoff = (at, label = '截至', freshness) => [date(at, true) && `${label} ${date(at, true)}`, U.isStale(freshness) && '旧了'].filter(Boolean).join(' · ');
  const get = metrics => id => metrics?.find(m => m.id === id);
  const note = metrics => (metrics || []).flatMap(m => [m.note, m.scope]).filter(Boolean);
  const value = m => m?.value ?? null;
  const text = (m, otherwise = MISSING()) => m?.text || m?.value?.text || m?.unknown_text || otherwise;
  const select = (line, id) => line?.sections?.find(s => s.id === id);
  const fixture = new URLSearchParams(location.search).get('fixture'), related = path => fixture === null ? path : `${path}&fixture=${encodeURIComponent(fixture)}`;
  const detail = m => m?.section ? `<a class="career-detail" href="${esc(related(`/live/records/?project=${ID}&section=${encodeURIComponent(m.section)}`))}" aria-label="${esc(m.label ? `${m.label}明细` : '明细')}">明细 ›</a>` : '';
  const row = (label, reading, tail = '') => `<div class="career-row"><b>${esc(label)}</b><span>${reading}</span>${tail}</div>`;
  const tile = (label, reading, small = '') => `<div><span>${esc(label)}</span><strong>${reading}</strong>${small}</div>`;
  const pager = (kind, i, pages, busy = false) => [-1, 1].map(step => `<button type="button" data-career-${kind}="${step}" aria-label="${kind === 'line' ? (step < 0 ? '上一条学习线' : '下一条学习线') : (step < 0 ? '上一页产物' : '下一页产物')}"${busy ? ' disabled title="正在读取记录"' : i + step < 0 ? ' disabled title="已是第一条，不能再往前翻"' : i + step >= pages ? ' disabled title="已是最后一条，不能再往后翻"' : ''}>${step < 0 ? '‹' : '›'}</button>`).join('');
  const foot = (when, notes = []) => when || notes.length ? `<footer class="career-foot">${notes.length ? `<details><summary class="live-disclosure">说明 <span class="disclosure-chev">›</span></summary><p>${[...new Set(notes)].map(esc).join('<br>')}</p></details>` : '<span></span>'}<span>${esc(when)}</span></footer>` : '';
  const paths = {
    layers: 'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
    book: 'M12 6C8 3 5 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-6-1-10 2v15',
    school: 'M2 8l10-5 10 5-10 5z M6 10v7c4 4 8 4 12 0v-7 M22 8v7',
    goal: 'M20 8a9 9 0 1 1-4-4 M16 11a5 5 0 1 1-3-3 M12 12l8-8 M18 4h2v2',
    size: 'M3 20v-7h4v7z M10 20V4h4v16z M17 20V9h4v11z', clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 3',
  };
  function card(make, key, title, icon, html, extra = '') {
    const b = make(key, title);
    b.el.hidden = !title;
    U.html(b.head, `<svg class="career-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[icon]}"/></svg><b>${esc(title)}</b>${extra}`, false);
    U.html(b.viz, html, false);
    return b;
  }

  function progress(make, line, viewer, visitorAt) {
    const metrics = select(line, 'learning')?.metrics, m = get(metrics);
    const completed = value(m('completed')), started = value(m('started'));
    const total = completed?.total ?? completed?.prepared, done = completed?.done ?? completed?.count;
    const exercises = value(m('exercises')), groups = exercises?.groups?.map(it => `${it.label} ${it.count} ${it.unit}`).join(' · ');
    const next = viewer === 'owner' && line?.next_first_step;
    const preview = next?.text?.match(/^.{30,48}(?=[，。；？！])/)?.[0] || next?.text?.slice(0, 48);
    const nextCard = preview ? `<aside class="career-next"><b>⊙ 下一步${next.minutes ? ` · 约 ${esc(next.minutes)} 分钟` : ''}</b>${U.visitorHiddenTag('下一步', '', viewer)}<details><summary aria-label="下一步全文"><span>${esc(preview)}${preview.length < next.text.length ? '……' : ''}</span></summary><p>${esc(next.text)}</p></details></aside>`
      : viewer === 'public' && line?.next_step_hidden ? `<aside class="career-next"><b>⊙ 下一步</b><div class="career-next-mask">•••• ${U.hiddenReadingTag('下一步', viewer)}</div></aside>` : '';
    const read = (key, label, tail) => tile(label, count(value(m(key)), m(key)?.unit), tail);
    const missingDates = line?.missing_minutes_dates?.map(at => date(at)).filter(Boolean) || [];
    const missing = missingDates.map(at => `<span class="pj-no-split">${esc(at)}</span>`).join('、<wbr>');
    const missingNote = missing && `<small>${missing}<wbr><span class="pj-no-split">${missingDates.length === 1 ? '那节没记时长' : '这几节没记时长'}</span></small>`;
    const meter = Number.isInteger(total) && total > 0 && Number.isFinite(done) ? `<div class="career-hero-num">${count(done)} / ${count(total, '课')} <small>课程上完</small></div>
      <div class="career-meter" role="progressbar" aria-label="课程上完" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${Math.min(done, total)}" style="--lessons:${total}">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? 'is-done' : i === done && started ? 'is-started' : ''}"></i>`).join('')}</div>` : `<b>课程上完</b> · ${total === 0 ? '待补读数' : MISSING()}`;
    const lesson = started?.lessons?.map(it => `第 ${it.number} 课 · ${it.title}`).join('、');
    const body = `${meter}<p class="career-started"><b>开了头没上完</b> · ${esc(lesson || text(m('started')))}</p>
      <div class="career-tiles">${read('class_days', '有上课记录', detail(m('class_days')))}${read('days30', '近 30 天')}${read('days7', '近 7 天')}${read('known_minutes', '已记时长', missingNote)}</div>
      <div class="career-tiles career-tiles--practice">${read('quiz', '复习抽问答过')}${tile('自己动手练习', esc(groups || text(m('exercises'))))}</div>
      ${nextCard}`;
    const stale = line?.stale_after && (Date.parse(visitorAt) || Date.now()) - Date.parse(iso(line.checked_at)) > line.stale_after * 1000;
    const through = [cutoff(line?.progress_at, '学习记录整理于'), cutoff(line?.checked_at, '最近核对', { stale: !!stale })].filter(Boolean).join(' · ');
    return card(make, 'career-progress', '学到哪了', 'book', (metrics?.some(m => m.value != null || m.text) ? body : MISSING()) + foot(through, note(metrics)));
  }

  function prepared(make, line) {
    const metrics = select(line, 'prepared')?.metrics, m = get(metrics), lectureMetric = m('lectures');
    const lectures = value(lectureMetric), queue = value(m('question_queue')), history = value(m('question_history'));
    const labels = lectures?.sections?.map(it => `${it.label} ${it.count}`).join(' · ');
    const q = queue?.total == null ? esc(text(m('question_queue'))) : `<b>${count(queue.total, '题')}</b>${queue.taught != null ? ` · 已教 ${esc(queue.taught)} · 待教 ${esc(queue.pending_teach)} · 待问 ${esc(queue.pending_ask)}` : ''}`;
    const read = (key, label, extra = '') => row(label, count(value(m(key)), m(key)?.unit) + extra, detail(m(key)));
    const recent = line?.status === 'current' ? (art?.items || [])
      .filter(it => it.kind === '老师备好的讲义' && U.fieldText(it.title, viewer)).slice(0, 3) : [];
    const recentList = recent.length ? `<ul class="career-lecture-recent" aria-label="最近准备的讲义">${recent.map(it => `<li>${esc(U.fieldText(it.title, viewer))}${U.visitorLabel(it, ['$', 'title'], '这份讲义的名称', viewer)}<time>${esc(date(it.at))}</time></li>`).join('')}</ul>` : '';
    const body = `<div class="career-lecture-count"><div class="career-hero-num">${count(lectures?.total ?? lectures?.count, '篇讲义')} <small>${esc(labels || '')}</small></div>${detail(lectureMetric)}</div>
      ${read('exercise_groups', '配套练习')}${row('题单', q + (line?.queue_at ? `<small>${esc(cutoff(line.queue_at))}</small>` : ''), detail(m('question_queue')))}
      ${row('题单问答记录', history?.questions != null ? `${count(history.questions, '题')} · ${count(history.records, '条')}（含初次授课）` : esc(text(m('question_history'))), detail(m('question_history')))}
      ${read('lecture_files', '讲义文件', '（含多种格式）')}${read('practice_files', '练习目录文件')}${recentList}`;
    return card(make, 'career-prepared', '老师备了什么', 'school', (metrics?.some(m => m.value != null || m.text) ? body : MISSING()) + foot(cutoff(line?.at, '截至', lectureMetric), note(metrics)));
  }

  function goal(make, line, viewer) {
    if (!line?.goal?.name) return card(make, 'career-goal', '', 'goal', '');
    const { name, metrics, showcase } = line.goal, m = get(metrics), a = m('interviews'), b = m('interview_files');
    const rows = metrics?.filter(it => it !== a && it !== b).map(it => row(it.label, it.value == null ? esc(text(it).replace(/^这一轮.+?还没开始记.+。$/, '还没开始记')) : count(it.value, it.unit))).join('');
    const items = showcase?.items?.map(it => {
      const href = /^https:\/\/wly0829\.cn\/live\/project\/\?id=[\w.-]+$/.test(it.open || '') ? related(new URL(it.open).pathname + new URL(it.open).search) : '';
      return href ? `<a href="${esc(href)}" title="${esc(it.title)}"><span>${esc([it.title?.split('：')[0], it.kind].filter(Boolean).join(' · '))}</span><b>›</b></a>` : esc(it.title);
    }).join('');
    const html = `<div class="career-goal"><section><h4>进展</h4>${rows || (metrics?.length === 0 ? esc(window.ProjectAdditions.readingGap(line.goal, '进展') || '暂无进展记录') : MISSING())}</section><section><h4>${esc(a?.label?.replace(/篇数$/, '') || '资料')}</h4><div class="career-hero-num">${count(value(a), a?.unit)}</div>${row('目录文件', count(value(b), b?.unit))}</section><section><h4>可以拿来讲的作品</h4><div class="career-works">${items || (showcase?.items?.length === 0 ? esc(window.ProjectAdditions.readingGap(showcase, '作品') || '暂无可展示的作品') : MISSING())}</div></section></div>`;
    const when = [cutoff(line.progress_at, '进展截至'), cutoff(a?.at, `${a?.label?.replace(/资料篇数$/, '') || '资料'}截至`, a), cutoff(showcase?.at, '作品截至')].filter(Boolean).join(' · ');
    return card(make, 'career-goal', `这条线的目标：${name}`, 'goal', html + foot(when, note(metrics)), U.visitorHiddenTag('这条线的目标', '', viewer));
  }

  let selected, current, draw = () => {}, artifactCard, timeline, rangeChoice, art, first, artState, artPage = 0, loading = false, failed = false, viewer, subscription;
  const artifactTitle = title => title.split(/(（[^（）]{1,18}）)/u).map((part, i) => i % 2 ? `<span class="live-unit">${esc(part)}</span>` : U.nowrap(part)).join('');
  function scopedArtifacts() {
    const records = art?.items || [];
    const ready = records.length || Array.isArray(art?.items) && !art.next && (!art.q || ['ok', 'stale'].includes(art.q));
    const range = rangeChoice || (ready ? timeline.defaultArtifactRange(records) : '7d');
    const start = timeline.artifactStart(range), items = records.filter(it => timeline.artifactAt(it) >= start);
    return { range, items };
  }
  function pickArtifactRange(range) {
    rangeChoice = range; artPage = 0;
    if (failed && first?.data.next && !U.offline?.()) return first.changed ? refreshArtifacts(first) : acceptArtifacts(first.data, first.meta);
    showArtifacts();
  }
  function showArtifacts() {
    if (!artifactCard) return;
    const { range, items } = scopedArtifacts();
    const { readingHtml, readingStatus, failedRead } = window.ProjectAdditions;
    const gap = art && (!Array.isArray(art.items) || art.read_error || art.readFailed || U.isStale(art) || ['unknown', 'partial', 'missing'].includes(art.q));
    const issue = artState && (failedRead(artState) || artState.warming || artState.meta?.status === 202);
    const notice = loading ? readingHtml() : failed ? U.waitMissingHtml(null, '成品清单没读齐', true)
      : gap ? readingHtml(U.fieldText(art.gap || art.unknown_text, viewer) || (U.isStale(art) ? '成品清单的读数已过期' : '成品清单的读数不完整'))
      : issue && readingHtml(readingStatus(artState));
    const total = art && !notice ? items.length : null;
    const pages = Math.ceil(items.length / PAGE);
    artPage = Math.min(artPage, Math.max(0, pages - 1));
    const rows = items.slice(artPage * PAGE, artPage * PAGE + PAGE).map((it, i) => {
      const title = U.fieldText(it.title || it.recent_title, viewer), target = U.artifactAction(it, viewer, x => x);
      const tag = U.visitorHiddenMark(it, '这份成品', viewer, { keys: ['$'] }) || U.visitorLabel(it, ['title', 'recent_title'], '这份成品的名称', viewer);
      const hasTime = it.at_precision !== 'date' && it.kind !== '我上过的课';
      const description = it.recent_detail && U.labeledHtml(it, 'recent_detail', '这份成品的说明', viewer, U.fieldHtml(it.recent_detail, { name: '产物说明', kind: viewer }));
      return `<li><div>${window.ProjectAdditions.artifactName(title, viewer, artifactTitle)} ${tag}${description ? `<p class="row__sub">${description}</p>` : ''}</div><time>${esc(date(it.at, hasTime))}</time>${target ? U.actions({ id: `${ID}-${artPage}-${i}`, title }, [target]) : ''}</li>`;
    });
    const pageLabel = [total != null && `共 ${esc(total)} 份`, pages && `${artPage + 1}/${pages} 页 ${pager('art', artPage, pages, loading)}`].filter(Boolean).join(' · ');
    const at = art?.checked_at || art?.source_at || art?.at || current?.artifacts?.at;
    const old = rows.length && (notice || artState?.warming || U.isStale(art) || U.offline?.());
    const dated = old ? cutoff(at, '数据截至') : cutoff(at, '截至');
    const empty = notice || (total === 0 ? range === 'all' ? '还没有产物' : '这段时间没有新成品' : readingHtml(artState ? readingStatus(artState) : undefined));
    U.html(artifactCard.viz, `<ul class="career-artifacts">${rows.join('')}</ul>${rows.length ? '' : empty}
      <div class="career-foot"><span>${pageLabel}</span><span>${[rows.length && notice, dated && U.nowrap(dated)].filter(Boolean).join(' · ')}</span></div>`, false);
    timeline.historyRange(artifactCard, range, pickArtifactRange);
  }
  function turnArtifacts(step) {
    const destination = artPage + step;
    if (destination < 0 || loading || destination * PAGE >= scopedArtifacts().items.length) return;
    artPage = destination;
    showArtifacts();
  }
  function clearArtifacts() {
    first = art = artState = null; loading = failed = false;
    draw(); showArtifacts();
  }
  const artifactResource = `projects/${ID}/artifacts`;
  async function refreshArtifacts(sample) {
    loading = true; failed = false; showArtifacts();
    const result = await window.Live.get(artifactResource, { refresh: '1' }, undefined, true).catch(() => null);
    if (first !== sample) return;
    const meta = result?.meta;
    if (meta?.withdrawn || meta?.publicationRevoked) return clearArtifacts();
    if (result?.data && meta?.viewer?.kind === viewer && meta.at && meta.at !== sample.meta.at &&
        !result.readFailed && !meta.readFailed && meta.status >= 200 && meta.status < 400 && meta.status !== 202)
      return acceptArtifacts(result.data, meta, false);
    loading = false; failed = true; showArtifacts();
  }
  async function acceptArtifacts(data, meta, recover = true) {
    if ((meta?.viewer?.kind || 'public') !== viewer) return;
    if (!data || meta.withdrawn || meta.publicationRevoked) return clearArtifacts();
    if (!failed && first && first.meta.at === meta.at && first.meta.rev === meta.rev && first.meta.visitorAt === meta.visitorAt &&
        JSON.stringify(first.data) === JSON.stringify(data)) return;
    const sample = first = { data, meta }, active = () => first === sample;
    artState = { data, meta, readFailed: meta.readFailed };
    loading = !!data.next; failed = false;
    if (!Array.isArray(data.items)) { art = { ...data, items: null }; loading = false; draw(); return showArtifacts(); }
    if (loading) showArtifacts();
    // 首批可能夹有旧记录。只沿同一批清单的游标顺序补读，取齐后再分时段、分页。
    let offset = data.items.length, total = data.total;
    // 两处都没给件数，只跟已给的游标读一页；续页给了总数再按总数补。
    const depth = Math.max(offset + 1, current?.artifacts?.count || 0);
    const list = !data.next ? data : await U.refillList(sample, () => total ?? depth, async cursor => {
      if (!active() || U.offline?.() || Number(cursor) !== offset || !meta.at) return null;
      const page = await window.Live.get(artifactResource + (fixture === null ? '' : `-${encodeURIComponent(cursor)}`), { cursor }, undefined, false, meta.at);
      if (!active()) return null;
      if (page.meta?.withdrawn || page.meta?.publicationRevoked) return clearArtifacts();
      if (page.meta?.viewer?.kind !== viewer || page.readFailed || page.meta.readFailed || page.meta.status === 202 || page.meta.status >= 400) return null;
      if (page.meta.at !== meta.at) { sample.changed = !!page.meta.at; return null; }
      if (!page.data?.items?.length || total != null && page.data.total != null && page.data.total !== total) return null;
      total ??= page.data.total;
      offset += page.data.items.length;
      return page;
    }, active);
    if (!active()) return;
    if (sample.changed && recover && !U.offline?.()) return refreshArtifacts(sample);
    loading = false;
    failed = !list || !!list.next || Number.isInteger(total) && list.items.length !== total;
    if (!failed) {
      const items = [...list.items].sort((a, b) => timeline.artifactAt(b) - timeline.artifactAt(a));
      const changed = JSON.stringify(art?.items) !== JSON.stringify(items);
      art = { ...list, items };
      if (changed) { artPage = 0; draw(); }
    }
    showArtifacts();
  }
  function board(d, mode, make, host, history) {
    if (viewer !== mode) { subscription?.stop(); subscription = null; artifactCard = art = first = artState = null; rangeChoice = undefined; artPage = 0; loading = failed = false; }
    timeline = history;
    current = d; viewer = mode; host.classList.add('pj-board--career');
    draw = () => {
      const lines = current.lines || [], i = Math.max(0, lines.findIndex(l => l.id === selected)), line = lines[i];
      const label = line && [line.name, line.status === 'current' ? '当前' : '收起', date(line.started_at) && `${date(line.started_at)}起`].filter(Boolean).join(' · ');
      const lineBody = `<div class="career-line"><span>${label ? `<b>${esc(label)}</b>` : current.lines?.length === 0 ? esc(window.ProjectAdditions.readingGap(current, '学习线') || '暂无学习线') : MISSING()}</span>${line?.status === 'archived' ? `<span>${esc([cutoff(line.ended_at, '收起于'), line.result].filter(Boolean).join(' · '))}</span>` : ''}<span>共 ${lines.length} 条 ${pager('line', i, lines.length)}</span></div>`;
      return [card(make, 'career-line', '学习线', 'layers', lineBody), progress(make, line, viewer, history?.visitorAt), prepared(make, line), ...(viewer === 'owner' ? [goal(make, line, viewer)] : [])];
    };
    if (!subscription) {
      subscription = window.Live.watch(artifactResource, null, { phase(state) {
        if ((state.meta?.viewer?.kind || 'public') !== viewer) return;
        if (first && (state.meta?.withdrawn || state.meta?.publicationRevoked)) return clearArtifacts();
        artState = state;
        showArtifacts();
      }, data: acceptArtifacts });
    }
    artifactCard = card(make, 'artifacts', '成品', 'layers', '');
    artifactCard.el.classList.toggle('career-artifacts--public', viewer === 'public');
    showArtifacts();
    const more = current.careerMore || [];
    const missingChanges = card(make, 'career-changes', '全部变化', 'clock', U.waitLine(U.waitWord, '全部变化') + foot(cutoff(d.changed?.at)));
    return [...draw(), artifactCard, missingChanges, card(make, 'career-more', '更多数据', 'size', `<div class="career-more">${more.length ? more.map(m => row(m.label, Number.isFinite(m.value) && m.value >= 10000 ? count(Math.round(m.value / 1000) / 10, `万${m.unit}`) : count(m.value, m.unit))).join('') : MISSING()}</div>` + foot(cutoff(d.size?.at, '截至', d.size), note(more)))];
  }
  document.addEventListener('click', e => {
    const lineButton = e.target.closest?.('[data-career-line]'), artButton = e.target.closest?.('[data-career-art]');
    if (lineButton) {
      const lines = current.lines, i = Math.max(0, lines.findIndex(l => l.id === selected));
      selected = lines[i + Number(lineButton.dataset.careerLine)]?.id;
      draw();
    }
    if (artButton) turnArtifacts(Number(artButton.dataset.careerArt));
  });
  function adapt(d) {
    const source = d.lines?.find(l => l.status === 'current') || d.lines?.[0], top = d.sections || [];
    selected = d.lines?.some(l => l.id === selected) ? selected : source?.id;
    const metric = get(select(source, 'learning')?.metrics)('last_class') || get(top.flatMap(s => s.metrics || []))('last_class');
    const last = typeof metric?.value === 'string' ? metric.value.match(/^\d{4}-\d\d-\d\d/)?.[0] : metric?.value?.date;
    return { ...d, headline: 'last_class', showcase: null, careerMore: top.find(s => s.id === 'more-data')?.metrics, careerLast: last,
      sections: [{ id: 'career-headline', metrics: [{ id: 'last_class', label: '上次上课', text: date(last) || MISSING(), note: age(last) }] }] };
  }
  U.onBeijingDayChange(() => {
    const sub = document.querySelector('.pj-strip .pj-cell:first-child .pj-cell__sub');
    if (sub && current?.careerLast) sub.title = sub.textContent = age(current.careerLast);
  });
  window.ProjectPages = Object.assign(window.ProjectPages || {}, { [ID]: { adapt, board, noArtifacts: true, columns: keys => keys.map(k => ['changes', 'career-changes', 'career-more'].includes(k) ? 1 : 0) } });
})();
