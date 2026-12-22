// ab 2.55 (Agent 1.18.0, nicht bereitgestellt): Arbeit bei ausgeschalteten Geräten innerhalb der freigegebenen
// Zusammenfassung – vorbereitete Arbeitsgerüste (Meetup-Vorlauf, Marketing-Raster, Prüftermine), Stand der eigenen
// technischen Verbesserungspotenziale über die Wochen, zwei Sichten der 7-Tage-Messung (Kalendertage / vollständige
// 24-Stunden-Abschnitte). TESTSZENARIO: nur künstliche Daten, D1 als SQLite, kein Netz.
import { test, expect } from "@playwright/test";
import { agentStore } from "../server/agent-store.mjs";
import { messungStarten, messen, messungLesen, messungAuswertung, messungSichten } from "../server/agent-messung.mjs";
import { arbeitsgerueste, potenzialStand, vorberichtLauf, VORBERICHT, POTENZIAL_SCHLUESSEL, GERUEST } from "../server/agent-vorbericht.mjs";
import { AGENT_VERSION } from "../server/agent-core.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

test.describe.configure({ mode: "parallel" });
const H = 3600e3,
  D = 864e5;
// TESTSZENARIO wie der echte Beginn: erster Zeitplanlauf von Agent 1.13.0 am 16.12.2026 um 23:31:07 UTC
const START = Date.UTC(2026, 11, 16, 23, 31, 7);
const zfBasis = (o = {}) => ({ v: 2, phase: "store", ziele: ["meetup"], schwerpunkte: [], aufgaben: [], fristen: [], zaehler: { aufgabenOffen: 2, aufgabenUeberfaellig: 0 }, kennzahlen: { stand: "2026-12-20", trend: "gleich" }, marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 0, veroeffentlicht30: 0 }, massnahmen: { wirksam: 0, unwirksam: 0, offen: 1, ohneBewertung: 2 }, aktualitaet: { kennzahlen: "2026-12-20", aufgaben: "2026-12-21" }, ...o });

test("Version (1.18.0 eingeführt, jetzt 1.19.0)", () => {
  expect(AGENT_VERSION).toBe("1.19.0");
});

test("1.18.0 Messung: zwei Sichten aus dem unveränderten Beginn – 7 Kalendertage 16.–22.12. und 7×24 h bis 23.12. 23:31 UTC (maßgeblich)", async () => {
  const store = agentStore(sqliteD1());
  const c = (now, messArt) => ({ now, store, messArt });
  await messungStarten(c(START));
  const vorher = (await store.getMeta("messung:start")).v;
  await messen(c(START + 10 * 60e3), "selbstErledigt", 2); // 16.12. nach dem Beginn
  await messen(c(START + 3 * D), "eingriff", 1); // 19.12.
  await messen(c(Date.UTC(2026, 11, 23, 9, 0)), "selbstErledigt", 4); // 23.12. vormittags: nur in der 7×24-h-Sicht
  await messen(c(Date.UTC(2026, 11, 23, 9, 0)), "pruefaufruf", 3, "routine");
  await messen(c(Date.UTC(2026, 11, 24, 1, 0)), "selbstErledigt", 50); // 24.12.: in keiner Sicht

  // während der Messung: beide Sichten benannt, keine fertig, keine Summen
  const s0 = await messungSichten(c(START + 2 * D), vorher);
  expect(s0.massgeblich).toBe("vollstaendig");
  expect(s0.kalender).toMatchObject({ von: "2026-12-16", bis: "2026-12-22", endetAm: "2026-12-23T00:00:00.000Z", fertig: false });
  expect(s0.vollstaendig).toMatchObject({ beginnAt: "2026-12-16T23:31:07.000Z", endetAm: "2026-12-23T23:31:07.000Z", fertig: false });
  expect(s0.vollstaendig.tage).toEqual(["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
  expect(s0.vollstaendig.rand).toMatch(/höchstens die letzten 29 Minuten/);
  expect(s0.kalender.echt).toBeUndefined();

  // 23.12. mittags: Kalendersicht fertig, vollständige Sicht noch nicht
  const s1 = await messungSichten(c(Date.UTC(2026, 11, 23, 12)), vorher);
  expect(s1.kalender.fertig).toBe(true);
  expect(s1.kalender.echt.selbstErledigt).toBe(2);
  expect(s1.kalender.tageMitDaten).toBe(2);
  expect(s1.kalender.tageOhneDaten).toBe(5); // ohne Aufzeichnung = unbekannt, nicht 0
  expect(s1.vollstaendig.fertig).toBe(false);
  expect(s1.vollstaendig.echt).toBeUndefined();

  // nach dem Ende (auch Wochen später): beide fertig, vollständige Sicht enthält den 23.12., keine den 24.12.
  for (const t of [Date.UTC(2026, 11, 23, 23, 32), Date.UTC(2026, 11, 30, 8)]) {
    const a = await messungAuswertung(c(t));
    expect(a.fertig).toBe(true);
    expect(a.beginnAt).toBe("2026-12-16T23:31:07.000Z");
    expect(a.sichten.kalender.echt.selbstErledigt).toBe(2);
    expect(a.sichten.vollstaendig.echt.selbstErledigt).toBe(6);
    expect(a.sichten.vollstaendig.echt.eingriffe).toBe(1);
    expect(a.sichten.vollstaendig.routineGesamt).toBe(3);
    expect(a.sichten.vollstaendig.tageMitDaten).toBe(3);
    expect(a.sichten.vollstaendig.tageOhneDaten).toBe(5);
    // bisherige Felder unverändert (Kalendertage), Hinweis nennt die maßgebliche Sicht
    expect([a.von, a.bis]).toEqual(["2026-12-16", "2026-12-22"]);
    expect(a.echt.selbstErledigt).toBe(2);
    expect(a.hinweis).toMatch(/maßgeblich sind die 7 vollständigen 24-Stunden-Abschnitte/);
  }
  // Beginn nie verändert, auch nicht durch erneutes Starten
  await messungStarten(c(START + 9 * D));
  expect((await store.getMeta("messung:start")).v).toEqual(vorher);
  const m = await messungLesen(c(START + 3 * D));
  expect(m.beginnAt).toBe("2026-12-16T23:31:07.000Z");
  expect(m.auswertung.sichten.vollstaendig.endetAm).toBe("2026-12-23T23:31:07.000Z");
});

test("1.18.0 Arbeitsgerüste: Meetup-Rückwärtsplan, Marketing-Raster bei Lücke, Prüftermine – nur Daten, Kategorien, Zahlen", () => {
  const heute = "2026-12-21"; // Montag
  const G = arbeitsgerueste(zfBasis({ meetup: { datum: "2027-01-02", ortBekannt: false }, fristen: [{ kategorie: "finanzen", datum: "2026-12-24", prioritaet: "hoch" }, { kategorie: "recht", datum: "2026-12-24", prioritaet: "mittel" }] }), heute);
  expect(G.meetupVorlauf.tage).toBe(12);
  expect(G.meetupVorlauf.schritte.map((s) => [s.k, s.am, s.status])).toEqual([
    ["ort", "2026-12-19", "ueberfaellig"],
    ["einladung", "2026-12-23", "geplant"],
    ["ankuendigung", "2026-12-26", "geplant"],
    ["erinnerung", "2026-12-31", "geplant"],
    ["liste", "2027-01-01", "geplant"],
    ["nachbereitung", "2027-01-03", "geplant"],
  ]);
  // Raster: Mo/Mi/Fr der nächsten 14 Tage, Themen nur aus dem Meetup-Datum
  expect(G.marketingRaster.termine.map((t) => t.datum)).toEqual(["2026-12-23", "2026-12-25", "2026-12-28", "2026-12-30", "2027-01-01", "2027-01-04"]);
  expect(G.marketingRaster.termine.find((t) => t.datum === "2026-12-28").thema).toMatch(/^Meetup-Ankündigung/);
  expect(G.marketingRaster.termine.find((t) => t.datum === "2026-12-30").thema).toMatch(/^Erinnerung/);
  expect(G.marketingRaster.termine.find((t) => t.datum === "2027-01-04").thema).toMatch(/^Rückblick/);
  expect(G.marketingRaster.regel).toMatch(/Vorschlag, keine Planung/);
  expect(G.pruefTermine.map((p) => p.art)).toEqual(["bewertung", "frist", "vorab", "wirkung"]);
  expect(G.pruefTermine.find((p) => p.art === "frist").was).toMatch(/finanzen.*2026-12-24/);
  expect(G.pruefTermine.some((p) => /recht/.test(p.was))).toBe(false); // nur Priorität hoch
  // Ort bekannt → Schritt erledigt; keine Lücke → kein Raster; weit entferntes Meetup → noch kein Zeitplan
  const G2 = arbeitsgerueste(zfBasis({ meetup: { datum: "2027-01-02", ortBekannt: true }, marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 2, veroeffentlicht30: 1 } }), heute);
  expect(G2.meetupVorlauf.schritte[0].status).toBe("erledigt");
  expect(G2.marketingRaster).toBeNull();
  expect(arbeitsgerueste(zfBasis({ meetup: { datum: "2027-03-01", ortBekannt: false } }), heute).meetupVorlauf).toBeNull();
  expect(arbeitsgerueste(zfBasis({ marketing: { ziel: "bekanntheit", entwuerfeGeplant14: 0 } }), heute).marketingRaster).toBeNull(); // anderes Ziel
  // ohne gültige Zusammenfassung: nichts (Zustand unbekannt)
  expect(arbeitsgerueste(null, heute)).toBeNull();
  expect(arbeitsgerueste({ ...zfBasis(), veraltet: true }, heute)).toBeNull();
  expect(GERUEST.rasterWochentage).toEqual([1, 3, 5]);
  // keine Inhalte außer festen Vorlagen, Daten, Kategorien und Zahlen
  expect(JSON.stringify(G)).not.toMatch(/€|@|https?:|Musterstadt/);
});

test("1.18.0 Potenzialstand: gleiche Ursache bleibt derselbe Eintrag (weiterhin, seit), verschwundene werden als „nicht mehr“ geführt", () => {
  const v = (id) => ({ id, t: "x", beleg: "y", nutzen: 3, aufwand: 2 });
  const w1 = potenzialStand(null, [v("ki_fehlerquote")], "2026-W51");
  expect(w1).toEqual({ ki_fehlerquote: { stufe: "erkannt", seit: "2026-W51", wochen: 1, woche: "2026-W51" } });
  const w2 = potenzialStand(w1, [v("ki_fehlerquote"), v("eingriffe")], "2026-W52");
  expect(w2.ki_fehlerquote).toMatchObject({ stufe: "weiterhin", seit: "2026-W51", wochen: 2 });
  expect(w2.eingriffe).toMatchObject({ stufe: "erkannt", seit: "2026-W52" });
  const w3 = potenzialStand(w2, [v("eingriffe")], "2027-W01");
  expect(w3.ki_fehlerquote).toMatchObject({ stufe: "nicht_mehr", seit: "2026-W51", nichtMehrWochen: 1 });
  expect(Object.keys(w3).length).toBe(2); // nie doppelt
  // tritt es wieder auf: derselbe Eintrag, gekennzeichnet als wieder aufgetreten
  const w4 = potenzialStand(w3, [v("ki_fehlerquote"), v("eingriffe")], "2027-W02");
  expect(w4.ki_fehlerquote).toMatchObject({ stufe: "erkannt", wieder: true });
  // nach 4 Wochen „nicht mehr“ entfällt der Eintrag
  let s = w3;
  for (const w of ["2027-W02", "2027-W03", "2027-W04", "2027-W05"]) s = potenzialStand(s, [v("eingriffe")], w);
  expect(s.ki_fehlerquote).toBeUndefined();
});

test("1.18.0 Vorbericht: Gerüste und Potenzialstand werden mitgespeichert; weiterhin höchstens einmal je Woche", async () => {
  const store = agentStore(sqliteD1());
  const now = Date.UTC(2026, 11, 21, 6, 0, 0);
  const c = { now, store, protokoll: async () => {} };
  await messungStarten({ now: now - 2 * D, store });
  await messen({ now: now - D, store }, "kiFehl", 3);
  const zf = zfBasis({ meetup: { datum: "2026-12-30", ortBekannt: false }, erstellt: now - H });
  expect((await vorberichtLauf(c, { zf, heute: "2026-12-21" })).neu).toBe(true);
  const V = (await store.getMeta(VORBERICHT.schluessel)).v;
  expect(V.gerueste.meetupVorlauf.datum).toBe("2026-12-30");
  expect(V.gerueste.marketingRaster.termine.length).toBe(6);
  expect(V.technik.stand).toEqual({ ki_fehlerquote: { stufe: "erkannt", seit: "2026-W52", wochen: 1, woche: "2026-W52" } });
  expect((await store.getMeta(POTENZIAL_SCHLUESSEL)).v).toEqual(V.technik.stand);
  expect((await vorberichtLauf({ ...c, now: now + 3 * H }, { zf, heute: "2026-12-21" })).neu).toBe(false);
  // nächste Woche, gleiche Ursache: fortgeschrieben, nicht neu
  await messen({ now: now + 6 * D, store }, "kiFehl", 3);
  expect((await vorberichtLauf({ ...c, now: now + 7 * D }, { zf: { ...zf, erstellt: now + 7 * D - H, meetup: { datum: "2027-01-06", ortBekannt: true } }, heute: "2026-12-28" })).neu).toBe(true);
  const V2 = (await store.getMeta(VORBERICHT.schluessel)).v;
  expect(V2.technik.stand.ki_fehlerquote).toMatchObject({ stufe: "weiterhin", seit: "2026-W52", wochen: 2 });
});
