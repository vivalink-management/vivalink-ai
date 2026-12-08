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

## Einrichtung später (nur mit Freigabe des Gründers)
1. Stripe-Dashboard › Entwickler › API-Schlüssel › „Eingeschränkten Schlüssel erstellen“; Name „Vivalink Management AI – nur lesen“;
   alle Rechte „Keine“, nur **Balance: Read**. Vor dem Anlegen die aktuellen Bezeichnungen im Dashboard prüfen.
2. Schlüssel als Geheimnis im Worker hinterlegen (durch Claude über den geschützten Weg, nie im Chat).
3. Agent 1.5.0 bereitstellen (Freigabe; erst nach dem E-Mail-Stabilitätstest, gleicher Worker).
4. Widerruf jederzeit im Stripe-Dashboard („Schlüssel löschen“) – die Abfrage meldet dann „ungültig oder widerrufen“.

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
