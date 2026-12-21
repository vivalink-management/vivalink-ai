// ab 2.54 (Agent-Code, nicht bereitgestellt): feste Auswertung der 7-Tage-Messung nach Ablauf, ohne Zurücksetzen des
// Beginns; eigene technische Verbesserungspotenziale des Agenten und feste Grenzen bei ausgeschalteten Geräten im
// Wochen-Vorbericht. Nur künstliche Daten (Testszenario), D1 als SQLite, kein Netz.
import { test, expect } from "@playwright/test";
import { agentStore } from "../server/agent-store.mjs";
import { messungStarten, messen, messungLesen, messungAuswertung, MESSUNG } from "../server/agent-messung.mjs";
import { agentVerbesserungen, vorberichtLauf, GERAET_AUS_GRENZEN, VORBERICHT } from "../server/agent-vorbericht.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

test.describe.configure({ mode: "parallel" });
const H = 3600e3,
  D = 864e5;
// Testszenario wie der echte Beginn: erster Zeitplanlauf am 16.12.2026 ≈ 23:30 UTC
const START = Date.UTC(2026, 11, 16, 23, 30, 0);

async function messungMitDaten() {
  const store = agentStore(sqliteD1());
  const c = (now, messArt) => ({ now, store, messArt });
  await messungStarten(c(START));
  // Tag 1 (16.12.) und Tag 3 (18.12.) mit echter Arbeit, Tag 2 nur Routine, Tage 4–7 ohne jede Aufzeichnung
  await messen(c(START + 10 * 60e3), "selbstErledigt", 2);
  await messen(c(START + 10 * 60e3), "kiOk", 1);
  await messen(c(START + 10 * 60e3), "kiFehl", 3);
  await messen(c(START + 10 * 60e3), "kiFehl_format", 3);
  await messen(c(START + 10 * 60e3), "kiNeurons", 1200);
  await messen(c(START + 1 * D), "pruefaufruf", 5, "routine");
  await messen(c(START + 2 * D), "selbstErledigt", 1);
  await messen(c(START + 2 * D), "claudeRueckgriff", 2);
  await messen(c(START + 2 * D), "claudeGrund_quellen_noetig", 2);
  await messen(c(START + 2 * D), "korrekturFehl", 2);
  await messen(c(START + 2 * D), "eingriff", 1);
  await messen(c(START + 2 * D), "integrationstest", 4, "simuliert");
  // nach dem Messzeitraum (24.12.) – gehört NICHT in die Auswertung
  await messen(c(START + 7 * D + 2 * H), "selbstErledigt", 50);
  return { store, c };
}

test("2.54 Messung: feste Auswertung erst nach Ablauf, fester Zeitraum 16.–22.12., Beginn nie zurückgesetzt, Tage ohne Daten ≠ 0", async () => {
  const { store, c } = await messungMitDaten();
  const vorher = (await store.getMeta("messung:start")).v;
  // während der Messung: keine vorgezogene Bewertung, nur das Ende
  const lauf = await messungAuswertung(c(START + 5 * D));
  expect(lauf).toMatchObject({ fertig: false, von: "2026-12-16", bis: "2026-12-22", grund: "Messzeitraum läuft noch" });
  expect(lauf.endetAm).toBe(new Date(START + 7 * D).toISOString());
  expect(lauf.bewertung).toBeUndefined();
  // eine Minute vor dem Ende: immer noch nicht fertig
  expect((await messungAuswertung(c(START + 7 * D - 60e3))).fertig).toBe(false);
  // nach Ablauf (23.12. abends) und auch Wochen später: derselbe feste Zeitraum
  for (const t of [START + 7 * D + 60e3, START + 7 * D + 3 * H, START + 20 * D]) {
    const a = await messungAuswertung(c(t));
    expect(a.fertig).toBe(true);
    expect([a.von, a.bis]).toEqual(["2026-12-16", "2026-12-22"]);
    expect(a.tageMitDaten).toBe(3);
    expect(a.tageOhneDaten).toBe(4);
    expect(a.jeTag.filter((x) => x.ohneDaten).map((x) => x.tag)).toEqual(["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"]);
    expect(a.echt.selbstErledigt).toBe(3); // die 50 vom 24.12. liegen außerhalb
    expect(a.echt.claudeRueckgriffe).toBe(2);
    expect(a.echt.claudeGruende).toEqual({ quellen_noetig: 2 });
    expect(a.echt.kiFehlerKlassen).toEqual({ format: 3 });
    expect(a.routineGesamt).toBe(5); // getrennt, nicht in „echt“
    expect(a.simuliertGesamt).toBe(4);
    const text = a.bewertung.map((b) => b.art + ": " + b.t).join("\n");
    expect(text).toMatch(/hinweis: 4 von 7 Tagen ohne Aufzeichnung – dort ist die Leistung unbekannt, nicht 0/);
    expect(text).toMatch(/schluss: KI-Analysen: 1 von 4 erfolgreich \(25 %\)/);
    expect(text).toMatch(/2 Rückgriff\(e\) auf Claude – Gründe: quellen noetig 2/);
    expect(text).toMatch(/vorbereitet heißt nicht übernommen/);
    for (const b of a.bewertung) expect(b.grundlage, b.t).toBeTruthy();
  }
  // der Beginn ist unverändert (nie zurückgesetzt), auch nach erneutem messungStarten
  await messungStarten(c(START + 9 * D));
  expect((await store.getMeta("messung:start")).v).toEqual(vorher);
  // laufende Anzeige nach Ablauf: abgeschlossen, mit fester Auswertung
  const m = await messungLesen(c(START + 7 * D + H));
  expect(m.abgeschlossen).toBe(true);
  expect(m.auswertung.fertig).toBe(true);
  // vor Ablauf liefert die Anzeige nur das Ende der Messung
  const m0 = await messungLesen(c(START + 3 * D));
  expect(m0.auswertung).toMatchObject({ fertig: false, bis: "2026-12-22" });
});

test("2.54 Messung: ohne Beginn keine Auswertung; ganz ohne Aufzeichnungen „keine Aussage“ statt 0", async () => {
  const store = agentStore(sqliteD1());
  expect(await messungAuswertung({ now: START, store })).toEqual({ fertig: false, grund: "Messung nicht gestartet" });
  await messungStarten({ now: START, store });
  const a = await messungAuswertung({ now: START + 8 * D, store });
  expect(a.tageMitDaten).toBe(0);
  expect(a.bewertung).toEqual([expect.objectContaining({ art: "keine_aussage" })]);
  expect(MESSUNG.tage).toBe(7);
});

test("2.54 Agent: technische Verbesserungspotenziale nur aus eigenen Zählern; fehlende Messung ist kein Befund", () => {
  expect(agentVerbesserungen(null)).toEqual([]);
  expect(agentVerbesserungen({ laeuft: false })).toEqual([]);
  const ruhig = { laeuft: true, echt: { kiAnalysenOk: 5, kiAnalysenFehl: 1, claudeGruende: { quellen_noetig: 1 }, korrekturenFehlgeschlagen: 1, serverReparaturen: 1, serverReparaturenWirksam: 1, eingriffe: 1 } };
  expect(agentVerbesserungen(ruhig)).toEqual([]);
  const V = agentVerbesserungen({ laeuft: true, echt: { kiAnalysenOk: 1, kiAnalysenFehl: 3, kiFehlerKlassen: { format: 3 }, claudeGruende: { quellen_noetig: 2 }, korrekturenFehlgeschlagen: 2, korrekturenVorbereitet: 1, serverReparaturen: 3, serverReparaturenWirksam: 1, eingriffe: 4 } });
  expect(V.map((v) => v.id)).toEqual(["ki_fehlerquote", "claude_quellen_noetig", "korrektur_fehl", "reparatur_ohne_wirkung", "eingriffe"]);
  expect(V[0].beleg).toBe("3 von 4 fehlgeschlagen (format 3)");
  for (const v of V) expect(Object.keys(v).sort()).toEqual(["aufwand", "beleg", "id", "nutzen", "t"]);
});

test("2.54 Vorbericht: technischer Eigenstand und Grenzen der Verschlüsselung; weiterhin höchstens einmal je Woche", async () => {
  const store = agentStore(sqliteD1());
  const now = Date.UTC(2026, 11, 21, 6, 0, 0);
  const log = [];
  const c = { now, store, protokoll: async (e) => log.push(e) };
  await messungStarten({ now: now - 2 * D, store });
  await messen({ now: now - D, store }, "kiFehl", 3);
  const zf = { v: 2, phase: "store", ziele: ["meetup"], schwerpunkte: [], aufgaben: [], fristen: [], zaehler: { aufgabenOffen: 1, aufgabenUeberfaellig: 0 }, kennzahlen: { stand: "2026-12-20", trend: "gleich" }, marketing: { ziel: "bekanntheit", entwuerfeGeplant14: 1, veroeffentlicht30: 0 }, massnahmen: {}, aktualitaet: { kennzahlen: "2026-12-20", aufgaben: "2026-12-21" }, erstellt: now - H };
  const r = await vorberichtLauf(c, { zf, heute: "2026-12-21" });
  expect(r.neu).toBe(true);
  const V = (await store.getMeta(VORBERICHT.schluessel)).v;
  expect(V.technik.verbesserungen.map((v) => v.id)).toEqual(["ki_fehlerquote"]);
  expect(V.technik.messungTag).toBe(3);
  expect(V.grenzen).toEqual([...GERAET_AUS_GRENZEN]);
  expect(V.grenzen.join(" ")).toMatch(/verschlüsselt/);
  expect(V.grenzen.join(" ")).toMatch(/Gedächtnispflege/);
  // gleiche Woche: kein zweiter Vorbericht (keine Scheinaktivität)
  expect((await vorberichtLauf({ ...c, now: now + 3 * H }, { zf, heute: "2026-12-21" })).neu).toBe(false);
  expect(log.filter((e) => e.art === "vorbericht").length).toBe(1);
});
