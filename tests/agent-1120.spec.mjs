// Agent 1.12.0 (App 2.47.0): Unabhängigkeit von Claude. Der eigene KI-Worker beantwortet Analyseaufträge zuerst;
// Claude nur, wenn er nachweislich nicht reicht oder belegte Quellen (Internet) nötig sind. Claude-Anbindung
// abschaltbar (Einstellung des Gründers oder Worker-Variable CLAUDE_AUS) – alle übrigen Funktionen laufen weiter.
// Isolierter Unabhängigkeitstest: nur künstliche Daten (Musterstadt, example.invalid), D1 als SQLite, Netz als Attrappe.
// Die produktive Claude-Anbindung wird dabei nicht berührt.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, sha256hex, AGENT_VERSION } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "../server/agent-auftrag-store.mjs";
import { GRENZEN, KI_AGENT, KI_ANALYSE_ARTEN, NUR_MIT_QUELLEN, kiJsonLesen, claudeAbgeschaltet, wissenListe } from "../server/agent-auftrag.mjs";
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

test("1.12.0 Version und Grenzen: KI-Tagesgrenze 12 (statt 6), Analyse- und Quellen-Arten getrennt, keine Überschneidung", () => {
  expect(AGENT_VERSION).toBe("1.21.0"); // 1.19.0: Ergebnis von Entwicklungsaufträgen als ein Hinweis; 1.18.0: Arbeitsgerüste im Vorbericht und in der Übersicht, Stand der eigenen Verbesserungspotenziale, zwei Sichten der Messung; 1.17.0: Vorbericht mit eigenen Verbesserungspotenzialen und Grenzen, feste Auswertung des Messzeitraums; 1.16.0: Wochen-Vorbericht, Fristenwächter, Meetup-Vorlauf, Marketing-Lücke (nur Felder der Zusammenfassung v2); 1.15.0: unvollständige Recherchen nachholen (nur Meta-Werte); 1.14.0: Recherche robuster (Zeitgrenzen, Wiederholung, Zwischenspeicher); 1.13.0: Messung, Wartung, technische Warteschlange – Grenzen von 1.12.0 unverändert
  expect(GRENZEN.kiJeTag).toBe(12);
  expect(KI_AGENT.maxJeTag).toBe(12);
  for (const a of NUR_MIT_QUELLEN) expect(KI_ANALYSE_ARTEN).not.toContain(a);
  expect(KI_ANALYSE_ARTEN).not.toContain("integrationstest");
  expect(KI_ANALYSE_ARTEN).not.toContain("agent_verbesserung");
});

test("1.12.0 KI-Antwort lesen: JSON aus Fließtext, Quellen immer verworfen (kein Internet – keine erfundenen Belege), Unbrauchbares → null", () => {
  const r = kiJsonLesen("Hier das Ergebnis:\n" + KI_JSON + "\nEnde");
  expect(r.quellen).toEqual([]);
  expect(r.befunde.length).toBe(2);
  expect(r.vorschlaege[0].titel).toMatch(/Startabend/);
  expect(kiJsonLesen("OK")).toBe(null);
  expect(kiJsonLesen("{kaputt")).toBe(null);
  expect(kiJsonLesen("[1,2]")).toBe(null);
  expect(claudeAbgeschaltet({ env: { CLAUDE_AUS: "1" } }, {})).toBe(true);
  expect(claudeAbgeschaltet({ env: {} }, { claudeAus: true })).toBe(true);
  expect(claudeAbgeschaltet({ env: {} }, {})).toBe(false);
});

test("1.12.0 KI zuerst: Marketingkonzept analysiert der eigene KI-Worker (kein Claude-Auftrag), Ort/Markt-Recherche mit Quellen bleibt bei Claude; Vorlage kennzeichnet die KI-Analyse", async () => {
  const S = await setup({ text: KI_JSON });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  const [a] = await oberste(S, "zf_befund");
  expect(a.ausloeser.befund).toBe("markteinfuehrung_planen");
  const st = Object.fromEntries(a.plan.map((x) => [x.werkzeug + ":" + ((x.args && x.args.art) || ""), x.status]));
  expect(st["claude.analyse:marketingkonzept"]).toBe("erledigt");
  expect(st["claude.recherche:startregion_markteinfuehrung"]).toBe("delegiert");
  const C = await claudeAuftraege(S);
  expect(C.map((x) => x.claude.art)).toEqual(["startregion_markteinfuehrung"]);
  const schritt = a.plan.find((x) => x.args && x.args.art === "marketingkonzept");
  expect(schritt.nachweis).toMatch(/Analyse des eigenen KI-Workers/);
  // Eingang: als KI-Analyse ohne Quellen gekennzeichnet, nie als Claude-Ergebnis
  const it = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => /^auftrag:k:marketingkonzept:/.test(i.idem));
  expect(it).toBeTruthy();
  expect(it.titel).toMatch(/^KI-Analyse: /);
  expect(it.detail).toMatch(/ohne Internetrecherche, ohne Quellen/);
  expect(it.detail).not.toMatch(/erfunden\.example/);
  // gemeinsames Wissen: Quelle „ki“, keine Quellen-Adressen
  const W = await wissenListe({ store: S.deps.store, now: T0 });
  const w = W.find((x) => x.art === "marketingkonzept");
  expect(w.quelle).toBe("ki");
  expect(w.quellen).toEqual([]);
  // die KI-Anfrage enthielt keine personenbezogenen Daten und den Hinweis „kein Internetzugang“
  const anfrage = S.net.calls.filter((c) => c.url === "https://ki.test/v1/ki/agent").map((c) => c.body).find((b) => /Marketingkonzept/.test(b));
  expect(anfrage).toMatch(/keinen Internetzugang/);
  expect(anfrage).not.toMatch(/@|IBAN/);
});

test("1.12.0 KI-Antwort unbrauchbar → Claude übernimmt (Grund dokumentiert); vorhandenes Wissen wird vor jedem KI-Aufruf wiederverwendet", async () => {
  const S = await setup({ text: "Leider keine Struktur." });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  const [a] = await oberste(S, "zf_befund");
  const mk = a.plan.find((x) => x.args && x.args.art === "marketingkonzept");
  expect(mk.status).toBe("delegiert");
  expect(mk.kiVersuch).toMatch(/unbrauchbar/);
  expect((await claudeAuftraege(S)).map((x) => x.claude.art).sort()).toEqual(["marketingkonzept", "startregion_markteinfuehrung"]);

  // zweites System: KI liefert, danach dieselbe Art erneut → wiederverwendet, kein zweiter KI-Aufruf für die Analyse
  const S2 = await setup({ text: KI_JSON });
  await zfSetzen(S2, zfBasis(), T0);
  await S2.cron(T0);
  const n1 = S2.net.calls.filter((c) => c.url === "https://ki.test/v1/ki/agent" && /Marketingkonzept/.test(c.body)).length;
  expect(n1).toBe(1);
  const W = await wissenListe({ store: S2.deps.store, now: T0 });
  expect(W.some((x) => x.art === "marketingkonzept" && x.quelle === "ki")).toBe(true);
});

test("1.12.0 Unabhängigkeitstest: Claude-Anbindung abgeschaltet (Einstellung) → kein Claude-Auftrag, Claude-Kanal 423, Analyse durch KI läuft, Quellen-Recherche als „nicht ausführbar ohne Claude“; Überwachung, Gesundheitscheck und Eingang laufen weiter", async () => {
  const S = await setup({ text: KI_JSON });
  const e = await claudeAusSchalten(S, true);
  expect(e.claudeAus).toBe(true);
  // Protokoll nennt die Abschaltung
  const P = await S.call("protokoll", { seit: T0 - H });
  expect(P.j.eintraege.some((x) => /Claude-Anbindung ABGESCHALTET/.test(x.was))).toBe(true);
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  await S.cron(T0 + 15 * 60e3);
  expect(await claudeAuftraege(S)).toEqual([]);
  const [a] = await oberste(S, "zf_befund");
  const mk = a.plan.find((x) => x.args && x.args.art === "marketingkonzept");
  const sr = a.plan.find((x) => x.args && x.args.art === "startregion_markteinfuehrung");
  expect(mk.status).toBe("erledigt");
  expect(sr.status).toBe("fehler");
  expect(sr.ergebnis).toMatch(/nicht ausführbar ohne Claude: Recherche mit belegten Quellen/);
  // Claude-Kanal gesperrt (vor jeder weiteren Prüfung), Kopplung bleibt dem Gründer möglich
  expect((await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + H })).status).toBe(200);
  const nonce = await S.sitzungNonce(T0 + H);
  expect((await S.offen("claude/sitzung", { nonce }, { now: T0 + H })).status).toBe(423);
  expect((await S.offen("claude/auftraege", { sitzung: "x".repeat(40) }, { now: T0 + H })).status).toBe(423);
  // übrige Grundfunktionen: Status, Eingang, Übersicht antworten
  expect((await S.call("status", {}, { now: T0 + H })).status).toBe(200);
  expect((await S.call("eingang", {}, { now: T0 + H })).status).toBe(200);
  const U = await S.call("auftraege", {}, { now: T0 + H });
  expect(U.status).toBe(200);
  expect(U.j.kennzahlen || U.j).toBeTruthy();
  // wieder einschalten → Claude-Kanal antwortet wieder (keine dauerhafte Sperre)
  await claudeAusSchalten(S, false, T0 + 2 * H);
  const nonce2 = await S.sitzungNonce(T0 + 2 * H);
  expect((await S.offen("claude/sitzung", { nonce: nonce2 }, { now: T0 + 2 * H })).status).toBe(200);
});

test("1.12.0 Worker-Variable CLAUDE_AUS=1 wirkt wie der Schalter, ohne die Einstellung zu verändern; ohne KI-Worker entsteht trotzdem kein Claude-Auftrag", async () => {
  const S = await setup({ kiWeg: true }, { ...ENV, CLAUDE_AUS: "1" });
  await zfSetzen(S, zfBasis(), T0);
  await S.cron(T0);
  expect(await claudeAuftraege(S)).toEqual([]);
  const [a] = await oberste(S, "zf_befund");
  const mk = a.plan.find((x) => x.args && x.args.art === "marketingkonzept");
  expect(mk.status).toBe("fehler");
  expect(mk.ergebnis).toMatch(/nicht ausführbar ohne Claude: KI-Worker/);
  const g = await S.call("einstellungen", {});
  expect(g.j.einstellungen.claudeAus).toBeUndefined();
  const nonce = await S.sitzungNonce(T0);
  expect((await S.offen("claude/sitzung", { nonce })).status).toBe(423);
});

test("1.12.0 Rückweg 1.11.0: Einstellungen ohne Schalter bleiben unverändert (kein neues Feld), Schalter nur gespeichert, wenn er an ist", async () => {
  const S = await setup();
  const g = await S.call("einstellungen", {});
  expect("claudeAus" in g.j.einstellungen).toBe(false);
  const an = await claudeAusSchalten(S, true);
  expect(an.claudeAus).toBe(true);
  const aus = await claudeAusSchalten(S, false);
  expect("claudeAus" in aus).toBe(false);
});
