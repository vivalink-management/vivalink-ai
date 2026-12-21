// Verborgener Abnahmetest der Verbesserungsübung verbesserung-1 (ab 2.55). Liegt unter scripts/ki-uebung/ – für die
// programmierende KI gesperrt und nie in ihrem Kontext. Der Korrekturablauf setzt ihn nur zur Testzeit aus dem
// Ausgangsstand (HEAD) als tests/ki-abnahme-verbesserung-1.spec.mjs ein. Er läuft NICHT in der normalen Testsuite
// (testDir ist tests/): Auf dem heutigen Stand scheitert er absichtlich – die Anforderung ist noch nicht umgesetzt.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

test("Abnahme verbesserung-1: CSV-Meldung nennt die fehlende Spalte und die erkannten Spalten", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const f = (t) => finParseCsv(t);
    return {
      ohneDatum: f("Betrag;Verwendungszweck\n12,50;Kaffee\n"),
      ohneBetrag: f("Buchungstag;Verwendungszweck\n01.12.2026;Kaffee\n"),
      ohneBeide: f('"Name";"Text"\nA;B\n'),
      viele: f("A,B,C,D,E,F,G,H,I,J\n1,2,3,4,5,6,7,8,9,10\n"),
      leer: f("Datum;Betrag\n"),
      gut: f("Buchungstag;Betrag;Verwendungszweck\n01.12.2026;-12,50;Druckerei Flyer\n02.12.2026;30,00;Meetup Ticket\n"),
    };
  });
  expect(r.ohneDatum).toEqual({ ok: false, error: "Spalte „Datum“ nicht gefunden – erkannte Spalten: Betrag, Verwendungszweck" });
  expect(r.ohneBetrag).toEqual({ ok: false, error: "Spalte „Betrag“ nicht gefunden – erkannte Spalten: Buchungstag, Verwendungszweck" });
  expect(r.ohneBeide).toEqual({ ok: false, error: "Spalten „Datum“ und „Betrag“ nicht gefunden – erkannte Spalten: Name, Text" });
  expect(r.viele).toEqual({ ok: false, error: "Spalten „Datum“ und „Betrag“ nicht gefunden – erkannte Spalten: A, B, C, D, E, F, G, H" });
  // unverändert
  expect(r.leer).toEqual({ ok: false, error: "Keine Zeilen gefunden" });
  expect(r.gut.ok).toBe(true);
  expect(r.gut.skipped).toBe(0);
  expect(r.gut.rows).toEqual([
    { art: "ausgabe", betrag: 12.5, datum: "2026-12-01", kat: "Marketing", text: "Druckerei Flyer" },
    { art: "einnahme", betrag: 30, datum: "2026-12-02", kat: "Meetup-Tickets", text: "Meetup Ticket" },
  ]);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});
