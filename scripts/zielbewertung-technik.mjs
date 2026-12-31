#!/usr/bin/env node
/* Technischer Entwicklungsstand je Ziel (ab 2.68.0, Auftrag des Gründers 31.12.2026, Abschnitt 2 A).
   Getrennt von der Bewertung im Echtbetrieb (docs/ZIELBEWERTUNG.md, unverändert).

   Regeln (fest, dauerhaft vergleichbar):
   1. Jedes Ziel hat eine FESTE Liste der Fähigkeiten, die es vollständig ausmachen – auch solche, die es noch nicht gibt.
      Neue Funktionen, Programmzeilen oder Tests erhöhen den Wert nur, wenn eine Fähigkeit dieser Liste dadurch eine höhere
      Stufe erreicht. Die Liste ändert sich nur mit Eintrag unter „Änderungen der Grundlage“ in docs/ZIELBEWERTUNG.md.
   2. Stufen: 0 noch nicht entwickelt · 1 teilweise entwickelt · 2 vollständig implementiert · 3 durch automatische Tests
      nachgewiesen · 4 veröffentlicht und funktionsfähig · 5 im tatsächlichen Betrieb zuverlässig nachgewiesen.
      Werte 0 · 0,2 · 0,4 · 0,6 · 0,8 · 1.
   3. Eine Fähigkeit hat die Stufe, die ihr wesentlicher Kern als Ganzes erreicht. Eine Erweiterung hebt sie nicht, solange
      der Kern bereits höher steht; eine Fähigkeit, deren Kern nur teilweise erfüllt ist (z. B. Ergebnis ohne Qualitäts-
      prüfung), bleibt auf Stufe 1, auch wenn viel Code existiert.
   4. Nutzen für das Ziel: 1 gering · 2 mittel · 3 hoch (fest je Fähigkeit). Zielwert = Σ(Nutzen · Stufenwert) / Σ Nutzen.
   5. Kein KI-Aufruf, keine Netzwerkzugriffe: reine Rechnung aus dieser Tabelle. */

export const STUFEN = Object.freeze(["noch nicht entwickelt", "teilweise entwickelt", "vollständig implementiert", "durch automatische Tests nachgewiesen", "veröffentlicht und funktionsfähig", "im Betrieb zuverlässig nachgewiesen"]);
export const STUFENWERT = Object.freeze([0, 0.2, 0.4, 0.6, 0.8, 1]);
export const ZIELE = Object.freeze({ 1: "Nützlicher Management-Assistent", 2: "Weitgehend autonome Management-KI", 3: "Nahezu vollständig autonomes KI-Management" });

/* [id, ziel, Fähigkeit, Nutzen, Stufe vorher, Stufe jetzt, Begründung der Stufe jetzt]
   Fortschreibung je Entwicklungsabschluss: „vorher“ = Stufe des letzten Abschlusses. 2.68: vorher = 2.67. Ab 2.69: vorher = 2.68. 2.70: vorher = 2.69 (unverändert übernommen). */
const F = (id, ziel, name, nutzen, vorher, nachher, grund) => Object.freeze({ id, ziel, name, nutzen, vorher, nachher, grund });
export const FAEHIGKEITEN = Object.freeze([
  // Ziel 1
  F("z1-planung", 1, "Aufgaben, Fristen und Wochenplan", 3, 4, 4, "veröffentlicht; regelmäßige Nutzung nicht belegt"),
  F("z1-sync", 1, "Geräteübergreifende Daten (Ende-zu-Ende verschlüsselt)", 2, 5, 5, "läuft live, Live-Prüfungen grün"),
  F("z1-gedaechtnis", 1, "Gedächtnis und Wissen", 2, 4, 4, "veröffentlicht; Nutzung nicht gemessen"),
  F("z1-entscheidung", 1, "Entscheidungsvorlagen und -analyse", 3, 4, 4, "veröffentlicht; keine belegte echte Entscheidung"),
  F("z1-analyse", 1, "Kennzahlen- und Ursachenanalyse", 3, 4, 4, "veröffentlicht"),
  F("z1-finanzen", 1, "Finanzübersicht und Monatsabschluss", 2, 4, 4, "veröffentlicht; braucht Eingaben"),
  F("z1-ueberwachung", 1, "Überwachung Webseite, Kunden-App und Zahlungseingänge", 3, 5, 5, "Agent alle 15 Minuten, Läufe belegt"),
  F("z1-fristen", 1, "Fristenwächter", 2, 5, 5, "im Agenten live"),
  F("z1-email", 1, "E-Mail-Eingang und Antwortentwürfe", 2, 4, 4, "Eingang live; Entwürfe ohne Versand"),
  F("z1-kundenservice", 1, "Belege und Kundenservice", 1, 4, 4, "veröffentlicht als Entwürfe"),
  F("z1-ergebnisse", 1, "Fertige Arbeitsergebnisse (Pläne, Vorbereitungen, Vorlagen)", 3, 4, 4, "veröffentlicht seit 2.55"),
  F("z1-recherche", 1, "Recherche aus öffentlichen Quellen", 2, 3, 3, "Agent 1.22.0 getestet, nicht bereitgestellt"),
  F("z1-berichte", 1, "Wochenbericht und Vorbericht", 2, 4, 4, "veröffentlicht; Nutzen nicht belegt"),
  F("z1-chat", 1, "KI-Chat mit Werkzeugen", 2, 4, 4, "veröffentlicht"),
  // Ziel 2
  F("z2-stoerung", 2, "Störungen und Prüflauf-Fehler erkennen", 3, 5, 5, "live, Läufe belegt"),
  F("z2-bedarf", 2, "Geschäftlichen Handlungsbedarf erkennen", 3, 4, 4, "veröffentlicht"),
  F("z2-ursache", 2, "Geschäftliche Ursachen analysieren", 2, 4, 4, "veröffentlicht"),
  F("z2-technik-ursache", 2, "Technische Ursachen analysieren", 2, 4, 4, "KI-Diagnose veröffentlicht; in Übungen wirksam"),
  F("z2-loesung", 2, "Lösungen und Entscheidungen vorbereiten", 3, 4, 4, "veröffentlicht"),
  F("z2-code", 2, "Codekorrekturen als Entwurf vorbereiten", 2, 4, 4, "veröffentlicht; Erfolg in Übungen wechselhaft"),
  F("z2-ausfuehren", 2, "Erlaubte interne Maßnahmen selbst ausführen (Fristen, Wissen, Widersprüche, Entwürfe)", 3, 4, 4, "veröffentlicht"),
  F("z2-pakete", 2, "Arbeitspakete mit eigenständigem, geprüftem Ergebnis selbst bearbeiten", 3, 3, 3, "2.68: Qualitätsprüfung, vorhandene Ergebnisse, Stufen – getestet, nicht veröffentlicht; 2.69: fachliche Prüfung als Erweiterung"),
  F("z2-lernen", 2, "Ergebnis prüfen und daraus lernen", 3, 4, 4, "veröffentlicht; Wirkung nicht belegt"),
  F("z2-offline-technik", 2, "Technische Arbeit bei ausgeschalteten Geräten", 3, 5, 5, "Agent live"),
  F("z2-offline-geschaeft", 2, "Geschäftsarbeit bei geschlossener App (Fristen, Risiken, Vorbericht, Planung)", 3, 4, 4, "Kern veröffentlicht; Planungslücke (Agent 1.23.0) ist Erweiterung"),
  F("z2-recherche", 2, "Eigene Internetrecherche", 2, 3, 3, "Agent 1.22.0 getestet, nicht bereitgestellt"),
  F("z2-instagram", 2, "Instagram-Entwürfe selbst erstellen", 2, 3, 3, "2.62 getestet, nicht veröffentlicht"),
  // Ziel 3 – die 22 Aufgaben der Abhängigkeitsliste (docs/ZIELBEWERTUNG.md)
  F("z3-01", 3, "Störungsprüfung", 1, 5, 5, "Agent und Selbstdiagnose live"),
  F("z3-02", 3, "Überwachung Webseite / Kunden-App", 1, 5, 5, "live"),
  F("z3-03", 3, "Fristen und Wiedervorlagen", 1, 5, 5, "live"),
  F("z3-04", 3, "Technische Wartung", 3, 4, 4, "Tests in GitHub Actions veröffentlicht; V1/V2 (2.65) noch nicht"),
  F("z3-05", 3, "Fehlererkennung in Prüfläufen", 2, 4, 4, "veröffentlicht mit 2.61"),
  F("z3-06", 3, "Fehler einordnen", 2, 4, 4, "veröffentlicht mit 2.61"),
  F("z3-07", 3, "Codefehler beheben (klein, eine Datei)", 3, 4, 4, "Korrekturablauf veröffentlicht; kein echter Fehler behoben"),
  F("z3-08", 3, "Codefehler über mehrere Dateien", 3, 3, 3, "Folgeänderungen 2.64/2.65 und fehlende Einträge in Geschwisterlisten (2.69) getestet, nicht veröffentlicht"),
  F("z3-09", 3, "Neue Funktionen entwickeln", 3, 1, 1, "nur kleine Verbesserungen; Zerlegung und Prüfung fehlender Einträge (2.69) vorhanden, größere Funktion nie gelungen – Kern weiter teilweise; 2.70: Versuch verbesserung-4 mit verborgener Abnahme vorbereitet (kein Nachweis)"),
  F("z3-10", 3, "Tests schreiben", 3, 4, 4, "Gegentest erzwungen, veröffentlicht; nur in Übungen"),
  F("z3-11", 3, "Instagram-Entwürfe", 2, 3, 3, "2.62 getestet"),
  F("z3-12", 3, "Instagram-Wochenanalyse", 2, 3, 3, "Agent 1.22.0 getestet"),
  F("z3-13", 3, "Marketingplanung / Kampagnen", 2, 4, 4, "Marketingplan-Entwurf veröffentlicht"),
  F("z3-14", 3, "Unternehmensanalyse / Lagebild", 2, 4, 4, "veröffentlicht"),
  F("z3-15", 3, "Finanzübersicht / Monatsabschluss", 2, 4, 4, "veröffentlicht"),
  F("z3-16", 3, "Risiken und Wachstum", 2, 4, 4, "veröffentlicht"),
  F("z3-17", 3, "Entscheidungsvorlagen", 2, 4, 4, "veröffentlicht"),
  F("z3-18", 3, "Recherche (öffentliche Quellen)", 2, 3, 3, "Agent 1.22.0 getestet"),
  F("z3-19", 3, "Berichte an den Gründer", 2, 4, 4, "veröffentlicht"),
  F("z3-20", 3, "Entwicklungsplanung", 3, 1, 1, "nur Verbesserungspotenzial als Vorschlag"),
  F("z3-21", 3, "Veröffentlichen / Bereitstellen", 1, 0, 0, "bewusst beim Gründer (Richtlinie)"),
  F("z3-22", 3, "Kontrolle der Zahlungsdaten", 1, 4, 4, "Kontrollabruf bis 31.01.2027"),
]);

export function pruefen(L = FAEHIGKEITEN) {
  const ids = new Set();
  for (const f of L) {
    if (ids.has(f.id)) throw new Error("doppelte Fähigkeit " + f.id);
    ids.add(f.id);
    if (!ZIELE[f.ziel]) throw new Error("unbekanntes Ziel bei " + f.id);
    if (![1, 2, 3].includes(f.nutzen)) throw new Error("Nutzen 1–3 bei " + f.id);
    for (const s of [f.vorher, f.nachher]) if (!Number.isInteger(s) || s < 0 || s > 5) throw new Error("Stufe 0–5 bei " + f.id);
    if (!f.grund) throw new Error("Begründung fehlt bei " + f.id);
  }
  return true;
}
const runde = (x) => Math.round(x * 1000) / 10; // Prozent mit einer Nachkommastelle
export function zielwert(ziel, feld = "nachher", L = FAEHIGKEITEN) {
  const Z = L.filter((f) => f.ziel === ziel);
  const w = Z.reduce((a, f) => a + f.nutzen, 0);
  return w ? runde(Z.reduce((a, f) => a + f.nutzen * STUFENWERT[f[feld]], 0) / w) : 0;
}
export function bewertung(L = FAEHIGKEITEN) {
  pruefen(L);
  return [1, 2, 3].map((z) => {
    const vorher = zielwert(z, "vorher", L),
      nachher = zielwert(z, "nachher", L);
    const geaendert = L.filter((f) => f.ziel === z && f.vorher !== f.nachher).map((f) => ({ id: f.id, name: f.name, von: STUFEN[f.vorher], nach: STUFEN[f.nachher], grund: f.grund }));
    const fehlt = L.filter((f) => f.ziel === z && f.nachher <= 1).map((f) => f.name);
    return { ziel: z, name: ZIELE[z], vorher, nachher, veraenderung: Math.round((nachher - vorher) * 10) / 10, geaendert, fehlt };
  });
}

if (import.meta.url === "file://" + process.argv[1]) {
  for (const b of bewertung()) {
    console.log("Ziel " + b.ziel + " – " + b.name + ": vorher " + b.vorher + " %, jetzt " + b.nachher + " %, Veränderung " + (b.veraenderung >= 0 ? "+" : "") + b.veraenderung + " Prozentpunkte");
    for (const g of b.geaendert) console.log("  " + g.name + ": " + g.von + " → " + g.nach + " (" + g.grund + ")");
    if (b.fehlt.length) console.log("  noch fehlend oder nur teilweise: " + b.fehlt.join("; "));
  }
}
