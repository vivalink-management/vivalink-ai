// Prüfung eines neuen Cloudflare-Tokens (scripts/pruefe-token.mjs) – mit nachgebildeter Cloudflare-Schnittstelle.
// Sichert: nur lesende Anfragen; bestanden nur, wenn genau die freigegebenen Worker erreichbar sind, keine anderen Worker
// (z. B. Webseite) sichtbar, D1, Zonen/DNS, Pages, Abrechnung, Mitglieder, Tokens und Worker-Domains gesperrt und
// das Token höchstens 8 Tage gültig ist. Keine echte Anfrage an Cloudflare.
import { test, expect } from "@playwright/test";
import { pruefeToken } from "../scripts/pruefe-token.mjs";

const ACC = "0123456789abcdef0123456789abcdef";
const JETZT = Date.parse("2026-12-03T12:00:00Z");
const in7Tagen = new Date(JETZT + 7 * 864e5).toISOString();

/* Nachbildung: welche Pfade das Token lesen darf */
function cloudflare({ worker = ["vivalink-agent"], alleWorker = ["vivalink-agent", "vivalink-sync", "vivalink-ki", "webseite"], listeSichtbar = null, d1 = false, zonen = [], ablauf = in7Tagen, status = "active" } = {}) {
  const anfragen = [];
  const fetchFn = async (url, opt) => {
    anfragen.push({ url, method: opt && opt.method });
    const p = url.replace("https://api.cloudflare.com/client/v4", "");
    const ok = (result) => ({ status: 200, json: async () => ({ success: true, result }) });
    const nein = { status: 403, json: async () => ({ success: false, errors: [{ code: 10000 }] }) };
    if (p === `/accounts/${ACC}/tokens/verify`) return ok({ status, ...(ablauf ? { expires_on: ablauf } : {}) });
    let m;
    if ((m = p.match(/\/workers\/scripts\/([^/]+)\/settings$/))) return worker.includes(m[1]) ? ok({}) : nein;
    if (p === `/accounts/${ACC}/workers/scripts`) return listeSichtbar ? ok(listeSichtbar.map((id) => ({ id }))) : nein;
    if (p === `/accounts/${ACC}/d1/database`) return d1 ? ok([{ name: "vivalink-sync" }]) : nein;
    if (p.startsWith("/zones")) return ok(zonen);
    return nein;
  };
  return { fetchFn, anfragen, alleWorker };
}

test("Token nur für vivalink-agent, 7 Tage gültig: bestanden; ausschließlich GET-Anfragen", async () => {
  const cf = cloudflare();
  const r = await pruefeToken({ fetchFn: cf.fetchFn, accountId: ACC, jetzt: JETZT });
  expect(r.ergebnisse.filter((e) => !e.bestanden)).toEqual([]);
  expect(r.bestanden).toBe(true);
  expect(cf.anfragen.length).toBeGreaterThan(10);
  expect(cf.anfragen.every((a) => a.method === "GET")).toBe(true);
});

test("Liste zeigt nur den Agenten: bestanden; zeigt sie die Webseite: nicht bestanden", async () => {
  expect((await pruefeToken({ fetchFn: cloudflare({ listeSichtbar: ["vivalink-agent"] }).fetchFn, accountId: ACC, jetzt: JETZT })).bestanden).toBe(true);
  const r = await pruefeToken({ fetchFn: cloudflare({ listeSichtbar: ["vivalink-agent", "webseite"] }).fetchFn, accountId: ACC, jetzt: JETZT });
  expect(r.bestanden).toBe(false);
  expect(r.ergebnisse.find((e) => e.name === "Keine anderen Worker sichtbar").detail).toContain("webseite");
});

test("Token für alle Worker (altes Modell): nicht bestanden", async () => {
  const r = await pruefeToken({ fetchFn: cloudflare({ worker: ["vivalink-agent", "vivalink-sync", "vivalink-ki", "webseite"], listeSichtbar: ["vivalink-agent", "vivalink-sync", "vivalink-ki", "webseite"] }).fetchFn, accountId: ACC, jetzt: JETZT });
  expect(r.bestanden).toBe(false);
  const falsch = r.ergebnisse.filter((e) => !e.bestanden).map((e) => e.name);
  expect(falsch).toEqual(expect.arrayContaining(["Worker vivalink-sync nicht erreichbar", "Worker vivalink-ki nicht erreichbar", "Keine anderen Worker sichtbar"]));
});

test("Datenbankrecht, Zonen, fehlendes oder zu langes Ablaufdatum, inaktives Token: jeweils nicht bestanden", async () => {
  const fall = async (o) => (await pruefeToken({ fetchFn: cloudflare(o).fetchFn, accountId: ACC, jetzt: JETZT })).ergebnisse.filter((e) => !e.bestanden).map((e) => e.name);
  expect(await fall({ d1: true })).toEqual(["Datenbanken (D1) gesperrt"]);
  expect(await fall({ zonen: [{ name: "beispiel.example" }] })).toEqual(["Domains und DNS (Zonen) gesperrt"]);
  expect(await fall({ ablauf: null })).toEqual([expect.stringContaining("Ablaufdatum")]);
  expect(await fall({ ablauf: new Date(JETZT + 30 * 864e5).toISOString() })).toEqual([expect.stringContaining("Ablaufdatum")]);
  expect(await fall({ ablauf: new Date(JETZT - 864e5).toISOString() })).toEqual([expect.stringContaining("Ablaufdatum")]);
  expect(await fall({ status: "disabled" })).toEqual(["Token gültig"]);
});

test("Freigegebener Worker nicht erreichbar oder Kontokennung fehlt: nicht bestanden (ohne Anfrage)", async () => {
  expect((await pruefeToken({ fetchFn: cloudflare({ worker: [] }).fetchFn, accountId: ACC, jetzt: JETZT })).bestanden).toBe(false);
  const cf = cloudflare();
  const r = await pruefeToken({ fetchFn: cf.fetchFn, accountId: "", jetzt: JETZT });
  expect(r.bestanden).toBe(false);
  expect(cf.anfragen).toEqual([]);
});

test("Mehrere freigegebene Worker (später, nur mit Freigabe): Sync und KI zusätzlich erreichbar ist dann richtig", async () => {
  const cf = cloudflare({ worker: ["vivalink-agent", "vivalink-ki"] });
  const r = await pruefeToken({ fetchFn: cf.fetchFn, accountId: ACC, jetzt: JETZT, erlaubt: ["vivalink-agent", "vivalink-ki"] });
  expect(r.bestanden).toBe(true);
});
