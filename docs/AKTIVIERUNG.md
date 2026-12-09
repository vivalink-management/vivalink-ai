# Aktivierung der Betriebsphase – gemeinsame Schritt-für-Schritt-Anleitung

Stand: 09.12.2026 · **Teil A erledigt, B1 (Erreichbarkeit) und B2 aktiv** · App 2.34.0 / Agent 1.5.0 veröffentlicht · Reihenfolge und Rückweg der Veröffentlichung: `docs/RELEASE-2.34.md`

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

### B1 Neue Cloudflare-Webseite überwachen – Erreichbarkeit 🤖 (freigegeben 09.12.2026), tägliche Prüfung 👤 1 Minute
- 🤖 **Erreichbarkeit** (alle 3 Std., nur GET ohne Anmeldung): Eintrag `Webseite=<workers.dev-Adresse>` im Worker-Secret
  `UEBERWACHUNG` (Adresse aus dem privaten Repository, nicht im öffentlichen). Vorab geprüft (08.12.2026, ohne Wirkung):
  3 von 3 Abrufen erfolgreich, Anbieter Cloudflare, ca. 70–440 ms, keine Meldungen.
- 👤 **Tägliche Webseiten-Prüfung** (Ladezeit, Sicherheits-Kopfzeilen, Links, Inhalt – ebenfalls nur lesend): in der App
  *Hintergrund-Agent › Webseite* die Adresse der neuen Webseite eintragen › „Adresse speichern“. Sie ersetzt den Eintrag oben
  nahtlos (gleicher Schlüssel „webseite“, Verlauf bleibt). Beim Domainwechsel im Januar nur hier die Adresse ändern.
- Die Squarespace-Seite (www.vivalink.me) bleibt vollständig unberührt und wird nicht abgefragt.

### B2 Kunden-App überwachen (Supabase-Verfügbarkeit und App Store) – freigegeben 09.12.2026
Die Kunden-App ist eine native App. „Erreichbarkeit“ heißt daher: Antwortet das Backend, und ist die App im App Store verfügbar?
- Supabase: Die Projektadresse liegt Claude bereits vor (privates Repository) – **nichts zu tun**. 🤖 Eintrag als Worker-Secret
  `SUPABASE_PRUEFADRESSE` (öffentliche Versionsadresse `…/functions/v1/management-kpis/version`, nur GET ohne Schlüssel),
  damit die Projektadresse nicht im öffentlichen Repository steht. Keine Änderung an Supabase selbst.
- App Store: ID vom Gründer genannt (09.12.2026), `APPSTORE_IOS` in `server/agent-wrangler.toml`. Die App ist noch nicht
  öffentlich („Ready for Review“): bis zum ersten Fund meldet der Agent „Start ausstehend“, keine Störung; beim ersten Fund
  ein einmaliger Hinweis.
- 🤖 Danach: Tests, Bereitstellung, Prüfung der ersten Läufe (Gesundheitsendpunkt, keine Fehlalarme); bei Fehlalarmen
  Eintrag wieder entfernen und Ursache beheben.

### B3 Weitere interne Adressen überwachen (optional, nicht Teil der Freigabe vom 09.12.2026)
- Vorgesehen waren „Vivalink Link“ und „Vivalink Admin“ (Adressen im privaten Repository). Erst nach gesonderter Freigabe;
  dann als **Worker-Secret** `UEBERWACHUNG`, nur Abrufe ohne Anmeldung, alle 3 Std.

### B4 Stripe (nur Kontostand und Buchungssummen lesen) – 👤 nur Schlüssel anlegen und hinterlegen, ca. 5 Minuten
1. 👤 Eingeschränkten Schlüssel `rk_live_…` mit ausschließlich *Balance: Lesen* anlegen (`docs/STRIPE.md`, Schritte 1–6).
2. 👤 Im **Cloudflare-Dashboard** beim Worker `vivalink-agent` › *Einstellungen › Variablen und Geheimnisse* als
   **Geheimnis** (nicht „Text“) `STRIPE_LESESCHLUESSEL` speichern und bereitstellen. Erst nach der Veröffentlichung von Agent 1.5.0.
3. 👤 Mir schreiben: „Stripe-Schlüssel hinterlegt“.
4. 🤖 Der Agent prüft automatisch nur die Berechtigungen (Leserecht vorhanden, Stichprobe ohne weitere Rechte) und ruft
   **noch keine Buchungen** ab. Ich prüfe das Ergebnis, ohne den Schlüssel zu sehen.
5. 🤖 Nach bestandener Prüfung schalte ich den Abruf ein (`STRIPE_AKTIV = "1"`) und prüfe den ersten Abruf.
   Bei zu weiten Rechten sperrt der Agent den Schlüssel; dann in Stripe löschen und neu anlegen.
- ✅ **Erledigt 09.12.2026:** Schlüssel hinterlegt (Gründer), Prüfung bestanden (18:47), Abruf eingeschaltet mit Agent 1.5.1
  (`STRIPE_AKTIV = "1"` in der toml, durch Test gesichert).

### B5 Besucherzahlen (Cloudflare Web Analytics) – zurückgestellt bis zum Domainwechsel im Januar 2027 (Entscheidung 09.12.2026)
- Grund: Für die `workers.dev`-Adresse misst Cloudflare nur mit einem Messskript in der Webseite (nicht freigegeben). Nach dem
  Domainwechsel liegt `vivalink.me` als Zone bei Cloudflare; dann ist voraussichtlich die automatische Einrichtung ohne
  Eingriff in die Seite möglich (vor der Einrichtung gegen die aktuelle Cloudflare-Dokumentation prüfen).
- 👤 Danach: Seite in *Web Analytics* hinzufügen, Lese-Token anlegen und als Geheimnisse `CF_WEB_TOKEN`, `CF_WEB_KONTO`,
  `CF_WEB_SEITE` speichern. Genaue Schritte: `docs/WEBSTATISTIK.md`. Ohne Messwerte zeigt die App „keine Messwerte“, nicht 0.

## Was bewusst gesperrt bleibt
Instagram-Anbindung, Freigaben 4 und 5, höhere Autonomiestufen, Änderungen an Rork, Supabase, Admin-Webseite, öffentlicher
Webseite und DNS, erweiterte externe Zugriffsrechte, zusätzliche Kosten, externe Kommunikation.

## Aktivierungsgrad (Prognose nach dem Maßstab „A“ in `docs/ENTWICKLUNGSSTAND.md`, 24 Kernfunktionen)
| Stand | aktiv | Was hinzukommt |
|---|---|---|
| 08.12.2026 (App 2.29.2, Agent 1.3.3) | 13,5 von 24 ≈ 56 % | – |
| nach Teil A (Veröffentlichung) | 19 von 24 ≈ 79 % | Monatsabschluss, Finanz-Entwürfe, Entscheidungen, Lage/Fristen, Wochenplan, Selbstreparatur vollständig |
| 09.12.2026: nach B1 und B2 | 20 von 24 ≈ 83 % | Erreichbarkeit Webseite und Kunden-App |
| 09.12.2026: Webseite in der App eingetragen (👤, 17:45) | 21 von 24 ≈ 88 % | tägliche Webseiten-Prüfung |
| **09.12.2026: nach B4 (aktueller Stand, Agent 1.5.1)** | **22 von 24 ≈ 92 %** | Stripe |
| nach B5 und Domainwechsel (Januar 2027) | 24 von 24 = 100 % | Besucherzahlen, Domainwechsel |

### Gegenprüfung: jede der 24 Kernfunktionen und was sie aktiviert (09.12.2026)
| # | Kernfunktion | heute | aktiviert durch |
|---|---|---|---|
| 1 | Aufgaben, „Heute zu tun“, Prioritäten, Abhängigkeiten | ✅ | – |
| 2 | Gedächtnis / Wissen / Profil, Playbook | ✅ | – |
| 3 | Eigene Kennzahlen, Wächter, Empfehlungen, Maßnahmenkontrolle | ✅ | – |
| 4 | Kennzahlen automatisch aus der Verwaltung | ✅ | – |
| 5 | Instagram-Studio (Planung, Entwürfe, Qualitätsprüfung; ohne Meta-Anbindung) | ✅ | – |
| 6 | KI-Chat, Assistent, Sprachmodus | ✅ | – |
| 7 | Synchronisierung iPhone ↔ iPad | ✅ | – |
| 8 | Hintergrund-Agent (Eingang, Not-Aus, Stufen, Protokoll) | ✅ | – |
| 9 | E-Mail nur Kopfzeilen | ✅ | (Bestätigung durch den Stabilitätstest) |
| 10 | Kundenservice-Eingang, Fristen, Antwortgerüste | ✅ | – |
| 11 | Erreichbarkeit Webseite und Kunden-App | ✅ 09.12. | B1 🤖 + B2 (Supabase 🤖, App-Store-ID 👤) |
| 12 | Webseiten-Prüfung (Sicherheit, Inhalt, Links) | ✅ 09.12. | Teil A + Eintrag der Webseite in der App 👤 |
| 13 | Webseiten-Besucherzahlen | – | B5 (Januar, nach Domainwechsel) |
| 14 | Finanzen (Liquidität, Prognose, Wirtschaftlichkeit) | ✅ | – |
| 15 | Monatsabschluss und Finanzanalyse | – | Teil A |
| 16 | Finanz-Entwürfe aus Belegen | – | Teil A |
| 17 | Stripe nur lesend | ✅ 09.12. | Teil A + B4 (Schlüssel 👤, Prüfung und Aktivierung 🤖) |
| 18 | Strategische Entscheidungen | – | Teil A |
| 19 | Lage und Fristen, wiederkehrende Aufgaben | – | Teil A |
| 20 | Wochenplan mit Zeitbedarf | – | Teil A |
| 21 | Selbstdiagnose, Störungsmeldung, Ursachenkatalog | ✅ | – |
| 22 | Selbstreparatur | ◐ | Teil A (Agent 1.5.0) |
| 23 | Autonomie, Berechtigungen, Richtlinie | ✅ | – |
| 24 | Domainwechsel | – | Wechsel im Januar 2027 (**eigene Freigabe für DNS nötig**, derzeit gesperrt) |

Ergebnis: Alle 24 sind einem Schritt zugeordnet; keine weitere, übersehene Aktivierung. 100 % setzt drei Dinge voraus, die
nicht bei Claude liegen: die App-Store-ID (Nr. 11), den Eintrag der Webseite in der App (Nr. 12) und im Januar die Freigabe des
Domainwechsels samt Web Analytics (Nr. 13, 24). Ohne App-Store-ID zählt Nr. 11 nur halb (Supabase allein belegt das Backend,
nicht die Verfügbarkeit der App im Store).

Instagram-Statistiken (optional) und Freigaben 4/5 sind bewusst nicht eingerechnet.

„Aktiv“ heißt eingeschaltet, nicht bereits durch Betriebszeit bestätigt (Maßstab „B“); die Bestätigung folgt im laufenden Betrieb.
