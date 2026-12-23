/* Electricity price tool for gia-dien/ and en/electricity-prices/.
 *
 * One file for both languages: the language comes from <html lang>. Tariff data lives here. The wording
 * lives in each page's <script id="page-text"> block and is edited at /admin/.
 * After changing G, run `npm run prerender` so the tariff view written into both pages'
 * HTML (for search engines and visitors without JavaScript) matches.
 * Outside a browser the pure render functions are exposed instead of touching the DOM.
 */
(function (root) {
  "use strict";

  /* ================= DATA =================
     tou rows: [normal, off-peak, peak] in VND/kWh excl. VAT
     cur = QĐ 2892/QĐ-BCT (01/11/2026); y2025 = QĐ 1279/QĐ-BCT (10/05/2025); y2024 = QĐ 2699/QĐ-BCT (11/10/2024)
     Voltage levels were restructured on 01/11/2026; old values use the closest previous level (noted in oldLv). */
  var INF = Infinity;
  var G = {
    residential: { kind: "tier",
      cur: [[100, 1901], [200, 2289], [400, 2894], [700, 3456], [INF, 3844]],
      y2025: [[50, 1984], [100, 2050], [200, 2380], [300, 2998], [400, 3350], [INF, 3460]],
      y2024: [[50, 1893], [100, 1956], [200, 2271], [300, 2860], [400, 3197], [INF, 3302]] },
    commercial: { kind: "tou", def: "lv", rows: [
      { id: "lv", cur: [3089, 1880, 5313], y2025: [3152, 1918, 5422], y2024: [3007, 1830, 5174], oldLv: "under6" },
      { id: "mv", cur: [2829, 1577, 4924], y2025: [2887, 1609, 5025], y2024: [2755, 1535, 4795], oldLv: "from22" }] },
    hotel: { kind: "tou", def: "lv", rows: [
      { id: "lv", cur: [1966, 1274, 3586], y2025: [3152, 1918, 5422], y2024: [3007, 1830, 5174], oldLv: "commercialUnder6" },
      { id: "mv", cur: [1814, 1166, 3348], y2025: [2887, 1609, 5025], y2024: [2755, 1535, 4795], oldLv: "commercialFrom22" }] },
    manufacturing: { kind: "tou", def: "mv", rows: [
      { id: "lv", cur: [1966, 1274, 3586], y2025: [1987, 1300, 3640], y2024: [1896, 1241, 3474], oldLv: "under6" },
      { id: "mv", cur: [1814, 1166, 3348], y2025: [1833, 1190, 3398], y2024: [1749, 1136, 3242], oldLv: "22to110" },
      { id: "hv", cur: [1792, 1123, 3218], y2025: [1811, 1146, 3266], y2024: [1728, 1094, 3116], oldLv: "from110" },
      { id: "ehv", cur: [1771, 1101, 3110], y2025: [1811, 1146, 3266], y2024: [1728, 1094, 3116], oldLv: "from110" }] }
  };
  var GROUPS = ["residential", "commercial", "hotel", "manufacturing"];
  /* figures quoted in the text, derived from G so a tariff update keeps them right */
  var RES_MIN = G.residential.cur[0][1], RES_MAX = G.residential.cur[G.residential.cur.length - 1][1];
  var HOTEL_OLD = G.hotel.rows[0].y2025[0], HOTEL_NEW = G.hotel.rows[0].cur[0];
  function hotelDrop() { return nf(Math.round((HOTEL_OLD - HOTEL_NEW) / HOTEL_OLD * 100)) + "%"; }

  /* ================= HELPERS ================= */
  var lang = "vi";
  function setLang(l) { lang = l === "en" ? "en" : "vi"; }
  /* Wording from the page. {name} in a text is replaced by a value; T() is safe to put into HTML, P() is plain. */
  var text = {};
  function setText(o) { text = o || {}; }
  function P(key, vars) {
    var s = text[key] === undefined ? "" : String(text[key]);
    return s.replace(/\{(\w+)\}/g, function (m, k) { return vars && k in vars ? vars[k] : m; });
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function T(key, vars) { return esc(P(key, vars)); }
  /* number formats and addresses that differ per language */
  function tx(vi, en) { return lang === "vi" ? vi : en; }
  function nf(n, d) {
    return new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US",
      { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(n);
  }
  function money(n) {
    var a = Math.abs(n);
    if (a >= 1e9) return nf(n / 1e9, 2) + tx(" tỷ đ", " bn VND");
    if (a >= 1e7) return nf(n / 1e6, 1) + tx(" triệu đ", "m VND");
    return nf(Math.round(n)) + tx(" đ", " VND");
  }
  function chg(cur, old) {
    if (!old || !isFinite(old) || !isFinite(cur)) return { p: 0, s: "–", cls: "" };
    var p = (cur - old) / old * 100, r = Math.abs(p) < .05 ? 0 : p;
    return { p: r, s: (r > 0 ? "+" : r < 0 ? "−" : "±") + nf(Math.abs(r), 1) + "%", cls: r > 0 ? "up" : r < 0 ? "down" : "" };
  }
  function tierBill(tiers, kwh) {
    var b = 0, prev = 0;
    for (var i = 0; i < tiers.length; i++) {
      var cap = tiers[i][0]; if (kwh <= prev) break;
      b += (Math.min(kwh, cap) - prev) * tiers[i][1]; prev = cap;
    }
    return b;
  }
  function rowOf(g, id) { var r = G[g].rows; for (var i = 0; i < r.length; i++) if (r[i].id === id) return r[i]; return r[0]; }
  function voltLabel(g, id) { return T(g !== "manufacturing" && id === "mv" ? "volt_mvAbove" : "volt_" + id); }
  function sw(band) { return "<span class='sw sw-" + band + "' aria-hidden='true'></span>"; }

  /* ================= PURE RENDERERS (also used by the build) ================= */
  function groupsHTML(group) {
    return GROUPS.map(function (g) {
      var price, u, chip, cls;
      if (g === "residential") {
        price = nf(RES_MIN) + "–" + nf(RES_MAX); u = T("unitTiers"); chip = T("chipTiers"); cls = "";
      } else {
        var r = rowOf(g, "lv"), c = chg(r.cur[0], r.y2025[0]);
        price = nf(r.cur[0]); u = T("unitLow");
        chip = T("chipChange", { change: c.s }); cls = c.cls;
      }
      return "<button type='button' class='gcard' data-g='" + g + "' aria-pressed='" + (g === group) + "'><span class='gname'>" + T("name_" + g) +
        "</span><span class='gwho'>" + T("who_" + g) + "</span><span class='gprice'>" + price + "</span><span class='gunit'>" + u +
        "</span><span class='gchip " + cls + "'>" + chip + "</span></button>";
    }).join("");
  }

  function cell(cur, old, yr) {
    if (!old) return "<span class='v'>" + nf(cur) + "</span>";
    var c = chg(cur, old);
    return "<span class='v'>" + nf(cur) + "</span><span class='was'>" + yr + ": " + nf(old) + " · <b class='" + c.cls + "'>" + c.s + "</b></span>";
  }

  function tariffParts(group, cmp) {
    var g = G[group], notes = "", h;
    var yrLbl = T(cmp === "y2025" ? "when2025" : "when2024");
    var title = P("title", { group: P("name_" + group) });
    if (g.kind === "tier") {
      if (cmp === "none") {
        h = "<thead><tr><th>" + T("thTier") + "</th><th>" + T("thPrice") + "</th></tr></thead><tbody>";
        g.cur.forEach(function (r, i) { h += "<tr><td class='k'>" + T("tier" + (i + 1)) + "</td><td><span class='v'>" + nf(r[1]) + "</span></td></tr>"; });
        notes = "<div class='callout'>" + T("noteTiers", { max: nf(RES_MAX) }) + "</div>";
      } else {
        var old = g[cmp];
        h = "<thead><tr><th>" + T("thUsage") + "</th><th>" + T("thBillNow") + "</th><th>" + T("thBillThen", { when: P(cmp === "y2025" ? "when2025" : "when2024") }) + "</th><th>" + T("thChange") + "</th></tr></thead><tbody>";
        [100, 200, 400, 700, 1000, 1500].forEach(function (k) {
          var a = tierBill(g.cur, k), b = tierBill(old, k), c = chg(a, b);
          h += "<tr><td class='k'>" + nf(k) + " kWh</td><td><span class='v'>" + money(a) + "</span></td><td>" + money(b) + "</td><td class='" + c.cls + "'><b>" + c.s + "</b></td></tr>";
        });
        notes = "<div class='callout'>" + T("noteTiersCompare") + "</div>";
      }
    } else {
      h = "<thead><tr><th>" + T("thVoltage") + "</th><th>" + sw("off") + T("offPeak") + "</th><th>" + sw("normal") + T("normal") + "</th><th>" + sw("peak") + T("peak") + "</th></tr></thead><tbody>";
      g.rows.forEach(function (r) {
        var o = cmp === "none" ? null : r[cmp];
        h += "<tr><td class='k'>" + voltLabel(group, r.id) + (o ? "<span class='was'>" + T("oldLevel", { level: P("old_" + r.oldLv) }) + "</span>" : "") +
          "</td><td>" + cell(r.cur[1], o && o[1], yrLbl) + "</td><td>" + cell(r.cur[0], o && o[0], yrLbl) + "</td><td>" + cell(r.cur[2], o && o[2], yrLbl) + "</td></tr>";
      });
      if (group === "hotel") notes = "<div class='callout'>" + T("noteHotel", { old: nf(HOTEL_OLD), new: nf(HOTEL_NEW), drop: hotelDrop() }) + "</div>";
      else if (cmp !== "none") notes = "<div class='callout'>" + T("noteVoltage") + "</div>";
    }
    var src = P(cmp === "y2025" ? "src2025" : cmp === "y2024" ? "src2024" : "src");
    return { title: title, table: h + "</tbody>", notes: notes, src: src };
  }

  /* ================= DAY STRIP =================
     The chart from "Giá điện Việt Nam 2026": 24-hour price bands with rooftop solar output above them.
     It keeps its original 860 × 150 drawing and scales with the page. On phones that would shrink the
     labels to about 4px, so there the same chart is drawn at the panel's width, minus labels that would collide. */
  function dayStrip(period, width) {
    var narrow = width && width < 560, W = narrow ? Math.max(260, Math.round(width)) : 860;
    var pad = narrow ? 4 : 12, top = 80, h = 34, base = top - 4, out = "";
    function X(hr) { return Math.round((pad + hr / 24 * (W - 2 * pad)) * 100) / 100; }
    var bands = period === "new" ? [[0, 6, "off"], [6, 17.5, "normal"], [17.5, 22.5, "peak"], [22.5, 24, "normal"]]
      : [[0, 4, "off"], [4, 9.5, "normal"], [9.5, 11.5, "peak"], [11.5, 17, "normal"], [17, 20, "peak"], [20, 22, "normal"], [22, 24, "off"]];
    bands.forEach(function (b) {
      out += '<rect x="' + X(b[0]) + '" y="' + top + '" width="' + Math.round((X(b[1]) - X(b[0])) * 100) / 100 + '" height="' + h + '" class="band-' + b[2] + '"></rect>';
    });
    var d = "M" + X(6) + "," + base;
    for (var hr = 6; hr <= 18; hr += .25) d += " L" + X(hr) + "," + Math.round((base - Math.sin((hr - 6) / 12 * Math.PI) * 64) * 100) / 100;
    out += '<path d="' + d + " L" + X(18) + "," + base + ' Z" class="solar"></path>';
    var marks = period === "new" ? (narrow ? [0, 6, 12, 17.5, 22.5] : [0, 6, 12, 17.5, 22.5, 24])
      : (narrow ? [0, 4, 9.5, 17, 22] : [0, 4, 9.5, 11.5, 17, 20, 22, 24]);
    marks.forEach(function (m) {
      out += '<text x="' + X(m) + '" y="' + (top + h + 20) + '" text-anchor="' + (m === 0 ? "start" : m === 24 ? "end" : "middle") + '" class="ax">' + Math.floor(m) + ":" + (m % 1 ? "30" : "00") + "</text>";
    });
    return { viewBox: "0 0 " + W + " 150", inner: out };
  }

  var API = { setLang: setLang, setText: setText, groupsHTML: groupsHTML, tariffParts: tariffParts, dayStrip: dayStrip, G: G };
  root.GiaDien = API;
  /* nothing to draw on: the build scripts, or the text editor (/admin/), which only needs the renderers */
  if (!root.document || !root.document.querySelector(".gd")) return;

  /* ================= BROWSER ================= */
  var doc = root.document;
  setLang(doc.documentElement.lang);
  setText(JSON.parse(doc.getElementById("page-text").textContent));
  var $ = function (id) { return doc.getElementById(id); };

  /* Re-rendering a button list replaces the focused button; put focus back on its replacement. */
  function keepFocus(container, render) {
    var a = doc.activeElement, key = a && container.contains(a) && a.dataset ? JSON.stringify([a.dataset.g, a.dataset.k, a.dataset.v]) : null;
    render();
    if (!key) return;
    var btns = container.querySelectorAll("button");
    for (var i = 0; i < btns.length; i++) {
      if (JSON.stringify([btns[i].dataset.g, btns[i].dataset.k, btns[i].dataset.v]) === key) { btns[i].focus(); return; }
    }
  }

  /* ----- hero / tariff ----- */
  var group = "commercial", cmp = "none";
  function renderGroups() {
    var el = $("groups");
    keepFocus(el, function () {
      el.innerHTML = groupsHTML(group);
      el.querySelectorAll(".gcard").forEach(function (b) {
        b.addEventListener("click", function () { group = b.dataset.g; renderGroups(); renderTariff(); });
      });
    });
  }
  function renderTariff() {
    var p = tariffParts(group, cmp);
    $("tariffTitle").textContent = p.title;
    $("tariffTable").innerHTML = p.table;
    $("tariffNotes").innerHTML = p.notes;
    $("tariffSrc").textContent = p.src;
  }
  doc.querySelectorAll("#cmpSeg button").forEach(function (b) {
    b.addEventListener("click", function () {
      cmp = b.dataset.c;
      doc.querySelectorAll("#cmpSeg button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      renderTariff();
    });
  });

  /* ----- section tabs: sticky under the fixed site header, highlight the section in view ----- */
  var tabs = doc.querySelector(".gd .tabs"), bar = doc.querySelector(".gd .tabs-bar");
  var links = tabs ? Array.prototype.slice.call(tabs.querySelectorAll("a")) : [];
  var targets = links.map(function (a) { return $(a.getAttribute("href").slice(1)); });
  var header = doc.querySelector("body > section");
  var stickTop = 0;
  /* Bottom of the header's white box. On phones the box stacks the logo row above the collapsible
     menu, so measure the logo row: an open (or not yet hidden) menu must not push the tabs down. */
  function headerBottom() {
    var box = header && header.querySelector("[class*='bg-[#ffffff]']");
    if (!box) return header ? header.getBoundingClientRect().bottom : 0;
    var cs = root.getComputedStyle(box);
    if (cs.flexDirection !== "column" || !box.firstElementChild) return box.getBoundingClientRect().bottom;
    return box.firstElementChild.getBoundingClientRect().bottom + parseFloat(cs.paddingBottom || 0);
  }
  function measure() {
    stickTop = Math.max(0, Math.round(headerBottom()));
    doc.documentElement.style.setProperty("--gd-stick", stickTop + "px");
    doc.documentElement.style.scrollPaddingTop = (stickTop + (bar ? bar.offsetHeight : 0) + 16) + "px";
  }
  var active = -1;
  function spy() {
    var line = stickTop + (bar ? bar.offsetHeight : 0) + 24, i = 0;
    for (var k = 0; k < targets.length; k++) if (targets[k] && targets[k].getBoundingClientRect().top <= line) i = k;
    /* at the very bottom the last section may never reach the line */
    if (root.innerHeight + root.scrollY >= doc.documentElement.scrollHeight - 2) i = targets.length - 1;
    if (i === active) return;
    active = i;
    links.forEach(function (a, k) { if (k === i) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    /* keep the highlighted tab visible in the sideways-scrolling row on phones, without scrolling the page */
    var a = links[i];
    if (a && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = a.offsetLeft - (tabs.clientWidth - a.offsetWidth) / 2;
  }
  var spyRaf = 0;
  root.addEventListener("scroll", function () { cancelAnimationFrame(spyRaf); spyRaf = requestAnimationFrame(spy); }, { passive: true });

  /* ----- day strip ----- */
  var period = "new";
  function drawDay() {
    var svg = $("dayStrip"), s = dayStrip(period, svg.parentNode.clientWidth);
    svg.setAttribute("viewBox", s.viewBox);
    svg.innerHTML = s.inner;
    $("dayTitle").textContent = P(period === "new" ? "dayTitleNew" : "dayTitleOld");
    $("dayInsight").textContent = P(period === "new" ? "dayTextNew" : "dayTextOld");
  }
  doc.querySelectorAll("#daySeg button").forEach(function (b) {
    b.addEventListener("click", function () {
      period = b.dataset.d;
      doc.querySelectorAll("#daySeg button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      drawDay();
    });
  });
  var lastW = 0, raf = 0;
  root.addEventListener("resize", function () {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () { measure(); active = -1; spy(); var w = $("dayStrip").parentNode.clientWidth; if (w !== lastW) { lastW = w; drawDay(); } });
  });

  /* the savings calculator used to be a section here (#tinh-tiet-kiem / #savings): send old links on */
  if (/^#(tinh-tiet-kiem|savings)$/.test(root.location.hash)) {
    root.location.replace(tx("../tinh-tiet-kiem/", "../savings-calculator/"));
    return;
  }

  /* ----- start ----- */
  renderGroups(); renderTariff(); drawDay();
  measure(); spy();
  lastW = $("dayStrip").parentNode.clientWidth;
})(typeof window !== "undefined" ? window : globalThis);
