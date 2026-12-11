// 可见时才订阅；收起订阅后，保留页面已经画出来的曲线。
window.watchComputerChartViewport = function (groups, subscribe) {
  const subscriptions = new Map(groups.map(group => [group, { targets: new Set(), lastRead: -Infinity }]));
  const visible = new Set();
  const observed = new Set();
  let printing = false;
  let observer;
  function observe() {
    if (typeof IntersectionObserver !== 'function') return;
    observer?.disconnect();
    observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!observed.has(target)) continue;
        if (isIntersecting) visible.add(target);
        else visible.delete(target);
      }
      update();
    }, { rootMargin: `0px 0px ${scrollY ? innerHeight : 0}px 0px` });
    observed.forEach(target => observer.observe(target));
  }
  observe();
  if (!scrollY) window.addEventListener('scroll', observe, { once: true, passive: true });

  function update() {
    for (const [group, state] of subscriptions) {
      clearTimeout(state.resume);
      state.resume = null;
      if (observer && !printing && ![...state.targets].some(target => visible.has(target))) {
        if (state.pending) {
          const remaining = state.pending - Date.now();
          if (remaining > 0) { state.resume = setTimeout(update, remaining); continue; }
          state.pending = null;
        }
        state.watch?.stop();
        state.watch = null;
      } else if (!state.watch && !state.starting) {
        const delay = 60000 - (Date.now() - state.lastRead);
        if (delay > 0 && !printing) state.resume = setTimeout(update, delay);
        else {
          const startedAt = Date.now();
          state.starting = true;
          // 滚出视野时，第一读还在路上就留着订阅，等它回来（最多等一次读数的时限），免得回包被丢掉
          state.pending = startedAt + window.Live.readWait;
          state.watch = subscribe(group, ready => {
            // 首读没拿到结果就退订的，滚回来可以接着读。
            if (!ready) return;
            state.lastRead = Date.now();
            if (state.pending) {
              state.pending = null;
              if (state.resume) update();
            }
          }, startedAt);
          state.starting = false;
        }
      }
    }
  }
  function beforePrint() { printing = true; update(); }
  function afterPrint() { printing = false; update(); }
  window.addEventListener('beforeprint', beforePrint);
  window.addEventListener('afterprint', afterPrint);
  function stopGroup(state) {
    clearTimeout(state.resume);
    state.watch?.stop();
  }
  return {
    // 切档只重开范围变了的组，固定档组照旧等回包、刷新。
    resetGroups(changed) {
      for (const [group, state] of subscriptions) if (changed(group)) {
        stopGroup(state);
        subscriptions.set(group, { targets: state.targets, lastRead: -Infinity });
      }
    },
    targets(getTargets) {
      const next = new Set();
      for (const [group, state] of subscriptions) {
        state.targets = new Set(getTargets(group));
        for (const target of state.targets) next.add(target);
      }
      for (const target of observed) if (!next.has(target)) {
        observer?.unobserve(target);
        observed.delete(target);
        visible.delete(target);
      }
      let added = false;
      for (const target of next) if (!observed.has(target)) {
        added = true;
        observed.add(target);
        observer?.observe(target);
      }
      if (!observer || !added) update();
    },
    stop() {
      observer?.disconnect();
      window.removeEventListener('scroll', observe);
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
      for (const state of subscriptions.values()) stopGroup(state);
      subscriptions.clear();
    },
  };
};
