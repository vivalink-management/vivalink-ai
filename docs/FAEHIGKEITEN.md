# Fähigkeiten der Management AI (ab 2.39.0)

Grundlage: `js/faehig.js` (Fähigkeitenkatalog). Er ist die **eine** Quelle für Berechtigungsprüfung, KI-Kontext,
Ausführung und Anzeige (Mehr › Autonomie › Fähigkeiten). Die Stufen kommen aus der Richtlinie (`POLICY` in
`js/actions.js`). Der Katalog kann eine Arbeit nur **strenger** einstufen, nie großzügiger. Unbekannte Richtlinien
gelten als verboten. Das ist automatisch geprüft (`tests/ui-2390.spec.mjs`).

## Sechs Kategorien

| Kategorie | Bedeutung | Beispiele |
|---|---|---|
| Vollständig selbstständig | ohne Rückfrage, protokolliert | Management-Lauf, Analyse, Sicherungspunkte, technische Selbstreparatur, Entwürfe aus bestätigten Fakten; im Agenten: Gesundheitscheck, Erreichbarkeit, Webseiten-Prüfung, E-Mail-Kopfzeilen, App-Store-Abfrage, Stripe-Summen (lesend), Besucherzahlen |
| Selbstständig mit Rückgängig | ändert Daten, ein Tipp macht es rückgängig | eindeutige Datenfehler reparieren, unbelegte/veraltete Entwürfe zur Prüfung markieren, Hinweise mit vorhandenen Aufgaben verknüpfen; auf Auftrag im Chat: Aufgaben, Entwürfe, Maßnahmen |
| Vorbereitet – braucht Freigabe | nichts passiert ohne deinen Tipp | vorbereitete Lösungen übernehmen (Fristen, Region, Zielvorschlag, Rückblick archivieren), Gedächtnis, Maßnahme starten, Beitrag freigeben, Finanzeinträge, Entscheidungen, Agent-Vorgänge |
| Wartet auf Informationen | es fehlt eine Angabe, die nur du kennst | Stand der Kunden-App, Starttermin, Anmeldeweg, Durchführung eines Meetups, Beträge aus Belegen |
| Technisch nicht möglich | fehlende Technik, kein Verbot | private Daten bei ausgeschalteten Geräten auswerten (Ende-zu-Ende-Verschlüsselung), Instagram-Statistik automatisch, Kalender, sehr lange KI-Antworten in einem Stück, Modelltraining |
| Bewusst ausgeschlossen | deine Grenzen, keine fehlende Technik | veröffentlichen, E-Mails senden, Kommentare/DMs, Zahlungen, Bank, Verträge, Preise, bezahlte Werbung, kostenpflichtige Dienste, Kunden-App/Rork/Kundendatenbank, Webseite/DNS/Konten, E-Mail-Inhalte lesen, strategische Entscheidungen als beschlossen speichern |

Eine Arbeit, die deine Bestätigung braucht, wird nie als „selbstständig“ bezeichnet. KI-Kommentare, die das
behaupten, werden verworfen (`faehigUebertreibung`).

## Handelnder Chat: Management-Lauf (`js/lauf.js`)

Ein Arbeitsauftrag („Erledige alles, was du selbst kannst …“) startet einen Lauf und keine reine Textantwort. Der Lauf
geht so vor:

1. **Erfassen:** Er erfasst den Datenstand.
2. **Erledigen:** Er erledigt Erlaubtes über `act()`. Das umfasst Reparatur, Prüfmarkierung von Entwürfen, die
   Verknüpfung von Hinweisen mit Aufgaben, Entwürfe aus Fakten und eine erneute Webseiten-Prüfung durch den Agenten
   (höchstens alle 12 h).
3. **Prüfen:** Er prüft das Ergebnis am Datenstand, nicht an einer Behauptung.
4. **Vorbereiten:** Er bereitet den Rest vor.
5. **Berichten:** Der Bericht ist nach den sechs Kategorien getrennt.

Schutzmechanismen:
- Wiederholungsschutz: Ohne neue Daten wird nichts doppelt ausgeführt.
- Not-Aus: Ist er eingeschaltet, analysiert der Lauf nur.
- Es entstehen keine selbst erzeugten Aufgaben.
- „Alle übernehmen“ (Stufe 2) legt einen Rückgängig-Punkt an.
- „Rückgängig“ entfernt Markierungen, Verknüpfungen und Entwürfe des Laufs.

Ausführung beim Öffnen der App: im Ablauf (Mehr › Autonomie) als Schritt 9, höchstens alle 6 Stunden.

## Arbeit bei ausgeschalteten Geräten – ehrliche Grenze

Die Unternehmensdaten (Aufgaben, Gedächtnis, Finanzen, Entwürfe) liegen nur Ende-zu-Ende-verschlüsselt auf dem Server.
Er kann sie nicht lesen. Daher gilt:

- **Ohne Geräte läuft:** der Hintergrund-Agent mit Überwachung, E-Mail-Kopfzeilen, App-Store-Abfrage, Stripe-Summen,
  Besucherzahlen und Webseiten-Prüfung. Dazu kommen geplante Claude-Aufgaben mit öffentlichen Fakten.
- **Nur bei geöffneter App:** alles, was private Daten auswertet oder ändert. Das sind Management-Lauf, Lagebild,
  Maßnahmen und Lösungen.

Optionen zur Erweiterung (nur vorbereitet, **nicht aktiviert** – Entscheidung des Gründers):

1. **Freigegebene Kurzfassung für den Agenten:** Die App legt bei jedem Öffnen eine kleine, nicht vertrauliche
   Zusammenfassung ab, zum Beispiel Zahl überfälliger Aufgaben und nächste Fristen ohne Titel. Der Agent könnte daraus
   Erinnerungen ableiten.
   - Kosten: 0 €.
   - Risiko: Metadaten liegen unverschlüsselt beim Agenten.
2. **Zweiter Schlüssel nur für den Agenten:** Der Agent könnte Teile entschlüsseln.
   - Das schwächt die Ende-zu-Ende-Verschlüsselung.
   - Nicht empfohlen.
3. **Bleiben wie jetzt (empfohlen):** Der Lauf startet beim Öffnen. Der Agent überwacht dazwischen.

## Abgeschnittene KI-Antworten

Ursache: Der KI-Worker begrenzt die Ausgabe auf 800 Token (`server/ki-core.mjs`, kostenloses Kontingent). Bisher
erkannte die App abgeschnittene Antworten nicht.

Seit 2.39 erkennt die App ein fehlendes Satzende, offene Aufzählungen und offene Klammern. Dann gilt:
- Bleibt genug Zeit, lässt sie die Antwort **einmal** fortsetzen.
- Sonst kennzeichnet sie die Antwort sichtbar: „Antwort unvollständig – Längengrenze … Schreib ‚weiter‘“.

Die Fähigkeiten-Frage beantwortet die App ohne Sprachmodell, deshalb ist diese Antwort immer vollständig.

Das Limit selbst wird nicht angehoben: Der KI-Worker kann mit dem vorhandenen Zugang nicht neu bereitgestellt werden,
und es bliebe ohnehin im kostenlosen Rahmen.

## Lernen ohne Modelltraining

Das kostenlose Sprachmodell bleibt unverändert. Gelernt wird über gespeicherte Rückmeldungen, Ergebnisse
übernommener Lösungen und Maßnahmen-Auswertungen. Ab 2.39 zeigt Mehr › Lernstand › Erkenntnisse diese Punkte in Worten:

- hilfreich
- unnötig
- wiederkehrend
- Priorität zu hoch eingeschätzt
- falsche Annahmen
- zu spät erkannt

Die Erkenntnisse entstehen nur aus echten Daten. Ohne Daten gibt es keine Aussage.

## Ab 2.40: Stufen der Erledigung (ehrlich getrennt)

Der Management-Lauf und seine Berichte unterscheiden:

1. **Problem erkannt:** Befund
2. **Angefordert:** z. B. die Webseiten-Prüfung beim Agenten, solange kein Ergebnis vorliegt. Zählt nicht als erledigt.
3. **Lösung entwickelt:** z. B. Entscheidungsvorlage, Prüfliste oder Zielvorschlag. Entschieden wird bei dir.
4. **Vorbereitet:** übernehmbar mit einem Tipp
5. **Ausgeführt und Ergebnis geprüft:** nur mit Ergebnis, z. B. das Prüfergebnis des Agenten
6. **Wirkung nachgewiesen:** nur durch deine Auswertung einer Maßnahme („wirksam“) – nie durch Ausführen allein

## Ab 2.40: Bei ausgeschalteten Geräten – vorbereitete Erweiterung (aus)

Siehe `docs/AGENT-ZUSAMMENFASSUNG.md`: Eine datensparsame, freigegebene Zusammenfassung würde Fristen- und
Meetup-Hinweise auch ohne geöffnete App ermöglichen. Entwickelt und getestet, **nicht aktiviert**. Es gibt keine
Übertragung, keine neue Berechtigung und keine Bereitstellung.

## Ab 2.40: Antwortlänge

- Die App wählt je Frage eine Länge:
  - „kurz“ für Sprachmodus und einfache Fragen
  - „lang“ für Pläne, Analysen und mehrere Teilfragen
  - sonst „normal“
- Der KI-Worker kennt die Stufen 400 / 800 / 1200 Token. Das Tagesbudget wird weiterhin vorab reserviert.
- **Wirksam erst nach Bereitstellung des KI-Workers.** Mit dem vorhandenen Zugang ist sie nicht möglich. Bis dahin
  ignoriert der laufende Worker das Feld und bleibt bei 800.
- Die Erkennung abgeschnittener Antworten mit einmaliger Fortsetzung bleibt aktiv.
