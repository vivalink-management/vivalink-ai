// 2.65: Keine Wiederholung erfolgloser Ansätze im Korrekturkreislauf (scripts/ki-reparatur.mjs). Ein Vorschlag, der
// Zeichen für Zeichen (Leerraum vereinheitlicht) einem schon fachlich gescheiterten Versuch gleicht, kostet keinen
// weiteren Testlauf; die KI erhält den Grund und darf es mit dem dritten Aufruf anders versuchen. Ein Vorschlag mit
// gleicher Programmänderung, aber anderen Tests, ist KEINE Wiederholung (z. B. nach einem fehlerhaften eigenen Test).
// Zusätzlich: nach einer Zurückweisung wegen fehlender Folgeänderungen bleibt der dritte Aufruf erlaubt (Fehler in 2.64).
// KI-Attrappe, Zustand wie zwischen den Aufträgen; keine echten Server, kein Kontingent.
import { test, expect } from "@playwright/test";
import { vorschlagen, vorschlagFingerabdruck, GRENZEN } from "../scripts/ki-reparatur.mjs";
import { ENDE_ZEILE } from "../scripts/ki-antwort.mjs";

const root = process.cwd();
const neu = (datei, zeilen) => ["<<<<<<< NEUE_DATEI " + datei, ...zeilen, ">>>>>>> ENDE"].join("\n");
const antwort = (datei, titel) => ["URSACHE: x", "WAHRSCHEINLICHKEIT: 0.6", "", neu(datei, ['import { test, expect } from "@playwright/test";', 'test("' + titel + '", () => expect(1).toBe(1));']), ENDE_ZEILE].join("\n");
const st = (id) => ({ id, fehlerkennung: "err:sync.merge", komponente: "Synchronisierung" });
const fehl = (datei) => ({ ok: false, schritte: [["Tests", false, "1 failed"]], tests: [{ tests: [datei], ok: false, zahlen: "1 failed" }], ausgabe: "Expected 2, received 1" });

test("Fingerabdruck: Einrückung und Kopfzeilen egal, Inhalt entscheidet; ohne Änderungszeilen null", () => {
  const a = "--- a/js/x.js\n+++ b/js/x.js\n@@ -1 +1 @@\n-  return a;\n+  return b;\n";
  const b = "--- a/js/x.js\n+++ b/js/x.js\n@@ -7 +7 @@\n-return   a;\n+\treturn b;\n";
  expect(vorschlagFingerabdruck(a)).toBe(vorschlagFingerabdruck(b));
  expect(vorschlagFingerabdruck(a)).not.toBe(vorschlagFingerabdruck(a.replace("return b", "return c")));
  expect(vorschlagFingerabdruck("--- a/x\n+++ b/x\n")).toBeNull();
});

test("Identischer Vorschlag nach fachlichem Fehlschlag → Wiederholung ohne Testlauf, Grund an die KI, dritter Versuch anders → Test", async () => {
  const id = "wdh265-" + Date.now().toString(36);
  const datei = "tests/ki-probe-" + id + ".spec.mjs";
  const texte = [antwort(datei, "probe a"), antwort(datei, "probe a"), antwort(datei, "probe b")];
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: texte[Math.min(gesendet.length - 1, 2)], neurons: 100, abbruch: "stop" });
  let Z = await vorschlagen({ root, stoerung: st(id), ki });
  expect(Z.offen.nr).toBe(1);
  Z = await vorschlagen({ root, zustand: Z, test: fehl(datei), ki });
  expect(Z.versuche.map((v) => v.klasse)).toEqual(["fachlich", "wiederholung", undefined].slice(0, Z.versuche.length));
  expect(Z.versuche[1]).toMatchObject({ klasse: "wiederholung", grund: expect.stringMatching(/identisch mit Versuch 1 \(gescheitert: Tests/) });
  expect(Z.versuche[1].fp).toBe(Z.versuche[0].fp);
  // dritter Aufruf: anderer Vorschlag geht zum Test; der Hinweis zur Wiederholung stand in der Anfrage
  expect(gesendet.length).toBe(3);
  expect(JSON.stringify(gesendet[2])).toMatch(/Zeichen für Zeichen derselbe wie Versuch 1/);
  expect(Z.offen && Z.offen.nr).toBe(3);
  expect(Z.kiAufrufe).toBeLessThanOrEqual(GRENZEN.kiAufrufe);
});

test("Gleiche Programmänderung mit anderen Tests ist keine Wiederholung; ohne Fehlschlag nie Wiederholung", async () => {
  const id = "wdh265b-" + Date.now().toString(36);
  const datei = "tests/ki-probe-" + id + ".spec.mjs";
  let n = 0;
  const ki = async () => (n++, { ok: true, text: antwort(datei, "probe " + n), neurons: 100, abbruch: "stop" });
  let Z = await vorschlagen({ root, stoerung: st(id), ki });
  Z = await vorschlagen({ root, zustand: Z, test: fehl(datei), ki });
  expect(Z.versuche.map((v) => v.klasse)).toEqual(["fachlich"]);
  expect(Z.offen.nr).toBe(2);
  expect(n).toBe(2);
});
