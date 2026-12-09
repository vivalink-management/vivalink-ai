# Webseite: Prüfung durch den Hintergrund-Agenten (ab Agent 1.4.0 / App 2.30.0)

Stand: 08.12.2026. **Vorbereitet und getestet, noch nicht bereitgestellt.** Bereitstellung erst nach dem Stabilitätstest der
Google-Verbindung und nur nach Freigabe des Gründers.

## 1. Was geprüft wird – und was nicht

Geprüft wird **ausschließlich die Adresse, die der Gründer in der App einträgt** (Hintergrund-Agent › Webseite).
Vorgesehen: `https://vivalink-webseite.hidden-art-0326.workers.dev/`. Die alte Squarespace-Seite `www.vivalink.me` wird bis
zum Domainwechsel **nicht** abgerufen und nicht überwacht.

| Prüfung | Wie oft | Abrufe | Ergebnis |
|---|---|---|---|
| Erreichbarkeit, HTTPS, Antwortzeit, Anbieter, unerwartete Weiterleitung | alle 3 Stunden (wie bisher) | 1 GET | Störung bzw. Hinweis, erledigt sich bei Behebung |
| Sicherheits-Kopfzeilen, http→https, gemischte Inhalte | täglich | in den 4 Grundabrufen | ein Hinweis mit fertigem Lösungsvorschlag |
| Inhalt/Technik: Titel, Beschreibung, Sprache, Viewport, kanonische Adresse, Vorschau-Daten (og:), Bilder ohne Alternativtext, robots.txt, sitemap.xml, Seitengröße | täglich | in den 4 Grundabrufen | ein Hinweis mit Vorschlägen |
| Defekte interne Links (höchstens 6 Pfade derselben Adresse) | täglich | ≤ 6 GET | Störung mit betroffenen Pfaden |
| Neue Hauptadresse erkannt (kanonische Adresse / og:url zeigt auf andere Domain) | täglich | – | **nur Vorschlag**, die Adresse in der App zu übernehmen |

- Nur `GET`, höchstens 10 Abrufe pro Tag für die Tagesprüfung; keine Formulare, keine Anmeldung, keine Last- oder Angriffstests.
- Gespeichert werden nur Codes, Zahlen und Pfade – **keine Seiteninhalte**.
- Der Agent **ändert weder Webseite noch Domain noch DNS**, auch nicht bei erkannter neuer Hauptadresse.
- Keine Kosten: alles innerhalb der bestehenden kostenlosen Grenzen des Workers `vivalink-agent`.

## 2. Domainwechsel ohne Neueinrichtung

Die Prüfung hängt an der **Einstellung** „Webseite“, nicht an einer festen Domain. Der interne Schlüssel bleibt `webseite`,
der Verlauf (Antwortzeiten, Störungen) bleibt erhalten. Beim Wechsel im Januar 2027 (Plan: `docs/DOMAINWECHSEL.md`):

1. Gründer stellt die Domain um (eigener, freigegebener Schritt; Claude ändert daran nichts).
2. In der App: Hintergrund-Agent › Webseite › Adresse `https://www.vivalink.me/` eintragen › „Adresse speichern“.
3. Die Änderung steht im Protokoll („Webseite: alt → neu“). Sonst ist nichts einzurichten.

Erkennt der Agent vorher, dass die Seite selbst eine andere Hauptadresse angibt, erscheint ein Vorschlag im Eingang – umgesetzt
wird er nur durch Schritt 2.

## 3. Vorbereitete Lösungen für die heutigen Befunde (Webseiten-Projekt, nicht diese App)

Befunde der lesenden Prüfung vom 08.12.2026 (Vorschau-Adresse): Antwort 200 in ca. 0,4 s, 5,4 KB; Sprache, Viewport,
Titel, Beschreibung und Alternativtexte vorhanden. Es fehlen: Sicherheits-Kopfzeilen, kanonische Adresse, Vorschau-Daten,
`sitemap.xml` (404). `http://` liefert die Seite ohne Weiterleitung.

### 3.1 Sicherheits-Kopfzeilen – Datei `_headers` im Ordner der statischen Dateien

```
/*
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
```

- Passt zur heutigen Seite: nur eigene Dateien (`styles.css`, `script.js`), keine eingebetteten Skripte/Stile, keine fremden Adressen.
- Kommen später fremde Inhalte dazu (Karten, Schriften, Formulardienst, Statistik), muss die `Content-Security-Policy` erweitert werden,
  sonst werden sie blockiert. Deshalb nach dem Einspielen jede Seite einmal im Browser öffnen.
- Fertige Datei zum Kopieren: `docs/webseite/_headers` (identisch mit dem Vorschlag des Agenten). Sie gehört in den Ordner, den `[assets] directory` in der `wrangler`-Konfiguration der Webseite nennt (meist `public/`), und wird mit der nächsten Veröffentlichung der Webseite wirksam.

**Wirksamkeit geprüft (08.12.2026, lesend und lokal, ohne Änderung an der Webseite):**
- Die Webseite läuft nach ihren öffentlichen Antworten als **Cloudflare Worker mit statischen Dateien (Workers Static Assets)**: `cache-control: public, max-age=0, must-revalidate`, `etag`, `/index` → 307 auf `/`, `/ueber-mich` ohne `.html` → 200, `/_headers` → 404. Das ist das typische Verhalten dieser Auslieferung.
- Nachstellung mit `wrangler dev` (4.168.0) in zwei Varianten:
  - nur statische Dateien: alle sechs Kopfzeilen kommen bei Startseite, Unterseiten, CSS, Weiterleitung und 404 an; die Datei `_headers` selbst wird nicht ausgeliefert (404);
  - statische Dateien mit eigenem Skript: Dateien erhalten die Kopfzeilen, **Antworten, die das Skript selbst erzeugt, nicht**.
- **Ergebnis:** Für die heutige Seite ist `_headers` wirksam. Nur falls die Webseite ein eigenes Worker-Skript hat, das Seiten selbst erzeugt (z. B. ein späteres Kontaktformular), müssen die Kopfzeilen dort zusätzlich gesetzt werden.
- Eine endgültige Bestätigung liefert die Webseiten-Prüfung des Agenten am Tag nach der Veröffentlichung: Der Sicherheitshinweis wird dann automatisch als erledigt markiert (bis auf „http ohne Umleitung“, das auf `*.workers.dev` erwartet ist).

### 3.2 http → https

Auf `*.workers.dev` nicht einstellbar (Befund ist dort erwartet). Nach dem Domainwechsel in Cloudflare für die Domain
„Always Use HTTPS“ einschalten (Gründer, Teil des Domainwechsels). Die HSTS-Kopfzeile aus 3.1 sorgt zusätzlich dafür, dass
Browser nur noch https verwenden.

### 3.3 Inhalt

- In jede Seite im `<head>`: `<link rel="canonical" href="https://www.vivalink.me/<seite>">` – **erst mit dem Domainwechsel**
  einfügen (vorher würde die Vorschau auf die alte Squarespace-Seite verweisen; der Agent würde das als neue Hauptadresse melden).
- Vorschau-Daten für geteilte Links: `og:title`, `og:description`, `og:image`, `og:url` (gleiche Texte wie Titel/Beschreibung).
- `sitemap.xml` mit den fünf Seiten (`index`, `ueber-mich`, `kontakt`, `impressum`, `datenschutz`) und in `robots.txt`
  die Zeile `Sitemap: https://www.vivalink.me/sitemap.xml` – sinnvoll ebenfalls ab dem Domainwechsel.

## 4. Rückweg

- Adresse in der App leeren → keine Webseiten-Abrufe mehr.
- Agent 1.4.0 → 1.3.3: `wrangler versions deploy <1.3.3-Version>@100%` (docs/AGENT.md Abschnitt 9). 1.3.3 ignoriert die Einstellung;
  wird unter 1.3.3 eine Einstellung gespeichert, geht die Adresse verloren und muss nach der Rückkehr zu 1.4.0 neu eingetragen werden.
- E-Mail-Teil (`agent-email.mjs`, `connectors.mjs`) ist in 1.4.0 unverändert (automatisch geprüft).
