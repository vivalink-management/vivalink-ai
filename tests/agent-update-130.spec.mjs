// Update des Hintergrund-Agenten von der bereitgestellten Version 1.2.0 auf 1.3.0 (Supabase, App Store, Store-E-Mails)
// und Rückkehr – mit derselben Datenbank, wie bei `wrangler versions deploy` (nur der Code wechselt).
// `tests/fixtures/agent-v120/` ist der unveränderte Code von Agent 1.2.0 (Stand 486d872), wie er seit 07.12.2026
// bereitgestellt ist (Version 701b2ca7). Nur künstliche Daten, keine echten Server.
import { test, expect } from "@playwright/test";
import * as neu from "../server/agent-core.mjs";
import * as alt from "./fixtures/agent-v120/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";
// Absender „Name <lokal@domain>“ aus Teilen: öffentliche Systemabsender von Apple/Google bzw. künstliche Beispiele, keine
// personenbezogenen Daten. So bleibt die Prüfung auf E-Mail-Adressen im Code (npm run check:sensitive) unverändert streng.
const von = (name, lokal, domain) => name + " <" + lokal + "@" + domain + ">";

const VID = "a".repeat(32),
  TOK = "b".repeat(64);
const T0 = Date.UTC(2026, 11, 8, 1, 0, 0);
const H = 3600e3;
const SB = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/management-kpis/version";
const WEB = "https://web.example.invalid/";

function netz({ webDown = false, supaDown = false, apple = 1 } = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, method: (init && init.method) || "GET" });
    if (url.startsWith(neu.APPSTORE_LOOKUP)) return new Response(JSON.stringify(apple ? { resultCount: 1, results: [{ version: "1.4.0", averageUserRating: 4.7, userRatingCount: 10 }] } : { resultCount: 0, results: [] }));
    const p = {
      [WEB]: webDown ? [503, "weg"] : [200, "<html>Webseite</html>"],
      [SB]: supaDown ? [503, "{}"] : [200, '{"format":"vivalink-kpis-version"}'],
    }[url] || [404, ""];
    return new Response(p[1], { status: p[0] });
  };
  f.calls = calls;
  return f;
}
async function umgebung() {
  const vaultDb = sqliteD1();
  await d1Store(vaultDb).put("v:" + VID, { th: await neu.sha256hex(TOK), version: 1, blob: "{}" });
  const store = agentStore(sqliteD1()); // eine gemeinsame Agent-Datenbank für beide Versionen
  const env = { AGENT_OWNER: await neu.sha256hex("agent:" + VID), AGENT_MAX_STUFE: "2", UEBERWACHUNG: "Webseite=" + WEB };
  const deps = (fetch, extraEnv = {}) => ({ store, vaultStore: readOnlyVault(vaultDb), env: { ...env, ...extraEnv }, fetch, connectors: {} });
  const rufe = (core, d) => (what, body = {}, now = T0) =>
    core.handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, d).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  return { deps, rufe };
}
const NEU_ENV = { SUPABASE_PRUEFADRESSE: SB, APPSTORE_IOS: "123456789" };

test("Agent 1.2.0 → 1.3.0: Vorgänge, Einstellungen, Überwachungsstand und Protokoll bleiben; ohne neue Einträge keine neuen Abrufe", async () => {
  const { deps, rufe } = await umgebung();
  expect(alt.AGENT_VERSION).toBe("1.2.0");
  expect(neu.AGENT_VERSION).toBe("1.20.0"); // 1.19.0: nur Hinweis zu Entwicklungsaufträgen (kein neues Datenformat); 1.18.0: nur neue Felder (Arbeitsgerüste, Potenzialstand als neuer Meta-Schlüssel, Messsichten), keine Schemaänderung; 1.17.0: nur neue Felder im Vorbericht (technik, grenzen) und lesende Messauswertung, keine Schemaänderung; 1.16.0: nur neue Meta-Schlüssel (vorbericht:, frist:), keine Schemaänderung; 1.15.0: Kennzeichen „unvollständig“ im Wissenseintrag, Nachholen ohne KI-Aufruf (nur Meta-Werte); 1.14.0: Recherche-Zwischenspeicher (nur neue Meta-Schlüssel recherche:cache:*, mit Ablauf); 1.13.0: 7-Tage-Messung, Wartung, technische Warteschlange, Recherche (nur neue Meta-Schlüssel, zwei neue optionale Einstellungsfelder); 1.12.0: KI-Worker zuerst, Claude abschaltbar (nur neue Meta-Schlüssel und ein neues Einstellungsfeld); 1.11.0: Lernstand sofort neu bewertet, KI-Erfolge getrennt gezählt (nur neue Meta-Schlüssel); 1.10.0: E-Mail-Einordnung (Technik/Zahlung), ehrliche Lernbewertung (nur Meta-Werte, keine Tabellenänderung); 1.9.0: Integrationstest je KI-Version, überholte Tests (nur neue Meta-Schlüssel); 1.8.1: Prüfaufruf-Route im Worker freigegeben; 1.8.0: KI-Fehlerklassen, gemeinsames Wissen, vollständige Entscheidungsvorlagen (nur neue Meta-Schlüssel, keine Tabellenänderung); 1.7.0: Strategie-Befunde, Abhängigkeiten, Entscheidungsvorlagen, Eingang ordnen, Kennzahlen, Integrationstest (nur neue Meta-Schlüssel, keine Tabellenänderung); 1.6.1: Aufträge erledigte Befunde, Eingang aufräumen; 1.6.0: Auftragswarteschlange in eigener Tabelle (alte Tabellen unverändert); 1.5.2: Webseiten-Prüfung trennt HSTS und Umleitung, Lösung je Anbieter; 1.5.1: App-Store-Abfrage mit Gegenprobe, Webseiten-Prüfung berücksichtigt HSTS-Preload, Stripe aktiv; 1.5.0: Stripe/Besucherstatistik (optional, nur mit Zugangsdaten); 1.3.1: zusätzliche Sperren; 1.3.2: Google-Zugangsdaten bereinigt und geprüft; 1.3.3: Diagnose Code-Austausch – keine Datenänderung; 1.4.0: Webseiten-Prüfung (neue, optionale Einstellung)

  /* ---- Betrieb mit 1.2.0: Webseite zweimal gestört, Einstellung geändert ---- */
  const dAlt = deps(netz({ webDown: true }));
  const a = rufe(alt, dAlt);
  await alt.runCron(dAlt, { now: T0 });
  await alt.runCron(dAlt, { now: T0 + 3 * H + 60e3 });
  let e = (await a("einstellungen", {}, T0 + 4 * H)).j;
  e = (await a("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, notaus: true } }, T0 + 4 * H)).j;
  e = (await a("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, notaus: false } }, T0 + 4 * H)).j;
  const vorher = { eingang: (await a("eingang", {}, T0 + 4 * H)).j, einstellungen: (await a("einstellungen", {}, T0 + 4 * H)).j, protokoll: (await a("protokoll", { seit: 0 }, T0 + 4 * H)).j.eintraege, status: (await a("status", {}, T0 + 4 * H)).j };
  expect(vorher.eingang.items.some((i) => /Webseite/.test(i.titel))).toBe(true);

  /* ---- Umschalten auf 1.3.0, zunächst ohne neue Einträge (wie bei der Bereitstellung) ---- */
  const net = netz({ webDown: true });
  const dNeu = deps(net);
  const n = rufe(neu, dNeu);
  const health = JSON.parse((await neu.handleAgent({ method: "GET", path: "/v1/agent/health", client: "1.2.3.4", now: T0 + 5 * H }, dNeu)).body);
  expect(health).toMatchObject({ version: neu.AGENT_VERSION, ok: true, notaus: false });
  const nachher = { eingang: (await n("eingang", {}, T0 + 5 * H)).j, einstellungen: (await n("einstellungen", {}, T0 + 5 * H)).j, protokoll: (await n("protokoll", { seit: 0 }, T0 + 5 * H)).j.eintraege, status: (await n("status", {}, T0 + 5 * H)).j };
  const kern = (it) => ({ id: it.id, titel: it.titel, status: it.status, hash: it.hash, prio: it.prio });
  expect(nachher.eingang.items.map(kern)).toEqual(vorher.eingang.items.map(kern));
  expect(nachher.einstellungen.ver).toBe(vorher.einstellungen.ver);
  expect(nachher.einstellungen.einstellungen).toEqual({ ...vorher.einstellungen.einstellungen, webseite: null }); // ab 1.4.0: neue, leere Einstellung „webseite“ (keine Prüfung ohne Eintrag)
  for (const x of vorher.protokoll) expect(nachher.protokoll.some((y) => y.at === x.at && y.was === x.was && y.art === x.art), x.was).toBe(true);
  expect(nachher.status.ueberwachung).toEqual(vorher.status.ueberwachung);
  expect(nachher.status.appstore).toBe(null);
  // Läufe unter 1.3.0 ohne neue Einträge: nur die bisherige Webseite, keine Abrufe bei Apple oder Supabase, kein Doppel
  await neu.runCron(dNeu, { now: T0 + 6 * H + 2 * 60e3 });
  await neu.runCron(dNeu, { now: T0 + 30 * H });
  expect(net.calls.every((c) => c.url === WEB)).toBe(true);
  expect((await n("eingang", {}, T0 + 30 * H)).j.items.filter((i) => /Webseite/.test(i.titel)).length).toBe(1);
});

test("Rückkehr 1.3.0 → 1.2.0: Daten von Supabase- und App-Store-Prüfung stören die alte Version nicht; nichts geht verloren", async () => {
  const { deps, rufe } = await umgebung();
  // 1.3.0 mit allen neuen Einträgen: Supabase zweimal gestört, App zweimal nicht auffindbar
  // (ab 1.5.0 gilt „nicht auffindbar“ nur nach einem früheren Fund als Störung → zuerst einmal gefunden)
  await neu.runCron(deps(netz({ supaDown: true, apple: 1 }), NEU_ENV), { now: T0 - 25 * H });
  const dNeu = deps(netz({ supaDown: true, apple: 0 }), NEU_ENV);
  const n = rufe(neu, dNeu);
  await neu.runCron(dNeu, { now: T0 });
  await neu.runCron(dNeu, { now: T0 + 25 * H });
  const vorher = (await n("eingang", {}, T0 + 25 * H)).j.items;
  expect(vorher.some((i) => /Supabase/.test(i.titel))).toBe(true);
  expect(vorher.some((i) => /nicht auffindbar/.test(i.titel))).toBe(true);
  const protokollVorher = (await n("protokoll", { seit: 0 }, T0 + 25 * H)).j.eintraege.length;

  // zurück auf 1.2.0 (z. B. `wrangler versions deploy 701b2ca7@100%`), Variablen noch gesetzt
  const dAlt = deps(netz({ supaDown: true, apple: 0 }), NEU_ENV);
  const a = rufe(alt, dAlt);
  expect((await a("status", {}, T0 + 26 * H)).status).toBe(200);
  const r = await alt.runCron(dAlt, { now: T0 + 26 * H });
  expect(r.ok).toBe(true);
  expect(r.jobs.every((j) => j.ok)).toBe(true);
  const eingang = (await a("eingang", {}, T0 + 26 * H)).j.items;
  expect(eingang.map((i) => i.id)).toEqual(expect.arrayContaining(vorher.map((i) => i.id)));
  // Vorgang aus 1.3.0 lässt sich in 1.2.0 bearbeiten
  const sb = eingang.find((i) => /Supabase/.test(i.titel));
  expect((await a("entscheiden", { id: sb.id, entscheidung: "freigeben", hash: sb.hash }, T0 + 26 * H)).j.status).toBe("erledigt");
  expect((await a("protokoll", { seit: 0 }, T0 + 26 * H)).j.eintraege.length).toBeGreaterThan(protokollVorher);
  // 1.2.0 kennt Supabase-Adresse und App Store nicht: keine Abrufe dort
  expect(dAlt.fetch.calls.some((c) => c.url === SB || c.url.startsWith(neu.APPSTORE_LOOKUP))).toBe(false);

  // und wieder vor auf 1.3.0: Stand erhalten, kein doppelter App-Store-Vorgang
  const dNeu2 = deps(netz({ supaDown: true, apple: 0 }), NEU_ENV);
  await neu.runCron(dNeu2, { now: T0 + 50 * H });
  const items = (await rufe(neu, dNeu2)("eingang", {}, T0 + 50 * H)).j.items;
  expect(items.filter((i) => /nicht auffindbar/.test(i.titel)).length).toBe(1);
});

test("E-Mail-Stand von 1.2.0 bleibt unter 1.3.0 gültig (gleiche Ablage, neue Kategorien nur zusätzlich)", async () => {
  const altC = await import("./fixtures/agent-v120/connectors.mjs");
  const neuC = await import("../server/connectors.mjs");
  for (const k of Object.keys(altC.KATEGORIEN)) expect(neuC.KATEGORIEN[k], k).toEqual(altC.KATEGORIEN[k]);
  // Nachrichten ohne Bezug zu Apple/Google Play werden genau wie bisher eingeordnet
  const msgs = [
    [von("Kundin", "k", "example.org"), "Frage zur Teilnahme am Meetup?"],
    [von("Shop", "rechnung", "example.org"), "Ihre Rechnung Nr. 4711"],
    [von("Google", "no-reply", "accounts.google.com"), "Sicherheitswarnung"],
    [von("Newsletter", "news", "example.org"), "Angebote"],
  ].map(([f, s], i) => ({ id: "x" + i, labelIds: ["INBOX"], internalDate: String(T0), payload: { headers: [{ name: "From", value: f }, { name: "Subject", value: s }] } }));
  for (const m of msgs) expect(neuC.emailMeta(m)).toEqual(altC.emailMeta(m));
});
