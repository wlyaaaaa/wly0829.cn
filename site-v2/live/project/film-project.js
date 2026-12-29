(() => {
  'use strict';
  const U = window.LiveUI, { esc } = U;
  const id = 'video-scaffold', intro = '/video-scaffold/网页拍成片.html#网页拍成片-02';
  const stamp = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const date = at => at && Number.isFinite(Date.parse(at)) ? stamp.format(new Date(at)) : '';
  const missing = () => window.ProjectAdditions.missing();
  const unit = (n, suffix) => Number.isFinite(n) ? `${n.toLocaleString('zh-CN')} ${suffix}` : missing();
  const minutes = n => {
    if (!Number.isFinite(n)) return missing();
    const s = Math.round(n);
    return `${Math.floor(s / 60)}分${s % 60}秒`;
  };
  const link = (href, label) => `<a class="more more--link film-link" href="${esc(href)}">${esc(label)} <span class="more__chev">›</span></a>`;
  const cutoff = at => date(at) && `<small class="film-cut">截止 ${esc(date(at))}</small>`;
  const stat = (value, label, dim = false) => `<div${dim ? ' class="film-stat-dim"' : ''}><strong>${value}</strong><small>${label}</small></div>`;
  const oneDecimal = n => Number.isFinite(n) ? n.toFixed(1) : '—';

  function pager(block, { rows, total = rows.length, size, paint, before = '', after = '', load }) {
    const last = Math.max(0, Math.ceil(total / size) - 1);
    const draw = index => {
      block.filmPage = index;
      const controls = last ? `<button class="more" type="button" data-page="-1"${index ? '' : ' disabled title="已是第一页，不能再往前翻"'}>‹ 上一页</button>
        <button class="more" type="button" data-page="1"${index === last ? ' disabled title="已到末页，不能再往后翻"' : ''}>下一页 ›</button>` : '';
      U.html(block.viz, paint(rows.slice(index * size, (index + 1) * size), index * size) +
        `<div class="film-foot">${before}<div class="film-pager"><span>共 ${total} ${block.key === 'artifacts' ? '部' : '条'}${last ? ` · 第 ${index + 1}/${last + 1} 页` : ` · 每页 ${size} ${block.key === 'artifacts' ? '部' : '条'}`}</span>${controls}</div>${after}</div>`, false);
    };
    block.viz.onclick = async event => {
      const button = event.target.closest('button[data-page]');
      if (!button || button.disabled) return;
      const previous = block.filmPage, next = previous + Number(button.dataset.page);
      if (next * size < rows.length) { draw(next); return; }
      if (!load) return;
      button.disabled = true; button.innerHTML = U.busyHtml();
      block.filmPage = next;
      if (!await load()) draw(previous);
    };
    draw(Math.min(block.filmPage || 0, last));
  }

  function results(row) {
    const value = row.check;
    if (!value || value === '没有同名合并检查记录' || value === '没留记录') return '<span class="film-result">未附检查记录</span>';
    const checked = /^(通过|未通过)[；;]\s*错误\s*(\d+)\s*处[、，]\s*提醒\s*(\d+)\s*条/.exec(value);
    if (!checked) return esc(value);
    const [, status, errors, reminders] = checked;
    return `<span class="film-result" data-tone="${status === '通过' ? 'good' : 'warn'}">${status}</span> <small class="film-detail">${errors} 错 · ${reminders} 提醒</small>`;
  }

  function films(block, metrics, viewer, { records, route }) {
    const m = metrics.film_table;
    if (!Array.isArray(m?.value)) { U.html(block.viz, '<p>' + esc(missing()) + '</p>', false); return; }
    const versions = metrics.versions?.value;
    const total = metrics.duration?.value?.seconds;
    const resolutions = [...new Set(m.value.map(row => row.height).filter(Number.isFinite))];
    const formats = resolutions.length === 1 && m.value.every(row => row.height === resolutions[0]) ?
      `这 ${m.value.length} 部都按 ${resolutions[0]}p 出片。` : '';
    const incompleteDuration = m.value.some(row => !Number.isFinite(row.seconds));
    const original = metrics.films?.count;
    const breakdown = Number.isInteger(original) && original >= 0 && original < m.value.length
      ? `原表 ${original} 部，另从成品清单补登记 ${m.value.length - original} 部。` : '';
    const heading = `<div class="film-stats">${stat(unit(m.value.length, '部'), '已登记成片')}
      ${stat(minutes(total), incompleteDuration ? '已记录片长' : '总片长')}${stat(
      `${unit(versions?.count, '个版本')}${Number.isFinite(versions?.bytes) ? ` · ${(versions.bytes / 2 ** 30).toFixed(2)} GB` : ''}`, '留存文件', true)}</div>
      <p class="film-format">${breakdown}${formats}工具最高能出 4K。 ${link(intro, '看讲解')}</p>`;
    const links = `<div class="film-links">${link(records('checks'), '检查明细')}${link(records('versions'), '版本明细')}
      <details class="film-note"><summary class="more">说明 <span class="more__chev">›</span></summary>
        <p>时长和画面取本机完整长版。保留的同片文件算版本，检查沿用出片时的回执。未附检查记录只表示清单里没有这份回执，成片仍计入总数。</p></details></div>`;
    const tables = (rows, offset) => heading + `<table class="film-table"><thead><tr>
      <th scope="col">片子 <small class="film-alias">换了说法</small></th><th scope="col">最新一版</th><th scope="col">时长</th>
      <th scope="col">画面</th><th scope="col">版本</th><th scope="col" id="film-checks">出片时的检查</th><th scope="col">操作</th>
      </tr></thead><tbody>${rows.map((row, i) => {
        const title = U.fieldText(row.label, viewer) || `成片 ${offset + i + 1}`;
        const action = U.artifactAction(row, viewer, route);
        const opening = action ? U.actions({ id: `film-${offset + i}-${row.at || ''}`, title }, [action]) : '—';
        return `<tr><th scope="row">${esc(title)}</th><td>${esc(date(row.at) || '—')}</td><td>${Number.isFinite(row.seconds) ? minutes(row.seconds) : '—'}</td>
          <td>${Number.isFinite(row.height) ? `${row.height}p${Number.isFinite(row.fps) ? ` · ${row.fps}帧` : ''}` : '—'}</td>
          <td>${row.versions == null ? '—' : unit(row.versions, '个')}</td><td>${results(row)}</td><td>${opening}</td></tr>`;
      }).join('')}</tbody></table>`;
    pager(block, { rows: m.value, size: 5, paint: tables, before: links, after: cutoff(m.at) });
  }

  function more(block, metrics) {
    const render = metrics.render_seconds, fps = metrics.render_fps;
    const files = metrics.source_files, counts = files?.value, old = metrics.legacy_chunks;
    const reading = (label, value, at) => `<div><dt>${label}</dt><dd><b>${value}</b>${cutoff(at)}</dd></div>`;
    U.html(block.viz, `<dl class="film-readings">${reading('最近一次片段渲染', `${oneDecimal(render?.value)} 秒 · 平均 ${oneDecimal(fps?.value)} 帧/秒`, render?.at)}
      ${reading('文档 · 代码 · Git 跟踪文件', `${unit(counts?.docs, '份')} · ${unit(counts?.code, '份')} · ${unit(counts?.tracked, '份')}`, files?.at)}
      ${reading('旧流水线留下的片段', unit(old?.value, '个'), old?.at)}</dl>`, false);
    block.explain.hidden = false;
    U.html(block.explain, '渲染是那一段的历史记录，包含启动和收尾。旧流水线留下的片段不算作品。', false);
  }

  const registry = window.ProjectPages ||= {};
  registry[id] = {
    ownsSections: true, ownsChanges: true, noArtifacts: true, readsArtifacts: true, quietCommitRetry: true,
    grid: ['artifacts', 'changes', 'more-data'],
    board(data, viewer, graph, root, ctx) {
      root.classList.add('film-board');
      const metrics = Object.fromEntries(data.sections.flatMap(section => (section.metrics || []).map(m => [m.id, m])));
      const card = (key, title, cadence) => {
        const block = graph(key, title);
        block.group = key;
        U.html(block.head, `<b>${title}</b><small class="film-cadence">${cadence}</small>`, false);
        return block;
      };
      const delivered = card('artifacts', '做成的片子', '出片时顺带记');
      const changes = card('changes', '最近改动', window.ProjectAdditions.refreshText(ctx.changeLog));
      const detail = card('more-data', '更多数据', '按各项来源更新');
      films(delivered, metrics, viewer, ctx);
      const others = ctx.extraArtifactRows('video');
      delivered.main.className = 'rows list';
      delivered.main.hidden = !others;
      U.html(delivered.main, others, false);
      const log = ctx.changeLog;
      if (log) pager(changes, { rows: log.items || [], total: log.total, size: 3, load: log.next && ctx.loadMoreChanges,
        after: cutoff(log.source_at || log.at), paint: (rows, start) => `<div class="film-changes">${rows.map((row, i) => {
          const record = ctx.changeRow(row, start + i);
          return `<div class="${record.cls}">${record.html}</div>`;
        }).join('') || '<p>没有改动记录</p>'}</div>` });
      else U.html(changes.viz, `<p>${window.ProjectAdditions.changeReadingHtml(ctx.changeIssue)}</p>`, false);
      more(detail, metrics);
      return [delivered, changes, detail];
    },
  };
})();
