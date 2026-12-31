// 2.49: robustes Antwortformat zwischen eigenem KI-Worker und Korrekturwerkzeug, Fehlerklassen, Diagnose ohne
// vertrauliche Inhalte, Gegentest des Regressionstests, austauschbare Codemodelle im KI-Worker 1.4.0.
// Alles mit Attrappen und künstlichen Dateien – nichts wird an GitHub oder einen echten KI-Dienst gesendet.
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, symlinkSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { antwortZerlegen, aenderungenZuDiff, diagnose, diagnoseText, protokollSicher, neueTestTitel, ENDE_ZEILE, FORMAT_TEXT } from "../scripts/ki-antwort.mjs";
import { kiAntwortLesen, kiAnfrage, analysieren, schwaerzen, KONTEXT } from "../scripts/ki-analyse.mjs";
import { reparieren, vorschlagen, GRENZEN, kiCodeClient } from "../scripts/ki-reparatur.mjs";
import { pruefeVorschlag, gegentest, anwendenIn } from "../scripts/ki-korrektur.mjs";
import { uebungLaden } from "../scripts/ki-korrektur-ablauf.mjs";
import { stoerungLesen } from "../scripts/ki-analyse.mjs";
import { handleKi, CODE_MODELLE, CODE_STANDARD, antwortLesen, rateVon, KI_VERSION } from "../server/ki-core.mjs";
import { OIDC } from "../server/oidc.mjs";

const root = process.cwd();
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();

/* künstliches Mini-Repository (nur Dateien, kein git nötig) */
function mini(dateien) {
  const d = mkdtempSync(join(tmpdir(), "ki-antwort-"));
  for (const [f, t] of Object.entries(dateien)) {
    mkdirSync(dirname(join(d, f)), { recursive: true });
    writeFileSync(join(d, f), t);
  }
  return d;
}
const RECHNER = ["function summe(a, b) {", "  return a - b;", "}", "", "function doppelt(x) {", "  return x * 2;", "}", ""].join("\n");
const block = (datei, suchen, ersetzen) => ["<<<<<<< ERSETZEN " + datei, ...suchen, "=======", ...ersetzen, ">>>>>>> ENDE"].join("\n");
const neu = (datei, zeilen) => ["<<<<<<< NEUE_DATEI " + datei, ...zeilen, ">>>>>>> ENDE"].join("\n");
const TESTDATEI = ['import { test, expect } from "@playwright/test";', 'test("summe addiert", () => expect(1).toBe(1));'];
const gut = (extra = "") =>
  ["URSACHE: Minus statt Plus in summe", "WAHRSCHEINLICHKEIT: 0.8", "RISIKO: gering", "BEGRUENDUNG: Rechenfehler", "TESTS: tests/rechner.spec.mjs", "", block("js/rechner.js", ["  return a - b;"], ["  return a + b;"]), "", neu("tests/ki-summe.spec.mjs", TESTDATEI), extra, ENDE_ZEILE].join("\n");

test("2.49 Format: Metadaten als Zeilen, Code nur in Blöcken; Werkzeug erzeugt den Diff, den die strenge Prüfung annimmt", () => {
  const z = antwortZerlegen(gut());
  expect(z.ok).toBe(true);
  expect(z.formatart).toBe("bloecke");
  expect(z.meta).toMatchObject({ ursache: "Minus statt Plus in summe", wahrscheinlichkeit: 0.8, tests: ["tests/rechner.spec.mjs"] });
  expect(z.aenderungen.map((a) => [a.art, a.datei])).toEqual([
    ["ersetzen", "js/rechner.js"],
    ["neu", "tests/ki-summe.spec.mjs"],
  ]);
  const d = mini({ "js/rechner.js": RECHNER });
  const u = aenderungenZuDiff(d, z.aenderungen, { erlaubteDateien: ["js/rechner.js"] });
  expect(u.ok).toBe(true);
  expect(u.diff).toMatch(/^--- a\/js\/rechner\.js\n\+\+\+ b\/js\/rechner\.js\n@@ /m);
  expect(u.diff).toMatch(/^-  return a - b;\n\+  return a \+ b;$/m);
  expect(u.diff).toMatch(/^--- \/dev\/null\n\+\+\+ b\/tests\/ki-summe\.spec\.mjs\n@@ -0,0 \+1,2 @@/m);
  // genau die eine Zeile ändert sich – nichts sonst (Formatkorrekturen ändern nie den Inhalt)
  expect(u.diff.split("\n").filter((x) => /^[-+](?![-+])/.test(x))).toEqual(["-  return a - b;", "+  return a + b;", ...TESTDATEI.map((x) => "+" + x)]);
  const p = pruefeVorschlag(u.diff);
  expect(p.ok, p.fehler.join()).toBe(true);
  expect(p.dateien.map((x) => x.datei)).toEqual(["js/rechner.js", "tests/ki-summe.spec.mjs"]);
  expect(neueTestTitel(u.diff)).toEqual([{ datei: "tests/ki-summe.spec.mjs", titel: "summe addiert" }]);
  // Diese Anfrage beschreibt das Format; die Ende-Zeile steht darin
  expect(FORMAT_TEXT).toContain(ENDE_ZEILE);
  expect(FORMAT_TEXT).not.toMatch(/"diff"\s*:/);
});

test("2.49 Typische Formfehler werden sicher toleriert und vermerkt – der Inhalt bleibt Zeichen für Zeichen gleich", () => {
  const roh = ["```text", "**URSACHE:** Minus statt Plus", "- WAHRSCHEINLICHKEIT: 0,7", "Begründung: kurz", "", "<<<<<<< ERSETZEN `js/rechner.js`", "```js", "  return a - b;   ", "```", "=======", "```js", "  return a + b;", "```", ">>>>>>> ENDE", neu("tests/ki-summe.spec.mjs", TESTDATEI), ENDE_ZEILE, "```", "Hinweis danach"].join("\r\n");
  const z = antwortZerlegen(roh);
  expect(z.ok, z.fehler.join()).toBe(true);
  expect(z.meta.wahrscheinlichkeit).toBe(0.7);
  expect(z.toleranzen).toEqual(expect.arrayContaining(["Windows-Zeilenenden", "Markdown-Zierrat um Schlüssel", "Codezaun im Block entfernt", "Pfadangabe bereinigt", "Text nach der Ende-Zeile ignoriert"]));
  const u = aenderungenZuDiff(mini({ "js/rechner.js": RECHNER }), z.aenderungen, { erlaubteDateien: ["js/rechner.js"] });
  expect(u.ok, (u.fehler || []).join()).toBe(true);
  expect(u.toleranzen).toContain("Leerzeichen am Zeilenende des Suchtexts ignoriert");
  // ersetzt wird der ORIGINALTEXT der Datei; die Einrückung muss exakt passen (keine Toleranz)
  expect(u.diff).toMatch(/^-  return a - b;$/m);
  const z2 = antwortZerlegen(gut().replace("  return a - b;\n=======", "    return a - b;\n======="));
  expect(aenderungenZuDiff(mini({ "js/rechner.js": RECHNER }), z2.aenderungen, { erlaubteDateien: ["js/rechner.js"] })).toMatchObject({ ok: false, klasse: "kontext" });
});

test("2.49 Fehlerklassen: leer, abgeschnitten, Format, Kontext, Sicherheit – ungültige oder mehrdeutige Antworten werden abgelehnt", () => {
  expect(antwortZerlegen("")).toMatchObject({ ok: false, klasse: "modell" });
  // mitten im Block abgebrochen
  const ab = gut().split(">>>>>>> ENDE")[0];
  expect(antwortZerlegen(ab)).toMatchObject({ ok: false, klasse: "abgeschnitten", abgeschnitten: true });
  // Ende-Zeile fehlt: ohne Angabe abgeschnitten; meldet der Worker „Längengrenze“ ebenso; meldet er „stop“, nur vermerkt
  const ohneEnde = gut().replace(ENDE_ZEILE, "");
  expect(antwortZerlegen(ohneEnde).klasse).toBe("abgeschnitten");
  expect(antwortZerlegen(gut(), { abbruch: "laenge" }).klasse).toBe("abgeschnitten");
  const stop = antwortZerlegen(ohneEnde, { abbruch: "stop" });
  expect(stop.ok).toBe(true);
  expect(stop.toleranzen.join()).toMatch(/Ende-Zeile fehlt/);
  // Pflichtangaben
  expect(antwortZerlegen(gut().replace(/^URSACHE:.*$/m, ""))).toMatchObject({ ok: false, klasse: "format", fehlend: ["URSACHE"] });
  expect(antwortZerlegen(gut().replace(/^WAHRSCHEINLICHKEIT:.*$/m, "WAHRSCHEINLICHKEIT: hoch")).fehlend).toContain("WAHRSCHEINLICHKEIT");
  const ohneTest = gut().replace(neu("tests/ki-summe.spec.mjs", TESTDATEI), "");
  expect(antwortZerlegen(ohneTest)).toMatchObject({ ok: false, klasse: "format", fehlend: ["Regressionstest"] });
  expect(antwortZerlegen("URSACHE: x\nWAHRSCHEINLICHKEIT: 0.5\n" + ENDE_ZEILE).fehlend).toContain("Änderungsblock");
  // neue Datei außerhalb von tests/ → Sicherheit; Pfad mit .. → ungültig
  expect(antwortZerlegen(gut().replace("NEUE_DATEI tests/ki-summe.spec.mjs", "NEUE_DATEI js/neu.js")).klasse).toBe("sicherheit");
  expect(antwortZerlegen(gut().replace("ERSETZEN js/rechner.js", "ERSETZEN js/../.github/x.yml")).ok).toBe(false);
  // Kontext: nicht gefunden, mehrdeutig, unbekannte Datei, nicht analysierte Datei, vorhandene Datei als „neu“
  const d = mini({ "js/rechner.js": RECHNER + "function c() {\n  return x * 2;\n}\n", "js/fremd.js": "x\n", "tests/ki-summe.spec.mjs": "alt\n" });
  const z = antwortZerlegen(gut());
  const fall = (aen, erlaubt = ["js/rechner.js"]) => aenderungenZuDiff(d, aen, { erlaubteDateien: erlaubt });
  expect(fall([{ art: "ersetzen", datei: "js/rechner.js", suchen: ["gibt es nicht"], ersetzen: ["x"] }])).toMatchObject({ ok: false, klasse: "kontext" });
  const mehr = fall([{ art: "ersetzen", datei: "js/rechner.js", suchen: ["  return x * 2;"], ersetzen: ["  return x * 3;"] }]);
  expect(mehr).toMatchObject({ ok: false, klasse: "kontext" });
  expect(mehr.fehler[0]).toMatch(/2-mal/);
  expect(fall([{ art: "ersetzen", datei: "js/fehlt.js", suchen: ["a"], ersetzen: ["b"] }]).fehler[0]).toMatch(/nicht vorhanden/);
  expect(fall([{ art: "ersetzen", datei: "js/fremd.js", suchen: ["x"], ersetzen: ["y"] }]).fehler[0]).toMatch(/nicht unter den analysierten/);
  expect(fall(z.aenderungen).fehler.join()).toMatch(/existiert bereits/);
  // überlappende Änderungen und Änderungen ohne Wirkung
  expect(fall([{ art: "ersetzen", datei: "js/rechner.js", suchen: ["function summe(a, b) {", "  return a - b;"], ersetzen: ["x"] }, { art: "ersetzen", datei: "js/rechner.js", suchen: ["  return a - b;", "}"], ersetzen: ["y"] }]).klasse).toBe("format");
  expect(fall([{ art: "ersetzen", datei: "js/rechner.js", suchen: ["  return a - b;"], ersetzen: ["  return a - b;"] }]).fehler[0]).toMatch(/ändert nichts/);
});

test("2.49 Ursache des 17.12.: Diff in einer JSON-Zeichenkette mit echten Zeilenumbrüchen ist kein JSON – wird klar als Formatfehler erkannt", () => {
  // so sehen solche Antworten typischerweise aus: unmaskierte Zeilenumbrüche im Feld „diff“
  const kaputt = '{"ursache":"x","wahrscheinlichkeit":0.7,"diff":"--- a/js/rechner.js\n+++ b/js/rechner.js\n@@ -1 +1 @@\n-a\n+b\n","tests":[]}';
  expect(() => JSON.parse(kaputt)).toThrow();
  const r = kiAntwortLesen(kaputt, { root: mini({ "js/rechner.js": RECHNER }) });
  expect(r.ok).toBe(false);
  expect(r.klasse).toBe("format");
  const D = diagnose({ text: kaputt, zerlegung: r.zerlegung, ki: { modell: "@cf/x/y", tokenEin: 3000, tokenAus: 120, abbruch: "stop" }, eingabeZeichen: 11000, versuch: 1 });
  expect(D).toMatchObject({ formatart: "unbekannt", validierung: "abgelehnt", klasse: "format", struktur: { beginntMitKlammer: true }, auszug: null });
  // das alte Format bleibt lesbar, wenn es gültiges JSON ist (z. B. für ältere Attrappen)
  const alt = kiAntwortLesen(JSON.stringify({ ursache: "x", wahrscheinlichkeit: 0.5, diff: "--- /dev/null\n+++ b/docs/a.md\n@@ -0,0 +1 @@\n+a\n" }));
  expect(alt).toMatchObject({ ok: true, diff: expect.stringMatching(/\+\+\+ b\/docs\/a\.md/) });
});

test("2.49 Diagnose: nur technische Metadaten; Auszug nur bei Übung – geschwärzt, begrenzt, ohne Workflow-Befehle", () => {
  const AT = "@";
  const text = gut() + "\n::set-output name=x::böse\n##[error]x\n::add-mask::y\nkontakt " + "kunde" + AT + "firma" + ".de\n" + "\u001b[31m" + "x".repeat(3000);
  const z = antwortZerlegen(text);
  const k = { modell: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", tokenEin: 3500, tokenAus: 410, maxToken: 2000, abbruch: "stop", dauerMs: 8123, neurons: 177 };
  const ohne = diagnose({ text, zerlegung: z, ki: k, eingabeZeichen: 11900, versuch: 1, auszugErlaubt: false, schwaerzen });
  expect(ohne.auszug).toBe(null);
  expect(JSON.stringify(ohne)).not.toMatch(/firma\.de|set-output|Minus statt Plus/);
  expect(ohne).toMatchObject({ modell: k.modell, eingabeZeichen: 11900, eingabeToken: 3500, ausgabeToken: 410, maxToken: 2000, abbruch: "stop", neurons: 177, bloecke: 2, endeZeile: true });
  const mit = diagnose({ text, zerlegung: z, ki: k, eingabeZeichen: 11900, versuch: 1, auszugErlaubt: true, schwaerzen });
  expect(mit.auszug.length).toBeLessThanOrEqual(1200);
  expect(mit.auszug).not.toMatch(/firma\.de|^::|^##\[|\u001b/m);
  expect(mit.auszug).toContain("URSACHE");
  // ohne Schwärzungsfunktion kein Auszug (sichere Schwärzung nicht garantiert → nur Metadaten)
  expect(diagnose({ text, zerlegung: z, ki: k, auszugErlaubt: true }).auszug).toBe(null);
  const t = diagnoseText(mit);
  expect(t).toMatch(/Modell `@cf\/meta\/llama-3\.3-70b-instruct-fp8-fast` · Eingabe 11900 Zeichen \/ 3500 Token · Ausgabe \d+ Zeichen \/ 410 Token \(Grenze 2000\) · Abbruchgrund stop/);
  expect(protokollSicher("::stop-commands::x\n  ::warning::y\n```")).not.toMatch(/^\s*::|```/m);
});

test("2.49 Anfrage: kleiner (≤ 12.000 Zeichen Ausschnitte), Testmuster, Format statt JSON; Überarbeitung ohne Lösungsvorgabe", () => {
  const a = analysieren(root, { id: "anfrage-249", fehlerkennung: "err:sync.merge", komponente: "Synchronisierung", version: "2.49.0", titel: "Zusammenführen fehlgeschlagen" });
  expect(a.ok).toBe(true);
  expect(a.ausschnitte.zeichen).toBeLessThanOrEqual(KONTEXT.maxZeichen);
  expect(KONTEXT.maxZeichen).toBeLessThanOrEqual(12000);
  const m = kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests, null, a.muster);
  const alles = m.map((x) => x.content).join("\n");
  expect(alles).toContain(ENDE_ZEILE);
  expect(alles).toContain("<<<<<<< ERSETZEN");
  expect(alles).not.toMatch(/Antworte ausschließlich mit einem JSON-Objekt/);
  if (a.muster) expect(alles).toContain("Aufbau eines vorhandenen Tests (" + a.muster.datei);
  // ab 2.56: Beschreibungsfenster mit eigenem, fest begrenztem Zusatzbudget (Messung: ohne sie fehlte in 3 von 7 Übungen die
  // Fehler- bzw. Zielstelle); die Grenze der bisherigen Auswahl (oben, ≤ 12.000) bleibt unverändert geprüft
  expect(a.ausschnitte.zusatz).toBeLessThanOrEqual(KONTEXT.beschreibungZeichen);
  expect(KONTEXT.beschreibungZeichen).toBeLessThanOrEqual(4500);
  expect(alles.length).toBeLessThan(KONTEXT.maxZeichen + KONTEXT.beschreibungZeichen + KONTEXT.testMusterZeichen + 6000);
  // Überarbeitung: Fehlerklasse und Gründe des Werkzeugs, keine Lösung
  const f = kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests, { klasse: "format", grund: "Ende-Zeile fehlt" }, a.muster)[1].content;
  expect(f).toMatch(/gescheitert \[format\] \(Ende-Zeile fehlt\)/);
  expect(f).toMatch(/Halte dich genau an das Antwortformat/);
});

test("2.49 Kreislauf: unlesbare erste Antwort → genau eine Formatwiederholung → gültiger Vorschlag; Diagnose je Antwort", async () => {
  const id = "format-" + Date.now().toString(36);
  const kaputt = '{"ursache":"x","diff":"--- a\n+++ b"}';
  const datei = "tests/ki-probe-" + id + ".spec.mjs";
  const gutTest = ["URSACHE: Nur ein Test fehlte", "WAHRSCHEINLICHKEIT: 0.6", "RISIKO: gering", "BEGRUENDUNG: Probe", "", neu(datei, ['import { test, expect } from "@playwright/test";', 'test("probe", () => expect(2).toBe(2));']), ENDE_ZEILE].join("\n");
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), gesendet.length === 1 ? { ok: true, text: kaputt, neurons: 300, abbruch: "stop", modell: "@cf/a/b", tokenEin: 3000, tokenAus: 20 } : { ok: true, text: gutTest, neurons: 320, abbruch: "stop", modell: "@cf/a/b" });
  const Z = await vorschlagen({ root, stoerung: { id, fehlerkennung: "err:sync.merge", komponente: "Synchronisierung", version: "2.49.0" }, ki, auszugErlaubt: false });
  expect(gesendet.length).toBe(2);
  expect(Z.versuche[0]).toMatchObject({ ok: false, klasse: "format" });
  expect(Z.offen).toMatchObject({ nr: 2, pruefung: [{ datei, art: "neu" }] });
  expect(gesendet[1][1].content).toMatch(/gescheitert \[format\]/);
  expect(Z.diagnose.map((d) => [d.versuch, d.validierung, d.auszug])).toEqual([
    [1, "abgelehnt", null],
    [2, "gültig", null],
  ]);
  expect(Z.neurons).toBe(620);
});

test("2.49 Grenze: zwei fachlich gescheiterte Versuche → keine dritte Überarbeitung; KI-Kontingent erschöpft → sofort Ende", async () => {
  // fachlich gescheitert wird hier über ein Testergebnis nachgebildet (Zustand wie zwischen den Aufträgen)
  const id = "grenze249-" + Date.now().toString(36);
  const datei = "tests/ki-probe-" + id + ".spec.mjs";
  // ab 2.65: je Aufruf ein anderer Vorschlag – ein identischer Vorschlag nach einem Fehlschlag wird seit 2.65 ohne Testlauf
  // als Wiederholung zurückgewiesen (eigener Test in ki-wiederholung-265); hier geht es nur um die Grenze der Versuche
  const t = (n) => ["URSACHE: x", "WAHRSCHEINLICHKEIT: 0.6", "", neu(datei, ['import { test, expect } from "@playwright/test";', 'test("probe p' + n + '", () => expect(1).toBe(1));']), ENDE_ZEILE].join("\n");
  let n = 0;
  const ki = async () => (n++, { ok: true, text: t(n), neurons: 100, abbruch: "stop" });
  const st = { id, fehlerkennung: "err:sync.merge", komponente: "Synchronisierung" };
  let Z = await vorschlagen({ root, stoerung: st, ki });
  const fehl = { ok: false, schritte: [["Tests", false, "1 failed"]], tests: [{ tests: [datei], ok: false, zahlen: "1 failed" }], ausgabe: "Expected 2" };
  Z = await vorschlagen({ root, zustand: Z, test: fehl, ki });
  expect(Z.offen.nr).toBe(2);
  Z = await vorschlagen({ root, zustand: Z, test: fehl, ki });
  expect(n).toBe(2);
  expect(Z.ende).toBe("fehlgeschlagen");
  expect(Z.versuche.map((v) => v.klasse)).toEqual(["fachlich", "fachlich"]);
  let m = 0;
  const leer = await vorschlagen({ root, stoerung: { ...st, id: id + "k" }, ki: async () => (m++, { ok: false, status: 429, fehler: "KI-Worker 429 (aufrufe)" }) });
  expect(m).toBe(1);
  expect(leer.versuche[0].klasse).toBe("kontingent");
  expect(GRENZEN.kiAufrufe).toBeLessThanOrEqual(3);
});

/* Gegentest in einem echten, isolierten Arbeitsverzeichnis (git worktree) mit eigener, minimaler Testkonfiguration */
function arbeitskopie() {
  const dir = mkdtempSync(join(tmpdir(), "ki-gegentest-wt-"));
  rmSync(dir, { recursive: true, force: true });
  git("worktree", "add", "-q", "--detach", dir, "HEAD");
  if (!existsSync(join(dir, "node_modules"))) symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
  return dir;
}
const probeKonfig = () => {
  const f = join(mkdtempSync(join(tmpdir(), "ki-probe-cfg-")), "probe.config.mjs");
  writeFileSync(f, 'export default { testDir: process.cwd() + "/tests", retries: 0, projects: [{ name: "node", testMatch: /ki-probe-.*\\.spec\\.mjs$/ }, { name: "chromium-iphone", testMatch: /^$/ }] };\n');
  return f;
};
test("2.49 Gegentest: ein Regressionstest zählt nur, wenn er ohne die Korrektur scheitert", async () => {
  test.setTimeout(240_000);
  const dir = arbeitskopie();
  const id = Date.now().toString(36);
  try {
    // „Fehlerzustand“ nur in dieser Arbeitskopie: eine kleine Programmdatei mit falschem Wert
    writeFileSync(join(dir, "js/ki-probe-" + id + ".js"), "globalThis.kiProbeWert = 1;\n");
    execFileSync("git", ["add", "-N", "js/ki-probe-" + id + ".js"], { cwd: dir });
    const fix = ["--- a/js/ki-probe-" + id + ".js", "+++ b/js/ki-probe-" + id + ".js", "@@ -1 +1 @@", "-globalThis.kiProbeWert = 1;", "+globalThis.kiProbeWert = 2;"].join("\n");
    const tdatei = "tests/ki-probe-" + id + ".spec.mjs";
    const testDiff = (erwartung) => ["--- /dev/null", "+++ b/" + tdatei, "@@ -0,0 +1,3 @@", '+import { test, expect } from "@playwright/test";', '+import "../js/ki-probe-' + id + '.js";', '+test("wert ist korrigiert", () => expect(globalThis.kiProbeWert).toBe(' + erwartung + "));"].join("\n");
    const diff = fix + "\n" + testDiff(2) + "\n";
    expect(pruefeVorschlag(diff).ok).toBe(true);
    const titel = neueTestTitel(diff);
    expect(titel).toEqual([{ datei: tdatei, titel: "wert ist korrigiert" }]);
    const pw = probeKonfig();
    const g = gegentest(dir, diff, titel, { pwConfig: pw });
    expect(g.ok, g.grund).toBe(true);
    expect(g.zahlen).toMatch(/1 failed/);
    // Arbeitskopie danach unverändert (Testdatei entfernt, Programmdatei unberührt)
    expect(existsSync(join(dir, tdatei))).toBe(false);
    expect(readFileSync(join(dir, "js/ki-probe-" + id + ".js"), "utf8")).toBe("globalThis.kiProbeWert = 1;\n");
    // nutzloser Test (besteht auch ohne Korrektur) → abgelehnt
    const nutzlos = fix + "\n" + testDiff("globalThis.kiProbeWert") + "\n";
    const g2 = gegentest(dir, nutzlos, neueTestTitel(nutzlos), { pwConfig: pw });
    expect(g2.ok).toBe(false);
    expect(g2.grund).toMatch(/erkennt den Fehler nicht/);
    // vollständiger Ablauf: Gegentest ✓, danach mit Korrektur bestanden
    const r = anwendenIn(dir, diff, [tdatei], { pwConfig: pw, regression: titel });
    expect(r.schritte.find((x) => /^Gegentest/.test(x[0]))[1]).toBe(true);
    expect(r.schritte.find((x) => /^Tests /.test(x[0]))[1]).toBe(true);
    // Codeänderung ohne erkennbaren neuen Test → Gegentest scheitert ehrlich
    execFileSync("git", ["checkout", "--", "."], { cwd: dir });
    execFileSync("git", ["clean", "-fdq", "-e", "node_modules", "--", "tests"], { cwd: dir });
    writeFileSync(join(dir, "js/ki-probe-" + id + ".js"), "globalThis.kiProbeWert = 1;\n");
    const r2 = anwendenIn(dir, diff, [tdatei], { pwConfig: pw, regression: [] });
    expect(r2.ok).toBe(false);
    expect(r2.schritte.find((x) => /^Gegentest/.test(x[0]))[2]).toMatch(/kein neuer Regressionstest/);
  } finally {
    git("worktree", "remove", "--force", dir);
  }
});

/* ---------- Übungsfälle (2.49) ---------- */
test("2.49 Übungsfälle fehler-1 bis fehler-5: je ein kleiner Fehler in einem anderen Bereich, Beschreibung nur Symptome, Analyse findet Datei und erkennende Tests", () => {
  const root = new URL("..", import.meta.url).pathname;
  // erkennende Testdateien (Kurzname, bewusst ohne Programmpfade): mit dem Fehler scheitern sie, ohne ihn bestehen sie
  const erkennt = { 1: "finanzen", 2: "kpi-v2", 3: "monat", 4: "entscheidungen", 5: "monat" };
  const dateien = new Set();
  for (const n of [1, 2, 3, 4, 5]) {
    const U = uebungLaden("fehler-" + n);
    expect(U, "fehler-" + n).toMatchObject({ ok: true });
    dateien.add(U.datei + ":" + n);
    expect(stoerungLesen({ id: "uebung-fehler-" + n + "-1", ...U.stoerung }).ok).toBe(true);
    // keine Lösungshinweise: Bezeichner, die der Übungsfehler verändert, stehen nicht in der Beschreibung
    const zeilen = U.patch.split("\n");
    const woerter = (z) => new Set((z.join(" ").match(/[A-Za-z_]\w{2,}|\d+/g) || []));
    const minus = woerter(zeilen.filter((z) => /^-[^-]/.test(z)));
    const plus = woerter(zeilen.filter((z) => /^\+[^+]/.test(z)));
    const geaendert = [...minus].filter((w) => !plus.has(w)).concat([...plus].filter((w) => !minus.has(w)));
    const text = Object.values(U.stoerung).join(" ");
    for (const w of geaendert) expect(text, "fehler-" + n + " verrät " + w).not.toMatch(new RegExp("\\b" + w + "\\b"));
    expect(text).not.toMatch(/[<>]=?|===|\bfunction\b|\(\)|=>/);
    // generische Analyse (ohne Wissen über die Übung): betroffene Datei vorn, erkennende Tests ausgewählt
    const a = analysieren(root, { id: "uebung-fehler-" + n + "-1", ...U.stoerung });
    expect(a.kandidaten[0].datei, "fehler-" + n).toBe(U.datei);
    expect(a.tests.some((t) => t.endsWith("/" + erkennt[n] + ".spec.mjs")), "fehler-" + n + ": " + a.tests.join()).toBe(true);
  }
  // mindestens vier verschiedene Programmdateien (Datenverarbeitung, Kennzahlen, Aufgaben/Planung, Geschäftslogik, Anzeige)
  expect(new Set([...dateien].map((x) => x.split(":")[0])).size).toBeGreaterThanOrEqual(4);
});

/* ---------- KI-Worker 1.4.0 ---------- */
const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const NOW = Date.parse("2026-12-18T10:00:00Z");
let schluessel, jwk;
let nr = 0;
test.beforeAll(async () => {
  schluessel = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const j = await crypto.subtle.exportKey("jwk", schluessel.publicKey);
  jwk = { kty: "RSA", kid: "k1", n: j.n, e: j.e, alg: "RS256", use: "sig" };
});
async function jwt() {
  const iat = Math.floor(NOW / 1000) - 10;
  const c = { iss: OIDC.iss, aud: "vivalink-ki", iat, nbf: iat, exp: iat + 300, jti: "lauf249-" + ++nr, repository: "vivalink-management/vivalink-ai", ref: "refs/heads/main", workflow_ref: "vivalink-management/vivalink-ai/.github/workflows/ki-korrektur.yml@refs/heads/main", event_name: "workflow_dispatch", run_id: "1", run_attempt: "1" };
  const k = b64u(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" })),
    i = b64u(JSON.stringify(c));
  return k + "." + i + "." + b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", schluessel.privateKey, new TextEncoder().encode(k + "." + i)));
}
function memStore() {
  const m = new Map();
  return { get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, o) => void m.set(k, JSON.stringify(o)), del: async (k) => void m.delete(k) };
}
const fetchFn = async (url) => {
  if (String(url) !== OIDC.jwks) throw new Error("unerwartet " + url);
  return { ok: true, json: async () => ({ keys: [jwk] }) };
};
function fakeAi(antworten) {
  const calls = [];
  return { calls, run: async (model, input) => (calls.push({ model, input }), antworten.shift()) };
}
const rufe = async (body, opt) => handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: JSON.stringify(body), now: NOW }, { fetchFn, korrekturAktiv: true, ...opt });
const msgs = [
  { role: "system", content: "Regeln" },
  { role: "user", content: "x".repeat(3000) },
];

test("2.49 KI-Worker 1.4.0: feste Modellliste, Antwortformen vereinheitlicht, Token und Abbruchgrund zurück, Verbrauch aus echten Token", async () => {
  expect(KI_VERSION).toMatch(/^1\.(4\.0|5\.0|6\.0|7\.0)$/); // 1.7.0: Denkaufwand auf Anfrage; 1.6.0: Budget 7.200, ohne DeepSeek; 1.5.0: nur Tageszähler im Status
  expect(Object.keys(CODE_MODELLE)).toContain(CODE_STANDARD);
  // jedes erlaubte Modell hat bekannte Neurons-Werte (sonst würde vorsichtig, aber ungenau geschätzt)
  for (const m of Object.keys(CODE_MODELLE)) expect(rateVon(m)[1], m).toBeLessThan(400000 / 1e6);
  // drei Antwortformen
  expect(antwortLesen({ response: "a", usage: { prompt_tokens: 10, completion_tokens: 2000 } }, 2000)).toEqual({ text: "a", abbruch: "laenge", ein: 10, aus: 2000, denken: null });
  expect(antwortLesen({ choices: [{ message: { content: "b" }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 7 } }, 3000)).toEqual({ text: "b", abbruch: "stop", ein: 5, aus: 7, denken: null });
  expect(antwortLesen({ output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: "c" }] }], status: "incomplete", usage: { input_tokens: 1, output_tokens: 2 } }, 5000)).toEqual({ text: "c", abbruch: "laenge", ein: 1, aus: 2, denken: null });
  expect(antwortLesen({}, 100)).toEqual({ text: "", abbruch: "unbekannt", ein: null, aus: null, denken: null });
  // unbekanntes Modell → 400, kein KI-Aufruf
  let ai = fakeAi([]);
  expect((await rufe({ zweck: "code", messages: msgs, modell: "@cf/fremd/teuer" }, { ai, store: memStore() })).status).toBe(400);
  expect((await rufe({ zweck: "code", messages: msgs, modell: { x: 1 } }, { ai, store: memStore() })).status).toBe(400);
  expect(ai.calls.length).toBe(0);
  // gewähltes Modell, eigene Grenze und Zusatzparameter; Antwort mit Metadaten
  ai = fakeAi([{ choices: [{ message: { content: "URSACHE: x" }, finish_reason: "stop" }], usage: { prompt_tokens: 3000, completion_tokens: 500 } }]);
  const store = memStore();
  // ab 1.6.0: DeepSeek (nur mit bezahltem Zahlungsmittel nutzbar) ist nicht mehr wählbar → 400, kein KI-Aufruf
  expect((await rufe({ zweck: "code", messages: msgs, modell: "@cf/deepseek-ai/deepseek-v4.1-flash-1214" }, { ai, store })).status).toBe(400);
  expect(ai.calls.length).toBe(0);
  expect(Object.keys(CODE_MODELLE).some((m) => /deepseek/.test(m))).toBe(false);
  const r = await rufe({ zweck: "code", messages: msgs, modell: "@cf/google/gemma-4-26b-a4b-it" }, { ai, store });
  expect(r.status).toBe(200);
  const j = JSON.parse(r.body);
  expect(ai.calls[0].model).toBe("@cf/google/gemma-4-26b-a4b-it");
  expect(ai.calls[0].input).toMatchObject({ max_tokens: 3000, chat_template_kwargs: { enable_thinking: false } });
  expect(j).toMatchObject({ text: "URSACHE: x", model: "@cf/google/gemma-4-26b-a4b-it", abbruch: "stop", usage: { eingabe: 3000, ausgabe: 500, grenze: 3000 } });
  expect(j.usage.neurons).toBe(Math.ceil(3000 * 0.009091 + 500 * 0.027273));
  // Standard ohne Angabe; Variable CODE_MODELL wirkt nur mit erlaubtem Modell
  ai = fakeAi([{ response: "y", usage: { prompt_tokens: 1, completion_tokens: 1 } }, { response: "z", usage: { prompt_tokens: 1, completion_tokens: 1 } }, { response: "w", usage: { prompt_tokens: 1, completion_tokens: 1 } }]);
  await rufe({ zweck: "code", messages: msgs }, { ai, store: memStore() });
  await rufe({ zweck: "code", messages: msgs }, { ai, store: memStore(), codeModell: "@cf/google/gemma-4-26b-a4b-it" });
  await rufe({ zweck: "code", messages: msgs }, { ai, store: memStore(), codeModell: "@cf/fremd/teuer" });
  expect(ai.calls.map((c) => c.model)).toEqual([CODE_STANDARD, "@cf/google/gemma-4-26b-a4b-it", CODE_STANDARD]);
  // Status nennt das Standardmodell (nur wenn der Korrekturablauf an ist)
  const st = JSON.parse((await handleKi({ method: "GET", path: "/v1/ki/status" }, { ai, store, korrekturAktiv: true })).body);
  expect(st).toMatchObject({ version: KI_VERSION, korrektur: true, codeModell: CODE_STANDARD });
  expect(JSON.parse((await handleKi({ method: "GET", path: "/v1/ki/status" }, { ai, store })).body).codeModell).toBeUndefined();
  // Modellfehler: Art ohne Einzelheiten
  ai = { run: async () => { throw new Error("5006: invalid input"); } };
  const e = JSON.parse((await rufe({ zweck: "code", messages: msgs }, { ai, store: memStore() })).body);
  expect(e).toMatchObject({ error: "unavailable", code: "modell_eingabe" });
});

test("2.49 Tagesgrenzen gelten unverändert für alle Modelle (6 Aufrufe, 2.400 Neurons); Werkzeug sendet das Modell nur auf Wunsch", async () => {
  const store = memStore();
  const ai = fakeAi(Array.from({ length: 10 }, () => ({ response: "x", usage: { prompt_tokens: 1000, completion_tokens: 100 } })));
  const st = [];
  for (let i = 0; i < 7; i++) st.push((await rufe({ zweck: "code", messages: msgs, modell: "@cf/google/gemma-4-26b-a4b-it" }, { ai, store })).status);
  expect(st).toEqual([200, 200, 200, 200, 200, 200, 429]);
  // teures Modell mit großer Grenze: Vorab-Reservierung über dem Teilbudget → 429 ohne Aufruf
  const ai2 = fakeAi([]);
  const big = [{ role: "user", content: "x".repeat(39000) }];
  const store2 = memStore();
  const r1 = await rufe({ zweck: "code", messages: big, modell: "@cf/qwen/qwen2.5-coder-32b-instruct" }, { ai: fakeAi([{ response: "x", usage: { prompt_tokens: 13000, completion_tokens: 2000 } }]), store: store2 });
  expect(r1.status).toBe(200);
  for (let i = 0; i < 3; i++) await rufe({ zweck: "code", messages: big, modell: "@cf/qwen/qwen2.5-coder-32b-instruct" }, { ai: fakeAi([{ response: "x", usage: { prompt_tokens: 13000, completion_tokens: 2000 } }]), store: store2 });
  expect((await rufe({ zweck: "code", messages: big, modell: "@cf/qwen/qwen2.5-coder-32b-instruct" }, { ai: ai2, store: store2 })).status).toBe(429);
  expect(ai2.calls.length).toBe(0);
  // Werkzeug: Modell nur, wenn gesetzt; Metadaten aus der Antwort
  const bodies = [];
  const c = kiCodeClient({ url: "https://ki.invalid/v1/ki/code", oidc: async () => "t", modell: "@cf/openai/gpt-oss-120b", fetchFn: async (u, o) => (bodies.push(JSON.parse(o.body)), { ok: true, status: 200, text: async () => JSON.stringify({ text: "x", model: "@cf/openai/gpt-oss-120b", abbruch: "laenge", usage: { neurons: 9, eingabe: 100, ausgabe: 5000, grenze: 5000 } }) }) });
  const k = await c([{ role: "user", content: "x" }]);
  expect(bodies[0].modell).toBe("@cf/openai/gpt-oss-120b");
  expect(k).toMatchObject({ ok: true, modell: "@cf/openai/gpt-oss-120b", abbruch: "laenge", tokenEin: 100, tokenAus: 5000, maxToken: 5000, neurons: 9 });
  const c2 = kiCodeClient({ url: "https://ki.invalid/v1/ki/code", oidc: async () => "t", fetchFn: async (u, o) => (bodies.push(JSON.parse(o.body)), { ok: false, status: 429, text: async () => '{"error":"aufrufe"}' }) });
  expect(await c2([{ role: "user", content: "x" }])).toMatchObject({ ok: false, status: 429 });
  expect("modell" in bodies[1]).toBe(false);
});
