# Auftrag 2.68.0 – Bericht (31.12.2026)

Zweig `claude/vivalink-ai-2-68` (baut auf 2.67 auf), Entwurfs-PR, **nicht zusammengeführt, nicht veröffentlicht**. Agent 1.23.0 ist vorbereitet, **nicht bereitgestellt**.

## 1. Freigabe 2.67.0 – Stand und Bedingungen

- **Bedingungen der Freigabe, die erfüllt sein müssen, bevor ich zusammenführe:**
  1. Die Blindrunde ist beendet (Tag 5 am 04.01.).
  2. 2.62–2.66 sind einzeln veröffentlicht und live geprüft.
  3. Die Prüfungen von #103 sind grün.
  4. Es gibt keine Sicherheits-, Funktions- oder Zusammenführungsprobleme.
- **Stand jetzt:** Die Sicherheitsprüfung von #103 ist grün, „test“ läuft noch. #102 ist grün.
- **Prüfung des zusammengeführten Stands:** Nach der Zusammenführung von #98–#103 läuft auf `main` der vollständige Testlauf noch einmal. Damit prüfe ich den tatsächlich zusammengeführten Stand, nicht nur die früheren PR-Köpfe.
  - Er läuft lokal **und** als „Tests“ in GitHub Actions, dort mit WebKit.
  - Danach folgen die Live-Prüfungen aus Abschnitt 7.
  - Erst wenn das alles grün ist, wird VL Test aktualisiert (Symbol unverändert).
- **Bleibt so, wie du es festgelegt hast:**
  - `kat.pakete` bleibt aus, bis du die Kategorie einschaltest;
  - `KI_KORREKTUR_AUTO` bleibt aus;
  - Übungs-PRs werden nicht zusammengeführt.

## 2. Neue Fortschrittsmessung (§2)

Methode A ist neu (`scripts/zielbewertung-technik.mjs`, `docs/ZIELBEWERTUNG.md`). Methode B (Echtbetrieb) bleibt unverändert.

**So funktioniert Methode A:**
- Jedes Ziel hat eine **feste Liste von Fähigkeiten**, auch noch nicht entwickelter.
- Jede Fähigkeit hat eine von **sechs Stufen** (0 / 0,2 / 0,4 / 0,6 / 0,8 / 1) und einen **festen Nutzen** für das Ziel (1–3).
- Funktionen, Zeilen oder Tests zählen nur, wenn eine Fähigkeit dadurch eine Stufe aufsteigt. Das prüft der Test `tests/zielbewertung-268.spec.mjs`.
- Die Rechnung braucht keinen KI-Aufruf.

| Ziel | technisch vorher (2.67) | technisch jetzt (2.68) | Veränderung | Echtbetrieb |
|---|---|---|---|---|
| 1. Nützlicher Management-Assistent | 83,1 % | 83,1 % | +0 Prozentpunkte | 71 % |
| 2. Weitgehend autonome Management-KI | 75,9 % | 79,4 % | +3,5 Prozentpunkte | 77 % |
| 3. Nahezu vollständig autonomes KI-Management | 67,6 % | 67,6 % | +0 Prozentpunkte | 34 % |

**Begründungen je Ziel:**
- **Ziel 1:** Keine Stufenänderung. Die meisten Fähigkeiten sind veröffentlicht (Stufe 4), ihr Nutzen im Betrieb ist aber nicht belegt. Die Recherche ist getestet, aber nicht bereitgestellt (Stufe 3).
- **Ziel 2:** Die einzige Stufenänderung betrifft „Arbeitspakete mit eigenständigem, geprüftem Ergebnis selbst bearbeiten“ (Abschnitt 4): von *teilweise* auf *durch Tests nachgewiesen*.
  - In 2.67 wurde die Ergebnisqualität nicht geprüft. Ein Probelauf zeigte: Die beiden automatisch bearbeiteten Pakete wiederholten im Wesentlichen nur die Empfehlung.
  - Die Planungslücke (Abschnitt 3) erweitert eine bereits veröffentlichte Fähigkeit und hebt deshalb nicht.
- **Ziel 3:** Keine Stufenänderung. Es gibt keinen echten Lauf zu neuen Funktionen oder Entwicklungsplanung, und Programmier-Werkzeuge habe ich bewusst nicht gebaut (Abschnitt 5).

**Warum A über B liegt:** Viel ist veröffentlicht, aber nicht eingeschaltet oder im Betrieb nicht belegt. Den größten Hebel für beide Werte hat das Veröffentlichen und Belegen, nicht das Entwickeln neuer Funktionen.

## 3. Unternehmensarbeit bei geschlossener App (§4)

**Was nur bei offener App läuft, und warum:**
- Grund: Die Inhalte sind Ende-zu-Ende verschlüsselt, der Schlüssel liegt nur auf dem Gerät. Das bleibt so.
- Betroffen sind:
  - Arbeitspakete und ihre Ergebnisse;
  - die Kategorien Fristen, Wissen, Widersprüche und Entwürfe;
  - die Erfolgskontrolle mit Messwertverlauf;
  - Entscheidungen;
  - Instagram-Entwürfe;
  - alles mit Titeln oder freiem Text.

**Was der Agent bei geschlossener App schon übernimmt** (nur aus der genehmigten Zusammenfassung v2: Kategorien, Zahlen, Daten, keine Titel):
- Vorbericht: Tempo, Fristen-Ballung, Trend, Maßnahmen, Marketing-Lücke, Meetup ohne Ort, Aktualität;
- Fristenwächter;
- Gerüste: Meetup-Vorlauf, Marketingraster, Prüftermine;
- Störungs- und Webseitenüberwachung;
- Recherche: ab Agent 1.22.0, noch nicht bereitgestellt.

**Lücke:** Zwei bereits genehmigte Felder der Zusammenfassung blieben ungenutzt, die Handlungsschwerpunkte und die Ziele.

**Neu in Agent 1.23.0 (vorbereitet): Planungslücke.**
- **Auslöser:** Der wichtigste Handlungsschwerpunkt (Rang 1–2) hat keine offene Aufgabe in der passenden Kategorie. Feste Zuordnung `ZF_THEMA_AUFGABE`, z. B. Meetup → meetup, Grundlagen → organisation/recht.
- **Ergebnis:**
  - Der Agent entwickelt den Lösungsweg nach Regeln, ohne Claude und ohne KI-Aufruf.
  - Er legt drei kostenlose Optionen vor.
  - Er übergibt die Ausarbeitung an die App (`app.uebernehmen`, Art `planungsluecke`).
  - Beim nächsten Öffnen zählt die App die Pakete, für die ein eigenständiges Ergebnis möglich ist. Sie ändert dabei nichts; die Bearbeitung folgt den Regeln aus Abschnitt 4.
- **Grenzen:**
  - höchstens eine Lücke je Lauf und kein zweiter Auftrag für dieselbe Lücke;
  - ohne Aufgabenangaben keine Aussage, denn unbekannt ist nicht dasselbe wie „keine Aufgabe“;
  - keine neuen Felder, keine neuen Berechtigungen, kein Schlüssel auf dem Server.
- **Tests:** `tests/agent-1230.spec.mjs` (Erkennung, Gegenfälle, Ablauf über mehrere Läufe, keine Dubletten) und ein Übergabetest in `tests/pakete-qualitaet-268.spec.mjs`.
- **Weitere Arbeiten bei geschlossener App:** bewusst nicht ergänzt. Fristen, Risiken und die Prüfung erledigter Maßnahmen sind über den Vorbericht und den Fristenwächter schon abgedeckt. Recherche, Unternehmensanalysen, strategische Planung und Marketingvorbereitung mit Inhalten bräuchten Titel oder Texte. Das ginge nur mit neuen Feldern in der Zusammenfassung, also mit einer neuen Freigabe.

## 4. Qualität der eigenständigen Pakete (§5)

**Probelauf mit 2.67:** Die automatisch bearbeiteten Pakete wiederholten vor allem die Empfehlung oder waren Entscheidungsvorlagen ohne Optionen. Als vollständig erledigte Unternehmensarbeit zählt das nicht.

**Neu in 2.68:**
- **Qualitätsprüfung** (`apQualitaet`). Gezählt werden nur Zeilen, die nicht schon in Empfehlung, Optionen oder Prüfung stehen. Davon werden Platzhalter („fehlt“, „trägst du ein“, „noch offen“) und konkrete Angaben getrennt gezählt.
  - „Arbeitsergebnis“ heißt: mindestens 6 neue Zeilen, mindestens 4 konkrete und weniger Platzhalter als konkrete Angaben.
  - Sonst ist es ein „Gerüst“ oder eine „Wiederholung“.
- **Vorhandene fertige Ergebnisse werden genutzt** (`apErgebnisVoll`), z. B. Meetup-Vorbereitung und Marketingplan, statt nur die Empfehlung umzuformulieren.
- **Bearbeitet wird nur, wenn ein echtes Arbeitsergebnis entsteht.**
  - Sonst wartet das Paket mit konkreter Entscheidung: welche Angaben fehlen, Optionen A/B/C und eine Empfehlung.
  - Eine Entscheidungsvorlage ohne Optionen wartet ebenfalls; die AI erfindet keine.
- **Stufen** (`paketStufe`), so wie du sie unterschieden hast:
  - Aufgabe erkannt;
  - übernommen;
  - vorbereitet;
  - Arbeitsergebnis erstellt;
  - Ergebnis überprüft;
  - vollständig abgeschlossen (nur ohne offene Angaben);
  - Wirkung nachgewiesen (nur bei wirksamer Erfolgskontrolle **und** echtem Ergebnis).
- **Eine gespeicherte Maßnahme allein bleibt „vorbereitet“.** Das gilt auch für alte Einträge aus 2.67.
- **Unverändert:** höchstens 2 je Woche, Berechtigungsgrenzen, Ausschlüsse.
- **Eine Korrektur am Rande:** „Teilnahmebeitrag“ galt fälschlich als Marketingthema („beitr“). Jetzt passt nur noch „Beitrag“ als eigenes Wort.
- **Tests:** `tests/pakete-qualitaet-268.spec.mjs` (Desktop, iPhone, iPad) und `tests/pakete-auto-267.spec.mjs`.
  - Der 2.67-Test erwartete 2 automatische Pakete. Nach der neuen Regel ist es mit denselben Daten nur 1, weil das zweite nur die Empfehlung wiederholt hätte.
  - Die Wochengrenze hat jetzt einen eigenen Test.
  - Gegenprobe: Ohne die Bedingung „konkret ≥ 4“ schlägt der Test an.

## 5. Programmierung (§6)

- **Keine neuen Werkzeuge.** Seit Tag 1 der Blindrunde gibt es keine neuen echten Fehlversuche. Ohne Messdaten wäre jede Verbesserung eine Vermutung, und weitere KI-Aufrufe würden das Kontingent der laufenden Blindtests belasten.
- **Was 2.68 für die Programmierung tut:** Die Bewertung „Neue Funktionen entwickeln“ und „Entwicklungsplanung“ bleibt ehrlich bei *teilweise entwickelt*. Die Messmethode macht diese Lücke sichtbar.
- Die Blindrunde (Tag 3: verbesserung-3) liefert den ersten echten Lauf zu einer größeren Aufgabe.
- **Nächste Maßnahme:** Nach der Auswertung am 05.–07.01. gibt es je wiederkehrender Ursache **eine** Werkzeugverbesserung mit Negativtest (Plan aus 2.62).

## 6. Ablösung von Claude (§7)

Pflichten mit der größten Wirkung, nach dem Anteil an den Claude-Aufrufen:

| Pflicht | eigene Lösung | Funktionsprüfung | Stand |
|---|---|---|---|
| Wochenanalyse und Aufgabenvorschläge | Wochenbericht + Pakete mit geprüftem Ergebnis (2.67/2.68) + Planungslücke (Agent 1.23.0) | nach dem Einschalten 2 Wochen: Pakete mit Stufe „Arbeitsergebnis“ oder höher, Wirkung am Prüftermin | vorbereitet |
| Agent-Rechercheaufträge (V4) | eigene Recherche (Agent 1.22.0) | Recherche-Probe nach Bereitstellung | vorbereitet |
| Entwürfe für freie Termine (Instagram) | eigene KI (2.62) | eine Woche nach Veröffentlichung, 2–3 Blindurteile | vorbereitet |
| Korrektur vorbereiten | KI-Korrektur 2.66 + KI-Worker 1.7.0 | Blindrunde + ein echter Fall | vorbereitet |

- **V1/V2:** Die Überwachung läuft weiter; der Nachweis kommt nach dem ersten Wartungslauf am 04.01.
- **V3:** unverändert.
- **V4:** erst nach Bereitstellung und Recherche-Probe.
- Ich schalte keine Claude-Aufgabe ab.

## 7. Gemeinsame Funktionsprüfung für den Echtbetrieb 2.62–2.68 (§8)

Ich prüfe alles in **einem** Durchgang nach den Veröffentlichungen. Es gibt keine neue Prüfsoftware; ich nutze die vorhandenen Live-Prüfungen.

| Bereich | wie geprüft (durch mich) | was du tust |
|---|---|---|
| Zusammengeführter Stand | `npm run test:local` auf `main` nach allen Zusammenführungen, „Tests“ in GitHub Actions mit WebKit | – |
| App, Sync, Speichergrenze, KI-Schutz | `LIVE=1` live-release, live-sync-grenzen, live-ki-schutz; `scripts/systemstand.mjs` vorher/nachher | – |
| Agent 1.22.0 / 1.23.0 | geschützter Bereitstellungsweg, `LIVE=1` live-agent (Version, Not-Aus, Zugriffsschutz) | 1.23.0 nur nach deiner Freigabe |
| KI-Worker 1.7.0 | Stufe 1 von `scripts/ki-vergleich.mjs`: Denkaufwand, leere oder abgeschnittene Antworten, Kontingent | – |
| Recherche | Recherche-Probe, nur die vier freigegebenen Quellen | einmal einschalten (Anleitung Schritt 2) |
| Instagram-Entwürfe | Entwürfe für freie Termine nach einer Woche zählen und Qualität prüfen | 2–3 Blindurteile (Schritt 4) |
| Arbeitspakete und Erfolgskontrolle | nach dem Einschalten: Protokoll, Stufen, Rückgängig-Punkt, Wochengrenze, Prüftermin | einmal einschalten (Schritt 3) |
| Programmierung | Auswertung der Blindrunde (Tag 2–5) | – |
| Übernahme von Claude-Pflichten | Tabelle in Abschnitt 6 nach 2 Wochen | – |
| VL Test | Aufbau aus `dist-test/`, Symbol unverändert | – |

### Kurzanleitung für dich (einmalig, nach meiner Meldung „2.68 veröffentlicht“)
1. **App öffnen.** Sie lädt die neue Version selbst. Dauer etwa 1 Minute.
2. **Mehr → „Autonomie und Berechtigungen“ → Abschnitt „Störungen“, Karte „Eigene Weiterentwicklung“:** Internetrecherche **ein**.
3. **Mehr → „Autonomie und Berechtigungen“ → Abschnitt „Kategorie-Freigaben“:** „Arbeitspakete ohne Außenwirkung übernehmen“ **ein**, 30 Tage. Zurücknehmen ist jederzeit dort möglich.
4. **Nach etwa einer Woche, im Studio:** 2–3 Instagram-Entwürfe bewerten (gut / brauchbar / unbrauchbar).

Mehr ist nicht nötig: keine Bildschirmfotos, keine weiteren Einstellungen, keine Sicherungen. Die Freigabe für Agent 1.23.0 kannst du zusammen mit der für 2.68 geben.

## 8. Grenzen und Risiken

- **Gesamt:** Alles in 2.68 ist nur automatisch getestet. Bestandene Tests sind keine Garantie für echte Geräte und echte Daten.
- **Qualitätsprüfung:** Sie ist eine Regel und erkennt keine fachliche Richtigkeit. Ein Ergebnis kann konkret und trotzdem falsch sein. Deshalb bleibt „Wirkung nachgewiesen“ an die Erfolgskontrolle gebunden.
- **Planungslücke:** Sie kennt nur Kategorien. Ob eine Aufgabe inhaltlich passt, sieht der Agent nicht.
- **Echtbetrieb:** Kein Wert steigt ohne Betrieb. Gerätetests sind nicht nötig: Die neuen Teile haben keine iOS-spezifische Funktion.

## 9. Prüfungen

- `npm run test:local`, `check:syntax` und `check:sensitive`: Ergebnisse stehen in der PR-Beschreibung.
- Neue Tests:
  - `tests/agent-1230.spec.mjs`;
  - `tests/pakete-qualitaet-268.spec.mjs` (Desktop, iPhone, iPad; WebKit in GitHub Actions);
  - `tests/zielbewertung-268.spec.mjs`.
