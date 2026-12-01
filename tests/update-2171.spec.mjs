// Freigabe 3 vorbereiten: veröffentlichter Stand 2.17.1 (Originalcode, tests/fixtures/legacy-v2171) ↔ 2.18.0.
// 1) Update mit gekoppelter Verwaltung und gekoppeltem Gerätespeicher → 2.18 (v2) → Rückbau auf 2.17.1 → wieder 2.18:
//    Zugänge (Verwaltung, Synchronisierung) bleiben, keine Daten gehen verloren, alte v1-Werte werden ab 2.18 nicht mehr
//    verwendet, geprüfte v2-Werte und neue Kennzahlen überstehen den Rückbau.
// 2) Gemischter Betrieb während der Umstellung: iPhone schon 2.18.0, iPad noch 2.17.1 – Synchronisierung in beide
//    Richtungen ohne Konflikte; das alte Gerät verfälscht geprüfte Werte nicht.
// Nur künstliche Daten; nichts geht an echte Server.
import { test, expect } from "@playwright/test";
import { APP } from "./version.mjs";
import { spawn } from "node:child_process";
import { ready, reloadReady, state } from "./helpers.mjs";
import { v2State } from "./fixtures.mjs";

const V2171 = "tests/fixtures/legacy-v2171";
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
const version = (page) => page.evaluate(() => APP_VERSION);
const KV = ["sync-config", "kpi-config", "ki-config", "voice-config"];

test.describe("mit Service Worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("2.17.1 → 2.18.0 → Rückbau 2.17.1 → 2.18.0: Zugänge bleiben, nichts geht verloren, v1 nie mehr verwendet, v2 übersteht den Rückbau", async ({ page }, info) => {
    test.setTimeout(150_000);
    const port = 4460 + info.parallelIndex;
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.context().route((u) => !u.href.startsWith(`http://127.0.0.1:${port}/`), (r) => r.abort()); // keine echten Server
    // Verwaltung eingerichtet wie in der veröffentlichten App (Adresse gesetzt); Abrufe gehen an den Test-Server und werden blockiert
    await page.context().addInitScript((u) => (window.VL_KPI_URL = u), `http://127.0.0.1:${port}/kpi2/ok`);
    let srv = await serve(port, V2171);
    const switchTo = async (root, v) => {
      await stop(srv);
      srv = await serve(port, root);
      await reloadReady(page);
      await expect.poll(() => version(page), { timeout: 15_000 }).toBe(v);
    };
    await page.goto(`http://127.0.0.1:${port}/`);
    await ready(page);
    expect(await version(page)).toBe("2.17.1");
    await page.evaluate(async (s) => kvPut("state", s), v2State());
    await reloadReady(page);
    // Zustand wie beim Gründer unter 2.17.1: Verwaltung gekoppelt (v1, Testkonten ausgeschlossen), Gerätespeicher gekoppelt
    await page.evaluate(async () => {
      const m = (k) => S.metrics.find((x) => x.key === k);
      addVal(m("reg_total").id, { date: "2026-11-30", value: 0, status: "confirmed", src: "verwaltung", real: true });
      addVal(m("active_users").id, { date: "2026-11-30", value: 0, status: "confirmed", src: "verwaltung", real: true });
      await kvPut("sync-config", { vid: "a".repeat(32), token: "b".repeat(64), mk: "c", kv: 1, version: 7, last: Date.now(), devices: { iPad: 1 }, recoveryAt: Date.now() });
      await kvPut("kpi-config", { token: "d".repeat(64), since: 1, last: Date.now(), fails: 0, lastError: null, meta: { excludesTestAccounts: true, excludesDemoMeetups: true, testData: { accounts: 5, bookings: 4, invitations: 0, payments: 12.34, refunds: 5.67 } } });
      S.tasks.push({ id: "t-2171", title: "Aufgabe aus 2.17.1", prio: "hoch", area: "App", due: "", done: false, updatedAt: Date.now() });
      await save();
    });
    const before = await state(page);
    const kvBefore = await page.evaluate(async (K) => Object.fromEntries(await Promise.all(K.map(async (k) => [k, await kvGet(k)]))), KV);
    expect(await page.evaluate(() => cur(S.metrics.find((m) => m.key === "reg_total")).value)).toBe(0); // 2.17.1 verwendet v1

    // → 2.18.0: Daten und Zugänge unverändert (nur neue, leere Kennzahlen), v1-Werte nicht mehr verwendet
    await switchTo(null, APP);
    let s = await state(page);
    const NEU = ["customers", "util", "rating"];
    expect(s.metrics.filter((m) => !NEU.includes(m.key))).toEqual(before.metrics);
    expect(s.metrics.filter((m) => NEU.includes(m.key)).every((m) => m.entries.length === 0)).toBe(true);
    expect(s.tasks).toEqual(before.tasks);
    expect(await page.evaluate(async (K) => Object.fromEntries(await Promise.all(K.map(async (k) => [k, await kvGet(k)]))), KV)).toEqual(kvBefore);
    expect(await page.evaluate(() => cur(S.metrics.find((m) => m.key === "reg_total")))).toBeNull();
    expect(await page.evaluate(() => (findings().find((f) => f.id === "sys-kpi") || {}).title)).toBe("Geschäftskennzahlen noch nicht geprüft – keine strategischen Empfehlungen");
    // geprüfte Werte (wie nach dem ersten v2-Abruf) und Parallelbetrieb-Protokoll
    await page.evaluate(async () => {
      const m = (k) => S.metrics.find((x) => x.key === k);
      addVal(m("reg_total").id, { date: "2026-12-01", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
      addVal(m("customers").id, { date: "2026-12-01", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
      await kvPut("kpi-parallel", [{ at: Date.now(), ok: true, fehler: [], unerklaert: [], incomplete: false, comparison: [] }]);
      await save();
    });
    const v218 = await state(page);

    // Rückbau auf 2.17.1: läuft fehlerfrei, alle Daten (auch v2 und neue Kennzahlen) bleiben, Zugänge bleiben
    await switchTo(V2171, "2.17.1");
    s = await state(page);
    expect(s.metrics).toEqual(v218.metrics);
    expect(s.tasks).toEqual(v218.tasks);
    expect(await page.evaluate(async (K) => Object.fromEntries(await Promise.all(K.map(async (k) => [k, await kvGet(k)]))), KV)).toEqual(kvBefore);
    await page.click('nav button[data-id="home"]');
    await page.click('nav button[data-id="more"]');

    // wieder 2.18.0: alles erhalten, geprüfter Wert wird verwendet, Protokoll des Parallelbetriebs erhalten
    await switchTo(null, APP);
    s = await state(page);
    expect(s.metrics).toEqual(v218.metrics);
    expect(await page.evaluate(() => cur(S.metrics.find((m) => m.key === "reg_total")).src)).toBe("verwaltung-v2");
    expect((await page.evaluate(() => kvGet("kpi-parallel"))).length).toBe(1);
    expect(errors).toEqual([]);
  });
});

test("Gemischter Betrieb: iPhone 2.18.0 und iPad 2.17.1 synchronisieren in beide Richtungen ohne Konflikte; das alte Gerät verfälscht geprüfte Werte nicht", async ({ browser }, info) => {
  test.setTimeout(120_000);
  const port = 4470 + info.parallelIndex;
  await serve(port, V2171);
  const BASE = "http://127.0.0.1:4173"; // gemeinsamer (künstlicher) Tresor-Server der Tests
  const device = async (url, name) => {
    // bypassCSP nur, damit das Gerät der alten Version den Test-Tresor auf einem anderen Port erreicht (CSP nicht Gegenstand dieses Tests)
    const ctx = await browser.newContext({ serviceWorkers: "block", bypassCSP: true });
    await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), BASE);
    // Der Test-Tresor erlaubt nur Anfragen derselben Adresse; für das Gerät auf dem anderen Port werden die Antworten
    // unverändert durchgereicht und nur um CORS-Freigaben ergänzt (Inhalte bleiben Ende-zu-Ende verschlüsselt)
    if (!url.startsWith(BASE)) {
      const cors = { "access-control-allow-origin": url.replace(/\/$/, ""), "access-control-allow-headers": "*", "access-control-allow-methods": "GET, PUT, POST, DELETE, OPTIONS" };
      await ctx.route(BASE + "/v1/**", async (r) => {
        if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
        const res = await r.fetch();
        await r.fulfill({ response: res, headers: { ...res.headers(), ...cors } });
      });
    }
    const p = await ctx.newPage();
    p.errors = [];
    p.on("pageerror", (e) => p.errors.push(name + ": " + e.message));
    await p.goto(url);
    await ready(p);
    return p;
  };
  const a = await device(BASE + "/", "iPhone 2.18");
  const b = await device(`http://127.0.0.1:${port}/`, "iPad 2.17.1");
  expect(await a.evaluate(() => APP_VERSION)).toBe(APP);
  expect(await b.evaluate(() => APP_VERSION)).toBe("2.17.1");
  await a.evaluate(async (s) => ((S = s), migrate(), await save(), syncCreate()), v2State());
  const code = await a.evaluate(async () => (await pairStart()).code);
  const jb = await b.evaluate((c) => pairJoin(c), code);
  expect((await a.evaluate(() => pairCheckA())).sas).toBe(jb.sas);
  expect((await a.evaluate(() => pairApprove())).ok).toBe(true);
  expect(await b.evaluate(() => pairCheckB())).toMatchObject({ state: "done", ok: true });
  // iPhone (2.18) übernimmt geprüfte Werte; iPad (2.17.1) ruft wie bisher v1 ab und speichert „verwaltung“ für denselben Tag
  await a.evaluate(async () => {
    const m = (k) => S.metrics.find((x) => x.key === k);
    addVal(m("reg_total").id, { date: "2026-12-01", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
    addVal(m("customers").id, { date: "2026-12-01", value: 0, status: "confirmed", src: "verwaltung-v2", real: true });
    await save();
    await syncOnce();
  });
  await b.evaluate(() => syncOnce());
  await b.evaluate(async () => {
    addVal(S.metrics.find((x) => x.key === "reg_total").id, { date: "2026-12-01", value: 7, status: "confirmed", src: "verwaltung", real: true });
    S.tasks.push({ id: "t-ipad", title: "Auf dem iPad (2.17.1) angelegt", prio: "mittel", area: "App", due: "", done: false, updatedAt: Date.now() });
    await save();
    await syncOnce();
  });
  await a.evaluate(() => syncOnce());
  await b.evaluate(() => syncOnce());
  const sa = await state(a),
    sb = await state(b);
  // keine Konflikte, beide Geräte gleich, beide Quellen getrennt gespeichert
  expect(sa.conflicts.filter((c) => !c.resolved)).toEqual([]);
  expect(sb.conflicts.filter((c) => !c.resolved)).toEqual([]);
  const reg = (s) => s.metrics.find((m) => m.key === "reg_total").entries.filter((e) => !e.deleted && e.date === "2026-12-01").map((e) => e.src + ":" + e.value).sort();
  expect(reg(sa)).toEqual(["verwaltung-v2:0", "verwaltung:7"]);
  expect(reg(sb)).toEqual(reg(sa));
  expect(sb.metrics.some((m) => m.key === "customers")).toBe(true); // neue Kennzahl kommt auf dem alten Gerät an und bleibt
  expect(sa.tasks.some((t) => t.id === "t-ipad")).toBe(true);
  // 2.18 verwendet ausschließlich den geprüften Wert – der v1-Wert des alten Geräts fließt nicht ein
  expect(await a.evaluate(() => [cur(S.metrics.find((m) => m.key === "reg_total")).src, cur(S.metrics.find((m) => m.key === "reg_total")).value])).toEqual(["verwaltung-v2", 0]);
  expect([...a.errors, ...b.errors]).toEqual([]);
});
