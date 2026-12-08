# Geplante Claude-Aufgaben – Prüfung und Optimierung (Stand 08.12.2026)

Mit Freigabe des Gründers vom 08.12.2026 wurden die **Anweisungen** der drei geplanten Aufgaben verbessert. Unverändert:
Zeitpläne, Benachrichtigungen, Rechte, Netzwerk, Modell. Keine zusätzlichen Kosten (Claude-Pro-Kontingent), keine neuen
Zugriffsrechte, keine automatischen produktiven Änderungen, keine Weitergabe vertraulicher Daten, kein Einfluss auf den
E-Mail-Stabilitätstest (die Aufgaben dürfen `server/agent-email.mjs` und `server/connectors.mjs` während des Tests nicht ändern).

## Bestand
| Aufgabe | Zeitplan (Berlin) | letzter Lauf vor der Änderung |
|---|---|---|
| Störungsprüfung | täglich 7:37 und 19:37 | 08.12. 19:37, erfolgreich (16 s, keine Meldung) |
| Technische Wartung | Mo 4:43 | 07.12., erfolgreich: 1267 Tests bestanden, Version bestätigt, Rückmeldung angekommen |
| Instagram-Entwürfe und Wochenanalyse | Mo 5:17 | 07.12., erfolgreich (~2 Min.) |

## Umgesetzte Verbesserungen (08.12.2026, nur Ergänzungen)
**Technische Wartung**
- Fehlererkennung: zusätzlich lesende Abfrage der **öffentlichen** Gesundheitsendpunkte von Agent und Synchronisierung
  (ohne Zugangsdaten; liefern nur Version, letzter Lauf, Not-Aus, Kennungen offener Störungen). Auffällig: `ok` nicht true,
  letzter Lauf > 60 Min., Not-Aus an, offene Störungen.
- Fehleranalyse: fehlgeschlagene Tests einzeln erneut ausführen, um echte Fehler von unzuverlässigen Tests zu
  unterscheiden; unzuverlässige Tests werden repariert, nie wiederholt oder übersprungen.
- Schleifenschutz: vorhandene ungemergte Zweige `claude/wartung-*`/`claude/stoerung-*` werden erkannt; keine Doppelkorrektur.
- Erfolgskontrolle: Tests vorher/nachher; Rückmeldung enthält den geprüften `main`-Commit und die Agent-Version.
- Grenze ergänzt: keine Aufrufe von Workers AI; E-Mail-Teil während des Stabilitätstests unverändert.

**Störungsprüfung**
- Kostenbremse unverändert (ohne Meldung sofortiges Ende).
- Analyse: Ursachen-Katalog `js/ursachen.js` nutzen; prüfen, ob der Fehler in `main` schon behoben ist; Fehler zuerst
  mit einem Test nachstellen (schlägt vor der Korrektur fehl, danach grün).
- Schleifenschutz auch über gleiche Ursache in anderen offenen Korrekturzweigen.
- Einordnung äußerer Ursachen über die öffentlichen Gesundheitsendpunkte (nur lesend).
- Grenze ergänzt: keine Konfiguration von Workern; E-Mail-Teil während des Stabilitätstests unverändert.

**Instagram-Entwürfe und Wochenanalyse**
- Datengrundlage ausdrücklich: Stripe- und Besucherwerte nur aus dem Auftrag; „unvollständig“, „veraltet“, „Testmodus“
  nie als gesicherte Werte; Besuche ≠ Personen; historische Formularanmeldungen nie als aktuelle Registrierungen,
  Interessenten oder Kunden; Beträge, Rechnungsnummern, Zahlungsstatus, Fristen nie erfinden.
- Höchstens drei Korrekturdurchgänge bei der Ergebnisprüfung; ausdrücklich nichts veröffentlichen oder an Dritte senden.

## Bewusst nicht umgesetzt
- **„Unveränderten Stand nicht erneut voll testen“** (früherer Vorschlag): Die geplante Sitzung kann die letzte
  Rückmeldung nicht sicher lesen (dafür wäre ein neues Leserecht nötig). Außerdem fängt der volle Lauf Änderungen
  außerhalb von `main` ab (Browser-, Paket- und Plattformstand). Der Lauf kostet ~14 Min. einmal wöchentlich im
  Pro-Kontingent – das Risiko der Einsparung ist größer als der Nutzen. Unverändert.
- **WebKit-Tests in der Wartung:** In der Sitzungsumgebung ist nur Chromium vorinstalliert; WebKit läuft in GitHub Actions.
- **Häufigere Läufe:** nicht freigegeben und nicht nötig.

## Rückweg
Alle Änderungen sind reine Ergänzungen der bisherigen Anweisungen (kein bisheriger Schritt wurde entfernt oder gelockert).
Eine Rückkehr ist durch erneute Änderung der Anweisung jederzeit möglich, ohne Einfluss auf Zeitplan oder Verlauf.
Wirksamkeit: erster Lauf mit neuer Anweisung Störungsprüfung 09.12. 7:37, Wartung und Wochenanalyse 14.12.
