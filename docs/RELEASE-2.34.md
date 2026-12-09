# Veröffentlichungsplan App 2.34.0 / Agent 1.5.0 (vorbereitet 08.12.2026 – NICHT freigegeben)

Nichts davon ist ausgeführt. Merge in `main`, Veröffentlichung der App und Bereitstellung des Agenten erfolgen erst nach
Ende des E-Mail-Stabilitätstests **und** ausdrücklicher Freigabe des Gründers. Danach führt Claude alle Schritte aus; der
Gründer muss nur noch freigeben (keine manuellen Sicherungen nötig – automatische Sicherungspunkte sind vorhanden).

## 1. Ausgangslage
| | heute produktiv | nach der Veröffentlichung |
|---|---|---|
| App (GitHub Pages) | 2.29.2, Datenversion 6 | 2.34.0, Datenversion 8 (Migration 6→7→8 automatisch) |
| Agent `vivalink-agent` | 1.3.3, Version `c72bf2e9` | 1.5.0 (neue Version-ID beim Hochladen) |
| Sync, KI-Gegenstelle | unverändert | unverändert (Token erreicht nur `vivalink-agent`, Bereitstellungssperre) |

**Inhalt von PR #51 (Zweig `claude/management-ai-2340`):** enthält vollständig PR #50 (`claude/vivalink-ai-audit-5jsxqp`,
Kopf `6110db2`: 2.30–2.32) und den Zweig `claude/management-ai-2330` (2.33) – per `git merge-base --is-ancestor` geprüft.
**Nur PR #51 wird zusammengeführt.** PR #50 wird danach als „enthalten in #51“ geschlossen; der Zweig 2330 hat keinen
eigenen PR. Damit gibt es keine doppelten Merges.

## 2. Verträglichkeit gemischter Stände (automatisch getestet)
| Kombination | Verhalten | Test |
|---|---|---|
| App 2.29.2 + Agent 1.5.0 | alte App fragt `/v1/agent/daten` nicht ab; Status, Eingang, Protokoll wie bisher | `agent-daten-150`, `agent-update*` |
| App 2.34.0 + Agent 1.3.3 | neue App fragt Daten erst ab Agent ≥ 1.5.0 ab; Abschnitt „Stripe und Besucherzahlen“ zeigt „nicht eingerichtet“ | `daten-234` |
| Agent 1.5.0 → 1.4.0/1.3.3 zurück | Einstellungen, Eingang, Aufgabenstand bleiben; neue Metadaten stören nicht | `agent-daten-150` (Rückkehr) |
| App 2.34.0 → 2.29.2 zurück (Datenversion 8 bleibt) | alle Daten bleiben; übernommene Stripe-Posten erscheinen als „manuell“ | `update-2310`, `daten-234` |
| Synchronisierung 2.29.2 ⇄ 2.34.0 (zwei Geräte, eines noch nicht aktualisiert) | 2.29.2 kennt Entscheidungen und Belege nicht und lässt sie weg; das neue Gerät behält sie beim Zusammenführen (Zusammenführen löscht nie wegen fehlender Listen) und lädt sie wieder hoch | `update-2310` (Zusammenführen mit einem 2.29.2-Stand) |
| E-Mail-Teil | `agent-email.mjs`/`connectors.mjs` byte-gleich mit dem bereitgestellten 1.3.3 | `agent-daten-150` |

## 3. Gemeinsam oder schrittweise?
| | gemeinsam (gleichzeitig) | schrittweise über Tage | **gestaffelt an einem Tag (empfohlen)** |
|---|---|---|---|
| Ursache bei Problemen | schwer zuzuordnen (App-Sprung 2.29→2.34 **und** Agent-Änderung) | eindeutig | eindeutig |
| Zeit mit abweichender Version (Selbstdiagnose meldet „Agent ≠ main“) | keine | Tage (Fehlalarme, die Wartungsaufgabe könnte reagieren) | 1–2 Std. |
| Rückweg | beides zurück | je Teil | je Teil, ein Befehl bzw. ein Revert |
| Aufwand für den Gründer | eine Freigabe | zwei Freigaben, zwei Termine | eine Freigabe, ein Termin |

**Empfehlung: gestaffelt an einem Tag – zuerst Agent, dann App.** Der Agent zuerst, weil er dasselbe Programm wie der
E-Mail-Abruf ist und sich unabhängig von der App prüfen lässt; die alte App arbeitet mit dem neuen Agenten unverändert.
Erst wenn der Agent stabil läuft, folgt die App.

## 4. Ablauf (Claude, nach Freigabe)
**Voraussetzungen (Abbruch, wenn eine fehlt):**
- E-Mail-Stabilitätstest abgeschlossen und vom Gründer bestätigt (siehe ENTWICKLUNGSSTAND).
- GitHub Actions für den Kopf von PR #51 vollständig grün (Chromium + WebKit, echter Worker, Verwaltung).
- `npm run check:sensitive`, `check:syntax`, `check:deploy` grün; Cloudflare-Token nur für `vivalink-agent` (`scripts/pruefe-token.mjs`).
- Kein Not-Aus aktiv, Agent gesund (`/v1/agent/health`: ok, letzter Lauf < 30 Min., keine offenen Störungen).

**Schritt A – Agent 1.5.0**
1. Vorher-Stand: `node scripts/systemstand.mjs > vorher.json`; aktive Version notieren (Rückkehrpunkt, heute `c72bf2e9`).
2. `cd server && npx -y wrangler@4.168.0 versions upload -c agent-wrangler.toml` (lädt nur hoch), dann
   `versions deploy <neu>@100%`. Bindungen und Secret-Namen müssen unverändert sein; erwartete Änderung der Variablen:
   leere `UEBERWACHUNG` und `SUPABASE_PRUEFADRESSE` entfallen (künftig Secrets; „fehlt“ wirkt wie „leer“), neu `STRIPE_AKTIV = "0"` und `APPSTORE_IOS` (öffentliche ID der Kunden-App; vor dem Store-Start keine Störung).
   Keine Stripe-/Cloudflare-Zugangsdaten (die neuen Aufgaben bleiben damit inaktiv und rufen nichts ab).
3. Nachher: `node scripts/systemstand.mjs --vergleich vorher.json --agent 1.5.0`; App, Sync, KI unverändert; Agent 1.5.0 gesund.
4. Mindestens **zwei Zeitplan-Läufe** abwarten (≤ 30 Min.): E-Mail-Abruf erfolgreich (keine Störung `email_zugang`),
   Webseiten-Prüfung wie vorher, keine neuen Störungen; Status in der App (2.29.2) ohne Fehler.

**Schritt B – App 2.34.0** (nur wenn A ohne Abweichung)
5. PR #51 zusammenführen (Merge-Commit, kein Squash, damit PR #50/2330 als enthalten erkennbar bleiben).
6. GitHub Pages veröffentlicht; prüfen: `js/core.js` meldet 2.34.0, `sw.js` gleiche Version, alle Dateien aus der Offline-Liste erreichbar.
7. Live-Prüfungen in GitHub Actions starten: „Live“, „Live-Release“ (Update von älterem Stand mit echten Dateien), „Live-Agent“
   (jetzt 1.5.0 = main), „Live-KI-Schutz“, „Live-Sync-Grenzen“; Selbstdiagnose manuell auslösen.
8. Gründer öffnet die App auf dem iPhone: Version 2.34.0, Daten vollständig, Not-Aus ein/aus (Gerätetest, weil iOS-Speicher
   und Update-Verhalten automatisiert nicht vollständig prüfbar sind).
9. PR #50 schließen („enthalten in #51“), Doku und ENTWICKLUNGSSTAND aktualisieren.

**Schritt C – Überwachung einschalten** (freigegeben 09.12.2026; nur wenn A und B ohne Abweichung; `docs/AKTIVIERUNG.md` B1/B2)
10. Secrets ohne Anzeige der Werte setzen (Werte aus dem privaten Repository, per Standardeingabe):
    `UEBERWACHUNG` = `Webseite=<workers.dev-Adresse der neuen Webseite>`, `SUPABASE_PRUEFADRESSE` = `…/management-kpis/version`.
    `APPSTORE_IOS` ist bereits mit Agent 1.5.0 gesetzt (ID vom Gründer am 09.12.2026).
11. Nächsten Lauf mit Erreichbarkeitsprüfung abwarten (alle 3 Std.; „Jetzt prüfen“ nur durch den Gründer): Gesundheitsendpunkt
    ok, keine neuen Störungen. Bei Fehlalarm: betreffendes Secret löschen, Ursache auf dem Entwicklungszweig beheben.
12. Stripe erst nach „Stripe-Schlüssel hinterlegt“ des Gründers: Prüfergebnis abwarten, dann `STRIPE_AKTIV = "1"` (`docs/STRIPE.md`).

## 5. Abbruchkriterien und Rückweg
| Beobachtung | Reaktion |
|---|---|
| Agent nach Schritt A nicht gesund, Not-Aus unerwartet, letzter Lauf > 30 Min. | sofort `versions deploy c72bf2e9@100%`; App unverändert lassen |
| Störung `email_zugang` oder fehlender E-Mail-Abruf nach A | sofort zurück auf `c72bf2e9`; Ursache analysieren, Gründer informieren |
| Neue Störungscodes, die vorher nicht auftraten | zurück auf `c72bf2e9` |
| Nach B: App startet nicht, Datenverlust, Migrationsfehler, Live-Prüfung rot | Revert-Commit des Merges auf `main` (eigene Freigabe), App kehrt zu 2.29.2 zurück; Daten (Version 8) bleiben lesbar (getestet) |
| Nach B: nur Darstellungsfehler | kein Rückbau; Korrektur als 2.34.1 über PR |

## 6. Was danach weiter gesperrt bleibt
Stripe- und Cloudflare-Zugangsdaten (eigene Freigabe, Anleitungen `docs/STRIPE.md`, `docs/WEBSTATISTIK.md`), Instagram,
Freigaben 4 und 5, höhere Autonomiestufen, zusätzliche Kosten, externe Kommunikation, DNS/Domain.

## 7. Empfohlener Termin
Frühestens am Tag nach dem bestätigten Ende des E-Mail-Stabilitätstests, werktags tagsüber (Gründer erreichbar für den
Gerätetest), nicht unmittelbar vor einem Meetup. Siehe ENTWICKLUNGSSTAND für das Testende.
