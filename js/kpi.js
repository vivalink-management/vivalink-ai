/* Anbindung der Vivalink-Verwaltung (Rork/Supabase) – vorbereitet, aktiv erst nach Umsetzung und Freigabe.
   - Nur zusammengefasste Kennzahlen (keine Personendaten), Format: {format:"vivalink-kpis", version:1, generatedAt, values:[{key,date,value,source}]}
   - Kopplung per Einmalcode aus der Verwaltung → widerrufbarer Gerätezugang (Token nur auf diesem Gerät gespeichert)
   - Strikte Prüfung: unbekannte Felder oder Hinweise auf Personendaten → komplette Antwort wird abgelehnt
   - Historie: jeder Tageswert wird als Kennzahl-Eintrag (Quelle „verwaltung“) gespeichert und synchronisiert. */
const KPI_FORMAT = "vivalink-kpis";
const kpiUrl = () => window.VL_KPI_URL || "";
const KPI_TOP = ["format", "version", "generatedAt", "values", "meta"];
const KPI_VAL = ["key", "date", "value", "source"];
const KPI_META = ["excludesTestAccounts", "excludesDemoMeetups", "timezone", "testData"];
const KPI_TEST = ["accounts", "bookings", "invitations", "payments", "refunds"]; // getrennt ausgewiesene Testdaten (nur Summen)
const KPI_MEETUP = ["meetup_days", "meetup_capacity"]; // keine Kennzahl-Karten, sondern Angaben zum nächsten Meetup
const PII_RE = /@|\+?\d[\d ()/-]{7,}\d|\b(name|email|telefon|phone|vorname|nachname|adresse|address|user_?id|uid)\b/i;

/* ---------- Format v2: geprüfte Geschäftskennzahlen (ab 2.18; Übergabe vom 30.11.2026) ----------
   Nur values aus v2 dürfen in strategische Analysen; legacy (= alte v1-Werte) und Antworten im Format v1 nie.
   Durchgesetzt über die Quelle der gespeicherten Werte: v2 → „verwaltung-v2“ (geprüft), v1 → „verwaltung“ (nie verwendet,
   siehe verified() in metrics.js). Fehlende oder nicht verfügbare Werte werden nie geschätzt und nie als 0 gespeichert. */
const KPI_V2_KEYS = [
  "registrierungen_gesamt", "registrierungen_7_tage", "registrierungen_30_tage", "registrierungen_zeitraum", "registrierungen_vorzeitraum", "registrierungen_zur_pruefung",
  "einladungen_verschickt_30_tage", "einladungen_direkt_30_tage", "einladungen_auto_30_tage", "einladungen_angenommen_30_tage", "einladungen_abgelehnt_30_tage",
  "einladungen_offen", "einladungen_ohne_reaktion_30_tage", "einladungen_7_tage",
  "annahmequote_30_tage", "antwortquote_30_tage", "annahmequote_beantwortet_30_tage",
  "kunden_gesamt", "kunden_30_tage", "registrierung_zu_kunde_pct",
  "zahlungseingang_live_30_tage_eur", "erstattungen_live_30_tage_eur", "zahlungseingang_abzueglich_erstattungen_live_30_tage_eur",
  "steuerlicher_nettoumsatz_30_tage_eur", "erstattungen_offen_anzahl", "zahlungseingang_live_gesamt_eur", "erstattungen_live_gesamt_eur",
  "konten_echt", "konten_pruefen", "konten_test", "zahlungen_ohne_modus",
  // Betriebs- und Meetup-Kennzahlen (Ergänzung 01.12.2026)
  "aktive_nutzer_30_tage", "einladungsbereite_nutzer",
  "anmeldungen_naechstes_meetup", "plaetze_naechstes_meetup", "tage_bis_naechstes_meetup", "auslastung_naechstes_meetup_pct", "warteliste_naechstes_meetup",
  "absagen_letztes_meetup", "meetups_durchgefuehrt_30_tage", "meetups_abgesagt_30_tage", "anmeldungen_meetups_30_tage", "auslastung_meetups_30_tage_pct",
  "absagen_30_tage", "feedback_anzahl_30_tage", "feedback_bewertung_30_tage", "feedback_wieder_dabei_pct", "kunden_wiederkehrend", "wiederkaufrate_pct",
];
// v2-Kennzahlen mit eigener Kennzahl-Karte in der App (gleiche Bedeutung wie bisher, jetzt geprüft)
// (Verlauf entsteht automatisch aus den täglichen Abrufen; Trends, Vergleiche und Prognosen nutzen ihn)
const KPI_V2_MAP = {
  registrierungen_gesamt: "reg_total", registrierungen_7_tage: "reg_week", einladungen_7_tage: "invites", annahmequote_30_tage: "invite_rate",
  zahlungseingang_live_30_tage_eur: "payments", erstattungen_live_30_tage_eur: "refunds",
  aktive_nutzer_30_tage: "active_users", anmeldungen_naechstes_meetup: "signups", absagen_letztes_meetup: "noshow",
  kunden_gesamt: "customers", auslastung_meetups_30_tage_pct: "util", feedback_bewertung_30_tage: "rating",
};
// Angaben zum nächsten Meetup (Meetup-Karte), jetzt geprüft aus v2
const KPI_V2_MEETUP = { tage_bis_naechstes_meetup: "meetup_days", plaetze_naechstes_meetup: "meetup_capacity" };
const KPI_V2_LABEL = {
  registrierungen_gesamt: "Registrierungen gesamt (seit Zählbeginn 30.11.2026)", registrierungen_7_tage: "Registrierungen (7 Tage)", registrierungen_30_tage: "Registrierungen (30 Tage)",
  registrierungen_zeitraum: "Registrierungen (Zeitraum 30 Tage)", registrierungen_vorzeitraum: "Registrierungen (vorherige 30 Tage)", registrierungen_zur_pruefung: "Registrierungen mit Prüfhinweis",
  einladungen_verschickt_30_tage: "Einladungen verschickt (30 Tage)", einladungen_direkt_30_tage: "davon direkt (30 Tage)", einladungen_auto_30_tage: "davon automatisch (30 Tage)",
  einladungen_angenommen_30_tage: "Einladungen angenommen (30 Tage)", einladungen_abgelehnt_30_tage: "Einladungen abgelehnt (30 Tage)", einladungen_offen: "Einladungen offen (jetzt)",
  einladungen_ohne_reaktion_30_tage: "Einladungen ohne Reaktion (30 Tage)", einladungen_7_tage: "Einladungen verschickt (7 Tage)",
  annahmequote_30_tage: "Annahmequote (30 Tage, %)", antwortquote_30_tage: "Antwortquote (30 Tage, %)", annahmequote_beantwortet_30_tage: "Annahme unter Antworten (30 Tage, %)",
  kunden_gesamt: "Kunden gesamt", kunden_30_tage: "Neue Kunden (30 Tage)", registrierung_zu_kunde_pct: "Registrierung → Kunde (%)",
  zahlungseingang_live_30_tage_eur: "Zahlungseingang live (30 Tage, €)", erstattungen_live_30_tage_eur: "Erstattungen live (30 Tage, €)",
  zahlungseingang_abzueglich_erstattungen_live_30_tage_eur: "Zahlungseingang abzüglich Erstattungen (30 Tage, €)", steuerlicher_nettoumsatz_30_tage_eur: "Steuerlicher Nettoumsatz (30 Tage, €)",
  erstattungen_offen_anzahl: "Erstattungen offen (Anzahl)", zahlungseingang_live_gesamt_eur: "Zahlungseingang live seit Zählbeginn (€)", erstattungen_live_gesamt_eur: "Erstattungen live seit Zählbeginn (€)",
  konten_echt: "Konten echt", konten_pruefen: "Konten zur Prüfung", konten_test: "Testkonten", zahlungen_ohne_modus: "Zahlungen ohne Stripe-Modus",
  aktive_nutzer_30_tage: "Aktive Nutzer (30 Tage)", einladungsbereite_nutzer: "Nutzer mit aktivierten Einladungen",
  anmeldungen_naechstes_meetup: "Anmeldungen nächstes Meetup", plaetze_naechstes_meetup: "Plätze nächstes Meetup", tage_bis_naechstes_meetup: "Tage bis zum nächsten Meetup",
  auslastung_naechstes_meetup_pct: "Auslastung nächstes Meetup (%)", warteliste_naechstes_meetup: "Warteliste nächstes Meetup",
  absagen_letztes_meetup: "Absagen letztes Meetup", meetups_durchgefuehrt_30_tage: "Meetups durchgeführt (30 Tage)", meetups_abgesagt_30_tage: "Meetups abgesagt (30 Tage)",
  anmeldungen_meetups_30_tage: "Anmeldungen durchgeführter Meetups (30 Tage)", auslastung_meetups_30_tage_pct: "Auslastung der Meetups (30 Tage, %)",
  absagen_30_tage: "Absagen von Anmeldungen (30 Tage)", feedback_anzahl_30_tage: "Rückmeldungen nach Meetups (30 Tage)",
  feedback_bewertung_30_tage: "Bewertung der Meetups (1–5, 30 Tage)", feedback_wieder_dabei_pct: "„Wieder dabei“ (30 Tage, %)",
  kunden_wiederkehrend: "Wiederkehrende Kunden (≥ 2 Zahlungen)", wiederkaufrate_pct: "Wiederkaufrate (%)",
};
// Warum ein Wert „nicht verfügbar“ ist (feste Gründe; nie geschätzt, nie 0)
const KPI_NO_MEETUP = "kein nächstes Meetup veröffentlicht";
const KPI_V2_WHY = {
  steuerlicher_nettoumsatz_30_tage_eur: "kein Umsatzsteuersatz hinterlegt", annahmequote_30_tage: "noch keine Einladungen im Zeitraum", antwortquote_30_tage: "noch keine Einladungen im Zeitraum",
  annahmequote_beantwortet_30_tage: "noch keine beantworteten Einladungen", registrierung_zu_kunde_pct: "noch keine Registrierungen",
  anmeldungen_naechstes_meetup: KPI_NO_MEETUP, plaetze_naechstes_meetup: KPI_NO_MEETUP, tage_bis_naechstes_meetup: KPI_NO_MEETUP, auslastung_naechstes_meetup_pct: KPI_NO_MEETUP,
  warteliste_naechstes_meetup: KPI_NO_MEETUP, absagen_letztes_meetup: "noch kein Meetup seit dem Zählbeginn", auslastung_meetups_30_tage_pct: "keine Meetups in den letzten 30 Tagen",
  feedback_bewertung_30_tage: "keine Rückmeldungen in den letzten 30 Tagen", feedback_wieder_dabei_pct: "keine Rückmeldungen in den letzten 30 Tagen", wiederkaufrate_pct: "noch keine Kunden",
};
const KPI_V2_TOP = ["format", "version", "generatedAt", "meta", "values", "legacy"];
const KPI_V2_META = ["timezone", "realSince", "vatRate", "testData", "quality", "comparison", "incomplete", "missing"];
const KPI_V2_QUAL = ["konten_echt", "konten_pruefen", "konten_test", "zahlungen_ohne_modus", "einladungen_zusammengefuehrt"];
const KPI_CMP = {
  art: ["vergleich", "invariante"],
  kennzahl: ["registrierungen_gesamt", "zahlungen_30_tage_eur", "erstattungen_30_tage_eur", "einladungen_7_tage", "annahmequote_30_tage", "aktive_nutzer_30_tage", "anmeldungen_naechstes_meetup", "absagen_letztes_meetup", "live_zahlungen_hoechstens_alte_zahlungen", "kernfunktion_gleich_verlauf_heute", "klassen_summe_gleich_profile", "live_plus_test_gleich_alle_bezahlten", "keine_registrierung_vor_zaehlbeginn", "steuersatz_nicht_geschaetzt"],
  ursache: ["gleich", "testmodus", "zaehlbeginn", "testkonto_automatisch", "doppelzaehlung", "erstattungsbetrag", "definition_annahmequote", "definition_einladung", "zeitfenster", "unerklaert"],
  ergebnis: ["ok", "fehler", "info"],
};
const kpiNum = (v) => typeof v === "number" && isFinite(v);
const kpiKeys = (o, list) => o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).sort().join() === [...list].sort().join();
/* Prüft eine v2-Antwort vollständig, ohne etwas zu speichern. Jede Abweichung → ganze Antwort abgelehnt. */
function validateKpisV2(j) {
  const no = (error) => ({ ok: false, error });
  if (!j || typeof j !== "object" || Array.isArray(j)) return no("Keine gültige Antwort");
  const extra = Object.keys(j).filter((k) => !KPI_V2_TOP.includes(k));
  if (extra.length) return no("Unerwartete Felder (" + extra.slice(0, 3).join(", ") + ") – aus Datenschutzgründen nichts übernommen");
  if (j.format !== KPI_FORMAT || j.version !== 2 || !Array.isArray(j.values) || !Array.isArray(j.legacy) || !j.meta || typeof j.meta !== "object" || Array.isArray(j.meta)) return no("Unbekanntes Format – nichts übernommen");
  const m = j.meta;
  if (Object.keys(m).some((k) => !KPI_V2_META.includes(k))) return no("Unerwartete Zusatzangaben – nichts übernommen");
  if (typeof m.incomplete !== "boolean") return no("Vollständigkeitsangabe fehlt – nichts übernommen");
  if (m.missing != null && (!Array.isArray(m.missing) || m.missing.length > 60 || m.missing.some((x) => typeof x !== "string" || !/^[a-zA-Z][a-zA-Z0-9_]{0,60}$/.test(x)))) return no("Unerwartete Angabe fehlender Werte – nichts übernommen");
  if (m.realSince != null && !(typeof m.realSince === "string" && DATE_RE.test(m.realSince))) return no("Ungültiger Zählbeginn – nichts übernommen");
  if (m.vatRate != null && m.vatRate !== "nicht_hinterlegt" && !(kpiNum(m.vatRate) && m.vatRate >= 0 && m.vatRate <= 100)) return no("Ungültiger Steuersatz – nichts übernommen");
  if (m.timezone != null && m.timezone !== "Europe/Berlin") return no("Unerwartete Zeitzone – nichts übernommen");
  const td = m.testData;
  if (td != null && (!kpiKeys(td, KPI_TEST) || KPI_TEST.some((k) => !kpiNum(td[k]) || td[k] < 0))) return no("Unerwartete Testdaten-Angaben – nichts übernommen");
  const q = m.quality;
  if (q != null && (!kpiKeys(q, KPI_V2_QUAL) || KPI_V2_QUAL.some((k) => !kpiNum(q[k]) || q[k] < 0))) return no("Unerwartete Qualitätsangaben – nichts übernommen");
  const C = m.comparison;
  if (C != null) {
    if (!Array.isArray(C) || C.length > 50) return no("Unerwarteter Abgleich – nichts übernommen");
    for (const r of C)
      if (!kpiKeys(r, ["art", "kennzahl", "alt", "neu", "differenz", "ursache", "ergebnis"]) || !KPI_CMP.art.includes(r.art) || !KPI_CMP.kennzahl.includes(r.kennzahl) || !KPI_CMP.ergebnis.includes(r.ergebnis) ||
          ["alt", "neu", "differenz"].some((k) => r[k] !== null && !kpiNum(r[k])) || (r.ursache !== null && (typeof r.ursache !== "string" || !r.ursache.split(",").every((u) => KPI_CMP.ursache.includes(u)))))
        return no("Unerwarteter Abgleich – nichts übernommen");
  }
  const vals = [];
  for (const v of j.values) {
    if (!kpiKeys(v, ["key", "date", "value", "source", "status"])) return no("Unerwartete Felder in einem Wert – aus Datenschutzgründen nichts übernommen");
    if (!["ok", "nicht_verfuegbar"].includes(v.status) || (v.value === null) !== (v.status === "nicht_verfuegbar") || (v.value !== null && !kpiNum(v.value))) return no("Ungültiger Zahlenwert oder Status – nichts übernommen");
    if (typeof v.date !== "string" || !DATE_RE.test(v.date)) return no("Ungültiges Datum – nichts übernommen");
    if (typeof v.source !== "string" || v.source.length > 40 || PII_RE.test(v.source)) return no("Verdächtige Quellenangabe – nichts übernommen");
    if (KPI_V2_KEYS.includes(v.key)) vals.push(v);
  }
  // legacy: ausschließlich Vergleichswerte – jeder Eintrag MUSS als nicht strategisch gekennzeichnet sein
  const legacy = [];
  const known = new Set([...MT.map((t) => t.k), ...KPI_MEETUP]);
  for (const v of j.legacy) {
    if (!kpiKeys(v, ["key", "date", "value", "source", "strategic_use"]) || v.strategic_use !== false) return no("Vergleichswerte ohne Sperrkennzeichen – nichts übernommen");
    if (!kpiNum(v.value) || typeof v.date !== "string" || !DATE_RE.test(v.date) || typeof v.source !== "string" || PII_RE.test(v.source)) return no("Ungültiger Vergleichswert – nichts übernommen");
    if (known.has(v.key)) legacy.push(v);
  }
  return { ok: true, values: vals, legacy, ignored: j.values.length - vals.length };
}
/* Strategische Werte: AUSSCHLIESSLICH values aus v2 mit Status ok. Alles andere (legacy, v1, nicht verfügbar) fällt heraus. */
function kpiStrategic(v) {
  return v && v.ok ? v.values.filter((x) => x.status === "ok" && x.value !== null && KPI_V2_KEYS.includes(x.key) && x.strategic_use !== false) : [];
}
/* Parallelbetrieb (7 Tage): nur Tage mit tatsächlichem v2-Kontrollabruf zählen. Ein Tag ist geprüft, wenn mindestens ein
   Abruf vollständig war, alle Invarianten „ok“ und keine Ursache „unerklaert“. Ein Tag ohne Abruf oder mit Abweichung
   unterbricht die Serie (danach beginnt sie neu). Tage = Kalendertage in Europe/Berlin. */
const KPI_PAR_DAYS = 7;
const berlinDay = (ms) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date(ms));
function kpiParallel(log, now = Date.now()) {
  const L = Array.isArray(log) ? log : [];
  const byDay = new Map();
  for (const e of L) {
    if (!e || !kpiNum(e.at)) continue;
    const d = berlinDay(e.at);
    const prev = byDay.get(d);
    const bad = e.ok !== true;
    // ein abweichender Abruf macht den Tag abweichend; sonst genügt ein geprüfter Abruf
    byDay.set(d, prev === "abweichung" || bad ? (bad ? "abweichung" : prev) : "geprueft");
  }
  const days = [...byDay.keys()].sort();
  if (!days.length) return { day: 0, passed: false, days: [], since: null, last: null };
  // Serie rückwärts ab dem letzten Tag mit Abruf; heute ohne Abruf bricht noch nicht ab (der Tag läuft noch)
  const todayD = berlinDay(now);
  const list = [];
  for (let d = days[0]; d <= todayD; d = addDays(d, 1)) list.push({ date: d, status: byDay.get(d) || (d === todayD ? "offen" : "ohne_abruf") });
  let streak = 0,
    since = null;
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i].status;
    if (s === "offen" && i === list.length - 1) continue;
    if (s !== "geprueft") break;
    streak++;
    since = list[i].date;
  }
  return { day: Math.min(streak, KPI_PAR_DAYS), passed: streak >= KPI_PAR_DAYS, days: list.slice(-14), since, last: L.length ? L[L.length - 1] : null };
}
function kpiParCheck(meta) {
  const C = Array.isArray(meta.comparison) ? meta.comparison : [];
  const inv = C.filter((r) => r.art === "invariante");
  const fehler = inv.filter((r) => r.ergebnis !== "ok").map((r) => r.kennzahl);
  const unerklaert = C.filter((r) => r.ursache && r.ursache.split(",").includes("unerklaert")).map((r) => r.kennzahl);
  const ok = meta.incomplete === false && inv.length > 0 && !fehler.length && !unerklaert.length;
  return { ok, fehler, unerklaert, incomplete: meta.incomplete === true };
}
/* Alle übrigen geprüften Geschäftskennzahlen (ohne eigene Karte) als Fakten für Analysen, Prognosen und Empfehlungen.
   Nur Status „ok“ (nicht verfügbare nennt kpiLageV2 ausdrücklich); nur aus v2, nie aus legacy/v1. */
function kpiV2Facts(cfg = KPI_STATE) {
  if (!cfg || cfg.format !== 2 || !cfg.v2 || !cfg.v2.current) return [];
  const cur = cfg.v2.current;
  const items = KPI_V2_KEYS.filter((k) => !KPI_V2_MAP[k] && cur[k] && cur[k].status === "ok" && cur[k].value !== null).map((k) => `${KPI_V2_LABEL[k] || k}: ${kpiFmtV2(k, cur[k].value)}`);
  return items.length ? [{ k: "fakt", t: `Weitere geprüfte Geschäftskennzahlen (Verwaltung, Stand ${fmt(cfg.v2.date)}; ohne Test-, Review- und Admin-Konten, Zählbeginn 30.11.2026): ${items.join("; ")}.` }] : [];
}
/* Lage der geprüften Geschäftskennzahlen für Analysen, Assistent und Wochenbericht: Lücken, Prüffälle, Steuerhinweis */
function kpiLageV2(cfg = KPI_STATE) {
  if (!cfg || !cfg.last) return [];
  const B = [];
  if (cfg.format !== 2 || !cfg.v2) {
    B.push({ k: "hinweis", t: "Geschäftskennzahlen noch nicht geprüft – keine strategischen Empfehlungen. Die Verwaltung liefert nur das alte Format; diese Werte fließen nirgends ein." });
    return B;
  }
  const v = cfg.v2;
  if (v.incomplete) B.push({ k: "hinweis", t: "Geschäftskennzahlen UNVOLLSTÄNDIG: " + (v.missing || []).map((k) => KPI_V2_LABEL[k] || k).join(", ") + " fehlen – keine Schätzung, diese Werte sind unbekannt." });
  const na = Object.entries(v.current || {}).filter(([, x]) => x.status === "nicht_verfuegbar").map(([k]) => (KPI_V2_LABEL[k] || k) + (KPI_V2_WHY[k] ? " (" + KPI_V2_WHY[k] + ")" : ""));
  if (na.length) B.push({ k: "hinweis", t: "Nicht verfügbar (nicht 0, nicht geschätzt): " + na.join("; ") + "." });
  if (v.quality && v.quality.konten_pruefen > 0) B.push({ k: "hinweis", t: `Registrierungen enthalten ${num(v.quality.konten_pruefen)} Prüffälle (noch nicht eindeutig echt oder Test).` });
  B.push({ k: "hinweis", t: "Zahlungseingang abzüglich Erstattungen ist KEIN steuerlicher Nettoumsatz (Umsatzsteuer nicht abgezogen; nur Live-Zahlungen, Testzahlungen nie)." });
  return B;
}

/* Prüft eine Antwort der Verwaltung, ohne etwas zu speichern. */
function validateKpis(j) {
  if (!j || typeof j !== "object" || Array.isArray(j)) return { ok: false, error: "Keine gültige Antwort" };
  const extra = Object.keys(j).filter((k) => !KPI_TOP.includes(k));
  if (extra.length) return { ok: false, error: "Unerwartete Felder (" + extra.slice(0, 3).join(", ") + ") – aus Datenschutzgründen nichts übernommen" };
  if (j.format !== KPI_FORMAT || j.version !== 1 || !Array.isArray(j.values)) return { ok: false, error: "Unbekanntes Format – nichts übernommen" };
  if (j.meta && (typeof j.meta !== "object" || Object.keys(j.meta).some((k) => !KPI_META.includes(k)))) return { ok: false, error: "Unerwartete Zusatzangaben – nichts übernommen" };
  const td = j.meta && j.meta.testData;
  if (td != null && (typeof td !== "object" || Array.isArray(td) || Object.keys(td).sort().join() !== [...KPI_TEST].sort().join() || KPI_TEST.some((k) => typeof td[k] !== "number" || !isFinite(td[k]) || td[k] < 0)))
    return { ok: false, error: "Unerwartete Testdaten-Angaben – nichts übernommen" };
  const known = new Set([...MT.map((t) => t.k), ...KPI_MEETUP]);
  const vals = [];
  for (const v of j.values) {
    if (!v || typeof v !== "object" || Object.keys(v).some((k) => !KPI_VAL.includes(k))) return { ok: false, error: "Unerwartete Felder in einem Wert – aus Datenschutzgründen nichts übernommen" };
    if (typeof v.value !== "number" || !isFinite(v.value)) return { ok: false, error: "Ungültiger Zahlenwert – nichts übernommen" };
    if (typeof v.date !== "string" || !DATE_RE.test(v.date)) return { ok: false, error: "Ungültiges Datum – nichts übernommen" };
    if (v.source != null && (typeof v.source !== "string" || v.source.length > 40 || PII_RE.test(v.source))) return { ok: false, error: "Verdächtige Quellenangabe – nichts übernommen" };
    if (!known.has(v.key)) continue; // unbekannte Kennzahl: ignorieren (künftige Erweiterung)
    vals.push(v);
  }
  return { ok: true, values: vals, ignored: j.values.length - vals.length };
}
const kpiCfg = async () => (await kvGet("kpi-config")) || null;
/* Zustand für Befunde (synchron lesbar im Regelmotor), aktualisiert beim Start und nach jedem Abruf */
let KPI_STATE = null,
  KPI_MEETUP_DIFF = null;
let KPI_PAR = null;
const loadKpiState = async () => {
  KPI_STATE = kpiUrl() ? await kpiCfg() : null;
  KPI_PAR = KPI_STATE ? kpiParallel((await kvGet("kpi-parallel")) || []) : null;
  const a = KPI_STATE ? await kvGet("meetup-auto") : null;
  KPI_MEETUP_DIFF = a && a.diff ? a.diff : null;
  return KPI_STATE;
};
const KPI_TIMEOUT = 15000;
const KPI_RETRY_MS = 2500; // einmalige 503 (z. B. Kaltstart nach einer Bereitstellung): kurz warten, genau einmal wiederholen
async function kpiFetch(path, opt = {}) {
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  const tm = ac && setTimeout(() => ac.abort(), KPI_TIMEOUT);
  try {
    return await fetch(kpiUrl().replace(/\/$/, "") + path, { ...opt, cache: "no-store", signal: ac && ac.signal });
  } finally {
    clearTimeout(tm);
  }
}
/* Einmal-Kopplung: Code aus der Verwaltung gegen einen widerrufbaren Gerätezugang tauschen */
async function kpiPair(code) {
  if (!kpiUrl()) return { ok: false, error: "Anbindung noch nicht freigegeben" };
  code = String(code || "").replace(/\D/g, "");
  if (!/^\d{6,8}$/.test(code)) return { ok: false, error: "Ungültiger Kopplungscode" };
  try {
    const r = await kpiFetch("/pair", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, device: S.dev }) });
    if (!r.ok) return { ok: false, error: r.status === 401 || r.status === 410 ? "Code ungültig oder abgelaufen" : r.status === 429 ? "Zu viele Fehlversuche – in 10 Minuten neuen Code erzeugen" : "Verwaltung nicht erreichbar (" + r.status + ")" };
    const j = await r.json();
    if (!j || typeof j.token !== "string" || !/^[0-9a-f]{64}$/.test(j.token)) return { ok: false, error: "Ungültige Antwort der Verwaltung" };
    await kvPut("kpi-config", { token: j.token, since: Date.now(), last: null, fails: 0, lastError: null, revoked: null });
    await loadKpiState();
    logEvent("info", "kpi.pair", "Gerät mit der Verwaltung gekoppelt");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: "Verwaltung nicht erreichbar" };
  }
}
async function kpiFail(cfg, msg, extra = {}) {
  Object.assign(cfg, { fails: (cfg.fails || 0) + 1, lastError: { at: Date.now(), msg } }, extra);
  await kvPut("kpi-config", cfg);
  await loadKpiState();
  return { ok: false, error: msg };
}
/* Kennzahlen abrufen, streng prüfen und als Historie speichern */
async function kpiSync() {
  const cfg = await kpiCfg();
  if (!kpiUrl() || !cfg) return { ok: false, error: "Nicht eingerichtet" };
  if (cfg.revoked) return { ok: false, error: "Zugang widerrufen – bitte neu koppeln" };
  let j;
  try {
    // v2 über den Accept-Header anfordern (Adresse bleibt ohne Parameter; Header ist CORS-sicher, keine Vorabanfrage).
    // Ein Server ohne v2 antwortet unverändert im Format v1 (gleicher Pfad, gleiche Kopplung).
    const get = () => kpiFetch("/kpis", { headers: { authorization: "Bearer " + cfg.token, accept: "application/vnd.vivalink-kpis.v2+json" } });
    let r = await get();
    if (r.status === 503) {
      await new Promise((ok) => setTimeout(ok, KPI_RETRY_MS));
      r = await get();
    }
    if (r.status === 401 || r.status === 403) {
      logEvent("warn", "kpi.revoked", "Zugang widerrufen oder abgelaufen");
      logAction("kpi.fetch", "auto", false, "Zugang widerrufen");
      return kpiFail(cfg, "Zugang widerrufen – bitte neu koppeln", { revoked: Date.now() });
    }
    if (r.status === 429) throw new Error("Zu viele Abrufe – später erneut");
    if (!r.ok) throw new Error("Verwaltung nicht erreichbar (" + r.status + ")");
    j = await r.json();
  } catch (e) {
    const msg = e && /^(Zu viele|Verwaltung)/.test(e.message) ? e.message : "Verwaltung nicht erreichbar";
    logEvent("warn", "kpi.fetch", msg);
    logAction("kpi.fetch", "auto", false, msg);
    return kpiFail(cfg, msg);
  }
  if (j && j.version === 2) return kpiSyncV2(cfg, j);
  const v = validateKpis(j);
  if (!v.ok) {
    logEvent("error", "kpi.reject", v.error);
    logAction("kpi.fetch", "auto", false, v.error);
    return kpiFail(cfg, v.error);
  }
  let n = 0;
  // Verifiziert echt nur, wenn die Verwaltung bestätigt, dass Testkonten ausgeschlossen sind. Sonst bleiben die Werte
  // gespeichert (nichts wird gelöscht), fließen aber in keine Anzeige, Auswertung, Empfehlung oder Instagram-Analyse ein.
  const real = !!(j.meta && j.meta.excludesTestAccounts === true);
  const mu = await kpiMeetup(v.values);
  for (const x of v.values) {
    if (KPI_MEETUP.includes(x.key)) continue;
    const m = S.metrics.find((y) => y.key === x.key);
    if (m && addVal(m.id, { date: x.date, value: Math.round(x.value * 100) / 100, status: "confirmed", src: "verwaltung", real })) n++;
  }
  // Format v1: Werte bleiben gespeichert, gelten aber nie als geprüft (siehe verified()) → Hinweis „noch nicht geprüft“
  Object.assign(cfg, { format: 1, v2: null, last: Date.now(), fails: 0, lastError: null, count: v.values.length, meta: j.meta ? { excludesTestAccounts: real, excludesDemoMeetups: j.meta.excludesDemoMeetups === true, testData: j.meta.testData ? { ...j.meta.testData } : null } : null });
  await kvPut("kpi-config", cfg);
  await loadKpiState();
  await save();
  logEvent("info", "kpi.ok", n + " Werte neu oder geändert");
  logAction("kpi.fetch", "auto", true, v.values.length + " Werte, " + n + " neu oder geändert");
  return { ok: true, n, total: v.values.length, ignored: v.ignored, meetup: mu };
}
/* Format v2 übernehmen: nur geprüfte values (Status ok) als Kennzahl-Einträge der Quelle „verwaltung-v2“; legacy nur
   für die Meetup-Karte (Datum/Plätze – keine Bewertung) und den Vergleich; Abgleich lokal für den Parallelbetrieb. */
async function kpiSyncV2(cfg, j) {
  const v = validateKpisV2(j);
  if (!v.ok) {
    logEvent("error", "kpi.reject", v.error);
    logAction("kpi.fetch", "auto", false, v.error);
    return kpiFail(cfg, v.error);
  }
  let n = 0;
  const strat = kpiStrategic(v);
  for (const x of strat) {
    const mk = KPI_V2_MAP[x.key];
    const m = mk && S.metrics.find((y) => y.key === mk);
    if (m && addVal(m.id, { date: x.date, value: Math.round(x.value * 100) / 100, status: "confirmed", src: "verwaltung-v2", real: true })) n++;
  }
  // Meetup-Karte: geprüfte Angaben aus v2; nur wenn der Betriebsteil fehlt, wie bisher aus den Vergleichswerten (keine Bewertung)
  const hasBetrieb = v.values.some((x) => x.key in KPI_V2_MEETUP);
  const mu = await kpiMeetup(hasBetrieb ? strat.filter((x) => KPI_V2_MEETUP[x.key]).map((x) => ({ ...x, key: KPI_V2_MEETUP[x.key] })) : v.legacy);
  const latest = v.values.reduce((d, x) => (x.date > d ? x.date : d), "");
  const current = {};
  for (const x of v.values) if (x.date === latest) current[x.key] = { value: x.value, status: x.status, date: x.date };
  const meta = j.meta;
  Object.assign(cfg, {
    format: 2, last: Date.now(), fails: 0, lastError: null, count: v.values.length,
    meta: { excludesTestAccounts: true, excludesDemoMeetups: true, testData: meta.testData ? { ...meta.testData } : null },
    v2: { at: Date.now(), date: latest, incomplete: meta.incomplete, missing: meta.missing ? [...meta.missing] : [], current, quality: meta.quality ? { ...meta.quality } : null, realSince: meta.realSince || null },
  });
  await kvPut("kpi-config", cfg);
  // Parallelbetrieb: jeden v2-Abruf mit Abgleich lokal festhalten (Zeitpunkt, Ergebnis, Abgleichzeilen; keine Personendaten)
  const chk = kpiParCheck(meta);
  const log = (await kvGet("kpi-parallel")) || [];
  log.push({ at: Date.now(), ok: chk.ok, fehler: chk.fehler, unerklaert: chk.unerklaert, incomplete: chk.incomplete, comparison: Array.isArray(meta.comparison) ? meta.comparison.map((r) => ({ ...r })) : [] });
  await kvPut("kpi-parallel", log.slice(-200));
  await loadKpiState();
  await save();
  logEvent("info", "kpi.ok", "Format v2: " + n + " Werte neu oder geändert" + (meta.incomplete ? " (unvollständig)" : ""));
  logAction("kpi.fetch", "auto", true, "v2: " + v.values.length + " Werte, " + n + " neu oder geändert" + (chk.ok ? "" : " · Abgleich mit Abweichung"));
  return { ok: true, n, total: v.values.length, ignored: v.ignored, meetup: mu, format: 2, incomplete: meta.incomplete };
}
/* Nächstes Meetup aus der Verwaltung: Datum (aus „Tage bis“) und Ziel (= Plätze) automatisch eintragen.
   Eigene Eingaben haben Vorrang: Überschrieben wird nur, was leer, vorbei oder zuletzt automatisch gesetzt war.
   Weicht ein selbst eingetragenes Datum ab, entsteht ein Hinweis statt einer Änderung. */
async function kpiMeetup(values) {
  const latest = (k) => values.filter((x) => x.key === k).sort((a, b) => b.date.localeCompare(a.date))[0];
  const d = latest("meetup_days"),
    c = latest("meetup_capacity");
  const prev = (await kvGet("meetup-auto")) || null;
  if (!d || !Number.isInteger(d.value) || d.value < 0 || d.value > 366) {
    if (prev && prev.diff) await kvPut("meetup-auto", { ...prev, diff: null });
    return null;
  }
  const target = addDays(d.date, d.value),
    cap = c && Number.isInteger(c.value) && c.value > 0 && c.value < 10000 ? String(c.value) : null,
    u = S.meetup;
  const wasAuto = prev && u.date === prev.date;
  if (!u.date || u.date < today() || wasAuto) {
    const isNew = !!u.date && u.date < today();
    const goalAuto = !!cap && (isNew || u.goal === "" || (prev && u.goal === prev.goal));
    if (u.date === target && (!goalAuto || u.goal === cap)) {
      await kvPut("meetup-auto", { date: target, goal: goalAuto ? cap : prev && prev.goal, diff: null });
      return null;
    }
    // Vorbei → neues Meetup: bisherige Angaben (Ort, Notiz) werden archiviert, nicht weitergetragen
    if (isNew) {
      const h = (await kvGet("meetup-history")) || [];
      h.push({ ...clone(u), archivedAt: Date.now() });
      await kvPut("meetup-history", h.slice(-30));
    }
    S.meetup = { ...u, date: target, goal: goalAuto ? cap : isNew ? "" : u.goal, ...(isNew ? { place: "", note: "" } : {}) };
    touch(S.meetup);
    await kvPut("meetup-auto", { date: target, goal: goalAuto ? cap : prev && prev.goal, diff: null });
    logAction("meetup.auto", "auto", true, "Nächstes Meetup aus der Verwaltung: " + target + (goalAuto ? ", Ziel " + cap : ""));
    return "Meetup-Datum aus der Verwaltung übernommen";
  }
  if (u.date !== target) {
    await kvPut("meetup-auto", { ...(prev || {}), diff: { own: u.date, verwaltung: target } });
    return "Meetup-Datum weicht von der Verwaltung ab";
  }
  if (prev && prev.diff) await kvPut("meetup-auto", { ...prev, diff: null });
  return null;
}

/* Im Zyklus: höchstens alle 6 Stunden abrufen (Stufe 0, nur lesend). Nach Fehlern wachsende Pause
   (30 Minuten, verdoppelt bis höchstens 8 Stunden), nach Widerruf kein Abruf mehr bis zur neuen Kopplung. */
async function kpiAuto() {
  const cfg = await kpiCfg();
  if (!kpiUrl() || !cfg || cfg.revoked || navigator.onLine === false) return cfg && cfg.revoked ? "Verwaltung: Zugang widerrufen – bitte neu koppeln" : null;
  if (cfg.last && Date.now() - cfg.last < 6 * 3600e3) return null;
  if (cfg.lastError && Date.now() - cfg.lastError.at < Math.min(8 * 3600e3, 30 * 60e3 * 2 ** Math.max(0, (cfg.fails || 1) - 1))) return null;
  const r = await kpiSync();
  return r.ok ? r.total + " Kennzahlen aus der Verwaltung (" + r.n + " neu oder geändert)" : "Verwaltung: " + r.error;
}
/* Hinweis, wenn das selbst eingetragene Meetup-Datum vom Datum in der Verwaltung abweicht */
function kpiMeetupFinding() {
  const d = KPI_MEETUP_DIFF;
  return d && S.meetup.date === d.own ? { title: "Meetup-Datum weicht von der Verwaltung ab", detail: `In der App: ${fmt(d.own)}, in der Verwaltung: ${fmt(d.verwaltung)}. Bitte prüfen und in der Meetup-Karte korrigieren.` } : null;
}
/* Befund, wenn die Anbindung nicht mehr funktioniert (Grundlage für die automatische Auswertung fehlt) */
/* ab 2.59: Bedeutung einer unerklärten Geld-Differenz in Klartext (im Parallelbetrieb seit 17.12.2026 aufgetreten):
   Der Abgleich ist bewusst so gebaut, dass echtes Live-Geld eines als Test-/internes Konto eingestuften Kontos Alarm gibt –
   dahinter kann ein fälschlich ausgeschlossener echter Kunde stecken. Werte werden nicht verändert. */
function kpiParBedeutung(u) {
  if (!(u || []).some((k) => /^(zahlungen|erstattungen)_30_tage_eur$/.test(k))) return "";
  return " Bedeutung: echtes Geld (Stripe-Live) von einem als Testkonto eingestuften Konto oder für ein Beispiel-Meetup. Zu prüfen: Ist ein echter Kunde fälschlich als Testkonto eingestuft (Einstufung korrigieren) oder war es ein eigener Test mit echter Karte (ggf. erstatten)?";
}
function kpiFinding() {
  const c = KPI_STATE;
  if (!c) return null;
  if (c.revoked) return { title: "Verwaltung: Zugang widerrufen", detail: "Kennzahlen werden nicht mehr automatisch übernommen. Unter „Mehr › Verwaltung“ neu koppeln." };
  const since = c.last || c.since;
  if ((c.fails || 0) >= 3 && Date.now() - since > 24 * 3600e3) return { title: "Verwaltung: Kennzahlen seit " + Math.round((Date.now() - since) / 3600e3) + " Stunden nicht abrufbar", detail: "Letzter Fehler: " + ((c.lastError && c.lastError.msg) || "unbekannt") + ". Die App versucht es automatisch weiter." };
  // auch für Zugänge aus 2.17 (ohne Formatangabe), bis der erste v2-Abruf erfolgt ist
  if (c.last && c.format !== 2)
    return { title: "Geschäftskennzahlen noch nicht geprüft – keine strategischen Empfehlungen", detail: "Die Verwaltung liefert nur das alte Format (v1). Diese Werte bleiben gespeichert, fließen aber in keine Empfehlung, Prognose oder Bewertung ein. Sobald die geprüften Kennzahlen (v2) bereitstehen, übernimmt die App sie automatisch." };
  if (c.format === 2 && c.v2 && c.v2.incomplete)
    return { title: "Verwaltung: Geschäftskennzahlen unvollständig", detail: "Es fehlen: " + (c.v2.missing || []).map((k) => KPI_V2_LABEL[k] || k).join(", ") + ". Fehlende Werte werden nicht geschätzt." };
  if (KPI_PAR && KPI_PAR.last && KPI_PAR.last.ok === false)
    return { title: "Parallelbetrieb: Abweichung beim letzten Abgleich", detail: [KPI_PAR.last.fehler.length ? "Invariante verletzt: " + KPI_PAR.last.fehler.join(", ") : "", KPI_PAR.last.unerklaert.length ? "unerklärte Differenz: " + KPI_PAR.last.unerklaert.join(", ") : "", KPI_PAR.last.incomplete ? "Antwort unvollständig" : ""].filter(Boolean).join("; ") + ". Die 7 Tage beginnen nach der Korrektur neu." + kpiParBedeutung(KPI_PAR.last.unerklaert) };
  if (c.meta && !c.meta.excludesTestAccounts && c.last)
    return { title: "Verwaltung: Kennzahlen enthalten möglicherweise Testkonten", detail: "Werte aus der Verwaltung werden erst verwendet, wenn Testkonten gekennzeichnet sind (Anleitung: Mehr › Verwaltung). Bis dahin beruhen Empfehlungen nur auf deinen eigenen Eingaben." };
  return null;
}
async function kpiRemove() {
  await kvPut("kpi-config", null);
  await loadKpiState();
  logEvent("info", "kpi.remove", "Kopplung mit der Verwaltung entfernt");
}
/* Datenbasis: echte Kennzahlen vs. getrennt ausgewiesene Testdaten */
function kpiTestHtml(cfg) {
  const m = cfg.meta;
  if (!m) return "";
  if (!m.excludesTestAccounts)
    return '<div class="card rec warn" id="kpTest" style="margin-top:6px">Testkonten sind in der Verwaltung noch nicht gekennzeichnet. Die übernommenen Werte können Testdaten enthalten und werden deshalb <b>nicht</b> angezeigt und nicht für Empfehlungen oder Instagram-Analysen verwendet (sie bleiben gespeichert).</div>';
  const t = m.testData;
  const eur = (x) => Number(x).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  return `<div class="mut" id="kpTest" style="margin-top:6px">✅ Echte Kennzahlen: gekennzeichnete Testkonten und Admin-Konten sind ausgeschlossen.</div>${t ? `<div class="card" id="kpTestData" style="margin-top:6px"><b>Testdaten (getrennt, fließen nirgends ein)</b><div class="mut">${num(t.accounts)} Testkonten · ${num(t.bookings)} Buchungen · ${num(t.invitations)} Einladungen · Zahlungen ${eur(t.payments)} · Erstattungen ${eur(t.refunds)}</div></div>` : ""}`;
}
/* Geprüfte Geschäftskennzahlen (v2) und Parallelbetrieb in der Verwaltungsansicht */
function kpiFmtV2(k, v) {
  if (v === null || v === undefined) return "nicht verfügbar";
  if (/_eur$/.test(k)) return Number(v).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
  if (/quote|_pct$/.test(k)) return Number(v).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " %";
  if (k === "feedback_bewertung_30_tage") return Number(v).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " von 5";
  return num(v);
}
function kpiV2Html(cfg) {
  if (!cfg || !cfg.last) return "";
  if (cfg.format !== 2 || !cfg.v2)
    return '<div class="card rec warn" id="kpV1" style="margin-top:6px"><b>Geschäftskennzahlen noch nicht geprüft – keine strategischen Empfehlungen.</b> Die Verwaltung liefert nur das alte Format. Die Werte bleiben gespeichert, fließen aber nirgends ein.</div>';
  const v = cfg.v2;
  const rows = KPI_V2_KEYS.filter((k) => v.current && v.current[k])
    .map((k) => {
      const x = v.current[k];
      const na = x.status === "nicht_verfuegbar";
      // Bezeichnung links (bricht um), Wert rechts (bricht nie um); Grund für „nicht verfügbar“ in eigener Zeile
      return `<div class="kpv2" data-k="${esc(k)}" style="padding:2px 0"><div style="display:flex;gap:10px;align-items:baseline;justify-content:space-between"><span style="flex:1;min-width:0">${esc(KPI_V2_LABEL[k] || k)}</span><b style="white-space:nowrap;text-align:right">${esc(kpiFmtV2(k, x.value))}</b></div>${na && KPI_V2_WHY[k] ? `<div class="mut" style="font-size:.85em">${esc(KPI_V2_WHY[k])}</div>` : ""}</div>`;
    })
    .join("");
  const P = KPI_PAR || kpiParallel([]);
  const icon = { geprueft: "✅", abweichung: "❌", ohne_abruf: "–", offen: "…" };
  const word = { geprueft: "geprüft", abweichung: "Abweichung", ohne_abruf: "kein Kontrollabruf", offen: "heute noch offen" };
  return `<div class="card" id="kpV2" style="margin-top:6px"><b>Geprüfte Geschäftskennzahlen</b><div class="mut">Stand ${fmt(v.date)} · Zählbeginn ${v.realSince ? fmt(v.realSince) : "30.11.2026"} · nur Live-Zahlungen, Testmodus getrennt</div>${
    v.incomplete ? `<div class="rec warn" id="kpIncomplete">Unvollständig – es fehlen: ${esc((v.missing || []).map((k) => KPI_V2_LABEL[k] || k).join(", "))}. Keine Schätzung.</div>` : ""
  }${v.quality && v.quality.konten_pruefen > 0 ? `<div class="rec warn" id="kpPruef">${num(v.quality.konten_pruefen)} Registrierungen sind Prüffälle (in der Verwaltung prüfen).</div>` : ""}${rows}<div class="mut" id="kpNetto">Zahlungseingang abzüglich Erstattungen ist kein steuerlicher Nettoumsatz.</div></div>
<div class="card" id="kpPar" style="margin-top:6px"><b>Parallelbetrieb Tag ${P.day}/${KPI_PAR_DAYS}${P.passed ? " – bestanden" : ""}</b><div class="mut">Gezählt werden nur Tage mit tatsächlichem Kontrollabruf ohne Abweichung; ein Tag ohne Abruf oder mit Abweichung startet die Zählung neu.</div>${P.days
    .map((d) => `<div class="kpday" data-s="${d.status}" style="display:flex;gap:10px;justify-content:space-between;padding:2px 0"><span>${fmt(d.date)}</span><span style="text-align:right">${icon[d.status]} ${word[d.status]}</span></div>`)
    .join("")}</div>`;
}
/* ---------- Oberfläche („Mehr › Kennzahlen aus der Verwaltung“) ---------- */
async function kpiSheet() {
  const cfg = await kpiCfg();
  const fromV = S.metrics.reduce((n, m) => n + m.entries.filter((e) => !e.deleted && e.src === "verwaltung").length, 0);
  sheet(`<h1>Kennzahlen aus der Verwaltung</h1><p class="mut">Nur zusammengefasste Zahlen (z. B. Registrierungen, aktive Nutzer, Anmeldungen) aus den vorhandenen Auswertungen der Vivalink-Verwaltung. Keine Personendaten; Antworten mit unbekannten Feldern werden komplett abgelehnt.</p>${
    !kpiUrl()
      ? '<div class="card rec warn">Vorbereitet. Die Gegenstelle in der Verwaltung (Supabase) ist noch nicht eingerichtet – das braucht deine gesonderte Freigabe (Anleitung: docs/AUFTRAG-VERWALTUNG.md). Bis dahin trägst du Kennzahlen auf der Startseite ein.</div>'
      : cfg && !cfg.revoked
        ? `<div class="card"><div>Status: <b>${cfg.lastError ? "Problem beim Abruf" : "gekoppelt"}</b></div><div class="mut">Zuletzt abgerufen: ${cfg.last ? new Date(cfg.last).toLocaleString("de-DE") : "noch nie"} · übernommene Werte: ${fromV}</div>${cfg.lastError ? `<div class="mut">Letzter Fehler (${new Date(cfg.lastError.at).toLocaleString("de-DE")}): ${esc(cfg.lastError.msg)} – neuer Versuch automatisch.</div>` : ""}<div class="mut">Abruf automatisch höchstens alle 6 Stunden beim Öffnen der App.</div>${kpiTestHtml(cfg)}${kpiV2Html(cfg)}</div><div class="row"><button class="p" data-a="kpNow">Jetzt abrufen</button><button data-a="kpOff">Kopplung entfernen</button></div>`
        : `${cfg && cfg.revoked ? '<div class="card rec warn" id="kpRevoked">Der Zugang wurde in der Verwaltung widerrufen. Bisherige Kennzahlen bleiben erhalten. Für neue Werte einen neuen Kopplungscode erzeugen und hier eingeben.</div>' : ""}<div class="card"><b>Mit der Verwaltung koppeln</b><p class="mut">Im Supabase-Dashboard (SQL Editor) mit <b>4-kopplungscode.sql</b> einen Kopplungscode erzeugen (8 Ziffern, 10 Minuten gültig, nur einmal verwendbar) und hier eingeben. Für jedes Gerät einen eigenen Code.</p><input id="kpCode" inputmode="numeric" autocomplete="off" placeholder="Kopplungscode"><button class="p" data-a="kpPair">Koppeln</button></div>`
  }<button data-a="close">Schließen</button>`);
}
async function kpiAction(a) {
  if (a === "kpi") return kpiSheet();
  if (a === "kpPair") {
    const r = await kpiPair(val("kpCode").trim());
    if (!r.ok) return toast(r.error);
    const s = await kpiSync(); // protokolliert selbst
    toast("Gekoppelt" + (s.ok ? " · " + s.total + " Werte übernommen" : " · " + s.error));
    render();
    return kpiSheet();
  }
  if (a === "kpNow") {
    const s = await kpiSync();
    toast(s.ok ? s.total + " Werte abgerufen, " + s.n + " neu oder geändert" : s.error);
    render();
    return kpiSheet();
  }
  if (a === "kpOff") {
    if (window._kpo !== 1) {
      window._kpo = 1;
      return toast("Nochmal tippen: Kopplung entfernen (Kennzahlen bleiben erhalten)");
    }
    window._kpo = 0;
    await kpiRemove();
    toast("Kopplung entfernt");
    return kpiSheet();
  }
}
