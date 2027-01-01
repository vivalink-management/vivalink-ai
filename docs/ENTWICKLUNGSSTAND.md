# Zentrale Entwicklungsübersicht: Vivalink Management AI

**Fortsetzungsdokument für alle weiteren Entwicklungsaufträge.** Bei jedem Auftrag zuerst lesen und am Ende aktualisieren. Arbeitsweise (Tests, Gerätetests, Grenzen): **`CLAUDE.md`**.
Stand: 31.12.2026 · **App 2.61.0 veröffentlicht** (`07c27bd`); **2.62.0–2.67.0 freigegeben unter Bedingungen** (2.67 am 31.12.: nach Blindrunde und Veröffentlichung von 2.62–2.66; `kat.pakete` bleibt aus); **2.69.0 und 2.70.0 freigegeben unter Bedingungen (31.12., nach der Blindrunde)**; **vorerst keine 2.71.0** (nur bei notwendigen Fehlerkorrekturen oder nachweislich sinnvollen Verbesserungen); Ablauf und Kurzanleitung der Veröffentlichung: `docs/VEROEFFENTLICHUNG-262-270.md`; **2.68.0 freigegeben unter Bedingungen** (nach Blindrunde und Veröffentlichung 2.62–2.67; Agent 1.23.0 danach, einmalige Bereitstellung); **2.69.0 vorbereitet**. Zusammenführung nacheinander nach dem Ende der Blindrunde am 04.01.; Ablauf ohne erneute 60-Minuten-Prüfungen: `docs/AUFTRAG-267.md` Abschnitt 2. **KI-Worker 1.7.0 freigegeben** nach der Blindrunde. **2.67.0 auf eigenem Zweig vorbereitet** (`claude/vivalink-ai-2-67`, wartet auf ausdrückliche Freigabe). Blindrunde 2.61: Tag 1 ausgewertet, Tag 2–5 am 01.–04.01. Die Auswertung kommt auf den 2.67-Zweig, nicht auf #98. V1/V2 umgesetzt, Nachweis ab 04.01.; V3 unverändert; V4 nach Agent 1.22.0 und Recherche-Probe. Zielbewertung unverändert 71 / 77 / 34 % (`docs/ZIELBEWERTUNG.md`).
- 🛠️ **2.70.0 vorbereitet (31.12.2026, Zweig `claude/vivalink-ai-2-70`, Entwurfs-PR, nicht zusammengeführt) – Einzelheiten `docs/AUFTRAG-270.md`**
  - **Freigabe 2.69.0** (#105) nach der Blindrunde unter denselben Bedingungen wie 2.62–2.68. **Datenfreigabe für Arbeitspakete abgelehnt** (beide Varianten) – nicht umgesetzt.
  - **Versuch „neue Funktion“** (`verbesserung-4`, `docs/VERSUCH-NEUE-FUNKTION.md`): nützlich, über mehrere Stellen, verborgene Abnahme unabhängig geprüft; Durchführung nach der Blindrunde. Vorab gemessen: Die erste Kontextauswahl verfehlt die Einbaustelle – Hauptgrenze für neue Funktionen; bewusst nicht an der Übung eingestellt.
  - **Effizienz:** Engpass sind die 6 Aufrufe je Tag, nicht die Neurons; größter Verlust leere Antworten (fehler-15: rund 70 % der Neurons) – seit 2.66 behandelt, Nachweis nach der Runde. Modellvergleich in 1–2 Tagen nach der Runde entscheidbar.
  - **Zusammenführung geprüft:** Stapel 2.62–2.70 ist reiner Vorlauf von `main` (`07c27bd`), ohne Konflikt.
  - **Bewertung Methode A:** 83,1 / 79,4 / 67,6 % (+0 / +0 / +0); Echtbetrieb 71 / 77 / 34 % (unverändert).
  - **Freigegeben (31.12.)** unter denselben Bedingungen wie 2.62–2.69. **Offen (Gründer):** nur die 5 Schritte der Kurzanleitung in `docs/VEROEFFENTLICHUNG-262-270.md`.
  - **Nach der Runde:** Auswertung nach 7 Fehlerarten, Modellvergleich, Versuch verbesserung-4, Verbrauchsanalyse der 6-Aufrufe-Grenze (nur Vorschlag, keine Änderung ohne Zustimmung).
- 🛠️ **2.69.0 vorbereitet (31.12.2026, Zweig `claude/vivalink-ai-2-69`, Entwurfs-PR, nicht zusammengeführt; `npm run test:local` 2645 bestanden, 0 fehlgeschlagen) – Einzelheiten `docs/AUFTRAG-269.md`**
  - **Neue Funktionen (§4):** Prüfung fehlender Einträge in Geschwisterlisten (`scripts/ki-vorlage.mjs`) im Korrekturablauf, ohne Modellaufruf. Findet die eigenen Fehler aus 2.67 (5/5 Stellen) und 2.68 nach.
  - **Fachliche Qualität (§6):** `apFachpruefung` – Widerspruch zu Unternehmensangaben oder veraltete Schritte verhindern „eigenständiges Ergebnis“.
  - **Bewertung Methode A:** 83,1 / 79,4 / 67,6 % (+0 / +0 / +0); Echtbetrieb 71 / 77 / 34 % (unverändert, nichts veröffentlicht).
  - **Grenze:** Ob die eigene KI damit eine größere Funktion umsetzt, zeigt erst ein Versuch nach der Blindrunde.
  - **Offen (Gründer):** Freigabe 2.69.0; Entscheidung über den Datenvorschlag (Abschnitt 7 des Berichts, nicht umgesetzt).
- 🛠️ **2.68.0 vorbereitet (31.12.2026, Zweig `claude/vivalink-ai-2-68`, Entwurfs-PR, nicht zusammengeführt; Agent 1.23.0 nicht bereitgestellt) – Einzelheiten `docs/AUFTRAG-268.md`**
  - **Zwei getrennte Bewertungen je Ziel:**
    - technisch (neue Methode A, `scripts/zielbewertung-technik.mjs`): 83,1 / 79,4 / 67,6 % (vorher 83,1 / 75,9 / 67,6, also +0 / +3,5 / +0 Prozentpunkte);
    - Echtbetrieb (Methode B, unverändert): 71 / 77 / 34 %.
  - **Arbeitspakete:**
    - werden automatisch nur noch bearbeitet, wenn ein echtes Arbeitsergebnis entsteht (Qualitätsprüfung);
    - sieben Stufen von „erkannt“ bis „Wirkung nachgewiesen“.
  - **Agent 1.23.0:** Planungslücke bei geschlossener App, nur aus genehmigten Feldern der Zusammenfassung.
  - **Gemeinsame Funktionsprüfung 2.62–2.68 und Kurzanleitung (4 Schritte):** `docs/AUFTRAG-268.md` Abschnitt 7.
  - **Offen (Gründer):**
    - Freigabe 2.68.0 und Agent 1.23.0;
    - nach der Veröffentlichung die Schritte 2–4 der Kurzanleitung.
- 🛠️ **2.67.0 vorbereitet (31.12.2026, Zweig `claude/vivalink-ai-2-67`, Entwurfs-PR, nicht zusammengeführt; `npm run test:local` 2599 bestanden + 3 Listen-Erwartungen ergänzt, danach grün) – Einzelheiten `docs/AUFTRAG-267.md`**
  - **Arbeitspakete ohne Außenwirkung** (Freigabe 31.12.) als Kategorie-Freigabe:
    - aus, bis der Gründer sie einschaltet; höchstens 2 je Woche, 30 Tage;
    - vollständige Bearbeitung mit gespeichertem Ergebnis, Prüfung und Protokoll je Schritt;
    - Außenwirkung, Finanzen, offene Recherche und unwirksame Maßnahmen warten mit vorbereiteter Entscheidung.
  - **Modellvergleich in Stufen** (3–8 statt 9 Aufrufe), zugleich Funktionsprüfung des KI-Workers 1.7.0 (`scripts/ki-vergleich.mjs`).
  - **Veröffentlichung:** `main-schutz` verlangt kein Nachziehen. Die PR-Köpfe #98–#101 sind grün und bleiben bis zum 04.01. unverändert.
  - **Offen (Gründer):**
    - Freigabe 2.67.0;
    - nach der Veröffentlichung: Internetrecherche und „Arbeitspakete ohne Außenwirkung“ einschalten.
- 🛠️ **2.66.0 vorbereitet (31.12.2026, Zweig `claude/vivalink-ai-2-66`, Entwurfs-PR, nicht zusammengeführt; `npm run test:local` 2579 bestanden, 0 fehlgeschlagen) – Einzelheiten `docs/AUFTRAG-266.md`**
  - **Antwortformate:** Eindeutige Diffs, −/+-Zeilen, Codezäune, Zierrat und Einrückung werden deterministisch gelesen; danach laufen dieselben Prüfungen. Behebt die Ablehnung von fehler-13 (offline belegt).
  - **Leere Antworten:** keine identische Wiederholung; Bedingungswechsel mit kürzerem Kontext und geringem Denkaufwand; Abbruch nach zweimal leer. KI-Worker 1.7.0 ist vorbereitet; die Wirkung zeigt erst die Probe `umfang-1` nach der Blindrunde.
  - **Ursachen je Fehlversuch** (Modell / Werkzeug / fachlich) und Verbesserungsaufträge ohne Leerlauf.
  - **Geschäft:** Recherche „Meetup-Ort“ übernimmt der Agent selbst, ohne Kopierauftrag an Claude, wenn Schalter, Zusammenfassung und Region vorliegen. Vorschlag einer engen Kategorie-Freigabe für Arbeitspakete, nicht umgesetzt.
  - **Beobachtung V1/V2:** Der nächtliche Testlauf startet bei GitHub 6–7 h verspätet; die Selbstdiagnose (30 h) fängt das ab.
  - **Offen (Gründer):**
    - Freigabe 2.66.0;
    - Bereitstellung KI-Worker 1.7.0 nach der Blindrunde;
    - Entscheidung über die Kategorie-Freigabe für Arbeitspakete;
    - Internetrecherche einschalten, nach Agent 1.22.0.
- 🛠️ **2.65.0 vorbereitet (30.12.2026, Zweig `claude/vivalink-ai-2-65`, Entwurfs-PR, nicht zusammengeführt; baut auf 2.64 auf) – Einzelheiten `docs/AUFTRAG-265.md`**
  - Ganzheitliche Folgeänderungsprüfung (entfernte Exporte 25/25 statt 0/25), keine Wiederholung erfolgloser Vorschläge, Fehler aus 2.64 (dritter Aufruf) behoben.
  - Festschreibung vor der Nutzung geprüft (Pull Request, Angriffsfälle), Nachweis je Auftrag.
  - V1/V2: Selbstdiagnose erkennt fehlende, veraltete und widersprüchliche Ergebnisse; gegenseitige Überwachung mit dem Wächter; Wartungsaufgabe umgestellt (Rückweg dokumentiert).
  - Vorbewertung der Erfolgskontrolle aus echten Messwerten.
  - Datumsfehler zum Monatsende in der Studio-Demo der Testversion behoben (betrifft auch `main`: nächtlicher Testlauf am 31.12. voraussichtlich rot in `testversion`; Korrektur kommt mit 2.65).
  - **Offen (Gründer):** Freigabe 2.65.0 nach 2.62–2.64. **Offen (Claude):** Wirkungsnachweis V1/V2 ab 04.01. (zwei Wochen), V4 nach Bereitstellung 1.22.0.
- 🛠️ **2.64.0 vorbereitet (30.12.2026, Zweig `claude/vivalink-ai-2-64`, Entwurfs-PR, nicht zusammengeführt; baut auf 2.63/2.62 auf; `npm run test:local` 2507 bestanden, 0 fehlgeschlagen) – Einzelheiten `docs/AUFTRAG-264.md`**
  - **Blindtests entkoppelt:** Festschreibung eines geprüften Stands per Pull Request; Prüfung mit dem Code von `main`, Abbruch bei jeder Abweichung, keine neuen Rechte. Runde 2.61 unverändert.
  - **Programmierung:** Folgeänderungen über Dateigrenzen vor dem Testlauf erkannt, Aufrufstellen im nächsten KI-Kontext; Übungen messen das nicht (ehrlich vermerkt).
  - **Recherche im Einsatz:** Wirtschaftslage in Finanzen, Entscheidungen, Arbeitspaketen; Funktionsprüfung nach der Bereitstellung von 1.22.0.
  - **Ressourcen:** gezielte Testauswahl (Zwischenprüfung, Pflichtprüfung unverändert).
  - **Claude-Ablösung:** vier einzeln prüfbare Vorschläge V1–V4 (nichts abgeschaltet).
  - **Zielbewertung unverändert 71 / 77 / 34 %** (nur entwickelt, nicht aktiviert).
  - **Offen (Gründer):** Freigabe 2.64.0 (nach 2.62 und 2.63); Entscheidung zu V1–V4.
- 🛠️ **2.63.0 / Agent 1.22.0 vorbereitet (30.12.2026, Zweig `claude/vivalink-ai-2-63`, Entwurfs-PR, nicht zusammengeführt; `npm run test:local` 2476 bestanden + 1 Versionsangabe nachgezogen) – Einzelheiten `docs/AUFTRAG-263.md`**
  - **Ablösung risikobasiert:** Kriterien je Pflicht statt pauschal 4 Wochen; echte Läufe 02.–30.12.: Tests, Selbstdiagnose (Grenze 10 %), Wächter erfüllt; KI-Korrektur, Instagram, Recherche unbelegt. Nichts abgeschaltet.
  - **Recherche:** Bedarf selbst erkannt, nur geprüfte öffentliche Ortsnamen an Wikidata/Eurostat/EZB/OSM, Kennzeichnung; aus, bis Gründer den Schalter setzt und Agent 1.22.0 bereitgestellt ist.
  - **KI-Aufrufe:** Verfahren „sparsam“ spart nur 1 von 12 Aufträgen – Standard unverändert.
  - **Instagram:** Blindvergleich gebündelt, bis 6 Urteile.
  - **Offen (Gründer):** Freigabe 2.63.0 + Agent 1.22.0 (nach 2.62); welche ablösbaren Pflichten Claude abgeben darf.
- 🛠️ **2.62.0 vorbereitet (30.12.2026, Entwurfs-PR #98, nicht zusammengeführt; `npm run test:local` 2466 bestanden, 0 fehlgeschlagen) – Einzelheiten `docs/AUFTRAG-262.md`, `CHANGELOG.md`**
  - **Instagram:** Bedarf selbst erkennen, eigene KI schreibt Entwürfe im Hintergrund (1×/Tag, abschaltbar, nie Veröffentlichung), feste Qualitätsbewertung, Vergleich je Herkunft, Blindvergleich A/B mit Claude (Urteil durch den Gründer).
  - **Ablösung der Claude-Aufgaben:** Nachweis je Pflicht, „nachgewiesen“ erst nach 4 Wochen in Folge; nichts wird automatisch abgeschaltet; alle drei Claude-Aufgaben bleiben eingeschaltet.
  - **KI-Programmierung:** Selbstprüfung jedes Vorschlags vor dem Testlauf und betroffene Tests (Aufrufer geänderter Funktionen, nie Abnahmetests).
  - **Live-Prüfung Veröffentlichung** nach 2.61 rot: beabsichtigter GitHub-Abruf (seit 2.61) war in der Prüfung nicht erlaubt – in 2.62 genau erlaubt; kein App-Fehler.
  - **KI-Token:** gültig bis 22.03.2027 (geklärt); `KI_TOKEN_ABLAUF` im Repository berichtigt, wirksam erst mit freigegebener Agent-Bereitstellung.
  - **Offen (Gründer, gebündelt):** Freigabe 2.62.0; Agent-Bereitstellung für das Token-Datum; Kontrollabruf: laut 2.60 bereits bis 31.01.2027 verlängert (nur Nachprüfung im privaten Repository); Recherche einschalten (neue Datenübermittlung); 2–3 Blindurteile Instagram nach Veröffentlichung; Stadtfeld/Nachfrage je Stadt als eigene Aufträge.
- ✅ **2.61.0 veröffentlicht (30.12.2026, PR #97, `07c27bd`):** Pages 2.61.0, VL Test aktualisiert (Symbole unverändert), Live-Prüfungen grün außer „Veröffentlichung“ (siehe oben). Blindtestrunde ab 31.12. auf festem Stand.
- 🛠️ **2.61.0 vorbereitet (30.12.2026, Freigabe der vier Werkzeug-Verbesserungen und der apt-Härtung) – Einzelheiten `docs/AUFTRAG-261.md`, `CHANGELOG.md`**
  - **Korrekturwerkzeuge:** Einrückung, Doppelblöcke, Teilzeilen-Herkunft (jeweils mit Ablehnungstests für Mehrdeutigkeit, Widerspruch, Manipulation); Abnahme-Ausgabe nicht mehr an die KI.
  - **Testerstellung:** Sichtbarkeitsprüfung vor dem Lauf (`scripts/ki-testumfang.mjs`); fehlerhafter eigener Test widerlegt die Diagnose nicht.
  - **Ursachenanalyse:** Diagnosebuch, Abweichung nur mit Beleg (`scripts/ki-diagnosebuch.mjs`).
  - **CI:** apt-Wiederholung erst nach vollständigem Ende des 1. Versuchs (`scripts/ci-systempakete.sh`).
  - **Blindtestrunde 2.61:** fehler-13 bis fehler-17 und verbesserung-3 zurückgehalten, Wiederholungen fehler-7/10/12 getrennt; **noch nicht ausgeführt** (erst nach Zusammenführung möglich, 5 Tage im kostenlosen Kontingent).
  - **Geschäft:** Instagram-Beiträge mit der eigenen KI schreiben (nur Entwürfe, `js/insta-ki.js`); Prüfung der Wochenarbeit 2.60: sie schreibt selbst keine Beiträge.
  - **Fehlerkette:** kein Doppelauftrag, kein Auftrag ohne Kontingent; `KI_KORREKTUR_AUTO` aus.
  - **Offen (Gründer):**
    - Freigabe zum Zusammenführen und Veröffentlichen von 2.61.0, danach Start der Blindtestrunde;
    - Ablaufdatum des KI-Tokens: Konfiguration nennt 10.01.2027, Einrichtung 22.12. nannte 22.03.2027;
    - Stadtfeld für „vivalink.meetups“ (Datenformat-Änderung) und Nachfrage je Stadt (Supabase-Freigabe) als eigene Aufträge.
- ✅ **2.60.0 veröffentlicht (Freigabe 27.12.2026, `d4caf54`) – Blindtests abgeschlossen (28.–30.12.2026), Bericht `docs/BLINDTESTS-260.md`**
  - **Testlauf auf `main`:** grün nach einer Wiederholung (Versuch 1: Paketspiegel/apt-Sperre). Pages, Agent, Sync und VL Test 2.60.0 geprüft.
  - **6 Blindläufe ohne Werkzeugänderung:**
    - richtige Datei 6/6;
    - Korrektur inhaltlich richtig 4/6;
    - **vollständig erfolgreich 2/6:** fehler-11 (Entwurfs-PR #95), verbesserung-2 (Entwurfs-PR #96). Beide sind Übungs-PRs und werden nie zusammengeführt.
  - **Misserfolge:**
    - Übernahme der Änderung durch das Werkzeug (fehler-9/10);
    - eigener Test der KI unbrauchbar (fehler-12);
    - Diagnose in der Vertiefung verloren (fehler-7).
  - **Vier Werkzeug-Verbesserungen vorgeschlagen, nicht umgesetzt.**
  - **Offen (Gründer):**
    - Freigabe der Werkzeug-Verbesserungen;
    - Härtung des Wiederholungsschritts bei der apt-Sperre (Workflow-Änderung);
    - angekündigter strategischer Untersuchungsauftrag. **2.61.0 nicht begonnen.**
- ✅ **Einrichtung abgeschlossen (22.12.2026, Gründer)**
  - Workers Free ohne Zahlungsmittel.
  - KI- und Agent-Token nur je ein Worker, gültig bis 22.03.2027; KI-Probeläufe #18/#19, altes KI-Token gelöscht.
  - Environment `agent-bereitstellung` vollständig; Agent-Probe #1 grün.
  - VL Test über GitHub Actions veröffentlicht (Läufe #2/#3), auf dem iPhone geprüft.
  - PR #89 (freigegeben):
    - Agent 1.20.0 (Wochen-Vorbericht);
    - KI-Worker 1.6.0: Budget 7.200, ohne DeepSeek;
    - Node-24-Aktionen für VL Test (Vorlage; im Test-Repository nur Zweig `claude/node24-aktionen`).
  - **Offen (Gründer):**
    - geschützte Bereitstellung von Agent 1.20.0 und KI-Worker 1.6.0;
    - danach das bisherige Agent-Token in Cloudflare löschen und das Netzwerk-Secret `api.cloudflare.com` aus der Claude-Umgebung entfernen.
  - Claude-Abhängigkeiten neu bewertet: `docs/AUFTRAG-257.md`, Nachtrag 2. Keine 2.58-Entwicklung.
- ✅ **2.57.0 veröffentlicht (Freigabe 22.12.2026, ≈ 10:46 UTC, `fab7459`)** – alle fünf Live-Prüfungen grün, Agent/KI-Worker gesund, Not-Aus aus, `main-schutz` aktiv, VL Test 2.57.0 (`1fa9742`, Symbole unverändert). Kostenprüfung Workers AI: Free-Tarif → Fehler statt Kosten; Paid-Tarif → Kosten nur über 10.000 Neuronen/Tag. (Korrektur: Alle Pfade teilen sich das Gesamtbudget 8.000; die frühere Angabe „≤ 10.400“ war falsch.) Tarif laut Gründer: Workers Free ohne Zahlungsmittel. Agent 1.20.0 (Vorbericht täglich bei wesentlicher Änderung) vorbereitet, nicht bereitgestellt. KI-Läufe geplant: 23.12. bekannte Übungen (`fehler-6`, `verbesserung-1`), 24.12. unbekannte Prüffälle (`fehler-7`, `fehler-8`). Keine 2.58-Entwicklung. Einzelheiten `docs/AUFTRAG-257.md` (Nachtrag).
- 🛠️ **2.57.0 vorbereitet (22.12.2026; Agent und KI-Worker unverändert, keine Bereitstellung nötig; nichts veröffentlicht) – Einzelheiten `docs/AUFTRAG-257.md`, `CHANGELOG.md`**
  - **Release 2.56.0 (Freigabe 22.12.2026), ausgeführt ≈ 08:40 UTC:**
    - Testlauf auf `main` (Wiederholung): Versuch 1 Infrastruktur (Paketspiegel, 0 Tests), Versuch 2 grün (3.517 bestanden).
    - PR #87 nach grüner CI und Sicherheitsprüfung mit festgelegtem Commit zusammengeführt → `6adb89c`; Pages liefert 2.56.0.
    - Agent 1.19.0 bereitgestellt (`a00178c1`), Gesundheit ok, Not-Aus aus. VL Test 2.56.0 (8 Dateien geändert, nichts entfernt, Symbole unverändert).
    - Live-Prüfungen grün. Übungs-PRs #82/#83/#84 unangetastet.
  - **Neu (entwickelt, getestet, nicht veröffentlicht):**
    - zurückgehaltene Prüffälle `fehler-7`/`fehler-8`: 2.56-Kontextauswahl erfasst 0 von 2 – ehrlicher Befund, Auswahl nicht nachgestellt;
    - Verfahren `gezielt` (zweistufig, begrenzte Nachforderung aus freigegebenem Code, gleiche Gesamtgröße);
    - Werkzeugtoleranz für einheitlich verschobene Einrückung (Werkzeugfehler aus dem Lauf 22.12.);
    - Entwicklungsauftrag mit ursprünglicher Fehlerkennung (Praxisprüfung §7);
    - Messkategorien „eigene KI“ und „Rückgriffe auf Claude“; CI: Infrastrukturfehler eindeutig eingeordnet, zweiter Einrichtungsversuch.
  - **Kontextgröße (§4):** echte Läufe 3.275–5.925 Eingabe-Token, Abbruch nie durch Länge; die erfolgreichen Läufe hatten die kleinsten Eingaben → Größe nicht erhöht.
  - **Wichtige Korrektur:** Die gescheiterten Läufe vom 22.12. liefen auf 2.55 (`5140fa6`), nicht mit der 2.56-Auswahl.
  - **Offen:** Freigabe 2.57.0; Läufe am 23.12. ab 00:10 UTC (fehler-6, verbesserung-1 auf 2.56); nach 2.57: `fehler-7`, `fehler-8`, `gezielt`; Messauswertung ab 24.12. 00:31 Uhr; Entscheidung Vorbericht ereignisgesteuert (§12); Gründerschritte laut gebündelter Anleitung.
- 🛠️ **2.56.0 vorbereitet (22.12.2026; Agent 1.19.0 vorbereitet, nicht bereitgestellt; nichts veröffentlicht) – Einzelheiten `CHANGELOG.md`, `docs/SELBSTENTWICKLUNG.md` 13, `docs/EINRICHTUNG-GEBUENDELT.md`**
  - **Release 2.55.0 (Freigabe 21.12.2026), ausgeführt 22.12. ≈ 00:12 UTC:**
    - CI auf dem endgültigen Commit `f7602d5`: 3.517 bestanden / 0 fehlgeschlagen inkl. WebKit iPhone/iPad, Sicherheitsprüfung grün; Merge mit festgelegtem Commit → `5140fa6`; Pages liefert 2.55.0.
    - Ursache des vorherigen roten CI-Laufs (kein Testfehler): Zeitlimit der gewachsenen Suite (3.900 Läufe) – behoben durch Anpassung des Zeitbudgets (66 min gesamt, Job 100 min), nicht durch Wiederholung.
    - Agent 1.18.0 bereitgestellt (`74ddb02d`), Gesundheit 1.18.0, Not-Aus aus, keine Störungen; Rückkehrpunkt `dac41683`.
    - VL Test 2.55.0 über das sichere Abgleichskript (1 neu, 10 geändert, nichts entfernt), Symbole unverändert.
    - Live-Prüfungen Veröffentlichung, Agent, Sync, Speichergrenze, KI-Schutz grün. Übungs-PRs #82/#83/#84 unangetastet.
  - **Echte KI-Läufe 22.12. (gpt-oss-120b): fehler-6 und verbesserung-1 fehlgeschlagen, kein PR** – Ursache nachgewiesen: Fehler- bzw. Zielstelle nicht im Kontext (Stand 2.55: nur 4 von 7 Übungen abgedeckt). In 2.56 behoben (Beschreibungsfenster, 7 von 7; an denselben Übungen abgestimmt, Wirkung bei unbekannten Fehlern unbelegt). Erneuter Lauf erst nach Merge.
  - **KI-Teil:** Entwicklungsaufträge aus der App (`quelle = auftrag`), unabhängige Abnahmefälle, Ergebnisübernahme über Agent 1.19.0, isolierter Vergleich der Zweitbewertung (bleibt ausgeschaltet).
  - **Einrichtung und Messung:** sieben Gründerschritte gebündelt (`docs/EINRICHTUNG-GEBUENDELT.md`, Claude legt nichts an); Vorlage der Abschlussauswertung (`docs/AUTONOMIE-MESSUNG.md` 8), Auswertung erst nach 23.12.2026 23:31 UTC; Unabhängigkeit in fünf Klassen (`docs/UNABHAENGIGKEIT.md` 4e).
  - **Offen:** Freigabe 2.56.0 und Agent 1.19.0; danach erneute Läufe fehler-6/verbesserung-1; Messauswertung ab 24.12.; Gründerschritte laut gebündelter Anleitung (u. a. KI-Token vor dem 10.01.2027).
- 🛠️ **2.56 App-Seite (Auftrag §7, §8, §10, §11; entwickelt und getestet, nicht veröffentlicht) – Einzelheiten `docs/GESCHAEFT-PLAN.md` Abschnitt 7, `docs/AGENT.md` Abschnitt 8i**
  - Verbleibende Schritte in sechs Gruppen; gebündelte Freigabe (Übernehmen + Prüfung durch die App); 12 Testszenarien: 156 → 97 Schritte (−38 %), Entscheidungen nie zusammengelegt (`tests/schritte-256.spec.mjs`).
  - Neue fertige Ergebnisse: Entscheidungsvorlage, Erfolgskontrolle der Maßnahmen, Wissens- und Aufgabenorganisation, Rechercheauswertung; Marketingplan mit Beitragsentwürfen und Prüfkriterien (+10 % Richtwert, kein Ursachenbeweis); Meetup mit Erinnerung, Rückblick, Erfolgskontrolle (`tests/ergebnisse-256.spec.mjs`).
  - Lernen: Korrekturen an App-Vorlagen, gelöschte App-Vorschläge, vermeidbare Eingriffe; Übertragung mit Quelle; KI-Übungslösungen (fehler-N, verbesserung-N) nie als Erfahrung.
  - Agent-Ergebnisse übernommen und gekennzeichnet („vom Agenten bei ausgeschalteten Geräten vorbereitet am …“), Übersicht der zehn Funktionen im Paket-Fenster; kein Server-Code geändert.
- 🛠️ **2.55.0 vorbereitet (21.12.2026; Agent 1.18.0 vorbereitet, nicht bereitgestellt; nichts veröffentlicht) – Einzelheiten `CHANGELOG.md`, `docs/SELBSTENTWICKLUNG.md` Abschnitt 12**
  - **Release 2.54.0 (Freigabe 21.12.2026):**
    - PR #85 nach grüner CI (inkl. WebKit) und Sicherheitsprüfung auf dem aktuellen Commit zusammengeführt (`ee4dae1`).
    - Pages liefert 2.54.0.
    - Agent 1.17.0 bereitgestellt (`dac41683`); Gesundheit 1.17.0, Not-Aus aus, keine Störungen.
    - VL Test 2.54.0 über das sichere Abgleichskript: 9 Dateien geändert, nichts entfernt, Symbole unverändert.
    - Live-Prüfungen Veröffentlichung, Agent, Sync, Speichergrenze, KI-Schutz grün.
    - **„Live-Prüfung KI“ veraltet:** Sie legt einen künstlichen Tresor an; seit 02.12. nimmt der KI-Worker absichtlich nur den Tresor des Gründers an (403 „fremder Speicher“, von „KI-Schutz“ bestätigt). Kein Fehler von 2.54, Sicherheitsregel bleibt. Die KI-Funktion selbst ist im Betrieb belegt (echte Aufrufe am 21.12.).
  - **Neu (entwickelt, getestet, nicht veröffentlicht):**
    - Verbesserungsübungen `verbesserung-N` mit vorab festgelegten, verborgenen Abnahmekriterien. Nachweis der Prüfkette ohne KI: richtige Lösung grün, unvollständige abgelehnt, bereits erfüllte Anforderung abgelehnt. **Ein echter KI-Lauf steht aus** (erst nach dem Merge möglich).
    - Zweitbewertung (beratend, **nicht aktiviert**, Nutzen unbelegt).
    - Verbesserungspotenziale mit 10 Stufen und vorbereitetem Entwicklungsauftrag (nichts startet von selbst).
    - Fertige Arbeitsergebnisse: Marketingplan-Entwurf, Meetup-Vorbereitung, Zielgruppen-/Standortanalyse, Datenqualitätsbericht; verbleibende Schritte für den Gründer gezählt.
    - Lernübertragung auf ähnliche Aufgaben; Trennung regelbasiert / Erfahrungswissen / kein Modelltraining.
    - 7-Tage-Messung in zwei Sichten (maßgeblich 16.12. 23:31 bis 23.12. 23:31 UTC); Auswertung erst nach Ablauf.
    - Übersicht der Unabhängigkeit von Claude (12 Bereiche, nur belegt).
    - Agent 1.18.0: Arbeitsgerüste, Stand eigener Potenziale, exakter Messbeginn.
  - **Prüfstand:** `npm run test:local` 2232 bestanden / 0 fehlgeschlagen (Chromium; WebKit nur in CI).
  - **Offen:** Veröffentlichung 2.55.0 und Agent 1.18.0 (Freigabe), echter Lauf `verbesserung-1` nach dem Merge, KI-Lauf fehler-6 ab 22.12., Pages-Umstellung VL Test (Gründer), KI-Token vor dem 10.01.2027 erneuern (Gründer).
- 🛠️ **2.54.0 vorbereitet (21.12.2026; Agent 1.17.0 vorbereitet, nicht bereitgestellt; nichts veröffentlicht) – Einzelheiten `CHANGELOG.md`, `docs/KI-MODELLWAHL.md`**
  - **PR #82 (Übung fehler-1, 19.12.) – Teilerfolg, nie zusammenführen:**
    - Selbstständig erledigt: Analyse, eigene Codekorrektur (fachlich richtig: negative Beträge → Ausgabe), eigener Test, Entwurfs-PR.
    - Fehlerhaft: der eigene Regressionstest las ein nicht vorhandenes Feld (`rows` statt der tatsächlichen Felder) → TypeError ohne **und** mit Korrektur.
    - Warum unerkannt: der Gegentest von 2.52 zählte jedes Scheitern als Nachweis; der neue Test lief nie mit der Korrektur. Deshalb entstand der Entwurfs-PR.
    - Betrag 0: Zeilen mit Betrag 0 (oder ungültig) werden vor der Zuordnung übersprungen – vor und nach der Korrektur gleich, also richtig.
    - Unterscheidung: bestehende Tests bestanden ✓ · fachlich richtig ✓ · vollständig nachgewiesener Korrekturkreislauf ✗.
  - **Neu (entwickelt, getestet, nicht veröffentlicht):**
    - Prüfung KI-erzeugter Tests (`scripts/ki-testpruefung.mjs`): statisch vor der Ausführung; Gegentest nur aus fachlichem Grund; Regressionstest muss mit Korrektur bestehen; Diagnose je Fehlerart; Laufbericht nennt fehlgeschlagene Tests mit Titel.
    - Erfahrungswissen (`scripts/ki-erfahrung.*`): allgemeine, belegte Regeln, automatisch auf Lösungsmerkmale geprüft – gespeichertes Wissen und Regeln, **kein** Modelltraining.
    - Rückgabewerte: `pipefail` in drei Ablaufschritten (die Isolationsprüfung im Korrekturablauf hätte ein Scheitern als Erfolg gemeldet), Prüfregel `tests/ci-254.spec.mjs`.
    - Übung fehler-6 (echter, behobener Chatfehler, nur Symptom).
    - Geschäft: Verbesserungspotenziale mit Rangfolge, Gedächtnis-Doppelungen mit vorbereiteter Zusammenführung (ein Tippen), Lernbuch (fehlende Daten ≠ unwirksam), echter Abschluss und Doppelungen im Bearbeitungsstand, Entlastung „geschätzt“.
    - Agent 1.17.0: Vorbericht mit eigenen Verbesserungspotenzialen und Grenzen der Verschlüsselung; feste Auswertung des Messzeitraums 16.–22.12. (ab 23.12. ≈ 23:30 UTC, Beginn nie verändert).
  - **KI-Läufe 21.12. (gpt-oss-120b, kostenlos):** fehler-1 → PR #83 und fehler-3 → PR #84, beide bestehen auch die 2.54-Prüfungen lokal (Gegentest fachlich, Regression mit Korrektur, Abnahme); fehler-2 richtig abgelehnt (bestehende Kennzahlen-Tests rot, kein PR). Zusammen 5 Aufrufe, 1.342 Neurons. Volle CI: PR #84 grün; PR #83 rot durch einen von Claude zu verantwortenden Testfehler (Selbsttest des Übungsablaufs setzte main-Stand an HEAD voraus) – in 2.54 behoben (Merge-Basis), auf dem echten Zweig rot→grün nachgewiesen; die KI-Korrektur selbst war nicht die Ursache.
  - **Zielbewertung 21.12.2026** (belegt / erwartet): Ziel 1 93/93 (unverändert) · Ziel 2 **74/78** (+1: zwei echte KI-Läufe lieferten ohne Hilfe fachlich richtige Korrekturen samt gültigem Regressionstest, nachträglich mit den strengeren 2.54-Prüfungen bestätigt; ein vollständig nachgewiesener Kreislauf mit den 2.54-Prüfungen im Ablauf selbst steht erst nach dem Merge aus) · Ziel 3 32/36 (unverändert: keine belegte Geschäftswirkung, null echte Nutzer der neuen App, Agent 1.17.0 nicht bereitgestellt). Prozentwerte sind Orientierungswerte, keine Messwerte.
  - **VL Test ohne Claude:** Ablauf im Testrepository eingerichtet (`8937652`), Prüflauf grün; offen: Pages-Quelle „GitHub Actions“ (Gründer).
  - **Offen:** Veröffentlichung 2.54.0 (Merge), Agent 1.17.0 bereitstellen, KI-Token vor dem 10.01.2027 erneuern (`docs/AGENT-BEREITSTELLUNG.md`).
- 🛠️ **2.53.0 vorbereitet (18.12.2026; keine Worker-Änderung; nichts veröffentlicht) – Einzelheiten `CHANGELOG.md`, `docs/KI-MODELLWAHL.md`, `docs/AGENT-BEREITSTELLUNG.md`, `docs/VL-TEST-OHNE-CLAUDE.md`**
  - **Neu (entwickelt, getestet, nicht veröffentlicht):**
    - Bearbeitungsstand je Problem und Weiterbearbeitung wiederkehrender Probleme (`js/fortschritt.js`).
    - Wochen-Vorbericht des Agenten auf der Startseite und im Paket-Fenster, ohne Doppelung und ohne neuen Menüpunkt.
    - Gedächtniseinträge mit vorbeigegangenen Terminen werden als „vielleicht veraltet“ erkannt (nur Hinweis).
    - Szenarien: Prämissenprüfung im Chat, Widerspruch bei sinkenden Gesamtzahlen, fehlende Werte keine 0, Registrierungen getrennt von Meetup- und Forms-Anmeldungen.
  - **KI-Korrektur:** fachliche Ergebnisprüfung je Übung (Abnahmetest in der Fassung aus dem Repository).
    - Gegentests zeigen: falsche Lösungen werden weiterhin abgelehnt.
    - Wirkt erst nach dem Merge, weil der Ablauf nur von `main` läuft.
    - Korrekturläufe bevorzugen gpt-oss-120b.
  - **Echte KI-Läufe 19.12.2026 (Kontingent 6/6 verbraucht, kostenlos), Einzelheiten `docs/KI-MODELLWAHL.md`:**
    - fehler-1 mit gpt-oss-120b: erster eigener Entwurfs-PR der KI (#82, Übung, nicht zusammenführen). Die Codekorrektur ist richtig und der Abnahmetest besteht. Der eigene Regressionstest ist defekt; der Ablauf von 2.52 auf main prüft ihn nicht mit der Korrektur, der Ablauf von 2.53 lehnt so etwas ab. Bewertung: Teilerfolg, kein vollständiger Durchlauf.
    - Chat-Fehler „diese Woche fällig“ (nur Symptom): gpt-oss-120b und qwen2.5-coder gescheitert (Tests rot, Formfehler, Pfadregel).
    - **Claude-Korrektur** (ausdrücklich keine KI-Leistung): `Math.max` auf Datums-Zeichenketten ergab NaN → Liste immer leer. Behoben in `js/assistant.js`, Test `tests/chat-woche-253.spec.mjs` (scheitert ohne die Korrektur).
  - **Agent-Bereitstellung:** Ein Token nur für den Worker `vivalink-agent` (Rolle Bearbeiten) ist technisch möglich und empfohlen. Nichts angelegt; Freigabe des Gründers fehlt.
  - **VL Test ohne Claude:** Abgleichskript und Anleitung vorhanden. Die Workflow-Vorlage ist inaktiv und braucht eine Pages-Umstellung im Test-Repository (nur durch den Gründer).
  - **Release 2.52.0 (Freigabe 18.12.2026):**
    - PR #80 nach grüner CI (inkl. WebKit) und Sicherheitsprüfung zusammengeführt (`39e1ed2`).
    - Pages und VL Test liefern 2.52.0.
    - Agent 1.16.0 bereitgestellt (`6aa89c07`); Gesundheit 1.16.0, Not-Aus aus, keine Störungen.
  - **7-Tage-Messung** läuft seit 16.12.2026 ≈ 23:30 UTC; Auswertung erst nach Ablauf (ab 23.12.2026 abends).
- 🛠️ **2.52.0 vorbereitet (18.12.2026; Agent 1.16.0; nichts bereitgestellt, nichts veröffentlicht) – Einzelheiten `CHANGELOG.md`, `docs/AGENT-BEREITSTELLUNG.md`**
  - **Schwächen aus `docs/PRUEFUNG-2.51.md` behoben:** Kennzahlbewertung (`js/analyse.js`), Lagebild, Dubletten, „seit N Messungen“, Rangfolge nach Fristen, Ort-Aufgabe verknüpft, Vorab- vs. Wirkungsprüfung, Recherche einmal, Wochenbericht „fehlend“ ohne Dubletten. Tests: `tests/analyse-252.spec.mjs`.
  - **Neu:** Ursachenanalyse mit sieben Erklärungen (Dafür/Dagegen/Fehlt), Zusammenhänge (kein Ursachenbeweis), fertige Arbeitsergebnisse je Paket, Entlastung nach acht Kategorien, Chat „warum“.
  - **Agent 1.16.0 vorbereitet:** Vorbericht, Fristenwächter, Maßnahmen-Rückblick, Meetup-Vorlauf, Marketing-Lücke. Bereitstellung nur nach Freigabe. Die App zeigt den Vorbericht noch nicht an.
  - **Agent-Bereitstellungsablauf ohne Claude vorbereitet, nicht aktiv:** braucht Environment `agent-bereitstellung` und Secret `CLOUDFLARE_AGENT_API_TOKEN` (legt nur der Gründer an). Ab 2.53 belegt: Ein Token nur für den einzelnen Worker `vivalink-agent` ist möglich und empfohlen (Anleitung `docs/AGENT-BEREITSTELLUNG.md`); anlegen und freigeben nur durch den Gründer.
  - **Echte KI-Korrektur 18.12.2026 (fehler-1, gpt-oss-120b, bloecke, Lauf 50259356434):** inhaltlich richtige, eigene Korrektur in beiden Versuchen. Abgelehnt wurde sie nur, weil der Übungs-Metatest `tests/ki-ablauf.spec.mjs` die Übung erneut einspielte. Das war ein Fehler im Test, behoben in 2.52. Ergebnis: kein Erfolg, kein Entwurfs-PR. Die Wiederholung wirkt erst nach dem Merge (Ablauf läuft nur von `main`).
  - **Chat-Fehler „diese Woche fällig“** (`js/assistant.js`): weiterhin für einen KI-Versuch reserviert, nicht durch Claude behoben.
  - **Prüfstand:** siehe Bericht zum PR (lokal Chromium; WebKit nur in CI).
- 🚀 **2.51.0 veröffentlicht (17.12.2026, Freigabe des Gründers):** Merge `3ba8dc7`; Pages, Live-Prüfungen Veröffentlichung (Chromium + WebKit iPhone), Agent und KI-Schutz grün; Agent ohne Änderung (nur `server/ki-core.mjs` geändert → KI-Worker). Geplanter Modellvergleich (18.12., 00:12 UTC) startet nur, wenn KI-Worker 1.5.0 aktiv ist – sonst keine Läufe auf älterer Infrastruktur.
  - **Praxisprüfung der Geschäftsfunktionen, Agent-Plan und Claude-Abhängigkeiten:** `docs/PRUEFUNG-2.51.md` (Testszenario, gekennzeichnet). Gefundener echter Fehler: lokaler Chat „diese Woche fällig“ immer leer (`js/assistant.js`, seit 2.13) – bewusst noch nicht behoben, als unabhängiger Übungsfall für die KI-Korrektur vorgesehen.
- 🛠️ **2.51.0 vorbereitet (17.12.2026; KI-Worker 1.5.0; nichts bereitgestellt) – Einzelheiten `CHANGELOG.md`, `docs/SELBSTENTWICKLUNG.md` Abschnitt 11, `docs/GESCHAEFT-PLAN.md` Abschnitt 6**
  - Prüfstand: `npm run test:local` 1996 bestanden / 0 fehlgeschlagen; CI auf PR #78 zuerst 3158 bestanden / 1 fehlgeschlagen (WebKit iPad, `diagnose.spec.mjs` Protokollgrenze 199 statt 200). Ursache: Wettlauf im Test (App schrieb zwischen zwei Messschritten selbst einen Eintrag), behoben durch Schreiben und Messen in einem Schritt; Erwartungen unverändert. Release 2.50.0: Tests auf `main` (Lauf 50110148809) grün inkl. WebKit.
  - **Ursache Kontingentsperre:** Die Tagesgrenze zählte übersprungene Zeitplanläufe und Sicherheitsprüfungen mit.
    Jetzt zählt die Grenze nur echte Korrekturläufe; der Laufname trägt die Art. Die KI-Grenzen bleiben unverändert.
  - **Fehlversuche fehler-1 (llama-3.3):** 3× „Block ohne Trennzeile“.
    Nachgestellt in der Formatprobe: Das Modell lieferte einen ERSETZEN-Block ohne Such-/Ersetzungsteilung.
    Das ist ein Format- bzw. Verfahrensproblem; über die Programmierfähigkeit sagt es noch nichts.
    Der genaue Auszug der damaligen Antwort ist nicht mehr lesbar (2.49 schrieb ihn nur in die Zusammenfassung).
  - **Neu:**
    - Verfahren `funktion`, `zeilen` und `zweistufig`
    - Herkunftsprüfung (das Werkzeug ergänzt nie Inhalt)
    - neutrale Formatprobe (`form-1`, `logik-1`, `logik-2`)
    - Pakete mit Vollständigkeit, Führungskreislauf, „wer handelt“ und gelernter Vermeidung unwirksamer Maßnahmen
    - Wirkung mit Belegen, KI-Einschätzung im Chat (nur mit Freigabe, gekennzeichnet)
  - **Echte Modellvergleiche:**
    - Formatprobe und Verfahren laufen nur von `main` (OIDC-Prüfung), also erst nach Freigabe von 2.51.
    - Vorher möglich und geplant: fehler-1 mit gpt-oss-120b und qwen2.5-coder ab 18.12.2026 00:12 UTC über den veröffentlichten 2.50-Ablauf.
- 🚀 **2.50.0 veröffentlicht (17.12.2026, Freigabe des Gründers):**
  - PR #77 nach grünen Pflicht-, Sicherheits- und WebKit-Prüfungen zusammengeführt (Merge `6de20c1`).
  - Pages liefert 2.50.0 und `js/arbeit.js`.
  - Agent 1.15.0 bereitgestellt (Version `0abeb087`, Rückkehrpunkt `94e160f1`); Gesundheit: 1.15.0, Not-Aus aus, keine Störungen.
  - Live-Prüfungen Agent und KI-Schutz grün.
  - VL Test 2.50.0 (`c6b9737`): 9 Dateien aktualisiert, 0 gelöscht, Symbole unverändert (180 `39f2ce35`, 512 `e2f9f51d`, favicon `20816b41`).
- 🛠️ **2.50.0 vorbereitet (17.12.2026; Agent 1.15.0; nichts bereitgestellt) – Einzelheiten `CHANGELOG.md`, `docs/GESCHAEFT-PLAN.md` Abschnitt 5, `docs/SELBSTENTWICKLUNG.md` Abschnitt 10**
  - **Abschlussprüfung KI-Worker 1.4.0:**
    - `/v1/ki/status` meldet 1.4.0, `korrektur: true`, Standardmodell llama-3.3, 6 Modelle.
    - Agent 1.14.0 gesund, Not-Aus aus.
    - Warnung aus Lauf #15: nur der Ablauf des Cloudflare-Tokens für den KI-Worker am 10.01.2027. Erneuern kann nur der Gründer.
  - **Übung fehler-1** (ohne Hinweise, Lauf 50079453482): 3 Antworten, alle Klasse „format“ (Block ohne Trennzeile); kein Entwurfs-PR.
    - Modellvergleich an der Tagesgrenze abgebrochen (richtig so).
    - Allgemeine Verbesserungen: Formbeispiel, Toleranz bei der Trennzeile, Formerinnerung, Diagnose im Protokoll.
  - **Geschäft (P1–P6) entwickelt und getestet:**
    - Wochenbericht mit acht Punkten.
    - Arbeitspakete mit einer Bestätigung (`paket.uebernehmen`, nie automatisch).
    - Recherchebedarf, Marketing-Woche, Vorlagen vor Fristen, Wirkung.
    - P7 nur als Messung.
  - **Agent 1.15.0:** fällt eine Quelle vorübergehend aus (z. B. OpenStreetMap), ist das Ergebnis als unvollständig gekennzeichnet.
    Die Quelle wird ohne KI-Aufruf nachgeholt (höchstens 3 Versuche im Abstand von 6 Std.).
  - **Nicht geändert:**
    - kein neues Datenformat (`SCHEMA` 8), keine neuen Berechtigungen oder Datenempfänger, keine Kosten
    - `KI_KORREKTUR_AUTO` bleibt aus, Sicherheitsmechanismen unverändert
  - **Zielbewertung unverändert** (93/93, 73/77, 32/36): Neue Fähigkeiten sind entwickelt und getestet, aber noch nicht im Betrieb nachgewiesen.
- 🚀 **2.49.0 veröffentlicht (17.12.2026, Freigabe des Gründers) – Einzelheiten in diesem Abschnitt, Plan Geschäft: `docs/GESCHAEFT-PLAN.md`**
  - **Zusammenführung:** PR #75 nach grünen Pflichtprüfungen (`test` inkl. WebKit, Sicherheitsprüfung des Korrekturablaufs) → Merge `53c976a`.
    Die Recherche-Probe war rot, weil overpass-api.de „at capacity“ (HTTP 502) meldete – externe, vorübergehende Störung, kein Programmfehler; alle übrigen 12 von 13 Plausibilitätsprüfungen grün.
  - **Agent 1.14.0** bereitgestellt (`94e160f1`, Rückkehrpunkt `8ed49ca1`); Live-Prüfung Agent (Zeitplanlauf, Gesundheit 1.14.0, Not-Aus aus, Herkunfts- und Zugangsschutz) grün – lokal und in GitHub.
  - **Live in GitHub (main):** Veröffentlichung (Koppeln, Synchronisierung inkl. Finanzen, Zugangsschutz, Test-Tresor gesperrt), Speichergrenze, KI-Schutz, Agent: grün.
    Lokal scheiterten die Sync-Live-Tests in diesem Container am Browsernetz (in GitHub grün) – Umgebungsgrenze, kein App-Fehler.
  - **VL Test 2.49.0** (`bbd2562`): neues sicheres Verfahren (Zielverzeichnis, Repository und Zweig geprüft; nur 4 geänderte Dateien kopiert; Entfernen nur einzeln benannter Dateien; Abbruch bei jeder Symboländerung). Symbole unverändert (180 `39f2ce35`, 512 `e2f9f51d`, Favicon `20816b41`).
  - **Live-Prüfung Testversion:** erster Lauf in der Kombination WebKit/iPhone rot (zweites Fenster lud die Seite nicht innerhalb von 3 Min.; Pages war 2 Min. vorher fertig), Diagnose-Wiederholung in allen 3 Kombinationen grün; erster Fehlschlag in 13 Läufen, Ursache ungeklärt – beobachten, kein Test abgeschwächt.
  - **Recherche-Probe auf main:** EZB 15,3 s (alte Grenze 12 s wäre gescheitert, neue 25 s hält); Overpass weiterhin überlastet → OSM-Zählungen fehlen mit Fehlerart „vorübergehend“, der Agent verschiebt statt aufzugeben.
  - **Beschleunigung, gemessen:** pro Stand nur noch 1 Testlauf statt 2 (vorher push + pull_request je ~40–49 Min.) → halbe Läufer-Minuten.
    Die Laufzeit eines Laufs sank nicht (49 Min., davon Tests 46 Min.). Der Doku-Schnellweg greift nur, wenn der ganze PR nur Markdown ändert. Gemessen an PR #76 (nur Doku): Pflichtlauf 54 s statt ≈ 49 Min.
  - **KI-Worker 1.4.0:** vorbereitet; Bereitstellung nur durch den Gründer (Anleitung im Abschlussbericht, Workflow „KI-Worker bereitstellen (geschützt)“).
  - **Zielbewertung unverändert** (93/93, 73/77, 32/36): keine neuen Echtbetriebsnachweise für eigenständige Korrektur oder Geschäftsergebnisse.
- 🛠️ **2.49.0 vorbereitet (17.12.2026; Agent 1.14.0, KI-Worker 1.4.0; nichts bereitgestellt) – Einzelheiten `CHANGELOG.md`, `docs/SELBSTENTWICKLUNG.md` Abschnitt 9**
  - **Korrekturablauf:**
    - Blockformat statt JSON, Fehlerklassen, Diagnose, Gegentest, kleinerer Kontext (≈11.900 Zeichen).
    - Bessere Komponentenerkennung und Testauswahl.
    - Modellwahl aus fester kostenloser Liste; der Standard ist unverändert.
    - Übungsfälle fehler-2 bis fehler-5.
  - **Recherche:** Zeitgrenzen je Quelle, 1 Wiederholung, eine OSM-Abfrage, Zwischenspeicher, gekennzeichnete Reserve,
    Fehlerarten, Verschieben statt Claude bei vorübergehendem Ausfall.
  - **Recherche-Probe mit neuem Code (Lauf 50052407499, echte Quellen):** alle 5 Abrufe erfolgreich, 13/13 Plausibilitätsprüfungen.
    - EZB 12,8 s und Overpass 39,4 s (gebündelt): Mit den alten Grenzen (12 s/30 s) wären beide gescheitert.
    - OSM-Grenze deshalb 45 s.
  - **Prüfabläufe:** kein Doppellauf mehr, Schnellprüfung nur für reine Markdown-Änderungen, Browser-Zwischenspeicher, `test:schnell`.
  - **Befund Merge-Schutz:** Claude Code handelt als Gründerkonto. Der Vorschlag steht in `docs/MERGE-SCHUTZ-VORSCHLAG.md`; nichts ist gesetzt.
  - **Nach Freigabe (Reihenfolge):**
    1. Merge des PR.
    2. Agent 1.14.0 bereitstellen.
    3. KI-Worker 1.4.0 über den geschützten Ablauf bereitstellen.
    4. Übung fehler-1 erneut ohne Hinweise, dann der Modellvergleich (≤3 Läufe je Tag).
  - **Zielbewertung unverändert** (Ziel 1 93/93, Ziel 2 73/77, Ziel 3 32/36): Es gibt keinen neuen Echtbetriebsnachweis.
- 🧪 **Erster eigener Korrekturversuch und Live-Prüfung (17.12.2026, nach den Einstellungen des Gründers)**
  - **Einstellungen live geprüft:**
    - KI-Worker meldet `1.3.0`, `korrektur: true`, `agentModus: true`; `/v1/ki/code` ohne Nachweis → 401.
    - Agent 1.13.0 gesund; Not-Aus aus; Technik-Routen ohne Nachweis → 401. Vorher lieferten `auftrag`/`ergebnis` 404, jetzt ist `korrekturAktiv` also an.
    - Pages liefert 2.48.0.
    - Geplanter Korrekturlauf 05:25 UTC wurde übersprungen, also ist der automatische Modus aus.
    - Variablen sind über die API nicht lesbar (403). Dass `KI_KORREKTUR=1` gilt, belegt der Start von `vorschlag1`.
  - **Übungslauf `fehler-1` (Lauf 50042378333; modus korrektur, quelle eingabe; ohne Beschreibung oder Hinweise von Claude)** – Ergebnis: **fehlgeschlagen**
    - Übungsfehler nur in der Arbeitskopie eingespielt.
    - OIDC-Kette funktionierte: zwei echte KI-Antworten.
    - Beide Antworten wurden verworfen: „keine gültige JSON-Antwort“.
    - Folgejobs: `test1`/`vorschlag2`/`test2` übersprungen; `abgeben` hat keinen Zweig und keinen PR angelegt und keine Meldung an den Agenten geschickt.
    - Verbrauch: 2 von 6 KI-Aufrufen, 578 von 2400 Neuronen, 1 von 3 Läufen, 33 s, 0 €.
    - Isolierte Testausführung, Ergebnisbewertung und Entwurfs-PR wurden darum **live nicht erreicht** (nur aus der Sicherheitsprüfung und lokalen Tests belegt).
  - **Ursachenanalyse (ohne Korrektur des Übungsfehlers):**
    - Die Anfrage umfasste rund 23 000 Zeichen (≈ 6–8 Tsd. Token, offline nachgebaut). Kandidaten: `js/finance.js` zuerst.
    - 289 Neuronen je Aufruf ergeben rechnerisch nur einige Hundert Ausgabe-Token, deutlich unter der Grenze von 2000. Ein Abbruch an der Tokengrenze ist darum unwahrscheinlich.
    - Wahrscheinlichste Ursache: Das verlangte Format packt einen mehrzeiligen unified diff in eine JSON-Zeichenkette. Llama 3.3 schreibt dabei typischerweise unmaskierte Zeilenumbrüche oder Anführungszeichen, und `JSON.parse` scheitert.
    - **Nicht belegbar**, weil der Rohtext der KI-Antwort aus Datenschutz- und Sicherheitsgründen nirgends gespeichert wird (Beobachtbarkeitslücke).
    - Mögliche Abhilfen an der gesperrten Werkzeug-Infrastruktur (nur per PR mit Freigabe des Gründers, keine Lösungshinweise an die KI):
      - geschwärzten Rohtext-Auszug im Laufbericht ablegen
      - Diff außerhalb des JSON in einem eigenen ```diff-Block anfordern
      - JSON-Modus von Workers AI (`response_format`) nutzen
  - **Recherche-Probe** (Lauf 50042462468, Referenzort der Probe; dieselbe Abruf- und Kennzeichnungslogik wie im Agenten):
    - Gelungen: Wikidata (Einwohner, Fläche), Eurostat-Bevölkerung (NUTS 3) und Eurostat-HVPI (2,7 % für 2026-11). Alles als Fakt mit Stand oder Quelle gekennzeichnet; 0 verdächtige Fremdtexte.
    - Gescheitert: EZB (Zeitgrenze 12 s) und OpenStreetMap (überlastet).
    - Ein echter Rechercheauftrag des Agenten entsteht nur aus einem App-Auftrag (Meetup-Ort / Markteinführung). Claude kann ihn nicht auslösen, daher ist er noch **unbestätigt**.
  - **7-Tage-Messung:** läuft laut Code seit dem ersten Zeitplanlauf 16.12. ≈ 23:30 UTC. Einsehbar nur in der App; Claude hat keinen D1-Lesezugriff (Token ohne D1-Rechte, Fehler 7403 – gewollt).
  - **Zielbewertung 17.12.2026** (belegt / erwartet):

    | Ziel | Belegt | Erwartet |
    | --- | --- | --- |
    | 1 | 93 % | 93 % |
    | 2 | 73 % | 77 % |
    | 3 | 32 % | 36 % |

    Belegt bleibt unverändert, weil die eigene Korrektur gescheitert ist. Bei Ziel 2 sinkt der erwartete Wert um 1, weil das Antwortformat ein nachgewiesenes Hindernis ist.
- 🔧 **App 2.48.0 / Agent 1.13.0 / KI-Worker 1.3.0 (Auftrag „Version 2.48.0“, 16.12.2026): Selbstentwicklung ohne Claude – vorbereitet, nicht veröffentlicht** (Einzelheiten `docs/SELBSTENTWICKLUNG.md`, `CHANGELOG.md`)
  - **Geschützter Korrekturablauf** `.github/workflows/ki-korrektur.yml`:
    - Ablauf: Analyse → Korrektur → isolierte Tests → höchstens 1 Überarbeitung → Entwurfs-Pull-Request mit Testergebnissen.
    - Identität nur über kurzlebiges GitHub-OIDC (`server/oidc.mjs`), kein gespeicherter Schlüssel.
    - **Technische Trennung (Härtung nach Freigabe 16.12.2026):** KI-Vorschlag (OIDC, kein erzeugter Code), Testjobs (`permissions: {}`, anonymer Klon, erzeugter Code nur als Benutzer `kitest` ohne sudo/Gruppen, leere Umgebung, kein Netz außer lokal), Abgabe (Diff nur aus dem Vorschlagsjob, erneut geprüft, nur `git apply`; Zweige `ki/korrektur-*`).
    - Gesperrt für KI-Änderungen: Workflows, Skripte, Sicherheits-/Autonomie-/Synchronisierungscode, Server-Kern, Testkonfiguration; bestehende Tests nur ergänzen. Echte Sicherheitsprüfung auf GitHub-Läufer: 12 von 12 Isolationsprüfungen bestanden.
    - **Übungsmodus** für den ersten eigenen Korrekturversuch: fester künstlicher Fehler `fehler-1` (CSV-Kontoauszug, Einnahmen/Ausgaben vertauscht) nur in der Arbeitskopie; KI sieht nur das Symptom; PR „ÜBUNG – NICHT ZUSAMMENFÜHREN“, keine Meldung an den Agenten. Lokal geprüft: mit Fehler schlägt `tests/finanzen.spec.mjs` an (1 von 8), ohne Fehler 8 von 8.
    - Kein Push auf `main`, kein Merge, keine Genehmigung. `tests.yml` wird ausdrücklich auf dem Zweig gestartet.
    - Grenzen: 3 Läufe/Tag, 40 Min., 6 KI-Aufrufe/Tag, 2400 Neuronen/Tag.
  - **KI-Worker 1.3.0:** `/v1/ki/code` nur mit OIDC-Nachweis dieses Workflows auf `main`; `KORREKTUR_AKTIV="1"` nach Freigabe 3/6 (16.12.2026), wirksam erst mit Repository-Variable `KI_KORREKTUR=1`.
  - **Agent 1.13.0:**
    - Technik-Warteschlange (App meldet, Workflow holt ab und meldet zurück).
    - Wartung bei ausgeschalteten Geräten: Fortsetzen pausierter Abrufe mit Wirkungsprüfung; Claude-Aufträge nach 72 h beenden; Token-Erinnerung ab 30 Tagen vor 10.01.2027.
    - Eigene Internetrecherche (Wikidata, Eurostat, EZB, OSM; gekennzeichnet, injektionsgeschützt; Schalter `rechercheAktiv` aus, Freigabe 7 erteilt).
    - **Live-Probe 16.12.2026** (`recherche-probe.yml`, ohne Rechte): Wikidata, Eurostat-Bevölkerung, Eurostat-HVPI (2,7 % für 2026-11) und EZB-Einlagezins aktuell und plausibel. EZB-HVPI-Reihen für Deutschland enden bei 2025-12 → Inflation jetzt aus Eurostat; ältere Werte werden als „veraltet, nicht überprüfbar“ gekennzeichnet. overpass-api.de war in allen Läufen überlastet (502 bzw. Zeitgrenze 30 s) → OSM-Zählungen fehlen dann mit Fehlermeldung; andere Overpass-Betreiber wären neue Empfänger (Entscheidung des Gründers).
    - 7-Tage-Messung echt/Routine/Simulation getrennt.
  - **App:**
    - Mehr › Autonomie: Schalter „Korrekturablauf“ und „Internetrecherche“ (nur Gründer).
    - Ehrlicher Hinweis: Die geplante Claude-Aufgabe hat keinen GitHub-Schreibzugang.
    - Störungen gehen bei Freigabe an die Warteschlange.
    - Hintergrund-Agent › Aufträge › „Messung Echtbetrieb“.
  - **Wartung:** checkout@v5, setup-node@v5, upload-artifact@v6; Warnung im Bereitstellungsablauf 30 Tage vor Token-Ablauf.
  - **Schutzregel Forms:** Zusammenfassung lehnt Felder wie `formsAnmeldungen`, `interessenten`, `kunden` ab (Test in `tests/agent-auftrag.spec.mjs`).
  - **Freigaben unverändert:** `kat.fristen`, `kat.wissen`, `kat.entwuerfe` bis 14.01.2027; `kat.widerspruch` aus. Web Push aus.
  - **Stand der Abgabe (17.12.2026):**
    - PR #74 nach grünen Pflichtprüfungen (`test` ×2, `sicherheitspruefung`) zusammengeführt (Freigabe 1), Merge `ec97357`. Nicht verpflichtend und rot: Recherche-Probe (nur OpenStreetMap überlastet).
    - Agent 1.13.0 bereitgestellt (Freigabe 2): Version `8ed49ca1`, Gesundheitsprüfung 1.13.0, Technik-Routen ohne Nachweis 401/404, Live-Prüfungen Agent/Veröffentlichung/Speichergrenze/Verwaltung grün; Pages liefert 2.48.0.
    - VL Test 2.48.0 = `b52326d` (nur Quellvermerk; Symbole unverändert).
    - `npm run test:local`: 1937 bestanden, 0 fehlgeschlagen.
    - Noch nicht wirksam (Schritte des Gründers): KI-Worker 1.3.0, `KI_KORREKTUR=1`, Actions-Einstellung für Pull Requests, Schalter „Korrekturablauf“ und „Internetrecherche“ in der App. Darum noch kein echter Korrekturversuch und kein Rechercheauftrag des Agenten.
  - **CI-Befunde behoben:**
    - Der isolierte Testlauf des Korrekturwerkzeugs startete in Actions nicht, weil der Port des laufenden Testservers belegt war. Lokal hätte er den fremden Server mitbenutzt.
    - Jetzt `PW_EIGENER_SERVER`: Ein belegter Port wird als „nicht ausgeführt“ gemeldet; der Kreislauf endet ohne weitere KI-Aufrufe.
    - Ein WebKit-Update-Test lud während der ersten Service-Worker-Installation neu und blieb in „installing“ stehen. Jetzt wartet der Test vorher.
  - **Erwartet rot bis zur Bereitstellung:**
    - Live-Prüfung Agent (live 1.12.0 ≠ 1.13.0)
    - Live-Prüfung Veröffentlichung (Pages 2.47.0 ≠ 2.48.0)
  - **Zielbewertung 16.12.2026** (gleiche Skala; belegt = in Produktion beobachtet, erwartet = nach Freigaben):

    | Ziel | Belegt | Erwartet |
    | --- | --- | --- |
    | 1 | 93 % | 93 % |
    | 2 | 73 % | 78 % |
    | 3 | 32 % | 36 % |

    Neue Fähigkeiten sind nicht aktiviert, darum steigt der belegte Wert nicht.
  - **Offene Schritte des Gründers (Freigaben 3–7 erteilt, Ausführung nur durch ihn):**
    - KI-Worker 1.3.0 über den geschützten Ablauf „KI-Worker bereitstellen (geschützt)“ (erst `probe`, dann `bereitstellen`)
    - Repository-Variable `KI_KORREKTUR=1` (`KI_KORREKTUR_AUTO` bleibt aus)
    - Actions › General › Workflow permissions: „Allow GitHub Actions to create and approve pull requests“
    - App › Mehr › Autonomie: „Korrekturablauf“ und „Internetrecherche“ einschalten
    - danach: Übung `fehler-1` starten (Claude beobachtet nur)
    - KI-Token vor dem 10.01.2027 erneuern
- 🔧 **App 2.47.0 / Agent 1.12.0 / KI-Worker 1.2.0 (Auftrag „Vivalink Management AI – Version 2.47.0“, 16.12.2026): Unabhängigkeit von Claude** (Einzelheiten `CHANGELOG.md`, `docs/UNABHAENGIGKEIT.md`, `docs/AGENT.md` 8g, `docs/FEHLERKREISLAUF.md` 4)
  - **Agent 1.12.0:**
    - Analyseaufträge beantwortet zuerst der eigene KI-Worker. Das Ergebnis wird geprüft und als „KI-Analyse ohne
      Quellen“ gekennzeichnet; Claude nur noch, wenn die Antwort die Prüfung nicht besteht.
    - Recherchen mit belegten Quellen bleiben bei Claude.
    - Claude-Anbindung abschaltbar (Einstellung oder `CLAUDE_AUS=1`): Claude-Kanal antwortet dann 423, und es entstehen
      keine Claude-Aufträge.
    - KI-Tagesgrenze 6 → 12.
  - **KI-Worker 1.2.0 (vorbereitet):** Teilbudget des Agenten 2.000 → 4.000 Neurons, Gesamtbudget 8.000 unverändert
    (kostenlos).
  - **App:**
    - Reparaturverfahren mit Wirkungsprüfung: Sync, Speicher, Kennzahlen, Agent-Status.
    - Schleifenschutz: 2 Versuche je Störung in 24 h, 30 Min. Abstand.
    - KI-Analyse unbekannter Fehler vor jeder Meldung an Claude (nur technische Angaben, 3 je Tag).
    - Schalter „Claude-Anbindung“ unter Mehr › Autonomie.
  - **Codekorrektur-Werkzeug** `scripts/ki-korrektur.mjs`: prüft und testet Vorschläge auf einem lokalen Zweig und
    überträgt nie. Es ist vorbereitet, aber nicht aktiv: Vorschläge durch den eigenen KI-Worker bräuchten neue
    Berechtigungen (Zustimmung des Gründers).
  - **Isolierter Unabhängigkeitstest** mit abgeschalteter Claude-Anbindung (künstliche Daten, Produktion unberührt):
    `tests/agent-1120.spec.mjs`, `tests/autonomie-2470.spec.mjs`. Ergebnisse in `docs/UNABHAENGIGKEIT.md` Abschnitt 4.
  - **§9-Prüfungen (16.12.2026, nur lesend):**
    - Produktion gesund: Agent 1.11.0 (letzter Lauf vor 10 Min., Not-Aus aus, keine Störungen), KI 1.1.1
      (Agent-Modus an), Pages 2.46.1.
    - Regelwerk `main-schutz` aktiv (4 Regeln, keine Ausnahmen, `can_bypass: never`).
    - Nicht von außen prüfbar, weil Geräteanmeldung nötig: Abschluss des Integrationstests 1.11.0+ki1.1.1
      (App-Schritt), Korrektur der 6 Lernbewertungen, Wirkung der 3 Kategorie-Freigaben, Lauf-Ergebnisse. Diese Punkte
      sind in der App unter Mehr › Hintergrund-Agent und Mehr › Autonomie sichtbar.
  - **Freigaben unverändert:** `kat.fristen`, `kat.wissen`, `kat.entwuerfe` bis 14.01.2027; `kat.widerspruch` AUS.
    Keine neue Freigabe, keine Laufzeitverlängerung.
  - **Veröffentlicht 16.12.2026 (Freigabe des Gründers):** PR #73 → Merge `83470b1`; Pages liefert 2.47.0; Agent
    1.12.0 bereitgestellt (Version `4e82354b`, Rückkehrpunkt `b1bf70be` = 1.11.0; `CLAUDE_AUS` nicht gesetzt →
    Claude-Anbindung und geplante Claude-Aufgabe bleiben als Rückfall aktiv).
  - **Nachkontrolle (16.12.2026):**
    - Agent-Gesundheit 1.12.0, erster Lauf unter 1.12.0 ohne Störung, Not-Aus aus.
    - Alle Agent-Routen ohne Sitzung 401, fremder Origin 403; KI-Worker ohne Anmeldung 401 (Chat) bzw. 403 (Agent-Modus).
    - Live-App (iPhone, iPad, frisches Profil): 2.47.0, keine Konsolenfehler.
    - Echte Reparatur in der Live-App (künstlicher Speicherfehler, isoliertes Profil): repariert, Wirkung bestätigt,
      nichts an Claude gesendet.
    - Geplante Claude-Aufgabe aktiv (viermal täglich, letzter Lauf erfolgreich).
    - Nicht von außen prüfbar (Geräteanmeldung nötig): echter Austausch App ↔ Agent ↔ KI mit Ihren Daten,
      KI-zuerst-Antworten in Agent-Aufträgen.
  - **KI-Worker 1.2.0 live (16.12.2026, vom Gründer gestartet):** Lauf #10 (probe) und #11 (bereitstellen) grün;
    Token nur für vivalink-ki (alles andere gesperrt, Ablauf 10.01.2027), Bindungen unverändert, Gesundheitsprüfung
    1.2.0 mit Agent-Modus an. Einzige Warnung: GitHub-Hinweis zur Node-20-Abkündigung der Aktionen `checkout@v4`/
    `setup-node@v4` (ohne Auswirkung; Anpassung bei Gelegenheit).
  - **Abschlussprüfung:** `systemstand.mjs` zeigt App 2.47.0, Sync gesund, KI 1.2.0, Agent 1.12.0 (ohne Not-Aus und
    Störungen). Nicht von außen prüfbar (Geräteanmeldung; das Bereitstellungs-Token hat bewusst keinen Datenbankzugriff):
    tatsächliche KI-Aufrufe des Agenten (Zähler x/12), KI-zuerst in echten Aufträgen, KI-Analyse in der App,
    Integrationstest. Sichtbar in der App unter Mehr › Hintergrund-Agent.
  - **Testversion „VL Test“ 2.47.0** (`e8086f3`, Symbol-Prüfsummen unverändert).
  - **Prüfungen:** `npm run test:local` 1875 bestanden (ein Zeitmessungs-Test danach repariert und 90/90 wiederholt
    bestanden), `check:sensitive`, `check:syntax`, `check:deploy` in Ordnung; WebKit in GitHub Actions (PR #73).
- 🔧 **App 2.46.0 / Agent 1.11.0 (Auftrag „Vivalink Management AI 2.46.0“, 15.12.2026): Fehlerkreislauf, ehrliche Laufergebnisse, fertige Arbeitsergebnisse** (Einzelheiten `CHANGELOG.md`, `docs/FEHLERKREISLAUF.md`, `docs/AGENT.md` 8f, `docs/AUTONOMIE-MESSUNG.md` 6, `docs/DARSTELLUNG.md` 2.46)
  - **Freigaben unverändert:** `kat.fristen`, `kat.wissen`, `kat.entwuerfe` bis 14.01.2027; `kat.widerspruch` AUS. Keine neue Freigabe, keine Laufzeitverlängerung, keine Erweiterung einer Kategorie (die Entwurfs-Überarbeitung übernimmt nur der Gründer per Tipp).
  - **Ursache „Technisch fehlgeschlagen:“ ohne Text:** `L.fehler` war ein Feld und damit immer wahr. Behoben; Ausnahmen haben eigenen Zweig und nie leeren Text.
  - **Ursache „6 unwirksam“ (Agent) vs. 0 (lokal):** Agent rechnete den Lernstand nur montags neu. Ab 1.11.0 sofortige Neubewertung bei Regeländerung.
  - **„2/6“:** Anfragen des Agenten an den eigenen KI-Worker gegen sein Tageslimit 6 (kein bezahltes Kontingent); Fehlversuche zählen mit; ab 1.11.0 mit Erfolgszähler.
  - **Anmeldeweg:** Die Angabe „Registrierung über vivalink.me“ war die Vorgabe des Programms (alte Formularanmeldung), nie bestätigt. Ab 2.46 „noch nicht bestätigt“ mit genau einer Rückfrage an den Gründer.
  - **Geplante Claude-Aufgabe** (`trig_01RW3j5hzZvAH8XZxNGEjhiZ`): Prompt nutzt den strukturierten Reparaturauftrag und das prüfbare Rückmeldeformat; Grenzen unverändert, ergänzt um „keinen Pull Request selbst freigeben, keine geschützten Abläufe umgehen, keine Änderung von Sicherheitsrichtlinien“.
  - **Noch nicht auf echtem Gerät bestätigt:** Darstellung von Zahlen/Feldern auf dem iPhone, Fehlerkreislauf mit einem echten Fehler, Übernahme einer Überarbeitung, Lernkorrektur nach Bereitstellung von Agent 1.11.0.
  - **Veröffentlicht 15.12.2026 (vom Gründer freigegeben):** App 2.46.0 (PR #71, Merge `771e7b0`) und 2.46.1 (PR #72, Merge `c8452a3`); CI je grün (2970 bzw. 2975 bestanden, 0 fehlgeschlagen, inkl. WebKit iPhone/iPad); GitHub Pages zeigt 2.46.1; VL Test 2.46.1 (`fc37b0d`, Symbol-Prüfsummen unverändert). KI-Worker 1.1.1 gesund. **Agent 1.11.0 bereitgestellt am 15.12.2026 18:48 UTC** (Version `b1bf70be`, Rückweg `c7051c99` = 1.10.0), nach dem geplanten Claude-Lauf 18:37 UTC (keine Störung, kein offener Auftrag). Integrationstest 1.10.0+ki1.1.1: Claude-Schritt 16:26 UTC erledigt, App-Schritt nach dem Öffnen der App durch den Gründer; der Abschluss selbst ist von außen nicht lesbar (Cloudflare-Schlüssel darf bewusst nur bereitstellen). Gesundheit: 1.11.0, Not-Aus aus, keine Störungen. Vorher/Nachher: Sync und KI unverändert; einzige Abweichung die erwartete App-Version (2.45.0 → 2.46.1), daher kein Rückbau. Integrationstest 1.11.0+ki1.1.1: vom Agenten um 19:00 UTC angelegt; Claude-Schritt 19:01 UTC durch die geplante Aufgabe angenommen und abgegeben („Kanal funktioniert“); App-Schritt folgt beim nächsten Öffnen der App.
  - **2.46.1 – gefunden durch den eigenen Fehlerkreislauf-Testlauf:** Folgeauftrag am selben Tag trug dieselbe Kennung wie der erste und wäre von der Claude-Aufgabe als „bereits in Bearbeitung“ übersprungen worden. Behoben, Regressionstest `tests/worker.spec.mjs` „TESTLAUF Fehlerkreislauf“ (echter Worker, nur künstliche Daten). Nebenbei behoben: unzuverlässiger WebKit-Test (Ursache: Testserver schloss ruhende Verbindungen nach 5 s).
  - **TESTLAUF mit der echten Claude-Aufgabe (isoliert, keine echte Arbeit):** einmalige geplante Aufgabe in der Umgebung „Vivalink“, lokales Test-Postfach, eigenes Zufalls-Token. Ergebnis: Meldung abgeholt, Schleifenschutz korrekt (kein Zweig), Analyse „in main bereits behoben (f2d1739)“, Rückmeldung angekommen, App-Bewertung `korrektur`, Meldung danach geschlossen. Ein nachträglich angehängter Zusatztext beim vorgezogenen regulären Lauf wurde von der Claude-Aufgabe zu Recht nicht als Anweisung angenommen (Schutz gegen untergeschobene Aufträge wirkt).
  - **GitHub-Zugang der geplanten Aufgabe (geprüft 15.12. 18:58 UTC, nur lesend):** Die Meldung „GH_TOKEN ungültig“ ist irreführend – `GH_TOKEN` ist in allen Cloud-Sitzungen nur ein Platzhalter, den der Netzwerk-Proxy ersetzt. Tatsächliche Ursache: Der geplanten Aufgabe ist **kein Repository mit GitHub-Zugang zugeordnet**. `gh api` antwortet mit HTTP 403 „GitHub access to this repository is not enabled for this session“; nur anonymes Lesen (Klonen, `git ls-remote`) funktioniert, weil das Repository öffentlich ist. Folge: Im Ernstfall kann die Aufgabe eine Korrektur zwar lokal vorbereiten, aber weder einen Zweig pushen noch einen Pull Request anlegen. Lösung mit geringsten Rechten (Gründer): in der Routine nur `vivalink-management/vivalink-ai` als Repository auswählen (nicht `-test`), kein persönliches Token als Variable oder Geheimnis. Zusätzlich empfohlen: Regelwerk für `main` (nur über Pull Request, kein Force-Push, kein Löschen; Gründer als Ausnahme), weil `main` derzeit ungeschützt ist und Schreibrechte sonst technisch auch `main` erreichen würden.
  - **Regelwerk `main-schutz` (Freigabe des Gründers 16.12.2026):** nur Pull Request, kein Force-Push, kein Löschen, Pflichtprüfung `test`, keine Ausnahmen. Die Claude-Umgebung darf Repository-Einstellungen nicht schreiben (Proxy: „Write access … not permitted“) – daher fertige Importdatei `docs/github/main-schutz.json` mit Anleitung `docs/github/MAIN-SCHUTZ.md`; Einrichtung durch den Gründer, danach lesende Wirksamkeitsprüfung durch Claude. **Eingerichtet vom Gründer am 16.12.2026, lesend geprüft:** Regelwerk 29691340 aktiv, Regeln deletion, non_fast_forward, pull_request, required_status_checks (`test`); Ausnahmen leer; `current_user_can_bypass: never` (auch das Gründer-Konto, mit dem Claude handelt, kann nicht umgehen). Hinweis: GitHub setzte zusätzlich `require_extra_approval_for_unattributed_changes` – beim ersten Zusammenführen beobachten.
  - **Geplante Aufgabe angepasst (16.12.2026):** Pull Request über `gh api` (REST) statt „GitHub-Werkzeug“; `gh auth status` ausdrücklich kein Hinweis; scheitert Push/PR mit 403, meldet sie „Korrektur lokal fertig, aber nicht übertragen – GitHub-Schreibzugang fehlt“ (statt stillem Verlust); Grenzen ergänzt: keine Merge-Endpunkte, kein Auto-Merge, keine Genehmigung, keine Änderung an Einstellungen, Regelwerken oder Zweigschutz, kein Force-Push. Wirksam ab dem nächsten Lauf; mit Schreibzugang erst, wenn der Gründer der Routine das Repository zuordnet.
  - **Repository für die geplante Aufgabe (geprüft 16.12.2026):** (1) Sitzungen der per Schnittstelle angelegten Aufgabe haben weder GitHub-Zugang (403) noch das Werkzeug `add_repo`; nachträgliche Zuordnung weder per Schnittstelle noch in deren Einstellungen möglich. (2) Eine von Claude gestartete Sitzung mit Repository-Quelle hat Zugang (Lesen ok, Schreibrecht, Regelwerk sichtbar), verweigert aber Schreibaktionen aus einer zeitgesteuerten Weckung, weil die Anweisung nicht direkt vom Gründer kommt – richtig so. (3) Lösung: Der Gründer legt die Routine selbst mit Repository-Auswahl an – Anleitung und einzufügende Anweisung in `docs/github/ROUTINE-STOERUNGSPRUEFUNG.md`; danach schaltet Claude die alte Aufgabe ab (nicht löschen).
- 🧭 **Unabhängigkeit von Claude (Vorgabe des Gründers 16.12.2026, dauerhaft):** Ziel ist die vollständige technische Unabhängigkeit von Claude, nicht nur die automatische Beauftragung. Die Claude-Anbindung (geplante Aufgabe, Claude-Kanal des Agenten) ist eine **Übergangslösung**; keine Architektur, die dauerhaft zwingend Claude voraussetzt.
  - **Grundsatz:** Claude ist ein austauschbarer Ausführender hinter offenen Schnittstellen, nie Voraussetzung für Betrieb, Erkennung, Bewertung oder Freigabe. Reparaturauftrag (16 Felder) und Agent-Aufträge sind bereits anbieterneutrales JSON im eigenen Postfach bzw. in der eigenen D1; jede Gegenstelle kann sie abholen.
  - **Läuft heute ohne Claude:** Fehlererkennung, Fehlerkreislauf, Ergebnisprüfung, Funktionsprüfung und Abschluss (App); interne Reparaturen über den Ursachen-Katalog; Agent-Zyklus (Lagebild, Lernen, Überwachung); KI-Worker (eigener Worker, kostenloses Kontingent); CI-Prüfungen und Regelwerk.
  - **Braucht heute noch Claude:** Codekorrekturen für unbekannte Fehler und Recherche-/Analyseaufträge. Messgröße: Kennzahl „Fehler ohne Claude behoben / über Claude“ (`claudeAbhaengigkeit()` in `js/uebersicht.js`).
  - **Nächste Schritte (je mit Freigabe):** (1) Ursachen-Katalog um weitere selbstheilende Maßnahmen erweitern, damit weniger Fehler eine Codeänderung brauchen; (2) Recherche-/Analyseaufträge zuerst an den eigenen KI-Worker, Claude nur als Rückfall; (3) Ausführenden-Kennung im Auftrag (`ausfuehrender`), damit Claude ohne Umbau ersetzt oder abgeschaltet werden kann; (4) eigene GitHub-Automatik-Kennung (GitHub-App nur mit Schreibrecht auf Arbeitszweige) statt Handeln im Gründer-Konto.
  - **Stand 15.12.2026 (Nachmittag):** PR #71 offen, lokal 1846 bestanden / 0 fehlgeschlagen / 234 übersprungen (echter Worker und gerätebedingte Projekte, laufen in CI). VL Test 2.46.0 aktualisiert (`e88c7a9`, Symbol-Hashes unverändert). **Nicht veröffentlicht:** Merge in `main` und Bereitstellung von Agent 1.11.0 warten auf die Freigabe des Gründers.
  - **Ziele (kritisch, gleiche Skala; keine Erhöhung für Funktionen oder Tests allein):**
    - Ziel 1 ≈ 93 % (unverändert: ehrlichere Laufergebnisse, Einordnung, Kennzahlen – noch nicht veröffentlicht).
    - Ziel 2 ≈ 72 % (unverändert: Fehlerkreislauf und Auftragsprüfung entwickelt und getestet, aber weder veröffentlicht noch mit einem echten Fehler durchlaufen).
    - Ziel 3 ≈ 31 % (unverändert: null echte Nutzer, Arbeit bei ausgeschalteten Geräten nur über Agent und Claude-Takt, keine neue Außenwirkung).
- ✅ **App 2.45.0 / Agent 1.10.0 (Auftrag „Vivalink Management AI 2.45.0“, 15.12.2026): freigegebene Arbeit wird tatsächlich erledigt** (Einzelheiten `CHANGELOG.md`, `docs/AGENT.md` 8e, `docs/AUTONOMIE-MESSUNG.md` §4–§5, `docs/DARSTELLUNG.md` 2.45)
  - **Aktive Kategorie-Freigaben (vom Gründer persönlich, bis 14.01.2027):** `kat.fristen`, `kat.wissen`, `kat.entwuerfe`.
    - `kat.widerspruch` bleibt bewusst AUS.
  - **Veröffentlicht 15.12.2026:** CI grün (alle Prüfläufe einschließlich WebKit iPhone/iPad), PR #70 zusammengeführt (`60a73af`), GitHub Pages zeigt 2.45.0, Agent 1.10.0 hochgeladen (`c7051c99`, Bindungen unverändert, kein Push), Gesundheitsprüfung ok, Not-Aus aus, keine Störungen; Anfragen ohne Anmeldung werden mit 403 abgewiesen. Vorher/Nachher-Vergleich: Sync und KI unverändert, einzige Abweichung die erwartete App-Version. VL Test 2.45.0 (`d47aaf7`), Symbol-Prüfsummen unverändert (180 `39f2ce35`, 512 `e2f9f51d`, favicon `20816b41`).
  - **Noch nicht auf echtem Gerät bestätigt:** Unschärfe-Lösung (`#kopfrand`), Kategorie-Läufe mit echten Daten (laufen beim nächsten App-Start), Lernkorrektur (nächste Wochenauswertung des Agenten), Integrationstest 1.10.0+ki1.1.1 (zum Veröffentlichungszeitpunkt lag kein Agent-Auftrag vor).
    - Laufzeiten, Grenzen und Inhalte bleiben unverändert; jede Erweiterung braucht eine gesonderte persönliche Freigabe.
  - **Lauf:** Ursache von „Vor Kurzem gelaufen … 0 ausgeführt“: Der manuelle Lauf war durch die 6-Stunden-Sperre
    blockiert, und der Freigabestand fehlte im Prüfstand.
    - Behoben: Die Sperre gilt nur für den automatischen Start; nach einer Freigabe folgt sofort eine gezielte Prüfung.
    - Ergebnisarten sind sichtbar, und nichts wird doppelt ausgeführt.
    - Beim nächsten App-Start laufen die drei Kategorien wirklich, weil der alte Prüfstand keinen Freigabeteil enthält
      und deshalb als „verändert“ gilt.
  - **Entwürfe:** Die 8 Entwürfe mit vergangenem Datum blieben liegen, weil die automatische Markierung „Termin … ist
    vorbei“ als Inhaltsmangel galt und sich über die Faktenprüfung bei jedem Lauf verschachtelte. Behoben, mit Auflösung
    der Altmarkierungen.
  - **Daten:**
    - GitHub-Meldungen sind keine Finanzentwürfe mehr; falsche, unbearbeitete Entwürfe werden nachvollziehbar verworfen.
    - Rechnung und Zahlung werden ohne Doppelbuchung zugeordnet.
    - Historische Meetup-Daten erzeugen keinen Widerspruch; überholte Sync-Konflikte werden ohne Überschreiben
      abgeschlossen.
    - Vorhandene Claude-Recherche wird genutzt statt neu beauftragt.
    - Vorschläge sind gebündelt; falsche „unwirksam“-Bewertungen sind korrigiert.
    - Lagebild als Momentaufnahme gekennzeichnet; Eingang gegliedert; Sicherheitshinweise zusammengeführt.
  - **Zusammenfassung (§13):** Vom Gründer seit 14.12.2026 12:21 freigegeben, am 15.12. 00:25:02 erneut übertragen. Für
    Claude ist der Status von außen nicht prüfbar und wird deshalb als „vom Gründer bestätigt“ geführt, nicht als
    geprüft. Die frühere Aussage „nicht freigegeben“ ist korrigiert.
  - **Unschärfe:** Probe G hat die Lage am oberen Rand als Ursache bestätigt. Dauerhafte Lösung: deckender Kopfrand von
    mindestens 12 px, ohne die App zu verschieben. Ob das wirkt, zeigt nur das echte iPhone.
  - **Symbol:** iOS aktualisiert installierte Symbole nicht. Weg über ein zweites Symbol plus E2E-Kopplung
    (`docs/DARSTELLUNG.md`).
- ✅ **App 2.44.0 / Agent 1.9.0 (veröffentlicht 14.12.2026, PR #69, Auftrag „Vivalink Management AI 2.44.0“): Kategorie-Freigaben, Integrationstest je KI-Version, Navigation mit fünf Bereichen, Original-Logo** (Einzelheiten `CHANGELOG.md`, `docs/AGENT.md` 8d, `docs/AUTONOMIE-MESSUNG.md` §2, `docs/DARSTELLUNG.md` 2.44)
  - **KI-Worker 1.1.1 live bestätigt (§4):** echter Prüfaufruf über den Claude-Kanal am 14.12. um 21:09 UTC: Status 200, Antwort „OK“ in 4,4 s, Modell llama-3.3-70b. Anmeldung, Rückfrage und Verarbeitung funktionieren. Damit war der blockierte Rückweg (2.43) die Ursache, und sie ist behoben.
  - **Integrationstest (§5, §6):** Agent 1.9.0 legt je KI-Version genau einen Test an. Ältere offene Tests (1.8.0, 1.8.1) enden als „überholt“, nie als Erfolg; der Verlauf bleibt. **Live (14.12., 22:45 UTC):** Der Agent 1.9.0 hat den Test „1.9.0+ki1.1.1“ selbst angelegt. Der Claude-Schritt wurde über den Agent-Kanal abgeholt, angenommen und abgegeben (Befund „Kanal funktioniert“). Offen ist nur der App-Schritt: Er läuft, sobald du die App öffnest. Erst wenn alle Pflichtschritte erledigt sind, zählt der Test als erfolgreich.
  - **Kategorie-Freigaben (§8):** vier interne Kategorien, alle AUS, bis du sie einschaltest. Ohne Einschalten ändert sich am Verhalten nichts.
  - **Navigation, Gedächtnis, Insta, Startseite (§16–§20):** untere Leiste Start – Aufgaben – Insta – KI-Chat – Mehr; Gedächtnis unter „Mehr“; kein „Systeme“ auf Start. Doppelte Einstiege geprüft: Agent, Synchronisierung und Finanzen sind je genau einmal (unter „Mehr“) erreichbar. „Auf einen Blick“ und die Instagram-Karte bleiben als Zustand mit Verweis, nicht als zweites Menü.
  - **App-Symbol (§21):** aus der Originaldatei neu erzeugt. Das bisherige Symbol (seit 2.35) war bereits dieselbe Bildmarke.
    - Sieht das iPhone ein anderes Symbol, liegt das am Symbol-Zwischenspeicher von iOS: Eine installierte Home-Bildschirm-App übernimmt neue Symbole nicht.
    - Abhilfe ohne Datenverlust: die App NICHT löschen. In Safari die App-Adresse öffnen, „Teilen › Zum Home-Bildschirm“ wählen und so ein zweites Symbol anlegen. Es zeigt das neue Logo, hat aber einen eigenen Speicher.
    - Die Daten kommen über die bestehende Ende-zu-Ende-Synchronisierung. Die neue Installation muss dazu einmal mit dem Wiederherstellungscode gekoppelt werden; das ist der einzige Zusatzschritt.
    - Erst wenn dort alles vollständig ist, das alte Symbol entfernen. Ohne diesen Schritt bleibt einfach das alte Symbol sichtbar, und alles funktioniert weiter.
  - **Unschärfe (§22):** Ursache auf dem Gerät weiterhin nicht nachgewiesen. Neue Probe G prüft gezielt die Lage unter der Statusleiste; es gibt keine vermutete Korrektur.
  - **Web Push (§23):** geprüft, bleibt AUS (keine neue externe Datenübermittlung ohne deine Zustimmung). Der Sperrbildschirm-Text bleibt neutral („Neue wichtige Meldung“). Zum Einschalten wären nötig: deine Zustimmung, VAPID-Schlüssel als Worker-Geheimnis und das Einschalten auf dem Gerät.
  - **Claude-Takt (§9):** Die geplante Aufgabe läuft jetzt viermal täglich (7:37, 11:37, 19:37, 22:37 Uhr) im bestehenden Pro-Abo. Keine API, kein direkter Aufruf; leere Läufe dauern unter einer Minute.
  - **Ziele (kritisch, gleiche Skala; keine Erhöhung für Funktionen oder Tests allein):**
    - Ziel 1 ≈ 93 % (unverändert: klarere Navigation und Startseite, im Alltag nicht erprobt).
    - Ziel 2 ≈ 72 % (+1: Die KI-Kette ist erstmals live nachgewiesen (21:09 UTC). Kategorie-Freigaben können Vorbereitetes selbst übernehmen, sind aber AUS, bis du sie einschaltest – daher keine weitere Erhöhung).
    - Ziel 3 ≈ 31 % (unverändert: null echte Nutzer, Zusammenfassung weiter nicht freigegeben, keine neue Außenwirkung).
      **Korrektur 15.12.2026:** „Zusammenfassung weiter nicht freigegeben“ war falsch. Du hattest sie am 14.12.2026 um 12:21 freigegeben, am 15.12. um 00:25:02 wurde sie erneut übertragen. Die Aussage stammte aus älterem Text dieses Dokuments und wurde nicht am tatsächlichen Stand geprüft. Den Status kann Claude von außen nicht prüfen, weil er nur mit Geräteanmeldung abrufbar ist. Er wird künftig als „unbekannt“ bzw. „vom Gründer bestätigt“ angegeben.
- ✅ **App 2.43.0 / Agent 1.8.1 (veröffentlicht 14.12.2026, PR #67/#68) / KI-Worker 1.1.1 vorbereitet: KI-Fehlerursachen, gemeinsames Wissen, vollständige Entscheidungsvorlagen, ehrliche Wirkung, Datenkonflikte** (Einzelheiten `CHANGELOG.md`, `docs/AGENT.md` Abschnitt 8c)
  - **KI-Worker „ohne Antwort … 1/6“ (§4):** Fehlerklassen getrennt (nicht erreichbar, Rückweg blockiert, Anmeldung abgelehnt, Agent-Modus aus, Kontingent, Modell, Tagesgrenze). Wahrscheinliche Ursache: Cloudflare blockiert Abrufe zwischen Workern derselben workers.dev-Zone (Fehler 1042) – der KI-Worker erreicht den Agenten für die Einmal-Kennung nicht. Gegenmaßnahme `global_fetch_strictly_public` in beiden Workern; KI 1.1.1 meldet den blockierten Rückweg als 502 statt als Anmeldefehler (ohne Sperre, ohne Modellaufruf). Echter Prüfaufruf über den Claude-Kanal (höchstens 3/Tag). **KI 1.1.1 bereitstellen bleibt dein geschützter Schritt** (Workflow `ki-bereitstellung`: probe, dann bereitstellen).
  - **Integrationstest (§5):** höchstens 3 Wiederholungen mit Abstand; erfolgreich nur, wenn alle Pflichtschritte erledigt sind; kontrolliertes Ende ohne Schleife.
  - **Gemeinsames Wissen (§6, §7):** geprüfte Claude-Ergebnisse 30 Tage je Thema/Region wiederverwendet, laufende Aufträge mitgenutzt; Chat/Strategie/Vorlagen zeigen sie als extern (nie „Fakt“). Claude-Ergebnisse werden nach Herkunft als „Recherche-Ergebnis“ eingeordnet, nie als „Rechnung/Beleg“ (Ursache: Inhaltsprüfung lief vor der Herkunftsprüfung); Finanz-Entwürfe nicht betroffen. Gehört ein Ergebnis zu einer offenen Vorlage, wird das im Eingang ausgewiesen; es bleibt offen, weil deine Bewertung in das Lernen eingeht.
  - **Chat (§8):** Absichtserkennung; Fragen ändern nichts; „Löse das Problem …“ ist jetzt ein Problemlösungsauftrag (vorher als Information erkannt); „5 Maßnahmen“ mit Warum/Ziel/KI selbst/vorbereitet/du; lange Berichte mit aufklappbaren Einzelheiten.
  - **Entscheidungsvorlagen (§12), Eingang (§13), Wochenvorschläge (§14):** alle Abschnitte, Knöpfe annehmen/ablehnen/zurückstellen („angenommen“ ≠ „gelöst“); Wochenanalysen 30.11./07.12./14.12. in einer Karte mit neu/wiederholt.
  - **Datenkonflikte (§15):** Meetup-Datum aus Karte, Verwaltung, Gedächtnis, Aufgaben und Instagram-Entwürfen verglichen, mit Änderungszeit angezeigt, nie überschrieben, nicht als feststehend an Agent/Chat; ältere Zusammenfassung überschreibt keine neuere; 0 % bei 0 Einladungen = „unbekannt“ (kein Befund).
  - **Lernen (§16) und Kennzahlen (§17):** „unwirksam“ nur bei gemessener Wirkung (5 Zustände); „erfolgreich“ aufgeteilt nach Routine/eigene Arbeit/Claude/App/Tests; übersprungene Prüfung zählt nicht als Erfolg; belegte Geschäftswirkung getrennt.
  - **Oberer Rand (§19):** deckender 16-px-Randstreifen nur mit oberem Sicherheitsbereich gegen die Randunschärfe von iOS. Automatisch nicht prüfbar – Bestätigung auf dem echten iPhone nötig.
  - **Web Push (§20):** geprüft, bleibt AUS. Keine neuen Rechte, keine Kosten, kein neues Datenformat (SCHEMA 8), E2E und Zusammenfassungsumfang unverändert; die bestehende Freigabe der Zusammenfassung bleibt gültig.
  - **Testzahl 2.41.1 → 2.42.0:** kein Test entfernt; Node-Tests liefen vorher je Browserprojekt dreifach (139 × 3), jetzt einmal; eindeutige Tests 730 → 766.
  - **Bereitstellung (14.12.):** CI PR #67 2× grün; Token-Prüfung bestanden; Agent 1.8.0 (`01a27ace`) bereitgestellt, Bindungen unverändert (kein `PUSH_AKTIV`/VAPID). Live fiel auf: der neue Prüfaufruf wurde von der Torprüfung in `agent-worker.js` mit „forbidden“ abgewiesen (Route nur im Kern eingetragen) → **Agent 1.8.1** (PR #68, CI 2× grün nach Behebung eines unzuverlässigen WebKit-Tests und Neustart eines Jobs, dessen Browser-Installation im Zeitlimit hing), Version `75014876`. Vorher/Nachher: Synchronisierung, KI und App unverändert, Agent gesund, ohne Not-Aus; ohne Anmeldung 403/401. Pages und Testversion 2.43.0.
  - **Echter KI-Aufruf (19:04 UTC, über den Claude-Kanal):** Agent erreicht den KI-Worker; dessen Rückfrage beim Agenten kommt nicht an (`rueckfrage_fehlt`, KI 1.1.0 antwortet 401, `rueckfrageAngekommen: false`). Damit ist die Ursache von „KI-Worker ohne Antwort“ belegt: blockierter Worker-zu-Worker-Abruf vom KI-Worker zum Agenten – nicht Kontingent, Modell oder Anmeldung. **Behebung = KI-Worker 1.1.1 (mit `global_fetch_strictly_public`) über den geschützten Workflow `ki-bereitstellung` (probe, dann bereitstellen).** Danach erneut `agent-ki-probe` (höchstens 3/Tag).
  - Claude-Postfach live geprüft: Sitzung aufgebaut, derzeit kein Auftrag. Lokale Tests 1747 bestanden, 0 fehlgeschlagen (226 nur CI/echter Worker); CI 2808 bestanden.
  - **Ziele (kritisch, gleiche Skala):** Ziel 1 ≈ 93 % (unverändert: Verbesserungen an Vorlagen, Chat-Absicht und Datenkonflikten, aber im Alltag noch nicht erprobt) · Ziel 2 ≈ 71 % (unverändert: Ursachenanalyse und ehrlichere Kennzahlen entwickelt; die KI-Kette ist live weiterhin unterbrochen, bis 1.1.1 bereitsteht) · Ziel 3 ≈ 31 % (unverändert: null echte Nutzer, Strategiehilfen vorbereitet).
- ✅ **App 2.42.0 / Agent 1.7.0 (veröffentlicht 14.12.2026, PR #66, Merge `c99b206`; Agent-Version `69de09a9`, Rückkehrpunkt `b6ade848`): selbstständiger Management-Kreislauf mit Ursachen, Lösungsvergleich, Claude-Zusammenarbeit, Eingangsordnung, Lernen, Autonomiekennzahlen, Web Push vorbereitet (aus)**
  - **Strategie (§8/§9):** Befunde aus der freigegebenen Zusammenfassung (Markteinführung planen, Marketing-Stillstand, unwirksame Maßnahmen, Fristenballung, Wachstumshemmnis) werden nach Ebene (strategisch/operativ/technisch/Verwaltung) eingeordnet; die Ursache unterdrückt ihre Symptome. Je Befund Plan mit Lösung, Claude-Analyse/Recherche und **Entscheidungsvorlage** (Ursache, Optionen A/B/C mit Aufwand, Risiko, Wirkung, 0 €; begründete Empfehlung; Erfolgskontrolle; bereits selbst erledigt; Claude-Ergebnis als extern/ungeprüft), höchstens 1500 Zeichen. Abhängige Schritte warten höchstens 72 h, dann geht die Vorlage ohne sie weiter. Ziele werden nie als beschlossen gespeichert; Entscheidungen bleiben beim Gründer.
  - **Claude (§6):** neue Arten Marketingkonzept, Wettbewerb, Conversion-Analyse, Maßnahmen-Review, Agent-Verbesserung, Integrationstest; Grenzen 4 offen, 6 je Tag, 3 je Abruf. Kein Sofortaufruf – nur die geplanten Aufgaben (07:37/19:37). Ergebnisse werden geprüft (Qualität), bleiben externe Information.
  - **Eingang (§11):** Einordnung in Entscheidung/extern/Claude/eigen/sonstiges mit Grund, warum offen; nur eigene Hinweis-Doppelungen werden zusammengeführt (Verlauf 30 Einträge); nichts wird zur Statistik geschlossen.
  - **Lernen (§10):** Entscheidungen des Gründers (angenommen/abgelehnt/später) je Art; oft abgelehnte Arten werden zurückgestellt bzw. die aufwandsärmste Option empfohlen; Belegstufen bestätigt/Vermutung/keine Datengrundlage; Schwächen führen zu Agent-Verbesserungsaufträgen an Claude. Kein Modelltraining, keine Rechteerweiterung.
  - **Autonomiekennzahlen (§14):** Stufen Analyse/Vorbereitung/Ausführung/belegte Wirkung, Routine getrennt, Testaufträge getrennt, geschäftliche Wirkung getrennt; Anzeige Hintergrund-Agent › Aufträge › „Selbstständigkeit“. Freigabe-Analyse und drei vorbereitete Kategorie-Freigaben (**nicht aktiv**): `docs/AUTONOMIE-MESSUNG.md`.
  - **Prüfsummen-Doppelung (§15):** Ursache: Prüfsumme enthält den Erstellzeitpunkt; Doppeltippen/automatische Erneuerung erzeugten zwei Übertragungen in derselben Minute. Behoben in App (Sperre, gemeinsamer Vorgang, „Unverändert – bereits übertragen“) und Agent (gleicher Inhalt < 10 Min. → keine zweite Speicherung).
  - **Integrationstest (§15):** je Agent-Version einmal ein gekennzeichneter Testauftrag über App, Agent, KI-Worker und Claude (getrennt gezählt, kein Eingangseintrag).
  - **Web Push (§13):** vollständig vorbereitet und getestet (VAPID über WebCrypto, leerer Inhalt, Text nur „Neue wichtige Meldung“, höchstens 3/Tag, 2 h Abstand, Ruhezeit 22–7 Uhr, Not-Aus, Abmeldung bei 410). **AUS** – Einschalten braucht deine Freigabe (`docs/WEB-PUSH-PRUEFUNG.md`).
  - **Testeffizienz (§16):** 18 reine Node-Testdateien laufen einmal (Projekt `node`) statt je Browserprojekt; kein Test entfernt oder abgeschwächt. `npm run test:local`: 1708 bestanden, 0 fehlgeschlagen, 20,2 Min. (vorher 1964 Durchläufe, weil dieselben Node-Tests dreifach liefen).
  - Keine Kosten, keine neuen Rechte, kein neues Datenformat, E2E und Zusammenfassungsumfang unverändert; `agent-email.mjs`, `connectors.mjs` unverändert. Enthält auch den Dokumentationsstand `1f9930b`.
  - **Bereitstellung:** CI 2 × 2750 bestanden (nach zwei Testkorrekturen: WebKit ohne PushManager zeigt korrekt den Hinweis statt des Knopfs; vorbestehender unzuverlässiger Test, dessen Zeitstempel zufällig „120“ enthalten konnte). Token-Prüfung bestanden, Bindungen unverändert (kein `PUSH_AKTIV`/VAPID → Push aus), Agent 1.7.0 gesund, ohne Not-Aus; Synchronisierung und KI unverändert; Endpunkte ohne Anmeldung 403; Pages 2.42.0 (App und Testversion).
  - **Live-Nachweis Claude-Kreislauf (14.12.):** echter Agent-Auftrag „Meetup-Ort“ (Recherche in der Startregion) in dieser Sitzung abgeholt, angenommen, mit öffentlichen Quellen bearbeitet und abgegeben; danach entstand automatisch der Integrationstest 1.7.0, ebenfalls abgeholt und abgegeben. Nach dem nächsten Lauf kein erneuter Versuch → beide Ergebnisse angenommen. Die Prüfung selbst ist nur in der App sichtbar (nicht von hier einsehbar). Geplante Aufgabe „Störungsprüfung“ bearbeitet jetzt bis zu 3 Aufträge je Lauf mit Hinweisen je Auftragsart.
  - **Offen für dich:** Entscheidungsvorlagen im Eingang beantworten (Annehmen/Ablehnen/Später – der Agent lernt daraus); Zusammenfassung freigeben (nur wenn gewünscht – ohne sie bleiben die strategischen Befunde aus); Web Push nur auf deinen Wunsch einschalten (`docs/WEB-PUSH-PRUEFUNG.md`). Kategorie-Freigaben in `docs/AUTONOMIE-MESSUNG.md` sind nur vorbereitet.
  - **Ziele (kritisch, gleiche Skala):** Ziel 1 ≈ 93 % (unverändert) · Ziel 2 ≈ 71 % (+2: Ursachenanalyse, Lösungsvergleich mit Entscheidungsvorlage, Eingangsordnung und Lernen aus Entscheidungen aktiviert; Claude-Kreislauf live einmal vollständig durchlaufen) · Ziel 3 ≈ 31 % (+1: erste echte Claude-Recherche aus dem Agenten erledigt; Zusammenfassung weiter nicht freigegeben, daher strategische Befunde im Betrieb noch nicht aktiv; null echte Nutzer).
- ✅ **App 2.41.1 / Agent 1.6.1 (veröffentlicht 14.12.2026, PR #65, Merge `d628170`; Agent-Version `b6ade848`, Rückkehrpunkt `260f7f13`): Zusammenfassung freigeben, Zusammenspiel der vier Komponenten korrigiert**
  - **Gründer-Befund:** Claude-Postfach gekoppelt; KI-Workflow #2 (probe) und #3 (bereitstellen) erfolgreich; „Freigeben (ausgeschaltet)“ reagiert nicht; „Widerrufen und löschen“ funktioniert; 17 offene Vorgänge.
  - **Ursache „Freigeben“:** In 2.41.0 absichtlich deaktiviert (`disabled`), Agent antwortete 423 (`ZF_AKTIV = false`), und die App hatte keinen Sendeweg – technisch die damalige Vorgabe „aus“, in der Oberfläche aber unverständlich. **Behoben:** `ZF_AKTIV = true` (verfügbar, nicht freigegeben); in der App Bestätigungskarte → Freigabe (`agent.zf_freigeben`, Stufe 2, nur Gründer) → sofortige Übertragung; Erneuerung höchstens alle 12 h (`agent.zf_senden`, nur mit gültiger Freigabe beim Agenten); Status (freigegeben seit, letzte Übertragung, Prüfsumme, Epoche); Widerruf löscht beim Agenten und beendet das Senden; verständliche Fehlermeldungen (ausgeschaltet, nicht erreichbar, nicht zugeordnet, Freigabe abgelaufen, abgelehnt, zu viele Anfragen). **Ohne deine persönliche Freigabe wird nichts übertragen.**
  - **KI-Worker 1.1.0** live (`/v1/ki/status`: Version 1.1.0, `agentModus: true`). Bisher nutzte der Agent ihn nur bei Störungen/Besucherveränderungen – ein Einsatz war daher nicht belegt. Neu: tägliche KI-Einordnung des Lagebilds (nur Zahlen/Kategorien, im Tageslimit 6) und Nachweis `ki:letzter`/`ki:letzterOk`.
  - **Claude über das Postfach:** Kanal live geprüft (Sitzung geöffnet, „Kein Auftrag des Agenten vorhanden“); geplante Aufgabe 14.12. 06:37 UTC erfolgreich ohne Auftrag. Claude hat noch **keinen** Auftrag bearbeitet, weil keiner für Claude entstand: Die App-Store-Recherche wartete hinter dem App-Schritt (behoben).
  - **3-Tage-Simulation des echten Agenten** (Takt 15 Min., App 2×/Tag, Claude 2×/Tag) fand: einmalige Befunde alle 12 h neu angelegt (App-Store 4×, Webseiten-Sicherheit 6× – Scheinaktivität), sequenzielle Blockade delegierter Schritte, doppelte Eingangseinträge. **Agent 1.6.1:** erledigter Zustand 60 Tage gemerkt (Bestand aus 1.6.0 einmalig nachgeschlagen), unabhängige Schritte laufen parallel, Bezug auf vorhandene Vorgänge, „Kunden-App erstmals im App Store“ geht in der Entscheidungsvorlage auf, Eingang wird aufgeräumt (Hinweise mit behobener Ursache, höchstens 10 je Lauf; Entscheidungen/E-Mail/Kundenservice bleiben). Nach der Korrektur: je Befund genau ein Auftrag, Claude-Recherche vergeben und erledigt, 3 unterschiedliche Eingangseinträge.
  - **17 offene Vorgänge:** echte Inhalte nicht einsehbar (kein Zugang ohne Gerät, Datenbank für das Agent-Token gesperrt – so gewollt). Wahrscheinliche Ursachen: Doppelungen (Webseiten-Sicherheit aus Prüfung und Auftrag; App-Store-Meldung + Entscheidung + Claude-Ergebnis), wiederholt angelegte Aufträge, dazu E-Mail-, Kundenservice-, Beleg- und App-Store-Vorgänge (verfallen nach 14 Tagen). Selbst erledigen darf der Agent nur eigene Hinweise ohne fortbestehende Ursache und Doppelungen (jetzt umgesetzt); Entscheidungen und Vorgänge mit Außenbezug bleiben bei dir.
  - **App:** Aufträge › Zusammenarbeit (KI-Gegenstelle, Claude-Sitzung, App-Abruf).
  - Keine neuen Rechte, keine Kosten, kein neues Datenformat, E2E-Verschlüsselung unverändert; `agent-email.mjs`, `connectors.mjs` unverändert.
  - **Bereitstellung Agent:** Token-Prüfung bestanden (nur `vivalink-agent`), Bindungen und Variablen unverändert, Vorher/Nachher: Synchronisierung und KI unverändert, Agent 1.6.1 gesund, ohne Not-Aus, Zeitplan läuft; App wechselte erwartungsgemäß 2.41.0 → 2.41.1. Endpunkte ohne Anmeldung 403. Claude-Kanal nach der Bereitstellung: „Kein Auftrag des Agenten vorhanden“ (erledigte Befunde werden bewusst nicht neu angelegt).
  - Prüfungen: `npm run test:local` 1964 bestanden, 0 fehlgeschlagen (226 nur in CI/mit echtem Worker); CI (GitHub Actions inkl. WebKit, echter Worker) 2× 3278 bestanden, 0 fehlgeschlagen (35,2/35,4 Min.); `check:syntax`, `check:sensitive`, `check:deploy` grün; Bildschirmfotos iPhone/iPad selbst geprüft.
  - **Offen für dich:** Zusammenfassung freigeben (Hintergrund-Agent › Zusammenfassung › „Freigeben …“ › „Ja, freigeben“) – nur wenn gewünscht. Nicht automatisch prüfbar: Verhalten in der Home-Bildschirm-App auf dem Gerät.
  - **Ziele (kritisch, gleiche Skala):** Ziel 1 ≈ 93 % (unverändert) · Ziel 2 ≈ 69 % (+1: Agent erkennt, plant, delegiert parallel und räumt selbst auf, ohne Scheinaktivität; im Betrieb noch nicht beobachtet) · Ziel 3 ≈ 30 % (+1: KI-Worker und Claude-Kanal produktiv angebunden, Zusammenfassung verfügbar; Claude hat noch keinen Auftrag bearbeitet, Zusammenfassung nicht freigegeben, null echte Nutzer).
- 🔧 **Korrektur 11.12.2026 (ohne neue App-Version): KI-Bereitstellungsablauf und unzuverlässiger Test**
  - Gründer-Rückmeldung: Claude-Postfach gekoppelt; Agent meldet zwei erfolgreich abgeschlossene Aufträge, keine fehlgeschlagenen. Das ist der erste Nachweis aus dem Betrieb (Stufe „tatsächlich ausgeführt“).
  - Workflow „KI-Worker bereitstellen“ Lauf #1 (probe) scheiterte vor jeder Cloudflare-Anfrage: Playwright-Browser fehlten. Jetzt installiert der Ablauf Chromium mit Systembibliotheken selbst. Bei der Durchsicht gefunden und behoben:
    - wrangler bekam keine Kontokennung (`CLOUDFLARE_ACCOUNT_ID`).
    - Der Rückkehrpunkt hing von der Sortierung der API ab.
    - Neu: Bindungs-/Variablenabgleich vor jedem Hochladen, nur lesend, im Zweifel gesperrt.
  - Tests-Lauf #508 (WebKit/iPhone, `sync-groesse`) war unzuverlässig: `freePort()` gab Ports frei, die ein paralleler Testprozess erneut bekommen konnte. Der Update-Test sprach deshalb mit einem 2.41.0-Server statt mit 2.18.1. Jetzt hat jeder Testprozess einen eigenen Portbereich unterhalb der Betriebssystem-Ports. Neuer Test: `tests/testports.spec.mjs`.
  - Die KI-Worker-Bereitstellung bleibt bei dir: Workflow erneut im Modus „probe“ starten und freigeben, danach „bereitstellen“.
- ✅ **App 2.41.0 / Agent 1.6.0 (veröffentlicht 11.12.2026, PR #63, Merge `5d23a8f`; Agent-Version `260f7f13`, Rückkehrpunkt `67492158`): zentrale Auftragswarteschlange, Management-Kreislauf im Agenten, Claude-Kanal, Zusammenfassung v2 (aus), geschützter KI-Bereitstellungsablauf**
  - **Architektur:** Der Agent ist der zentrale Taktgeber. Gemeinsame Auftragswarteschlange (`server/agent-auftrag.mjs`, Tabelle `ag_auftraege`) mit 13 Zuständen und festen Übergängen; „ausgeführt“ nur mit Nachweis, „erfolgreich“ nur nach bestandener Prüfung. Ausführende: Agent (Werkzeuge), App (verschlüsselte Daten, nur auf dem Gerät), Claude (über das Postfach), KI-Worker (Agent-Modus, noch nicht bereitgestellt). Einzelheiten `docs/AGENT.md` Abschnitt 8a.
  - **Schutz:** eindeutiger Schlüssel gegen Dubletten, Versionsprüfung, Leases (Agent 30 Min., App 2 h, Claude 26 h), Grenzen je Lauf und Tag, 12 h Abkühlung, Werkzeugkatalog nur „lesen“/„vorbereiten“ mit unabhängiger Richtlinienprüfung (Not-Aus, Stufen, Quelle, Schema).
  - **Kreislauf:** Störung, wiederkehrende Störung, Webseiten-Sicherheit, Kunden-App im Store, Besucher-Veränderung, erste Einnahmen, überfällige Kundenanfragen, Lagebild (täglich), Erfolgsprüfung (montags); Wirkung wird gemessen, die Behebung von Störungen nicht dem Agenten zugeschrieben.
  - **Claude-Kanal:** Einmal-Kennung über das Postfach, Sitzung 30 Min., Stufen erstellt/übermittelt/angenommen/eingegangen/überprüft, strenges Ergebnisschema, Ergebnisse als externe Information. Geplante Aufgabe „Störungsprüfung“ (07:37/19:37) prüft ab jetzt nach der Störungsmeldung auch Agent-Aufträge (Kostenbremse: sofort beenden, wenn keiner vorliegt). **Live geprüft 11.12.:** Anmeldung erreicht den Agenten, Antwort 423 „Postfach nicht gekoppelt“ – wartet auf das einmalige Koppeln in der App (Hintergrund-Agent › Aufträge › „Claude-Postfach koppeln“).
  - **App:** Abschnitt „Aufträge“ (offen/zuletzt, Status, Schritte, Nachweis, Prüfung, Claude-Stufen, Lagebild, Lernstand, 7-Tage-Zahlen, Abbrechen); App-Aufträge (höchstens alle 30 Min., Rückmeldung nur `{ok, art, anzahl}`); Einmal-Kennungen im Postfach werden ignoriert.
  - **Zusammenfassung v2** (`docs/AGENT-ZUSAMMENFASSUNG.md`, 15 Felder, nur Kategorien/Zahlen/Daten): Vorschau und Feldliste in der App, **Übertragung aus** (`ZF_AKTIV = false`, „Freigeben“ deaktiviert), Widerruf löscht und erhöht die Epoche.
  - **KI-Worker 1.1.0 (vorbereitet, nicht bereitgestellt):** Version im Status, lange Antworten (1500 Token) nur bei Tagesrest ≥ 3000 Neuronen, Agent-Modus (höchstens 6/Tag, Teilbudget 2000). Workflow `ki-bereitstellung.yml` (manuell, nur `main`, Environment mit deiner Freigabe, Token-Prüfung, Rückkehrpunkt, Gesundheitsprüfung, automatische Rückkehr). Falls `/accounts` mit dem Token nicht lesbar ist, braucht das Environment die Variable `CF_ACCOUNT_ID`.
  - **Web Push:** nur geprüft (`docs/WEB-PUSH-PRUEFUNG.md`), nichts aktiviert.
  - **Bereitstellung Agent:** Token-Prüfung bestanden (nur `vivalink-agent`), Upload mit unveränderten Bindungen und Variablen, Vorher/Nachher: Synchronisierung und KI unverändert, Agent 1.6.0 gesund, ohne Not-Aus; App wechselte erwartungsgemäß 2.40.0 → 2.41.0 (Pages). Endpunkte ohne Anmeldung 403.
  - Prüfungen: `npm run test:local` 1934 bestanden, 0 fehlgeschlagen (226 nur in CI/mit echtem Worker); CI (GitHub Actions inkl. WebKit, echter Worker) 3228 bestanden, 0 fehlgeschlagen (39,1 bzw. 34,6 Min. – knapp unter der 40-Minuten-Grenze, Risiko bleibt).
  - **Ziele (vorläufig, kritisch, gleiche Skala):** Ziel 1 ≈ 93 % (unverändert) · Ziel 2 ≈ 68 % (+2: Erkennen → Planen → Ausführen → Prüfen läuft jetzt aktiviert im Agenten bei ausgeschalteten Geräten; noch kein beobachteter Auftrag im Betrieb) · Ziel 3 ≈ 29 % (+1: Claude-Kanal und App-Aufträge aktiviert, aber Claude-Postfach noch nicht gekoppelt, Zusammenfassung aus, KI-Worker nicht bereitgestellt; null echte Nutzer). A (technische/operative Autonomie) gestiegen; B (belegter Geschäftserfolg) unverändert 0.
- ✅ **App 2.40.0 (veröffentlicht 10.12.2026, PR #62, Merge `c5432f4`; Agent unverändert 1.5.2): Handlungsschwerpunkte, Phasen mit Belegen, Lösungsentwicklung, Nutzergewinnungsplan, Darstellungsdiagnose** (Auftrag „Vivalink Management AI – Entwicklungsauftrag 2.40.0“; Veröffentlichung nach vollständiger Prüfung laut Auftrag §17). Kein neues Datenformat (SCHEMA 8), keine neuen Rechte, keine Kosten, keine Außenwirkung.
  - **Handlungsschwerpunkte** (`js/strategie.js`, neu): Befunde und Maßnahmen werden zu Geschäftsschwerpunkten gebündelt und je Teil eingeordnet (strategisches Ziel, operative Maßnahme, Arbeitsschritt, technisches Problem, fehlende Information, Verwaltung, Symptom). Rang nach Phase, Wichtigkeit und Nutzergewinnung – ein technisches Detail überholt nie die Gewinnung erster Kunden. „Wer handelt“ nie großzügiger als `POLICY`.
  - **Phasen** (Entwicklung … Wachstum) nur aus Belegen mit Quelle, Zeit, Plattform und Bedeutung; Widersprüche werden benannt; Store ≠ Markteinführung; unbekannt bleibt unbekannt. Verbindlich: Startregion aus bestätigtem Wissen, Neustart der App, Formularanmeldungen und Testkonten zählen nicht als Nutzer, Meetup-Datum belegt keine Durchführung.
  - **Lösungen statt „Information fehlt“:** Entscheidungsvorlage (z. B. Meetup-Ort: Optionen, Kriterien, Risiken, Empfehlung, Vorlage, Rechercheauftrag) – ohne erfundene Orte, Preise oder Ergebnisse; neutrale Bewertung, wo das Urteil des Gründers entscheidet. Statusstufen Problem erkannt / Lösung entwickelt / vorbereitet / ausgeführt / Ergebnis überprüft / Wirkung nachgewiesen; eine Web-Prüfung zählt erst mit Ergebnis.
  - **Nutzergewinnungsplan** (T5) beginnt bei null, nur kostenlose Wege ohne bestätigtes Budget; nur ausdrückliche Planfragen erzeugen ihn, allgemeine Beratungsfragen bleiben beim Sprachmodell.
  - **Instagram:** veraltete Entwürfe werden vor dem Verschieben geprüft (Phase, Belege, Wiederholung, Inhalt); nur saubere werden neu terminiert, problematische bekommen einen Überarbeitungshinweis, Beinahe-Doppelungen werden abgelegt. Veröffentlichen bleibt beim Gründer.
  - **Leeres operatives Ziel:** begründeter, unbestätigter Vorschlag im KI-Kontext; keiner, wenn Phase und Region unbekannt sind.
  - **Lernen:** bewährte Maßnahmen, wiederkehrende Ursachenbereiche, liegengebliebene Aufgaben – nur aus echten Daten; regelbasiert bzw. gespeicherte Erfahrung, ausdrücklich kein Modelltraining.
  - **Darstellungsdiagnose (§13):** misst den echten Startseiten-Titel (auch aus „Mehr“, Startseite wird dafür kurz gezeichnet) und meldet ohne Messung keinen Erfolg; Vergleich im Kontext. Ursache der Unschärfe auf dem Gerät weiterhin nicht nachgewiesen.
  - **Agent-Zusammenfassung bei ausgeschalteten Geräten – vorbereitet, AUS** (`server/zusammenfassung.mjs`, `docs/AGENT-ZUSAMMENFASSUNG.md`): Positivliste, keine Kontaktdaten/Beträge, Prüfsumme, Veraltungserkennung, Widerruf löscht; nicht angebunden, nicht bereitgestellt, keine Datenübermittlung. Aktivierung nur mit ausdrücklicher Freigabe.
  - **Antwortlänge (§10):** Ursache der kurzen Antworten ist die feste 800-Token-Grenze im KI-Worker. Stufen kurz/normal/lang (400/800/1200) in App und `server/ki-core.mjs` vorbereitet; der Worker ist **nicht** neu bereitgestellt (mit dem vorhandenen Token nicht möglich) – bis dahin wirkt weiter 800.
  - **Leistung:** Chromium, Median aus 5 Runden gegen 2.39.0: Start 186→205 ms (Streuung zwischen Läufen ±30 ms; vermutlich zusätzliche Skriptdatei, nicht nachgewiesen), Aufgaben 24,6→26,4, Gedächtnis 66,7→66,8, übrige ~33 ms unverändert. Ein Rückschritt im Gedächtnis-Tab (+10–17 ms durch Schwerpunkt-Berechnung im automatischen Lauf) wurde per CPU-Profil gefunden und vor dem Commit behoben.
  - **CI-Zeitgrenze:** Die Suite erreichte am 10.12. die 40-Minuten-Grenze (alle Tests auf GitHub-Rechnern gleichmäßig 15–36 % langsamer, lokal kein Unterschied 2.39/2.40). Grenze auf 52 Min., Ablauf auf 76 Min. erhöht; kein Test übersprungen oder abgeschwächt.
  - Prüfungen: `npm run test:local` 1859 bestanden, 0 fehlgeschlagen (226 nur in CI/mit echtem Worker); CI (GitHub Actions inkl. WebKit) 3103 bestanden, 0 fehlgeschlagen (41,2 Min.; vorher an der 40-Min.-Grenze abgebrochen, siehe oben), CI-Leistungsmessung main→2.40: Chromium Start 227→233 ms, Gedächtnis 83→80; WebKit Start 203→208, Gedächtnis 227→239, Finanzen 224→217 (Streuung im Bereich bisheriger Läufe); `check:syntax`, `check:sensitive`, `check:deploy` grün; Pages 2.40.0 (App und Testversion); VL Test 2.40.0 `4072871`; Live-Prüfung und Live-Prüfung Veröffentlichung grün. Neu `tests/ui-2400.spec.mjs` (13 Tests) und Layoutprüfung 2.40 (Chromium und WebKit, iPhone und iPad); geänderte Erwartungen nur, wo der Auftrag das Verhalten ändert (Diagnose „Gemessen: ja“, Lauf-Bericht mit Schwerpunkten).
  - **Ziele (kritisch, gleiche Skala; keine Erhöhung für Funktionen oder Tests allein):** Ziel 1 ≈ 93 % (unverändert: bessere Einordnung, aber nicht auf dem Gerät bestätigt) · Ziel 2 ≈ 66 % (+1: Lösungsentwicklung mit Entscheidungsvorlagen, Prüfung vor dem Verschieben, Statusstufen – entwickelt, getestet, aktiviert; nicht auf dem Gerät bestätigt, nicht praktisch erprobt) · Ziel 3 ≈ 28 % (unverändert: Arbeit bei ausgeschalteten Geräten nur vorbereitet und aus, keine Außenwirkung, null echte Nutzer).
- ✅ **App 2.39.0 (veröffentlicht 10.12.2026, PR #61, Merge `25c48de`; Agent unverändert 1.5.2): Fähigkeitenkatalog, handelnder Chat („Management-Lauf“), strategische Maßnahmen, Ursachenanalyse Unschärfe** (Auftrag „Entwicklungsauftrag: Vivalink Management AI 2.39.0 – Intelligenz, Eigeninitiative und tatsächliche Autonomie“; Veröffentlichung nach bestandenen Prüfungen laut Auftrag §20). Kein neues Datenformat (SCHEMA 8 unverändert), keine neuen Rechte (POLICY nur um interne Stufe-0/1-Schritte ergänzt: `lauf.run`, `studio.check`, `plan.link`), keine Kosten, keine Außenwirkung.
  - **Ursachen der drei iPhone-Tests:** T1 – Maßnahmen wurden von der KI frei formuliert (Nummer 8, „vollständig selbstständig“, keine Bündelung, Veröffentlichungsreife fehlte) → Liste jetzt deterministisch aus `kxMassnahmen` (genau n, Rang nach Phase, Meetup-Bündel, Veröffentlichungsreife, „wer handelt“ nie großzügiger als `POLICY`), KI nur als geprüfter Kommentar. T2 – „erledige alles“ hatte keine ausführende Komponente → `js/lauf.js`: Management-Lauf mit echten, protokollierten Schritten (Selbstreparatur, Studio-Prüfung, Befund↔Aufgabe verknüpfen, Entwürfe, Webprüfung über den Agenten höchstens alle 12 h), Ergebnisprüfung (vorher/nachher), Rückgängig und Bericht in sechs Gruppen; vorbereitete Lösungen nur mit deinem Tipp („Alle N vorbereiteten Lösungen übernehmen“, Sicherungspunkt, rückgängig). T3 – keine zentrale Fähigkeitenliste, Antwort von der KI erzeugt und abgeschnitten → `js/faehig.js`: maschinenlesbarer Katalog in sechs Kategorien, Kategorie immer die strengere aus Katalog und `POLICY`, Antwort ohne KI (nicht abschneidbar), eigener Abschnitt „bei ausgeschaltetem iPhone und iPad“; Katalog auch unter Mehr › Autonomie.
  - **Weitere Punkte:** Lauf beim Öffnen höchstens alle 6 h, Wiederholungsschutz (gleicher Stand < 10 min), Not-Aus gilt; Zielvorschlag bei leerem Ziel (Phase + Startregion, keine Zahlen); bestätigte Einträge ohne Inhalt werden nicht mehr gespeichert (Ursache der leeren Einträge); Rückblick-Entwürfe ohne Beleg → Korrektur bzw. Ablage, Beitragsdatum ≠ Meetup-Termin; Finanzen: Rechnung ↔ Zahlungsbestätigung, E-Mail-Datum ≠ Frist, unbekannt ≠ 0 €; Lernstand mit Erkenntnissen und ausdrücklich „kein Modelltraining“; abgeschnittene KI-Antworten erkannt, einmal fortgesetzt oder gekennzeichnet; Selbstreparatur-Wiederholungen waren bereits begrenzt (keine Änderung nötig).
  - **Unschärfe (§16):** systematische Analyse in `docs/DARSTELLUNG.md`; im Browser (iPhone/iPad-Größen) liegt der Titel auf ganzen Pixeln, ohne Ebenen und ohne Zoom – keine Ursache nachweisbar. Statt einer weiteren vermuteten Korrektur: Messung auf dem Gerät (Mehr › Diagnose › „Darstellung“), die Auflösung, Anzeigezoom, Skalierung, Pixelposition und Ebenen anzeigt.
  - **Grenzen ehrlich:** Der Management-Lauf läuft in der App (beim Öffnen bzw. auf Auftrag), nicht serverseitig – Aufgaben, Gedächtnis und Studio sind Ende-zu-Ende verschlüsselt und für den Agenten unlesbar (drei Erweiterungsoptionen in `docs/FAEHIGKEITEN.md`, keine aktiviert, Empfehlung: so lassen). Der KI-Worker begrenzt Antworten auf 800 Token; eine Erhöhung braucht eine Bereitstellung (nicht durchgeführt).
  - Prüfungen: `npm run test:local` 1818 bestanden, 0 fehlgeschlagen (222 nur in CI/mit echtem Worker); CI (GitHub Actions inkl. WebKit) 3034 bestanden, 0 fehlgeschlagen; `check:syntax`, `check:sensitive`, `check:deploy` grün; Pages 2.39.0 (App und Testversion), Live-Prüfung und Live-Prüfung Veröffentlichung grün; VL Test 2.39.0 `746d70b`. Neu `tests/ui-2390.spec.mjs` (13 Tests, Chromium und WebKit, iPhone und iPad); geänderte Erwartungen nur, wo der Auftrag das Verhalten ändert (Zyklus um Schritt „lauf“ ergänzt, Meetup-Titel „Durchführung bestätigen“).
  - **Leistung:** Chromium, Median aus 5 Runden gegen 2.38.0: Start 267→246 ms, Gedächtnis-Tab 149→70 ms (Ursache per CPU-Profil: `today()`/`fmt()` erzeugten je Aufruf ein Datumsformat-Objekt – jetzt ohne, gleiches Ergebnis), Agent-Erstanzeige 14→11 ms, übrige Ansichten unverändert (~33 ms). Kein Rückschritt.
  - **Ziele (kritisch, gleiche Skala; getrennt nach Stand):** Ziel 1 ≈ 93 % (+1: Fähigkeitenkatalog, vollständige Maßnahmenliste, Finanzhinweise – entwickelt, getestet, aktiviert, ausführbar; nicht auf dem Gerät bestätigt, nicht praktisch erprobt) · Ziel 2 ≈ 65 % (+2: erstmals tatsächliche Ausführung erlaubter interner Schritte mit Protokoll, Ergebnisprüfung und Rückgängig – entwickelt, getestet, aktiviert; nicht auf dem Gerät bestätigt; läuft nur bei geöffneter App, nicht bei ausgeschalteten Geräten) · Ziel 3 ≈ 28 % (unverändert: bessere Strategie-Vorbereitung, aber keine zusätzliche eigenständige Arbeit und keine Außenwirkung).

- ✅ **App 2.38.0 / Agent 1.5.2 (veröffentlicht 10.12.2026, PR #60, Merge `7a4249c`): bereichsübergreifendes Lagebild, Phasenlogik, Lernen aus Rückmeldungen, ehrlichere Finanzen** (Auftrag „Entwicklungsauftrag – Version 2.38.0“; Veröffentlichung nach bestandenen Prüfungen laut Auftrag). Kein neues Datenformat (SCHEMA 8 unverändert; Lerndaten im vorhandenen, synchronisierten und Ende-zu-Ende-verschlüsselten Feld `suggest`, Schlüssel `lrn_…`), keine neuen Rechte, keine Kosten.
  - **Lagebild** (`js/kontext.js`, neu): Phase (unbekannt / vor dem Start / Start / erste Kunden / Meetups / Umsatz) nur aus Belegen; Region aus Profil bzw. bestätigtem Wissen; Maßnahmen aus Befunden, Aufgaben-Rangfolge und neu abgeleiteten Punkten mit Art (vorhanden/neu), Grundlage, Grund und „wer handelt“ (aus der Richtlinie `POLICY`, nie großzügiger). Ursache des Praxistest-Fehlers („nur 3 Aufgaben“): „erledigen“ löste den reinen Aufgaben-Schwerpunkt aus, es gab keinen bereichsübergreifenden Kontext → neuer Schwerpunkt „Maßnahmen“, Werkzeug `lagebild`, Prüfung der KI-Antwort.
  - **Meetup:** Datum allein belegt keine Durchführung; Rückblick-Entwürfe (automatisch) nur mit bestätigter Teilnehmerzahl oder bestätigtem Eintrag.
  - **Lernen:** Rückmeldungen (übernommen, zurückgestellt ×n, abgelehnt, wiedergekommen, wirksam ähnlicher Maßnahmen) ändern Rang und Dringlichkeit sichtbar („Gelernt: …“). Lernstand getrennt: Ausführung / Ergebnis / Wirksamkeit (ab 3 Fällen) / Rückmeldungen.
  - **Planung:** Überfälligen-Prüfung (schon erledigt? doppelt? > 30 Tage und niedrig → prüfen) vor neuen Fristen; alte Instagram-Entwürfe ablegen bzw. neu terminieren; Wochenplan „Termin“.
  - **Gedächtnis:** Widersprüche bei Mengen auch über verschiedene Titel (nur Hinweis, keine automatische Auflösung); Integritätsmeldung „ersetzt, aber ohne Nachfolger“ war ein Fehlalarm bei gelöschten Einträgen – behoben, keine Daten betroffen.
  - **Selbstreparatur:** 24-Stunden-Regel entfernt; Zustände aktiv / nicht erneut beobachtet / wahrscheinlich behoben (Erfolg danach belegt) / Reparatur durchgeführt / Reparatur geprüft.
  - **Finanzen:** laufende Kosten ohne Einträge = „nicht erfasst“ (nicht 0 €); 12 statt 6 Monate; Finanz-Entwürfe mit unbestätigter Nummer laut Betreff, Doppelungen, Bezug Mahnung → Rechnung, wiederkehrendem Absender (nur berechnet, nie gespeichert, nie an eine KI).
  - **Arbeitsauftrag für Claude/ChatGPT** mit acht Abschnitten; ausdrücklich ohne automatische Verbindung.
  - **Agent 1.5.2** (nur `server/agent-web.mjs` und Versionsnummer; `agent-email.mjs`, `connectors.mjs` unverändert): HSTS ≠ Umleitung; Lösung je Anbieter (Squarespace „Sicher“ + „HSTS Secure“, keine `_headers`; GitHub Pages; Cloudflare `_headers` nur für Pages/Worker mit statischen Dateien). Bereitgestellt nach dem Ablauf in `docs/AGENT.md` (Token-Prüfung, Vorher-Stand, `versions upload` + `versions deploy -c agent-wrangler.toml`, Systemstand-Vergleich): Version `67492158`, Rückkehr `4cdd476a`.
  - **Oberfläche:** Unschärfe – Ursache vermutlich Fensterhöhe mit Nachkommastellen (unten verankertes Fenster, eigene Scroll-Ebene auf halber Pixelposition → Safari zeichnet Text weich); jetzt ganzzahlig gerundet, auch nach Aufklappen; Meldung ohne `translateX(-50%)`. Auf dem Gerät noch zu bestätigen. Kontrollkästchen am Text, Autonomie-Stufen gruppiert, Markenprofil-Felder, Silbentrennung, Einzahl/Mehrzahl, „Ort.“, „[Zahl] Tests“, ruhige Marken für [Fakt]/[Annahme]/[Empfehlung] im Chat.
  - **Hintergrund-Agent – was er tatsächlich tut (Analyse):** Die gemeldeten 59 Läufe / 134 Anfragen / 448 Schreibvorgänge / 0 ausgeführte Aktionen sind plausibel und gewollt: Je Lauf werden Laufzähler, Aufgabenstand je Aufgabe (`job:*`), Messwerte je überwachter Adresse und das Kontingent geschrieben (≈ 7–8 Schreibvorgänge je Lauf, < 0,5 % des kostenlosen Tageskontingents). „0 ausgeführt“ heißt: keine freigegebene Aktion der Klasse „ausführen“ – der Agent beobachtet und bereitet vor (Eingang, Entwürfe), er handelt nicht nach außen. **Serverseitig (geräteunabhängig):** Erreichbarkeit Webseite/Kunden-App, Webseiten-Prüfung, App-Store-Stand, E-Mail-Kopfzeilen (nur `gmail.metadata`), Stripe nur lesend, Besucherstatistik, Gesundheitsprüfung, Eingang. **Nur in der App (Ende-zu-Ende-verschlüsselt, braucht ein Gerät):** Empfehlungen, Lagebild, Planung, Gedächtnis, Finanzen, Instagram-Planung, Lernen, Chat. Grenze bewusst: Der Server kann die verschlüsselten Unternehmensdaten nicht lesen; mehr Geräteunabhängigkeit würde Klartext auf dem Server erfordern und ist nach Auftrag ausgeschlossen. Weniger Schreibvorgänge wären möglich (unveränderte Messwerte nicht neu schreiben), bringen bei < 0,5 % Auslastung aber keinen messbaren Nutzen – nicht umgesetzt.
  - Prüfungen: `npm run test:local` 1779 bestanden, 0 fehlgeschlagen (222 nur in CI/mit echtem Worker); CI (GitHub Actions inkl. WebKit) 2969 bestanden, 0 fehlgeschlagen; Pages 2.38.0 (App und Testversion), Live-Prüfung und Live-Prüfung Veröffentlichung grün, Agent-Health 1.5.2 ohne Not-Aus/Störungen, Systemstand-Vergleich: App/Sync/KI unverändert; VL Test 2.38.0 `c3d9927`. Neu `tests/ui-2380.spec.mjs` (13 Tests), `tests/agent-web.spec.mjs` +1; geänderte Erwartungen nur dort, wo der Auftrag das Verhalten ändert (12 statt 6 Monate, Rückblick nur mit Beleg, HSTS-Text, Einzahl, Agent-Version).
  - **Leistung:** Chromium, Median aus 5 Runden gegen 2.37.0: Start 232→222 ms, Aufgaben-Tab 27→23 ms, Gedächtnis-Tab 128→136 ms, Agent-Erstanzeige 8→11 ms, übrige Ansichten unverändert (~33 ms, eine Bildaktualisierung). Kein messbarer Rückschritt.
  - **Ziele (Orientierung, gleiche Skala wie 2.37; nur entwickelte und aktivierte Funktionen, keine Erhöhung für Oberfläche/Tests allein):** Ziel 1 ≈ 92 % (+1: Lagebild über alle Bereiche, Phase, ehrlichere Finanzen – entwickelt/aktiviert, Wirksamkeit unbestätigt) · Ziel 2 ≈ 63 % (+2: Lernen aus Rückmeldungen und Prüfung vor dem Verschieben – entwickelt/aktiviert, Lernen ohne praktische Daten) · Ziel 3 ≈ 28 % (unverändert: keine neue Außenwirkung, nur bessere Vorbereitung).
- ✅ **App 2.37.0 (veröffentlicht 10.12.2026, PR #59, Merge `156a6b2`): Probleme analysieren, Lösungen vorbereiten, intern mit einem Tipp übernehmen** (Auftrag „Entwicklungsauftrag 2.37.0“ des Gründers; Freigabe zu Merge und Veröffentlichung nach bestandenen Prüfungen). Agent-Code unverändert (1.5.1), kein neues Datenformat (SCHEMA unverändert), keine neuen Rechte, keine Kosten.
  - **Lösungsweg je Empfehlung** (`js/loesung.js`): Ursache, vorhandenes Wissen (bestätigtes, nicht privates Gedächtnis), vorhandene Aufgabe, Voraussetzung, Optionen, Entscheidung. „Lösung vorbereitet: …“ oder ausdrücklich „Es fehlt: …“ – nie erfundene Werte.
  - **Selbst umsetzen innerhalb bestehender Rechte:** neue Richtlinien-Aktion `plan.apply` (Stufe 2, nur interne Daten, nur nach Tipp des Gründers, Rückgängig-Punkt 10 Min.): überfällige Fristen neu verteilen (höchstens 2 je Werktag, Abhängigkeiten beachtet, Wochenende frei), Prioritäten, Ergänzung leerer Gedächtniseinträge nur aus belegten Einträgen, Widerspruch durch „neuere Angabe“ auflösen (alter Eintrag bleibt erhalten, nur inaktiv). Ergebnis wird sofort nachgeprüft („erledigt“ / „teilweise“). Keine Außenwirkung.
  - **Dringlichkeit dringend / normal / langfristig** je Empfehlung; Instagram-Entwürfe nur dringend, wenn der erste Termin ≤ 2 Tage entfernt ist. Datenlage getrennt: fehlt / bestätigt 0 / unbestätigte 0.
  - **Gedächtnis:** mögliche Widersprüche (gleiche Art und gleicher Titel, abweichender Inhalt), verwandte Einträge, Ergänzungsvorschlag nur mit Quelle; Einzahl/Mehrzahl korrigiert.
  - **Selbstreparatur:** technische Fehler nach Ursache gebündelt; vorübergehende (letzter Fehler > 24 h) werden als „von selbst erledigt“ ausgewiesen und nicht mehr gemeldet. Änderungen am produktiven Code durch den Agenten bleiben ausgeschlossen.
  - **Agent-Eingang:** je Vorgang Warum wichtig / Dringlichkeit / Schon erledigt / Vorbereitet / Es fehlt / Möglicherweise zusammengehörig; „Hinweis (bereitet vor)“ ersetzt; Webseiten-Sicherheit „Vorbereitet“ nur bei Cloudflare oder unbekanntem Anbieter, sonst „Es fehlt“ mit Anbieter (z. B. Squarespace); Rechnungen/Mahnungen nur zur Anzeige gruppiert, nie zusammengelegt oder gebucht.
  - **Lernstand der Empfehlungen** (Mehr): übernommene Lösungen und Ergebnisse aus dem vorhandenen Aktionsprotokoll; unter 3 Fällen „Zu wenig Daten für eine Aussage zur Wirksamkeit“.
  - Oberfläche: „überfällig“ nicht mehr doppelt (nur in der Kachel und als vorbereitete Lösung in „Heute zu tun“), Kopfzeilen-Titel mit ganzzahliger Zeilenhöhe ohne Buchstabenabstand (Unschärfe auf dem Gerät noch zu bestätigen), weitere Plural-Korrekturen.
  - **Leistung (Chromium, 2.36.1 → 2.37.0, Median 5 Läufe, große künstliche Daten):** Start 322 → 257 ms (Wiederholung 230 → 237, Streuung), Aufgaben 23,4 → 23,8, Gedächtnis 168,9 → 168,4, Startseite 33,2 → 33,1. Ein zwischenzeitlicher Rückschritt (Gedächtnis 1,7 s durch paarweisen Widerspruchsvergleich) wurde vor dem Commit durch Zwischenspeicher behoben. **CI, main → 2.37.0, gleicher Runner:** Chromium Start 204 → 214 ms, Aufgaben 21,3 → 21,9, Gedächtnis 133 → 133; WebKit Start 138 → 152 ms (+14, offen), Aufgaben 100 → 102, Gedächtnis 188 → 185, Startseite 92 → 89, Finanzen 111 → 105. Vor der Korrektur (Fristvorschlag 5,5 → 0,3 ms, Abgleiche je Darstellung einmal) lag der WebKit-Start bei 161 → 188. Nächster Schritt: verbleibende ~10–14 ms beim Start (zusätzliche Skriptdatei, +20 Elemente auf der Startseite) in WebKit messen.
  - Prüfungen: lokal `npm run test:local` 1737 bestanden, 0 fehlgeschlagen (222 übersprungen wie bisher, u. a. Deno-Download gesperrt); CI (Chromium + WebKit, echter Worker) 2899 bestanden, 0 fehlgeschlagen. GitHub Pages liefert 2.37.0; Live-Prüfung und Live-Prüfung Veröffentlichung bestanden; Agent `/v1/agent/health` 1.5.1 ok, kein Not-Aus, keine Störungen; Testversion 2.37.0 online. Neu `tests/ui-2370.spec.mjs` (7 Tests), Layoutprüfung ergänzt.
  - **Ziele (Orientierung):** Ziel 1 ≈ 91 % (+1: Lösungswege, Datenlage, Gedächtnispflege – entwickelt/aktiviert, Wirksamkeit noch nicht bestätigt) · Ziel 2 ≈ 61 % (+3: Ursachen analysieren, Lösungen vorbereiten, intern selbst umsetzen mit Ergebnisprüfung und Lernstand; Lernen bisher ohne Daten) · Ziel 3 ≈ 28 % (+1: nur bessere Vorbereitung; Außenwirkung bleibt ausgeschlossen).
- ✅ **App 2.36.1 (veröffentlicht 10.12.2026, PR #58, Merge `1b0afcf`): schneller, kompaktere Startseite, klügere Empfehlungen, klarere Sprache** (Auftrag des Gründers vom 10.12. nach der iPhone-Sichtung von 2.36.0; Freigabe nur für diese Optimierungen und ihre Veröffentlichung).
  - Aufgabenliste seitenweise (40 je Schritt, auch erledigte), kein Symbol je Karte; Hinweise je Darstellung einmal berechnet.
  - Startseite: 2×2-Raster Registrierungen / Aktive Nutzer / Meetup-Anmeldungen / Umsatz (Zahlungen, sonst Einnahmen, Quelle angegeben; `reg_hist` nie enthalten). Ziele, Entwicklungen (vorher doppelt auf der Startseite), alle Kennzahlen unter „Alle Kennzahlen“. Wochenbericht oben höchstens 3 Zeilen.
  - Empfehlungen: gleiche Absicht über Themen statt Wörter zusammengefasst (`sameIntent`), Voraussetzungen (Meetup-Ort, Kunden-App laut Agent-Überwachung oder bestätigtem Gedächtnis), Art (Problem/fehlende Info/Annahme/Vorschlag), 7 Tage Ruhe nach Erledigung, über 21 Tage unverändert = gekennzeichnet (nur auf dem Gerät gemerkt, `localStorage` „vl-fseen“), KI-Vorschläge mehrerer Wochenanalysen ohne Doppeltes (`proposalsDeduped`, Gespeichertes unverändert). Keine zusätzliche KI-Anfrage.
  - Agent-Karten kompakter mit nächstem Schritt je Vorgang; Störung/Hinweis/Vorschlag getrennt; Not-Aus, Stufen, Rechte unverändert. Lange oder aufklappbare Fenster mit mitlaufender „Schließen“-Leiste.
  - Sprache: `pl()` für Einzahl/Mehrzahl an 30 Stellen; Stripe-Satz „Die Stripe-Daten für Dezember wurden vollständig abgerufen“.
  - Kein neues Datenformat; Sync, Agent/Server, Rechte, Kosten, Unternehmensdaten unverändert; Meetup-Datum und offener Meetup-Konflikt nicht angetastet.
  - Prüfungen: CI (Chromium + WebKit, echter Worker) 2855 bestanden, 0 fehlgeschlagen; lokal 1671 bestanden + die 31 an neue Texte/„Alle Kennzahlen“ angepassten Tests danach 285/285 grün (ein lokaler Update-Fehler kam von einem eigenen, übrig gebliebenen Messserver auf Port 4401, kein App-Fehler). Neu `tests/ui-2361.spec.mjs` (7), Layoutprüfung ergänzt (inkl. 320 px).
  - **Leistung (CI, 2.36.0 → 2.36.1, Median 5 Läufe):** WebKit Aufgaben 85 → 79 ms, Mehr 82 → 76, Start 93 → 102 (+9 ms, innerhalb der Streuung lokaler Messungen 200–280 ms; weiter beobachten); Chromium unverändert (Aufgaben 26,6 → 26,9, Start 136 → 135). Der in 2.36.0 gemessene WebKit-Wert 147 ms lief auf einem langsameren Runner; im direkten Vergleich auf demselben Runner ist 2.36.1 beim Aufgaben-Tab schneller, nicht langsamer.
- ✅ **App 2.36.0 (veröffentlicht 10.12.2026, PR #57, Merge `6875d78`): Leistung, eindeutige Navigation, Startseite als Management-Übersicht, Agent gegliedert** (Auftrag des Gründers vom 10.12., Freigabe zur Veröffentlichung nach bestandenen Prüfungen). Agent-Code unverändert (1.5.1), kein neues Datenformat.
  - **Behobener Sync-Fehler (Meetup-Konflikt 12.12. ↔ 09.12. auf dem iPhone):** inhaltsgleiche Stände mit unterschiedlichen Zeitstempeln blieben getrennt; die nächste normale Änderung wurde zum Konflikt. „Behalten“ konnte auf dem anderen Gerät erneut einen Konflikt erzeugen. Korrektur in `js/data.js` (`absorbRevs`, `resolveConflict`); echte parallele Änderungen bleiben Konflikte. Der konkrete Konflikt auf dem iPhone ist eine Entscheidung des Gründers (Mehr › Konflikte); Claude hat kein Datum gewählt und keine Daten verändert.
  - **Behobener Stripe-Anzeigefehler:** Monat vollständig abgerufen ohne Buchungen (Agent speichert leere Summen) wurde als „keine Stripe-Daten“ gezeigt; jetzt „bestätigt 0 €“. Unbekannt/unvollständig nie als 0. Nur App geändert.
  - Startseite ohne Bereichskacheln/KI-Chat-Karte; Reihenfolge: Auf einen Blick → Entscheidungen/Heute zu tun → Kennzahlen → Systeme → Meetup → Empfehlungen; Doppelungen (überfällig, Konflikte) entfernt. Empfehlungen: keine Aufgabe über Aufgaben, vorhandene gleichnamige Aufgabe wird geöffnet statt dupliziert.
  - Agent-Ansicht: Übersicht, Not-Aus direkt darunter (Funktion unverändert), Eingangskategorien, einklappbare Bereiche, Kontingente mit Balken, Protokoll mit Nachladen bis 500 (vorher höchstens 60). Datenschutzhinweis Google bei fehlerfreier Verbindung eingeklappt, sonst offen.
  - **Leistung (Chromium, vorher → nachher, Median 5 Läufe, große künstliche Daten):** Gedächtnis 319 → 149 ms, Chat öffnen 277 → 33 ms, Aufgaben 47 → 27 ms, Agent-Ansicht sichtbar 519 → 7 ms (bekannter Stand sofort), Start ~205 ms unverändert. WebKit-Werte aus der CI-Zusammenfassung (Schritt „Leistungsmessung“). Die erste Messung des Agenten war ungültig (CSP blockierte die Attrappe) und wurde korrigiert.
  - CI (Chromium + WebKit, echter Worker): 2811 bestanden, 0 fehlgeschlagen. GitHub Pages liefert 2.36.0; Live-Prüfung und Live-Prüfung Veröffentlichung bestanden; Testversion 2.36.0 online.
  - **WebKit (CI, vorher → nachher):** Gedächtnis 505 → 246 ms, Chat öffnen 506 → 153 ms, Agent sichtbar 517 → 9 ms, Start 166 → 161 ms; **Rückschritt Aufgaben-Tab 131 → 147 ms** (400 Aufgaben; kompaktere Karte mit Chips) – nächster Schritt: Ursache in WebKit messen und beheben.
  - Prüfungen: lokal `npm run test:local` 1685 bestanden, 0 fehlgeschlagen (vor der letzten Leistungskorrektur; danach gezielte Tests grün). Status-Prüfungen nur lesend: Agent `/v1/agent/health` 1.5.1, ok, letzter Lauf vor 14 Min., keine Störungen, kein Not-Aus; Wächter, Selbstdiagnose, Live-Workflows zuletzt grün. E-Mail-Abruf, Stripe-Läufe, App-Store-Abfrage und Webseiten-Prüfung sind für Claude nicht einsehbar (Token ohne Leserecht auf die Agent-Datenbank, bewusst nicht erweitert) → offen, Prüfung durch den Gründer im Agent-Protokoll.
- ✅ **App 2.35.0 (veröffentlicht 10.12.2026, PR #55, Merge `b01d6a0`): umfassende optische Modernisierung** (Auftrag des Gründers vom 09.12., Freigabe für Gestaltung, Symbolwechsel, PR, Merge, Testversion und Veröffentlichung nach erfolgreichen Prüfungen). Agent unverändert (1.5.1).
  - Prüfungen: lokal `npm run test:local` 1646 bestanden, 0 fehlgeschlagen; CI (Chromium + WebKit, echter Worker) 2746 bestanden, 0 fehlgeschlagen (29 Min.). GitHub Pages liefert 2.35.0, Symbol-Dateien bytegleich. Cloudflare-Token gültig bis 09.03.2027, Rechte unverändert (nur `vivalink-agent`).
  - **Leistung WebKit:** weiche Schatten (`box-shadow`) verlangsamten das Zeichnen in WebKit ohne Grafikbeschleunigung 4–6× (Messung in der CI; SVG-Symbole, Schrift, Verlauf und Rundungen ohne nennenswerten Einfluss). Daher Karten mit Kontur statt Schatten; neue Schatten nur sparsam verwenden. Navigation wird nur beim Bereichswechsel neu aufgebaut.
  - Original-Symbol der Kunden-App (vom Gründer bereitgestellte Datei, Bildmarke auf Weiß) für iPhone, iPad, PWA, Favicon und Kopf der Startseite; Name unverändert.
  - Helles Mint-/Türkis-Design als Standard, Dunkelmodus wählbar (nur je Gerät, `localStorage` „vl-theme“, kein neues Datenformat), eigener Symbolsatz `js/icons.js`, Startseite nach Entwurf (Begrüßung, Tagesfortschritt aus echten Daten, Kacheln, KI-Chat-Karte), Navigation mit Symbolen, kompakte „Mehr“-Seite (Listengruppen; Daten übertragen, Sicherheitskopie, Datenschutz eingeklappt).
  - Funktionen, Aktionen (`data-a`), Daten, Synchronisierung, Agent, Google, Stripe, Supabase unverändert. Tests: neue `tests/design.spec.mjs` (inkl. WCAG-Kontrast hell/dunkel), Layoutprüfung inkl. Navigationsleiste.
  - **Installierte Home-Bildschirm-App:** iOS übernimmt ein neues Symbol nicht automatisch (Symbol wird beim Hinzufügen gespeichert); Inhalte und Design aktualisieren sich wie gewohnt. Home-Bildschirm-Apps haben unter iOS einen eigenen Speicher. Sicherer Weg zum neuen Symbol: zuerst die Seite erneut „Zum Home-Bildschirm“ hinzufügen, in der neuen App „Synchronisierung › Weiteres Gerät koppeln“, Daten prüfen, erst dann das alte Symbol entfernen. Android/Chrome aktualisieren das Symbol in der Regel selbst.
- ✅ **Veröffentlicht 09.12.2026 abends: App 2.34.1 / Agent 1.5.1** (Auftrag des Gründers vom 09.12., Punkte 1–9; PR #53, Merge `e315d8f`, CI Chromium + WebKit grün, lokal 1616 + nachgeprüfte Agent-Tests grün).
  - Agent: Version `4cdd476a` (19:04 UTC), Unterschied zur Vorversion nur Code und `STRIPE_AKTIV` "0" → "1"; Secrets unverändert (7 Namen). **Rückkehrpunkt `35dd86d0`** (1.5.0 mit Stripe-Schlüssel). Lauf 19:15 UTC ohne Störung (`/v1/agent/health`: 1.5.1, keine Störungen, kein Not-Aus).
  - App: GitHub Pages liefert 2.34.1; Live-Prüfungen (Live, Veröffentlichung, Agent, KI-Schutz, Speichergrenze, Verwaltung, Selbstdiagnose) bestanden. Testversion `46155fe`.
  - Grenze der Prüfung durch Claude: Das Bereitstellungs-Token hat kein Lese- oder Protokollrecht für die Agent-Datenbank (bewusst nicht erweitert). Erster Stripe-Abruf und Anzeige daher vom Gründer in der App zu bestätigen. Die korrigierte App-Store-Abfrage läuft erstmals beim nächsten Tagestermin (ca. 24 h nach dem letzten Lauf).
  - Gründer bestätigt: 2.34.0 / Datenversion 8 auf iPhone und iPad, Synchronisierung ohne Konflikte, Agent ohne Zugangsfehler seit 08.12. 15:07, E-Mail alle 30 Min., Erreichbarkeit (Webseite 118 ms, Supabase 279 ms), Webseiten-Prüfung eingetragen (17:45: 6 Sicherheitshinweise, 6 Links ok, 3 Vorschläge), Stripe-Schlüssel „nur lesen“ (Balance: Read) geprüft 18:47.
  - Stripe: `STRIPE_AKTIV = "1"` (Freigabe), Wert durch Test gegen Zurücksetzen gesichert; erster Abruf sofort nach dem Moduswechsel. Keine Übernahme in Finanzen ohne Knopfdruck.
  - App Store: Ursache „Abfrage nicht möglich“ gefunden (Apple antwortet aus dem Cloudflare-Netz mit 403 auf `entity`/`limit` und auf unbekannte IDs); Abfrage ohne diese Parameter, Gegenprobe über die öffentliche Store-Seite (404 = bestätigt nicht veröffentlicht), Fehlerarten, Wiederholung, Hinweis erst nach 3 Tagen.
  - Webseite: Einordnung der 6 Hinweise in `docs/WEBSEITE.md` 3.4 (2–5 eine Ursache, `_headers` als Vorschlag; 1 und 6 auf `.dev` durch HSTS-Preload abgedeckt → in 1.5.1 nicht mehr als Befund); aktualisierter statt veralteter Sammel-Vorgang.
  - Autonomie: wiederkehrende Störungen werden gekennzeichnet; Texte der Oberfläche korrigiert (6 Stellen).
  - Rückkehr App: Merge-Commit von 2.34.0 (`2a7f7d5`).
- ✅ **Veröffentlicht 09.12.2026 (Freigabe des Gründers): App 2.34.0 und Agent 1.5.0.**
  - Voraussetzungen: OAuth-Zielgruppe „Intern“ (Gründer), E-Mail-Stabilitätstest 24 h 8 min bestanden (Gründer); CI für `bfd8d72` vollständig grün (Chromium + WebKit, 2671+ Tests); Token-Prüfung bestanden (nur `vivalink-agent`, Ablauf 14.12.2026).
  - Agent 1.5.0: Version `8648f1fb` (Rückkehrpunkt `c72bf2e9` = 1.3.3), Vorher/Nachher ohne Abweichung, zwei Zeitplan-Läufe ohne Störung. Danach Secrets `UEBERWACHUNG` (neue Cloudflare-Webseite) und `SUPABASE_PRUEFADRESSE` gesetzt → aktive Version `48ad1742`; zwei weitere Läufe ohne Störung.
  - App 2.34.0: PR #51 per Merge-Commit `2a7f7d5` in `main`; GitHub Pages liefert 2.34.0. PR #50 dadurch als zusammengeführt geschlossen. Live-Prüfungen alle bestanden: Live, Veröffentlichung, Agent, KI-Schutz, Speichergrenze, Verwaltung, Selbstdiagnose.
  - Vor der Veröffentlichung behoben: App Store vor dem öffentlichen Start ohne Fehlalarm („Start ausstehend“; Kunden-App `6829885174`, Status „Ready for Review“); 45- statt 30-Minuten-Abstände beim E-Mail-Abruf (Lauf startete Sekunden früher als der vorige → Toleranz 2 Min. im Planer, `agent-email.mjs` unverändert); ein Test der Vorprüfung an die neue App-Store-Regel angepasst.
  - Testversion „VL Test“ auf Stand `2a7f7d5` aktualisiert.
  - Offen beim Gründer: Webseiten-Adresse in der App (tägliche Prüfung); Stripe-Schlüssel (`docs/STRIPE.md`). Danach Claude: Berechtigungsprüfung, `STRIPE_AKTIV = "1"` nach Bestätigung.
- ✅ **Agent 1.3.2 bereitgestellt (07.12.2026, PR #48):** Bereinigung und Formatprüfung der Google-Zugangsdaten. CI grün (Chromium, WebKit; der Push löste keinen Lauf aus, daher von Hand gestartet), lokal 1376 bestanden. Vorher-/Nachher-Vergleich ohne Abweichung. Ergebnis des erneuten Versuchs:
  - **20:32 Uhr (1.3.1) und 21:32 Uhr (1.3.2):** Die Client-ID wird von Google erkannt, `invalid_client` auf der Anmeldeseite ist behoben. Die Anmeldung mit dem Geschäftskonto gelingt, Google fordert nur `gmail.metadata` an, „Erlauben“ ist möglich.
  - **Danach scheitert der Austausch des Bestätigungscodes gegen den Zugang:** „Verbindung fehlgeschlagen“, es wurde nichts gespeichert.
  - **Nachgewiesen:** State gültig, Weiterleitungsadresse identisch, Fehler entsteht im Code-Austausch.
  - **Protokoll (Gründer, 07.12.2026):** alle acht Versuche zwischen 20:32 und 21:56 Uhr mit „HTTP 401“. Beim Token-Endpunkt bedeutet 401 nach RFC 6749 Abschnitt 5.2 `invalid_client`: Google weist die Client-Authentifizierung ab, das hinterlegte Client-Secret passt also nicht zur Client-ID. Code, State und Weiterleitung sind damit als Ursache ausgeschlossen.
  - **Nächster Schritt:** Der Gründer erzeugt ein neues Secret im bestehenden OAuth-Client und trägt es in Cloudflare als `GOOGLE_CLIENT_SECRET` ein. Die Client-ID bleibt unverändert. Agent 1.3.3 (PR #49) wird vorerst nicht bereitgestellt (Wunsch des Gründers).
  - ✅ **22:11 Uhr: „Google verbunden“** nach dem Ersetzen des Client-Secrets durch den Gründer (Cloudflare-Version `9297bb02`, nur `GOOGLE_CLIENT_SECRET` geändert).
  - Prüfung durch Claude, ohne Werte zu lesen: Code weiterhin 1.3.2; Secret-Namen (`AGENT_OWNER`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_KEY`) und alle Variablen unverändert (`AGENT_MAX_STUFE` 2, `AGENT_AUS` 0, Überwachung, Supabase und App Store leer); kein Not-Aus; App, Synchronisierung und KI unverändert; Endpunkte ohne Anmeldung 403, Rückruf ohne State 400.
  - Ursache damit bestätigt: Das zuvor hinterlegte Client-Secret passte nicht zur Client-ID.
  - **Agent 1.3.3** ist für die Funktion nicht nötig und wird nicht bereitgestellt. Er bleibt als optionale Diagnose in PR #49 und kann mit der nächsten Agent-Änderung gebündelt werden.
  - ✅ **Erster automatischer Abruf 22:15 Uhr** (vom Gründer um 22:41 Uhr auf dem iPhone geprüft):
    - 5 E-Mails eingeordnet, 2 Vorgänge (Rechnung/Beleg) korrekt kategorisiert.
    - Keine Nachrichtentexte oder Vorschauen; externe Inhalte als Daten gekennzeichnet.
    - Stufe höchstens 2, 0 Aktionen, keine Fehlermeldungen.
    - Gmail unverändert: technisch durch `gmail.metadata` gesichert (Google erlaubt damit kein Ändern; breitere Rechte lehnt der Agent ab). Eine eigene Sichtprüfung ist daher nicht erforderlich.
  - ✅ **Not-Aus-Test bestanden** (Gründer, iPhone, 07./08.12.2026):
    - Letzter Abruf 23:30 Uhr, Not-Aus 23:36 Uhr.
    - Bis 00:29 Uhr kein Abruf; das Protokoll zeigt während der Unterbrechung keine Abrufe.
    - Not-Aus aus 00:30 Uhr, Abruf um 00:45 Uhr automatisch fortgesetzt.
    - Beide Ereignisse sind im Protokoll dokumentiert.
  - ✅ **Trennen mit Widerruf bestanden** (Gründer, 08.12.2026, 09:00 Uhr):
    - Erfolgsmeldung erschienen, E-Mail-Status „nicht verbunden“.
    - Protokoll bestätigt den Widerruf bei Google und die Löschung des gespeicherten Zugangs.
    - Um 09:04 Uhr ist „Vivalink Management AI“ bei Google nicht mehr unter den verknüpften Apps aufgeführt.
    - Agent weiterhin aktiv, Gesundheitscheck in Ordnung.
  - ⚠️ **Widerruf direkt bei Google: teilweise bestanden** (Gründer, 08.12.2026):
    - 09:09 Uhr erneut verbunden, 09:30 Uhr erfolgreicher Abruf, 09:52 Uhr bei Google widerrufen.
    - 10:00 Uhr HTTP 400 erkannt und genau ein Warnhinweis angelegt; 10:45 Uhr erneuter Versuch ohne doppelten Hinweis.
    - **Mangel:** Die App zeigte weiter „✅ verbunden“ und nur „Google trennen“; Fehlversuch und erfolgreicher Abruf waren nicht unterscheidbar.
    - Behebung vorbereitet in **App 2.29.2 / Agent 1.3.3** (PR #49): Zustand „Zugang widerrufen – erneute Verbindung erforderlich“, direkter Knopf zum erneuten Verbinden, getrennte Anzeige von Erfolg und Fehlversuch, keine weiteren Abrufversuche nach `invalid_grant`.
    - Bis zur Freigabe kann 4d mit der heutigen Version abgeschlossen werden: „Google trennen“ (Google meldet den Zugang dabei als bereits ungültig), danach „Google verbinden“.
  - Offen, mit dem Gründer Schritt für Schritt:
    - ✅ **2.29.2 und Agent 1.3.3 veröffentlicht (08.12.2026, PR #49, Freigabe des Gründers):**
      - CI grün (Chromium und WebKit, 2329 bestanden), lokal 1397.
      - 35 Dateien identisch mit `main`.
      - Agent `c72bf2e9` mit identischen Bindungen, Variablen und Secret-Namen; Rückkehrpunkt `9297bb02`.
      - Vorher-/Nachher-Vergleich: Sync und KI unverändert, nur die App-Version geändert.
      - Live-Prüfungen Veröffentlichung, Agent, KI-Schutz und Speichergrenze erfolgreich.
      - Die Selbstdiagnose meldet erwartungsgemäß 1 Störung `email_zugang`: den offenen Hinweis zum widerrufenen Google-Zugang. Das ist ein echter Befund und kein Fehler der neuen Version.
      - Kleine Lücken für eine spätere gebündelte Version (nur mit Freigabe): Eintrag `email_zugang` im Ursachen-Katalog (`js/ursachen.js`) fehlt; der Hinweis wird beim erneuten Verbinden nicht automatisch als erledigt markiert.
    4d. Mit der neuen Version: Anzeige des bereits widerrufenen Zugangs prüfen, erneut verbinden, danach Widerrufstest vollständig wiederholen
    5. danach altes Secret bei Google deaktivieren und löschen
  - ✅ **Erneut verbunden und Abrufe stabil** (Gründer, 08.12.2026, mit 2.29.2 / Agent 1.3.3):
    - 15:07 Uhr Google neu verbunden (nur `gmail.metadata`).
    - Automatische Abrufe um 15:15, 16:00, 16:30 und 17:15 Uhr erfolgreich; seit dem Verbinden kein Fehler.
    - **Langzeit-Stabilitätstest läuft** (über Nacht, ab 08.12.2026): Prüft die automatische Erneuerung des Zugangs über mehrere Stunden.
      Während des Tests werden Verbindung, Berechtigungen und E-Mail-Code (`server/agent-email.mjs`, `server/connectors.mjs`) **nicht verändert**
      und der Agent **nicht neu bereitgestellt**.
    - Restrisiko: Steht die OAuth-App bei Google im Modus „Testing“ (Zielgruppe „Extern“), laufen Zugänge nach 7 Tagen ab; dann erscheint
      „Zugang widerrufen – erneute Verbindung erforderlich“. Bei „Intern“ (nur Workspace-Konten) gilt das nicht. Nur lesend zu prüfen in der Google Cloud Console › Google Auth Platform › Zielgruppe.
    - **Zwischenstand 08.12.2026, 23:20 Uhr (Claude, nur lesend über den öffentlichen Gesundheitsendpunkt):** Agent 1.3.3 gesund,
      letzter Lauf vor 6 Min., kein Not-Aus, **keine offene Störung** (also auch kein `email_zugang`). Einzelne Abrufe nach 17:15 Uhr
      sind nur im geschützten Protokoll der App sichtbar → für Claude **unbekannt**. Ob die OAuth-App auf „Testing“ steht: **unbekannt**.
    - **Frühestes sinnvolles Ende:** bei Zielgruppe „Intern“ bzw. veröffentlichter App am **09.12.2026 ab ca. 15:15 Uhr** (24 Std. mit
      vielen automatischen Zugangserneuerungen); steht die App auf „Testing“, erst nach dem **15.12.2026, 15:07 Uhr** (7-Tage-Grenze) plus
      ein erfolgreicher Abruf.
    - **Bedingungen für die Bestätigung:** Gründer sieht im Protokoll durchgehend erfolgreiche Abrufe seit 15:07 Uhr (keine Lücke
      > 1 Std. außer Not-Aus), keine Störung `email_zugang`, Gesundheitsendpunkt ok, Zielgruppe der OAuth-App geklärt.
- 🛠️ **Webseite: Agent 1.4.0 / App 2.30.0 entwickelt und getestet, nicht bereitgestellt** (Einzelheiten `docs/WEBSEITE.md`):
  - Adresse als Einstellung des Gründers in der App (Hintergrund-Agent › Webseite), nur https; geprüft wird **nur** die neue Cloudflare-Seite.
    Die Squarespace-Seite `www.vivalink.me` wird bis zum Domainwechsel nicht abgerufen.
  - Täglich: Sicherheits-Kopfzeilen, http→https, gemischte Inhalte, Titel/Beschreibung/Sprache/Viewport/kanonische Adresse/Vorschau-Daten/Alternativtexte,
    robots.txt, sitemap.xml, Seitengröße, bis zu 6 interne Links. Nur GET, höchstens 10 Abrufe, keine Inhalte gespeichert.
  - Befunde als Hinweise mit vorbereiteter Lösung (`_headers`-Datei), defekte Links als Störung, neue Hauptadresse nur als Vorschlag – nie Domain- oder DNS-Änderung.
  - Domainwechsel: nur die Adresse in der App ändern; Schlüssel und Verlauf bleiben.
  - Ursachen-Katalog ergänzt: `email_zugang`, Webseite (`web_down`/`langsam`/`umleitung`/`links`), Agent-Betrieb, App Store, `app_version` (Test sichert, dass jeder meldbare Code einen Eintrag hat).
  - E-Mail-Teil byte-gleich mit dem bereitgestellten 1.3.3 (automatisch geprüft). Update und Rückkehr 1.3.3 ⇄ 1.4.0 getestet.
  - **Bereitstellung erst nach dem Stabilitätstest und nur nach Freigabe** (betrifft denselben Worker `vivalink-agent`).

## Die drei langfristigen Ziele des Gründers (dauerhaft, unverändert beizubehalten – festgelegt 10.12.2026)

Diese drei Ziele bleiben in jeder künftigen Fassung dieses Dokuments wörtlich erhalten. Sie werden getrennt bewertet und weder durch andere Definitionen noch durch die E/A/B/D-Stufen ersetzt. Die Prozentwerte sind Orientierungswerte, keine Messwerte.

> **Ziel 1: Nützlicher Management-Assistent** – Die Management AI unterstützt mich zuverlässig bei Planung, Organisation, Unternehmensentscheidungen, Analysen, Überwachung und administrativen Aufgaben. Bisherige externe Einschätzung: ungefähr 90 %.
>
> **Ziel 2: Weitgehend autonome Management-KI** – Die Management AI erkennt eigenständig Handlungsbedarf, analysiert Probleme, bereitet Lösungen vor und führt erlaubte Maßnahmen möglichst selbstständig durch. Bisherige externe Einschätzung: ungefähr 58 %.
>
> **Ziel 3: Nahezu vollständig autonomes KI-Management** – Die Management AI übernimmt langfristig möglichst viele operative, strategische, organisatorische und technische Managementaufgaben selbstständig. Der Gründer konzentriert sich hauptsächlich auf wesentliche Entscheidungen, notwendige Freigaben und die Unternehmensführung. Bisherige externe Einschätzung: ungefähr 27 %.

**Bewertungskriterien (transparent, je Kriterium getrennt nach entwickelt / aktiviert / bestätigt):**
- *entwickelt* = Code vorhanden und automatisch getestet; *aktiviert* = in der veröffentlichten App bzw. im laufenden Agenten eingeschaltet; *bestätigt* = im echten Betrieb vom Gründer oder durch belegte Läufe beobachtet. Nur „bestätigt“ belegt Wirksamkeit.
- Ziel 1 (Assistent), sechs gleich gewichtete Kriterien: Planung (Aufgaben, Fristen, Wochenplan) · Organisation (Gedächtnis, Lage, Synchronisierung) · Entscheidungen (Entscheidungsanalyse, Szenarien) · Analysen (Kennzahlen, Finanzen, Monatsabschluss) · Überwachung (Agent, Erreichbarkeit, Webseite, Stripe) · Verwaltung (E-Mail-Eingang, Belege, Kundenservice-Gerüste).
- Ziel 2 (weitgehend autonom), sechs Kriterien: Handlungsbedarf selbst erkennen · Ursachen analysieren · Lösungen konkret vorbereiten · erlaubte Maßnahmen selbst ausführen (innerhalb der bestehenden Stufen) · Ergebnis prüfen und daraus lernen · Arbeit ohne eingeschaltete Geräte.
- Ziel 3 (nahezu vollständig autonom), vier Bereiche: operativ · strategisch · organisatorisch · technisch. Grenze: Außenwirkung (E-Mail senden, Instagram veröffentlichen, Zahlungen, Verträge, externe Konten, produktiver Code ohne Freigabe) bleibt nach der Richtlinie des Gründers ausgeschlossen – Ziel 3 wächst dort nur über bessere Vorbereitung, nicht über eigenständiges Handeln.
- Bewertung je Version im Abschnitt der Version (Begründung, getrennt nach entwickelt/aktiviert/bestätigt) und im Abschlussbericht.

## Einheitlicher Bewertungsmaßstab für Fertigstellungsgrade (ab 08.12.2026, verbindlich für alle weiteren Berichte)

Maßstab ist der Funktionsumfang aus `docs/PLAN-AUTONOMIE-2026-12.md` Abschnitt 2 plus die vom Gründer seither ausdrücklich beauftragten Erweiterungen (z. B. Webseiten-Prüfung 08.12.). Jede Funktion wird auf vier getrennten Stufen bewertet:

| Stufe | bedeutet | zählt für „technisch fertig“ |
|---|---|---|
| **E** entwickelt | Code vorhanden, mit Attrappen bzw. künstlichen Daten getestet (Chromium, WebKit, iPhone/iPad) | ja |
| **A** aktiviert | bereitgestellt bzw. eingeschaltet (braucht Freigabe/Einrichtung des Gründers) | nein |
| **B** bestätigt | im echten Betrieb ohne Fehler beobachtet (mehrere Tage bzw. echte Fälle) | nein |
| **D** echte Daten | mit echten Kunden, Registrierungen, Umsätzen belegt | nein |

„Technisch fertig“ = Anteil der Funktionen mit Stufe E. Fehlende Kunden, Umsätze, der Domainwechsel, Freigaben und Beobachtungszeit mindern nur A/B/D, nie E.

**Offene technische Entwicklung (Stand 08.12.2026, Schätzung 35–55 Std.):**
1. ✅ **Entwickelt (2.31.0, lokaler Zweig `entscheidungen`, nicht veröffentlicht):** Strategische Entscheidungsanalyse – Optionen × gewichtete Kriterien, Szenarien mit Finanzwirkung und Reichweite, Liquiditätsgrenze, Umkehrbarkeit, Prüftermin, Trefferquote eigener Prognosen (`js/decide.js`, `tests/entscheidungen.spec.mjs`, `tests/update-2310.spec.mjs`).
2. ✅ **Entwickelt (2.33.0, Zweig `claude/management-ai-2330`, nicht veröffentlicht):** Monatsabschluss, Finanzanalyse, Finanz-Entwürfe aus Rechnungs-/Mahnungs-Vorgängen (Angaben unbekannt, nur Entwurf), Stripe nur lesend (Modul mit Attrappe, noch nicht im Agenten eingebunden).
3. ✅ **Entwickelt (2.32.0, PR #50, nicht veröffentlicht):** Fristen- und Wiedervorlagekalender aus allen Quellen und wiederkehrende Aufgaben. ✅ Wochenplan mit Zeitbedarf (2.33.0).
4. ✅ **Entwickelt (2.32.0, PR #50, nicht veröffentlicht):** gemeinsames Lagebild aller Bereiche; Agent-Fristen und Zahlungen in „Heute zu tun“; Lagebild und Fristen im Wochenbericht; Assistent-Werkzeug „fristen“. Inhalte des Agent-Eingangs nur auf dem Gerät, sonst nur als Anzahl. Stufe E (entwickelt); aktiviert erst mit Veröffentlichung.
5. ✅ **Entwickelt (Agent 1.5.0, Zweig `claude/management-ai-2340`, nicht bereitgestellt):** Selbstreparatur – `email_zugang` wird nach einem erfolgreichen Abruf automatisch erledigt (nur in `agent-core.mjs`; E-Mail-Code byte-gleich, automatisch geprüft). Bereitstellung erst nach dem Stabilitätstest und mit Freigabe. Fehlerarten (vorübergehend, dauerhaft, Berechtigung, Sicherheit, Einrichtung), wachsende Wartezeit, Sperre bis zur Änderung der Zugangsdaten.
6. ✅ **Entwickelt (App 2.34.0 / Agent 1.5.0):** Stripe nur lesend und Webseiten-Besucherzahlen im Agenten eingebunden und in der App sichtbar (Monatsabschluss, Finanzanalyse, Kennzahl „Website-Besucher“, Wochenbericht, Monatsrückblick, Auffälligkeiten, veraltete Daten). Echte Anbindung braucht Zugangsdaten mit Leserecht (`docs/STRIPE.md`, `docs/WEBSTATISTIK.md`).

**Abschlussprüfung 2.34.0 / Agent 1.5.0 (08.12.2026 spät, Zweig `claude/management-ai-2340`):**
- Abgleich mit den offiziellen Stripe- und Cloudflare-Dokumentationen (`docs/STRIPE.md`, `docs/WEBSTATISTIK.md`, je mit Schritt-für-Schritt-Anleitung):
  zwei echte Mängel behoben – Stripe-Monate jetzt nach deutscher Zeit statt UTC; Cloudflare ohne jeden Messwert wird nicht mehr als
  „0 Besuche“ gewertet. Dazu richtige Umrechnung für Währungen ohne/mit drei Nachkommastellen; Hinweise zu Stichproben, Besuchen ≠ Personen, UTC-Tagen.
- Gemischte Stände, Migration 6→8 und Rückbau: getestet (`update-2310`, `daten-234`, `agent-daten-150`); Übersicht in `docs/RELEASE-2.34.md`.
- Geplante Claude-Aufgaben: Anweisungen verbessert (Fehlererkennung über öffentliche Gesundheitsendpunkte, Fehleranalyse, Schleifenschutz,
  Erfolgskontrolle, Datengrundlage der Wochenanalyse); Zeitpläne und Rechte unverändert (`docs/CLAUDE-AUFGABEN-VORSCHLAG.md`).
- **Freigabe 09.12.2026 (nach erfolgreicher Produktivveröffentlichung):** nur lesende Erreichbarkeit der neuen Cloudflare-Webseite und der Kunden-App, Supabase-Verfügbarkeit, App-Store-Überwachung samt interner Konfiguration, Prüfungen und Fehlerbehebung. Stripe: vorbereiten; Aktivierung erst nach „Schlüssel hinterlegt“ des Gründers und bestandener Berechtigungsprüfung. Web Analytics bis zum Domainwechsel zurückgestellt; Squarespace unberührt.
  - Umgesetzt (Agent 1.5.0/App 2.34.0, noch nicht bereitgestellt): zweistufige Stripe-Aktivierung (`STRIPE_AKTIV`, Berechtigungsprüfung, Anzeige in der App, 4 neue Agent-Tests + 1 App-Test); `SUPABASE_PRUEFADRESSE` ebenfalls als Secret. GitHub Actions für `86aa5ec` vollständig grün (Chromium und WebKit; der lokale Gesamtlauf brach durch einen Container-Neustart ab und wurde nicht wiederholt, weil die CI denselben Stand vollständig prüft). Ablauf nach der Veröffentlichung: `docs/RELEASE-2.34.md` Schritt C, `docs/AKTIVIERUNG.md` (mit Gegenprüfung aller 24 Kernfunktionen).
  - Noch vom Gründer: App-Store-ID der Kunden-App; Eintrag der Webseite in der App (tägliche Prüfung); Stripe-Schlüssel. Supabase-Adresse liegt im privaten Repository vor.
- **Betriebsphase vorbereitet (08.12.2026, Auftrag „Übergang in die Betriebsphase“):** Gemeinsame Anleitung `docs/AKTIVIERUNG.md` (👤 Gründer / 🤖 Claude, Prognose 56 % → 79 % nach Veröffentlichung → 100 % im Januar).
  - Bedingte Produktivfreigabe liegt vor (Agent 1.5.0, PR #51, App 2.34.0, danach PR #50 schließen). Wirksam erst nach Bestätigung des Stabilitätstests und Klärung der OAuth-Zielgruppe; bis dahin keine Änderung an Produktivsystemen.
  - Lesend geprüft: Cloudflare-Token gültig und auf `vivalink-agent` beschränkt, **läuft am 14.12.2026 23:59 Uhr ab** (danach neues Token nötig). Live-Agent: Überwachung, Supabase und App Store leer. Probe der neuen Webseite (workers.dev) 3/3 ok, Cloudflare, ca. 70–440 ms; www.vivalink.me ok.
  - `UEBERWACHUNG` aus `server/agent-wrangler.toml` entfernt: künftig Worker-Secret, weil das Repository öffentlich ist (eine leere Variable gleichen Namens würde das Secret blockieren; der Agent behandelt „fehlt“ wie „leer“, Tests grün).
  - Web Analytics für `workers.dev` braucht ein Messskript in der Webseite (nicht freigegeben) → Empfehlung: mit dem Domainwechsel im Januar.
- Veröffentlichungsplan: `docs/RELEASE-2.34.md` – empfohlen gestaffelt an einem Tag (erst Agent, dann App), nach dem Stabilitätstest und nur mit Freigabe.
  PR #51 enthält PR #50 und den Zweig 2330 vollständig; nur PR #51 wird zusammengeführt.

**Fertigstellungsgrad (Stand 08.12.2026 nachts, nach 2.34.0 / Agent 1.5.0; einheitlicher Maßstab; je Funktion ganz = 1, teilweise = ½):**

Korrekturen gegenüber dem Stand „abends“ (Hinweise des Gründers, nachgeprüft):
- Rechenfehler: Die alte Tabelle hatte 21 ganze und 3 halbe E-Werte = **22,5 von 25 = 90 %** (nicht „22 von 25, 88 %“).
- „Erreichbarkeit Webseite und Kunden-App“ stand auf A/B/D ✅, obwohl die Überwachungsziele (`UEBERWACHUNG`) bei den letzten belegten Prüfungen (04.–08.12.2026, nur Namen) **leer** waren. Ob seither Ziele eingetragen wurden, ist unbekannt → A nicht belegt, B/D entfallen.
- „Kennzahlen automatisch aus der Verwaltung“ war als abgeschlossen beschrieben (Freigabe 3c, Parallelbetrieb 01.–07.12. bestanden, vom Gründer angenommen), aber nur mit A ◐ bewertet. Richtig: A ✅, B ✅; die Freigaben 4/5 (Admin-Webseite, Rork, Abschaltung v1) sind eigene, gesperrte Schritte und gehören nicht zu dieser Funktion.
- Eine Funktion gilt erst als E, wenn sie vollständig eingebunden (Agent **und** App) und automatisch getestet ist; Optionales wird getrennt gezählt.

*Kernfunktionen (24):*

| Funktion | E | A | B | D |
|---|---|---|---|---|
| Aufgaben, „Heute zu tun“, Prioritäten, Abhängigkeiten | ✅ | ✅ | ✅ | ◐ |
| Gedächtnis / Wissen / Profil, Playbook | ✅ | ✅ | ✅ | ◐ |
| Eigene Kennzahlen, Kennzahlen-Wächter, Empfehlungen, Maßnahmenkontrolle | ✅ | ✅ | ✅ | ◐ |
| Kennzahlen automatisch aus der Verwaltung (v2, geprüft) | ✅ | ✅ | ✅ | ◐ (0 echte Nutzer; historische Formularanmeldungen zählen nie als Registrierungen) |
| Instagram-Studio (Planung, Entwürfe, Qualitätsprüfung) | ✅ | ✅ | ✅ | ◐ |
| KI-Chat, Assistent, Sprachmodus | ✅ | ✅ | ✅ | ◐ |
| Synchronisierung iPhone ↔ iPad | ✅ | ✅ | ✅ | ✅ |
| Hintergrund-Agent (Eingang, Not-Aus, Stufen, Protokoll) | ✅ | ✅ | ✅ | ◐ |
| E-Mail nur Kopfzeilen | ✅ | ✅ | ✅ (Stabilitätstest 24 h 8 min, vom Gründer am 09.12.2026 bestätigt) | – |
| Kundenservice-Eingang, Fristen, Antwortgerüste | ✅ | ✅ | – | – |
| Erreichbarkeit Webseite und Kunden-App | ✅ | ✅ (09.12.2026: neue Cloudflare-Webseite und Supabase als Secrets, App Store mit ID; ab Agent 1.5.1 zuverlässige Abfrage mit Gegenprobe über die Store-Seite) | ✅ (Gründer 09.12. 17:00: Webseite 118 ms, Supabase 279 ms; 10.12.: Webseite und Supabase erreichbar, Agent ohne Störung – an zwei Tagen bestätigt) | – |
| Webseiten-Prüfung (Sicherheit, Inhalt, Links) | ✅ | ✅ (Adresse vom Gründer eingetragen, erste Prüfung 09.12. 17:45) | ◐ (Ergebnis vom Gründer gemeldet; Einordnung von 2 der 6 Hinweise in 1.5.1 korrigiert) | – |
| Webseiten-Besucherzahlen (Agent 1.5.0 + App 2.34.0) | ✅ | – (Token mit Leserecht nötig) | – | – |
| Finanzen (Liquidität, Prognose, Wirtschaftlichkeit) | ✅ | ✅ | – | – |
| Monatsabschluss und Finanzanalyse | ✅ | ✅ (App 2.34.0, 09.12.2026) | – | – |
| Finanz-Entwürfe aus Belegen | ✅ | ✅ (App 2.34.0, 09.12.2026) | – | – |
| Stripe nur lesend (Agent 1.5.0 + App 2.34.0) | ✅ | ✅ (Prüfung bestanden 09.12. 18:47; `STRIPE_AKTIV = "1"` mit Agent 1.5.1) | ◐ (Gründer 10.12.: Dezember-Abruf vollständig, bestätigte Monatssummen korrekt 0,00 € angezeigt – ein echter Fall, noch kein mehrtägiger Betrieb) | – |
| Strategische Entscheidungen | ✅ | ✅ (App 2.34.0, 09.12.2026) | – | – |
| Lage und Fristen, wiederkehrende Aufgaben | ✅ | ✅ (App 2.34.0, 09.12.2026) | – | – |
| Wochenplan mit Zeitbedarf | ✅ | ✅ (App 2.34.0, 09.12.2026) | – | – |
| Selbstdiagnose, Störungsmeldung, Ursachenkatalog | ✅ | ✅ | ✅ | ✅ |
| Selbstreparatur (Fehlerarten, Wartezeit, Sperre, `email_zugang` automatisch erledigen; ab 1.5.1 wiederkehrende Störungen) | ✅ | ✅ (Agent 1.5.0 seit 09.12.2026) | ◐ (alte Störungen nach der Korrektur von selbst erledigt, Gründer 09.12.) | – |
| Autonomie, Berechtigungen, Richtlinie | ✅ | ✅ | ✅ | ✅ |
| Domainwechsel vorbereitet (Wechsel selbst im Januar) | ✅ | – | – | – |

*Optional (getrennt gezählt):* Instagram-Statistiken nur lesend – E –, A –, B –, D – (braucht Freigabe der Meta-Anbindung).

- **E (technisch entwickelt): Kernfunktionen 24 von 24 = 100 %**; einschließlich der optionalen Funktion 24 von 25 = 96 %.
  Bedingung: WebKit-Lauf in GitHub Actions für den Stand 2.34.0 grün (lokal Chromium iPhone/iPad/Desktop grün).
- **A (aktiviert): 22 von 24 ≈ 92 %** (Stand 09.12.2026 abends: Webseiten-Prüfung eingetragen, Stripe aktiviert mit Agent 1.5.1). Offen: Besucherzahlen (Token mit Leserecht, zurückgestellt) und Domainwechsel (Januar 2027).
- **B (bestätigt, Stand 10.12.2026 nach 2.36.1): 12 ganze + 3 halbe = 13,5 von 24 ≈ 56 %** (10.12.: Erreichbarkeit ◐ → ✅ an zwei Tagen bestätigt; Stripe – → ◐ erster echter Abruf mit korrekter Anzeige). Vorher: **11 ganze + 3 halbe = 12,5 von 24 ≈ 52 %** (E-Mail durch den Stabilitätstest bestätigt; Erreichbarkeit und Webseiten-Prüfung am 09.12. erstmals vom Gründer bestätigt, je ◐), **D (echte Daten): 3 ganze + 7 halbe = 6,5 von 24 ≈ 27 %** – abhängig von Betriebszeit, echten Kunden und dem Domainwechsel; das ist keine fehlende Entwicklung.
- Restliche technische Entwicklung: keine Pflichtfunktion offen. Offen sind Freigaben, Einrichtung (Zugangsdaten), Beobachtungszeit und die optionale Instagram-Statistik.

## Verbindlich seit 03.12.2026: Sicherheits- und Autonomierichtlinie
- **`docs/RICHTLINIE-AUTONOMIE.md` zuerst lesen.** Dauerhaft untersagt (auf keiner Stufe, durch keine Freigabe aufhebbar): E-Mails senden, Instagram veröffentlichen, Kommentare/Direktnachrichten beantworten, folgen, liken, Zahlungen, Verträge, kostenpflichtige Dienste, externe Konto- oder Rechteänderungen.
- Nur offizielle Schnittstellen, geringstmögliche Rechte, keine Sende- oder Veröffentlichungsrechte; vor jeder Anbindung aktuelle Nutzungsbedingungen prüfen; bei Unklarheit bleibt die Funktion aus.
- Selbstständig nur risikoarme interne Fehlerbehebung mit Tests, Risikobewertung, Protokoll und Rückweg.
- Anleitungen angepasst (PR #30): `EINRICHTUNG-EXTERN.md`, `EMAIL-DATENSPARSAM.md` (nur `gmail.metadata`), `INSTAGRAM-AUTOMATIK.md` (nur Statistiken, optional), `BAUSTEINE-VORBEREITUNG.md`, Plan Abschnitt 12.
- Technische Durchsetzung: Zweig `claude/autonomie-richtlinie` (App 2.23.0, Agent 1.1.0, `tests/richtlinie.spec.mjs`); Veröffentlichung und Agent-Bereitstellung nur mit Freigabe (Bereitstellung braucht das neue Cloudflare-Token). Bis dahin: Agent live auf Stufe 2 begrenzt, ohne Konnektoren.
- ✅ **PR #30 zusammengeführt (03.12.2026):** Richtlinie und angepasste Anleitungen auf `main`.
- ✅ **2.22.1 veröffentlicht (03.12.2026, PR #31, Freigabe des Gründers):** Die Zielübersicht nennt Einträge ohne Inhalt. Live geprüft: 34 Dateien identisch mit `main`; Live-Prüfung Veröffentlichung, Agent und KI-Schutz erfolgreich.
  - Vor dem Zusammenführen schlug die Live-Prüfung erwartungsgemäß fehl, weil sie die veröffentlichte Version 2.22.0 mit 2.22.1 verglich. Nach der Veröffentlichung bestand sie.
- ✅ **2.23.0 veröffentlicht (03.12.2026, PR #32, Freigabe des Gründers):** Live geprüft: 34 Dateien identisch mit `main`; Live-Prüfungen für Veröffentlichung, Agent, KI-Schutz, allgemeine Funktionen und Speichergrenze/Synchronisierung erfolgreich. Sicherheitssperren in der veröffentlichten App direkt geprüft (iPhone- und iPad-Größe, keine Fehler, keine fremden Adressen).
  - Die Selbstdiagnose meldete „Agent nicht auf dem Programmstand“; seit der Bereitstellung von Agent 1.1.0 (04.12.2026) ist sie wieder grün.
- ✅ **2.24.0 veröffentlicht (03.12.2026, PR #33, Freigabe des Gründers):**
  - Inhalt: keine automatische Freigabe mehr, Bereitstellungssperre `scripts/check-deploy.mjs`, Instagram zurückgestellt, Google nur lesend mit Tests, Cloudflare-Sicherheitskonzept, Plan Abschnitt 13.
  - Live geprüft: 34 Dateien identisch mit `main`; Live-Prüfungen Veröffentlichung, Agent, KI-Schutz, allgemeine Funktionen und Speichergrenze/Synchronisierung erfolgreich.
  - Sicherheitssperren in der veröffentlichten App direkt geprüft (iPhone- und iPad-Größe): alle untersagten Aktionen gesperrt, keine erteilbaren Berechtigungen, keine automatische Freigabe, Chat-Ablehnungen greifen, keine Fehler, keine fremden Adressen.
  - Bestehende Systeme unverändert: Synchronisierungs-, Agent- und KI-Worker nicht neu bereitgestellt (Agent weiter 1.0.0, Stufe 2, ohne Konnektoren).
- **Cloudflare-Kontentrennung (Analyse 03.12.2026, Entscheidung des Gründers offen):** `docs/CLOUDFLARE-KONTENTRENNUNG.md`.
  - Empfehlung: kein Umzug, stattdessen das neue kontoeigene Token nur für die drei Management-Worker (seit 09/2026 möglich); Anleitung `EINRICHTUNG-EXTERN.md` Abschnitt 1 angepasst.
  - Eigenes Konto nur als Ausweichlösung, dann vor der Google-Einrichtung.
- ✅ **2.25.0 veröffentlicht (03.12.2026, PR #34, Freigabe des Gründers):** E-Mail-Antwortentwürfe (Variante B), Korrektur der Service-Worker-Aktivierung (WebKit), Analyse Kontentrennung.
  - Live geprüft: 44 Dateien und `sw.js` identisch mit `main`.
  - Live-Prüfungen Veröffentlichung, Agent, KI-Schutz und Speichergrenze/Synchronisierung erfolgreich.
  - Sicherheitssperren direkt geprüft (iPhone, iPad): alles gesperrt, keine erteilbaren Berechtigungen, Chat-Ablehnungen, keine Fehler, nur eigene Adresse.
  - Service Worker live: aktiviert, nur der Speicher `vivalink-2.25.0`, Start nach Neuladen problemlos.
  - E-Mail-Fenster live: Vorlage, Kopieren, nichts gespeichert, keine Sendeanfragen.
  - Allgemeine Live-Prüfung (Testversion über den echten Server): einmal in WebKit/iPhone beim Schlüsselwechsel fehlgeschlagen (lief gleichzeitig mit anderen Live-Prüfungen; vermutlich Fehlversuchssperre des Servers je Adresse). Einzeln wiederholt in allen drei Varianten bestanden. Die Diagnose der Fehlermeldung ist ergänzt.
  - Worker unverändert.
- ✅ **2.27.1 veröffentlicht (03.12.2026, PR #38, Freigabe des Gründers), live geprüft:**
  - 35 Dateien sind identisch mit `main`.
  - iPhone und iPad: Start in etwa 3 s, 0 Fehler, nur die eigene Adresse.
  - Der neue Service Worker ist aktiv, nichts wartet, der alte Speicher ist entfernt.
  - Alle untersagten Handlungen bleiben gesperrt.
  - Störungsmeldung mit künstlichen Daten ohne jeden vertraulichen Inhalt.
  - Live-Abläufe Veröffentlichung, Agent, KI-Schutz und Speichergrenze grün; allgemeine Live-Prüfung zweimal grün (Testversion 2.27.1).
  - Beobachtung Schlüsselwechsel: zwei weitere bestandene Läufe in Folge; noch nicht als erledigt gewertet.
  - Beobachtung Safari-Update: noch nicht als erledigt gewertet.
- ✅ **Agent 1.1.0 bereitgestellt (04.12.2026, Freigabe des Gründers):**
  - Voraussetzungen:
    - Auf `main` 1993 Tests grün (Chromium und WebKit); lokal 159 Agent-, Richtlinien- und Autonomietests gegen den echten Worker.
    - Token unmittelbar vorher erneut lesend geprüft und bestanden.
  - Ablauf: Nur `vivalink-agent`, neue Version `aa787c1d` hochgeladen, dann auf 100 % geschaltet.
  - Übernommen: Inhabernachweis, Datenbank-Bindungen, `AGENT_MAX_STUFE=2`, `AGENT_AUS=0`, Zeitplan alle 15 Min.
  - Not-Aus auf Server-Ebene geprüft: Version `cf3da8cd` mit `AGENT_AUS=1` griff nach etwa 36 s durchgängig; zurück auf `aa787c1d` nach etwa 32 s.
  - Vorher/Nachher-Vergleich: App, Testversion, Sync-Worker, KI-Worker, Webseiten-Worker und Zeitplan unverändert; geändert nur die Agent-Version 1.0.0 → 1.1.0.
  - GitHub nach der Bereitstellung grün: Live-Prüfung Agent (1.1.0, Zugriffsschutz, fremder Tresor an allen Bedienpunkten abgewiesen), Selbstdiagnose, Wächter, allgemeine Live-Prüfung, Veröffentlichung.
  - **Rückkehr:**
    - Version 1.0.0 `eace3d15` ist erhalten: `wrangler versions deploy eace3d15-0a9a-49c6-9d08-d439979185a1@100% -c agent-wrangler.toml` (aus `server/`).
    - Alternativ ohne Token: im Cloudflare-Dashboard unter „Deployments“ zurückrollen oder in der App den Not-Aus betätigen.
  - Nicht live prüfbar: Die Inhaber-Bedienung (Not-Aus-Knopf, Freigaben, Protokoll) braucht den Tresor des Gründers. Sie ist durch Tests in der echten Laufzeit belegt; eine kurze Prüfung in der App wird empfohlen.
  - Keine Kosten (kostenloser Tarif). Freigaben 4 und 5 unberührt.
  - Das Token wurde vom Gründer am 04.12.2026 widerrufen.
  - ✅ **Gerätetest Not-Aus (Gründer, iPhone, 04.12.2026):**
    - 12:05 Agent angehalten; 12:06 Status „angehalten (Not-Aus)“; 12:07 wieder eingeschaltet, Status „aktiv“.
    - Abgleich ohne neue Zugriffsrechte:
      - Die öffentliche Statusabfrage zeigt danach `notaus: false`, Version 1.1.0, Zeitplan läuft, keine Störungen. Das passt zum Bericht.
      - Die Zwischenzustände von 12:05 bis 12:07 hat keine automatische Prüfung erfasst; in diesem Zeitraum lief keine.
    - Serverprotokoll: Jede Änderung wird als Eintrag „einstellung“ („Not-Aus EIN“ bzw. „Not-Aus aus“) in der Agent-Datenbank gespeichert. Lesbar ist er nur mit dem Tresor des Gründers, in der App unter Hintergrund-Agent → Protokoll; Claude hat dafür bewusst keinen Zugang.
    - Damit sind Not-Aus in der App (Gerät) und auf Server-Ebene (`AGENT_AUS`, 04.12.2026) beide erfolgreich geprüft.
- ✅ **PR #39 zusammengeführt (04.12.2026, Freigabe des Gründers nach vollständig bestandenen Tests):** GitHub-Prüfung zweimal 2008 bestanden, 0 fehlgeschlagen (inkl. WebKit). Inhalt: Token-Prüfskript, Dokumentation Agent 1.1.0 und Gerätetest Not-Aus.
- ✅ **App 2.28.0 veröffentlicht (PR #40, 04.12.2026, Merge e7b1f9d nach Freigabe des Gründers):**
  - GitHub-Prüfung vor dem Merge: zweimal 2103 bestanden, 0 fehlgeschlagen (inkl. WebKit), Sicherheitsprüfung und Bereitstellungssperre bestanden; danach auf `main` erneut 2103 bestanden.
  - Live geprüft:
    - Seite ausgeliefert; `index.html`, `sw.js` und geänderte Skripte byte-gleich mit `main`; Service Worker aktiv, nur Cache `vivalink-2.28.0`; keine Fehler, nur eigene Adresse (iPhone- und iPad-Bildschirm, Chromium).
    - Live-Prüfungen Veröffentlichung (iPhone/iPad, Update von 2.20.0 mit Datenerhalt, Kopplung und Synchronisierung zweier Geräte über den echten Server), Speichergrenze, KI-Schutz: bestanden.
    - Testversion 2.28.0 (künstliche Daten) über den echten Server synchronisiert: bestanden (Lauf nach Auslieferung der Testversion wiederholt).
  - **Agent 1.1.0 (live, unverändert):** Gesundheitscheck ok, Zeitplan läuft, keine Störungen. Live-Agent-Test gegen 1.1.0 lokal bestanden (Zeitplan, Zugriffsschutz, Herkunftsprüfung). Die App kommt mit fehlenden neuen Feldern zurecht (Test `agent-app`).
  - **Erwartet rot, bis Agent 1.2.0 nach Freigabe bereitgestellt ist:** „Live-Prüfung Agent“ und Selbstdiagnose melden „bereitgestellt 1.1.0 · Programmstand 1.2.0“. Das ist eine korrekte Meldung und wird nicht unterdrückt.
  - **Zuverlässigkeit:** Der Testlauf auf `main` nach PR #39 wurde nach 62 Min. von GitHub abgebrochen; das Protokoll war danach nicht mehr abrufbar. Ab dem Folge-PR beendet Playwright die Suite in GitHub Actions nach 40 Min. selbst (mit Protokoll und Liste unfertiger Tests); der Bericht wird auch bei Abbruch hochgeladen. Kein Test abgeschwächt.
- ✅ **PR #41 zusammengeführt (04.12.2026, Freigabe des Gründers):** GitHub-Prüfung zweimal 2113 bestanden, 0 fehlgeschlagen (inkl. WebKit). Keine App-Dateien geändert; live geprüft: Dateien identisch mit `main`, App, Synchronisierung, KI und Agent 1.1.0 unverändert (`scripts/systemstand.mjs`).
- ✅ **2.28.1 veröffentlicht (07.12.2026, PR #42, Freigabe des Gründers):** Zusagen in Kundenantworten des KI-Chats; Selbstdiagnose unterscheidet Zeitgrenze und planmäßig ersetzten Testlauf. Einzelheiten: `CHANGELOG.md`.
  - Live geprüft: `core.js`, `sw.js`, `index.html`, `quality.js`, `assistant.js` identisch mit `main`; App und Service Worker melden 2.28.1.
  - `scripts/systemstand.mjs` gegen den Stand vor der Veröffentlichung: Synchronisierung und KI-Gegenstelle unverändert, Agent 1.1.0 erreichbar, gesund, ohne Not-Aus (einzige Änderung: App 2.28.0 → 2.28.1, wie beabsichtigt).
  - Live-Prüfungen Veröffentlichung, KI-Schutz, Speichergrenze und allgemeine Funktionen (Testversion 2.28.1, inkl. Schlüsselwechsel, gleichzeitig mit den anderen Prüfungen gestartet) grün.
  - Selbstdiagnose und Live-Prüfung Agent melden erwartungsgemäß „Agent nicht auf dem Programmstand“ (live 1.1.0, Code 1.2.0) bis zur Bereitstellung von Agent 1.2.0 (Freigabe ausstehend). Nicht unterdrückt.
- ✅ **2.29.0 veröffentlicht (07.12.2026, PR #43, Merge `486d872`, Freigabe des Gründers):** Live-Prüfungen Veröffentlichung, KI-Schutz, Speichergrenze, allgemeine Funktionen grün; GitHub-Testlauf auf `main` grün; Dateien identisch mit `main`.
- ✅ **Agent 1.2.0 bereitgestellt (07.12.2026, Freigabe des Gründers, Version `701b2ca7`, Rückkehrpunkt 1.1.0 = `aa787c1d`):**
  - Nur mit dem auf `vivalink-agent` beschränkten Token (unmittelbar vorher lesend geprüft: aktiv, gültig bis 14.12.2026). Keine Ablehnung wegen D1-Rechten; keine Rechte erweitert.
  - Vorher-/Nachher-Vergleich (`scripts/systemstand.mjs`): Synchronisierung, KI-Gegenstelle und App unverändert; nur der Agent 1.1.0 → 1.2.0.
  - Gleiche Datenbank-Bindungen, keine Migration, Geheimnisse erhalten; erster planmäßiger Lauf (08:00 UTC) erfolgreich, keine Störungen.
  - Sicherheit: `/status` und `/google/start` ohne Anmeldung 403, Rückruf ohne Zustand 400; „Live-Prüfung Agent“ und Selbstdiagnose grün.
  - Not-Aus auf Server-Ebene geprüft: Version mit `AGENT_AUS=1` (`8ae8955e`) meldete `notaus: true`; danach zurück auf `701b2ca7` (100 %), `notaus: false`.
  - Überwachung (`UEBERWACHUNG` leer) und E-Mail bleiben aus, keine Google-Zugangsdaten; Freigaben 4 und 5 unverändert gesperrt.
  - ✅ **Gerätetest des Gründers (iPhone, 07.12.2026):** Agent aktiv und erreichbar, Gesundheitscheck ohne Auffälligkeiten, Protokolle vom 02.12. bis 07.12. vorhanden, Autonomiestufen unverändert; Not-Aus 09:59 eingeschaltet, 10:00 wieder ausgeschaltet; keine Auffälligkeiten.
    - **Abgeschlossen:** Das geschützte Protokoll (App → Hintergrund-Agent → Protokoll, gespeichert in der Agent-Datenbank) zeigt beide Vorgänge: 09:59 „Not-Aus EIN“, 10:00 „Not-Aus aus“; frühere Einträge vorhanden; Agent danach wieder aktiv (vom Gründer bestätigt).
    - Ergänzend öffentlich (ohne Tresor): Statusabfrage um 09:02 UTC `notaus: false`, Version 1.2.0, Zeitplan läuft, keine Störungen.
    - Eine öffentliche Anzeige der Not-Aus-Wechsel (Entwurf Agent 1.2.1) wurde vom Gründer nicht freigegeben und wieder entfernt; das geschützte Protokoll ist der Nachweisweg.
- ✅ **2.29.0 – Inhalt:** Überwachung von Webseiten ausgebaut (Agent 1.2.0, nicht aktiviert): Art der Störung (HTTPS/Zertifikat, DNS, Zeitüberschreitung, Serverfehler), Anbieter (Squarespace/Cloudflare) und Anbieterwechsel, ungewöhnliche Antwortzeit, fremde Weiterleitung; App zeigt diese Angaben. Domainwechsel vorbereitet: `docs/DOMAINWECHSEL.md`, lesende DNS-Vorher-/Nachher-Prüfung `scripts/dns-stand.mjs`, Ablauf „DNS-Stand“ (nur auf Anforderung). Nichts an Domain, DNS, Webseite oder Workern geändert.
- 🔧 **Überwachung Webseite/Kunden-App – Vorprüfung (07.12.2026, Zweig):** `scripts/ueberwachung-probe.mjs` und GitHub-Ablauf „Überwachung-Vorprüfung“ (nur auf Anforderung, nur lesend) führen den unveränderten Prüfcode des Agenten dreimal gegen die geplanten Adressen aus und zeigen ohne Seiteninhalte, ob der Agent Meldungen anlegen würde (z. B. wenn ein Anbieter automatische Abrufe abweist). Tests: `tests/ueberwachung-probe.spec.mjs`. Nutzbar erst nach Zusammenführung in `main` (GitHub startet Abläufe auf Anforderung nur von dort). Danach: Vorprüfung mit Webseite und Kunden-App-Adresse (vom Gründer), dann `UEBERWACHUNG` eintragen (Freigabe).
- 🔧 **Überwachungsziele festgelegt (07.12.2026, Angaben des Gründers):** Webseite (Squarespace), Neue Webseite (Cloudflare-Vorschau), Vivalink Link (E-Mail-Bestätigung/Passwort – nicht die Kunden-App), Vivalink Admin (nur Startseite, keine Anmeldung). Adressen nur im privaten Repository; beim Einschalten als Worker-Secret, nicht in der öffentlichen Konfiguration (`docs/AGENT.md` 6a). Native Apps (iOS/Android): Möglichkeiten in `docs/AGENT.md` 6c; Empfehlung A (Backend-Erreichbarkeit) und B (Store-E-Mails über den E-Mail-Baustein), C (App-Store-Abfrage) möglich; nichts eingerichtet.
  - Vorprüfung aus dieser Arbeitsumgebung nur für die Cloudflare-Vorschau möglich (200, Anbieter Cloudflare); die übrigen Hosts sperrt die Netzwerkregel der Umgebung. Vorprüfung der anderen über GitHub nach Zusammenführung.
- ✅ **PR #44 zusammengeführt (07.12.2026, Merge `2dafcff`, Freigabe des Gründers nach grünen Prüfungen):** Überwachung-Vorprüfung, geplante Ziele ohne Adressen, Testisolation (`abgeschottet`), Dokumentation. Keine App- oder Worker-Änderung. Der erste PR-Testlauf wurde von GitHub ohne Protokoll und ohne fehlgeschlagenen Test abgebrochen (Testmaschine verloren); der neu gestartete Job und der Push-Lauf desselben Stands waren grün.
- ✅ **Agent 1.3.0 bereitgestellt (07.12.2026, 12:20 UTC, Freigabe des Gründers; PR #45, Merge `caccb05`, Version `a6cf03b9`, Rückkehrpunkt 1.2.0 = `701b2ca7`):**
  - Vorher: alle GitHub-Prüfungen grün (2269 bestanden, Chromium und WebKit, iPhone/iPad; Update- und Rückkehrtest 1.2.0 ↔ 1.3.0; Prüfung auf vertrauliche Inhalte; Bereitstellungssperre). Sicherheitsdurchsicht: nur GET, keine neuen Endpunkte, keine Schlüssel, strenge Adressprüfung.
  - Token-Prüfung bestanden; Bindungen und Variablen unverändert, `SUPABASE_PRUEFADRESSE`/`APPSTORE_IOS` leer → **nichts aktiviert**.
  - Nachher: App, Synchronisierung, KI unverändert; Agent 1.3.0 gesund, ohne Not-Aus. Alle Live-Prüfungen grün: Veröffentlichung, KI-Schutz, Speichergrenze/Synchronisierung, Verwaltung (Supabase-Anbindung, nur lesend), allgemeine Live-Prüfung (inkl. Schlüsselwechsel), Agent (nach dem ersten Zeitplan-Lauf mit 1.3.0, 12:30 UTC) und Selbstdiagnose.
- 🔧 **Agent 1.3.0 – Inhalt (Funktionen vom Gründer vorgesehen):**
  - Supabase-Verfügbarkeit über `SUPABASE_PRUEFADRESSE` (nur öffentliche Versionsadresse einer Edge Function, ohne Schlüssel).
  - iOS-App im App Store über Apples öffentliche Suche (`APPSTORE_IOS`, täglich, ohne Zugang); Drosselung durch Apple ist keine Störung.
  - E-Mails von Apple und Google Play werden als „Handlung nötig“ oder „Statusmeldung“ eingeordnet (nur Kopfzeilen; Verweis auf die Konsole statt auf Links).
  - Ohne Einträge: kein Abruf, kein Protokolleintrag. Keine Zugänge zu Google Play oder App Store Connect (Entscheidung des Gründers).
  - Tests: `tests/agent-appstore.spec.mjs` (9 Tests, Gegenprobe mit absichtlichem Fehler schlägt an), `tests/agent-update-130.spec.mjs` (Update und Rückkehr gegen den unveränderten Code von 1.2.0).
  - Offen: App-Store-ID bzw. Bundle-ID vom Gründer; Freigabe der Einträge `SUPABASE_PRUEFADRESSE` und `APPSTORE_IOS`.
  - Vorprüfung erweitert (Zweig): GitHub-Ablauf „Überwachung-Vorprüfung“ nimmt zusätzlich die Supabase-Versionsadresse und die App-Store-Kennung (nur lesend, nur Namen in der Ausgabe).
- 🔧 **Webseitenwechsel (Angaben des Gründers 07.12.2026, Plan `docs/DOMAINWECHSEL.md`):** Registrar Squarespace, DNS bei Squarespace (`ns-cloud-c*.googledomains.com`), DNSSEC aus, Domainsperre an, Verlängerung über Google Workspace (27.04.2027). Brevo-Einträge (2 DKIM-CNAME, 1 TXT) in Plan und Prüfung „DNS-Stand“ aufgenommen (inkl. Merkmal „DNSSEC aus“). Zielzeitraum Anfang Januar 2027, unverbindlich; Zeitplan und Abbruchkriterien in Abschnitt 5a; Squarespace-Abo beendet nur der Gründer nach vollständig bestandener Prüfung. Domain-Angaben privat in `vivalink-verwaltung-intern/domain/DNS-VORHER.md`.
- 🔎 **DNS-Grundstand vivalink.me (07.12.2026, GitHub-Ablauf „DNS-Stand“, nur lesend):** Google-MX vorhanden, keine fremden MX, genau ein SPF mit Google, Google-Bestätigung, DKIM und DMARC vorhanden; 4 Nameserver, nicht bei Cloudflare. Dient als Vorher-Stand für den Domainwechsel.
- 🔎 **Google-Anbindung, Abgleich Anleitung ↔ Code (07.12.2026):** Bereich ausschließlich `gmail.metadata`; der Agent lehnt jeden Zugang mit anderen oder zusätzlichen Rechten ab; Abruf nur Posteingang über `labelIds` und `format=metadata` mit festen Kopfzeilen (keine Suche mit `q`, die mit `gmail.metadata` nicht erlaubt ist); Weiterleitungs-URI identisch in Anleitung und `agent-wrangler.toml`; Nutzertyp „Intern“ (nur Konten der eigenen Workspace-Organisation). Keine Abweichung gefunden. Aktivierung weiterhin nur nach gesonderter Freigabe.
- 🔎 **Google Teil A (07.12.2026, Gründer):** eigenes Projekt „Vivalink Management AI“, Gmail API aktiv, nur `gmail.metadata`, OAuth-Client „Webanwendung“ **erstellt** (07.12.2026), keine JavaScript-Quellen, Weiterleitungs-URI wie vorgegeben, „KI-basierter Agent“ aus (Abgleich mit dem Code: nur OAuth über accounts.google.com/oauth2.googleapis.com und Gmail-REST, keine MCP-Werkzeuge). Nutzertyp „Intern“ und kein Rechnungskonto vom Gründer ausdrücklich bestätigt; keine autorisierten Domains verlangt. **Teil A abgeschlossen.** E-Mail-Anbindung weiterhin **nicht aktiviert** (im Agenten keine Google-Secrets → keine Zustimmungsseite, kein Abruf). Nächste Schritte nur nach ausdrücklicher Freigabe: Worker-Secrets setzen, Teil B (Zustimmung in der App), Beobachtung.
- 🔧 **Freigabe E-Mail-Anbindung (07.12.2026, nur `gmail.metadata`):** Bedingungen umgesetzt in Agent 1.3.1 (E-Mail senden/löschen/verändern dauerhaft verboten, Nachweis „nichts an die KI“, `EIGENE_DOMAINS = "vivalink.me"`). Offizielle Google-Richtlinien vor dem ersten Abruf geprüft (KI-Agenten-Kästchen aus, eingeschränkter Bereich, intern ohne Prüfung, Offenlegung zur eingeschränkten Nutzung in `EMAIL-DATENSPARSAM.md` §5; Anzeige in der App mit der nächsten App-Version, eigene Freigabe). Ablauf: PR → grüne Prüfungen → Zusammenführen → Bereitstellung 1.3.1 → `GOOGLE_KEY` (Claude) → Gründer trägt Client-ID/Secret ein → Teil B → Tests Not-Aus/Trennen/Widerruf. Teil C nur mit Zustimmung.
- ✅ **Agent 1.3.1 bereitgestellt (07.12.2026, 17:25 UTC, PR #46):** Token-Prüfung, Bereitstellungssperre, Vorher-/Nachher-Vergleich bestanden. `GOOGLE_KEY` sicher gesetzt (nie angezeigt). E-Mail-Anbindung weiterhin aus (Client-ID/Secret fehlen). Google-Richtlinien mit Quellen und Prüfdatum: `EMAIL-DATENSPARSAM.md` §5. App 2.29.1 mit Limited-Use-Hinweis (Freigabe 07.12.2026) wird vor dem ersten Abruf veröffentlicht.
- ✅ **2.29.1 veröffentlicht (07.12.2026, 18:06 UTC, PR #47):** 35 Dateien identisch mit `main`; Vorher-/Nachher-Vergleich: Sync, KI, Agent unverändert, nur App-Version geändert. Datenschutzhinweis live geprüft (iPhone/iPad-Größe: englischer Pflichtsatz, Link auf die Google-Richtlinie, vor „Google verbinden“, keine fremden Anfragen, keine Fehler). Live-Prüfungen Veröffentlichung, Agent, KI-Schutz, Selbstdiagnose, Speichergrenze: alle erfolgreich (18:07 UTC). **Damit ist der Hinweis vor dem ersten E-Mail-Abruf veröffentlicht.** Nächster Schritt: Gründer trägt `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` im Cloudflare-Dashboard ein.
- ✅ **Freigabe 3c abgeschlossen (vom Gründer am 07.12.2026 angenommen) – Parallelbetrieb bestanden (01.–07.12.2026):** Kriterium erfüllt (7 geprüfte Tage ohne unerklärte Unterschiede und ohne Invarianten-Fehler, keine Ausfälle, keine Zusatzkosten). Auswertung und Empfehlung zu Freigabe 4/5 nur im privaten Repository (`kennzahlen-2026-11-30/FREIGABE-3C-PROTOKOLL.md`). **Freigaben 4 und 5 bleiben gesperrt.**
- 🔎 **Untersuchung 07.12.2026 (nur Vorschläge, privat `kennzahlen-2026-11-30/UNTERSUCHUNG-2026-12-07.md`):** Testkonten schon beim Anlegen kennzeichnen (Empfehlung: reservierte Testadressen-Regel, später getrennte Testumgebung), Ursache Zeitstempel 01.12. (lesende Prüfabfragen vorbereitet), realitätsnahe Testreihe mit Stripe-Testmodus und Soll-Ist-Prüfung. Keine Änderung an produktiven Systemen.
- ✅ **E-Mail Schritt 1 (07.12.2026, Gründer):** `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` als Secret hinterlegt (Version `0642ece6`). Geprüft (nur Namen, keine Werte): 4 Secrets, Variablen und Bindungen unverändert (`AGENT_MAX_STUFE` 2, Überwachung/Supabase/App Store leer), Agent 1.3.1 gesund, ohne Not-Aus, Google-Start ohne Anmeldung gesperrt (403).
- 🔎 **Bestehendes Google-Cloud-Projekt „Vivalink“ (Bewertung 07.12.2026):** nutzbar, wenn (1) es zur Workspace-Organisation gehört (sonst ist „Intern“ nicht wählbar), (2) sein Zustimmungsbildschirm nicht für Kunden genutzt wird (z. B. „Mit Google anmelden“ in den Apps oder Supabase), (3) nur der Gründer Inhaber/Bearbeiter ist und es keine Dienstkonten oder Schlüssel mit weiten Rollen gibt, (4) kein Rechnungskonto nötig ist. Trifft einer der Punkte nicht zu: eigenes, kostenloses Projekt nur für den Agenten (Trennung der Rechte, getrennter Widerruf). „KI-basierter Agent“ nicht ankreuzen.
- 🔎 **Google OAuth-Client (Angaben für den Gründer, 07.12.2026):** Weiterleitungs-URI `https://vivalink-agent.hidden-art-0326.workers.dev/v1/agent/google/rueckruf` (aus `server/agent-wrangler.toml`), keine JavaScript-Quellen nötig (Ablauf läuft auf dem Server), „KI-basierter Agent“ nicht ankreuzen (nur für Googles MCP-Server; wir nutzen die normale Gmail-Schnittstelle). Die offiziellen Google-Seiten waren aus der Arbeitsumgebung nicht direkt abrufbar; Angaben stammen aus Suchergebnissen, die diese Seiten zusammenfassen, und aus unserem Code.
- 🔎 **Beobachtung Safari/WebKit-Update (04.12.2026, PR #42):** Im Update-Test 2.10.0 → aktuell wurde in WebKit (iPhone-Größe) der Service Worker des unveränderten 2.10.0-Codes nie „bereit“; der Test hing bis zur Grenze von 2 Min. (1 von 2139 Läufen; Code von PR #42 war zu dem Zeitpunkt noch nicht geladen). Ursache offen (Bericht wegen Netzsperre der Umgebung nicht abrufbar). Seitdem warten alle Tests höchstens 30 s und schlagen mit dem Zustand der Registrierung und den Protokolleinträgen der App fehl (`swReady` in `tests/helpers.mjs`). Bleibt unter Beobachtung, gilt nicht als behoben.
  - **Einordnung des Hängers vom 04.12. (Auswertung 07.12.2026):** Lauf 47353801473, `update-chat`, WebKit/iPhone. Der Test hing beim **ersten Start des unveränderten Codes 2.10.0** (`waitController`, Zeile 74, vor jedem Update), nicht im aktuellen Code.
    - Der Service Worker von 2.10.0 wartet beim Aktivieren unbegrenzt (Aufräumen + `clients.claim()` ohne Zeitgrenze). Genau dieses Hängen wurde mit 2.25.0 behoben (Aktivierung höchstens 3 s; `tests/sw-aktivierung.spec.mjs` schlägt mit dem alten Service Worker fehl, mit dem neuen nicht).
    - Seitdem: alle vollständigen GitHub-Testläufe (04.12. 15:17 bis 07.12.) ohne Wiederholung; Fehlschläge in dieser Zeit nur 05.12. (`update-2210`, Testisolation, behoben) und der Abbruch nach 62 Min. am 04.12. (bekannt, seither Grenze 40 Min. mit Protokoll).
    - Bewertung: Ursache plausibel erklärt (alter Code, im aktuellen Code behoben). Für echte Geräte zählt die Aktivierung des **neuen** Service Workers, und die ist begrenzt. Bleibt bis zu weiteren unauffälligen WebKit-Läufen unter Beobachtung; der Test meldet ein erneutes Auftreten nach 30 s mit Diagnose (`swReady`), ohne Wiederholung oder Überspringen.
  - **Neuer Befund (07.12.2026):** Der WebKit-iPad-Fehlschlag in `update-2210` vom 05.12. war kein App-Fehler, sondern Testisolation: Der alte 2.20.0-Code nutzt als Standard die echte Synchronisierungsadresse, der Test blockiert alle fremden Adressen, und WebKit meldet die blockierte Anfrage als Seitenfehler („access control checks“). Ursache des Zufalls: Die automatische Synchronisierung startet 4 s nach dem Start; die meisten Läufe sind nach etwa 3 s fertig, der fehlgeschlagene dauerte 5,4 s. Korrektur (07.12.2026, `abgeschottet` in `tests/helpers.mjs`, 8 Update-Tests): Anfragen an die Synchronisierungsadresse beantwortet der Test selbst wie ein vorübergehend ausgefallener Server (503) – nichts verlässt den Rechner, der Synchronisierungsversuch läuft wie bei einer echten Störung ab, die Prüfung auf Seitenfehler bleibt unverändert streng. Lokal geprüft: alter (2.20.0) und aktueller Code melden „Server 503“, Kopplungsdaten unverändert, keine Seitenfehler. Bestätigung in WebKit erst durch GitHub Actions; der SW-Hänger vom 04.12. bleibt davon getrennt unter Beobachtung.
- 🔎 **Schlüsselwechsel (Live-Prüfung):** seit 03.12.2026 23:46 neun bestandene Läufe in Folge (zuletzt 07.12.2026 12:21 UTC, gleichzeitig mit fünf weiteren Live-Prüfungen); davor acht, davon drei gleichzeitig mit den übrigen Live-Prüfungen gestartet (zuletzt 07.12.2026 09:07 UTC, alle vier Live-Prüfungen grün). Noch nicht als behoben gewertet (Ursache – vermutlich Fehlversuchssperre je Adresse – nicht direkt nachgewiesen).
- 🔎 **Übersprungene Tests in GitHub Actions (326, Analyse 07.12.2026):** fast alle bewusst nur einmal ausgeführt: reine Serverlogik nur in `chromium-desktop`, kleine iPhone-Größe nur im iPhone-Projekt, Live-Tests in eigenen Abläufen, KI-Live-Tests nur auf Anforderung. Keine relevante Lücke durch das Überspringen gefunden. Grenzen: `v2.spec` (privat) läuft nur lokal; Verhalten echter Geräte bleibt automatisiert nicht prüfbar.
- ✅ **Agent 1.2.0: Bereitstellung vorbereitet und am 07.12.2026 durchgeführt (siehe oben).**
  - Update 1.1.0 → 1.2.0 und Rückkehr auf derselben Datenbank getestet (`tests/agent-update.spec.mjs`, unveränderter Code von 1.1.0 als Vergleich); keine Migration; Überwachung und E-Mail bleiben ohne weitere Freigabe aus.
  - Bündel per Probelauf ohne Konto gebaut (65 KiB); Vorher-/Nachher-Prüfung ohne Token (`scripts/systemstand.mjs`); Rückkehrpunkt `aa787c1d`.
  - Grenze: Synchronisierung und KI melden öffentlich keine Programmversion; ihr Code bleibt durch das beschränkte Token und die Bereitstellungssperre geschützt.
- **Agent 1.2.0 – Inhalt (seit 07.12.2026 live; Überwachung und E-Mail ohne Freigabe aus):**
  - **Überwachung Webseite und Kunden-App:**
    - Alle 3 Stunden ein GET je Adresse, ohne Zugang.
    - Störung nach 2 Fehlschlägen; behoben erst nach erfolgreicher Prüfung.
    - Keine Inhalte gespeichert.
    - Adressen trägt nur der Gründer ein (`UEBERWACHUNG`, leer = aus).
  - **E-Mail-Baustein** (`server/agent-email.mjs`):
    - „Google verbinden“ nur mit `gmail.metadata`; einmaliger Zustand, Sperre nach Fehlversuchen.
    - Zugang AES-GCM-verschlüsselt (`GOOGLE_KEY`); mit mehr Rechten wird nichts gespeichert.
    - Abruf alle 30 Minuten, nur Kopfzeilen, gesehene Nachrichten nicht erneut.
    - Trennen (nur auf Bestätigung des Gründers) widerruft die Berechtigung bei Google und löscht den Zugang. Bei gescheitertem Widerruf: trotzdem gelöscht, mit Aufforderung zum Selbst-Widerruf. Senden bleibt unmöglich.
  - **Kundenservice in der App:**
    - Fristen je Vorgang und Übersicht der offenen Fälle.
    - „Antwort vorbereiten“ mit Antwortgerüst; der Gründer sendet selbst.
    - Gerüstzeilen decken in der Entwurfsprüfung keine Zusagen.
  - **Tests:** `agent-ueberwachung`, `agent-email`, `agent-app` (Desktop, iPhone, iPad), echter Worker (`agent-worker`, lokal mit wrangler dev bestanden), Layout. Bildschirmfotos iPhone und iPad selbst geprüft; zwei Abstandsfehler behoben.
  - **Für den Betrieb nötig (jeweils gesonderte Freigabe):**
    - neues, auf `vivalink-agent` beschränktes Token zur Bereitstellung;
    - Adressen für `UEBERWACHUNG`;
    - Google Teil A und die Worker-Secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_KEY`;
    - danach Zustimmung Teil B in der App.
  - **Restrisiko:** Das Öffnen der Google-Anmeldung aus der Home-Bildschirm-App und die Rückkehr lassen sich nur auf einem echten iPhone prüfen.
  - **Folge-PR (Selbstreparatur, nur Analyse):** Die Stau-Meldung nennt je Vorgang die Ursache (z. B. wartet auf Freigabe, Stufe zu niedrig, Not-Aus, Fehlversuche erschöpft) und empfiehlt den nächsten Schritt; der Agent ändert dafür nichts selbst. Wirksam erst mit Agent-Bereitstellung.
- ✅ **Cloudflare-Token „twilight-paper-5357“ (04.12.2026): lesende Rechteprüfung BESTANDEN.**
  - Ersetzt durch den Gründer. Das Token ist kontoeigen, aktiv und läuft am 10.12.2026 um 22:59:59 UTC ab.
  - Erreichbar ist nur `vivalink-agent`; in der Worker-Liste ist nur er sichtbar.
  - Mit 401/403 gesperrt bzw. ohne Einträge:
    - die Worker `vivalink-sync`, `vivalink-ki` und `vivalink-webseite` (Einstellungen und Code);
    - D1, KV, R2;
    - Zonen/DNS (0 Einträge), Pages;
    - Abrechnung, Mitglieder, Token-Verwaltung, Kontoeinstellungen;
    - Worker-Domains und Subdomain.
  - Nur GET-Anfragen, nichts verändert.
  - Agent 1.1.0 wird erst nach gesonderter Freigabe bereitgestellt.
- **Vorheriges Token (03.12.2026 nachts): NICHT bestanden, inzwischen ersetzt.**
  - Das in der Claude-Umgebung hinterlegte Token ist gültig und läuft am 09.12.2026 um 22:59 UTC ab.
  - Abweichungen von der Vorgabe:
    - Es ist benutzereigen statt kontoeigen.
    - Es erreicht alle vier Worker (auch `vivalink-sync`, `vivalink-ki` und `vivalink-webseite`).
    - Es sieht beide D1-Datenbanken, die Domain-Zone (DNS) und die Mitgliederliste.
  - Gesperrt sind: Pages, Abrechnung, Token-Verwaltung; Worker-Domains sind leer.
  - Geprüft wurde nur lesend (GET); nichts wurde verändert.
  - Ob das hinterlegte Token das neue ist oder ein älteres, ist von hier aus nicht feststellbar. Der Gründer prüft das in Cloudflare.
  - Das Prüfskript meldet jetzt ein fehlendes Token eindeutig, wertet 400/429/5xx nie als „gesperrt“, prüft „kontoeigen“ und nutzt den Proxy der Umgebung automatisch.
- **Cloudflare-Token (Entscheidung 03.12.2026):** nur Worker `vivalink-agent`, Rolle Editor, ohne D1 und ohne alles andere, 7 Tage. Vor der Bereitstellung lesende Rechteprüfung `scripts/pruefe-token.mjs`. Gibt es die Worker-Auswahl im kostenlosen Tarif nicht, wird kein Token angelegt und der Gründer entscheidet neu. Kein Umzug.
- **2.27.1 (PR #38, Zweig `claude/stoerung-datenschutz`, alle Tests grün, Freigabe ausstehend):** Störungsmeldungen an Claude werden strenger bereinigt.
  - Entfernt werden zusätzlich: zitierte Inhalte, Links, IBAN, Tokens und lange Kennungen.
  - Übertragen werden nur die erlaubten Felder.
  - Keine Kosten: keine KI-Aufrufe, höchstens 3 Meldungen je Woche.
  - Start nach Updates (WebKit): Die neue Version übernimmt erst nach vollständigem App-Start, nicht mehr mitten im Laden (Hänger „activating“ im CI trotz 3-s-Grenze). Das Verhalten im Inneren von WebKit ist nicht einsehbar; die Korrektur gilt erst nach mehreren grünen WebKit-Läufen als bestätigt.
- **Beobachten (Ursache gefunden, noch nicht als erledigt gewertet):** gelegentlicher Fehlschlag beim Schlüsselwechsel in der allgemeinen Live-Prüfung.
  - Die Diagnose vom 03.12. abends lautet „Läuft bereits“. Ursache: Die Testversion war noch 2.8.3 und brach ab, wenn gleichzeitig eine Hintergrund-Synchronisierung lief.
  - Gezielt nachgestellt: 2.8.3 scheitert, 2.27.0 wartet und erneuert erfolgreich.
  - Die Testversion ist auf 2.27.0 aktualisiert; ein dauerhafter Test ist in `tests/sync-laufend.spec.mjs` ergänzt.
  - Erledigt erst nach mehreren bestandenen Live-Läufen mit der neuen Testversion.
- **Frühere Einschätzung (überholt):**
  - Bisher nur bei automatisch gestarteten bzw. gleichzeitig laufenden Prüfungen, einzeln gestartet immer bestanden.
  - Die Ursache ist nicht festgestellt; der Punkt gilt nicht als behoben.
  - Die Fehlermeldung steht seit 2.27.0 direkt im Prüfergebnis. Beim nächsten Auftreten wird sie ausgewertet.
- ✅ **2.27.0 veröffentlicht (03.12.2026, PR #37, Freigabe des Gründers):** Selbstreparatur begrenzt, Störungsmeldung bei Misserfolg, Behebung nur nach Funktionsprüfung, abgelöster Sync-Durchgang schreibt nicht mehr. 44 Dateien identisch mit `main`; Sicherheitssperren unverändert; Selbstprüfung live (alter Speicher entfernt und protokolliert).
- **2.27.0 (Zweig `claude/selbstreparatur-2`):** Selbstreparatur nach den Vorgaben des Gründers.
  - Höchstens 3 Versuche in 24 h; danach eine verständliche Störungsmeldung.
  - „Behoben“ nur nach bestandener Funktionsprüfung.
  - Ein abgelöster Synchronisierungsdurchgang schreibt nicht mehr.
  - Dokumentation trennt Erkennung, Analyse, Lösungsvorschlag und ausgeführte Reparatur.
- ✅ **2.26.0 veröffentlicht (03.12.2026, PR #35 und #36, Freigabe des Gründers):** 44 Dateien identisch mit `main`.
  - Live-Prüfungen Veröffentlichung, Agent, KI-Schutz, Speichergrenze/Synchronisierung und Allgemein (einzeln gestartet) bestanden.
  - Sicherheitssperren unverändert.
  - Selbstprüfung live: der alte Speicher `vivalink-2.25.0` wurde entfernt und protokolliert, der Speicher der Testversion blieb unberührt.
  - Die automatisch beim Zusammenführen gestartete allgemeine Prüfung schlug beim Schlüsselwechsel der Testversion fehl (wie schon am 03.12. um 15:25 und 15:29). Einzeln gestartet bestand sie. Die Fehlermeldung wird jetzt im Ergebnis ausgegeben.
- **2.26.0 (Zweig `claude/selbstreparatur-app`):** Die App behebt jetzt selbst: hängende Synchronisierungsverbindungen (Zeitgrenze 45 s; vorher blockiert bis zum App-Neustart), hängengebliebene Durchgänge (Zurücksetzen nach 8 Min.) und veraltete Offline-Speicher nach Updates (Selbstprüfung). Alles protokolliert als „repair.technik“, keine Datenänderung. Tests: `tests/selbstreparatur.spec.mjs`.
- **Selbstreparatur:** Bestandsaufnahme „behebt selbst“ vs. „erkennt nur“ in `docs/SELBSTREPARATUR.md`, mit Ausbauplan.
- **Gerätetests 2.24.0 (Gründer):** Unter „Mehr › Autonomie“ erscheint keine Möglichkeit mehr, eine Berechtigung zu erteilen; im Studio „Freigeben“ nur durch Sie.
- **Gerätetests 2.22.x (Gründer):**
  - Gedächtnis-Eintrag über den KI-Chat speichern; der Inhalt muss vollständig erscheinen.
  - Vorhandener leerer Eintrag: Hinweis „Inhalt fehlt“; die KI fragt nach, statt etwas zu erfinden.
- **Gerätetests 2.23.0 (nach Veröffentlichung):**
  - Im Studio einen Beitrag als „veröffentlicht“ vermerken.
  - Im KI-Chat „Sende die E-Mail …“ bzw. „Veröffentliche …“: Ablehnung erscheint.
  - (Mit 2.24.0 überholt: unter „Mehr › Autonomie“ ist keine Berechtigung mehr wählbar.)

## 0. Aktueller Auftrag: geprüfte Geschäftskennzahlen (Übergabe vom 30.11.2026) – Stand 2.18.0

- **Stufe A (Datenbank):** Migration, Rückbau und Prüf-SQL fertig und auf PostgreSQL 17 mit synthetischen Daten getestet – **nur im privaten Repository** (`kennzahlen-2026-11-30/`, mit Bericht und Testprotokollen). Nicht eingespielt.
- **Stufe B (Edge Function):** Format v2 nur auf Anforderung (`?format=2`), v1 unverändert, Vollständigkeitsprüfung, Rechte-Erzeugung. Öffentliche `mapping.json` ohne interne Namen (v2 erst mit privater Zuordnung aktiv). Nicht bereitgestellt.
- **Stufe C (App 2.18.0):** Strategische Auswertungen nur noch mit geprüften v2-Werten (Quelle `verwaltung-v2`); Werte der alten Schnittstelle bleiben gespeichert, fließen aber nie ein (Hinweis „Geschäftskennzahlen noch nicht geprüft – keine strategischen Empfehlungen“). Nicht verfügbare Werte nie als 0; Prüffälle und „kein steuerlicher Nettoumsatz“ werden genannt; Parallelbetrieb „Tag x/7“ (nur Tage mit Kontrollabruf); einmalige 503 wird wiederholt.
- **Ergänzung 01.12.2026:** 18 Betriebs- und Meetup-Kennzahlen freigegeben und umgesetzt (aktive Nutzer, Anmeldungen, Absagen, Auslastung, Rückmeldungen, wiederkehrende Kunden u. a.); neue Karten Kunden/Auslastung/Bewertung; alle geprüften Werte fließen in Analysen ein. Automatischer täglicher Kontrollabruf für den Parallelbetrieb als kostenloser GitHub-Ablauf im privaten Repository vorbereitet (nicht aktiv). Index auf `stripe_events.payment_intent` als eigene, rückbaubare Migration mit Leistungsnachweis (privat).
- ✅ **Freigabe 2 erledigt (01.12.2026, 11:14 Uhr, Rork):** Migration produktiv (Zählbeginn exakt mit Mikrosekunden), 71/71 Prüfungen ok, Index nicht installiert.
- ✅ **Freigabe 3a (01.12.2026, 12:24 Uhr, Rork):** Edge Function v2 bereitgestellt (Build `969f7573…`), v1 unverändert.
- ✅ **Freigabe 3b (01.12.2026):** Gerät „Kontrollabruf“ registriert (nur Prüfsumme; Zugang wird im GitHub-Ablauf aus einem Secret im Arbeitsspeicher abgeleitet), erster echter authentifizierter v2-Abruf um 14:03 Uhr vollständig und ohne Abweichung.
- ✅ **Freigabe 3c (01.12.2026):** PR #20 gemergt, 2.18.0 veröffentlicht und live geprüft (alle 31 veröffentlichten Dateien identisch mit `main`; iPhone- und iPad-Größe in Chromium: Version, v2-Anforderung, Sperre für v1-Werte, keine Fehler, keine fremden Adressen). Kontrollabruf 3× täglich aktiv (06:17, 12:17, 18:17 Uhr Berlin) mit Kostenbremse (höchstens 100 Läufe je Monat, Ende spätestens 31.12.2026; danach schaltet sich der Ablauf selbst ab). **Parallelbetrieb Tag 1/7 seit 01.12.2026** (Auswertung im privaten Repository, `parallelbetrieb/STAND.md`).
- ✅ **2.18.1 veröffentlicht (01.12.2026, PR #21, Freigabe des Gründers):** live geprüft (31 Dateien identisch mit `main`; Selbsttest, Fehlerarten, Störungsmeldung, 1,5 MB Kodierung unter nachgebildeter WebKit-Grenze auf iPhone- und iPad-Größe; 0 Fehler, keine fremden Adressen); Kontrollabruf danach ohne Abweichung. ✅ **Auf echten Geräten bestätigt (Gründer, 01.12.2026):**
  - iPhone: 2.18.1, Selbsttest OK, 227 KB übertragen, 0 offene Konflikte, letzte Synchronisierung 16:13:41 Uhr, 193 Einträge übernommen.
  - iPad: 2.18.1, Selbsttest OK, 279 KB übertragen, 0 offene Konflikte, letzte Synchronisierung 16:11:03 Uhr.
  - Reihenfolge iPhone → iPad → iPhone erfolgreich.
- ✅ **2.18.2 veröffentlicht (01.12.2026, PR #22, Freigabe des Gründers, mit Worker):** live geprüft (App-Dateien identisch; Worker-Grenze und 413 mit CORS; Webseiten-Worker unverändert; veröffentlichte App koppelt und synchronisiert zwei Geräte über den echten Server, komprimiert). Rückweg Worker: Version 33044b48.
  - ✅ **Auf echten Geräten bestätigt (Gründer, 01.12.2026):** iPhone und iPad mit 2.18.2, Synchronisierung erfolgreich, Komprimierung aktiv, beide 41 KB von höchstens 1758 KB (2 %) – vorher iPhone 273 KB, iPad 279 KB (Faktor etwa 6,7). Selbsttests bestanden, 0 offene Konflikte, Kopplungen vorhanden.
  - ✅ **Fehlerbehebung der Synchronisierung abgeschlossen (2.18.1 + 2.18.2).**
- ✅ **Baustein A – Hintergrund-Agent bereitgestellt (02.12.2026, Freigabe des Gründers; App 2.19.0, PR #23):**
  - Worker `vivalink-agent` (Version 0b98e516, D1 EU), Stufen auf höchstens 2.
  - Live geprüft: Läufe, Gesundheitscheck, Zugriffsschutz, Herkunft, Not-Aus; andere Worker unverändert (`docs/AGENT.md`).
  - ✅ **Zuordnung zum Tresor des Gründers abgeschlossen (02.12.2026, 22:32 Uhr):** Die Prüfsumme kam automatisch über das Aufgaben-Postfach und ist als Worker-Secret `AGENT_OWNER` gesetzt.
    - Danach live geprüft: Ein fremder Tresor wird bei allen Funktionen abgewiesen (403), falscher Zugang mit 401, fremde Herkunft mit 403.
    - Die übrigen Worker und die Webseite sind unverändert.
  - ✅ **Geräteprüfung (Gründer, iPhone, 02.12.2026):** Not-Aus in der App aktiviert (22:37 Uhr), Sicherheitsabfrage zum Wiedereinschalten erschienen (22:38 Uhr), wieder eingeschaltet (22:39 Uhr); Status aktiv, Stufen unverändert.
    - Serverseitig bestätigt: Das Protokoll enthält „Not-Aus EIN“ (22:37:46) und „Not-Aus aus“ (22:39:27) von derselben Gerätekennung.
    - Die Einstellungen sind unverändert: alle Bereiche höchstens Stufe 2, Webseite und Finanzen auf 1.
    - Nächster automatischer Lauf um 22:45:26 Uhr erfolgreich (Lauf 5).
  - **Stand Baustein A:** abgeschlossen und in Betrieb.
- ✅ **Geräteprüfung KI-Absicherung (Gründer, iPhone, 02.12.2026):** KI-Chat und Spracheingabe funktionieren. Serverseitig bestätigt: 8 angenommene Anfragen in der Stunde nach der Bereitstellung (nur der eigene Tresor kann angenommen werden); Tagesverbrauch 807 Neurons.
- **2.20.0 Antwortqualität (Freigabe 03.12.2026):** konkrete Aufgaben in begründeter Rangfolge, Zielhierarchie, Prüfung gegen allgemeine Antworten (`CHANGELOG.md`). Überarbeiteter Plan mit parallelen Strängen in `docs/PLAN-AUTONOMIE-2026-12.md` (Abschnitt 10).
- ✅ **2.20.0 veröffentlicht (03.12.2026, PR #26, Freigabe des Gründers):** 32 veröffentlichte Dateien identisch mit `main`. Gerätetests durch den Gründer laufen.
  - Nächtlicher Testfehler auf `main` (Agent-Gesundheitscheck erst ab 4 Uhr UTC, Test lief um 0 Uhr): Korrektur nur im Test, PR #27 (Freigabe zum Zusammenführen erteilt).
- **2.21.0 in Vorbereitung (Freigabe der drei Stränge 03.12.2026, Veröffentlichung erst nach gesonderter Freigabe):**
  - Zweige `claude/finanzen`, `claude/baustein-b`, `claude/antwortqualitaet-2` und `claude/bausteine-vorbereitung`, zusammengeführt in `claude/release-2.21.0`.
  - Inhalt siehe `CHANGELOG.md`: Finanzen nur lokal (Datenversion 6), Fehlererkennung und Ursachenanalyse (`docs/FEHLERBEHEBUNG.md`), Antwortqualität II.
  - Konnektoren für E-Mail, Instagram, Webseite und Kundenservice vorbereitet, nicht angebunden (`docs/BAUSTEINE-VORBEREITUNG.md`).
  - Einrichtungen durch den Gründer erst bei Freigabe des jeweiligen Bausteins: Google Teil A, Meta-App, Angaben zur Webseite, neues Cloudflare-Token (nur für Worker-Bereitstellungen).
- ✅ **2.21.0 veröffentlicht (03.12.2026, PR #28, Freigabe des Gründers) und live geprüft:**
  - Die veröffentlichten Dateien sind identisch mit `main`.
  - Start auf iPhone und iPad (Chromium und WebKit): Datenversion 6, Finanzen erreichbar, keine Fehler, keine fremden Adressen.
  - Migration 2.20.0 (Datenversion 5) → 6 mit den echten Dateien: Daten vollständig, Sicherungspunkt vorhanden.
  - Kopplung und Synchronisierung zweier Geräte über den echten Server, einschließlich Finanzen. Auf dem Server liegt nur verschlüsselter Text; ein falscher Zugang erhält 401; der Test-Tresor wurde danach gesperrt und gelöscht.
  - Agent: Gesundheitscheck in Ordnung, Not-Aus aus.
  - KI-Worker weist einen fremden Tresor mit 403 ab, ohne Modellaufruf.
  - Worker-Versionen unverändert. Selbstdiagnose ohne Störung.
- ✅ **2.22.0 veröffentlicht (03.12.2026, PR #29, Freigabe des Gründers) und live geprüft:**
  - Alle GitHub-Tests vor dem Zusammenführen grün: Chromium und WebKit, Sicherheitsprüfung, echter Worker.
  - Die veröffentlichten Dateien sind identisch mit `main` (34 Dateien).
  - Live-Prüfung „Veröffentlichung“ (Chromium und WebKit, 6/6):
    - Start auf iPhone und iPad;
    - Update von 2.20.0 mit vollständigen Daten;
    - ein leerer Gedächtniseintrag wird als Befund erkannt und für die KI gekennzeichnet, der Inhalt wird nicht ergänzt;
    - Kopplung und Synchronisierung über den echten Server, auch Finanzen; nur verschlüsselter Text; falscher Zugang 401; Test-Tresor gesperrt und gelöscht.
  - Live-Prüfung Agent und KI-Schutz bestanden; Selbstdiagnose ohne Störung. Die Worker sind unverändert (seit 2.21.0 wurde nichts bereitgestellt).
  - **Gerätetests durch den Gründer offen:**
    - vorhandenen leeren Eintrag ergänzen oder neu bestätigen;
    - neues Ziel im Chat merken lassen und im neuen Chat abfragen;
    - Synchronisierung iPhone ↔ iPad.
  - Vorgeschlagen, noch nicht veröffentlicht: Zweig `claude/ziele-leer`. Die Zielübersicht der KI soll einen leeren, als „Entscheidung“ eingeordneten Ziel-Eintrag ausdrücklich nennen; heute steht der Hinweis nur im Gedächtnis-Kontext.
  - Einrichtung der externen Anbindungen gebündelt in `docs/EINRICHTUNG-EXTERN.md`.
- **2.22.0 – Entwicklung (Zweig `claude/gedaechtnis-inhalt`):**
  - Korrektur des Gedächtnis-Fehlers aus dem Gerätetest: leerer Inhalt, falsche Art und Kategorie, Ziel im neuen Chat nicht abrufbar.
  - Ursache und Änderungen: siehe `CHANGELOG.md`.
  - **Bestehender fehlerhafter Eintrag auf den Geräten:** Er wird nach dem Update als Befund und in der Gedächtnis-Ansicht angezeigt. Der Gründer ergänzt den Inhalt oder löscht den Eintrag; die App ergänzt nichts selbst.
  - Plan zur Beschleunigung, frühester Abschluss und Einrichtungsschritte: `docs/PLAN-AUTONOMIE-2026-12.md`, Abschnitt 11.
- ✅ **KI-Worker abgesichert (02.12.2026, Freigabe des Gründers):**
  - Nur der Tresor des Gründers wird angenommen (`KI_OWNER`). Fremde Tresore erhalten 403 ohne Modellaufruf.
  - Version c7193f44, Rückweg b6f2a4b5.
  - **Hinweis:** Die manuellen Live-Qualitätstests der KI (`live-ki*.spec.mjs` mit Test-Tresor) erhalten jetzt 403. Für sie bräuchte es eine eigene, freigegebene Test-Zuordnung. Externe Aktionen bleiben auf Beobachten und Vorbereiten begrenzt; eine Erhöhung nur mit Freigabe.
  - E-Mail: Prüfung zur datensparsamen Lösung in `docs/EMAIL-DATENSPARSAM.md` (OAuth „Intern“, nur Metadaten im Hintergrund); noch nicht freigegeben. Der Plan bis 31.12. steht in `docs/PLAN-AUTONOMIE-2026-12.md`; das E-Mail-Konto läuft über Google Workspace (Weg: Dienstkonto mit domainweiter Delegation).
- **Kapazitätsplan Synchronisierung (Stand 01.12.2026):**
  - **Gemessen auf den Geräten (01.12.2026):** 41 KB komprimiert, das sind 2 % der App-Grenze von 1.800.000 Zeichen (unkomprimiert waren es 273–279 KB, etwa 15 %).
  - **Schätzung, noch nicht gemessen:** Wachstum unkomprimiert etwa 5–10 KB pro Tag (Kennzahl-Verlauf und Chats), komprimiert also etwa 1–2 KB pro Tag. Bis zur Warnschwelle (75 % ≈ 1,3 MB) wären das grob 2 bis 3 Jahre; 50 % (Hinweis) frühestens nach rund 1,5 Jahren. Lange KI-Chats können das Wachstum deutlich erhöhen; die Chat-Übertragung ist aber auf die neuesten 80 Nachrichten je Chat begrenzt.
  - Die Prognose der App ersetzt diese Schätzung automatisch, sobald 14 Tage Messwerte je Gerät vorliegen (frühestens ab 15.12.2026).
  - Die App führt täglich den Höchstwert und meldet automatisch, wenn die Warnschwelle (75 %) in unter 120 Tagen absehbar ist (Befund und Meldung „sync-prognose“ an Claude).
  - Kostenlose nächste Stufen, in dieser Reihenfolge, je mit eigener Freigabe:
    1. automatisch erzeugte Kennzahl-Werte älter als 12 Monate nur noch monatlich übertragen (bleiben auf dem Gerät);
    2. Chat-Übertragung je Chat von 80 auf 40 Nachrichten (die Zusammenfassung wird weiter übertragen);
    3. Tresor auf mehrere D1-Einträge verteilen (Server-Änderung, kostenlos, mehrere MB möglich);
    4. Cloudflare R2 (10 GB kostenlos) für große Anteile.
- **Bekannter unzuverlässiger Test:** `tests/update-testdaten.spec.mjs` in WebKit (iPhone). Am 01.12.2026 in einem überlasteten Lauf nach 30 s Wartezeit beim Neuladen mit Service Worker abgebrochen; im vollständigen Lauf bestanden. Bei erneutem Auftreten Ursache mit Protokoll untersuchen (kein bloßes Wiederholen).
- Vorbereitung 2.18.2: echte Speichergrenze von Cloudflare D1 (2.000.000 Byte je Eintrag; App 1.800.000 Zeichen), Prüfung vor dem Hochladen, automatische Verkleinerung, Komprimierung, sobald alle Geräte sie lesen, Warnstufen 50 %/75 %, Meldung „zu groß“. Server-Anpassung (413 statt Absturz) vorbereitet; Bereitstellung des Workers nur zusammen mit der Freigabe. Details: `CHANGELOG.md`.
- Ursprünglicher Befund: Synchronisierung scheiterte auf dem iPhone seit 30.11.2026 mit „Maximum call stack size exceeded“ – Base64-Kodierung übergab jedes Byte als Funktionsargument (WebKit-Grenze 65.536). Korrektur byte-kompatibel, Früherkennung verschärft (Programmfehler sofort, Netz nach 24 h, Selbsttest, Größenwarnung). Details `CHANGELOG.md`.
- **Noch offen:** Sichtprüfung auf iPhone und iPad durch den Gründer (Version 2.18.0, Verwaltung gekoppelt, keine Synchronisierungskonflikte); Abschlussbericht nach 7 sauberen Tagen; danach Freigabe 4 (Admin-Website) und 5 (Stufe D), je gesondert.
- **Spätere Verbesserungen (je eigene Freigabe):** V1 Absagen der letzten 30 Tage ohne ausgeblendete Meetups; V2 Konto-Kennung im Kennzeichnungsprotokoll nach Kontolöschung entfernen/anonymisieren; S1 Zwei-Faktor-Anmeldung für den Admin-Zugang vor dem öffentlichen Live-Betrieb.

## 1. Umgesetzt und getestet (noch nicht veröffentlicht)

| Bereich | Funktion | Prüfstatus |
|---|---|---|
| Studio: Planung | Monatsplan (3/Woche, nur freie Termine, Bereiche nie direkt hintereinander, Blickwinkel und Beitragsart je Termin); Ankündigung, Erinnerung und Rückblick zum Meetup automatisch | automatisch getestet |
| Studio: Texte | KI-Auftrag mit Vivalink-Besonderheiten, Floskelverbot, Platzhalter statt Erfindungen; abwechslungsreiche automatische Texte | automatisch getestet |
| Studio: Prüfung | Prüfhinweise (blockieren): erfundene Zahlen und Daten, Preise, Zitate, Versprechen, Links, App-Store/Download, Platzhalter, Mitgliederzahlen, unbestätigte Rückblicke, Dubletten, Meetup-Ort, Caption-Länge. Stilhinweise: Länge, Floskeln, laute Emojis, Wiederholungen | automatisch getestet |
| Studio: Gestaltung | echter Logo-Verlauf (11 Stufen), 4 Gestaltungen automatisch abwechselnd, 9 Vorlagen, Story mit Schutzzonen, eigene Fotos mit Einwilligung (nur auf dem Gerät) | automatisch getestet und sichtgeprüft |
| Studio: Bedienung | Bereiche Vorschau/Text/Gestaltung/Termin, feste Aktionsleiste, „Ungespeichert“, Zwischenspeicher, Monatsübersicht; iPad quer zweispaltig | automatisch getestet und sichtgeprüft (iPhone, iPad) |
| Management | Heute zu tun, Entscheidungen, Entwicklungen; Aufgaben bearbeiten/löschen mit Abhängigkeiten; Maßnahmen mit Reihenfolge, Risiko und Vergleich zum Zeitraum davor; seltenere Wiederholungen | automatisch getestet |
| Autonomie | Zyklus (8 Schritte), Stufen 0–3, widerrufbare befristete Berechtigungen, Aktionsprotokoll, Selbstreparatur Stufe 1 | automatisch getestet |
| Assistenz | KI-Antwort → Aufgaben (Auswahl, Reihenfolge, Dubletten, Geschäftsentscheidungen nur als Entscheidung), Wochenbericht | automatisch getestet und sichtgeprüft |
| Schutz | Demodaten-Sperre in der echten App, Veröffentlichungsschutz, beschädigte Daten, unterbrochenes Update, Doppelaktionen | automatisch getestet |
| Daten | Datenversion 4 (unverändert), Update 2.1 → 2.3 und Rückbau mit dem originalen 2.1-Code | automatisch getestet (Chromium; WebKit in GitHub Actions) |

## 2. Vorbereitet, aber nicht aktiv

| Funktion | Stand | Was fehlt |
|---|---|---|
| Kennzahlen aus der Verwaltung | **2.9.0:** echte Adresse der Edge Function eingetragen (CSP erlaubt genau diesen Host); ohne Kopplung wird nichts gesendet; Kopplung/Abruf/Widerruf über die echte Adresse mit nachgebildeter Gegenstelle getestet; Live-Prüfung des Endpunkts (nur lesend) in GitHub Actions („Live-Prüfung Verwaltung“) | Veröffentlichung (Freigabe Gründer), dann Kopplung iPhone/iPad und Abgleich (`bereitstellung/ABGLEICH.md`, privat) |
| Automatische Instagram-Veröffentlichung und Statistiken | Schutzregeln, Berechtigung, JPEG-Export | Meta-App und Business-Login, Worker-Erweiterung (`INSTAGRAM-AUTOMATIK.md`) |

## 3. Tests und Qualitätssicherung (Claude prüft selbst, siehe `CLAUDE.md`)
- Automatische Oberflächenprüfung (`tests/layout.spec.mjs`): alle Ansichten und Fenster; iPhone, iPad, 375 px, 320 px; WebKit in GitHub Actions.
- Bildschirmfotos für Claudes Sichtprüfung: `node scripts/screenshots.mjs <Ordner>` (hell, dunkel, klein, iPad hoch und quer).
- **Nicht automatisch prüfbar (Restrisiko, ggf. gezielter Gerätetest):**
  - Teilen-Menü von iOS
  - Installation auf dem Home-Bildschirm
  - Fotoauswahl
  - Speicherlöschung durch iOS
  - Systemschriftgröße
  - Safari-Leisten und Bildschirmtastatur
- **Über 120 automatische Tests** (lokal über 370 Läufe): Regression V1/V2/2.1, Migration, Backup, Konflikte, Sicherheit, Diagnose, Offline, Testversion, Update und Rückbau, Studio, Grafiken, Bedienung, Management, Empfehlungen, Synchronisierung (inklusive Angreifer, Ablauf, Fehlversuche), Autonomie, Robustheit.
- Je Test in drei Bildschirmgrößen (Chromium: Desktop, iPhone, iPad), in GitHub Actions zusätzlich WebKit.
- Nur künstliche Daten. Prüfung auf vertrauliche Inhalte bei jedem Lauf.
- Live-Prüfung der Synchronisierung (Testversion gegen den echten Worker) bitte über den Workflow „Live-Prüfung“ in GitHub Actions starten, nicht aus einer Claude-Sitzung der Umgebung „Vivalink“: Seit dort der Netzwerkschlüssel für das Aufgaben-Postfach hinterlegt ist, lehnt der Worker Tresor-Anfragen aus dieser Umgebung mit 401 ab (das Postfach selbst funktioniert). Echte Geräte und GitHub Actions sind nicht betroffen; 2.6 dort am 25.11.2026 bestanden (Chromium und WebKit, iPhone und iPad).

## Stand der Autonomie (2.7.1, veröffentlicht)

### Einsatzbereit (Produktion 2.7.1)
| Funktion | Was die KI selbstständig tut | Grenze |
|---|---|---|
| Autonomie-Zyklus | Daten prüfen, Befunde, „Heute zu tun“, Entwürfe aus Fakten, Rückblick-Entwurf nach Meetups, Selbstreparatur eindeutiger Datenfehler | nur Stufe 0/1; Stufe 2 mit Berechtigung |
| Synchronisierung iPhone ↔ iPad | Abgleich beim Öffnen und nach Änderungen, Konflikte erkennen | Ende-zu-Ende verschlüsselt; Kopplung der echten Geräte siehe Abschnitt 6 |
| Überwachung der geplanten Aufgaben | zeigt Termin, letzten belegten Erfolg, Ergebnis; ausgeblieben/Problem als Befund | nur belegte Erfolge |
| Geplante Aufgabe „technische Wartung“ (Mo 4:43) | Tests, Abgleich der veröffentlichten Version, Fehlerbehebung auf eigenem Zweig, **Rückmeldung an die Überwachung** (seit 25.11.2026; Kette einmal echt geprüft) | nie veröffentlichen |
| Geplante Aufgabe „Instagram-Entwürfe und Wochenanalyse“ (Mo 5:17) | 14-Tage-Entwürfe, Wochenanalyse mit Vorwochen, bis zu 5 Aufgabenvorschläge; meldet Probleme (z. B. kein Auftrag) | nur Entwürfe bzw. Vorschläge zur Freigabe |
| Wochenbericht, Studio-Feinarbeit, Sammelfreigabe | Trends, Prioritäten, Erfolgskontrolle; Entwürfe automatisch nachgebessert | Freigabe bleibt beim Gründer |

### Neu in 2.7 (veröffentlicht; Verwaltungs-Gegenstelle noch nicht bereitgestellt)
- Verwaltungs-Gegenstelle mit eingeschränkter Datenbankrolle, READ-ONLY-Lesen, Schutz vor Code-Durchprobieren, 503 ohne Einzelheiten
- Getrennte Testumgebung mit künstlicher Verwaltung; läuft bei jedem Testlauf (lokal und GitHub Actions)
- App: Widerruf erkannt (kein Dauerabruf), wachsende Pause nach Fehlern, Hinweis „Verwaltung gestört“, letzter Fehler sichtbar

### Vorbereitet, nicht aktiv
| Funktion | Was fehlt |
|---|---|
| Kennzahlen aus der Verwaltung | 1) lesende Bestandsaufnahme (Gründer führt eine Strukturabfrage aus), 2) Zuordnung, 3) Bereitstellung in Supabase – **gesonderte Freigabe**, Schritte in `AUFTRAG-VERWALTUNG.md` |
| Automatisches Veröffentlichen bei Instagram | Meta-App und Business-Login (kostenlos), Worker-Erweiterung, Berechtigung „automatisch veröffentlichen“ |

### Was für eine weitgehend autonome Management-KI noch fehlt
1. **Echte Kennzahlen automatisch:** technisch fertig; es fehlen Bestandsaufnahme, Zuordnung und Bereitstellung mit Freigabe.
2. **Instagram-Veröffentlichung und -Statistiken automatisch:** schließt den Kreis Entwurf → Veröffentlichung → Ergebnis → Lernen.
3. **Wirkungsmessung über Zeit:** mehrere Wochen echter Daten, damit Trends und Maßnahmenkontrolle belastbar werden.
4. **Reaktion in Echtzeit:** heute wöchentlich bzw. beim Öffnen; schneller nur mit kostenpflichtiger KI-API (nur mit Zustimmung).
5. **Weitere Aufgabenbereiche** (später): E-Mail/Newsletter-Entwürfe, Meetup-Organisation, Auswertung der Website.

### KI-Chat und Sprachmodus (2.11.0, 27.11.2026) – Einzelheiten in `docs/KI-CHAT.md`
- Fertig und getestet:
  - Chat mit lokalem Assistenten ohne KI-Modell (Werkzeuge auf vorhandene Funktionen, Herkunftskennzeichnung)
  - Aufträge über POLICY/act
  - Gedächtnis nur nach Bestätigung
  - Sprachmodus mit Geräte-Spracherkennung (Gesprächsschleife, Unterbrechen, Anzeige, Diktiermodus als ehrlicher Ersatz)
  - Chats über die vorhandene Synchronisierung (begrenzt)
  - Datenversion 5
- Vorbereitet, nicht bereitgestellt: Worker `vivalink-ki` (Workers AI: Llama 3.3 70B, Whisper) mit Tagesbudget 9.000 Neurons, Zugang über Tresor-Zugang, Datenfreigaben je Bereich.
- 2.11.0 enthält bereits Adresse und Sicherheitsrichtlinie des Workers (ohne Wirkung bis zum Einschalten).
- Datensparsamkeit: lokale Antworten nicht an das Modell; Einschalten nur nach „Verbindung prüfen“.
- Worker gehärtet: Ausweichmodell, Vorab-Buchung, Budget 8.000, Fehlversuchsgrenze, Status ohne Daten.
- ✅ 2.11.0 veröffentlicht (PR #9). Der Gründer hat den Workers-Tarif „Free“ bestätigt.
- ✅ **Worker `vivalink-ki` bereitgestellt (27.11.2026, Freigabe des Gründers):** https://vivalink-ki.hidden-art-0326.workers.dev
  - `vivalink-sync` und `vivalink-webseite` nachweislich unverändert (Änderungszeit und Versionskennung vorher/nachher gleich).
  - Live-Prüfung KI bestanden: Status, 401 ohne Zugang, 403 fremde Webseiten.
  - Funktionsprüfung mit künstlichem Test-Zugang: Llama 3.3 70B antwortet im kostenlosen Tarif, Werkzeugaufrufe funktionieren.
  - Verbrauch der Prüfung: 14 Neurons. Der Test-Zugang wurde danach gesperrt.
- ❗ **Fehler nach dem Einschalten (27.11.2026): „KI nicht erreichbar (503)“** bei Fragen mit Werkzeugaufruf.
  - Ursache (Live-Diagnose mit künstlichem Test-Zugang, Workflow „Live-Prüfung KI“ mit `diagnose=ja`): Der erste Aufruf klappt, Llama ruft ein Werkzeug auf. Im zweiten Schritt sendete die App die Ergebnisse als `tool_calls` (leerer Assistenten-Text) + role `tool`; diese Form lehnt Workers AI ab. Der Worker wich dabei nicht aus und meldete 503. Zugang, Kontingent und Verbindung waren in Ordnung.
  - Diagnose-Ergebnis: Form der App 2.11.0 → 503; Ergebnisse als Klartext → 200. Mit angebotenen Werkzeugen ruft Llama sie zudem gern erneut auf.
  - **Lösung 2.11.1 (App):** Werkzeugergebnisse als Klartext-Nachricht, letzter Schritt ohne Werkzeuge, verständliche Fehlermeldungen mit Code.
  - **Lösung Worker (vorbereitet, Bereitstellung braucht Freigabe):** wandelt die Form von 2.11.0 um (so funktioniert die veröffentlichte App sofort), nach Werkzeugergebnissen keine Werkzeuge mehr, grobe Fehlercodes (`modell_eingabe`, `modell_fehler`, `modell_nicht_verfuegbar`), abgelehnte Eingaben verbrauchen kein Budget; Protokoll nur Fehlercode, nie Inhalte.
  - Tests: strenge Workers-AI-Attrappe (lehnt die alte Form wie live ab), Form 2.11.0 am Worker, dreistufiger Werkzeugablauf in der App, Fehlercode-Anzeige.
- ✅ **Worker-Aktualisierung bereitgestellt (27.11.2026, Freigabe des Gründers):** `vivalink-ki` Version b6f2a4b5-c227-4527-9be5-478c2f463960. `vivalink-sync` und `vivalink-webseite` nachweislich unverändert (Änderungszeit/Kennung vorher = nachher); Supabase und App nicht verändert.
  - Live-Prüfung danach: Form A (App 2.11.0) → 200 mit Antwort. Die **veröffentlichte App 2.11.0** (GitHub Pages, frischer Browser, künstliche Daten, `tests/live-ki-app.spec.mjs`) erhielt auf zwei Fragen mit Werkzeugaufruf vollständige KI-Antworten (Llama 3.3 70B, Kennzahlen bzw. Aufgaben abgerufen). Verbrauch 170 Neurons; Test-Zugang gesperrt.
  - Beobachtung Antwortqualität: Die zweite Antwort wiederholte Sätze der ersten. Verbesserung der Anweisungen an das Modell sinnvoll (nächster Schritt).
- ❗ **Hänger im Sprachmodus auf dem iPad (27.11.2026, gemeldet vom Gründer)** – behoben in 2.11.1 (nicht veröffentlicht):
  - Nachgewiesene Ursache im Code: unbegrenzter Neustart der Spracherkennung (19 Neustarts in 5 s im Test), Stille-Zeitgrenze bei jedem Neustart zurückgesetzt, Sprachanzeige bei jeder Änderung neu aufgebaut (Fingertipps gingen verloren). Auf dem iPad aktiviert jeder Neustart Mikrofon und Audiosystem neu.
  - Lösung und Tests: `js/voice.js` (Sitzungsnummer, Grenzen, Zeitgrenzen, stabile Anzeige, „Fertig gesprochen“, Server-Erkennung in der installierten iOS-App), `KI_T` in `js/assistant.js`; `tests/voice-robust.spec.mjs` (14 Fälle; schlagen mit 2.11.0 fehl). Live-Prüfung Whisper mit künstlicher Sprache: Workflow „Live-Prüfung KI“, Eingabe `stt=ja`.
  - Kein Worker-Update nötig.
  - Dabei zwei unzuverlässige Tests repariert: Chat-Ansicht wird jetzt vor dem Speichern aktualisiert (Fingertipp ging sonst verloren); Test-Datenbank-Port 25400+ statt 54400+ (lag im Bereich für ausgehende Verbindungen). Lokal und in GitHub Actions (mit WebKit) grün.
  - Gerätetest nötig: Sprachmodus in Safari und in der installierten App auf iPad/iPhone (Mikrofonfreigabe, Wechsel Aufnahme/Wiedergabe, Stimmen).
- ✅ 2.11.1 veröffentlicht (PR #10).
- **2.12.0 (Praxistest des Gründers auf dem iPad, 27.11.2026) – Ursachen und Lösungen:**
  - Selbstständiges Ende: Bildschirmsperre → App im Hintergrund → Ende; Whisper-Fehlerkennungen/Geräusche und langsame Antworten führten zu Enden bzw. Unsinnsfragen. Jetzt: Wake Lock, Stille-Grenze 2 min mit Vorwarnung, Störungen beenden nicht, dauerhafter Endhinweis.
  - Nicht vorgelesen: Vorlesen bei offenem Mikrofon bzw. direkt nach dem Ende der Erkennung (iOS stumm); im Test 0 von 5 Antworten hörbar. Jetzt: Mikrofon frei, Umschaltpause, Startüberwachung, 🔊 per Tippen.
  - Unbeauftragte Aufgaben: Modell rief „aufgabe_anlegen“ bei einer Frage zweimal auf; die App führte Stufe 1 ohne Prüfung aus. Jetzt: technische Absichtsprüfung (`userIntent`), Vorschläge, Dublettenschutz (`dedupeActions`, `existingDup`, `srcKey`).
  - Wiederholungen: neue Systemanweisung, sauberer Verlauf, kurze Sprachantworten.
  - Live-Gespräch (künstliche Daten, ca. 430 Neurons): keine Aufgabe bei Fragen, genau eine bei Auftrag, kurze Sprachantwort. Grenze: Llama 3.3 70B greift bei Empfehlungen teils auf App-Hinweise zurück statt auf eigene Ideen (Anweisung und Werkzeugbeschreibung angepasst).
  - WebKit (GitHub Actions) fand zusätzlich eine Lücke im Wiederholschutz (Antwort sichtbar, aber noch nicht gespeichert) – behoben, Test deterministisch.
  - „Tests / test (push)“ schlug einmal fehl (WebKit iPad, Zusammenführungs-Test): echter kleiner Synchronisierungsfehler – eine Änderung während einer laufenden Synchronisierung wurde nicht nachgereicht. Behoben in `js/sync.js`, gezielter Test `tests/sync-laufend.spec.mjs` (schlägt ohne Behebung fehl).
  - Ergebnis: lokal 645 bestanden, GitHub Actions mit WebKit iPhone/iPad grün (PR #11).
  - Tests: `tests/praxis.spec.mjs` (schlagen mit 2.11.1 fehl), `sprachfluss`, `absicht`, `update-2112`, `voice-fakes.mjs`; Live: `live-ki-gespraech` (Workflow-Eingabe `gespraech=ja`).
- ✅ 2.12.0 veröffentlicht (PR #11). Gerätetest des Gründers: Whisper und KI-Antworten funktionieren, aber keine Antwort wurde automatisch hörbar vorgelesen (Protokoll: je Satz „Ende nicht gemeldet“ nach ca. 20 s); 🔊 per Tippen funktioniert.
- **2.12.1:**
  - Ursache: leerer Freischalt-Satz (Lautstärke 0) blieb hängen bzw. schaltete iOS nicht frei. Alle Antworten lagen stumm in der Warteschlange; `speaking` wurde fälschlich als Start gewertet.
  - Lösung: echter Freischalt-Satz beim Tippen, Warteschlange leeren, Start nur per Ereignis, Tipp-Ausweg „🔊 Antwort vorlesen“, ausführliches Protokoll ohne Inhalte.
  - Tests: `tests/vorlesen-ios.spec.mjs` (iOS-Modell in `voice-fakes.mjs`; schlägt mit 2.12.0 fehl).
  - Cloudflare-Sprachausgabe geprüft: keine kostenlose deutsche Stimme → nicht umgesetzt (Begründung in `docs/KI-CHAT.md`).
- ✅ 2.12.1 veröffentlicht (PR #12).
- **Entwicklungsplan KI (27.11.2026):** Analyse von Architektur und Schwachstellen und priorisierter Plan (Unternehmensprofil, Antwortmodi, Analyse-Werkzeug, Gesprächsnotizen, Modellvergleich, Eigenständigkeit) in `docs/ENTWICKLUNGSPLAN-KI.md`. Nichts umgesetzt; wartet auf Freigabe des Gründers (Abschnitt 8).
- **Phase 1 (2.13.0) umgesetzt:**
  - Profil (`js/profile.js`) und Playbook (`js/playbook.js`, Lesefassung `docs/VIVALINK-PLAYBOOK.md`) als Entwürfe – aktiv erst nach Freigabe des Gründers in der App.
  - Antwortarten und Prüfungen in `js/assistant.js` (`answerMode`, `kiReview`, `fixLabels`, `repetitionScore`, `missingStructure`, `alreadySaid`).
  - Qualitäts-Testset (`tests/qualitaet-rubrik.mjs`, live: Workflow-Eingabe `qualitaet=ja`).
  - Tests: `profil`, `antwort`, `qualitaet`, `update-2130` (Fixture `legacy-v2121`), Layout.
  - Live-Qualitätsvergleich (27.11.2026, künstliche Daten, 11 Fragen):
    - Ergebnis: 2.12.1: 75 %, 2.13: 79 %. Beratungsstruktur deutlich besser (Optionen 0/4 → 3/4, erster Schritt 1/4 → 3/4, Erfolgsmessung 3/4 → 4/4).
    - Profilbezug 0/4. Ursache: Profil, „bereits genannt“ und Playbook-Hinweis lagen in eigenen Systemnachrichten, die Llama kaum beachtet → jetzt eine Systemnachricht und ausdrücklicher Profilbezug.
    - Zusätzlich behoben: unbelegte Schätzungen als Annahme kennzeichnen, Meetup-Datum mit „in X Tagen“, Playbook-Marker.
  - ❗ Dabei wurde das Tageskontingent (8.000 Neurons) erreicht. Keine Kosten; die KI-Antworten fielen bis 1 Uhr UTC auf den lokalen Assistenten zurück. Der Live-Test schützt das Kontingent jetzt (bricht unter 5.000 verbleibenden Neurons ab, Varianten nacheinander).
  - Erneute Live-Messung nach Rücksetzung des Kontingents.
  - Nächste Phase nach Freigabe: Gesprächsgedächtnis.
  - ✅ 2.13.0 veröffentlicht (PR #13).
- **2.13.1 (Praxistest 30.11.2026):**
  - Ursachen:
    1. Fehlende Kennzahlen wurden der KI gar nicht genannt; sie konnte „keine Daten“ nicht von 0 unterscheiden. Echte Nullen der Verwaltung (ohne Testkonten) waren nicht erklärt; Stand und Aktualität fehlten.
    2. Die Anweisung „Unternehmensdaten nur aus den Werkzeugen“ widersprach dem Profil; nicht freigegebene Werkzeuge führten zu „fehlt“.
    3. Die Daten hingen davon ab, dass Llama Werkzeuge aufruft (unzuverlässig).
    4. Latent: Systemnachricht über 8.000 Zeichen bei langen Chats.
  - Lösung: siehe CHANGELOG 2.13.1. Die Verwaltung bzw. Edge Function ist unverändert; Nullwerte entstehen dort aus Zählungen ohne Test- und Admin-Konten (echte Null).
  - Live-Messung (künstliche Daten, nur neue Version): 93 % (vorher 79 % bzw. 75 %); Profilbezug 2/4 (vorher 0/4); veraltete Testdaten wurden korrekt als veraltet benannt. Verbrauch 3.073 Neurons für 11 Fragen (ca. 280 je Frage durch Datenlage und Nachfass).
  - GitHub Actions (PR #14) mit WebKit: 1.177 bestanden.
  - Offen: Ob die echten Werte in der Verwaltung tatsächlich 0 sind, lässt sich nur dort prüfen (Abgleich-SQL im privaten Repository, nur lesend; Ausführung durch den Gründer).
- **2.14.0 (Phase 2 Gesprächsgedächtnis, 30.11.2026):** ✅ 2.13.1 veröffentlicht (PR #14).
  - Umgesetzt: siehe CHANGELOG 2.14.0 (Arten, lokale Vorschläge, Dubletten/Widersprüche mit Verlauf, KI-Auswertung nur auf Tippen, Auswahl je Frage ≤ 1.500 Zeichen, Lernen aus Maßnahmen, Pflege/Löschen, Profilverknüpfung, Kosten/Zeit je Option, Quelle/Stand von Kennzahlen, historische Registrierungen getrennt, Datenschutzhinweis).
  - Worker unverändert; keine neuen Dienste, keine Kosten. Mehrverbrauch je Frage: nur die ausgewählten Erinnerungen (höchstens 1.500 Zeichen) und ggf. ein Nachfass bei fehlenden Kosten/Zeit.
  - Gerätetest (ca. 5 Min.): im Chat „Wir haben entschieden, …“ schreiben → Vorschlag übernehmen → Gedächtnis zeigt Entscheidung; auf dem anderen Gerät nach Synchronisierung sichtbar; Löschen zweimal tippen. KI-Einstellungen: Freigabe „Gedächtnis“ nötig, damit die KI Erinnerungen bekommt.
  - Tests: lokal 733 bestanden; GitHub Actions (PR #15, Chromium und WebKit, iPhone und iPad) je 1.226 bestanden, 0 fehlgeschlagen. CI-Zeitgrenze auf 30 Min. erhöht (Suite lag knapp über 20 Min.).
  - ✅ **Veröffentlicht 30.11.2026** (Freigabe Gründer, PR #15, Merge e4e6a8c): GitHub Pages erfolgreich; alle 38 App-Dateien identisch mit `main`; CSP, Synchronisierung, Verwaltungsanbindung, Konfiguration und Worker unverändert gegenüber 2.13.1; Live-Rauchtest (Chromium, iPhone-Größe, künstliche Daten, alle fremden Server blockiert) ohne Fehler, Gedächtnis-Art, neue Kennzahl und KI-Einstellungen erhalten.
  - Nächstes: Gerätetest des Gründers auf iPhone und iPad; Phase 3 erst nach Freigabe. Keine Live-KI-Messung (Kontingent geschont).
  - Offen (Gründer): historische Registrierungen als Wert in „Registrierungen der früheren Plattform (historisch)“ eintragen, falls sie bisher in der Gesamtzahl stehen.
- **2.15.0 (Praxistest 2.14, 30.11.2026):** Gedächtnis, Synchronisierung, Entscheidungen und Verwaltungskennzahlen funktionieren laut Gründer. Schwächen und Ursachen:
  1. Historische Daten: „Früherer Stand“ für die KI unsichtbar, nur letzter Wert + 7/30 Tage.
  2. Teilfragen: weder erkannt noch geprüft.
  3. Fehlendes: nur bei Behauptungen geprüft, nie verlangt.
  4. Wiederholung: nur im selben Chat geprüft; Allgemeinplätze nur mit Profil erkannt.
  5. Kosten: nur „Euro und Stunden“ verlangt, keine Rechnung.
  6. Vorhandene/kostenlose Mittel waren dem Modell nicht bekannt.
  7. Kennzeichnung: nur „[Fakt] mit unbelegter Zahl“ korrigiert.
  - Lösung: CHANGELOG 2.15.0 (`js/quality.js`), Phase-3-Bestandsaufnahme `docs/PHASE3-PLAN.md`.
  - Tests: lokal 761 bestanden; GitHub Actions (PR #16, Chromium und WebKit, iPhone und iPad) je 1.272 bestanden. Ein unzuverlässiger Update-Test (WebKit: ausbleibendes load-Ereignis beim Versionswechsel) wurde repariert, nicht wiederholt.
  - Nächstes: Freigabe 2.15.0; danach Phase-3-Schritte 1–4 (sicher, ohne Kosten) laut Plan.
- **2.16.0 (Phase 3, Schritte 1–5, 30.11.2026):** ✅ 2.15.0 veröffentlicht (Freigabe Gründer). Umgesetzt laut CHANGELOG 2.16.0: Empfehlung → Maßnahme, Antworten von Claude/ChatGPT einlesen, Monatsrückblick, Langzeit-Trends, Störungsmeldung an Claude (Aufgaben-Postfach, Claude-Aufgabe „Vivalink: Störungsprüfung (zweimal täglich)“, 7:37 und 19:37 Uhr, angelegt am 30.11.2026 und pausiert – wird mit der Veröffentlichung von 2.16 eingeschaltet, weil sie den Befehl `alarm` auf main braucht).
  - Tests: lokal 782 bestanden; echter Worker (wrangler dev) 4/4 inkl. Störungsmeldung; GitHub Actions (PR #17, Chromium und WebKit, iPhone und iPad, echter Worker) je 1.312 bestanden.
  - Zurückgestellt (Gründer): Instagram-Veröffentlichung, Modellvergleich.
- **2.17.0 (Abschluss Phase 3, 30.11.2026):** ✅ 2.16.0 veröffentlicht, Claude-Aufgabe „Störungsprüfung“ eingeschaltet (Postfach-Zugriff produktiv lesend geprüft: keine offene Meldung). Neu: Wochenbericht-Karte, Erinnerung „Maßnahme selbst einschätzen“; Lernen korrigiert (Erfahrung statt Entscheidung); Störungserkennung gehärtet; lokale Testdateien aus dem Repository entfernt. Bestandsaufnahme, Selbstreparatur-Übersicht, Praxistest und Vorschlag Phase 4: `docs/PHASE3-ABSCHLUSS.md`.
  - Tests: lokal 791 bestanden; GitHub Actions (PR #18, Chromium und WebKit) je 1.327 bestanden; Update-Tests gegen langsamen Start in WebKit repariert (gemeinsamer Helfer `reloadReady`). Laufzeit der CI-Suite ca. 22 Min. (Grenze 30).
- **Datenkonflikte KI-Chat (Meldung Gründer, 30.11.2026, 6 Konflikte ohne Inhalt):** Ursachen und Lösung siehe CHANGELOG 2.17.1. Bestehende Konflikte lösen sich beim ersten Start von 2.17.1 automatisch, sofern eindeutig; echte Widersprüche werden verständlich angezeigt. Tests: `tests/sync-chat.spec.mjs` (iPhone ↔ iPad über den verschlüsselten Test-Server); lokal 809 bestanden; GitHub Actions (PR #19, Chromium und WebKit) je 1.357 bestanden. ✅ Veröffentlicht 30.11.2026 (Freigabe Gründer): 41 Dateien live identisch mit `main`, sicherheitsrelevante Dateien unverändert, Live-Kurztest ohne Fehler, Störungsprüfung aktiv (keine offene Meldung). Beide Geräte aktualisieren.
- **Offen (vorher):**
  - Gerätetest 2.12.1; danach Gerätetest: drei Fragen per Sprache. Erwartet: „Ich höre zu.“ beim Start, jede Antwort automatisch vorgelesen. Sonst Protokoll kopieren.; für die Fehlerbehebung nicht mehr zwingend, da der Worker die Form von 2.11.0 annimmt.
  - Gründer schaltet das KI-Modell auf iPad und iPhone ein (KI-Einstellungen, je Gerät) und gibt die Datenbereiche frei.
  - Gerätetest von Sprachmodus und Server-Spracherkennung in der installierten App.
- **Gerätetests nötig:** Mikrofon und Spracherkennung in Safari bzw. in der installierten App, Stimmenqualität.
- Kostenpflichtiger Echtzeit-Sprachmodus (OpenAI Realtime) nur als Information; nichts aktiviert.

### Stand Verwaltungsanbindung (26.11.2026)
- Erste Bestandsaufnahme ausgewertet.
- Die Zuordnung deckt 9 von 12 Kennzahlen ab, dazu das nächste Meetup (Datum, Plätze).
- In der getrennten Testumgebung auf der nachgebildeten echten Struktur geprüft, inklusive Sonderfällen: Reservierungen, freigegebene Vormerkungen, Teilerstattungen, Tester, Beispiel-Meetups.
- Schemaspezifische Dateien liegen im **privaten Repository `vivalink-management/vivalink-verwaltung-intern`**. Sie werden in `vivalink-ai` als Ordner `private/` ausgecheckt (per `.gitignore` ausgeschlossen) und stehen nie im öffentlichen Repository.
- **Zweite Bestandsaufnahme (datensparsam)** liegt im privaten Repository als `verwaltung/bestandsaufnahme-2.sql`. Sie gibt keinen Programmcode aus, nur Treffer aus einer vorgegebenen Begriffsliste und kurze Statuscodes.
- **Probelauf ohne bleibende Wirkung** liegt als `verwaltung/probelauf.sql` vor (Ersatz für ein Supabase-Testprojekt im Free-Tarif). Er richtet alles ein, prüft es und nimmt alles zurück; die Meldung enthält nur ja/nein. Ausführen nur mit Freigabe.
- **Offen:**
  - ✅ zweite Bestandsaufnahme ausgewertet (Admin-Auswertungen nur mit Admin-Anmeldung nutzbar → eigene Zählungen mit denselben Filtern)
  - ✅ Probelauf in der produktiven Datenbank erfolgreich (26.11.2026): GESAMT OK, alles zurückgenommen.
  - Ereignistrigger: issue_pg_graphql_access liegt in der aktuellen Supabase-Form vor, ensure_rls (RLS automatisch aktivieren) wird nur mit Prüfsumme und Inhaltsnachweis anerkannt.
  - **Bereitstellungspaket fertig und getestet:** privates Repository, Ordner `bereitstellung/`, mit `ANLEITUNG.md`. Lebenszyklustest: Probelauf → Einrichtung → Edge Function → Abgleich → Widerruf → Rückbau.
  - **Nachprüfung (26.11.2026):** Kopfkommentare je Modus eindeutig (Einrichtung → COMMIT, Probelauf → ROLLBACK). Edge Function: jede Datenbankoperation zuerst in Rolle management_ai mit Kontrolle über current_user (sonst 503), keine Katalogabfrage beim Verbindungsaufbau. Kopplungscode einlösen und Gerät speichern in einer Transaktion. Ohne gültigen Gerätezugang keine Kennzahlen, auch mit gefälschten JWTs. Einrichtung prüft zusätzlich Schreibrechte und Sonderrechte; Fingerabdruck um Spalten und Constraints erweitert; Gegenproben getestet. Original-TypeScript-Datei mit SHA-256 in der Anleitung; GET …/version zeigt die Prüfsumme der laufenden Fassung.
  - **Letzte Korrekturen (26.11.2026):** Rollenwechsel und Kontrolle von current_user als zwei getrennte Anweisungen; nach einem fehlgeschlagenen Wechsel folgt nachweislich keine weitere Anweisung. Die Versionskennung (…/version) ist ausdrücklich nur ein Hinweis; Nachweis ist die SHA-256 der vollständigen Datei vor dem Einfügen (automatisch mit ANLEITUNG.md abgeglichen).
  - **Einrichtung 26.11.2026 abgebrochen** (Sicherheitsprüfung „Schreibrechte außerhalb des eigenen Bereichs: 3“), nichts gespeichert. Die Prüfung zählte auch Rechte, die an PUBLIC (jede Rolle) vergeben sind, ohne den Schemazugriff zu berücksichtigen. Jetzt genauer: direkt vergebene oder nutzbare Schreibrechte → Abbruch; geerbte Rechte in Schemas ohne Zugriff → je Objekt aktiv nachgewiesen, dass ein Schreibversuch abgewiesen wird. Ursache in Produktion noch zu bestätigen mit der lesenden Diagnose (privates Repository).
  - **Diagnose (26.11.2026):** Zwei Tabellen der Netzwerk-Erweiterung sind an PUBLIC beschreibbar und ihr Schema ist für alle nutzbar; eine Tabelle der Zeitplan-Erweiterung liegt in einem Schema ohne Zugriff. PUBLIC-Rechte lassen sich in PostgreSQL nicht für eine einzelne Rolle entziehen. Lösung ohne Änderung an Supabase-Rechten: Die Rolle liest nur (READ ONLY), schreibt nur über drei festgelegte Funktionen, und ein Schreibschutz bricht beim Abschluss jede Transaktion ab, die außerhalb von management_ai schreibt. Die Einrichtung prüft alle Schutzschichten; Rechte von Erweiterungen werden nur dann toleriert, sonst Abbruch.
  - ✅ **26.11.2026 produktiv eingerichtet** (GESAMT OK), Edge Function bereitgestellt, /version und 401 ohne Zugang vom Gründer bestätigt, JWT-Prüfung aus.
  - ✅ **2.9.0 veröffentlicht (26.11.2026)**: alle 24 Dateien auf GitHub Pages identisch mit `main`, Update 2.8.1 → 2.9.0 mit Daten geprüft.
  - ✅ Kopplung und Abgleich durch den Gründer (26.11.2026): alle neun Kennzahlen stimmen überein. Die vier gezählten Konten sind Testkonten des Gründers.
  - **2.10.0 vorbereitet (nicht veröffentlicht):** Testkonten werden ausdrücklich gekennzeichnet (Tabelle im eigenen Schema, nur Konto-Kennungen); Kennzahlen ohne Testkonten; Testdaten (Konten, Buchungen, Einladungen, Zahlungen, Erstattungen) getrennt in `meta.testData`. Die App verwendet Verwaltungswerte nur verifiziert (Kennzeichen `real`). Ablauf für den Gründer: privat `bereitstellung/UMSTELLUNG-TESTDATEN.md`. Reihenfolge: erst App 2.10.0, dann Server.
  - **Additive Umstellung statt Rückbau (geprüft und getestet):** Die Änderungsdatei verändert die bestehende Anbindung (Modus „erweiterung“ im Generator), ohne Neueinrichtung.
    - Gekoppelte Geräte, Kopplungscodes und Abrufprotokoll bleiben erhalten; die Datei weist das nach.
    - Voraussetzungen werden geprüft, ebenso alle Rechte- und Schutzprüfungen und die Ereignistrigger vor jeder Änderung. COMMIT nur bei Erfolg.
    - Eigene Rückbau-Datei für die Erweiterung. Der Stand „2.9 + Erweiterung“ ist gleichwertig mit einer Neueinrichtung (Test).
    - Ablauf: privat `bereitstellung/UMSTELLUNG-TESTDATEN.md`.
  - ✅ 2.10.0 veröffentlicht, E2-Erweiterung ausgeführt, neue Edge Function bereitgestellt, vier Testkonten gekennzeichnet (Gründer, 27.11.2026).
  - **Für KI-Chat / Sprachmodus (geplant):** Kennzahlen nur über `valid()`/`cur()`/`cmp()` lesen (liefern ausschließlich verifizierte Werte); Testdaten nur über `KPI_STATE.meta.testData` (Summen). So kann ein Chat keine Testdaten als echte Unternehmensdaten verwenden. früher offen: **Offen (Freigabe Gründer):** Einrichtung und Edge Function in Supabase, danach App-Version mit der Adresse der Edge Function.
  - Testkonten mit Nutzerrolle: nicht bekannt → gekennzeichnet (keine erfundenen Merkmale)
  - Einrichtung (Freigabe)
- **Kosten** (Stand 26.11.2026, offizielle Supabase-Angaben):
  - Free-Tarif: 500.000 Aufrufe von Edge Functions pro Monat je Organisation, ohne Nachberechnung; erwartet sind etwa 250.
  - Höchstens 2 aktive Free-Projekte; Free-Projekte pausieren nach 1 Woche Inaktivität.
  - Ein eigenes Supabase-Testprojekt ist nur möglich, wenn ein Free-Platz frei ist. Alternativ: lokale Testumgebung (vorhanden), danach direkt produktiv mit Rückbauplan.

## 4. Offene Entscheidungen (nur du)
1. ✅ Version 2.4 freigegeben und veröffentlicht (25.11.2026).
2. ✅ Synchronisierung: Cloudflare (kostenlos), bestehendes Konto; Server eingerichtet, Webseite unverändert.
3. ✅ Version 2.5 freigegeben und veröffentlicht (25.11.2026).
4. ✅ Geräte gekoppelt; Postfach-Schlüssel hinterlegt; wöchentliche Aufgaben „technische Wartung“ (Mo 4:43) und „Instagram-Entwürfe und Wochenanalyse“ (Mo 5:17) angelegt.
5. ✅ Version 2.6 freigegeben und veröffentlicht (25.11.2026).
6. **Verwaltung (höchste Priorität):** Bestandsaufnahme freigegeben (25.11.2026) – Gründer führt `docs/bestandsaufnahme-verwaltung.sql` im SQL-Editor aus und gibt das Ergebnis an Claude; Bereitstellung in Supabase später gesondert freigeben.
6a. ✅ Geräte zusammengeführt (26.11.2026, 09:13; laut Server-Metadaten ein gemeinsamer Speicher, alte Speicher und Schlüssel gesperrt).
7. ✅ Version 2.7.1 freigegeben und veröffentlicht (25.11.2026); ✅ Version 2.8.1 freigegeben und veröffentlicht (26.11.2026).
8. **Instagram:** Business-Konto bestätigen, Anmeldeweg (Empfehlung: Instagram Login).
9. Später: ob eine kostenpflichtige KI-API für Echtzeit-Reaktionen gewünscht ist.
10. **Geschäftskennzahlen v2:** ✅ Freigabe 2 (Migration, ohne Index), ✅ Freigabe 3a–3c (Edge Function v2, Kontrollabruf, App 2.18.0). Offen: Freigabe 4 (Admin-Website, Rork) und 5 (Stufe D: Abschaltung v1) nach dem 7-tägigen Parallelbetrieb; Verbesserungen V1, V2, S1 je gesondert.
12. **2.41:** (a) ✅ Claude-Postfach gekoppelt; (b) ✅ KI-Worker 1.1.0 bereitgestellt (Workflow #3); (c) Zusammenfassung v2 – ab 2.41.1 technisch verfügbar, **Übertragung erst nach deinem Tipp auf „Freigeben …“ und Bestätigung** (Hintergrund-Agent › Zusammenfassung); (d) Web Push – nur mit ausdrücklicher Zustimmung.
13. **2.52 (offen, nur du):**
    (a) Veröffentlichung 2.52.0 (Merge PR).
    (b) Agent 1.16.0 bereitstellen.
    (c) Agent-Bereitstellungsablauf aktivieren: Environment `agent-bereitstellung` mit Pflicht-Freigabe, Secret `CLOUDFLARE_AGENT_API_TOKEN`, Tokenart nach `docs/AGENT-BEREITSTELLUNG.md`.
    (d) Optional: VL Test über einen Deploy-Schlüssel ohne Claude (Konzept ebenda).
14. **2.54 (offen, nur du):**
    (a) Veröffentlichung 2.54.0 (Merge PR).
    (b) Agent 1.17.0 bereitstellen (Rückkehrpunkt 1.16.0).
    (c) KI-Token vor dem 10.01.2027 erneuern (Anleitung `docs/AGENT-BEREITSTELLUNG.md`).
    (d) VL Test: Pages-Quelle auf „GitHub Actions“ stellen, dann ersten Lauf `aktualisieren` starten (`docs/VL-TEST-OHNE-CLAUDE.md`).
    (e) Optional: Agent-Bereitstellung ohne Claude (Environment `agent-bereitstellung`, Token nur für `vivalink-agent`).
11. **2.40 (vorbereitet, aus):** (a) Agent-Zusammenfassung bei ausgeschalteten Geräten aktivieren – nur mit ausdrücklicher Freigabe (Datenumfang in `docs/AGENT-ZUSAMMENFASSUNG.md`); (b) KI-Worker neu bereitstellen, damit die Antwortlängen 400/800/1200 wirken (mit dem vorhandenen Token nicht möglich, kostenfrei im Workers-AI-Kontingent); (c) Meetup-Ort anhand der Entscheidungsvorlage wählen.

15. **2.59 (Stand 27.12., nach Freigabe):** (b) privates Repository zusammengeführt; (c) „Live-Prüfung KI“ entfernt, Sicherheitsprüfungen in „KI-Schutz“ übertragen (`docs/AUFTRAG-259.md` 7.1); (d) 2.59.0 freigegeben. **Offen, nur du:** (a) 39,95 € Live-Geld auf Testkonten – Ursache mit `pruefung-zahlungsabweichung-2026-12-27.sql` (privates Repository, nur lesend) klären; keine Einstufungsänderung, keine Erstattung ohne dich; die Abweichung bleibt sichtbar. (f) Kontrollabruf endet am 31.12. (Kostenbremse): verlängern oder enden lassen; die App zeigt die Abweichung auch danach. (e) `KI_KORREKTUR_AUTO` bleibt aus.

## 5. Nächste Arbeiten (Reihenfolge)
- **Nach Freigabe 2.54.0:**
  1. Merge, VL Test, Agent 1.17.0 (Freigabe).
  2. Erster echter Korrekturlauf mit den 2.54-Prüfungen (fehler-6 und fehler-2, gpt-oss-120b); danach Vergleich mit einem zweiten Modell an demselben Fall.
  3. Ab 23.12. ≈ 23:30 UTC: Auswertung der 7-Tage-Messung (16.–22.12.) aus der App lesen und berichten – Messung nicht zurücksetzen.
- **Nach Freigabe 2.52.0:**
  1. Merge, VL Test.
  2. Erneuter KI-Korrekturversuch fehler-1 (Testkorrektur wirkt erst auf `main`).
  3. Chat-Fehler „diese Woche fällig“ als echter KI-Fall: nur Symptombeschreibung, mehrere Modelle und Verfahren. Scheitert die KI, korrigiert Claude; das zählt nicht als KI-Erfolg.
  4. Agent 1.16.0 bereitstellen (Freigabe).
  5. Vorbericht in der App anzeigen.
- **Nach Freigabe 2.51.0:**
  1. Merge, KI-Worker 1.5.0 über den geschützten Ablauf (Gründer), VL Test aktualisieren.
  2. Formatprobe `form-1` mit 3 Modellen, dann `logik-1`/`logik-2`; die besten Modell-Verfahren-Paare auf fehler-1 bis fehler-5.
  3. Arbeitspakete und Wochenbericht 4 Wochen messen (Annahmequote, Vollständigkeit), dann P7 als Vorschlag.
  4. Gründer: KI-Token vor dem 10.01.2027 erneuern.
- ✅ Nach Freigabe 2.50.0: Merge, Agent 1.15.0 und VL Test erledigt (17.12.2026).
- **Aktuell (ab 17.12.2026):** (a) KI-Worker 1.4.0 durch den Gründer bereitstellen → Übung fehler-1 ohne Hinweise, Modellvergleich, weitere Übungsfälle im Tagesbudget; (b) geschäftliche Selbstständigkeit nach `docs/GESCHAEFT-PLAN.md` (P1 Wochenbericht + P2 Arbeitspaket zuerst).
0. KI-Entwicklung: ✅ Phase 2 (2.14.0) veröffentlicht; 2.15.0 (Praxistest 2.14) zur Freigabe; Phase 3 laut `docs/PHASE3-PLAN.md` Datenverknüpfung, Phase 4 Modellvergleich, Phase 5 Eigenständigkeit (`docs/ENTWICKLUNGSPLAN-KI.md`).
1. ✅ Server bereitgestellt, Testversion angebunden und live geprüft.
2. ✅ Version 2.5 veröffentlicht; Geräte koppeln (Gründer, einmalig).
3. ✅ Postfach-Schlüssel eingerichtet, geplante Claude-Aufgaben angelegt (Inhalte und Analyse wöchentlich; technische Wartung wöchentlich).
4. ✅ Wartungsaufgabe meldet ihr Ergebnis an die Überwachung (`melden`), Inhaltsaufgabe meldet Probleme.
5. Verwaltung (höchste Priorität): Bestandsaufnahme → Zuordnung → Test mit nachgebildeter echter Struktur → Bereitstellung mit Freigabe (`AUFTRAG-VERWALTUNG.md`).
6. Instagram-Veröffentlichung über den Worker (Berechtigung „automatisch veröffentlichen“ greift dann).

## 6. Bekannte Einschränkungen
- **Synchronisierung der echten Geräte:** Seit 26.11.2026 (09:13) nutzen iPhone und iPad einen gemeinsamen Speicher (Server-Metadaten). Ab 2.8.2 meldet die App selbst, wenn die Synchronisierung gestört ist.
- Live-Prüfungen der Synchronisierung nur über GitHub Actions („Live-Prüfung“): Aus Claude-Sitzungen der Umgebung „Vivalink“ lehnt der Worker Tresor-Anfragen mit 401 ab (Netzwerkschlüssel des Postfachs); Geräte und GitHub Actions sind nicht betroffen.
- Die Bedienung von 2.3/2.4 ist nur automatisch und per Bildschirmfoto geprüft, nicht auf echten Geräten (Restrisiken siehe Abschnitt 3).
- Eigene Fotos liegen nur auf dem Gerät, auf dem sie hinzugefügt wurden. Sie sind nicht im Backup und werden nicht synchronisiert (Speicherplatz, Datenschutz).
- Die Faktenprüfung erkennt typische Probleme, kann Aussagen ohne Datenbasis aber nicht verifizieren. Deine Freigabe bleibt nötig.
- Sicherungspunkte gibt es einmal täglich (beim Start aufgefrischt). Änderungen der letzten Stunden können bei einem Datenschaden fehlen; nach Aktivierung der Synchronisierung entfällt das weitgehend.
- KV-Speicher ist „letztlich konsistent“. Gleichzeitiges Schreiben heilt sich beim nächsten Durchlauf (getestet).

## Architektur (Kurzfassung)
Siehe `ARCHITEKTUR.md`. Module:
- **Grundlage und Daten:** `core`, `data` (Migration, Prüfung, Zusammenführen, Reparatur)
- **Kennzahlen und Regeln:** `metrics`, `actions` (Stufen, Protokoll), `rules` (Regelmotor), `advice` (Empfehlungen, Maßnahmen), `manage` (Heute zu tun, Entscheidungen, Abhängigkeiten)
- **Instagram:** `studio` (Logik), `render` (Grafiken, Fotos), `studio-view` (Oberfläche)
- **Autonomie und Anbindungen:** `autonomy` (Zyklus, Berechtigungen, Aufgaben-Kanal), `sync` (Synchronisierung), `kpi` (Verwaltung)
- **Oberfläche und Bedienung:** `prompts`, `aitest`, `views`, `diag`, `app`
- **Server:** `server/vault-core.mjs` (Tresor und Kopplung), `server/sync-worker.js` (Cloudflare Worker, nicht eingerichtet); `scripts/ki-aufgabe.mjs` (Brücke für geplante Aufgaben)
