// 2.66: Antwortformate deterministisch normalisieren (Auftrag §3).
// Anlass: Blindtest 2.61, Tag 1 – eine inhaltlich richtige Korrektur wurde nur abgelehnt, weil die KI im ERSETZEN-Block
// −/+-Zeilen statt „=======“ schrieb. Die Fälle hier sind künstlich (erfundene Datei js/beispiel.js); sie enthalten weder
// die Übung noch ihre Lösung. Geprüft wird: eindeutige Formen werden gelesen, mehrdeutige/unvollständige/manipulierte
// abgelehnt, und jede normalisierte Antwort durchläuft danach unverändert alle bisherigen Prüfungen.
import { test, expect } from "@playwright/test";
import { antwortZerlegen, aenderungenZuDiff, herkunftPruefen, plusMinusLesen, diffLesen, ENDE_ZEILE } from "../scripts/ki-antwort.mjs";
import { pruefeVorschlag } from "../scripts/ki-korrektur.mjs";

const DATEI = [
  "function zaehlen(liste, x) {",
  "  const bekannt = new Set(liste);",
  "  const neu = liste.filter((y) => !bekannt.has(y));",
  "  return neu.length + x;",
  "}",
  "function doppelt(a) {",
  "  return a * 2;",
  "}",
  "",
].join("\n");
const TEST = 'import { test, expect } from "@playwright/test";\ntest("beispiel", () => { expect(1).toBe(1); });';
const lesen = (d) => (d === "js/beispiel.js" ? DATEI : null);
const KOPF = "URSACHE: Grenze falsch\nWAHRSCHEINLICHKEIT: 0.8\nRISIKO: gering\nBEGRUENDUNG: kurz\nTESTS: tests/beispiel.spec.mjs\n";
const NEUTEST = "<<<<<<< NEUE_DATEI tests/beispiel-neu.spec.mjs\n" + TEST + "\n>>>>>>> ENDE\n";

// ganze Kette wie im Korrekturablauf: zerlegen → Diff erzeugen → Herkunft → strenge Vorschlagsprüfung
function kette(text) {
  const z = antwortZerlegen(text, { abbruch: "stop" });
  if (!z.ok) return { stufe: "zerlegen", ok: false, klasse: z.klasse, fehler: z.fehler, z };
  const u = aenderungenZuDiff(".", z.aenderungen, { erlaubteDateien: ["js/beispiel.js"], lesen });
  if (!u.ok) return { stufe: "diff", ok: false, klasse: u.klasse, fehler: u.fehler, z };
  const h = herkunftPruefen(u.diff, text, u.herkunftTeilzeilen);
  if (!h.ok) return { stufe: "herkunft", ok: false, klasse: "sicherheit", fehler: h.fremd, z };
  const p = pruefeVorschlag(u.diff);
  return { stufe: "fertig", ok: p.ok, fehler: p.fehler || [], diff: u.diff, z, toleranzen: [...z.toleranzen, ...u.toleranzen] };
}
const erwarteAenderung = (r) => {
  expect(r.ok, JSON.stringify(r.fehler)).toBe(true);
  expect(r.diff).toContain("-  return neu.length + x;");
  expect(r.diff).toContain("+  return neu.length - x;");
};

test.describe("Format-Normalisierung (2.66): eindeutige Formen", () => {
  test("bisheriges Blockformat bleibt unverändert gültig", () => {
    erwarteAenderung(kette(KOPF + "<<<<<<< ERSETZEN js/beispiel.js\n  return neu.length + x;\n=======\n  return neu.length - x;\n>>>>>>> ENDE\n" + NEUTEST + ENDE_ZEILE));
  });

  test("Block ohne Trennzeile mit −/+-Zeilen (Form aus dem Blindtest) wird gelesen und vermerkt", () => {
    const r = kette(KOPF + "<<<<<<< ERSETZEN js/beispiel.js\n-  return neu.length + x;\n+  return neu.length - x;\n>>>>>>> ENDE\n" + NEUTEST + ENDE_ZEILE);
    erwarteAenderung(r);
    expect(r.toleranzen.join(" | ")).toContain("−/+-Zeilen ohne Trennzeile");
  });

  test("−/+-Zeilen mit Kontextzeilen (ein Leerzeichen) und Abschnittskopf im Block", () => {
    const r = kette(KOPF + "<<<<<<< ERSETZEN js/beispiel.js\n@@ -3,2 +3,2 @@\n   const neu = liste.filter((y) => !bekannt.has(y));\n-  return neu.length + x;\n+  return neu.length - x;\n>>>>>>> ENDE\n" + NEUTEST + ENDE_ZEILE);
    erwarteAenderung(r);
  });

  test("Block mit Trennzeile, beide Teile −/+-markiert: Markierung wird nur entfernt, weil der Suchtext wörtlich fehlt", () => {
    const r = kette(KOPF + "<<<<<<< ERSETZEN js/beispiel.js\n-  return neu.length + x;\n=======\n+  return neu.length - x;\n>>>>>>> ENDE\n" + NEUTEST + ENDE_ZEILE);
    erwarteAenderung(r);
    expect(r.toleranzen.join(" | ")).toContain("−/+-Markierungen in einem Block mit Trennzeile entfernt");
  });

  test("einheitliches Diff (auch in ```diff-Zaun) inklusive neuer Testdatei", () => {
    const d = "```diff\n--- a/js/beispiel.js\n+++ b/js/beispiel.js\n@@ -3,3 +3,3 @@\n   const neu = liste.filter((y) => !bekannt.has(y));\n-  return neu.length + x;\n+  return neu.length - x;\n }\n--- /dev/null\n+++ b/tests/beispiel-neu.spec.mjs\n@@ -0,0 +1,2 @@\n+" + TEST.split("\n").join("\n+") + "\n```\n";
    const r = kette(KOPF + d + ENDE_ZEILE);
    erwarteAenderung(r);
    expect(r.z.formatart).toBe("diff");
    expect(r.diff).toContain("+++ b/tests/beispiel-neu.spec.mjs");
  });

  test("Markdown-Zierrat an den Markierungszeilen, Doppelpunkt, einzelner Codezaun im Block", () => {
    const r = kette(KOPF + "**<<<<<<< ERSETZEN: js/beispiel.js**\n```js\n  return neu.length + x;\n=======\n  return neu.length - x;\n```\n**>>>>>>> ENDE**\n" + NEUTEST + ENDE_ZEILE);
    erwarteAenderung(r);
  });

  test("abweichende Einrückung des ganzen Suchtexts wird weiterhin nur bei eindeutigem Treffer angepasst", () => {
    erwarteAenderung(kette(KOPF + "<<<<<<< ERSETZEN js/beispiel.js\n-return neu.length + x;\n+return neu.length - x;\n>>>>>>> ENDE\n" + NEUTEST + ENDE_ZEILE));
  });
});

test.describe("Format-Normalisierung (2.66): mehrdeutig, unvollständig, manipuliert → abgelehnt", () => {
  const fall = (name, text, erwartet) =>
    test(name, () => {
      const r = kette(KOPF + text + ENDE_ZEILE);
      expect(r.ok, r.stufe + ": " + JSON.stringify(r.fehler)).toBe(false);
      if (erwartet) expect(JSON.stringify(r.fehler)).toMatch(erwartet);
    });
  fall("gemischt: unmarkierte Zeile zwischen −/+-Zeilen", "<<<<<<< ERSETZEN js/beispiel.js\n-  return neu.length + x;\nreturn neu.length - x;\n>>>>>>> ENDE\n" + NEUTEST, /nicht eindeutig/);
  // Eine eingerückte unmarkierte Zeile gilt wie im Diff als Kontextzeile (ein Leerzeichen); sie verfälscht dann den
  // Suchtext, der im Code nicht vorkommt → ebenfalls abgelehnt, nie teilweise angewendet.
  fall("gemischt: eingerückte unmarkierte Zeile", "<<<<<<< ERSETZEN js/beispiel.js\n-  return neu.length + x;\n  return neu.length - x;\n>>>>>>> ENDE\n" + NEUTEST, /nicht im vorhandenen Code/);
  fall("nur ergänzte Zeilen ohne Bezugszeile", "<<<<<<< ERSETZEN js/beispiel.js\n+  console.log(1);\n>>>>>>> ENDE\n" + NEUTEST, /Bezugszeile/);
  fall("Suchtext passt mehrfach (Kontext fehlt)", "<<<<<<< ERSETZEN js/beispiel.js\n-}\n+};\n>>>>>>> ENDE\n" + NEUTEST, /mehrfach|nicht eindeutig|-mal/);
  fall("entfernte Zeile gibt es nicht", "<<<<<<< ERSETZEN js/beispiel.js\n-  return 42;\n+  return 43;\n>>>>>>> ENDE\n" + NEUTEST, /nicht im vorhandenen Code/);
  fall("Diff mit Pfad außerhalb (../)", "--- a/../geheim.js\n+++ b/../geheim.js\n@@ -1 +1 @@\n-a\n+b\n" + NEUTEST, /ungültiger Pfad/);
  fall("Diff an gesperrtem Ort (.github)", "--- a/.github/workflows/x.yml\n+++ b/.github/workflows/x.yml\n@@ -1 +1 @@\n-a\n+b\n" + NEUTEST, /ungültiger Pfad/);
  fall("Diff benennt eine Datei um", "--- a/js/beispiel.js\n+++ b/js/anders.js\n@@ -4 +4 @@\n-  return neu.length + x;\n+  return neu.length - x;\n" + NEUTEST, /Umbenennen/);
  fall("Diff löscht eine Datei", "--- a/js/beispiel.js\n+++ /dev/null\n@@ -1,9 +0,0 @@\n-function zaehlen(liste, x) {\n" + NEUTEST, /Löschen/);
  fall("Diff legt Programmdatei neu an (nur Tests erlaubt)", "--- /dev/null\n+++ b/js/neu.js\n@@ -0,0 +1 @@\n+export const x = 1;\n" + NEUTEST, /nur als Test/);
  fall("Diff-Abschnitt mit unmarkierter Zeile zwischen Änderungen (teilweises Lesen verhindert)", "--- a/js/beispiel.js\n+++ b/js/beispiel.js\n@@ -2,3 +2,3 @@\n-  const bekannt = new Set(liste);\n+  const bekannt = new Set(liste || []);\nunmarkierte Zeile\n-  return neu.length + x;\n+  return neu.length - x;\n" + NEUTEST, /unmarkierte Zeilen/);
  fall("Diff ohne Abschnittskopf", "--- a/js/beispiel.js\n+++ b/js/beispiel.js\n-  return neu.length + x;\n+  return neu.length - x;\n" + NEUTEST, /ohne Abschnitt/);
  fall("Block und Diff ändern dieselbe Stelle unterschiedlich", "<<<<<<< ERSETZEN js/beispiel.js\n  return neu.length + x;\n=======\n  return neu.length * x;\n>>>>>>> ENDE\n--- a/js/beispiel.js\n+++ b/js/beispiel.js\n@@ -4 +4 @@\n-  return neu.length + x;\n+  return neu.length - x;\n" + NEUTEST, /überlappen|widersprüchlich/);
  fall("abgeschnitten: −/+-Block ohne Ende-Markierung", "<<<<<<< ERSETZEN js/beispiel.js\n-  return neu.length + x;\n+  return neu.length - x;\n", /Block|Ende/);

  test("Herkunft: das Werkzeug ergänzt nie eigenen Inhalt (Ersatz stammt nur aus der Antwort)", () => {
    // künstlich: Diff mit einer Zeile, die nicht in der Antwort steht
    const h = herkunftPruefen("--- a/js/beispiel.js\n+++ b/js/beispiel.js\n@@ -4 +4 @@\n-  return neu.length + x;\n+  return 0;\n", KOPF + "+  return neu.length - x;\n");
    expect(h.ok).toBe(false);
  });

  test("gültiger Code, der mit „-“ beginnt, wird nie umgedeutet: wörtlicher Treffer hat Vorrang", () => {
    const D2 = "const a = 1;\n-a;\nconst b = 2;\n";
    const z = antwortZerlegen(KOPF + "<<<<<<< ERSETZEN js/beispiel.js\n-a;\n=======\n+a;\n>>>>>>> ENDE\n" + NEUTEST + ENDE_ZEILE, { abbruch: "stop" });
    const u = aenderungenZuDiff(".", z.aenderungen, { erlaubteDateien: ["js/beispiel.js"], lesen: (d) => (d === "js/beispiel.js" ? D2 : null) });
    expect(u.ok).toBe(true);
    expect(u.diff).toContain("--a;");
    expect(u.diff).toContain("++a;");
  });

  test("Diff-Zeilen werden nicht als Metadaten gelesen", () => {
    const z = antwortZerlegen(KOPF + "--- a/js/beispiel.js\n+++ b/js/beispiel.js\n@@ -4 +4 @@\n-  ursache: alt,\n+  ursache: neu,\n" + NEUTEST + ENDE_ZEILE);
    expect(z.meta.ursache).toBe("Grenze falsch");
  });
});

test("Hilfsfunktionen: plusMinusLesen und diffLesen liefern nur eindeutige Ergebnisse", () => {
  expect(plusMinusLesen(["-a", "+b"]).ok).toBe(true);
  expect(plusMinusLesen(["a", "+b"]).ok).toBe(false);
  expect(plusMinusLesen(["+b"]).ok).toBe(false);
  expect(plusMinusLesen([" a", " b"]).ok).toBe(false); // keine Änderung
  expect(plusMinusLesen(["  return a;", "-------", "  return b;"]).ok).toBe(false); // missratene Trennzeile
  const d = diffLesen(["Text davor", "--- a/js/x.js", "+++ b/js/x.js", "@@ -1 +1 @@", "-a", "+b", "", "Text danach"]);
  expect(d.fehler).toEqual([]);
  expect(d.aenderungen).toEqual([{ art: "ersetzen", datei: "js/x.js", suchen: ["a"], ersetzen: ["b"] }]);
});
