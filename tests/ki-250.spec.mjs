// 2.50: allgemeine Verbesserungen des Korrekturablaufs nach dem Übungslauf vom 17.12.2026 (Lauf 50079453482: drei
// Antworten von llama-3.3 mit Formfehler „Block ohne Trennzeile“). Keine Lösungshinweise – nur Formbeispiel mit
// erfundener Datei, eine eng begrenzte Toleranz und eine Formerinnerung bei der Überarbeitung. Nur Node.
import { test, expect } from "@playwright/test";
import { antwortZerlegen, aenderungenZuDiff, FORMAT_TEXT, FORMAT_ERINNERUNG, ENDE_ZEILE, diagnose, diagnoseText } from "../scripts/ki-antwort.mjs";
import { kiAnfrage } from "../scripts/ki-analyse.mjs";

const RECHNER = ["function summe(a, b) {", "  return a - b;", "}", ""].join("\n");
const mini = (dateien) => ({ lesen: (p) => (p in dateien ? dateien[p] : null) });
const antwort = (trenn) => ["URSACHE: Minus statt Plus", "WAHRSCHEINLICHKEIT: 0.8", "RISIKO: gering", "BEGRUENDUNG: kurz", "", "<<<<<<< ERSETZEN js/rechner.js", "  return a - b;", trenn, "  return a + b;", ">>>>>>> ENDE", "", "<<<<<<< NEUE_DATEI tests/ki-summe.spec.mjs", 'import { test, expect } from "@playwright/test";', 'test("summe addiert", () => expect(1).toBe(1));', ">>>>>>> ENDE", "", ENDE_ZEILE].join("\n");

test("2.50 Trennzeile: 5–12 „=“ werden toleriert und vermerkt, Inhalt identisch zur exakten Form; zu kurz bleibt Fehler", () => {
  const exakt = antwortZerlegen(antwort("======="));
  expect(exakt.ok, exakt.fehler.join()).toBe(true);
  for (const t of ["=====", "========", " ============ "]) {
    const z = antwortZerlegen(antwort(t));
    expect(z.ok, t + ": " + z.fehler.join()).toBe(true);
    expect(z.toleranzen).toContain("Trennzeile mit abweichender Zahl „=“");
    expect(z.aenderungen).toEqual(exakt.aenderungen);
  }
  for (const t of ["===", "==== ====", "=======x", "-------"]) {
    const z = antwortZerlegen(antwort(t));
    expect(z.ok, t).toBe(false);
    expect(z.klasse).toBe("format");
  }
  // die strenge Diff-Prüfung danach ist unverändert
  const d = aenderungenZuDiff(mini({ "js/rechner.js": RECHNER }), antwortZerlegen(antwort("=====")).aenderungen, { erlaubteDateien: ["js/rechner.js"], lesen: (p) => (p === "js/rechner.js" ? RECHNER : null) });
  expect(d.ok, (d.fehler || []).join()).toBe(true);
});

test("2.50 Formbeispiel nur mit erfundener Datei; Formerinnerung nur bei Format-/Abbruchfehlern in der Überarbeitung", () => {
  expect(FORMAT_TEXT).toContain("<<<<<<< ERSETZEN js/beispiel.js");
  expect(FORMAT_TEXT).toMatch(/erfundene Datei, hat nichts mit der Aufgabe zu tun/);
  const st = { fehlerkennung: "err:test", komponente: "Test", version: "2.50.0", titel: "Test", beschreibung: "", erwartet: "", tatsaechlich: "" };
  const aus = { teile: [{ datei: "js/rechner.js", von: 1, bis: 3, text: RECHNER }] };
  const kand = [{ datei: "js/rechner.js", gruende: ["Test"] }];
  const ohne = kiAnfrage(st, kand, aus, [], null);
  const fmt = kiAnfrage(st, kand, aus, [], { klasse: "format", grund: "Block ohne Trennzeile", ausgabe: "x" });
  const fach = kiAnfrage(st, kand, aus, [], { klasse: "fachlich", grund: "Test rot", ausgabe: "x" });
  const text = (m) => JSON.stringify(m);
  expect(text(fmt)).toContain(FORMAT_ERINNERUNG.slice(0, 40));
  expect(text(ohne)).not.toContain(FORMAT_ERINNERUNG.slice(0, 40));
  expect(text(fach)).not.toContain(FORMAT_ERINNERUNG.slice(0, 40));
  // keine Lösungshinweise: die Erinnerung nennt weder Datei noch Inhalt der Aufgabe
  expect(FORMAT_ERINNERUNG).not.toMatch(/rechner|finance|summe|return/i);
});

test("2.50 Diagnose im Protokoll: ohne Auszug außerhalb von Übungen; Auszug nur geschwärzt bei Übung", () => {
  const roh = antwort("-------") + "\nKontakt: test" + "@" + "beispiel.de";
  const z = antwortZerlegen(roh);
  const ohne = diagnose({ text: roh, zerlegung: z, ki: { modell: "m" }, versuch: 1, auszugErlaubt: false, schwaerzen: (t) => ({ text: t, geschwaerzt: 0 }) });
  expect(ohne.auszug).toBeNull();
  expect(diagnoseText(ohne)).toMatch(/Klasse: format/);
  const mit = diagnose({ text: roh, zerlegung: z, ki: { modell: "m" }, versuch: 1, auszugErlaubt: true, schwaerzen: (t) => ({ text: t.replace(/\S+@\S+/g, "[E-Mail]"), geschwaerzt: 1 }) });
  expect(mit.auszug).toContain("[E-Mail]");
  expect(mit.auszug).not.toMatch(/@beispiel/);
});
