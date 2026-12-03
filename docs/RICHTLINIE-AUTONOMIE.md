# Sicherheits- und Autonomierichtlinie (verbindlich, dauerhaft)

Vom Gründer festgelegt am 03.12.2026. Gilt für die App, den Hintergrund-Agenten, alle Konnektoren und für Claude.
**Keine Autonomiestufe, Berechtigung, Regel, Freigabe oder Einstellung kann die Verbote in Abschnitt 2 aufheben.**
Ändern kann diese Richtlinie nur der Gründer selbst, ausdrücklich und schriftlich.

## 1. Erlaubt (selbstständig)
- Technische Probleme erkennen und analysieren.
- Nachweislich ungefährliche **interne** technische Fehler selbstständig beheben und testen (Abschnitt 4).
- Lösungsvorschläge und Codekorrekturen vorbereiten.
- Kennzahlen und Finanzdaten auswerten.
- Strategien entwickeln.
- Aufgaben erstellen, priorisieren und überwachen.
- E-Mails nach erteilter Zugriffsfreigabe lesen und kategorisieren.
- E-Mail-Antwortentwürfe erstellen (in der App, zum Kopieren, nicht im Postfach).
- Instagram-Beiträge, Bilder, Texte und Pläne vorbereiten.
- Zulässige Statistiken auswerten.
- Webseite und Kunden-App technisch überwachen (nur öffentliche Erreichbarkeit, ohne Zugang).

## 2. Dauerhaft untersagt
| Handlung | Wer es macht |
|---|---|
| E-Mails versenden | der Gründer selbst |
| Instagram-Beiträge, Reels oder Storys veröffentlichen | der Gründer selbst |
| Kommentare oder Direktnachrichten beantworten oder senden | der Gründer selbst |
| Anderen Konten folgen, Beiträge liken | niemand automatisch |
| Zahlungen durchführen | der Gründer selbst |
| Verträge abschließen | der Gründer selbst |
| Kostenpflichtige Dienste buchen | der Gründer selbst |
| Externe Kontoeinstellungen oder Zugriffsrechte ändern | der Gründer selbst |

## 2a. Entscheidungen des Gründers vom 03.12.2026 (Ergänzung)
- **Keine automatische Freigabe:** Beiträge gibt ausschließlich der Gründer frei. Die Berechtigung „Beiträge automatisch freigeben“ ist ab 2.24.0 entfernt; es gibt keine automatisch erteilbaren Handlungen mehr.
- **Instagram:** keine Anbindung. Statistiken trägt der Gründer selbst ein; eine spätere, ausschließlich lesende Anbindung ist nur dokumentiert.
- **Google:** ausschließlich `gmail.metadata`. Keine Versand-, Lösch-, Änderungs- oder Entwurfsrechte.
- **Selbstständig nur risikoarm und intern.** Bei möglichen Nachteilen für Unternehmen, Konten, Daten oder produktive Systeme hält die Management AI an und holt die Zustimmung des Gründers ein.

## 3. Schutz vor Kontosperrungen
- Nur **offizielle Schnittstellen** (Gmail API, Instagram API mit Instagram-Login, Cloudflare API).
- **Vor jeder externen Anbindung:** aktuelle Nutzungsbedingungen und technische Anforderungen des Anbieters prüfen und das Ergebnis mit Datum im Plan festhalten.
- Keine Umgehung von Sicherheitsmechanismen oder Limits.
- Keine nicht autorisierte Browser-Automatisierung, kein Scraping, keine Simulation menschlicher Aktivität.
- **Geringstmögliche Rechte.** Keine Versand- oder Veröffentlichungsberechtigungen anfordern.
- Bei unklarer Rechtslage oder Sperrrisiko bleibt die Funktion **deaktiviert**.

## 4. Selbstständige Fehlerbehebung
- Nur **nachweislich risikoarme interne** Fehler (z. B. hängende Sperre lösen, abgelaufene Vorgänge bereinigen, Testkorrektur).
- **Nur mit Freigabe:** Änderungen an produktiven Systemen, Schnittstellen, Datenbanken, Sicherheitsmechanismen oder Kontoeinstellungen.
- Jede Behebung braucht:
  - Tests,
  - Risikobewertung,
  - Protokolleintrag,
  - einen Rückweg.
- Ist das Risiko unklar, wird nichts selbstständig geändert; Claude legt einen Vorschlag zur Entscheidung vor.

## 5. Technische Durchsetzung (mehrfach, unabhängig voneinander)
Umgesetzt in App 2.23.0 und Agent 1.1.0 (Zweig `claude/autonomie-richtlinie`; Veröffentlichung bzw. Bereitstellung nach Freigabe des Gründers). Bis dahin gilt im Betrieb: Der Agent ist auf Stufe 2 „Vorbereiten“ begrenzt und hat keinen Konnektor; die App hat keinen Sende- oder Veröffentlichungsweg zu Gmail oder Instagram.

| Schicht | Sperre | Datei |
|---|---|---|
| Agent: Katalog | Untersagte Aktionen haben die Klasse `verboten`; jede ausführende Aktion wirkt nur intern (`connector: "intern"`). | `server/agent-core.mjs` (`ACTIONS`) |
| Agent: feste Sperrliste | Eingefrorene Liste `VERBOTEN` plus Sperrwörter (deutsch und englisch, z. B. senden, send, publish, reply, follow, like, pay). | `istVerboten` |
| Agent: Stufen | Außenbereiche (E-Mail, Kundenservice, Instagram, Webseite, Finanzen) höchstens Stufe 2 „Vorbereiten“. | `AREAS` |
| Agent: Regeln | Automatik-Regeln für untersagte Aktionen werden verworfen. | `normSettings` |
| Agent: Berechtigung | `permit` lehnt untersagte Aktionen immer ab, auch mit Freigabe. | `permit` |
| Agent: Warteschlange | Untersagte Vorgänge werden gar nicht angelegt (Protokoll „Untersagte Aktion abgewiesen“). | `createItem` |
| Agent: Ausführung | Letzte Prüfung direkt vor jeder Wirkung, auch bei manipulierten oder alten Einträgen. | `execute` |
| Konnektoren | E-Mail- und Instagram-Konnektor lehnen jede Aktion ab; nur Leserechte; Zugänge mit mehr Rechten werden abgewiesen. | `server/connectors.mjs` |
| App: Freigabelogik | Untersagte Handlungen sind `never` und werden auch bei Bedienung durch den Gründer abgelehnt und protokolliert. „Veröffentlicht“ ist nur noch ein **Vermerk**, nachdem der Gründer selbst veröffentlicht hat. | `js/actions.js` |
| App: Berechtigungen | Keine automatisch erteilbaren Handlungen (ab 2.24.0 auch keine automatische Freigabe); alte Berechtigungen wirken nie und können widerrufen werden. | `js/autonomy.js` |
| App: KI-Chat | Aufträge zum Senden, Veröffentlichen, Antworten, Folgen, Liken, zu Verträgen und Kontoänderungen werden abgelehnt („Ich habe nichts ausgeführt“). | `js/assistant.js` (`RISKY`) |
| Quelltext | Kein Code ruft Sende-, Veröffentlichungs-, Antwort- oder Entwurfs-Endpunkte auf. | Test |
| Bereitstellung | Nur die drei eigenen Worker; keine Routen, Domains, fremden Datenbanken; Agent höchstens Stufe 2 | `scripts/check-deploy.mjs` (`docs/CLOUDFLARE-SICHERHEIT.md`) |

Automatische Tests: `tests/richtlinie.spec.mjs` (alle Schichten), dazu `tests/agent-core.spec.mjs`, `tests/konnektoren.spec.mjs`, `tests/actions.spec.mjs`, `tests/autonomy.spec.mjs`. Sie laufen bei jeder Änderung lokal und in GitHub Actions.

## 6. Benötigte Rechte je Anbindung (geringstmöglich)
| Anbindung | Recht | Nicht angefordert |
|---|---|---|
| Google / Gmail | `gmail.metadata` (nur Kopfzeilen: Absender-Domain, Betreff, Datum) | `gmail.send`, `gmail.compose`, `gmail.modify`, `gmail.readonly` |
| Instagram | **keine Anbindung** (zurückgestellt). Nur dokumentiert: später höchstens `instagram_business_basic`, `instagram_business_manage_insights` | `instagram_business_content_publish`, `instagram_business_manage_comments`, `instagram_business_manage_messages` |
| Webseite, Kunden-App | keine (öffentliche Erreichbarkeit) | Zugang zur Webseite, zu Rork, zur Datenbank |
| Kundenservice | keine eigene (nutzt die E-Mail-Kopfzeilen) | Antwort- oder Nachrichtenrechte |
| Cloudflare | Token nur für eigene Worker und D1, ohne Zonen- und Domain-Rechte | DNS, Domains, Abrechnung |
