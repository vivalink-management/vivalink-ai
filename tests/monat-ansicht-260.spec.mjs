// 2.60: Ansicht Monatsabschluss – Verlust rot, Gewinn nicht rot (Lücke aus der Mutationsprüfung der neuen Übungen).
// iPhone/iPad (Chromium; WebKit in GitHub Actions). Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

async function zeige(page, ein, aus) {
  await page.evaluate(
    async ({ ein, aus }) => {
      const vm = ymAdd(ym(today()), -1);
      const f = (o) => ({ id: "fi-" + Math.random().toString(36).slice(2, 8), plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
      S.fin = [f({ art: "einnahme", betrag: ein, datum: vm + "-10", kat: "Meetup-Tickets" }), f({ art: "ausgabe", betrag: aus, datum: vm + "-12", kat: "Location und Raummiete" })];
      await save();
      mabSheet(vm);
    },
    { ein, aus },
  );
  return page.locator("#mabZahlen .mabzeile").nth(2).locator("b");
}

test("Monatsabschluss: Verlust wird rot hervorgehoben, Gewinn und Ausgleich nicht", async ({ page }) => {
  await open(page);
  const verlust = await zeige(page, 100, 400);
  await expect(verlust).toContainText("300");
  await expect(verlust).toHaveClass(/\bneg\b/);
  const gewinn = await zeige(page, 500, 200);
  await expect(gewinn).toContainText("300");
  await expect(gewinn).not.toHaveClass(/\bneg\b/);
  const null0 = await zeige(page, 200, 200);
  await expect(null0).not.toHaveClass(/\bneg\b/);
  // Einnahmen und Ausgaben selbst sind nie rot
  await expect(page.locator("#mabZahlen .mabzeile").nth(0).locator("b")).not.toHaveClass(/\bneg\b/);
});
