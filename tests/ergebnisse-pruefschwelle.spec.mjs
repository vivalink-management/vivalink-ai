import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

test("erSchwelle liefert korrekten Schwellenwert (10 % über 800 → 880)", async ({ page }) => {
  await open(page);
  const result = await page.evaluate(() => {
    // Dummy‑Objekt mit Ausgangswert 800
    const z = { wert: 800 };
    // erSchwelle ist global im Skript ergebnisse.js definiert
    return erSchwelle(z);
  });
  expect(result).toBe(880);
});
