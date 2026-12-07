(() => {
  'use strict';
  const U = window.LiveUI, { esc } = U;
  const HOSTS = ['Claude', 'Codex', 'Antigravity'];
  const AGENTS = '/live/agents/', RULES = '/rules/', SKILLS = '/skills/?project=agents';
  const GUIDE = '/agents/project.html';
  const order = ['rule-history', 'rules', 'skills', 'quotes', 'artifacts', 'changes', 'weekly-new', 'code', 'usage-screenshots', 'agents-links'];
  const missing = () => window.ProjectAdditions.missing();
  const num = n => Number.isFinite(n) ? n.toLocaleString('zh-CN') : missing();
  const lowerNum = (n, lower) => `${Number.isFinite(n) && lower ? '至少 ' : ''}${num(n)}`;
  const version = v => typeof v === 'string' && /^E\d+$/.test(v) ? v : '';
  const label = (source, host) => source?.find(x => x.host?.toLowerCase() === host.toLowerCase()) || {};
  const text = (value, name, viewer) => U.fieldHtml(value, { name, kind: viewer });
  const link = (href, title, arrow = true) => `<a class="ab-link" href="${esc(href)}">${esc(title)}${arrow ? ' <span aria-hidden="true">›</span>' : ''}</a>`;
  const tile = (title, html) => `<div><small>${esc(title)}</small><b>${html}</b></div>`;
  const number = (n, unit, lower) => `<span class="ab-number">${lowerNum(n, lower)}${Number.isFinite(n) ? ` <small>${unit}</small>` : ''}</span>`;
  const old = data => U.isStale(data) ? '<span class="pj-old">旧了</span>' : '';
  const atOf = m => m?.source_at || m?.at;
  const day = s => s.replace(/^(?:(\d{4})-)?(\d\d)-(\d\d)/, (_, y, m, d) => `${y ? y + '年' : ''}${+m}月${+d}日`);
  const footer = (...parts) => `<div class="ab-footer">${parts.filter(Boolean).join('')}</div>`;

  function historyNotes(event, stamp) {
    return [['记入流水', event.observed_at], ['建立版本', event.created_at]]
      .map(([title, at]) => {
        if (!at || event.at && Math.abs(Date.parse(at) - Date.parse(event.at)) < 60000) return '';
        return `${title} ${stamp(at)}`;
      }).filter(Boolean).join(' · ');
  }

  function timeline(block, events, current, stamp) {
    const currentIndex = events.findLastIndex(e => e.version === current);
    const max = Math.max(0, Math.ceil(events.length / 12) - 1);
    const page = block.historyPage = Math.min(block.historyPage || 0, max);
    const end = events.length - 12 * page, start = Math.max(0, end - 12);
    const button = (step, title, enabled) => `<button type="button" data-rule-page="${step}"${enabled ? '' : ' disabled'}>${title}</button>`;
    const dots = events.slice(start, end).map((e, i) => `<li${i + start === currentIndex ? ' aria-current="true"' : ''}>${link(RULES, e.version, false)}<small>${esc(stamp(e.at) || '时刻未留')}${e.kind === 'rolled_back' ? ' · 退回' : ''}</small></li>`).join('');
    const windowHtml = `<div class="ab-history-nav">${button(1, '‹ 更早', page < max)}${button(-1, '较新 ›', page > 0)}</div><ol class="ab-axis" aria-label="规则生效时间">${dots}</ol>`;
    const shown = block.historyShown || 12;
    const rows = events.slice(-shown).reverse().map(event => ({ event, notes: historyNotes(event, stamp) }));
    const hasNotes = rows.some(row => row.notes);
    const hasActions = rows.some(({ event }) => event.kind === 'rolled_back');
    const entries = rows.map(({ event, notes }) => `<li>${link(RULES, event.version, false)}
      <span>${esc(stamp(event.at) || event.time_gap || '生效时刻未留')}</span>
      ${hasActions ? `<span>${event.kind === 'rolled_back' ? '退回' : '发布'}</span>` : ''}
      ${hasNotes ? `<small>${esc(notes)}</small>` : ''}</li>`).join('');
    const list = `<div class="ab-history-list${hasNotes ? ' has-notes' : ''}${hasActions ? ' has-actions' : ''}">
      <div class="ab-history-head" aria-hidden="true"><span>版本</span><span>生效时间</span>${hasActions ? '<span>动作</span>' : ''}${hasNotes ? '<span>补充时间</span>' : ''}</div>
      <ol role="list">${entries}</ol></div>`;
    const more = shown < events.length ? '<button type="button" data-rule-more>再看 12 条 ›</button>' : '';
    return { windowHtml, list, more };
  }
  function ruleCard(block, data, history, active, switches, stamp, route, dayStamp) {
    const current = version(history.current_version) || version(active?.value);
    const effective = history.current_version_at || active?.at;
    const providers = HOSTS.map(host => {
      const row = label(data.providers, host), status = row.current === true ? '入口一致' : row.current === false ? '入口有差异' : '';
      return `<span class="ab-provider" data-match="${row.current}" title="${esc([status, stamp(row.at)].filter(Boolean).join(' · '))}"><b>${host}</b> ${version(row.version) || missing()}${old(row)}${status && row.current === false ? '<small>入口有差异</small>' : ''}</span>`;
    }).join('');
    const website = data.website || {}, daily = /^\d\d:\d\d/.exec(website.daily_at || '')?.[0];
    const checked = (data.providers || []).map(r => r.at).filter(Boolean).sort().at(-1);
    const weeks = window.ProjectLayout.twoWeeks(history);
    const published = () => {
      const counts = weeks.map(w => w.published).filter(Number.isFinite);
      return counts.length ? `${lowerNum(counts.reduce((a, b) => a + b, 0), weeks.some(w => w.partial || w.published == null))} 次` : '—';
    };
    const max = Math.max(1, ...weeks.map(w => w.published || 0));
    const bars = weeks.map(w => `<div><b>${w.published == null ? '—' : lowerNum(w.published, w.partial && w.published > 0)}</b><span class="ab-bar-track"><i style="--amount:${(w.published || 0) / max}"></i></span><small>${esc(w.label)}</small><small>退回 ${w.rolled_back == null ? '—' : num(w.rolled_back)}</small></div>`).join('');
    const from = history.events_observed_from || history.observed_from;
    const details = block.viz.querySelector('.ab-events')?.open;
    const events = (history.events || []).filter(e => version(e.version));
    const timelineHtml = timeline(block, events, current, stamp);
    const rollbacks = from ? events.filter(e => e.kind === 'rolled_back').length : null;
    U.html(block.viz, `<div class="ab-version-row">
      <div class="ab-version">${current ? `<a href="${RULES}">${current}</a>` : missing()}<p>${effective ? esc(day(stamp(effective))) + ' 生效' : ''}</p><p>累计切换 ${switches == null && !from ? '—' : num(switches)} 次（含退回）</p></div>
      <div class="ab-history-window">${timelineHtml.windowHtml}</div>
      <div class="ab-weeks"><p>两周发布 ${published()}<br>有记录以来退回 ${rollbacks == null ? '—' : `${num(rollbacks)} 次`}</p><div class="ab-weeks-bars">${bars}</div></div>
    </div>
    <details class="ab-events"${details ? ' open' : ''}><summary class="live-disclosure">逐版记录 ${num(events.length)} 条 <span class="disclosure-chev">›</span></summary>
      ${timelineHtml.list}${from && history.history_gap ? `<p class="ab-muted">${esc(stamp(from))} 开始记录发布和退回，之前只有留存版本。</p>` : ''}
      <div class="ab-history-nav ab-history-actions">${timelineHtml.more}<button type="button" data-rule-close>收起逐版记录</button></div>
    </details>
    <div class="ab-alignment">
      <div><b>三家入口用的是这版吗</b><div class="ab-providers">${providers}</div></div>
      <div class="ab-website"><span>网站规则正文 <b>${version(website.version) || missing()}</b>${old(website)}</span><small>${[website.at && `${stamp(website.at)} 查过`, daily && `每天 ${daily} 查一次`].filter(Boolean).map(esc).join(' · ')}</small></div>
      <div>${link(route(AGENTS + '#settings'), '各家详情去智能体')}${link(RULES, '读规则正文')}</div>
    </div>`);
    block.viz.onclick = event => {
      if (event.target.closest('[data-rule-close]')) {
        const list = block.viz.querySelector('.ab-events'), summary = list.querySelector('summary');
        list.open = false;
        summary.focus({ preventScroll: true });
        summary.scrollIntoView({ block: 'nearest' });
        return;
      }
      const change = event.target.closest('[data-rule-page]');
      if (change) block.historyPage += Number(change.dataset.rulePage);
      else if (event.target.closest('[data-rule-more]')) block.historyShown = (block.historyShown || 12) + 12;
      else return;
      ruleCard(block, data, history, active, switches, stamp, route, dayStamp);
    };
    U.html(block.explain, '对齐检查比对三家各自的入口文件。专题按每次任务需要读取。');
    block.explain.hidden = false;
    block.cut.textContent = checked ? `截至 ${dayStamp(checked)}` : '';
    block.cut.hidden = !checked;
  }

  function weeklyCard(block, data, stamp) {
    const editions = [data, ...(data.history || [])].filter(x => x.items?.length);
    function paint() {
      const page = block.weeklyPage = Math.min(block.weeklyPage || 0, editions.length - 1), edition = editions[page];
      const dates = `${day(stamp(edition.week.from))}—${day(stamp(edition.week.to))}`;
      U.html(block.head, `<b>新能办的事 <small>${esc(dates)}</small></b>`);
      const lists = editions.map((week, index) => {
        const current = week.items.slice(0, 5), earlier = editions[index + 1]?.items || [];
        const items = [...current, ...earlier.filter(it => !current.some(item => item.change === it.change)).slice(0, 5 - current.length)].map((it, i) => {
          const href = it.href || (it.skill === 'cockpit' ? '/wly0829-cn/project.html#project-15' : '');
          const example = esc(`${i >= current.length ? '上一期 · ' : ''}可以这样说：${it.say}`);
          const words = example.replace(/最近更新|登录|哪里|苹果手机|苹果|报错|点不动的地方。/g, '<span class="ab-example-word">$&</span>');
          return `<li>${href ? link(href, it.change, false) : `<b>${esc(it.change)}</b>`}<small title="${example}">${words}</small></li>`;
        }).join('');
        return `<ul class="ab-new"${index === page ? '' : ' inert'}>${items}</ul>`;
      }).join('');
      U.html(block.viz, `<div class="ab-week-lists">${lists}</div>${footer(
        page < editions.length - 1 && '<button type="button" data-week-step="1">‹ 更早</button>',
        page > 0 && '<button type="button" data-week-step="-1">较新 ›</button>')}`);
    }
    block.viz.onclick = event => {
      const button = event.target.closest('[data-week-step]');
      if (button) { block.weeklyPage += Number(button.dataset.weekStep); paint(); }
    };
    paint();
  }

  function board(d, viewer, graphBlock, host, { additions, records, route, stamp, dayStamp }) {
    host.classList.add('pj-board--agents');
    const blocks = [], data = d.agents_board || {}, rules = data.rules || {}, quotes = data.quotes, skills = data.skills;
    const metrics = new Map((d.sections || []).flatMap(s => (s.metrics || []).map(m => [m.id, m])));
    const metric = id => metrics.get(id), value = id => metric(id)?.value ?? metric(id)?.count;
    const history = d.sections?.find(s => s.id === 'rules')?.rule_history || {};
    const make = (key, name) => {
      const b = graphBlock(key, name); b.group = key; blocks.push(b); return b;
    };
    const note = str => str ? `<p class="ab-muted">${esc(str)}</p>` : '';
    const cutoff = (at, data, caption = '截至') => at ? `<small>${caption} ${esc(dayStamp(at))} ${old(data)}</small>` : '';
    const recordLink = (m, title) => {
      const section = typeof m?.section === 'string' ? m.section : m?.section?.value;
      return section ? link(records(section), title) : '';
    };
    const card = (key, name, html) => U.html(make(key, name).viz, html);
    const active = metric('release'), length = metric('rules_length'), sizes = length?.value || {};
    const current = version(history.current_version) || version(active?.value), lengthVersion = version(rules.length_version);
    const delta = sizes.delta?.total, previous = lengthVersion === current && version(history.previous_version || value('previous_release'));
    const changed = Number.isFinite(delta) && (delta === 0 ? '和上一版一样长' : `比${previous ? ' ' + previous : '上一版'} ${delta > 0 ? '多' : '少'} ${num(Math.abs(delta))} 字`);
    const retained = (rules.retained || []).filter(r => version(r.version));
    const retainedMetric = metric('retained_rules');
    const docsChars = value('source_size')?.doc_characters ?? d.size?.docs_chars;
    ruleCard(make('rule-history', '规则版本 · AI 现在照哪一版'), rules, history, active, value('switches'), stamp, route, dayStamp);
    card('rules', '规矩多长', `
      <p>${lengthVersion ? `${lengthVersion} 的约法和专题` : '约法和专题'} ${lengthVersion && current && lengthVersion !== current ? old({ stale: true }) : ''}</p>
      ${number(sizes.total, '字')}${Number.isFinite(sizes.charter) && Number.isFinite(sizes.topics) ? note(`约法 ${num(sizes.charter)} 字 + 专题 ${num(sizes.topics)} 字`) : ''}
      ${note(changed)}<div class="ab-tiles">${tile('专题', `${num(value('rule_topics'))} 篇`)}${tile('受核文件', `${num(value('release_files'))} 个`)}</div>
      ${Number.isFinite(sizes.total) && docsChars > 0 ? note(`占全仓文档 ${(sizes.total / docsChars).toLocaleString('zh-CN', { style: 'percent', maximumFractionDigits: 1 })}`) : ''}
      ${recordLink(retainedMetric, `保留的版本与变化说明${Number.isFinite(retainedMetric?.count) ? ` ${num(retainedMetric.count)} 条` : ''}`)}
      ${note(retained.map(r => `${r.version} ${stamp(r.at)}`).join(' · '))}
      ${footer(link(GUIDE + '#project-11', '讲解 · 一本规矩'), cutoff(atOf(length), length))}`);

    const supply = metric('supply_health'), recorded = metric('skills_recorded'), used = metric('skills_30'), gaps = skills?.gaps || value('skill_data_gaps');
    const pluginScope = /（([^）]*插件[^）]*)）/.exec(recorded?.label || '')?.[1];
    const providers = HOSTS.map(host => ({ ...label(skills?.providers, host), host }));
    const partialHosts = providers.filter(s => s.lower_bound).map(s => s.host);
    const lowerNote = partialHosts.length ? `表中${partialHosts.length === HOSTS.length ? '三家' : ` ${partialHosts.join('、')} `}的次数是已统计的下限。` : '';
    const rows = providers.map(s => {
      const fallback = s.host.toLowerCase();
      const total = s.total ?? value(fallback + '_total');
      return `<tr><th scope="row">${s.host}</th><td>${num(s.d7 ?? value(fallback + '_d7'))}</td><td>${num(s.d30 ?? value(fallback + '_d30'))}</td><td>${num(total)}</td><td>${esc(stamp(s.at) || (total === 0 ? '—' : missing()))} ${old(s)}</td></tr>`;
    }).join('');
    const skillsBlock = make('skills', '技能 · 接上没有、用没用');
    U.html(skillsBlock.viz, `
      <div class="ab-flow">${tile('在供技能', `${link(SKILLS, num(value('supplied')), false)} 个<small>不含插件</small>`)}
        ${tile('供应检查', text(supply?.value ?? supply?.text ?? missing(), '供应检查', viewer) + cutoff(atOf(supply), supply))}
        ${tile('近30天有记录', `${num(recorded?.value)} 个${pluginScope ? `<small>${esc(pluginScope)}</small>` : ''}`)}</div>
      <p>${number(value('skills_30'), '次', window.LiveProjectViz.lower(used, 'value'))} <small>近 30 天在供技能合计</small></p>
      <table class="ab-skills"><thead><tr><th scope="col">AI</th><th scope="col">近 7 天</th><th scope="col">近 30 天</th><th scope="col">累计</th><th scope="col">记到哪天</th></tr></thead><tbody>${rows}</tbody></table>
      ${note(lowerNote)}${footer(recordLink(metric('skill_rows'), `每项明细${Number.isFinite(recorded?.value) ? ` ${num(recorded.value)} 项` : ''}`), link(route(AGENTS + '#skills-used'), '按家详情去智能体'))}`);

    const skillCoverage = (gaps?.providers || []).map(row => {
      const hostCount = count => `<span class="ab-keep">${esc(row.host)} ${num(count)} 份</span>`;
      if (row.deferred_files > 0) return `${hostCount(row.deferred_files)}旧记录还在补算，补算后数字还可能增加。`;
      if (row.history_status === 'unavailable') return `${esc(row.host)} 的次数按现有记录统计，旧账本另计。`;
      if (row.unverified_sources > 0) return `${hostCount(row.unverified_sources)}来源暂未纳入，次数只算能确认的记录。`;
      return '';
    }).filter(Boolean);
    const antigravityScope = metric('antigravity_d7')?.note;
    const skillNotes = [antigravityScope && esc(`Antigravity：${antigravityScope}。`), ...skillCoverage,
      gaps?.invalid > 0 && `另有 ${num(gaps.invalid)} 行账本记录暂未计入。`, gaps?.changed && '账本正在更新。'].filter(Boolean);
    U.html(skillsBlock.explain, skillNotes.join('<br>'));
    skillsBlock.explain.hidden = !skillNotes.length;

    const archived = value('quotes') || {}, latest = value('quotes_latest') || {}, quoteAt = quotes?.at || atOf(metric('quotes'));
    const archiveRows = HOSTS.map(host => {
      const row = label(quotes?.providers, host);
      return { host, total: row.total ?? archived[host], at: row.last_at ?? latest[host] };
    });
    const date = stamp(quotes?.date), today = stamp(new Date().toISOString()).split(' ')[0];
    card('quotes', '原话存档 · 还在不在存', `
      <div>${number(quotes?.total ?? archived.total, '条', quotes?.lower_bound)}
      ${note(archiveRows.filter(r => Number.isFinite(r.total)).map(r => `${r.host} ${num(r.total)}`).join(' · '))}</div>
      <div><div class="ab-tiles">${tile(date && date !== today ? day(date) : '今天', link(route(AGENTS + '#talk'), num(quotes?.today)))}
        ${tile('近 7 天', num(quotes?.d7 ?? value('quotes_recent')?.['7']))}${tile('近 30 天', num(quotes?.d30 ?? value('quotes_30')))}</div>
      ${note('按北京时间自然日统计')}</div>
      <div class="ab-quote-latest"><b>最新存到</b>
      <dl class="ab-archive">${archiveRows.map(r => `<dt>${r.host}</dt><dd>${esc(stamp(r.at) || (r.total === 0 ? '—' : missing()))}</dd>`).join('')}</dl>
      ${note((quotes?.gaps || []).map(r => `${r.host}：${r.missing_months?.length ? `存档缺 ${r.missing_months.join('、')}` : ''}${r.unreadable_months?.length ? ` ${r.unreadable_months.join('、')} 有文件待补` : ''}`).join(' · '))}</div>
      ${footer(link(GUIDE + '#project-04', '讲解 · 原话怎么存'), cutoff(quoteAt, quotes || metric('quotes')))}`);

    if (additions.weekly?.items?.length) weeklyCard(make('weekly-new', '新能办的事'), additions.weekly, stamp);
    const composition = metric('code_groups'), groups = composition?.value || {}, repo = value('source_size') || {};
    const repoNotes = U.fieldText(metric('source_size')?.text, viewer);
    const parts = [['tools', '工具'], ['tests', '测试'], ['skills_plugins', '技能及插件'], ['other', '其他']];
    const lines = parts.every(([key]) => Number.isFinite(groups[key])) ? parts.reduce((sum, [key]) => sum + groups[key], 0) : null;
    const characters = repo.code_lines === lines ? repo.code_characters : d.size?.code_lines === lines ? d.size.code_chars : null;
    card('code', '仓库长什么样', `
      <div class="ab-codebar" aria-hidden="true">${parts.filter(([key]) => groups[key] > 0).map(([key]) => `<i class="is-${key}" style="flex-grow:${groups[key]}"></i>`).join('')}</div>
      <div class="ab-composition"><dl>${parts.map(([key, name]) => `<dt><i class="is-${key}"></i>${name}</dt><dd>${num(groups[key])} 行</dd>`).join('')}</dl>
        ${lines == null ? '' : `<div>代码合计<br>${Number.isFinite(characters) ? `${number(characters, '字')}<small>${num(lines)} 行</small>` : number(lines, '行')}</div>`}</div>
      <div class="ab-tiles">${tile('文档', `${num(repo.doc_files)} 份`)}${tile('代码', `${num(repo.code_files)} 份`)}${tile('配置', `${num(repo.config_files)} 份`)}</div>
      ${footer(repoNotes && `<details><summary class="live-disclosure">说明 <span class="disclosure-chev">›</span></summary><p>${esc(repoNotes)}</p></details>`,
        cutoff(atOf(composition) || d.size?.at, composition || d.size, '数据截至'))}`);
    U.html(make('usage-screenshots', '').head, '<b>10 月 8 日那时的用量截图</b>');
    const destinations = [
      [route(AGENTS + '#settings'), '三家读到哪版', '各家入口版本和现行版对齐情况', 'versions'],
      [route(AGENTS + '#hooks'), '钩子表', '后台提醒程序跑多久、有没有出错', 'hooks'],
      [route(AGENTS + '#skills-used'), '三家用技能', '哪家用过哪些技能、用了几次', 'skills'],
      [route(AGENTS + '#talk'), '说了几句', '今天和近 7 天跟 AI 说的话', 'talk'],
      [RULES, '规则正文', '网站上能读的那版全文', 'rules'],
      [SKILLS, '技能目录', '每个技能能做什么', 'catalog'],
    ];
    card('agents-links', '去实况里看', `<ul class="ab-links">${destinations.map(([href, title, copy, icon]) => `<li><a href="${esc(href)}"><i class="ab-link-icon is-${icon}" aria-hidden="true"></i><b>${title}</b><small>${copy}</small><span aria-hidden="true">›</span></a></li>`).join('')}</ul>`);
    return blocks;
  }

  window.ProjectPages ??= {};
  window.ProjectPages.agents = { ownsSections: true, grid: order, board, interfaceCard: 'usage-screenshots', interfacePageSize: 4, artifactPageSize: 4, changes: { shown: 5 } };
})();
