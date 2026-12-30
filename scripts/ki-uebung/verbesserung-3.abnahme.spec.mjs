// Verborgener Abnahmetest der Verbesserungsübung verbesserung-3 (ab 2.61, zurückgehaltener Prüffall der Blindtestrunde
// 2.61). Liegt unter scripts/ki-uebung/ – für die programmierende KI gesperrt und nie in ihrem Kontext; der Korrekturablauf
// setzt ihn nur zur Testzeit als tests/ki-abnahme-verbesserung-3.spec.mjs ein. Auf dem heutigen Stand scheitert er absichtlich.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

test("Abnahme verbesserung-3: Kennzahl-Fenster nennt Ziel und Abstand zum Ziel", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const lies = async (key, werte, ziel) =>
    page.evaluate(
      ([key, werte, ziel]) => {
        const m = S.metrics.find((x) => x.key === key);
        m.entries = werte.map(([date, value], i) => ({ id: "e-" + key + i, date, value, status: "confirmed", src: "manual", note: "", updatedAt: 1 + i }));
        m.goal = ziel;
        metSheet(m.id);
        const k = document.querySelector("#sheet .card");
        return { karte: k ? k.textContent.replace(/\s+/g, " ").trim() : "", sheet: document.querySelector("#sheet").textContent };
      },
      [key, werte, ziel],
    );
  // steigende Kennzahl, Ziel nicht erreicht → Abstand
  const a = await lies("reg_week", [["2026-01-01", 7], ["2026-01-08", 11]], "20");
  expect(a.karte).toContain("Ziel: 20 (noch 9 entfernt)");
  expect(a.karte).toContain("7 Tage:"); // Veränderung bleibt
  // Ziel erreicht
  const b = await lies("reg_week", [["2026-01-01", 7], ["2026-01-08", 21]], "20");
  expect(b.karte).toContain("Ziel: 20 (erreicht)");
  // sinkende Kennzahl (weniger ist besser) mit Einheit
  const c = await lies("refunds", [["2026-01-01", 80], ["2026-01-08", 50]], "30");
  expect(c.karte).toContain("Ziel: 30 € (noch 20 € entfernt)");
  // neutrale Kennzahl: Ziel ohne Abstand
  const d = await lies("mkt", [["2026-01-01", 80], ["2026-01-08", 50]], "100");
  expect(d.karte).toContain("Ziel: 100 €");
  expect(d.karte).not.toMatch(/entfernt|erreicht/);
  // ohne Ziel: keine Zielzeile in der Karte; Eingabefeld für das Ziel bleibt
  const e = await lies("reg_week", [["2026-01-01", 7], ["2026-01-08", 11]], "");
  expect(e.karte).not.toContain("Ziel:");
  expect(e.sheet).toContain("Ziel speichern");
  expect(g.errors).toEqual([]);
});
