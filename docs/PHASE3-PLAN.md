# Phase 3 – Eigenständigkeit und Weiterentwicklung: Bestandsaufnahme und Plan

Stand: 30.11.2026 · Grundlage: Version 2.15.0 (Entwicklungszweig) · Nichts hiervon ist ohne Freigabe des Gründers
produktiv geschaltet, was über sichere App-Verbesserungen hinausgeht. Keine neuen Kosten.

## 1. Bestandsaufnahme (aus dem Code geprüft)

Legende: ✅ funktioniert · 🟡 teilweise vorhanden · ❌ fehlt

| Ziel | Stand | Was es schon gibt (Datei) | Lücke |
|---|---|---|---|
| Technische Probleme selbst erkennen | ✅ | Diagnose, Fehlerprotokoll, Datenprüfung (`diag.js`), Zustand von Synchronisierung und Verwaltung als Befund, Werkzeug „technik“ im KI-Chat | – |
| Technische Probleme selbst beheben | 🟡 | Selbstreparatur Stufe 1 für eindeutige Datenfehler (`manage.js` `autoRepair`), wöchentliche Claude-Aufgabe „technische Wartung“ (Tests, Fehlerbehebung auf eigenem Zweig, Rückmeldung an die Überwachung) | Behebung im Code braucht weiter einen Pull Request und deine Freigabe (bewusst). Fehlerberichte aus der App erreichen Claude nur über die Wartungsaufgabe, nicht sofort. |
| Geschäftliche Probleme proaktiv erkennen | ✅ | Regelmotor mit Befunden (`rules.js`), Kennzahlen-Wächter, Meetup-Auslastung, Verhältnisse echter Kennzahlen, Autonomie-Zyklus (`autonomy.js`) | Regeln sind fest; keine Erkennung schleichender Trends über Monate (nur 7/30 Tage). |
| Konkrete Lösungsvorschläge | 🟡 → ✅ (2.15) | Maßnahmen je Befund (`advice.js`), KI-Beratung mit Struktur; **neu 2.15:** „💬 Lösung mit KI“ an jedem Befund (ein Aufruf, nur auf Tippen, nur mit Freigabe) | Vorschläge der KI landen noch nicht als Maßnahme mit Kennzahl in der Maßnahmenkontrolle. |
| Wirksamkeit umgesetzter Maßnahmen | 🟡 → besser (2.15) | Maßnahmenkontrolle mit Ausgangswert, Prüftermin, Vergleich zum Zeitraum davor (`advice.js`); Ergebnisse gehen ins Gedächtnis (2.14); **neu 2.15:** laufende Maßnahmen mit Zwischenstand in der Datenlage | Auswertung ist ein zeitlicher Zusammenhang, kein Wirkungsnachweis (bleibt so ehrlich). |
| Lernen aus Entscheidungen, Daten, Erfahrungen | 🟡 → besser (2.15) | Gedächtnis mit Arten, Verlauf, Widersprüchen (2.14); **neu 2.15:** ganzer Kennzahlen-Verlauf inkl. historischer Werte, frühere Empfehlungen anderer Chats | Keine automatische Auswertung „was hat bei uns funktioniert“ über alle Maßnahmen hinweg. |
| Individuelle Beratung | 🟡 → besser (2.15) | Profil, Playbook, Gedächtnis, Datenlage; Prüfungen nach der Antwort; **neu 2.15:** vorhandene Mittel, kostenlos zuerst, Kosten mit Rechnung, Teilfragen, „Was fehlt“, Allgemeinplätze | Llama 3.3 bleibt das Modell; die Grenze ist dessen Fähigkeit (Phase 4: Modellvergleich). |
| Wiederkehrende Abläufe automatisieren | 🟡 | Claude-Aufgaben: Instagram-Entwürfe + Wochenanalyse (Mo), technische Wartung (Mo); Autonomie-Zyklus beim Öffnen; Kennzahlen automatisch aus der Verwaltung; Monatsplan im Studio | Veröffentlichung auf Instagram fehlt (Meta-Anbindung, braucht deine Entscheidung). Wochenbericht wird nicht automatisch zugestellt. |
| Zusammenarbeit Management AI ↔ Claude ↔ ChatGPT | 🟡 → besser (2.15) | Arbeitsaufträge (Kopieren nach Claude/ChatGPT), Rückimport von Aufgaben, Claude-Aufgaben über das Aufgaben-Postfach; **neu 2.15:** Arbeitsaufträge enthalten das freigegebene Profil, den Verlauf, Erfahrungen aus Maßnahmen und dieselben Qualitätsregeln | ChatGPT hat keine Schnittstelle ohne kostenpflichtige API – bleibt Kopieren/Einfügen. Antworten von ChatGPT/Claude werden nicht automatisch als Gedächtnis-Vorschläge ausgewertet. |
| Weniger manueller Aufwand | 🟡 | Kennzahlen automatisch, Entwürfe automatisch, Vorschläge statt Eintippen | Siehe Schritte unten. |

## 2. In 2.15 bereits umgesetzt (sicher, ohne Freigabe nötig, getestet)
- Antwortqualität: historische Daten, Teilfragen, „Was fehlt“, Wiederholung über Chats, Allgemeinplätze, Kosten mit Rechnung, kostenlos zuerst mit vorhandenen Mitteln, Kennzeichnung (`js/quality.js`).
- Gleiche Regeln und Grundlagen für Arbeitsaufträge an Claude/ChatGPT und für die wöchentliche Claude-Analyse (diese nutzt denselben Auftragstext).
- „💬 Lösung mit KI“ an Befunden; laufende Maßnahmen in der Datenlage.
- Live-Qualitätsmessung um Verlauf, Teilfragen, Kosten und „Was fehlt“ erweitert (läuft nur auf ausdrücklichen Start).

## 2a. In 2.16 umgesetzt (Freigabe 30.11.2026)
- Schritte 1–4 (siehe Tabelle unten) und Schritt 5 (Störungsmeldung an Claude, kostenlos über das vorhandene Postfach und eine zweimal tägliche Claude-Aufgabe). Schritte 7 und 8 zurückgestellt.

## 3. Nächste Schritte für Phase 3 (Vorschlag, Reihenfolge nach Nutzen/Risiko)

| # | Schritt | Nutzen | Risiko | Kosten | Freigabe nötig? |
|---|---|---|---|---|---|
| 1 | **KI-Vorschlag → Maßnahme:** Aus einer KI-Empfehlung per Tippen eine Maßnahme mit Kennzahl, Ausgangswert und Prüftermin anlegen | Wirksamkeit wird automatisch messbar | gering | 0 € | nein (App) |
| 2 | **Antworten von Claude/ChatGPT einlesen:** eingefügte Antwort → Gedächtnis-Vorschläge (Entscheidungen, Erkenntnisse) und Aufgaben, wie bei der KI-Auswertung eines Chats | weniger Abtippen | gering | 0 € (lokal) | nein |
| 3 | **Monatsrückblick „Was hat gewirkt?“:** alle ausgewerteten Maßnahmen und Kennzahlen-Verläufe zusammengefasst, als Vorschlag fürs Gedächtnis | Lernen über Monate | gering | 1 KI-Aufruf pro Monat (oder lokal) | nein |
| 4 | **Trend-Befunde über Monate:** Regelmotor erkennt schleichende Rückgänge/Anstiege über 60–90 Tage | frühere Warnung | gering | 0 € | nein |
| 5 | **Fehlerbericht an Claude sofort:** schwere technische Fehler legen automatisch eine Wartungsaufgabe im Aufgaben-Postfach an (statt bis Montag zu warten) | schnellere Behebung | mittel (Worker-Postfach wird genutzt, keine Änderung nötig) | 0 € | ja (Verhaltensänderung der Wartung) |
| 6 | **Wochenbericht zustellen:** fertiger Bericht als Hinweis beim Öffnen am Montag, optional über die Claude-Aufgabe als Text | weniger Nachsehen | gering | 0 € | nein |
| 7 | **Instagram-Veröffentlichung** über die Meta-Schnittstelle | großer Zeitgewinn | mittel (öffentlich sichtbar) | 0 € | ja (Konto, Anmeldeweg) |
| 8 | **Modellvergleich (Phase 4)** mit dem bestehenden Qualitäts-Testset, nur kostenlose Workers-AI-Modelle | ggf. bessere Beratung | gering | Kontingent (mit Schutz) | ja (Live-Messung, Wechsel) |

Grundsätze bleiben: Geschäftliche Entscheidungen, Veröffentlichungen, Zahlungen und Änderungen an produktiven Systemen
nur mit Freigabe; alles andere wird automatisch getestet (Chromium und WebKit, iPhone und iPad).
