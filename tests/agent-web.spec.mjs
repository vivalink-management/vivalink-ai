// Webseiten-Prüfung des Agenten (ab 1.4.0) – nur mit künstlicher Webseite, ohne echte Server.
// Sichert: Adresse nur als Einstellung des Gründers (https, öffentlich, ohne Zugangsdaten), fester Schlüssel „webseite“ (Verlauf
// bleibt beim Domainwechsel), täglich höchstens 4 + 6 GET-Abrufe, keine Seiteninhalte gespeichert, Befunde als Hinweise mit
// vorbereiteter Lösung, defekte Links als Störung (erledigt sich bei Behebung), Domainwechsel nur als Vorschlag – nie DNS.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, sha256hex, normSettings } from "../server/agent-core.mjs";
import { pruefeWebAdresse, analysiereSeite, interneLinks, HEADERS_VORSCHLAG, hstsVorgeladen, BEFUND, webAnbieterAusKopf, webLoesung } from "../server/agent-web.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const VID = "1".repeat(32),
  TOK = "2".repeat(64);
const T0 = Date.UTC(2026, 11, 9, 1, 0, 0);
const NEU = "https://neu.example.invalid/";
const SEITE = (o = {}) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta content="width=device-width, initial-scale=1" name="viewport"/>
<meta content="Lerne neue Leute in deiner Stadt kennen – in kleinen Gruppen, mit echten Gesprächen und ohne Druck." name="description"/>
<title>Beispiel – Neue Leute kennenlernen. Ganz entspannt.</title>${o.kanon ? `<link rel="canonical" href="${o.kanon}">` : ""}
<link href="styles.css" rel="stylesheet"/><script defer src="script.js"></script></head><body>GEHEIMER-SEITENTEXT
<a href="index.html">Start</a><a href="ueber-mich.html">Über mich</a><a href="kontakt.html">Kontakt</a><a href="impressum.html">Impressum</a>
<a href="datenschutz.html">Datenschutz</a><a href="https://extern.example.invalid/x">Extern</a><a href="mailto:a@example.invalid">Mail</a>
<img src="a.png" alt="Gruppe"><img src="b.png" alt=""></body></html>`;

function webseite(o = {}) {
  const w = { calls: [], fehlt: new Set(o.fehlt || ["/sitemap.xml"]), headers: o.headers || {}, kanon: o.kanon || null, httpOk: o.httpOk ?? true };
  w.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    w.calls.push({ url: String(url), method: init.method || "GET", redirect: init.redirect });
    if (u.hostname !== "neu.example.invalid") return new Response("fremd", { status: 599 });
    if (u.protocol === "http:") return w.httpOk ? new Response("<html></html>", { status: 200 }) : new Response("", { status: 301, headers: { location: "https://neu.example.invalid/" } });
    if (w.fehlt.has(u.pathname)) return new Response("nicht da", { status: 404 });
    const r = new Response(u.pathname === "/" || u.pathname === "/index.html" ? SEITE({ kanon: w.kanon }) : "ok", { status: 200, headers: { server: "cloudflare", ...w.headers } });
    Object.defineProperty(r, "url", { value: String(url) });
    return r;
  };
  return w;
}
async function setup(o) {
  const db = sqliteD1();
  await d1Store(db).put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const w = webseite(o);
  const agentDb = sqliteD1();
  const deps = { store: agentStore(agentDb), vaultStore: readOnlyVault(db), env: { AGENT_OWNER: await sha256hex("agent:" + VID), EIGENE_DOMAINS: "vivalink.example" }, fetch: w.fetch, connectors: {} };
  const call = (what, body = {}, now = T0) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const setze = async (url, now = T0) => {
    const e = (await call("einstellungen", {}, now)).j;
    return call("einstellungen", { ver: e.ver, neu: { ...e.einstellungen, webseite: url } }, now);
  };
  const roh = async () => JSON.stringify(await agentDb.prepare("SELECT * FROM ag_meta").all()) + JSON.stringify(await agentDb.prepare("SELECT * FROM ag_log").all());
  const offen = async (now) => (await call("eingang", {}, now)).j.items;
  return { deps, call, setze, w, roh, offen };
}

test("Adresse der Webseite: nur https, öffentlich, ohne Zugangsdaten/Parameter; ungültig → 400 ohne Änderung", async () => {
  expect(pruefeWebAdresse("https://vivalink-webseite.hidden-art-0326.workers.dev")).toEqual({ ok: true, url: "https://vivalink-webseite.hidden-art-0326.workers.dev/" });
  expect(pruefeWebAdresse("https://www.vivalink.me/")).toEqual({ ok: true, url: "https://www.vivalink.me/" });
  expect(pruefeWebAdresse("")).toEqual({ ok: true, url: null });
  for (const x of ["http://www.vivalink.me/", "https://user:pw@example.invalid/", "https://www.vivalink.me/?token=1", "https://localhost/", "https://192.168.1.1/", "kein url", "https://www.vivalink.me/#a"]) expect(pruefeWebAdresse(x).ok, x).toBe(false);
  expect(normSettings({ webseite: "http://x.example" }).webseite).toBeNull();
  const s = await setup();
  const r = await s.setze("http://neu.example.invalid/");
  expect(r.status).toBe(400);
  expect(r.j.error).toContain("https");
  expect((await s.call("einstellungen")).j.einstellungen.webseite).toBeNull();
  await runCron(s.deps, { now: T0 + 60e3 });
  expect(s.w.calls).toEqual([]); // ohne Adresse kein Abruf
});

test("Analyse: fehlende Sicherheits-Kopfzeilen, http ohne Weiterleitung, fehlende Hauptadresse/Sitemap erkannt; vorhandene Angaben nicht bemängelt", async () => {
  const start = { status: 200, text: SEITE(), headers: {}, url: NEU };
  const a = analysiereSeite({ url: NEU, start, http: { status: 200 }, robots: 200, sitemap: 404, links: [] });
  expect(a.sicherheit.sort()).toEqual(["http_ohne_weiterleitung", "kein_hsts", "kein_nosniff", "kein_rahmenschutz", "keine_csp", "keine_referrer_policy"].sort());
  expect(a.inhalt.sort()).toEqual(["keine_kanonische_adresse", "keine_sitemap", "keine_vorschau_daten"].sort());
  expect(a.technik).toEqual([]);
  // alles vorhanden → keine Sicherheitsbefunde
  const gut = { "strict-transport-security": "max-age=31536000", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'self'; frame-ancestors 'none'", "referrer-policy": "strict-origin-when-cross-origin" };
  expect(analysiereSeite({ url: NEU, start: { ...start, headers: gut }, http: { status: 301, location: NEU }, robots: 200, sitemap: 200 }).sicherheit).toEqual([]);
  // gemischte Inhalte und Bilder ohne alt
  const b = analysiereSeite({ url: NEU, start: { ...start, text: '<html><head><title>x</title><script src="http://cdn.example.invalid/a.js"></script></head><img src="c.png"></html>' } });
  expect(b.sicherheit).toContain("gemischte_inhalte");
  expect(b.inhalt).toEqual(expect.arrayContaining(["titel_laenge", "keine_beschreibung", "keine_sprache", "kein_viewport", "bilder_ohne_alt"]));
  // interne Links: nur eigene Herkunft, ohne mailto/extern/Startseite selbst, höchstens 6
  const l = interneLinks(SEITE(), NEU);
  expect(l).toEqual(["https://neu.example.invalid/index.html", "https://neu.example.invalid/ueber-mich.html", "https://neu.example.invalid/kontakt.html", "https://neu.example.invalid/impressum.html", "https://neu.example.invalid/datenschutz.html", "https://neu.example.invalid/styles.css"]);
  // Vorschlag für Cloudflare-Kopfzeilen deckt alle Sicherheitsbefunde (außer Weiterleitung) ab
  const mitVorschlag = Object.fromEntries(HEADERS_VORSCHLAG.split("\n").slice(1).map((z) => z.trim().split(/:\s(.+)/).slice(0, 2)).map(([k, v]) => [k.toLowerCase(), v]));
  expect(analysiereSeite({ url: NEU, start: { ...start, headers: mitVorschlag }, http: { status: 301, location: NEU } }).sicherheit).toEqual([]);
});

test("Täglicher Lauf: nur GET, höchstens 10 Abrufe, Hinweise mit vorbereiteter Lösung, keine Seiteninhalte gespeichert, einmal pro Tag", async () => {
  const s = await setup();
  expect((await s.setze("https://neu.example.invalid")).status).toBe(200);
  await runCron(s.deps, { now: T0 + 60e3 });
  const pruef = s.w.calls.filter((c) => c.redirect === "manual" || /robots|sitemap|\.html|\.css|\.js$/.test(c.url));
  expect(pruef.length).toBeGreaterThan(0);
  expect(s.w.calls.every((c) => c.method === "GET")).toBe(true);
  expect(s.w.calls.every((c) => new URL(c.url).hostname === "neu.example.invalid")).toBe(true); // nie eine andere Domain
  expect(s.w.calls.length).toBeLessThanOrEqual(1 + 10); // Erreichbarkeit (1) + Prüfung (höchstens 10)
  const items = await s.offen(T0 + 2 * 60e3);
  const sich = items.find((i) => i.titel.startsWith("Sicherheit der Webseite verbessern"));
  expect(sich.detail).toContain("Strict-Transport-Security: max-age=31536000");
  expect(sich.detail).toContain("Der Agent ändert die Webseite nicht");
  expect(items.find((i) => i.titel.startsWith("Verbesserungsvorschläge Webseite")).detail).toContain("sitemap.xml fehlt");
  expect(items.some((i) => /Defekte Links/.test(i.titel))).toBe(false);
  expect(items.every((i) => !i.action || i.action.type === "hinweis")).toBe(true);
  expect(await s.roh()).not.toContain("GEHEIMER-SEITENTEXT");
  const st = (await s.call("status", {}, T0 + 3 * 60e3)).j;
  expect(st.webseite.url).toBe(NEU);
  expect(st.webseite.pruefung.sicherheit).toContain("kein_hsts");
  expect(st.ueberwachung.ziele[0]).toMatchObject({ key: "webseite", name: "Webseite", ok: true });
  // am selben Tag kein zweiter Prüflauf (Erreichbarkeit alle 3 Std. bleibt)
  const n = s.w.calls.length;
  await runCron(s.deps, { now: T0 + 3.5 * 3600e3 });
  expect(s.w.calls.length - n).toBe(1);
  // keine doppelten Hinweise am Folgetag, solange offen
  await runCron(s.deps, { now: T0 + 25 * 3600e3 });
  expect((await s.offen(T0 + 25 * 3600e3 + 60e3)).filter((i) => i.titel.startsWith("Sicherheit der Webseite")).length).toBe(1);
});

test("Defekter Link → Störung (zählt zum Gesundheitscheck); behoben → erledigt sich von selbst; Sicherheit behoben → Hinweis erledigt", async () => {
  const s = await setup({ fehlt: ["/sitemap.xml", "/kontakt.html"] });
  await s.setze(NEU);
  await runCron(s.deps, { now: T0 + 60e3 });
  const def = (await s.offen(T0 + 2 * 60e3)).find((i) => /Defekte Links/.test(i.titel));
  expect(def.detail).toContain("/kontakt.html (HTTP 404)");
  expect(def.idem).toBe("gesundheit:web_links:webseite");
  // Gründer behebt Link und Sicherheits-Kopfzeilen
  s.w.fehlt.delete("/kontakt.html");
  s.w.headers = { "strict-transport-security": "max-age=31536000", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'self'" };
  s.w.httpOk = false;
  await runCron(s.deps, { now: T0 + 25 * 3600e3 });
  const items = await s.offen(T0 + 25 * 3600e3 + 60e3);
  expect(items.some((i) => /Defekte Links/.test(i.titel))).toBe(false);
  expect(items.some((i) => /Sicherheit der Webseite/.test(i.titel))).toBe(false);
});

test("Domainwechsel: Seite nennt eigene Domain als Hauptadresse → Vorschlag, keine Änderung; Adresse übernehmen behält Verlauf (fester Schlüssel)", async () => {
  const s = await setup({ kanon: "https://www.vivalink.example/" });
  await s.setze(NEU);
  await runCron(s.deps, { now: T0 + 60e3 });
  await runCron(s.deps, { now: T0 + 3.1 * 3600e3 });
  const d = (await s.offen(T0 + 3.2 * 3600e3)).find((i) => /Domainwechsel erkannt/.test(i.titel));
  expect(d.titel).toContain("www.vivalink.example");
  expect(d.detail).toContain("gehört zu den eigenen Domains");
  expect(d.detail).toContain("ändert weder Domain noch DNS");
  expect((await s.call("einstellungen")).j.einstellungen.webseite).toBe(NEU); // nichts automatisch übernommen
  const vorher = (await s.call("status", {}, T0 + 3.3 * 3600e3)).j.ueberwachung.ziele.find((z) => z.key === "webseite");
  expect(vorher.ok).toBe(true);
  // Gründer übernimmt die neue Adresse: Protokoll, gleicher Schlüssel
  const r = await s.setze("https://www.vivalink.example/", T0 + 4 * 3600e3);
  expect(r.status).toBe(200);
  const log = (await s.call("protokoll", {}, T0 + 4 * 3600e3)).j.eintraege.map((e) => e.was);
  expect(log.some((x) => /Webseite: https:\/\/neu\.example\.invalid\/ → https:\/\/www\.vivalink\.example\//.test(x))).toBe(true);
  expect(await s.roh()).toContain('"k":"web:webseite"');
});

test("Ohne eingetragene Webseite bleibt alles wie bisher; Variable UEBERWACHUNG weiter nutzbar; Einstellung ersetzt dortigen Eintrag „Webseite“", async () => {
  const s = await setup();
  s.deps.env.UEBERWACHUNG = "Webseite=https://alt.example.invalid/,Kunden-App=https://app.example.invalid/";
  let z = (await s.call("status")).j.ueberwachung.ziele.map((x) => x.key);
  expect(z).toEqual(["webseite", "kunden-app"]);
  await s.setze(NEU);
  const st = (await s.call("status")).j;
  expect(st.ueberwachung.ziele.map((x) => x.key)).toEqual(["webseite", "kunden-app"]);
  await runCron(s.deps, { now: T0 + 60e3 });
  expect(s.w.calls.some((c) => c.url.includes("alt.example.invalid"))).toBe(false); // alte Adresse wird nicht mehr abgerufen
});

// ab 1.5.1: Einordnung für Endungen auf der HSTS-Preload-Liste (z. B. .dev wie bei workers.dev) und Meta-CSP
test("Analyse 1.5.1: Endung auf der HSTS-Preload-Liste → HSTS und http-Umleitung als „abgedeckt“, kein Befund; andere Endungen unverändert", async () => {
  expect(hstsVorgeladen("https://seite.beispiel.workers.dev/")).toBe(true);
  expect(hstsVorgeladen("https://beispiel.app/")).toBe(true);
  for (const u of ["https://www.beispiel.me/", "https://beispiel.de/", "https://beispiel.com/", "https://dev.beispiel.com/", "kaputt"]) expect(hstsVorgeladen(u), u).toBe(false);
  const DEV = "https://seite.beispiel.workers.dev/";
  const a = analysiereSeite({ url: DEV, start: { status: 200, text: SEITE(), headers: {}, url: DEV }, http: { status: 200 }, robots: 200, sitemap: 404 });
  expect(a.sicherheit.sort()).toEqual(["kein_nosniff", "kein_rahmenschutz", "keine_csp", "keine_referrer_policy"]);
  expect(a.abgedeckt.sort()).toEqual(["http_ohne_weiterleitung", "kein_hsts"]);
  // gleiche Seite unter .me (nicht vorgeladen) → weiterhin echte Befunde
  const ME = "https://www.beispiel.me/";
  const b = analysiereSeite({ url: ME, start: { status: 200, text: SEITE(), headers: {}, url: ME }, http: { status: 200 } });
  expect(b.sicherheit).toEqual(expect.arrayContaining(["kein_hsts", "http_ohne_weiterleitung"]));
  expect(b.abgedeckt).toEqual([]);
  // CSP per <meta http-equiv> zählt als CSP, ersetzt aber nicht den Rahmenschutz (frame-ancestors gilt dort nicht)
  const mitMeta = SEITE().replace("<title>", `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; frame-ancestors 'none'"><title>`);
  const c = analysiereSeite({ url: ME, start: { status: 200, text: mitMeta, headers: {}, url: ME } });
  expect(c.sicherheit).not.toContain("keine_csp");
  expect(c.sicherheit).toContain("kein_rahmenschutz");
});

test("Lauf 1.5.1: geänderte Befunde → Sammel-Vorgang wird aktualisiert (kein veralteter Titel, keine Doppelung); gleiche Befunde → kein neuer Vorgang", async () => {
  const s = await setup();
  await s.setze(NEU);
  await runCron(s.deps, { now: T0 + 60e3 });
  const sich = async (t) => (await s.offen(t)).filter((i) => i.titel.startsWith("Sicherheit der Webseite"));
  let o = await sich(T0 + 2 * 60e3);
  expect(o.length).toBe(1);
  expect(o[0].titel).toMatch(/\(6\)$/);
  expect(o[0].detail).toContain("Gemeinsame Ursache");
  const id1 = o[0].id;
  // Gründer ergänzt zwei Kopfzeilen → am Folgetag ein aktueller Vorgang mit 4 Befunden
  s.w.headers = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" };
  await runCron(s.deps, { now: T0 + 25 * 3600e3 });
  o = await sich(T0 + 25 * 3600e3 + 60e3);
  expect(o.length).toBe(1);
  expect(o[0].titel).toMatch(/\(4\)$/);
  expect(o[0].id).not.toBe(id1);
  expect(o[0].detail).not.toContain("Referrer-Policy fehlt");
  // unverändert → derselbe Vorgang bleibt
  await runCron(s.deps, { now: T0 + 49 * 3600e3 });
  const o2 = await sich(T0 + 49 * 3600e3 + 60e3);
  expect(o2.length).toBe(1);
  expect(o2[0].id).toBe(o[0].id);
  expect((await s.offen(T0 + 49 * 3600e3 + 60e3)).filter((i) => i.titel.startsWith("Verbesserungsvorschläge Webseite")).length).toBe(1);
});

// ab 1.5.2: HSTS ≠ Umleitung; Lösung je Anbieter („_headers“ nur für Cloudflare Pages/Worker mit statischen Dateien)
test("Agent 1.5.2: HSTS und Umleitung getrennt benannt; Lösung je Anbieter (Squarespace ohne _headers, GitHub Pages, Cloudflare)", () => {
  expect(BEFUND.kein_hsts).toContain("HSTS");
  expect(BEFUND.kein_hsts).not.toMatch(/HTTPS wird nicht erzwungen/);
  expect(BEFUND.http_ohne_weiterleitung).toContain("umgeleitet");
  expect(webAnbieterAusKopf({ server: "Squarespace" })).toBe("Squarespace");
  expect(webAnbieterAusKopf({ server: "cloudflare" })).toBe("Cloudflare");
  expect(webAnbieterAusKopf({ "cf-ray": "x" })).toBe("Cloudflare");
  expect(webAnbieterAusKopf({ server: "GitHub.com" })).toBe("GitHub Pages");
  expect(webAnbieterAusKopf({})).toBeNull();
  const alle = ["kein_hsts", "http_ohne_weiterleitung", "kein_nosniff", "keine_csp"];
  const sq = webLoesung("Squarespace", alle);
  expect(sq).toContain("HSTS Secure");
  expect(sq).toMatch(/„_headers“-Datei wirkt dort nicht/);
  expect(sq).not.toContain("X-Content-Type-Options: nosniff"); // keine wirkungslose Datei vorschlagen
  // nur HSTS fehlt (Umleitung vorhanden) → keine Umleitungs-Empfehlung
  const cfNurHsts = webLoesung("Cloudflare", ["kein_hsts"]);
  expect(cfNurHsts).toContain("Nur bei Cloudflare Pages oder einem Worker mit statischen Dateien");
  expect(cfNurHsts).not.toContain("Always Use HTTPS");
  const cfUml = webLoesung("Cloudflare", ["http_ohne_weiterleitung"]);
  expect(cfUml).toContain("Always Use HTTPS");
  expect(cfUml).toContain("HSTS allein ersetzt die Umleitung nicht");
  expect(webLoesung("GitHub Pages", alle)).toContain("Enforce HTTPS");
  expect(webLoesung(null, ["kein_nosniff"])).toContain("Anbieter nicht sicher erkannt");
});
