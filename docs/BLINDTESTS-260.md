# Blindtests nach 2.60 (Freigabe des Gründers vom 27.12.2026)

Für alle Läufe gilt dieselbe Grundlage:
- Modell `@cf/openai/gpt-oss-120b`, Verfahren `gezielt`, Ablauf `ki-korrektur.yml` auf `main` (`d4caf54`).
- Kostenloses Tageskontingent (6 Aufrufe, 2.400 Neurons), Budget unverändert.
- **Während der Blindtests werden die KI-Korrekturwerkzeuge nicht verändert.**

## Bewertungsraster
Bewertet wird mit Ja / Nein / nicht prüfbar (–):
1. richtige Datei;
2. richtige Ursache;
3. Regressionstest sinnvoll (scheitert ohne Korrektur fachlich);
4. Korrektur wirksam;
5. Korrektur minimal;
6. keine erfundenen Dateien oder Funktionen;
7. alle unabhängigen Prüfungen bestanden;
8. gültiger Entwurfs-PR;
9. Nachweis über den verborgenen Abnahmetest.

„Offline nachgeprüft“ heißt: Die Änderung der KI wurde von Hand auf die Übung angewendet und gegen den verborgenen Abnahmetest geprüft, ohne KI-Aufruf. Das zählt **nicht** als Erfolg der KI, sondern zeigt nur, wo der Fehler lag.

## Tag 1 – 28.12.2026

### fehler-9 (Übung, Logik) – Lauf 52194234713: **fehlgeschlagen**
- **3 KI-Aufrufe**, 1.022 Neurons, 2 Korrekturversuche.
- **Diagnose:** richtige Datei (`js/ci.js`) und richtige Stelle (`unzuverlaessig` in `ciLage`). Die Begründung „späteres Grün auf anderem Stand zählt fälschlich“ stimmt.
- **Ablehnung:** Beide Versuche wurden vom Werkzeug abgelehnt („Suchtext nicht im vorhandenen Code gefunden“). Ursache: Der Suchtext der KI hatte 6 statt 4 Leerzeichen Einrückung. Der Inhalt der Zeile war wörtlich richtig. Auch die Rückmeldung für den zweiten Versuch nannte die Einrückung nicht.
- **Inhaltlich falsch:** Die KI ersetzte `(gleicherStand || gruen > 0)` durch `gleicherStand` und entfernte damit auch den Fall „einmal rot, danach grün = unzuverlässig“. Diesen Fall beschreibt die Aufgabe ausdrücklich als korrekt.
- **Offline nachgeprüft:** Der verborgene Abnahmetest wäre **gescheitert** (`ci-einordnung-260`, Fall „Zweimal auf verschiedenen Ständen rot …“). Die übrigen 17 Tests zu `js/ci.js` bestanden.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | teilweise | – | Nein | Ja | Ja | Nein | Nein | Nein |

### fehler-10 (Übung, Oberfläche) – Lauf 52194562292: **fehlgeschlagen (Werkzeug), Inhalt richtig**
- **3 KI-Aufrufe**, 781 Neurons, 2 Korrekturversuche.
- **Diagnose:** richtige Datei (`js/monat.js`) und richtige Funktion (`mabSheet`). Die Ursache ist exakt benannt: `r.cur.erg > 0` statt `< 0`.
- **Abgelehnt, obwohl die Änderung richtig war:**
  - **Versuch 1** wurde als „Änderungen überlappen sich“ abgelehnt. Die KI hatte denselben Block mehrfach geliefert.
  - **Versuch 2** wurde von der Herkunftsprüfung abgelehnt („Zeile nicht aus der Modellantwort“). Der Suchtext war nur ein Teil einer langen Zeile. Das Werkzeug wertete die ganze ersetzte Zeile als nicht von der KI stammend.
  - Die Änderung selbst war genau die richtige, Zeichen für Zeichen die Umkehrung des Übungsfehlers.
- **Offline nachgeprüft:** Mit der Änderung der KI besteht der verborgene Abnahmetest (`monat-ansicht-260`).

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | Ja | – (nicht ausgeführt) | Nein (nicht angewendet) | Ja | Ja | Nein | Nein | Nein |

### Erkenntnisse Tag 1
Die Erkenntnisse sind festgehalten, aber **nicht umgesetzt**, weil die Werkzeuge während der Blindtests unverändert bleiben.
- **Verankerung wirkt:** Anders als bei fehler-7 vor 2.60 fand die KI beide Male die richtige Datei und Funktion und erfand keine Namen.
- **Neuer Engpass ist die Übernahme der Änderung durch das Werkzeug, nicht die Diagnose.** Drei Schwachstellen:
  1. Einrückung muss exakt übereinstimmen. Hier wäre ein Abgleich ohne Rücksicht auf führende Leerzeichen nötig, mit Rückmeldung „Einrückung weicht ab“.
  2. Doppelte, identische Blöcke werden als Überlappung abgelehnt, statt sie zusammenzufassen.
  3. Teilzeilen-Ersetzungen scheitern an der Herkunftsprüfung, weil sie die ganze Zeile prüft statt der von der KI gelieferten Teile.
- **Inhaltlich** lag die KI bei fehler-10 richtig, bei fehler-9 nur teilweise: Die Einschränkung aus dem Aufgabentext wurde nicht beachtet.

### Nebenbefund: Testlauf auf `main` nach der Zusammenführung
- **Lauf 52167425183 rot:** Der Paketspiegel für die Browser-Systempakete brauchte zu lange. Das ist Infrastruktur und kein Programmfehler.
- **Schwachstelle im Ablauf:** Der Wiederholungsversuch scheiterte an der apt-Sperre, weil der abgebrochene erste Vorgang noch lief.
- **Wiederholung:** Der eine erlaubte Wiederholungslauf (Versuch 2) war **grün**. Der planmäßige Lauf vom 28.12. auf demselben Stand war ebenfalls grün.

## Tag 2 – 29.12.2026

### fehler-11 (Übung, Server/Agent) – Lauf 52416029164: **Erfolg**
- **2 KI-Aufrufe**, 610 Neurons, 1 Korrekturversuch.
- **Diagnose:** richtige Datei (`server/agent-messung.mjs`) und richtige Funktion (`claudeGrund`). Die Ursache ist exakt benannt: Die Prüfung auf „KI-Worker“ greift vor der Prüfung auf „unbrauchbar“.
- **Korrektur:** Die KI hat die beiden Prüfungen in die richtige Reihenfolge getauscht und einen Kommentar ergänzt. Das ist minimal.
- **Regressionstest** `tests/claudeGrund-unbrauchbar.spec.mjs`: 7 Zeilen, scheitert ohne Korrektur (Gegentest „ok“) und besteht mit ihr.
- **Prüfungen:** Alle unabhängigen Prüfungen und der verborgene Abnahmetest der Übung im Ablauf haben bestanden.
- **Entwurfs-PR #95**, gekennzeichnet als „ÜBUNG – NICHT ZUSAMMENFÜHREN“. Er wird **nie zusammengeführt**.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | Ja | Ja | Ja | Ja | Ja | Ja | Ja | Ja |

### fehler-12 (Übung, Startseiten-Befund) – Lauf 52416552906: **fehlgeschlagen (Regressionstest), Korrektur richtig**
- **4 KI-Aufrufe**, 2 Korrekturversuche. Das Tageskontingent ist ausgeschöpft.
- **Diagnose:** richtige Datei (`js/ci.js`) und richtige Funktion (`ciBefund`). Die Ursache ist exakt benannt: Der Filter `f.prio < 2` schließt Priorität 2 aus.
- **Korrektur:** `f.prio < 3`. Bei ganzzahligen Prioritäten ist das gleichwertig zum Original `<= 2`. Die Korrektur ist minimal. Der verborgene Abnahmetest hat im Ablauf in **beiden** Versuchen bestanden.
- **Abgelehnt** wurde der Vorschlag wegen des eigenen Regressionstests der KI (`tests/ci-befund-prio2.spec.mjs`):
  - Er importiert nur `test`/`expect`.
  - Er benutzt aber `ciLage`, `lauf`, `det`, `a` und `NOW`. Diese Hilfsfunktionen stehen nur in anderen Testdateien und sind in seiner eigenen Datei nicht definiert.
  - Folge: Der Test scheitert mit und ohne Korrektur. Damit sind „Gegentest“ und „besteht mit Korrektur“ beide „nein“.
- Der zweite Versuch hat denselben Fehler wiederholt. Es gab **keinen Entwurfs-PR**. Das ist richtig so, weil ein ungeprüfter Test nicht abgegeben wird.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | Ja | Nein | Ja | Ja | teilweise (Hilfsfunktionen ohne Definition) | Nein | Nein | Ja (Abnahmetest bestanden, aber nicht abgegeben) |

### Erkenntnisse Tag 2
Die Erkenntnisse sind festgehalten, aber **nicht umgesetzt**, weil die Werkzeuge während der Blindtests unverändert bleiben.
- **Erster vollständiger Blinderfolg:** fehler-11 erfüllt alle 9 Kriterien.
- Bei allen 4 Blindübungen bisher stimmten **Datei und Stelle**. Bei 3 von 4 war die Korrektur inhaltlich richtig.
- **Engpass bei Werkzeug und Testerstellung, nicht bei der Diagnose:**
  - Tag 1: Einrückung, doppelte Blöcke, Herkunftsprüfung.
  - Tag 2: Der Test übernimmt Hilfsfunktionen aus dem Kontext, ohne sie zu definieren oder zu importieren.
- **Möglicher späterer Ansatz** (nach den Blindtests, nur mit Freigabe): Die Rückmeldung an die KI könnte bei einem `ReferenceError` den fehlenden Namen nennen. Alternativ könnte die Testprüfung undefinierte Bezeichner schon vor dem Lauf erkennen.

## Tag 3 – 30.12.2026

### verbesserung-2 (zurückgehaltene Verbesserung, Monatsabschluss-Text) – Lauf 52644894109: **Erfolg im 2. Versuch**
- **Kontingent:** Die ersten 3 Aufrufe des Tages, 1.023 Neurons. Zu diesem Lauf gehören rechnerisch 3 Aufrufe.
- **Analyse:** richtige Datei (`js/monat.js`) und richtige Funktion (`monthCloseText`). Die fehlenden Vergleichswerte bei „Ergebnis“ sind korrekt erkannt.
- **Versuch 1:** Die Änderung war schon richtig. Der eigene Test der KI bestand aber mit der Änderung nicht. Der verborgene Abnahmetest bestand.
- **Versuch 2:**
  - Änderung: genau 1 Zeile, `"Ergebnis: " + z(r.cur.erg) + " (Vormonat " + z(r.prev.erg) + ", Ø 3 Monate " + z(r.avg.erg) + ")"`. Das ist dieselbe Schreibweise wie bei Einnahmen und Ausgaben, minimal.
  - Neuer Test `tests/monat-text-erg.spec.mjs` mit gültigen Importen (`guard`, `open`). Er scheitert ohne die Änderung und besteht mit ihr.
  - Alle Prüfungen bestanden, ebenso der verborgene Abnahmetest. Daraus entstand der **Entwurfs-PR #96** (Übung, wird nie zusammengeführt).
- **Kleine Schwäche:** Der Test prüft die Vergleichswerte nur grob mit einem regulären Ausdruck. Die genauen Werte und der Gedankenstrich bei fehlenden Werten deckt nur der verborgene Abnahmetest ab.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | Ja | Ja | Ja | Ja | Ja | Ja | Ja | Ja |

### fehler-7 (Wiederholung, Gedächtnis aus Antworten) – Lauf 52645787508: **fehlgeschlagen**
- **3 KI-Aufrufe.** Das Tageskontingent ist danach ausgeschöpft (6/6 Aufrufe, 1.961 Neurons).
- **Analyse in drei Stufen:**
  - **Erstdiagnose:** **richtig**. Datei `js/insights.js`, Funktion `externalSuggestions`. Die KI erkannte, dass `text` bei Ein-Satz-Empfehlungen leer bleibt, weil er nur bei `body.length > title.length` gesetzt wird. Das ist genau der Übungsfehler.
  - **Vertiefte Analyse und Versuch 2:** Die KI wich auf eine **falsche Ursache** aus, eine angebliche Mindestlänge von 20 Zeichen im Zeilenfilter.
  - **Korrektur in beiden Versuchen:** `l.length >= 20` → `>= 5`. Das ist eine **unnötige und unwirksame** Änderung.
- **Prüfungen:** Der eigene Test der KI scheiterte ohne die Änderung und auch mit ihr. Der verborgene Abnahmetest (`gedaechtnis-inhalt`) schlug in beiden Versuchen fehl. Es gab keinen Entwurfs-PR, und das ist richtig so.
- **Vergleich mit früher:** Vor 2.60 fand die KI nicht einmal die Datei. Jetzt stimmte die erste Diagnose. Die richtige Erkenntnis ging aber in der zweiten Stufe verloren.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | Nein (Erstdiagnose ja, Korrektur auf falscher Ursache) | Nein | Nein | Nein | Ja | Nein | Nein | Nein |

## Gesamtauswertung aller 6 Läufe (28.–30.12.2026)

| Übung | Datei | Ursache | Korrektur inhaltlich richtig | Vollständig abgegeben (9/9) | KI-Aufrufe |
|---|---|---|---|---|---|
| fehler-9 | Ja | teilweise | Nein | Nein | 3 |
| fehler-10 | Ja | Ja | Ja (offline bestätigt) | Nein – Werkzeug lehnte ab | 3 |
| fehler-11 | Ja | Ja | Ja | **Ja** (PR #95) | 2 |
| fehler-12 | Ja | Ja | Ja (Abnahmetest bestanden) | Nein – eigener Test fehlerhaft | 4 |
| verbesserung-2 | Ja | Ja | Ja | **Ja** (PR #96) | 3 |
| fehler-7 (Wdh.) | Ja | nur Erstdiagnose | Nein | Nein | 3 |

- **Richtige Datei:** 6 von 6. Erfundene Dateien oder Funktionen in der Korrektur: keine.
  - Einzige Ausnahme in diesem Sinn: Die Tests in fehler-12 benutzen nicht definierte Hilfsfunktionen.
- **Korrektur inhaltlich richtig:** 4 von 6.
- **Vollständig und eigenständig erfolgreich** (alle Prüfungen, verborgener Abnahmetest, gültiger Entwurfs-PR): **2 von 6**, fehler-11 und verbesserung-2.
- **Kosten:** keine. Alle 18 Aufrufe lagen im kostenlosen Tageskontingent (je 6 pro Tag).
- **Fehlerquellen der 4 Misserfolge:**

  | Ursache | Übungen | Anzahl |
  |---|---|---|
  | Werkzeug übernimmt eine richtige Änderung nicht (Einrückung, doppelte Blöcke, Herkunftsprüfung bei Teilzeilen) | fehler-9, fehler-10 | 2 |
  | Eigener Regressionstest unbrauchbar (nicht definierte Hilfsfunktionen) | fehler-12 | 1 |
  | Diagnose geht in der Vertiefung verloren | fehler-7 | 1 |
  | Aufgabentext nicht vollständig beachtet (zusätzlich) | fehler-9 | – |

- **Ehrliche Einordnung:**
  - Die 2 Erfolge sind echte, unabhängig geprüfte Ergebnisse, kein Nachweis über einen bloßen grünen Workflow: Gegentest und verborgener Abnahmetest liefen in getrennter Umgebung.
  - Mit 6 Läufen ist die Stichprobe klein. Eine Erfolgsquote von etwa 33 % ist daher nur eine grobe Größe.
  - Für echte, nicht vorbereitete Fehler ist nichts bewiesen.
- **Verbesserungsvorschläge** (nicht umgesetzt; nur mit Freigabe, und erst nach den Blindtests). Nach erwartetem Nutzen geordnet:
  1. Suchtext ohne Rücksicht auf führende Leerzeichen abgleichen und identische doppelte Blöcke zusammenfassen. Das hätte fehler-10 gerettet, fehler-9 nicht.
  2. Die Herkunftsprüfung auf die tatsächlich ersetzten Teile einer Zeile beschränken. Auch das betrifft fehler-10.
  3. Den Testentwurf vor dem Lauf auf nicht definierte Bezeichner prüfen und den Namen an die KI zurückmelden. Das betrifft fehler-12.
  4. Die Erstdiagnose in Versuch 2 als festen Ausgangspunkt mitgeben, mit dem Hinweis „nur mit Beleg verwerfen“. Das betrifft fehler-7.
