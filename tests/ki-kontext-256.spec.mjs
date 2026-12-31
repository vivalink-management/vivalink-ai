// 2.56: Kontextauswahl der KI-Korrektur – Fundstellen aus der Beschreibung (Wörter, zitierte Meldungstexte).
// Anlass (22.12.2026): fehler-6 und verbesserung-1 scheiterten in echten Läufen, weil die Fehler- bzw. Zielstelle gar nicht
// im Kontext stand (das Modell riet Suchtexte in nie gezeigtem Code). Messung auf dem Stand 2.55: 4 von 7 Übungen abgedeckt.
// Diese Tests prüfen nur, welcher Code ausgewählt wird – es geht keine Lösung und kein Hinweis an ein Modell.
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analysieren, ausschnitte, beschreibungsBegriffe, beschreibungsFenster, kiAnfrage, KONTEXT } from "../scripts/ki-analyse.mjs";

const root = process.cwd();
const UEB = join(root, "scripts/ki-uebung");

// Störung genau so, wie der Ablauf sie für eine Übung bildet (scripts/ki-korrektur-ablauf.mjs „stoerung“)
function uebungsStoerung(name) {
  const j = JSON.parse(readFileSync(join(UEB, name + ".json"), "utf8"));
  if (j.art === "verbesserung")
    return { id: "uebung-" + name, art: "verbesserung", fehlerkennung: j.kennung, komponente: j.komponente, titel: j.titel, beschreibung: j.anforderung, nutzen: j.nutzen, erwartet: j.abnahmekriterien.join(" | "), tatsaechlich: j.bisher };
  return { id: "uebung-" + name, ...j };
}
// Ziel- bzw. Fehlerstelle (nur für die Messung): bei fehler-N die geänderten Zeilen des Übungs-Patches, bei verbesserung-N
// die Zeilen mit dem bisherigen Meldungstext
function zielstellen(name, kopie) {
  if (name.startsWith("fehler")) {
    const Z = [];
    let datei = null,
      n = 0;
    for (const l of readFileSync(join(UEB, name + ".patch"), "utf8").split("\n")) {
      if (l.startsWith("+++ b/")) datei = l.slice(6);
      else if (l.startsWith("@@")) n = +/\+(\d+)/.exec(l)[1];
      else if (datei && !l.startsWith("---")) {
        if (l.startsWith("+")) Z.push([datei, n++]);
        else if (!l.startsWith("-")) n++;
      }
    }
    return Z;
  }
  const j = JSON.parse(readFileSync(join(UEB, name + ".json"), "utf8"));
  const msg = /„[^“]+“[^„]*„[^“]+“ nicht gefunden/.exec(j.bisher)[0];
  const Z = [];
  for (const f of readdirSync(join(kopie, "js"))) readFileSync(join(kopie, "js", f), "utf8").split("\n").forEach((z, i) => z.includes(msg) && Z.push(["js/" + f, i + 1]));
  return Z;
}
function kopieMitUebung(name) {
  const d = mkdtempSync(join(tmpdir(), "kontext-256-"));
  for (const o of ["js", "server", "tests", "scripts"]) cpSync(join(root, o), join(d, o), { recursive: true });
  if (name.startsWith("fehler")) execFileSync("git", ["apply", "--unsafe-paths", "--directory=.", join(UEB, name + ".patch")], { cwd: d });
  return d;
}
const ALLE = readdirSync(UEB)
  .filter((f) => /^(fehler|verbesserung)-\d+\.json$/.test(f))
  .map((f) => f.replace(/\.json$/, ""))
  .sort();
// ab 2.57: Die Grundauswahl wurde 2.56 an genau diesen 7 Übungen eingestellt; nur für sie gilt dieser Nachweis.
// Zurückgehaltene Prüffälle (fehler-7, fehler-8; aus echten, behobenen Fehlern, nie zum Einstellen verwendet) messen die
// Übertragbarkeit: Die Grundauswahl deckt sie NICHT ab (Messung 22.12.2026: 0 von 2) – genau dafür gibt es das Verfahren
// „gezielt“ (tests/ki-gezielt-257.spec.mjs). Die Grundauswahl wird absichtlich nicht an den Prüffällen nachgestellt.
// ab 2.60: fehler-7 wurde zur Entwicklung der Verankerung (scripts/ki-verankerung.mjs) ausgewertet → gilt seitdem als
// eingestellt; fehler-9/-10 sind Übungen (freigegeben zum Einstellen). Neue zurückgehaltene Prüffälle: fehler-11
// (Hintergrund-Agent), fehler-12 (Wirkung und Ursache in verschiedenen Dateien), verbesserung-2 (kleine Verbesserung).
// ab 2.61: Der Lauf von fehler-12 (2.60) wurde zur Entwicklung der Sichtbarkeitsprüfung (scripts/ki-testumfang.mjs)
// ausgewertet; die Grundauswahl wurde daran NICHT eingestellt → bleibt zurückgehalten. fehler-7/-10/-12 gelten in der
// Blindtestrunde 2.61 als Wiederholungen (getrennt bewertet). Neue zurückgehaltene Prüffälle: fehler-13 bis fehler-17 und
// verbesserung-3 (docs/BLINDTESTS-261.md).
// ab 2.70: verbesserung-4 (erste Übung „neue Funktion über mehrere Stellen“) – zurückgehalten für die Zeit nach der
// Blindtestrunde 2.61 (docs/VERSUCH-NEUE-FUNKTION.md); nie zum Einstellen der Werkzeuge verwendet.
const EINGESTELLT = ["fehler-1", "fehler-2", "fehler-3", "fehler-4", "fehler-5", "fehler-6", "fehler-7", "fehler-9", "fehler-10", "verbesserung-1"];
const ZURUECKGEHALTEN = ["fehler-8", "fehler-11", "fehler-12", "verbesserung-2", "fehler-13", "fehler-14", "fehler-15", "fehler-16", "fehler-17", "verbesserung-3", "verbesserung-4"];
const UEBUNGEN = EINGESTELLT;
test("2.57 Übungen: jede Übung ist entweder eingestellt oder zurückgehalten (keine ungeprüfte Übung)", () => {
  expect(ALLE).toEqual([...EINGESTELLT, ...ZURUECKGEHALTEN].sort());
});

test("2.56 Messung: in jeder Übung steht die Fehler- bzw. Zielstelle im Kontext der KI (Stand 2.55: 4 von 7)", () => {
  expect(UEBUNGEN.length).toBeGreaterThanOrEqual(7);
  const ergebnis = [];
  for (const name of UEBUNGEN) {
    const d = kopieMitUebung(name);
    try {
      const Z = zielstellen(name, d);
      expect(Z.length, name + ": Zielstelle bestimmbar").toBeGreaterThan(0);
      const a = analysieren(d, uebungsStoerung(name));
      expect(a.ok, name).toBe(true);
      const T = a.ausschnitte.teile.filter((t) => t.text);
      const drin = Z.filter(([f, n]) => T.some((t) => t.datei === f && n >= t.von && n <= t.bis));
      ergebnis.push(name + ": " + drin.length + "/" + Z.length);
      // Grenzen: bisherige Auswahl ≤ maxZeichen, Beschreibungsfenster ≤ Zusatzbudget
      expect(a.ausschnitte.zeichen, name).toBeLessThanOrEqual(KONTEXT.maxZeichen);
      expect(a.ausschnitte.zusatz, name).toBeLessThanOrEqual(KONTEXT.beschreibungZeichen);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }
  expect(ergebnis.filter((e) => !/: (\d+)\/\1$/.test(e)), ergebnis.join(", ")).toEqual([]);
});

test("2.56 Bisherige Auswahl bleibt unverändert: die Beschreibungsfenster kommen nur hinzu", () => {
  const d = kopieMitUebung("fehler-2");
  try {
    const st = uebungsStoerung("fehler-2");
    const a = analysieren(d, st);
    const ohne = ausschnitte(d, a.kandidaten, { ...a.stoerung, titel: "", beschreibung: "", erwartet: "", tatsaechlich: "" }, a._karte);
    // ohne Beschreibung: keine Beschreibungsfenster, gleiche Grundauswahl. Ab 2.60 dürfen Funktionsfenster (passende
    // Funktionsnamen, eigens gekennzeichnet) hinzukommen – nur im Zusatzbudget, nie anstelle der Grundauswahl.
    const fnZeichen = ohne.teile.filter((t) => t.funktion).reduce((n, t) => n + t.text.length, 0);
    expect(ohne.zusatz).toBe(fnZeichen);
    expect(ohne.teile.every((t) => !t.beschreibung)).toBe(true);
    const grund = a.ausschnitte.teile.filter((t) => !t.beschreibung && !t.funktion).map((t) => t.datei + ":" + t.von + "-" + t.bis);
    expect(grund).toEqual(ohne.teile.filter((t) => !t.funktion).map((t) => t.datei + ":" + t.von + "-" + t.bis));
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test("2.56 Fundstellen: zitierter Meldungstext vor Wortzählung; seltene Wörter zählen mehr; Fenster überlappen nicht", () => {
  const BB = beschreibungsBegriffe({ titel: "Import: Meldung unklar", beschreibung: "Beim Import erscheint immer dieselbe Meldung.", tatsaechlich: "Meldung: Spalte „Konto“ nicht gefunden", erwartet: "" });
  expect(BB.folgen).toContain("spalte konto nicht");
  expect(BB.woerter).toContain("meldun");
  const zeilen = [
    ...Array(30).fill("const x = 1;"),
    "// Import Meldung Import Meldung erscheint dieselbe Meldung", // viele Wörter, kein Meldungstext
    ...Array(30).fill("const y = 2;"),
    'if (!k) return { ok: false, error: "Spalte „Konto“ nicht gefunden" };', // Meldungstext
    ...Array(30).fill("const z = 3;"),
  ];
  const W = beschreibungsFenster(zeilen, BB, 5, null, 3);
  expect(W[0].folge).toBe(1);
  expect(W[0].von <= 61 && W[0].bis >= 61).toBe(true);
  for (let i = 1; i < W.length; i++) for (let j = 0; j < i; j++) expect(W[i].von > W[j].bis || W[i].bis < W[j].von).toBe(true);
  // Seltenheit: ein Wort, das in jeder Zeile steht, trägt nichts bei
  const idf = { meldun: 0, import: 5, ersche: 5, dieselb: 5 };
  const b = beschreibungsFenster(["Meldung", "Meldung", "Import erscheint"], { ...BB, folgen: [] }, 0, idf);
  expect(b.mitte).toBe(2);
});

test("2.56 Datenminimierung: Beschreibungsfenster werden geschwärzt und als Daten gekennzeichnet", () => {
  const d = mkdtempSync(join(tmpdir(), "kontext-256-s-"));
  try {
    for (const o of ["js", "server", "tests", "scripts"]) cpSync(join(root, o), join(d, o), { recursive: true });
    // künstliche Zeile mit Kontaktdaten direkt neben einem zitierten Meldungstext
    const f = join(d, "js/finance.js");
    const MAIL = ["test", "firma.de"].join("@"); // zur Laufzeit zusammengesetzt (keine Adresse im Quelltext)
    const t = readFileSync(f, "utf8").replace("Spalten „Datum“ und „Betrag“ nicht gefunden", "Spalten „Datum“ und „Betrag“ nicht gefunden\" /* " + MAIL + " */ + \"");
    execFileSync("node", ["-e", "require('fs').writeFileSync(process.argv[1], process.argv[2])", f, t]);
    const a = analysieren(d, uebungsStoerung("verbesserung-1"));
    const fenster = a.ausschnitte.teile.filter((x) => x.beschreibung);
    expect(fenster.length).toBeGreaterThan(0);
    expect(JSON.stringify(a.ausschnitte.teile)).not.toMatch(/firma\.de/);
    const m = kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests, null, a.muster);
    expect(m[1].content).not.toMatch(/firma\.de/);
    expect(m[1].content).toContain("<<<DATEN");
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});
