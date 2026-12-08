# Aktivierung der Betriebsphase – gemeinsame Schritt-für-Schritt-Anleitung

Stand: 08.12.2026 · gilt für App 2.34.0 / Agent 1.5.0 · Reihenfolge und Rückweg der Veröffentlichung: `docs/RELEASE-2.34.md`

Kurz: **Du erledigst nur die mit 👤 markierten Schritte.** Alles mit 🤖 macht Claude selbstständig, sobald die genannte
Voraussetzung erfüllt ist. Zugangsdaten gibst du nie in den Chat ein, sondern nur direkt im jeweiligen Dashboard.

## Teil A – Veröffentlichung (bereits freigegeben, wartet nur auf deine Bestätigung)

| # | Wer | Schritt | Dauer |
|---|---|---|---|
| A1 | 👤 | **Zielgruppe der Google-Anmeldung nachsehen (nur ansehen, nichts ändern):** console.cloud.google.com › Projekt der Management AI › *Google Auth Platform* › *Zielgruppe*. Mir „Intern“ oder „Extern + Testing“ bzw. „Extern + In Produktion“ mitteilen. | 1 Min. |
| A2 | 👤 | **Stabilitätstest bestätigen:** In der App unter *Hintergrund-Agent › Protokoll* prüfen, dass seit dem 08.12. regelmäßig (etwa alle 15 Min.) E-Mails abgerufen wurden und keine Meldung „Zugang widerrufen“ erscheint. Dann mir schreiben: „Stabilitätstest erfolgreich“. Frühestens: bei „Intern“/„In Produktion“ ab **09.12.2026, ca. 15:15 Uhr**; bei „Testing“ erst nach dem **15.12.2026, 15:07 Uhr**. | 2 Min. |
| A3 | 👤 | **Nur falls die Veröffentlichung nach dem 14.12.2026 stattfindet:** Das Cloudflare-Token für die Bereitstellung läuft am **14.12.2026 um 23:59 Uhr** ab. Dann ein neues Token mit denselben eingeschränkten Rechten anlegen (Anleitung `docs/CLOUDFLARE-SICHERHEIT.md`) und als Netzwerkschlüssel der Claude-Umgebung hinterlegen. Bei „Testing“ (A1) ist das sicher nötig. | 5 Min. |
| A4 | 🤖 | Token-Prüfung, Vorher-Stand, Agent 1.5.0 bereitstellen, zwei Läufe abwarten und prüfen; danach PR #51 zusammenführen, App 2.34.0 live prüfen, PR #50 schließen, Dokumentation aktualisieren. Bei kritischen Fehlern Rückkehr zu Agent `c72bf2e9` bzw. App 2.29.2. | ca. 1–2 Std. |
| A5 | 👤 | Nach meiner Meldung einmal die App auf iPhone und iPad öffnen (lädt 2.34.0) und kurz schauen, ob Daten und Synchronisierung wie gewohnt da sind. | 2 Min. |

**Automatisch aktiv nach A4, ohne weitere Schritte:** Monatsabschluss, Finanz-Entwürfe, Entscheidungsvorlagen, Lage/Fristen,
Wochenplan, Fehlerarten mit wachsenden Wartezeiten, Selbstreparatur des E-Mail-Zugangs. Stufe bleibt höchstens 2
(beobachten und vorbereiten).

## Teil B – Aktivierungen (vorbereitet; Einrichtung erst nach deiner gesonderten Freigabe)

Die Reihenfolge ist nach Nutzen sortiert. Jeder Punkt ist einzeln möglich und jederzeit widerrufbar.

### B1 Neue Webseite überwachen (Erreichbarkeit und tägliche Prüfung) – nur 👤, 1 Minute
- 👤 In der App: *Hintergrund-Agent › Webseite* › Adresse der neuen Cloudflare-Webseite (`https://vivalink-webseite…workers.dev/`) eintragen › „Adresse speichern“.
- Vorab geprüft (08.12.2026, ohne Wirkung): 3 von 3 Abrufen erfolgreich, Anbieter Cloudflare, ca. 70–440 ms, keine Meldungen.
- Nach dem Domainwechsel im Januar 2027 hier die neue Adresse eintragen (`docs/DOMAINWECHSEL.md`). Die alte Squarespace-Seite
  wird bewusst nicht abgefragt (Entscheidung vom 08.12.2026).

### B2 Kunden-App überwachen (Supabase-Verfügbarkeit und App Store) – 👤 Angaben, 🤖 Eintragen
Die Kunden-App ist eine native App. „Erreichbarkeit“ heißt daher: Antwortet das Backend, und ist die App im App Store verfügbar?
- 👤 Mir zwei öffentliche Angaben nennen (keine Geheimnisse):
  1. die **Projektadresse** von Supabase (`https://<projekt>.supabase.co`, steht im Supabase-Dashboard unter *Project Settings › API*). Ich prüfe vorab, dass `…/functions/v1/management-kpis/version` ohne Schlüssel antwortet.
  2. die **numerische App-ID** aus dem App-Store-Link der Kunden-App (`apps.apple.com/…/id123456789` → `123456789`).
- 🤖 Vorab-Probe ohne Wirkung, dann Eintrag in `server/agent-wrangler.toml` (`SUPABASE_PRUEFADRESSE`, `APPSTORE_IOS`),
  Tests, Bereitstellung, Prüfung. Keine Änderung an Supabase selbst.

### B3 Weitere interne Adressen überwachen (optional) – 👤 Freigabe, 🤖 Eintragen
- Vorgesehen sind „Vivalink Link“ und „Vivalink Admin“ (Adressen liegen im privaten Repository, nicht hier).
- 🤖 Probe, danach Eintrag als **Worker-Secret** `UEBERWACHUNG` (nicht im öffentlichen Repository). Nur Abrufe ohne Anmeldung, alle 3 Std.

### B4 Stripe (nur Kontostand lesen) – nur 👤, ca. 5 Minuten
- 👤 Eingeschränkten Schlüssel `rk_live_…` mit nur *Balance: Lesen* anlegen und im **Cloudflare-Dashboard** beim Worker
  `vivalink-agent` › *Einstellungen › Variablen und Geheimnisse* als **Geheimnis** (Typ „Secret“, nicht „Text“)
  `STRIPE_LESESCHLUESSEL` speichern. Genaue Schritte: `docs/STRIPE.md`.
- 🤖 Danach prüfe ich, dass der Abruf läuft (ohne den Wert zu sehen). Ergebnis in der App unter *Mehr › Stripe und Besucherzahlen*.
- Wichtig: Als „Text“ gespeicherte Werte würden bei der nächsten Bereitstellung überschrieben; deshalb „Secret“.

### B5 Besucherzahlen (Cloudflare Web Analytics) – 👤, besser im Januar
- Einschränkung: Für die `workers.dev`-Adresse misst Cloudflare nur, wenn ein Messskript in die Webseite eingebaut wird.
  Das ist eine Änderung der Webseite und derzeit **nicht freigegeben**. Empfehlung: zusammen mit dem Domainwechsel im
  Januar 2027 einrichten; dann ist kein Eingriff in die Seite nötig.
- 👤 Danach: Seite in *Web Analytics* hinzufügen, Lese-Token anlegen und als Geheimnisse `CF_WEB_TOKEN`, `CF_WEB_KONTO`,
  `CF_WEB_SEITE` speichern. Genaue Schritte: `docs/WEBSTATISTIK.md`. Ohne Messwerte zeigt die App „keine Messwerte“, nicht 0.

## Was bewusst gesperrt bleibt
Instagram-Anbindung, Freigaben 4 und 5, höhere Autonomiestufen, Änderungen an Rork, Supabase, Admin-Webseite, öffentlicher
Webseite und DNS, erweiterte externe Zugriffsrechte, zusätzliche Kosten, externe Kommunikation.

## Aktivierungsgrad (Prognose nach dem Maßstab „A“ in `docs/ENTWICKLUNGSSTAND.md`, 24 Kernfunktionen)
| Stand | aktiv | Was hinzukommt |
|---|---|---|
| heute (App 2.29.2, Agent 1.3.3) | 13,5 von 24 ≈ 56 % | – |
| nach Teil A (Veröffentlichung) | 19 von 24 ≈ 79 % | Monatsabschluss, Finanz-Entwürfe, Entscheidungen, Lage/Fristen, Wochenplan, Selbstreparatur vollständig |
| nach B1 | 20,5 von 24 ≈ 85 % | Webseiten-Prüfung, Erreichbarkeit der Webseite (halb) |
| nach B2 | 21 von 24 ≈ 88 % | Erreichbarkeit der Kunden-App |
| nach B4 | 22 von 24 ≈ 92 % | Stripe |
| nach B5 und Domainwechsel (Januar 2027) | 24 von 24 = 100 % | Besucherzahlen, Domainwechsel |

Instagram-Statistiken (optional) und Freigaben 4/5 sind bewusst nicht eingerechnet.

„Aktiv“ heißt eingeschaltet, nicht bereits durch Betriebszeit bestätigt (Maßstab „B“); die Bestätigung folgt im laufenden Betrieb.
