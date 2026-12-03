# E-Mail-Anbindung (Google Workspace): datensparsame Lösung und Begrenzung auf ein Postfach

Stand: 02.12.2026 · **Nur Prüfung, nichts umgesetzt.** Die Speicherung und Verarbeitung von E-Mail-Inhalten auf dem Server ist **nicht** freigegeben.

## 1. Lässt sich der Zugang auf ein einziges Postfach begrenzen?

| Weg | Begrenzung auf ein Postfach | Bewertung |
|---|---|---|
| Dienstkonto mit **domainweiter Delegation** (bisheriger Vorschlag) | **Nein, nicht technisch.** Die Delegation gilt für alle Nutzer der Domain, die Begrenzung entsteht nur im Code. | **Nicht mehr empfohlen.** |
| **OAuth-App vom Typ „Intern“** (Google-Cloud-Projekt der eigenen Workspace-Organisation, kostenlos), einmalige Zustimmung durch das Geschäftspostfach | **Ja.** Der Zugang ist an genau das Konto gebunden, das zustimmt. Andere Postfächer sind damit nicht erreichbar. | **Empfohlen.** Interne Apps brauchen keine Google-Prüfung, und die Zugänge laufen nicht nach 7 Tagen ab (das gilt nur für externe Apps im Testmodus). Der Zugang lässt sich jederzeit im Google-Konto widerrufen. |

**Kleinste Rechte (Scopes)** – nach der Sicherheits- und Autonomierichtlinie vom 03.12.2026 (`docs/RICHTLINIE-AUTONOMIE.md`):
1. **`gmail.metadata`** – das **einzige** angeforderte Recht: nur Kopfzeilen (Absender, Betreff, Datum, Labels), **keine** Nachrichtentexte und Anhänge. Genügt für „neue Kundenanfrage“, Priorität und Fristen.
2. ~~`gmail.compose`~~ – **entfällt.** Antwortentwürfe entstehen in der App zum Kopieren; Sie fügen sie selbst in Gmail ein und senden selbst.
3. ~~`gmail.send`~~ – **dauerhaft ausgeschlossen.** E-Mails versendet nur der Gründer.

Ein Zugang mit mehr Rechten als `gmail.metadata` wird vom Agenten automatisch abgelehnt (getestet).

`gmail.readonly` (Nachrichtentexte) wird erst gebraucht, wenn Antworten inhaltlich vorbereitet werden sollen; siehe Abschnitt 2.

## 1a. Individuelle Antwortentwürfe trotz reiner Leserechte (Stand 03.12.2026)
Mit `gmail.metadata` sieht die Management AI nur **Absender-Domain, Betreff, Datum und Kennzeichen**, nie den Text. Für individuelle Entwürfe gibt es drei Wege. Keiner braucht ein Schreib-, Entwurfs- oder Senderecht.

| Weg | Wie | Was die KI sieht | Einschätzung |
|---|---|---|---|
| **A. Vorschlag aus Kopfzeilen** (automatisch) | Der Agent ordnet die E-Mail ein (Anfrage, Storno, Kooperation, Rechnung …). Die App schlägt ein passendes Antwortgerüst aus Playbook und FAQ vor, mit Platzhaltern statt erfundener Zusagen, Preise oder Termine. | Betreff, Kategorie, Absender-Domain | Schnell; noch nicht individuell. |
| **B. Text einfügen** (empfohlen) | Sie kopieren in Gmail den Text der E-Mail (oder nur die wichtigen Sätze) und fügen ihn in der App beim Vorgang ein. Die KI schreibt daraus einen **individuellen Entwurf** in Ihrem Stil (Playbook, Gedächtnis, Kennzahlen). Sie kopieren ihn zurück nach Gmail und senden selbst. | nur den Text, den Sie selbst einfügen | Individuell, Sie behalten die Kontrolle. Der eingefügte Text bleibt auf dem Gerät bzw. im verschlüsselten Tresor; zur Formulierung geht er einmalig an die eigene KI-Gegenstelle, die ihn nicht speichert. |
| C. Nachrichtentexte automatisch lesen | Recht `gmail.readonly` | den vollständigen Inhalt | **Nicht vorgesehen.** Mehr Datenzugriff; wäre eine eigene Entscheidung von Ihnen. Auch damit gäbe es kein Schreib- oder Senderecht. |

Heute schon möglich: Weg B über den KI-Chat (Text einfügen, „Antwort entwerfen“). Geplant mit dem E-Mail-Baustein: Wege A und B direkt am E-Mail-Vorgang, mit „Entwurf kopieren“.
**Hinweis zu iOS:** Ein direktes „Teilen“ aus der Gmail-App in die Management AI unterstützt iOS für Web-Apps nicht; deshalb Kopieren und Einfügen.

**Nie angefordert:**
- `gmail.send` (senden)
- `gmail.compose` (Entwürfe)
- `gmail.modify` (ändern, archivieren, Kennzeichen)
- `gmail.insert` und `gmail.labels`
- `gmail.settings.*` (Einstellungen)
- `https://mail.google.com/` (Vollzugriff, auch Löschen)

Der Agent lehnt jeden Zugang ab, der mehr als `gmail.metadata` enthält. Er ruft Gmail nur lesend ab (GET, `format=metadata`) und bezieht früher erteilte Rechte nicht ein (`include_granted_scopes=false`). Das ist getestet in `tests/richtlinie.spec.mjs`.

## 2. Datensparsame Verarbeitung (Vorschlag)

| Teil | Wo | Was wird gespeichert |
|---|---|---|
| **Hintergrund:** neue E-Mails erkennen, einordnen, priorisieren | Agent (Server), nur `gmail.metadata` | **Kein Nachrichtentext.** Je Vorgang nur: Gmail-Kennung, Absender-Domain, gekürzter Betreff (z. B. 80 Zeichen), Kategorie, Frist. Nach Erledigung gelöscht; das Protokoll enthält keine Inhalte. |
| **Inhalt lesen und Antwort entwerfen** | **Auf dem Gerät** (App, beim Öffnen des Vorgangs) | Der Text wird nur auf dem Gerät aus Gmail geladen und dort verarbeitet. Gespeichert wird er höchstens im Ende-zu-Ende verschlüsselten Tresor, nicht auf dem Server. Optional wertet die KI-Gegenstelle den Text aus, ohne ihn zu speichern; das ist schon heute so geregelt. |
| **Antwortentwurf** | App (Text zum Kopieren) | Nur auf dem Gerät bzw. im verschlüsselten Tresor. Kein Entwurf in Gmail, kein Versand durch die App. |

**Vorteile:**
- Der Server sieht keine E-Mail-Texte.
- Die Hintergrundarbeit ist trotzdem möglich: Erkennen, Priorisieren, Erinnern.
- Externe Inhalte erreichen den Agenten nur als gekürzte, gekennzeichnete Daten und können keine Aktion auslösen; das ist bereits umgesetzt.

**Grenzen:**
- Ein Antwortentwurf entsteht erst, wenn ein Gerät den Vorgang öffnet, nicht vollautomatisch nachts.
- Wollen Sie später vollautomatische Entwürfe im Hintergrund, müsste der Server Texte kurzzeitig verarbeiten (nur im Arbeitsspeicher, ohne Speicherung). Das wäre eine eigene Freigabe.

## 3. Nächste Schritte (erst nach Ihrer Freigabe)
1. **Sie (etwa 10 Minuten, einmalig):** Google-Cloud-Projekt anlegen, OAuth-Zustimmungsbildschirm auf „Intern“ stellen, nur das Recht `gmail.metadata`. Ich führe Schritt für Schritt durch. Schlüssel gehen nur in das sichere Formular.
2. **Claude:** Konnektor „email“ im Agenten bauen (nur Metadaten), dazu die Ansicht „E-Mail-Vorgänge“ und die Tests; dann Bereitstellung mit Freigabe.
3. Ergänzung der Datenschutzerklärung der Webseite. Das ist Ihre Entscheidung; ich kann einen Formulierungsvorschlag liefern, ohne Rechtsberatung.

## 4. Konkrete Einrichtung (vorbereitet, noch nicht ausführen – eigene Freigabe)

**Ziel:** Der Hintergrund-Agent darf für genau ein Postfach nur die Kopfzeilen lesen (`gmail.metadata`). Keine weiteren Rechte: kein Entwurfsrecht in Gmail, kein Senden, keine Nachrichtentexte auf dem Server.

**Teil A – Google Cloud (etwa 10 Minuten, am Mac oder iPad in Safari, als Administrator des Workspace):**
1. console.cloud.google.com öffnen und mit dem Geschäftskonto anmelden.
2. **Neues Projekt** anlegen, Name „vivalink-management-ai“, Organisation: Ihre Workspace-Domain.
   - **Kein Rechnungskonto verknüpfen.** Die Gmail-API ist kostenlos; ohne Rechnungskonto sind Kosten ausgeschlossen.
3. **APIs und Dienste › Bibliothek › „Gmail API“ › Aktivieren.**
4. **Google Auth Platform** (ältere Ansicht: „OAuth-Zustimmungsbildschirm“) einrichten:
   - Zielgruppe bzw. Nutzertyp: **Intern**. Nur Konten Ihrer Workspace-Organisation können zustimmen; es ist keine Prüfung durch Google nötig, und die Zugänge laufen nicht nach 7 Tagen ab.
   - App-Name „Vivalink Management AI“; Support- und Kontakt-E-Mail: Ihr Geschäftskonto.
   - Datenzugriff bzw. Bereiche: nur `https://www.googleapis.com/auth/gmail.metadata`.
5. **Clients › Client erstellen:**
   - Typ: **Webanwendung**.
   - Autorisierte Weiterleitungs-URI: `https://vivalink-agent.hidden-art-0326.workers.dev/v1/agent/google/rueckruf`
   - Danach erscheinen Client-ID und Client-Secret. **Nicht kopieren, nicht in den Chat.** Claude öffnet dafür das sichere Formular; die Werte landen nur als Worker-Secrets im Agenten.

**Teil B – einmalige Zustimmung (etwa 1 Minute, iPhone oder iPad):**
1. In der App unter „Mehr › Hintergrund-Agent › Google verbinden“ tippen. Diese Funktion kommt mit dem E-Mail-Baustein.
2. Mit dem Geschäftskonto anmelden und „Kopfzeilen lesen“ erlauben.
3. Der Agent speichert den Zugang verschlüsselt mit einem eigenen Schlüssel im Worker. Er ist **nur** für dieses Postfach gültig.

**Teil C – optional, Admin-Konsole:** Falls der App-Zugriff Dritter in Ihrem Workspace eingeschränkt ist: admin.google.com › Sicherheit › Zugriffs- und Datenkontrolle › API-Steuerung › App-Zugriff verwalten. Dort die interne App „Vivalink Management AI“ als vertrauenswürdig eintragen.

**Widerruf jederzeit:** myaccount.google.com › Sicherheit › „Drittanbieter-Apps mit Kontozugriff“ › Vivalink Management AI › Zugriff entfernen. Zusätzlich gibt es den Not-Aus des Agenten.

**Prüfungen nach der Einrichtung (Claude, automatisch):**
- Der Zugang erlaubt nur `gmail.metadata`. Ein Versuch, einen Nachrichtentext zu lesen, wird von Google abgelehnt; das wird live geprüft.
- In der Datenbank des Agenten liegen keine Nachrichtentexte.
- Externe Inhalte sind gekennzeichnet und lösen keine Aktion aus.

**Hinweis zur Genauigkeit:** Die Bezeichnungen in der Google-Oberfläche ändern sich gelegentlich. Diese Schritte entsprechen dem Stand von Ende 2026 laut Claude; die offizielle Dokumentation ließ sich aus dieser Umgebung nicht abrufen. Vor der Einrichtung gleicht Claude sie mit Ihnen Schritt für Schritt ab.
