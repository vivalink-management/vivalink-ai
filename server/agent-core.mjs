// Hintergrund-Agent „vivalink-agent“ (Baustein A) – Logik. Läuft als Cloudflare Worker mit Zeitplan (kostenloser Tarif)
// und arbeitet auch, wenn iPhone und iPad ausgeschaltet sind. VORBEREITET, NICHT BEREITGESTELLT (Freigabe des Gründers).
//
// Grundsätze
// - Strikte Trennung der Berechtigungen: jede Aktion gehört zu genau einer Klasse
//     lesen (beobachten) · vorbereiten (Entwürfe, Vorschläge, Hinweise – keine Außenwirkung) · ausfuehren (Außenwirkung)
//     · verboten (nie, z. B. Zahlungen). Ausführen nur nach Freigabe in der Warteschlange oder – Stufe 4 – nach einer
//     ausdrücklich erlaubten Regel, nie bei Vorgängen aus externen Quellen.
// - Autonomiestufen je Unternehmensbereich (0 Aus · 1 Beobachten · 2 Vorbereiten · 3 Ausführen nach Freigabe ·
//   4 Selbstständig nach Regeln) mit festen Obergrenzen (Finanzen höchstens 3).
// - Externe Inhalte (E-Mails, Nachrichten, Webseiten) sind Daten, nie Anweisungen: Sie können keine Aktion auslösen
//   oder auswählen, nur Vorgänge zur Prüfung erzeugen (Kennzeichen „extern“ → immer Freigabe nötig).
// - Schutz vor Endlosschleifen und Doppelaktionen: Sperre je Lauf, Schritt- und Tagesgrenzen, Schlüssel je Vorgang
//   („idem“), Statuswechsel nur aus dem erwarteten Status, Ausführungsvermerk, Abschaltung fehlerhafter Aufgaben.
// - Kostenlose Kontingente werden mitgezählt; weit vor der Grenze hält der Agent selbst an.
// - Zentraler Not-Aus (App) und Abschaltung über die Worker-Variable AGENT_AUS.
// - Vollständiges Protokoll jeder Entscheidung und Aktion (ohne Geheimnisse und ohne Inhalte externer Nachrichten).
// - Zugang nur für gekoppelte Geräte (Tresor-Zugang der Synchronisierung, nur lesend geprüft); die verschlüsselten
//   Unternehmensdaten bleiben unlesbar.

import { pruefeWebAdresse, webPruefung } from "./agent-web.mjs";
import { emailBereit, emailAbruf, emailStatus, googleStart, googleRueckruf, googleTrennen, EMAIL_INTERVALL_MS } from "./agent-email.mjs";
import { stripeJob, webStatJob, datenAntwort, fingerabdruck, stripeAktiv, FEHLER_ARTEN } from "./agent-daten.mjs";
import { wechsel as wechselAuftrag, kreislauf, kiAgentClient, kiNachweis, uebersicht, gruenderAbbrechen, appHolen, appErgebnis, claudeKoppeln, claudeEntkoppeln, claudeSitzung, claudeSitzungOk, claudeAuftraege, claudeAnnehmen, claudeErgebnis, claudeAbbrechen, entscheidungLernen, OFFENSTATUS } from "./agent-auftrag.mjs";
import { wartung } from "./agent-wartung.mjs";
import { technikMelden, technikAuftrag, technikErgebnis, technikAufraeumen, technikUebersicht, ablaufPruefen } from "./agent-technik.mjs";
import { messungStarten } from "./agent-messung.mjs";
import { pushStatus, pushAbo, pushAbmelden, pushPruefen, pushBereit } from "./agent-push.mjs";
import { zfStatus, zfFreigeben, zfSpeichern, zfWiderrufen, ZF_AKTIV } from "./zusammenfassung.mjs";
export const AGENT_VERSION = "1.23.0"; // 1.23.0 (2.68): Planungslücke aus den Handlungsschwerpunkten der Zusammenfassung, Übergabe an die App beim nächsten Öffnen; 1.22.0 (2.63): Recherchebedarf aus Aufgaben, Suchbegriffprüfung, Kennzeichnung, Wirtschaftslage ohne KI

/* Bereiche: Standardstufe und Obergrenze */
export const AREAS = {
  technik: { name: "Technik", def: 2, max: 4 },
  management: { name: "Management", def: 2, max: 3 },
  // Richtlinie 03.12.2026: Außenbereiche höchstens „Vorbereiten“ – Senden, Veröffentlichen, Antworten gibt es dort nicht
  email: { name: "E-Mail", def: 2, max: 2 },
  kundenservice: { name: "Kundenservice", def: 2, max: 2 },
  instagram: { name: "Instagram", def: 2, max: 2 },
  webseite: { name: "Webseite", def: 1, max: 2 },
  finanzen: { name: "Finanzen", def: 1, max: 2 },
};
export const LEVELS = ["Aus", "Beobachten", "Vorbereiten", "Ausführen nach Freigabe", "Selbstständig nach Regeln"];
const NEED = { lesen: 1, vorbereiten: 2, ausfuehren: 3 };

/* Aktionen (abschließende Liste – nichts anderes kann ausgeführt werden). Anbindungen ohne Konnektor melden „nicht
   verbunden“. auto: darf auf Stufe 4 ohne Freigabe ausgeführt werden (nie bei externer Quelle). */
export const ACTIONS = {
  "gesundheit.pruefen": { area: "technik", klasse: "lesen", titel: "Technischen Gesundheitscheck ausführen" },
  hinweis: { area: null, klasse: "vorbereiten", titel: "Hinweis" },
  // Entwurf entsteht im Agenten bzw. in der App (Text zum Kopieren) – NICHT in Gmail, also ohne Senderecht
  "email.entwurf": { area: "email", klasse: "vorbereiten", titel: "E-Mail-Antwortentwurf vorbereiten (du sendest selbst)" },
  // interne, risikoarme Selbstreparatur (z. B. hängende Sperre lösen, abgelaufene Vorgänge bereinigen) – keine Außenwirkung
  "technik.reparatur": { area: "technik", klasse: "ausfuehren", connector: "intern", titel: "Interne Selbstreparatur (risikoarm)" },
  // Sicherheits- und Autonomierichtlinie des Gründers (03.12.2026, docs/RICHTLINIE-AUTONOMIE.md): dauerhaft untersagt –
  // keine Stufe, Regel, Freigabe oder Einstellung kann das aufheben (VERBOTEN wird zusätzlich an jeder Stelle geprüft)
  "email.senden": { area: "email", klasse: "verboten", titel: "E-Mail senden" },
  // Freigabe der E-Mail-Anbindung 07.12.2026: nur Kopfzeilen lesen; Löschen und Verändern (Papierkorb, Labels,
  // gelesen/ungelesen, Archiv, Weiterleitung) dauerhaft untersagt – auch bei höherer Autonomiestufe
  "email.loeschen": { area: "email", klasse: "verboten", titel: "E-Mail löschen" },
  "email.aendern": { area: "email", klasse: "verboten", titel: "E-Mail verändern (Labels, Status, Archiv, Weiterleitung)" },
  "kundenservice.antworten": { area: "kundenservice", klasse: "verboten", titel: "Kundenanfrage beantworten (senden)" },
  "instagram.veroeffentlichen": { area: "instagram", klasse: "verboten", titel: "Instagram-Beitrag, Reel oder Story veröffentlichen" },
  "instagram.kommentar": { area: "instagram", klasse: "verboten", titel: "Kommentar beantworten oder schreiben" },
  "instagram.nachricht": { area: "instagram", klasse: "verboten", titel: "Direktnachricht beantworten oder senden" },
  "instagram.folgen": { area: "instagram", klasse: "verboten", titel: "Anderen Konten folgen" },
  "instagram.liken": { area: "instagram", klasse: "verboten", titel: "Beiträge liken" },
  "webseite.aendern": { area: "webseite", klasse: "verboten", titel: "Webseite ändern" },
  "finanzen.zahlung": { area: "finanzen", klasse: "verboten", titel: "Zahlung auslösen" },
  "vertrag.abschliessen": { area: "management", klasse: "verboten", titel: "Vertrag abschließen" },
  "dienst.buchen": { area: "technik", klasse: "verboten", titel: "Kostenpflichtigen Dienst buchen" },
  "konto.aendern": { area: "technik", klasse: "verboten", titel: "Externe Kontoeinstellungen oder Zugriffsrechte ändern" },
};
/* Interne Selbstreparatur ohne Außenwirkung: abgelaufene Vorgänge und Vermerke bereinigen (wie der reguläre Lauf) */
const INTERN = {
  async run(type, args, { now, store } = {}) {
    if (type !== "technik.reparatur") throw new Error(type + " ist keine interne Reparatur");
    if (store && store.sweep) await store.sweep(now);
    return { ok: true, text: "interne Bereinigung ausgeführt" };
  },
};
/* Feste Sperrliste (unabhängig vom Katalog oben, eingefroren): auch ein versehentlich geänderter Katalogeintrag kann
   diese Aktionen nicht freischalten. Wörter, die auf Senden/Veröffentlichen/Antworten hindeuten, sind ebenfalls gesperrt. */
export const VERBOTEN = Object.freeze(["email.senden", "email.loeschen", "email.aendern", "kundenservice.antworten", "instagram.veroeffentlichen", "instagram.kommentar", "instagram.nachricht", "instagram.folgen", "instagram.liken", "webseite.aendern", "finanzen.zahlung", "vertrag.abschliessen", "dienst.buchen", "konto.aendern"]);
const VERBOTEN_RE = /(senden|versenden|antworten|veroeffentlich|teilen|story|reel|post(en)?$|kommentar|nachricht|folgen|liken|zahlung|bezahl|vertrag|buchen|abonn|konto|zugriff|rechte|send|reply|publish|share|comment|message|^dm$|follow|like|pay|purchase|subscribe|contract|sign|account|permission|loesch|lösch|delete|trash|papierkorb|modify|veraender|veränder|archiv|weiterleit|forward|label|markier|mark_?read)/i;
export const istVerboten = (type) => VERBOTEN.includes(String(type)) || (ACTIONS[type] ? ACTIONS[type].klasse === "verboten" : false) || (!!ACTIONS[type] && ACTIONS[type].klasse === "ausfuehren" && ACTIONS[type].connector !== "intern") || VERBOTEN_RE.test(String(type).split(".").pop());

/* Zeitgesteuerte Aufgaben */
export const JOBS = {
  gesundheit: { area: "technik", klasse: "lesen", titel: "Täglicher technischer Gesundheitscheck", daily: true },
  selbstpruefung: { area: "technik", klasse: "lesen", titel: "Selbstprüfung des Agenten", everyRun: true },
  // Webseite und Kunden-App: öffentliche Erreichbarkeit, alle 3 Stunden, ohne Zugang (nur wenn Adressen eingetragen sind)
  erreichbarkeit: { area: "technik", klasse: "lesen", titel: "Erreichbarkeit von Webseite und Kunden-App", everyMs: 3 * 3600e3 },
  // E-Mail: nur Kopfzeilen neuer Nachrichten (gmail.metadata), alle 30 Minuten – nur wenn Google verbunden ist
  email: { area: "email", klasse: "lesen", titel: "Neue E-Mails einordnen (nur Kopfzeilen)", everyMs: EMAIL_INTERVALL_MS },
  // Webseite (ab 1.4.0): tägliche, schonende Prüfung von Sicherheit, Links, Inhalt und Domainwechsel – nur wenn eingetragen
  webpruefung: { area: "webseite", klasse: "lesen", titel: "Webseiten-Prüfung (Sicherheit, Links, Inhalt)", everyMs: 24 * 3600e3 },
  // iOS-App im App Store: öffentliche Abfrage bei Apple (ohne Zugang), einmal täglich – nur wenn APPSTORE_IOS gesetzt ist
  appstore: { area: "technik", klasse: "lesen", titel: "iOS-App im App Store (öffentliche Abfrage)", everyMs: 24 * 3600e3 },
  // ab 1.5.0: Stripe nur lesend (Monatssummen, Guthaben), alle 6 Stunden – nur wenn ein rk_-Schlüssel hinterlegt ist
  stripe: { area: "finanzen", klasse: "lesen", titel: "Stripe-Monatssummen abrufen (nur lesend)", everyMs: 6 * 3600e3 },
  // ab 1.5.0: Besucherzahlen der Webseite (Cloudflare Web Analytics), einmal täglich – nur wenn eingerichtet
  webstatistik: { area: "webseite", klasse: "lesen", titel: "Besucherzahlen der Webseite abrufen", everyMs: 24 * 3600e3 },
};
/* ab 1.5.0: Fehlerarten. Vorübergehend → Wiederholung mit wachsender Wartezeit (15 Min. … 6 Std.); Berechtigung,
   Sicherheit, Einrichtung → sofort Störung melden und Aufgabe sperren, bis sich die Zugangsdaten ändern. */
export const SPERR_ARTEN = Object.freeze(["berechtigung", "sicherheit", "konfiguration"]);
export const wartezeit = (fails) => Math.min(6 * 3600e3, 15 * 60e3 * 2 ** Math.max(0, fails - 1));
const eigeneDomains = (env = {}) => String(env.EIGENE_DOMAINS || "").split(",").map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x));

/* Grenzen (kostenloser Tarif: 100.000 Anfragen/Tag, D1 100.000 geschriebene Zeilen/Tag, 50 Unteranfragen je Aufruf) */
/* ab 1.5.0: Zeitplan-Läufe starten alle 15 Min. mit einigen Sekunden Schwankung. Ohne Toleranz verpasst eine Aufgabe mit
   30-Minuten-Takt den Lauf, wenn er Sekunden früher startet als der vorige, und läuft erst nach 45 Min. (beobachtet beim
   E-Mail-Abruf am 08./09.12.2026). 2 Min. Toleranz ist kleiner als der Lauf-Abstand, verdoppelt also nie einen Abruf. */
export const TAKT_TOLERANZ_MS = 2 * 60e3;
export const LIMITS = {
  stepsPerRun: 10, // ausgeführte Aktionen je Lauf
  newItemsPerRun: 20,
  newItemsPerDay: 100,
  execPerDay: 50,
  subPerRun: 30, // Unteranfragen (z. B. Gesundheitscheck) je Lauf
  requestsPerDay: 20000, // 20 % des kostenlosen Tageskontingents
  writesPerDay: 20000, // 20 % von 100.000
  manualRunsPerHour: 6,
  jobFailsPause: 5, // nach so vielen Fehlschlägen in Folge wird eine Aufgabe angehalten
  attempts: 3, // Versuche je Aktion
  authFails: 30, // Fehlversuche je Absender in 10 Minuten
  itemTtlDays: 14,
  lockMs: 10 * 60e3,
  staleRunMs: 2 * 3600e3, // ohne Lauf seit 2 Stunden → gestört (Zeitplan: alle 15 Minuten)
};

/* ---------- Hilfen ---------- */
export async function sha256hex(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const json = (status, body) => ({ status, headers: { "content-type": "application/json", "cache-control": "no-store" }, body: JSON.stringify(body) });
const day = (t) => new Date(t).toISOString().slice(0, 10);
const rid = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
const str = (s, n) => String(s == null ? "" : s).slice(0, n);
const ID_RE = /^[0-9a-f]{32}$/;
/* Inhalt eines Vorgangs, dem eine Freigabe gilt (Änderung danach → Freigabe ungültig) */
export const itemHash = (it) => sha256hex(JSON.stringify({ type: it.action && it.action.type, args: (it.action && it.action.args) || null, titel: it.titel, detail: it.detail || "" }));
/* Externe Inhalte: nur als gekennzeichnete, gekürzte Daten; Steuerzeichen und Formatierungsversuche entfernt */
export function externText(s, n = 2000) {
  return str(s, n).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g, "").trim();
}

/* ---------- Einstellungen ---------- */
export function defaultSettings() {
  return { levels: Object.fromEntries(Object.entries(AREAS).map(([k, a]) => [k, a.def])), notaus: false, auto: {}, gesundheitStunde: 4, webseite: null };
}
/* Obergrenze aller Stufen auf dem Server (Worker-Variable AGENT_MAX_STUFE, z. B. "2" = nur Beobachten und Vorbereiten) –
   gilt zusätzlich zu den Grenzen je Bereich und lässt sich in der App nicht überschreiten */
export const stufenCap = (env = {}) => {
  const n = Number(env.AGENT_MAX_STUFE);
  return Number.isInteger(n) && n >= 0 && n <= 4 ? n : 4;
};
export function normSettings(s, env = {}) {
  const d = defaultSettings();
  const cap = stufenCap(env);
  const o = s && typeof s === "object" ? s : {};
  const levels = {};
  for (const [k, a] of Object.entries(AREAS)) {
    const v = Number(o.levels && o.levels[k]);
    levels[k] = Math.min(Number.isInteger(v) && v >= 0 ? v : d.levels[k], a.max, cap);
  }
  const auto = {};
  for (const [t, v] of Object.entries(o.auto || {})) if (ACTIONS[t] && ACTIONS[t].klasse === "ausfuehren" && !istVerboten(t) && v === true) auto[t] = true;
  const h = Number(o.gesundheitStunde);
  // ab 1.4.0: Adresse der eigenen Webseite (nur der Gründer ändert sie in der App; ungültig → keine Adresse)
  const w = pruefeWebAdresse(o.webseite);
  // ab 1.12.0: Claude-Anbindung abschaltbar (schränkt nur ein; Standard: an, damit nichts versehentlich ausfällt)
  return { levels, notaus: o.notaus === true, auto, gesundheitStunde: Number.isInteger(h) && h >= 0 && h < 24 ? h : d.gesundheitStunde, webseite: w.ok ? w.url : null, ...(o.claudeAus === true ? { claudeAus: true } : {}), ...(o.korrekturAktiv === true ? { korrekturAktiv: true } : {}), ...(o.rechercheAktiv === true ? { rechercheAktiv: true } : {}) }; // ab 1.13.0: korrekturAktiv/rechercheAktiv ebenso nur wenn gesetzt (Standard aus; nur der Gründer schaltet sie ein) // claudeAus nur wenn gesetzt: alter Einstellungsstand bleibt unverändert (Rückweg 1.11.0)
}

/* ---------- Berechtigung (einzige Stelle, die über Aktionen entscheidet) ---------- */
export function permit({ type, approved = false, extern = false }, settings, env = {}) {
  const def = ACTIONS[type];
  if (!def) return { ok: false, why: "unbekannte Aktion" };
  if (env.AGENT_AUS === "1") return { ok: false, why: "Agent abgeschaltet" };
  if (settings.notaus) return { ok: false, why: "Not-Aus aktiv" };
  if (def.klasse === "verboten" || istVerboten(type)) return { ok: false, why: "dauerhaft untersagt (Richtlinie des Gründers)", verboten: true };
  const area = def.area || "technik";
  const lvl = Math.min(settings.levels[area] ?? 0, stufenCap(env));
  if (lvl < NEED[def.klasse]) return { ok: false, why: "Stufe " + lvl + " (" + LEVELS[lvl] + ") reicht nicht" };
  if (def.klasse !== "ausfuehren") return { ok: true };
  if (approved) return { ok: true, via: "freigabe" };
  if (lvl >= 4 && settings.auto[type] && !extern) return { ok: true, via: "regel" };
  return { ok: false, why: extern ? "externe Quelle – Freigabe nötig" : "Freigabe nötig", needsApproval: true };
}

/* Priorität: Schwere (1–3), Bereich, Fälligkeit */
export function priority({ sev = 1, area = "technik", due = null }, now = Date.now()) {
  const w = { technik: 6, finanzen: 5, kundenservice: 5, email: 4, management: 3, instagram: 2, webseite: 2 }[area] || 1;
  const soon = due ? Math.max(0, 20 - Math.floor((due - now) / 36e5)) : 0;
  return Math.max(1, Math.min(3, sev)) * 100 + w * 5 + Math.min(20, soon);
}

/* ---------- Kontext eines Aufrufs: zählt Schreibvorgänge und Unteranfragen ---------- */
function ctxOf(deps, now) {
  const st = deps.store;
  const c = { now, env: deps.env || {}, writes: 0, sub: 0, created: 0, steps: 0, log: [], fetch: deps.fetch || ((...a) => fetch(...a)), ...(deps.warte ? { warte: deps.warte } : {}) }; // warte: nur Tests (Pausen zwischen Wiederholungen), sonst echte Pause // ungebunden aufgerufen scheitert fetch in der Cloudflare-Laufzeit („Illegal invocation“)
  const w = (f) => async (...a) => ((c.writes++), f.apply(st, a));
  c.store = { ...st, putMeta: w(st.putMeta), casMeta: w(st.casMeta), addItem: w(st.addItem), setStatus: w(st.setStatus), log: w(st.log), lock: w(st.lock), unlock: w(st.unlock), sweep: w(st.sweep) };
  for (const k of ["getMeta", "getItem", "openByIdem", "listItems", "recentItems", "countItems", "readLog"]) c.store[k] = st[k].bind(st);
  // ab 1.6.0: Auftragswarteschlange (eigene Tabelle); Schreibvorgänge werden ebenso gezählt
  const A = deps.auftraege;
  if (A) {
    const wa = (f) => async (...a) => ((c.writes++), f.apply(A, a));
    c.auftraege = { add: wa(A.add), setze: wa(A.setze), aufraeumen: wa(A.aufraeumen), get: A.get.bind(A), offen: A.offen.bind(A), liste: A.liste.bind(A), zaehlen: A.zaehlen.bind(A) };
  }
  c.protokoll = (e) => c.store.log({ ...e, v: AGENT_VERSION }, c.now);
  return c;
}
async function quota(c) {
  const k = "quota:" + day(c.now);
  const q = (await c.store.getMeta(k, c.now)) || { v: { req: 0, writes: 0, runs: 0, items: 0, exec: 0, sub: 0 } };
  return q.v;
}
async function addQuota(c, add) {
  const k = "quota:" + day(c.now);
  const q = await quota(c);
  for (const [a, b] of Object.entries(add)) q[a] = (q[a] || 0) + b;
  q.writes += c.writes + 1;
  await c.store.putMeta(k, q, c.now + 3 * 864e5);
  return q;
}
async function settingsOf(c) {
  const s = await c.store.getMeta("settings");
  return { s: normSettings(s && s.v, c.env), ver: s ? s.ver : 0 };
}

/* ---------- Vorgänge ---------- */
export async function createItem(c, { area, titel, detail = "", sev = 1, idem, action = null, extern = false, due = null, quelle = "agent" }) {
  if (action && istVerboten(action.type)) {
    // untersagte Aktionen gelangen nicht einmal in die Warteschlange; ein Hinweis zum Selbst-Erledigen ist möglich
    if (c.protokoll) await c.protokoll({ art: "schutz", was: "Untersagte Aktion abgewiesen", bereich: area, grund: str(action.type, 60) });
    return { ok: false, why: "dauerhaft untersagt", verboten: true };
  }
  if (c.created >= LIMITS.newItemsPerRun) return { ok: false, why: "Grenze je Lauf" };
  const q = await quota(c);
  if ((q.items || 0) + c.created >= LIMITS.newItemsPerDay) return { ok: false, why: "Tagesgrenze" };
  const key = idem || area + ":" + (await sha256hex(titel + "|" + JSON.stringify(action))).slice(0, 24);
  if (await c.store.openByIdem(key)) return { ok: false, why: "schon offen", dup: true };
  // ab 1.5.1: wiederkehrende Störungen erkennen – dieselbe Störung (gleicher Schlüssel) mehrmals neu aufgetreten,
  // nachdem sie sich zwischendurch erledigt hatte. Kennzeichnung im Titel und Hinweis auf eine tiefere Ursache; die
  // Schwere bleibt unverändert, es entsteht kein zusätzlicher Vorgang.
  const wieder = key.startsWith("gesundheit:") ? await wiederkehr(c, key) : 0;
  if (wieder >= WIEDERKEHR.ab) {
    titel = "Wiederkehrend (" + wieder + "× in " + WIEDERKEHR.tage + " Tagen): " + titel;
    detail = String(detail || "") + "\nWiederkehrende Störung: " + wieder + "× in " + WIEDERKEHR.tage + " Tagen aufgetreten und zwischendurch von selbst erledigt. Die Ursache liegt vermutlich tiefer als ein einzelner Aussetzer – bitte Ursache prüfen (Diagnose oder Reparaturauftrag), statt nur abzuwarten.";
  }
  const it = {
    id: rid(),
    idem: key,
    area,
    status: "offen",
    prio: priority({ sev, area, due }, c.now),
    created: c.now,
    updated: c.now,
    titel: str(titel, 160),
    detail: str(detail, String(key).startsWith("auftrag:e:") ? 3000 : 1500), // ab 1.8.0: vollständige Entscheidungsvorlagen
    sev,
    extern: !!extern,
    quelle,
    action: action ? { type: action.type, args: action.args || null } : null,
    expires: c.now + LIMITS.itemTtlDays * 864e5,
    due,
  };
  it.hash = await itemHash(it);
  if (!(await c.store.addItem(it))) return { ok: false, why: "schon offen", dup: true };
  c.created++;
  await c.protokoll({ art: "vorgang", was: "angelegt", bereich: area, ref: it.id, titel: it.titel, extern: it.extern, klasse: action ? ACTIONS[action.type] && ACTIONS[action.type].klasse : "info" });
  return { ok: true, item: it };
}
/* ab 1.5.1: Zähler je Störungsschlüssel (nur Zeitpunkte, höchstens 10, 30 Tage aufbewahrt) */
export const WIEDERKEHR = Object.freeze({ tage: 7, ab: 3 });
async function wiederkehr(c, key) {
  const k = "wieder:" + key.slice(0, 120);
  const alt = ((await c.store.getMeta(k, c.now)) || { v: { t: [] } }).v.t || [];
  const t = [...alt.filter((x) => c.now - x < 30 * 864e5), c.now].slice(-10);
  await c.store.putMeta(k, { t }, c.now + 30 * 864e5);
  return t.filter((x) => c.now - x < WIEDERKEHR.tage * 864e5).length;
}
/* Vorgang erledigt sich von selbst (z. B. Störung behoben) */
async function resolveIdem(c, idem, grund) {
  const it = await c.store.openByIdem(idem);
  if (it && (await c.store.setStatus(it.id, it.status, "erledigt", { grund }, c.now))) await c.protokoll({ art: "vorgang", was: "erledigt", bereich: it.area, ref: it.id, grund });
}

/* ---------- Ausführung ---------- */
async function execute(c, it, settings, deps) {
  const def = ACTIONS[it.action.type];
  const p = permit({ type: it.action.type, approved: it.status === "freigegeben", extern: it.extern }, settings, c.env);
  if (!p.ok) {
    await c.protokoll({ art: "schutz", was: "Ausführung verweigert", bereich: it.area, ref: it.id, grund: p.why });
    return false;
  }
  // Ausführungsvermerk VOR der Wirkung: ein abgebrochener Lauf führt dieselbe Aktion nie ein zweites Mal aus
  const mark = "done:" + it.idem + ":" + it.hash.slice(0, 16);
  if (!(await c.store.casMeta(mark, { at: c.now, id: it.id }, 0, c.now + 30 * 864e5, c.now))) {
    const m = await c.store.getMeta(mark, c.now);
    if (m && m.v && m.v.fehler) return false; // letzter Versuch gescheitert: Wartezeit läuft, später erneut
    await c.store.setStatus(it.id, it.status, "ausgefuehrt", { grund: "bereits ausgeführt (Doppelung verhindert)" }, c.now);
    await c.protokoll({ art: "schutz", was: "Doppelte Ausführung verhindert", bereich: it.area, ref: it.id });
    return false;
  }
  c.steps++;
  try {
    let res;
    if (it.action.type === "gesundheit.pruefen") res = await healthCheck(c, settings, deps);
    else if (it.action.type === "hinweis") res = { ok: true, text: "zur Kenntnis genommen" };
    else if (!def.connector) res = { ok: true, text: "vorbereitet – zur Übernahme durch den Gründer" };
    else {
      if (istVerboten(it.action.type)) throw new Error("dauerhaft untersagt"); // letzte Sperre direkt vor jeder Wirkung
      const con = (deps.connectors && deps.connectors[def.connector]) || (def.connector === "intern" ? INTERN : null);
      if (!con) throw new Error(def.connector + " nicht verbunden");
      res = await con.run(it.action.type, it.action.args || {}, { now: c.now, store: c.store });
    }
    await c.store.setStatus(it.id, it.status, "ausgefuehrt", { ergebnis: str(res && (res.text || (res.ok ? "erledigt" : "")), 300), via: p.via || "freigabe" }, c.now);
    await c.protokoll({ art: "aktion", was: def.titel, bereich: it.area, klasse: def.klasse, ref: it.id, ergebnis: "ausgeführt", via: p.via || "freigabe" });
    return true;
  } catch (e) {
    const tries = (it.versuche || 0) + 1;
    await c.store.putMeta(mark, { at: c.now, id: it.id, fehler: true }, c.now + 60e3); // erneuter Versuch erst nach 1 Minute
    await c.store.setStatus(it.id, it.status, tries >= LIMITS.attempts ? "fehler" : it.status, { versuche: tries, fehler: str(e && e.message, 200) }, c.now);
    await c.protokoll({ art: "aktion", was: def.titel, bereich: it.area, klasse: def.klasse, ref: it.id, ergebnis: "fehler", grund: str(e && e.message, 200), versuch: tries });
    return false;
  }
}

/* ---------- Täglicher technischer Gesundheitscheck (erster Anwendungsfall) ---------- */
async function probe(c, url, init0 = {}) {
  const { kopf, ...init } = init0;
  if (c.sub >= LIMITS.subPerRun) return { ok: false, status: 0, error: "Grenze Unteranfragen" };
  c.sub++;
  const t0 = Date.now();
  const ac = new AbortController();
  const tm = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await c.fetch(url, { ...init, signal: ac.signal, headers: { "user-agent": "vivalink-agent/" + AGENT_VERSION, ...(init.headers || {}) } });
    const text = await r.text();
    const hd = r.headers && typeof r.headers.get === "function" ? r.headers : null;
    const out = { ok: r.ok, status: r.status, text: text.slice(0, 200000), ms: Date.now() - t0, server: hd ? str(hd.get("server") || "", 40) : "", url: r.url || "" };
    // ab 1.4.0 (Webseiten-Prüfung): nur sicherheitsrelevante Kopfzeilen, gekürzt; keine Cookies
    if (kopf && hd) {
      out.headers = {};
      for (const n of ["strict-transport-security", "x-content-type-options", "x-frame-options", "content-security-policy", "referrer-policy", "permissions-policy"]) if (hd.get(n)) out.headers[n] = str(hd.get(n), 400);
      out.location = str(hd.get("location") || "", 200);
    }
    return out;
  } catch (e) {
    return { ok: false, status: 0, error: ac.signal.aborted ? "Zeitüberschreitung" : "nicht erreichbar (" + str(e && e.message, 60) + ")", ms: Date.now() - t0 };
  } finally {
    clearTimeout(tm);
  }
}
/* ab 1.5.0: Abruf für Datenquellen (Stripe, Cloudflare) – mitgezählt, mit Zeitlimit; Fehler werden in den Modulen eingeordnet */
function zaehlHttp(c) {
  return async (url, init = {}) => {
    if (c.sub >= LIMITS.subPerRun) throw new Error("Grenze Unteranfragen");
    c.sub++;
    const ac = new AbortController();
    const tm = setTimeout(() => ac.abort(), 10000);
    try {
      return await c.fetch(url, { ...init, signal: ac.signal, headers: { "user-agent": "vivalink-agent/" + AGENT_VERSION, ...(init.headers || {}) } });
    } finally {
      clearTimeout(tm);
    }
  };
}
export const HEALTH_CODES = {
  app_offline: { sev: 3, titel: "Management AI nicht erreichbar", rat: "Veröffentlichung (GitHub Pages) prüfen" },
  app_version: { sev: 2, titel: "Veröffentlichte App uneinheitlich", rat: "Version in core.js, sw.js und index.html vergleichen; ggf. erneut veröffentlichen" },
  sync_down: { sev: 3, titel: "Synchronisierungs-Server gestört", rat: "Worker „vivalink-sync“ prüfen (Cloudflare); Daten bleiben auf den Geräten" },
  ki_down: { sev: 2, titel: "KI-Gegenstelle gestört", rat: "Worker „vivalink-ki“ prüfen; lokaler Assistent arbeitet weiter" },
  agent_quota: { sev: 2, titel: "Agent nahe am kostenlosen Kontingent", rat: "Agent hält Nicht-Notwendiges an; Ursache prüfen" },
  agent_job: { sev: 2, titel: "Aufgabe des Agenten angehalten", rat: "Fehlerursache im Protokoll prüfen" },
  agent_stau: { sev: 2, titel: "Freigegebene Vorgänge werden nicht ausgeführt", rat: "Protokoll prüfen" },
  web_down: { sev: 3, titel: "Nicht erreichbar", rat: "Im Browser öffnen und beim Anbieter (Hosting, App-Plattform) prüfen; der Agent ändert dort nichts" },
  web_langsam: { sev: 1, titel: "Ungewöhnlich langsam", rat: "Im Browser öffnen; bei Dauer Statusseite des Anbieters prüfen (Squarespace, Cloudflare). Der Agent ändert nichts" },
  appstore_fehlt: { sev: 3, titel: "iOS-App im App Store nicht auffindbar", rat: "In App Store Connect den Status der App prüfen (z. B. aus dem Verkauf genommen, Vertrag/Steuerformulare, Land); der Agent ändert nichts" },
  stripe_zugang: { sev: 2, titel: "Stripe-Abruf gesperrt: Schlüssel ungültig, ohne Leserecht oder zu weit reichend", rat: "In Stripe einen eingeschränkten Schlüssel (rk_) nur mit Leserecht für Guthaben/Buchungen anlegen und als Geheimnis STRIPE_LESESCHLUESSEL beim Agenten hinterlegen; der Agent fragt erst nach einer Änderung wieder ab" },
  stripe_abruf: { sev: 1, titel: "Stripe-Abruf wiederholt gestört", rat: "Meist vorübergehend (Netz, Nutzungsgrenze); Statusseite von Stripe prüfen. Der Agent wiederholt mit Wartezeit" },
  webstatistik_zugang: { sev: 1, titel: "Besucherstatistik gesperrt: Token, Konto- oder Seitenkennung fehlerhaft", rat: "Cloudflare-Token nur mit „Account Analytics: Read“ sowie CF_WEB_KONTO und CF_WEB_SEITE prüfen; der Agent fragt erst nach einer Änderung wieder ab" },
  webstatistik_abruf: { sev: 1, titel: "Besucherstatistik wiederholt nicht abrufbar", rat: "Meist vorübergehend; Cloudflare-Statusseite prüfen. Der Agent wiederholt mit Wartezeit" },
  web_umleitung: { sev: 2, titel: "Unerwartete Weiterleitung", rat: "Sofort im Browser prüfen, wohin die Adresse führt; DNS- und Weiterleitungs-Einstellungen beim Anbieter kontrollieren. Der Agent ändert nichts" },
};
/* Art einer Störung (nur aus Statuscode und Fehlermeldung; keine Inhalte). 525/526: Cloudflare meldet ein Zertifikatsproblem. */
export const WEB_ART = Object.freeze({
  https: { text: "HTTPS-/Zertifikatsproblem", rat: "Zertifikat beim Anbieter prüfen (Squarespace und Cloudflare stellen es automatisch aus); direkt nach einem Domainwechsel kann die Ausstellung bis zu 24 Std. dauern" },
  dns: { text: "Adresse nicht auflösbar (DNS)", rat: "DNS-Einträge der Domain prüfen; nach einem Domainwechsel Ausbreitung abwarten" },
  zeit: { text: "Zeitüberschreitung (über 8 Sek.)", rat: "Statusseite des Anbieters prüfen" },
  server: { text: "Serverfehler beim Anbieter", rat: "Statusseite des Anbieters prüfen; meist vorübergehend" },
  seite: { text: "Seite nicht gefunden oder gesperrt", rat: "Adresse und Veröffentlichungsstatus der Seite prüfen" },
  netz: { text: "Verbindung fehlgeschlagen", rat: "Im Browser öffnen und beim Anbieter (Hosting, App-Plattform) prüfen" },
});
export function webFehlerArt(r) {
  if (r.status === 525 || r.status === 526 || r.status === 495 || r.status === 496) return "https";
  if (r.status >= 500) return "server";
  if (r.status >= 400) return "seite";
  const e = String(r.error || "");
  if (/cert|ssl|tls|handshake|x509/i.test(e)) return "https";
  if (/Zeitüberschreitung|timeout/i.test(e)) return "zeit";
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo|dns|resolve/i.test(e)) return "dns";
  return "netz";
}
/* Anbieter aus der öffentlichen Kopfzeile „server“ – nur zur Unterscheidung (z. B. Squarespace → Cloudflare beim Domainwechsel) */
export function webAnbieter(server) {
  const s = String(server || "");
  if (/squarespace/i.test(s)) return "Squarespace";
  if (/cloudflare/i.test(s)) return "Cloudflare";
  if (/github/i.test(s)) return "GitHub Pages";
  return s ? s.replace(/[^\w .\/-]/g, "").slice(0, 30) || null : null;
}
const hostBasis = (h) => String(h || "").toLowerCase().replace(/^www\./, "");
/* Langsam: deutlich über dem eigenen gleitenden Mittel (mind. 3 Messungen), mindestens 3 Sek.; Meldung erst bei 2× in Folge */
export const WEB_LANGSAM = Object.freeze({ faktor: 3, minMs: 3000, minMessungen: 3, folge: 2 });

/* ---------- Überwachung von Webseite und Kunden-App (nur öffentliche Erreichbarkeit, ohne Zugang) ----------
   Adressen kommen ausschließlich aus der Worker-Variable UEBERWACHUNG („Name=https://…“, durch Komma getrennt, höchstens
   4). Nur HTTPS, keine Zugangsdaten oder Schlüssel in der Adresse, nur GET. Gespeichert werden Status, Antwortzeit und ein
   Fingerabdruck der Seite (für „zuletzt geändert“) – keine Inhalte. Störung erst nach 2 Fehlschlägen in Folge (keine
   Fehlalarme bei kurzen Aussetzern); behoben erst, wenn eine Prüfung wieder erfolgreich ist. */
export const WEB_MAX = 4;
export function webZiele(env = {}) {
  const out = [];
  for (const teil of String(env.UEBERWACHUNG || "").split(",")) {
    const i = teil.indexOf("=");
    if (i < 1) continue;
    const name = teil.slice(0, i).trim(),
      url = teil.slice(i + 1).trim();
    if (!/^[A-Za-zÄÖÜäöüß0-9 -]{1,30}$/.test(name)) continue;
    let u;
    try {
      u = new URL(url);
    } catch {
      continue;
    }
    if (u.protocol !== "https:" || u.username || u.password || /(token|key|secret|passw|auth|sig)/i.test(u.search)) continue;
    const key = name.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!key || out.some((z) => z.key === key)) continue;
    out.push({ key, name, url: u.href });
    if (out.length >= WEB_MAX) break;
  }
  return out;
}
/* Supabase (Server der nativen Apps und der Verwaltung, ab 1.3.0): öffentliche Versionsabfrage einer Edge Function – ohne
   Schlüssel, ohne Datenbankzugriff, nur GET. Zählt nicht zu den 4 Web-Adressen. Grenze: belegt Erreichbarkeit des
   Projekts und der Edge Functions, nicht jeden Teil der Datenbank. */
export function supabaseZiel(env = {}) {
  let u;
  try {
    u = new URL(String(env.SUPABASE_PRUEFADRESSE || ""));
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !/^[a-z0-9]{10,40}\.supabase\.co$/.test(u.hostname) || u.username || u.password || u.search || !u.pathname.startsWith("/functions/v1/")) return null;
  // ab 1.21.0: Bezeichnung ohne Überdeutung – geprüft wird nur, ob eine Edge Function antwortet (nicht Datenbank, Anmeldung,
  // Zahlungen); vorher „Supabase (Server der Apps)“, was eine vollständige Prüfung nahelegte. Schlüssel und Verlauf unverändert.
  return { key: "supabase", name: "Supabase-Funktion (nur Erreichbarkeit)", url: u.href };
}
/* ab 1.4.0: die Webseite aus den Einstellungen des Gründers hat den festen Schlüssel „webseite“ – beim Domainwechsel ändert
   sich nur die Adresse, Verlauf und Messwerte (Antwortzeit, Anbieter) bleiben erhalten. Die Variable UEBERWACHUNG bleibt für
   weitere Adressen (z. B. Kunden-App); ein dortiger Eintrag „Webseite“ wird von der Einstellung ersetzt. */
export function webseiteZiel(s = {}) {
  const w = pruefeWebAdresse(s && s.webseite);
  return w.ok && w.url ? { key: "webseite", name: "Webseite", url: w.url } : null;
}
export const alleZiele = (env = {}, s = {}) => {
  const w = webseiteZiel(s);
  return [...(w ? [w] : []), ...webZiele(env).filter((z) => !w || z.key !== "webseite"), ...[supabaseZiel(env)].filter(Boolean)];
};
async function webCheck(c, s) {
  const ziele = alleZiele(c.env, s);
  if (!ziele.length) return { ok: true, text: "keine Adressen eingetragen" };
  const sum = [];
  for (const z of ziele) {
    const r = await probe(c, z.url, { redirect: "follow" });
    const m = ((await c.store.getMeta("web:" + z.key)) || { v: {} }).v;
    const ok = r.ok && r.status >= 200 && r.status < 400;
    const fp = ok ? (await sha256hex(r.text || "")).slice(0, 16) : m.fp || null;
    const art = ok ? null : webFehlerArt(r);
    // Weiterleitung auf eine fremde Domain (www. zählt nicht als fremd); nur der Hostname wird gespeichert
    let ziel = null;
    try {
      ziel = ok && r.url ? new URL(r.url).hostname : null;
    } catch {}
    const umgeleitet = ziel && hostBasis(ziel) !== hostBasis(new URL(z.url).hostname) ? ziel : null;
    const anbieter = ok ? webAnbieter(r.server) || m.anbieter || null : m.anbieter || null;
    const mess = m.msN || 0;
    const langsam = ok && mess >= WEB_LANGSAM.minMessungen && r.ms > Math.max(WEB_LANGSAM.faktor * (m.msMittel || 0), WEB_LANGSAM.minMs);
    const n = {
      name: z.name,
      ok,
      status: r.status || 0,
      fehler: ok ? null : str(r.error || "HTTP " + r.status, 80),
      art,
      ms: r.ms,
      at: c.now,
      fails: ok ? 0 : (m.fails || 0) + 1,
      seitOk: ok ? m.seitOk || c.now : m.seitOk || null,
      fp,
      geaendert: ok && m.fp && m.fp !== fp ? c.now : m.geaendert || null,
      anbieter,
      umgeleitet,
      // gleitendes Mittel nur aus normalen Antworten, damit Ausreißer die Messlatte nicht verschieben
      msMittel: ok && !langsam ? Math.round(mess ? 0.7 * (m.msMittel || r.ms) + 0.3 * r.ms : r.ms) : m.msMittel || null,
      msN: ok && !langsam ? mess + 1 : mess,
      langsamFolge: langsam ? (m.langsamFolge || 0) + 1 : 0,
    };
    if (!ok) n.seitOk = null;
    await c.store.putMeta("web:" + z.key, n);
    const idem = "gesundheit:web_down:" + z.key;
    if (ok) await resolveIdem(c, idem, "wieder erreichbar (HTTP " + r.status + ", " + r.ms + " ms)");
    else if (n.fails >= 2) await createItem(c, { area: "technik", titel: HEALTH_CODES.web_down.titel + ": " + z.name, detail: n.fehler + " bei " + n.fails + " Prüfungen in Folge. Art: " + WEB_ART[art].text + ". Empfehlung: " + WEB_ART[art].rat + (z.key === "supabase" ? ". Betrifft voraussichtlich die Kunden-Apps (iOS, Android) und die Verwaltung; Störungsseite status.supabase.com prüfen" : "") + ". Der Agent ändert dort nichts.", sev: HEALTH_CODES.web_down.sev, idem, action: { type: "hinweis" } });
    if (ok) {
      const il = "gesundheit:web_langsam:" + z.key;
      if (n.langsamFolge >= WEB_LANGSAM.folge) await createItem(c, { area: "technik", titel: HEALTH_CODES.web_langsam.titel + ": " + z.name, detail: r.ms + " ms statt üblich etwa " + n.msMittel + " ms, " + n.langsamFolge + " Prüfungen in Folge. Empfehlung: " + HEALTH_CODES.web_langsam.rat, sev: HEALTH_CODES.web_langsam.sev, idem: il, action: { type: "hinweis" } });
      else if (!langsam) await resolveIdem(c, il, "wieder normal schnell (" + r.ms + " ms)");
      const iu = "gesundheit:web_umleitung:" + z.key;
      if (umgeleitet) await createItem(c, { area: "technik", titel: HEALTH_CODES.web_umleitung.titel + ": " + z.name, detail: "Die Adresse führt jetzt zu „" + str(umgeleitet, 60) + "“. Empfehlung: " + HEALTH_CODES.web_umleitung.rat, sev: HEALTH_CODES.web_umleitung.sev, idem: iu, action: { type: "hinweis" } });
      else await resolveIdem(c, iu, "führt wieder zur eingetragenen Domain");
      // Anbieterwechsel (z. B. Squarespace → Cloudflare beim geplanten Domainwechsel): einmaliger Hinweis, keine Störung
      if (m.anbieter && anbieter && m.anbieter !== anbieter)
        await createItem(c, { area: "technik", titel: "Anbieterwechsel erkannt: " + z.name, detail: m.anbieter + " → " + anbieter + ". Falls geplant: Prüfliste „Nach dem Wechsel“ in docs/DOMAINWECHSEL.md abarbeiten (E-Mail, HTTPS, Weiterleitungen). Falls nicht geplant: sofort DNS-Einstellungen prüfen.", sev: 1, idem: "web_anbieter:" + z.key + ":" + anbieter, action: { type: "hinweis" } });
    }
    sum.push({ key: z.key, name: z.name, ok, status: n.status, ms: n.ms, fails: n.fails, geaendert: n.geaendert, art, anbieter, langsam, umgeleitet: !!umgeleitet });
  }
  await c.store.putMeta("web:letzter", { at: c.now, ziele: sum });
  const bad = sum.filter((x) => !x.ok);
  return { ok: true, text: bad.length ? bad.map((x) => x.name).join(", ") + " nicht erreichbar" : "alle " + sum.length + " erreichbar" };
}
/* ---------- iOS-App im App Store (ab 1.3.0, Abfrage überarbeitet in 1.5.1) ----------
   Öffentliche Abfrage über Apples „iTunes Search API“ (lookup), ohne Zugang, einmal täglich, Land über APPSTORE_LAND
   (Standard de). Gespeichert werden nur Version, Datum der Version, Bewertungsschnitt und -anzahl.
   Ab 1.5.1: nur die Parameter id/bundleId und country (mit entity/limit lehnt Apple Abrufe aus dem Cloudflare-Netz mit
   403 ab). Apple beantwortet dort auch eine unbekannte ID mit 403 statt „0 Treffer“; dann klärt EIN Abruf der
   öffentlichen Store-Seite apps.apple.com/<land>/app/id<ID> (404 = nicht im Store, 200/30x = vorhanden). Ergebnisarten:
   - ok: Treffer bzw. von Apple bestätigt „nicht im Store“ (vor dem ersten Fund: Start ausstehend, keine Störung);
   - nicht_erreichbar: Netz, Zeitlimit, 429, 5xx; fehlerhaft: unerwartete Antwort; aufgeschoben: Anfragegrenze des Laufs.
   Diese drei ändern den Stand nicht, führen zu höchstens 3 Versuchen pro Tag (Abstand 1 h) und erst nach 3 Tagen ohne
   gültige Antwort zu einem Hinweis (sev 1). Verschwinden einer zuvor gefundenen App: Störung nach 2 bestätigten
   Abfragen in Folge (sev 3). Neue Version: einmaliger Hinweis; Bewertungsschnitt fällt um mindestens 0,3: Hinweis. */
export const APPSTORE_LOOKUP = "https://itunes.apple.com/lookup";
export const APPSTORE_SEITE = "https://apps.apple.com/";
export const APPSTORE_ABFRAGE = Object.freeze({ wiederholungMs: 60 * 60e3, versucheProTag: 3, hinweisNachTagen: 3 });
const APPSTORE_ARTEN = Object.freeze({ nicht_erreichbar: "Apple vorübergehend nicht erreichbar", fehlerhaft: "unerwartete Antwort von Apple", aufgeschoben: "aufgeschoben (Anfragegrenze dieses Laufs)" });
export function appStoreKennung(env = {}) {
  const k = String(env.APPSTORE_IOS || "").trim();
  if (/^\d{6,12}$/.test(k)) return { id: k };
  if (/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+){1,6}$/.test(k) && k.length <= 120) return { bundleId: k };
  return null;
}
// Einordnung einer nicht verwertbaren Antwort (ab 1.5.1)
export function appStoreFehlerArt(r) {
  if (!r || /Grenze Unteranfragen/.test(r.error || "")) return "aufgeschoben";
  if (!r.status || r.status === 429 || r.status >= 500) return "nicht_erreichbar";
  return "fehlerhaft";
}
async function appStoreAbfrage(c, k, land) {
  const r = await probe(c, APPSTORE_LOOKUP + "?" + new URLSearchParams({ ...(k.id ? { id: k.id } : { bundleId: k.bundleId }), country: land }).toString());
  let j = null;
  try {
    j = r.ok ? JSON.parse(r.text) : null;
  } catch {}
  if (j && typeof j.resultCount === "number") {
    const a = j.resultCount > 0 && j.results && j.results[0] ? j.results[0] : null;
    return { art: "ok", treffer: !!a, a, weg: "Suche" };
  }
  // 403/404 ohne Inhalt: bei Apple aus dem Cloudflare-Netz auch „kein Treffer“ → Gegenprobe über die öffentliche Store-Seite
  if (k.id && (r.status === 403 || r.status === 404)) {
    const s = await probe(c, APPSTORE_SEITE + land + "/app/id" + k.id, { redirect: "manual" });
    if (s.status === 404) return { art: "ok", treffer: false, a: null, weg: "Store-Seite" };
    if (s.status === 200 || (s.status >= 301 && s.status <= 308)) return { art: "ok", treffer: true, a: null, weg: "Store-Seite" };
    return { art: appStoreFehlerArt(s), grund: s.error || "HTTP " + r.status + "/" + s.status };
  }
  return { art: r.ok ? "fehlerhaft" : appStoreFehlerArt(r), grund: r.ok ? "keine gültigen Daten" : r.error || "HTTP " + r.status };
}
async function appStoreCheck(c) {
  const k = appStoreKennung(c.env);
  const land = /^[a-z]{2}$/.test(String(c.env.APPSTORE_LAND || "")) ? c.env.APPSTORE_LAND : "de";
  const m = ((await c.store.getMeta("appstore:ios")) || { v: {} }).v;
  const q = await appStoreAbfrage(c, k, land);
  const hinweisIdem = "appstore:abfrage";
  if (q.art !== "ok") {
    const heute = day(c.now);
    const versuche = m.versucheTag === heute ? (m.versuche || 0) + 1 : 1;
    const fehlerSeit = m.fehlerSeit || c.now;
    await c.store.putMeta("appstore:ios", { ...m, at: c.now, abfrage: "nicht möglich (" + str(q.grund, 40) + ")", abfrageArt: q.art, versucheTag: heute, versuche, fehlerSeit });
    const tage = Math.floor((c.now - fehlerSeit) / 864e5);
    if (tage >= APPSTORE_ABFRAGE.hinweisNachTagen)
      await createItem(c, { area: "technik", titel: "App-Store-Abfrage seit " + tage + " Tagen nicht möglich", detail: "Zuletzt: " + APPSTORE_ARTEN[q.art] + " (" + str(q.grund, 60) + "). Der letzte bekannte Stand bleibt erhalten; eine Entfernung aus dem Store wird so nicht erkannt. Empfehlung: App im App Store öffnen und prüfen; bleibt es so, Abfrage in den Einstellungen des Agenten prüfen lassen.", sev: 1, idem: hinweisIdem, action: { type: "hinweis" } });
    const naechster = versuche < APPSTORE_ABFRAGE.versucheProTag ? c.now + APPSTORE_ABFRAGE.wiederholungMs : null;
    return { ok: true, naechster, text: "Abfrage bei Apple nicht möglich – " + APPSTORE_ARTEN[q.art] + " – keine Bewertung" + (naechster ? ", neuer Versuch in 1 h" : "") };
  }
  const a = q.a;
  const gefunden = q.treffer;
  const n = {
    at: c.now,
    abfrage: "ok",
    abfrageArt: "ok",
    weg: q.weg,
    gefunden,
    // ab 1.5.0: Solange die App noch nie im Store gefunden wurde (Start ausstehend, z. B. „Ready for Review“), ist ein
    // fehlender Treffer keine Störung. Erst nach dem ersten Fund gilt ein Verschwinden als Störung.
    jeGefunden: gefunden || !!m.jeGefunden,
    fehltFolge: gefunden ? 0 : (m.fehltFolge || 0) + 1,
    version: a ? str(a.version || "", 20) : m.version || null,
    versionDatum: a ? str(a.currentVersionReleaseDate || "", 30) : m.versionDatum || null,
    bewertung: a && typeof a.averageUserRating === "number" ? Math.round(a.averageUserRating * 100) / 100 : m.bewertung ?? null,
    bewertungen: a && typeof a.userRatingCount === "number" ? a.userRatingCount : m.bewertungen ?? null,
  };
  await c.store.putMeta("appstore:ios", n);
  await resolveIdem(c, hinweisIdem, "Abfrage bei Apple wieder möglich");
  const idem = "gesundheit:appstore_fehlt";
  const vText = n.version ? "Version " + n.version : "Version noch unbekannt";
  if (gefunden) await resolveIdem(c, idem, "wieder im App Store auffindbar (" + vText + ")");
  if (gefunden && !m.jeGefunden && m.gefunden === false) await createItem(c, { area: "technik", titel: "Kunden-App jetzt öffentlich im App Store (" + vText + ")", detail: "Erster Treffer der öffentlichen Abfrage bei Apple (Land " + land + ", über " + q.weg + "). Ab jetzt meldet der Agent ein Verschwinden aus dem Store als Störung. Nur zur Kenntnis.", sev: 1, idem: "appstore:erstmals", action: { type: "hinweis" } });
  else if (!gefunden && n.jeGefunden && n.fehltFolge >= 2) await createItem(c, { area: "technik", titel: HEALTH_CODES.appstore_fehlt.titel, detail: "Apple bestätigt bei " + n.fehltFolge + " Abfragen in Folge, dass die App nicht im Store ist (Land " + land + ", über " + q.weg + "). Empfehlung: " + HEALTH_CODES.appstore_fehlt.rat, sev: HEALTH_CODES.appstore_fehlt.sev, idem, action: { type: "hinweis" } });
  if (a && m.version && n.version && m.version !== n.version) await createItem(c, { area: "technik", titel: "Neue iOS-Version im App Store: " + n.version, detail: "Vorher " + str(m.version, 20) + ". Nur zur Kenntnis.", sev: 1, idem: "appstore:version:" + n.version, action: { type: "hinweis" } });
  if (a && typeof m.bewertung === "number" && typeof n.bewertung === "number" && m.bewertung - n.bewertung >= 0.3)
    await createItem(c, { area: "technik", titel: "Bewertung der iOS-App gesunken", detail: m.bewertung + " → " + n.bewertung + " (" + n.bewertungen + " Bewertungen). Empfehlung: neue Bewertungen in App Store Connect lesen; der Agent antwortet nicht.", sev: 2, idem: "appstore:bewertung:" + day(c.now), action: { type: "hinweis" } });
  return { ok: true, text: gefunden ? "im App Store, " + vText : n.jeGefunden ? "kein Treffer, von Apple bestätigt (" + n.fehltFolge + "× in Folge)" : "noch nicht öffentlich im App Store (Start ausstehend, von Apple bestätigt) – keine Störung" };
}
async function healthCheck(c, settings, deps) {
  const env = c.env;
  const res = [];
  const app = String(env.APP_URL || "").replace(/\/?$/, "/");
  if (app.length > 1) {
    const [core, sw, idx] = [await probe(c, app + "js/core.js"), await probe(c, app + "sw.js"), await probe(c, app + "index.html")];
    if (!core.ok || !idx.ok) res.push({ code: "app_offline", ok: false, detail: "HTTP " + (core.status || core.error) });
    else {
      const v = (core.text.match(/APP_VERSION = "([\d.]+)"/) || [])[1];
      const vs = sw.ok ? (sw.text.match(/VERSION = "([\d.]+)"/) || [])[1] : null;
      const ok = !!v && v === vs && idx.text.includes("?v=" + v);
      res.push({ code: "app_version", ok, detail: ok ? "Version " + v : "core " + v + " · sw " + vs, version: v });
      res.push({ code: "app_offline", ok: true, ms: core.ms });
    }
  }
  if (env.SYNC_URL) {
    const r = await probe(c, String(env.SYNC_URL).replace(/\/$/, "") + "/v1/health");
    res.push({ code: "sync_down", ok: r.ok && /"ok":true/.test(r.text || ""), detail: r.ok ? r.ms + " ms" : "HTTP " + (r.status || r.error) });
  }
  if (env.KI_URL) {
    const r = await probe(c, String(env.KI_URL).replace(/\/$/, "") + "/v1/ki/status", { headers: { origin: env.ALLOWED_ORIGIN || "" } });
    res.push({ code: "ki_down", ok: r.ok && /"ok":true/.test(r.text || ""), detail: r.ok ? r.ms + " ms" : "HTTP " + (r.status || r.error) });
    // ab 1.9.0: Version des KI-Workers merken – eine neue Bereitstellung löst einen neuen Integrationstest aus
    const kv = r.ok && (String(r.text || "").match(/"version":"(\d+\.\d+\.\d+)"/) || [])[1];
    if (kv) await c.store.putMeta("ki:versionStand", { v: kv, at: c.now }, c.now + 30 * 864e5);
  }
  for (const r of res) {
    const code = HEALTH_CODES[r.code];
    if (r.ok) await resolveIdem(c, "gesundheit:" + r.code, "beim Gesundheitscheck wieder in Ordnung");
    else await createItem(c, { area: "technik", titel: code.titel, detail: (r.detail ? r.detail + ". " : "") + "Empfehlung: " + code.rat, sev: code.sev, idem: "gesundheit:" + r.code, action: { type: "hinweis" } });
  }
  const sum = { at: c.now, ok: res.every((r) => r.ok), checks: res.map(({ code, ok, detail }) => ({ code, ok, detail: str(detail, 80) })) };
  await c.store.putMeta("gesundheit:letzter", sum);
  return { ok: true, text: sum.ok ? "alles in Ordnung (" + res.length + " Prüfungen)" : res.filter((r) => !r.ok).length + " Problem(e)" };
}

/* Warum wartet ein freigegebener Vorgang? Nur Analyse – ändert nichts und führt nichts aus (Richtlinie: keine neue
   Autonomie). Ursachen ohne Inhalte: Stufe, Not-Aus, Tagesgrenze, letzter technischer Fehler. */
export function stauUrsache(it, s, env, q = {}) {
  if (!it.action || !ACTIONS[it.action.type]) return "unbekannte Aktion";
  const p = permit({ type: it.action.type, approved: true, extern: it.extern }, s, env);
  if (!p.ok) return p.why;
  if ((q.exec || 0) >= LIMITS.execPerDay) return "Tagesgrenze für Ausführungen erreicht";
  if (it.fehler) return "letzter Versuch fehlgeschlagen (" + str(it.fehler, 60) + ")";
  return "Ursache unklar (wartet auf den nächsten Lauf)";
}
/* Selbstprüfung bei jedem Lauf: Kontingente, angehaltene Aufgaben, Stau freigegebener Vorgänge (mit Ursachen) */
async function selfCheck(c, q, s) {
  const near = q.req >= LIMITS.requestsPerDay * 0.8 || q.writes >= LIMITS.writesPerDay * 0.8;
  if (near) await createItem(c, { area: "technik", titel: HEALTH_CODES.agent_quota.titel, detail: `Heute ${q.req} Anfragen, ${q.writes} Schreibvorgänge (eigene Grenzen ${LIMITS.requestsPerDay}/${LIMITS.writesPerDay}, kostenlos 100.000).`, sev: 2, idem: "gesundheit:agent_quota", action: { type: "hinweis" } });
  else await resolveIdem(c, "gesundheit:agent_quota", "Kontingent wieder unkritisch");
  const st = (await c.store.listItems({ statuses: ["freigegeben"], limit: 50 })).filter((i) => c.now - i.updated > 3600e3);
  if (st.length) {
    const n = {};
    for (const it of st) {
      const u = s ? stauUrsache(it, s, c.env, q) : "Ursache unklar";
      n[u] = (n[u] || 0) + 1;
    }
    const ursachen = Object.entries(n).sort((a, b) => b[1] - a[1]).map(([u, k]) => k + "× " + u).join("; ");
    await createItem(c, { area: "technik", titel: HEALTH_CODES.agent_stau.titel, detail: st.length + " freigegebene Vorgänge seit über einer Stunde offen. Ursachen: " + ursachen + ". Empfehlung: Stufe bzw. Not-Aus prüfen oder den Vorgang ablehnen; der Agent ändert dafür nichts selbst.", sev: 2, idem: "gesundheit:agent_stau", action: { type: "hinweis" } });
  }
  else await resolveIdem(c, "gesundheit:agent_stau", "keine wartenden Vorgänge mehr");
}

/* ab 1.6.0: Werkzeugkasten für den Management-Kreislauf (vorhandene Prüfungen, Vorgänge, Sperrliste – keine neuen Rechte) */
const KIT = Object.freeze({
  version: AGENT_VERSION,
  pushPruefen, // ab 1.7.0: Benachrichtigungen (ohne Freigabe PUSH_AKTIV wirkungslos)
  istVerboten,
  stufenCap,
  createItem,
  resolveIdem,
  HEALTH_CODES,
  healthCheck,
  webCheck: (c, s) => (alleZiele(c.env, s).length ? webCheck(c, s) : { ok: false, text: "Überwachung nicht eingerichtet" }),
  appStoreCheck,
  appStoreKennung,
  webPruefungLauf: (c, s) => {
    const w = webseiteZiel(s);
    return w ? webPruefung(c, w, { probe, createItem, resolveIdem, eigeneDomains: eigeneDomains(c.env) }) : { ok: false, text: "keine Webseite eingetragen" };
  },
  kiAgent: (c, zweck, messages) => kiAgentClient(c.fetch)(c, zweck, messages),
  // ab 1.6.1: eigenen Hinweis-Vorgang erledigen (Aufräumen); true, wenn erledigt
  vorgangErledigen: async (c, idem, grund) => {
    const it = await c.store.openByIdem(idem);
    if (!it || it.status !== "offen") return false;
    await resolveIdem(c, idem, grund);
    return true;
  },
});

/* ---------- Ein Lauf (Zeitplan alle 15 Minuten bzw. manuell) ---------- */
export async function runCron(deps, { now = Date.now(), manual = null } = {}) {
  const c = ctxOf(deps, now);
  if (c.env.AGENT_AUS === "1") return { ok: false, why: "abgeschaltet" };
  const owner = rid();
  if (!(await c.store.lock("lauf", owner, LIMITS.lockMs, now))) return { ok: false, why: "läuft bereits" };
  const out = { ok: true, jobs: [], executed: 0 };
  try {
    const { s } = await settingsOf(c);
    const q = await quota(c);
    const prev = (await c.store.getMeta("run")) || { v: { n: 0 } };
    await c.store.putMeta("run", { at: now, n: (prev.v.n || 0) + 1, manual: !!manual });
    if (!manual) await messungStarten(c).catch(() => null); // ab 1.13.0: Beginn der 7-Tage-Messung (einmalig)
    // Notbremse Kontingent: über der eigenen Tagesgrenze nur noch Selbstprüfung
    const over = q.req >= LIMITS.requestsPerDay || q.writes >= LIMITS.writesPerDay;
    if (s.notaus || over) {
      if (over) await selfCheck(c, q, s);
      out.why = s.notaus ? "Not-Aus aktiv" : "Kontingent-Grenze";
      return out;
    }
    // Aufgaben
    const jobs = manual ? [manual] : Object.keys(JOBS);
    for (const name of jobs) {
      const job = JOBS[name];
      if (!job) continue;
      const lvl = s.levels[job.area] ?? 0;
      if (lvl < NEED[job.klasse]) continue;
      const js = ((await c.store.getMeta("job:" + name)) || { v: {} }).v;
      if (js.pausiert && !manual) continue;
      // ab 1.5.0: gesperrt bis die Zugangsdaten sich ändern; vorübergehende Störungen erst nach Ablauf der Wartezeit
      const fp = await fingerabdruck(name, c.env);
      if (js.gesperrt && !manual && js.gesperrt.fp === fp) continue;
      if (js.naechster && !manual && now < js.naechster) continue;
      // ab 1.5.1: Wechsel des Stripe-Modus (Prüfung → Abruf nach Aktivierung) macht die Aufgabe sofort fällig
      const modus = name === "stripe" ? (stripeAktiv(c.env) ? "abruf" : "pruefung") : null;
      const due = manual || (modus && js.modus !== modus) || job.everyRun || (job.daily && js.lastDay !== day(now) && new Date(now).getUTCHours() >= s.gesundheitStunde) || (job.everyMs && (!js.last || now - js.last >= job.everyMs - TAKT_TOLERANZ_MS)) || (js.naechster && now >= js.naechster); // ab 1.5.0: Wiederholung nach Wartezeit
      if (!due) continue;
      try {
        let r;
        if (name === "gesundheit") r = await healthCheck(c, s, deps);
        else if (name === "selbstpruefung") r = (await selfCheck(c, q, s), { ok: true, text: "ok" });
        else if (name === "erreichbarkeit") {
          if (!alleZiele(c.env, s).length) continue; // nicht eingerichtet: kein Abruf, kein Protokolleintrag
          r = await webCheck(c, s);
        } else if (name === "webpruefung") {
          const w = webseiteZiel(s);
          if (!w) continue; // keine Webseite eingetragen: kein Abruf, kein Protokolleintrag
          r = await webPruefung(c, w, { probe, createItem, resolveIdem, eigeneDomains: eigeneDomains(c.env) });
        } else if (name === "appstore") {
          if (!appStoreKennung(c.env)) continue; // nicht eingerichtet: kein Abruf, kein Protokolleintrag
          r = await appStoreCheck(c);
        } else if (name === "email") {
          if (!emailBereit(c.env)) continue;
          r = await emailAbruf(c, createItem, { eigeneDomains: eigeneDomains(c.env) });
          if (!r) continue; // nicht verbunden: kein Abruf, kein Protokolleintrag
        } else if (name === "stripe") {
          r = await stripeJob(c, { http: zaehlHttp(c), budget: () => LIMITS.subPerRun - c.sub });
          if (!r) continue; // nicht eingerichtet: kein Abruf, kein Protokolleintrag
        } else if (name === "webstatistik") {
          r = await webStatJob(c, { http: zaehlHttp(c) });
          if (!r) continue;
        }
        await c.store.putMeta("job:" + name, { ...js, last: now, lastDay: job.daily ? day(now) : js.lastDay, fails: 0, pausiert: false, ergebnis: str(r && r.text, 200), gesperrt: null, naechster: (r && r.naechster) || null, fehlerArt: null, fehler: null, ...(modus ? { modus } : {}) }); // ab 1.5.1: Aufgabe kann einen früheren neuen Versuch anfordern (App Store)
        if (name !== "selbstpruefung") await c.protokoll({ art: "aufgabe", was: job.titel, bereich: job.area, klasse: job.klasse, ergebnis: str(r && r.text, 200), manuell: !!manual });
        out.jobs.push({ name, ok: true, text: r && r.text });
        if (!job.everyRun) await resolveIdem(c, "gesundheit:agent_job:" + name, "Aufgabe läuft wieder");
        // ab 1.5.0: alte Zugangsstörungen nach erfolgreichem Abruf automatisch schließen (Code in agent-email unverändert)
        if (name === "email" && r && r.ok) await resolveIdem(c, "gesundheit:email_zugang", "E-Mail-Abruf wieder erfolgreich");
        if (name === "stripe") for (const k of ["stripe_zugang", "stripe_abruf"]) await resolveIdem(c, "gesundheit:" + k, "Stripe-Abruf wieder erfolgreich");
        if (name === "webstatistik") for (const k of ["webstatistik_zugang", "webstatistik_abruf"]) await resolveIdem(c, "gesundheit:" + k, "Besucherstatistik wieder abrufbar");
      } catch (e) {
        const fails = (js.fails || 0) + 1;
        const art = e && FEHLER_ARTEN[e.art] ? e.art : null;
        const hc = e && HEALTH_CODES[e.code] ? e.code : null;
        if (art && SPERR_ARTEN.includes(art)) {
          // keine Wiederholung mit denselben Zugangsdaten (schützt fremde Konten vor Fehlversuchen); keine Pause nötig
          await c.store.putMeta("job:" + name, { ...js, last: now, fails, pausiert: false, gesperrt: { art, fp, seit: now }, naechster: null, fehlerArt: art, fehler: str(e.message, 200) });
          await c.protokoll({ art: "aufgabe", was: job.titel, bereich: job.area, ergebnis: "gesperrt", grund: str(e.message, 200), fehlerArt: art });
          if (hc) await createItem(c, { area: "technik", titel: HEALTH_CODES[hc].titel, detail: FEHLER_ARTEN[art] + ". " + str(e.message, 200) + ". " + HEALTH_CODES[hc].rat + ".", sev: art === "sicherheit" ? 3 : HEALTH_CODES[hc].sev, idem: "gesundheit:" + hc, action: { type: "hinweis" } });
          out.jobs.push({ name, ok: false, art });
          continue;
        }
        const pausiert = fails >= LIMITS.jobFailsPause;
        const naechster = art === "voruebergehend" && !pausiert ? now + wartezeit(fails) : null;
        await c.store.putMeta("job:" + name, { ...js, last: now, fails, pausiert, naechster, fehlerArt: art, fehler: str(e && e.message, 200) });
        await c.protokoll({ art: "aufgabe", was: job.titel, bereich: job.area, ergebnis: "fehler", grund: str(e && e.message, 200), pausiert, ...(art ? { fehlerArt: art } : {}) });
        if (art === "voruebergehend" && hc && fails >= 3) await createItem(c, { area: "technik", titel: HEALTH_CODES[hc].titel, detail: fails + " Fehlschläge in Folge. " + FEHLER_ARTEN[art] + ". " + HEALTH_CODES[hc].rat + ".", sev: HEALTH_CODES[hc].sev, idem: "gesundheit:" + hc, action: { type: "hinweis" } });
        if (pausiert) await createItem(c, { area: "technik", titel: HEALTH_CODES.agent_job.titel + ": " + job.titel, detail: fails + " Fehlschläge in Folge, zuletzt: " + str(e && e.message, 200) + ". Mit „Erneut ausführen“ wieder starten.", sev: 2, idem: "gesundheit:agent_job:" + name, action: { type: "hinweis" } });
        out.jobs.push({ name, ok: false, ...(art ? { art } : {}) });
      }
    }
    // Ausführung: freigegebene bzw. per Regel erlaubte Vorgänge (begrenzt je Lauf und Tag)
    if (!manual) {
      const items = await c.store.listItems({ statuses: ["freigegeben", "offen"], limit: 100 });
      for (const it of items) {
        if (c.steps >= LIMITS.stepsPerRun || (q.exec || 0) + c.steps >= LIMITS.execPerDay) break;
        if (it.expires && it.expires < now && it.status === "offen") {
          await c.store.setStatus(it.id, "offen", "verfallen", { grund: "nach " + LIMITS.itemTtlDays + " Tagen ohne Entscheidung" }, now);
          await c.protokoll({ art: "vorgang", was: "verfallen", bereich: it.area, ref: it.id });
          continue;
        }
        if (!it.action || !ACTIONS[it.action.type]) continue;
        const def = ACTIONS[it.action.type];
        if (it.status === "offen" && !(def.klasse === "ausfuehren" && permit({ type: it.action.type, extern: it.extern }, s, c.env).ok)) continue;
        if (it.status === "freigegeben" || def.klasse === "ausfuehren") {
          if (await execute(c, it, s, deps)) out.executed++;
        }
      }
    }
    // ab 1.6.0: Management-Kreislauf (Erkennen → Planen → Richtlinienprüfung → Ausführen/Verteilen → Prüfen → Lernen).
    // Fehler im Kreislauf stören die bewährten Aufgaben nicht; sie werden protokolliert.
    if (!manual && c.auftraege) {
      try {
        out.kreislauf = await kreislauf(c, s, deps, KIT);
      } catch (e) {
        out.kreislauf = { fehler: true };
        await c.protokoll({ art: "auftrag", was: "Kreislauf-Fehler", grund: str(e && e.message, 200) });
      }
    }
    // ab 1.13.0: serverseitige Wartung und Reparaturen (stündlich, begrenzt, mit Wirkungsprüfung)
    if (!manual) {
      try {
        out.wartung = await wartung(c, { jobs: Object.keys(JOBS), pauseNach: LIMITS.jobFailsPause, wechsel: c.auftraege ? wechselAuftrag : null, technikAufraeumen, createItem });
      } catch (e) {
        out.wartung = { fehler: true };
        await c.protokoll({ art: "wartung", was: "Wartungsfehler", grund: str(e && e.message, 200) });
      }
    }
    if (new Date(now).getUTCHours() === 3 && (await c.store.casMeta("sweep:" + day(now), 1, 0, now + 2 * 864e5))) await c.store.sweep(now);
    return out;
  } finally {
    await addQuota(c, { runs: 1, req: manual ? 0 : 1, items: c.created, exec: c.steps, sub: c.sub });
    await c.store.unlock("lauf", owner);
  }
}

/* ---------- HTTP-Schnittstelle für die App ---------- */
async function blocked(store, client, now) {
  if (!client) return false;
  const k = "rl:" + (await sha256hex("rl:" + client)).slice(0, 24);
  const r = await store.getMeta(k, now);
  return !!(r && r.v.n >= LIMITS.authFails && r.v.until > now);
}
async function authFailed(store, client, now) {
  if (!client) return;
  const k = "rl:" + (await sha256hex("rl:" + client)).slice(0, 24);
  const r = await store.getMeta(k, now);
  const cur = r && r.v.until > now ? r.v : { n: 0, until: now + 600e3 };
  cur.n++;
  await store.putMeta(k, cur, cur.until);
}
/* Zugang: Tresor-Kennung und -Zugang der Synchronisierung (nur lesend geprüft, gesperrte Tresore abgewiesen) */
async function authorize(vaultStore, b, auth) {
  const tok = String(auth || "").replace(/^Bearer\s+/i, "");
  if (!b || !ID_RE.test(String(b.vault || "")) || !/^[0-9a-f]{64}$/.test(tok)) return null;
  const cur = await vaultStore.get("v:" + b.vault);
  if (!cur || cur.revoked || cur.th !== (await sha256hex(tok))) return null;
  return { owner: await sha256hex("agent:" + b.vault) };
}
/* Eigentümer: nur der Tresor des Gründers (Worker-Variable AGENT_OWNER = Prüfsumme „agent:<Tresor-Kennung>“, mehrere
   durch Komma). Ohne Eintrag lehnt der Agent jede Bedienung ab – den Synchronisierungs-Server kann jeder erreichen und
   einen eigenen Tresor anlegen; ein gültiger Tresor allein genügt deshalb nicht. */
const owners = (env = {}) => String(env.AGENT_OWNER || "").split(",").map((x) => x.trim()).filter((x) => /^[0-9a-f]{64}$/.test(x));

export async function handleAgent({ method, path, auth, body, client = "", now = Date.now(), query = "" }, deps) {
  const { store, vaultStore } = deps;
  if (method === "GET" && path === "/v1/agent/google/rueckruf") {
    // Rückruf der Google-Zustimmung: ohne Gerätezugang erreichbar, geschützt durch den einmaligen Zustand (state)
    if (await blocked(store, client, now)) return json(429, { error: "too many attempts" });
    // Fehlversuch vor der Antwort vollständig zählen (ab 2.62): googleRueckruf ruft fehlversuch() ohne await auf – ein
    // schneller nächster Versuch las sonst den alten Zählerstand und die Sperre griff zu spät. Der E-Mail-Teil bleibt
    // byte-gleich mit dem bereitgestellten Stand (tests/agent-daten-150.spec.mjs), deshalb wird hier gewartet.
    let zaehlen = null;
    const antwort = await googleRueckruf(ctxOf(deps, now), new URLSearchParams(query), { fehlversuch: () => (zaehlen = authFailed(store, client, now)) });
    if (zaehlen) await zaehlen;
    return antwort;
  }
  if (method === "GET" && path === "/v1/agent/health") {
    // öffentlich, ohne Unternehmensdaten: lebt der Agent, Not-Aus, offene technische Störungen (nur Kennungen)
    const run = await store.getMeta("run");
    const s = normSettings(((await store.getMeta("settings")) || {}).v, deps.env);
    const open = (await store.listItems({ statuses: ["offen"], limit: 100 })).filter((i) => i.idem.startsWith("gesundheit:")).map((i) => i.idem.slice(11));
    const age = run ? Math.round((now - run.v.at) / 60e3) : null;
    return json(200, { ok: run ? now - run.v.at < LIMITS.staleRunMs : false, service: "vivalink-agent", version: AGENT_VERSION, letzterLaufMin: age, notaus: s.notaus || (deps.env || {}).AGENT_AUS === "1", stoerungen: open });
  }
  // ab 1.13.0: geschützter Korrekturablauf (GitHub Actions) – Zugang nur mit GitHub-OIDC-Nachweis, nur wenn freigegeben
  const tm = method === "POST" && path.match(/^\/v1\/agent\/technik\/(auftrag|ergebnis)$/);
  if (tm) {
    if (await blocked(store, client, now)) return json(429, { error: "too many attempts" });
    if (typeof body !== "string" || body.length > 8000) return json(413, { error: "too large" });
    const c = ctxOf(deps, now);
    const { s } = await settingsOf(c);
    if (!s.korrekturAktiv) return json(404, { error: "not found" });
    if (s.notaus || c.env.AGENT_AUS === "1") return json(423, { error: "Not-Aus aktiv" });
    const n = await ablaufPruefen(c, auth, c.fetch);
    if (!n.ok) {
      await authFailed(store, client, now);
      return json(401, { error: "unauthorized", grund: str(n.grund, 40) });
    }
    let b;
    try {
      b = JSON.parse(body || "{}");
    } catch {
      return json(400, { error: "bad json" });
    }
    try {
      const r = tm[1] === "auftrag" ? await technikAuftrag(c, s) : await technikErgebnis(c, s, b, { createItem });
      return json(r.status, r.body);
    } finally {
      await addQuota(c, { req: 1 });
    }
  }
  // ab 1.6.0: Claude-Kanal (Sitzung über Einmal-Kennung im Postfach) und Nachweis für den KI-Worker – ohne Gerätezugang
  const cm = method === "POST" && path.match(/^\/v1\/agent\/(claude\/(sitzung|auftraege|annehmen|ergebnis|abbrechen|ki-probe)|ki-nachweis)$/);
  if (cm) {
    if (await blocked(store, client, now)) return json(429, { error: "too many attempts" });
    if (typeof body !== "string" || body.length > 20000) return json(413, { error: "too large" });
    let b;
    try {
      b = JSON.parse(body);
    } catch {
      return json(400, { error: "bad json" });
    }
    if (!deps.auftraege) return json(503, { error: "nicht eingerichtet" });
    const c = ctxOf(deps, now);
    try {
      if (cm[1] === "ki-nachweis") {
        const r = await kiNachweis(c, b.nonce, b.h);
        if (r.status !== 200) await authFailed(store, client, now);
        return json(r.status, r.body);
      }
      const { s } = await settingsOf(c);
      if (s.notaus || c.env.AGENT_AUS === "1") return json(423, { error: "Not-Aus aktiv" });
      if (s.claudeAus || c.env.CLAUDE_AUS === "1") return json(423, { error: "Claude-Anbindung abgeschaltet" });
      if (cm[2] === "sitzung") {
        if (!deps.postfach) return json(503, { error: "nicht eingerichtet" });
        const r = await claudeSitzung(c, deps.postfach, b.nonce);
        if (r.status !== 200) await authFailed(store, client, now);
        return json(r.status, r.body);
      }
      if (!(await claudeSitzungOk(c, b.sitzung))) {
        await authFailed(store, client, now);
        return json(401, { error: "Sitzung ungültig oder abgelaufen" });
      }
      if (cm[2] === "ki-probe") {
        // ab 1.8.0: echter, kontrollierter KI-Aufruf über den Agenten (höchstens 3 je Tag, zählt zur KI-Tagesgrenze)
        const pk = "ki:probe:" + new Date(now).toISOString().slice(0, 10);
        const pn = ((await c.store.getMeta(pk, now)) || { v: 0 }).v;
        if (pn >= 3) return json(429, { error: "höchstens 3 Prüfaufrufe je Tag" });
        await c.store.putMeta(pk, pn + 1, now + 2 * 864e5);
        const t0 = Date.now();
        c.pruefaufruf = true; // ab 1.13.0: Prüfaufruf zählt nicht als KI-Analyse
        const k = await KIT.kiAgent(c, "bewertung", [{ role: "user", content: "Kontrollierter Prüfaufruf des Hintergrund-Agenten. Antworte nur mit: OK" }]);
        const ok = !!(k && k.text && !k.fehler);
        await c.protokoll({ art: "ki", was: "KI-Prüfaufruf (Claude-Kanal)", ergebnis: ok ? "ok" : "fehler", grund: ok ? "Antwort erhalten" : str(k && k.text, 120) });
        const l = ((await c.store.getMeta("ki:letzter", now)) || {}).v || null;
        return json(200, { ok, ms: Date.now() - t0, antwort: ok ? str(k.text, 200) : null, modell: ok ? k.modell || null : null, fehler: ok ? null : { klasse: k && k.fehler, text: k && k.text, status: (l && l.status) || null, cf: (l && l.cf) || null, rueckfrageAngekommen: l ? (l.rueckfrageAngekommen ?? null) : null, schritt: (l && l.schritt) || null } });
      }
      const id = str(b.id, 32),
        ver = Number(b.ver);
      const r = cm[2] === "auftraege" ? await claudeAuftraege(c) : cm[2] === "annehmen" ? await claudeAnnehmen(c, id, ver) : cm[2] === "ergebnis" ? await claudeErgebnis(c, id, ver, b.ergebnis) : await claudeAbbrechen(c, id, ver, b.grund);
      return json(r.status, r.body);
    } finally {
      await addQuota(c, { req: 1 });
    }
  }
  if (method !== "POST" || !/^\/v1\/agent\/(status|eingang|entscheiden|einstellungen|protokoll|ausfuehren|daten|google\/start|google\/trennen|auftraege|zusammenfassung|claude\/koppeln|claude\/entkoppeln|push\/status|push\/abo|push\/abmelden|technik\/melden|technik)$/.test(path)) return json(404, { error: "not found" });
  if (await blocked(store, client, now)) return json(429, { error: "too many attempts" });
  if (typeof body !== "string" || body.length > 20000) return json(413, { error: "too large" });
  let b;
  try {
    b = JSON.parse(body);
  } catch {
    return json(400, { error: "bad json" });
  }
  const a = await authorize(vaultStore, b, auth);
  if (!a) {
    await authFailed(store, client, now);
    return json(401, { error: "unauthorized" });
  }
  if (!owners(deps.env).includes(a.owner)) {
    await authFailed(store, client, now);
    return json(403, { error: owners(deps.env).length ? "fremder Speicher" : "nicht zugeordnet" });
  }
  const wer = "geraet:" + a.owner.slice(0, 12);
  const c = ctxOf(deps, now);
  const what = path.slice(10);
  const { s, ver } = await settingsOf(c);
  try {
    if (what === "push/status") return json(200, await pushStatus(c));
    // ab 1.13.0: technische Warteschlange für den Korrekturablauf (nur mit Freigabe korrekturAktiv)
    if (what === "technik/melden") {
      const r = await technikMelden(c, s, b.stoerung);
      return json(r.status, r.body);
    }
    if (what === "technik") return json(200, await technikUebersicht(c, s));
    if (what === "push/abo") {
      const r = await pushAbo(c, b.abo, wer);
      return json(r.status, r.body);
    }
    if (what === "push/abmelden") {
      const r = await pushAbmelden(c, typeof b.endpoint === "string" ? b.endpoint : null, wer);
      return json(r.status, r.body);
    }
    if (what === "status") {
      const run = await c.store.getMeta("run");
      const jobs = {};
      for (const n of Object.keys(JOBS)) {
        const v = ((await c.store.getMeta("job:" + n)) || {}).v || {};
        jobs[n] = { titel: JOBS[n].titel, ...v, gesperrt: v.gesperrt ? { art: v.gesperrt.art, seit: v.gesperrt.seit } : null }; // ohne Fingerabdruck
      }
      const q = await quota(c);
      return json(200, {
        version: AGENT_VERSION,
        abgeschaltet: c.env.AGENT_AUS === "1",
        push: { bereit: pushBereit(c.env) },
        einstellungen: s,
        einstellungenVer: ver,
        bereiche: Object.fromEntries(Object.entries(AREAS).map(([k, x]) => [k, { ...x, max: Math.min(x.max, stufenCap(c.env)) }])),
        stufenGrenze: stufenCap(c.env),
        stufen: LEVELS,
        aktionen: Object.fromEntries(Object.entries(ACTIONS).map(([k, a]) => [k, { titel: a.titel, klasse: a.klasse, bereich: a.area }])),
        letzterLauf: run ? run.v.at : null,
        laeufe: run ? run.v.n : 0,
        aufgaben: jobs,
        gesundheit: ((await c.store.getMeta("gesundheit:letzter")) || {}).v || null,
        ueberwachung: alleZiele(c.env, s).length ? ((await c.store.getMeta("web:letzter")) || {}).v || { at: null, ziele: alleZiele(c.env, s).map((z) => ({ key: z.key, name: z.name, ok: null })) } : null,
        webseite: { url: s.webseite || null, pruefung: s.webseite ? ((await c.store.getMeta("webpruefung:webseite")) || {}).v || null : null },
        appstore: appStoreKennung(c.env) ? ((await c.store.getMeta("appstore:ios")) || {}).v || { at: null } : null,
        kontingent: { ...q, grenzen: { anfragen: LIMITS.requestsPerDay, schreiben: LIMITS.writesPerDay, kostenlos: 100000 } },
        offen: await c.store.countItems("offen"),
        email: await emailStatus(c),
        auftraege: c.auftraege ? { offen: (await c.auftraege.zaehlen()).filter((r) => OFFENSTATUS.includes(r.status)).reduce((x, r) => x + r.n, 0), lagebild: (((await c.store.getMeta("lagebild:letzter")) || {}).v || {}).kurz || null } : null,
      });
    }
    if (what === "auftraege") {
      // ab 1.6.0: gemeinsame Auftragswarteschlange (Übersicht, Abbrechen, Ausführung durch die App)
      if (!c.auftraege) return json(503, { error: "nicht eingerichtet" });
      if (!b.aktion || b.aktion === "liste") return json(200, await uebersicht(c));
      if (b.aktion === "abbrechen") {
        const r = await gruenderAbbrechen(c, wer, str(b.id, 32));
        return json(r.status, r.body);
      }
      if (s.notaus || c.env.AGENT_AUS === "1") return json(423, { error: "Not-Aus aktiv" });
      if (b.aktion === "app_holen") return json(200, { auftraege: await appHolen(c, wer) });
      if (b.aktion === "app_ergebnis") {
        const r = await appErgebnis(c, wer, str(b.id, 32), Number(b.ver), b.ergebnis);
        return json(r.status, r.body);
      }
      return json(400, { error: "aktion" });
    }
    if (what === "claude/koppeln") {
      const r = await claudeKoppeln(c, b.k, wer);
      return json(r.status, r.body);
    }
    if (what === "claude/entkoppeln") {
      const r = await claudeEntkoppeln(c, wer);
      return json(r.status, r.body);
    }
    if (what === "zusammenfassung") {
      // ab 1.6.0: datensparsame Zusammenfassung v2; ab 1.6.1 verfügbar, Übertragung nur nach persönlicher Freigabe, Widerruf immer möglich
      const aktiv = ZF_AKTIV;
      if (!b.aktion || b.aktion === "status") return json(200, await zfStatus(c.store, now, aktiv));
      if (b.aktion === "widerrufen") {
        const r = await zfWiderrufen(c.store, now);
        await c.protokoll({ art: "einstellung", wer, was: "Zusammenfassung widerrufen (gelöscht, Epoche " + r.epoche + ")" });
        return json(200, r);
      }
      if (b.aktion === "freigeben") {
        const r = await zfFreigeben(c.store, wer, now, aktiv);
        if (r.ok) await c.protokoll({ art: "einstellung", wer, was: "Zusammenfassung freigegeben (Epoche " + r.freigabe.epoche + ")" });
        return json(r.ok ? 200 : 423, r);
      }
      if (b.aktion === "speichern") {
        const r = await zfSpeichern(c.store, b.zusammenfassung, now, aktiv);
        if (r.ok) await c.protokoll({ art: "zusammenfassung", wer, was: r.unveraendert ? "unverändert (keine zweite Übertragung)" : "gespeichert", grund: "Prüfsumme " + r.hash });
        return json(r.ok ? 200 : r.aus ? 423 : 422, r);
      }
      return json(400, { error: "aktion" });
    }
    if (what === "daten") {
      // ab 1.5.0: nur Summen (Stripe-Monate, Guthaben, Besucher je Tag) – keine Einzelbuchungen, keine Zugangsdaten
      const jobs = {};
      for (const n of ["stripe", "webstatistik"]) jobs[n] = ((await c.store.getMeta("job:" + n)) || {}).v || {};
      return json(200, await datenAntwort(c, jobs));
    }
    if (what === "google/start") {
      const r = await googleStart(c, wer);
      return json(r.status, r.body);
    }
    if (what === "google/trennen") {
      const r = await googleTrennen(c, wer);
      return json(r.status, r.body);
    }
    if (what === "eingang") {
      const items = await c.store.listItems({ statuses: ["offen", "freigegeben"], limit: 100 });
      const recent = (await c.store.recentItems(now - 7 * 864e5, 50)).filter((i) => !["offen", "freigegeben"].includes(i.status));
      return json(200, { items, recent });
    }
    if (what === "protokoll") return json(200, { eintraege: await c.store.readLog(Number(b.seit) || now - 30 * 864e5, Math.min(500, Number(b.max) || 200)) });
    if (what === "einstellungen") {
      if (!b.neu) return json(200, { einstellungen: s, ver });
      if (!Number.isInteger(b.ver) || b.ver !== ver) return json(409, { error: "geändert", ver });
      if (b.neu && b.neu.webseite != null && b.neu.webseite !== "" && !pruefeWebAdresse(b.neu.webseite).ok) return json(400, { error: "Webseite: " + pruefeWebAdresse(b.neu.webseite).why });
      const n = normSettings(b.neu, c.env);
      if (!(await c.store.casMeta("settings", n, ver))) return json(409, { error: "geändert", ver: (await settingsOf(c)).ver });
      const diff = [];
      for (const k of Object.keys(AREAS)) if (n.levels[k] !== s.levels[k]) diff.push(AREAS[k].name + ": " + s.levels[k] + " → " + n.levels[k]);
      if (n.notaus !== s.notaus) diff.push("Not-Aus " + (n.notaus ? "EIN" : "aus"));
      for (const t of new Set([...Object.keys(n.auto), ...Object.keys(s.auto)])) if (!!n.auto[t] !== !!s.auto[t]) diff.push("Regel " + t + (n.auto[t] ? " erlaubt" : " entzogen"));
      if (n.gesundheitStunde !== s.gesundheitStunde) diff.push("Gesundheitscheck " + n.gesundheitStunde + " Uhr UTC");
      if (!!n.claudeAus !== !!s.claudeAus) diff.push("Claude-Anbindung " + (n.claudeAus ? "ABGESCHALTET" : "eingeschaltet"));
      if (!!n.korrekturAktiv !== !!s.korrekturAktiv) diff.push("KI-Korrekturablauf " + (n.korrekturAktiv ? "FREIGEGEBEN" : "aus"));
      if (!!n.rechercheAktiv !== !!s.rechercheAktiv) diff.push("Eigene Internetrecherche " + (n.rechercheAktiv ? "FREIGEGEBEN" : "aus"));
      if ((n.webseite || null) !== (s.webseite || null)) diff.push("Webseite: " + (s.webseite || "keine") + " → " + (n.webseite || "keine"));
      await c.protokoll({ art: "einstellung", wer, was: diff.join("; ") || "unverändert" });
      return json(200, { einstellungen: n, ver: ver + 1 });
    }
    if (what === "entscheiden") {
      const it = await c.store.getItem(String(b.id || ""));
      if (!it) return json(404, { error: "unbekannt" });
      if (!["freigeben", "ablehnen", "spaeter"].includes(b.entscheidung)) return json(400, { error: "entscheidung" });
      if (it.status !== "offen") return json(409, { error: "bereits entschieden", status: it.status });
      if (b.hash !== it.hash || (await itemHash(it)) !== it.hash) return json(409, { error: "Vorgang geändert – bitte neu ansehen" });
      if (c.auftraege) await entscheidungLernen(c, it, b.entscheidung).catch(() => null); // ab 1.7.0: lernen, nie blockieren
      if (b.entscheidung === "spaeter") {
        await c.store.setStatus(it.id, "offen", "offen", { expires: now + LIMITS.itemTtlDays * 864e5, prio: Math.max(1, it.prio - 50) }, now);
        await c.protokoll({ art: "entscheidung", wer, was: "später", bereich: it.area, ref: it.id });
        return json(200, { status: "offen" });
      }
      if (b.entscheidung === "ablehnen") {
        await c.store.setStatus(it.id, "offen", "abgelehnt", { grund: str(b.grund, 200) }, now);
        await c.protokoll({ art: "entscheidung", wer, was: "abgelehnt", bereich: it.area, ref: it.id });
        return json(200, { status: "abgelehnt" });
      }
      // Freigeben: nur wenn die Stufe des Bereichs Ausführen grundsätzlich erlaubt (Klasse prüfen)
      const def = it.action && ACTIONS[it.action.type];
      if (def && def.klasse !== "vorbereiten" && def.klasse !== "lesen") {
        const p = permit({ type: it.action.type, approved: true, extern: it.extern }, s, c.env);
        if (!p.ok) {
          await c.protokoll({ art: "schutz", wer, was: "Freigabe abgewiesen", bereich: it.area, ref: it.id, grund: p.why });
          return json(403, { error: p.why });
        }
      }
      const to = def && def.klasse === "vorbereiten" && it.action.type === "hinweis" ? "erledigt" : "freigegeben";
      // ab 1.8.0: Entscheidungsvorlagen (auftrag:e:) werden „angenommen“, nicht „zur Kenntnis genommen“ – angenommen heißt
      // nicht gelöst: Erfolgskontrolle bleibt offen, bis eine Wirkung gemessen ist
      const vorlage = String(it.idem || "").startsWith("auftrag:e:");
      await c.store.setStatus(it.id, "offen", to, { freigabe: { wer, at: now }, ...(vorlage ? { entscheidung: "angenommen" } : {}) }, now);
      await c.protokoll({ art: "entscheidung", wer, was: vorlage ? "Empfehlung angenommen" : to === "erledigt" ? "zur Kenntnis genommen" : "freigegeben", bereich: it.area, ref: it.id });
      return json(200, { status: to, ...(vorlage ? { entscheidung: "angenommen" } : {}) });
    }
    if (what === "ausfuehren") {
      if (!JOBS[b.job] || JOBS[b.job].everyRun) return json(400, { error: "aufgabe" });
      const hk = "manuell:" + Math.floor(now / 3600e3);
      const h = (await c.store.getMeta(hk, c.now)) || { v: 0 };
      if (h.v >= LIMITS.manualRunsPerHour) return json(429, { error: "zu oft – später erneut" });
      await c.store.putMeta(hk, h.v + 1, now + 3600e3);
      if (s.notaus || c.env.AGENT_AUS === "1") return json(423, { error: "Not-Aus aktiv" });
      const js = ((await c.store.getMeta("job:" + b.job)) || { v: {} }).v;
      if (js.pausiert) await c.store.putMeta("job:" + b.job, { ...js, pausiert: false, fails: 0 });
      await c.protokoll({ art: "aufgabe", wer, was: "manuell gestartet: " + JOBS[b.job].titel, bereich: JOBS[b.job].area });
      const r = await runCron(deps, { now, manual: b.job });
      return json(r.ok ? 200 : 409, r);
    }
  } finally {
    await addQuota(c, { req: 1 });
  }
  return json(404, { error: "not found" });
}
