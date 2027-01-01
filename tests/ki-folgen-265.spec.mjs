// 2.65: ganzheitliche Folgeänderungsprüfung (scripts/ki-folgen.mjs, folgeaenderungenGanz). Der Vorschlag wird im
// Speicher angewendet, der Stand danach wird geprüft: mehrzeilige Parameterlisten und Aufrufe, entfernte Exporte mit
// Importeuren (Modul lädt nicht), Import-Aliase und Namensräume, entfernte globale Werte, Gültigkeitsbereiche.
// Kein KI-Aufruf, nur künstliche Dateien; Testdateien werden nie durchsucht.
import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { folgeaenderungen, folgeaenderungenGanz, folgeaenderungenZeilen, definitionenIn, exporteIn, importeIn, aufrufeIn, inSpeicherAnwenden, ohneKommentare } from "../scripts/ki-folgen.mjs";
import { messen } from "../scripts/ki-folgen-messung.mjs";

const diff = (datei, kopf, zeilen) => `diff --git a/${datei} b/${datei}\n--- a/${datei}\n+++ b/${datei}\n${kopf}\n${zeilen.join("\n")}\n`;
const F = {
  "js/liste.js": ["/* Liste */", "const LISTEN_ARTEN = ['a', 'b'];", "function sortiere(", "  liste,", "  richtung", ") {", "  return liste;", "}", ""].join("\n"),
  "js/ansicht.js": ["function zeige() {", "  const x = sortiere(", "    S.liste", "  );", "  const y = sortiere(S.a, 'auf');", "  return LISTEN_ARTEN.length + x + y + { LISTEN_ARTEN: 1 }.a + S.LISTEN_ARTEN;", "}", ""].join("\n"),
  "server/rechnen.mjs": ["export function summe(a, b) {", "  return a + b;", "}", "function hilfe(x) {", "  return x;", "}", "export const KONST = 1;", ""].join("\n"),
  "server/nutzer.mjs": ['import { summe as plus, KONST } from "./rechnen.mjs";', 'import * as R from "./rechnen.mjs";', "export function rechne() {", "  return plus(1, 2) + R.summe(", "    3,", "    4", "  ) + KONST;", "}", "function hilfe(y) {", "  return y;", "}", "export const z = hilfe(1);", ""].join("\n"),
  "server/einstieg.js": ['import { summe } from "./rechnen.mjs";', "export default { f: () => summe(1, 1) };", ""].join("\n"),
  "tests/abnahme.spec.mjs": "test('x', () => sortiere(1));\n",
};
let dir;
test.beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ki-folgen-265-"));
  for (const d of ["js", "server", "tests"]) mkdirSync(join(dir, d));
  for (const [f, t] of Object.entries(F)) writeFileSync(join(dir, f), t);
  const g = (...a) => execFileSync("git", a, { cwd: dir, stdio: "pipe" });
  g("init", "-q");
  g("add", ".");
  g("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "basis");
});
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("Hilfen: Kommentare, mehrzeilige Definitionen, Exporte, Importe, Aufrufe über Zeilen", () => {
  expect(ohneKommentare("a(); // b()\n/* c() */ d();")).toBe("a();       \n          d();");
  expect(ohneKommentare('x = "// kein Kommentar";')).toBe('x = "// kein Kommentar";');
  const D = definitionenIn(F["js/liste.js"]);
  expect(D.get("sortiere")).toMatchObject({ art: "funktion", pflicht: 2, zeile: 3, oben: true });
  expect(D.get("LISTEN_ARTEN")).toMatchObject({ art: "wert", oben: true });
  expect(definitionenIn("const f = async x => 1;").get("f")).toMatchObject({ art: "funktion", pflicht: 1 });
  expect(definitionenIn("const g = (a, b = 1) => a;").get("g").pflicht).toBe(1);
  expect(definitionenIn("const w = (1 + 2);").get("w").art).toBe("wert");
  expect([...exporteIn(F["server/rechnen.mjs"])].sort()).toEqual(["KONST", "summe"]);
  expect([...exporteIn("export { a, b as c };")].sort()).toEqual(["a", "c"]);
  expect(importeIn(F["server/nutzer.mjs"])).toEqual([
    { quelle: "./rechnen.mjs", name: "summe", lokal: "plus", zeile: 1 },
    { quelle: "./rechnen.mjs", name: "KONST", lokal: "KONST", zeile: 1 },
    { quelle: "./rechnen.mjs", name: "*", lokal: "R", zeile: 2, ns: true },
  ]);
  expect(aufrufeIn(F["js/ansicht.js"], "sortiere")).toEqual([{ zeile: 2, n: 1 }, { zeile: 5, n: 2 }]);
  expect(aufrufeIn(F["server/nutzer.mjs"], "summe", { ns: "R" })).toEqual([{ zeile: 4, n: 2 }]);
  expect(aufrufeIn("function sortiere(a) {}\nclass K { sortiere(b) {\n} }", "sortiere")).toEqual([]);
  expect(aufrufeIn("sortiere(...xs)", "sortiere")).toEqual([{ zeile: 1, n: null }]);
});

test("Im Speicher anwenden: Abschnitte, neue Datei, unpassender Kontext → null", () => {
  const alt = "a\nb\nc\nd";
  expect(inSpeicherAnwenden(alt, [{ a: 2, zeilen: [" b", "-c", "+C", "+C2", " d"] }])).toBe("a\nb\nC\nC2\nd");
  expect(inSpeicherAnwenden(null, [{ a: 0, zeilen: ["+neu", "+datei"] }])).toBe("neu\ndatei");
  expect(inSpeicherAnwenden(alt, [{ a: 2, zeilen: [" x", "-c"] }])).toBeNull();
});

test("Mehrzeilige Parameterliste: nur die Parameterzeile geändert → Hinweis mit mehrzeiligem Aufruf (bis 2.64 übersehen)", () => {
  const v = diff("js/liste.js", "@@ -4,3 +4,4 @@", ["   liste,", "   richtung", "+  , filter", " ) {"]);
  expect(folgeaenderungenZeilen(dir, v).hinweise).toEqual([]);
  const r = folgeaenderungenGanz(dir, v);
  expect(r.ok).toBe(true);
  expect(r.hinweise[0]).toMatch(/„sortiere“ verlangt jetzt 3 statt 2.*js\/ansicht\.js:2 \(1 Argument\).*js\/ansicht\.js:5 \(2 Argumente\)/);
  expect(r.stellen.every((s) => !s.datei.startsWith("tests/"))).toBe(true);
});

test("Entfernter Export mit Importeur (auch .js-Einstieg und Alias) → blockiert mit Importzeile; Modul lädt sonst nicht", () => {
  const v = diff("server/rechnen.mjs", "@@ -1,3 +1,3 @@", ["-export function summe(a, b) {", "+function summe(a, b) {", "   return a + b;", " }"]);
  expect(folgeaenderungenZeilen(dir, v).ok).toBe(true); // bis 2.64 nicht erkannt
  const r = folgeaenderungenGanz(dir, v);
  expect(r.ok).toBe(false);
  expect(r.block.join(" ")).toMatch(/Export „summe“ aus server\/rechnen\.mjs entfernt, wird aber importiert: server\/einstieg\.js:1, server\/nutzer\.mjs:1/);
  // wirklicher Ladefehler als Gegenbeweis
  const p = join(dir, "server/rechnen.mjs");
  writeFileSync(p, F["server/rechnen.mjs"].replace("export function summe", "function summe"));
  let fehler = "";
  try {
    execFileSync("node", ["--input-type=module", "-e", "await import('./server/nutzer.mjs')"], { cwd: dir, stdio: "pipe" });
  } catch (e) {
    fehler = String(e.stderr);
  }
  writeFileSync(p, F["server/rechnen.mjs"]);
  expect(fehler).toMatch(/does not provide an export named 'summe'/);
});

test("Umbenennung eines exportierten Werts und einer Funktion: Aufrufe über Alias und Namensraum gefunden", () => {
  const v = diff("server/rechnen.mjs", "@@ -1,3 +1,3 @@", ["-export function summe(a, b) {", "+export function addiere(a, b) {", "   return a + b;", " }"]);
  const r = folgeaenderungenGanz(dir, v);
  expect(r.ok).toBe(false);
  const orte = r.stellen.map((s) => s.datei + ":" + s.zeile + ":" + s.art);
  expect(orte).toEqual(expect.arrayContaining(["server/nutzer.mjs:4:entfernt", "server/nutzer.mjs:1:import", "server/einstieg.js:1:import"]));
  const k = diff("server/rechnen.mjs", "@@ -7,1 +7,1 @@", ["-export const KONST = 1;", "+export const WERT = 1;"]);
  expect(folgeaenderungenGanz(dir, k).block[0]).toMatch(/Export „KONST“ .* server\/nutzer\.mjs:1/);
});

test("Gültigkeitsbereiche: nicht exportierte Modulfunktion gleichen Namens in anderem Modul ist kein Aufrufer", () => {
  const v = diff("server/rechnen.mjs", "@@ -4,3 +4,3 @@", ["-function hilfe(x) {", "+function helfer(x) {", "   return x;", " }"]);
  expect(folgeaenderungenZeilen(dir, v).ok).toBe(false); // bis 2.64: Fehlblockade wegen server/nutzer.mjs
  expect(folgeaenderungenGanz(dir, v)).toMatchObject({ ok: true, block: [] });
});

test("Entfernter globaler Wert der App: Verwendung anderswo blockiert; Objektschlüssel und Eigenschaften zählen nicht", () => {
  const v = diff("js/liste.js", "@@ -2,1 +2,1 @@", ["-const LISTEN_ARTEN = ['a', 'b'];", "+const ARTEN = ['a', 'b'];"]);
  const r = folgeaenderungenGanz(dir, v);
  expect(r.ok).toBe(false);
  expect(r.block[0]).toMatch(/Globaler Wert „LISTEN_ARTEN“ entfernt, wird aber weiter verwendet: js\/ansicht\.js:6$|js\/ansicht\.js:6 –/);
  expect(r.stellen.filter((s) => s.name === "LISTEN_ARTEN").length).toBe(1);
  // mitgeändert → nichts
  const mit = v + diff("js/ansicht.js", "@@ -6,1 +6,1 @@", ["-  return LISTEN_ARTEN.length + x + y + { LISTEN_ARTEN: 1 }.a + S.LISTEN_ARTEN;", "+  return ARTEN.length + x + y + { LISTEN_ARTEN: 1 }.a + S.LISTEN_ARTEN;"]);
  expect(folgeaenderungenGanz(dir, mit).ok).toBe(true);
});

test("Kontext passt nicht → zeilenbasierte Prüfung als Rückfall, Datei als unklar benannt", () => {
  const v = diff("js/liste.js", "@@ -3,1 +3,1 @@", ["-function sortiereX(", "+function sortiereY("]);
  const r = folgeaenderungen(dir, v);
  expect(r.unklar).toEqual(["js/liste.js"]);
  expect(r).toHaveProperty("ok");
});

test("Messung an künstlichem Stand: alle Umbenennungen und entfernten Exporte gefunden, Arbeitskopie danach unverändert", () => {
  const E = messen(dir, { je: 10 });
  expect(E.umbenennen.faelle).toBeGreaterThan(0);
  expect(E.umbenennen.ganz).toBe(E.umbenennen.faelle);
  expect(E.export.faelle).toBeGreaterThan(0);
  expect(E.export.ganz).toBe(E.export.faelle);
  expect(E.export.belegt).toBe(E.export.faelle);
  expect(E.export.zeilen).toBe(0);
  expect(execFileSync("git", ["status", "--porcelain"], { cwd: dir, encoding: "utf8" }).trim()).toBe("");
});
