// 2.58: Zusammensetzung und Gründe der wartenden Arbeiten, Abgrenzung der Zählungen, fortlaufende Messung nach dem festen
// Zeitraum, Meetup-Befund mit Ergebnis im Titel. TESTSZENARIO – nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open, guard } from "./helpers.mjs";

test("2.58 Wartende Arbeiten: je Art Anzahl, Grund und Berechtigungsgrenze; Zahl bleibt unverändert", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const G = persWartenGruende({ teile: { beitraege: 2, belege: 25, belegeFehlt: { Betrag: 25, Rechnungsnummer: 20, Zahlungsfrist: 25, Zahlungsstatus: 3 } } });
    const leer = persWartenGruende({ teile: { beitraege: 0, belege: 0, belegeFehlt: {} } });
    const P = persUebersicht(null);
    const html = persUebersichtHtml(null);
    return { G, leer, P, html };
  });
  expect(r.G.map((x) => [x.k, x.n, x.art])).toEqual([
    ["belege", 25, "finanzielle Entscheidung"],
    ["beitraege", 2, "Veröffentlichung"],
  ]);
  expect(r.G[0].t).toMatch(/Rechnung und Zahlungsbestätigung bereits zusammengeführt/);
  expect(r.G[0].t).toMatch(/es fehlen (Betrag|Zahlungsfrist) 25×/);
  expect(r.G[0].t).toMatch(/Buchen nur durch dich/);
  expect(r.G[1].t).toMatch(/Veröffentlichen nur durch dich/);
  expect(r.leer).toEqual([]);
  // die angezeigte Zahl ist weiterhin Beiträge + Beleg-Vorgänge (keine Umrechnung)
  expect(r.P.vorbereitet).toBe(r.P.teile.beitraege + r.P.teile.belege);
  expect(r.html).toMatch(/id="persAbgrenzung"/);
  expect(r.html).toMatch(/Entscheidungsvorlagen des Agenten stehen im Eingang/);
  expect(g.errors).toEqual([]);
});

test("2.58 Meetup-Befund: erledigt nur für dasselbe Meetup und dann mit Ergebnis im Titel; anderes Datum erledigt nichts", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const d = addDays(today(), 6);
    const V = { meetup: { datum: d, tage: 6, ortBekannt: false, ohneOrt: true } };
    const T = (meetup) => ({ ...S, meetup, tasks: [] });
    const zeile = (meetup) => vorberichtVerbinden(V, T(meetup), today(), []).find((x) => x.thema === "meetup");
    return {
      fertig: zeile({ date: d, place: "Testort Musterstadt" }),
      offen: zeile({ date: d, place: "" }),
      anders: zeile({ date: addDays(today(), 20), place: "Testort Musterstadt" }),
    };
  });
  expect(r.fertig.stand).toBe("erledigt");
  expect(r.fertig.agent).toMatch(/: Ort eingetragen \(im Vorbericht noch ohne Ort\)$/);
  expect(r.fertig.agent).not.toMatch(/ ohne Ort$/);
  expect(r.offen.stand).toBe("offen");
  expect(r.offen.agent).toMatch(/ ohne Ort$/);
  expect(r.anders.stand).not.toBe("erledigt");
  expect(r.anders.lokal).toMatch(/Befund betrifft das frühere Datum/);
  expect(g.errors).toEqual([]);
});

test("2.58 Messung: fortlaufende Wochen getrennt vom festen Zeitraum, laufende Woche ohne Endwert, Abgrenzung der Zählungen sichtbar", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(() => {
    const m = {
      laeuft: true,
      beginn: "2026-12-16",
      tag: 7,
      abgeschlossen: true,
      echt: { selbstErledigt: 1 },
      routine: {},
      simuliert: {},
      fortlaufend: [
        { woche: 1, von: "2026-12-23", bis: "2026-12-29", fertig: false, tageOhneDaten: 2, echt: { selbstErledigt: 2, kiAnalysenOk: 3, kiAnalysenFehl: 0, claudeRueckgriffe: 0, eingriffe: 1, wirkungBelegt: 0 }, routineGesamt: 5, simuliertGesamt: 1 },
      ],
    };
    return { html: messungHtml(m), ohne: messungHtml({ ...m, fortlaufend: undefined }), leer: messungFortlaufendHtml([]) };
  });
  expect(r.html).toMatch(/id="agMessFortlaufend"/);
  expect(r.html).toMatch(/Woche 1<\/b> \(2026-12-23 bis 2026-12-29, läuft – kein Endwert, 2 Tag\(e\) ohne Daten = unbekannt\)/);
  expect(r.html).toMatch(/selbst abgeschlossen 2 · KI ok\/fehl 3\/0/);
  expect(r.html).toMatch(/Geschätzte Zeitersparnis ist keine Messung/);
  expect(r.html).toMatch(/id="agMessAbgrenzung"/);
  expect(r.html).toMatch(/Eingang ↔ Warteschlange/);
  expect(r.ohne).not.toMatch(/agMessFortlaufend/); // ältere Agenten: nichts angezeigt
  expect(r.leer).toBe("");
  expect(g.errors).toEqual([]);
});
