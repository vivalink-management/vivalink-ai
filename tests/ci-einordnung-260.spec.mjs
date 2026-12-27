// 2.60: Einordnung der Prüflauf-Fehler (js/ci.js) – Lücken, die die Mutationsprüfung der neuen Übungen zeigte:
// (1) wiederholt auf verschiedenen Programmständen rot, danach grün → kein „unzuverlässiger Test“, sondern beobachten;
// (2) ein offener Testfehler der Priorität 2 erscheint als Befund auf der Startseite (nicht nur Priorität 1).
// Nur künstliche Laufdaten, kein Netz.
import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { ciLage, ciBefund } = require("../js/ci.js");

const NOW = Date.parse("2026-12-27T12:00:00Z");
const at = (h) => new Date(NOW - h * 3600e3).toISOString();
const lauf = (id, name, conclusion, h, sha, event = "push") => ({ id, name, status: "completed", conclusion, created_at: at(h), run_number: id, html_url: "https://example.invalid/" + id, head_sha: sha, event });
const ann = (msg) => ({ path: "tests/probe.spec.mjs", start_line: 7, annotation_level: "failure", title: "[chromium-iphone] probe", message: msg });
const daten = (runs, fehl) => ({ runs, details: Object.fromEntries(fehl.map((id) => [id, { jobs: [{ conclusion: "failure", steps: [{ name: "Tests", conclusion: "failure" }] }], ann: [ann("Erwartet 3, erhalten 2")] }])) });

test("Zweimal auf verschiedenen Ständen rot, danach grün: kein unzuverlässiger Test, Status beobachten", () => {
  const l = ciLage(daten([lauf(1, "Tests", "failure", 30, "a1"), lauf(2, "Tests", "failure", 20, "b2"), lauf(3, "Tests", "success", 10, "c3")], [1, 2]), NOW);
  expect(l.fehler).toHaveLength(1);
  expect(l.fehler[0]).toMatchObject({ art: "test", anzahl: 2, unzuverlaessig: false, status: "beobachten", gruenDanach: 1 });
  expect(l.fehler[0].einordnung).toMatch(/wieder grün – beobachten/);
  // Gegenprobe: einmal rot, danach grün → unzuverlässig (wie bisher)
  const e = ciLage(daten([lauf(1, "Tests", "failure", 30, "a1"), lauf(3, "Tests", "success", 10, "c3")], [1]), NOW);
  expect(e.fehler[0]).toMatchObject({ anzahl: 1, unzuverlaessig: true });
});

test("Startseite: offener Testfehler mit Priorität 2 wird als Befund gemeldet; bestätigt behobene nie", () => {
  const l = ciLage(daten([lauf(1, "Tests", "failure", 30, "a1"), lauf(2, "Tests", "failure", 20, "b2")], [1, 2]), NOW);
  expect(l.fehler[0]).toMatchObject({ prio: 2, status: "offen" });
  const b = ciBefund(l);
  expect(b).toMatchObject({ sev: 2 });
  expect(b.title).toBe("1 technischer Fehler in den automatischen Prüfläufen");
  const gruen = [3, 4, 5, 6, 7].map((i) => lauf(i, "Tests", "success", 15 - i, "c" + i));
  expect(ciBefund(ciLage(daten([lauf(1, "Tests", "failure", 30, "a1"), lauf(2, "Tests", "failure", 20, "b2"), ...gruen], [1, 2]), NOW))).toBeNull();
});
