# Freigegebene Zusammenfassung für den Hintergrund-Agenten – Version 2 (ab App 2.41 / Agent 1.6.0, vorbereitet, AUS)

**Status:** Die Infrastruktur ist entwickelt und automatisch getestet. Die **Übertragung ist ausgeschaltet**:
- `ZF_AKTIV = false` in `server/zusammenfassung.mjs`.
- Der Agent beantwortet Freigabe und Speichern mit 423.
- Die App sendet nichts; ihr Knopf „Freigeben“ ist deaktiviert.

Eine Aktivierung braucht deine ausdrückliche Freigabe, eine Codeänderung und eine Bereitstellung.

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
- **Zustimmung:** ausdrücklich, nur durch dich.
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

## Praktischer Nutzen (wenn du sie freigibst)
Der Agent könnte bei ausgeschalteten Geräten zusätzliche Aufträge anlegen (`zf_befund`):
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
`tests/ui-2400.spec.mjs` (Zusammenfassung v2) und `tests/agent-auftrag.spec.mjs` prüfen mit künstlichen Daten:
- Ablehnung fremder Felder und freier Texte
- Abschaltung
- Widerruf, Epoche, Veraltung
- Status ohne Inhalte
