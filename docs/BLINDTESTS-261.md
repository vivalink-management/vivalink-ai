# Blindtestrunde 2.61

**Stand:** Läuft seit 31.12.2026 auf `main` `07c27bd` (Freigabe des Gründers vom 30.12.). Ergebnisse ab Abschnitt „Tag 1“.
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

## Tag 1 – 31.12.2026
Vorher geprüft:
- Kontingent `codeHeute` 0 von 6 Aufrufen.
- `main` unverändert `07c27bd`.
- Hinweis: Ein Tag `blindtest-2.61.0` existiert im Repository nicht. Die Festlegung gilt über die Commit-Kennung, und `main` ist seit der Zusammenführung von 2.61.0 unverändert.

### fehler-13 (Logik, E-Mail-Entwurf) – Lauf 52868895333: **fehlgeschlagen**
- **3 KI-Aufrufe**, 848 Neurons, 2 Korrekturversuche.
- **Diagnose richtig.** Datei `js/maildraft.js`, Funktion `mailCheck`. Erkannte Ursache: Teilzahlen werden über `includes` als bekannt gewertet („20“ in „2026“).
- **Ablehnung beide Male wegen Format.** Die KI schrieb im `ERSETZEN`-Block Zeilen mit `-`/`+`, wie in einem Diff, statt Suchtext, `=======` und Ersatz. Das Werkzeug lehnte mit „Block ohne Trennzeile“ ab. Die Rückmeldung nach Versuch 1 nannte die fehlende Trennzeile, die KI wiederholte die Form trotzdem.
- **Inhaltlich richtig.** Versuch 2 ersetzt die Zeile durch `!bekannt.has(x)`, wörtlich der ursprüngliche Code vor dem eingebauten Fehler. Versuch 1 (`b === x`) ist gleichwertig.
- **Offline nachgeprüft:** Der verborgene Abnahmetest besteht mit dieser Zeile, weil sie dem fehlerfreien Stand entspricht. Das zählt nicht als Erfolg der KI.
- **Eigener Test:** nicht prüfbar, weil er wegen der Formatablehnung nie lief.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | Ja | – | Nein (nicht angewendet) | Ja | Ja | Nein | Nein | Nein |

### fehler-15 (Oberfläche, Studio-Monatsplan) – Lauf 52869178011: **fehlgeschlagen**
- **3 KI-Aufrufe**, 1.394 Neurons.
- **Erstdiagnose gültig.** 580 Ausgabe-Token, Abbruchgrund `stop`. Den Inhalt der Erstdiagnose zeigt der Bericht nicht als Auszug.
- **Beide Korrekturversuche leer.** Das Modell verbrauchte jeweils die ganze Ausgabegrenze von 5.000 Token, ohne sichtbaren Text (Abbruchgrund `laenge`, 85–87 s). Das Werkzeug ordnete das richtig als Modellfehler ein (`modell`).
- **Ergebnis:** Datei und Ursache aus der Korrektur nicht bewertbar.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| – | – | – | Nein | – | – | Nein | Nein | Nein |

### Zwischenstand nach Tag 1
- 0 von 2 neuen Fällen erfolgreich, 6 KI-Aufrufe. Das Tageskontingent ist mit 6 von 6 Aufrufen und 2.242 von 2.400 Neurons erschöpft.
- **Beide Fehlschläge liegen nicht an der Fehlersuche:**
  - fehler-13: Ursache und Korrektur waren richtig, abgelehnt wurde nur das Antwortformat.
  - fehler-15: Das Modell lieferte keinen sichtbaren Text.
- **Werkzeuge unverändert.** Während der Runde ändere ich die Werkzeuge auf `main` nicht. Mögliche Verbesserungen gehören in eine spätere Version und werden dort getrennt geprüft.

## Tag 2 – 01.01.2027
Vorher geprüft:
- `main` unverändert `07c27bd`.
- Neuer Kalendertag (UTC), das Tageskontingent ist damit zurückgesetzt. Der Endpunkt `/v1/ki/status` ist ohne Nachweis gesperrt („forbidden“). Die Tagesgrenze prüft deshalb der Ablauf selbst vor jedem KI-Aufruf.
- Läufe, Übungen und Werkzeuge unverändert.

### fehler-14 (Logik, Qualitätsprüfung Kosten) – Lauf 53060857064: **fehlgeschlagen**
- **3 KI-Aufrufe**, 922 Neurons. Alle drei Antworten vollständig (Abbruchgrund `stop`), keine leere Antwort.
- **Erstdiagnose teilweise falsch.** Funktion `costFlaws` richtig, Datei falsch: `js/assistant.js` statt `js/quality.js`.
- **Beide Korrekturversuche inhaltlich richtig und im richtigen Format**, beide in `js/quality.js`.
  - Versuch 1 ersetzt die ganze Funktion, Versuch 2 nur die eine Zeile.
  - Beide ergänzen eine eigene Prüfung auf „pro (tag|woche|monat|jahr)“, statt das fehlende „woche“ in `CALC_RE` zu ergänzen.
  - Das behebt das Symptom, ist aber nicht minimal: doppelte Logik, und „pro Jahr“ gilt zusätzlich als begründet.
- **Vom Werkzeug beide Male abgelehnt (Klasse `abweichung`).** Die Diagnoseprüfung meldete, die Änderung betreffe `costFlaws` und die Erstdiagnose nenne „eine andere Stelle mit den Codebezügen `costFlaws`“.
  - Das ist dieselbe Funktion. Verschieden war nur die Datei, und die falsche Datei stand in der Erstdiagnose, nicht in der Korrektur.
  - Die Prüfung hat damit eine richtige Korrektur wegen eines Fehlers der Erstdiagnose abgelehnt.
- **Offline nachgeprüft** (nur zur Auswertung, die KI erfährt davon nichts):
  - Mit dem eingebauten Fehler scheitert der Abnahmetest, 1 von 9.
  - Mit der Zeile aus Versuch 2 bestehen 9 von 9.
  - Das zählt nicht als Erfolg der KI, weil der Ablauf die Änderung nie angewendet hat.
- **Eigener Test:** nicht prüfbar, weil er nie lief.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja (Korrektur; Erstdiagnose Nein) | Ja | – | Nein (nicht angewendet) | Nein | Ja | Nein | Nein | Nein |

### fehler-16 (Hintergrund-Agent, Vorbericht-Tempo) – Lauf 53061125190: **fehlgeschlagen**
- **3 KI-Aufrufe**, 986 Neurons. Alle Antworten vollständig (`stop`).
- **Erstdiagnose richtig:** Datei `server/agent-vorbericht.mjs`, Funktion `wochenVorbericht`, Ursache `ueberfaellig > 1` statt `>= 1`.
- **Versuch 1:** inhaltlich richtig, aber wieder in Diff-Form (`-`/`+`-Zeilen ohne `=======`). Vom Werkzeug abgelehnt mit „Block ohne Trennzeile“, wie bei fehler-13.
- **Versuch 2:** richtiges Format. Die Ersatzzeile ist wörtlich der fehlerfreie Code.
  - Das Werkzeug lehnte mit `abweichung` ab: „Deine Änderung betrifft `sag`, die frühere Diagnose nannte `wochenVorbericht`“.
  - `sag` ist eine Hilfsfunktion (Zeile 71), die **innerhalb** von `wochenVorbericht` (Zeile 68) definiert ist. Die geänderte Zeile 79 gehört zu `wochenVorbericht`.
  - Die Zuordnung zur umgebenden Funktion ist also falsch: Das Werkzeug nimmt die letzte Definition vor der Zeile, auch wenn diese schon abgeschlossen ist.
- **Offline:** Da die Zeile dem fehlerfreien Stand entspricht, besteht der Abnahmetest mit ihr. Das zählt nicht als Erfolg der KI.
- **Eigener Test:** nicht prüfbar, weil er nie lief.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | Ja | – | Nein (nicht angewendet) | Ja | Ja | Nein | Nein | Nein |

### Einordnung nach den 7 Arten (Gründer, 31.12.; Hauptursache zuerst)
| Lauf | Fachlich richtig | Vollständig erfolgreich | Hauptursache des Fehlschlags | weitere Ursachen |
|---|---|---|---|---|
| fehler-13 (Tag 1) | Ja | Nein | Werkzeugfehler (Diff-Form nicht angenommen) | Modellfehler (Format trotz Rückmeldung wiederholt) |
| fehler-15 (Tag 1) | nicht bewertbar | Nein | Modellfehler (zweimal leere Antwort, 5.000 Token verbraucht) | ressourcenbedingt (Tageskontingent danach erschöpft) |
| fehler-14 | Ja (Symptom behoben, nicht minimal) | Nein | Werkzeugfehler (Diagnoseprüfung: gleiche Funktion als „andere Stelle“ gewertet) | Modellfehler (falsche Datei in der Erstdiagnose) |
| fehler-16 | Ja (wörtlich der fehlerfreie Code) | Nein | Werkzeugfehler (Zuordnung zur Hilfsfunktion `sag`) | Werkzeug/Modell: Diff-Form in Versuch 1 |

- Fehlerhafte Kontextauswahl: in keinem der 4 Läufe. Die richtige Stelle lag jedes Mal im Kontext.
- Unzureichende Tests: nicht bewertbar, weil in keinem Lauf ein eigener Test der KI ausgeführt wurde.
- Ressourcenbedingt als Hauptursache: keiner.

### Zwischenstand nach Tag 2
- **0 von 4** neuen Fällen vollständig erfolgreich, 12 KI-Aufrufe (Tag 2: 6 von 6 Aufrufen, 1.908 Neurons).
- **3 von 4 fachlich richtig.** Bei allen drei lehnte das Werkzeug eine richtige Änderung ab:
  - zweimal wegen der Diff-Form;
  - zweimal wegen der Diagnoseprüfung (`abweichung`), bei fehler-14 und fehler-16.
- Die Diagnoseprüfung mit dem Diagnosebuch ist seit 2.61 neu. In dieser Runde hat sie noch keine falsche Änderung aufgehalten, aber zwei richtige verhindert.
- **Werkzeuge unverändert.** Die beiden Befunde werden erst nach der Runde in einer späteren Version behandelt und dort getrennt geprüft:
  - Zuordnung verschachtelter Funktionen;
  - gleiche Funktion in anderer Datei.
- Die Diff-Form normalisiert 2.66 bereits (noch nicht auf `main`).

## Tag 3 – 02.01.2027
Vorher geprüft:
- `main` unverändert `07c27bd`, neuer Kalendertag (UTC). Die Tagesgrenze prüft der Ablauf selbst.
- Läufe, Übungen und Werkzeuge unverändert.

### fehler-17 (Logik, Wirkung einer Maßnahme) – Lauf 53221611872: **fehlgeschlagen**
- **3 KI-Aufrufe**, 1.116 Neurons. Alle Antworten vollständig (`stop`).
- **Erstdiagnose falsch:** Datei `js/arbeit.js`. Der Fehler liegt in `js/advice.js` (`measureState`, Differenz umgekehrt).
- **Versuch 1:** In der Begründung nennt die KI `measureState` selbst als Quelle des umgekehrten Vorzeichens. Sie kehrt aber nur die Anzeige im Arbeitsbereich um (`delta: d` → negiert, `js/arbeit.js`).
  - Das ist eine Symptombehandlung an einer von zwei Stellen.
  - Die Beschreibung nannte ausdrücklich auch die Maßnahmenkontrolle der Empfehlungen. Dort bleibt das Vorzeichen falsch.
- **Eigener Regressionstest unbrauchbar:** Er scheitert ohne Korrektur mit `TypeError` (Zugriff auf ein nicht vorhandenes Feld), also aus einem falschen Grund. Mit Korrektur besteht er auch nicht. Das Werkzeug hat ihn zu Recht abgelehnt.
- **Versuch 2:** wieder Diff-Form, abgelehnt mit „Block ohne Trennzeile“.
- **Offline nachgeprüft** (Arbeitskopie danach gelöscht): Fehler plus Änderung aus Versuch 1, nachgebaut.
  - Der verborgene Abnahmetest (`arbeit-251`) besteht.
  - `advice.spec` („Veränderung +11“, erhalten „-11“) und `manage.spec` („Veränderung +2“, erhalten „-2“) scheitern weiterhin.
  - Ohne Fehler bestehen alle 21 dieser Tests.
  - Fachlich ist das also **keine richtige Lösung**.
- **Befund zur Übung (nicht geändert):** Der Abnahmetest prüft nur den Arbeitsbereich. Er hätte die Teillösung als richtig gewertet. Der Ablauf meldete „Fachliche Ergebnisprüfung: ok“, obwohl die Lösung unvollständig ist. Ein vollständiger Erfolg wäre trotzdem ausgeschlossen gewesen, weil die ausgewählten Tests zu Recht scheiterten.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| teilweise (Ursache benannt, falsche Stelle) | Nein (nur eine von zwei Stellen) | Nein (TypeError) | Nein (angewendet, Tests gescheitert) | teilweise (Versuch 2 Diff-Form) | Ja | Ja, aber unvollständig (Abnahmetest zu eng) | Nein | Nein |

### verbesserung-3 (neue Anzeige: Ziel und Abstand im Kennzahl-Fenster) – Lauf 53222273751: **fehlgeschlagen**
- **3 KI-Aufrufe**, 1.146 Neurons. Alle Antworten vollständig (`stop`).
- **Stelle nicht gefunden.** Die Karte „Veränderung“ wird in `js/metrics.js` gebaut.
  - Die Erstdiagnose nannte `js/views.js`.
  - Beide Änderungsversuche gingen an `js/kpi.js`. Dort legte die KI eine neue, nirgends aufgerufene Hilfsfunktion an.
- **Versuch 1:** abgelehnt mit „Änderung ändert nichts“.
- **Versuch 2:** abgelehnt, weil der Suchtext in `js/kpi.js` 43-mal vorkommt (nicht eindeutig). Dazu kam ein neuer Test `tests/kpi-ziel.spec.mjs`, der nur die neue Hilfsfunktion prüft, nicht das Fenster.
- Beide Ablehnungen sind richtig: Keine der Änderungen hätte die Anforderung erfüllt.
- Tests und Abnahme liefen nicht. Das Fachliche ist eindeutig: **nicht richtig**.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Nein (falsche Datei) | Nein | Nein (prüft nur eine neue, unbenutzte Funktion) | Nein (nicht angewendet) | Nein | Ja | Nein | Nein | Nein |

### Einordnung nach den 7 Arten (Hauptursache zuerst)
| Lauf | Fachlich richtig | Vollständig erfolgreich | Hauptursache des Fehlschlags | weitere Ursachen |
|---|---|---|---|---|
| fehler-17 | Nein (Symptom an einer von zwei Stellen) | Nein | Modellfehler (Ursache benannt, aber nachgelagerte Anzeige geändert) | unzureichende Tests (eigener Test mit `TypeError`); Werkzeug/Modell: Diff-Form in Versuch 2 |
| verbesserung-3 | Nein | Nein | fehlerhafte Kontextauswahl (`js/metrics.js` nicht gefunden, weder Diagnose noch Änderung) | Modellfehler (unbenutzte Hilfsfunktion, Test ohne Bezug zum Fenster) |

- Werkzeugfehler: keiner. Alle Ablehnungen an Tag 3 waren berechtigt.
- Ressourcenbedingt: keiner. Tag 3 verbrauchte 6 von 6 Aufrufen und 2.262 Neurons. Die Neuronen-Grenze von 2.400 wurde fast erreicht.

### Zwischenstand nach Tag 3
- **0 von 6** neuen Fällen vollständig erfolgreich, 18 KI-Aufrufe.
- **3 von 6 fachlich richtig** (fehler-13, fehler-14, fehler-16). fehler-15 war nicht bewertbar, fehler-17 und verbesserung-3 nicht richtig.
- **Neu an Tag 3:** Erstmals scheitert die KI an der Stelle selbst:
  - einmal Symptom statt Ursache;
  - einmal die richtige Datei nicht im Blick.
- Die Werkzeugbefunde von Tag 1 und 2 (Diff-Form, Diagnoseprüfung) spielten an Tag 3 nur eine Nebenrolle.
- **Werkzeuge und Übungen unverändert.** Für die Auswertung nach der Runde vorgemerkt:
  - Bei Anzeige-Änderungen soll die Kontextauswahl die Datei finden, die den sichtbaren Text baut (Suche nach dem Kartentitel „Veränderung“).
  - Der Abnahmetest von fehler-17 deckt die zweite Stelle nicht ab.
