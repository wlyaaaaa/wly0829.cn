(() => {
  'use strict';
  const ID = 'public-project-private-backup', U = window.LiveUI, { esc } = U;
  const PAGE = 5, PENDING = () => window.ProjectAdditions.missing(), WEBSITE_ROW = 'companion-wly0829-cn';
  const grid = ['companion-catalog', 'companion-website', 'companion-wechat', 'companion-changes', 'more-data'];
  const fmt = (n, unit = '') => Number.isFinite(n) ? n.toLocaleString('zh-CN') + (unit ? '\u00a0' + unit : '') : PENDING();
  const bytes = n => Number.isFinite(n) ? U.trafficBytes(n) : PENDING();
  const dateFormat = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const date = at => {
    if (!Number.isFinite(Date.parse(at))) return '';
    const nowYear = dateFormat.formatToParts(new Date(Date.parse(window.Live?.clock?.() || '') || Date.now())).find(({ type }) => type === 'year')?.value;
    const parts = Object.fromEntries(dateFormat.formatToParts(new Date(at)).map(({ type, value }) => [type, value]));
    return `${parts.year && nowYear && parts.year !== nowYear ? `${parts.year}年` : ''}${parts.month}月${parts.day}日 ${parts.hour}:${parts.minute}`;
  };
  const cut = (at, label = '截止') => date(at) ? `${label} ${date(at)}` : '';
  const link = (href, text) => `<a class="more more--link companion-link" href="${esc(href)}">${esc(text)} <span class="more__chev">›</span></a>`;
  const rows = readings => `<dl class="companion-readings">${readings.map(([label, value]) =>
    `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  const badge = (text, tone = '') => `<span class="tag companion-tag" data-tone="${tone}">${esc(text)}</span>`;
  const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const keepWords = html => html.split(/(<[^>]+>|&[#\w]+;)/).map((part, i) => {
    if (i % 2 || !part) return part;
    const chunks = part.split(/((?:取值|写着|对齐|读不到)[，。！？、；：”’」』）】》,.!?;:…]*)/u);
    return chunks.map((chunk, index) => {
      if (index % 2) {
        const before = /[\p{L}\p{N}]$/u.test(chunks[index - 1]) ? '<wbr>' : '';
        const after = /^[\p{L}\p{N}]/u.test(chunks[index + 1]) ? '<wbr>' : '';
        return `${before}<span class="companion-word">${chunk}</span>${after}`;
      }
      const words = [...segmenter.segment(chunk)];
      return words.map((word, j) => (word.isWordLike && words[j - 1]?.isWordLike ? '<wbr>' : '') + word.segment).join('');
    }).join('');
  }).join('');
  const summary = (missing, mismatch) => Number.isFinite(missing) && Number.isFinite(mismatch)
    ? mismatch ? [fmt(mismatch, '个对不上'), 'warn'] : missing ? [fmt(missing, '个缺失'), 'warn'] : ['全对上', 'ok']
    : ['只登记'];
  const detail = (route, key, text = '明细') =>
    link(route(`/live/records/?project=${ID}&section=${key}_files`), text);
  const footer = (start, at) => `<div class="companion-foot">${start}<small>${esc(at)}</small></div>`;
  const explain = text => `<details class="companion-explain"><summary class="more">说明 <span class="more__chev">›</span></summary><p>${esc(text)}</p></details>`;
  const groups = (get, prefix, kind) => ['files', ...(kind === 'code' ? ['lines'] : []), 'chars', 'words']
    .map((key, index) => fmt(get(`${prefix}_${kind}_${key}`), index ? { lines: '行', chars: '字', words: '词' }[key] : '份')).join(' · ');

  function paged(block, options) {
    const { list, total, renderRows, foot, load } = options;
    const pages = Number.isFinite(total) ? Math.max(1, Math.ceil(total / PAGE)) : null;
    const index = block.companionPage = Math.max(0, Math.min(block.companionPage || 0, Math.ceil(list.length / PAGE) - 1));
    const buttons = pages && (pages > 1 || total > 0)
      ? `<nav class="companion-pages" aria-label="最近改动分页"><span>共 ${fmt(total, '条')} · 第 ${index + 1}/${pages} 页</span>
          <button type="button" class="more" data-page="prev" ${index === 0 ? 'disabled title="已是第一页，不能再往前翻"' : ''}>‹ 上一页</button>
          <button type="button" class="more" data-page="next" ${index + 1 >= pages ? 'disabled title="已到末页，不能再往后翻"' : ''}>下一页 ›</button></nav>` : '';
    U.html(block.viz, renderRows(list.slice(index * PAGE, (index + 1) * PAGE)) + foot(buttons), false);
    block.viz.onclick = async event => {
      const button = event.target.closest('button[data-page]');
      if (!button || button.disabled || block.companionLoading) return;
      const wanted = index + (button.dataset.page === 'next' ? 1 : -1);
      let packet;
      if (wanted * PAGE >= list.length) {
        block.companionLoading = true;
        button.innerHTML = U.busyHtml();
        try { packet = await load?.(); }
        finally { block.companionLoading = false; }
        if (!packet?.items?.[wanted * PAGE]) {
          if (button.querySelector(':scope > .wait')) button.textContent = '下一页 ›';
          return;
        }
      }
      block.companionPage = wanted;
      paged(block, packet ? { ...options, list: packet.items, total: packet.total } : options);
      const focus = block.viz.querySelector(`[data-page="${button.dataset.page}"]:enabled`)
        || block.viz.querySelector('[data-page]:enabled');
      focus?.focus({ preventScroll: true });
    };
  }

  function catalog(block, metric, route) {
    const data = metric?.value || {}, list = Array.isArray(data.projects) ? data.projects : [];
    const figures = [[data.listed_projects, '个', '配套的项目'], [data.listed_entries, '个', '登记的文件'],
      [data.measured_projects, '个', '核对过的项目']];
    U.html(block.viz, `<div class="companion-figures">${figures.map(([n, unit, label]) =>
        `<div><strong>${esc(fmt(n))}${Number.isFinite(n) ? ` <span>${unit}</span>` : ''}</strong><small>${label}</small></div>`).join('')}</div>` +
        (list.length ? `<table class="companion-table"><thead><tr><th scope="col">项目</th><th scope="col">登记的文件</th><th scope="col">核对结果</th><th scope="col"><span class="companion-sr">明细</span></th></tr></thead>
          <tbody>${list.map(row => {
            const key = row.id === 'wly0829.cn' ? 'website' : row.id === 'wechatdirect' ? 'wechat' : '';
            const state = summary(row.missing, row.mismatch);
            const dest = route(`/live/project/?id=${encodeURIComponent(row.id)}${key === 'website' ? '#scale' : ''}`);
            const anchor = key === 'website'
              ? ` id="${WEBSITE_ROW}"${location.hash === '#' + WEBSITE_ROW ? ' class="companion-arrival"' : ''}` : '';
            return `<tr${anchor}><th scope="row">${link(dest, row.name)}</th>
              <td>${esc(fmt(row.files))}</td><td>${badge(...state)}${Number.isFinite(row.missing) ? ` <small>缺 ${esc(fmt(row.missing))}</small>` : ''}</td>
              <td>${key ? detail(route, key) : ''}</td></tr>`;
          }).join('')}</tbody></table>` : '') +
      footer(explain('登记文件数来自清单。核对过的项目包括发现文件缺失或内容不符的项目。'),
        [cut(metric?.at, '清单截止'), cut(data.checked_at, '核对截止')].filter(Boolean).join(' · ')), false);
  }

  function kit(block, get, source, key, route, mismatch) {
    const n = get(key + '_files'), missing = get(key + '_missing'), different = get(key + '_mismatch');
    const status = Number.isFinite(missing) && Number.isFinite(different) ? summary(missing, different)[0] : PENDING();
    const title = key === 'website' ? '网站这套' : '微信收发室这套';
    const docs = groups(get, key, 'doc');
    const code = get(key + '_code_files') === 0 ? '0 份' : groups(get, key, 'code');
    const checked = status !== PENDING();
    const failed = checked && (missing > 0 || different > 0);
    block.setHeading(`${title}：${status}`, '计划任务 · 每晚核对');
    const problem = mismatch && different > 0 ? `<code>${esc(mismatch.path)}</code>
      <p>现在 ${esc(fmt(mismatch.actual_bytes, '字节'))} · 清单记的是 ${esc(fmt(mismatch.expected_bytes, '字节'))}${mismatch.actual_bytes === mismatch.expected_bytes ? ' · 内容校验值不同' : ''}</p>` : '';
    U.html(block.viz, (failed ? problem + `<p>文件缺失或与清单对不上时，这套的规模等下次核对通过再更新。</p>
      <small class="companion-muted">随核对更新的八项包括总大小、文档份数、文档字数、文档词数、代码份数、代码行数、代码字数、代码词数。</small>`
      : rows([['配套文件', `${fmt(n, '个')} · ${bytes(get(key + '_bytes'))}`],
        ['缺的 · 对不上的', `${fmt(missing)} · ${fmt(different)}`], ['补入的文档', docs], ['补入的代码', code]]))
      + footer(detail(route, key, key === 'website' && Number.isFinite(n) ? `${fmt(n, '个文件')}明细` : '明细'), cut(source?.at)), false);
  }

  function board(data, viewer, graph, root, { changeLog, changeIssue, loadChanges, route }) {
    if (!data) return [];
    root.classList.add('companion-board');
    const metrics = Object.fromEntries((data.sections || []).flatMap(s => (s.metrics || []).map(m => [m.id, m])));
    const get = key => metrics[key]?.value;
    const card = (key, title, cadence) => {
      const b = graph(key, title);
      b.setHeading = (text, frequency) => U.html(b.head, `<b>${esc(text)}</b>${frequency ? `<small class="tag companion-cadence">${esc(frequency)}</small>` : ''}`, false);
      b.setHeading(title, cadence);
      return b;
    };
    const projects = get('catalog_coverage')?.projects;
    const list = card(grid[0], Array.isArray(projects) && projects.length ? '哪些公开项目有私有配套' : '私有配套规模与核对进度', '计划任务每晚核对');
    const website = card(grid[1], '网站这套', '计划任务 · 每晚核对');
    const wechat = card(grid[2], '微信收发室这套', '计划任务 · 每晚核对');
    const changes = card(grid[3], '最近改动', window.ProjectAdditions.refreshText(changeLog));
    const more = card(grid[4], '更多数据', '计划任务 · 每晚');
    catalog(list, metrics.catalog_coverage, route);
    kit(website, get, metrics.website_files, 'website', route, get('catalog_coverage')?.website_mismatch);
    kit(wechat, get, metrics.wechat_files, 'wechat', route);
    paged(changes, {
      list: changeLog?.items || [], total: changeLog?.total, load: loadChanges,
      renderRows: visible => visible.length ? `<ol class="companion-changes">${visible.map(row => {
        const project = row.companion_projects?.join('、') || '本库';
        const copy = U.changeHtml(row, viewer).trim();
        return `<li><time>${esc(date(row.at))}</time><span class="tag companion-tag" data-tone="ok" title="${esc(project)}">${esc(project)}</span>
          <span class="companion-change-copy">${copy ? keepWords(copy) : '<span class="companion-muted">本次只有内部改动，无对外说明</span>'}</span></li>`;
      }).join('')}</ol>`
        : `<p class="companion-muted">${changeLog ? changeLog.total === 0 ? '没有改动记录' : PENDING() : window.ProjectAdditions.changeReadingHtml(changeIssue)}</p>`,
      foot: buttons => footer(buttons, cut(changeLog?.source_at || changeLog?.at))
    });
    const websiteBytes = get('website_bytes'), wechatBytes = get('wechat_bytes');
    const checkedBytes = [websiteBytes, wechatBytes].every(Number.isFinite) ? websiteBytes + wechatBytes : null;
    U.html(more.viz, rows([['本库自己的说明文档', fmt(get('own_doc_files'), '个')],
      ['本库自己的代码文件', fmt(get('own_code_files'), '个')], ['代码词数（汉字和字母数字串）', fmt(get('own_code_words'))],
      ['累计记录的改动', fmt(changeLog?.total, '条')], ['网站和微信配套文件总大小', bytes(checkedBytes)]])
      + footer(explain('本库规模只算自己的说明和取数工具。词数每个汉字算一词，连续的英文字母、数字和下划线也算一词。累计按改动清单计，文件总大小只算网站和微信已核对的配套文件。'), cut(metrics.own_doc_files?.at)), false);
    return [list, website, wechat, changes, more];
  }

  function adapt(data) {
    const counts = { ...data.counts };
    if (counts.tasks == null) delete counts.tasks;
    return { ...data, counts, sections: (data.sections || []).map(section => section.id !== 'more-data' ? section :
      { ...section, metrics: section.metrics.map(m => m.id === 'companion_projects' ? { ...m, text: null } : m) }) };
  }

  window.ProjectPages = Object.assign(window.ProjectPages || {}, {
    [ID]: { ownsBoard: true, grid, board, adapt, changes: { range: 'all' } }
  });
})();
