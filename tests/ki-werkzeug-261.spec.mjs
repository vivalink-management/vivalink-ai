// 2.61: Korrekturwerkzeuge nach den Blindtests vom 28.–30.12.2026 (docs/BLINDTESTS-260.md). Geprüft werden jeweils der
// verbesserte Fall UND die Grenzen: Mehrdeutigkeit, widersprüchliche Blöcke, Herkunft/Manipulation, Fehlalarme.
// Ersatztexte sind absichtlich bedeutungslos – keine Lösung einer Übung. Nur Node.
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { aenderungenZuDiff, herkunftPruefen, antwortZerlegen, ENDE_ZEILE, EINRUECKUNG_EINZEL_MIN } from "../scripts/ki-antwort.mjs";
import { komponentenKarte, analysieren, kiAnfrage } from "../scripts/ki-analyse.mjs";
import { testUmfangText, testUmfangPruefen, testFehlerDeuten, nurCode, bereicheTrennen } from "../scripts/ki-testumfang.mjs";
import { codeBezuege, diagnoseEintragen, diagnoseErgebnis, abweichungPruefen, diagnoseBuch } from "../scripts/ki-diagnosebuch.mjs";
import { vorschlagen, GRENZEN, programmTeil } from "../scripts/ki-reparatur.mjs";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const K = komponentenKarte(root);
const DATEI = [
  "function rechne(a, b) {",
  "  const summe = berechneZwischensumme(a, b) + korrekturWert(a);",
  "  if (summe > 0) return summe;",
  "  return 0;",
  "}",
  "function zweite(a) {",
  "  if (a) {",
  "    return 1;",
  "  }",
  "  return 2;",
  "}",
  "function dritte(a) {",
  "  if (a) {",
  "    return 1;",
  "  }",
  "  return 3;",
  "}",
  "",
].join("\n");
const lesen = (p) => (p === "js/probe.js" ? DATEI : null);
const anw = (bloecke) => aenderungenZuDiff(root, bloecke.map((b) => ({ art: "ersetzen", datei: "js/probe.js", ...b })), { erlaubteDateien: ["js/probe.js"], lesen });

/* ---------- 1. Einrückung ---------- */
test("Einrückung: eine markante Zeile mit falscher Einrückung (wie fehler-9) wird angenommen, Ersatz mitverschoben", () => {
  const z = "  const summe = berechneZwischensumme(a, b) + korrekturWert(a);";
  expect(z.trim().length).toBeGreaterThanOrEqual(EINRUECKUNG_EINZEL_MIN);
  const d = anw([{ suchen: ["      " + z.trim()], ersetzen: ["      " + z.trim() + " // x"] }]);
  expect(d.ok, JSON.stringify(d.fehler)).toBe(true);
  expect(d.toleranzen.join(" ")).toMatch(/Einrückung des Suchtexts einheitlich um -4 Leerzeichen/);
  expect(d.diff).toContain("+" + z + " // x");
});

test("Einrückung – Grenzen: kurze Einzelzeile, mehrdeutige Zeile, uneinheitliche Verschiebung, Tabulator → abgelehnt", () => {
  // kurz (unter der Mindestlänge) – bleibt wie in 2.57 abgelehnt
  expect(anw([{ suchen: ["      return 3;"], ersetzen: ["x"] }]).ok).toBe(false);
  // markant, aber zweimal vorhanden (in zweite und dritte) – wird als Block geprüft und ist mehrdeutig
  const zwei = anw([{ suchen: ["      if (a) {", "        return 1;", "      }"], ersetzen: ["x"] }]);
  expect(zwei.ok).toBe(false);
  expect(zwei.fehler.join(" ")).toMatch(/nicht eindeutig/);
  // uneinheitliche Verschiebung → abgelehnt mit konkreter Rückmeldung (Zeile, Einrückung)
  const un = anw([{ suchen: ["   function zweite(a) {", "      if (a) {", "  return 1;"], ersetzen: ["x"] }]);
  expect(un.ok).toBe(false);
  expect(un.fehler.join(" ")).toMatch(/Inhalt ab Zeile 6 gleich, aber Einrückung abweichend/);
  // Tabulator
  expect(anw([{ suchen: ["\tconst summe = berechneZwischensumme(a, b) + korrekturWert(a);"], ersetzen: ["x"] }]).ok).toBe(false);
  // anderer Inhalt
  expect(anw([{ suchen: ["      const summe = berechneZwischensumme(b, a) + korrekturWert(a);"], ersetzen: ["x"] }]).ok).toBe(false);
});

/* ---------- 2. Doppelte und widersprüchliche Blöcke ---------- */
test("Doppelte Blöcke (wie fehler-10): identische Blöcke werden zusammengefasst; widersprüchliche bleiben abgelehnt", () => {
  const b = { suchen: ["  if (summe > 0) return summe;"], ersetzen: ["  if (summe > 1) return summe;"] };
  const d = anw([b, { ...b }, { ...b }]);
  expect(d.ok, JSON.stringify(d.fehler)).toBe(true);
  expect(d.toleranzen.join(" ")).toMatch(/2 identische\(r\) doppelte\(r\) Änderungsblock/);
  expect(d.diff.split("\n").filter((z) => /^\+(?!\+\+)/.test(z))).toEqual(["+  if (summe > 1) return summe;"]);
  // gleicher Suchtext, anderer Ersatz → widersprüchlich
  const w = anw([b, { suchen: b.suchen, ersetzen: ["  if (summe > 2) return summe;"] }]);
  expect(w).toMatchObject({ ok: false, klasse: "format" });
  expect(w.fehler.join(" ")).toMatch(/widersprüchliche Änderungsblöcke für dieselbe Stelle/);
  // überlappende, verschiedene Bereiche → weiterhin abgelehnt
  const u = anw([{ suchen: ["  if (summe > 0) return summe;", "  return 0;"], ersetzen: ["y"] }, { suchen: ["  return 0;", "}", "function zweite(a) {"], ersetzen: ["z"] }]);
  expect(u.ok).toBe(false);
  expect(u.fehler.join(" ")).toMatch(/überlappen/);
});

/* ---------- 3. Herkunft bei Teilzeilen ---------- */
test("Herkunft (wie fehler-10): Suchtext als Teil einer langen Zeile → zusammengesetzte Zeile gilt als belegt", () => {
  const text = ["URSACHE: x", "<<<<<<< ERSETZEN js/probe.js", "korrekturWert(a);", "=======", "korrekturWert(b);", ">>>>>>> ENDE", ENDE_ZEILE].join("\n");
  const d = anw([{ suchen: ["korrekturWert(a);"], ersetzen: ["korrekturWert(b);"] }]);
  expect(d.ok, JSON.stringify(d.fehler)).toBe(true);
  expect(d.diff).toContain("+  const summe = berechneZwischensumme(a, b) + korrekturWert(b);");
  // bis 2.60: Herkunftsprüfung ohne Teilzeilen → abgelehnt (genau der Fehler aus fehler-10)
  expect(herkunftPruefen(d.diff, text).ok).toBe(false);
  // ab 2.61: mit den vom Werkzeug bestimmten Teilzeilen → angenommen
  expect(herkunftPruefen(d.diff, text, d.herkunftTeilzeilen)).toEqual({ ok: true, fremd: [] });
});

test("Herkunft – Manipulation: vom Werkzeug ergänzter Inhalt, zu kurze Fragmente und untergeschobene Teilzeilen werden abgelehnt", () => {
  const text = ["<<<<<<< ERSETZEN js/probe.js", "korrekturWert(a);", "=======", "korrekturWert(b);", ">>>>>>> ENDE"].join("\n");
  const d = anw([{ suchen: ["korrekturWert(a);"], ersetzen: ["korrekturWert(b);"] }]);
  // zusätzliche Zeile im Diff, die weder in der Antwort noch in einer Teilzeile steht
  const manipuliert = d.diff.replace("+  const summe", "+  fetch(\"https://example.invalid\");\n+  const summe");
  const h = herkunftPruefen(manipuliert, text, d.herkunftTeilzeilen);
  expect(h.ok).toBe(false);
  expect(h.fremd.join(" ")).toContain("example.invalid");
  // Teilzeilen sind nur Zeichenketten aus dem Werkzeug; Nicht-Zeichenketten werden ignoriert
  expect(herkunftPruefen(manipuliert, text, [{ toString: () => "x" }, 42]).ok).toBe(false);
  // sehr kurzes Fragment (unter 8 Zeichen) erzeugt keine belegte Teilzeile
  const k = anw([{ suchen: ["> 0)"], ersetzen: ["> 1)"] }]);
  expect(k.ok).toBe(true);
  expect(k.herkunftTeilzeilen).toEqual([]);
  expect(herkunftPruefen(k.diff, "> 0)\n> 1)", k.herkunftTeilzeilen).ok).toBe(false);
});

/* ---------- 4. Sichtbarkeit in KI-Tests ---------- */
const FEHLER12_ART = [
  'import { test, expect } from "@playwright/test";',
  "",
  'test("Befund zeigt Hinweis", () => {',
  "  const l = ciLage({ runs: [lauf(1, \"failure\", 30, \"a1\")], details: { 1: det([a(\"Fehler\")]) } }, NOW);",
  "  expect(ciBefund(l)).not.toBeNull();",
  "});",
].join("\n");

test("Sichtbarkeit (wie fehler-12): App-Funktionen im Node-Teil und Hilfen anderer Testdateien werden mit Fundort gemeldet", () => {
  const F = testUmfangText(root, K, "tests/ki-neu.spec.mjs", FEHLER12_ART);
  const n = Object.fromEntries(F.map((f) => [f.name, f.text]));
  expect(n.ciLage).toMatch(/App-Funktion aus js\/ci\.js .*nur innerhalb page\.evaluate/);
  expect(n.ciBefund).toMatch(/App-Funktion/);
  expect(n.lauf).toMatch(/nur als lokale Hilfe in tests\/.*ci-einordnung-260.*in der eigenen Datei definieren/);
  expect(n.NOW).toMatch(/nur als lokale Hilfe in tests\//);
  expect(F.length).toBeLessThanOrEqual(6);
  // als Diff (neue Datei) ebenso
  const diff = "--- /dev/null\n+++ b/tests/ki-neu.spec.mjs\n@@ -0,0 +1,6 @@\n" + FEHLER12_ART.split("\n").map((z) => "+" + z).join("\n") + "\n";
  expect(testUmfangPruefen(root, K, diff).ok).toBe(false);
});

test("Sichtbarkeit: korrekt aufgebauter Test (Hilfen lokal, App nur im Browser, Werte als Argument) → keine Befunde", () => {
  const ok = [
    'import { test, expect } from "@playwright/test";',
    'import { open } from "./helpers.mjs";',
    'const NOW = Date.parse("2026-01-01T00:00:00Z");',
    "const lauf = (id) => ({ id, conclusion: \"failure\" });",
    'test("probe", async ({ page }) => {',
    "  await open(page);",
    "  const r = await page.evaluate(([x, t]) => ciLage({ runs: [x], details: {} }, t), [lauf(1), NOW]);",
    "  expect(r).toBeTruthy();",
    "});",
  ].join("\n");
  expect(testUmfangText(root, K, "tests/ki-neu.spec.mjs", ok)).toEqual([]);
  // Node-Konstante im Browser ohne Übergabe → gemeldet
  const falsch = ok.replace("page.evaluate(([x, t]) => ciLage({ runs: [x], details: {} }, t), [lauf(1), NOW])", "page.evaluate(() => ciLage({ runs: [] }, NOW))");
  const F = testUmfangText(root, K, "tests/ki-neu.spec.mjs", falsch);
  expect(F.map((f) => f.name)).toEqual(["NOW"]);
  expect(F[0].text).toMatch(/im Browser \(page\.evaluate\) aber nicht sichtbar – als Argument übergeben/);
  // Server-Export ohne Import → Importhinweis mit Pfad
  const srv = ['import { test, expect } from "@playwright/test";', 'test("s", () => expect(claudeGrund("x")).toBe("sonstiges"));'].join("\n");
  expect(testUmfangText(root, K, "tests/ki-neu.spec.mjs", srv)[0].text).toMatch(/Export von server\/agent-messung\.mjs \(import \{ claudeGrund \}/);
});

test("Sichtbarkeit: kein Fehlalarm bei allen vorhandenen Testdateien; Zeichenketten und reguläre Ausdrücke zählen nicht", () => {
  const dateien = readdirSync(root + "/tests").filter((f) => f.endsWith(".spec.mjs"));
  expect(dateien.length).toBeGreaterThan(150);
  const befunde = [];
  for (const f of dateien) for (const x of testUmfangText(root, K, "tests/" + f, readFileSync(root + "/tests/" + f, "utf8"))) befunde.push(f + ": " + x.name);
  expect(befunde).toEqual([]);
  expect(nurCode('const a = /TOKEN/g.test("NOW()"); // ciLage()')).not.toMatch(/TOKEN|NOW|ciLage/);
  const t = bereicheTrennen(nurCode("await page.evaluate((x) => f(x), wert);"));
  expect(t.browser).toEqual(["(x) => f(x)"]);
  expect(t.node).toContain("wert");
  // new Function(text): der Text entsteht im Node-Teil
  expect(bereicheTrennen(nurCode("await page.evaluate(new Function(put(1)));")).browser).toEqual([]);
});

test("Testfehler deuten: ReferenceError/Import/Syntax/TypeError = technisch (Test fehlerhaft); Erwartungsabweichung nicht", () => {
  expect(testFehlerDeuten("ReferenceError: lauf is not defined\n at tests/ki-neu.spec.mjs:4", ["tests/ki-neu.spec.mjs"])).toMatchObject({ technisch: true, imTest: true, ref: ["lauf"] });
  expect(testFehlerDeuten("SyntaxError: Unexpected token")).toMatchObject({ technisch: true, syntax: true });
  expect(testFehlerDeuten("Error: expect(received).toBe(expected)\nExpected: 1\nReceived: 2")).toMatchObject({ technisch: false, ref: [] });
});

/* ---------- 5. Diagnosebuch ---------- */
test("Diagnosebuch (wie fehler-7): Abweichung von einer nicht widerlegten Diagnose ohne Beleg wird erkannt; mit Beleg zulässig", () => {
  expect(codeBezuege("Das Feld text wird nur gesetzt, wenn body.length größer als title.length ist (js/insights.js)")).toEqual(["body.length", "title.length"]);
  expect(codeBezuege("Die Bedingung `gruen > 0` in ciLage")).toEqual(["gruen > 0", "ciLage"]);
  const Z = {};
  diagnoseEintragen(Z, { stufe: "analyse", datei: "js/probe.js", funktion: "rechne", ursache: "Bedingung summe.wert falsch, nutzt korrekturWert" });
  // andere Stelle derselben Funktion ohne einen der Codebezüge → Abweichung
  const a1 = abweichungPruefen(Z, { funktionen: ["rechne"], aenderung: "-  return 0;\n+  return 1;", vergleich: "" });
  expect(a1).toMatchObject({ abweichung: true, begruendet: false });
  expect(a1.text).toMatch(/nicht widerlegt.*VERGLEICH/);
  // dieselbe Stelle (Codebezug korrekturWert in der Änderung) → keine Abweichung
  expect(abweichungPruefen(Z, { funktionen: ["rechne"], aenderung: "+  const summe = korrekturWert(b);" }).abweichung).toBe(false);
  // andere Funktion → Abweichung; eine bloße Behauptung genügt nicht, ein Beleg (Zeile/Code) schon
  expect(abweichungPruefen(Z, { funktionen: ["zweite"], aenderung: "+x", vergleich: "Die Erstdiagnose ist meiner Meinung nach einfach falsch." }).begruendet).toBe(false);
  expect(abweichungPruefen(Z, { funktionen: ["zweite"], aenderung: "+x", vergleich: "Zeile 2 berechnet korrekturWert(a) richtig; der Fehler entsteht erst in zweite()." }).begruendet).toBe(true);
  // nach fachlichem Scheitern ist die Hypothese widerlegt und bindet nicht mehr
  diagnoseEintragen(Z, { stufe: "versuch 1", funktion: "rechne", ursache: "korrekturWert falsch" });
  diagnoseErgebnis(Z, "gescheitert: Fachliche Ergebnisprüfung", { widerlegt: true });
  expect(abweichungPruefen(Z, { funktionen: ["zweite"], aenderung: "+x" }).abweichung).toBe(false);
  expect(diagnoseBuch(Z).map((d) => d.ergebnis)).toEqual([expect.stringMatching(/^widerlegt/), expect.stringMatching(/^widerlegt/)]);
});

test("Diagnosebuch: ein fehlerhafter eigener Test widerlegt eine Diagnose nicht", () => {
  const Z = {};
  diagnoseEintragen(Z, { stufe: "versuch 1", funktion: "rechne", ursache: "korrekturWert falsch" });
  diagnoseErgebnis(Z, "eigener Test fehlerhaft: Gegentest", { widerlegt: false });
  expect(abweichungPruefen(Z, { funktionen: ["zweite"], aenderung: "+x" }).abweichung).toBe(true);
});

/* ---------- 6. Ablauf mit Attrappe der KI (keine echten KI-Aufrufe) ---------- */
const U = JSON.parse(readFileSync(root + "/scripts/ki-uebung/fehler-1.json", "utf8"));
const KOPF = ["URSACHE: Reihenfolge falsch", "WAHRSCHEINLICHKEIT: 0.7", "RISIKO: gering", "BEGRUENDUNG: kurz", "TESTS:"];

test("Ablauf: kaputter eigener Test wird vor jedem Testlauf erkannt; zweite Anfrage nennt Fundort und Regeln", async () => {
  const a0 = analysieren(root, { id: "w-1", ...U });
  const ziel = a0.kandidaten[0].datei;
  const zeile = K.inhalt[ziel].split("\n").find((z) => /^function \w+\(/.test(z));
  const kaputt = ["<<<<<<< NEUE_DATEI tests/ki-w.spec.mjs", ...FEHLER12_ART.split("\n"), ">>>>>>> ENDE"];
  const antworten = [[...KOPF, "<<<<<<< ERSETZEN " + ziel, zeile, "=======", zeile + " // x", ">>>>>>> ENDE", ...kaputt, ENDE_ZEILE].join("\n"), "kein Format", "kein Format"];
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: antworten[gesendet.length - 1], neurons: 5, abbruch: "stop" });
  const Z = await vorschlagen({ root, stoerung: { id: "werkzeug-1", ...U }, ki });
  expect(Z.versuche[0].klasse).toBe("testdatei");
  expect(Z.versuche[0].grund).toMatch(/ciLage.*App-Funktion/);
  const zweite = JSON.stringify(gesendet[1]);
  expect(zweite).toContain("nur als lokale Hilfe in tests/");
  expect(zweite).toContain("Jede Testdatei ist eigenständig");
  expect(gesendet.length).toBeLessThanOrEqual(GRENZEN.kiAufrufe);
});

test("Ablauf gezielt: Korrektur wechselt ohne Beleg die Stelle → kein Testauftrag, Diagnosebuch in der nächsten Anfrage", async () => {
  const datei = K.ort.orderTasks;
  const L = K.inhalt[datei].split("\n");
  const kopf = L.find((z) => /^function orderTasks\(/.test(z));
  const andere = L.find((z) => /^function \w+\(/.test(z) && z !== kopf);
  const TEST = ["<<<<<<< NEUE_DATEI tests/ki-w2.spec.mjs", 'import { test, expect } from "@playwright/test";', 'test("probe w2", () => expect(1).toBe(1));', ">>>>>>> ENDE"];
  const antworten = [
    ["URSACHE: Die Sortierung nutzt prioWert.rang statt der Frist", "WAHRSCHEINLICHKEIT: 0.6", "DATEI: " + datei, "FUNKTION: orderTasks", "SUCHE: orderTasks", "BEGRUENDUNG: kurz", ENDE_ZEILE].join("\n"),
    [...KOPF, "<<<<<<< ERSETZEN " + datei, andere, "=======", andere + " // y", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n"),
    "kein Format",
  ];
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: antworten[gesendet.length - 1], neurons: 5, abbruch: "stop" });
  const Z = await vorschlagen({ root, stoerung: { id: "werkzeug-2", ...U }, ki, verfahren: "gezielt" });
  expect(Z.diagnosen[0]).toMatchObject({ stufe: "analyse", funktion: "orderTasks", bezuege: ["prioWert.rang"] });
  expect(Z.versuche[0]).toMatchObject({ klasse: "abweichung", kategorie: "diagnose_ohne_beleg" });
  expect(Z.offen).toBeFalsy();
  const dritte = JSON.stringify(gesendet[2]);
  expect(dritte).toContain("Diagnosebuch");
  expect(dritte).toContain("verworfen ohne Beleg");
  expect(gesendet.length).toBeLessThanOrEqual(GRENZEN.kiAufrufe);
});

test("Rückmeldung: Programmteil eines Vorschlags ohne Tests; nach Testfehler wird er wieder mitgegeben", () => {
  const diff = "--- a/js/x.js\n+++ b/js/x.js\n@@ -1 +1 @@\n-a\n+b\n--- /dev/null\n+++ b/tests/t.spec.mjs\n@@ -0,0 +1 @@\n+test\n";
  expect(programmTeil(diff)).toBe("+++ b/js/x.js\n@@ -1 +1 @@\n-a\n+b");
  const a = analysieren(root, { id: "w-3", ...U });
  const m = kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests, { klasse: "testdatei", grund: "Test", testFehler: true }, a.muster, { programmAenderung: programmTeil(diff) });
  expect(JSON.stringify(m)).toContain("von deinem fehlerhaften Test nicht beurteilt");
  expect(JSON.stringify(kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests, null, a.muster))).not.toContain("Diagnosebuch");
});

test("VERGLEICH wird als optionale Angabe gelesen", () => {
  const z = antwortZerlegen([...KOPF, "VERGLEICH: Zeile 3 zeigt `x.y`", "<<<<<<< NEUE_DATEI tests/a.spec.mjs", "x", ">>>>>>> ENDE", ENDE_ZEILE].join("\n"));
  expect(z.meta.vergleich).toBe("Zeile 3 zeigt `x.y`");
});
