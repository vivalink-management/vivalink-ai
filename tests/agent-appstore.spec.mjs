// Agent 1.3.0: Supabase-Verfügbarkeit, iOS-App im App Store (öffentliche Abfrage bei Apple) und Einordnung von E-Mails
// von Apple/Google Play. Sichert: ohne Eintrag kein Abruf; nur zulässige Adressen; App Store einmal täglich, Störung erst
// nach 2 Abfragen in Folge ohne Treffer, Drosselung/Ausfall bei Apple ist keine Störung; Hinweise bei neuer Version und
// gesunkener Bewertung ohne Doppelung; Store-E-Mails als Technik-Vorgang mit Verweis auf die Konsole (nie auf Links).
// Nur künstliche Daten und Adressen, keine echten Server.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, alleZiele, supabaseZiel, appStoreKennung, appStoreFehlerArt, APPSTORE_LOOKUP, APPSTORE_SEITE, AGENT_VERSION, sha256hex } from "../server/agent-core.mjs";
import { emailMeta, emailVorgaenge, storeArt } from "../server/connectors.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";
// Absender „Name <lokal@domain>“ aus Teilen: öffentliche Systemabsender von Apple/Google bzw. künstliche Beispiele, keine
// personenbezogenen Daten. So bleibt die Prüfung auf E-Mail-Adressen im Code (npm run check:sensitive) unverändert streng.
const von = (name, lokal, domain) => name + " <" + lokal + "@" + domain + ">";

const VID = "a".repeat(32),
  TOK = "b".repeat(64);
const T0 = Date.UTC(2026, 11, 8, 1, 0, 0); // vor der Gesundheitscheck-Stunde
const H = 3600e3;
const SB = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/management-kpis/version";

function treffer(version = "1.4.0", bewertung = 4.7, anzahl = 120) {
  return JSON.stringify({ resultCount: 1, results: [{ version, currentVersionReleaseDate: "2026-11-30T10:00:00Z", averageUserRating: bewertung, userRatingCount: anzahl, trackName: "GEHEIMER-NAME", description: "GEHEIMER-TEXT" }] });
}
function netz() {
  const calls = [];
  let apple = [200, treffer()];
  let supa = [200, '{"format":"vivalink-kpis-version","build":"x"}'];
  let seite = [503, ""]; // öffentliche Store-Seite (Gegenprobe ab 1.5.1)
  const f = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", ua: init.headers && init.headers["user-agent"] });
    if (url.startsWith(APPSTORE_LOOKUP)) {
      if (apple === "aus") throw new Error("getaddrinfo ENOTFOUND");
      return new Response(apple[1], { status: apple[0] });
    }
    if (url.startsWith(APPSTORE_SEITE)) {
      calls.at(-1).redirect = init.redirect;
      if (seite === "aus") throw new Error("getaddrinfo ENOTFOUND");
      return new Response(seite[1], { status: seite[0] });
    }
    if (url === SB) return new Response(supa[1], { status: supa[0] });
    return new Response("", { status: 404 });
  };
  f.calls = calls;
  f.apple = (x) => (apple = x);
  f.supa = (x) => (supa = x);
  f.seite = (x) => (seite = x);
  return f;
}
async function setup(env0) {
  const env = { AGENT_OWNER: await sha256hex("agent:" + VID), ...env0 };
  const db = sqliteD1();
  await d1Store(db).put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const net = netz();
  const deps = { store: agentStore(sqliteD1()), vaultStore: readOnlyVault(db), env, fetch: net, connectors: {} };
  const call = (what, body = {}, now = T0) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  return { deps, call, net };
}
const offen = async (call, now) => (await call("eingang", {}, now)).j.items;

test("Version 1.5.1", () => {
  expect(AGENT_VERSION).toBe("1.21.0"); // 1.21.0, 1.20.0, 1.19.0, 1.18.0, 1.17.0, 1.16.0, 1.15.0, 1.14.0, 1.13.0, 1.6.0, 1.6.1, 1.7.0, 1.8.0, 1.8.1, 1.9.0, 1.10.0, 1.11.0, 1.12.0: App-Store-Teil unverändert
});

test("Supabase-Adresse: nur HTTPS auf <projekt>.supabase.co/functions/v1/, ohne Zugangsdaten und Parameter", () => {
  expect(supabaseZiel({})).toBe(null);
  expect(supabaseZiel({ SUPABASE_PRUEFADRESSE: "" })).toBe(null);
  for (const falsch of [
    "http://abcdefghijklmnopqrst.supabase.co/functions/v1/x",
    "https://abcdefghijklmnopqrst.supabase.co/rest/v1/kunden",
    "https://abcdefghijklmnopqrst.supabase.co/functions/v1/x?apikey=geheim",
    `https://nutzer:pw@${"abcdefghijklmnopqrst"}.supabase.co/functions/v1/x`,
    "https://supabase.co.example.org/functions/v1/x",
    "https://abcdefghijklmnopqrst.supabase.co.example.org/functions/v1/x",
    "keine-adresse",
  ])
    expect(supabaseZiel({ SUPABASE_PRUEFADRESSE: falsch }), falsch).toBe(null);
  expect(supabaseZiel({ SUPABASE_PRUEFADRESSE: SB })).toMatchObject({ key: "supabase", url: SB });
  // zusätzlich zu den (höchstens 4) Web-Adressen
  const z = alleZiele({ UEBERWACHUNG: "A=https://a.example.org,B=https://b.example.org,C=https://c.example.org,D=https://d.example.org", SUPABASE_PRUEFADRESSE: SB });
  expect(z.map((x) => x.key).at(-1)).toBe("supabase");
  expect(z.length).toBe(5);
});

test("Supabase: im Erreichbarkeits-Takt nur GET ohne Schlüssel; Störung erst nach 2 Fehlschlägen, behoben nach Erfolg", async () => {
  const { deps, call, net } = await setup({ SUPABASE_PRUEFADRESSE: SB });
  net.supa([503, "weg"]);
  await runCron(deps, { now: T0 });
  expect((await offen(call, T0)).length).toBe(0); // ein Fehlschlag allein meldet nichts
  await runCron(deps, { now: T0 + 3 * H + 60e3 });
  const st = (await offen(call, T0 + 3 * H + 60e3)).find((i) => /Supabase/.test(i.titel));
  expect(st).toBeTruthy();
  expect(st.sev).toBe(3);
  expect(st.detail).toMatch(/status\.supabase\.com/);
  const sb = net.calls.filter((c) => c.url === SB);
  expect(sb.length).toBe(2);
  expect(sb.every((c) => c.method === "GET" && /^vivalink-agent\//.test(c.ua))).toBe(true);
  net.supa([200, "{}"]);
  await runCron(deps, { now: T0 + 6 * H + 2 * 60e3 });
  expect((await offen(call, T0 + 6 * H + 2 * 60e3)).some((i) => /Supabase/.test(i.titel))).toBe(false);
});

test("App-Store-Kennung: nur numerische ID oder Bundle-ID; ohne Eintrag kein Abruf bei Apple und kein Protokolleintrag", async () => {
  expect(appStoreKennung({})).toBe(null);
  expect(appStoreKennung({ APPSTORE_IOS: "123456789" })).toEqual({ id: "123456789" });
  expect(appStoreKennung({ APPSTORE_IOS: "me.vivalink.app" })).toEqual({ bundleId: "me.vivalink.app" });
  for (const falsch of ["https://apps.apple.com/app/id123", "123", "me.vivalink.app&country=us", "a b", "x"]) expect(appStoreKennung({ APPSTORE_IOS: falsch }), falsch).toBe(null);
  const { deps, call, net } = await setup({});
  await runCron(deps, { now: T0 });
  await runCron(deps, { now: T0 + 25 * H });
  expect(net.calls.some((c) => c.url.startsWith(APPSTORE_LOOKUP))).toBe(false);
  const prot = (await call("protokoll", { seit: 0 }, T0 + 25 * H)).j.eintraege;
  expect(prot.some((e) => /App Store/.test(e.was || ""))).toBe(false);
  expect((await call("status", {}, T0 + 25 * H)).j.appstore).toBe(null);
});

test("App Store: einmal täglich, nur Version/Bewertung gespeichert; Störung erst nach 2× kein Treffer; Drosselung ist keine Störung", async () => {
  const { deps, call, net } = await setup({ APPSTORE_IOS: "123456789" });
  await runCron(deps, { now: T0 });
  await runCron(deps, { now: T0 + 15 * 60e3 }); // noch kein Tag vergangen → kein zweiter Abruf
  const apple = () => net.calls.filter((c) => c.url.startsWith(APPSTORE_LOOKUP));
  expect(apple().length).toBe(1);
  const u = new URL(apple()[0].url);
  expect(u.searchParams.get("id")).toBe("123456789");
  expect(u.searchParams.get("country")).toBe("de");
  // ab 1.5.1: ohne entity/limit (damit lehnt Apple Abrufe aus dem Cloudflare-Netz mit 403 ab)
  expect([...u.searchParams.keys()].sort()).toEqual(["country", "id"]);
  expect(apple()[0].method).toBe("GET");
  const st = (await call("status", {}, T0 + H)).j.appstore;
  expect(st).toMatchObject({ gefunden: true, version: "1.4.0", bewertung: 4.7, bewertungen: 120 });
  expect(JSON.stringify(st)).not.toMatch(/GEHEIM/); // keine Beschreibungen o. Ä. gespeichert

  // Apple lehnt ab (403) und die Store-Seite ist gestört bzw. Apple ist nicht erreichbar → nur vermerkt, keine Störung, Stand bleibt
  net.apple([403, "Forbidden"]);
  net.seite([503, ""]);
  await runCron(deps, { now: T0 + 25 * H });
  net.apple("aus");
  await runCron(deps, { now: T0 + 49 * H });
  expect((await offen(call, T0 + 49 * H)).length).toBe(0);
  expect((await call("status", {}, T0 + 49 * H)).j.appstore).toMatchObject({ version: "1.4.0", abfrage: expect.stringMatching(/nicht möglich/) });

  // kein Treffer: erst beim zweiten Mal in Folge eine Störung, ohne Doppelung
  net.apple([200, '{"resultCount":0,"results":[]}']);
  await runCron(deps, { now: T0 + 73 * H });
  expect((await offen(call, T0 + 73 * H)).length).toBe(0);
  await runCron(deps, { now: T0 + 97 * H });
  await runCron(deps, { now: T0 + 121 * H });
  const fehlt = (await offen(call, T0 + 121 * H)).filter((i) => /nicht auffindbar/.test(i.titel));
  expect(fehlt.length).toBe(1);
  expect(fehlt[0].sev).toBe(3);
  // wieder auffindbar → erledigt
  net.apple([200, treffer()]);
  await runCron(deps, { now: T0 + 145 * H });
  expect((await offen(call, T0 + 145 * H)).some((i) => /nicht auffindbar/.test(i.titel))).toBe(false);
});

test("App Store vor dem öffentlichen Start (nie gefunden): kein Treffer ist keine Störung; erster Fund → einmaliger Hinweis; danach Verschwinden = Störung", async () => {
  const { deps, call, net } = await setup({ APPSTORE_IOS: "123456789" });
  net.apple([200, '{"resultCount":0,"results":[]}']);
  for (let i = 0; i < 5; i++) await runCron(deps, { now: T0 + i * 24 * H + i * 60e3 });
  expect((await offen(call, T0 + 5 * 24 * H)).length).toBe(0);
  const st = (await call("status", {}, T0 + 5 * 24 * H)).j;
  expect(st.appstore).toMatchObject({ gefunden: false, jeGefunden: false });
  expect(st.aufgaben.appstore.ergebnis).toMatch(/Start ausstehend, von Apple bestätigt\) – keine Störung/);
  // Veröffentlichung durch Apple → einmaliger Hinweis
  net.apple([200, treffer()]);
  await runCron(deps, { now: T0 + 6 * 24 * H });
  await runCron(deps, { now: T0 + 7 * 24 * H });
  const erst = (await offen(call, T0 + 7 * 24 * H)).filter((i) => /jetzt öffentlich im App Store/.test(i.titel));
  expect(erst.length).toBe(1);
  expect(erst[0].sev).toBe(1);
  // danach zweimal kein Treffer → Störung
  net.apple([200, '{"resultCount":0,"results":[]}']);
  await runCron(deps, { now: T0 + 8 * 24 * H });
  await runCron(deps, { now: T0 + 9 * 24 * H });
  expect((await offen(call, T0 + 9 * 24 * H)).filter((i) => /nicht auffindbar/.test(i.titel)).length).toBe(1);
});

test("App Store: Hinweis bei neuer Version (einmal) und bei deutlich gesunkener Bewertung", async () => {
  const { deps, call, net } = await setup({ APPSTORE_IOS: "me.vivalink.app", APPSTORE_LAND: "at" });
  await runCron(deps, { now: T0 });
  expect(new URL(net.calls[0].url).searchParams.get("bundleId")).toBe("me.vivalink.app");
  expect(new URL(net.calls[0].url).searchParams.get("country")).toBe("at");
  net.apple([200, treffer("1.5.0", 4.6, 125)]); // kleine Schwankung der Bewertung → kein Hinweis
  await runCron(deps, { now: T0 + 25 * H });
  await runCron(deps, { now: T0 + 49 * H });
  let items = await offen(call, T0 + 49 * H);
  expect(items.filter((i) => /Neue iOS-Version im App Store: 1\.5\.0/.test(i.titel)).length).toBe(1);
  expect(items.some((i) => /Bewertung/.test(i.titel))).toBe(false);
  net.apple([200, treffer("1.5.0", 4.2, 140)]);
  await runCron(deps, { now: T0 + 73 * H });
  items = await offen(call, T0 + 73 * H);
  const b = items.find((i) => /Bewertung der iOS-App gesunken/.test(i.titel));
  expect(b).toBeTruthy();
  expect(b.detail).toMatch(/4\.6 → 4\.2/);
  expect(b.detail).toMatch(/antwortet nicht/);
});

test("Not-Aus verhindert die Abfragen bei Apple und Supabase", async () => {
  const { deps, call, net } = await setup({ APPSTORE_IOS: "123456789", SUPABASE_PRUEFADRESSE: SB });
  let e = (await call("einstellungen")).j;
  await call("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, notaus: true } });
  await runCron(deps, { now: T0 });
  expect(net.calls.length).toBe(0);
});

const mail = (from, subject, labelIds = ["INBOX", "UNREAD"]) => ({ id: "m" + Math.abs([...(from + subject)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)), labelIds, internalDate: String(T0), payload: { headers: [{ name: "From", value: from }, { name: "Subject", value: subject }] } });

test("E-Mails von Apple und Google Play: kritisch vs. Status; Werbung, Spam und fremde Absender unverändert", () => {
  const k = (from, s, l) => emailMeta(mail(from, s, l)).kategorie;
  expect(k(von("App Store Connect", "no_reply", "email.apple.com"), "Your submission was rejected")).toBe("appstore_kritisch");
  expect(k(von("App Store Connect", "no_reply", "email.apple.com"), "The status of your app has changed to Ready for Distribution")).toBe("appstore");
  expect(k(von("Apple Developer", "developer", "insideapple.apple.com"), "Program License Agreement updated – action required")).toBe("appstore_kritisch");
  expect(k(von("Google Play Console", "no-reply-googleplay-developer", "google.com"), "Policy violation: action required for your app")).toBe("appstore_kritisch");
  expect(k(von("Google Play Console", "no-reply-googleplay-developer", "google.com"), "Your update is live")).toBe("appstore");
  // andere Google-Nachrichten bleiben, wie sie waren
  expect(k(von("Google", "no-reply", "accounts.google.com"), "Security alert")).toBe("system");
  // Werbung von Apple ist nur bei kritischem Betreff ein Vorgang; Spam/Papierkorb nie
  expect(k(von("Apple", "news", "insideapple.apple.com"), "Neu: Entdecke die Apps des Jahres", ["INBOX", "CATEGORY_PROMOTIONS"])).toBe("werbung");
  expect(k(von("App Store Connect", "no_reply", "email.apple.com"), "Your submission was rejected", ["SPAM"])).toBe("system");
  // Fälschung mit ähnlicher Domain zählt nicht als Apple
  expect(k(von("App Store", "no_reply", "apple.com.example.org"), "Your app was removed")).not.toMatch(/^appstore/);
  expect(storeArt({ from: "x@example.org", domain: "example.org", betreff: "App Store rejected" })).toBe(null);
});

test("Store-E-Mails als Technik-Vorgang mit Frist, Verweis auf die Konsole, ohne Links und ohne Aktion", () => {
  const metas = [mail(von("App Store Connect", "no_reply", "email.apple.com"), "Your submission was rejected"), mail(von("App Store Connect", "no_reply", "email.apple.com"), "Status changed: Ready for Distribution"), mail(von("Apple", "news", "insideapple.apple.com"), "Newsletter", ["CATEGORY_PROMOTIONS"])].map((m) => emailMeta(m));
  const { items, zaehler } = emailVorgaenge(metas, { now: T0 });
  expect(zaehler).toMatchObject({ appstore_kritisch: 1, appstore: 1, werbung: 1 });
  expect(items.length).toBe(2);
  const krit = items.find((i) => i.sev === 3);
  expect(krit).toMatchObject({ area: "technik", action: null, extern: true, due: T0 + 24 * H });
  expect(krit.titel).toMatch(/Handlung nötig/);
  expect(krit.detail).toMatch(/App Store Connect bzw\. der Play Console/);
  expect(krit.detail).not.toMatch(/https?:/);
  expect(items.find((i) => i.sev === 1)).toMatchObject({ area: "technik", due: null });
});

// ab 1.5.1: Apple beantwortet Abrufe aus dem Cloudflare-Netz für unveröffentlichte Apps mit 403 statt „0 Treffer“
test("App Store 1.5.1: 403 von der Suche → Gegenprobe über die Store-Seite; 404 = bestätigt nicht im Store (vor dem Start keine Störung)", async () => {
  const { deps, call, net } = await setup({ APPSTORE_IOS: "123456789" });
  net.apple([403, ""]);
  net.seite([404, ""]);
  for (let i = 0; i < 3; i++) await runCron(deps, { now: T0 + i * 24 * H + i * 60e3 });
  const seiten = net.calls.filter((c) => c.url.startsWith(APPSTORE_SEITE));
  expect(seiten.length).toBe(3); // genau eine Gegenprobe je Tag, keine Wiederholung bei bestätigter Antwort
  expect(seiten[0].url).toBe(APPSTORE_SEITE + "de/app/id123456789");
  expect(seiten[0].redirect).toBe("manual");
  expect(seiten[0].method).toBe("GET");
  const st = (await call("status", {}, T0 + 3 * 24 * H)).j;
  expect(st.appstore).toMatchObject({ abfrage: "ok", abfrageArt: "ok", weg: "Store-Seite", gefunden: false, jeGefunden: false });
  expect(st.aufgaben.appstore.ergebnis).toMatch(/Start ausstehend, von Apple bestätigt\) – keine Störung/);
  expect((await offen(call, T0 + 3 * 24 * H)).length).toBe(0);
  // Veröffentlichung: Store-Seite leitet weiter (301) → gefunden, einmaliger Hinweis, Version noch unbekannt
  net.seite([301, ""]);
  await runCron(deps, { now: T0 + 4 * 24 * H });
  const erst = (await offen(call, T0 + 4 * 24 * H)).filter((i) => /jetzt öffentlich/.test(i.titel));
  expect(erst.length).toBe(1);
  expect(erst[0].titel).toMatch(/Version noch unbekannt/);
  // danach liefert die Suche Daten → Version wird übernommen, kein zweiter Erstfund-Hinweis
  net.apple([200, treffer("1.0.0")]);
  await runCron(deps, { now: T0 + 5 * 24 * H });
  expect((await call("status", {}, T0 + 5 * 24 * H)).j.appstore).toMatchObject({ gefunden: true, version: "1.0.0", weg: "Suche" });
  expect((await offen(call, T0 + 5 * 24 * H)).filter((i) => /jetzt öffentlich/.test(i.titel)).length).toBe(1);
  // Entfernung: Suche 403 + Seite 404 zweimal in Folge → Störung (einmal)
  net.apple([403, ""]);
  net.seite([404, ""]);
  await runCron(deps, { now: T0 + 6 * 24 * H });
  expect((await offen(call, T0 + 6 * 24 * H)).filter((i) => /nicht auffindbar/.test(i.titel)).length).toBe(0);
  await runCron(deps, { now: T0 + 7 * 24 * H });
  await runCron(deps, { now: T0 + 8 * 24 * H });
  expect((await offen(call, T0 + 8 * 24 * H)).filter((i) => /nicht auffindbar/.test(i.titel)).length).toBe(1);
});

test("App Store 1.5.1: Einordnung der Fehlerarten; vorübergehende Fehler → höchstens 3 Versuche pro Tag, kein Stand-Verlust, Hinweis erst nach 3 Tagen", async () => {
  expect(appStoreFehlerArt({ status: 0, error: "Zeitüberschreitung" })).toBe("nicht_erreichbar");
  expect(appStoreFehlerArt({ status: 429 })).toBe("nicht_erreichbar");
  expect(appStoreFehlerArt({ status: 502 })).toBe("nicht_erreichbar");
  expect(appStoreFehlerArt({ status: 400 })).toBe("fehlerhaft");
  expect(appStoreFehlerArt({ status: 0, error: "Grenze Unteranfragen" })).toBe("aufgeschoben");
  const { deps, call, net } = await setup({ APPSTORE_IOS: "123456789" });
  await runCron(deps, { now: T0 }); // gefunden, Version 1.4.0
  net.apple([503, ""]);
  const anz = () => net.calls.filter((c) => c.url.startsWith(APPSTORE_LOOKUP)).length;
  const D1 = T0 + 24 * H;
  for (let i = 0; i < 24; i++) await runCron(deps, { now: D1 + i * 15 * 60e3 }); // 6 Stunden im Cron-Takt
  expect(anz()).toBe(1 + 3); // erster Fehlschlag + 2 Wiederholungen im Stundenabstand, dann Ruhe bis zum nächsten Tag
  let st = (await call("status", {}, D1 + 12 * H)).j;
  expect(st.appstore).toMatchObject({ gefunden: true, version: "1.4.0", abfrageArt: "nicht_erreichbar" });
  expect(st.aufgaben.appstore.ergebnis).toMatch(/vorübergehend nicht erreichbar/);
  expect((await offen(call, D1 + 12 * H)).length).toBe(0);
  // ungültige Antwort (fehlerhaft) über mehrere Tage → ein Hinweis (sev 1) ab Tag 3, keine Störung, keine Doppelung
  net.apple([200, "<html>kein JSON</html>"]);
  for (let t = 2; t <= 5; t++) await runCron(deps, { now: T0 + t * 24 * H + t * 60e3 });
  st = (await call("status", {}, T0 + 5 * 24 * H + H)).j;
  expect(st.appstore.abfrageArt).toBe("fehlerhaft");
  const h = (await offen(call, T0 + 5 * 24 * H + H)).filter((i) => /App-Store-Abfrage seit/.test(i.titel));
  expect(h.length).toBe(1);
  expect(h[0].sev).toBe(1);
  expect((await offen(call, T0 + 5 * 24 * H + H)).some((i) => /nicht auffindbar/.test(i.titel))).toBe(false);
  // wieder gültig → Hinweis erledigt, Fehlerzeitraum zurückgesetzt
  net.apple([200, treffer()]);
  await runCron(deps, { now: T0 + 6 * 24 * H });
  expect((await offen(call, T0 + 6 * 24 * H)).some((i) => /App-Store-Abfrage seit/.test(i.titel))).toBe(false);
  expect((await call("status", {}, T0 + 6 * 24 * H)).j.appstore.fehlerSeit).toBeUndefined();
});

test("App Store 1.5.1: Bundle-ID ohne gültige Antwort → keine Gegenprobe (nur mit numerischer ID möglich), keine Störung", async () => {
  const { deps, call, net } = await setup({ APPSTORE_IOS: "me.beispiel.app" });
  net.apple([403, ""]);
  await runCron(deps, { now: T0 });
  expect(net.calls.some((c) => c.url.startsWith(APPSTORE_SEITE))).toBe(false);
  expect((await call("status", {}, T0 + H)).j.appstore).toMatchObject({ abfrageArt: "fehlerhaft" });
  expect((await offen(call, T0 + H)).length).toBe(0);
});

// ab 1.5.1: wiederkehrende Störungen (gleicher Schlüssel, zwischendurch erledigt) werden gekennzeichnet, ohne Doppelung
test("Agent 1.5.1: dieselbe Störung zum 3. Mal in 7 Tagen → als „Wiederkehrend“ gekennzeichnet; nie zwei offene Vorgänge; Schwere unverändert", async () => {
  const { deps, call, net } = await setup({ APPSTORE_IOS: "123456789" });
  const D = 24 * H;
  await runCron(deps, { now: T0 }); // gefunden
  const leer = [200, '{"resultCount":0,"results":[]}'];
  let tag = 1;
  const titel = [];
  for (let runde = 0; runde < 3; runde++) {
    net.apple(leer);
    await runCron(deps, { now: T0 + tag++ * D });
    await runCron(deps, { now: T0 + tag++ * D }); // 2× in Folge → Störung
    const o = (await offen(call, T0 + (tag - 1) * D + H)).filter((i) => /nicht auffindbar/.test(i.titel));
    expect(o.length).toBe(1);
    expect(o[0].sev).toBe(3);
    titel.push(o[0]);
    net.apple([200, treffer()]);
    await runCron(deps, { now: T0 + tag++ * D }); // wieder da → erledigt
    expect((await offen(call, T0 + (tag - 1) * D + H)).some((i) => /nicht auffindbar/.test(i.titel))).toBe(false);
  }
  expect(titel[0].titel).not.toMatch(/Wiederkehrend/);
  expect(titel[1].titel).not.toMatch(/Wiederkehrend/);
  expect(titel[2].titel).toMatch(/^Wiederkehrend \(3× in 7 Tagen\): /);
  expect(titel[2].detail).toMatch(/Ursache liegt vermutlich tiefer/);
});
