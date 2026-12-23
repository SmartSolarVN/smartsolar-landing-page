/* Language switcher: keep the reader's place. The header link already points at the same page in the
   other language; on click this adds the section in view. Most ids are the same in both languages,
   the ones that differ are paired here. */
(function () {
  "use strict";
  var PAIRS = [["quy-trinh", "how-it-works"], ["mang-xa-hoi", "social"], ["tinh-tiet-kiem", "savings"]];
  var toEn = document.documentElement.lang !== "en", from = toEn ? 0 : 1;
  function counterpart(id) {
    for (var i = 0; i < PAIRS.length; i++) if (PAIRS[i][from] === id) return PAIRS[i][1 - from];
    return id;
  }
  function currentSection() {
    var line = window.innerHeight * 0.35, best = "";
    document.querySelectorAll("section[id], main [id].block, #du-an").forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top <= line && r.bottom > line) best = el.id;
    });
    return best;
  }
  document.querySelectorAll('a[hreflang="en"], a[hreflang="vi"]').forEach(function (a) {
    var base = a.getAttribute("href").split("#")[0];
    a.addEventListener("click", function () {
      var id = window.scrollY > 200 ? currentSection() : "";
      a.setAttribute("href", base + (id ? "#" + counterpart(id) : ""));
    });
  });
})();
