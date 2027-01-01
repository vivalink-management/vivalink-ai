# Feste Zielbewertung (ab 2.60.0, 27.12.2026)

Zweck: Die drei Ziele des Gründers (wörtlich in `docs/ENTWICKLUNGSSTAND.md`, Abschnitt „Die drei langfristigen Ziele“)
werden ab 2.60 mit **festen Kriterien, festen Gewichten und Belegen** bewertet, damit Werte über Versionen vergleichbar sind.
Änderungen an Kriterien oder Gewichten nur mit Eintrag unter „Änderungen der Grundlage“ am Ende dieses Dokuments.

## Warum die bisherigen Werte nicht vergleichbar waren
- Bisher geführt (Orientierungswerte bis 2.59): **93 / 74 / 32 %**. Im Bericht vom 27.12. stand dagegen **≈ 90 / 59 / „niedrig“**.
- Ursache der Abweichung: Im Bericht vom 27.12. habe ich (Claude) mich an den ursprünglichen *externen* Einschätzungen
  (90 / 58 / 27 %) orientiert und für Ziel 3 keine Zahl genannt. Die fortgeschriebenen Werte 93 / 74 / 32 habe ich dabei nicht
  verwendet. Beide Reihen waren Schätzungen ohne feste Rechenregel. Das war ein Fehler in der Berichterstattung und keine
  Veränderung des Stands.
- Ab 2.60 gilt nur noch die Rechnung unten. Die alte Reihe wird nicht fortgeschrieben, weil sie keine feste Rechenregel hatte.

## Stufen je Kriterium (unverändert aus E/A/B)
- **E entwickelt**: Code vorhanden und automatisch getestet.
- **A aktiviert**: veröffentlicht bzw. im laufenden Agenten eingeschaltet.
- **B bestätigt**: im echten Betrieb belegt (Lauf, Zähler oder Beobachtung des Gründers).

Werte je Stufe: 0 = nein, 0,5 = teilweise, 1 = ja.

## Rechenregel
- **Ziel 1 und 2:** Kriterienwert = 0,2·E + 0,3·A + 0,5·B. Das Ziel ist der Mittelwert seiner Kriterien. Die Gewichtung
  belohnt Belege im Betrieb stärker als vorhandenen Code („nicht bloß vorbereitet oder simuliert“).
- **Ziel 3:** Anteil der Management-Aufgaben aus der Abhängigkeitsliste (Abschnitt unten), die die eigene KI übernimmt.
  - A (vollständig ersetzbar, im Betrieb nachgewiesen) zählt 1.
  - B (vorbereitet, nicht nachgewiesen) zählt 0,4.
  - C (teilweise) zählt 0,2.
  - D (noch nicht) zählt 0.
- **Getrennt ausgewiesen** werden je Ziel: der Anteil „entwickelt“ (nur E), der Anteil „bestätigt“ (nur B) und der Gesamtwert.

## Bewertung 27.12.2026 (Stand 2.60.0 entwickelt, nicht veröffentlicht)

### Ziel 1 – Nützlicher Management-Assistent (6 Kriterien)
| Kriterium | E | A | B | Wert | Beleg |
|---|---|---|---|---|---|
| Planung | 1 | 1 | 0 | 0,50 | Aufgaben, Fristen und Wochenplan sind veröffentlicht; regelmäßige Nutzung ist nicht belegt |
| Organisation | 1 | 1 | 0,5 | 0,75 | Synchronisierung läuft live (Live-Prüfungen grün); Gedächtnisnutzung nicht gemessen |
| Entscheidungen | 1 | 1 | 0 | 0,50 | Entscheidungsanalyse veröffentlicht; keine belegte echte Entscheidung damit |
| Analysen | 1 | 1 | 0,5 | 0,75 | KI-Analysen im Agenten gezählt und erfolgreich (Messung); Monatsabschluss im Betrieb nicht belegt |
| Überwachung | 1 | 1 | 1 | 1,00 | Agent alle 15 Minuten, Webseite, Stripe und Selbstdiagnose; Läufe belegt |
| Verwaltung | 1 | 1 | 0,5 | 0,75 | E-Mail-Eingang live; Belege und Kundenservice nur als Entwürfe |

**Ziel 1 = 71 %** (entwickelt 100 %, bestätigt 42 %)

### Ziel 2 – Weitgehend autonome Management-KI (6 Kriterien)
| Kriterium | E | A | B | Wert | Beleg |
|---|---|---|---|---|---|
| Handlungsbedarf erkennen | 1 | 1 | 1 | 1,00 | Agent erkennt Störungen, Fristen und Prüflauf-Fehler live |
| Ursachen analysieren | 1 | 1 | 0,5 | 0,75 | KI-Analysen erfolgreich; Ursachen in Codeübungen gefunden, in echten Fehlern noch nicht |
| Lösungen vorbereiten | 1 | 1 | 0,5 | 0,75 | Entwurfs-PRs aus Übungen (z. B. fehler-8, 24.12.); kein echter Fehler über die KI behoben |
| Erlaubte Maßnahmen ausführen | 1 | 1 | 0,5 | 0,75 | Agent 1.21.0 führt innerhalb der Freigaben aus; im Messzeitraum nur 1 eigenständige nicht-technische Arbeit |
| Ergebnis prüfen und lernen | 1 | 0,5 | 0 | 0,35 | Lernregeln vorhanden; keine belegte Wirkung („Wirkung belegt“ = 0) |
| Arbeit ohne eingeschaltete Geräte | 1 | 1 | 1 | 1,00 | Agent arbeitet serverseitig; Läufe belegt |

**Ziel 2 = 77 %** (entwickelt 100 %, bestätigt 58 %)

### Ziel 3 – Nahezu vollständig autonomes KI-Management
Grundlage ist die Abhängigkeitsliste unten (22 Aufgaben): 3 × A, 7 × B, 8 × C, 4 × D.
Rechnung: (3·1 + 7·0,4 + 8·0,2 + 4·0) / 22 = 7,4 / 22.

**Ziel 3 = 34 %** (nur A, also nachgewiesen übernommen: 14 %)

> Prozentwerte sind Ergebnisse dieser Rechenregel aus den genannten Belegen und keine Messung des Nutzens.

## Bewertung 30.12.2026 (2.61.0 veröffentlicht, 2.62.0 entwickelt)
- **Unverändert 71 / 77 / 34 %.** 2.61 ist veröffentlicht (Spalte A für „Fehlererkennung in Prüfläufen“ war bereits als vorbereitet gezählt). Für keine Pflicht liegt bisher ein Beleg im Betrieb (B) vor. 2.62 ist nicht veröffentlicht.
- **Objektiv/subjektiv:** E und A sind objektiv prüfbar (Code und Tests, Veröffentlichung). B ist objektiv, wo es auf Läufen oder Zählern beruht (Überwachung, Agent, Prüfläufe); subjektiv, wo es auf einer Beobachtung beruht (Nutzung durch den Gründer, Wirkung von Maßnahmen). Ab 2.62 liefert der Ablösungsnachweis (`js/abloesung.js`) wöchentliche objektive B-Belege für die Claude-Aufgaben.
- **Programmierung in Ziel 1:** Ziel 1 hat kein Programmierkriterium. Programmierfähigkeit zählt nur in Ziel 3 (Aufgaben 7–10, 20) und dort mit demselben Gewicht wie jede andere Aufgabe.
- **Erläuterung 93/74/32 gegenüber 71/77/34:** `docs/AUFTRAG-262.md`, Abschnitt 7.

## Zwei getrennte Bewertungen je Ziel (ab 2.68.0, Auftrag des Gründers 31.12.2026)
- **B – Nachgewiesener Stand im Echtbetrieb:** die Rechnung oben, **unverändert** (E/A/B-Gewichtung 0,2/0,3/0,5, Ziel 3 über die Abhängigkeitsliste).
- **A – Technischer Entwicklungsstand:** neue, feste Methode (`scripts/zielbewertung-technik.mjs`, Test `tests/zielbewertung-268.spec.mjs`).

### Methode A (technischer Entwicklungsstand)
1. **Feste Fähigkeitsliste je Ziel.** Sie enthält alles, was das Ziel vollständig ausmacht, auch noch nicht Entwickeltes: Ziel 1 hat 14 Fähigkeiten, Ziel 2 hat 13, Ziel 3 die 22 Aufgaben der Abhängigkeitsliste.
2. **Stufe je Fähigkeit:**

   | Stufe | Bedeutung | Wert |
   |---|---|---|
   | 0 | noch nicht entwickelt | 0 |
   | 1 | teilweise entwickelt | 0,2 |
   | 2 | vollständig implementiert | 0,4 |
   | 3 | durch automatische Tests nachgewiesen | 0,6 |
   | 4 | veröffentlicht und funktionsfähig | 0,8 |
   | 5 | im tatsächlichen Betrieb zuverlässig nachgewiesen | 1 |

3. **Nutzen für das Ziel:** 1 gering, 2 mittel, 3 hoch, fest je Fähigkeit.
4. **Rechnung:** Zielwert = Σ(Nutzen · Stufenwert) / Σ Nutzen.
5. **Was nicht zählt:** Neue Funktionen, Programmzeilen oder Tests erhöhen den Wert nur, wenn eine Fähigkeit der festen Liste dadurch eine höhere Stufe erreicht.
   - Es zählt der wesentliche Kern einer Fähigkeit. Eine Erweiterung hebt sie nicht, solange der Kern schon höher steht.
   - Ein nur teilweise erfüllter Kern bleibt auf Stufe 1, z. B. ein Ergebnis ohne Qualitätsprüfung.
6. **Aufwand:** reine Rechnung, kein KI-Aufruf. Änderungen an Liste, Stufen oder Gewichten nur mit Eintrag unter „Änderungen der Grundlage“.

### Bewertung 31.12.2026 (2.68.0 entwickelt; veröffentlicht ist 2.61.0)
„Vorher“ = Stand mit 2.67 (entwickelt), mit derselben Methode bewertet.

| Ziel | technisch vorher | technisch jetzt | Veränderung (Prozentpunkte) | Echtbetrieb (Methode B) |
|---|---|---|---|---|
| 1. Nützlicher Management-Assistent | 83,1 % | 83,1 % | +0 | 71 % |
| 2. Weitgehend autonome Management-KI | 75,9 % | 79,4 % | +3,5 | 77 % |
| 3. Nahezu vollständig autonomes KI-Management | 67,6 % | 67,6 % | +0 | 34 % |

- **Einzige Stufenänderung:** „Arbeitspakete mit eigenständigem, geprüftem Ergebnis selbst bearbeiten“ (Ziel 2, Nutzen 3) steigt von *teilweise entwickelt* auf *durch automatische Tests nachgewiesen*.
  - 2.67 hat Pakete bearbeitet, ohne die Qualität des Ergebnisses zu prüfen.
  - 2.68 prüft sie, nutzt die vorhandenen fertigen Ergebnisse und führt die Stufen bis „Wirkung nachgewiesen“.
- **Nicht gestiegen:** Die Planungslücke im Agenten (1.23.0) ist eine Erweiterung der bereits veröffentlichten Fähigkeit „Geschäftsarbeit bei geschlossener App“ (Stufe 4). Sie hebt den Wert nicht.
- **Warum A deutlich über B liegt:** Viel ist veröffentlicht und funktionsfähig (Stufe 4), aber im Betrieb nicht belegt. Die Lücke zwischen A und B ist die wichtigste Kennzahl für den nächsten Schritt: veröffentlichen, einschalten, belegen.
- **Noch fehlend oder nur teilweise (Stufe ≤ 1):** neue Funktionen entwickeln, Entwicklungsplanung, Veröffentlichen/Bereitstellen (bewusst beim Gründer).

### Bewertung 31.12.2026 (2.69.0 entwickelt; veröffentlicht ist 2.61.0)
„Vorher“ = Stand mit 2.68 (entwickelt), dieselbe Methode, unveränderte Liste, Stufen und Gewichte.

| Ziel | technisch vorher | technisch jetzt | Veränderung (Prozentpunkte) | Echtbetrieb (Methode B) |
|---|---|---|---|---|
| 1. Nützlicher Management-Assistent | 83,1 % | 83,1 % | +0 | 71 % |
| 2. Weitgehend autonome Management-KI | 79,4 % | 79,4 % | +0 | 77 % |
| 3. Nahezu vollständig autonomes KI-Management | 67,6 % | 67,6 % | +0 | 34 % |

- **Keine Stufenänderung.** 2.69 erweitert drei Fähigkeiten, deren Kern schon höher steht oder noch nicht erfüllt ist (Regel 3):
  - „Codefehler über mehrere Dateien“ (Stufe 3): Prüfung fehlender Einträge in Geschwisterlisten ist eine Erweiterung.
  - „Neue Funktionen entwickeln“ (Stufe 1): Der Kern – eine größere Funktion entsteht durch die eigene KI – ist weiterhin nicht gelungen. Ein Werkzeug, das die KI dabei unterstützt, hebt die Stufe erst, wenn ein Versuch gelingt.
  - „Arbeitspakete mit geprüftem Ergebnis“ (Stufe 3): fachliche Prüfung als Erweiterung; Stufe 4 erst mit Veröffentlichung.
- **Echtbetrieb unverändert**, weil nichts veröffentlicht wurde.

## Abhängigkeitsliste A–D (Claude und Gründer, Stand 27.12.2026)
- **A** vollständig ersetzbar und im Betrieb nachgewiesen.
- **B** vorbereitet, aber nicht nachgewiesen.
- **C** teilweise übernommen.
- **D** noch nicht übernommen.

| # | Aufgabe | bisher | Kat. | Begründung / Nachweis | Übergabe |
|---|---|---|---|---|---|
| 1 | Störungsprüfung (2× täglich) | Claude-Aufgabe | A | Agent-Gesundheitscheck und Selbstdiagnose laufen ohne Claude; Läufe belegt | Claude-Aufgabe erst abschalten, wenn 14 Tage ohne Lücke belegt sind und du zustimmst |
| 2 | Überwachung Webseite / Kunden-App | Claude, Agent | A | Agent-Überwachung live | – |
| 3 | Fristen und Wiedervorlagen | Gründer | A | Fristenwächter im Agenten live | – |
| 4 | Technische Wartung (Mo, volle Tests) | Claude-Aufgabe | C | GitHub Actions testen jede Änderung; die Abhängigkeitspflege bleibt bei Claude | – |
| 5 | Fehlererkennung in Prüfläufen | Claude | B | Fehlerkette 1–9 mit Vorprüfung (2.60), nicht veröffentlicht | nach Veröffentlichung beobachten |
| 6 | Fehler einordnen (echt / unzuverlässig / Infrastruktur / Sicherheitssperre) | Claude | B | 2.60 Vorprüfung und Tests; im Betrieb nicht belegt | – |
| 7 | Codefehler beheben (klein, eine Datei) | Claude | C | KI-Entwürfe für Übungen (fehler-8 beim ersten Versuch); kein echter Fehler | Übungsläufe nach Freigabe |
| 8 | Codefehler über mehrere Dateien | Claude | D | fehler-7 zweimal gescheitert; die Verankerung (2.60) ist noch nicht erprobt | – |
| 9 | Neue Funktionen entwickeln | Claude | D | nur kleine Verbesserungsübungen (verbesserung-1) | – |
| 10 | Tests schreiben | Claude | C | Gegentest erzwungen; KI-Tests nur in Übungen | – |
| 11 | Instagram-Entwürfe (wöchentlich) | Claude-Aufgabe | C | Regel-Entwürfe der App (`regel`) seit 2.38; Captions der Claude-Aufgabe weiterhin genutzt | Vergleich 8 Wochen (2.60) |
| 12 | Instagram-Wochenanalyse | Claude-Aufgabe | B | Wochenarbeit der eigenen KI (2.60), nicht veröffentlicht | erst abschalten, wenn der Vergleich gleichwertig ist und du zustimmst |
| 13 | Marketingplanung / Kampagnen | Claude | C | Monatsplan, Meetup-Abdeckung, Prioritäten; Kampagnenideen weiterhin von Claude | – |
| 14 | Unternehmensanalyse / Lagebild | Claude | B | Management-Kreislauf im Agenten, Wochen-Vorbericht; Wirkung nicht belegt | – |
| 15 | Finanzübersicht / Monatsabschluss | Gründer | B | in der App entwickelt; nur mit deinen Eingaben | – |
| 16 | Risiken und Wachstum | Claude | B | Risiko- und Strategiehilfen vorbereitet | – |
| 17 | Entscheidungsvorlagen | Claude | C | Lösungsvergleich im Agenten; strategische Vorlagen noch von Claude | – |
| 18 | Recherche (öffentliche Quellen) | Claude | C | Quellenkatalog vorhanden; Abruf aus; Recherchen bisher von Claude | – |
| 19 | Berichte an den Gründer | Claude | B | Wochen-Vorbericht, Messbericht (2.60) | – |
| 20 | Entwicklungsplanung | Claude | D | nur Verbesserungspotenzial als Vorschlag | – |
| 21 | Veröffentlichen / Bereitstellen | Gründer (Freigabe) | D | bewusst bei dir (Richtlinie); keine Übernahme vorgesehen | – |
| 22 | Kontrolle der Zahlungsdaten (Kontrollabruf) | Workflow, Gründer | C | automatischer Abruf bis 31.01.2027; die Klärung der Herkunft bleibt bei dir | – |

Summe: A 3 · B 7 · C 8 · D 4.

## Bewertung 31.12.2026 (2.70.0 vorbereitet, nichts veröffentlicht)

Methode A unverändert, vorher = 2.69. Keine Fähigkeit hat ihre Stufe gewechselt: Der Versuch „neue Funktion“ (verbesserung-4) ist nur vorbereitet und zählt nicht als Nachweis.

| Ziel | vorher | jetzt | Veränderung | Echtbetrieb |
|---|---|---|---|---|
| 1 | 83,1 % | 83,1 % | +0 | 71 % (unverändert) |
| 2 | 79,4 % | 79,4 % | +0 | 77 % (unverändert) |
| 3 | 67,6 % | 67,6 % | +0 | 34 % (unverändert) |

Fehlende Nachweise je nächster Stufe: `docs/AUFTRAG-270.md` Abschnitt 9.

## Änderungen der Grundlage
- 31.12.2026 (2.68.0): zusätzlich Methode A (technischer Entwicklungsstand) mit fester Fähigkeitsliste, sechs Stufen und Nutzengewichten. Methode B (Echtbetrieb) unverändert.
- 30.12.2026 (2.62.0): keine Änderung der Kriterien oder Gewichte; nur Kennzeichnung objektiv/subjektiv ergänzt.
- 27.12.2026 (2.60.0): Grundlage festgelegt. Die alte Reihe 93/74/32 hatte keine Rechenregel und wird nicht fortgeschrieben.
- 31.12.2026 (2.69.0): keine Änderung der Grundlage. „Vorher“ wird je Entwicklungsabschluss fortgeschrieben (jetzt = Stand 2.68); Liste, Stufen und Gewichte unverändert.
