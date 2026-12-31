// Update des Hintergrund-Agenten von der bereitgestellten Version 1.3.3 auf 1.4.0 (Webseiten-Prüfung) und Rückkehr –
// mit derselben Datenbank wie bei `wrangler versions deploy`. `tests/fixtures/agent-v133/` ist der unveränderte Code von
// Agent 1.3.3 (Stand a55b3b9, bereitgestellt 08.12.2026 als c72bf2e9). E-Mail-Teil (agent-email.mjs, connectors.mjs) ist in
// 1.4.0 unverändert; dieser Test sichert, dass die Google-Verbindung das Update und die Rückkehr unberührt übersteht.
// Nur künstliche Daten, Google- und Webseiten-Attrappe, keine echten Server.
import { test, expect } from "@playwright/test";
import { nurEinordnungGeaendert } from "./email-einordnung-diff.mjs";
import { readFileSync } from "node:fs";
import * as neu from "../server/agent-core.mjs";
import * as alt from "./fixtures/agent-v133/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const VID = "c".repeat(32),
  TOK = "d".repeat(64);
const T0 = Date.UTC(2026, 11, 10, 1, 0, 0);
const M = 60e3,
  H = 60 * M;
const SCOPE = "https://www.googleapis.com/auth/gmail.metadata";
const WEB = "https://web.example.invalid/";
const ENV = { GOOGLE_CLIENT_ID: "123456789012-abcdefghijklmnop0123456789abcdef.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "GOCSPX-attrappe_nur_fuer_tests_0", GOOGLE_KEY: "k".repeat(40), GOOGLE_REDIRECT: "https://agent.example.invalid/v1/agent/google/rueckruf" };

function netz() {
  const n = { google: [], web: [] };
  n.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "oauth2.googleapis.com" || u.hostname === "gmail.googleapis.com") {
      n.google.push(String(url));
      if (String(url) === "https://oauth2.googleapis.com/token") {
        const p = new URLSearchParams(init.body);
        if (p.get("grant_type") === "authorization_code") return Response.json({ access_token: "at", refresh_token: "rt-" + p.get("code"), scope: SCOPE });
        return Response.json({ access_token: "at", scope: SCOPE });
      }
      return Response.json({ messages: [] });
    }
    if (u.hostname === "web.example.invalid") {
      n.web.push({ url: String(url), method: init.method || "GET" });
      const r = new Response(u.pathname === "/" ? '<html lang="de"><head><title>Beispielseite für den Update-Test</title></head><body><a href="kontakt.html">K</a></body></html>' : "ok", { status: 200 });
      Object.defineProperty(r, "url", { value: String(url) });
      return r;
    }
    return new Response("", { status: 599 });
  };
  return n;
}
async function umgebung() {
  const vaultDb = sqliteD1();
  await d1Store(vaultDb).put("v:" + VID, { th: await neu.sha256hex(TOK), version: 1, blob: "{}" });
  const agentDb = sqliteD1();
  const n = netz();
  const deps = { store: agentStore(agentDb), vaultStore: readOnlyVault(vaultDb), env: { AGENT_OWNER: await neu.sha256hex("agent:" + VID), ...ENV }, fetch: n.fetch, connectors: {} };
  const rufe = (core) => (what, body = {}, now = T0) => core.handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const verbinden = async (core, now) => {
    const st = await rufe(core)("google/start", {}, now);
    const r = await core.handleAgent({ method: "GET", path: "/v1/agent/google/rueckruf", query: "?" + new URLSearchParams({ state: new URL(st.j.url).searchParams.get("state"), code: "c" + now }), client: "5.6.7.8", now: now + M }, deps);
    expect(r.status).toBe(200);
  };
  const zugang = async () => JSON.stringify(await agentDb.prepare("SELECT * FROM ag_meta WHERE k LIKE 'google:%'").all());
  return { deps, rufe, verbinden, n, zugang };
}
const job = (r, name) => r.jobs.find((j) => j.name === name);

test("E-Mail-Teil in 1.4.0 byte-gleich mit dem bereitgestellten 1.3.3 (Stabilitätstest der Google-Verbindung bleibt unberührt; ab 1.10.0 connectors.mjs nur in der Einordnung geändert)", () => {
  expect(readFileSync("server/agent-email.mjs", "utf8")).toBe(readFileSync("tests/fixtures/agent-v133/agent-email.mjs", "utf8"));
  expect(nurEinordnungGeaendert(readFileSync("tests/fixtures/agent-v133/connectors.mjs", "utf8"), readFileSync("server/connectors.mjs", "utf8"))).toEqual({ rest: true, adressen: true, aufrufe: true });
});

test("Agent 1.3.3 → 1.4.0 → 1.3.3: Google-Verbindung, Einstellungen und Eingang bleiben; Webseiten-Adresse wird unter 1.3.3 ignoriert", async () => {
  expect(neu.AGENT_VERSION).toMatch(/^1\.(4\.0|5\.0|5\.1|5\.2|6\.0|6\.1|7\.0|8\.0|8\.1|9\.0|10\.0|11\.0|12\.0|13\.0|14\.0|15\.0|16\.0|17\.0|18\.0|19\.0|20\.0|21\.0|22\.0|23\.0)$/); // 1.23.0: nur Planungslücke aus der Zusammenfassung, E-Mail-Teil unverändert; 1.20.0: nur Vorbericht-Regel, E-Mail-Teil unverändert; 1.19.0: E-Mail-Teil unverändert; 1.18.0: E-Mail-Teil unverändert; 1.17.0: E-Mail-Teil unverändert; 1.16.0: E-Mail-Teil unverändert; 1.15.0: E-Mail-Teil unverändert; 1.5.0–1.13.0 (1.11.0: E-Mail-Teil unverändert): E-Mail-Zugriff und Datenformat unverändert (1.10.0: nur Einordnung; agent-daten-150)
  expect(alt.AGENT_VERSION).toBe("1.3.3");
  const u = await umgebung();
  const a = u.rufe(alt),
    b = u.rufe(neu);
  await u.verbinden(alt, T0);
  expect(job(await alt.runCron(u.deps, { now: T0 + 5 * M }), "email").ok).toBe(true);
  const e0 = (await a("einstellungen", {}, T0 + 6 * M)).j;
  expect(e0.einstellungen.webseite).toBeUndefined();
  const zugangVorher = await u.zugang();

  // Code wechselt auf 1.4.0: Verbindung unverändert, Webseite nicht gesetzt → keine Webseiten-Abrufe
  let st = (await b("status", {}, T0 + 10 * M)).j;
  expect(st.email.verbunden).toBe(true);
  expect(st.webseite).toEqual({ url: null, pruefung: null });
  await neu.runCron(u.deps, { now: T0 + 2 * H });
  expect(u.n.web).toEqual([]);
  // Gründer trägt die Adresse ein → tägliche Prüfung, nur GET
  const e1 = (await b("einstellungen", {}, T0 + 3 * H)).j;
  expect(e1.einstellungen.webseite).toBeNull();
  expect((await b("einstellungen", { ver: e1.ver, neu: { ...e1.einstellungen, webseite: WEB } }, T0 + 3 * H)).status).toBe(200);
  const r = await neu.runCron(u.deps, { now: T0 + 4 * H });
  expect(job(r, "webpruefung").ok).toBe(true);
  expect(u.n.web.length).toBeGreaterThan(0);
  expect(u.n.web.every((x) => x.method === "GET")).toBe(true);
  st = (await b("status", {}, T0 + 4 * H + M)).j;
  expect(st.webseite.url).toBe(WEB);
  expect(st.webseite.pruefung.at).toBeTruthy();
  expect(st.email.verbunden).toBe(true);
  expect(await u.zugang()).not.toContain("widerrufen");

  // Rückkehr auf 1.3.3: läuft weiter, ruft die Webseite nicht ab, E-Mail funktioniert
  const webVorher = u.n.web.length;
  const r2 = await alt.runCron(u.deps, { now: T0 + 30 * H });
  expect(job(r2, "email").ok).toBe(true);
  expect(r2.jobs.find((j) => j.name === "webpruefung")).toBeUndefined();
  expect(u.n.web.length).toBe(webVorher);
  expect((await a("status", {}, T0 + 30 * H)).j.email.verbunden).toBe(true);
  expect((await a("eingang", {}, T0 + 30 * H)).status).toBe(200);

  // wieder 1.4.0: Adresse noch vorhanden (sofern unter 1.3.3 nicht gespeichert wurde), Prüfung läuft weiter
  expect((await b("status", {}, T0 + 31 * H)).j.webseite.url).toBe(WEB);
  // Hinweis: Speichert der Gründer unter 1.3.3 Einstellungen, verwirft 1.3.3 die ihm unbekannte Adresse – dann einmal neu eintragen.
  const e2 = (await a("einstellungen", {}, T0 + 32 * H)).j;
  await a("einstellungen", { ver: e2.ver, neu: e2.einstellungen }, T0 + 32 * H);
  expect((await b("status", {}, T0 + 33 * H)).j.webseite.url).toBeNull();
  expect((await b("status", {}, T0 + 33 * H)).j.email.verbunden).toBe(true);
  expect(zugangVorher.length).toBeGreaterThan(0);
});
