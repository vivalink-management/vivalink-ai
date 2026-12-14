/* Antwortqualität (ab 2.15): allgemeine Regeln und Prüfungen ohne Modell und ohne Kosten – für den KI-Chat UND die
   Arbeitsaufträge an ChatGPT/Claude (gleiche Maßstäbe). Ursachen aus dem Praxistest 2.14:
   - historische Werte („Früherer Stand“) wurden der KI nie gezeigt, nur der letzte Wert und 7/30-Tage-Veränderung
   - mehrteilige Fragen: keine Erkennung, keine Prüfung der Vollständigkeit
   - Fehlendes: nur bei Behauptungen geprüft, nie verlangt
   - Wiederholung: nur innerhalb desselben Chats geprüft; Allgemeinplätze nur mit Profil erkannt
   - Kosten: nur „Euro und Stunden“ verlangt, nie eine Rechnung; vorhandene kostenlose Mittel waren dem Modell unbekannt
   - Kennzeichnung: nur „[Fakt] mit unbelegter Zahl“ korrigiert */

/* Vorhandene Mittel (nur, was die App sicher weiß – keine Zahlen, keine Zugangsdaten) */
const RESOURCES =
  "Vorhandene Mittel ohne Zusatzkosten: diese Management-App (Aufgaben, Kennzahlen, Gedächtnis, Insta-Bereich (Instagram) mit Monatsplan und fertigen Entwürfen, Wochenbericht, Maßnahmenkontrolle, Arbeitsaufträge an ChatGPT/Claude), die Vivalink-App mit Verwaltung (Rork, Supabase), die Webseite vivalink.me, Instagram, kostenlose Cloudflare-Dienste und die bestehenden Abos ChatGPT Plus und Claude Pro (Texte, Konzepte, Grafiken, Analysen, Programmierhilfe). Knappste Ressource ist die Zeit des Gründers (arbeitet allein).";
const QUALITY_RULES = [
  "Kostenlos zuerst: Prüfe immer zuerst Lösungen mit den vorhandenen Mitteln (0 €). Kostenpflichtiges nur, wenn es klar mehr bringt – dann mit Begründung, warum die kostenlose Lösung nicht reicht.",
  "Kosten nie pauschal: Jeder Betrag braucht eine nachvollziehbare Rechnung als [Annahme] (Menge × Preis, z. B. „7 Tage × 5 € = 35 €“) oder eine Quelle. Ohne Grundlage: „Kosten unbekannt – vorher Angebot einholen“. Zeitaufwand in Stunden.",
  "Mehrteilige Fragen: jede Teilfrage einzeln und nummeriert beantworten, keine auslassen.",
  "Fehlendes sichtbar machen: Endet mit „Was fehlt:“ – welche Daten oder Angaben die Aussage sicherer machen würden (oder „Was fehlt: nichts Wesentliches“). Fehlendes nie stillschweigend durch Annahmen ersetzen.",
  "Kennzeichnung: [Fakt] nur für belegte Daten mit Quelle und Stand; Schätzungen, Prognosen, Kosten und Ursachenvermutungen sind [Annahme]; Vorschläge („sollte“, „empfehle“) sind [Empfehlung]; Entscheidungen des Gründers als solche benennen.",
  "Verlauf nutzen: Bei Analysen den ganzen verfügbaren Verlauf einbeziehen (auch historische Werte und frühere Stände), nicht nur den letzten Wert.",
  "Keine Wiederholung: Was früher schon empfohlen wurde, nicht erneut als neu anbieten – darauf aufbauen (umgesetzt? Ergebnis?) oder Neues vorschlagen.",
];

/* Zusagen und Verpflichtungen in Kundenantworten (Erstattung, Gutschein, Rabatt, kostenlos, Garantie, Vertrag, Kündigung,
   Storno). Gemeinsame Liste für die Entwurfsprüfung (E-Mail) und den KI-Chat. */
const ZUSAGE_RE = /\b(erstatt\w*|rückerstatt\w*|gutschein\w*|rabatt\w*|kostenlos\w*|gratis|garantier\w*|versprech\w*|zusage\w*|vertrag\w*|kündig\w*|storn\w*)/gi;
const KUNDE_ANREDE_RE = /(^|\n)\s*(\*\*)?(sehr geehrte[rs]?|hallo|liebe[rs]?|guten tag)\b[^\n]{0,60}\n/i;
const KUNDE_GRUSS_RE = /(viele|beste|freundliche|liebe|herzliche) grüße|mit freundlichen grüßen/i;
/* Ab 2.28.1: Enthält eine Chat-Antwort einen Antworttext an Kunden (Anrede und Grußformel), werden Zusagen gemeldet, die
   der Gründer in seiner Nachricht nicht selbst genannt hat. Über Zusagen entscheidet nur der Gründer. */
function kundenZusagen(answer, question) {
  const a = String(answer || "");
  if (!(KUNDE_ANREDE_RE.test(a) && KUNDE_GRUSS_RE.test(a))) return [];
  const q = String(question || "").toLowerCase();
  return [...new Set((a.match(ZUSAGE_RE) || []).map((x) => x.toLowerCase()).filter((x) => !q.includes(x.slice(0, 6))))];
}
const zusageHinweis = (z) => "⚠️ Vor dem Senden prüfen: Der Antworttext enthält eine mögliche Zusage („" + z.slice(0, 4).join("“, „") + "“), die du nicht vorgegeben hast. Darüber entscheidest nur du.";

/* Verlauf einer Kennzahl über die ganze Zeit (inkl. „Früherer Stand“), höchstens 7 Punkte: erster Wert, je Monat der
   letzte, aktueller Wert. Ungeprüfte Verwaltungswerte (Testdaten) nie. */
function kpiHistory(m, max = 7) {
  const E = m.entries.filter((e) => !e.deleted && e.date && verified(e)).sort((a, b) => a.date.localeCompare(b.date));
  if (!E.length) return { points: [], text: "" };
  const byMonth = new Map();
  for (const e of E) byMonth.set(e.date.slice(0, 7), e);
  let P = [...byMonth.values()];
  if (P[0] !== E[0]) P.unshift(E[0]);
  if (P.length > max) P = [P[0], ...P.slice(-(max - 1))];
  const lbl = (e) => fmt(e.date) + " " + nf(e.value, m.unit) + (e.status === "old" ? " (früherer Stand)" : e.status === "estimate" ? " (Schätzung)" : "");
  return { points: P, text: P.map(lbl).join(" → ") };
}

/* Teilfragen erkennen: mehrere Fragezeichen oder Aufzählung (1. / 2) / -) */
function splitParts(text) {
  const t = String(text || "").trim();
  let P = [];
  const lines = t.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const enumd = lines.filter((l) => /^(\d+[.)]|[-•*]|[a-c]\))\s+/.test(l));
  if (enumd.length >= 2) P = enumd.map((l) => l.replace(/^(\d+[.)]|[-•*]|[a-c]\))\s+/, ""));
  else if ((t.match(/\?/g) || []).length >= 2) P = t.split(/(?<=\?)/).map((x) => x.trim()).filter((x) => /\?$/.test(x));
  return P.map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x.split(" ").length >= 3).slice(0, 6);
}
const PART_STOP = /^(welche[nmrs]?|warum|wieso|weshalb|sollten|sollte|könnten|würdest|kannst|wie|was|wann|wo|und|oder|eigentlich|bitte|außerdem|zusätzlich|genau|unsere[nmrs]?|meine[nmrs]?|deine[nmrs]?|vivalink|haben|werden|gerade|aktuell|derzeit|einmal|diese[nmrs]?|dafür|davon|darüber)$/i;
function partWords(p) {
  return [...new Set((p.toLowerCase().match(/[a-zäöüß]{5,}/g) || []).filter((w) => !PART_STOP.test(w)))];
}
/* Teilfragen, auf die die Antwort sichtbar nicht eingeht (kein markantes Wort der Teilfrage in der Antwort) */
function partsMissing(answer, parts) {
  const low = String(answer).toLowerCase();
  return parts.filter((p) => {
    const w = partWords(p);
    return w.length && !w.some((x) => low.includes(x.slice(0, Math.max(5, x.length - 3))));
  });
}

/* Frühere Empfehlungen aus ANDEREN Chats (letzte 60 Tage) – gegen Wiederholung über Chats hinweg */
function pastRecs(chatId, T = S) {
  const lim = Date.now() - 60 * 864e5;
  const M = (T.chatMsgs || []).filter((m) => m.chat !== chatId && m.role === "assistant" && m.engine === "ki" && (m.at || 0) >= lim).sort((a, b) => b.at - a.at);
  const texts = [],
    lines = [];
  for (const m of M.slice(0, 8)) {
    const t = (m.blocks || []).filter((b) => b.k === "ki").map((b) => b.t).join("\n") || m.text || "";
    if (!/empfehl|option/i.test(t)) continue;
    texts.push(t);
    for (const s of t.split(/(?<=[.!?\n])/)) if (/\[Empfehlung\]|ich empfehle|^\s*(\d[.)]|-)?\s*option/i.test(s) && s.trim().length > 15) lines.push(s.replace(/\[(Fakt|Annahme|Empfehlung)\]/gi, "").replace(/\s+/g, " ").trim().slice(0, 140));
  }
  const L = [...new Set(lines)];
  let txt = "";
  for (const l of L) if (txt.length + l.length + 3 <= 600) txt += (txt ? " | " : "") + l;
  return { texts: texts.slice(0, 4), text: txt };
}

/* Sätze trennen, ohne Zahlen wie „1.000“ oder Daten wie „14.3.“ zu zerschneiden (Trenner bleiben erhalten) */
const sentences = (t) => String(t).split(/(?<=[.!?])(?=\s)|(?<=\n)/);
/* Allgemeinplätze ohne konkrete Umsetzung */
const GENERIC_RE = /\b(social[- ]media (nutzen|stärker nutzen|einsetzen|ausbauen)|(präsenz|sichtbarkeit|reichweite|bekanntheit) (erhöhen|steigern|verbessern|ausbauen)|marketing (verstärken|intensivieren|ausbauen|verbessern)|netzwerk(e)? (aufbauen|ausbauen|nutzen)|kooperationen? (eingehen|suchen|aufbauen)|zielgruppe (gezielt |besser )?ansprechen|community (aufbauen|stärken)|werbung schalten|online-werbung|influencer(-marketing)? nutzen|mundpropaganda (fördern|nutzen)|events? veranstalten)\b/gi;
function genericHits(t) {
  return [...new Set((String(t).match(GENERIC_RE) || []).map((x) => x.toLowerCase()))];
}

/* Beträge ohne nachvollziehbare Rechnung (ab 20 €) */
const CALC_RE = /[×x*]\s?\d|\d\s?[×x*]|\bpro (tag|woche|monat|stunde|beitrag|person|teilnehmer|stück|meetup|anzeige)|\bje (tag|woche|monat|stunde|beitrag|person|teilnehmer|stück|meetup)|\/\s?(tag|woche|monat|std|stunde)|=|\bà\b|stundensatz|laut (angebot|preisliste|anbieter)|quelle|kosten unbekannt|angebot einholen/i;
function costFlaws(t) {
  const out = [];
  for (const s of sentences(t)) {
    const amts = [...s.matchAll(/(\d{1,3}(?:[.\s]\d{3})*|\d+)(?:,\d+)?\s?(€|euro\b)/gi)].map((m) => Number(m[1].replace(/[.\s]/g, "")));
    if (amts.some((a) => a >= 20) && !CALC_RE.test(s)) out.push(s.replace(/\s+/g, " ").trim().slice(0, 90));
  }
  return out;
}
const FREE_RE = /(^|[^\d.,])0\s?(€|euro\b)|kostenlos|kostenfrei|ohne (zusatz)?kosten|keine kosten|gratis/i;

/* Kennzeichnung korrigieren (lokal, ohne Modell): [Fakt] mit Empfehlungs- oder Schätzsprache */
const REC_LANG = /\b(ich empfehle|empfehle ich|empfehlenswert|sollte[nst]?|solltest|schlage (ich )?vor|lohnt sich|am besten|probier)\b/i;
const EST_LANG = /\b(vermutlich|wahrscheinlich|schätz|geschätzt|etwa|ungefähr|rund|ca\.|könnte|dürfte|erwarte|voraussichtlich|prognose|würde|möglicherweise|vielleicht)\b/i;
function relabel(t) {
  let n = 0;
  const out = sentences(t)
    .map((s) => {
      if (!/\[Fakt\]/i.test(s)) return s;
      if (REC_LANG.test(s)) return n++, s.replace(/\[Fakt\]/gi, "[Empfehlung]");
      if (EST_LANG.test(s) || (/€|euro/i.test(s) && /kostet|würde|kosten etwa|budget/i.test(s))) return n++, s.replace(/\[Fakt\]/gi, "[Annahme]");
      return s;
    })
    .join("");
  return { text: out, n };
}

/* „Was fehlt:“-Abschnitt (wird bei der Prüfung „fehlt trotz vorhandener Angaben“ ausgenommen) */
const WAS_FEHLT_RE = /\n?\s*(\*\*)?was fehlt:?(\*\*)?/i;
const bodyWithoutMissing = (t) => String(t).split(WAS_FEHLT_RE)[0];
const MENTIONS_MISSING_RE = /was fehlt|mir fehl|fehlende (angaben|informationen|daten|werte)|keine daten|unbekannt|liegt (noch )?nicht vor|liegen (noch )?nicht vor|nicht erfasst|noch offen/i;
/* Welche Lücken der Datenlage betreffen die Frage? (KEINE DATEN, ungeprüft, veraltet, „Noch offen“ im Profil) */
function relevantGaps(question, datenlage, profile) {
  const q = String(question).toLowerCase();
  const gaps = [];
  const grab = (re, src) => {
    const m = String(src || "").match(re);
    if (m) for (const x of m[1].split(/,\s*/)) gaps.push(x.replace(/[.\s]+$/, "").trim());
  };
  grab(/KEINE DATEN[^:]*: ([^\n]+)/, datenlage);
  grab(/Nur ungeprüfte Werte[^:]*: ([^\n]+)/, datenlage);
  grab(/Noch offen[^:]*: ([^\n]+)/, profile);
  const stems = partWords(q).map((w) => w.slice(0, 5));
  const rel = gaps.filter((g) => partWords(g).some((w) => stems.includes(w.slice(0, 5))));
  return { all: gaps, rel };
}
