# Stripe – ausschließlich lesende Anbindung (vorbereitet ab 2.33)

Stand: 08.12.2026. **Code mit Attrappe getestet, nicht eingebunden, nicht bereitgestellt, keine Zugangsdaten.**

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
- Schlüssel nur als verschlüsseltes Geheimnis des Workers (`wrangler secret put STRIPE_LESEN`), nie im Repository, nie in Protokollen.

## Einrichtung später (nur mit Freigabe des Gründers)
1. Stripe-Dashboard › Entwickler › API-Schlüssel › „Eingeschränkten Schlüssel erstellen“; Name „Vivalink Management AI – nur lesen“;
   alle Rechte „Keine“, nur **Balance: Read**. Vor dem Anlegen die aktuellen Bezeichnungen im Dashboard prüfen.
2. Schlüssel als Geheimnis im Worker hinterlegen (durch Claude über den geschützten Weg, nie im Chat).
3. Agent-Version mit eingebundener Monatsabfrage bereitstellen (eigener PR, eigene Tests, Freigabe).
4. Widerruf jederzeit im Stripe-Dashboard („Schlüssel löschen“) – die Abfrage meldet dann „ungültig oder widerrufen“.

Code: `server/stripe-lesen.mjs`; Tests: `tests/anbindungen-233.spec.mjs`.
