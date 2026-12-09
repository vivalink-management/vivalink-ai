# Stripe – ausschließlich lesende Anbindung (ab 2.33 vorbereitet, ab App 2.34.0 / Agent 1.5.0 eingebunden)

Stand: 08.12.2026. **Im Agenten (1.5.0) und in der App (2.34.0) eingebunden, mit Attrappen getestet; nicht bereitgestellt, keine Zugangsdaten.** Ohne Schlüssel ruft der Agent nichts ab und protokolliert nichts.

## Zweck
Monatssummen für den Monatsabschluss: Zahlungseingänge, Stripe-Gebühren, Erstattungen, Auszahlungen und das aktuelle
Guthaben – je Währung, ohne Einzelbuchungen und ohne Kundendaten.

## Sicherheit (Vorgaben des Gründers)
- Nur ein **eingeschränkter Schlüssel** (`rk_live_…`) mit **Leserecht „Balance“**; der Code lehnt vollständige
  Geheimschlüssel (`sk_…`) und veröffentlichbare Schlüssel (`pk_…`) ab.
- Nur `GET /v1/balance` und `GET /v1/balance_transactions` (im Code fest begrenzt). Keine Zahlungen, Erstattungen,
  Kunden-, Produkt- oder Kontoänderungen; keine Kundennamen, E-Mail-Adressen oder Kartendaten.
- Höchstens 10 Abrufe à 100 Buchungen je Monat; Ergebnis wird als „unvollständig“ markiert, falls mehr vorhanden sind.
- Kosten: keine (die Stripe-API ist für Kontoinhaber kostenlos).
- Schlüssel nur als verschlüsseltes Geheimnis des Workers (`wrangler secret put STRIPE_LESESCHLUESSEL`), nie im Repository, nie in Protokollen.

## Einrichtung (Aktivierung freigegeben 09.12.2026, zweistufig) – Schritt für Schritt
Claude legt keinen Schlüssel an, sieht ihn nie und verwendet ihn nicht selbst. Der Gründer erledigt nur die Schritte 1–7;
alles Weitere macht Claude. **Zweistufig:** Solange `STRIPE_AKTIV` in `server/agent-wrangler.toml` nicht `"1"` ist, prüft der
Agent mit dem Schlüssel nur dessen Berechtigungen (drei GET-Abrufe, nur HTTP-Status ausgewertet, keine Buchungsdaten).
1. Im Stripe-Dashboard anmelden (Live-Modus, nicht „Sandbox“/Testmodus).
2. **Entwickler › API-Schlüssel** öffnen und **„Eingeschränkten Schlüssel erstellen“** wählen (nicht „Geheimschlüssel“).
3. Falls Stripe fragt, wofür der Schlüssel ist: „Eigene Anwendung“ bzw. ohne vorgefertigte Rechtevorlage beginnen.
4. Name: „Vivalink Management AI – nur lesen“.
5. Alle Bereiche auf **Keine** lassen (Voreinstellung). Nur **Balance** (Kontostand, technisch `balance_read`) auf **Lesen** stellen.
   Dieses eine Recht deckt laut Stripe sowohl den Kontostand als auch die Liste der Saldobewegungen ab.
   Nichts auf „Schreiben“ stellen. „Balance Transaction Source“ wird **nicht** gebraucht.
6. Erstellen und die Bestätigung (Zwei-Faktor) abschließen. Stripe zeigt den Schlüssel (`rk_live_…`) einmal an.
7. Den Schlüssel **nicht** in den Chat, in E-Mails oder Notizen kopieren. Hinterlegen im **Cloudflare-Dashboard**:
   *Workers & Pages › vivalink-agent › Einstellungen › Variablen und Geheimnisse › Hinzufügen* → Typ **„Geheimnis“ (Secret)**,
   Name `STRIPE_LESESCHLUESSEL`, Wert einfügen, **Bereitstellen**. (Typ „Text“ wäre im Dashboard lesbar und würde bei der
   nächsten Bereitstellung überschrieben.) Danach Claude kurz Bescheid geben: „Stripe-Schlüssel hinterlegt“. Voraussetzung:
   Agent 1.5.0 ist bereitgestellt (ältere Versionen ignorieren den Schlüssel).
8. 🤖 **Berechtigungsprüfung** (automatisch beim nächsten Lauf, höchstens 15 Min.): `/v1/balance` und
   `/v1/balance_transactions` müssen 200 liefern, `/v1/products` muss 403 liefern (Stichprobe gegen zu weite Rechte; Produkte
   enthalten keine Personendaten). `sk_`/`pk_`-Schlüssel werden ohne Abruf abgelehnt. Ergebnis: App › **Mehr › Stripe und
   Besucherzahlen** („Schlüssel hinterlegt und geprüft: Leserecht vorhanden“) und Worker-Protokoll (nur Statuscodes).
   Bei zu weiten Rechten: Sicherheitsstörung, Sperre, Schlüssel in Stripe löschen und nach Schritt 1–7 neu anlegen.
   Grenze: Stripe bietet keine Abfrage aller Rechte eines Schlüssels; die Stichprobe ersetzt nicht Schritt 5.
9. 🤖 **Aktivierung** nach bestandener Prüfung und Bestätigung des Gründers: `STRIPE_AKTIV = "1"` (kleiner PR, Tests,
   Zusammenführung, `wrangler deploy`). Danach erscheinen nach dem nächsten Lauf die Summen des laufenden Monats und der drei
   Vormonate. Testmodus-Schlüssel (`rk_test_`) werden als Testmodus gekennzeichnet und nie übernommen.
   Zurück in den Prüfmodus: `STRIPE_AKTIV = "0"` und bereitstellen (gespeicherte Summen bleiben, es wird nichts mehr abgerufen).
   **Erledigt am 09.12.2026 (Agent 1.5.1):** Prüfung bestanden (App 18:47: „Schlüssel hinterlegt und geprüft: Leserecht
   vorhanden“; Schlüssel „nur lesen“, 1 Berechtigung Balance: Read). `STRIPE_AKTIV = "1"` steht in `server/agent-wrangler.toml`
   und wird bei **jeder** Bereitstellung übernommen; deshalb nur dort ändern, nicht im Cloudflare-Dashboard. Ein Test
   (`tests/agent-daten-150.spec.mjs`, „Konfiguration: Stripe-Schalter …“) schlägt fehl, falls der Wert versehentlich
   zurückgesetzt, doppelt eingetragen oder ein Schlüssel in die Datei geschrieben wird. Der erste Abruf erfolgt ab 1.5.1 im
   nächsten Lauf nach der Aktivierung (Moduswechsel macht die Aufgabe sofort fällig), danach alle 6 Stunden.
   Übernahme in die Finanzbuchungen weiterhin nur auf Knopfdruck des Gründers (Mehr › Stripe und Besucherzahlen › Monat).
10. Widerruf jederzeit: Stripe › Entwickler › API-Schlüssel › Schlüssel **löschen/sperren**. Der Agent meldet dann
    „ungültig oder widerrufen“ und versucht es mit demselben Schlüssel nicht erneut.

## Prüfung gegen die Stripe-Dokumentation (08.12.2026)
Die Seiten von docs.stripe.com sind aus der Entwicklungsumgebung nicht direkt abrufbar (Netzwerkfreigabe); geprüft wurde
über die Suchauszüge der offiziellen Seiten „Restricted API keys“, „API permissions reference“, „List all balance
transactions“, „Balance transaction types“, „Reporting categories“ und „Balance report“.

| Punkt | Ergebnis |
|---|---|
| Minimale Berechtigung | `balance_read` deckt `GET /v1/balance` und `GET /v1/balance_transactions` ab – genau die zwei Endpunkte des Codes. ✅ |
| Nur lesend | Code erlaubt nur diese zwei Pfade und nur GET; `sk_`/`pk_` werden abgelehnt. ✅ |
| Seitenweise Abfrage | `limit=100`, `starting_after` = letzte Kennung, Ende bei `has_more=false`; höchstens 10 Seiten, sonst „unvollständig“. ✅ |
| Beträge | Stripe liefert die kleinste Einheit. **Korrigiert:** Währungen ohne Nachkommastellen (z. B. JPY) und mit drei (z. B. KWD) werden jetzt richtig umgerechnet (vorher immer ÷ 100). Für Vivalink (EUR) ohne Auswirkung. |
| Monatsgrenzen / Zeitzone | `created` ist Unix-Zeit. **Korrigiert:** Monate werden jetzt nach deutscher Zeit abgegrenzt (MEZ/MESZ) statt nach UTC – eine Zahlung am 1. um 00:30 Uhr gehört damit zum neuen Monat, wie in der Buchhaltung. |
| Gebühren | Gebühren einer Zahlung stehen im Feld `fee`; eigene Gebührenbuchungen (`stripe_fee`, z. B. Radar/Billing) zählen zusätzlich als Gebühr. Keine Doppelzählung, weil `stripe_fee`-Buchungen `fee = 0` haben. ✅ |
| Erstattungen | `refund` und `payment_refund` (beide Berichtskategorie „refund“). ✅ |
| Auszahlungen | `payout` getrennt, kein Ertrag. ✅ |
| Verfügbar / ausstehend | Kontostand getrennt nach `available` und `pending` je Währung; Beträge bleiben „ausstehend“ bis zum Datum `available_on`. ✅ |
| Sonstiges | Streitfälle, Anpassungen, Fehlbuchungen (z. B. `charge_failure`) stehen unter „Sonstiges“ mit Vorzeichen, nicht in Umsätzen. ✅ |
| Doppelerfassung | Keine automatische Übernahme; feste Kennungen je Monat. ✅ |
| Fehlende Daten | Kein Schlüssel → keine Abfrage; veraltet > 26 Std. gekennzeichnet; unvollständige Monate nie übernehmbar. ✅ |

Rest-Unsicherheit: Die genaue Bezeichnung des Rechts im Dashboard kann abweichen (Stripe ändert Beschriftungen); maßgeblich
ist, dass nur „Balance“ bzw. `balance_read` auf Lesen steht. Bei einem Konto mit anderer Zeitzone als Deutschland weichen die
Monatsgrenzen um wenige Stunden von Stripe-Berichten ab.

## Ablauf im Agenten (1.5.0, `server/agent-daten.mjs`)
- Alle 6 Stunden: laufender Monat plus höchstens ein noch fehlender Vormonat (insgesamt 4 Monate). Abgeschlossene Monate
  werden nach dem ersten vollständigen Abruf nach Monatsende **nie erneut** abgefragt (Zwischenspeicher, 400 Tage).
- Kontostand (`/v1/balance`) nur für den laufenden Monat; **verfügbar** und **ausstehend** getrennt.
- Fehlerarten: `sk_`-Schlüssel → **Sicherheit** (kein einziger Abruf, Störung „dringend“); 401/403 → **Berechtigung**;
  beides sperrt den Abruf, bis sich der Schlüssel ändert (Fingerabdruck, kein Klartext) – keine Fehlversuche gegen das Konto.
  Netz, 429, HTTP 5xx → **vorübergehend**: Wartezeit 15 Min., 30 Min., 1, 2, 4, 6 Std.; ab 3 Fehlschlägen ein Hinweis.
  Erfolg erledigt beide Hinweise automatisch.
- `POST /v1/agent/daten` (nur Gerät des Gründers): nur Summen je Monat und Währung, keine Buchungen, kein Schlüssel.

## Fachliche Trennung in der App
| Größe | Bedeutung |
|---|---|
| Umsätze (brutto) | Zahlungseingänge (`charge`, `payment`) |
| Gebühren | Stripe-Gebühren der Buchungen und eigene Gebührenbuchungen |
| Erstattungen | an Kunden zurückgezahlt |
| Netto | Umsätze − Gebühren − Erstattungen |
| Auszahlungen | Umbuchung aufs Bankkonto – **kein Ertrag**, nicht zusätzlich zählen |
| Guthaben verfügbar / ausstehend | aktueller Stand bei Stripe (nicht monatsbezogen); ausstehend = noch nicht auszahlbar |

- **Schutz vor Doppelerfassung:** Stripe-Werte fließen nie automatisch in die Finanzen. Im Monatsabschluss stehen sie als
  Abgleich; Checklistenpunkt „Stripe-Umsätze mit erfassten Einnahmen abgleichen“. Übernahme als Finanzposten nur auf Wunsch,
  einmalig je Monat (feste Kennungen `fi-stripe-<Monat>-ein|geb|ers`), nur für abgeschlossene, vollständige Monate,
  **nie im Testmodus** (`rk_test_`). Hinweis, wenn im Monat schon Einnahmen erfasst sind.
- Veraltete Daten (> 26 Std. ohne Abruf), unvollständige Monate, weitere Währungen und Testmodus werden gekennzeichnet.
- Finanzanalyse: Gebührenquote, Vergleich Netto mit Vormonat, Erstattungsquote ab 10 %. Für das KI-Modell ohne Eurobeträge.

Code: `server/stripe-lesen.mjs`, `server/agent-daten.mjs`, `js/daten.js`; Tests: `tests/anbindungen-233.spec.mjs`,
`tests/agent-daten-150.spec.mjs`, `tests/daten-234.spec.mjs`.
