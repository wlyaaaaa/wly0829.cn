(() => {
  'use strict';
  const colors = ['green', 'blue', 'yellow', 'red', 'gray'];
  // 自动任务的灯按全部后台 AI 算，后端给 level、why、attention_count。没有有效灯色时只亮灰灯。
  // 访客版的 why 可能被换成能公开的说法或省掉，省掉时只亮灯、不写那句。
  function lamp(data, offline = false) {
    if (!offline && colors.includes(data?.level)) {
      return { level: data.level, why: data.why || '', attention: Number.isInteger(data.attention_count) ? data.attention_count : null };
    }
    return { level: 'gray', why: '', attention: null };
  }
  const kinds = { scheduled: '定时', repair: '修毛病', routine: '例行', other: '后台' };
  // 小标：“定时 · Codex”“修毛病 · Sol”“例行 · Claude”，软件名和型号照数据写。
  function tag(kind, who, esc) {
    const name = kinds[kind];
    if (!name) return '';
    return `<span class="auto-tag" data-kind="${esc(kind)}">${name}${who ? ` · ${esc(who)}` : ''}</span>`;
  }
  const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
  const single = /^\p{Script=Han}$/u;
  const keep = word => `<span class="live-unit">${word}</span>`;
  const markup = /<span\b[^>]*class="[^"\n]*\b(?:live-unit|au-nobr|iss-nowrap|task-phrase|ah-keep)\b[^"\n]*"[^>]*>[^<]*<\/span>|<[^>]*>|&[\w#]+;/;
  const dates = /\d{1,2}[ \t]*月[ \t]*\d{1,2}[ \t]*日(?:[ \t]*(?:北京时间[ \t]*)?\d{1,2}:\d{2}(?::\d{2})?)?|(?<![\w-])(?:\d{4}-)?\d{1,2}-\d{1,2}(?![\w-])(?:[ \t]+(?:周[一二三四五六日][ \t]+)?\d{1,2}:\d{2}(?::\d{2})?)?|(?<![\w:])\d{1,2}:\d{2}(?::\d{2})?(?![\w:])/;
  const amounts = /第[ \t]*\d+[ \t]*轮|\d+(?:[.,]\d+)?[ \t]*(?:小时(?:[ \t]*\d+[ \t]*分(?:钟)?)?|分钟|分|秒|轮|次|件|条|项|份|天|处|个|[KMG]i?B)|\b[A-Z][ \t]*盘/;
  const phrases = /这次(?:没读到|读不到)|不完整|看得到|几点跑|随时派|备份|完成|自己开工|下一次开工|自动接活|计划任务|定时任务|自己|收到|当时|采集|软件|下载目录|验收|太久|回复/;
  const unitsFor = parts => new RegExp(`(${parts.map(part => part.source).join('|')})`, 'gu');
  const baseUnits = [markup, dates, amounts, phrases, /（[^（）\n]{1,10}）/];
  const units = unitsFor(baseUnits);
  const rowUnits = unitsFor([...baseUnits, /入口核对|要(?:你|本人)定|修不住/, /(?<![\w/\\:.-])[A-Za-z]{2,12}(?![\w/\\:.-])/, /[ \t]+›/]);
  // 先保护完整日期和短语，再切普通中文。长英文、地址和路径仍由原容器换行。
  const wrap = (html, pattern, at) => html.split(pattern).map((part, index) => index % 2
    ? (/^[<&]/.test(part) ? part : part.endsWith('›') ? '&nbsp;›' : keep(part)) : part.replace(/\p{Script=Han}{2,}/gu, run => wordsIn(run, at))).join('');
  // at 传 'narrow'：只在宽不到 1920 时切词，横屏原样不动（经过卡标题、怎么干页页底）
  const keepWords = (html, at) => at === 'narrow' && wide ? html : wrap(html, units, at);
  const keepRowWords = (html, at) => wrap(html, rowUnits, at);
  // 只把日期时刻包成不断开的一块，别的字照原样折（M1584：“12-｜07 23:15”）
  const dateUnits = unitsFor([markup, dates]);
  const keepDates = html => html.split(dateUnits).map((part, i) => i % 2 && !/^[<&]/.test(part) ? keep(part) : part).join('');
  // 分词把一个词切进前后两段（“并回｜读了”）时，前一段的末字挪到后一段，这个词不拆开（M1584）
  // 浏览器分词切错的两字词，碰到新的往这里加
  const torn = new Set(['回读']);
  const mend = segments => segments.forEach((segment, i) => { const prev = segments[i - 1];
    if (prev?.length > 1 && torn.has(prev.at(-1) + segment[0])) { segments[i - 1] = prev.slice(0, -1); segments[i] = prev.at(-1) + segment; } });
  // 常领着后一个词的单字：分词切成单字时跟后面的词走，“追加原报告”断成“追加／原报告”，不断成“追加原／报告”（M1566）
  const lead = /^[原新旧总各每该已未再又都也还才就不没被把将从向对另仍均并]$/u;
  function group(segments, led) {
    const words = [];
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i], prev = words.at(-1), next = segments[i + 1];
      if (led && lead.test(segment) && next && next.length < 6) words.push(segment + segments[++i]);
      else if (prev && prev.length + segment.length <= 6 && (single.test(segment) || single.test(prev))) words[words.length - 1] += segment;
      else words.push(segment);
    }
    return words.map(keep).join('<wbr>');
  }
  // 横屏（页面宽 1920 起，含 4K 横屏）照原来的切法，窄窗的修法不带过去（本人 12-01 15:36「竖屏不能反过来影响横屏展示」）：
  // 宽不到 1920 才用上面的单字规则。两处是横屏本身拆词的修法，各自传 at：总览“上次结果”传 'led'，横屏也用单字规则（修“本｜人版”“记｜录”）；
  // 经过卡原来横屏整段按字折，传 'fine'，横屏只在分出的词里不断开（修“仍有一｜项”“条件不｜足”），词和词之间照旧能断。
  // 宽窄由这里存着：加载时取一次，变化事件后约 300 毫秒确认真变了才改，再调各页用 onWideChange 交来的重画入口；
  // 排版一律用存着的，不现场量宽。整页截图时视口会一闪而过地变宽变窄，别的路径那一刻重画也切不到另一套。
  // 计划任务页没有不带数据的重画入口，等下一次刷新读数。
  const wideScreen = matchMedia('(width >= 1920px)'), redraws = [];
  let wide = wideScreen.matches, settling;
  wideScreen.addEventListener('change', () => { clearTimeout(settling); settling = setTimeout(() => { if (wideScreen.matches !== wide) { wide = wideScreen.matches; redraws.forEach(redraw => redraw()); } }, 300); });
  const onWideChange = redraw => redraws.push(redraw);
  // 前台只设到北京午夜的一个闹钟。恢复页面时先算日期，再让共用轮询补读。
  function onDayChange(redraw) {
    const beijing = () => Date.now() + 8 * 3600000;
    let day = Math.floor(beijing() / 86400000), timer;
    function sync() {
      clearTimeout(timer);
      if (document.hidden) return;
      const now = beijing(), next = Math.floor(now / 86400000);
      timer = setTimeout(sync, 86400000 - now % 86400000);
      if (next !== day) { day = next; redraw(); }
    }
    document.addEventListener('visibilitychange', sync, true);
    window.addEventListener('pageshow', sync);
    sync();
  }
  function wordsIn(part, at) {
    if (part.length <= 4) return keep(part);
    const segments = Array.from(segmenter.segment(part), ({ segment }) => segment);
    if (at === 'led') mend(segments);
    if (at === 'fine' && wide) return segments.map(keep).join('<wbr>');
    return group(segments, at === 'led' || !wide);
  }
  function settingNotices() {
    let current, pending;
    const clear = () => { current?.close(); current = pending = null; };
    return {
      clear,
      waiting: id => pending === id,
      start(id) { clear(); pending = id; current = window.SiteNotice('正在保存…'); },
      finish(state, text) {
        pending = null;
        if (!text) { clear(); return; }
        const notice = current ||= window.SiteNotice(text);
        notice.set(state, text);
        return (next, heading) => { if (current === notice) notice.set(next, heading); };
      },
    };
  }
  // 没收到写入结果，只能等一次新读数来核对。暂停同时比对时刻。
  function settingReadback(update, setting, want, when) {
    const { mode, until_at: until } = setting || {};
    if (!['on', 'off', 'paused'].includes(mode) || mode === 'paused' && want.until && !until) return;
    const stamp = value => typeof value === 'number' ? value * 1000 : Date.parse(value);
    if (mode === want.mode && (!want.until || stamp(until) === stamp(want.until))) { update?.('ok', '已保存'); return; }
    const current = mode === 'paused' ? until ? `暂停到 ${when(typeof until === 'number' ? new Date(stamp(until)).toISOString() : until)}` : '暂停中'
      : { on: '开着', off: '关着' }[mode];
    update?.('fail', `最新读数还是${current}`);
  }
  function retrying(reading) {
    const status = reading?.meta?.status;
    return !!reading && !reading.offline && !reading.publicPaused && !reading.meta?.withdrawn && !reading.meta?.publicationRevoked
      && (reading.warming || status === 0 || status === 408 || status === 429 || status >= 500
        || status >= 200 && status < 400 && reading.fallbackNote && reading.meta?.source !== 'fallback');
  }
  const staleAt = reading => reading?.data && retrying(reading) ? reading.shownAt || reading.meta?.at : '';
  function reading(seen, key, value, at) {
    if (value != null && value !== '') {
      if (at) seen.set(key, [value, at]);
      return [value, null];
    }
    return seen.get(key) || [null, null];
  }
  const readingNote = at => at ? `（${window.LiveUI.time(at)} 的数）` : '';
  // 看实际显示的字段。工程名、原回复信息可以单独收起，剩下的文字是否改写另算。
  function resultTag(row, key, viewer, html, what = '这一轮的结果', firstOnly = false) {
    const U = window.LiveUI;
    if (!html || html.includes('class="trust-note live-mark live-mark--rewritten') || U.visitorWholeHidden(row, '$')) return '';
    // 列表和单轮标题只取首句，正好就是“发生了什么”时用这一句自己的签。
    if (firstOnly && key === 'summary' && row.three?.happened) {
      const sentence = s => s.trim().replace(/[。．.！!？?；;]+$/, '');
      if (sentence(html) === sentence(U.fieldHtml(row.three.happened, { name: '发生了什么', kind: viewer }))) {
        const mark = resultTag(row, 'three.happened', viewer, html, what);
        if (mark) return mark;
      }
    }
    const hidden = row.visitor_hidden_fields?.[key];
    // 只摘了开头时，能确定在这里的是翻译官的工程名前缀。后文的签留在全文旁。
    const part = hidden === '工程名' || !firstOnly && hidden === '原回复信息'
      ? U.hiddenReadingTag(hidden, viewer, `这条结果里的${hidden}只有本人能看到。`, '访客看不到' + hidden)
      : U.itemAmountTag(row, key, viewer, firstOnly);
    // 列表只露出结果开头，若结果和首句都已确认改写，签说明这一轮的结果，不断言哪些字改了。
    const preview = firstOnly && key === 'summary' && !row.subject?.title &&
      U.visitorFieldKind(row, key) === 'rewritten' && U.visitorFieldKind(row, 'three.happened') === 'rewritten' &&
      U.fieldHtml(row.summary, { kind: viewer }).startsWith(html.replace(/…$/u, ''));
    if (html.includes('class="trust-note live-mark live-mark--reworded')) return part;
    return part + U.visitorLabel(row, key, preview || firstOnly && key === 'summary' ? '这一轮的结果摘要' : what, viewer);
  }
  // 备用型号跟着任务走。停等条的 fallback_works 只说明有任务被接手，不一定是新消息。
  function reviewBackup(p, category) {
    if (!p.fallback_works || category?.id !== 'message-review' || p.categories?.includes(category.id)
        || ['off', 'paused'].includes(category.setting?.mode) || p.provider !== category.provider) return '';
    const backup = category.fallback;
    const who = backup?.model && [backup.model, backup.effort].filter(Boolean).map(window.LiveUI.esc).join(' · ');
    return who ? `当前由 ${who} 代看新消息` : '当前由后备模型代看新消息';
  }
  window.AutomationPresentation = { reviewBackup, lamp, tag, kinds, keepWords, keepRowWords, keepDates, onWideChange, onDayChange, settingNotices, settingReadback, retrying, staleAt, reading, readingNote, resultTag };
})();
