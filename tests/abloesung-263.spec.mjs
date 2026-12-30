// ab 2.63: Ablösungsnachweis der geplanten Claude-Aufgaben mit risikobasierten Kriterien je Pflicht (Läufe, Fälle,
// Fehlerquote, Nacharbeit, Verhalten bei Störungen, Beobachtungszeit nur wo nötig) statt pauschal 4 Wochen (2.62).
// Fehlende Daten sind nie ein Beleg; nichts wird abgeschaltet. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, seed, kv } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const NOW = new Date("2026-03-04T09:00:00"); // Mittwoch, KW 10
// n Läufe eines Ablaufs über t Tage, f davon fehlgeschlagen (i = Infrastruktur)
const laeufe = (name, n, t, f = 0, i = 0) =>
  Array.from({ length: n }, (_, k) => ({ id: name + k, ok: k >= f + i, at: new Date(NOW.getTime() - Math.floor((k * t) / n) * 864e5 - 3600e3).toISOString(), ...(k >= f && k < f + i ? { infra: true } : {}) }));

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test("2.63 Ablösung: Kriterien je Pflicht – Läufe, Fehlerquote ohne Infrastruktur, Beobachtungszeit, Formate, Nacharbeit, Recherche; Korrektur bleibt ohne Nachweis", async ({ page }) => {
  await seed(page, { state: v2State() });
  const r = await page.evaluate((L) => {
    const merke = (arr) => ablLaeufeMerken({}, { erfolg: Object.fromEntries(Object.entries(arr).map(([n, l]) => [n, { laeufe: l }])) });
    const basis = (x = {}) => ({
      heute: today(),
      ciDa: true,
      ci: { fehler: [] },
      laeufe: merke({ Tests: L.tests, Selbstdiagnose: L.sd, "Wächter Hintergrund-Agent": L.w }),
      insta: { aus: false, n: 6, lauftage: 3, formate: ["post", "karussell", "reel"], faktenfrei: 6, gemessen: 3, geaendert: 20, qualitaet: "ok" },
      wochenberichte: 2,
      recherche: { aktiv: true, ergebnisse: 3, arten: 2, luecken: 1 },
      korrektur: {},
      ...x,
    });
    const st = (B) => Object.fromEntries(Object.entries(ablBewerten(B)).map(([a, v]) => [a, Object.fromEntries(Object.entries(v.pflichten).map(([p, x]) => [p, x.stand]))]));
    const voll = st(basis());
    const kat = ablBewerten(basis());
    const zuWenig = st(basis({ laeufe: merke({ Tests: L.tests.slice(0, 4), Selbstdiagnose: L.sd, "Wächter Hintergrund-Agent": L.w }) }));
    const kurz = st(basis({ laeufe: merke({ Tests: L.testsKurz, Selbstdiagnose: L.sd, "Wächter Hintergrund-Agent": L.w }) }));
    const rot = st(basis({ laeufe: merke({ Tests: L.testsRot, Selbstdiagnose: L.sd, "Wächter Hintergrund-Agent": L.w }) }));
    const infra = st(basis({ laeufe: merke({ Tests: L.testsInfra, Selbstdiagnose: L.sd, "Wächter Hintergrund-Agent": L.w }) }));
    const ohneCi = st(basis({ ciDa: false, laeufe: {} }));
    const insta = st(basis({ insta: { aus: false, n: 4, lauftage: 1, formate: ["post"], faktenfrei: 4, gemessen: 0, geaendert: null, qualitaet: "unbelegt" } }));
    const nacharbeit = st(basis({ insta: { aus: false, n: 6, lauftage: 3, formate: ["post", "karussell", "reel"], faktenfrei: 6, gemessen: 3, geaendert: 55, qualitaet: "ok" } }));
    const rechercheAus = st(basis({ recherche: { aktiv: false, ergebnisse: 0, arten: 0, luecken: 0 } }));
    const ohneAgent = st(basis({ recherche: { aktiv: null } }));
    const korr = st(basis({ korrektur: { angenommen: 3, blindQuote: 0.7 } }));
    const korrSchwach = st(basis({ korrektur: { angenommen: 3, blindQuote: 0.33 } }));
    // Läufe werden nach Kennung gesammelt: zweimal derselbe Abruf zählt nicht doppelt
    const m1 = merke({ Tests: L.tests });
    const m2 = ablLaeufeMerken(m1, { erfolg: { Tests: { laeufe: L.tests } } });
    const html = ablHtml({ v: 2, stand: ablBewerten(basis()) });
    return { voll, kat: Object.fromEntries(Object.entries(kat).map(([a, v]) => [a, [v.kat, v.belegt, v.gesamt]])), zuWenig, kurz, rot, infra, ohneCi, insta, nacharbeit, rechercheAus, ohneAgent, korr, korrSchwach, doppelt: Object.keys(m2.Tests).length, html };
  }, { tests: laeufe("t", 8, 8), testsKurz: laeufe("k", 8, 3), testsRot: laeufe("r", 10, 9, 4), testsInfra: laeufe("i", 11, 9, 0, 3), sd: laeufe("s", 12, 6), w: laeufe("w", 24, 8) });
  expect(r.voll).toEqual({ wartung: { tests: "ok", version: "ok", beheben: "unbelegt" }, inhalte: { entwuerfe: "ok", qualitaet: "ok", analyse: "ok" }, stoerung: { erkennen: "ok", korrektur: "unbelegt", auftraege: "ok" } });
  expect(r.kat).toEqual({ wartung: ["teilweise", 2, 3], inhalte: ["nachgewiesen", 3, 3], stoerung: ["teilweise", 2, 3] });
  expect(r.zuWenig.wartung.tests).toBe("nein"); // 4 statt 7 Läufe
  expect(r.kurz.wartung.tests).toBe("nein"); // 8 Läufe, aber nur 3 Tage beobachtet
  expect(r.rot.wartung.tests).toBe("nein"); // Fehlerquote 40 %
  expect(r.infra.wartung.tests).toBe("ok"); // Infrastruktur-Abbrüche zählen nicht als Programmfehler
  expect(r.ohneCi.wartung).toEqual({ tests: "unbelegt", version: "unbelegt", beheben: "unbelegt" }); // ohne Daten keine Behauptung
  expect(r.insta.inhalte).toEqual({ entwuerfe: "nein", qualitaet: "unbelegt", analyse: "ok" });
  expect(r.nacharbeit.inhalte.entwuerfe).toBe("nein"); // 55 % geänderte Wörter
  expect(r.rechercheAus.stoerung.auftraege).toBe("nein");
  expect(r.ohneAgent.stoerung.auftraege).toBe("unbelegt");
  expect(r.korr.wartung.beheben).toBe("ok");
  expect(r.korrSchwach.wartung.beheben).toBe("nein");
  expect(r.doppelt).toBe(8);
  expect(r.html).toContain("Zur Freigabe:");
  expect(r.html).toContain("Volle Tests auf main");
  expect(r.html).not.toMatch(/Fehler finden und auf eigenem Zweig beheben, /); // nicht ablösbar
});

test("2.63 Ablösung in der App: Belege aus Prüfläufen (gesammelt), Entwürfen, Wochenberichten; Anzeige unter Autonomie ohne Abschalten", async ({ page }, info) => {
  const g = await guard(page);
  const s = v2State();
  s.studio = { brand: { region: "Testregion", colorsConfirmed: true, website: "vivalink.me" }, settings: {}, posts: [], learned: {} };
  const erfolg = { Tests: { ok: 8, fehl: 0, laeufe: laeufe("t", 8, 8) }, Selbstdiagnose: { ok: 12, fehl: 0, laeufe: laeufe("s", 12, 6) }, "Wächter Hintergrund-Agent": { ok: 24, fehl: 0, laeufe: laeufe("w", 24, 8) } };
  await seed(page, { state: s, "ci-lage": { abgerufen: NOW.getTime(), stand: NOW.toISOString(), laeufe: 44, fehlgeschlagen: 0, erfolg, fehler: [], zaehler: {} }, reports: [{ wk: "2026-W10", at: NOW.getTime(), text: "Wochenbericht Test" }], abloesung: { wochen: { "2026-W09": {} } } });
  const A = await page.evaluate(() => ablAktualisieren());
  expect(A.v).toBe(2); // Wochenstand aus 2.62 wird ersetzt
  expect(A.stand.wartung.pflichten.tests.stand).toBe("ok");
  expect(A.stand.wartung.pflichten.version.stand).toBe("ok");
  expect(A.stand.inhalte.pflichten.analyse.stand).toBe("nein"); // erst 1 Wochenbericht, nötig sind 2
  expect(A.stand.inhalte.pflichten.qualitaet.stand).toBe("unbelegt"); // ohne Vergleichsdaten keine Behauptung
  expect(A.stand.stoerung.pflichten.auftraege.stand).toBe("unbelegt"); // Agent nicht angebunden
  expect(Object.keys((await kv(page, "abloesung")).laeufe.Tests)).toHaveLength(8);
  await page.evaluate(() => autonomySheet());
  const k = page.locator('#sheet [data-abl="wartung"]');
  await expect(k).toContainText("teilweise ersetzt");
  await expect(k).toContainText("2 von 3 Pflichten nachgewiesen");
  await expect(k.locator('[data-pf="beheben"]')).toContainText("hohes Risiko");
  await expect(k.locator('[data-pf="beheben"]')).toContainText("Vom Gründer angenommene Korrekturen");
  await expect(page.locator('#sheet [data-abl="freigabe"]')).toContainText("Volle Tests auf main");
  await expect(page.locator("#sheet")).not.toContainText("Abschalten der ganzen Aufgabe möglich");
  const lay = await page.evaluate(() => ({ sw: document.querySelector("#sheet").scrollWidth, cw: document.querySelector("#sheet").clientWidth }));
  expect(lay.sw).toBeLessThanOrEqual(lay.cw + 1);
  if (info.project.name === "chromium-iphone") await page.locator('#sheet [data-abl="wartung"]').screenshot({ path: info.outputPath("abloesung-iphone.png") });
  expect(g.errors).toEqual([]);
});

test("2.63 Überwachung: Fehlschlag der Selbstdiagnose nach rotem Testlauf zählt als echter Befund, ohne vorherigen Fehler als Fehler des Ablaufs", async ({ page }) => {
  await seed(page, { state: v2State() });
  const r = await page.evaluate(() => {
    const t = (h) => new Date(Date.now() - h * 3600e3).toISOString();
    const sd = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ["s" + i, { ok: i >= 4, at: t(10 + i * 12) }])); // 4 rote von 12 über 6 Tage
    const testsRot = { a: { ok: false, at: t(11) }, b: { ok: false, at: t(23) }, c: { ok: false, at: t(35) }, d: { ok: false, at: t(47) }, e: { ok: true, at: t(5) } };
    const B = (L) => ({ heute: today(), ciDa: true, ci: { fehler: [] }, laeufe: L, insta: {}, recherche: { aktiv: null }, korrektur: {} });
    const mit = ablBewerten(B({ Selbstdiagnose: sd, Tests: testsRot })).wartung.pflichten.version;
    const ohne = ablBewerten(B({ Selbstdiagnose: sd, Tests: { e: { ok: true, at: t(5) } } })).wartung.pflichten.version;
    const x = ablLaeufe(B({ Selbstdiagnose: sd, Tests: testsRot }), "Selbstdiagnose", ["Tests"]);
    return { mit: mit.stand, ohne: ohne.stand, x, text: mit.krit[0].ist };
  });
  expect(r.x).toMatchObject({ ok: 8, befund: 4, fehl: 0 });
  expect(r.mit).toBe("ok");
  expect(r.ohne).toBe("nein"); // 4 von 12 ohne belegten Anlass → Fehlerquote 33 %
  expect(r.text).toBe("12 (davon 4 mit echtem Befund)");
});
