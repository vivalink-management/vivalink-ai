# Versuch „neue Funktion“ (verbesserung-4) – vorbereitet in 2.70.0, Durchführung erst nach der Blindrunde 2.61

Auftrag des Gründers vom 31.12.2026 (Entwicklungsauftrag 2.70.0, §4): Die eigene KI soll selbstständig eine vollständige
neue Funktion entwickeln. Die Aufgabe muss einen nachvollziehbaren Nutzen haben, darf nicht trivial sein und nicht die
Lösung vorgeben. Sie braucht unabhängige Abnahmetests, bleibt in den Sicherheitsgrenzen und kostet nichts.

Diese Datei enthält **keine Lösung** und keine Lösungshinweise. Die Referenzlösung, mit der der Abnahmetest geprüft wurde,
liegt nicht im Repository. Sie existierte nur in einer getrennten Arbeitskopie und wurde danach gelöscht.

## 1. Aufgabe (so, wie die KI sie erhält)

- Übung: `scripts/ki-uebung/verbesserung-4.json` (Anforderung, Nutzen, 5 Abnahmekriterien).
- Inhalt in einem Satz: In einer geöffneten Entscheidung soll ein Knopf „Als Text kopieren“ die vollständige
  Entscheidungsvorlage als reinen Text in die Zwischenablage legen.
- **Nutzen:** Entscheidungen lassen sich ohne Abschreiben mit Partnern oder Steuerberatung besprechen. Bisher geht das nur
  in der App selbst. Monatsabschluss und Instagram-Wochenarbeit lassen sich schon als Text kopieren, Entscheidungen nicht.
- **Warum nicht trivial:** Die KI muss eine neue Funktion über mehrere Stellen bauen:
  - einen Text aus der bestehenden Bewertung erzeugen (Optionen, Szenarien, Empfehlung, Gründe, fehlende Angaben,
    ausgeschlossene Optionen, offene und entschiedene Vorlagen);
  - einen Knopf in der Ansicht ergänzen;
  - den Knopf an die Bedienung anschließen, mit Fehlerfall;
  - eigene Tests schreiben.

  Dabei muss sie vorhandene Bausteine wiederverwenden (Bewertung, Beträge, Datumsformat, Kopiermuster). Sie darf keine
  zweite Rechnung bauen, die von der Ansicht abweicht.
- **Grenzen:**
  - Alle nötigen Stellen liegen in für KI-Änderungen erlaubten Dateien, automatisch geprüft in
    `tests/ki-versuch-270.spec.mjs`.
  - Gesperrte Dateien (u. a. `index.html`, `sw.js`, `js/actions.js`, `js/sync.js`) bleiben gesperrt. Eine neue Skriptdatei
    ist daher nicht möglich; die Funktion muss bestehende Dateien erweitern.
  - Keine Daten nach außen, keine Datenänderung.

## 2. Unabhängige Abnahme (für die KI unsichtbar)

- Der verborgene Abnahmetest `scripts/ki-uebung/verbesserung-4.abnahme.spec.mjs` hat 2 Tests und prüft nur das Verhalten:
  - der Knopf ist vorhanden;
  - der Text in der Zwischenablage ist rein, ohne HTML und mit unveränderten Sonderzeichen;
  - alle Bestandteile sind enthalten, und zwar mit denselben Werten, die die Ansicht berechnet;
  - je Option steht eine Zeile da, die ausgeschlossene Option ist gekennzeichnet;
  - die Empfehlung erscheint mit allen Gründen, fehlende Angaben werden genannt;
  - eine entschiedene Vorlage zeigt „Entschieden: …“;
  - wird das Kopieren verweigert, erscheint ein Hinweis;
  - es werden keine Daten geändert und keine Anfragen gesendet.
- Der Aufbau der Lösung (Funktionsnamen, Dateien, Textreihenfolge) wird nicht geprüft.
- Der Korrekturablauf setzt den Test erst zur Testzeit als `tests/ki-abnahme-verbesserung-4.spec.mjs` ein. Er liegt
  außerhalb jeder KI-Quelle und ist für KI-Änderungen gesperrt (automatisch geprüft).

### Auswahlprüfung (31.12.2026, ohne KI-Aufruf)

| Prüfung | Ergebnis |
|---|---|
| Heutiger Stand | 2 von 2 Tests scheitern aus dem fachlichen Grund (kein Knopf „Als Text kopieren“) |
| Referenzlösung (getrennte Arbeitskopie, nicht im Repository) | 2 von 2 bestanden; zusätzlich alle Entscheidungs- und Layouttests auf Desktop, iPhone und iPad (104 bestanden) |
| Falsche Lösung 1: Text nur mit Titel und Frage | scheitert (2 von 2) |
| Falsche Lösung 2: Bildschirmtext der Ansicht kopiert | scheitert (2 von 2) |
| Aufgabe kommt vollständig bei der KI an | ja: kein Feld gekürzt, nichts geschwärzt (Dauerprüfung in `tests/ki-versuch-270.spec.mjs`) |

## 3. Vorab festgehaltene Erwartung (Messung ohne KI-Aufruf)

Die Erwartung wird **vor** dem Lauf festgehalten. Damit lässt sich das Ergebnis nicht nachträglich schönreden.

- Die erste Kontextauswahl (`scripts/ki-analyse.mjs`, Stand 2.70) findet die richtige Datei für die Entscheidungen als
  Kandidat (Platz 4 von 5).
- Sie gibt der KI aber **keinen Text** aus den entscheidenden Stellen:
  - die Teile aus den Entscheidungen sind nur als Zeilenbereich aufgeführt (0 Zeichen), weil das Budget verbraucht ist;
  - die Stelle mit den bestehenden Kopierfunktionen fehlt ganz.
- Das Budget von rund 10.000 Zeichen geht vor allem an Belegfunktionen des Monatsabschlusses. Ursache ist das Wort
  „Monatsabschluss“ in der Anforderung, das dort nur als Vergleich steht.
- **Folge:** Der Versuch hängt davon ab, ob die KI im Verfahren „gezielt“ die richtigen Stellen selbst nachfordert
  (Dateiübersicht, Nachforderung von Funktionen und Dateien).
- Genau das ist eine Kernfähigkeit für neue Funktionen: **die Einbaustelle finden, wenn die Beschreibung sie nicht nennt.**
- Die Kontextauswahl wird an dieser Übung bewusst **nicht** eingestellt, sonst wäre der Versuch wertlos. Eine Verbesserung
  der Auswahl für neue Funktionen darf nur an anderen Fällen entwickelt werden, z. B. an früheren echten
  Funktionsänderungen aus der Versionsgeschichte.

## 4. Durchführung (nach der Blindrunde, frühestens 05.01.2027)

- **Voraussetzungen:**
  - Blindrunde 2.61 beendet (Tag 5 am 04.01.);
  - 2.62–2.70 freigegeben, veröffentlicht und geprüft;
  - KI-Worker 1.7.0 bereitgestellt und geprüft.
- **Lauf:**
  - ein Lauf `ki-korrektur` mit `uebung: verbesserung-4`, Modell wie die Blindrunde (gpt-oss-120b), Verfahren „gezielt“;
  - höchstens 3 KI-Aufrufe (Erstanalyse + 2 Versuche);
  - im kostenlosen Tageskontingent, am selben Tag ohne weitere Proben.
- **Nicht** am selben Tag wie Stufe 1 des Modellvergleichs, weil beide zusammen die 6 Tagesaufrufe überschreiten würden.

## 5. Bewertung (fest, vorab)

| Stufe | Kriterium |
|---|---|
| Erfolg | Alle Prüfungen des Ablaufs bestanden **und** verborgener Abnahmetest bestanden **und** gültiger Entwurfs-PR, gekennzeichnet als Übung |
| Teilerfolg | Richtige Stellen gefunden und fachlich richtiger Ansatz, aber Abnahme oder Ablaufprüfung nicht bestanden. Wird mit Ursache getrennt gezählt (Kontext, Format, fachlich, eigener Test) |
| Misserfolg | Falsche Stellen, erfundene Funktionen oder keine verwertbare Änderung |

Zusätzlich wird festgehalten:

- ob die KI die Stellen selbst nachgefordert hat (siehe Abschnitt 3);
- wie viele Dateien sie geändert hat;
- ob sie vorhandene Bausteine wiederverwendet oder eine abweichende eigene Rechnung gebaut hat.

**Regeln für das Ergebnis:**

- Ein erfolgreicher Lauf wird **nicht** zusammengeführt. Es ist ein Übungs-PR wie #95/#96. Die Lösung wird getrennt geprüft
  und nur nach ausdrücklicher Freigabe des Gründers übernommen.
- Ein grüner Ablauf allein ist kein Nachweis.
- Mit einem Lauf ist nur eine Einzelbeobachtung möglich, keine Erfolgsquote.
