// Codekorrektur-Werkzeug (ab 2.47, vorbereitet): Vorschläge werden streng begrenzt – erlaubte Dateien, Größe,
// Regressionstest Pflicht, kein Sicherheitsabbau, keine Abläufe/Regelwerke/Versionen; nie push, PR oder Merge.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { pruefeVorschlag, vorschlagLesen, KORREKTUR, anwenden } from "../scripts/ki-korrektur.mjs";

const diff = (datei, plus, minus = []) => `diff --git a/${datei} b/${datei}\n--- a/${datei}\n+++ b/${datei}\n@@ -1,${minus.length} +1,${plus.length} @@\n` + minus.map((z) => "-" + z).join("\n") + (minus.length ? "\n" : "") + plus.map((z) => "+" + z).join("\n") + "\n";
const testDiff = diff("tests/beispiel-2470.spec.mjs", ['test("Regressionstest", () => {});']);

test("Korrekturvorschlag: kleiner Fix mit Regressionstest im erlaubten Bereich → zulässig", () => {
  const r = pruefeVorschlag(diff("js/incident.js", ["  if (!it) return null;"], ["  if (!it) return;"]) + testDiff);
  expect(r.ok).toBe(true);
  expect(r.dateien.map((d) => d.datei)).toEqual(["js/incident.js", "tests/beispiel-2470.spec.mjs"]);
  expect(r.zeilen).toBe(3);
});

test("Korrekturvorschlag: Abläufe, Regelwerk, Wrangler, Version, Skripte und CLAUDE.md sind gesperrt", () => {
  for (const d of [".github/workflows/tests.yml", "server/agent-wrangler.toml", "docs/github/main-schutz.json", "sw.js", "index.html", "package.json", "CLAUDE.md", "scripts/ki-korrektur.mjs", "docs/ENTWICKLUNGSSTAND.md"]) {
    const r = pruefeVorschlag(diff(d, ["x"]) + testDiff);
    expect(r.ok, d).toBe(false);
    expect(r.fehler.join(" "), d).toMatch(/gesperrter Bereich|außerhalb/);
  }
  expect(pruefeVorschlag(diff("../aussen.js", ["x"]) + testDiff).fehler.join(" ")).toMatch(/verlässt/);
});

test("Korrekturvorschlag: ohne Test, zu groß, zu viele Dateien → abgelehnt", () => {
  expect(pruefeVorschlag(diff("js/incident.js", ["a"])).fehler).toContain("Codeänderung ohne Test (Regressionstest erforderlich)");
  const gross = diff("js/incident.js", Array.from({ length: KORREKTUR.maxZeilen + 1 }, (_, i) => "z" + i)) + testDiff;
  expect(pruefeVorschlag(gross).fehler.join(" ")).toMatch(/zu groß/);
  const viele = Array.from({ length: 7 }, (_, i) => diff("js/d" + i + ".js", ["a"])).join("") + testDiff;
  expect(pruefeVorschlag(viele).fehler.join(" ")).toMatch(/zu viele Dateien/);
  expect(pruefeVorschlag("kein diff").ok).toBe(false);
});

test("Korrekturvorschlag: Sicherheitsabbau im Inhalt erkannt (eval, übersprungene Tests, neue Adresse, Zugangsdaten, Version, Schalter des Gründers)", () => {
  const F = (zeile) => pruefeVorschlag(diff("js/app.js", [zeile]) + testDiff).fehler.join(" ");
  expect(F("eval(x)")).toMatch(/dynamische Codeausführung/);
  expect(F("el.innerHTML = t")).toMatch(/innerHTML/);
  expect(F('fetch("https://fremd.example.com/x")')).toMatch(/externe Adresse/);
  expect(F('const api_key = "x"')).toMatch(/Zugangsdaten/);
  expect(F('const APP_VERSION = "9.9.9";')).toMatch(/Version/);
  expect(F("s.claudeAus: false")).toMatch(/Schalter/);
  expect(pruefeVorschlag(diff("js/app.js", ["x"]) + diff("tests/a.spec.mjs", ['test.skip("x", () => {})'])).fehler.join(" ")).toMatch(/übersprungen/);
  // innerHTML-Vergleich (==) ist kein Schreiben
  expect(F('if (el.innerHTML === "") return;')).not.toMatch(/innerHTML/);
});

test("Korrekturvorschlag: Werkzeug überträgt nie (kein push, kein PR, kein Merge) und prüft die Kennung", () => {
  const src = readFileSync("scripts/ki-korrektur.mjs", "utf8");
  const ausfuehrbar = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  expect(ausfuehrbar).not.toMatch(/"push"|"merge"|pulls|gh api|wrangler/);
  expect(anwenden("egal.diff", "UNGÜLTIG!").ok).toBe(false);
  expect(vorschlagLesen(diff("js/a.js", ["x", "y"], ["z"]))[0]).toMatchObject({ datei: "js/a.js", plus: 2, minus: 1 });
});
