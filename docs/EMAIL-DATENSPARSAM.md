# E-Mail-Anbindung (Google Workspace): datensparsame Lösung und Begrenzung auf ein Postfach

Stand: 02.12.2026 · **Nur Prüfung, nichts umgesetzt.** Die Speicherung und Verarbeitung von E-Mail-Inhalten auf dem Server ist **nicht** freigegeben.

## 1. Lässt sich der Zugang auf ein einziges Postfach begrenzen?

| Weg | Begrenzung auf ein Postfach | Bewertung |
|---|---|---|
| Dienstkonto mit **domainweiter Delegation** (bisheriger Vorschlag) | **Nein, nicht technisch.** Die Delegation gilt für alle Nutzer der Domain, die Begrenzung entsteht nur im Code. | **Nicht mehr empfohlen.** |
| **OAuth-App vom Typ „Intern“** (Google-Cloud-Projekt der eigenen Workspace-Organisation, kostenlos), einmalige Zustimmung durch das Geschäftspostfach | **Ja.** Der Zugang ist an genau das Konto gebunden, das zustimmt. Andere Postfächer sind damit nicht erreichbar. | **Empfohlen.** Interne Apps brauchen keine Google-Prüfung, und die Zugänge laufen nicht nach 7 Tagen ab (das gilt nur für externe Apps im Testmodus). Der Zugang lässt sich jederzeit im Google-Konto widerrufen. |

**Kleinste Rechte (Scopes)**, stufenweise:
1. **`gmail.metadata`**: nur Kopfzeilen (Absender, Betreff, Datum, Labels), **keine** Nachrichtentexte und Anhänge. Genügt für „neue Kundenanfrage“, Priorität und Fristen.
2. **`gmail.compose`**: Entwürfe anlegen. Die Entwürfe liegen in Gmail und werden von Ihnen gesendet.
3. **`gmail.send`**: erst mit eigener Freigabe und Stufe 3 oder höher.

`gmail.readonly` (Nachrichtentexte) wird erst gebraucht, wenn Antworten inhaltlich vorbereitet werden sollen; siehe Abschnitt 2.

## 2. Datensparsame Verarbeitung (Vorschlag)

| Teil | Wo | Was wird gespeichert |
|---|---|---|
| **Hintergrund:** neue E-Mails erkennen, einordnen, priorisieren | Agent (Server), nur `gmail.metadata` | **Kein Nachrichtentext.** Je Vorgang nur: Gmail-Kennung, Absender-Domain, gekürzter Betreff (z. B. 80 Zeichen), Kategorie, Frist. Nach Erledigung gelöscht; das Protokoll enthält keine Inhalte. |
| **Inhalt lesen und Antwort entwerfen** | **Auf dem Gerät** (App, beim Öffnen des Vorgangs) | Der Text wird nur auf dem Gerät aus Gmail geladen und dort verarbeitet. Gespeichert wird er höchstens im Ende-zu-Ende verschlüsselten Tresor, nicht auf dem Server. Optional wertet die KI-Gegenstelle den Text aus, ohne ihn zu speichern; das ist schon heute so geregelt. |
| **Entwurf in Gmail anlegen** | Gerät oder Agent (`gmail.compose`) | Nur in Gmail selbst. |

**Vorteile:**
- Der Server sieht keine E-Mail-Texte.
- Die Hintergrundarbeit ist trotzdem möglich: Erkennen, Priorisieren, Erinnern.
- Externe Inhalte erreichen den Agenten nur als gekürzte, gekennzeichnete Daten und können keine Aktion auslösen; das ist bereits umgesetzt.

**Grenzen:**
- Ein Antwortentwurf entsteht erst, wenn ein Gerät den Vorgang öffnet, nicht vollautomatisch nachts.
- Wollen Sie später vollautomatische Entwürfe im Hintergrund, müsste der Server Texte kurzzeitig verarbeiten (nur im Arbeitsspeicher, ohne Speicherung). Das wäre eine eigene Freigabe.

## 3. Nächste Schritte (erst nach Ihrer Freigabe)
1. **Sie (etwa 10 Minuten, einmalig):** Google-Cloud-Projekt anlegen, OAuth-Zustimmungsbildschirm auf „Intern“ stellen, Rechte `gmail.metadata` und `gmail.compose`. Ich führe Schritt für Schritt durch. Schlüssel gehen nur in das sichere Formular.
2. **Claude:** Konnektor „email“ im Agenten bauen (nur Metadaten), dazu die Ansicht „E-Mail-Vorgänge“ und die Tests; dann Bereitstellung mit Freigabe.
3. Ergänzung der Datenschutzerklärung der Webseite. Das ist Ihre Entscheidung; ich kann einen Formulierungsvorschlag liefern, ohne Rechtsberatung.
