// ab 2.70: Versuch „neue Funktion über mehrere Stellen“ (verbesserung-4, docs/VERSUCH-NEUE-FUNKTION.md). Zurückgehalten für
// die Zeit nach der Blindtestrunde 2.61. Geprüft wird nur der Rahmen des Versuchs, nie die Lösung:
// – die Übung lädt wie jede Verbesserungsübung (Anforderung, Kriterien, verborgener Abnahmetest, kein Patch);
// – die KI sieht die vollständige Aufgabe (kein Feld wird von stoerungLesen gekürzt – bei verbesserung-3 fehlten 3 Zeichen);
// – der verborgene Abnahmetest liegt außerhalb jeder Quelle der KI (Komponentenkarte, Dateiübersicht) und ist gesperrt;
// – die Zielbereiche sind für KI-Änderungen erlaubt (sonst wäre der Versuch unlösbar), gesperrte Dateien bleiben gesperrt.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { uebungLaden } from "../scripts/ki-korrektur-ablauf.mjs";
import { abnahmeLaden } from "../scripts/ki-reparatur.mjs";
import { stoerungLesen, quellDateien, komponentenKarte, dateiUebersicht } from "../scripts/ki-analyse.mjs";
import { KORREKTUR } from "../scripts/ki-korrektur.mjs";

const root = new URL("..", import.meta.url).pathname;

test("2.70 Versuch: verbesserung-4 lädt als Verbesserungsübung mit verborgenem Abnahmetest", () => {
  const U = uebungLaden("verbesserung-4");
  expect(U).toMatchObject({ ok: true, art: "verbesserung", patch: null });
  const A = abnahmeLaden("verbesserung-4");
  expect(A).toHaveLength(1);
  expect(A[0].datei).toBe("tests/ki-abnahme-verbesserung-4.spec.mjs");
  expect(A[0].titel).toMatch(/^Abnahme verbesserung-4: /);
});

test("2.70 Versuch: die KI erhält die Aufgabe vollständig (kein Feld gekürzt, nichts geschwärzt)", () => {
  const U = uebungLaden("verbesserung-4");
  const r = stoerungLesen({ id: "ueb-verbesserung-4", ...U.stoerung });
  expect(r.ok).toBe(true);
  for (const k of ["titel", "komponente", "beschreibung", "erwartet", "nutzen", "tatsaechlich"]) expect(r.stoerung[k], k).toBe(U.stoerung[k]);
  expect(r.geschwaerzt).toBe(0);
  // alle 5 Abnahmekriterien kommen an
  expect(r.stoerung.erwartet).toMatch(/1\) .*2\) .*3\) .*4\) .*5\) /s);
});

test("2.70 Versuch: verborgener Abnahmetest liegt außerhalb jeder KI-Quelle und ist gesperrt", () => {
  const Q = quellDateien(root);
  expect(Q.some((f) => f.startsWith("scripts/"))).toBe(false);
  const karte = komponentenKarte(root);
  const ueb = dateiUebersicht(root, karte);
  expect(JSON.stringify(ueb)).not.toContain("verbesserung-4");
  expect(KORREKTUR.gesperrt.some((re) => re.test("scripts/ki-uebung/verbesserung-4.abnahme.spec.mjs"))).toBe(true);
  expect(KORREKTUR.gesperrt.some((re) => re.test("tests/ki-abnahme-verbesserung-4.spec.mjs"))).toBe(true);
  // der Text des Abnahmetests steht in keiner Quelldatei der KI
  const kennzeichen = "Abnahme verbesserung-4";
  for (const f of Q) expect(readFileSync(join(root, f), "utf8").includes(kennzeichen), f).toBe(false);
});

test("2.70 Versuch: Zielbereiche (Programmcode der App, Tests) sind für KI-Änderungen erlaubt, Sperren bleiben", () => {
  const erlaubt = (f) => KORREKTUR.erlaubt.some((re) => re.test(f)) && !KORREKTUR.gesperrt.some((re) => re.test(f));
  for (const f of ["js/decide.js", "js/app.js", "tests/entscheidungen.spec.mjs"]) expect(erlaubt(f), f).toBe(true);
  for (const f of ["index.html", "sw.js", "js/actions.js", "js/sync.js", "scripts/ki-korrektur.mjs"]) expect(erlaubt(f), f).toBe(false);
});
