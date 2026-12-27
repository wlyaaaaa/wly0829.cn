(() => {
  'use strict';
  const pages = window.ProjectPages ||= {};
  const U = window.LiveUI, { esc } = U;
  const unread = '冻结时没记下';
  const frozen = d => d.mode === 'frozen_static';
  const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
  // 快照已用北京时间，三个位置共用同一个年月日写法。
  const yearInBeijing = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric' });
  function archiveDate(at, withTime = false) {
    const match = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d:\d\d)|$)/.exec(at || '');
    if (!match) return '';
    const [, year, month, day, time] = match;
    return `${year === yearInBeijing.format(Date.now()) ? '' : year + '年'}${+month}月${+day}日${withTime && time ? ' ' + time : ''}`;
  }
  const value = (n, unit) => Number.isFinite(n)
    ? `<span title="${number.format(n)} ${unit}">${number.format(n < 1e4 ? n : n / 1e4)}<small>${n < 1e4 ? '' : '万'}${unit}</small></span>`
    : `<span class="pj-archive-unread">${unread}</span>`;
  const cell = (label, reading, detail = '') => `<div><dt>${label}</dt><dd>${reading}${detail}</dd></div>`;

  function repoButton(archive, viewer) {
    const label = 'GitHub 仓库 <span aria-hidden="true">↗</span>';
    if (viewer !== 'owner' && archive.repository_private === true)
      return `<button class="pj-archive-repo" type="button" data-frozen-repository>${label}</button>`;
    const url = archive.repository_url;
    if (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(url || ''))
      return `<a class="pj-archive-repo" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    return '';
  }
  document.addEventListener('click', event => {
    if (event.target.closest?.('[data-frozen-repository]')) window.TrustModal?.show();
  });

  // 只沿用网站已有讲解。其余档案不从项目名推断用途或停用原因。
  const archivedIntro = {
    'claude-memory': 'Claude 对话的单独备份已停用，现在由 AI 存档室每天保存。',
    'codex-agent-model-benchmark': 'AI 考场曾用同一套编程题比较模型。旧评分不够可靠，现在选模型参考 AI 百工谱的分工清单。',
    'openclaw-backup': 'OpenClaw 的独立备份已停用，保留原有档案。',
  };
  function archiveCard(d, viewer, graphBlock) {
    const archive = d.frozen_archive || {};
    const last = archiveDate(archive.last_commit_at), first = archiveDate(archive.first_commit_at);
    const hero = document.querySelector('#pj-hero [data-part="about"]');
    const intro = U.fieldHtml(archive.description || archivedIntro[d.id] || '已冻结存档', { name: '项目介绍', kind: viewer });
    const note = U.fieldHtml(d.note || '项目已冻结，保留已有资料，不再更新运行数据。', { name: '项目状态', kind: viewer })
      .replace(/项目已冻结，保留已有资料，|不再更新运行数据。/g, clause => `<span class="live-unit">${clause}</span><wbr>`);
    hero.hidden = false;
    U.html(hero, `<span class="pj-when">最后一次提交：${esc(archiveDate(archive.last_commit_at, true) || unread)}</span>
      <a class="more more--link pj-archive-details" href="#frozen-archive">详情 <span class="more__chev">›</span></a>
      ${intro ? `<span class="pj-about">${intro}</span>` : ''}
      <span class="pj-about pj-archive-note">${note}</span>`, false);

    const block = graphBlock('frozen-archive', '');
    block.head.hidden = true;
    block.el.tabIndex = -1;
    const cutoff = last ? `截止 ${last} 最后一次提交` : `${unread}最后一次提交`;
    const lines = Number.isFinite(archive.code_lines) ? `${number.format(archive.code_lines)} 行` : `${unread}行数`;
    const grid = [
      cell('第一次提交', first || `<span class="pj-archive-unread">${unread}</span>`),
      cell('提交次数', value(archive.commit_count, '次')),
      cell('文档', value(archive.docs_chars, '字')),
      cell('代码', value(archive.code_chars, '字'), `<small class="pj-archive-lines">${lines}</small>`),
    ].join('');
    U.html(block.viz, `<header class="pj-archive-title"><h2>冻结档案</h2><p>${esc(cutoff)}</p></header>
      <div class="pj-archive-body"><dl>${grid}</dl>${repoButton(archive, viewer)}</div>`, false);
    return [block];
  }

  pages.frozenArchive = {
    register(id) {
      if (!id) return;
      const original = Object.hasOwn(pages, id) ? pages[id] : {};
      pages[id] = {
        ...original,
        adapt(d) {
          return frozen(d) ? { ...d, size: null, sections: [], counts: null, artifacts: null, changes7: null }
            : original.adapt?.(d) || d;
        },
        board(d, viewer, graphBlock, host, ...args) {
          return frozen(d) ? archiveCard(d, viewer, graphBlock) : original.board?.(d, viewer, graphBlock, host, ...args) || [];
        },
      };
    },
  };
})();
