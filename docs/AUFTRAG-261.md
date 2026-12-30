# Entwicklungsauftrag 2.61.0 – Korrekturwerkzeuge, Tests, Ursachenanalyse, Blindtests, Geschäftsarbeit (30.12.2026)

**Stand:** Entwickelt und getestet auf dem Entwicklungszweig. **Nicht zusammengeführt, nicht veröffentlicht.**
- Freigabe des Gründers vom 30.12.2026: die vier Verbesserungen der Korrekturwerkzeuge und die Absicherung des apt-Wiederholungsschritts.
- Kein neuer Worker. Agent 1.21.0 und KI-Worker 1.6.0 bleiben unverändert; es ist keine Worker-Bereitstellung nötig.

## 1. Korrekturwerkzeuge (§1) – `scripts/ki-antwort.mjs`, `scripts/ki-analyse.mjs`
| Verbesserung | Verhalten | Weiterhin abgelehnt (mit Test) |
|---|---|---|
| **Einrückung** | Ein Suchtext, der nur in den führenden Leerzeichen abweicht, wird angenommen, wenn er eindeutig ist und alle Zeilen gleich verschoben sind. Die Ersetzung übernimmt die Einrückung des Originals. Eine einzelne Zeile nur ab 25 Zeichen. | mehrdeutige Fundstellen, ungleich verschobene Zeilen (mit Hinweis „Einrückung exakt übernehmen“), Tab/Leerzeichen-Mischung, kurze Einzelzeilen, anderer Inhalt |
| **Doppelte Blöcke** | Wortgleiche doppelte Änderungsblöcke werden zusammengefasst, mit Vermerk im Protokoll. | widersprüchliche Blöcke für dieselbe Stelle, überlappende Blöcke |
| **Herkunft** | Die Herkunftsprüfung gilt den von der KI gelieferten Teilen. Ersetzt die KI nur einen Teil einer langen Zeile, zählt der unveränderte Rest als Original. | eingeschleuste neue Zeilen (z. B. `fetch(...)`), Teilstücke unter 8 Zeichen, manipulierte Datentypen |
| **Abnahme-Leck geschlossen** | Die Ausgabe des verborgenen Abnahmetests ging bisher in die Rückmeldung an die KI. Jetzt steht sie nur noch im Protokoll (`abnahmeAusgabe`). | – (Test: die KI-Rückmeldung enthält keinen Abnahmetext) |

Alle Prüfungen sind auch mit absichtlich fehlerhaften und manipulierten Eingaben getestet: `tests/ki-werkzeug-261.spec.mjs` (15 Tests).

## 2. Testerstellung (§2) – `scripts/ki-testumfang.mjs`
- **Sichtbarkeitsprüfung vor dem Testlauf.** Sie erkennt Namen, die der Test benutzt, aber weder importiert noch im Browser-Teil verfügbar sind. Ein Beispiel ist eine App-Funktion, die im Node-Teil aufgerufen wird, wie bei fehler-12 (2.60).
  - Die KI bekommt konkret genannt, welcher Name wo fehlt, und den richtigen Weg (`page.evaluate((x) => f(x), wert)`).
  - Ein fehlerhafter eigener Test wird von einer fehlerhaften Korrektur getrennt: **Er widerlegt die Diagnose nicht**, und die Programmänderung bleibt im nächsten Versuch erhalten.
- Über alle bestehenden Testdateien gibt es **0 Fehlmeldungen** (Test).
- **Regeln im Auftrag:**
  - jede Testdatei eigenständig;
  - keine App-Funktionen im Node-Teil;
  - minimaler Regressionstest.

  Die Regelgrenze ist als gemeinsame Konstante 1.600 Zeichen festgelegt.
- **Unverändert:** Der Regressionstest muss ohne die Korrektur fachlich scheitern und mit ihr bestehen (Gegentest). Bestehende Tests und Abnahmekriterien sind nicht abgeschwächt.

## 3. Ursachenanalyse (§3) – `scripts/ki-diagnosebuch.mjs`
- **Diagnosebuch je Lauf:** Hypothese, berührte Programmstellen, Ergebnis (bestätigt / widerlegt / offen). Es steht der KI ab dem zweiten Versuch als „Diagnosebuch (deine bisherigen Hypothesen, mit Ergebnis)“ zur Verfügung.
- **Abweichung von einer nicht widerlegten Diagnose nur mit Beleg:** Die KI muss eine Zeile `VERGLEICH:` mit Bezug auf den Code liefern. Ohne Beleg wird der Versuch als „Diagnose ohne Beleg“ abgelehnt. Das war die Ursache bei fehler-7.
- **Die Erstdiagnose gilt nicht als gesetzt:** Sie wird nur durch einen fachlich gescheiterten Test widerlegt. Ein technischer Fehler, ein gescheiterter Gegentest oder ein fehlerhafter eigener Test widerlegt sie nicht.
  - Eine ohne Beleg verworfene Diagnose bleibt als „verworfen ohne Beleg – nicht getestet“ sichtbar.

## 4. Funktionsentwicklung im geschützten Ablauf (§4)
- Der Ablauf über `verbesserung-N` und Entwicklungsaufträge (2.56) ist unverändert.
- Neu ist die Übung **verbesserung-3**: eine funktionale Erweiterung mit verborgenem Abnahmetest (§5).
- Ergebnisse sind nur Entwurfs-PRs. Es gibt keine automatische Zusammenführung oder Veröffentlichung.

## 5. Blindtests (§5) – `docs/BLINDTESTS-261.md`
- **6 neue zurückgehaltene Fälle:** 2 Logikfehler, 1 Oberfläche, 1 Hintergrund-Agent, 1 Abhängigkeit über mehrere Dateien, 1 funktionale Erweiterung.
  - Jeder Abnahmetest wurde lokal geprüft: Er scheitert mit dem Fehler aus fachlichem Grund und besteht ohne ihn.
- **Ein Kandidat wurde ersetzt.** Er lag außerhalb der für die KI erlaubten Pfade und wäre unlösbar gewesen. Die Berechtigungen wurden nicht erweitert.
- **Wiederholungen** von fehler-7, fehler-10 und fehler-12 werden getrennt bewertet und zählen nicht zu den ≥ 60 %.
- **Ausgeführt ist noch nichts.** Die Läufe sind erst nach der Zusammenführung möglich, verteilt auf 5 Tage innerhalb des kostenlosen Kontingents.

## 6. Automatische Korrekturkette (§6) – `js/ci.js`
- **Neu:**
  - kein doppelter Auftrag, wenn zu derselben Fehlerkennung schon einer läuft oder wartet;
  - kein Auftrag ohne ausreichendes Kontingent: Tagesgrenze der Läufe und mindestens 3 freie Code-Aufrufe. Die Grenzen werden nur gelesen, nie erhöht;
  - beim automatischen Start ist ein unbekanntes, unvollständiges oder manipuliertes Kontingent ein Grund zum Abwarten.
- **Bestehend (2.60):** Infrastruktur, bereits behoben, nicht reproduzierbar, unzuverlässiger Test, Sicherheitssperre, gleiche Fundstelle, offener Entwurfs-PR, zwei erfolglose Versuche.
- **`KI_KORREKTUR_AUTO` bleibt aus.** Ein Test prüft, dass der Schalter nur als Repository-Variable wirkt und im Ablauf nicht gesetzt ist.
- Tests: `tests/ci-kette-261.spec.mjs`.

## 7. Geschäftsarbeit (§7)
**Prüfung der Instagram-Wochenarbeit (2.60), ehrlich:**
- **Eigenständig:** Bewertung offener Entwürfe, Wiederholungsprüfung, Veröffentlichungsplan, Prioritäten und Verbesserungen. Rein lokal, ohne KI, nachvollziehbar.
- **Nicht eigenständig:** Die Wochenarbeit **schreibt keine Beiträge**.
  - Eigene Entwürfe entstanden bisher nur für Meetup-Anlässe (Ankündigung, Erinnerung, Rückblick).
  - Alle übrigen Texte kamen von Claude oder ChatGPT, durch Kopieren und Einfügen oder über die Claude-Aufgabe.
- **Ergebnisqualität:** nicht messbar. Bis heute gibt es keine ausgewerteten Beiträge (Wirkung „Daten unzureichend“), und der 8-Wochen-Vergleich hat noch keine belastbare Datenbasis.
- **Ohne Nachbearbeitung nutzbar?** Nicht belegt. Rückblicke enthalten absichtlich `[BITTE ERGÄNZEN]`, und jede Freigabe trifft der Gründer.

**Neu in 2.61: Beiträge mit der eigenen KI schreiben** (`js/insta-ki.js`; Studio › „Freie Termine füllen“ › „Mit eigener KI schreiben“).
- Derselbe Auftrag wie für Claude und ChatGPT, geschickt an den eigenen KI-Worker (kostenloses Kontingent, Budget unverändert).
- **Grenzen:**
  - höchstens 2 Termine je Durchgang;
  - Nachrichten unter der Grenze des Workers; zuerst werden die ältesten „bisherigen Beiträge“ weggelassen, Regeln und Fakten werden nie gekürzt;
  - nur Beiträge für angefragte Termine werden übernommen;
  - dieselbe Faktenprüfung wie bisher;
  - Ergebnis sind **nur Entwürfe**: nichts wird freigegeben, veröffentlicht oder gesendet.
- **Geschätzter Verbrauch:** etwa 250–450 Neurons je Durchgang (Schätzformel des Workers: rund 15.000 Zeichen Auftrag und bis zu 1.500 Antwort-Token, je nach Modell), bei einem Tagesbudget von 7.200.
- Ohne eingeschaltete KI bleibt der bisherige Weg; die Meldung nennt ihn.
- In der Wochenarbeit zählen diese Entwürfe als „eigene KI“. Dadurch wird der Vergleich mit der Claude-Aufgabe aussagekräftig.
- **Nicht nachgewiesen:** Wie gut der eigene KI-Worker schreibt. Getestet ist nur die Abwicklung mit einer Attrappe. Die echte Qualität zeigt sich erst im Vergleich über mehrere Wochen.

**Bewusst nicht umgesetzt:**
- **Stadtfeld je Beitrag** für das gemeinsame Konto „vivalink.meetups“. Dafür ist eine Datenformat-Änderung (SCHEMA, Migration, Rückbau) nötig, besser als eigene Version.
- **Nachfrage je Stadt, Altersgruppe und Thema.** Dafür braucht es eine Erweiterung der Kennzahl-Abfrage in Supabase, also eine gesonderte Freigabe.

Übrige Arbeitspakete (Unternehmensanalyse, Meetup-Planung, Aufgaben, Strategie, Finanzen, Risiken, Entscheidungsvorlagen): **in dieser Version unverändert.**

## 8. Offene Punkte aus 2.60
| Punkt | Stand 2.61 | Begründung |
|---|---|---|
| Autonomie-Messung | teilweise | Messbericht vorhanden; Geschäftsaufgaben weiter „nicht getrennt erfasst“ |
| Eigenständig erledigte Geschäftsaufgaben | teilweise | neu: Entwürfe durch die eigene KI; Wirkung nicht belegt |
| Instagram-Qualität | teilweise | Vergleich eigene KI ↔ Claude jetzt möglich; keine Daten |
| Internet-Recherche | nicht umgesetzt | Abruf bleibt aus (neue externe Empfänger nur mit Freigabe) |
| Lernen | teilweise | Diagnosebuch (Programmierung); geschäftliche Wirkung ohne Daten |
| Claude-Abhängigkeiten senken | teilweise | Ersatzwege unten; nichts abgeschaltet |
| Ressourcen | vollständig (für diese Version) | keine neuen Agent-Anfragen; apt-Wiederholung abgesichert |
| Kopierbarer Autonomiebericht | vollständig (2.60) | Messbericht kopierbar |
| Wiederkehrende Hinweise bündeln | vollständig (2.60) | `agGruppenSchluessel`; Wirkung auf dem Gerät erst nach Veröffentlichung sichtbar |
| Einheitliche Zielbewertung | vollständig | feste Rechenregel `docs/ZIELBEWERTUNG.md`, unverändert angewendet |
| Kontrollabruf bis 31.01.2027 | **nicht prüfbar in dieser Sitzung** | liegt im privaten Repository; diese Sitzung hat darauf keinen Zugriff. Stand laut 2.60-Bericht: verlängert, Kostenbremse 100 Läufe pro Monat |

## 9. Claude-Abhängigkeiten: Ersatzwege (§9)
**Regel:** Abgeschaltet wird erst nach belegter, zuverlässiger Übernahme und mit Zustimmung des Gründers. **In 2.61 ist nichts abgeschaltet.**

| # (ZIELBEWERTUNG) | Aufgabe | Ersatzweg | Nachweis, der fehlt |
|---|---|---|---|
| 1 | Störungsprüfung | Agent-Gesundheitscheck und Selbstdiagnose | 14 Tage ohne Lücke |
| 4 | Technische Wartung | GitHub Actions; Abhängigkeitspflege offen | eigener Ablauf für Abhängigkeitspflege (nicht vorhanden) |
| 5/6 | Fehler erkennen und einordnen | Fehlerkette und Vorprüfung (2.60/2.61) | Betrieb nach Veröffentlichung |
| 7 | kleine Codefehler | KI-Korrektur mit 2.61-Werkzeugen | Blindtestrunde 2.61 (≥ 4/6) |
| 8 | Fehler über mehrere Dateien | Diagnosebuch und Verankerung | fehler-17 und Wiederholung fehler-7 |
| 9 | neue Funktionen | Verbesserungsablauf | verbesserung-3 |
| 10 | Tests schreiben | Sichtbarkeitsprüfung und Gegentest | Blindtestrunde 2.61 |
| 11 | Instagram-Entwürfe | **neu:** eigene KI schreibt Entwürfe (2.61) | Vergleich über mehrere Wochen ≥ gleichwertig |
| 12 | Instagram-Wochenanalyse | Wochenarbeit (2.60) | Vergleich über mehrere Wochen |
| 13, 14, 16, 17, 19 | Marketing, Lagebild, Risiken, Entscheidungen, Berichte | Agent-Kreislauf, Vorbericht, Lösungsvergleich | belegte Nutzung und Wirkung |
| 18 | Recherche | Quellenkatalog (Abruf aus) | Freigabe des Abrufs |
| 20, 21 | Entwicklungsplanung, Veröffentlichen | bleibt beim Gründer bzw. Claude | bewusst keine Übernahme |

## 10. Zuverlässigkeit und Ressourcen (§10)
- **apt-Wiederholung (freigegeben)** in `scripts/ci-systempakete.sh`.
  - **Vor dem 2. Versuch:**
    1. Die ganze Prozessgruppe des 1. Versuchs wird beendet (TERM, danach KILL).
    2. Es wird gewartet, bis kein apt- oder dpkg-Prozess mehr läuft.
    3. Es wird gewartet, bis alle 4 Sperrdateien frei sind.
    4. Dann folgen `dpkg --configure -a` und `apt-get clean`.
  - Bleibt die Paketverwaltung belegt, gibt es **keinen** 2. Versuch, sondern eine klare Infrastruktur-Meldung.
  - Höchstens 2 Versuche mit 6 Minuten Grenze; das Gesamtbudget bleibt unter der Schrittgrenze.
  - Getestet mit Attrappen und mit einem echten Hintergrundprozess. Gegenprobe: ohne Gruppenabbruch lebt der Prozess weiter.
  - Tests: `tests/ci-261.spec.mjs`.
- **Keine Budgets erhöht:** KI 7.200 Neurons pro Tag, Code-Aufrufe 6 pro Tag, Korrekturläufe 3 pro Tag.
- **Neuer Verbrauch nur auf Knopfdruck:** „Mit eigener KI schreiben“ nutzt das bestehende KI-Tagesbudget.
- **Widerspruch gefunden, nicht geändert:** `server/agent-wrangler.toml` enthält `KI_TOKEN_ABLAUF = "2027-01-10"`. Laut Eintrag vom 22.12.2026 in `docs/ENTWICKLUNGSSTAND.md` ist das neue KI-Token aber bis **22.03.2027** gültig.
  - Vermutlich ist das Datum in der Konfiguration veraltet. Dann erinnert der Agent zu früh an eine Erneuerung.
  - Das ist ohne Wirkung auf den Betrieb. Ein abgelaufenes Token verhindert nur neue Worker-Versionen.
  - Korrigieren lässt es sich nur über eine Agent-Bereitstellung, also mit deiner Freigabe. Das gültige Ablaufdatum kannst nur du in Cloudflare ablesen.

## 11. Sicherheit
- Keine Abschwächung von Prüfungen. Die neuen Toleranzen haben jeweils Ablehnungstests für Mehrdeutigkeit, Widerspruch und Manipulation.
- Das Abnahme-Leck ist geschlossen (§1).
- Keine neuen Rechte, Geheimnisse, Kosten oder externen Empfänger. Erlaubte Pfade der KI unverändert.
- `KI_KORREKTUR_AUTO` aus. Not-Aus, `main-schutz` und Verschlüsselung unverändert.
- Keine Änderung an Rork, Supabase, der Kunden-App, Kontoeinstufungen, der 39,95-€-Frage oder dem VL-Test-Symbol. Die Übungs-PRs bleiben unzusammengeführt.

## 12. Zielbewertung (feste Regel, `docs/ZIELBEWERTUNG.md`)
- 2.61 ist **nicht veröffentlicht**. Nach der Rechenregel ändert sich daher kein bestätigter Wert:
  - **Ziel 1: 71 %**
  - **Ziel 2: 77 %**
  - **Ziel 3: 34 %**

  Das ist unverändert gegenüber 2.60.
- Steigen können die Werte erst mit Belegen: Blindtestrunde ≥ 60 %, Wochen-Vergleich Instagram, Betrieb der Fehlerkette.
