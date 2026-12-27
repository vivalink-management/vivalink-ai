// 2.60: kopierbarer, datenschutzsicherer Messbericht – nur Zählerwerte und feste Kategorien; nicht Erfasstes ehrlich als
// „nicht getrennt erfasst“; Zeitersparnis nie behauptet. iPhone/iPad (Chromium; WebKit in GitHub Actions). Künstliche Daten.
import { test, expect } from "@playwright/test";
import { open, guard, stubClipboard, waitClip, expectToast } from "./helpers.mjs";

const M = { laeuft: true, beginn: "2026-12-17", tag: 7, abgeschlossen: true, echt: { selbstErledigt: 1, kiAnalysenOk: 9, kiAnalysenFehl: 1, kiFehlerKlassen: { zeitueberschreitung: 1 }, claudeRueckgriffe: 4, claudeGruende: { "ki_nicht_ausreichend<script>": 3, "x@beispiel.invalid": 1 }, stoerungenSelbstBehoben: 0, korrekturenVorbereitet: 1, wirkungBelegt: 0, eingriffe: 2 }, routine: { routineErledigt: 40 }, simuliert: { simuliertErledigt: 3 }, fortlaufend: [{ woche: 1, von: "2026-12-24", bis: "2026-12-30", fertig: false, echt: { selbstErledigt: 0, kiAnalysenOk: 2, kiAnalysenFehl: 0, claudeRueckgriffe: 1, eingriffe: 0, wirkungBelegt: 0 } }] };

test("Messbericht: alle Kategorien getrennt, nicht Erfasstes ehrlich benannt, keine Inhalte oder Adressen", async ({ page }) => {
  await open(page);
  const t = await page.evaluate((M) => messungBericht(M, Date.parse("2026-12-27T12:00:00Z")), M);
  for (const k of ["technische Routine: 40", "künstliche Tests und Prüfaufrufe (nicht mitgezählt): 3", "selbstständige KI-Analysen (erfolgreich / fehlgeschlagen): 9 / 1", "vorbereitete Arbeiten", "abgeschlossene Geschäftsaufgaben: nicht getrennt erfasst", "selbst abgeschlossen (technisch und geschäftlich zusammen): 1", "nachgewiesene Ergebnisse (Wirkung belegt): 0", "menschliche Beteiligung (deine Eingriffe): 2", "Claude-Abhängigkeit (Rückgriffe): 4"]) expect(t).toContain(k);
  expect(t).toMatch(/Zeitersparnis: nicht gemessen/);
  expect(t).toMatch(/Woche 1 \(läuft\)/);
  expect(t).not.toMatch(/[<>@]/); // Gründe-Kennungen werden auf Buchstaben/Ziffern reduziert
  expect(await page.evaluate(() => messungBericht(null))).toMatch(/noch nicht gestartet/);
});

test("Messbericht: Knopf in „Messung Echtbetrieb“ kopiert den Bericht", async ({ page }) => {
  const g = await guard(page);
  await stubClipboard(page);
  await open(page);
  await page.evaluate((M) => {
    window.AUF = window.AUF || {};
    AUF.daten = { ...(AUF.daten || {}), messung: M };
    // wie in der App: im Fenster (Blatt) – nicht unter der Navigationsleiste
    sheet(`<div id="mTest">${messungHtml(M)}</div>`);
    document.querySelector("#mTest #agMessung").open = true;
  }, M);
  const b = page.locator('#mTest [data-a="messKopieren"]');
  await b.scrollIntoViewIfNeeded();
  expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(30);
  await b.click();
  await expectToast(page, "Messbericht kopiert");
  expect(await waitClip(page)).toMatch(/^Messbericht Vivalink-KI/);
  expect(g.errors).toEqual([]);
});
