// ab 2.62: Selbstprüfung eines KI-Vorschlags vor jedem Testlauf (feste Regeln, keine KI) und Auswahl der betroffenen
// Tests (Aufrufer der geänderten Funktionen). Geprüft an absichtlich mangelhaften Vorschlägen in einem leeren
// Arbeitsverzeichnis; Abnahmetests werden nie als betroffene Tests gewählt. Kein KI-Aufruf.
import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { selbstpruefung, betroffeneTests, geaenderteFunktionen, SP_MAX_ZEILEN } from "../scripts/ki-selbstpruefung.mjs";
import { anwendenIn } from "../scripts/ki-korrektur.mjs";

const JS = ["/* Testmodul */", "function rechneSumme(a, b) {", "  const x = a + b;", "  return x;", "}", "const formatBetrag = (n) => n.toFixed(2);", "function helferZwei() {", "  return 2;", "}", ""].join("\n");
const diff = (datei, kopf, zeilen) => `diff --git a/${datei} b/${datei}\n--- a/${datei}\n+++ b/${datei}\n${kopf}\n${zeilen.join("\n")}\n`;
const sumDiff = (neu) => diff("js/rechnen.js", "@@ -2,4 +2,4 @@", [" function rechneSumme(a, b) {", "-  const x = a + b;", "+" + neu, "   return x;", " }"]);
let dir;
test.beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ki-sp262-"));
  mkdirSync(join(dir, "js"));
  mkdirSync(join(dir, "tests"));
  writeFileSync(join(dir, "js/rechnen.js"), JS);
  writeFileSync(join(dir, "tests/rechnen.spec.mjs"), "test('a', () => { expect(rechneSumme(1, 2)).toBe(3); expect(rechneSumme(0, 0)).toBe(0); });\n");
  writeFileSync(join(dir, "tests/anzeige.spec.mjs"), "test('b', () => { expect(rechneSumme(2, 2)).toBe(4); });\n");
  writeFileSync(join(dir, "tests/uebung.spec.mjs"), "test('c', () => { expect(rechneSumme(5, 5)).toBe(10); });\n"); // Abnahmetest der Übung
  writeFileSync(join(dir, "tests/ki-abnahme-verbesserung-9.spec.mjs"), "test('d', () => { expect(rechneSumme(1, 1)).toBe(2); });\n");
  writeFileSync(join(dir, "tests/fremd.spec.mjs"), "test('e', () => { expect(helferZwei()).toBe(2); });\n");
  const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  g("init", "-q");
  g("-c", "user.email=t@t", "-c", "user.name=t", "add", ".");
  g("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "basis");
});
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("2.62 Selbstprüfung: eindeutige Mängel blockieren, Hinweise blockieren nicht, sauberer Vorschlag ok", () => {
  expect(selbstpruefung(sumDiff("  const x = Number(a) + Number(b);")).ok).toBe(true);
  const dbg = selbstpruefung(sumDiff("  const x = a + b; console.log(x);"));
  expect(dbg.ok).toBe(false);
  expect(dbg.block[0]).toMatch(/Debug-Ausgabe/);
  expect(selbstpruefung(sumDiff("  debugger;")).block[0]).toMatch(/debugger/);
  expect(selbstpruefung(sumDiff("  // ... Rest unverändert")).block[0]).toMatch(/Auslassung/);
  const t = (zeilen) => selbstpruefung(diff("tests/rechnen.spec.mjs", "@@ -1,1 +1,1 @@", zeilen));
  expect(t(["-test('a', () => { expect(rechneSumme(1, 2)).toBe(3); expect(rechneSumme(0, 0)).toBe(0); });", "+test.only('a', () => { expect(rechneSumme(1, 2)).toBe(3); expect(rechneSumme(0, 0)).toBe(0); });"]).block.join()).toMatch(/\.only/);
  expect(t(["-test('a', () => { expect(rechneSumme(1, 2)).toBe(3); expect(rechneSumme(0, 0)).toBe(0); });", "+test.skip('a', () => { expect(rechneSumme(1, 2)).toBe(3); expect(rechneSumme(0, 0)).toBe(0); });"]).block.join()).toMatch(/übersprungen/);
  const weg = t(["-test('a', () => { expect(rechneSumme(1, 2)).toBe(3); expect(rechneSumme(0, 0)).toBe(0); });", "+test('a', () => { expect(rechneSumme(1, 2)).toBe(3); });"]);
  expect(weg.block.join()).toMatch(/Prüfungen \(expect\) entfernt/);
  // Hinweise: TODO, außerhalb der Diagnose, großer Umfang – blockieren nicht
  const h = selbstpruefung(sumDiff("  const x = a + b; // TODO prüfen"), { diagnose: ["js/anders.js"], maxZeilen: 1 });
  expect(h.ok).toBe(true);
  expect(h.hinweise.join(" | ")).toMatch(/TODO.*\| .*außerhalb der diagnostizierten Dateien.*\| großer Umfang/);
  expect(SP_MAX_ZEILEN).toBe(160);
});

test("2.62 Betroffene Tests: Aufrufer der geänderten Funktion, ohne Abnahmetests und ohne bereits gewählte", () => {
  expect(geaenderteFunktionen(dir, sumDiff("  const x = Number(a) + Number(b);"))).toEqual(["rechneSumme"]);
  const b = betroffeneTests(dir, sumDiff("  const x = Number(a) + Number(b);"), { ausschliessen: ["tests/uebung.spec.mjs"] });
  expect(b.tests).toEqual(["tests/rechnen.spec.mjs", "tests/anzeige.spec.mjs"]); // meiste Treffer zuerst; Abnahme und ki-abnahme-* nie
  expect(betroffeneTests(dir, sumDiff("  const x = Number(a) + Number(b);"), { vorhanden: ["tests/rechnen.spec.mjs", "tests/anzeige.spec.mjs", "tests/uebung.spec.mjs"] }).tests).toEqual([]);
  // Änderung in einer anderen Funktion trifft nur deren Aufrufer
  const d2 = diff("js/rechnen.js", "@@ -7,3 +7,3 @@", [" function helferZwei() {", "-  return 2;", "+  return 1 + 1;", " }"]);
  expect(betroffeneTests(dir, d2).tests).toEqual(["tests/fremd.spec.mjs"]);
  // neue Datei: keine bestehenden Aufrufer
  expect(betroffeneTests(dir, "diff --git a/js/neu.js b/js/neu.js\nnew file mode 100644\n--- /dev/null\n+++ b/js/neu.js\n@@ -0,0 +1,1 @@\n+function rechneSumme() {}\n").tests).toEqual([]);
});

test("2.62 Mangelhafter Vorschlag: Abbruch vor jedem Testlauf, Rückmeldung nennt nur den eigenen Mangel, Stand unverändert", () => {
  const neuerTest = diff("tests/rechnen.spec.mjs", "@@ -1,1 +1,2 @@", [" test('a', () => { expect(rechneSumme(1, 2)).toBe(3); expect(rechneSumme(0, 0)).toBe(0); });", "+test('ki-regression Summe aus Text', () => { expect(rechneSumme('1', '2')).toBe(3); });"]);
  const r = anwendenIn(dir, sumDiff("  const x = a + b; console.log('x', x);") + neuerTest, ["tests/rechnen.spec.mjs"], { regression: [{ datei: "tests/rechnen.spec.mjs", titel: "a" }], abnahme: [{ datei: "tests/uebung.spec.mjs", titel: "c" }], betroffene: true });
  expect(r.ok).toBe(false);
  const s = r.schritte.find((x) => x[0] === "Selbstprüfung des Vorschlags");
  expect(s[1]).toBe(false);
  expect(s[2]).toMatch(/Debug-Ausgabe/);
  expect(r.tests).toEqual([]); // nichts ausgeführt
  expect(r.schritte.some((x) => /^Tests |Gegentest|Abnahmetest|Betroffene Tests/.test(x[0]))).toBe(false);
  expect(r.ausgabe).toMatch(/^Selbstprüfung: /);
  expect(r.ausgabe).not.toMatch(/uebung|Abnahme/);
  expect(execFileSync("git", ["status", "--porcelain"], { cwd: dir }).toString()).toBe("");
});
