// Ausschließlich lesende Anbindungen (ab 2.33; ab Agent 1.5.0 über server/agent-daten.mjs eingebunden, siehe agent-daten-150.spec.mjs): Stripe und Cloudflare Web
// Analytics. Nur mit Attrappen – es werden keine echten Server erreicht, keine Zugangsdaten verwendet.
// Prüft: geringstmögliche Schlüssel (rk_ statt sk_), nur GET auf zwei Stripe-Endpunkte, nur Summen ohne Kundendaten,
// Seitenbegrenzung, Fehlerbehandlung; Analytics nur als Abfrage, Tagessummen, Zeitraumgrenze, Umrechnung in Kennzahl.
import { test, expect } from "@playwright/test";
import { stripeMonat, pruefeStripeSchluessel, monatsGrenze, teiler, STRIPE_API, STRIPE_MAX_SEITEN } from "../server/stripe-lesen.mjs";
import { webStatistik, pruefeWebStatistikKonfig, alsKennzahlWoche, CF_GRAPHQL } from "../server/web-statistik.mjs";

const RK = "rk_test_" + "A1b2C3d4E5f6G7h8";
const antwort = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
function attrappe(seiten, balance = { available: [{ amount: 12345, currency: "eur" }], pending: [{ amount: 500, currency: "eur" }] }) {
  const calls = [];
  const http = async (url, opt) => {
    calls.push({ url, method: opt.method, auth: opt.headers.authorization, body: opt.body });
    const u = new URL(url);
    if (u.pathname === "/v1/balance") return antwort(balance);
    const i = u.searchParams.get("starting_after") ? Number(u.searchParams.get("starting_after").slice(3)) + 1 : 0; // Seite i endet mit tx_i → danach Seite i+1
    return antwort(seiten[i]);
  };
  return { http, calls };
}
const tx = (id, type, amount, fee = 0, extra = {}) => ({ id, type, amount, fee, currency: "eur", ...extra });

test.describe.configure({ mode: "serial" });

test("Stripe: nur eingeschränkte Schlüssel; vollständige Geheimschlüssel und veröffentlichbare Schlüssel abgelehnt", () => {
  expect(pruefeStripeSchluessel(RK)).toEqual({ ok: true, test: true });
  expect(pruefeStripeSchluessel("sk_live_" + "x".repeat(24)).ok).toBe(false);
  expect(pruefeStripeSchluessel("sk_live_" + "x".repeat(24)).why).toMatch(/eingeschränkten Schlüssel \(rk_\)/);
  expect(pruefeStripeSchluessel("pk_live_" + "x".repeat(24)).ok).toBe(false);
  expect(pruefeStripeSchluessel("").ok).toBe(false);
  expect(pruefeStripeSchluessel("rk_live_kurz").ok).toBe(false);
});

test("Stripe: Monatssummen aus Buchungen (Eingänge, Gebühren, Erstattungen, Auszahlungen), nur GET, nur zwei Endpunkte, keine Kundendaten", async () => {
  const s0 = { has_more: true, data: [tx("tx_0", "charge", 5000, 175, { description: "Ticket Kundin Muster", source: "ch_1", customer: "cus_1" }), tx("tx_1", "charge", 2500, 100)] };
  const s1 = { has_more: false, data: [tx("tx_2", "refund", -2500, 0), tx("tx_3", "payout", -4000, 0), tx("tx_4", "adjustment", -50, 0)] };
  const a = attrappe([s0, null, s1]);
  const r = await stripeMonat(a.http, RK, "2026-11");
  expect(r).toEqual({
    ok: true,
    test: true,
    monat: "2026-11",
    vollstaendig: true,
    seiten: 2,
    summen: { eur: { eingaenge: 75, gebuehren: 2.75, erstattungen: 25, auszahlungen: 40, sonstiges: -0.5, netto: 47.25, anzahl: 5 } },
    guthaben: { verfuegbar: { eur: 123.45 }, ausstehend: { eur: 5 } },
  });
  // keine Beschreibungen oder Kunden in der Ausgabe
  expect(JSON.stringify(r)).not.toMatch(/Muster|cus_|ch_1/);
  expect(a.calls.every((c) => c.method === "GET")).toBe(true);
  expect(new Set(a.calls.map((c) => new URL(c.url).pathname))).toEqual(new Set(["/v1/balance_transactions", "/v1/balance"]));
  expect(a.calls.every((c) => c.url.startsWith(STRIPE_API))).toBe(true);
  const q = new URL(a.calls[0].url).searchParams;
  // ab 2.34: Monatsgrenzen in deutscher Zeit – 01.11. 00:00 MEZ = 31.10. 23:00 UTC; 01.12. 00:00 MEZ = 30.11. 23:00 UTC
  expect([q.get("created[gte]"), q.get("created[lt]")]).toEqual([String(Date.UTC(2026, 9, 31, 23) / 1000), String(Date.UTC(2026, 10, 30, 23) / 1000)]);
  expect(new URL(a.calls[1].url).searchParams.get("starting_after")).toBe("tx_1");
});

test("Stripe: Monatsgrenzen in deutscher Zeit (Sommer-/Winterzeit, Jahreswechsel) und Nachkommastellen je Währung", async () => {
  const utc = (y, mo, d, h) => Date.UTC(y, mo - 1, d, h) / 1000;
  expect(monatsGrenze(2026, 1)).toBe(utc(2025, 12, 31, 23)); // Winterzeit
  expect(monatsGrenze(2026, 3)).toBe(utc(2026, 2, 28, 23)); // vor der Umstellung (29.03.2026)
  expect(monatsGrenze(2026, 4)).toBe(utc(2026, 3, 31, 22)); // Sommerzeit
  expect(monatsGrenze(2026, 10)).toBe(utc(2026, 9, 30, 22)); // noch Sommerzeit (Umstellung 25.10.2026)
  expect(monatsGrenze(2026, 11)).toBe(utc(2026, 10, 31, 23)); // Winterzeit
  expect(monatsGrenze(2026, 13)).toBe(utc(2026, 12, 31, 23)); // 01.01.2027 (Jahreswechsel)
  // Zahlung am 01.12. um 00:30 deutscher Zeit gehört zum Dezember, nicht zum November
  const z = Date.UTC(2026, 10, 30, 23, 30) / 1000;
  expect(z >= monatsGrenze(2026, 12) && z < monatsGrenze(2026, 13)).toBe(true);
  expect(z < monatsGrenze(2026, 12)).toBe(false);
  // Gegenprobe mit der Zeitzonen-Datenbank des Laufzeitsystems
  for (let m = 1; m <= 12; m++) {
    const t = new Date(monatsGrenze(2027, m) * 1000);
    expect(t.toLocaleString("sv-SE", { timeZone: "Europe/Berlin" })).toBe(`2027-${String(m).padStart(2, "0")}-01 00:00:00`);
  }
  expect([teiler("eur"), teiler("usd"), teiler("jpy"), teiler("kwd")]).toEqual([100, 100, 1, 1000]);
  const a = attrappe([{ has_more: false, data: [tx("tx_j", "charge", 1200, 0, { currency: "jpy" }), tx("tx_e", "charge", 1200, 0)] }]);
  const r = await stripeMonat(a.http, RK, "2026-11");
  expect(r.summen.jpy.eingaenge).toBe(1200);
  expect(r.summen.eur.eingaenge).toBe(12);
});

test("Stripe: höchstens 10 Seiten (dann als unvollständig gekennzeichnet); Fehler 401/403/429 und Netz verständlich, Schlüssel nie in der Ausgabe", async () => {
  // jede Seite meldet „weitere vorhanden“ (z. B. sehr viele Buchungen)
  const a = attrappe(Array.from({ length: 40 }, (_, i) => ({ has_more: true, data: [tx("tx_" + i, "charge", 100)] })));
  const r = await stripeMonat(a.http, RK, "2026-11");
  expect(r.vollstaendig).toBe(false);
  expect(r.seiten).toBe(STRIPE_MAX_SEITEN);
  expect(a.calls.filter((c) => c.url.includes("balance_transactions")).length).toBe(STRIPE_MAX_SEITEN);
  for (const [st, re] of [
    [401, /ungültig oder widerrufen/],
    [403, /kein Leserecht/],
    [429, /Nutzungsgrenze/],
    [500, /HTTP 500/],
  ]) {
    const e = await stripeMonat(async () => antwort({}, st), RK, "2026-11");
    expect(e.ok).toBe(false);
    expect(e.fehler).toMatch(re);
    expect(JSON.stringify(e)).not.toContain(RK);
  }
  const n = await stripeMonat(async () => {
    throw new Error("down");
  }, RK, "2026-11");
  expect(n).toMatchObject({ ok: false, code: "netz" });
  expect((await stripeMonat(a.http, "sk_live_" + "x".repeat(24), "2026-11")).ok).toBe(false);
  expect((await stripeMonat(a.http, RK, "2026-13")).fehler).toBe("ungültiger Monat");
});

const KONF = { token: "dummy", konto: "a".repeat(32), seite: "b".repeat(32) };
test("Web-Statistik: nur Abfrage (keine Änderung), Tagessummen, Zeitraumgrenze, Fehler; Umrechnung in Wochen-Kennzahl", async () => {
  const calls = [];
  const http = async (url, opt) => {
    calls.push({ url, opt });
    return antwort({ data: { viewer: { accounts: [{ rumPageloadEventsAdaptiveGroups: [{ count: 40, sum: { visits: 12 }, dimensions: { date: "2026-11-30" } }, { count: 25, sum: { visits: 9 }, dimensions: { date: "2026-12-01" } }, { count: 5, sum: { visits: 2 }, dimensions: { date: "kaputt" } }] }] } } });
  };
  const r = await webStatistik(http, KONF, "2026-11-30", "2026-12-06");
  expect(r).toEqual({ ok: true, von: "2026-11-30", bis: "2026-12-06", tage: [{ datum: "2026-11-30", besuche: 12, aufrufe: 40 }, { datum: "2026-12-01", besuche: 9, aufrufe: 25 }], besuche: 21, aufrufe: 65 });
  expect(calls).toHaveLength(1);
  expect(calls[0].url).toBe(CF_GRAPHQL);
  const q = JSON.parse(calls[0].opt.body);
  expect(q.query.trim()).toMatch(/^query /);
  expect(q.query).not.toMatch(/mutation/i);
  expect(q.variables.filter.AND).toContainEqual({ siteTag: KONF.seite });
  expect(JSON.stringify(r)).not.toContain(KONF.token);
  expect(alsKennzahlWoche(r.tage)).toEqual([
    { key: "web", date: "2026-11-30", value: 21, status: "confirmed", src: "cloudflare-web-analytics" },
  ]);
  expect((await webStatistik(http, KONF, "2026-10-01", "2026-12-01")).fehler).toBe("höchstens 31 Tage je Abfrage");
  expect((await webStatistik(http, { ...KONF, seite: "" }, "2026-11-30", "2026-12-06")).fehler).toMatch(/Seitenkennung/);
  expect(pruefeWebStatistikKonfig({}).ok).toBe(false);
  expect((await webStatistik(async () => antwort({}, 403), KONF, "2026-11-30", "2026-12-06")).code).toBe("auth");
  expect((await webStatistik(async () => antwort({ errors: [{ message: "unknown field" }] }), KONF, "2026-11-30", "2026-12-06")).fehler).toBe("Abfrage abgelehnt: unknown field");
});

test("Beide Anbindungen nur über server/agent-daten.mjs eingebunden (ab Agent 1.5.0), nie im E-Mail-Teil", async () => {
  const fs = await import("node:fs/promises");
  const daten = await fs.readFile(new URL("../server/agent-daten.mjs", import.meta.url), "utf8");
  expect(daten).toMatch(/from "\.\/stripe-lesen\.mjs"/);
  expect(daten).toMatch(/from "\.\/web-statistik\.mjs"/);
  for (const f of ["server/agent-core.mjs", "server/agent-email.mjs", "server/connectors.mjs", "server/agent.mjs"]) {
    const t = await fs.readFile(new URL("../" + f, import.meta.url), "utf8").catch(() => "");
    expect(t, f).not.toMatch(/stripe-lesen|web-statistik/);
  }
});
