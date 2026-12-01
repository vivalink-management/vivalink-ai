// 2.18.2 (Speichergrenze, Komprimierung): veröffentlichter Stand 2.18.1 (Originalcode, tests/fixtures/legacy-v2181) → 2.18.2 →
// Rückbau 2.18.1 → 2.18.2 mit Service Worker. Alle Daten, Kopplungen, Schlüssel und Einstellungen bleiben erhalten; der
// neue Gerätevermerk (Größe, Komprimierung) stört 2.18.1 nicht. Nur künstliche Daten; nichts geht an echte Server.
import { test, expect } from "@playwright/test";
import { APP } from "./version.mjs";
import { spawn } from "node:child_process";
import { ready, reloadReady, state, freePort } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const V2181 = "tests/fixtures/legacy-v2181";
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
const KV = ["sync-config", "kpi-config", "ki-config", "voice-config", "kpi-parallel", "snaps"];
const kvAll = (page) => page.evaluate(async (K) => Object.fromEntries(await Promise.all(K.map(async (k) => [k, await kvGet(k)]))), KV);

test.describe("mit Service Worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("2.18.1 → 2.18.2 → Rückbau 2.18.1 → 2.18.2: alle Daten, Kopplungen und Schlüssel bleiben unverändert", async ({ page }, info) => {
    test.setTimeout(150_000);
    const port = await freePort();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.context().route((u) => !u.href.startsWith(`http://127.0.0.1:${port}/`), (r) => r.abort());
    let srv = await serve(port, V2181);
    const switchTo = async (root, v) => {
      await stop(srv);
      srv = await serve(port, root);
      await reloadReady(page);
      await expect.poll(() => page.evaluate(() => APP_VERSION), { timeout: 15_000 }).toBe(v);
    };
    await page.goto(`http://127.0.0.1:${port}/`);
    await ready(page);
    expect(await page.evaluate(() => APP_VERSION)).toBe("2.18.1");
    await page.evaluate(async (s) => kvPut("state", s), v2State());
    await reloadReady(page);
    // Zustand wie beim Gründer unter 2.18.1: Gerätespeicher und Verwaltung gekoppelt, geprüfte Werte, Chats, Parallelbetrieb
    await page.evaluate(async () => {
      const m = (k) => S.metrics.find((x) => x.key === k);
      addVal(m("reg_total").id, { date: "2026-12-01", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
      addVal(m("customers").id, { date: "2026-12-01", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
      const c = newChat("Chat aus 2.18.1");
      for (let i = 0; i < 20; i++) addMsg(c, { role: i % 2 ? "assistant" : "user", text: "Nachricht " + i + " äöü 😀" });
      S.tasks.push({ id: "t-2181", title: "Aufgabe aus 2.18.1", prio: "hoch", area: "App", due: "", done: false, updatedAt: Date.now() });
      await kvPut("sync-config", { vid: "a".repeat(32), token: "b".repeat(64), mk: "c2VjcmV0LXRlc3Qta2V5LW9ubHktZm9yLXRlc3RzLTEyMw==", kv: 1, version: 7, last: Date.now() - 26 * 36e5, devices: { iPad: { at: 1 } }, recoveryAt: Date.now() });
      await kvPut("kpi-config", { token: "d".repeat(64), since: 1, last: Date.now(), fails: 0, lastError: null, format: 2 });
      await kvPut("ki-config", { token: "e".repeat(64), since: 1 });
      await kvPut("voice-config", { on: true });
      await kvPut("kpi-parallel", [{ at: Date.now(), ok: true, fehler: [], unerklaert: [], incomplete: false, comparison: [] }]);
      await save();
    });
    const before = await state(page);
    const kvBefore = await kvAll(page);
    const keep = (s) => ({ memory: s.memory, tasks: s.tasks, chats: s.chats, chatMsgs: s.chatMsgs, metrics: s.metrics, meetup: s.meetup });

    await switchTo(null, APP);
    let s = await state(page);
    expect(keep(s)).toEqual(keep(before));
    const kvNow = await kvAll(page);
    for (const k of ["sync-config", "kpi-config", "ki-config", "voice-config", "kpi-parallel"]) expect(kvNow[k]).toEqual(kvBefore[k]);
    expect(await page.evaluate(() => syncSelfTest())).toMatch(/^OK/);
    expect(await page.evaluate(() => cur(S.metrics.find((m) => m.key === "reg_total")).src)).toBe("verwaltung-v2");
    const v2181 = await state(page);

    await switchTo(V2181, "2.18.1");
    s = await state(page);
    expect(keep(s)).toEqual(keep(v2181));
    for (const k of ["sync-config", "kpi-config", "ki-config", "voice-config", "kpi-parallel"]) expect((await kvAll(page))[k]).toEqual(kvBefore[k]);

    await switchTo(null, APP);
    s = await state(page);
    expect(keep(s)).toEqual(keep(v2181));
    for (const k of ["sync-config", "kpi-config", "ki-config", "voice-config", "kpi-parallel"]) expect((await kvAll(page))[k]).toEqual(kvBefore[k]);
    expect(errors).toEqual([]);
  });
});
