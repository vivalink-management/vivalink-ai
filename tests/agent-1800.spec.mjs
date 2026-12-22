// Agent 1.8.0 (App 2.43.0): eindeutige KI-Fehlerklassen, echter Prüfaufruf, begrenzte Wiederholung im Integrationstest,
// gemeinsames Wissen aus Claude-Ergebnissen (keine doppelte Recherche), vollständige Entscheidungsvorlage, „angenommen“
// statt „zur Kenntnis genommen“. Nur künstliche Daten (Musterstadt, example.invalid).
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, sha256hex, AGENT_VERSION } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "../server/agent-auftrag-store.mjs";
import { kiFehlerKlasse, KI_FEHLER, GRENZEN, WISSEN, VORLAGE_MAX } from "../server/agent-auftrag.mjs";
import * as ZF from "../server/zusammenfassung.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

test.describe.configure({ mode: "parallel" });
const VID = "c".repeat(32),
  TOK = "d".repeat(64);
const T0 = Date.UTC(2026, 11, 3, 5, 0, 0);
const H = 3600e3;
const ENV = { APP_URL: "https://app.test/", SYNC_URL: "https://sync.test", KI_URL: "https://ki.test", ALLOWED_ORIGIN: "https://vivalink-management.github.io" };

/* Netz-Attrappe: der KI-Worker kann seine Rückfrage beim Agenten wirklich stellen (wie in der Produktion) */
function fakeNet(z) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, body: init.body || null });
    const pages = {
      "https://app.test/js/core.js": () => [200, 'const APP_VERSION = "2.43.0";'],
      "https://app.test/sw.js": () => [200, 'const VERSION = "2.43.0";'],
      "https://app.test/index.html": () => [200, '<script src="js/app.js?v=2.43.0"></script>'],
      "https://sync.test/v1/health": () => [200, '{"ok":true,"service":"vivalink-sync"}'],
      "https://ki.test/v1/ki/status": () => (z.status ? z.status() : [200, JSON.stringify({ ok: true, service: "vivalink-ki", agentModus: z.modus !== false, version: "1.1.1" })]),
    };
    if (url === "https://ki.test/v1/ki/agent") {
      const b = JSON.parse(init.body);
      if (z.agent) {
        const [st, body] = (await z.agent(b))[0];
        return new Response(body, { status: st });
      }
      // Standard: Rückfrage beim Agenten mit korrekter Prüfsumme, dann Antwort
      const h = await sha256hex(JSON.stringify(b.messages));
      const r = await z.nachweis(b.nonce, h);
      if (r.status !== 200) return new Response(JSON.stringify({ error: "agent unreachable" }), { status: 502, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ text: z.text || "OK", model: "test-modell" }), { status: 200 });
    }
    const p = pages[url];
    const [status, body] = p ? p() : [404, ""];
    return new Response(body, { status });
  };
  f.calls = calls;
  return f;
}
async function setup(z = {}, env0 = { ...ENV, INTEGRATIONSTEST_AUS: "1" }) {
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
  const offen = (what, body = {}, { now = T0 } = {}) => ((jetzt = now), handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: null, body: JSON.stringify(body), client: "5.6.7.8", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) })));
  const alle = () => deps.auftraege.liste({ limit: 300 });
  const POST_TOKEN = "e".repeat(64);
  const k40 = (await sha256hex("vivalink-task:" + POST_TOKEN)).slice(0, 40);
  const sitzung = async (now) => {
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await vs.put("t:" + k40 + ":in", { version: 3, body: JSON.stringify({ format: "vivalink-task-result", version: 3, entries: [{ id: "r1", at: new Date(now).toISOString(), heartbeat: { kind: "agent", ok: true, summary: "nonce:" + nonce } }] }), updatedAt: now });
    const r = await offen("claude/sitzung", { nonce }, { now });
    expect(r.status).toBe(200);
    return r.j.sitzung;
  };
  const claudeBearbeiten = async (now, ergebnisFn) => {
    const s = await sitzung(now);
    const L = await offen("claude/auftraege", { sitzung: s }, { now });
    const R = [];
    for (const x of L.j.auftraege) {
      const an = await offen("claude/annehmen", { sitzung: s, id: x.id, ver: x.ver }, { now: now + 1000 });
      expect(an.status).toBe(200);
      const g = await offen("claude/ergebnis", { sitzung: s, id: x.id, ver: an.j.ver, ergebnis: ergebnisFn(x) }, { now: now + 2000 });
      expect(g.status).toBe(200);
      R.push(x);
    }
    return R;
  };
  return { deps, call, offen, alle, net, k40, claudeBearbeiten, sitzung, cron, z };
}
const kiCalls = (S, re = null) => S.net.calls.filter((c) => c.url === "https://ki.test/v1/ki/agent" && (!re || re.test(c.body)));
const meetupAuftraege = async (S) => (await S.alle()).filter((a) => a.typ === "zf_befund" && a.ausfuehrer === "agent" && !a.eltern && a.kontext.befund === "meetup_ohne_ort");
const meetupClaude = async (S) => (await S.alle()).filter((x) => x.ausfuehrer === "claude" && x.claude.art === "meetup_ort");
const oberste = async (S, typ) => (await S.alle()).filter((a) => a.typ === typ && a.ausfuehrer === "agent" && !a.eltern);
const zfMeetup = (datum) => ({ v: 2, epoche: 0, phase: "store", ziele: ["meetup"], schwerpunkte: [{ thema: "start", rang: 1, selbst: false }], aufgaben: [], fristen: [], zaehler: { aufgabenOffen: 0, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 }, kennzahlen: { registrierungenEcht: 0, aktiveNutzer: 0, meetupAnmeldungen: 0, stand: "2026-12-03", trend: "unbekannt" }, marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 1, veroeffentlicht30: 1 }, massnahmen: { wirksam: 0, unwirksam: 0, offen: 0, ohneBewertung: 0 }, region: { name: "Musterstadt", bestaetigt: true }, meetup: { datum, ortBekannt: false }, aktualitaet: { kennzahlen: "2026-12-03", aufgaben: "2026-12-03" } });
async function zfSetzen(S, z, t) {
  await ZF.zfFreigeben(S.deps.store, "test", t - 2000, true);
  const r = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: t - 1000 }, t, true);
  expect(r.ok).toBe(true);
}
const meetupErgebnis = (x) => ({ zusammenfassung: "Recherche " + x.art + " (künstlich): In Musterstadt gibt es zwei öffentliche Räume mit Tischen; Bedingungen und Kosten sind öffentlich nicht angegeben und müssten erfragt werden.", befunde: ["Kein Spielecafé in Musterstadt gefunden", "Bürgerhaus Musterstadt vermietet Räume – Bedingungen unbekannt"], vorschlaege: [{ titel: "Bürgerhaus Musterstadt anfragen", begruendung: "zentrale Lage" }], quellen: ["https://example.invalid/buergerhaus"] });

test("1.8.0 Version", () => {
  expect(AGENT_VERSION).toBe("1.18.0");
});

test("1.8.0 KI-Fehlerklassen: nicht erreichbar, Rückweg blockiert, Anmeldung, Agent-Modus aus, Kontingent, Modell – eindeutig getrennt", () => {
  expect(kiFehlerKlasse(0, "", null)).toBe("nicht_erreichbar");
  expect(kiFehlerKlasse(403, "error code: 1042", null)).toBe("nicht_erreichbar"); // Cloudflare: Worker-zu-Worker blockiert
  expect(kiFehlerKlasse(502, '{"error":"agent unreachable"}', false)).toBe("rueckfrage_fehlt"); // KI 1.1.1 meldet den Rückweg
  expect(kiFehlerKlasse(401, '{"error":"unauthorized"}', false)).toBe("rueckfrage_fehlt"); // Rückfrage kam nie an
  expect(kiFehlerKlasse(401, '{"error":"unauthorized"}', true)).toBe("authentifizierung"); // kam an, wurde abgelehnt
  expect(kiFehlerKlasse(404, "", null)).toBe("agent_modus_aus");
  expect(kiFehlerKlasse(429, "", null)).toBe("kontingent");
  expect(kiFehlerKlasse(503, "", null)).toBe("modell");
  expect(kiFehlerKlasse(500, "", null)).toBe("sonstiges");
  for (const k of ["nicht_erreichbar", "rueckfrage_fehlt", "authentifizierung", "agent_modus_aus", "kontingent", "tagesgrenze"]) expect(KI_FEHLER[k]).toBeTruthy();
});

test("1.8.0 Echter Prüfaufruf über den Claude-Kanal: KI-Worker fragt beim Agenten nach, Antwort kommt beim Agenten an; Tagesgrenze 3", async () => {
  const S = await setup({ text: "OK" });
  expect((await S.call("claude/koppeln", { k: S.k40 }, { now: T0 })).status).toBe(200);
  const s = await S.sitzung(T0 + 1000);
  // ohne Sitzung kein Aufruf
  expect((await S.offen("claude/ki-probe", { sitzung: "x".repeat(40) }, { now: T0 + 2000 })).status).toBe(401);
  const r = await S.offen("claude/ki-probe", { sitzung: s }, { now: T0 + 3000 });
  expect(r.status).toBe(200);
  expect(r.j).toMatchObject({ ok: true, antwort: "OK", modell: "test-modell", fehler: null });
  // Nachweis: Kennung beim Agenten verbraucht (die Rückfrage kam an) und letzter erfolgreicher Aufruf gespeichert
  const u = await S.call("auftraege", { aktion: "liste" }, { now: T0 + 4000 });
  expect(u.j.zusammenarbeit.ki.letzterOk).toBeTruthy();
  expect(u.j.zusammenarbeit.ki.letzter.ok).toBe(true);
  expect(u.j.zusammenarbeit.ki.heute).toBe(1);
  expect((await S.offen("claude/ki-probe", { sitzung: s }, { now: T0 + 5000 })).status).toBe(200);
  expect((await S.offen("claude/ki-probe", { sitzung: s }, { now: T0 + 6000 })).status).toBe(200);
  expect((await S.offen("claude/ki-probe", { sitzung: s }, { now: T0 + 7000 })).status).toBe(429);
  expect(kiCalls(S).length).toBe(3);
});

test("1.8.0 Prüfaufruf benennt die Ursache: Rückweg blockiert (1042) vs. Anmeldung abgelehnt vs. Agent-Modus aus vs. nicht erreichbar", async () => {
  // a) KI-Worker 1.1.0 hinter blockiertem Rückweg: 401 und die Rückfrage kam nie beim Agenten an
  const A = await setup({ agent: async () => [[401, '{"error":"unauthorized"}']] });
  await A.call("claude/koppeln", { k: A.k40 }, { now: T0 });
  const ra = await A.offen("claude/ki-probe", { sitzung: await A.sitzung(T0 + 1000) }, { now: T0 + 2000 });
  expect(ra.j.ok).toBe(false);
  expect(ra.j.fehler).toMatchObject({ klasse: "rueckfrage_fehlt", status: 401, rueckfrageAngekommen: false, schritt: "anfrage" });
  // b) Rückfrage kam an, Prüfsumme passt nicht → echte Ablehnung
  const B = await setup({});
  B.z.agent = async (b) => {
    await B.z.nachweis(b.nonce, "0".repeat(64));
    return [[401, '{"error":"unauthorized"}']];
  };
  await B.call("claude/koppeln", { k: B.k40 }, { now: T0 });
  const rb = await B.offen("claude/ki-probe", { sitzung: await B.sitzung(T0 + 1000) }, { now: T0 + 2000 });
  expect(rb.j.fehler).toMatchObject({ klasse: "authentifizierung", rueckfrageAngekommen: true });
  // c) Agent-Modus aus
  const C = await setup({ modus: false });
  await C.call("claude/koppeln", { k: C.k40 }, { now: T0 });
  const rc = await C.offen("claude/ki-probe", { sitzung: await C.sitzung(T0 + 1000) }, { now: T0 + 2000 });
  expect(rc.j.fehler.klasse).toBe("agent_modus_aus");
  expect(kiCalls(C).length).toBe(0); // kein sinnloser Aufruf
  // d) Status-Abruf blockiert (Cloudflare 1042) → nicht erreichbar, Ergebnis nur 15 Minuten gemerkt
  const D = await setup({ status: () => [403, "error code: 1042"] });
  await D.call("claude/koppeln", { k: D.k40 }, { now: T0 });
  const sd = await D.sitzung(T0 + 1000);
  const rd = await D.offen("claude/ki-probe", { sitzung: sd }, { now: T0 + 2000 });
  expect(rd.j.fehler).toMatchObject({ klasse: "nicht_erreichbar", status: 403, cf: 1042, schritt: "status" });
  D.z.status = null;
  const rd2 = await D.offen("claude/ki-probe", { sitzung: sd }, { now: T0 + 20 * 60e3 });
  expect(rd2.j.ok).toBe(true); // nach Behebung sofort wieder nutzbar (kein 6-Stunden-Fehlerspeicher)
  // App-Anzeige: Klasse und Text des letzten Versuchs gespeichert
  const u = await A.call("auftraege", { aktion: "liste" }, { now: T0 + 3000 });
  expect(u.j.zusammenarbeit.ki.letzter).toMatchObject({ ok: false, klasse: "rueckfrage_fehlt", status: 401 });
  expect(u.j.zusammenarbeit.ki.letzter.text).toMatch(/Rückfrage beim Agenten kam nicht an/);
});

test("1.8.0 Integrationstest: KI-Schritt scheitert vorübergehend → begrenzt wiederholt, Gesamtauftrag erst nach allen Pflichtschritten erfolgreich", async () => {
  const S = await setup({}, ENV);
  S.z.agent = async () => [[401, '{"error":"unauthorized"}']];
  await S.cron(T0);
  let [it] = await oberste(S, "integrationstest");
  const ki = it.plan[0];
  expect(ki.werkzeug).toBe("ki.pruefen");
  expect(ki.status).toBe("offen"); // nicht endgültig gescheitert, sondern vertagt
  expect(ki.fehlversuche).toBe(1);
  expect(ki.klasse).toBe("rueckfrage_fehlt");
  expect(ki.fruehestens).toBeGreaterThan(T0);
  // App und Claude erledigen ihren Teil
  const h = await S.call("auftraege", { aktion: "app_holen" }, { now: T0 + 60e3 });
  const x = h.j.auftraege.find((a) => a.art === "integrationstest");
  await S.call("auftraege", { aktion: "app_ergebnis", id: x.id, ver: x.ver, ergebnis: { ok: true, art: "integrationstest", anzahl: 0 } }, { now: T0 + 2 * 60e3 });
  await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + H });
  await S.claudeBearbeiten(T0 + H, (y) => ({ zusammenfassung: "INTEGRATIONSTEST: Auftrag über die geplante Aufgabe und den Claude-Kanal des Agenten abgeholt und beantwortet.", befunde: ["Kanal funktioniert"] }));
  await S.cron(T0 + H + 15 * 60e3);
  await S.cron(T0 + H + 45 * 60e3);
  [it] = await oberste(S, "integrationstest");
  expect(it.status).toBe("wartet_ausfuehrung"); // zwei von drei Pflichtschritten reichen nicht
  expect(it.plan.map((p) => p.status)).toEqual(["offen", "erledigt", "erledigt"]);
  const vorher = kiCalls(S, /Integrationstest/).length;
  await S.cron(T0 + 6 * H); // vor Ablauf der Wartezeit (12 Stunden bei blockiertem Rückweg): kein weiterer Versuch
  expect(kiCalls(S, /Integrationstest/).length).toBe(vorher);
  // KI-Worker repariert → nächster Versuch nach der Wartezeit gelingt, Gesamtauftrag erfolgreich
  S.z.agent = null;
  await S.cron(T0 + 13 * H);
  await S.cron(T0 + 13 * H + 15 * 60e3);
  [it] = await oberste(S, "integrationstest");
  expect(it.plan[0].status).toBe("erledigt");
  expect(it.status).toBe("erfolgreich");
});

test("1.8.0 Integrationstest: dauerhaft gestörter KI-Worker → nach 3 Versuchen kontrolliert beendet (fehlgeschlagen), keine Endlosschleife", async () => {
  const S = await setup({}, ENV);
  S.z.agent = async () => [[401, '{"error":"unauthorized"}']];
  await S.cron(T0);
  const h = await S.call("auftraege", { aktion: "app_holen" }, { now: T0 + 60e3 });
  const x = h.j.auftraege.find((a) => a.art === "integrationstest");
  await S.call("auftraege", { aktion: "app_ergebnis", id: x.id, ver: x.ver, ergebnis: { ok: true, art: "integrationstest", anzahl: 0 } }, { now: T0 + 2 * 60e3 });
  await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + H });
  await S.claudeBearbeiten(T0 + H, () => ({ zusammenfassung: "INTEGRATIONSTEST: Auftrag über die geplante Aufgabe und den Claude-Kanal des Agenten abgeholt und beantwortet.", befunde: ["Kanal funktioniert"] }));
  for (let t = T0 + H + 15 * 60e3; t < T0 + 4 * 24 * H; t += H) await S.cron(t);
  const [it] = await oberste(S, "integrationstest");
  expect(it.plan[0].status).toBe("fehler");
  expect(it.plan[0].ergebnis).toMatch(/nach 3 Versuch\(en\) beendet/);
  expect(it.status).toBe("fehlgeschlagen");
  expect(it.pruefung.text).not.toMatch(/bestanden/);
  expect(kiCalls(S, /Integrationstest/).length).toBe(GRENZEN.versuche);
});

test("1.8.0 Gemeinsames Wissen: Claude-Recherche zum Meetup-Ort wird gespeichert, fließt in die vollständige Vorlage ein und wird beim nächsten Mal wiederverwendet statt neu recherchiert", async () => {
  const S = await setup({});
  await zfSetzen(S, zfMeetup("2026-12-15"), T0); // 12 Tage
  await S.cron(T0);
  await S.cron(T0 + 7 * H); // Claude-Höchstzahl je Lauf: der Schritt wird ehrlich zurückgestellt und später vergeben
  const [a] = await meetupAuftraege(S);
  expect(a.plan.map((x) => [x.werkzeug, x.status])).toEqual([["claude.recherche", "delegiert"], ["entscheidung.vorbereiten", "offen"]]);
  await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + 8 * H });
  expect((await S.claudeBearbeiten(T0 + 8 * H, (x) => (x.art === "meetup_ort" ? meetupErgebnis(x) : { ...meetupErgebnis(x), zusammenfassung: "Künstliches Ergebnis " + x.art + " – nur für den Ablauf dieses Tests, ohne Bezug zum Meetup-Ort und ohne Fakten." }))).length).toBeGreaterThanOrEqual(1);
  await S.cron(T0 + 8 * H + 15 * 60e3);
  await S.cron(T0 + 8 * H + 45 * 60e3);
  // Wissen: extern gekennzeichnet, mit Quellen, Region und Bezug zum Auftrag
  const u = await S.call("auftraege", { aktion: "liste" }, { now: T0 + 10 * H });
  const wm = u.j.wissen.find((w) => w.art === "meetup_ort");
  expect(wm).toMatchObject({ art: "meetup_ort", region: "Musterstadt", extern: true, frisch: true, quellen: ["https://example.invalid/buergerhaus"] });
  expect(wm.zusammenfassung).toMatch(/öffentliche Räume/);
  // Vorlage: alle Abschnitte, Recherche enthalten, ehrliche Kosten
  const e = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => i.idem === "auftrag:e:" + a.schluessel);
  for (const r of [/Ausgangslage: /, /Ursache: /, /Vorhandene Informationen: Startregion Musterstadt/, /Fehlende Informationen: Zusage eines Ortes/, /Durchgeführte Recherche:/, /Ergebnis von Claude \(meetup_ort; extern, ungeprüft/, /Quellen: 1 \(https:\/\/example\.invalid\/buergerhaus\)/, /Optionen:/, /Vorteil: /, /Nachteil\/Risiko: /, /Kosten unbekannt \(Bedingungen des Ortes\)/, /0 € Kosten/, /Risiken: /, /Empfehlung: /, /Nächster Schritt: /, /Erfolgskontrolle/]) expect(e.detail).toMatch(r);
  expect(e.detail.length).toBeLessThanOrEqual(VORLAGE_MAX);
  expect(e.detail).not.toMatch(/Rechnung|Beleg|Zahlung/);
  // §13: das Claude-Ergebnis bleibt offen (Bewertung durch den Gründer = Lernen), wird beim Ordnen aber seiner Vorlage
  // zugeordnet – nichts wird zur Statistik geschlossen
  const [cj] = await meetupClaude(S);
  const ci = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => i.idem === "auftrag:c:" + cj.schluessel);
  expect(ci.detail).toMatch(/öffentliche Räume/);
  await S.cron(T0 + 30 * H); // nächster Tag: Eingang ordnen
  const ea = (await S.deps.store.getMeta("eingang:analyse")).v;
  expect(ea.zuVorlage).toContainEqual({ item: ci.id, vorlage: e.id });
  expect(ea.kurz).toMatch(/gehören zu einer Entscheidungsvorlage/);
  expect((await S.deps.store.getItem(ci.id)).status).toBe("offen");
  expect(ea.klassen.claude).toBeGreaterThanOrEqual(1); // Herkunft zuerst: nicht „externe Nachricht“
  // Folgewoche (neuer Befund, 4 Tage): keine zweite Recherche – das frische Ergebnis wird wiederverwendet
  await zfSetzen(S, zfMeetup("2026-12-15"), T0 + 8 * 24 * H);
  const claudeVorher = (await meetupClaude(S)).length;
  await S.cron(T0 + 8 * 24 * H);
  await S.cron(T0 + 8 * 24 * H + 15 * 60e3);
  const L = await meetupAuftraege(S);
  const b = L.find((x) => x.id !== a.id);
  expect(b).toBeTruthy();
  expect(b.plan[0]).toMatchObject({ werkzeug: "claude.recherche", status: "erledigt", wissen: "wissen:meetup_ort:musterstadt" });
  expect(b.plan[0].ergebnis).toMatch(/wiederverwendet/);
  expect((await meetupClaude(S)).length).toBe(claudeVorher);
  // realistische Empfehlung: 4 Tage ohne bestätigten Ort → Verschieben
  const e2 = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => i.idem === "auftrag:e:" + b.schluessel);
  expect(e2.detail).toMatch(/Empfehlung: C\) Termin verschieben/);
  expect(e2.detail).toMatch(/wiederverwendet vom 2026-12-03/);
  // die veraltete, noch unentschiedene Vorlage (12 Tage) ist nachvollziehbar ersetzt, nicht doppelt offen
  expect(e2.id).not.toBe(e.id);
  expect(await S.deps.store.getItem(e.id)).toMatchObject({ status: "erledigt", grund: expect.stringMatching(/durch aktuelle Entscheidungsvorlage ersetzt/) });
  expect((await S.deps.store.listItems({ statuses: ["offen"] })).filter((i) => i.idem === e.idem).length).toBe(1);
});

test("1.8.0 Gleiche Recherche aus zwei Problemen (App-Store-Start und Markteinführung): ein laufender Claude-Auftrag wird mitgenutzt; nach 30 Tagen gilt Wissen als veraltet", async () => {
  expect(WISSEN.frischMs).toBe(30 * 864e5);
  const S = await setup({});
  await S.deps.store.putMeta("appstore:ios", { gefunden: true, jeGefunden: true, version: "1.0" }, T0 + 400 * 864e5);
  await zfSetzen(S, { ...zfMeetup("2027-03-01"), ziele: ["app_start"], meetup: undefined }, T0);
  await S.cron(T0);
  await S.cron(T0 + 15 * 60e3);
  const startregion = (await S.alle()).filter((x) => x.ausfuehrer === "claude" && x.claude.art === "startregion_markteinfuehrung");
  expect(startregion.length).toBe(1); // nur eine Recherche, obwohl zwei Aufträge sie brauchen
  const eltern = (await S.alle()).filter((a) => a.ausfuehrer === "agent" && !a.eltern && (a.plan || []).some((x) => x.args && x.args.art === "startregion_markteinfuehrung"));
  expect(eltern.length).toBe(2);
  const angehaengt = eltern.flatMap((a) => a.plan).filter((x) => x.args && x.args.art === "startregion_markteinfuehrung");
  expect(angehaengt.every((x) => x.kind === startregion[0].id)).toBe(true);
  expect(angehaengt.some((x) => /an laufenden Claude-Auftrag .* angehängt/.test(x.ergebnis))).toBe(true);
  // Ergebnis einmal geliefert → beide Eltern bekommen es
  await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + H });
  await S.claudeBearbeiten(T0 + H, meetupErgebnis);
  await S.cron(T0 + H + 15 * 60e3);
  await S.cron(T0 + H + 45 * 60e3);
  for (const a of (await S.alle()).filter((x) => eltern.some((e) => e.id === x.id))) expect(a.plan.find((x) => x.args && x.args.art === "startregion_markteinfuehrung").status).toBe("erledigt");
  // Frische: 29 Tage frisch, 31 Tage veraltet
  const u29 = await S.call("auftraege", { aktion: "liste" }, { now: T0 + H + 29 * 864e5 });
  expect(u29.j.wissen.find((w) => w.art === "startregion_markteinfuehrung").frisch).toBe(true);
  const u31 = await S.call("auftraege", { aktion: "liste" }, { now: T0 + H + 31 * 864e5 });
  expect(u31.j.wissen.find((w) => w.art === "startregion_markteinfuehrung").frisch).toBe(false);
});

test("1.8.0 Entscheidungsvorlage annehmen: Status „angenommen“ im Protokoll, nicht „zur Kenntnis genommen“; Ablehnen und Zurückstellen bleiben möglich", async () => {
  const S = await setup({});
  await zfSetzen(S, zfMeetup("2026-12-08"), T0);
  for (let t = T0; t < T0 + 80 * H; t += 6 * H) await S.cron(t); // ohne Claude: Vorlage nach Höchstwartezeit
  const [m] = await meetupAuftraege(S);
  const e = (await S.deps.store.listItems({ statuses: ["offen"] })).find((i) => i.idem === "auftrag:e:" + m.schluessel);
  expect(e).toBeTruthy();
  const r = await S.call("entscheiden", { id: e.id, entscheidung: "freigeben", hash: e.hash }, { now: T0 + 81 * H });
  expect(r.status).toBe(200);
  expect(r.j).toMatchObject({ status: "erledigt", entscheidung: "angenommen" });
  const log = await S.deps.store.readLog(0, 500);
  expect(log.some((l) => l.art === "entscheidung" && l.was === "Empfehlung angenommen")).toBe(true);
  expect(log.some((l) => l.art === "entscheidung" && l.was === "zur Kenntnis genommen" && l.ref === e.id)).toBe(false);
  expect((await S.deps.store.getItem(e.id)).entscheidung).toBe("angenommen");
});

test("1.8.0 Lernen: ohne gemessene Wirkung nie „unwirksam“ – nicht umgesetzt, noch nicht bewertbar, zu wenig Daten getrennt; falsche Altbewertungen korrigiert", async () => {
  const S = await setup({});
  const MO = Date.UTC(2026, 11, 7, 6, 0, 0); // Montag – wöchentliche Erfolgsprüfung
  await zfSetzen(S, zfMeetup("2026-12-20"), MO - H); // Befund „Meetup ohne Ort“ besteht weiter
  const m = { id: "m".repeat(32), typ: "zf_befund", schluessel: "zf:meetup_ohne_ort", zustand: "w", at: T0, ausloeser: { art: "zusammenfassung", befund: "meetup_ohne_ort" }, entscheidung: true };
  await S.deps.store.putMeta("massnahmen:offen", [m], MO + 400 * 864e5);
  // Altbewertung aus 1.7.0: „unwirksam“, obwohl nie entschieden
  await S.deps.store.putMeta("massnahmen:bewertet", [{ id: "a".repeat(32), typ: "zf_befund", schluessel: "zf:marketing_stillstand", wirkung: "unwirksam", at: T0 }], MO + 400 * 864e5);
  const lernstand = async () => (await S.deps.store.getMeta("lernen:stand", MO + 30 * 864e5)).v;
  await S.cron(MO);
  await S.cron(MO + 15 * 60e3);
  let L = await lernstand();
  expect(L.massnahmen).toMatchObject({ geprueft: 1, wirksam: 0, unwirksam: 0, nichtUmgesetzt: 1 });
  expect(L.kurz).toMatch(/0 nachweislich unwirksam, 0 umgesetzt, noch nicht bewertbar, 1 nicht umgesetzt/);
  const alt = (await S.deps.store.getMeta("massnahmen:bewertet", MO)).v.find((b) => b.id === "a".repeat(32));
  expect(alt).toMatchObject({ wirkung: "nicht_umgesetzt", korrigiert: true });
  // Gründer nimmt an → in den ersten 14 Tagen „noch nicht bewertbar“
  await S.deps.store.putMeta("massnahme:entscheidung:zf:meetup_ohne_ort", { entscheidung: "angenommen", at: MO + H }, MO + 400 * 864e5);
  await zfSetzen(S, zfMeetup("2026-12-20"), MO + 7 * 864e5 - H);
  await S.cron(MO + 7 * 864e5);
  await S.cron(MO + 7 * 864e5 + 15 * 60e3);
  L = await lernstand();
  expect(L.massnahmen).toMatchObject({ geprueft: 1, offen: 1, unwirksam: 0 });
  // nach 14 Tagen besteht der Befund weiter → erst jetzt nachweislich unwirksam, mit Begründung
  await zfSetzen(S, zfMeetup("2026-12-26"), MO + 14 * 864e5 + 2 * H - H);
  await S.cron(MO + 14 * 864e5 + 2 * H);
  await S.cron(MO + 14 * 864e5 + 2 * H + 15 * 60e3);
  L = await lernstand();
  expect(L.massnahmen).toMatchObject({ geprueft: 1, unwirksam: 1 });
  const b = (await S.deps.store.getMeta("massnahmen:bewertet", MO + 15 * 864e5)).v.find((x) => x.id === m.id);
  expect(b.grund).toMatch(/nach Umsetzung und Wartezeit weiter/);
});

test("1.8.0 Datenkonflikt: eine ältere Zusammenfassung (veraltetes Meetup-Datum) überschreibt nie eine neuere", async () => {
  const S = await setup();
  await ZF.zfFreigeben(S.deps.store, "test", T0 - 9000, true);
  const neu = await ZF.zfSpeichern(S.deps.store, { ...zfMeetup("2026-12-18"), erstellt: T0 - 1000 }, T0, true);
  expect(neu.ok).toBe(true);
  // zweites Gerät mit älterem Stand (Meetup 09.12.) kommt verspätet an
  const alt = await ZF.zfSpeichern(S.deps.store, { ...zfMeetup("2026-12-09"), erstellt: T0 - 5000 }, T0 + 1000, true);
  expect(alt).toMatchObject({ ok: false, aelter: true });
  expect(alt.fehler).toMatch(/neueren Daten bleiben/);
  expect((await ZF.zfLesen(S.deps.store, T0 + 2000)).meetup.datum).toBe("2026-12-18");
  // eine wirklich neuere Angabe wird übernommen
  const neuer = await ZF.zfSpeichern(S.deps.store, { ...zfMeetup("2026-12-20"), erstellt: T0 + 3000 }, T0 + 4000, true);
  expect(neuer.ok).toBe(true);
  expect((await ZF.zfLesen(S.deps.store, T0 + 5000)).meetup.datum).toBe("2026-12-20");
});

test("1.8.1 Torprüfung des Workers: jede Server-zu-Server-Route des Kerns (Claude-Kanal, KI-Nachweis, Prüfaufruf) ist ohne Browser-Herkunft erreichbar – sonst „forbidden“ vor jeder eigenen Prüfung", async () => {
  const { readFileSync } = await import("node:fs");
  const kern = readFileSync(new URL("../server/agent-core.mjs", import.meta.url), "utf8");
  const tor = readFileSync(new URL("../server/agent-worker.js", import.meta.url), "utf8");
  const routen = (src) => {
    const m = src.match(/claude\\\/\(([a-z|-]+)\)\|ki-nachweis\)\$/);
    expect(m, "Routenliste gefunden").toBeTruthy();
    return m[1].split("|").sort();
  };
  const k = routen(kern),
    t = routen(tor);
  expect(k).toContain("ki-probe");
  expect(t).toEqual(k);
});

test("1.9.0 Integrationstest je KI-Version: neue KI-Bereitstellung → neuer Test, der alte (samt Claude-/App-Teil) wird überholt, bleibt in der Historie, zählt nie als Erfolg; keine Doppelung", async () => {
  let kiV = "1.1.0";
  const S = await setup({ status: () => [200, JSON.stringify({ ok: true, service: "vivalink-ki", agentModus: true, version: kiV })] }, ENV);
  S.z.agent = async () => [[401, '{"error":"unauthorized"}']]; // alter KI-Worker: Rückweg blockiert
  await S.cron(T0);
  let tests = await oberste(S, "integrationstest");
  expect(tests.length).toBe(1);
  expect(tests[0].titel).toContain(AGENT_VERSION + "+ki1.1.0");
  const alt = tests[0];
  // weitere Läufe mit gleicher Version: kein zweiter Test
  for (let t = T0 + 15 * 60e3; t < T0 + 3 * H; t += 15 * 60e3) await S.cron(t);
  expect((await oberste(S, "integrationstest")).length).toBe(1);
  // KI-Worker 1.1.1 bereitgestellt (Rückweg funktioniert) → nach spätestens 6 Stunden erkannt
  kiV = "1.1.1";
  S.z.agent = null;
  await S.cron(T0 + 7 * H);
  tests = await oberste(S, "integrationstest");
  expect(tests.length).toBe(2);
  const a1 = tests.find((x) => x.id === alt.id),
    neu = tests.find((x) => x.id !== alt.id);
  expect(neu.titel).toContain(AGENT_VERSION + "+ki1.1.1");
  expect(a1.status).toBe("nicht_mehr_noetig");
  expect(a1.pruefung).toMatchObject({ ok: false, art: "ueberholt" });
  const kinder = (await S.alle()).filter((k) => k.eltern === alt.id);
  expect(kinder.length).toBeGreaterThan(0);
  for (const k of kinder) expect(["nicht_mehr_noetig", "abgebrochen"]).toContain(k.status);
  // überholter Test wird nicht mehr ausgeführt (kein weiterer KI-Aufruf mit seiner Kennung)
  const ue = await S.call("auftraege", {}, { now: T0 + 7 * H + 60e3 });
  expect(ue.status).toBe(200);
  const kz = ue.j.autonomie || ue.j.kennzahlen || {};
  const txt = JSON.stringify(kz);
  expect(txt).toMatch(/"veraltet":[1-9]/);
  expect(JSON.stringify(ue.j)).not.toMatch(/"selbstErledigt":[1-9]/);
  // neuer Test läuft durch: App, Claude, KI
  const h = await S.call("auftraege", { aktion: "app_holen" }, { now: T0 + 7 * H + 2 * 60e3 });
  const x = h.j.auftraege.find((a) => a.art === "integrationstest" && a.eltern === neu.id);
  expect(x).toBeTruthy();
  await S.call("auftraege", { aktion: "app_ergebnis", id: x.id, ver: x.ver, ergebnis: { ok: true, art: "integrationstest", anzahl: 0 } }, { now: T0 + 7 * H + 3 * 60e3 });
  await S.call("claude/koppeln", { k: S.k40 }, { now: T0 + 8 * H });
  const bearbeitet = await S.claudeBearbeiten(T0 + 8 * H, () => ({ zusammenfassung: "INTEGRATIONSTEST: Auftrag über die geplante Aufgabe und den Claude-Kanal des Agenten abgeholt und beantwortet.", befunde: ["Kanal funktioniert"] }));
  expect(bearbeitet.every((b) => !kinder.some((k) => k.id === b.id))).toBe(true); // Claude bekommt den überholten Test nicht
  for (let t = T0 + 8 * H + 15 * 60e3; t < T0 + 10 * H; t += 15 * 60e3) await S.cron(t);
  const fertig = (await oberste(S, "integrationstest")).find((y) => y.id === neu.id);
  expect(fertig.status).toBe("erfolgreich");
  expect((await oberste(S, "integrationstest")).find((y) => y.id === alt.id).status).toBe("nicht_mehr_noetig"); // nie nachträglich erfolgreich
});

test("1.10.0 Lernen: Sicherheitshinweise zur Webseite (nie umgesetzt) gelten nicht als „unwirksam“ – sechs Altbewertungen nachvollziehbar korrigiert", async () => {
  const S = await setup({});
  const MO = Date.UTC(2026, 11, 14, 6, 0, 0); // Montag
  await zfSetzen(S, zfMeetup("2026-12-20"), MO - H);
  // wie beobachtet: „6 geprüft: 0 wirksam, 6 unwirksam“ – reine Hinweise, vom Gründer nie umgesetzt
  const alt = Array.from({ length: 6 }, (_, i) => ({ id: String(i).repeat(32), typ: "webseite_sicherheit", schluessel: "web:sicherheit:" + i, wirkung: "unwirksam", at: T0 - i * 864e5 }));
  await S.deps.store.putMeta("massnahmen:bewertet", alt, MO + 400 * 864e5);
  await S.cron(MO);
  await S.cron(MO + 15 * 60e3);
  const L = (await S.deps.store.getMeta("lernen:stand", MO + 30 * 864e5)).v;
  expect(L.massnahmen.unwirksam).toBe(0);
  expect(L.massnahmen.korrigiert).toBe(6);
  expect(L.kurz).toMatch(/0 nachweislich unwirksam/);
  expect(L.kurz).toMatch(/6 frühere Bewertung\(en\) „unwirksam“ korrigiert \(Umsetzung nie belegt\)/);
  const B = (await S.deps.store.getMeta("massnahmen:bewertet", MO)).v.filter((b) => b.typ === "webseite_sicherheit");
  expect(B).toHaveLength(6);
  for (const b of B) expect(b).toMatchObject({ wirkung: "nicht_umgesetzt", korrigiert: true, vorher: "unwirksam" }); // Geschichte bleibt sichtbar
  expect(B[0].grund).toMatch(/bis 1\.9\.0 fälschlich/);
  // nächste Wochenauswertung: keine doppelte Korrektur, Korrekturvermerk bleibt
  await zfSetzen(S, zfMeetup("2026-12-27"), MO + 7 * 864e5 - H);
  await S.cron(MO + 7 * 864e5);
  await S.cron(MO + 7 * 864e5 + 15 * 60e3);
  const L2 = (await S.deps.store.getMeta("lernen:stand", MO + 40 * 864e5)).v;
  expect(L2.at).toBeGreaterThan(L.at);
  expect(L2.massnahmen.korrigiert || 0).toBe(0);
  expect(L2.massnahmen.unwirksam).toBe(0);
  const B2 = (await S.deps.store.getMeta("massnahmen:bewertet", MO + 7 * 864e5)).v.filter((b) => b.typ === "webseite_sicherheit");
  expect(B2.every((b) => b.korrigiert && b.vorher === "unwirksam")).toBe(true);
});

test("1.11.0 Lernen: alter Lernstand („6 unwirksam“) wird nach dem Update sofort im nächsten Lauf neu bewertet – nicht erst bei der Wochenauswertung", async () => {
  const S = await setup({});
  const DI = Date.UTC(2026, 11, 15, 13, 0, 0); // Dienstag: keine Wochenauswertung
  await zfSetzen(S, zfMeetup("2026-12-20"), DI - H);
  const alt = Array.from({ length: 6 }, (_, i) => ({ id: String(i).repeat(32), typ: "webseite_sicherheit", schluessel: "web:sicherheit:" + i, wirkung: "unwirksam", at: T0 - i * 864e5 }));
  await S.deps.store.putMeta("massnahmen:bewertet", alt, DI + 400 * 864e5);
  // Lernstand der Wochenauswertung vom Montag mit Agent 1.9.0 (ohne Regel-Kennung)
  await S.deps.store.putMeta("lernen:stand", { at: DI - 30 * H, massnahmen: { geprueft: 6, wirksam: 0, unwirksam: 6, offen: 0, nichtUmgesetzt: 0, zuWenigDaten: 0 }, kurz: "Agent-Maßnahmen: 6 geprüft – 0 nachweislich wirksam, 6 nachweislich unwirksam" }, DI + 400 * 864e5);
  await S.cron(DI);
  const L = (await S.deps.store.getMeta("lernen:stand", DI + 864e5)).v;
  expect(L.regel).toBe(2);
  expect(L.massnahmen.unwirksam).toBe(0);
  expect(L.massnahmen.korrigiert).toBe(6);
  expect(L.neuBewertet).toMatchObject({ vorher: { unwirksam: 6, wirksam: 0 } });
  expect(L.neuBewertet.grund).toMatch(/Bewertungsregel geändert \(bis 1\.9\.0 → Regel 2\)/);
  // nicht erfunden: keine Maßnahme wird dadurch „wirksam“; die Geschichte bleibt mit Vermerk erhalten
  expect(L.massnahmen.wirksam).toBe(0);
  const B = (await S.deps.store.getMeta("massnahmen:bewertet", DI)).v.filter((b) => b.typ === "webseite_sicherheit");
  for (const b of B) expect(b).toMatchObject({ wirkung: "nicht_umgesetzt", korrigiert: true, vorher: "unwirksam" });
  // nächster Lauf: keine erneute Neubewertung (Regel aktuell)
  await S.cron(DI + 15 * 60e3);
  const L2 = (await S.deps.store.getMeta("lernen:stand", DI + 864e5)).v;
  expect(L2.at).toBe(L.at);
});

test("1.10.0 E-Mail-Einordnung: GitHub-Testlauf ist Technik, keine Rechnung; echte Belege technischer Anbieter bleiben Belege", async () => {
  const { einordnen } = await import("../server/connectors.mjs");
  const e = (domain, betreff) => einordnen({ domain, betreff });
  expect(e("github.com", "[beispiel/vivalink-ai] PR run failed: Tests – Version 2.40.0 Belege")).toBe("technik_fehler");
  expect(e("github.com", "Your GitHub receipt")).toBe("zahlung");
  expect(e("rork.example.invalid", "Invoice #4711")).toBe("rechnung");
  expect(e("example.invalid", "Zahlung erhalten")).toBe("zahlung");
  expect(e("accounts.google.com", "Sicherheitswarnung")).not.toMatch(/rechnung|zahlung/);
});
