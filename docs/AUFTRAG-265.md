# Auftrag 2.65.0 – Problemlösen statt Kontrollen, V1/V2 umgesetzt, Festschreibung abgesichert (Zweig `claude/vivalink-ai-2-65`)

Stand: 30.12.2026. Nicht zusammengeführt, nicht veröffentlicht. Der Zweig baut auf 2.64 auf (2.64 → 2.63 → 2.62). Er wird erst nach deren Freigabe und Veröffentlichung und nach der ausdrücklichen Freigabe des Gründers zusammengeführt.

## 1. Freigaben und laufende Arbeit (§1)

- **2.62 / 2.63 / 2.64:** nicht zusammengeführt. Die Bedingungen sind noch nicht erfüllt: Die Blindtestrunde 2.61 läuft bis 04.01.
- **Stand der PRs am 30.12.:**
  - #98 und #99: Tests und Sicherheitsprüfung grün, ohne Konflikte.
  - #100: Sicherheitsprüfung grün, Tests liefen noch.
- **Reihenfolge nach dem 04.01.:**
  1. #98, dann Seiten- und Live-Prüfung, VL Test (Symbol unverändert);
  2. #99 mit Agent 1.22.0 über den bestehenden Bereitstellungsweg, Recherche-Probe;
  3. #100;
  4. danach 2.65.
- **Unverändert:** Blindtests, Übungs-PRs (nie zusammenführen), `KI_KORREKTUR_AUTO` aus.

## 2. V1–V4 (§2)

| Nr. | Entscheidung | Umgesetzt | Beleg |
|---|---|---|---|
| V1 | genehmigt unter Bedingungen | **ja** (30.12.): Die Wartungsaufgabe liest die Actions-Läufe, statt selbst alle Tests auszuführen. Bei Auffälligkeiten springt Claude ein. | 27 geplante Testläufe in 30 Tagen; größter Abstand 28,6 h |
| V2 | genehmigt unter Bedingungen | **ja** (30.12.): Version und Gesundheit prüfen Selbstdiagnose und Wächter. Neu: Fehlendes, Veraltetes und Widersprüchliches wird erkannt (Abschnitt 3). | 15 von 15 roten Selbstdiagnose-Läufen waren echte Befunde, 0 Fehlalarme |
| V3 | nicht genehmigt | **nein**: Häufigkeit bleibt 4× täglich. Vorbereitung in Abschnitt 8. | – |
| V4 | genehmigt nach Funktionsprüfung | **noch nicht wirksam**. Kein Code nötig: Das Routing (`server/agent-auftrag.mjs`) leitet `meetup_ort` und `startregion_markteinfuehrung` an die eigene Recherche, sobald sie bereitgestellt und eingeschaltet ist. Wettbewerb bleibt bei Claude (keine freigegebene Quelle). | wartet auf Agent 1.22.0, Schalter und Funktionsprüfung |

Die tatsächlichen Änderungen an den Claude-Aufgaben stehen mit Rückweg in `docs/CLAUDE-AUFGABEN-AENDERUNGEN.md`.

## 3. Fehlende, veraltete und widersprüchliche Ergebnisse (V1/V2)

**`scripts/selbstdiagnose.mjs`**
- Testergebnis auf `main`:
  - fehlt → Störung;
  - älter als 30 h → Hinweis;
  - älter als 54 h → Störung.
- Agent meldet „ok“, aber der letzte Lauf ist älter als 45 Minuten oder unbekannt → widersprüchlich (Störung).
- Agent ohne Version → Störung.
- Wächter fehlt, ist älter als 14 h oder rot → Störung.
- Die Grenzwerte liegen über den gemessenen Verzögerungen von GitHub: Tests 28,6 h, Selbstdiagnose 18,4 h, Wächter 10,8 h.

**`.github/workflows/agent-waechter.yml`**
- Prüft umgekehrt, ob die Selbstdiagnose läuft (älter als 30 h = Fehler).
- Gegenseitige Überwachung ohne zusätzliche Berechtigung.

**Ursachenkatalog:** drei neue Einträge.

**Tests:** `selbstdiagnose-265`. Ein Probelauf gegen die echten Systeme ergab keine neuen Fehlalarme.

## 4. Programmierfähigkeit (§4, §5)

### 4.1 Folgeänderungen ganzheitlich (`scripts/ki-folgen.mjs`)

Bis 2.64 erkannte die Prüfung nur Aufrufe in einer Zeile. Jetzt wendet sie den Vorschlag im Speicher auf die ganze Datei an und vergleicht die Definitionen vorher und nachher. Dabei berücksichtigt sie:
- mehrzeilige Parameterlisten und Aufrufe;
- Pfeilfunktionen;
- `import`/`export` mit Alias und Namensraum;
- entfernte Exporte;
- globale Werte;
- Gültigkeitsbereiche (Modul oder globales Skript).

Wenn der Kontext nicht passt, greift die alte zeilenweise Prüfung.

**Messung am echten Repository (deterministisch, reproduzierbar mit `node scripts/ki-folgen-messung.mjs <arbeitskopie> 25`):**

| eingebauter Bruch (je 25) | zeilenweise (2.64) | ganzheitlich (2.65) |
|---|---|---|
| Funktion umbenannt | 25 | 25 |
| Pflichtparameter ergänzt | 22 | 23 (die 2 übrigen sind keine Brüche: Aufrufer übergeben schon genug) |
| Export entfernt | **0** | **25** (alle durch echtes Laden in Node als Ladefehler bestätigt) |

- **Fehlblockaden:** 0 in den letzten 150 Commits (65 mit Code) und 0 in 17 Übungen. Es gibt keine Anpassung an bekannte Übungen.

### 4.2 Aus Fehlversuchen lernen (`scripts/ki-reparatur.mjs`)

**Keine Wiederholung erfolgloser Ansätze**
- Jeder Vorschlag bekommt einen Fingerabdruck: geänderte Zeilen aller Dateien, Leerraum vereinheitlicht.
- Ist ein neuer Vorschlag identisch mit einem fachlich gescheiterten, gibt es keinen Testlauf. Die KI erfährt, woran er scheiterte, und darf es mit dem verbleibenden Aufruf anders versuchen.
- Gleiche Programmänderung mit anderen Tests ist **keine** Wiederholung, etwa nach einem fehlerhaften eigenen Test.

**Fehler aus 2.64 behoben**
- Wurde ein Vorschlag wegen fehlender Folgeänderungen zurückgewiesen, endete der Lauf, statt den dritten Aufruf für eine Überarbeitung mit Testergebnis zu nutzen.
- Die Gegenprobe ist belegt: Ohne die Korrektur scheitert der erweiterte Test (3 erwartet, 2 erhalten), mit ihr besteht er.

**Tests:** `ki-wiederholung-265` und der erweiterte Kreislauftest in `ki-folgen-264`.

**Ehrliche Einordnung**
- In den bisherigen echten Läufen kam kein identischer Wiederholungsvorschlag vor. Die Sperre ist vorbeugend, ihr Nutzen ist nur durch Tests belegt.
- Der behobene Abbruch dagegen hätte jeden Lauf getroffen, in dem die Folgeänderungsprüfung anschlägt.

### 4.3 Entwicklungskreislauf (§5)
Der Kreislauf blieb unverändert vollständig:
- Störung erkennen und einordnen;
- Erfahrung und Diagnosebuch nutzen;
- Vorschlag;
- Selbstprüfung, Folgeänderungen, Wiederholungssperre;
- isolierter Test;
- Bewertung;
- Entwurfs-PR.

Es gibt keine automatische Zusammenführung und keine Aufgaben, die nur weitere Aufgaben erzeugen.

## 5. Blindtest-Sicherheit (§9, `scripts/ki-festschreibung.mjs`)

**Vorabprüfung vor der regulären Nutzung**
- `festVorabPruefen` läuft in der normalen Testsuite (Pull Request mit voller Historie) gegen die echte Datei. Zusätzlich gibt es `node scripts/ki-festschreibung.mjs pruefen`.
- Eine Festschreibung, die nicht besteht, kann also nicht unbemerkt auf `main` gelangen.
- Geprüft wird:
  - Stand vorhanden und Vorgänger von HEAD;
  - Prüfsumme des Ablaufs **am Stand und an HEAD** (sonst wäre die Runde sofort ungültig);
  - jede Übung am Stand vorhanden;
  - Modell in der festen Modellliste des KI-Workers am Stand;
  - KI-Worker-Version am Stand;
  - Stand höchstens 60 Tage alt, Runde höchstens 45 Tage.

**Zur Laufzeit zusätzlich:** Altersgrenze des Standes aus dem Vergleich der GitHub-API. Fehlt das Datum oder stimmt der gemeinsame Vorgänger nicht, ist die Runde ungültig. Der festgeschriebene Code läuft mit den Rechten des heutigen Ablaufs, darum ist ein sehr alter Stand vor späteren Sicherheitskorrekturen ausgeschlossen.

**Nachweis je Auftrag:** Runde, Übung, Stand, `main`, Modell, Verfahren, KI-Worker und Prüfsumme stehen im Protokoll und in der Zusammenfassung. Ergebnisse lassen sich so eindeutig zuordnen.

**Angriffsfälle in einem echten git-Repository:**
- Seitenzweig- oder Fremd-Commit;
- unbekannte Kennung, Kurzkennung;
- Ablauf nach dem Stand geändert, falsche Prüfsumme;
- fehlende Übung, fremdes Modell, andere Version;
- zu alter Stand, zu lange oder abgelaufene Runde.

Alle Fälle werden abgelehnt (`ki-festschreibung-265`).

**Unverändert:**
- Keine Festschreibung ist angelegt.
- Runde 2.61 bleibt unverändert.
- Es gibt keine neuen Rechte.

## 6. Geschäftliche Arbeit (§6)

**Neu: Vorbewertung der Erfolgskontrolle**
- Bei jeder fälligen Maßnahme mit Kennzahl bewertet die App aus den echten Messwerten vor:
  - wirksam;
  - nicht wirksam;
  - unklar (bestehender Trend, keine Richtung oder kein neuer Wert).
- Grundlagen sind die Veränderung, der Vergleich mit dem gleich langen Zeitraum davor und die Datenlage („wenige Daten“).
- Festgehalten wird erst nach dem Tipp des Gründers. Es gibt keine neue Berechtigung, nichts wird erfunden, und ohne Daten lautet das Ergebnis „unklar“.
- Das Ergebnis fließt wie bisher als Erfahrung in künftige Empfehlungen ein: Unwirksames wird nicht erneut empfohlen.
- Der Gründer muss nicht mehr selbst beurteilen, sondern nur noch bestätigen.
- Tests: `vorbewertung-265` (Desktop, iPhone, iPad). Bildschirmfotos auf iPhone und iPad geprüft.

**Nicht gemacht, weil es Scheinaktivität wäre:**
- automatisches Übernehmen von Arbeitspaketen (wäre eine neue Berechtigung);
- Meetup-Vorbereitungen ohne Termin;
- Finanzübersichten ohne Daten.

## 7. KI-Kapazität (§7)

- **Gespart ohne zusätzliche Kosten:**
  - Wiederholungen kosten keinen Testlauf mehr.
  - Zurückweisungen wegen Folgeänderungen verbrauchen den dritten Aufruf nicht mehr nutzlos.
  - Entfernte Exporte werden vor dem Testlauf erkannt statt erst im Testlauf.
- **Keine neuen Modelle, keine höheren Grenzen.** Die Tagesgrenzen bleiben: 6 Aufrufe und 2.400 Neurons für Code, 7.200 Neurons insgesamt, höchstens 3 Läufe.
- **Nicht gemacht:** Modellwechsel. Der letzte Vergleich (2.53) spricht weiter für gpt-oss-120b. Ein neuer Vergleich kostet Kontingent und wäre ohne neue Fälle nicht aussagekräftig.

## 8. Claude-Ablösung (§8) und Vorbereitung V3

| Pflicht | Kategorie | Begründung |
|---|---|---|
| Wöchentliche vollständige Tests (Wartung) | technisch ersetzt, nicht nachgewiesen | Actions „Tests“ mit Belegen; Umstellung seit 30.12., Nachweis nach 2 Wochen ohne verpasste Störung |
| Versions- und Gesundheitsabgleich (Wartung) | technisch ersetzt, nicht nachgewiesen | Selbstdiagnose und Wächter mit Belegen; nach Zusammenführung 2.65 auch Fehlendes und Veraltetes |
| Recherche Meetup-Ort / Startregion | teilweise ersetzt | Code fertig (1.22.0), nicht bereitgestellt |
| Recherche Wettbewerb / Marketingkonzept | nicht ersetzt | keine freigegebene Quelle |
| Störungsprüfung (Analyse gemeldeter Störungen) | teilweise ersetzt | Agent erkennt alle 15 Minuten; Analyse und Korrektur noch bei Claude |
| Codekorrekturen | nicht ersetzt | Blindtests laufen, Ergebnis ab 04.01. |
| Instagram-Entwürfe | nicht ersetzt | Blindurteile fehlen |
| Korrektur bei Wartungsbefund | nicht ersetzt | – |

**Vollständig ersetzt und nachgewiesen:** derzeit keine Pflicht.

**Wichtigste verbliebene Abhängigkeit:** Codekorrekturen. Dafür ist in 2.65 konkret gebaut:
- Abschnitt 4: höhere Erfolgschance je Lauf;
- Abschnitt 5: künftige Blindrunden laufen sicher auf festem Stand, ohne Veröffentlichungen zu blockieren.

**V3 vorbereitet, ohne Überwachungslücke.** Die Reduktion von 4× auf 2× täglich wird erst vorgeschlagen, wenn über mindestens 14 Tage gilt:
1. Jede vom Agenten erkannte Störung hat binnen 6 h eine Analyse der eigenen KI (Agent-Protokoll).
2. Claude hat in dieser Zeit keine Störung gefunden, die die eigene KI übersehen hat. Die Zählung läuft in der Claude-Rückmeldung mit: „neu gefunden: ja/nein“.
3. Kein Notaus, kein Wächter-Ausfall.

Bis dahin bleibt die Aufgabe unverändert. Der Rückweg ist trivial (Takt zurücksetzen).

## 9. Zielbewertung (feste Methode, `docs/ZIELBEWERTUNG.md`)

**Unverändert 71 / 77 / 34 %.** Alles Neue ist entwickelt (E), aber nicht veröffentlicht oder im Betrieb belegt.

- **Ziel 1 – Assistent:** 71 %. Die Vorbewertung der Erfolgskontrolle stärkt „Lernen aus Ergebnissen“ erst nach Veröffentlichung und echten Maßnahmen.
- **Ziel 2 – weitgehend autonom:** 77 %. Folgeänderungen, Wiederholungssperre und Fehlerbehebung verbessern die Programmierung; bestätigt erst durch echte Läufe.
- **Ziel 3 – nahezu vollständig autonom:** 34 %. V1 und V2 sind umgesetzt, aber erst nach dem Nachweiszeitraum A-fähig. Danach steigen zwei Pflichten von B auf A.

## 10. Datumsfehler zum Monatsende (gefunden am 31.12. durch den vollständigen Testlauf)

**Befund**
- Am letzten Tag eines Monats hat der laufende Monat keinen freien Planungstermin mehr.
- Die Studio-Demo der Testversion plante dann alle Beiträge in den Folgemonat. Die Ansicht zeigte aber den leeren laufenden Monat, und der Test `testversion` scheiterte.
- Betroffen ist auch `main` (2.61) und 2.62–2.64. Gegenprobe: Der Zweig 2.64 scheitert am 31.12. ebenso.

**Korrektur**
- Die Demo springt zum Monat des ersten neuen Beitrags. Das betrifft nur `test-build/demo.js`, die produktive App bleibt unverändert.
- Neuer Regressionstest mit festem Datum 31.12.2026. Gegenprobe: ohne Korrektur rot.

**Folge:** Der nächtliche Testlauf auf `main` am 31.12. scheitert voraussichtlich in diesem Test. Die Selbstdiagnose meldet das, und das ist ein echter Befund. Die Korrektur kommt mit 2.65 auf `main`. Bis dahin tritt der Fehler nur an Monatsenden auf.

## 11. Prüfungen

- Vollständiger lokaler Lauf `npm run test:local` am 31.12.: 2533 bestanden, 2 fehlgeschlagen, 236 übersprungen (Tests gegen den echten Worker laufen in GitHub Actions). Die beiden Fehlschläge im Einzelnen:
  - `ki-reparatur` (Kreislauf): Ich hatte während des Laufs committet, dadurch änderte sich HEAD. Einzeln wiederholt: bestanden.
  - `testversion`: echter Datumsfehler, siehe Abschnitt 10; behoben und einzeln wiederholt bestanden (15/15).
- `check:sensitive` sauber; `check-syntax`: Version 2.65.0 einheitlich.
- WebKit läuft nur in GitHub Actions.

**Verbleibende Risiken**
- Bestandene automatische Tests sind keine Garantie für echte Geräte.
- Die Wirkung von V1 und V2 ist erst nach zwei Wochen Betrieb belegt.
- Die ganzheitliche Folgeänderungsprüfung kennt keine dynamischen Aufrufe (`obj[name]()`, `window[name]`). Diese bleiben unerkannt.
- Die Vorbewertung ist eine Einschätzung aus zeitlichem Zusammenhang, kein Ursachenbeweis.
