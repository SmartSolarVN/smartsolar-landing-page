// Writes the default tariff view (commercial customers, current prices) and the
// time-of-use chart into the HTML of gia-dien/ and en/electricity-prices/, so search engines and
// visitors without JavaScript see them. gia-dien.js re-renders the same text in the browser.
// The text editor (/admin/) does the same when it saves; both use prerenderPrices() in admin/content.js.
//
// Run after editing the tariff data (G) in gia-dien.js:  npm run prerender

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import vm from "node:vm";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PAGES = { vi: "gia-dien/index.html", en: "en/electricity-prices/index.html" };

const sandbox = { Intl };
sandbox.globalThis = sandbox;
for (const file of ["gia-dien.js", "admin/content.js"]) vm.runInNewContext(await readFile(join(ROOT, file), "utf8"), sandbox);

for (const [lang, page] of Object.entries(PAGES)) {
  const path = join(ROOT, page);
  await writeFile(path, sandbox.SiteContent.prerenderPrices(await readFile(path, "utf8"), sandbox.GiaDien, lang));
  console.log(`updated ${page}`);
}
