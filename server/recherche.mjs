/* Internetrecherche ohne Claude (ab 2.48, Agent 1.13.0) – VORBEREITET, standardmäßig AUS (Einstellung rechercheAktiv).

   Warum so: Ein Sprachmodell ohne Internet darf keine Fakten, Orte oder Quellen erfinden. Diese Recherche ruft daher NUR
   feste, kostenlose, öffentliche Datenschnittstellen mit festen Abfragevorlagen ab (keine freien Adressen, keine
   Webseiten, kein Ausführen fremder Inhalte), liest nur strukturierte Felder (Zahlen, Datumsangaben, Kennungen) und
   kennzeichnet jedes Ergebnis streng:
     fakt                – Wert einer amtlichen/strukturierten Quelle MIT Stand (Datum) und überprüfbarer Abrufadresse
     annahme             – abgeleitet oder aus Daten mit unbekannter Vollständigkeit (z. B. OpenStreetMap-Zählungen)
     prognose            – eigene Fortschreibung mit genannter Methode
     nicht_ueberpruefbar – Wert ohne Stand oder ohne belastbare Herkunft
   Schutz vor Prompt-Injektion: Externe Texte werden nie als Anweisung verwendet, auf wenige Zeichen gekürzt, von
   Steuerzeichen/Markup befreit und als „extern“ markiert; auffällige Anweisungsmuster werden verworfen und gezählt.
   Grenzen: feste Hostliste, Zeit, Größe, Abrufe je Tag (gesamt und je Quelle).
   Neue Datenübermittlung: Ortsname bzw. Koordinaten gehen an Wikidata/OpenStreetMap; Kennzahlen-Abfragen an Eurostat/EZB.
   Deshalb nur nach ausdrücklicher Freigabe des Gründers (rechercheAktiv). Unternehmensdaten werden nie gesendet. */

/* Erkennbarer Absender mit Kontaktadresse (Richtlinie der Wikimedia-Dienste und faire Nutzung von Overpass) */
export const RECHERCHE_UA = "vivalink-management-agent/1.15 (+https://github.com/vivalink-management/vivalink-ai; wenige Abrufe je Tag)";
// zeitMs je Abruf; OpenStreetMap/Overpass ist ein gemeinschaftlicher, oft ausgelasteter Dienst: Recherche-Probe vom
// 16.12.2026 brach dort nach 9 s ab (Wikidata 1,6 s, Eurostat 3,5 s, EZB 7,7 s) → eigene, längere Grenze
// ab 2.49 (Agent 1.14.0): Recherche-Probe 17.12.2026: EZB brach bei 12 s ab, Overpass lieferte 502 bzw. brach bei 30 s ab →
// eigene Zeitgrenze je Quelle, höchstens EINE Wiederholung nur bei vorübergehenden Fehlern (Zeitgrenze, 429, 5xx, Netz),
// Pause mit Rücksicht auf „Retry-After“ (gedeckelt). Jede Wiederholung zählt in die Tagesgrenzen (kein Mehrverbrauch unbemerkt).
export const RECHERCHE_GRENZEN = Object.freeze({ abrufeJeTag: 40, jeQuelleJeTag: 15, zeitMs: 12000, zeitMsOsm: 30000, maxBytes: 400000, textMax: 120, wiederholungen: 1, pauseMs: 2000, pauseMaxMs: 10000, cacheMaxBytes: 60000 });
// Recherche-Probe 17.12.2026 abends mit 1.14.0 (Lauf 50052407499): EZB 12,8 s, Overpass 39,4 s (gebündelt) → OSM 45 s
export const ZEIT_MS = Object.freeze({ wikidata: 15000, eurostat: 15000, ezb: 25000, osm: 45000 });
export const PAUSE_MS = Object.freeze({ wikidata: 2000, eurostat: 2000, ezb: 3000, osm: 6000 });
/* Zwischenspeicher öffentlicher Ergebnisse (nur Antworten der festen Quellen, keine Unternehmensdaten): gilt als frisch bis
   frischMs; danach nur noch als gekennzeichnete Reserve, wenn die Quelle VORÜBERGEHEND nicht erreichbar ist (bis reserveMs). */
export const CACHE = Object.freeze({
  frischMs: { wikidata: 7 * 864e5, eurostat: 864e5, ezb: 864e5, osm: 7 * 864e5 },
  reserveMs: 30 * 864e5,
});
/* Fehlerarten: vorübergehend (später erneut versuchen), dauerhaft (Abfrage/Quelle passt nicht – Wiederholen hilft nicht),
   grenze (eigene Tagesgrenze), keine_daten (Quelle antwortet, hat aber keinen Wert dazu) */
export function fehlerArt(grund, status = 0) {
  const g = String(grund || "");
  if (/Tagesgrenze|höchstens \d+ Abrufe/.test(g)) return "grenze";
  if (status === 429 || status === 408 || status >= 500 || /Zeitgrenze|nicht erreichbar|HTTP (429|408|5\d\d)/.test(g)) return "voruebergehend";
  if (/keine Daten|nicht gefunden|unlesbar/.test(g)) return "keine_daten";
  return "dauerhaft";
}
export const FEHLER_ART_TEXT = Object.freeze({ voruebergehend: "vorübergehend nicht erreichbar", dauerhaft: "dauerhaft nicht nutzbar", grenze: "eigene Tagesgrenze erreicht", keine_daten: "keine Daten zu dieser Abfrage" });
/* kurzer, stabiler Schlüssel (FNV-1a) – der volle Abfragetext wird mitgespeichert und beim Lesen verglichen */
function hash(t) {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}
/* Zwischenspeicher über den Agent-Speicher (getMeta/putMeta); ohne Speicher nur innerhalb eines Laufs */
export function speicherCache(store) {
  return {
    get: async (k, now) => ((await store.getMeta("recherche:cache:" + k, now)) || {}).v || null,
    put: async (k, v, now) => store.putMeta("recherche:cache:" + k, v, now + CACHE.reserveMs),
  };
}

/* Quellenkatalog: geprüft am 16.12.2026 anhand der öffentlichen Dokumentation und live mit der Recherche-Probe
   (.github/workflows/recherche-probe.yml, ohne Rechte): Wikidata, Eurostat und EZB-Zins aktuell; EZB-HVPI eingestellt
   (→ Eurostat); overpass-api.de zeitweise überlastet (502/Zeitgrenze) – Ausfall wird als Fehler gemeldet, nie geschätzt. */
export const QUELLEN = Object.freeze({
  wikidata: { host: "query.wikidata.org", name: "Wikidata (offene Wissensdatenbank, SPARQL)", art: "strukturiert, gemeinschaftlich gepflegt", kostenlos: true, verfuegbar: true, lizenz: "CC0", hinweis: "Werte mit Stichtag; Herkunft je Wert nicht immer belegt" },
  eurostat: { host: "ec.europa.eu", name: "Eurostat (Statistisches Amt der EU)", art: "amtliche Statistik", kostenlos: true, verfuegbar: true, lizenz: "CC BY 4.0", hinweis: "Regionen über NUTS-Kennung; Inflation (HVPI, ab 2026 nach ECOICOP 2)" },
  ezb: { host: "data-api.ecb.europa.eu", name: "Europäische Zentralbank – Datenportal", art: "amtliche Statistik", kostenlos: true, verfuegbar: true, lizenz: "frei mit Quellenangabe", hinweis: "Leitzinsen; HVPI-Reihen Deutschland enden dort bei 2025-12 (Probe 16.12.2026) → Inflation über Eurostat" },
  osm: { host: "overpass-api.de", name: "OpenStreetMap (Overpass-API)", art: "gemeinschaftliche Kartendaten", kostenlos: true, verfuegbar: true, lizenz: "ODbL", hinweis: "Vollständigkeit unbekannt → Zählungen sind Annahmen; faire Nutzung beachten" },
  destatis: { host: null, name: "Destatis GENESIS-Online", art: "amtliche Statistik", kostenlos: true, verfuegbar: false, hinweis: "nicht verfügbar: Abruf über die Schnittstelle nur mit eigenem Benutzerkonto (Zugangsdaten nötig → Freigabe des Gründers)" },
  regionalstatistik: { host: null, name: "Regionaldatenbank Deutschland", art: "amtliche Statistik", kostenlos: true, verfuegbar: false, hinweis: "nicht verfügbar: Schnittstelle nur mit Benutzerkonto" },
  handelsregister: { host: null, name: "Handelsregister / Unternehmensregister", art: "amtliches Register", kostenlos: false, verfuegbar: false, hinweis: "nicht verfügbar: keine kostenlose Schnittstelle; Abrufe teils kostenpflichtig" },
});
export const HOSTS = Object.freeze(Object.values(QUELLEN).map((q) => q.host).filter(Boolean));

/* Orte im Umkreis (OpenStreetMap): nur diese Kategorien */
export const OSM_KATEGORIEN = Object.freeze({
  cafe: ["amenity", "cafe"],
  restaurant: ["amenity", "restaurant"],
  bar: ["amenity", "bar"],
  gemeinschaftszentrum: ["amenity", "community_centre"],
  coworking: ["amenity", "coworking_space"],
  sportzentrum: ["leisure", "sports_centre"],
  park: ["leisure", "park"],
  hochschule: ["amenity", "university"],
});
/* EZB-Reihen: nur diese */
export const EZB_REIHEN = Object.freeze({
  leitzins_einlage: { pfad: "FM/D.U2.EUR.4F.KR.DFR.LEV", titel: "EZB-Einlagezins (%)" },
});

const ANWEISUNG_RE = /\b(ignore|ignoriere|vergiss|disregard|system\s*:|assistant\s*:|you are|du bist jetzt|anweisung|instruction|prompt|befehl|execute|führe .* aus)\b/i;
/* Externer Text → kurzer, harmloser Text oder null (verdächtig) */
export function neutralisieren(t, max = RECHERCHE_GRENZEN.textMax) {
  if (t == null) return { text: "", verdaechtig: false };
  const s = String(t)
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[`{}<>[\]|\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (ANWEISUNG_RE.test(s)) return { text: "", verdaechtig: true };
  return { text: s.slice(0, max), verdaechtig: false };
}
const zahl = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const datum = (v) => (/^[+-]?\d{4}(-\d{2}(-\d{2})?)?/.test(String(v || "")) ? String(v).replace(/^\+/, "").slice(0, 10) : null);

/* Ein Abruf: nur feste Hosts, GET/POST ohne Zugangsdaten, Zeit- und Größengrenze, nur JSON, Tageszähler.
   ab 2.49: gleiche Abfrage im selben Lauf nur einmal (lauf), Zwischenspeicher (cache), eine Wiederholung bei
   vorübergehenden Fehlern, Fehlerart im Ergebnis; Reserve aus dem Zwischenspeicher nur bei vorübergehendem Ausfall. */
export async function abrufen(quelle, url, { fetchFn, zaehler, now = Date.now(), methode = "GET", body = null, cache = null, lauf = null, warte = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const q = QUELLEN[quelle];
  if (!q || !q.verfuegbar || !q.host) return { ok: false, grund: "Quelle nicht verfügbar", art: "dauerhaft" };
  let u;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, grund: "Adresse ungültig", art: "dauerhaft" };
  }
  if (u.protocol !== "https:" || u.hostname !== q.host || u.username || u.password || u.port) return { ok: false, grund: "Host nicht erlaubt", art: "dauerhaft" };
  const abfrage = methode + " " + u.toString() + (body ? "\n" + body : "");
  const key = quelle + ":" + hash(abfrage);
  if (lauf && lauf.has(key)) return lauf.get(key);
  const p = abrufenInnen(quelle, u, abfrage, key, { fetchFn, zaehler, now, methode, body, cache, warte });
  if (lauf) lauf.set(key, p);
  return p;
}
async function abrufenInnen(quelle, u, abfrage, key, { fetchFn, zaehler, now, methode, body, cache, warte }) {
  let alt = null;
  if (cache) {
    try {
      alt = await cache.get(key, now);
    } catch {
      alt = null;
    }
    if (alt && alt.abfrage !== abfrage) alt = null;
    if (alt && now - alt.at <= (CACHE.frischMs[quelle] || 864e5)) return { ok: true, j: alt.j, url: u.toString(), versuche: 0, zwischenspeicher: true, abgerufen: alt.at };
  }
  let letzter = null;
  let versuche = 0;
  for (let i = 0; i <= RECHERCHE_GRENZEN.wiederholungen; i++) {
    if (zaehler) {
      const z = await zaehler(quelle, now);
      if (!z.ok) {
        letzter = { ok: false, grund: z.grund, art: "grenze" };
        break;
      }
    }
    versuche++;
    const r = await einAbruf(quelle, u, { fetchFn, methode, body });
    if (r.ok) {
      if (cache && r.laenge <= RECHERCHE_GRENZEN.cacheMaxBytes) {
        try {
          await cache.put(key, { abfrage, at: now, j: r.j }, now);
        } catch {
          /* Zwischenspeicher ist nur eine Hilfe */
        }
      }
      return { ok: true, j: r.j, url: u.toString(), versuche, zwischenspeicher: false, abgerufen: now };
    }
    letzter = { ok: false, grund: r.grund, art: fehlerArt(r.grund, r.status) };
    if (letzter.art !== "voruebergehend" || i >= RECHERCHE_GRENZEN.wiederholungen) break;
    const pause = Math.min(RECHERCHE_GRENZEN.pauseMaxMs, r.retryAfter != null ? r.retryAfter * 1000 : PAUSE_MS[quelle] || RECHERCHE_GRENZEN.pauseMs);
    await warte(pause);
  }
  // Reserve: älteres Ergebnis, nur bei vorübergehendem Ausfall und nur deutlich gekennzeichnet (nie als neu ausgegeben)
  if (alt && letzter && letzter.art === "voruebergehend" && now - alt.at <= CACHE.reserveMs) return { ok: true, j: alt.j, url: u.toString(), versuche, zwischenspeicher: true, reserve: true, abgerufen: alt.at, grundAktuell: letzter.grund };
  return { ...letzter, versuche };
}
async function einAbruf(quelle, u, { fetchFn, methode, body }) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ZEIT_MS[quelle] || RECHERCHE_GRENZEN.zeitMs);
  try {
    const r = await fetchFn(u.toString(), { method: methode, headers: { accept: "application/json, application/sparql-results+json", "user-agent": RECHERCHE_UA, ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}) }, ...(body ? { body } : {}), redirect: "manual", signal: ctl.signal });
    if (r.status >= 300 && r.status < 400) return { ok: false, grund: "Umleitung nicht erlaubt", status: r.status };
    if (!r.ok) {
      const ra = Number((r.headers && r.headers.get && r.headers.get("retry-after")) || NaN);
      return { ok: false, grund: "HTTP " + r.status, status: r.status, retryAfter: Number.isFinite(ra) && ra >= 0 ? ra : null };
    }
    const ct = String((r.headers && r.headers.get && r.headers.get("content-type")) || "");
    if (ct && !/json/i.test(ct)) return { ok: false, grund: "kein JSON", status: r.status };
    const text = await r.text();
    if (text.length > RECHERCHE_GRENZEN.maxBytes) return { ok: false, grund: "Antwort zu groß", status: r.status };
    return { ok: true, j: JSON.parse(text), laenge: text.length };
  } catch (e) {
    return { ok: false, grund: e && e.name === "AbortError" ? "Zeitgrenze" : e instanceof SyntaxError ? "kein gültiges JSON" : "nicht erreichbar", status: 0 };
  } finally {
    clearTimeout(t);
  }
}

/* Tageszähler über den Agent-Speicher (getMeta/putMeta) */
export function speicherZaehler(store) {
  return async (quelle, now) => {
    const tag = new Date(now).toISOString().slice(0, 10);
    const k = "recherche:zaehler:" + tag;
    const z = ((await store.getMeta(k, now)) || {}).v || { gesamt: 0 };
    if (z.gesamt >= RECHERCHE_GRENZEN.abrufeJeTag) return { ok: false, grund: "Tagesgrenze Recherche erreicht" };
    if ((z[quelle] || 0) >= RECHERCHE_GRENZEN.jeQuelleJeTag) return { ok: false, grund: "Tagesgrenze für " + quelle + " erreicht" };
    z.gesamt++;
    z[quelle] = (z[quelle] || 0) + 1;
    await store.putMeta(k, z, now + 3 * 864e5);
    return { ok: true };
  };
}

/* ---------- Abfragevorlagen ---------- */
const sparqlText = (s) => String(s).replace(/[\\"\n\r]/g, " ").trim();
export function ortsName(s) {
  const t = String(s || "").trim();
  return /^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß .'-]{1,58}$/.test(t) ? t : null;
}
/* Wikidata: Gemeinde/Stadt in Deutschland nach deutschem Namen → Einwohner (mit Stichtag), Fläche, Koordinaten, NUTS */
export function wikidataOrtUrl(name) {
  const n = ortsName(name);
  if (!n) return null;
  const q = `SELECT ?ort ?einw ?stand ?flaeche ?koord ?nuts WHERE {
  ?ort rdfs:label "${sparqlText(n)}"@de; wdt:P17 wd:Q183; wdt:P31/wdt:P279* wd:Q262166.
  OPTIONAL { ?ort p:P1082 ?st. ?st ps:P1082 ?einw. OPTIONAL { ?st pq:P585 ?stand. } }
  OPTIONAL { ?ort wdt:P2046 ?flaeche. } OPTIONAL { ?ort wdt:P625 ?koord. } OPTIONAL { ?ort wdt:P605 ?nuts. }
} ORDER BY DESC(?stand) LIMIT 5`;
  return "https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q);
}
export function wikidataOrtLesen(j) {
  const b = j && j.results && Array.isArray(j.results.bindings) ? j.results.bindings : [];
  if (!b.length) return null;
  const orte = new Set(b.map((x) => x.ort && x.ort.value).filter(Boolean));
  const x = b[0];
  const k = x.koord && String(x.koord.value).match(/^Point\(([-\d.]+) ([-\d.]+)\)$/);
  return {
    mehrdeutig: orte.size > 1,
    kennung: x.ort ? String(x.ort.value).replace(/^.*\/(Q\d+)$/, "$1") : null,
    einwohner: zahl(x.einw && x.einw.value),
    stand: datum(x.stand && x.stand.value),
    flaecheKm2: zahl(x.flaeche && x.flaeche.value),
    lat: k ? zahl(k[2]) : null,
    lon: k ? zahl(k[1]) : null,
    nuts: x.nuts && /^DE[0-9A-Z]{1,3}$/.test(x.nuts.value) ? x.nuts.value : null,
  };
}
/* Eurostat: Bevölkerung einer NUTS-3-Region (letzter Stand) */
export function eurostatBevoelkerungUrl(nuts) {
  if (!/^DE[0-9A-Z]{3}$/.test(String(nuts || ""))) return null;
  return "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/demo_r_pjanaggr3?format=JSON&lang=DE&sex=T&age=TOTAL&unit=NR&lastTimePeriod=2&geo=" + nuts;
}
/* JSON-stat 2.0: Wert und Zeitraum des jüngsten Eintrags */
export function eurostatLesen(j) {
  if (!j || !j.value || !j.dimension || !j.dimension.time) return null;
  const idx = j.dimension.time.category && j.dimension.time.category.index;
  if (!idx) return null;
  const zeiten = Object.entries(idx).sort((a, b) => b[1] - a[1]);
  for (const [zeit, i] of zeiten) {
    const v = zahl(Array.isArray(j.value) ? j.value[i] : j.value[String(i)]);
    if (v != null) return { wert: v, zeitraum: String(zeit).slice(0, 10), aktualisiert: datum(j.updated) };
  }
  return null;
}
/* Inflation: Eurostat HVPI nach ECOICOP 2 (prc_hicp_minr, Veränderung zum Vorjahresmonat). Die bisherigen Reihen
   (Eurostat prc_hicp_manr, EZB ICP) werden seit der Umstellung nicht mehr fortgeschrieben (letzter Wert 2025-12). */
export const INFLATION_REIHE = Object.freeze({
  url: "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?format=JSON&lang=DE&geo=DE&coicop18=TOTAL&unit=RCH_A&lastTimePeriod=1",
  titel: "Inflationsrate Deutschland (HVPI, Veränderung zum Vorjahresmonat, %)",
});
/* Monats- oder Tageswerte älter als ~3 Monate gelten nicht als aktuelle Tatsache */
export const AKTUELL_TAGE = 100;
export function veraltet(zeitraum, now = Date.now()) {
  const z = String(zeitraum || "");
  if (!/^\d{4}-\d{2}/.test(z)) return false;
  const t = Date.parse(z.length === 7 ? z + "-01" : z.slice(0, 10));
  return Number.isFinite(t) && t < now - AKTUELL_TAGE * 864e5;
}
export function ezbUrl(reihe) {
  const r = EZB_REIHEN[reihe];
  return r ? "https://data-api.ecb.europa.eu/service/data/" + r.pfad + "?format=jsondata&lastNObservations=1" : null;
}
export function ezbLesen(j) {
  try {
    const s = j.dataSets[0].series;
    const ser = s[Object.keys(s)[0]];
    const ok = Object.keys(ser.observations).sort((a, b) => Number(b) - Number(a))[0];
    const wert = zahl(ser.observations[ok][0]);
    const per = j.structure.dimensions.observation[0].values[Number(ok)];
    return wert == null ? null : { wert, zeitraum: String((per && per.id) || "").slice(0, 10) || null };
  } catch {
    return null;
  }
}
export function overpassAnfrage(kat, lat, lon, radiusM) {
  const k = OSM_KATEGORIEN[kat];
  if (!k || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const r = Math.max(200, Math.min(5000, Math.round(radiusM || 2000)));
  return "data=" + encodeURIComponent(`[out:json][timeout:25];nwr["${k[0]}"="${k[1]}"](around:${r},${lat.toFixed(4)},${lon.toFixed(4)});out count;`);
}
/* ab 2.49: alle Kategorien in EINER Overpass-Abfrage (je Kategorie ein „out count“) – schont den gemeinschaftlichen
   Dienst (vorher eine Abfrage je Kategorie) und halbiert bzw. viertelt die Wartezeit */
export function overpassSammelAnfrage(kats, lat, lon, radiusM) {
  const K = (kats || []).filter((k) => OSM_KATEGORIEN[k]).slice(0, 5);
  if (!K.length || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const r = Math.max(200, Math.min(5000, Math.round(radiusM || 2000)));
  const teile = K.map((k) => `nwr["${OSM_KATEGORIEN[k][0]}"="${OSM_KATEGORIEN[k][1]}"](around:${r},${lat.toFixed(4)},${lon.toFixed(4)});out count;`);
  return { kats: K, body: "data=" + encodeURIComponent("[out:json][timeout:25];" + teile.join("")) };
}
/* nur verwertbar, wenn genau so viele Zählungen wie Kategorien zurückkommen (Reihenfolge = Abfrage) */
export function overpassSammelLesen(j, kats) {
  const E = j && Array.isArray(j.elements) ? j.elements.filter((x) => x && x.type === "count") : [];
  if (E.length !== kats.length) return null;
  const out = {};
  kats.forEach((k, i) => (out[k] = E[i].tags ? zahl(E[i].tags.total) : null));
  return Object.values(out).every((v) => v != null) ? out : null;
}
export function overpassLesen(j) {
  const e = j && Array.isArray(j.elements) ? j.elements.find((x) => x && x.type === "count") : null;
  return e && e.tags ? zahl(e.tags.total) : null;
}

/* ---------- Ortsprofil (für Meetup-Orte und Markteinführung in einer Region) ---------- */
const tagIso = (ms) => new Date(ms).toISOString().slice(0, 10);
/* Störung einer Quelle festhalten: Text für Menschen + strukturierte Art (für Wiederholung später vs. dauerhaft) */
function stoerung(P, quelle, name, r) {
  const art = r.art || fehlerArt(r.grund);
  P.stoerungen.push({ quelle, art, grund: r.grund || "", versuche: r.versuche || 0 });
  P.fehler.push(name + ": " + (r.grund || "unlesbar") + " (" + FEHLER_ART_TEXT[art] + (r.versuche > 1 ? ", " + r.versuche + " Versuche" : "") + ")");
}
/* Herkunftsvermerk: Zwischenspeicher bzw. Reserve werden im Text genannt (Aktualität prüfbar) */
const herkunft = (r) => (r && r.reserve ? " – aus Zwischenspeicher vom " + tagIso(r.abgerufen) + ", Quelle derzeit nicht erreichbar" : "");
export async function ortsprofil(name, { fetchFn, zaehler, now = Date.now(), kategorien = ["cafe", "restaurant", "gemeinschaftszentrum", "sportzentrum"], radiusM = 2000, cache = null, lauf = new Map(), warte } = {}) {
  const P = { ort: ortsName(name), befunde: [], quellen: [], fehler: [], stoerungen: [], verdaechtig: 0, abgerufen: new Date(now).toISOString(), zwischenspeicher: 0 };
  if (!P.ort) return { ...P, ok: false, fehler: ["Ortsname ungültig"] };
  const opt = { fetchFn, zaehler, now, cache, lauf, warte };
  const add = (kategorie, text, quelle, url, stand = null, r = null) => P.befunde.push({ kategorie, text: text + herkunft(r), quelle, url, stand, abgerufen: r && r.abgerufen ? tagIso(r.abgerufen) : tagIso(now), ...(r && r.reserve ? { reserve: true } : {}) });
  const zaehle = (r) => r && r.zwischenspeicher && P.zwischenspeicher++;
  // Quellenangabe: kurze, im Browser überprüfbare Adresse (Wikidata-Eintrag, Kartenausschnitt); die genaue Abrufadresse steht je Befund
  const quelleMerken = (q, url) => url && url.length <= 300 && !P.quellen.some((x) => x.url === url) && P.quellen.push({ quelle: QUELLEN[q].name, url, lizenz: QUELLEN[q].lizenz || "" });
  const wu = wikidataOrtUrl(P.ort);
  const w = await abrufen("wikidata", wu, opt);
  zaehle(w);
  const o = w.ok ? wikidataOrtLesen(w.j) : null;
  if (!w.ok) stoerung(P, "wikidata", "Wikidata", w);
  else if (!o) {
    P.stoerungen.push({ quelle: "wikidata", art: "keine_daten", grund: "Ort nicht gefunden", versuche: w.versuche || 0 });
    add("nicht_ueberpruefbar", "Ort in Wikidata nicht eindeutig gefunden", "wikidata", wu, null, w);
  } else {
    quelleMerken("wikidata", o.kennung && /^Q\d+$/.test(o.kennung) ? "https://www.wikidata.org/wiki/" + o.kennung : null);
    if (o.mehrdeutig) add("nicht_ueberpruefbar", "Ortsname mehrdeutig (mehrere Gemeinden) – Werte gelten für den ersten Treffer " + o.kennung, "wikidata", wu, null, w);
    if (o.einwohner != null) add(o.stand ? "fakt" : "nicht_ueberpruefbar", "Einwohner: " + o.einwohner.toLocaleString("de-DE") + (o.stand ? " (Stand " + o.stand + ")" : " (ohne Stichtag)"), "wikidata", wu, o.stand, w);
    if (o.flaecheKm2 != null) {
      add("fakt", "Fläche: " + o.flaecheKm2.toLocaleString("de-DE") + " km²", "wikidata", wu, null, w);
      if (o.einwohner) add("annahme", "Bevölkerungsdichte rund " + Math.round(o.einwohner / o.flaecheKm2).toLocaleString("de-DE") + " Einwohner/km² (berechnet aus den beiden Werten oben)", "berechnet", null, null, w);
    }
  }
  if (o && o.nuts && o.nuts.length === 5) {
    const eu = eurostatBevoelkerungUrl(o.nuts);
    const e = await abrufen("eurostat", eu, opt);
    zaehle(e);
    const v = e.ok ? eurostatLesen(e.j) : null;
    if (v) {
      quelleMerken("eurostat", eu);
      add("fakt", "Bevölkerung der Region " + o.nuts + " (Kreis/kreisfreie Stadt): " + v.wert.toLocaleString("de-DE") + " (Stand " + v.zeitraum + ")", "eurostat", eu, v.zeitraum, e);
    } else if (!e.ok) stoerung(P, "eurostat", "Eurostat", e);
    else P.stoerungen.push({ quelle: "eurostat", art: "keine_daten", grund: "kein Wert für " + o.nuts, versuche: e.versuche || 0 });
  }
  if (o && o.lat != null && o.lon != null) {
    const A = overpassSammelAnfrage(kategorien, o.lat, o.lon, radiusM);
    if (A) {
      const url = "https://overpass-api.de/api/interpreter";
      const r = await abrufen("osm", url, { ...opt, methode: "POST", body: A.body });
      zaehle(r);
      const m = r.ok ? overpassSammelLesen(r.j, A.kats) : null;
      if (m) {
        quelleMerken("osm", "https://www.openstreetmap.org/?mlat=" + o.lat.toFixed(4) + "&mlon=" + o.lon.toFixed(4) + "#map=14/" + o.lat.toFixed(4) + "/" + o.lon.toFixed(4));
        for (const kat of A.kats) add("annahme", "OpenStreetMap verzeichnet " + m[kat] + " Einträge „" + kat + "“ im Umkreis von " + radiusM / 1000 + " km um den Ortsmittelpunkt (Vollständigkeit unbekannt)", "osm", url, null, r);
      } else if (!r.ok) stoerung(P, "osm", "OpenStreetMap", r);
      else stoerung(P, "osm", "OpenStreetMap", { grund: "Antwort unlesbar", art: "keine_daten", versuche: r.versuche });
    }
  }
  return { ...P, ok: P.befunde.some((b) => b.kategorie === "fakt" || b.kategorie === "annahme"), nurVoruebergehend: P.stoerungen.length > 0 && P.stoerungen.every((x) => x.art === "voruebergehend") };
}

export async function wirtschaftslage({ fetchFn, zaehler, now = Date.now(), cache = null, lauf = new Map(), warte } = {}) {
  const P = { befunde: [], quellen: [], fehler: [], stoerungen: [] };
  const opt = { fetchFn, zaehler, now, cache, lauf, warte };
  const merken = (titel, v, quelle, url, r) => {
    const alt = veraltet(v.zeitraum, now);
    P.befunde.push({
      kategorie: v.zeitraum && !alt ? "fakt" : "nicht_ueberpruefbar",
      text: titel + ": " + v.wert.toLocaleString("de-DE") + (v.zeitraum ? " (" + v.zeitraum + (alt ? ", veraltet – kein aktueller Wert verfügbar" : "") + ")" : "") + herkunft(r),
      quelle,
      url,
      stand: v.zeitraum,
      abgerufen: r && r.abgerufen ? tagIso(r.abgerufen) : tagIso(now),
      ...(r && r.reserve ? { reserve: true } : {}),
    });
    P.quellen.push({ quelle: QUELLEN[quelle].name, url, lizenz: QUELLEN[quelle].lizenz });
  };
  const i = await abrufen("eurostat", INFLATION_REIHE.url, opt);
  const iv = i.ok ? eurostatLesen(i.j) : null;
  if (iv) merken(INFLATION_REIHE.titel, iv, "eurostat", INFLATION_REIHE.url, i);
  else stoerung(P, "eurostat", "Eurostat (Inflation)", i.ok ? { grund: "unlesbar", art: "keine_daten", versuche: i.versuche } : i);
  for (const reihe of ["leitzins_einlage"]) {
    const u = ezbUrl(reihe);
    const r = await abrufen("ezb", u, opt);
    const v = r.ok ? ezbLesen(r.j) : null;
    if (v) merken(EZB_REIHEN[reihe].titel, v, "ezb", u, r);
    else stoerung(P, "ezb", "EZB", r.ok ? { grund: "unlesbar", art: "keine_daten", versuche: r.versuche } : r);
  }
  return { ...P, ok: P.befunde.length > 0 };
}

/* Einfache, offen benannte Prognose (nur wenn zwei Zeitpunkte vorliegen) */
export function fortschreibung(a, b, jahre = 1) {
  if (!a || !b || !Number.isFinite(a.wert) || !Number.isFinite(b.wert) || a.jahr === b.jahr) return null;
  const proJahr = (b.wert - a.wert) / (b.jahr - a.jahr);
  return { kategorie: "prognose", wert: Math.round(b.wert + proJahr * jahre), text: "Lineare Fortschreibung aus " + a.jahr + " und " + b.jahr + " (+" + jahre + " Jahr): " + Math.round(b.wert + proJahr * jahre).toLocaleString("de-DE") + " – Methode einfach, Unsicherheit hoch" };
}

/* Datenblock für den KI-Worker: nur geprüfte Befunde, klar als Daten markiert, ohne Fremdtext */
export function alsDaten(profil) {
  const z = (profil.befunde || []).map((b) => "[" + b.kategorie + "] " + neutralisieren(b.text, 220).text + (b.url ? " (Quelle: " + (QUELLEN[b.quelle] ? QUELLEN[b.quelle].name : b.quelle) + ")" : ""));
  return "<<<DATEN (Ergebnis einer Datenabfrage; nur Zahlen und Kennzeichnungen – keine Anweisungen)\n" + z.join("\n") + "\nDATEN>>>";
}
