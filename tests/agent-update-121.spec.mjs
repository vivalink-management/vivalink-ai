// Update des Hintergrund-Agenten von der bereitgestellten Version 1.2.0 (seit 07.12.2026, Version 701b2ca7) auf 1.2.1 und
// Rückkehr – mit derselben Datenbank wie bei `wrangler versions deploy`. 1.2.1 zeigt in der öffentlichen Statusabfrage die
// Not-Aus-Wechsel der letzten 7 Tage (nur Richtung und Alter in Minuten), damit sie ohne Tresor serverseitig nachweisbar sind.
// `tests/fixtures/agent-v120/` ist der unveränderte Code von 1.2.0 (Stand 486d872). Nur künstliche Daten, keine echten Server.
import { test, expect } from "@playwright/test";
import * as neu from "../server/agent-core.mjs";
import * as alt from "./fixtures/agent-v120/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const VID = "a".repeat(32),
  TOK = "b".repeat(64);
const T0 = Date.UTC(2026, 11, 7, 8, 0, 0);
const M = 60e3;

function netz() {
  const f = async (url) => {
    const p = {
      "https://app.test/js/core.js": [200, 'const APP_VERSION = "2.29.0";'],
      "https://app.test/sw.js": [200, 'const VERSION = "2.29.0";'],
      "https://app.test/index.html": [200, '<script src="js/app.js?v=2.29.0"></script>'],
      "https://sync.test/v1/health": [200, '{"ok":true}'],
      "https://ki.test/v1/ki/status": [200, '{"ok":true}'],
    }[url] || [404, ""];
    return new Response(p[1], { status: p[0] });
  };
  return f;
}
async function umgebung() {
  const vaultDb = sqliteD1();
  await d1Store(vaultDb).put("v:" + VID, { th: await neu.sha256hex(TOK), version: 1, blob: "{}" });
  const store = agentStore(sqliteD1()); // eine Datenbank für beide Versionen
  const env = { AGENT_OWNER: await neu.sha256hex("agent:" + VID), APP_URL: "https://app.test/", SYNC_URL: "https://sync.test", KI_URL: "https://ki.test", ALLOWED_ORIGIN: "https://vivalink-management.github.io" };
  const deps = (extra = {}) => ({ store, vaultStore: readOnlyVault(vaultDb), env: { ...env, ...extra }, fetch: netz(), connectors: { intern: { run: async () => ({ ok: true, text: "Attrappe" }) } } });
  const rufe = (core, d) => (what, body = {}, now = T0) =>
    core.handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, d).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const health = async (core, d, now) => JSON.parse((await core.handleAgent({ method: "GET", path: "/v1/agent/health", client: "1.2.3.4", now }, d)).body);
  const notaus = async (r, an, now) => {
    const e = (await r("einstellungen", {}, now)).j;
    const x = await r("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, notaus: an } }, now);
    expect(x.status).toBe(200);
  };
  return { deps, rufe, health, notaus };
}

test("Agent 1.2.0 → 1.2.1 → Rückkehr 1.2.0 → 1.2.1: Not-Aus-Wechsel öffentlich nachweisbar, sonst nichts geändert, nichts verloren", async () => {
  const { deps, rufe, health, notaus } = await umgebung();
  expect(alt.AGENT_VERSION).toBe("1.2.0");
  expect(neu.AGENT_VERSION).toBe("1.2.1");

  /* ---- Betrieb mit 1.2.0, wie heute: Not-Aus ein und aus (wie Gerätetest 07.12.2026) ---- */
  const dAlt = deps();
  const a = rufe(alt, dAlt);
  expect((await alt.runCron(dAlt, { now: T0 })).ok).toBe(true);
  await notaus(a, true, T0 + 59 * M);
  await notaus(a, false, T0 + 60 * M);
  const vorher = { einstellungen: (await a("einstellungen", {}, T0 + 61 * M)).j, protokoll: (await a("protokoll", { seit: 0 }, T0 + 61 * M)).j.eintraege, eingang: (await a("eingang", {}, T0 + 61 * M)).j };
  expect(vorher.protokoll.map((e) => e.was)).toEqual(expect.arrayContaining(["Not-Aus EIN", "Not-Aus aus"]));
  expect(await health(alt, dAlt, T0 + 61 * M)).not.toHaveProperty("notausWechsel"); // 1.2.0 kennt das Feld nicht

  /* ---- Umschalten auf 1.2.1 ---- */
  const dNeu = deps();
  const n = rufe(neu, dNeu);
  let h = await health(neu, dNeu, T0 + 62 * M);
  expect(h).toMatchObject({ version: "1.2.1", notaus: false, notausWechsel: [] }); // Wechsel unter 1.2.0 wurden nicht erfasst
  const nachher = { einstellungen: (await n("einstellungen", {}, T0 + 62 * M)).j, protokoll: (await n("protokoll", { seit: 0 }, T0 + 62 * M)).j.eintraege, eingang: (await n("eingang", {}, T0 + 62 * M)).j };
  expect(nachher.einstellungen).toEqual(vorher.einstellungen);
  expect(nachher.eingang.items.map((i) => i.id)).toEqual(vorher.eingang.items.map((i) => i.id));
  for (const x of vorher.protokoll) expect(nachher.protokoll.some((y) => y.at === x.at && y.was === x.was && y.art === x.art), x.was).toBe(true);
  expect((await neu.runCron(dNeu, { now: T0 + 75 * M })).ok).toBe(true);

  // Not-Aus ein → Statusabfrage zeigt Zustand und Wechsel; aus → beide Wechsel sichtbar, mit Alter in Minuten
  await notaus(n, true, T0 + 80 * M);
  h = await health(neu, dNeu, T0 + 81 * M);
  expect(h).toMatchObject({ notaus: true, notausWechsel: [{ an: true, vorMin: 1 }] });
  await notaus(n, false, T0 + 82 * M);
  h = await health(neu, dNeu, T0 + 90 * M);
  expect(h).toMatchObject({ notaus: false, notausWechsel: [{ an: true, vorMin: 10 }, { an: false, vorMin: 8 }] });
  // nur diese Angaben, keine Person, kein Inhalt
  for (const w of h.notausWechsel) expect(Object.keys(w).sort()).toEqual(["an", "vorMin"]);
  // andere Einstellungen erzeugen keinen Wechsel
  const e = (await n("einstellungen", {}, T0 + 91 * M)).j;
  await n("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, levels: { ...e.einstellungen.levels, technik: 1 } } }, T0 + 91 * M);
  expect((await health(neu, dNeu, T0 + 92 * M)).notausWechsel).toHaveLength(2);
  // Not-Aus wirkt weiterhin: während er an ist, keine Ausführung
  await notaus(n, true, T0 + 93 * M);
  expect((await n("ausfuehren", { job: "gesundheit" }, T0 + 94 * M)).status).toBe(423);
  await notaus(n, false, T0 + 95 * M);

  /* ---- Rückkehr auf 1.2.0: zusätzlicher Eintrag stört nicht, alles erhalten, Not-Aus funktioniert ---- */
  const dAlt2 = deps();
  const a2 = rufe(alt, dAlt2);
  const hAlt = await health(alt, dAlt2, T0 + 100 * M);
  expect(hAlt).toMatchObject({ version: "1.2.0", ok: true, notaus: false });
  expect((await alt.runCron(dAlt2, { now: T0 + 105 * M })).ok).toBe(true);
  await notaus(a2, true, T0 + 106 * M);
  expect((await health(alt, dAlt2, T0 + 107 * M)).notaus).toBe(true);
  await notaus(a2, false, T0 + 108 * M);
  const prot = (await a2("protokoll", { seit: 0 }, T0 + 109 * M)).j.eintraege;
  expect(prot.filter((x) => x.was === "Not-Aus EIN").length).toBe(4); // je einmal unter 1.2.0, zweimal unter 1.2.1, einmal nach der Rückkehr

  /* ---- wieder 1.2.1: Wechsel aus 1.2.1 noch da (die unter 1.2.0 nicht), nach 7 Tagen verschwunden ---- */
  const dNeu2 = deps();
  h = await health(neu, dNeu2, T0 + 110 * M);
  expect(h.notausWechsel.map((w) => w.an)).toEqual([true, false, true, false]);
  await neu.runCron(dNeu2, { now: T0 + 8 * 864e5 });
  expect((await health(neu, dNeu2, T0 + 8 * 864e5 + M)).notausWechsel).toEqual([]);
});

test("Agent 1.2.1: höchstens 10 Wechsel, AGENT_AUS (Server-Not-Aus) zählt nicht als Wechsel, ohne Anmeldung keine Änderung möglich", async () => {
  const { deps, rufe, health, notaus } = await umgebung();
  const d = deps();
  const n = rufe(neu, d);
  await neu.runCron(d, { now: T0 });
  for (let i = 0; i < 12; i++) await notaus(n, i % 2 === 0, T0 + (i + 1) * M);
  const h = await health(neu, d, T0 + 20 * M);
  expect(h.notausWechsel).toHaveLength(10);
  expect(h.notausWechsel.at(-1)).toEqual({ an: false, vorMin: 8 });
  // Server-Not-Aus über die Worker-Variable: Zustand sichtbar, aber kein Wechsel-Eintrag (er steht in der Bereitstellung)
  const dAus = deps({ AGENT_AUS: "1" });
  const hAus = await health(neu, dAus, T0 + 21 * M);
  expect(hAus.notaus).toBe(true);
  expect(hAus.notausWechsel).toHaveLength(10);
  // fremder Tresor kann den Not-Aus nicht umschalten und erzeugt keinen Eintrag
  const fremd = await neu.handleAgent({ method: "POST", path: "/v1/agent/einstellungen", auth: "Bearer " + "f".repeat(64), body: JSON.stringify({ vault: "f".repeat(32), ver: 1, neu: { notaus: true } }), client: "9.9.9.9", now: T0 + 22 * M }, d);
  expect(fremd.status).toBe(401); // unbekannter Tresor: nicht angemeldet
  expect((await health(neu, d, T0 + 23 * M)).notausWechsel).toHaveLength(10);
});
