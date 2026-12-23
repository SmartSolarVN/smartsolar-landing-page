// Time-of-use chart (gia-dien.js → GiaDien.dayStrip). Run: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const sandbox = { Intl };
sandbox.globalThis = sandbox;
vm.runInNewContext(await read("gia-dien.js"), sandbox);
const { dayStrip } = sandbox.GiaDien;

test("new hours: one peak band, 17:30 to 22:30", () => {
  const { viewBox, inner } = dayStrip("new");
  assert.equal(viewBox, "0 0 860 150");
  // x = 12 + 17.5 ÷ 24 × 836 = 621.58; width = 5 ÷ 24 × 836 = 174.17
  assert.match(inner, /x="621\.58" y="80" width="174\.17" height="34" class="band-peak"/);
  assert.equal(inner.match(/band-peak/g).length, 1);
});

test("old hours: two peak bands", () => {
  assert.equal(dayStrip("old").inner.match(/band-peak/g).length, 2);
});

test("both pages have the chart written into the HTML", async () => {
  for (const page of ["gia-dien/index.html", "en/electricity-prices/index.html"]) {
    assert.ok((await read(page)).includes(dayStrip("new").inner), `${page}: run npm run prerender`);
  }
});
