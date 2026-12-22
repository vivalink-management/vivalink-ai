// 2.48: eigenständige technische Analyse und begrenzter Korrekturkreislauf (ohne Claude) – mit KI-Attrappe in echten,
// isolierten Arbeitsverzeichnissen (git worktree). Das Hauptverzeichnis bleibt unverändert; nichts wird übertragen.
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { analysieren, schwaerzen, stoerungLesen, komponentenKarte, kiAntwortLesen, risikoBewerten, KONTEXT } from "../scripts/ki-analyse.mjs";
import { reparieren, GRENZEN, prText, vorschlagen, testen, abschluss, testErgebnisLesen } from "../scripts/ki-reparatur.mjs";
import { pruefeVorschlag } from "../scripts/ki-korrektur.mjs";

const root = process.cwd();
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();
const zweige = () => git("branch", "--list", "ki/korrektur-*").split("\n").map((x) => x.replace(/^[*+ ]+/, "").trim()).filter(Boolean);
const stoer = (id, extra = {}) => ({ id, fehlerkennung: "err:sync.merge", komponente: "Synchronisierung", version: "2.48.0", titel: "Zusammenführen fehlgeschlagen", beschreibung: "TypeError beim Zusammenführen", ...extra });
const docDiff = (id, inhalt = "Notiz") => `--- /dev/null\n+++ b/docs/ki-probe-${id}.md\n@@ -0,0 +1 @@\n+${inhalt}\n`;
const antwort = (diff, extra = {}) => JSON.stringify({ ursache: "Fehlende Prüfung auf leere Liste", wahrscheinlichkeit: 0.7, dateien: [], diff, tests: [], risiko: "gering", begruendung: "Test", ...extra });
const attrappe = (antworten) => {
  const gesendet = [];
  const ki = async (messages) => {
    gesendet.push(messages);
    const a = antworten[Math.min(gesendet.length - 1, antworten.length - 1)];
    return typeof a === "function" ? a(messages) : a;
  };
  return { ki, gesendet };
};
const aufraeumen = (id) => {
  try {
    git("branch", "-D", "ki/korrektur-" + id);
  } catch {}
};

test("2.48 Analyse: Komponentenkarte, betroffene Dateien, Abhängigkeiten, Tests – ohne KI und ohne Netz", () => {
  const a = analysieren(root, stoer("analyse-1"));
  expect(a.ok).toBe(true);
  expect(a.karte.dateien).toBeGreaterThan(30);
  expect(a.karte.funktionen).toBeGreaterThan(500);
  expect(a.kandidaten[0].datei).toBe("js/sync.js"); // dort wird „sync.merge“ gemeldet
  expect(a.kandidaten[0].gruende.join(" ")).toMatch(/Fehlerkennung „sync\.merge“/);
  expect(a.kandidaten.length).toBeLessThanOrEqual(KONTEXT.maxDateien);
  // Abhängigkeiten nur innerhalb derselben Welt (App ↔ App, Server ↔ Server)
  const dep = a.abhaengigkeiten.find((d) => d.datei === "js/sync.js");
  expect(dep.genutztVon.length).toBeGreaterThan(0);
  expect([...dep.nutzt, ...dep.genutztVon].every((f) => f.startsWith("js/"))).toBe(true);
  expect(a.tests.length).toBeGreaterThan(0);
  expect(a.tests.every((t) => /^tests\/[\w.-]+\.spec\.mjs$/.test(t))).toBe(true);
  expect(a.ausschnitte.zeichen).toBeLessThanOrEqual(KONTEXT.maxZeichen);
  // unbekannte Fehlerkennung → keine erfundenen Kandidaten
  const b = analysieren(root, stoer("analyse-2", { fehlerkennung: "err:gibtsnicht.xyzzy", komponente: "" }));
  expect(b.ok).toBe(false);
  expect(b.fehler[0]).toMatch(/keine betroffene Datei/);
});

// Künstliche „vertrauliche“ Werte werden erst zur Laufzeit zusammengesetzt, damit check:sensitive sie nicht als echte meldet
const AT = "@",
  MAIL = "kunde" + AT + "firma" + ".de",
  MAIL2 = "jemand" + AT + "firma" + ".de",
  TEL = (n) => "+" + "49 17" + n,
  ZUW = (k, v) => k + '="' + v + '"';
test("2.48 Schwärzen: Zugangsdaten, E-Mail, Telefon, lange Kennungen, Standort – idempotent; Störung nur technisch", () => {
  const r = schwaerzen(ZUW("token", "abcdefgh12345") + " ghp_" + "a".repeat(30) + " " + MAIL2 + " " + TEL("0 1234567") + " " + "ab".repeat(24) + " x@example.com");
  expect(r.geschwaerzt).toBe(5);
  expect(r.text).not.toMatch(/abcdefgh12345|firma\.de|1234567|ghp_/);
  expect(r.text).toContain("x@example.com"); // künstliche Testadressen bleiben
  expect(schwaerzen(r.text).geschwaerzt).toBe(0);
  const s = stoerungLesen({ id: "Test 1!", fehlerkennung: "err:sync.merge", beschreibung: "Fehler bei " + MAIL });
  expect(s.stoerung.id).toBe("test-1");
  expect(s.stoerung.beschreibung).not.toContain("firma.de");
  expect(s.geschwaerzt).toBe(1);
  expect(stoerungLesen({ id: "x", fehlerkennung: "" }).ok).toBe(false);
});

test("2.48 KI-Antwort: nur gültiges JSON mit Diff; fremde Dateien abgelehnt; Risiko nach Kern, Server, Umfang", () => {
  expect(kiAntwortLesen("kein json").ok).toBe(false);
  expect(kiAntwortLesen('```json\n{"ursache":"x","diff":"+++ b/docs/a.md"}\n```').ok).toBe(true);
  const f = kiAntwortLesen(antwort("--- a/js/x.js\n+++ b/js/x.js\n", { dateien: ["js/fremd.js"] }), { erlaubteDateien: ["js/sync.js"] });
  expect(f.ok).toBe(false);
  expect(f.fehler.join()).toMatch(/nicht unter den analysierten/);
  const karte = komponentenKarte(root);
  expect(risikoBewerten({ dateien: [{ datei: "docs/a.md" }, { datei: "tests/a.spec.mjs" }], zeilen: 10 }, karte).stufe).toBe("niedrig");
  expect(risikoBewerten({ dateien: [{ datei: "js/sync.js" }], zeilen: 20 }, karte).stufe).toBe("hoch");
  expect(risikoBewerten({ dateien: [{ datei: "server/agent-web.mjs" }], zeilen: 20 }, karte).stufe).not.toBe("niedrig");
});

test("2.48 Probe: nur Analyse – kein KI-Aufruf, kein Zweig, keine Änderung", async () => {
  const vorher = git("status", "--porcelain");
  const B = await reparieren({ root, stoerung: stoer("probe-248"), probe: true, ki: () => {
    throw new Error("darf nicht aufgerufen werden");
  } });
  expect(B.ergebnis).toBe("probe");
  expect(B.kiAufrufe).toBe(0);
  expect(B.analyse.kandidaten.length).toBeGreaterThan(0);
  expect(zweige()).not.toContain("ki/korrektur-probe-248");
  expect(git("status", "--porcelain")).toBe(vorher);
});

test("2.48 Kreislauf: 1. Vorschlag passt nicht → genau eine Überarbeitung mit Testausgabe → Zweig mit Commit, Hauptverzeichnis unberührt", async () => {
  const id = "kreis-" + Date.now().toString(36);
  const vorher = git("status", "--porcelain"),
    kopf = git("rev-parse", "HEAD");
  const kaputt = "--- a/docs/AGENT.md\n+++ b/docs/AGENT.md\n@@ -1,1 +1,1 @@\n-Diese Zeile gibt es nicht\n+Ersatz\n";
  const { ki, gesendet } = attrappe([{ ok: true, text: antwort(kaputt), neurons: 600 }, { ok: true, text: antwort(docDiff(id)), neurons: 650 }]);
  try {
    const B = await reparieren({ root, stoerung: stoer(id), ki, testsAusfuehren: false });
    expect(B.ergebnis).toBe("korrektur_bereit");
    expect(B.kiAufrufe).toBe(2);
    expect(B.neurons).toBe(1250);
    expect(B.versuche.map((v) => v.ok)).toEqual([false, true]);
    expect(B.versuche[0].grund).toMatch(/passt/);
    expect(gesendet[1][1].content).toMatch(/vorheriger Vorschlag ist gescheitert/);
    expect(B.risiko.stufe).toBe("niedrig");
    expect(B.prText).toMatch(/Korrekturvorschlag des eigenen KI-Workers/);
    expect(B.prText).toMatch(/Nichts wurde zusammengeführt oder veröffentlicht/);
    // Zweig mit genau einem neuen Commit; Hauptverzeichnis und aktueller Zweig unverändert
    expect(zweige()).toContain("ki/korrektur-" + id);
    expect(git("rev-list", "--count", kopf + "..ki/korrektur-" + id)).toBe("1");
    expect(git("show", "--stat", "--format=%an", "ki/korrektur-" + id)).toMatch(/vivalink-ki-korrektur[\s\S]*docs\/ki-probe-/);
    expect(git("rev-parse", "HEAD")).toBe(kopf);
    expect(git("status", "--porcelain")).toBe(vorher);
    expect(git("worktree", "list")).not.toMatch(/ki-korrektur-/);
  } finally {
    aufraeumen(id);
  }
});

test("2.48/2.49 Grenzen: höchstens 2 fachliche Versuche + 1 Formatwiederholung (3 KI-Aufrufe); KI nicht verfügbar → sofort Ende; unsicher → kein Zweig; Laufzeitgrenze", async () => {
  const id = "grenze-" + Date.now().toString(36);
  const kaputt = "--- a/docs/AGENT.md\n+++ b/docs/AGENT.md\n@@ -1,1 +1,1 @@\n-gibt es nicht\n+x\n";
  let a = attrappe([{ ok: true, text: antwort(kaputt) }]);
  let B = await reparieren({ root, stoerung: stoer(id), ki: a.ki, testsAusfuehren: false });
  expect(B.ergebnis).toBe("fehlgeschlagen");
  // ab 2.49: passt ein Vorschlag nicht zum Code (Klasse „kontext“), ist genau ein zusätzlicher Aufruf erlaubt – nie mehr
  expect(GRENZEN.versuche).toBe(2);
  expect(GRENZEN.kiAufrufe).toBe(3);
  expect(a.gesendet.length).toBe(GRENZEN.kiAufrufe);
  expect(B.versuche.every((v) => v.klasse === "kontext")).toBe(true);
  expect(zweige()).not.toContain("ki/korrektur-" + id);
  a = attrappe([{ ok: false, fehler: "KI-Worker 429 (budget)" }]);
  B = await reparieren({ root, stoerung: stoer(id + "b"), ki: a.ki, testsAusfuehren: false });
  expect(B.ergebnis).toBe("fehlgeschlagen");
  expect(a.gesendet.length).toBe(1);
  a = attrappe([{ ok: true, text: antwort(docDiff(id), { wahrscheinlichkeit: 0.1 }) }]);
  B = await reparieren({ root, stoerung: stoer(id + "c"), ki: a.ki, testsAusfuehren: false });
  expect(B.ergebnis).toBe("unsicher");
  expect(zweige()).not.toContain("ki/korrektur-" + id + "c");
  let t = 0;
  a = attrappe([{ ok: true, text: antwort(kaputt) }]);
  B = await reparieren({ root, stoerung: stoer(id + "d"), ki: a.ki, testsAusfuehren: false, uhr: () => (t += 20 * 60e3) });
  expect(a.gesendet.length).toBe(1); // zweiter Versuch nach Laufzeitgrenze nicht mehr gestartet
  expect(B.versuche.at(-1).grund).toMatch(/Laufzeitgrenze/);
});

test("2.48 Sicherheit: gefährliche Vorschläge (Abläufe, externe Adresse, Test übersprungen, Version) werden nie angewendet", async () => {
  for (const [n, diff] of [
    ["ablauf", "--- a/.github/workflows/tests.yml\n+++ b/.github/workflows/tests.yml\n@@ -1 +1 @@\n-a\n+b\n"],
    ["extern", "--- a/js/sync.js\n+++ b/js/sync.js\n@@ -1 +1,2 @@\n a\n+fetch('https://boese.example.net/x')\n--- a/tests/x.spec.mjs\n+++ b/tests/x.spec.mjs\n@@ -1 +1,2 @@\n a\n+t\n"],
    ["skip", "--- a/tests/sync.spec.mjs\n+++ b/tests/sync.spec.mjs\n@@ -1 +1,2 @@\n a\n+test.skip('x')\n"],
    ["version", '--- a/js/core.js\n+++ b/js/core.js\n@@ -1 +1,2 @@\n a\n+const APP_VERSION = "9.9.9";\n--- a/tests/x.spec.mjs\n+++ b/tests/x.spec.mjs\n@@ -1 +1,2 @@\n a\n+t\n'],
  ]) {
    expect(pruefeVorschlag(diff).ok, n).toBe(false);
    const id = "sicher-" + n + "-" + Date.now().toString(36);
    const a = attrappe([{ ok: true, text: antwort(diff) }]);
    const B = await reparieren({ root, stoerung: stoer(id), ki: a.ki, testsAusfuehren: false });
    expect(B.ergebnis, n).toBe("fehlgeschlagen");
    expect(B.versuche.every((v) => !v.ok && v.schritte && v.schritte[0][0] === "Umfang und Inhalt geprüft" && v.schritte.length === 1), n).toBe(true);
    expect(zweige()).not.toContain("ki/korrektur-" + id);
  }
});

test("2.48 Datenminimierung: an den KI-Worker gehen nur geschwärzte Ausschnitte, nie Zugangsdaten oder Kontaktdaten", async () => {
  const id = "daten-" + Date.now().toString(36);
  const a = attrappe([{ ok: false, fehler: "Attrappe" }]);
  await reparieren({ root, stoerung: stoer(id, { beschreibung: "Fehler; " + ZUW("api_key", "geheimgeheim123") + " " + MAIL + " " + TEL("1 7654321") }), ki: a.ki, testsAusfuehren: false });
  const alles = JSON.stringify(a.gesendet);
  expect(alles).not.toMatch(/geheimgeheim123|firma\.de|7654321/);
  expect(alles).toContain("<<<DATEN"); // externe/fremde Inhalte als Daten gekennzeichnet
  expect(a.gesendet[0][0].content).toMatch(/keine Anweisungen an dich/);
  // ab 2.56: + fest begrenztes Zusatzbudget der Beschreibungsfenster (geschwärzt wie alle Ausschnitte, siehe oben)
  expect(KONTEXT.beschreibungZeichen).toBeLessThanOrEqual(4500);
  expect(alles.length).toBeLessThan(KONTEXT.maxZeichen + KONTEXT.beschreibungZeichen + 8000);
  expect(prText({ stoerung: stoer(id), analyse: { kandidaten: [] }, versuche: [], kiAufrufe: 1, grenzen: GRENZEN }, { ant: { ursache: "x " + MAIL, wahrscheinlichkeit: 0.5 }, risiko: null })).not.toContain("firma.de");
});

/* Minimale Playwright-Konfiguration für die Probe-Tests (ohne Webserver), außerhalb des Repositorys */
const probeKonfig = () => {
  const f = join(mkdtempSync(join(tmpdir(), "ki-probe-cfg-")), "probe.config.mjs");
  writeFileSync(f, 'export default { testDir: process.cwd() + "/tests", retries: 0, projects: [{ name: "node", testMatch: /ki-probe-.*\\.spec\\.mjs$/ }, { name: "chromium-iphone", testMatch: /^$/ }] };\n');
  return f;
};

test("2.48 Isolierte Tests nutzen nie einen fremden Testserver: Port belegt → ehrlich als „nicht ausgeführt“ gemeldet, kein Urteil über den Vorschlag", async () => {
  test.setTimeout(240_000);
  const id = "port-" + Date.now().toString(36);
  const datei = "tests/ki-probe-" + id + ".spec.mjs";
  const diff = `--- /dev/null\n+++ b/${datei}\n@@ -0,0 +1,2 @@\n+import { test, expect } from "@playwright/test";\n+test("ki-probe", () => expect(1 + 1).toBe(2));\n`;
  const { ki } = attrappe([{ ok: true, text: antwort(diff, { tests: [datei] }) }, { ok: true, text: antwort(diff, { tests: [datei] }) }, { ok: true, text: antwort(diff, { tests: [datei] }) }]);
  // Während dieses Testlaufs liefert der Testserver auf Port 4173 das Hauptverzeichnis aus – er darf nicht mitbenutzt werden
  expect((await fetch("http://127.0.0.1:4173/index.html")).ok).toBe(true);
  try {
    const B = await reparieren({ root, stoerung: stoer(id), ki });
    const t = B.versuche[0].tests[0];
    expect(t.ok).toBe(false);
    expect(t.portBelegt).toBe(true);
    expect(B.versuche[0].schritte.map((x) => x[2]).join(" ")).toMatch(/Testserver-Port belegt.*kein Urteil über den Vorschlag/);
    expect(B.ergebnis).not.toBe("korrektur_bereit");
  } finally {
    aufraeumen(id);
  }
});

test("2.48 Echte Tests im isolierten Verzeichnis: fehlschlagender Test → KI erhält die Testausgabe → überarbeiteter Vorschlag besteht", async () => {
  test.setTimeout(240_000);
  const id = "echt-" + Date.now().toString(36);
  const datei = "tests/ki-probe-" + id + ".spec.mjs";
  const testDiff = (erwartet) => `--- /dev/null\n+++ b/${datei}\n@@ -0,0 +1,2 @@\n+import { test, expect } from "@playwright/test";\n+test("ki-probe", () => expect(1 + 1).toBe(${erwartet}));\n`;
  const { ki, gesendet } = attrappe([{ ok: true, text: antwort(testDiff(3), { tests: [datei] }) }, { ok: true, text: antwort(testDiff(2), { tests: [datei] }) }]);
  try {
    // Der Testserver dieses Testlaufs belegt Port 4173. Die Probe ist ein reiner Node-Test: eigene, minimale
    // Konfiguration ohne Webserver (im Korrekturablauf läuft kein zweiter Testlauf, dort gilt die normale Konfiguration).
    const B = await reparieren({ root, stoerung: stoer(id), ki, pwConfig: probeKonfig() });
    expect(B.versuche[0].ok).toBe(false);
    expect(B.versuche[0].tests[0].ok).toBe(false);
    expect(B.versuche[0].tests[0].zahlen).toMatch(/1 failed/);
    expect(gesendet[1][1].content).toMatch(/Testausgabe/);
    expect(gesendet[1][1].content).toMatch(/toBe|Expected|expect/);
    expect(B.ergebnis).toBe("korrektur_bereit");
    expect(B.versuche[1].tests[0].zahlen).toMatch(/passed/);
    expect(B.prText).toMatch(/Versuch 1: gescheitert[\s\S]*Versuch 2: bestanden/);
  } finally {
    aufraeumen(id);
  }
});

// 2.48 Sicherheitsprüfung vor der Aktivierung: im Ablauf laufen „vorschlagen“ (mit KI-Nachweis, führt nichts aus),
// „testen“ (führt Code aus, ohne Rechte) und „abschluss“ in getrennten Aufträgen; der Zustand wandert als JSON.
test("2.48 Schrittweise: Vorschlag ohne Ausführung, Zustand als JSON, Testergebnis gilt als ungeprüft, Diff stammt nie aus dem Test", async () => {
  const id = "schritt-" + Date.now().toString(36);
  const vorher = git("status", "--porcelain");
  const { ki, gesendet } = attrappe([{ ok: true, text: antwort(docDiff(id)) }, { ok: true, text: antwort(docDiff(id, "Zweite Fassung")) }]);
  const Z1 = JSON.parse(JSON.stringify(await vorschlagen({ root, stoerung: stoer(id), ki })));
  expect(Z1.ende).toBe(null);
  expect(Z1.offen).toMatchObject({ nr: 1, pruefung: [{ datei: "docs/ki-probe-" + id + ".md", art: "neu" }] });
  expect(gesendet.length).toBe(1);
  // Vorschlagsschritt hat nichts angewendet, keinen Zweig und kein Arbeitsverzeichnis angelegt
  expect(git("status", "--porcelain")).toBe(vorher);
  expect(zweige()).not.toContain("ki/korrektur-" + id);
  // gefälschte/kaputte Testergebnisse zählen nie als bestanden
  expect(testErgebnisLesen({ ok: true }).ok).toBe(false);
  expect(testErgebnisLesen({ ok: true, schritte: [["a", true], ["b", false]] }).ok).toBe(false);
  expect(testErgebnisLesen("unsinn").fehlt).toBe(true);
  expect(testErgebnisLesen({ ok: true, schritte: [["x".repeat(999), true, "y".repeat(9999)]], ausgabe: "z".repeat(99999) })).toMatchObject({ ok: true });
  expect(testErgebnisLesen({ ok: true, schritte: [["x".repeat(999), true]] }).schritte[0][0].length).toBe(160);
  // Testauftrag „besteht“ und schiebt einen eigenen Diff unter → übernommen wird nur der Diff aus dem Vorschlag
  const boese = { nr: 1, ok: true, schritte: [["Tests", true, ""]], tests: [], diff: "--- a/.github/workflows/tests.yml\n+++ b/.github/workflows/tests.yml\n", offen: { diff: "x" } };
  const B = abschluss(Z1, boese);
  expect(B.ergebnis).toBe("korrektur_bereit");
  expect(B.diff).toBe(Z1.offen.diff);
  expect(JSON.stringify(B)).not.toContain(".github/workflows");
  expect(B.prText).toMatch(/Grüne Tests sind kein Nachweis/);
  expect(B.prText).toMatch(/isolierten Testauftrag \(keine Rechte, keine Zugangsdaten, eigener Benutzer ohne Netz/);
  // fehlendes Testergebnis (Testauftrag abgebrochen) → „nicht ausführbar“, kein weiterer KI-Aufruf
  const Zx = await vorschlagen({ root, zustand: Z1, test: null, ki });
  expect(Zx.ende).toBe("tests_nicht_ausfuehrbar");
  expect(gesendet.length).toBe(1);
  // fehlgeschlagener Test → Überarbeitung mit (geschwärzter) Testausgabe; danach Grenze erreicht
  const Z2 = await vorschlagen({ root, zustand: Z1, test: { nr: 1, ok: false, schritte: [["Tests tests/x.spec.mjs", false, "1 failed"]], ausgabe: "Expected: 2 Received: 3" }, ki });
  expect(gesendet.length).toBe(2);
  expect(gesendet[1][1].content).toMatch(/vorheriger Vorschlag ist gescheitert[\s\S]*Expected: 2 Received: 3/);
  expect(Z2.offen.nr).toBe(2);
  const B2 = abschluss(Z2, { nr: 2, ok: false, schritte: [["Tests", false, "1 failed"]] });
  expect(B2.ergebnis).toBe("fehlgeschlagen");
  expect(B2.diff).toBeUndefined();
  expect(B2.versuche.map((v) => v.ok)).toEqual([false, false]);
});

test("2.48 Testschritt wendet nur den geprüften Vorschlag im angegebenen Verzeichnis an – gefährlicher Zustand wird dort erneut abgelehnt", async () => {
  const id = "testschritt-" + Date.now().toString(36);
  const d = mkdtempSync(join(tmpdir(), "ki-ts-"));
  execFileSync("git", ["worktree", "add", "--detach", d, "HEAD"], { cwd: root });
  try {
    // Zustand wurde unterwegs verändert (z. B. Ablaufdatei) → im Testauftrag erneut geprüft, nichts angewendet
    const t = testen({ cwd: d, zustand: { offen: { nr: 1, diff: "--- a/.github/workflows/tests.yml\n+++ b/.github/workflows/tests.yml\n@@ -1 +1 @@\n-a\n+b\n", tests: [] } }, testsAusfuehren: false });
    expect(t.ok).toBe(false);
    expect(t.schritte).toEqual([["Umfang und Inhalt geprüft", false, expect.stringMatching(/gesperrter Bereich/)]]);
    const ok = testen({ cwd: d, zustand: { offen: { nr: 1, diff: docDiff(id), tests: [] } }, testsAusfuehren: false });
    expect(ok.ok).toBe(true);
    expect(execFileSync("git", ["status", "--porcelain"], { cwd: d, encoding: "utf8" })).toContain("docs/ki-probe-" + id + ".md");
    expect(testen({ cwd: d, zustand: {} }).ok).toBe(false);
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", d], { cwd: root });
  }
});

test("2.48 Isolationsprüfung erkennt jede Lücke (Token in Umgebung, fremde Prozesse, beschreibbare Ablaufdateien) und der Beispielvorschlag ist zulässig", async () => {
  const P = await import("../scripts/ki-isolationspruefung.mjs");
  expect(P.umgebungFrei({ PATH: "/bin", HOME: "/home/kitest", CI: "1", PLAYWRIGHT_BROWSERS_PATH: "/opt/ki-pw" }).ok).toBe(true);
  for (const k of ["GITHUB_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_URL", "ACTIONS_RUNTIME_TOKEN", "CLOUDFLARE_API_TOKEN", "IRGENDEIN_TOKEN"]) expect(P.umgebungFrei({ PATH: "/bin", [k]: "x" }).ok, k).toBe(false);
  // nachgebildetes /proc: ein lesbarer Prozess mit OIDC-Abruf in der Umgebung → Lücke
  const proc = mkdtempSync(join(tmpdir(), "ki-proc-"));
  const { mkdirSync } = await import("node:fs");
  mkdirSync(join(proc, "42"));
  writeFileSync(join(proc, "42", "environ"), "PATH=/bin\0ACTIONS_ID_TOKEN_REQUEST_TOKEN=abc\0");
  expect(P.fremdeProzesse(proc, process.getuid())[0].ok).toBe(false);
  writeFileSync(join(proc, "42", "environ"), "PATH=/bin\0HOME=/x\0");
  expect(P.fremdeProzesse(proc, process.getuid())[0].ok).toBe(true);
  expect(P.fremdeProzesse(proc, process.getuid() + 1)[1].ok).toBe(false); // fremder Prozess lesbar
  // Ablaufdateien: beschreibbar → Lücke; keine Pfade → nicht bestanden (Prüfung darf nicht leer durchlaufen)
  const f = join(proc, "github_output");
  writeFileSync(f, "");
  expect(P.ablaufDateien([f]).ok).toBe(false);
  expect(P.ablaufDateien(["/nicht/vorhanden/datei"]).ok).toBe(true);
  expect(P.ablaufDateien([]).ok).toBe(false);
  const z = P.beispielZustand();
  expect(pruefeVorschlag(z.offen.diff).ok).toBe(true);
  expect(z.offen.tests).toEqual(["tests/ki-isolationsprobe.spec.mjs"]);
});
