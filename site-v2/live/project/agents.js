(() => {
  'use strict';
  const U = window.LiveUI, { esc } = U;
  const HOSTS = ['Claude', 'Codex', 'Antigravity'];
  const AGENTS = '/live/agents/', RULES = '/rules/', SKILLS = '/skills/?project=agents';
  const GUIDE = '/agents/project.html';
  const order = ['rules', 'skills', 'quotes', 'artifacts', 'changes', 'weekly-new', 'code', 'usage-screenshots', 'agents-links'];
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

  function ruleLine(rules, current) {
    const sources = [...HOSTS.map(host => [host, label(rules.providers, host).version]),
      ['网站规则正文', rules.website?.version]];
    const behind = sources.flatMap(([name, value]) => {
      const seen = version(value);
      const gap = current && seen ? Number(current.slice(1)) - Number(seen.slice(1)) : 0;
      return gap > 0 ? [` · ${name}还是 ${seen}，落后 ${num(gap)} 版`] : [];
    }).join('');
    return current ? `<b>AI 现在照 ${current}</b>${behind}` : `AI 当前规则版本：${missing()}`;
  }

  function weeklyCard(block, data, stamp) {
    const editions = [data, ...(Array.isArray(data?.history) ? data.history : []).filter(x => Array.isArray(x?.items) && x.items.length)];
    const empty = data === undefined ? '正在读本期' : Array.isArray(data?.items) ? '这期没有新增' : '本期清单没取到';
    // 正在看往期时，前面新增一期也留在原来那周。
    if (block.weeklyPage && block.weeklyFrom) {
      const index = editions.findIndex(row => row?.week?.from === block.weeklyFrom);
      if (index >= 0) block.weeklyPage = index;
    }
    function paint() {
      const page = block.weeklyPage = Math.min(block.weeklyPage || 0, editions.length - 1), edition = editions[page];
      block.weeklyFrom = edition?.week?.from;
      const dates = edition?.week ? `${day(stamp(edition.week.from))}—${day(stamp(edition.week.to))}` : '';
      U.html(block.head, `<b>新能办的事 <small>${esc(dates)}</small></b>`);
      const lists = editions.map((week, index) => {
        if (!Array.isArray(week?.items) || !week.items.length) return `<ul class="ab-new"${index === page ? '' : ' inert'}><li>${empty}</li></ul>`;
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
    const focus = block.viz.querySelector('.ab-new a:focus, [data-week-step]:focus');
    const href = focus?.href, label = focus?.textContent, step = focus?.dataset.weekStep;
    paint();
    if (focus) {
      const links = [...block.viz.querySelectorAll('.ab-new:not([inert]) a')].filter(a => a.href === href);
      const target = step ? block.viz.querySelector(`[data-week-step="${step}"]`) : links.find(a => a.textContent === label) || links[0];
      if (target !== focus) target?.focus({ preventScroll: true });
    }
  }

  function board(d, viewer, graphBlock, host, { additions, records, route, stamp, dayStamp, skillGuides }) {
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
    card('rules', '规矩多长', `
      <p id="rule-history" class="ab-current-rules">${ruleLine(rules, current)}</p>
      <div class="ab-rule-links">${link(RULES, '读规则正文')}${link(route(AGENTS + '#settings'), '各家详情去智能体')}</div>
      <p>${lengthVersion ? `${lengthVersion} 的约法和专题` : '约法和专题'} ${lengthVersion && current && lengthVersion !== current ? old({ stale: true }) : ''}</p>
      ${number(sizes.total, '字')}${Number.isFinite(sizes.charter) && Number.isFinite(sizes.topics) ? note(`约法 ${num(sizes.charter)} 字 + 专题 ${num(sizes.topics)} 字`) : ''}
      ${note(changed)}<div class="ab-tiles">${tile('专题', `${num(value('rule_topics'))} 篇`)}${tile('受核文件', `${num(value('release_files'))} 个`)}</div>
      ${Number.isFinite(sizes.total) && docsChars > 0 ? note(`占全仓文档 ${(sizes.total / docsChars).toLocaleString('zh-CN', { style: 'percent', maximumFractionDigits: 1 })}`) : ''}
      ${recordLink(retainedMetric, `保留的版本与变化说明${Number.isFinite(retainedMetric?.count) ? ` ${num(retainedMetric.count)} 条` : ''}`)}
      ${note(retained.map(r => `${r.version} ${stamp(r.at)}`).join(' · '))}
      ${footer(link(GUIDE + '#project-11', '讲解 · 一本规矩'), cutoff(atOf(length), length))}`);

    const supply = metric('supply_health'), recorded = metric('skills_recorded'), used = metric('skills_30'), gaps = skills?.gaps || value('skill_data_gaps');
    const skillsHref = route(d.skills_href || SKILLS), skillRows = metric('skill_rows');
    const guideCount = skillGuides(d);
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
      <div class="ab-flow">${tile('在供技能', `${num(value('supplied'))} 个<small>不含插件</small><small>${link(skillsHref, guideCount ? `看这 ${guideCount} 篇讲解` : '看本项目技能讲解')}</small>`)}
        ${tile('供应检查', text(supply?.value ?? supply?.text ?? missing(), '供应检查', viewer) + cutoff(atOf(supply), supply))}
        ${tile('近30天有记录', `${num(recorded?.value)} 个${pluginScope ? `<small>${esc(pluginScope)}</small>` : ''}`)}</div>
      <p>${number(value('skills_30'), '次', window.LiveProjectViz.lower(used, 'value'))} <small>近 30 天在供技能合计${viewer === 'public' ? '（这一版只算能公开的技能）' : ''}</small></p>
      <table class="ab-skills"><thead><tr><th scope="col">AI</th><th scope="col">近 7 天</th><th scope="col">近 30 天</th><th scope="col">累计</th><th scope="col">记到哪天</th></tr></thead><tbody>${rows}</tbody></table>
      ${note(lowerNote)}${footer(recordLink(skillRows, `每项明细${Number.isFinite(skillRows?.count) ? ` 共 ${num(skillRows.count)} 项` : ''}`), link(route(AGENTS + '#skills-used'), '按家详情去智能体'))}`);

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

    weeklyCard(make('weekly-new', '新能办的事'), additions.weekly, stamp);
    const composition = metric('code_groups'), groups = composition?.value || {}, repo = value('source_size') || {};
    const repoNotes = U.fieldText(metric('source_size')?.text, viewer);
    const parts = [['tools', '工具'], ['tests', '测试'], ['skills_plugins', '技能及插件'], ['other', '其他']];
    const lines = parts.every(([key]) => Number.isFinite(groups[key])) ? parts.reduce((sum, [key]) => sum + groups[key], 0) : null;
    const characters = repo.code_lines === lines ? repo.code_characters : d.size?.code_lines === lines ? d.size.code_chars : null;
    card('code', '仓库长什么样', `
      <div class="ab-codechart">
        <div class="ab-codebar" aria-hidden="true">${parts.filter(([key]) => groups[key] > 0).map(([key]) => `<i class="is-${key}" style="flex-grow:${groups[key]}"></i>`).join('')}</div>
        <div class="ab-composition"><dl>${parts.map(([key, name]) => `<dt><i class="is-${key}"></i>${name}</dt><dd>${num(groups[key])} 行</dd>`).join('')}</dl>
          ${lines == null ? '' : `<div>代码合计<br>${Number.isFinite(characters) ? `${number(characters, '字')}<small>${num(lines)} 行</small>` : number(lines, '行')}</div>`}</div>
      </div>
      <div class="ab-tiles">${tile('文档', `${num(repo.doc_files)} 份`)}${tile('代码', `${num(repo.code_files)} 份`)}${tile('配置', `${num(repo.config_files)} 份`)}</div>
      ${footer(repoNotes && `<details><summary class="live-disclosure">说明 <span class="disclosure-chev">›</span></summary><p>${esc(repoNotes)}</p></details>`,
        cutoff(atOf(composition) || d.size?.at, composition || d.size, '数据截至'))}`);
    U.html(make('usage-screenshots', '').head, `
      <b>累计至少 <strong>6,569</strong> 亿 token</b>
      <span>Codex 5,263.4 亿　Claude 1,306 亿</span>
      <small>各图统计日期见图注，最晚一张于 2026 年 12 月 21 日截图</small>`);
    const destinations = [
      [route(AGENTS + '#settings'), '实况 · 三家读到哪版', '各家入口版本和现行版对齐情况', 'versions'],
      [route(AGENTS + '#hooks'), '实况 · 钩子表', '后台提醒程序跑多久、有没有出错', 'hooks'],
      [route(AGENTS + '#skills-used'), '实况 · 三家用技能', '哪家用过哪些技能、用了几次', 'skills'],
      [route(AGENTS + '#talk'), '实况 · 说了几句', '今天和近 7 天跟 AI 说的话', 'talk'],
      [RULES, '规则正文', '网站上能读的那版全文', 'rules'],
      [skillsHref, '本项目技能讲解', '每个技能能做什么', 'catalog'],
    ];
    card('agents-links', '相关页面', `<ul class="ab-links">${destinations.map(([href, title, copy, icon]) => `<li><a href="${esc(href)}"><i class="ab-link-icon is-${icon}" aria-hidden="true"></i><b>${title}</b><small>${copy}</small><span aria-hidden="true">›</span></a></li>`).join('')}</ul>`);
    return blocks;
  }

  window.ProjectPages ??= {};
  window.ProjectPages.agents = { ownsSections: true, grid: order, board, weeklyCard, interfaceCard: 'usage-screenshots', interfacePageSize: 4, artifactPageSize: 4, changes: { shown: 5 } };
})();
