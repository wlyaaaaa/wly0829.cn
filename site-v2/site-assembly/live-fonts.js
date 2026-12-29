/* 组装时填入静态字集和各段补字表。只给正文中首次出现的额外字符接样式，
   具体字重和 128 码位一片的 WOFF2 仍由浏览器按 unicode-range 选择。 */
(() => {
  const core = new Set(__CORE__);
  const sheets = __SHEETS__;
  function include(text) {
    for (const char of text) {
      if (core.has(char) || char <= ' ') continue;
      const part = Math.floor(char.codePointAt(0) / __BLOCK__);
      const href = sheets[part];
      if (!href) continue;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      delete sheets[part];
      link.addEventListener('error', () => { link.remove(); sheets[part] = href; }, { once: true });
      document.head.append(link);
    }
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.parentElement?.matches('script,style,noscript')) include(node.data);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.matches('input,textarea')) include(node.value + node.placeholder);
      for (const child of node.childNodes) visit(child);
    }
  }
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') {
        for (const node of record.addedNodes) visit(node);
      } else visit(record.target);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributeFilter: ['value', 'placeholder'] });
  document.addEventListener('input', event => {
    if (event.target.matches('input,textarea')) include(event.target.value);
  });
  visit(document.body);
})();
