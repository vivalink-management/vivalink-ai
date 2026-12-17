// Agent 1.5.0: lesende Datenabrufe Stripe und Besucherstatistik im Hintergrund-Agenten, Fehlerarten (vorübergehend,
// Berechtigung, Sicherheit, Einrichtung), Wartezeit, Sperre bis zur Änderung der Zugangsdaten, Zwischenspeicher,
// Datenschnittstelle (nur Summen), automatisches Schließen alter E-Mail-Zugangsstörungen, Update/Rückkehr 1.4.0 ↔ 1.5.0.
// Nur Attrappen und künstliche Daten – keine echten Server, keine echten Zugangsdaten.
import { test, expect } from "@playwright/test";
import { nurEinordnungGeaendert } from "./email-einordnung-diff.mjs";
import { readFileSync } from "node:fs";
import * as neu from "../server/agent-core.mjs";
import * as alt from "./fixtures/agent-v140/agent-core.mjs";
import { wartezeit } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const VID = "e".repeat(32),
  TOK = "f".repeat(64);
const T0 = Date.UTC(2026, 11, 10, 9, 0, 0); // 10.12.2026
const M = 60e3,
  H = 60 * M;
const RK = "rk_test_" + "Z9y8X7w6V5u4T3s2";
const RK2 = "rk_test_" + "Q1w2E3r4T5y6U7i8";
const KONTO = "a".repeat(32),
  SEITE = "b".repeat(32);
const SCOPE = "https://www.googleapis.com/auth/gmail.metadata";
const GOOGLE = { GOOGLE_CLIENT_ID: "123456789012-abcdefghijklmnop0123456789abcdef.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "GOCSPX-attrappe_nur_fuer_tests_0", GOOGLE_KEY: "k".repeat(40), GOOGLE_REDIRECT: "https://agent.example.invalid/v1/agent/google/rueckruf" };

function netz() {
  const n = { stripe: [], cf: [], google: [], produkteStatus: 403, balanceStatus: 0, stripeStatus: 200, cfStatus: 200, googleStatus: 200 };
  n.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === "api.stripe.com") {
      n.stripe.push({ pfad: u.pathname, monat: u.searchParams.get("created[gte]") ? new Date(Number(u.searchParams.get("created[gte]")) * 1000 + 3 * 3600e3).toISOString().slice(0, 7) /* Monatsbeginn in deutscher Zeit (ab 2.34) */ : null, method: init.method, auth: (init.headers || {}).authorization });
      if (n.stripeStatus === "netz") throw new TypeError("fetch failed");
      if (n.stripeStatus !== 200) return new Response("{}", { status: n.stripeStatus });
      if (u.pathname === "/v1/products") return new Response('{"error":{"type":"invalid_request_error"}}', { status: n.produkteStatus }); // Stichprobe der Berechtigungsprüfung
      if (n.balanceStatus && u.pathname === "/v1/balance") return new Response("{}", { status: n.balanceStatus });
      if (u.pathname === "/v1/balance") return Response.json({ available: [{ amount: 20000, currency: "eur" }], pending: [{ amount: 1500, currency: "eur" }] });
      return Response.json({ has_more: false, data: [{ id: "tx_1", type: "charge", amount: 10000, fee: 175, currency: "eur" }, { id: "tx_2", type: "refund", amount: -2000, fee: 0, currency: "eur" }, { id: "tx_3", type: "payout", amount: -5000, fee: 0, currency: "eur" }] });
    }
    if (u.hostname === "api.cloudflare.com") {
      const b = JSON.parse(init.body);
      const f = b.variables.filter.AND;
      n.cf.push({ von: f[0].date_geq, bis: f[1].date_leq, method: init.method, mutation: /mutation/.test(b.query) });
      if (n.cfStatus !== 200) return new Response("{}", { status: n.cfStatus });
      const tage = [];
      for (let t = Date.parse(f[0].date_geq); t <= Date.parse(f[1].date_leq); t += 864e5) if (new Date(t).getUTCDate() % 7 !== 0) tage.push({ count: 30, sum: { visits: 10 }, dimensions: { date: new Date(t).toISOString().slice(0, 10) } });
      return Response.json({ data: { viewer: { accounts: [{ rumPageloadEventsAdaptiveGroups: tage }] } } });
    }
    if (u.hostname === "oauth2.googleapis.com" || u.hostname === "gmail.googleapis.com") {
      n.google.push(String(url));
      if (String(url) === "https://oauth2.googleapis.com/token") {
        const p = new URLSearchParams(init.body);
        if (p.get("grant_type") === "authorization_code") return Response.json({ access_token: "at", refresh_token: "rt-" + p.get("code"), scope: SCOPE });
        if (n.googleStatus !== 200) return new Response(JSON.stringify({ error: "server_error" }), { status: n.googleStatus });
        return Response.json({ access_token: "at", scope: SCOPE });
      }
      return Response.json({ messages: [] });
    }
    return new Response("", { status: 599 });
  };
  return n;
}
async function umgebung(env = {}) {
  const vaultDb = sqliteD1();
  await d1Store(vaultDb).put("v:" + VID, { th: await neu.sha256hex(TOK), version: 1, blob: "{}" });
  const agentDb = sqliteD1();
  const n = netz();
  const deps = { store: agentStore(agentDb), vaultStore: readOnlyVault(vaultDb), env: { AGENT_OWNER: await neu.sha256hex("agent:" + VID), ...env }, fetch: n.fetch, connectors: {} };
  const rufe = (core = neu) => (what, body = {}, now = T0) => core.handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body), roh: r.body }));
  const offen = async () => (await deps.store.listItems({ statuses: ["offen"], limit: 100 })).map((i) => i.idem);
  const item = async (idem) => (await deps.store.listItems({ statuses: ["offen"], limit: 100 })).find((i) => i.idem === idem);
  const job = async (name) => ((await deps.store.getMeta("job:" + name)) || {}).v || {};
  return { deps, rufe, n, offen, item, job, agentDb };
}

test.describe.configure({ mode: "serial" });

test("Ohne Zugangsdaten: keine Abrufe, kein Protokolleintrag, keine Daten (Aufgaben übersprungen)", async () => {
  const u = await umgebung();
  await neu.runCron(u.deps, { now: T0 });
  expect(u.n.stripe.length + u.n.cf.length).toBe(0);
  expect(await u.job("stripe")).toEqual({});
  expect(await u.job("webstatistik")).toEqual({});
  const log = await u.deps.store.readLog(0, 100);
  expect(log.some((e) => /Stripe|Besucher/.test(e.was || ""))).toBe(false);
  const d = await u.rufe()("daten");
  expect(d.status).toBe(200);
  expect(d.j.stripe).toBeNull();
  expect(d.j.web).toBeNull();
});

test("Stripe: Monatssummen aus Attrappe, Zwischenspeicher (abgeschlossene Monate nicht erneut), Kontostand nur für den laufenden Monat, nur GET", async () => {
  const u = await umgebung({ STRIPE_AKTIV: "1", STRIPE_LESESCHLUESSEL: RK });
  await neu.runCron(u.deps, { now: T0 });
  // Lauf 1: laufender Monat + 1 Vormonat (höchstens 2 je Lauf)
  expect(u.n.stripe.filter((x) => x.pfad === "/v1/balance_transactions").map((x) => x.monat)).toEqual(["2026-12", "2026-11"]);
  expect(u.n.stripe.filter((x) => x.pfad === "/v1/balance").length).toBe(1);
  expect(u.n.stripe.every((x) => x.method === "GET" && x.auth === "Bearer " + RK)).toBe(true);
  // vor Ablauf von 6 Stunden kein weiterer Abruf
  await neu.runCron(u.deps, { now: T0 + 15 * M });
  expect(u.n.stripe.length).toBe(3);
  // Lauf nach 6 Stunden: laufender Monat + nächster fehlender Vormonat; November (abgeschlossen) nicht erneut
  await neu.runCron(u.deps, { now: T0 + 6 * H + M });
  expect(u.n.stripe.filter((x) => x.pfad === "/v1/balance_transactions").map((x) => x.monat)).toEqual(["2026-12", "2026-11", "2026-12", "2026-10"]);
  await neu.runCron(u.deps, { now: T0 + 12 * H + 2 * M });
  await neu.runCron(u.deps, { now: T0 + 18 * H + 3 * M });
  const monate = u.n.stripe.filter((x) => x.pfad === "/v1/balance_transactions").map((x) => x.monat);
  expect(monate.filter((m) => m === "2026-11").length).toBe(1);
  expect(monate.filter((m) => m === "2026-09").length).toBe(1);
  expect(monate.filter((m) => m === "2026-08").length).toBe(0); // nur 4 Monate
  const d = await u.rufe()("daten", {}, T0 + 18 * H + 4 * M);
  expect(d.j.stripe.test).toBe(true);
  expect(d.j.stripe.monate.map((m) => m.monat)).toEqual(["2026-12", "2026-11", "2026-10", "2026-09"]);
  const nov = d.j.stripe.monate[1];
  expect(nov.final).toBe(true);
  expect(nov.summen.eur).toEqual({ eingaenge: 100, gebuehren: 1.75, erstattungen: 20, auszahlungen: 50, sonstiges: 0, netto: 78.25, anzahl: 3 });
  expect(d.j.stripe.monate[0].final).toBe(false);
  expect(d.j.stripe.guthaben).toMatchObject({ verfuegbar: { eur: 200 }, ausstehend: { eur: 15 } });
  expect(d.roh).not.toContain(RK);
  expect(d.roh).not.toMatch(/tx_\d/); // keine Einzelbuchungen
  const st = await u.rufe()("status", {}, T0 + 18 * H + 4 * M);
  expect(st.j.aufgaben.stripe.ergebnis).toMatch(/Testmodus/);
  expect(st.roh).not.toContain(RK);
});

test("Stripe: vollständiger Geheimschlüssel (sk_) → kein einziger Abruf, Sicherheitsstörung, gesperrt bis zur Änderung; neuer rk_ → wieder aktiv, Störung geschlossen", async () => {
  const u = await umgebung({ STRIPE_LESESCHLUESSEL: "sk_live_" + "x".repeat(24) });
  await neu.runCron(u.deps, { now: T0 });
  expect(u.n.stripe.length).toBe(0);
  const it = await u.item("gesundheit:stripe_zugang");
  expect(it.sev).toBe(3);
  expect(it.detail).toMatch(/Sicherheitsproblem/);
  expect(it.detail).not.toContain("x".repeat(24));
  const j = await u.job("stripe");
  expect(j.gesperrt.art).toBe("sicherheit");
  expect(j.pausiert).toBe(false);
  // weitere Läufe: gesperrt, keine Fehlversuche, kein neuer Vorgang
  for (let i = 1; i <= 4; i++) await neu.runCron(u.deps, { now: T0 + i * 7 * H });
  expect(u.n.stripe.length).toBe(0);
  expect((await u.job("stripe")).fails).toBe(1);
  // Status zeigt die Sperre ohne Fingerabdruck
  const st = await u.rufe()("status", {}, T0 + 29 * H);
  expect(st.j.aufgaben.stripe.gesperrt).toEqual({ art: "sicherheit", seit: T0 });
  // Gründer hinterlegt einen eingeschränkten Schlüssel → nächster Lauf fragt ab, Störung schließt sich
  u.deps.env.STRIPE_LESESCHLUESSEL = RK;
  await neu.runCron(u.deps, { now: T0 + 30 * H });
  expect(u.n.stripe.length).toBeGreaterThan(0);
  expect(await u.offen()).not.toContain("gesundheit:stripe_zugang");
  expect((await u.job("stripe")).gesperrt).toBeNull();
});

test("Stripe: Schlüssel widerrufen (401) → Berechtigungsstörung und Sperre, keine Wiederholung mit demselben Schlüssel; anderer Schlüssel → erneuter Versuch", async () => {
  const u = await umgebung({ STRIPE_AKTIV: "1", STRIPE_LESESCHLUESSEL: RK });
  u.n.stripeStatus = 401;
  await neu.runCron(u.deps, { now: T0 });
  expect(u.n.stripe.length).toBe(1);
  const it = await u.item("gesundheit:stripe_zugang");
  expect(it.detail).toMatch(/Berechtigung/);
  expect(it.sev).toBe(2);
  for (let i = 1; i <= 5; i++) await neu.runCron(u.deps, { now: T0 + i * 7 * H });
  expect(u.n.stripe.length).toBe(1);
  u.n.stripeStatus = 403;
  u.deps.env.STRIPE_LESESCHLUESSEL = RK2;
  await neu.runCron(u.deps, { now: T0 + 40 * H });
  expect(u.n.stripe.length).toBe(2);
  expect((await u.job("stripe")).gesperrt.art).toBe("berechtigung");
});

test("Stripe: vorübergehende Störungen (Netz, 429, 503) → wachsende Wartezeit, nach 3 Fehlschlägen ein Hinweis, Erfolg schließt ihn; manuell sofort", async () => {
  expect([1, 2, 3, 4, 5, 10].map(wartezeit)).toEqual([15 * M, 30 * M, H, 2 * H, 4 * H, 6 * H]);
  const u = await umgebung({ STRIPE_AKTIV: "1", STRIPE_LESESCHLUESSEL: RK });
  u.n.stripeStatus = "netz";
  await neu.runCron(u.deps, { now: T0 });
  let j = await u.job("stripe");
  expect(j.fehlerArt).toBe("voruebergehend");
  expect(j.naechster).toBe(T0 + 15 * M);
  expect(j.gesperrt).toBeFalsy();
  await neu.runCron(u.deps, { now: T0 + 10 * M }); // Wartezeit läuft noch
  expect(u.n.stripe.length).toBe(1);
  u.n.stripeStatus = 429;
  await neu.runCron(u.deps, { now: T0 + 16 * M });
  expect(u.n.stripe.length).toBe(2);
  expect((await u.job("stripe")).naechster).toBe(T0 + 16 * M + 30 * M);
  expect(await u.offen()).not.toContain("gesundheit:stripe_abruf");
  u.n.stripeStatus = 503;
  await neu.runCron(u.deps, { now: T0 + 47 * M });
  expect((await u.item("gesundheit:stripe_abruf")).detail).toMatch(/3 Fehlschläge.*Vorübergehende Störung/);
  expect(await u.offen()).not.toContain("gesundheit:stripe_zugang");
  // manuell „Erneut ausführen“ ignoriert die Wartezeit
  u.n.stripeStatus = 200;
  const r = await u.rufe()("ausfuehren", { job: "stripe" }, T0 + 50 * M);
  expect(r.status).toBe(200);
  expect(await u.offen()).not.toContain("gesundheit:stripe_abruf");
  j = await u.job("stripe");
  expect(j.fails).toBe(0);
  expect(j.naechster).toBeNull();
});

test("Ein Fehler blockiert den Agenten nicht: Stripe gesperrt, Besucherstatistik und E-Mail laufen im selben Lauf weiter", async () => {
  const u = await umgebung({ STRIPE_AKTIV: "1", STRIPE_LESESCHLUESSEL: RK, CF_WEB_TOKEN: "cf-token-attrappe", CF_WEB_KONTO: KONTO, CF_WEB_SEITE: SEITE });
  u.n.stripeStatus = 401;
  const r = await neu.runCron(u.deps, { now: T0 });
  expect(r.ok).toBe(true);
  expect(r.jobs.find((x) => x.name === "stripe")).toMatchObject({ ok: false, art: "berechtigung" });
  expect(r.jobs.find((x) => x.name === "webstatistik")).toMatchObject({ ok: true });
  expect(r.jobs.find((x) => x.name === "selbstpruefung").ok).toBe(true);
  // Stripe-Sperre wirkt nur auf Stripe
  expect((await u.job("webstatistik")).gesperrt).toBeFalsy();
});

test("Besucherstatistik: erste Abfrage 31 Tage bis gestern, danach nur die letzten Tage; Tage ohne Eintrag als leer markiert; nur Abfrage", async () => {
  const u = await umgebung({ CF_WEB_TOKEN: "cf-token-attrappe", CF_WEB_KONTO: KONTO, CF_WEB_SEITE: SEITE });
  await neu.runCron(u.deps, { now: T0 });
  expect(u.n.cf).toEqual([{ von: "2026-11-09", bis: "2026-12-09", method: "POST", mutation: false }]);
  await neu.runCron(u.deps, { now: T0 + 2 * H }); // täglich: kein zweiter Abruf
  expect(u.n.cf.length).toBe(1);
  await neu.runCron(u.deps, { now: T0 + 24 * H + M });
  expect(u.n.cf[1]).toMatchObject({ von: "2026-12-08", bis: "2026-12-10" });
  const d = await u.rufe()("daten", {}, T0 + 25 * H);
  const tage = d.j.web.tage;
  expect(tage.length).toBe(32);
  expect(tage[0]).toEqual({ datum: "2026-11-09", besuche: 10, aufrufe: 30, leer: false });
  expect(tage.find((t) => t.datum === "2026-11-14")).toEqual({ datum: "2026-11-14", besuche: 0, aufrufe: 0, leer: true });
  expect(d.j.web.bis).toBe("2026-12-10");
  expect(d.roh).not.toContain("cf-token-attrappe");
  expect(d.roh).not.toContain(KONTO);
});

test("Besucherstatistik: unvollständige Einrichtung → Einrichtungsstörung ohne Abruf; ungültiger Token → Sperre; Korrektur → wieder aktiv", async () => {
  const u = await umgebung({ CF_WEB_TOKEN: "cf-token-attrappe" });
  await neu.runCron(u.deps, { now: T0 });
  expect(u.n.cf.length).toBe(0);
  expect((await u.item("gesundheit:webstatistik_zugang")).detail).toMatch(/Einrichtung unvollständig.*Kontokennung/);
  u.deps.env.CF_WEB_KONTO = KONTO;
  u.deps.env.CF_WEB_SEITE = SEITE;
  u.n.cfStatus = 403;
  await neu.runCron(u.deps, { now: T0 + 25 * H });
  expect(u.n.cf.length).toBe(1);
  expect((await u.job("webstatistik")).gesperrt.art).toBe("berechtigung");
  await neu.runCron(u.deps, { now: T0 + 50 * H });
  expect(u.n.cf.length).toBe(1);
  u.n.cfStatus = 200;
  u.deps.env.CF_WEB_TOKEN = "cf-token-neu";
  await neu.runCron(u.deps, { now: T0 + 51 * H });
  expect(u.n.cf.length).toBe(2);
  expect(await u.offen()).not.toContain("gesundheit:webstatistik_zugang");
});

test("Datenschnittstelle: nur mit Gerätezugang des Gründers; fremder Tresor abgewiesen", async () => {
  const u = await umgebung({ STRIPE_AKTIV: "1", STRIPE_LESESCHLUESSEL: RK });
  const ohne = await neu.handleAgent({ method: "POST", path: "/v1/agent/daten", auth: "Bearer " + "0".repeat(64), body: JSON.stringify({ vault: VID }), client: "9.9.9.9", now: T0 }, u.deps);
  expect(ohne.status).toBe(401);
  const get = await neu.handleAgent({ method: "GET", path: "/v1/agent/daten", auth: "Bearer " + TOK, body: "", client: "9.9.9.8", now: T0 }, u.deps);
  expect(get.status).toBe(404);
  u.deps.env.AGENT_OWNER = "1".repeat(64);
  expect((await u.rufe()("daten")).status).toBe(403);
});

test("Alte E-Mail-Zugangsstörung schließt sich nach erfolgreichem Abruf automatisch (ohne Änderung am E-Mail-Teil)", async () => {
  const u = await umgebung(GOOGLE);
  const st = await u.rufe()("google/start", {}, T0);
  const rr = await neu.handleAgent({ method: "GET", path: "/v1/agent/google/rueckruf", query: "?" + new URLSearchParams({ state: new URL(st.j.url).searchParams.get("state"), code: "c1" }), client: "5.6.7.8", now: T0 + M }, u.deps);
  expect(rr.status).toBe(200);
  u.n.googleStatus = 500;
  await neu.runCron(u.deps, { now: T0 + 2 * M });
  expect(await u.offen()).toContain("gesundheit:email_zugang");
  u.n.googleStatus = 200;
  await neu.runCron(u.deps, { now: T0 + 2 * M + 31 * M });
  expect(await u.offen()).not.toContain("gesundheit:email_zugang");
  const log = await u.deps.store.readLog(0, 200);
  expect(log.some((e) => /E-Mail-Abruf wieder erfolgreich/.test(JSON.stringify(e)))).toBe(true);
});

test("E-Mail-Teil in 1.5.0 byte-gleich mit 1.4.0 und dem bereitgestellten 1.3.3 (ab 1.10.0: connectors.mjs nur in der beauftragten Einordnung geändert); neue Module nicht im E-Mail-Teil", () => {
  for (const f of ["agent-email.mjs", "connectors.mjs"]) {
    const t = readFileSync("server/" + f, "utf8");
    if (f === "agent-email.mjs") {
      expect(t, f).toBe(readFileSync("tests/fixtures/agent-v140/" + f, "utf8"));
      expect(t, f).toBe(readFileSync("tests/fixtures/agent-v133/" + f, "utf8"));
    } else {
      expect(t, f).toBe(readFileSync("tests/fixtures/agent-v1100/" + f, "utf8"));
      for (const v of ["agent-v140", "agent-v133"]) expect(nurEinordnungGeaendert(readFileSync("tests/fixtures/" + v + "/" + f, "utf8"), t), f + " gegen " + v).toEqual({ rest: true, adressen: true, aufrufe: true });
    }
    expect(t, f).not.toMatch(/agent-daten|stripe|web-statistik/i);
  }
  // Stripe-Modul: nur zwei lesende Endpunkte, keine schreibenden Methoden
  const s = readFileSync("server/stripe-lesen.mjs", "utf8") + readFileSync("server/agent-daten.mjs", "utf8");
  expect(s).not.toMatch(/method:\s*"(POST|PUT|PATCH|DELETE)"/);
  expect(s).not.toMatch(/\/v1\/(charges|refunds|payouts|customers|payment_intents|transfers)/);
});

test("Agent 1.4.0 → 1.5.0 → 1.4.0: Einstellungen, Eingang und Aufgabenstand bleiben; neue Daten stören 1.4.0 nicht", async () => {
  const u = await umgebung({ STRIPE_AKTIV: "1", STRIPE_LESESCHLUESSEL: RK, CF_WEB_TOKEN: "cf-token-attrappe", CF_WEB_KONTO: KONTO, CF_WEB_SEITE: SEITE });
  // Betrieb unter 1.4.0
  const e0 = await u.rufe(alt)("einstellungen", {}, T0);
  const r0 = await u.rufe(alt)("einstellungen", { neu: { ...e0.j.einstellungen, notaus: false }, ver: e0.j.ver }, T0);
  expect(r0.status).toBe(200);
  await alt.runCron(u.deps, { now: T0 });
  expect(u.n.stripe.length + u.n.cf.length).toBe(0); // 1.4.0 kennt die Anbindungen nicht
  const vorher = await u.rufe(alt)("status", {}, T0 + M);
  // Update auf 1.5.0
  await neu.runCron(u.deps, { now: T0 + 15 * M });
  expect(u.n.stripe.length).toBeGreaterThan(0);
  expect(u.n.cf.length).toBe(1);
  const s1 = await u.rufe(neu)("status", {}, T0 + 16 * M);
  expect(s1.j.version).toBe("1.14.0");
  expect(s1.j.einstellungen).toEqual(vorher.j.einstellungen);
  expect(s1.j.aufgaben.gesundheit.last).toBe(vorher.j.aufgaben.gesundheit.last);
  // Rückkehr auf 1.4.0: läuft weiter, ignoriert neue Daten und Aufgaben; Status ohne Fehler
  const r = await alt.runCron(u.deps, { now: T0 + 30 * M });
  expect(r.ok).toBe(true);
  const s2 = await u.rufe(alt)("status", {}, T0 + 31 * M);
  expect(s2.status).toBe(200);
  expect(s2.j.version).toBe("1.4.0");
  expect(s2.j.einstellungen).toEqual(vorher.j.einstellungen);
  expect((await u.rufe(alt)("daten", {}, T0 + 31 * M)).status).toBe(404);
  // erneut 1.5.0: Zwischenspeicher bleibt gültig (keine doppelten Abrufe abgeschlossener Monate)
  const vor = u.n.stripe.filter((x) => x.monat === "2026-11").length;
  await neu.runCron(u.deps, { now: T0 + 7 * H });
  expect(u.n.stripe.filter((x) => x.monat === "2026-11").length).toBe(vor);
});

/* ---------- Berechtigungsprüfung vor der Aktivierung (Freigabe 09.12.2026) ---------- */
test("Stripe-Prüfmodus (STRIPE_AKTIV fehlt): nur drei GET-Proben, keine Buchungsdaten, Ergebnis in /daten; nach Aktivierung normaler Abruf", async () => {
  const u = await umgebung({ STRIPE_LESESCHLUESSEL: RK });
  await neu.runCron(u.deps, { now: T0 });
  expect(u.n.stripe.map((x) => x.pfad)).toEqual(["/v1/balance", "/v1/balance_transactions", "/v1/products"]);
  expect(u.n.stripe.every((x) => x.method === "GET" && x.monat === null)).toBe(true); // keine Monatsabfrage
  expect((await u.job("stripe")).ergebnis).toMatch(/geprüft.*wartet auf Aktivierung/);
  const d = await u.rufe()("daten", {}, T0 + M);
  expect(d.j.stripe).toMatchObject({ eingerichtet: true, aktiv: false, monate: [], guthaben: null, pruefung: { ok: true, test: true, fehler: null } });
  expect(d.roh).not.toContain(RK);
  expect(d.roh).not.toContain("status"); // Statuscodes nur im Worker-Protokoll, nicht in der App
  // nach 6 Stunden: Prüfung gilt 24 Stunden je Schlüssel → keine neuen Abrufe
  await neu.runCron(u.deps, { now: T0 + 6 * H + M });
  expect(u.n.stripe.length).toBe(3);
  // nach 24 Stunden erneute Prüfung
  await neu.runCron(u.deps, { now: T0 + 24 * H + 2 * M });
  expect(u.n.stripe.length).toBe(6);
  // anderer Schlüssel → sofort neue Prüfung beim nächsten fälligen Lauf
  u.deps.env.STRIPE_LESESCHLUESSEL = RK2;
  await neu.runCron(u.deps, { now: T0 + 30 * H + 3 * M });
  expect(u.n.stripe.length).toBe(9);
  // Aktivierung (Schalter "1"): Monatssummen werden abgerufen
  u.deps.env.STRIPE_AKTIV = "1";
  await neu.runCron(u.deps, { now: T0 + 36 * H + 4 * M });
  expect(u.n.stripe.filter((x) => x.pfad === "/v1/balance_transactions" && x.monat).length).toBe(2);
  const d2 = await u.rufe()("daten", {}, T0 + 36 * H + 5 * M);
  expect(d2.j.stripe.aktiv).toBe(true);
  expect(d2.j.stripe.monate.length).toBe(2);
});

test("Stripe-Prüfmodus: Schlüssel mit zu weiten Rechten (Produkte lesbar) → Sicherheitsstörung, gesperrt, keine Buchungsdaten", async () => {
  const u = await umgebung({ STRIPE_LESESCHLUESSEL: RK });
  u.n.produkteStatus = 200;
  await neu.runCron(u.deps, { now: T0 });
  const it = await u.item("gesundheit:stripe_zugang");
  expect(it.sev).toBe(3);
  expect(it.detail).toMatch(/weiter als nötig/);
  expect((await u.job("stripe")).gesperrt.art).toBe("sicherheit");
  const d = await u.rufe()("daten", {}, T0 + M);
  expect(d.j.stripe.pruefung).toMatchObject({ ok: false });
  expect(d.j.stripe.monate).toEqual([]);
  // gesperrt: weitere Läufe fragen nicht erneut ab, auch nicht nach Umschalten (gleicher Schlüssel)
  u.deps.env.STRIPE_AKTIV = "1";
  for (let i = 1; i <= 3; i++) await neu.runCron(u.deps, { now: T0 + i * 7 * H });
  expect(u.n.stripe.length).toBe(3);
});

test("Stripe-Prüfmodus: fehlendes Leserecht (403) und ungültiger Schlüssel (401) → Berechtigungsstörung; Stripe-Ausfall → Wiederholung mit Wartezeit", async () => {
  const a = await umgebung({ STRIPE_LESESCHLUESSEL: RK });
  a.n.balanceStatus = 403;
  await neu.runCron(a.deps, { now: T0 });
  expect(a.n.stripe.map((x) => x.pfad)).toEqual(["/v1/balance"]);
  expect((await a.job("stripe")).gesperrt.art).toBe("berechtigung");
  expect((await a.item("gesundheit:stripe_zugang")).detail).toMatch(/Leserecht fehlt/);
  const b = await umgebung({ STRIPE_LESESCHLUESSEL: RK });
  b.n.stripeStatus = 401;
  await neu.runCron(b.deps, { now: T0 });
  expect((await b.job("stripe")).gesperrt.art).toBe("berechtigung");
  const c = await umgebung({ STRIPE_LESESCHLUESSEL: RK });
  c.n.stripeStatus = 503;
  await neu.runCron(c.deps, { now: T0 });
  const j = await c.job("stripe");
  expect(j.gesperrt || null).toBeNull();
  expect(j.fehlerArt).toBe("voruebergehend");
  expect(j.naechster).toBeGreaterThan(T0);
});

// Stand 09.12.2026: Stripe-Abruf vom Gründer freigegeben (nur Leserecht). Der Wert wird bei jeder Bereitstellung aus der
// toml übernommen; dieser Test verhindert, dass er versehentlich zurückgesetzt oder doppelt/abweichend eingetragen wird.
test("Konfiguration: Stripe-Schalter steht in agent-wrangler.toml genau einmal auf \"1\" (freigegeben 09.12.2026); Überwachungsadressen und Supabase-Adresse nicht im öffentlichen Repository", () => {
  const toml = readFileSync(new URL("../server/agent-wrangler.toml", import.meta.url), "utf8");
  expect(toml).toMatch(/^STRIPE_AKTIV = "1"$/m);
  expect(toml.match(/^\s*STRIPE_AKTIV\s*=/gm).length).toBe(1);
  expect(toml).not.toMatch(/^\s*STRIPE_LESESCHLUESSEL\s*=/m); // Schlüssel nur als Secret
  expect(toml).not.toMatch(/rk_(live|test)_/);
  expect(toml).not.toMatch(/^UEBERWACHUNG\s*=/m);
  expect(toml).not.toMatch(/^SUPABASE_PRUEFADRESSE\s*=/m);
  expect(toml).not.toMatch(/[a-z0-9]{15,}\.supabase\.co/); // konkrete Projektadresse
});

test("Zeitplan-Toleranz (ab 1.5.0): Lauf wenige Sekunden vor Ablauf des Takts zählt als fällig (kein Sprung von 30 auf 45 Min.), deutlich davor nicht", async () => {
  expect(neu.TAKT_TOLERANZ_MS).toBe(2 * M);
  const u = await umgebung({ STRIPE_AKTIV: "1", STRIPE_LESESCHLUESSEL: RK });
  await neu.runCron(u.deps, { now: T0 + 5e3 });
  const n1 = u.n.stripe.length;
  await neu.runCron(u.deps, { now: T0 + 6 * H - 3 * M }); // 3 Min. zu früh → nicht fällig
  expect(u.n.stripe.length).toBe(n1);
  await neu.runCron(u.deps, { now: T0 + 6 * H + 2e3 }); // 3 s zu früh gegenüber dem letzten Abruf → fällig
  expect(u.n.stripe.length).toBeGreaterThan(n1);
});

test("Stripe 1.5.1: Aktivierung kurz nach der Prüfung → erster Abruf sofort im nächsten Lauf (nicht erst nach 6 Stunden); danach normaler Takt", async () => {
  const u = await umgebung({ STRIPE_LESESCHLUESSEL: RK });
  await neu.runCron(u.deps, { now: T0 });
  expect(u.n.stripe.length).toBe(3);
  expect((await u.job("stripe")).modus).toBe("pruefung");
  u.deps.env.STRIPE_AKTIV = "1";
  await neu.runCron(u.deps, { now: T0 + 15 * M });
  expect(u.n.stripe.filter((x) => x.pfad === "/v1/balance_transactions" && x.monat).length).toBe(2);
  expect((await u.job("stripe")).modus).toBe("abruf");
  const n = u.n.stripe.length;
  await neu.runCron(u.deps, { now: T0 + 30 * M }); // innerhalb von 6 Stunden kein weiterer Abruf
  expect(u.n.stripe.length).toBe(n);
  // Notabschaltung ("0") → zurück in den Prüfmodus, keine Buchungsabrufe mehr
  u.deps.env.STRIPE_AKTIV = "0";
  await neu.runCron(u.deps, { now: T0 + 45 * M });
  expect(u.n.stripe.slice(n).every((x) => x.monat === null)).toBe(true);
  expect((await u.job("stripe")).modus).toBe("pruefung");
});
