// Gegenstelle der Vivalink-Verwaltung für zusammengefasste Kennzahlen (Kern-Logik, laufzeitunabhängig).
// Läuft später als Supabase Edge Function (server/supabase/functions/management-kpis) – NICHT bereitgestellt,
// Umsetzung nur nach gesonderter Freigabe des Gründers, zuerst in der Testumgebung.
// Grundsatz: keine Doppelentwicklung. Die Kennzahlen kommen aus den VORHANDENEN Auswertungen der Verwaltung;
// die Zuordnung (welche bestehende Auswertung liefert welchen Schlüssel) steht in mapping.json.
//
//   POST /pair  {code, device}            → 200 {token} | 401 (falsch) | 410 (abgelaufen/benutzt) | 429 (gesperrt)
//   GET  /kpis  Authorization: Bearer …   → 200 vivalink-kpis | 401 (unbekannt/widerrufen) | 429
//   Speicherfehler → 503 ohne Einzelheiten (keine Datenbankmeldungen nach außen)
//
// repo (wird von der Edge Function bzw. im Test bereitgestellt):
//   pairCode(hash) → {expiresAt, usedAt} | null
//   redeem(hash, {name, tokenHash, now}) → true nur beim ersten Mal; Code einlösen UND Gerät speichern in EINER Transaktion
//   device(tokenHash) → {revokedAt} | null
//   touch(tokenHash, now)                             calls(tokenHash, sinceMs) → Anzahl   logCall(tokenHash, now)
//   aggregates() → [{key, date, value}]   (aus den vorhandenen Auswertungen gemäß mapping.json)
//   meta() → {excludesTestAccounts, excludesDemoMeetups, testData?}  (excludesTestAccounts: bestätigt in mapping.json
//            oder gekennzeichnete Testkonten vorhanden; testData: Summen der Testdaten, getrennt von den Kennzahlen)
//   v2(now) → {current, history, testData, quality, comparison}  (optional; geprüfte Geschäftskennzahlen, je Teil null bei Fehler)
//
// Format v2 (nur auf Anforderung: GET /kpis?format=2 oder Accept: application/vnd.vivalink-kpis.v2+json; sonst v1 unverändert):
//   values  – NUR die geprüften Kennzahlen der Freigabeliste (V2_KEYS), je {key, date, value, source, status}
//             status "ok" oder "nicht_verfuegbar" (value null: Nenner 0 bzw. kein Steuersatz – nie geschätzt, nie 0)
//   legacy  – die bisherigen v1-Werte, nur zum Vergleich, je Eintrag strategic_use: false
//   meta    – testData (Stripe-Testmodus, nie Umsatz), quality, comparison (Parallelbetrieb), realSince, vatRate,
//             incomplete + missing (fehlende Schlüssel statt stillem Weglassen)

export const KPI_KEYS = ["reg_total", "reg_week", "active_users", "signups", "attend", "noshow", "invites", "invite_rate", "payments", "refunds", "inc", "exp", "meetup_days", "meetup_capacity"];
// meetup_days: Tage bis zum nächsten Meetup (0 = heute), meetup_capacity: Plätze des nächsten Meetups – füllen die Meetup-Karte der App
export const MAX_CALLS_PER_HOUR = 60;
// meta.testData: Summen der gekennzeichneten Testkonten (Konten, Buchungen, Einladungen, Zahlungen €, Erstattungen €)
export const TEST_DATA_KEYS = ["accounts", "bookings", "invitations", "payments", "refunds"];
// Schutz vor dem Durchprobieren von Kopplungscodes: höchstens 10 Fehlversuche je 10 Minuten (insgesamt), danach 429
export const MAX_PAIR_FAILS = 10;
export const PAIR_FAIL_WINDOW = 600e3;
const PAIR_FAIL = "pair:fail";

// ---------- Format v2: geprüfte Geschäftskennzahlen (Freigabeliste, Stand 30.11.2026) ----------
export const V2_KEYS = [
  "registrierungen_gesamt", "registrierungen_7_tage", "registrierungen_30_tage", "registrierungen_zeitraum", "registrierungen_vorzeitraum", "registrierungen_zur_pruefung",
  "einladungen_verschickt_30_tage", "einladungen_direkt_30_tage", "einladungen_auto_30_tage", "einladungen_angenommen_30_tage", "einladungen_abgelehnt_30_tage",
  "einladungen_offen", "einladungen_ohne_reaktion_30_tage", "einladungen_7_tage",
  "annahmequote_30_tage", "antwortquote_30_tage", "annahmequote_beantwortet_30_tage",
  "kunden_gesamt", "kunden_30_tage", "registrierung_zu_kunde_pct",
  "zahlungseingang_live_30_tage_eur", "erstattungen_live_30_tage_eur", "zahlungseingang_abzueglich_erstattungen_live_30_tage_eur",
  "steuerlicher_nettoumsatz_30_tage_eur", "erstattungen_offen_anzahl", "zahlungseingang_live_gesamt_eur", "erstattungen_live_gesamt_eur",
  "konten_echt", "konten_pruefen", "konten_test", "zahlungen_ohne_modus",
  // Betriebs- und Meetup-Kennzahlen (Ergänzung 01.12.2026, vom Gründer freigegeben)
  "aktive_nutzer_30_tage", "einladungsbereite_nutzer",
  "anmeldungen_naechstes_meetup", "plaetze_naechstes_meetup", "tage_bis_naechstes_meetup", "auslastung_naechstes_meetup_pct", "warteliste_naechstes_meetup",
  "absagen_letztes_meetup", "meetups_durchgefuehrt_30_tage", "meetups_abgesagt_30_tage", "anmeldungen_meetups_30_tage", "auslastung_meetups_30_tage_pct",
  "absagen_30_tage", "feedback_anzahl_30_tage", "feedback_bewertung_30_tage", "feedback_wieder_dabei_pct", "kunden_wiederkehrend", "wiederkaufrate_pct",
];
// Kennzahlen mit Tagesverlauf (32 Tage); alle übrigen nur als heutiger Stand
export const V2_HISTORY_KEYS = [
  "registrierungen_gesamt", "registrierungen_7_tage", "registrierungen_30_tage", "registrierungen_zur_pruefung", "einladungen_verschickt_30_tage",
  "einladungen_7_tage", "einladungen_angenommen_30_tage", "kunden_gesamt", "zahlungseingang_live_30_tage_eur", "erstattungen_live_30_tage_eur",
  "zahlungseingang_abzueglich_erstattungen_live_30_tage_eur",
];
export const V2_QUALITY_KEYS = ["konten_echt", "konten_pruefen", "konten_test", "zahlungen_ohne_modus", "einladungen_zusammengefuehrt"];
// Abgleich alt/neu (Parallelbetrieb): nur feste Bezeichner und Kategorien – keine Freitexte aus der Datenbank
export const V2_COMPARISON = {
  art: ["vergleich", "invariante"],
  kennzahl: ["registrierungen_gesamt", "zahlungen_30_tage_eur", "erstattungen_30_tage_eur", "einladungen_7_tage", "annahmequote_30_tage",
    "aktive_nutzer_30_tage", "anmeldungen_naechstes_meetup", "absagen_letztes_meetup",
    "live_zahlungen_hoechstens_alte_zahlungen", "kernfunktion_gleich_verlauf_heute", "klassen_summe_gleich_profile", "live_plus_test_gleich_alle_bezahlten",
    "keine_registrierung_vor_zaehlbeginn", "steuersatz_nicht_geschaetzt"],
  ursache: ["gleich", "testmodus", "zaehlbeginn", "testkonto_automatisch", "doppelzaehlung", "erstattungsbetrag", "definition_annahmequote", "definition_einladung", "zeitfenster", "unerklaert"],
  ergebnis: ["ok", "fehler", "info"],
};
export const V2_REAL_SINCE = "2026-11-30";
export const V2_ACCEPT = "application/vnd.vivalink-kpis.v2+json";
export const wantsV2 = (query, accept) => /(^|[?&])format=2(&|$)/.test(String(query || "")) || String(accept || "").toLowerCase().includes(V2_ACCEPT);

async function sha256hex(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const json = (status, body) => ({ status, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(body) });

/* Nur erlaubte Schlüssel, nur Zahlen, nur Tagesdatum – alles andere wird verworfen (Schutz vor Personendaten) */
export function buildKpis(rows, now = Date.now(), meta = {}) {
  const values = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || !KPI_KEYS.includes(r.key)) continue;
    const v = Number(r.value);
    if (!isFinite(v) || typeof r.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    values.push({ key: r.key, date: r.date, value: Math.round(v * 100) / 100, source: "verwaltung" });
  }
  const out = { format: "vivalink-kpis", version: 1, generatedAt: new Date(now).toISOString(), meta: { excludesTestAccounts: meta.excludesTestAccounts === true, excludesDemoMeetups: meta.excludesDemoMeetups === true, timezone: "Europe/Berlin" }, values };
  // Getrennt ausgewiesene Testdaten: genau diese fünf Summen, jeweils Zahl ≥ 0 – sonst ganz weglassen
  const td = meta.testData;
  if (td && typeof td === "object" && TEST_DATA_KEYS.every((k) => typeof td[k] === "number" && isFinite(td[k]) && td[k] >= 0))
    out.meta.testData = Object.fromEntries(TEST_DATA_KEYS.map((k) => [k, Math.round(td[k] * 100) / 100]));
  // Strukturprüfung statt Textsuche: jeder Wert hat genau diese vier Felder in erlaubter Form (keine Freitexte → keine Personendaten)
  if (!values.every((x) => Object.keys(x).join() === "key,date,value,source" && KPI_KEYS.includes(x.key) && typeof x.value === "number")) throw new Error("Strukturprüfung fehlgeschlagen");
  return out;
}

const num2 = (v) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/* Format v2 aus den Teilergebnissen von repo.v2(); alles Unerwartete wird verworfen. Fehlende Teile → meta.incomplete. */
export function buildKpisV2(parts, legacyRows, now = Date.now(), legacyMeta = {}) {
  const p = parts || {};
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date(now));
  const values = [],
    missing = [];
  const cur = p.current && typeof p.current === "object" ? p.current : null;
  for (const key of V2_KEYS) {
    if (!cur || !(key in cur)) {
      missing.push(key);
      continue;
    }
    const v = num2(cur[key]);
    values.push({ key, date: today, value: v, source: "verwaltung", status: v === null ? "nicht_verfuegbar" : "ok" });
  }
  // Verlauf: Vortage aus der Verlaufssicht (heute steht oben aus dem aktuellen Stand; beides stammt aus derselben Kernlogik)
  if (Array.isArray(p.history)) {
    for (const r of p.history) {
      if (!r || typeof r.date !== "string" || !DAY.test(r.date) || r.date >= today) continue;
      for (const key of V2_HISTORY_KEYS) {
        if (!(key in r)) continue;
        const v = num2(r[key]);
        values.push({ key, date: r.date, value: v, source: "verwaltung", status: v === null ? "nicht_verfuegbar" : "ok" });
      }
    }
  } else missing.push("verlauf");
  const legacy = buildKpis(legacyRows, now, legacyMeta).values.map((x) => ({ ...x, strategic_use: false }));
  const meta = { timezone: "Europe/Berlin", realSince: V2_REAL_SINCE, vatRate: "nicht_hinterlegt" };
  const td = p.testData;
  if (td && TEST_DATA_KEYS.every((k) => typeof td[k] === "number" && isFinite(td[k]) && td[k] >= 0)) meta.testData = Object.fromEntries(TEST_DATA_KEYS.map((k) => [k, Math.round(td[k] * 100) / 100]));
  else missing.push("testData");
  const q = p.quality;
  if (q && V2_QUALITY_KEYS.every((k) => num2(q[k]) !== null)) meta.quality = Object.fromEntries(V2_QUALITY_KEYS.map((k) => [k, num2(q[k])]));
  else missing.push("quality");
  if (Array.isArray(p.comparison)) {
    const C = V2_COMPARISON;
    const okU = (u) => u === null || (typeof u === "string" && u.split(",").every((x) => C.ursache.includes(x)));
    meta.comparison = p.comparison
      .filter((r) => r && C.art.includes(r.art) && C.kennzahl.includes(r.kennzahl) && C.ergebnis.includes(r.ergebnis) && okU(r.ursache ?? null))
      .map((r) => ({ art: r.art, kennzahl: r.kennzahl, alt: num2(r.alt), neu: num2(r.neu), differenz: num2(r.differenz), ursache: r.ursache ?? null, ergebnis: r.ergebnis }));
    if (!meta.comparison.some((r) => r.art === "invariante")) missing.push("comparison");
  } else missing.push("comparison");
  meta.incomplete = missing.length > 0;
  if (missing.length) meta.missing = missing;
  const out = { format: "vivalink-kpis", version: 2, generatedAt: new Date(now).toISOString(), meta, values, legacy };
  // Strukturprüfung: nur erlaubte Schlüssel, Zahlen oder null, feste Statuswerte
  const okV = (x) => Object.keys(x).join() === "key,date,value,source,status" && V2_KEYS.includes(x.key) && DAY.test(x.date) && (x.value === null || typeof x.value === "number") && ["ok", "nicht_verfuegbar"].includes(x.status) && (x.value === null) === (x.status === "nicht_verfuegbar");
  if (!values.every(okV) || !legacy.every((x) => x.strategic_use === false)) throw new Error("Strukturprüfung fehlgeschlagen");
  return out;
}

export async function handleKpi(req, repo) {
  try {
    return await route(req, repo);
  } catch {
    return json(503, { error: "unavailable" }); // keine Einzelheiten (Datenbankmeldungen könnten interne Namen enthalten)
  }
}
async function route({ method, path, auth, body, query = "", accept = "", now = Date.now() }, repo) {
  const p = path.replace(/\/+$/, "");
  if (method === "POST" && p.endsWith("/pair")) {
    if ((await repo.calls(PAIR_FAIL, now - PAIR_FAIL_WINDOW)) >= MAX_PAIR_FAILS) return json(429, { error: "too many attempts" });
    const fail = async (status, error) => (await repo.logCall(PAIR_FAIL, now), json(status, { error }));
    let b;
    try {
      b = typeof body === "string" ? JSON.parse(body || "{}") : body || {};
    } catch {
      return json(400, { error: "bad json" });
    }
    if (!/^\d{6,8}$/.test(String(b.code || ""))) return fail(401, "invalid");
    const h = await sha256hex("vivalink-pair:" + b.code);
    const c = await repo.pairCode(h);
    if (!c) return fail(401, "invalid");
    if (c.usedAt || c.expiresAt <= now) return fail(410, "expired");
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, "0")).join("");
    const dev = { name: String(b.device || "Management AI").replace(/[^\w .-]/g, "").slice(0, 60) || "Management AI", tokenHash: await sha256hex(token), now };
    // Einlösen und Gerät speichern atomar (gleichzeitige Nutzung: nur der erste gewinnt; Fehler beim Speichern → Code bleibt gültig)
    if (!(await repo.redeem(h, dev))) return fail(410, "expired");
    return json(200, { token });
  }
  if (method === "GET" && p.endsWith("/kpis")) {
    const tok = (auth || "").replace(/^Bearer\s+/i, "");
    if (!/^[0-9a-f]{64}$/.test(tok)) return json(401, { error: "unauthorized" });
    const th = await sha256hex(tok);
    const d = await repo.device(th);
    if (!d || d.revokedAt) return json(401, { error: "unauthorized" });
    if ((await repo.calls(th, now - 3600e3)) >= MAX_CALLS_PER_HOUR) return json(429, { error: "too many requests" });
    await repo.logCall(th, now);
    await repo.touch(th, now);
    if (wantsV2(query, accept) && repo.v2) {
      // v2: geprüfte Werte + bisherige Werte (nur Vergleich). Teile laufen gleichzeitig; ein fehlender Teil wird gemeldet, nicht verschwiegen.
      const [parts, legacyRows, legacyMeta] = await Promise.all([repo.v2(now), repo.aggregates(now), repo.meta ? repo.meta() : {}]);
      return json(200, buildKpisV2(parts, legacyRows, now, legacyMeta));
    }
    return json(200, buildKpis(await repo.aggregates(now), now, repo.meta ? await repo.meta() : {}));
  }
  return json(404, { error: "not found" });
}

/* Testspeicher (nur für automatische Tests mit künstlichen Daten) */
export function memoryRepo(aggregates = [], v2 = null) {
  const codes = new Map(),
    devices = new Map(),
    calls = [];
  return {
    async addCode(code, expiresAt) {
      codes.set(await sha256hex("vivalink-pair:" + code), { expiresAt, usedAt: null });
    },
    revokeAll() {
      for (const d of devices.values()) d.revokedAt = Date.now();
    },
    async revokeToken(token) {
      const d = devices.get(await sha256hex(token));
      if (d) d.revokedAt = Date.now();
    },
    pairCode: async (h) => codes.get(h) || null,
    useCode: async (h, now) => {
      const c = codes.get(h);
      if (!c || c.usedAt) return false;
      c.usedAt = now;
      return true;
    },
    addDevice: async ({ name, tokenHash, now }) => void devices.set(tokenHash, { name, createdAt: now, revokedAt: null }),
    redeem: async (h, { name, tokenHash, now }) => {
      const c = codes.get(h);
      if (!c || c.usedAt || c.expiresAt <= now) return false;
      c.usedAt = now;
      devices.set(tokenHash, { name, createdAt: now, revokedAt: null });
      return true;
    },
    device: async (h) => devices.get(h) || null,
    touch: async (h, now) => void (devices.get(h).lastUsedAt = now),
    calls: async (h, since) => calls.filter((c) => c.h === h && c.at > since).length,
    logCall: async (h, now) => void calls.push({ h, at: now }),
    aggregates: async () => aggregates,
    meta: async () => ({ excludesTestAccounts: true, excludesDemoMeetups: true }),
    ...(v2 ? { v2: async () => (typeof v2 === "function" ? v2() : v2) } : {}),
    devices,
  };
}
