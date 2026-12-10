/* ab 2.40 (vorbereitet, NICHT aktiv): freigegebene, datensparsame Zusammenfassung für den Hintergrund-Agenten.
   Zweck: Der Agent soll auch bei ausgeschalteten Geräten Fristen, Handlungsschwerpunkte und offene Vorarbeiten
   erkennen können – ohne allgemeinen Entschlüsselungsschlüssel und ohne Zugriff auf den verschlüsselten Tresor.

   Grundsätze (Vorgaben des Gründers, Auftrag 2.40 §7):
   - Standardmäßig AUS (ZF_AKTIV = false). Diese Datei ist in keinen Endpunkt des Agenten eingebunden und wird nicht
     bereitgestellt; eine Aktivierung braucht die ausdrückliche Freigabe des Gründers.
   - Nur eine Positivliste von Feldern wird angenommen; alles andere wird verworfen (privates Gedächtnis, Chats,
     personenbezogene Kundendaten, Zugangsdaten, Finanzbeträge können so gar nicht gespeichert werden).
   - Jede Zusammenfassung trägt Erstellzeit und Prüfsumme; der Agent erkennt veraltete Stände.
   - Widerruf löscht die gespeicherte Zusammenfassung sofort und vollständig.
   - Keine Kosten: gespeichert würde in der vorhandenen D1-Datenbank des Agenten (kostenloser Tarif). */

export const ZF_VERSION = 1;
export const ZF_AKTIV = false;
export const ZF_MAX_ALTER = 3 * 864e5; // älter als 3 Tage → veraltet
export const ZF_MAX_BYTES = 8000;

/* Positivliste: Feld → Prüfer. Texte werden gekürzt; Zahlen nur als kleine Zähler (keine Beträge). */
const txt = (n) => (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : undefined);
const datum = (v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
const zaehler = (v) => (Number.isInteger(v) && v >= 0 && v <= 10000 ? v : undefined);
const liste = (max, f) => (v) => (Array.isArray(v) ? v.slice(0, max).map(f).filter((x) => x !== undefined) : undefined);
const obj = (schema) => (v) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const o = {};
  for (const [k, f] of Object.entries(schema)) {
    const x = f(v[k]);
    if (x !== undefined && x !== "") o[k] = x;
  }
  return Object.keys(o).length ? o : undefined;
};
const SCHEMA = {
  phase: obj({ id: txt(20), name: txt(120) }),
  schwerpunkte: liste(5, obj({ titel: txt(120), thema: txt(20), selbst: (v) => (typeof v === "boolean" ? v : undefined), frist: datum })),
  fristen: liste(10, obj({ titel: txt(120), datum })),
  meetup: obj({ datum, ortBekannt: (v) => (typeof v === "boolean" ? v : undefined) }),
  zaehler: obj({ aufgabenOffen: zaehler, aufgabenUeberfaellig: zaehler, entwuerfeOffen: zaehler, entscheidungenOffen: zaehler }),
};
/* Muster, die nie in einer Zusammenfassung stehen dürfen (zweite Sicherung nach der Positivliste) */
const VERBOTEN = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, "E-Mail-Adresse"],
  [/\+?\d[\d ()/-]{7,}\d/, "Telefonnummer"],
  [/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{8,}|\bghp_[A-Za-z0-9]{20,}|\bBearer\s+[A-Za-z0-9._-]{16,}/, "Zugangsdaten"],
  [/\bDE\d{2}[ ]?\d{4}/, "Kontonummer"],
  [/\d[\d.,]*\s*(€|eur\b|euro\b)|€\s*\d/i, "Geldbetrag"],
  [/\b(passwort|kennwort|password)\b/i, "Zugangsdaten"],
];

/* Liefert { ok, daten, verworfen, fehler } – daten enthält nur zugelassene, geprüfte Felder. */
export function pruefeZusammenfassung(roh, now = Date.now()) {
  if (!roh || typeof roh !== "object") return { ok: false, fehler: "keine Zusammenfassung" };
  if (roh.v !== ZF_VERSION) return { ok: false, fehler: "unbekannte Version" };
  const erstellt = Number(roh.erstellt);
  if (!Number.isFinite(erstellt) || erstellt > now + 5 * 60e3) return { ok: false, fehler: "Erstellzeit fehlt oder liegt in der Zukunft" };
  const daten = { v: ZF_VERSION, erstellt };
  const verworfen = Object.keys(roh).filter((k) => !(k in SCHEMA) && k !== "v" && k !== "erstellt" && k !== "hash");
  for (const [k, f] of Object.entries(SCHEMA)) {
    const x = f(roh[k]);
    if (x !== undefined) daten[k] = x;
  }
  const json = JSON.stringify(daten);
  // nur freie Texte prüfen (Datumsangaben und Zeitstempel würden sonst als Telefonnummer gelten)
  const texte = [];
  const sammeln = (v, k) => (typeof v === "string" ? k !== "datum" && texte.push(v) : v && typeof v === "object" && Object.entries(v).forEach(([kk, vv]) => sammeln(vv, Array.isArray(v) ? k : kk)));
  sammeln(daten, "");
  for (const [re, art] of VERBOTEN) if (texte.some((x) => re.test(x))) return { ok: false, fehler: "enthält unzulässige Angabe (" + art + ")" };
  if (json.length > ZF_MAX_BYTES) return { ok: false, fehler: "zu groß" };
  daten.hash = pruefsumme(json);
  if (roh.hash && roh.hash !== daten.hash) return { ok: false, fehler: "Prüfsumme stimmt nicht – Übertragung unvollständig oder verändert" };
  return { ok: true, daten, verworfen };
}

/* Kleine, stabile Prüfsumme (FNV-1a, 32 Bit) – erkennt Änderungen, ist kein Sicherheitsmerkmal. */
export function pruefsumme(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) (h ^= s.charCodeAt(i)), (h = Math.imul(h, 0x01000193) >>> 0);
  return h.toString(16).padStart(8, "0");
}

export const zfVeraltet = (z, now = Date.now()) => !z || now - z.erstellt > ZF_MAX_ALTER;

/* Speicher-Schnittstelle: kv = { get(k), put(k, v), delete(k) } (D1 oder Attrappe). freigabe = { an: bool, seit }. */
export async function zfSpeichern(kv, vid, roh, freigabe, now = Date.now(), aktiv = ZF_AKTIV) {
  if (!aktiv) return { ok: false, fehler: "nicht aktiviert – Freigabe des Gründers fehlt" };
  if (!freigabe || freigabe.an !== true) return { ok: false, fehler: "keine Freigabe" };
  const r = pruefeZusammenfassung(roh, now);
  if (!r.ok) return r;
  await kv.put("zf:" + vid, JSON.stringify(r.daten));
  return { ok: true, hash: r.daten.hash, verworfen: r.verworfen };
}
export async function zfWiderrufen(kv, vid) {
  await kv.delete("zf:" + vid);
  return { ok: true, geloescht: (await kv.get("zf:" + vid)) == null };
}
export async function zfLesen(kv, vid, now = Date.now()) {
  const raw = await kv.get("zf:" + vid);
  if (!raw) return null;
  const z = JSON.parse(raw);
  return { ...z, veraltet: zfVeraltet(z, now) };
}

/* Was der Agent mit einer gültigen Zusammenfassung selbstständig vorbereiten könnte (nur Hinweise, keine Aktion). */
export function zfVorarbeit(z, heute) {
  if (!z) return [];
  if (z.veraltet) return [{ art: "veraltet", t: "Zusammenfassung ist älter als 3 Tage – App öffnen, damit sie neu erstellt wird. Bis dahin keine Aussage." }];
  const H = [];
  for (const f of z.fristen || []) {
    const tage = Math.round((Date.parse(f.datum + "T12:00:00Z") - Date.parse(heute + "T12:00:00Z")) / 864e5);
    if (tage < 0) H.push({ art: "ueberfaellig", t: "„" + f.titel + "“ ist seit " + -tage + " Tag(en) überfällig." });
    else if (tage <= 2) H.push({ art: "frist", t: "„" + f.titel + "“ ist in " + tage + " Tag(en) fällig." });
  }
  if (z.meetup && z.meetup.datum && z.meetup.ortBekannt === false) {
    const tage = Math.round((Date.parse(z.meetup.datum + "T12:00:00Z") - Date.parse(heute + "T12:00:00Z")) / 864e5);
    if (tage >= 0 && tage <= 14) H.push({ art: "meetup", t: "Meetup in " + tage + " Tag(en) – Ort noch nicht festgelegt." });
  }
  return H;
}
