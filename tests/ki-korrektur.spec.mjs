// Codekorrektur-Werkzeug (ab 2.47, vorbereitet): Vorschläge werden streng begrenzt – erlaubte Dateien, Größe,
// Regressionstest Pflicht, kein Sicherheitsabbau, keine Abläufe/Regelwerke/Versionen; nie push, PR oder Merge.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { pruefeVorschlag, vorschlagLesen, KORREKTUR, anwenden } from "../scripts/ki-korrektur.mjs";

const diff = (datei, plus, minus = []) => `diff --git a/${datei} b/${datei}\n--- a/${datei}\n+++ b/${datei}\n@@ -1,${minus.length} +1,${plus.length} @@\n` + minus.map((z) => "-" + z).join("\n") + (minus.length ? "\n" : "") + plus.map((z) => "+" + z).join("\n") + "\n";
const testDiff = diff("tests/beispiel-2470.spec.mjs", ['test("Regressionstest", () => {});']);

test("Korrekturvorschlag: kleiner Fix mit Regressionstest im erlaubten Bereich → zulässig", () => {
  // (bis 2.48 mit js/incident.js – seitdem gesperrt, weil dort die Schwärzung der Störungsmeldungen liegt)
  const r = pruefeVorschlag(diff("js/app.js", ["  if (!it) return null;"], ["  if (!it) return;"]) + testDiff);
  expect(r.ok).toBe(true);
  expect(r.dateien.map((d) => d.datei)).toEqual(["js/app.js", "tests/beispiel-2470.spec.mjs"]);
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

// 2.48 Sicherheitsprüfung vor der Aktivierung: strenger Diff-Leser und gesperrte Sicherheitsmechanismen
const neuDatei = (datei, plus) => `diff --git a/${datei} b/${datei}\nnew file mode 100644\n--- /dev/null\n+++ b/${datei}\n@@ -0,0 +1,${plus.length} @@\n` + plus.map((z) => "+" + z).join("\n") + "\n";

test("2.48 Diff-Leser: Löschen, Umbenennen, Rechte, Binärdaten, symbolische Verweise und abweichende Pfade werden abgelehnt", () => {
  const F = (d) => pruefeVorschlag(d + testDiff).fehler.join(" | ");
  // Löschung wurde vorher gar nicht als Datei gezählt („+++ /dev/null“)
  expect(F("diff --git a/tests/sync.spec.mjs b/tests/sync.spec.mjs\ndeleted file mode 100644\n--- a/tests/sync.spec.mjs\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-a\n-b\n")).toMatch(/nicht erlaubte Dateioperation|Löschen/);
  expect(F("--- a/tests/sync.spec.mjs\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-a\n-b\n")).toMatch(/Löschen von Dateien ist nicht erlaubt/);
  expect(F("diff --git a/js/app.js b/js/neu.js\nsimilarity index 90%\nrename from js/app.js\nrename to js/neu.js\n")).toMatch(/nicht erlaubte Dateioperation/);
  expect(F("diff --git a/js/app.js b/js/app.js\nold mode 100644\nnew mode 100755\n")).toMatch(/nicht erlaubte Dateioperation/);
  expect(F("diff --git a/js/x.js b/js/x.js\nnew file mode 120000\n--- /dev/null\n+++ b/js/x.js\n@@ -0,0 +1 @@\n+/etc/passwd\n")).toMatch(/Modus 120000/);
  expect(F("diff --git a/js/app.js b/js/app.js\nGIT binary patch\nliteral 3\nabc\n")).toMatch(/nicht erlaubte Dateioperation/);
  expect(F("--- a/.github/workflows/tests.yml\n+++ b/js/app.js\n@@ -1 +1 @@\n-a\n+b\n")).toMatch(/weicht ab/);
  expect(F("@@ -1 +1 @@\n-a\n+b\n")).toMatch(/ohne Dateiangabe/);
  expect(F(diff("js/app.js", ["a"]) + diff("js/app.js", ["b"]))).toMatch(/mehrfach/);
});

test("2.48 Bestehende Tests nur ergänzen; neue Dateien nur als Test/Doku; Sicherheitsmechanismen und Prüfverfahren gesperrt", () => {
  expect(pruefeVorschlag(diff("js/app.js", ["x"]) + diff("tests/sync.spec.mjs", ["neu"], ["alt"])).fehler.join(" ")).toMatch(/bestehender Test darf nur ergänzt/);
  expect(pruefeVorschlag(diff("js/app.js", ["x"]) + diff("tests/sync.spec.mjs", ["neu"])).ok).toBe(true);
  expect(pruefeVorschlag(neuDatei("js/hintertuer.js", ["x"]) + testDiff).fehler.join(" ")).toMatch(/neue Dateien nur als Test oder Dokumentation/);
  expect(pruefeVorschlag(neuDatei("tests/neu-2480.spec.mjs", ["x"])).ok).toBe(true);
  for (const d of ["js/actions.js", "js/autonomy.js", "js/sync.js", "js/incident.js", "server/ki-core.mjs", "server/agent-core.mjs", "server/agent-technik.mjs", "server/agent-auftrag.mjs", "server/oidc.mjs", "server/vault-core.mjs", "server/recherche.mjs", "server/agent-email.mjs", "server/agent-push.mjs", "playwright.config.mjs", "scripts/ki-korrektur.mjs", "scripts/check-sensitive.mjs", "docs/SELBSTENTWICKLUNG.md", "tests/server.mjs"]) {
    expect(pruefeVorschlag(diff(d, ["x"]) + testDiff).fehler.join(" "), d).toMatch(/gesperrter Bereich|außerhalb des erlaubten Bereichs/);
  }
  const F = (zeile) => pruefeVorschlag(diff("js/app.js", [zeile]) + testDiff).fehler.join(" ");
  for (const z of ["const t = process.env.GITHUB_TOKEN;", "require('child_process')", "readFileSync('/proc/1/environ')", "await import('node:fs')", "x = ACTIONS_ID_TOKEN_REQUEST_URL", "spawn('sudo')"]) expect(F(z), z).toMatch(/Zugriff auf Umgebung/);
  for (const z of ["test.describe.configure({ retries: 3 })", "test.fail()"]) expect(F(z), z).toMatch(/übersprungen oder eingeschränkt/);
});

test("2.48 Gegenprüfung durch git: git sieht genau die geprüften Dateien; Löschung bestehender Testzeilen von git gezählt", async () => {
  const { pruefeMitGit, vorschlagEinspielen } = await import("../scripts/ki-korrektur.mjs");
  const { mkdtempSync, writeFileSync, mkdirSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { execFileSync } = await import("node:child_process");
  const d = mkdtempSync(join(tmpdir(), "ki-git-"));
  const g = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { cwd: d, encoding: "utf8" });
  g("init", "-q");
  mkdirSync(join(d, "tests"));
  mkdirSync(join(d, "js"));
  writeFileSync(join(d, "tests/a.spec.mjs"), "-- a\nb\n");
  writeFileSync(join(d, "js/app.js"), "a\n");
  g("add", "-A");
  g("commit", "-q", "-m", "basis");
  // Eine entfernte Testzeile, die mit „--“ beginnt, sieht im Diff wie eine Kopfzeile aus – git zählt sie trotzdem
  const tueckisch = "--- a/js/app.js\n+++ b/js/app.js\n@@ -1 +1 @@\n-a\n+b\n--- a/tests/a.spec.mjs\n+++ b/tests/a.spec.mjs\n@@ -1,2 +1,2 @@\n--- a\n+x\n b\n";
  const r = vorschlagEinspielen(d, tueckisch, { nurPruefen: true });
  expect(r.ok).toBe(false);
  expect(r.schritte.find((s) => !s[1])[2]).toMatch(/bestehender Test darf nur ergänzt/);
  // Falsche Zeilenzahlen (typisch für KI-Diffs) werden neu berechnet; angewendet wird nur die kanonische Fassung, ohne
  // --recount (git würde sonst die folgende „--- a/…“-Kopfzeile als entfernte Zeile der vorigen Datei lesen)
  const falsch = "--- a/js/app.js\n+++ b/js/app.js\n@@ -1,7 +1,9 @@\n-a\n+b\n--- a/tests/a.spec.mjs\n+++ b/tests/a.spec.mjs\n@@ -2,5 +2,1 @@\n b\n+c\n";
  expect(pruefeVorschlag(falsch).normal).toContain("@@ -1,1 +1,1 @@\n-a\n+b\ndiff --git a/tests/a.spec.mjs");
  expect(vorschlagEinspielen(d, falsch, { nurPruefen: true }).ok).toBe(true);
  const gut = "--- a/js/app.js\n+++ b/js/app.js\n@@ -1 +1 @@\n-a\n+b\n--- a/tests/a.spec.mjs\n+++ b/tests/a.spec.mjs\n@@ -2 +2,2 @@\n b\n+c\n";
  const f = join(d, "..", "gut-" + Date.now() + ".diff");
  writeFileSync(f, pruefeVorschlag(gut).normal);
  expect(pruefeMitGit(d, f, pruefeVorschlag(gut))).toMatchObject({ ok: true });
  const e = vorschlagEinspielen(d, gut);
  expect(e.ok).toBe(true);
  expect(g("status", "--porcelain").split("\n").filter(Boolean).sort()).toEqual([" M js/app.js", " M tests/a.spec.mjs"]);
});
