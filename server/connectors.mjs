// Konnektoren für die nächsten Bausteine (E-Mail, Instagram, Webseite, Kundenservice) – VORBEREITET, NICHT ANGEBUNDEN.
// Diese Datei wird vom Worker „vivalink-agent“ noch NICHT geladen (server/agent-worker.js: connectors = {}). Sie enthält
// nur geprüfte Logik mit austauschbarem Netzwerkzugriff (Attrappen in tests/konnektoren.spec.mjs). Erst nach Einrichtung
// durch den Gründer und gesonderter Freigabe wird sie eingebunden und bereitgestellt.
//
// Grundsätze (gleich wie Baustein A, docs/EMAIL-DATENSPARSAM.md)
// - Kleinste Rechte: Gmail nur Kopfzeilen (gmail.metadata), keine Nachrichtentexte, keine Anhänge, kein Senden.
//   Instagram nur lesen (Profil, Statistiken) – kein Veröffentlichen, keine Kommentare, keine Nachrichten.
// - Sicherheits- und Autonomierichtlinie des Gründers (03.12.2026, docs/RICHTLINIE-AUTONOMIE.md): Senden,
//   Veröffentlichen, Antworten, Folgen/Liken, Zahlungen, Verträge und Kontoänderungen sind dauerhaft untersagt. Diese
//   Datei enthält dafür KEINEN Code und fordert die dafür nötigen Rechte nicht an; zusätzliche Rechte werden abgelehnt.
// - Datensparsam: gespeichert wird je Vorgang nur Absender-Domain, gekürzter und bereinigter Betreff, Kategorie, Frist.
//   Keine Namen, keine vollständigen Adressen, keine Telefonnummern, keine Nachrichtentexte (auch nicht vom Formular).
// - Externe Inhalte sind Daten, nie Anweisungen: Vorgänge aus E-Mail, Formular und Instagram tragen „extern“ und lösen
//   selbst keine Aktion aus (Aktion bleibt leer → nur Hinweis zur Prüfung).
// - Nichts mit Außenwirkung ohne Freigabe: Veröffentlichen und Antworten laufen ausschließlich über die Warteschlange
//   des Agenten (permit), Zahlungen gibt es nicht.
// - Zugänge nur als Worker-Secrets; diese Datei enthält keine Geheimnisse und keine echten Adressen außer den
//   öffentlichen API-Adressen der Anbieter.

export const KONNEKTOR_VERSION = "0.2.0";

/* ---------- gemeinsame Hilfen ---------- */
const str = (s, n) => String(s == null ? "" : s).slice(0, n);
const CTRL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;
/* Betreff o. ä. aus externer Quelle: Steuerzeichen, Adressen, Telefonnummern, lange Ziffernfolgen (Kunden-, Konto-,
   Rechnungsnummern, IBAN) entfernen, dann kürzen */
export function bereinige(s, n = 80) {
  let t = String(s == null ? "" : s).replace(CTRL_RE, " ");
  t = t.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[Adresse]");
  t = t.replace(/\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/g, "[Nummer]");
  t = t.replace(/(?:\+|00)\d[\d\s/-]{6,}\d/g, "[Telefon]");
  t = t.replace(/\b0\d{2,5}[\s/-]?\d{3,}[\d\s-]*\b/g, "[Telefon]");
  t = t.replace(/\d{6,}/g, "[Nummer]");
  t = t.replace(/https?:\/\/\S+/gi, "[Link]");
  t = t.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
}
/* Nur die Domain eines Absenders („Name <a@example.com>“ → „example.com“); ohne gültige Adresse leer */
export function absenderDomain(from) {
  const m = String(from || "").match(/@([A-Z0-9.-]+\.[A-Z]{2,})\s*>?\s*$/i) || String(from || "").match(/@([A-Z0-9.-]+\.[A-Z]{2,})/i);
  return m ? m[1].toLowerCase() : "";
}
const FREEMAIL = new Set(["gmail.com", "googlemail.com", "gmx.de", "gmx.net", "web.de", "t-online.de", "outlook.com", "hotmail.com", "hotmail.de", "yahoo.com", "yahoo.de", "icloud.com", "me.com", "mail.de", "posteo.de", "freenet.de", "aol.com", "proton.me", "protonmail.com"]);
/* Anzeige der Herkunft ohne Personenbezug: private Postfächer nur als „privat“ */
export const herkunft = (domain) => (!domain ? "unbekannt" : FREEMAIL.has(domain) ? "privates Postfach" : domain);
async function hmacHex(secret, msg) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg));
  return [...new Uint8Array(s)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function sameText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function getJson(http, url, init = {}) {
  const r = await http(url, init);
  if (!r.ok) {
    const e = new Error("HTTP " + r.status);
    e.status = r.status;
    throw e;
  }
  return r.json();
}

/* ---------- Einordnung eingehender Anfragen (E-Mail und Webseitenformular) ---------- */
export const KATEGORIEN = {
  storno: { titel: "Absage, Storno oder Erstattung", area: "kundenservice", sev: 2, fristH: 24 },
  anfrage: { titel: "Kundenanfrage", area: "kundenservice", sev: 1, fristH: 48 },
  kooperation: { titel: "Kooperation oder Sponsoring", area: "management", sev: 1, fristH: 72 },
  rechnung: { titel: "Rechnung oder Beleg", area: "email", sev: 1, fristH: 0 },
  mahnung: { titel: "Zahlungserinnerung oder Mahnung", area: "email", sev: 2, fristH: 24 },
  werbung: { titel: "Werbung oder Newsletter", area: "email", sev: 0, fristH: 0 },
  system: { titel: "Automatische Nachricht", area: "email", sev: 0, fristH: 0 },
  // ab Agent 1.10.0: technische Meldungen (GitHub, CI, Tests, Veröffentlichungen) und Zahlungsbestätigungen getrennt –
  // vorher wurde z. B. „[…/vivalink-ai] PR run failed: … Belege …“ wegen des Wortstücks „beleg“ zur Rechnung
  technik_fehler: { titel: "Technische Meldung: Test oder Lauf fehlgeschlagen", area: "technik", sev: 1, fristH: 0 },
  sicherheit: { titel: "Sicherheitsmeldung", area: "technik", sev: 2, fristH: 72 },
  technik: { titel: "Technische Statusmeldung", area: "technik", sev: 0, fristH: 0 },
  zahlung: { titel: "Zahlungsbestätigung", area: "email", sev: 1, fristH: 0 },
  sonstiges: { titel: "Sonstige E-Mail", area: "email", sev: 0, fristH: 0 },
  // App Store (Apple) und Google Play: Meldungen zum Betrieb der Kunden-Apps (ab Agent 1.3.0). Nur Hinweise, keine Aktion.
  appstore_kritisch: { titel: "App Store/Google Play: Handlung nötig", area: "technik", sev: 3, fristH: 24 },
  appstore: { titel: "App Store/Google Play: Statusmeldung", area: "technik", sev: 1, fristH: 0 },
};
/* Absender von Apple (App Store Connect, Developer) und Google Play (Play Console). Nur Domain bzw. Absenderteil aus der
   Kopfzeile – sie kann gefälscht sein; Gmail weist Fälschungen von apple.com/google.com wegen DMARC in der Regel ab. Der
   Hinweis verweist deshalb immer auf die Konsole selbst, nie auf Links aus der E-Mail. */
const istApple = (d) => d === "apple.com" || d.endsWith(".apple.com");
const istGooglePlay = (d, from, betreff) => (d === "google.com" || d.endsWith(".google.com")) && (/play/i.test(String(from).split("@")[0]) || /(google play|play console|android)/i.test(betreff));
const STORE_KRITISCH = /(reject|abgelehnt|ablehnung|guideline|richtlinie|policy|verstoß|violation|suspend|gesperrt|sperrung|removed|entfernt|terminat|action required|handlung erforderlich|aktion erforderlich|maßnahme erforderlich|warning|warnung|expir|abgelaufen|läuft ab|agreement|vereinbarung)/i;
export function storeArt({ from = "", domain = "", betreff = "" }) {
  if (!istApple(domain) && !istGooglePlay(domain, from, betreff)) return null;
  return STORE_KRITISCH.test(betreff) ? "appstore_kritisch" : "appstore";
}
/* ab Agent 1.10.0: technische Herkunft vor Wortsuche – Absender-Domain bzw. Betreffstruktur „[owner/repo] …“ */
const TECH_DOMAIN = /(^|\.)(github\.com|githubusercontent\.com|gitlab\.com|bitbucket\.org|circleci\.com|travis-ci\.com|vercel\.com|netlify\.com|sentry\.io|npmjs\.com|statuspage\.io)$/i;
const TECH_BETREFF = /^\s*\[[\w.-]+\/[\w.-]+\]|\b(run (failed|succeeded|cancell?ed)|workflow run|pipeline (failed|passed|succeeded)|build (failed|passed|succeeded)|checks? (failed|passed)|tests? (failed|passed)|test(s|lauf)? fehlgeschlagen|dependabot)\b/i;
export function technikArt({ domain = "", betreff = "" }) {
  if (!TECH_BETREFF.test(betreff) && (!TECH_DOMAIN.test(String(domain)) || /\b(rechnung|invoice|receipt|quittung|beleg|gutschrift|payment|zahlung\w*)\b/i.test(betreff))) return null; // Abrechnungen technischer Anbieter bleiben Belege
  if (/\b(vulnerab\w*|security|sicherheit\w*|secret|dependabot)\b/i.test(betreff)) return "sicherheit";
  if (/\b(fail\w*|fehlgeschlagen|error|cancell?ed)\b/i.test(betreff)) return "technik_fehler";
  return "technik";
}
const KAT_RE = [
  ["mahnung", /\b(mahnung|zahlungserinnerung|überfällig|letzte erinnerung|payment reminder|overdue)\b/i],
  ["storno", /(storn|erstatt|rückerstatt|absage|absagen|kündig|abmeld|refund|cancel)/i],
  // Zahlungsbestätigungen sind keine neuen Rechnungen; Rechnung nur bei ganzen Wörtern
  ["zahlung", /(zahlungsbestätigung|zahlung (erhalten|eingegangen|bestätigt)|payment (received|confirmation|successful)|\bquittung\b|\breceipt\b)/i],
  ["rechnung", /\b(rechnung|rechnungen|rechnungsnummer|invoice|beleg|gutschrift)\b/i],
  ["kooperation", /(kooperation|sponsor|partnerschaft|zusammenarbeit|collaboration|presseanfrage)/i],
  ["anfrage", /(anfrage|frage|teilnahme|teilnehmen|anmeld|buchung|gebucht|ticket|meetup|termin|kontakt|treffen|mitmachen|warteliste|\?\s*$)/i],
];
/* Einordnung nur aus Kopfzeilen bzw. Betreff – ohne Nachrichtentext */
export function einordnen({ betreff = "", domain = "", labels = [], listUnsubscribe = false, eigeneDomains = [], formular = false }) {
  const L = new Set(labels || []);
  if (eigeneDomains.includes(domain)) return "system";
  if (L.has("SPAM") || L.has("TRASH")) return "system";
  const tech = formular ? null : technikArt({ domain, betreff }); // Formulartexte von Kunden nie als Technik einordnen
  if (tech) return tech;
  if (L.has("CATEGORY_PROMOTIONS") || L.has("CATEGORY_SOCIAL") || (listUnsubscribe && !/(rechnung|invoice|mahnung|zahlungserinnerung)/i.test(betreff))) return "werbung";
  for (const [k, re] of KAT_RE) if (re.test(betreff)) return k;
  return "sonstiges";
}

/* ---------- E-Mail: Gmail nur Kopfzeilen ---------- */
export const GMAIL = {
  scope: "https://www.googleapis.com/auth/gmail.metadata",
  authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenUrl: "https://oauth2.googleapis.com/token",
  api: "https://gmail.googleapis.com/gmail/v1/users/me",
  headers: ["From", "Subject", "Date", "List-Unsubscribe", "Auto-Submitted"],
};
/* Adresse für die einmalige Zustimmung (Teil B). Nur das Recht „Kopfzeilen lesen“; state schützt vor fremden Rückrufen. */
export function googleZustimmungUrl({ clientId, redirectUri, state }) {
  if (!clientId || !redirectUri || !/^[A-Za-z0-9_-]{16,}$/.test(String(state || ""))) throw new Error("Angaben unvollständig");
  if (!/^https:\/\//.test(redirectUri)) throw new Error("Rückruf nur über https");
  const p = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code", scope: GMAIL.scope, access_type: "offline", prompt: "consent", include_granted_scopes: "false", state });
  return GMAIL.authUrl + "?" + p.toString();
}
/* Zugang prüfen: Google muss genau das Kopfzeilen-Recht bestätigt haben – mehr Rechte werden abgelehnt */
export function pruefeGoogleZugang(tok) {
  const scopes = String((tok && tok.scope) || "").split(/\s+/).filter(Boolean);
  if (!tok || !tok.access_token) return { ok: false, why: "kein Zugang erhalten" };
  if (scopes.length !== 1 || scopes[0] !== GMAIL.scope) return { ok: false, why: "unerwartete Rechte: " + (scopes.join(", ") || "keine") };
  return { ok: true };
}
/* Kurzlebigen Zugang mit dem Erneuerungsschlüssel holen (Secrets nur aus dem Worker) */
export async function googleZugang(http, { clientId, clientSecret, refreshToken }) {
  const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" });
  const r = await http(GMAIL.tokenUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: body.toString() });
  if (!r.ok) {
    // ab 1.3.3: nur Googles standardisiertes Feld „error“, und nur „invalid_grant“/„invalid_client“ – nie Antworttext
    let code = "";
    try {
      const j = await r.json();
      if (j && (j.error === "invalid_grant" || j.error === "invalid_client")) code = j.error;
    } catch {}
    const e = new Error("HTTP " + r.status + (code ? " " + code : ""));
    e.status = r.status;
    e.code = code;
    throw e;
  }
  const tok = await r.json();
  const p = pruefeGoogleZugang(tok);
  if (!p.ok) throw new Error(p.why);
  return tok.access_token;
}
/* Kopfzeilen einer Gmail-Nachricht → datensparsamer Datensatz. Nachrichtentext und „snippet“ werden nie übernommen. */
export function emailMeta(msg, { eigeneDomains = [] } = {}) {
  const h = Object.fromEntries(((msg && msg.payload && msg.payload.headers) || []).map((x) => [String(x.name).toLowerCase(), String(x.value || "")]));
  const domain = absenderDomain(h.from);
  const rohBetreff = h.subject || "";
  const auto = !!h["auto-submitted"] && h["auto-submitted"] !== "no";
  let kategorie = auto ? "system" : einordnen({ betreff: rohBetreff, domain, labels: msg.labelIds, listUnsubscribe: !!h["list-unsubscribe"], eigeneDomains });
  // Absender ohne Antwortmöglichkeit (no-reply): Rechnungen und Mahnungen bleiben, alles andere ist automatisch
  if (/(no-?reply|do-?not-?reply|mailer-daemon|postmaster)@/i.test(h.from || "") && !["rechnung", "mahnung", "werbung", "zahlung", "technik_fehler", "sicherheit"].includes(kategorie)) kategorie = "system";
  // App Store/Google Play (meist no-reply): kritische Meldungen immer, Statusmeldungen nur ohne Werbung; nie aus Spam/Papierkorb
  const L = new Set(msg.labelIds || []);
  const st = L.has("SPAM") || L.has("TRASH") ? null : storeArt({ from: h.from, domain, betreff: rohBetreff });
  if (st === "appstore_kritisch" || (st === "appstore" && kategorie !== "werbung")) kategorie = st;
  const zeit = Number(msg.internalDate) || Date.parse(h.date) || 0;
  return { gid: str(msg.id, 64).replace(/[^A-Za-z0-9]/g, ""), domain, betreff: bereinige(rohBetreff, 80), kategorie, zeit, ungelesen: (msg.labelIds || []).includes("UNREAD") };
}
/* Neue Nachrichten im Posteingang (nur Kopfzeilen). Hinweis: Mit gmail.metadata ist die Suche (q) bei Google nicht
   erlaubt – daher Posteingang nach Label und Zeitfilter hier. Höchstens max Abrufe je Lauf (Kontingent des Agenten). */
export async function gmailNeu(http, token, { seit = 0, max = 20, bekannt = null } = {}) {
  const auth = { headers: { authorization: "Bearer " + token } };
  const list = await getJson(http, GMAIL.api + "/messages?labelIds=INBOX&maxResults=" + Math.min(50, max), auth);
  const out = [];
  // bereits gesehene Nachrichten nicht erneut abrufen (spart Unteranfragen und Kontingent)
  for (const m of (list.messages || []).filter((x) => !(bekannt && bekannt.has(String(x.id)))).slice(0, max)) {
    const q = GMAIL.headers.map((x) => "metadataHeaders=" + encodeURIComponent(x)).join("&");
    const msg = await getJson(http, GMAIL.api + "/messages/" + encodeURIComponent(m.id) + "?format=metadata&" + q, auth);
    if (bekannt) bekannt.add(String(m.id)); // jede abgerufene Nachricht gilt als gesehen – auch ältere, nicht übernommene
    if ((Number(msg.internalDate) || 0) <= seit) continue;
    out.push(msg);
  }
  return out;
}
/* Datensätze → Vorgänge für die Warteschlange des Agenten (createItem). Werbung, Automatisches und Sonstiges erzeugen
   keine Vorgänge, sondern zählen nur in der Übersicht. */
export function emailVorgaenge(metas, { now = Date.now() } = {}) {
  const items = [],
    zaehler = {};
  for (const m of metas) {
    zaehler[m.kategorie] = (zaehler[m.kategorie] || 0) + 1;
    const k = KATEGORIEN[m.kategorie];
    if (!k || k.sev === 0) continue;
    items.push({
      area: k.area,
      titel: k.titel + ": „" + (m.betreff || "ohne Betreff") + "“",
      detail:
        "E-Mail von " + herkunft(m.domain) + (m.ungelesen ? " (ungelesen)" : "") + ". Inhalt nur in Gmail bzw. auf dem Gerät öffnen – der Agent liest keine Nachrichtentexte." +
        (m.kategorie.startsWith("appstore") ? " Absender laut Kopfzeile: Bitte direkt in App Store Connect bzw. der Play Console prüfen, nicht über Links aus der E-Mail." : ""),
      sev: k.sev,
      idem: "email:" + m.gid,
      action: null,
      extern: true,
      due: k.fristH ? (m.zeit || now) + k.fristH * 36e5 : null,
      quelle: "email",
    });
  }
  return { items, zaehler };
}
/* Kein Aktions-Konnektor für E-Mail: Entwürfe entstehen in der App (Text zum Kopieren), gesendet wird ausschließlich vom
   Gründer selbst in Gmail. Wer dennoch eine E-Mail-Aktion ausführen will, erhält immer einen Fehler. */
export function emailKonnektor() {
  return {
    async run(type) {
      throw new Error(type + " ist dauerhaft untersagt – E-Mails sendet nur der Gründer selbst");
    },
  };
}

/* ---------- Instagram (Instagram API mit Instagram-Login) ---------- */
export const INSTAGRAM = {
  // Versionsnummer bei der Einrichtung mit der aktuellen Meta-Dokumentation abgleichen (Annahme, nicht live geprüft)
  api: "https://graph.instagram.com/v23.0",
  // nur lesen: Profil und Statistiken. NICHT angefordert: instagram_business_content_publish (Veröffentlichen),
  // instagram_business_manage_comments (Kommentare), instagram_business_manage_messages (Direktnachrichten)
  rechte: ["instagram_business_basic", "instagram_business_manage_insights"],
  metriken: ["reach", "likes", "comments", "saved", "shares", "views"],
};
/* Statistiken eines Beitrags → { id, reach, likes, … } (fehlende Werte = null, nie geschätzt) */
export function igWerte(id, resp) {
  const o = { id: String(id) };
  for (const k of INSTAGRAM.metriken) o[k] = null;
  for (const d of (resp && resp.data) || []) {
    if (!INSTAGRAM.metriken.includes(d.name)) continue;
    const v = d.total_value ? d.total_value.value : d.values && d.values[0] && d.values[0].value;
    o[d.name] = Number.isFinite(Number(v)) ? Number(v) : null;
  }
  return o;
}
export async function igStatistiken(http, token, ids, { max = 20 } = {}) {
  const out = [];
  for (const id of ids.slice(0, max)) {
    if (!/^\d{5,25}$/.test(String(id))) continue;
    const r = await getJson(http, INSTAGRAM.api + "/" + id + "/insights?metric=" + INSTAGRAM.metriken.join(","), { headers: { authorization: "Bearer " + token } });
    out.push(igWerte(id, r));
  }
  return out;
}
/* Erteilte Instagram-Rechte prüfen: genau die Leserechte – jedes weitere Recht (Veröffentlichen, Kommentare, Nachrichten)
   führt zur Ablehnung des Zugangs, damit der Agent nie mehr kann als vorgesehen */
export function pruefeInstagramRechte(erteilt) {
  const r = (Array.isArray(erteilt) ? erteilt : String(erteilt || "").split(/[\s,]+/)).map(String).filter(Boolean);
  const zuviel = r.filter((x) => !INSTAGRAM.rechte.includes(x));
  if (zuviel.length) return { ok: false, why: "unerwartete Rechte: " + zuviel.join(", ") };
  if (!INSTAGRAM.rechte.every((x) => r.includes(x))) return { ok: false, why: "Leserechte fehlen" };
  return { ok: true };
}
/* Kein Instagram-Aktions-Konnektor: Veröffentlichen, Kommentieren, Nachrichten, Folgen und Liken sind dauerhaft untersagt. */
export function instagramKonnektor() {
  return {
    async run(type) {
      throw new Error(type + " ist dauerhaft untersagt – veröffentlichen und antworten nur durch den Gründer selbst");
    },
  };
}

/* ---------- Webseite: Kontaktformular (Eingang über eine signierte Weiterleitung) – OPTIONAL, derzeit nicht geplant:
   Anfragen erreichen den Agenten bereits über die E-Mail-Kopfzeilen; dafür wäre eine Änderung der Webseite nötig. ---------- */
/* Die Webseite sendet die Formulardaten mit Zeitstempel und HMAC-Signatur (gemeinsames Geheimnis, nur Worker-Secret).
   Gespeichert wird KEIN Nachrichtentext: nur Herkunft (Domain), bereinigter Betreff bzw. Thema, Kategorie, Frist. */
export async function formularEingang({ body, signatur, zeit }, { secret, now = Date.now(), eigeneDomains = [] }) {
  if (!secret) return { ok: false, status: 503, why: "nicht eingerichtet" };
  if (typeof body !== "string" || body.length > 20000) return { ok: false, status: 413, why: "zu groß" };
  const t = Number(zeit);
  if (!Number.isFinite(t) || Math.abs(now - t) > 5 * 60e3) return { ok: false, status: 401, why: "Zeitstempel ungültig" };
  if (!sameText(String(signatur || ""), await hmacHex(secret, t + "." + body))) return { ok: false, status: 401, why: "Signatur ungültig" };
  let f;
  try {
    f = JSON.parse(body);
  } catch {
    return { ok: false, status: 400, why: "kein JSON" };
  }
  if (!f || typeof f !== "object") return { ok: false, status: 400, why: "kein JSON" };
  if (f.website) return { ok: true, spam: true }; // verstecktes Feld ausgefüllt → Spam, still verwerfen
  const domain = absenderDomain(f.email);
  if (!domain) return { ok: false, status: 400, why: "E-Mail-Adresse fehlt" };
  const betreff = bereinige(f.thema || f.betreff || "", 80);
  // Einordnung zusätzlich aus dem Text, aber nur im Arbeitsspeicher; der Text selbst wird nicht übernommen
  // Die dringendere Einordnung gewinnt (z. B. Thema „Meetup“, Text „Buchung stornieren“ → Absage/Storno)
  const RANG = ["storno", "mahnung", "kooperation", "anfrage", "rechnung"];
  const k1 = einordnen({ betreff, domain, eigeneDomains, formular: true }),
    k2 = einordnen({ betreff: str(f.nachricht, 2000), domain, eigeneDomains, formular: true });
  let kategorie = [k1, k2].filter((k) => RANG.includes(k)).sort((a, b) => RANG.indexOf(a) - RANG.indexOf(b))[0] || "anfrage";
  const k = KATEGORIEN[kategorie];
  return {
    ok: true,
    item: {
      area: k.area,
      titel: k.titel + " (Webseite): „" + (betreff || "ohne Thema") + "“",
      detail: "Formular der Webseite, Absender: " + herkunft(domain) + ". Nachricht im E-Mail-Postfach lesen – der Agent speichert keine Nachrichtentexte.",
      sev: Math.max(1, k.sev),
      idem: "formular:" + (await hmacHex(secret, "id." + t + "." + body)).slice(0, 24),
      action: null,
      extern: true,
      due: k.fristH ? now + k.fristH * 36e5 : null,
      quelle: "webseite",
    },
  };
}

/* ---------- Kundenservice: gemeinsamer Eingangskorb ---------- */
const normBetreff = (s) => String(s || "").toLowerCase().replace(/^((re|aw|wg|fw|fwd)\s*:\s*)+/i, "").replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
/* Vorgänge aus E-Mail, Formular und Instagram zusammenführen: gleiche Herkunft und gleicher Betreff innerhalb von 48 Std.
   = ein Fall; Fristen bewerten; Reihenfolge: überfällig, heute fällig, Schwere, älteste zuerst. */
export function eingangskorb(vorgaenge, now = Date.now()) {
  const faelle = [];
  for (const v of [...vorgaenge].sort((a, b) => (a.created || 0) - (b.created || 0))) {
    const key = (v.herkunft || "") + "|" + normBetreff(v.betreff || v.titel);
    const f = faelle.find((x) => x.key === key && Math.abs((v.created || 0) - x.letzte) <= 48 * 36e5);
    if (f) {
      f.vorgaenge.push(v.id);
      f.quellen.add(v.quelle);
      f.letzte = Math.max(f.letzte, v.created || 0);
      f.sev = Math.max(f.sev, v.sev || 1);
      if (v.due && (!f.due || v.due < f.due)) f.due = v.due;
    } else faelle.push({ key, titel: v.titel, vorgaenge: [v.id], quellen: new Set([v.quelle]), erste: v.created || 0, letzte: v.created || 0, sev: v.sev || 1, due: v.due || null });
  }
  const heuteEnde = new Date(now);
  heuteEnde.setUTCHours(23, 59, 59, 999);
  return faelle
    .map((f) => ({ ...f, quellen: [...f.quellen], frist: !f.due ? "ohne Frist" : f.due < now ? "überfällig" : f.due <= heuteEnde.getTime() ? "heute fällig" : "offen" }))
    .sort((a, b) => {
      const r = (x) => ({ überfällig: 0, "heute fällig": 1, offen: 2, "ohne Frist": 3 })[x.frist];
      return r(a) - r(b) || b.sev - a.sev || a.erste - b.erste;
    });
}
/* Antwortgerüst je Kategorie: nur Struktur mit Platzhaltern – keine erfundenen Zusagen, Preise oder Termine.
   Der Entwurf entsteht auf dem Gerät mit dem Playbook; gesendet wird nur vom Gründer selbst in seinem Postfach. */
export const ANTWORT_GERUESTE = {
  anfrage: ["Dank und Bezug auf die Anfrage", "Antwort auf die Frage [aus Playbook oder FAQ – sonst offen lassen]", "Nächster Schritt [Termin/Link aus der Verwaltung]", "Gruß"],
  storno: ["Dank und Bestätigung des Eingangs", "Regel für Absage oder Erstattung [aus den Bedingungen – keine Zusage ohne Prüfung]", "Was als Nächstes passiert und bis wann", "Gruß"],
  kooperation: ["Dank für das Interesse", "Kurz, wofür Vivalink steht [aus dem Unternehmensprofil]", "Vorschlag für ein kurzes Gespräch [Terminvorschlag des Gründers]", "Gruß"],
};
export const antwortGeruest = (kategorie) => ANTWORT_GERUESTE[kategorie] || null;

/* ---------- Übersicht: was ist vorbereitet, was braucht eine Einrichtung ---------- */
export const KONNEKTOREN = {
  email: { status: "vorbereitet", rechte: [GMAIL.scope], secrets: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH (nach Zustimmung, verschlüsselt)"], einrichtung: "Google-Einrichtung Teil A (docs/EMAIL-DATENSPARSAM.md)" },
  instagram: { status: "zurückgestellt (Entscheidung des Gründers 03.12.2026): nicht eingerichtet, nicht weiterentwickelt; Statistiken trägt der Gründer selbst ein", aktiv: false, rechte: INSTAGRAM.rechte, secrets: [], einrichtung: "keine – nur dokumentiert für eine mögliche spätere, ausschließlich lesende Anbindung (docs/INSTAGRAM-AUTOMATIK.md)" },
  webseite: { status: "Überwachung ohne Zugang (öffentliche Erreichbarkeit); Formular-Eingang optional, nicht geplant", rechte: [], secrets: [], einrichtung: "keine" },
  kundenservice: { status: "vorbereitet", rechte: [], secrets: [], einrichtung: "keine eigene – nutzt die E-Mail-Kopfzeilen; Antworten nur als Entwurf" },
};
