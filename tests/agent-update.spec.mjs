// Update des Hintergrund-Agenten von der bereitgestellten Version 1.1.0 auf den Programmstand (1.2.0) und Rückkehr –
// mit derselben Datenbank, wie bei `wrangler versions deploy` (die Datenbank bleibt, nur der Code wechselt).
// `tests/fixtures/agent-v110/agent-core.mjs` ist der unveränderte Code von Agent 1.1.0 (Stand vor 4437e41), wie er seit
// 04.12.2026 bereitgestellt ist (Version aa787c1d). Nur künstliche Daten, keine echten Server.
import { test, expect } from "@playwright/test";
import * as neu from "../server/agent-core.mjs";
import * as alt from "./fixtures/agent-v110/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const VID = "a".repeat(32),
  TOK = "b".repeat(64);
const T0 = Date.UTC(2026, 11, 3, 5, 0, 0);
const H = 3600e3;

function netz({ syncDown = false, webDown = false } = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, method: (init && init.method) || "GET" });
    const p = {
      "https://app.test/js/core.js": [200, 'const APP_VERSION = "2.28.0";'],
      "https://app.test/sw.js": [200, 'const VERSION = "2.28.0";'],
      "https://app.test/index.html": [200, '<script src="js/app.js?v=2.28.0"></script>'],
      "https://sync.test/v1/health": syncDown ? [503, "{}"] : [200, '{"ok":true}'],
      "https://ki.test/v1/ki/status": [200, '{"ok":true}'],
      "https://web.example.invalid/": webDown ? [503, "weg"] : [200, "<html>Webseite</html>"],
    }[url] || [404, ""];
    return new Response(p[1], { status: p[0] });
  };
  f.calls = calls;
  return f;
}

async function umgebung() {
  const vaultDb = sqliteD1();
  await d1Store(vaultDb).put("v:" + VID, { th: await neu.sha256hex(TOK), version: 1, blob: "{}" });
  const store = agentStore(sqliteD1()); // eine gemeinsame Agent-Datenbank für beide Versionen
  const env = { AGENT_OWNER: await neu.sha256hex("agent:" + VID), APP_URL: "https://app.test/", SYNC_URL: "https://sync.test", KI_URL: "https://ki.test", ALLOWED_ORIGIN: "https://vivalink-management.github.io", AGENT_MAX_STUFE: "3" };
  const ausgefuehrt = [];
  const deps = (fetch, extraEnv = {}) => ({
    store,
    vaultStore: readOnlyVault(vaultDb),
    env: { ...env, ...extraEnv },
    fetch,
    connectors: { intern: { run: async (type, args) => (ausgefuehrt.push({ type, args }), { ok: true, text: "ausgeführt (Attrappe)" }) } },
  });
  const rufe = (core, d) => (what, body = {}, now = T0) =>
    core.handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, d).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  return { store, deps, rufe, ausgefuehrt };
}

test("Agent 1.1.0 → 1.2.0: Vorgänge, Freigaben, Einstellungen und Protokoll bleiben; freigegebene Aktion genau einmal; neue Aufgaben ohne Einrichtung still", async () => {
  const { deps, rufe, ausgefuehrt, store } = await umgebung();
  expect(alt.AGENT_VERSION).toBe("1.1.0");
  expect(neu.AGENT_VERSION).toBe("1.2.1"); // Programmstand (1.1.0 → 1.2.0 ist bereitgestellt; 1.2.0 → 1.2.1: agent-update-121.spec.mjs)

  /* ---- Betrieb mit 1.1.0 ---- */
  const dAlt = deps(netz({ syncDown: true }));
  const a = rufe(alt, dAlt);
  expect((await alt.runCron(dAlt, { now: T0 })).ok).toBe(true);
  const c = { store, created: 0, steps: 0, now: T0, env: dAlt.env, protokoll: (e) => store.log(e, T0) };
  const rep = (await alt.createItem(c, { area: "technik", titel: "Hängende Sperre lösen", action: { type: "technik.reparatur", args: { schritt: 1 } }, sev: 2 })).item;
  const spaeter = (await alt.createItem(c, { area: "technik", titel: "Später ansehen", action: { type: "hinweis" } })).item;
  let e = (await a("einstellungen")).j;
  e = (await a("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, levels: { ...e.einstellungen.levels, technik: 3 } } })).j;
  e = (await a("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, notaus: true } })).j;
  e = (await a("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, notaus: false } })).j;
  expect((await a("entscheiden", { id: rep.id, entscheidung: "freigeben", hash: rep.hash })).j.status).toBe("freigegeben");
  expect((await a("entscheiden", { id: spaeter.id, entscheidung: "spaeter", hash: spaeter.hash })).j.status).toBe("offen");
  const vorher = {
    eingang: (await a("eingang")).j,
    einstellungen: (await a("einstellungen")).j,
    protokoll: (await a("protokoll", { seit: 0 })).j.eintraege,
  };
  expect(vorher.eingang.items.map((i) => i.titel)).toEqual(expect.arrayContaining(["Synchronisierungs-Server gestört", "Hängende Sperre lösen", "Später ansehen"]));
  expect(ausgefuehrt).toEqual([]); // noch nicht ausgeführt (Lauf erst nach der Freigabe)

  /* ---- Umschalten auf 1.2.0 (gleiche Datenbank, Überwachung und E-Mail nicht eingerichtet) ---- */
  const net2 = netz({ syncDown: true });
  const dNeu = deps(net2);
  const n = rufe(neu, dNeu);
  const st = (await n("status", {}, T0 + 60e3)).j;
  const health = async (core, d, now) => JSON.parse((await core.handleAgent({ method: "GET", path: "/v1/agent/health", client: "1.2.3.4", now }, d)).body);
  expect(await health(alt, dAlt, T0 + 30e3)).toMatchObject({ version: "1.1.0", ok: true });
  expect(await health(neu, dNeu, T0 + 60e3)).toMatchObject({ version: neu.AGENT_VERSION, ok: true, notaus: false });
  const nachher = { eingang: (await n("eingang", {}, T0 + 60e3)).j, einstellungen: (await n("einstellungen", {}, T0 + 60e3)).j, protokoll: (await n("protokoll", { seit: 0 }, T0 + 60e3)).j.eintraege };
  const kern = (it) => ({ id: it.id, titel: it.titel, status: it.status, hash: it.hash, prio: it.prio });
  expect(nachher.eingang.items.map(kern)).toEqual(vorher.eingang.items.map(kern));
  expect(nachher.einstellungen.ver).toBe(vorher.einstellungen.ver);
  expect(nachher.einstellungen.einstellungen.levels).toEqual(vorher.einstellungen.einstellungen.levels);
  expect(nachher.einstellungen.einstellungen.notaus).toBe(false);
  expect(nachher.protokoll.length).toBeGreaterThanOrEqual(vorher.protokoll.length);
  for (const x of vorher.protokoll) expect(nachher.protokoll.some((y) => y.at === x.at && y.was === x.was && y.art === x.art), x.was).toBe(true);
  // neue Felder vorhanden, aber nichts eingerichtet
  expect(st.ueberwachung).toBeDefined();
  expect(st.email).toMatchObject({ bereit: false, verbunden: false });

  // die unter 1.1.0 freigegebene Aktion wird unter 1.2.0 genau einmal ausgeführt, auch bei zwei gleichzeitigen Läufen
  await Promise.all([neu.runCron(dNeu, { now: T0 + 15 * 60e3 }), neu.runCron(dNeu, { now: T0 + 15 * 60e3 })]);
  await neu.runCron(dNeu, { now: T0 + 30 * 60e3 });
  expect(ausgefuehrt).toEqual([{ type: "technik.reparatur", args: { schritt: 1 } }]);
  const fertig = (await n("eingang", {}, T0 + 30 * 60e3)).j;
  expect(fertig.recent.find((i) => i.id === rep.id)).toMatchObject({ status: "ausgefuehrt", via: "freigabe" });
  expect(fertig.items.find((i) => i.id === spaeter.id)).toMatchObject({ status: "offen" });
  // keine Abrufe neuer Ziele ohne Einrichtung (keine Webseiten-, keine Google-Adressen)
  expect(net2.calls.every((x) => /^https:\/\/(app|sync|ki)\.test\//.test(x.url))).toBe(true);
  // kein Duplikat der unter 1.1.0 angelegten Störung beim nächsten Gesundheitscheck
  await neu.runCron(dNeu, { now: T0 + 864e5 });
  const tag2 = (await n("eingang", {}, T0 + 864e5)).j.items;
  expect(tag2.filter((i) => i.titel === "Synchronisierungs-Server gestört").length).toBe(1);
  // behoben → unter 1.2.0 erledigt
  dNeu.fetch = netz();
  await neu.runCron(dNeu, { now: T0 + 2 * 864e5 });
  expect((await n("eingang", {}, T0 + 2 * 864e5)).j.items.some((i) => i.titel === "Synchronisierungs-Server gestört")).toBe(false);
});

test("Rückkehr 1.2.0 → 1.1.0: Daten der neuen Version (Überwachung, Aufgabenstände) stören die alte nicht; nichts geht verloren", async () => {
  const { deps, rufe, ausgefuehrt } = await umgebung();
  // 1.2.0 mit eingerichteter Überwachung: Webseite zweimal nicht erreichbar → Störung
  const dNeu = deps(netz({ webDown: true }), { UEBERWACHUNG: "Webseite=https://web.example.invalid/" });
  const n = rufe(neu, dNeu);
  await neu.runCron(dNeu, { now: T0 });
  await neu.runCron(dNeu, { now: T0 + 3 * H + 60e3 });
  const vorher = (await n("eingang", {}, T0 + 3 * H + 60e3)).j.items;
  expect(vorher.some((i) => /Webseite/.test(i.titel))).toBe(true);
  const protokollVorher = (await n("protokoll", { seit: 0 }, T0 + 3 * H + 60e3)).j.eintraege.length;

  // zurück auf 1.1.0 (z. B. `wrangler versions deploy <aa787c1d>@100%`)
  const dAlt = deps(netz({ webDown: true }), { UEBERWACHUNG: "Webseite=https://web.example.invalid/" });
  const a = rufe(alt, dAlt);
  const st = await a("status", {}, T0 + 4 * H);
  expect(st.status).toBe(200);
  const r = await alt.runCron(dAlt, { now: T0 + 4 * H });
  expect(r.ok).toBe(true);
  expect(r.jobs.every((j) => j.ok)).toBe(true);
  const eingang = (await a("eingang", {}, T0 + 4 * H)).j.items;
  expect(eingang.map((i) => i.id)).toEqual(expect.arrayContaining(vorher.map((i) => i.id))); // nichts verloren
  // Vorgang aus 1.2.0 lässt sich in 1.1.0 bearbeiten (zur Kenntnis nehmen)
  const web = eingang.find((i) => /Webseite/.test(i.titel));
  expect((await a("entscheiden", { id: web.id, entscheidung: "freigeben", hash: web.hash }, T0 + 4 * H)).j.status).toBe("erledigt");
  expect((await a("protokoll", { seit: 0 }, T0 + 4 * H)).j.eintraege.length).toBeGreaterThan(protokollVorher);
  expect(ausgefuehrt).toEqual([]);
  // 1.1.0 kennt die Überwachung nicht: keine Abrufe der Webseite
  expect(dAlt.fetch.calls.some((x) => x.url.includes("web.example.invalid"))).toBe(false);

  // und wieder vor auf 1.2.0: Stand der Überwachung ist erhalten, kein doppelter Vorgang
  const dNeu2 = deps(netz({ webDown: true }), { UEBERWACHUNG: "Webseite=https://web.example.invalid/" });
  await neu.runCron(dNeu2, { now: T0 + 7 * H });
  const items = (await rufe(neu, dNeu2)("eingang", {}, T0 + 7 * H)).j.items;
  expect(items.filter((i) => /Webseite/.test(i.titel)).length).toBeLessThanOrEqual(1);
});
