// Vorprüfung der Überwachung (scripts/ueberwachung-probe.mjs): unveränderter Prüfcode des Agenten, Datenbank nur im
// Arbeitsspeicher, nur GET, keine Inhalte in der Ausgabe. Nur künstliche Adressen (.invalid), keine echten Server.
import { test, expect } from "@playwright/test";
import { probeLauf } from "../scripts/ueberwachung-probe.mjs";

test.describe.configure({ mode: "parallel" });
const T0 = Date.UTC(2026, 11, 7, 10, 0, 0);
function netz(antwort) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", ua: init.headers && init.headers["user-agent"] });
    const [status, server] = antwort(url, calls.length);
    const r = new Response("<html>geheimer Seiteninhalt</html>", { status, headers: server ? { server } : {} });
    Object.defineProperty(r, "url", { value: url });
    return r;
  };
  f.calls = calls;
  return f;
}
const lauf = (ueberwachung, fetchFn, runden = 3) => {
  let t = T0;
  return probeLauf({ ueberwachung, runden, fetchFn, jetzt: () => (t += 20e3), warte: async () => {} });
};

test("Vorprüfung: erreichbare Webseite → bestanden, Anbieter erkannt, keine Meldung, keine Inhalte in der Ausgabe", async () => {
  const f = netz(() => [200, "Squarespace"]);
  const e = await lauf("Webseite=https://web.example.invalid/", f);
  expect(e.ok).toBe(true);
  expect(e.meldungen).toEqual([]);
  expect(e.runden).toHaveLength(3);
  expect(e.ziele).toEqual(["Webseite"]); // nur Namen, keine Adressen (öffentliche Protokolle)
  expect(JSON.stringify(e)).not.toContain("example.invalid");
  expect(e.runden.at(-1)[0]).toMatchObject({ name: "Webseite", ok: true, status: 200, anbieter: "Squarespace", umgeleitet: false });
  expect(f.calls.every((c) => c.method === "GET" && /^vivalink-agent\//.test(c.ua))).toBe(true);
  expect(f.calls).toHaveLength(3);
  expect(JSON.stringify(e)).not.toContain("geheimer");
});

test("Vorprüfung: Anbieter weist automatische Abrufe ab (403) → nicht bestanden, mit der Meldung, die der Agent anlegen würde", async () => {
  const e = await lauf("Webseite=https://web.example.invalid/,Kunden-App=https://app.example.invalid/", netz((u) => (u.includes("web.") ? [403, "Squarespace"] : [200, "cloudflare"])));
  expect(e.ok).toBe(false);
  expect(e.meldungen).toEqual(["Nicht erreichbar: Webseite"]);
  expect(e.runden.at(-1).find((z) => z.name === "Webseite")).toMatchObject({ ok: false, status: 403, art: "seite" });
  expect(e.runden.at(-1).find((z) => z.name === "Kunden-App")).toMatchObject({ ok: true, anbieter: "Cloudflare" });
});

test("Vorprüfung: ein kurzer Aussetzer erzeugt keine Meldung (erst 2 Fehlschläge in Folge)", async () => {
  const e = await lauf("Webseite=https://web.example.invalid/", netz((u, n) => (n === 1 ? [503, ""] : [200, "Squarespace"])));
  expect(e.ok).toBe(true);
  expect(e.meldungen).toEqual([]);
  expect(e.runden[0][0]).toMatchObject({ ok: false, art: "server" });
});

test("Vorprüfung: ungültige Adressen (http, Zugangsdaten, Schlüssel in der Adresse) werden nicht abgerufen", async () => {
  const f = netz(() => [200, ""]);
  for (const u of ["Webseite=http://web.example.invalid/", "Webseite=https://nutzer:pw@example.invalid/", "Webseite=https://web.example.invalid/?token=abc", "ohne-gleichheitszeichen"]) {
    const e = await lauf(u, f);
    expect(e.ok, u).toBe(false);
    expect(e.fehler, u).toMatch(/keine gültige Adresse/);
  }
  expect(f.calls).toEqual([]);
});

test("Vorprüfung (ab 1.3.0): Supabase-Adresse zusätzlich, App Store über Apples öffentliche Suche; nur GET, nur Namen", async () => {
  const SB = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/management-kpis/version";
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET" });
    if (url.startsWith("https://itunes.apple.com/lookup")) return new Response(JSON.stringify({ resultCount: 1, results: [{ version: "2.0.1", userRatingCount: 7, description: "GEHEIM" }] }));
    const r = new Response("{}", { status: 200 });
    Object.defineProperty(r, "url", { value: url });
    return r;
  };
  let t = T0;
  const e = await probeLauf({ ueberwachung: "", supabase: SB, appstore: "123456789", runden: 2, fetchFn: f, jetzt: () => (t += 20e3), warte: async () => {} });
  expect(e.ok).toBe(true);
  expect(e.ziele).toEqual(["Supabase-Funktion (nur Erreichbarkeit)"]); // ab 1.21.0 eindeutige Bezeichnung (vorher „Supabase (Server der Apps)“)
  expect(e.appstore).toEqual({ abfrage: "ok", gefunden: true, version: "2.0.1", bewertungen: 7 });
  expect(calls.every((c) => c.method === "GET")).toBe(true);
  expect(calls.filter((c) => c.url === SB)).toHaveLength(2);
  expect(calls.filter((c) => c.url.startsWith("https://itunes.apple.com/"))).toHaveLength(2);
  expect(JSON.stringify(e)).not.toMatch(/supabase\.co|GEHEIM/);
  // nicht auffindbar → nicht bestanden; ab 1.5.0 ohne Störungsmeldung, solange die App nie gefunden wurde (Start ausstehend)
  const leer = async (url) => (url.startsWith("https://itunes.apple.com/") ? new Response('{"resultCount":0,"results":[]}') : new Response("{}"));
  const e2 = await probeLauf({ ueberwachung: "", appstore: "123456789", runden: 2, fetchFn: leer, jetzt: () => (t += 864e5), warte: async () => {} });
  expect(e2.ok).toBe(false);
  expect(e2.appstore).toMatchObject({ abfrage: "ok", gefunden: false });
  expect(e2.meldungen).not.toContain("iOS-App im App Store nicht auffindbar");
  // zuerst gefunden, danach zweimal kein Treffer → Meldung des Agenten
  let n = 0;
  const weg = async (url) => (url.startsWith("https://itunes.apple.com/") ? new Response(n++ === 0 ? JSON.stringify({ resultCount: 1, results: [{ version: "2.0.1" }] }) : '{"resultCount":0,"results":[]}') : new Response("{}"));
  const e3 = await probeLauf({ ueberwachung: "", appstore: "123456789", runden: 3, fetchFn: weg, jetzt: () => (t += 864e5), warte: async () => {} });
  expect(e3.ok).toBe(false);
  expect(e3.meldungen).toContain("iOS-App im App Store nicht auffindbar");
});
