# Unabhängigkeit von Claude – Abhängigkeitsanalyse (Stand 2.47.0 / Agent 1.12.0, 16.12.2026)

**Vorgabe des Gründers (dauerhaft):** Claude Code ist eine Übergangslösung. Betrieb, Fehlerbehebung und – soweit möglich –
Weiterentwicklung sollen ohne Claude funktionieren. Diese Datei ordnet jede Funktion einer von drei Stufen zu und nennt,
was die Abhängigkeit in 2.47 verringert hat. Sie wird bei jeder Version mit aktualisiert.

Stufen:
- **U** – vollständig unabhängig: läuft mit abgeschalteter Claude-Anbindung unverändert.
- **T** – teilweise abhängig: läuft ohne Claude, aber mit geringerem Umfang (z. B. ohne belegte Internetquellen).
- **A** – vollständig abhängig: ohne Claude (oder einen menschlichen Entwickler) nicht möglich.

## 1. Abschalten der Claude-Anbindung (neu in 2.47)

| Ort | Schalter | Wirkung |
| --- | --- | --- |
| App | Mehr › Autonomie › Störungen › „Claude-Anbindung: Abschalten“ (nur der Gründer, Protokoll `claude.schalter`) | keine Störungsmeldungen und keine Postfach-Aufträge an Claude; frühere Ergebnisse können weiter abgeholt werden |
| Agent ab 1.12.0 | dieselbe Einstellung wird an den Agenten übertragen (`claudeAus`) | keine neuen Claude-Aufträge; Claude-Kanal antwortet 423; alles andere läuft weiter |
| Agent (Notfall, ohne App) | Worker-Variable `CLAUDE_AUS=1` | wie oben, unabhängig von der Einstellung |

Das Abschalten schränkt nur ein, erteilt nie eine Berechtigung und ist jederzeit rückgängig zu machen. Not-Aus, Widerruf
und Kategorie-Freigaben bleiben unverändert. Die **produktive** Claude-Anbindung wurde für die Tests nicht abgeschaltet –
alle Unabhängigkeitstests laufen isoliert mit künstlichen Daten (siehe Abschnitt 4).

## 2. Funktionen nach Abhängigkeit

| Bereich | Funktion | Stufe | Anmerkung |
| --- | --- | --- | --- |
| App-Grundbetrieb | Aufgaben, Gedächtnis, Finanzen, Insta-Studio (Bearbeiten), Meetups, Entscheidungen, Rückgängig-Punkte | **U** | rein lokal |
| App-Grundbetrieb | Ende-zu-Ende-verschlüsselte Synchronisierung, Wiederherstellung | **U** | eigener Worker (Cloudflare, kostenlos) |
| App-Grundbetrieb | Geschäftskennzahlen aus der Verwaltung, Kennzahlen-Wächter | **U** | eigene Edge Function |
| Management | Management-Lauf, Kategorie-Freigaben (Fristen, Wissen, Entwürfe), Empfehlungen, Rangfolge, Lernen | **U** | regelbasiert, lokal |
| Management | KI-Chat, Sprachmodus, Einordnungen, Entwurfsprüfung | **U** | eigener KI-Worker (Workers AI, kostenloses Kontingent) |
| Hintergrund-Agent | Überwachung (Webseite, App Store, Erreichbarkeit), E-Mail-Kopfzeilen, Stripe, Besucherstatistik, Lagebild, Entscheidungsvorlagen | **U** | Cloudflare-Worker, alle 15 Minuten, auch bei ausgeschalteten Geräten |
| Hintergrund-Agent | Analyseaufträge (Marketingkonzept, Maßnahmen-Review, Nutzergewinnung, Besucher-, Conversion-, Störungsanalyse, Wiederkehrendes) | **T → U** (neu 1.12.0) | zuerst eigener KI-Worker; Ergebnis als „KI-Analyse ohne Quellen“ gekennzeichnet; Claude nur, wenn die Antwort die Prüfung nicht besteht |
| Hintergrund-Agent | Recherchen mit belegten Quellen (Startregion, Meetup-Ort, Wettbewerb) | **A** | der KI-Worker hat keinen Internetzugang; erfundene Quellen wären schlimmer als keine – ohne Claude: „nicht ausführbar ohne Claude“ |
| Hintergrund-Agent | Integrationstest (Claude-Schritt), Agent-Verbesserung | **A** | prüfen bzw. ändern Claude-Kanal und Code |
| Fehlerkreislauf | Erkennung, Ursachen-Katalog, Funktionsprüfung, „behoben“ nur nach Prüfung | **U** | |
| Fehlerkreislauf | Reparaturverfahren mit Wirkungsprüfung (Sync, Speicher, Kennzahlen, Agent-Status) | **U** (neu 2.47) | höchstens 2 Versuche je Störung in 24 h, 30 Min. Abstand; Wiederkehrendes wird nicht endlos repariert |
| Fehlerkreislauf | Analyse unbekannter Fehler | **U** (neu 2.47) | eigener KI-Worker, nur technische Angaben, höchstens 3 je Tag – Einschätzung, keine Korrektur |
| Fehlerkreislauf | Korrektur im Programmcode | **A** | Claude oder ein menschlicher Entwickler; Werkzeug zur sicheren Prüfung vorbereitet (Abschnitt 3) |
| Weiterentwicklung | neue Funktionen, Tests schreiben, Versionen, Pull Requests | **A** | heute Claude Code-Sitzungen mit dem Gründer |
| Weiterentwicklung | Tests ausführen, Sicherheits- und Datenschutzprüfung, Regelwerk `main-schutz` | **U** | GitHub Actions (kostenlos), Pflichtprüfung `test` |
| Weiterentwicklung | Veröffentlichen, Worker bereitstellen | Gründer | bewusst nicht automatisiert (Freigabe des Gründers) |
| Inhalte | wöchentliche Instagram-Entwürfe, Wochenanalyse, Aufgabenvorschläge der geplanten Aufgabe | **A** | geplante Claude-Aufgabe; Ersatz durch eigenen KI-Worker möglich, aber noch nicht gebaut (siehe 5.) |

## 3. Regelbasiert oder echte KI?

| Fähigkeit | Art | Quelle |
| --- | --- | --- |
| Störungserkennung, Ursachen-Katalog, Reparaturverfahren, Funktionsprüfung, Schleifenschutz | **regelbasiert** (festes Wissen im Code) | `js/incident.js`, `js/ursachen.js` |
| Lagebild, Befunde, Optionen in Entscheidungsvorlagen, Empfehlungs-Rangfolge, Lernen aus Wirkung | **regelbasiert** | `server/agent-auftrag.mjs`, `js/loesung.js` |
| Einordnung im Lagebild, Störungs-Einordnung des Agenten, Analyseaufträge (1.12.0), Störungsanalyse der App (2.47) | **echte KI** (Llama 3.3 70B über Workers AI), Ergebnis wird streng geprüft | `kiAgentClient`, `kiZuerst`, `incidentKiAnalyse` |
| KI-Chat, Entwurfsprüfung, Gedächtnis-Vorschläge | **echte KI** mit Werkzeugen und Absichtsprüfung | `js/assistant.js` |
| Recherche mit Quellen, Codekorrektur | **Claude** (extern) | Claude-Kanal, geplante Aufgabe |

**Codekorrektur ohne Claude – Stand:** Das Werkzeug `scripts/ki-korrektur.mjs` prüft einen beliebigen Korrekturvorschlag
(erlaubte Dateien, höchstens 6 Dateien/200 Zeilen, Regressionstest Pflicht, kein Sicherheitsabbau, keine Abläufe,
Regelwerke, Versionen oder Schalter), wendet ihn auf einem eigenen lokalen Zweig an und führt Syntax-, Datenschutz- und
gezielte Tests aus. Es überträgt nie (kein push, kein Pull Request, kein Merge). **Nicht aktiv:** Es gibt noch keinen
Ablauf, der Vorschläge vom eigenen KI-Worker erzeugen lässt. Das bräuchte (a) einen Zugang des KI-Workers für GitHub
Actions und (b) Schreibrecht für Arbeitszweige – beides neue Berechtigungen, die nur der Gründer erteilen kann.
Zusätzlich ehrlich: Llama 3.3 70B schreibt für diese Codebasis (45 Skriptdateien, viele Querbezüge) nach heutiger
Einschätzung keine verlässlichen Korrekturen; der Nutzen läge zunächst bei kleinen, gut eingegrenzten Fehlern.

## 4. Unabhängigkeitstest (isoliert, 16.12.2026)

Ausgeführt ohne Berührung der Produktion – Agent mit SQLite statt D1 und Netz-Attrappe, App im Testbrowser mit
Attrappen für KI-Worker und Synchronisierung; nur künstliche Daten (Musterstadt, example.invalid).

| Prüfung | Ergebnis | Test |
| --- | --- | --- |
| Agent: Claude-Anbindung per Einstellung abgeschaltet → keine Claude-Aufträge, Claude-Kanal 423 | bestanden | `tests/agent-1120.spec.mjs` |
| Agent: Analyse (Marketingkonzept) vom eigenen KI-Worker erledigt, Eingang „KI-Analyse“, Wissen mit Quelle „ki“ | bestanden | dto. |
| Agent: Recherche mit Quellen → „nicht ausführbar ohne Claude“ (kontrolliert, keine Schleife) | bestanden | dto. |
| Agent: Status, Eingang, Auftragsübersicht laufen weiter; Wiedereinschalten wirkt | bestanden | dto. |
| Agent: `CLAUDE_AUS=1` ohne erreichbaren KI-Worker → trotzdem kein Claude-Auftrag | bestanden | dto. |
| App: Speicherfehler selbst repariert und per Funktionsprüfung bestätigt, nie an Claude | bestanden | `tests/autonomie-2470.spec.mjs` |
| App: unwirksame Reparatur höchstens 2×, dann Meldung; kein dritter Versuch | bestanden | dto. |
| App: unbekannter Fehler vom eigenen KI-Worker analysiert (ohne Unternehmensdaten), Tagesgrenze 3 | bestanden | dto. |
| App: Claude abgeschaltet → keine Meldung, Postfach-Auftrag gesperrt, Reparatur und KI-Analyse laufen weiter | bestanden | dto. |

**Was ausfällt, wenn Claude abgeschaltet ist:** Recherchen mit Quellen, Codekorrekturen, wöchentliche Instagram-Entwürfe
und Wochenanalyse der geplanten Aufgabe, Claude-Schritt des Integrationstests, Agent-Verbesserungen.
**Grenze des Tests:** Er beweist das Verhalten des Codes, nicht das der echten Geräte und Worker. Der echte Agent 1.12.0
und KI-Worker 1.2.0 sind noch nicht bereitgestellt (Freigabe des Gründers).

## 4a. Stand 2.48.0 / Agent 1.13.0 (vorbereitet, nicht veröffentlicht)

Einzelheiten in `docs/SELBSTENTWICKLUNG.md`.

- **Neu ohne Claude möglich, sobald freigegeben:**
  - Codekorrekturen über den geschützten GitHub-Ablauf: Analyse, Korrektur, Tests, Bewertung, Entwurfs-Pull-Request.
  - Eigene Internetrecherche aus kostenlosen offenen Quellen.
  - Serverseitige Wiederaufnahme pausierter Abrufe.
- **Weiter bei Claude:**
  - Korrekturen, die der kleine KI-Kontext nicht erfasst.
  - Recherchen außerhalb der Quellenliste.
  - Bewertung von Architekturfragen.
- **Ehrlich:** Die geplante Claude-Aufgabe hat keinen GitHub-Schreibzugang. Die App zeigt das unter Mehr › Autonomie an.
  Sie wird nicht neu angelegt; Ersatz ist der eigene Korrekturablauf.

## 4b. Stand 2.49.0 / Agent 1.14.0 / KI-Worker 1.4.0 – vier Gruppen (vorbereitet, nicht veröffentlicht)

Es werden keine Claude-Aufträge erzeugt, nur um Aktivität nachzuweisen. Claude bleibt Rückfallebene.

| Gruppe | Aufgabe | Ersatz / Grund |
| --- | --- | --- |
| **vollständig ersetzbar** (heute schon ohne Claude) | App-Betrieb, Synchronisierung, Kennzahlen, Management-Lauf, KI-Chat, Überwachung, Lagebild, Entscheidungsvorlagen, Analyseaufträge | eigener Code, eigener KI-Worker, Agent im Takt von 15 Min. |
| | Reparaturen bekannter Störungen (App und Agent) | Reparaturverfahren mit Wirkungsprüfung |
| | Recherche Ort/Markt aus offenen Quellen (Wikidata, Eurostat, EZB, OpenStreetMap) | Agent mit Zeitgrenzen, Wiederholung, Zwischenspeicher; vorübergehender Ausfall → später erneut statt Claude (neu 1.14.0) |
| | Prüfabläufe (Tests, Sicherheit, Datenschutz, Bereitstellungssperre) | GitHub Actions |
| **teilweise ersetzbar** | kleine Codekorrekturen (eine Datei, wenige Zeilen, Test vorhanden) | geschützter Korrekturablauf mit eigenem KI-Worker. Neu in 2.49: Blockformat statt JSON, Gegentest, Diagnose, Modellwahl. Wirksamkeit **noch nicht nachgewiesen**, Übung fehler-1 am 17.12. gescheitert |
| | wöchentliche Instagram-Entwürfe | regelbasierte Entwürfe im Studio (`runAutomations`), ohne KI-Text; Qualität der Claude-Entwürfe nicht erreicht |
| | Wochenanalyse | Wochenbericht und Empfehlungen regelbasiert; die KI-Wochenanalyse der geplanten Aufgabe ist nicht ersetzt |
| **technisch noch nicht ersetzbar** | Recherchen außerhalb der Quellenliste (Wettbewerb, Webseiten, Räume) | kein kostenloser, zuverlässiger Suchzugang; erfundene Quellen wären schlimmer |
| | größere Funktionen, Architektur, mehrteilige Korrekturen, neue Tests über mehrere Dateien | Kontext und Fähigkeit des kostenlosen Modells reichen nach heutigem Stand nicht |
| | Agent-Verbesserung, Integrationstest (Claude-Schritt) | prüfen bzw. ändern den Claude-Kanal selbst |
| **im gewöhnlichen Betrieb nicht nötig** | Veröffentlichung, Worker-Bereitstellung, Freigaben, Merge | bewusst beim Gründer (geschützte Abläufe); Claude wird dafür nicht gebraucht |
| | Claude-Kanal und geplante Claude-Aufgabe | dürfen ausgeschaltet bleiben (Schalter `claudeAus` bzw. `CLAUDE_AUS`); alles oben Genannte läuft weiter |

**In 2.49 zusätzlich verringert (Code, vorbereitet):**
- Recherche fällt bei kurzzeitigen Ausfällen nicht mehr auf Claude zurück.
- Gleiche Recherchen werden 1–7 Tage aus dem Zwischenspeicher bedient.
- Der Korrekturablauf erkennt Formfehler, abgeschnittene Antworten, Kontextfehler und fachlich falsche Korrekturen getrennt
  und überarbeitet gezielt.
- Vier weitere Übungsfälle erlauben eine Wirksamkeitsmessung ohne Claude.

**Nachweis:** Für keinen dieser Punkte gibt es bisher einen Echtbetriebsnachweis (Bereitstellung nur nach Freigabe).

## 4c. Stand 2.50.0 / Agent 1.15.0 (vorbereitet, nicht veröffentlicht)
- **Ohne Claude neu möglich:** Wochenbericht mit acht Punkten, Arbeitspakete (Ursache, Optionen, Empfehlung, Entwürfe,
  Prüfkriterium), Marketing-Woche, Entscheidungsvorlagen vor Fristen, Wirkungsübersicht – alles regelbasiert in der App.
- **Recherche:** Bei vorübergehendem Quellenausfall holt der Agent die fehlende Quelle selbst nach (ohne KI-Aufruf, ohne
  Claude). Vorher blieb die Lücke bestehen oder es wurde ein neuer Auftrag nötig.
- **Bleibt bei Claude:** offene Recherchen ohne passende öffentliche Quelle, Code-Korrekturen, solange der eigene
  Korrekturablauf live noch keinen gültigen Vorschlag geliefert hat (siehe `docs/SELBSTENTWICKLUNG.md` Abschnitt 10).

## 4d. Stand 2.51.0 / KI-Worker 1.5.0 (vorbereitet, nicht veröffentlicht) – Prüfung aller Claude-Abhängigkeiten

| Bereich | Erkennen | Untersuchen | Reparieren/Code | Testen | Bewerten | Entscheidung vorbereiten | Claude nötig? |
|---|---|---|---|---|---|---|---|
| Betrieb (Agent, Sync, Überwachung) | Agent/App | Agent (Fehlerklassen) | Datenreparatur selbst; Code: Korrekturablauf | isoliert im Ablauf | Gegentest, Herkunft | Entwurfs-PR, Bericht | nein für Betrieb; ja als Rückfall bei Code |
| Wartung (Abhängigkeiten, Abläufe) | Wächter, Actions-Wartungstest | teilweise | nein (Abläufe für KI gesperrt) | ja | – | Hinweis | **ja** (Abläufe/Skripte bewusst KI-gesperrt) |
| Fehlerbehebung im App-Code | Agent → Störung | `ki-analyse` | KI-Worker (4 Verfahren) | isoliert | Gegentest + Herkunft + Prüfung | Entwurfs-PR | noch ja: bisher **kein** gültiger Live-Vorschlag (fehler-1: Format) |
| Weiterentwicklung (neue Funktionen) | – | – | nein | – | – | – | **ja** |
| Recherche | Bedarf je Paket | Agent (offene Quellen) | – | – | Kennzeichnung | Paket | nur ohne passende öffentliche Quelle |
| Geschäftsarbeit | Befunde | Pakete, Kreislauf | – | Wirkung mit Belegen | Lernen (unwirksam) | Pakete, Vorlagen, KI-Einschätzung | nein |

- **Neu entfernt:** Diagnose „Format oder Fähigkeit?“ braucht keinen Claude-Eingriff mehr (Formatprobe), und die Tagesgrenze sperrt nicht mehr durch Prüf- und Zeitplanläufe.
- **Ehrlich:** Für Code ist Claude weiter der Rückfall, bis ein Modell-Verfahren-Paar mehrere Übungsfälle bestanden hat.
  Das ist erst nach Veröffentlichung von 2.51 messbar.

## 4e. Stand 2.56.0 (vorbereitet, nicht veröffentlicht) – fünf Klassen, geschäftlich und technisch

Klassen: **A** vollständig ohne Claude · **B** Claude nur als Rückfall · **C** Claude erforderlich · **D** vorbereitet, nicht aktiviert · **E** nicht nachgewiesen.

| Bereich | Klasse | Beleg / Grund |
|---|---|---|
| Betrieb: Agent-Zeitplan, Überwachung, Fristenwächter, Vorbericht | A | läuft alle 15 min im Cloudflare-Konto ohne Gerät und ohne Claude (Gesundheit, Protokoll) |
| Datenreparatur, Sync-Konflikte | A | App und Agent selbst; Wirkung gezählt (`serverReparaturWirksam`) |
| Geschäftsarbeit aus vorhandenen Daten (Pakete, Entwürfe, Marketingplan, Meetup-Vorbereitung) | A | App, regelbasiert; geschäftliche Wirkung **E** (keine Vorher/Nachher-Belege) |
| Recherche aus offenen Quellen | B | Agent; Claude nur ohne passende öffentliche Quelle |
| Fehlerbehebung im App-Code | B/E | Ablauf `ki-korrektur` mit eigenem KI-Worker; PR #83/#84 fachlich richtig; ein vollständiger Kreislauf mit allen 9 Schritten im Ablauf selbst ist **noch nicht nachgewiesen** (Läufe fehler-6 und `verbesserung-1` ab 22.12.) |
| Weiterentwicklung (kleine Funktionen) | D/E | `verbesserung-N` (2.55) und Aufträge aus der App (2.56); kein echter Erfolg bisher |
| Entwicklungsaufträge formulieren | D | 2.56: App erzeugt fertigen Auftrag aus dem Verbesserungspotenzial; Start bleibt ein Tippen des Gründers |
| Agent-Bereitstellung | C → D | Ablauf ohne Claude fertig; braucht Token, Environment und Secret des Gründers (`docs/EINRICHTUNG-GEBUENDELT.md`) |
| VL-Test-Aktualisierung | C → D | Ablauf im Test-Repository fertig, Prüflauf grün; braucht Pages-Umstellung des Gründers |
| KI-Worker-Bereitstellung | A bis 10.01.2027 | geschützter Ablauf des Gründers; danach Token-Erneuerung nötig |
| Abläufe, Sicherheitsregeln, Workflows ändern | C (bewusst) | für die KI gesperrt; bleibt bei Claude bzw. dem Gründer |
| Zusammenführen und Veröffentlichen | Gründer (bewusst) | main-schutz; nie KI, nie Claude ohne Freigabe |

**Was der Gründer heute noch an Claude geben muss:**
1. Änderungen an Abläufen, Sicherheits- und Bereitstellungscode. Das ist bewusst so.
2. Größere Funktionen.
3. Fehlerbehebungen, die der KI-Ablauf nicht schafft.
4. Bereitstellung von Agent und VL Test, solange die Einrichtung aus `docs/EINRICHTUNG-GEBUENDELT.md` fehlt.

**Maßnahmen:**
- Einrichtung Schritte 1–6 (beseitigt Punkt 4).
- Echte Läufe fehler-6 und `verbesserung-1`, danach Aufträge aus der App (prüft Punkte 2 und 3).
- Zweitvergleich, um die Qualitätssicherung ohne Claude zu messen.

## 5. Verbleibende Abhängigkeiten und nächste Schritte (jeweils mit Freigabe)

1. **Wöchentliche Inhalte ohne Claude:** Instagram-Entwürfe und Wochenanalyse durch den eigenen KI-Worker im Agenten
   (Inhalt aus der freigegebenen Zusammenfassung, Prüfung wie bei Entwürfen). Kostenlos möglich, nicht gebaut.
2. **KI-Worker 1.2.0 bereitstellen** (Teilbudget des Agenten 2.000 → 4.000 Neurons, Gesamtbudget 8.000 unverändert):
   sonst reicht das Budget für nur rund 4 Analysen je Tag.
3. **Codekorrektur-Ablauf** (Vorschlag durch den KI-Worker → `scripts/ki-korrektur.mjs` → Pull Request zur Freigabe):
   braucht neue Berechtigungen (siehe 3.) und bleibt bis zur Zustimmung des Gründers vorbereitet.
4. **Recherche mit Quellen** bleibt bei Claude, solange kein kostenloser, zuverlässiger Suchzugang besteht; der Agent
   nutzt vorhandenes Wissen 30 Tage lang, bevor er erneut fragt.
5. Andere externe KI-Anbieter: nur Cloudflare Workers AI (Meta Llama 3.3 70B, Rückfall Gemma) im kostenlosen Kontingent.
