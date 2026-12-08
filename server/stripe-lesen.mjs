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

/* Monat „JJJJ-MM“ (UTC) → Summen je Währung. Beträge von Stripe in kleinster Einheit (Cent) → Euro mit 2 Stellen. */
export async function stripeMonat(http, key, monat, { guthaben = true } = {}) {
  const p = pruefeStripeSchluessel(key);
  if (!p.ok) return { ok: false, fehler: p.why };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(monat))) return { ok: false, fehler: "ungültiger Monat" };
  const [y, m] = monat.split("-").map(Number);
  const von = Date.UTC(y, m - 1, 1) / 1000,
    bis = Date.UTC(y, m, 1) / 1000;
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
    const eur = (c) => Math.round(c) / 100;
    return {
      ok: true,
      test: p.test,
      monat,
      vollstaendig,
      seiten,
      summen: Object.fromEntries(Object.entries(sum).map(([c, s]) => [c, { eingaenge: eur(s.eingaenge), gebuehren: eur(s.gebuehren), erstattungen: eur(s.erstattungen), auszahlungen: eur(s.auszahlungen), sonstiges: eur(s.sonstiges), netto: eur(s.eingaenge - s.gebuehren - s.erstattungen), anzahl: s.anzahl /* Umsätze (brutto) − Gebühren − Erstattungen; Auszahlungen sind nur Umbuchungen aufs Bankkonto */ }])),
      guthaben: !guthaben ? null : { verfuegbar: Object.fromEntries(Object.entries(verf).map(([c, v]) => [c, eur(v)])), ausstehend: Object.fromEntries(Object.entries(aus).map(([c, v]) => [c, eur(v)])) },
    };
  } catch (e) {
    return { ok: false, fehler: e.message, code: e.code || "" };
  }
}
