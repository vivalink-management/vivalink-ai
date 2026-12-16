# Fehlerkreislauf und Arbeit bei ausgeschalteten Geräten (ab 2.46.0)

Auftrag des Gründers vom 15.12.2026, Teil B (§4–§10) und Teil E (§22–§24). Grundsatz: Die AI erkennt, analysiert,
repariert intern, delegiert an Claude über die **bestehende** geplante Aufgabe, prüft das Ergebnis und bezieht den
Gründer nur bei echten Entscheidungen ein. Sie erweitert nie ihre eigenen Richtlinien oder Berechtigungen.

## 1. Die 14 Schritte und wo sie umgesetzt sind

| Schritt | Umsetzung | Datei |
| --- | --- | --- |
| 1 Erkennen | Fehlerprotokoll (`logEvent`), Lauf-Schrittfehler `lauf.fehler`, Aktionsfehler `aktion.fehler`, Synchronisierung, Agent, Kennzahlen | `js/incident.js` (`incidentScan`) |
| 2 Kennung | `err:<code>` bzw. Bereich; Auftragskennung je Tag (`incId`) | `js/incident.js` |
| 3 Daten sammeln | nur technische Angaben: Code, Meldung (bereinigt), Version, Zeitpunkte | `incSafe`, `redact` |
| 4 Ursache | Ursachenkatalog (inkl. neu `lauf`, `aktion`), Erstauftreten, Version, zeitgleiche andere Fehler | `js/ursachen.js`, `incidentAuftrag().zusammenhang` |
| 5 Dringlichkeit | `prioritaet` hoch bei kritischen Codes | `INC_CRIT` |
| 6 Bekannte Lösung | Katalog-Hinweis | `incidentAnalyse` |
| 7 Interne Reparatur | `INC_INTERN` (Lauf setzt nur fehlende Arbeit fort, Synchronisierung wiederholt, Selbstreparatur erneut) | `js/incident.js` |
| 8 Reparaturauftrag | 16 Felder (Kennung, Version, Komponente, Zeit, Diagnose, erwartet, tatsächlich, Zusammenhang, bisherige Versuche, wiederkehrend, Priorität, Anforderungen, Grenzen, Regressionstests, Abschlusskriterien) | `incidentAuftrag` |
| 9 An Claude | Postfach-Paket „out“ (`alarme`), geplante Aufgabe `trig_01RW3j5hzZvAH8XZxNGEjhiZ` (4× täglich, Pro-Abo, keine API) | `js/autonomy.js` (Paket „out“), `scripts/ki-aufgabe.mjs` |
| 10 Ergebnis abholen | Rückmeldung (Heartbeat „stoerung“) | `incidentAck` |
| 11 Ergebnis prüfen | Zweig `claude/stoerung-<id>`, Testanzahl, keine fehlgeschlagenen Tests; sonst „unvollständig“ | `incidentAckBewerten` |
| 12 Ursprungsfehler erneut prüfen | Funktionsprüfung nach Ruhezeit (z. B. Lauf ohne Schrittfehler, Speichertest, Synchronisierung) | `incidentPruefung` |
| 13 Abschluss nur mit Nachweis | „behoben“ ausschließlich nach bestandener Funktionsprüfung; Claudes Rückmeldung allein genügt nie | `incidentStufe` |
| 14 Lernen | `versuche` (max. 5), `wiederkehrend`; Folgeauftrag nennt frühere Versuche und verlangt die gemeinsame Ursache statt Wiederholung | `incidentUpdate` |

Trennung (§9): A intern (App), B Zweig (Claude), C Tests (Claude + CI), D Veröffentlichung (nur Gründer). Claude darf
nie mergen, nie Pull Requests selbst freigeben, nie bereitstellen; das steht im Auftrag (`grenzen`) und im Prompt der
geplanten Aufgabe.

## 2. Was ausdrücklich nicht passiert

- keine kostenpflichtige Claude-API, kein direkter Aufruf von Claude (nur die bestehende geplante Aufgabe im Abo)
- keine Bildschirmfotos, Chats, Aufgaben-, Gedächtnis-, Finanz- oder Kundeninhalte im Auftrag (Test `stoerung-datenschutz.spec.mjs`, `autonomie-2460.spec.mjs`)
- kein Doppelauftrag: höchstens ein Auftrag je 6 Stunden und 3 je Woche; Folgeauftrag nur bei unvollständiger
  Rückmeldung und weiter bestehendem Fehler

## 3. Arbeit bei ausgeschalteten Geräten (§22–§24)

**Heute möglich (unverändert, ohne neue Datenübertragung):** Der Hintergrund-Agent arbeitet auf dem Server mit der vom
Gründer freigegebenen Zusammenfassung (Kategorien und Zahlen): Überwachung, Lagebild, Aufträge, Claude-Recherchen,
Entscheidungsvorlagen, Lernauswertung. Die geplante Claude-Aufgabe läuft unabhängig vom Gerät.

**Nur mit geöffnetem Gerät:** alles, was verschlüsselte Einträge ändert (Aufgaben, Entwürfe, Gedächtnis, Belege), weil
der Schlüssel nur auf den Geräten liegt.

**Sichere Warteschlange (ab 2.46):** geräteabhängige Aufträge bleiben beim Agenten, bis die App öffnet. Vor der Ausführung
prüft die App jeden Auftrag (`auftragAppPruefen`): bekannte Art, Alter höchstens 7 Tage (sonst „veraltet – Lage zuerst
neu prüfen“, nie blind ausgeführt), keine Doppelung im selben Abruf; bei Not-Aus wird gar nicht abgeholt. Kategorie-
Freigaben werden vor jeder einzelnen Aktion neu geprüft; jede Übernahme hat einen Rückgängig-Punkt.

**Architekturoptionen (nur Entscheidungsvorlage – nichts davon ist umgesetzt oder aktiviert):**

| Option | Sicherheit / Datenschutz | Kosten | Nutzen |
| --- | --- | --- | --- |
| A Wie heute (Zusammenfassung + Warteschlange) | unverändert E2E; Server kennt nur Kategorien und Zahlen | 0 € | Analyse und Vorbereitung immer; Ausführung beim Öffnen |
| B Erweiterte Zusammenfassung (z. B. Aufgabentitel ohne Inhalt) | neue Datenübertragung – braucht deine ausdrückliche Zustimmung | 0 € | bessere Vorbereitung, weiterhin keine Ausführung |
| C Ein „Arbeitsgerät“ (z. B. altes iPad am Strom, App geöffnet) | unverändert E2E, Schlüssel bleibt auf einem eigenen Gerät | 0 € (vorhandenes Gerät) | Ausführung auch nachts; abhängig von iOS-Hintergrundgrenzen |
| D Allgemeiner Entschlüsselungsschlüssel auf dem Server | **ausgeschlossen** (Vorgabe „kein allgemeiner Entschlüsselungsschlüssel auf dem Server“) | – | – |

Empfehlung (Einschätzung): A beibehalten; C ist der einzige Weg zu mehr Ausführung ohne Abstriche an der
Verschlüsselung. Entscheidung liegt beim Gründer.

## 4. Ab 2.47: erst selbst reparieren, dann eigene KI, dann Claude

| Schritt | Umsetzung |
| --- | --- |
| Reparaturverfahren | `INC_REPARATUR` in `js/incident.js`: Synchronisierung erneut ausführen, Daten erneut speichern und Speicher prüfen, Kennzahlen erneut abrufen, Agent-Status neu abrufen – nur sichere, ohnehin erlaubte Schritte |
| Wirkungsprüfung | nach jedem Verfahren die bestehende Funktionsprüfung (`incidentPruefung`); nur bei bestandener Prüfung „behoben“ mit Vermerk „Interne Reparatur …“; ältere Protokolleinträge zählen danach nicht mehr |
| Schleifenschutz | höchstens 2 Versuche je Störung in 24 h, mindestens 30 Min. Abstand; bei 2× Wiederkehren nach Behebung keine weitere Reparatur derselben Art |
| KI-Analyse | `incidentKiAnalyse`: eigener KI-Worker, nur technische Angaben (`incSafe`), höchstens 3 je Tag, je Störung einmal je Version und Tag; Ergebnis in Anzeige und Reparaturauftrag („zusammenhang“) |
| Claude | erst wenn kein Verfahren vorhanden oder beide Versuche ohne Wirkung waren – und nie bei abgeschalteter Claude-Anbindung (`claudeSchalten`, Mehr › Autonomie) |

Tests: `tests/autonomie-2470.spec.mjs`, `tests/stoerung-datenschutz.spec.mjs`. Abhängigkeitsanalyse: `docs/UNABHAENGIGKEIT.md`.
