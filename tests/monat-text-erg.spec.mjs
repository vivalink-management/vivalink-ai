import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

test("Monatsabschluss Text: Ergebnis enthält Vergleichswerte (neuer Test)", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const txt = await page.evaluate(() => {
    const r = {
      m: "2023-01",
      laufend: false,
      cur: { ein: 1000, aus: 400, erg: 600, fix: 200, var: 200 },
      prev: { ein: 900, aus: 300, erg: 500 },
      avg: { ein: 950, aus: 350, erg: 550 },
      standEnde: null,
      kat: [],
      check: [],
    };
    return monthCloseText(r);
  });
  expect(txt).toContain("Ergebnis:");
  expect(txt).toMatch(/Ergebnis: .*\(Vormonat .*?, Ø 3 Monate .*?\)/);
  expect(g.errors).toEqual([]);
});
