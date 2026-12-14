# Freigegebene Zusammenfassung für den Hintergrund-Agenten – Version 2 (ab App 2.41.1 / Agent 1.6.1 verfügbar)

**Status (14.12.2026):** Beim Agenten verfügbar (`ZF_AKTIV = true` in `server/zusammenfassung.mjs`), aber
**nicht freigegeben**. Übertragen wird erst, wenn du in der App ausdrücklich freigibst:
1. Hintergrund-Agent › Zusammenfassung öffnen; die Vorschau zeigt genau, was übertragen würde.
2. „Freigeben …“ tippen; es erscheint eine Bestätigung mit dem Datenumfang.
3. „Ja, freigeben“: Die App gibt frei und überträgt sofort. Danach erneuert sie die Zusammenfassung höchstens alle
   12 Stunden (beim Öffnen der App bzw. beim Agenten-Abruf).
4. „Widerrufen und löschen“ funktioniert jederzeit: Der Agent löscht sofort, die Epoche steigt, die App sendet nichts mehr.

Ohne Freigabe lehnt der Agent jede Zusammenfassung ab (422 „keine Freigabe“). Die Abschaltung bleibt möglich:
`ZF_AKTIV = false` → Freigabe und Speichern antworten mit 423.

**Ursache des Fehlers vom 14.12.2026** („Freigeben (ausgeschaltet)“ reagierte nicht): Der Knopf war in 2.41.0
absichtlich deaktiviert (`disabled`), der Agent lehnte mit 423 ab und die App hatte keinen Sendeweg. Das entsprach der
damaligen Vorgabe „Übertragung aus“, war in der Oberfläche aber nicht verständlich. Seit 2.41.1 gibt es den Ablauf oben
mit verständlichen Fehlermeldungen (ausgeschaltet, nicht erreichbar, Freigabe abgelaufen, abgelehnt).

## Grundsatz v2: keine freien Texte
Version 1 (2.40) enthielt noch Aufgabentitel, die durch Suchmuster gefiltert wurden. Version 2 enthält **nur feste
Kategorien, kleine Zahlen, Daten und Wahrheitswerte**. Einzige Ausnahme ist der Name der bestätigten Startregion; er darf
nur Buchstaben, Leerzeichen und Bindestrich enthalten.

Damit passen diese Inhalte in **kein Feld**:
- Aufgabentitel, Gedächtnisinhalte, Chats
- Namen, E-Mail-Adressen, Telefonnummern
- Beträge, Rechnungs- und Bankdaten, Zugangsdaten

Enthält eine Zusammenfassung ein unbekanntes Feld oder einen unbekannten Wert, lehnt der Agent **die ganze
Zusammenfassung** ab, nicht nur das Feld.

## Vollständige Feldliste (15 Felder)
| Feld | Inhalt | Werte |
|---|---|---|
| `v` | Formatversion | 2 |
| `erstellt` | Erstellzeit | Zeitstempel |
| `epoche` | Freigabe-Epoche (Schutz vor veralteten Freigaben) | Zahl |
| `phase` | Unternehmensphase | unbekannt, vor_start, store, start, kunden, meetups, umsatz, wachstum |
| `region` | bestätigte Startregion (nur wenn bestätigt) | `{ name, bestaetigt: true }` |
| `ziele` | Unternehmensziele, nur aus von dir eingetragenen Kennzahl-Zielwerten (≤ 5) | nutzergewinnung, app_start, meetup, marketing, stabilitaet, finanzen, organisation, partnerschaften |
| `schwerpunkte` | Handlungsschwerpunkte ohne Titel (≤ 5) | `{ thema, rang 1–5, selbst }`; Thema: start, meetup, nutzer, grundlagen, technik, finanzen, aufgaben |
| `aufgaben` | Aufgaben je Kategorie (≤ 10) | `{ kategorie, offen, ueberfaellig, naechsteFrist }` |
| `fristen` | Fristen der nächsten 14 Tage ohne Titel (≤ 10) | `{ kategorie, datum, prioritaet }` |
| `zaehler` | Anzahlen | offene/überfällige Aufgaben, offene Entwürfe, offene Entscheidungen |
| `kennzahlen` | nur **bestätigte** Zahlen | echte Registrierungen, aktive Nutzer, Meetup-Anmeldungen, Stand, Trend (steigend/gleich/fallend/unbekannt) |
| `marketing` | Marketing | Ziel (Kategorie), geplante Entwürfe 14 Tage, veröffentlichte Beiträge 30 Tage |
| `massnahmen` | Ergebnisse bisheriger Maßnahmen (Anzahlen) | wirksam, unwirksam, offen, ohne Bewertung |
| `meetup` | nächstes Meetup | Datum, ob ein Ort feststeht (**nicht** der Ort) |
| `aktualitaet` | Stand | Datum der Kennzahlen und der Aufgaben |

Aufgabenkategorien: nutzer, meetup, app, marketing, technik, finanzen, organisation, recht, partner, sonstiges.
Zuordnung aus den App-Bereichen:
- Instagram → marketing
- Webseite → technik
- Ziele, Geschäftsmodell und Entscheidung → organisation
- Kennzahl und Problem → sonstiges

Frühere Formularanmeldungen und Testkonten sind keine Registrierungen. Sie stehen nicht in der Kennzahl
`reg_total`. Ohne bestätigten Wert bleibt das Feld leer (`null`), nicht 0.

## Schutzmechanismen
- **Vorschau:** Die App zeigt unter Hintergrund-Agent › Zusammenfassung genau das, was übertragen würde, und die
  vollständige Feldliste.
- **Zustimmung:** ausdrücklich, nur durch dich: Bestätigungskarte in der App; Handlung `agent.zf_freigeben` (Stufe 2,
  nur durch den Gründer). Die automatische Erneuerung (`agent.zf_senden`) läuft nur mit gültiger Freigabe beim Agenten.
- **Serverprüfung:** strenges Schema, Größenbegrenzung 6000 Byte, Prüfsumme.
- **Anmeldung:** nur über den Gerätezugang des eigenen Tresors.
- **Aktualität:** Nach 3 Tagen gilt die Zusammenfassung als veraltet; der Agent trifft dann keine Aussage mehr.
- **Widerruf:**
  - funktioniert immer, auch bei ausgeschalteter Übertragung
  - löscht sofort
  - erhöht die Epoche
- **Kein Wiederherstellen alter Freigaben:** Abgelehnt werden Zusammenfassungen,
  - die vor dem letzten Widerruf erstellt wurden,
  - die vor der Freigabe erstellt wurden,
  - die eine alte Epoche tragen.
- **Aufbewahrung:** höchstens 14 Tage, danach gelöscht.
- **Protokoll:** nur die Prüfsumme, nie der Inhalt.

## Ab Agent 1.7.0
- **Mehr Erkenntnis aus denselben Feldern** – der Umfang ist nicht erweitert:
  - Markteinführung planen, Marketing-Stillstand, unwirksame Maßnahmen, Fristenballung
  - zusammen mit der Besucherstatistik des Agenten: Wachstumshemmnis „Besucher ohne Registrierungen“
- **Keine Doppelübertragung:**
  - Gleicher Inhalt innerhalb von 10 Minuten wird nicht neu gespeichert; die Prüfsumme bleibt gleich und das Protokoll sagt „unverändert“.
  - Die App lässt nie zwei Übertragungen gleichzeitig laufen.
  - Ursache der zwei Prüfsummen am 14.12.: Die Prüfsumme enthält den Erstellungszeitpunkt. Doppeltes Tippen bzw. die gleichzeitige automatische Erneuerung erzeugte deshalb zwei Übertragungen.

## Praktischer Nutzen (wenn du sie freigibst)
Der Agent kann bei ausgeschalteten Geräten zusätzliche Aufträge anlegen (`zf_befund`):
- „3 überfällige Aufgaben in der Kategorie Meetup“ → Hinweis
- „Meetup in 5 Tagen ohne Ort“ → Rechercheauftrag an Claude („öffentliche Orte für Spieleabende in der Startregion“)
  und eine Entscheidungsvorlage
- „App veröffentlicht, aber keine bestätigte Registrierung“ → Analyseauftrag an Claude zur Nutzergewinnung

Ohne Zusammenfassung sieht der Agent nur:
- Webseite, App Store, E-Mail-Kopfzeilen
- Stripe-Summen, Besucherzahlen
- seine eigenen Vorgänge

## Datenschutzrisiken
- Der Betreiber des Cloudflare-Kontos (du) könnte die Kategorien lesen. Sie enthalten keine Personendaten, aber
  Rückschlüsse auf den Geschäftsstand, etwa „Phase: vor_start“ oder „0 Registrierungen“.
- Die Startregion ist ein Ortsname, der übertragen würde.
- Gesichert ist nur, dass das Schema keine freien Texte zulässt. Kategorien selbst sind Geschäftsinformationen.

## Tests
`tests/ui-2400.spec.mjs` (Zusammenfassung v2), `tests/agent-auftrag.spec.mjs` und `tests/ui-2410.spec.mjs` (Freigabe
mit Bestätigung, Übertragung, Statusanzeige, 12-Stunden-Erneuerung, Widerruf mit Löschung beim Agenten, Fehlermeldungen)
prüfen mit künstlichen Daten:
- Ablehnung fremder Felder und freier Texte
- Abschaltung
- Widerruf, Epoche, Veraltung
- Status ohne Inhalte
