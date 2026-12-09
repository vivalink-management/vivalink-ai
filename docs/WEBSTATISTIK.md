# Webseiten-Besucherzahlen (Cloudflare Web Analytics) – ab App 2.34.0 / Agent 1.5.0 eingebunden

Stand: 08.12.2026. **Im Agenten und in der App eingebunden, mit Attrappen getestet; nicht bereitgestellt, keine Zugangsdaten.** Squarespace (`www.vivalink.me`) bleibt unberührt.

- Cloudflare Web Analytics ist kostenlos und arbeitet ohne Cookies. Abgefragt werden nur **Besuche und Seitenaufrufe je Tag**
  (Summen) – keine IP-Adressen, keine Einzelbesuche, keine Seitenpfade.
- Schnittstelle: offizielle GraphQL-Analytics-API, nur Abfragen (keine Änderungen), höchstens 31 Tage je Abfrage, einmal täglich vorgesehen.
- Ergebnis wird als Kennzahl „web“ (Besuche pro Woche, Quelle „cloudflare-web-analytics“) übernommen.
- Keine Änderung an Webseite, Domain oder DNS.

## Einrichtung später (nur mit Freigabe des Gründers) – Schritt für Schritt
Claude ändert nichts am Cloudflare-Konto, an der Webseite, an DNS oder an der Domain. Diese Schritte macht der Gründer selbst.
1. Im Cloudflare-Dashboard anmelden; **Analytics & Logs › Web Analytics** öffnen.
2. **Seite hinzufügen**: die Workers-Webseite (`vivalink-webseite…workers.dev`). Bei Seiten auf Cloudflare lässt sich die
   Messung oft automatisch einschalten; sonst zeigt Cloudflare ein kurzes Messskript zum Einbinden. Vorher prüfen, ob die
   Content-Security-Policy in `docs/webseite/_headers` das Skript erlaubt (sonst misst Cloudflare nichts). Squarespace
   (`www.vivalink.me`) bleibt bis Januar 2027 unberührt.
3. In der Seitenübersicht die **Seitenkennung** (`siteTag`, 32 Zeichen) notieren; die **Kontokennung** (Account ID,
   32 Zeichen) steht in der Kontoübersicht rechts.
4. **Profil › API-Tokens › Token erstellen › Benutzerdefiniertes Token**. Name „Vivalink Besucherstatistik – nur lesen“.
   Berechtigung: **Konto › Account Analytics › Lesen** – sonst nichts. Kontoressourcen: nur das eine Konto. Optional
   Ablaufdatum setzen. Token erstellen; Cloudflare zeigt es einmal an.
5. Token **nicht** in den Chat kopieren. Hinterlegen als Geheimnis `CF_WEB_TOKEN` beim Agenten; `CF_WEB_KONTO` und
   `CF_WEB_SEITE` als Einstellungen.
6. Agent 1.5.0 bereitstellen (eigene Freigabe; erst nach dem E-Mail-Stabilitätstest).
7. Prüfen: Nach dem nächsten Lauf (einmal täglich) unter **Mehr › Stripe und Besucherzahlen**. Meldet Cloudflare für alle Tage
   keinen einzigen Seitenaufruf, zeigt die App „keine Messwerte – Einrichtung prüfen“ statt „0 Besuche“ (Schritt 2/3 prüfen).
8. Widerruf jederzeit: Profil › API-Tokens › Token löschen. Der Agent sperrt dann den Abruf, bis ein neues Token hinterlegt ist.

## Prüfung gegen die Cloudflare-Dokumentation (08.12.2026)
developers.cloudflare.com ist aus der Entwicklungsumgebung nicht direkt abrufbar; geprüft über Suchauszüge der offiziellen
Seiten (Web Analytics FAQ und „High-level metrics“, GraphQL „Configure an Analytics API token“, „Confidence intervals“,
„GraphQL API inconsistent results“, Datensätze, Rate-Limits).

| Punkt | Ergebnis |
|---|---|
| Datensatz | `rumPageloadEventsAdaptiveGroups` unter `viewer.accounts(filter: {accountTag})` ist der Datensatz für Besuche und Seitenaufrufe. ✅ |
| Kennzahlen | `count` = Seitenaufrufe, `sum.visits` = Besuche. Ein **Besuch** ist ein Seitenaufruf, der von einer anderen Seite oder direkt kommt; ein Besuch kann mehrere Aufrufe haben. **Eindeutige Besucher (Personen) liefert Web Analytics nicht** – die App spricht daher von „Besuchen“; die alte Kennzahl heißt weiter „Website-Besucher“, zählt aber Besuche. |
| Stichproben | Cloudflare speichert jeden Messpunkt, wählt bei der **Abfrage** aber je nach Datenmenge eine Stichprobe und rechnet hoch. Werte können daher Schätzwerte sein und zwischen Abrufen leicht schwanken; tägliche Summen und kurze Zeiträume verringern das. Hinweis in der App ergänzt. Abfrage von Konfidenzintervallen wäre möglich, wird für eine kleine Seite aber nicht gebraucht. |
| Zeitzone | Die Dimension `date` ist ein Kalendertag von Cloudflare (UTC); Hinweis in der App ergänzt. |
| Zeitraum / Aufbewahrung | Abfrage höchstens 31 Tage zurück; ältere Tage hält der Agent selbst (400 Tage). Die genaue Aufbewahrungsdauer für Web Analytics war in den Auszügen nicht eindeutig – vor der Einrichtung einmal prüfen (Schritt 7). |
| Berechtigung | **Account › Account Analytics › Read** ist die vorgesehene Berechtigung der GraphQL-Analytics-API. ✅ |
| Kosten / Grenzen | Web Analytics ist kostenlos; GraphQL-Grenzen (Größenordnung 300 Abfragen je 5 Min.) bei einer Abfrage täglich weit unterschritten. ✅ |
| Fehlende Daten | Tage ohne Eintrag = 0 Besuche, als „ohne Eintrag“ markiert. **Neu:** Gibt es überhaupt keinen Messwert (z. B. falsche Seitenkennung – in Foren berichtet), wird nichts als 0 gewertet, keine Kennzahl übernommen und ein Hinweis „ohne Messwerte“ angezeigt. Veraltete Daten (> 3 Tage) gekennzeichnet. |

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
