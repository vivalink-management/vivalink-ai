# Blindtestrunde 2.61 – Plan (noch nicht ausgeführt)

**Stand:** Vorbereitet in Version 2.61.0, nicht ausgeführt.
- Die Läufe sind erst möglich, wenn 2.61.0 mit Freigabe des Gründers in `main` zusammengeführt ist. Der Ablauf `ki-korrektur.yml` läuft nur auf `main` und kennt die neuen Übungen erst dort.
- Ergebnisse werden in diesem Dokument nachgetragen.

## Feste Grundlage (wie 2.60)
- Modell `@cf/openai/gpt-oss-120b`, Verfahren `gezielt`.
- Kostenloses Tageskontingent: 6 Code-Aufrufe und 2.400 Neurons je Tag, höchstens 3 Korrekturläufe je Tag. Das Budget bleibt unverändert.
- **Während der Runde werden die KI-Korrekturwerkzeuge nicht verändert.**
- **Bewertungsraster:** dieselben 9 Kriterien wie in `docs/BLINDTESTS-260.md`. Erfolg heißt: alle unabhängigen Prüfungen bestanden **und** der verborgene Abnahmetest bestanden.
- **Keine vorbereiteten Lösungen.** Die KI bekommt nur Titel, Beschreibung, Erwartet und Tatsächlich, also nur das Symptom.
  - Die Abnahmetests liegen unter `scripts/ki-uebung/` bzw. in bestehenden Testdateien. Die KI sieht sie nie.
  - Ab 2.61 gelangt auch die Ausgabe des Abnahmetests nicht mehr in die Rückmeldung an die KI (`abnahmeAusgabe` nur im Protokoll).

## Neue zurückgehaltene Prüffälle (6)
Für jeden Fall wurde vor der Aufnahme lokal geprüft:
- Mit dem Fehler scheitert genau der genannte Abnahmetest, und zwar aus dem fachlichen Grund (Meldung geprüft).
- Ohne den Fehler besteht er.

| Fall | Art | Sichtbar in | Fehlerort (nur für die Auswertung) | Abnahmetest |
|---|---|---|---|---|
| fehler-13 | Logikfehler | Mehr › E-Mail-Antwortentwurf | `js/maildraft.js` | `maildraft.spec` „Prüfung des Entwurfs …“ |
| fehler-14 | Logikfehler | KI-Chat, Qualitätsprüfung | `js/quality.js` | `qualitaet-2150.spec` „Kosten: Beträge ohne Rechnung …“ |
| fehler-15 | Oberfläche | Instagram-Studio, Monatsplan | `js/studio-view.js` | `studio.spec` „Monatsplan bleibt bearbeitbar …“ |
| fehler-16 | Hintergrund-Agent | Wochen-Vorbericht (Tempo) | `server/agent-vorbericht.mjs` | `agent-252.spec` „1.16.0/1.20.0 Vorbericht je Kalenderwoche …“ |
| fehler-17 | Abhängigkeit über mehrere Dateien | Arbeitsbereich › Wirkung | Ursache in `js/advice.js`, sichtbar über `js/arbeit.js` | `arbeit-251.spec` „2.51 Wirkung mit Belegen …“ |
| verbesserung-3 | funktionale Erweiterung | Kennzahl-Fenster (Ziel und Abstand) | `js/metrics.js` | verborgen: `scripts/ki-uebung/verbesserung-3.abnahme.spec.mjs` |

**Nachweis für verbesserung-3:**
- Auf dem heutigen Stand scheitert der verborgene Test mit der Meldung „Ziel: 20 (noch 9 entfernt)“ nicht gefunden.
- Eine Referenzlösung von 1 Zeile in `metSheet` besteht ihn. Die Referenzlösung wurde nur in einer Arbeitskopie geprüft und ist **nicht** im Repository; die KI erhält sie nicht.
- Der bestehende Kennzahlen-Regressionstest blieb grün.

**Verworfene Kandidaten** (bei der Auswahl geprüft und nicht aufgenommen):
- Zwei Fehler, die kein bestehender Test erkennt: Datumsausnahme in `mailMask` und Vergleichsoperator in `cmp`.
- `interneLinks` (Doppellinks mit Sprungmarke): ebenfalls von keinem Test erkannt.
- Wochenbeginn in `server/web-statistik.mjs`: Die Datei liegt außerhalb der für die KI erlaubten Pfade (`server/agent-*.mjs`). Der Fall wäre also nicht lösbar gewesen.
  - **Absichtlich nicht** durch eine Erweiterung der Berechtigungen gelöst, sondern durch einen anderen Agentenfall ersetzt.

**Schwierigkeit:**
- **Nicht leichter als 2.60:** Zwei Fälle (fehler-16, fehler-17) haben Wirkung und Ursache an verschiedenen Stellen. fehler-17 liegt sogar in einer anderen Datei als der sichtbare Bereich. verbesserung-3 verlangt neuen Code statt einer Umkehrung.
- **Bewusst nicht vereinfacht:** Die Beschreibungen nennen Symptom und Erwartung, aber weder Datei noch Funktion.

## Wiederholungen (getrennt bewertet)
| Fall | Ergebnis 2.60 | Was 2.61 daran geändert hat | Bewertung |
|---|---|---|---|
| fehler-7 | richtige Datei, Fix falsch (Diagnose aufgegeben) | Diagnosebuch: Abweichung von der Erstdiagnose nur mit Beleg | getrennt („Wiederholung“) |
| fehler-10 | Inhalt richtig, vom Werkzeug abgelehnt (Doppelblock, Teilzeile) | Doppelblöcke zusammengefasst, Herkunft auf Teilzeilen | getrennt |
| fehler-12 | Test mit fehlenden Namen/Helfern | Sichtbarkeitsprüfung vor dem Lauf, Regeln für Testaufbau | getrennt |

**Hinweis zur Aussagekraft:**
- Die Werkzeugänderungen in 2.61 wurden **aus** den Läufen von fehler-7, fehler-10 und fehler-12 abgeleitet. Wiederholungen zeigen deshalb, ob die Behebung wirkt. Sie sind **kein** Blindtest.
- Für die Zielerreichung (≥ 60 %) zählen nur die 6 neuen Fälle.
- Die Grundauswahl des Kontexts wurde an keinem der Fälle eingestellt; `tests/ki-kontext-256.spec.mjs` führt fehler-12 weiterhin als zurückgehalten.

## Verteilung auf Tage (Kontingent)
- In 2.60 brauchte ein Lauf bis zu 3 Code-Aufrufe. Bei 6 Aufrufen je Tag sind das höchstens **2 Läufe je Tag**, mit Reserve für einen Formatversuch.
- 9 Läufe ergeben damit **5 Tage**, frühestens ab dem Tag nach der Zusammenführung:
  1. Tag 1: fehler-13, fehler-15
  2. Tag 2: fehler-14, fehler-16
  3. Tag 3: fehler-17, verbesserung-3
  4. Tag 4: Wiederholungen fehler-10, fehler-12
  5. Tag 5: Wiederholung fehler-7
- **Vor jedem Lauf:** Kontingent über `/v1/ki/status` prüfen (`codeHeute`). Ist es erschöpft, wird der Lauf verschoben, nicht erzwungen.
- **Ziel:** mindestens 4 von 6 neuen Fällen voll erfolgreich (≥ 60 %). Basis 2.60: 2 von 6, 18 KI-Aufrufe.
