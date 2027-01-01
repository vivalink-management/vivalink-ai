# Änderungsprotokoll

## App 2.70.0 (Entwicklungszweig, nicht veröffentlicht) – Versuch „neue Funktion“ vorbereitet, Effizienz- und Freigabeanalyse

- Neue zurückgehaltene Übung `verbesserung-4` (Entscheidungsvorlage als Text zum Weitergeben; neue Funktion über mehrere Stellen) mit verborgenem Abnahmetest. Auswahlprüfung: scheitert am heutigen Stand aus dem fachlichen Grund, besteht mit einer nur außerhalb des Repositorys geprüften Referenzlösung, zwei falsche Lösungen scheitern. Durchführung erst nach der Blindrunde 2.61 (`docs/VERSUCH-NEUE-FUNKTION.md`).
- `tests/ki-versuch-270.spec.mjs`: Rahmen des Versuchs (Aufgabe vollständig bei der KI, Abnahme unsichtbar und gesperrt, Zielbereiche erlaubt).
- Keine App-Funktion geändert. Bewertung Methode A fortgeschrieben (vorher = 2.69): 83,1 / 79,4 / 67,6 %, +0 / +0 / +0 Prozentpunkte.
- Bericht: `docs/AUFTRAG-270.md` (Hindernisse bei neuen Funktionen, Effizienz aus Messdaten, Modellvergleich-Zeitplan, Ergebnisse der Management-KI, Freigabeablauf und gebündelte Schritte).

## App 2.69.0 (Entwicklungszweig, nicht veröffentlicht) – fehlende Einträge bei neuen Funktionen, fachliche Prüfung der Arbeitsergebnisse

- `scripts/ki-vorlage.mjs`: Prüfung fehlender Einträge. Fügt ein KI-Vorschlag einer vorhandenen Tabelle (Befundart, Kategorie, Ergebnisart …) einen neuen Schlüssel hinzu, werden alle vollständigen Geschwisterlisten in App, Agent und Tests ermittelt, denen er fehlt (≥ 80 % der Familie). Programmstellen → Vorschlag ohne Testlauf zurück an die KI (Kategorie `eintrag_fehlt`, eingehängt in `ki-reparatur.mjs` nach den Folgeänderungen); Testlisten → Hinweis. Kein Modellaufruf. Auslassprobe am eigenen Code: Genauigkeit 93,6 %.
- Arbeitspakete: fachliche Prüfung `apFachpruefung` (Meetup-Karte, Widerspruchsfreiheit, Aktualität, bestätigte Ziele, Belege, gekennzeichnete Annahmen, Umsetzbarkeit, Erfolgskennzahl). Widerspruch oder veralteter Schritt → kein eigenständiges Ergebnis; Befunde am gespeicherten Paket (`task.paket.fach`).
- Bewertung Methode A fortgeschrieben (vorher = 2.68): 83,1 / 79,4 / 67,6 %, +0 / +0 / +0 Prozentpunkte (keine Stufenänderung).
- Tests: `tests/ki-vorlage-269.spec.mjs`, `tests/fachpruefung-269.spec.mjs` (Desktop, iPhone, iPad); `tests/pakete-qualitaet-268.spec.mjs` prüft an festem Tag. Bericht: `docs/AUFTRAG-269.md`.

## App 2.68.0 / Agent 1.23.0 (Entwicklungszweig, nicht veröffentlicht) – messbarer Fortschritt, Pakete nur mit echtem Arbeitsergebnis, Planungslücke bei geschlossener App

- Technischer Entwicklungsstand (Methode A): `scripts/zielbewertung-technik.mjs` mit fester Fähigkeitsliste je Ziel, sechs Stufen und festen Nutzengewichten. Nur Stufenwechsel zählen; Methode B (Echtbetrieb) bleibt unverändert. Doku: `docs/ZIELBEWERTUNG.md`.
- Arbeitspakete: Qualitätsprüfung des Ergebnisses (`apQualitaet`: neue, konkrete Angaben gegenüber Empfehlung und Platzhaltern) und Nutzung vorhandener fertiger Ergebnisse (`apErgebnisVoll`). Automatische Bearbeitung nur bei echtem Arbeitsergebnis; sonst eine vorbereitete Entscheidung mit fehlenden Angaben und Optionen. Entscheidungen ohne Optionen warten.
- Stufen je Paket: erkannt, übernommen, vorbereitet, Arbeitsergebnis, überprüft, vollständig abgeschlossen, Wirkung nachgewiesen (`paketStufe`, `paketStufen`). Eine gespeicherte Maßnahme allein bleibt „vorbereitet“.
- Agent 1.23.0 (**nicht bereitgestellt**): Befund „Planungslücke“ aus den bereits genehmigten Feldern der Zusammenfassung (Handlungsschwerpunkt Rang 1–2 ohne offene Aufgabe der passenden Kategorie). Lösungsweg nach Regeln, drei kostenlose Optionen, Übergabe an die App beim nächsten Öffnen; keine neuen Felder oder Berechtigungen.
- Korrektur: „Teilnahmebeitrag“ galt fälschlich als Marketingthema.
- Tests: `tests/pakete-qualitaet-268.spec.mjs` (Desktop, iPhone, iPad), `tests/agent-1230.spec.mjs`, `tests/zielbewertung-268.spec.mjs`; `tests/pakete-auto-267.spec.mjs` an die neue Regel angepasst, Wochengrenze mit eigenem Test. Bericht: `docs/AUFTRAG-268.md`.

## App 2.67.0 (Entwicklungszweig, nicht veröffentlicht) – Arbeitspakete ohne Außenwirkung selbst bearbeiten, Modellvergleich in Stufen

- Kategorie-Freigabe „Arbeitspakete ohne Außenwirkung übernehmen“ (`kat.pakete`, Freigabe des Gründers 31.12.2026): standardmäßig aus, nur durch den Gründer einschaltbar, höchstens 2 Pakete je Woche, höchstens 30 Tage, jederzeit widerrufbar. Die festen Grenzen gelten auch für eine per Synchronisierung veränderte Berechtigung.
- Bearbeitung vollständig (`paketeAuto`, `js/arbeit.js`): Rückgängig-Punkt, Maßnahme mit Frist und Erfolgskontrolle, Arbeitsergebnis (Analyse, Plan oder Briefing) dauerhaft an der Maßnahme (`task.paket`), Entscheidungsvorlage. Danach Prüfung am Datenstand. Protokoll je Schritt: übernommen, bearbeitet, fertig, wartet.
- Nie selbst: Außenwirkung, Finanzbezug (Ausgaben, Beiträge, Preise, Buchungen), offene Recherche, bereits unwirksame Maßnahme. Diese Pakete warten im Management-Lauf mit vorbereiteter Entscheidung (Grund, Optionen, Empfehlung). Not-Aus und Widerruf stoppen sofort. Die Wochengrenze wird vorab geprüft, ohne abgelehnten Versuch im Protokoll.
- `scripts/ki-vergleich.mjs`: Modellvergleich in Stufen mit Abbruchregeln (3–8 statt fest 9 Aufrufe), zugleich Funktionsprüfung des KI-Workers 1.7.0 (Denkaufwand angenommen, nicht unterstützt oder Fehler) – `docs/KI-MODELLWAHL.md` §7.
- Tests: `tests/pakete-auto-267.spec.mjs` (Desktop, iPhone, iPad), `tests/ki-vergleich-267.spec.mjs`; Liste der Kategorien in zwei bestehenden Tests um die neue Kategorie ergänzt. Bericht: `docs/AUFTRAG-267.md`.

## App 2.66.0 / KI-Worker 1.7.0 (Entwicklungszweig, nicht veröffentlicht) – Antwortformate normalisiert, leere Antworten ohne identische Wiederholung, Ursachen je Fehlversuch, eigene Ortsrecherche im Arbeitspaket

- `scripts/ki-antwort.mjs`: eindeutige Änderungsformate werden deterministisch gelesen – Unified Diff (auch im ```diff-Zaun), −/+-Zeilen ohne Trennzeile, −/+-Präfixe mit Trennzeile, einzelner Codezaun im Block, Markdown-Zierrat und Doppelpunkt an Markierungen, verschobene Einrückung. Danach laufen dieselben Herkunfts-, Eindeutigkeits-, Sperr- und Testprüfungen. Abgelehnt bleiben unter anderem: unmarkierte Zeilen zwischen Änderungen, nur ergänzte Zeilen, Umbenennen, Löschen, gesperrte Pfade und abgeschnittene Blöcke. Tests `ki-format-266` (26, inkl. Manipulationen).
- `scripts/ki-reparatur.mjs`: Eine leere Antwort bei ausgeschöpfter Ausgabegrenze (Denkphase, Blindtest fehler-15) wird nie unter gleichen Bedingungen wiederholt. Der nächste Versuch hat kürzeren Kontext, kein Muster, keine Erfahrung, kein Diagnosebuch, direkte Antwort und Denkaufwand „niedrig“. Nach zweimal leer wird abgebrochen (optionales Ersatzmodell, standardmäßig aus). Ein Fingerabdruck verhindert das erneute Senden einer identischen Anfrage. Tests `ki-leer-266`.
- KI-Worker 1.7.0 (`server/ki-core.mjs`, **nicht bereitgestellt**): `aufwand: "niedrig"` nur für gpt-oss-120b und nur auf Anfrage (`reasoning.effort: low`). Bei Eingabefehler wird ohne den Parameter wiederholt. Denk-Token stehen in `usage.denken`.
- Formatprobe: neue Aufgabe `umfang-1` (Kontextprobe, ca. 20.000 Zeichen erfundener Code) und Planeintrag `<modell>:niedrig`; Ausgabe- und Denk-Token, „leer“ in der Tabelle.
- `scripts/ki-erfahrung.mjs`: Ursache je Fehlversuch (Modell / Werkzeug / fachlich). Damals abgelehnte Antworten prüft das heutige Werkzeug nach. Verbesserungsaufträge entstehen nur bei Häufung, dedupliziert und ohne Wiederholungsschleife: Eine erledigte Maßnahme mit erneutem Auftreten wird als „ohne Wirkung“ gemeldet. Tests `ki-ursache-266`.
- Arbeitspaket und Chat „Meetup-Ort“: Bei eingeschalteter Internetrecherche, freigegebener Zusammenfassung und bestätigter Startregion übernimmt der Agent die Recherche selbst; der Kopierauftrag an Claude entfällt. Keine neue Berechtigung. Tests `paket-recherche-266`.
- `docs/KI-MODELLWAHL.md` §6 (Eignung je Aufgabenart, Vergleichsplan nach der Blindrunde). Bericht: `docs/AUFTRAG-266.md`.

## App 2.65.0 (Entwicklungszweig, nicht veröffentlicht) – Folgeänderungen ganzheitlich, keine Wiederholung erfolgloser Vorschläge, Festschreibung vorab geprüft, V1/V2, Vorbewertung der Erfolgskontrolle

- V1/V2 umgesetzt (Freigabe 30.12.): Die wöchentliche Wartung liest die Actions-Läufe statt alles selbst zu testen und springt bei Auffälligkeiten ein. `scripts/selbstdiagnose.mjs` erkennt fehlende, veraltete (30/54 h) und widersprüchliche Ergebnisse (Agent „ok“ ohne frischen Lauf, ohne Version) und den Wächter. Der Wächter prüft umgekehrt die Selbstdiagnose. Keine neuen Rechte. Dokumentiert mit Rückweg in `docs/CLAUDE-AUFGABEN-AENDERUNGEN.md`. Tests `selbstdiagnose-265`.
- `scripts/ki-folgen.mjs` ganzheitlich: Anwendung im Speicher, mehrzeilige Parameter und Aufrufe, Import/Export mit Alias und Namensraum, entfernte Exporte, globale Werte, Gültigkeitsbereiche. Messung (`scripts/ki-folgen-messung.mjs`): entfernte Exporte 25/25 statt 0/25, Parameter 23/23, 0 Fehlblockaden in 150 Commits. Tests `ki-folgen-265`.
- `scripts/ki-reparatur.mjs`: identische Wiederholung eines fachlich gescheiterten Vorschlags ohne Testlauf zurückgewiesen, Grund an die KI. Fehler aus 2.64 behoben: Nach einer Zurückweisung wegen Folgeänderungen bleibt der dritte Aufruf erlaubt. Tests `ki-wiederholung-265`.
- `scripts/ki-festschreibung.mjs`: Vorabprüfung im Pull Request (Vorgänger, Prüfsumme an Stand und HEAD, Übungen, Modellliste, KI-Worker-Version, Zeitgrenzen), Altersgrenze zur Laufzeit, Nachweis je Auftrag. Angriffsfälle in echtem git-Repository. Tests `ki-festschreibung-265`.
- Vorbewertung der Erfolgskontrolle (`measureVorbewertung`): wirksam, nicht wirksam oder unklar aus echten Messwerten mit Trendvergleich und Datenlage; festgehalten wird erst nach Bestätigung. Tests `vorbewertung-265`.
- Testversion: Studio-Demo zeigt am Monatsende den Monat der neuen Beiträge (vorher leerer Monat, Test `testversion` scheiterte am 31.12.). Regressionstest mit festem Datum.
- Bericht: `docs/AUFTRAG-265.md`.

## App 2.64.0 (Entwicklungszweig, nicht veröffentlicht) – entkoppelte Blindtests, Folgeänderungen, Recherche im Einsatz, gezielte Testauswahl

- Neu `scripts/ki-festschreibung.mjs` + Schritt `stand` im Korrekturablauf: Blindrunden laufen auf einem per Pull Request festgeschriebenen, auf `main` geprüften Stand (Übungen, Modell, Verfahren, Prüfsumme des Ablaufs, KI-Worker-Version, Ablauf). Prüfung mit dem Code von `main`; jede Abweichung beendet die Runde, nie Rückfall auf `main`. Keine neuen Rechte. Runde 2.61 unverändert, keine Festschreibung angelegt. Tests `ki-festschreibung-264`.
- Neu `scripts/ki-folgen.mjs`: Folgeänderungen über Dateigrenzen – entfernte/umbenannte Funktion mit verbliebenen Aufrufern blockiert, neue Pflichtparameter als Hinweis. Läuft vor dem Testlauf im Vorschlagsauftrag (Aufrufstellen geschwärzt in den nächsten KI-Kontext) und in der Selbstprüfung. 0 Fehlblockaden über 17 Übungen und 63 echte Commits. Tests `ki-folgen-264`.
- Recherche: Wirtschaftslage (eigene Datenrecherche, Eurostat/EZB) als gekennzeichneter Rahmen in Finanzen, Preis-/Kostenentscheidungen und Finanz-Arbeitspaketen; ohne Ergebnis kein Kopierauftrag an Claude. Herkunft „Eigene Datenrecherche“ statt „Recherche von Claude“; Ortshinweis nur bei Orten. Neue Funktionsprüfung Internetrecherche unter Mehr › Autonomie. Tests `recherche-nutzung-264`, Layoutprüfung.
- Neu `scripts/tests-fuer-aenderung.mjs`: gezielte Testauswahl als Zwischenprüfung (Kerndateien → vollständige Prüfung; `npm run test:local` bleibt Pflicht). Tests `tests-auswahl-264`.
- Bericht: `docs/AUFTRAG-264.md`.

## App 2.63.0 / Agent 1.22.0 (Entwicklungszweig, nicht veröffentlicht) – risikobasierte Ablösung, Recherchebedarf, sparsames Korrekturverfahren, gebündelter Instagram-Vergleich

- `js/abloesung.js` (v2): statt pauschal 4 Wochen Kriterien je Pflicht nach Risiko (Läufe, Fälle, Fehlerquote ohne Infrastruktur, Beobachtungstage, Nacharbeit, Verhalten bei fehlenden Daten, Sicherheit, Störungen). Fehlschläge der Überwachung zählen als Befund, wenn kurz davor ein echter Testfehler belegt ist. „Zur Freigabe“-Karte; nie automatisches Abschalten. `ciLage().erfolg[].laeufe` je Lauf. Tests `abloesung-263`, Layout.
- Agent 1.22.0 (`server/recherche-bedarf.mjs`): Recherchebedarf selbst erkennen (Meetup ohne Ort, Startregion, Wirtschaftslage für Finanzen); Suchbegriffe streng geprüft (nur öffentliche Orts-/Regionsnamen, keine Ziffern, Namen, Adressen oder internen Begriffe); Kennzeichnung Quelle · Sicherheit · Stand · Abruf. Nur Wikidata, Eurostat, EZB, OpenStreetMap; nur mit Schalter „Internetrecherche“. Tests `agent-recherche-263`. Wirksam erst nach freigegebener Bereitstellung.
- KI-Korrektur: Verfahren „sparsam“ (`eindeutigeAnalyse`) spart den Analyseaufruf nur bei eindeutiger Fundstelle; Messung über fehler-1..12: 1 von 12 Aufträgen – Standard bleibt „bloecke“. Tests `ki-sparsam-263`.
- Instagram: Blindvergleich gebündelt – alle offenen Proben auf einmal, neue Probe sobald alle bewertet sind (höchstens täglich), Abschluss nach 6 Urteilen.
- Bericht: `docs/AUFTRAG-263.md`.

## App 2.62.0 (Entwicklungszweig, nicht veröffentlicht) – Instagram-Selbstständigkeit, Ablösungsnachweis, Selbstprüfung der KI-Vorschläge

- `js/insta-ki.js`: Bedarf selbst erkennen (freie Planplätze der nächsten 10 Tage), eigene KI schreibt Entwürfe im Hintergrund (höchstens 1 Lauf je Tag, nur mit Markenprofil, abschaltbar, nie Veröffentlichung); feste Qualitätsbewertung (Fakten, Platzhalter, Stil, Wiederholung, Format, Nachbearbeitung); Vergleich je Herkunft (eigene KI/Regeln/Claude); Blindvergleich A/B mit Claude-Beiträgen (höchstens 1 Aufruf je 7 Tage, Urteil durch den Gründer). Tests `insta-ki-262`.
- Neu `js/abloesung.js`: Ablösungsnachweis der drei Claude-Aufgaben je Pflicht aus echten Belegen; „nachgewiesen“ erst nach 4 Wochen in Folge; nie automatisches Abschalten. Anzeige in „Mehr › Autonomie“. `ciLage().erfolg` je Workflow. Tests `abloesung-262`.
- Neu `scripts/ki-selbstpruefung.mjs`: Selbstprüfung jedes KI-Vorschlags vor dem Testlauf (Debug-Ausgaben, `.only`/`skip`, entfernte Prüfungen oder Tests, Auslassungen blockieren; TODO, Umfang, Dateien außerhalb der Diagnose als Hinweis) und Auswahl der betroffenen Tests (Aufrufer geänderter Funktionen, nie Abnahmetests). In `anwendenIn` eingebunden. Tests `ki-selbstpruefung-262`.
- `tests/live-release.spec.mjs`: der seit 2.61 beabsichtigte, nur lesende Abruf der Prüfläufe über `api.github.com` ist genau erlaubt (GET, drei Pfadmuster, Obergrenze); jede andere fremde Adresse bleibt ein Fehler.
- `server/agent-wrangler.toml`: `KI_TOKEN_ABLAUF` auf das neue Token (22.03.2027) berichtigt – wirksam erst mit einer freigegebenen Agent-Bereitstellung.
- Bericht und Plan bis 14.01.2027: `docs/AUFTRAG-262.md`.

## App 2.61.0 (veröffentlicht 30.12.2026, `07c27bd`) – Korrekturwerkzeuge, Diagnosebuch, Blindtestrunde, eigene KI im Studio

- KI-Korrektur (`scripts/ki-antwort.mjs`): Einrückung tolerant nur bei eindeutiger, gleichmäßig verschobener Fundstelle; wortgleiche Doppelblöcke zusammengefasst, widersprüchliche abgelehnt; Herkunftsprüfung auf Teilzeilen. Ausgabe des verborgenen Abnahmetests nur noch im Protokoll (nicht an die KI). Tests `ki-werkzeug-261` (auch manipulierte Eingaben).
- Neu `scripts/ki-testumfang.mjs`: Sichtbarkeitsprüfung neuer Tests vor dem Lauf (fehlende Namen/Helfer, App-Funktionen im Node-Teil) mit konkreter Rückmeldung; fehlerhafter eigener Test widerlegt die Diagnose nicht. 0 Fehlmeldungen über alle bestehenden Tests.
- Neu `scripts/ki-diagnosebuch.mjs`: Diagnosebuch je Lauf; Abweichung von nicht widerlegter Diagnose nur mit Beleg (`VERGLEICH:`), sonst abgelehnt („Diagnose ohne Beleg“).
- CI: `scripts/ci-systempakete.sh` – gescheiterter Paketversuch wird vollständig beendet (Prozessgruppe, apt/dpkg, Sperren, `dpkg --configure -a`), sonst kein zweiter Versuch. Tests `ci-261`.
- Blindtestrunde 2.61: fehler-13 bis fehler-17 und verbesserung-3 (zurückgehalten), Wiederholungsplan fehler-7/10/12 (`docs/BLINDTESTS-261.md`).
- Neu `js/insta-ki.js`: Instagram-Beiträge mit der eigenen KI schreiben (höchstens 2 Termine je Durchgang, nur Entwürfe, gleiche Faktenprüfung). Tests `insta-ki-261`.
- Fehlerkette: kein doppelter Auftrag, kein Auftrag ohne Kontingent; automatischer Start wartet bei unbekanntem Kontingent (`KI_KORREKTUR_AUTO` bleibt aus). Tests `ci-kette-261`.
- Bericht: `docs/AUFTRAG-261.md`.

## App 2.60.0 (Entwicklungszweig, nicht veröffentlicht) – Programmierfähigkeit, Fehlerkette, Instagram-Wochenarbeit, Messbericht

- KI-Korrektur: neue Verankerung (`scripts/ki-verankerung.mjs`) – Funktionsverzeichnis, ähnliche Funktionen/Dateien statt erfundener Namen, Ortung des Suchtexts, Prüfung der Testaufrufe; Befunde an den nächsten Versuch. Kontextauswahl: zitierte Texte im ganzen Code, passende Funktionsnamen (Abdeckung 7/12 → 11/12 Fehlerübungen).
- Neue Blindübungen fehler-9/10 (Übung), fehler-11/12 und verbesserung-2 (zurückgehalten); Übungen auch für nicht gesperrte `server/*.mjs`. Neue Abnahmetests `ci-einordnung-260`, `monat-ansicht-260`.
- Fehlerkette 1–9 (`ciVorpruefung`, `ciKette`): kein KI-Auftrag bei unzuverlässigen, behobenen, nicht reproduzierbaren, doppelten Fehlern, Infrastruktur, Sicherheitssperren und erfolglosen Wiederholungen; Wirkungsnachweis erst nach Zusammenführung und 5× grün. Selbstdiagnose nutzt die Vorprüfung. Tests `ci-kette-260`.
- Neu `js/insta-woche.js`: Instagram-Wochenarbeit der eigenen KI im Bereich Insta (Bewertung, Wiederholung, 7-Tage-Plan, Prioritäten, Ergebnisse nur mit Daten, Verbesserungen, Vergleich mit der Claude-Aufgabe, kopierbar). Tests `insta-woche-260`.
- Agent-Eingang: technische Meldungen und Hinweise mit wechselnden Zahlen werden zusammengefasst (Ursache der 87/55 Einzelvorgänge). Tests `agent-eingang-260`.
- Kopierbarer Messbericht (nur Zählerwerte). Tests `messbericht-260`.
- Feste Zielbewertung und Abhängigkeitsliste A–D: `docs/ZIELBEWERTUNG.md`. Bericht: `docs/AUFTRAG-260.md`.

## App 2.59.0 (Entwicklungszweig, nicht veröffentlicht) – Fehlerursachen, automatische Fehlerlage der Prüfläufe

- Tests: Ursache #666/#586 behoben – `reloadReady` wartet die erste Service-Worker-Installation ab (Neuladen währenddessen ließ WebKit in „installing“ hängen); echte Installationsfehler werden gemeldet. Keine Zeitgrenze erhöht.
- Tests: Ursache #663 behoben – Sync-Größentest stellt Geräte vor der Momentaufnahme ruhig und prüft zusätzlich, dass Gerät d nichts schreibt.
- Neu `js/ci.js`: Prüfläufe der letzten 7 Tage erkennen, einordnen (Produktion/Test/Infrastruktur/Werkzeug/Bereitstellung, unzuverlässig), zusammenfassen, priorisieren, Wirkung prüfen (bestätigt erst nach 5 grünen Folgeläufen), Übergabe-Beobachtung ohne Lösung. Anzeige in „Mehr › Diagnose“ und als Befund `sys-ci`; nur veröffentlichte App, öffentliche GitHub-Schnittstelle nur lesend (CSP `api.github.com`).
- Selbstdiagnose: 7-Tage-Verlauf mit Katalogeintrag `tests-verlauf`, Zusammenführung mit der Störung des letzten Laufs, `ciVerlauf` im JSON.
- Playwright-Reporter `github` (Fundstellen der fehlgeschlagenen Tests als öffentliche Anmerkungen).
- Kennzahlen: verständliche Bedeutung bei Geld-Abweichung im Parallelbetrieb (Live-Geld auf Testkonto).
- Abläufe: `actions/cache@v5` (Node 24).
- Tests: `ci-lage-259`, Erweiterungen `selbstdiagnose`, `layout`, `kpi-v2`, `verwaltung-live-adresse`. Bericht: `docs/AUFTRAG-259.md`.

## App 2.58.0 / Agent 1.21.0 (Entwicklungszweig, nicht bereitgestellt) – Eingang, wartende Arbeiten, Messung, Testregeln

- Agent: technische Meldungen mit wechselndem Schlüsselteil (App-Store-Tag/Version, Anbieter, Domain, Korrekturlauf, KI-Zugang) bilden „Familien“; neuester Stand bleibt, ältere werden mit Verweis ersetzt (nichts gelöscht). E-Mails, Belege, Entscheidungen, Aktionen und Claude-Ergebnisse nie. Ursache der 54 technischen Hinweise bei leerer Warteschlange.
- Agent: fortlaufende Wochenauswertung nach dem festen Messzeitraum (gleiche Zählregeln, höchstens 4 Wochen); fester Zeitraum unverändert. Supabase-Bezeichnung „Supabase-Funktion (nur Erreichbarkeit)“.
- App: Zusammensetzung und Gründe der wartenden Arbeiten (Belege = finanzielle Entscheidung, Beiträge = Veröffentlichung); Abgrenzung der Zählungen; fortlaufende Wochen; Eingang zeigt ersetzte Stände und Unterschied zur Warteschlange.
- App: Meetup-Befund „erledigt“ nur für dasselbe Meetup und mit Ergebnis im Titel (vorher erledigt mit Titel „… ohne Ort“).
- Eigene Codekorrektur: Testregeln aus dem Repository in jeder Anfrage (erlaubte Importe, vorhandene Hilfsfunktionen; js/ keine Module) – Ursache fehler-7. Keine Lösungshinweise (Test gegen Übungs-Patches).
- Tests: `agent-1210`, `ki-regeln-258`, `ui-258`, Layout erweitert. Bericht: `docs/AUFTRAG-258.md`.

## KI-Worker 1.6.0 (freigegeben 22.12.2026, Bereitstellung durch den Gründer) – Budget 7.200, ohne DeepSeek

- Gesamtbudget aller Pfade 8.000 → **7.200** Neuronen/Tag; Teilgrenzen unverändert (Agent 4.000, Codekorrektur 2.400 / 6 Aufrufe).
- `@cf/deepseek-ai/deepseek-v4.1-flash-1214` (nur mit bezahltem Zahlungsmittel nutzbar) aus Worker, Korrekturablauf und Formatprobe entfernt; Anfrage → 400 ohne KI-Aufruf.
- Tests: `tests/ki-160.spec.mjs`; Modellanzahl und DeepSeek-Fall in `ki-251` / `ki-antwort-249` bewusst angepasst.
- VL-Test-Ablauf (Vorlage `tools/vl-test/`): `upload-pages-artifact@v5`, `deploy-pages@v5` (Node 24). Im Test-Repository nur als Zweig vorbereitet.
- Doku: Einrichtung vom 22.12.2026 abgeschlossen; Claude-Abhängigkeiten aktualisiert; Korrektur der Budgetangabe „10.400“ (`docs/AUFTRAG-257.md`, Nachträge).

## Agent 1.20.0 (vorbereitet, nicht bereitgestellt) – Wochen-Vorbericht bei wesentlicher Änderung

App unverändert 2.57.0; KI-Worker siehe oben. Keine Kosten, kein KI-Aufruf, keine neuen Daten oder Berechtigungen. Bereitstellung nur nach Freigabe.

- Innerhalb der Kalenderwoche höchstens einmal je UTC-Tag neu, und nur bei inhaltlicher Änderung (Aussagen oder Tempo-Einschätzung); reine Zahlenänderungen werden wie bisher nur vermerkt (`neuereEingabe`).
- Kennzeichnung `aktualisiert`, `ersterstellt`; eigener Protokolleintrag.
- Tests: `tests/agent-vorbericht-1200.spec.mjs`; Wochen-Test in `tests/agent-252.spec.mjs` bewusst auf die neue Regel angepasst und verschärft.
- Nachtrag Kostenprüfung Workers AI und Veröffentlichungsprüfung 2.57.0: `docs/AUFTRAG-257.md`.

## 2.57.0 (vorbereitet) – gezielte Informationsbeschaffung der KI, zurückgehaltene Prüffälle, Werkzeugtoleranz, robustere CI

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen, kein neues Datenformat (`SCHEMA` bleibt 8).
**Agent unverändert 1.19.0, KI-Worker unverändert 1.5.0** – keine Bereitstellung nötig. `KI_KORREKTUR_AUTO` bleibt aus. Veröffentlichung nur nach Freigabe.
Analyse und Belege: `docs/AUFTRAG-257.md`.

- **Zurückgehaltene Prüffälle `fehler-7`, `fehler-8`:**
  - Neue Übungen, deren Abnahmetests mit dem Fehler nachweislich scheitern.
  - Vor jeder Änderung gemessen: Die 2.56-Kontextauswahl erfasst **0 von 2** Fehlerstellen. Die bisherige Auswahl verallgemeinert also nicht.
  - Die Auswahl wurde bewusst nicht an diese Fälle angepasst. Der Abdeckungstest bleibt auf die 7 eingestellten Übungen festgelegt; ein weiterer Test stellt sicher, dass jede Übung einer der beiden Gruppen angehört.
- **Verfahren `gezielt`** (`scripts/ki-analyse.mjs`, `scripts/ki-reparatur.mjs`, `scripts/ki-antwort.mjs`):
  - Ablauf in zwei Stufen:
    1. Die KI benennt mit Dateiübersicht und Grundauswahl Datei, Funktion und 1–4 Suchbegriffe, noch ohne Code.
    2. Das Werkzeug liefert die Stellen, danach folgt die Korrektur.
  - Gesucht wird nur wörtlich und nur in freigegebenem Programmcode. Die Treffer werden geschwärzt.
  - Es gilt dasselbe Zusatzbudget; die Gesamtgröße bleibt unverändert.
  - Der Zustand speichert nur Begriffe und Zeilenbereiche.
  - Kosten: ein KI-Aufruf mehr je Lauf.
  - Entwickelt und getestet, nicht nachgewiesen.
- **Werkzeugtoleranz bei verschobener Einrückung:**
  - Anlass: Echter Lauf 22.12.; ein inhaltlich exakter Block war 2 Leerzeichen zu tief eingerückt und wurde abgelehnt.
  - Neu: Ein solcher Block wird angenommen, wenn er eindeutig ist, mindestens 2 Zeilen hat, nur Leerzeichen verwendet und alle Zeilen gleich verschoben sind. Der Ersatz wird gleich verschoben.
  - Erfundener oder mehrdeutiger Code bleibt abgelehnt.
- **Entwicklungsauftrag trägt die ursprüngliche Fehlerkennung:**
  - Befund der Praxisprüfung: Ohne sie fand die Analyse die Meldestelle nicht.
  - Ältere Aufträge bleiben gültig. Die Auftragskennung bleibt für die Rückmeldung erhalten.
- **Entlastungsmessung:** In der App gibt es die zusätzlichen Kategorien „eigene KI (erfolgreich · fehlgeschlagen)“ und „Rückgriffe auf Claude“. Fehlende Werte erscheinen als „unbekannt“.
- **CI:**
  - Browser-Einrichtung mit Zeitgrenze je Versuch und zweitem Versuch über einen anderen Paketspiegel.
  - Eindeutige Einordnung „Infrastruktur – kein Programmfehler, Tests nicht gelaufen“ gegenüber Testfehlern.
  - Pflichtprüfungen unverändert.
- **Einrichtungsanleitung:** Kurzprüfung je Schritt und eine Liste der Grenzen, die nur der Programmcode durchsetzt.

## 2.56.0 (vorbereitet) – Entwicklungsaufträge aus der App, unabhängige Abnahmefälle, Ergebnisübernahme, Vergleich der Zweitbewertung, gebündelte Einrichtung

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen, kein neues Datenformat (`SCHEMA` bleibt 8).
**Agent 1.19.0 vorbereitet, nicht bereitgestellt.** KI-Worker unverändert 1.5.0. `KI_KORREKTUR_AUTO` bleibt aus. Veröffentlichung nur nach Freigabe.

- **Entwicklungsaufträge aus der App** (`js/fortschritt.js`, `scripts/ki-auftrag.mjs`; Einzelheiten `docs/SELBSTENTWICKLUNG.md` Abschnitt 13):
  - Jedes Verbesserungspotenzial liefert einen fertigen, geprüften Auftrag (JSON, ein Tippen kopiert ihn).
  - Der geschützte Ablauf nimmt ihn mit `quelle = auftrag` an. Format, Länge und Pfadsperren werden streng geprüft; Mischung mit Übungen ist ausgeschlossen.
  - Ergebnis: höchstens ein Entwurfs-PR, nie zusammengeführt.
- **Unabhängige Abnahmefälle** (optional, bis 12):
  - werden erst nach dem Vorschlag zu einem festen Test;
  - die KI sieht sie nie;
  - Code-Einschleusung ist per Test ausgeschlossen;
  - Vorab-Prüfung wie bei Übungen.
  - Ohne Fälle sagt der PR ausdrücklich „kein vollständiger Nachweis“.
- **Ergebnisübernahme:** Agent 1.19.0 meldet das Laufergebnis mit der Kennung als einen Hinweis. Die App ordnet es beim nächsten Öffnen dem Potenzial zu („getestet, Freigabe erforderlich“ mit PR-Link bzw. „ohne Lösung“ mit Grund). Kein doppelter Eintrag.
  - Behobener Fehler: Ein Satzzeichen am Linkende wurde mitgenommen.
- **Isolierter Vergleich der Zweitbewertung** (`modus = zweitvergleich`):
  - bewertet die Übungs-PRs #82, #83 und #84 mit bekannten Urteilen, ohne der KI die Urteile zu nennen;
  - höchstens einmal täglich, nur mit Kontingent-Reserve, ändert nichts.
  - Die Zweitbewertung bleibt beratend und ausgeschaltet.
- **Kontextauswahl der KI-Korrektur** (`scripts/ki-analyse.mjs`, Einzelheiten `docs/SELBSTENTWICKLUNG.md` 13.5):
  - Ursache der gescheiterten echten Läufe fehler-6 und verbesserung-1 (22.12.): die Fehler- bzw. Zielstelle stand nicht im Kontext.
  - Neu: Beschreibungsfenster (seltene Wörter, zitierte Meldungstexte zuerst) mit eigenem Zusatzbudget von 4.500 Zeichen; die bisherige Auswahl bleibt unverändert.
  - Messung über alle Übungen: 4 von 7 → **7 von 7** mit Fehler- bzw. Zielstelle im Kontext (`tests/ki-kontext-256.spec.mjs`). An denselben Übungen abgestimmt, Wirkung bei unbekannten Fehlern unbelegt.
  - Gesamtgrenze der Anfrage in zwei Tests ausdrücklich um das Zusatzbudget erhöht (bewusste, offen benannte Entscheidung).
- **App-Seite für den Gründer** (`js/ergebnisse.js`, `js/fortschritt.js`, `js/arbeit.js`; Einzelheiten `docs/GESCHAEFT-PLAN.md` 7, `docs/AGENT.md` 8i):
  - Verbleibende Schritte in sechs Gruppen; gebündelte Freigabe; 12 Testszenarien 156 → 97 gezählte Schritte (−38 %, synthetisch, keine gemessene Entlastung). Entscheidungen werden nie zusammengelegt.
  - Weitere fertige Ergebnisse (Entscheidungsvorlage, Erfolgskontrolle, Wissens-/Aufgabenorganisation, Rechercheauswertung), Marketingplan mit Beitragsentwürfen, Meetup mit Erinnerung und Rückblick.
  - Lernen aus Korrekturen an App-Vorlagen und vermeidbaren Eingriffen; Übungslösungen nie als Erfahrung.
  - Agent-Ergebnisse gekennzeichnet übernommen, ohne doppelte Anzeige.
  - Behobener Fehler: Rundung der Schwelle (881 statt 880).
- **Gebündelte Einrichtung** `docs/EINRICHTUNG-GEBUENDELT.md`: sieben Schritte des Gründers auf einer Seite, mit tatsächlich durchgesetzten Grenzen und Rückweg. Claude legt nichts davon an.
- **Messung:** Vorlage der Abschlussauswertung (`docs/AUTONOMIE-MESSUNG.md` Abschnitt 8) nur mit tatsächlich vorhandenen Zählern; fehlende Daten = „unbekannt“; Auswertung erst nach 23.12.2026 23:31 UTC.
- **Unabhängigkeit von Claude** in fünf Klassen (`docs/UNABHAENGIGKEIT.md` 4e).
- **Tests:**
  - `tests/ki-auftrag-256.spec.mjs` (u. a. echter Playwright-Lauf des erzeugten Abnahmetests in einem temporären Arbeitsbaum) und `tests/vp-auftrag-256.spec.mjs`;
  - Layout-Prüfung des neuen Blocks;
  - `tests/helpers.mjs` nutzt den Port aus `PW_PORT`.

## 2.55.0 (21.12.2026, vorbereitet) – Verbesserungsübungen mit vorab festgelegten Abnahmekriterien, beratende Zweitbewertung, fertige Arbeitsergebnisse, Stufen der Verbesserungspotenziale, zwei Messsichten, Unabhängigkeit von Claude

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen, kein neues Datenformat (`SCHEMA` bleibt 8).
**Agent 1.18.0 vorbereitet, nicht bereitgestellt** (live bleibt 1.17.0 bis zur Freigabe); KI-Worker unverändert 1.5.0. `KI_KORREKTUR_AUTO` bleibt aus. Veröffentlichung nur nach Freigabe.

- **Von der Fehlerbehebung zur kleinen funktionalen Verbesserung** (`verbesserung-N`, Einzelheiten `docs/SELBSTENTWICKLUNG.md` Abschnitt 12):
  - Anforderung, Nutzen und Abnahmekriterien stehen vor der Entwicklung fest.
  - Der Abnahmetest ist verborgen (`scripts/ki-uebung/verbesserung-N.abnahme.spec.mjs`) und für die KI gesperrt; er wird nur zur Testzeit aus HEAD eingesetzt (`tests/ki-abnahme-*` ebenfalls gesperrt).
  - Vorab-Prüfung: Der Abnahmetest muss ohne Änderung fachlich scheitern, sonst ist die Übung ungültig.
  - Erste Übung `verbesserung-1` (verständlichere CSV-Meldung bei fehlenden Spalten).
  - Nachweis ohne KI über den echten Prüfpfad:
    - unveränderter Stand: scheitert fachlich;
    - Vergleichslösung (nur im Arbeitsordner, nie eingecheckt): alle 12 Schritte grün;
    - unvollständige Lösung: von drei Schritten abgelehnt;
    - bereits erfüllte Anforderung: abgelehnt.
  - Ein echter KI-Lauf ist erst nach dem Merge möglich (Ablauf läuft aus `main`).
- **Zweitbewertung** (`scripts/ki-zweitbewertung.mjs`) – entwickelt und getestet, **nicht aktiviert**:
  - rein beratend; überschreibt nie eine gescheiterte verbindliche Prüfung (Test und Mutationsprobe);
  - streng gelesen (Unlesbares gilt nie als „passt“), geschwärzt;
  - nur mit Reserve im kostenlosen Kontingent;
  - Nutzen unbelegt.
- **Verbesserungspotenziale mit Bearbeitungsstand** (`js/fortschritt.js`):
  - zehn Stufen von „erkannt“ bis „zurückgestellt“; gleiche Ursache bleibt derselbe Eintrag;
  - vorbereiteter Entwicklungsauftrag mit vorab festgelegten Abnahmekriterien, nur für reinen App-Code;
  - Sicherheits-, Berechtigungs-, Kosten-, Verschlüsselungs- und Not-Aus-Themen sind nie „selbstständig lösbar“;
  - nichts startet von selbst.
- **Fertige Arbeitsergebnisse aus vorhandenen Daten** (`js/ergebnisse.js`, neu):
  - Marketingplan-Entwurf (zwei Wochen, nur vorhandene Kanäle);
  - Meetup-Vorbereitung mit markierten Lücken;
  - Zielgruppen-/Standortanalyse;
  - Datenqualitätsbericht (ändert nichts).
  - Rückfragen sind gebündelt, Entscheidungen getrennt, verbleibende Schritte für dich werden gezählt.
- **Lernen:** Erfahrungen werden über das Thema auf ähnliche neue Aufgaben übertragen (mit Quelle). Getrennt ausgewiesen: regelbasiert, gespeichertes Erfahrungswissen, Modelltraining „nicht vorhanden“.
- **7-Tage-Messung** (nie zurückgesetzt): zwei Sichten – 7 Kalendertage 16.–22.12. und 7 × 24 h ab dem ersten Lauf (16.12. 23:31 bis 23.12. 23:31 UTC, maßgeblich); fehlende Werte „unbekannt“.
- **Unabhängigkeit von Claude:** Übersicht für 12 Bereiche (Mehr › Autonomie › Fähigkeiten), nur mit Belegen aus Aktionsprotokoll, Messung und gemeinsamem Wissen.
- **Agent 1.18.0 (vorbereitet):** Arbeitsgerüste (Meetup-Zeitplan rückwärts, Beitragsraster, Prüftermine), Stand eigener Verbesserungspotenziale über die Wochen, exakter Messbeginn `beginnAt`. Kein D1-Schemawechsel.
- **Anleitungen:** Agent-Token erneut gegen die Cloudflare-Dokumentation geprüft, mit Kurz-Prüfliste (`docs/AGENT-BEREITSTELLUNG.md`); Kurzanleitung zur Pages-Umstellung von VL Test (`docs/VL-TEST-OHNE-CLAUDE.md`, nicht umgestellt).
- **Szenarien** (`tests/szenarien-255.spec.mjs`, `tests/selbst-255.spec.mjs`, `tests/agent-255.spec.mjs`, `tests/ki-verbesserung-255.spec.mjs`, gekennzeichnet TESTSZENARIO).

## 2.54.0 (21.12.2026, veröffentlicht 21.12.2026) – Qualitätssicherung KI-erzeugter Tests, Erfahrungswissen, Rückgabewerte in Abläufen, Übung fehler-6

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen, kein neues Datenformat (`SCHEMA` bleibt 8).
**Agent 1.17.0 vorbereitet, nicht bereitgestellt** (live bleibt 1.16.0 bis zur Freigabe); KI-Worker unverändert 1.5.0. `KI_KORREKTUR_AUTO` bleibt aus. Veröffentlichung nur nach Freigabe.

- **Anlass Übungs-PR #82 (Teilerfolg, nie zusammenführen):** Codekorrektur fachlich richtig, eigener Regressionstest defekt (las ein nicht vorhandenes Feld → TypeError mit und ohne Korrektur). Der Gegentest von 2.52 zählte jedes Scheitern als Nachweis.
- **Prüfung KI-erzeugter Tests** (`scripts/ki-testpruefung.mjs`, neu):
  - statisch vor jeder Ausführung: Dateiname (nur ASCII), Importe nur aus vorhandenen Dateien und vorhandenen Exporten, Testtitel, `expect` je Test, keine Titel-Doppelung, nur vorhandene App-Aktionen;
  - Gegentest zählt nur, wenn der neue Test ohne Korrektur **aus fachlichem Grund** scheitert (Erwartung nicht erfüllt). Syntaxfehler, fehlende Datei, falscher Import, TypeError, Zeitüberschreitung oder nicht gefundener Test gelten nie als Nachweis;
  - neuer Schritt „Neue Regressionstests bestehen mit Korrektur“; bei Codeänderungen sind Testprüfung, Gegentest und dieser Schritt Pflicht (vertrauenswürdige Auswertung) – sonst kein Entwurfs-PR;
  - nachvollziehbare Diagnose je Fehlerart mit allgemeinem Hinweis für die eine erlaubte Überarbeitung;
  - Laufbericht nennt die Titel fehlgeschlagener Tests (vorher nur Dateien); Steuerzeichen der Testausgabe werden entfernt.
- **Erfahrungswissen** (`scripts/ki-erfahrung.json`, `scripts/ki-erfahrung.mjs`): allgemeine, mit Laufnummern belegte Regeln (Antwortformat, Dateinamen, Tests, Grenzfälle) – automatisch geprüft: keine Codeausschnitte, keine Merkmale der Übungslösungen; ungültiges Wissen wird nie verwendet. Kein Modelltraining.
- **Rückgabewerte in Abläufen:** Schritte mit `| tee`/`| tail` ohne `pipefail` meldeten Erfolg trotz Fehler. Behoben in `ki-korrektur.yml` (Isolationsprüfung – echter Mangel), `dns-stand.yml`, `tests.yml` (Leistung); neue Prüfregel `tests/ci-254.spec.mjs` erkennt solche Schritte.
- **Übung fehler-6:** der echte, behobene Chatfehler „diese Woche fällig“ als isolierte Übung (nur Symptom, Korrekturkommentar entfernt); Abnahmetest scheitert nachweislich mit dem Fehler aus fachlichem Grund.
- **KI-Läufe 21.12.2026 (gpt-oss-120b, kostenloses Kontingent):** fehler-1 → Entwurfs-PR #83, fehler-3 → Entwurfs-PR #84 (beide bestehen auch die 2.54-Prüfungen), fehler-2 → richtig abgelehnt (bestehende Tests rot). Übungs-PRs #82–#84 werden nie zusammengeführt. **Volle CI auf dem Zweig von PR #83 rot (1 von 3.356):** Ursache ein Selbsttest des Übungsablaufs (`tests/ki-ablauf.spec.mjs`), der voraussetzte, dass HEAD den main-Stand von `js/finance.js` enthält – auf einem KI-Zweig steht dort schon die (anders formulierte) KI-Korrektur, der Übungs-Patch passt nicht. Kein Fehler der KI-Korrektur, sondern ein Test, der aus dem falschen Grund fehlschlug. Behoben: Rückgriff auf den Stand am Abzweigpunkt von main (Merge-Basis); passt der Patch auch dort nicht, bleibt der Test rot. Nachgewiesen auf dem echten Zweig: alter Test rot mit genau dieser Meldung, neuer grün. PR #84 (volle CI) grün.
- **Verbesserungspotenziale** (`js/fortschritt.js`): erkennt Reparaturen ohne Wirkung, wochenlang unbearbeitete oder wiederholt unwirksame Maßnahmen, mehrfach gescheiterte Aktionen, mangels Freigabe zurückgehaltene Arbeit, wiederholt gleiche Gründer-Eingriffe, blockierte Recherchen, Claude-Rückgriffe und KI-Fehlerquote, KI-Tagesgrenze, Doppelungen – je Ursache einmal, gereiht nach Nutzen, Dringlichkeit, Aufwand, Risiko, Umsetzbarkeit; mit Verweis auf den zuständigen Kreislauf. Nur Erkennung und Rangfolge, keine eigenmächtige Änderung.
- **Gedächtnis-Doppelungen** (`g-dup`): vollständig vorbereitete Zusammenführung, Übernahme nur mit einem Tippen des Gründers (Rückgängig-Punkt); Widersprüche werden nie zusammengeführt. Doppelte Aufgaben und Entscheidungsvorlagen werden nur erkannt.
- **Lernbuch:** Maßnahmen nach wirksam / unwirksam / unklar / fällig / ohne Daten / laufend / abgelehnt / korrigiert – **fehlende Ergebnisdaten gelten nie als unwirksam**; Ablehnungen und Korrekturen des Gründers ändern die nächste Empfehlung; jedes Paket erklärt, warum ein Ansatz wiederverwendet oder gewechselt wird. Behoben: Merker „Wochen ohne Fortschritt“ wurden seit 2.53 als „mehrfach zurückgestellt“ gezählt.
- **Bearbeitungsstand:** echter Abschluss (abgeschlossen / wieder offen / unbestätigt verschwunden), Doppelungen von Aufgaben, Entscheidungsvorlagen und Maßnahmen je Kennzahl; Vorbericht ohne neue Information wird so benannt.
- **Agent 1.17.0 (Geräte aus):** Vorbericht enthält eigene technische Verbesserungspotenziale (nur aus eigenen Zählern) und die festen Grenzen der Verschlüsselung (was der Agent nicht kann); feste Auswertung des Messzeitraums (Beginn + 7 Tage, Beginn wird nie verändert; Tage ohne Aufzeichnung „unbekannt, nicht 0“; Routine und Simulation getrennt).
- **Entlastung:** Zeiten ausdrücklich als geschätzt gekennzeichnet (nicht gemessen); vorgeschlagen und vorbereitet sind getrennte Sichten, keine Summe.
- **Szenarien** (`tests/selbst-254.spec.mjs`, `tests/agent-254.spec.mjs`, gekennzeichnet TESTSZENARIO): gescheiterte Reparaturen, unwirksames Marketing, fehlende Ergebnisdaten, Korrekturen und Ablehnungen, mehrere und wiederkehrende Probleme, abgeschlossene Probleme, stagnierende Follower, Meetup ohne Anmeldungen; frühere Forms-Anmeldungen nie als Registrierungen.
- **Anleitungen:** Erneuerung des KI-Tokens vor dem 10.01.2027 (`docs/AGENT-BEREITSTELLUNG.md`); VL-Test-Ablauf im Testrepository eingerichtet, Prüflauf grün (`docs/VL-TEST-OHNE-CLAUDE.md`).

## 2.53.0 (18.12.2026, vorbereitet) – Bearbeitungsstand je Problem, Agent-Vorbericht in der App, fachliche Ergebnisprüfung der KI-Korrektur, Szenarien, Modellwahl

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen, kein neues Datenformat (`SCHEMA` bleibt 8).
Keine Änderung an den Workern (Agent bleibt 1.16.0, KI-Worker 1.5.0). `KI_KORREKTUR_AUTO` bleibt aus. Veröffentlichung nur nach Freigabe.

- **Bearbeitungsstand je Problem** (`js/fortschritt.js`, neu): Stufe (neu, in Bearbeitung, wartet auf dich, Prüfung fällig, wiederkehrend, erledigt), was erledigt ist, was fehlt, wer handelt, was unwirksam war, nächste Prüfung – im Arbeitspaket sichtbar.
  - Wiederkehrende Probleme: Nach 2 Wochen ohne Umsetzung keine identische Empfehlung mehr, sondern die nächste Option oder die Frage nach dem Hindernis. Gespeichert wird nur ein kleiner Merker im bestehenden, verschlüsselten Feld.
- **Wochen-Vorbericht des Agenten in der App:** Karte auf der Startseite beim Öffnen (solange ungelesen, höchstens 8 Tage alt), Fenster mit jedem Punkt im Abgleich mit dem heutigen Stand (offen, schon im Arbeitspaket, inzwischen erledigt, besser/schlechter). Kein neuer Menüpunkt, keine Doppelung mit Paketen; Wächter-Hinweise werden dem passenden Paket zugeordnet. Der Agent sieht weiterhin nur die freigegebene Zusammenfassung; Titel ergänzt nur die App auf dem Gerät.
- **Entlastung:** Vorbericht zählt einmal als „vorbereitet“, nie als „erledigt“.
- **KI-Korrektur – fachliche Ergebnisprüfung** (`scripts/ki-korrektur.mjs`, `scripts/ki-reparatur.mjs`): Jede Übung hat einen Abnahmetest, der im vertrauenswürdigen Schritt geladen und in der unveränderten Fassung aus dem Repository ausgeführt wird. Ohne bestandene Abnahme kein Erfolg; Regressionstests laufen immer mit der Korrektur. Gegentests (`tests/ki-abnahme-253.spec.mjs`): falsche Korrekturen, geschwächte Tests und manipulierte Arbeitskopien werden abgelehnt, die richtige Korrektur angenommen.
- **Modellwahl** (`docs/KI-MODELLWAHL.md`): Korrekturläufe bevorzugen gpt-oss-120b (auch geplante Läufe); Festlegung je Aufgabenart mit gemessenen Daten und Kennzeichnung unzureichender Daten.
- **Szenarien** (`tests/szenarien-253.spec.mjs`, 9 Fälle): Der Chat prüft die Annahme einer Frage („warum sinkt …?“) gegen die Daten; kein Trend aus kleinen Schwankungen; sinkende Gesamtzahlen werden als Widerspruch gemeldet; fehlende Werte sind keine 0; Registrierungen der neuen App sind getrennt von Meetup- und früheren Forms-Anmeldungen (werden nie als Registrierungen gezählt); „Mögliche Ursachen: undefined“ behoben.
- **Claude-Korrektur Chat:** „Was ist diese Woche fällig?“ nennt wieder die Aufgaben dieser (bzw. nächster) Woche – vorher immer leer (Datumsvergleich ergab NaN). Die KI-Korrekturversuche vom 19.12.2026 waren gescheitert.
- **Gedächtnis:** Einträge, deren angekündigte Termine mehr als 7 Tage vorbei sind, gelten als „vielleicht veraltet“ (nur Hinweis in der bestehenden Pflegekarte und für die KI, keine Änderung).
- **Agent-Bereitstellung ohne Claude:** Ein Token nur für den einzelnen Worker `vivalink-agent` ist möglich und angeleitet (`docs/AGENT-BEREITSTELLUNG.md`); nichts angelegt, nichts aktiviert.
- **VL Test ohne Claude:** sicheres Abgleichskript `scripts/vl-test-sync.mjs` (kein pauschales Löschen, Zielprüfung, Symbole geschützt) und Anleitung `docs/VL-TEST-OHNE-CLAUDE.md`; Workflow-Vorlage inaktiv.
- **Tests:** Layoutprüfung für den Vorbericht; Testserver-Port über `PW_PORT` wählbar.

## 2.52.0 (18.12.2026) – Kennzahlen richtig bewerten, Ursachen mit Belegarten, fertige Arbeitsergebnisse, Entlastung nach Kategorien, Agent 1.16.0 (vorbereitet)

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen, kein neues Datenformat (`SCHEMA` bleibt 8).
`KI_KORREKTUR_AUTO` bleibt aus. Veröffentlichung, Agent-Bereitstellung und Aktivierung des neuen Bereitstellungsablaufs nur nach Freigabe.

- **Kennzahlbewertung** (`js/analyse.js`, neu): Ist, Ziel, Abweichung, Serie, 7/30 Tage, Steigung, 14-Tage-Fortschreibung (keine Vorhersage), Datenqualität, Dringlichkeit 0–5.
  - Fehlender Wert oder fehlendes Ziel zählt nie als 0 und nie als Rückgang („unbekannt“).
  - Das Lagebild meldet nicht mehr „in Ordnung“, wenn eine Kennzahl weit unter dem Ziel liegt und sinkt.
- **Zusammenhänge und Ursachen:** Wochenänderungen vorgelagerter Kennzahlen (Pearson, mindestens 5 gemeinsame Wochen), immer als „statistischer Zusammenhang, kein Ursachenbeweis“.
  - Sieben Erklärungen (Reichweite, Marketingpause, Meetup-Angebot, Anmeldeweg, Saison, Ziel zu hoch, Messung) mit Dafür, Dagegen, Fehlt und Urteil.
  - Kennzeichnung Fakt / Schlussfolgerung / Annahme / Prognose; keine allgemeinen Instagram-Maßnahmen mehr.
- **PRUEFUNG-2.51 behoben:**
  - doppelte Pakete je Kennzahl zusammengeführt (ohne Informationsverlust)
  - „seit N Messungen“ aus den echten Werten
  - Recherche je Art nur einmal
  - „fehlend“ im Wochenbericht ohne Dubletten
  - nahe Entscheidungsfristen vorn (Begründung „Warum diese Rangfolge“)
  - vorhandene Ort-Aufgabe wird verknüpft statt neu vorgeschlagen
  - Vorabprüfung vor dem Meetup, getrennt von der Wirkungsprüfung danach
- **Fertige Arbeitsergebnisse je Paket** (Analyse mit Maßnahmenplan, Entscheidungsvorlage, Ort-Briefing, Plan) zum Kopieren; die App erfindet keine Zahlen.
- **Entlastung (7 Tage)** getrennt nach erkannt, vorgeschlagen, vorbereitet, erledigt, technische Routine, Tests, Eingriffe und nachgewiesene Wirkung; Zeitersparnis nur aus „erledigt“, keine Doppelzählung.
- **Chat:** „Warum …?“ zu Kennzahlen beantwortet Ursachen, Prognose, Zusammenhänge und fehlende Angaben.
- **Agent 1.16.0** (vorbereitet, nicht bereitgestellt): Vorbericht, Fristenwächter, Maßnahmen-Rückblick, Meetup-Vorlauf, Marketing-Lücke, veraltete Kennzahlen.
- **Geschützter Bereitstellungsablauf für den Agenten** (`.github/workflows/agent-bereitstellung.yml`), vorbereitet und nicht aktiviert:
  - Environment und Secret legt nur der Gründer an
  - Ablauf: Probe, Token-Prüfung, Hochladen, Aktivieren, Gesundheitsprüfung, automatische Rückkehr
- **Testkorrektur:** `tests/ki-ablauf.spec.mjs` funktioniert auch mit einer vom Original abweichenden, gleichwertigen KI-Korrektur.
  - Das war der Grund, warum der richtige Vorschlag am 18.12.2026 abgelehnt wurde.

## 2.51.0 (17.12.2026) – KI-Worker 1.5.0 (vorbereitet): Kontingent richtig zählen, alternative Korrekturverfahren, neutrale Formatprobe, Pakete mit Kreislauf und Lernen

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen, kein neues Datenformat (`SCHEMA` bleibt 8).
`KI_KORREKTUR_AUTO` bleibt aus; Übungs- und KI-Pull-Requests werden nie zusammengeführt. Veröffentlichung nur nach Freigabe.

- **Tagesgrenze der Korrekturläufe zählt nur echte Korrekturläufe** (`scripts/ki-korrektur-ablauf.mjs`):
  - Ursache der Sperre „4/3“ vom 17.12.2026: Gezählt wurde jeder Lauf außer Pull-Request-Läufen.
    Das schloss den täglich übersprungenen Zeitplanlauf und manuelle Sicherheitsprüfungen ein.
  - Der Laufname trägt jetzt die Art (`run-name`). Die Zählung unterscheidet korrektur, formatprobe, probe, sicherheitspruefung, übersprungen, pull_request und unbekannt.
  - Unbekannte (ältere) Läufe zählen weiter mit: im Zweifel strenger.
  - Die Grenze von 3 Korrekturläufen bleibt. Formatproben haben eine eigene Grenze von 2 je Tag.
  - Die KI-Grenzen des KI-Workers (6 Aufrufe, 2.400 Neurons) gelten unverändert.
  - Die Statistik der Läufe nach Art steht in jeder Lauf-Zusammenfassung.
- **KI-Worker 1.5.0 (vorbereitet):** `/v1/ki/status` nennt die echten Codeaufrufe und Neurons des Tages, nur als Zähler.
  So lassen sich technische Prüfungen ohne KI und echte KI-Nutzung trennen.
- **Alternative Korrekturverfahren** (Eingabe `verfahren`; alle mit derselben strengen Prüfung):
  - `funktion`: ganze Funktion ersetzen, ohne Suchtext und ohne Trennzeile.
  - `zeilen`: Einzelzeilen mit ALT/NEU über nummerierte Ausschnitte.
  - `zweistufig`: erst eine Analyse ohne Code (Datei, Funktion, Ursache), dann die Korrektur der genannten Funktion.
    Der Funktionstext kommt aus der Datei, nicht vom Modell.
  - `bloecke` bleibt der Standard.
- **Herkunftsprüfung:** Jede hinzugefügte Codezeile muss wörtlich in der Modellantwort stehen.
  Das Werkzeug darf Form anpassen (Einrückung, Zeilennummer bei eindeutigem Treffer), aber nie eigenen Inhalt ergänzen.
  Verstöße werden als „sicherheit“ abgelehnt.
- **Neutrale Formatprobe** (`modus=formatprobe`, `scripts/ki-formatprobe.mjs`):
  - Drei erfundene Aufgaben ohne Programmbezug: `form-1` (nur Format), `logik-1`, `logik-2`.
  - Bis zu 3 Kombinationen aus Modell und Verfahren je Lauf.
  - Bewertung ohne Ausführung des erzeugten Codes: Format, `node --check`, Inhalt gegen hinterlegte Lösungen.
    „unklar“ statt Raten.
  - Ergebnis als Tabelle mit Dauer, Neurons und Abbruchgrund.
- **Arbeitspakete auf echten Nutzen geprüft** (`js/arbeit.js`):
  - Wochenbericht mit „Einordnung“ statt nur Zählern:
    - Schwerpunkt der Probleme
    - Tempo gegenüber fälligen Aufgaben (als Einschätzung)
    - unwirksame Maßnahmen
    - Reife der Pakete
  - Je Paket:
    - Vollständigkeit (bereit/fehlt)
    - Führungskreislauf Lage → Problem → Ursache → Wissen → Recherche → Lösung → Ausführung → Prüfung → Lernen, mit nächster Stufe
    - wer handelt: selbstständig, bestehende Kategorie-Freigabe, vorbereitet, Gründer oder technisch blockiert (nur Anzeige, keine Berechtigung)
  - Gelernt: Eine Maßnahme, die du als „nicht wirksam“ bewertet hast, wird nicht erneut empfohlen.
    Die Übernahme startet die gewählte Option.
  - Wirkung mit Belegen je Maßnahme: Kennzahl vorher → nachher, Veränderung, deine Bewertung.
  - „KI-Einschätzung im Chat“: nur auf Tippen und nur mit KI-Freigabe.
    Das Modell holt Daten nur über die Werkzeuge, die die Freigaben prüfen. Schlussfolgerungen werden als „KI-Einschätzung“ gekennzeichnet.
- **Tests:** `ki-251` (Verfahren, Herkunft, zweistufig, Formatprobe, KI-Status), `arbeit-251` (Einordnung, Pakete, Lernen, Belege, KI-Einschätzung).
  Dazu Tagesgrenze und Ablaufstruktur in `ki-ablauf`, die Formatprobe mit denselben Sicherheitsregeln wie die Vorschlagsaufträge.

## 2.50.0 (17.12.2026) – Agent 1.15.0 (vorbereitet): Wochenbericht mit acht Punkten, Arbeitspakete mit einer Bestätigung, Recherche-Lücken nachholen

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen, kein neues Datenformat (`SCHEMA` bleibt 8).
Veröffentlichung und Agent-Bereitstellung nur nach Freigabe.

- **Wochenbericht (P1):** Vorn acht feste Punkte aus vorhandenen Daten:
  1. aktuelle Lage
  2. konkrete Probleme
  3. Fortschritte
  4. Risiken
  5. notwendige Entscheidungen
  6. selbstständig erledigte Arbeit (aus dem Aktionsprotokoll, ohne Routine)
  7. sinnvolle nächste Schritte
  8. fehlende Informationen

  Die bisherigen Abschnitte folgen unverändert. Keine KI, keine Ursachenbehauptung, „fehlt“ statt Schätzung.
- **Arbeitspakete (P2, `js/arbeit.js`):** je Befund ein fertiges Paket mit:
  - Ursache (als Annahme gekennzeichnet)
  - vorhandenen Informationen
  - Recherchebedarf
  - 2–3 Optionen (Priorität, Aufwand, Risiko)
  - begründeter Empfehlung
  - Entwürfen, Umsetzungsschritten und Prüfkriterium (Kennzahl und Datum)

  „Paket übernehmen“ ist **eine** Bestätigung mit Rückgängig-Punkt (Handlung `paket.uebernehmen`, Stufe 2).
  Sie bündelt nur, was du einzeln auch auslösen dürftest: Maßnahme mit Erfolgskontrolle, ggf. Instagram-Entwurf und Entscheidungsvorlage.
  Es gibt keine Kategorie-Freigabe dafür, also nie automatisch. Nichts wird veröffentlicht, gesendet oder bezahlt.
  Dublettenschutz: Ein Paket entsteht nicht neu, wenn schon eine Aufgabe oder Maßnahme dazu existiert.
- **Recherchebedarf (P3):**
  - Je Paket wird zuerst vorhandenes gemeinsames Wissen genutzt, dann ein laufender Auftrag.
  - Erst danach heißt es „Recherche nötig“, mit Auftragstext zum Kopieren.
  - Angaben, die nur du kennst (z. B. Anmeldezahl), lösen keine Recherche aus.
- **Marketing-Woche (P4):** Stand der nächsten 7 Tage (geplant, freigegeben, Entwürfe, Ziel je Woche) und konkrete Schritte.
- **Entscheidungsvorlagen vor Fristen (P5):** Für eine Entscheidungsaufgabe mit Frist in ≤ 7 Tagen ohne Vorlage gibt es ein Paket.
  Die Vorlage hat Kriterien; die Optionen trägst du ein, die AI erfindet keine.
- **Wirkung (P6):** Maßnahmen der letzten 30 Tage, also wirksam, unklar, nicht wirksam, offen und fällig.
  Dazu übernommene Pakete als Messgröße für P7.
- **Agent 1.15.0 – Recherche bei vorübergehendem Quellenausfall:**
  - Fällt z. B. OpenStreetMap aus („at capacity“), wird das Ergebnis der übrigen Quellen als **unvollständig** gekennzeichnet, nicht stillschweigend gekürzt.
  - Die fehlende Quelle wird nach 6 Std. nachgeholt, höchstens 3 Versuche und 1 je Lauf.
  - Die übrigen Quellen kommen dabei aus dem Zwischenspeicher, ohne neuen KI-Aufruf und nur bei eingeschalteter Recherche.
  - Danach steht ehrlich „ohne OpenStreetMap“ da.
  - Die App zeigt „Eigene Datenrecherche“ bzw. „Recherche von Claude“ und den Hinweis „unvollständig“.
- **Korrekturablauf (allgemeine Infrastruktur, keine Lösungshinweise):** Nach dem Übungslauf mit dreimal „Block ohne Trennzeile“ gibt es drei Änderungen:
  - Formbeispiel mit erfundener Datei.
  - Trennzeile mit 5–12 „=“ wird toleriert und vermerkt.
  - Formerinnerung bei der Überarbeitung nach Formfehlern.

  Die Diagnose steht zusätzlich im Laufprotokoll; ein Auszug nur bei Übungen, geschwärzt.

## 2.49.0 (17.12.2026) – Agent 1.14.0, KI-Worker 1.4.0 (beide vorbereitet): verlässlichere Selbstentwicklung, robuste Recherche, schnellere Prüfungen

Keine neuen Kosten, keine neuen Datenempfänger, keine neuen Berechtigungen. Bereitstellung nur nach Freigabe.

- **Korrekturablauf – Antwortformat:**
  - Code nicht mehr als JSON-Zeichenkette, sondern in klar begrenzten Ersetzungsblöcken mit Pflicht-Schlusszeile.
  - Den Diff bildet das Werkzeug aus den echten Dateien; danach prüft der unveränderte strenge Diff-Leser.
  - Formfehler werden toleriert und vermerkt, ohne den Inhalt zu ändern.
  - Mehrdeutiges und Abgeschnittenes wird abgelehnt.
- **Fehlerklassen** (Modell, abgeschnitten, Format, Kontext, Sicherheit, fachlich, Kontingent) mit gezielter Überarbeitung.
  Höchstens 2 fachliche Versuche plus 1 reiner Formatversuch; die Tagesgrenzen sind unverändert.
- **Gegentest:** Ein neuer Regressionstest muss ohne die Korrektur scheitern.
- **Diagnose** je KI-Antwort: Modell, Größe, Abbruchgrund, Validierung, fehlende Teile, Versuche, Neurons.
  Ein geschwärzter Auszug erscheint nur bei Übungen.
- **Kontext:** etwa halb so groß (rund 11.900 statt 23.345 Zeichen) mit Testmuster. Die Komponentenerkennung gewichtet
  Definitionen, Dateinamen und Modulkürzel; die Testauswahl gewichtet nach dem Rang der Datei.
- **KI-Worker 1.4.0:**
  - Feste Liste kostenloser Codemodelle (Eingabe `modell`, Variable `CODE_MODELL`); der Standard ist unverändert.
  - Antwortformen der Modelle vereinheitlicht.
  - Token und Abbruchgrund werden zurückgegeben; der Verbrauch wird aus echten Token berechnet.
- **Übungsfälle fehler-2 bis fehler-5:** Kennzahlen, Aufgabenplanung, Geschäftslogik, Oberfläche (nur in der Arbeitskopie).
- **Recherche (Agent 1.14.0):**
  - Zeitgrenze je Quelle (EZB 25 s, OpenStreetMap 45 s; Probe mit echtem Abruf: EZB 12,8 s, Overpass 39,4 s – mit den alten Grenzen wären beide gescheitert).
  - Eine Wiederholung bei vorübergehenden Fehlern (Retry-After gedeckelt; die Wiederholung zählt in die Tagesgrenze).
  - OpenStreetMap: alle Kategorien in einer Abfrage.
  - Zwischenspeicher öffentlicher Ergebnisse (1–7 Tage frisch).
  - Ältere Werte (bis 30 Tage) nur als gekennzeichnete Reserve bei vorübergehendem Ausfall.
  - Fehlerarten: vorübergehend, dauerhaft, Grenze, keine Daten.
  - Abrufdatum je Befund.
  - Bei vorübergehendem Ausfall versucht der Agent es nach 6 Std. erneut (höchstens 3×) statt sofort an Claude abzugeben.
- **Prüfabläufe:**
  - `push` nur noch auf `main` (Pull-Request-Zweige liefen doppelt).
  - Reine Markdown-Änderungen: Schnellprüfung. Sicherheits-, Syntax-, Bereitstellungs- und Node-Tests laufen immer.
  - Browser-Zwischenspeicher.
  - `npm run test:schnell` für die Entwicklung.
  - Die volle Prüfung vor Veröffentlichung ist unverändert.
- **Dokumentation:** `docs/MERGE-SCHUTZ-VORSCHLAG.md` (nur Vorschlag), Abhängigkeiten in vier Gruppen
  (`docs/UNABHAENGIGKEIT.md`), `docs/SELBSTENTWICKLUNG.md` Abschnitt 9.

## 2.48.0 (16.12.2026) – Agent 1.13.0, KI-Worker 1.3.0 (beide vorbereitet): Selbstentwicklung ohne Claude

Alles Neue ist standardmäßig **aus** und wird erst mit ausdrücklicher Freigabe des Gründers wirksam. Keine neuen Kosten.

- **Geschützter Korrekturablauf in GitHub Actions** (`.github/workflows/ki-korrektur.yml`):
  - Analyse → Korrektur → isolierte Anwendung → Tests → Bewertung → höchstens 1 Überarbeitung → Entwurfs-Pull-Request.
  - **Sicherheitsprüfung vor der Aktivierung (nachgeschärft):** KI-erzeugter Code läuft nur noch in eigenen Testaufträgen
    ohne jedes Recht (`permissions: {}`), ohne OIDC-Nachweis und Token. Er läuft als Benutzer `kitest` ohne `sudo`,
    ohne Gruppen und ohne Netz nach außen.
    KI-Aufrufe (`vorschlag1/2`) und Schreiben (`abgeben`) führen keinen erzeugten Code aus. `abgeben` nimmt den Diff aus
    dem Vorschlagsauftrag und prüft ihn erneut. Die Isolationsprüfung läuft bei jedem Pull Request, der den Ablauf ändert.
  - Strengerer Diff-Leser: Löschen, Umbenennen, Rechte, Binärdaten und abweichende Pfade werden abgelehnt. Bestehende Tests
    dürfen nur ergänzt werden. Sicherheitsmechanismen, Prüfverfahren, Abläufe und Berechtigungsregeln sind gesperrt.
    Angewendet wird nur eine kanonische Fassung.
  - `abgeben` pusht nur Zweige `ki/korrektur-*`.
  - **Übungsmodus** (Eingabe `uebung`, feste Liste): Ein künstlicher Fehler aus `scripts/ki-uebung/` wird nur in die
    Arbeitskopie des Laufs eingespielt, nie in `main`. Die KI sieht nur das Symptom. Der Entwurfs-PR heißt
    „ÜBUNG – NICHT ZUSAMMENFÜHREN“ und zählt nicht als echte Korrektur.
  - Codeausschnitte für die KI enthalten die ganze Funktion, deren Definition getroffen wird (höchstens 90 Zeilen).
- **Recherche-Probe** (`.github/workflows/recherche-probe.yml`, `scripts/recherche-probe.mjs`):
  - prüft die eigene Internetrecherche gegen die echten Quellen (Wikidata, Eurostat, EZB, OpenStreetMap)
  - neutraler Referenzort, höchstens 8 Abrufe, ohne Rechte und Token
  - Plausibilität und Aktualität werden geprüft
  - erkennbarer Absender mit Kontaktadresse (Wikimedia-Richtlinie)
  - Inflation jetzt aus Eurostat-HVPI (ECOICOP 2, `prc_hicp_minr`): Die EZB-HVPI-Reihen für Deutschland enden bei 2025-12.
    Werte älter als etwa 3 Monate gelten als „veraltet, nicht überprüfbar“, nie als aktuelle Tatsache.
  - Kein Push auf `main`, kein Merge, keine Genehmigung, keine Änderung an Regelwerk oder Berechtigungen.
  - Erforderliche Prüfungen werden auf dem Zweig ausdrücklich gestartet (`tests.yml` per `workflow_dispatch`).
  - Harte Grenzen: höchstens 3 Läufe je Tag, 40 Minuten je Lauf, 6 KI-Aufrufe und 2400 Neuronen je Tag.
  - Sperren: Repository-Variablen `KI_KORREKTUR` / `KI_KORREKTUR_AUTO`, KI-Worker `KORREKTUR_AKTIV`, Agent `korrekturAktiv`.
- **KI-Worker 1.3.0:** Route `/v1/ki/code` nur mit kurzlebigem GitHub-OIDC-Nachweis dieses Workflows auf `main`
  (Signatur, Aussteller, Zielgruppe, Ablauf, Workflow, Ereignis, Einmalverwendung). Kein dauerhafter Schlüssel.
- **Agent 1.13.0:**
  - Technik-Warteschlange (`technik/melden`, `technik/auftrag`, `technik/ergebnis`) mit Schwärzung und Tagesgrenzen.
  - Wartung bei ausgeschalteten Geräten: pausierte Abrufe mit vorübergehender Fehlerart einmal je Tag fortsetzen und
    Wirkung prüfen; nicht angenommene Claude-Aufträge nach 72 Stunden beenden; Erinnerung an den Ablauf des KI-Tokens.
  - Eigene Internetrecherche (Wikidata, Eurostat, EZB, OpenStreetMap; kostenlos, ohne Konto): Abruf nur über eine
    Liste fester Adressen, Größen- und Zeitgrenzen, Injektionsschutz, Kennzeichnung Fakt/Annahme/Prognose/nicht überprüfbar.
  - 7-Tage-Messung im Echtbetrieb, echt/Routine/Simulation strikt getrennt.
- **App:**
  - Mehr › Autonomie: Schalter „Korrekturablauf“ und „Internetrecherche“ (nur Gründer, Stufe 2).
  - Ehrlicher Stand der Claude-Aufgabe: ohne GitHub-Schreibzugang nur lokale Vorbereitung.
  - Störungen gehen bei Freigabe zusätzlich an die Warteschlange des Korrekturablaufs (nur technische, geschwärzte Angaben).
  - Hintergrund-Agent › Aufträge: Karte „Messung Echtbetrieb“.
- **Wartung:** `actions/checkout@v5`, `actions/setup-node@v5`, `actions/upload-artifact@v6`;
  Bereitstellungsablauf warnt 30 Tage vor Ablauf des KI-Tokens.
- **Schutzregel:** Historische Forms-Anmeldungen werden nie als Registrierungen, Interessenten oder Kunden übertragen
  (Zusammenfassung lehnt solche Felder ab; Test).

## 2.47.0 (16.12.2026) – Agent 1.12.0, KI-Worker 1.2.0 (vorbereitet): Unabhängigkeit von Claude

- **Agent 1.12.0 – eigener KI-Worker zuerst:**
  - Analyseaufträge (Marketingkonzept, Maßnahmen-Review, Nutzergewinnung, Besucher-, Conversion-, Störungsanalyse,
    Wiederkehrendes) beantwortet zuerst der eigene KI-Worker.
  - Das Ergebnis wird wie ein Claude-Ergebnis streng geprüft und ausdrücklich als „KI-Analyse ohne Quellen“
    gekennzeichnet. Vom Modell genannte Quellen werden verworfen, weil es keinen Internetzugang hat.
  - Ablage im Eingang und im gemeinsamen Wissen (Quelle „ki“). Entscheidungsvorlagen nennen es als „Analyse des eigenen
    KI-Workers“.
  - Claude nur, wenn die Antwort die Prüfung nicht besteht; der Grund steht im Schritt (`kiVersuch`).
  - Recherchen mit belegten Quellen (Startregion, Meetup-Ort, Wettbewerb) bleiben bei Claude.
  - Vorhandenes Wissen wird vor jedem KI-Aufruf wiederverwendet.
- **Claude-Anbindung abschaltbar:**
  - Einstellung `claudeAus` (vom Gründer in der App) oder Worker-Variable `CLAUDE_AUS=1`.
  - Wirkung: keine Claude-Aufträge, Claude-Kanal antwortet 423. Nicht ohne Claude ausführbare Schritte enden
    kontrolliert mit „nicht ausführbar ohne Claude“; alles andere läuft weiter.
  - Das Feld wird nur gespeichert, wenn es eingeschaltet ist, damit der Rückweg zu 1.11.0 unverändert möglich bleibt.
- **KI-Tagesgrenze des Agenten** 6 → 12 Anfragen (harte Grenze bleibt das Teilbudget des KI-Workers).
- **KI-Worker 1.2.0 (vorbereitet, Bereitstellung nur über den geschützten Ablauf durch den Gründer):**
  - Teilbudget des Agenten 2.000 → 4.000 Neurons; Gesamtbudget 8.000 (kostenlos 10.000) unverändert.
- **App – Fehlerkreislauf ohne Claude zuerst:**
  - Ausführbare Reparaturverfahren: Synchronisierung erneut, Daten erneut speichern und Speicher prüfen, Kennzahlen
    erneut abrufen, Agent-Status neu abrufen.
  - Wirkung wird mit der bestehenden Funktionsprüfung bestätigt; erst dann „behoben“.
  - Schleifenschutz: höchstens 2 Versuche je Störung in 24 h, 30 Min. Abstand. Wiederkehrende Störungen werden nicht
    endlos repariert.
  - Unbekannte Fehler analysiert zuerst der eigene KI-Worker: nur technische Angaben, höchstens 3 je Tag. Das Ergebnis
    steht in Anzeige und Reparaturauftrag.
  - Claude erst, wenn Reparatur und Analyse nicht reichen.
  - Schalter „Claude-Anbindung“ unter Mehr › Autonomie überträgt die Einstellung an den Agenten.
  - Ursachen-Katalog: neuer Eintrag „Selbstreparatur mehrfach erfolglos“; unbekannte Fehler empfehlen zuerst die
    KI-Analyse.
- **Codekorrektur-Werkzeug (vorbereitet, nicht aktiv):** `scripts/ki-korrektur.mjs`
  - prüft Korrekturvorschläge: erlaubte Dateien, Größe, Regressionstest Pflicht, kein Sicherheitsabbau
  - wendet sie auf einem lokalen Zweig an und führt die Tests aus
  - überträgt nie
- **Abhängigkeitsanalyse und isolierter Unabhängigkeitstest:** `docs/UNABHAENGIGKEIT.md`, `tests/agent-1120.spec.mjs`,
  `tests/autonomie-2470.spec.mjs`, `tests/ki-korrektur.spec.mjs`.
- Datenformat (SCHEMA 8), Freigaben, Not-Aus, Verschlüsselung und App-Symbol unverändert. Keine neue Datenkategorie:
  An den KI-Worker gehen nur technische Fehlerangaben.

## 2.46.1 (15.12.2026) – Fehlerkreislauf: eigene Kennung für jeden Folgeauftrag

- **Gefunden durch den gekennzeichneten Testlauf des Fehlerkreislaufs** gegen den echten Worker (`tests/worker.spec.mjs`, „TESTLAUF Fehlerkreislauf“, nur künstliche Daten).
- **Ursache:** Die Kennung einer Störungsmeldung entstand nur aus Tag und Fehlercode. Ein Folgeauftrag am selben Tag (z. B. nach unvollständiger Rückmeldung) trug daher dieselbe Kennung wie der erste Auftrag; die geplante Claude-Aufgabe hätte ihn am vorhandenen Zweig `claude/stoerung-<Kennung>` für „bereits in Bearbeitung“ gehalten – entgegen der Regel „derselbe Auftrag wird nie einfach wiederholt“.
- **Behebung:** Jeder Auftrag erhält eine eigene Kennung (Zusatz `f2`, `f3` … bei Gleichheit mit einem früheren Versuch). Der Regressionstest schlägt ohne die Korrektur fehl.
- Agent, KI-Worker, Datenformat (SCHEMA 8), Freigaben und App-Symbol unverändert.

## 2.46.0 (15.12.2026) – Agent 1.11.0: Fehlerkreislauf, ehrliche Laufergebnisse, fertige Arbeitsergebnisse

- **„Technisch fehlgeschlagen:“ mit leerem Text (Lauf 14:03:51):**
  - Ursache: `L.fehler` war seit 2.45 immer ein Feld (Array, also wahr). Dadurch landete jeder Lauf im Fehlerzweig,
    ohne Text.
  - Jetzt ist eine Ausnahme ein eigener Fall (`L.ausnahme`), und der Fehlertext ist nie leer (`fehlerText`).
- **Lauf:**
  - Jeder Schritt ist einzeln abgesichert. Fällt einer aus, laufen die übrigen weiter, und das Ergebnis heißt
    „Teilweise erfolgreich“ mit Schritt und Grund.
  - Nach einem Fehler gibt es keine 6-Stunden-Sperre; die Wiederholung setzt nur die fehlende Arbeit fort.
  - Freigabe und Not-Aus werden vor jeder einzelnen Aktion neu geprüft.
  - Acht einheitliche Ergebnisarten.
  - Eine Aktion ohne Änderung zählt nicht mehr als Fehlschlag.
  - Fristen neu ordnen heißt „neu geordnet (nicht erledigt)“.
- **Fehlerkreislauf (14 Schritte, `docs/FEHLERKREISLAUF.md`):**
  - neue Fehlerquellen `lauf.fehler` und `aktion.fehler`
  - vollständiger Reparaturauftrag mit 16 Feldern an die bestehende geplante Claude-Aufgabe
  - Rückmeldung wird geprüft (Zweig, Testergebnis); eine unvollständige löst nach 6 Std. einen Folgeauftrag aus
  - wiederkehrende Fehler mit bisherigen Versuchen
  - interne Reparaturen
  - „behoben“ nur nach Funktionsprüfung
  - Prompt der geplanten Aufgabe angepasst; Grenzen unverändert und um „keine Selbstfreigabe“ ergänzt
- **Agent 1.11.0:**
  - Der Lernstand wird bei alter Regel sofort neu bewertet (Ursache „6 unwirksam“ vs. 0 lokal).
  - KI-Zähler „heute n von höchstens 6“ mit Erfolgen.
  - App-Aufträge mit Alter.
- **Anmeldeweg (§19):**
  - Kein vorgegebener Weg mehr.
  - Status „offen / bestätigt / nur historisch“.
  - Nur ein bestätigter Weg darf in Beiträgen stehen.
  - Genau eine Rückfrage unter „Entscheidungen für dich“.
- **Fertige Arbeitsergebnisse (§16/§20):**
  - Die AI bereitet überarbeitete Entwürfe vor (unbestätigter Anmeldeweg bzw. Registrierungsaufforderung entfernt).
  - Übernahme mit einem Tipp, bleibt Entwurf.
  - Die Kategorie-Freigabe wird dafür nicht erweitert.
- **Einordnung (§13, §25):**
  - Jede Aufgabe zeigt, ob die AI sie selbst kann, entwirft, aus Wissen beantwortet oder recherchiert, ob sie abhängig
    ist oder nur durch dich geht. Geschützte Fristen sind markiert.
  - Entscheidungen zeigen ihre Art: strategisch, Freigabe, nur du weißt es.
- **Entscheidungsvorlage (§17):** Risiken je Option und eine aktuelle Quelle werden als fehlend genannt.
- **Belege (§21):**
  - Rechnung und Zahlungsbestätigung bilden einen Vorgang.
  - Fehlende Angaben werden in einer gebündelten Rückfrage gesammelt.
- **Überblick (§26, §27, §32–§34):**
  - „Dein Überblick“ (erledigt / in Bearbeitung / vorbereitet / Entscheidung nötig / Einschränkung).
  - Diagnosebericht zum Kopieren, ohne private Inhalte.
  - 10 getrennte Kennzahlen ohne Doppelzählung.
  - Abhängigkeit von Claude Code; „nicht messbar“ wird ehrlich ausgewiesen.
- **Warteschlange (§23):** Veraltete, doppelte oder unbekannte geräteabhängige Aufträge werden nie blind ausgeführt;
  bei Not-Aus wird nichts abgeholt.
- **Darstellung:**
  - „250“ bricht nicht mehr um.
  - Uhrzeit und Reels überlappen nicht mehr.
  - Neue automatische Prüfung auf umgebrochene Zahlen und überlappende Felder.
  - Symbol erneut geprüft: Die Auslieferung ist korrekt; es bleibt die iOS-Grenze.
- **Tests:** neue Datei `tests/autonomie-2460.spec.mjs` (Szenarien aus §36), Layoutprüfung 2.46, Gegenproben zum
  Anmeldeweg.

## 2.45.0 (15.12.2026) – Agent 1.10.0: Die Management AI erledigt freigegebene Arbeit tatsächlich

- **Management-Lauf:** Die 6-Stunden-Sperre gilt nur noch für den automatischen Start beim Öffnen der App.
  - „Jetzt durchlaufen“ wird nie gesperrt.
  - Nach dem Einschalten oder Widerrufen einer Kategorie-Freigabe folgt sofort eine gezielte Prüfung, weil der
    Freigabestand jetzt Teil des Prüfstands ist.
  - Ursache der Meldung „Vor Kurzem gelaufen … 0 ausgeführt“: Der manuelle Lauf war gesperrt, und die „0“ stammte aus
    dem Instagram-Schritt.
  - Doppelte oder parallele Läufe führen nichts zweimal aus.
  - Vor jeder Ausführung werden Freigabe, Not-Aus und Widerruf neu geprüft.
  - Jedes Ergebnis hat eine eigene Art: vollständig, teilweise, nichts zu erledigen, Zeitsperre (übersprungen), fehlende
    Freigabe, fehlende Informationen, technisch fehlgeschlagen, Not-Aus. Übersprungenes erscheint nie als ausgeführt.
- **Fristen:**
  - Rechtliche, vertragliche und externe Fristen (Finanzamt, Steuer, Vertrag, Kündigung, Behörde …) werden nie
    automatisch verschoben, sondern zur Prüfung vorgelegt.
  - Eine Aufgabe, die schon zweimal verschoben wurde, bekommt keine neue Frist. Stattdessen nennt die App die
    wahrscheinliche Ursache und schlägt Teilschritte vor.
- **Instagram-Entwürfe:** Zwei Fehler blockierten das Neu-Einplanen zeitloser Entwürfe mit vergangenem Datum dauerhaft:
  - Die automatische Markierung „Termin … ist vorbei“ galt als Inhaltsmangel.
  - Die Faktenprüfung gab diese Markierung als „unbestätigt“ zurück. Dadurch entstand bei jedem Lauf eine verschachtelte
    Markierung.

  Jetzt gilt:
  - Zeitgebundene Entwürfe und unbelegte Rückblicke werden archiviert (wiederherstellbar; „Archiviert“ ist nicht
    „abgelehnt“).
  - Zeitlose Entwürfe kommen auf freie Termine, bleiben aber Entwurf.
  - Ungeeignete Entwürfe werden zur Überarbeitung markiert.
  - Alte verschachtelte Markierungen werden aufgelöst.
- **E-Mail-Einordnung:** Die GitHub-Mail „PR run failed: Tests – Version 2.40.0 …“ wurde zum Finanzentwurf. Ursachen:
  Das Teilwort „beleg“ zählte als Beleg, und jeder Vorgang „Rechnung oder Beleg“ wurde zum Entwurf.
  - Technische Meldungen (GitHub, Tests, CI, Releases, Sicherheit) sind keine Belege mehr.
  - Echte Rechnungen und Quittungen technischer Anbieter bleiben Belege.
  - Unklares ergibt keinen Entwurf.
  - Falsch angelegte, nie bearbeitete Entwürfe werden nachvollziehbar verworfen (Protokoll). Übernommenes oder Gebuchtes
    bleibt unberührt.
  - Im Agenten (1.10.0) wurde nur die Einordnung geändert, der E-Mail-Zugriff ist unverändert.
- **Rechnung und Zahlung:** Rechnung und Zahlungsbestätigung werden über die Belegnummer zugeordnet (jetzt auch
  „receipt #…“). Zustände: bestätigt, möglich, unklar.
  - Zu einer bereits übernommenen Rechnung wird keine zweite Ausgabe angelegt.
  - Gleicher Absender oder zeitliche Nähe allein reichen nicht aus.
- **Meetup-Daten:** Historische Berichte (Wochenanalysen, „Stand vom …“) und vergangene Daten erzeugen keinen
  Widerspruch mehr. Ein Widerspruch entsteht nur durch eine abweichende Angabe zu einem künftigen Termin, auch wenn
  sie älter ist als die Meetup-Karte (sie gilt sonst im Chat weiter als „nächstes Meetup“). Die
  Geschichte bleibt unverändert.
- **Sync-Konflikte:** Ein Konflikt, dessen beide Versionen durch eine neuere Änderung überholt sind, wird automatisch
  als „überholt“ abgeschlossen. Dabei überschreibt nie eine ältere Version den neueren Wert, und die Konfliktgeschichte
  bleibt erhalten. Andere Konflikte zeigen den neuesten Stand.
- **Vorhandene Claude-Recherche:** Ist ein Ergebnis da, legt die App keinen neuen Rechercheauftrag an.
  - Die Vorschläge daraus fließen als Optionen in die Entscheidungsvorlage „Meetup-Ort“ ein.
  - Das Ergebnis ist gegliedert: Zusammenfassung, Erkenntnisse, Optionen, Empfehlung, Quellen, Aktualität,
    Unsicherheit.
  - Die Entscheidung zeigt die passende Recherche.
- **KI-Vorschläge:** Die Vorschläge aus mehreren Wochenanalysen werden auf die wichtigsten fünf verdichtet. Der Rest
  ist eingeklappt.
  - Vorhandene Aufgaben werden zugeordnet, nicht mehr Vorgeschlagenes wird archiviert, Erledigtes wird erkannt.
  - Abhängigkeiten werden angezeigt (z. B. „erst nach Ort festlegen“).
- **Lernbewertungen (Agent 1.10.0):** „Unwirksam“ gilt nur bei nachgewiesener Umsetzung und gemessener Wirkung.
  - Bis 1.9.0 wurden Sicherheitshinweise zur Webseite (nie umgesetzt) sofort als „unwirksam“ bewertet. Diese
    Bewertungen werden nachvollziehbar korrigiert; „vorher“ und der Grund bleiben sichtbar.
  - Ohne Daten gilt „keine Datengrundlage“.
- **Agent-Ansicht:**
  - Der Eingang ist gegliedert: Entscheidungen, Externe Nachrichten, Rechnungen und Belege, Technische Hinweise,
    Rechercheergebnisse, Sonstige.
  - Doppelte Sicherheitshinweise werden zu einer Karte mit Verlauf zusammengeführt (erstmals erkannt, weiterhin
    vorhanden, verändert).
  - Das Lagebild ist als historische Momentaufnahme mit Ortszeit und UTC gekennzeichnet; daneben stehen die aktuellen
    Zahlen.
  - Neu ist „Dir abgenommen“, getrennt nach Art; Zeitersparnis nur als offen ausgewiesene Schätzung.
- **Unschärfe oben:** Der Randstreifen aus 2.43 hatte auf dem iPhone die Höhe 0 (oberer Sicherheitsbereich 0 im
  Standalone-Modus), wirkte also nie. Ersatz: ein echtes, festes, deckendes Element `#kopfrand` mit mindestens 12 px
  Höhe. Die App wird nicht verschoben. Ob das auf dem Gerät wirkt, muss das iPhone zeigen (Probe G bleibt zum Vergleich).
- **Home-Bildschirm-Symbol:** keine Codeänderung. iOS übernimmt bei einer installierten App kein neues Symbol (siehe
  `docs/DARSTELLUNG.md`).
- Keine neuen Rechte und keine Kosten; Kategorie-Freigaben sind unverändert, `kat.widerspruch` bleibt aus. Kein neues
  Datenformat (SCHEMA 8). E2E, Zusammenfassungsumfang und Navigation sind unverändert.

## 2.44.0 (14.12.2026) – Agent 1.9.0: Kategorie-Freigaben, Integrationstest je KI-Version, Navigation mit fünf Bereichen, Original-Logo

- **Kategorie-Freigaben (Mehr › Autonomie):** vier interne Kategorien, alle **aus**, bis du sie einzeln einschaltest:
  Fristen und Prioritäten ordnen, Gedächtnis und Markenprofil aus bestätigten Einträgen ergänzen, veraltete
  Gedächtnis-Dubletten ersetzen, unveröffentlichte Instagram-Entwürfe aufräumen. Jede zeigt, was sie darf, welche Arbeit
  sie dir abnimmt, Risiko, Rückgängig und Ausschlüsse. Sie ist befristet (höchstens 3 Monate) und begrenzt (20 je Woche),
  jederzeit widerrufbar und schließt keine andere ein.
  - Ist eine Kategorie eingeschaltet, übernimmt der Management-Lauf genau diese vorbereiteten Lösungen selbst. Dabei gilt:
    Rückgängig-Punkt vorher, Aktionsprotokoll mit Kennung der Freigabe, Ergebnisprüfung, nichts bei Not-Aus.
  - Zielvorschläge der App übernimmt die Kategorie nie selbst.
  - Nie freigebbar: Veröffentlichen, E-Mails, Nachrichten, Zahlungen, Verträge, Strategie.
  - Der Lauf-Bericht nennt, welche Kategorie eine vorbereitete Arbeit künftig selbst erledigen könnte.
- **Agent 1.9.0:** Der Integrationstest läuft je KI-Version (`1.9.0+ki1.1.1`). Ein neuer KI-Worker löst automatisch
  genau einen neuen Test aus.
  - Ältere offene Tests (z. B. 1.8.0, 1.8.1) enden als „überholt“: nie als Erfolg, Verlauf bleibt erhalten, keine
    Duplikate.
  - Die Kennzahlen zeigen „davon überholt“, getrennt von Geschäftsarbeit.
- **Navigation:** genau Start – Aufgaben – Insta – KI-Chat – Mehr, gleichmäßig verteilt.
  - Das Gedächtnis liegt unter „Mehr“ (ganz oben, „‹ Mehr“ führt zurück). Alle Funktionen und internen Verweise bleiben.
  - „Studio“ heißt sichtbar „Insta“; Daten und Funktionen sind unverändert.
- **Startseite:** kein Abschnitt „Systeme“ mehr. Hintergrund-Agent, Synchronisierung und Finanzen gibt es nur unter
  „Mehr“. Auf der Startseite erscheint nur eine Warnung mit Verweis, wenn der Agent angehalten oder nicht erreichbar ist
  oder das Gerät abgemeldet wurde.
- **App-Symbol:** neu erzeugt aus dem Original-Logo (`brand/vivalink-logo-original.png`, `scripts/icons-erzeugen.py`):
  Bildmarke unverändert, exakt mittig auf reinem Weiß, gleiche Proportionen.
  - Die Testversion behält ihr grünes V mit TEST-Kennzeichen (durch einen Test Byte für Byte geprüft).
  - iOS übernimmt ein geändertes Symbol bei einer bereits installierten Home-Bildschirm-App nicht von selbst (siehe
    `docs/ENTWICKLUNGSSTAND.md`).
- **Unschärfe:** keine vermutete Korrektur. Neu ist die Probe G im Vergleich auf der Startseite (Inhalt vorübergehend
  48 Punkte tiefer), um die Lage unter der Statusleiste als Ursache auf dem Gerät zu bestätigen oder auszuschließen
  (`docs/DARSTELLUNG.md`).
- **Claude-Zusammenarbeit:** Die geplante Claude-Aufgabe prüft Störungen und Agent-Aufträge jetzt viermal statt zweimal
  täglich (7:37, 11:37, 19:37, 22:37 Uhr). Sie läuft im bestehenden Pro-Abo, ohne API und ohne direkten Aufruf. Leere
  Läufe enden nach unter einer Minute.
- Keine neuen Rechte außer den vier ausgeschalteten Kategorien, keine Kosten, kein neues Datenformat (SCHEMA 8).
  Web Push bleibt aus; E2E und Zusammenfassungsumfang sind unverändert.

## Agent 1.8.1 (14.12.2026, ohne neue App-Version)

- Der neue KI-Prüfaufruf (`/v1/agent/claude/ki-probe`) wurde nach der Bereitstellung von 1.8.0 von der Torprüfung des
  Workers mit „forbidden“ abgewiesen, weil die Route nur im Kern, nicht in `agent-worker.js` eingetragen war. Behoben;
  ein Test gleicht beide Routenlisten jetzt ab. Keine weitere Änderung.

## 2.43.0 (14.12.2026) – Agent 1.8.0: KI-Fehlerursachen, gemeinsames Wissen, vollständige Entscheidungsvorlagen, ehrliche Wirkung, Datenkonflikte

- **KI-Worker:** Fehler werden eindeutig unterschieden: nicht erreichbar, Rückweg zum Agenten blockiert, Anmeldung
  abgelehnt, Agent-Modus aus, Kontingent, Modell, Tagesgrenze. Neuer echter Prüfaufruf über den Claude-Kanal
  (höchstens 3 am Tag). Wahrscheinliche Ursache der Meldung „KI-Worker ohne Antwort“: Cloudflare blockiert Aufrufe
  zwischen Workern derselben Zone (Fehler 1042). Beide Worker erhalten `global_fetch_strictly_public`.
  Der KI-Worker 1.1.1 meldet einen blockierten Rückweg als eigenen Fehler; seine Bereitstellung bleibt ein geschützter
  Schritt des Gründers.
- **Integrationstest:** vorübergehende Fehler werden höchstens dreimal mit Abstand wiederholt. Der Gesamtauftrag gilt
  erst als erfolgreich, wenn alle Pflichtschritte erledigt sind. Danach endet er kontrolliert, ohne Schleife.
- **Gemeinsames Wissen:** geprüfte Claude-Ergebnisse werden je Thema und Region 30 Tage wiederverwendet. Ein laufender
  Claude-Auftrag wird mitgenutzt statt doppelt beauftragt. Chat, Strategie und Entscheidungsvorlagen zeigen das
  Ergebnis, gekennzeichnet als extern. Ein Kopierauftrag erscheint nur, wenn weder ein Ergebnis noch ein laufender
  Auftrag vorliegt.
- **Einordnung nach Herkunft:** ein Claude-Ergebnis ist „Recherche-Ergebnis“, nie „Rechnung/Beleg“. Belege kommen nur
  aus E-Mails. Finanz-Entwürfe waren nicht betroffen.
- **Entscheidungsvorlagen** enthalten alle Abschnitte: Ausgangslage, Ursache, vorhandene und fehlende Informationen,
  Recherche, Optionen mit Vor- und Nachteilen, Kosten (0 € oder „unbekannt“), Risiken, Empfehlung, nächster Schritt und
  Erfolgskontrolle. Die Knöpfe lauten „Empfehlung annehmen“, „Ablehnen“ und „Zurückstellen“; „angenommen“ heißt nicht
  „gelöst“. Veraltete, noch unentschiedene Vorlagen werden nachvollziehbar ersetzt. Das zugehörige Claude-Ergebnis
  hängt an der Vorlage.
- **Chat:** erkennt die Absicht (Information, Analyse, Fähigkeit, Recherche, Entscheidung, Arbeits-, Problemlösungs-
  oder Ausführungsauftrag). Fragen ändern nie etwas. „5 Maßnahmen“ nennt je Maßnahme Warum, Zielergebnis, was die KI
  selbst erledigt, was sie nur vorbereitet und was dich braucht. Lange Berichte zeigen Wichtiges zuerst, Einzelheiten
  sind aufklappbar.
- **Lernen:** „unwirksam“ nur bei gemessener Wirkung. Die Zustände sind: nicht umgesetzt / umgesetzt, noch nicht
  bewertbar / zu wenig Daten / nachweislich wirksam / nachweislich unwirksam. Falsche Altbewertungen werden korrigiert.
- **Datenkonflikte:** widersprüchliche Meetup-Daten (Karte, Verwaltung, Gedächtnis, Aufgaben, Instagram-Entwürfe)
  werden mit Änderungszeit angezeigt und nie überschrieben; ein unklarer Termin geht nicht an den Agenten. Eine ältere
  Zusammenfassung überschreibt nie eine neuere. Eine Quote ohne Datenbasis (0 % bei 0 Einladungen) gilt als „unbekannt“.
- **Kennzahlen:** „erfolgreich“ aufgeteilt nach Routine, eigener Arbeit, Claude, App und Tests. Eine übersprungene
  Prüfung zählt nicht als Erfolg. Belegte Geschäftswirkung wird getrennt ausgewiesen.
- **Wochenvorschläge:** alle Analysen in einer Karte zusammengeführt, mit „neu“, „wiederholt“ und „nicht mehr
  vorgeschlagen“.
- **Oberer Rand:** deckender Randstreifen gegen die Randunschärfe von iOS, nur auf Geräten mit oberem
  Sicherheitsbereich. Die Wirkung ist auf dem echten iPhone noch zu bestätigen.
- Keine neuen Rechte, keine Kosten, kein neues Datenformat, Web Push weiter aus, Ende-zu-Ende-Verschlüsselung und
  Zusammenfassungsumfang unverändert.

## 2.42.0 (14.12.2026) – Agent 1.7.0: strategische Befunde, Ursache vor Symptom, Lösungsvergleich, Eingang ordnen, Lernen, Autonomiekennzahlen, Integrationstest

- **Strategie:** neue Befunde aus der freigegebenen Zusammenfassung (Markteinführung planen, Marketing-Stillstand,
  unwirksame Maßnahmen, Fristenballung) und das Wachstumshemmnis „Besucher, aber keine Registrierungen“ aus zwei Quellen.
  Jede Problemart ist eingeordnet: technisch, operativ, strategisch oder fehlende Information. Symptome werden nicht doppelt
  bearbeitet, wenn die Ursache erkannt ist.
- **Problemlösung:** Schritte mit Abhängigkeiten (höchstens 72 h Wartezeit). Entscheidungsvorlagen enthalten 2–3
  Optionen mit Aufwand, Kosten (0 €), Risiko und Wirkung, eine begründete Empfehlung, eine Erfolgskontrolle und die
  Claude-Ergebnisse (gekennzeichnet als extern).
- **Claude:** neue Auftragsarten Marketingkonzept, Wettbewerb, Anmeldeweg-Analyse, Maßnahmen-Überprüfung,
  Agent-Verbesserung (nur Vorschlag) und Integrationstest. Gelernt wird, welche Arten Claude gut bearbeitet.
- **Eingang ordnen:** täglich; gleiche eigene Hinweise werden zusammengeführt, Gründe und Alter je Klasse ermittelt.
  Externe Nachrichten und Entscheidungen werden nie geschlossen.
- **Lernen:** Entscheidungen des Gründers je Art; Nachweisstufen (bestätigt / Vermutung / keine Datengrundlage);
  meist abgelehnte Arten werden zurückgestellt; eigene Schwächen führen zu Verbesserungsaufträgen. Rechte ändern sich nie.
- **Autonomiekennzahlen:** getrennt nach Analyse, Vorbereitung, Ausführung und belegter Wirkung; Routine nur
  gering gewichtet; Testaufträge getrennt; Geschäftserfolg getrennt und nur aus bestätigten Zahlen. In der App unter
  Aufträge › Selbstständigkeit.
- **Integrationstest** einmal je Agent-Version über App, Agent, KI-Worker und Claude (gekennzeichnet, ohne Eingang-Vorgang).
- **Behoben:** zwei Prüfsummen der Zusammenfassung in derselben Minute. Die App sperrt doppeltes Tippen und gleichzeitige
  Übertragungen; der Agent speichert gleichen Inhalt innerhalb von 10 Minuten nicht erneut.
- **Web Push vorbereitet und ausgeschaltet** (ohne Inhalte, höchstens 3 am Tag, Ruhezeit, Not-Aus). Eingeschaltet wird
  nur mit ausdrücklicher Freigabe.
- **Testeffizienz:** 18 reine Server-Testdateien laufen einmal (Projekt „node“) statt in jedem Browser-Projekt.
  Kein Test entfällt.
- Keine neuen Rechte, keine Kosten, Zusammenfassungsumfang und Ende-zu-Ende-Verschlüsselung unverändert.

## 2.41.1 (14.12.2026) – Zusammenfassung freigeben, Zusammenspiel App/Agent/KI/Claude korrigiert

- **Zusammenfassung v2:** „Freigeben“ war deaktiviert und ohne Sendeweg (Ursache des Gründer-Befunds). Jetzt:
  Bestätigungskarte → Freigabe → sofortige Übertragung (nur Kategorien und Zahlen); Erneuerung höchstens alle
  12 Stunden; Status mit „freigegeben seit“, letzter Übertragung und Prüfsumme; Widerruf löscht beim Agenten und beendet
  das Senden; verständliche Fehlermeldungen (ausgeschaltet, nicht erreichbar, Freigabe abgelaufen, abgelehnt).
  Ohne persönliche Freigabe wird nichts übertragen.
- **Agent 1.6.1:** erledigte einmalige Befunde werden nicht alle 12 Stunden neu angelegt; delegierte Schritte
  blockieren einander nicht mehr (Claude-Recherche sofort); keine doppelten Eingangseinträge; Hinweise mit behobener
  Ursache erledigt der Agent selbst; tägliche KI-Einordnung im Lagebild; Nachweis der Zusammenarbeit (KI, Claude, App).
- **App:** Aufträge › Zusammenarbeit zeigt, wann KI-Worker, Claude und App zuletzt mit dem Agenten gearbeitet haben.
- Keine neuen Rechte, keine Kosten, kein neues Datenformat; Ende-zu-Ende-Verschlüsselung unverändert.

## 2.41.0 (11.12.2026) – Zentrale Auftragswarteschlange, Management-Kreislauf im Agenten, Claude-Kanal, Zusammenfassung v2

- **Agent 1.6.0 als zentraler Taktgeber** (`server/agent-auftrag.mjs`, `server/agent-auftrag-store.mjs`, neu):
  - gemeinsame Auftragswarteschlange mit 13 Zuständen und festen Übergängen
  - „ausgeführt“ nur mit Nachweis, „erfolgreich“ nur mit bestandener Prüfung
  - Schutz vor Dubletten, gleichzeitiger Bearbeitung und Endlosschleifen; Fortsetzung nach Unterbrechung (Lease)
- **Werkzeugkatalog mit unabhängiger Richtlinienprüfung:** nur lesen und vorbereiten; Not-Aus, Stufen, Quelle,
  Argument- und Kontextprüfung; kein beliebiger Code.
- **Management-Kreislauf in jedem Lauf**, ausgelöst durch Veränderungen: Störung, wiederkehrende Störung,
  Webseiten-Sicherheit, Kunden-App im Store, Besucher-Veränderung, erste Einnahmen, überfällige Kundenanfragen,
  Lagebild, Erfolgsprüfung. Wirkung wird gemessen, ohne Erfolge zu behaupten.
- **Claude-Kanal über das bestehende Postfach:**
  - Einmal-Kennung und Sitzung
  - Stufen erstellt / übermittelt / angenommen / eingegangen / überprüft
  - strenges Ergebnisschema; Ergebnisse als externe Information
  - Befehle `agent-holen`, `agent-annehmen`, `agent-abgeben`, `agent-abbrechen` in `scripts/ki-aufgabe.mjs`
  - kein automatischer Aufruf von Claude
- **App:**
  - Abschnitt „Aufträge“ im Hintergrund-Agenten: offen und zuletzt, Status, Schritte, Nachweis, Prüfung,
    Claude-Stufen, Lagebild, Lernstand, 7-Tage-Zahlen, Abbrechen
  - „Claude-Postfach koppeln“, übertragen wird nur eine Prüfsumme
  - App-Aufträge laufen nur auf dem Gerät; zurück gehen nur Status und Anzahl
  - Einmal-Kennungen des Agenten im Postfach werden ignoriert
- **Zusammenfassung v2** (vorbereitet, Übertragung AUS): nur feste Kategorien, Zahlen und Daten (15 Felder, siehe
  `docs/AGENT-ZUSAMMENFASSUNG.md`)
  - Vorschau und Feldliste in der App; „Freigeben“ deaktiviert
  - Widerruf löscht und erhöht die Epoche; alte Freigaben werden nicht wiederhergestellt
- **KI-Worker 1.1.0** (vorbereitet, nicht bereitgestellt):
  - Version im Status
  - lange Antworten (1500 Token) nur bei ausreichendem Tagesbudget
  - Agent-Modus mit Einmal-Kennung und eigenem Teilbudget
  - geschützter Bereitstellungsablauf über das GitHub-Environment `ki-bereitstellung`: persönliche Freigabe,
    Token-Prüfung, Rückkehrpunkt, Gesundheitsprüfung, automatische Rückkehr
- **Web Push:** nur geprüft (`docs/WEB-PUSH-PRUEFUNG.md`), nichts aktiviert.
- Kein neues Datenformat der App; Rork, Kunden-App, Kundendatenbank und Webseite unverändert.

## 2.40.0 (10.12.2026) – Handlungsschwerpunkte, belegte Phasen, Lösungsentwicklung, Statusstufen

- **Handlungsschwerpunkte statt Einzelbefunde** (`js/strategie.js`, neu):
  - Befunde, Aufgaben und abgeleitete Maßnahmen werden zu Vorhaben gebündelt: Start, erstes Meetup, erste Nutzer,
    Grundlagen, Technik, Finanzen.
  - Jeder Teil wird eingeordnet: fehlende Angabe / Arbeitsschritt / technisches Problem / Verwaltung / Symptom /
    Maßnahme.
  - Die Bewertung berücksichtigt Phase, Dringlichkeit, Abhängigkeiten, Nutzerbeitrag, Liquidität und Erfahrung. Ein
    technischer Hinweis ohne Datenverlust steht nicht vor der Nutzergewinnung.
  - Je Schwerpunkt: Warum, Umfasst, Selbstständigkeit (nie großzügiger als die Teile) und „Bereits von mir erarbeitet“.
- **Phasen mit konkreten Belegen:**
  - Neue Stufen der Kunden-App: Entwicklung, interner Test, externer Test, Store, Markteinführung.
  - Neue Phasen „im Store – Markteinführung nicht bestätigt“ und „Wachstum“.
  - Belege nennen Quelle, Zeitpunkt, Plattform und Bedeutung. Widersprüche werden genannt; die neuere Verneinung gilt.
  - Eine Store-Veröffentlichung ist keine Markteinführung. Ein Meetup-Datum belegt keine Durchführung, ein Meetup keine
    Expansion.
- **Lösungsentwicklung statt „Angabe fehlt“:**
  - Fehlt der Meetup-Ort, legt die vorbereitete Lösung eine Entscheidungsvorlage an. Sie enthält Kriterien, Ortsarten
    (keine erfundenen Orte, Preise oder Öffnungszeiten), Risiken, Empfehlung und einen Rechercheauftrag für
    Claude/ChatGPT zum Kopieren.
  - Leeres operatives Ziel: begründeter, unbestätigter Zielvorschlag auch im KI-Kontext.
- **Plan „erste echte Nutzer“:**
  - beginnt bei null; frühere Formularanmeldungen und Testkonten sind ausdrücklich ausgeschlossen
  - ohne bestätigtes Budget nur kostenlose Wege
  - drei Schritte mit „Ich / Du / Kosten“, Messung ohne erfundene Zielwerte, Rechercheauftrag
- **Statusstufen im Management-Lauf:** angefordert / Lösung entwickelt / vorbereitet / ausgeführt und geprüft /
  Wirkung nachgewiesen. Die Webseiten-Prüfung des Agenten zählt erst mit Ergebnis als erledigt.
- **Instagram:**
  - Veraltete zeitlose Entwürfe werden vor dem Neu-Einplanen geprüft: Belege (Faktenprüfung), Phase (App-Werbung vor der
    Markteinführung), Inhalt, Alter, Wiederholung.
  - Nahezu gleiche werden archiviert, die übrigen mit Grund und Vorschlag zur Überarbeitung markiert statt verschoben.
- **Lernen:** bewährte Maßnahmen (deine Auswertung), wiederkehrende Probleme je Bereich, lange liegengebliebene
  Aufgaben – nur aus vorhandenen Daten, ausdrücklich kein Modelltraining.
- **Darstellungsdiagnose:**
  - Ursache für „Titel nicht gefunden“ behoben: Die Diagnose aus „Mehr“ fand die Startseite nicht.
  - Ohne Messung gibt es keine Erfolgsmeldung mehr.
  - Neue Messwerte (Stil, Überlagerung, weitere Ebenen) und „Vergleich auf der Startseite“ unter dem echten Titel.
- **Vorbereitet, nicht aktiv:**
  - Datensparsame, freigegebene Zusammenfassung für den Hintergrund-Agenten (`server/zusammenfassung.mjs`,
    `docs/AGENT-ZUSAMMENFASSUNG.md`).
  - Antwortlänge je Frage (KI-Worker 400/800/1200 Token, wirkt erst nach Bereitstellung des Workers).
- Kein neues Datenformat, keine neuen Rechte, keine Kosten, keine Außenwirkung.

## 2.39.0 (10.12.2026) – Fähigkeitenkatalog, handelnder Chat (Management-Lauf), strategische Maßnahmen

- **Fähigkeitenkatalog** (`js/faehig.js`, neu): eine gemeinsame Grundlage für Berechtigungsprüfung, KI-Kontext,
  Ausführung und Anzeige. Sechs Kategorien (selbstständig / mit Rückgängig / Freigabe / fehlende Angaben / technisch
  nicht möglich / bewusst ausgeschlossen); nie großzügiger als die Richtlinie. Die Frage „Was kannst du selbstständig,
  auch wenn iPhone und iPad aus sind?“ beantwortet die App vollständig aus dem Katalog (Agent getrennt von der App,
  Ende-zu-Ende-Grenze erklärt). Neue Karte „Fähigkeiten“ unter Mehr › Autonomie.
- **Handelnder Chat** (`js/lauf.js`, neu): „Erledige alles, was du selbst kannst …“ startet einen Management-Lauf.
  - Er erledigt Erlaubtes mit Protokoll: Reparatur, Prüfmarkierung unbelegter oder veralteter Entwürfe, Verknüpfung
    mit vorhandenen Aufgaben, Entwürfe aus Fakten und eine erneute Webseiten-Prüfung durch den Agenten.
  - Er prüft das Ergebnis am Datenstand und bereitet den Rest vor.
  - Er berichtet getrennt: erledigt / freigabebereit / wartet / technisch nicht möglich / nicht erlaubt / nicht nötig.
  - Mit „Alle übernehmen“ (ein Tipp, Rückgängig-Punkt) und „Rückgängig“.
  - Ohne neue Daten führt er nichts doppelt aus, bei Not-Aus führt er nichts aus.
  - Er läuft auch beim Öffnen der App, höchstens alle 6 Stunden.
- **Strategie:**
  - Die Veröffentlichungsreife der Kunden-App ist vor dem Start die wichtigste Maßnahme. Die Prüfliste umfasst
    Starttermin, App-Store-Freigabe, Anmeldeweg, Startregion und erstes Meetup mit App-Nutzern.
  - Meetup-Aufgaben werden gebündelt. Ursache (unbelegtes Meetup) und Folge (Rückblick-Entwurf) bilden eine Maßnahme.
  - Überfällige Aufgaben erscheinen nicht doppelt.
  - Gewichtung nach Phase: Startvorbereitung kommt vor Reichweite.
  - Neue ehrliche Zuständigkeit „auf deinen Auftrag“ statt „selbst“.
  - Bei der Maßnahmen-Frage berechnet die App genau die erfragte Zahl. Der KI-Kommentar wird verworfen, wenn er falsche
    Nummern nennt oder Freigabepflichtiges als selbstständig bezeichnet.
- **Gedächtnis:**
  - Für ein leeres Ziel gibt es einen begründeten Zielvorschlag aus Phase und Startregion: ohne Zahlen und Termine,
    nur als Einschätzung, auf deinen Tipp.
  - Ursache leerer „bestätigter“ Einträge behoben: Das Formular verlangte nur einen Titel. Ein Eintrag ohne Inhalt
    lässt sich nicht mehr als bestätigt speichern.
  - Die Region wird auch aus „Standort“, „Sitz“ und „startet zuerst in“ erkannt.
- **Instagram:**
  - Rückblick-Entwürfe ohne Beleg der Durchführung erhalten einen Warnhinweis.
  - Archivieren ist vorbereitet (Inhalt bleibt).
  - Meetup-Status getrennt: geplant / Ort fehlt / durchgeführt (belegt) / unbelegt / abgesagt.
  - Das Beitragsdatum ist nicht der Meetup-Termin.
- **Finanzen:**
  - Eine Zahlungsbestätigung wird der Rechnung zugeordnet und nicht als zweite Ausgabe gezählt.
  - „Frist = Eingangsdatum der E-Mail“ wird beanstandet.
  - Der Lauf nennt die markierten Fälle.
  - Unbekannt bleibt unbekannt, nicht 0 €.
- **Lernen:** Erkenntnisse in Worten, nur aus echten Rückmeldungen. Ausdrücklich ohne Modelltraining.
- **Abgeschnittene KI-Antworten:**
  - Ursache: Ausgabegrenze des kostenlosen Modells.
  - Die App erkennt sie, lässt sie einmal fortsetzen oder kennzeichnet sie deutlich als unvollständig.
- **Unschärfe des Titels:**
  - Neue Prüfung unter Mehr › Diagnose › Darstellung prüfen. Sie misst auf dem Gerät Anzeigezoom von iOS, Seitenzoom,
    Lage in Bruchteilen von Bildpunkten und Grafikebenen, mit Vergleichszeilen.
  - Bewusst keine weitere vermutete Korrektur (`docs/DARSTELLUNG.md`).
- **Leistung:** `today()` und `fmt()` ohne `toLocaleDateString` (je Aufruf ein neues Formatierungsobjekt) – gleiches
  Ergebnis; Gedächtnis-Tab mit 500 Einträgen 149 → 70 ms (Chromium, Median aus 5 Runden).

## 2.38.0 (10.12.2026) – bereichsübergreifendes Lagebild, Phasenlogik, Lernen aus Rückmeldungen, ehrlichere Finanzen

- **Lagebild über alle Bereiche** (`js/kontext.js`, neu): Aufgaben, Empfehlungen, Gedächtnis, Kennzahlen, Meetup,
  Instagram, Finanzen und Agent-Eingang werden gemeinsam ausgewertet. Die Frage „Was sind die fünf wichtigsten
  Maßnahmen … und welche kannst du selbstständig erledigen?“ liefert jetzt die gewünschte Zahl von Maßnahmen –
  vorhandene Aufgaben und neu abgeleitete Maßnahmen getrennt, jeweils mit Grund, Grundlage (Fakt/Annahme/Empfehlung)
  und wer handelt (erledige ich selbst / bereite ich vor, du bestätigst / nur du / braucht eine Angabe / nicht erlaubt).
  Lokal und mit KI-Modell; die KI-Antwort wird geprüft (Maßnahmen genannt, Aussage zur Selbstständigkeit vorhanden).
- **Unternehmensphase** aus belegten Daten (vor dem Start der Kunden-App, Start, erste Kunden, Meetups, Umsatz,
  unbekannt). Historische Formular-Anmeldungen zählen nie als Nutzer der neuen App. Ein Meetup gilt nur mit bestätigter
  Teilnehmerzahl oder bestätigtem Eintrag als durchgeführt – ein Datum genügt nicht. Region im Markenprofil wird aus dem
  freigegebenen Profil bzw. bestätigtem Wissen vorgeschlagen (ein Tipp, rückgängig machbar).
- **Lernen aus Rückmeldungen:** übernommen, erledigt, teilweise, zurückgekommen, mehrfach zurückgestellt, abgelehnt.
  Mehrfach Zurückgestelltes rückt nach hinten und ist nicht mehr dringend (nicht mehr rot, keine Aufforderung „Als
  Aufgabe anlegen“), Wiederkehrendes rückt nach vorn. Synchronisiert und Ende-zu-Ende-verschlüsselt (vorhandenes
  Feld, kein neues Datenformat). Lernstand getrennt nach Ausführung, Ergebnis und Wirksamkeit (erst ab 3 Fällen).
- **Planung:** Überfällige werden vor dem Verschieben geprüft (vermutlich schon erledigt? doppelt? lange überfällig
  mit niedriger Priorität?). Alte Instagram-Entwürfe: zeitgebundene werden abgelegt, zeitlose bekommen freie Tage.
  Wochenplan zeigt Meetup-Tage als „Termin“ statt „frei“.
- **Gedächtnis:** widersprüchliche Mengenangaben auch bei unterschiedlichen Titeln; Fehlalarm „ersetzter Eintrag ohne
  Nachfolger“ bei gelöschten Einträgen behoben (keine Daten verloren).
- **Selbstreparatur:** Keine Störung gilt mehr nach 24 Stunden als „von selbst erledigt“. Zustände: aktiv, nicht erneut
  beobachtet, wahrscheinlich behoben (Erfolg danach belegt), Reparatur durchgeführt, Reparatur geprüft.
- **Finanzen:** ohne erfasste wiederkehrende Ausgaben „nicht erfasst“ statt „0,00 €“ (auch im Text für die KI, in der
  Kachel und im Monatsabschluss); „Letzte 12 Monate“ zeigt 12 Monate. Finanz-Entwürfe: mögliche Rechnungsnummer laut
  Betreff (unbestätigt, nur auf Tipp ins Feld), mögliche Doppelungen, Mahnung → zugehörige Rechnung, wiederkehrender
  Absender; Hinweise auch im Eingang. Keine Zahlungen, keine Bankverbindung, keine E-Mail-Inhalte.
- **Strukturierter Arbeitsauftrag** für Claude/ChatGPT: Ausgangslage, Problem, Ziel, bekannte Fakten, bereits Geprüftes,
  fehlende Informationen, gewünschtes Ergebnis, Sicherheits- und Kostengrenzen. Ausdrücklich ohne automatische
  Verbindung (kopieren und einfügen); nur bestätigte, nicht vertrauliche Angaben.
- **Instagram:** automatischer Rückblick nur mit Beleg, dass das Meetup stattfand; vor der Veröffentlichung der
  Kunden-App kein Registrierungs- oder Download-Aufruf (stattdessen Hinweis auf die Webseite).
- **Webseiten-Prüfung (Agent 1.5.2):** HSTS und Umleitung http → https getrennt benannt; Lösung je Anbieter
  (Squarespace: „Sicher“ und „HSTS Secure“, keine `_headers`-Datei; GitHub Pages: „Enforce HTTPS“; Cloudflare: `_headers`
  nur für Pages bzw. Worker mit statischen Dateien, sonst Kopfzeilen-Regeln). Der Agent ändert die Webseite nie.
- **Oberfläche:** Fensterhöhe auf ganze Pixel gerundet (Ursache unscharfer Texte in Safari), Meldung ohne
  Halbpixel-Verschiebung; Kontrollkästchen direkt neben ihrem Text; Autonomie-Stufen nach Stufe gruppiert und
  aufklappbar; Markenprofil ohne überlappende Felder; „zu tun“ statt getrenntem „zu bearbeiten“; Einzahl/Mehrzahl statt
  „(e)“; kein „Ort. des nächsten Meetups“; Anzahlen wie „1267 Tests bestanden“ bleiben im Protokoll lesbar; lange
  Fenster haben oben „Schließen“, auch ohne eigenen Knopf.

## 2.37.0 (10.12.2026) – Probleme lösen statt nur melden, Gedächtnis prüft sich, Agent erklärt jeden Vorgang

- **Lösungsweg je Hinweis** (`js/loesung.js`, feste Regeln, keine zusätzliche KI-Anfrage): Ursache (als Annahme),
  passendes Wissen aus dem Gedächtnis (Entscheidungen und Ziele bevorzugt, nie vertrauliche Einträge), vorhandene
  Aufgabe, Voraussetzung, Wege mit Aufwand und ob überhaupt eine Entscheidung nötig ist – eingeklappt unter
  „Lösungsweg und Details“.
- **Vorbereitete Lösung mit einem Tipp** statt einer weiteren Aufgabe: neue Fristen für überfällige Aufgaben (höchstens
  2 je Werktag, wichtige zuerst), Fristen für wichtige Aufgaben ohne Frist, Prioritäten bei zu vielen „hoch“, eine Frist
  für die nächste Woche, Ergänzung leerer Gedächtniseinträge aus bestätigtem Wissen, Auflösung von Widersprüchen.
  Übernehmen nur durch dich (Stufe 2, neue Handlung „plan.apply“), mit Rückgängig-Punkt, Eintrag im Aktionsprotokoll
  und Ergebnisprüfung (verschwindet der Hinweis?). „Rückgängig machen“ steht 10 Minuten direkt auf der Startseite.
  Fehlt eine Angabe, die nur du kennst, steht dort genau, was fehlt.
- **Dringlichkeitsklassen:** dringend (hohe Schwere oder Termin in ≤ 2 Tagen), offen, langfristig (Verbesserungen ohne
  Termin, zurückgestellte Hinweise). Wartende Instagram-Entwürfe sind erst kurz vor ihrem Termin dringend; vorher steht
  dort, bis wann die Freigabe genügt. Kennzahlen unterscheiden fehlende Daten, bestätigten Wert 0 und echten Rückgang.
- **Gedächtnis:** mögliche Widersprüche (gleiches Thema, andere Zahl, anderer Tag oder Verneinung) werden erkannt und
  getrennt von Dubletten gezeigt; verwandte Einträge stehen an der Karte; leere Einträge bekommen einen
  Ergänzungsvorschlag nur aus bestätigtem, nicht vertraulichem Wissen – sonst wird genau benannt, was fehlt.
- **Selbstreparatur:** technische Fehler werden nach gemeinsamer Ursache gebündelt (Ursachenkatalog); Störungen, die
  seit 24 Stunden nicht mehr auftreten, gelten als vorübergehend und schließen sich selbst.
- **Agent-Eingang:** jeder Vorgang beantwortet: warum wichtig, wie dringend, was schon erledigt ist, was vorbereitet ist
  bzw. welche Information fehlt, was du tun musst. „Hinweis (bereitet vor)“ entfällt. Sicherheitshinweise der Webseite
  unterscheiden „Lösung vorbereitet“ (Datei „_headers“ bei Cloudflare) von „Information fehlt“ (anderer Anbieter).
  Rechnungen und Mahnungen desselben Absenders werden als „möglicherweise zusammengehörig“ benannt – nie
  zusammengelegt, gelöscht oder als dieselbe Zahlung gebucht.
- **Lernstand der Empfehlungen** (Mehr › Werkzeuge): umgesetzt, übernommene Lösungen, zurückgestellt, nicht relevant,
  lange bestehend, Entscheidungen mit Ergebnis; Aussagen zur Wirksamkeit erst ab 3 ausgewerteten Maßnahmen und nie als
  bewiesene Ursache.
- **Oberfläche:** „überfällig“ oben nur noch einmal (Kachel); Einzahl/Mehrzahl korrigiert („1 Gedächtniseintrag ohne
  Inhalt“, „Eintrag mit unbekanntem Status“, „Kennzahl ohne Wert“, „Finanz-Entwurf“, „Prüfhinweis“ u. a.); Titelzeile
  mit ganzzahliger Zeilenhöhe und ohne negativen Zeichenabstand (mögliche Ursache für weiche Darstellung auf dem iPhone).
- **Leistung:** Fristvorschlag berechnet Datum/Wochentag je Tag nur einmal (5,5 → 0,3 ms bei vielen überfälligen
  Aufgaben); vorhandene Aufgabe und Gedächtnis-Kandidaten je Darstellung nur einmal bestimmt.
- Keine Änderung an Datenformat, Synchronisierung, Agent/Server, Autonomiestufen, Rechten, Kosten oder Unternehmensdaten.
- Tests: neu `tests/ui-2370.spec.mjs` (7 Tests), Layoutprüfung ergänzt; angepasste Erwartungen an die beauftragten Änderungen.

## 2.36.1 (10.12.2026) – Schneller, kompaktere Startseite, klügere Empfehlungen, klarere Sprache

- **Leistung:** Die Aufgabenliste zeichnet lange Listen seitenweise (40 Karten, dann „Weitere … anzeigen“; ebenso die
  erledigten) und ohne Symbolgrafik je Karte – behebt den in WebKit gemessenen Rückschritt des Aufgaben-Tabs aus 2.36.0.
  Hinweise (Regelmotor) werden während einer Darstellung nur einmal berechnet statt mehrfach.
- **Startseite kompakter:** Kennzahlen als 2×2-Raster mit den vier zentralen Werten (Registrierungen, Aktive Nutzer,
  Meetup-Anmeldungen, Umsatz = Zahlungen, ersatzweise Einnahmen; die Quelle steht dabei). Historische
  Formular-Registrierungen zählen nie hinein. Ziele, Entwicklungen und alle Kennzahlen unter „Alle Kennzahlen“
  (vorher stand „Entwicklungen“ zusätzlich zu den Kennzahlen auf der Startseite). Wochenbericht oben nur noch mit den
  wichtigsten Entwicklungen (höchstens 3 Zeilen); der ganze Bericht ist einen Tipp entfernt.
- **Empfehlungen:** Inhaltlich gleiche Hinweise werden auch bei anderem Wortlaut zusammengefasst (Themen statt Wörter).
  Einladungs- und Erinnerungsrunden warten, solange beim Meetup der Ort fehlt oder die Kunden-App bekanntermaßen noch
  nicht veröffentlicht ist – die fehlende Voraussetzung rückt nach vorn. Jeder Hinweis zeigt seine Art: Problem,
  fehlende Info, Annahme oder Vorschlag. Kürzlich (7 Tage) als Aufgabe erledigte Hinweise erscheinen erst wieder, wenn
  das Problem danach weiter besteht. Über 21 Tage unveränderte Hinweise werden gekennzeichnet und nicht mehr unter den
  wichtigsten drei geführt (außer bei hoher Dringlichkeit). KI-Vorschläge aus mehreren Wochenanalysen ohne Doppeltes;
  vorhandene Aufgaben sind markiert. Keine zusätzliche KI-Anfrage.
- **Hintergrund-Agent:** kompaktere Vorgangskarten, kürzere Zusammenfassung (Details weiter aufklappbar), für jeden
  Vorgang ein klarer nächster Schritt, Störungen deutlich von Hinweisen und Vorschlägen getrennt. Not-Aus, Stufen und
  Berechtigungen unverändert.
- **„Schließen“ immer erreichbar:** lange oder aufklappbare Fenster haben oben eine mitlaufende Schließen-Leiste.
- **Sprache:** Einzahl/Mehrzahl statt „(e)“, „(n)“ oder „Beitrag/Beiträge“ (z. B. „1 Datenkonflikt lösen“,
  „3 Instagram-Beiträge warten auf Freigabe“); Stripe: „Die Stripe-Daten für Dezember wurden vollständig abgerufen“.
- Keine Änderung an Datenformat, Synchronisierung, Agent, Rechten, Kostengrenzen oder Unternehmensdaten.
- Tests: neu `tests/ui-2361.spec.mjs` (7 Tests), Layoutprüfung ergänzt; angepasste Erwartungen an die neue Startseite
  und an die korrigierten Texte.

## 2.36.0 (10.12.2026) – Schneller, eindeutige Navigation, Startseite als Management-Übersicht, Agent gegliedert

- **Fehler Synchronisierung („Nächstes Meetup: unterschiedlich geändert“, iPhone 10.12.):** Ursache nachgewiesen. Zwei
  Geräte, die unabhängig denselben Inhalt speicherten (z. B. dasselbe Meetup-Datum aus der Verwaltung), behielten
  unterschiedliche Zeitstempel; die nächste gewöhnliche Änderung wurde dann fälschlich als Konflikt gemeldet. Zudem
  konnte ein mit „Behalten“ entschiedener Konflikt auf dem anderen Gerät erneut entstehen. Inhaltsgleiche Stände werden
  jetzt zusammengeführt (Zeitstempel und Versionsliste vereinigt), „Behalten“ hebt die behaltene Fassung über die
  verworfene. Echte gleichzeitige Änderungen bleiben Konflikte und werden nie still überschrieben. Bestehende Daten und
  das Meetup-Datum wurden nicht verändert. Tests: `tests/sync-staende.spec.mjs` (3 von 4 Fällen schlugen ohne die
  Korrektur fehl).
- **Fehler Stripe („Für diesen Monat liegen keine Stripe-Daten vor“ trotz Abruf):** Ein vollständig abgerufener Monat
  ohne Buchungen hat keine Summen; die App las das als „keine Daten“. Jetzt unterschieden: bestätigt 0 € (vollständig
  abgerufen, keine Buchungen) · nur andere Währungen · außerhalb des abgerufenen Zeitraums · noch nicht abgerufen bzw.
  unvollständig (ausdrücklich „kein bestätigter Wert, auch nicht 0 €“) · Abruf fehlgeschlagen. Agent, Rechte und
  Übernahme in die Finanzen unverändert.
- **Keine doppelte Navigation:** Kacheln Aufgaben/Gedächtnis/Finanzen/Agent, KI-Chat-Karte und Schnellaktionen auf der
  Startseite entfernt (Ziele bleiben über die untere Leiste bzw. „Mehr“ erreichbar). Wochenbericht und Monatsrückblick
  jetzt unter „Mehr › Werkzeuge“ (Wochenbericht weiterhin einmal je Woche oben auf der Startseite).
- **Startseite als Management-Übersicht:** Kopf, Begrüßung, Tagesfortschritt; „Auf einen Blick“ (6 Zahlen, tippbar);
  Entscheidungen und „Heute zu tun“ (Aufgabe antippen öffnet sie, ab 4 fälligen eine Sammelzeile); Kennzahlen mit
  Zielen; Systeme (Agent, Synchronisierung, Finanzen – nur Status); Meetup; Empfehlungen. Was „Heute zu tun“ schon
  ausführlich zeigt (überfällige Aufgaben, Konflikte), erscheint nicht noch einmal als Empfehlung.
- **Empfehlungen:** Hauptaktion klar von den übrigen Optionen getrennt. Hinweise zu bestehenden Aufgaben (z. B.
  „überfällig“) legen keine Aufgabe über Aufgaben mehr an, sondern öffnen die Aufgaben; gibt es schon eine gleichnamige
  offene Aufgabe, öffnet „Vorhandene Aufgabe öffnen“ diese statt eine Dublette anzulegen.
- **Konflikte zentral** unter „Mehr“ (Abschnitt mit Anzahl); Startseite nur kompakter Hinweis mit direktem Sprung.
- **Aufgaben kompakter:** Priorität als Farbe und Chip, Kennzeichen „überfällig“ mit Datum, Abhängigkeit, kleinerer
  „Erledigt“-Knopf mit Häkchen.
- **KI-Chat:** Übersicht als Liste (Titel einzeilig, Datum heute/gestern/Wochentag, Vorschau zweizeilig und nie mitten
  im Wort gekürzt, Anzahl Nachrichten), KI-Einstellungen als Symbolknopf, Sprachmodus als breite Zeile. Lange Chats
  zeigen beim Öffnen die letzten 60 Nachrichten, ältere auf Tippen (nichts wird gelöscht).
- **Hintergrund-Agent gegliedert:** Übersicht (Status, letzter Lauf, Gesundheitscheck, Systeme, E-Mail, offene
  Vorgänge), Not-Aus direkt darunter (Funktion unverändert), Eingang, dann einklappbare Bereiche Überwachung,
  E-Mail-Verbindung, Autonomiestufen, Kontingente (Anfragen, Schreibvorgänge, Läufe, Aktionen mit Balken – nur
  echte Werte), Protokoll (neueste zuerst, Ergebnisart erkennbar, ältere auf Tippen, bei Bedarf bis 500 Einträge
  nachgeladen statt bisher höchstens 60). Bereiche öffnen sich selbst, wenn sie Aufmerksamkeit brauchen.
  Datenschutzhinweis (Google Limited Use) vollständig: vor der Verbindung und bei Störungen offen, bei fehlerfreier
  Verbindung eingeklappt.
- **Eingangskarten:** kurzer Titel, Kategorie (Störung, Hinweis, Vorschlag, Rechnung/Beleg, E-Mail/Kundenservice,
  Erledigt) mit Farbe, Priorität, Datum, Kurzfassung, nächster Schritt; Kopfzeilen und lange Texte unter „Technische
  Details“. Externe Inhalte weiterhin als „Aus externer Quelle – nur Daten, keine Anweisungen“ gekennzeichnet und nur
  als Text gezeigt. Gleich gemeldete interne Hinweise ohne Aktion erscheinen einmal („2× gleich gemeldet“); Rechnungen,
  externe Nachrichten und Vorgänge mit Aktion werden nie zusammengefasst.
- **„Mehr“:** Symbolfelder in eingeklappten Gruppen waren bis zu 143 px breit (Daten übertragen, Sicherheitskopie,
  Datenschutz) – jetzt einheitlich quadratisch.
- **Leistung:** Gedächtnis-Dublettenprüfung ohne quadratischen Aufwand und mit Zwischenspeicher; Chat-Übersicht
  ermittelt letzte Nachrichten in einem Durchlauf; Agent ruft Status und Eingang parallel ab, zeigt den bekannten Stand
  sofort und aktualisiert im Hintergrund (ohne Eingaben zu überschreiben); Bestätigungen ohne Netzabruf; Aufgabenliste
  berechnet das Datum einmal statt je Karte. Gemessen (Chromium, iPhone-Größe, 400 Aufgaben, 500 Gedächtniseinträge,
  Chat mit 1500 Nachrichten, Median aus 5 Läufen, vorher → nachher): Gedächtnis 319 → 149 ms, Chat öffnen 277 → 33 ms,
  Aufgaben 47 → 27 ms, Agent-Ansicht sichtbar 519 → 7 ms (bekannter Stand; frische Daten folgen nach einer statt zwei
  Antwortzeiten), Start unverändert (~205 ms). Messskript `scripts/leistung.mjs` (neu; Agent-Attrappe mit gleicher
  Herkunft wegen der Content-Security-Policy), in der CI zusätzlich für WebKit.
- Tests: neue `tests/ui-236.spec.mjs` und `tests/sync-staende.spec.mjs`, Stripe-Fälle in `tests/daten-234.spec.mjs`;
  bestehende Tests an die neue Navigation angepasst (gleich streng; Werkzeuge werden über „Mehr“ geöffnet, Agent-Bereiche
  wie vom Nutzer aufgeklappt, Warten auf den aktuellen Agent-Stand statt fester Wartezeiten).

## 2.35.0 (09.12.2026) – Neues Erscheinungsbild, Original-App-Symbol, kompakte „Mehr“-Seite

- **App-Symbol:** exakt das Original-Symbol der Vivalink Kunden-App (Bildmarke auf Weiß, vom Gründer bereitgestellte
  Datei, nicht nachgezeichnet) für iPhone (180 px), iPad (167 px), PWA (192/512 px, „maskable“ 512 px) und Favicon;
  auch im Kopf der Startseite. App-Name unverändert. Testversion behält ihr eigenes Symbol (jetzt in allen Größen).
- **Design-System:** helles Mint-/Türkis-Design als Standard (sanfter Verlauf, weiße Karten mit feiner Kontur und dezenter Unterkante,
  abgerundete Ecken, dunkles Navy für Text, Systemschrift wie unter iOS), einheitliche eigene Linien-Symbole
  (`js/icons.js`, keine fremde Bibliothek), farbige Symbolfelder, iOS-Segmentschalter, Fokusrahmen, Eingabefelder,
  Fenster (Blatt von unten), Meldungen und Chat-Blasen (Mint für eigene Nachrichten).
- **Leistung:** Messung in der CI zeigte, dass weiche Schatten (`box-shadow`) das Zeichnen in WebKit (Safari-Technik)
  ohne Grafikbeschleunigung 4–6× verlangsamen; Karten nutzen daher eine Kontur statt Schatten (nur das Blatt und die
  Meldung behalten einen Schatten), keine Unschärfe, keine Übergangsanimationen. Die Navigation wird nur beim
  Bereichswechsel neu aufgebaut, die Akzentfarbe nur bei Änderung gesetzt.
- **Dunkelmodus optional:** „Mehr › Darstellung › Erscheinungsbild“ – Hell (Standard), Dunkel, Wie das Gerät. Gilt nur
  für dieses Gerät (keine Synchronisierung, kein neues Datenformat). Vorher folgte die App automatisch dem Gerät.
- **Startseite nach Entwurf:** Kopf mit App-Symbol, persönliche Begrüßung nach Tageszeit, Tagesfortschritt als Ring
  (nur echte Daten: heute erledigte gegenüber heute fälligen/überfälligen Aufgaben; ohne fällige Aufgaben „–“ statt
  erfundener Werte), Kacheln Aufgaben, Gedächtnis, Finanzen, Hintergrund-Agent mit echten Zahlen bzw. Status,
  KI-Chat-Karte, Schnellaktionen. Alle bisherigen Inhalte (Heute zu tun, Empfehlungen, Ziele, Kennzahlen …) bleiben.
- **Navigation** mit Symbol und Beschriftung, aktive Seite mit Mint-Hervorhebung, durchscheinende Leiste.
- **Aufgaben/Gedächtnis:** neuer Seitenkopf mit rundem „+ Neu“, Tagesziel-Balken aus echten Daten.
- **„Mehr“ deutlich kompakter:** Gruppen „Werkzeuge“, „Automatik und Geräte“, „Technik“ als Listenzeilen mit Symbol und
  Kurzbeschreibung (Status von Agent und Synchronisierung direkt sichtbar); Selten Benötigtes (Daten übertragen,
  Sicherheitskopie vor dem Update, Datenschutz) eingeklappt; Zustand bleibt beim Neuaufbau erhalten.
- Alle Funktionen, Aktionen, Daten, Einstellungen, Sicherheitsmechanismen und Anbindungen unverändert.
- Tests: neue `tests/design.spec.mjs` (Standard hell, Umschalten und Speichern, Fortschritt aus echten Daten, Kacheln
  und Navigation, kompakte „Mehr“-Seite, Kontrast WCAG hell/dunkel); Layoutprüfung zusätzlich für die Navigationsleiste
  und geöffnete Gruppen; bestehende Tests öffnen eingeklappte Gruppen wie der Nutzer.

## 2.34.1 / Agent 1.5.1 (09.12.2026) – Stripe aktiv, App-Store-Abfrage zuverlässig, Webseiten-Einordnung, Texte, wiederkehrende Störungen

- **Stripe aktiviert** (Freigabe des Gründers 09.12.2026 nach bestandener Prüfung): `STRIPE_AKTIV = "1"` in
  `server/agent-wrangler.toml`; Test sichert den Wert bei künftigen Bereitstellungen. Moduswechsel (Prüfung → Abruf und
  zurück) macht die Aufgabe sofort fällig – erster Abruf im nächsten Lauf statt bis zu 6 Std. später. App zeigt bis dahin
  „Abruf aktiviert – die ersten Monatssummen folgen …“. Keine automatische Übernahme in die Finanzen (unverändert).
- **App-Store-Abfrage (Ursache des Protokolls „Abfrage bei Apple nicht möglich“ vom 09.12. 16:30):** Apple lehnt Abrufe aus
  dem Cloudflare-Netz mit den Parametern `entity`/`limit` mit 403 ab und beantwortet eine (noch) unbekannte ID dort ebenfalls
  mit 403 statt „0 Treffer“. Ab 1.5.1: nur `id`/`bundleId` + `country`; bei 403/404 genau eine Gegenprobe über die öffentliche
  Store-Seite `apps.apple.com/<land>/app/id<ID>` (404 = von Apple bestätigt nicht im Store, 200/30x = vorhanden). Ergebnisarten:
  ok (inkl. bestätigt „nicht veröffentlicht“), nicht erreichbar (Netz, Zeitlimit, 429, 5xx), fehlerhaft (unerwartete Antwort),
  aufgeschoben (Anfragegrenze). Nicht verwertbare Antworten ändern den Stand nicht, höchstens 3 Versuche pro Tag im
  Stundenabstand, Hinweis (sev 1) erst nach 3 Tagen ohne gültige Antwort. Entfernung einer veröffentlichten App weiterhin
  Störung nach 2 bestätigten Abfragen. Bundle-ID: keine Gegenprobe möglich (nur numerische ID).
- **Webseiten-Prüfung:** Endungen auf der HSTS-Preload-Liste (u. a. `.dev`, also `*.workers.dev`): fehlende HSTS-Kopfzeile und
  http-Umleitung gelten als „abgedeckt“, nicht als Befund (6 → 4 Hinweise für die heutige Vorschau-Adresse; nach Domainwechsel
  wieder geprüft). CSP aus `<meta http-equiv>` wird erkannt (ersetzt nicht den Rahmenschutz). Geänderte Befunde ersetzen den
  offenen Sammel-Vorgang durch einen aktuellen (vorher blieb ein veralteter Titel stehen). Text nennt die gemeinsame Ursache.
  Einordnung aller Hinweise: `docs/WEBSEITE.md` 3.4.
- **Wiederkehrende Störungen:** Tritt dieselbe Störung (gleicher Schlüssel) zum 3. Mal in 7 Tagen neu auf, nachdem sie sich
  zwischendurch erledigt hatte, kennzeichnet der Agent sie als „Wiederkehrend“ mit Hinweis auf eine tiefere Ursache – ohne
  zusätzlichen Vorgang, Schwere unverändert.
- **Aufgaben können einen früheren neuen Versuch anfordern** (`naechster`), genutzt vom App Store.
- **Texte (App 2.34.1):** veraltete Aussagen korrigiert – Backup „bis die Synchronisierung kommt“, „Leistungstest bauen wir im
  nächsten Schritt“ (KI-Test existiert), „Akzentfarbe (später deine Markenfarbe)“, „Kennzahlen kommen später aus der
  Verwaltung“ (Anbindung aktiv), „Uhrzeit … später aus Ergebnissen“ (gibt es nicht), „So kann die App später daraus lernen“.
- Tests: App Store (Gegenprobe, Fehlerarten, Wiederholungen, Bundle-ID, Wiederkehr), Webseite (Preload, Meta-CSP,
  aktualisierter Vorgang), Stripe (Konfiguration, sofortiger Erstabruf, Notabschaltung), Oberfläche (Hinweis „Abruf aktiviert“).

## 2.34.0 / Agent 1.5.0 (vorbereitet, nicht veröffentlicht, nicht bereitgestellt; Zweig `claude/management-ai-2340`, baut auf 2.33.0 auf) – Stripe und Besucherzahlen, Fehlerarten, Selbstreparatur

- **Agent 1.5.0** (`server/agent-daten.mjs`): neue Aufgaben „Stripe-Monatssummen abrufen“ (alle 6 Std.) und „Besucherzahlen der Webseite abrufen“ (täglich) – nur lesend, nur mit hinterlegten Zugangsdaten, sonst kein Abruf und kein Protokolleintrag. Zwischenspeicher: abgeschlossene Monate/Tage werden nicht erneut abgefragt; höchstens 2 Stripe-Monate bzw. 1 Analytics-Abfrage je Lauf.
- **Fehlerarten im Agenten:** vorübergehend (Wartezeit 15 Min. → 6 Std., Hinweis ab 3 Fehlschlägen), Berechtigung, Sicherheit und Einrichtung (sofort Störung, Aufgabe gesperrt bis sich die Zugangsdaten ändern – keine wiederholten Fehlversuche gegen fremde Konten). Ein Fehler hält nur die betroffene Aufgabe an. Neue Störungscodes mit Ursachen-Katalog: `stripe_zugang`, `stripe_abruf`, `webstatistik_zugang`, `webstatistik_abruf`.
- **Selbstreparatur:** offene Störung `email_zugang` wird nach dem nächsten erfolgreichen E-Mail-Abruf automatisch erledigt (nur `agent-core.mjs`; E-Mail-Code byte-gleich mit 1.3.3/1.4.0, automatisch geprüft). Bereitstellung erst nach dem Stabilitätstest.
- **Zweistufige Stripe-Aktivierung (09.12.2026):** Solange `STRIPE_AKTIV` nicht `"1"` ist, prüft der Agent mit einem hinterlegten Schlüssel nur dessen Berechtigungen (`/balance` und `/balance_transactions` müssen 200, Stichprobe `/products` muss 403 liefern; nur Statuscodes, keine Inhalte) – zu weite Rechte → Sicherheitsstörung und Sperre. App zeigt „Schlüssel hinterlegt und geprüft – Abruf erst nach der Aktivierung“.
- **App Store vor dem Start (09.12.2026):** Solange die Kunden-App noch nie öffentlich gefunden wurde („Ready for Review“), ist „kein Treffer“ keine Störung („Start ausstehend“). Beim ersten Fund einmaliger Hinweis; erst danach gilt ein Verschwinden als Störung. `APPSTORE_IOS` = öffentliche ID der Kunden-App.
- **Zeitplan-Toleranz:** Aufgaben mit festem Takt gelten 2 Min. vor Ablauf als fällig. Behebt E-Mail-Abrufe im 45- statt 30-Minuten-Abstand (Lauf startete Sekunden früher als der vorige); `agent-email.mjs` unverändert.
- **Konfiguration:** `UEBERWACHUNG` und `SUPABASE_PRUEFADRESSE` nicht mehr in `agent-wrangler.toml`, sondern als Worker-Secrets (öffentliches Repository); automatisch geprüft.
- **Neue Schnittstelle** `POST /v1/agent/daten` (nur Gerät des Gründers): ausschließlich Summen; Status zeigt Sperren ohne Fingerabdruck.
- **Stripe-Modul:** Guthaben getrennt in **verfügbar** und **ausstehend**; eigene Gebührenbuchungen als Gebühren; Kontostand nur für den laufenden Monat.
- **App 2.34.0** (`js/daten.js`, Mehr › „Stripe und Besucherzahlen“):
  - Monatsabschluss mit Stripe-Abschnitt (Umsätze brutto, Gebühren, Erstattungen, Netto, Auszahlungen als Umbuchung, Guthaben verfügbar/ausstehend, Vormonatsvergleich, Stand, veraltet/unvollständig/Testmodus) und Checklistenpunkt „Stripe-Umsätze abgleichen“.
  - **Schutz vor Doppelerfassung:** nie automatisch in Finanzen; Übernahme auf Wunsch einmalig je Monat mit festen Kennungen, nur abgeschlossene, vollständige Monate, nie Testmodus; Hinweis auf bereits erfasste Einnahmen. Finanzquelle „aus Stripe“.
  - Finanzanalyse: Gebührenquote, Netto zum Vormonat, Erstattungsquote (für das KI-Modell ohne Eurobeträge).
  - Besucher: gestern, 7 und 30 Tage mit Vergleich; Kennzahl „Website-Besucher“ automatisch aus vollständigen Wochen; Auffälligkeiten ohne erfundene Ursache; Befunde bei veralteten Daten; Wochenbericht („Webseite und Stripe“) und Monatsrückblick.
  - Laden höchstens alle 30 Min. und nur ab Agent 1.5.0; offline gilt der letzte Stand.
- **Doku:** Fertigstellungsgrad korrigiert (alter Stand 22,5/25 = 90 %, jetzt Kernfunktionen 24/24), Erreichbarkeit „aktiviert“ nur mit Beleg, Kennzahlen aus der Verwaltung A/B ✅, optionale Funktionen getrennt; `docs/STRIPE.md`, `docs/WEBSTATISTIK.md`, `docs/PRUEFUNG-2026-12-08.md` (Sicherheit, Kosten), `docs/CLAUDE-AUFGABEN-VORSCHLAG.md` (nur Vorschläge, Zeitpläne unverändert).
- **Nach Abgleich mit der Stripe- und Cloudflare-Dokumentation (08.12.2026):**
  - Stripe-Monate werden nach deutscher Zeit abgegrenzt (MEZ/MESZ) statt nach UTC: Zahlungen kurz nach Mitternacht am 1. gehören zum neuen Monat.
  - Beträge in Währungen ohne bzw. mit drei Nachkommastellen werden richtig umgerechnet.
  - Liefert Cloudflare überhaupt keinen Messwert (z. B. falsche Seitenkennung), wertet die App das nicht als „0 Besuche“: keine Kennzahl, Hinweis „ohne Messwerte – Einrichtung prüfen“.
  - Hinweise ergänzt: Besuche sind keine eindeutigen Personen, Werte können Stichproben-Hochrechnungen sein, Tage nach UTC.
  - Schritt-für-Schritt-Anleitungen in `docs/STRIPE.md` und `docs/WEBSTATISTIK.md`.
- Tests: `tests/agent-daten-150.spec.mjs` (12, inkl. Update/Rückkehr 1.4.0 ⇄ 1.5.0), `tests/daten-234.spec.mjs` (9, inkl. Rückkehr auf 2.29.2 und „ohne Messwerte“), Monatsgrenzen/Währungen in `tests/anbindungen-233.spec.mjs`, Layout „Stripe und Besucherzahlen“, Ursachen-Katalog-Vollständigkeit inkl. `agent-daten`.

## 2.33.0 (vorbereitet, nicht veröffentlicht; Zweig `claude/management-ai-2330`, baut auf 2.32.0 auf) – Monatsabschluss, Belege, Wochenplan

- **Monatsabschluss** (Finanzen › Monatsabschluss): Einnahmen, Ausgaben (laufend/einmalig), Ergebnis im Vergleich zu Vormonat und Ø 3 Monaten, Kategorien, berechneter Kontostand zum Monatsende, Checkliste (Kontostand abgeglichen, Entwürfe, „Sonstige“, offene geplante Posten), „Abschluss festhalten“ (Stufe 2, protokolliert), als Text kopieren. Hinweis ab dem 1. des Folgemonats; Eintrag unter „Lage und Fristen“.
- **Finanzanalyse:** Kostendeckung, Deckungslücke je Monat, Fixkostenanteil, Meetup-Deckung (Tickets zu Raumkosten), größte Ausgaben, Abweichung vom Durchschnitt, Reichweite (Einschätzung) – im Monatsabschluss, Wochenbericht und Assistenten (nur Summen).
- **Finanz-Entwürfe aus Belegen** (Datenversion 8, neue Liste `belege`): Vorgänge des Agenten „Rechnung oder Beleg“ und „Zahlungserinnerung oder Mahnung“ werden automatisch zu Entwürfen (Stufe 0). **Betrag, Rechnungsnummer, Zahlungsstatus, Frist und Art bleiben unbekannt** und werden ausdrücklich so angezeigt – nichts wird aus dem Betreff abgeleitet. Übernahme nur durch dich mit Art, Betrag und Datum: „bezahlt“ → gebuchter Posten, sonst geplanter Posten zur Frist. Betreff und Absender nie in Texten für KI, Bericht oder „Heute zu tun“ (nur Anzahl).
- **Wochenplan mit Zeitbedarf** (Startseite, Lage und Fristen, Mehr): Fristen aller Bereiche je Tag, eigener Zeitbedarf an der Aufgabe (neues Feld, Minuten) oder Richtwert (als Annahme gekennzeichnet), Überfälliges auf heute, volle Tage, Kapazität in Stunden pro Woche (nur auf dem Gerät), Aufgaben ohne Frist als Vorschlag. Im Wochenbericht und im Assistenten („Wochenplan“).
- **Vorbereitet, nicht eingebunden:** Stripe nur lesend (`server/stripe-lesen.mjs`, nur eingeschränkter Schlüssel `rk_`, nur zwei GET-Endpunkte, nur Summen) und Webseiten-Besucherzahlen über Cloudflare Web Analytics (`server/web-statistik.mjs`, nur Abfrage, Tagessummen). Beide nur mit Attrappen getestet; Anleitungen `docs/STRIPE.md`, `docs/WEBSTATISTIK.md`.
- Tests: `tests/monat.spec.mjs`, `tests/anbindungen-233.spec.mjs`, Layout „Monatsabschluss, Belege und Wochenplan“, Update/Rückbau 2.29.2 ⇄ 2.33 (Datenversion 8).

## 2.32.0 (vorbereitet, nicht veröffentlicht; baut auf 2.31.0 auf) – Lage und Fristen, wiederkehrende Aufgaben

- **Neu: Lage und Fristen** (Startseite und „Mehr“). Nur Anzeige, verändert nichts und ruft nichts ab:
  - **Lagebild** je Bereich (Aufgaben, Finanzen, Entscheidungen, Kennzahlen, Instagram, Hintergrund-Agent, E-Mail, Webseite) mit Zustand ✅/⚠️/⛔/○ und kurzer, belegbarer Begründung; Antippen springt in den Bereich;
  - **Fristen und Wiedervorlagen der nächsten 30 Tage** aus allen Quellen: Aufgaben, Prüftermine von Maßnahmen und Entscheidungen, Wiedervorlage offener Entscheidungen (14 Tage), Zahlungen und erwartete Eingänge (auch wiederkehrende und geplante), Kontostand-Abgleich (30 Tage), Instagram-Beiträge, Meetup, Fristen im Agent-Eingang – gruppiert nach überfällig, heute, diese Woche, nächste Woche, später.
- **Wiederkehrende Aufgaben** (wöchentlich, monatlich, vierteljährlich): Beim Abhaken entsteht genau eine Folgeaufgabe mit der nächsten Frist (verspätet erledigt → nächste Frist nach heute; Monatsende begrenzt). Wiederöffnen entfernt die Folgeaufgabe nur, wenn sie noch unverändert ist. Gilt auch für „erledigt“ über den Assistenten und dessen Rückgängig.
- **Zusammenspiel:** „Heute zu tun“ zeigt Zahlungen der nächsten 3 Tage und Fristen im Agent-Eingang; der Wochenbericht enthält Lagebild und Fristen der nächsten 14 Tage; der Assistent beantwortet „Was steht an?“/„Fristen“ (Werkzeug `fristen`).
- **Datenschutz:** Inhalte aus dem Agent-Eingang (z. B. E-Mail-Betreffzeilen) erscheinen nur in der Ansicht auf dem Gerät; in Wochenbericht, „Heute zu tun“ und allem, was an ein KI-Modell gehen kann, nur als Anzahl (automatisch geprüft).
- **Datenformat:** neue optionale Aufgabenfelder `rep` und `wdhNext`, geprüft in der Eingangsprüfung. Datenversion bleibt 7 (noch unveröffentlicht); 2.29.2 behält die Felder beim Rückbau unverändert (automatisch geprüft).
- Tests: `tests/lage.spec.mjs` (Chromium Desktop/iPhone/iPad, in GitHub Actions zusätzlich WebKit), Layout „Lage und Fristen“, Update/Rückbau 2.29.2 ⇄ 2.32 mit wiederkehrender Aufgabe.

## 2.31.0 (vorbereitet, nicht veröffentlicht; baut auf 2.30.0 auf) – Strategische Entscheidungen

- **Neu: Mehr › Entscheidungen.** Strukturierte Entscheidungsvorlage nur auf deinen Geräten (Datenversion 7, Ende-zu-Ende verschlüsselt synchronisiert):
  - bis zu 4 Optionen und 5 Kriterien mit Gewicht (1–5), gewichtete Bewertung 0–100;
  - je Option einmalige und laufende Kosten, Mehr-Einnahmen in drei Szenarien (vorsichtig/erwartet/gut) → Monatswirkung, erstes Jahr, Amortisation;
  - Reichweite der Liquidität je Szenario aus „Mehr › Finanzen“ (gleiche Formel wie dort);
  - Liquiditätsgrenze: Optionen, bei denen das vorsichtige Szenario unter 3 Monate Reichweite führt oder die den Kontostand übersteigen, werden nicht empfohlen; Warnung bei kaum umkehrbaren Optionen mit knappem Szenario;
  - Empfehlung nur als Einschätzung mit Begründung und Hinweis bei knappem Abstand; entscheiden, festhalten und auswerten nur durch dich (Stufe 2 „dec.edit“, protokolliert);
  - Prüftermin, Prognose (frei oder messbar an einer Kennzahl ±15 %), **Trefferquote eigener Prognosen**;
  - Startseite: offene Entscheidungen unter „Entscheidungen für dich“; Hinweise bei erreichtem Prüftermin, lange offenen Entscheidungen und niedriger Trefferquote;
  - KI-Werkzeug „entscheidungen“ erhält nur Titel, Punkte und Szenario-Summen – keine Notizen und Begründungen.
- Darstellung: lange Wörter in „Heute zu tun“ und „Entscheidungen für dich“ brechen jetzt um (zuvor konnten sie auf dem iPhone die Navigationsleiste verdecken – vom Layouttest gefunden).
- Tests: Rechenwege, Eingangsprüfung, Trefferquote, Oberfläche (iPhone/iPad), Synchronisierung/Konflikte, Layout, Update und Rückbau von der veröffentlichten 2.29.2.

## 2.30.0 und Agent 1.4.0 (vorbereitet, nicht veröffentlicht) – Prüfung der eigenen Webseite

- **Agent 1.4.0:** tägliche, schonende Prüfung der vom Gründer eingetragenen Webseite: Sicherheits-Kopfzeilen, http→https, gemischte Inhalte, Inhalt und Technik (Titel, Beschreibung, Sprache, Viewport, kanonische Adresse, Vorschau-Daten, Alternativtexte, robots.txt, sitemap.xml, Seitengröße) und bis zu 6 interne Links. Nur GET, höchstens 10 Abrufe am Tag, keine Inhalte gespeichert. Befunde als Hinweise mit vorbereiteter Lösung, defekte Links als Störung, neue Hauptadresse nur als Vorschlag. Keine Domain-, DNS- oder Webseitenänderung.
- **App 2.30.0:** Karte „Webseite“ im Hintergrund-Agenten: Adresse eintragen oder ändern (Domainwechsel ohne Neueinrichtung), letzte Prüfung mit Befunden.
- Selbstdiagnose: Ursachen-Katalog für `email_zugang`, Webseiten-Störungen, Agent-Betrieb, App Store und `app_version` ergänzt.
- E-Mail-Teil des Agenten unverändert (byte-gleich mit 1.3.3, automatisch geprüft). Update und Rückkehr 1.3.3 ⇄ 1.4.0 getestet. Keine neuen Rechte, keine Kosten.

## 2.29.2 und Agent 1.3.3 (veröffentlicht und bereitgestellt 08.12.2026, PR #49, Freigabe des Gründers; Agent-Version `c72bf2e9`) – entzogener Google-Zugang eindeutig erkennen

- **Anlass:** Beim Test am 08.12.2026 (Schritt 4) hat der Gründer die Berechtigung direkt bei Google entzogen. Der Agent erkannte das richtig (HTTP 400) und legte genau einen Hinweis an. Die App zeigte aber weiter „✅ verbunden“ und nur „Google trennen“; ein Fehlversuch war nicht von einem erfolgreichen Abruf zu unterscheiden.
- **Agent 1.3.3:**
  - Meldet Google beim Erneuern `invalid_grant` (Zugang widerrufen oder abgelaufen), gilt das als **eindeutiger Entzug**. Der ungültige Schlüssel wird gelöscht und der Zustand „widerrufen“ gespeichert; das Protokoll erhält einen Eintrag.
  - Danach gibt es **keine weiteren Abrufversuche** bei Google, bis der Gründer selbst neu verbindet. Es gibt keine automatische Wiederverbindung.
  - Andere Fehler (z. B. HTTP 503, Netz) gelten als vorübergehend; der Agent versucht es beim nächsten fälligen Lauf erneut.
  - Der Status unterscheidet „letzter erfolgreicher Abruf“ und „letzter Fehlversuch“.
  - „Trennen“ bei widerrufenem Zugang ruft Google nicht mehr auf.
- **App 2.29.2:**
  - E-Mail-Karte mit Zustand **„Zugang widerrufen – erneute Verbindung erforderlich“** und Knopf „Google erneut verbinden“.
  - Fehlversuche sind getrennt vom letzten erfolgreichen Abruf mit Uhrzeit und Fehlercode sichtbar.
- Keine neuen Rechte, keine Kosten. Update und Rückkehr 1.3.2 ⇄ 1.3.3 sind getestet (`tests/agent-update-133.spec.mjs`).

### Bereits in Agent 1.3.3 enthalten: Diagnose des Code-Austauschs mit Google

- **Anlass:** Seit 1.3.2 erkennt Google die Client-ID, und die Zustimmung (nur `gmail.metadata`) gelingt. Danach meldet der Agent jedoch „Verbindung fehlgeschlagen – Google hat den Zugang nicht bestätigt“ (20:32 Uhr mit 1.3.1, 21:32 Uhr mit 1.3.2). Bisher wurde nur der HTTP-Status ins Protokoll geschrieben.
- **Neu:** Seite und Protokoll zeigen einen sicheren Fehlercode, z. B. `HTTP 401 invalid_client` oder `HTTP 400 invalid_grant`, dazu einen Hinweis zur wahrscheinlichen Ursache. Übernommen wird nur Googles Feld `error`, und nur aus einer festen Liste. Unbekannte Werte erscheinen als `sonstiger`, unlesbare Antworten als `unlesbar`, Netzfehler als `netz`.
- Bei `invalid_client` steht zusätzlich nur, ob das Secret-Format unauffällig ist (Ja/Nein).
- **Nie ausgegeben:** Code, Client-ID, Secret, Tokens, `error_description` oder anderer Antworttext von Google.
- Keine neuen Rechte, keine Datenänderung, keine App-Änderung.

## Agent 1.3.2 (bereitgestellt 07.12.2026, PR #48, Version `630b2dbe`) – Google-Zugangsdaten bereinigen und prüfen

- **Anlass:** Beim ersten Verbinden meldete Google „Error 401: invalid_client – The OAuth client was not found“. Der Code verwendet `GOOGLE_CLIENT_ID` korrekt, entfernte aber keine Leerzeichen, Zeilenumbrüche oder Anführungszeichen. Solche Zeichen gelangen beim Einfügen leicht mit hinein und machen die Client-ID für Google unbekannt.
- **Neu:** Client-ID und Client-Secret werden vor jeder Verwendung am Rand bereinigt (Zustimmung, Code-Tausch, Erneuerung).
- **Neu:** Die Client-ID wird vor dem Aufruf bei Google auf das Format `Ziffern-Zeichen.apps.googleusercontent.com` geprüft. Bei falschem Format gibt es keinen Aufruf bei Google, sondern einen verständlichen Hinweis in der App, auch bei vertauschtem Secret.
- **Neu:** Im Status steht eine Diagnose mit Ja/Nein-Angaben (Format, bereinigt, vertauscht). Es werden **nie** Werte oder Teile davon ausgegeben.
- Keine neuen Rechte, keine Datenänderung, keine App-Änderung.

## 2.29.1 (veröffentlicht 07.12.2026, PR #47, Freigabe des Gründers) – Datenschutzhinweis zur E-Mail-Anbindung (Google Limited Use)

- **Offenlegung nach der Google API Services User Data Policy** in der Agent-Ansicht, Karte „E-Mail“: englischer Pflichtsatz mit Verweis auf die Richtlinie, dazu eine deutsche Erläuterung (nur Kopfzeilen, keine Texte oder Anhänge, kein Senden, Löschen oder Verändern, keine Weitergabe an KI-Modelle, kein Training).
- Der Hinweis steht in jedem Zustand der Karte und **vor** dem Knopf „Google verbinden“, also vor der Zustimmung und vor dem ersten Abruf. Nur ein Verweis (neuer Tab, `noopener`), keine Anfrage an Google aus der App.
- Tests: Agent-Ansicht (Chromium/WebKit, iPhone und iPad) und Layoutprüfung des Zustands „nicht verbunden“. Keine Änderung am Datenformat.

## Agent 1.3.1 (bereitgestellt 07.12.2026, PR #46, Version 33f92ebd; `GOOGLE_KEY` gesetzt → aktive Version 006030bc) – E-Mails dauerhaft nur lesend

- **E-Mail löschen und verändern dauerhaft gesperrt:** neue verbotene Aktionen `email.loeschen` und `email.aendern` (Labels, Gelesen-Status, Archiv, Papierkorb, Weiterleitung) neben `email.senden`; die Musterprüfung erkennt verwandte Schreibweisen wie `gmail.modify`, `email.trash`, `gmail.forward`. Auf keiner Stufe freigebbar.
- **Nachweis:** Test belegt, dass beim Gmail-Abruf nur Google angesprochen wird (`GET`, `format=metadata`), nichts an die KI-Gegenstelle oder den Sync-Dienst.
- `EIGENE_DOMAINS = "vivalink.me"` (freigegeben).
- Prüfung der offiziellen Google-Richtlinien und Offenlegung zur eingeschränkten Nutzung in `docs/EMAIL-DATENSPARSAM.md` §5.
- Keine Datenänderung; Update-Tests von 1.2.0 unverändert bestanden.

## Agent 1.3.0 (bereitgestellt 07.12.2026, PR #45, Version a6cf03b9; Supabase und App Store nicht eingerichtet) – Supabase, App Store, E-Mails von Apple und Google Play

- **Supabase-Verfügbarkeit:** zusätzliches Ziel über `SUPABASE_PRUEFADRESSE` (nur `https://<projekt>.supabase.co/functions/v1/…`, ohne Schlüssel), im 3-Stunden-Takt der Erreichbarkeit.
- **iOS-App im App Store:** tägliche öffentliche Abfrage bei Apple (iTunes Search API, ohne Zugang) über `APPSTORE_IOS`. Störung erst nach 2× „nicht auffindbar“; Drosselung durch Apple ist keine Störung; Hinweise bei neuer Version und deutlich gesunkener Bewertung.
- **E-Mails von Apple und Google Play** (nur Kopfzeilen): „Handlung nötig“ (Frist 24 Stunden) oder „Statusmeldung“, mit Verweis auf die Konsole statt auf Links.
- Ohne Einträge ändert sich am Verhalten nichts. Update- und Rückkehrtest gegen 1.2.0. Keine App-Änderung, kein neues Datenformat.

## 2.29.0 (veröffentlicht 07.12.2026, PR #43; Agent 1.2.0 bereitgestellt 07.12.2026) – Überwachung von Webseiten ausgebaut, Domainwechsel vorbereitet

- **Agent 1.2.0, Überwachung (weiterhin nur lesend, nur GET, nicht aktiviert):**
  - Art der Störung wird unterschieden: HTTPS/Zertifikat, DNS, Zeitüberschreitung, Serverfehler, fehlende Seite. Jede Art hat eine eigene Empfehlung.
  - Anbieter wird an der öffentlichen Kopfzeile erkannt (Squarespace, Cloudflare). Ein Wechsel ergibt genau einen Hinweis, keine Störung.
  - Ungewöhnliche Antwortzeit: erst ab 3 Sekunden und dem Dreifachen des eigenen Mittels, 2× in Folge.
  - Weiterleitung auf eine fremde Domain wird gemeldet (nur Hostname, kein Pfad).
  - Heutige und künftige Webseite werden getrennt geführt.
- **App:** Die Agent-Ansicht zeigt Anbieter, Art der Störung und „langsam“. Ältere Agenten (1.1.0) liefern diese Angaben nicht; die Anzeige bleibt dann wie bisher.
- **Domainwechsel vorbereitet:** Plan `docs/DOMAINWECHSEL.md` (E-Mail von Google Workspace bleibt erhalten, Rückweg). Lesende Vorher-/Nachher-Prüfung der DNS-Einträge `scripts/dns-stand.mjs` und GitHub-Ablauf „DNS-Stand“ (nur auf Anforderung, nur Prüfsummen). Nichts an Domain, DNS oder Webseite geändert.
- Keine Änderung am Datenformat.

## 2.28.1 (veröffentlicht 07.12.2026, PR #42) – Zusagen in Kundenantworten, Selbstdiagnose

- **KI-Chat: Kundenantworten ohne ungedeckte Zusagen.**
  - Enthält eine Antwort einen Text an Kunden (Anrede und Grußformel) mit einer Zusage, die du nicht selbst genannt hast (Erstattung, Gutschein, Rabatt, kostenlos, Garantie, Vertrag, Kündigung, Storno), wird sie einmal gezielt überarbeitet: ohne Zusage, mit Platzhalter [Entscheidung: …].
  - Bleibt die Zusage stehen, steht unter der Antwort „⚠️ Vor dem Senden prüfen“.
  - Dieselbe Liste wie bei der Entwurfsprüfung im E-Mail-Bereich.
- **Selbstdiagnose: abgebrochene Testläufe richtig einordnen.**
  - Zeitgrenze überschritten → Störung mit eigener Ursachenanalyse.
  - Durch einen neueren Lauf planmäßig ersetzt → nur Hinweis.
  - Nur lesende Abfragen bei GitHub.
- **Agent 1.2.0 (Bereitstellung nur nach gesonderter Freigabe):** Update- und Rückkehrtest gegen den unveränderten Code von 1.1.0 auf derselben Datenbank; Vorher-/Nachher-Prüfung `scripts/systemstand.mjs`; Ablauf in `docs/AGENT.md`, Abschnitt 9.
- Keine Änderung am Datenformat.

## 2.28.0 (veröffentlicht 04.12.2026, PR #40) – Überwachung von Webseite und Kunden-App (Agent 1.2.0)

- **Neu im Hintergrund-Agenten (1.2.0, Bereitstellung nur nach Freigabe):** Er prüft alle 3 Stunden, ob Webseite und Kunden-App öffentlich erreichbar sind.
  - Nur ein einfacher Abruf (GET) je Adresse, ohne Anmeldung und ohne Zugang. Der Agent ändert an Webseite und App nie etwas.
  - Die Adressen trägt nur der Gründer ein (Worker-Variable `UEBERWACHUNG`, höchstens 4, nur HTTPS, keine Zugangsdaten oder Schlüssel in der Adresse). Ohne Eintrag gibt es keine Abrufe.
  - Eine Störung entsteht erst nach 2 Fehlschlägen in Folge, ohne Doppelung. Sie wird erst als behoben markiert, wenn eine Prüfung wieder erfolgreich war (mit Statuscode und Antwortzeit als Nachweis).
  - Seiteninhalte werden nicht gespeichert, nur ein Fingerabdruck zur Erkennung von Änderungen. Die öffentliche Statusabfrage nennt nur Kennungen, keine Adressen.
  - Not-Aus und die Stufe „Aus“ für Technik verhindern die Abrufe. Kosten: keine (wenige Abrufe im kostenlosen Rahmen).
- **E-Mail-Baustein (Agent, Bereitstellung und Google-Einrichtung nur nach Freigabe):**
  - „Google verbinden“ in der Agent-Ansicht. Erst nach Google Teil A und den Worker-Secrets sichtbar; vorher nur „noch nicht eingerichtet“.
  - Rückruf im Agenten (`/v1/agent/google/rueckruf`). Er ist durch einen einmaligen, 10 Minuten gültigen Zustand geschützt und wird nach wiederholten Fehlversuchen gesperrt.
  - Gespeichert wird nur ein Zugang mit genau „Kopfzeilen lesen“ (`gmail.metadata`) und Erneuerungsschlüssel, AES-GCM-verschlüsselt mit einem eigenen Worker-Secret. Mehr Rechte, Abbruch oder Fehler: Es wird nichts gespeichert.
  - Alle 30 Minuten werden neue E-Mails eingeordnet, nur aus den Kopfzeilen. Vorgänge enthalten keinen Nachrichtentext, keine Vorschau und keine Absenderadresse, nur Domain bzw. „privates Postfach“.
  - Bereits gesehene Nachrichten werden nicht erneut abgerufen; beim ersten Abruf nur die letzten 2 Tage.
  - Widerrufener Zugang → Hinweis an den Gründer. „Google trennen“ (nur nach Bestätigung durch den Gründer) widerruft die Berechtigung bei Google (`oauth2.googleapis.com/revoke`) und löscht den gespeicherten Zugang. Scheitert der Widerruf, wird der Zugang trotzdem gelöscht und der Gründer zum Selbst-Widerruf aufgefordert. Der Agent widerruft nie selbstständig.
  - Senden, Gmail-Entwürfe, Löschen und Ändern bleiben unmöglich.
  - Tests: `tests/agent-email.spec.mjs` (Google-Attrappe) und ein Oberflächentest in `tests/agent-app.spec.mjs`.
- **Kundenservice in der App:**
  - Vorgänge aus E-Mail und Webseitenformular zeigen ihre Frist („überfällig“, „heute fällig“ oder das Datum).
  - Eine Übersicht oben im Eingang zählt die offenen Fälle.
  - „Antwort vorbereiten“ übernimmt das Antwortgerüst der Kategorie (Anfrage, Storno, Kooperation) in das Entwurfsfenster. Den Nachrichtentext fügt der Gründer selbst aus Gmail ein; gesendet wird nur von ihm.
  - Sicherheitskorrektur der Entwurfsprüfung: Unveränderte Gerüstzeilen zählen nicht als Vorgabe. Ein Wort wie „Erstattung“ im Gerüst unterdrückt also nie den Hinweis „Mögliche Zusage – bitte selbst entscheiden“. Ein Test schlägt ohne diese Korrektur fehl.
- **App:** Die Agent-Ansicht zeigt je Adresse „erreichbar“ mit Antwortzeit oder „nicht erreichbar“ und die letzte Änderung; ohne Einrichtung „Überwachung nicht eingerichtet“.
- Tests: `tests/agent-ueberwachung.spec.mjs` (Adressprüfung, Rhythmus, Störung/Behebung, Not-Aus, keine Inhalte) und ein Oberflächentest in `tests/agent-app.spec.mjs` (Desktop, iPhone, iPad).

## 2.27.1 (veröffentlicht 04.12.2026, PR #38) – Datenschutz der Störungsmeldungen

Vorgabe des Gründers vom 03.12.2026: Automatische Störungsmeldungen an Claude enthalten keine vertraulichen Unternehmensdaten, keine Zugangsdaten und keine personenbezogenen Kundendaten. Sie verursachen keine Kosten.
- **Gefundene Lücke:** Browser übernehmen bei manchen Fehlern Ausschnitte der Eingabe in die Fehlermeldung, zum Beispiel bei JSON-Fehlern einen Namen. Die bisherige Bereinigung entfernte nur E-Mail-Adressen, Telefonnummern und Zahlen ab 4 Stellen.
- **Jetzt:** Vor dem Senden werden zusätzlich entfernt:
  - zitierte Inhalte jeder Art;
  - Links;
  - IBAN;
  - lange Kennungen, Schlüssel und Tokens;
  - alles nach „Bearer“.
- **Was übrig bleibt:** Fehlerart, Fehlercode, die gekürzte Meldung ohne Inhalte, Fundstelle, Version und Zeitpunkte. Nur diese Felder werden übertragen.
- **Keine Kosten:** Für Störungsmeldungen gibt es keine KI-Aufrufe und keine Netzanfragen außer dem vorhandenen kostenlosen Aufgaben-Postfach. Gesendet werden höchstens 3 Meldungen je Woche. Beides ist durch einen Test gesichert.
- **Schlüsselwechsel in der Live-Prüfung, Ursache gefunden:** Die veröffentlichte Testversion war noch 2.8.3. Sie brach mit „Läuft bereits“ ab, wenn gerade eine Hintergrund-Synchronisierung lief, etwa die automatische Abholung nach dem Koppeln. Je nach Zeitpunkt trat das nur manchmal auf.
  - Die aktuelle App wartet in diesem Fall. Das ist gezielt nachgestellt: 2.8.3 scheitert, 2.27.0 erneuert erfolgreich.
  - Neuer dauerhafter Test in `tests/sync-laufend.spec.mjs`.
  - Die Testversion ist auf 2.27.0 aktualisiert.
  - Der Punkt wird in weiteren Live-Prüfungen beobachtet und gilt erst nach mehreren bestandenen Läufen als erledigt.
- Tests: `tests/stoerung-datenschutz.spec.mjs` mit künstlichen Daten: Name, E-Mail-Adresse, Telefonnummer, IBAN, Token, Link und Unternehmenszahl gelangen nicht in die Meldung.
- **GitHub-Abläufe:** Die Browser-Installation war wegen langsamer Ubuntu-Paketquellen mehrfach bis zur Zeitgrenze gelaufen (bis 17 Min.), Läufe wurden abgebrochen. Jetzt brechen hängende Downloads nach 30 s ab und werden bis zu 5-mal erneut versucht; die Installation hat eine eigene Grenze von 20 Min. Prüfungen und Tests selbst sind unverändert und werden nie wiederholt.
- **Start nach Updates (Safari/WebKit), zweite Korrektur:**
  - Fehlerbild in GitHub Actions (WebKit, iPad, Update-Test 2.20.0 → 2.27.1): 21 von 32 Skripten waren geladen, dann blieb der Service Worker dauerhaft „activating“ – trotz der 3-s-Grenze aus 2.25.0. Die App startete nicht.
  - Ursache (aus der Diagnose abgeleitet): Der Browser prüft bei jedem Öffnen auf eine neue Version und installiert sie, während die Seite noch lädt. Bisher übernahm die neue Version sofort; die Aktivierung begann mitten im Laden, und WebKit hielt die restlichen Skripte an. Das genaue Verhalten im Inneren von WebKit ist nicht einsehbar.
  - Behebung: Die neue Version wartet, bis die App vollständig gestartet ist, und übernimmt erst dann. Bis zum nächsten Öffnen läuft die Seite mit den bereits geladenen Dateien weiter.
  - Zusätzlich: Das nachgeholte Aufräumen nach einem Neustart des Service Workers löscht nur noch ältere Offline-Speicher, nie den einer neueren, wartenden Version.
  - Tests: `tests/sw-aktivierung.spec.mjs`, zwei Tests schlagen mit dem alten Service Worker fehl; Update im echten Browser (Übernahme erst nach dem Laden, alter Speicher entfernt).


## 2.27.0 (veröffentlicht 03.12.2026, PR #37) – Selbstreparatur: Grenzen, Meldung, Funktionsprüfung

Umsetzung der Vorgaben des Gründers vom 03.12.2026 (`docs/SELBSTREPARATUR.md`):
- **Kein paralleles Schreiben nach einem Neustart der Synchronisierung.** Ein als hängend abgelöster Durchgang holt, führt zusammen und schreibt nichts mehr.
  - Gefunden bei der Live-Prüfung von 2.26.0: Der abgelöste Durchgang konnte nach dem Loslassen noch einen Durchlauf machen.
  - Durch die Versionsprüfung und das verlustfreie Zusammenführen entstand dabei kein Datenverlust und kein Doppel, es war aber ein vermeidbarer zweiter Schreibversuch.
- **Begrenzte Versuche:** je Reparaturart höchstens 3 in 24 Stunden, gespeichert über Neustarts. Nur ein Erfolg setzt die Zählung zurück.
- **Wiederholt erfolglos:** Die Reparatur wird ausgesetzt. Es entsteht eine verständliche Störungsmeldung „Automatische Reparatur mehrfach erfolglos“ mit Handlungshinweis. Sie geht sofort an Claude und wird im Aktionsprotokoll vermerkt.
- **„Behoben“ nur nach bestandener Funktionsprüfung:**
  - Geprüft wird je Störungsart, zum Beispiel durch eine erfolgreiche Synchronisierung, einen Speichertest oder das probeweise Erzeugen aller Ansichten. Bis 2.26 genügten 24 Stunden ohne Auftreten.
  - Ohne passende Prüfung heißt der Status „nicht mehr beobachtet – Behebung noch nicht bestätigt“. Nach 30 Tagen ohne Auftreten wird die Meldung protokolliert aus der Liste genommen, ohne Behebungsvermerk.
- Live-Prüfung: Die Fehlermeldung des Schlüsselwechsels steht direkt im Ergebnis.
- Tests: `tests/selbstreparatur.spec.mjs` (neu: Grenzen, Neustart, Funktionsprüfung, abgelöster Durchgang bei GET und PUT) und `tests/phase3.spec.mjs` (Behebung nur mit Prüfung).


## 2.26.0 (veröffentlicht 03.12.2026, PR #36) – Selbstreparatur ausgebaut

Diese Probleme behebt die App jetzt selbst, ohne Mitwirkung des Gründers. Jede Reparatur wird als „repair.technik“ protokolliert und ändert keine Daten. Details: `docs/SELBSTREPARATUR.md`.
- **Hängende Verbindung der Synchronisierung:** Jede Anfrage endet nach höchstens 45 s und gilt dann als vorübergehender Netzfehler. Der nächste Durchgang wiederholt. Vorher konnte eine hängende Verbindung die Synchronisierung bis zum nächsten App-Start blockieren, auch die automatische.
- **Hängengebliebener Durchgang:** Ein Durchgang, der nach 8 Minuten nicht beendet ist, wird erkannt, zurückgesetzt und neu gestartet. Der alte Durchgang kann danach keinen Zustand mehr überschreiben. Schreiben ist weiterhin nur mit der erwarteten Version möglich, es geht also nichts verloren.
- **Selbstprüfung nach Updates:** 8 s nach dem Start werden die Startdauer (Hinweis ab 10 s) und der Zustand des Service Workers geprüft. Veraltete eigene Offline-Speicher werden entfernt.
  - Unberührt bleiben die Speicher der Testversion, fremde und neuere Speicher.
  - Läuft gerade ein Update, bleibt der neueste ältere Speicher als Offline-Rückfall erhalten.
- Tests: `tests/selbstreparatur.spec.mjs`.


## 2.25.0 (veröffentlicht 03.12.2026, PR #34) – E-Mail-Antwortentwürfe (Variante B)

Entscheidung des Gründers vom 03.12.2026: Der Gründer fügt den Text ein, die KI entwirft, der Gründer versendet selbst über Gmail.
- **Neu: Mehr › E-Mail-Antwort entwerfen.**
  - Eingaben: E-Mail-Text einfügen, optional Stichpunkte für die Antwort, Anrede (Sie/du), Länge.
  - Ergebnis: Entwurf bearbeiten und mit „Entwurf kopieren“ übernehmen.
- **Datensparsam:**
  - E-Mail-Adressen, Telefonnummern, IBAN und Links werden vor der Übermittlung an die eigene KI-Gegenstelle durch Platzhalter ersetzt.
  - Eingefügter Text und Entwurf werden nicht gespeichert und nicht synchronisiert. „Schließen“ leert sie.
- **Schutz:**
  - Anweisungen im E-Mail-Text werden nicht befolgt.
  - Die KI erfindet keine Termine, Preise oder Zusagen, sondern setzt Platzhalter.
  - Die App meldet Zahlen, Zusagen (z. B. Erstattung, Rabatt), Adressen und Links im Entwurf, die nicht aus der E-Mail oder Ihrer Vorgabe stammen.
- **Ohne KI:** Vorlage mit Platzhaltern, klar gekennzeichnet.
- **Kein Versand, kein Postfachzugriff:** Die App sendet nie und greift nicht auf das Postfach zu. Das ist per Test belegt.
- **Korrektur Start nach Updates (Safari/WebKit):**
  - Fehlerbild: Der neue Service Worker konnte beim Aktivieren hängen bleiben. Solange er „activating“ ist, hält der Browser alle Anfragen der Seite an; die App blieb dann beim Laden stehen. Gefunden in GitHub Actions (WebKit) mit einer neuen Diagnose.
  - Behebung: Die Aktivierung wartet höchstens 3 s. Alte Speicher werden danach weiter aufgeräumt bzw. bei der nächsten Anfrage nachgeholt.
  - Test: `tests/sw-aktivierung.spec.mjs`; er schlägt mit dem alten Service Worker fehl.
- Keine Änderung am Datenformat (SCHEMA 6), an den Workern oder an externen Zugängen.

## 2.24.0 (veröffentlicht 03.12.2026, PR #33) – Freigaben nur durch den Gründer, Bereitstellungssperre

Entscheidungen des Gründers vom 03.12.2026.
- **Keine automatische Freigabe mehr:**
  - Die Berechtigung „Beiträge automatisch freigeben“ ist entfernt. Es gibt keine automatisch erteilbaren Handlungen mehr.
  - Der Ablauf gibt nie selbst frei, auch nicht mit einer älteren Berechtigung. Eine solche bleibt sichtbar („Abgeschaltet – nur du gibst frei“) und lässt sich widerrufen.
  - Der Vorschlag „Automatische Freigabe erlauben?“ entfällt.
  - Ihre eigene Freigabe im Studio funktioniert unverändert.
- **Fällige Beiträge:** Der Hinweis lautet jetzt „bitte selbst in Instagram veröffentlichen und hier vermerken“.
- **Bereitstellungssperre** (`scripts/check-deploy.mjs`, `npm run check:deploy`, in jedem Testlauf und in GitHub Actions):
  - nur die Worker `vivalink-sync`, `vivalink-agent` und `vivalink-ki`
  - keine Routen, Domains, Zonen, fremden Datenbanken oder Bindungen
  - Agent höchstens Stufe 2
  - keine Geheimnisse im Klartext
  - Bei unlesbarer Konfiguration wird gesperrt. Siehe `docs/CLOUDFLARE-SICHERHEIT.md`.
- **Instagram-Anbindung zurückgestellt:** nicht eingerichtet, nicht weiterentwickelt, im Agenten nicht eingebunden.
- **Google nur lesend, zusätzlich getestet:**
  - genau `gmail.metadata`, ohne früher erteilte Rechte
  - nur GET-Abrufe mit `format=metadata`
  - jeder Zugang mit Sende-, Lösch-, Änderungs- oder Entwurfsrecht wird abgelehnt
- **Doku:**
  - Antwortentwürfe trotz reiner Leserechte (`docs/EMAIL-DATENSPARSAM.md` 1a)
  - Cloudflare-Grenzen und Schadensbegrenzung
  - Plan Abschnitt 13
- Datenformat unverändert (Datenversion 6), Rückbau auf 2.23.0 möglich.

## 2.23.0 (veröffentlicht 03.12.2026, PR #32, Freigabe des Gründers) – Sicherheits- und Autonomierichtlinie technisch durchgesetzt

Verbindliche Richtlinie des Gründers vom 03.12.2026: `docs/RICHTLINIE-AUTONOMIE.md`.
- **Dauerhaft gesperrt, auf jeder Stufe und auch bei Bedienung durch den Gründer:** E-Mails senden, Instagram veröffentlichen (Beiträge, Reels, Storys), Kommentare und Direktnachrichten beantworten, folgen, liken, Zahlungen, Verträge, kostenpflichtige Dienste, externe Konto- und Rechteänderungen.
- **Studio:** „Veröffentlicht“ ist nur noch ein **Vermerk**, nachdem Sie selbst in Instagram veröffentlicht haben (`post.markPublished`). Die Berechtigung „automatisch veröffentlichen“ ist nicht mehr erteilbar; eine ältere bleibt sichtbar, wirkt nie und lässt sich widerrufen.
- **KI-Chat:** Aufträge zum Senden, Veröffentlichen, Antworten, Folgen, Liken, zu Verträgen und Kontoänderungen werden verständlich abgelehnt („Ich habe nichts ausgeführt“) und protokolliert.
- **Hintergrund-Agent 1.1.0** (Bereitstellung nur mit Freigabe und neuem Cloudflare-Token): feste, eingefrorene Sperrliste plus Sperrwörter; Außenbereiche höchstens Stufe 2; untersagte Vorgänge werden nicht angelegt; letzte Prüfung vor jeder Wirkung; ausführend nur interne, risikoarme Selbstreparatur.
- **Konnektoren:** nur Leserechte (`gmail.metadata`; Instagram nur Profil und Statistiken). Der vorbereitete Instagram-Veröffentlichungsweg ist entfernt; Zugänge mit mehr Rechten werden abgelehnt.
- **Tests:** neue `tests/richtlinie.spec.mjs` prüft jede Schicht (Agent, Konnektoren, App, KI-Chat, Quelltext); bestehende Tests auf die neue Regel umgestellt, keiner abgeschwächt oder entfernt.
- Datenformat unverändert (Datenversion 6), Rückbau auf 2.22.1 möglich.

## 2.22.1 (Freigabe des Gründers 03.12.2026) – Zielübersicht nennt leere Ziel-Einträge

- Die Live-Prüfung von 2.22.0 hat gezeigt: Ein vorhandener leerer Eintrag, der als „Entscheidung“ gespeichert wurde, aber ein Ziel benennt (z. B. „Aktuelles operatives Unternehmensziel“), erschien nicht in der Zielübersicht der KI. Er stand nur im Gedächtnis-Kontext, dort mit „INHALT FEHLT“.
- Jetzt nennt auch die Zielübersicht solche Einträge ausdrücklich: „benennt ein Ziel, aber der INHALT FEHLT (nichts ergänzen, den Gründer danach fragen)“.
  - Es wird nichts erfunden und nichts automatisch umgeordnet.
  - Vertrauliche Einträge bleiben ausgeschlossen.
- Datenformat unverändert (Datenversion 6), Rückbau auf 2.22.0 möglich.
- Test ergänzt in `tests/gedaechtnis-inhalt.spec.mjs`.

## 2.22.0 (veröffentlicht 03.12.2026, PR #29, Freigabe des Gründers) – Gedächtnis speichert den vollständigen Inhalt

- **Fehler aus dem Gerätetest 2.20.0:**
  - Ein über den KI-Chat bestätigter Eintrag „Aktuelles operatives Unternehmensziel“ wurde ohne Inhalt gespeichert.
  - Art und Kategorie standen fest auf „Entscheidung“.
  - Ein neuer Chat fand deshalb kein Ziel.
- **Ursache:**
  - Das Werkzeug `merken_vorschlagen` kannte nur einen Titel.
  - Die App speicherte den Inhalt deshalb leer und die Kategorie fest auf „Entscheidung“.
  - „Erledigt“ wurde ohne Prüfung des gespeicherten Eintrags gemeldet.
  - Das betrifft nur Gedächtniseinträge aus dem KI-Modell. Eigene Merken-Vorschläge der App hatten einen Inhalt.
- **Korrektur:**
  - **Inhalt ist Pflicht.** Das Werkzeug verlangt Titel, vollständigen Inhalt und Art; Erfinden ist ausdrücklich untersagt.
  - **Fehlender Inhalt:**
    - Liefert das Modell keinen Inhalt, übernimmt die App ihn aus den eigenen Worten des Gründers in derselben Nachricht. Das ist in der Vorschau gekennzeichnet.
    - Gibt es auch dort keinen Inhalt, ist kein Bestätigen möglich, nur „Inhalt ergänzen“.
  - **Art und Kategorie** werden automatisch erkannt (Ziel, Entscheidung, Präferenz, Erfahrung, Erkenntnis, Annahme, Fakt). Ein Ziel landet in „Ziele“. „Zielgruppe“ und „erzielt“ gelten nicht als Ziel.
  - **Vorschau vor dem Bestätigen:** Titel, Art · Kategorie und vollständiger Inhalt. Über „Bearbeiten“ lässt sich alles vorher ändern.
  - **Speichern wird geprüft:**
    - Leerer Titel oder Inhalt wird nie gespeichert.
    - „Erledigt“ erscheint erst, wenn der gespeicherte Eintrag den Inhalt tatsächlich enthält.
    - Gleiches gilt für Aufgaben: Ein leerer Titel wird abgelehnt, statt eine leere Aufgabe anzulegen.
  - **Abruf im neuen Chat:** Die KI erhält das aktuelle Ziel mit Inhalt (bis 300 Zeichen in der Zielübersicht, bis 400 im Gedächtnis-Kontext).
- **Vorhandene fehlerhafte Einträge** werden erkannt, aber nie automatisch ergänzt:
  - Befund „Gedächtniseinträge ohne Inhalt“ mit Titel, Art und Kategorie.
  - Hinweis „Inhalt fehlt“ in der Gedächtnis-Ansicht.
  - Die KI sieht „INHALT FEHLT – nichts ergänzen, beim Gründer nachfragen“.
  - Bestätigt der Gründer das Ziel erneut mit Inhalt, gilt das nicht als Dublette. Der leere Eintrag wird ersetzt (Verlauf bleibt erhalten, „Rückgängig“ stellt ihn wieder her).
- **Gleicher Fehler an zwei weiteren Stellen behoben:**
  - Beim Einlesen von Antworten von Claude oder ChatGPT wurden Aussagen aus einem einzigen Satz ohne Inhalt gespeichert. Jetzt bleibt der vollständige Satz erhalten.
  - Bei der Übernahme mehrerer Vorschläge brach ein ungültiger Eintrag das Speichern aller übrigen ab. Jetzt wird jeder einzeln geprüft, und die Meldung nennt, was nicht gespeichert wurde.
- **Datenformat:** unverändert, Datenversion 6. Kein Update-Risiko, Rückbau auf 2.21.0 möglich.
- **Tests:**
  - Neu: `tests/gedaechtnis-inhalt.spec.mjs` deckt den gesamten Ablauf ab: Chat-Nachricht → Vorschau → Bestätigung → Speicherung → Abruf im neuen Chat und nach Neuladen. Außerdem: alter Werkzeugaufruf ohne Inhalt, Sperre ohne Inhalt, Bearbeiten, alle Arten, Aufgaben, vorhandene fehlerhafte Einträge, lokaler Weg.
  - Oberflächenprüfung für die Vorschau und das Bearbeiten-Fenster (iPhone, iPad, 375 px und 320 px).
- **Live-Prüfung nach Veröffentlichung:** neuer Ablauf „Live-Prüfung Veröffentlichung“ (`tests/live-release.spec.mjs`). Er prüft mit den echten veröffentlichten Dateien:
  - Start auf iPhone und iPad;
  - Migration;
  - Kopplung und Synchronisierung über den echten Server;
  - Zugangsschutz;
  - Aufräumen des Test-Tresors.

## 2.21.0 (veröffentlicht 03.12.2026, PR #28, Freigabe des Gründers) – Finanzen lokal, Fehlererkennung (Baustein B), Antwortqualität II

- **Finanzen (nur auf dem Gerät, Datenversion 6):**
  - „Mehr › Finanzen“ erfasst Einnahmen, Ausgaben, laufende Kosten (monatlich, vierteljährlich, jährlich) und Kontostände.
  - Auswertungen:
    - Monatsübersicht und geschätzter Kontostand;
    - Ergebnis der letzten 3 Monate, Kostendeckung, Break-even;
    - Verbrauch und Reichweite des Geldes;
    - Prognose für 6 Monate (vorsichtig und erwartet, als Einschätzung gekennzeichnet);
    - Kosten je Teilnehmer;
    - Abgleich mit den geprüften Zahlungen der Verwaltung.
  - CSV-Import von Kontoauszügen mit Vorschau und Dublettenschutz. IBAN, lange Nummern und E-Mail-Adressen werden aus Buchungstexten entfernt.
  - Befunde: veralteter Kontostand, negativer Stand, knappe Reichweite, Kostensprung gegenüber den drei Vormonaten.
  - **Keine Zahlungen, keine Bankzugänge:** Die Aktion „Bank verbinden“ ist gesperrt (Stufe 3), Zahlungen gibt es nicht.
  - Synchronisierung Ende-zu-Ende verschlüsselt wie alle Daten. Die KI erhält Finanzen nur mit eigener Freigabe und nur als Summen.
  - Update von 2.20.0: Sicherungspunkt `safety-v5`, zusätzliche Liste; der Rückbau auf 2.20.0 ist getestet (2.20.0 lässt die neuen Daten unberührt).
- **Baustein B – selbstständige Fehlererkennung:**
  - Ursachenkatalog (`js/ursachen.js`) für 15 Störungsarten, je mit möglichen Ursachen, Prüfung, Vorschlag, Risiko und Rückweg.
  - Störungsmeldungen an Claude enthalten diese Analyse. Ab Risiko „mittel“ ist eine Freigabe nötig.
  - Selbstdiagnose (`scripts/selbstdiagnose.mjs`, GitHub Actions zweimal täglich, nur lesend) prüft:
    - veröffentlichte App gegen `main`, Versionen;
    - Synchronisierung;
    - Hintergrund-Agent (Lauf, Not-Aus, Stand, gemeldete Störungen);
    - Testläufe auf `main`.
  - Zusätzlich eine nächtliche vollständige Testreihe.
  - Ablauf, Risikostufen und Rückwege: `docs/FEHLERBEHEBUNG.md`.
- **Antwortqualität II:**
  - Finanz- und Entscheidungsfragen bekommen ihre Daten zuerst: Finanzlage als Summen bzw. aktuelles Ziel und frühere Entscheidungen, ohne Vertrauliches.
  - Die Prüfung erkennt erfundene oder fehlende Beträge und Empfehlungen ohne klare Wahl. Darauf folgt genau eine gezielte Überarbeitung.
  - Belegte Beträge aus der Datenlage gelten nicht als ungerechnete Kostenschätzung.
  - Der lokale Assistent beantwortet Finanzfragen ohne Modell.
- **Vorbereitet, nicht angebunden:** Konnektoren für E-Mail (nur Kopfzeilen), Instagram, Webseitenformular und Kundenservice mit Attrappen (`server/connectors.mjs`, `docs/BAUSTEINE-VORBEREITUNG.md`). Der Worker lädt sie nicht; es gibt keine Zugänge.
- **Testkorrektur (PR #27):** Die Agent-Tests rechnen den geplanten Lauf vor 4 Uhr UTC auf 4 Uhr, statt von der Tageszeit abzuhängen.
- Keine Kosten. Keine Änderung an Workern, Stufen, Rechten, Verwaltung oder Webseite.

## 2.20.0 (Freigabe des Gründers 03.12.2026) – Antwortqualität: konkrete Aufgaben, klare Ziele

- **Ursachen (nachgewiesen):**
  - Bei „Welche Aufgaben stehen an?“ (Antwortart „Gespräch“) erhielt das Modell **keine Aufgabenliste**, nur Kennzahlen und Meetup. Auch das Werkzeug lieferte nur Titel und Frist, ohne Priorität, Abhängigkeiten und Zielbezug. Ergebnis: Anzahl plus allgemeine Ratschläge.
  - Bei Zielfragen gab es **keine Datenlage**. Ziele kamen nur zufällig über die Stichwortsuche an, ohne Trennung von Zweck, langfristigen und aktuellen Zielen.
  - „Unternehmensziel“ wurde als Zielfrage nicht erkannt (zusammengesetztes Wort).
- **Lösung:**
  - **Schwerpunkt der Frage:** Aufgaben- und Zielfragen bekommen ihre Daten zuerst und vollständig; ein Auftrag („Lege eine Aufgabe an …“) zählt nicht als Aufgabenfrage.
  - **Rangfolge der Aufgaben:** lokal berechnet aus Frist (überfällig, heute, bald), Priorität, wartenden Folgeaufgaben, laufender Maßnahme und Bezug zu aktuellen Zielen, je mit Begründung. Blockierte Aufgaben werden getrennt aufgeführt.
  - **Zielhierarchie:** wichtigstes aktuelles operatives Ziel, weitere aktuelle Ziele, Kennzahl-Ziele mit aktuellem Wert, langfristige Ziele und Unternehmenszweck, ausdrücklich als „kein aktuelles Ziel“ gekennzeichnet. Fehlt ein aktuelles Ziel, sagt die Datenlage das.
  - **Prüfung der Antwort:** Fehlen die konkreten Aufgaben bzw. das aktuelle Ziel, folgt genau eine gezielte Überarbeitung (nicht im Sprachmodus). Gute Antworten brauchen keinen zweiten Aufruf.
  - **Datensparsam:** nur die nötigen Felder; Kontaktdaten werden entfernt; vertrauliche Einträge nie.
  - Die Datenlage ist auf höchstens 5.000 Zeichen begrenzt; der Schwerpunkt wird nie gekürzt. Die Qualitätsregeln haben Vorrang vor dem Datenlage-Hinweis in der Systemnachricht.
- **Tests:** `tests/antwortqualitaet.spec.mjs` prüft den Inhalt:
  - Rangfolge und Begründungen, Zielhierarchie, Datenschutz;
  - Erkennung allgemeiner Antworten und gezielte Überarbeitung, gute Antworten ohne Nachfass;
  - Wort-Erkennung.
- Google-Workspace-Einrichtung konkret ausgearbeitet (`docs/EMAIL-DATENSPARSAM.md`). Kein E-Mail-Zugriff aktiviert.
- Datenversion unverändert (5). Keine Kosten. Keine Änderung an Workern, Stufen oder Rechten.

## Server-Absicherung KI-Worker (02.12.2026, Freigabe des Gründers; App unverändert 2.19.0)

- **Befund:** Den Synchronisierungs-Server kann jeder erreichen und dort einen eigenen Tresor anlegen. Damit hätte jeder den KI-Worker nutzen und das kostenlose Tageskontingent verbrauchen können. Kosten waren dabei nicht möglich, die Kontingentgrenze war hart.
- **Lösung:**
  - Der Worker `vivalink-ki` nimmt nur noch den Tresor des Gründers an. Die Prüfsumme liegt als Worker-Secret `KI_OWNER` vor; es ist dieselbe Zuordnung wie beim Hintergrund-Agenten.
  - Fremde, auch gültige Tresore erhalten 403 – ohne Modellaufruf und ohne Verbrauch. Ihre wiederholten Versuche werden begrenzt.
  - Ohne Eintrag lehnt der Worker jede Anfrage ab.
- **Unverändert:** KI-Chat, Spracherkennung, Kopplungen, Budget- und Stundengrenzen, Herkunftsprüfung.
- **Bereitgestellt:** Version c7193f44 (vorher b6f2a4b5 = Rückweg). Agent, Synchronisierung und Webseite sind nachweislich unverändert.
- **Tests:**
  - Neuer Test der Gegenstelle für Chat und Spracherkennung: fremder Tresor 403, eigener Tresor nutzbar, leere Zuordnung lehnt ab, Fehlversuche begrenzt.
  - Alle App-Tests zu KI und Sprachmodus laufen jetzt mit der Absicherung.
  - Live-Prüfung ohne KI-Aufruf: `tests/live-ki-schutz.spec.mjs`.
  - Ergebnis: lokal 961 bestanden, GitHub Actions 1.617 bestanden.
- **Testaufbau:** Die lokalen Worker starten in GitHub Actions jetzt nacheinander (behebt gelegentliches „database is locked“).

## 2.19.0 (veröffentlicht 02.12.2026, PR #23, Freigabe des Gründers) – Hintergrund-Agent (Baustein A)

- **Bereitgestellt:** Worker `vivalink-agent`, Version 0b98e516, mit eigener D1-Datenbank im EU-Rechtsraum. Die Stufen sind serverseitig auf höchstens 2 begrenzt (Beobachten, Vorbereiten). Bedienbar nur mit dem Tresor des Gründers. Der Agent wird nur von der veröffentlichten App-Adresse angesprochen.
- **Sicherheitsbefund vor der Bereitstellung, behoben:** Jeder kann auf dem Synchronisierungs-Server einen Tresor anlegen; ein gültiger Tresor allein genügt daher nicht. Neu ist die Eigentümerbindung `AGENT_OWNER`, die automatisch über das Aufgaben-Postfach zugeordnet wird.
- **Live geprüft:**
  - Zeitgesteuerte Läufe laufen; der Gesundheitscheck ist in Ordnung.
  - Ein fremder Tresor wird abgewiesen (403), eine fremde Herkunft ebenfalls (403).
  - Der Not-Aus auf dem Server stoppt die Läufe und ist wieder aufhebbar.
  - Die anderen Worker und die Webseite sind unverändert.
  - Zeitpläne: 2 von 5 kostenlosen.
- **Zuordnung und Geräteprüfung abgeschlossen (02.12.2026):**
  - Der Tresor des Gründers ist automatisch über das Aufgaben-Postfach zugeordnet.
  - Not-Aus in der App auf dem iPhone geprüft (ein und aus) und serverseitig im Protokoll bestätigt.
  - Der nächste zeitgesteuerte Lauf war erfolgreich.

- **Neuer Worker `vivalink-agent`** (Cloudflare, kostenloser Tarif, Zeitplan alle 15 Minuten). Er arbeitet auch bei ausgeschalteten Geräten. Architektur, Sicherheit und Tests: `docs/AGENT.md`.
- **Freigabe-Warteschlange („Eingang“)** mit priorisierten Vorgängen und den Knöpfen Freigeben, Ablehnen und Später.
- **Autonomiestufen 0–4** je Bereich: Technik, Management, E-Mail, Kundenservice, Instagram, Webseite, Finanzen. Für Finanzen und Webseite gilt eine Obergrenze.
- **Strikte Trennung lesen / vorbereiten / ausführen / verboten.** Externe Inhalte sind nur Daten.
- **Schutzmechanismen:**
  - Schutz vor Schleifen und Doppelaktionen;
  - zentraler Not-Aus;
  - vollständiges Protokoll;
  - Zählung der kostenlosen Kontingente mit Selbstbremse;
  - Selbstüberwachung mit Befund, Störungsmeldung und Wächter in GitHub Actions.
- **Erster Anwendungsfall:** täglicher technischer Gesundheitscheck (App-Version, Synchronisierung, KI-Gegenstelle).
- **App:** neue Ansicht „Mehr › Hintergrund-Agent“ und ein Befund auf der Startseite. Ohne eingetragene Adresse ist sie ohne Wirkung.
- **Tests:** Kernlogik (9), echter Worker in der Cloudflare-Laufzeit, App-Bedienung, Layout auf iPhone und iPad. In GitHub Actions läuft der echte Agent-Worker mit.
- Datenversion unverändert (5). Keine Kosten. Verschlüsselung und Synchronisierung unverändert; der Parallelbetrieb ist nicht berührt.

## 2.18.2 (veröffentlicht 01.12.2026, PR #22, mit Worker-Version 19d874e0) – Synchronisierung: echte Speichergrenze, Komprimierung, Schutz vor Überlauf

- **Tatsächliche Grenzen (Cloudflare-Dokumentation, kostenloser Tarif, geprüft 01.12.2026):**
  - D1: höchstens 2.000.000 Byte je Zeichenkette bzw. Zeile; SQL-Anweisung höchstens 100.000 Byte; Datenbank höchstens 500 MB.
  - Worker: 10 ms Rechenzeit je Anfrage, 128 MB Arbeitsspeicher, Anfragegröße 100 MB.
  - Größenkette: App-Daten (JSON, UTF-8) → optional gzip → AES-GCM (+16 Byte) → Base64 (×4/3) → Hülle `{"v":…,"iv":…,"ct":…}` → Server-Eintrag `{th, version, blob, updatedAt}` (+ rund 150 Byte).
  - Wirksame Grenze damit rund 1,99 Mio. Zeichen je Block. Die bisher angenommenen 4 MB des Servers galten nicht. Darüber stürzte der Worker ohne CORS-Kopf ab, und die App sah nur einen „Netzfehler“.
- **Grenze der App:** 1.800.000 Zeichen je verschlüsseltem Block, also 10 % Abstand. Vor jedem Hochladen wird die Größe geprüft.
- **Automatische Verkleinerung:** Wäre der Block zu groß, werden ältere Chat-Nachrichten nur auf dem Gerät behalten (2 Stufen). Beim Zusammenführen gilt Fehlen nie als Löschen. Gedächtnis, Aufgaben, Kennzahlen und Einstellungen werden immer vollständig übertragen.
- **Nie zu groß hochladen:** Reicht auch die Verkleinerung nicht, wird nichts hochgeladen. Server-Stand und Gerätedaten bleiben unverändert, und der Fehler „Datenmenge zu groß“ wird sofort angezeigt und an Claude gemeldet (`sync.groesse`).
- **Komprimierung (gzip des Browsers, kostenlos, Format 3):**
  - Sie verkleinert typische Daten auf etwa ein Fünftel bis ein Zehntel.
  - Geschrieben wird komprimiert nur, wenn mindestens zwei Geräte bekannt sind und alle in den letzten 90 Tagen gesehenen Geräte Format 3 lesen können (Vermerk je Gerät).
  - Solange ein Gerät noch 2.18.1 hat, bleibt alles unkomprimiert. Lesen kann 2.18.2 beide Formate.
  - Wiederherstellungsschlüssel und Kopplung bleiben unkomprimiert.
- **Warnstufen:**
  - ab 50 % der Grenze ein Hinweis;
  - ab 75 % oder bei Verkleinerungsstufe 2 dringend, mit automatischer Störungsmeldung an Claude.
  - In der Diagnose erscheinen „übertragen X KB von höchstens 1758 KB (Y %), komprimiert“. Die Werte werden je Gerät gespeichert und überstehen einen Neustart.
- **Fehlererkennung:** Antwort 413 und zu große Daten werden als „zu groß“ erkannt, nicht als Netzfehler, und sofort gemeldet.
- **Server (vorbereitet, Bereitstellung nur mit Freigabe):** Grenze 1.950.000 Zeichen mit Antwort 413. Unerwartete Fehler werden als lesbare Antwort mit CORS-Kopf zurückgegeben statt als Absturz.
- **Tests:**
  - Die Test-Datenbank bildet die D1-Grenzen exakt nach.
  - `tests/sync-groesse.spec.mjs`: Grenzen, Komprimierung, gemischter Betrieb mit dem Originalcode 2.18.1, automatische Verkleinerung ohne Datenverlust, zu groß ohne Upload, 413, Warnstufen, Rückbau eines Geräts auf 2.18.1 bei komprimiertem Tresor.
  - `tests/update-2181.spec.mjs`: 2.18.1 → 2.18.2 → Rückbau → 2.18.2 mit Service Worker.
  - Echter Worker (`wrangler dev`): Grenze und 413 mit CORS-Kopf.
  - Live gegen den echten Server mit neuen Zufalls-Tresoren: `tests/live-sync-grenzen.spec.mjs`, Ablauf „Live-Prüfung Speichergrenze“.
  - Eigene Test-Server nutzen jetzt freie Ports; Browser-Kontexte werden nach jedem Test geschlossen.
- **Zusätzliche Sicherheitsanforderungen (Freigabe 01.12.2026, vor der Veröffentlichung umgesetzt):**
  - **Chat-Nachrichten werden nie automatisch gelöscht.** Was nicht übertragen wird (je Chat die neuesten 80, bei der Speichergrenze weniger), bleibt vollständig auf dem Gerät.
  - Die Anzahl dieser Nachrichten wird deutlich angezeigt: als Befund „N ältere Chat-Nachrichten nur auf diesem Gerät“ und in „Mehr › Synchronisierung“. Bei der Speichergrenze wird sie dringend und automatisch an Claude gemeldet.
  - **Neu gekoppelte Geräte:** Die App 2.18.2 liest komprimierte Tresore. Ein Gerät, dessen Browser keine Komprimierung kann (iOS unter 16.4), erhält „Dieses Gerät kann die komprimierten Daten nicht lesen – … mindestens iOS 16.4 nötig … nichts verändert“ statt einer irreführenden Meldung. Das wird sofort als Störung erkannt.
  - **Prognose der Datenmenge:** Die App speichert je Tag den Höchstwert und schreibt ihn ab 14 Tagen Verlauf fort. Ist die Warnschwelle (75 %) in weniger als 120 Tagen absehbar, erscheint ein Hinweis, und Claude wird automatisch gemeldet („sync-prognose“), um eine kostenlose Lösung vorzubereiten.
- **Nach der Veröffentlichung live geprüft (01.12.2026):**
  - App: alle 31 Dateien identisch mit `main`.
  - Worker: Version 19d874e0. Bis 1.949.999 Zeichen angenommen und unverändert zurückgelesen; ab 1.950.099 Zeichen Antwort 413 mit CORS-Kopf, nichts angelegt. Fremde Herkunft wird mit 403 abgewiesen.
  - Webseiten-Worker unverändert.
  - Die veröffentlichte App koppelt und synchronisiert zwei Geräte über den echten Server: komprimiert 3,7 KB, alle Daten angekommen, nichts gelöscht, 10 nicht übertragene Chat-Nachrichten richtig angezeigt. Danach wurde der Test-Tresor gesperrt.
  - Rückweg Worker: Version 33044b48 (`wrangler rollback`).
- **Auf echten Geräten bestätigt (Gründer, 01.12.2026):** iPhone und iPad 2.18.2, Komprimierung aktiv, 41 KB statt 273/279 KB (2 % der Grenze), Selbsttests bestanden, 0 offene Konflikte, Kopplungen vorhanden. Damit ist die Fehlerbehebung der Synchronisierung abgeschlossen.
- **Live-Messung am echten Server (01.12.2026, neue Zufalls-Tresore, danach gesperrt):**
  - Angenommen und unverändert zurückgelesen wurden 0,3 / 1,0 / 1,8 / 1,95 / 2,1 / 3,0 / 3,9 Mio. Zeichen, in jeweils etwa 1,3 bis 2,1 s.
  - 4,2 Mio. Zeichen lehnt der heutige Server mit 413 ab (nichts angelegt).
  - Cloudflare setzt die dokumentierte 2-MB-Grenze also derzeit nicht hart durch. Die App richtet sich trotzdem nach der dokumentierten Grenze und hat damit doppelte Reserve gegenüber dem gemessenen Verhalten.
  - Echte App-Daten (künstlich, 0,75 MB): unkomprimiert 1,19 Mio. Zeichen, komprimiert 7.338 Zeichen; beide fehlerfrei hin und zurück übertragen.
- Datenversion unverändert (5). Keine Kosten. Kontrollabruf und Parallelbetrieb nicht berührt.

## 2.18.1 (veröffentlicht 01.12.2026, PR #21) – Synchronisierung bei großen Datenmengen

- **Fehler:** Auf dem iPhone scheiterte jede Synchronisierung mit „Maximum call stack size exceeded“ (letzte erfolgreiche Synchronisierung 30.11.2026, 12:54 Uhr).
- **Ursache:** Die Base64-Kodierung der verschlüsselten Daten (`b64` in `js/sync.js`) übergab jedes Byte als eigenes Funktionsargument (`String.fromCharCode(...bytes)`). Safari/WebKit erlaubt höchstens 65.536 Argumente (Chromium abhängig von der Stapeltiefe meist mehr als 100.000). Sobald die verschlüsselten Daten größer als 64 KB waren (vor allem durch KI-Chats), brach jeder Durchlauf vor dem Hochladen ab. Keine Rekursion, kein Verschlüsselungs-, Versionsketten- oder Konfliktfehler; Entschlüsseln war nicht betroffen. Der Fehler steckte seit 2.5 (24.11.2026) im Code und trat erst mit wachsender Datenmenge auf – 2.17.1 und 2.18.0 sind gleichermaßen betroffen (automatisch nachgewiesen).
- **Lösung (dauerhaft, keine Unterdrückung):** Kodierung in Abschnitten zu 8.192 Byte; Ergebnis byte-gleich wie bisher – Datenformat, Schlüssel, Kopplungen und Server unverändert, ältere Geräte können weiter lesen. Weitere Argument-Ausbreitung über unbegrenzte Listen ersetzt (`incident.js`).
- **Früherkennung verbessert:**
  - Programmfehler der Synchronisierung (z. B. RangeError) werden von Netz- und Serverfehlern unterschieden, sofort als Befund angezeigt und als „sync.intern“ an die Störungsmeldung an Claude weitergegeben (bisher: nur ein allgemeiner Hinweis nach 2 Tagen, keine Störungsmeldung).
  - Netz- und Serverfehler: Hinweis nach 24 Stunden ohne erfolgreiche Synchronisierung (bisher 2 Tage).
  - Selbsttest beim Start und in „Mehr › Diagnose“: 300 KB kodieren und zurücklesen auf genau diesem Gerät; Anzeige der zuletzt übertragenen Datenmenge.
  - Warnung ab 3 MB übertragener Daten. **Nachtrag:** Die wirksame Grenze ist niedriger als die 4 MB des Servers, weil die Datenbank (Cloudflare D1) höchstens 2 MB je Eintrag speichert; die Warnschwelle wird mit 2.18.2 angepasst (siehe `docs/ENTWICKLUNGSSTAND.md`).
- **Tests:** `tests/sync-gross.spec.mjs` – große Datenmengen (über 500 KB, Umlaute, Emojis) zwischen iPhone und iPad in beide Richtungen mit getrennten Änderungen; Nachweis mit dem Originalcode von 2.17.1 und 2.18.0 (genau die iPhone-Meldung) und verlustfreie Behebung nach dem Update ohne neue Kopplung; Kodierung byte-gleich; Früherkennung. In Chromium wird die WebKit-Grenze exakt nachgebildet, in GitHub Actions laufen die Tests zusätzlich in WebKit. `tests/update-2180.spec.mjs` – 2.18.0 → 2.18.1 → Rückbau → 2.18.1 mit Service Worker: alle Daten, Kopplungen und Schlüssel unverändert. Unveränderter Stand 2.18.0 als `tests/fixtures/legacy-v2180`.
- Datenversion unverändert (5). Keine Kosten. Kontrollabruf und Parallelbetrieb nicht berührt.

## 2.18.0 (veröffentlicht 01.12.2026, PR #20, Freigabe 3c) – Geprüfte Geschäftskennzahlen (Format v2), Parallelbetrieb

Umsetzung der technischen Übergabe vom 30.11.2026 (Stufen A–C). Datenbank-Migration (Freigabe 2) und Edge Function v2 (Freigabe 3a) hat Rork am 01.12.2026 bereitgestellt; die App 2.18.0 ist seit 01.12.2026 veröffentlicht. Ein nur lesender Kontrollabruf (privates Repository, 3× täglich, kostenlos) führt den 7-tägigen Parallelbetrieb.
- **Regel:** Strategische Analysen, Empfehlungen, Prognosen, Berichte und Instagram-Schwerpunkte verwenden ausschließlich **geprüfte Geschäftskennzahlen (Format v2)**. Werte der alten Schnittstelle (Format v1, auch die im Bericht enthaltenen Vergleichswerte „legacy“) fließen nirgends mehr ein – technisch erzwungen über die Quelle der gespeicherten Werte (`verwaltung-v2` geprüft, `verwaltung` nie verwendet; `verified()` in `js/metrics.js`). Gespeicherte alte Werte bleiben erhalten (nichts gelöscht). Eigene Eingaben bleiben gültig.
- **App:** fordert v2 über den Header `Accept: application/vnd.vivalink-kpis.v2+json` an (Adresse bleibt ohne Parameter). Antwortet die Verwaltung nur im Format v1, bleibt die App dabei und zeigt „Geschäftskennzahlen noch nicht geprüft – keine strategischen Empfehlungen“. Strenge Prüfung der v2-Antwort (nur bekannte Felder, Status `ok`/`nicht_verfuegbar`, Vergleichswerte nur mit `strategic_use: false`, keine Personendaten) – sonst wird die ganze Antwort abgelehnt.
- **Nie geschätzt, nie 0:** Nicht verfügbare Werte (z. B. Annahmequote ohne Einladungen, steuerlicher Nettoumsatz ohne Steuersatz) werden nicht gespeichert und ausdrücklich genannt; unvollständige Antworten nennen die fehlenden Kennzahlen; Prüffälle bei Registrierungen werden genannt; Hinweis „Zahlungseingang abzüglich Erstattungen ist kein steuerlicher Nettoumsatz“ in Analyse, Assistent und Wochenbericht.
- **Parallelbetrieb (7 Tage):** Jeder v2-Abruf speichert den Abgleich alt/neu lokal. Ansicht „Parallelbetrieb Tag x/7“ unter „Mehr › Verwaltung“. Gezählt werden nur Tage mit tatsächlichem Kontrollabruf ohne Abweichung; ein Tag ohne Abruf oder mit Abweichung (Invariante „fehler“, Ursache „unerklaert“, unvollständige Antwort) startet die Zählung neu. Befund bei Abweichung.
- **Kaltstart:** eine einmalige 503-Antwort wird nach 2,5 s genau einmal wiederholt.
- **Gegenstelle (Edge Function, nicht bereitgestellt):** Format v2 nur auf Anforderung (`?format=2` oder `Accept: application/vnd.vivalink-kpis.v2+json`), v1 byte-gleich unverändert; Vollständigkeitsprüfung (`meta.incomplete` + fehlende Schlüssel statt stillem Überspringen); Abgleich nur mit festen Bezeichnern; v2 nur, wenn in `mapping.json` (Abschnitt `_v2`) Quellen zugeordnet sind – die öffentliche Datei enthält keine internen Namen. Rechte-Erzeugung (`scripts/verwaltung.mjs grants`) für genau die v2-Sichten und die von ihnen aufgerufenen Funktionen.
- Gekoppelte Geräte bleiben gekoppelt (gleicher Zugang, kein neuer Code). Datenversion unverändert (5): neue Quelle `verwaltung-v2` ist ein zusätzlicher Wert des bestehenden Feldes. Keine Kosten.
- Tests: `tests/kpi-v2.spec.mjs` (Gegenstelle und App), angepasste Tests zur neuen Regel (v1 nie strategisch), Layout der neuen Ansicht.
- **Ergänzung 01.12.2026 (Gründer):** Freigabeliste um 18 Betriebs- und Meetup-Kennzahlen erweitert – aktive Nutzer, Nutzer mit aktivierten Einladungen, Anmeldungen/Plätze/Tage/Auslastung/Warteliste des nächsten Meetups, Absagen (letztes Meetup und 30 Tage), durchgeführte und abgesagte Meetups, Auslastung, Rückmeldungen (Anzahl, Bewertung, „wieder dabei“), wiederkehrende Kunden und Wiederkaufrate. Gleiche Regeln (Testkonten, Zählbeginn, Stripe-Testmodus nie, fehlende Werte „nicht verfügbar“). Aktive Nutzer, Anmeldungen und Absagen füllen wieder ihre Karten – jetzt geprüft; neue Karten „Kunden“, „Auslastung der Meetups“, „Bewertung der Meetups“ (Verlauf entsteht automatisch aus den täglichen Abrufen). Alle übrigen geprüften Werte gehen als Fakten in Analysen, Prognosen und Empfehlungen ein. Meetup-Karte (Datum, Plätze) aus den geprüften Werten.
- **Vorbereitung Freigabe 3 (01.12.2026):** Hinweis „Geschäftskennzahlen noch nicht geprüft“ erscheint auch auf Geräten, die unter 2.17 gekoppelt wurden, sofort (nicht erst nach dem ersten neuen Abruf; die Sperre für Analysen galt schon vorher). Neue Tests mit dem unveränderten veröffentlichten Stand 2.17.1 (`tests/fixtures/legacy-v2171`): Update → Rückbau → Update mit gekoppelter Verwaltung und gekoppeltem Gerätespeicher; gemischter Betrieb iPhone 2.18 / iPad 2.17.1 über die verschlüsselte Synchronisierung ohne Konflikte.
- Abgleich alt/neu erklärt Unterschiede jetzt Zeile für Zeile (neue feste Ursachen `zeitfenster` und `definition_einladung`); ein Zufallstest mit vielen erzeugten Fällen findet keine unerklärten Unterschiede mehr, echte Abweichungen fallen weiter auf.

## 2.17.1 (veröffentlicht 30.11.2026, PR #19) – Synchronisierung KI-Chat: Datenkonflikte

- **Synchronisierung KI-Chat (Datenkonflikte „chats“/„chatMsgs“):**
  - Ursachen: (1) Die Eingangsprüfung kannte die Auftragszustände „vorschlag“, „verworfen“, „doppelt“, „läuft“ und die Auftragsart „measure.add“ nicht – auf dem anderen Gerät wurde daraus „fehler“ bzw. der Auftrag fiel weg; außerdem gingen der Schutz gegen doppelte Ausführung (`key`) verloren und leere Notizfelder wurden ergänzt → dieselbe Nachricht galt als „unterschiedlich geändert“ (Konflikt mit identischem Zeitstempel). (2) Beim Hinzufügen einer Nachricht wurde der Änderungszeitpunkt des Chats direkt gesetzt → die Versionskette riss ab; jede Titeländerung (z. B. automatischer Titel nach der ersten Nachricht) wurde zum Konflikt. (3) Die Konfliktanzeige kannte Chats und Nachrichten nicht (leere Felder); „Andere Version übernehmen“ hatte bei Chats keine Wirkung.
  - Lösung: vollständige Eingangsprüfung; Vergleich nach Normalisierung; Versionskette bleibt erhalten; eindeutige Änderungen werden automatisch verlustfrei zusammengeführt (Auftragszustände je Auftrag, eigener Chat-Name vor automatischem, Löschung – außer der Chat wurde danach auf dem anderen Gerät weitergeführt, dann bleibt er mit allen Nachrichten erhalten); Entscheidung nur bei echten Widersprüchen (abweichender Nachrichtentext, zwei verschiedene eigene Chat-Namen) mit verständlicher Anzeige (Chat-Titel, Nachricht, Aufträge, Änderungszeitpunkte, konkrete Unterschiede).
  - Bestehende Konflikte werden beim Start automatisch verlustfrei aufgelöst; verfälschte Auftragszustände werden aus der jeweils anderen Version wiederhergestellt und an das andere Gerät weitergegeben.
- Tests: `tests/sync-chat.spec.mjs` (iPhone ↔ iPad über den verschlüsselten Test-Server), Layout der Konfliktanzeige. Daten unverändert (Datenversion 5), keine Kosten.

## 2.17.0 (veröffentlicht 30.11.2026, PR #18) – Abschluss Phase 3

- **Wochenbericht automatisch:** einmal je Woche (beim ersten Öffnen ab Montag) als Karte oben auf der Startseite; erscheint bei erneutem Öffnen nicht wieder (Vermerk je Gerät – die Unternehmensdaten bleiben unverändert). Bewusst kein Fenster, das Sprachmodus oder Teilen blockiert.
- **Aufgeräumt:** versehentlich mitgespeicherte lokale Testdateien des Worker-Tests (`server/.wrangler/`, nur künstliche Testdaten) entfernt; `.gitignore` und die Prüfung auf vertrauliche Inhalte verhindern das künftig.
- **Erinnerung an Maßnahmen ohne Kennzahl:** „Maßnahme selbst einschätzen“ mit Ja/Unklar/Nein direkt auf der Startseite; Auswertungen eine Woche nach dem Prüftermin werden dringlicher; eine fällige Auswertung bleibt immer unter den obersten Empfehlungen sichtbar.
- **Lernen korrigiert:** Ergebnisse der Maßnahmenkontrolle werden als **Erfahrung** gespeichert („Hat gewirkt: …“), nicht mehr als Entscheidung des Gründers; ältere Einträge werden automatisch richtig eingeordnet; die KI-Wochenanalyse gilt als Erkenntnis (Einschätzung), nicht als Ziel; der Monatsrückblick schlägt bereits Gespeichertes nicht erneut vor.
- **Störungserkennung gehärtet:** nur aufeinanderfolgende Beobachtungen zählen als anhaltend (alte Fehlerzustände lösen keine Meldung aus), Verwaltung wird offline nicht bewertet, Meldung auch bei vollem Speicher, Kennung je Störung und Tag stabil (keine Doppelbearbeitung durch Claude).
- Abschluss-Bestandsaufnahme, Selbstreparatur-Übersicht, Praxistest-Anleitung und Vorschlag Phase 4: `docs/PHASE3-ABSCHLUSS.md`.

## 2.16.0 (veröffentlicht 30.11.2026, PR #17) – Phase 3: Lernen aus Erfahrungen, Störungsmeldung an Claude

Neue Module `js/insights.js` (Schritte 1–4, alles auf dem Gerät, ohne KI-Aufrufe) und `js/incident.js` (Schritt 5):
1. **Empfehlung → Maßnahme:** Empfiehlt die KI in einer Beratung eine Option, schlägt die App vor, sie als Maßnahme zu verfolgen – mit passender Kennzahl (z. B. Absagen, Anmeldungen, Einladungen, Follower), Ausgangswert und Prüftermin (aus „Erfolg messen nach N Wochen“, sonst 4 Wochen). Nur durch Tippen, mit Rückgängig, keine Dubletten; historische Registrierungen nie als Maßnahmen-Kennzahl. Am Prüftermin erscheint „Maßnahme auswerten“; das Ergebnis fließt ins Gedächtnis und in künftige Beratung.
2. **Antworten von Claude/ChatGPT einlesen:** Unter „Aufträge an ChatGPT/Claude“ › „🧠 Vorschläge fürs Gedächtnis aus der Antwort“: Empfehlungen, Erkenntnisse und Annahmen aus der eingefügten Antwort, Dubletten aussortiert, Widersprüche markiert; gespeichert nur Angekreuztes und immer als Einschätzung (nicht bestätigt).
3. **Monatsrückblick „Was hat gewirkt?“** (Startseite, neben dem Wochenbericht; Hinweis in der ersten Monatswoche): ausgewertete Maßnahmen (gewirkt / nicht gewirkt / unklar), Kennzahlen-Veränderungen im Monat, Entscheidungen und Ziele, laufende Maßnahmen; Erfahrungen per Häkchen ins Gedächtnis. Historische Registrierungen sind nicht Teil der Monatsentwicklung.
4. **Langzeit-Trends:** neuer Befund für schleichende Verschlechterungen über 60–120 Tage (ab 20 %), nur wenn kein kurzfristiger Befund dieselbe Kennzahl betrifft. Historische Werte („Früherer Stand“) lösen keinen „bitte aktualisieren“-Hinweis mehr aus.
5. **Störungsmeldung an Claude:** Schwere, anhaltende technische Störungen (Speicher-, Migrations-, Synchronisierungs- und Darstellungsfehler; gehäufte Laufzeitfehler; Verwaltung länger nicht abrufbar) meldet die App selbst über das vorhandene Aufgaben-Postfach. Eine Claude-Aufgabe prüft zweimal täglich, analysiert, bereitet eine Korrektur auf einem eigenen Zweig mit Tests vor und meldet zurück; nie Merge oder Veröffentlichung. Schutz: nur anhaltende Störungen, je Störung einmal in 7 Tagen, höchstens 3 Meldungen je Woche und eine je 6 Stunden, Rückmeldung entfernt die Meldung sofort, keine KI-Aufrufe der App, nur technische Angaben. Anzeige unter „Mehr › Autonomie“, Befund „Du musst nichts tun“.
- Brückenskript: `node scripts/ki-aufgabe.mjs alarm` (offene Meldung, höchstens eine) und `melden stoerung …`.
- Worker unverändert; Daten unverändert (Datenversion 5); keine Kosten.

## 2.15.0 (veröffentlicht 30.11.2026, PR #16) – Praxistest 2.14: Antwortqualität, Vorbereitung Phase 3

Allgemeine Verbesserungen (keine Sonderlösungen für einzelne Fragen), neues Modul `js/quality.js`:
- **Historische Daten:** Werte mit Status „Früherer Stand“ waren für die KI unsichtbar (sie zählten als „keine Daten“), und es ging nur der letzte Wert mit 7/30-Tage-Veränderung an die KI. Jetzt: Verlauf über die ganze Zeit (bis 7 Punkte, frühere Stände gekennzeichnet), historische Werte nie als aktueller Wert; Zahlen aus dem Gedächtnis (Bereich Kennzahl/Finanzen, nicht vertraulich) bei Analysen; Fragen nach Verlauf/„seit Beginn“/„historisch“ gelten als Analyse.
- **Mehrteilige Fragen:** Teilfragen werden erkannt (mehrere Fragezeichen oder Aufzählung) und dem Modell nummeriert genannt; fehlt eine in der Antwort, folgt ein Nachfass.
- **Fehlende Informationen:** Analyse und Beratung enden mit „Was fehlt:“. Fehlen Daten, die die Frage betreffen (z. B. „keine Daten“ bei der gefragten Kennzahl), und nennt die Antwort sie nicht, folgt ein Nachfass. Der „Was fehlt“-Teil löst keinen falschen Hinweis „Angaben sind doch vorhanden“ mehr aus.
- **Wiederholung und Allgemeinplätze:** Frühere Empfehlungen aus anderen Chats (60 Tage) gehen als Hinweis mit und zählen bei der Wiederholungsprüfung; Allgemeinplätze („Social Media stärker nutzen“, „Sichtbarkeit erhöhen“ …) lösen einen Nachfass aus, auch ohne Profil.
- **Kosten mit Rechnung:** Beträge ab 20 € ohne nachvollziehbare Rechnung (Menge × Preis) oder Quelle lösen einen Nachfass aus; sonst „Kosten unbekannt – Angebot einholen“.
- **Kostenlos zuerst:** Die KI kennt die vorhandenen Mittel (diese App, Vivalink-App mit Verwaltung, Webseite, Instagram, kostenlose Cloudflare-Dienste, ChatGPT Plus, Claude Pro); die erste Option ist kostenlos; fehlt eine kostenlose Option, folgt ein Nachfass.
- **Kennzeichnung:** „[Fakt]“ mit Empfehlungssprache wird „[Empfehlung]“, mit Schätz- oder Prognosesprache „[Annahme]“ (lokal, ohne Modell).
- **Nachfass** bleibt höchstens einer je Antwort und wird nur übernommen, wenn weniger Punkte fehlen. Profil bleibt in der Systemnachricht immer vollständig; Regeln und Erinnerungen werden bei Platzmangel gekürzt.
- **Zusammenarbeit mit Claude/ChatGPT:** Arbeitsaufträge (und die wöchentliche Claude-Analyse) enthalten jetzt das freigegebene Profil, Verläufe, Erfahrungen aus Maßnahmen und dieselben Qualitätsregeln.
- **Phase 3 (Vorbereitung):** „💬 Lösung mit KI“ an jedem Befund (nur auf Tippen, nur mit Freigabe „Kennzahlen und Befunde“); laufende Maßnahmen mit Zwischenstand in der Datenlage; Bestandsaufnahme und Plan in `docs/PHASE3-PLAN.md`.
- **Live-Qualitätsmessung** (nur auf ausdrücklichen Start) bewertet zusätzlich kostenlose Option, Kostenrechnung, „Was fehlt“ und Teilfragen; zwei neue Testfragen.
- Daten unverändert (Datenversion 5); Worker unverändert; keine Kosten.

## 2.14.0 (veröffentlicht 30.11.2026, PR #15) – Phase 2: Gesprächsgedächtnis

- **Arten von Einträgen:** Fakt, Entscheidung, Ziel, Präferenz, Erfahrung, Erkenntnis, Annahme, Empfehlung (neues optionales Feld `art`). Annahmen und Empfehlungen gelten als Einschätzung, nicht als Fakt. Ältere Einträge erhalten ihre Art automatisch aus Bereich und Status.
- **Vorschläge aus dem Gespräch (ohne KI, kostenlos):**
  - Aussagen in deinen Nachrichten wie „Wir haben entschieden …“, „Unser Ziel ist …“, „Wir wollen keine …“, „Das hat gut funktioniert …“ erscheinen als Vorschlag „Ins Gedächtnis übernehmen“. Gespeichert wird nur durch Tippen.
  - Fragen, Verneinungen und riskante Anliegen ergeben keine Vorschläge; höchstens zwei je Nachricht.
  - Dubletten werden nicht erneut vorgeschlagen.
  - Widerspricht eine Aussage einem Eintrag (anderer Wochentag, andere Zahl, Verneinung), ersetzt der Vorschlag den alten Eintrag sichtbar („Möglicher Widerspruch“); der alte bleibt im Verlauf, „Rückgängig“ stellt ihn wieder her.
- **KI-Auswertung eines Chats nur auf Tippen** (Chat-Menü „🧠 Erkenntnisse fürs Gedächtnis vorschlagen“): genau ein Modellaufruf; Dubletten aussortiert, Widersprüche markiert; nur Angekreuztes wird gespeichert. Keine automatischen Hintergrundaufrufe (schont das Kontingent).
- **Auswahl relevanter Erinnerungen je Frage:** lokal nach Stichworten, Art, Aktualität und Bestätigung; höchstens 6 Einträge bzw. 1.500 Zeichen, nie das ganze Gedächtnis, nie vertrauliche Einträge, nur mit Freigabe „Gedächtnis“; auch über Chats hinweg. Bei Beratung zusätzlich die jüngsten bestätigten Entscheidungen, Ziele und Präferenzen samt Begründung.
- **Lernen aus Maßnahmen:** Ergebnisse der Maßnahmenkontrolle (wirksam/unwirksam) gehen bei Beratung und Analyse als Erfahrung mit (nur mit Freigabe „Aufgaben“); Unwirksames soll nicht erneut empfohlen werden.
- **Pflege in der Ansicht „Gedächtnis“:** Karte „Gedächtnis pflegen“ (vielleicht veraltet, ungeprüft, mögliche Dubletten; Filter „Nur diese zeigen“), Art-Anzeige, Knöpfe „Bestätigen“ und „Löschen“ (zweimal tippen; Löschung wird synchronisiert und protokolliert), Art im Formular.
- **Profil, Playbook, Gedächtnis verbunden:** Der Profil-Entwurf übernimmt Entscheidungen, Ziele, Präferenzen und Erfahrungen; die Profilansicht meldet neue bestätigte Einträge seit der Freigabe. Bereits im Profil Stehendes wird nicht doppelt gesendet.
- **Aus dem Praxistest 2.13.1:**
  - Beratung verlangt je Option geschätzte Kosten in Euro und Zeitaufwand in Stunden (als Annahme); fehlen sie, folgt ein Nachfass.
  - Kennzahlen in Antworten mit Quelle und Stand; fehlt das, folgt ein Nachfass.
  - Historische Registrierungen der früheren Plattform als eigene Kennzahl „Registrierungen der früheren Plattform (historisch)“, getrennt von der Gesamtzahl in der neuen App; die KI darf beides nie vermischen.
  - Datenschutzhinweis unter „Mehr“ beschreibt die tatsächliche Verarbeitung (Gerät, verschlüsselte Synchronisierung, Verwaltung nur lesend, KI über Cloudflare Workers AI, geplante Claude-Aufgaben).
- **Daten:** nur optionale Felder (`art`, `deleted`); Datenversion bleibt 5. Update 2.13.1 → 2.14 und Rückbau mit dem Originalcode getestet.
- **Tests:** `gedaechtnis.spec.mjs`, `update-2140.spec.mjs`, Layout-Prüfung der neuen Ansichten.

## 2.13.1 (veröffentlicht, PR #14) – Kennzahlen, Profil und Empfehlungen nach dem Praxistest

- **Kennzahlen für die KI:**
  - Jeder Wert mit Zeitraum, Quelle, Stand, Aktualität (veraltet nach 7 Tagen) und Prüfstatus.
  - Eine 0 der Verwaltung wird als echte Null erklärt.
  - Fehlende Werte stehen ausdrücklich als „KEINE DATEN (nicht als 0 werten)“; vorher wurden sie einfach weggelassen.
  - Ungeprüfte Werte, Testdaten (getrennt) und Widersprüche (Verwaltung ↔ eigene Eingabe) werden benannt.
  - Abrufstand und Fehler der Verwaltung werden angegeben.
- **Datenlage vorab:** Bei Beratungs- und Analysefragen fügt die App die freigegebenen Bereiche bei (Kennzahlen, Meetup, Befunde, Aufgaben, Instagram), statt auf einen Werkzeugaufruf des Modells zu warten.
- **Profil als Quelle:**
  - Die Anweisung „Unternehmensdaten nur aus den Werkzeugen“ ist ersetzt; Profil und Datenlage zählen ausdrücklich.
  - Behauptet die KI fehlende Informationen, die dort stehen, folgt ein Nachfass mit Hinweis auf die vorhandenen Angaben.
  - Das Profil darf bis zu 2.500 Zeichen lang sein.
- **Konkretere Beratung:**
  - Die Optionen müssen auf Vivalink zugeschnitten sein (Bezug auf Profil, Daten, Entscheidungen, Ressourcen; konkrete Ausgestaltung; mindestens eine kreative Idee).
  - Fehlt der Bezug auf das Profil, folgt ein Nachfass.
- **Behoben:** Bei langen Chats (Kurzfassung) mit Profil konnte die Systemnachricht die Grenze des Workers (8.000 Zeichen) überschreiten, sodass die Anfrage abgelehnt wurde; jetzt höchstens 7.600 Zeichen, das Profil immer vollständig.
- **Tests:** `praxis-daten.spec.mjs` (echte Null, keine Daten, veraltet, ungeprüft, Widerspruch, Testdaten, Datenlage nur freigegebener Bereiche, Profil als Quelle, Profilbezug, Längengrenze).

## 2.13.0 (veröffentlicht, PR #13) – Phase 1: Unternehmensverständnis und Antwortqualität

- **Unternehmensprofil („So versteht dich die KI“, KI-Einstellungen):**
  - Der Entwurf entsteht auf dem Gerät aus den Marken-Angaben im Studio und aus bestätigten, nicht vertraulichen Gedächtniseinträgen; Fehlendes steht als „noch offen“ drin.
  - Du prüfst, bearbeitest und gibst frei; erst danach geht das Profil bei jeder Frage an die KI.
  - Jede Änderung macht es wieder zum Entwurf; die Freigabe lässt sich jederzeit zurücknehmen.
  - Gespeichert und synchronisiert als Gedächtniseintrag im Bereich „KI“.
- **Vivalink-Playbook (Entwurf, Version 1):**
  - Allgemeine Erfahrungswerte für Community- und Event-Angebote (Trichter, Erstbesuch, Nichterscheinen, Wiederkehr, Instagram, Kooperationen, Experimente, Prioritäten, typische Fehler) – keine Vivalink-Fakten.
  - Die KI schlägt nur nach Freigabe darin nach (Werkzeug „wissen“) und kennzeichnet daraus Abgeleitetes als Annahme oder Empfehlung.
  - Lesefassung: `docs/VIVALINK-PLAYBOOK.md`.
- **Antwortarten:**
  - Kurzfrage, Analyse, Beratung, Technik werden technisch erkannt.
  - Beratung mit fester Struktur: Lage, 2–3 Optionen mit Aufwand, Wirkung und Risiko, Empfehlung mit Begründung, erster Schritt, Erfolgsmessung, gezielte Rückfrage bei fehlender Information.
  - Im Sprachmodus nur Empfehlung und erster Schritt.
- **Prüfungen nach der Antwort:**
  - „[Fakt]“ mit nicht belegter Zahl wird zu „[Annahme]“.
  - Starke Wiederholung oder unvollständige Beratung lösen genau einen Nachfass-Aufruf aus (nicht im Sprachmodus); er wird nur übernommen, wenn er besser ist.
  - Bereits genannte Zahlen gehen als Hinweis an das Modell.
- **Werkzeuge:** Kennzahlen mit Abstand zum Ziel; „Maßnahmen“ liefert der KI Befunde mit Daten und möglichen Ursachen statt fertiger Regeltexte (lokaler Assistent unverändert).
- **Qualitäts-Testset:** 11 realistische Fragen in 4 Gesprächen mit regelbasierter Bewertung; live (künstliche Daten) als Vergleich veröffentlichte App ↔ neue App; wiederverwendbar für den Modellvergleich.
- **Unverändert:** Sprachmodus, Freigaberegeln, Absichtsprüfung, Datenformat (Version 5).

## 2.12.1 (veröffentlicht, PR #12) – automatisches Vorlesen auf dem iPad

- **Behoben: Antworten wurden im Sprachmodus nicht automatisch vorgelesen.** Ursache:
  - Die Sprachausgabe wurde beim Start mit einem leeren Satz (Lautstärke 0) „freigeschaltet“. iOS schaltet damit nicht frei; der Satz blieb hängen, und alle folgenden Antworten landeten stumm in der Warteschlange (Protokoll: „Ende nicht gemeldet“ nach je ca. 20 s).
  - Zusätzlich galt `speaking = true` fälschlich als Start, obwohl es auf iOS auch „wartet in der Warteschlange“ bedeutet.
  - Der 🔊-Knopf funktionierte, weil er die Warteschlange leert und durch Tippen gestartet wird.
- **Jetzt:**
  - Freischalten mit einem echten kurzen Satz beim Tippen auf „Sprechen“ („Ich höre zu.“).
  - Hängende Warteschlange wird vor jedem Vorlesen geleert.
  - Start nur bei echtem Start-Ereignis; alle Sätze auf einmal, Ende über Ereignis oder iOS-Status.
  - Startet die Ausgabe nicht: ein zweiter Versuch, dann großer Knopf „🔊 Antwort vorlesen“ in der Sprachanzeige; die App hört weiter zu. Keine wiederholten stummen Versuche, keine Wartezeiten über wenige Sekunden.
- **Protokoll:** Freigabe, Satzanzahl, tatsächlicher Start (mit Zeit), Ende (mit oder ohne Ereignis), Zeitgrenze, geleerte Warteschlange, „tippen nötig“, jeweils mit Zustand der Sprachausgabe (spricht/wartet/pausiert, Mikrofon, Audio) – ohne Inhalte.
- **Tests:** iOS-Modell der Sprachausgabe (Freischalten nur durch Tippen, hängender leerer Satz, blockierte Warteschlange; zusätzlich „jedes Vorlesen nur nach Tippen“); Reproduktion schlägt mit 2.12.0 fehl.

## 2.12.0 (veröffentlicht, PR #11) – natürliches Gespräch, sichere Aufträge

- **Sprachmodus bleibt im Gespräch aktiv:**
  - Der Bildschirm bleibt an (sonst sperrt das iPad, die App geht in den Hintergrund und iOS beendet Mikrofon und Sprache).
  - Stille beendet erst nach 2 Minuten, mit Countdown und „Weiter zuhören“.
  - Geräusche, Whisper-Fehlerkennungen („Vielen Dank.“) und langsame Antworten beenden nichts mehr und landen nicht im Chat.
  - Jedes Ende außer „Beenden“ bleibt mit Grund und „Erneut starten“ im Chat sichtbar.
- **Vorlesen jeder Antwort:**
  - Mikrofon bzw. Spracherkennung werden vor dem Vorlesen freigegeben, mit kurzer Umschaltpause (iOS gibt sonst nichts oder kaum hörbar aus).
  - Der Start wird überwacht und bei Bedarf einmal wiederholt; die Sätze werden gehalten.
  - Im Sprachmodus kurze Antworten (höchstens ca. 3 Sätze vorgelesen, der Rest steht im Chat).
  - 🔊 an jeder Antwort liest per Tippen vor.
- **Keine unbeauftragten Änderungen:**
  - Eine technische Absichtsprüfung in der App vor jeder schreibenden Aktion unterscheidet Fragen, Empfehlungen, Überlegungen, Verneinungen und ausdrückliche Aufträge.
  - Fragen und Empfehlungen erzeugen höchstens einen Vorschlag („Ausführen“/„Verwerfen“); Unklares wird nachgefragt.
  - Das Modell erhält das Werkzeug zum Anlegen nur bei einem ausdrücklichen Auftrag.
- **Keine Dubletten:**
  - Ähnliche Aufträge innerhalb einer Antwort werden zusammengefasst.
  - Ähnliche offene Aufgaben werden nicht erneut angelegt.
  - Schutz gegen Wiederholung, Doppeltippen und doppelten Versand.
  - Doppeltippen auf „Ausführen“ löst nicht mehr versehentlich „Rückgängig“ aus.
- **Gesprächsqualität:**
  - Neue Anweisungen an das Modell: Rückfragen verstehen, nichts wiederholen, eigene konkrete Empfehlungen (Begründung, erster Schritt, Erfolgsmessung), Kennzeichnung Fakt/Annahme/Empfehlung.
  - Der Verlauf geht ohne Hinweiszeilen an das Modell.
  - Nach reinen Aufträgen meldet die App das geprüfte Ergebnis selbst.
- **Synchronisierung:** Eine Änderung während einer laufenden Synchronisierung (z. B. der automatischen Abholung nach dem Koppeln) wird jetzt direkt danach hochgeladen; ein ausdrückliches Synchronisieren wartet auf den laufenden Durchgang, statt „Läuft bereits“ zu melden (vorher blieb die Änderung bis zum nächsten Anlass nur auf diesem Gerät).
- **Sprachmodus-Protokoll ohne Inhalte** (KI-Einstellungen) für Gerätetests.
- **Tests:**
  - Praxisfehler reproduziert; sie schlagen mit 2.11.1 fehl.
  - Gesprächsfluss mit fünf Fragen, Vorlesen, Unterbrechen, Fehlerfälle, Absichts-Satztabelle, Dubletten, Update/Rückbau 2.11.1 ↔ 2.12, Layout.
  - Live-Gesprächsprüfung mit künstlichen Daten.

## 2.11.1 (veröffentlicht, PR #10) – Fehlerbehebung KI-Chat

- **Behoben:** „KI nicht erreichbar (503)“ bei Fragen, für die das KI-Modell App-Daten über ein Werkzeug abruft. Die Werkzeugergebnisse gehen jetzt als Klartext an das Modell (die bisherige Form lehnte Workers AI ab); der letzte Schritt erfolgt ohne Werkzeuge, damit immer eine Antwort kommt.
- Verständlichere Hinweise: Stundenlimit, Tageskontingent, ungültiger Zugang, Fehler des KI-Dienstes mit Code.
- Worker `vivalink-ki` (vorbereitet): nimmt auch die Form von 2.11.0 an, grobe Fehlercodes ohne Inhalte, abgelehnte Eingaben verbrauchen kein Budget.
- Tests: strenge Workers-AI-Attrappe, Werkzeugablauf über mehrere Schritte, Live-Diagnose (manuell, künstlicher Test-Zugang).
- **Behoben: Sprachmodus konnte die App auf dem iPad unbedienbar machen.**
  - Ursache: Endete die Spracherkennung von iOS sofort wieder oder meldete Fehler (typisch in der installierten App), startete die App sie ohne Grenze neu (etwa viermal pro Sekunde). Die Stille-Zeitgrenze wurde dabei jedes Mal zurückgesetzt, und die Sprachanzeige wurde jedes Mal neu aufgebaut, sodass Fingertipps auf „Beenden“ verloren gingen.
  - Jetzt: höchstens drei Neustarts mit wachsender Pause, danach einmaliger Wechsel zur Server-Erkennung (falls freigegeben) oder Ende mit Hinweis. Die Anzeige wird nur noch aktualisiert; „Beenden“ ist jederzeit tippbar.
  - Zeitgrenzen für Mikrofon, Aufnahme (30 s), Server-Erkennung (30 s), Antwort (75 s; KI-Antwort selbst höchstens 60 s) und Vorlesen. Fehlgeschlagene oder leere Erkennung wird begrenzt wiederholt.
  - Neu: „Fertig gesprochen“ (Aufnahme sofort beenden). Installierte App unter iOS/iPadOS mit freigegebener KI nutzt die Server-Erkennung. Doppeltes Tippen auf „Sprechen“ startet nur eine Sitzung.
  - Chat: Nach einer Antwort sowie nach „Bestätigen“/„Rückgängig“ wird die Ansicht sofort aktualisiert (vorher erst nach dem Speichern – ein schneller nächster Fingertipp konnte verloren gehen).
  - Tests: 14 neue Fehlerfall-Tests (sofortiges Ende, Fehlerarten, hängende Erkennung/Antwort/Sprachausgabe, stilles oder blockiertes Mikrofon, Datenerhalt); Live-Prüfung der Spracherkennung mit künstlich erzeugter Sprache.

## 2.11.0 (veröffentlicht, PR #9) – KI-Chat und Sprachmodus

- **KI-Chat** (Navigation „KI-Chat“; „Aufträge an ChatGPT/Claude“ über die Umschaltung): beliebig viele Chats, automatisch benannt, umbenennen, fortsetzen, löschen, kopieren.
- **Ein Assistent für Schreiben und Sprechen**, gemeinsamer Verlauf.
- **Lokaler Assistent ohne KI-Modell** mit Werkzeugen auf die vorhandenen Funktionen. Kennzeichnung: Fakt, Testdaten, Annahme, Empfehlung.
- **Aufträge über die bestehende Freigabelogik:** Stufe 1 mit Rückgängig, Stufe 2 nur durch Tippen, nie per Sprache, Stufe 3 nie. Riskante Anliegen werden vor jedem Modell abgelehnt.
- **Gedächtnis** nur nach Bestätigung; vertrauliche Einträge nie im Chat.
- **Sprachmodus** mit Gesprächsschleife, Pausenerkennung, Unterbrechen und deutlicher Anzeige. Ohne Spracherkennung als Diktiermodus gekennzeichnet; Erkennung über den Server vorbereitet.
- **Synchronisierung der Chats** begrenzt (80 Nachrichten je Chat, ca. 1,5 MB), Zusammenführen ohne Konflikte, Datenversion 5 mit Sicherheitskopie.
- **KI-Gegenstelle (Cloudflare Workers AI) vorbereitet, nicht bereitgestellt:** Zugang nur für gekoppelte Geräte, Tagesbudget unter dem kostenlosen Kontingent, Datenfreigaben je Bereich.
- **Tests:** Chat, Sprachmodus mit Attrappen, Gegenstelle, zwei Geräte über die Synchronisierung, Update/Rückbau mit 2.9.0, Layout bis 320 px.
- **Vor der Veröffentlichung nachgeschärft:**
  - Frühere Antworten des lokalen Assistenten gehen nicht an ein KI-Modell.
  - Die KI-Gegenstelle wird nur auf Tippen geprüft; Einschalten nur, wenn sie erreichbar ist.
  - Adresse und Sicherheitsrichtlinie des Workers `vivalink-ki` sind vorbereitet.
  - Der Worker weicht auf ein zweites Modell aus, bucht vorab, begrenzt das Budget auf 8.000 und Fehlversuche je Absender.
  - Live-Prüfung KI (manuell).

## 2.10.0 (veröffentlicht am 27.11.2026) – Echte Kennzahlen, Testdaten getrennt

- **Nur verifizierte Werte aus der Verwaltung:** Werte gelten nur als echt, wenn die Verwaltung bestätigt, dass Testkonten ausgeschlossen sind (Kennzeichen am Wert).
  - Ältere oder ungeprüfte Werte bleiben gespeichert, fließen aber in keine Anzeige, keinen Vergleich, keine Empfehlung, kein Ziel, keinen Wochenbericht und keine Instagram-Analyse ein.
  - Die Karte zeigt dann einen Hinweis statt einer Zahl.
- **Testdaten getrennt:** Die Verwaltungsansicht zeigt Testkonten, Buchungen, Einladungen, Zahlungen und Erstattungen der gekennzeichneten Testkonten als eigene Summen. Unvollständige oder fremde Angaben werden komplett abgelehnt.
- **Hinweis**, solange Testkonten nicht gekennzeichnet sind.
- **Gegenstelle:** liefert die Testdaten-Summen in `meta.testData` (strikt fünf Zahlen) und bestätigt den Ausschluss, sobald Testkonten gekennzeichnet sind.
- **Umstellung ohne Rückbau:** Änderungsmodus für eine bestehende Anbindung. Gekoppelte Geräte bleiben, mit Nachweis; Probelauf, Ausführung und Rückbau der Änderung; alle Sicherheitsprüfungen wie bei der Einrichtung.
- **Schreibzähler** der Prüfungen zählt je Tabelle nur Zunahmen (kein Fehlalarm, wenn eine Tabelle der Anbindung entfernt wird).
- **Tests:** Update und Rückbau mit dem Originalcode von 2.9.0; Kennzeichnung auf der nachgebildeten echten Struktur; Fehlerfälle der Änderung (Ereignistrigger, Kennzahl nicht lesbar, Geräte verändert, Änderung außerhalb, Schutz abgeschaltet).

## 2.9.0 (veröffentlicht am 26.11.2026) – Verwaltungsanbindung aktiv

- Adresse der Edge Function eingetragen, CSP erlaubt genau diesen Host; ohne Kopplung wird nichts gesendet.

## 2.8.3 (Entwicklungszweig, noch nicht veröffentlicht) – Probelauf abgesichert, Testkonten-Hinweis

- **Probelauf der Verwaltungsanbindung neu aufgebaut:**
  - ausdrücklich gestartete Transaktion mit abschließendem ROLLBACK
  - innerer Sicherungspunkt für Einrichtung und Prüfungen
  - Fingerabdruck aller Tabellen, Funktionen, Rollen, Rechte, Richtlinien und Trigger vorher/nachher
  - Zählung der Schreibvorgänge (auch Warteschlangen für Benachrichtigungen und Netzwerk)
  - alle Fehler abgefangen, damit das ROLLBACK immer ausgeführt wird
  - Ausgabe als Prüftabelle ohne Kennzahlen
- **Testkonten:** Ob es Testkonten mit Nutzerrolle gibt, ist nicht bekannt. Die App kennzeichnet das in der Verwaltungsansicht und im Wochenbericht (mögliche Abweichung zum Admin-Dashboard).

**2.8.2 (nicht veröffentlicht) – Synchronisierung überwacht sich selbst**

- **Hinweis, wenn die Synchronisierung gestört ist:** Kopplung gesperrt, Abgleich seit mindestens 2 Tagen fehlgeschlagen oder nur ein Gerät verbunden (frühestens 3 Tage nach der Einrichtung). Kurze Aussetzer lösen keinen Hinweis aus.
- **Verwaltung:** Die zweite Bestandsaufnahme gibt auch bei Tabellenregeln nur Codes aus einer Positivliste aus; Unbekanntes erscheint nur als Anzahl, Regelnamen werden nicht ausgegeben.

## 2.8.1 (veröffentlicht am 26.11.2026) – mehr Selbstständigkeit, Verwaltungsanbindung verfeinert

- **Strategische Empfehlungen aus echten Kennzahlen:** Absagequote, Erstattungsquote, Aktivierung der Registrierten, Annahmequote der Einladungen. Nur mit aktuellen Werten, Schwellen als Annahme gekennzeichnet.
- **Instagram:** Die wöchentlichen Entwürfe erhalten automatisch einen Schwerpunkt aus den Kennzahlen (z. B. Werbung für ein schwach gefülltes Meetup); Zahlen werden nicht veröffentlicht.
- **Weniger wiederholte Hinweise:** Nie genutzte Kennzahlen ohne Ziel werden nicht dauernd nachgefragt; automatisch gelieferte Werte erzeugen keine Eingabe-Hinweise.
- **Selbstreparatur erweitert:** exakt doppelte Kennzahl-Einträge (z. B. nach dem Zusammenführen der Geräte) und Konflikte zu gelöschten Einträgen, mit Rückgängig-Punkt.
- **Verwaltung:**
  - zweite Bestandsaufnahme ohne Ausgabe von Programmcode (nur Treffer aus einer vorgegebenen Begriffsliste)
  - Probelauf ohne bleibende Wirkung für den Free-Tarif
- **Aus 2.8.0:** Meetup-Karte automatisch aus der Verwaltung (eigene Eingaben haben Vorrang).

**2.8.0 (nicht veröffentlicht):**

- **Nächstes Meetup automatisch aus der Verwaltung** (sobald angebunden):
  - Datum und Ziel (= Plätze) werden eingetragen, Verschiebungen übernommen
  - eigene Eingaben haben Vorrang
  - ein abweichendes eigenes Datum ergibt einen Hinweis statt einer Änderung
  - ein vergangenes Meetup wird lokal archiviert
- **Gegenstelle:** zwei neue Angaben (`meetup_days`, `meetup_capacity`, nur Zahlen)
- **Zweite Bestandsaufnahme nur noch eng begrenzt:**
  - nur genannte Funktionen und Tabellen
  - Zeichenketten mit Adressen oder Zugangsdaten werden geleert
  - die umfassende Fassung wurde entfernt
- Schemaspezifische Dateien liegen in einem getrennten, privaten Repository (vorbereitet)

## 2.7.1 (veröffentlicht am 25.11.2026) – Geräte zusammenführen, Anbindung der Vivalink-Verwaltung

- **Synchronisierung: zwei getrennte Datenspeicher zusammenführen** (wenn beide Geräte „Synchronisierung einrichten“ gewählt haben):
  - Hinweis „Nur dieses Gerät ist verbunden“ mit Zusammenführen per Code und Prüfzahl
  - vorher Abgleich des eigenen Speichers, Sicherungspunkt und Rückgängig-Punkt; Daten werden nur ergänzt, nie gelöscht; gleichzeitige Änderungen als Konflikt mit beiden Fassungen
  - bei Fehlern bleibt die bisherige Kopplung unverändert aktiv
  - erst nach Erfolg: alter Speicher gesperrt (Inhalt auf dem Server gelöscht), neuer Wiederherstellungsschlüssel ersetzt beide bisherigen
- **Bestandsaufnahme der Verwaltung:** `docs/bestandsaufnahme-verwaltung.sql` (nur Namen, Spalten, Datentypen; automatisch geprüft)

**Aus 2.7.0:**

- **Gegenstelle der Verwaltung** (Edge Function, nicht bereitgestellt):
  - liest nur vorhandene Auswertungen laut `mapping.json`, je Kennzahl nur Datum und Zahl
  - eigene Rolle ohne Zugriff auf Personendaten, READ-ONLY, eigenes Schema, keine Änderung bestehender Objekte
  - Kopplungscodes (8 Ziffern, 10 Minuten, Sperre nach Fehlversuchen), widerrufbare Gerätezugänge, Begrenzung, CORS, 503 ohne Einzelheiten
- **Getrennte Testumgebung:** eigenes PostgreSQL + Edge Function unter Deno, künstliche Verwaltung; läuft bei jedem Testlauf
- **App:** erkennt Widerruf (kein Dauerabruf), wachsende Pause nach Fehlern, Zeitlimit, Hinweis bei gestörter Anbindung, letzter Fehler sichtbar
- **Werkzeuge:** `scripts/verwaltung.mjs` (lesende Bestandsaufnahme, Rechte-SQL, Bereitstellungsordner)
- Wartungsaufgabe meldet ihr Ergebnis an die Überwachung; Inhaltsaufgabe meldet Probleme
- Datenversion unverändert (4)

## 2.6.0 (veröffentlicht am 25.11.2026) – Überwachung, bessere Analysen, Studio-Feinarbeit, Verwaltung vorbereitet

- **Überwachung der geplanten KI-Aufgaben** (Mehr › Autonomie):
  - je Aufgabe Status, Rhythmus, letzter belegter Erfolg, Ergebnis, nächster Termin
  - erkennt ausgebliebene oder fehlgeschlagene Läufe und meldet sie als Befund
  - Erfolg nur mit Beleg (Zeitstempel und Inhalt)
- **Ergebnis-Postfach als Liste:**
  - mehrere Rückmeldungen gehen nicht verloren, atomares Leeren
  - Rückmeldung der Wartung per `ki-aufgabe.mjs melden`
- **Wochenbericht:**
  - Vergleich mit der Vorwoche, 4-Wochen-Trend je Kennzahl
  - automatisch erkannte wichtige Entwicklungen
  - Empfehlungen nach deiner Zielrangfolge, Erfolgskontrolle der Maßnahmen
  - frühere Berichte und eine Anleitung zum Vergleich gehen an die wöchentliche Claude-Analyse
- **Studio:**
  - automatische Feinarbeit an KI-Entwürfen (transparent angezeigt): fehlender Anmelde-Hinweis, #Vivalink, laute oder zu viele Emojis, Leerzeilen
  - Kennzeichnung „Freigabebereit“ und Sammelfreigabe der nächsten 14 Tage
- **Verwaltung (vorbereitet):**
  - Oberfläche zum Koppeln, automatischer Abruf höchstens alle 6 Stunden
  - Gegenstelle mit Zuordnung der vorhandenen Auswertungen, Supabase-Vorlagen
  - alles mit künstlichen Daten getestet, nichts an Supabase verändert

## 2.5.0 (veröffentlicht am 25.11.2026) – Synchronisierung über Cloudflare vorbereitet, Aufgaben-Postfach für geplante Claude-Aufgaben

- **Server:** Cloudflare Worker mit D1-Speicher.
  - atomare Versionsprüfung: gleichzeitiges Schreiben kann nie still überschreiben
  - Ablaufzeiten und tägliches Aufräumen
  - Zugriff nur für die eigene App-Adresse (Browser) bzw. mit Token
- **Aufgaben-Postfach:**
  - Auftrag mit Instagram-Terminen und Wochenanalyse (ohne Vertrauliches)
  - Rückgabe von Entwürfen, Analyse und Aufgabenvorschlägen
  - Zugang über ein Token, das in Claude als geschützter Netzwerkschlüssel liegt
- **App:**
  - holt Ergebnisse im Zyklus selbst ab und erneuert den Auftrag
  - Vorschläge erscheinen unter „Entscheidungen für dich“
- **Tests:**
  - Der echte Worker läuft in der Cloudflare-Laufzeit (wrangler dev) bei jeder Änderung mit: Kopplung, Synchronisierung, Konflikt, gleichzeitiges Schreiben, Schlüsselwechsel, Herkunftsprüfung, Aufgaben-Postfach.
  - Die Speicherlogik wird mit SQLite geprüft.
- **Server eingerichtet:**
  - `vivalink-sync` im bestehenden Cloudflare-Konto (kostenlos), D1 in der EU
  - Webseite vivalink.me nachweislich unverändert
- **Anbindung:**
  - Testversion angebunden und live geprüft (Chromium und WebKit)
  - echte App vorbereitet: Server-Adresse und CSP nur für diesen Server
  - Es wird nichts gesendet, bevor auf dem Gerät eine Synchronisierung eingerichtet ist (getestet).
- **Prüfung:**
  - Zitat- und Erfahrungsberichtsprüfung erkennt Namen nur noch mit Großschreibung (vorher Fehlalarm bei „erzählt und …“).
  - Meetup-Beiträge aus KI-Antworten werden nicht doppelt angelegt.
- **Planung:** Blickwinkel werden über den Monatswechsel nicht wiederholt.
- **Geplante Claude-Aufgabe „technische Wartung“** (wöchentlich) angelegt.
- **Veröffentlichung von 2.4:** am 25.11.2026 freigegeben und geprüft (Update von 2.1 mit erhaltenen Daten unter der echten Adresse simuliert).

## 2.4.0 (Entwicklungszweig, noch nicht veröffentlicht) – Assistenz und automatische Qualitätssicherung

**Neu**
- **KI-Antwort → Aufgaben:**
  - Strategie-, Wochen-, Problem- und Entscheidungsaufträge verlangen am Ende einen Aufgabenblock.
  - „Aufgaben aus der Antwort übernehmen“ zeigt die Vorschläge zur Auswahl, mit Frist, Priorität und Reihenfolge.
  - Ähnliche bestehende Aufgaben werden erkannt und nicht vorausgewählt.
  - Preise, Zahlungen, bezahlte Werbung und Verträge werden nur als „Entscheidung nötig“ angelegt und erscheinen unter „Entscheidungen für dich“.
- **Wochenbericht:**
  - automatisch aus den Daten, ohne KI und ohne Ursachenbehauptungen
  - wird jede Woche abgelegt
  - lässt sich kopieren oder im Gedächtnis speichern
- **Selbstreparatur (Stufe 1):** Verwaiste Verweise und ungültige Fristen werden im Zyklus automatisch behoben, mit Rückgängig-Punkt und Protokoll.

**Qualität**
- **Automatische Oberflächenprüfung** aller Ansichten und Fenster:
  - Überlaufen, abgeschnittene Inhalte, kleine Tippflächen, verdeckte Leisten
  - iPhone, iPad, 375 px und 320 px; in GitHub Actions zusätzlich WebKit
- **Behoben:** Statuszeile und Aktionsleiste ragten bei 320 px (iPhone SE, vergrößerte Anzeige) aus dem Bildschirm.
- **Arbeitsweise in `CLAUDE.md` festgelegt:** Claude prüft selbst, Gerätetests nur bei begründetem Restrisiko.

## 2.3.0 (Entwicklungszweig, noch nicht veröffentlicht) – Studio-Qualität, Bedienung, Management, Autonomie

**Instagram-Studio**
- **Grafiken:**
  - Verlauf entlang des echten Logo-Verlaufs (11 Farbstufen)
  - 4 Gestaltungen (Logo-Verlauf, Violett, Hell, Dunkel), automatisch abwechselnd
  - 9 Vorlagen, neu: Meetup-Erinnerung mit Countdown, eigenes Foto
- **Story:** Inhalte nur im sicheren Bereich, nicht unter Profilbild, Fortschrittsbalken oder Antwortfeld. Die Schutzzonen lassen sich in der Vorschau einblenden.
- **Eigene Fotos (optional):**
  - nur mit bestätigten Bildrechten und Einwilligung
  - verkleinert, bleiben nur auf dem Gerät (nicht im Backup)
- **Texte:**
  - Der KI-Auftrag enthält die Vivalink-Besonderheiten sowie Blickwinkel und Beitragsart je Termin.
  - Abgedroschene Floskeln sind verboten; fehlende Angaben werden als `[BITTE ERGÄNZEN]` markiert statt erfunden.
- **Prüfung, neu erkannt:**
  - App-Store- und Download-Behauptungen, Platzhalter, Mitgliederzahlen, unbestätigte Rückblicke
  - Stilhinweise: Floskeln, laute Emojis, wörtliche Wiederholungen
- **Planung:**
  - gleicher Bereich nie direkt hintereinander, seltene Bereiche zuerst
  - Ankündigung, Erinnerung und Rückblick zum Meetup automatisch und abwechslungsreich formuliert
  - Der Rückblick bleibt blockiert, bis echte Angaben eingetragen sind.
- **Schutz vor Demodaten:** Backups der Testversion und Demo-Beiträge werden in der echten App abgelehnt und nie veröffentlicht.

**Bedienung**
- **Bearbeiten in Bereichen:** Vorschau, Text, Gestaltung, Termin.
  - feste Aktionsleiste (Speichern, Freigeben, Schließen)
  - Anzeige „Ungespeichert“, Rückfrage beim Schließen
  - automatischer Zwischenspeicher, auch nach einem Absturz
  - Freigeben speichert vorher
  - auf dem iPad im Querformat zweispaltig
- **Monatsübersicht:** fertig, zu bearbeiten, zu prüfen, die nächsten 7 Tage.

**Management**
- **Startseite:**
  - „Heute zu tun“ (geordnet, mit Begründung)
  - „Entscheidungen für dich“
  - „Entwicklungen“ (ohne Ursachenbehauptung)
- **Aufgaben:** bearbeiten und löschen, „erst nach“-Abhängigkeit mit Reihenfolge und Kreisschutz.
- **Maßnahmen:** Reihenfolge, Risiko je Maßnahme, Vergleich mit dem Zeitraum davor.
- **Weniger Wiederholungen:** „Später“ verdoppelt den Abstand; „Nicht relevant“ erscheint nur bei höherer Dringlichkeit wieder.

**Autonomie (Architektur fertig, Anbindungen folgen)**
- **Zyklus:** erfassen → analysieren → Aufgaben → Maßnahmen → Entwürfe → Freigaben → ausführen → prüfen.
- **Berechtigungen:** widerrufbar, befristet und begrenzt; Stufe 3 nie.
- **Synchronisierung, neues Sicherheitskonzept:**
  - 256-Bit-Zufallsschlüssel
  - Kopplung per Schlüsselvereinbarung und Prüfzahl
  - Wiederherstellungsschlüssel
  - Schlüsselwechsel bei Geräteverlust
  - Begrenzung von Fehlversuchen
- **Aufgaben-Kanal für geplante Claude-Aufgaben:** nur öffentliche Fakten, Ergebnisse nur als Entwürfe.

**Robustheit**
- Beschädigte Gerätedaten: Original aufbewahrt, Reparatur oder letzter intakter Sicherungspunkt; Notfallansicht.
- Sicherungspunkt des Tages wird beim Start aufgefrischt (älter als 3 Stunden).
- Unterbrochenes Update: Der halb gefüllte Offline-Speicher wird entfernt, die bisherige Version bleibt lauffähig.
- Doppelte Übernahme derselben KI-Antwort und Doppeltipps erzeugen nichts doppelt.

## 2.2.0 (Entwicklungszweig, noch nicht veröffentlicht) – Instagram-Studio, Stufe 1

**Neu: Bereich „Studio“**
- **Monatsplan:**
  - 3 Beiträge pro Woche (Wochentage, Uhrzeit und Reels pro Monat einstellbar)
  - Die sechs Themenbereiche werden abwechselnd verteilt.
  - Zu einem Meetup werden Ankündigung und Erinnerung automatisch eingeplant, ohne Doppelungen.
- **KI-Auftrag:** enthält Zielgruppe, Ziele, Tonalität, Regeln und nur erlaubte Fakten. Die komplette KI-Antwort wird eingefügt und als Entwürfe übernommen.
- **Faktenprüfung gegen erfundene Angaben:** Zahlen, Daten, Preise, Zitate oder Erfahrungsberichte, Versprechen, Links, Dubletten.
- **Fertige Grafiken** mit dem offiziellen Logo, den Markenfarben und der Schrift Nunito:
  - Feed 1080×1350 und Story 1080×1920
  - 7 Vorlagen (Titel, Tipp, Info, Frage, Meetup-Ankündigung, Rückblick, Abschluss)
  - Karussells mit Titel- und Abschlussfolie
- **Wochenfreigabe:** Beiträge mit Prüfhinweis brauchen eine Einzelfreigabe. Bearbeiten, Folien ergänzen, Ablehnen, Löschen.
- **Export:** „Teilen (Instagram)“ mit Bildern und kopierter Caption samt Hashtags, außerdem „Bilder speichern“.
- **Auswertung:** Ergebnisse je Beitrag eintragen. Die Planung bevorzugt danach die erfolgreicheren Themenbereiche (als Annahme gekennzeichnet).
- **Selbstständig erkannt:**
  - Meetup ohne Ankündigung → fertiger Entwurf nur aus Fakten
  - Regelmotor-Hinweise: Freigabe nötig, Veröffentlichung fällig, Plan für den nächsten Monat fehlt, Ergebnisse fehlen, Markenprofil unvollständig
- **Markenprofil:** Farben (bestätigt) und Anmeldung über vivalink.me sind voreingestellt. Region, Konto, feste Hashtags, Tabus und Rhythmus sind einstellbar und liegen in den App-Daten, nicht im Code.
- **Reels** (Skript und Szenenliste) sind vorbereitet, standardmäßig 0 pro Monat.

**Erweiterungen in diesem Entwicklungsabschnitt**
- **Studio:**
  - Status Geplant/Fällig, Filter, „Wichtig“-Markierung
  - Prüf- und Stilhinweise, Meetup-Ortsprüfung
  - Captions werden nicht mehr abgeschnitten
  - Logo-Verlauf, 3 Gestaltungsvarianten
  - nur freie Termine planen
  - Änderung nach Freigabe → erneut freigeben
- **Empfehlungen:** Bedeutung, Ursachen (Annahme), priorisierte Maßnahmen. Maßnahmenkontrolle mit vorher/nachher.
- **Startseite:** Statuszeile, Ziele, eingeklappte Kennzahlen.
- **Freigabelogik** (Stufen 0–3) mit Aktionsprotokoll und Veröffentlichungsschutz.
- **Synchronisierung** (Ende-zu-Ende verschlüsselt) und **Verwaltungs-Schnittstelle**: vorbereitet und getestet, nicht aktiv.
- **5 neue Kennzahlen.** Keine Erinnerung an manuelle Backups mehr.

**Sicherung**
- **Automatische lokale Sicherungspunkte:** täglich, die letzten 7 Tage, unter „Mehr“ wiederherstellbar (vorher Rückgängig-Punkt).
- Der Backup-Hinweis erscheint erst nach 30 Tagen und nur unauffällig unter „Alle Hinweise“.

**Technik**
- Datenversion 4 mit geprüfter Sicherheitskopie vor dem Update.
- Studio-Daten sind für die Synchronisierung vorbereitet: Konflikterkennung, Löschvermerke, Backup und Zusammenführen.
- Tests für das Update 2.1 → 2.2 und den Rückbau mit dem originalen Code von 2.1.
- Testversion: „Studio-Demo laden“ (künstlicher Monatsplan ohne KI).

## 2.1.0 (Entwicklungszweig, noch nicht veröffentlicht)

Zusammenführung von Version 1 (GitHub Pages) und Version 2 (Claude-Artefakt). Grundlage ist Version 2.

**Übernommen aus Version 2:** Kennzahlen, nächstes Meetup, Regelmotor, Befunde als Aufgabe, Sicherheitskopie vor dem Update, Kennzahlen-Import, Persistenz-Anfrage.
**Übernommen aus Version 1:** Manifest, Icons, Apple-Angaben, Service Worker (Home-Bildschirm und Offline).
**Entfernt:** ein fest eingebauter historischer Unternehmenswert. Kennzahlen starten jetzt leer. Bereits auf einem Gerät gespeicherte Werte bleiben erhalten. Außerdem ungenutzter Altcode (`recs`), der in Version 2 durch den Regelmotor ersetzt worden war.

**Neu**
- Datenversion 3 mit automatischer, geprüfter Sicherheitskopie vor jeder Migration (Version 1 → 3 und 2 → 3).
- Backup:
  - neues Format mit SHA-256-Prüfsumme, KI-Testergebnisse eingeschlossen
  - „Als Datei sichern“
  - „Backup prüfen“ (verändert nichts)
  - Vorschau vor dem Zusammenführen
  - Rückgängig-Punkt vor jedem Import
  - „Letztes Backup“ wird nur nach nachweislichem Erfolg gesetzt
- Ältere Backups (Version 1 und 2) bleiben lesbar.
- Konflikterkennung:
  - Jede Änderung merkt sich ihren Vorgängerstand. Unabhängige Änderungen auf zwei Geräten werden als Konflikt angezeigt, statt still überschrieben zu werden.
  - Verzweigungen im Gedächtnis werden erkannt.
  - Entscheidung unter „Mehr › Datenkonflikte“. Nichts wird gelöscht.
- Diagnoseseite mit App- und Datenversion, Speichertest, Offline-Status, Integritätsprüfung und Diagnosebericht ohne Inhalte.
- Technisches Fehlerprotokoll: JavaScript-Fehler, Speicherfehler, Sicherheitsverstöße, Migrationen und Importe. Persönliche Daten und längere Zahlen werden unkenntlich gemacht.
- Regelmotor meldet offene Datenkonflikte und technische Fehler.
- Sicherheit:
  - Content-Security-Policy (keine fremden Skripte, keine fremden Server)
  - Eingangsprüfung für importierte Daten
  - alle IDs in der Oberfläche maskiert
- Service Worker: versionierter Offline-Speicher, speichert nur erfolgreiche Antworten der eigenen Seite.
- Automatische Tests (Playwright) und GitHub-Actions-Ablauf. Prüfung auf vertrauliche Inhalte.
- Getrennte Testversion (`scripts/build-test.mjs`, Anleitung `docs/TESTVERSION.md`):
  - eigener Speicher, eigener Offline-Speicher, eigenes Symbol
  - künstliche Demodaten
  - Die echte App und die Testversion löschen gegenseitig keine Offline-Speicher.
  - Demofunktionen sind nur in der Testversion enthalten.
- Freigabeprüfung:
  - Service Worker umgeht den Browser-Zwischenspeicher; Versionsnummer in den Skript-Adressen
  - `.nojekyll`
  - Tests für Update und Rückbau mit dem originalen Code von Version 1

## 2.0 (Claude-Artefakt, 23.11.2026)
Kennzahlen, nächstes Meetup, Regelmotor, Sicherheitskopie.

## 1.0 (GitHub Pages)
Gedächtnis, Aufgaben, Arbeitsaufträge, Backup, WebGPU-Test, KI-Test.
