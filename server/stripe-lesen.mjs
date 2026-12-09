/* Stripe – ausschließlich lesende Anbindung (vorbereitet ab 2.33; ab Agent 1.5.0 über server/agent-daten.mjs eingebunden – aktiv erst mit hinterlegtem rk_-Schlüssel; nicht bereitgestellt).
   Zweck: Monatssummen der Zahlungseingänge, Gebühren, Erstattungen und Auszahlungen für den Monatsabschluss.
   Grundsätze (Sicherheitsvorgaben des Gründers):
   - Nur ein eingeschränkter Schlüssel („Restricted key“, rk_…) mit Leserecht; vollständige Geheimschlüssel (sk_…) und
     veröffentlichbare Schlüssel (pk_…) werden abgelehnt – geringstmögliche Berechtigung.
   - Nur GET auf zwei Endpunkte: /v1/balance und /v1/balance_transactions. Keine Zahlungen, Erstattungen, Kunden- oder
     Kontoänderungen; keine Abfrage von Kundendaten (Namen, E-Mail-Adressen, Karten).
   - Ergebnis sind nur Summen und Anzahlen je Monat und Währung – keine Einzelbuchungen, keine Beschreibungen.
   - Höchstens STRIPE_MAX_SEITEN Abrufe je Monat (Stripe-Nutzungsgrenzen bleiben weit unterschritten); keine Kosten
     (die Stripe-API ist für Kontoinhaber kostenlos).
   - Der Schlüssel wird nie protokolliert oder zurückgegeben. */
export const STRIPE_API = "https://api.stripe.com/v1";
export const STRIPE_MAX_SEITEN = 10; // je 100 Buchungen
const ERLAUBT = new Set(["/balance", "/balance_transactions"]);

/* Monatsgrenzen in deutscher Zeit (Europe/Berlin), wie Buchhaltung und Stripe-Dashboard eines deutschen Kontos:
   Am 1. eines Monats gilt April–Oktober Sommerzeit (UTC+2), sonst Winterzeit (UTC+1) – die Umstellungen liegen immer
   am letzten Sonntag im März bzw. Oktober, also nie auf einem Monatsersten. Ergebnis: Unix-Sekunden. */
export function monatsGrenze(y, m) {
  const d = new Date(Date.UTC(y, m - 1, 1));
  const mon = d.getUTCMonth() + 1;
  return (d.getTime() - (mon >= 4 && mon <= 10 ? 2 : 1) * 3600e3) / 1000;
}
/* Nachkommastellen je Währung (Stripe-Beträge in kleinster Einheit): ohne Nachkommastellen z. B. JPY, mit drei z. B. KWD */
const OHNE_KOMMA = new Set(["bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga", "pyg", "rwf", "ugx", "vnd", "vuv", "xaf", "xof", "xpf"]);
const DREI_STELLEN = new Set(["bhd", "jod", "kwd", "omr", "tnd"]);
export const teiler = (c) => (OHNE_KOMMA.has(c) ? 1 : DREI_STELLEN.has(c) ? 1000 : 100);

export function pruefeStripeSchluessel(key) {
  const k = String(key || "");
  if (!k) return { ok: false, why: "kein Schlüssel hinterlegt" };
  if (/^sk_/.test(k)) return { ok: false, why: "vollständiger Geheimschlüssel (sk_) abgelehnt – bitte einen eingeschränkten Schlüssel (rk_) nur mit Leserecht verwenden" };
  if (/^pk_/.test(k)) return { ok: false, why: "veröffentlichbarer Schlüssel (pk_) ist dafür nicht geeignet" };
  if (!/^rk_(live|test)_[A-Za-z0-9]{10,200}$/.test(k)) return { ok: false, why: "unbekanntes Schlüsselformat" };
  return { ok: true, test: k.startsWith("rk_test_") };
}

async function holen(http, key, pfad, params = {}) {
  if (!ERLAUBT.has(pfad)) throw Object.assign(new Error("Endpunkt nicht erlaubt"), { code: "verboten" });
  const q = new URLSearchParams(params).toString();
  let r;
  try {
    r = await http(STRIPE_API + pfad + (q ? "?" + q : ""), { method: "GET", headers: { authorization: "Bearer " + key, "stripe-version": "2024-06-20" } });
  } catch {
    throw Object.assign(new Error("Stripe nicht erreichbar"), { code: "netz" });
  }
  if (r.status === 401) throw Object.assign(new Error("Schlüssel ungültig oder widerrufen"), { code: "auth" });
  if (r.status === 403) throw Object.assign(new Error("Schlüssel hat kein Leserecht für diesen Bereich"), { code: "recht" });
  if (r.status === 429) throw Object.assign(new Error("Nutzungsgrenze von Stripe erreicht – später erneut"), { code: "limit" });
  if (!r.ok) throw Object.assign(new Error("Stripe antwortete mit HTTP " + r.status), { code: "http" });
  return r.json();
}

/* Berechtigungsprüfung vor der Aktivierung (ab 1.5.0, solange STRIPE_AKTIV nicht "1" ist). Stripe bietet keine Abfrage der
   Rechte eines eingeschränkten Schlüssels; deshalb drei feste GET-Abrufe, von denen nur der HTTP-Status ausgewertet wird
   (Antwortinhalte werden nicht gelesen, nicht gespeichert, nicht protokolliert):
   - /balance und /balance_transactions müssen 200 liefern (benötigtes Leserecht „Balance“),
   - /products muss 403 liefern (Stichprobe: ein Schlüssel mit weiteren Rechten wird erkannt). Produkte enthalten keine
     personenbezogenen Daten; Kunden-, Zahlungs- oder Schreibendpunkte werden bewusst nicht angefragt.
   Grenze: Eine Stichprobe beweist nicht, dass sonst keine Rechte bestehen – maßgeblich bleibt die Einrichtung nach
   docs/STRIPE.md (alle Bereiche „Keine“, nur Balance „Lesen“). */
export const STRIPE_PROBEN = Object.freeze([
  { pfad: "/balance", erwartet: 200, zweck: "Kontostand lesen" },
  { pfad: "/balance_transactions?limit=1", erwartet: 200, zweck: "Buchungen lesen" },
  { pfad: "/products?limit=1", erwartet: 403, zweck: "kein Zugriff auf andere Bereiche (Stichprobe)" },
]);
export async function stripeRechtePruefung(http, key) {
  const p = pruefeStripeSchluessel(key);
  if (!p.ok) return { ok: false, art: /^sk_/.test(String(key || "")) ? "sicherheit" : "konfiguration", fehler: p.why, test: false, status: {} };
  const status = {};
  for (const x of STRIPE_PROBEN) {
    let r;
    try {
      r = await http(STRIPE_API + x.pfad, { method: "GET", headers: { authorization: "Bearer " + key, "stripe-version": "2024-06-20" } });
    } catch {
      return { ok: false, art: "voruebergehend", fehler: "Stripe nicht erreichbar", test: p.test, status };
    }
    status[x.pfad.split("?")[0]] = r.status;
    try {
      if (r.body && r.body.cancel) await r.body.cancel(); // Inhalt verwerfen, nicht lesen
    } catch {}
    if (r.status === 401) return { ok: false, art: "berechtigung", fehler: "Schlüssel ungültig oder widerrufen", test: p.test, status };
    if (r.status === 429 || r.status >= 500) return { ok: false, art: "voruebergehend", fehler: "Stripe antwortete mit HTTP " + r.status + " – Prüfung wird wiederholt", test: p.test, status };
    if (r.status !== x.erwartet)
      return x.erwartet === 200
        ? { ok: false, art: "berechtigung", fehler: "Leserecht fehlt: " + x.zweck + " (HTTP " + r.status + ")", test: p.test, status }
        : { ok: false, art: "sicherheit", fehler: "Schlüssel reicht weiter als nötig (Zugriff auf Produkte möglich) – bitte neu anlegen, nur Balance: Lesen", test: p.test, status };
  }
  return { ok: true, test: p.test, status };
}

/* Monat „JJJJ-MM“ (deutsche Zeit, ab 2.34) → Summen je Währung. Beträge von Stripe in kleinster Einheit → Währungsbetrag. */
export async function stripeMonat(http, key, monat, { guthaben = true } = {}) {
  const p = pruefeStripeSchluessel(key);
  if (!p.ok) return { ok: false, fehler: p.why };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(monat))) return { ok: false, fehler: "ungültiger Monat" };
  const [y, m] = monat.split("-").map(Number);
  const von = monatsGrenze(y, m),
    bis = monatsGrenze(y, m + 1);
  const sum = {};
  const w = (c) => (sum[c] = sum[c] || { eingaenge: 0, gebuehren: 0, erstattungen: 0, auszahlungen: 0, sonstiges: 0, anzahl: 0 });
  let after = null,
    seiten = 0,
    vollstaendig = true;
  try {
    for (;;) {
      if (seiten >= STRIPE_MAX_SEITEN) {
        vollstaendig = false;
        break;
      }
      const params = { limit: "100", "created[gte]": String(von), "created[lt]": String(bis) };
      if (after) params.starting_after = after;
      const j = await holen(http, key, "/balance_transactions", params);
      seiten++;
      for (const t of Array.isArray(j.data) ? j.data : []) {
        const s = w(String(t.currency || "eur").toLowerCase().slice(0, 3));
        const amount = Number(t.amount) || 0,
          fee = Number(t.fee) || 0;
        s.anzahl++;
        s.gebuehren += fee;
        if (t.type === "charge" || t.type === "payment") s.eingaenge += amount;
        else if (t.type === "refund" || t.type === "payment_refund") s.erstattungen += -amount;
        else if (t.type === "payout") s.auszahlungen += -amount;
        else if (t.type === "stripe_fee" || t.type === "application_fee") s.gebuehren += -amount;
        else s.sonstiges += amount;
      }
      if (!j.has_more || !j.data || !j.data.length) break;
      after = String(j.data[j.data.length - 1].id || "");
      if (!after) break;
    }
    const b = guthaben ? await holen(http, key, "/balance") : {}; // ab 2.34: für abgeschlossene Monate kein Kontostand-Abruf
    // ab 2.34: verfügbares und ausstehendes Guthaben getrennt (fachlich verschieden: ausstehend = noch nicht auszahlbar)
    const verf = {},
      aus = {};
    for (const [arr, ziel] of [[b.available || [], verf], [b.pending || [], aus]])
      for (const x of arr) {
        const c = String(x.currency || "eur").toLowerCase().slice(0, 3);
        ziel[c] = (ziel[c] || 0) + (Number(x.amount) || 0);
      }
    const betrag = (c, cur) => Math.round(c) / teiler(cur);
    return {
      ok: true,
      test: p.test,
      monat,
      vollstaendig,
      seiten,
      summen: Object.fromEntries(Object.entries(sum).map(([c, s]) => [c, { eingaenge: betrag(s.eingaenge, c), gebuehren: betrag(s.gebuehren, c), erstattungen: betrag(s.erstattungen, c), auszahlungen: betrag(s.auszahlungen, c), sonstiges: betrag(s.sonstiges, c), netto: betrag(s.eingaenge - s.gebuehren - s.erstattungen, c), anzahl: s.anzahl /* Umsätze (brutto) − Gebühren − Erstattungen; Auszahlungen sind nur Umbuchungen aufs Bankkonto */ }])),
      guthaben: !guthaben ? null : { verfuegbar: Object.fromEntries(Object.entries(verf).map(([c, v]) => [c, betrag(v, c)])), ausstehend: Object.fromEntries(Object.entries(aus).map(([c, v]) => [c, betrag(v, c)])) },
    };
  } catch (e) {
    return { ok: false, fehler: e.message, code: e.code || "" };
  }
}
