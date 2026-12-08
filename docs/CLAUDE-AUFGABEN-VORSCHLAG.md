# Geplante Claude-Aufgaben – Prüfung und Verbesserungsvorschläge (Stand 08.12.2026)

**Nur Vorschläge.** Zeitpläne und gespeicherte Anweisungen der drei geplanten Aufgaben wurden **nicht** geändert. Eine
Änderung erfolgt erst nach ausdrücklicher Freigabe des Gründers.

## Bestand (nur gelesen)
| Aufgabe | Zeitplan (Berlin) | letzter Lauf | Befund |
|---|---|---|---|
| Störungsprüfung | täglich 7:37 und 19:37 | 08.12. 19:37, erfolgreich (16 s, keine Meldung) | Endet ohne Meldung sofort – kostengünstig. |
| Technische Wartung | Mo 4:43 | 07.12., erfolgreich: 1267 Tests bestanden, Version bestätigt, Rückmeldung angekommen | Läuft immer die vollständige Testreihe (~14 Min.), auch wenn sich `main` seit dem letzten grünen Lauf nicht geändert hat. |
| Instagram-Entwürfe und Wochenanalyse | Mo 5:17 | 07.12., erfolgreich (~2 Min.) | Unverändert sinnvoll; nutzt die neuen Daten (Stripe/Besucher) erst, wenn die App sie in den Auftrag schreibt. |

Alle drei halten die Grenzen ein (kein Merge, keine Veröffentlichung, keine Bereitstellung, keine Geheimnisse, keine
kostenpflichtigen Dienste, keine Unternehmensdaten in Rückmeldungen).

## Vorschläge (zur Freigabe)
1. **Wartung: unveränderten Stand nicht erneut voll testen.** Vor `npm ci` den Commit von `main` mit dem in der letzten
   Rückmeldung genannten vergleichen; bei gleichem Stand und bestätigter Version nur `check-sensitive`, Versionsabgleich und
   Agent-Gesundheit prüfen und „unverändert, Stand <sha>“ melden. Spart Laufzeit, ändert keine Sicherheit.
   Ergänzung für die Anweisung: die Rückmeldung enthält künftig den kurzen Commit (`git rev-parse --short HEAD`).
2. **Wartung: Hintergrund-Agent mitprüfen** (nur öffentliche, lesende Abfrage ohne Zugang):
   `curl -s <Agent-Adresse>/v1/agent/health` → `ok`, `version`, `letzterLaufMin`, `stoerungen` in die Zusammenfassung
   (nur Kennungen, keine Inhalte). Bei `ok: false` als Fehler melden.
3. **Störungsprüfung: unverändert lassen.** Die Kostenbremse (sofortiges Ende ohne Meldung) wirkt; der Schleifenschutz über
   den Zweignamen verhindert doppelte Bearbeitung.
4. **Wochenanalyse: Datengrundlage ausdrücklich benennen.** Satz ergänzen: „Werte aus Stripe und der Besucherstatistik nur
   verwenden, wenn sie im Auftrag stehen; Testmodus-Werte nie als Umsatz; historische Formularanmeldungen nie als aktuelle
   Registrierungen, Interessenten oder Kunden behandeln.“
5. **Keine Erhöhung der Häufigkeit.** Die Läufe bleiben bei 2×/Tag bzw. 1×/Woche.

## Optimierte Anweisung „Technische Wartung“ (Entwurf, ersetzt Schritt 1–2)
```
1. Stand prüfen: `git fetch origin && git checkout main && git pull`; SHA=`git rev-parse --short HEAD`.
   Ist SHA gleich dem Commit aus der letzten erfolgreichen Wartungs-Rückmeldung (steht in der App unter „Überwachung“)
   und die veröffentlichte Version gleich main: nur `node scripts/check-sensitive.mjs` und Agent-Gesundheit prüfen,
   dann melden „unverändert (SHA), Version <x.y.z> bestätigt“ und beenden.
2. Sonst: `npm ci`, `npm run test:local`, `node scripts/check-sensitive.mjs` (wie bisher).
```
Restliche Schritte (3–7) unverändert.
