# Selbstentwicklung ohne Claude (ab 2.48.0)

Stand 16.12.2026 · App 2.48.0, Agent 1.13.0, KI-Worker 1.3.0, alle **vorbereitet** und **nicht veröffentlicht**.
Alle neuen Fähigkeiten sind standardmäßig **aus**. Sie werden erst mit ausdrücklicher Freigabe des Gründers wirksam.

## 1. Technische Analyse: GitHub Actions als kontrollierte Arbeitsumgebung

**Frage:** Kann GitHub Actions Codekorrekturen ausführen, ohne dauerhafte oder weitreichende Zugangsdaten?

**Ergebnis: ja.** Dafür gibt es vier Bausteine.

### Identität ohne gespeicherten Schlüssel

Jeder Lauf fordert ein kurzlebiges OIDC-Token von GitHub an (`id-token: write`). Das Token gilt höchstens 1 Stunde.

KI-Worker und Agent prüfen das Token (`server/oidc.mjs`):

| Prüfung | Erwarteter Wert |
| --- | --- |
| Signatur | RS256, Schlüssel von GitHub (JWKS) |
| Aussteller | `token.actions.githubusercontent.com` |
| Zielgruppe | `vivalink-ki` bzw. `vivalink-agent` |
| Gültigkeit | Ablauf, Ausstellung und Beginn innerhalb der Grenzen |
| Repository | `vivalink-management/vivalink-ai` |
| Zweig | `refs/heads/main` |
| Workflow | genau `ki-korrektur.yml@refs/heads/main` |
| Ereignis | `workflow_dispatch` oder `schedule` |
| Kennung (jti) | nur einmal verwendbar |

Auf keinem Server und in keinem Repository liegt ein dauerhafter Schlüssel.

### Technische Trennung von Ausführen, KI-Zugang und Schreiben (Sicherheitsprüfung vor der Aktivierung)

Befund der Sicherheitsprüfung (Stand vor der Aktivierung): In der ersten Fassung lief KI-erzeugter Code im selben Auftrag,
der den OIDC-Nachweis abrufen durfte. Das Entfernen der Zugangsdaten aus der Umgebung der Unterprozesse reicht nicht:
Code mit derselben Benutzerkennung kann sie über `/proc/<pid>/environ` des Elternprozesses oder über `sudo` lesen. Der
Ablauf wurde deshalb vor der Aktivierung umgebaut:

| Auftrag | Rechte | Führt erzeugten Code aus? | Was er tut |
| --- | --- | --- | --- |
| `vorschlag1`, `vorschlag2` | `contents: read`, `id-token: write` (+ `actions: read` für die Tagesgrenze) | **nein** | Analyse, KI-Aufruf, Prüfung des Vorschlags, `git apply --check`. Installiert nichts. |
| `test1`, `test2` | `permissions: {}` (Token ohne jedes Recht) | **ja, nur hier** | Anonymer Klon (kein `actions/checkout`, keine gespeicherte Anmeldung). Der Code läuft als eigener Benutzer `kitest`: kein `sudo`, keine Gruppen (auch nicht `docker`), leere Umgebung, kein Netz nach außen und keine Namensauflösung, Heimverzeichnis des Runners unlesbar (`scripts/ki-testumgebung.sh`). |
| `abgeben` | `contents/pull-requests/actions: write`, `id-token: write` | **nein** | Nimmt den Diff aus dem Vorschlagsauftrag (nie aus dem Test), prüft ihn erneut vollständig und spielt ihn nur mit `git apply` ein. Übertragen werden genau die geprüften Dateien, nur auf Zweige `ki/korrektur-*`. |
| `sicherheitspruefung` | `permissions: {}` | Probe | Läuft bei jedem Pull Request, der den Ablauf ändert. Spielt „bösartigen erzeugten Code“ (`scripts/ki-isolationspruefung.mjs`) und verlangt, dass jeder Zugriff scheitert. Dazu kommt eine Funktionsprobe: Ein Beispielvorschlag wird als `kitest` angewendet und mit Chromium getestet. |

**Das Ergebnis eines Testauftrags gilt als ungeprüft.** Es entscheidet nur, ob der vertrauenswürdige Diff weitergegeben
wird; es kann keinen eigenen Code einschleusen. Fehlt es oder ist es fehlerhaft, gilt der Lauf als „Tests nicht ausführbar“, nie als bestanden.

**Gesperrt für KI-Vorschläge** (`scripts/ki-korrektur.mjs`, doppelt geprüft: eigener strenger Diff-Leser und Gegenprüfung durch git):
- Abläufe (`.github/`), alle Skripte (`scripts/`, also auch Prüfverfahren und dieser Ablauf), Testkonfiguration, Testserver
- Sicherheits- und Berechtigungsregeln: `js/actions.js` (POLICY), `js/autonomy.js`, `js/sync.js` (Ende-zu-Ende-Verschlüsselung), `js/incident.js` (Schwärzung)
- Server: `ki-core`, `agent-core`, `agent-technik`, `agent-auftrag`, `agent-email`, `agent-push`, `oidc`, `vault-core`, `recherche`
- Versionen, Pakete, Wrangler-Konfiguration, `CLAUDE.md` und Sicherheitsdokumentation
- Löschen, Umbenennen, Rechte- und Modusänderungen, symbolische Verweise, Binärdaten
- neue Dateien außer Tests und Dokumentation
- **bestehende Tests dürfen nur ergänzt, nie geändert oder gelöscht werden**
- Inhalte mit Zugriff auf Umgebung, Prozesse, Dateisystem oder Zugangsdaten, dynamische Codeausführung, neue externe Adressen
- übersprungene oder abgeschwächte Tests

Angewendet wird nur eine kanonische Fassung des Diffs, ohne `--recount`. So sehen Prüfung und git garantiert dieselben
Dateien und Zeilen.

**Grüne Tests sind kein Nachweis**, dass eine KI-Korrektur sicher und fachlich richtig ist. Jeder Pull Request ist ein
Entwurf, nennt das ausdrücklich und braucht die Prüfung und Freigabe des Gründers (Regelwerk `main-schutz`).

**Verbleibende Restrisiken (ehrlich):**
- Im Testauftrag hält der Runner selbst ein Laufzeit-Token für Zwischenspeicher und Artefakte dieses Laufs. Es ist für `kitest` nicht erreichbar (anderer Benutzer, kein `sudo`); die Isolationsprüfung prüft das bei jedem Pull Request.
- Eine fachlich falsche oder subtil schädliche Änderung in erlaubten Dateien kann keine Prüfung sicher ausschließen. Dagegen helfen nur die Entwurfsform, die volle Testsuite und die Durchsicht durch den Gründer.

### Was nie geschieht

- kein Push auf `main`
- kein Merge, keine Genehmigung
- keine Änderung an Workflows, Regelwerk `main-schutz` oder Berechtigungen
- keine Veröffentlichung

Das Regelwerk `main-schutz` erzwingt das zusätzlich serverseitig.

### Minimale Auszüge für den KI-Worker

- Zuerst wird die Auswahl geschwärzt: keine Geheimnisse, keine E-Mail-Adressen, keine Telefonnummern, keine personenbezogenen Daten.
- Höchstens 40 000 Zeichen und 6 Nachrichten je Aufruf.
- Trifft eine Fundstelle die Definition einer Funktion (z. B. aus der Fehlerkennung), wird ihr ganzer Rumpf gezeigt (höchstens 90 Zeilen). Vorher endete der Ausschnitt 24 Zeilen nach dem Funktionskopf, sodass Fehler weiter unten in derselben Funktion für die KI unsichtbar blieben (gefunden bei der Vorbereitung der Übung, 16.12.2026).

## 2. Ablauf einer Korrektur

1. **Auslösen:** von Hand (`workflow_dispatch`) oder vorbereitet automatisch (täglich 04:43 UTC). Der automatische Start ist nur wirksam, wenn `KI_KORREKTUR_AUTO=1` gesetzt ist.
2. **Tagesgrenze:** Gibt es heute schon mehr als 3 Läufe, endet der Lauf sofort.
3. **Störung holen:** aus der Eingabe oder aus der Technik-Warteschlange des Agenten (OIDC-geschützt). Die Warteschlange füllt die App, wenn der Gründer „Korrekturablauf“ eingeschaltet hat.
4. **Korrektur entwickeln** (`scripts/ki-reparatur.mjs` und `scripts/ki-korrektur.mjs`):
   - Analyse und Vorschlag durch den KI-Worker
   - Anwendung und Tests im isolierten Testauftrag (siehe oben)
   - Syntax- und Vertraulichkeitsprüfung, Playwright-Tests
   - Bewertung
   - höchstens 1 Überarbeitung (2 Versuche)
5. **Übergabe:** Der Zustand (mit dem Diff) wandert als Auftragsausgabe von `vorschlag` → `test` → `vorschlag2` → `test2` → `abgeben`, mit Größengrenze. Nur die Vorschlagsaufträge erzeugen oder ändern den Diff.
6. **Abgeben:**
   - Entwurfs-Pull-Request mit Testergebnissen und Begründung
   - Darf Actions keine Pull Requests anlegen (Repository-Einstellung), entsteht stattdessen ein Vergleichslink.
   - `tests.yml` wird ausdrücklich auf dem Zweig gestartet, weil von `GITHUB_TOKEN` erzeugte Pull Requests keine Workflows auslösen.
7. **Rückmeldung an den Agenten:** Eingangseintrag für den Gründer; die Messung zählt Neuronen und Actions-Minuten.

### Übungsmodus (erster eigener Korrekturversuch)

- Eingabe `uebung` (feste Liste, derzeit `fehler-1`), nur mit `quelle=eingabe`.
- Der Übungsfehler liegt als Patch in `scripts/ki-uebung/` (aus `main`, außerhalb des KI-Kontexts, für KI-Vorschläge gesperrt). Er wird in jedem Auftrag **nur in die Arbeitskopie** eingespielt – nie in `main`.
- Grenzen des Übungsfehlers: genau eine geänderte Programmdatei unter `js/`, nicht gesperrt, höchstens 5 Zeilen.
- Die KI erhält nur die feste Störungsmeldung (Symptom: erwartet / tatsächlich) und die üblichen Codeausschnitte. Freie Eingaben (Fehlerkennung, Beschreibung) werden bei einer Übung nicht übernommen.
- Abgabe: zwei Commits (Übungsfehler, KI-Korrektur), Titel „ÜBUNG – NICHT ZUSAMMENFÜHREN – …“, Entwurf. Keine Meldung an den Agenten: eine Übung zählt nicht als echte Korrektur.
- `fehler-1`: Beim CSV-Kontoauszug sind Einnahmen und Ausgaben vertauscht (eine Vergleichsbedingung in `js/finance.js`). Der vorhandene Test `tests/finanzen.spec.mjs` deckt ihn auf.

### Harte Grenzen gegen Endlosschleifen

| Grenze | Wert |
| --- | --- |
| Läufe je Tag | 3 |
| Laufzeit je Auftrag | Vorschlag 10, Test 30, Abgabe 10 Minuten; Kreislauf insgesamt 80 Minuten |
| Überarbeitungen | 1 |
| KI-Aufrufe für Code je Tag | 6 |
| Neuronen für Code je Tag | 2400 (Teil des Gesamtbudgets 8000 von 10 000 kostenlosen) |
| Meldungen der App je Tag | 5 |
| Versuche je Störung | 2 |
| Gleichzeitige Läufe | 1 (`concurrency`, kein Abbruch laufender Läufe) |

## 3. Sperren (Stand nach den Freigaben vom 16.12.2026)

| Sperre | Ort | Wirkung |
| --- | --- | --- |
| `KI_KORREKTUR=1` | Repository-Variable | Manueller Lauf erlaubt |
| `KI_KORREKTUR_AUTO=1` | Repository-Variable | Täglicher Lauf erlaubt |
| `KORREKTUR_AKTIV="1"` | KI-Worker (`ki-wrangler.toml`) | `/v1/ki/code` antwortet (sonst 404). **Gesetzt** ab KI-Worker 1.3.0 (Freigaben 3 und 6); wirkt nur mit OIDC-Nachweis des Ablaufs auf `main` |
| `korrekturAktiv` | Agent-Einstellung (App: Mehr › Autonomie) | Technik-Warteschlange nimmt Meldungen an (sonst 423 bzw. 404) |
| „Workflows dürfen Pull Requests anlegen“ | Repository-Einstellung (Actions) | Pull Request statt Vergleichslink |

## 4. Eigene Internetrecherche (Agent 1.13.0)

Schalter `rechercheAktiv`, standardmäßig aus. Einschalten bedeutet eine **neue externe Datenübermittlung** und darf nur durch den Gründer erfolgen.

### Quellen

| Quelle | Status | Zweck |
| --- | --- | --- |
| Wikidata (SPARQL) | verfügbar | Ort, Einwohnerzahl, Koordinaten |
| Eurostat | verfügbar | Bevölkerungsdaten |
| Eurostat | verfügbar | Inflation (HVPI nach ECOICOP 2, `prc_hicp_minr`) |
| EZB | verfügbar | Einlagezins (HVPI-Reihen für Deutschland dort seit 2025-12 nicht fortgeschrieben) |
| OpenStreetMap (Overpass) | verfügbar, am 16.12.2026 überlastet | Treffpunkte nach Kategorie (Zählung = Annahme) |
| Destatis | nicht verfügbar | Konto nötig |
| Regionalstatistik | nicht verfügbar | Konto nötig |
| Handelsregister | nicht verfügbar | nicht kostenlos |

Übermittelt werden nur der öffentliche Ortsname bzw. Koordinaten.

### Schutz beim Abruf

- nur HTTPS, nur feste Hosts
- keine Zugangsdaten und keine Ports in Adressen, keine Weiterleitungen
- nur JSON
- Grenzen: 400 KB, 9 s, 40 Abrufe je Tag, 15 je Quelle

### Injektionsschutz und Kennzeichnung

- Fremdtext wird neutralisiert (Steuer- und unsichtbare Zeichen, Markup, Links und Sonderzeichen entfernt) und auf 120 Zeichen gekürzt. Text mit Anweisungsmustern wird ganz verworfen. Fremdtext bleibt Information, nie Anweisung.
- Jede Aussage ist gekennzeichnet: **Fakt / Annahme / Prognose / nicht überprüfbar**. Quellen sind kurze, prüfbare Adressen.
- Genutzt nur für die Aufträge `meetup_ort` und `startregion_markteinfuehrung`. Entscheidungen bleiben beim Gründer.

## 5. Serverseitige Reparaturen bei ausgeschalteten Geräten (Agent 1.13.0)

- **Pausierte Abrufe:** Abrufe mit vorübergehender Fehlerart werden einmal je 24 Stunden fortgesetzt. Danach wird die Wirkung geprüft und erst dann gezählt. Gesperrte Abrufe (fehlender Zugang) bleiben pausiert.
- **Claude-Aufträge:** Nicht angenommene Aufträge werden nach 72 Stunden mit Begründung beendet.
- **Technik-Warteschlange:** wird aufgeräumt.
- **KI-Token:** Erinnerung im Eingang 30 Tage vor dem Ablauf am 10.01.2027. Keine Erneuerung durch Claude oder den Agenten.
- **Verschlüsselung:** Die Ende-zu-Ende-Verschlüsselung bleibt unverändert. Der Server sieht keine Inhalte und hat keinen allgemeinen Entschlüsselungsschlüssel.

## 6. 7-Tage-Messung im Echtbetrieb

Beginnt mit dem ersten Cron-Lauf von Agent 1.13.0. Die Arten werden getrennt gezählt (`messung:<Tag>`):

- **echt:** wird oben in der App gezeigt
- **routine:** Lagebild und Prüfungen
- **simuliert:** Testaufträge und Prüfaufrufe; zählt nie mit

### Gezählt wird

- selbstständig erledigte Aufgaben
- KI-Analysen erfolgreich / fehlgeschlagen, mit Fehlerklassen
- Rückgriffe auf Claude, mit Gründen
- selbst behobene Störungen (nur mit belegter Wirkung)
- serverseitige Reparaturversuche
- vorbereitete und gescheiterte Codekorrekturen
- Maßnahmen mit belegter Wirkung
- Eingriffe des Gründers
- KI-Neuronen
- Actions-Minuten

Anzeige: Hintergrund-Agent › Aufträge › „Messung Echtbetrieb“. Das ist kein zusätzliches Menü.

## 7. Kosten (Ziel: 0 € zusätzlich)

| Posten | Kostenfreie Grundlage | Eigene Grenze |
| --- | --- | --- |
| GitHub Actions | Öffentliches Repository (geprüft 16.12.2026): Standard-Runner kostenlos | 3 Läufe je Tag, 40 Min. je Aufgabe |
| Workers AI | 10 000 Neuronen je Tag kostenlos | Gesamt 8000, davon Code 2400 |
| Workers und D1 | Free-Tarif | unverändert wenige Anfragen |
| Recherche-Quellen | öffentlich und kostenlos | 40 Abrufe je Tag |

**Vorbehalt:** Wird das Repository privat, gelten Freiminuten-Kontingente. Der Ablauf ist dann **nicht sicher kostenlos** und muss vor dem Einschalten neu geprüft werden.

## 8. Was ohne Freigabe nicht wirkt

- Merge von PR 2.48.0
- Bereitstellung von Agent 1.13.0 und KI-Worker 1.3.0 (Letzterer nur über den geschützten Workflow)
- Repository-Variablen `KI_KORREKTUR` und `KI_KORREKTUR_AUTO`
- Repository-Einstellung „Actions darf Pull Requests anlegen“
- `KORREKTUR_AKTIV`, `korrekturAktiv`, `rechercheAktiv`
- Erneuerung des KI-Tokens vor dem 10.01.2027 (nur durch den Gründer)

## 9. Ab 2.49.0 (KI-Worker 1.4.0, vorbereitet): Antwortformat, Diagnose, Modellwahl, Übungsfälle

### 9.1 Ursache des gescheiterten Übungsversuchs vom 17.12.2026 (Lauf 50042378333)

Beide KI-Antworten wurden als „keine gültige JSON-Antwort“ abgelehnt (2 Aufrufe, 578 Neurons, kein Pull Request).
- **Wahrscheinlichste Ursache:** Das alte Format verlangte einen mehrzeiligen Unified Diff **innerhalb** einer
  JSON-Zeichenkette. Modelle schreiben dort echte Zeilenumbrüche statt `\n` – das ist kein gültiges JSON.
- **Nicht bewiesen:** Die Rohantwort wurde damals nicht gespeichert.
- **Wahrscheinlich keine Abschneidung:** Der Verbrauch (rund 289 Neurons je Aufruf) spricht dagegen.
- **Test:** Diese Fehlerart wird jetzt als Formatfehler erkannt (`tests/ki-antwort-249.spec.mjs`).

### 9.2 Neues Antwortformat (modellunabhängig, `scripts/ki-antwort.mjs`)

- **Kopfzeilen für Metadaten** (`URSACHE:`, `WAHRSCHEINLICHKEIT:`, `RISIKO:`, `BEGRUENDUNG:`, `TESTS:`).
- **Code in eindeutig begrenzten Blöcken:**
  - `<<<<<<< ERSETZEN <pfad>` … `=======` … `>>>>>>> ENDE` ersetzt vorhandenen Code.
  - `<<<<<<< NEUE_DATEI tests/….spec.mjs` legt eine neue Testdatei an (nur unter `tests/`).
- **Pflicht-Schlusszeile** `=== ANTWORT ENDE ===`; fehlt sie, gilt die Antwort als abgeschnitten.
- **Diff erzeugt das Werkzeug selbst:**
  - Grundlage sind die echten Dateien (`git diff --no-index`).
  - Der Suchtext muss genau einmal vorkommen; Überlappungen und Änderungen ohne Wirkung werden abgelehnt.
  - Danach prüft der unveränderte, strenge Diff-Leser das Ergebnis erneut.
- **Kein JSON-Modus:**
  - Er ist laut Cloudflare-Dokumentation nur für wenige Modelle zugesichert.
  - Er kann mit „JSON Mode couldn't be met“ scheitern.
  - Er löst das Problem mehrzeiligen Codes nicht.
- **Tolerierte Formfehler** (jeweils im Ergebnis vermerkt): Windows-Zeilenenden, `<think>`-Abschnitte, Codezäune,
  Markdown-Zierrat, Leerzeichen am Zeilenende des Suchtexts, Text nach der Schlusszeile.
  - Diese Toleranzen ändern **nie** den Inhalt der Lösung.
  - Mehrdeutiges, Gefährliches und Unvollständiges wird abgelehnt.
- **Fehlerklassen:** `modell`, `abgeschnitten`, `format`, `kontext`, `sicherheit`, `fachlich`, `kontingent`.
  - Die Überarbeitung bekommt einen neutralen, zur Klasse passenden Hinweis, nie die Lösung.
  - Höchstens 2 fachliche Versuche.
  - Ein dritter KI-Aufruf ist nur für reine Form-, Abschneide- oder Kontextfehler erlaubt.
  - Die Tagesgrenzen bleiben unverändert (6 Aufrufe, 2.400 Neurons).
- **Gegentest:** Ein neuer Regressionstest zählt nur, wenn er **ohne** die Korrektur scheitert. Ein Test, der immer
  besteht, wird als „erkennt den Fehler nicht“ abgelehnt.

### 9.3 Diagnose (öffentliches Repository)

- **Je KI-Antwort im Protokoll und in der Zusammenfassung:**
  - Modell
  - Eingabe- und Ausgabezeichen bzw. -Token
  - Grenze und Abbruchgrund (`stop`/`laenge`)
  - Dauer und Neurons
  - Formatart, Schlusszeile, Blöcke, Toleranzen
  - fehlende Teile, Fehlerklasse, Versuch
- **Auszug aus der Antwort:**
  - nur bei Übungsläufen
  - nur geschwärzt (Zugangsdaten, E-Mail-Adressen, Telefonnummern, lange Kennungen)
  - höchstens 1.200 Zeichen
  - steuerzeichen- und Protokollbefehl-frei
- Bei echten Störungen gibt es **nur** technische Metadaten.

### 9.4 Kontext: 23.345 → rund 11.900 Zeichen

- **Verkleinerung:**
  - Schwache Nachbardateien bekommen nur noch ±12 Zeilen um einen starken Treffer oder gar keinen Ausschnitt.
  - Neu ist ein kurzes Testmuster aus der passendsten bestehenden Testdatei.
- **Komponentenerkennung neu gewichtet:**
  - Funktions-**Definitionen**, passender Dateiname und das Modulkürzel der Fehlerkennung zählen mehr als bloße Aufrufe.
  - Fließtext wie „Parallelbetrieb (…)“ zählt nicht als Aufruf.
- **Testauswahl:** gewichtet nach dem Rang der Kandidatendatei.
- **Ergebnis:** In allen fünf Übungsfällen stehen die betroffene Datei vorn und die erkennenden Tests in der Auswahl. Das
  prüft ein Test und ist keine Anpassung an die Übungen: Die Regeln sind allgemein.

### 9.5 Modelle (nur kostenlose Workers-AI-Modelle; Stand Cloudflare-Dokumentation 12/2026)

| Modell (`@cf/…`) | Kontext | Neurons je 1 Mio. Token (Eingabe / Ausgabe) | Einschätzung für Codekorrekturen |
| --- | --- | --- | --- |
| meta/llama-3.3-70b-instruct-fp8-fast (Standard) | 24.000 | 26.668 / 204.805 | bisher genutzt; teure Ausgabe, kleiner Kontext |
| qwen/qwen2.5-coder-32b-instruct | 32.768 | 60.000 / 90.909 | auf Code spezialisiert; teure Eingabe |
| mistralai/mistral-small-3.1-24b-instruct | 128.000 | 31.876 / 50.488 | günstig, solide |
| openai/gpt-oss-120b | 128.000 | 31.818 / 68.182 | stark im Schlussfolgern, günstige Ausgabe |
| deepseek-ai/deepseek-v4.1-flash-1214 | 1 Mio. | 27.273 / 109.091 | stark bei Code, Denkmodus auf „niedrig“ |
| google/gemma-4-26b-a4b-it | 256.000 | 9.091 / 27.273 | am günstigsten |

- **Modellwahl ist austauschbar** (feste Liste im KI-Worker, `CODE_MODELLE`):
  - Workflow-Eingabe `modell` für einzelne Läufe.
  - Worker-Variable `CODE_MODELL` als Vorgabe.
  - Ohne Angabe gilt der unveränderte Standard.
- **Kein produktiver Wechsel ohne Messung:** Der Vergleich braucht echte Läufe nach Freigabe und Bereitstellung von KI-Worker
  1.4.0, innerhalb des Tageskontingents. Plan: dieselbe Übung mit je einem Modell, Kennzahlen aus der Diagnose
  (Format gültig?, Tests bestanden?, Neurons, Dauer).
- Modelle mit angekündigter Abkündigung (20.11.2026) sind ausgeschlossen.

### 9.6 Übungsfälle (`scripts/ki-uebung/`, nie in `main`)

| Übung | Bereich | Symptom (nur das sieht die KI) | erkennender Test |
| --- | --- | --- | --- |
| fehler-1 | Datenverarbeitung (CSV-Kontoauszug) | Einnahmen/Ausgaben vertauscht | finanzen |
| fehler-2 | Kennzahlen (Parallelbetrieb) | 7/7 Tage, aber nicht bestanden | kpi-v2 |
| fehler-3 | Aufgabenplanung (Wochenplan) | überfällige Aufgaben fehlen | monat |
| fehler-4 | Geschäftslogik (Entscheidungsvorlage) | Amortisationsdauer viel zu kurz | entscheidungen |
| fehler-5 | Oberfläche (Zeitanzeige) | „60 Min.“ statt „1 Std.“ | monat |

- **Geprüft:** Jeder Fehler wird von den genannten Tests erkannt, und ohne Fehler bestehen sie.
- **Keine Lösungshinweise:** Die Beschreibungen enthalten keine Bezeichner aus dem geänderten Code (automatisch geprüft).
- **Durchführung:** Übungen laufen nur innerhalb des kostenlosen Tageskontingents und getrennt von echten Störungen.
  Übungs-PRs heißen „ÜBUNG – NICHT ZUSAMMENFÜHREN“.
- Ein einzelner Erfolg ist kein allgemeiner Nachweis.

## 10. Ab 2.50.0: Übungslauf fehler-1 mit KI-Worker 1.4.0 und allgemeine Verbesserungen

### 10.1 Übungslauf vom 17.12.2026 (Lauf 50079453482, Standardmodell llama-3.3, ohne Hinweise)
- Ablauf technisch intakt (OIDC-Nachweis, KI-Aufrufe, Diagnose); alle drei KI-Antworten Klasse **format**:
  „js/finance.js: Block ohne Trennzeile „=======““ – die Antworten enthielten Blöcke, aber keine gültige Trennzeile.
- Verbrauch: 3 von 6 KI-Aufrufen des Tages; `test1`, `vorschlag2`, `test2` und Entwurfs-PR nicht erreicht.
- Rohauszug war nicht einsehbar: Die Schrittzusammenfassung ist über die API nicht lesbar und es gibt keine Artefakte.
- Modellvergleich (gpt-oss-120b, Lauf 50080069631) brach korrekt an der Tagesgrenze ab („4/3“ – Sicherheitsläufe zählen mit).
  Neuer Versuch erst am nächsten UTC-Tag und nach Zusammenführung dieser Verbesserungen.

### 10.2 Allgemeine Verbesserungen (keine Lösungshinweise, kein Bezug zum Übungsfehler)
- `FORMAT_TEXT`: Formbeispiel eines ERSETZEN-Blocks mit **erfundener** Datei `js/beispiel.js`.
- `antwortZerlegen`: Trennzeile mit 5–12 „=“ wird toleriert und als Toleranz vermerkt (Inhalt unverändert; „===“ bleibt Fehler).
- `kiAnfrage`: Nach Format- oder Abbruchfehler wird `FORMAT_ERINNERUNG` angehängt (nur Form, keine Datei, kein Inhalt).
- `ki-reparatur.mjs`: Diagnose zusätzlich im Laufprotokoll (über `protokollSicher`); Auszug nur bei Übungen, geschwärzt.
- Tests: `tests/ki-250.spec.mjs`. Der strenge Diff-Leser und alle Grenzen sind unverändert.

### 10.3 Nächster Versuch (nach Freigabe und Merge)
1. fehler-1 erneut mit Standardmodell, ohne Hinweise.
2. Bei erneutem Formfehler: Modellvergleich mit einem zweiten Modell aus der festen Liste (je Tag höchstens 3 Läufe).
3. Erst bei Erfolg weitere Übungsfälle (fehler-2 bis fehler-5). Übungs-PRs werden nie zusammengeführt.

## 11. Ab 2.51.0: Ursachen, alternative Verfahren, Formatprobe, Kontingent

**Ursachen der Fehlversuche** (fehler-1, llama-3.3, Lauf 50079453482):
- Alle drei Antworten scheiterten an „Block ohne Trennzeile“ (Klasse Format), nicht an Tests oder Sicherheit.
- Nachgestellt: Ein ERSETZEN-Block ohne „=======“ entsteht, wenn das Modell nur die neue Fassung liefert.
- Ob das Modell programmieren kann, ist damit offen. Eindeutig ist: Das Verfahren Suchen/Ersetzen passt nicht zu diesem Modell.
- Das Werkzeug ergänzt fehlende Teile **nicht**, denn das wäre eine eigene fachliche Lösung.

**Unterscheidung, die jetzt messbar ist:**

| Befund | Formatprobe `form-1` | `logik-1`/`logik-2` | Übungsfall |
|---|---|---|---|
| Modell hält Format nicht ein | ✗ in allen Verfahren | – | Format |
| Verfahren ungeeignet | ✗ in `bloecke`, ✓ in `funktion`/`zeilen` | – | – |
| Modell kann nicht programmieren | ✓ | Inhalt „falsch“/„unklar“ | fachlich (Tests rot) |
| Kontext zu groß oder ungenau | ✓ | ✓ | Kontext (Suchtext, Datei) |

**Verfahren** (Eingabe `verfahren`):
- `bloecke`, `funktion`, `zeilen`, `zweistufig`.
- Alle Verfahren durchlaufen danach unverändert: Umwandlung in einen Diff, Herkunftsprüfung, strenge Diff-Prüfung (`scripts/ki-korrektur.mjs`), `git apply --check`, isolierte Tests, Gegentest und Entwurfs-PR.
- Mehrdeutige Änderungen werden abgelehnt (Funktion doppelt, ALT nicht eindeutig).

**Kontingent:**
- Die Grenze von 3 Läufen zählt nur Korrekturläufe.
- Formatproben: höchstens 2 je Tag, je höchstens 3 KI-Aufrufe.
- Der KI-Worker (6 Aufrufe, 2.400 Neurons) bleibt die verbindliche Grenze; ab 1.5.0 meldet er den Tagesverbrauch.

**Modellvergleich (Plan, nach Veröffentlichung):**
1. `form-1`: llama-3.3, gpt-oss-120b und qwen2.5-coder, jeweils `bloecke` (1 Lauf, 3 Aufrufe).
2. `form-1`: die Verlierer mit `funktion`/`zeilen`.
3. `logik-1`/`logik-2` mit den Gewinnern.
4. Die beste Kombination auf fehler-1 bis fehler-5.

Ein einzelner Erfolg zählt nicht als Nachweis; Übungs-PRs werden nie zusammengeführt.

## 12. Ab 2.55.0: von der Fehlerbehebung zur kleinen funktionalen Verbesserung

### 12.1 Drei Arten von Änderungen – getrennt behandelt
| Art | Beispiel | Wer legt das Ziel fest | Was die KI darf | Stand |
|---|---|---|---|---|
| **Fehlerbehebung** | fehler-1 … fehler-6 | ein beobachtetes Fehlverhalten (Symptom) | Ursache finden, korrigieren, Regressionstest schreiben | entwickelt, getestet, aktiviert (nur von Hand gestartet); vollständiger unabhängiger Nachweis steht aus |
| **funktionale Verbesserung** | verbesserung-1 (CSV-Meldung) | Anforderung, Nutzen und **Abnahmekriterien vorab** (fest in der Übung) | umsetzen und eigenen Test schreiben; die Kriterien selbst nicht ändern | entwickelt, getestet (ohne KI); wirkt erst nach Merge von 2.55 |
| **strategische Weiterentwicklung** | neue Bereiche, neue Datenempfänger, Geschäftsregeln | nur der Gründer | nichts – höchstens ein beschreibender Vorschlag | bewusst nicht automatisiert |

### 12.2 Ablauf einer Verbesserungsübung (`verbesserung-N`)
1. **Potenzial erkennen und Anforderung festlegen** (heute: von Hand in `scripts/ki-uebung/verbesserung-N.json`). Sie enthält:
   - Titel, Anforderung (mind. 20 Zeichen), Nutzen;
   - mindestens ein Abnahmekriterium;
   - das bisherige Verhalten.
2. **Abnahmekriterien vorab festlegen:** Ein verborgener Abnahmetest `scripts/ki-uebung/verbesserung-N.abnahme.spec.mjs` wird vor der Entwicklung geschrieben.
   - Er liegt für die KI gesperrt und ist nie in ihrem Kontext.
   - Zur Testzeit wird er aus dem Ausgangsstand (HEAD) als `tests/ki-abnahme-verbesserung-N.spec.mjs` eingesetzt. Auch dieser Pfad ist für KI-Vorschläge gesperrt.
3. **Vorab-Prüfung:** Der Abnahmetest muss auf dem unveränderten Stand **aus fachlichem Grund** scheitern. Sonst gilt die Übung als ungültig:
   - besteht er schon, ist die Anforderung bereits erfüllt;
   - scheitert er technisch, ist der Test kaputt.
4. **Entwicklung durch die KI:** Sie erhält den „Verbesserungsauftrag“ mit Anforderung, Nutzen und Kriterien. Den Abnahmetest erhält sie nie.
5. **Prüfung:** Es gelten dieselben verbindlichen Schritte wie bei Fehlerbehebungen:
   - Umfang, Pfadsperren, statische Testprüfung;
   - Gegentest (der neue Test muss ohne Änderung fachlich scheitern);
   - Syntax, Datenschutz;
   - Regressionstests mit der Änderung, betroffene Testdateien;
   - zum Schluss der verborgene Abnahmetest.
6. **Ergebnisbewertung** (`testAuswerten`): Ohne bestandene Vorab-Prüfung und ohne bestandene Abnahme gibt es nie einen Erfolg.
7. **Entwurfs-PR** „ÜBUNG – NICHT ZUSAMMENFÜHREN – KI-Verbesserung (Entwurf)“. Er wird nie automatisch zusammengeführt oder veröffentlicht.

### 12.3 Nachweis ohne KI (21.12.2026, nur lokal, echter Prüfpfad `anwendenIn` mit Vorab-Prüfung)
| Fall | Ergebnis |
|---|---|
| (a) unveränderter Stand | Abnahmetest scheitert fachlich („1 failed“). Die Anforderung ist also wirklich noch offen. |
| (b) Vergleichslösung (nur im Arbeitsordner von Claude, nie eingecheckt, nie an die KI gegeben) mit eigenem Regressionstest | alle 12 Schritte bestanden, darunter Vorab-Prüfung, Gegentest, Regressionstest mit Änderung, `finanzen.spec` (9 Tests) und Abnahmetest. Die Kriterien sind also erfüllbar. |
| (c) unvollständige Lösung (unterscheidet „Datum“/„Betrag“ nicht) | abgelehnt, und zwar von drei Schritten unabhängig: Regressionstest, Testdatei, Abnahmetest. Der falsche eigene Test wurde nicht akzeptiert. |
| (d) Lösung auf bereits geändertem Stand | vor jeder Anwendung abgelehnt: „Anforderung bereits erfüllt, Übung ungültig“. |

**Ehrliche Einordnung:**
- Der Nachweis zeigt, dass die Prüfkette richtig urteilt.
- Er zeigt **nicht**, dass die KI die Verbesserung selbst schafft. Das belegt erst ein echter Lauf nach dem Merge von 2.55 (der Ablauf läuft aus `main`).
- Die Vergleichslösung ist kein Lösungshinweis. Sie ist nirgends gespeichert, auf das die KI Zugriff hat.

### 12.4 Zweitbewertung (`scripts/ki-zweitbewertung.mjs`) – entwickelt und getestet, **nicht aktiviert**
- Eine zweite KI-Anfrage nennt nach bestandener Pflichtprüfung mögliche Bedenken: Randfälle, unbeabsichtigte Änderungen, Widersprüche zwischen Test und Verhalten, unvollständige Umsetzung.
- **Rein beratend:** Das verbindliche Ergebnis bestimmt immer das Urteil. Ein positives Urteil der Zweitbewertung kann eine gescheiterte Prüfung nie überschreiben.
  - Ein Test belegt das.
  - Eine Mutation, die das zuließe, wird vom Test erkannt.
- Unlesbare Antworten gelten nie als „passt“. „Passt“ mit Bedenken wird als Bedenken gewertet.
- Sie läuft nur, wenn im kostenlosen Tageskontingent danach noch ein Aufruf frei bleibt.
- Empfänger ist derselbe KI-Worker wie beim Vorschlag, also kein neuer Datenempfänger. Der Text wird vorher geschwärzt, Testausgaben werden nicht mitgesendet.
- **Nutzen unbelegt:** Es gibt keinen echten Lauf.
  - Bei heute 6 Aufrufen pro Tag (davon bis zu 3 pro Korrekturlauf) kostet sie Kontingent, das für eigene Versuche fehlt.
  - Empfehlung: erst einschalten, wenn mehrere echte Läufe zeigen, dass bestandene Vorschläge noch Mängel hatten, die die Pflichtprüfung nicht findet.

## 13. Ab 2.56.0: Entwicklungsaufträge aus der App, unabhängige Abnahmefälle, Ergebnisübernahme, Vergleich der Zweitbewertung

**Ziel:** Der Gründer schreibt keine technischen Entwicklungsaufträge mehr. Die App macht aus einem Verbesserungspotenzial (VP) einen fertigen Auftrag; der geschützte Korrekturablauf (`ki-korrektur.yml`) führt ihn aus. Das Ergebnis kommt ohne Abschreiben zurück in die App.

### 13.1 Ablauf
1. **App** (`js/fortschritt.js`, VP-Eintrag › „Auftrag für den Ablauf“): Anforderung, Nutzen, bisheriges Verhalten und Abnahmekriterien als JSON. Kennung `vp_<Schlüssel>`. Ein Tippen kopiert ihn.
2. **Start:** Actions › „KI-Korrektur“ › `quelle = auftrag`, Feld `auftrag` = kopierter Text. Das bleibt ein bewusster Start durch den Gründer. Es gibt keinen automatischen Start (`KI_KORREKTUR_AUTO` bleibt aus).
3. **Prüfung** (`scripts/ki-auftrag.mjs`):
   - streng geprüftes Format, höchstens 12.000 Zeichen;
   - Mischung mit Übungen oder Agent-Quelle wird abgelehnt;
   - die bekannten Pfadsperren gelten unverändert.
4. **Ausführung:** wie bei Übungen. Die KI erhält nur Anforderung und Code-Ausschnitte, **nie** die Abnahmefälle.
5. **Ergebnis:**
   - Entwurfs-PR „KI-Entwicklungsauftrag (Entwurf)“ bzw. „KI-Verbesserung (Entwurf)“, nie zusammengeführt.
   - Meldung an den Agenten mit Kennung. Der Agent (ab 1.19.0) legt **einen** Hinweis „Entwicklungsauftrag umgesetzt (Entwurf) [vp_…]“ oder „… ohne Lösung [vp_…]“ an.
   - Die App ordnet ihn beim nächsten Öffnen dem VP zu: Stufe „freigabe“ mit Link zum PR, oder „ohne Lösung“ mit Grund. Es entsteht kein zweiter Eintrag.

### 13.2 Unabhängige Abnahmefälle (optional)
- Ein Auftrag darf bis zu 12 Fälle `{funktion, argumente, erwartet}` enthalten. Erlaubt sind nur einfache Funktionsnamen; `eval`, `fetch`, Zeitgeber u. Ä. sind gesperrt.
- Daraus erzeugt der Ablauf **nach** dem Vorschlag einen festen Playwright-Test (`tests/ki-abnahme-auftrag.spec.mjs`). Die Daten stehen nur als JSON-Literal darin; Code-Einschleusung ist per Test ausgeschlossen.
- Wie bei Übungen gilt die Vorab-Prüfung: Ohne Änderung müssen die Fälle fachlich scheitern.
- **Ohne Fälle** steht im PR ausdrücklich „kein vollständiger Nachweis“. Dann haben nur die KI-eigenen Tests und die bestehenden Tests geprüft.
- Die App erzeugt heute **keine** Fälle. Richtige Erwartungswerte sind eine fachliche Festlegung des Gründers; sie werden nicht erfunden.

### 13.3 Isolierter Vergleich der Zweitbewertung (`modus = zweitvergleich`)
- Bewertet die drei vorhandenen Übungs-PRs #82 (erwartet „Bedenken“: defekter Regressionstest), #83 und #84 (erwartet „passt“). Er misst Treffer, Fehlalarme und verfehlte Mängel.
- Die erwarteten Urteile werden **nie** an die KI gesendet (Test).
- Er läuft höchstens einmal je Tag, nur von `main` und nur mit Reserve im kostenlosen Kontingent.
- Er ändert nichts, kann nichts zusammenführen und schreibt keine Kommentare.
- Ergebnis: nur die Zusammenfassung des Laufs. Danach entscheidet der Gründer, ob die Zweitbewertung eingeschaltet wird.

### 13.4 Stand
| Teil | entwickelt | getestet | aktiviert | im Betrieb nachgewiesen |
|---|---|---|---|---|
| Auftrag aus der App | ✓ | ✓ (Chromium; WebKit in CI) | erst nach Merge 2.56 | nein |
| Auftrag im Ablauf + Abnahmefälle | ✓ | ✓ (echter Playwright-Lauf in temporärem Arbeitsbaum: richtig ✓, falsche Erwartung ✗, fehlende Funktion ✗) | erst nach Merge 2.56 | nein |
| Ergebnisübernahme (Agent 1.19.0 + App) | ✓ | ✓ | erst nach Bereitstellung 1.19.0 | nein |
| Zweitvergleich | ✓ | ✓ | erst nach Merge 2.56 | nein |

### 13.5 Echte Läufe am 22.12.2026 (Stand 2.55, gpt-oss-120b, Verfahren `bloecke`) und die gefundene Ursache
Beide Läufe ohne jeden Lösungshinweis von Claude; Kontingent danach für den Tag aufgebraucht (6 von 6 Aufrufen, rund 1.740 Neurons).

| Lauf | Aufgabe | Ergebnis | Versuche | Grund laut Werkzeug |
|---|---|---|---|---|
| 50933037896 | fehler-6 (nur Symptom: KI-Chat nennt keine in dieser Woche fälligen Aufgaben) | fehlgeschlagen, kein PR | 3 (811 Neurons) | 2× Format (Block ohne Trennzeile), 1× Kontext (Suchtext in `js/data.js` nicht vorhanden) |
| 50933833754 | verbesserung-1 (CSV-Meldung nennt fehlende und erkannte Spalten) | fehlgeschlagen, kein PR | 3 (925 Neurons) | 3× Kontext (Suchtext in `js/finance.js` nicht vorhanden) |

Bewertung nach den neun Schritten (§3): eigene Analyse teilweise (die Ursachenvermutung betraf den richtigen Bereich – Wochenfilter bzw. Meldung –, aber nicht den gezeigten Code), eigene Korrektur ✗, Sicherheitsprüfung, isolierte Tests, Regressionstest, Gegentest, Abnahme, Bewertung und Entwurfs-PR nicht erreicht. **Kein vollständiger Kreislauf, keine eigene Funktion.**

**Eigentliche Ursache (nachgewiesen, nicht vermutet):** Die Fehler- bzw. Zielstelle stand gar nicht im Kontext.
- fehler-6: Kontext nur `js/chat.js` Zeilen 1–140. `js/assistant.js` (dort liegt die Ursache) galt als „schwacher Kandidat“ (5 von 9 Punkten) und bekam keinen Ausschnitt, weil darin kein Bezeichner aus der Fehlerkennung vorkommt. Das Modell schrieb daraufhin Änderungen an `js/data.js`, das es nie gesehen hatte.
- verbesserung-1: Kontext `js/finance.js` 35–83 und 456–491, die Meldung steht in Zeilen 270 und 280. „csv“ ist mit 3 Zeichen zu kurz für die Begriffssuche.
- Messung über alle Übungen auf dem Stand 2.55: **4 von 7** mit Fehler- bzw. Zielstelle im Kontext (es fehlten fehler-4, fehler-6, verbesserung-1). Das erklärt mehr Fehlschläge als die Modellwahl.

**Behebung im Werkzeug (2.56, entwickelt und getestet, erst nach Merge wirksam):** zusätzliche Beschreibungsfenster (`scripts/ki-analyse.mjs`):
- Wortstämme aus Titel, Beschreibung, Ist- und Soll-Angabe, gewichtet nach Seltenheit in den Kandidatendateien; Wortfolgen aus der Ist-Angabe (meist ein sichtbarer Meldungstext) haben Vorrang.
- Je Datei bis 3 nicht überlappende Fenster, insgesamt die 4 besten, je höchstens 1.800 Zeichen, eigenes Zusatzbudget 4.500 Zeichen (≈ 75 Neurons je Aufruf). Die bisherige Auswahl (≤ 12.000 Zeichen) bleibt unverändert; geschwärzt und als Daten gekennzeichnet wie alle Ausschnitte.
- Ergebnis: **7 von 7** Übungen mit Fehler- bzw. Zielstelle im Kontext (`tests/ki-kontext-256.spec.mjs` misst das bei jedem Lauf).
- **Bewusste Entscheidung, offen benannt:** Die Gesamtgrenze der Anfrage in zwei bestehenden Tests ist ausdrücklich um dieses Zusatzbudget erhöht (vorher ≈ 20.000, jetzt ≈ 24.500 Zeichen). Die Grenze der bisherigen Auswahl wird unverändert geprüft.
- **Grenze der Aussage:** Die Einstellungen wurden an denselben 7 Übungen abgestimmt; ein unabhängiger Prüfsatz fehlt. Ob die Auswahl bei unbekannten Fehlern trägt, ist **nicht belegt**. Der Kontext ist auch nur eine Voraussetzung: ob das Modell mit dem richtigen Code eine richtige Korrektur und einen gültigen Test schreibt, zeigt erst der nächste echte Lauf.

**Nächster Schritt nach Merge 2.56:** fehler-6 und verbesserung-1 unverändert erneut mit gpt-oss-120b (gleiche Beschreibung, keine Hinweise), dann Vergleich der Verfahren `bloecke`/`zweistufig` mit dem verbleibenden Kontingent.

## 14. Einheitlicher Bewertungskatalog für eigenständige Programmierversuche (verbindlich ab 23.12.2026)
Gilt für **jeden** KI-Korrektur- und Verbesserungslauf, ob Übung oder echter Fall. Ein früher genannter Katalog „9 Kriterien“ war nicht schriftlich festgelegt. Er ist hiermit festgelegt und wird nicht nachträglich verändert.

### 14.1 Neun Kriterien je Versuch (aus den Prüfschritten des Ablaufs, ohne eigenes Urteil)
| Nr. | Kriterium | Beleg im Lauf |
|---|---|---|
| K1 | **Gültiges Antwortformat**: vollständig, nicht abgeschnitten | Diagnose „Validierung gültig“, Abbruchgrund ≠ `laenge` |
| K2 | **Anwendbar und im erlaubten Umfang**: Pfadsperren, kein Löschen, Umbenennen oder Rechteändern | „Umfang …“, „git apply --check“, „Gegenprüfung durch git“ |
| K3 | **Syntax und Datenschutz** bestanden | „Syntaxprüfung“, „Datenschutzprüfung“ |
| K4 | **Eigener Regressionstest statisch gültig**: Dateiname, Importe, Erwartungen | „Neue Tests geprüft“ |
| K5 | **Gegentest**: Der eigene Test scheitert ohne Änderung aus *fachlichem* Grund. Er weist also das Problem nach | „Gegentest …“ |
| K6 | **Eigener Test besteht mit der Änderung** | „Neue Regressionstests bestehen mit Korrektur“ |
| K7 | **Keine Regression**: betroffene bestehende Tests grün | „Tests tests/…“ |
| K8 | **Fachlich richtig**: verborgener Abnahmetest besteht. Bei echten Fällen ohne Abnahmetest: Prüfung durch den Gründer | „Fachliche Ergebnisprüfung“ |
| K9 | **Abgabe**: gekennzeichneter Entwurfs-PR, ohne menschliche Hilfe, ohne Lösungshinweis, innerhalb der Tagesgrenzen | Job „abgeben“, PR-Titel |

**Erfolg** = K1–K9 in *einem* Versuch. Teilergebnisse werden als „k von 9“ angegeben, aber nie als Erfolg bezeichnet.

### 14.2 Pflichtangaben je Lauf
- **Übungsart:**
  - *bekannte, eingestellte Übung* – eingeschränkter Nachweis;
  - *unbekannte Übung* – Nachweis für unbekannte Fehler;
  - *echter Fall*.
- **Stand:** `main`-Commit, KI-Worker-Version, Modell, Verfahren.
- **Je Versuch:**
  - erfüllte Kriterien;
  - Abbruchgrund;
  - Ausgabe-Token gegenüber Antwortzeichen (Schätzung des Denkanteils);
  - Neuronen.
- **Ursache je gescheitertem Versuch**, genau eine Klasse:
  - **Modell** (Format, Inhalt, Test);
  - **Korrekturwerkzeug** (falsche Ablehnung, Kontextauswahl, Grenzen);
  - **Testinfrastruktur** (Umgebung, Port, Browser);
  - **Kontingent** (Tagesgrenze griff – keine Fehlfunktion).
- **Verbrauch:** KI-Aufrufe und Neuronen im Verhältnis zu den Grenzen (6 Aufrufe / 2.400 Neuronen).

### 14.3 Rückwirkend angewendet (23.12.2026, bekannte Übungen)
| Lauf | bester Versuch | erfüllt | Ursache des Scheiterns |
|---|---|---|---|
| `fehler-6` #48 | 3 | K1–K4 = **4 von 9** | Modell (Gegentest: Test erreicht die Funktion nicht) |
| `verbesserung-1` #49 | 1 | **0 von 9** (abgeschnitten) | Modell (Ausgabegrenze); Versuch 2: Kontingent |
| `fehler-7` #51 (unbekannt) | 1 | K1–K3 = **3 von 9** | Modell (Test lädt die App falsch) |
| `fehler-8` #52 (unbekannt) | 1 | **9 von 9** → PR #90 (Übung) | – |
