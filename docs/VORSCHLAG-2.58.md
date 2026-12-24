# Vorschlag Version 2.58.0 (vorbereitet 24.12.2026, nicht begonnen)

Grundlage: `docs/ABSCHLUSSPRUEFUNG-2026-12-24.md`.

Rahmen (unverändert):
- keine zusätzlichen Kosten;
- Tagesbudget 7.200 und Code-Budget 2.400 bleiben;
- keine neuen Berechtigungen oder Datenempfänger;
- keine Abschwächung der Sicherheitsprüfungen;
- keine automatische Codeübernahme, `KI_KORREKTUR_AUTO` bleibt aus;
- keine Vermischung früherer Forms-Anmeldungen mit App-Registrierungen;
- keine zusätzlichen manuellen Backups;
- VL-Test-Symbol unverändert;
- Bereitstellung nur nach Freigabe.

Komponenten der Version:
- App 2.58.0;
- Agent 1.21.0 (Bereitstellung durch den Gründer);
- KI-Worker 1.7.0 (Bereitstellung durch den Gründer);
- Korrekturablauf (`ki-korrektur.yml`, `scripts/ki-korrektur*.mjs`).

## P0 – Zuverlässigkeit und Sicherheit (zuerst)
1. **CPU-Zeit des Agenten senken (Agent 1.21.0).**
   - Befund: Median 56 ms, 99 % bis 186 ms je Lauf. Die Grenze von Workers Free liegt bei 10 ms je Cron-Aufruf. Abbrüche gab es bisher keine.
   - Messung: CPU-nahe Dauer je Job im Laufprotokoll (nur Kennzahl, ohne Daten).
   - Senken:
     - je Planlauf höchstens ein teurer Job;
     - tägliche Jobs nicht im selben Lauf wie stündliche;
     - große JSON-Strukturen nur bei Änderung neu berechnen (Prüfsumme);
     - Lagebild und Vorbericht nur bei Änderung.
   - Abnahme: Test mit Zeitbudget je Job; nach der Bereitstellung den CPU-Median in Cloudflare vergleichen.
   - Ziel: Median unter 10 ms bei den 15-Minuten-Läufen; tägliche Läufe getrennt ausweisen.
2. **Selbstdiagnose: bekannter Wartezustand statt roter Lauf.** „Agent bzw. App wartet auf Bereitstellung nach Merge“ wird als Hinweis „wartet auf Freigabe“ gemeldet, nicht als Fehlschlag. Ein echter Fehlschlag bleibt rot, mit eigenem Test. Grund: 7 von 14 Läufen im Messzeitraum waren rot, nur wegen dieses bekannten Zustands.
3. **Zeitabhängige Tests absichern.** Alle Tests auf Wochentags- und Uhrzeitabhängigkeit prüfen und eine feste Uhr für Wochenplan, Fristen und Gesundheitsprüfung ab 4 Uhr einführen. Nächtliche Testläufe mit vorgegebenen Wochentagen (Sa/So, Monatswechsel) ergänzen. Grund: Testfehler am 19./20.12.
4. **Workflow-Warnungen beheben:**
   - `actions/cache@v4` → v5 in `tests.yml` (Node-20-Warnung);
   - VL-Test-Vorlage mit `upload-pages-artifact@v5`/`deploy-pages@v5` (Zweig `claude/node24-aktionen` im Test-Repository; Übernahme durch den Gründer).
5. **Störungsprüfung: Zugang oder Takt klären.** Entscheidung des Gründers:
   - Repository der geplanten Aufgabe wieder zuordnen. Beim Lauf am 24.12. bekam sie von der GitHub-API 403 zurück.
   - Zusätzlich empfohlen: Takt von 4× auf 1× täglich senken. Die Meldungen der App kommen ohnehin über das Postfach, und der geprüfte Lauf hatte nichts zu tun. Das spart Claude-Kontingent.

## P1 – Eigenständige Programmierung (budgetneutral)
6. **Verfahren „testzuerst“ als neuer Standard für `gezielt`:**
   - Aufruf 1 erzeugt nur den Regressionstest.
   - Der Ablauf prüft ihn ohne KI: statisch, Importe und Namen vorhanden, Gegentest scheitert fachlich.
   - Erst dann erzeugt Aufruf 2 nur die Korrektur gegen den nachweislich scheiternden Test.
   - Ist der Test unbrauchbar, folgt höchstens ein Testversuch mit der konkreten Prüfmeldung; danach Abbruch mit der Ursache „Test“.
7. **Allgemeine Testmuster im Kontext.** Ein kurzer, fester Auszug aus `tests/helpers.mjs` und einem grünen Beispieltest: App öffnen, globale Funktionen über `page.evaluate`, Node-Tests für `server/*.mjs`. Gleich für jede Aufgabe, kein übungsbezogener Hinweis.
8. **Symbolverzeichnis der Zieldateien:**
   - Namen der global definierten Funktionen und Konstanten bzw. der Exporte, ohne Inhalt;
   - steht im Kontext und in der Rückmeldung an Versuch 2;
   - die statische Prüfung lehnt Importe nicht vorhandener Dateien und Namen mit genau dieser Liste ab.
9. **Dynamische Ausgabegrenze (KI-Worker 1.7.0):**
   - bis 8.000 Token je Aufruf, gedeckelt auf den Rest des unveränderten Code-Budgets;
   - die Reservierung entspricht der Grenze;
   - der letzte Versuch nutzt den Rest, statt mit 429 abgelehnt zu werden.
10. **Denkaufwand messen (KI-Worker 1.7.0):**
    - optionales Feld `denkstufe` mit fester Werteliste (`low`/`medium`), nur für gpt-oss-120b;
    - Formatprobe mit ≤ 3 Aufrufen an einer neutralen Probe;
    - Übernahme als Standard nur nach Daten.
11. **Mehr zurückgehaltene Prüffälle:**
    - fehler-9 bis fehler-12 mit verschiedenen Arten: Oberfläche, Agent-Server, Datenformat, Text bzw. Logik;
    - Claude erstellt sie, nutzt sie aber nie zur Einstellung;
    - je Tag höchstens 2 Läufe im Kontingent;
    - Bewertung nur nach K1–K9;
    - Ziel: eine Erfolgsquote über mindestens 6 unbekannte Fälle.
12. **Weg zum echten Fehler:**
    - Meldet die App bzw. der Agent eine reproduzierbare technische Störung, legt der Agent einen **Korrekturvorschlag zum Start** an: Knopf „KI-Korrektur starten“ mit vorbefüllter Symptombeschreibung, Start durch den Gründer per `workflow_dispatch`.
    - Kein automatischer Start, keine neuen Rechte.
    - Ersetzt schrittweise die Störungsprüfung durch Claude.

## P2 – Unternehmensmanagement
13. **Instagram-Entwürfe und Wochenanalyse durch die eigene KI (Parallelbetrieb 2 Wochen):**
    - Der Agent erzeugt montags mit dem KI-Worker (Agent-Modus, Tagesbudget unverändert) dieselben Entwürfe und dieselbe Analyse.
    - Dafür gelten dieselben Regeln „Wahrheit vor Wirkung“, Platzhalter und keine erfundenen Zahlen.
    - Die App zeigt beide Fassungen nebeneinander; der Gründer bewertet sie.
    - Ziel: die wöchentliche Claude-Aufgabe ablösen, die größte regelmäßige geschäftliche Abhängigkeit.
14. **Produktive Arbeit messbar machen:**
    - neue Zähler „wiederholte Empfehlung“ (gleiche Kennung erneut vorgeschlagen) und „Eigenüberwachung“ (Vorgänge, die nur das System selbst betreffen);
    - Anteil Unternehmensarbeit an allen Vorgängen.
    - Die Messung „echt“ zählt nur Vorgänge mit Geschäftsbezug.
15. **Messbericht teilen ohne neuen Empfänger:**
    - Knopf „Messbericht kopieren“ in „Messung Echtbetrieb“;
    - erzeugt nur Anzahlen und Arten, keine Inhalte, Namen oder Beträge;
    - der Gründer kann den Text weitergeben, statt Screenshots zu machen.
16. **Wirkung nachhalten:** Jede angenommene Maßnahme bekommt einen Prüftermin und eine Kennzahl. Nach Ablauf fragt die App einmal nach der Bewertung. Wirkung zählt nur mit Vorher/Nachher-Wert.
17. **Vorbericht 1.20.0 bewerten:** Nach einer Woche Betrieb Inhalt, Wiederholung und Nutzen anhand der neuen Zähler prüfen und bei Bedarf straffen.
18. **Wartung entdoppeln:**
    - Die wöchentliche Claude-Wartung prüft dasselbe wie die nächtlichen Tests, die Selbstdiagnose und der Wächter.
    - Vorschlag zur Entscheidung: die Claude-Wartung auf monatlich oder nur bei roter Selbstdiagnose umstellen.

## P3 – Dokumentation und Aufräumen
19. `docs/ENTWICKLUNGSSTAND.md`:
    - Abschnitte 4 (offene Entscheidungen) und 5 (nächste Arbeiten) bereinigen, erledigte Punkte aus 2.51/2.52/2.54 ins Archiv;
    - Stand-Zeile kürzen.
20. Nach dem Löschen des alten Agent-Tokens durch den Gründer:
    - Hinweise in `docs/AUFTRAG-257.md` und `docs/AGENT-BEREITSTELLUNG.md` aktualisieren;
    - festhalten, dass Claude die Cloudflare-Statistik dann nicht mehr lesen kann.
21. `docs/UNABHAENGIGKEIT.md` auf die Tabelle in Abschnitt 4 der Abschlussprüfung abgleichen.

## Reihenfolge und Freigaben
- **Ohne Freigabe:** Entwicklung auf dem Entwicklungszweig, Tests, Doku, VL Test.
- **Mit Freigabe:**
  - Merge;
  - Agent 1.21.0 und KI-Worker 1.7.0 bereitstellen (geschützte Abläufe, Gründer);
  - Änderungen an geplanten Claude-Aufgaben (Punkte 5 und 18);
  - Parallelbetrieb Instagram (Punkt 13).
- Risiko: Punkte 1, 6 und 9 berühren Agent und KI-Worker. Jeder Punkt bekommt eigene Tests und einen Rückweg (vorherige Version).
