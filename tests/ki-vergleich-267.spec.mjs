// 2.67: Modellvergleich mit möglichst wenigen Aufrufen – deterministische Stufen mit Abbruchregeln, Funktionsprüfung
// des KI-Workers 1.7.0. Nur erfundene Probeergebnisse, kein KI-Aufruf.
import { test, expect } from "@playwright/test";
import { naechsterSchritt, auswerten, bestanden, KURZ } from "../scripts/ki-vergleich.mjs";

const G = KURZ["gpt-oss"],
  GE = KURZ.gemma;
const r = (modell, o = {}) => ({ modell, verfahren: "bloecke", ok: true, format: true, inhalt: "richtig", leer: false, tokenAus: 900, dauerMs: 4000, neurons: 60, ...o });
const leer = (modell, o = {}) => r(modell, { format: false, inhalt: "keine", leer: true, tokenAus: 5000, abbruch: "laenge", ...o });

test("Stufe 1 zuerst: umfang-1 mit gpt-oss, gpt-oss:niedrig und gemma (3 Aufrufe, zugleich Worker-Prüfung)", () => {
  const s = naechsterSchritt({});
  expect(s).toMatchObject({ stufe: 1, aufgabe: "umfang-1", modelle: [G, G + ":niedrig", GE] });
  // teilweise gelaufen (z. B. Kontingent erschöpft): nur das Fehlende, nichts doppelt
  expect(naechsterSchritt({ "umfang-1": [r(G)] }).modelle).toEqual([G + ":niedrig", GE]);
});

test("Kein Erfolg in Stufe 1 → Stufe 2 mit den übrigen Modellen; sonst entfällt sie", () => {
  const nichts = { "umfang-1": [leer(G), leer(G, { aufwand: "niedrig" }), r(GE, { inhalt: "falsch" })] };
  expect(naechsterSchritt(nichts)).toMatchObject({ stufe: 2, modelle: [KURZ.qwen, KURZ.mistral, KURZ.llama] });
  const gut = { "umfang-1": [r(G), r(G, { aufwand: "niedrig", tokenAus: 1200 }), r(GE, { inhalt: "falsch" })] };
  const s = naechsterSchritt(gut);
  expect(s.fertig).toBe(true); // gpt-oss normal bestanden → weder Stufe 2 noch 3 (3 Aufrufe gesamt)
  expect(s.ergebnis).toMatchObject({ aufrufe: 3, korrektur: G });
  expect(s.warum).toMatch(/Stufe 3 entfällt/);
});

test("Sieger braucht „niedrig“ → Stufe 3 (logik-2 mit und ohne) prüft die Qualität; danach fertig", () => {
  const u = [leer(G), r(G, { aufwand: "niedrig", tokenAus: 700 }), r(GE, { tokenAus: 1500 })];
  const s = naechsterSchritt({ "umfang-1": u });
  expect(s).toMatchObject({ stufe: 3, aufgabe: "logik-2", modelle: [G, G + ":niedrig"] });
  const f = naechsterSchritt({ "umfang-1": u, "logik-2": [r(G), r(G, { aufwand: "niedrig", inhalt: "falsch" })] });
  expect(f.fertig).toBe(true);
  expect(f.ergebnis).toMatchObject({ korrektur: G + ":niedrig", ersatz: GE, niedrigQualitaet: "schlechter", aufrufe: 5, leer: 1 });
});

test("Kein Modell löst den großen Kontext → Empfehlung „Kontext verkleinern“, keine weiteren Aufrufe", () => {
  const alle = [leer(G), leer(G, { aufwand: "niedrig" }), r(GE, { inhalt: "falsch" }), r(KURZ.qwen, { format: false, inhalt: "keine" }), r(KURZ.mistral, { inhalt: "unklar" }), leer(KURZ.llama)];
  const s = naechsterSchritt({ "umfang-1": alle });
  expect(s.fertig).toBe(true);
  expect(s.warum).toMatch(/Kontext verkleinern/);
  expect(s.ergebnis.aufrufe).toBe(6);
});

test("Funktionsprüfung KI-Worker 1.7.0: angenommen, nicht unterstützt, Fehler – ehrlich unterschieden", () => {
  const a = auswerten({ "umfang-1": [r(G, { denken: 4800 }), r(G, { aufwand: "niedrig", aufwandGemeldet: "niedrig", denken: 600 })] });
  expect(a.worker).toMatchObject({ stand: "angenommen", text: expect.stringContaining("4800 → 600") });
  expect(auswerten({ "umfang-1": [r(G, { aufwand: "niedrig", aufwandGemeldet: "nicht_unterstuetzt" })] }).worker.stand).toBe("nicht unterstützt");
  expect(auswerten({ "umfang-1": [{ modell: G, aufwand: "niedrig", ok: false, fehler: "503" }] }).worker).toMatchObject({ stand: "Fehler" });
  expect(auswerten({ "umfang-1": [r(G, { aufwand: "niedrig" })] }).worker.stand).toBe("unklar");
  expect(auswerten({}).worker.stand).toBe("nicht geprüft");
  // bestanden heißt Format UND richtiger Inhalt, nie eine leere Antwort
  expect([bestanden(r(G)), bestanden(r(G, { inhalt: "unklar" })), bestanden(r(G, { leer: true })), bestanden(r(G, { ok: false }))]).toEqual([true, false, false, false]);
});
