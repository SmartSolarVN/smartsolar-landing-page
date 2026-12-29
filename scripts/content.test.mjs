// Text keys used by the editor at /admin/. Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const sandbox = {};
sandbox.globalThis = sandbox;
vm.runInNewContext(await read("admin/content.js"), sandbox);
const { read: texts, apply } = sandbox.SiteContent;
const PAGES = JSON.parse(await read("admin/pages.json"));

// texts that exist in one language only, because the articles differ
const ONE_LANGUAGE = new Set(["onepiano.impact.08", "press.s3.07", "press.s3.08", "press.s3.16", "press.s3.17", "press.s3.19", "press.s3.23"]);

test("Vietnamese and English pages have the same text keys", async () => {
  for (const p of PAGES.filter((p) => p.en)) {
    const [vi, en] = await Promise.all([p.vi, p.en].map(async (f) => new Set(Array.from(texts(await read(f), p.id), (t) => t.key))));
    const odd = [...vi].filter((k) => !en.has(k)).concat([...en].filter((k) => !vi.has(k))).filter((k) => !ONE_LANGUAGE.has(k));
    assert.deepEqual(odd, [], p.id);
  }
});

test("a text shared by several pages is the same on all of them", async () => {
  for (const lang of ["vi", "en"]) {
    const seen = {};
    for (const p of PAGES.filter((p) => p[lang])) {
      for (const t of texts(await read(p[lang]), p.id)) {
        assert.equal(seen[t.key] ?? t.value, t.value, `${p[lang]}: ${t.key}`);
        seen[t.key] = t.value;
      }
    }
  }
});

test("replacing an image changes its address, sizes and copies, and nothing else", () => {
  const img = (p, w, h, small) => `<img data-img="k" data-ta="alt:d" src="../${p}.webp" srcset="${[...small.map((s) => `../${p}-${s}w.webp ${s}w`), `../${p}.webp ${w}w`].join(", ")}" sizes="100vw" alt="x" width="${w}" height="${h}" />`;
  const src = img("a/F/old", 2000, 1500, [640, 1080]);
  assert.equal(texts(src, "p")[0].value, "a/F/old.webp 2000x1500 640,1080");
  assert.equal(apply(src, "p", { k: "a/F/new.webp 900x600 640" }), img("a/F/new", 900, 600, [640]));
});

test("every page in the sitemap names its own https address as the main one", async () => {
  for (const [, url] of (await read("sitemap.xml")).matchAll(/<loc>([^<]*)<\/loc>/g)) {
    const src = await read(new URL(url).pathname.slice(1) + "index.html");
    assert.deepEqual(Array.from(src.matchAll(/<link rel="canonical" href="([^"]*)"/g), (m) => m[1]), [url]);
  }
});

test("saving a text without changing it leaves the file as it was", async () => {
  for (const p of PAGES) for (const f of [p.vi, p.en].filter(Boolean)) {
    const src = await read(f), all = Object.fromEntries(Array.from(texts(src, p.id), (t) => [t.key, t.value]));
    assert.ok(apply(src, p.id, all) === src, f);
  }
});
