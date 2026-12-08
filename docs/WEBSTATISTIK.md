# Webseiten-Besucherzahlen (Cloudflare Web Analytics) – vorbereitet ab 2.33

Stand: 08.12.2026. **Code mit Attrappe getestet, nicht eingebunden, nicht bereitgestellt, keine Zugangsdaten.**

- Cloudflare Web Analytics ist kostenlos und arbeitet ohne Cookies. Abgefragt werden nur **Besuche und Seitenaufrufe je Tag**
  (Summen) – keine IP-Adressen, keine Einzelbesuche, keine Seitenpfade.
- Schnittstelle: offizielle GraphQL-Analytics-API, nur Abfragen (keine Änderungen), höchstens 31 Tage je Abfrage, einmal täglich vorgesehen.
- Ergebnis wird als Kennzahl „web“ (Besuche pro Woche, Quelle „cloudflare-web-analytics“) übernommen.
- Keine Änderung an Webseite, Domain oder DNS.

## Einrichtung später (nur mit Freigabe des Gründers)
1. Cloudflare › Web Analytics › Seite `vivalink-webseite…workers.dev` hinzufügen (bei Workers-Seiten automatisch oder per
   Messskript; vor dem Einschalten prüfen, ob die Content-Security-Policy aus `docs/webseite/_headers` angepasst werden muss).
2. API-Token nur mit **Account › Account Analytics › Read**, beschränkt auf das eine Konto.
3. Token, Kontokennung und `siteTag` als Geheimnisse des Agenten hinterlegen; Agent-Version mit täglicher Abfrage bereitstellen (eigener PR, Freigabe).
4. Feldnamen der Abfrage einmal gegen die echte Schnittstelle prüfen (Hinweis im Code).

Code: `server/web-statistik.mjs`; Tests: `tests/anbindungen-233.spec.mjs`.
