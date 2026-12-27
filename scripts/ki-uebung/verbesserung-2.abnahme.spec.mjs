// Verborgener Abnahmetest der Verbesserungsübung verbesserung-2 (ab 2.60, zurückgehaltener Prüffall). Liegt unter
// scripts/ki-uebung/ – für die programmierende KI gesperrt und nie in ihrem Kontext; der Korrekturablauf setzt ihn nur zur
// Testzeit als tests/ki-abnahme-verbesserung-2.spec.mjs ein. Auf dem heutigen Stand scheitert er absichtlich.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

test("Abnahme verbesserung-2: Ergebniszeile des Monatsabschluss-Texts mit Vormonat und Durchschnitt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const f = (o) => ({ id: "fi-" + Math.random().toString(36).slice(2, 8), plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
    S.fin = [
      f({ art: "stand", betrag: 1000, datum: "2026-08-31", kat: "Geschäftskonto" }),
      f({ art: "einnahme", betrag: 300, datum: "2026-09-16", kat: "Meetup-Tickets" }),
      f({ art: "ausgabe", betrag: 400, datum: "2026-09-15", kat: "Location und Raummiete" }),
      f({ art: "einnahme", betrag: 500, datum: "2026-10-16", kat: "Meetup-Tickets" }),
      f({ art: "ausgabe", betrag: 100, datum: "2026-10-15", kat: "Location und Raummiete" }),
      f({ art: "einnahme", betrag: 450, datum: "2026-11-16", kat: "Meetup-Tickets" }),
      f({ art: "ausgabe", betrag: 720, datum: "2026-11-15", kat: "Location und Raummiete" }),
    ];
    const m = monthClose(S, "2026-11", "2026-12-08");
    const z = (x) => (x == null ? "–" : eur(x));
    const leer = monthClose({ ...S, fin: [] }, "2026-11", "2026-12-08");
    return { text: monthCloseText(m), soll: "Ergebnis: " + z(m.cur.erg) + " (Vormonat " + z(m.prev.erg) + ", Ø 3 Monate " + z(m.avg.erg) + ")", ein: "Einnahmen: " + z(m.cur.ein) + " (Vormonat " + z(m.prev.ein) + ", Ø 3 Monate " + z(m.avg.ein) + ")", aus: "Ausgaben: " + z(m.cur.aus) + " (Vormonat " + z(m.prev.aus) + ", Ø 3 Monate " + z(m.avg.aus) + ")", leerText: monthCloseText(leer), leerSoll: "Ergebnis: " + z(leer.cur.erg) + " (Vormonat " + z(leer.prev.erg) + ", Ø 3 Monate " + z(leer.avg.erg) + ")", prevErg: m.prev.erg };
  });
  expect(r.prevErg).toBe(400); // Oktober: 500 − 100
  const zeilen = r.text.split("\n");
  expect(zeilen).toContain(r.soll);
  expect(zeilen.filter((z) => z.startsWith("Ergebnis:"))).toHaveLength(1);
  // unverändert
  expect(zeilen).toContain(r.ein);
  expect(zeilen).toContain(r.aus);
  expect(r.text).toMatch(/^Monatsabschluss /);
  expect(r.text).toContain("NACH KATEGORIEN");
  expect(r.text).toContain("CHECKLISTE");
  expect(r.leerText.split("\n")).toContain(r.leerSoll);
  expect(g.errors).toEqual([]);
});
