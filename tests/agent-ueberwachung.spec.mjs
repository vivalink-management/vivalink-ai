// Agent 1.2.0: Überwachung von Webseite und Kunden-App – nur öffentliche Erreichbarkeit, ohne Zugang, mit wenigen Abrufen.
// Sichert: nur eingetragene HTTPS-Adressen (keine Zugangsdaten/Schlüssel), höchstens 4, nur GET, alle 3 Stunden;
// Störung erst nach 2 Fehlschlägen in Folge, ohne Doppelung; behoben nur nach erfolgreicher Prüfung; Not-Aus und Stufe 0
// verhindern Abrufe; ohne Adressen kein Abruf und kein Protokolleintrag; keine Seiteninhalte gespeichert oder gemeldet.
// Nur künstliche Adressen (example.org), keine echten Server.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, webZiele, WEB_MAX, sha256hex, webFehlerArt, WEB_ART } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";

const VID = "a".repeat(32),
  TOK = "b".repeat(64);
const T0 = Date.UTC(2026, 11, 4, 1, 0, 0); // vor der Gesundheitscheck-Stunde → nur die Erreichbarkeit läuft
const WEB = "https://www.example.org/",
  KAPP = "https://app.example.org/start";

function netz(zustand) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", redirect: init.redirect });
    const z = zustand[url];
    if (z === "aus") throw new Error("getaddrinfo ENOTFOUND");
    if (typeof z === "number") return new Response("Fehlerseite", { status: z });
    return new Response(z || "<html>Startseite GEHEIMER-INHALT-123</html>", { status: 200 });
  };
  f.calls = calls;
  return f;
}
async function setup(zustand, env0 = { UEBERWACHUNG: "Webseite=" + WEB + ",Kunden-App=" + KAPP }) {
  const env = { AGENT_OWNER: await sha256hex("agent:" + VID), ...env0 };
  const db = sqliteD1();
  await d1Store(db).put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const net = netz(zustand);
  const deps = { store: agentStore(sqliteD1()), vaultStore: readOnlyVault(db), env, fetch: net, connectors: {} };
  const call = (what, body = {}, now = T0) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  return { deps, call, net };
}
const H = 3600e3;

test("Adressen: nur HTTPS, ohne Zugangsdaten und Schlüssel, eindeutige Namen, höchstens 4", () => {
  expect(webZiele({})).toEqual([]);
  expect(webZiele({ UEBERWACHUNG: "" })).toEqual([]);
  const z = webZiele({
    UEBERWACHUNG: [
      "Webseite=https://www.example.org",
      "Unsicher=http://example.org",
      "Mit Zugang=https://nutzer:pw@example.org",
      "Schlüssel=https://example.org/?token=abc",
      "Kunden-App=https://app.example.org/start?lang=de",
      "Webseite=https://zwei.example.org",
      "<script>=https://example.org",
      "Kaputt=keine-adresse",
      "Status=https://status.example.org",
      "Shop=https://shop.example.org",
      "Fünfte=https://fuenf.example.org",
    ].join(","),
  });
  expect(z.map((x) => x.name)).toEqual(["Webseite", "Kunden-App", "Status", "Shop"]);
  expect(z.length).toBe(WEB_MAX);
  expect(z[1]).toEqual({ key: "kunden-app", name: "Kunden-App", url: "https://app.example.org/start?lang=de" });
});

test("Ohne eingetragene Adressen: kein Abruf, kein Protokolleintrag, Status „nicht eingerichtet“", async () => {
  const { deps, call, net } = await setup({}, {});
  const r = await runCron(deps, { now: T0 });
  expect(r.jobs.map((j) => j.name)).toEqual(["selbstpruefung"]);
  expect(net.calls).toEqual([]);
  expect((await call("status")).j.ueberwachung).toBeNull();
  expect((await call("protokoll")).j.eintraege.filter((e) => /Erreichbarkeit/.test(e.was || ""))).toEqual([]);
});

test("Alle 3 Stunden genau ein GET je Adresse; Status zeigt Antwortzeit und Änderung, keine Seiteninhalte", async () => {
  const z = { [WEB]: "<html>v1</html>", [KAPP]: "<html>App</html>" };
  const { deps, call, net } = await setup(z);
  await runCron(deps, { now: T0 });
  expect(net.calls.map((c) => [c.url, c.method, c.redirect])).toEqual([
    [WEB, "GET", "follow"],
    [KAPP, "GET", "follow"],
  ]);
  for (const m of [15, 30, 60, 120, 165]) await runCron(deps, { now: T0 + m * 60e3 });
  expect(net.calls.length).toBe(2); // innerhalb von 3 Stunden kein weiterer Abruf
  z[WEB] = "<html>v2 GEHEIMER-INHALT-123</html>";
  await runCron(deps, { now: T0 + 3 * H });
  expect(net.calls.length).toBe(4);
  const st = (await call("status", {}, T0 + 3 * H)).j;
  expect(st.ueberwachung.ziele.map((x) => [x.name, x.ok, x.geaendert])).toEqual([
    ["Webseite", true, T0 + 3 * H],
    ["Kunden-App", true, null],
  ]);
  expect(st.ueberwachung.ziele[0].ms).toEqual(expect.any(Number));
  expect(JSON.stringify(st)).not.toContain("GEHEIMER-INHALT");
  expect(JSON.stringify(await call("protokoll", {}, T0 + 3 * H))).not.toContain("GEHEIMER-INHALT");
  expect(st.aufgaben.erreichbarkeit.ergebnis).toBe("alle 2 erreichbar");
});

test("Störung erst nach 2 Fehlschlägen in Folge, ohne Doppelung; behoben erst nach erfolgreicher Prüfung", async () => {
  const z = { [WEB]: "aus", [KAPP]: 503 };
  const { deps, call } = await setup(z);
  await runCron(deps, { now: T0 });
  expect((await call("eingang", {}, T0)).j.items).toEqual([]); // ein Aussetzer ist noch keine Störung
  await runCron(deps, { now: T0 + 3 * H });
  let e = (await call("eingang", {}, T0 + 3 * H)).j.items;
  expect(e.map((i) => i.titel).sort()).toEqual(["Nicht erreichbar: Kunden-App", "Nicht erreichbar: Webseite"]);
  expect(e.find((i) => i.titel.endsWith("Kunden-App")).detail).toContain("HTTP 503 bei 2 Prüfungen in Folge");
  expect(e.find((i) => i.titel.endsWith("Webseite")).detail).toContain("nicht erreichbar");
  // öffentliche Statusabfrage: nur Kennungen, keine Adressen
  const h = JSON.parse((await handleAgent({ method: "GET", path: "/v1/agent/health", now: T0 + 3 * H }, deps)).body);
  expect(h.stoerungen.sort()).toEqual(["web_down:kunden-app", "web_down:webseite"]);
  expect(JSON.stringify(h)).not.toContain("example.org");
  // weiterhin gestört → keine Doppelung
  await runCron(deps, { now: T0 + 6 * H });
  expect((await call("eingang", {}, T0 + 6 * H)).j.items.length).toBe(2);
  // nur die Webseite wieder da → nur sie erledigt, mit Funktionsnachweis im Grund
  z[WEB] = "<html>ok</html>";
  await runCron(deps, { now: T0 + 9 * H });
  e = await call("eingang", {}, T0 + 9 * H);
  expect(e.j.items.map((i) => i.titel)).toEqual(["Nicht erreichbar: Kunden-App"]);
  const erl = e.j.recent.find((i) => i.titel === "Nicht erreichbar: Webseite");
  expect(erl.status).toBe("erledigt");
  expect(erl.grund).toMatch(/^wieder erreichbar \(HTTP 200, \d+ ms\)$/);
});

test("Not-Aus und Stufe „Aus“ für Technik: keine Abrufe; der Agent ändert nie etwas an Webseite oder App", async () => {
  const { deps, call, net } = await setup({});
  let cur = (await call("einstellungen")).j;
  await call("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, notaus: true } });
  await runCron(deps, { now: T0 });
  expect(net.calls).toEqual([]);
  cur = (await call("einstellungen")).j;
  await call("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, notaus: false, levels: { ...cur.einstellungen.levels, technik: 0 } } });
  await runCron(deps, { now: T0 + 3 * H });
  expect(net.calls).toEqual([]);
  cur = (await call("einstellungen")).j;
  await call("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, levels: { ...cur.einstellungen.levels, technik: 1 } } });
  await runCron(deps, { now: T0 + 6 * H });
  expect(net.calls.length).toBe(2);
  expect(net.calls.every((c) => c.method === "GET")).toBe(true);
});

// Agent 1.2.0, Ausbau: Art der Störung (HTTPS/DNS/…), Anbieter (Squarespace ↔ Cloudflare beim Domainwechsel),
// ungewöhnliche Antwortzeit und Weiterleitung auf fremde Domains. Weiterhin nur GET, keine Inhalte gespeichert.
function netz2(zustand) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET" });
    const z = zustand[url] || {};
    if (z.verzoegerung) VERSATZ.ms += z.verzoegerung; // simulierte Antwortzeit ohne echtes Warten
    if (z.fehler) throw new Error(z.fehler);
    const r = new Response(z.text || "<html>ok</html>", { status: z.status || 200, headers: z.server ? { server: z.server } : {} });
    if (z.ziel) Object.defineProperty(r, "url", { value: z.ziel });
    return r;
  };
  f.calls = calls;
  return f;
}
const VERSATZ = { ms: 0 };
async function setup2(zustand, ziele = "Webseite=" + WEB) {
  const s = await setup({}, { UEBERWACHUNG: ziele });
  s.deps.fetch = netz2(zustand);
  return s;
}
test.describe("Ausbau der Überwachung", () => {
  const echt = Date.now;
  test.beforeEach(() => {
    VERSATZ.ms = 0;
    Date.now = () => echt() + VERSATZ.ms;
  });
  test.afterEach(() => {
    Date.now = echt;
  });

  test("Art der Störung: HTTPS/Zertifikat, DNS, Zeitüberschreitung und Serverfehler werden unterschieden", () => {
    expect(webFehlerArt({ status: 526 })).toBe("https");
    expect(webFehlerArt({ status: 525 })).toBe("https");
    expect(webFehlerArt({ status: 0, error: "nicht erreichbar (SSL handshake failed)" })).toBe("https");
    expect(webFehlerArt({ status: 0, error: "nicht erreichbar (certificate has expired)" })).toBe("https");
    expect(webFehlerArt({ status: 0, error: "nicht erreichbar (getaddrinfo ENOTFOUND www.example.org)" })).toBe("dns");
    expect(webFehlerArt({ status: 0, error: "Zeitüberschreitung" })).toBe("zeit");
    expect(webFehlerArt({ status: 503 })).toBe("server");
    expect(webFehlerArt({ status: 404 })).toBe("seite");
    expect(webFehlerArt({ status: 0, error: "nicht erreichbar (ECONNRESET)" })).toBe("netz");
    expect(Object.keys(WEB_ART).sort()).toEqual(["dns", "https", "netz", "seite", "server", "zeit"]);
  });

  test("Zertifikatsfehler: Meldung nennt die Art und eine passende Empfehlung; App zeigt die Art", async () => {
    const { deps, call } = await setup2({ [WEB]: { fehler: "certificate has expired" } });
    await runCron(deps, { now: T0 });
    await runCron(deps, { now: T0 + 3 * H });
    const it = (await call("eingang", {}, T0 + 3 * H)).j.items;
    expect(it.length).toBe(1);
    expect(it[0].detail).toContain("Art: HTTPS-/Zertifikatsproblem");
    expect(it[0].detail).toContain("Zertifikat beim Anbieter prüfen");
    expect(it[0].detail).toMatch(/Der Agent ändert dort nichts\.$/);
    expect(it[0].detail.match(/Empfehlung/g).length).toBe(1); // keine doppelte Empfehlung
    const st = (await call("status", {}, T0 + 3 * H)).j;
    expect(st.ueberwachung.ziele[0]).toMatchObject({ ok: false, art: "https", fails: 2 });
  });

  test("Anbieter wird erkannt; Wechsel Squarespace → Cloudflare ergibt genau einen Hinweis, keine Störung", async () => {
    const z = { [WEB]: { server: "Squarespace" } };
    const { deps, call } = await setup2(z);
    await runCron(deps, { now: T0 });
    let st = (await call("status", {}, T0)).j;
    expect(st.ueberwachung.ziele[0].anbieter).toBe("Squarespace");
    expect((await call("eingang", {}, T0)).j.items).toEqual([]);
    z[WEB] = { server: "cloudflare" };
    await runCron(deps, { now: T0 + 3 * H });
    await runCron(deps, { now: T0 + 6 * H });
    const it = (await call("eingang", {}, T0 + 6 * H)).j.items;
    expect(it.map((i) => [i.titel, i.sev])).toEqual([["Anbieterwechsel erkannt: Webseite", 1]]);
    expect(it[0].detail).toContain("Squarespace → Cloudflare");
    expect(it[0].detail).toContain("docs/DOMAINWECHSEL.md");
    const h = JSON.parse((await handleAgent({ method: "GET", path: "/v1/agent/health", now: T0 + 6 * H }, deps)).body);
    expect(h.stoerungen).toEqual([]);
    st = (await call("status", {}, T0 + 6 * H)).j;
    expect(st.ueberwachung.ziele[0].anbieter).toBe("Cloudflare");
  });

  test("Ungewöhnlich langsam erst nach 2 Messungen in Folge deutlich über dem eigenen Mittel; erledigt bei Normalisierung", async () => {
    const z = { [WEB]: { verzoegerung: 400 } };
    const { deps, call } = await setup2(z);
    for (let i = 0; i < 3; i++) await runCron(deps, { now: T0 + i * 3 * H });
    // ein einzelner Ausreißer: noch keine Meldung
    z[WEB] = { verzoegerung: 5000 };
    await runCron(deps, { now: T0 + 9 * H });
    expect((await call("eingang", {}, T0 + 9 * H)).j.items).toEqual([]);
    expect((await call("status", {}, T0 + 9 * H)).j.ueberwachung.ziele[0].langsam).toBe(true);
    await runCron(deps, { now: T0 + 12 * H });
    let e = (await call("eingang", {}, T0 + 12 * H)).j.items;
    expect(e.map((i) => [i.titel, i.sev])).toEqual([["Ungewöhnlich langsam: Webseite", 1]]);
    expect(e[0].detail).toMatch(/^\d+ ms statt üblich etwa \d+ ms, 2 Prüfungen in Folge/);
    // wieder normale Antwortzeit → Meldung erledigt, mit Messwert als Nachweis
    z[WEB] = { verzoegerung: 400 };
    await runCron(deps, { now: T0 + 15 * H });
    e = await call("eingang", {}, T0 + 15 * H);
    expect(e.j.items).toEqual([]);
    expect(e.j.recent.find((i) => i.titel === "Ungewöhnlich langsam: Webseite").grund).toMatch(/^wieder normal schnell/);
  });

  test("Weiterleitung auf eine fremde Domain wird gemeldet; www und eigene Unterseiten nicht", async () => {
    const z = { [WEB]: { ziel: "https://example.org/start" } };
    const { deps, call } = await setup2(z);
    await runCron(deps, { now: T0 });
    expect((await call("eingang", {}, T0)).j.items).toEqual([]);
    z[WEB] = { ziel: "https://fremd.example.net/angebot?x=1" };
    await runCron(deps, { now: T0 + 3 * H });
    const e = (await call("eingang", {}, T0 + 3 * H)).j.items;
    expect(e.map((i) => [i.titel, i.sev])).toEqual([["Unerwartete Weiterleitung: Webseite", 2]]);
    expect(e[0].detail).toContain("„fremd.example.net“");
    expect(e[0].detail).not.toContain("angebot");
    z[WEB] = { ziel: "https://www.example.org/" };
    await runCron(deps, { now: T0 + 6 * H });
    expect((await call("eingang", {}, T0 + 6 * H)).j.items).toEqual([]);
  });

  test("Zwei Webseiten (heutige und künftige) werden getrennt geführt, weiterhin nur GET", async () => {
    const NEU = "https://neu.example.net/";
    const { deps, call } = await setup2({ [WEB]: { server: "Squarespace" }, [NEU]: { server: "cloudflare" } }, "Webseite=" + WEB + ",Neue Webseite=" + NEU);
    await runCron(deps, { now: T0 });
    const st = (await call("status", {}, T0)).j;
    expect(st.ueberwachung.ziele.map((x) => [x.name, x.anbieter, x.ok])).toEqual([
      ["Webseite", "Squarespace", true],
      ["Neue Webseite", "Cloudflare", true],
    ]);
    expect(deps.fetch.calls.every((c) => c.method === "GET")).toBe(true);
  });
});
