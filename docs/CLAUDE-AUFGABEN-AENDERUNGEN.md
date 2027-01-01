# Tatsächliche Änderungen an den geplanten Claude-Aufgaben

Hier steht jede Änderung an einer geplanten Claude-Aufgabe: was entfallen ist, was die Aufgabe ersetzt, welcher Beleg vorliegt und wie die Änderung rückgängig gemacht wird. Abgeschaltet wird nur nach Freigabe des Gründers.

## 30.12.2026 – „Vivalink: technische Wartung (wöchentlich)“: V1 und V2 umgesetzt

**Freigabe des Gründers (30.12.2026)**
- **V1:** „Entferne doppelte vollständige Testausführungen …, sofern GitHub Actions diese zuverlässig übernimmt. Zeitabhängige Fehler, Probleme ohne neue Programmänderungen und notwendige regelmäßige Prüfungen müssen weiterhin erkannt werden. Keine ersatzlose Entfernung notwendiger Prüfungen.“
- **V2:** „Übertrage den Versions- und Gesundheitsabgleich vollständig auf die vorhandenen eigenen Systeme, sofern deren Funktionsfähigkeit nachgewiesen ist. Fehlende, veraltete oder widersprüchliche Ergebnisse müssen erkannt werden.“

### Was entfallen ist
Die Claude-Aufgabe führt im Normalfall nicht mehr selbst aus:
- Schritt 3 alt: `npm ci`, `npm run test:local`;
- Schritt 4 alt: Abgleich der veröffentlichten Version;
- Schritt 5 alt: Abfrage der Gesundheit von Agent und Synchronisierung.

### Ersatz (eigene Systeme)

| Pflicht | übernimmt | Takt | gemessen 01.–30.12.2026 |
|---|---|---|---|
| vollständige Tests inkl. zeitabhängiger Fehler ohne neue Programmänderung | Actions „Tests“ (Zeitplan 2:17 UTC, auf main; mit WebKit und echtem Worker, also mehr als `test:local`) | täglich und bei jedem Push | 27 geplante Läufe in 30 Tagen; größter Abstand zwischen Läufen auf main 28,6 h |
| Version der veröffentlichten App | „Selbstdiagnose“ (Prüfsummen **aller** Offline-Dateien gegen main, Versionsnummern einheitlich) | 2× täglich | 1× Abweichung erkannt (21.12.) |
| Gesundheit Agent und Synchronisierung, Agent-Version | „Selbstdiagnose“ und „Wächter“ (alle 3 h) | 2× täglich / 8× täglich | Agent-Versionsabweichung 2× erkannt (22./23.12.); Wächter 100/100 Läufe |
| Testergebnis rot | „Selbstdiagnose“ liest den letzten Lauf | 2× täglich | 12× rote Tests erkannt |

**Fehlalarme:** Alle 15 roten Selbstdiagnose-Läufe im Dezember waren echte Befunde, kein einziger ein Fehlalarm (einzeln geprüft am 30.12.).

### Erkennung fehlender, veralteter und widersprüchlicher Ergebnisse
**Sofort, in der Claude-Aufgabe selbst:** Schritt 3 liest den letzten Lauf jedes Ablaufs und prüft Alter und Ergebnis.
- Grenzwerte: Tests 54 h, Selbstdiagnose 30 h, Wächter 14 h. Sie liegen über den gemessenen Verzögerungen von GitHub (Tests 28,6 h, Selbstdiagnose 18,4 h, Wächter 10,8 h).
- Bei jeder Auffälligkeit oder einer fehlgeschlagenen Abfrage springt Claude ein und führt die alten Schritte 3–5 selbst aus. Keine Prüfung entfällt ersatzlos.

**Zusätzlich ab 2.65 in den eigenen Systemen** (wirkt nach Zusammenführung):
- Die Selbstdiagnose meldet:
  - Testergebnis fehlt (Störung);
  - Testergebnis älter als 30 h (Hinweis) bzw. älter als 54 h (Störung);
  - Agent meldet „ok“, aber der letzte Lauf ist älter als 45 Minuten oder unbekannt (widersprüchlich);
  - Agent ohne Version;
  - Wächter fehlt, ist älter als 14 h oder rot.
- Der Wächter prüft umgekehrt, ob die Selbstdiagnose läuft (älter als 30 h = Störung). Er braucht dafür keine zusätzliche Berechtigung.
- Tests: `tests/selbstdiagnose-265.spec.mjs`.

### Rückweg
Alte Schritte 3–5 wörtlich wieder einsetzen:
1. „Automatische Prüfungen ausführen: `npm ci`, `npm run test:local` (Chromium: Desktop, iPhone, iPad) und `node scripts/check-sensitive.mjs`. Anzahl bestanden/fehlgeschlagen/übersprungen festhalten.“
2. „Veröffentlichte App prüfen: https://vivalink-management.github.io/vivalink-ai/js/core.js muss dieselbe APP_VERSION wie main haben.“
3. „Hintergrund-Dienste nur lesend prüfen (öffentliche Endpunkte ohne Zugangsdaten, keine Änderungen): `curl -s -m 15 …/v1/agent/health` und `curl -s -m 15 …/v1/health`. Auffällig ist: `ok` nicht true, `letzterLaufMin` über 60, `notaus` true oder Einträge in `stoerungen` (nur die Kennungen nennen). …“

Die Rückmeldung an die App wurde angepasst. Neue Form: „Actions: Tests … vor … h …; eingesprungen: nein/…“.

### Wirkungsnachweis (offen)
- Erster Lauf nach der Änderung: Montag, 04.01.2027, 4:43 Uhr. Prüfung danach: Hat Claude die drei Abläufe gelesen, die Grenzwerte angewandt und die Rückmeldung in der App abgelegt?
- Als **nachgewiesen** gilt die Umstellung erst nach zwei Wochen ohne verpasste Störung.
- Eine absichtlich erzeugte Störung als Gegenprobe ist nicht vorgesehen: Sie würde in Produktivsysteme eingreifen. Die Erkennung ist durch die Tests mit künstlichen Daten belegt und durch die 15 echten Befunde im Dezember.

## Nicht geändert
- **V3 (Störungsprüfung 4× täglich):** vom Gründer vorerst nicht genehmigt. Die Häufigkeit bleibt; die Vorbereitung (Kriterien für eine spätere Reduktion ohne Überwachungslücke) steht in `docs/AUFTRAG-265.md`, Abschnitt 8.
- **V4 (Recherche):** wartet auf Bereitstellung und Funktionsprüfung der eigenen Recherche (Agent 1.22.0 mit 2.63). Die Aufgabe „Störungsprüfung + Agent-Aufträge“ bleibt bis dahin unverändert.
- **Instagram-Entwürfe und Wochenanalyse:** unverändert.
