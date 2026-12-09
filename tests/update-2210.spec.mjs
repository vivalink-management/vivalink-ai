// 2.21.0 (Datenversion 6, Finanzen): veröffentlichter Stand 2.20.0 (Originalcode, tests/fixtures/legacy-v2200) → 2.21 →
// Rückbau 2.20.0 → 2.21 mit Service Worker. Alle Daten, Kopplungen und Schlüssel bleiben erhalten; Sicherheitskopie vor dem
// Update; Finanzeinträge überstehen den Rückbau unverändert (2.20.0 lässt die unbekannte Liste in Ruhe) und das
// Zusammenführen mit einem Gerät, das noch 2.20.0 hat. Nur künstliche Daten; nichts geht an echte Server.
import { test, expect } from "@playwright/test";
import { APP, SCHEMA } from "./version.mjs";
import { spawn } from "node:child_process";
import { ready, reloadReady, state, freePort, abgeschottet } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const V2200 = "tests/fixtures/legacy-v2200";
const procs = [];
function serve(port, root) {
  const p = spawn(process.execPath, ["tests/server.mjs"], { env: { ...process.env, PORT: String(port), ...(root ? { ROOT: root } : {}) }, stdio: "ignore" });
  procs.push(p);
  return expect.poll(async () => (await fetch(`http://127.0.0.1:${port}/`).catch(() => null))?.status ?? 0, { timeout: 10_000 }).toBe(200).then(() => p);
}
async function stop(p) {
  if (!p || p.exitCode !== null || p.signalCode) return;
  await new Promise((r) => {
    p.once("exit", r);
    p.kill();
  });
}
test.afterEach(async () => {
  while (procs.length) await stop(procs.pop());
});
const KV = ["sync-config", "kpi-config", "ki-config", "voice-config", "kpi-parallel"];
const kvAll = (page) => page.evaluate(async (K) => Object.fromEntries(await Promise.all(K.map(async (k) => [k, await kvGet(k)]))), KV);
const keep = (s) => ({ memory: s.memory, tasks: s.tasks, chats: s.chats, chatMsgs: s.chatMsgs, metrics: s.metrics, meetup: s.meetup, grants: s.grants });

test.describe("mit Service Worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("2.20.0 → 2.21 → Rückbau 2.20.0 → 2.21: alle Daten, Kopplungen, Schlüssel und Finanzeinträge bleiben erhalten", async ({ page }) => {
    test.setTimeout(150_000);
    const port = await freePort();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await abgeschottet(page.context(), port); // keine echten Server
    let srv = await serve(port, V2200);
    const switchTo = async (root, v) => {
      await stop(srv);
      srv = await serve(port, root);
      await reloadReady(page);
      await expect.poll(() => page.evaluate(() => APP_VERSION), { timeout: 15_000 }).toBe(v);
    };
    await page.goto(`http://127.0.0.1:${port}/`);
    await ready(page);
    expect(await page.evaluate(() => APP_VERSION)).toBe("2.20.0");
    await page.evaluate(async (s) => kvPut("state", s), v2State());
    await reloadReady(page);
    await page.evaluate(async () => {
      const m = (k) => S.metrics.find((x) => x.key === k);
      addVal(m("reg_total").id, { date: "2026-12-01", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
      const c = newChat("Chat aus 2.20.0");
      for (let i = 0; i < 6; i++) addMsg(c, { role: i % 2 ? "assistant" : "user", text: "Nachricht " + i + " äöü" });
      S.tasks.push({ id: "t-2200", title: "Aufgabe aus 2.20.0", prio: "hoch", area: "App", due: "2026-12-10", done: false, updatedAt: Date.now() });
      await kvPut("sync-config", { vid: "a".repeat(32), token: "b".repeat(64), mk: "c2VjcmV0LXRlc3Qta2V5LW9ubHktZm9yLXRlc3RzLTEyMw==", kv: 1, version: 7, last: Date.now() - 26 * 36e5, devices: { iPad: { at: 1 } }, recoveryAt: Date.now() });
      await kvPut("kpi-config", { token: "d".repeat(64), since: 1, last: Date.now(), fails: 0, lastError: null, format: 2 });
      await kvPut("ki-config", { token: "e".repeat(64), since: 1 });
      await kvPut("voice-config", { on: true });
      await kvPut("kpi-parallel", [{ at: Date.now(), ok: true, fehler: [], unerklaert: [], incomplete: false, comparison: [] }]);
      await save();
    });
    const before = await state(page);
    expect(before.v).toBe(5);
    const kvBefore = await kvAll(page);

    // → 2.21: Datenversion 6, Sicherheitskopie des Stands 5, alles erhalten
    await switchTo(null, APP);
    let s = await state(page);
    expect(s.v).toBe(SCHEMA);
    expect(SCHEMA).toBeGreaterThanOrEqual(6); // 2.21 führte Datenversion 6 ein; spätere Versionen (7 = Entscheidungen) erhalten die Finanzliste ebenso
    expect(keep(s)).toEqual(keep(before));
    expect(s.fin).toEqual([]);
    expect((await page.evaluate(() => kvGet("safety-v5"))).data.tasks).toEqual(before.tasks);
    for (const k of KV) expect((await kvAll(page))[k], k).toEqual(kvBefore[k]);
    expect(await page.evaluate(() => syncSelfTest())).toMatch(/^OK/);
    // Finanzeinträge anlegen
    await page.evaluate(async () => {
      S.fin.push(cleanFin({ id: "fi-a", art: "stand", betrag: 1000, datum: "2026-12-01", updatedAt: Date.now() }));
      S.fin.push(cleanFin({ id: "fi-b", art: "ausgabe", betrag: 49.9, datum: "2026-11-05", kat: "Software und IT", rhythmus: "monat", updatedAt: Date.now() }));
      await save();
    });
    const v221 = await state(page);

    // Rückbau auf 2.20.0: App startet, alles erhalten, Finanzliste bleibt unangetastet im Gerätespeicher
    await switchTo(V2200, "2.20.0");
    s = await state(page);
    expect(keep(s)).toEqual(keep(v221));
    expect(s.fin).toEqual(v221.fin);
    for (const k of KV) expect((await kvAll(page))[k], k).toEqual(kvBefore[k]);
    // 2.20.0 arbeitet weiter (Aufgabe anlegen, speichern) – Finanzen bleiben
    // 2.20.0 führt Daten eines 2.21-Geräts zusammen (Synchronisierung): ignoriert die Finanzliste, verliert nichts
    const old = await page.evaluate(async (inc) => {
      S.tasks.push({ id: "t-rueck", title: "Aufgabe im Rückbau", prio: "mittel", area: "App", due: "", done: false, updatedAt: Date.now() });
      inc.fin.push({ id: "fi-fremd", art: "einnahme", betrag: 5, datum: "2026-12-02", kat: "Kooperationen", updatedAt: Date.now() });
      const rep = mergeInto(S, cleanIncoming(inc, null));
      await save();
      return { fin: S.fin.length, conflicts: rep.conflicts };
    }, v221);
    expect(old).toEqual({ fin: 2, conflicts: 0 });
    const vOld = await state(page);

    // wieder 2.21: Rückbau-Änderungen und Finanzen erhalten; Daten eines 2.20.0-Geräts (ohne Finanzliste) löschen nichts
    await switchTo(null, APP);
    s = await state(page);
    expect(s.v).toBe(SCHEMA);
    expect(keep(s)).toEqual(keep(vOld));
    expect(s.fin).toEqual(v221.fin);
    expect(s.tasks.some((t) => t.id === "t-rueck")).toBe(true);
    const merged = await page.evaluate((inc) => {
      delete inc.fin; // Gerät mit 2.20.0 überträgt keine Finanzliste
      mergeInto(S, cleanIncoming(inc, null));
      return S.fin.map((r) => r.id).sort();
    }, vOld);
    expect(merged).toEqual(["fi-a", "fi-b"]);
    for (const k of KV) expect((await kvAll(page))[k], k).toEqual(kvBefore[k]);
    expect(errors).toEqual([]);
  });
});
