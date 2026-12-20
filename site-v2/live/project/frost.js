// FrostCity 的两个入口只认当前详情和同一项目的读数。链接和打开动作由共用项目页生成。
const pages = window.ProjectPages, U = window.LiveUI, { esc } = U;
const id = new URLSearchParams(location.search).get('id');
const history = ['changes', 'unpushed', 'artifacts'];
const cards = [];
const join = values => values.filter(Boolean).join(' · ');
const number = value => value.toLocaleString('zh-CN');
const missing = reason => esc(window.ProjectAdditions.missing(reason));

function readings(d, { hero, strip, links, spark, tail, activity, graphBlock, dayStamp, value, lower, projectViewer }) {
  const notes = [], actions = links(d, notes);
  const edition = d.links?.find(link => link.id === 'edition' && link.href);
  if (projectViewer === 'owner' && d.visibility === 'owner' && edition?.label === '发行版') {
    const tag = hero.querySelector('[data-part="head"] .head__rewrite .live-mark--rewritten');
    if (tag) {
      tag.querySelector('.live-mark__label').textContent = '开发版仅本人可见';
      tag.title = '开发版仅本人可见 · 点开看说明';
      tag.dataset.trustContext = '开发版';
      tag.dataset.trustExplanation = '开发版的记录仅本人可见。访客看到的是发行版。';
    }
  }
  if (!hero.contains(strip)) {
    strip.className = 'fc-links';
    hero.querySelector('.card__body').append(strip);
  }
  strip.hidden = !actions;
  U.html(strip, actions);
  const work = graphBlock('fc-work', '开发活动'), size = graphBlock('fc-size', '项目规模');
  cards.splice(0, cards.length, work, size);
  const repo = d.sections?.find(s => s.id === 'repository')?.metrics || [];
  const field = key => repo.find(m => m.id === key);
  const result = (m, unit) => m && value({ ...m, unit }).html;
  const at = stamp => stamp && esc(dayStamp(stamp));
  const current = (m, unit, name, shownAt) => m && `${name} ${result(m, unit)}${m.at && m.at !== shownAt ? '（' + at(m.at) + '）' : ''}`;
  const week = field('commits7'), total = field('commits_total');
  const commits = week && total && week.at === total.at && week.value === total.value && Number.isFinite(week.value) && week.q === total.q
    ? current(week, '次', '近 7 天及累计均为', activity?.at) : join([current(week, '次', '近 7 天', activity?.at), current(total, '次', '累计', activity?.at)]);
  const label = `近 30 天实质提交<small>不含合并</small>${commits ? `<small>${commits}</small>` : ''}`;
  const trend = spark(label) || missing('没有这个项目的逐日提交记录');
  const chart = trend.includes('pj-cell--spark') ? trend
    : `<div class="pj-cell"><span class="pj-cell__k">${label}</span>${trend}</div>`;
  const count = Number.isFinite(d.changes7)
    ? `<b>${d.changes7_complete === false ? '<small>至少 </small>' : ''}${number(d.changes7)}</b><small>次</small>`
    : missing(U.fieldText(d.changes7_gap, projectViewer) || '没有近 7 天的改动统计');
  const dates = [activity?.at && !activity.old && at(activity.at), at(d.changes7_at)];
  const timing = dates[0] && dates[0] === dates[1] && !d.changes7_stale ? '截至 ' + dates[0] :
    join([dates[0] && '提交截至 ' + dates[0], dates[1] && (d.changes7_stale ? '改动上次记录 ' : '改动截至 ') + dates[1]]);
  const gaps = Object.entries({ tasks: '名下任务', skills: '技能', need: '待办', ai: 'AI 账本' })
    .filter(([k]) => d.counts?.[k] == null).map(([, name]) => name);
  if (gaps.length && !d.counts?.gap) notes.push(missing(gaps.join('、') + '待补读数'));
  if (d.changes7_missing_note > 0) notes.push(`另有 ${number(d.changes7_missing_note)} 次提交没写变化说明`);
  U.html(work.viz, `<div class="fc-line">${chart}</div>
    <div class="fc-line"><div class="pj-cell"><span class="pj-cell__k">近 7 天有改动的提交<small>按变化说明统计，含合并</small></span>
    <span class="pj-cell__v">${count}</span></div></div>
    <div class="fc-foot"><span>${join(notes)}</span><span>${timing}</span></div>`);
  const s = d.size, extra = [['docs_chars', '字', '文档'], ['code_lines', '行', '代码']].map(([key, unit, name]) => {
    const m = field(key);
    if (!m || m.value === s?.[key] && m.at === s?.at && !lower(m, 'value')) return '';
    return current(m, unit, name);
  });
  const gapsInSize = !s?.text && [s?.docs_chars == null && '文档', s?.code_chars == null && s?.code_lines == null && '代码'].filter(Boolean);
  const gap = gapsInSize?.length ? missing(gapsInSize.join('和') + '规模没有记录') : '';
  U.html(size.viz, `<div class="fc-measure">${tail.join('')}</div>${gap}
    ${extra.some(Boolean) ? `<div class="fc-current">当前提交 · ${join(extra)}</div>` : ''}`);
}

pages[id] = {
  ownsSections: true, separateHistory: true, exactSize: true, compactChangeNotes: true,
  artifactCount: true, artifactPreview: 2, changes: { shown: 3, step: () => '展开更多' },
  changeDifference: '开发活动按提交次数统计。近 7 天只算写明有变化的提交，包含合并。近 30 天不算合并，但写明没有变化的实质提交也计入。',
  adapt(d) {
    document.body.classList.add('pj-frost');
    if (d.links?.length && d.visibility !== 'owner') {
      return { ...d, links: d.links.map(link => link.id === 'edition' && link.label === '开发版' && link.href
        ? { ...link, label: '开发版（仅本人）' } : link) };
    }
    return d.visibility === 'owner'
      ? { ...d, visitor_labels: { ...d.visitor_labels, $: 'hidden' } } : d;
  },
  clear() { cards.length = 0; document.body.classList.remove('pj-frost'); },
  readingCards: readings,
  board: () => cards,
  orderSections(left, right) { right.sort((a, b) => history.indexOf(a.key) - history.indexOf(b.key)); },
  columns: keys => keys.map(key => history.includes(key) ? 0 : 1),
  headingIcon(key) {
    const icon = { changes: 'config', artifacts: 'file', 'fc-work': 'growth', 'fc-size': 'config' }[key] || key;
    return pages['codex-memory'].headingIcon(icon);
  },
  artifactTitle(it, field, text) {
    const label = it.kind === 'release' ? field : it.recent_title || field;
    const parts = typeof label === 'string' && /^(FrostCity\s+v[\d.]+)\s+·\s+(.+)$/i.exec(label);
    return parts ? `${text(parts[1])}<small>${text(parts[2])}</small>` : text(label);
  },
  artifactThumb(it) {
    const tools = ['tool', 'guide'].includes(it.kind) || it.kind === 'release' && !/议会|投票|表决|派别/.test(it.public_title || it.title);
    const src = tools ? '/live/img/pj/frost-tools.webp' : '/live/img/pj/frost-council.webp';
    return `<img class="fc-thumb" loading="lazy" alt="" src="${src}">`;
  },
};
