// Service Worker: Die Aktivierung darf nie hängen (CI 03.12.2026, WebKit: Service Worker blieb „activating“, die Seite
// „loading“ – alle Anfragen der Seite warteten auf das Ende der Aktivierung, die App startete nicht).
// Geprüft mit dem echten sw.js in einer nachgebildeten Service-Worker-Umgebung (Node vm):
// - hängt clients.claim() oder das Löschen alter Speicher, endet die Aktivierung trotzdem nach höchstens AKT_MAX,
// - im Normalfall werden alte Speicher sofort gelöscht und die Seiten übernommen,
// - nach einem Neustart des Service Workers wird das Aufräumen bei der nächsten Anfrage nachgeholt.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const nie = () => new Promise(() => {});

function swUmgebung({ claim = async () => {}, loeschen = null } = {}) {
  const handler = {};
  const speicher = new Set(["vivalink-2.0.0", "vivalink-test-2.0.0", "fremd"]);
  const log = { claim: 0, geloescht: [] };
  const self = {
    location: { origin: "http://127.0.0.1:4173" },
    addEventListener: (t, f) => (handler[t] = f),
    skipWaiting: () => {},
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
