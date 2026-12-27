// 2.60: Ursache der vielen Einzelvorgänge im Agent-Eingang (87, davon 55 technische Hinweise) – technische E-Mails und
// Hinweise mit wechselnden Zahlen wurden nie zusammengefasst. Kundennachrichten, Belege und Aktionen bleiben einzeln.
// iPhone/iPad (Chromium; WebKit in GitHub Actions). Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";

test("Eingang: gleiche technische Meldungen mit wechselnden Laufnummern werden ein Vorgang, Einzelmeldungen bleiben erreichbar", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const it = (o) => Object.assign({ id: uid(), status: "offen", sev: 1, titel: "Hinweis", detail: "", created: Date.now(), area: "technik" }, o);
    const A = [
      // 20 GitHub-Meldungen „Lauf fehlgeschlagen“ mit verschiedenen Laufnummern und Prüfsummen (extern, Art technisch)
      ...Array.from({ length: 20 }, (_, i) => it({ titel: "E-Mail: [vivalink-ai] Run failed: Tests - main (" + (1000 + i).toString(16) + "abc12" + i + ")", detail: "E-Mail von github.com\nLauf " + (300 + i), extern: true, quelle: "email" })),
      // 10 gleiche Agent-Hinweise mit wechselnder Anzahl
      ...Array.from({ length: 10 }, (_, i) => it({ titel: "Warteschlange", detail: (i + 3) + " Aufträge warten seit " + (8 + i) + ":00 Uhr" })),
      // nie zusammengefasst: Kundennachrichten, Belege, Vorgänge mit Aktion
      it({ titel: "Neue E-Mail", detail: "Frage zum Meetup 1", extern: true, quelle: "email" }),
      it({ titel: "Neue E-Mail", detail: "Frage zum Meetup 2", extern: true, quelle: "email" }),
      it({ titel: "Rechnung März", detail: "Rechnung 1", quelle: "email" }),
      it({ titel: "Rechnung März", detail: "Rechnung 2", quelle: "email" }),
      it({ titel: "Reparatur 1", detail: "y", action: { type: "technik.reparatur" } }),
      it({ titel: "Reparatur 2", detail: "y", action: { type: "technik.reparatur" } }),
    ];
    const G = agGruppen(A);
    return { n: A.length, gruppen: G.length, groessen: G.map((g) => g.length), kat: agKat(A[0])[0], html: agEingangHtml(G) };
  });
  expect(r.kat).toBe("technik");
  expect(r.n).toBe(36);
  expect(r.groessen.slice(0, 2)).toEqual([20, 10]);
  expect(r.gruppen).toBe(8); // 2 zusammengefasste + 6 einzelne
  expect(r.html).toMatch(/8 Vorgänge/);
});

test("Eingang: unterschiedliche technische Meldungen und geänderte Hinweise bleiben getrennt; erledigte nie zusammengefasst", async ({ page }) => {
  await open(page);
  const g = await page.evaluate(() => {
    const it = (o) => Object.assign({ id: uid(), status: "offen", sev: 1, titel: "Hinweis", detail: "", created: Date.now(), area: "technik" }, o);
    return agGruppen([
      it({ titel: "E-Mail: [vivalink-ai] Run failed: Tests - main (abc1234)", extern: true, quelle: "email" }),
      it({ titel: "E-Mail: [vivalink-ai] Run failed: Live-Prüfung - main (def5678)", extern: true, quelle: "email" }),
      it({ titel: "Warteschlange", detail: "3 Aufträge warten" }),
      it({ titel: "Warteschlange", detail: "Agent nicht erreichbar" }),
      it({ titel: "Warteschlange", detail: "3 Aufträge warten", status: "erledigt" }),
    ]).map((x) => x.length);
  });
  expect(g).toEqual([1, 1, 1, 1, 1]);
});
