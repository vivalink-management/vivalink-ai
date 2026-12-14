/* ab Agent 1.7.0: Web Push – VORBEREITET, AUSGESCHALTET.
   Aktiv nur, wenn der Gründer es ausdrücklich freigibt: Umgebungsvariable PUSH_AKTIV = "1" UND VAPID-Schlüssel
   (VAPID_PUBLIC als Variable, VAPID_PRIVATE als Worker-Secret). Ohne diese drei passiert nichts – keine Speicherung
   von Push-Adressen, kein Versand, keine neue Datenübermittlung.
   Datenschutz: Nachrichten haben KEINEN Inhalt (leere Nutzlast); der Service Worker zeigt nur einen allgemeinen Text.
   Der Push-Dienst des Geräteherstellers sieht damit nur Zeitpunkt und Gerätekennung.
   Grenzen: höchstens 3 Nachrichten pro Tag, mindestens 2 Stunden Abstand, Ruhezeit 22–7 Uhr (außer schwere Störung),
   nie bei Not-Aus. Abgelaufene Abonnements (404/410) werden gelöscht. Kostenlos (wenige ausgehende Anfragen). */
export const PUSH = Object.freeze({ maxJeTag: 3, abstandMs: 2 * 3600e3, ruheVon: 22, ruheBis: 7, maxAbos: 5, ttl: 86400 });
export const PUSH_HOSTS = Object.freeze(["web.push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com"]);
const B64U = /^[A-Za-z0-9_-]+$/;

export function pushBereit(env = {}) {
  return env.PUSH_AKTIV === "1" && typeof env.VAPID_PUBLIC === "string" && B64U.test(env.VAPID_PUBLIC) && env.VAPID_PUBLIC.length >= 86 && env.VAPID_PUBLIC.length <= 88 && typeof env.VAPID_PRIVATE === "string" && B64U.test(env.VAPID_PRIVATE) && env.VAPID_PRIVATE.length >= 42 && env.VAPID_PRIVATE.length <= 44;
}
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

/* VAPID (RFC 8292): ES256-signiertes JWT mit WebCrypto; Schlüssel aus öffentlichem (65 Byte) und privatem (32 Byte) Teil */
export async function vapidJwt(endpoint, env, now = Date.now()) {
  const pub = unb64u(env.VAPID_PUBLIC);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("VAPID_PUBLIC ungültig");
  const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), d: env.VAPID_PRIVATE, ext: true };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  // „sub“ ohne persönliche Adresse: nur die öffentliche App-Adresse
  const daten = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.PUSH_SUB || "https://vivalink-management.github.io/vivalink-ai/" });
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(daten));
  return daten + "." + b64u(sig);
}

export function endpunktPruefen(e) {
  if (typeof e !== "string" || e.length > 600) return false;
  try {
    const u = new URL(e);
    return u.protocol === "https:" && PUSH_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith("." + h)) && !u.username && !u.password && !u.port;
  } catch {
    return false;
  }
}
const sha16 = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
const abos = async (c) => ((await c.store.getMeta("push:abos", c.now)) || {}).v || [];

export async function pushStatus(c) {
  const bereit = pushBereit(c.env);
  const A = bereit ? await abos(c) : [];
  return { bereit, publicKey: bereit ? c.env.VAPID_PUBLIC : null, abonniert: A.length, heute: ((await c.store.getMeta("push:tag:" + new Date(c.now).toISOString().slice(0, 10), c.now)) || {}).v || 0, maxJeTag: PUSH.maxJeTag, hinweis: bereit ? null : "Benachrichtigungen sind vorbereitet, aber serverseitig ausgeschaltet (Freigabe des Gründers nötig)." };
}
export async function pushAbo(c, abo, wer) {
  if (!pushBereit(c.env)) return { status: 423, body: { error: "Benachrichtigungen ausgeschaltet" } };
  const e = abo && abo.endpoint;
  if (!endpunktPruefen(e)) return { status: 400, body: { error: "Push-Adresse nicht erlaubt" } };
  const id = await sha16(e);
  // nur die Adresse; keine Schlüssel nötig, weil nie Inhalte gesendet werden
  const A = (await abos(c)).filter((x) => x.id !== id);
  await c.store.putMeta("push:abos", [...A, { id, endpoint: e, at: c.now, wer: String(wer || "").slice(0, 24) }].slice(-PUSH.maxAbos));
  if (c.protokoll) await c.protokoll({ art: "einstellung", wer, was: "Benachrichtigungen für ein Gerät eingeschaltet" });
  return { status: 200, body: { ok: true, id } };
}
export async function pushAbmelden(c, endpoint, wer) {
  const A = await abos(c);
  const rest = endpoint ? A.filter((x) => x.endpoint !== endpoint) : [];
  await c.store.putMeta("push:abos", rest);
  if (c.protokoll) await c.protokoll({ art: "einstellung", wer, was: "Benachrichtigungen ausgeschaltet (" + (A.length - rest.length) + " Gerät(e))" });
  return { status: 200, body: { ok: true, entfernt: A.length - rest.length } };
}
function ruhezeit(now) {
  const h = Number(new Intl.DateTimeFormat("de-DE", { hour: "numeric", hour12: false, timeZone: "Europe/Berlin" }).format(new Date(now)));
  return h >= PUSH.ruheVon || h < PUSH.ruheBis;
}
/* Versand (inhaltsleer). anlass: nur zur Protokollierung (Kategorie, kein Inhalt) */
export async function pushSenden(c, s, anlass, { schwer = false } = {}) {
  if (!pushBereit(c.env) || (s && s.notaus) || c.env.AGENT_AUS === "1") return { ok: false, why: "aus" };
  const A = await abos(c);
  if (!A.length) return { ok: false, why: "kein Gerät" };
  if (!schwer && ruhezeit(c.now)) return { ok: false, why: "Ruhezeit" };
  const tk = "push:tag:" + new Date(c.now).toISOString().slice(0, 10);
  const n = ((await c.store.getMeta(tk, c.now)) || { v: 0 }).v;
  if (n >= PUSH.maxJeTag) return { ok: false, why: "Tagesgrenze" };
  const letzter = ((await c.store.getMeta("push:letzter", c.now)) || {}).v;
  if (letzter && c.now - letzter < PUSH.abstandMs && !schwer) return { ok: false, why: "Abstand" };
  await c.store.putMeta(tk, n + 1, c.now + 2 * 864e5);
  await c.store.putMeta("push:letzter", c.now, c.now + 2 * 864e5);
  let ok = 0;
  const bleiben = [];
  for (const a of A) {
    let st = 0;
    try {
      const r = await c.fetch(a.endpoint, { method: "POST", headers: { TTL: String(PUSH.ttl), Urgency: schwer ? "high" : "normal", Authorization: "vapid t=" + (await vapidJwt(a.endpoint, c.env, c.now)) + ", k=" + c.env.VAPID_PUBLIC, "Content-Length": "0" } });
      st = r.status;
    } catch {
      st = 0;
    }
    if (st >= 200 && st < 300) ok++;
    if (st !== 404 && st !== 410) bleiben.push(a); // abgelaufenes Abonnement entfernen
  }
  if (bleiben.length !== A.length) await c.store.putMeta("push:abos", bleiben);
  if (c.protokoll) await c.protokoll({ art: "push", was: "Benachrichtigung gesendet (ohne Inhalt)", grund: String(anlass).slice(0, 40) + ": " + ok + "/" + A.length });
  return { ok: ok > 0, gesendet: ok };
}
/* Anlässe (nach jedem Lauf): neue Entscheidungsvorlage, geprüftes Claude-Ergebnis, schwere Störung, wichtige Frist in ≤ 2 Tagen.
   Gemeldet wird jeder Anlass nur einmal (Merkliste); ohne Freigabe (pushBereit) wird nichts gelesen oder gespeichert. */
export async function pushPruefen(c, s, st) {
  if (!pushBereit(c.env)) return { ok: false, why: "aus" };
  const gem = new Set(((await c.store.getMeta("push:gemeldet", c.now)) || {}).v || []);
  const neu = [];
  let schwer = false;
  for (const i of st.items || []) {
    if (i.status !== "offen" || gem.has(i.id)) continue;
    if (/^auftrag:e:/.test(i.idem || "")) neu.push(["entscheidung", i.id]);
    else if (i.quelle === "claude") neu.push(["claude", i.id]);
    else if ((i.sev || 1) >= 3) neu.push(["stoerung", i.id]), (schwer = true);
  }
  if (st.zf && !st.zf.veraltet) {
    for (const f of st.zf.fristen || []) {
      const t = Math.round((Date.parse(f.datum + "T12:00:00Z") - Date.parse(st.heute + "T12:00:00Z")) / 864e5);
      const k = "frist:" + f.kategorie + ":" + f.datum;
      if (f.prioritaet === "hoch" && t >= 0 && t <= 2 && !gem.has(k)) neu.push(["frist", k]);
    }
  }
  if (!neu.length) return { ok: false, why: "nichts Neues" };
  const r = await pushSenden(c, s, [...new Set(neu.map((x) => x[0]))].join("+"), { schwer });
  if (r.ok) await c.store.putMeta("push:gemeldet", [...gem, ...neu.map((x) => x[1])].slice(-200), c.now + 30 * 864e5);
  return r;
}
