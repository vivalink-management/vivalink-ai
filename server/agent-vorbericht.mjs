/* ab Agent 1.16.0: Arbeit bei ausgeschalteten Geräten (Plan docs/PRUEFUNG-2.51.md §2) – Wochen-Vorbericht und Wächter.

   AUSSCHLIESSLICH aus den Feldern der freigegebenen Zusammenfassung v2 (server/zusammenfassung.mjs: phase, ziele,
   schwerpunkte, aufgaben je Kategorie, fristen (Kategorie, Datum, Priorität), zaehler, kennzahlen inkl. trend, marketing,
   massnahmen (Anzahlen), meetup (Datum, ob ein Ort feststeht), aktualitaet). Keine neuen Datenfelder, keine Titel, keine
   freien Texte, keine Beträge, kein Schlüssel, keine neuen Empfänger. Alle Texte hier sind feste Vorlagen, in die nur
   Kategorien, Zahlen und Daten eingesetzt werden. Die App ergänzt Titel lokal.

   Was entsteht
   - Wochen-Vorbericht (gespeichert im Agenten, abrufbar über die Auftragsübersicht als Feld „vorbericht“): Tempo,
     Fristen-Ballung, Trendwarnung, Stand der Maßnahmen, Marketing-Lücke, Meetup ohne Ort, Datenaktualität. Jede Aussage
     ist gekennzeichnet: „fakt“ (steht so in der Zusammenfassung), „schluss“ (Regel des Agenten), „prognose“ (Fortschreibung,
     unsicher). Höchstens einmal je Kalenderwoche neu – kein tägliches Neuschreiben ohne neue Information (keine
     Scheinaktivität; zählt nicht als erledigte Arbeit).
   - Eingangshinweise (nur Aktion „hinweis“ – Vorbereitung ohne Außenwirkung):
       Fristenwächter (Priorität „hoch“, in ≤ 2 Tagen oder überfällig) – ein Hinweis je (Kategorie, Datum), nie ein zweiter;
       Marketing-Lücke (keine geplanten Entwürfe bei Ziel Anmeldungen/Meetup-Teilnahme) – mit Optionen;
       Kennzahlen veraltet (Stand älter als 3 Tage).
     Jeder Hinweis erledigt sich selbst, sobald die Ursache nicht mehr in der Zusammenfassung steht. Bei fehlender oder
     veralteter Zusammenfassung wird nichts angelegt und nichts geschlossen (Zustand unbekannt). */
import { pruefsumme } from "./zusammenfassung.mjs";
import { messungLesen } from "./agent-messung.mjs";

export const VORBERICHT = Object.freeze({
  version: 1,
  schluessel: "vorbericht:letzter",
  aufbewahrungMs: 21 * 864e5,
  veraltetTage: 3, // wie ZF_MAX_ALTER: älter als 3 Tage → veraltet
  ballungTage: 7,
  ballungAb: 3, // ab so vielen Fristen an einem Tag bzw. „hoch“ in 7 Tagen → Ballung
  fristWaechterTage: 2,
  meetupVorlaufTage: 14,
  marketingZiele: Object.freeze(["anmeldungen", "meetup_teilnahme"]),
  hinweiseJeLauf: 6,
  merkerMs: 30 * 864e5, // so lange gilt ein gemeldeter Zustand als gemeldet (danach höchstens eine Erinnerung)
});
export const POTENZIAL_SCHLUESSEL = "vorbericht:potenziale";
export const AUSSAGE_ARTEN = Object.freeze(["fakt", "schluss", "prognose"]);
const KENNZAHL_NAME = Object.freeze({ registrierungenEcht: "echte Registrierungen", aktiveNutzer: "aktive Nutzer", meetupAnmeldungen: "Meetup-Anmeldungen" });

/* ISO-Kalenderwoche (Montag–Sonntag, UTC) eines Datums JJJJ-MM-TT → „JJJJ-Www“ */
export function kalenderwoche(heute) {
  const d = new Date(heute + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7)); // Donnerstag derselben Woche bestimmt das Jahr
  const jahr = d.getUTCFullYear();
  const w1 = new Date(Date.UTC(jahr, 0, 4, 12));
  w1.setUTCDate(w1.getUTCDate() + 3 - ((w1.getUTCDay() + 6) % 7));
  return jahr + "-W" + String(1 + Math.round((d - w1) / (7 * 864e5))).padStart(2, "0");
}
const tageBis = (datum, heute) => Math.round((Date.parse(datum + "T12:00:00Z") - Date.parse(heute + "T12:00:00Z")) / 864e5);

/* Prüfsumme nur über die inhaltlichen Felder (ohne Erstellzeit, Epoche, Prüfsumme, Ortsname) */
export function vorberichtEingabe(z) {
  const { phase, ziele, schwerpunkte, aufgaben, fristen, zaehler, kennzahlen, marketing, massnahmen, meetup, aktualitaet } = z || {};
  return pruefsumme(JSON.stringify({ phase, ziele, schwerpunkte, aufgaben, fristen, zaehler, kennzahlen, marketing, massnahmen, meetup: meetup || null, aktualitaet }));
}

/* ab Agent 1.20.0: Kern des Vorberichts – was für den Gründer inhaltlich zählt (Aussagen und Tempo-Einschätzung).
   Datum, Erstellzeit und reine Zählerstände ohne Auswirkung auf eine Aussage gehören nicht dazu. */
export function vorberichtKern(B) {
  if (!B) return "";
  // Zahlen im Aussagetext werden neutralisiert: „5 statt 4 offene Aufgaben“ ist keine wesentliche Änderung, eine neue oder
  // weggefallene Aussage, eine andere Formulierung (z. B. neues Thema) oder eine andere Tempo-Einschätzung dagegen schon.
  return pruefsumme(JSON.stringify({ a: (B.aussagen || []).map((x) => [x.art, x.thema, String(x.t || "").replace(/\d+([.,]\d+)?/g, "#")]), e: B.tempo ? B.tempo.einschaetzung : null }));
}

/* Reine Berechnung des Vorberichts (keine Speicherung). null bei fehlender oder veralteter Zusammenfassung. */
export function wochenVorbericht(z, heute, now = Date.now()) {
  if (!z || z.veraltet) return null;
  const A = [];
  const sag = (art, thema, t) => A.push({ art, thema, t });
  const fr = (z.fristen || []).map((f) => ({ ...f, tage: tageBis(f.datum, heute) }));
  const zl = z.zaehler || {};

  // Tempo: fällig in 7 Tagen gegenüber offen/überfällig
  const faellig7 = fr.filter((f) => f.tage >= 0 && f.tage <= 7).length;
  const offen = zl.aufgabenOffen || 0,
    ueberfaellig = zl.aufgabenUeberfaellig || 0;
  const einschaetzung = ueberfaellig >= 3 || (ueberfaellig >= 1 && faellig7 >= 3) ? "kritisch" : ueberfaellig >= 1 || faellig7 >= 5 ? "angespannt" : "im_plan";
  const tempo = { faellig7, offen, ueberfaellig, einschaetzung };
  sag("fakt", "tempo", faellig7 + " Frist(en) in den nächsten 7 Tagen, " + offen + " offene und " + ueberfaellig + " überfällige Aufgabe(n).");
  sag("schluss", "tempo", "Tempo: " + { kritisch: "kritisch", angespannt: "angespannt", im_plan: "im Plan" }[einschaetzung] + " (Regel: kritisch ab 3 überfälligen oder überfällige Aufgaben bei mindestens 3 Fristen in 7 Tagen; angespannt ab 1 überfälligen oder 5 Fristen in 7 Tagen).");
  if (ueberfaellig + faellig7 > 0) sag("prognose", "tempo", "Werden die Fristen der nächsten 7 Tage nicht rechtzeitig erledigt, sind in einer Woche bis zu " + (ueberfaellig + faellig7) + " Aufgabe(n) überfällig (Obergrenze aus den Fristen, keine Vorhersage).");

  // Fristen-Ballung: Tage mit mehreren Fristen, „hoch“ in 7 Tagen
  const jeTag = {};
  for (const f of fr) if (f.tage >= 0 && f.tage <= VORBERICHT.ballungTage) (jeTag[f.datum] = jeTag[f.datum] || []).push(f);
  const ballung = Object.entries(jeTag)
    .filter(([, L]) => L.length >= 2)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([datum, L]) => ({ datum, n: L.length, hoch: L.filter((f) => f.prioritaet === "hoch").length, kategorien: [...new Set(L.map((f) => f.kategorie))].sort() }));
  const hoch7 = fr.filter((f) => f.prioritaet === "hoch" && f.tage >= 0 && f.tage <= 7).length;
  for (const b of ballung) sag("fakt", "fristen", b.n + " Fristen am " + b.datum + " (" + b.kategorien.join(", ") + ")" + (b.hoch ? ", davon " + b.hoch + " mit Priorität hoch" : "") + ".");
  const geballt = hoch7 >= VORBERICHT.ballungAb || ballung.some((b) => b.n >= VORBERICHT.ballungAb);
  if (geballt) sag("schluss", "fristen", "Fristen-Ballung: " + hoch7 + " Frist(en) mit Priorität hoch in 7 Tagen" + (ballung.length ? ", höchstens " + Math.max(...ballung.map((b) => b.n)) + " an einem Tag" : "") + " – Termine entzerren oder vorziehen prüfen.");

  // Trend: die Zusammenfassung v2 enthält einen gemeinsamen Trend für alle Kennzahlen (kein Trend je Kennzahl)
  const kz = z.kennzahlen || {};
  const werte = Object.fromEntries(Object.keys(KENNZAHL_NAME).map((k) => [k, kz[k] ?? null]));
  const bekannt = Object.entries(werte).filter(([, v]) => v != null);
  const trend = { richtung: kz.trend || "unbekannt", stand: kz.stand || null, werte, warnungen: [] };
  sag("fakt", "trend", "Kennzahlen" + (trend.stand ? " (Stand " + trend.stand + ")" : "") + ": " + (bekannt.length ? bekannt.map(([k, v]) => KENNZAHL_NAME[k] + " " + v).join(", ") : "keine bestätigten Werte") + "; Trend " + trend.richtung + ".");
  if (trend.richtung === "fallend") {
    trend.warnungen = bekannt.map(([k, v]) => ({ kennzahl: k, wert: v }));
    for (const w of trend.warnungen) sag("schluss", "trend", "Trendwarnung: " + KENNZAHL_NAME[w.kennzahl] + " (" + w.wert + ") im fallenden Gesamttrend – Ursache in der App prüfen.");
    sag("prognose", "trend", "Bleibt der Trend fallend, sinken die Kennzahlen weiter; die Größe ist unbekannt (kein Verlauf auf dem Server).");
  }

  // Maßnahmen
  const m = { wirksam: 0, unwirksam: 0, offen: 0, ohneBewertung: 0, ...(z.massnahmen || {}) };
  const massnahmen = { ...m, ueberpruefen: m.unwirksam >= 2 && m.unwirksam > m.wirksam };
  sag("fakt", "massnahmen", "Maßnahmen: " + m.wirksam + " wirksam, " + m.unwirksam + " unwirksam, " + m.offen + " offen, " + m.ohneBewertung + " ohne Bewertung.");
  if (massnahmen.ueberpruefen) sag("schluss", "massnahmen", "Mehr unwirksame als wirksame Maßnahmen – Vorgehen überprüfen statt wiederholen.");
  if (m.ohneBewertung > 0) sag("schluss", "massnahmen", m.ohneBewertung + " Maßnahme(n) ohne Bewertung – Wirkung unbekannt, Bewertung in der App nachtragen.");

  // Marketing-Lücke
  const mk = z.marketing || {};
  const marketing = { ziel: mk.ziel || "unbekannt", entwuerfeGeplant14: mk.entwuerfeGeplant14 ?? null, veroeffentlicht30: mk.veroeffentlicht30 ?? null, luecke: mk.entwuerfeGeplant14 === 0 && VORBERICHT.marketingZiele.includes(mk.ziel) };
  sag("fakt", "marketing", "Marketing: Ziel " + marketing.ziel + ", " + (marketing.entwuerfeGeplant14 ?? "?") + " geplante Entwürfe (14 Tage), " + (marketing.veroeffentlicht30 ?? "?") + " veröffentlicht (30 Tage).");
  if (marketing.luecke) sag("schluss", "marketing", "Marketing-Lücke: keine geplanten Entwürfe für die nächsten 14 Tage, obwohl das Ziel " + marketing.ziel + " ist.");

  // Meetup
  let meetup = null;
  if (z.meetup) {
    const t = tageBis(z.meetup.datum, heute);
    meetup = { datum: z.meetup.datum, tage: t, ortBekannt: !!z.meetup.ortBekannt, ohneOrt: !z.meetup.ortBekannt && t >= 0 };
    if (t < 0) sag("fakt", "meetup", "Das eingetragene Meetup-Datum " + z.meetup.datum + " liegt " + tageBis(heute, z.meetup.datum) + " Tag(e) zurück.");
    else sag("fakt", "meetup", "Nächstes Meetup am " + z.meetup.datum + " (in " + t + " Tag(en)), Ort " + (meetup.ortBekannt ? "festgelegt" : "nicht festgelegt") + ".");
    if (meetup.ohneOrt && t <= VORBERICHT.meetupVorlaufTage) sag("schluss", "meetup", "Meetup in " + t + " Tag(en) ohne Ort – Ort klären oder Termin verschieben.");
  }

  // Datenaktualität (älter als 3 Tage = veraltet)
  const ak = z.aktualitaet || {};
  const alter = (d) => (d ? tageBis(heute, d) : null); // heute − Stand (nie −0)
  const aktualitaet = { kennzahlen: ak.kennzahlen || null, kennzahlenTage: alter(ak.kennzahlen), aufgaben: ak.aufgaben || null, aufgabenTage: alter(ak.aufgaben), veraltet: [] };
  if (aktualitaet.kennzahlenTage != null && aktualitaet.kennzahlenTage > VORBERICHT.veraltetTage) aktualitaet.veraltet.push("kennzahlen");
  if (aktualitaet.aufgabenTage != null && aktualitaet.aufgabenTage > VORBERICHT.veraltetTage) aktualitaet.veraltet.push("aufgaben");
  sag("fakt", "aktualitaet", "Stand der Kennzahlen: " + (aktualitaet.kennzahlen || "unbekannt") + (aktualitaet.kennzahlenTage != null ? " (vor " + aktualitaet.kennzahlenTage + " Tag(en))" : "") + "; Stand der Aufgaben: " + (aktualitaet.aufgaben || "unbekannt") + ".");
  if (aktualitaet.veraltet.length) sag("schluss", "aktualitaet", "Veraltet (älter als " + VORBERICHT.veraltetTage + " Tage): " + aktualitaet.veraltet.join(", ") + " – Aussagen dazu sind unsicher.");

  return {
    v: VORBERICHT.version,
    woche: kalenderwoche(heute),
    tag: heute,
    erstellt: now,
    eingabe: vorberichtEingabe(z),
    zfErstellt: z.erstellt || null,
    phase: z.phase,
    tempo,
    fristen: { hoch7, ballung, geballt },
    trend,
    massnahmen,
    marketing,
    meetup,
    aktualitaet,
    aussagen: A,
    hinweis: "Nur Kategorien, Zahlen und Daten aus der freigegebenen Zusammenfassung – Titel ergänzt die App lokal. fakt = steht so in der Zusammenfassung, schluss = Regel des Agenten, prognose = unsichere Fortschreibung.",
  };
}

/* ab 2.54 (Agent-Code; Bereitstellung nur nach Freigabe des Gründers): Was der Agent bei ausgeschalteten Geräten NICHT
   kann – ehrlich und fest, weil die Daten Ende-zu-Ende verschlüsselt sind und der Server keinen Schlüssel hat. Wird mit
   jedem Vorbericht ausgeliefert, damit die App nie mehr verspricht, als technisch möglich ist. */
export const GERAET_AUS_GRENZEN = Object.freeze([
  "Keine Titel, Texte oder Beträge: Aufgaben, Gedächtnis, Entwürfe und Finanzen sind verschlüsselt – der Agent sieht nur Kategorien, Zahlen und Daten der freigegebenen Zusammenfassung.",
  "Keine Gedächtnispflege: Dubletten, Widersprüche und veraltete Einträge erkennt und bereitet nur die App auf dem Gerät vor.",
  "Keine Entwurfsüberarbeitung: Instagram-Entwürfe und Vorlagen entstehen bzw. ändern sich nur in der App.",
  "Keine Wirkungsbewertung einzelner Maßnahmen: Der Agent kennt nur die Anzahlen (wirksam, unwirksam, ohne Bewertung).",
  "Keine Änderung an Fristen, Aufgaben oder Entscheidungen: Der Agent legt nur Hinweise im Eingang an; umgesetzt wird in der App.",
]);

/* ab 2.54: Eigene technische Verbesserungspotenziale des Agenten – nur aus seinen eigenen Zählern der Messung (echt; Routine
   und Simulation zählen nicht), keine Unternehmensdaten. Reine Berechnung, feste Regeln, jede Aussage mit Beleg. Leere
   Liste, wenn nichts auffällt oder die Messung fehlt – fehlende Daten sind kein Befund. */
export function agentVerbesserungen(m) {
  const V = [];
  const e = (m && m.laeuft && m.echt) || null;
  if (!e) return V;
  const v = (id, t, beleg, nutzen, aufwand) => V.push({ id, t, beleg, nutzen, aufwand });
  const ki = (e.kiAnalysenOk || 0) + (e.kiAnalysenFehl || 0);
  if (ki >= 3 && e.kiAnalysenFehl > e.kiAnalysenOk) v("ki_fehlerquote", "KI-Analysen scheitern überwiegend – verbrauchtes Kontingent ohne Ergebnis", e.kiAnalysenFehl + " von " + ki + " fehlgeschlagen" + (Object.keys(e.kiFehlerKlassen || {}).length ? " (" + Object.entries(e.kiFehlerKlassen).map(([k, n]) => k + " " + n).join(", ") + ")" : ""), 4, 2);
  for (const [grund, n] of Object.entries(e.claudeGruende || {})) if (n >= 2) v("claude_" + grund, "Fehlende eigene Fähigkeit: wiederholt an Claude übergeben (" + grund.replace(/_/g, " ") + ")", n + "× im Messzeitraum", 4, 3);
  if ((e.korrekturenFehlgeschlagen || 0) >= 2) v("korrektur_fehl", "Eigene Codekorrekturen scheitern wiederholt", e.korrekturenFehlgeschlagen + " gescheitert, " + (e.korrekturenVorbereitet || 0) + " vorbereitet", 5, 4);
  const unwirksam = (e.serverReparaturen || 0) - (e.serverReparaturenWirksam || 0);
  if (unwirksam >= 2) v("reparatur_ohne_wirkung", "Serverseitige Reparaturen ohne belegte Wirkung", unwirksam + " von " + e.serverReparaturen + " ohne Wirkung", 3, 2);
  if ((e.eingriffe || 0) >= 3) v("eingriffe", "Häufige Eingriffe des Gründers – prüfen, welche vermeidbar sind", e.eingriffe + " Eingriffe im Messzeitraum", 4, 2);
  return V;
}

/* ab Agent 1.18.0 (2.55): Stand der eigenen technischen Verbesserungspotenziale über die Wochen fortgeschrieben – je
   Kennung EIN Eintrag (gleiche Ursache = derselbe Eintrag, nie neu vorgeschlagen): erkannt (erstmals diese Woche),
   weiterhin (seit Woche …, Anzahl Wochen), nicht_mehr (in dieser Woche nicht mehr aufgetreten; 4 Wochen sichtbar). Nur
   Kennungen und Wochen, keine Unternehmensdaten. Reine Berechnung; gespeichert wird nur mit dem Vorbericht. */
export const POTENZIAL_STUFEN = Object.freeze(["erkannt", "weiterhin", "nicht_mehr"]);
export function potenzialStand(alt, V, woche) {
  const neu = {};
  const A = alt && typeof alt === "object" ? alt : {};
  for (const v of V || []) {
    const a = A[v.id];
    neu[v.id] = a && a.stufe !== "nicht_mehr" ? { stufe: "weiterhin", seit: a.seit, wochen: a.woche === woche ? a.wochen : Math.min(52, (a.wochen || 1) + 1), woche } : { stufe: "erkannt", seit: woche, wochen: 1, woche, ...(a ? { wieder: true } : {}) };
  }
  for (const [id, a] of Object.entries(A)) {
    if (neu[id] || !a) continue;
    if (a.stufe === "nicht_mehr") {
      if ((a.nichtMehrWochen || 1) < 4) neu[id] = { ...a, nichtMehrWochen: a.woche === woche ? a.nichtMehrWochen || 1 : (a.nichtMehrWochen || 1) + 1, woche };
    } else neu[id] = { stufe: "nicht_mehr", seit: a.seit, wochen: a.wochen || 1, woche, nichtMehrWochen: 1 };
  }
  return neu;
}

/* ab Agent 1.18.0 (2.55): vorbereitete Arbeitsgerüste aus der freigegebenen Zusammenfassung – nur Kategorien, Zahlen und
   Daten, feste Vorlagen, keine neuen Datenkategorien, kein Ortsname, keine Titel. Die App übernimmt sie beim nächsten
   Öffnen in ihre Arbeitsergebnisse (dort mit lokalen Angaben ergänzt, ohne Dubletten).
   - meetupVorlauf: Rückwärtsplan vom Meetup-Datum (Ort, Einladung, Ankündigung, Erinnerung, Liste, Nachbereitung)
   - marketingRaster: bei einer Marketing-Lücke (0 geplante Entwürfe in 14 Tagen, Ziel Anmeldungen bzw. Teilnahme) feste
     Termine Mo/Mi/Fr der nächsten 14 Tage (Standard der App: 3 Beiträge je Woche); Thema nur aus dem Meetup-Datum
   - pruefTermine: Vorab- und Wirkungsprüfung des Meetups, Bewertung fälliger Maßnahmen, Fristen mit Priorität hoch,
     veraltete Kennzahlen
   Status je Schritt relativ zu „heute“ (geplant, heute, vorbei); ob ein vorbeigegangener Schritt erledigt ist, weiß nur die
   App (verschlüsselte Daten) – darum „vorbei“ und nie „erledigt“, außer beim Ort (steht in der Zusammenfassung). */
export const GERUEST = Object.freeze({
  meetupSchritte: Object.freeze([
    [-14, "ort", "Ort festlegen"],
    [-10, "einladung", "Einladung vorbereiten und verschicken"],
    [-7, "ankuendigung", "Ankündigung einplanen (Instagram-Entwurf)"],
    [-2, "erinnerung", "Erinnerung an die Angemeldeten"],
    [-1, "liste", "Anmeldungen prüfen, Ablauf festlegen"],
    [1, "nachbereitung", "Teilnahme und Ergebnis eintragen, Rückblick-Entwurf"],
  ]),
  rasterWochentage: Object.freeze([1, 3, 5]), // Mo, Mi, Fr
  rasterTage: 14,
  meetupVorlaufMax: 42, // weiter entfernte Meetups: noch kein Zeitplan
});
const plusTage = (datum, n) => new Date(Date.parse(datum + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const status = (datum, heute) => (datum < heute ? "vorbei" : datum === heute ? "heute" : "geplant");
export function arbeitsgerueste(z, heute) {
  if (!z || z.veraltet || !heute) return null;
  const G = { tag: heute, meetupVorlauf: null, marketingRaster: null, pruefTermine: [], hinweis: "Vorbereitete Gerüste aus Kategorien, Zahlen und Daten der freigegebenen Zusammenfassung; Inhalte und Titel ergänzt die App auf dem Gerät. Ob ein vergangener Schritt erledigt ist, weiß nur die App." };
  const m = z.meetup;
  const mt = m && m.datum ? tageBis(m.datum, heute) : null;
  if (m && mt != null && mt >= 0 && mt <= GERUEST.meetupVorlaufMax) {
    G.meetupVorlauf = {
      datum: m.datum,
      tage: mt,
      schritte: GERUEST.meetupSchritte.map(([d, k, t]) => {
        const am = plusTage(m.datum, d);
        const st = k === "ort" && m.ortBekannt ? "erledigt" : status(am, heute);
        return { k, t, am, status: k === "ort" && !m.ortBekannt && am < heute ? "ueberfaellig" : st };
      }),
    };
  }
  const mk = z.marketing || {};
  if (mk.entwuerfeGeplant14 === 0 && VORBERICHT.marketingZiele.includes(mk.ziel)) {
    const T = [];
    for (let i = 1; i <= GERUEST.rasterTage; i++) {
      const d = plusTage(heute, i);
      if (!GERUEST.rasterWochentage.includes(new Date(d + "T12:00:00Z").getUTCDay())) continue;
      let thema = "Beitrag zum Marketingziel „" + mk.ziel + "“ (Inhalt wählst du in der App)";
      if (m && m.datum) {
        const bis = tageBis(m.datum, d);
        if (bis >= 5 && bis <= 9) thema = "Meetup-Ankündigung (Meetup am " + m.datum + ")";
        else if (bis >= 1 && bis <= 3) thema = "Erinnerung an das Meetup am " + m.datum;
        else if (bis <= -1 && bis >= -3) thema = "Rückblick auf das Meetup am " + m.datum;
      }
      T.push({ datum: d, thema });
    }
    G.marketingRaster = { ziel: mk.ziel, jeWoche: GERUEST.rasterWochentage.length, termine: T, regel: "Mo, Mi, Fr der nächsten 14 Tage (Standard der App: 3 Beiträge je Woche) – Vorschlag, keine Planung" };
  }
  const P = G.pruefTermine;
  if (m && mt != null && mt >= 0) {
    P.push({ am: mt <= 2 ? heute : plusTage(m.datum, -2), was: "Vorabprüfung Meetup am " + m.datum + ": Anmeldungen und Ort", art: "vorab" });
    P.push({ am: plusTage(m.datum, 1), was: "Wirkungsprüfung Meetup am " + m.datum + ": Teilnahme gegenüber Anmeldungen", art: "wirkung" });
  }
  const ob = (z.massnahmen || {}).ohneBewertung || 0;
  if (ob > 0) P.push({ am: heute, was: ob + " Maßnahme(n) ohne Bewertung – Ergebnis in der App eintragen", art: "bewertung" });
  const hoch = {};
  for (const f of z.fristen || []) {
    const t = tageBis(f.datum, heute);
    if (f.prioritaet === "hoch" && t >= 1 && t <= 7) hoch[f.datum + "|" + f.kategorie] = f;
  }
  for (const f of Object.values(hoch).sort((a, b) => (a.datum < b.datum ? -1 : 1))) P.push({ am: plusTage(f.datum, -1), was: "Vorabprüfung Frist „" + f.kategorie + "“ am " + f.datum + " (Priorität hoch)", art: "frist" });
  const ak = (z.aktualitaet || {}).kennzahlen;
  if (ak && tageBis(heute, ak) > VORBERICHT.veraltetTage) P.push({ am: heute, was: "Kennzahlen aktualisieren (Stand " + ak + ")", art: "aktualitaet" });
  P.sort((a, b) => (a.am < b.am ? -1 : a.am > b.am ? 1 : 0));
  return G;
}

/* Vorbericht höchstens einmal je Kalenderwoche neu speichern. Ändert sich die Eingabe innerhalb der Woche, wird das nur
   vermerkt (neuereEingabe), nicht neu geschrieben. Ohne aktuelle Zusammenfassung: nichts. */
export async function vorberichtLauf(c, st) {
  if (!st.zf || st.zf.veraltet) return { neu: false, grund: "keine aktuelle Zusammenfassung" };
  const woche = kalenderwoche(st.heute);
  const eingabe = vorberichtEingabe(st.zf);
  const alt = ((await c.store.getMeta(VORBERICHT.schluessel, c.now)) || {}).v || null;
  let B = null;
  if (alt && alt.woche === woche) {
    // ab Agent 1.20.0 (Gründer-Zustimmung 22.12.2026): innerhalb der Woche höchstens einmal je UTC-Tag neu, und nur, wenn
    // sich der INHALT des Vorberichts wesentlich ändert (Aussagen oder Tempo-Einschätzung) – geänderte Zähler allein, die
    // dieselben Aussagen ergeben, lösen nichts aus. Rein regelbasiert: kein KI-Aufruf, keine Kosten.
    const neuB = alt.eingabe !== eingabe && alt.tag !== st.heute ? wochenVorbericht(st.zf, st.heute, c.now) : null;
    if (!neuB || vorberichtKern(neuB) === vorberichtKern(alt)) {
      if (alt.eingabe !== eingabe && !alt.neuereEingabe) await c.store.putMeta(VORBERICHT.schluessel, { ...alt, neuereEingabe: true }, c.now + VORBERICHT.aufbewahrungMs);
      const grund = alt.eingabe === eingabe ? "diese Woche bereits erstellt" : alt.tag === st.heute ? "heute bereits erstellt" : "keine wesentliche Änderung";
      return { neu: false, grund, zustand: alt.woche + ":" + alt.eingabe };
    }
    B = neuB;
    B.aktualisiert = (alt.aktualisiert || 0) + 1; // wievielte Aktualisierung in dieser Woche
    B.ersterstellt = alt.ersterstellt || alt.erstellt;
  }
  B = B || wochenVorbericht(st.zf, st.heute, c.now);
  B.zustand = woche + ":" + eingabe;
  B.vorwocheGleich = !!(alt && alt.eingabe === eingabe); // gleiche Eingabe wie in der Vorwoche → keine neue Information der App
  // ab 2.54: technischer Eigenstand (eigene Zähler, keine Unternehmensdaten) und die festen Grenzen bei ausgeschalteten Geräten
  const mess = await messungLesen(c).catch(() => null);
  B.technik = { verbesserungen: agentVerbesserungen(mess), messungTag: mess && mess.laeuft ? mess.tag : null };
  // ab 1.18.0: Stand je Potenzial über die Wochen (gleiche Kennung = derselbe Eintrag) und vorbereitete Arbeitsgerüste
  const altStand = ((await c.store.getMeta(POTENZIAL_SCHLUESSEL, c.now)) || {}).v || null;
  B.technik.stand = potenzialStand(altStand, B.technik.verbesserungen, woche);
  await c.store.putMeta(POTENZIAL_SCHLUESSEL, B.technik.stand, c.now + 120 * 864e5);
  B.gerueste = arbeitsgerueste(st.zf, st.heute);
  B.grenzen = GERAET_AUS_GRENZEN;
  await c.store.putMeta(VORBERICHT.schluessel, B, c.now + VORBERICHT.aufbewahrungMs);
  if (c.protokoll) await c.protokoll({ art: "vorbericht", was: B.aktualisiert ? "Wochen-Vorbericht aktualisiert (wesentliche Änderung)" : "Wochen-Vorbericht erstellt", grund: B.zustand });
  return { neu: true, zustand: B.zustand, aussagen: B.aussagen.length, ...(B.aktualisiert ? { aktualisiert: B.aktualisiert } : {}) };
}

/* ---------- Wächter: Eingangshinweise aus der Zusammenfassung ---------- */
const optionenText = (opt) => (opt || []).map((o, i) => String.fromCharCode(65 + i) + ") " + o.name + " – " + o.vorgehen + " Aufwand " + o.aufwand + "; " + (o.kosten === "0 €" ? "0 € Kosten" : "Kosten " + o.kosten) + "; Risiko " + o.risiko + "; Wirkung: " + o.wirkung + ".").join("\n");
const QUELLE_TXT = "Grundlage: freigegebene Zusammenfassung (nur Kategorie, Datum und Zahlen – keine Titel auf dem Server). Der Agent handelt nicht nach außen; Umsetzung nur durch dich in der App.";

/* Hinweis höchstens einmal je Zustand: Merker „wache:gemeldet:<schlüssel>“ hält den gemeldeten Zustand fest. */
async function melden(c, kit, idem, zustand, it) {
  const mk = "wache:gemeldet:" + idem;
  const m = ((await c.store.getMeta(mk, c.now)) || {}).v;
  if (m && m.zustand === zustand) return { neu: false };
  const r = await kit.createItem(c, { area: "management", sev: 1, action: { type: "hinweis" }, quelle: "agent", ...it, idem });
  if (r.ok || r.dup) await c.store.putMeta(mk, { zustand, at: c.now }, c.now + VORBERICHT.merkerMs);
  return { neu: !!r.ok, verboten: !!r.verboten };
}
async function schliessen(c, kit, idem, grund, mitMerker = false) {
  if (mitMerker) await c.store.putMeta("wache:gemeldet:" + idem, null, c.now); // sofort abgelaufen: tritt die Ursache neu auf, wird wieder gemeldet
  return kit.vorgangErledigen ? kit.vorgangErledigen(c, idem, grund) : false;
}

/* optionen: OPTIONEN.marketing_luecke aus agent-auftrag.mjs (vorhandene Struktur, keine erfundenen Fakten);
   ohneMarketingHinweis: true, wenn der bestehende Befund „marketing_stillstand“ (oder seine Ursache) die Lücke abdeckt */
export async function waechterLauf(c, st, kit, { optionen = [], ohneMarketingHinweis = false } = {}) {
  const out = { fristen: 0, geschlossen: 0, marketing: 0, kennzahlen: 0 };
  if (!st.zf || st.zf.veraltet || !kit || !kit.createItem) return { ...out, aus: true }; // Zustand unbekannt: nichts anlegen, nichts schließen
  const z = st.zf,
    heute = st.heute;
  let n = 0;

  // b) Fristenwächter: Priorität hoch, in ≤ 2 Tagen oder überfällig → ein Hinweis je (Kategorie, Datum)
  const jetzt = new Map();
  for (const f of z.fristen || []) {
    const t = tageBis(f.datum, heute);
    if (f.prioritaet !== "hoch" || t > VORBERICHT.fristWaechterTage) continue;
    const k = "wache:frist:" + f.kategorie + ":" + f.datum;
    const x = jetzt.get(k) || { kategorie: f.kategorie, datum: f.datum, tage: t, n: 0 };
    x.n++;
    jetzt.set(k, x);
  }
  for (const [idem, f] of jetzt) {
    if (n >= VORBERICHT.hinweiseJeLauf) break;
    const wann = f.tage < 0 ? "überfällig seit " + tageBis(heute, f.datum) + " Tag(en)" : f.tage === 0 ? "heute fällig" : "fällig in " + f.tage + " Tag(en)";
    const r = await melden(c, kit, idem, f.datum, {
      titel: "Frist mit Priorität hoch: Kategorie „" + f.kategorie + "“, " + f.datum + " – " + wann + (f.n > 1 ? " (" + f.n + " Fristen)" : ""),
      detail: "Fristenwächter: " + f.n + " Frist(en) mit Priorität hoch in der Kategorie „" + f.kategorie + "“ am " + f.datum + " (" + wann + "). Welche Aufgabe gemeint ist, zeigt die App.\n\n" + QUELLE_TXT + " Erledigt sich, sobald die Frist nicht mehr in der Zusammenfassung steht.",
      sev: 2,
      due: Date.parse(f.datum + "T12:00:00Z"),
    });
    if (r.neu) (out.fristen++, n++);
  }
  for (const it of st.items || []) {
    if (it.status !== "offen" || !/^wache:frist:/.test(it.idem || "") || jetzt.has(it.idem)) continue;
    const [, , kat, datum] = it.idem.split(":");
    const steht = (z.fristen || []).some((f) => f.kategorie === kat && f.datum === datum && f.prioritaet === "hoch");
    if (!steht && (await schliessen(c, kit, it.idem, "Frist steht nicht mehr (mit Priorität hoch) in der Zusammenfassung – erledigt, verschoben oder abgelaufen"))) out.geschlossen++;
  }

  // e) Marketing-Lücke: keine geplanten Entwürfe (14 Tage) bei Ziel Anmeldungen oder Meetup-Teilnahme → Hinweis mit Optionen
  const mk = z.marketing || {};
  const luecke = mk.entwuerfeGeplant14 === 0 && VORBERICHT.marketingZiele.includes(mk.ziel) && !ohneMarketingHinweis;
  if (luecke && n < VORBERICHT.hinweiseJeLauf) {
    const r = await melden(c, kit, "wache:marketing_luecke", mk.ziel, {
      titel: "Marketing-Lücke: keine geplanten Entwürfe in den nächsten 14 Tagen (Ziel: " + mk.ziel + ")",
      detail: "Fakt: 0 geplante Entwürfe für 14 Tage, " + (mk.veroeffentlicht30 ?? "?") + " veröffentlichte Beiträge in 30 Tagen, Marketingziel „" + mk.ziel + "“.\nSchluss: Ohne geplante Beiträge fehlt dem Ziel in den nächsten zwei Wochen jede Marketingunterstützung.\n\nOptionen (allgemeine Vorgehensweisen, keine erfundenen Fakten):\n" + optionenText(optionen) + "\n\n" + QUELLE_TXT + " Die Entwürfe selbst entstehen in der App.",
    });
    if (r.neu) (out.marketing++, n++);
  } else if (!luecke && (mk.entwuerfeGeplant14 > 0 || !VORBERICHT.marketingZiele.includes(mk.ziel))) {
    if (await schliessen(c, kit, "wache:marketing_luecke", "Entwürfe geplant oder anderes Marketingziel", true)) out.geschlossen++;
  }

  // f) Kennzahlen veraltet (Stand älter als 3 Tage, obwohl die Zusammenfassung selbst aktuell ist)
  const ak = (z.aktualitaet || {}).kennzahlen;
  const alt = ak ? tageBis(heute, ak) : null;
  if (alt != null && alt > VORBERICHT.veraltetTage) {
    if (n < VORBERICHT.hinweiseJeLauf) {
      const r = await melden(c, kit, "wache:kennzahlen_veraltet", ak, {
        titel: "Kennzahlen veraltet: Stand " + ak + " (vor " + alt + " Tagen)",
        detail: "Fakt: Der Stand der Kennzahlen in der Zusammenfassung ist " + ak + " (vor " + alt + " Tagen).\nSchluss: Trend- und Zielaussagen sind dadurch unsicher. In der App die Kennzahlen aktualisieren; die nächste Zusammenfassung erledigt diesen Hinweis.\n\n" + QUELLE_TXT,
      });
      if (r.neu) (out.kennzahlen++, n++);
    }
  } else if (alt != null) {
    if (await schliessen(c, kit, "wache:kennzahlen_veraltet", "Kennzahlen wieder aktuell", true)) out.geschlossen++;
  }
  return out;
}
