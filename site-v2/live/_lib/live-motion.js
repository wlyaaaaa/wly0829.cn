(() => {
  const path = url => new URL(url).pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
  const on = pseudo => document.getAnimations().filter(a => a.effect?.pseudoElement === pseudo);
  const length = a => Number(a.effect.getTiming().duration) || 0;
  const longest = list => list.reduce((best, a) => (!best || length(a) > length(best) ? a : best), null);
  // 从返回缓存回到首页时不放跨页过场，点开时长到一半的板由全站 motion.js 快速缩回（M432、M1787）；下面只管重新载入的首页。
  addEventListener('pagereveal', ({ viewTransition: transition }) => {
    const source = window.navigation?.activation?.from?.url;
    if (!transition || !source || new URL(source).origin !== location.origin) return;
    const from = path(source), to = path(location.href);
    const chat = from === '/live/chats/' && to === '/live/chat/';
    const back = to === '/live/' && ['/live/computer/', '/live/backups/'].includes(from);
    if (!chat && !back) return;

    const root = document.documentElement;
    if (chat) {
      // 会话整页的进入动画照常跑。展开的新页只覆盖在底色上，下面不再透出上一页列表。
      root.classList.add('live-chat-arrival');
      const clear = () => root.classList.remove('live-chat-arrival');
      transition.finished.then(clear, clear);
    } else if (back) {
      const speed = Number(getComputedStyle(root).getPropertyValue('--mo-speed')) || 1;
      // 收回途中旧页保持实底，只在最后 80ms 软换成卡片：不留半透明重影，也不一帧硬换。
      transition.ready.then(() => {
        const old = on('::view-transition-old(root)'), move = longest(old);
        const fade = old.find(a => a !== move && a.effect.getKeyframes().some(k => 'opacity' in k));
        const soft = Math.min(length(move), 80 * speed);
        fade?.effect.updateTiming({ delay: length(move) - soft, duration: soft });
      }, () => {});
    }
  });
})();
