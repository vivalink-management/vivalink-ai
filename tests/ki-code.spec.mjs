// KI-Worker 1.3.0: Codeanalyse für den geschützten Korrekturablauf (.github/workflows/ki-korrektur.yml).
// Zugang nur mit GitHub-OIDC-Nachweis (server/oidc.mjs). Geprüft mit einem eigenen RSA-Schlüssel und einer nachgebildeten
// Schlüsselliste von GitHub – nichts wird an GitHub oder einen echten KI-Dienst gesendet.
import { test, expect } from "@playwright/test";
import { handleKi, CODE, BUDGET, KI_VERSION } from "../server/ki-core.mjs";
import { pruefeOidc, OIDC } from "../server/oidc.mjs";
import { kiCodeClient } from "../scripts/ki-reparatur.mjs";
import { readFileSync } from "node:fs";

const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const NOW = Date.parse("2026-12-16T10:00:00Z");
let schluessel, fremd, jwk;
let nr = 0;

test.beforeAll(async () => {
  const art = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
  schluessel = await crypto.subtle.generateKey(art, true, ["sign", "verify"]);
  fremd = await crypto.subtle.generateKey(art, true, ["sign", "verify"]);
  const j = await crypto.subtle.exportKey("jwk", schluessel.publicKey);
  jwk = { kty: "RSA", kid: "k1", n: j.n, e: j.e, alg: "RS256", use: "sig" };
});

function claims(over = {}) {
  const iat = Math.floor(NOW / 1000) - 10;
  return {
    iss: OIDC.iss,
    aud: "vivalink-ki",
    iat,
    nbf: iat,
    exp: iat + 300,
    jti: "lauf-" + ++nr,
    repository: "vivalink-management/vivalink-ai",
    ref: "refs/heads/main",
    workflow_ref: "vivalink-management/vivalink-ai/.github/workflows/ki-korrektur.yml@refs/heads/main",
    event_name: "workflow_dispatch",
    run_id: "123456",
    run_attempt: "1",
    ...over,
  };
}
async function jwt(c = {}, { key = null, kid = "k1", alg = "RS256" } = {}) {
  const kopf = b64u(JSON.stringify({ alg, kid, typ: "JWT" })),
    inhalt = b64u(JSON.stringify(claims(c)));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", (key || schluessel).privateKey, new TextEncoder().encode(kopf + "." + inhalt));
  return kopf + "." + inhalt + "." + b64u(sig);
}
function memStore() {
  const m = new Map();
  return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, o) => void m.set(k, JSON.stringify(o)), del: async (k) => void m.delete(k) };
}
function github() {
  const abrufe = [];
  return {
    abrufe,
    fetchFn: async (url) => {
      abrufe.push(String(url));
      if (String(url) !== OIDC.jwks) throw new Error("unerwartete Adresse " + url);
      return { ok: true, json: async () => ({ keys: [jwk] }) };
    },
  };
}
function fakeAi(antworten = []) {
  const calls = [];
  return {
    calls,
    async run(model, input) {
      calls.push({ model, input });
      const a = antworten.shift();
      if (a instanceof Error) throw a;
      return a || { response: '{"ursache":"x"}', usage: { prompt_tokens: 3000, completion_tokens: 400 } };
    },
  };
}
const nachricht = (n = 2000) => JSON.stringify({ zweck: "code", messages: [{ role: "system", content: "Regeln" }, { role: "user", content: "x".repeat(n) }] });
const cacheVon = (store) => ({ get: (k) => store.get(k), put: (k, v) => store.put(k, v) });

test("OIDC: gültiger Nachweis des Korrekturablaufs wird angenommen, Schlüsselliste wird zwischengespeichert", async () => {
  const store = memStore(),
    gh = github();
  const r = await pruefeOidc(await jwt(), { aud: "vivalink-ki", fetchFn: gh.fetchFn, cache: cacheVon(store), now: NOW });
  expect(r).toEqual({ ok: true, lauf: "123456", versuch: "1", ereignis: "workflow_dispatch" });
  const r2 = await pruefeOidc(await jwt({ event_name: "schedule" }), { aud: "vivalink-ki", fetchFn: gh.fetchFn, cache: cacheVon(store), now: NOW });
  expect(r2.ok).toBe(true);
  expect(gh.abrufe.length).toBe(1); // zweiter Nachweis ohne erneuten Abruf
  // gespeichert werden nur öffentliche Schlüsselteile
  expect(Object.keys((await store.get("oidc:jwks")).keys[0]).sort()).toEqual(["alg", "e", "kid", "kty", "n"]);
});

test("OIDC: fremde Repositorys, Zweige, Abläufe, Ereignisse, Empfänger, Schlüssel und abgelaufene Nachweise werden abgelehnt", async () => {
  const faelle = [
    [{ repository: "angreifer/vivalink-ai" }, "Repository oder Zweig"],
    [{ ref: "refs/heads/ki/korrektur-x" }, "Repository oder Zweig"],
    [{ ref: "refs/pull/5/merge" }, "Repository oder Zweig"],
    [{ workflow_ref: "vivalink-management/vivalink-ai/.github/workflows/tests.yml@refs/heads/main" }, "Ablauf"],
    [{ workflow_ref: "vivalink-management/vivalink-ai/.github/workflows/ki-korrektur.yml@refs/heads/ki/x" }, "Ablauf"],
    [{ event_name: "pull_request" }, "Ereignis"],
    [{ event_name: "pull_request_target" }, "Ereignis"],
    [{ aud: "vivalink-agent" }, "Empfänger"],
    [{ iss: "https://example.com" }, "Aussteller"],
    [{ exp: Math.floor(NOW / 1000) - 120 }, "abgelaufen oder ungültig"],
    [{ iat: Math.floor(NOW / 1000) + 600 }, "abgelaufen oder ungültig"],
    [{ exp: Math.floor(NOW / 1000) + 7200 }, "abgelaufen oder ungültig"], // zu lange gültig
    [{ jti: "" }, "Kennung"],
  ];
  for (const [c, grund] of faelle) {
    const r = await pruefeOidc(await jwt(c), { aud: "vivalink-ki", fetchFn: github().fetchFn, cache: cacheVon(memStore()), now: NOW });
    expect({ c, ...r }).toEqual({ c, ok: false, grund });
  }
  // fremder Schlüssel unter bekannter Kennung → Signatur; unbekannte Kennung → Schlüssel unbekannt
  expect((await pruefeOidc(await jwt({}, { key: fremd }), { aud: "vivalink-ki", fetchFn: github().fetchFn, cache: cacheVon(memStore()), now: NOW })).grund).toBe("Signatur");
  expect((await pruefeOidc(await jwt({}, { kid: "k9" }), { aud: "vivalink-ki", fetchFn: github().fetchFn, cache: cacheVon(memStore()), now: NOW })).grund).toBe("Schlüssel unbekannt");
  // anderes Verfahren (z. B. „none“ oder HS256) wird nie angenommen
  const t = await jwt();
  const [k, i] = t.split(".");
  const none = b64u(JSON.stringify({ alg: "none", kid: "k1" })) + "." + i + ".";
  expect((await pruefeOidc(none, { aud: "vivalink-ki", fetchFn: github().fetchFn, cache: cacheVon(memStore()), now: NOW })).ok).toBe(false);
  // verändertes Inhaltsteil bei gültiger Signatur → Signatur
  const geaendert = k + "." + b64u(JSON.stringify(claims({ repository: "vivalink-management/vivalink-ai", ref: "refs/heads/main", run_id: "999" }))) + "." + t.split(".")[2];
  expect((await pruefeOidc(geaendert, { aud: "vivalink-ki", fetchFn: github().fetchFn, cache: cacheVon(memStore()), now: NOW })).grund).toBe("Signatur");
  for (const x of ["", "abc", "a.b.c", null]) expect((await pruefeOidc(x, { aud: "vivalink-ki", fetchFn: github().fetchFn, cache: cacheVon(memStore()), now: NOW })).ok).toBe(false);
});

test("OIDC: derselbe Nachweis gilt nur einmal (Wiederholung abgelehnt)", async () => {
  const store = memStore(),
    t = await jwt();
  const o = { aud: "vivalink-ki", fetchFn: github().fetchFn, cache: cacheVon(store), now: NOW };
  expect((await pruefeOidc(t, o)).ok).toBe(true);
  expect(await pruefeOidc(t, o)).toEqual({ ok: false, grund: "bereits verwendet" });
});

test("KI /v1/ki/code: ohne Freigabe (KORREKTUR_AKTIV) 404 – auch mit gültigem Nachweis; Status meldet „aus“", async () => {
  const store = memStore(),
    ai = fakeAi(),
    gh = github();
  const r = await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: nachricht(), now: NOW }, { ai, store, fetchFn: gh.fetchFn });
  expect(r.status).toBe(404);
  expect(ai.calls.length).toBe(0);
  expect(gh.abrufe.length).toBe(0); // nicht einmal die Schlüsselliste wird abgerufen
  const st = JSON.parse((await handleKi({ method: "GET", path: "/v1/ki/status" }, { ai, store })).body);
  expect(st).toMatchObject({ version: KI_VERSION, korrektur: false });
  expect(KI_VERSION).toMatch(/^1\.(4\.0|5\.0|6\.0|7\.0)$/); // 1.6.0: Budget 7.200, ohne DeepSeek; 1.5.0: nur Tageszähler im Status
  // ausgelieferte Einstellung: seit der Freigabe vom 16.12.2026 an – weiterhin nur mit OIDC-Nachweis des Ablaufs auf main
  // (Tests oben) und nur, wenn der Ablauf durch KI_KORREKTUR=1 überhaupt startet (tests/ki-ablauf.spec.mjs)
  const toml = readFileSync(new URL("../server/ki-wrangler.toml", import.meta.url), "utf8");
  expect(toml).toMatch(/^KORREKTUR_AKTIV = "1"$/m);
  expect(toml).toMatch(/Freigabe des Gründers vom 16\.12\.2026/);
});

test("KI /v1/ki/code: mit Freigabe und gültigem Nachweis → Antwort; Teilbudget, Tagesgrenze und Gesamtbudget werden gebucht", async () => {
  const store = memStore(),
    ai = fakeAi(),
    gh = github();
  const opt = { ai, store, fetchFn: gh.fetchFn, korrekturAktiv: true };
  const r = await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: nachricht(), now: NOW }, opt);
  expect(r.status).toBe(200);
  const j = JSON.parse(r.body);
  expect(j.text).toBe('{"ursache":"x"}');
  expect(j.lauf).toBe("123456");
  expect(ai.calls[0].model).toBe("@cf/meta/llama-3.3-70b-instruct-fp8-fast"); // nur das Modell mit bekanntem Verbrauch
  expect(ai.calls[0].input.max_tokens).toBe(CODE.maxTokens);
  expect(ai.calls[0].input.tools).toBeUndefined(); // keine Werkzeuge
  const tag = "2026-12-16";
  const c = await store.get("ki:code:" + tag),
    d = await store.get("ki:tag:" + tag);
  expect(c.aufrufe).toBe(1);
  expect(c.neurons).toBe(j.usage.neurons);
  expect(d.neurons).toBe(j.usage.neurons); // zählt auch zum Tagesbudget aller KI-Nutzungen
  // Status meldet „an“
  expect(JSON.parse((await handleKi({ method: "GET", path: "/v1/ki/status" }, { ai, store, korrekturAktiv: true })).body).korrektur).toBe(true);
});

test("KI /v1/ki/code: Grenzen – Aufrufe je Tag, Teilbudget, Gesamtbudget, Größe, Rollen; falscher Nachweis zählt als Fehlversuch", async () => {
  const gh = github();
  // Aufrufe je Tag
  let store = memStore();
  let opt = { ai: fakeAi([...Array(10)].map(() => ({ response: "ok", usage: { prompt_tokens: 100, completion_tokens: 10 } }))), store, fetchFn: gh.fetchFn, korrekturAktiv: true };
  const st = [];
  for (let i = 0; i < CODE.aufrufeJeTag + 1; i++) st.push((await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: nachricht(200), now: NOW }, opt)).status);
  expect(st.slice(0, CODE.aufrufeJeTag).every((s) => s === 200)).toBe(true);
  expect(st[CODE.aufrufeJeTag]).toBe(429);
  // Teilbudget: Schätzung je großer Anfrage ~770 Neurons → spätestens beim 4. Aufruf erschöpft, auch wenn Aufrufe übrig wären
  store = memStore();
  opt = { ai: fakeAi([...Array(10)].map(() => ({ response: "ok" }))), store, fetchFn: gh.fetchFn, korrekturAktiv: true }; // ohne Verbrauchsangabe → Schätzung bleibt gebucht
  const st2 = [];
  for (let i = 0; i < 5; i++) st2.push((await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: nachricht(35000), now: NOW }, opt)).status);
  expect(st2.filter((s) => s === 200).length).toBeLessThanOrEqual(3);
  expect(st2.at(-1)).toBe(429);
  expect((await store.get("ki:code:2026-12-16")).neurons).toBeLessThanOrEqual(CODE.budget);
  // Gesamtbudget fast verbraucht (App-Chat, Agent) → kein Code-Aufruf
  store = memStore();
  await store.put("ki:tag:2026-12-16", { neurons: BUDGET - 100 });
  opt = { ai: fakeAi(), store, fetchFn: gh.fetchFn, korrekturAktiv: true };
  expect((await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: nachricht(), now: NOW }, opt)).status).toBe(429);
  expect(opt.ai.calls.length).toBe(0);
  // Größe, Zweck, Rollen
  const schlecht = [
    [JSON.stringify({ zweck: "code", messages: [{ role: "user", content: "x".repeat(CODE.maxZeichen + 10) }] }), 413],
    [JSON.stringify({ zweck: "chat", messages: [{ role: "user", content: "x" }] }), 400],
    [JSON.stringify({ zweck: "code", messages: [{ role: "tool", content: "x" }] }), 400],
    [JSON.stringify({ zweck: "code", messages: [...Array(CODE.maxNachrichten + 1)].map(() => ({ role: "user", content: "x" })) }), 400],
    ["{kaputt", 400],
  ];
  for (const [body, s] of schlecht) {
    const o = { ai: fakeAi(), store: memStore(), fetchFn: gh.fetchFn, korrekturAktiv: true };
    expect((await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body, now: NOW }, o)).status).toBe(s);
    expect(o.ai.calls.length).toBe(0);
  }
  // ohne/mit falschem Nachweis: 401, Fehlversuch gezählt, kein KI-Aufruf; Grund ohne Einzelheiten zum Schlüssel
  store = memStore();
  opt = { ai: fakeAi(), store, fetchFn: gh.fetchFn, korrekturAktiv: true };
  const r = await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt({ repository: "x/y" })), body: nachricht(), client: "1.2.3.4", now: NOW }, opt);
  expect(r.status).toBe(401);
  expect(JSON.parse(r.body).grund).toBe("Repository oder Zweig");
  expect((await handleKi({ method: "POST", path: "/v1/ki/code", auth: null, body: nachricht(), client: "1.2.3.4", now: NOW }, opt)).status).toBe(401);
  expect(opt.ai.calls.length).toBe(0);
  expect([...store.m.keys()].some((k) => k.startsWith("ki:fail:"))).toBe(true);
});

test("KI /v1/ki/code: Modell nicht verfügbar → 503 ohne Verbrauch; Fehler des Modells bucht die Schätzung", async () => {
  const gh = github();
  let store = memStore();
  let r = await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: nachricht(), now: NOW }, { ai: fakeAi([new Error("AiError: 5007: no such model")]), store, fetchFn: gh.fetchFn, korrekturAktiv: true });
  expect(r.status).toBe(503);
  expect((await store.get("ki:code:2026-12-16")).neurons).toBe(0);
  expect((await store.get("ki:tag:2026-12-16")).neurons).toBe(0);
  store = memStore();
  r = await handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: nachricht(), now: NOW }, { ai: fakeAi([new Error("AiError: 3040: capacity")]), store, fetchFn: gh.fetchFn, korrekturAktiv: true });
  expect(r.status).toBe(503);
  expect((await store.get("ki:code:2026-12-16")).neurons).toBeGreaterThan(0);
});

test("KI-Worker: nur POST /v1/ki/code ohne Origin erlaubt; Einstellung aus der Umgebung, sonst unverändert 403", () => {
  const w = readFileSync(new URL("../server/ki-worker.js", import.meta.url), "utf8");
  expect(w).toMatch(/request\.method === "POST" && url\.pathname === "\/v1\/ki\/code" && !reqOrigin/);
  expect(w).toMatch(/korrekturAktiv: env\.KORREKTUR_AKTIV === "1"/);
  expect(w).toMatch(/if \(reqOrigin !== origin && !code\) return new Response\("forbidden", \{ status: 403 \}\)/);
});

test("Korrektur-Skript: holt für jeden KI-Aufruf einen frischen Nachweis (einmal verwendbar)", async () => {
  const gesendet = [];
  let n = 0;
  const ki = kiCodeClient({
    url: "https://ki.example/v1/ki/code",
    oidc: async () => "token-" + ++n,
    fetchFn: async (url, o) => {
      gesendet.push(o.headers.authorization);
      return { ok: true, status: 200, text: async () => JSON.stringify({ text: "a", usage: { neurons: 5 } }) };
    },
  });
  await ki([{ role: "user", content: "a" }]);
  await ki([{ role: "user", content: "b" }]);
  expect(gesendet).toEqual(["Bearer token-1", "Bearer token-2"]);
  // Nachweis nicht erhältlich → kein Aufruf
  const ki2 = kiCodeClient({ url: "https://ki.example/v1/ki/code", oidc: async () => null, fetchFn: async () => { throw new Error("darf nicht aufgerufen werden"); } });
  expect((await ki2([{ role: "user", content: "a" }])).ok).toBe(false);
});
