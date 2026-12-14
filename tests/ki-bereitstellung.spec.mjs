// ab App 2.41 / KI 1.1.0: Agent-Modus des KI-Workers und geschützter Bereitstellungsablauf – nur mit Attrappen
// (kein echter Cloudflare-Zugang, keine Workers-AI-Aufrufe, kein Token).
import { test, expect } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { handleKi, KI_VERSION, AGENT_BUDGET, AGENT_ZWECK, LAENGE, LANG_AB_REST, BUDGET } from "../server/ki-core.mjs";
import { bereitstellen, versionAusAusgabe, gesundheit, STATUS_URL } from "../scripts/ki-bereitstellung.mjs";
import { pruefeKonfiguration } from "../scripts/check-deploy.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const AGENT = "https://vivalink-agent.hidden-art-0326.workers.dev";
function memStore() {
  const m = new Map();
  return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, o) => void m.set(k, JSON.stringify(o)), del: async (k) => void m.delete(k) };
}
const fakeAi = () => {
  const calls = [];
  return { calls, run: async (model, input) => (calls.push({ model, input }), { response: "Einordnung: vorübergehend.", usage: { prompt_tokens: 100, completion_tokens: 50 } }) };
};

test("KI 1.1.0: Status mit Version und Agent-Modus; Agent-Modus nur mit gültiger Agent-Adresse und bestätigter Einmal-Kennung", async () => {
  const store = memStore(),
    ai = fakeAi();
  const st = JSON.parse((await handleKi({ method: "GET", path: "/v1/ki/status" }, { ai, store })).body);
  expect(st).toMatchObject({ ok: true, version: KI_VERSION, agentModus: false });
  const nachweise = [];
  const fetchFn = async (url, init) => {
    nachweise.push({ url, body: JSON.parse(init.body) });
    const ok = nachweise.length === 1; // nur die erste Rückfrage gilt (Einmal-Kennung)
    return new Response(JSON.stringify({ ok }), { status: ok ? 200 : 403 });
  };
  const deps = { ai, store, agentUrl: AGENT, fetchFn };
  expect(JSON.parse((await handleKi({ method: "GET", path: "/v1/ki/status" }, deps)).body).agentModus).toBe(true);
  // falsche Agent-Adresse → kein Agent-Modus
  expect((await handleKi({ method: "POST", path: "/v1/ki/agent", body: "{}" }, { ...deps, agentUrl: "https://boese.example.invalid" })).status).toBe(404);
  const messages = [{ role: "user", content: "Ordne kurz ein: stoerung sync_down" }];
  const nonce = "a".repeat(40);
  const r = await handleKi({ method: "POST", path: "/v1/ki/agent", body: JSON.stringify({ nonce, zweck: "bewertung", messages }), client: "1.1.1.1", now: Date.UTC(2026, 11, 11) }, deps);
  expect(r.status).toBe(200);
  expect(JSON.parse(r.body).text).toMatch(/Einordnung/);
  expect(nachweise[0]).toMatchObject({ url: AGENT + "/v1/agent/ki-nachweis", body: { nonce, h: sha(JSON.stringify(messages)) } });
  expect(ai.calls[0].input.max_tokens).toBe(AGENT_ZWECK.bewertung);
  expect(ai.calls[0].input.tools).toBeUndefined(); // keine Werkzeuge im Agent-Modus
  // zweite Verwendung derselben Kennung → abgewiesen, kein KI-Aufruf
  expect((await handleKi({ method: "POST", path: "/v1/ki/agent", body: JSON.stringify({ nonce, zweck: "bewertung", messages }), client: "1.1.1.1" }, deps)).status).toBe(401);
  expect(ai.calls.length).toBe(1);
  // unbekannter Zweck, Werkzeugnachrichten → abgewiesen
  expect((await handleKi({ method: "POST", path: "/v1/ki/agent", body: JSON.stringify({ nonce: "b".repeat(40), zweck: "senden", messages }) }, deps)).status).toBe(400);
  expect((await handleKi({ method: "POST", path: "/v1/ki/agent", body: JSON.stringify({ nonce: "b".repeat(40), zweck: "plan", messages: [...messages, { role: "tool", content: "x" }] }) }, deps)).status).toBe(400);
});

test("KI 1.1.0: Teilbudget des Agenten und lange Antworten nur bei ausreichendem Tagesbudget (keine kostenpflichtigen Kontingente)", async () => {
  const store = memStore(),
    ai = fakeAi();
  const now = Date.UTC(2026, 11, 11);
  await store.put("ki:agent:2026-12-11", { neurons: AGENT_BUDGET - 10 });
  const deps = { ai, store, agentUrl: AGENT, fetchFn: async () => new Response('{"ok":true}') };
  const r = await handleKi({ method: "POST", path: "/v1/ki/agent", body: JSON.stringify({ nonce: "c".repeat(40), zweck: "analyse", messages: [{ role: "user", content: "x" }] }), now }, deps);
  expect(r.status).toBe(429);
  expect(ai.calls.length).toBe(0);
  expect(AGENT_BUDGET).toBeLessThan(BUDGET);
  expect(LAENGE.lang).toBe(1500);
  // Chat „lang“: bei wenig verbleibendem Budget automatisch „normal“
  const VID = "0123456789abcdef0123456789abcdef",
    TOK = "ab".repeat(32);
  await store.put("v:" + VID, { th: sha(TOK) });
  await store.put("ki:tag:2026-12-11", { neurons: BUDGET - LANG_AB_REST + 1 });
  const chat = { method: "POST", path: "/v1/ki/chat", auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, messages: [{ role: "user", content: "Hallo" }], laenge: "lang" }), now };
  await handleKi(chat, { ai, store });
  expect(ai.calls.at(-1).input.max_tokens).toBe(LAENGE.normal);
  await store.put("ki:tag:2026-12-11", { neurons: 0 });
  await handleKi(chat, { ai, store });
  expect(ai.calls.at(-1).input.max_tokens).toBe(LAENGE.lang);
});

/* Attrappe der Cloudflare-API (nur GET) und von wrangler */
const LIVE_BINDUNGEN = [
  { type: "plain_text", name: "ALLOWED_ORIGIN" },
  { type: "plain_text", name: "KI_MODELS" },
  { type: "ai", name: "AI" },
  { type: "d1", name: "DB", id: "e7fe02bf-a75d-4b6a-b641-28ae887b75ff" },
  { type: "secret_text", name: "KI_OWNER" },
];
function cloudflare({ vorher = "11111111-1111-4111-8111-111111111111", tokenOk = true, gesundNach = KI_VERSION, deployFehler = false, bindungen = LIVE_BINDUNGEN, deployments = null } = {}) {
  const aufrufe = [],
    befehle = [],
    umgebungen = [];
  let aktiv = "alt";
  const fetchFn = async (url, init = {}) => {
    aufrufe.push({ url, auth: (init.headers || {}).authorization || null, origin: (init.headers || {}).origin || null, method: init.method || "GET" });
    const ok = (result) => new Response(JSON.stringify({ success: true, result }), { status: 200 });
    const no = (s) => new Response(JSON.stringify({ success: false, errors: [{ code: 10000 }] }), { status: s });
    if (url === STATUS_URL) return new Response(JSON.stringify({ ok: true, service: "vivalink-ki", version: aktiv === "neu" ? gesundNach : undefined }), { status: 200 });
    const p = url.replace("https://api.cloudflare.com/client/v4", "");
    if (p.startsWith("/accounts?")) return ok([{ id: "f".repeat(32) }]);
    if (p.endsWith("/tokens/verify")) return tokenOk ? ok({ status: "active", expires_on: new Date(Date.now() + 30 * 864e5).toISOString() }) : no(401);
    if (p.endsWith("/workers/scripts/vivalink-ki/settings")) return ok(bindungen ? { bindings: bindungen } : {});
    if (p.endsWith("/workers/scripts/vivalink-ki/deployments")) return ok({ deployments: deployments || [{ created_on: "2026-12-01T10:00:00Z", versions: [{ version_id: vorher, percentage: 100 }] }] });
    if (p.endsWith("/workers/scripts")) return ok([{ id: "vivalink-ki" }]);
    return no(403);
  };
  const run = (args, opt = {}) => {
    befehle.push(args.join(" "));
    umgebungen.push(opt.accountId || null);
    if (args[0] === "versions" && args[1] === "upload") return { code: 0, text: "Uploaded vivalink-ki\nWorker Version ID: 22222222-2222-4222-8222-222222222222" };
    if (args[0] === "versions" && args[1] === "deploy") {
      if (args[2].startsWith("2222") && deployFehler) return { code: 1, text: "Fehler" };
      aktiv = args[2].startsWith("2222") ? "neu" : "alt";
      return { code: 0, text: "ok" };
    }
    return { code: 0, text: "" };
  };
  return { fetchFn, run, aufrufe, befehle, umgebungen, aktiv: () => aktiv };
}
const leise = () => {};
const sofort = async () => {};
const ATTRAPPE = ["geheim", "test", "wert"].join("-"); // künstlicher Wert (kein echter Zugang)

test("Bereitstellung: Prüfung → Rückkehrpunkt → Hochladen → Aktivieren → Gesundheit; Token geht nur an api.cloudflare.com", async () => {
  const cf = cloudflare();
  const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: ATTRAPPE, log: leise, warten: sofort });
  expect(r.ok).toBe(true);
  expect(r).toMatchObject({ vorher: "11111111-1111-4111-8111-111111111111", neu: "22222222-2222-4222-8222-222222222222" });
  expect(cf.befehle[0]).toMatch(/^versions upload -c ki-wrangler.toml/);
  expect(cf.befehle[1]).toMatch(/^versions deploy 22222222-2222-4222-8222-222222222222@100% -y/);
  expect(cf.befehle.some((b) => /^deploy\b/.test(b))).toBe(false); // nie ungeprüftes „deploy“
  // Token nur an die Cloudflare-API, nur lesend; Gesundheitsabfrage ohne Token, mit App-Herkunft
  for (const a of cf.aufrufe) {
    if (a.auth) expect(a.url.startsWith("https://api.cloudflare.com/")).toBe(true);
    expect(a.method).toBe("GET");
  }
  expect(cf.aufrufe.filter((a) => a.url === STATUS_URL).every((a) => !a.auth && a.origin === "https://vivalink-management.github.io")).toBe(true);
  // wrangler bekommt die Kontokennung (sonst scheitert die Kontosuche mit einem auf einen Worker beschränkten Token)
  expect(cf.umgebungen.every((a) => a === "f".repeat(32))).toBe(true);
});

test("Bereitstellung: Rückkehrpunkt ist die jüngste Bereitstellung, unabhängig von der Sortierung der API", async () => {
  const cf = cloudflare({
    deployments: [
      { created_on: "2026-11-01T10:00:00Z", versions: [{ version_id: "33333333-3333-4333-8333-333333333333", percentage: 100 }] },
      { created_on: "2026-12-05T10:00:00Z", versions: [{ version_id: "44444444-4444-4444-8444-444444444444", percentage: 100 }] },
    ],
  });
  const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, probe: true, warten: sofort });
  expect(r).toMatchObject({ ok: true, vorher: "44444444-4444-4444-8444-444444444444" });
});

test("Bereitstellung: würde eine Variable oder Bindung verloren gehen, abweichen oder ist sie nicht ablesbar → nichts wird hochgeladen (auch nicht im Trockenlauf gebaut)", async () => {
  const faelle = [
    [...LIVE_BINDUNGEN, { type: "plain_text", name: "NUR_LIVE" }], // ginge verloren
    LIVE_BINDUNGEN.map((b) => (b.type === "d1" ? { ...b, id: "00000000-0000-4000-8000-000000000000" } : b)), // andere Datenbank
    null, // nicht ablesbar
  ];
  for (const bindungen of faelle) {
    for (const probe of [false, true]) {
      const cf = cloudflare({ bindungen });
      const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, probe, warten: sofort });
      expect(r.ok).toBe(false);
      expect(cf.befehle).toEqual([]);
      expect(r.schritte.at(-1).name).toMatch(/Bindungen/);
    }
  }
  // Secrets (z. B. KI_OWNER) stehen nie in der Konfiguration und bleiben erhalten → kein Hindernis; neue Variable erlaubt
  const cf = cloudflare();
  const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, probe: true, warten: sofort });
  expect(r.ok).toBe(true);
  expect(r.schritte.find((x) => /Bindungen/.test(x.name)).detail).toMatch(/unverändert, neu: AGENT_URL/);
});

test("Bereitstellung: Fehler der Gesundheitsprüfung oder Aktivierung → automatische Rückkehr zur vorherigen Version", async () => {
  const cf = cloudflare({ gesundNach: "1.0.0" }); // neue Version meldet falsche Version
  const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, warten: sofort });
  expect(r.ok).toBe(false);
  expect(r.rueckkehr).toBe(true);
  expect(cf.befehle.at(-1)).toMatch(/^versions deploy 11111111-1111-4111-8111-111111111111@100%/);
  expect(cf.aktiv()).toBe("alt");
  const cf2 = cloudflare({ deployFehler: true });
  const r2 = await bereitstellen({ fetchFn: cf2.fetchFn, run: cf2.run, token: "t", log: leise, warten: sofort });
  expect(r2.ok).toBe(false);
  expect(r2.rueckkehr).toBe(true);
});

test("Bereitstellung: ohne Token, mit ungültigem Token oder ohne Rückkehrpunkt wird nichts hochgeladen; Probe lädt nie hoch", async () => {
  for (const [opt, tok] of [[{}, null], [{ tokenOk: false }, "t"], [{ vorher: "kaputt" }, "t"]]) {
    const cf = cloudflare(opt);
    const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: tok, log: leise, warten: sofort });
    expect(r.ok).toBe(false);
    expect(cf.befehle.filter((b) => b.startsWith("versions")).length).toBe(0);
  }
  const cf = cloudflare();
  const p = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, probe: true, warten: sofort });
  expect(p.ok).toBe(true);
  expect(cf.befehle).toEqual(["deploy -c ki-wrangler.toml --dry-run --outdir /tmp/ki-probe"]);
  expect(versionAusAusgabe("Worker Version ID: 33333333-3333-4333-8333-333333333333")).toBe("33333333-3333-4333-8333-333333333333");
  expect(versionAusAusgabe("keine")).toBeNull();
  expect((await gesundheit(async () => new Response("x", { status: 503 }), "1.1.0", { versuche: 2, warten: sofort })).ok).toBe(false);
});

test("Geschützter Ablauf: nur manuell, nur main, Environment ki-bereitstellung, Token nur als Environment-Secret; KI-Konfiguration geprüft", () => {
  const y = readFileSync(new URL("../.github/workflows/ki-bereitstellung.yml", import.meta.url), "utf8");
  expect(y).toMatch(/^on:\n  workflow_dispatch:/m);
  expect(y).not.toMatch(/^\s+(push|pull_request|schedule):/m);
  expect(y).toMatch(/if: github\.ref == 'refs\/heads\/main'/);
  expect(y).toMatch(/environment: ki-bereitstellung/);
  expect(y).toMatch(/CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_KI_API_TOKEN \}\}/);
  expect((y.match(/secrets\./g) || []).length).toBe(1);
  expect(y).not.toMatch(/echo .*TOKEN|set -x/);
  expect(y).toMatch(/permissions:\n  contents: read/);
  // Browser für die Tests werden im Ablauf selbst installiert (Lauf #1 scheiterte daran), vor den Tests
  const inst = y.indexOf("npx playwright install --with-deps chromium");
  expect(inst).toBeGreaterThan(0);
  expect(inst).toBeLessThan(y.indexOf("npx playwright test"));
  expect(y.indexOf("npx playwright test")).toBeLessThan(y.indexOf("node scripts/ki-bereitstellung.mjs"));
  // Agent-Adresse in der KI-Konfiguration nur als eigene workers.dev-Adresse
  const toml = readFileSync(new URL("../server/ki-wrangler.toml", import.meta.url), "utf8");
  expect(pruefeKonfiguration(toml, "ki-wrangler.toml").ok).toBe(true);
  expect(pruefeKonfiguration(toml.replace(/AGENT_URL = ".*"/, 'AGENT_URL = "https://boese.example.invalid"'), "ki-wrangler.toml").ok).toBe(false);
});

test("KI 1.1.1: gescheiterter Rückweg zum Agenten (Cloudflare-Fehlerseite 1042, Netzfehler) → 502, ohne Modellaufruf und ohne Anmeldesperre; Ablehnung bleibt 401", async () => {
  const messages = [{ role: "user", content: "x" }];
  const anfrage = (n) => ({ method: "POST", path: "/v1/ki/agent", body: JSON.stringify({ nonce: n.repeat(40), zweck: "bewertung", messages }), client: "2.2.2.2", now: Date.UTC(2026, 11, 14) });
  for (const fetchFn of [async () => new Response("error code: 1042", { status: 403 }), async () => { throw new Error("timeout"); }]) {
    const store = memStore(),
      ai = fakeAi();
    const r = await handleKi(anfrage("d"), { ai, store, agentUrl: AGENT, fetchFn });
    expect(r.status).toBe(502);
    expect(JSON.parse(r.body).error).toBe("agent unreachable");
    expect(ai.calls.length).toBe(0);
    expect([...store.m.keys()].some((k) => /fail|block|sperr/i.test(k))).toBe(false);
  }
  const store = memStore(),
    ai = fakeAi();
  const r = await handleKi(anfrage("e"), { ai, store, agentUrl: AGENT, fetchFn: async () => new Response(JSON.stringify({ ok: false }), { status: 403 }) });
  expect(r.status).toBe(401);
  expect(ai.calls.length).toBe(0);
});
