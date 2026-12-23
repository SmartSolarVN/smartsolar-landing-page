/* Home page carousels: finished projects ([data-proj]) and Facebook reels ([data-social]).
   Both are plain scroll-snap rows, so they still work by swiping if this file doesn't load. */
(function () {
  "use strict";
  function init(root, key) {
    var track = root.querySelector("[data-" + key + "-track]");
    if (!track) return;
    var cards = track.querySelectorAll("[data-" + key + "-card]");
    var prev = root.querySelector("[data-prev]"), next = root.querySelector("[data-next]");
    var bar = root.querySelector("[data-bar]"), dots = root.querySelectorAll("[data-dot]");
    function step() {
      return cards.length > 1 ? cards[1].getBoundingClientRect().left - cards[0].getBoundingClientRect().left : track.clientWidth;
    }
    function go(left) {
      var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      track.scrollTo({ left: left, behavior: calm ? "auto" : "smooth" });
    }
    function sync() {
      var max = Math.max(0, track.scrollWidth - track.clientWidth), atEnd = track.scrollLeft >= max - 2;
      var i = Math.max(0, Math.min(cards.length - 1, Math.round(track.scrollLeft / step())));
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = atEnd;
      if (bar) bar.style.width = Math.max(20, Math.min(100, Math.round((track.scrollLeft + track.clientWidth) / track.scrollWidth * 100))) + "%";
      /* several cards fit on wide screens, so the last one never reaches the left edge */
      if (atEnd && max > 0) i = cards.length - 1;
      dots.forEach(function (d, k) { d.setAttribute("aria-current", String(k === i)); });
    }
    if (prev) prev.addEventListener("click", function () { go(track.scrollLeft - step()); });
    if (next) next.addEventListener("click", function () { go(track.scrollLeft + step()); });
    dots.forEach(function (d, k) { d.addEventListener("click", function () { go(k * step()); }); });
    track.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    sync();
  }
  ["social", "proj"].forEach(function (key) {
    document.querySelectorAll("[data-" + key + "]").forEach(function (root) { init(root, key); });
  });
})();
