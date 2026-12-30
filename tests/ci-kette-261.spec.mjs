// 2.61: Vorbereitung der automatischen Korrekturkette (KI_KORREKTUR_AUTO bleibt aus): kein doppelter Auftrag und kein
// Auftrag ohne ausreichendes Kontingent. Die bestehenden Gründe (Infrastruktur, behoben, unzuverlässig, doppelt) gehen vor.
// Auch unvollständige und manipulierte Kontingentangaben. Nur künstliche Laufdaten, kein Netz.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { ciLage, ciVorpruefung, ciKontingent, CI_AUFRUFE_JE_LAUF } = require("../js/ci.js");

const NOW = Date.parse("2026-12-27T12:00:00Z");
const at = (h) => new Date(NOW - h * 3600e3).toISOString();
const lauf = (id, conclusion, h, sha, name = "Tests") => ({ id, name, status: "completed", conclusion, created_at: at(h), run_number: id, html_url: "https://example.invalid/" + id, head_sha: sha, event: "push" });
const a = (msg, path = "tests/probe.spec.mjs", line = 7) => ({ path, start_line: line, annotation_level: "failure", title: "[node] probe", message: msg });
const det = (A, step = "Tests") => ({ jobs: [{ conclusion: "failure", steps: [{ name: step, conclusion: "failure" }] }], ann: A });
const echt = () => ciLage({ runs: [lauf(1, "failure", 30, "a1"), lauf(2, "failure", 20, "b2")], details: { 1: det([a("Erwartet 3, erhalten 2")]), 2: det([a("Erwartet 3, erhalten 2")]) } }, NOW);
const genug = { codeHeute: 0, codeGrenze: 6, laeufeHeute: 0, laeufeGrenze: 3 };

test("2.61 Doppelter Auftrag: läuft oder wartet bereits ein Auftrag zu derselben Fehlerkennung, kein zweiter", () => {
  const l = echt();
  const f = l.fehler[0];
  expect(ciVorpruefung(f, { lage: l, now: NOW, kontingent: genug }).ok).toBe(true);
  const v = ciVorpruefung(f, { lage: l, now: NOW, kontingent: genug, laufend: ["ci:tests/probe.spec.mjs:7"] });
  expect(v).toMatchObject({ ok: false, grund: expect.stringMatching(/doppelter Auftrag/) });
  // anderer Fehler läuft: kein Hindernis
  expect(ciVorpruefung(f, { lage: l, now: NOW, kontingent: genug, laufend: ["ci:tests/anders.spec.mjs:1"] }).ok).toBe(true);
});

test("2.61 Kontingent: Tagesgrenze der Läufe und der Code-Aufrufe; Grenzwerte genau, nichts wird erhöht", () => {
  const l = echt();
  const f = l.fehler[0];
  expect(ciVorpruefung(f, { lage: l, now: NOW, kontingent: { ...genug, laeufeHeute: 3 } })).toMatchObject({ ok: false, ressource: true, grund: expect.stringMatching(/Tagesgrenze der Korrekturläufe erreicht \(3\/3\)/) });
  expect(CI_AUFRUFE_JE_LAUF).toBe(3);
  expect(ciVorpruefung(f, { lage: l, now: NOW, kontingent: { ...genug, codeHeute: 4 } })).toMatchObject({ ok: false, ressource: true, grund: expect.stringMatching(/reicht heute nicht/) });
  expect(ciVorpruefung(f, { lage: l, now: NOW, kontingent: { ...genug, codeHeute: 3 } }).ok).toBe(true); // genau 3 übrig
  const k = { ...genug, codeHeute: 2 };
  ciVorpruefung(f, { lage: l, now: NOW, kontingent: k });
  expect(k).toEqual({ ...genug, codeHeute: 2 }); // nur gelesen
});

test("2.61 Automatischer Start: unbekanntes, unvollständiges oder manipuliertes Kontingent → warten; von Hand unverändert", () => {
  const l = echt();
  const f = l.fehler[0];
  expect(ciVorpruefung(f, { lage: l, now: NOW }).ok).toBe(true); // von Hand wie 2.60
  expect(ciVorpruefung(f, { lage: l, now: NOW, auto: true })).toMatchObject({ ok: false, grund: expect.stringMatching(/Kontingent unbekannt/) });
  for (const k of [{ codeHeute: 0 }, { ...genug, codeGrenze: "viel" }, { ...genug, laeufeGrenze: null }, { ...genug, codeHeute: undefined }]) expect(ciVorpruefung(f, { lage: l, now: NOW, auto: true, kontingent: k }).ok, JSON.stringify(k)).toBe(false);
  // negative/übergroße Grenzen erhöhen nichts: erschöpfte Läufe bleiben erschöpft
  expect(ciKontingent({ codeHeute: -100, codeGrenze: 6, laeufeHeute: 3, laeufeGrenze: 3 }, true).ok).toBe(false);
  expect(ciVorpruefung(f, { lage: l, now: NOW, auto: true, kontingent: genug }).ok).toBe(true);
});

test("2.61 Vorrang: Infrastruktur und bereits behobene Fehler werden vor dem Kontingent abgelehnt", () => {
  const infra = ciLage({ runs: [lauf(1, "failure", 30, "a1"), lauf(2, "failure", 20, "b2")], details: { 1: det([a("E: Could not get lock /var/lib/dpkg/lock-frontend", ".github", 1)], "Browser installieren"), 2: det([a("E: Could not get lock /var/lib/dpkg/lock-frontend", ".github", 1)], "Browser installieren") } }, NOW);
  expect(infra.fehler[0].art).toBe("infrastruktur");
  expect(ciVorpruefung(infra.fehler[0], { lage: infra, now: NOW, kontingent: genug, auto: true })).toMatchObject({ ok: false, grund: expect.stringMatching(/^Infrastruktur/) });
  const behoben = ciLage({ runs: [lauf(1, "failure", 90, "a1"), ...[2, 3, 4, 5, 6].map((i) => lauf(i, "success", 80 - i, "c" + i))], details: { 1: det([a("Erwartet 3, erhalten 2")]) } }, NOW);
  expect(ciVorpruefung(behoben.fehler[0], { lage: behoben, now: NOW, kontingent: { ...genug, laeufeHeute: 9 } })).toMatchObject({ ok: false, grund: expect.stringMatching(/bereits behoben/) });
});

test("2.61 KI_KORREKTUR_AUTO bleibt aus: der tägliche Start wirkt nur mit beiden Schaltern; kein Schalter im Repository gesetzt", () => {
  const wf = readFileSync(new URL("../.github/workflows/ki-korrektur.yml", import.meta.url), "utf8");
  expect(wf).toContain("vars.KI_KORREKTUR_AUTO == '1'");
  // Schalter nur als Repository-Variable (vars.), nie im Ablauf selbst gesetzt (Kommentare ausgenommen)
  const code = wf.split("\n").filter((z) => !/^\s*#/.test(z)).join("\n");
  expect(code).not.toMatch(/^\s*KI_KORREKTUR_AUTO\s*:/m);
});
