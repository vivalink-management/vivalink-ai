// 2.66: leere und abgeschnittene Modellantworten (Auftrag §4). Anlass: Blindtest 2.61, Tag 1 (fehler-15) – beide
// Korrekturversuche lieferten 0 Zeichen bei 5.000/5.000 Ausgabe-Token: Die Denkphase von gpt-oss hat die gesamte
// Ausgabegrenze verbraucht; der zweite Versuch lief unter fast gleichen Bedingungen und scheiterte genauso.
// Geprüft wird mit Attrappen (kein echter KI-Aufruf): keine identische Wiederholung, Bedingungswechsel (kürzerer Kontext,
// geringer Denkaufwand), Abbruch nach zweimal leer, optionales Ersatzmodell, KI-Worker 1.7.0 mit Rückfall.
import { test, expect } from "@playwright/test";
import { leerAntwort, anfrageFingerabdruck, ausschnitteKuerzen, vorschlagen, kiCodeClient, GRENZEN } from "../scripts/ki-reparatur.mjs";
import { handleKi, CODE_MODELLE, antwortLesen, KI_VERSION } from "../server/ki-core.mjs";
import { OIDC } from "../server/oidc.mjs";

const root = process.cwd();
// künstliche Störung mit bekannter Fehlerkennung (wie in den übrigen Kreislauftests) – keine Übung, keine Lösung
const ST = { id: "leer266", fehlerkennung: "err:sync.merge", komponente: "Synchronisierung" };
const leer = (aus = 5000) => ({ ok: true, text: "", abbruch: "laenge", tokenEin: 6000, tokenAus: aus, maxToken: 5000, neurons: 500 });

test("leerAntwort erkennt nur leer + ausgeschöpfte Grenze; Fingerabdruck hängt an Inhalt und Bedingungen", () => {
  expect(leerAntwort(leer())).toBe(true);
  expect(leerAntwort({ ok: true, text: "", abbruch: "unbekannt", tokenAus: 4999, maxToken: 5000 })).toBe(true);
  expect(leerAntwort({ ok: true, text: "x", abbruch: "laenge" })).toBe(false);
  expect(leerAntwort({ ok: true, text: "", abbruch: "stop", tokenAus: 10, maxToken: 5000 })).toBe(false);
  const n = [{ role: "user", content: "a" }];
  expect(anfrageFingerabdruck(n, {})).toBe(anfrageFingerabdruck(n, {}));
  expect(anfrageFingerabdruck(n, {})).not.toBe(anfrageFingerabdruck(n, { aufwand: "niedrig" }));
  expect(anfrageFingerabdruck(n, { aufwand: "niedrig" })).not.toBe(anfrageFingerabdruck(n, { aufwand: "niedrig", modell: "m" }));
  const k = ausschnitteKuerzen({ teile: [{ datei: "js/a.js", text: "x".repeat(4000) }, { datei: "js/b.js", text: "y".repeat(4000) }, { datei: "js/c.js", text: "z".repeat(1000) }] }, "js/b.js", 6000);
  expect(k.teile.map((t) => t.datei)).toEqual(["js/b.js", "js/c.js"]);
});

test("nach einer leeren Antwort: zweiter Versuch mit kürzerem Kontext und geringem Denkaufwand; zweimal leer → Abbruch", async () => {
  const anfragen = [];
  const ki = async (m, opt) => (anfragen.push({ zeichen: m.reduce((n, x) => n + x.content.length, 0), opt, text: m.map((x) => x.content).join("\n") }), leer());
  const Z = await vorschlagen({ root, stoerung: ST, test: async () => ({ ok: true }), ki, verfahren: "bloecke" });
  expect(anfragen.length).toBe(2); // der dritte erlaubte Aufruf wird nicht verschwendet
  expect(anfragen[0].opt).toEqual({});
  expect(anfragen[1].opt).toEqual({ aufwand: "niedrig" });
  expect(anfragen[1].zeichen).toBeLessThan(anfragen[0].zeichen);
  expect(anfragen[1].text).toContain("vom Nachdenken verbraucht");
  expect(anfragen[1].text).not.toContain("Allgemeine Erfahrungen aus früheren Korrekturläufen");
  expect(Z.versuche.map((v) => v.kategorie)).toEqual(["denkbudget", "denkbudget"]);
  expect(Z.versuche[1].grund).toMatch(/kein Ersatzmodell/);
  expect(Z.versuche.every((v) => v.ursacheArt === "modell")).toBe(true);
});

test("mit freigegebenem Ersatzmodell: dritter Versuch mit anderem Modell statt Abbruch", async () => {
  const opts = [];
  const ki = async (m, opt) => (opts.push(opt), leer());
  await vorschlagen({ root, stoerung: ST, test: async () => ({ ok: true }), ki, verfahren: "bloecke", ersatzModell: "@cf/qwen/qwen2.5-coder-32b-instruct" });
  expect(opts.length).toBe(3);
  expect(opts[2]).toEqual({ aufwand: "niedrig", modell: "@cf/qwen/qwen2.5-coder-32b-instruct" });
});

test("identische Anfrage nach leerer Antwort wird nicht erneut gesendet (Zustand über Schritte hinweg)", async () => {
  const gesendet = [];
  const ki = async (m, opt) => (gesendet.push(anfrageFingerabdruck(m, opt)), leer());
  const Z = await vorschlagen({ root, stoerung: ST, test: async () => ({ ok: true }), ki, verfahren: "bloecke" });
  expect(gesendet.length).toBe(2);
  expect(gesendet[0]).not.toBe(gesendet[1]); // geänderte Bedingungen = andere Anfrage
  expect(Z.leereAnfragen).toEqual(gesendet);
  // künstlich: Zustand wie vor dem zweiten (knappen) Versuch, aber dessen leere Antwort ist schon bekannt
  const Z2 = { ...Z, ende: null, knapp: 1, versuche: Z.versuche.slice(0, 1), kiAufrufe: 2 };
  const nochmal = [];
  const R = await vorschlagen({ root, zustand: Z2, test: async () => ({ ok: true }), ki: async (m, o) => (nochmal.push(anfrageFingerabdruck(m, o)), leer()) });
  expect(nochmal).toEqual([]);
  expect(R.versuche[R.versuche.length - 1].kategorie).toBe("wiederholung_anfrage");
});

test("Werkzeug sendet „aufwand“ nur auf Wunsch; ältere Antworten ohne Zusatzfelder bleiben lesbar", async () => {
  const bodies = [];
  const fetchFn = async (u, o) => (bodies.push(JSON.parse(o.body)), { ok: true, status: 200, text: async () => JSON.stringify({ text: "", abbruch: "laenge", usage: { neurons: 1, ausgabe: 5000, grenze: 5000, denken: 4990 }, aufwand: "niedrig" }) });
  const c = kiCodeClient({ url: "https://ki/v1/ki/code", oidc: async () => "t", fetchFn });
  const r1 = await c([{ role: "user", content: "x" }]);
  const r2 = await c([{ role: "user", content: "x" }], { aufwand: "niedrig" });
  expect(bodies[0].aufwand).toBeUndefined();
  expect(bodies[1].aufwand).toBe("niedrig");
  expect(r2.denken).toBe(4990);
  expect(r2.aufwand).toBe("niedrig");
  expect(r1.ok).toBe(true);
});

test("KI-Worker 1.7.0: Denkaufwand nur für gpt-oss, Rückfall ohne Parameter bei Eingabefehler, Denk-Token aus usage", async () => {
  expect(KI_VERSION).toBe("1.7.0");
  expect(CODE_MODELLE["@cf/openai/gpt-oss-120b"].aufwandNiedrig).toEqual({ reasoning: { effort: "low" } });
  expect(Object.entries(CODE_MODELLE).filter(([, m]) => m.aufwandNiedrig).map(([k]) => k)).toEqual(["@cf/openai/gpt-oss-120b"]);
  expect(antwortLesen({ choices: [{ message: { content: "" }, finish_reason: "length" }], usage: { prompt_tokens: 6000, completion_tokens: 5000, completion_tokens_details: { reasoning_tokens: 5000 } } }, 5000).denken).toBe(5000);
});

/* ---------- KI-Worker 1.7.0 über die echte Schnittstelle (mit Attrappen für Modell und Speicher) ---------- */
const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const NOW = Date.parse("2026-12-31T10:00:00Z");
let schluessel, jwk;
let nr = 0;
test.beforeAll(async () => {
  schluessel = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const j = await crypto.subtle.exportKey("jwk", schluessel.publicKey);
  jwk = { kty: "RSA", kid: "k1", n: j.n, e: j.e, alg: "RS256", use: "sig" };
});
async function jwt() {
  const iat = Math.floor(NOW / 1000) - 10;
  const c = { iss: OIDC.iss, aud: "vivalink-ki", iat, nbf: iat, exp: iat + 300, jti: "lauf266-" + ++nr, repository: "vivalink-management/vivalink-ai", ref: "refs/heads/main", workflow_ref: "vivalink-management/vivalink-ai/.github/workflows/ki-korrektur.yml@refs/heads/main", event_name: "workflow_dispatch", run_id: "1", run_attempt: "1" };
  const k = b64u(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" })),
    i = b64u(JSON.stringify(c));
  return k + "." + i + "." + b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", schluessel.privateKey, new TextEncoder().encode(k + "." + i)));
}
function memStore() {
  const m = new Map();
  return { get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), put: async (k, o) => void m.set(k, JSON.stringify(o)), del: async (k) => void m.delete(k) };
}
const jwks = async (url) => {
  if (String(url) !== OIDC.jwks) throw new Error("unerwartet " + url);
  return { ok: true, json: async () => ({ keys: [jwk] }) };
};
const rufe = async (body, opt) => handleKi({ method: "POST", path: "/v1/ki/code", auth: "Bearer " + (await jwt()), body: JSON.stringify(body), now: NOW }, { fetchFn: jwks, korrekturAktiv: true, ...opt });
const MSG = [{ role: "system", content: "Regeln" }, { role: "user", content: "x".repeat(2000) }];
const OK = { choices: [{ message: { content: "URSACHE: x" }, finish_reason: "stop" }], usage: { prompt_tokens: 600, completion_tokens: 300, completion_tokens_details: { reasoning_tokens: 120 } } };

test("KI-Worker 1.7.0 (Schnittstelle): Denkaufwand nur auf Anfrage und nur für gpt-oss; Rückfall bei Eingabefehler; sonst unverändert", async () => {
  // ohne „aufwand“: Aufruf wie bisher (kein reasoning-Parameter)
  let calls = [];
  let ai = { run: async (m, inp) => (calls.push(inp), OK) };
  let r = JSON.parse((await rufe({ zweck: "code", messages: MSG, modell: "@cf/openai/gpt-oss-120b" }, { ai, store: memStore() })).body);
  expect(calls[0].reasoning).toBeUndefined();
  expect(r.aufwand).toBeUndefined();
  expect(r.usage.denken).toBe(120);
  // mit „aufwand: niedrig“ → reasoning.effort low
  calls = [];
  r = JSON.parse((await rufe({ zweck: "code", messages: MSG, modell: "@cf/openai/gpt-oss-120b", aufwand: "niedrig" }, { ai, store: memStore() })).body);
  expect(calls[0].reasoning).toEqual({ effort: "low" });
  expect(r.aufwand).toBe("niedrig");
  // Modell lehnt den Parameter ab → derselbe Aufruf einmal ohne ihn, Kennzeichnung „nicht_unterstuetzt“
  calls = [];
  ai = { run: async (m, inp) => (calls.push(inp), inp.reasoning ? Promise.reject(new Error("AiError: 5006: Input validation error")) : OK) };
  const res = await rufe({ zweck: "code", messages: MSG, modell: "@cf/openai/gpt-oss-120b", aufwand: "niedrig" }, { ai, store: memStore() });
  expect(res.status).toBe(200);
  expect(calls.length).toBe(2);
  expect(JSON.parse(res.body).aufwand).toBe("nicht_unterstuetzt");
  // anderes Modell: kein Parameter, Kennzeichnung „nicht_unterstuetzt“, genau ein Aufruf
  calls = [];
  ai = { run: async (m, inp) => (calls.push(inp), { response: "URSACHE: y", usage: { prompt_tokens: 600, completion_tokens: 50 } }) };
  r = JSON.parse((await rufe({ zweck: "code", messages: MSG, modell: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", aufwand: "niedrig" }, { ai, store: memStore() })).body);
  expect(calls.length).toBe(1);
  expect(calls[0].reasoning).toBeUndefined();
  expect(r.aufwand).toBe("nicht_unterstuetzt");
  // anderer Fehler (z. B. Modell nicht verfügbar) → kein stiller Rückfall
  calls = [];
  ai = { run: async (m, inp) => (calls.push(inp), Promise.reject(new Error("AiError: 5028: capacity"))) };
  const fe = await rufe({ zweck: "code", messages: MSG, modell: "@cf/openai/gpt-oss-120b", aufwand: "niedrig" }, { ai, store: memStore() });
  expect(fe.status).toBe(503);
  expect(calls.length).toBe(1);
});

/* ---------- Formatprobe „umfang-1“ (Kontextprobe, ab 2.66) ---------- */
import { AUFGABEN, probeAnfrage, probeBewerten, probePlan, probeAusfuehren, probeText } from "../scripts/ki-formatprobe.mjs";
import { ENDE_ZEILE } from "../scripts/ki-antwort.mjs";

test("Formatprobe umfang-1: große erfundene Datei, gleicher Fehler wie logik-1, Bewertung und Denkaufwand je Planeintrag", async () => {
  const A = AUFGABEN["umfang-1"];
  const anfrage = probeAnfrage("umfang-1", "bloecke");
  const zeichen = anfrage.reduce((n, m) => n + m.content.length, 0);
  expect(zeichen).toBeGreaterThan(18000); // Größenordnung fehler-15 (≈ 22.000 Zeichen)
  expect(anfrage[1].content).not.toMatch(/i = 0|for \(const|reduce/); // keine Lösung in der Anfrage
  const blk = (neu) => ["URSACHE: Schleife beginnt bei 1", "WAHRSCHEINLICHKEIT: 0.9", "<<<<<<< ERSETZEN " + A.datei, "  for (let i = 1; i < liste.length; i++) s += liste[i];", "=======", neu, ">>>>>>> ENDE", ENDE_ZEILE].join("\n");
  expect(probeBewerten("umfang-1", blk("  for (let i = 0; i < liste.length; i++) s += liste[i];")).inhalt).toBe("richtig");
  expect(probeBewerten("umfang-1", blk("  for (let i = 1; i <= liste.length; i++) s += liste[i];")).inhalt).toBe("falsch");
  // die Zeile „let s = 0;“ ist eindeutig, Hilfsfunktionen enthalten sie nicht
  expect(A.inhalt.split("let s = 0;").length).toBe(2);
  // Plan: „:niedrig“ nur bei bekanntem Modell; höchstens 3 Einträge
  const P = probePlan("@cf/openai/gpt-oss-120b,@cf/openai/gpt-oss-120b:niedrig,@cf/fremd/x:niedrig,@cf/google/gemma-4-26b-a4b-it", "bloecke");
  expect(P).toEqual([{ modell: "@cf/openai/gpt-oss-120b", verfahren: "bloecke" }, { modell: "@cf/openai/gpt-oss-120b", verfahren: "bloecke", aufwand: "niedrig" }, { modell: "@cf/google/gemma-4-26b-a4b-it", verfahren: "bloecke" }]);
  const opts = [];
  const R = await probeAusfuehren({ aufgabe: "umfang-1", plan: P, ki: async (m, mod, opt) => (opts.push(opt), opt.aufwand ? { ok: true, text: blk("  for (const x of liste) s += x;"), abbruch: "stop", tokenAus: 900, maxToken: 5000, denken: 400, aufwand: "niedrig" } : { ok: true, text: "", abbruch: "laenge", tokenAus: 5000, maxToken: 5000, denken: 5000 }) });
  expect(opts).toEqual([{}, { aufwand: "niedrig" }, {}]);
  expect(R.ergebnisse.map((r) => [r.leer, r.inhalt])).toEqual([[true, "keine"], [false, "richtig"], [true, "keine"]]);
  const t = probeText(R);
  expect(t).toContain("5000/5000 (5000) · leer");
  expect(t).toContain("Denkaufwand niedrig");
});
