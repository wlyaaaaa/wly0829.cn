// 实况 · 自动任务 · 这一类怎么干：照成品图 05-怎么干-每周规矩复核（主控 01:29 定单做一页；本人 11-24 13:00：“怎么干”是看机制，不介绍最近几次）。
// 什么时候开始、一轮怎么走、交给 AI 的话（原文收着，点开正常字号）、为什么这样设计、坏了会怎样、关了会怎样、花多少时间、结果去哪；右栏去这一类的页、自动任务、账本。
// 办法的解释、排期、时限、型号、开关和提示词都从 automation 读。
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const T = window.LiveTape, U = window.LiveUI, P = window.AutomationPresentation, { esc } = U;
  const R = window.AutomationRuns, id = params.get('type');
  if (!R.isCategoryId(id) || id === R.RETIRED) { location.replace(T.path('/live/automation/')); return; }
  const { list } = T;
  const repair = id === 'auto-repair';
  const category = d => R.activeCategories(d).find(x => x.id === id);
  const promptNames = { website: '网站交接', projects: '仓库清理' };
  let state, viewer = 'public', landed = false;
  const readings = new Map();
  // 访客版称呼：画之前把指本人的“你”换成“本人”（runs.js 的 asOwner；私事线 11-26）
  const paint = (root, html) => T.paint(root, R.asOwner(html, viewer));
  const F = (v, name) => T.field(v, viewer, name);
  const cn = v => id === 'message-review' ? R.catName(id, viewer)
    : viewer === 'owner' || typeof v !== 'string' ? v : v.replace(/^替你/, '替本人');
  const today = () => T.dayKey(window.Live?.clock?.() ?? new Date().toISOString());
  const pausedText = v => {
    const t = typeof v === 'number' ? v * 1000 : T.stamp(v);
    if (!Number.isFinite(t)) return '暂停中';
    const at = new Date(t).toISOString(), d = new Date(t + 8 * 3600000), key = T.dayKey(at);
    const year = key.slice(0, 4) !== today().slice(0, 4) ? `${d.getUTCFullYear()} 年 ` : '';
    return key === today() ? `暂停到今天 ${T.clock(at)}` : `暂停到 ${year}${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日 ${T.clock(at)}`;
  };
  const card = (title, body, extra = '') => `<section class="tp-panel ah-card"${extra}><h2>${title}</h2>${body}</section>`;
  // 前端拼的句子接后台原句：前一句以中文标点收尾就直接接上，不多一个空格（M1444）
  const joinSentences = parts => parts.filter(Boolean).reduce((all, part) => all + (all && !/[。！？；：，、）”」]$/u.test(all) ? ' ' : '') + part, '');
  function readingNumber(key, number, at) {
    const [value, old] = P.reading(readings, key, T.known(number) ? number : null, at);
    return [value, P.readingNote(old || P.staleAt(state))];
  }
  function readingDuration(key, seconds, at) {
    const [value, note] = readingNumber(key, seconds > 0 ? seconds : null, at);
    return [T.duration(value), note];
  }
  function timing(p, at) {
    const duration = key => {
      const [value, note] = readingNumber(key, p[key], at);
      return value == null ? '' : T.duration(value) + note;
    };
    const timeout = duration('ai_timeout_seconds');
    if (id === 'auto-repair') {
      const idle = duration('idle_seconds'), workspace = duration('workspace_lookback_seconds');
      const construction = duration('construction_window_seconds');
      const limits = [timeout && `一轮最多 ${timeout}`, idle && `${idle}没动静就停`].filter(Boolean).join('，');
      return [
        limits ? `${limits}。` : '',
        construction ? `看有没有人在修时，查最近 ${construction}有没有施工动静${workspace ? '；' : '。'}` : '',
        workspace ? `开工后把最近 ${workspace}的对话交给 AI 参考；报上来的问题指明了仓库里的文件时，再附上这段时间改过这些文件的提交。` : '',
      ].join('');
    }
    // reply_wait_seconds 是 AI 回复的手机通知最多等摘要多久（从回复结束算），后台给了才写
    if (id === 'excerpt') {
      const reply = duration('reply_wait_seconds');
      const limits = [reply && `AI 回复的手机通知，最多等摘要到回复结束后 ${reply}`, timeout && `每次叫 AI 摘最多等 ${timeout}`];
      return limits.some(Boolean) ? `${limits.filter(Boolean).join('；')}。` : '';
    }
    return timeout ? `一次最多等 AI ${timeout}。` : '';
  }
  function failurePolicy(p, at, repairRounds, repairNote) {
    if (id === 'auto-repair') {
      const limit = repairRounds == null ? '' : `同一件最多派 AI 修 ${repairRounds} 轮${repairNote}。`;
      const [urgent, urgentOld] = readingDuration('urgent', p.urgent_wait_seconds, at);
      const [normal, normalOld] = readingDuration('normal', p.normal_wait_seconds, at);
      const old = !urgent ? normalOld : !normal || urgentOld === normalOld ? urgentOld : '';
      const wait = [urgent && `急件 ${urgent}${old ? '' : urgentOld}`, normal && `普通件 ${normal}${old ? '' : normalOld}`].filter(Boolean).join('、');
      return `${limit}只有要本人花钱、删只有一份的数据、亲手做或登录、补只有他知道的、做取舍的，才转给本人。同一处近 30 天修好又坏、隔天又出，或两次确认恢复后又坏，现在还坏着，就先停下普通派修和例行复查，核对是不是同一个原因：同一个原因由 AI 拟一张卡，请本人选撤掉、换做法还是接受；证实是新的原因，从第一轮重新算。一直失败、反复报同一份回执的不算复发；已经有人接手或定了处理的，照原来的安排。${wait ? `${wait}还没人接手，会登记一件“有故障排队超过接手时限”${old}。` : ''}`;
    }
    if (id === 'ai-commitments') {
      const [limit, note] = readingNumber('check_limit', p.check_limit, at);
      return limit == null ? '' : `同一件约定最多复看 ${limit} 次${note}。`;
    }
    return '';
  }
  function draw() {
    const d = state?.data;
    if (T.viewerOf(state) !== viewer || state?.meta?.publicationRevoked) readings.clear();
    viewer = T.viewerOf(state);
    const c = category(d), g = c?.how_to;
    if (!c && R.hasRoster(d)) { location.replace(T.path('/live/automation/')); return; }
    if (!d || !g) { T.paint(page.root, d && !state?.offline ? `<p class="tp-placeholder">${U.waitMissingHtml(state?.nextAt, '', state?.readFailed)}</p>` : T.placeholder(state, '这一类怎么干')); return; }
    const name = F(cn(c.title || g.title), '类别'), m = c.setting?.mode, old = T.when(P.staleAt(state));
    document.title = `${U.fieldText(cn(c.title || g.title), viewer)}怎么干 · 自动任务 · 实况`;
    const at = state.shownAt || d.at;
    const policy = c.execution_policy || {};
    const [repairRounds, repairNote] = readingNumber('repair_limit', policy.repair_limit, at);
    const repairCaption = repairRounds == null ? '' : `修满 ${repairRounds} 轮${repairNote}还没好`;
    // 页底“用谁”里型号包成一整块（1920 原来折成“GPT-6.2｜Sol”），那句话窄窗按词折、横屏原样
    const [model, modelAt] = P.reading(readings, 'model', c.model && [c.model, c.model_effort].filter(Boolean).map(esc).join(' · '), at);
    const [scheduleText, scheduleAt] = P.reading(readings, 'schedule', F(c.schedule_text, '开工条件'), at);
    const [setting, settingAt] = P.reading(readings, 'setting', m && c.setting, at);
    const mode = setting?.mode, off = mode === 'off';
    const pill = mode === 'on' ? '开着' : off ? '关着，不用排时间' : mode === 'paused' ? pausedText(setting.until_at) : '';
    const schedule = off || !scheduleText ? '' : scheduleText + P.readingNote(scheduleAt);
    const [interval, dispatchOld] = readingDuration('dispatch', d.dispatch?.interval_seconds, at);
    const dispatchNote = (id === 'auto-repair' || id === 'message-review') && interval ? `派活程序每 ${interval}查一次${dispatchOld}。` : '';
    // 关着的类：“关着”只在页头那个标签说一次；下面几格说各自的事，平时怎么开工写成“打开后……”，不再每格重复关着（看图 11-27：页头说关着，下面却像在跑；复看：一页说了三次关着）
    const trigger = g.trigger;
    const base = joinSentences([dispatchNote, trigger]);
    const start = off ? g.offStart || (base ? `打开后，${base}` : '') : base || g.offStart || '';
    const steps = list(g.steps);
    // “15–20 句”这种区间整块不折行（看图 14：第一步标题在横线后断开）；标题包成一个块，绿底是弹性排布，不包会拆成几块、伸出卡外
    const keepRange = html => html.replace(/\d+[–-]\d+\s*[句次轮天件]?/g, m => `<span class="ah-keep">${m}</span>`);
    const stepWords = /上一轮|那一轮|有没有|自动修理|约好的事|认清|哪一处|检查|人在修|急缓|开工|交给 AI|副本|验过|再合|原件|结果|修理|上限|还没好|反复/g;
    const flow = `<ol class="ah-flow${repair ? ' ah-flow--words' : ''}" style="--n:${Math.min(steps.length, 4)}">${steps.map(([title, text], i) => {
      if (repair && title === '到修理上限还没好') title = repairCaption || '还没好';
      const caption = keepRange(esc(title)).replace(stepWords, '<span class="ah-keep">$&</span>');
      const body = repair && i === 1 ? esc(text).replace(/下一轮/g, '<span class="ah-keep">$&</span>') : esc(text);
      return `<li><p class="ah-flow__box"><span>${i + 1}</span><span class="ah-flow__title">${P.keepWords(caption)}</span></p><p class="ah-flow__text">${body}</p></li>`;
    }).join('')}</ol>`;
    const promptIntro = id === 'weekly-mcp' ? '需要叫 AI 时，派活程序把下面这段固定的话和两台电脑的检查结果交给 AI。'
      : `${off ? '打开后，派活程序每一轮会把' : '派活程序每一轮把'}下面这段固定的话交给 AI，再附上这一轮要办的那件事和材料。`;
    const words = (id, title, text) => `<details class="ah-prompt" id="${id}" data-fold-anchor><summary>${title}</summary><pre>${R.original(esc(text))}</pre></details>`;
    const [template, templateAt] = P.reading(readings, 'prompt', c.prompt_template, at);
    const prompt = template ? `<p>${promptIntro}${P.readingNote(templateAt)}</p>
        ${words('prompt', '看交给 AI 的原话', template)}` : '';
    const specifics = list(c.prompt_sections).filter(s => promptNames[s.id] && s.text)
      .map(s => words(`prompt-${s.id}`, promptNames[s.id], s.text)).join('');
    const why = list(g.why).map(([q, a]) => {
      if (repair && q === '修到上限还没好，为什么不一定找本人？') q = `${repairCaption ? repairCaption + '，' : ''}为什么不一定找本人？`;
      return `<p><b>${P.keepWords(esc(q))}</b>${P.keepWords(esc(a))}</p>`;
    }).join('');
    const failure = esc(joinSentences([failurePolicy(policy, at, repairRounds, repairNote), g.failure]));
    const timingText = timing(policy, at);
    const cost = ['weekly-laptop', 'weekly-mcp'].includes(id) ? `${timingText ? `<p>${esc(timingText)}</p>` : ''}<p>${esc(g.cost?.replace(/，时长上限见上面[。]?$/, '。'))}</p>`
      : `<p>${esc(g.costFull ? g.cost : joinSentences([timingText, g.cost]))}</p>`;
    paint(page.root, `<nav class="ak-crumb" aria-label="当前位置"><a href="/live/">实况</a><a href="/live/automation/">自动任务</a><a href="${esc(T.path('/live/automation/category/', { type: id }))}">${name}</a><strong aria-current="page">怎么干</strong></nav>
      ${old ? `<p class="tp-note">截至 ${esc(old)}</p>` : ''}
      <div class="ah-head"><div><h1>${name}怎么干</h1><p>${esc(g.short || '')}${g.short ? '。' : ''}${schedule}</p></div>
        <p class="ah-pills">${model ? `<span class="ah-pill">${model}${P.readingNote(modelAt)}</span>` : ''}${pill ? `<span class="ah-pill" data-mode="${mode}">${esc(pill)}${P.readingNote(settingAt)}</span>` : ''}</p></div>
      <div class="ah-grid"><div class="ah-main">
        ${start ? card('什么时候开始', `<p>${esc(start)}</p>`) : ''}
        ${steps.length ? card(off ? '打开后一轮这样走' : '一轮怎么走', flow) : ''}
        ${prompt || specifics ? card('交给 AI 的话', prompt + specifics, ' id="words"') : ''}
        ${why ? card('为什么这样设计', `<div class="ah-why">${why}</div>`) : ''}
        ${g.failure ? card('坏了会怎样', `<p>${failure}</p>`) : ''}
        ${g.off ? card('关了会怎样', `<p>${esc(g.off)}${/[。！？]$/.test(g.off) ? '' : '。'}</p>`) : ''}
        ${g.cost ? card('花多少时间', cost) : ''}
        ${g.result ? card('结果去哪', `<p>${id === 'ai-commitments'
          ? esc(g.result).replace('AI 自动任务账本的', T.link('/live/ledger/?kind=promised#kinds', 'AI 自动任务账本&nbsp;›') + ' 的')
          : esc(g.result)}</p>`) : ''}
      </div><aside class="tp-panel ah-side"><a href="${esc(T.path('/live/automation/category/', { type: id }))}">这一类的页 <i>›</i></a><a href="/live/automation/">自动任务 <i>›</i></a><a href="/live/ledger/">AI 自动任务账本 <i>›</i></a></aside></div>
      ${model ? `<p class="ah-foot">用谁：${P.keepWords(joinSentences([g.who && esc(g.who), `${off ? '打开后用' : '现在是'} <span class="ah-keep">${model}</span>${P.readingNote(modelAt)}，换代跟着模型清单走。`]), 'narrow')}</p>` : ''}`);
    if (!landed) { landed = true; if (location.hash) T.reveal(location.hash.slice(1)); }
  }
  let queued = 0;
  const page = T.boot({ resource: 'automation', back: '/live/automation/',
    ask: () => `请看实况自动任务里“${category(state?.data)?.how_to?.title || id}”这一类怎么干：什么时候开始、一轮怎么走、坏了或关了会怎样。先用大白话说，别动手。`,
    onState(next) {
      state = next;
      if (!queued) queued = requestAnimationFrame(() => {
        queued = 0;
        draw();
        const news = R.ticker(state?.data, null, viewer);
        page.tick.set(news, { off: state?.offline, state });
      });
    } });
  P.onWideChange(() => state && draw());   // 页面宽跨过 1920 照新宽度重切字（presentation.js onWideChange）
  P.onDayChange(() => state && draw());
})();
