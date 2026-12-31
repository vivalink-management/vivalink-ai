// Update des Hintergrund-Agenten von der bereitgestellten Version 1.3.2 auf 1.3.3 (Entzug bei Google eindeutig erkennen,
// Fehlversuche getrennt vom letzten erfolgreichen Abruf) und Rückkehr – mit derselben Datenbank wie bei `wrangler versions deploy`.
// `tests/fixtures/agent-v132/` ist der unveränderte Code von Agent 1.3.2 (Stand cf859f7, bereitgestellt 07.12.2026 als 630b2dbe).
// Nur künstliche Daten und eine Google-Attrappe, keine echten Server.
import { test, expect } from "@playwright/test";
import * as neu from "../server/agent-core.mjs";
import * as alt from "./fixtures/agent-v132/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const VID = "e".repeat(32),
  TOK = "f".repeat(64);
const T0 = Date.UTC(2026, 11, 8, 1, 0, 0);
const M = 60e3;
const SCOPE = "https://www.googleapis.com/auth/gmail.metadata";
const ENV = { GOOGLE_CLIENT_ID: "123456789012-abcdefghijklmnop0123456789abcdef.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "GOCSPX-attrappe_nur_fuer_tests_0", GOOGLE_KEY: "k".repeat(40), GOOGLE_REDIRECT: "https://agent.example.invalid/v1/agent/google/rueckruf" };

function google() {
  const g = { calls: [], entzogen: false };
  g.fetch = async (url, init = {}) => {
    g.calls.push(String(url));
    const u = new URL(String(url));
    if (String(url) === "https://oauth2.googleapis.com/token") {
      const p = new URLSearchParams(init.body);
      if (p.get("grant_type") === "authorization_code") return Response.json({ access_token: "at", refresh_token: "rt-" + p.get("code"), scope: SCOPE });
      if (g.entzogen) return new Response('{"error":"invalid_grant","error_description":"Token has been expired or revoked."}', { status: 400 });
      return Response.json({ access_token: "at", scope: SCOPE });
    }
    if (String(url) === "https://oauth2.googleapis.com/revoke") return new Response('{"error":"invalid_token"}', { status: 400 });
    if (u.hostname === "gmail.googleapis.com") return Response.json({ messages: [] });
    return new Response("", { status: 599 });
  };
  return g;
}
async function umgebung() {
  const vaultDb = sqliteD1();
  await d1Store(vaultDb).put("v:" + VID, { th: await neu.sha256hex(TOK), version: 1, blob: "{}" });
  const agentDb = sqliteD1();
  const store = agentStore(agentDb);
  const g = google();
  const deps = { store, vaultStore: readOnlyVault(vaultDb), env: { AGENT_OWNER: await neu.sha256hex("agent:" + VID), ...ENV }, fetch: g.fetch, connectors: {} };
  const rufe = (core) => (what, body = {}, now = T0) => core.handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const verbinden = async (core, now) => {
    const st = await rufe(core)("google/start", {}, now);
    const r = await core.handleAgent({ method: "GET", path: "/v1/agent/google/rueckruf", query: "?" + new URLSearchParams({ state: new URL(st.j.url).searchParams.get("state"), code: "c" + now }), client: "5.6.7.8", now: now + M }, deps);
    expect(r.status).toBe(200);
  };
  const roh = async () => JSON.stringify(await agentDb.prepare("SELECT * FROM ag_meta").all());
  return { deps, rufe, verbinden, g, roh };
}
const mail = (r) => r.jobs.find((j) => j.name === "email");

test("Agent 1.3.2 → 1.3.3: bestehende Verbindung bleibt; alter Fehlversuch wird als Fehlversuch angezeigt; Entzug → widerrufen, keine weiteren Abrufe; erneut verbinden", async () => {
  expect(neu.AGENT_VERSION).toMatch(/^1\.(3\.3|4\.0|5\.0|5\.1|5\.2|6\.0|6\.1|7\.0|8\.0|8\.1|9\.0|10\.0|11\.0|12\.0|13\.0|14\.0|15\.0|16\.0|17\.0|18\.0|19\.0|20\.0|21\.0|22\.0|23\.0)$/); // 1.23.0: nur Planungslücke aus der Zusammenfassung, E-Mail-Teil unverändert; 1.20.0: nur Vorbericht-Regel, E-Mail-Teil unverändert; 1.19.0: E-Mail-Teil unverändert; 1.18.0: E-Mail-Teil unverändert; 1.17.0: E-Mail-Teil unverändert; 1.16.0: E-Mail-Teil unverändert; 1.15.0: nur Recherche-Nachholen, E-Mail-Teil unverändert; 1.4.0 bis 1.13.0 ändern Zugriff und Datenformat des E-Mail-Teils nicht (1.10.0: nur Einordnung technischer Meldungen/Zahlungsbestätigungen; agent-update-140)
  expect(alt.AGENT_VERSION).toBe("1.3.2");
  const u = await umgebung();
  await u.verbinden(alt, T0);
  expect(mail(await alt.runCron(u.deps, { now: T0 + 5 * M })).ok).toBe(true);
  // unter 1.3.2 entzogen: alter Stand überschreibt „at“ mit dem Fehlversuch (Fehlerbild 08.12.2026)
  u.g.entzogen = true;
  expect(mail(await alt.runCron(u.deps, { now: T0 + 40 * M })).ok).toBe(false);
  // Code wechselt auf 1.3.3 (gleiche Datenbank)
  let e = (await u.rufe(neu)("status", {}, T0 + 41 * M)).j.email;
  expect(e).toMatchObject({ verbunden: true, widerrufen: null, letzterAbruf: null, letzterFehlversuch: T0 + 40 * M });
  expect(e.fehler).toMatch(/HTTP 400/);
  // nächster Lauf unter 1.3.3 erkennt den Entzug eindeutig
  expect(mail(await neu.runCron(u.deps, { now: T0 + 75 * M })).ok).toBe(false);
  e = (await u.rufe(neu)("status", {}, T0 + 76 * M)).j.email;
  expect(e).toMatchObject({ verbunden: false, widerrufen: T0 + 75 * M, letzterFehlversuch: T0 + 75 * M, fehler: "HTTP 400 invalid_grant" });
  expect(await u.roh()).not.toContain('"enc"'); // ungültiger Schlüssel gelöscht
  const log = (await u.rufe(neu)("protokoll", {}, T0 + 76 * M)).j.eintraege.filter((x) => /invalid_grant/.test(x.was || ""));
  expect(log).toHaveLength(1);
  // keine weiteren Abrufversuche bei Google, auch über Stunden; genau ein Hinweis im Eingang
  u.g.calls.length = 0;
  for (let i = 1; i <= 6; i++) expect(mail(await neu.runCron(u.deps, { now: T0 + 75 * M + i * 31 * M }))).toBeUndefined();
  expect(u.g.calls).toEqual([]);
  const hinweise = (await u.rufe(neu)("eingang", {}, T0 + 6 * 3600e3)).j.items.filter((i) => i.titel === "Google-Zugang funktioniert nicht mehr");
  expect(hinweise).toHaveLength(1);
  // nur der Gründer verbindet erneut – danach wieder verbunden, Abruf läuft, Fehler und Widerruf gelöscht
  u.g.entzogen = false;
  await u.verbinden(neu, T0 + 7 * 3600e3);
  expect(mail(await neu.runCron(u.deps, { now: T0 + 7 * 3600e3 + 5 * M })).ok).toBe(true);
  e = (await u.rufe(neu)("status", {}, T0 + 7 * 3600e3 + 6 * M)).j.email;
  expect(e).toMatchObject({ verbunden: true, widerrufen: null, fehler: null, letzterFehlversuch: null, letzterAbruf: T0 + 7 * 3600e3 + 5 * M });
});

test("Vorübergehende Störung (nicht invalid_grant): kein Widerruf, weitere Versuche, letzter erfolgreicher Abruf bleibt sichtbar", async () => {
  const u = await umgebung();
  await u.verbinden(neu, T0);
  expect(mail(await neu.runCron(u.deps, { now: T0 + 5 * M })).ok).toBe(true);
  u.g.fetch = ((f) => async (url, init) => (String(url) === "https://oauth2.googleapis.com/token" ? new Response("<html>x</html>", { status: 503 }) : f(url, init)))(u.g.fetch);
  u.deps.fetch = u.g.fetch;
  expect(mail(await neu.runCron(u.deps, { now: T0 + 40 * M })).ok).toBe(false);
  const e = (await u.rufe(neu)("status", {}, T0 + 41 * M)).j.email;
  expect(e).toMatchObject({ verbunden: true, widerrufen: null, letzterAbruf: T0 + 5 * M, letzterFehlversuch: T0 + 40 * M, fehler: "HTTP 503" });
  expect(mail(await neu.runCron(u.deps, { now: T0 + 75 * M }))).toBeDefined(); // es wird weiter versucht
});

test("Rückkehr 1.3.3 → 1.3.2: Verbindung bleibt nutzbar; ein als widerrufen markierter Zugang führt zu keinem Aufruf bei Google und lässt sich trennen", async () => {
  const u = await umgebung();
  await u.verbinden(neu, T0);
  expect(mail(await alt.runCron(u.deps, { now: T0 + 5 * M })).ok).toBe(true); // gleiches Ablageformat
  u.g.entzogen = true;
  await neu.runCron(u.deps, { now: T0 + 40 * M });
  expect((await u.rufe(neu)("status", {}, T0 + 41 * M)).j.email.widerrufen).toBe(T0 + 40 * M);
  u.g.calls.length = 0;
  await alt.runCron(u.deps, { now: T0 + 75 * M }); // alter Code: Schlüssel fehlt → Fehler ohne Netzaufruf
  expect(u.g.calls).toEqual([]);
  const t = await u.rufe(alt)("google/trennen", {}, T0 + 80 * M);
  expect(t.j).toMatchObject({ ok: true, getrennt: true });
  expect((await u.rufe(alt)("status", {}, T0 + 81 * M)).j.email.verbunden).toBe(false);
  expect(u.g.calls.filter((x) => x.includes("gmail"))).toEqual([]);
});
