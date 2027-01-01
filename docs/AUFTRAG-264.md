# Auftrag 2.64.0 – Entkoppelte Blindtests, Folgeänderungen, Recherche im Einsatz, Wartungsablauf (Zweig `claude/vivalink-ai-2-64`)

Stand 30.12.2026. Entwurfs-PR, **nicht zusammengeführt, nicht veröffentlicht**.

Der Zweig baut auf 2.63.0 auf (PR #99, der wiederum auf 2.62.0 / PR #98 aufbaut). Er enthält deshalb deren Commits und wird erst nach ihnen zusammengeführt.

Kein Server wurde verändert: Agent 1.22.0 (aus 2.63) bleibt der Stand, KI-Worker 1.6.0 unverändert. Keine neuen Berechtigungen, keine neuen Quellen oder Empfänger, keine Kosten.

Die drei Claude-Aufgaben und die laufende Blindtestrunde 2.61 sind unverändert. `KI_KORREKTUR_AUTO` bleibt aus.

## 1. Freigaben und laufende Arbeit (§1)

**PR #98 (2.62.0)**
- Alle Prüfungen grün, Kopf `2467bd5`.
- Zusammenführung erst nach dem letzten Blindlauf (04.01.).

**PR #99 (2.63.0 + Agent 1.22.0)**
- Sicherheitsprüfung grün; die Testprüfung lief bei Redaktionsschluss noch.
- Zusammenführung erst nach ordnungsgemäß veröffentlichter und geprüfter 2.62.0, gemäß den Bedingungen aus §1.

**Ablauf nach jeder Veröffentlichung (geplant)**
1. Pages-Version prüfen.
2. Live-Prüfungen.
3. VL Test aktualisieren (Symbol unverändert).
4. Agent über den bestehenden Bereitstellungsweg: erst Probe, dann Bereitstellung.
5. Gesundheitsprüfung.
6. Bei 1.22.0 zusätzlich die Funktionsprüfung der Recherche (Abschnitt 6).

**Blindtests:** unverändert auf `main` / `07c27bd`.

| Tag | Termin | Übungen |
|---|---|---|
| 1 | 31.12. 00:15 UTC | fehler-13, fehler-15 |
| 2 | 01.01. | fehler-14, fehler-16 |
| 3 | 02.01. | fehler-17, verbesserung-3 |
| 4 | 03.01. | fehler-10, fehler-12 |
| 5 | 04.01. | fehler-7 |

## 2. Blindtests von Veröffentlichungen entkoppeln (§3)

**Problem.** Der Korrekturablauf darf nur von `main` aus mit Rechten laufen. Die OIDC-Bindung gilt nur für `main` und diese Workflow-Datei. Eine Runde blockierte deshalb bisher jede Veröffentlichung, weil sie einen unveränderten Stand von `main` braucht.

Einen beliebigen Commit mit Rechten auszuführen ist ausgeschlossen.

**Lösung: festgeschriebener, vorher geprüfter Stand.**
- Neu: `scripts/ki-festschreibung.mjs` und der Schritt `stand` in `scripts/ki-korrektur-ablauf.mjs`.

**So funktioniert es**
1. Eine Runde wird in `scripts/ki-uebung/festschreibung.json` festgeschrieben.
2. Sie gelangt nur per Pull Request mit Freigabe nach `main` und durchläuft dort den normalen Schutz.
3. Die Datei enthält:
   - Runde;
   - Stand (vollständiger Commit);
   - Übungen;
   - Modell;
   - Verfahren;
   - Prüfsumme der Workflow-Datei;
   - KI-Worker-Version;
   - Ablaufdatum.
4. Jeder Lauf prüft mit dem Code von **`main`** (nicht mit dem des alten Stands):
   - Ist die Übung festgeschrieben? Wenn nicht, läuft alles wie bisher auf `main`.
   - Stimmt die Form?
   - Ist die Runde abgelaufen?
   - Stimmen Modell und Verfahren genau?
   - Ist die Workflow-Datei unverändert (Prüfsumme)?
   - Stimmt die KI-Worker-Version?
   - Liegt der Stand auf `main`, ist also ein Vorfahre von `main`? Abfrage über die Vergleichs-API.
   - Hatte der Stand einen erfolgreichen „Tests“-Lauf auf `main`?
5. Ist alles erfüllt, holen alle Aufträge genau diesen Stand: Vorschlag 1 und 2, Abgabe, und die isolierten Testaufträge über `needs.*.outputs.stand`.
6. Bei jeder Abweichung gilt: „Runde ungültig“, Abbruch. Es gibt nie einen Rückfall auf `main`.

**Warum das sicher ist**
- Keine neue Berechtigung. Die Workflow-Rechte sind unverändert.
- Nur bereits geprüfte Commits von `main`.
- Die Zuordnung ist von der KI aus unsichtbar. Die Abnahmetests bleiben verborgen.
- Modell, Verfahren, Werkzeug und Version sind festgeschrieben. Eine Vermischung führt zum Abbruch.
- Keine zusätzlichen Kosten.

**Grenzen (ehrlich)**
- `ki-korrektur.yml` darf während einer Runde nicht geändert werden, sonst wird die Runde ungültig. Absicht: Das Werkzeug soll sich nicht mitten in der Runde ändern.
- Wird der KI-Worker neu bereitgestellt, endet die Runde ebenfalls.

**Runde 2.61** bleibt unverändert. Es wurde **keine** `festschreibung.json` angelegt. Die Funktion wirkt erst nach Freigabe von 2.64.

**Anlegen einer künftigen Runde**
1. `node scripts/ki-festschreibung.mjs entwurf <runde> <stand> <übungen> <modell> <verfahren> <ki-version> <bis>`
2. Dann einen Pull Request zur Freigabe anlegen.

**Tests:** `ki-festschreibung-264`, 6 Fälle, darunter abgelaufen, Modellwechsel, geänderter Ablauf, Stand nicht auf `main` und fehlende Testläufe.

## 3. Programmierung (§4): Folgeänderungen über Dateigrenzen

**Ausgangslage.** Die eigene KI verändert meist eine Datei. Ändert sie Namen oder Parameter einer Funktion, die andere Dateien aufrufen, entsteht ein neuer Fehler. Die Tests merken das nur zufällig.

**Neu: `scripts/ki-folgen.mjs`** – deterministisch, ohne KI.

Blockiert wird:
- Eine entfernte oder umbenannte Funktion wird in unveränderten Dateien weiter aufgerufen.

Ein Hinweis entsteht:
- Die Funktion hat neue Pflichtparameter, aber Aufrufstellen übergeben weniger Argumente.
- Ergänzungen der Argumentliste werden erkannt.
- Bei mehrzeiligen Aufrufen und Spread-Argumenten bleibt die Lage „unbekannt“. Es wird nichts geraten.

**Einsatz an zwei Stellen**
1. **Im vertrauenswürdigen Vorschlagsauftrag**, vor dem Testlauf.
   - Ein Vorschlag, der Aufrufer bricht, geht sofort zur Überarbeitung zurück. Das spart einen isolierten Testlauf.
   - Die Aufrufstellen kommen in den Kontext des nächsten Versuchs, geschwärzt und je ±6 Zeilen.
   - Nur Programmdateien der Komponentenkarte werden erfasst; gesperrte Bereiche bleiben gesperrt.
   - Dafür ist kein zusätzlicher KI-Aufruf nötig.
2. **In der Selbstprüfung** (`anwendenIn`) als zweite Absicherung.

**Messung (ehrlich)**
- Alle 17 Fehlerübungen (Lösungen rückwärts angewendet): 0 Blockaden.
- Letzte 150 Commits (63 mit Programmänderungen): 0 Fehlblockaden, 0 Fehlhinweise.
- **Die Übungen messen diese Fähigkeit nicht.** Keine enthält eine Signaturänderung. Die Wirkung ist deshalb nur über den Kreislauf-Test belegt, nicht über Blindtests.
- Neue Übungen eigens für diese Prüfung habe ich nicht angelegt, um keine Überanpassung an bekannte Muster zu erzeugen.

**Kreislauf-Test mit echter App und KI-Attrappe**
1. Versuch 1 benennt `instaWocheHtml` um, ohne den Aufrufer in `js/studio-view.js` anzupassen.
2. Der Vorschlag wird ohne Testlauf zurückgewiesen.
3. Der zweite KI-Aufruf enthält die Aufrufstelle.
4. Versuch 2 ändert beide Dateien und geht zum Test.

**Aufgabenzerlegung**
- Bereits vorhanden sind zweistufige Analyse, gezielte Nachforderung und Diagnosebuch.
- Neu ist die mechanische Rückkopplung bei Folgeänderungen.
- Eine zusätzliche KI-Planungsstufe habe ich nicht eingebaut. Sie kostet je Auftrag einen Aufruf aus dem Kontingent (6/Tag). Die Messung 2.63 („sparsam“) zeigt, dass Zusatzstufen kaum etwas sparen. Erst die Blindtestergebnisse zeigen, wo die KI scheitert.

**Tests:** `ki-folgen-264` (6 Fälle).

## 4. Wartungsablauf 1–8 (§5): Bausteine und verbliebene Claude-Abhängigkeit

| Schritt | Bausteine (ohne Claude) | Claude noch nötig? |
|---|---|---|
| 1 Erkennen | Wächter (Actions), Selbstdiagnose, Störungsmeldungen der App, Agent-Gesundheit, CI-Einordnung (`ci-einordnung`) | nein (Wächter 191/0, Tests 80/13 belegt) |
| 2 Ursache | `ki-analyse`, Ursachenkatalog `js/ursachen.js`, Diagnosebuch, KI-Worker-Analyse | ja, bei unbekannten Fehlern, solange Blindtests unbelegt sind |
| 3 Relevanz/Dringlichkeit | `js/loesung.js` (Dringlichkeitsklassen), Priorität im Reparaturauftrag, Kontingentprüfung | nein |
| 4 Sichere Lösung | Selbstreparatur der App (sichere Verfahren), `ki-reparatur` mit Sperrbereichen | ja, für Codekorrekturen |
| 5 Test | isolierte Testaufträge ohne Rechte, Selbstprüfung, Folgeänderungsprüfung (neu), Testumfang | nein |
| 6 Bewerten | `risikoBewerten`, Zweitbewertung, verborgene Abnahme (nur Übungen) | teilweise: echte Fehler haben keine Abnahme |
| 7 Prüfbarer Vorschlag | Entwurfs-PR über `abgeben` (nie Merge) | nein |
| 8 Wirkung nach Freigabe | Wirkungsprüfung der App nach Reparatur, Ablösungsnachweis, Funktionsprüfung Recherche (neu) | nein |

**Verbliebene Claude-Abhängigkeiten im Code**
- Meldung unbekannter Störungen über das Postfach. Sie greift erst, wenn die eigene KI nicht reicht.
- Claude-Kanal für Agent-Aufträge (Recherche, Analyse).
- Die drei geplanten Claude-Aufgaben.

Nichts davon ist abgeschaltet. Vorschläge dazu stehen in Abschnitt 7.

**Gezielte Testauswahl (neu, §9):** `node scripts/tests-fuer-aenderung.mjs [basis]`
- Wählt Tests nach geänderten Funktionen, Modulnutzung und HTML-Zeilen (dann mit Layoutprüfung).
- Kerndateien verlangen die vollständige Prüfung: Synchronisierung, Tresor, Speicher, Service Worker, Versionsstellen, Testkonfiguration, Abläufe.
- Nur Zwischenprüfung. `npm run test:local` bleibt vor jedem Pull Request Pflicht.
- Beispiel Recherche-Änderung: 36 von 190 Testdateien. Alle, die ich von Hand als betroffen bestimmt hatte, waren dabei.
- Tests: `tests-auswahl-264`.

## 5. Geschäftliche Arbeit (§6)

**Erledigt (in 2.64)**
- Recherche-Ergebnisse fließen in Analysen, Entscheidungsvorlagen und Arbeitspakete (Abschnitt 6).
- Finanz-Arbeitspakete erzeugen keinen Kopierauftrag an Claude mehr. Sie nennen die eigene Datenrecherche oder sagen ehrlich, dass sie fehlt.
- Herkunft korrigiert: Eigene Recherche erschien bisher in Entscheidungsvorlagen als „Recherche von Claude“.
- Fachfehler behoben: Bei der Wirtschaftslage stand der Ortshinweis „Öffnungszeiten vor Ort bestätigen“.

**Vorbereitet**
- Funktionsprüfung der Recherche für die Zeit nach der Bereitstellung.
- Festschreibung künftiger Blindrunden.

**Braucht Freigabe**
- Zusammenführung 2.62, 2.63 und 2.64.
- Agent-Bereitstellung 1.22.0.
- Recherche-Schalter.
- Welche ablösbaren Pflichten Claude abgeben darf.

**Empfehlung:** Nach der Bereitstellung von 1.22.0 Recherche einschalten und eine Finanzfrist eintragen. Dann entsteht der Bedarf „Wirtschaftslage“ automatisch, und die Funktionsprüfung zeigt den ganzen Weg.

Nicht gemacht, weil es Scheinaktivität wäre:
- keine erfundenen Meetup-Vorbereitungen;
- keine Finanzübersicht ohne Daten;
- keine Fristen ohne Quelle.

## 6. Recherche (§7): Nutzung und Funktionsprüfung

**Lücke gefunden.** Agent 1.22.0 speichert die Wirtschaftslage (Inflation, Einlagezins) als gemeinsames Wissen. Die App nutzte sie aber nirgends: keine Entscheidung, kein Arbeitspaket, keine Finanzansicht. Das wäre „Recherche ohne Nutzen“ gewesen.

**Behoben**
- Finanzansicht: Rahmenkarte „Rahmen: Wirtschaftslage“, eingeklappt. Sie verändert keine Zahlen und keine Prognose und erscheint nur, wenn ein Ergebnis vorliegt.
- Entscheidungsvorlagen: Bei Preis-, Kosten-, Budget- oder Zinsfragen erscheint die Wirtschaftslage mit Herkunft und Aktualität.
- Arbeitspakete: Finanzbefunde verweisen auf die vorhandene Recherche.

**Funktionsprüfung** (Mehr › Autonomie › Eigene Weiterentwicklung › „Funktionsprüfung Internetrecherche“)
- Schritte: Agent erreichbar → Schalter an → Ergebnis eingegangen → Kennzeichnung (Quelle, Sicherheit, Stand) → aktuell und vollständig → genutzt (Finanzen, offene Entscheidungen, Arbeitspakete).
- Status je Schritt: ok, offen oder Fehler.
- Die Prüfung ruft nichts ab und braucht keine Serveränderung. Sie funktioniert also mit dem vorliegenden Agent 1.22.0.

**Nach der Bereitstellung von 1.22.0**
1. Workflow „Recherche-Probe“: Sind die vier Quellen erreichbar und plausibel?
2. Gesundheitsprüfung: Version 1.22.0.
3. Gründer schaltet die Recherche ein.
4. Nach dem nächsten Agentenlauf mit Finanzbezug muss die Funktionsprüfung „bestanden“ zeigen.

**Tests:** `recherche-nutzung-264` (4 Fälle, iPhone, iPad, Desktop) und die Layoutprüfung mit Bildschirmfotos (Finanzen/Rahmen, Funktionsprüfung).

## 7. Claude-Ablösung (§8): einzeln prüfbare Vorschläge

Nichts davon ist umgesetzt. Jeder Vorschlag ist einzeln freizugeben. Die Belege zeigt die App unter Mehr › Autonomie.

| Nr. | Vorschlag | Ersatz (läuft bereits) | Was entfällt nicht |
|---|---|---|---|
| V1 | Wöchentliche Wartung: Schritt 3 (vollständige Tests) streichen | Actions „Tests“ bei jedem Push (80/13 in 29 Tagen) und Selbstdiagnose | Schritte 4–6 (Versionsabgleich, Gesundheit, Korrektur) bleiben |
| V2 | Wöchentliche Wartung: Schritte 4/5 (Version, Gesundheit) streichen | Wächter (191/0) und Live-Prüfung nach jeder Veröffentlichung | Korrektur bei Befund |
| V3 | Störungsprüfung von 4× auf 2× täglich | Agent erkennt Störungen alle 15 Minuten; Claude analysiert nur Gemeldetes | Analyse und Korrekturvorschlag |
| V4 | Agent-Rechercheaufträge an Claude nur noch für Arten ohne eigene Quelle | eigene Recherche (nach Bereitstellung und Einschalten) | Wettbewerb und Marketingkonzept bleiben bei Claude |

- Nicht ablösbar sind derzeit: Codekorrekturen (Blindtests unbelegt) und Instagram-Entwürfe (Blindurteile fehlen).
- Doppelarbeit: V1 und V2 vermeiden, dass Claude wöchentlich wiederholt, was Actions ohnehin bei jedem Push prüft.

## 8. Ressourcen (§9)

- **Testauswahl** (Abschnitt 4): spart vollständige Zwischenläufe. Die Pflichtprüfung bleibt.
- **Folgeänderungsprüfung vor dem Testlauf:** spart bei solchen Fehlern einen isolierten Testlauf und gibt dem nächsten Versuch passenden Kontext ohne zusätzlichen KI-Aufruf.
- **Festschreibung:** Blindrunden blockieren Veröffentlichungen nicht mehr. Das spart Wartezeit, keine Kosten.
- **Pflichtprüfungen:** unverändert vollständig. Es gab keine neuen Dienste und keine Kosten.

## 9. Zielbewertung (feste Methode, `docs/ZIELBEWERTUNG.md`)

**Unverändert 71 / 77 / 34 %.**

Alles Neue ist nur *entwickelt*: Die Kriterienwerte stehen bereits auf E = 1, und A und B ändern sich erst mit Veröffentlichung und Betrieb.

- **Ziel 1 – Assistent:** 71 %. Recherche in Finanz- und Entscheidungsvorlagen verbessert „Entscheidungen“ und „Analysen“ erst nach Aktivierung.
- **Ziel 2 – weitgehend autonom:** 77 %. Folgeänderungsprüfung und Funktionsprüfung sind entwickelt. Bestätigung folgt erst über echte Korrekturläufe und die Bereitstellung.
- **Ziel 3 – nahezu vollständig autonom:** 34 %. V1–V4 würden nach Freigabe und Nachweis Abhängigkeiten von B auf A heben. Heute ist keine davon nachgewiesen abgegeben.

## 10. Prüfungen

- `npm run test:local`: **2507 bestanden, 0 fehlgeschlagen**, 236 übersprungen (Tests gegen den echten Worker, laufen in GitHub Actions).
- Gezielte Läufe während der Arbeit:
  - KI-Ablauf: 66 bestanden;
  - Recherche und Layout: 65 bestanden auf iPhone, iPad und Desktop;
  - betroffene Oberflächen: 206 bestanden.
- `check:sensitive`: sauber. `check-syntax`: sauber, Version 2.64.0 einheitlich.
- WebKit läuft nur in GitHub Actions.

**Verbleibende Risiken**
- Bestandene automatische Tests sind keine Garantie für echte Geräte.
- Die Festschreibung ist erst beim ersten echten Lauf auf `main` vollständig belegt, also nach Freigabe.
- Die Folgeänderungsprüfung erkennt nur einzeilige Aufrufe sicher.
