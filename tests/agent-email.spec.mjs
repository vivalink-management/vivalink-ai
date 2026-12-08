// E-Mail-Baustein des Agenten (Google, nur „Kopfzeilen lesen“) – nur mit Google-Attrappe, ohne echte Zugänge.
// Sichert: Zustimmung nur über einen einmaligen, kurz gültigen Zustand; nur genau gmail.metadata mit Erneuerungsschlüssel
// wird gespeichert, und zwar verschlüsselt; mehr Rechte → nichts gespeichert; Abruf nur Kopfzeilen (GET, format=metadata),
// keine Nachrichtentexte oder Vorschauen in Vorgängen, Status oder Protokoll; gesehene Nachrichten werden nicht erneut
// abgerufen; widerrufener Zugang → Hinweis; Trennen löscht den Zugang; Not-Aus, Stufe „Aus“ und fehlende Einrichtung
// verhindern jeden Abruf; Senden bleibt unmöglich.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, sha256hex, LIMITS } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { GMAIL } from "../server/connectors.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const VID = "c".repeat(32),
  TOK = "d".repeat(64);
const T0 = Date.UTC(2026, 11, 4, 1, 0, 0); // vor dem täglichen Gesundheitscheck
const RT = "RT-GEHEIM-erneuerung-123";
const ENV = { GOOGLE_CLIENT_ID: "123456789012-abcdefghijklmnop0123456789abcdef.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "GOCSPX-attrappe_nur_fuer_tests_0", GOOGLE_KEY: "k".repeat(40), GOOGLE_REDIRECT: "https://agent.example.invalid/v1/agent/google/rueckruf", EIGENE_DOMAINS: "vivalink.example" };

/* Google-Attrappe */
function google() {
  const g = { calls: [], widerrufen: false, inbox: [], revoke: "ok" };
  g.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    g.calls.push({ url: String(url), method: init.method || "GET", body: init.body || null });
    if (String(url) === GMAIL.tokenUrl) {
      const p = new URLSearchParams(init.body);
      if (g.tausch && p.get("grant_type") === "authorization_code") return g.tausch(p);
      if (p.get("client_secret") !== ENV.GOOGLE_CLIENT_SECRET) return new Response('{"error":"invalid_client","error_description":"Unauthorized"}', { status: 401 });
      if (p.get("grant_type") === "authorization_code") {
        const code = p.get("code");
        if (code === "gut") return Response.json({ access_token: "at-1", refresh_token: RT, scope: GMAIL.scope, expires_in: 3599 });
        if (code === "breit") return Response.json({ access_token: "at-1", refresh_token: RT, scope: GMAIL.scope + " https://www.googleapis.com/auth/gmail.readonly" });
        if (code === "ohneRT") return Response.json({ access_token: "at-1", scope: GMAIL.scope });
        return new Response('{"error":"invalid_grant"}', { status: 400 });
      }
      if (p.get("grant_type") === "refresh_token") {
        if (g.widerrufen || p.get("refresh_token") !== RT) return new Response('{"error":"invalid_grant"}', { status: 400 });
        return Response.json({ access_token: "at-2", scope: GMAIL.scope });
      }
    }
    if (String(url) === "https://oauth2.googleapis.com/revoke") {
      if (g.revoke === "netz") throw new Error("ENOTFOUND");
      if (g.revoke === "fehler") return new Response("{}", { status: 503 });
      if (g.widerrufen || g.revoke === "ungueltig") return new Response('{"error":"invalid_token"}', { status: 400 });
      if (new URLSearchParams(init.body).get("token") !== RT) return new Response('{"error":"invalid_token"}', { status: 400 });
      g.widerrufen = true;
      return new Response("", { status: 200 });
    }
    if (u.hostname === "gmail.googleapis.com") {
      if ((init.headers || {}).authorization !== "Bearer at-2") return new Response("{}", { status: 401 });
      const m = u.pathname.match(/\/messages\/([^/]+)$/);
      if (!m) return Response.json({ messages: g.inbox.map((x) => ({ id: x.id })) });
      if (u.searchParams.get("format") !== "metadata") return new Response("{}", { status: 403 });
      const x = g.inbox.find((y) => y.id === m[1]);
      return Response.json({ id: x.id, internalDate: String(x.t), labelIds: ["INBOX", "UNREAD"], snippet: "GEHEIMTEXT aus der Nachricht", payload: { headers: x.h } });
    }
    return new Response("unerwartet", { status: 599 });
  };
  return g;
}
async function setup(env0 = ENV) {
  const env = { AGENT_OWNER: await sha256hex("agent:" + VID), ...env0 };
  const db = sqliteD1();
  await d1Store(db).put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const g = google();
  const agentDb = sqliteD1();
  const deps = { store: agentStore(agentDb), vaultStore: readOnlyVault(db), env, fetch: g.fetch, connectors: {} };
  const call = (what, body = {}, now = T0) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const rueckruf = (q, now = T0, client = "5.6.7.8") => handleAgent({ method: "GET", path: "/v1/agent/google/rueckruf", query: "?" + new URLSearchParams(q), client, now }, deps);
  const roh = async () => JSON.stringify(await agentDb.prepare("SELECT * FROM ag_meta").all()) + JSON.stringify(await agentDb.prepare("SELECT * FROM ag_items").all()) + JSON.stringify(await agentDb.prepare("SELECT * FROM ag_log").all());
  return { deps, call, rueckruf, g, roh };
}
const stateAus = (url) => new URL(url).searchParams.get("state");
async function verbinden(s, now = T0) {
  const st = await s.call("google/start", {}, now);
  expect(st.status).toBe(200);
  const r = await s.rueckruf({ state: stateAus(st.j.url), code: "gut" }, now + 60e3);
  expect(r.status).toBe(200);
  return r;
}
const H = (from, subject, extra = []) => [{ name: "From", value: from }, { name: "Subject", value: subject }, { name: "Date", value: "Fri, 4 Dec 2026 01:00:00 +0000" }, ...extra];

test("Ohne Einrichtung: keine Zustimmung, kein Abruf, Rückruf abgewiesen", async () => {
  const s = await setup({});
  expect((await s.call("status")).j.email).toEqual({ bereit: false, verbunden: false });
  expect((await s.call("google/start")).status).toBe(412);
  expect((await s.rueckruf({ state: "x".repeat(32), code: "gut" })).status).toBe(400);
  const r = await runCron(s.deps, { now: T0 });
  expect(r.jobs.map((j) => j.name)).not.toContain("email");
  expect(s.g.calls).toEqual([]);
});

test("Zustimmung: nur gmail.metadata, Zustand einmalig und 10 Minuten gültig, Erneuerungsschlüssel nur verschlüsselt", async () => {
  const s = await setup();
  const st = await s.call("google/start");
  const u = new URL(st.j.url);
  expect(u.origin + u.pathname).toBe(GMAIL.authUrl);
  expect(u.searchParams.get("scope")).toBe(GMAIL.scope); // genau ein Recht
  expect(u.searchParams.get("include_granted_scopes")).toBe("false");
  expect(u.searchParams.get("redirect_uri")).toBe(ENV.GOOGLE_REDIRECT);
  const state = stateAus(st.j.url);
  // fremder oder fehlender Zustand
  expect((await s.rueckruf({ state: "y".repeat(32), code: "gut" }, T0 + 1000)).status).toBe(400);
  expect((await s.rueckruf({ code: "gut" }, T0 + 1000)).status).toBe(400);
  expect(s.g.calls).toEqual([]); // ohne gültigen Zustand kein Code-Tausch
  // abgelaufen nach 10 Minuten
  const alt = stateAus((await s.call("google/start")).j.url);
  expect((await s.rueckruf({ state: alt, code: "gut" }, T0 + 11 * 60e3)).status).toBe(400);
  // gültig
  const r = await s.rueckruf({ state, code: "gut" }, T0 + 60e3);
  expect(r.status).toBe(200);
  expect(r.body).toContain("Google verbunden");
  expect(r.headers["content-security-policy"]).toContain("default-src 'none'");
  expect(r.body).not.toContain(RT);
  // genau einmal
  expect((await s.rueckruf({ state, code: "gut" }, T0 + 90e3)).status).toBe(400);
  const stat = (await s.call("status", {}, T0 + 2 * 60e3)).j.email;
  expect(stat.bereit && stat.verbunden).toBe(true);
  // im Speicher, im Protokoll und in Antworten nie im Klartext
  expect(await s.roh()).not.toContain(RT);
  expect(JSON.stringify(stat)).not.toContain(RT);
  const log = (await s.call("protokoll", {}, T0 + 2 * 60e3)).j.eintraege;
  expect(log.map((e) => e.was)).toContain("Google verbunden (nur Kopfzeilen lesen)");
  expect(JSON.stringify(log)).not.toContain(RT);
});

test("Mehr Rechte oder kein Erneuerungsschlüssel: nichts gespeichert; Abbruch durch den Gründer: nichts gespeichert", async () => {
  for (const code of ["breit", "ohneRT", "falsch"]) {
    const s = await setup();
    const state = stateAus((await s.call("google/start")).j.url);
    const r = await s.rueckruf({ state, code }, T0 + 1000);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.body).toContain("nichts gespeichert");
    expect((await s.call("status", {}, T0 + 2000)).j.email.verbunden).toBe(false);
    expect(await s.roh()).not.toContain(RT);
  }
  const s = await setup();
  const state = stateAus((await s.call("google/start")).j.url);
  const r = await s.rueckruf({ state, error: "access_denied" }, T0 + 1000);
  expect(r.body).toContain("Es wurde nichts gespeichert");
  expect(s.g.calls).toEqual([]);
});

test("Abruf: nur Kopfzeilen, Vorgänge ohne Inhalte, gesehene Nachrichten nicht erneut, alle 30 Minuten", async () => {
  const s = await setup();
  await verbinden(s);
  s.g.inbox = [
    { id: "m1", t: T0 - 3600e3, h: H("Erika Beispiel <erika.beispiel@example.com>", "Storno Meetup Samstag, Tel. 0170 1234567") },
    { id: "m2", t: T0 - 7200e3, h: H("Firma <info@example.org>", "Frage zur Anmeldung") },
    { id: "m3", t: T0 - 1800e3, h: H("News <news@example.com>", "Angebote der Woche", [{ name: "List-Unsubscribe", value: "<mailto:x@example.com>" }]) },
    { id: "m4", t: T0 - 5 * 864e5, h: H("Alt <alt@example.org>", "Frage von letzter Woche") }, // vor dem Rückblick von 2 Tagen
  ];
  s.g.calls.length = 0;
  const r1 = await runCron(s.deps, { now: T0 + 5 * 60e3 });
  expect(r1.jobs.find((j) => j.name === "email").ok).toBe(true);
  // nur lesend: Code-Tausch per POST an den Token-Endpunkt, sonst nur GET mit format=metadata
  for (const c of s.g.calls) {
    if (c.url === GMAIL.tokenUrl) expect(c.method).toBe("POST");
    else {
      expect(c.method).toBe("GET");
      expect(c.url).toMatch(/\/messages\?labelIds=INBOX|format=metadata/);
    }
  }
  const items = (await s.call("eingang", {}, T0 + 6 * 60e3)).j.items;
  expect(items.map((i) => i.titel).sort()).toEqual(["Absage, Storno oder Erstattung: „Storno Meetup Samstag, Tel. [Telefon]“", "Kundenanfrage: „Frage zur Anmeldung“"].sort());
  expect(items.every((i) => i.extern && i.quelle === "email" && i.due && i.action === null)).toBe(true);
  const alles = JSON.stringify(items) + (await s.roh());
  for (const geheim of ["GEHEIMTEXT", "erika.beispiel", "Erika", "1234567", RT]) expect(alles).not.toContain(geheim);
  // innerhalb von 30 Minuten kein weiterer Abruf; danach nur die Liste, keine erneuten Einzelabrufe
  s.g.calls.length = 0;
  await runCron(s.deps, { now: T0 + 20 * 60e3 });
  expect(s.g.calls).toEqual([]);
  await runCron(s.deps, { now: T0 + 40 * 60e3 });
  expect(s.g.calls.filter((c) => c.url.includes("format=metadata"))).toEqual([]);
  expect((await s.call("eingang", {}, T0 + 41 * 60e3)).j.items.length).toBe(2);
  // neue Nachricht → genau ein Einzelabruf
  s.g.inbox.unshift({ id: "m5", t: T0 + 50 * 60e3, h: H("Kunde <k@example.org>", "Kooperation Sommerfest") });
  s.g.calls.length = 0;
  await runCron(s.deps, { now: T0 + 75 * 60e3 });
  expect(s.g.calls.filter((c) => c.url.includes("format=metadata")).length).toBe(1);
  expect((await s.call("eingang", {}, T0 + 76 * 60e3)).j.items.map((i) => i.titel)).toContain("Kooperation oder Sponsoring: „Kooperation Sommerfest“");
  // Senden ist auf keinem Weg möglich
  expect((await s.call("status", {}, T0 + 76 * 60e3)).j.aktionen["email.senden"].klasse).toBe("verboten");
});

test("Widerrufener Zugang: Hinweis an den Gründer; Trennen löscht den Zugang, danach kein Abruf", async () => {
  const s = await setup();
  await verbinden(s);
  s.g.widerrufen = true;
  const r = await runCron(s.deps, { now: T0 + 5 * 60e3 });
  expect(r.jobs.find((j) => j.name === "email").ok).toBe(false);
  const e = (await s.call("eingang", {}, T0 + 6 * 60e3)).j.items;
  expect(e.map((i) => i.titel)).toContain("Google-Zugang funktioniert nicht mehr");
  expect((await s.call("status", {}, T0 + 6 * 60e3)).j.email.fehler).toMatch(/HTTP 400/);
  const t = await s.call("google/trennen", {}, T0 + 7 * 60e3);
  expect(t.j).toMatchObject({ ok: true, getrennt: true, widerrufen: true }); // bei Google bereits ungültig = widerrufen
  expect((await s.call("status", {}, T0 + 8 * 60e3)).j.email.verbunden).toBe(false);
  expect(await s.roh()).not.toContain('"enc"');
  s.g.calls.length = 0;
  await runCron(s.deps, { now: T0 + 60 * 60e3 });
  expect(s.g.calls).toEqual([]);
});

test("Not-Aus und Stufe „Aus“ für E-Mail: kein Abruf bei Google", async () => {
  const s = await setup();
  await verbinden(s);
  s.g.inbox = [{ id: "m1", t: T0 - 60e3, h: H("a@example.org", "Frage") }];
  let cur = (await s.call("einstellungen")).j;
  await s.call("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, notaus: true } });
  s.g.calls.length = 0;
  await runCron(s.deps, { now: T0 + 5 * 60e3 });
  expect(s.g.calls).toEqual([]);
  cur = (await s.call("einstellungen")).j;
  await s.call("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, notaus: false, levels: { ...cur.einstellungen.levels, email: 0 } } });
  await runCron(s.deps, { now: T0 + 60 * 60e3 });
  expect(s.g.calls).toEqual([]);
});

test("Rückruf: wiederholte ungültige Versuche werden gesperrt", async () => {
  const s = await setup();
  let last;
  for (let i = 0; i <= LIMITS.authFails; i++) last = await s.rueckruf({ state: "z".repeat(20) + i, code: "gut" }, T0 + i, "9.9.9.9");
  expect(last.status).toBe(429);
  expect((await s.rueckruf({ state: "z".repeat(32), code: "gut" }, T0 + 100, "8.8.8.8")).status).toBe(400); // andere Herkunft nicht betroffen
});

test("Trennen widerruft die Berechtigung bei Google (POST revoke mit dem Erneuerungsschlüssel) und löscht den Zugang", async () => {
  const s = await setup();
  await verbinden(s);
  s.g.calls.length = 0;
  const t = await s.call("google/trennen", {}, T0 + 5 * 60e3);
  expect(t.j).toMatchObject({ ok: true, getrennt: true, widerrufen: true });
  const rv = s.g.calls.filter((c) => c.url === "https://oauth2.googleapis.com/revoke");
  expect(rv.length).toBe(1);
  expect(rv[0].method).toBe("POST");
  expect(new URLSearchParams(rv[0].body).get("token")).toBe(RT);
  expect(s.g.widerrufen).toBe(true); // bei Google tatsächlich entzogen
  expect((await s.call("status", {}, T0 + 6 * 60e3)).j.email.verbunden).toBe(false);
  expect(await s.roh()).not.toContain('"enc"');
  expect(JSON.stringify(t.j) + (await s.roh())).not.toContain(RT);
  const log = (await s.call("protokoll", {}, T0 + 6 * 60e3)).j.eintraege.map((e) => e.was);
  expect(log).toContain("Google getrennt: Berechtigung bei Google widerrufen, gespeicherter Zugang gelöscht");
  // erneutes Trennen: nichts mehr da, kein weiterer Aufruf bei Google
  s.g.calls.length = 0;
  expect((await s.call("google/trennen", {}, T0 + 7 * 60e3)).j).toMatchObject({ getrennt: false, widerrufen: false });
  expect(s.g.calls).toEqual([]);
});

test("Widerruf scheitert (Google-Fehler oder nicht erreichbar): Zugang trotzdem gelöscht, Gründer wird zum Selbst-Widerruf aufgefordert", async () => {
  for (const art of ["fehler", "netz"]) {
    const s = await setup();
    await verbinden(s);
    s.g.revoke = art;
    const t = await s.call("google/trennen", {}, T0 + 5 * 60e3);
    expect(t.j).toMatchObject({ ok: true, getrennt: true, widerrufen: false });
    expect(t.j.hinweis).toContain("Bitte selbst widerrufen: myaccount.google.com");
    expect((await s.call("status", {}, T0 + 6 * 60e3)).j.email.verbunden).toBe(false);
    expect(await s.roh()).not.toContain('"enc"');
    expect((await s.call("protokoll", {}, T0 + 6 * 60e3)).j.eintraege.map((e) => e.was)).toContain("Google getrennt: gespeicherter Zugang gelöscht, Widerruf bei Google NICHT bestätigt");
  }
});

test("Der Agent widerruft nie selbstständig: Läufe, Fehler und Not-Aus rufen den Widerruf nicht auf", async () => {
  const s = await setup();
  await verbinden(s);
  s.g.inbox = [{ id: "m1", t: T0 - 60e3, h: H("a@example.org", "Frage") }];
  await runCron(s.deps, { now: T0 + 5 * 60e3 });
  s.g.widerrufen = true; // Zugang ungültig → nur Hinweis
  await runCron(s.deps, { now: T0 + 40 * 60e3 });
  const cur = (await s.call("einstellungen", {}, T0 + 41 * 60e3)).j;
  await s.call("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, notaus: true } }, T0 + 41 * 60e3);
  await runCron(s.deps, { now: T0 + 80 * 60e3 });
  expect(s.g.calls.filter((c) => c.url.includes("/revoke"))).toEqual([]);
});

test("Freigabe 07.12.2026: E-Mail-Daten nur an Google, Gmail nur lesend (GET, format=metadata), nichts an die KI; Löschen/Verändern dauerhaft gesperrt", async () => {
  const s = await setup({ ...ENV, KI_URL: "https://ki.example.invalid", SYNC_URL: "https://sync.example.invalid" });
  await verbinden(s);
  s.g.inbox.push({ id: "m1", t: T0 + 5 * 60e3, h: H("Kundin <k@example.org>", "Frage zur Anmeldung?") });
  await runCron(s.deps, { now: T0 + 31 * 60e3 });
  const erlaubt = new Set(["oauth2.googleapis.com", "gmail.googleapis.com"]);
  for (const c of s.g.calls) expect(erlaubt.has(new URL(c.url).hostname), c.url).toBe(true); // keine KI-, Sync- oder sonstigen Adressen
  const gmail = s.g.calls.filter((c) => new URL(c.url).hostname === "gmail.googleapis.com");
  expect(gmail.length).toBeGreaterThan(0);
  expect(gmail.every((c) => c.method === "GET" && c.body === null)).toBe(true); // nie POST/PUT/DELETE an Gmail
  expect(gmail.filter((c) => /\/messages\/[^/?]+\?/.test(c.url)).every((c) => new URL(c.url).searchParams.get("format") === "metadata")).toBe(true);
  expect(gmail.some((c) => /\/(trash|untrash|modify|batchModify|batchDelete|send|drafts|import|insert)\b/.test(c.url))).toBe(false);
  // Vorgänge zum Löschen oder Verändern von E-Mails lassen sich weder anlegen noch freigeben
  const { createItem } = await import("../server/agent-core.mjs");
  for (const type of ["email.loeschen", "email.aendern", "gmail.delete", "email.archivieren", "email.als_gelesen_markieren"]) {
    const c = { store: s.deps.store, created: 0, steps: 0, now: T0, env: s.deps.env, protokoll: async () => {} };
    const r = await createItem(c, { area: "email", titel: "Test " + type, action: { type } });
    if (r && r.item) {
      const d = await s.call("entscheiden", { id: r.item.id, entscheidung: "freigeben", hash: r.item.hash }, T0 + 32 * 60e3);
      expect(d.status, type).not.toBe(200);
    }
  }
});

test("1.3.2: Leerzeichen, Zeilenumbrüche und Anführungszeichen um Client-ID/Secret werden entfernt – Google erhält saubere Werte; Diagnose nur Ja/Nein", async () => {
  const s = await setup({ ...ENV, GOOGLE_CLIENT_ID: "  " + ENV.GOOGLE_CLIENT_ID + "\n", GOOGLE_CLIENT_SECRET: '"' + ENV.GOOGLE_CLIENT_SECRET + '"\r\n' });
  const st = await s.call("google/start");
  expect(st.status).toBe(200);
  expect(new URL(st.j.url).searchParams.get("client_id")).toBe(ENV.GOOGLE_CLIENT_ID); // ohne %20/%0A
  const r = await s.rueckruf({ state: stateAus(st.j.url), code: "gut" }, T0 + 60e3);
  expect(r.status).toBe(200); // Code-Tausch mit bereinigtem Secret (Attrappe prüft exakt)
  const tausch = s.g.calls.find((c) => c.url === GMAIL.tokenUrl);
  expect(new URLSearchParams(tausch.body).get("client_id")).toBe(ENV.GOOGLE_CLIENT_ID);
  const k = (await s.call("status", {}, T0 + 2 * 60e3)).j.email.konfig;
  expect(k).toEqual({ clientIdVorhanden: true, clientIdFormat: true, clientIdBereinigt: true, clientIdSiehtAusWieSecret: false, clientSecretVorhanden: true, clientSecretFormat: true, clientSecretBereinigt: true, clientSecretSiehtAusWieId: false });
  // Diagnose enthält keine Teile der Zugangsdaten
  const roh = JSON.stringify(k);
  for (const teil of ["123456789012", "abcdefghijklmnop", "GOCSPX", "attrappe"]) expect(roh).not.toContain(teil);
  // der laufende Abruf nutzt ebenfalls die bereinigten Werte
  await runCron(s.deps, { now: T0 + 3 * 60e3 });
  const erneuern = s.g.calls.filter((c) => c.url === GMAIL.tokenUrl).pop();
  expect(new URLSearchParams(erneuern.body).get("client_secret")).toBe(ENV.GOOGLE_CLIENT_SECRET);
});

test("1.3.2: Client-ID im falschen Format (verkürzt, vertauscht mit dem Secret) – kein Aufruf bei Google, verständlicher Hinweis ohne Werte", async () => {
  for (const [falsch, text] of [
    [ENV.GOOGLE_CLIENT_ID.slice(0, 30), "nicht das erwartete Format"], // abgeschnitten
    ["vivalink-management-ai", "nicht das erwartete Format"], // Projekt-ID statt Client-ID
    [ENV.GOOGLE_CLIENT_SECRET, "offenbar das Client-Secret"], // vertauscht
  ]) {
    const s = await setup({ ...ENV, GOOGLE_CLIENT_ID: falsch });
    const st = await s.call("google/start");
    expect(st.status, falsch).toBe(412);
    expect(st.j.error).toContain(text);
    expect(st.j.error).not.toContain(falsch);
    expect(st.j.url).toBeUndefined();
    expect(s.g.calls).toEqual([]);
    const em = (await s.call("status")).j.email;
    expect(em.bereit).toBe(true);
    expect(em.konfig.clientIdFormat).toBe(false);
    expect(JSON.stringify(em)).not.toContain(falsch);
    const log = (await s.call("protokoll")).j.eintraege;
    expect(log.map((e) => e.was)).toContain("Google-Zustimmung nicht gestartet: Client-ID hat nicht das erwartete Format");
    expect(JSON.stringify(log)).not.toContain(falsch);
  }
});

/* 1.3.3: datensparsame Diagnose des Code-Austauschs (Fehlerbild 07.12.2026: Zustimmung erteilt, danach „Verbindung fehlgeschlagen“) */
async function tauschFall(s, code = "gut") {
  const st = await s.call("google/start");
  expect(st.status).toBe(200);
  const r = await s.rueckruf({ state: stateAus(st.j.url), code }, T0 + 60e3);
  const log = (await s.call("protokoll", {}, T0 + 2 * 60e3)).j.eintraege.filter((e) => e.was === "Google-Zustimmung fehlgeschlagen");
  return { st, r, log, alles: JSON.stringify(log) + r.body + (await s.roh()) };
}
const GEHEIM = ["GOCSPX", "attrappe", "123456789012", "abcdefghijklmnop", "4/0Geheimcode", "max.muster@", "Unauthorized"];

test("1.3.3: falsches Client-Secret → Fehlercode invalid_client (HTTP 401) in Seite und Protokoll, ohne Werte, nichts gespeichert", async () => {
  const s = await setup({ ...ENV, GOOGLE_CLIENT_SECRET: "GOCSPX-anderes_secret_falsch_0" });
  const f = await tauschFall(s, "4/0Geheimcode");
  expect(f.r.status).toBe(502);
  expect(f.r.body).toContain("Fehlercode: HTTP 401 invalid_client");
  expect(f.r.body).toContain("Client-Secret");
  expect(f.log).toHaveLength(1);
  expect(f.log[0].grund).toBe("HTTP 401 invalid_client Secret-Format ok");
  for (const t of GEHEIM) expect(f.alles, t).not.toContain(t);
  expect((await s.call("status", {}, T0 + 3 * 60e3)).j.email.verbunden).toBe(false);
});

test("1.3.3: abgelaufener Code (invalid_grant), Weiterleitung falsch, unbekannter Fehler mit Text, unlesbare Antwort, Netzfehler – nur feste Codes", async () => {
  const faelle = [
    [() => new Response('{"error":"invalid_grant","error_description":"Bad Request"}', { status: 400 }), "HTTP 400 invalid_grant", "abgelaufen"],
    [() => new Response('{"error":"redirect_uri_mismatch"}', { status: 400 }), "HTTP 400 redirect_uri_mismatch", "Weiterleitungsadresse"],
    [() => new Response('{"error":"max.muster@ beliebiger Text","error_description":"max.muster@"}', { status: 400 }), "HTTP 400 sonstiger", "unerwartet"],
    [() => new Response("<html>max.muster@</html>", { status: 500 }), "HTTP 500 unlesbar", "unerwartet"],
    [() => new Response("{}", { status: 403 }), "HTTP 403 ohne_code", "unerwartet"],
    [() => { throw new Error("connect ECONNRESET max.muster@"); }, "netz", "nicht erreichbar"],
    [() => new Response("kein json max.muster@", { status: 200 }), "HTTP 200", "unerwartet"],
  ];
  for (const [antwort, grund, hinweis] of faelle) {
    const s = await setup();
    s.g.tausch = antwort;
    const f = await tauschFall(s, "4/0Geheimcode");
    expect(f.r.status, grund).toBe(502);
    expect(f.log[0].grund, grund).toBe(grund);
    expect(f.r.body, grund).toContain("Fehlercode: " + grund + ".");
    expect(f.r.body, grund).toContain(hinweis);
    for (const t of GEHEIM) expect(f.alles, grund + " / " + t).not.toContain(t);
  }
});

test("1.3.3: Weiterleitungsadresse beim Code-Austausch ist exakt dieselbe wie bei der Zustimmung; kein PKCE, Secret nur im Austausch", async () => {
  const s = await setup();
  const st = await s.call("google/start");
  const auth = new URL(st.j.url);
  expect(auth.searchParams.get("client_secret")).toBeNull();
  const r = await s.rueckruf({ state: stateAus(st.j.url), code: "gut" }, T0 + 60e3);
  expect(r.status).toBe(200);
  const p = new URLSearchParams(s.g.calls.find((c) => c.url === GMAIL.tokenUrl).body);
  expect(p.get("redirect_uri")).toBe(auth.searchParams.get("redirect_uri"));
  expect(p.get("client_id")).toBe(auth.searchParams.get("client_id"));
  expect(p.get("grant_type")).toBe("authorization_code");
  expect(p.get("client_secret")).toBe(ENV.GOOGLE_CLIENT_SECRET);
  expect([...p.keys()].sort()).toEqual(["client_id", "client_secret", "code", "grant_type", "redirect_uri"]);
});
