// Service Worker: Die Aktivierung darf nie hängen (CI 03.12.2026, WebKit: Service Worker blieb „activating“, die Seite
// „loading“ – alle Anfragen der Seite warteten auf das Ende der Aktivierung, die App startete nicht).
// Geprüft mit dem echten sw.js in einer nachgebildeten Service-Worker-Umgebung (Node vm):
// - hängt clients.claim() oder das Löschen alter Speicher, endet die Aktivierung trotzdem nach höchstens AKT_MAX,
// - im Normalfall werden alte Speicher sofort gelöscht und die Seiten übernommen,
// - nach einem Neustart des Service Workers wird das Aufräumen bei der nächsten Anfrage nachgeholt.
import { test, expect } from "@playwright/test";
import { swReady } from "./helpers.mjs";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const nie = () => new Promise(() => {});

function swUmgebung({ claim = async () => {}, loeschen = null } = {}) {
  const handler = {};
  const speicher = new Set(["vivalink-2.0.0", "vivalink-test-2.0.0", "fremd"]);
  const log = { claim: 0, geloescht: [], skip: 0 };
  const self = {
    location: { origin: "http://127.0.0.1:4173" },
    addEventListener: (t, f) => (handler[t] = f),
    skipWaiting: () => (log.skip++, Promise.resolve()),
    clients: { claim: () => (log.claim++, claim()) },
  };
  const caches = {
    keys: async () => [...speicher],
    delete: (k) => (loeschen ? loeschen(k) : (speicher.delete(k), log.geloescht.push(k), Promise.resolve(true))),
    open: async () => ({ addAll: async () => {}, put: async () => {} }),
    match: async () => undefined,
  };
  const ctx = { self, caches, setTimeout, clearTimeout, Promise, URL, Request: class {}, Response: class {}, fetch: async () => ({ ok: true, type: "basic", clone() {} }) };
  vm.runInNewContext(SRC, ctx);
  const aktiviere = () => {
    let p = null;
    handler.activate({ waitUntil: (x) => (p = x) });
    return p;
  };
  return { handler, speicher, log, aktiviere, ctx };
}
const dauer = async (p) => {
  const t = Date.now();
  await p;
  return Date.now() - t;
};

test("Aktivierung endet auch, wenn clients.claim() nie zurückkehrt", async () => {
  const sw = swUmgebung({ claim: nie });
  const ms = await dauer(sw.aktiviere());
  expect(ms).toBeLessThan(4500);
  expect(ms).toBeGreaterThanOrEqual(2900);
  expect(sw.log.claim).toBe(1);
  expect([...sw.speicher].sort()).toEqual(["fremd", "vivalink-test-2.0.0"]); // eigener alter Speicher gelöscht, Testversion und fremde unberührt
});

test("Aktivierung endet auch, wenn das Löschen alter Speicher hängt", async () => {
  const sw = swUmgebung({ loeschen: nie });
  expect(await dauer(sw.aktiviere())).toBeLessThan(4500);
});

test("Normalfall: sofort aufgeräumt und übernommen, ohne Wartezeit", async () => {
  const sw = swUmgebung();
  expect(await dauer(sw.aktiviere())).toBeLessThan(500);
  expect(sw.log.claim).toBe(1);
  expect(sw.log.geloescht).toEqual(["vivalink-2.0.0"]);
});

test("Nach Neustart des Service Workers (ohne Aktivierung) wird das Aufräumen bei der nächsten Anfrage nachgeholt", async () => {
  const sw = swUmgebung();
  const warte = [];
  sw.handler.fetch({ request: { method: "GET", url: "http://127.0.0.1:4173/index.html", mode: "navigate" }, waitUntil: (p) => warte.push(p), respondWith: () => {} });
  await Promise.all(warte);
  expect(sw.log.geloescht).toEqual(["vivalink-2.0.0"]);
  // nur einmal
  sw.speicher.add("vivalink-1.0.0");
  sw.handler.fetch({ request: { method: "GET", url: "http://127.0.0.1:4173/app.js", mode: "no-cors" }, waitUntil: (p) => warte.push(p), respondWith: () => {} });
  await Promise.all(warte);
  expect(sw.log.geloescht).toEqual(["vivalink-2.0.0"]);
});

// CI 03.12.2026 (WebKit iPad, update-2210): 21 von 32 Skripten geladen, dann Service Worker dauerhaft „activating“ trotz
// 3-s-Grenze – der neue Service Worker war während des Seitenaufbaus installiert worden und übernahm sofort.
test("Neue Version übernimmt nicht sofort nach der Installation, sondern erst auf „vl-aktivieren“ der gestarteten App", async () => {
  const sw = swUmgebung();
  let inst = null;
  sw.handler.install({ waitUntil: (p) => (inst = p) });
  await inst;
  expect(sw.log.skip).toBe(0);
  sw.handler.message({ data: "irgendwas" });
  sw.handler.message({ data: { type: "vl-aktivieren" } });
  expect(sw.log.skip).toBe(0);
  sw.handler.message({ data: "vl-aktivieren" });
  expect(sw.log.skip).toBe(1);
});

test("Nachgeholtes Aufräumen löscht nie den Speicher einer neueren, noch wartenden Version", async () => {
  const sw = swUmgebung();
  sw.speicher.add("vivalink-99.0.0");
  sw.speicher.add("vivalink-v1");
  const warte = [];
  sw.handler.fetch({ request: { method: "GET", url: "http://127.0.0.1:4173/index.html", mode: "navigate" }, waitUntil: (p) => warte.push(p), respondWith: () => {} });
  await Promise.all(warte);
  expect(sw.log.geloescht.sort()).toEqual(["vivalink-2.0.0", "vivalink-v1"]);
  expect(sw.speicher.has("vivalink-99.0.0")).toBe(true);
  // bei der eigentlichen Aktivierung (diese Version übernimmt) wird alles andere Eigene entfernt, auch beim Rückbau
  await sw.aktiviere();
  expect(sw.speicher.has("vivalink-99.0.0")).toBe(false);
  expect([...sw.speicher].sort()).toEqual(["fremd", "vivalink-test-2.0.0"]);
});

// Echter Browser: Update auf eine neue Version (gleicher Code, andere Versionsnummer des Service Workers). Der neue Service
// Worker darf die Seite erst nach dem vollständigen Laden übernehmen; danach liefert er aus, alter Speicher ist entfernt.
test.describe("im Browser", () => {
  test.use({ serviceWorkers: "allow" });
  test("Update: Übernahme erst nach vollständigem Laden der Seite, danach alter Speicher entfernt", async ({ page }) => {
    test.setTimeout(90_000);
    const { spawn } = await import("node:child_process");
    const { mkdtempSync, cpSync, rmSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const { freePort, ready, reloadReady } = await import("./helpers.mjs");
    const port = await freePort();
    const procs = [];
    const serve = async (root) => {
      const p = spawn(process.execPath, ["tests/server.mjs"], { env: { ...process.env, PORT: String(port), ...(root ? { ROOT: root } : {}) }, stdio: "ignore" });
      procs.push(p);
      await expect.poll(async () => (await fetch(`http://127.0.0.1:${port}/`).catch(() => null))?.status ?? 0, { timeout: 10_000 }).toBe(200);
    };
    const stopAll = async () => {
      for (const p of procs.splice(0)) if (p.exitCode === null && !p.signalCode) await new Promise((r) => (p.once("exit", r), p.kill()));
    };
    const tmp = mkdtempSync(join(tmpdir(), "vl-akt-"));
    try {
      await page.context().route((u) => !u.href.startsWith(`http://127.0.0.1:${port}/`), (r) => r.abort());
      await page.addInitScript(() => {
        window.__akt = { geladen: null, uebernommen: null };
        addEventListener("load", () => (window.__akt.geladen = performance.now()));
        if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("controllerchange", () => (window.__akt.uebernommen = performance.now()));
      });
      await serve(null);
      await page.goto(`http://127.0.0.1:${port}/`);
      await ready(page);
      await swReady(page);
      if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await reloadReady(page);
      await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 10_000 }).toBe(true);
      const alt = await page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("vivalink-")));
      // neue Version veröffentlichen: nur die Versionsnummer des Service Workers ändert sich
      for (const f of ["index.html", "sw.js", "manifest.webmanifest", "icon-167.png", "icon-180.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "favicon.png", "js", "brand"]) cpSync(f, join(tmp, f), { recursive: true });
      writeFileSync(join(tmp, "sw.js"), SRC.replace(/const VERSION = "[^"]+";/, 'const VERSION = "99.0.0";'));
      await stopAll();
      await serve(tmp);
      await reloadReady(page);
      await expect.poll(() => page.evaluate(() => window.__akt.uebernommen), { timeout: 20_000 }).not.toBeNull();
      const t = await page.evaluate(() => window.__akt);
      expect(t.geladen).not.toBeNull();
      expect(t.uebernommen).toBeGreaterThanOrEqual(t.geladen);
      await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith("vivalink-")).sort()), { timeout: 15_000 }).toEqual(["vivalink-99.0.0"]);
      expect(alt.length).toBeGreaterThan(0);
      // nächster Start wird vom neuen Service Worker bedient
      await reloadReady(page);
      expect(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !!(r && r.active && !r.waiting && !r.installing)))).toBe(true);
    } finally {
      await stopAll();
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
