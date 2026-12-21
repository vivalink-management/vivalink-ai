// 2.54: Eigenständige Qualitätssicherung KI-erzeugter Tests. Anlass: Übungs-PR #82 (Codekorrektur richtig, eigener
// Regressionstest kaputt – TypeError ohne und mit Korrektur; der Gegentest 2.52 zählte das als Nachweis).
// Nachgewiesen wird an absichtlich falschen Vorschlägen in einem isolierten Arbeitsverzeichnis (git worktree):
//   - Test, der aus technischem Grund scheitert (TypeError, Syntaxfehler) → Gegentest NICHT erfüllt, Vorschlag abgelehnt
//   - Test mit fehlender Importdatei, nicht exportiertem Namen, ohne expect, mit unbekannter App-Aktion → schon statisch
//     abgelehnt (ohne Testlauf)
//   - Testdatei mit Umlaut im Namen → mit verständlicher Diagnose abgelehnt
//   - richtige Lösung mit gültigem Test → angenommen (alle Schritte, auch die neuen)
//   - vertrauenswürdige Auswertung verlangt Testprüfung, Gegentest und Regressionstest-mit-Korrektur bei Codeänderungen
//   - Diagnose + allgemeiner Hinweis gelangen in die Überarbeitungsanfrage; Erfahrungswissen enthält keine Lösungen
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { anwendenIn, pruefeVorschlag } from "../scripts/ki-korrektur.mjs";
import { testAuswerten } from "../scripts/ki-reparatur.mjs";
import { fehlschlagGrund, testDateienPruefen, diagnoseFuer, bezugPruefen, DIAGNOSE, fehlgeschlageneTests } from "../scripts/ki-testpruefung.mjs";
import { erfahrungPruefen, erfahrungLaden, uebungsMerkmale, laeufeAuswerten, modellEmpfehlung } from "../scripts/ki-erfahrung.mjs";
import { kiAnfrage } from "../scripts/ki-analyse.mjs";

const root = process.cwd();
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
const CODE = "js/ki-probe-art.js";
const REG = "tests/ki-probe-regression.spec.mjs";
const HILFE = "tests/ki-probe-laden.mjs";
const richtig = 'function kiProbeArt(b) {\n  return { art: b < 0 ? "ausgabe" : "einnahme" };\n}\n';
const fehler = 'function kiProbeArt(b) {\n  return { art: b < 0 ? "einnahme" : "ausgabe" };\n}\n';
const hilfe = 'import { readFileSync } from "node:fs";\nexport const art = (b) => new Function(readFileSync("js/ki-probe-art.js", "utf8") + "; return kiProbeArt;")()(b);\n';
const dateiDiff = (datei, alt, neu) => {
  const a = alt === null ? [] : alt.replace(/\n$/, "").split("\n");
  const n = neu.replace(/\n$/, "").split("\n");
  return (alt === null ? "--- /dev/null\n" : "--- a/" + datei + "\n") + "+++ b/" + datei + "\n@@ -" + (a.length ? "1," + a.length : "0,0") + " +1," + n.length + " @@\n" + a.map((z) => "-" + z).join("\n") + (a.length ? "\n" : "") + n.map((z) => "+" + z).join("\n") + "\n";
};
const regDatei = (koerper, { importZeile = 'import { art } from "./ki-probe-laden.mjs";', titel = "ki-probe-regression Lastschrift" } = {}) => 'import { test, expect } from "@playwright/test";\n' + importZeile + '\ntest("' + titel + '", () => {\n' + koerper + "\n});\n";
const REGR = [{ datei: REG, titel: "ki-probe-regression Lastschrift" }];

let wt, pw;
test.describe.configure({ mode: "serial" });
test.beforeAll(() => {
  wt = join(mkdtempSync(join(tmpdir(), "ki-q254-")), "wt");
  git(root, "worktree", "add", "--detach", wt, "HEAD");
  writeFileSync(join(wt, CODE), richtig);
  writeFileSync(join(wt, HILFE), hilfe);
  git(wt, "add", CODE, HILFE);
  git(wt, "-c", "user.name=probe", "-c", "user.email=probe@example.invalid", "commit", "-qm", "probe-ausgang");
  try {
    execFileSync("ln", ["-s", join(root, "node_modules"), join(wt, "node_modules")]);
  } catch {}
  pw = join(mkdtempSync(join(tmpdir(), "ki-q254-cfg-")), "pw.config.mjs");
  writeFileSync(pw, 'export default { testDir: process.cwd() + "/tests", retries: 0, projects: [{ name: "node", testMatch: /ki-probe-.*\\.spec\\.mjs$/ }, { name: "chromium-iphone", testMatch: /^$/ }] };\n');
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
const pruefen = (diff, regression = REGR) => anwendenIn(wt, diff, [], { pwConfig: pw, regression, abnahme: [], testZeitMs: 120e3 });
const schritt = (r, re) => r.schritte.find((x) => re.test(x[0]));

test("2.54 Regressionstest, der ohne Korrektur nur an einem TypeError scheitert (wie PR #82), wird abgelehnt", async () => {
  test.setTimeout(240_000);
  // liest ein Feld, das es nicht gibt: scheitert ohne UND mit Korrektur an einem TypeError
  const diff = dateiDiff(CODE, fehler, richtig) + dateiDiff(REG, null, regDatei('  expect(art(-120).zeilen[0].art).toBe("ausgabe");'));
  uebungsfehler();
  const r = pruefen(diff);
  expect(r.ok).toBe(false);
  const g = schritt(r, /^Gegentest/);
  expect(g[1]).toBe(false);
  expect(g[2]).toMatch(/falschen Grund.*TypeError/);
  expect(schritt(r, /^Neue Regressionstests bestehen mit Korrektur/)[1]).toBe(false);
  expect(diagnoseFuer(g).kategorie).toBe("test_falscher_grund");
});

test("2.54 Syntaxfehler im neuen Test zählt nie als erfolgreicher Gegentest", async () => {
  test.setTimeout(240_000);
  const diff = dateiDiff(CODE, fehler, richtig) + dateiDiff(REG, null, regDatei('  expect(art(-120).art).toBe("ausgabe";'));
  uebungsfehler();
  const r = pruefen(diff);
  expect(r.ok).toBe(false);
  const g = schritt(r, /^Gegentest/);
  expect(g[1]).toBe(false);
  expect(g[2]).toMatch(/falschen Grund|nicht gefunden/);
});

test("2.54 Statische Testprüfung: fehlende Importdatei, nicht exportierter Name, kein expect, unbekannte Aktion – abgelehnt ohne Testlauf", async () => {
  const fall = (reg) => {
    uebungsfehler();
    return pruefen(dateiDiff(CODE, fehler, richtig) + dateiDiff(REG, null, reg));
  };
  const a = fall(regDatei('  expect(art(-120).art).toBe("ausgabe");', { importZeile: 'import { art } from "./gibt-es-nicht.mjs";' }));
  expect(a.ok).toBe(false);
  expect(schritt(a, /^Neue Tests geprüft/)[2]).toMatch(/existiert nicht/);
  expect(schritt(a, /^Gegentest/)).toBeUndefined(); // nichts ausgeführt
  const b = fall(regDatei('  expect(artX(-120).art).toBe("ausgabe");', { importZeile: 'import { artX } from "./ki-probe-laden.mjs";' }));
  expect(schritt(b, /^Neue Tests geprüft/)[2]).toMatch(/„artX“ wird von tests\/ki-probe-laden\.mjs nicht exportiert/);
  const c = fall(regDatei("  art(-120);"));
  expect(schritt(c, /^Neue Tests geprüft/)[2]).toMatch(/ohne Erwartung/);
  const d = testDateienPruefen(root, dateiDiff("tests/x-ui.spec.mjs", null, 'import { test, expect } from "@playwright/test";\ntest("x-ui Aktion", async ({ page }) => {\n  await page.click(\'button[data-a="gibtEsNichtXyz"]\');\n  await page.click(\'button[data-a="finCsv"]\');\n  expect(1).toBe(1);\n});\n'));
  expect(d.ok).toBe(false);
  expect(d.fehler.map((f) => f.text).join(" ")).toMatch(/gibtEsNichtXyz/);
  expect(d.fehler.map((f) => f.text).join(" ")).not.toMatch(/finCsv/); // vorhandene Aktion ist in Ordnung
  for (const x of [a, b, c]) expect(diagnoseFuer(schritt(x, /^Neue Tests geprüft/)).hinweis).toBeTruthy();
});

test("2.54 Dateiname mit Umlaut: abgelehnt mit verständlicher Diagnose", async () => {
  const p = pruefeVorschlag(dateiDiff(CODE, fehler, richtig) + dateiDiff("tests/fällig-woche.spec.mjs", null, regDatei('  expect(art(-120).art).toBe("ausgabe");')));
  expect(p.ok).toBe(false);
  expect(p.fehler.join(" ")).toMatch(/ungültiger Dateiname.*keine Umlaute/);
  expect(diagnoseFuer(["Umfang und Inhalt geprüft", false, p.fehler.join("; ")]).kategorie).toBe("dateiname");
});

test("2.54 Richtige Lösung mit gültigem Test wird angenommen – alle Schritte einschließlich der neuen", async () => {
  test.setTimeout(240_000);
  const diff = dateiDiff(CODE, fehler, richtig) + dateiDiff(REG, null, regDatei('  expect(art(-120).art).toBe("ausgabe");\n  expect(art(245.5).art).toBe("einnahme");'));
  uebungsfehler();
  const r = pruefen(diff);
  expect(r.schritte.filter((x) => !x[1])).toEqual([]);
  expect(r.ok).toBe(true);
  expect(schritt(r, /^Neue Tests geprüft/)[1]).toBe(true);
  expect(schritt(r, /^Gegentest/)[1]).toBe(true);
  expect(schritt(r, /^Neue Regressionstests bestehen mit Korrektur/)[2]).toMatch(/1 passed/);
  // Bezug: der Test nennt die geänderte Funktion nicht direkt (über die Ladehilfe) – nur Hinweis, kein Ausschluss
  expect(bezugPruefen(wt, diff).funktionen).toContain("kiProbeArt");
});

test("2.54 Falsche Lösung, deren eigener Test nur einen Teil prüft, scheitert am Regressionstest-mit-Korrektur, wenn der Test mehr verlangt", async () => {
  test.setTimeout(240_000);
  const falsch = 'function kiProbeArt(b) {\n  return { art: "ausgabe" };\n}\n';
  const diff = dateiDiff(CODE, fehler, falsch) + dateiDiff(REG, null, regDatei('  expect(art(-120).art).toBe("ausgabe");\n  expect(art(245.5).art).toBe("einnahme");'));
  uebungsfehler();
  const r = pruefen(diff);
  expect(r.ok).toBe(false);
  expect(schritt(r, /^Neue Regressionstests bestehen mit Korrektur/)[1]).toBe(false);
  expect(diagnoseFuer(schritt(r, /^Neue Regressionstests/)).kategorie).toBe("test_mit_korrektur");
  // ab 2.54: der Testschritt nennt den fehlgeschlagenen Test mit Titel (nicht nur die Datei) – für Diagnose und Laufbericht
  expect(schritt(r, /^Tests /)[1]).toBe(false);
  expect(schritt(r, /^Tests /)[2]).toContain("fehlgeschlagen: tests/ki-probe-regression.spec.mjs › ki-probe-regression Lastschrift");
  // keine Steuerzeichen (Farben, Cursorbewegung) in Schrittangaben
  expect(r.schritte.filter((x) => /\x1b/.test(String(x[2])))).toEqual([]);
});

test("2.54 Vertrauenswürdige Auswertung: Codeänderung ohne Testprüfung/Gegentest/Regressionstest gilt nie als Erfolg", async () => {
  const diff = dateiDiff(CODE, fehler, richtig) + dateiDiff(REG, null, regDatei('  expect(art(-120).art).toBe("ausgabe");'));
  const basis = () => ({ stoerung: { id: "q" }, versuche: [], offen: { nr: 1, diff, ursache: "u", wahrscheinlichkeit: 0.8 }, ende: null, abnahme: [] });
  const nurSyntax = testAuswerten(basis(), { nr: 1, ok: true, schritte: [["Syntaxprüfung", true, ""], ["Tests tests/a.spec.mjs", true, "1 passed"]], tests: [] });
  expect(nurSyntax.ende).toBeNull();
  expect(nurSyntax.versuche[0].ok).toBe(false);
  expect(nurSyntax.versuche[0].grund).toMatch(/fehlt im Testergebnis/);
  const voll = testAuswerten(basis(), {
    nr: 1,
    ok: true,
    schritte: [
      ["Neue Tests geprüft (Dateiname, Importe, Erwartungen, Aktionen)", true, ""],
      ["Gegentest: neuer Regressionstest scheitert ohne Korrektur", true, "1 failed"],
      ["Syntaxprüfung", true, ""],
      ["Neue Regressionstests bestehen mit Korrektur", true, "1 passed"],
    ],
    tests: [],
  });
  expect(voll.ende).toBe("korrektur_bereit");
  // gescheiterter Versuch bekommt Kategorie + allgemeinen Hinweis für die Überarbeitung
  const falsch = testAuswerten(basis(), { nr: 1, ok: false, schritte: [["Gegentest: neuer Regressionstest scheitert ohne Korrektur", false, "neuer Test scheitert ohne Korrektur aus einem falschen Grund (technisch: TypeError)"]], tests: [], ausgabe: "TypeError" });
  expect(falsch.vorher.kategorie).toBe("test_falscher_grund");
  // der Laufbericht nennt den Grund mit Einzelheiten (vorher nur den Schrittnamen)
  expect(falsch.versuche[0].grund).toContain("aus einem falschen Grund (technisch: TypeError)");
  expect(falsch.vorher.hinweis).toBe(DIAGNOSE.test_falscher_grund);
  const m = kiAnfrage({ fehlerkennung: "x", titel: "t" }, [{ datei: "js/a.js", gruende: ["g"] }], { teile: [] }, [], falsch.vorher, null);
  expect(m[1].content).toContain("Diagnose (test_falscher_grund)");
});

test("2.54 Grund des Scheiterns: nur fachliche Erwartungsabweichungen zählen", () => {
  expect(fehlschlagGrund("Error: expect(received).toBe(expected)\n\nExpected: \"ausgabe\"\nReceived: \"einnahme\"\n  1 failed").fachlich).toBe(true);
  // Oberflächen-Erwartung mit gefundenem Element (Aufrufprotokoll enthält „waiting for locator“) bleibt fachlich
  expect(fehlschlagGrund("Error: Timed out 5000ms waiting for expect(locator).toContainText(expected)\nLocator: locator('#x')\nExpected substring: \"2 neue\"\nReceived string: \"1 neue\"\nCall log:\n  - waiting for locator('#x')\n").fachlich).toBe(true);
  for (const t of [
    "TypeError: Cannot read properties of undefined (reading 'art')",
    "SyntaxError: missing ) after argument list",
    "Error: Cannot find module './x.mjs'",
    "SyntaxError: The requested module './h.mjs' does not provide an export named 'y'",
    "ReferenceError: FIN_X is not defined",
    "Error: expect(locator).toContainText(expected)\nExpected: \"x\"\nReceived: <element(s) not found>",
    "Error: locator.click: Timeout 30000ms exceeded.",
    "Error: No tests found",
    "Test timeout of 30000ms exceeded.",
    "1 failed",
  ])
    expect(fehlschlagGrund(t).fachlich, t).toBe(false);
});

test("2.54 Erfahrungswissen: allgemein, belegt, ohne Lösungen einzelner Übungen; ungültiges Wissen wird nie verwendet", () => {
  const E = JSON.parse(readFileSync(join(root, "scripts/ki-erfahrung.json"), "utf8"));
  expect(erfahrungPruefen(E)).toEqual({ ok: true, fehler: [] });
  const L = erfahrungLaden();
  expect(L.ok).toBe(true);
  expect(L.regeln.length).toBeGreaterThanOrEqual(5);
  // Merkmale der Übungslösungen (Funktionsnamen, Werte) kommen in keiner Regel vor
  const M = uebungsMerkmale();
  expect(M.has("finParseCsv")).toBe(true);
  for (const r of L.regeln) for (const m of M) expect(r.toLowerCase().includes(m.toLowerCase()), r + " / " + m).toBe(false);
  // eingeschleuste Lösung wird erkannt
  const boes = { regeln: [...E.regeln, { id: "loesung", kategorie: "fachlich", regel: "Bei finParseCsv das Vorzeichen umdrehen, dann ist es richtig gelöst.", belege: ["50458359279"] }] };
  expect(erfahrungPruefen(boes).ok).toBe(false);
  const code = { regeln: [{ id: "code", kategorie: "fachlich", regel: "Schreibe immer const art = b < 0 ? x : y in die Funktion.", belege: ["1234567"] }] };
  expect(erfahrungPruefen(code).fehler.join(" ")).toMatch(/Code/);
  const f = join(mkdtempSync(join(tmpdir(), "ki-erf-")), "e.json");
  writeFileSync(f, JSON.stringify(boes));
  expect(erfahrungLaden(f)).toMatchObject({ ok: false, regeln: [] });
  // Erfahrungen gelangen in die Anfrage
  const m = kiAnfrage({ fehlerkennung: "x", titel: "t" }, [{ datei: "js/a.js", gruende: ["g"] }], { teile: [] }, [], null, null, { erfahrung: L.regeln });
  expect(m[0].content).toContain("Allgemeine Erfahrungen aus früheren Korrekturläufen");
  // Regelbasiertes Lernen: Häufung ohne Regel → Vorschlag; Einzelfall → kein Vorschlag (keine künstliche Vermehrung)
  const A = laeufeAuswerten([{ versuche: [{ ok: false, kategorie: "import" }, { ok: false, kategorie: "import" }, { ok: false, kategorie: "syntax" }], kiAufrufe: 2, neurons: 300 }], E);
  expect(A.vorschlaege.map((v) => v.kategorie)).toEqual(["import"]);
  // Modellwahl aus gemessenen Läufen, mit ehrlicher Datenlage
  const w = modellEmpfehlung(E.modellVerfahren);
  expect(w.empfehlung.modell).toBe("gpt-oss-120b");
  expect(modellEmpfehlung([]).begruendung).toBe("keine Vergleichsdaten");
});

test("2.54 Grund des Scheiterns: farbige Playwright-Ausgabe wird richtig gelesen", () => {
  const farbig = "Error: \x1b[2mexpect(\x1b[22m\x1b[31mreceived\x1b[39m\x1b[2m).\x1b[22mtoBe\x1b[2m(\x1b[22m\x1b[32mexpected\x1b[39m\x1b[2m)\x1b[22m\n\nExpected: \x1b[32m\"ausgabe\"\x1b[39m\nReceived: \x1b[31m\"einnahme\"\x1b[39m";
  expect(fehlschlagGrund(farbig).fachlich).toBe(true);
  expect(fehlschlagGrund("\x1b[31mTypeError\x1b[39m: Cannot read properties of undefined").fachlich).toBe(false);
});

test("2.54 Titel fehlgeschlagener Tests: aus farbiger Ausgabe, ohne Doppelungen, begrenzt; bestandene Läufe ohne Titel", () => {
  const out = "\x1b[31m  1) [chromium-iphone] › tests/kpi-v2.spec.mjs:120:3 › Parallelbetrieb: Tage ─────\x1b[39m\n\n    Error: x\n" +
    "  2) [node] › a.spec.mjs:5:1 › probe b \n  3) [chromium-iphone] › tests/kpi-v2.spec.mjs:120:3 › Parallelbetrieb: Tage ─────\n";
  expect(fehlgeschlageneTests(out)).toEqual(["tests/kpi-v2.spec.mjs › Parallelbetrieb: Tage", "tests/a.spec.mjs › probe b"]);
  expect(fehlgeschlageneTests("  9 passed (3.1s)")).toEqual([]);
  // Zeilenreporter mit Farbe: Cursorbewegung vor der Zeile (ESC[1A ESC[2K)
  expect(fehlgeschlageneTests("\x1b[1A\x1b[2K  1) [node] \x1b[90m›\x1b[39m tests/x.spec.mjs:3:1 › probe c ───")).toEqual(["tests/x.spec.mjs › probe c"]);
  expect(fehlschlagGrund("\x1b[1A\x1b[2KError: expect(received).toBe(expected)\nExpected: 1\nReceived: 2").fachlich).toBe(true);
  const viele = Array.from({ length: 9 }, (_, i) => "  " + (i + 1) + ") [node] › tests/a.spec.mjs:" + (i + 1) + ":1 › probe " + i).join("\n");
  expect(fehlgeschlageneTests(viele)).toHaveLength(5);
});

test("2.54 Übung fehler-6 (echter, behobener Chatfehler nachgestellt): nur Symptom, keine Lösung, kein verräterischer Kommentar", async () => {
  const { uebungLaden } = await import("../scripts/ki-korrektur-ablauf.mjs");
  const { abnahmeLaden } = await import("../scripts/ki-reparatur.mjs");
  const { analysieren } = await import("../scripts/ki-analyse.mjs");
  const U = uebungLaden("fehler-6");
  expect(U).toMatchObject({ ok: true, datei: "js/assistant.js" });
  expect(abnahmeLaden("fehler-6")).toEqual([{ datei: "tests/chat-woche-253.spec.mjs", titel: "Chat-Werkzeug Aufgaben: diese und nächste Woche fällig werden genannt, Überfälliges getrennt" }]);
  // Der Patch stellt den Fehler her und entfernt den Korrekturkommentar – im Übungscode steht kein Hinweis auf die Lösung
  const plus = U.patch.split("\n").filter((z) => /^\+[^+]/.test(z)).join("\n");
  expect(plus).not.toMatch(/Korrektur|Claude|NaN|Zeichenkette/);
  // geänderte Code-Bezeichner (ohne Kommentarzeilen) stehen nicht in der Beschreibung
  const code = (z) => z.filter((l) => !/^[-+]\s*\/\//.test(l));
  const zeilen = code(U.patch.split("\n"));
  const woerter = (z) => new Set(z.join(" ").match(/[A-Za-z_]\w{1,}/g) || []);
  const minus = woerter(zeilen.filter((z) => /^-[^-]/.test(z)));
  const plusW = woerter(zeilen.filter((z) => /^\+[^+]/.test(z)));
  const geaendert = [...minus].filter((w) => !plusW.has(w)).concat([...plusW].filter((w) => !minus.has(w)));
  expect(geaendert.length).toBeGreaterThan(0);
  const text = Object.values(U.stoerung).join(" ");
  for (const w of geaendert) expect(text, "verrät " + w).not.toMatch(new RegExp("\\b" + w + "\\b"));
  expect(text).not.toMatch(/[<>]=?|===|\bfunction\b|\(\)|=>|Math|NaN|Datumsvergleich/);
  // generische Analyse ohne Übungswissen: betroffene Datei unter den ersten drei Kandidaten (kein Zuschnitt auf die Übung)
  const a = analysieren(root, { id: "uebung-fehler-6-1", ...U.stoerung });
  expect(a.kandidaten.slice(0, 3).map((k) => k.datei)).toContain("js/assistant.js");
});
