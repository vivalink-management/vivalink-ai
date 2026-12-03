// Update 2.9.0 → aktuelle Version → Rückbau auf 2.9.0 → wieder aktuell, mit dem ORIGINALEN Code von 2.9.0
// (tests/fixtures/legacy-v290). Prüft das neue Kennzeichen „real“ an Werten aus der Verwaltung:
// Alte Werte (ohne Kennzeichen, möglicherweise mit Testkonten) bleiben gespeichert, werden aber nicht verwendet;
// verifizierte Werte überstehen einen Rückbau. Keine Daten gehen verloren. Nur künstliche Daten, nichts wird gesendet.
import { test, expect } from "@playwright/test";
import { APP, SCHEMA } from "./version.mjs";
import { spawn } from "node:child_process";
import { ready, reloadReady, state } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

test.use({ serviceWorkers: "allow" });
const V290 = "tests/fixtures/legacy-v290";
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
const verw = (s, key) => s.metrics.find((m) => m.key === key).entries.filter((e) => !e.deleted && e.src === "verwaltung");

test("Update 2.9.0 → aktuell → Rückbau → aktuell: Werte aus der Verwaltung und Chats bleiben erhalten, ungeprüfte Werte werden nicht verwendet", async ({ page }, info) => {
  test.setTimeout(90_000);
  const port = 4400 + info.parallelIndex;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Keine Anfrage an echte Server (Synchronisierung, Verwaltung)
  await page.context().route((u) => !u.href.startsWith(`http://127.0.0.1:${port}/`), (r) => r.abort());
  await serve(port, V290);
  await page.goto(`http://127.0.0.1:${port}/`);
  await ready(page);
  expect(await version(page)).toBe("2.9.0");
  // 2.9.0: Werte wie damals aus der Verwaltung (ohne Kennzeichen, enthielten die Testkonten) + eigene Eingaben
  await page.evaluate(async (s) => kvPut("state", s), v2State());
  await reloadReady(page);
  await page.evaluate(() => {
    const add = (k, d, v, src) => addVal(S.metrics.find((m) => m.key === k).id, { date: d, value: v, status: "confirmed", src });
    add("reg_total", "2026-11-26", 4, "verwaltung");
    add("active_users", "2026-11-26", 4, "verwaltung");
    add("ig_fol", "2026-11-25", 321, "manual");
    S.tasks.push({ id: "t-upd", title: "Aufgabe aus 2.9.0", prio: "hoch", area: "App", due: "", done: false, updatedAt: Date.now() });
    return save();
  });
  await waitController(page);
  const v290 = await state(page);

  // → aktuelle Version: nichts verloren; alte Verwaltungswerte gespeichert, aber nicht verwendet; eigene Werte unverändert
  await switchTo(page, port, null, APP);
  let s = await state(page);
  expect(s.tasks).toEqual(v290.tasks);
  // Daten unverändert (keine Umschreibung); hinzu kommen nur neue, leere Kennzahlen: ab 2.14 „reg_hist“ (historische
  // Registrierungen), ab 2.18 „customers“, „util“, „rating“ (geprüfte Geschäftskennzahlen)
  expect(s.metrics.filter((m) => !["reg_hist", "customers", "util", "rating"].includes(m.key))).toEqual(v290.metrics);
  expect(s.metrics.filter((m) => ["customers", "util", "rating"].includes(m.key)).every((m) => m.entries.length === 0)).toBe(true);
  expect(s.metrics.some((m) => m.key === "reg_hist")).toBe(true);
  let r = await page.evaluate(() => ({ reg: cur(S.metrics.find((m) => m.key === "reg_total")), ig: cur(S.metrics.find((m) => m.key === "ig_fol")).value }));
  expect(r.reg).toBeNull();
  expect(r.ig).toBe(321);
  // Wert der alten Schnittstelle (v1) mit „Testkonten ausgeschlossen“ ersetzt den alten Wert desselben Tages (kein Doppel),
  // wird aber ab 2.18 trotzdem NICHT verwendet (nur geprüfte Geschäftskennzahlen v2 zählen)
  await page.evaluate(() => {
    addVal(S.metrics.find((m) => m.key === "reg_total").id, { date: "2026-11-26", value: 0, status: "confirmed", src: "verwaltung", real: true });
    return save();
  });
  s = await state(page);
  expect(verw(s, "reg_total").map((e) => [e.value, e.real])).toEqual([[0, true]]);
  expect(await page.evaluate(() => cur(S.metrics.find((m) => m.key === "reg_total")))).toBeNull();
  // geprüfter Wert (v2) → eigener Verlauf, wird verwendet
  await page.evaluate(() => {
    addVal(S.metrics.find((m) => m.key === "reg_total").id, { date: "2026-11-27", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
    return save();
  });
  expect(await page.evaluate(() => cur(S.metrics.find((m) => m.key === "reg_total")).src)).toBe("verwaltung-v2");
  // Datenversion 5: Sicherheitskopie des Stands vor dem Update; Chats werden angelegt
  expect(s.v).toBe(SCHEMA); // aktuelle Datenversion (ab 2.21: 6 = Finanzen)
  expect((await page.evaluate(() => kvGet("safety-v4"))).data.tasks).toEqual(v290.tasks);
  await page.evaluate(async () => {
    const c = newChat("Chat vor dem Rückbau");
    addMsg(c, { role: "user", text: "Wie läuft Vivalink?" });
    await save();
  });
  s = await state(page);
  const cur1 = s;

  // Rückbau auf 2.9.0: alle Daten (inkl. Kennzeichen) bleiben, die alte Version läuft fehlerfrei
  await switchTo(page, port, V290, "2.9.0");
  s = await state(page);
  expect(s.metrics).toEqual(cur1.metrics);
  expect(s.tasks).toEqual(cur1.tasks);
  expect(s.chats).toEqual(cur1.chats); // 2.9.0 kennt Chats nicht, behält sie aber unverändert
  expect(s.chatMsgs).toEqual(cur1.chatMsgs);
  await page.evaluate(() => {
    S.tasks.push({ id: "t-rb", title: "Im Rückbau angelegt", prio: "mittel", area: "App", due: "", done: false, updatedAt: Date.now() });
    return save();
  });

  // wieder aktuell: Kennzeichen erhalten, geprüfter Wert (v2) wird verwendet, im Rückbau Angelegtes vorhanden
  await switchTo(page, port, null, APP);
  s = await state(page);
  expect(verw(s, "reg_total").map((e) => [e.value, e.real])).toEqual([[0, true]]);
  expect(s.metrics.find((m) => m.key === "reg_total").entries.filter((e) => e.src === "verwaltung-v2").map((e) => [e.date, e.value])).toEqual([["2026-11-27", 0]]);
  expect(verw(s, "active_users").map((e) => [e.value, e.real ?? null])).toEqual([[4, null]]); // alt, ungeprüft, gespeichert
  expect(s.tasks.map((t) => t.id)).toEqual(expect.arrayContaining(["t-upd", "t-rb"]));
  expect(s.chats.map((c) => c.title)).toEqual(["Chat vor dem Rückbau"]);
  expect(s.chatMsgs.map((m) => m.text)).toEqual(["Wie läuft Vivalink?"]);
  r = await page.evaluate(() => ({ reg: cur(S.metrics.find((m) => m.key === "reg_total")).value, act: cur(S.metrics.find((m) => m.key === "active_users")) }));
  expect(r).toEqual({ reg: 0, act: null });
  expect(errors).toEqual([]);
});
