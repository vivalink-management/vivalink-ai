# Freigegebene Zusammenfassung für den Hintergrund-Agenten (ab 2.40, vorbereitet, AUS)

Auftrag 2.40, Abschnitt 7: Kann der Hintergrund-Agent bei ausgeschalteten Geräten mehr erledigen, ohne die
Ende-zu-Ende-Verschlüsselung zu schwächen?

## Ausgangslage

- Aufgaben, Gedächtnis, Finanzen, Studio und Chats liegen nur Ende-zu-Ende-verschlüsselt auf dem Server. Der Agent kann
  sie nicht lesen. Das bleibt so: Es gibt keinen allgemeinen Entschlüsselungsschlüssel.
- Deshalb läuft der Management-Lauf nur in der geöffneten App. Bei ausgeschalteten Geräten überwacht der Agent
  Webseite, Kunden-App, App Store, E-Mail-Kopfzeilen, Stripe-Summen und Besucherzahlen.

## Vorgeschlagene Architektur

1. Die App erstellt beim Öffnen eine **kleine Zusammenfassung** (`zfBauen` in `js/strategie.js`). Sie enthält nur:
   - Phase (Kennung und Name)
   - bis zu 5 Handlungsschwerpunkte (nur Titel, Thema, „vollständig selbstständig“ ja/nein)
   - Fristen offener Aufgaben der nächsten 14 Tage (Titel, Datum; E-Mail-Adressen, Telefonnummern und Beträge werden
     entfernt)
   - Meetup-Datum und ob ein Ort feststeht (nicht der Ort selbst)
   - Zähler: offene und überfällige Aufgaben, offene Entwürfe und Entscheidungen

   Nicht enthalten sind Gedächtnis-Inhalte, Chats, Kundendaten, Zugangsdaten, Beträge und Kennzahlenwerte.
2. Nur nach **ausdrücklicher Freigabe** würde sie an den Agenten gesendet. Der Server-Baustein
   (`server/zusammenfassung.mjs`) nimmt ausschließlich eine Positivliste von Feldern an. Unbekannte Felder werden
   verworfen. Zusätzlich lehnt er Texte mit E-Mail-Adresse, Telefonnummer, Zugangsdaten, Kontonummer oder Geldbetrag ab.
3. **Veraltung:** Jede Zusammenfassung trägt Erstellzeit und Prüfsumme. Ist sie älter als 3 Tage, trifft der Agent
   keine Aussage mehr und bittet nur um das Öffnen der App.
4. **Widerruf löscht** die gespeicherte Zusammenfassung sofort und vollständig (`zfWiderrufen`, geprüft).
5. **Nutzen für den Agenten:** Hinweise „Frist in 2 Tagen“, „überfällig“ und „Meetup in X Tagen ohne Ort“ auch bei
   ausgeschalteten Geräten (`zfVorarbeit`). Der Agent führt nichts aus. Er bereitet nur Hinweise für den Eingang vor.

## Stand

- **Entwickelt und automatisch getestet** (`tests/ui-2400.spec.mjs`, nur künstliche Daten):
  - App-Baustein
  - Server-Baustein
  - Positivliste
  - Ablehnung verbotener Inhalte
  - Prüfsumme, Veraltung und Widerruf
- **Nicht aktiviert:**
  - `ZF_AKTIV = false`.
  - Der Baustein ist in keinen Endpunkt des Agenten eingebunden.
  - Die App sendet nichts.
  - Es gibt keine neue Berechtigung und keine Bereitstellung.

## Empfehlung

- **Nutzen:** mittel. Fristen- und Meetup-Erinnerungen würden auch ohne geöffnete App kommen. Die eigentliche Arbeit
  (Lösungen vorbereiten, übernehmen) bleibt in der App, weil sie die verschlüsselten Daten braucht.
- **Aufwand bis zur Aktivierung:** klein bis mittel.
  - Endpunkt im Agenten (Schreiben, Lesen, Löschen) mit vorhandener Anmeldung
  - Schalter in Mehr › Autonomie mit Vorschau „Das würde gesendet“
  - Bereitstellung des Agenten
- **Datenschutzrisiken:**
  - Fristentitel können trotz Filter Hinweise auf Personen oder Geschäftsdetails enthalten (z. B. ein Name im Titel).
  - Der Agent-Betreiber (Cloudflare-Konto) könnte die Zusammenfassung lesen.
  - Gegenmittel:
    - Vorschau vor jeder ersten Freigabe
    - Titel auf 120 Zeichen begrenzt
    - Widerruf mit sofortiger Löschung
- **Grenzen:**
  - Keine Analyse von Inhalten, keine Finanzauswertung, keine Ausführung.
  - Die Zusammenfassung ist höchstens so aktuell wie das letzte Öffnen der App.
- **Kosten:** keine. Die vorhandene D1-Datenbank des Agenten im kostenlosen Tarif reicht (wenige KB je Tag).

Aktivierung nur mit ausdrücklicher Freigabe des Gründers.
