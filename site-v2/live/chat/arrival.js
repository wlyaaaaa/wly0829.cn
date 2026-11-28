(() => {
  const root = document.documentElement;
  let held, releasing;
  addEventListener('pagereveal', event => {
    const from = window.navigation?.activation?.from?.url ?? document.referrer;
    if (!event.viewTransition || !from) return;
    const source = new URL(from, location.href);
    if (source.origin !== location.origin) return;
    const chat = root.classList.contains('chat-resolving') && /^\/live\/(?:chats|issue|ledger|automation|tasks?)(?:\/|$)/.test(source.pathname);
    const run = root.classList.contains('run-resolving') && source.pathname === '/live/issue/';
    if (!chat && !run) return;
    const transition = held = event.viewTransition;
    root.classList.add('chat-source-hold');
    const clear = () => { held = null; root.classList.remove('chat-source-hold'); };
    transition.finished.then(clear, clear);
    transition.ready.catch(() => {});
    // 详情等数据期间保留旧快照，页面本身仍走共用的揭页和出现动效。
    event.stopImmediatePropagation();
    dispatchEvent(new Event('pagereveal'));
  });
  window.LiveChatArrival = {
    show(hero) {
      root.classList.remove('run-resolving');
      if (!held || releasing === held) return;
      const transition = releasing = held;
      requestAnimationFrame(() => {
        const entrance = hero.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime));
        Promise.allSettled(entrance.map(animation => animation.finished)).then(() => transition.skipTransition());
      });
    },
    replace(url) {
      if (held) {
        // 这一页只找去处。出站时不要用它尚未显示的内容覆盖正在显示的来源画面。
        const style = document.createElement('style');
        style.textContent = '@view-transition { navigation: none }';
        document.head.append(style);
      }
      location.replace(url);
    },
  };
})();
