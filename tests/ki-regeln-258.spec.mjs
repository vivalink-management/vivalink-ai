// ab 2.58: Testregeln aus dem tatsächlichen Repository in der Korrekturanfrage (Ursache von fehler-7 am 24.12.: der eigene
// Test importierte eine nicht vorhandene Datei aus js/). Geprüft: Regeln stammen aus dem Repository, sind für jede Aufgabe
// gleich (kein Lösungs- oder Übungsbezug), enthalten nichts Vertrauliches und erreichen die KI-Anfrage.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { testRegeln, kiAnfrage, schwaerzen, REGELN_MAX } from "../scripts/ki-analyse.mjs";
import { vorschlagen } from "../scripts/ki-reparatur.mjs";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");

test("2.58 Testregeln: erlaubte Importe und vorhandene Hilfsfunktionen aus dem Repository, js/ ausdrücklich keine Module", () => {
  const r = testRegeln(root);
  expect(r).toContain('from "@playwright/test"');
  expect(r).toMatch(/js\/ sind KEINE Module/);
  expect(r).toMatch(/page\.evaluate/);
  // jede genannte Hilfsfunktion gibt es in tests/helpers.mjs wirklich
  const helpers = readFileSync(root + "/tests/helpers.mjs", "utf8");
  const genannt = (r.match(/vorhanden: ([^)]*)\)/) || [])[1].split(", ");
  expect(genannt.length).toBeGreaterThan(3);
  for (const n of genannt) expect(helpers, n).toMatch(new RegExp("^export\\s+(async\\s+)?(function|const|let)\\s+" + n.replace(/\$/g, "\\$") + "\\b", "m"));
  expect(schwaerzen(r).geschwaerzt).toBe(0);
  // ab 2.61: Budget gemeinsam mit der Anfrage (REGELN_MAX); die Regeln dürfen dort nie abgeschnitten werden
  expect(REGELN_MAX).toBeLessThanOrEqual(1600);
  expect(r.length).toBeLessThan(REGELN_MAX);
});

test("2.58 Testregeln: für jede Übung gleich – kein Bezug auf Lösung, Fehlerkennung oder Abnahmetest", () => {
  const r = testRegeln(root);
  for (const n of ["fehler-1", "fehler-7", "fehler-8"]) {
    const U = JSON.parse(readFileSync(root + "/scripts/ki-uebung/" + n + ".json", "utf8"));
    expect(r).not.toContain(U.fehlerkennung);
    for (const a of U.abnahme || []) expect(r).not.toContain(a.datei);
    const patch = readFileSync(root + "/scripts/ki-uebung/" + n + ".patch", "utf8");
    const geaendert = patch.split("\n").filter((z) => /^[+-][^+-]/.test(z) && z.trim().length > 12);
    for (const z of geaendert) expect(r).not.toContain(z.slice(1).trim());
  }
});

test("2.58 Korrekturanfrage enthält die Testregeln (Vorschlagsschritt, ohne Ausführung)", async () => {
  const U = JSON.parse(readFileSync(root + "/scripts/ki-uebung/fehler-1.json", "utf8"));
  const gesendet = [];
  await vorschlagen({ root, stoerung: { id: "regeln-test", ...U }, ki: async (m) => (gesendet.push(m), { ok: false, status: 429, fehler: "Kontingent (Testattrappe)" }) });
  expect(gesendet.length).toBe(1);
  const u = gesendet[0].find((m) => m.role === "user").content;
  expect(u).toContain("Testregeln (gelten für jeden neuen Test):");
  expect(u).toMatch(/js\/ sind KEINE Module/);
  // ohne Regeln bleibt die Anfrage wie bisher
  const ohne = kiAnfrage({ fehlerkennung: "x", titel: "t" }, [], { teile: [] }, [], null, null, {});
  expect(ohne[1].content).not.toContain("Testregeln");
});
