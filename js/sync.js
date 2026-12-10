/* Geräteübergreifende Synchronisierung (Ende-zu-Ende verschlüsselt) – vorbereitet, aktiv erst nach Freigabe.
   Sicherheitskonzept (docs/SYNCHRONISIERUNG.md):
   - Tresor-Schlüssel: 256 Bit Zufall je Tresor (nicht aus einem Code abgeleitet), dazu zufällige Tresor-ID und
     Zugangs-Token (Server speichert nur dessen Hash). Alles bleibt auf den Geräten, nie im Backup, nie auf dem Server.
   - Neues Gerät koppeln: kurzer Einmal-Code (10 Minuten, einmalig) findet nur den Kopplungsplatz. Die Schlüssel werden
     per ECDH-Schlüsselvereinbarung übertragen; beide Geräte zeigen eine 6-stellige Prüfzahl, die du vergleichst und
     bestätigst. Der Code allein reicht nie für einen Zugriff – auch der Server kann nicht mitlesen.
   - Wiederherstellung: Wiederherstellungsschlüssel (160 Bit Zufall) für den Fall, dass alle Geräte verloren sind.
   - Gerät verloren: „Schlüssel erneuern“ legt einen neuen Tresor mit neuem Schlüssel an und sperrt den alten.
   - Zusammenführen über mergeInto (gleiche Konflikterkennung wie bei Backups). Vor jeder Übernahme ein Rückgängig-Punkt. */
const SYNC_FORMAT = "vivalink-sync";
const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ohne leicht verwechselbare Zeichen
const syncUrl = () => window.VL_SYNC_URL || ""; // wird erst nach Freigabe gesetzt (js/config.js)
let SYNC = { busy: false, last: null, error: null, running: Promise.resolve(), again: false, startedAt: 0, runId: 0, release: null };
let SYNC_HANG_MS = 8 * 60e3; // über 4 Versuche × 2 Anfragen × SYNC_NET_MS (6 Min.) hinaus – nur bei echtem Hänger (z. B. Speicher, Verschlüsselung)
/* Speichergrenze des Synchronisierungs-Servers (ab 2.18.2). Cloudflare D1 (kostenloser Tarif) speichert höchstens
   2.000.000 Byte je Eintrag (Zeichenkette bzw. Zeile). Gespeichert wird {th, version, blob, updatedAt} als JSON, also
   der verschlüsselte Block plus rund 150 Byte. Der Block ist Base64 (4 Zeichen je 3 Byte) von (Daten + 16 Byte
   Prüfwert) plus Kopf; Base64 und JSON sind reines ASCII (1 Zeichen = 1 Byte). Grenze der App mit 10 % Abstand:
   1.800.000 Zeichen ≈ 1,35 MB (komprimierte bzw. unkomprimierte) Daten vor der Verschlüsselung.
   Warnung ab 50 % (Hinweis), dringend ab 75 % (Störungsmeldung an Claude); darüber wird automatisch verkleinert
   (ältere Chat-Nachrichten bleiben dann nur auf dem Gerät) und nie etwas Zu-Großes hochgeladen. */
const SYNC_LIMIT = 1800000,
  SYNC_WARN = 0.5,
  SYNC_CRIT = 0.75;
/* Zustand für Befunde (synchron lesbar im Regelmotor): Kopplung, letzter Erfolg, letzter Fehler, Geräte */
let SYNC_STATE = null;
const loadSyncState = async () => {
  const c = syncUrl() ? await kvGet("sync-config") : null;
  SYNC_STATE = c && c.mk ? { revoked: !!c.revoked, last: c.last || null, since: c.since || null, devices: Object.keys(c.devices || {}).length, error: SYNC.error, errorAt: SYNC.errorAt || null, errorKind: SYNC.errorKind || null, size: SYNC.size || c.size || 0, zip: SYNC.zip != null ? SYNC.zip : !!c.zip, reduced: SYNC.reduced != null ? SYNC.reduced : c.reduced || 0, unsynced: c.unsynced || null, hist: c.sizeHist || [] } : null;
  return SYNC_STATE;
};
/* Befund, wenn die Synchronisierung gestört ist (nur wenn eingerichtet) */
function syncFinding(now = Date.now()) {
  const c = SYNC_STATE;
  if (!c) return null;
  if (c.revoked) return { sev: 2, title: "Synchronisierung gesperrt – dieses Gerät neu koppeln", detail: "Der Schlüssel wurde auf einem anderen Gerät erneuert. Unter „Mehr › Synchronisierung“ neu koppeln; die Daten auf diesem Gerät bleiben erhalten." };
  const days = c.last ? Math.floor((now - c.last) / 864e5) : null;
  const hours = c.last ? Math.floor((now - c.last) / 36e5) : null;
  const seit = days == null ? "der Einrichtung" : days >= 2 ? days + " Tagen" : hours + " Stunden";
  // Programmfehler (z. B. RangeError) heilen nicht von selbst: sofort melden. Netz- und Serverfehler erst nach 24 Stunden
  // ohne erfolgreiche Synchronisierung (kurze Aussetzer unterwegs sind normal; bis 2.18.0 erst nach 2 Tagen).
  if (c.error && c.errorKind === "intern") return { sev: 2, title: "Synchronisierung gestört (Programmfehler)", detail: "Letzter Fehler: " + c.error + (days == null ? "" : " · letzte erfolgreiche Synchronisierung vor " + seit) + ". Daten bleiben auf diesem Gerät erhalten; die Störung wird automatisch gemeldet." };
  // Zu große Datenmenge heilt nicht von selbst: sofort melden (nichts hochgeladen, Daten bleiben auf dem Gerät)
  if (c.error && c.errorKind === "kompat") return { sev: 2, title: "Dieses Gerät kann die synchronisierten Daten nicht lesen", detail: c.error + "." };
  if (c.error && c.errorKind === "groesse") return { sev: 2, title: "Synchronisierung angehalten: Datenmenge zu groß", detail: c.error + ". Die Störung wird automatisch an Claude gemeldet." };
  if (c.error && (hours == null || hours >= 24)) return { sev: 2, title: "Synchronisierung funktioniert seit " + seit + " nicht", detail: "Letzter Fehler: " + c.error + ". Die App versucht es automatisch weiter; Daten bleiben auf diesem Gerät erhalten." };
  // Datenumfang (ab 2.18.2 an der echten Grenze von Cloudflare D1): früh warnen, dringend als Störung melden
  const pct = Math.round((c.size / SYNC_LIMIT) * 100);
  const umfang = Math.round(c.size / 1024) + " KB von höchstens " + Math.round(SYNC_LIMIT / 1024) + " KB (" + pct + " %)";
  if (c.size >= SYNC_CRIT * SYNC_LIMIT || c.reduced >= 2) return { sev: 2, title: "Synchronisierte Daten nahe an der Speichergrenze", detail: umfang + (c.reduced ? "; ältere Chat-Nachrichten werden schon nur auf dem Gerät behalten" : "") + ". Noch funktioniert alles; die Störung wird automatisch an Claude gemeldet." };
  if (c.size >= SYNC_WARN * SYNC_LIMIT || c.reduced) return { sev: 1, title: "Synchronisierte Daten werden groß", detail: umfang + (c.zip ? ", komprimiert" : ", noch nicht komprimiert (erst wenn alle Geräte 2.18.2 haben)") + (c.reduced ? "; ältere Chat-Nachrichten werden nur auf dem Gerät behalten" : "") + ". Noch funktioniert alles." };
  if (c.devices < 2 && c.last && now - (c.since || c.last) > 3 * 864e5) return { sev: 1, title: "Nur dieses Gerät ist mit der Synchronisierung verbunden", detail: "Falls dein anderes Gerät eine eigene Synchronisierung hat: „Mehr › Synchronisierung › Zusammenführen“." };
  return null;
}

/* Chat-Nachrichten, die nicht (mehr) übertragen werden: bleiben vollständig auf diesem Gerät – nie automatisch gelöscht –,
   fehlen aber auf dem anderen Gerät. Deutlich anzeigen (ab 2.18.2). */
function syncChatFinding() {
  const u = SYNC_STATE && SYNC_STATE.unsynced;
  if (!u || !u.n) return null;
  return {
    sev: SYNC_STATE.reduced ? 2 : 1,
    title: u.n + " ältere Chat-Nachricht" + (u.n === 1 ? "" : "en") + " nur auf diesem Gerät",
    detail: "In " + u.chats + " Chat" + (u.chats === 1 ? "" : "s") + ". Sie bleiben hier vollständig gespeichert (nichts wird gelöscht), werden aber nicht auf das andere Gerät übertragen – Grund: " + (SYNC_STATE.reduced ? "Speichergrenze der Synchronisierung" : "je Chat werden die neuesten " + CHAT_SYNC_PER_CHAT + " Nachrichten übertragen") + ". Die Zusammenfassung des Chats wird übertragen.",
  };
}
/* Prognose der Datenmenge (ab 2.18.2): täglicher Höchstwert je Gerät, lineare Fortschreibung über mindestens 14 Tage.
   Erreicht die Fortschreibung in weniger als 120 Tagen 75 % der Grenze, erscheint ein Hinweis und Claude wird gemeldet
   (Störungsmeldung „sync-prognose“), damit rechtzeitig eine kostenlose Lösung vorbereitet wird. */
function syncTrend(hist = (SYNC_STATE && SYNC_STATE.hist) || []) {
  if (hist.length < 2) return null;
  const a = hist[0],
    b = hist[hist.length - 1];
  const days = (Date.parse(b.d) - Date.parse(a.d)) / 864e5;
  if (days < 14) return null;
  const perDay = (b.s - a.s) / days;
  const left = SYNC_CRIT * SYNC_LIMIT - b.s;
  return { perDay: Math.round(perDay), days: perDay > 0 ? Math.max(0, Math.round(left / perDay)) : null };
}
function syncTrendFinding() {
  const t = syncTrend();
  if (!t || t.days == null || t.days >= 120) return null;
  return { sev: t.days < 30 ? 2 : 1, title: "Synchronisierte Daten wachsen: Warnschwelle in etwa " + t.days + " Tagen", detail: "Zunahme rund " + Math.round(t.perDay / 1024) + " KB pro Tag. Noch funktioniert alles; Claude wird automatisch informiert und bereitet eine kostenlose Lösung vor." };
}
const syncHistAdd = (cfg, size) => {
  const d = new Date().toISOString().slice(0, 10);
  const h = Array.isArray(cfg.sizeHist) ? cfg.sizeHist.filter((x) => x && x.d && typeof x.s === "number") : [];
  const last = h[h.length - 1];
  if (last && last.d === d) last.s = Math.max(last.s, size);
  else h.push({ d, s: size });
  cfg.sizeHist = h.slice(-90);
};

/* ---------- Hilfen ---------- */
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
const hexOfBytes = (u8) => [...u8].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hexOf(s) {
  return hexOfBytes(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
}
/* Base64 in Abschnitten: String.fromCharCode(...u8) übergibt jedes Byte als eigenes Argument. Safari/WebKit (iOS) erlaubt
   höchstens 65.536 Argumente, Chromium je nach Stapeltiefe mehr – darüber „Maximum call stack size exceeded“ (bis 2.18.0: keine
   Synchronisierung mehr, sobald die verschlüsselten Daten 64 KB überschritten). Ergebnis byte-gleich wie bisher. */
const B64_CHUNK = 0x2000;
function b64(u8) {
  let s = "";
  for (let i = 0; i < u8.length; i += B64_CHUNK) s += String.fromCharCode.apply(null, u8.subarray(i, i + B64_CHUNK));
  return btoa(s);
}
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/* Base32 ohne Verwechslungszeichen; 5 Bit je Zeichen (gleichverteilt) */
function b32(u8) {
  let bits = 0,
    v = 0,
    out = "";
  for (const x of u8) {
    v = (v << 8) | x;
    bits += 8;
    while (bits >= 5) {
      out += B32[(v >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}
const normCode = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const group = (s) => s.match(/.{1,4}/g).join("-");
const devName = () => (/iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) ? "iPad" : /iPhone/.test(navigator.userAgent) ? "iPhone" : "Gerät");

/* ---------- Schlüssel ---------- */
async function hkdfKey(raw, salt, info) {
  const base = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode(salt), info: new TextEncoder().encode(info) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
function newVaultCfg(kv = 1) {
  // since: Zeitpunkt der Einrichtung auf diesem Gerät
  return { vid: hexOfBytes(rnd(16)), token: hexOfBytes(rnd(32)), mk: b64(rnd(32)), kv, since: Date.now(), last: null, version: 0, devices: {}, rid: "", rtok: "", recoveryAt: 0 };
}
/* Zugang zum Tresor: Adresse, Token, Datenschlüssel (aus dem Zufallsschlüssel, an Tresor und Schlüsselversion gebunden) */
async function vaultAccess(cfg) {
  return { id: cfg.vid, token: cfg.token, aad: "vault|" + cfg.vid + "|" + cfg.kv, key: await hkdfKey(unb64(cfg.mk), "vivalink-vault|" + cfg.vid, "vivalink-sync-data|" + cfg.kv) };
}
/* Komprimierung (ab 2.18.2, gzip des Browsers, kostenlos): Daten werden vor der Verschlüsselung komprimiert (Format 3).
   Geschrieben wird Format 3 nur, wenn alle Geräte des Tresors es lesen können (Vermerk „gz“ je Gerät) – ein Gerät mit
   2.18.1 oder älter liest nur Format 2. Lesen können ab 2.18.2 beide Formate. */
const canGzip = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";
const pipeBytes = async (u8, ts) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ts)).arrayBuffer());
async function seal(K, obj, zip = false) {
  const iv = rnd(12);
  let pt = new TextEncoder().encode(JSON.stringify(obj));
  if (zip) pt = await pipeBytes(pt, new CompressionStream("gzip"));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(K.aad) }, K.key, pt));
  return JSON.stringify(zip ? { v: 3, z: "gzip", iv: b64(iv), ct: b64(ct) } : { v: 2, iv: b64(iv), ct: b64(ct) });
}
async function unseal(K, blob) {
  const o = JSON.parse(blob);
  if (o.v === 3 && (o.z !== "gzip" || !canGzip())) throw new Error("Komprimierte Daten können auf diesem Gerät nicht gelesen werden");
  let pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.iv), additionalData: new TextEncoder().encode(K.aad) }, K.key, unb64(o.ct)));
  if (o.v === 3) pt = await pipeBytes(pt, new DecompressionStream("gzip"));
  return JSON.parse(new TextDecoder().decode(pt));
}
/* Darf komprimiert geschrieben werden? Nur wenn mindestens zwei Geräte bekannt sind und alle in den letzten 90 Tagen
   gesehenen Geräte Format 3 lesen können. Ein Tresor mit nur einem Gerät bleibt unkomprimiert, damit ein neu
   gekoppeltes Gerät (auch mit älterer Version) ihn sicher lesen kann. */
const zipAllowed = (devices, now = Date.now()) => {
  const L = Object.values(devices || {});
  return canGzip() && L.length >= 2 && L.every((d) => !!d && typeof d === "object" && ((d.at || 0) < now - 90 * 864e5 || d.gz === true));
};
/* Wiederherstellungsschlüssel: 160 Bit Zufall, 32 Zeichen in Vierergruppen */
const newRecoveryKey = () => group(b32(rnd(20)));
const validRecovery = (c) => normCode(c).length === 32 && [...normCode(c)].every((x) => B32.includes(x));
async function recoveryAccess(R) {
  const c = normCode(R);
  const id = (await hexOf("vivalink-recovery-id:" + c)).slice(0, 32);
  return { id, token: await hexOf("vivalink-recovery-token:" + c), aad: "recovery|" + id, key: await hkdfKey(new TextEncoder().encode(c), "vivalink-recovery|" + id, "vivalink-recovery-key") };
}

/* Normierte Form zum Vergleich: ohne Zeitstempel und gerätebezogene Felder, Listen nach ID sortiert.
   Verhindert, dass zwei Geräte sich gleichen Inhalt endlos gegenseitig als „neu“ schicken. */
const LOCAL_ONLY = ["conflicts", "lastBackup", "dev", "learned", "accent"]; // accent = Anzeigefarbe je Gerät
const VOLATILE = ["updatedAt", "revs", "at", "warnings", "hints"];
function canon(x) {
  if (Array.isArray(x)) {
    const a = x.map(canon);
    return a.every((e) => e && typeof e === "object" && typeof e.id === "string") ? a.sort((p, q) => (p.id < q.id ? -1 : 1)) : a;
  }
  if (x && typeof x === "object") {
    const o = {};
    // leere Werte (fehlend, null, false, "") gelten als gleich – wie beim Zusammenführen (same in data.js)
    for (const k of Object.keys(x).sort()) if (!VOLATILE.includes(k) && !LOCAL_ONLY.includes(k) && x[k] != null && x[k] !== false && x[k] !== "") o[k] = canon(x[k]);
    return o;
  }
  return x;
}
/* Stufe 0: normal. Stufe 1/2 (nur wenn die Daten sonst zu groß wären): weniger Chat-Text in der Übertragung – ältere
   Nachrichten bleiben unverändert auf dem Gerät (beim Zusammenführen gilt Fehlen nie als Löschen). */
const SYNC_CHAT_BUDGET = [null, 400000, 60000];
const syncData = (level = 0) => {
  const d = clone(S);
  for (const k of ["conflicts", "lastBackup", "dev", "accent"]) delete d[k];
  if (d.studio) delete d.studio.learned;
  // KI-Chat: nur der neueste Teil je Chat und insgesamt begrenzt (js/chat.js) – Älteres bleibt auf dem Gerät
  if (Array.isArray(d.chatMsgs) && typeof chatSyncSlice === "function") d.chatMsgs = level ? chatSyncSlice(d, SYNC_CHAT_BUDGET[level]) : chatSyncSlice(d);
  return d;
};

/* Wie viele vorhandene Chat-Nachrichten (nicht gelöscht, Chat vorhanden) fehlen in der Übertragung? */
function chatUnsynced(d) {
  const live = new Set((S.chats || []).filter((c) => !c.deleted).map((c) => c.id));
  const sent = new Set((d.chatMsgs || []).map((m) => m.id));
  const miss = (S.chatMsgs || []).filter((m) => !m.deleted && live.has(m.chat) && !sent.has(m.id));
  return { n: miss.length, chats: new Set(miss.map((m) => m.chat)).size };
}

/* ---------- Transport: HTTP gegen den Tresor-Server (später Cloudflare Worker); in Tests der lokale Testserver ---------- */
/* Netzfehler (offline, abgebrochen) kennzeichnen – sie sind vorübergehend, anders als Programmfehler */
/* Selbstreparatur (ab 2.26): Jede Anfrage endet nach höchstens SYNC_NET_MS. Vorher konnte eine hängende Verbindung
   (Funkloch, iOS im Hintergrund) die Synchronisierung bis zum nächsten App-Start blockieren. Zeitüberschreitung gilt
   als vorübergehender Netzfehler: Daten bleiben auf dem Gerät, der nächste Durchgang wiederholt. */
let SYNC_NET_MS = 45000; // let: in Tests verkürzbar
const fetchNet = (url, opt = {}) => {
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  const t = ac ? setTimeout(() => ac.abort(), SYNC_NET_MS) : 0;
  return fetch(url, ac ? { ...opt, signal: ac.signal } : opt)
    .catch((e) => {
      const zeit = ac && ac.signal.aborted;
      throw Object.assign(zeit ? new Error("Zeitüberschreitung der Verbindung – wird automatisch wiederholt") : e instanceof Error ? e : new Error(String(e)), { net: true, ...(zeit ? { zeit: true } : {}) });
    })
    .finally(() => clearTimeout(t));
};
function httpTransport(base) {
  const root = base.replace(/\/$/, "");
  const call = async (method, path, body, token) => {
    const r = await fetchNet(root + path, { method, cache: "no-store", headers: { ...(token ? { authorization: "Bearer " + token } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    return { status: r.status, j };
  };
  const err = (s) => Object.assign(new Error(s === 429 ? "Zu viele Fehlversuche – bitte in 10 Minuten erneut" : "Server " + s), { status: s });
  return {
    async get(K) {
      const { status, j } = await call("GET", "/v1/vault/" + K.id, null, K.token);
      if (status === 404) return null;
      if (status !== 200) throw err(status);
      return j;
    },
    async put(K, blob, expected) {
      const { status, j } = await call("PUT", "/v1/vault/" + K.id, { blob, expected }, K.token);
      if (status === 409) return { conflict: true, ...j };
      if (status !== 200) throw err(status);
      return j;
    },
    async revoke(K) {
      const { status } = await call("DELETE", "/v1/vault/" + K.id, null, K.token);
      return status === 200 || status === 404 || status === 410;
    },
    pair: {
      open: (slot, pubA, ownHash) => call("PUT", "/v1/pair/" + slot, { pubA, ownHash }),
      get: (slot) => call("GET", "/v1/pair/" + slot),
      join: (slot, pubB) => call("POST", "/v1/pair/" + slot + "/join", { pubB }),
      bundle: (slot, own, bundle) => call("POST", "/v1/pair/" + slot + "/bundle", { own, bundle }),
      cancel: (slot, own) => call("DELETE", "/v1/pair/" + slot, { own }),
    },
  };
}
const transport = (t) => t || httpTransport(syncUrl());

/* ---------- Gerätebezogene Einstellung (nicht synchronisiert, nicht im Backup) ---------- */
async function syncCfg() {
  const c = await kvGet("sync-config");
  if (c && !c.mk) {
    // Kopplung aus dem früheren Entwurf (Schlüssel aus Code abgeleitet) – nicht mehr zulässig, neu koppeln
    await kvPut("sync-config", null);
    logEvent("warn", "sync.legacy", "Alte Kopplung entfernt – bitte neu koppeln");
    return null;
  }
  return c || null;
}
const saveCfg = (c) => kvPut("sync-config", c);
async function syncRemove() {
  await kvPut("sync-config", null);
  logEvent("info", "sync.remove", "Kopplung entfernt");
}

/* Erstes Gerät: neuen Tresor anlegen, Daten hochladen, Wiederherstellungsschlüssel erzeugen */
async function syncCreate(t = null) {
  const T = transport(t);
  const cfg = newVaultCfg(1);
  await saveCfg(cfg);
  const r = await syncOnce(T);
  if (!r.ok) {
    await kvPut("sync-config", null);
    return r;
  }
  const R = await writeRecovery(T);
  return { ok: true, recovery: R, detail: "Synchronisierung eingerichtet" };
}
/* Wiederherstellungs-Umschlag: enthält Tresor-Zugang, verschlüsselt mit dem Wiederherstellungsschlüssel */
async function writeRecovery(t = null) {
  const T = transport(t);
  const cfg = await syncCfg();
  if (!cfg) return null;
  const R = newRecoveryKey(),
    K = await recoveryAccess(R);
  const res = await T.put(K, await seal(K, { format: "vivalink-recovery", vid: cfg.vid, token: cfg.token, mk: cfg.mk, kv: cfg.kv }), 0);
  if (res.conflict) throw new Error("Wiederherstellung konnte nicht angelegt werden");
  if (cfg.rid) await T.revoke({ id: cfg.rid, token: cfg.rtok }).catch(() => {}); // alten Schlüssel ungültig machen
  cfg.rid = K.id;
  cfg.rtok = K.token;
  cfg.recoveryAt = Date.now();
  await saveCfg(cfg);
  logEvent("info", "sync.recovery", "Wiederherstellungsschlüssel erzeugt");
  return R;
}
/* Alle Geräte verloren: mit dem Wiederherstellungsschlüssel wieder verbinden */
async function syncRecover(R, t = null) {
  if (!validRecovery(R)) return { ok: false, error: "Ungültiger Wiederherstellungsschlüssel (32 Zeichen)" };
  const T = transport(t),
    K = await recoveryAccess(R);
  let rec;
  try {
    rec = await T.get(K);
  } catch (e) {
    return { ok: false, error: e.status === 410 ? "Dieser Wiederherstellungsschlüssel wurde ersetzt" : e.message };
  }
  if (!rec) return { ok: false, error: "Wiederherstellungsschlüssel unbekannt" };
  let o;
  try {
    o = await unseal(K, rec.blob);
  } catch (e) {
    return { ok: false, error: "Wiederherstellung nicht lesbar – nichts verändert" };
  }
  if (!o || o.format !== "vivalink-recovery" || !o.mk) return { ok: false, error: "Unbekanntes Format – nichts verändert" };
  await saveCfg({ ...newVaultCfg(o.kv), vid: o.vid, token: o.token, mk: o.mk, rid: K.id, rtok: K.token, recoveryAt: Date.now() });
  return { ...(await syncOnce(T)), detail: "Mit Wiederherstellungsschlüssel verbunden" };
}
/* Gerät verloren oder Verdacht auf fremden Zugriff: neuer Tresor, neuer Schlüssel, alter Tresor gesperrt.
   Andere eigene Geräte müssen danach neu gekoppelt werden; das verlorene Gerät erhält keine neuen Daten mehr. */
async function syncRotate(t = null) {
  const T = transport(t);
  const old = await syncCfg();
  if (!old) return { ok: false, error: "Nicht eingerichtet" };
  await syncOnce(T); // vorher letzte Änderungen holen (falls möglich; ein manipulierter Tresor verhindert die Erneuerung nicht)
  const nc = { ...newVaultCfg(old.kv + 1), rid: old.rid, rtok: old.rtok };
  await saveCfg(nc);
  const r = await syncOnce(T);
  if (!r.ok) {
    await saveCfg(old);
    return r;
  }
  await T.revoke({ id: old.vid, token: old.token }).catch(() => {});
  const R = await writeRecovery(T);
  return { ok: true, recovery: R, detail: "Schlüssel erneuert, alter Tresor gesperrt" };
}

/* ---------- Kopplung eines weiteren Geräts (ECDH + Prüfzahl) ---------- */
let PAIR = null;
const pairSlot = async (code) => (await hexOf("vivalink-pair:" + normCode(code))).slice(0, 32);
const newShortCode = () => group(b32(rnd(5))); // 8 Zeichen, nur zum Finden des Kopplungsplatzes
async function ecdhPair() {
  const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  return { kp, pub: b64(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey))) };
}
async function pairKey(priv, pubB64, slot) {
  const pub = await crypto.subtle.importKey("raw", unb64(pubB64), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, priv, 256));
  return { aad: "pair|" + slot, key: await hkdfKey(bits, "vivalink-pair|" + slot, "vivalink-pair-v1") };
}
/* Prüfzahl aus beiden öffentlichen Schlüsseln: stimmt sie auf beiden Geräten überein, hat niemand dazwischen getauscht */
async function sasOf(pubA, pubB) {
  const h = await hexOf("vivalink-sas|" + pubA + "|" + pubB);
  return String(parseInt(h.slice(0, 8), 16) % 1e6).padStart(6, "0").replace(/(\d{3})(\d{3})/, "$1 $2");
}
/* Gerät A (bereits gekoppelt): Kopplungsplatz öffnen */
async function pairStart(t = null) {
  const cfg = await syncCfg();
  if (!cfg) return { ok: false, error: "Dieses Gerät ist noch nicht gekoppelt" };
  const T = transport(t),
    code = newShortCode(),
    slot = await pairSlot(code),
    e = await ecdhPair(),
    own = hexOfBytes(rnd(32));
  const r = await T.pair.open(slot, e.pub, await hexOf(own));
  if (r.status !== 201) return { ok: false, error: r.status === 429 ? "Zu viele Versuche – später erneut" : "Kopplung konnte nicht gestartet werden" };
  PAIR = { role: "A", code, slot, kp: e.kp, pubA: e.pub, own, exp: r.j.exp, sas: null, pubB: null };
  return { ok: true, code };
}
/* Gerät A: prüfen, ob sich ein neues Gerät gemeldet hat → Prüfzahl anzeigen */
async function pairCheckA(t = null) {
  if (!PAIR || PAIR.role !== "A") return { state: "none" };
  const r = await transport(t).pair.get(PAIR.slot);
  if (r.status === 404) return (PAIR = null), { state: "expired" };
  if (r.j.pubB && !PAIR.sas) {
    PAIR.pubB = r.j.pubB;
    PAIR.sas = await sasOf(PAIR.pubA, PAIR.pubB);
  }
  return PAIR.sas ? { state: "confirm", sas: PAIR.sas } : { state: "waiting", code: PAIR.code };
}
/* Gerät A: nach Vergleich der Prüfzahl den Tresor-Zugang verschlüsselt übergeben */
async function pairApprove(t = null) {
  if (!PAIR || PAIR.role !== "A" || !PAIR.pubB) return { ok: false, error: "Keine Kopplung offen" };
  const cfg = await syncCfg();
  const K = await pairKey(PAIR.kp.privateKey, PAIR.pubB, PAIR.slot);
  const bundle = await seal(K, { format: "vivalink-pair", vid: cfg.vid, token: cfg.token, mk: cfg.mk, kv: cfg.kv, rid: cfg.rid, rtok: cfg.rtok, recoveryAt: cfg.recoveryAt || null });
  const r = await transport(t).pair.bundle(PAIR.slot, PAIR.own, bundle);
  PAIR = null;
  if (r.status !== 200) return { ok: false, error: "Übergabe fehlgeschlagen – bitte neu starten" };
  return { ok: true, detail: "Weiteres Gerät gekoppelt (Prüfzahl bestätigt)" };
}
async function pairCancel(t = null) {
  if (PAIR && PAIR.role === "A") await transport(t).pair.cancel(PAIR.slot, PAIR.own).catch(() => {});
  PAIR = null;
}
/* Gerät B (neu): mit dem Einmal-Code verbinden → Prüfzahl anzeigen */
async function pairJoin(code, t = null) {
  if (normCode(code).length !== 8 || ![...normCode(code)].every((x) => B32.includes(x))) return { ok: false, error: "Ungültiger Kopplungscode (8 Zeichen)" };
  const T = transport(t),
    slot = await pairSlot(code);
  const g = await T.pair.get(slot);
  if (g.status === 429) return { ok: false, error: "Zu viele Fehlversuche – bitte in 10 Minuten erneut" };
  if (g.status !== 200) return { ok: false, error: "Code unbekannt oder abgelaufen" };
  if (g.j.pubB) return { ok: false, error: "Dieser Code wurde bereits verwendet – auf dem anderen Gerät neu starten" };
  const e = await ecdhPair();
  const j = await T.pair.join(slot, e.pub);
  if (j.status !== 200) return { ok: false, error: "Dieser Code wurde bereits verwendet – auf dem anderen Gerät neu starten" };
  PAIR = { role: "B", slot, kp: e.kp, pubA: g.j.pubA, pubB: e.pub, sas: await sasOf(g.j.pubA, e.pub) };
  return { ok: true, sas: PAIR.sas };
}
/* Gerät B: auf die Bestätigung warten, dann Zugang übernehmen und synchronisieren */
async function pairCheckB(t = null) {
  if (!PAIR || PAIR.role !== "B") return { state: "none" };
  const T = transport(t);
  const r = await T.pair.get(PAIR.slot);
  if (r.status === 404) return (PAIR = null), { state: "expired" };
  if (!r.j.bundle) return { state: "waiting", sas: PAIR.sas };
  let o;
  try {
    o = await unseal(await pairKey(PAIR.kp.privateKey, PAIR.pubA, PAIR.slot), r.j.bundle);
  } catch (e) {
    PAIR = null;
    return { state: "error", error: "Übergabe nicht lesbar – Kopplung abgebrochen" };
  }
  PAIR = null;
  if (!o || o.format !== "vivalink-pair" || !o.mk) return { state: "error", error: "Unbekanntes Format" };
  const next = { ...newVaultCfg(o.kv), vid: o.vid, token: o.token, mk: o.mk, rid: o.rid || "", rtok: o.rtok || "", recoveryAt: o.recoveryAt || null };
  const prev = await syncCfg();
  if (prev && !prev.revoked) return mergeVaults(prev, next, T);
  await saveCfg(next);
  logAction("sync.pair", "gruender", true, "Dieses Gerät gekoppelt");
  const s = await syncOnce(T);
  return { state: "done", ...s };
}
/* Zusammenführen: Dieses Gerät hatte einen EIGENEN Tresor (z. B. beide Geräte haben „Synchronisierung einrichten“
   gewählt) und tritt nun dem Tresor des anderen Geräts bei. Ablauf mit mehrfacher Absicherung:
   1. letzter Stand des eigenen Tresors holen (falls ein weiteres Gerät daran hing) – scheitert das, wird nichts verändert
   2. Sicherungspunkt des Gerätezustands (zusätzlich zu den Rückgängig-Punkten jeder Übernahme)
   3. dem anderen Tresor beitreten: dessen Daten werden mit den eigenen zusammengeführt (nur Hinzufügen/Aktualisieren,
      nie Löschen; gleichzeitige Änderungen werden als Konflikt mit beiden Fassungen festgehalten) und hochgeladen
   4. erst nach Erfolg: alter Tresor und beide bisherigen Wiederherstellungsschlüssel gesperrt, ein neuer Schlüssel erzeugt
   Scheitert Schritt 3, bleibt die bisherige Kopplung unverändert aktiv. */
async function mergeVaults(prev, next, T) {
  if (prev.vid === next.vid) {
    const s = await syncOnce(T);
    return { state: "done", ...s, detail: "Beide Geräte nutzen bereits denselben Datenspeicher" };
  }
  const pre = await syncOnce(T);
  if (!pre.ok) return { state: "error", error: "Eigener Datenspeicher nicht erreichbar – nichts verändert (" + pre.error + ")" };
  await autoSnapshot(true);
  if (!(await makeUndoPoint("Vor dem Zusammenführen der Geräte"))) return { state: "error", error: "Rückgängig-Punkt nicht möglich – nichts verändert" };
  const before = { tasks: S.tasks.length, memory: S.memory.length, posts: (S.studio.posts || []).length, values: S.metrics.reduce((n, m) => n + m.entries.length, 0) };
  await kvPut("sync-prev", { ...prev, at: Date.now() });
  await saveCfg(next);
  const s = await syncOnce(T);
  const after = { tasks: S.tasks.length, memory: S.memory.length, posts: (S.studio.posts || []).length, values: S.metrics.reduce((n, m) => n + m.entries.length, 0) };
  const lost = Object.keys(before).filter((k) => after[k] < before[k]);
  if (!s.ok || lost.length) {
    // Rücknahme: bisherige Kopplung wieder aktiv; zusammengeführte Daten bleiben lokal (nichts gelöscht), Rückgängig-Punkt vorhanden
    await saveCfg(prev);
    await kvPut("sync-prev", null);
    logEvent("error", "sync.merge", s.ok ? "Weniger Einträge nach dem Zusammenführen: " + lost.join(", ") : s.error);
    return { state: "error", error: "Zusammenführen nicht abgeschlossen – bisherige Synchronisierung bleibt aktiv" + (s.ok ? "" : " (" + s.error + ")") };
  }
  await T.revoke({ id: prev.vid, token: prev.token }).catch(() => {});
  if (prev.rid) await T.revoke({ id: prev.rid, token: prev.rtok }).catch(() => {});
  const recovery = await writeRecovery(T).catch(() => null);
  await kvPut("sync-prev", null);
  logAction("sync.merge", "gruender", true, `Geräte zusammengeführt: ${s.pulled} übernommen, ${s.conflicts} Konflikte`);
  return { state: "done", ...s, merged: true, before, after, recovery, detail: "Geräte zusammengeführt" };
}

/* ---------- Ein Synchronisierungsdurchlauf: holen → entschlüsseln → zusammenführen → verschlüsseln → schreiben ---------- */
async function syncOnce(t = null) {
  const cfg = await syncCfg();
  if (!cfg) return { ok: false, error: "Nicht eingerichtet" };
  if (cfg.revoked) return { ok: false, error: "Diese Kopplung wurde gesperrt (Schlüssel erneuert) – bitte dieses Gerät neu koppeln" };
  if (!syncUrl() && !t) return { ok: false, error: "Kein Synchronisierungs-Server freigegeben" };
  // Läuft schon eine Synchronisierung (z. B. automatisch im Hintergrund), auf sie warten und danach selbst laufen –
  // sonst bliebe eine gerade gemachte Änderung bis zum nächsten Anlass nur auf diesem Gerät.
  // Selbstreparatur (ab 2.26): Ein Durchgang, der länger als SYNC_HANG_MS nicht endet, gilt als hängengeblieben. Der Zustand
  // wird zurückgesetzt und protokolliert; der alte Durchgang kann danach nichts mehr freigeben oder überschreiben
  // (Schreiben nur mit erwarteter Version – der Server weist veraltete Stände ab).
  if (SYNC.busy && SYNC.startedAt && Date.now() - SYNC.startedAt > SYNC_HANG_MS) {
    // begrenzt (ab 2.27): höchstens 3 Zurücksetzungen in 24 h, danach Störungsmeldung statt Endlosschleife
    if (typeof reparaturErlaubt === "function" && !reparaturErlaubt("sync.haenger")) return { ok: false, error: REPAIR_TEXT["sync.haenger"] };
    logEvent("warn", "sync.haenger", "Synchronisierung hing seit " + Math.round((Date.now() - SYNC.startedAt) / 1000) + " s – zurückgesetzt");
    logAction("repair.technik", "auto", true, "Hängende Synchronisierung zurückgesetzt");
    SYNC.busy = false;
    if (SYNC.release) SYNC.release();
  }
  for (let i = 0; SYNC.busy && i < 2; i++) await Promise.race([SYNC.running, new Promise((r) => setTimeout(r, 30000))]).catch(() => {});
  if (SYNC.busy) return { ok: false, error: "Läuft bereits" };
  SYNC.busy = true;
  const runId = (SYNC.runId = (SYNC.runId || 0) + 1);
  SYNC.startedAt = Date.now();
  let doneRun;
  SYNC.running = new Promise((r) => (doneRun = r));
  SYNC.release = doneRun;
  const T = transport(t);
  const rep = { pulled: 0, conflicts: 0, pushed: false };
  try {
    const K = await vaultAccess(cfg);
    // Abgelöst (als hängend zurückgesetzt, ab 2.26.1): sofort aufhören – kein weiteres Holen, Zusammenführen oder Schreiben
    const abgeloest = () => {
      if (SYNC.runId !== runId) throw Object.assign(new Error("Zurückgesetzt (hing)"), { abgeloest: true });
    };
    for (let attempt = 0; attempt < 4; attempt++) {
      abgeloest();
      let remote;
      try {
        remote = await T.get(K);
      } catch (e) {
        if (e.status === 410) {
          cfg.revoked = true;
          await saveCfg(cfg);
          throw new Error("Diese Kopplung wurde gesperrt (Schlüssel erneuert) – bitte dieses Gerät neu koppeln");
        }
        throw e;
      }
      abgeloest();
      // Tresor fehlt, obwohl schon synchronisiert wurde: nicht still neu anlegen (Schutz vor Datenverlust/Verwechslung)
      if (!remote && cfg.version > 0) throw new Error("Daten auf dem Server nicht gefunden – nichts verändert. Unter „Synchronisierung“ den Schlüssel erneuern.");
      let remotePayload = null;
      if (remote) {
        let payload;
        try {
          payload = await unseal(K, remote.blob);
        } catch (e) {
          if (/Komprimierte Daten/.test(e.message)) throw Object.assign(new Error("Dieses Gerät kann die komprimierten Daten nicht lesen – Browser bzw. iOS zu alt (mindestens iOS 16.4 nötig). Bitte das Gerät aktualisieren; nichts verändert"), { kind: "kompat" });
          throw new Error("Daten auf dem Server lassen sich nicht entschlüsseln (falscher Schlüssel oder beschädigt) – nichts verändert");
        }
        if (!payload || payload.format !== SYNC_FORMAT || !payload.data || !Array.isArray(payload.data.memory)) throw new Error("Unbekanntes Datenformat – nichts verändert");
        remotePayload = payload;
        abgeloest(); // nie in den lokalen Stand zusammenführen, wenn ein neuerer Durchgang übernommen hat
        const inc = cleanIncoming(payload.data, payload.aitest);
        const preview = mergeInto(clone(S), clone(inc));
        if (preview.added + preview.updated + preview.conflicts > 0) {
          if (!(await makeUndoPoint("Synchronisierung"))) throw new Error("Rückgängig-Punkt nicht möglich – nichts verändert");
          abgeloest();
          const r = mergeInto(S, inc);
          rep.pulled += r.added + r.updated;
          rep.conflicts += r.conflicts;
          if (inc.aitest.length) {
            const l = (await aiLoad()) || [];
            for (const x of inc.aitest) if (!l.some((y) => y.id === x.id)) l.push(x);
            await aiSave(l);
          }
          await save();
        }
      }
      const data = syncData();
      const devices = { ...((remotePayload && remotePayload.devices) || {}) };
      const mine = devices[S.dev];
      // Gerätevermerk „gz“ muss stimmen (sonst schreibt das andere Gerät nie komprimiert)
      const same = remote && remotePayload && JSON.stringify(canon(data)) === JSON.stringify(canon(remotePayload.data)) && mine && Date.now() - mine.at < 864e5 && !!mine.gz === canGzip();
      if (same) {
        // Inhalt identisch: nichts schreiben (kein Hin und Her zwischen den Geräten)
        Object.assign(cfg, { last: Date.now(), version: remote.version, devices });
        await saveCfg(cfg);
        SYNC.last = cfg.last;
        SYNC.error = SYNC.errorKind = null;
        SYNC.size = remote.blob.length;
        SYNC.zip = /^\{"v":3/.test(remote.blob);
        Object.assign(cfg, { size: SYNC.size, zip: SYNC.zip, unsynced: chatUnsynced(data) });
        syncHistAdd(cfg, SYNC.size);
        await saveCfg(cfg);
        if (typeof reparaturErfolg === "function") reparaturErfolg("sync.haenger");
        return { ok: true, ...rep, version: remote.version };
      }
      devices[S.dev] = { name: devName(), at: Date.now(), app: APP_VERSION, gz: canGzip() };
      // Größe vor dem Hochladen prüfen: nie mehr als die Speichergrenze senden; bei Bedarf automatisch verkleinern
      const zip = zipAllowed(devices);
      const aitest = (await aiLoad()) || [];
      let blob = null,
        level = 0;
      for (; level < SYNC_CHAT_BUDGET.length; level++) {
        blob = await seal(K, { format: SYNC_FORMAT, schema: SCHEMA, app: APP_VERSION, device: S.dev, at: Date.now(), devices, data: level ? syncData(level) : data, aitest }, zip);
        if (blob.length <= SYNC_LIMIT) break;
      }
      if (blob.length > SYNC_LIMIT)
        throw Object.assign(new Error("Datenmenge zu groß für die Synchronisierung (" + Math.round(blob.length / 1024) + " KB, höchstens " + Math.round(SYNC_LIMIT / 1024) + " KB) – nichts hochgeladen, alle Daten bleiben auf diesem Gerät"), { kind: "groesse" });
      if (level) logEvent("warn", "sync.reduziert", "Stufe " + level + ": ältere Chat-Nachrichten nur auf dem Gerät (" + Math.round(blob.length / 1024) + " KB)");
      abgeloest();
      const res = await T.put(K, blob, remote ? remote.version : 0);
      if (res.conflict) continue; // anderes Gerät hat zwischendurch geschrieben → erneut holen und zusammenführen
      rep.pushed = true;
      Object.assign(cfg, { last: Date.now(), version: res.version, devices });
      await saveCfg(cfg);
      SYNC.last = cfg.last;
      SYNC.error = SYNC.errorKind = null;
      SYNC.size = blob.length;
      SYNC.zip = zip;
      SYNC.reduced = level;
      Object.assign(cfg, { size: blob.length, zip, reduced: level, unsynced: chatUnsynced(level ? syncData(level) : data) });
      syncHistAdd(cfg, blob.length);
      await saveCfg(cfg);
      if (typeof reparaturErfolg === "function") reparaturErfolg("sync.haenger");
      logEvent("info", "sync.ok", `übernommen ${rep.pulled}, Konflikte ${rep.conflicts}, Version ${res.version}, ${Math.round(blob.length / 1024)} KB`);
      return { ok: true, ...rep, version: res.version };
    }
    throw new Error("Zu viele gleichzeitige Änderungen – später erneut versuchen");
  } catch (e) {
    if (SYNC.runId !== runId) return { ok: false, error: "Zurückgesetzt (hing)", ...rep }; // als hängend abgelöst: Zustand gehört dem neueren Durchgang
    SYNC.error = e.message;
    // Art des Fehlers: Netz/Server (vorübergehend), eigener Hinweis (Error mit Text) oder Programmfehler (RangeError u. a.)
    // 413 = Server lehnt die Größe ab (auch ältere Geräte/Server) – wie „zu groß“ behandeln
    SYNC.errorKind = e.kind === "kompat" ? "kompat" : e.kind === "groesse" || e.status === 413 ? "groesse" : e.status || e.net ? "netz" : e.name && e.name !== "Error" ? "intern" : "hinweis";
    if (e.status === 413) SYNC.error = "Server lehnt die Datenmenge ab (zu groß) – nichts hochgeladen, alle Daten bleiben auf diesem Gerät";
    logEvent("error", SYNC.errorKind === "intern" ? "sync.intern" : SYNC.errorKind === "groesse" ? "sync.groesse" : "sync.fail", (SYNC.errorKind === "intern" ? e.name + ": " : "") + SYNC.error);
    return { ok: false, error: SYNC.error, ...rep };
  } finally {
    doneRun();
    // Wurde dieser Durchgang als hängend zurückgesetzt, gehört der Zustand einem neueren Durchgang – nicht anfassen
    if (SYNC.runId !== runId) return { ok: false, error: "Zurückgesetzt (hing)", ...rep };
    SYNC.busy = false;
    SYNC.startedAt = 0;
    if (SYNC.error) SYNC.errorAt = Date.now();
    await loadSyncState().catch(() => {});
    // während der Synchronisierung gespeicherte Änderungen gleich nachreichen
    if (SYNC.again) (SYNC.again = false), syncSoon(1000);
  }
}
/* Automatisch: beim Start und kurz nach Änderungen (nur wenn eingerichtet und online) */
let syncTimer = null;
function syncSoon(ms = 4000) {
  if (!syncUrl()) return;
  // nach dem laufenden Durchgang erneut – außer er hängt (dann setzt syncOnce ihn zurück, Selbstreparatur ab 2.26)
  if (SYNC.busy && !(SYNC.startedAt && Date.now() - SYNC.startedAt > SYNC_HANG_MS)) return void (SYNC.again = true);

  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    const c = navigator.onLine !== false && (await syncCfg());
    if (c && !c.revoked) {
      const r = await act("sync.run", "auto", () => syncOnce());
      if (r.ok && (r.pulled || r.conflicts)) render();
    }
  }, ms);
}

/* ---------- Oberfläche (Bereich „Mehr“) ---------- */
let pairTimer = null;
const stopPairPoll = () => (clearInterval(pairTimer), (pairTimer = null));
function recoveryHtml(R) {
  return `<div class="card rec warn" id="syRec"><b>Dein Wiederherstellungsschlüssel</b><p>Nur damit kommst du an deine Daten, wenn alle Geräte verloren sind. Er wird <b>nur jetzt</b> angezeigt. Bewahre ihn offline auf (z. B. ausgedruckt oder im Passwort-Manager), nicht in einer unverschlüsselten Notiz.</p><textarea readonly id="syRecKey" rows="2" style="font-family:ui-monospace,monospace;font-size:17px;min-height:0;resize:none">${esc(R)}</textarea><div class="row"><button class="s" data-a="syRecCopy">Kopieren</button><button class="s p" data-a="syRecDone">Ich habe ihn sicher aufbewahrt</button></div></div>`;
}
async function syncSheet(extra = "") {
  stopPairPoll();
  const cfg = await syncCfg();
  if (!syncUrl()) {
    sheet(`<h1>Synchronisierung</h1><div class="card rec warn">Noch nicht freigegeben. Für die Synchronisierung zwischen iPhone und iPad wird ein kostenloser Speicher benötigt (Empfehlung: Cloudflare, siehe Projektübersicht). Die Einrichtung erfolgt erst nach deiner Entscheidung.</div><p class="mut">Bis dahin sichert die App täglich automatisch auf jedem Gerät.</p><button data-a="close">Schließen</button>`);
    return;
  }
  const devs = cfg ? Object.entries(cfg.devices || {}) : [];
  sheet(`<h1>Synchronisierung</h1><p class="mut">Ende-zu-Ende verschlüsselt mit einem zufälligen 256-Bit-Schlüssel, der nur auf deinen Geräten liegt. Der Server sieht nur verschlüsselte Daten.</p>${extra}
${
  cfg
    ? `<div class="card"><div>Status: <b>${cfg.revoked ? "gesperrt – neu koppeln" : SYNC.error ? "Fehler" : "gekoppelt"}</b></div><div class="mut">Letzte Synchronisierung: ${cfg.last ? new Date(cfg.last).toLocaleString("de-DE") : "noch keine"}${SYNC.error ? " · " + esc(SYNC.error) : ""}</div>${devs.length ? `<div class="mut" style="margin-top:4px">Geräte: ${devs.map(([id, d]) => `${esc(d.name)}${id === S.dev ? " (dieses)" : ""} · ${new Date(d.at).toLocaleDateString("de-DE")}`).join(" · ")}</div>` : ""}<div class="mut">Wiederherstellungsschlüssel: ${cfg.recoveryAt ? "erstellt am " + new Date(cfg.recoveryAt).toLocaleDateString("de-DE") : "fehlt"}</div>${cfg.size ? `<div class="mut" id="sySize">Datenmenge: ${Math.round(cfg.size / 1024)} KB von höchstens ${Math.round(SYNC_LIMIT / 1024)} KB (${Math.round((cfg.size / SYNC_LIMIT) * 100)} %)${cfg.zip ? ", komprimiert" : ""}</div>` : ""}${cfg.unsynced && cfg.unsynced.n ? `<div class="mut" id="syChatRest"><b>${cfg.unsynced.n} ältere Chat-Nachricht${cfg.unsynced.n === 1 ? "" : "en"} nur auf diesem Gerät</b> – bleiben hier gespeichert, werden nicht übertragen.</div>` : ""}</div>
<div class="row"><button class="p" data-a="syNow">Jetzt synchronisieren</button><button data-a="syAdd">Weiteres Gerät koppeln</button></div>
<div id="syPair"></div>
${devs.length < 2 && !cfg.revoked ? `<div class="card rec warn" id="syMergeCard"><b>Nur dieses Gerät ist verbunden</b><p>Hat dein anderes Gerät eine <b>eigene</b> Synchronisierung eingerichtet? Dann hier zusammenführen – es geht nichts verloren, beide Datenstände werden vereint:</p><ol style="margin:4px 0 8px 18px;padding:0"><li>Auf dem <b>anderen</b> Gerät: „Mehr › Synchronisierung › Weiteres Gerät koppeln“.</li><li>Den Code hier eingeben und „Zusammenführen“ tippen.</li><li>Prüfzahl vergleichen und auf dem anderen Gerät bestätigen.</li></ol><input id="syMergeIn" placeholder="XXXX-XXXX" autocapitalize="characters" autocomplete="off"><button data-a="syMerge">Zusammenführen</button></div>` : ""}
<h2>Sicherheit</h2><div class="row"><button data-a="syRecNew">Neuen Wiederherstellungsschlüssel</button><button data-a="syRotate">Gerät verloren: Schlüssel erneuern</button><button data-a="syOff">Kopplung auf diesem Gerät entfernen</button></div><p class="mut" style="font-size:12px">„Schlüssel erneuern“ sperrt den bisherigen Tresor. Ein verlorenes Gerät erhält danach keine neuen Daten mehr; deine anderen Geräte koppelst du einmal neu.</p><button data-a="close">Schließen</button>`
    : `<div class="card"><b>Erstes Gerät</b><p class="mut">Legt einen neuen, verschlüsselten Tresor an und zeigt einmalig deinen Wiederherstellungsschlüssel.</p><button class="p" data-a="syNew">Synchronisierung einrichten</button></div>
<div class="card"><b>Weiteres Gerät</b><p class="mut">Auf dem bereits gekoppelten Gerät „Weiteres Gerät koppeln“ tippen und den 8-stelligen Code hier eingeben. Danach vergleichst du eine Prüfzahl auf beiden Geräten.</p><input id="syIn" placeholder="XXXX-XXXX" autocapitalize="characters" autocomplete="off"><button data-a="syJoin">Verbinden</button><div id="syPair"></div></div>
<div class="card"><b>Alle Geräte verloren?</b><label>Wiederherstellungsschlüssel</label><input id="syRecIn" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off"><button data-a="syRecover">Wiederherstellen</button></div><button data-a="close">Schließen</button>`
}`);
}
const syncMsg = (s) => (s.ok ? "Synchronisiert" + (s.pulled ? ` · ${pl(s.pulled, "Eintrag", "Einträge")} übernommen` : "") + (s.conflicts ? ` · ${pl(s.conflicts, "Konflikt", "Konflikte")}` : "") : s.error);
function pairBox(h) {
  const b = $("#syPair");
  if (b) b.innerHTML = h;
}
async function syncAction(a) {
  if (a === "sync") return syncSheet();
  if (a === "syNew") {
    const r = await act("sync.pair", "gruender", () => syncCreate());
    toast(r.ok ? "Synchronisierung eingerichtet" : r.error);
    render();
    return syncSheet(r.ok && r.recovery ? recoveryHtml(r.recovery) : "");
  }
  if (a === "syRecCopy") {
    try {
      await navigator.clipboard.writeText(val("syRecKey"));
      return toast("Kopiert – bitte sicher ablegen und danach die Zwischenablage leeren");
    } catch (e) {
      $("#syRecKey").select();
      return toast("Markiert. Bitte manuell kopieren.");
    }
  }
  if (a === "syRecDone") return ($("#syRec") && $("#syRec").remove(), toast("Gut aufbewahren!"));
  if (a === "syRecNew") {
    const R = await writeRecovery().catch((e) => (toast(e.message), null));
    if (R) syncSheet(recoveryHtml(R));
    return;
  }
  if (a === "syRecover") {
    const r = await act("sync.pair", "gruender", () => syncRecover(val("syRecIn")));
    toast(syncMsg(r));
    render();
    return syncSheet();
  }
  if (a === "syAdd") {
    const r = await pairStart();
    if (!r.ok) return toast(r.error);
    pairBox(`<div class="card"><b>Code für das neue Gerät</b><div style="font-size:30px;font-weight:800;letter-spacing:3px;margin:6px 0" id="syCodeOut">${esc(r.code)}</div><div class="mut">10 Minuten gültig, nur einmal verwendbar. Warte auf das neue Gerät …</div><button class="s" data-a="syPairCancel">Abbrechen</button></div>`);
    pairTimer = setInterval(async () => {
      // Fenster geschlossen → Kopplung abbrechen, nicht weiter beim Server nachfragen
      if ($("#sheet").hidden || !$("#syPair")) return stopPairPoll(), pairCancel();
      const s = await pairCheckA();
      if (s.state === "confirm") {
        stopPairPoll();
        pairBox(`<div class="card rec warn"><b>Prüfzahl vergleichen</b><div style="font-size:30px;font-weight:800;margin:6px 0" id="sySas">${esc(s.sas)}</div><p>Steht auf dem neuen Gerät <b>genau dieselbe Zahl</b>? Nur dann bestätigen. Bei einer anderen Zahl: abbrechen.</p><div class="row"><button class="p" data-a="syPairOk">Zahl stimmt – verbinden</button><button data-a="syPairCancel">Abbrechen</button></div></div>`);
      } else if (s.state === "expired") {
        stopPairPoll();
        pairBox('<div class="card rec warn">Code abgelaufen oder abgebrochen. Bitte neu starten.</div>');
      }
    }, 2000);
    return;
  }
  if (a === "syPairOk") {
    const r = await act("sync.pair", "gruender", () => pairApprove());
    toast(r.ok ? "Gerät gekoppelt" : r.error);
    if (r.ok) [15000, 45000].forEach((ms) => setTimeout(() => syncOnce().then((x) => x.ok && (x.pulled || x.conflicts) && render()), ms)); // Daten des anderen Geräts abholen
    return syncSheet();
  }
  if (a === "syPairCancel") {
    stopPairPoll();
    await pairCancel();
    return syncSheet();
  }
  if (a === "syJoin" || a === "syMerge") {
    const r = await pairJoin(val(a === "syMerge" ? "syMergeIn" : "syIn"));
    if (!r.ok) return toast(r.error);
    pairBox(`<div class="card rec warn"><b>Prüfzahl</b><div style="font-size:30px;font-weight:800;margin:6px 0" id="sySas">${esc(r.sas)}</div><div class="mut">Vergleiche sie mit der Zahl auf dem anderen Gerät und bestätige dort. Warte auf Bestätigung …</div></div>`);
    pairTimer = setInterval(async () => {
      if ($("#sheet").hidden || !$("#syPair")) return stopPairPoll(), (PAIR = null);
      const s = await pairCheckB();
      if (s.state === "waiting") return;
      stopPairPoll();
      if (s.state === "done") {
        toast(s.merged ? `Zusammengeführt: ${pl(s.pulled, "Eintrag", "Einträge")} übernommen` + (s.conflicts ? `, ${pl(s.conflicts, "Konflikt", "Konflikte")} zur Prüfung` : "") : syncMsg(s));
        render();
        syncSheet(s.merged ? `<div class="card" id="syMerged"><b>Beide Geräte nutzen jetzt denselben Datenspeicher.</b> Das andere Gerät übernimmt die vereinten Daten beim nächsten Öffnen automatisch. Der bisherige zweite Speicher wurde gesperrt.</div>` + (s.recovery ? recoveryHtml(s.recovery) + '<p class="mut">Dieser neue Wiederherstellungsschlüssel ersetzt <b>beide</b> bisherigen.</p>' : "") : "");
      } else pairBox(`<div class="card rec bad">${esc(s.error || "Kopplung abgebrochen oder abgelaufen")}</div>`);
    }, 2000);
    return;
  }
  if (a === "syNow") {
    const s = await syncOnce();
    toast(syncMsg(s));
    render();
    return syncSheet();
  }
  if (a === "syRotate") {
    if (window._srot !== 1) {
      window._srot = 1;
      return toast("Nochmal tippen: Neuer Schlüssel, alter Tresor wird gesperrt, andere Geräte neu koppeln");
    }
    window._srot = 0;
    const r = await act("sync.rotate", "gruender", () => syncRotate());
    toast(r.ok ? "Schlüssel erneuert – andere Geräte bitte neu koppeln" : r.error);
    return syncSheet(r.ok && r.recovery ? recoveryHtml(r.recovery) : "");
  }
  if (a === "syOff") {
    if (window._so !== 1) {
      window._so = 1;
      return toast("Nochmal tippen: Kopplung auf diesem Gerät entfernen (Daten bleiben erhalten)");
    }
    window._so = 0;
    await syncRemove();
    toast("Kopplung entfernt");
    return syncSheet();
  }
}
