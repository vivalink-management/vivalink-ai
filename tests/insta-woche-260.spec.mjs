// 2.60: Instagram-Wochenarbeit der eigenen KI (js/insta-woche.js) – Bewertung, Wiederholung, Plan, Prioritäten,
// Ergebnisse nur mit genügend Daten, Vergleich eigene KI ↔ Claude-Aufgabe, nichts wird veröffentlicht.
// iPhone/iPad (Chromium; WebKit in GitHub Actions). Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open, nav, guard, stubClipboard, waitClip, expectToast } from "./helpers.mjs";

async function befuellen(page, mitWerten = false) {
  return page.evaluate(async (mitWerten) => {
    const h = today();
    const p = (o) => ({ id: "iw-" + Math.random().toString(36).slice(2, 8), status: "entwurf", source: "regel", date: addDays(h, 2), time: "18:00", pillar: "community", type: "einzelbild", title: "Beitrag", hook: "", slides: [], caption: "", hashtags: [], facts: [], metrics: null, createdAt: Date.now(), ...o });
    const alt = "Gemeinsam neue Leute in der Stadt kennenlernen beim entspannten Abend mit Spielen und Gesprächen";
    S.studio.posts = [
      p({ title: "Rückblick Spieleabend", caption: alt, status: "veroeffentlicht", date: addDays(h, -10), metrics: mitWerten ? { reach: 100, likes: 10 } : null }),
      p({ title: "Neue Leute kennenlernen", caption: alt + " und Austausch", source: "ki-aufgabe" }),
      p({ title: "Warum Vivalink", caption: "Drei Gründe, warum kleine Runden leichter ins Gespräch bringen: feste Gruppen, ruhige Orte, klare Zeiten.", date: addDays(h, 4) }),
      ...(mitWerten ? [1, 2, 3].map((i) => p({ title: "Älter " + i, caption: "Ganz anderer Inhalt Nummer " + i + " über Orte, Zeiten und Gruppen im Viertel", status: "veroeffentlicht", date: addDays(h, -20 - i), metrics: { reach: 200, likes: 20 + i } })) : []),
    ];
    for (const x of S.studio.posts) checkPost(x);
    await save();
    return { r: instaWoche(), text: instaWocheText() };
  }, mitWerten);
}

test("Wochenarbeit: Wiederholung erkannt, freigabebereite Entwürfe zuerst, Plan der nächsten 7 Tage, nichts veröffentlicht", async ({ page }) => {
  await open(page);
  const { r, text } = await befuellen(page);
  const wdh = r.bewertung.find((b) => b.titel === "Neue Leute kennenlernen");
  expect(wdh.freigabebereit).toBe(false);
  expect(wdh.probleme.join(" ")).toMatch(/Wiederholung: ähnelt „Rückblick Spieleabend“/);
  expect(wdh.quelle).toBe("claude");
  const ok = r.bewertung.find((b) => b.titel === "Warum Vivalink");
  expect(r.bewertung.indexOf(ok)).toBeLessThan(r.bewertung.indexOf(wdh));
  expect(r.plan.geplant.map((x) => x.titel)).toEqual(expect.arrayContaining(["Neue Leute kennenlernen", "Warum Vivalink"]));
  expect(r.prioritaeten.join(" ")).toMatch(/1 Entwurf ähnelt einem bestehenden Beitrag stark – vor der Freigabe prüfen/);
  expect(r.prioritaeten.join(" ")).not.toMatch(/Entwurf\/Entwürfe/);
  expect(r.verbesserungen.join(" ")).toMatch(/Wiederholungen vermeiden/);
  // zu wenige Ergebnisse: ausdrücklich keine Aussage über Wirkung
  expect(r.ergebnisse.stand).toBe("daten_unzureichend");
  expect(r.vergleich.aussage).toMatch(/Zu wenige Entwürfe|Noch kein Vergleich/);
  expect(text).toMatch(/Nichts veröffentlicht, keine Werbeausgaben, nichts gesendet/);
  // Wochenarbeit ändert keinen Status
  expect(await page.evaluate(() => S.studio.posts.filter((p) => p.status === "freigegeben").length)).toBe(0);
});

test("Wochenarbeit: Ergebnisse erst ab drei ausgewerteten Beiträgen; Ansicht im Insta-Bereich ohne Überlauf, kopierbar", async ({ page }) => {
  const g = await guard(page);
  await stubClipboard(page);
  await open(page);
  const { r } = await befuellen(page, true);
  expect(r.ergebnisse.stand).toBe("auswertbar");
  expect(r.ergebnisse.n).toBeGreaterThanOrEqual(3);
  await nav(page, "studio");
  const karte = page.locator('[data-iw="woche"]');
  await expect(karte).toBeVisible();
  await expect(karte).toContainText("Vergleich mit Claude");
  const breit = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(breit).toBeLessThanOrEqual(0);
  const knopf = karte.locator('[data-a="iwKopieren"]');
  const box = await knopf.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(30);
  await knopf.click();
  await expectToast(page, "Wochenarbeit kopiert");
  const t = await waitClip(page);
  expect(t).toMatch(/^Instagram-Wochenarbeit /);
  expect(t).toMatch(/Ergebnisse: Interaktionsrate je Bereich/);
  expect(t).not.toMatch(/@|https?:\/\//); // keine Adressen oder Kontakte im Bericht
  expect(g.errors).toEqual([]);
});
