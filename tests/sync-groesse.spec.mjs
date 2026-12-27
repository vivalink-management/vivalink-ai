// Synchronisierung an der echten Speichergrenze (ab 2.18.2). Cloudflare D1 speichert höchstens 2.000.000 Byte je
// Eintrag; der Test-Server bildet diese Grenze exakt nach (tests/sqlite-d1.mjs). Geprüft werden: Komprimierung nur,
// wenn alle Geräte sie lesen können; gemischter Betrieb mit 2.18.1; automatische Verkleinerung ohne Datenverlust;
// nie ein zu großer Upload; sofortige Meldung; Warnstufen; Server-Antwort 413 statt Absturz. Nur künstliche Daten.
import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { ready, reloadReady, freePort } from "./helpers.mjs";
import { APP } from "./version.mjs";
import { v2State } from "./fixtures.mjs";
import { handleVault, MAX_BLOB } from "../server/vault-core.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const V2181 = "tests/fixtures/legacy-v2181";
const procs = [];
function serve(port, root, db) {
  const p = spawn(process.execPath, ["tests/server.mjs"], { env: { ...process.env, PORT: String(port), ...(root ? { ROOT: root } : {}), ...(db ? { VAULT_DB: db } : {}) }, stdio: "ignore" });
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
const ctxs = []; // eigene Browser-Kontexte: nach jedem Test schließen (sonst synchronisieren sie im nächsten Test weiter)
test.afterEach(async () => {
  while (ctxs.length) await ctxs.pop().close().catch(() => {});
  while (procs.length) await stop(procs.pop());
});
async function device(browser, name, base) {
  const ctx = await browser.newContext({ serviceWorkers: "block", baseURL: base });
  ctxs.push(ctx);
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), base);
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(name + ": " + e.message));
  await p.goto("/");
  await ready(p);
  return p;
}
async function pair(a, b) {
  const code = await a.evaluate(async () => (await pairStart()).code);
  const jb = await b.evaluate((c) => pairJoin(c), code);
  expect((await a.evaluate(() => pairCheckA())).sas).toBe(jb.sas);
  expect((await a.evaluate(() => pairApprove())).ok).toBe(true);
  expect(await b.evaluate(() => pairCheckB())).toMatchObject({ state: "done", ok: true });
}
async function twoDevices(browser, base) {
  const a = await device(browser, "iPhone", base);
  await a.evaluate(async (s) => {
    S = s;
    migrate();
    await save();
    return syncCreate();
  }, v2State());
  const b = await device(browser, "iPad", base);
  await pair(a, b);
  return { a, b };
}
/* Nicht komprimierbare Inhalte (Zufallstext) – so lässt sich die Grenze auch mit Komprimierung erreichen */
const addRandom = (p, { memKB = 0, chatKB = 0, tag = "x" }) =>
  p.evaluate(
    async ([memKB, chatKB, tag]) => {
      const rnd = (n) => {
        const u = new Uint8Array(Math.ceil((n * 3) / 4));
        for (let i = 0; i < u.length; i += 65536) crypto.getRandomValues(u.subarray(i, Math.min(u.length, i + 65536)));
        return b64(u).slice(0, n);
      };
      for (let i = 0; i < memKB / 20; i++) {
        const m = { ...S.memory[1], id: uid(), title: tag + " Speicher " + i, text: rnd(20000), supersedes: undefined };
        touch(m);
        S.memory.push(m);
      }
      if (chatKB) {
        const c = newChat(tag + " Zufallschat");
        for (let i = 0; i < chatKB / 10; i++) addMsg(c, { role: i % 2 ? "assistant" : "user", text: rnd(10000) });
      }
      await save();
    },
    [memKB, chatKB, tag],
  );
const blobOf = async (base) => {
  const rows = await (await fetch(base + "/__vault-dump")).json();
  return rows.filter((r) => r.blob).map((r) => ({ version: r.version, len: r.blob.length, v: JSON.parse(r.blob).v }));
};

test("Grenzen: Server und Test-Datenbank wie Cloudflare D1 (2.000.000 Byte) – 413 statt Absturz", async () => {
  const store = d1Store(sqliteD1());
  const tok = "c".repeat(64);
  const put = (id, blob, expected = 0) => handleVault({ method: "PUT", path: "/v1/vault/" + id, auth: "Bearer " + tok, body: JSON.stringify({ blob, expected }) }, store);
  expect(MAX_BLOB).toBeLessThan(2_000_000 - 200);
  expect((await put("a".repeat(32), "x".repeat(1_800_000))).status).toBe(200); // Grenze der App: sicher
  expect((await put("b".repeat(32), "x".repeat(MAX_BLOB))).status).toBe(200); // Grenze des Servers: passt noch in D1
  expect((await put("c".repeat(32), "x".repeat(MAX_BLOB + 1))).status).toBe(413);
  // ohne die Server-Grenze würde die Datenbank selbst ablehnen (wie D1)
  await expect(store.put("v:" + "d".repeat(32), { blob: "x".repeat(2_000_001) })).rejects.toThrow(/TOOBIG/);
});

test("Komprimierung: nur wenn alle Geräte sie lesen; Format 2 bleibt lesbar; deutlich kleiner; Größe in der Diagnose", async ({ browser }, info) => {
  test.setTimeout(90_000);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  await serve(port);
  const { a, b } = await twoDevices(browser, base);
  const r = await a.evaluate(async () => {
    const K = await vaultAccess(await syncCfg());
    const obj = { text: "Meetup Auslastung äöü 😀 ".repeat(5000) };
    const z = await seal(K, obj, true),
      p = await seal(K, obj, false);
    const now = Date.now();
    return {
      roundZ: JSON.stringify(await unseal(K, z)) === JSON.stringify(obj),
      roundP: JSON.stringify(await unseal(K, p)) === JSON.stringify(obj),
      vz: JSON.parse(z).v,
      vp: JSON.parse(p).v,
      ratio: z.length / p.length,
      gate: [zipAllowed({ x: { at: now, gz: true }, y: { at: now, gz: true } }), zipAllowed({ x: { at: now, gz: true }, y: { at: now, name: "iPad" } }), zipAllowed({ x: { at: now, gz: true }, y: { at: now - 100 * 864e5 } }), zipAllowed({ x: 1 }), zipAllowed({ x: { at: now, gz: true } })],
    };
  });
  expect(r).toMatchObject({ roundZ: true, roundP: true, vz: 3, vp: 2, gate: [true, false, true, false, false] });
  expect(r.ratio).toBeLessThan(0.2);
  // Erste Durchläufe: das andere Gerät hat noch keinen Vermerk → unkomprimiert; danach komprimiert
  await a.evaluate(() => syncOnce());
  await b.evaluate(() => syncOnce());
  await a.evaluate(() => syncOnce());
  await b.evaluate(() => syncOnce());
  expect((await blobOf(base)).map((x) => x.v).sort()).toEqual([2, 3]); // Tresor komprimiert; Wiederherstellungsschlüssel bleibt Format 2
  expect(await a.evaluate(async () => (await runChecks()).synccodec)).toMatch(/^OK .*von höchstens 1758 KB \(\d+ %\), komprimiert/);
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test("Gemischter Betrieb mit 2.18.1: unkomprimiert bis beide Geräte 2.18.2 haben, dann komprimiert – ohne Datenverlust", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const port = await freePort();
  const BASE = `http://127.0.0.1:${port}`; // gemeinsamer Tresor-Server
  const portOld = await freePort();
  const OLD = `http://127.0.0.1:${portOld}`; // Adresse des iPads (zuerst 2.18.1, dann aktualisiert)
  await serve(port);
  let srvOld = await serve(portOld, V2181);
  const a = await device(browser, "iPhone", BASE);
  await a.evaluate(async (s) => {
    S = s;
    migrate();
    await save();
    return syncCreate();
  }, v2State());
  // iPad: eigene Adresse, Tresor-Server wie beim iPhone; Antworten nur um CORS ergänzt (Inhalte bleiben verschlüsselt)
  const ctx = await browser.newContext({ serviceWorkers: "block", bypassCSP: true, baseURL: OLD });
  ctxs.push(ctx);
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), BASE);
  const cors = { "access-control-allow-origin": OLD, "access-control-allow-headers": "*", "access-control-allow-methods": "GET, PUT, POST, DELETE, OPTIONS" };
  await ctx.route(BASE + "/v1/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const res = await r.fetch();
    await r.fulfill({ response: res, headers: { ...res.headers(), ...cors } });
  });
  const b = await ctx.newPage();
  b.errors = [];
  b.on("pageerror", (e) => b.errors.push("iPad: " + e.message));
  await b.goto("/");
  await ready(b);
  expect(await b.evaluate(() => APP_VERSION)).toBe("2.18.1");
  await pair(a, b);
  await a.evaluate(async () => {
    const t = { ...S.tasks[0], id: uid(), title: "neu auf dem iPhone" };
    touch(t);
    S.tasks.push(t);
    await save();
  });
  for (let i = 0; i < 2; i++) {
    expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  }
  expect((await blobOf(BASE)).map((x) => x.v)).not.toContain(3); // altes Gerät liest weiter
  expect(await b.evaluate(() => S.tasks.some((t) => t.title === "neu auf dem iPhone"))).toBe(true);
  const cfgB = await b.evaluate(() => kvGet("sync-config"));
  // iPad wird aktualisiert (gleiche Adresse, gleicher Gerätespeicher)
  await stop(srvOld);
  srvOld = await serve(portOld);
  await reloadReady(b);
  expect(await b.evaluate(() => APP_VERSION)).toBe(APP);
  const cfgB2 = await b.evaluate(() => kvGet("sync-config"));
  expect({ vid: cfgB2.vid, token: cfgB2.token, mk: cfgB2.mk }).toEqual({ vid: cfgB.vid, token: cfgB.token, mk: cfgB.mk });
  await b.evaluate(async () => {
    const t = { ...S.tasks[0], id: uid(), title: "neu auf dem iPad" };
    touch(t);
    S.tasks.push(t);
    await save();
  });
  for (let i = 0; i < 2; i++) {
    expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  }
  expect((await blobOf(BASE)).map((x) => x.v)).toContain(3);
  const t = (p) => p.evaluate(() => S.tasks.map((x) => x.title).sort());
  expect(await t(a)).toEqual(await t(b));
  expect(await t(a)).toEqual(expect.arrayContaining(["neu auf dem iPhone", "neu auf dem iPad"]));
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test("Über der Grenze: automatisch verkleinert (ältere Chat-Nachrichten bleiben auf dem Gerät), nichts geht verloren, Hinweis erscheint", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  await serve(port);
  const { a, b } = await twoDevices(browser, base);
  // 1,2 MB Gedächtnis + 1,0 MB Chat (nicht komprimierbar) → ohne Verkleinerung über 1.800.000 Zeichen
  await addRandom(a, { memKB: 1200, chatKB: 1000, tag: "iPhone" });
  const ra = await a.evaluate(() => syncOnce());
  expect(ra).toMatchObject({ ok: true, pushed: true });
  const st = await a.evaluate(() => ({ size: SYNC.size, reduced: SYNC.reduced, log: LOG.some((e) => e.code === "sync.reduziert"), msgs: S.chatMsgs.length }));
  expect(st.size).toBeLessThanOrEqual(1_800_000);
  expect(st.reduced).toBeGreaterThan(0);
  expect(st.log).toBe(true);
  expect(st.msgs).toBe(100); // auf dem iPhone bleibt alles
  expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  const bs = await b.evaluate(() => ({ mem: S.memory.filter((m) => /iPhone Speicher/.test(m.title)).length, msgs: S.chatMsgs.length }));
  expect(bs.mem).toBe(60); // das ganze Gedächtnis ist angekommen
  expect(bs.msgs).toBeGreaterThan(0);
  expect(bs.msgs).toBeLessThan(100); // nur die neuesten Nachrichten
  // erneute Synchronisierung löscht auf dem iPhone nichts (Fehlen ≠ Löschen)
  await a.evaluate(() => syncOnce());
  expect(await a.evaluate(() => S.chatMsgs.length)).toBe(100);
  const f = await a.evaluate(async () => (await loadSyncState(), syncFinding()));
  expect(f.sev).toBe(2);
  expect(f.title).toBe("Synchronisierte Daten nahe an der Speichergrenze");
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test("Zu groß auch nach Verkleinerung: nichts hochgeladen, Server-Stand und Gerätedaten unverändert, sofortige Störungsmeldung", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  await serve(port);
  const { a, b } = await twoDevices(browser, base);
  expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  const before = await blobOf(base);
  await addRandom(a, { memKB: 2400, tag: "Riesig" });
  const n = await a.evaluate(() => S.memory.length);
  const r = await a.evaluate(() => syncOnce());
  expect(r.ok).toBe(false);
  expect(r.error).toContain("Datenmenge zu groß für die Synchronisierung");
  expect(r.error).toContain("alle Daten bleiben auf diesem Gerät");
  expect(await blobOf(base)).toEqual(before); // Server unverändert
  expect(await a.evaluate(() => S.memory.length)).toBe(n); // Gerät unverändert
  const d = await a.evaluate(async () => {
    await loadSyncState();
    return { f: syncFinding(), kind: SYNC.errorKind, scan: incidentScan().map((x) => x.key) };
  });
  expect(d.kind).toBe("groesse");
  expect(d.f).toMatchObject({ sev: 2, title: "Synchronisierung angehalten: Datenmenge zu groß" });
  expect(d.scan.filter((k) => /sync/.test(k))).toEqual(["err:sync.groesse"]);
  // das andere Gerät synchronisiert weiter (holt nur nichts Neues)
  expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test("Server meldet 413 (z. B. ältere Server-Fassung): als „zu groß“ erkannt, nicht als Netzfehler", async ({ page }) => {
  await page.addInitScript(() => (window.VL_SYNC_URL = "http://127.0.0.1:4173"));
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(async () => {
    await syncCreate();
    const T = { get: async () => null, put: async () => Promise.reject(Object.assign(new Error("Server 413"), { status: 413 })) };
    const cfg = await syncCfg();
    cfg.version = 0;
    await saveCfg(cfg);
    const res = await syncOnce(T);
    await loadSyncState();
    return { res, kind: SYNC.errorKind, f: syncFinding() };
  });
  expect(r.kind).toBe("groesse");
  expect(r.res.error).toContain("Server lehnt die Datenmenge ab");
  expect(r.f).toMatchObject({ sev: 2 });
});

test("Warnstufen: ab 50 % Hinweis, ab 75 % dringend (Störungsmeldung), darunter nichts", async ({ page }) => {
  await page.addInitScript(() => (window.VL_SYNC_URL = "http://127.0.0.1:4173"));
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(async () => {
    await syncCreate();
    const at = async (pct, reduced = 0) => {
      SYNC.size = Math.round(SYNC_LIMIT * pct);
      SYNC.reduced = reduced;
      SYNC.error = null;
      const c = await syncCfg();
      c.devices = { a: { at: Date.now() }, b: { at: Date.now() } };
      await saveCfg(c);
      await loadSyncState();
      const f = syncFinding();
      return f ? f.sev + " " + f.title + " | " + f.detail : null;
    };
    const out = { low: await at(0.3), mid: await at(0.55), high: await at(0.8), red: await at(0.4, 1) };
    out.scan = incidentScan().map((x) => x.key);
    return out;
  });
  expect(r.low).toBeNull();
  expect(r.mid).toMatch(/^1 Synchronisierte Daten werden groß \| \d+ KB von höchstens 1758 KB \(55 %\)/);
  expect(r.high).toMatch(/^2 Synchronisierte Daten nahe an der Speichergrenze \| .*\(80 %\)/);
  expect(r.red).toMatch(/^1 .*ältere Chat-Nachrichten/);
});

test("Rückbau eines Geräts auf 2.18.1 bei komprimiertem Tresor: Fehler wird angezeigt, keine Daten verändert; nach erneutem Update läuft alles", async ({ browser }, info) => {
  test.setTimeout(150_000);
  const port = await freePort();
  const BASE = `http://127.0.0.1:${port}`;
  const portB = await freePort();
  const URLB = `http://127.0.0.1:${portB}`;
  await serve(port);
  let srvB = await serve(portB);
  const a = await device(browser, "iPhone", BASE);
  await a.evaluate(async (s) => ((S = s), migrate(), await save(), syncCreate()), v2State());
  const ctx = await browser.newContext({ serviceWorkers: "block", bypassCSP: true, baseURL: URLB });
  ctxs.push(ctx);
  await ctx.addInitScript((u) => (window.VL_SYNC_URL = u), BASE);
  const cors = { "access-control-allow-origin": URLB, "access-control-allow-headers": "*", "access-control-allow-methods": "GET, PUT, POST, DELETE, OPTIONS" };
  await ctx.route(BASE + "/v1/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const res = await r.fetch();
    await r.fulfill({ response: res, headers: { ...res.headers(), ...cors } });
  });
  const b = await ctx.newPage();
  b.errors = [];
  b.on("pageerror", (e) => b.errors.push("iPad: " + e.message));
  await b.goto("/");
  await ready(b);
  await pair(a, b);
  for (let i = 0; i < 2; i++) {
    expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  }
  expect((await blobOf(BASE)).map((x) => x.v)).toContain(3);
  // iPad wird auf 2.18.1 zurückgesetzt
  await stop(srvB);
  srvB = await serve(portB, V2181);
  await reloadReady(b);
  expect(await b.evaluate(() => APP_VERSION)).toBe("2.18.1");
  const before = await b.evaluate(() => JSON.stringify([S.memory, S.tasks, S.chats, S.chatMsgs, S.metrics]));
  const server = await blobOf(BASE);
  const r = await b.evaluate(() => syncOnce());
  expect(r.ok).toBe(false);
  expect(r.error).toContain("nichts verändert");
  expect(await b.evaluate(() => JSON.stringify([S.memory, S.tasks, S.chats, S.chatMsgs, S.metrics]))).toBe(before);
  expect(await blobOf(BASE)).toEqual(server);
  // erneut aktualisiert: liest den komprimierten Tresor, nichts verloren
  await stop(srvB);
  srvB = await serve(portB);
  await reloadReady(b);
  expect(await b.evaluate(() => APP_VERSION)).toBe(APP);
  expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  expect(await b.evaluate(() => JSON.stringify([S.memory, S.tasks, S.chats, S.chatMsgs, S.metrics]))).toBe(before);
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test("Ältere Chat-Nachrichten: nie gelöscht, nicht übertragene deutlich angezeigt und als Befund erkannt", async ({ browser }) => {
  test.setTimeout(120_000);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  await serve(port);
  const { a, b } = await twoDevices(browser, base);
  await a.evaluate(async () => {
    const c = newChat("Langer Chat");
    for (let i = 0; i < 100; i++) addMsg(c, { role: i % 2 ? "assistant" : "user", text: "Nachricht " + i });
    await save();
  });
  for (let i = 0; i < 3; i++) {
    expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  }
  expect(await a.evaluate(() => S.chatMsgs.length)).toBe(100); // nichts gelöscht, auch nach mehreren Durchläufen
  expect(await b.evaluate(() => S.chatMsgs.length)).toBe(80); // die neuesten 80
  const r = await a.evaluate(async () => {
    await loadSyncState();
    const f = findings().find((x) => x.id === "sys-sync-chat");
    await syncSheet();
    return { f: f && { sev: f.sev, title: f.title, all: JSON.stringify(f) }, rest: (document.getElementById("syChatRest") || {}).textContent, size: (document.getElementById("sySize") || {}).textContent };
  });
  expect(r.f).toMatchObject({ sev: 1, title: "20 ältere Chat-Nachrichten nur auf diesem Gerät" });
  expect(r.f.all).toContain("nichts wird gelöscht");
  expect(r.rest).toContain("20 ältere Chat-Nachrichten nur auf diesem Gerät");
  expect(r.size).toMatch(/Datenmenge: \d+ KB von höchstens 1758 KB/);
  // Gerät ohne Rest: kein Befund
  expect(await b.evaluate(async () => (await loadSyncState(), findings().some((x) => x.id === "sys-sync-chat")))).toBe(false);
  expect([...a.errors, ...b.errors]).toEqual([]);
});

test("Neu gekoppeltes Gerät ohne Komprimierung (z. B. altes iOS): verständliche Meldung, nichts verändert; Gerät mit Komprimierung liest den Tresor", async ({ browser }) => {
  test.setTimeout(150_000);
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  await serve(port);
  const { a, b } = await twoDevices(browser, base);
  for (let i = 0; i < 2; i++) {
    await a.evaluate(() => syncOnce());
    await b.evaluate(() => syncOnce());
  }
  expect((await blobOf(base)).map((x) => x.v)).toContain(3);
  // drittes Gerät mit Komprimierung: koppeln und lesen
  const c = await device(browser, "iPad neu", base);
  await pair(a, c);
  expect(await c.evaluate(() => S.tasks.map((t) => t.title).sort())).toEqual(await a.evaluate(() => S.tasks.map((t) => t.title).sort()));
  // viertes Gerät ohne Komprimierung (Browser ohne CompressionStream)
  const ctx = await browser.newContext({ serviceWorkers: "block", baseURL: base });
  ctxs.push(ctx);
  await ctx.addInitScript((u) => {
    window.VL_SYNC_URL = u;
    delete window.CompressionStream;
    delete window.DecompressionStream;
  }, base);
  const d = await ctx.newPage();
  d.errors = [];
  d.on("pageerror", (e) => d.errors.push("alt: " + e.message));
  // ab 2.59: jede schreibende Anfrage des alten Geräts festhalten – die eigentliche Aussage „nichts verändert“
  const dSchreibt = [];
  d.on("request", (q) => q.method() !== "GET" && /\/v1\/vault\//.test(q.url()) && !/\/pair\//.test(q.url()) && dSchreibt.push(q.method() + " " + q.url()));
  await d.goto("/");
  await ready(d);
  const before = await d.evaluate(() => JSON.stringify([S.memory, S.tasks]));
  // Ursache Lauf #663 (WebKit iPad, 24.12.2026): Gerät c synchronisierte nach der Kopplung regulär automatisch (syncSoon,
  // bis 4 s später) und schrieb Version 8, während die Momentaufnahme Version 7 enthielt. Darum zuerst die automatischen
  // Durchgänge der anderen Geräte abschließen, dann die Momentaufnahme; geprüft wird weiterhin der ganze Tresor.
  for (const p of [a, b, c])
    await p.evaluate(async () => {
      clearTimeout(syncTimer);
      await syncOnce();
      clearTimeout(syncTimer);
    });
  const server = await blobOf(base);
  const code = await a.evaluate(async () => (await pairStart()).code);
  const jd = await d.evaluate((x) => pairJoin(x), code);
  expect((await a.evaluate(() => pairCheckA())).sas).toBe(jd.sas);
  await a.evaluate(() => pairApprove());
  await d.evaluate(() => pairCheckB());
  const r = await d.evaluate(async () => {
    const res = await syncOnce();
    await loadSyncState();
    return { res, f: syncFinding() };
  });
  expect(r.res.ok).toBe(false);
  expect(r.res.error).toContain("Dieses Gerät kann die komprimierten Daten nicht lesen");
  expect(r.res.error).toContain("nichts verändert");
  expect(r.f).toMatchObject({ sev: 2, title: "Dieses Gerät kann die synchronisierten Daten nicht lesen" });
  expect(await d.evaluate(() => JSON.stringify([S.memory, S.tasks]))).toBe(before);
  expect(await blobOf(base)).toEqual(server);
  expect(dSchreibt).toEqual([]);
  expect([...a.errors, ...b.errors, ...c.errors, ...d.errors]).toEqual([]);
});

test("Prognose der Datenmenge: absehbare Grenze → Hinweis und Meldung an Claude; gleichbleibend → nichts", async ({ page }) => {
  await page.addInitScript(() => (window.VL_SYNC_URL = "http://127.0.0.1:4173"));
  await page.goto("/");
  await ready(page);
  const r = await page.evaluate(async () => {
    await syncCreate();
    const set = async (hist) => {
      const c = await syncCfg();
      c.sizeHist = hist;
      c.devices = { a: { at: Date.now() }, b: { at: Date.now() } };
      await saveCfg(c);
      SYNC.size = hist[hist.length - 1].s;
      SYNC.error = null;
      await loadSyncState();
      return { f: findings().find((x) => x.id === "sys-sync-trend") || null, scan: incidentScan().map((x) => x.key), t: syncTrend() };
    };
    const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    const wachsend = await set([{ d: day(30), s: 100000 }, { d: day(0), s: 400000 }]); // +10.000 Zeichen/Tag
    const flach = await set([{ d: day(30), s: 250000 }, { d: day(0), s: 260000 }]);
    const kurz = await set([{ d: day(5), s: 100000 }, { d: day(0), s: 400000 }]); // unter 14 Tagen: keine Aussage
    return { wachsend, flach, kurz };
  });
  expect(r.wachsend.t.days).toBeLessThan(120);
  expect(r.wachsend.f).toMatchObject({ sev: 1 });
  expect(r.wachsend.f.title).toMatch(/^Synchronisierte Daten wachsen: Warnschwelle in etwa \d+ Tagen$/);
  expect(r.wachsend.scan).toContain("sync-prognose");
  expect(r.flach.f).toBeNull();
  expect(r.flach.scan).not.toContain("sync-prognose");
  expect(r.kurz.t).toBeNull();
});
