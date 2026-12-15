// Regelmotor mit fester Testuhr: dieselben Daten ergeben immer dieselben Befunde.
import { test, expect } from "@playwright/test";
import { guard, seed, nav, state } from "./helpers.mjs";

const NOW = new Date("2026-03-10T10:00:00");
const day = (d) => new Date(NOW.getTime() + d * 864e5).toLocaleDateString("sv-SE");

function scenario() {
  const old = NOW.getTime() - 20 * 864e5;
  const e = (id, d, v) => ({ id, date: day(d), value: v, status: "confirmed", src: "manual", note: "", updatedAt: old });
  return {
    v: 3, dev: "devRules", accent: "", lastBackup: day(-40), suggest: {}, conflicts: [],
    memory: [
      { id: "d1", cat: "Entscheidung", title: "Testentscheidung", text: "", status: "confirmed", date: day(-30), reason: "", result: "", private: false, active: true, createdAt: old, updatedAt: old },
      { id: "u1", cat: "Ziele", title: "Unklarer Testeintrag", text: "", status: "unknown", date: day(-1), reason: "", result: "", private: false, active: true, createdAt: old, updatedAt: old },
    ],
    tasks: [
      { id: "o1", title: "Überfällige Testaufgabe", prio: "hoch", area: "App", due: day(-3), done: false, updatedAt: old },
      { id: "h1", title: "Wichtige Testaufgabe ohne Frist", prio: "hoch", area: "App", due: "", done: false, updatedAt: NOW.getTime() },
    ],
    metrics: [
      { id: "m_reg_week", key: "reg_week", name: "Neue Registrierungen pro Woche", unit: "", dir: "up", goal: "20", updatedAt: old, entries: [e("w1", -21, 12), e("w2", -14, 10), e("w3", -7, 8), e("w4", 0, 6)] },
      { id: "m_signups", key: "signups", name: "Anmeldungen pro Meetup", unit: "", dir: "up", goal: "", updatedAt: old, entries: [e("s1", 0, 4)] },
    ],
    meetup: { date: day(5), place: "Testort", goal: "20", note: "", updatedAt: old },
  };
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test("Erwartete Befunde werden erkannt und richtig als Fakt bzw. Annahme gekennzeichnet", async ({ page }) => {
  const g = await guard(page);
  await seed(page, { state: scenario() });
  const F = await page.evaluate(() => findings().map((f) => ({ id: f.id, kind: f.kind, sev: f.sev })));
  const ids = F.map((f) => f.id);
  for (const id of ["t-od", "t-hn", "t-st", "g-gap", "g-un", "g-nr", "m-tr-reg_week", "mt-pace"]) expect(ids, id).toContain(id);
  expect(ids).not.toContain("bk"); // keine Erinnerung an manuelle Backups
  expect(F.find((f) => f.id === "mt-pace")).toMatchObject({ kind: "annahme", sev: 3 });
  expect(F.find((f) => f.id === "t-od")).toMatchObject({ kind: "fakt", sev: 3 });
  expect(F.find((f) => f.id === "m-tr-reg_week")).toMatchObject({ kind: "fakt", sev: 2 });
  // Sortierung: schwerste zuerst, bei Gleichstand Fakt vor Annahme
  expect(F[0].id).toBe("t-od");
  // Startseite zeigt höchstens 3 Hinweise, maximal 2 je Bereich
  await expect(page.locator('#app .card.rec:has(button[data-a="later"])')).toHaveCount(3);
  // ab 2.36: überfällige Aufgaben stehen schon ausführlich unter „Heute zu tun“ → nicht zusätzlich als Empfehlung
  await expect(page.locator('#today [data-a="editTask"]').first()).toBeVisible();
  await expect(page.locator('#app .card.rec [data-id="t-od"]')).toHaveCount(0);
  expect(g.errors).toEqual([]);
});

test("Befund mit offener Aufgabe oder Ausblendung erscheint nicht erneut", async ({ page }) => {
  await seed(page, { state: scenario() });
  const btn = page.locator('#app .card.rec button[data-a="mk"]').first();
  const fid = await btn.getAttribute("data-id");
  await btn.click();
  await expect(page.locator(`button[data-a="mk"][data-id="${fid}"]`)).toHaveCount(0);
  const t = (await state(page)).tasks.find((x) => x.fid === fid);
  expect(t).toMatchObject({ src: "regelmotor" });
  expect(await page.evaluate((id) => findings().some((f) => f.id === id), fid)).toBe(false);
  await page.locator('#app .card.rec button[data-a="nope"]').first().click();
  const ids = await page.evaluate(() => findings().map((f) => f.id));
  const sup = Object.keys((await state(page)).suggest);
  for (const s of sup) expect(ids).not.toContain(s);
});

test("Ab 2.36: Empfehlung zu bestehenden Aufgaben legt keine weitere Aufgabe an – Hauptaktion öffnet die vorhandene", async ({ page }) => {
  await seed(page, { state: scenario() });
  const r = await page.evaluate(() => {
    const F = findings(),
      od = F.find((f) => f.id === "t-od");
    const a = recActions(od);
    // Befund ohne Aufgabenbezug, zu dem es schon eine gleichnamige offene Aufgabe gibt
    const g = F.find((f) => f.g !== "task" && !/^ms-/.test(f.id));
    const vorher = recActions(g);
    S.tasks.push({ id: "dup1", title: g.title, prio: "mittel", area: "Ziele", due: "", done: false });
    const nachher = recActions(g);
    S.tasks.pop();
    return { a, vorher, nachher, gid: g.id };
  });
  // überfällige Aufgaben: Hauptaktion „Aufgaben öffnen“, keine Aufgabe über Aufgaben
  expect(r.a).toContain('data-a="tab" data-id="tasks">Aufgaben öffnen');
  expect(r.a).not.toContain('data-a="mk"');
  // ohne vorhandene Aufgabe: „Als Aufgabe anlegen“ als Hauptaktion, getrennt von den übrigen Optionen
  expect(r.vorher).toMatch(/class="row recmain"><button class="s p" data-a="mk"/);
  expect(r.vorher).toMatch(/class="row recsec">.*data-a="later".*data-a="nope"/);
  // mit gleichnamiger offener Aufgabe: diese öffnen statt eine zweite anzulegen
  expect(r.nachher).toContain('data-a="editTask" data-id="dup1"');
  expect(r.nachher).not.toContain('data-a="mk"');
  // Klick auf „Vorhandene Aufgabe öffnen“ öffnet das Formular der bestehenden Aufgabe, ohne neue anzulegen
  const n0 = (await state(page)).tasks.length;
  await page.evaluate((gid) => {
    S.tasks.push({ id: "dup1", title: findings().find((f) => f.id === gid).title, prio: "mittel", area: "Ziele", due: "", done: false, updatedAt: Date.now() });
    render();
  }, r.gid);
  if (await page.locator('#app button[data-a="all"]').count()) await page.click('#app button[data-a="all"]'); // alle Hinweise zeigen
  const b = page.locator('#app .card.rec button[data-a="editTask"][data-id="dup1"]');
  await expect(b).toHaveCount(1);
  await expect(page.locator(`#app .card.rec button[data-a="mk"][data-id="${r.gid}"]`)).toHaveCount(0);
  await b.click();
  await expect(page.locator("#sheet h1")).toHaveText("Aufgabe bearbeiten");
  await expect(page.locator("#t-t")).toHaveValue(/.+/);
  expect(await page.evaluate(() => S.tasks.length)).toBe(n0 + 1);
});

test("Ohne Auffälligkeiten: „Aktuell kein Handlungsbedarf erkannt“", async ({ page }) => {
  const s = scenario();
  s.tasks = [];
  s.memory = ["Ziele", "Geschäftsmodell", "Finanzen", "Meetup", "Marketing", "Instagram", "App", "Webseite"].map((c, i) => ({ id: "k" + i, cat: c, title: "Testwissen " + c, text: "Künstlicher Testinhalt zu " + c, /* ab 2.22: Überschrift ohne Inhalt ist ein Befund (g-leer) */ status: "confirmed", date: day(-1), reason: "", result: "", private: false, active: true, createdAt: 1, updatedAt: 1 }));
  s.metrics = [];
  s.meetup = { date: day(40), place: "Testort", goal: "10", note: "", updatedAt: 1 };
  s.lastBackup = day(0);
  // Studio vollständig eingerichtet und Beitrag für die nächsten Tage freigegeben
  s.studio = { posts: [{ id: "p1", status: "freigegeben", source: "ki", date: day(2), time: "18:00", pillar: "tipps", type: "einzelbild", title: "Testbeitrag", hook: "", slides: [{ template: "frage", title: "Testfrage", text: "" }], caption: "Test", hashtags: [], updatedAt: 1 }], brand: { region: "Testregion", signup: "Registrierung über die Test-Website", signupStatus: "bestaetigt", colorsConfirmed: true }, settings: {}, learned: {} };
  await seed(page, { state: s });
  const ids = await page.evaluate(() => findings().map((f) => f.id));
  expect(ids.filter((i) => !i.startsWith("m-nv"))).toEqual([]);
  await nav(page, "home");
});
