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
| **B. Text einfügen** (gewählt am 03.12.2026, umgesetzt in App 2.25.0) | Sie kopieren in Gmail den Text der E-Mail und fügen ihn unter **Mehr › E-Mail-Antwort entwerfen** ein, optional mit Stichpunkten, was die Antwort sagen soll. Die KI schreibt einen **individuellen Entwurf**. Sie prüfen ihn, kopieren ihn zurück nach Gmail und senden selbst. | nur den Text, den Sie selbst einfügen, mit Platzhaltern statt E-Mail-Adressen, Telefonnummern, IBAN und Links | Individuell, Sie behalten die Kontrolle. Eingefügter Text und Entwurf werden **nicht gespeichert** und nicht synchronisiert; zur Formulierung gehen sie einmalig an die eigene KI-Gegenstelle. Ohne KI gibt es eine Vorlage mit Platzhaltern. Die App meldet Zahlen und Zusagen im Entwurf, die nicht aus der E-Mail oder Ihrer Vorgabe stammen. |
| C. Nachrichtentexte automatisch lesen | Recht `gmail.readonly` | den vollständigen Inhalt | **Nicht vorgesehen.** Mehr Datenzugriff; wäre eine eigene Entscheidung von Ihnen. Auch damit gäbe es kein Schreib- oder Senderecht. |

Umgesetzt: Weg B unter „Mehr › E-Mail-Antwort entwerfen“ (App 2.25.0, Tests `tests/maildraft.spec.mjs`). Geplant mit dem E-Mail-Baustein: Weg A am E-Mail-Vorgang.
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
1. In der App unter „Mehr › Hintergrund-Agent › Google verbinden“ tippen. Die Funktion ist gebaut und getestet (App 2.28.0, Agent 1.2.0). Sie erscheint, sobald der Agent mit den Worker-Secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` und `GOOGLE_KEY` bereitgestellt ist; das geschieht nur nach Freigabe.
2. Mit dem Geschäftskonto anmelden und „Kopfzeilen lesen“ erlauben.
3. Der Agent speichert den Zugang verschlüsselt (AES-GCM, Schlüssel `GOOGLE_KEY` nur als Worker-Secret). Er ist **nur** für dieses Postfach gültig. Hat der Zugang mehr Rechte als „Kopfzeilen lesen“, wird nichts gespeichert. „Trennen“ in der App widerruft die Berechtigung bei Google und löscht den gespeicherten Zugang. Scheitert der Widerruf, erscheint die Aufforderung, ihn selbst unter myaccount.google.com vorzunehmen.

**Teil C – optional, Admin-Konsole:** Falls der App-Zugriff Dritter in Ihrem Workspace eingeschränkt ist: admin.google.com › Sicherheit › Zugriffs- und Datenkontrolle › API-Steuerung › App-Zugriff verwalten. Dort die interne App „Vivalink Management AI“ als vertrauenswürdig eintragen.

**Widerruf jederzeit:** myaccount.google.com › Sicherheit › „Drittanbieter-Apps mit Kontozugriff“ › Vivalink Management AI › Zugriff entfernen. Zusätzlich gibt es den Not-Aus des Agenten.

**Prüfungen nach der Einrichtung (Claude, automatisch):**
- Der Zugang erlaubt nur `gmail.metadata`. Ein Versuch, einen Nachrichtentext zu lesen, wird von Google abgelehnt; das wird live geprüft.
- In der Datenbank des Agenten liegen keine Nachrichtentexte.
- Externe Inhalte sind gekennzeichnet und lösen keine Aktion aus.

**Hinweis zur Genauigkeit:** Die Bezeichnungen in der Google-Oberfläche ändern sich gelegentlich. Teil A ist am 07.12.2026 vom Gründer abgeschlossen (separates Projekt „Vivalink Management AI“, Nutzertyp Intern, kein Rechnungskonto, nur `gmail.metadata`, KI-Agenten-Kästchen aus).

## 5. Freigabe 07.12.2026 und Prüfung der offiziellen Google-Richtlinien

**Freigabe des Gründers (07.12.2026), verbindliche Bedingungen:** nur `gmail.metadata`, nur lesend; keine Nachrichtentexte oder Anhänge; kein Senden, Löschen oder Verändern von E-Mails, auch nicht bei späterer Erhöhung der Autonomiestufe; keine zusätzlichen Berechtigungen oder Kosten; keine Weitergabe von E-Mail-Metadaten an externe KI-Modelle; Zugangsdaten nur verschlüsselt; keine pauschale Vertrauensfreigabe im Workspace (Teil C) ohne Prüfung und Zustimmung; Not-Aus, Trennung und Widerruf vollständig testen. Freigaben 4 und 5 bleiben gesperrt.

**Umsetzung im Code (Agent 1.3.1):**
- `email.senden`, `email.loeschen` und `email.aendern` (Labels, Gelesen-Status, Archiv, Papierkorb, Weiterleitung) sind als **verboten** eingestuft; verwandte Schreibweisen (z. B. `gmail.modify`, `email.trash`, `gmail.forward`) erkennt eine Musterprüfung. Verbotene Aktionen lassen sich auf keiner Stufe freigeben (Tests `tests/richtlinie.spec.mjs`).
- Der Agent prüft beim Verbinden, dass Google **genau** `gmail.metadata` gewährt hat; sonst wird nichts gespeichert.
- Gmail wird nur mit `GET` und `format=metadata` (feste Kopfzeilen) abgefragt; der Test `tests/agent-email.spec.mjs` belegt, dass dabei **keine** Anfrage an die KI-Gegenstelle oder den Sync-Dienst geht, auch wenn deren Adressen gesetzt sind.
- In der App liegen E-Mail-Vorgänge nur im lokalen Zwischenspeicher des Agenten (nicht synchronisiert, nicht im KI-Chat). Ein Antwortentwurf nutzt nur feste Vorlagen; die KI erhält ausschließlich Text, den Sie selbst einfügen.
- `EIGENE_DOMAINS = "vivalink.me"` (freigegeben): eigene Absender werden nicht als Kundenanfrage eingeordnet.

**Prüfung der offiziellen Google-Seiten (07.12.2026, developers.google.com und support.google.com):**
- **KI-Agenten-Kästchen:** Es ist eine Selbstauskunft für Clients, die KI-Agenten, automatisierte Werkzeugausführung oder MCP darstellen; es gewährt keine zusätzlichen Rechte. Der Agent ist eine feste, regelbasierte Schnittstelle ohne KI → **deaktiviert lassen.**
- **`gmail.metadata`** gehört zu den eingeschränkten Bereichen. Für Apps mit Nutzertyp **Intern** ist keine Prüfung durch Google erforderlich.
- **Richtlinie zur eingeschränkten Nutzung (Limited Use)** gilt trotzdem: Daten nur für die sichtbare Funktion für den Nutzer, keine Weitergabe außer in den erlaubten Fällen, kein Training von KI-Modellen, kein Lesen durch Menschen außer mit Zustimmung bzw. aus Sicherheits- und Rechtsgründen. Die Umsetzung oben erfüllt das technisch. Google verlangt zusätzlich eine **Offenlegung**; sie steht hier und wird mit der nächsten App-Version im Agent-Bereich angezeigt (eigene Freigabe):

> Vivalink Management AI's use and transfer of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.
>
> Deutsch: Die Nutzung und Übertragung von Informationen, die Vivalink Management AI über Google-APIs erhält, entspricht der Google API Services User Data Policy einschließlich der Anforderungen zur eingeschränkten Nutzung.

**Testplan nach der Einrichtung (Gründer und Claude gemeinsam, Schritt für Schritt):**
1. Erster Abruf: nur Absender, Betreff, Datum, Labels; keine Texte.
2. Not-Aus ein → kein Abruf bei Google; Not-Aus aus → Abruf wieder möglich.
3. „Trennen“ in der App → Widerruf bei Google; Kontrolle unter myaccount.google.com, dass die App dort nicht mehr erscheint.
4. Widerruf von außen (myaccount) → der Agent meldet die Verbindung als ungültig und ruft nichts mehr ab.
5. Erneut verbinden für den Betrieb.
