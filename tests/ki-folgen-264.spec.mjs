// 2.64: Folgeänderungen über Dateigrenzen (scripts/ki-folgen.mjs). Kein KI-Aufruf; geprüft an Vorschlägen in einem
// künstlichen Arbeitsverzeichnis. Testdateien werden nie durchsucht.
import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { folgeaenderungen, definitionsAenderungen, pflichtParameter, argumente, definition } from "../scripts/ki-folgen.mjs";
import { anwendenIn } from "../scripts/ki-korrektur.mjs";

const A = ["/* Daten */", "function ladeDaten(quelle) {", "  return quelle || [];", "}", "const zaehleEintraege = (liste, art = 'alle') => liste.length;", ""].join("\n");
const B = ["/* Anzeige */", "function zeigeListe() {", "  const d = ladeDaten(S.quelle);", "  // ladeDaten(alt) – nur Kommentar", "  return zaehleEintraege(d);", "}", "function zweite() {", "  return ladeDaten(null).concat(ladeDaten([]));", "}", ""].join("\n");
const diff = (datei, kopf, zeilen) => `diff --git a/${datei} b/${datei}\n--- a/${datei}\n+++ b/${datei}\n${kopf}\n${zeilen.join("\n")}\n`;
let dir;
test.beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ki-folgen-"));
  for (const d of ["js", "server", "tests"]) mkdirSync(join(dir, d));
  writeFileSync(join(dir, "js/daten.js"), A);
  writeFileSync(join(dir, "js/anzeige.js"), B);
  writeFileSync(join(dir, "server/agent.mjs"), "export function nutze() {\n  return ladeDaten('x');\n}\n");
  writeFileSync(join(dir, "tests/abnahme.spec.mjs"), "test('x', () => { expect(ladeDaten(1)).toBe(1); });\n");
  const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  g("init", "-q");
  g("-c", "user.email=t@t", "-c", "user.name=t", "add", ".");
  g("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "basis");
});
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

const umbenannt = diff("js/daten.js", "@@ -2,3 +2,3 @@", ["-function ladeDaten(quelle) {", "+function holeDaten(quelle) {", "   return quelle || [];", " }"]);
const mehrParameter = diff("js/daten.js", "@@ -2,3 +2,3 @@", ["-function ladeDaten(quelle) {", "+function ladeDaten(quelle, filter) {", "   return quelle || [];", " }"]);

test("Hilfen: Definitionen, Pflichtparameter, Argumente", () => {
  expect(definition("function ladeDaten(quelle) {")).toEqual({ name: "ladeDaten", pflicht: 1 });
  expect(definition("export async function x2(a, b = 1, ...r) {")).toEqual({ name: "x2", pflicht: 1 });
  expect(definition("const f = async (a, { b, c } , d) => 1;")).toEqual({ name: "f", pflicht: 3 });
  expect(definition("const g = function (a) {")).toEqual({ name: "g", pflicht: 1 });
  expect(definition("ladeDaten(1);")).toBeNull();
  expect(pflichtParameter("")).toBe(0);
  expect(pflichtParameter("a, b = [1, 2], c")).toBe(1);
  expect(argumente("x = ladeDaten(f(1, 2), [3, 4], 'a,b');", "ladeDaten")).toBe(3);
  expect(argumente("ladeDaten()", "ladeDaten")).toBe(0);
  expect(argumente("ladeDaten(...xs)", "ladeDaten")).toBeNull();
  expect(argumente("ladeDaten(a,", "ladeDaten")).toBeNull(); // mehrzeilig: unbekannt
  expect(argumente("S.ladeDaten(1)", "ladeDaten")).toBeNull(); // Methode eines anderen Objekts
});

test("Umbenannt mit verbliebenen Aufrufern in anderen Dateien → blockiert, nennt genau die Stellen (ohne Kommentare und Tests)", () => {
  expect(definitionsAenderungen(umbenannt)).toEqual([{ name: "ladeDaten", art: "entfernt", datei: "js/daten.js" }]);
  const r = folgeaenderungen(dir, umbenannt);
  expect(r.ok).toBe(false);
  expect(r.block[0]).toMatch(/„ladeDaten“ entfernt oder umbenannt/);
  expect(r.stellen.map((s) => s.datei + ":" + s.zeile).sort()).toEqual(["js/anzeige.js:3", "js/anzeige.js:8", "server/agent.mjs:2"]);
  expect(r.block[0]).not.toMatch(/tests\//);
});

test("Aufrufer im selben Vorschlag mitgeändert oder Funktion nur verschoben → keine Beanstandung", () => {
  const mit = umbenannt + diff("js/anzeige.js", "@@ -3,1 +3,1 @@", ["-  const d = ladeDaten(S.quelle);", "+  const d = holeDaten(S.quelle);"]) + diff("js/anzeige.js", "@@ -8,1 +8,1 @@", ["-  return ladeDaten(null).concat(ladeDaten([]));", "+  return holeDaten(null).concat(holeDaten([]));"]) + diff("server/agent.mjs", "@@ -2,1 +2,1 @@", ["-  return ladeDaten('x');", "+  return holeDaten('x');"]);
  expect(folgeaenderungen(dir, mit)).toMatchObject({ ok: true, block: [] });
  const verschoben = diff("js/daten.js", "@@ -2,3 +2,0 @@", ["-function ladeDaten(quelle) {", "-  return quelle || [];", "-}"]) + "diff --git a/js/neu.js b/js/neu.js\nnew file mode 100644\n--- /dev/null\n+++ b/js/neu.js\n@@ -0,0 +1,3 @@\n+function ladeDaten(quelle) {\n+  return quelle || [];\n+}\n";
  expect(folgeaenderungen(dir, verschoben).ok).toBe(true);
});

test("Mehr Pflichtparameter → Hinweis mit Aufrufen, die zu wenig übergeben; Vorgabewert → nichts", () => {
  const r = folgeaenderungen(dir, mehrParameter);
  expect(r.ok).toBe(true);
  expect(r.hinweise[0]).toMatch(/verlangt jetzt 2 statt 1/);
  expect(r.stellen.length).toBe(3);
  const mitVorgabe = diff("js/daten.js", "@@ -2,3 +2,3 @@", ["-function ladeDaten(quelle) {", "+function ladeDaten(quelle, filter = null) {", "   return quelle || [];", " }"]);
  expect(folgeaenderungen(dir, mitVorgabe)).toMatchObject({ ok: true, hinweise: [] });
  const pfeil = diff("js/daten.js", "@@ -5,1 +5,1 @@", ["-const zaehleEintraege = (liste, art = 'alle') => liste.length;", "+const zaehleEintraege = (liste, art) => liste.length;"]);
  expect(folgeaenderungen(dir, pfeil).hinweise[0]).toMatch(/„zaehleEintraege“ verlangt jetzt 2 statt 1.*js\/anzeige\.js:5 \(1 Argument\)/);
});

test("Im Korrekturablauf: Abbruch vor jedem Testlauf, Rückmeldung nennt die Fundstellen, Arbeitskopie unverändert", () => {
  const neuerTest = "diff --git a/tests/daten.spec.mjs b/tests/daten.spec.mjs\nnew file mode 100644\n--- /dev/null\n+++ b/tests/daten.spec.mjs\n@@ -0,0 +1,2 @@\n+import { test, expect } from \"@playwright/test\";\n+test('ki-regression holeDaten', () => { expect(1).toBe(1); });\n";
  const r = anwendenIn(dir, umbenannt + neuerTest, ["tests/daten.spec.mjs"], { regression: [{ datei: "tests/daten.spec.mjs", titel: "ki-regression holeDaten" }] });
  expect(r.ok).toBe(false);
  const s = r.schritte.find((x) => x[0] === "Selbstprüfung des Vorschlags");
  expect(s[1]).toBe(false);
  expect(s[2]).toMatch(/js\/anzeige\.js:3/);
  expect(r.tests).toEqual([]);
  expect(r.ausgabe).not.toMatch(/abnahme/);
  expect(execFileSync("git", ["status", "--porcelain"], { cwd: dir }).toString()).toBe("");
});

test("Kreislauf (KI-Attrappe, echte App): Umbenennung ohne Aufrufer → kein Testlauf, sofort Überarbeitung mit den Aufrufstellen im Kontext", async () => {
  const { vorschlagen } = await import("../scripts/ki-reparatur.mjs");
  const root = process.cwd();
  // instaWocheHtml (js/insta-woche.js) wird genau einmal in js/studio-view.js aufgerufen; beide Dateien sind für KI-Vorschläge freigegeben
  const R = readFileSync(join(root, "js/studio-view.js"), "utf8").split("\n");
  const zr = R.findIndex((z) => /(?<![\w$.])instaWocheHtml\s*\(/.test(z)) + 1;
  const E = readFileSync(join(root, "js/insta-woche.js"), "utf8").split("\n");
  const ze = E.findIndex((z) => z.startsWith("function instaWocheHtml(")) + 1;
  expect(zr).toBeGreaterThan(0);
  expect(ze).toBeGreaterThan(0);
  // ein Hunk mit je einer Kontextzeile davor und danach (git apply braucht Kontext)
  const hunk = (datei, Z, nr, neu) => `--- a/${datei}\n+++ b/${datei}\n@@ -${nr - 1},3 +${nr - 1},3 @@\n ${Z[nr - 2]}\n-${Z[nr - 1]}\n+${neu}\n ${Z[nr]}\n`;
  const umb = hunk("js/insta-woche.js", E, ze, E[ze - 1].replace("instaWocheHtml", "instaWochenHtml"));
  const mitAufruf = umb + hunk("js/studio-view.js", R, zr, R[zr - 1].replace(/instaWocheHtml\b/g, "instaWochenHtml"));
  const neuTest = '--- /dev/null\n+++ b/tests/ki-regression-folgen264.spec.mjs\n@@ -0,0 +1,6 @@\n+import { test, expect } from "@playwright/test";\n+import { open } from "./helpers.mjs";\n+test("ki-regression Wochenarbeit", async ({ page }) => {\n+  await open(page);\n+  expect(await page.evaluate(() => typeof instaWochenHtml)).toBe("function");\n+});\n';
  const ant = (diff) => ({ ok: true, text: JSON.stringify({ ursache: "Name der Ansicht unklar", wahrscheinlichkeit: 0.6, dateien: [], diff, tests: [], risiko: "gering", begruendung: "Test" }) });
  const gesendet = [];
  const A = [ant(umb + neuTest), ant(mitAufruf + neuTest)];
  const ki = async (m) => (gesendet.push(m), A[Math.min(gesendet.length - 1, 1)]);
  const st = { id: "folgen-264", fehlerkennung: "err:insta.woche", komponente: "Instagram", version: "2.64.0", titel: "Wochenarbeit Instagram", beschreibung: "instaWocheHtml in js/insta-woche.js zeigt die Wochenarbeit falsch" };
  const Z = await vorschlagen({ root, stoerung: st, ki, verfahren: "bloecke" });
  expect(Z.versuche.map((v) => v.grund).join(" | ")).not.toMatch(/gesperrt|weicht ab|passt \(git apply/);
  expect(gesendet.length).toBe(2); // zweiter KI-Aufruf ohne Testlauf dazwischen
  expect(Z.versuche[0]).toMatchObject({ ok: false, kategorie: "folgeaenderung_fehlt" });
  expect(Z.versuche[0].grund).toContain("js/studio-view.js:" + zr);
  const zweite = gesendet[1].map((m) => m.content).join("\n");
  expect(zweite).toContain("Aufrufe in anderen Dateien");
  expect(zweite).toContain("js/studio-view.js");
  expect(zweite).toContain(R[zr - 1].trim().slice(0, 30));
  expect(Z.offen && Z.offen.nr).toBe(2);
  // ab 2.65: scheitert der zweite Vorschlag im Test, bleibt der dritte KI-Aufruf für eine Überarbeitung MIT Testergebnis
  // erlaubt (der erste wurde ohne Testlauf zurückgewiesen; bis 2.64 endete der Lauf hier fälschlich)
  A.push(ant(mitAufruf.replace(/instaWochenHtml/g, "instaWochenAnsichtHtml") + neuTest.replace(/instaWochenHtml/g, "instaWochenAnsichtHtml")));
  const ki3 = async (m) => (gesendet.push(m), A[Math.min(gesendet.length - 1, 2)]);
  const fehl = { ok: false, schritte: [["Tests", false, "1 failed"]], tests: [{ tests: ["tests/ki-regression-folgen264.spec.mjs"], ok: false, zahlen: "1 failed" }], ausgabe: "Expected function" };
  const Z3 = await vorschlagen({ root, zustand: Z, test: fehl, ki: ki3 });
  expect(gesendet.length).toBe(3);
  expect(Z3.versuche.map((v) => v.klasse)).toEqual(["folgen", "fachlich"]);
  expect(Z3.offen && Z3.offen.nr).toBe(3);
});
