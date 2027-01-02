// LIVE-Prüfung nach einer Veröffentlichung (ab 2.21.0): die echte App auf GitHub Pages und der echte Synchronisierungs-Server.
// - Start auf iPhone- und iPad-Größe (Version, Datenversion, Finanzen erreichbar, keine Fehler, keine fremden Adressen)
// - Update vom vorherigen veröffentlichten Stand (Originalcode 2.20.0, Datenversion 5) auf die veröffentlichten Dateien
// - Kopplung und Synchronisierung zweier neuer Geräte, Server sieht nur verschlüsselte Daten, Zugangsschutz
// Sicher: nur künstliche Daten in neuen, leeren Browsern; der Test-Tresor wird am Ende gesperrt. Keine Kosten.
// Läuft nur mit LIVE=1 (Ablauf „Live-Prüfung Veröffentlichung“). Erwartete Version: LIVE_VERSION (sonst die des Repositorys).
import { test, expect, devices } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import { v2State } from "./fixtures.mjs";
import { APP, SCHEMA } from "./version.mjs";

const BASE = "https://vivalink-management.github.io/vivalink-ai/";
const SYNC = "https://vivalink-sync.hidden-art-0326.workers.dev";
// eigene Gegenstellen (nach der Kopplung fragt die App z. B. den Status des Hintergrund-Agenten ab)
const CI_RE = /^https:\/\/api\.github\.com\/repos\/vivalink-management\/vivalink-ai\/(actions\/runs(\?|\/\d+\/jobs\?)|check-runs\/\d+\/annotations$)/;
const OWN = [SYNC, "https://vivalink-agent.hidden-art-0326.workers.dev", "https://vivalink-ki.hidden-art-0326.workers.dev"];
test.skip(!process.env.LIVE, "nur mit LIVE=1");
const VERSION = process.env.LIVE_VERSION || APP;
test.setTimeout(240_000);

async function dev(browser, name, out, opt = {}) {
  const { defaultBrowserType, ...d } = devices[name];
  const ctx = await browser.newContext({ ...d, serviceWorkers: opt.sw ? "allow" : "block" });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => out.errors.push(name + ": " + e.message));
  p.on("request", (r) => {
    const u = r.url();
    // ab 2.61 (js/ci.js, nur veröffentlichte App): öffentliche GitHub-Schnittstelle, nur lesend, nur die Prüfläufe dieses
    // Repositorys – genau diese Abrufe sind erlaubt; jede andere fremde Adresse oder Methode bleibt ein Fehler
    if (CI_RE.test(u) && r.method() === "GET") return out.ci.push(u);
    if (!u.startsWith(BASE) && !OWN.some((o) => u.startsWith(o)) && !/^(data|blob):/.test(u)) out.ext.push(r.method() + " " + u);
  });
  return { ctx, p };
}
const ready = (p) => p.waitForFunction(() => typeof S !== "undefined" && S && S.studio, null, { timeout: 30000 });

test("Live: Start auf iPhone und iPad, Finanzen erreichbar, keine Fehler, keine fremden Adressen", async ({ browser }) => {
  const out = { errors: [], ext: [], ci: [] };
  for (const name of ["iPhone 15", "iPad (gen 7)"]) {
    const { ctx, p } = await dev(browser, name, out, { sw: true });
    await p.goto(BASE);
    await ready(p);
    const r = await p.evaluate(async () => ({ v: APP_VERSION, schema: SCHEMA, sv: S.v, fin: Array.isArray(S.fin), sw: !!(await navigator.serviceWorker.getRegistration()) }));
    console.log("ERGEBNIS " + name + " " + JSON.stringify(r));
    expect(r).toMatchObject({ v: VERSION, schema: SCHEMA, sv: SCHEMA, fin: true });
    await p.click('nav button[data-id="more"]');
    await p.click('[data-a="fin"]');
    await expect(p.locator(".sheet, #sheet").first()).toContainText("Finanzen");
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await ctx.close();
  }
  expect({ errors: out.errors, ext: out.ext }).toEqual({ errors: [], ext: [] });
});

test("Live: Update von 2.20.0 (Datenversion 5) auf die veröffentlichte Version (6) mit den echten Dateien; leerer Gedächtniseintrag erkannt, nicht ergänzt", async ({ browser }) => {
  const out = { errors: [], ext: [], ci: [] };
  const { ctx, p } = await dev(browser, "iPhone 15", out);
  const FIX = "tests/fixtures/legacy-v2200/";
  const legacy = async (route) => {
    let path = new URL(route.request().url()).pathname.replace(/^\/vivalink-ai\//, "") || "index.html";
    if (path.endsWith("/")) path += "index.html";
    let f = FIX + path;
    if (!existsSync(f)) f += ".txt"; // Vorlagen liegen als .txt im Repository
    if (!existsSync(f)) return route.fulfill({ status: 404, body: "" });
    const type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".html") || path.endsWith("/") ? "text/html" : f.endsWith(".js") || f.endsWith(".txt") ? "text/javascript" : f.endsWith(".html") ? "text/html" : f.endsWith(".json") ? "application/json" : f.endsWith(".css") ? "text/css" : f.endsWith(".png") ? "image/png" : "application/octet-stream";
    return route.fulfill({ status: 200, body: readFileSync(f), headers: { "content-type": type } });
  };
  await ctx.route(BASE + "**", legacy);
  await p.goto(BASE);
  await ready(p);
  expect(await p.evaluate(() => APP_VERSION)).toBe("2.20.0");
  // künstliche Startdaten einspielen; die alte App speichert beim Start ggf. selbst (Wettlauf, in WebKit beobachtet) –
  // deshalb prüfen, dass sie wirklich geladen sind, und höchstens dreimal einspielen
  const seedN = v2State().tasks.length;
  for (let i = 0; i < 3 && (await p.evaluate(() => S.tasks.length)) < seedN; i++) {
    await p.evaluate(async (s) => kvPut("state", s), v2State());
    await p.reload();
    await ready(p);
  }
  expect(await p.evaluate(() => S.tasks.length)).toBe(seedN);
  await p.evaluate(async () => {
    S.tasks.push({ id: "t-live", title: "Aufgabe aus 2.20.0 (künstlich)", prio: "hoch", area: "App", due: "2026-12-10", done: false, updatedAt: Date.now() });
    // Fehlerbild aus dem Gerätetest 2.20.0: Gedächtniseintrag ohne Inhalt (künstlich)
    S.memory.push({ id: "m-leer-live", cat: "Entscheidung", title: "Aktuelles operatives Unternehmensziel", text: "", status: "confirmed", date: "2026-12-02", reason: "", result: "", private: false, active: true, createdAt: Date.now(), updatedAt: Date.now() });
    await save();
  });
  const before = await p.evaluate(() => JSON.parse(JSON.stringify(S)));
  expect(before.v).toBe(5);
  await ctx.unroute(BASE + "**", legacy);
  await p.reload();
  await ready(p);
  const r = await p.evaluate(async () => ({ v: APP_VERSION, sv: S.v, fin: S.fin, tasks: S.tasks, memory: S.memory, chats: S.chats, metrics: S.metrics.length, safety: (await kvGet("safety-v5")) || null }));
  expect(r.v).toBe(VERSION);
  expect(r.sv).toBe(SCHEMA);
  expect(r.fin).toEqual([]);
  expect(r.tasks).toEqual(before.tasks);
  expect(r.memory).toEqual(before.memory);
  expect(r.chats).toEqual(before.chats);
  expect(r.metrics).toBe(before.metrics.length);
  expect(r.safety && r.safety.data.tasks).toEqual(before.tasks);
  // ab 2.22.0: leerer Eintrag als Befund erkannt, für die KI gekennzeichnet, Inhalt nicht erfunden
  if (await p.evaluate(() => typeof memFindings === "function")) {
    const g = await p.evaluate(() => {
      const L = [];
      memFindings((...a) => L.push(a[0]));
      return { befund: L.includes("g-leer"), text: S.memory.find((m) => m.id === "m-leer-live").text, ki: memContext("Was ist unser aktuelles Unternehmensziel?", [], { freigaben: { gedaechtnis: true } }, "beratung").text.includes("INHALT FEHLT") }; // tatsächliche Eingabe der KI (Gedächtnis-Kontext)
    });
    console.log("ERGEBNIS leerer-eintrag " + JSON.stringify(g));
    expect(g).toEqual({ befund: true, text: "", ki: true });
  }
  console.log("ERGEBNIS migration " + JSON.stringify({ v: r.v, schema: r.sv, aufgaben: r.tasks.length, gedaechtnis: r.memory.length, sicherung: !!r.safety }));
  await ctx.close();
  expect({ errors: out.errors, ext: out.ext }).toEqual({ errors: [], ext: [] });
});

test("Live: zwei Geräte koppeln und synchronisieren über den echten Server – auch Finanzen; Zugangsschutz; Test-Tresor danach gesperrt", async ({ browser }) => {
  const out = { errors: [], ext: [], ci: [] };
  const toast = (p, t) => p.waitForFunction((t) => (document.querySelector("#toast") || {}).textContent?.includes(t), t, { timeout: 30000 });
  const { p: A } = await dev(browser, "iPhone 15", out);
  await A.goto(BASE);
  await ready(A);
  await A.evaluate(async () => {
    const x = { id: "live-a", title: "Künstliche Aufgabe (Live-Prüfung 2.21.0)", prio: "mittel", area: "App", due: "", done: false };
    touch(x);
    S.tasks.push(x);
    await save();
  });
  await A.click('nav button[data-id="more"]');
  await A.click('button[data-a="sync"]');
  await A.click('button[data-a="syNew"]');
  await toast(A, "Synchronisierung eingerichtet");
  await A.click('button[data-a="syRecDone"]');
  await A.click('button[data-a="syAdd"]');
  const code = (await A.locator("#syCodeOut").textContent()).trim();
  const { p: B } = await dev(browser, "iPad (gen 7)", out);
  await B.goto(BASE);
  await ready(B);
  await B.click('nav button[data-id="more"]');
  await B.click('button[data-a="sync"]');
  await B.fill("#syIn", code);
  await B.click('button[data-a="syJoin"]');
  const sasB = (await B.locator("#sySas").textContent()).trim();
  await A.locator("#sySas").waitFor({ timeout: 20000 });
  expect((await A.locator("#sySas").textContent()).trim()).toBe(sasB);
  await A.click('button[data-a="syPairOk"]');
  await toast(B, "Synchronisiert");
  expect(await B.evaluate(() => S.tasks.some((t) => t.id === "live-a"))).toBe(true);
  // Finanzen: iPhone → iPad
  await A.evaluate(async () => {
    S.fin.push(cleanFin({ id: "live-fin", art: "ausgabe", betrag: 12.5, datum: "2026-12-03", kat: "Software und IT", text: "künstlich", updatedAt: Date.now() }));
    await save();
    return syncOnce();
  });
  const bs = await B.evaluate(() => syncOnce());
  expect(bs.ok).toBe(true);
  expect(await B.evaluate(() => S.fin.map((r) => [r.id, r.betrag]))).toEqual([["live-fin", 12.5]]);
  // iPad → iPhone
  await B.evaluate(async () => {
    const x = { id: "live-b", title: "Vom iPad (künstlich)", prio: "mittel", area: "App", due: "", done: false };
    touch(x);
    S.tasks.push(x);
    await save();
    return syncOnce();
  });
  await A.evaluate(() => syncOnce());
  expect(await A.evaluate(() => S.tasks.some((t) => t.id === "live-b"))).toBe(true);
  expect(await A.evaluate(() => syncSelfTest())).toMatch(/^OK/);
  // Schutz: Server sieht nur verschlüsselte Daten; falscher Zugang abgewiesen; fremde Herkunft ohne CORS-Freigabe
  const cfg = await A.evaluate(() => kvGet("sync-config"));
  const raw = await (await fetch(SYNC + "/v1/vault/" + cfg.vid, { headers: { authorization: "Bearer " + cfg.token } })).text().catch(() => "");
  const wrong = await fetch(SYNC + "/v1/vault/" + cfg.vid, { headers: { authorization: "Bearer " + "f".repeat(64) } });
  expect(wrong.status).toBe(401);
  const foreign = await fetch(SYNC + "/v1/health", { headers: { origin: "https://fremd.example.com" } });
  expect(foreign.headers.get("access-control-allow-origin")).not.toBe("https://fremd.example.com");
  console.log("ERGEBNIS sync " + JSON.stringify({ gekoppelt: true, finanzen: true, falscherZugang: wrong.status, klartextAufServer: /Künstliche Aufgabe|live-fin/.test(raw) }));
  expect(/Künstliche Aufgabe|live-fin|Software und IT/.test(raw)).toBe(false);
  // aufräumen: Test-Tresor sperren (Schlüsselwechsel sperrt das iPad; danach Tresor mit eigenem Zugang löschen)
  const rot = await A.evaluate(() => syncRotate());
  expect(rot.ok).toBe(true);
  expect(await B.evaluate(() => syncOnce()).then((r) => !r.ok && /gesperrt/.test(r.error))).toBe(true);
  const nc = await A.evaluate(() => kvGet("sync-config"));
  const del = await fetch(SYNC + "/v1/vault/" + nc.vid, { method: "DELETE", headers: { authorization: "Bearer " + nc.token } });
  console.log("ERGEBNIS aufraeumen " + JSON.stringify({ schluesselwechsel: rot.ok, ipadGesperrt: true, neuerTresorGeloescht: del.status }));
  expect(out.errors).toEqual([]);
  expect(out.ext).toEqual([]);
  // GitHub-Abruf gedrosselt: je Gerät höchstens ein Abruf (1 Liste + je 6 rote Läufe Aufträge + 2 Hinweislisten = 19)
  expect(out.ci.length).toBeLessThanOrEqual(2 * 19);
});
