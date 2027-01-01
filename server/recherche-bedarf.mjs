/* Recherchebedarf erkennen, Suchbegriffe prüfen, Ergebnisse kennzeichnen (ab 2.63, Agent 1.22.0).
   Freigabe des Gründers vom 30.12.2026: nur Wikidata, Eurostat, EZB und OpenStreetMap; übermittelt werden ausschließlich
   erforderliche, nicht vertrauliche öffentliche Suchbegriffe. Keine personenbezogenen Daten, internen Unternehmens-
   informationen, Finanzdaten, Kundendaten, Zugangsdaten oder vertraulichen Inhalte. Innerhalb der kostenlosen Grenzen.
   Deshalb:
     - Der einzige freie Suchbegriff ist der bestätigte Ortsname der Startregion (an Wikidata). OpenStreetMap erhält nur
       die von Wikidata gelieferten Koordinaten, Eurostat nur den NUTS-Code, die EZB nur feste Reihenkennungen.
     - suchbegriffPruefen lehnt alles ab, was kein schlichter Ortsname ist oder nach internen/persönlichen Angaben aussieht.
     - Der Bedarf entsteht nur aus konkreten Aufgaben der freigegebenen Zusammenfassung (Befunde, Ziele, Fristen).
     - Jede Angabe trägt Quelle, Stand, Abrufdatum und Sicherheit; Unbestätigtes bleibt als solches erkennbar. */
import { ortsName, veraltet } from "./recherche.mjs";

/* Wörter, die nie Teil eines Suchbegriffs sein dürfen (intern, persönlich, Zugang, Finanzen, Kunden) */
const VERBOTEN_RE = /\b(kunde|kundin|kunden|nutzer|mitglied|teilnehmer|umsatz|gewinn|einnahme|ausgabe|rechnung|zahlung|konto|iban|passwort|kennwort|token|schl[üu]ssel|geheim|intern|vertraulich|privat|vivalink|test|demo|herr|frau|familie|stra[ßs]e|str\.|weg|gasse)\b/i;
export function suchbegriffPruefen(t) {
  const roh = String(t == null ? "" : t);
  if (/[@\d€$%/\\:;,_+=<>{}[\]|#*"]/.test(roh)) return { ok: false, grund: "enthält Zeichen, die in einem Ortsnamen nicht vorkommen (Ziffern, @, Satzzeichen)" };
  const o = ortsName(roh);
  if (!o) return { ok: false, grund: "kein schlichter Ortsname" };
  if (VERBOTEN_RE.test(o)) return { ok: false, grund: "enthält ein Wort, das auf interne oder persönliche Angaben hindeutet" };
  if (/^\S*(stra[ßs]e|str\.|gasse|allee)$/i.test(o)) return { ok: false, grund: "sieht nach einer Anschrift aus" };
  if (o.split(/\s+/).length > 4) return { ok: false, grund: "zu lang für einen Ortsnamen" };
  return { ok: true, begriff: o };
}

/* Was je Bedarf an wen übermittelt wird (für die Anzeige und den Nachweis) */
export const UEBERMITTLUNG = Object.freeze({
  ort: (begriff) => [
    { an: "Wikidata", was: "Ortsname „" + begriff + "“" },
    { an: "Eurostat", was: "NUTS-Regionscode aus Wikidata" },
    { an: "OpenStreetMap", was: "Koordinaten aus Wikidata und feste Ortsarten (z. B. Café)" },
  ],
  wirtschaft: () => [
    { an: "Eurostat", was: "feste Reihenkennung (Inflation Deutschland)" },
    { an: "EZB", was: "feste Reihenkennung (Einlagezins)" },
  ],
});

/* Bedarf aus konkreten Aufgaben: nur Befunde/Ziele/Fristen der freigegebenen Zusammenfassung. Ergebnis: Liste
   {art, grund, quellen, uebermittelt, begriff?} – schon frisch vorhandenes Wissen wird nicht erneut abgefragt. */
export const BEDARF_FRISCH_MS = Object.freeze({ wirtschaftslage: 7 * 864e5 });
export function bedarfErkennen(z, befunde = [], { wissen = [], now = Date.now() } = {}) {
  const B = [];
  if (!z || z.veraltet) return B;
  const frisch = (art) => wissen.some((w) => w.art === art && w.quelle === "recherche" && !(w.unvollstaendig || []).length && now - (w.at || 0) <= (BEDARF_FRISCH_MS[art] || 30 * 864e5));
  const arten = new Set(befunde.map((b) => b.art));
  const ort = z.region ? suchbegriffPruefen(z.region) : { ok: false, grund: "keine bestätigte Startregion" };
  const ortsBedarf = [
    ["meetup_ohne_ort", "meetup_ort", "Meetup ohne festen Ort – öffentliche Orte in der Startregion nötig"],
    ["markteinfuehrung_planen", "startregion_markteinfuehrung", "Markteinführung – Größe und Struktur der Startregion nötig"],
    ["keine_nutzer_nach_start", "startregion_markteinfuehrung", "keine Nutzer nach dem Start – Struktur der Startregion nötig"],
  ];
  for (const [befund, art, grund] of ortsBedarf) {
    if (!arten.has(befund) || B.some((x) => x.art === art)) continue;
    B.push(ort.ok ? { art, grund, quellen: ["wikidata", "eurostat", "osm"], begriff: ort.begriff, uebermittelt: UEBERMITTLUNG.ort(ort.begriff) } : { art, grund, gesperrt: "Suchbegriff nicht zulässig: " + ort.grund });
  }
  // Finanzplanung: Ziel „finanzen“, Schwerpunkt „finanzen“ oder Finanzfrist in 14 Tagen → Inflation und Leitzins als
  // Rahmen für Preis- und Kostenplanung. Kein Suchbegriff, keine Unternehmenszahlen.
  const finanz = (z.ziele || []).includes("finanzen") || (z.schwerpunkte || []).some((s) => s && s.thema === "finanzen") || (z.fristen || []).some((f) => f && f.kategorie === "finanzen");
  if (finanz && !frisch("wirtschaftslage")) B.push({ art: "wirtschaftslage", grund: "Finanzplanung (Ziel, Schwerpunkt oder Frist) – Preis- und Zinsrahmen nötig", quellen: ["eurostat", "ezb"], uebermittelt: UEBERMITTLUNG.wirtschaft() });
  return B;
}

/* Kennzeichnung je Angabe: Sicherheit (aus der Kategorie der Recherche), Stand, Abruf, Aktualität */
const KURZ = Object.freeze({ wikidata: "Wikidata", eurostat: "Eurostat", ezb: "EZB", osm: "OpenStreetMap" });
export const SICHERHEIT = Object.freeze({ fakt: "belegt", annahme: "unsicher (Vollständigkeit der Quelle unbekannt)", prognose: "Prognose (eigene Fortschreibung)", nicht_ueberpruefbar: "unbestätigt" });
export function kennzeichnen(b, now = Date.now()) {
  const q = KURZ[b.quelle] || b.quelle || "unbekannte Quelle";
  const alt = b.stand ? veraltet(b.stand, now) : null;
  const akt = b.reserve ? "aus Zwischenspeicher (Quelle derzeit nicht erreichbar)" : !b.stand ? "Stand unbekannt" : alt ? "veraltet" : "aktuell";
  return { ...b, sicherheit: SICHERHEIT[b.kategorie] || "unbestätigt", aktualitaet: akt, etikett: q + " · " + (SICHERHEIT[b.kategorie] || "unbestätigt") + " · Stand " + (b.stand || "unbekannt") + " · abgerufen " + (b.abgerufen || "unbekannt") + (akt === "aktuell" ? "" : " · " + akt) };
}
/* Zusammenfassung ohne KI aus gekennzeichneten Angaben (spart KI-Kontingent; nichts wird hinzugefügt) */
export function zusammenfassungOhneKi(titel, befunde, stoerungen = []) {
  const K = befunde.map((b) => b.text + " [" + b.etikett + "]");
  const s = stoerungen.length ? " Nicht verfügbar: " + [...new Set(stoerungen.map((x) => KURZ[x.quelle] || x.quelle))].join(", ") + "." : "";
  return (titel + ": " + K.join("; ") + "." + s + " Nur abgerufene Werte, keine Bewertung durch die KI.").slice(0, 1500);
}
