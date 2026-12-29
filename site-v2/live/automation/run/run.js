// 实况 · 自动任务 · 一轮的页，照“一轮的页-v1”（本人 11-26 AUTOPAGES1126 选 A）：标题一句结局、一排小标签、三格、
// “这一轮的对话”摆成聊天记录（派活程序、AI、帮手一条条说），右栏这一轮在办、这一类、上一轮和下一轮。
// 对话和顶层对话页读同一份 chats/{id}、用同一份显示逻辑（_lib/live-chat-view.js），内容一样全，只是摆法不同（本人 11-26：机制共通，不能砍）。
// 网址 /live/automation/run/?type=<类>&run=<轮号>。读 automation/runs/<类>/<轮号>（这一轮），
// 另读这一类的列表找上一轮、下一轮和接着做的那一轮，读 automation 拿快讯条和类名。取数转换在 ../runs.js。
(() => {
  'use strict';
  const T = window.LiveTape, U = window.LiveUI, Live = window.Live, R = window.AutomationRuns, P = window.AutomationPresentation, { esc } = U;
  const { list, known, int, link, when } = T;
  const params = new URLSearchParams(location.search);
  // 已撤类别的旧轮仍可点开。
  const category = R.isCategoryId(params.get('type')) ? params.get('type') : '', id = params.get('run') || '';
  // 已撤的类在自动任务页上没有“怎么干”那一节和它的提示词，指向那两处的链接不出
  const retired = category === R.RETIRED;
  // 从自动任务页点进来的，返回回进来时那个网址，三家、状态这些筛选原样留着（验收 11-24 06:40）；
  // 那一页没筛这一类时，返回链接写“自动任务”，不写这一类的名字
  const source = (() => {
    // 同标签页优先用上一条历史，保留来源页筛选、锚点和原来的滚动位置。
    const nav = window.navigation, index = nav?.currentEntry?.index;
    const previous = index > 0 ? nav.entries()[index - 1]?.url : null;
    try {
      const u = new URL(previous || document.referrer);
      return u.origin === location.origin && ['/live/automation/', '/live/automation/work/', '/live/automation/run/'].includes(u.pathname)
        && u.href !== location.href ? u : null;
    } catch { return null; }
  })();
  const back = source ? source.pathname + source.search + source.hash : T.path('/live/automation/', retired ? {} : { category });
  const listLabel = source?.pathname === '/live/automation/run/' ? '返回来源轮次'
    : source?.pathname === '/live/automation/work/' ? '返回事项'
    : retired || source && source.searchParams.get('category') !== category ? '自动任务' : '';
  let state, viewer = 'public', board = null, siblings = null, others = null, fromReferrer = false;
  // 访客版称呼：画之前把指本人的“你”换成“本人”（runs.js 的 asOwner；私事线 11-26）
  const paint = (root, html) => {
    T.paint(root, R.asOwner(html, viewer), () => U.fitNativeFolds(root));
  };
  const F = (v, name) => T.field(v, viewer, name);
  // 两处字一样不一样：去掉首尾空白、多余空格和句末句号再比（相邻或上下级的两处字一样只显示一次，主控 11-26 10:02）
  const said = v => U.fieldText(v ?? '', viewer).trim().replace(/\s+/g, ' ').replace(/[。.]$/, '');
  const sameText = (a, b) => !!said(a) && said(a) === said(b);
  const you = () => T.you(viewer);
  const name = () => R.catName(category, viewer, list(board?.data?.categories).find(c => c.id === category)?.title);

  // —— 页头：大标题写这轮的结果，下面一排标签 ——
  // 不是今天的写上星期几（按北京日期，图上“11-25 周三 06:42–07:01”）
  const week = at => { const t = T.stamp(at); return t == null ? '' : `周${'日一二三四五六'[new Date(t + 8 * 3600000).getUTCDay()]}`; };
  const whenDay = at => T.dayKey(at) === T.dayKey(new Date().toISOString()) ? T.clock(at) : `${T.day(at)} ${week(at)} ${T.clock(at)}`;
  const clockRange = r => {
    const a = r.queuedAt || r.startedAt, b = r.finishedAt;
    if (!T.stamp(a)) return '';
    if (T.stamp(b)) return `${whenDay(a)}–${T.dayKey(a) === T.dayKey(b) ? T.clock(b) : whenDay(b)}`;
    // 程序退出后发现失败的时刻可以写在页头，实际退出时刻仍然未知。
    if (translatorProgram(r) && r.status === 'incomplete' && r.outcome === 'failed' && r.receipt.available
        && T.stamp(r.lastAt) > T.stamp(r.startedAt || a)) return `${whenDay(a)} 排上 · ${clockOf(r, r.lastAt)} 确认没做成`;
    // 不是正在跑、又没有结束时刻和用时（没有收尾回执）：照实写没记到结束，不写用时
    return r.status !== 'running' && r.minutes == null ? `${whenDay(a)} 排上 · 没记到结束` : `${whenDay(a)} 排上`;
  };
  const { keepWords } = window.AutomationPresentation;
  const translatorProgram = r => category === 'translator' && r.who?.program;
  const programCopy = (r, html) => translatorProgram(r) ? html.replace(/这一轮(?=没做成|做成了)/gu, '那次') : html;
  // 标题后面的签不单独掉到下一行：和标题最后两个字（或最后那个日期时刻）连在一起换行
  const withTag = (html, tag) => !tag ? html : /<span class="live-unit">[^<]*<\/span>$/.test(html) ? html.replace(/(<span class="live-unit">[^<]*<\/span>)$/, `<span class="ar-tail">$1${tag}</span>`)
    : /(?:&[#\w]+;|[^<>&\s]){1,2}$/.test(html) ? html.replace(/((?:&[#\w]+;|[^<>&\s]){1,2})$/, `<span class="ar-tail">$1${tag}</span>`) : html + tag;
  const nth = r => known(r.subject?.round) && r.subject.round > 0 ? r.subject.round : null;
  // 回执里“这次带入：……读到……”那串明细（receipt.scan）不进大标题和结论，挪到对话卡头（主控 11-26）
  const SCAN = /这次带入[:：][\s\S]*$/;
  const scanOf = r => plainOf(r.receipt?.scan) || (plainOf(r.summary).match(SCAN)?.[0] ?? '');
  const withoutScan = (html, r) => {
    const s = esc(scanOf(r)), cut = s && html.includes(s) ? html.replace(s, '') : html.replace(SCAN, '');
    return cut.replace(/[，,；;、\s]+$/, '').trim();
  };
  // 大标题只留第一句；后面的话照旧在派活程序“收到结论”里，不丢。引号、括号里的句号不算（“给「……通知。」补了进展”）；带访客标记（HTML）的整段不切
  const firstSentence = html => {
    if (/</.test(html)) return html;
    let depth = 0;
    for (let i = 0; i < html.length - 1; i++) {
      const ch = html[i];
      if ('「『“（('.includes(ch)) depth++;
      else if ('」』”）)'.includes(ch)) depth = Math.max(0, depth - 1);
      else if (!depth && '。！？'.includes(ch)) return html.slice(0, ch === '。' ? i : i + 1);
    }
    return html.replace(/。$/, '');
  };
  // 后台的 headline 是一句结局时拿来当大标题；现在后台给的还是“名字 · summary”，和长标题一样，就退回长标题（主控 11-26 02:30）
  function ownHeadline(r) {
    const h = plainOf(r.headline), s = plainOf(r.summary);
    if (!h) return '';
    const names = [r.subject ? plainOf(r.subject.title) : '', plainOf(name()), Object.hasOwn(R.NAMES, category) ? R.NAMES[category] : ''].filter(Boolean);
    if (names.some(n => h === n || h.startsWith(`${n} · `)) || (s && norm(h).endsWith(norm(s)))) return '';
    return programCopy(r, F(r.headline, '这一轮的结局'));
  }
  function title(r) {
    if (r.excerptFallback) return '没写成摘要';
    const own = ownHeadline(r);
    if (own) return own;
    // 第几轮只用后台给的 subject.round；没给就不写（和列表对得上，验收 11-24 07:15）
    // 这件活的名字写在前半，后台 summary 里又带着它的就去掉，同一句不写两遍（前端 QA 11-25）
    const thing = r.subject ? F(r.subject.title, '这件活') : '';
    const lead = r.subject ? `${thing}${nth(r) ? ` · 第 ${int(nth(r))} 轮` : ''}` : '';
    // 暂缓的轮次标题一律短（“这件活 · 第 N 轮 · 暂时不修”），说明写在“这一轮做成了什么”（主控 11-25）；没有这件活的名字时用这一类的名字打头
    const note = F(r.receipt.closingNote, '结局');
    const failure = note ? F(r.reason || r.stop?.text, '原因') || note : `没做成：${F(r.reason, '原因') || '原因没记下'}`;
    const tail = r.deferred ? (lead ? '暂时不修' : `${esc(name())} · 暂时不修`) : r.away ? F(r.reason || r.summary, '结局') || '笔记本这周没连上' : r.status === 'incomplete' ? failure : r.status === 'running' ? (r.subject ? '' : F(r.summary, '这一轮') || '正在跑')
      : firstSentence(withoutScan(R.withoutSubject(F(r.summary, '这一轮做了什么'), thing), r)) || '跑完了';
    // 暂缓、没做成的后半自己带着“暂时不修：”“没做成：”，前后用“ · ”接，免得一句里两个冒号（主控 11-25）
    return lead && tail ? `${lead}${r.deferred || r.status === 'incomplete' ? ' · ' : '：'}${tail}` : lead || tail;
  }
  // 标题后半写的是哪一个字段，访客那边换了说法（或看不到）就在标题后挂全站同一个签；暂缓、在跑又有这件活名字的后半不取后台字段，不挂。
  // 后台的 headline 自成一句、拿来当了大标题时，看 headline 那个键
  // 标题只留第一句时，标明换了说法的是整段摘要。
  function titleTag(r, shown) {
    const wholeTag = U.visitorLabel(r, '$', '这一轮自动任务', viewer);
    if (r.excerptFallback) return wholeTag;
    const key = ownHeadline(r) ? 'headline' : r.deferred ? '' : r.status === 'incomplete' ? 'reason' : r.status === 'running' && r.subject ? '' : 'summary';
    let firstOnly = false;
    if (key === 'summary') {
      const whole = withoutScan(R.withoutSubject(F(r.summary, '这一轮做了什么'), r.subject ? F(r.subject.title, '这件活') : ''), r);
      firstOnly = whole && firstSentence(whole) !== whole.replace(/。$/, '');
    }
    return wholeTag + (key ? P.resultTag(r, key, viewer, shown, '这一轮的标题', firstOnly) : '');
  }
  const longerThanChat = (r, d) => {
    const span = R.minutesBetween(d?.turn_started_at, r.finishedAt);
    return span != null && r.workedMinutes != null && r.workedMinutes - span >= 1;
  };
  function tags(r) {
    const d = chat?.data || r.conversation.meta;
    const elapsed = r.status === 'running' && R.runningTime(r, state);
    const whole = R.minutesBetween(r.queuedAt || r.startedAt, r.finishedAt);
    // 派活先启动、随后 AI 对话才开始时，不能把含派活启动的时长写成对话处理时间。
    const runSpan = R.minutesBetween(r.startedAt, r.finishedAt);
    const workLabel = r.recordedOnly ? '后台记录用时 ' : !longerThanChat(r, d) ? 'AI 实际 ' : T.dec(runSpan) === T.dec(r.workedMinutes)
      ? `任务运行 ${T.when(r.startedAt)} 起，` : '后台记录用时 ';
    const time = [clockRange(r), whole != null && `${translatorProgram(r) ? '用时' : '整轮'} ${R.elapsedTime(whole * 60, true)}`,
      elapsed && `已跑 ${elapsed}`,
      r.missingTime ? 'AI 用时没记到' : r.status !== 'running' && !r.who?.program && r.workedTime && `${workLabel}${r.workedTime}`].filter(Boolean).join(' · ');
    // 型号点了到智能体页看这一家干了多少（和自动任务页“用谁”那一列同一个去处）；程序自己办的、认不出哪一家的照原样写字
    const worker = { model: U.fieldText(d?.model, viewer), host: d?.software, effort: d?.effort };
    const model = !r.who?.program && !r.who?.short && worker.model ? R.whoOf(worker).short : r.who?.text;
    const family = !r.who?.program && R.agentsPath(r.family || R.familyOf(worker), true);
    const who = !model ? '' : family ? link(family, `${esc(model)} ›`) : esc(model);
    return [esc(name()), r.repairResult, F(r.trigger, '为什么开这一轮'), who, r.status === 'running' ? '<b class="ar-live">正在跑</b>' : '', time].filter(Boolean)
      .map(t => `<span class="ar-tag"><span>${keepWords(t)}</span></span>`).join('');
  }


  // 另一轮（接着做的、被接着做的、上一轮、下一轮）：先看这一类的列表里有没有
  const other = rid => siblings?.rows.find(x => x.id === rid);
  const runTime = r => T.stamp(r.queuedAt || r.startedAt || r.finishedAt);
  const ordered = () => (siblings?.rows || []).filter(r => runTime(r) != null)
    .sort((a, b) => runTime(a) - runTime(b) || a.id.localeCompare(b.id));
  function neighbours(r, d) {
    const rows = ordered(), at = rows.findIndex(x => x.id === r.id);
    const prev = r.prev || rows[at - 1]?.id, next = r.next || (at >= 0 && rows[at + 1]?.id);
    // 名字可能相同或改写过。只认同一事项编号或后台明确给出的续办关系。
    const subject = d.subject?.id;
    const same = subject && at >= 0 ? rows.filter(x => siblings.subjects.get(x.id) === subject) : [];
    const pos = same.findIndex(x => x.id === r.id);
    return { prev, next, before: r.resumes || same[pos - 1]?.id, after: r.resumedBy || (pos >= 0 && same[pos + 1]?.id) };
  }
  const plainOf = v => U.fieldText(v, viewer).replace(/\s+/g, ' ').trim();
  const loose = s => String(s || '').replace(/[\s，,。．.；;、：:！!？?「」『』“”"（）()·]/g, '');

  // —— 标题前的状态色点：正在跑绿点一闪一闪，跑完绿，暂缓灰，没做成红 ——
  const toneOf = r => r.status === 'running' ? 'live' : r.deferred || r.away ? 'off' : r.status === 'incomplete' ? 'bad' : r.status === 'completed' ? 'ok' : 'off';

  // —— 三格：发生了什么、有什么影响、接下来。后台给的 three；“发生了什么”还等于后台标题那句（还没拆出单独一句）时先不画，
  // “没有记下……”这种空话不画，缺哪格就不画那格（单子第 4 条）——
  function three(r) {
    const after = r.neighbours.after, next = after && other(after);
    const t = r.three || {}, head = plainOf(r.headline), shown = loose(title(r).replace(/<[^>]+>/g, ''));
    const cells = [['发生了什么', t.happened, 'happened'], ['有什么影响', t.impact, 'impact'], ['接下来', after || t.next, 'next']].filter(([key, v]) => {
      if (v == null || v === '') return false;
      const words = plainOf(v);
      if (typeof v === 'string' && /^没有记下/.test(words)) return false;
      // 大标题退回长标题时，标题就是 summary 的第一句；后台的“发生了什么”是同一句（只差标点）就不再写一遍
      return !(key === '发生了什么' && ((head && loose(words) === loose(head)) || (shown && loose(words) === shown)));
      // 访客那边这一格换了说法的（visitor_labels 的 three.happened、three.impact、three.next），这一格末尾挂全站同一个签，规则同标题、成品
    }).map(([h, v, key]) => {
      if (key === 'next' && after) {
        const start = next?.startedAt || next?.queuedAt;
        return [h, link(R.runPath(category, after), `同件下一轮${T.stamp(start) ? ' · ' + esc(when(start)) : ''} ›`), ''];
      }
      const html = F(v, h);
      return [h, html, P.resultTag(r, `three.${key}`, viewer, html, `“${h}”这一格`)];
    }).filter(([, html]) => html.trim());   // 画出来是空的（本人版里没给原字的占位）不画
    return cells.length ? `<div class="ar-three" style="--cells:${cells.length}">${cells.map(([h, html, tag]) => `<section class="tp-panel ar-cell"><h2>${h}</h2><p>${withTag(html, tag)}</p></section>`).join('')}</div>` : '';
  }

  // —— 这一轮做成了什么：做出来的东西、回执里记下的、告诉本人的；有东西时才放（单子：原来那块的内容不能丢）——
  // 提交在 GitHub 上：两版同一颗“看提交 ›”，后面都挂“访客打不开”（全站“访客看不到”那个签的样子，点开写为什么）；访客点了由全站共用的可信设备说明框
  // （trust-modal.js，data-need-trusted）拦下、不跳走（本人 11-26 12:2x 改选 2；原来 04:24 选的是访客版不给链接）。
  // 两版说的理由一样：只有本人的可信设备能打开（有的提交在公开仓库里，GitHub 上本来打得开，所以不拿“仓库私有”当理由）
  const CANT_OPEN = { owner: '访客看得到“看提交”，点了打不开：只有本人的可信设备能打开。', public: '访客打不开这次提交：只有本人的可信设备能打开。' };
  const cantOpenTag = () => U.visitorHiddenTag('这次提交的链接', '', 'owner').replace('title="访客看不到 ·', 'title="访客打不开 ·')
    .replace(/data-trust-explanation="[^"]*"/, `data-trust-explanation="${esc(CANT_OPEN[viewer === 'owner' ? 'owner' : 'public'])}"`)
    .replace('<span class="live-mark__label">访客看不到</span>', '<span class="live-mark__label">访客打不开</span>');
  // 巡检回执只在本人版提供。用检查对象和原证据，恢复、清理和遗留各自列明。
  function patrolReceipt(receipt) {
    if (viewer !== 'owner') return '';
    const names = { network: '网络', private_repo: '私有仓库', codex_cli: 'Codex 命令行',
      offline_password_center: '离线密码中心', local_backup: '本地备份', remote_control: '远程控制' };
    const states = { pass: '通过', fail: '未通过', failed: '未通过', not_verified: '没有核实', skipped: '跳过' };
    const checks = Object.entries(receipt.checks || {}).map(([key, item]) => {
      const result = states[item.status] || item.status;
      const facts = [item.evidence, item.current_version && `当前版本 ${item.current_version}`,
        item.stable_target && `目标稳定版 ${item.stable_target}`, item.upgrade, item.desktop];
      return [names[key] || key, result, facts.filter(Boolean).join('。').replace(/([。！？])。/gu, '$1')].filter(Boolean).join(' · ');
    });
    const group = (title, rows) => {
      const lines = rows.filter(Boolean).map(line => `<li>${keepWords(esc(line))}</li>`).join('');
      return lines ? `<p class="ar-sub">${title}${U.visitorHiddenTag(title, '', viewer)}</p><ul class="ar-recorded">${lines}</ul>` : '';
    };
    return group('逐项检查', checks) + group('已恢复', list(receipt.recovered).map(item => item.evidence)) +
      group('清理情况', [receipt.cleanup]) +
      group('还要跟进', list(receipt.following).map(item => [item.title, item.next_step].filter(Boolean).join(' · ')));
  }
  function made(r) {
    const receipt = r.receipt || {};
    const patrol = patrolReceipt(receipt);
    // 本人版什么都给全：后台给本人的也只是“仅本人可见……”这类占位话（后台缺数）时，这一行照样在，写清后台没给原文，
    // 不悄悄少一行、不让本人看到的比访客少（私事线 11-26 04:43）。访客版照后台给的字
    const noOriginal = x => viewer === 'owner' && /^仅本人可见/.test(plainOf(x?.title ?? x?.text ?? x));
    // 回执里记下的这一条和上面做成的某一件是同一件的，不再列一遍；全都一样，“回执里记下的”整块不出。
    // 同一件看指向：后台标的成品号（receipt.recorded[].output_id = 同一回包里 outputs[].id，访客版是换过的那个号）、同一张卡（站内地址）、同一份文件（本机路径），
    // 有指向就只看指向（两版标题可能换了说法、对不上）；三样都没有时才退回比标题字。本人版访客版同一个判定（主控 11-26 11:02、11:2x，后台第 18 轮定的字段名）
    const pointsTo = x => [x?.output_id != null && x.output_id !== '' && `id:${x.output_id}`, T.path(x?.href) && `href:${T.path(x.href)}`, typeof x?.local_path === 'string' && x.local_path && `file:${x.local_path}`].filter(Boolean);
    const recorded = list(receipt.recorded);
    const sameThing = (o, x) => {
      const keys = pointsTo(x), output = pointsTo({ output_id: o.id, href: o.href, local_path: o.file });
      return keys.length ? keys.some(k => output.includes(k)) : sameText(o.title, x?.title ?? x?.text ?? x);
    };
    const mine = recorded.filter(x => !r.outputs.some(o => sameThing(o, x)));
    if (!r.outputs.length && !(r.outputCount > 0) && !mine.length && !receipt.told && !receipt.href && !patrol) return '';
    // 名字访客那边换了说法的（outputs[].visitor_labels.title），名字后挂全站同一个签；链接访客那边没有的（outputs[].visitor_labels.href = hidden），本人版链接后挂“访客看不到”（主控 11-26 11:02，等后台给）；
    // 成品自己没有地址、这一轮又有业务回执的链接（下面“打开业务回执 ›”或右栏“这件修理的全部几轮 ›”）时，右边不写“没有能打开的地址”，空着
    const rows = r.outputs.map((o, i) => {
      const matching = recorded.filter(x => sameThing(o, x));
      const href = o.href || (o.labels?.href !== 'hidden' || viewer === 'owner' ? matching.map(x => T.path(x?.href)).find(Boolean) : '');
      const file = o.kind === 'document' && viewer === 'owner' && (o.file || matching.find(x => typeof x?.local_path === 'string')?.local_path);
      const fileName = file && file.split(/[\\/]/).filter(Boolean).at(-1);
      const title = F(o.title, '做成的东西'), titlePrivate = title.includes('data-trust-view');
      return `<li><span class="ar-num">${i + 1}</span><p><b>${title || esc(o.where)}</b>${o.title && !titlePrivate ? U.visitorLabel({ visitor_labels: o.labels }, ['$', 'title'], '这件成品的名称', viewer) : ''}${o.action || o.where ? ` <span class="ar-arrow">→</span> ${esc(o.action)}${o.where && o.title ? esc(o.where) : ''}${R.versionTail(o, viewer)}` : ''}</p>
      ${href || o.github ? `<span class="ar-out-go"><a class="tp-link" href="${esc(href || o.githubHref)}"${o.github && viewer !== 'owner' ? ' data-need-trusted="看提交"' : ''}>${esc(o.go)} ›</a>${o.github ? cantOpenTag() : U.visitorLabel({ visitor_labels: o.labels }, 'href', '这件东西的链接', viewer)}</span>`
        : `<span class="tp-small">${fileName ? esc(fileName) : o.kind === 'commit' ? '还没发布，没有能打开的地址' : receipt.href ? '' : '没有能打开的地址'}</span>`}</li>`;
    }).join('');
    const extra = [patrol, mine.length && `<p class="ar-sub">回执里记下的：</p><ul class="ar-recorded">${mine.map(x => `<li>${noOriginal(x) ? '后台没给这件的原文' : F(x?.title ?? x?.text ?? x, '记下的事')}${U.visitorLabel(x, ['$', x?.title != null ? 'title' : 'text'], '这条回执记录', viewer)}</li>`).join('')}</ul>`,
      receipt.told && `<p class="ar-sub">告诉${you()}的：${U.labeledHtml(receipt, ['$', 'told'], '回执中的通知', viewer, F(receipt.told, '回执'))}</p>`,
      receipt.href && `<p>${link(receipt.href, '打开业务回执 ›')}</p>`].filter(Boolean).join('');
    const count = !rows && r.outputCount > 0 ? `<p class="ar-none">做出 ${int(r.outputCount)} 样，后台这一版没列出是哪几样。</p>` : '';
    const empty = !rows && !count && !extra && (r.status === 'running' ? '还在跑，做完再写。' : '这一轮没做出要记下的东西。');
    return `<section class="tp-panel ar-card ar-made"><h2>这一轮做成了什么</h2>${rows ? `<ol class="ar-outs">${rows}</ol>` : count}${empty ? `<p class="ar-none">${empty}</p>` : ''}${extra}</section>`;
  }

  // —— 这一轮的对话：拿这一轮的对话号去读 chats/{id}，和顶层对话页读同一份、用同一份显示逻辑 ——
  let chat = null, chatWatch = null;
  const CV = window.LiveChatView.create({ viewer: () => viewer, chat: () => chat?.data || null, at: () => chat?.meta?.at || null, route: p => T.path(p) || p });
  function watchChat(c) {
    const key = c.resource || '';
    if (chatWatch?.key === key) return;
    chatWatch?.sub?.stop(); chat = null; chatWatch = null;
    if (!key) return;
    const watch = chatWatch = { key };
    watch.sub = Live.watch(key, null, { phase(st) { if (chatWatch === watch) { chat = st; if (state) draw(); } } });
  }
  // 钟点：和这一轮同一天只写几点，别的日子带上日子
  const clockOf = (r, at) => !T.stamp(at) ? '' : T.dayKey(at) === T.dayKey(r.startedAt || r.queuedAt || at) ? T.clock(at) : `${T.day(at)} ${T.clock(at)}`;
  const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6a.5.5 0 0 0 .1-.6l-1.9-3.3a.5.5 0 0 0-.6-.2l-2.4 1a7.4 7.4 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.4h-3.8a.5.5 0 0 0-.5.4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.4-1a.5.5 0 0 0-.6.2L2.5 8.8a.5.5 0 0 0 .1.6l2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6a.5.5 0 0 0-.1.6l1.9 3.3c.1.2.4.3.6.2l2.4-1c.5.4 1.1.7 1.7 1l.4 2.6c0 .2.2.4.5.4h3.8c.3 0 .5-.2.5-.4l.4-2.6c.6-.3 1.2-.6 1.7-1l2.4 1c.2.1.5 0 .6-.2l1.9-3.3a.5.5 0 0 0-.1-.6zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg>';
  // 一条话：派活程序（齿轮）、AI（绿点）；name 是谁说的，at 是钟点，body 是正文，after 挂在正文下面（思考摘要、链接）
  const joined = html => html.split(/(<[^>]*>)/).map((s, i) => i % 2 ? s : s.replace(/([。！？])[ \t]*(?:[；;][ \t]*|·[ \t]*)/g, '$1')).join('');
  const say = ({ who, name: by, at, body = '', after = '', tone = '', cls = '' }) => `<li class="ar-msg${cls ? ` ${cls}` : ''}" data-who="${who}"${tone ? ` data-tone="${tone}"` : ''}><span class="ar-ava" data-who="${who}" aria-hidden="true">${who === 'dispatcher' ? GEAR : ''}</span><div class="ar-msg__body"><p class="ar-msg__head"><b>${by}</b>${at ? `<time>${esc(at)}</time>` : ''}</p>${body ? `<p class="ar-msg__text">${keepWords(joined(body))}</p>` : ''}${after}</div></li>`;

  // 思考摘要：引用样子挂在那条话下面。宿主只存了外文的，去掉“宿主存下的外文思考摘要：”那串字，前面标“外文原文”；
  // 一条话下面超过 3 句的，先露 3 句，其余点“再看 N 句”展开（内容都在，不删）；没有思考摘要的不画空框
  const FOREIGN = /^宿主(?:存下|只记录)了?的?外文思考(?:摘要)?[：:]\s*/;
  const bodyOf = (v, label) => CV.chatCell(v, label, chat?.data, 0, true) || CV.chatCell(v, label, chat?.data);
  // 旧 Codex 回包有时把多条短思考用空格拼起来。只从另一条思考的开头断开，保留普通的中英文空格。
  function splitThought(text) {
    const lead = /^[A-Z][a-z]+(?=[ \t])/.exec(text)?.[0];
    const start = new RegExp(`[ \\t]+(?=(?:(?:我|正在)\\p{Script=Han}|(?:[A-Z][a-z]+ing${lead ? `|${lead}` : ''})\\b[ \\t]))`, 'gu');
    return text.replace(start, (space, at) => /^[我正]/.test(text[at + space.length]) && !/[。！？.!?]$/.test(text.slice(0, at)) ? '。\n' : '\n');
  }
  function quotes(lines, key) {
    let marked = false;
    const items = lines.map(v => {
      const raw = typeof v === 'string' ? v : '', foreign = FOREIGN.test(raw);
      const html = raw ? bodyOf(splitThought(raw.replace(FOREIGN, '')), '思考摘要') : bodyOf(v, '思考摘要');
      if (!html) return '';
      const tag = foreign && !marked ? '<small class="ar-quote__tag">外文原文</small>' : '';
      marked ||= foreign;
      return `<p>${tag}${html}</p>`;
    }).filter(Boolean);
    if (!items.length) return '';
    const rest = items.slice(3);
    if (!U.shouldFold(rest.length)) return `<blockquote class="ar-quote">${items.join('')}</blockquote>`;
    return `<blockquote class="ar-quote">${items.slice(0, 3).join('')}<details class="ar-quote__more" id="ar-q-${esc(key)}" data-fold-count="${rest.length}"><summary class="live-disclosure"><span class="ar-open">再看 ${rest.length} 句思考摘要 ›</span><span class="ar-shut">收起 ‹</span></summary>${rest.join('')}</details></blockquote>`;
  }
  // 回复是一段程序原文（JSON）时不照摆：取里面的中文句子，一句一行（施工稿第三节第 9 条：不给看 JSON 和英文字段）
  function readable(words) {
    if (typeof words !== 'string' || !/^\s*[{[]/.test(words)) return words;
    if (/^\s*[{[]\s*$/.test(words)) return '';
    let data;
    try { data = JSON.parse(words); } catch { return words; }
    const out = [], walk = v => { if (typeof v === 'string') { if (/\p{Script=Han}/u.test(v)) out.push(v.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(data);
    return out.join('\n');
  }
  const norm = s => String(s || '').replace(/\s+/g, '').replace(/[。．.！!？?；;]+$/, '');
  const alreadySaid = (previous, words) => {
    const part = loose(words);
    return part.length >= 6 && loose(previous).includes(part);
  };

  // AI 一条条说的话：有逐步记录（automation_steps）就照它，一条话下面挂紧跟着的思考摘要；连着两条一样的只留一条
  function stepMessages(steps, prefix) {
    const out = [];
    let cur = null;
    for (const s of steps) {
      const words = CV.visibleText(s.text), body = s.text != null && s.text !== '' ? bodyOf(s.text, '这一步') : '';
      if (body) {
        if (cur && words && norm(words) === norm(cur.words)) { if (s.thinking) cur.quotes.push(s.thinking); continue; }
        cur = { at: s.at, words, body, quotes: [] }; out.push(cur);
      }
      if (s.thinking != null && s.thinking !== '') {
        if (!cur) { cur = { at: s.at, words: '', body: '', quotes: [] }; out.push(cur); }
        cur.quotes.push(s.thinking);
      }
    }
    return out.map((m, i) => ({ ...m, key: `${prefix}-${i}` }));
  }

  // 派活程序先说排上这一轮：为什么开（后台写了就照写；没写用触发和这件活拼），账本这件第几次看，交给 AI 的原话
  function opening(r, d) {
    const start = r.queuedAt || r.startedAt, program = r.who?.program;
    const trigger = list(board?.data?.categories).find(c => c.id === category)?.how_to?.trigger;
    const reason = r.why ? U.labeledHtml(r, 'why_text', '启动这一轮的原因', viewer, F(r.why, '为什么开这一轮')) : [r.trigger && `按“${F(r.trigger, '为什么开这一轮')}”开的这一轮。`, r.subject && `修的是“${U.labeledHtml(r.subject, ['$', 'title'], '这件修理的名称', viewer, F(r.subject.title, '这件活'))}”${nth(r) ? `，这是第 ${int(nth(r))} 轮` : ''}。`, trigger && `这一类什么时候开：${esc(trigger)}`].filter(Boolean).join('') || '后台没写为什么开这一轮。';
    const look = r.ledger?.look ? `${/[。！？.!?]$/.test(U.fieldText(r.why || '', viewer)) || !r.why ? '' : '。'}第 ${int(r.ledger.look)} 次看。` : '';
    const before = r.resumes ? other(r.resumes) : null;
    const resumes = r.resumes ? `<p class="ar-msg__more"><a href="${esc(R.runPath(category, r.resumes))}">接着${before ? ` ${esc(clockOf(r, before.startedAt))} ` : '前'}那一轮做${before?.reason ? `（那一轮${F(before.reason, '原因')}）` : ''} ›</a></p>` : '';
    // 原话：这一轮的提示词（prompt_text）、对话的任务原文（task_prompt）；都没有时，Codex 自动任务对话的标题就是派给它的那段话（顶层页拿它当标题），照它给
    const asTitle = !r.prompt && !d?.task_prompt && d && CV.visibleText(d.title) ? `<div class="ar-prompt">${bodyOf(d.title, '交给 AI 的原话')}</div>` : '';
    const promptText = r.prompt ? `<pre class="ar-prompt">${F(r.prompt, '提示词')}</pre>` : d?.task_prompt ? `<div class="ar-prompt">${bodyOf(d.task_prompt, '任务原文')}</div>` : asTitle;
    const promptTag = promptText.includes('data-trust-view') ? '' : U.visitorLabel(r.prompt ? r : d, r.prompt ? 'prompt_text' : asTitle ? 'title' : 'task_prompt', '交给 AI 的原话', viewer);
    const prompt = program ? '' : !promptText && retired ? '' : promptText ? `<details class="ar-say-fold" id="ar-prompt" data-fold-anchor><summary class="live-disclosure"><span class="ar-open">交给 AI 的原话 ›</span><span class="ar-shut">收起交给 AI 的原话 ‹</span>${promptTag}</summary>${R.original(promptText)}</details>`
      : `<p class="ar-msg__more"><a href="${esc(T.path('/live/automation/', { type: category }) + `#prompt-${category}`)}">这一类交给 AI 的原话 ›</a></p>`;
    const intro = translatorProgram(r) ? '那次由程序直接办，没叫 AI，不算一轮。' : program ? '这一轮由程序直接办，没叫 AI。' : '';
    return { at: start, html: say({ who: 'dispatcher', name: '派活程序', at: clockOf(r, start), body: `排上${translatorProgram(r) ? '这一次' : '这一轮'}：${reason}${look}${intro}`, after: resumes + prompt }) };
  }

  // 最后派活程序说结论：做完的照这一轮的结局，暂缓的写为什么先放着，没做成的照真原因（stop：停在哪一步、几点再接着做）
  function closing(r, lastWords, items) {
    const end = r.finishedAt || r.lastAt, next = r.neighbours.after, after = next && other(next);
    const later = next ? `<p class="ar-msg__more"><a href="${esc(R.runPath(category, next))}">同件下一轮${after?.startedAt ? ' · ' + esc(clockOf(r, after.startedAt)) : ''} ›</a></p>` : '';
    const note = U.labeledHtml(r.receipt, 'closing_note', '这轮任务的结论', viewer, programCopy(r, F(r.receipt.closingNote, '结局')));
    const stopText = programCopy(r, F(r.stop?.text, '原因'));
    const stopTag = stopText && !stopText.includes('data-trust-view') ? U.visitorLabel(r.stop, ['$', 'text'], '这次停止的原因', viewer) : '';
    const taggedStop = html => stopTag ? withTag(html.replace(/\p{Script=Han}{2,6}[。！？]?$/u, '<span class="live-unit">$&</span>'), stopTag) : html;
    let body, tone, original = '', used = '', inlineReply;
    if (r.excerptFallback && r.receipt.originalText.trim()) {
      const reply = originalReply(r.receipt.originalText);
      const inline = /^<p>(?:(?!<\/p>).)+<\/p>$/u.test(reply);
      used = inline ? '<br>用的是：<span data-excerpt-original></span>' : '<br>用的是：';
      if (inline) inlineReply = R.original(reply.slice(3, -4));
      else original = `<div class="ar-reply" data-excerpt-original>${R.original(reply)}</div>`;
    }
    if (note) {
      body = (stopTag ? note.replace(stopText, () => taggedStop(stopText)) : note) + used;
      tone = r.deferred || r.away ? 'off' : r.status === 'incomplete' ? 'bad' : 'ok';
    } else if (r.away) {
      // 笔记本真离线（M1457）：照写后台那句，再说明按设计不算故障，灰色不标红
      const why = stopText || programCopy(r, F(r.reason || r.summary, '结局') || '笔记本这周没连上');
      body = `${why}${/[。！？]$/.test(why) ? '' : '。'}按设计不算故障，下周照常再查。`; tone = 'off';
    } else if (r.deferred) {
      // 为什么先放着：后台的 reason 写的就是这一轮暂缓的原因（两轮复查仍没达到原条件、交给谁接着查），原样写出来；
      // 这一轮做了什么（summary）另起一行，和原因是同一句的不再写（公网复核 11-26：暂缓原因没显示）
      const why = F(r.reason, '为什么先放着'), whyPlain = plainOf(r.reason), note = R.deferredNote(r, F);
      const hasWhy = whyPlain && whyPlain !== '暂时不修', dupNote = hasWhy && note && loose(whyPlain).includes(loose(note.replace(/<[^>]+>/g, '')));
      body = `收到结论：暂时不修${next ? '。' : '，等下一次检查再看。'}${hasWhy ? `<br>为什么先放着：${why}` : ''}${note && !dupNote ? `<br>${hasWhy ? '这一轮做了：' : ''}${note}` : ''}`; tone = 'off';
    } else if (r.excerptFallback) {
      const reason = U.fieldText(r.stop?.text || r.reason, viewer).trim()
        .match(/^这次没写成摘要，用了原来的回复。\s*原因：\s*([\s\S]+)$/u)?.[1];
      body = `这次用了原来的回复。${reason ? `<br>原因：${taggedStop(esc(reason))}` : ''}${used}`; tone = 'bad';
    } else if (r.status === 'incomplete') {
      const why = stopText || programCopy(r, F(r.reason, '原因') || '原因没记下');
      // 后台的原因句里已经写了“停在「这一步」”的，不再另写一遍“停在：……”
      const stepWords = plainOf(r.stop?.step), step = stepWords && !plainOf(r.stop?.text || r.reason).includes(stepWords) ? `停在：${F(r.stop.step, '这一步')}。` : '', until = !next && T.stamp(r.stop?.until) ? `${esc(T.when(r.stop.until))} 再接着做。` : '';
      body = `${r.receipt.available ? '没做成' : '没收到结论'}：${taggedStop(why + (/[。！？]$/.test(why) ? '' : '。'))}${step}${until}`; tone = 'bad';
      // 失败原因和实际查到的情况可能不同。只补本轮摘要里还没显示的话，不当作 AI 的原文。
      if (r.summary && !r.who?.program) {
        const shown = [body, title(r), three(r), ...items.map(item => item.html)].map(html => loose(R.asOwner(CV.flatWords(html), viewer)));
        const summary = typeof r.summary === 'string' ? R.withoutSubject(r.summary, plainOf(r.subject?.title))
          .replace(SCAN, '').split(/(?<=[。！？\n])/u).filter(s => {
            const words = loose(R.asOwner(s, viewer));
            return words && !shown.some(line => line.includes(words));
          }).join('').trim() : r.summary;
        const text = F(summary, '这一轮的处理记录');
        if (text) body += `<br>处理记录：${withTag(text, P.resultTag(r, 'summary', viewer, text))}`;
      }
    } else {
      // “这次带入：……”那串明细在对话卡头写了，结论里不再写一遍
      const plainSummary = typeof r.summary === 'string' && lastWords ? r.summary.replace(SCAN, '').match(/[^。！？\n]+[。！？]*|\n+/g) : null;
      // 先按实际显示的称呼比较，访客看到的“要本人选”和对话原文“要你选”是同一句。
      const compared = [lastWords, plainSummary ? CV.flatWords(title(r)) : ''].map(words => R.asOwner(words, viewer));
      const summary = plainSummary ? plainSummary.filter(sentence => !compared.some(words => alreadySaid(words, R.asOwner(sentence, viewer)))).join('').trim() : r.summary;
      const shown = F(summary, '这一轮做了什么');
      const result = withoutScan(R.withoutSubject(shown, r.subject ? F(r.subject.title, '这件活') : '') || shown, r);
      const tag = P.resultTag(r, 'summary', viewer, result);
      body = result ? `收到结论：${withTag(result, tag)}` : `收到结论${lastWords ? '。' : '：跑完了'}${tag}`; tone = 'ok';
    }
    const html = say({ who: 'dispatcher', name: '派活程序', at: clockOf(r, end), body, after: original + later, tone, cls: 'ar-end' });
    return { html: inlineReply ? html.replace('<span data-excerpt-original>', tag => tag + inlineReply) : html };
  }

  function replyInline(text, linkify = true) {
    const tokens = /\x60([^\x60\n]+)\x60|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+)/gu;
    let html = '', end = 0;
    for (const token of text.matchAll(tokens)) {
      const [match, code, bold, label, destination, bare] = token;
      html += esc(text.slice(end, token.index));
      if (code) html += `<code>${esc(code)}</code>`;
      else if (bold) html += `<strong>${replyInline(bold, linkify)}</strong>`;
      else if (!linkify) html += esc(match);
      else {
        const url = destination || bare.replace(/[，。！？；、,.!?;:]+$/u, '');
        const keep = label && /^\p{Script=Han}{2,12}$/u.test(label) ? ' class="live-unit"' : '';
        html += `<a${keep} href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label ? replyInline(label, false) : esc(url)}</a>${bare ? esc(bare.slice(url.length)) : ''}`;
      }
      end = token.index + match.length;
    }
    return html + esc(text.slice(end));
  }

  // 原回复的字和指代照回执显示，只把 Markdown 记号排成页面元素。
  function originalReply(text) {
    const cells = row => row.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/u).map(cell => cell.trim().replace(/\\\|/g, '|'));
    const tableLine = /^\s*\|.*\|\s*$/u;
    const bullet = /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/u;
    return text.trim().replace(/\r\n/g, '\n').split(/\n[ \t]*\n+/).map(block => {
      const lines = block.split('\n');
      if (lines.length >= 2 && lines.every(line => tableLine.test(line)) &&
          cells(lines[1]).every(cell => /^:?-{3,}:?$/u.test(cell))) {
        const unit = word => `<span class="ar-table-unit">${word}</span>`;
        const cellWords = html => html.replace(/<[^>]+>|暂缓|\b(?:Host Python|PowerShell \d+|\d+(?:\.[a-z\d]+){2,})\b/gi, word => {
          if (word.startsWith('<')) return word;
          if (!/^\d/.test(word)) return unit(word);
          return (word.match(/[^.]+\.?/g) || []).map(unit).join('<wbr>');
        });
        const row = (line, tag) => `<tr>${cells(line).map(cell => `<${tag}>${cellWords(replyInline(cell))}</${tag}>`).join('')}</tr>`;
        return `<table><thead>${row(lines[0], 'th')}</thead><tbody>${lines.slice(2).map(line => row(line, 'td')).join('')}</tbody></table>`;
      }
      if (lines.every(line => bullet.test(line))) {
        const start = /^\s*(\d+)/u.exec(lines[0])?.[1], tag = start ? 'ol' : 'ul';
        const items = lines.map(line => `<li>${replyInline(bullet.exec(line)[1])}</li>`).join('');
        return `<${tag}${start ? ` start="${start}"` : ''}>${items}</${tag}>`;
      }
      if (/^(?:-{3,}|\*{3,}|_{3,})$/u.test(block)) return '<hr>';
      return `<p>${replyInline(block)}</p>`;
    }).join('');
  }

  // 中间：AI 一条条说、帮手一行行，按时刻排
  function middle(r, d, ai, locked) {
    const out = [];
    let gap = '', lastWords = '';
    if (!locked) {
      const steps = list(d.automation_steps);
      const msgs = steps.length ? stepMessages(steps, 'ai') : [];
      // 已经说过的话（逐步记录里的每一条）：摘要、回复里的一句被哪一条包含着，就不再说一遍
      const seen = msgs.map(m => norm(m.words)).filter(Boolean), said = n => seen.some(x => x.includes(n));
      const seenThought = new Set(steps.map(s => norm(typeof s.thinking === 'string' ? s.thinking.replace(FOREIGN, '') : CV.visibleText(s.thinking))).filter(Boolean));
      // 逐步记录里没有的摘要、回复照样补上（顶层页“正在执行”那块的正式摘要、最新回复）；一样的不重复，程序原文（JSON）取中文句子
      const add = (v, label, at) => {
        const raw = CV.visibleText(v), words = readable(raw);
        if (raw && !words) return;
        const lines = raw ? words.split('\n').map(x => x.trim()).filter(x => x && !said(norm(x))) : [];
        if (raw && !lines.length) return;
        const body = raw ? lines.map(x => esc(x)).join('<br>') : bodyOf(v, label);
        if (!body) return;
        lines.forEach(x => seen.push(norm(x)));
        msgs.push({ at, words: lines.join('\n'), body, quotes: [], key: `${label}-${msgs.length}`, label });
      };
      const reply = U.chatFields.detailReply(d);
      // 没有逐步记录（后台在 field_gaps.automation_steps 写原因）：退回顶层页同样的内容——最新进展、正式摘要、最新回复、思考摘要
      if (!steps.length) {
        gap = typeof d.field_gaps?.automation_steps === 'string' ? d.field_gaps.automation_steps : '';
        const lead = CV.workLine(d, reply).say;
        if (['running', 'waiting', 'reconnecting'].includes(d.state) && lead && lead !== d.summary && lead !== reply) add(lead, '最新进展', d.at);
      }
      add(CV.replyBody(U.chatProgressText(d.summary, d, viewer)), '正式摘要', d.summary?.at);
      add(CV.replyBody(reply), '最新回复', reply?.at);
      msgs.sort((a, b) => (T.stamp(a.at) ?? Infinity) - (T.stamp(b.at) ?? Infinity));
      lastWords = msgs.findLast(m => m.words)?.words || '';
      // 对话最后的思考摘要（顶层页“思考摘要”那块）：逐步记录里已经有的不再挂
      const t = chat?.data ? CV.thought() : {};
      if (t.thought && !seenThought.has(norm(CV.visibleText(d.thinking)))) {
        if (!msgs.length) msgs.push({ at: d.at, words: '', body: '', quotes: [], key: 'thought' });
        const words = CV.visibleText(d.thinking), split = splitThought(words);
        msgs[msgs.length - 1].thoughtHtml = t.head + (typeof d.thinking === 'string' && split !== words ? bodyOf(split, '思考摘要') : t.thought);
      }
      for (const m of msgs) {
        const label = m.label ? `<small class="ar-msg__label">${m.label}</small>` : '';
        const body = m.label === '最新回复' && m.words ? CV.withTag(m.body, label) : m.body + label;
        out.push({ at: m.at, html: say({ who: 'ai', name: esc(ai), at: clockOf(r, m.at), body,
          after: quotes(m.quotes, m.key) + (m.thoughtHtml ? `<blockquote class="ar-quote">${m.thoughtHtml}</blockquote>` : '') }) });
      }
    }
    // 帮手：默认收成一行，点“展开”看这个帮手的全部（逐步记录、帮手原名、帮手详情、打开对话）；内容和顶层页的帮手行用同一个函数出
    const helpers = Array.isArray(d.helpers) ? d.helpers : locked ? list(d.helpers?.active) : [];
    helpers.forEach((h, i) => {
      const messages = locked || U.chatFields.contentLocked(h, viewer) ? [] : stepMessages(list(h.automation_steps), `h${i}`);
      const last = messages.findLast(m => m.words)?.words;
      const row = CV.helperRow(h, i, words => alreadySaid(last, words));
      if (row.warming) return;
      const own = messages.map(m => say({ who: 'ai', name: esc(row.model || '帮手'), at: clockOf(r, m.at), body: m.body, after: quotes(m.quotes, m.key) })).join('');
      const line = [row.state && `<b class="ar-helper__state">${esc(row.state)}</b>`, row.name || (row.state ? '' : row.head)].filter(Boolean).join('：');
      const inside = `${own ? `<ol class="ar-chat ar-chat--sub">${own}</ol>` : ''}<p class="ar-helper__meta">${U.fieldHtml(row.meta, { name: '对话内容', kind: viewer })}</p>${row.detail}${row.more}${row.canOpen && !h.fromRun ? `<div class="ar-helper__acts">${CV.actions(h)}</div>` : ''}`;
      out.push({ at: h.at, html: `<li class="ar-msg ar-helper" data-who="helper"><details class="ar-helper__fold" id="ar-h-${esc(row.key)}" data-fold-anchor><summary class="live-disclosure"><span class="ar-helper__hook" aria-hidden="true"></span><span class="ar-ava" data-who="helper" aria-hidden="true"></span><b class="ar-helper__who">帮手${row.model ? ` · ${esc(row.model)}` : ''}</b>${T.stamp(h.at) ? `<time>${esc(clockOf(r, h.at))}</time>` : ''}<span class="ar-helper__line">${line}</span><span class="ar-open">展开 ›</span><span class="ar-shut">收起 ‹</span></summary><div class="ar-helper__body">${inside}</div></details></li>` });
    });
    out.sort((a, b) => (T.stamp(a.at) ?? Infinity) - (T.stamp(b.at) ?? Infinity));
    return { out, gap, lastWords };
  }

  // 计划：和顶层页同一份 plan，每一步的状态照数据（做完、在干、没开始），当前这一步标出。
  // 对话已经结束、计划还停在半路（这一步没标做完）时，不写“在干”：卡头写“停在第 N／M 步”，那一步写“停在这一步”（主控 11-26 06:0x，卡头写“对话已结束”、计划却写“在干”像页面毛病）
  function planFold(p, ended) {
    const d = chat?.data;
    if (!p.plan.length) return '';
    const steps = p.plan.map((x, i) => CV.station(x, i, p.current)).map(x => ended && x.word === CV.stepWord('running') ? { ...x, word: '停在这一步' } : x);
    const kinds = new Set(p.plan.map(x => CV.privatePlan(x) ? 'owner' : CV.markOf(x.text, x)).filter(Boolean)), marks = CV.marks(kinds, '计划');
    const now = p.plan[p.current];
    const head = [p.count, now && (ended ? `停在${p.label}` : p.label), now && !ended && CV.stepWord(U.chatFields.stepState(now))].filter(Boolean).join(' · ');
    const tag = !U.visitorWholeHidden(d) ? U.visitorLabel(d, 'plan', '执行计划', viewer) : '';
    return `<details class="ar-fold ar-planfold" id="ar-plan" data-fold-anchor><summary class="live-disclosure"><span class="ar-planfold__h">计划${tag}</span><small>${esc(head)}</small><span class="ar-open">展开 ›</span><span class="ar-shut">收起 ‹</span></summary><ol class="ar-plan">${steps.map(s => `<li data-step="${s.state}">${s.lamp}<span>${s.label || ''}</span>${s.word ? `<small>${s.word}</small>` : ''}</li>`).join('')}</ol>${marks ? `<p class="ar-none">${marks}</p>` : ''}</details>`;
  }

  function conversation(r) {
    const c = r.conversation, d = chat?.data, program = r.who?.program;
    const hiddenFromVisitor = viewer !== 'owner' && (c.reason === 'private' || c.locked || r.hidden);
    const locked = U.chatFields.contentLocked(d, viewer);
    const items = [opening(r, hiddenFromVisitor || locked ? null : d)];
    // steps_gap 的通用缺项也可能来自仍在准备的对话。
    const stepsGap = !r.stepsGap || r.stepsGap === '这轮说了什么没有存下来。' && c.reason !== 'not_saved'
      ? '这一轮暂时没有可看的对话记录。' : r.stepsGap;
    // 派活程序的首尾由本页单独显示。对话缺席或只给了部分内容时，补同轮、同受众的实录。
    const steps = program || hiddenFromVisitor || locked ? [] : r.steps.filter(s => s.who === 'ai' || s.who === 'helper');
    const waitingForConversation = r.status === 'running' && !d && !steps.length && !program && !hiddenFromVisitor;
    // 被藏的对话照新私事规则写“…仅本人可见”（定稿卡-私事）
    // M1790：整轮对话访客看不到，走全站“整块不给”的样子（共用部件 visitorBlock）；这页没有插画，照卡片本来的样子。后台给了别的原因就写在第二行
    const hiddenText = c.why && !/仅本人可见|所以不予展示/.test(c.why) ? c.why : '本人版能看到全部，所以不予展示';
    const veil = `<li class="ar-gap ar-gap--veil">${U.visitorBlock('这一轮对话的计划、思考摘要和回复', { note: hiddenText })}</li>`;
    const ai = d ? CV.who(d) || r.who?.text || 'AI' : r.who?.text || 'AI';
    let note = '', lastWords = '';
    if (program || waitingForConversation) note = '';
    else if (hiddenFromVisitor) items.push({ html: veil });
    else if (!c.available && !steps.length) note = esc(stepsGap);
    else if (!d && !steps.length) note = !P.retrying(chat) && (chat?.phase === 'none' || chat?.meta?.status >= 400) ? '这一轮的对话暂不可用。' : U.waitLine(P.retrying(chat) ? U.againWord : U.waitWord, '这一轮的对话', chat?.nextAt);
    else {
      const source = { ...d };
      if (steps.length && !list(d?.automation_steps).length) source.automation_steps = steps.filter(s => s.who === 'ai');
      if (steps.length && !list(d?.helpers).length) source.helpers = steps.filter(s => s.who === 'helper' && s.helper)
        .map(s => ({ ...s.helper, at: s.at, fromRun: true, automation_steps: list(s.helper.steps) }));
      const { out, gap, lastWords: previous } = middle(r, source, ai, locked);
      lastWords = previous;
      // 整场对访客锁着：照顶层页写哪几样仅本人可见，帮手照列（型号、状态）
      if (locked) items.push({ html: veil });
      else if (gap && out.length) items.push({ html: `<li class="ar-gap">${esc(gap)}，下面是这场对话的摘要和回复。</li>` });
      else if (!out.length) note = esc(gap || stepsGap);
      items.push(...out);
    }
    if (note) items.push({ html: `<li class="ar-gap">${note}</li>` });
    // 还在跑：最后一行写它这会儿在干什么；跑完了：派活程序说结论
    if (r.status === 'running' && program) {
      if (r.activity) items.push({ html: say({ who: 'dispatcher', name: '派活程序', body: F(r.activity, '当前进展') }) });
    } else if (r.status === 'running') {
      const doing = d && !locked ? CV.visibleText(d.doing ?? d.progress) : '', now = doing || plainOf(r.activity);
      const activity = now ? `正在${esc(now.replace(/^正在/, '').replace(/[。！？]+$/, ''))}` : '';
      const text = waitingForConversation ? `${activity || '正在跑'}，对话还没传上来，读到就显示在这里。` : activity || '正在想……';
      items.push({ html: `<li class="ar-msg ar-typing" data-who="ai"><span class="ar-ava" data-who="ai" aria-hidden="true"></span><div class="ar-msg__body"><p class="ar-msg__head"><b>${esc(ai)}</b></p><p class="ar-msg__text"><span class="ar-dots" aria-hidden="true"><i></i><i></i><i></i></span>${text}</p></div></li>` });
    } else items.push(closing(r, lastWords, items));

    // 卡头：这场对话自己的状态（和这一轮的结局分开写）、条数；型号档位、各项时刻、帮手几个、所属项目、App 标签、压缩次数、问情况、打开对话；计划收在“计划”里
    // 访客版对话藏着时后台不给 state，看 metadata 里记的状态
    const ended = ['done', 'stopped', 'failed', 'ended_unknown'];
    const conversationState = ended.includes(d?.state) ? d.state : c.state || c.meta?.state || d?.state;
    // 后台给 unknown＝原来在跑、这会儿采样旧了，跟对话列表取共用状态表同一个说法，不写“状态不明”；没给状态的不挂（M1627，同 M1626、M1537）
    const talkState = program || waitingForConversation && !c.resource && !c.meta ? '' : { running: '对话还在跑', done: '对话已结束', stopped: '对话已结束', failed: '对话出错停了',
      ended_unknown: '对话已结束', unknown: `对话${CV.STATE.unknown}` }[conversationState] || '';
    // 本人版：后台标了这份对话对访客藏着（unavailable_reason=private 或给了 hidden_why），在原位挂“访客看不到”；标 rewritten 的挂“对外换了说法”（M684）
    const labeled = U.visitorFieldKind(r, 'conversation');
    const tag = viewer !== 'owner' ? U.visitorLabel(r, 'conversation', '这一轮的对话', viewer) : c.reason === 'private' || c.why || labeled === 'hidden' ? U.visitorHiddenTag('这一轮的对话', c.why.replace(/^访客看不到[：:]\s*/, ''), viewer)
      : labeled === 'rewritten' ? U.visitorRewrittenTag('这一轮的对话', '', viewer) : '';
    const count = items.filter(x => x.html.startsWith('<li class="ar-msg')).length;
    let meta = '', plan = '';
    // 这一轮带入了哪些来源、各读到几点（回执的 scan）：从大标题挪到这里，单独一行（主控 11-26）
    const scan = scanOf(r), previousAt = when(P.staleAt(chat));
    const scanLine = (previousAt ? `<p class="ar-talk__note">对话截至 ${esc(previousAt)}</p>` : '') +
      (scan ? `<p class="ar-talk__note ar-talk__scan">${esc(scan)}</p>` : '');
    if (d && !program && c.available && !hiddenFromVisitor) {
      const m = CV.pageMeta({ automation: true, showElapsed: r.workedMinutes == null }), latest = locked ? '' : CV.workLine(d, m.rawReply).latest, note = locked ? '' : CV.headerNote(d, latest);
      // 后台写了缺因的照写一句：这场只留下逐步回复、没留下思考摘要（Claude 定时任务常这样），不画空的引用框
      const thinkGap = !locked && typeof d.field_gaps?.automation_thinking === 'string' ? d.field_gaps.automation_thinking : '';
      const longer = longerThanChat(r, d);
      const family = R.familyOf({ host: d.software, model: CV.visibleText(d.model) }) || r.family;
      const facts = m.meta.map((v, i) => {
        const words = keepWords(U.fieldHtml(longer && typeof v === 'string' ? v.replace(/^AI 开始处理 /, 'AI 对话开始 ') : v,
          { name: '对话内容', kind: viewer }));
        const modelHref = i === 0 && v === CV.who(d, true) && R.agentsPath(family, true);
        return modelHref ? link(modelHref, `${words} ›`) : words;
      });
      if (m.project) facts.push(`所属项目 ${m.project}`);
      const mark = tag ? '' : U.visitorHiddenMark(d, '这场对话', viewer);
      if (mark) facts[0] = `<span class="live-unit">${facts[0] || ''}${mark}</span>`;
      meta = `<div class="ar-talk__meta"><p class="ar-talk__facts">${m.app}${facts.map(v => `<span>${v}</span>`).join('')}</p>${scanLine}${note ? `<p class="ar-talk__note">${note}</p>` : ''}${thinkGap ? `<p class="ar-talk__note">${esc(thinkGap)}</p>` : ''}${locked ? '' : `<div class="ar-talk__acts">${CV.actions(d)}</div>`}</div>`;
      plan = locked ? '' : planFold(m.plan, ended.includes(conversationState));
    } else {
      // 对话没读到（访客版对话藏着、本人版还在读或读不到）：照后台给的 conversation.metadata 和 message_count 写卡头这一行，正文照旧
      const facts = program ? '' : talkFacts(d || c.meta, c.count);
      if (facts || scanLine) meta = `<div class="ar-talk__meta">${facts ? `<p class="ar-talk__facts">${facts}</p>` : ''}${scanLine}</div>`;
    }
    const heading = translatorProgram(r) ? '那次的运行记录' : '这一轮的对话';
    return `<section class="tp-panel ar-card ar-talk"><div class="ar-talk__head"><h2>${heading}</h2>${tag}${talkState ? `<small class="ar-talkstate">${talkState}</small>` : ''}<span class="ar-count">共 ${count} 条</span></div>${meta}${plan}<ol class="ar-chat">${items.map(x => x.html).join('')}</ol></section>`;
  }
  // 卡头那一行在对话没读到时：哪家软件、型号档位、原有几条消息、第几步、开始和最后动静、几个帮手。
  // 写法照 AI 对话详情页（/live/chat/）页头，和读到对话时那一行同一个样子；后台没给这两个字段就不写（照原来的样子）。
  // 读到对话时卡头右边的“共 N 条”数的是下面摆出来的话，这里写“原有”，说的是那场对话本来有几条
  function talkFacts(m, count) {
    if (!m && !known(count)) return '';
    const CF = U.chatFields, row = m || {};
    const who = [U.fieldText(U.draw10?.bareModel ? U.draw10.bareModel(row) : row.model, viewer), U.fieldText(row.effort, viewer)].filter(Boolean).join(' · ');
    const plan = CF.planInfo(row), helpers = CF.helperTotal(row);
    const start = T.stamp(row.session_started_at) ? `对话开始 ${when(row.session_started_at)}` : T.stamp(row.born) ? `本次记录起于 ${when(row.born)}` : '';
    const parts = [who, known(count) && `原有 ${int(count)} 条消息`, plan.label || plan.count, start, T.stamp(row.at) && `主对话更新 ${when(row.at)}`,
      helpers === 0 ? '这一轮没派帮手' : known(helpers) && `帮手 ${int(helpers)} 个`].filter(Boolean);
    return CF.appTag(row) + parts.map(v => `<span>${keepWords(esc(v))}</span>`).join('');
  }

  // —— 右栏：这一轮在办（属于账本哪件、第几次看、欠着还是放着；这件修理的全部几轮；谁约的→谁做的）、这一类和怎么干、上一轮和下一轮（带钟点） ——
  const GROUP = { owed: '欠着', parked: '放着' };
  function side(r) {
    const { prev, next, before, after } = r.neighbours;
    const unit = translatorProgram(r) ? '次' : '轮';
    const clock = rid => { const o = rid && other(rid), t = o && (o.startedAt || o.queuedAt); return T.stamp(t) ? ` ${esc(clockOf(r, t))}` : ''; };
    const step = (rid, text, back) => {
      const words = back ? `<i>‹</i> ${text}${clock(rid)}` : `${text}${clock(rid)} <i>›</i>`;
      return rid ? `<a href="${esc(R.runPath(category, rid))}">${words}</a>` : `<span class="ar-off">${back ? `<i>‹</i> ${text}` : `${text} <i>›</i>`}</span>`;
    };
    const li = r.ledger, group = li && GROUP[li.group];
    const look = li && [li.look ? `第 ${int(li.look)} 次看` : '', !li.look && li.lookMax ? `最多看 ${int(li.lookMax)} 次` : '', group].filter(Boolean).join('，');
    const doing = [li?.title && (li.href ? `<a href="${esc(li.href)}">属于账本：${F(li.title, '账本那件')} <i>›</i></a>` : `<p>属于账本：${F(li.title, '账本那件')}</p>`) + U.visitorLabel(li, ['$', 'title'], '账本里的事项名称', viewer), look && `<p>${look}</p>`,
      r.subject?.href && `<a href="${esc(r.subject.href)}">这件修理的全部几轮 <i>›</i></a>`,
      r.promisedBy?.title && `<p>谁约的：${r.promisedBy.href ? `<a class="ar-inline" href="${esc(r.promisedBy.href)}">${F(r.promisedBy.title, '约的那场对话')} ›</a>` : F(r.promisedBy.title, '约的那场对话')}${U.visitorLabel(r.promisedBy, ['$', 'title'], '约定这件事的对话标题', viewer)}${r.who?.text ? ` → 谁做的：<span class="live-unit">${esc(r.who.text)}</span>` : ''}</p>`].filter(Boolean);
    return `<aside class="ar-side">${doing.length ? `<section class="tp-panel ar-sidecard"><h2>这一轮在办</h2>${doing.join('')}</section>` : ''}
      <section class="tp-panel ar-sidecard">${retired ? `<p>${esc(name())}</p>` : `<a href="${esc(T.path('/live/automation/', { category }))}">${esc(name())} <i>›</i></a><a href="${esc(T.path('/live/automation/', { type: category }) + `#cat-${category}`)}">这一类怎么干 <i>›</i></a>`}</section>
      <section class="tp-panel ar-sidecard"><p class="ar-steps">${before || after ? `${step(before, `同件上一${unit}`, true)}${step(after, `同件下一${unit}`, false)}</p><p class="ar-steps">` : ''}${step(prev, `同类上一${unit}`, true)}${step(next, `同类下一${unit}`, false)}</p></section></aside>`;
  }

  function draw() {
    const d = state?.data, backLink = document.querySelector('[data-back]');
    viewer = T.viewerOf(state);
    if (fromReferrer && backLink?.pathname === '/live/items/') backLink.textContent = U.addressed('等你的事', viewer);
    if (backLink && category && !fromReferrer) { backLink.textContent = listLabel || U.fieldText(name(), viewer); backLink.href = back; }
    // 快讯条照自动任务页：用每一轮的列表排开始、跑完、停了（摘一句不放）。后台的 feed 只留最近 30 条，常常全是摘一句，滤完就空了（M672）
    const news = R.ticker(board?.data, others?.rows?.length ? others.rows : siblings?.rows || null, viewer);
    page.tick.set(news, { off: !!board?.offline || !d, state: board?.offline ? board : state });
    if (!category || !id) { T.paint(page.root, '<p class="tp-placeholder" role="status">网址里没写是哪一轮。</p>'); return; }
    if (!d) { T.paint(page.root, T.placeholder(state, '这一轮')); return; }
    const r = R.detail(d, viewer);
    r.neighbours = neighbours(r, d);
    watchChat(r.who?.program ? {} : r.conversation);
    // false 表示备份后来已覆盖，仍要交代这一轮实际读到了哪里。
    const scope = category === 'message-review' && typeof d.receipt?.waiting_phone_backup === 'boolean'
      ? F(r.reason, '这一轮读到的范围') : '';
    const scopeNote = scope ? `<p class="tp-note" data-tone="off">${withTag(keepWords(scope), P.resultTag(r, 'reason', viewer, scope, '这一轮读到的范围'))}</p>` : '';
    // 有同件下一轮时，原约时刻仍是这一轮的记录，只撤下未来的“下次”提示。
    const intro = r.neighbours.after ? r.repairStep?.intro.replace('约好 ', '当时约好 ') : r.repairStep?.intro;
    const repairIntro = r.repairStep ? `<p class="tp-note">${esc(intro)}${!r.neighbours.after && r.repairStep.next ? ` · 下次 ${esc(r.repairStep.next)}` : ''}</p>` : '';
    // 压缩次数和顶层页同一个画法（draw10.detail 挂在卡头信息后面）；整块重画时留住展开没有
    const compactOpen = page.root.querySelector('[data-compaction] details')?.open;
    // 大标题：日期、时刻不从中间断开；访客那边换了说法的挂签，签和标题最后几个字连着换行（标题和签包在一个 span 里，不让 h1 的 flex 把它们拆成几块）
    // 访客版画之前把指本人的“你”换成“本人”（paint）
    const heading = title(r);
    paint(page.root, `<div class="ar-head"><h1><i class="ar-dot" data-tone="${toneOf(r)}" aria-hidden="true"></i><span class="ar-title">${withTag(keepWords(heading), titleTag(r, heading))}</span></h1><p class="ar-tags">${tags(r)}</p></div>${T.stateNote(state)}
      ${repairIntro}${scopeNote}${three(r)}${made(r)}
      <div class="ar-grid"><div class="ar-main">${conversation(r)}</div>${side(r)}</div>`);
    const host = page.root.querySelector('.ar-talk__facts');
    if (host && chat?.data && U.draw10) {
      U.draw10.detail(host, chat.data, viewer);
      const fold = page.root.querySelector('[data-compaction] details');
      if (fold && compactOpen) fold.open = true;
    }
  }

  let page;
  page = T.boot({ resource: category && id ? `automation/runs/${encodeURIComponent(category)}/${encodeURIComponent(id)}` : 'automation', back,
    ask: () => `请看实况自动任务里这一轮（${name()}）：为什么开、做成了什么、哪里没做成、要不要我出面。先用大白话说，别动手。`,
    onState(next) { state = next; draw(); } });
  P.onWideChange(() => state && draw());   // 页面宽跨过 1920 照新宽度重切字（presentation.js onWideChange）
  P.onDayChange(() => state && draw());
  // 从实况首页、等你的事、账本、AI 对话、智能体点进来的，返回回那一页（首页落回那张卡）；别的照旧回这一类（live-runs.js 的来回的路）
  fromReferrer = !source && !!window.LiveRuns?.backToReferrer(document.querySelector('[data-back]'));
  // 等 T.boot 先订上这一轮本身再订同类列表、全部几类和总览：页顶那条“下面是……最后一份（几点）”说的是本页主数据（第一个订的那份）。
  // 原来同类列表先订、成了主数据，关机重开时页顶写列表的时刻、页眉写这一轮的时刻，一页两个“最后一份”（和自动任务页 M960 同一回事）
  let siblingRead;
  async function readSiblings(st) {
    const audience = T.viewerOf(st), data = st.data;
    if (siblingRead?.data === data && siblingRead?.audience === audience) return;
    const read = siblingRead = { data, audience };
    if (siblings && siblings.audience !== audience) {
      siblings = null;
      if (state) draw();
    }
    const group = R.page(data, audience);
    if (group) {
      group.audience = audience;
      group.subjects = new Map();
      const rows = new Map();
      const append = (page, packet) => {
        for (const row of packet.items) if (!group.subjects.has(row.run_id)) group.subjects.set(row.run_id, row.subject?.id);
        for (const row of page.rows) if (!rows.has(row.id)) rows.set(row.id, row);
      };
      append(group, data);
      // 同一受众保留上一批已排好的轮次。当前轮压在页尾时再读一页，补齐更早的邻轮。
      let cursor = data.next;
      while (category === 'auto-repair' && cursor && (!rows.has(id) || [...rows.keys()].at(-1) === id)) {
        const more = await Live.get('automation/runs', { category, cursor }, undefined, false, data.at).catch(() => null);
        if (siblingRead !== read) return;
        const page = R.page(more?.data, audience);
        if (!page?.rows.length || T.viewerOf(more) !== audience || more.data.at !== data.at || more.data.next === cursor) {
          siblingRead = null; // 续页没读齐，等下一次确认再补。
          return;
        }
        append(page, more.data);
        cursor = more.data.next;
      }
      group.rows = [...rows.values()];
    }
    siblings = group;
    if (state) draw();
  }
  let allRuns = null;
  queueMicrotask(() => {
    if (category) Live.watch('automation/runs', { category }, { phase: readSiblings });
    // 只有读口或参数不被支持才退回这一类。超时、限流后仍接着读全部几类。
    allRuns = Live.watch('automation/runs', { exclude: 'excerpt' }, { phase(st) {
      const status = st.meta?.status;
      if ([400, 404, 405, 422].includes(status)) { setTimeout(() => allRuns?.stop()); others = null; }
      else others = R.page(st.data, viewer);
      if (state) draw();
    } });
    Live.watch('automation', {}, { phase(st) { board = st; if (state) draw(); } });
  });
})();
