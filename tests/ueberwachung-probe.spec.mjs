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
