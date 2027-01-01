// 2.69.0 (Auftrag 2.69 §6): fachliche Prüfung der Arbeitsergebnisse – nicht nur „neu und konkret“, sondern gegen
// vorhandene Unternehmensangaben, bestätigte Ziele, Belege, Aktualität, gekennzeichnete Annahmen, Umsetzbarkeit und
// Erfolgskennzahl. Feste Regeln ohne KI-Aufruf; nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { guard, open } from "./helpers.mjs";

const T0 = "2027-03-01";
const p0 = { titel: "Meetup vorbereiten", empfehlung: { t: "Vorlauf planen" }, optionen: [], pruef: null };
const gut = [
  "Meetup am 20.03.2027 in Musterstadt (laut Meetup-Karte)",
  "Ziel: 15 Anmeldungen – Stand Verwaltung: 6",
  "Heute: Einladung verschicken (Termin 06.03.2027)",
  "Ankündigung im Studio bis 13.03.2027",
  "Erinnerung an die Angemeldeten am 18.03.2027",
  "Nachbereitung am 21.03.2027: Teilnahme eintragen",
].join("\n");

test("Fachprüfung: vollständiges Ergebnis besteht alle Punkte; Ziele und Meetup-Karte werden gegengeprüft", async ({ page }) => {
  const g = await guard(page);
  await open(page);
  const r = await page.evaluate(
    ({ p, text, t }) => {
      const T = { ...S, meetup: { date: "2027-03-20", place: "Musterstadt" }, brand: { ...S.brand, goals: ["Mehr Anmeldungen für Meetups"] } };
      const f = apFachpruefung(p, { text }, T, t);
      const q = apQualitaet(p, { text, fehlt: [] }, T, t);
      return { f, q: q.stufe };
    },
    { p: p0, text: gut, t: T0 },
  );
  expect(r.f.hart).toBe(0);
  expect(r.f.schwach).toBe(0);
  expect(Object.fromEntries(r.f.punkte.map((x) => [x.k, x.stand]))).toEqual({ unternehmen: "ok", aktualitaet: "ok", ziel: "ok", belege: "ok", annahmen: "ok", umsetzbar: "ok", kennzahl: "ok" });
  expect(r.q).toBe("ergebnis");
  expect(g.errors).toEqual([]);
});

test("Fachprüfung: Widerspruch zur Meetup-Karte und veraltete Schritte machen ein Ergebnis zum Gerüst (mit Grund)", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(
    ({ p, text, t }) => {
      const T = { ...S, meetup: { date: "2027-03-27", place: "Musterstadt" } };
      const veraltet = text.replace("Ankündigung im Studio bis 13.03.2027", "Ankündigung im Studio bis 13.02.2027");
      return {
        widerspruch: apQualitaet(p, { text, fehlt: [] }, T, t),
        veraltet: apQualitaet(p, { text: veraltet, fehlt: [] }, { ...T, meetup: { date: "2027-03-20" } }, t),
        // gekennzeichnet überfällige Schritte sind kein Mangel (Meetup-Vorbereitung nennt sie ausdrücklich)
        ueberfaellig: apFachpruefung(p, { text: text + "\nOrt festlegen (Termin 14.02.2027) – überfällig, heute nachholen" }, { ...T, meetup: { date: "2027-03-20" } }, t),
        mehrere: apFachpruefung(p, { text: "Meetup am 20.03.2027\nZweites Treffen am 27.03.2027 geplant" }, { ...S, meetup: {} }, t),
      };
    },
    { p: p0, text: gut, t: T0 },
  );
  expect(r.widerspruch.stufe).toBe("geruest");
  expect(r.widerspruch.fehlt.join(" ")).toMatch(/Meetup 20\.3\.2027 ≠ Meetup-Karte 27\.3\.2027/);
  expect(r.veraltet.stufe).toBe("geruest");
  expect(r.veraltet.fehlt.join(" ")).toMatch(/vergangener Termin: „Ankündigung im Studio bis 13\.02\.2027“/);
  expect(r.ueberfaellig.hart).toBe(0);
  expect(r.mehrere.punkte.find((x) => x.k === "unternehmen").stand).toBe("widerspruch");
});

test("Fachprüfung: ungekennzeichnete Annahmen, fehlende Belege, Ziele und Kennzahl werden benannt; „unbekannt“ nie als erfüllt", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(
    ({ p, t }) => {
      const T = { ...S, meetup: {}, brand: { ...S.brand, goals: ["Partnerschaften mit Cafés aufbauen"] } };
      const text = "Raum voraussichtlich frei\nRund 20 Plätze dürften reichen\nPlakat gestalten";
      const a = apFachpruefung(p, { text }, T, t);
      const b = apFachpruefung(p, { text: "Annahme: Raum voraussichtlich frei (nicht geprüft)\nPlakat gestalten" }, { ...T, brand: { ...S.brand, goals: [] } }, t);
      return { a: Object.fromEntries(a.punkte.map((x) => [x.k, x.stand])), aSchwach: a.schwach, b: Object.fromEntries(b.punkte.map((x) => [x.k, x.stand])) };
    },
    { p: p0, t: T0 },
  );
  expect(r.a).toMatchObject({ annahmen: "unmarkiert", belege: "fehlt", ziel: "fehlt", umsetzbar: "fehlt", kennzahl: "fehlt", unternehmen: "unbekannt" });
  expect(r.aSchwach).toBe(5);
  expect(r.b).toMatchObject({ annahmen: "ok", ziel: "unbekannt" });
});

test("Gespeichertes Paket: Befunde der Fachprüfung bleiben beim Laden erhalten (gekürzt), ältere Pakete ohne Feld bleiben unverändert", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const base = { id: "t1", title: "x", src: "massnahme", paket: { id: "ap", art: "plan", titel: "x", text: "y", q: "ergebnis", stufe: "vorbereitet" } };
    const mit = cleanTask({ ...base, paket: { ...base.paket, fach: ["belege: " + "z".repeat(300), 5, "ziel: kein Bezug"] } });
    const ohne = cleanTask(base);
    return { mit: mit.paket.fach, ohne: "fach" in ohne.paket };
  });
  expect(r.mit).toHaveLength(3);
  expect(r.mit[0].length).toBeLessThanOrEqual(140);
  expect(r.ohne).toBe(false);
});
