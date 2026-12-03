// Savings calculator formula (gia-dien.js → GiaDien.savings). Run: npm test
// Expected values are worked out by hand from the tariff tables, not from the code.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const src = await readFile(new URL("../gia-dien.js", import.meta.url), "utf8");
const sandbox = { Intl };
sandbox.globalThis = sandbox;
vm.runInNewContext(src, sandbox);
const { savings } = sandbox.GiaDien;

const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: expected ≈${expected}, got ${actual}`);

test("household, 2 million VND bill, south roof: 4 panels, about 161k saved a month", () => {
  // Same model as the sales lookup table (SmartSolar_Bang_Tra_Tien_Dien).
  // 2,000,000 / 1.08 = 1,851,852 excl. VAT → 647 kWh on the 5-tier scale.
  // 647 × 12 × 30% ÷ 1342 = 1.74 kWp ÷ 0.62 = 2.8 → 3 → min 4 panels = 2.48 kWp, 15 m².
  // 2.48 × 1342 / 12 = 277 kWh × 78% = 216 kWh used → bill down to 431 kWh = 1,104,262
  // → 747,590 + VAT = 807,397; shown at 20% = 161,479. The % stays on the full figure: 40.4%.
  const r = savings({ type: "res", amount: 2000000, unit: "vnd", orient: "south" });
  assert.equal(r.panels, 4);
  near(r.kwp, 2.48, 1e-9, "kWp");
  assert.equal(r.area, 15);
  near(r.monthKwh, 647, 1, "usage");
  near(r.save, 161490, 100, "monthly savings incl. VAT");
  near(r.pct, 40.4, 0.1, "bill reduction %");
});

test("household panel count is even: a 4 million VND bill needs 6 panels", () => {
  // 4,000,000 / 1.08 → 1,129 kWh × 12 × 30% ÷ 1342 = 3.03 kWp ÷ 0.62 = 4.9 → 5 → 6 panels.
  const r = savings({ type: "res", amount: 4000000, unit: "vnd", orient: "south" });
  assert.equal(r.panels, 6);
  assert.equal(r.area, 22);
});

test("usage entered in kWh: 647 kWh gives the same system as a 2 million VND bill", () => {
  const r = savings({ type: "res", amount: 647, unit: "kwh", orient: "south" });
  assert.equal(r.panels, 4);
  near(r.bill, 2000000, 1000, "bill incl. VAT");
});

test("commercial low voltage, 20 million VND: PPA saves 15% on the solar kWh only", () => {
  // Day-and-evening profile: 3089×0.67 + 1880×0.08 + 5313×0.25 = 3548.3 VND/kWh average.
  // 18,518,519 / 3548.3 = 5219 kWh; 40% = 2088 kWh ÷ 67.68 = 30.8 → 31 panels = 19.22 kWp, 115 m².
  // 19.22 × 109.17 = 2098 kWh × 3089 (normal hour) × 15% × 1.08 = 1,049,9xx.
  const r = savings({ type: "com_lv", amount: 20000000, unit: "vnd", orient: "south" });
  assert.equal(r.panels, 31);
  assert.equal(r.area, 115);
  near(r.monthKwh, 5219, 2, "usage");
  near(r.save, 1049900, 1500, "monthly savings incl. VAT");
  near(r.pct, 5.25, 0.05, "bill reduction %");
});

test("an empty input gives an empty result, not NaN", () => {
  for (const type of ["res", "mfg_mv"]) {
    const r = savings({ type, amount: 0, unit: "vnd", orient: "south" });
    assert.equal(r.panels, 0);
    assert.equal(r.save, 0);
    assert.equal(r.pct, 0);
  }
});

test("amounts accept either decimal separator and thousands separators in both languages", () => {
  const { parseAmount } = sandbox.GiaDien;
  assert.equal(parseAmount("2,5"), 2.5);
  assert.equal(parseAmount("2.5"), 2.5);
  assert.equal(parseAmount("2,00"), 2);
  assert.equal(parseAmount("1.200"), 1200); // vi thousands
  assert.equal(parseAmount("1,200"), 1200); // en thousands
  assert.equal(parseAmount("1.234,5"), 1234.5);
  assert.equal(parseAmount("1,234.5"), 1234.5);
  assert.equal(parseAmount("647.5"), 647.5);
  assert.equal(parseAmount(""), 0);
  assert.equal(parseAmount("abc"), 0);
});
