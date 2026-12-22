// 2.55: Von der Fehlerkorrektur zur kleinen funktionalen Verbesserung (Übung verbesserung-N).
// Prüft ohne Netz und ohne KI: Anforderung und Abnahmekriterien stehen vorher fest; der unabhängige Abnahmetest bleibt für
// die programmierende KI unsichtbar und unveränderbar; ohne bestandene Vorab-Prüfung (Abnahmetest scheitert ohne Änderung
// fachlich) und ohne bestandene Abnahme gilt nichts als Erfolg; die KI-Anfrage ist als Verbesserung formuliert und
// enthält nie den Abnahmetest; Verbesserungsaufträge kommen nur aus festen Übungen, nie vom Agenten.
import { test, expect } from "@playwright/test";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { uebungLaden, stoerungHolen } from "../scripts/ki-korrektur-ablauf.mjs";
import { abnahmeGueltig, pruefeVorschlag, ABNAHME_QUELLE_RE } from "../scripts/ki-korrektur.mjs";
import { abnahmeLaden, testAuswerten } from "../scripts/ki-reparatur.mjs";
import { stoerungLesen, kiAnfrage, analysieren } from "../scripts/ki-analyse.mjs";
import { zweitbewertungErlaubt, zweitAnfrage, zweitAntwortLesen, zweitZusammenfuehren } from "../scripts/ki-zweitbewertung.mjs";

const root = new URL("..", import.meta.url).pathname;
const VERBORGEN = readFileSync(join(root, "scripts/ki-uebung/verbesserung-1.abnahme.spec.mjs"), "utf8");

test("verbesserung-1: Anforderung, Nutzen und vorab festgelegte Abnahmekriterien; kein Patch; Abnahmetest nur als verborgene Quelle", () => {
  const U = uebungLaden("verbesserung-1");
  expect(U).toMatchObject({ ok: true, name: "verbesserung-1", art: "verbesserung", patch: null, datei: null });
  expect(U.stoerung.art).toBe("verbesserung");
  expect(U.stoerung.beschreibung.length).toBeGreaterThan(80);
  expect(U.stoerung.nutzen).toMatch(/\w/);
  // Kriterien nummeriert und vollständig an die KI (sie sind die Anforderung, keine Lösung)
  expect(U.stoerung.erwartet).toMatch(/^1\) .*2\) .*3\) .*4\) .*5\) /);
  expect(U.stoerung.erwartet.length).toBeLessThanOrEqual(600);
  // keine Lösungshinweise: keine Funktions- oder Variablennamen des Programms, kein Code
  const text = Object.values(U.stoerung).join(" ");
  expect(text).not.toMatch(/finParseCsv|finSplit|\blines\b|\bhi\b|=>|===|\bfunction\b|\(\)/);
  // Der Abnahmetest liegt nur unter scripts/ki-uebung/ (für die KI gesperrt) und wird zur Testzeit unter einem gesperrten Namen eingesetzt
  expect(abnahmeLaden("verbesserung-1")).toEqual([{ datei: "tests/ki-abnahme-verbesserung-1.spec.mjs", titel: "Abnahme verbesserung-1: CSV-Meldung nennt die fehlende Spalte und die erkannten Spalten", quelle: "scripts/ki-uebung/verbesserung-1.abnahme.spec.mjs" }]);
  expect(VERBORGEN).toContain("Abnahme verbesserung-1: CSV-Meldung nennt die fehlende Spalte und die erkannten Spalten");
  // der verborgene Test läuft nicht in der normalen Suite (testDir tests/) – er würde heute absichtlich scheitern
  expect(readFileSync(join(root, "playwright.config.mjs"), "utf8")).toMatch(/testDir: "tests"/);
});

test("Verbesserungsübung: unvollständig oder mit Patch → abgelehnt; nur feste Namen; Agent-Störung kann keine Verbesserung erzwingen", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ki-verb-"));
  const gut = { art: "verbesserung", titel: "t", kennung: "a.b", anforderung: "Eine ausreichend lange Anforderung für die Übung.", abnahmekriterien: ["k"], abnahme: [{ quelle: "scripts/ki-uebung/verbesserung-2.abnahme.spec.mjs", titel: "Abnahme" }] };
  const schreib = (o, abn = true) => {
    writeFileSync(join(dir, "verbesserung-2.json"), JSON.stringify(o));
    if (abn) writeFileSync(join(dir, "verbesserung-2.abnahme.spec.mjs"), "//\n");
    else rmSync(join(dir, "verbesserung-2.abnahme.spec.mjs"), { force: true });
  };
  schreib(gut);
  expect(uebungLaden("verbesserung-2", { dir })).toMatchObject({ ok: true, art: "verbesserung" });
  schreib({ ...gut, abnahmekriterien: [] });
  expect(uebungLaden("verbesserung-2", { dir }).ok).toBe(false); // Abnahmekriterien müssen vorher feststehen
  schreib({ ...gut, abnahme: [] });
  expect(uebungLaden("verbesserung-2", { dir }).ok).toBe(false); // ohne unabhängigen Abnahmetest keine Übung
  schreib({ ...gut, abnahme: [{ quelle: "tests/finanzen.spec.mjs", titel: "x" }] });
  expect(uebungLaden("verbesserung-2", { dir }).ok).toBe(false); // nur der eigene verborgene Abnahmetest
  schreib({ ...gut, art: "fehler" });
  expect(uebungLaden("verbesserung-2", { dir }).ok).toBe(false);
  schreib(gut, false);
  expect(uebungLaden("verbesserung-2", { dir }).ok).toBe(false);
  schreib(gut);
  writeFileSync(join(dir, "verbesserung-2.patch"), "--- a/js/a.js\n+++ b/js/a.js\n@@ -1 +1 @@\n-a\n+b\n");
  expect(uebungLaden("verbesserung-2", { dir })).toMatchObject({ ok: false, grund: "Verbesserungsübung darf keinen Patch enthalten" });
  rmSync(dir, { recursive: true, force: true });
  for (const n of ["verbesserung-x", "verbesserung-100", "../verbesserung-1", "verbesserung"]) expect(uebungLaden(n).ok).toBe(false);
  // Störungen (auch vom Agenten) werden nur dann zur Verbesserung, wenn art genau "verbesserung" ist – und dann fehlt die
  // verborgene Abnahme: ohne Vorab-Prüfung wird nie ein Ergebnis als Erfolg gewertet (siehe Test unten)
  expect(stoerungLesen({ id: "abc-1", fehlerkennung: "a.b", art: "Verbesserung!" }).stoerung.art).toBeUndefined();
  expect(stoerungLesen({ id: "abc-1", fehlerkennung: "a.b", art: "verbesserung", nutzen: "n" }).stoerung).toMatchObject({ art: "verbesserung", nutzen: "n" });
  const s = await stoerungHolen({ env: { KK_QUELLE: "eingabe", KK_UEBUNG: "verbesserung-1", KK_BESCHREIBUNG: "Lösung: so geht es", GITHUB_RUN_ID: "1234" }, fetchFn: async () => ({ ok: false }) });
  expect(s).toMatchObject({ ok: true, quelle: "uebung", uebung: "verbesserung-1", stoerung: { id: "uebung-verbesserung-1-1234", art: "verbesserung" } });
  expect(JSON.stringify(s.stoerung)).not.toContain("so geht es"); // freie Eingaben werden bei einer Übung nicht übernommen
});

test("Abnahmetest unveränderbar: nur feste Quellen, Zielname tests/ki-abnahme-* für KI-Vorschläge gesperrt", () => {
  expect(ABNAHME_QUELLE_RE.test("scripts/ki-uebung/verbesserung-1.abnahme.spec.mjs")).toBe(true);
  for (const q of ["scripts/ki-uebung/../x.abnahme.spec.mjs", "scripts/x.abnahme.spec.mjs", "scripts/ki-uebung/fehler-1.abnahme.spec.mjs", "tests/a.spec.mjs"]) expect(abnahmeGueltig([{ quelle: q, titel: "abc" }])).toEqual([]);
  // ein gewöhnlicher Abnahmeeintrag darf nicht auf den reservierten Namen zeigen
  expect(abnahmeGueltig([{ datei: "tests/ki-abnahme-verbesserung-1.spec.mjs", titel: "abc" }])).toEqual([]);
  expect(abnahmeGueltig([{ datei: "tests/finanzen.spec.mjs", titel: "abc" }])).toEqual([{ datei: "tests/finanzen.spec.mjs", titel: "abc" }]);
  // KI-Vorschlag, der den reservierten Abnahmenamen anlegt oder die verborgene Quelle ändert → abgelehnt
  const neu = (p) => "--- /dev/null\n+++ b/" + p + "\n@@ -0,0 +1 @@\n+// x\n";
  expect(pruefeVorschlag(neu("tests/ki-abnahme-verbesserung-1.spec.mjs")).ok).toBe(false);
  expect(pruefeVorschlag("--- a/scripts/ki-uebung/verbesserung-1.abnahme.spec.mjs\n+++ b/scripts/ki-uebung/verbesserung-1.abnahme.spec.mjs\n@@ -1 +1 @@\n-a\n+b\n").ok).toBe(false);
  expect(pruefeVorschlag("--- a/scripts/ki-uebung/verbesserung-1.json\n+++ b/scripts/ki-uebung/verbesserung-1.json\n@@ -1 +1 @@\n-a\n+b\n").ok).toBe(false);
});

test("KI-Anfrage bei einer Verbesserung: als Verbesserungsauftrag mit Kriterien formuliert, ohne verborgenen Abnahmetest; Analyse findet die richtige Datei", () => {
  const U = uebungLaden("verbesserung-1");
  const a = analysieren(root, { id: "uebung-verbesserung-1-1", ...U.stoerung });
  expect(a.ok).toBe(true);
  expect(a.stoerung.art).toBe("verbesserung");
  expect(a.kandidaten.slice(0, 2).map((k) => k.datei)).toContain("js/finance.js");
  const msgs = kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests);
  const sys = msgs[0].content,
    u = msgs[1].content;
  expect(sys).toMatch(/kleine funktionale Verbesserung/);
  expect(sys).toMatch(/erfülle jedes Abnahmekriterium genau/);
  expect(sys).toMatch(/ohne deine Änderung fehlschlägt und mit ihr besteht/);
  expect(sys).not.toMatch(/wahrscheinlichste Ursache der technischen Störung/);
  expect(u).toMatch(/^Verbesserungsauftrag:/);
  expect(u).toContain("Spalte „Datum“ nicht gefunden – erkannte Spalten: <Liste>");
  // nie der verborgene Test, nie seine Daten, nie Übungsdateien
  for (const geheim of ["Druckerei Flyer", "ki-abnahme", "abnahme.spec", "ki-uebung", "Abnahme verbesserung-1"]) expect(u + sys).not.toContain(geheim);
  // Fehlerbehebung bleibt unverändert formuliert
  const f = kiAnfrage({ ...a.stoerung, art: undefined }, a.kandidaten, a.ausschnitte, a.tests);
  expect(f[0].content).toMatch(/wahrscheinlichste Ursache der technischen Störung/);
  expect(f[1].content).toMatch(/^Störung:/);
});

test("Verbesserung gilt nur als Erfolg mit Vorab-Prüfung UND bestandener Abnahme UND allen Pflichtschritten – grüne Tests allein reichen nie", () => {
  const diff = "--- a/js/finance.js\n+++ b/js/finance.js\n@@ -1 +1 @@\n-a\n+b\n--- /dev/null\n+++ b/tests/neu.spec.mjs\n@@ -0,0 +1 @@\n+test\n";
  const Z0 = () => ({ stoerung: { id: "uebung-verbesserung-1-1", art: "verbesserung" }, abnahme: abnahmeLaden("verbesserung-1"), versuche: [], offen: { nr: 1, diff, ursache: "u", wahrscheinlichkeit: 0.8 } });
  const pflicht = [
    ["Neue Tests geprüft (Dateiname, Importe, Erwartungen, Aktionen)", true, ""],
    ["Gegentest: neuer Regressionstest scheitert ohne Korrektur", true, "1 failed"],
    ["Neue Regressionstests bestehen mit Korrektur", true, "1 passed"],
    ["Tests tests/finanzen.spec.mjs", true, "30 passed"],
    ["Fachliche Ergebnisprüfung (Abnahmetest der Übung)", true, "1 passed"],
  ];
  const vorab = ["Abnahmekriterien vorab: Abnahmetest scheitert ohne Änderung fachlich", true, "1 failed"];
  // ohne Vorab-Prüfung: kein Erfolg, obwohl alles andere grün ist
  let Z = testAuswerten(Z0(), { ok: true, schritte: pflicht });
  expect(Z.ende).not.toBe("korrektur_bereit");
  expect(Z.versuche[0].schritte.map((x) => x[0])).toContain("Vorab-Prüfung der Abnahmekriterien fehlt im Testergebnis");
  // Vorab-Prüfung gescheitert (Anforderung schon erfüllt) → kein Erfolg
  Z = testAuswerten(Z0(), { ok: false, schritte: [["Abnahmekriterien vorab: Abnahmetest scheitert ohne Änderung fachlich", false, "Abnahmetest besteht schon ohne Änderung – Anforderung bereits erfüllt, Übung ungültig"]] });
  expect(Z.ende).not.toBe("korrektur_bereit");
  // Abnahme fehlt → kein Erfolg
  Z = testAuswerten(Z0(), { ok: true, schritte: [vorab, ...pflicht.filter((x) => !/^Fachliche/.test(x[0]))] });
  expect(Z.ende).not.toBe("korrektur_bereit");
  // Regressionstest fehlt → kein Erfolg
  Z = testAuswerten(Z0(), { ok: true, schritte: [vorab, ...pflicht.filter((x) => !/^Neue Regressionstests/.test(x[0]))] });
  expect(Z.ende).not.toBe("korrektur_bereit");
  // alles vorhanden und bestanden → Erfolg (Entwurfs-PR möglich, nie Zusammenführung)
  Z = testAuswerten(Z0(), { ok: true, schritte: [vorab, ...pflicht] });
  expect(Z.ende).toBe("korrektur_bereit");
  // Fehlerbehebung (ohne art) braucht die Vorab-Prüfung nicht – unverändertes Verhalten
  const Zf = Z0();
  delete Zf.stoerung.art;
  Zf.abnahme = [];
  expect(testAuswerten(Zf, { ok: true, schritte: pflicht.filter((x) => !/^Fachliche/.test(x[0])) }).ende).toBe("korrektur_bereit");
});

test("Zweitbewertung (beratend): überschreibt nie eine gescheiterte Pflichtprüfung, schont das Kontingent, liest streng", () => {
  // nie über eine gescheiterte verbindliche Prüfung hinweg
  const passt = zweitAntwortLesen('{"urteil":"passt","punkte":[]}');
  expect(passt).toEqual({ gueltig: true, urteil: "passt", punkte: [] });
  const r1 = zweitZusammenfuehren({ ok: false }, passt);
  expect(r1.ok).toBe(false);
  expect(r1.beratend).toBe(true);
  expect(r1.hinweis).toMatch(/ohne Einfluss/);
  // Bedenken stufen ein bestandenes Ergebnis nicht still herab, werden aber ausgewiesen
  const bed = zweitAntwortLesen('Antwort: {"urteil":"bedenken","punkte":[{"art":"randfall","text":"Leere Kopfzeile nicht behandelt"},{"art":"xyz","text":"anderes"}]}');
  expect(bed.urteil).toBe("bedenken");
  expect(bed.punkte.map((p) => p.art)).toEqual(["randfall", "sonstiges"]);
  const r2 = zweitZusammenfuehren({ ok: true }, bed);
  expect(r2.ok).toBe(true);
  expect(r2.hinweis).toMatch(/2 Bedenken/);
  // widersprüchlich („passt“ mit Punkten) → Bedenken; Unlesbares → nie „passt“
  expect(zweitAntwortLesen('{"urteil":"passt","punkte":[{"text":"x fehlt"}]}').urteil).toBe("bedenken");
  for (const kaputt of ["", "passt", "{urteil:passt}", '{"urteil":"ok"}', null])
    expect(zweitAntwortLesen(kaputt)).toEqual({ gueltig: false, urteil: null, punkte: [] });
  expect(zweitZusammenfuehren({ ok: true }, zweitAntwortLesen("Müll")).hinweis).toBe("keine verwertbare Zweitbewertung");
  // höchstens 5 Punkte, je höchstens 200 Zeichen
  const viele = zweitAntwortLesen(JSON.stringify({ urteil: "bedenken", punkte: Array.from({ length: 9 }, () => ({ art: "randfall", text: "y".repeat(500) })) }));
  expect(viele.punkte.length).toBe(5);
  expect(viele.punkte.every((p) => p.text.length === 200)).toBe(true);
  // Kontingent: nur nach bestandener Pflichtprüfung und mit Reserve im kostenlosen Tageskontingent
  expect(zweitbewertungErlaubt({ pflichtOk: false, kiHeute: 0, kiGrenzeTag: 6 }).ok).toBe(false);
  expect(zweitbewertungErlaubt({ pflichtOk: true, kiHeute: 4, kiGrenzeTag: 6 }).ok).toBe(true);
  expect(zweitbewertungErlaubt({ pflichtOk: true, kiHeute: 5, kiGrenzeTag: 6 }).ok).toBe(false);
  expect(zweitbewertungErlaubt({ pflichtOk: true, kiHeute: undefined, kiGrenzeTag: 6 }).ok).toBe(false);
  // Anfrage: keine Lösung erbeten, geschwärzt, nur bestandene Schrittnamen, keine Testausgaben
  const adr = ["kontakt", "beispiel-firma.de"].join("@"); // zur Laufzeit zusammengesetzt (check:sensitive bleibt streng)
  const sch = ["sk", "abcdefghijklmnopqrstuvwxyz0123456789"].join("-"); // ebenso zur Laufzeit zusammengesetzt
  const a = zweitAnfrage({ diff: "+const k = '" + sch + "';\n+// " + adr, anforderung: "Meldung verbessern", kriterien: ["k1"], schritte: [["Syntaxprüfung", true, "ok"], ["Gegentest", false, "geheime Ausgabe"]] });
  expect(a.system).toMatch(/KEINEN Code/);
  expect(a.user).not.toContain(sch);
  expect(a.user).not.toContain(adr);
  expect(a.user).toContain("[GESCHWÄRZT:E-Mail-Adresse]");
  expect(a.user).toContain("[GESCHWÄRZT:Schlüssel/Token]");
  expect(a.user).not.toMatch(/geheime Ausgabe|Gegentest/);
  expect(JSON.parse(a.user).bestandenePruefungen).toEqual(["Syntaxprüfung"]);
});
