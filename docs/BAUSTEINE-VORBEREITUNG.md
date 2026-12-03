# Nächste Bausteine: E-Mail, Instagram, Webseite, Kundenservice – Vorbereitung ohne Zugriffsrechte

Stand: 03.12.2026 · **Vorbereitet, nicht angebunden, nicht bereitgestellt.** Es wurden keine Zugänge angefordert. Es wurde nichts bei Google, Meta oder auf der Webseite eingerichtet. Der Worker `vivalink-agent` lädt den neuen Code noch nicht.

## 1. Was fertig ist (Code und Tests, `server/connectors.mjs`, `tests/konnektoren.spec.mjs`)

| Baustein | Fertig vorbereitet | Datenschutz und Sicherheit |
|---|---|---|
| **E-Mail (Google Workspace)** | Zustimmungsadresse, Zugangserneuerung, Abruf neuer Nachrichten im Posteingang, Einordnung, Vorgänge für die Warteschlange des Agenten | Nur das Recht **„Kopfzeilen lesen“** (`gmail.metadata`). Ein Zugang mit mehr Rechten wird abgelehnt. Nachrichtentext, Vorschau („snippet“) und Anhänge werden nie übernommen. Gespeichert werden nur: Absender-Domain (private Postfächer nur als „privates Postfach“), ein bereinigter Betreff (höchstens 80 Zeichen, ohne Adressen, Telefonnummern, Konto-, Kunden- und Rechnungsnummern, Links) und die Kategorie mit Frist. |
| **Instagram** (optional) | Nur Statistiken je Beitrag (Reichweite, Likes, Kommentare, Speicherungen, Teilen, Aufrufe) | Nur Leserechte. **Keine Veröffentlichung, keine Kommentare, keine Nachrichten** (Richtlinie vom 03.12.2026); der frühere Veröffentlichungsweg ist entfernt. Fehlende Werte bleiben leer und werden nie geschätzt. |
| **Webseite (Kontaktformular)** | Signierter Eingang (HMAC mit Zeitstempel, höchstens 5 Minuten alt), Spam-Feld, Einordnung | Der **Nachrichtentext wird nicht gespeichert**; er dient nur im Arbeitsspeicher der Einordnung. Gespeichert werden die Herkunft (Domain) und das bereinigte Thema. Gefälschte, veränderte oder alte Einsendungen werden abgewiesen. |
| **Kundenservice** | Gemeinsamer Eingangskorb aus E-Mail, Formular und Instagram: gleiche Anfrage aus mehreren Quellen = ein Fall, Fristen (überfällig, heute fällig, offen), Reihenfolge, Antwortgerüste je Kategorie | Die Antwortgerüste enthalten nur eine Struktur mit Platzhaltern, also keine erfundenen Zusagen, Preise oder Termine. Antworten sendet nur der Gründer selbst; die App bereitet sie vor. Instagram-Kommentare und -Nachrichten werden nicht gelesen. |

**Gemeinsame Regeln (bereits im Agenten, Baustein A):**
- Vorgänge aus externen Quellen tragen das Kennzeichen „extern“.
  - Sie lösen selbst **keine Aktion** aus.
  - Jede spätere Antwort braucht eine Freigabe, auch auf Stufe 4.
- Zahlungen sind nie möglich.
- Doppelte Vorgänge werden über einen festen Schlüssel je Nachricht bzw. Einsendung verhindert.
- Das Protokoll enthält keine Inhalte.

**Geprüft (9 Tests, nur Attrappen):**
- Es werden nur Kopfzeilen abgerufen; es gibt keine Suche, keinen Volltext und keine Anhänge.
- Keine Personendaten in Vorgängen und Protokoll.
- Anweisungen in Betreffzeilen bleiben Daten.
- Rechte-Prüfung des Google-Zugangs.
- Instagram: nur Statistiken; jede Aktion (Veröffentlichen, Kommentar, Nachricht, Folgen, Liken) wird abgelehnt; Zugang mit mehr Rechten wird abgelehnt.
- Formular-Abwehr (Signatur, Veränderung, Alter, Spam, Größe).
- Eingangskorb.
- Zusammenspiel mit der echten Agenten-Datenbank: keine Doppelung, und ein Lauf führt nichts aus.

## 2. Was Sie einrichten müssten (jeweils erst, wenn Sie den Baustein freigeben)

| Schritt | Dauer | Anleitung | Was danach Claude macht |
|---|---|---|---|
| **Google Teil A:** Cloud-Projekt „Intern“, Gmail-API, nur `gmail.metadata`, Web-Client mit Rückruf-Adresse des Agenten. **Kein Rechnungskonto.** | etwa 10 Min. | `docs/EMAIL-DATENSPARSAM.md`, Abschnitt 4 | Client-ID und Secret über das sichere Formular (nie im Chat). Danach den Rückruf-Endpunkt und „Google verbinden“ in der App bauen; Tests; Bereitstellung nur mit Freigabe. |
| **Meta-Entwickler-App** mit Instagram-Login (Business-Konto als Tester) | etwa 15 Min. | `docs/INSTAGRAM-AUTOMATIK.md` | Den Zugang über das sichere Formular entgegennehmen und die API-Version mit der aktuellen Meta-Dokumentation abgleichen. Vorher aktuelle Meta-Bedingungen prüfen. Nur Statistiken (`instagram_business_basic`, `instagram_business_manage_insights`); Veröffentlichen ist dauerhaft ausgeschlossen. |
| **Angaben zur neuen Webseite:** Plattform (z. B. Cloudflare, WordPress, Wix) und ob es ein Kontaktformular gibt | 2 Min. (Antwort im Chat) | – | Passende Weiterleitung mit Signatur. Die Webseite selbst wird nur nach Ihrer Freigabe geändert. |
| **Neues Cloudflare-Token** (nur für Worker-Bereitstellungen; das bisherige ist abgelaufen) | etwa 5 Min. | `docs/SYNCHRONISIERUNG.md` | Bereitstellung des erweiterten Agenten. Ohne Token läuft nichts Neues live; die bestehenden Worker laufen unverändert weiter. |

Kundenservice braucht keine eigene Einrichtung; er nutzt die drei Quellen oben.

**Aktuell nichts dringend:** Keiner dieser Schritte blockiert die laufenden Stränge (Finanzen, Fehlerbehebung, Antwortqualität II).

## 3. Offene Annahmen (vor der Einrichtung zu prüfen)

- **Gmail:** Mit dem Recht `gmail.metadata` erlaubt Google keine Suche (`q`). Der Abruf nutzt deshalb das Label „Posteingang“ und filtert nach Zeit. Ob Google bei diesem Recht eine Vorschau liefert, ist ohne echten Zugang nicht geprüft; sie wird in jedem Fall verworfen.
- **Instagram:** API-Adresse und Version (`graph.instagram.com/v23.0`) und die Namen der Kennzahlen sind Annahmen nach Stand Ende 2026. Sie werden bei der Einrichtung abgeglichen.
- **Kosten:** Gmail-API, Instagram-API und das Formular sind kostenlos. Der Agent läuft im kostenlosen Cloudflare-Tarif mit eigenen Tagesgrenzen.
- **Datenschutzerklärung der Webseite:** Die Verarbeitung von Kopfzeilen bzw. Formularangaben im Agenten sollte erwähnt werden. Das ist Ihre Entscheidung; auf Wunsch liefere ich einen Formulierungsvorschlag (keine Rechtsberatung).
