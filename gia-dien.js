/* Electricity price tool for gia-dien/ and en/electricity-prices/.
 *
 * One file for both languages: the language comes from <html lang>. Tariff data lives here.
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
    commercial: { kind: "tou", def: "lv", prof: "dayEve", rows: [
      { id: "lv", cur: [3089, 1880, 5313], y2025: [3152, 1918, 5422], y2024: [3007, 1830, 5174], oldLv: { vi: "dưới 6 kV", en: "under 6 kV" } },
      { id: "mv", cur: [2829, 1577, 4924], y2025: [2887, 1609, 5025], y2024: [2755, 1535, 4795], oldLv: { vi: "từ 22 kV", en: "22 kV and above" } }] },
    hotel: { kind: "tou", def: "lv", prof: "h24", rows: [
      { id: "lv", cur: [1966, 1274, 3586], y2025: [3152, 1918, 5422], y2024: [3007, 1830, 5174], oldLv: { vi: "giá kinh doanh dưới 6 kV", en: "commercial rate, under 6 kV" } },
      { id: "mv", cur: [1814, 1166, 3348], y2025: [2887, 1609, 5025], y2024: [2755, 1535, 4795], oldLv: { vi: "giá kinh doanh từ 22 kV", en: "commercial rate, 22 kV and above" } }] },
    manufacturing: { kind: "tou", def: "mv", prof: "day", rows: [
      { id: "lv", cur: [1966, 1274, 3586], y2025: [1987, 1300, 3640], y2024: [1896, 1241, 3474], oldLv: { vi: "dưới 6 kV", en: "under 6 kV" } },
      { id: "mv", cur: [1814, 1166, 3348], y2025: [1833, 1190, 3398], y2024: [1749, 1136, 3242], oldLv: { vi: "22 kV đến dưới 110 kV", en: "22 kV to under 110 kV" } },
      { id: "hv", cur: [1792, 1123, 3218], y2025: [1811, 1146, 3266], y2024: [1728, 1094, 3116], oldLv: { vi: "từ 110 kV", en: "110 kV and above" } },
      { id: "ehv", cur: [1771, 1101, 3110], y2025: [1811, 1146, 3266], y2024: [1728, 1094, 3116], oldLv: { vi: "từ 110 kV", en: "110 kV and above" } }] }
  };
  var VOLT = {
    lv: { vi: "Hạ áp (đến 1 kV)", en: "Low voltage (up to 1 kV)" },
    mv: { vi: "Trung áp (trên 1 kV đến 35 kV)", en: "Medium voltage (1–35 kV)" },
    hv: { vi: "Cao áp (trên 35 kV đến dưới 220 kV)", en: "High voltage (35–220 kV)" },
    ehv: { vi: "Từ 220 kV trở lên", en: "220 kV and above" },
    mvC: { vi: "Trung áp trở lên (trên 1 kV)", en: "Medium voltage and above (over 1 kV)" }
  };
  var GN = {
    residential: { vi: "Hộ gia đình", en: "Households", who: { vi: "Nhà ở, căn hộ", en: "Homes and apartments" } },
    commercial: { vi: "Kinh doanh", en: "Commercial", who: { vi: "Cửa hàng, văn phòng, nhà hàng, quán cà phê", en: "Shops, offices, restaurants, cafés" } },
    hotel: { vi: "Khách sạn, lưu trú", en: "Hotels & lodging", who: { vi: "Khách sạn, resort, homestay", en: "Hotels, resorts, homestays" } },
    manufacturing: { vi: "Sản xuất", en: "Manufacturing", who: { vi: "Nhà máy, xưởng sản xuất", en: "Factories and workshops" } }
  };
  /* share of kWh by band: p=peak, o=off-peak, rest normal */
  var PROF = {
    day: { p: .08, o: .05 },
    dayEve: { p: .25, o: .08 },
    h24: { p: .21, o: .25 }
  };
  /* Conservative on purpose: SmartSolar's discount starts at 15% (case studies show up to 30%). */
  var PPA_DISC = .15;
  var GROUPS = ["residential", "commercial", "hotel", "manufacturing"];
  /* figures quoted in the text, derived from G so a tariff update keeps them right */
  var RES_MIN = G.residential.cur[0][1], RES_MAX = G.residential.cur[G.residential.cur.length - 1][1];
  var HOTEL_OLD = G.hotel.rows[0].y2025[0], HOTEL_NEW = G.hotel.rows[0].cur[0];
  function hotelDrop() { return nf(Math.round((HOTEL_OLD - HOTEL_NEW) / HOTEL_OLD * 100)) + "%"; }

  /* ================= HELPERS ================= */
  var lang = "vi";
  function setLang(l) { lang = l === "en" ? "en" : "vi"; }
  function L(o) { return o[lang]; }
  function tx(vi, en) { return lang === "vi" ? vi : en; }
  function nf(n, d) {
    return new Intl.NumberFormat(lang === "vi" ? "vi-VN" : "en-US",
      { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(n);
  }
  function unit() { return tx("đ/kWh", "VND/kWh"); }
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
  function tierKwh(tiers, bill) {
    var k = 0, prev = 0;
    for (var i = 0; i < tiers.length; i++) {
      var cap = tiers[i][0], rate = tiers[i][1], q = cap - prev, c = q * rate;
      if (bill <= c || cap === INF) return k + bill / rate;
      bill -= c; k += q; prev = cap;
    }
    return k;
  }
  function rowOf(g, id) { var r = G[g].rows; for (var i = 0; i < r.length; i++) if (r[i].id === id) return r[i]; return r[0]; }
  function voltLabel(g, id) { return (g !== "manufacturing" && id === "mv") ? L(VOLT.mvC) : L(VOLT[id]); }
  function blend(r, prof) { var P = PROF[prof]; return r[1] * P.o + r[2] * P.p + r[0] * (1 - P.o - P.p); }
  function sw(band) { return "<span class='sw sw-" + band + "' aria-hidden='true'></span>"; }

  /* ================= PURE RENDERERS (also used by the build) ================= */
  function groupsHTML(group) {
    return GROUPS.map(function (g) {
      var price, u, chip, cls;
      if (g === "residential") {
        price = nf(RES_MIN) + "–" + nf(RES_MAX); u = tx("đ/kWh · 5 bậc", "VND/kWh · 5 tiers"); chip = tx("Biểu 5 bậc mới", "New 5-tier scale"); cls = "";
      } else {
        var r = rowOf(g, "lv"), c = chg(r.cur[0], r.y2025[0]);
        price = nf(r.cur[0]); u = tx("đ/kWh · giờ bình thường, hạ áp", "VND/kWh · normal hours, low voltage");
        chip = c.s + " " + tx("so với 05/2025", "vs May 2025"); cls = c.cls;
      }
      return "<button type='button' class='gcard' data-g='" + g + "' aria-pressed='" + (g === group) + "'><span class='gname'>" + L(GN[g]) +
        "</span><span class='gwho'>" + L(GN[g].who) + "</span><span class='gprice'>" + price + "</span><span class='gunit'>" + u +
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
    var yrLbl = cmp === "y2025" ? tx("05/2025", "May 2025") : tx("10/2024", "Oct 2024");
    var title = L(GN[group]) + tx(": giá từ 01/11/2026", ": prices from 1 Nov 2026");
    if (g.kind === "tier") {
      if (cmp === "none") {
        var lbls = [tx("Bậc 1: đến 100 kWh", "Tier 1: up to 100 kWh"), tx("Bậc 2: 101–200 kWh", "Tier 2: 101–200 kWh"), tx("Bậc 3: 201–400 kWh", "Tier 3: 201–400 kWh"), tx("Bậc 4: 401–700 kWh", "Tier 4: 401–700 kWh"), tx("Bậc 5: từ 701 kWh", "Tier 5: 701 kWh and up")];
        h = "<thead><tr><th>" + tx("Bậc", "Tier") + "</th><th>" + tx("Giá", "Price") + " (" + unit() + ")</th></tr></thead><tbody>";
        g.cur.forEach(function (r, i) { h += "<tr><td class='k'>" + lbls[i] + "</td><td><span class='v'>" + nf(r[1]) + "</span></td></tr>"; });
        notes = "<div class='callout'>" + tx("Từ 01/11/2026, biểu giá sinh hoạt rút từ 6 bậc xuống 5 bậc. Phần lớn hộ gia đình trả ít hơn, nhưng hộ dùng trên khoảng 1.000 kWh/tháng có thể trả nhiều hơn vì bậc cao nhất tăng lên " + nf(RES_MAX) + " đ/kWh.", "From 1 Nov 2026 the residential scale moved from 6 tiers to 5. Most households pay less, but homes using more than about 1,000 kWh a month can pay more because the top tier rose to " + nf(RES_MAX) + " VND/kWh.") + "</div>";
      } else {
        var old = g[cmp];
        h = "<thead><tr><th>" + tx("Điện dùng mỗi tháng", "Monthly usage") + "</th><th>" + tx("Tiền điện hiện nay", "Bill now") + "</th><th>" + tx("Tiền điện ", "Bill in ") + yrLbl + "</th><th>" + tx("Thay đổi", "Change") + "</th></tr></thead><tbody>";
        [100, 200, 400, 700, 1000, 1500].forEach(function (k) {
          var a = tierBill(g.cur, k), b = tierBill(old, k), c = chg(a, b);
          h += "<tr><td class='k'>" + nf(k) + " kWh</td><td><span class='v'>" + money(a) + "</span></td><td>" + money(b) + "</td><td class='" + c.cls + "'><b>" + c.s + "</b></td></tr>";
        });
        notes = "<div class='callout'>" + tx("Biểu bậc thang đã thay đổi cấu trúc nên chúng tôi so sánh theo tổng tiền điện ở cùng mức sử dụng (chưa VAT).", "The tier structure changed, so we compare total bills at the same usage (excl. VAT).") + "</div>";
      }
    } else {
      h = "<thead><tr><th>" + tx("Cấp điện áp", "Voltage level") + "</th><th>" + sw("off") + tx("Thấp điểm", "Off-peak") + "</th><th>" + sw("normal") + tx("Bình thường", "Normal") + "</th><th>" + sw("peak") + tx("Cao điểm", "Peak") + "</th></tr></thead><tbody>";
      g.rows.forEach(function (r) {
        var o = cmp === "none" ? null : r[cmp];
        h += "<tr><td class='k'>" + voltLabel(group, r.id) + (o ? "<span class='was'>" + tx("So với mức cũ: ", "Compared with old level: ") + L(r.oldLv) + "</span>" : "") +
          "</td><td>" + cell(r.cur[1], o && o[1], yrLbl) + "</td><td>" + cell(r.cur[0], o && o[0], yrLbl) + "</td><td>" + cell(r.cur[2], o && o[2], yrLbl) + "</td></tr>";
      });
      if (group === "hotel") notes = "<div class='callout'>" + tx("Thay đổi lớn: từ 01/11/2026, khách sạn, resort và cơ sở lưu trú có biểu giá riêng, bằng mức giá sản xuất. Giá giờ bình thường (hạ áp) giảm từ " + nf(HOTEL_OLD) + " xuống " + nf(HOTEL_NEW) + " đ/kWh, khoảng " + hotelDrop() + ".", "Big change: from 1 Nov 2026, hotels, resorts and other lodging have their own tariff, set at the manufacturing rate. The normal-hour price (low voltage) fell from " + nf(HOTEL_OLD) + " to " + nf(HOTEL_NEW) + " VND/kWh, about " + hotelDrop() + ".") + "</div>";
      else if (cmp !== "none") notes = "<div class='callout'>" + tx("Các cấp điện áp được phân nhóm lại từ 01/11/2026. Mỗi dòng so sánh với cấp điện áp cũ tương ứng phổ biến nhất.", "Voltage levels were regrouped on 1 Nov 2026. Each row is compared with the most common matching old level.") + "</div>";
    }
    var src = tx("Đơn vị: đồng/kWh, chưa gồm VAT. Nguồn: QĐ 2892/QĐ-BCT", "Unit: VND/kWh, excl. VAT. Source: Decision 2892/QĐ-BCT") +
      (cmp === "y2025" ? tx(", QĐ 1279/QĐ-BCT.", ", Decision 1279/QĐ-BCT.") : cmp === "y2024" ? tx(", QĐ 2699/QĐ-BCT.", ", Decision 2699/QĐ-BCT.") : ".");
    return { title: title, table: h + "</tbody>", notes: notes, src: src };
  }

  /* ================= SAVINGS ESTIMATE =================
     Bill is entered incl. VAT. The system is sized to cover SIZE_SHARE of monthly usage,
     rounded up to whole PANEL_KWP panels. Yield: Global Solar Atlas for TP.HCM. */
  var VAT = 1.08, SIZE_SHARE = .40, PANEL_KWP = .62, M2_PER_KWP = 6;
  var YIELD_YEAR = 1310, ORIENT = { south: 1, ew: .88 };
  /* Households follow the sales lookup table (SmartSolar_Bang_Tra_Tien_Dien): Global Solar Atlas TP.HCM × 97%,
     PV sized to RES_COVER of usage (even panel count, min 4), RES_SELF of it used on site, and the
     savings shown are RES_SAVE_FACTOR of the tier difference. The % reduction stays on the unscaled savings, as in the table. */
  var RES_YIELD = { south: 1342, ew: 1310 }, RES_COVER = .30, RES_SELF = .78, RES_SAVE_FACTOR = .2;
  /* Customer types in the savings calculator: a tariff group plus its voltage level (labels are in the HTML).
     Households own the system (savings = the grid kWh it replaces, off the top tiers);
     businesses buy the solar kWh from SmartSolar at PPA_DISC below the normal-hour price. */
  var CTYPES = [
    { id: "res", g: "residential" },
    { id: "com_lv", g: "commercial", v: "lv" },
    { id: "com_mv", g: "commercial", v: "mv" },
    { id: "hotel", g: "hotel", v: "lv" },
    { id: "mfg_lv", g: "manufacturing", v: "lv" },
    { id: "mfg_mv", g: "manufacturing", v: "mv" }
  ];
  /* the calculator's starting state, also written into the HTML by `npm run prerender` */
  var CALC_DEFAULT = { type: "res", orient: "south", unit: "vnd", amount: 2 };
  function ctype(id) { for (var i = 0; i < CTYPES.length; i++) if (CTYPES[i].id === id) return CTYPES[i]; return CTYPES[0]; }
  function savings(o) {
    var t = ctype(o.type), owned = t.g === "residential", yieldM = YIELD_YEAR / 12 * ORIENT[o.orient], kwh, pre, share = SIZE_SHARE, day = 1, row, avg;
    if (owned) {
      var tiers = G.residential.cur;
      if (o.unit === "kwh") { kwh = o.amount; pre = tierBill(tiers, kwh); } else { pre = o.amount / VAT; kwh = tierKwh(tiers, pre); }
    } else {
      var P = PROF[G[t.g].prof];
      row = rowOf(t.g, t.v); avg = blend(row.cur, G[t.g].prof);
      day = 1 - P.p - P.o; share = Math.min(SIZE_SHARE, day); /* solar can only replace daytime use */
      if (o.unit === "kwh") { kwh = o.amount; pre = kwh * avg; } else { pre = o.amount / VAT; kwh = pre / avg; }
    }
    var bill = pre * VAT;
    if (owned) {
      var yRes = RES_YIELD[o.orient], panels = 0;
      if (kwh > 0) { panels = Math.max(4, Math.round(kwh * 12 * RES_COVER / yRes / PANEL_KWP)); if (panels % 2) panels++; }
      var kwpR = panels * PANEL_KWP, used = Math.min(kwpR * yRes / 12 * RES_SELF, kwh * .95);
      var full = (pre - tierBill(G.residential.cur, Math.max(0, kwh - used))) * VAT;
      return { panels: panels, kwp: kwpR, area: Math.round(kwpR * M2_PER_KWP), monthKwh: kwh, bill: bill, save: full * RES_SAVE_FACTOR, pct: bill ? full / bill * 100 : 0, ppa: false };
    }
    var panels = kwh > 0 ? Math.max(1, Math.ceil(kwh * share / (PANEL_KWP * yieldM))) : 0;
    var kwp = panels * PANEL_KWP, gen = kwp * yieldM;
    var save = Math.min(gen, kwh * day) * row.cur[0] * PPA_DISC * VAT;
    return { panels: panels, kwp: kwp, area: Math.round(kwp * M2_PER_KWP), monthKwh: kwh, bill: bill, save: save, pct: bill ? save / bill * 100 : 0, ppa: true };
  }
  /* Typed amount → number. Accepts "2,5" and "2.5"; a separator followed by exactly three digits,
     or used more than once, groups thousands ("1.200", "1,200"); with both, the last one is the decimal point. */
  function parseAmount(s) {
    s = String(s).replace(/\s/g, "");
    var dec = null, lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
    if (lc >= 0 && ld >= 0) dec = lc > ld ? "," : ".";
    else if (lc >= 0 || ld >= 0) {
      var sep = lc >= 0 ? "," : ".", parts = s.split(sep);
      if (parts.length === 2 && parts[1].length !== 3) dec = sep;
    }
    s = dec ? s.split(dec === "," ? "." : ",").join("").replace(dec, ".") : s.replace(/[.,]/g, "");
    var n = parseFloat(s);
    return isFinite(n) && n > 0 ? n : 0;
  }
  /* Calculator state ({type, orient, unit: "vnd" in million VND | "kwh", amount}) → savings() result */
  function estimate(st) {
    return savings({ type: st.type, orient: st.orient, unit: st.unit, amount: st.unit === "vnd" ? st.amount * 1e6 : st.amount });
  }
  function shortMoney(n) {
    if (n >= 1e9) return tx(nf(n / 1e9, 2) + " tỷ", "VND " + nf(n / 1e9, 2) + "bn");
    if (n >= 1e6) return tx(nf(n / 1e6, 2) + " triệu", "VND " + nf(n / 1e6, 2) + "M");
    return tx(nf(Math.round(n / 1000)) + " nghìn", "VND " + nf(Math.round(n / 1000) * 1000));
  }
  /* Texts of the calculator's result panel (also used by the build). */
  function savingsView(st) {
    var res = ctype(st.type).g === "residential";
    var r = estimate(st), y = res ? RES_YIELD[st.orient] : YIELD_YEAR * ORIENT[st.orient], wp = nf(PANEL_KWP * 1000), empty = !r.panels;
    var vat = nf(Math.round((VAT - 1) * 100)) + "%", disc = nf(PPA_DISC * 100) + "%";
    return {
      r: r,
      yld: tx("Sản lượng ~" + nf(y) + " kWh/kWp/năm (≈ " + nf(y / 365, 1) + " kWh/kWp/ngày) · Global Solar Atlas",
        "Estimated solar yield: ~" + nf(y) + " kWh/kWp/year (≈ " + nf(y / 365, 1) + " kWh/kWp/day) · Global Solar Atlas"),
      sys: empty ? tx("Hệ đề xuất", "Recommended system") : tx("Hệ đề xuất · " + nf(r.panels) + " tấm " + wp + " Wp", "Recommended system · " + nf(r.panels) + " × " + wp + " Wp panels"),
      kwp: empty ? "–" : nf(r.kwp, 2) + " kWp",
      area: empty ? "–" : nf(r.area) + " m²",
      save: empty ? "–" : shortMoney(r.save),
      pct: empty ? "–" : nf(Math.round(r.pct)) + tx(" %", "%"),
      note: ctype(st.type).g !== "residential"
        ? tx("0 đồng vốn đầu tư: SmartSolar lắp đặt, sở hữu và bảo trì hệ thống; bạn mua điện mặt trời rẻ hơn từ " + disc + " so với giá EVN giờ bình thường.",
          "Zero upfront investment: SmartSolar installs, owns and maintains the system, and you buy the solar power at " + disc + " or more below the EVN normal-hour price.")
        : tx("Hệ thống thuộc sở hữu của bạn (mua hoặc trả góp trực tiếp với SmartSolar). Mỗi kWh điện mặt trời được trừ vào bậc giá cao nhất của hóa đơn. Chưa tính chi phí đầu tư.",
          "You own the system (bought outright or in instalments directly with SmartSolar). Each solar kWh comes off the highest tier of your bill. Excludes the cost of the system."),
      fine: tx("Ước tính: hệ thống phủ khoảng " + nf((res ? RES_COVER : SIZE_SHARE) * 100) + "% lượng điện mỗi tháng, VAT " + vat + ", " + nf(M2_PER_KWP) + " m² mái cho mỗi kWp. Kết quả chỉ mang tính tham khảo.",
        "Estimate: the system covers about " + nf((res ? RES_COVER : SIZE_SHARE) * 100) + "% of your monthly usage, " + vat + " VAT, " + nf(M2_PER_KWP) + " m² of roof per kWp. For reference only.")
    };
  }

  var API = { setLang: setLang, groupsHTML: groupsHTML, tariffParts: tariffParts, savings: savings, savingsView: savingsView, parseAmount: parseAmount, CALC_DEFAULT: CALC_DEFAULT, G: G };
  if (!root.document) {
    if (typeof module === "object" && module && module.exports) module.exports = API;
    root.GiaDien = API;
    return;
  }

  /* ================= BROWSER ================= */
  var doc = root.document;
  setLang(doc.documentElement.lang);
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

  /* ----- savings calculator ----- */
  /* quick-pick bill amounts in million VND, per tariff group */
  var QUICK = {
    residential: [.5, .8, 1, 1.5, 2, 2.5, 3, 4, 5],
    commercial: [5, 10, 15, 20, 30, 50, 80, 100],
    hotel: [20, 30, 50, 80, 100, 150, 200, 300],
    manufacturing: [50, 100, 200, 300, 500, 800, 1000, 2000]
  };
  var BILL_DEF = { residential: 2, commercial: 20, hotel: 80, manufacturing: 300 };
  var calcState = { type: CALC_DEFAULT.type, orient: CALC_DEFAULT.orient, unit: CALC_DEFAULT.unit, amount: CALC_DEFAULT.amount, touched: false };
  var amtIn = $("sAmt");
  function tariffGroup() { return ctype(calcState.type).g; }
  function quickLabel(m) { var n = nf(m, m % 1 ? 1 : 0); return tx(n + " tr", n + "M"); }
  function fmtAmt(v) { return calcState.unit === "kwh" ? nf(Math.round(v)) : nf(v, 2); }
  function setPressed(sel, attr, val) {
    doc.querySelectorAll(sel).forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset[attr] === val)); });
  }
  /* the one place the unit changes: toggle, input suffix and keyboard follow it */
  function setUnit(u) {
    calcState.unit = u; setPressed("#sUnit button", "u", u);
    $("sAmtUnit").textContent = u === "kwh" ? "kWh" : tx("triệu đ", "million VND");
    amtIn.inputMode = u === "kwh" ? "numeric" : "decimal";
  }
  function setAmount(v) { calcState.amount = v; amtIn.value = v ? fmtAmt(v) : ""; }
  function renderQuick() {
    var el = $("sQuick");
    keepFocus(el, function () {
      el.innerHTML = QUICK[tariffGroup()].map(function (m) { return "<button type='button' class='chip' data-v='" + m + "' aria-pressed='false'>" + quickLabel(m) + "</button>"; }).join("");
      el.querySelectorAll(".chip").forEach(function (b) {
        b.addEventListener("click", function () { calcState.touched = true; setUnit("vnd"); setAmount(+b.dataset.v); update(); });
      });
    });
  }
  function update() {
    var v = savingsView(calcState);
    $("sYield").textContent = v.yld; $("sSysLbl").textContent = v.sys;
    $("sKwp").textContent = v.kwp; $("sArea").textContent = v.area; $("sSave").textContent = v.save; $("sPct").textContent = v.pct;
    $("sNote").textContent = v.note; $("sFine").textContent = v.fine;
    var mil = calcState.unit === "vnd";
    doc.querySelectorAll("#sQuick .chip").forEach(function (b) { b.setAttribute("aria-pressed", String(mil && Math.abs(calcState.amount - +b.dataset.v) < 1e-9)); });
  }
  doc.querySelectorAll("#sType button").forEach(function (b) {
    b.addEventListener("click", function () {
      var before = tariffGroup(); calcState.type = b.dataset.t; setPressed("#sType button", "t", calcState.type);
      if (tariffGroup() !== before) {
        if (!calcState.touched) { setUnit("vnd"); setAmount(BILL_DEF[tariffGroup()]); }
        renderQuick();
      }
      update();
    });
  });
  doc.querySelectorAll("#sOrient button").forEach(function (b) {
    b.addEventListener("click", function () { calcState.orient = b.dataset.o; setPressed("#sOrient button", "o", calcState.orient); update(); });
  });
  /* switching units converts the current value so the result doesn't jump */
  doc.querySelectorAll("#sUnit button").forEach(function (b) {
    b.addEventListener("click", function () {
      if (b.dataset.u === calcState.unit) return;
      var r = calcState.amount ? estimate(calcState) : null;
      calcState.touched = true; setUnit(b.dataset.u);
      setAmount(r ? (calcState.unit === "kwh" ? Math.round(r.monthKwh) : Math.round(r.bill / 1e4) / 100) : 0);
      update();
    });
  });
  amtIn.addEventListener("input", function () { calcState.touched = true; calcState.amount = parseAmount(amtIn.value); update(); });
  amtIn.addEventListener("blur", function () { if (calcState.amount) amtIn.value = fmtAmt(calcState.amount); });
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

  /* ----- day strip: drawn at the container's real width so labels stay 11px on phones ----- */
  var period = "new", SVGNS = "http://www.w3.org/2000/svg";
  function el(tag, a, p, txt) { var e = doc.createElementNS(SVGNS, tag); for (var k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; p.appendChild(e); return e; }
  function drawDay() {
    var svg = $("dayStrip"), W = Math.max(300, Math.round(svg.parentNode.clientWidth || 860)), H = 150;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.innerHTML = "";
    var L0 = 4, R = 4, top = 80, h = 34; function X(hr) { return L0 + hr / 24 * (W - L0 - R); }
    var bands = period === "new" ? [[0, 6, "off"], [6, 17.5, "normal"], [17.5, 22.5, "peak"], [22.5, 24, "normal"]]
      : [[0, 4, "off"], [4, 9.5, "normal"], [9.5, 11.5, "peak"], [11.5, 17, "normal"], [17, 20, "peak"], [20, 22, "normal"], [22, 24, "off"]];
    bands.forEach(function (b) { el("rect", { x: X(b[0]), y: top, width: X(b[1]) - X(b[0]), height: h, "class": "band-" + b[2] }, svg); });
    var pts = []; for (var hr = 6; hr <= 18; hr += .25) { pts.push(X(hr) + "," + (top - 4 - Math.sin((hr - 6) / 12 * Math.PI) * 64)); }
    el("path", { d: "M" + X(6) + "," + (top - 4) + " L" + pts.join(" L") + " L" + X(18) + "," + (top - 4) + " Z", "class": "solar" }, svg);
    var narrow = W < 560;
    /* on phones, drop labels that would collide (the end of the day, and the short 9:30–11:30 / 20:00 bands) */
    var marks = period === "new" ? (narrow ? [0, 6, 12, 17.5, 22.5] : [0, 6, 12, 17.5, 22.5, 24])
      : (narrow ? [0, 4, 9.5, 17, 22] : [0, 4, 9.5, 11.5, 17, 20, 22, 24]);
    marks.forEach(function (m) {
      el("text", { x: X(m), y: top + h + 20, "text-anchor": m === 0 ? "start" : m === 24 ? "end" : "middle", "class": "ax" }, svg, Math.floor(m) + ":" + (m % 1 ? "30" : "00"));
    });
    $("dayTitle").textContent = period === "new" ? tx("Cao điểm 17:30–22:30 · Thấp điểm 0:00–6:00", "Peak 17:30–22:30 · Off-peak 0:00–6:00") : tx("Cao điểm 9:30–11:30 và 17:00–20:00 · Thấp điểm 22:00–4:00", "Peak 9:30–11:30 and 17:00–20:00 · Off-peak 22:00–4:00");
    $("dayInsight").textContent = period === "new"
      ? tx("Giờ cao điểm đã dời hẳn sang buổi tối. Điện mặt trời áp mái giờ thay thế điện giờ bình thường; để giảm chi phí giờ cao điểm, cần kết hợp pin lưu trữ (BESS).", "Peak hours have moved entirely to the evening. Rooftop solar now replaces normal-hour power; cutting peak costs takes solar plus battery storage (BESS).")
      : tx("Trước đây, cao điểm buổi sáng 9:30–11:30 trùng với giờ điện mặt trời phát mạnh nhất, nên mỗi kWh điện mặt trời thay thế giá cao điểm.", "Previously the 9:30–11:30 morning peak overlapped with peak solar output, so each solar kWh replaced peak-priced power.");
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

  /* ----- start ----- */
  setAmount(calcState.amount);
  renderGroups(); renderTariff(); renderQuick(); update(); drawDay();
  measure(); spy();
  lastW = $("dayStrip").parentNode.clientWidth;
})(typeof window !== "undefined" ? window : globalThis);
