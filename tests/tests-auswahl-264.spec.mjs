// 2.64 (§9): gezielte Testauswahl für eine Änderung – deterministisch, ohne KI und Netz. Nur Zwischenprüfung: Kerndateien
// verlangen die vollständige Prüfung, und vor jedem Pull Request bleibt `npm run test:local` Pflicht.
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { geaenderteZeilen, betroffeneNamen, testsFuerAenderung, befehl, VOLL_RE } from "../scripts/tests-fuer-aenderung.mjs";

const root = process.cwd();

test("Zeilen und betroffene Funktionen aus einem Diff", () => {
  const Z = geaenderteZeilen("--- a/js/x.js\n+++ b/js/x.js\n@@ -3,0 +4,2 @@\n+a\n+b\n@@ -10 +12 @@\n-c\n+d\n--- a/js/y.js\n+++ /dev/null\n");
  expect(Z["js/x.js"]).toEqual([4, 5, 12]);
  const text = "const KONST = 1;\nfunction ersteFunktion() {\n  return 1;\n}\nfunction zweiteFunktion() {\n  return 2;\n}\n";
  expect(betroffeneNamen(text, [3])).toEqual(["ersteFunktion"]);
  expect(betroffeneNamen(text, [3, 6])).toEqual(["ersteFunktion", "zweiteFunktion"]);
  expect(betroffeneNamen(text, [1])).toEqual(["KONST"]);
});

test("Kerndateien verlangen die vollständige Prüfung; reine Doku braucht keine Programmtests", () => {
  for (const f of ["js/sync.js", "js/vault.js", "sw.js", "index.html", "package.json", "playwright.config.mjs", "tests/helpers.mjs", ".github/workflows/tests.yml", "server/d1-store.mjs"]) expect(VOLL_RE.test(f)).toBe(true);
  for (const f of ["js/finance.js", "scripts/ki-folgen.mjs", "docs/ENTWICKLUNGSSTAND.md"]) expect(VOLL_RE.test(f)).toBe(false);
  expect(testsFuerAenderung(root, ["docs/ENTWICKLUNGSSTAND.md", "CHANGELOG.md"]).nurDoku).toBe(true);
  expect(testsFuerAenderung(root, ["js/sync.js"]).voll).toEqual(["js/sync.js"]);
});

test("Echte Änderung (finanzielle Recherche in Entscheidungen/Finanzen): die passenden Tests werden gewählt, nicht alle", () => {
  const text = execFileSync("git", ["show", "HEAD:js/decide.js"], { cwd: root, encoding: "utf8" }).split("\n");
  const nr = text.findIndex((z) => z.startsWith("function decWissenArt(")) + 2;
  const A = testsFuerAenderung(root, ["js/decide.js"], { "js/decide.js": [nr] });
  expect(A.voll).toEqual([]);
  expect(A.tests).toContain("tests/entscheidungen.spec.mjs");
  expect(A.tests).toContain("tests/recherche-nutzung-264.spec.mjs");
  expect(A.gruende["tests/recherche-nutzung-264.spec.mjs"].join(" ")).toMatch(/nutzt decWissenArt/);
  const alle = execFileSync("git", ["ls-files", "tests/*.spec.mjs"], { cwd: root, encoding: "utf8" }).trim().split("\n").length;
  expect(A.tests.length).toBeLessThan(alle / 3);
  // HTML-Zeile in einer App-Datei → Layoutprüfung dazu
  const h = text.findIndex((z) => z.includes('id="decWissen"')) + 1;
  expect(testsFuerAenderung(root, ["js/decide.js"], { "js/decide.js": [h] }).tests).toContain("tests/layout.spec.mjs");
  expect(A.tests).not.toContain("tests/layout.spec.mjs");
});

test("Befehl: Node-Tests im Projekt node, Browsertests auf iPhone und iPad; Werkzeugskripte über den Modulnamen", () => {
  const A = testsFuerAenderung(root, ["scripts/ki-folgen.mjs"], { "scripts/ki-folgen.mjs": [1] });
  expect(A.tests).toContain("tests/ki-folgen-264.spec.mjs");
  const B = befehl(root, { tests: ["tests/ki-folgen-264.spec.mjs", "tests/finanzen.spec.mjs"] });
  expect(B.node).toEqual(["tests/ki-folgen-264.spec.mjs"]);
  expect(B.browser).toEqual(["tests/finanzen.spec.mjs"]);
  expect(B.befehle[0]).toMatch(/--project=node$/);
  expect(B.befehle[1]).toMatch(/--project=chromium-iphone --project=chromium-ipad$/);
});
