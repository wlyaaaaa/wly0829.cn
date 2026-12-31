// 实况 · 自动任务 · 这一类：照本人 01:04 批的成品图 04-一类的页-自动修理-v2（本人 11-24 13:00：八类卡点进去是另一页，小开关去内页）。
// 页头大卡（类名、型号、上次结果、现在怎样、做什么、几点跑、开关、暂停到、怎么干 ›），四个数（近 7 天、做成、没做成、等下次检查），
// 最近几轮（点进一轮，再看 N 轮一直能看到底），接下来几次，这一类（做什么、谁来做、什么时候跑、各小类开关、开关改动）。
// 网址 /live/automation/category/?type=<类>。读 automation（各类的读数）、automation/runs?category=<类>（这一类每一轮，往后翻用 cursor）。
// 开关和暂停弹框照自动任务页那份就地写一份一样的（收敛办法：不为共用去改主页面的代码）。
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const T = window.LiveTape, U = window.LiveUI, Live = window.Live, { esc } = U;
  const R = window.AutomationRuns, id = params.get('type');
  if (!R.isCategoryId(id) || id === R.RETIRED) { location.replace(T.path('/live/automation/') + location.hash); return; }
  const P = window.AutomationPresentation, notices = P.settingNotices();
  const wordsIn = html => P.keepWords(R.asOwner(html, viewer));
  const { list, known, int, link, when } = T;
  const heroArt = document.getElementById('ak-hero-art').innerHTML;
  let state, viewer = 'public', busy = false, failedPause = null, pausing = null, runs = null, runningRuns;
  const readings = new Map();
  const reading = (key, value) => P.reading(readings, key, value, state?.shownAt || state?.data?.at);
  // 访客版称呼：画之前把指本人的“你”换成“本人”（runs.js 的 asOwner；私事线 11-26）
  const paint = (root, html) => T.paint(root, R.asOwner(html, viewer));
  // 最近几轮：先摆 5 轮，“再看 N 轮”每次多摆 20 轮，读到的不够就往后翻一页（长列表全站一个规则，本人 11-26 02:12）
  const FIRST = 5, STEP = 20;
  let shown = FIRST, more = [], cursor, paging = false, pageFailed = false, pageRetry, pendingRuns;
  const resume = U.rememberList(() => ({ shown, viewer }));
  const F = (v, name) => T.field(v, viewer, name);
  const said = v => R.asOwner(v, viewer).trim().replace(/\s+/g, ' ').replace(/[。.]$/u, '')
    .replace(/^原因[：:]\s*/u, '');
  const resultWords = v => said(v).replace(/^这(?:一轮|次)\s*/u, '').replace(/[！？；!?]$/u, '');
  const cn = v => id === 'message-review' ? R.catName(id, viewer)
    : viewer === 'owner' || typeof v !== 'string' ? v : v.replace(/^替你/, '替本人');
  const you = () => T.you(viewer);
  const mode = c => c?.setting?.mode;
  const catOf = d => R.activeCategories(d).find(c => c.id === id);
  const today = () => T.dayKey(Live?.clock?.() ?? new Date().toISOString());
  const untilIso = v => { const t = typeof v === 'number' ? v * 1000 : T.stamp(v); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
  const pausedText = (v, brk = ' ') => {
    const at = untilIso(v);
    if (!at) return '';
    const d = new Date(T.stamp(at) + 8 * 3600000), key = T.dayKey(at);
    const year = key.slice(0, 4) !== today().slice(0, 4) ? `${d.getUTCFullYear()} 年 ` : '';
    return key === today() ? `暂停到今天 ${T.clock(at)}` : `暂停到 ${year}${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日${brk}周${'日一二三四五六'[d.getUTCDay()]} ${T.clock(at)}`;
  };
  const pauseOf = d => list(d.provider_pauses).find(p => list(p.categories).includes(id));
  function pauseText(p) {
    const card = p.reason === 'login';
    const text = card ? '' : U.fieldText(p.text, viewer).replace(/^停着[：:，,]\s*/, '');
    const since = p.started_at && !(text && text.includes(T.clock(p.started_at))) ? ` · ${esc(when(p.started_at))} 起` : '';
    // 只在确有登录命令、又是本人在看时才提复制命令；网站登录另说（PCConfig dashboard-api-contract 1021）
    const how = viewer !== 'owner' || p.login_command ? `看等${you()}的事里那张卡` : `登录办法看等${you()}的事那张卡`;
    return (card ? link(p.href || '/live/items/', `登录过期，${how} ›`, 'tp-link au-warn') : esc(text || '额度用完')) + since + (known(p.check_count) && !text.includes('期间看了') ? ` · 期间看了 ${int(p.check_count)} 次` : ''); // 后台的字里已写就不再补（同总览 checks）
  }
  // 停等期间本人版常驻“复制登录命令”，跟总览同一个按钮（board.js copyLogin）；命令点时才从读数里取，访客版不画
  const copyLogin = p => viewer === 'owner' && p.login_command ? ` <button type="button" class="au-pause__copy au-nobr" data-copy-login="${esc(p.provider)}"`
    + ` data-copy-reason="${esc(p.reason || '')}" data-label="复制登录命令">复制登录命令</button>` : '';
  async function copyCommand(btn) {
    if (viewer !== 'owner') { window.TrustModal?.show(); return; }
    const p = list(state?.data?.provider_pauses).find(x => x.provider === btn.dataset.copyLogin && (x.reason || '') === btn.dataset.copyReason);
    const ok = !!p?.login_command && await U.copy(p.login_command);
    if (ok) U.flash(btn, '已复制');
    window.SiteNotice?.(ok ? '已复制登录命令' : '没复制成')?.set(ok ? 'ok' : 'fail', ok ? '已复制登录命令，粘到电脑终端回车' : '没复制成，请再点一次');
  }
  const fallbackNote = (d, c) => list(d.provider_pauses).map(p => {
    const backup = P.reviewBackup(p, c);
    return backup ? `<p class="tp-note au-pause" data-tone="warn">${pauseText(p)}；${backup}${copyLogin(p)}</p>` : '';
  }).join('');

  // —— 一轮的样子：灯、几个字的结局 ——
  function tag(r) {
    if (r.emptyCheck) return { text: '空查', tone: 'off' };
    if (r.excerptFallback) return { text: '没写成摘要', tone: 'bad' };
    const label = typeof r.statusLabel === 'string' && r.statusLabel.trim() ? F(r.statusLabel, '状态') : '';
    const [text, tone] = r.status === 'running' ? ['正在跑', 'run'] : r.deferred ? ['暂时不修', 'off'] : r.away ? ['没查', 'off'] : r.status === 'incomplete' ? ['没做成', 'bad']
      : r.status === 'completed' ? ['做成', 'ok'] : ['没记下结局', 'off'];
    return { text: r.away ? text : label || text, tone };
  }
  const range = r => {
    const a = r.startedAt || r.queuedAt, b = r.finishedAt;
    const part = value => `<span class="au-nobr">${esc(value)}</span>`;
    if (!T.stamp(a)) return b ? part(when(b)) : '';
    if (!T.stamp(b) || T.clock(a) === T.clock(b) && T.dayKey(a) === T.dayKey(b)) return part(when(a));
    return `${part(when(a))}–<wbr>${part(T.dayKey(a) === T.dayKey(b) ? T.clock(b) : when(b))}`;
  };
  // 一行写两句：上面这一轮干的是哪件事（自动修理写那件活的名字，别的写结果），下面一句交代、谁做的、用了多久
  function runRow(r) {
    const thing = r.subject ? F(r.subject.title, '这件活') : '';
    const summary = R.oneVersion(F(r.summary, '这一轮做了什么')), reason = F(r.statusReason || r.reason, '原因');
    const failedTranslation = id === 'translator' && r.status === 'incomplete' && ['failed', 'error'].includes(r.outcome);
    const emptyTranslation = id === 'translator' && r.outcome === 'no_new';
    const lockedTranslation = id === 'translator' && r.outcome === 'personal_access_unavailable';
    const t = lockedTranslation ? { text: '等解锁', tone: 'off' } : emptyTranslation ? { text: '空查', tone: 'off' } : tag(r);
    const failurePrefix = /^((?:[^。]+? · )?)(?:这一轮)?没做成[：:]\s*/u;
    const failure = failedTranslation ? (reason || summary).replace(failurePrefix, '') : '';
    const headline = failure.split('。', 1)[0];
    const translationTitle = failedTranslation ? headline : emptyTranslation ? '程序查过，没有新对话要整理' : lockedTranslation ? '资料锁着，没能查' : '';
    // 没有那件活的名字时：结果的第一句当标题，其余放下面小字；第一句太长就截一段当标题，整句照放小字里，不丢字
    const plain = R.oneVersion(U.fieldText(r.summary, viewer).trim()), first = plain.split(/(?<=[。；！？])/)[0] || '';
    const short = !thing && first && first !== plain ? (first.length > 46 ? esc(first.slice(0, 44)) + '…' : esc(first)) : '';
    const title = translationTitle || (r.emptyCheck ? '查过，没有新消息' : r.excerptFallback ? '这次用了原来的回复。' : F(R.shortTitle(r.subject?.title), '这件活') || (r.status === 'incomplete' && reason ? F(R.shortTitle(r.statusReason || r.reason), '原因') : short || F(R.shortTitle(R.oneVersion(r.summary)), '这一轮做了什么')) || (r.status === 'running' ? F(R.shortTitle(r.activity), '正在干什么') || '正在跑' : '跑完了'));
    const subjectPrefix = thing.replace(/[。！？；]+$/u, '') || thing;
    let detail = r.emptyCheck || r.excerptFallback ? '' : thing ? R.withoutSubject(summary, subjectPrefix) || R.withoutSubject(reason, subjectPrefix)
      : r.status === 'incomplete' && reason && reason !== title ? reason : short ? (first.length > 46 ? summary : esc(plain.slice(first.length).trim())) : '';
    let keepDetail = false;
    if (failedTranslation) {
      const rest = failure.slice(headline.length).replace(/^。\s*/u, '');
      const beforeAI = r.who.program;
      const project = summary.match(failurePrefix)?.[1].replace(/ · $/u, '') || '';
      detail = [[beforeAI && '还没叫 AI，不算一轮', rest].filter(Boolean).join('；'), project].filter(Boolean).join(' · ');
      if (beforeAI && r.previousVersion > 0) {
        detail = `还没叫 AI，不算一轮；仍用第 ${r.previousVersion} 版${project ? ` · ${project}` : '。'}`;
        keepDetail = !!project;
      }
    } else if (lockedTranslation) {
      detail = reason.replace(/^((?:[^。]+? · )?)(?:工程材料|资料)锁着[，、]\s*/u, '$1');
    }
    const labelPrefix = `${t.text} · `, titlePrefix = `${title} · `;
    const originalNote = detail.startsWith(labelPrefix) ? detail.slice(labelPrefix.length) : detail;
    let note = originalNote.startsWith(titlePrefix) ? originalNote.slice(titlePrefix.length) : originalNote;
    // 只去掉末尾单独一段的重复结局，保留中间的任务说明。
    const ending = /(?:^|(?<=[。！？；])\s*|\s+·\s+)([^。！？；·]+[。！？；]?)$/u.exec(note);
    if (ending && resultWords(ending[1]) && resultWords(ending[1]) === resultWords(title)) {
      note = note.slice(0, ending.index);
    }
    const words = said(note);
    const repeated = words && [t.text, title].map(said).some(earlier => {
      const at = earlier.indexOf(words);
      return at === 0 || at > 0 && /[。！？；：:·]\s*$/u.test(earlier.slice(0, at));
    });
    const nth = r.subject && known(r.subject.round) && r.subject.round > 0 ? `第 ${int(r.subject.round)} 轮` : '';
    const elapsed = r.status === 'running' ? R.runningTime(r, runs) : r.workedTime;
    const label = r.status === 'running' ? '跑了' : r.recordedOnly ? '后台记录用时' : '用时';
    const ran = elapsed ? `<span class="au-nw">${label} ${elapsed}</span>` : r.missingTime ? 'AI 用时没记到' : '';
    // 摘要可能拆成标题和下一行说明。工程名在开头，原回复信息在回执旁。
    const project = r.visitor_hidden_fields?.summary === '工程名';
    const summaryShown = summary && !r.emptyCheck && !r.excerptFallback && !emptyTranslation && !lockedTranslation &&
      (r.status !== 'incomplete' || !reason || failedTranslation && project);
    const onNote = note && !repeated && (!project || failedTranslation || thing);
    const mark = summaryShown ? P.resultTag(r, 'summary', viewer, onNote ? summary : title, '这一轮的结果',
      !onNote && !project && title !== summary) : '';
    const why = (T.path(r.statusHref) ? ` ${link(r.statusHref, '去那张卡 ›')}` : '') + R.roundTag(r, viewer, summaryShown);
    // 下面那句几段（交代、第几轮、谁做的、用了多久）用“·”隔开，放不下时只在段与段之间折，短的几段整段走；
    // 点画在每段左边让开的那一截里（page.css 的 .ak-seg），折到行首那个点被裁掉，行尾不悬“·”；段与段之间零宽空格，能在这里折（和账本列表第二行同一个办法，主控 11-26）
    const showWorker = !r.emptyCheck && !emptyTranslation && !lockedTranslation && !(failedTranslation && r.who.program);
    const who = showWorker ? esc(r.who.program && r.status === 'incomplete' ? '还没叫 AI，不算一轮' : r.who?.text || '') : '';
    const segs = [[repeated ? '' : note, false], [nth, true], [who, true], [ran, true]].filter(([s]) => s);
    const noteHtml = wordsIn(note) + (onNote ? mark : '');
    const parts = segs.map(([s, keep], i) => `<span class="ak-seg${keep ? ' is-keep' : ''}${/[。！？；]$/u.test(segs[i - 1]?.[0]) ? ' is-after-stop' : ''}">${keep ? s : noteHtml}</span>`);
    // 说明删短后，执行方式和用时一起换行；整组比栏还宽时，内部仍可折开。
    if (note && !repeated && note !== originalNote && who && ran) {
      const footer = parts.splice(-2).join('&#8203;');
      parts.push(`<span style="display:inline-block;max-width:100%">${footer}</span>`);
    }
    const meta = parts.length ? `<span class="ak-line">${parts.join('&#8203;')}${why ? `<span class="ak-tail">${why}</span>` : ''}</span>` : '';
    return `<li class="ak-run" data-key="${esc(r.key)}" data-tone="${t.tone}"><span class="ak-run__node" aria-hidden="true"></span><time>${range(r)}</time>
      <span class="ak-run__tag"><i aria-hidden="true"></i>${t.text}</span>
      <div class="ak-run__body"><b>${r.href && !title.includes('data-trust-view="private"') ? `<a href="${esc(r.href)}">${wordsIn(title)}</a>` : wordsIn(title)}${onNote ? '' : mark}</b>${meta || why ? `<small${keepDetail ? ' class="ak-run__retained"' : ''}>${wordsIn(meta || why)}</small>` : ''}</div>
      ${r.href ? `<a class="ak-run__go" href="${esc(r.href)}">${r.countsAsRound === false ? '看这一次' : '看这一轮'} <span aria-hidden="true">›</span></a>` : ''}</li>`;
  }
  const allRuns = () => {
    const data = runs?.data, seen = new Set(), out = [];
    for (const raw of [...list(data?.items), ...more]) {
      const r = R.run(raw, viewer);
      if (!r.category || !r.id || seen.has(r.key)) continue;
      seen.add(r.key);
      out.push({ ...r, countsAsRound: raw.counts_as_round ?? !(r.who.program || raw.check_only) });
    }
    return { rows: out, total: data?.total, counts: data?.counts, days: data?.retention_days,
      more: cursor !== undefined ? cursor != null : !!runs?.data?.next };
  };

  // —— 页头大卡 ——
  // 现在怎样：停等＞出毛病＞正在跑＞关着＞暂停到＞空着等下次（和自动任务页“现在”那格同一个先后）
  // 派活程序超过两轮半没转：下次时间算不出来（和总表页头那句警告同一个判断）
  const stalled = d => {
    const x = d?.dispatch, tick = T.stamp(x?.last_tick_at || x?.heartbeat_at);
    return known(x?.interval_seconds) && x.interval_seconds > 0 && tick != null && (T.stamp(P.staleAt(state) || state?.meta?.visitorAt) ?? Date.now()) - tick > 2.5 * x.interval_seconds * 1000;
  };
  function nowText(d, c, rows) {
    const p = pauseOf(d), pr = c.problem, st = c.state || {}, m = mode(c), live = rows.find(r => r.status === 'running');
    if (p) return ['warn', `停着：${pauseText(p)}${copyLogin(p)}`];
    if (pr && (pr.headline || pr.title || pr.text)) {
      const handler = pr.repairing === true ? 'AI 在修' : F(pr.handler_text, '谁在处理');
      const problem = F(pr.headline || pr.title || pr.text, '哪里坏了');
      return ['warn', `出毛病 —— ${problem}${handler ? `<wbr><span class="au-nobr ak-hero__handler${id === 'auto-repair' ? ' ak-hero__handler--repair' : ''}">（${handler}）</span>` : ''}`];
    }
    if (c.running || st.kind === 'running' || live) return ['run', `正在跑${live && T.stamp(live.startedAt) ? `，${esc(U.cutoffStamp(live.startedAt))} 起` : ''}${live?.activity ? ` —— ${F(live.activity, '正在干什么')}` : ''}`];
    const waiting = F(st.waiting_for ?? c.waiting_for, '在等什么');
    if (m === 'off') return ['off', waiting ? `关着 · ${waiting}` : '关着'];
    if (m === 'paused') return ['off', esc(pausedText(c.setting?.until_at) || '暂停中')];
    if (id === 'excerpt') return ['idle', ['空着', excerptText(viewer)].filter(Boolean).join(' · ')];
    const next = st.next_at || c.next_at;
    return ['idle', T.stamp(next) != null ? `空着 · 下次 ${esc(when(next))}` : stalled(d) ? '空着 · 派活程序没按时跑，下次几点暂时算不出' : waiting ? `空着 · ${waiting}` : '空着'];
  }
  function translatorResult(c, text, otherRound) {
    const failure = /^(?:(.+?) · )?((?:这一轮)?没做成[：:]\s*)(.*)$/su.exec(text);
    const project = failure?.[1] || list(c.projects)
      .map(p => F(p.name, '工程')).filter(name => name && text.startsWith(`${name} · `))
      .sort((a, b) => b.length - a.length)[0];
    const body = failure ? (otherRound ? '' : failure[2]) + failure[3]
      : project ? text.slice(project.length + 3) : text;
    const withoutStop = value => value.trimEnd().replace(/[。！？.!?；;，,]+$/u, '');
    const retained = /^(.*?)(仍用第\s*\d+\s*版)[。！？.!?；;]*\s*$/su.exec(body);
    const reason = retained && withoutStop(retained[1]);
    const result = reason ? `${reason}；${retained[2]}。` : body;
    return project ? `${withoutStop(result)} · ${project}` : result;
  }
  function excerptDelivery(d, c) {
    const date = T.dayKey(d.results_today?.from || d.at || state.shownAt);
    const day = date && date !== today() ? (date.slice(0, 4) === today().slice(0, 4) ? date.slice(5) : date) + ' ' : '今天';
    const failed = c.ai_usage?.today_fallbacks, delay = c.ai_usage?.average_phone_delay_seconds;
    const result = known(failed) && d.ai_usage?.q !== 'unknown' ? `有 ${int(failed)} 次没写成摘要` : '没写成的次数没查全';
    const phone = known(delay) ? `手机通知平均晚 ${T.dec(delay)} 秒` : '还没记到手机通知的送达时间';
    return `<p class="ak-hero__what">${wordsIn(`${day}${R.callUsage(d, 'today', c)}，${result}，${phone}。${R.callBasis}。`)}</p>`;
  }
  function hero(d, c, rows) {
    const last = rows.find(r => r.status !== 'running'), lt = last && tag(last);
    const latest = R.latestResult(c, rows, state, runs);
    const [receipt, receiptAt] = reading('receipt', latest || (Array.isArray(c.recent_runs) && !c.recent_runs.length ? false : null));
    const lastAt = last ? last.startedAt || last.finishedAt : receipt?.started_at || receipt?.at;
    const failedOnce = last ? last.countsAsRound === false && lt.tone === 'bad' : receipt?.counts_as_round === false && receipt.success === false;
    const lastText = lastAt ? `${failedOnce ? '' : '上次 '}${esc(when(lastAt))}${lt || failedOnce ? ` <span class="ak-dot" data-tone="${lt?.tone || 'bad'}"></span><b data-tone="${lt?.tone || 'bad'}">${failedOnce ? '那次没做成' : lt.text}</b>` : ''}`
      : runs?.data?.total === 0 ? '<span class="tp-muted">最近没有运行记录</span>' : '';
    const [tone, now] = nowText(d, c, rows);
    const title = F(cn(c.title), '类别');
    const status = title ? now.split(title).map(wordsIn).join(`<span class="au-nobr">${title}</span>`) : wordsIn(now);
    const [choice, modelAt] = reading('model', c.model && { host: c.host, model: c.model, effort: c.model_effort });
    const model = choice && [choice.model, choice.effort].filter(Boolean).map(esc).join(' · ') + P.readingNote(modelAt);
    const family = choice && R.agentsPath(R.familyOf(choice), true);
    const description = [esc(c.how_to?.short || ''), F(c.schedule_text, '排期说明')].filter(Boolean).join('。');
    const otherAt = id === 'translator' && last && receipt?.run_id && String(receipt.run_id) !== last.id
      ? when(receipt.started_at || receipt.at) : '';
    const rawResult = F(receipt?.text, '上次结果');
    const failedReceiptOnce = receipt?.success === false && (receipt.counts_as_round === false || !otherAt && failedOnce);
    const resultTitle = otherAt ? `${esc(otherAt)} ${failedReceiptOnce ? '那次没做成' : receipt.success === false ? '这一轮没做成' : '这一轮的结果'}` : '上次结果';
    const resultBody = id === 'translator' ? translatorResult(c, R.oneVersion(rawResult, true), otherAt || failedReceiptOnce) : rawResult;
    const receiptRun = receipt?.run_id && rows.find(r => r.category === id && r.id === String(receipt.run_id) && r.status !== 'running' && r.href);
    const result = receiptRun ? link(receiptRun.href, `${resultTitle}&nbsp;›`) : resultTitle;
    const promises = id === 'ai-commitments' ? link('/live/ledger/?kind=promised#kinds', 'AI 约好的事清单&nbsp;›') : '';
    return `<section class="glass ak-hero"><div class="ak-hero__copy">
        <div class="ak-hero__title"><h1>${title}</h1>${model ? (family ? `<a class="ak-pill" href="${esc(T.path(family))}">${model}</a>` : `<span class="ak-pill">${model}</span>`) : ''}</div>
        <p class="ak-hero__state">${lastText}${lastText ? '<span class="ak-sep">·</span>' : ''}现在：<span class="ak-dot" data-tone="${tone}"></span><b data-tone="${tone}">${status}</b></p>
        ${resultBody || promises ? `<p class="ak-hero__last">${resultBody ? `${result}${receiptRun ? ' ' : '：'}${wordsIn(resultBody)}${P.resultTag(receipt, 'text', viewer, resultBody, '上次结果')}${P.readingNote(receiptAt)}` : ''}${resultBody && promises ? ' · ' : ''}${promises}</p>` : ''}
        ${id === 'excerpt' ? excerptDelivery(d, c) : ''}
        <p class="ak-hero__what">${wordsIn(description)}</p>
        <div class="ak-hero__ctl au-switchcell">${switchCell(c)}<a class="ak-how" href="${esc(T.path('/live/automation/how/', { type: id }))}">怎么干 <span aria-hidden="true">›</span></a></div>
      </div>${heroArt}</section>`;
  }

  // —— 四个数：近 7 天几轮、做成、没做成、等下次检查（后台 week，三格加起来就是近 7 天） ——
  function stats(c) {
    const [w, weekAt] = reading('week', known(c.week?.runs) ? c.week : null);
    const [monthStats, monthAt] = reading('month', known(c.recent_stats?.success) && known(c.recent_stats?.failed) ? c.recent_stats : null);
    const s = monthStats || {};
    if (!w || !known(w.runs)) return '';
    const from = T.stamp(w.from), late = from && from > Date.now() - 6.5 * 86400000;
    const repair = id === 'auto-repair';
    const cell = (label, value, unit, tail, tone) => `<div class="ak-stat" data-tone="${tone}"><p>${label}</p><p class="tp-big">${T.big(value, `ak-${label}`)}${unit ? `<small>${unit}</small>` : ''}</p>${tail ? `<p class="ak-stat__tail">${tail}</p>` : ''}</div>`;
    const basis = s.basis ? U.fieldText(s.basis.text, viewer) : '';
    const month = known(s.success) && known(s.failed) ? (id === 'translator'
      ? (s.success + s.failed > 0 ? `近 30 天有结果的 ${int(s.success + s.failed)} 轮：成 ${int(s.success)}、坏 ${int(s.failed)}` : '')
      : `近 30 天成 ${int(s.success)} · 坏 ${int(s.failed)}`) : '';
    const samples = w.duration_samples, mean = R.elapsedTime(w.average_seconds);
    const average = !w.runs ? '' : samples === 0 ? '没有一轮计时完整' : !mean ? ''
      : !known(samples) ? `有记录的轮次平均 ${mean}` : samples === w.runs ? `平均每轮 ${mean}`
      : samples === 1 ? `只记全了 1 轮，用了 ${mean}` : `计时完整的 ${int(samples)} 轮平均 ${mean}`;
    return `<section class="ak-stats">${cell(late ? `${esc(T.day(w.from))} 起` : '近 7 天', w.runs, '轮', average + P.readingNote(weekAt), 'plain')}
      ${cell('做成', w.completed, '', repair ? '修好、整理仓库或核实已恢复' : '跑完、交出了结果', 'ok')}
      ${cell('没做成', w.incomplete, '', '报错、超时或没交回结论', 'bad')}
      ${cell('等下次检查', w.waiting, '', '', 'plain')}</section>
      <p class="tp-small ak-basis">三格加起来就是${late ? '这几天' : '近 7 天'}的轮数。等下次检查只算实际跑过、还要等下次检查的轮次。没叫 AI 的不算一轮，比如准备阶段就停了，或碰上登录过期、额度用完、暂停。转给${you()}的那一轮，交接办完算做成。${known(w.checks) && w.checks > 0 ? `另外程序自己看了 ${int(w.checks)} 次，没叫 AI，不算一轮。` : ''}${month}${month ? P.readingNote(monthAt) : ''}${month && basis ? `：${esc(basis)}` : ''}</p>`;
  }

  // —— 最近几轮 ——
  function recent(rows, info) {
    // 列表总数还包含程序空查、资料锁住以及其他没叫 AI 的记录。
    const n = info.counts || {}, ai = known(n.runs) ? n.runs : null, checks = known(n.checks) ? n.checks : 0;
    const old = P.staleAt(runs) || (pageRetry ? runs?.meta?.at : '');
    const shownRunning = rows.filter(r => r.status === 'running').length;
    const running = runningRuns?.data?.at === runs?.data?.at ? runningRuns?.data?.counts?.runs : null;
    const active = known(running) ? running : info.more ? null : shownRunning;
    const included = active > 0 ? `（含正在跑的 ${int(active)} 轮）` : active == null && shownRunning ? '（含正在跑）' : '';
    const waiting = known(n.waiting_for_access) ? n.waiting_for_access : 0;
    const uncounted = known(info.total) && ai != null ? info.total - ai - checks - waiting : 0;
    const uncountedText = uncounted > 0 && `没叫 AI、不算一轮的 ${int(uncounted)} 次`;
    const translation = [ai > 0 && `翻译 ${int(ai)} 轮${included}`, checks > 0 && `程序查过、没有新对话要整理 ${int(checks)} 次`,
      waiting > 0 && `资料锁着、这轮查不了的 ${int(waiting)} 次`, uncountedText].filter(Boolean).join('，');
    const total = !known(info.total) || id === 'translator' && info.total === 0 ? '' : id === 'translator' && ai === info.total ? translation
      : ai == null || ai === info.total ? `共 ${int(info.total)} ${ai == null ? '条' : '轮'}${included}`
      : `共 ${int(info.total)} 条：${id === 'translator' ? translation
        : [`AI 跑的 ${int(ai)} 轮${included}`, checks > 0 && `程序空查 ${int(checks)} 次`,
          uncountedText].filter(Boolean).join('，')}`;
    const scope = total && `${known(info.days) ? `近 ${int(info.days)} 天` : '这段历史'}${total}`;
    const hint = [scope, when(old) && `${esc(when(old))} 的数`].filter(Boolean).join(' · ');
    const head = `<div class="ak-panel__head"><span class="ak-ico" aria-hidden="true">≡</span><h2>最近几轮</h2>${hint ? `<small>${wordsIn(hint)}</small>` : ''}</div>`;
    if (!runs?.data) return `<section class="tp-panel ak-panel ak-recent">${head}<p class="au-empty">${U.waitLine(runs && P.retrying(runs) ? U.againWord : U.waitWord, '', runs?.nextAt)}</p></section>`;
    if (!rows.length) {
      const next = catNext();
      const nextText = next ? `${mode(state?.data && catOf(state.data)) === 'off' ? '打开后' : ''}下一次 ${esc(when(next))}` : '';
      const empty = [info.total === 0 ? '最近没有运行记录' : runs?.offline ? '' : U.waitMissingHtml(runs?.nextAt, '', runs?.readFailed), nextText].filter(Boolean).join('，');
      return `<section class="tp-panel ak-panel ak-recent">${head}${empty ? `<p class="au-empty">${empty}。</p>` : ''}</section>`;
    }
    const limit = !info.more && !U.shouldFold(rows.length - shown) ? rows.length : shown;
    const left = rows.length - limit, rest = left > 0 ? left : info.more ? null : 0;
    const locked = !canPage() && left <= 0;
    const btn = rest === 0 ? '' : `<button type="button" class="ak-more" data-more${locked ? ' disabled title="公开备用数据只读，连上后才能继续翻页" aria-description="公开备用数据只读，连上后才能继续翻页"' : paging ? ' disabled aria-busy="true" title="正在读下一页"' : ''}>${locked ? '连上后再看更多' : paging ? U.waitCell(U.waitWord, '正在读', true) : `再看 ${int(info.more ? STEP : Math.min(STEP, rest))} 轮`} <span aria-hidden="true">›</span></button>`;
    return `<section class="tp-panel ak-panel ak-recent">${head}<ol class="ak-runs">${rows.slice(0, limit).map(runRow).join('')}</ol>${btn}
      ${pageFailed || pageRetry ? `<p class="tp-small" role="status">${U.waitMissingHtml(pageRetry?.nextAt, '', true)}${pageFailed ? '，可以再点一次。' : ''}</p>` : ''}</section>`;
  }
  const catNext = () => { const c = catOf(state?.data); return c?.state?.next_at || c?.next_at || list(c?.upcoming)[0]?.at; };

  function repairDays(d) {
    if (id !== 'auto-repair') return '';
    const days = list(d.repair_days).slice(0, 7), now = today(), at = d.at || state.shownAt;
    const count = n => known(n) ? int(n) : '没记录';
    const split = days.some(day => known(day.repo_cleanup));
    const week = d.results_7d || {};
    const totals = known(week.repaired) && known(week.repo_cleanup) ? `修好故障 ${int(week.repaired)} 件，整理仓库 ${int(week.repo_cleanup)} 件。 ` : '';
    const working = n => n > 0 ? `<span class="ak-working">另有 ${int(n)} 件在修</span>` : '';
    const row = day => {
      const current = day.date === now;
      const date = current ? `今天 <span>截至 ${esc(U.cutoffStamp(at))}</span>` : esc(T.day(day.date));
      const incoming = known(day.opened) && known(day.reopened) ? day.opened + day.reopened : null;
      return `<tr${current ? ' class="is-today"' : ''}><th scope="row">${date}</th>
        <td>${count(day.waiting_before)}${working(day.working_before)}</td><td>${count(incoming)}</td>
        <td>${split ? `${count(day.repaired)} / ${count(day.repo_cleanup)}` : count(day.repaired)}</td><td>${count(day.closed_without_repair)}</td>
        <td>${count(day.waiting)}${working(day.working)}</td></tr>`;
    };
    const latest = days[0], reasons = latest?.waiting_by_reason;
    const labels = { queue: '排着等修', check: '等下次检查', disabled: '类别关着', owner: `等${you()}处理`, other: '其他' };
    const parts = Object.keys(labels).filter(k => reasons?.[k] > 0).map(k => `${labels[k]} ${int(reasons[k])} 件`);
    const waiting = parts.length ? `<p class="tp-small"><b>还在等的 ${int(latest.waiting)} 件</b>里，${parts.join('，')}。</p>` : '';
    const gaps = days.flatMap(day => list(day.balance_items).map(item => {
      const work = list(d.works).find(w => w.id === item.id);
      const title = F(work?.title, '修理事项') || `编号 ${esc(item.id)}`;
      return `<p class="tp-small">${esc(T.day(day.date))} 的${link(item.href, title)}，${item.delta > 0 ? '缺了去向' : '缺了来处'}（${int(Math.abs(item.delta))} 件）。</p>`;
    })).join('');
    const unknown = days.reduce((n, day) => n + (day.closed_by_reason?.unknown || 0), 0);
    const headings = ['哪天', '前一天留下', '新进', split ? '修好 / 整理' : '未分类', '没修就了结', '还在等'];
    return `<section class="tp-panel ak-days" id="repair-days">
      <div class="ak-panel__head"><span class="ak-ico" aria-hidden="true">≡</span><h2>近 7 天的修理</h2><small>${totals}按件算，往日统计到当天结束</small></div>
      ${days.length ? `<table class="tp-table"><thead><tr>${headings.map(text => `<th scope="col">${text}</th>`).join('')}</tr></thead>
        <tbody>${days.map(row).join('')}</tbody></table>
        <p class="tp-small">${split ? '“修好”只算故障，“整理”只算仓库整理。' : '旧记录没有把修好故障和整理仓库分开。'}“新进”包括了结后又来的事。“没修就了结”包括自己好了、只检查了仓库、判定不用修、转给${you()}或交给别的 AI 处理的事${unknown ? `，还有 ${int(unknown)} 件只知道已了结，原因不明` : ''}。</p>
        ${waiting}${gaps}`
        : `<p class="tp-small">${U.waitMissingHtml(state.nextAt, '', state.readFailed)}</p>`}</section>`;
  }

  // —— 接下来几次 ——
  function upcoming(d, c) {
    const rows = list(c.upcoming).filter(u => T.stamp(u.at) > Date.now());
    const next = c.state?.next_at || c.next_at;
    const schedule = F(c.schedule_text, '排期说明');
    const queued = d.repair_days?.[0]?.waiting_by_reason?.queue ?? d.counts?.queue;
    const queue = id === 'auto-repair' && known(queued) ? `<p class="ak-queue">现在排着等修的：<b>${int(queued)} 件</b></p>` : '';
    const body = mode(c) === 'off' ? '<p class="ak-up__none">关着，不用排时间。</p>'
      : mode(c) === 'paused' ? `<p class="ak-up__none">${esc(pausedText(c.setting?.until_at) || '暂停中')}</p>`
      : rows.length ? `${schedule ? `<p class="ak-up__how">${schedule}</p>` : ''}<ul class="ak-up">${rows.map((u, i) => `<li${i === 0 ? ' class="is-next"' : ''}><time>${esc(when(u.at))}</time><span>${P.keepDates(F(u.text, '要做什么'))}</span></li>`).join('')}</ul>`
      : `<p class="ak-up__none">${T.stamp(next) > Date.now() ? `下次 <time>${esc(when(next))}</time>。`
        : stalled(d) ? '派活程序这会儿没按时跑，下次几点暂时算不出；它恢复后会重新排。'
        : P.keepDates(F(c.state?.waiting_for ?? c.waiting_for, '在等什么') || schedule)}</p>`;
    return `<section class="tp-panel ak-panel"><div class="ak-panel__head"><span class="ak-ico" aria-hidden="true">◷</span><h2>接下来几次</h2></div>${body}${queue}</section>`;
  }

  // —— 这一类：做什么、谁来做、什么时候跑、各小类开关、各工程的《他要什么》、开关改动 ——
  function about(d, c) {
    // 关着的类：页头已经说了关着，“什么时候跑”写打开后几点跑，不再抄一遍页头那句
    const g = c.how_to || {};
    const [choice, modelAt] = reading('model', c.model && { host: c.host, model: c.model, effort: c.model_effort });
    const model = choice && [choice.model, choice.effort].filter(Boolean).map(esc).join(' · ');
    const [schedule, scheduleAt] = reading('schedule', F(c.schedule_text, '排期说明'));
    const miss = state?.offline ? esc(U.offlineCardText()) : U.waitMissingHtml(state?.nextAt, '', state?.readFailed);
    const rows = [['做什么', esc(g.purpose || g.short || '') || miss], ['谁来做', model ? model + P.readingNote(modelAt) + '（跟着模型清单走）' : miss],
      ['什么时候跑', mode(c) === 'off' && g.offWhen ? esc(g.offWhen) : schedule ? schedule + P.readingNote(scheduleAt) : miss]];
    if (['weekly-laptop', 'weekly-mcp'].includes(id) && g.off) rows.push(['关了会怎样', esc(g.off)]);
    const subs = list(c.subcategories);
    if (subs.length) rows.push(['各小类', `<div class="ak-subs">${subs.map(sub => {
      const m = mode(sub), off = state?.offline || !m;
      const reason = m === 'off' ? sub.setting.reason ?? list(d.types).find(t => t.id === sub.id && mode(t) === 'off')?.setting.reason : null;
      const why = typeof reason === 'string' && reason.trim() ? F(reason.trim(), '关闭原因和接手情况') : '';
      return `<span class="ak-sub" data-mode="${esc(m || '')}"><b>${F(sub.title, '小类')}${m ? ` · ${m === 'on' ? '开' : m === 'off' ? '关' : '暂停'}` : ''}</b>${off ? '' : `<button type="button" class="au-mini" data-toggle="${esc(sub.id)}" data-mode="${esc(m)}"${waitingOn(sub.id)}${ownerOnly('开关自动修理小类')}>${m === 'on' ? '关掉' : '打开'}</button>`}${why ? `<small>${why}</small>` : ''}</span>`;
    }).join('')}</div>`]);
    if (id === 'translator' && list(c.projects).length) rows.push(['各工程', `<ul class="ak-list">${list(c.projects).map(p => `<li>${F(p.name, '工程')}：${[
      p.version === 0 ? '还没有发过第一版' : known(p.version) ? `第 ${int(p.version)} 版` : '',
      p.version !== 0 && esc([when(p.published_at) && `${when(p.published_at)} 更新`, when(p.checked_at) && `${when(p.checked_at)} 查过没有新的`].filter(Boolean).join('，')),
      p.version !== 0 && known(p.uncertain_count) && (p.uncertain_count ? `${int(p.uncertain_count)} 条拿不准` : '没有拿不准的'),
    ].filter(Boolean).join(' · ')}</li>`).join('')}</ul>`]);
    if (list(c.weekly_runs).length) rows.push(['每周一行', `<ul class="ak-list">${list(c.weekly_runs).map(w => {
      const sep = /[。！？；]$/u.test(U.fieldText(w.summary, viewer).trim()) ? ' ' : ' · ';
      return `<li>${esc(T.day(w.scheduled_at))} · ${F(w.summary, '这周结论')}${known(w.elapsed_seconds) ? sep + esc(R.elapsedTime(w.elapsed_seconds)) : ''}</li>`;
    }).join('')}</ul>`]);
    if (list(c.setting_log).length) rows.push(['开关改动', `<ul class="ak-list">${list(c.setting_log).map(r => `<li>${esc(when(r.at))} · ${F(r.text, '改了什么')}</li>`).join('')}</ul>`]);
    return `<section class="tp-panel ak-panel"><div class="ak-panel__head"><span class="ak-ico" aria-hidden="true">◈</span><h2>这一类</h2></div>
      <dl class="ak-about">${rows.map(([k, v]) => `<div${k === '各小类' ? ' class="is-wide"' : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>`;
  }

  // —— 开关和暂停：照自动任务页那份就地写一份一样的 ——
  const ownerOnly = action => viewer === 'owner' ? '' : ` data-need-trusted="${esc(action)}"`;
  const isoOf = v => typeof v === 'number' ? new Date(v * 1000).toISOString() : v;
  const rowOf = (x, data = state?.data) => list(data?.categories).flatMap(c => [c, ...list(c.subcategories)]).find(row => row.id === x);
  const waitingOn = x => notices.waiting(x) ? ' aria-busy="true"' : '';
  function switchCell(c) {
    const [setting, old] = reading('setting', mode(c) && c.setting);
    const m = setting?.mode, paused = esc(pausedText(setting?.until_at) || '暂停中');
    const text = m === 'on' ? '开着' : m === 'off' ? '关着' : m === 'paused' ? paused : '';
    if (state?.offline || !m || old) return text ? `<span class="au-state" data-mode="${esc(m)}">${text}${P.readingNote(old)}</span>` : '';
    return `<button type="button" class="au-switch" role="switch" aria-checked="${m === 'on'}" data-toggle="${esc(c.id)}" data-mode="${esc(m)}"${waitingOn(c.id)}${ownerOnly('开关自动任务')} aria-label="${esc(U.fieldText(cn(c.title), viewer))} · ${text}"><i></i><span>${m === 'on' ? '开' : '关'}</span></button>
      <button type="button" class="au-pausebtn" data-pause="${esc(c.id)}"${ownerOnly('暂停自动任务')}>${m === 'paused' ? paused : '暂停到…'}</button>`;
  }
  async function save(x, value) {
    if (busy) return null;
    busy = true;
    try { return await Live.automationSetting({ operation: 'type-mode', id: x, value }); } finally { busy = false; }
  }
  function failText(reply) {
    if (reply?.error === 'cockpit_owner_required') return '没存上：这台设备还没配对成本人设备';
    if (!reply || reply.status === 'unknown') return '还没确认存上';
    if (typeof reply?.message === 'string' && /[一-鿿]/.test(reply.message)) return `没存上：${reply.message}`;
    return '没存上：电脑没写进去，再点一次';
  }
  const asSetting = cur => ({ ...cur, ...(typeof cur.until_at === 'number' ? { until_at: isoOf(cur.until_at) } : {}) });
  // 回包到了才动开关：存上了照回包里的 current 滑过去，滑完再整块重画；没存上的留在原档写原因
  async function saved(x, reply, want) {
    const update = notices.finish(reply.status === 'saved' ? 'ok' : 'fail',
      reply.error === 'cockpit_owner_required' ? '' : reply.status === 'saved' ? '已保存'
        : reply.status === 'retired' ? reply.message || '已撤' : failText(reply));
    const row = rowOf(x);
    if (row && reply.current && typeof reply.current === 'object') row.setting = { ...row.setting, ...asSetting(reply.current) };
    const el = page.root.querySelector(`.au-switch[data-toggle="${CSS.escape(x)}"]`), m = row && mode(row);
    if (el && m && el.dataset.mode !== m) {
      el.dataset.mode = m; el.setAttribute('aria-checked', String(m === 'on')); el.removeAttribute('aria-busy');
      el.querySelector('span').textContent = m === 'on' ? '开' : '关';
      await new Promise(r => setTimeout(r, 320));
    }
    draw();
    Live.get('automation', {}).then(read => {
      if (reply.status === 'unknown' && want && read.data && read.meta.status >= 200 && read.meta.status < 400) {
        P.settingReadback(update, rowOf(x, read.data)?.setting, want, when);
      }
    });
  }
  const dialog = document.getElementById('au-pause'), form = dialog.querySelector('form');
  dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'], pad = n => String(n).padStart(2, '0');
  function fillWhen(untilAt) {
    const until = T.stamp(untilIso(untilAt)), now = new Date(Date.now() + 8 * 3600000), from = until > Date.now() ? new Date(until + 8 * 3600000) : new Date(now.getTime() + 3600000);
    if (!(until > Date.now())) from.setUTCMinutes(0, 0, 0);
    const days = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + i)));
    const key = x => `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
    if (key(from) > key(days.at(-1))) days.push(from);
    form.elements.day.innerHTML = days.map((x, i) => `<option value="${key(x)}">${x.getUTCMonth() + 1}月${x.getUTCDate()}日 周${WEEK[x.getUTCDay()]}${['（今天）', '（明天）', '（后天）'][i] || ''}</option>`).join('');
    form.elements.hour.innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${pad(h)}">${pad(h)} 点</option>`).join('');
    const minute = from.getUTCMinutes();
    const choices = [...new Set([...Array.from({ length: 12 }, (_, m) => m * 5), minute])].sort((a, b) => a - b);
    form.elements.minute.innerHTML = choices.map(m => `<option value="${pad(m)}">${pad(m)} 分</option>`).join('');
    form.elements.day.value = key(from); form.elements.hour.value = pad(from.getUTCHours()); form.elements.minute.value = pad(minute);
    form.dataset.originalUntil = until > Date.now() ? untilIso(untilAt) : '';
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!pausing || busy) return;
    const x = pausing, result = form.querySelector('[data-result]');
    const selected = `${form.elements.day.value}T${form.elements.hour.value}:${form.elements.minute.value}:00+08:00`;
    const original = form.dataset.originalUntil;
    const until = Math.floor(Date.parse(original) / 60000) === Date.parse(selected) / 60000 ? original : selected;
    if (!(Date.parse(until) > Date.now())) { result.textContent = '要选比现在晚的时间'; return; }
    dialog.close();
    notices.start(x);
    draw();
    const reply = await save(x, { mode: 'paused', until_at: until });
    if (!reply) return;
    failedPause = reply.status === 'saved' || reply.error === 'cockpit_owner_required' ? null : { id: x, until };
    saved(x, reply, { mode: 'paused', until });
  });

  // —— 画 ——
  let queued = 0;
  const schedule = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };
  P.onWideChange(schedule);   // 页面宽跨过 1920 照新宽度重切字（presentation.js onWideChange）
  function draw() {
    const d = state?.data;
    if (T.viewerOf(state) !== viewer || state?.meta?.publicationRevoked) readings.clear();
    viewer = T.viewerOf(state);
    const c = catOf(d);
    if (!c) {
      if (R.hasRoster(d)) { location.replace(T.path('/live/automation/')); return; }
      const phase = state?.phase;
      const note = !d && P.retrying(state) ? U.waitLine(U.againWord, '', state?.nextAt) : phase === 'slow' ? U.waitLine(U.waitWord, '这一类自动任务')
        : phase === 'idle' || phase === 'wait' ? U.waitLine() : '';
      T.paint(page.root, note ? `<p class="tp-placeholder" role="status">${note}</p>` : T.placeholder(state, '这一类自动任务'));
      page.tick.set([], { off: true, state });
      return;
    }
    document.title = `${U.fieldText(cn(c.title), viewer)} · 自动任务 · 实况`;
    const info = allRuns(), old = P.staleAt(state);
    paint(page.root, `<nav class="ak-crumb" aria-label="当前位置"><a href="/live/">实况</a><a href="/live/automation/">自动任务</a><strong aria-current="page">${F(cn(c.title), '类别')}</strong></nav>
      ${T.stateNote(state)}${fallbackNote(d, c)}${when(old) ? `<p class="tp-note" data-tone="off">${esc(when(old))} 的数。</p>` : ''}${hero(d, c, info.rows)}${stats(c)}${repairDays(d)}
      <div class="ak-grid">${recent(info.rows, info)}<div class="ak-side">${upcoming(d, c)}${about(d, c)}</div></div>`);
    const news = R.ticker(d, info.rows, viewer);
    page.tick.set(news, { off: state.offline, state });
  }

  // 再往后翻一页：第一页没摆完先摆，摆完了才去读下一页
  // 首条仍是同一轮时，后面的结果也可能已换。新旧请求按这次首段区分。
  const runPageKey = st => st?.data?.items;
  const readOnly = s => s?.offline || s?.meta?.source === 'fallback';
  const canPage = () => !readOnly(state) && !readOnly(runs);
  async function loadMore() {
    const info = allRuns();
    if (!canPage()) { shown = Math.max(shown, Math.min(shown + STEP, info.rows.length)); draw(); return; }
    if (shown + STEP <= info.rows.length || !info.more) { shown += STEP; draw(); return; }
    const next = cursor !== undefined ? cursor : runs?.data?.next;
    if (next == null || paging) return;
    const first = runPageKey(runs);
    paging = true; pageFailed = false; pageRetry = null; draw();
    const s = await Live.get('automation/runs', { category: id, cursor: next }).catch(() => null);
    paging = false;
    if (!canPage() || first !== runPageKey(runs)) { draw(); return; }
    if (!s?.readFailed && !s?.meta?.readFailed && s?.meta?.status >= 200 && s.meta.status < 400 &&
        Array.isArray(s.data?.items) && s.data.next !== next && U.listAudience(s.meta) === U.listAudience(runs?.meta) && (T.viewerOf(runs) === 'public' || s.meta.at === runs.meta.at)) {
      more.push(...s.data.items); cursor = s.data.next ?? null; shown += STEP;
    } else if (P.retrying(s) && s.again) {
      pageRetry = s;
      s.again.then(() => { if (pageRetry === s) loadMore(); });
    } else pageFailed = true;
    draw();
  }
  async function refreshRuns(st) {
    const same = U.listAudience(st.meta) === U.listAudience(runs?.meta) && !st.publicPaused && !st.meta.withdrawn && !st.meta.publicationRevoked;
    if (!runs?.data && st.data && resume?.viewer === T.viewerOf(st)) shown = resume.shown;
    if (same && !readOnly(st) && pendingRuns && (pendingRuns.data === st.data || st.data === runs?.data && !st.refreshParts)) return;
    pendingRuns = null;
    if (!same || runPageKey(st) !== runPageKey(runs) || T.viewerOf(st) === 'public' && st.refreshParts) {
      if (!readOnly(st) && !readOnly(state) && st.data?.next && st.data.items?.length < shown) {
        const request = pendingRuns = { data: st.data };
        const current = () => pendingRuns === request && !readOnly(state);
        if (!same || !runs?.data) { runs = st; more = []; cursor = undefined; schedule(); }
        const all = await U.refillList(st, () => shown, cursor => Live.get('automation/runs', { category: id, cursor }), current);
        if (!current()) return;
        // 失败也释放本次占位。保留已展开的旧批，下次即使是同一对象的 304 也会再补。
        pendingRuns = null;
        if (!all) { pageFailed = true; schedule(); return; }
        more = all.items.slice(st.data.items.length); cursor = all.next ?? null;
      } else { more = []; cursor = undefined; }
      pageFailed = false; pageRetry = null;
    }
    runs = st; schedule();
  }

  let watchingRuns = false;
  const page = T.boot({ resource: 'automation', back: '/live/automation/',
    ask: () => `请看实况自动任务里“${catOf(state?.data)?.how_to?.title || id}”这一类：最近几轮做成了什么、现在怎样、要不要我出面。先用大白话说，别动手。`,
    onState(next) {
      state = next;
      if (readOnly(next)) pendingRuns = null;
      if (!watchingRuns && catOf(next.data)) {
        watchingRuns = true;
        Live.watch('automation/runs', { category: id }, { phase: refreshRuns });
      }
      schedule();
    } });
  if (id === 'translator') queueMicrotask(() => Live.watch('automation/runs', { category: id, status: 'running' }, { phase(st) { runningRuns = st; schedule(); } }));
  const excerptText = R.watchDates(schedule, { excerpt: id === 'excerpt' });
  page.root.addEventListener('click', async e => {
    const toggle = e.target.closest('[data-toggle]'), pause = e.target.closest('[data-pause]'), login = e.target.closest('[data-copy-login]');
    if (login) { copyCommand(login); return; }
    if (e.target.closest('[data-more]')) { T.keep(page.root, '[data-more]', () => {}); loadMore(); return; }
    if (toggle) {
      const x = toggle.dataset.toggle, next = toggle.dataset.mode === 'on' ? 'off' : 'on';
      if (busy) return;
      notices.start(x);
      T.keep(page.root, `[data-toggle="${CSS.escape(x)}"]`, draw);
      saved(x, await save(x, { mode: next }) || { status: 'unknown' }, { mode: next });
      return;
    }
    if (pause) {
      if (busy) return;
      notices.clear();
      busy = true;
      const access = await Live.automationSetting({ operation: 'access' });
      busy = false;
      if (access.status === 'unknown') { notices.finish('fail', '电脑没回话，再点一次'); return; }
      if (access.status !== 'pass') { saved(pause.dataset.pause, access); return; }
      pausing = pause.dataset.pause;
      fillWhen(failedPause?.id === pausing ? failedPause.until : rowOf(pausing)?.setting?.until_at);
      form.querySelector('[data-result]').textContent = '';
      dialog.showModal();
    }
  });
})();
