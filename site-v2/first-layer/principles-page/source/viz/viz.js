/* 原理页的示意图各是一个文件，组装时和别的图一样改成 OSS 地址；衬底按 viewBox 先占好位，图到了页面不跳。
   第一屏总图在页头预取，当前屏的图齐后先取下面一张，其余滑到附近再取；取回来内联进衬底，让页面字体和动效接管。
   慢就一直等，不设超时；真失败才隔 1、2.5、5 秒重取，和页眉 topbar.js 对图片的做法一样。
   第一屏总图、第 4 节、第 10 节压缩图和结尾环的动效，图到了、进入视野播一遍。 */
(function () {
  "use strict";

  var hooks = {};

  // 第一屏总图
  hooks["viz-overview"] = function (ov) {
    if (!("IntersectionObserver" in window) || !ov.getAnimations) return;
    ov.classList.add("ov-armed", "ov-live");
    // 绿灯呼吸对齐页眉小绿灯的相位：页眉有 lamp-breathe 就照它，没有就从页面打开算起
    var syncBreath = function () {
      var phase = document.timeline.currentTime;
      var head = document.querySelector(".brand__lamp");
      (head && head.getAnimations ? head.getAnimations() : []).forEach(function (a) {
        if (a.animationName === "lamp-breathe" && a.currentTime >= 0) phase = a.currentTime;
      });
      ov.getAnimations({ subtree: true }).forEach(function (a) {
        if (a.animationName === "ov-breathe") a.currentTime = phase % 3400;
      });
    };
    // 开场等页面自己的入场动画停稳：至少 0.6 秒，页面上还在跑的有限动画和过渡也要跑完，最多等 1.5 秒
    var settle = function (go) {
      var busy = document.getAnimations().filter(function (a) {
        var t = a.effect && a.effect.target;
        return a.playState === "running" && !(t && ov.contains(t)) && a.effect.getComputedTiming().endTime !== Infinity;
      }).map(function (a) { return a.finished.catch(function () {}); });
      var wait = Promise.all(busy.concat([new Promise(function (r) { setTimeout(r, 600); })]));
      Promise.race([wait, new Promise(function (r) { setTimeout(r, 1500); })]).then(go);
    };
    var play = function () {
      ov.classList.add("ov-play");
      // 保险：开场开始后 5 秒还没收尾（比如浏览器没跑动画），直接去掉待播，露出成品；播完了去掉也看不出差别
      setTimeout(function () { ov.classList.remove("ov-armed", "ov-play"); }, 5000);
    };
    var played = false;
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!played && en.isIntersecting && en.intersectionRatio >= 0.3) {
          played = true;
          settle(play);
        }
        ov.classList.toggle("ov-paused", !en.isIntersecting);
        if (en.isIntersecting) syncBreath();
      });
    }, { threshold: [0, 0.3] }).observe(ov);
  };

  // 第 4 节两张图：露出两成时播一遍
  var diagrams = "IntersectionObserver" in window && new IntersectionObserver(function (entries, observer) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting || entry.intersectionRatio < 0.2) return;
      observer.unobserve(entry.target);
      entry.target.classList.replace("s4-ready", "s4-play");
    });
  }, { threshold: 0.2 });
  hooks["viz-s04"] = hooks["viz-s04-walls"] = function (figure, plate) {
    if (!diagrams) return;
    plate.classList.add("s4-ready");
    diagrams.observe(plate);
  };

  // 第 10 节压缩图：露出四分之一时画一遍；视口太矮时，滚到图就播
  hooks["viz-s10-compact"] = function (figure, compact) {
    if (!("IntersectionObserver" in window)) return;
    compact.classList.add("s10c-ready");
    var co = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var view = en.rootBounds;
        var plot = en.boundingClientRect;
        var cannotReachThreshold = view &&
          Math.min(view.width, plot.width) * Math.min(view.height, plot.height) < plot.width * plot.height * 0.25;
        if (en.intersectionRatio < 0.25 && !cannotReachThreshold) return;
        co.disconnect();
        compact.classList.replace("s10c-ready", "s10c-play");
      });
    }, { threshold: [0, 0.25] });
    co.observe(compact);
  };

  // 结尾那串环进入视口后淡入标签
  hooks["viz-chain-end"] = function (end) {
    if (!("IntersectionObserver" in window)) return;
    end.classList.add("is-armed");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.disconnect();
        setTimeout(function () { end.classList.remove("is-armed"); }, 700);
      });
    }, { threshold: 1, rootMargin: "0px 0px -18% 0px" });
    io.observe(end);
  };

  var delays = [1000, 2500, 5000];
  // 取回图、内联进衬底，再接上这张图的动效；接动效和放进图在同一拍里，第一帧就是待播的样子
  var load = function (plate, priority) {
    if (plate.firstElementChild || plate.hasAttribute("data-viz-state")) return;
    var figure = plate.parentNode, source = plate.getAttribute("data-src"), tries = 0;
    var attempt = function (url) {
      plate.setAttribute("data-viz-state", tries ? "retry" : "pending");
      fetch(url, { priority: priority }).then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.text();
      }).then(function (text) {
        plate.insertAdjacentHTML("afterbegin", text);
        plate.removeAttribute("data-viz-state");
        if (hooks[figure.id]) hooks[figure.id](figure, plate);
        schedule();
      }, function () {
        // 只有取图本身失败才重取；接动效出错不重取，免得同一张图放进去两遍
        if (tries >= delays.length) { plate.setAttribute("data-viz-state", "failed"); return; }
        setTimeout(function () {
          var retry = new URL(source, document.baseURI);
          retry.searchParams.set("image-retry", ++tries + "-" + Date.now());
          attempt(retry.href);
        }, delays[tries]);
      });
    };
    attempt(source);
  };

  var plates = document.querySelectorAll(".viz__plate[data-src]");
  if (!("IntersectionObserver" in window)) {
    plates.forEach(load);
    return;
  }
  var frame, moved = scrollY > 0;
  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(function () {
      frame = 0;
      var rows = Array.from(plates, function (plate) { return [plate, plate.getBoundingClientRect()]; });
      var visible = rows.filter(function ([, rect]) { return rect.bottom > 0 && rect.top < innerHeight; });
      visible.forEach(function ([plate]) { load(plate); });
      if (!plates[0]?.firstElementChild || visible.some(function ([plate]) { return !plate.firstElementChild; })) return;
      var next = rows.find(function ([, rect]) { return rect.top >= innerHeight; });
      if (next) load(next[0], "low");
      if (moved) rows.forEach(function ([plate, rect]) {
        if (rect.bottom > -900 && rect.top < innerHeight + 900) load(plate);
      });
    });
  }
  addEventListener("scroll", function () { moved ||= scrollY > 0; schedule(); }, { passive: true });
  addEventListener("resize", schedule);
  if (plates.length) load(plates[0]);
  schedule();
})();
