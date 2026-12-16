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

### Trennung von Ausführen und Schreiben

| Aufgabe | Rechte | Was sie tut |
| --- | --- | --- |
| `korrektur` | `contents: read`, `actions: read`, `id-token: write` | Führt KI-erzeugten Code und Tests aus. `persist-credentials: false`; Unterprozesse laufen ohne jedes Token (`umgebungOhneZugang`). |
| `abgeben` | `contents: write`, `pull-requests: write`, `actions: write`, `id-token: write` | Führt keinen erzeugten Code aus. Übernimmt nur den Patch (`git am`), pusht nur Zweige `ki/korrektur-*`, legt einen Entwurfs-Pull-Request an und startet `tests.yml` auf dem Zweig. |

### Was nie geschieht

- kein Push auf `main`
- kein Merge, keine Genehmigung
- keine Änderung an Workflows, Regelwerk `main-schutz` oder Berechtigungen
- keine Veröffentlichung

Das Regelwerk `main-schutz` erzwingt das zusätzlich serverseitig.

### Minimale Auszüge für den KI-Worker

- Zuerst wird die Auswahl geschwärzt: keine Geheimnisse, keine E-Mail-Adressen, keine Telefonnummern, keine personenbezogenen Daten.
- Höchstens 40 000 Zeichen und 6 Nachrichten je Aufruf.

## 2. Ablauf einer Korrektur

1. **Auslösen:** von Hand (`workflow_dispatch`) oder vorbereitet automatisch (täglich 04:43 UTC). Der automatische Start ist nur wirksam, wenn `KI_KORREKTUR_AUTO=1` gesetzt ist.
2. **Tagesgrenze:** Gibt es heute schon mehr als 3 Läufe, endet der Lauf sofort.
3. **Störung holen:** aus der Eingabe oder aus der Technik-Warteschlange des Agenten (OIDC-geschützt). Die Warteschlange füllt die App, wenn der Gründer „Korrekturablauf“ eingeschaltet hat.
4. **Korrektur entwickeln** (`scripts/ki-reparatur.mjs` und `scripts/ki-korrektur.mjs`):
   - Analyse und Vorschlag durch den KI-Worker
   - isolierte Anwendung auf einem lokalen Zweig
   - Syntax- und Vertraulichkeitsprüfung, Playwright-Tests
   - Bewertung
   - höchstens 2 Überarbeitungen
5. **Übergabe:** Der Patch wird als Artefakt an die Aufgabe `abgeben` übergeben, mit Größengrenze.
6. **Abgeben:**
   - Entwurfs-Pull-Request mit Testergebnissen und Begründung
   - Darf Actions keine Pull Requests anlegen (Repository-Einstellung), entsteht stattdessen ein Vergleichslink.
   - `tests.yml` wird ausdrücklich auf dem Zweig gestartet, weil von `GITHUB_TOKEN` erzeugte Pull Requests keine Workflows auslösen.
7. **Rückmeldung an den Agenten:** Eingangseintrag für den Gründer; die Messung zählt Neuronen und Actions-Minuten.

### Harte Grenzen gegen Endlosschleifen

| Grenze | Wert |
| --- | --- |
| Läufe je Tag | 3 |
| Laufzeit je Aufgabe | 40 Minuten |
| Überarbeitungen | 2 |
| KI-Aufrufe für Code je Tag | 6 |
| Neuronen für Code je Tag | 2400 (Teil des Gesamtbudgets 8000 von 10 000 kostenlosen) |
| Meldungen der App je Tag | 5 |
| Versuche je Störung | 2 |
| Gleichzeitige Läufe | 1 (`concurrency`, kein Abbruch laufender Läufe) |

## 3. Sperren (alle aus)

| Sperre | Ort | Wirkung |
| --- | --- | --- |
| `KI_KORREKTUR=1` | Repository-Variable | Manueller Lauf erlaubt |
| `KI_KORREKTUR_AUTO=1` | Repository-Variable | Täglicher Lauf erlaubt |
| `KORREKTUR_AKTIV="1"` | KI-Worker (`ki-wrangler.toml`) | `/v1/ki/code` antwortet (sonst 404) |
| `korrekturAktiv` | Agent-Einstellung (App: Mehr › Autonomie) | Technik-Warteschlange nimmt Meldungen an (sonst 423 bzw. 404) |
| „Workflows dürfen Pull Requests anlegen“ | Repository-Einstellung (Actions) | Pull Request statt Vergleichslink |

## 4. Eigene Internetrecherche (Agent 1.13.0)

Schalter `rechercheAktiv`, standardmäßig aus. Einschalten bedeutet eine **neue externe Datenübermittlung** und darf nur durch den Gründer erfolgen.

### Quellen

| Quelle | Status | Zweck |
| --- | --- | --- |
| Wikidata (SPARQL) | verfügbar | Ort, Einwohnerzahl, Koordinaten |
| Eurostat | verfügbar | Bevölkerungsdaten |
| EZB | verfügbar | Zinsen, Inflation |
| OpenStreetMap (Overpass) | verfügbar | Treffpunkte nach Kategorie |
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
