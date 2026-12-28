/* Savings calculator for tinh-tiet-kiem/ and en/savings-calculator/.
 *
 * One file for both languages: the language comes from <html lang>. The wording lives in each page's
 * <script id="page-text"> block and is edited at /admin/.
 * Outside a browser only the model is exposed (see scripts/calculator.test.mjs).
 */
(function (root) {
"use strict";

/* ================= SETTINGS ================= */
/* Where phone numbers and bill photos go: the web app URL of scripts/lead-sheet.gs (setup: docs/LEADS.md).
   While it is empty nothing can be delivered, so the page doesn't ask for them: results show straight away,
   with a Zalo link for the detailed report. Set it to turn on the phone-number step and the bill photo upload. */
const LEAD_ENDPOINT = "https://script.google.com/macros/s/AKfycbzasNRLDbHjPmtpsS81n8QLKJGBww52GnNCM-Ok1qeIxE1rB76g2bRhZQ7p12GfHlEK9A/exec";
const PHOTO_MAX = 10 * 1024 * 1024;
const HOTLINE = "076 560 12 50";
/* EVN tariffs, Decision 2892/QĐ-BCT (from 1 Nov 2026). Shops/offices = low voltage, factories = medium voltage. */
const TIERS=[[100,1901],[200,2289],[400,2894],[700,3456],[Infinity,3844]];
const TOU={commercial:{r:[3089,1880,5313],p:.25,o:.08},manufacturing:{r:[1814,1166,3348],p:.08,o:.05}};
const VAT=1.08, PANEL=.635, M2=6; /* 635 Wp panels */
/* All three types: SmartSolar owns the system (0 đ upfront) and sells solar power PPA_DISC below the EVN price.
   Sizing: see WINDOW_SHARE below. */
const PPA_DISC=.20; /* also quoted ("up to 20%") in both pages' HTML */
/* Yield: 1 kWp × 4 peak sun hours × 30 days = 120 kWh per month */
const KWH_PER_KWP_MONTH=4*30;
/* Sizing: solar covers 100% of the power used between 9:00 and 15:00.
   WINDOW_SHARE = share of a customer's monthly kWh used in that window. ASSUMPTIONS: confirm with real data. */
const WINDOW_SHARE={residential:.50,commercial:.70,manufacturing:.70};
const COST_PER_KWP=13e6; /* system cost shown before the 0 đ override */
const YEARS=20, DEGR_AVG=.93;
const QUICK={residential:[1e6,2e6,3e6,5e6],commercial:[10e6,20e6,50e6,100e6],manufacturing:[20e6,50e6,100e6,200e6,1e9]};
const CRM_TYPE={residential:"residential",commercial:"commercial",manufacturing:"factory",other:"other"};
/* A type that works exactly like another one: same tariff, amounts, notes and case study. Leads keep their own type. */
const SAME_AS={other:"commercial"};
/* Case study below the calculator, per type. null = none published yet: a general card shows.
   Only name customers who have approved it (GLOSSARY.md). */
const CASES={commercial:{initials:"OP",page:"one-piano"},residential:{initials:"M",page:"ms-moon"},manufacturing:null}; /* title and label: caseTitle_…, caseKind_… in page-text; figures: data-case in both pages' HTML */

/* ================= HELPERS ================= */
let LANG = "vi";
const setLang = l => { LANG = l === "en" ? "en" : "vi"; };
const nf=(n,d=0)=>n.toLocaleString(LANG==="vi"?"vi-VN":"en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const money=v=>{const a=Math.abs(v),M=v/1e6,d=a>=1e8||Math.abs(M-Math.round(M))<.05?0:1;
  if(a>=1e9)return LANG==="vi"?nf(v/1e9,2)+" tỷ đ":"VND "+nf(v/1e9,2)+"B";
  if(a>=1e6)return LANG==="vi"?nf(M,d)+" triệu đ":"VND "+nf(M,d)+"M";
  return LANG==="vi"?nf(Math.round(v/1e3))+" nghìn đ":"VND "+nf(Math.round(v/1e3))+"K"};
const tierBill=k=>{let b=0,prev=0;for(const [cap,r] of TIERS){if(k<=prev)break;b+=(Math.min(k,cap)-prev)*r;prev=cap}return b};
const tierKwh=pre=>{let k=0,prev=0;for(const [cap,r] of TIERS){const c=(cap-prev)*r;if(pre<=c||cap===Infinity)return k+pre/r;pre-=c;k+=cap-prev;prev=cap}return k};
const digits=s=>+String(s||"").replace(/\D/g,"")||0;
function normPhone(s){let d=s.replace(/\D/g,"");if(d.startsWith("84")&&d.length>=11)d=d.slice(2);if(d.startsWith("0"))d=d.slice(1);return d.length>=8&&d.length<=10?"+84"+d:""}

/* ================= MODEL ================= */
/* bill: VND a month incl. VAT. Returns null for an empty bill. */
function estimate(group, bill) {
  if (!bill) return null;
  const pre = bill / VAT;
  let kwh, value;
  if (group === "residential") {
    kwh = tierKwh(pre);
    value = d => tierBill(kwh) - tierBill(Math.max(0, kwh - d)); /* solar comes off the highest tiers */
  } else {
    const g = TOU[group], r = g.r;
    kwh = pre / (r[0] * (1 - g.p - g.o) + r[1] * g.o + r[2] * g.p);
    value = d => d * r[0]; /* solar replaces normal-hour power */
  }
  const day = kwh * WINDOW_SHARE[group];
  const panels = Math.max(4, Math.ceil(day / (PANEL * KWH_PER_KWP_MONTH))), kwp = panels * PANEL;
  const save = value(Math.min(kwp * KWH_PER_KWP_MONTH, day)) * PPA_DISC * VAT;
  return { kwh, panels, kwp, area: Math.round(kwp * M2), save, pct: save / bill * 100, y20: save * 12 * YEARS * DEGR_AVG, cost: kwp * COST_PER_KWP };
}

if (!root.document) { root.SavingsCalculator = { setLang, money, normPhone, estimate }; return; }

/* ================= BROWSER ================= */
const doc = root.document, box = doc.querySelector(".ssc");
if (!box) return;
setLang(doc.documentElement.lang);
/* {name} in a text is replaced by a value */
const TXT = JSON.parse(doc.getElementById("page-text").textContent);
const t = (k, vars) => String(TXT[k] ?? "").replace(/\{(\w+)\}/g, (m, n) => vars && n in vars ? vars[n] : m);
const $ = id => doc.getElementById(id);
const live = !!LEAD_ENDPOINT;
const bill = $("sc-bill"), quick = $("sc-quick"), res = $("sc-res"), gate = $("sc-gate"), ok = $("sc-ok");
const upload = $("sc-upload"), file = $("sc-up"), phone = $("sc-ph"), caseLink = $("sc-case");
const caseBase = caseLink.dataset.base;
const state = { type: "commercial", group: "commercial", bill: 0, shown: false, unlocked: false };
const track = (ev, p) => { if (root.gtag) root.gtag("event", ev, p); };
const set = (k, v) => box.querySelectorAll('[data-f="' + k + '"]').forEach(el => { el.textContent = v; });
const photo = () => file.files[0] || null;
const readPhoto = f => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done({ name: f.name, type: f.type, data: r.result.slice(r.result.indexOf(",") + 1) });
  r.onerror = () => fail(r.error);
  r.readAsDataURL(f);
});

function renderQuick() {
  quick.innerHTML = QUICK[state.group].map(v => '<button type="button" data-bill="' + v + '" aria-pressed="false">' + money(v) + "</button>").join("");
}
function renderCase() {
  const c = CASES[state.group];
  caseLink.href = caseBase + "case-studies/" + (c ? c.page + "/" : "");
  set("caseInitials", c ? c.initials : "S");
  set("caseKind", t(c ? "caseKind_" + state.group : "caseK"));
  set("caseH", t(c ? "caseTitle_" + state.group : "caseGenH") + " →");
  caseLink.querySelectorAll("[data-case]").forEach(el => { el.hidden = el.dataset.case !== state.group; });
}
function render() {
  const s = state, r = estimate(s.group, s.bill), dots = LANG === "vi" ? "••• triệu đ" : "VND •••M";
  const locked = s.shown && !s.unlocked, hide = !s.unlocked;
  box.querySelectorAll("[data-type]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.type === s.type)));
  quick.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.bill === s.bill)));
  res.classList.toggle("wait", !s.shown);
  res.classList.toggle("locked", locked);
  set("kwhHint", r ? t("hint", { kwh: nf(Math.round(r.kwh)) }) : t("hintEmpty"));
  set("share", t("share_" + s.group, { percent: nf(WINDOW_SHARE[s.group] * 100) }));
  set("pnl", r ? t("sysPanels", { panels: nf(r.panels) }) : t("sys"));
  set("rKwp", r ? nf(r.kwp, r.kwp < 10 ? 2 : 1) + " kWp" : "–");
  set("rArea", r ? nf(r.area) + " m²" : "–");
  set("rCost", r ? money(r.cost) : "–");
  box.querySelector('[data-f="rCost"]').style.textDecoration = r ? "" : "none";
  /* figures stay hidden until "See results" (and, with LEAD_ENDPOINT set, a phone number) */
  set("rSave", !r ? "–" : hide ? dots : money(r.save));
  set("rPct", !r ? "–" : hide ? "••%" : nf(r.pct, r.pct < 10 ? 1 : 0) + "%");
  set("r20", !r ? "–" : hide ? dots : money(r.y20));
  const photoOnly = !r && !!photo();
  gate.hidden = !(live && locked);
  set("gateTxt", photoOnly ? t("gatePhoto") : t("gate"));
  set("goLeadTxt", photoOnly ? t("send") : t("unlock"));
  ok.hidden = !s.unlocked;
}
function setBill(n) { state.bill = n; bill.value = n ? nf(n) : ""; set("billErr", ""); render(); }

box.querySelectorAll("[data-type]").forEach(b => b.addEventListener("click", () => {
  state.type = b.dataset.type; state.group = SAME_AS[state.type] || state.type; renderQuick(); renderCase(); render();
}));
quick.addEventListener("click", e => { const b = e.target.closest("button"); if (b) setBill(+b.dataset.bill); });
bill.addEventListener("input", () => {
  const tail = bill.value.length - bill.selectionStart; /* keep the caret in place while separators move */
  setBill(digits(bill.value));
  const p = Math.max(0, bill.value.length - tail);
  bill.setSelectionRange(p, p);
});
bill.addEventListener("keydown", e => { if (e.key === "Enter") $("sc-go").click(); });
$("sc-go").addEventListener("click", () => {
  if (!state.bill && !photo()) { set("billErr", live ? t("billErr") : t("hintEmpty")); bill.focus(); return; }
  state.shown = true;
  if (!live) state.unlocked = true;
  render();
  track("calc_result", { customer_type: CRM_TYPE[state.type], bill_vnd: state.bill });
  if (root.matchMedia("(max-width:860px)").matches) res.scrollIntoView({ behavior: "smooth", block: "start" });
  if (!gate.hidden) phone.focus({ preventScroll: true });
});

if (live) {
  upload.hidden = false;
  const label = upload.querySelector("label"), chosen = $("sc-file");
  const showFile = () => { const f = photo(); label.hidden = !!f; chosen.hidden = !f; set("fileName", f ? f.name : ""); set("billErr", ""); render(); };
  file.addEventListener("change", () => {
    const f = photo(), big = !!f && f.size > PHOTO_MAX;
    if (big) file.value = "";
    showFile();
    if (big) set("billErr", t("eFile"));
    else if (f) track("bill_photo_added", { customer_type: CRM_TYPE[state.type] });
  });
  $("sc-x").addEventListener("click", () => { file.value = ""; showFile(); file.focus(); });
  phone.addEventListener("input", () => { set("err", ""); phone.removeAttribute("aria-invalid"); });
  gate.addEventListener("submit", async e => {
    e.preventDefault();
    if ($("sc-hp").value) return; /* honeypot */
    const n = normPhone(phone.value);
    if (!n) { set("err", t("ePhone")); phone.setAttribute("aria-invalid", "true"); phone.focus(); return; }
    const r = estimate(state.group, state.bill), f = photo(), q = new URLSearchParams(location.search), utm = {};
    ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid"].forEach(k => { if (q.get(k)) utm[k] = q.get(k); });
    const lead = { phone: n, contact_notice: gate.querySelector(".sc-priv").textContent, submitted_at: new Date().toISOString(),
      source_type: "inbound", source_channel: "smartsolar_website", source_channel_detail: f ? "savings_calculator_bill_photo" : "savings_calculator",
      customer_type: CRM_TYPE[state.type], monthly_evn_bill_vnd: state.bill || null, estimated_capacity_kwp: r ? +r.kwp.toFixed(2) : null,
      calculator: r ? { kwh_month: Math.round(r.kwh), panels: r.panels, est_system_cost_vnd: Math.round(r.cost), est_monthly_savings_vnd: Math.round(r.save), est_savings_pct: +r.pct.toFixed(1) } : null,
      lang: LANG, page: location.href, referrer: doc.referrer || null, utm };
    const go = gate.querySelector(".sc-go"); go.disabled = true;
    try {
      if (f) lead.bill_photo = await readPhoto(f);
      /* text/plain: Apps Script can't answer the preflight request that JSON would trigger */
      const resp = await fetch(LEAD_ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(lead) });
      if (!resp.ok || (await resp.json()).ok !== true) throw new Error("lead not saved");
      state.unlocked = true; set("okTxt", t("ok")); ok.querySelector("a").textContent = t("okZalo"); render();
      track(f ? "bill_uploaded" : "lead_submit", { customer_type: CRM_TYPE[state.type] });
    } catch (x) { set("err", t("eSend", { hotline: HOTLINE })); }
    finally { go.disabled = false; }
  });
}
/* the browser may restore a typed amount on reload */
renderQuick(); renderCase(); setBill(digits(bill.value));
})(typeof window !== "undefined" ? window : globalThis);
