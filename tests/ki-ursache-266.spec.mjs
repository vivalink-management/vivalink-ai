// 2.66 (Auftrag §6/§7): Fehlversuche nach Ursache einordnen (Modell / Werkzeug / fachlich) und daraus deduplizierte
// Verbesserungsaufträge ableiten – ohne wiederkehrende Aufgaben ohne Fortschritt. Nur Attrappen-Berichte; kein Bezug zu
// Übungslösungen (erfundene Dateien und Texte).
import { test, expect } from "@playwright/test";
import { ursacheArt, verbesserungsAuftraege } from "../scripts/ki-erfahrung.mjs";
import { antwortZerlegen, ENDE_ZEILE } from "../scripts/ki-antwort.mjs";

const nachpruefen = (t) => antwortZerlegen(t, { testPflicht: false }).ok;
// erfundene Antwort im ±-Format ohne Trennzeile (vor 2.66 abgelehnt, ab 2.66 eindeutig lesbar)
const PM = ["URSACHE: Vergleich falsch", "WAHRSCHEINLICHKEIT: 0.7", "<<<<<<< ERSETZEN js/beispiel.js", "-  return a;", "+  return b;", ">>>>>>> ENDE", ENDE_ZEILE].join("\n");
const KAPUTT = ["URSACHE: x", "<<<<<<< ERSETZEN js/beispiel.js", "  return a;", "  return b;", ">>>>>>> ENDE", ENDE_ZEILE].join("\n");

test("ursacheArt: Modell, Werkzeug, fachlich, Steuerung", () => {
  expect(ursacheArt({ ok: false, klasse: "modell", kategorie: "denkbudget" })).toBe("modell");
  expect(ursacheArt({ ok: false, klasse: "abgeschnitten" })).toBe("modell");
  expect(ursacheArt({ ok: false, klasse: "format" })).toBe("modell");
  expect(ursacheArt({ ok: false, klasse: "sicherheit" })).toBe("modell");
  expect(ursacheArt({ ok: false, kategorie: "nicht_ausfuehrbar" })).toBe("werkzeug");
  expect(ursacheArt({ ok: false, klasse: "fachlich", kategorie: "bestehende_funktion" })).toBe("fachlich");
  expect(ursacheArt({ ok: false, klasse: "testdatei", kategorie: "test_fehlerhaft" })).toBe("fachlich");
  expect(ursacheArt({ ok: false, klasse: "folgen", kategorie: "folgeaenderung_fehlt" })).toBe("fachlich");
  expect(ursacheArt({ ok: false, klasse: "modell", kategorie: "wiederholung_anfrage" })).toBe("steuerung");
  expect(ursacheArt({ ok: true })).toBeNull();
  // Formfehler, den das heutige Werkzeug liest → war ein Werkzeugfehler; unlesbarer bleibt Modellfehler
  expect(ursacheArt({ ok: false, klasse: "format" }, { nachpruefen, auszug: PM })).toBe("werkzeug");
  expect(ursacheArt({ ok: false, klasse: "format" }, { nachpruefen, auszug: KAPUTT })).toBe("modell");
});

test("verbesserungsAuftraege: Häufung ≥ 2, dedupliziert, bekannte offen nicht doppelt, erledigte ohne Wirkung gemeldet", () => {
  const b = (datum, versuche, diagnose = []) => ({ datum, versuche, diagnose });
  const berichte = [
    b("2026-12-31", [{ nr: 1, ok: false, klasse: "format", grund: "Block ohne Trennzeile" }, { nr: 2, ok: false, klasse: "format", grund: "Block ohne Trennzeile" }], [{ versuch: 1, auszug: PM }, { versuch: 2, auszug: PM }]),
    b("2026-12-31", [{ nr: 1, ok: false, klasse: "modell", kategorie: "denkbudget" }, { nr: 2, ok: false, klasse: "modell", kategorie: "denkbudget" }, { nr: 3, ok: false, klasse: "modell", kategorie: "wiederholung_anfrage" }]),
    b("2026-12-30", [{ nr: 1, ok: false, klasse: "fachlich", kategorie: "bestehende_funktion" }]),
    b("2026-12-29", [{ nr: 1, ok: false, klasse: "folgen", kategorie: "folgeaenderung_fehlt" }]),
    b("2027-01-05", [{ nr: 1, ok: false, klasse: "folgen", kategorie: "folgeaenderung_fehlt" }, { nr: 2, ok: false, klasse: "folgen", kategorie: "folgeaenderung_fehlt" }]),
  ];
  const R = verbesserungsAuftraege(berichte, { nachpruefen, bekannte: [{ schluessel: "fachlich:folgeaenderung_fehlt", erledigtAm: "2026-12-30" }] });
  expect(R.auftraege.map((a) => a.schluessel).sort()).toEqual(["modell:denkbudget", "werkzeug:format"]);
  expect(R.auftraege.find((a) => a.art === "werkzeug").massnahme).toMatch(/deterministisch/);
  expect(R.ohneWirkung.map((a) => [a.schluessel, a.danach])).toEqual([["fachlich:folgeaenderung_fehlt", 2]]);
  expect(R.zuSelten.map((a) => a.schluessel)).toEqual(["fachlich:bestehende_funktion"]);
  expect(R.anteil).toEqual({ werkzeug: 2, modell: 2, fachlich: 4 });
  // bereits offener Auftrag wird nicht doppelt erzeugt
  const R2 = verbesserungsAuftraege(berichte, { nachpruefen, bekannte: [{ schluessel: "modell:denkbudget" }] });
  expect(R2.auftraege.map((a) => a.schluessel)).toEqual(["werkzeug:format", "fachlich:folgeaenderung_fehlt"]); // ohne Erledigt-Vermerk: 3× → neuer Auftrag
  // ohne Nachprüfung (kein Auszug gespeichert) bleibt der Formfehler beim Modell – keine stille Umdeutung
  const R3 = verbesserungsAuftraege(berichte.slice(0, 1).map((x) => ({ ...x, diagnose: [] })), { nachpruefen });
  expect(R3.auftraege.map((a) => a.schluessel)).toEqual(["modell:format"]);
});
