// 2.57: Toleranz für einheitlich verschobene Einrückung im Suchtext (Lauf 22.12.2026, verbesserung-1, Versuch 1: Block
// inhaltlich exakt, aber jede Zeile 2 Leerzeichen zu tief → „Suchtext nicht im vorhandenen Code gefunden“). Nur Node.
// Der Ersatztext in diesen Tests ist absichtlich bedeutungslos – keine Lösung einer Übung.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { aenderungenZuDiff } from "../scripts/ki-antwort.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const FIN = readFileSync(ROOT + "js/finance.js", "utf8");
const lesen = (p) => (p === "js/rechner.js" ? RECHNER : p === "js/finance.js" ? FIN : null);
const RECHNER = ["function a(x) {", "  if (x) {", "    return 1;", "  }", "  return 2;", "}", "function b(x) {", "  if (x) {", "    return 1;", "  }", "  return 3;", "}", ""].join("\n");
const anw = (datei, suchen, ersetzen) => aenderungenZuDiff(ROOT, [{ art: "ersetzen", datei, suchen, ersetzen }], { erlaubteDateien: [datei], lesen });

test("Echter Fall: Block aus js/finance.js um 2 Leerzeichen zu tief → angenommen, Ersatz um denselben Betrag zurückversetzt", () => {
  const L = FIN.split("\n");
  const i = L.findIndex((z) => z === '  if (a === "finCsvCheck") {');
  expect(i).toBeGreaterThan(0);
  const echt = L.slice(i, i + 11);
  expect(echt[10]).toBe("  }");
  const suchen = echt.map((z) => "  " + z); // so lieferte das Modell den Block
  const ersetzen = ["    // Kennzeichnung", ...suchen];
  const d = anw("js/finance.js", suchen, ersetzen);
  expect(d.ok, JSON.stringify(d.fehler)).toBe(true);
  expect(d.toleranzen).toContain("Einrückung des Suchtexts einheitlich um -2 Leerzeichen angepasst");
  // nur eine Zeile kommt hinzu, mit korrigierter Einrückung; der vorhandene Code bleibt unverändert
  const plus = d.diff.split("\n").filter((z) => /^\+(?!\+\+)/.test(z));
  const minus = d.diff.split("\n").filter((z) => /^-(?!--)/.test(z));
  expect(plus).toEqual(["+  // Kennzeichnung"]);
  expect(minus).toEqual([]);
});

test("Grenzen der Toleranz: ungleiche Verschiebung, anderer Inhalt, Einzelzeile, Tabulator, Mehrdeutigkeit → abgelehnt", () => {
  // exakter Treffer bleibt wie bisher (ohne Toleranzhinweis)
  const ok = anw("js/rechner.js", ["  if (x) {", "    return 1;", "  }", "  return 2;"], ["  return 2;"]);
  expect(ok.ok).toBe(true);
  expect(ok.toleranzen.some((t) => /Einrückung/.test(t))).toBe(false);
  // einheitlich verschoben + eindeutig (return 2 nur in a) → angenommen
  expect(anw("js/rechner.js", ["    if (x) {", "      return 1;", "    }", "    return 2;"], ["    return 4;"]).ok).toBe(true);
  // ungleich verschoben
  const ungleich = anw("js/rechner.js", ["    if (x) {", "     return 1;", "    }", "    return 2;"], ["x"]);
  expect(ungleich).toMatchObject({ ok: false, klasse: "kontext" });
  // Inhalt abweichend (nicht nur Einrückung)
  expect(anw("js/rechner.js", ["    if (y) {", "      return 1;", "    }", "    return 2;"], ["x"]).ok).toBe(false);
  // Einzelzeile: keine Einrückungstoleranz (zu unsicher)
  expect(anw("js/rechner.js", ["      return 3;"], ["x"]).ok).toBe(false);
  // Tabulator statt Leerzeichen
  expect(anw("js/rechner.js", ["\tif (x) {", "\t\treturn 1;"], ["x"]).ok).toBe(false);
  // mehrdeutig (in a und b gleich) → nicht eindeutig
  const zwei = anw("js/rechner.js", ["    if (x) {", "      return 1;", "    }"], ["x"]);
  expect(zwei.ok).toBe(false);
  expect(zwei.fehler.join(" ")).toMatch(/2-mal vor \(nicht eindeutig, Einrückung abweichend\)/);
});
