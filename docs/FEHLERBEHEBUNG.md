# Selbstständige Fehlererkennung und Fehlerbehebung (Baustein B, ab 2.21)

**Ziel:** Technische Probleme werden selbstständig erkannt und analysiert, ihre Ursache wird möglichst zuverlässig bestimmt, und Claude bereitet eine konkrete Korrektur vor. Diese wird in einer sicheren Testumgebung geprüft.

**Unverändert gilt:**
- Riskante Änderungen, Zusammenführungen in `main` und produktive Bereitstellungen brauchen die Freigabe des Gründers.
- Es gibt keine zusätzlichen Zugriffsrechte und keine Kosten.

## 1. Ablauf

| Schritt | Wer und wo | Was passiert |
|---|---|---|
| **1. Erkennen** | App (`js/incident.js`), Hintergrund-Agent (täglicher Gesundheitscheck), Wächter (alle 3 Stunden), **Selbstdiagnose** (05:41 und 17:41 UTC), **Nachtlauf der Tests** (02:17 UTC) | Anhaltende Störungen, Abweichungen der Webseite, gestörte Gegenstellen und fehlgeschlagene Tests werden erkannt. |
| **2. Analysieren** | Ursachenkatalog `js/ursachen.js` (App und Selbstdiagnose) | Jeder Befund bekommt: mögliche Ursachen (nach Wahrscheinlichkeit), wie man sie prüft, einen konkreten Vorschlag, eine Risikostufe und den Rückweg. Bei Programmfehlern kommt die Fundstelle (Datei, Zeile) aus der Fehlermeldung dazu. |
| **3. Korrektur vorbereiten** | Claude-Aufgabe „Störungsprüfung“ (ab 2.44 viermal täglich) bzw. Claude im Auftrag | Den Fehler zuerst im Test nachstellen, dann beheben. Das geschieht auf einem eigenen Zweig `claude/stoerung-<Kennung>`. Tests werden nie abgeschwächt, übersprungen oder gelöscht. |
| **4. Sicher prüfen** | Lokal (`npm run test:local`) und GitHub Actions | Chromium und WebKit, iPhone- und iPad-Größen, echte Worker lokal in `wrangler dev`, Update- und Rückbau-Tests. Nur künstliche Daten, keine echten Server. |
| **5. Freigabe** | Gründer | Pull Request mit Ursache, Korrektur, Tests, Risikostufe und Rückweg. Ohne Freigabe kein Merge und keine Bereitstellung. |
| **6. Nachkontrolle** | Selbstdiagnose, Wächter | Prüft nach der Veröffentlichung, dass die Webseite identisch mit `main` ist und alle Gegenstellen arbeiten. |

## 2. Risikostufen

| Stufe | Beispiele | Was Claude ohne Rückfrage tun darf |
|---|---|---|
| **niedrig** | Speicher des Geräts voll, abgelehnte Kennzahl, reine Testkorrektur, Dokumentation | Analysieren und einen Zweig mit Pull Request vorbereiten. Einen Hinweis in der App geben. |
| **mittel** | Programmfehler in einer Ansicht, Sicherheitsrichtlinie (CSP), Versionsnummern, uhrzeitabhängiger Test | Korrektur und vollständige Tests auf eigenem Zweig. **Veröffentlichung nur nach Freigabe.** |
| **hoch** | Synchronisierung, beschädigte Daten, Hintergrund-Agent, Worker, Datenbanken, Supabase, Bereitstellungen | Nur analysieren und vorbereiten. **Jede Umsetzung, Bereitstellung oder Änderung an produktiven Systemen erst nach Freigabe.** |

Unabhängig von der Stufe gilt: Es gibt keine Änderungen an Rork, an der produktiven Supabase-Datenbank, an der öffentlichen Vivalink-Plattform oder an Kundendaten.

## 3. Rückwege (immer vorhanden)

**App (GitHub Pages):**
- Die Zusammenführung rückgängig machen (`git revert -m 1 <Merge-Commit>` per Pull Request). Pages liefert dann wieder den vorherigen Stand.
- Datenformate sind additiv. Ältere Versionen lassen neue Felder unangetastet; das prüfen die Update- und Rückbau-Tests.

**Daten auf dem Gerät:**
- Automatische Sicherungspunkte.
- Eine Sicherheitskopie vor jedem Datenformat-Update (`safety-v…`).
- Ein Rückgängig-Punkt vor jeder Synchronisierung.

**Worker:**
- `wrangler rollback <Versions-ID>` aus `server/`. Die IDs der vorherigen Versionen stehen in `docs/ENTWICKLUNGSSTAND.md`.
- Der Not-Aus des Agenten wirkt sofort, per Fingertipp in der App.

## 4. Was die Selbstdiagnose prüft (nur lesend)

1. **Ob die veröffentlichte App identisch mit `main` ist.** Verglichen werden die Prüfsummen aller Offline-Dateien. Außerdem wird geprüft, ob die Versionsnummern einheitlich sind. Bis 20 Minuten nach einer Änderung gilt eine Abweichung nur als Hinweis („Bereitstellung läuft“).
2. **Die öffentliche Statusabfrage der Synchronisierung.**
3. **Die öffentliche Statusabfrage des Hintergrund-Agenten:**
   - ob er läuft
   - ob der Not-Aus aktiv ist (nur Hinweis, gewollt)
   - ob seine Version zum Programmstand passt
   - welche Störungen sein Gesundheitscheck meldet
4. **Das Ergebnis des letzten Testlaufs auf `main`.** Bei Läufen zwischen 0 und 4 Uhr UTC gibt es den ausdrücklichen Hinweis auf uhrzeitabhängige Tests (Erfahrung vom 03.12.2026).

**Ergebnis:**
- Ein Bericht in der Zusammenfassung des Laufs, ein JSON-Bericht wird 14 Tage aufbewahrt.
- Bei einer Störung schlägt der Lauf fehl, und GitHub schickt eine E-Mail.
- Rechte: `contents: read`, `actions: read`. Keine Geheimnisse, keine Unternehmensdaten.

## 5. Grenzen (ehrlich)

**Die Ursachenanalyse ist regelbasiert.** Sie nennt die *wahrscheinlichen* Ursachen bekannter Fehlerbilder. Die eigentliche Ursachenbestimmung durch Nachstellen im Test leistet Claude. Neue Fehlerbilder erscheinen als „unbekannt“ und werden danach in den Katalog aufgenommen.

**Selbstdiagnose und Nachtlauf werden erst wirksam, wenn sie in `main` sind** (Veröffentlichung mit Freigabe).

**Benachrichtigungen bei geplanten Läufen** schickt GitHub an die Person, die den Zeitplan zuletzt geändert hat. Erreicht Sie diese E-Mail nicht, sind die Ergebnisse unter „Actions“ sichtbar. Sie erscheinen außerdem bei der nächsten Störungsprüfung von Claude.

**Die App kann Fehler nur melden, wenn sie geöffnet wird.** Der Hintergrund-Agent und die Selbstdiagnose prüfen unabhängig davon.
