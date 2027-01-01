// 2.65 (§6 Erfolgskontrolle): Vorbewertung fälliger Maßnahmen aus den echten Messwerten. Nur Vorschlag – festgehalten
// wird erst nach der Bestätigung des Gründers; nichts wird erfunden, ohne Daten „unklar“. Künstliche Testdaten.
import { test, expect } from "@playwright/test";
import { guard, seed, nav } from "./helpers.mjs";

const NOW = new Date("2026-03-20T10:00:00");
const day = (n) => new Date(NOW.getTime() + n * 864e5).toLocaleDateString("sv-SE");
const E = (id, d, value) => ({ id, date: day(d), value, status: "confirmed", src: "manual", note: "", updatedAt: 1 });
function scen(entries, { dir = "up", metric = "signups", bis = -1 } = {}) {
  return {
    v: 4, dev: "devA", accent: "", lastBackup: "", suggest: {}, conflicts: [], memory: [],
    metrics: [{ id: "m_signups", key: "signups", name: "Anmeldungen pro Meetup", unit: "", dir, goal: "", updatedAt: 1, entries }],
    tasks: [{ id: "t1", title: "Testmaßnahme Erinnerung", prio: "mittel", area: "Maßnahme", due: day(bis), done: false, dev: "devA", src: "massnahme", updatedAt: 1,
      measure: { finding: "Test", metric, baseline: { value: 10, date: day(-10) }, start: day(-10), checkAt: day(bis), outcome: null } }],
    meetup: { date: "", place: "", goal: "", note: "", updatedAt: 1 },
    studio: { brand: {}, settings: {}, posts: [], learned: {} },
  };
}
test.beforeEach(async ({ page }) => page.clock.setFixedTime(NOW));
const vb = (page) => page.evaluate(() => measureVorbewertung(S.tasks[0]));

test("Regeln: wirksam, Trend fortgesetzt, unverändert/falsche Richtung, kein neuer Wert, ohne Kennzahl, Richtung „weniger“", async ({ page }) => {
  const g = await guard(page);
  // stärker als im gleich langen Zeitraum davor (−20: 9 → −10: 10, also +1; danach +5) → wirksam, mit zwei Werten sicher
  await seed(page, { state: scen([E("a", -20, 9), E("b", -10, 10), E("c", -5, 12), E("d", 0, 15)]) });
  expect(await vb(page)).toMatchObject({ v: "wirksam", sicher: true, grund: expect.stringMatching(/stärker als im gleich langen Zeitraum davor.*kein Beweis/) });
  await seed(page, { state: scen([E("a", -20, 4), E("b", -10, 10), E("d", 0, 13)]) });
  expect(await vb(page)).toMatchObject({ v: "unklar", sicher: false, grund: expect.stringMatching(/bestehender Trend/) });
  await seed(page, { state: scen([E("b", -10, 10), E("d", 0, 8)]) });
  expect(await vb(page)).toMatchObject({ v: "nicht-wirksam", grund: expect.stringMatching(/falsche Richtung \(-2\)/) });
  await seed(page, { state: scen([E("b", -10, 10), E("d", 0, 10)]) });
  expect(await vb(page)).toMatchObject({ v: "nicht-wirksam", grund: expect.stringMatching(/^Unverändert/) });
  await seed(page, { state: scen([E("b", -10, 10)]) });
  expect(await vb(page)).toMatchObject({ v: "unklar", grund: expect.stringMatching(/keinen neuen Messwert/) });
  await seed(page, { state: scen([E("b", -10, 10)], { metric: null }) });
  expect(await vb(page)).toMatchObject({ v: "unklar", grund: expect.stringMatching(/Ohne Kennzahl/) });
  await seed(page, { state: scen([E("b", -10, 10), E("d", 0, 6)], { dir: "down" }) });
  expect(await vb(page)).toMatchObject({ v: "wirksam", sicher: false, grund: expect.stringMatching(/ohne Vergleichszeitraum/) });
  await seed(page, { state: scen([E("b", -10, 10), E("d", 0, 12)], { dir: "neutral" }) });
  expect(await vb(page)).toMatchObject({ v: "unklar" });
  expect(g.errors).toEqual([]);
});

test("Anzeige: Vorbewertung bei der fälligen Maßnahme und im Befund – nichts wird ohne Bestätigung festgehalten", async ({ page }) => {
  const g = await guard(page);
  await seed(page, { state: scen([E("a", -20, 9), E("b", -10, 10), E("c", -5, 12), E("d", 0, 15)]) });
  const f = await page.evaluate(() => findings().find((y) => y.id === "ms-t1"));
  expect(f.why.join(" ")).toMatch(/Vorbewertung der App: Ja – Besser \(\+5\)/);
  await nav(page, "tasks");
  const mv = page.locator(".mv").first();
  await expect(mv).toContainText("Vorbewertung der App: Ja");
  await expect(mv).toContainText("Du entscheidest.");
  expect(await page.evaluate(() => S.tasks[0].measure.outcome)).toBeNull();
  // Bestätigen bleibt ein Tipp des Gründers (unverändert)
  await page.click('button[data-a="msrOut"][data-v="wirksam"]');
  expect(await page.evaluate(() => S.tasks[0].measure.outcome)).toBe("wirksam");
  // Layout: kein waagerechtes Überlaufen
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(g.errors).toEqual([]);
});
