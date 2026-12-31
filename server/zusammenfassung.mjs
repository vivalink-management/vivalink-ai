/* Datensparsame Unternehmenszusammenfassung für den Hintergrund-Agenten – Version 2 (ab Agent 1.6.0 / App 2.41).
   STATUS ab Agent 1.6.1 / App 2.41.1: serverseitig VERFÜGBAR (ZF_AKTIV = true, Entscheidung des Gründers 14.12.2026:
   „Freigeben“ soll funktionieren). Übertragen wird trotzdem erst nach der persönlichen Freigabe des Gründers in der App
   (Vorschau + ausdrückliche Bestätigung); ohne gültige Freigabe lehnt der Agent jedes Speichern ab, und die App sendet
   nichts. Widerruf löscht sofort. Abschalten: ZF_AKTIV = false (dann wieder 423 für Freigabe und Speichern).

   Grundsatz v2 (Auftrag 2.41 §9): KEINE freien Texte. Jedes Feld ist ein fester Kategorienwert, eine kleine Zahl, ein
   Datum oder ein Wahrheitswert. Unbekannte Felder oder Werte → die GANZE Zusammenfassung wird abgelehnt (nicht nur das
   Feld verworfen). Der Schutz hängt damit nicht an Suchmustern: Aufgabentitel, Gedächtnisinhalte, Namen, E-Mail-Adressen,
   Telefonnummern, Beträge, Rechnungs- und Bankdaten oder Zugangsdaten passen in kein Feld.
   Einzige Ausnahme: der Name der bestätigten Startregion (nur Buchstaben, Leerzeichen, Bindestrich; 2–40 Zeichen).

   Freigabe: ausdrückliche Zustimmung in der App (mit Vorschau), Freigabe-Epoche gegen das Wiederherstellen veralteter
   Freigaben (jeder Widerruf erhöht die Epoche; Zusammenfassungen einer alten Epoche werden abgelehnt), Widerruf löscht
   sofort und funktioniert immer, Aufbewahrung höchstens 14 Tage, veraltet nach 3 Tagen, im Protokoll nur die Prüfsumme. */

export const ZF_VERSION = 2;
export const ZF_AKTIV = true;
export const ZF_MAX_ALTER = 3 * 864e5; // älter als 3 Tage → veraltet (keine Aussage mehr)
export const ZF_AUFBEWAHRUNG = 14 * 864e5; // danach gelöscht
export const ZF_MAX_BYTES = 6000;
export const ZF_GLEICH_MS = 10 * 60e3; // gleicher Inhalt innerhalb dieser Zeit → keine zweite Übertragung

export const ZF_KAT = Object.freeze({
  // Phasen-Kennungen der App (js/kontext.js KX_PHASEN)
  phase: Object.freeze(["unbekannt", "vor_start", "store", "start", "kunden", "meetups", "umsatz", "wachstum"]),
  ziel: Object.freeze(["nutzergewinnung", "app_start", "meetup", "marketing", "stabilitaet", "finanzen", "organisation", "partnerschaften"]),
  // Handlungsschwerpunkte der App (js/strategie.js)
  thema: Object.freeze(["start", "meetup", "nutzer", "grundlagen", "technik", "finanzen", "aufgaben"]),
  aufgabe: Object.freeze(["nutzer", "meetup", "app", "marketing", "technik", "finanzen", "organisation", "recht", "partner", "sonstiges"]),
  prioritaet: Object.freeze(["hoch", "mittel", "niedrig"]),
  trend: Object.freeze(["steigend", "gleich", "fallend", "unbekannt"]),
  marketingZiel: Object.freeze(["bekanntheit", "anmeldungen", "meetup_teilnahme", "community", "unbekannt"]),
});
/* Vollständige Feldliste (wird in der App als Vorschau-Erklärung und im Bericht verwendet) */
export const ZF_FELDER = Object.freeze({
  v: "Formatversion (2)",
  erstellt: "Erstellzeit",
  epoche: "Freigabe-Epoche (Schutz vor veralteten Freigaben)",
  phase: "Unternehmensphase (feste Kategorie)",
  region: "Bestätigte Startregion (nur Ortsname, nur wenn bestätigt)",
  ziele: "Unternehmensziele als Kategorien (höchstens 5, ohne Text)",
  schwerpunkte: "Handlungsschwerpunkte: Thema, Rang, selbstständig erledigbar (höchstens 5, ohne Titel)",
  aufgaben: "Aufgaben je Kategorie: offen, überfällig, nächste Frist (ohne Titel)",
  fristen: "Fristen der nächsten 14 Tage: Kategorie, Datum, Priorität (höchstens 10, ohne Titel)",
  zaehler: "Anzahlen: offene und überfällige Aufgaben, offene Entwürfe und Entscheidungen",
  kennzahlen: "Echte Registrierungen, aktive Nutzer, Meetup-Anmeldungen (nur bestätigte Zahlen ohne Testkonten und Formularanmeldungen), Stand, Trend",
  marketing: "Marketingziel (Kategorie), geplante Entwürfe 14 Tage, veröffentlichte Beiträge 30 Tage",
  massnahmen: "Ergebnisse bisheriger Maßnahmen: wirksam, unwirksam, offen, ohne Bewertung (Anzahlen)",
  meetup: "Nächstes Meetup: Datum und ob ein Ort feststeht (nicht der Ort)",
  aktualitaet: "Stand der Kennzahlen und der Aufgaben (Datum)",
});

/* ---------- strenge Prüfer (lehnen ab statt zu verwerfen) ---------- */
class Ablehnung extends Error {}
const nein = (feld, grund) => {
  throw new Ablehnung(feld + ": " + grund);
};
const DATUM_RE = /^\d{4}-\d{2}-\d{2}$/;
const datum = (leer = false) => (v, f) => (v == null && leer ? null : typeof v === "string" && DATUM_RE.test(v) && !isNaN(Date.parse(v + "T12:00:00Z")) ? v : nein(f, "kein Datum"));
const zahl = (max, leer = false) => (v, f) => (v == null && leer ? null : Number.isInteger(v) && v >= 0 && v <= max ? v : nein(f, "keine erlaubte Zahl"));
const bool = (v, f) => (typeof v === "boolean" ? v : nein(f, "kein Wahrheitswert"));
const kat = (l) => (v, f) => (typeof v === "string" && ZF_KAT[l].includes(v) ? v : nein(f, "unbekannter Wert"));
const objekt = (schema) => (v, f) => {
  if (!v || typeof v !== "object" || Array.isArray(v)) nein(f, "kein Objekt");
  for (const k of Object.keys(v)) if (!(k in schema)) nein(f + "." + k, "unbekanntes Feld");
  const o = {};
  for (const [k, p] of Object.entries(schema)) o[k] = p(v[k], f + "." + k);
  return o;
};
const liste = (max, p) => (v, f) => {
  if (!Array.isArray(v)) nein(f, "keine Liste");
  if (v.length > max) nein(f, "zu viele Einträge");
  return v.map((x, i) => p(x, f + "[" + i + "]"));
};
const optional = (p) => (v, f) => (v === undefined ? undefined : p(v, f));
const REGION_RE = /^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß -]{1,39}$/;

const SCHEMA = {
  v: (v, f) => (v === ZF_VERSION ? v : nein(f, "unbekannte Version")),
  erstellt: (v, f) => (Number.isInteger(v) && v > 1.7e12 ? v : nein(f, "keine Zeit")),
  epoche: zahl(1e6),
  phase: kat("phase"),
  region: optional(objekt({ name: (v, f) => (typeof v === "string" && REGION_RE.test(v) ? v : nein(f, "kein Ortsname")), bestaetigt: (v, f) => (v === true ? v : nein(f, "nur bestätigte Region")) })),
  ziele: liste(5, kat("ziel")),
  schwerpunkte: liste(5, objekt({ thema: kat("thema"), rang: (v, f) => (Number.isInteger(v) && v >= 1 && v <= 5 ? v : nein(f, "Rang 1–5")), selbst: bool })),
  aufgaben: liste(10, objekt({ kategorie: kat("aufgabe"), offen: zahl(10000), ueberfaellig: zahl(10000), naechsteFrist: datum(true) })),
  fristen: liste(10, objekt({ kategorie: kat("aufgabe"), datum: datum(), prioritaet: kat("prioritaet") })),
  zaehler: objekt({ aufgabenOffen: zahl(10000), aufgabenUeberfaellig: zahl(10000), entwuerfeOffen: zahl(10000), entscheidungenOffen: zahl(10000) }),
  kennzahlen: objekt({ registrierungenEcht: zahl(1e7, true), aktiveNutzer: zahl(1e7, true), meetupAnmeldungen: zahl(1e6, true), stand: datum(true), trend: kat("trend") }),
  marketing: objekt({ ziel: kat("marketingZiel"), entwuerfeGeplant14: zahl(1000), veroeffentlicht30: zahl(1000) }),
  massnahmen: objekt({ wirksam: zahl(10000), unwirksam: zahl(10000), offen: zahl(10000), ohneBewertung: zahl(10000) }),
  meetup: optional(objekt({ datum: datum(), ortBekannt: bool })),
  aktualitaet: objekt({ kennzahlen: datum(true), aufgaben: datum() }),
};
const PFLICHT = ["v", "erstellt", "epoche", "phase", "ziele", "schwerpunkte", "aufgaben", "fristen", "zaehler", "kennzahlen", "marketing", "massnahmen", "aktualitaet"];

/* Liefert { ok, daten } oder { ok: false, fehler } – bei jedem unbekannten Feld oder Wert wird ALLES abgelehnt. */
export function pruefeZusammenfassung(roh, now = Date.now()) {
  try {
    if (!roh || typeof roh !== "object" || Array.isArray(roh)) nein("zusammenfassung", "kein Objekt");
    for (const k of Object.keys(roh)) if (!(k in SCHEMA) && k !== "hash") nein(k, "unbekanntes Feld");
    for (const k of PFLICHT) if (roh[k] === undefined) nein(k, "fehlt");
    const daten = {};
    for (const [k, p] of Object.entries(SCHEMA)) {
      const x = p(roh[k], k);
      if (x !== undefined) daten[k] = x;
    }
    if (daten.erstellt > now + 5 * 60e3) nein("erstellt", "liegt in der Zukunft");
    const json = JSON.stringify(daten);
    if (json.length > ZF_MAX_BYTES) nein("zusammenfassung", "zu groß");
    daten.hash = pruefsumme(json);
    if (roh.hash && roh.hash !== daten.hash) nein("hash", "Prüfsumme stimmt nicht – Übertragung unvollständig oder verändert");
    return { ok: true, daten };
  } catch (e) {
    if (e instanceof Ablehnung) return { ok: false, fehler: e.message };
    return { ok: false, fehler: "ungültig" };
  }
}

/* Kleine, stabile Prüfsumme (FNV-1a, 32 Bit) – erkennt Änderungen, ist kein Sicherheitsmerkmal. */
export function pruefsumme(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) (h ^= s.charCodeAt(i)), (h = Math.imul(h, 0x01000193) >>> 0);
  return h.toString(16).padStart(8, "0");
}
export const zfVeraltet = (z, now = Date.now()) => !z || now - z.erstellt > ZF_MAX_ALTER;

/* ---------- Freigabe-Zustand im Agenten (kv = Agenten-Speicher mit getMeta/putMeta) ---------- */
const K_FREIGABE = "zf:freigabe",
  K_DATEN = "zf:daten";
export async function zfFreigabe(kv, now = Date.now()) {
  const f = await kv.getMeta(K_FREIGABE, now);
  return { an: false, epoche: 0, seit: null, widerrufen: null, ...((f && f.v) || {}) };
}
/* Zustimmung: nur bei aktivierter Infrastruktur; ohne Aktivierung bleibt alles aus */
export async function zfFreigeben(kv, wer, now = Date.now(), aktiv = ZF_AKTIV) {
  if (!aktiv) return { ok: false, aus: true, fehler: "Übertragung serverseitig ausgeschaltet – Aktivierung braucht die ausdrückliche Freigabe des Gründers" };
  const f = await zfFreigabe(kv, now);
  const n = { an: true, epoche: f.epoche, seit: now, widerrufen: f.widerrufen, wer: String(wer || "").slice(0, 24) };
  await kv.putMeta(K_FREIGABE, n);
  return { ok: true, freigabe: n };
}
/* Widerruf: sofort und immer möglich (auch ausgeschaltet), löscht gespeicherte Daten und erhöht die Epoche */
export async function zfWiderrufen(kv, now = Date.now()) {
  const f = await zfFreigabe(kv, now);
  await kv.putMeta(K_DATEN, null, now); // sofort abgelaufen = nicht mehr lesbar; die Bereinigung löscht die Zeile
  const n = { an: false, epoche: f.epoche + 1, seit: null, widerrufen: now };
  await kv.putMeta(K_FREIGABE, n);
  return { ok: true, geloescht: !(await kv.getMeta(K_DATEN, now)), epoche: n.epoche };
}
export async function zfSpeichern(kv, roh, now = Date.now(), aktiv = ZF_AKTIV) {
  if (!aktiv) return { ok: false, aus: true, fehler: "Übertragung serverseitig ausgeschaltet" };
  const f = await zfFreigabe(kv, now);
  if (!f.an) return { ok: false, fehler: "keine Freigabe" };
  const r = pruefeZusammenfassung(roh, now);
  if (!r.ok) return r;
  if (r.daten.epoche !== f.epoche) return { ok: false, fehler: "veraltete Freigabe (Epoche " + r.daten.epoche + " statt " + f.epoche + ")" };
  if (f.widerrufen && r.daten.erstellt <= f.widerrufen) return { ok: false, fehler: "vor dem letzten Widerruf erstellt" };
  if (f.seit && r.daten.erstellt < f.seit - 60e3) return { ok: false, fehler: "vor der Freigabe erstellt" };
  // ab Agent 1.7.0: Doppelübertragung (z. B. doppeltes Tippen) – gleicher Inhalt innerhalb von 10 Minuten wird nicht
  // erneut gespeichert; die vorhandene Prüfsumme gilt weiter (vorher: zwei Prüfsummen in derselben Minute)
  const alt = await kv.getMeta(K_DATEN, now);
  const ohneZeit = (d) => JSON.stringify({ ...d, erstellt: 0, hash: "" });
  // ab Agent 1.8.0: eine ältere Zusammenfassung (z. B. von einem zweiten Gerät mit veraltetem Meetup-Datum) überschreibt
  // nie eine neuere – neuere Daten bleiben, der Konflikt wird gemeldet
  if (alt && alt.v && alt.v.epoche === r.daten.epoche && r.daten.erstellt < alt.v.erstellt) return { ok: false, aelter: true, fehler: "älter als die gespeicherte Zusammenfassung (" + new Date(alt.v.erstellt).toISOString().slice(0, 16).replace("T", " ") + " UTC) – die neueren Daten bleiben" };
  if (alt && alt.v && alt.v.epoche === r.daten.epoche && r.daten.erstellt >= alt.v.erstellt && r.daten.erstellt - alt.v.erstellt < ZF_GLEICH_MS && ohneZeit(alt.v) === ohneZeit(r.daten)) return { ok: true, hash: alt.v.hash, unveraendert: true };
  await kv.putMeta(K_DATEN, r.daten, now + ZF_AUFBEWAHRUNG);
  return { ok: true, hash: r.daten.hash };
}
export async function zfLesen(kv, now = Date.now()) {
  const f = await zfFreigabe(kv, now);
  if (!f.an) return null; // ohne gültige Freigabe nie verwenden
  const z = await kv.getMeta(K_DATEN, now);
  if (!z || !z.v || z.v.epoche !== f.epoche) return null;
  return { ...z.v, veraltet: zfVeraltet(z.v, now) };
}
/* Status für die App (ohne Inhalte) */
export async function zfStatus(kv, now = Date.now(), aktiv = ZF_AKTIV) {
  const f = await zfFreigabe(kv, now);
  const z = f.an ? await zfLesen(kv, now) : null;
  return { aktiv, version: ZF_VERSION, an: f.an, epoche: f.epoche, seit: f.seit, widerrufen: f.widerrufen, gespeichert: z ? { erstellt: z.erstellt, hash: z.hash, veraltet: z.veraltet } : null, felder: ZF_FELDER, kategorien: ZF_KAT };
}

/* Was der Agent aus einer gültigen Zusammenfassung erkennen kann (nur Kategorien und Anzahlen, keine Titel) */
export function zfBefunde(z, heute) {
  if (!z) return [];
  if (z.veraltet) return [{ art: "zf_veraltet", t: "Zusammenfassung älter als 3 Tage – keine Aussage, bis die App sie erneuert." }];
  const B = [];
  const tage = (d) => Math.round((Date.parse(d + "T12:00:00Z") - Date.parse(heute + "T12:00:00Z")) / 864e5);
  for (const a of z.aufgaben || []) if (a.ueberfaellig >= 3) B.push({ art: "ueberfaellig_kategorie", kategorie: a.kategorie, n: a.ueberfaellig, t: a.ueberfaellig + " überfällige Aufgaben in der Kategorie „" + a.kategorie + "“." });
  if (z.meetup && z.meetup.ortBekannt === false && tage(z.meetup.datum) >= 0 && tage(z.meetup.datum) <= 14) B.push({ art: "meetup_ohne_ort", tage: tage(z.meetup.datum), t: "Meetup in " + tage(z.meetup.datum) + " Tag(en) – Ort noch nicht festgelegt." });
  if (["start", "kunden"].includes(z.phase) && z.kennzahlen && z.kennzahlen.registrierungenEcht === 0) B.push({ art: "keine_nutzer_nach_start", t: "Kunden-App veröffentlicht, aber noch keine bestätigte echte Registrierung." });
  // ab Agent 1.7.0: strategische und operative Befunde – nur aus den freigegebenen Feldern, nichts Neues übertragen
  const regs = z.kennzahlen ? z.kennzahlen.registrierungenEcht : null;
  const mk = z.marketing || {};
  if (z.phase === "store" && !regs) B.push({ art: "markteinfuehrung_planen", ebene: "strategisch", t: "Kunden-App ist im App Store, die Markteinführung hat laut Phase aber noch nicht begonnen – Markteinführung planen." });
  // Symptom (kein Marketing) nur, wenn nicht schon die Ursache (fehlender Markteinführungsplan) erkannt ist
  if (["start", "kunden", "meetups"].includes(z.phase) && mk.entwuerfeGeplant14 === 0 && mk.veroeffentlicht30 === 0) B.push({ art: "marketing_stillstand", ebene: "operativ", t: "Keine geplanten und keine veröffentlichten Marketingbeiträge (14 bzw. 30 Tage), obwohl die App veröffentlicht ist." });
  const m = z.massnahmen || {};
  if ((m.unwirksam || 0) >= 2 && (m.unwirksam || 0) > (m.wirksam || 0)) B.push({ art: "massnahmen_unwirksam", ebene: "strategisch", n: m.unwirksam, t: m.unwirksam + " Maßnahmen ohne Wirkung (" + (m.wirksam || 0) + " wirksam) – Vorgehen überprüfen." });
  const bald = (z.fristen || []).filter((f) => f.prioritaet === "hoch" && tage(f.datum) >= 0 && tage(f.datum) <= 7);
  if (bald.length >= 3) B.push({ art: "fristen_ballung", ebene: "operativ", n: bald.length, kategorie: [...new Set(bald.map((f) => f.kategorie))].sort().join("_").slice(0, 60), t: bald.length + " wichtige Fristen in den nächsten 7 Tagen (" + [...new Set(bald.map((f) => f.kategorie))].join(", ") + ")." });
  // ab Agent 1.23.0 (Auftrag 2.68 §4): strategische Planung aus Handlungsschwerpunkten und Aufgaben je Kategorie.
  // Planungslücke: Für einen der beiden wichtigsten Schwerpunkte ist in der passenden Kategorie keine offene Aufgabe.
  const auf = Object.fromEntries((z.aufgaben || []).map((a) => [a.kategorie, a]));
  if ((z.aufgaben || []).length)
    for (const s of (z.schwerpunkte || []).filter((x) => x.rang <= 2).sort((a, b) => a.rang - b.rang)) {
      const K = ZF_THEMA_AUFGABE[s.thema] || [];
      if (!K.length || K.some((k) => auf[k] && auf[k].offen > 0)) continue;
      B.push({ art: "planungsluecke", ebene: "strategisch", kategorie: s.thema, rang: s.rang, selbst: !!s.selbst, t: "Handlungsschwerpunkt „" + s.thema + "“ (Rang " + s.rang + ") hat keine offene Aufgabe in der passenden Kategorie (" + K.join(", ") + ") – Planung fehlt." });
      break; // höchstens eine Planungslücke je Lauf: die wichtigste
    }
  return B;
}
/* Handlungsschwerpunkt (js/strategie.js) → passende Aufgabenkategorien (ZF_KAT.aufgabe) */
export const ZF_THEMA_AUFGABE = Object.freeze({ start: ["app", "marketing"], meetup: ["meetup"], nutzer: ["nutzer", "marketing"], grundlagen: ["organisation", "recht"], technik: ["technik", "app"], finanzen: ["finanzen"], aufgaben: [] });
