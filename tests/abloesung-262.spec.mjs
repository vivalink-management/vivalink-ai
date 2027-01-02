// ab 2.62: Ablösungsnachweis der geplanten Claude-Aufgaben – je Pflicht der eigene Ersatz mit Beleg; „nachgewiesen“
// erst nach 4 gleichwertigen Wochen in Folge; nichts wird abgeschaltet. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, seed, kv } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const NOW = new Date("2026-03-04T09:00:00"); // Mittwoch, KW 10
const ok = { ok: 3, fehl: 0, zuletztOk: "2026-03-03T02:17:00Z" };

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test("2.62 Ablösung: Bewertung je Pflicht, Fehler ohne Korrektur = nicht gleichwertig, Qualität erst belastbar, 4 Wochen in Folge", async ({ page }) => {
  await seed(page, { state: v2State() });
  const r = await page.evaluate((ok) => {
    const ci = (fehler = []) => ({ erfolg: { Tests: ok, Selbstdiagnose: ok, "Wächter Hintergrund-Agent": ok }, fehler });
    const B = (x = {}) => ({ ci: ci(), insta: { aus: false, eigeneNeu: 2, bedarf: 3, qualitaet: "ok" }, wochenbericht: true, recherche: true, ...x });
    const alle = ablBewerten(B());
    const mitFehler = ablBewerten(B({ ci: ci([{ status: "offen", prio: 2, art: "test" }]) }));
    const ohneCi = ablBewerten(B({ ci: null }));
    const rechercheAus = ablBewerten(B({ recherche: false }));
    const instaAus = ablBewerten(B({ insta: { aus: true, eigeneNeu: 0, bedarf: 3, qualitaet: "ok" } }));
    const keinBedarf = ablBewerten(B({ insta: { aus: false, eigeneNeu: 0, bedarf: 0, qualitaet: "ok" } }));
    const q = [
      ablQualitaet({ ki: { n: 2, punkte: 90 }, claude: { n: 9, punkte: 80 } }, { bewertet: 0 }),
      ablQualitaet({ ki: { n: 5, punkte: 80 }, claude: { n: 5, punkte: 84 } }, { bewertet: 1 }),
      ablQualitaet({ ki: { n: 5, punkte: 70 }, claude: { n: 5, punkte: 84 } }, { bewertet: 0 }),
      ablQualitaet({ ki: { n: 5, punkte: 70 }, claude: { n: 5, punkte: 84 } }, { bewertet: 3, eigen: 1, gleich: 1, claude: 1 }),
    ];
    // Wochen: 4 in Folge gleichwertig → nachgewiesen; Lücke bricht die Folge
    const g = ablBewerten(B());
    const wk = (i) => weekKey(addDays(today(), -7 * i));
    const W4 = { wochen: { [wk(0)]: g, [wk(1)]: g, [wk(2)]: g, [wk(3)]: g } };
    const W3 = { wochen: { [wk(0)]: g, [wk(1)]: g, [wk(3)]: g, [wk(4)]: g } };
    const s4 = ablStand(W4),
      s3 = ablStand(W3),
      sF = ablStand({ wochen: { [wk(0)]: mitFehler } });
    return { alle, mitFehler, ohneCi, rechercheAus, instaAus, keinBedarf, q, s4: s4.map((a) => [a.id, a.folge, a.kat]), s3: s3.map((a) => [a.id, a.folge, a.kat]), sF: sF.map((a) => [a.id, a.kat, a.belegt]) };
  }, ok);
  for (const id of ["wartung", "inhalte", "stoerung"]) expect(r.alle[id].stand).toBe("gleichwertig");
  expect(r.alle.wartung.pflichten.beheben).toBe("anlass"); // keine Störung: kein Anlass, getrennt ausgewiesen
  expect(r.mitFehler.wartung.pflichten.beheben).toBe("nein");
  expect(r.mitFehler.wartung.stand).toBe("nicht_gleichwertig");
  expect(r.mitFehler.stoerung.stand).toBe("nicht_gleichwertig");
  expect(r.ohneCi.wartung.stand).toBe("unbelegt");
  expect(r.rechercheAus.stoerung.pflichten.auftraege).toBe("nein");
  expect(r.instaAus.inhalte.pflichten.entwuerfe).toBe("nein");
  expect(r.keinBedarf.inhalte.pflichten.entwuerfe).toBe("anlass");
  expect(r.q).toEqual(["unbelegt", "ok", "nein", "ok"]);
  expect(r.s4).toEqual([["wartung", 4, "nachgewiesen"], ["inhalte", 4, "nachgewiesen"], ["stoerung", 4, "nachgewiesen"]]);
  expect(r.s3).toEqual([["wartung", 2, "technisch"], ["inhalte", 2, "technisch"], ["stoerung", 2, "technisch"]]);
  expect(r.sF).toEqual([["wartung", "teilweise", 2], ["inhalte", "technisch", 3], ["stoerung", "teilweise", 2]]);
});

test("2.62 Ablösung in der App: Belege aus Prüfläufen, Entwürfen und Wochenbericht; Anzeige unter Autonomie ohne Abschalten", async ({ page }, info) => {
  const g = await guard(page);
  const s = v2State();
  s.studio = { brand: { region: "Testregion", colorsConfirmed: true, website: "vivalink.me" }, settings: {}, posts: [], learned: {} };
  await seed(page, { state: s, "ci-lage": { abgerufen: NOW.getTime(), stand: NOW.toISOString(), laeufe: 9, fehlgeschlagen: 0, erfolg: { Tests: ok, Selbstdiagnose: ok, "Wächter Hintergrund-Agent": ok }, fehler: [], zaehler: {} }, reports: [{ wk: "2026-W10", at: NOW.getTime(), text: "Wochenbericht Test" }] });
  const A = await page.evaluate(() => ablAktualisieren());
  const w = A.wochen["2026-W10"];
  expect(w.wartung.stand).toBe("gleichwertig");
  expect(w.inhalte.pflichten.analyse).toBe("ok");
  expect(w.inhalte.pflichten.qualitaet).toBe("unbelegt"); // ohne Vergleichsdaten keine Behauptung
  expect(w.stoerung.pflichten.auftraege).toBe("unbelegt"); // Agent nicht angebunden: Schalter unbekannt
  expect((await kv(page, "abloesung")).wochen["2026-W10"]).toBeTruthy();
  await page.evaluate(() => autonomySheet());
  const k = page.locator('#sheet [data-abl="wartung"]');
  await expect(k).toContainText("technisch ersetzt, aber noch nicht ausreichend getestet");
  await expect(k).toContainText("1 von 4 Wochen in Folge gleichwertig");
  await expect(k).toContainText("kein Anlass in dieser Woche");
  await expect(page.locator('#sheet [data-abl="inhalte"]')).toContainText("teilweise ersetzt");
  await expect(page.locator("#sheet")).not.toContainText("Abschalten möglich");
  const lay = await page.evaluate(() => ({ sw: document.querySelector("#sheet").scrollWidth, cw: document.querySelector("#sheet").clientWidth }));
  expect(lay.sw).toBeLessThanOrEqual(lay.cw + 1);
  if (info.project.name === "chromium-iphone") await page.locator('#sheet [data-abl="wartung"]').screenshot({ path: info.outputPath("abloesung-iphone.png") });
  expect(g.errors).toEqual([]);
});
