/* Text editor for the website. Shows the real page in a frame: click a text and type.
   Sources are handled by content.js, reading and saving by store.js. */
(function () {
"use strict";
const { read, apply, placeholders, prerenderPrices, sized } = SiteContent;
const $ = id => document.getElementById(id);
const NAME = { vi: "Vietnamese", en: "English" };
const frame = $("view"), list = $("list");
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

let store, pages, files = {};            /* files: path -> saved source */
let page, lang = "vi", mode = "edit", size = "desktop", selected = null;
let changes = {};                        /* "vi|key" -> {now, was} */
const newImages = new Map();             /* path -> Blob: chosen images that aren't saved yet */
const cache = new Map();                 /* path -> Map(key -> text) */

/* ---------- texts ---------- */
function texts(p, l) {
  if (!p[l]) return new Map();
  if (!cache.has(p[l])) {
    const m = new Map();
    for (const t of read(files[p[l]], p.id)) if (!m.has(t.key)) m.set(t.key, t);
    cache.set(p[l], m);
  }
  return cache.get(p[l]);
}
const saved = (l, key) => { for (const p of [page, ...pages]) { const t = texts(p, l).get(key); if (t) return t; } return null; };
const value = (l, key) => { const c = changes[l + "|" + key]; if (c) return c.now; const t = saved(l, key); return t ? t.value : null; };
const usedOn = (l, key) => pages.filter(p => texts(p, l).has(key));
const forLang = l => Object.fromEntries(Object.entries(changes).filter(([k]) => k.startsWith(l + "|")).map(([k, c]) => [k.slice(3), c.now]));

const inert = document.implementation.createHTMLDocument("").body;
function fromHTML(html) { inert.innerHTML = html; return inert; }
const plain = (t, v) => t.kind === "image" ? v.split(" ")[0].split("/").pop() : t.kind === "plain" ? v : (fromHTML(v.replace(/<br\s*\/?>/gi, " ")), inert.textContent.replace(/\s+/g, " ").trim());

/* Tags that were in the text to begin with. Anything the browser adds while typing is dropped again. */
const own = new WeakSet();
function adopt(node) { node.querySelectorAll("*").forEach(n => { own.add(n); if (n.id || n.dataset.f) n.contentEditable = "false"; }); }
function html(node) {
  let s = "";
  node.childNodes.forEach(n => {
    if (n.nodeType === 3) s += n.data.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    else if (n.nodeType !== 1) return;
    else if (n.localName === "br") s += "<br>";
    else if (!own.has(n)) s += html(n);
    else s += "<" + n.localName + Array.from(n.attributes).filter(a => a.name !== "contenteditable")
      .map(a => " " + a.name + '="' + a.value.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '"').join("") + ">" + html(n) + "</" + n.localName + ">";
  });
  return s;
}
function typed(node, was) {
  let s = html(node);
  if (!/<br>\s*$/.test(was)) s = s.replace(/(<br>)+$/, "");   /* browsers keep an empty line at the end */
  return /\u00a0|&nbsp;/.test(was) ? s : s.replace(/\u00a0/g, " ");
}
function same(t, a, b) {
  if (t.kind !== "html") return a === b;
  const norm = v => { const n = fromHTML(v); adopt(n); return html(n); };
  return norm(a) === norm(b);
}

function change(l, key, now, from) {
  const t = saved(l, key), id = l + "|" + key;
  if (same(t, now, t.value)) delete changes[id]; else changes[id] = { now, was: t.value };
  keepDraft();
  if (l === lang) show(key, from);
  refresh(key, from);
}

/* Unsaved work survives a closed tab. */
function keepDraft() {
  /* chosen images are too big to keep: they have to be chosen again after closing the tab */
  const texts = Object.fromEntries(Object.entries(changes).filter(([id]) => saved(id.slice(0, 2), id.slice(3)).kind !== "image"));
  try { localStorage.setItem("site-editor-draft", JSON.stringify(texts)); } catch { /* storage full or blocked */ }
}
function restoreDraft() {
  let d = {}, lost = 0;
  try { d = JSON.parse(localStorage.getItem("site-editor-draft")) || {}; } catch { /* no draft */ }
  for (const [id, c] of Object.entries(d)) {
    const t = saved(id.slice(0, 2), id.slice(3));
    if (t && t.value === c.was) changes[id] = c; else if (!t || t.value !== c.now) lost++;
  }
  const n = Object.keys(changes).length;
  if (n || lost) toast((n ? "Restored " + n + " unsaved change" + (n > 1 ? "s" : "") + " from last time." : "") +
    (lost ? " " + lost + " older change" + (lost > 1 ? "s were" : " was") + " left out because the saved text is different now." : ""));
}

/* ---------- page view ---------- */
let doc = null, place = null, wide = false;
const inFrame = key => doc ? Array.from(doc.querySelectorAll('[data-t="' + key + '"],[data-img="' + key + '"]')) : [];
/* the photos an image description belongs to */
const described = key => doc ? Array.from(doc.querySelectorAll('img[data-ta~="alt:' + key + '"]')) : [];
const spots = key => { const n = inFrame(key); return n.length ? n : described(key); };
/* an image that isn't saved yet has no address on the website: show it from memory */
function showImage(key) {
  const file = newImages.get(value(lang, key).split(" ")[0]);
  if (!file.url) file.url = URL.createObjectURL(file.blob);
  inFrame(key).forEach(n => { n.removeAttribute("srcset"); n.src = file.url; });
}
function topKey() {
  if (!doc || !doc.body) return null;
  for (const n of doc.querySelectorAll("body [data-t]")) { const r = n.getBoundingClientRect(); if (r.height && r.top >= 90 && !/^header/.test(n.dataset.t)) return { key: n.dataset.t, top: r.top }; }
  return null;
}
function render(keepPlace) {
  place = keepPlace ? topKey() : null;
  const path = page[lang], dir = path.replace(/[^/]*$/, "");
  const src = apply(files[path], page.id, forLang(lang));
  doc = null;
  frame.srcdoc = src.replace(/<head>/i, () => '<head><base href="' + new URL("../" + dir, location.href).href + '">');
}
frame.addEventListener("load", () => {
  doc = frame.contentDocument;
  if (!doc || !doc.body) return;
  const css = doc.createElement("style");
  css.textContent = "html.ed [data-t]{cursor:text}html.ed [data-t]:hover{outline:2px dashed #1d5fd1;outline-offset:3px}" +
    "html.ed [data-t].ed-on{outline:2px solid #1d5fd1;outline-offset:3px}html.ed [data-t]:empty{display:inline-block;min-width:2em;min-height:1em;outline:2px dashed #b3261e}" +
    "html.ed img[data-ta*='alt:'].ed-on{outline:3px solid #1d5fd1;outline-offset:-6px}html.ed [data-img]{cursor:pointer}html.ed [data-img]:hover{outline:3px dashed #1d5fd1;outline-offset:-6px}html.ed [data-img].ed-on{outline:3px solid #1d5fd1;outline-offset:-6px}" +
    "html.ed [data-t][contenteditable=true]{user-select:text;-webkit-user-select:text}";
  doc.head.append(css);
  doc.documentElement.classList.toggle("ed", mode === "edit");
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("submit", e => e.preventDefault());
  doc.addEventListener("focusout", e => { if (e.target.isContentEditable) e.target.contentEditable = "false"; });
  for (const [id, c] of Object.entries(changes)) if (id.startsWith(lang + "|") && newImages.has(c.now.split(" ")[0])) showImage(id.slice(3));
  wide = overflows();
  const jump = place && inFrame(place.key)[0];
  if (jump) {
    const behavior = "instant";
    frame.contentWindow.scrollTo({ top: jump.getBoundingClientRect().top + frame.contentWindow.scrollY - place.top, behavior });
  }
  if (selected) mark(selected);
});
const overflows = () => doc.documentElement.scrollWidth > doc.documentElement.clientWidth + 1;

function onClick(e) {
  const at = doc.elementsFromPoint(e.clientX, e.clientY);
  const target = e.target.closest("[data-t]") || at.map(n => n.closest("[data-t]")).find(Boolean);
  const link = e.target.closest("a[href]");
  if (mode === "edit") {
    const img = e.target.closest("[data-img]");
    if (img) { e.preventDefault(); e.stopPropagation(); return select(img.dataset.img, "page"); }
    const photo = !target && e.target.closest('img[data-ta*="alt:"]');
    if (photo) { e.preventDefault(); e.stopPropagation(); return select(/alt:(\S+)/.exec(photo.dataset.ta)[1], "page"); }
    const text = target || (link && link.querySelector("[data-t]"));
    if (text) {
      e.preventDefault(); e.stopPropagation();
      if (text.contentEditable !== "true") { select(text.dataset.t, "page"); editInPlace(text, e); }
      return;
    }
  }
  if (!link) return;
  e.preventDefault();
  follow(link);
}
/* "Try the page": links to other pages of the website open here, the rest in a new tab. */
function follow(link) {
  const url = new URL(link.href), root = new URL("../", location.href).href, here = url.href.split("#")[0];
  if (here.startsWith(root) || here === root.slice(0, -1)) {
    const path = here.slice(root.length).replace(/(^|\/)$/, "$1index.html");
    const p = pages.find(x => x.vi === path || x.en === path);
    if (p && page[lang] !== path) { page = p; lang = p.en === path ? "en" : "vi"; selected = null; sync(); return render(false); }
    if (p && url.hash) { const n = doc.getElementById(url.hash.slice(1)); if (n) n.scrollIntoView({ behavior: "smooth" }); return; }
    if (p) return frame.contentWindow.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.open(url.href, "_blank", "noopener");
}

function editInPlace(node, e) {
  /* typing inside real buttons and form labels is unreliable in browsers: use the panel for those */
  if (node.closest("button,summary,option,label")) { const f = list.querySelector(".item.on .field"); if (f) f.focus(); return; }
  const key = node.dataset.t, t = saved(lang, key);
  adopt(node);
  node.contentEditable = "true";
  node.focus({ preventScroll: true });
  const r = doc.caretRangeFromPoint ? doc.caretRangeFromPoint(e.clientX, e.clientY) : null;
  if (r && node.contains(r.startContainer)) { const s = doc.getSelection(); s.removeAllRanges(); s.addRange(r); }
  if (!node.edReady) { node.edReady = true; typing(node, t, () => change(lang, key, typed(node, t.value), node)); }
}
/* plain typing only: Enter makes a line break, pasted text loses its formatting */
function typing(node, t, done) {
  const d = node.ownerDocument;
  node.addEventListener("keydown", e => {
    if (e.isComposing) return;
    if (e.key === "Enter") { e.preventDefault(); d.execCommand("insertLineBreak"); }
    if (e.key === "Escape") node.blur();
  });
  node.addEventListener("beforeinput", e => { if (/^format|insert(Ordered|Unordered|Horizontal|Link)/.test(e.inputType)) e.preventDefault(); });
  node.addEventListener("paste", e => { e.preventDefault(); d.execCommand("insertText", false, e.clipboardData.getData("text/plain").replace(/\s*\n\s*/g, " ").trim()); });
  node.addEventListener("drop", e => e.preventDefault());
  node.addEventListener("input", done);
}

/* put a changed text into the page without reloading it */
let timer = 0;
function show(key, from) {
  if (!doc) return;
  const t = saved(lang, key), v = value(lang, key);
  if (t.kind === "image") { if (newImages.has(v.split(" ")[0])) showImage(key); else render(true); return; }
  if (t.tag === "script") { clearTimeout(timer); timer = setTimeout(() => render(true), 500); return; }
  inFrame(key).forEach(n => { if (n !== from && n.localName !== "title") { n.innerHTML = v; } });
  doc.querySelectorAll('[data-ta~="' + (t.attr || "") + ":" + key + '"]').forEach(n => n.setAttribute(t.attr, v));
}
function mark(key) {
  doc.querySelectorAll(".ed-on").forEach(n => n.classList.remove("ed-on"));
  spots(key).forEach(n => n.classList.add("ed-on"));
}
/* bring a text into view, opening the FAQ answer or menu it is in */
function reveal(key) {
  const n = spots(key)[0];
  if (!n || !doc.body.contains(n)) return;
  for (let p = n; p && p !== doc.body; p = p.parentElement) {
    if (p.localName === "details") p.open = true;
    if (p.style.display === "none") p.style.removeProperty("display");
  }
  const r = n.getBoundingClientRect();
  if (r.height && (r.top < 100 || r.bottom > frame.contentWindow.innerHeight - 20)) n.scrollIntoView({ block: "center", behavior: "smooth" });
}

function fit() {
  const s = $("stage"), W = s.clientWidth, H = s.clientHeight;
  const w = size === "phone" ? 390 : size === "tablet" ? 820 : Math.max(W, 1280), k = Math.min(1, W / w);
  frame.style.cssText = `width:${w}px;height:${H / k}px;transform:scale(${k});left:${Math.max(0, (W - w * k) / 2)}px`;
}
addEventListener("resize", fit);

/* ---------- list of texts ---------- */
const META = { title: "Page title (browser tab and Google)", description: "Description in Google results", socialTitle: "Title when shared on social media",
  socialDescription: "Description when shared on social media", imageAlt: "Description of the sharing image", socialImageAlt: "Description of the sharing image" };
const LABEL = { alt: "Image description", "aria-label": "Screen-reader label", placeholder: "Hint inside a form field", title: "Tooltip", "data-welcome-message": "Zalo chat greeting" };
function groupOf(t) {
  const [a, b] = t.key.split(".");
  if (a === "shared") return "zalo";
  if (b === "js") return "js";
  if (t.kind === "image") return "images";
  if (b === "meta") return "meta";
  if (t.attr && t.attr !== "placeholder") return "labels";
  return a === "header" || a === "footer" || a === "cta" ? a : t.key.replace(/\.[^.]*$/, "");
}
const FIXED = { images: "Images", header: "Top menu", footer: "Footer", cta: "Contact banner", zalo: "Zalo chat", js: "Tool messages and labels", meta: "Google title and description", labels: "Image descriptions and hidden labels" };
function drawList() {
  const mine = texts(page, lang), groups = new Map();
  for (const t of mine.values()) { const g = groupOf(t); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); }
  const order = ["meta", ...[...groups.keys()].filter(g => !FIXED[g]), "images", "cta", "js", "header", "footer", "labels", "zalo"].filter(g => groups.has(g));
  list.replaceChildren(...order.map(g => {
    const items = groups.get(g), d = el("details");
    const head = items.find(t => /^h[1-4]$/.test(t.tag)) || items.find(t => plain(t, t.value).length > 3) || items[0];
    const name = FIXED[g] || plain(head, value(lang, head.key));
    d.open = !FIXED[g] || g === "images" || g === "meta";
    d.append(el("summary", "", name.length > 60 ? name.slice(0, 58) + "…" : name), ...items.map(t => { const i = el("div", "item"); i.dataset.k = t.key; drawItem(i, t); return i; }));
    return d;
  }));
  filter();
}
const caption = t => t.kind === "image" ? "Image" : t.key.includes(".meta.") ? META[t.key.split(".").pop()] : LABEL[t.attr] || "";
const row = key => list.querySelector('.item[data-k="' + key + '"]');
function drawItem(box, t) {
  const on = selected === t.key, other = lang === "vi" ? "en" : "vi", cap = caption(t);
  box.className = "item" + (on ? " on" : "") + (changes["vi|" + t.key] || changes["en|" + t.key] ? " changed" : "");
  const b = el("button"); b.type = "button";
  if (cap) b.append(el("b", "", cap));
  b.append(plain(t, value(lang, t.key)) || "(empty)");
  b.addEventListener("click", () => select(t.key, "list"));
  box.replaceChildren(b);
  if (!on) return;
  if (cap) box.append(el("h3", "", cap));
  if (t.kind === "image") return drawImage(box, t);
  const photo = t.attr === "alt" && described(t.key)[0];
  if (photo) { const pic = el("img", "pic whole"); pic.src = photo.currentSrc || photo.src; pic.alt = ""; box.append(pic); }
  for (const l of [lang, other]) {
    const s = saved(l, t.key);
    if (!s) { box.append(el("p", "note", page[l] ? "This text is only on the " + NAME[lang] + " page." : "This page has no " + NAME[l] + " version.")); continue; }
    const lab = el("div", "lab"), id = l + "|" + t.key, undo = el("button", "", "Undo change");
    lab.append(el("span", "", NAME[l]), undo);
    undo.type = "button"; undo.hidden = !changes[id];
    undo.addEventListener("click", () => { change(l, t.key, s.value); drawItem(box, t); });
    const f = el(s.kind === "plain" ? "textarea" : "div", "field");
    f.setAttribute("aria-label", NAME[l]); f.lang = l; f.spellcheck = false; f.dataset.l = l;
    fill(f, s, value(l, t.key));
    if (s.kind === "plain") {
      f.rows = Math.min(7, Math.ceil(value(l, t.key).length / 42) || 1);
      f.addEventListener("input", () => change(l, t.key, f.value.replace(/\s*\n\s*/g, " "), f));
    } else { f.contentEditable = "true"; f.setAttribute("role", "textbox"); typing(f, s, () => change(l, t.key, typed(f, s.value), f)); }
    box.append(lab, f);
  }
  const n = usedOn(lang, t.key).length, need = placeholders(saved(lang, t.key).value), link = doc && inFrame(t.key)[0] && inFrame(t.key)[0].closest('a[href^="tel:"],a[href^="mailto:"]');
  const problem = el("p", "note bad"); problem.setAttribute("role", "alert"); problem.dataset.p = ""; problem.hidden = true;
  box.append(problem);
  if (n > 1) box.append(el("p", "note", "Shown on " + n + " pages. A change here updates all of them."));
  if (need.length) box.append(el("p", "note", "Keep " + need.join(" and ") + " as written. The website fills in the number or word."));
  if (link) box.append(el("p", "note", "This is a link to " + decodeURIComponent(link.getAttribute("href").replace(/^\w+:/, "")) + ". Changing the text doesn't change what it calls or emails."));
  check(t.key);
}
/* An image: a preview and a button for each language */
function drawImage(box, t) {
  const both = el("label", "note both"), tick = el("input");
  tick.type = "checkbox"; tick.checked = ["vi", "en"].every(l => saved(l, t.key)) && value("vi", t.key) === value("en", t.key);
  both.append(tick, "Use the new image in both languages");
  for (const l of ["vi", "en"].filter(l => saved(l, t.key))) {
    const s = saved(l, t.key), path = value(l, t.key).split(" ")[0], file = newImages.get(path);
    const lab = el("div", "lab"), undo = el("button", "", "Undo change"), pic = el("img", "pic"), pick = el("label", "btn pickimg", "Replace image…"), input = el("input", "vh");
    lab.append(el("span", "", NAME[l]), undo);
    undo.type = "button"; undo.hidden = !changes[l + "|" + t.key];
    undo.addEventListener("click", () => { change(l, t.key, s.value); drawItem(box, t); });
    if (file && !file.url) file.url = URL.createObjectURL(file.blob);
    pic.src = file ? file.url : "../" + path; pic.alt = "";
    input.type = "file"; input.accept = "image/*"; input.setAttribute("aria-label", "Replace the " + NAME[l] + " image");
    input.addEventListener("change", async () => {
      const f = input.files[0];
      if (!f) return;
      input.disabled = true;
      try {
        const v = await shrink(f, s.value.split(" ")[0].replace(/[^/]*$/, ""));
        for (const x of tick.checked ? ["vi", "en"] : [l]) if (saved(x, t.key)) change(x, t.key, v);
      } catch { toast("This file can't be used. Choose a JPG, PNG or WebP photo."); }
      drawItem(box, t);
    });
    pick.append(input); box.append(lab, pic, pick);
  }
  box.append(both, el("p", "note", "Landscape photos at least 1600 pixels wide look best. Remember to update the image description too."));
  const n = usedOn(lang, t.key).length;
  if (n > 1) box.append(el("p", "note", "Shown on " + n + " pages. A change here updates all of them."));
}
/* Make web-sized copies of a photo, named so they never replace an existing file. Returns its one-line description. */
async function shrink(file, folder) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const full = Math.min(bmp.width, 2000), small = [640, 1080, 1600].filter(w => w < full), made = [];
  for (const w of [full, ...small]) {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = w; c.height = Math.round(bmp.height * w / bmp.width);
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, c.width, c.height);
    let blob = await new Promise(r => c.toBlob(r, "image/webp", .82));
    if (!blob || blob.type !== "image/webp") blob = await new Promise(r => c.toBlob(r, "image/jpeg", .85));   /* Safari */
    made.push({ blob, w, h: c.height });
  }
  const name = file.name.replace(/\.\w+$/, "").toLowerCase().normalize("NFD").replace(/đ/g, "d").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "photo";
  const path = folder + name + "-" + Date.now().toString(36) + (made[0].blob.type === "image/webp" ? ".webp" : ".jpg");
  made.forEach((m, i) => newImages.set(i ? sized(path, m.w) : path, { blob: m.blob }));
  return path + " " + full + "x" + made[0].h + " " + small.join(",");
}
function fill(f, t, v) { if (t.kind === "plain") f.value = v; else { f.innerHTML = v; adopt(f); } }
const broken = (l, key) => { const t = saved(l, key), v = value(l, key); return placeholders(t.value).join() !== placeholders(v).join(); };
function check(key) {
  const box = row(key), p = box && box.querySelector("[data-p]");
  if (!p) return;
  let msg = "";
  box.querySelectorAll(".field").forEach(f => {
    const off = broken(f.dataset.l, key);
    f.classList.toggle("off", off);
    if (off) msg = "Put back " + placeholders(saved(f.dataset.l, key).value).join(" and ") + " in the " + NAME[f.dataset.l] + " text. It can't be saved without it.";
  });
  if (!msg && doc && !wide && overflows()) msg = "The text is too wide for this screen size. Shorten it so the page doesn't scroll sideways.";
  p.textContent = msg; p.hidden = !msg;
}
/* after a change: update the row, the other field for the same text and the buttons */
function refresh(key, from) {
  const box = row(key);
  if (box) {
    box.classList.toggle("changed", !!(changes["vi|" + key] || changes["en|" + key]));
    const t = saved(lang, key), b = box.querySelector("button");
    if (b.lastChild) b.lastChild.textContent = plain(t, value(lang, key)) || "(empty)";
    box.querySelectorAll(".field").forEach(f => {
      const l = f.dataset.l;
      f.previousElementSibling.lastChild.hidden = !changes[l + "|" + key];
      if (f !== from && l === lang) fill(f, saved(l, key), value(l, key));
    });
    check(key);
  }
  buttons();
}
function select(key, from) {
  const before = selected;
  selected = key;
  if (before && before !== key && row(before)) drawItem(row(before), saved(lang, before));
  const box = row(key);
  if (!box) return;
  if (from === "page" && $("find").value) { $("find").value = ""; filter(); }
  box.closest("details").open = true;
  drawItem(box, saved(lang, key));
  if (doc) { mark(key); if (from === "list") reveal(key); }
  if (from === "list") { const f = box.querySelector(".field"); if (f) f.focus({ preventScroll: true }); }
  box.scrollIntoView({ block: "nearest" });
}
const fold = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
function filter() {
  const q = fold($("find").value.trim());
  let any = false;
  list.querySelectorAll("details").forEach(d => {
    let hit = false;
    d.querySelectorAll(".item").forEach(i => {
      const k = i.dataset.k, ok = !q || ["vi", "en"].some(l => { const t = saved(l, k); return t && fold(plain(t, value(l, k))).includes(q); });
      i.hidden = !ok; hit = hit || ok;
    });
    d.hidden = !hit; any = any || hit;
    if (q && hit) { if (d.dataset.was === undefined) d.dataset.was = d.open ? "1" : ""; d.open = true; }
    else if (!q && d.dataset.was !== undefined) { d.open = d.dataset.was === "1" || !!d.querySelector(".item.on"); delete d.dataset.was; }
  });
  const none = list.querySelector(".none");
  if (any && none) none.remove(); else if (!any && !none) list.append(el("p", "none", "No text on this page matches."));
}
$("find").addEventListener("input", filter);

/* ---------- top bar ---------- */
function sync() {
  for (const [id, v] of [["lang", lang], ["mode", mode], ["size", size]]) $(id).querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
  $("page").value = page.id;
  const en = $("lang").querySelector('[data-v="en"]');
  en.disabled = !page.en; en.title = page.en ? "" : "This page has no English version";
  drawList(); fit(); buttons();
}
function buttons() {
  const n = Object.keys(changes).length;
  $("save").disabled = !n; $("save").textContent = n ? "Save " + n + " change" + (n > 1 ? "s" : "") : "Save";
  $("discard").hidden = !n;
}
$("page").addEventListener("change", e => { page = pages.find(p => p.id === e.target.value); if (!page[lang]) lang = "vi"; selected = null; $("find").value = ""; sync(); render(false); });
const pressed = (id, fn) => $(id).addEventListener("click", e => { const b = e.target.closest("button"); if (b && !b.disabled) fn(b.dataset.v); });
pressed("lang", v => { if (v === lang) return; lang = v; if (selected && !texts(page, lang).has(selected)) selected = null; sync(); render(true); });
pressed("mode", v => { mode = v; if (doc) { doc.documentElement.classList.toggle("ed", v === "edit"); if (v === "try") doc.querySelectorAll(".ed-on").forEach(n => n.classList.remove("ed-on")); } sync(); });
pressed("size", v => { size = v; sync(); setTimeout(() => { if (doc) wide = overflows(); }, 300); });

let toastTimer = 0;
function toast(text) { $("toast").textContent = text; $("toast").hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $("toast").hidden = true; }, 7000); }

$("discard").addEventListener("click", () => $("ask").showModal());
$("askNo").addEventListener("click", () => $("ask").close());
$("askYes").addEventListener("click", () => { changes = {}; keepDraft(); $("ask").close(); sync(); render(true); });

/* ---------- save ---------- */
const placeName = (l, key) => { const on = usedOn(l, key); return on.length > 1 ? on.length + " pages" : on[0].name; };
$("save").addEventListener("click", () => {
  const bad = Object.keys(changes).find(id => broken(id.slice(0, 2), id.slice(3)));
  if (bad) {
    const l = bad.slice(0, 2), key = bad.slice(3);
    page = usedOn(l, key)[0]; lang = l; selected = null; sync(); render(false); select(key, "list");
    return toast("One text is missing a part the website fills in. Put it back, then save.");
  }
  $("reviewNote").textContent = store.local ? "This updates the website files on this computer. The live website changes only after the files are published."
    : "This publishes to the live website. It takes about 1 to 2 minutes to appear.";
  $("reviewYes").textContent = store.local ? "Save" : "Publish";
  $("reviewList").replaceChildren(...Object.entries(changes).map(([id, c]) => {
    const l = id.slice(0, 2), key = id.slice(3), t = saved(l, key), d = el("div", "chg");
    d.append(el("small", "", NAME[l] + " · " + placeName(l, key)), el("del", "", plain(t, c.was)), el("div", "", plain(t, c.now) || "(empty)"));
    return d;
  }));
  $("reviewErr").hidden = true;
  $("review").showModal();
});
$("reviewNo").addEventListener("click", () => $("review").close());
$("reviewYes").addEventListener("click", async () => {
  const yes = $("reviewYes"), label = yes.textContent, sending = changes, touched = new Map();
  for (const id of Object.keys(sending)) for (const p of usedOn(id.slice(0, 2), id.slice(3))) touched.set(p[id.slice(0, 2)], [p, id.slice(0, 2)]);
  const byLang = { vi: forLang("vi"), en: forLang("en") };
  const rebuild = current => Object.fromEntries(Object.entries(current).map(([path, src]) => {
    const [p, l] = touched.get(path);
    let out = apply(src, p.id, byLang[l]);
    if (p.id === "prices" && Object.keys(byLang[l]).some(k => k.startsWith("prices.js."))) out = prerenderPrices(out, GiaDien, l);
    return [path, out];
  }));
  const names = [...new Set([...touched.values()].map(([p, l]) => p.name + " (" + l.toUpperCase() + ")"))];
  /* only the images still in use, with their smaller copies */
  const images = {};
  for (const c of Object.values(sending)) {
    const [path, , small] = c.now.split(" ");
    if (newImages.has(path)) for (const p of [path, ...(small ? small.split(",") : []).map(w => sized(path, w))]) images[p] = newImages.get(p).blob;
  }
  yes.disabled = $("reviewNo").disabled = true; yes.textContent = "Saving…"; $("reviewErr").hidden = true;
  try {
    Object.assign(files, await store.save([...touched.keys()], "content: update website text\n\n" + names.map(n => "- " + n).join("\n"), rebuild, images));
    cache.clear(); changes = {};  keepDraft();
    $("review").close(); sync();
    toast(store.local ? "Saved on this computer. Publish the files to update the live website." : "Published. The live website updates in about 1 to 2 minutes.");
  } catch (e) { $("reviewErr").textContent = "Not saved. " + e.message + " Your changes are still here."; $("reviewErr").hidden = false; }
  finally { yes.disabled = $("reviewNo").disabled = false; yes.textContent = label; }
});
$("review").addEventListener("cancel", e => { if ($("reviewYes").disabled) e.preventDefault(); });

/* ---------- start ---------- */
async function open(s) {
  files = await s.load(pages.flatMap(p => [p.vi, p.en].filter(Boolean)));
  store = s;
  $("page").replaceChildren(...pages.map(p => { const o = el("option", "", p.name); o.value = p.id; return o; }));
  page = pages[0];
  restoreDraft(); sync(); render(false);
}
(async () => {
  pages = await (await fetch("./pages.json", { cache: "no-store" })).json();
  const s = await SiteStore.detect();
  if (s) return open(s).catch(e => toast(e.message));
  $("login").hidden = false;
  $("key").focus();
  $("login").addEventListener("submit", async e => {
    e.preventDefault();
    const b = $("login").querySelector("button"); b.disabled = true; b.textContent = "Opening…"; $("loginErr").hidden = true;
    try { await open(SiteStore.github($("key").value.trim())); $("key").value = ""; $("login").hidden = true; fit(); }
    catch (x) { $("loginErr").textContent = x.message; $("loginErr").hidden = false; }
    finally { b.disabled = false; b.textContent = "Open the editor"; }
  });
})();
})();
