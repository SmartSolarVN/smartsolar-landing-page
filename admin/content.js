/* Reading and changing the text inside a page's HTML source.
 *
 * The pages are the only place text is stored. Each text is marked in the HTML:
 *   data-t="key"              the element's content
 *   data-ta="alt:key ..."     one or more attributes
 *   data-img="key"            an image that can be replaced (its src, srcset, width and height)
 *   <script id="page-text">   wording used by that page's script, keyed <page>.js.<name>
 * Changes replace only the text between its tags, so the rest of the file stays byte for byte the same.
 * No DOM needed: also used by scripts/*.mjs.
 */
(function (root) {
"use strict";
const TAG = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const RAW = /^(script|style|textarea)$/;
const attr = (tag, name) => { const m = new RegExp("\\s" + name + '="([^"]*)"').exec(tag); return m ? m[1] : null; };
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
const decode = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) =>
  h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : NAMED[n] ?? m);
const encode = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const BLOCK = /(<script type="application\/json" id="page-text">)([\s\S]*?)(<\/script>)/;

/* An image is described in one line that is the same in both languages: path from the site root, size, and the
   widths of its smaller copies, e.g. "a/Folder/photo.webp 1600x1200 640,1080" (copies: photo-640w.webp, …). */
const sized = (path, w) => path.replace(/(\.\w+)$/, "-" + w + "w$1");
function readImage(tag) {
  const w = attr(tag, "width"), small = (attr(tag, "srcset") || "").split(",").map(s => parseInt(s.trim().split(/\s+/)[1], 10)).filter(n => n && n !== +w);
  return (attr(tag, "src") || "").replace(/^(\.\.?\/)+/, "") + " " + w + "x" + attr(tag, "height") + " " + small.join(",");
}
function imageAttrs(value, up) {
  const [path, size, small] = value.split(" "), [width, height] = size.split("x");
  const list = (small ? small.split(",") : []).map(w => up + sized(path, w) + " " + w + "w").concat(up + path + " " + width + "w");
  return { src: up + path, srcset: list.join(", "), width, height };
}

/* Every marked text: {key, kind: "html" | "plain" | "image", attr, tag, section heading?, start, end, value} in page order.
   html values are HTML (text plus simple tags such as <br> and links); plain values are ordinary text. */
function scan(src) {
  const out = [], open = [];
  let m;
  TAG.lastIndex = 0;
  while ((m = TAG.exec(src))) {
    if (!m[2]) continue;
    const tag = m[2].toLowerCase(), at = m.index, end = TAG.lastIndex;
    if (m[1]) {
      for (let i = open.length - 1; i >= 0; i--) if (open[i].tag === tag && --open[i].depth === 0) {
        const o = open[i];
        o.item.end = at;
        o.item.value = src.slice(o.item.start, at);
        if (tag === "title") o.item.value = decode(o.item.value);
        open.splice(i, 1);
      }
      continue;
    }
    for (const o of open) if (o.tag === tag) o.depth++;
    const list = attr(m[0], "data-ta"), key = attr(m[0], "data-t"), img = attr(m[0], "data-img");
    if (img) {
      const value = readImage(m[0]), up = /^(?:\.\.?\/)*/.exec(attr(m[0], "src"))[0];
      for (const name of ["src", "srcset", "width", "height"]) {
        const a = new RegExp("\\s" + name + '="').exec(m[0]);
        if (!a) continue;
        const start = at + a.index + a[0].length;
        out.push({ key: img, kind: "image", attr: name, tag, start, end: src.indexOf('"', start), value, up });
      }
    }
    if (list) for (const pair of list.split(" ")) {
      const i = pair.indexOf(":"), name = pair.slice(0, i), a = new RegExp("\\s" + name + '="').exec(m[0]);
      if (!a) continue;
      const start = at + a.index + a[0].length, stop = src.indexOf('"', start);
      out.push({ key: pair.slice(i + 1), kind: "plain", attr: name, tag, start, end: stop, value: decode(src.slice(start, stop)) });
    }
    if (key) {
      const item = { key, kind: tag === "title" ? "plain" : "html", tag, start: end, end, value: "" };
      out.push(item);
      open.push({ tag, depth: 1, item });
    }
    if (RAW.test(tag)) { const c = src.toLowerCase().indexOf("</" + tag, end); if (c >= 0) TAG.lastIndex = c; }
  }
  return out;
}

/* Wording used by the page's script, as [name, text] pairs. */
function scriptText(src) {
  const m = BLOCK.exec(src);
  return m ? Object.entries(JSON.parse(m[2])) : [];
}

/* All texts of a page. */
function read(src, page) {
  return scan(src).concat(scriptText(src).map(([k, v]) => ({ key: page + ".js." + k, kind: "plain", tag: "script", value: v })));
}

/* The source with new values. changes: {key: value}. Keys the page doesn't have are ignored. */
function apply(src, page, changes) {
  const has = k => Object.prototype.hasOwnProperty.call(changes, k);
  for (const it of scan(src).filter(i => has(i.key)).sort((a, b) => b.start - a.start)) {
    const v = changes[it.key];
    src = src.slice(0, it.start) + (it.kind === "html" ? v : it.kind === "image" ? imageAttrs(v, it.up)[it.attr] : encode(v)) + src.slice(it.end);
  }
  const pairs = scriptText(src);
  if (pairs.some(([k]) => has(page + ".js." + k))) {
    const next = Object.fromEntries(pairs.map(([k, v]) => [k, has(page + ".js." + k) ? changes[page + ".js." + k] : v]));
    let json = "\n" + JSON.stringify(next, null, 1).replace(/</g, "\\u003c") + "\n";
    if (BLOCK.exec(src)[2].includes("\r\n")) json = json.replace(/\n/g, "\r\n");
    src = src.replace(BLOCK, (_m, a, _b, c) => a + json + c);
  }
  return src;
}

/* {placeholders} a text must keep: the script fills them with a number or a word. */
const placeholders = s => (String(s).match(/\{\w+\}/g) || []).sort();

/* Electricity prices page: write the default tariff view and the time-of-use chart into the HTML, for search
   engines and visitors without JavaScript. api is GiaDien from gia-dien.js. */
function prerenderPrices(src, api, lang) {
  api.setLang(lang);
  api.setText(Object.fromEntries(scriptText(src)));
  const t = api.tariffParts("commercial", "none"), esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const put = (re, inner) => { if (!re.test(src)) throw new Error("not found: " + re); src = src.replace(re, (_m, a, b) => a + inner + b); };
  const inner = (tag, id) => new RegExp(`(<${tag}\\b[^>]*\\bid="${id}"[^>]*>)[\\s\\S]*?(</${tag}>)`);
  /* the group cards are <button>s inside the div, so match up to the tariff panel instead */
  put(/(<div\b[^>]*\bid="groups"[^>]*>)[\s\S]*?(<\/div>\s*<div class="panel tariff">)/, api.groupsHTML("commercial"));
  put(inner("h2", "tariffTitle"), esc(t.title));
  put(inner("table", "tariffTable"), t.table);
  put(inner("p", "tariffSrc"), esc(t.src));
  put(/(<div id="tariffNotes">)[\s\S]*?(<\/div>\s*<p class="src")/, t.notes);
  put(inner("svg", "dayStrip"), api.dayStrip("new").inner);
  return src;
}

root.SiteContent = { read, apply, placeholders, prerenderPrices, sized };
})(typeof window !== "undefined" ? window : globalThis);
