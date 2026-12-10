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
- Eine endgültige Bestätigung liefert die Webseiten-Prüfung des Agenten am Tag nach der Veröffentlichung: Der Sicherheitshinweis wird dann automatisch als erledigt markiert (ab Agent 1.5.1 vollständig: „http ohne Umleitung“ gilt auf `*.workers.dev` als durch die Browser-Vorgabe abgedeckt, siehe 3.4).

### 3.2 http → https

Auf `*.workers.dev` nicht einstellbar (Befund ist dort erwartet). Nach dem Domainwechsel in Cloudflare für die Domain
„Always Use HTTPS“ einschalten (Gründer, Teil des Domainwechsels). Die HSTS-Kopfzeile aus 3.1 sorgt zusätzlich dafür, dass
Browser nur noch https verwenden.

### 3.2a HSTS ist keine Umleitung; Lösung je Anbieter (ab Agent 1.5.2)

- **HSTS** (Kopfzeile `Strict-Transport-Security`) sagt dem Browser nach dem ersten HTTPS-Besuch, die Seite künftig nur noch
  über HTTPS aufzurufen. Die **Umleitung http → https** bringt Besucher, die `http://` eingeben, beim ersten Aufruf auf
  HTTPS. Beides sind getrennte Befunde mit getrennten Einstellungen; der Agent benennt sie seit 1.5.2 getrennt
  (vorher hieß der HSTS-Befund missverständlich „HTTPS wird nicht erzwungen“).
- **`_headers` wirkt nur bei Cloudflare Pages bzw. Workern mit statischen Dateien.** Der Agent erkennt den Anbieter aus der
  Antwort-Kopfzeile `server` bzw. `cf-ray` und schlägt passend vor:
  - **Squarespace:** Einstellungen › Website › SSL „Sicher“ (Umleitung) und „HSTS Secure“ (HSTS). Weitere
    Sicherheits-Kopfzeilen lassen sich bei Squarespace nicht setzen – eine `_headers`-Datei wirkt dort nicht.
  - **GitHub Pages:** „Enforce HTTPS“; eigene Kopfzeilen nicht möglich, CSP nur als `<meta>` (ohne `frame-ancestors`).
  - **Cloudflare (andere Seiten hinter Cloudflare):** Kopfzeilen über Rules › Transform Rules, HSTS unter SSL/TLS ›
    Edge-Zertifikate, Umleitung über „Always Use HTTPS“.
  - **Anbieter unbekannt:** alle Varianten mit Hinweis, welche wofür gilt.
- Der Agent ändert weder Webseite noch Domain, Squarespace oder DNS.

### 3.3 Inhalt

- In jede Seite im `<head>`: `<link rel="canonical" href="https://www.vivalink.me/<seite>">` – **erst mit dem Domainwechsel**
  einfügen (vorher würde die Vorschau auf die alte Squarespace-Seite verweisen; der Agent würde das als neue Hauptadresse melden).
- Vorschau-Daten für geteilte Links: `og:title`, `og:description`, `og:image`, `og:url` (gleiche Texte wie Titel/Beschreibung).
- `sitemap.xml` mit den fünf Seiten (`index`, `ueber-mich`, `kontakt`, `impressum`, `datenschutz`) und in `robots.txt`
  die Zeile `Sitemap: https://www.vivalink.me/sitemap.xml` – sinnvoll ebenfalls ab dem Domainwechsel.

## 3.4 Einordnung der sechs Sicherheitshinweise und drei Vorschläge (Prüfung 09.12.2026, nur lesend)

Live-Antwort der Vorschau-Adresse (`*.workers.dev`) über HTTPS: nur `content-type` und `server: cloudflare`, **keine**
Sicherheits-Kopfzeilen. Die Seite selbst: 5,4 KB, nur eigene Dateien (`styles.css`, `script.js`, Bilder unter `assets/`),
keine eingebetteten Skripte oder Stile, keine fremden Adressen – der CSP-Vorschlag aus 3.1 ist damit verträglich.

| # | Hinweis | Trifft zu? | Ursache | Risiko heute (`*.workers.dev`) | Wann beheben |
|---|---|---|---|---|---|
| 1 | HSTS fehlt (Browser merken sich „nur HTTPS“ nicht; ≠ Umleitung) | ja | A | **keins**: `.dev` steht vollständig auf der HSTS-Preload-Liste der Browser, Browser verwenden dort immer HTTPS | mit dem Domainwechsel (`.me` ist nicht vorgeladen) |
| 2 | Nosniff fehlt | ja | B | gering (nur eigene, korrekt ausgelieferte Dateien) | vor/mit Domainwechsel (`_headers`) |
| 3 | Einbettungsschutz fehlt | ja | B | gering (keine Formulare/Anmeldung auf der Seite; Clickjacking ohne Wirkung) | vor/mit Domainwechsel (`_headers`) |
| 4 | Referrer-Policy fehlt | ja | B | sehr gering (Browser-Standard ist bereits `strict-origin-when-cross-origin`) | vor/mit Domainwechsel (`_headers`) |
| 5 | CSP fehlt | ja | B | gering (keine Eingaben, keine fremden Skripte) – Schutz für spätere Erweiterungen | vor/mit Domainwechsel (`_headers`) |
| 6 | http ohne Umleitung | ja (laut Agent) | A | **keins** für Browser (wie 1); auf `workers.dev` nicht einstellbar | mit dem Domainwechsel („Always Use HTTPS“) |

- **Gemeinsame Ursachen:** A = keine HTTPS-Erzwingung (1 und 6 sind dieselbe Lücke); B = die Webseite sendet keine
  Sicherheits-Kopfzeilen (2–5 werden zusammen durch **eine** Datei `_headers` behoben, siehe 3.1, fertig unter `docs/webseite/_headers`).
- **Durch `workers.dev` bedingt:** 1 und 6 (nicht einstellbar und durch HSTS-Preload ohnehin abgedeckt). 2–5 sind nicht
  durch `workers.dev` bedingt, sondern fehlen in der Webseite selbst.
- **Einordnung durch den Agenten (korrigiert in Agent 1.5.1):** Vorher zählte er auf `.dev` auch 1 und 6 als Befund (6 statt
  4). Ab 1.5.1 werden sie dort als „durch die Browser-Vorgabe abgedeckt“ vermerkt und nach einem Wechsel auf eine andere
  Endung automatisch wieder geprüft. Alle Befunde stehen weiterhin in **einem** Vorgang (keine Doppelwarnungen); ändern sich
  die Befunde, ersetzt der Agent den Vorgang durch einen aktuellen, statt einen veralteten Titel stehen zu lassen.
- **Empfehlung (Vorschlag, Umsetzung nur durch den Gründer):** `_headers` aus `docs/webseite/_headers` in den Ordner der
  statischen Dateien legen und die Webseite neu veröffentlichen – jederzeit möglich, unabhängig vom Domainwechsel, Aufwand
  ca. 10 Minuten. Beim Domainwechsel zusätzlich für die Zone „Always Use HTTPS“ einschalten; HSTS ist dann über `_headers`
  bereits aktiv (erst ohne `preload` und ohne `includeSubDomains`, wie im Vorschlag).
- **Die drei Verbesserungsvorschläge** (kanonische Adresse, Vorschau-Daten, `sitemap.xml`) treffen zu und sind berechtigt.
  Kanonische Adresse und `og:url` erst mit der endgültigen Domain (sonst falsche Hauptadresse); `og:title`/`og:description`/
  `og:image` und `sitemap.xml` sind jederzeit möglich, die Sitemap-Adressen aber sinnvollerweise mit der endgültigen Domain.

## 4. Rückweg

- Adresse in der App leeren → keine Webseiten-Abrufe mehr.
- Agent 1.4.0 → 1.3.3: `wrangler versions deploy <1.3.3-Version>@100%` (docs/AGENT.md Abschnitt 9). 1.3.3 ignoriert die Einstellung;
  wird unter 1.3.3 eine Einstellung gespeichert, geht die Adresse verloren und muss nach der Rückkehr zu 1.4.0 neu eingetragen werden.
- E-Mail-Teil (`agent-email.mjs`, `connectors.mjs`) ist in 1.4.0 unverändert (automatisch geprüft).
