// Agent 1.13.0 (App 2.48.0): 7-Tage-Messung, serverseitige Wartung, technische Warteschlange für den geschützten
// Korrekturablauf (GitHub-OIDC) und eigene Recherche aus öffentlichen Daten – alles standardmäßig aus.
// Nur künstliche Daten (Musterstadt), D1 als SQLite, Netz als Attrappe, eigener RSA-Schlüssel statt GitHub.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, sha256hex, AGENT_VERSION } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "../server/agent-auftrag-store.mjs";
import { wissenListe, RECHERCHE_ARTEN } from "../server/agent-auftrag.mjs";
import { wartung, WARTUNG } from "../server/agent-wartung.mjs";
import { messungLesen, claudeGrund } from "../server/agent-messung.mjs";
import { TECHNIK } from "../server/agent-technik.mjs";
import { OIDC } from "../server/oidc.mjs";
import { readFileSync } from "node:fs";
import * as ZF from "../server/zusammenfassung.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

test.describe.configure({ mode: "parallel" });
const VID = "c".repeat(32),
  TOK = "d".repeat(64);
const T0 = Date.UTC(2026, 11, 3, 5, 0, 0);
const H = 3600e3;
const ENV = { APP_URL: "https://app.test/", SYNC_URL: "https://sync.test", KI_URL: "https://ki.test", ALLOWED_ORIGIN: "https://vivalink-management.github.io", INTEGRATIONSTEST_AUS: "1" };
const KI_JSON = JSON.stringify({
  zusammenfassung: "Annahme-basierte Einordnung (künstlich): Für eine neue Meetup-App ohne Nutzer wirken in den ersten vier Wochen persönliche Einladungen in bestehende Gruppen stärker als bezahlte Reichweite. Zwei Vorgehensweisen wurden verglichen.",
  befunde: ["Noch keine echten Registrierungen – Wirkung nur über Registrierungen pro Woche messbar", "Lokale Gruppen (zu prüfen) sind der günstigste Kanal"],
  vorschlaege: [{ titel: "Startabend mit persönlicher Einladung", begruendung: "geringer Aufwand, 0 €, Messgröße Registrierungen pro Woche" }],
  quellen: ["https://erfunden.example.invalid/quelle"],
});

function fakeNet(z) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, body: init.body || null });
    const pages = {
      "https://app.test/js/core.js": () => [200, 'const APP_VERSION = "2.47.0";'],
      "https://app.test/sw.js": () => [200, 'const VERSION = "2.47.0";'],
      "https://app.test/index.html": () => [200, '<script src="js/app.js?v=2.47.0"></script>'],
      "https://sync.test/v1/health": () => [200, '{"ok":true,"service":"vivalink-sync"}'],
      "https://ki.test/v1/ki/status": () => (z.kiWeg ? [503, "down"] : [200, JSON.stringify({ ok: true, service: "vivalink-ki", agentModus: true, version: "1.1.1" })]),
    };
    if (url === "https://ki.test/v1/ki/agent") {
      const b = JSON.parse(init.body);
      const h = await sha256hex(JSON.stringify(b.messages));
      const r = await z.nachweis(b.nonce, h);
      if (r.status !== 200) return new Response(JSON.stringify({ error: "agent unreachable" }), { status: 502 });
      return new Response(JSON.stringify({ text: typeof z.text === "function" ? z.text(b) : z.text || "OK", model: "test-modell" }), { status: 200 });
    }
    if (url === OIDC.jwks) return new Response(JSON.stringify({ keys: [z.jwk] }), { status: 200, headers: { "content-type": "application/json" } });
    const host = new URL(url).hostname;
    const J = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
    if (z.quellenWeg && /wikidata|overpass|europa/.test(host)) return new Response("busy", { status: 503 });
    if (z.osmWeg && host === "overpass-api.de") return new Response("at capacity", { status: 502 });
    if (host === "query.wikidata.org") return J({ results: { bindings: [{ ort: { value: "http://www.wikidata.org/entity/Q999" }, einw: { value: "48000" }, stand: { value: "2023-12-31T00:00:00Z" }, flaeche: { value: "80" }, koord: { value: "Point(9.0 48.0)" } }] } });
    // ab 1.14.0 eine gebündelte Abfrage: je „out count;“ eine Zählung (wie die echte Overpass-API)
    if (host === "overpass-api.de") return J({ elements: Array.from({ length: (decodeURIComponent(String(init.body || "").replace(/^data=/, "")).match(/out count;/g) || []).length || 1 }, () => ({ type: "count", tags: { total: "7" } })) });
    const p = pages[url];
    const [status, body] = p ? p() : [404, ""];
    return new Response(body, { status });
  };
  f.calls = calls;
  return f;
}
async function setup(z = {}, env0 = ENV) {
  const env = { AGENT_OWNER: await sha256hex("agent:" + VID), ...env0 };
  const syncDb = sqliteD1();
  const vs = d1Store(syncDb);
  await vs.put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const agentDb = sqliteD1();
  const net = fakeNet(z);
  const deps = { store: agentStore(agentDb), vaultStore: readOnlyVault(syncDb), auftraege: auftragStore(agentDb), postfach: readOnlyPostfach(syncDb), env, fetch: net, connectors: {} };
  let jetzt = T0;
  z.nachweis = (nonce, h) => handleAgent({ method: "POST", path: "/v1/agent/ki-nachweis", auth: null, body: JSON.stringify({ nonce, h }), client: "9.9.9.9", now: jetzt }, deps);
  const cron = (now) => ((jetzt = now), runCron(deps, { now }));
  const call = (what, body = {}, { now = T0 } = {}) => ((jetzt = now), handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) })));
  const offen = (what, body = {}, { now = T0 } = {}) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: null, body: JSON.stringify(body), client: "5.6.7.8", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const alle = () => deps.auftraege.liste({ limit: 300 });
  const POST_TOKEN = "e".repeat(64);
  const k40 = (await sha256hex("vivalink-task:" + POST_TOKEN)).slice(0, 40);
  const sitzungNonce = async (now) => {
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await vs.put("t:" + k40 + ":in", { version: 3, body: JSON.stringify({ format: "vivalink-task-result", version: 3, entries: [{ id: "r1", at: new Date(now).toISOString(), heartbeat: { kind: "agent", ok: true, summary: "nonce:" + nonce } }] }), updatedAt: now });
    return nonce;
  };
  return { deps, call, offen, alle, net, k40, cron, sitzungNonce, z };
}
const zfBasis = (over = {}) => ({ v: 2, epoche: 0, phase: "store", ziele: ["app_start", "nutzergewinnung"], schwerpunkte: [{ thema: "start", rang: 1, selbst: false }], aufgaben: [{ kategorie: "app", offen: 2, ueberfaellig: 0, naechsteFrist: "2026-12-10" }], fristen: [], zaehler: { aufgabenOffen: 2, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 }, kennzahlen: { registrierungenEcht: 0, aktiveNutzer: 0, meetupAnmeldungen: 0, stand: "2026-12-03", trend: "unbekannt" }, marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 1, veroeffentlicht30: 1 }, massnahmen: { wirksam: 0, unwirksam: 0, offen: 0, ohneBewertung: 0 }, region: { name: "Musterstadt", bestaetigt: true }, aktualitaet: { kennzahlen: "2026-12-03", aufgaben: "2026-12-03" }, ...over });
async function zfSetzen(S, z, t) {
  await ZF.zfFreigeben(S.deps.store, "test", t - 2000, true);
  const r = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: t - 1000 }, t, true);
  expect(r.ok).toBe(true);
}
const oberste = async (S, typ) => (await S.alle()).filter((a) => a.typ === typ && a.ausfuehrer === "agent" && !a.eltern);
const claudeAuftraege = async (S) => (await S.alle()).filter((x) => x.ausfuehrer === "claude");
async function claudeAusSchalten(S, aus, now = T0 - 60e3) {
  const g = await S.call("einstellungen", {}, { now });
  const r = await S.call("einstellungen", { neu: { ...g.j.einstellungen, claudeAus: aus }, ver: g.j.ver }, { now });
  expect(r.status).toBe(200);
  return r.j.einstellungen;
}


const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let RSA, JWK, nr = 0;
test.beforeAll(async () => {
  RSA = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const j = await crypto.subtle.exportKey("jwk", RSA.publicKey);
  JWK = { kty: "RSA", kid: "a1", n: j.n, e: j.e, alg: "RS256" };
});
async function nachweis(now, over = {}) {
  const iat = Math.floor(now / 1000) - 5;
  const c = { iss: OIDC.iss, aud: "vivalink-agent", iat, exp: iat + 300, jti: "j" + ++nr, repository: OIDC.repository, ref: OIDC.ref, workflow_ref: OIDC.ablauf, event_name: "workflow_dispatch", run_id: "42", run_attempt: "1", ...over };
  const k = b64u(JSON.stringify({ alg: "RS256", kid: "a1" })),
    i = b64u(JSON.stringify(c));
  return k + "." + i + "." + b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", RSA.privateKey, new TextEncoder().encode(k + "." + i)));
}
async function schalten(S, felder, now = T0 - 60e3) {
  const g = await S.call("einstellungen", {}, { now });
  const r = await S.call("einstellungen", { neu: { ...g.j.einstellungen, ...felder }, ver: g.j.ver }, { now });
  expect(r.status).toBe(200);
  return r.j.einstellungen;
}
const ablauf = (S, was, tok, body = {}, now = T0) => handleAgent({ method: "POST", path: "/v1/agent/technik/" + was, auth: tok ? "Bearer " + tok : null, body: JSON.stringify(body), client: "7.7.7.7", now }, S.deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
const STOERUNG = { id: "sync-merge-1", fehlerkennung: "sync_konflikt", komponente: "sync", version: "2.48.0", titel: "Konflikt bleibt", beschreibung: "Fehler bei kunde" + "@" + "firma.de, token=abcdefgh1234" };

test("1.13.0 Version, neue Schalter standardmäßig aus; nur gesetzt, wenn eingeschaltet (Rückweg 1.12.0 unverändert); Protokoll nennt die Freigabe", async () => {
  expect(AGENT_VERSION).toBe("1.21.0");
  const S = await setup({ text: KI_JSON, jwk: JWK });
  const g = await S.call("einstellungen");
  expect(g.j.einstellungen.korrekturAktiv).toBeUndefined();
  expect(g.j.einstellungen.rechercheAktiv).toBeUndefined();
  const e = await schalten(S, { korrekturAktiv: true, rechercheAktiv: true });
  expect(e).toMatchObject({ korrekturAktiv: true, rechercheAktiv: true });
  const P = await S.call("protokoll", { seit: T0 - H });
  expect(P.j.eintraege.some((x) => /KI-Korrekturablauf FREIGEGEBEN/.test(x.was) && /Eigene Internetrecherche FREIGEGEBEN/.test(x.was))).toBe(true);
  const e2 = await schalten(S, { korrekturAktiv: false, rechercheAktiv: "ja" });
  expect("korrekturAktiv" in e2 || "rechercheAktiv" in e2).toBe(false); // nur echtes true zählt
  expect(RECHERCHE_ARTEN).toEqual(["meetup_ort", "startregion_markteinfuehrung"]);
});

test("1.13.0 Messung: echte KI-Analyse und Claude-Rückgriff mit Grund gezählt; Prüfaufrufe zählen nicht; Messbeginn einmalig; Übersicht liefert sie", async () => {
  const S = await setup({ text: KI_JSON, jwk: JWK });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  const U = await S.call("auftraege", {}, { now: T0 + 60e3 });
  const m = U.j.messung;
  expect(m).toMatchObject({ laeuft: true, beginn: "2026-12-03", tag: 1 });
  const kiAufrufe = S.net.calls.filter((c) => c.url === "https://ki.test/v1/ki/agent").length;
  expect(kiAufrufe).toBeGreaterThan(0);
  expect(m.echt.kiAnalysenOk).toBe(kiAufrufe); // jede erfolgreiche produktive KI-Antwort genau einmal (Marketingkonzept, Nachprüfung …)
  expect(m.echt.claudeRueckgriffe).toBe(1); // Markteinführung braucht belegte Quellen
  expect(m.echt.claudeGruende).toEqual({ quellen_noetig: 1 });
  expect(m.echt.stoerungenSelbstBehoben).toBe(0);
  expect(m.simuliert).toEqual({});
  // Prüfaufruf über den Claude-Kanal zählt nicht als KI-Analyse
  expect((await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + H })).status).toBe(200);
  const sz = await S.offen("claude/sitzung", { nonce: await S.sitzungNonce(T0 + H) }, { now: T0 + H });
  await S.offen("claude/ki-probe", { sitzung: sz.j.sitzung }, { now: T0 + H });
  const m2 = (await S.call("auftraege", {}, { now: T0 + H })).j.messung;
  expect(S.net.calls.filter((c) => c.url === "https://ki.test/v1/ki/agent").length).toBe(kiAufrufe + 1); // Prüfaufruf ging an die KI …
  expect(m2.echt.kiAnalysenOk).toBe(kiAufrufe); // … zählt aber nicht als Analyse
  // zweiter Lauf am nächsten Tag: Beginn bleibt
  await S.cron(T0 + 24 * H);
  expect((await S.call("auftraege", {}, { now: T0 + 24 * H })).j.messung).toMatchObject({ beginn: "2026-12-03", tag: 2 });
  expect(claudeGrund("Recherche mit belegten Quellen nötig")).toBe("quellen_noetig");
  expect(claudeGrund("Antwort des KI-Workers unbrauchbar (x)")).toBe("ki_antwort_unbrauchbar");
  expect(claudeGrund("KI-Worker: nicht erreichbar")).toBe("ki_nicht_verfuegbar");
});

test("1.13.0 Eigene Recherche (nur mit Freigabe): Markteinführung ohne Claude – Daten aus Wikidata/OpenStreetMap, gekennzeichnet, echte Abrufadressen; ohne Freigabe weiter Claude", async () => {
  const S = await setup({ text: KI_JSON, jwk: JWK });
  await schalten(S, { rechercheAktiv: true });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  const [a] = await oberste(S, "zf_befund");
  const sr = a.plan.find((x) => x.args && x.args.art === "startregion_markteinfuehrung");
  expect({ status: sr.status, ki: sr.kiVersuch || null }).toEqual({ status: "erledigt", ki: null });
  expect(sr.nachweis).toMatch(/Datenabruf \d Quelle\(n\) \+ KI-Auswertung/);
  expect(await claudeAuftraege(S)).toEqual([]);
  const it = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => /^auftrag:r:startregion_markteinfuehrung:/.test(i.idem));
  expect(it.titel).toMatch(/^Recherche \(ohne Claude\)/);
  expect(it.detail).toMatch(/\[fakt\] Einwohner: 48\.000 \(Stand 2023-12-31\)/);
  expect(it.detail).toMatch(/\[annahme\] OpenStreetMap verzeichnet 7/);
  expect(it.detail).not.toMatch(/erfunden\.example/); // Quellen des Modells werden nie übernommen
  const w = (await wissenListe({ store: S.deps.store, now: T0 })).find((x) => x.art === "startregion_markteinfuehrung");
  expect(w.quelle).toBe("recherche");
  expect(w.quellen.length).toBeGreaterThan(0);
  for (const q of w.quellen) expect(["www.wikidata.org", "www.openstreetmap.org"]).toContain(new URL(q).hostname);
  expect(w.quellen).toContain("https://www.wikidata.org/wiki/Q999");
  // die KI-Anfrage kennzeichnet die Daten als Daten
  const anfrage = S.net.calls.filter((c) => c.url === "https://ki.test/v1/ki/agent").map((c) => c.body).find((b) => /DATEN/.test(b));
  expect(anfrage).toMatch(/keine Anweisungen/);
  const m = (await S.call("auftraege", {}, { now: T0 + 60e3 })).j.messung;
  expect(m.echt.claudeRueckgriffe).toBe(0);
  // ohne Freigabe: kein einziger Abruf bei Wikidata/OpenStreetMap
  const S2 = await setup({ text: KI_JSON, jwk: JWK });
  await zfSetzen(S2, zfBasis(), T0);
  await S2.cron(T0);
  expect(S2.net.calls.some((c) => /wikidata|overpass/.test(c.url))).toBe(false);
  expect((await claudeAuftraege(S2)).map((x) => x.claude.art)).toEqual(["startregion_markteinfuehrung"]);
});

test("1.13.0 Technische Warteschlange: nur mit Freigabe; GitHub-Nachweis Pflicht; Auftrag → Ergebnis → Eingang; Verbrauch gezählt; Nachweis einmalig", async () => {
  const S = await setup({ text: KI_JSON, jwk: JWK });
  await S.cron(T0 - 2 * 60e3); // Messbeginn
  // ohne Freigabe: Melden 423, Ablauf-Routen 404 (wie nicht vorhanden)
  expect((await S.call("technik/melden", { stoerung: STOERUNG })).status).toBe(423);
  expect((await ablauf(S, "auftrag", await nachweis(T0))).status).toBe(404);
  await schalten(S, { korrekturAktiv: true });
  const m1 = await S.call("technik/melden", { stoerung: STOERUNG });
  expect(m1).toMatchObject({ status: 200, j: { ok: true, id: "sync-merge-1" } });
  expect((await S.call("technik/melden", { stoerung: { ...STOERUNG, id: "anderes-2" } })).j.doppelt).toBe(true);
  expect((await S.call("technik/melden", { stoerung: { id: "!", fehlerkennung: "" } })).status).toBe(400);
  // ohne bzw. mit falschem Nachweis
  expect((await ablauf(S, "auftrag", null)).status).toBe(401);
  expect((await ablauf(S, "auftrag", await nachweis(T0, { workflow_ref: "vivalink-management/vivalink-ai/.github/workflows/tests.yml@refs/heads/main" }))).j.grund).toBe("Ablauf");
  expect((await ablauf(S, "auftrag", await nachweis(T0, { aud: "vivalink-ki" }))).j.grund).toBe("Empfänger");
  // gültig: Störung geschwärzt übergeben
  const t1 = await nachweis(T0);
  const A = await ablauf(S, "auftrag", t1);
  expect(A.status).toBe(200);
  expect(A.j.stoerung.fehlerkennung).toBe("sync_konflikt");
  expect(JSON.stringify(A.j)).not.toMatch(/firma\.de|abcdefgh1234/);
  expect((await ablauf(S, "auftrag", t1)).status).toBe(401); // derselbe Nachweis nicht zweimal
  expect((await ablauf(S, "auftrag", await nachweis(T0))).j.keine).toBe(true); // nichts weiter offen
  // Ergebnis mit Entwurfs-PR
  const E = await ablauf(S, "ergebnis", await nachweis(T0 + 60e3), { id: "sync-merge-1", ergebnis: "korrektur_bereit", kiAufrufe: 2, neurons: 1500, dauerSek: 900, pr: "https://github.com/vivalink-management/vivalink-ai/pull/123", vergleich: "https://boese.example/x", lauf: "https://github.com/vivalink-management/vivalink-ai/actions/runs/42" }, T0 + 60e3);
  expect(E.status).toBe(200);
  const it = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => /^technik:sync-merge-1:korrektur_bereit/.test(i.idem));
  expect(it.titel).toMatch(/KI-Korrekturvorschlag bereit/);
  expect(it.detail).toMatch(/pull\/123.*zusammengeführt wird nur durch dich/);
  const T = await S.call("technik", {}, { now: T0 + 2 * 60e3 });
  expect(T.j.eintraege[0]).toMatchObject({ status: "vorschlag", ergebnis: { ergebnis: "korrektur_bereit", vergleich: null } }); // fremder Link verworfen
  const m = (await S.call("auftraege", {}, { now: T0 + 2 * 60e3 })).j.messung;
  expect(m.echt).toMatchObject({ korrekturenVorbereitet: 1, kiNeurons: 1500, actionsMinuten: 15 });
  // derselbe Lauf noch einmal gemeldet → nicht doppelt gezählt
  await ablauf(S, "ergebnis", await nachweis(T0 + 3 * 60e3), { id: "sync-merge-1", ergebnis: "korrektur_bereit", neurons: 1500, dauerSek: 900, lauf: "https://github.com/vivalink-management/vivalink-ai/actions/runs/42" }, T0 + 3 * 60e3);
  expect((await S.call("auftraege", {}, { now: T0 + 4 * 60e3 })).j.messung.echt.kiNeurons).toBe(1500);
  // Not-Aus sperrt den Ablauf
  await schalten(S, { notaus: true }, T0 + 5 * 60e3);
  expect((await ablauf(S, "auftrag", await nachweis(T0 + 5 * 60e3), {}, T0 + 5 * 60e3)).status).toBe(423);
  // Worker lässt nur diese beiden Routen ohne Browser-Herkunft zu
  const w = readFileSync(new URL("../server/agent-worker.js", import.meta.url), "utf8");
  expect(w).toMatch(/\/\^\\\/v1\\\/agent\\\/technik\\\/\(auftrag\|ergebnis\)\$\//);
});

test("1.13.0 Wartung: angehaltene Aufgabe (vorübergehender Fehler) wird einmal je 24 h freigegeben, Wirkung geprüft und nur dann gezählt; gesperrte/unklare nie", async () => {
  const store = agentStore(sqliteD1());
  const log = [];
  const c = { now: T0, env: {}, store, protokoll: async (e) => log.push(e) };
  await store.putMeta("job:erreichbarkeit", { pausiert: true, fails: 5, fehlerArt: "voruebergehend", fehler: "Zeitüberschreitung", last: T0 - H });
  await store.putMeta("job:email", { pausiert: true, fails: 5, fehlerArt: null, fehler: "unbekannt" });
  await store.putMeta("job:stripe", { pausiert: true, fails: 5, fehlerArt: "voruebergehend", gesperrt: { art: "berechtigung" } });
  const kit = { jobs: ["erreichbarkeit", "email", "stripe"], pauseNach: 5 };
  const r = await wartung(c, kit);
  expect(r.wiederaufgenommen).toEqual(["erreichbarkeit"]);
  const js = (await store.getMeta("job:erreichbarkeit")).v;
  expect(js).toMatchObject({ pausiert: false, fails: 3, wiederaufnahme: { at: T0, n: 1 } });
  expect((await store.getMeta("job:email")).v.pausiert).toBe(true);
  // innerhalb einer Stunde: keine zweite Wartung
  expect((await wartung({ ...c, now: T0 + 10 * 60e3 }, kit)).uebersprungen).toBe(true);
  // Aufgabe lief danach erfolgreich → wirksam (einmal gezählt)
  await store.putMeta("job:erreichbarkeit", { ...js, last: T0 + 30 * 60e3, fails: 0 });
  const r2 = await wartung({ ...c, now: T0 + 2 * H }, kit);
  expect(r2.wirksam).toEqual(["erreichbarkeit"]);
  const m = await messungLesen({ ...c, now: T0 + 2 * H, store });
  expect(m.laeuft).toBe(false); // ohne Messbeginn keine Auswertung …
  const roh = (await store.getMeta("messung:2026-12-03")).v.echt;
  expect(roh).toMatchObject({ serverReparatur: 1, serverReparaturWirksam: 1 }); // … gezählt wird trotzdem
  // erneut angehalten: frühestens nach 24 h wieder freigegeben
  await store.putMeta("job:erreichbarkeit", { ...(await store.getMeta("job:erreichbarkeit")).v, pausiert: true, fails: 5 });
  expect((await wartung({ ...c, now: T0 + 4 * H }, kit)).wiederaufgenommen).toEqual([]);
  expect((await wartung({ ...c, now: T0 + 25 * H }, kit)).wiederaufgenommen).toEqual(["erreichbarkeit"]);
});

test("1.13.0 Wartung: Claude-Auftrag 72 h nicht angenommen → mit Begründung beendet (kein endloses Warten); Erinnerung an ablaufendes KI-Token einmalig", async () => {
  const S = await setup({ text: KI_JSON, jwk: JWK }, { ...ENV, KI_TOKEN_ABLAUF: "2026-12-20" });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  let [k] = await claudeAuftraege(S);
  expect(k.status).toBe("wartet_ausfuehrung");
  await S.cron(T0 + 48 * H);
  [k] = await claudeAuftraege(S);
  expect(k.status).toBe("wartet_ausfuehrung");
  await S.cron(T0 + 73 * H);
  [k] = await claudeAuftraege(S);
  expect(k.status).toBe("abgebrochen");
  expect(k.verlauf.at(-1).grund).toMatch(/72 Stunden nicht von Claude angenommen.*nie abgerufen/);
  // Erinnerung (17 Tage vorher) genau einmal
  const erinnerungen = (await S.deps.store.listItems({ statuses: ["offen"], limit: 200 })).filter((i) => i.idem === "wartung:ki_token:2026-12-20");
  expect(erinnerungen.length).toBe(1);
  expect(erinnerungen[0].detail).toMatch(/Erneuern kann nur der Gründer/);
  // Wartung greift nie auf verschlüsselte Unternehmensdaten zu (kein Zugriff auf die Synchronisierung)
  const quelle = readFileSync(new URL("../server/agent-wartung.mjs", import.meta.url), "utf8");
  expect(quelle).not.toMatch(/vaultStore|decrypt|entschl[uü]ssel\(/i);
});

test("1.14.0 Recherche: Quellen nur vorübergehend nicht erreichbar → Schritt verschoben (höchstens 3×), kein Claude-Auftrag; Ergebnisse zwischengespeichert", async () => {
  const S = await setup({ text: KI_JSON, jwk: JWK, quellenWeg: true });
  await schalten(S, { rechercheAktiv: true });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  const [a] = await oberste(S, "zf_befund");
  const sr = a.plan.find((x) => x.args && x.args.art === "startregion_markteinfuehrung");
  expect(sr.status).toBe("offen");
  expect(sr.rechercheWarten).toBe(1);
  expect(sr.ergebnis).toMatch(/vorübergehend nicht erreichbar.*neuer Versuch in 6 Std\. \(1\/3\)/);
  expect(await claudeAuftraege(S)).toEqual([]);
  // Wikidata wurde genau zweimal versucht (eine Wiederholung), danach nichts weiter
  expect(S.net.calls.filter((c) => /wikidata/.test(c.url)).length).toBe(2);
  // Quellen wieder da → beim nächsten fälligen Lauf erledigt, Ergebnis im Zwischenspeicher
  S.z.quellenWeg = false;
  await S.cron(T0 + 6 * H + 60e3);
  const [a2] = (await oberste(S, "zf_befund")).filter((x) => x.id === a.id);
  const sr2 = a2.plan.find((x) => x.args && x.args.art === "startregion_markteinfuehrung");
  expect(sr2.status).toBe("erledigt");
  expect(await claudeAuftraege(S)).toEqual([]);
  expect(S.net.calls.filter((c) => /overpass/.test(c.url)).length).toBe(1); // alle Kategorien in einer Abfrage
});

test("1.15.0 Recherche: OpenStreetMap vorübergehend weg → Ergebnis als unvollständig gekennzeichnet, später ohne KI-Aufruf nachgeholt", async () => {
  const S = await setup({ text: KI_JSON, jwk: JWK, osmWeg: true });
  S.deps.warte = async () => {};
  await schalten(S, { rechercheAktiv: true });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  const kiAufrufe = () => S.net.calls.filter((c) => c.url === "https://ki.test/v1/ki/agent").length;
  const w0 = (await wissenListe({ store: S.deps.store, now: T0 })).find((x) => x.art === "startregion_markteinfuehrung");
  expect(w0, "Recherche trotz OSM-Ausfall gespeichert (Wikidata/Eurostat lieferten)").toBeTruthy();
  expect(w0.quelle).toBe("recherche");
  expect(w0.unvollstaendig).toEqual(["osm"]);
  expect(w0.befunde.join(" ")).not.toMatch(/OpenStreetMap|Treffpunkt|Café/i);
  const ki0 = kiAufrufe();
  const osm0 = S.net.calls.filter((c) => /overpass/.test(c.url)).length;
  // vor Ablauf von 6 Std. kein neuer Versuch
  await S.cron(T0 + 2 * H);
  expect(S.net.calls.filter((c) => /overpass/.test(c.url)).length).toBe(osm0);
  // OSM wieder da → Nachholen: nur fehlende Quelle neu abgefragt (Rest aus dem Zwischenspeicher), kein KI-Aufruf
  S.z.osmWeg = false;
  const wd0 = S.net.calls.filter((c) => /wikidata/.test(c.url)).length;
  await S.cron(T0 + 6 * H + 60e3);
  const w1 = (await wissenListe({ store: S.deps.store, now: T0 + 6 * H + 60e3 })).find((x) => x.art === "startregion_markteinfuehrung");
  expect(w1.unvollstaendig).toBeUndefined();
  expect(w1.ergaenzt.quellen).toEqual(["osm"]);
  expect(w1.quellen.some((u) => /openstreetmap|overpass/.test(u))).toBe(true);
  expect(w1.befunde.length).toBeLessThanOrEqual(8);
  expect(kiAufrufe()).toBe(ki0);
  expect(S.net.calls.filter((c) => /wikidata/.test(c.url)).length).toBe(wd0);
  expect(await claudeAuftraege(S)).toEqual([]);
});

test("1.15.0 Recherche: Nachholen höchstens 3 Versuche, danach ehrlich „ohne OpenStreetMap“; nur bei eingeschalteter Recherche", async () => {
  const S = await setup({ text: KI_JSON, jwk: JWK, osmWeg: true });
  S.deps.warte = async () => {}; // Pausen zwischen Wiederholungen im Test überspringen (Ablauf unverändert)
  await schalten(S, { rechercheAktiv: true });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  const lesen = async (t) => (await wissenListe({ store: S.deps.store, now: t })).find((x) => x.art === "startregion_markteinfuehrung");
  for (let i = 1; i <= 2; i++) {
    await S.cron(T0 + i * (6 * H + 60e3));
    const w = await lesen(T0 + i * (6 * H + 60e3));
    expect(w.unvollstaendig).toEqual(["osm"]);
    expect(w.nachholen.versuche).toBe(i);
  }
  await S.cron(T0 + 3 * (6 * H + 60e3));
  const w3 = await lesen(T0 + 3 * (6 * H + 60e3));
  expect(w3.unvollstaendig).toBeUndefined();
  expect(w3.dauerhaftOhne).toEqual(["osm"]);
  const n = S.net.calls.filter((c) => /overpass/.test(c.url)).length;
  await S.cron(T0 + 4 * (6 * H + 60e3));
  expect(S.net.calls.filter((c) => /overpass/.test(c.url)).length).toBe(n);
  // Recherche ausgeschaltet → kein Nachholversuch
  const S2 = await setup({ text: KI_JSON, jwk: JWK, osmWeg: true });
  S2.deps.warte = S.deps.warte;
  await schalten(S2, { rechercheAktiv: true });
  await zfSetzen(S2, zfBasis(), T0);
  await S2.cron(T0);
  await schalten(S2, { rechercheAktiv: false }, T0 + H);
  const m = S2.net.calls.filter((c) => /overpass/.test(c.url)).length;
  await S2.cron(T0 + 7 * H);
  expect(S2.net.calls.filter((c) => /overpass/.test(c.url)).length).toBe(m);
});
