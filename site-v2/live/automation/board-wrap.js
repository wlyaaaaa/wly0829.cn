// Only the agents and automation boards load this.
(() => {
  'use strict';
  const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' });
  // The browser's dictionary does not know some of the terms used on these boards.
  const phrases = /(派活程序|旧扣时|都查压缩线|压缩线|那一刻|结束的时刻|技能读取|电脑空出来|空出来|没算进来|接着跑|同一问题|回读|时刻|算准|记下|看不出|本机|摘要|云端|没有|每次|叫醒|次数|为准|重置|登录|回执|远控|台式机|[零〇一二两三四五六七八九十百千万亿]+\p{Script=Han})/u;
  const dateTime = /(?:(?<![\w/.-])(?:\d{4}-)?\d{1,2}-\d{1,2}(?![\w/.-])|\d{1,2}[ \t]*月[ \t]*\d{1,2}[ \t]*日)(?:[ \t]+(?:周[日一二三四五六][ \t]+)?\d{1,2}:\d{2}(?::\d{2})?)?|(?<![\d:])\d{1,2}:\d{2}(?::\d{2})?(?![\d:])/u;
  const wordsRun = /[「“（《]?\p{Script=Han}+(?=(?:约|第)[ \t]*\d)|(?:约[ \t]*)?\d{1,2}(?:点|时)(?:\d{1,2}分)?(?:上线|开工|开跑)?|(?<![\w./-])(?:第[ \t]*|(?:Claude|Codex|Antigravity)[ \t]+)?\d+(?:,\d{3})*(?:\.\d+)?[ \t]*(?:小时|分钟|\p{Script=Han})|[「“（《]?\p{Script=Han}+/u;
  const runs = new RegExp(`(?:(${dateTime.source})|${wordsRun.source})([，。；：、！？）」”》]*)`, 'gu');
  const leading = /^[原新旧总各每该已未再又都也还才就不没被把将从向对另仍均并]$/u;
  const unit = text => `<span class="board-word">${text}</span>`;
  function words(text, tail) {
    if (!/^\p{Script=Han}+$/u.test(text)) return [text + tail];
    const parts = text.split(phrases).flatMap((part, i) => i % 2 ? [part] : [...segmenter.segment(part)].map(x => x.segment));
    const grouped = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i], prev = grouped.at(-1), next = parts[i + 1];
      if (leading.test(part) && next && next.length <= 5) grouped.push(part + parts[++i]);
      else if (part.length === 1 && prev && prev.length <= 5) grouped[grouped.length - 1] += part;
      else if (part.length === 1 && next) grouped.push(part + parts[++i]);
      else grouped.push(part);
    }
    grouped[grouped.length - 1] += tail;
    return grouped;
  }
  const html = value => value.replace(/<span\b[^>]*class="(?:ag-keep|ag-heat-unit|au-nobr|live-unit|board-date)[^"]*"[^>]*>[^<]*<\/span>|<[^>]*>|&[\w#]+;|[^<&]+|./gs, text => {
    if (/^[<&]/.test(text)) return text;
    const chunks = [];
    let end = 0;
    for (const match of text.matchAll(runs)) {
      const [whole, date, tail] = match, start = match.index, gap = text.slice(end, start);
      end = start + whole.length;
      // Let a date move to the next line on its own, including after prefixes such as 下次.
      if (date) {
        if (gap) chunks.push({ text: gap });
        chunks.push({ text: whole, date: true });
        continue;
      }
      const lastRun = !text.slice(start + whole.length).trim();
      const opener = /^[「“（《]/.test(whole) ? whole[0] : '';
      const groups = words(whole.slice(opener.length, whole.length - tail.length), tail);
      groups[0] = opener + groups[0];
      if (lastRun && groups.length > 1 && groups.at(-1).length - tail.length <= 2) {
        const last = groups.pop();
        groups[groups.length - 1] += last;
      }
      // A short ending can also belong to a label with Latin letters, such as "AI 加字。".
      if (lastRun && groups.length === 1 && chunks.at(-1)?.word && /^[ \t]*(?:[A-Za-z]{1,12}[ \t]+)?$/.test(gap)
          && (whole.length - tail.length <= 2 || /^\d/.test(whole))) {
        chunks.at(-1).text += gap + whole;
      } else {
        if (gap) chunks.push({ text: gap });
        chunks.push(...groups.map(text => ({ text, word: true })));
      }
    }
    return chunks.map(chunk => chunk.date ? `<span class="board-date">${chunk.text}</span>` : chunk.word ? unit(chunk.text) : chunk.text).join('') + text.slice(end);
  });
  function prose(root, selector) {
    root.querySelectorAll(selector).forEach(el => el.classList.add('board-keep'));
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let node; (node = walk.nextNode());) {
      const parent = node.parentElement;
      if ((/\p{Script=Han}/u.test(node.data) || dateTime.test(node.data)) && parent.closest(selector)
          && !parent.closest('svg, script, pre, code, .board-word, .board-date, .ag-keep, .ag-status-word, .ag-rule-part, .live-unit, .au-nobr, [aria-hidden=true]')) nodes.push(node);
    }
    const range = document.createRange();
    for (const node of nodes) {
      range.selectNode(node);
      const escaped = window.LiveUI.esc(node.data);
      const wrapped = html(escaped);
      if (wrapped !== escaped) node.replaceWith(range.createContextualFragment(wrapped));
    }
  }
  window.LiveBoardWrap = { html, prose };
})();
