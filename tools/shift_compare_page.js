/* Read and stabilize the rendered page in the disposable visitor context. */
(() => {
  const ready = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const ids = new WeakMap();
  const key = element => {
    if (!element || element === document.body) return 'body';
    if (ids.has(element)) return ids.get(element);
    const name = element.localName;
    let ordinal = 1;
    for (let prev = element.previousElementSibling; prev; prev = prev.previousElementSibling) {
      if (prev.localName === name) ordinal++;
    }
    const value = element.id && document.getElementById(element.id) === element
      ? '#' + element.id : key(element.parentElement) + '/' + name + '[' + ordinal + ']';
    ids.set(element, value);
    return value;
  };
  const visible = element => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && element.checkVisibility({visibilityProperty: true});
  };
  const rect = (element, offset) => {
    const {x, y, width, height} = element.getBoundingClientRect();
    return [x + scrollX, y + offset, width, height].map(n => Math.round(n * 4) / 4);
  };
  const label = element => {
    const name = element.getAttribute('aria-label') || element.getAttribute('alt') ||
      element.querySelector(':scope > h1,:scope > h2,:scope > h3,:scope > th')?.textContent ||
      element.innerText || element.id || element.getAttribute('class') || element.localName;
    return name.trim().replace(/\s+/g, ' ').slice(0, 78);
  };
  const control = 'button,a,input,select,textarea,summary,[role=button],[role=tab]';
  function measure(offset, onlyScreen) {
    const rows = {};
    for (const element of document.body.querySelectorAll('*')) {
      const words = [...element.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
      if (!words.length && !element.matches(control + ',canvas,img,svg,section,article,table,header,nav,main')) continue;
      if (!visible(element)) continue;
      const box = rect(element, offset);
      if (onlyScreen && (box[1] + box[3] <= offset || box[1] >= offset + innerHeight)) continue;
      const row = {label: label(element), box};
      // Range rects represent rendered fragments, including text inside a wrapped button.
      const text = element.matches(control) ? [element] : words;
      if (text.length) {
        const centers = [];
        const range = document.createRange();
        for (const node of text) {
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (!r.width || !r.height) continue;
            const center = r.top + r.height / 2;
            if (!centers.some(y => Math.abs(y - center) < Math.max(3, r.height * .35))) centers.push(center);
          }
        }
        if (centers.length) row.lines = centers.length;
        row.text = (element.matches(control) ? element.innerText : words.map(n => n.textContent).join(' '))
          ?.trim().replace(/\s+/g, ' ').slice(0, 180);
      }
      rows[key(element)] = row;
    }
    return rows;
  }
  const animations = () => document.getAnimations().filter(a => a.effect?.target instanceof Element);
  const frames = a => a.effect.getKeyframes().map(({computedOffset, offset, ...frame}) => frame);
  // Keep finite entrance animations after their browser timeline drops them.
  const played = new Set();
  addEventListener('animationstart', event => {
    for (const a of event.target.getAnimations()) {
      if (a.animationName === event.animationName && (a.effect.pseudoElement || '') === event.pseudoElement) played.add(a);
    }
  }, true);
  const canvasDraws = new WeakMap();
  for (const type of [CanvasRenderingContext2D, WebGLRenderingContext, WebGL2RenderingContext]) {
    for (const name of ['clearRect', 'drawImage', 'putImageData', 'fill', 'stroke', 'drawArrays', 'drawElements']) {
      const original = Object.getOwnPropertyDescriptor(type.prototype, name)?.value;
      if (!original) continue;
      type.prototype[name] = function (...args) {
        const now = performance.now();
        const last = canvasDraws.get(this.canvas);
        if (!last || now - last.time > 5) canvasDraws.set(this.canvas, {time: now, frames: (last?.frames || 0) + 1});
        return original.apply(this, args);
      };
    }
  }
  // These global entrance cues can overlap differently while assets finish.
  // The settled frame and the normal launch review cover them.
  const entrance = new Set(['mo-rise', 'mo-safe', 'live-swap', 'fog-clear', 'live-header-gray', 'lamp-pop']);
  const seen = new Map();
  function note() {
    for (const a of new Set([...played, ...animations()])) {
      const element = a.effect?.target;
      if (!element?.isConnected || a instanceof CSSTransition || !visible(element) ||
          entrance.has(a.animationName) || element.closest('.mo-dust')) continue;
      const timing = a.effect.getTiming();
      const keyframes = frames(a);
      const values = keyframes.map(({easing, composite, ...properties}) => JSON.stringify(properties));
      const scrollDriven = a.timeline && a.timeline !== document.timeline;
      // Untitled one-off JS tweens may be created while live rows enter and disappear.
      if (!a.animationName && !a.id && !scrollDriven && Number.isFinite(timing.iterations)) continue;
      const name = a.animationName || a.id || 'Web Animations';
      const id = key(element) + '@' + (a.effect.pseudoElement || '') + ':' + name;
      const moving = !!a.playbackRate && (
        a.playState === 'running' || (a.playState === 'finished' && played.has(a))
      ) && new Set(values).size > 1;
      seen.set(id, {element, name, moving: moving || seen.get(id)?.moving || false,
        timing: [timing.duration, String(timing.iterations), timing.direction, timing.easing, a.playbackRate, keyframes]});
    }
  }
  async function observe(offset) {
    await ready();
    note();
    const rows = {};
    for (const [id, {element, ...row}] of seen) {
      if (element.isConnected && visible(element)) rows[id] = {...row, label: label(element), box: rect(element, offset)};
    }
    for (const canvas of document.querySelectorAll('canvas')) {
      if (!visible(canvas)) continue;
      const moving = (canvasDraws.get(canvas)?.frames || 0) >= 3;
      rows[key(canvas) + '@canvas'] = {label: label(canvas), box: rect(canvas, offset), name: '画布', moving};
    }
    return rows;
  }
  async function freeze() {
    for (let pass = 0; pass < 2; pass++) {
      for (const a of animations()) {
        if (a.timeline !== document.timeline) continue;
        const timing = a.effect.getComputedTiming();
        if (Number.isFinite(timing.endTime)) {
          if (a.playState === 'running' && a.playbackRate) a.finish();
        } else {
          a.pause();
          a.currentTime = timing.delay + .25 * Number(timing.duration || 0);
        }
      }
      await ready();
    }
  }
  async function scroll(y) {
    scrollTo({top: y, left: 0, behavior: 'instant'});
    await ready();
    return [scrollY, document.documentElement.scrollHeight, innerHeight];
  }
  function eager() {
    document.querySelectorAll('img[loading=lazy]').forEach(i => i.loading = 'eager');
  }
  window.visualCompare = {measure, observe, freeze, scroll, eager, note};
})();
