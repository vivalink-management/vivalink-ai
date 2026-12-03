// Update vom veröffentlichten Stand 2.13.1 (Originalcode, tests/fixtures/legacy-v2131) auf 2.14 und Rückbau.
// 2.14 (Gesprächsgedächtnis) ergänzt nur optionale Felder: „art“ (Fakt, Entscheidung, Ziel …), „deleted“ (gelöscht, für die
// Synchronisierung erhalten), Ersetzen mit Verlauf (supersedes/supersededBy), und die Kennzahl „reg_hist“. Datenversion bleibt 5.
// 2.13.1 muss das fehlerfrei anzeigen und darf nichts davon verlieren. Nur künstliche Daten; nichts geht an echte Server.
import { test, expect } from "@playwright/test";
import { APP, SCHEMA } from "./version.mjs";
import { spawn } from "node:child_process";
import { ready, reloadReady, state } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

test.use({ serviceWorkers: "allow" });
const V2131 = "tests/fixtures/legacy-v2131";
let srv = null;
async function serve(port, root) {
  if (srv) await stop();
  srv = spawn(process.execPath, ["tests/server.mjs"], { env: { ...process.env, PORT: String(port), ...(root ? { ROOT: root } : {}) }, stdio: "ignore" });
  await expect.poll(async () => (await fetch(`http://127.0.0.1:${port}/`).catch(() => null))?.status ?? 0, { timeout: 10_000 }).toBe(200);
}
async function stop() {
  const p = srv;
  srv = null;
  if (!p || p.exitCode !== null) return;
  await new Promise((r) => {
    p.once("exit", r);
    p.kill();
  });
}
test.afterEach(stop);
const version = (page) => page.evaluate(() => APP_VERSION);
async function waitController(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) {
    await reloadReady(page);
  }
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 10_000 }).toBe(true);
}
async function switchTo(page, port, root, v) {
  await serve(port, root);
  // WebKit: übernimmt der Service Worker die Seite während des Neuladens, bleibt „load“ gelegentlich aus (CI 30.11.2026);
  // geprüft wird danach ohnehin, dass die App bereit ist und die erwartete Version läuft
  await reloadReady(page);
  await expect.poll(() => version(page), { timeout: 15_000 }).toBe(v);
  await waitController(page);
}
const KV = ["sync-config", "kpi-config", "ki-config", "voice-config"];
const kvAll = (page) => page.evaluate(async (K) => Object.fromEntries(await Promise.all(K.map(async (k) => [k, await kvGet(k)]))), KV);

test("2.13.1 → 2.14 → Rückbau → 2.14: Arten, Ersetzen mit Verlauf, Löschen, historische Registrierungen bleiben erhalten", async ({ page }, info) => {
  test.setTimeout(120_000);
  const port = 4480 + info.parallelIndex;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().route((u) => !u.href.startsWith(`http://127.0.0.1:${port}/`), (r) => r.abort()); // keine echten Server
  await serve(port, V2131);
  await page.goto(`http://127.0.0.1:${port}/`);
  await ready(page);
  expect(await version(page)).toBe("2.13.1");
  await page.evaluate(async (s) => kvPut("state", s), v2State());
  await reloadReady(page);
  await page.evaluate(async () => {
    await kvPut("sync-config", { vid: "a".repeat(32), token: "b".repeat(64), mk: "c", kv: 1, version: 12, last: Date.now(), devices: { iPad: 1 } });
    await kvPut("ki-config", { on: false, freigaben: { kennzahlen: true, gedaechtnis: true } });
    S.memory.push({ id: "e131", cat: "Entscheidung", title: "Testentscheidung aus 2.13.1: Treffen donnerstags", text: "künstlich", status: "confirmed", active: true, private: false, date: "2026-02-01", createdAt: 1 });
    profileSave("Angebot: Testangebot (künstlich).", true);
    const c = newChat("Chat aus 2.13.1");
    addMsg(c, { role: "user", text: "Frage aus 2.13.1" });
    await save();
  });
  await waitController(page);
  const before = await state(page);
  const kvBefore = await kvAll(page);
  expect(before.metrics.some((m) => m.key === "reg_hist")).toBe(false);

  // → 2.14: alles erhalten, neue Kennzahl ergänzt; neue Felder anlegen
  await switchTo(page, port, null, APP);
  let s = await state(page);
  for (const k of ["tasks", "memory", "meetup", "chats", "chatMsgs"]) expect(s[k], k).toEqual(before[k]);
  expect(s.v).toBe(SCHEMA); // aktuelle Datenversion (ab 2.21: 6 = Finanzen)
  expect(s.metrics.some((m) => m.key === "reg_hist")).toBe(true);
  for (const m of before.metrics) expect(s.metrics.find((x) => x.id === m.id), m.key).toEqual(m);
  expect(await kvAll(page)).toEqual(kvBefore);
  await page.evaluate(async () => {
    memCreate({ title: "Testentscheidung: Treffen mittwochs", text: "künstlich", cat: "Entscheidung", art: "entscheidung", replaces: "e131", reason: "Testgrund" });
    memCreate({ title: "Testpräferenz: keine bezahlte Werbung", text: "", cat: "Marketing", art: "praeferenz" });
    const del = memCreate({ title: "Testeintrag zum Löschen", text: "künstlicher Inhalt", cat: "Meetup", art: "fakt" }); // ab 2.22: reine Überschrift ohne Inhalt wird abgelehnt
    memDelete(del.id);
    addVal(S.metrics.find((x) => x.key === "reg_hist").id, { date: "2026-02-01", value: 123, status: "confirmed", src: "manual" });
    await save();
  });
  s = await state(page);
  const mem = s.memory,
    metrics = s.metrics;
  expect(mem.find((m) => m.id === "e131")).toMatchObject({ active: false });
  expect(mem.some((m) => m.deleted)).toBe(true);

  // Rückbau auf 2.13.1: läuft fehlerfrei, nichts geht verloren; ersetzter und gelöschter Eintrag nicht als aktiv sichtbar
  await switchTo(page, port, V2131, "2.13.1");
  s = await state(page);
  expect(s.memory).toEqual(mem);
  expect(s.metrics).toEqual(metrics);
  await page.click('nav button[data-id="memory"]');
  await expect(page.locator("#app")).toContainText("Testpräferenz: keine bezahlte Werbung");
  await expect(page.locator("#app")).toContainText("Testentscheidung: Treffen mittwochs");
  await page.click('nav button[data-id="home"]');
  await expect(page.locator("#app")).toContainText("Registrierungen der früheren Plattform"); // Kennzahl mit Wert auf der Startseite
  await page.click('nav button[data-id="ai"]');
  // wieder 2.14: Arten, Verlauf und Löschung unverändert, Gelöschtes nicht in der Auswahl
  await switchTo(page, port, null, APP);
  s = await state(page);
  expect(s.memory).toEqual(mem);
  expect(s.metrics).toEqual(metrics);
  expect(await page.evaluate(() => memLive().map((m) => m.title))).not.toContain("Testeintrag zum Löschen");
  expect(await page.evaluate(() => memLive().find((m) => m.supersedes === "e131").title)).toBe("Testentscheidung: Treffen mittwochs");
  expect(await page.evaluate(() => profileForKi())).toContain("Testangebot");
  expect(s.chatMsgs).toEqual(before.chatMsgs);
  expect(await kvAll(page)).toEqual(kvBefore);
  expect(errors).toEqual([]);
});
