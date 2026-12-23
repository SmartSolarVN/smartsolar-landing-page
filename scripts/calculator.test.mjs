// Savings calculator model (calculator.js → SavingsCalculator). Run: npm test
// Expected values are worked out by hand from the tariff tables, not from the code.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const sandbox = { Intl };
sandbox.globalThis = sandbox;
vm.runInNewContext(await readFile(new URL("../calculator.js", import.meta.url), "utf8"), sandbox);
const { estimate, normPhone, money, setLang } = sandbox.SavingsCalculator;

const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: expected ≈${expected}, got ${actual}`);

test("shop, 20 million VND bill", () => {
  // 3089×0.67 + 1880×0.08 + 5313×0.25 = 3548.3 VND/kWh. 18,518,519 ÷ 3548.3 = 5219 kWh; 70% = 3653 kWh.
  // 3653 ÷ (0.635 × 120) = 47.9 → 48 panels = 30.48 kWp, 183 m². 3653 × 3089 × 20% × 1.08 = 2,437,569.
  const r = estimate("commercial", 20e6);
  near(r.kwh, 5219, 1, "usage");
  assert.equal(r.panels, 48);
  near(r.kwp, 30.48, 1e-9, "kWp");
  assert.equal(r.area, 183);
  near(r.save, 2437569, 500, "monthly savings");
  near(r.pct, 12.19, 0.01, "bill reduction %");
  near(r.y20, 544.07e6, 0.2e6, "20-year savings");
  near(r.cost, 396.24e6, 1, "system cost");
});

test("household, 2 million VND bill", () => {
  // 1,851,852 excl. VAT → 647 kWh on the 5-tier scale; half = 323.5 kWh ÷ 76.2 = 4.2 → 5 panels.
  const r = estimate("residential", 2e6);
  near(r.kwh, 647, 1, "usage");
  assert.equal(r.panels, 5);
  near(r.save, 232258, 300, "monthly savings");
  near(r.pct, 11.6, 0.1, "bill reduction %");
});

test("an empty bill gives no result", () => {
  for (const group of ["residential", "commercial", "manufacturing"]) assert.equal(estimate(group, 0), null);
});

test("phone numbers", () => {
  assert.equal(normPhone("0901 234 567"), "+84901234567");
  assert.equal(normPhone("+84 901 234 567"), "+84901234567");
  assert.equal(normPhone("123"), "");
});

test("money in both languages", () => {
  setLang("vi"); assert.equal(money(2437569), "2,4 triệu đ");
  setLang("en"); assert.equal(money(2437569), "VND 2.4M");
});
