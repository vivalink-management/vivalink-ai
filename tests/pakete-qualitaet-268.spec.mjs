// 2.68.0 (Auftrag 2.68 §5): Qualität der selbst bearbeiteten Arbeitspakete. Eine gespeicherte Maßnahme allein ist keine
// erledigte Unternehmensarbeit. Unterschieden wird: erkannt, übernommen, vorbereitet, Arbeitsergebnis erstellt, überprüft,
// vollständig abgeschlossen, Wirkung nachgewiesen. Feste Regel ohne KI-Aufruf; nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const p0 = { titel: "Meetup in 10 Tagen: Anmeldezahl unbekannt", empfehlung: { t: "Anmeldestand eintragen" }, optionen: [{ t: "Anmeldestand eintragen" }], pruef: { text: "Wirkungsprüfung am 11.1.2027" } };

test("Qualitätsregel: Wiederholung der Empfehlung, Gerüst mit Platzhaltern und eigenständiges Ergebnis werden unterschieden", async ({ page }) => {
  await open(page);
  const r = await page.evaluate((p) => {
    // fester Prüftag (ab 2.69): die Fachprüfung bewertet Termine gegen den Tag – die Daten unten liegen im Januar 2027
    const q = (text, fehlt = []) => apQualitaet(p, { text, fehlt }, S, "2026-12-31");
    return {
      wiederholung: q("Plan: " + p.titel + "\n1. Anmeldestand eintragen – bis 7.1.2027\nPrüfung: Wirkungsprüfung am 11.1.2027"),
      // viele Zeilen, aber nur Platzhalter: die Zeilenzahl allein darf nie zu „ergebnis“ führen
      platzhalter: q(Array.from({ length: 12 }, (_, i) => "Schritt " + (i + 1) + ": [Ort fehlt] … trägst du ein").join("\n")),
      geruest: q("Kriterien (Gewicht 1–5): Wirkung 5, Aufwand 3\nOptionen: A) …  B) …  (trägst du ein)\nFrist: 4.1.2027 (noch 4 Tage)\nWas fehlt: Kosten je Option"),
      ergebnis: q(
        ["Checkliste:", "- [x] Datum: 10.1.2027", "- [x] Teilnehmerziel: 12", "- [ ] Ankündigung im Studio (Termin 3.1.2027)", "- [ ] Erinnerung an die Angemeldeten (Termin 8.1.2027)", "Zeitplan rückwärts vom 10.1.2027:", "- 3.1.2027 Ankündigung veröffentlichen (du)", "- 8.1.2027 Erinnerung", "- 11.1.2027 Teilnahme eintragen", "- [ ] Ort: [Ort fehlt]"].join("\n"),
        ["Ort"],
      ),
    };
  }, p0);
  expect(r.wiederholung).toMatchObject({ stufe: "wiederholung", neu: 0, konkret: 0 });
  expect(r.platzhalter.stufe).not.toBe("ergebnis");
  expect(r.platzhalter.konkret).toBe(0);
  expect(r.geruest.stufe).toBe("geruest");
  expect(r.ergebnis).toMatchObject({ stufe: "ergebnis", fehlt: ["Ort"] });
  expect(r.ergebnis.konkret).toBeGreaterThanOrEqual(4);
});

test("Stufen je Paket: gespeicherte Maßnahme allein ist nur „vorbereitet“; abgeschlossen nur ohne offene Angaben; Wirkung nur nach Bewertung", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const m = (paket, outcome = null) => ({ src: "massnahme", measure: { checkAt: today(), outcome }, ...(paket ? { paket } : {}) });
    const pk = (o) => ({ id: "ap-x", art: "plan", titel: "x", text: "x", am: today(), durch: "auto", neu: 0, konkret: 0, fehlt: [], ...o });
    return {
      nurMassnahme: paketStufe(m(null)),
      wiederholung: paketStufe(m(pk({ q: "wiederholung", stufe: "vorbereitet" }))),
      mitLuecken: paketStufe(m(pk({ q: "ergebnis", fehlt: ["Ort"], stufe: "vorbereitet" }))),
      fertig: paketStufe(m(pk({ q: "ergebnis", stufe: "abgeschlossen" }))),
      wirkung: paketStufe(m(pk({ q: "ergebnis", stufe: "abgeschlossen" }), "wirksam")),
      // Wirkung zählt nur für ein eigenständiges Ergebnis – eine wirksame Maßnahme aus einer bloßen Wiederholung nicht
      wirkungOhneErgebnis: paketStufe(m(pk({ q: "wiederholung", stufe: "vorbereitet" }), "wirksam")),
      alt267: paketStufe(m(pk({ q: "", stufe: "vorbereitet" }))),
      namen: AP_STUFE.map((k) => AP_STUFE_NAME[k]),
    };
  });
  expect(r).toMatchObject({ nurMassnahme: "vorbereitet", wiederholung: "vorbereitet", mitLuecken: "geprueft", fertig: "abgeschlossen", wirkung: "wirkung", wirkungOhneErgebnis: "vorbereitet", alt267: "vorbereitet" });
  expect(r.namen).toEqual(["Aufgabe erkannt", "übernommen", "vorbereitet", "Arbeitsergebnis erstellt", "Ergebnis überprüft", "vollständig abgeschlossen", "Wirkung nachgewiesen"]);
});

test("Gespeichertes Paket: Qualität, Zähler, fehlende Angaben und Stufe werden beim Laden bereinigt", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const roh = { id: "t1", title: "Maßnahme", src: "massnahme", updatedAt: 1, paket: { id: "ap", art: "plan", titel: "T", text: "x", am: today(), durch: "auto", q: "erfunden", neu: -4, konkret: 1e9, fehlt: ["a", "b", "c", "d", "e", "f", "g".repeat(200)], stufe: "wirkung" } };
    const ok = { ...roh, paket: { ...roh.paket, q: "ergebnis", neu: 7.6, konkret: 5, fehlt: ["Ort"], stufe: "abgeschlossen" } };
    return { a: cleanTask(roh).paket, b: cleanTask(ok).paket };
  });
  expect(r.a).toMatchObject({ q: "", neu: 0, konkret: 999, stufe: "vorbereitet" });
  expect(r.a.fehlt).toHaveLength(5);
  expect(r.b).toMatchObject({ q: "ergebnis", neu: 8, konkret: 5, fehlt: ["Ort"], stufe: "abgeschlossen" });
});

test("Stufenzählung und Übernahme durch den Gründer: dieselbe Qualitätsprüfung, nur echtes Ergebnis zählt als erstellt", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    const d = (n) => addDays(today(), n);
    S.tasks.push({ id: "a-ueber", title: "Testaufgabe überfällig", prio: "hoch", area: "Organisation", due: d(-5), after: "", done: false, updatedAt: Date.now() });
    S.meetup = { date: d(10), place: "", goal: "12", note: "", updatedAt: Date.now() };
    await save();
    FIND_MEMO = null;
    const vor = paketStufen(S);
    const P = arbeitspakete(S);
    const nd = P.find((p) => p.fid === "mt-nd"),
      gap = P.find((p) => p.fid === "g-gap");
    const a = await paketUebernehmen(nd.id);
    FIND_MEMO = null;
    const b = gap ? await paketUebernehmen(gap.id) : null;
    FIND_MEMO = null;
    const M = S.tasks.filter((x) => x.src === "massnahme");
    return { vor, a: a.ok, b: b && b.ok, q: M.map((x) => x.fid + ":" + x.paket.q + ":" + x.paket.durch), nach: paketStufen(S), stufen: M.map((x) => paketStufe(x)) };
  });
  expect(r.vor.uebernommen).toBe(0);
  expect(r.a).toBe(true);
  expect(r.q).toContain("mt-nd:ergebnis:gruender");
  if (r.b) expect(r.q).toContain("g-gap:wiederholung:gruender");
  // „Arbeitsergebnis erstellt“ zählt nur das eigenständige Ergebnis, nicht die bloße Wiederholung
  expect(r.nach.uebernommen).toBe(r.q.length);
  expect(r.nach.ergebnis).toBe(1);
  expect(r.nach.geprueft).toBe(1);
  expect(r.nach.wirkung).toBe(0);
  expect(r.nach.erkannt).toBeGreaterThanOrEqual(r.nach.uebernommen);
  expect(g.errors).toEqual([]);
});

test("Übergabe des Agenten (Planungslücke, Agent 1.23.0): App zählt beim Öffnen die Pakete mit eigenständigem Ergebnis, ändert nichts", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(async () => {
    S.meetup = { date: addDays(today(), 10), place: "", goal: "12", note: "", updatedAt: Date.now() };
    await save();
    FIND_MEMO = null;
    const vorher = JSON.stringify(S.tasks) + JSON.stringify(S.dec || []);
    const a = { art: "planungsluecke", kontext: { befund: "planungsluecke", kategorie: "meetup" }, created: Date.now() };
    const pr = auftragAppPruefen(a);
    const x = auftragAppSchritt(a, S);
    return { pr, x, gleich: vorher === JSON.stringify(S.tasks) + JSON.stringify(S.dec || []) };
  });
  expect(r.pr).toBe("");
  expect(r.x).toMatchObject({ ok: true, art: "planungsluecke" });
  expect(r.x.anzahl).toBeGreaterThanOrEqual(1);
  expect(r.gleich).toBe(true);
  expect(g.errors).toEqual([]);
});
