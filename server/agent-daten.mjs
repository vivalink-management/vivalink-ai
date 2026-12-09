/* Agent ab 1.5.0: lesende Datenabrufe für Finanzen (Stripe) und Webseiten-Besucher (Cloudflare Web Analytics).
   Grundsätze (Sicherheits- und Kostenvorgaben des Gründers):
   - Ohne hinterlegte Zugangsdaten: kein Abruf, kein Protokolleintrag (die Aufgabe wird übersprungen).
   - Ungültige, widerrufene oder zu weit reichende Zugangsdaten: sofort Störung melden und die Aufgabe sperren, bis sich
     die Zugangsdaten ändern (Fingerabdruck) – keine wiederholten Fehlversuche gegen fremde Konten.
   - Vorübergehende Störungen (Netz, Nutzungsgrenze, HTTP 5xx): Wiederholung mit wachsender Wartezeit (agent-core).
   - Zwischenspeicher: abgeschlossene Monate bzw. Tage werden nicht erneut abgefragt; höchstens 2 Stripe-Monate und
     1 Besucher-Abfrage je Lauf.
   - Gespeichert und ausgegeben werden nur Summen (keine Einzelbuchungen, keine Kundendaten, keine IP-Adressen).
   - Zugangsdaten werden nie gespeichert, protokolliert oder zurückgegeben; gespeichert wird nur ein gekürzter
     Fingerabdruck (SHA-256), um eine Änderung zu erkennen. */
import { stripeMonat, pruefeStripeSchluessel, stripeRechtePruefung } from "./stripe-lesen.mjs";
import { webStatistik, pruefeWebStatistikKonfig } from "./web-statistik.mjs";

export const DATEN_VERSION = 1;
export const STRIPE_MONATE = 4; // aktueller Monat + 3 Vormonate (Vergleich mit Vormonaten)
export const STRIPE_JE_LAUF = 2;
export const WEB_TAGE = 400; // aufbewahrte Tageswerte
export const WEB_ERSTABRUF = 31;
const TTL = 400 * 864e5;

/* Fehlerarten (für Meldungen an den Gründer und die Wiederholungslogik im agent-core) */
export const FEHLER_ARTEN = Object.freeze({
  voruebergehend: "Vorübergehende Störung – der Agent versucht es später automatisch erneut",
  dauerhaft: "Dauerhafter Fehler – ohne Änderung wird es nicht besser",
  berechtigung: "Fehlende oder entzogene Berechtigung – Zugangsdaten prüfen",
  sicherheit: "Sicherheitsproblem – Zugangsdaten mit zu weit reichenden Rechten; Abruf gesperrt",
  konfiguration: "Einrichtung unvollständig oder fehlerhaft",
});
export const fehler = (msg, art, code) => Object.assign(new Error(msg), { art, code });

const sha = async (s) => {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
};
const monatVon = (t) => new Date(t).toISOString().slice(0, 7);
const tagVon = (t) => new Date(t).toISOString().slice(0, 10);
function monatMinus(m, n) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 - n, 1));
  return d.toISOString().slice(0, 7);
}
const monatsEnde = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return Date.UTC(y, mo, 1);
};

/* ---------- Konfiguration ---------- */
export const stripeEingerichtet = (env = {}) => !!env.STRIPE_LESESCHLUESSEL;
// Abruf erst nach bestandener Berechtigungsprüfung und Freigabe (Schalter in agent-wrangler.toml); bis dahin nur Prüfung
export const stripeAktiv = (env = {}) => String(env.STRIPE_AKTIV || "") === "1";
export const STRIPE_PRUEF_MS = 24 * 3600e3;
export const webEingerichtet = (env = {}) => !!(env.CF_WEB_TOKEN || env.CF_WEB_KONTO || env.CF_WEB_SEITE);
const webKonfig = (env = {}) => ({ token: env.CF_WEB_TOKEN, konto: env.CF_WEB_KONTO, seite: env.CF_WEB_SEITE });
export async function fingerabdruck(name, env = {}) {
  if (name === "stripe") return stripeEingerichtet(env) ? sha("stripe:" + env.STRIPE_LESESCHLUESSEL) : null;
  if (name === "webstatistik") {
    const k = webKonfig(env);
    return webEingerichtet(env) ? sha("web:" + [k.token, k.konto, k.seite].join("|")) : null;
  }
  return null;
}

/* Fehlercodes der Lesemodule → Fehlerart */
export function artVon(code, fehlermeldung = "") {
  if (code === "auth" || code === "recht") return "berechtigung";
  if (code === "verboten") return "sicherheit";
  if (code === "netz" || code === "limit") return "voruebergehend";
  if (code === "http") return /HTTP 5\d\d/.test(fehlermeldung) ? "voruebergehend" : "dauerhaft";
  if (code === "abfrage") return "konfiguration";
  return "dauerhaft";
}

/* ---------- Stripe ---------- */
export async function stripeJob(c, { http, budget = () => 30 }) {
  if (!stripeEingerichtet(c.env)) return null;
  const key = c.env.STRIPE_LESESCHLUESSEL;
  const p = pruefeStripeSchluessel(key);
  if (!p.ok) throw fehler("Stripe: " + p.why, /sk_/.test(String(key)) ? "sicherheit" : "konfiguration", "stripe_zugang");
  if (!stripeAktiv(c.env)) {
    // Prüfmodus: nur Berechtigungen prüfen (höchstens einmal täglich je Schlüssel), keine Buchungsdaten abrufen
    const fp = await fingerabdruck("stripe", c.env);
    const alt = ((await c.store.getMeta("stripe:pruefung", c.now)) || {}).v;
    if (alt && alt.fp === fp && alt.ok && c.now - alt.at < STRIPE_PRUEF_MS) return { ok: true, text: "Stripe-Schlüssel bereits geprüft – Abruf wartet auf Aktivierung" };
    const r = await stripeRechtePruefung(http, key);
    await c.store.putMeta("stripe:pruefung", { at: c.now, fp, ok: r.ok, test: r.test, status: r.status, fehler: r.ok ? null : r.fehler }, c.now + TTL);
    console.log("stripe-pruefung", JSON.stringify({ ok: r.ok, test: r.test, status: r.status })); // nur Statuscodes, kein Schlüssel
    if (!r.ok) throw fehler("Stripe-Prüfung: " + r.fehler, r.art, r.art === "voruebergehend" ? "stripe_abruf" : "stripe_zugang");
    return { ok: true, text: "Stripe-Schlüssel geprüft: Leserecht vorhanden, Stichprobe ohne weitere Rechte" + (r.test ? " (Testmodus)" : "") + " – Abruf wartet auf Aktivierung" };
  }
  const cur = monatVon(c.now);
  const offen = [];
  for (let i = 0; i < STRIPE_MONATE; i++) {
    const m = monatMinus(cur, i);
    const alt = await c.store.getMeta("stripe:m:" + m, c.now);
    if (i === 0 || !alt || !alt.v.final || alt.v.test !== p.test) offen.push(m);
  }
  const done = [];
  for (const m of offen.slice(0, STRIPE_JE_LAUF)) {
    if (budget() < 12) break; // höchstens 10 Seiten + Kontostand je Monat; Rest im nächsten Lauf
    const r = await stripeMonat(http, key, m, { guthaben: m === cur });
    if (!r.ok) throw fehler("Stripe: " + r.fehler, artVon(r.code, r.fehler), r.code === "netz" || r.code === "limit" || r.code === "http" ? "stripe_abruf" : "stripe_zugang");
    const final = c.now >= monatsEnde(m) + 864e5 && r.vollstaendig;
    await c.store.putMeta("stripe:m:" + m, { monat: m, at: c.now, final, vollstaendig: r.vollstaendig, test: r.test, summen: r.summen }, c.now + TTL);
    if (r.guthaben) await c.store.putMeta("stripe:guthaben", { at: c.now, test: r.test, ...r.guthaben }, c.now + TTL);
    done.push(m);
  }
  await c.store.putMeta("stripe:stand", { at: c.now, test: p.test, monate: done }, c.now + TTL);
  const rest = offen.length - done.length;
  return { ok: true, text: "Stripe" + (p.test ? " (Testmodus)" : "") + ": " + (done.length ? done.join(", ") + " aktualisiert" : "nichts abgerufen") + (rest > 0 ? "; " + rest + " Monat(e) im nächsten Lauf" : "") };
}

/* ---------- Webseiten-Besucher ---------- */
export async function webStatJob(c, { http }) {
  if (!webEingerichtet(c.env)) return null;
  const k = webKonfig(c.env);
  const p = pruefeWebStatistikKonfig(k);
  if (!p.ok) throw fehler("Besucherstatistik: " + p.why, "konfiguration", "webstatistik_zugang");
  const alt = ((await c.store.getMeta("webstat:tage", c.now)) || { v: { tage: {} } }).v;
  const tage = { ...(alt.tage || {}) };
  const bis = tagVon(c.now - 864e5); // gestern (heute ist unvollständig)
  const fruehest = tagVon(c.now - WEB_ERSTABRUF * 864e5);
  const bekannt = Object.keys(tage).sort();
  // die letzten 2 bekannten Tage erneut abfragen (Cloudflare ergänzt Daten mit Verzögerung)
  let von = bekannt.length ? tagVon(Date.parse(bekannt[bekannt.length - 1] + "T00:00:00Z") - 864e5) : fruehest;
  if (von < fruehest) von = fruehest;
  if (von > bis) return { ok: true, text: "Besucherstatistik aktuell" };
  const r = await webStatistik(http, k, von, bis);
  if (!r.ok) throw fehler("Besucherstatistik: " + r.fehler, artVon(r.code, r.fehler), r.code === "netz" || r.code === "limit" || r.code === "http" ? "webstatistik_abruf" : "webstatistik_zugang");
  // Tage im Zeitraum ohne Eintrag = 0 Besuche (Cloudflare liefert leere Tage nicht); als „ohne Eintrag“ markiert
  for (let t = Date.parse(von + "T00:00:00Z"); t <= Date.parse(bis + "T00:00:00Z"); t += 864e5) tage[tagVon(t)] = [0, 0, 1];
  for (const x of r.tage) tage[x.datum] = [x.besuche, x.aufrufe];
  const behalten = Object.keys(tage).sort().slice(-WEB_TAGE);
  const neu = Object.fromEntries(behalten.map((d) => [d, tage[d]]));
  await c.store.putMeta("webstat:tage", { at: c.now, von: behalten[0] || null, bis, tage: neu }, c.now + TTL);
  return { ok: true, text: "Besucherstatistik " + von + " bis " + bis + ": " + r.besuche + " Besuche" };
}

/* ---------- Ausgabe an die App (nur Summen) ---------- */
export async function datenAntwort(c, jobs = {}) {
  const out = { version: DATEN_VERSION, stand: c.now, stripe: null, web: null };
  if (stripeEingerichtet(c.env)) {
    const monate = [];
    for (let i = 0; i < STRIPE_MONATE; i++) {
      const m = await c.store.getMeta("stripe:m:" + monatMinus(monatVon(c.now), i), c.now);
      if (m) monate.push(m.v);
    }
    const g = await c.store.getMeta("stripe:guthaben", c.now);
    const j = jobs.stripe || {};
    const pr = ((await c.store.getMeta("stripe:pruefung", c.now)) || {}).v || null;
    out.stripe = { eingerichtet: true, aktiv: stripeAktiv(c.env), pruefung: pr ? { at: pr.at, ok: !!pr.ok, test: !!pr.test, fehler: pr.fehler || null } : null, test: !!(((await c.store.getMeta("stripe:stand", c.now)) || {}).v || {}).test, monate, guthaben: g ? g.v : null, letzterAbruf: j.last || null, fehler: j.fehler || null, fehlerArt: j.fehlerArt || null, gesperrt: !!j.gesperrt };
  }
  if (webEingerichtet(c.env)) {
    const w = ((await c.store.getMeta("webstat:tage", c.now)) || {}).v || null;
    const j = jobs.webstatistik || {};
    out.web = {
      eingerichtet: true,
      bis: w ? w.bis : null,
      abgerufen: w ? w.at : null,
      tage: w ? Object.entries(w.tage).sort().map(([datum, v]) => ({ datum, besuche: v[0], aufrufe: v[1], leer: !!v[2] })) : [],
      letzterAbruf: j.last || null,
      fehler: j.fehler || null,
      fehlerArt: j.fehlerArt || null,
      gesperrt: !!j.gesperrt,
    };
  }
  return out;
}
