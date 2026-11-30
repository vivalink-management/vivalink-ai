# Phase 3 – Abschluss: Bestandsaufnahme, Prüfung, Praxistest, Vorschlag Phase 4

Stand: 30.11.2026 · Versionen 2.15.0 (veröffentlicht), 2.16.0 (veröffentlicht nach Freigabe), 2.17.0 (Abschluss, zur Freigabe)

## 1. Was Phase 3 umfasst (Stand nach 2.17)

| Funktion | Stand | Belegt durch |
|---|---|---|
| Antwortqualität: Verlauf/historische Daten, Teilfragen, „Was fehlt“, keine Wiederholung über Chats, Kosten nur mit Rechnung, kostenlos zuerst, Kennzeichnung | ✅ | `qualitaet-2150.spec.mjs` |
| Befund → „💬 Lösung mit KI“ | ✅ | `qualitaet-2150.spec.mjs` |
| Empfehlung → Maßnahme mit Kennzahl, Ausgangswert, Prüftermin | ✅ | `phase3.spec.mjs` |
| Auswertung am Prüftermin; ohne Kennzahl ausdrückliche Erinnerung mit Ja/Unklar/Nein direkt auf der Startseite (2.17) | ✅ | `phase3.spec.mjs` |
| Ergebnis als **Erfahrung** im Gedächtnis (2.17 korrigiert: vorher fälschlich als „Entscheidung“) | ✅ | `phase3.spec.mjs` |
| Monatsrückblick „Was hat gewirkt?“ | ✅ | `phase3.spec.mjs` |
| Wochenbericht einmal je Woche automatisch oben auf der Startseite (2.17) | ✅ | `phase3.spec.mjs` |
| Langzeit-Trends (60–120 Tage) | ✅ | `phase3.spec.mjs` |
| Antworten von Claude/ChatGPT einlesen → Gedächtnis-Vorschläge (als Einschätzung) | ✅ | `phase3.spec.mjs` |
| Arbeitsaufträge und Wochenanalyse für Claude/ChatGPT mit Profil, Verlauf, Erfahrungen, Qualitätsregeln | ✅ | `qualitaet-2150.spec.mjs` |
| Störungsmeldung an Claude (App erkennt → Postfach → Claude-Aufgabe zweimal täglich → Analyse → Korrekturzweig → Rückmeldung) | ✅ | `phase3.spec.mjs`, echter Worker `worker.spec.mjs` |
| Instagram-Veröffentlichung, Modellvergleich | ⏸ zurückgestellt (Gründer) | – |

## 2. Prüfung: Lernt die Management AI aus Entscheidungen, Maßnahmen und Erfahrungen?

Ja – über eine durchgehende, automatisch getestete Kette (ein Test: „Zusammenspiel …“ in `phase3.spec.mjs`):

1. Die KI empfiehlt eine Option → die App schlägt vor, sie als **Maßnahme** zu verfolgen (Kennzahl + Ausgangswert + Prüftermin).
2. Am Prüftermin erscheint die **Auswertung** (mit Kennzahl: Vergleich zum Ausgangswert und zum gleich langen Zeitraum davor; ohne Kennzahl: Selbsteinschätzung).
3. Das Ergebnis wird als **Erfahrung** gespeichert („Hat gewirkt: …“, „Hat nicht gewirkt: …“), mit der Maßnahme verknüpft.
4. Bei der nächsten **Beratung/Analyse** gehen an die KI: Erfahrungen aus Maßnahmen (Freigabe „Aufgaben“), relevante Erinnerungen inkl. Entscheidungen mit Begründung (Freigabe „Gedächtnis“), frühere Empfehlungen aus anderen Chats; Anweisung: Wirksames ausbauen, Unwirksames nicht erneut empfehlen, Widerspruch zu Entscheidungen begründen.
5. Der **Monatsrückblick** fasst zusammen; der **Wochenbericht** erscheint von selbst.

Bei der Prüfung gefunden und behoben (2.17):
- Ausgewertete Maßnahmen wurden als „Entscheidung“ eingeordnet → die KI hätte sie als Entscheidung des Gründers gelesen. Jetzt „Erfahrung“; ältere Einträge werden automatisch richtig eingeordnet.
- Die KI-Wochenanalyse der Claude-Aufgabe galt als „Ziel“ → jetzt „Erkenntnis“ (Einschätzung).
- Der Monatsrückblick hätte bereits gespeicherte Erfahrungen ein zweites Mal vorgeschlagen → aussortiert.
- Fällige Auswertungen konnten von dringlicheren Hinweisen verdrängt werden → ein Platz oben ist reserviert.

Grenzen (ehrlich): Das Lernen ist **Kontext-Lernen** – das Modell selbst wird nicht trainiert; es bekommt bei jeder Frage die passenden Erfahrungen mit. Wie gut Llama 3.3 sie nutzt, prüft die Live-Qualitätsmessung (nur auf ausdrücklichen Start). Wirkungen sind zeitliche Zusammenhänge, keine Beweise.

## 3. Prüfung: Störungskette (erkennen → melden → analysieren → Korrektur vorbereiten)

| Schritt | Prüfung | Ergebnis |
|---|---|---|
| Erkennen | Speicher-, Migrations-, Darstellungs-, Synchronisierungsfehler, gehäufte Laufzeitfehler, Verwaltung > 24 h nicht abrufbar | getestet |
| Nur Anhaltendes | zwei **aufeinanderfolgende** Beobachtungen ≥ 30 min, oder gehäuft (2.17: alte Fehlerzustände zählen nicht) | getestet |
| Melden | über das vorhandene Aufgaben-Postfach, nur technische Angaben, sofort (nicht erst montags) | getestet, auch gegen den echten Worker-Code |
| Speicher voll | Meldung geht trotzdem hinaus (2.17); Kennung je Tag stabil → keine Doppelbearbeitung | getestet |
| Begrenzung | je Störung 1× in 7 Tagen, max. 3/Woche, 1 je 6 h; Rückmeldung entfernt die Meldung sofort | getestet |
| Claude-Aufgabe | 7:37 und 19:37 Uhr; ohne Meldung sofort Ende; mit Meldung: Analyse, Zweig `claude/stoerung-<Kennung>` mit Test, Pull Request, Rückmeldung; vorhandener Zweig → keine zweite Bearbeitung | Ablauf geprüft; erster echter Lauf nach Aktivierung |
| Grenzen | nie Merge, nie Veröffentlichung, keine Bereitstellung, keine produktiven Systeme | in der Aufgabe festgelegt |

Restrisiken: Die App erkennt nur, solange sie geöffnet ist. Zwischen zwei Öffnungen kann eine Störung unbemerkt bleiben. Die Claude-Aufgabe nutzt bei offener Meldung das Claude-Pro-Kontingent; ist es erschöpft, verzögert sich die Bearbeitung (die Überwachung zeigt das an).

## 4. Was behebt die Management AI selbst – und wofür braucht es deine Freigabe?

| Problem | Selbstständig und sicher | Deine Freigabe nötig |
|---|---|---|
| Eindeutige Datenfehler (verwaiste Verweise, ungültige Fristen, exakt doppelte Kennzahl-Einträge) | ✅ automatisch mit Rückgängig-Punkt und Protokoll | – |
| Beschädigte gespeicherte Daten beim Start | ✅ automatisch aus dem letzten Sicherungspunkt, Original aufbewahrt | ältere Sicherungspunkte wählen |
| Synchronisierung vorübergehend gestört | ✅ automatische Wiederholung, Konflikte verlustfrei zusammengeführt | Gerät neu koppeln, wenn der Schlüssel erneuert wurde |
| Verwaltung vorübergehend nicht erreichbar | ✅ Wiederholung mit wachsender Pause | neu koppeln bei widerrufenem Zugang |
| KI-Modell nicht erreichbar, Kontingent erschöpft | ✅ Rückfall auf den lokalen Assistenten | – |
| App-Aktualisierung unterbrochen | ✅ Schutz vor halbem Update | – |
| Fehler im Programmcode | 🟡 Claude analysiert und bereitet Korrektur mit Tests vor (Zweig, Pull Request) | **Veröffentlichung** |
| Fehler im Worker (Server) | 🟡 Claude analysiert, bereitet vor | **Bereitstellung** |
| Supabase, Rork, vivalink.me | ❌ nie selbst | immer |

Fazit: Für Daten- und Verbindungsprobleme ist die App bereits weitgehend selbstheilend. Code- und Serverkorrekturen bereitet Claude vor; die Veröffentlichung bleibt bewusst bei dir. Eine weitere Automatisierung (z. B. automatisches Mergen kleiner Korrekturen) wäre riskant und ist nicht vorgesehen.

## 5. Manueller Praxistest (ein Durchgang, ca. 15 Minuten, iPhone oder iPad)

Voraussetzung: Version 2.17.0 (unter „Mehr“). KI-Einstellungen: KI eingeschaltet, Freigaben „Kennzahlen“, „Aufgaben“, „Gedächtnis“.

1. **Startseite:** Oben die Karte „📊 Dein Wochenbericht“ (einmal je Woche und Gerät). App schließen und neu öffnen → Karte nicht mehr da.
2. **Beratung:** „Wie entwickeln sich die Anmeldungen, und was kostet die beste Maßnahme?“ → beide Teile beantwortet, „Was fehlt:“, Kosten nur mit Rechnung, eine kostenlose Option zuerst.
3. **Historie:** „Wie haben sich die Registrierungen seit Beginn entwickelt?“ → historische Werte und neue App getrennt.
4. **Maßnahme:** Unter einer Beratung „Als Maßnahme verfolgen“ → Ausführen → erscheint unter Aufgaben mit Prüftermin.
5. **Befund:** Auf der Startseite einmal „💬 Lösung mit KI“ und einmal „Monatsrückblick“.
6. **Claude/ChatGPT:** Bei „Aufträge an ChatGPT/Claude“ eine Antwort einfügen → „🧠 Vorschläge fürs Gedächtnis“ → ankreuzen → im Gedächtnis als Einschätzung.
7. **Autonomie:** „Mehr › Autonomie“ → Abschnitt „Störungsmeldungen an Claude“ zeigt „Keine schweren technischen Störungen“.

Nicht manuell nötig: Störungsmeldung, Lernkette, Trends, Erinnerungen (automatisch getestet). Die Erinnerung „Maßnahme selbst einschätzen“ siehst du automatisch, sobald eine Maßnahme ohne Kennzahl fällig ist.

## 6. Vorschlag Phase 4: Intelligenz, Analyse- und Lernfähigkeit, Beratungsqualität (ohne Kosten)

Ziel: Die KI soll nicht nur Regeln befolgen, sondern begründet denken, aus belegten Erfahrungen verallgemeinern und ihre eigene Trefferquote kennen.

| # | Baustein | Wirkung | Kosten / Kontingent | Freigabe |
|---|---|---|---|---|
| 1 | **Erfahrungswissen verdichten:** aus allen ausgewerteten Maßnahmen lokal Regeln ableiten („Erinnerungen am Vortag: 3× wirksam, 0× unwirksam“) und je Frage mitgeben | echtes Lernen über Monate statt Einzelfälle | 0 € (lokal) | nein |
| 2 | **Prognose und Erwartung:** jede Maßnahme mit erwarteter Wirkung (Spanne) anlegen; bei der Auswertung Erwartung vs. Ergebnis vergleichen → **Trefferquote der KI** sichtbar | Beratung wird überprüfbar, Überoptimismus sinkt | 0 € | nein |
| 3 | **Zwei-Schritt-Denken bei wichtigen Fragen:** erst Lage/Hypothesen (kurz), dann Empfehlung – nur bei Beratung, statt des heutigen Nachfasses | bessere Begründungen, weniger Allgemeinplätze | ca. gleich viele Aufrufe wie heute (Nachfass entfällt) | nein |
| 4 | **Lokale Analysen als Werkzeug:** Trendfortschreibung mit Unsicherheit, Saison/Wochentag-Muster, Auslastung je Meetup-Typ – die KI erhält Rechenergebnisse statt rohe Zahlen | Analysen stimmen rechnerisch | 0 € | nein |
| 5 | **Zweitmeinung von Claude für große Entscheidungen** über das vorhandene Postfach (asynchron, Claude Pro) – Ergebnis als Einschätzung neben der Llama-Antwort | höhere Qualität bei strategischen Fragen | 0 € (Abo) | nein |
| 6 | **Bedeutungssuche im Gedächtnis** (Workers-AI-Einbettungen, sehr geringer Verbrauch) | relevantere Erinnerungen auch bei anderen Worten | kostenlos im Kontingent, Worker-Erweiterung | **ja** (Worker) |
| 7 | **Monatliche Qualitätsmessung** (kleines Testset, Kontingentschutz) mit Verlauf | Fortschritt messbar | gering (Kontingent) | ja (Start) |

Empfohlene Reihenfolge: 1 → 2 → 4 → 3 → 5; danach 6 und 7 nach Freigabe. Modellvergleich und Instagram bleiben zurückgestellt.
