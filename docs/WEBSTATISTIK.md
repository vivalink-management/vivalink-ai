# Webseiten-Besucherzahlen (Cloudflare Web Analytics) – ab App 2.34.0 / Agent 1.5.0 eingebunden

Stand: 08.12.2026. **Im Agenten und in der App eingebunden, mit Attrappen getestet; nicht bereitgestellt, keine Zugangsdaten.** Squarespace (`www.vivalink.me`) bleibt unberührt.

- Cloudflare Web Analytics ist kostenlos und arbeitet ohne Cookies. Abgefragt werden nur **Besuche und Seitenaufrufe je Tag**
  (Summen) – keine IP-Adressen, keine Einzelbesuche, keine Seitenpfade.
- Schnittstelle: offizielle GraphQL-Analytics-API, nur Abfragen (keine Änderungen), höchstens 31 Tage je Abfrage, einmal täglich vorgesehen.
- Ergebnis wird als Kennzahl „web“ (Besuche pro Woche, Quelle „cloudflare-web-analytics“) übernommen.
- Keine Änderung an Webseite, Domain oder DNS.

## Einrichtung später (nur mit Freigabe des Gründers)
1. Cloudflare › Web Analytics › Seite `vivalink-webseite…workers.dev` hinzufügen (bei Workers-Seiten automatisch oder per
   Messskript; vor dem Einschalten prüfen, ob die Content-Security-Policy aus `docs/webseite/_headers` angepasst werden muss).
2. API-Token nur mit **Account › Account Analytics › Read**, beschränkt auf das eine Konto.
3. Token als Geheimnis `CF_WEB_TOKEN`, Kontokennung `CF_WEB_KONTO` und `siteTag` `CF_WEB_SEITE` beim Agenten hinterlegen; Agent 1.5.0 bereitstellen (Freigabe).
4. Feldnamen der Abfrage einmal gegen die echte Schnittstelle prüfen (Hinweis im Code).

## Ablauf (Agent 1.5.0, App 2.34.0)
- Einmal täglich; erster Abruf 31 Tage bis gestern, danach nur die letzten 2 bekannten Tage bis gestern (Cloudflare ergänzt
  verzögert). Höchstens 400 Tageswerte gespeichert. Tage ohne Eintrag = 0 Besuche, als „leer“ markiert.
- Unvollständige Einrichtung → Störung „Einrichtung“ ohne Abruf; 401/403 → Sperre bis zur Änderung; Netz/429/5xx → Wartezeit.
- App: gestern, letzte 7 und 30 Tage mit Vergleich zum Zeitraum davor; Kennzahl „Website-Besucher“ nur aus vollständigen
  Wochen (Mo–So, alle 7 Tage vorhanden); Auffälligkeiten (Tag weit über/unter dem Schnitt der 4 Wochen davor, Woche ±50 %)
  **ohne erfundene Ursache**; Hinweis bei veralteten Daten (letzter vollständiger Tag älter als 3 Tage); Wochenbericht und
  Monatsrückblick. Mehr › „Stripe und Besucherzahlen“.

Code: `server/web-statistik.mjs`, `server/agent-daten.mjs`, `js/daten.js`; Tests: `tests/anbindungen-233.spec.mjs`,
`tests/agent-daten-150.spec.mjs`, `tests/daten-234.spec.mjs`.
