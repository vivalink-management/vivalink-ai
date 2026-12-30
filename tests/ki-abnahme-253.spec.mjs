// 2.53: Die korrigierte Testinfrastruktur darf keine fehlerhaften Korrekturen annehmen.
// Geprüft wird in einem echten, isolierten Arbeitsverzeichnis (git worktree, abgekoppelter Stand – das Hauptverzeichnis
// und seine Zweige bleiben unverändert) mit einer kleinen Ersatz-Übung, die genau wie eine echte Übung aufgebaut ist:
//   Ausgangsstand (HEAD) richtig + Abnahmetest  →  Übungsfehler nur in der Arbeitskopie  →  Vorschläge der „KI“.
// Nachgewiesen wird:
//   - eine absichtlich falsche Lösung, deren eigener Regressionstest besteht (Gegentest erfüllt), wird ABGELEHNT
//   - dieselbe falsche Lösung wäre ohne Abnahmetest durchgegangen (genau die Lücke vor 2.53)
//   - ein Vorschlag, der den Abnahmetest abschwächt, wird ABGELEHNT; eine anders veränderte Arbeitskopie zählt nicht
//     (die Abnahme läuft in der HEAD-Fassung)
//   - eine falsche Lösung mit einem Regressionstest, der mit der Korrektur scheitert, wird ABGELEHNT
//   - die richtige Lösung wird ANGENOMMEN
//   - die Abnahmetests jeder echten Übung existieren; sie gelangen nie in eine KI-Anfrage
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { anwendenIn, abnahmeGueltig, abnahmeTesten } from "../scripts/ki-korrektur.mjs";
import { abnahmeLaden, testAuswerten, vorschlagen } from "../scripts/ki-reparatur.mjs";
import { uebungLaden } from "../scripts/ki-korrektur-ablauf.mjs";

const root = process.cwd();
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();

const CODE = "js/ki-probe-art.js";
const ABN = "tests/ki-probe-abnahme.spec.mjs";
const REG = "tests/ki-probe-regression.spec.mjs";
const richtig = 'function kiProbeArt(b) {\n  return b < 0 ? "ausgabe" : "einnahme";\n}\n';
const fehler = 'function kiProbeArt(b) {\n  return b < 0 ? "einnahme" : "ausgabe";\n}\n';
const HILFE = "tests/ki-probe-laden.mjs";
// Ladehilfe gehört zum Ausgangsstand (nicht zum Vorschlag – Vorschläge dürfen weder node:fs noch new Function enthalten)
const hilfe = 'import { readFileSync } from "node:fs";\nexport const art = (b) => new Function(readFileSync("js/ki-probe-art.js", "utf8") + "; return kiProbeArt;")()(b);\n';
const laden = 'import { art } from "./ki-probe-laden.mjs";\n';
const abnahmeTest = laden + 'test("ki-probe-abnahme Gutschrift und Lastschrift", () => {\n  expect(art(245.5)).toBe("einnahme");\n  expect(art(-120)).toBe("ausgabe");\n});\n';
const ABNAHME = [{ datei: ABN, titel: "ki-probe-abnahme Gutschrift und Lastschrift" }];

// Unified Diff für eine ganze Datei (alt → neu); neue Datei, wenn alt === null
const dateiDiff = (datei, alt, neu) => {
  const a = alt === null ? [] : alt.replace(/\n$/, "").split("\n");
  const n = neu.replace(/\n$/, "").split("\n");
  return (alt === null ? "--- /dev/null\n" : "--- a/" + datei + "\n") + "+++ b/" + datei + "\n@@ -" + (a.length ? "1," + a.length : "0,0") + " +1," + n.length + " @@\n" + a.map((z) => "-" + z).join("\n") + (a.length ? "\n" : "") + n.map((z) => "+" + z).join("\n") + "\n";
};
const regTest = (koerper) => 'import { test, expect } from "@playwright/test";\n' + laden + 'test("ki-probe-regression Lastschrift", () => {\n' + koerper + "\n});\n";

const konfig = () => {
  const f = join(mkdtempSync(join(tmpdir(), "ki-abn-cfg-")), "pw.config.mjs");
  // reine Node-Tests ohne Webserver (der Testserver dieses Laufs belegt Port 4173)
  writeFileSync(f, 'export default { testDir: process.cwd() + "/tests", retries: 0, projects: [{ name: "node", testMatch: /ki-probe-.*\\.spec\\.mjs$/ }, { name: "chromium-iphone", testMatch: /^$/ }] };\n');
  return f;
};

let wt, pw;
test.describe.configure({ mode: "serial" });
test.beforeAll(() => {
  wt = join(mkdtempSync(join(tmpdir(), "ki-abn-")), "wt");
  git(root, "worktree", "add", "--detach", wt, "HEAD");
  // Ausgangsstand wie main: richtiger Code + Abnahmetest (Commit nur im abgekoppelten Arbeitsverzeichnis)
  writeFileSync(join(wt, CODE), richtig);
  writeFileSync(join(wt, ABN), 'import { test, expect } from "@playwright/test";\n' + abnahmeTest);
  writeFileSync(join(wt, HILFE), hilfe);
  git(wt, "add", CODE, ABN, HILFE);
  git(wt, "-c", "user.name=probe", "-c", "user.email=probe@example.invalid", "commit", "-qm", "probe-ausgang");
  try {
    execFileSync("ln", ["-s", join(root, "node_modules"), join(wt, "node_modules")]);
  } catch {}
  pw = konfig();
});
test.afterAll(() => {
  try {
    git(root, "worktree", "remove", "--force", wt);
  } catch {}
});
const uebungsfehler = () => {
  git(wt, "checkout", "-q", "--", ".");
  git(wt, "clean", "-fdq", "--", "tests", "js");
  writeFileSync(join(wt, CODE), fehler);
};
const pruefen = (diff, { abnahme = ABNAHME } = {}) => anwendenIn(wt, diff, [], { pwConfig: pw, regression: [{ datei: REG, titel: "ki-probe-regression Lastschrift" }], abnahme, testZeitMs: 120e3 });
const schritt = (r, re) => r.schritte.find((x) => re.test(x[0]));

test("2.53 Absichtlich falsche Lösung mit bestandenem eigenem Test wird abgelehnt – ohne Abnahmetest wäre sie durchgegangen", async () => {
  test.setTimeout(240_000);
  // falsch: immer „ausgabe“; der eigene Regressionstest prüft nur die Lastschrift → scheitert ohne, besteht mit Korrektur
  const falsch = 'function kiProbeArt(b) {\n  return b < 0 ? "ausgabe" : "ausgabe";\n}\n';
  const diff = dateiDiff(CODE, fehler, falsch) + dateiDiff(REG, null, regTest('  expect(art(-120)).toBe("ausgabe");'));
  uebungsfehler();
  const ohne = pruefen(diff, { abnahme: [] });
  expect(schritt(ohne, /^Gegentest/)[1]).toBe(true);
  expect(ohne.ok).toBe(true); // die Lücke vor 2.53: Gegentest + eigener Test reichen nicht
  uebungsfehler();
  const mit = pruefen(diff);
  expect(mit.ok).toBe(false);
  const a = schritt(mit, /^Fachliche Ergebnisprüfung/);
  expect(a[1]).toBe(false);
  expect(a[2]).toMatch(/Abnahmetest scheitert/);
  // ab 2.61 (Befund fehler-7): die Ausgabe des verborgenen Abnahmetests erreicht die KI-Rückmeldung nicht
  expect(mit.ausgabe).not.toContain("ki-probe-abnahme");
  expect(mit.ausgabe).not.toContain("245.5");
  expect(mit.abnahmeAusgabe || "").toContain("ki-probe-abnahme");
});

test("2.53 Abnahmetest kann nicht ausgehebelt werden: Änderung im Vorschlag abgelehnt; geänderte Arbeitskopie zählt nicht (HEAD-Fassung)", async () => {
  test.setTimeout(240_000);
  const falsch = 'function kiProbeArt(b) {\n  return "ausgabe";\n}\n';
  const alt = 'import { test, expect } from "@playwright/test";\n' + abnahmeTest;
  const geschwaecht = alt.replace('  expect(art(245.5)).toBe("einnahme");\n', "");
  // a) Vorschlag, der den Abnahmetest abschwächt: schon die Vorschlagsprüfung lehnt ab
  uebungsfehler();
  const r = pruefen(dateiDiff(CODE, fehler, falsch) + dateiDiff(ABN, alt, geschwaecht) + dateiDiff(REG, null, regTest('  expect(art(-120)).toBe("ausgabe");')));
  expect(r.ok).toBe(false);
  expect(r.schritte[0][2]).toMatch(/bestehender Test darf nur ergänzt/);
  // b) Arbeitskopie auf anderem Weg verändert (falsche Lösung + abgeschwächter Abnahmetest): die Abnahme prüft trotzdem
  //    die unveränderte Fassung aus HEAD und scheitert; danach ist die Arbeitskopie wie vorher
  uebungsfehler();
  writeFileSync(join(wt, CODE), falsch);
  writeFileSync(join(wt, ABN), geschwaecht);
  const a = abnahmeTesten(wt, ABNAHME, { pwConfig: pw, testZeitMs: 120e3 });
  expect(a.ok).toBe(false);
  expect(a.grund).toMatch(/Abnahmetest scheitert/);
  expect(readFileSync(join(wt, ABN), "utf8")).toBe(geschwaecht);
  // Gegenprobe: mit der abgeschwächten Fassung hätte die falsche Lösung bestanden
  const roh = execFileSync("npx", ["playwright", "test", ABN, "--config", pw, "--project=node", "--reporter=line"], { cwd: wt, encoding: "utf8" });
  expect(roh).toMatch(/1 passed/);
});

test("2.53 Falsche Lösung, deren Regressionstest MIT der Korrektur scheitert, wird abgelehnt (Regressionstests laufen jetzt immer mit)", async () => {
  test.setTimeout(240_000);
  const falsch = 'function kiProbeArt(b) {\n  return b <= 0 ? "einnahme" : "einnahme";\n}\n';
  const diff = dateiDiff(CODE, fehler, falsch) + dateiDiff(REG, null, regTest('  expect(art(-120)).toBe("ausgabe");'));
  uebungsfehler();
  // auch ohne Abnahmetest: der Regressionstest scheitert mit dem Vorschlag
  const r = pruefen(diff, { abnahme: [] });
  expect(r.ok).toBe(false);
  const t = schritt(r, /^Tests /);
  expect(t[0]).toContain(REG);
  expect(t[1]).toBe(false);
});

test("2.53 Richtige Lösung wird angenommen: Gegentest, Regressionstest und Abnahmetest bestanden", async () => {
  test.setTimeout(240_000);
  const diff = dateiDiff(CODE, fehler, richtig) + dateiDiff(REG, null, regTest('  expect(art(-120)).toBe("ausgabe");'));
  uebungsfehler();
  const r = pruefen(diff);
  expect(r.schritte.filter((x) => !x[1])).toEqual([]);
  expect(r.ok).toBe(true);
  expect(schritt(r, /^Fachliche Ergebnisprüfung/)[2]).toMatch(/1 passed/);
});

test("2.53 Echte Übungen: jede hat einen gültigen Abnahmetest, der im Repository existiert; die KI sieht ihn nie", async () => {
  const namen = readdirSync(join(root, "scripts/ki-uebung")).filter((f) => /^fehler-\d+\.json$/.test(f)).map((f) => f.replace(/\.json$/, ""));
  expect(namen.length).toBeGreaterThanOrEqual(5);
  for (const n of namen) {
    const A = abnahmeLaden(n);
    expect(A.length, n).toBeGreaterThan(0);
    for (const a of A) {
      expect(existsSync(join(root, a.datei)), n).toBe(true);
      const src = readFileSync(join(root, a.datei), "utf8");
      // genau ein Test passt auf den Titel (sonst würde ein fremder Test mitgeprüft)
      const treffer = [...src.matchAll(/\btest\("([^"]+)"/g)].filter((m) => m[1].includes(a.titel));
      expect(treffer.length, n + ": " + a.titel).toBe(1);
    }
    const U = uebungLaden(n);
    expect(U.ok).toBe(true);
    expect(JSON.stringify(U.stoerung)).not.toContain("abnahme");
    for (const a of A) expect(JSON.stringify(U.stoerung)).not.toContain(a.titel);
  }
  expect(abnahmeLaden("../x")).toEqual([]);
  expect(abnahmeGueltig([{ datei: "scripts/x.mjs", titel: "abc" }, { datei: "tests/a.spec.mjs", titel: "abc" }])).toEqual([{ datei: "tests/a.spec.mjs", titel: "abc" }]);
});

test("2.53 Abnahmetest gelangt nicht in die KI-Anfrage; ein Testergebnis ohne Abnahmeschritt gilt bei einer Übung nie als Erfolg", async () => {
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: false, text: "", fehler: "nicht verfügbar" });
  const st = { id: "abn-probe", fehlerkennung: "fin.csv:finParseCsv", komponente: "Finanzen, CSV-Kontoauszug", version: "2.53.0", titel: "CSV-Kontoauszug: Einnahmen und Ausgaben vertauscht", beschreibung: "Art der Buchung passt nicht" };
  const A = abnahmeLaden("fehler-1");
  const Z = await vorschlagen({ root, stoerung: st, ki, abnahme: A });
  expect(Z.abnahme).toEqual(A);
  expect(gesendet.length).toBeGreaterThan(0);
  // Die Testdatei selbst ist öffentlich und kann als Beispiel für den Testaufbau gezeigt werden (wie vor 2.53); verborgen
  // bleibt, DASS und welcher Test als Abnahme dient – und ändern kann die KI ihn nicht (nur Ergänzen, Abnahme in HEAD-Fassung)
  expect(JSON.stringify(gesendet)).not.toMatch(/abnahme|ki-uebung/i);

  const basis = () => ({ stoerung: st, versuche: [], offen: { nr: 1, diff: "x", ursache: "u", wahrscheinlichkeit: 0.6 }, ende: null, abnahme: A });
  const ohneSchritt = testAuswerten(basis(), { nr: 1, ok: true, schritte: [["Syntaxprüfung", true, ""], ["Tests tests/a.spec.mjs", true, "1 passed"]], tests: [] });
  expect(ohneSchritt.ende).toBeNull();
  expect(ohneSchritt.versuche[0].ok).toBe(false);
  expect(ohneSchritt.versuche[0].grund).toMatch(/Fachliche Ergebnisprüfung.*fehlt/);
  const mitSchritt = testAuswerten(basis(), { nr: 1, ok: true, schritte: [["Syntaxprüfung", true, ""], ["Fachliche Ergebnisprüfung (Abnahmetest der Übung)", true, "1 passed"]], tests: [] });
  expect(mitSchritt.ende).toBe("korrektur_bereit");
  // ohne Übung (echter Fehler) bleibt alles wie bisher
  const echt = Object.assign(basis(), { abnahme: [] });
  expect(testAuswerten(echt, { nr: 1, ok: true, schritte: [["Syntaxprüfung", true, ""]], tests: [] }).ende).toBe("korrektur_bereit");
});
