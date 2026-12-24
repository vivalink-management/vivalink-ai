# Abschlussprüfung vor Version 2.58.0 (24.12.2026)

Auftrag des Gründers vom 24.12.2026. Der Auftrag umfasst nur Prüfung, Auswertung und Vorbereitung: Es wurde nichts gelöscht, nichts bereitgestellt und keine Einstellung verändert. Die Entwicklung von 2.58.0 hat **nicht** begonnen.

Kennzeichnung jeder Aussage:
- **[geprüft]**: von Claude selbst an der Quelle nachgesehen (Cloudflare-Statistik, GitHub, öffentliche Statusabfragen, Code).
- **[indirekt]**: aus geprüften Daten geschlossen, nicht unmittelbar sichtbar.
- **[nicht zugänglich]**: Die Werte liegen verschlüsselt in der App (Geräteschlüssel). Ohne Screenshots des Gründers gilt hier „unbekannt“, nie 0.

Messzeitraum: 16.12.2026 23:31 UTC bis 23.12.2026 23:31 UTC.

## 1. Hintergrund-Agent 1.20.0 und KI-Worker 1.6.0

| Prüfpunkt | Ergebnis | Beleg |
|---|---|---|
| Laufende Versionen | Agent 1.20.0 (Cloudflare-Version `7a37771f`), KI-Worker 1.6.0 (Budget 7.200, Code-Budget 2.400/6) | [geprüft] Statusabfragen 24.12., 11:27 UTC |
| Takt | Zeitplan `*/15 * * * *`. In **jeder** der 181 Stunden vom 16.12. 23 Uhr bis 24.12. 11 Uhr lief der Agent, ohne Lücke. 5 Stunden hatten nur 3 statt mindestens 4 Aufrufe (Stundengrenze bzw. die laufende Stunde) | [geprüft] Cloudflare `workersInvocationsAdaptive` |
| Fehler seit Bereitstellung 1.20.0 | **0** von 133 Aufrufen | [geprüft] |
| Fehler im Messzeitraum | 2 Ausnahmen in älteren Versionen (19.12. 14 Uhr, Version `6aa89c07`; 23.12. 03 Uhr, Version `a00178c1` = 1.19.0) und 1 vom Aufrufer abgebrochene Verbindung (16.12.). Danach liefen die Folgeläufe normal | [geprüft] |
| Heutige Gesundheitsprüfung | Lief in der Stunde ab 04:00 UTC: 11 statt sonst 2–5 ausgehende Abrufe. Das entspricht den Prüfungen von App, Offline-Datei, Startseite, Synchronisierung und KI-Status. Dasselbe Muster zeigt sich an **allen 8 Tagen** (17.–24.12.) | [indirekt] |
| Ergebnis der Gesundheitsprüfung | Keine offene Störung (`stoerungen: []`). Ein gescheiterter KI-Abruf hätte die Störung `ki_down` angelegt, die hier sichtbar wäre | [indirekt] |
| Kommunikation Agent → KI-Worker | Die Statusabfrage des Agenten an den KI-Worker hat heute geantwortet (Folgerung aus der fehlenden Störung `ki_down`). Ob KI-**Analysen** des Agenten gelungen sind, zeigt nur die Messung in der App (`kiOk`/`kiFehl`) | Status [indirekt]; Analysen [nicht zugänglich] |
| Rechenzeit (CPU) 1.20.0 | Median 56 ms, 90 % 111 ms, 99 % 144–186 ms je Lauf. Ältere Versionen: 99 % bei 94–142 ms | [geprüft] |

**Neues Risiko: CPU-Grenze.** Cloudflare nennt für Workers Free **10 ms CPU-Zeit je Cron-Aufruf** (developers.cloudflare.com/workers/platform/limits, gelesen 24.12.2026). Der Agent liegt im Median beim Fünffachen und bei 99 % beim bis zu 18-Fachen. Bisher gab es keinen einzigen Abbruch wegen CPU-Überschreitung (`exceededCpu`). Cloudflare setzt die Grenze hier also derzeit nicht hart durch.
- Darauf ist kein Verlass: Setzt Cloudflare die Grenze durch, fallen Läufe aus.
- 1.20.0 ist die bisher rechenintensivste Version.
- Gegenmaßnahme siehe 2.58-Vorschlag P0-1. Es ist kein bezahlter Tarif nötig.

**Zusammenarbeit Agent und KI-Worker:**
- Technisch zuverlässig, soweit messbar: durchgehender Takt, 0 Fehler seit 1.20.0, täglicher KI-Status in Ordnung.
- Inhaltlich nicht belegt: Wie viele KI-Analysen der Agent angefordert hat und wie viele gelangen, steht nur in der App.

**Altes Agent-Token (Ablauf 09.03.2027, Kennung `c8aadea3edcf0fa6f18a828ec26c924c`): Es kann jetzt sicher entfernt werden.**
- Bedingungen erfüllt:
  - störungsfreier Betrieb über mehr als 24 Stunden;
  - heutige Gesundheitsprüfung ohne Störung;
  - Bereitstellung über den geschützten Ablauf (Probe #2 / Bereitstellung #3) belegt;
  - Workflows nutzen das alte Token nicht.
- Was danach entfällt: Claude kann dann die Cloudflare-Statistik (Takt, Fehler, CPU) nicht mehr selbst lesen. Diese Prüfung hätte dann nur noch der Gründer im Dashboard.
  - Das Token bleibt für den Betrieb verzichtbar. Es ist aber derzeit Claudes einziger Lesezugang zur Statistik.
  - Wird diese Auswertung künftig gebraucht, wäre ein Token **nur mit Leserecht auf Analytics** sinnvoll. Das ist eine Entscheidung des Gründers, Claude legt keines an.
- Zu entfernen:
  1. **Cloudflare:** API-Token mit Ablauf 09.03.2027, nur für `vivalink-agent`. **Nicht** das neue Agent-Token (Ablauf 22.03.2027) und nicht das KI-Token.
  2. **Claude-Umgebung „Vivalink“:** Netzwerkschlüssel für `api.cloudflare.com` (Header Authorization). **Behalten:** Schlüssel für `vivalink-sync…` (x-vl-task-token).
- Claude hat nichts gelöscht.

## 2. Siebentägige Echtbetriebsmessung

### 2.1 Was Claude prüfen konnte und was nicht
- **Zugänglich:** Cloudflare-Aufrufstatistik, alle 223 GitHub-Actions-Läufe im Zeitraum, die geplanten Claude-Aufgaben und ihre Ergebnisse, öffentliche Statusabfragen.
- **Nicht zugänglich:** Die Zähler der Agent-Messung, also echt/routine/simuliert, `selbstErledigt`, `wirkungBelegt`, `kiOk`, `claudeRueckgriff`, `eingriff` und `serverReparatur`. Sie sind mit dem Geräteschlüssel verschlüsselt. Das ist gewollt: kein neuer Datenempfänger.

**Benötigte Screenshots (iPhone oder iPad):**
1. Mehr › Hintergrund-Agent › Aufträge › **„Messung Echtbetrieb“**: aufgeklappt, ganz, mit „Messzeitraum – zwei Sichten“.
2. Gleiche Ansicht: **„Dir abgenommen (7 Tage)“** und **„Selbstständigkeit (7 Tage)“**, jeweils aufgeklappt.
3. Startseite › Karte **„📦 Arbeitspakete“** › Abschnitte **„Entlastung (7 Tage)“** und **„Wirkung (30 Tage)“**.
4. Mehr › Hintergrund-Agent › **„Eingang geordnet“**, aufgeklappt. Daran lassen sich wiederholte Empfehlungen erkennen.

### 2.2 Auswertung je Kategorie
| Kategorie | Wert | Beleg |
|---|---|---|
| Technische Routinetätigkeiten | Rund 670 Planläufe des Agenten (96 je Tag × 7). Insgesamt 1.215 Aufrufe einschließlich App-Abrufen, Wächter und Live-Prüfungen. 7 tägliche Gesundheitsprüfungen. 54 Läufe „Wächter Hintergrund-Agent“, 14 Läufe „Selbstdiagnose“, 7 nächtliche Testläufe | [geprüft] |
| Künstliche Testaufgaben | 12 KI-Korrekturläufe an Übungen und Proben: fehler-1 ×3, fehler-2, fehler-3, fehler-6 ×2, verbesserung-1 ×2, Formatprobe, 2 Läufe ohne Übung. Dazu 34 Live-Prüfungen und 4 Recherche-Proben. Alle von Claude oder dem Gründer gestartet, **keiner von der KI selbst** | [geprüft] |
| Tatsächliche Unternehmensaufgaben | Nur eine ist belegt: die wöchentliche Claude-Aufgabe vom 21.12. mit 3 Instagram-Entwürfen, einer Wochenanalyse und 5 Aufgabenvorschlägen, abgegeben ohne Fehler. **Diese Arbeit hat Claude geleistet, nicht die eigene KI.** Unternehmensarbeit des Agenten selbst (Vorbericht, Fristenwächter, Meetup-Vorlauf) ist unbekannt | Claude-Aufgabe [geprüft]; Agent [nicht zugänglich] |
| Eigenständig erkannte Probleme | **Technik:** 7 Abweichungen durch die Selbstdiagnose, darunter „Agent nicht auf dem Programmstand“ und „App weicht von main ab“. Alle zutreffend, aber jeweils ein bekannter Zustand „wartet auf Bereitstellung bzw. Freigabe“. 2 nächtliche Testfehler am Wochenende wurden erkannt. Die Störungsprüfung fand keine Meldung der App. **Geschäft:** unbekannt | [geprüft] / [nicht zugänglich] |
| Eigenständig entwickelte Lösungen | Im Zeitraum fachlich richtige Korrekturen an **bekannten** Übungen (fehler-1, fehler-3; Entwurfs-PRs #82–#84), jeweils von Claude gestartet. Die erste vollständig selbstständige Lösung eines **unbekannten** Falls (fehler-8) lag am 24.12., also nach dem Zeitraum. Geschäftliche Lösungsvorschläge des Agenten: unbekannt | [geprüft] / [nicht zugänglich] |
| Eigenständig ausgeführte Maßnahmen | Technische Routinen sicher (Prüfungen, Wiederholungen, Speicher). Serverseitige Reparaturen (`serverReparatur`) und selbst erledigte Unternehmensarbeiten (`selbstErledigt`): unbekannt. Maßnahmen mit Außenwirkung: keine, nach Richtlinie ausgeschlossen | [indirekt] / [nicht zugänglich] |
| Nachweisliche Ergebnisse für Vivalink | **Keines belegt.** Eine Wirkung zählt nur mit einer Vorher/Nachher-Kennzahl in „Wirkung (30 Tage)“ | [nicht zugänglich] |
| Weiterhin Claude Code nötig | Alle Programmierung und Versionen; jeder KI-Korrekturlauf wurde von Claude gestartet und bewertet. Dazu kommen wöchentliche Wartung, wöchentliche Instagram-Entwürfe mit Wochenanalyse, die Störungsprüfung viermal täglich (laut Zeitplan rund 28 Läufe), alle Berichte und Auswertungen sowie Recherchen. Siehe Abschnitt 4 | [geprüft] |
| Persönliche Mitwirkung des Gründers | 10 Bereitstellungsläufe des KI-Workers und 3 des Agenten, Zusammenführungen (PR #86–#89), Einrichtung der Tokens und des Environments, Freigaben, Prüfung von VL Test auf dem iPhone | [geprüft] |
| Auch bei ausgeschalteten Geräten | Alle Agent-Läufe hängen nicht von Geräten ab. Sie liefen in jeder Nachtstunde (01–05 Uhr deutscher Zeit), ebenso die Gesundheitsprüfung um 05 Uhr deutscher Zeit. Ob die Geräte wirklich aus waren, ist unbekannt. Für den Agenten spielt es technisch keine Rolle | [geprüft] |
| Geschätzte Zeitersparnis | Nur aus „selbst erledigt“ × Minutenwert in der App: unbekannt (Screenshot 3) | [nicht zugänglich] |
| Nachweisbare Zeitersparnis | **Kein Messverfahren vorhanden. Unbekannt** | – |
| Fehlgeschlagene, wiederholte oder unnötige Tätigkeiten | Siehe Liste unten | [geprüft] |

Fehlgeschlagene, wiederholte oder unnötige Tätigkeiten im Einzelnen:
- 7 Selbstdiagnose-Läufe als „fehlgeschlagen“ markiert. Sachlich zutreffend, aber Lärm: Ein wartender, bekannter Zustand erscheint als roter Lauf.
- 2 nächtliche Testläufe (19./20.12.) scheiterten an einem wochentagsabhängigen Test. Er war am 19.12. auf dem Entwicklungszweig behoben, kam aber erst mit dem nächsten Merge auf `main`. Deshalb ist er am 20.12. wiederholt gescheitert.
- 4 Recherche-Proben fehlgeschlagen, 5 Testläufe abgebrochen (durch neuere Commits ersetzt), 3 Läufe warteten auf Freigabe.
- Die Störungsprüfung lief laut Zeitplan rund 28-mal. Geprüft habe ich nur den letzten Lauf (24.12., 10:37 UTC): keine Meldung, kein Agent-Auftrag. Die Ergebnisse der früheren Läufe habe ich nicht abgerufen. Leerläufe verbrauchen Claude-Kontingent.
- **Beim Lauf am 24.12. fehlte ihr außerdem der GitHub-Schreibzugang:** Das Repository ist der geplanten Aufgabe nicht zugeordnet (GitHub-API 403). Eine echte Störung könnte sie nicht mehr als Korrekturzweig mit PR vorbereiten.
- KI-Läufe vom 22./23.12. (verbesserung-1) scheiterten an der Ausgabegrenze. Ein Versuch war wegen des erschöpften Kontingents nicht mehr möglich.

### 2.3 Kritische Bewertung
Auf Grundlage der zugänglichen Daten hat das System im Messzeitraum **überwiegend sich selbst überwacht und geprüft**.
- Der größte Teil der belegten Tätigkeit ist Technik-Routine (Planläufe, Gesundheitsprüfungen, Wächter, Selbstdiagnose, Tests). Sie läuft zuverlässig und ohne Geräte. Das ist wertvoll als Fundament, aber keine Unternehmensarbeit.
- Die einzige belegte **Unternehmensarbeit** (Instagram-Entwürfe, Wochenanalyse, Aufgabenvorschläge) hat **Claude** in der geplanten Wochenaufgabe geleistet, nicht die eigene KI.
- Die **Programmierfortschritte** sind echt, betreffen aber Übungen. Jeder Lauf wurde von außen gestartet.
- Ob der Agent selbst produktive Unternehmensarbeit geleistet oder Empfehlungen wiederholt hat, lässt sich **erst mit den Screenshots** entscheiden. Bis dahin gilt: **nicht nachgewiesen.**

## 3. Eigenständige Programmierung (fehler-7, fehler-8, PR #90)

Ergebnis (Einzelheiten in `docs/AUFTRAG-257.md` §5 und `docs/SELBSTENTWICKLUNG.md` §14):

| Lauf | Kriterien | Ursache |
|---|---|---|
| fehler-7 (#51), 2 Versuche | je 3 von 9 (K1–K3) | Modell: Der eigene Test lädt die App falsch (eine nicht vorhandene Datei, ein nicht vorhandener Export). Teilursache Werkzeug: Der Kontext zeigt nicht, wie Tests die Skripte laden |
| fehler-8 (#52), Versuch 1 | **9 von 9** | – |

**Prüfstatus PR #90** [geprüft]:
- Entwurf, offen, nicht zusammengeführt. Status „blocked“: Der Regelsatz `main-schutz` verlangt die Freigabe des Gründers.
- CI-Prüflauf `test` vollständig **erfolgreich** (Chromium und WebKit, Desktop, iPhone, iPad, echter Worker), abgeschlossen 00:58 UTC.
- Änderung: 2 Dateien, +17/−1. Verhaltensgleich zu `main`, weil `main` den eingepflanzten Fehler nicht enthält.
- Alle Übungs-PRs (#82, #83, #84, #90) bleiben unverändert und werden nie zusammengeführt.

**Erstmals nachgewiesen** (an einem einzigen unbekannten Übungsfall):
- Fehlerursache aus einer reinen Symptombeschreibung finden.
- Einen eigenen Regressionstest schreiben, der **ohne** Korrektur fachlich scheitert und **mit** Korrektur besteht.
- Eine minimale, verhaltensrichtige Korrektur ohne Nebenwirkung schreiben (Regression und verborgener Abnahmetest grün).
- Den gesamten Ablauf ohne menschlichen Eingriff bis zum gekennzeichneten Entwurfs-PR führen.

**Weiterhin fehlend:**
- Zuverlässigkeit: 1 von 2 unbekannten Fällen.
- Verständnis der Testumgebung: Wie laden Tests die App, welche Funktionen sind global?
- Änderungen über mehrere Dateien und Ansichten (Oberfläche, Agent-Server, Datenformat mit Migration).
- Echte Fehler aus dem Betrieb (bisher nur Übungen).
- **Selbst starten:** Jeder Lauf wurde von Claude ausgelöst.
- Eine Bewertung, ob ein Vorschlag fachlich sinnvoll ist, über die Tests hinaus.

**Übertragbarkeit:** wahrscheinlich nur auf **ähnliche** Aufgaben, also eng umrissene Logikfehler in einer global erreichbaren Funktion mit einem einfachen Testmuster. Für Oberflächenfehler, Server-Code oder mehrteilige Änderungen ist sie **nicht belegt**. fehler-7 zeigt, dass schon die Testumgebung eine Hürde ist.

**Technische Ursachen der verbleibenden Fehler:**
1. Dem Kontext fehlt das Lademuster der Tests (`open(page)` aus `tests/helpers.mjs`, dann `page.evaluate` auf globale Funktionen; App-Skripte sind keine Module).
2. Die Rückmeldung zwischen Versuch 1 und 2 enthält die Fehlermeldung, aber nicht die tatsächlich vorhandenen globalen Namen der Zieldatei. Versuch 2 hat deshalb erneut geraten.
3. Ein Antwortformat für Test und Korrektur zusammen: Der Test entsteht nicht vor der Korrektur und wird nicht vorab geprüft.
4. Ausgabegrenze und Denkanteil (nur bei `bloecke`; bei `gezielt` am 24.12. kein Abschneiden).

**Höhere Erfolgswahrscheinlichkeit bei gleichem Budget** (Tagesbudget 7.200 und Code-Budget 2.400 unverändert):

| Maßnahme | Erwartete Wirkung | Belegt? |
|---|---|---|
| **Gezielte Kontextauswahl** beibehalten (`gezielt` als Standard) | kurze Antworten, kein Abschneiden | 2 Läufe ohne Abschneiden (24.12.) |
| **Vorhandene Testmuster** als allgemeiner Auszug: wie grüne Tests die App öffnen und globale Funktionen aufrufen; kein übungsbezogener Hinweis | behebt die Ursache von fehler-7 direkt | nein |
| **Symbolverzeichnis** der Zieldatei (Namen der globalen Funktionen, ohne Inhalt) im Kontext und in der Rückmeldung an Versuch 2 | verhindert erfundene Importe und Exporte | nein |
| **Getrennte Testerstellung und Korrektur** („testzuerst“): Aufruf 1 schreibt nur den Test. Der Ablauf prüft ihn ohne KI (statisch und Gegentest). Aufruf 2 schreibt nur die Korrektur gegen den nachweislich scheiternden Test | bricht früh ab, wenn der Test unbrauchbar ist; kürzere Antworten | nein |
| **Dynamische Ausgabegrenze**: je Aufruf bis 8.000 Token, gedeckelt auf den Rest des Code-Budgets; die Reservierung entspricht der Grenze | weniger Abschneiden im ersten Versuch | rechnerisch |
| **Reduzierter Denkaufwand** (`reasoning effort low` für gpt-oss-120b) | weniger Denkanteil (bisher ~80 %); die Qualität kann sinken | nein. Erst eine Formatprobe mit `low`/`medium`, ≤ 3 Aufrufe |
| Mehr unbekannte Übungsfälle (verschiedene Arten), Auswertung nur nach K1–K9 | eine belastbare Erfolgsquote statt eines Einzelfalls | – |

## 4. Verbleibende Abhängigkeiten von Claude Code (Stand 24.12.2026)

„Regelmäßig automatisch“ bedeutet eine geplante Claude-Aufgabe. Sie verbraucht Kontingent des Claude-Abos und ist keine eigene KI.

| Bereich | Tätigkeit | Wie oft | Eigener Ersatz | Stand |
|---|---|---|---|---|
| Technische Entwicklung | neue Versionen, Code, Tests, Versionsnummern, Pull Requests | je Version | KI-Korrekturablauf, nur für kleine Fehler | **Claude nötig** |
| Fehlerbehebung | Störungsprüfung 4× täglich (Meldungen der App, Agent-Aufträge) | **regelmäßig automatisch** | KI-Korrektur kann nur von Hand gestartet werden; `KI_KORREKTUR_AUTO` bleibt aus | Claude nötig. Am 24.12. **ohne GitHub-Schreibzugang** (siehe 2.2) |
| Fehlerbehebung | KI-Korrekturläufe starten und bewerten | bisher je Übung | Workflow vorhanden; Bewertung nach K1–K9 teilweise automatisch | Start und Bewertung derzeit durch Claude |
| Unternehmensmanagement | Instagram-Entwürfe und Wochenanalyse | **wöchentlich automatisch** (Mo) | KI-Worker im Agent-Modus wäre fähig; nicht umgesetzt | **größte regelmäßige geschäftliche Abhängigkeit** |
| Unternehmensmanagement | Vorbericht, Fristen, Meetup-Vorlauf, Lagebild | – | Agent (regelbasiert, KI-Analysen) | eigene KI; Qualität [nicht zugänglich] |
| Internetrecherche | Recherchen mit belegten Quellen (Agent-Aufträge an Claude) | bei Bedarf | KI-Worker ohne Internet; Recherche-Grundlage vorbereitet, aus | **Claude nötig** |
| Auswertung | Messungen, Abschlussberichte, Zielbewertung, Entwicklungsstand | je Auftrag | App-Anzeigen (Messung, Entlastung) | Claude nötig |
| Wartung | wöchentliche Wartung (Tests, Version, Gesundheit) | **wöchentlich automatisch** (Mo) | GitHub Actions: Tests nächtlich, Selbstdiagnose 2× täglich, Wächter stündlich | **weitgehend doppelt**: Die eigene Überwachung deckt fast alles ab |
| Bereitstellung | App, KI-Worker, Agent, VL Test | je Version | geschützte Abläufe (Gründer) | **ohne Claude möglich** |
| Bereitstellung | Synchronisierungs-Worker | selten | bewusst kein Ablauf | Claude bzw. manuell |

Zum Ziel „Claude nicht mehr regelmäßig“ fehlen damit drei regelmäßige automatische Aufgaben:
1. **Störungsprüfung**, viermal täglich. Der geprüfte Lauf am 24.12. hatte nichts zu tun.
2. **Wöchentliche Wartung**, die weitgehend doppelt ist.
3. **Wöchentliche Instagram-Entwürfe mit Wochenanalyse.**

Dazu kommen bei Bedarf Entwicklung, Recherche und Auswertung.

## 5. Vorschlag Version 2.58.0
Siehe `docs/VORSCHLAG-2.58.md` (priorisiert; nicht begonnen).

## 6. Autonomieziele (Orientierungswerte, Maßstab unverändert)
| Ziel | bisher | jetzt | Begründung |
|---|---|---|---|
| 1 Nützlicher Management-Assistent | 93 % | **93 %** | Unverändert. Technisch stabil im Betrieb. Der Nutzen für Planung und Entscheidungen im Messzeitraum ist ohne Screenshots nicht neu belegt |
| 2 Weitgehend autonome Management-KI | 72 % | **73 %** | +1: erstmals ein unbekannter Fehler vollständig selbstständig behoben (technisches Lösen und Prüfen). Dagegen: eigenständig ausgeführte Unternehmensmaßnahmen und belegte Wirkung bleiben unbelegt; alle KI-Läufe wurden von außen gestartet |
| 3 Nahezu vollständig autonomes KI-Management | 31 % | **32 %** | +1 nur im technischen Bereich. Operativ, strategisch und organisatorisch kein neuer Nachweis. Regelmäßige Unternehmensarbeit leistet weiterhin Claude |

Getrennt nach Stand:
- **implementiert:** Agent 1.20.0 mit Vorbericht; KI-Korrekturablauf mit K1–K9-Prüfungen; Messung; Selbstdiagnose; geschützte Bereitstellungen.
- **getestet:** alle oben genannten automatisch (CI grün, Chromium und WebKit).
- **im Betrieb nachgewiesen:**
  - durchgehender Agent-Takt;
  - tägliche Gesundheitsprüfung ohne Störung;
  - Bereitstellung durch den Gründer ohne Claude;
  - ein unbekannter Übungsfehler vollständig selbstständig gelöst (9/9).
- **nicht nachgewiesen:**
  - produktive Unternehmensarbeit des Agenten;
  - Zeitersparnis;
  - geschäftliche Wirkung;
  - Lösung echter Betriebsfehler durch die KI.

Bestandene automatische Tests sind keine Garantie für echte Geräte.
