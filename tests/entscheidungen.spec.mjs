// Strategische Entscheidungen (ab 2.31, Datenversion 7): Optionen × gewichtete Kriterien, Szenarien mit Finanzwirkung aus
// „Mehr › Finanzen“, Umkehrbarkeit, Liquiditätsgrenze, Empfehlung (nur Einschätzung), Prüftermin, Trefferquote eigener
// Prognosen. Prüft Rechenwege mit festen Daten, Oberfläche (iPhone/iPad), Schutz (Eingaben nur als Text, keine Anfragen
// nach außen, KI erhält keine Notizen/Begründungen), Synchronisierung/Backup. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { open } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const T = "2026-06-15";
const fin = (o) => ({ id: "fi-" + Math.random().toString(36).slice(2, 10), plan: false, rhythmus: "", bis: "", text: "", quelle: "manuell", deleted: false, updatedAt: 1, ...o });
const KRIT = [
  { n: "Wirkung auf Teilnehmer", g: 5 },
  { n: "Aufwand für mich", g: 3 },
  { n: "Risiko", g: 2 },
];
const OPT = {
  nichts: { n: "Nichts ändern", p: [2, 5, 5], einmalig: 0, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 1, risiko: "" },
  format: { n: "Zweites Format ab Februar", p: [5, 2, 3], einmalig: 300, monatlich: 100, ertrag: { v: 50, e: 250, g: 450 }, umkehr: 1, risiko: "Zu wenig Anmeldungen" },
  location: { n: "Eigene Location mieten", p: [5, 3, 2], einmalig: 2500, monatlich: 800, ertrag: { v: 100, e: 600, g: 1200 }, umkehr: 3, risiko: "Mietvertrag 2 Jahre" },
};
const dec = (o) => ({ id: "de-" + Math.random().toString(36).slice(2, 10), titel: "Zweites Meetup-Format?", frage: "", status: "offen", kriterien: KRIT, optionen: [OPT.nichts, OPT.format, OPT.location], prognose: {}, pruefAm: "2026-09-01", erstellt: "2026-06-01", updatedAt: 1, ...o });
function state(decs = [dec({ id: "de-a" })], withFin = true) {
  const s = v2State();
  s.fin = withFin
    ? [
        fin({ id: "fi-stand", art: "stand", betrag: 3000, datum: "2026-05-31", kat: "Geschäftskonto" }),
        fin({ id: "fi-sw", art: "ausgabe", betrag: 60, datum: "2026-01-05", kat: "Software und IT", rhythmus: "monat" }),
        fin({ id: "fi-raum", art: "ausgabe", betrag: 400, datum: "2026-03-20", kat: "Location und Raummiete" }),
        fin({ id: "fi-raum2", art: "ausgabe", betrag: 400, datum: "2026-04-20", kat: "Location und Raummiete" }),
        fin({ id: "fi-raum3", art: "ausgabe", betrag: 400, datum: "2026-05-20", kat: "Location und Raummiete" }),
        fin({ id: "fi-t1", art: "einnahme", betrag: 300, datum: "2026-03-21", kat: "Meetup-Tickets" }),
        fin({ id: "fi-t2", art: "einnahme", betrag: 300, datum: "2026-04-21", kat: "Meetup-Tickets" }),
        fin({ id: "fi-t3", art: "einnahme", betrag: 300, datum: "2026-05-21", kat: "Meetup-Tickets" }),
      ]
    : [];
  s.dec = decs;
  return s;
}
const load = (page, s) => page.evaluate(async (s) => ((S = s), migrate(), (S.dec = S.dec.map(cleanDec).filter(Boolean)), await save(), render()), s);

test("Rechenwege: gewichtete Bewertung, Szenarien, Amortisation, Reichweite aus Finanzen, Liquiditätsgrenze, Empfehlung", async ({ page }) => {
  await open(page);
  await load(page, state());
  const r = await page.evaluate((t) => {
    const a = decAnalyse(S.dec[0], S, t);
    return { fin: a.fin, empf: a.empf, fehlt: a.fehlt, o: a.optionen.map((x) => ({ score: x.score, sz: x.sz, warn: x.warn, hart: x.hart })) };
  }, T);
  // Finanzbasis aus finCalc (Kontostand 3000 − Software Juni 60 = 2940)
  expect(r.fin.stand).toBe(2940);
  expect(r.fin.burn).toBeLessThan(0); // Monatsergebnis aus „Finanzen“: negativ = Abfluss
  // gewichtete Punkte: (5·2+3·5+2·5)/50 = 70; (5·5+3·2+2·3)/50 = 74; (5·5+3·3+2·2)/50 = 76
  expect(r.o.map((x) => x.score)).toEqual([70, 74, 76]);
  // Szenarien Option „Format“: Monat = Ertrag − 100; Jahr = 12·Monat − 300; Amortisation 300/150 = 2 Monate
  expect(r.o[1].sz.v).toMatchObject({ delta: -50, jahr: -900 });
  expect(r.o[1].sz.e).toMatchObject({ delta: 150, jahr: 1500, amort: 2 });
  expect(r.o[1].sz.g).toMatchObject({ delta: 350, jahr: 3900 });
  // Reichweite vorsichtig = (2940 − 300) / −(Monatsergebnis − 50), wie die Reichweite in „Finanzen“
  expect(r.o[1].sz.v.reich).toBeCloseTo(Math.round(((2940 - 300) / -(r.fin.burn - 50)) * 10) / 10, 5);
  expect(await page.evaluate((t) => finCalc(S, t).reichweite, T)).toBeCloseTo(2940 / -r.fin.burn, 5); // gleiche Formel ohne Option
  // Location: 2500 einmalig, vorsichtig −700/Monat → Reichweite unter 3 Monaten → harte Grenze, ausgeschlossen trotz bester Punktzahl
  expect(r.o[2].hart).toBe(true);
  expect(r.o[2].warn.join(" ")).toMatch(/reicht die Liquidität nur noch etwa 0,5 Monate/);
  expect(r.o[2].warn.join(" ")).toMatch(/Kaum umkehrbar/);
  // Empfehlung: beste unter den zulässigen = „Zweites Format“ (74 vor 70), Location ausgeschlossen
  expect(r.empf.n).toBe("Zweites Format ab Februar");
  expect(r.empf.ausgeschlossen).toEqual(["Eigene Location mieten"]);
  expect(r.empf.knapp).toBe(true); // 74 vs 70: weniger als 5 Punkte Abstand → Hinweis auf eigenes Urteil
  expect(r.fehlt).toEqual([]);
  // ohne Finanzdaten: keine Reichweite, Hinweis auf fehlende Finanzdaten, keine harte Grenze → Location empfohlen, aber Umkehr-Warnung bleibt sichtbar? (nur bei negativem Jahr)
  await load(page, state([dec({ id: "de-b" })], false));
  const o = await page.evaluate((t) => decAnalyse(S.dec[0], S, t), T);
  expect(o.fin).toBe(null);
  expect(o.fehlt.join(" ")).toMatch(/Finanzdaten/);
  expect(o.optionen.every((x) => x.sz.e.reich === null)).toBe(true);
  expect(o.empf.n).toBe("Eigene Location mieten");
  // unvollständig: eine Option, keine Kriterien → keine Empfehlung, klare Liste
  const u = await page.evaluate(() => decAnalyse(cleanDec({ id: "de-u", titel: "x", optionen: [{ n: "A" }], kriterien: [] })));
  expect(u.empf).toBe(null);
  expect(u.fehlt.join(" ")).toMatch(/zwei Optionen/);
  expect(u.fehlt.join(" ")).toMatch(/Kriterium/);
  expect(u.fehlt.join(" ")).toMatch(/Prüftermin/);
});

test("Eingangsprüfung: ungültige Werte begrenzt, Kontodaten/E-Mail entfernt, „entschieden“ nur mit gültiger Option", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => [
    cleanDec({ id: "x y", titel: "a" }),
    cleanDec({ id: "de-1", titel: "" }),
    cleanDec({ id: "de-2", titel: "T", status: "entschieden", gewaehlt: 7, optionen: [{ n: "A" }, { n: "B" }] }),
    cleanDec({ id: "de-3", titel: "T an a@example.com DE89370400440532013000", kriterien: [{ n: "K", g: 99 }], optionen: [{ n: "A", p: [0], einmalig: -5, monatlich: "abc", umkehr: 9 }], prognose: { kennzahl: "x;drop", erwartet: "5" } }),
  ]);
  expect(r[0]).toBe(null);
  expect(r[1]).toBe(null);
  expect(r[2]).toMatchObject({ status: "offen", gewaehlt: null });
  expect(r[3].titel).toBe("T an [E-Mail entfernt] [IBAN entfernt]");
  expect(r[3].kriterien[0].g).toBe(3);
  expect(r[3].optionen[0]).toMatchObject({ p: [3], einmalig: 0, monatlich: 0, umkehr: 2 });
  expect(r[3].prognose).toMatchObject({ kennzahl: "", erwartet: 5 });
});

test("Trefferquote: messbare Prognose an geprüfter Kennzahl (±15 %) und eigene Bewertung; Befunde Prüftermin und lange offen", async ({ page }) => {
  await open(page);
  const s = state([
    dec({ id: "de-k1", titel: "Preis erhöhen", status: "entschieden", gewaehlt: 1, prognose: { kennzahl: "reg_total", erwartet: 100, bis: "2026-05-01" }, pruefAm: "2026-05-01" }),
    dec({ id: "de-k2", titel: "Werbung", status: "entschieden", gewaehlt: 1, prognose: { kennzahl: "reg_total", erwartet: 200, bis: "2026-05-01" }, pruefAm: "2026-05-01" }),
    dec({ id: "de-b1", titel: "Partner", status: "entschieden", gewaehlt: 0, ergebnis: { wert: "teilweise", notiz: "geheime Notiz" }, pruefAm: "2026-04-01" }),
    dec({ id: "de-f", titel: "Fällig", status: "entschieden", gewaehlt: 0, pruefAm: "2026-06-10" }),
    dec({ id: "de-o", titel: "Lange offen", erstellt: "2026-05-01" }),
  ]);
  await load(page, s);
  await page.evaluate(() => {
    const m = S.metrics.find((x) => x.key === "reg_total");
    addVal(m.id, { date: "2026-04-20", value: 5, status: "confirmed", src: "manuell" }); // vor dem Stichtag – zählt nicht
    addVal(m.id, { date: "2026-05-03", value: 110, status: "confirmed", src: "manuell" }); // erster Wert ab Stichtag
    addVal(m.id, { date: "2026-05-02", value: 999, status: "estimate", src: "manuell" }); // Schätzung zählt nie
  });
  const q = await page.evaluate((t) => decTrefferquote(S, t), T);
  // de-k1/de-k2 sind über die Kennzahl ausgewertet → kein Auswertungshinweis; nur „Fällig“ (de-f)
  // de-k1: 110 vs 100 → getroffen; de-k2: 110 vs 200 → verfehlt; de-b1: teilweise → 0,5 ⇒ 1,5/3 = 50 %
  expect(q).toMatchObject({ n: 3, quote: 50 });
  const F = await page.evaluate((t) => {
    const out = [];
    decFindings((id, g, sev, kind, title, action, why) => out.push({ id, sev, title, why }), S, t);
    return out;
  }, T);
  expect(F.find((f) => f.id === "dec-pruef")).toMatchObject({ title: "1 Entscheidung(en) auswerten" });
  expect(F.find((f) => f.id === "dec-offen").why[0]).toContain("Lange offen");
  // KI-Zusammenfassung: nur offene Entscheidungen mit Zahlen, keine Notizen/Begründungen
  const sum = await page.evaluate((t) => decSummary(S, t), T);
  expect(sum).toContain("Lange offen");
  expect(sum).not.toContain("geheime Notiz");
  expect(sum).toContain("Trefferquote eigener Prognosen: 50 %");
});

test("Oberfläche: Entscheidung anlegen, Vorlage mit Szenarien und Empfehlung, festhalten, auswerten; Startseite; nichts nach außen", async ({ page }) => {
  const errs = [],
    ext = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("request", (r) => !/^http:\/\/127\.0\.0\.1/.test(r.url()) && !r.url().startsWith("data:") && ext.push(r.url()));
  await open(page);
  await load(page, state([]));
  await page.click('nav button[data-id="more"]');
  await page.click('button[data-a="dec"]');
  await expect(page.locator("#decEmpty")).toBeVisible();
  await page.click('[data-a="decNew"]');
  await page.fill("#decTitel", "<b>Zweites Format</b>");
  await page.fill("#decK0", "Wirkung");
  await page.selectOption("#decKG0", "5");
  await page.fill("#decK1", "Aufwand");
  await page.fill("#decO0", "Nichts ändern");
  await page.selectOption("#decP0_0", "2");
  await page.fill("#decO1", "Zweites Format");
  await page.selectOption("#decP1_0", "5");
  await page.fill("#decE1", "300");
  await page.fill("#decM1", "100");
  await page.fill("#decRv1", "50");
  await page.fill("#decRe1", "250");
  await page.fill("#decRg1", "450");
  await page.fill("#decPA", "2026-09-01");
  await page.click('[data-a="decSave"]');
  await expect(page.locator("#sheet h1")).toHaveText("<b>Zweites Format</b>"); // nur als Text
  await expect(page.locator("#decEmpf")).toContainText("Empfehlung (Einschätzung): Zweites Format");
  await expect(page.locator("#decOpt1")).toContainText("150,00 €"); // erwartet je Monat
  await expect(page.locator("#decOpt1")).toContainText("amortisiert nach etwa 2 Monaten");
  // Startseite: Entscheidung erscheint unter „Entscheidungen für dich“
  await page.click('[data-a="decBack"]');
  await page.click('button[data-a="close"]');
  await page.click('nav button[data-id="home"]');
  await expect(page.locator("#decide")).toContainText("Entscheidung: <b>Zweites Format</b>");
  await page.click('#decide [data-a="decOpen"]');
  await page.selectOption("#decWahl", "1");
  await page.fill("#decBegr", "Test im Februar");
  await page.click('[data-a="decEntscheid"]');
  await expect(page.locator("#sheet")).toContainText("Begründung: Test im Februar");
  await expect(page.locator('[data-a="decAuswerten"]')).toBeVisible();
  await page.selectOption("#decErg", "ja");
  await page.click('[data-a="decAuswerten"]');
  await page.click('[data-a="decBack"]');
  await expect(page.locator("#decQuote")).toContainText("100 % aus 1");
  const st = await page.evaluate(() => S.dec[0]);
  expect(st).toMatchObject({ status: "entschieden", gewaehlt: 1, ergebnis: { wert: "ja" } });
  const log = await page.evaluate(() => ACTIONS.filter((a) => a.name === "dec.edit").map((a) => a.by));
  expect(log.length).toBeGreaterThanOrEqual(3);
  expect(log.every((b) => b === "gruender")).toBe(true);
  expect(errs).toEqual([]);
  expect(ext).toEqual([]);
});

test("Synchronisierung und Backup: Entscheidungen werden verlustfrei zusammengeführt, Konflikte erkannt, Löschung übertragen", async ({ page }) => {
  await open(page);
  await load(page, state([dec({ id: "de-s1", updatedAt: 10 }), dec({ id: "de-s2", titel: "Zweite", updatedAt: 10 })]));
  const r = await page.evaluate(() => {
    const inc = clone(S);
    inc.dec.push(cleanDec({ id: "de-neu", titel: "Vom iPad", updatedAt: 20 }));
    inc.dec[1] = { ...inc.dec[1], deleted: true, revs: [10], updatedAt: 30 };
    inc.dec[0] = { ...inc.dec[0], titel: "auf dem iPad geändert", updatedAt: 40 };
    S.dec[0].titel = "auf dem iPhone geändert";
    S.dec[0].revs = [10];
    S.dec[0].updatedAt = 41;
    const rep = mergeInto(S, cleanIncoming(inc, null));
    return { ids: decLive().map((d) => d.id).sort(), conflicts: rep.conflicts, s2: S.dec.find((d) => d.id === "de-s2").deleted };
  });
  expect(r.ids).toEqual(["de-neu", "de-s1"]);
  expect(r.s2).toBe(true);
  expect(r.conflicts).toBe(1); // gleichzeitige Änderung auf beiden Geräten → Konflikt, nichts geht verloren
  // ungültige Liste im Backup → als beschädigt erkannt
  expect(await page.evaluate(() => checkState({ memory: [], tasks: [], dec: {} }).bad)).toBe(true);
});
