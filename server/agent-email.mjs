// E-Mail-Baustein des Hintergrund-Agenten (ab 1.3.0) – Google-Anbindung NUR mit dem Recht „Kopfzeilen lesen“
// (gmail.metadata). Vorbereitet; Bereitstellung, Google-Einrichtung (Teil A) und Zustimmung (Teil B) nur nach Freigabe.
//
// Ablauf:
//  1. App (Gründer, angemeldet) → POST /v1/agent/google/start: einmaliger Zustand (state, 10 Minuten gültig), Adresse
//     der Google-Zustimmung zurück. Die App öffnet sie.
//  2. Google → GET /v1/agent/google/rueckruf?code&state: Zustand wird genau einmal eingelöst, Code gegen Zugang
//     getauscht. Nur wenn Google genau „Kopfzeilen lesen“ bestätigt UND einen Erneuerungsschlüssel liefert, wird dieser
//     mit AES-GCM (Schlüssel aus dem Worker-Secret GOOGLE_KEY) verschlüsselt gespeichert. Sonst wird nichts gespeichert.
//  3. Aufgabe „email“ (alle 30 Minuten, Stufe „Beobachten“): neue Nachrichten im Posteingang, nur Kopfzeilen; daraus
//     Vorgänge ohne Nachrichtentext (Herkunft, bereinigter Betreff, Kategorie, Frist). Bereits gesehene Nachrichten
//     werden nicht erneut abgerufen.
//  4. App → POST /v1/agent/google/trennen (nur nach Bestätigung durch den Gründer): Berechtigung bei Google widerrufen
//     und gespeicherten Zugang löschen; schlägt der Widerruf fehl, wird der Zugang trotzdem gelöscht und der Gründer informiert.
// Nie: Senden, Entwürfe in Gmail, Löschen, Ändern, Nachrichtentexte, Anhänge (Richtlinie, dauerhaft).
import { GMAIL, googleZustimmungUrl, pruefeGoogleZugang, googleZugang, gmailNeu, emailMeta, emailVorgaenge } from "./connectors.mjs";

export const EMAIL_INTERVALL_MS = 30 * 60e3;
export const EMAIL_MAX_JE_LAUF = 15; // Kopfzeilen-Abrufe je Lauf (Unteranfragen des Agenten sind begrenzt)
const STATE_MS = 10 * 60e3;
const ERSTER_RUECKBLICK_MS = 2 * 864e5; // beim ersten Abruf nur die letzten 2 Tage, nicht das ganze Postfach
const GESEHEN_MAX = 300;
const str = (s, n) => String(s == null ? "" : s).slice(0, n);

/* Eingerichtet heißt: Client-ID, Client-Secret und eigener Verschlüsselungsschlüssel liegen als Worker-Secrets vor und die
   Rückrufadresse ist https. Ohne das gibt es weder Zustimmung noch Abruf. */
export function emailBereit(env = {}) {
  const g = googleKonfig(env);
  return !!(g.clientId && g.clientSecret && String(env.GOOGLE_KEY || "").length >= 32 && /^https:\/\/[^/]+\/v1\/agent\/google\/rueckruf$/.test(String(env.GOOGLE_REDIRECT || "")));
}

/* Zugangsdaten bereinigen (ab 1.3.2): Beim Einfügen ins Cloudflare-Formular geraten leicht Leerzeichen, Zeilenumbrüche,
   unsichtbare Zeichen oder Anführungszeichen hinein. Google meldet dann nur „invalid_client – The OAuth client was not found“. */
const RAND_RE = /^[\s\u200b-\u200d\ufeff"'`]+|[\s\u200b-\u200d\ufeff"'`]+$/g;
const sauber = (v) => String(v == null ? "" : v).replace(RAND_RE, "");
export const CLIENT_ID_RE = /^[0-9]{6,}-[a-z0-9]{8,}\.apps\.googleusercontent\.com$/;
export function googleKonfig(env = {}) {
  return { clientId: sauber(env.GOOGLE_CLIENT_ID), clientSecret: sauber(env.GOOGLE_CLIENT_SECRET) };
}
/* Diagnose ohne Werte: nur Ja/Nein-Angaben, nie Teile der Zugangsdaten */
export function googleKonfigPruefung(env = {}) {
  const roh = { id: String(env.GOOGLE_CLIENT_ID == null ? "" : env.GOOGLE_CLIENT_ID), secret: String(env.GOOGLE_CLIENT_SECRET == null ? "" : env.GOOGLE_CLIENT_SECRET) };
  const g = googleKonfig(env);
  return {
    clientIdVorhanden: !!g.clientId,
    clientIdFormat: CLIENT_ID_RE.test(g.clientId),
    clientIdBereinigt: !!roh.id && roh.id !== g.clientId, // Leerzeichen/Zeilenumbruch/Anführungszeichen am Rand entfernt
    clientIdSiehtAusWieSecret: /^GOCSPX-/.test(g.clientId),
    clientSecretVorhanden: !!g.clientSecret,
    clientSecretFormat: /^[A-Za-z0-9_-]{20,}$/.test(g.clientSecret),
    clientSecretBereinigt: !!roh.secret && roh.secret !== g.clientSecret,
    clientSecretSiehtAusWieId: /\.apps\.googleusercontent\.com$/.test(g.clientSecret),
  };
}

/* ---------- Verschlüsselte Ablage des Erneuerungsschlüssels ---------- */
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
async function schluessel(env) {
  const roh = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("vivalink-agent:google:" + env.GOOGLE_KEY));
  return crypto.subtle.importKey("raw", roh, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const AAD = new TextEncoder().encode("google:zugang:v1");
export async function verschluesseln(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: AAD }, await schluessel(env), new TextEncoder().encode(text)));
  return { iv: b64(iv), ct: b64(ct) };
}
export async function entschluesseln(env, e) {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv), additionalData: AAD }, await schluessel(env), unb64(e.ct));
  return new TextDecoder().decode(pt);
}

const zufall = () => b64(crypto.getRandomValues(new Uint8Array(24))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/* ---------- 1. Zustimmung starten (nur Gründer, über handleAgent geprüft) ---------- */
export async function googleStart(c, wer) {
  if (!emailBereit(c.env)) return { status: 412, body: { error: "E-Mail-Anbindung ist noch nicht eingerichtet (Google Teil A und Worker-Secrets fehlen)" } };
  const k = googleKonfigPruefung(c.env);
  if (!k.clientIdFormat) {
    // nicht erst zu Google schicken (dort nur „invalid_client“): verständlicher Hinweis, ohne Werte
    await c.protokoll({ art: "schutz", was: "Google-Zustimmung nicht gestartet: Client-ID hat nicht das erwartete Format", wer });
    return {
      status: 412,
      body: {
        error:
          k.clientIdSiehtAusWieSecret
            ? "GOOGLE_CLIENT_ID enthält offenbar das Client-Secret. Bitte in Cloudflare die Client-ID (endet auf .apps.googleusercontent.com) eintragen."
            : "GOOGLE_CLIENT_ID hat nicht das erwartete Format (Ziffern-Zeichen.apps.googleusercontent.com). Bitte in Cloudflare neu eintragen, am besten über die Kopier-Schaltfläche in Google Cloud.",
      },
    };
  }
  const state = zufall();
  await c.store.putMeta("google:state:" + state, { at: c.now, wer }, c.now + STATE_MS);
  await c.protokoll({ art: "einstellung", was: "Google-Zustimmung gestartet (nur Kopfzeilen lesen)", wer });
  return { status: 200, body: { url: googleZustimmungUrl({ clientId: googleKonfig(c.env).clientId, redirectUri: c.env.GOOGLE_REDIRECT, state }) } };
}

/* Datensparsame Diagnose des Code-Austauschs (ab 1.3.3): Aus Googles Fehlerantwort wird ausschließlich das standardisierte
   Feld „error“ übernommen, und nur, wenn es in dieser festen Liste steht (RFC 6749 Abschnitt 5.2 und Google-Dokumentation).
   Nie protokolliert: Code, Zugangsdaten, Tokens, „error_description“ oder sonstiger Antworttext. */
export const TAUSCH_FEHLER = ["invalid_client", "invalid_grant", "redirect_uri_mismatch", "invalid_request", "unauthorized_client", "unsupported_grant_type", "invalid_scope", "access_denied", "admin_policy_enforced", "org_internal"];
const TAUSCH_HINWEIS = {
  invalid_client: "Google erkennt die Kombination aus Client-ID und Client-Secret nicht (Secret falsch oder gehört zu einem anderen Client).",
  invalid_grant: "Der Bestätigungscode war abgelaufen oder schon verwendet. Bitte in der App erneut „Google verbinden“ wählen.",
  redirect_uri_mismatch: "Die Weiterleitungsadresse stimmt nicht mit der in Google Cloud eingetragenen überein.",
  unauthorized_client: "Dieser Client darf diesen Ablauf nicht verwenden (Client-Typ in Google Cloud prüfen).",
};
export async function googleFehlercode(r) {
  try {
    const j = await r.json();
    const e = String((j && j.error) || "");
    return TAUSCH_FEHLER.includes(e) ? e : e ? "sonstiger" : "ohne_code";
  } catch {
    return "unlesbar";
  }
}
export function tauschDiagnose(d, k = {}) {
  const teile = [d.stufe === "netz" ? "netz" : "HTTP " + (Number(d.http) || 0)];
  if (d.code) teile.push(d.code);
  if (d.code === "invalid_client") teile.push("Secret-Format " + (k.clientSecretFormat ? "ok" : "auffällig") + (k.clientSecretSiehtAusWieId ? ", Secret sieht aus wie Client-ID" : "") + (k.clientSecretBereinigt ? ", Secret bereinigt" : ""));
  return teile.join(" ");
}

/* ---------- 2. Rückruf von Google (öffentlich erreichbar, geschützt durch den einmaligen Zustand) ---------- */
const seite = (status, titel, text) => ({
  status,
  headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", "x-frame-options": "DENY" },
  body: `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vivalink Management AI</title><body style="font-family:-apple-system,system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;line-height:1.5"><h1 style="font-size:1.3rem">${titel}</h1><p>${text}</p><p>Dieses Fenster kann geschlossen werden.</p></body></html>`,
});
export async function googleRueckruf(c, query, { fehlversuch } = {}) {
  const state = String(query.get("state") || "");
  const fehlt = () => (fehlversuch && fehlversuch(), seite(400, "Verbindung nicht möglich", "Die Anfrage ist ungültig oder abgelaufen. Bitte in der App erneut „Google verbinden“ wählen."));
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(state)) return fehlt();
  const k = "google:state:" + state;
  const m = await c.store.getMeta(k, c.now);
  if (!m || m.v.eingeloest) return fehlt();
  // genau einmal einlösen (zwei gleichzeitige Rückrufe: nur einer gewinnt)
  if (!(await c.store.casMeta(k, { ...m.v, eingeloest: c.now }, m.ver, c.now + STATE_MS, c.now))) return fehlt();
  if (!emailBereit(c.env)) return seite(409, "Noch nicht eingerichtet", "Die E-Mail-Anbindung ist auf dem Server nicht eingerichtet.");
  if (query.get("error")) {
    await c.protokoll({ art: "einstellung", was: "Google-Zustimmung abgebrochen", grund: str(query.get("error"), 40).replace(/[^a-z_]/gi, "") });
    return seite(200, "Abgebrochen", "Es wurde kein Zugang erteilt. Es wurde nichts gespeichert.");
  }
  const code = String(query.get("code") || "");
  if (!code || code.length > 512) return fehlt();
  let tok;
  let d = { stufe: "netz", http: 0, code: "" };
  try {
    const g = googleKonfig(c.env);
    const body = new URLSearchParams({ code, client_id: g.clientId, client_secret: g.clientSecret, redirect_uri: c.env.GOOGLE_REDIRECT, grant_type: "authorization_code" });
    const r = await c.fetch(GMAIL.tokenUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: body.toString() });
    d = { stufe: "antwort", http: r.status, code: "" };
    if (!r.ok) {
      d.code = await googleFehlercode(r);
      throw new Error("abgelehnt");
    }
    tok = await r.json();
  } catch (e) {
    const grund = tauschDiagnose(d, googleKonfigPruefung(c.env));
    await c.protokoll({ art: "einstellung", was: "Google-Zustimmung fehlgeschlagen", grund });
    const h = TAUSCH_HINWEIS[d.code] || (d.stufe === "netz" ? "Google war nicht erreichbar." : "Google hat unerwartet geantwortet.");
    return seite(502, "Verbindung fehlgeschlagen", "Google hat den Zugang nicht bestätigt. Es wurde nichts gespeichert. " + h + " Fehlercode: " + grund + ".");
  }
  const p = pruefeGoogleZugang(tok);
  if (!p.ok || !tok.refresh_token) {
    // mehr Rechte als „Kopfzeilen lesen“ oder kein dauerhafter Zugang: nichts speichern
    await c.protokoll({ art: "schutz", was: "Google-Zugang abgelehnt – nichts gespeichert", grund: p.ok ? "kein Erneuerungsschlüssel" : str(p.why, 120) });
    return seite(403, "Zugang abgelehnt", p.ok ? "Google hat keinen dauerhaften Zugang geliefert. Es wurde nichts gespeichert. Bitte erneut verbinden." : "Der Zugang hätte mehr Rechte als „Kopfzeilen lesen“. Aus Sicherheitsgründen wurde nichts gespeichert. Bitte unter myaccount.google.com › Sicherheit › Drittanbieter-Apps den Zugriff von „Vivalink Management AI“ entfernen und die Einrichtung (nur gmail.metadata) prüfen.");
  }
  await c.store.putMeta("google:zugang", { enc: await verschluesseln(c.env, tok.refresh_token), at: c.now, scope: GMAIL.scope });
  await c.store.putMeta("email:stand", { seit: c.now - ERSTER_RUECKBLICK_MS, gesehen: [] });
  await c.protokoll({ art: "einstellung", was: "Google verbunden (nur Kopfzeilen lesen)", wer: m.v.wer });
  return seite(200, "Google verbunden", "Der Hintergrund-Agent darf jetzt nur die Kopfzeilen (Absender, Betreff, Datum) neuer E-Mails lesen. Er sieht keine Nachrichtentexte und kann nichts senden, löschen oder ändern.");
}

/* ---------- 4. Trennen: Berechtigung bei Google widerrufen UND gespeicherten Zugang löschen ----------
   Nur auf ausdrückliche, bestätigte Anweisung des Gründers in der App (Richtlinie: Zugriffsrechte ändert nur der Gründer
   selbst) – nie selbstständig durch den Agenten. Der Widerruf entzieht ausschließlich die Rechte dieser App; er kann
   keine Rechte erteilen. Der gespeicherte Zugang wird in jedem Fall gelöscht, auch wenn Google nicht erreichbar ist. */
export const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
export async function googleTrennen(c, wer) {
  const z = await c.store.getMeta("google:zugang");
  const war = !!(z && z.v);
  let widerrufen = false,
    grund = "";
  if (war && (z.v.widerrufen || !z.v.enc)) (widerrufen = true), (grund = "war bei Google bereits ungültig");
  else if (war) {
    try {
      const rt = await entschluesseln(c.env, z.v.enc);
      const r = await c.fetch(GOOGLE_REVOKE_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: rt }).toString() });
      // 200 = widerrufen; 400 invalid_token = bei Google bereits nicht mehr gültig (z. B. vom Gründer schon entfernt)
      if (r.ok) widerrufen = true;
      else if (r.status === 400 && /invalid_token/.test(await r.text().catch(() => ""))) (widerrufen = true), (grund = "war bei Google bereits ungültig");
      else grund = "Google antwortete mit HTTP " + r.status;
    } catch (e) {
      grund = "Google nicht erreichbar oder Zugang nicht lesbar";
    }
  }
  await c.store.putMeta("google:zugang", null, c.now); // sofort abgelaufen = gelöscht
  await c.store.putMeta("email:stand", null, c.now);
  if (war) await c.protokoll({ art: "einstellung", was: widerrufen ? "Google getrennt: Berechtigung bei Google widerrufen, gespeicherter Zugang gelöscht" : "Google getrennt: gespeicherter Zugang gelöscht, Widerruf bei Google NICHT bestätigt", grund: str(grund, 80), wer });
  const manuell = "myaccount.google.com › Sicherheit › Drittanbieter-Apps › Vivalink Management AI › Zugriff entfernen";
  return {
    status: 200,
    body: { ok: true, getrennt: war, widerrufen, hinweis: !war ? "" : widerrufen ? "Zur Kontrolle optional: " + manuell : "Bitte selbst widerrufen: " + manuell + (grund ? " (" + grund + ")" : "") },
  };
}

export async function emailStatus(c) {
  if (!emailBereit(c.env)) return { bereit: false, verbunden: false };
  const z = await c.store.getMeta("google:zugang");
  const st = ((await c.store.getMeta("email:stand")) || {}).v || null;
  const zv = z && z.v ? z.v : null;
  const widerrufen = zv && zv.widerrufen ? zv.widerrufen : null;
  // ab 1.3.3: letzterAbruf = letzter ERFOLGREICHER Abruf; Fehlversuche getrennt (ältere Stände: „at“ war bei Fehlern der Fehlversuch)
  const alt = st && st.fehler && !("fehlerAt" in st);
  return {
    bereit: true,
    konfig: googleKonfigPruefung(c.env),
    verbunden: !!(zv && zv.enc && !widerrufen),
    widerrufen,
    seit: zv ? zv.at || null : null,
    letzterAbruf: st && st.at && !alt ? st.at : null,
    letzterFehlversuch: st ? st.fehlerAt || (alt ? st.at : null) || null : null,
    zaehler: st && st.zaehler ? st.zaehler : null,
    fehler: st && st.fehler ? st.fehler : null,
  };
}

/* ---------- 3. Aufgabe: neue Kopfzeilen abrufen und Vorgänge anlegen ---------- */
export async function emailAbruf(c, createItem, { eigeneDomains = [] } = {}) {
  const z = await c.store.getMeta("google:zugang");
  if (!z || !z.v) return null; // nicht verbunden: kein Abruf, kein Protokolleintrag
  if (z.v.widerrufen || !z.v.enc) return null; // ab 1.3.3: Entzug bestätigt – keine weiteren Versuche bis zur erneuten Verbindung
  const st = ((await c.store.getMeta("email:stand")) || {}).v || { seit: c.now - ERSTER_RUECKBLICK_MS, gesehen: [] };
  let token;
  try {
    token = await googleZugang(c.fetch, { ...googleKonfig(c.env), refreshToken: await entschluesseln(c.env, z.v.enc) });
  } catch (e) {
    // ab 1.3.3: Fehlversuch getrennt vom letzten erfolgreichen Abruf speichern („at“ bleibt der letzte Erfolg)
    const fehler = str(e && e.message, 120);
    await c.store.putMeta("email:stand", { ...st, at: st.fehler && !st.fehlerAt ? null : st.at || null, fehler, fehlerAt: c.now });
    if (e && e.code === "invalid_grant") {
      // Eindeutig: Google erkennt den Zugang nicht mehr an (widerrufen oder abgelaufen). Der ungültige Schlüssel wird
      // gelöscht; es gibt keine weiteren Abrufversuche und keine automatische Wiederverbindung – nur der Gründer verbindet neu.
      await c.store.putMeta("google:zugang", { widerrufen: c.now, at: z.v.at || null, scope: z.v.scope || GMAIL.scope });
      await c.protokoll({ art: "schutz", was: "Google-Zugang widerrufen oder abgelaufen (Google: invalid_grant) – ungültiger Schlüssel gelöscht, keine weiteren Abrufe bis zur erneuten Verbindung durch den Gründer" });
    }
    await createItem(c, { area: "email", titel: "Google-Zugang funktioniert nicht mehr", detail: (e && e.code === "invalid_grant" ? "Google hat den Zugang widerrufen oder er ist abgelaufen (" + fehler + "). Der Agent ruft keine E-Mails mehr ab. " : "Der Agent kann die Kopfzeilen derzeit nicht lesen (" + fehler + "). ") + "In der App unter „Hintergrund-Agent › Google verbinden“ neu verbinden oder, falls gewollt, getrennt lassen.", sev: 2, idem: "gesundheit:email_zugang", action: { type: "hinweis" } });
    throw e;
  }
  const gesehen = new Set(st.gesehen || []);
  const msgs = await gmailNeu(c.fetch, token, { seit: st.seit || 0, max: EMAIL_MAX_JE_LAUF, bekannt: gesehen });
  const metas = msgs.map((m) => emailMeta(m, { eigeneDomains }));
  const { items, zaehler } = emailVorgaenge(metas, { now: c.now });
  let neu = 0;
  for (const it of items) if ((await createItem(c, it)).ok) neu++;
  const seit = Math.max(st.seit || 0, ...metas.map((m) => m.zeit || 0));
  await c.store.putMeta("email:stand", { seit, gesehen: [...gesehen].slice(-GESEHEN_MAX), at: c.now, zaehler, fehler: null, fehlerAt: null });
  return { ok: true, text: msgs.length + " neue E-Mail(s), " + neu + " Vorgang/Vorgänge" };
}
