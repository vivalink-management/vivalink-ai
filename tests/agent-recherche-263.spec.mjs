// 2.63 / Agent 1.22.0: Recherchebedarf aus konkreten Aufgaben, Datensparsamkeit der Suchbegriffe, Kennzeichnung von
// Quelle, Stand, Sicherheit und Aktualität. Nur nachgebildete Antworten der vier freigegebenen Quellen; nichts Echtes.
import { test, expect } from "@playwright/test";
import { suchbegriffPruefen, bedarfErkennen, kennzeichnen, zusammenfassungOhneKi } from "../server/recherche-bedarf.mjs";
import { rechercheBedarfLauf, wissenListe } from "../server/agent-auftrag.mjs";
import { agentStore } from "../server/agent-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const NOW = Date.parse("2026-12-30T10:00:00Z");
const zf = (o = {}) => ({ v: 2, phase: "store", region: "Musterstadt", ziele: ["app_start"], schwerpunkte: [], fristen: [], ...o });

test("Suchbegriffe: nur schlichte öffentliche Ortsnamen; interne, persönliche, Zugangs- und Finanzangaben werden abgelehnt", () => {
  for (const ok of ["Musterstadt", "Bad Musterstadt", "Neustadt an der Weinstraße", "Sankt Ingbert"]) expect(suchbegriffPruefen(ok)).toMatchObject({ ok: true, begriff: ok });
  for (const nein of ["info" + "@" + "beispiel.de", "Musterstadt 12345", "Umsatz Musterstadt", "Kunde Meier", "Passwort", "Vivalink Musterstadt", "Hauptstraße", "Frau Muster", "https://x.de", "Ort; DROP", "", null, "a b c d e f", "Rechnung 39,95 €", "Test"]) expect(suchbegriffPruefen(nein).ok, String(nein)).toBe(false);
});

test("Bedarf nur aus konkreten Aufgaben, mit Begründung und Liste der Übermittlungen; frisches Wissen wird nicht erneut abgefragt", () => {
  expect(bedarfErkennen(zf(), [])).toEqual([]); // keine Aufgabe → kein Bedarf, kein Abruf
  expect(bedarfErkennen(zf({ veraltet: true }), [{ art: "meetup_ohne_ort" }])).toEqual([]);
  const m = bedarfErkennen(zf(), [{ art: "meetup_ohne_ort" }, { art: "markteinfuehrung_planen" }, { art: "keine_nutzer_nach_start" }]);
  expect(m.map((b) => b.art)).toEqual(["meetup_ort", "startregion_markteinfuehrung"]); // keine Doppelung
  expect(m[0].uebermittelt.map((u) => u.an)).toEqual(["Wikidata", "Eurostat", "OpenStreetMap"]);
  expect(m[0].uebermittelt[0].was).toBe("Ortsname „Musterstadt“");
  expect(JSON.stringify(m)).not.toMatch(/registrier|aufgaben|kennzahl/i);
  const g = bedarfErkennen(zf({ region: "Kunde Meier" }), [{ art: "meetup_ohne_ort" }]);
  expect(g[0]).toMatchObject({ art: "meetup_ort" });
  expect(g[0].gesperrt).toMatch(/nicht zulässig/);
  expect(g[0].uebermittelt).toBeUndefined();
  // Finanzplanung → Wirtschaftslage über feste Reihen, ohne Suchbegriff
  for (const o of [{ ziele: ["finanzen"] }, { schwerpunkte: [{ thema: "finanzen", rang: 1 }] }, { fristen: [{ kategorie: "finanzen", datum: "2027-01-05", prioritaet: "hoch" }] }]) {
    const f = bedarfErkennen(zf(o), []);
    expect(f.map((b) => b.art)).toEqual(["wirtschaftslage"]);
    expect(f[0].uebermittelt.every((u) => /feste Reihenkennung/.test(u.was))).toBe(true);
  }
  const frisch = [{ art: "wirtschaftslage", quelle: "recherche", at: NOW - 3 * 864e5 }];
  expect(bedarfErkennen(zf({ ziele: ["finanzen"] }), [], { wissen: frisch, now: NOW })).toEqual([]);
  expect(bedarfErkennen(zf({ ziele: ["finanzen"] }), [], { wissen: [{ ...frisch[0], unvollstaendig: ["ezb"] }], now: NOW })).toHaveLength(1); // unvollständig → erneut
  expect(bedarfErkennen(zf({ ziele: ["finanzen"] }), [], { wissen: [{ ...frisch[0], at: NOW - 8 * 864e5 }], now: NOW })).toHaveLength(1); // älter als 7 Tage
});

test("Kennzeichnung: Quelle, Sicherheit, Stand, Abruf; veraltet, Stand unbekannt und Zwischenspeicher erkennbar", () => {
  const f = kennzeichnen({ kategorie: "fakt", quelle: "ezb", stand: "2026-11", abgerufen: "2026-12-30", text: "Einlagezins: 2" }, NOW);
  expect(f.etikett).toBe("EZB · belegt · Stand 2026-11 · abgerufen 2026-12-30");
  expect(kennzeichnen({ kategorie: "fakt", quelle: "eurostat", stand: "2025-01", abgerufen: "2026-12-30" }, NOW).aktualitaet).toBe("veraltet");
  expect(kennzeichnen({ kategorie: "annahme", quelle: "osm" }, NOW).etikett).toBe("OpenStreetMap · unsicher (Vollständigkeit der Quelle unbekannt) · Stand unbekannt · abgerufen unbekannt · Stand unbekannt");
  expect(kennzeichnen({ kategorie: "nicht_ueberpruefbar", quelle: "wikidata", stand: "2026-12", reserve: true }, NOW).etikett).toMatch(/unbestätigt .* aus Zwischenspeicher/);
  expect(zusammenfassungOhneKi("X", [{ text: "A: 1", etikett: "EZB · belegt" }], [{ quelle: "eurostat" }])).toBe("X: A: 1 [EZB · belegt]. Nicht verfügbar: Eurostat. Nur abgerufene Werte, keine Bewertung durch die KI.");
});

function ctx() {
  const store = agentStore(sqliteD1());
  const aufrufe = [];
  const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
  const fetch = async (url) => {
    aufrufe.push(url);
    const h = new URL(url).hostname;
    if (h === "ec.europa.eu") return J({ updated: "2026-12-01", value: { 0: 2.1 }, dimension: { time: { category: { index: { "2026-11": 0 } } } } });
    if (h === "data-api.ecb.europa.eu") return J({ dataSets: [{ series: { "0:0:0:0:0:0": { observations: { 0: [2] } } } }], structure: { dimensions: { observation: [{ values: [{ id: "2026-11" }] }] } } });
    throw new Error("unerwarteter Host " + h);
  };
  return { c: { store, now: NOW, fetch, warte: async () => {}, env: {} }, aufrufe };
}

test("Agent: Finanzbedarf wird ohne KI und ohne Suchbegriff gedeckt, gekennzeichnet gespeichert, höchstens einmal am Tag; ohne Freigabe kein Abruf", async () => {
  const st = { zf: zf({ phase: "meetups", kennzahlen: { registrierungenEcht: 5 }, ziele: ["finanzen"] }), heute: "2026-12-30" }; // kein Ortsbefund
  const A = ctx();
  expect(await rechercheBedarfLauf(A.c, {}, st)).toBeNull(); // Recherche nicht freigegeben
  expect(A.aufrufe).toEqual([]);
  const r = await rechercheBedarfLauf(A.c, { rechercheAktiv: true }, st);
  expect(r.gedeckt).toEqual(["wirtschaftslage"]);
  expect(r.liste[0].uebermittelt.map((u) => u.an)).toEqual(["Eurostat", "EZB"]);
  expect(A.aufrufe.map((u) => new URL(u).hostname).sort()).toEqual(["data-api.ecb.europa.eu", "ec.europa.eu"]);
  expect(A.aufrufe.join(" ")).not.toMatch(/Musterstadt|finanzen/); // weder Ort noch Ziel verlassen den Agenten
  const w = (await wissenListe(A.c)).find((x) => x.art === "wirtschaftslage");
  expect(w).toMatchObject({ quelle: "recherche", extern: true, region: null });
  expect(w.befunde.join(" ")).toMatch(/\{EZB · belegt · Stand 2026-11 · abgerufen 2026-12-30\}/);
  expect(w.zusammenfassung).toMatch(/keine Bewertung durch die KI/);
  expect(w.quellen.length).toBe(2);
  const n = A.aufrufe.length;
  expect((await rechercheBedarfLauf({ ...A.c, now: NOW + 3600e3 }, { rechercheAktiv: true }, st)).liste).toEqual([]); // frisch
  expect(A.aufrufe.length).toBe(n);
  // Ortsbedarf mit unzulässigem Begriff wird vermerkt, aber nicht abgefragt
  const B = ctx();
  const g = await rechercheBedarfLauf(B.c, { rechercheAktiv: true }, { zf: zf({ phase: "meetups", kennzahlen: { registrierungenEcht: 5 }, region: "Kunde Meier", meetup: { datum: "2027-01-02", ortBekannt: false } }), heute: "2026-12-30" });
  expect(g.liste).toEqual([{ art: "meetup_ort", grund: expect.any(String), gesperrt: expect.stringMatching(/nicht zulässig/) }]);
  expect(B.aufrufe).toEqual([]);
  expect((await B.c.store.getMeta("recherche:bedarf", NOW)).v.liste).toHaveLength(1);
});
