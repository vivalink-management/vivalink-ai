// 2.60: Fehlerkette 1–9 (js/ci.js ciVorpruefung/ciKette) – wann bekommt die KI einen Korrekturversuch und wann nicht.
// Unterschieden werden echte Fehler, unzuverlässige Tests, Infrastruktur, beabsichtigte Sicherheitssperren, bereits
// behobene, nicht reproduzierbare und doppelte Fehler sowie erfolglose Wiederholungen. Nur künstliche Laufdaten, kein Netz.
import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { ciLage, ciVorpruefung, ciKette, CI_BESTAETIGT } = require("../js/ci.js");

const NOW = Date.parse("2026-12-27T12:00:00Z");
const at = (h) => new Date(NOW - h * 3600e3).toISOString();
const lauf = (id, conclusion, h, sha, name = "Tests") => ({ id, name, status: "completed", conclusion, created_at: at(h), run_number: id, html_url: "https://example.invalid/" + id, head_sha: sha, event: "push" });
const a = (msg, path = "tests/probe.spec.mjs", line = 7) => ({ path, start_line: line, annotation_level: "failure", title: "[node] probe", message: msg });
const det = (A, step = "Tests") => ({ jobs: [{ conclusion: "failure", steps: [{ name: step, conclusion: "failure" }] }], ann: A });

test("Echter, wiederholt roter Fehler: KI-Auftrag zulässig, nur Beobachtung (keine Lösung), Kette bis Stufe 5", () => {
  const l = ciLage({ runs: [lauf(1, "failure", 30, "a1"), lauf(2, "failure", 20, "b2")], details: { 1: det([a("Erwartet 3, erhalten 2")]), 2: det([a("Erwartet 3, erhalten 2")]) } }, NOW);
  const v = ciVorpruefung(l.fehler[0], { lage: l, now: NOW });
  expect(v.ok).toBe(true);
  expect(v.auftrag.fehlerkennung).toBe("ci:tests/probe.spec.mjs:7");
  expect(v.auftrag.beschreibung).toMatch(/weiter rot/);
  const k = ciKette(l.fehler[0], { lage: l, now: NOW });
  expect(k.stufe).toBe(5); // Stufen 0–4 erfüllt, Lösung fehlt noch
  expect(k.stufen.map((s) => s[0])).toEqual(["erkannt", "eingeordnet", "Ursache (Beobachtung)", "priorisiert", "KI-Auftrag", "Lösung", "unabhängige Prüfung", "Entwurfs-PR", "Wirkungsnachweis"]);
});

test("Kein KI-Auftrag für unzuverlässige, behobene, nicht reproduzierbare, Infrastruktur- und Sicherheitsfehler", () => {
  // unzuverlässig: auf demselben Stand rot und grün
  let l = ciLage({ runs: [lauf(1, "failure", 30, "a1"), lauf(2, "success", 29, "a1")], details: { 1: det([a("Zeitüberschreitung")]) } }, NOW);
  expect(ciVorpruefung(l.fehler[0], { lage: l, now: NOW })).toMatchObject({ ok: false, grund: expect.stringMatching(/unzuverlässig|nicht reproduzierbar/) });
  // bestätigt behoben
  l = ciLage({ runs: [lauf(1, "failure", 60, "a1"), ...[2, 3, 4, 5, 6].map((i) => lauf(i, "success", 50 - i, "b" + i))], details: { 1: det([a("Erwartet 3, erhalten 2")]) } }, NOW);
  expect(l.fehler[0].status).toBe("bestaetigt_behoben");
  expect(ciVorpruefung(l.fehler[0], { lage: l, now: NOW })).toMatchObject({ ok: false, grund: expect.stringMatching(/bereits behoben/) });
  expect(CI_BESTAETIGT).toBe(5);
  // seitdem grün auf anderem Stand, zweimal rot → beobachten, nicht reproduzierbar
  l = ciLage({ runs: [lauf(1, "failure", 30, "a1"), lauf(2, "failure", 20, "b2"), lauf(3, "success", 10, "c3")], details: { 1: det([a("x y")]), 2: det([a("x y")]) } }, NOW);
  expect(ciVorpruefung(l.fehler[0], { lage: l, now: NOW }).grund).toMatch(/nicht reproduzierbar/);
  // Infrastruktur (Browser-Installation)
  l = ciLage({ runs: [lauf(1, "failure", 5, "a1")], details: { 1: det([], "Browser installieren") } }, NOW);
  expect(l.fehler[0].art).toBe("infrastruktur");
  expect(ciVorpruefung(l.fehler[0], { lage: l, now: NOW }).grund).toMatch(/Infrastruktur/);
  // beabsichtigte Sicherheitssperre (Prüfung auf vertrauliche Inhalte)
  l = ciLage({ runs: [lauf(1, "failure", 5, "a1"), lauf(2, "failure", 3, "b2")], details: { 1: det([a("check:sensitive meldet vertrauliche Inhalte", "scripts/check-sensitive.mjs", 3)]), 2: det([a("check:sensitive meldet vertrauliche Inhalte", "scripts/check-sensitive.mjs", 3)]) } }, NOW);
  expect(l.fehler[0]).toMatchObject({ absicht: true, korrekturGeeignet: false });
  expect(l.fehler[0].einordnung).toMatch(/Sicherheitssperre/);
  expect(ciVorpruefung(l.fehler[0], { lage: l, now: NOW }).grund).toMatch(/Sicherheitssperre/);
});

test("Doppelt und Wiederholung: gleiche Fundstelle nur einmal, kein erneuter Versuch auf demselben Stand, offener Entwurf wartet", () => {
  const l = ciLage({ runs: [lauf(1, "failure", 30, "a1"), lauf(2, "failure", 20, "b2")], details: { 1: det([a("Erwartet 3, erhalten 2", "tests/p.spec.mjs", 7)]), 2: det([a("Erwartet 3, erhalten 2", "tests/p.spec.mjs", 7), a("anderer Text", "tests/p.spec.mjs", 9)]) } }, NOW);
  expect(l.fehler).toHaveLength(2);
  const [erst, zweit] = l.fehler.sort((x, y) => x.erstmals.localeCompare(y.erstmals));
  expect(ciVorpruefung(erst, { lage: l, now: NOW }).ok).toBe(true);
  expect(ciVorpruefung(zweit, { lage: l, now: NOW })).toMatchObject({ ok: false, doppelt: erst.sig });
  // erfolgloser Versuch vor 1 Stunde auf demselben Stand → gesperrt; nach 3 Tagen bzw. neuem Stand wieder zulässig
  const fehl = [{ at: NOW - 3600e3, ergebnis: "fehlgeschlagen", sha: "b2" }];
  expect(ciVorpruefung(erst, { lage: l, now: NOW, versuche: fehl }).grund).toMatch(/erfolglos/);
  expect(ciVorpruefung(erst, { lage: l, now: NOW + 4 * 864e5, versuche: fehl }).ok).toBe(true);
  // zweimal erfolglos → kein dritter Versuch
  const zwei = [...fehl, { at: NOW - 5 * 864e5, ergebnis: "unsicher", sha: "a1" }];
  expect(ciVorpruefung(erst, { lage: l, now: NOW + 4 * 864e5, versuche: zwei }).grund).toMatch(/zweimal erfolglos/);
  // Entwurfs-PR liegt vor → Stufe 8, kein neuer Auftrag
  const bereit = [{ at: NOW - 3600e3, ergebnis: "korrektur_bereit", pr: 123 }];
  expect(ciVorpruefung(erst, { lage: l, now: NOW, versuche: bereit })).toMatchObject({ ok: false, stufe: 8 });
  expect(ciKette(erst, { lage: l, now: NOW, versuche: bereit }).stufe).toBe(8);
});

test("Wirkungsnachweis erst nach Zusammenführung UND fünfmal grün – ein erledigter Auftrag allein ist kein Nachweis", () => {
  const rot = { runs: [lauf(1, "failure", 60, "a1"), lauf(2, "failure", 55, "a2")], details: { 1: det([a("Erwartet 3, erhalten 2")]), 2: det([a("Erwartet 3, erhalten 2")]) } };
  const V = [{ at: NOW - 50 * 3600e3, ergebnis: "korrektur_bereit", pr: 7, erledigt: true }];
  let l = ciLage(rot, NOW);
  expect(ciKette(l.fehler[0], { lage: l, now: NOW, versuche: V }).stufen[8]).toEqual(["Wirkungsnachweis", false, "noch nicht nachgewiesen"]);
  l = ciLage({ ...rot, runs: [...rot.runs, ...[3, 4, 5, 6, 7].map((i) => lauf(i, "success", 50 - i, "c" + i))] }, NOW);
  const k = ciKette(l.fehler[0], { lage: l, now: NOW, versuche: V });
  expect(k.stufe).toBe(9);
  expect(k.stufen[8][1]).toBe(true);
});
