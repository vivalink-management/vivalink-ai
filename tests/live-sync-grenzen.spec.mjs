// LIVE-Prüfung der Speichergrenze am echten Synchronisierungs-Server (Cloudflare Worker + D1, kostenloser Tarif).
// Sicher für produktive Daten: Jeder Versuch nutzt einen NEUEN, zufälligen Tresor (eigene Kennung und eigener Schlüssel);
// bestehende Tresore werden weder gelesen noch beschrieben. Inhalte sind Zufallsdaten. Nach jedem Versuch wird der
// Test-Tresor gesperrt (DELETE; übrig bleibt nur ein Sperrvermerk von rund 150 Byte). Wenige Schreibvorgänge, keine Kosten.
// Läuft nur mit LIVE=1 (GitHub Actions: Ablauf „Live-Prüfung Speichergrenze“).
import { test, expect } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { ready } from "./helpers.mjs";

const SYNC = process.env.LIVE_SYNC || "https://vivalink-sync.hidden-art-0326.workers.dev";
test.skip(!process.env.LIVE, "nur mit LIVE=1");
test.setTimeout(240_000);

const hex = (n) => randomBytes(n).toString("hex");
const sha = (s) => createHash("sha256").update(s).digest("hex");
async function call(method, id, token, body) {
  const t0 = Date.now();
  try {
    const r = await fetch(SYNC + "/v1/vault/" + id, { method, headers: { authorization: "Bearer " + token, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch {}
    return { status: r.status, ms: Date.now() - t0, j, cors: r.headers.get("access-control-allow-origin"), text: j ? "" : text.slice(0, 120) };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, error: String(e.message || e) };
  }
}
/* Ein Versuch mit neuem Tresor: hochladen, zurücklesen, vergleichen, sperren */
async function versuch(blob) {
  const id = hex(16),
    token = hex(32);
  const put = await call("PUT", id, token, { blob, expected: 0 });
  const out = { zeichen: blob.length, put: put.status, ms: put.ms, cors: put.cors, fehler: put.error || put.text || (put.j && put.j.error) || null };
  if (put.status === 200) {
    const get = await call("GET", id, token);
    out.get = get.status;
    out.gleich = get.status === 200 && get.j && sha(get.j.blob) === sha(blob);
    out.getMs = get.ms;
  } else {
    const get = await call("GET", id, token);
    out.danach = get.status; // 404 = nichts angelegt
  }
  const del = await call("DELETE", id, token);
  out.gesperrt = del.status === 200 || del.status === 404;
  return out;
}
const zufall = (n) => randomBytes(Math.ceil((n * 3) / 4)).toString("base64").slice(0, n);

test("Live: Speichergrenze des echten Servers – sichere Grenze der App funktioniert, zu große Blöcke richten keinen Schaden an", async () => {
  const L = [];
  // Über 2.000.000: nur protokolliert – Cloudflare dokumentiert 2 MB je Eintrag, setzt das aber (01.12.2026) nicht hart
  // durch; die App richtet sich trotzdem nach der dokumentierten Grenze. 4.200.000 liegt über der heutigen Server-Grenze.
  for (const n of [300_000, 1_000_000, 1_800_000, 1_950_000, 1_950_100, 2_100_000, 4_200_000]) {
    const r = await versuch(JSON.stringify({ v: 2, iv: zufall(16), ct: zufall(n - 40) }));
    L.push(r);
    console.log("ERGEBNIS " + JSON.stringify(r));
  }
  // Bis zur Grenze der App (1.800.000 Zeichen): angenommen, unverändert zurückgelesen, innerhalb der Rechenzeit
  for (const r of L.filter((x) => x.zeichen <= 1_800_000)) expect(r, JSON.stringify(r)).toMatchObject({ put: 200, get: 200, gleich: true, gesperrt: true });
  // Ab Worker 2.18.2 (bereitgestellt 01.12.2026): über 1.950.000 Zeichen 413 mit CORS-Kopf, nichts angelegt
  for (const r of L.filter((x) => x.zeichen > 1_950_000)) expect(r, JSON.stringify(r)).toMatchObject({ put: 413, fehler: "too large", danach: 404, cors: "https://vivalink-management.github.io" });
  // Kein Fall richtet Schaden an: angenommen → unverändert zurückgelesen; abgelehnt → nichts angelegt; immer gesperrt
  for (const r of L) {
    if (r.put === 200) expect(r.gleich, JSON.stringify(r)).toBe(true);
    else expect(r.danach, JSON.stringify(r)).toBe(404);
    expect(r.gesperrt, JSON.stringify(r)).toBe(true);
  }
});

test("Live: echte App-Daten (2.18.2, komprimiert und unkomprimiert) über den echten Server – Ende-zu-Ende verschlüsselt, unverändert zurück", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  // künstliche, realistisch große Daten in einem NEUEN Tresor-Schlüssel (nur in diesem Test)
  const made = await page.evaluate(async () => {
    const cfg = newVaultCfg();
    const K = await vaultAccess(cfg);
    const satz = "Meetup-Auslastung und Rückmeldungen äöüß € 😀 ";
    const data = { memory: [], chatMsgs: [] };
    for (let i = 0; i < 400; i++) data.chatMsgs.push({ id: "m" + i, text: satz.repeat(40) + i });
    const z = await seal(K, { format: "vivalink-sync", data }, true);
    const p = await seal(K, { format: "vivalink-sync", data }, false);
    window.__k = K;
    window.__d = JSON.stringify(data);
    return { z, p, raw: window.__d.length };
  });
  console.log("ERGEBNIS App-Daten " + JSON.stringify({ roh: made.raw, komprimiert: made.z.length, unkomprimiert: made.p.length }));
  for (const blob of [made.z, made.p]) {
    const id = hex(16),
      token = hex(32);
    expect((await call("PUT", id, token, { blob, expected: 0 })).status).toBe(200);
    const get = await call("GET", id, token);
    expect(get.status).toBe(200);
    expect(await page.evaluate(async (b) => JSON.stringify((await unseal(window.__k, b)).data) === window.__d, get.j.blob)).toBe(true);
    expect((await call("DELETE", id, token)).status).toBe(200);
  }
});

test("Live: veröffentlichte App koppelt zwei Geräte über den echten Server – komprimiert ab zwei Geräten, alles kommt an, Test-Tresor danach gesperrt", async ({ browser }) => {
  const SITE = process.env.LIVE_APP || "https://vivalink-management.github.io/vivalink-ai/";
  const errors = [];
  const dev = async (name) => {
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(name + ": " + e.message));
    await p.goto(SITE);
    await p.waitForFunction(() => window.VL_READY, null, { timeout: 30_000 });
    return p;
  };
  const a = await dev("iPhone");
  const b = await dev("iPad");
  expect(await a.evaluate(() => APP_VERSION)).toMatch(/^2\.18\.[2-9]|^2\.(19|[2-9]\d)\./);
  // nur künstliche Daten in einem NEUEN Tresor
  await a.evaluate(async () => {
    S.tasks.push({ id: uid(), title: "Live-Test Aufgabe", prio: "hoch", area: "App", due: "", done: false, updatedAt: Date.now() });
    const c = newChat("Live-Test Chat");
    for (let i = 0; i < 90; i++) addMsg(c, { role: i % 2 ? "assistant" : "user", text: "Live-Test Nachricht " + i + " äöü 😀" });
    await save();
    return syncCreate();
  });
  const code = await a.evaluate(async () => (await pairStart()).code);
  const jb = await b.evaluate((c) => pairJoin(c), code);
  expect((await a.evaluate(() => pairCheckA())).sas).toBe(jb.sas);
  expect((await a.evaluate(() => pairApprove())).ok).toBe(true);
  expect(await b.evaluate(() => pairCheckB())).toMatchObject({ state: "done", ok: true });
  for (let i = 0; i < 2; i++) {
    expect(await a.evaluate(() => syncOnce())).toMatchObject({ ok: true });
    expect(await b.evaluate(() => syncOnce())).toMatchObject({ ok: true });
  }
  const st = async (p) => p.evaluate(async () => ({ cfg: await syncCfg(), tasks: S.tasks.some((t) => t.title === "Live-Test Aufgabe"), msgs: S.chatMsgs.length }));
  const [sa, sb] = [await st(a), await st(b)];
  console.log("ERGEBNIS App live " + JSON.stringify({ a: { size: sa.cfg.size, zip: sa.cfg.zip, unsynced: sa.cfg.unsynced, msgs: sa.msgs }, b: { size: sb.cfg.size, zip: sb.cfg.zip, msgs: sb.msgs } }));
  expect(sb.tasks).toBe(true);
  expect(sa.msgs).toBe(90); // nichts gelöscht
  expect(sb.msgs).toBe(80); // neueste 80 je Chat
  expect(sa.cfg.unsynced).toEqual({ n: 10, chats: 1 });
  expect(sa.cfg.zip || sb.cfg.zip).toBe(true); // ab zwei Geräten komprimiert
  // Test-Tresor und Wiederherstellung sperren (keine Daten bleiben auf dem Server)
  const r = await a.evaluate(async () => {
    const c = await syncCfg();
    const T = transport();
    return [await T.revoke({ id: c.vid, token: c.token }), c.rid ? await T.revoke({ id: c.rid, token: c.rtok }) : true];
  });
  expect(r).toEqual([true, true]);
  expect(errors).toEqual([]);
});
