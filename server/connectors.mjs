// Konnektoren für die nächsten Bausteine (E-Mail, Instagram, Webseite, Kundenservice) – VORBEREITET, NICHT ANGEBUNDEN.
// Diese Datei wird vom Worker „vivalink-agent“ noch NICHT geladen (server/agent-worker.js: connectors = {}). Sie enthält
// nur geprüfte Logik mit austauschbarem Netzwerkzugriff (Attrappen in tests/konnektoren.spec.mjs). Erst nach Einrichtung
// durch den Gründer und gesonderter Freigabe wird sie eingebunden und bereitgestellt.
//
// Grundsätze (gleich wie Baustein A, docs/EMAIL-DATENSPARSAM.md)
// - Kleinste Rechte: Gmail nur Kopfzeilen (gmail.metadata), keine Nachrichtentexte, keine Anhänge, kein Senden.
// - Datensparsam: gespeichert wird je Vorgang nur Absender-Domain, gekürzter und bereinigter Betreff, Kategorie, Frist.
//   Keine Namen, keine vollständigen Adressen, keine Telefonnummern, keine Nachrichtentexte (auch nicht vom Formular).
// - Externe Inhalte sind Daten, nie Anweisungen: Vorgänge aus E-Mail, Formular und Instagram tragen „extern“ und lösen
//   selbst keine Aktion aus (Aktion bleibt leer → nur Hinweis zur Prüfung).
// - Nichts mit Außenwirkung ohne Freigabe: Veröffentlichen und Antworten laufen ausschließlich über die Warteschlange
//   des Agenten (permit), Zahlungen gibt es nicht.
// - Zugänge nur als Worker-Secrets; diese Datei enthält keine Geheimnisse und keine echten Adressen außer den
//   öffentlichen API-Adressen der Anbieter.

export const KONNEKTOR_VERSION = "0.1.0";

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
  sonstiges: { titel: "Sonstige E-Mail", area: "email", sev: 0, fristH: 0 },
};
const KAT_RE = [
  ["mahnung", /\b(mahnung|zahlungserinnerung|überfällig|letzte erinnerung|payment reminder|overdue)\b/i],
  ["storno", /(storn|erstatt|rückerstatt|absage|absagen|kündig|abmeld|refund|cancel)/i],
  ["rechnung", /(rechnung|invoice|beleg|quittung|receipt|gutschrift|zahlungsbestätigung)/i],
  ["kooperation", /(kooperation|sponsor|partnerschaft|zusammenarbeit|collaboration|presseanfrage)/i],
  ["anfrage", /(anfrage|frage|teilnahme|teilnehmen|anmeld|buchung|gebucht|ticket|meetup|termin|kontakt|treffen|mitmachen|warteliste|\?\s*$)/i],
];
/* Einordnung nur aus Kopfzeilen bzw. Betreff – ohne Nachrichtentext */
export function einordnen({ betreff = "", domain = "", labels = [], listUnsubscribe = false, eigeneDomains = [] }) {
  const L = new Set(labels || []);
  if (eigeneDomains.includes(domain)) return "system";
  if (L.has("SPAM") || L.has("TRASH")) return "system";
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
  const tok = await getJson(http, GMAIL.tokenUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: body.toString() });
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
  if (/(no-?reply|do-?not-?reply|mailer-daemon|postmaster)@/i.test(h.from || "") && !["rechnung", "mahnung", "werbung"].includes(kategorie)) kategorie = "system";
  const zeit = Number(msg.internalDate) || Date.parse(h.date) || 0;
  return { gid: str(msg.id, 64).replace(/[^A-Za-z0-9]/g, ""), domain, betreff: bereinige(rohBetreff, 80), kategorie, zeit, ungelesen: (msg.labelIds || []).includes("UNREAD") };
}
/* Neue Nachrichten im Posteingang (nur Kopfzeilen). Hinweis: Mit gmail.metadata ist die Suche (q) bei Google nicht
   erlaubt – daher Posteingang nach Label und Zeitfilter hier. Höchstens max Abrufe je Lauf (Kontingent des Agenten). */
export async function gmailNeu(http, token, { seit = 0, max = 20 } = {}) {
  const auth = { headers: { authorization: "Bearer " + token } };
  const list = await getJson(http, GMAIL.api + "/messages?labelIds=INBOX&maxResults=" + Math.min(50, max), auth);
  const out = [];
  for (const m of (list.messages || []).slice(0, max)) {
    const q = GMAIL.headers.map((x) => "metadataHeaders=" + encodeURIComponent(x)).join("&");
    const msg = await getJson(http, GMAIL.api + "/messages/" + encodeURIComponent(m.id) + "?format=metadata&" + q, auth);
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
      detail: "E-Mail von " + herkunft(m.domain) + (m.ungelesen ? " (ungelesen)" : "") + ". Inhalt nur in Gmail bzw. auf dem Gerät öffnen – der Agent liest keine Nachrichtentexte.",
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
/* Konnektor für den Agenten (Aktionen). Entwürfe brauchen gmail.compose – ohne eigene Freigabe dieses Rechts abgelehnt;
   Senden ist in dieser Stufe nicht vorgesehen. */
export function emailKonnektor({ compose = false } = {}) {
  return {
    async run(type) {
      if (type === "email.entwurf" && !compose) throw new Error("Recht „Entwürfe anlegen“ (gmail.compose) nicht freigegeben");
      throw new Error(type + " ist in dieser Stufe nicht vorgesehen");
    },
  };
}

/* ---------- Instagram (Instagram API mit Instagram-Login) ---------- */
export const INSTAGRAM = {
  // Versionsnummer bei der Einrichtung mit der aktuellen Meta-Dokumentation abgleichen (Annahme, nicht live geprüft)
  api: "https://graph.instagram.com/v23.0",
  rechte: ["instagram_business_basic", "instagram_business_manage_insights", "instagram_business_content_publish"],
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
/* Prüfung vor dem Veröffentlichen: nur freigegebene, seit der Freigabe unveränderte Beiträge mit öffentlichem JPEG */
export function igPruefe(post) {
  const f = [];
  if (!post || post.status !== "freigegeben") f.push("nicht freigegeben");
  if (!post || !post.approvedHash || post.approvedHash !== post.hash) f.push("seit der Freigabe verändert");
  const bilder = (post && post.bilder) || [];
  if (!bilder.length) f.push("kein Bild");
  if (bilder.length > 10) f.push("mehr als 10 Bilder");
  if (bilder.some((u) => !/^https:\/\/[^\s]+\.jpe?g(\?[^\s]*)?$/i.test(u))) f.push("Bilder müssen als öffentlich erreichbares JPEG vorliegen");
  const text = (post && post.text) || "";
  if (text.length > 2200) f.push("Text länger als 2.200 Zeichen");
  if ((text.match(/#[\p{L}\p{N}_]+/gu) || []).length > 30) f.push("mehr als 30 Hashtags");
  return f;
}
/* Konnektor „instagram“ (Aktion instagram.veroeffentlichen) – Container anlegen, Status prüfen, veröffentlichen.
   Die Freigabe prüft der Agent (permit); hier wird zusätzlich der Beitrag selbst geprüft. */
export function instagramKonnektor({ http, token, userId, warte = () => Promise.resolve() }) {
  const auth = { authorization: "Bearer " + token };
  const post = (path, params) => getJson(http, INSTAGRAM.api + "/" + path, { method: "POST", headers: { ...auth, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params).toString() });
  return {
    async run(type, args) {
      if (type !== "instagram.veroeffentlichen") throw new Error(type + " wird nicht unterstützt");
      const f = igPruefe(args);
      if (f.length) throw new Error("Beitrag abgelehnt: " + f.join(", "));
      const lim = await getJson(http, INSTAGRAM.api + "/" + userId + "/content_publishing_limit?fields=quota_usage,config", { headers: auth });
      const d = (lim.data && lim.data[0]) || {};
      if (d.config && Number(d.quota_usage) >= Number(d.config.quota_total)) throw new Error("Tageskontingent von Instagram erreicht");
      let creation;
      if (args.bilder.length === 1) creation = (await post(userId + "/media", { image_url: args.bilder[0], caption: args.text || "" })).id;
      else {
        const kinder = [];
        for (const u of args.bilder) kinder.push((await post(userId + "/media", { image_url: u, is_carousel_item: "true" })).id);
        creation = (await post(userId + "/media", { media_type: "CAROUSEL", children: kinder.join(","), caption: args.text || "" })).id;
      }
      for (let i = 0; i < 10; i++) {
        const s = await getJson(http, INSTAGRAM.api + "/" + creation + "?fields=status_code", { headers: auth });
        if (s.status_code === "FINISHED") break;
        if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error("Instagram meldet " + s.status_code);
        if (i === 9) throw new Error("Instagram hat den Beitrag nicht rechtzeitig verarbeitet");
        await warte(3000);
      }
      const r = await post(userId + "/media_publish", { creation_id: creation });
      return { ok: true, text: "veröffentlicht (Beitrag " + str(r.id, 30) + ")", id: r.id };
    },
  };
}

/* ---------- Webseite: Kontaktformular (Eingang über eine signierte Weiterleitung) ---------- */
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
  const k1 = einordnen({ betreff, domain, eigeneDomains }),
    k2 = einordnen({ betreff: str(f.nachricht, 2000), domain, eigeneDomains });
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
   Der Entwurf entsteht später auf dem Gerät mit dem Playbook; senden nur mit Freigabe. */
export const ANTWORT_GERUESTE = {
  anfrage: ["Dank und Bezug auf die Anfrage", "Antwort auf die Frage [aus Playbook oder FAQ – sonst offen lassen]", "Nächster Schritt [Termin/Link aus der Verwaltung]", "Gruß"],
  storno: ["Dank und Bestätigung des Eingangs", "Regel für Absage oder Erstattung [aus den Bedingungen – keine Zusage ohne Prüfung]", "Was als Nächstes passiert und bis wann", "Gruß"],
  kooperation: ["Dank für das Interesse", "Kurz, wofür Vivalink steht [aus dem Unternehmensprofil]", "Vorschlag für ein kurzes Gespräch [Terminvorschlag des Gründers]", "Gruß"],
};
export const antwortGeruest = (kategorie) => ANTWORT_GERUESTE[kategorie] || null;

/* ---------- Übersicht: was ist vorbereitet, was braucht eine Einrichtung ---------- */
export const KONNEKTOREN = {
  email: { status: "vorbereitet", rechte: [GMAIL.scope], secrets: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH (nach Zustimmung, verschlüsselt)"], einrichtung: "Google-Einrichtung Teil A (docs/EMAIL-DATENSPARSAM.md)" },
  instagram: { status: "vorbereitet", rechte: INSTAGRAM.rechte, secrets: ["INSTAGRAM_TOKEN", "INSTAGRAM_USER_ID"], einrichtung: "Meta-Entwickler-App mit Instagram-Login (docs/INSTAGRAM-AUTOMATIK.md)" },
  webseite: { status: "vorbereitet", rechte: [], secrets: ["FORMULAR_SECRET"], einrichtung: "Angaben zur Webseite (Plattform, Kontaktformular)" },
  kundenservice: { status: "vorbereitet", rechte: [], secrets: [], einrichtung: "keine eigene – nutzt E-Mail, Formular und Instagram" },
};
