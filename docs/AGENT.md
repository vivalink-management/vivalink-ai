# Hintergrund-Agent „vivalink-agent“ (Baustein A) – Architektur

Stand: 02.12.2026 · **bereitgestellt nach Freigabe des Gründers** (Worker-Version 45d554c8, D1 `vivalink-agent` im EU-Rechtsraum) · App 2.19.0 · Stufen serverseitig auf höchstens 2 (Beobachten, Vorbereiten) begrenzt · bedienbar nur mit dem Tresor des Gründers (`AGENT_OWNER`)

## 1. Zweck
Der Agent arbeitet rund um die Uhr im Hintergrund, auch wenn iPhone und iPad ausgeschaltet sind:
- Er prüft zeitgesteuert.
- Er erkennt notwendige Maßnahmen, priorisiert sie und legt sie in einer Freigabe-Warteschlange („Eingang“) vor.
- Er führt nur aus, was der Gründer freigegeben oder per Regel ausdrücklich erlaubt hat.

Erster Anwendungsfall ist der tägliche technische Gesundheitscheck. E-Mail, Webseite, Instagram, Kundenservice und Finanzen werden später als Anbindungen („Konnektoren“) angeschlossen.

## 2. Aufbau

```
iPhone / iPad (App)                         Cloudflare (kostenloser Tarif)
┌───────────────────────┐   HTTPS, nur     ┌──────────────────────────────────────────────┐
│ Mehr › Hintergrund-   │   eigene App     │ Worker vivalink-agent  (Zeitplan alle 15 min) │
│ Agent: Eingang,       │ ───────────────► │  agent-core.mjs: Berechtigung, Warteschlange, │
│ Stufen, Not-Aus,      │   Zugang =        │  Aufgaben, Ausführung, Kontingente, Protokoll │
│ Protokoll; Befund     │   Tresor-Zugang   │  ├─ D1 „vivalink-agent“ (eigene Datenbank)    │
│ auf der Startseite    │   der Synchroni-  │  └─ D1 „vivalink-sync“ NUR LESEN: Gerätezugang│
└───────────────────────┘   sierung         │     prüfen (Hash-Vergleich), sonst nichts     │
                                            └──────────────────────────────────────────────┘
GitHub Actions „Wächter“ (alle 3 h) ── öffentliche Statusabfrage ──► Störung → E-Mail an den Gründer
Claude-Aufgaben (Störungsprüfung) ── wie bisher über die App-Meldungen; der Agent ist zusätzlich gemeldet, wenn er stillsteht
```

**Dateien:**
- `server/agent-core.mjs`: Logik.
- `server/agent-store.mjs`: Speicher und Gerätezugang, nur lesend.
- `server/agent-worker.js`: Worker.
- `server/agent-wrangler.toml`: Konfiguration.
- `js/agent.js`: App.
- `.github/workflows/agent-waechter.yml`: Wächter.

## 3. Sicherheit

| Anforderung | Umsetzung |
|---|---|
| Unberechtigter Zugriff | **Nur der Tresor des Gründers** (Worker-Secret `AGENT_OWNER`, Prüfsumme der Tresor-Kennung; ohne Eintrag wird jede Bedienung abgelehnt – den Synchronisierungs-Server kann jeder erreichen und einen eigenen Tresor anlegen, ein gültiger Tresor allein genügt daher nicht). Die Zuordnung geschieht automatisch: Die App übermittelt die Prüfsumme über das geschützte Aufgaben-Postfach. Zusätzlich gekoppelte Geräte: Tresor-Kennung und -Zugang der Synchronisierung, geprüft als Hash und nur lesend. Gesperrte Tresore werden abgewiesen. 30 Fehlversuche je Absender in 10 Minuten → 429. Browser: nur die eigene App-Adresse (CORS/Origin), sonst 403. Ohne Herkunft ist nur die öffentliche Statusabfrage erreichbar. Diese liefert keine Unternehmensdaten. |
| Verschlüsselung unverändert | Der Tresor bleibt Ende-zu-Ende verschlüsselt. Der Agent liest aus der Synchronisierungs-Datenbank ausschließlich den Hash eines Tresor-Eintrags (`readOnlyVault`, nur `SELECT` auf `v:<id>`) und schreibt dort nie. |
| Trennung lesen / vorbereiten / ausführen | Abschließende Aktionsliste. Jede Aktion hat genau eine Klasse: `lesen`, `vorbereiten`, `ausfuehren` oder `verboten` (z. B. Zahlungen). Eine einzige Prüfstelle `permit()` entscheidet. |
| Autonomiestufen je Bereich | 0 Aus · 1 Beobachten · 2 Vorbereiten · 3 Ausführen nach Freigabe · 4 selbstständig nach Regel. Obergrenzen: Finanzen und Webseite höchstens 3, Management 3. Standard: höchstens 2. |
| Manipulation über externe Inhalte | Externe Texte werden nur als gekennzeichnete, bereinigte Daten gespeichert (`externText`: Steuer- und Richtungszeichen entfernt, gekürzt). Sie können keine Aktion auswählen oder auslösen. Vorgänge aus externen Quellen brauchen immer eine Freigabe, auch auf Stufe 4. Die App zeigt sie nur als Text an. |
| Freigabe gilt genau dem Gezeigten | Prüfsumme über Aktion, Ziel und Text. Wurde der Inhalt geändert, wird die Freigabe abgewiesen (409). |
| Doppelte Aktionen | Schlüssel je Vorgang („idem“): Ein offener Vorgang entsteht nur einmal. Statuswechsel erfolgen nur aus dem erwarteten Status. Der Ausführungsvermerk wird vor der Wirkung gesetzt. Ein fehlgeschlagener Versuch wird verzögert wiederholt, höchstens 3-mal, danach Status „fehler“. |
| Endlosschleifen | Sperre je Lauf (10 Minuten). Höchstens 10 Ausführungen und 20 neue Vorgänge je Lauf, 50 Ausführungen und 100 Vorgänge je Tag. Aktionen erzeugen keine Aufgaben. Eine Aufgabe mit 5 Fehlschlägen in Folge wird angehalten und gemeldet. Manuelle Läufe: höchstens 6 pro Stunde. |
| Unbeabsichtigte Änderungen | Einstellungen nur mit Versionsprüfung (zwei Geräte überschreiben sich nicht). Das Erhöhen auf Stufe 3 oder 4 und das Wiedereinschalten nach dem Not-Aus verlangen eine Bestätigung. Der Not-Aus selbst braucht einen Fingertipp. Jede Änderung wird mit vorher → nachher protokolliert. |
| Zentraler Not-Aus | In der App (ein Fingertipp) und auf dem Server (`AGENT_AUS = "1"`). Danach laufen keine Aufgaben und keine Aktionen mehr; der Herzschlag bleibt zur Überwachung. |
| Protokoll | Jede Anlage, Entscheidung (wer, wann), Ausführung (über Freigabe oder Regel), Verweigerung, Einstellung und Aufgabe wird protokolliert. Ohne Geheimnisse und ohne Inhalte externer Nachrichten; 180 Tage. |

## 4. Kostenlose Kontingente

| | Kostenloser Tarif | Verbrauch des Agenten |
|---|---|---|
| Worker-Anfragen | 100.000/Tag | rund 96 Läufe/Tag + Aufrufe der App; eigene Grenze 20.000 |
| D1 geschriebene Zeilen | 100.000/Tag | rund 10 je Lauf; eigene Grenze 20.000 |
| Unteranfragen | 50 je Aufruf | höchstens 30 je Lauf (Gesundheitscheck: 5) |
| Zeitpläne (Cron) | 5 je Konto | +1 |

Der Agent zählt mit. Ab 80 % der eigenen Grenze legt er einen Hinweis an, darüber führt er nur noch die Selbstprüfung aus. Es fallen keine Kosten an.

## 5. Selbstüberwachung
- **Herzschlag:** Jeder Lauf wird vermerkt.
- **Selbstprüfung bei jedem Lauf:** Kontingente, angehaltene Aufgaben, freigegebene Vorgänge, die länger als 1 Stunde nicht ausgeführt wurden.
- **App:** Kommt seit 2 Stunden kein Lauf, erscheint der Befund „arbeitet nicht“, und die Störung wird automatisch an Claude gemeldet.
- **Wächter in GitHub Actions** (alle 3 Stunden, unabhängig von den Geräten): Ist der Agent nicht erreichbar oder läuft nicht, schlägt der Lauf fehl, und GitHub schickt eine E-Mail.

## 6. Täglicher Gesundheitscheck (erster Anwendungsfall)
Läuft täglich ab 4 Uhr UTC; die Uhrzeit ist einstellbar. Er prüft:
- die veröffentlichte App: erreichbar, Version in `core.js`, `sw.js` und `index.html` einheitlich;
- den Synchronisierungs-Server;
- die KI-Gegenstelle.

Probleme werden zu priorisierten Vorgängen mit Empfehlung, ohne Doppelungen. Ist ein Problem behoben, wird der Vorgang automatisch „erledigt“. Die Kennzahl-Schnittstelle der Verwaltung wird bewusst **nicht** abgefragt, damit der Parallelbetrieb unberührt bleibt.

### 6a. Erreichbarkeit von Webseite und Kunden-App (ab Agent 1.2.0)
- Alle 3 Stunden ein einfacher Abruf (GET) je Adresse, ohne Anmeldung. Der Agent ändert dort nichts; er hat keinen Zugang.
- Adressen nur über `UEBERWACHUNG` (ab 08.12.2026 als Worker-Secret, nicht in `agent-wrangler.toml`, weil das Repository öffentlich ist), Inhalt legt der Gründer fest: `Webseite=https://…,Kunden-App=https://…` (höchstens 4, nur HTTPS, keine Zugangsdaten, keine Schlüssel in der Adresse). Leer = keine Abrufe.
- Störung „Nicht erreichbar: <Name>“ erst nach 2 Fehlschlägen in Folge; erledigt erst nach einer wieder erfolgreichen Prüfung (Statuscode und Antwortzeit im Grund).
- Gespeichert werden nur Status, Antwortzeit, Fehlerzahl und ein Fingerabdruck des Inhalts (zur Anzeige „zuletzt geändert“), nie der Inhalt selbst.
- Not-Aus und Stufe „Aus“ (Technik) verhindern die Abrufe. Tests: `tests/agent-ueberwachung.spec.mjs`.
- **Ausbau (vor der Bereitstellung):**
  - **Art der Störung:** `https` (auch Cloudflare-Status 525/526), `dns`, `zeit`, `server` (5xx), `seite` (4xx), `netz`. Jede Art hat eine eigene Empfehlung.
  - **Anbieter:** aus der öffentlichen Kopfzeile `server` (Squarespace, Cloudflare, GitHub Pages). Ein Wechsel ergibt einmalig den Hinweis „Anbieterwechsel erkannt“ (Stufe 1, keine Störung, nicht in `/health`).
  - **Langsam:** über 3 Sekunden **und** mehr als das Dreifache des eigenen gleitenden Mittels (ab 3 Messungen), 2× in Folge. Meldung Stufe 1; erledigt, sobald es wieder normal ist.
  - **Fremde Weiterleitung:** Die Adresse endet auf einer anderen Domain (`www.` zählt nicht als fremd). Meldung Stufe 2, gespeichert nur der Hostname.
- **Für den Domainwechsel** (`docs/DOMAINWECHSEL.md`):
  - Beispiel: `UEBERWACHUNG = "Webseite=https://www.vivalink.me/,Neue Webseite=https://vivalink-webseite.hidden-art-0326.workers.dev/,Kunden-App=https://…"`.
  - Die Kunden-App-Adresse nennt der Gründer.
  - Das Setzen der Variable ist eine Aktivierung und braucht Freigabe.

**Vorprüfung vor dem Einschalten (nur lesend):** GitHub-Ablauf „Überwachung-Vorprüfung“ (`scripts/ueberwachung-probe.mjs`, nur auf Anforderung). Er führt den unveränderten Prüfcode des Agenten dreimal gegen die geplanten Adressen aus und zeigt Status, Antwortzeit, Anbieter und die Meldungen, die der Agent anlegen würde – ohne Seiteninhalte. Bestanden heißt: alle erreichbar, keine Meldung. Erst danach trägt der Gründer die Adressen in `UEBERWACHUNG` ein (Bereitstellung nur mit Freigabe). Grenze: Der Agent ruft aus dem Cloudflare-Netz ab, die Vorprüfung aus dem GitHub-Netz; ein Anbieter kann beide unterschiedlich behandeln. Deshalb nach dem Einschalten den ersten Lauf in der App prüfen.

**Geplante Ziele (vom Gründer genannt, 07.12.2026):** genau 4, das ist die Obergrenze `WEB_MAX`.

| Name | Was | Hinweis |
|---|---|---|
| Webseite | heutige Webseite (Squarespace), `www.vivalink.me` | bleibt nach dem Domainwechsel dieselbe Adresse; der Agent meldet dann einmalig „Anbieterwechsel“ |
| Neue Webseite | künftige Webseite (Cloudflare Worker, Vorschauadresse) | nach dem Wechsel entbehrlich; der Platz wird frei |
| Vivalink Link | Seite für E-Mail-Bestätigung und Passwortzurücksetzung | **nicht** die Kunden-App; nur Abruf der Startseite, keine Formulare, keine Links aus E-Mails |
| Vivalink Admin | Verwaltungsoberfläche | nur Abruf der öffentlichen Startseite/Anmeldeseite, **keine Anmeldung** |

- Alle vier: nur GET, alle 3 Stunden, ohne Zugang, ohne Formulare, ohne Cookies; gespeichert werden nur Status, Antwortzeit, Anbieter und ein Fingerabdruck.
- **Adressen nicht ins öffentliche Repository:** Beim Einschalten wird `UEBERWACHUNG` als **Worker-Secret** gesetzt (`wrangler secret put UEBERWACHUNG`), und die leere Variable wird aus `agent-wrangler.toml` entfernt (Cloudflare erlaubt denselben Namen nicht doppelt). Der vollständige Wert liegt im privaten Repository (`vivalink-verwaltung-intern/ueberwachung/ZIELE.md`).
- Vorprüfung: öffentliche Adressen per Eingabe, interne über das Repository-Secret `UEBERWACHUNG_PROBE`; die Ausgabe enthält nur Namen.

**Supabase-Verfügbarkeit (ab Agent 1.3.0, nicht aktiviert):**
- Zusätzliches Ziel „Supabase (Server der Apps)“ über die Worker-Variable `SUPABASE_PRUEFADRESSE`, außerhalb der 4 Web-Adressen.
- Erlaubt ist nur `https://<projekt>.supabase.co/functions/v1/…`, ohne Zugangsdaten, ohne Parameter. Vorgesehen ist die öffentliche Versionsadresse der Verwaltungsanbindung (`…/management-kpis/version`), die ohne Schlüssel mit 200 antwortet und keine Kundendaten enthält.
- Gleicher Takt und gleiche Regeln wie oben (alle 3 Stunden, nur GET, Störung nach 2 Fehlschlägen). Die Störung verweist zusätzlich auf status.supabase.com und nennt die betroffenen Apps und den Verwaltungsbereich.
- Prüft nur, ob das Supabase-Projekt antwortet; keine Datenbankabfrage, kein Schlüssel. Tests: `tests/agent-appstore.spec.mjs`.

### 6c. Native Kunden-Apps (iOS/Swift, Android/Kotlin) – Möglichkeiten (Analyse 07.12.2026, nichts eingerichtet)
Eine App auf den Geräten der Kunden lässt sich von außen nicht „aufrufen“ wie eine Webseite. Sicher und lesend überwachbar ist, **ob sie erreichbar und lauffähig ist**:

| Möglichkeit | Was sie zeigt | Zugang / Kosten | Bewertung |
|---|---|---|---|
| A. **Server, von denen die Apps abhängen** (Supabase-Projekt, ggf. weitere Dienste) | Ausfall des Backends = Apps funktionieren nicht | ohne Zugang; die öffentliche Versionsadresse der Edge Function antwortet ohne Schlüssel mit 200 | **empfohlen**; umgesetzt in 1.3.0 (siehe 6a) |
| B. **E-Mails von Apple und Google einordnen** (App-Prüfung abgelehnt, Richtlinienhinweis, Zahlungs-/Vertragsthemen) | Störungen im Store-Betrieb | über den geplanten E-Mail-Baustein (nur Kopfzeilen), **keine neuen Rechte** | **empfohlen**, sobald Google verbunden ist |
| C. **iOS: Apple „iTunes Search API“** (öffentlich, ohne Zugang) | ob die App im App Store auffindbar ist, aktuelle Version, Bewertungsdurchschnitt | ohne Zugang, kostenlos; braucht die App-Store-ID oder Bundle-ID | **geeignet**; kleine Agent-Erweiterung |
| D. Android: Google Play Developer Reporting API | Absturz- und „reagiert nicht“-Raten | Dienstkonto mit Lesezugriff in der Play Console (kostenlos, aber **neuer Zugang**) | erst später und nur mit Ihrer Entscheidung |
| E. App Store Connect API | Prüfstatus, Absturzberichte | API-Schlüssel mit Teamrolle (breiter als nötig) | **nicht empfohlen** |
| ✗ Inhalte der Play-Store-Seite auslesen | – | keine offizielle Schnittstelle | **ausgeschlossen** (Richtlinie) |

Keine dieser Möglichkeiten meldet sich an, sendet Formulare, bucht oder ändert Kundendaten.

**Umgesetzt in Agent 1.3.0 (Freigabe der Funktionen 07.12.2026; Bereitstellung und Einträge nur mit gesonderter Freigabe):** A, B und C. D und E nicht (der Gründer verzichtet vorerst auf Zugänge zu Google Play und App Store Connect).

**C – iOS-App im App Store (`APPSTORE_IOS`, `APPSTORE_LAND`):**
- Aufgabe „appstore“ (Technik, Beobachten), einmal täglich ein GET an `https://itunes.apple.com/lookup?id=…` bzw. `?bundleId=…` mit `country` (Standard `de`). Öffentliche Schnittstelle von Apple, ohne Schlüssel, kostenlos.
- `APPSTORE_IOS`: numerische App-ID (6–12 Ziffern) oder Bundle-ID; alles andere wird ignoriert. Leer = kein Abruf, kein Protokolleintrag.
- Gespeichert: nur Version, Datum der Version, Bewertungsschnitt und -anzahl (`appstore:ios`), angezeigt im Status.
- Meldungen:
  - „iOS-App im App Store nicht auffindbar“ (Stufe 3) erst nach 2 Abfragen in Folge mit Antwort „0 Treffer“; erledigt, sobald sie wieder gefunden wird.
  - Antwortet Apple nicht oder drosselt (z. B. 403/429; Apple begrenzt auf etwa 20 Abfragen je Minute), wird das nur vermerkt – keine Störung.
  - Neue Version: einmaliger Hinweis (Stufe 1). Bewertungsschnitt fällt um mindestens 0,3: Hinweis (Stufe 2). Der Agent antwortet nie auf Bewertungen.
- Android: keine gleichwertige offizielle öffentliche Schnittstelle; Store-Seiten werden nicht ausgelesen. Android wird über A (Server) und B (E-Mails von Google Play) abgedeckt.

**B – E-Mails von Apple und Google Play (im E-Mail-Baustein, nur Kopfzeilen, keine neuen Rechte):**
- Absenderdomain `apple.com` (auch Unterdomains) bzw. `google.com` mit Play-Bezug (Absender oder Betreff).
- „App Store/Google Play: Handlung nötig“ (Technik, Stufe 3, Frist 24 Stunden) bei Betreffen wie abgelehnt, Richtlinie, Verstoß, gesperrt, entfernt, Handlung erforderlich, Vertrag, läuft ab. Sonst „Statusmeldung“ (Stufe 1). Werbung von Apple bleibt Werbung; Spam und Papierkorb werden nie zu Vorgängen.
- Der Hinweis verweist immer direkt auf App Store Connect bzw. die Play Console, nie auf Links aus der E-Mail (Kopfzeilen können gefälscht sein).

### 6b. E-Mail (ab Agent 1.2.0, `server/agent-email.mjs`)
- Wirksam erst mit den Worker-Secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` und `GOOGLE_KEY` (mindestens 32 Zeichen) und `GOOGLE_REDIRECT` (https). Vorher: keine Zustimmung, kein Abruf.
- `POST /v1/agent/google/start` (nur Gründer) liefert die Zustimmungsadresse mit genau `gmail.metadata`; der Zustand ist einmalig und 10 Minuten gültig.
- `GET /v1/agent/google/rueckruf`: ohne Herkunftsprüfung erreichbar, weil Google weiterleitet. Geschützt durch den Zustand und die Sperre nach Fehlversuchen. Gespeichert wird nur genau `gmail.metadata` mit Erneuerungsschlüssel, verschlüsselt.
- Aufgabe „email“ (Stufe Beobachten), alle 30 Minuten:
  - liest nur Kopfzeilen und legt Vorgänge ohne Inhalte an;
  - ruft gesehene Nachrichten nicht erneut ab, höchstens 15 Einzelabrufe je Lauf.
- `POST /v1/agent/google/trennen` (nur nach Bestätigung durch den Gründer in der App) widerruft die Berechtigung bei Google und löscht den gespeicherten Zugang. Scheitert der Widerruf, wird trotzdem gelöscht und der Gründer zum Selbst-Widerruf aufgefordert. Selbstständig widerruft der Agent nie (Richtlinie: Zugriffsrechte ändert nur der Gründer).
- Tests: `tests/agent-email.spec.mjs`.

## 7. Vorbereitung der Anbindungen
Für E-Mail, Instagram, Webseite und Kundenservice sind Aktionen mit Klasse und Bereich festgelegt. Zahlungen sind verboten. Ohne Konnektor melden sie „nicht verbunden“.

Ein Konnektor ist ein Modul `run(type, args)`. Seine Zugänge liegen nur als Worker-Secrets vor. Externe Inhalte laufen über `externText` und tragen das Kennzeichen `extern`.

**Google Workspace:** Der Weg wurde nach Prüfung geändert, siehe `docs/EMAIL-DATENSPARSAM.md`.
- Statt domainweiter Delegation, die technisch nicht auf ein Postfach begrenzbar ist, wird eine **interne OAuth-App** verwendet. Sie ist an genau das Geschäftspostfach gebunden.
- Im Hintergrund werden nur Metadaten verarbeitet, Inhalte nur auf dem Gerät.

### 7a. Ab 1.5.0: Stripe und Besucherzahlen (nur lesend)
- Aufgaben `stripe` (Bereich Finanzen, alle 6 Std.) und `webstatistik` (Bereich Webseite, täglich), Klasse „lesen“. Ohne Geheimnis
  `STRIPE_LESESCHLUESSEL` bzw. `CF_WEB_TOKEN`/`CF_WEB_KONTO`/`CF_WEB_SEITE` übersprungen (kein Abruf, kein Protokoll).
- Fehlerarten: vorübergehend → `naechster` (Wartezeit 15 Min. … 6 Std.); Berechtigung/Sicherheit/Einrichtung → `gesperrt`
  bis zur Änderung des Fingerabdrucks der Zugangsdaten; „Erneut ausführen“ hebt Wartezeit und Sperre einmalig auf.
- `POST /v1/agent/daten`: Monatssummen, Guthaben, Tageswerte – nur Summen. Einzelheiten `docs/STRIPE.md`, `docs/WEBSTATISTIK.md`.
- `email_zugang` wird nach erfolgreichem E-Mail-Abruf automatisch erledigt (Code nur in `agent-core.mjs`).

## 8. Tests
- **`tests/agent-core.spec.mjs`** (9 Tests):
  - Zugang und Fehlversuche;
  - Berechtigungsmatrix je Klasse und Stufe sowie Obergrenzen;
  - Gesundheitscheck: einmal täglich, priorisiert, ohne Doppelung, behobene Probleme erledigt;
  - Warteschlange: zur Kenntnis nehmen, ablehnen, später; veralteter Inhalt abgewiesen; zwei gleichzeitige Läufe führen genau eine Aktion aus;
  - Stufe 4 mit Regel: intern ja, extern nie; Anweisungen in externen Texten bleiben wirkungslos; Grenze je Lauf; Not-Aus;
  - fehlende Anbindung: begrenzte Versuche; fehlerhafte Aufgabe wird angehalten, manueller Neustart möglich;
  - Versionsprüfung der Einstellungen; Verfall offener Vorgänge;
  - Herzschlag, öffentliche Statusabfrage ohne Daten, Kontingentbremse, Server-Abschaltung;
  - Bereinigung externer Texte.
- **`tests/agent-worker.spec.mjs`:** echter Worker in der Cloudflare-Laufzeit (`wrangler dev`) mit dem Synchronisierungs-Worker. Geprüft werden Zugang über einen echten Tresor, Herkunftsprüfung, zeitgesteuerter Lauf, Gesundheitscheck, Freigabe, Not-Aus, Protokoll, und dass der Tresor unverändert bleibt.
  - Dieser Test fand einen Fehler, den nur die echte Laufzeit zeigt: ungebundenes `fetch` → „Illegal invocation“. Er ist behoben.
- **`tests/agent-app.spec.mjs`:** App-Bedienung, Stufen mit Bestätigung, Freigabe → genau eine Ausführung, Not-Aus, Protokoll, externe Inhalte nur als Text (keine Skriptausführung), nicht erreichbarer Agent.
- **`tests/layout.spec.mjs`:** neue Ansicht auf Desktop, iPhone (auch 375 und 320 px) und iPad, ohne Überlauf, abgeschnittene Texte oder zu kleine Tippflächen.
- In GitHub Actions laufen alle Tests zusätzlich in WebKit (Safari-Technik), und der echte Agent-Worker wird mitgestartet.

### 6d. Webseiten-Prüfung (ab Agent 1.4.0, `server/agent-web.mjs`, noch nicht bereitgestellt)
- Adresse als Einstellung `webseite` (vom Gründer in der App, Freigabe-Stufe 2 „agent.webseite“); nur https, öffentliche Domain, ohne Zugangsdaten, Parameter oder Anker. Ersetzt einen Eintrag „Webseite“ aus `UEBERWACHUNG`; der Schlüssel bleibt `webseite` (Verlauf bleibt beim Domainwechsel).
- Aufgabe `webpruefung` (Bereich webseite, Klasse lesen, alle 24 h): Startseite (mit Kopfzeilen), http-Variante (ohne Folgen der Weiterleitung), robots.txt, sitemap.xml, bis zu 6 interne Pfade. Nur GET, höchstens 10 Abrufe.
- Gespeichert in `webpruefung:webseite`: Zeitpunkt, Befund-Codes, Zahlen, Pfade. Keine Inhalte.
- Vorgänge: `web_pruefung:sicherheit:webseite` (Hinweis mit `_headers`-Vorschlag), `web_pruefung:inhalt:webseite` (Hinweis), `gesundheit:web_links:webseite` (Störung), `web_domain:webseite:<host>` (Vorschlag „neue Hauptadresse übernehmen“). Alle erledigen sich, sobald der Befund verschwindet. Keine Domain-, DNS- oder Webseitenänderung.
- Tests: `tests/agent-web.spec.mjs`, `tests/agent-update-140.spec.mjs`, App/Layout in `tests/agent-app.spec.mjs` und `tests/layout.spec.mjs`. Anleitung: `docs/WEBSEITE.md`.

## 8a. Ab Agent 1.6.0: zentrale Auftragswarteschlange, Werkzeugkatalog, Management-Kreislauf, Claude-Kanal

**Rollen (keine Parallelsysteme):**
- **Agent:** zentraler Taktgeber, alle 15 Minuten.
- **KI-Worker:** analysiert und plant, sobald er bereitgestellt ist; Agent-Modus mit Einmal-Kennung.
- **App:** alles, was Ende-zu-Ende-verschlüsselte Daten braucht.
- **Claude:** aufwendige Recherche und Technik, über das Postfach.

**Auftragsmodell** (`server/agent-auftrag.mjs`, Tabelle `ag_auftraege` in der Agent-Datenbank):
- 13 Zustände von „erkannt“ bis „erfolgreich“, „fehlgeschlagen“, „abgebrochen“ oder „nicht mehr nötig“.
- Übergänge nur nach einer festen Tabelle.
- „ausgeführt“ nur mit Nachweis, „erfolgreich“ nur mit bestandener Prüfung. Ein Auftrag ist nie abgeschlossen, nur weil
  ein Vorschlag oder eine Anfrage existiert.
- **Schutz:**
  - eindeutiger Schlüssel für offene Aufträge (keine Dubletten)
  - Versionsprüfung bei jedem Wechsel
  - Lease je Ausführer: Agent 30 Min., App 2 h, Claude 26 h; abgelaufene Leases werden fortgesetzt
  - höchstens 5 neue Aufträge je Lauf und 30 je Tag, 8 Schritte und 3 Versuche
  - 12 h Abkühlung bei unverändertem Zustand
  - Unteraufträge nur eine Ebene tief
- Abschluss-Aufträge werden nach 90 Tagen gelöscht.

**Werkzeuge** (`WERKZEUGE`, eingefroren):
- Nur die Klassen „lesen“ und „vorbereiten“.
- Unabhängige Richtlinienprüfung `werkzeugPruefen`:
  - unbekannt oder verboten
  - Not-Aus
  - Stufe des Bereichs
  - Quelle
  - Argument-Schema und erlaubte Kontextfelder
- Kein beliebiger Code, kein Senden, Veröffentlichen, Zahlen oder Ändern externer Konten.

**Kreislauf** (in jedem zeitgesteuerten Lauf):
1. Leases zurücksetzen
2. Veränderungen erkennen: Störung, wiederkehrende Störung, Webseiten-Sicherheit, Kunden-App im Store,
   Besucher-Veränderung, erste Einnahmen, überfällige Kundenanfragen, Lagebild täglich, Erfolgsprüfung montags,
   Befunde der Zusammenfassung (nur wenn vom Gründer freigegeben)
3. Nicht mehr Nötiges schließen
4. Planen und prüfen
5. Ausführen oder an Claude bzw. die App übergeben
6. Ergebnis prüfen
7. Lernen und Kennzahlen

**Claude-Kanal (über das bestehende Aufgaben-Postfach, kein automatischer Aufruf):**
1. Die App koppelt das Postfach. Übertragen wird nur `sha256("vivalink-task:"+Token)` gekürzt auf 40 Zeichen, nie das
   Token.
2. Eine geplante Claude-Aufgabe meldet sich mit einer Einmal-Kennung an. Sie schreibt die Kennung ins Postfach „in“
   (`scripts/ki-aufgabe.mjs agent-holen`).
3. Der Agent findet die Kennung im Postfach (nur lesend) und gibt eine Sitzung für 30 Minuten aus.
4. Stufen: Auftrag erstellt → übermittelt → angenommen (`agent-annehmen`) → Ergebnis eingegangen (`agent-abgeben`,
   strenges Schema) → überprüft.
5. Ergebnisse landen als **externer** Vorgang im Eingang. Sie sind Informationsquelle, keine Arbeitsanweisung.

Höchstens 3 offene und 4 neue Claude-Aufträge je Tag.

**App-Aufträge:**
- Die App holt höchstens alle 30 Minuten bis zu 3 Aufträge ab und führt sie nur auf dem Gerät aus.
- Sie meldet nur `{ok, art, anzahl}` zurück, keine Inhalte.
- Beispiel: „Kunden-App im App Store“ wird als Einschätzung im Gedächtnis zur Bestätigung abgelegt.

**Endpunkte** (Zugang wie bisher, nur Tresor des Gründers):
- `auftraege` mit den Aktionen liste, abbrechen, app_holen und app_ergebnis
- `claude/koppeln`, `claude/entkoppeln`
- `zusammenfassung` mit den Aktionen status, widerrufen, freigeben und speichern; speichern nur mit gültiger Freigabe
  (sonst 422), bei `ZF_AKTIV = false` 423

**Ab Agent 1.6.1 (14.12.2026): Zusammenspiel korrigiert** (gefunden mit einer 3-Tage-Simulation des echten Agenten):
- **Keine Scheinaktivität:** Einmalige Befunde (Kunden-App im Store, Webseiten-Sicherheit) wurden nach Abschluss alle
  12 Stunden neu angelegt (in 3 Tagen 4- bzw. 6-mal). Jetzt merkt sich der Agent den erledigten Zustand 60 Tage
  (`fertig:`); nur eine echte Veränderung erzeugt einen neuen Auftrag. Bestehende erledigte Aufträge aus 1.6.0 werden
  einmalig nachgeschlagen.
- **Parallele Delegation:** Ein delegierter Schritt blockierte die folgenden (die Claude-Recherche wartete, bis die App
  ihren Teil abgeholt hatte). Unabhängige Schritte laufen jetzt weiter.
- **Keine doppelten Eingangseinträge:** Der Webseiten-Befund nutzt den vorhandenen Vorgang der Webseiten-Prüfung;
  „Kunden-App erstmals im App Store“ geht in der Entscheidungsvorlage auf.
- **Eingang aufräumen:** Hinweise des Agenten aus Aufträgen, deren Ursache nicht mehr besteht, erledigt er selbst
  (höchstens 10 je Lauf, protokolliert). Entscheidungen, E-Mail- und Kundenservice-Vorgänge bleiben unberührt.
- **Nachweis der Zusammenarbeit:** tägliche Einordnung des Lagebilds durch den KI-Worker (nur Zahlen und Kategorien,
  Teil des Tageslimits von 6); `auftraege` liefert `zusammenarbeit` (KI letzter Aufruf/erfolgreich, Claude letzte
  Sitzung, App letzter Abruf); die App zeigt das unter Aufträge › Zusammenarbeit.
- Zusammenfassung v2 verfügbar, Übertragung nur nach persönlicher Freigabe (siehe `docs/AGENT-ZUSAMMENFASSUNG.md`).

Ohne Herkunftsangabe, mit Mengenbegrenzung und 423 bei Not-Aus:
- `claude/(sitzung|auftraege|annehmen|ergebnis|abbrechen)`
- `ki-nachweis`

**Kosten:**
- je Lauf wenige zusätzliche D1-Zeilen; eigene Grenzen wie bisher
- KI-Agent-Modus: höchstens 6 Anfragen am Tag und eigenes Teilbudget (2000 Neuronen) im kostenlosen Kontingent
- keine neuen Bindungen oder Secrets

**Tests:**
- `tests/agent-auftrag.spec.mjs` mit allen Szenarien aus §18, inklusive Skript-Ende-zu-Ende
- `tests/ui-2410.spec.mjs` (App)
- `tests/ki-bereitstellung.spec.mjs` (KI-Bereitstellung)

## 8b. Ab Agent 1.7.0: Strategie, Ursachen, Lösungsvergleich, Eingang ordnen, Lernen, Integrationstest, Push (aus)

**Neue Befunde aus der freigegebenen Zusammenfassung** (`zfBefunde`, gleiche Felder wie bisher – der Umfang ist nicht erweitert):
- `markteinfuehrung_planen` (strategisch): Phase „store“, keine bestätigte Registrierung.
- `marketing_stillstand` (operativ): App veröffentlicht, 0 geplante und 0 veröffentlichte Beiträge.
- `massnahmen_unwirksam` (strategisch): ≥ 2 unwirksame Maßnahmen, mehr als wirksame.
- `fristen_ballung` (operativ): ≥ 3 wichtige Fristen in 7 Tagen.

**Ursache vor Symptom:**
- Neue Problemart `wachstumshemmnis` verknüpft zwei Quellen: ≥ 20 Webseiten-Besuche in 7 Tagen (Besucherstatistik) und 0 echte Registrierungen (Zusammenfassung).
- Ist die Ursache erkannt, wird das Symptom („keine Nutzer“, „kein Marketing“) nicht als eigener Auftrag bearbeitet (`ZF_SYMPTOM`).
- Jede Problemart hat eine **Ebene**: technisch, operativ, strategisch oder fehlende Information.

**Abhängigkeiten:**
- Planschritte können auf frühere Schritte warten (`nach: [i]`), höchstens `wartenMaxMs` (72 h).
- Danach wird mit dem Vorhandenen weitergearbeitet und das ehrlich gekennzeichnet.
- Unabhängige Schritte laufen weiter.

**Entscheidungsvorlage** (`entscheidung.vorbereiten`):
- Einordnung, Ursache, 2–3 **Optionen** mit Aufwand, Kosten (immer 0 €), Risiko und erwarteter Wirkung (`OPTIONEN`, nur allgemeine Vorgehensweisen, nichts erfunden).
- Begründete **Empfehlung**: Wurden Vorschläge dieser Art meist abgelehnt, wird die Option mit geringstem Aufwand empfohlen.
- Erfolgskontrolle, bereits selbst Erledigtes, Auszüge der Claude-Ergebnisse (extern, ungeprüft).
- Höchstens 1500 Zeichen, nie mitten im Text abgeschnitten.

**Neue Claude-Auftragsarten:**
- `marketingkonzept`, `wettbewerb`, `conversion_analyse`, `massnahmen_review`
- `agent_verbesserung`: nur Vorschlag – kein Merge, keine Bereitstellung
- `integrationstest`

Feste Vorlagen, nur Kategorien und Zahlen, keine Kontaktaufnahme.

**Eingang ordnen** (`eingang_ordnen`, täglich, Werkzeug `eingang.ordnen`):
- Klassen: Entscheidung, extern, Claude, eigen, sonstiges.
- Je Klasse der Grund, warum der Vorgang offen ist, und das Alter.
- Gleiche **eigene** Hinweise (gleicher Bereich, gleicher Titel ohne Zahlen) werden zusammengeführt: der neueste bleibt, höchstens 10 je Lauf.
- Externe Nachrichten, Vorgänge mit Aktion und Entscheidungen werden nie geschlossen.
- Verlauf der offenen Vorgänge 30 Tage (`eingang:verlauf`).

**Lernen:**
- Je Claude-Auftragsart: Erfolg, Quellen, Vorschläge, Dauer, vom Gründer als hilfreich oder abgelehnt eingestuft.
- Je Problemart: Entscheidungen des Gründers (angenommen, abgelehnt, später).
- Nachweisstufen: bestätigt ab 3 Fällen, 1–2 Fälle Vermutung, sonst keine Datengrundlage.
- Selbstanpassung: Meist abgelehnte Arten werden zurückgestellt (Priorität −50). Rechte ändern sich dadurch nie.
- Eigene Schwächen: Eine Art, die ≥ 2× fehlgeschlagen ist, führt zum Auftrag `selbstverbesserung`. Claude bereitet einen Verbesserungsvorschlag vor; umgesetzt wird nur mit Freigabe.

**Autonomiekennzahlen** (Übersicht `autonomie.tage7` und `tage30`):
- selbst erkannt
- selbst erledigt ohne Routine
- Routine (gewichtet ¼)
- an Claude verteilt bzw. erfolgreich
- App erfolgreich
- bei geschlossener App
- vermiedene Doppelungen
- Eingriffe des Gründers
- fehlgeschlagen
- Stufen Analyse / Vorbereitung / Ausführung / belegte Wirkung

Testaufträge werden getrennt gezählt (`test_…`). Der Geschäftserfolg steht getrennt und nur aus bestätigten Zahlen.

**Integrationstest:**
- Einmal je Agent-Version ein gekennzeichneter Testauftrag („TEST – Integrationstest“): KI-Worker (fester Prüftext), Claude (Antwort muss „INTEGRATIONSTEST“ enthalten), App (bestätigt nur den Empfang).
- Kein Eingang-Vorgang, Kennzahlen getrennt.
- Abschaltbar mit `INTEGRATIONSTEST_AUS=1`.

**Zusammenfassung:** Gleicher Inhalt innerhalb von 10 Minuten wird nicht erneut gespeichert; die vorhandene Prüfsumme gilt weiter. Das behebt die zwei Prüfsummen in derselben Minute; die App sperrt zusätzlich doppeltes Tippen.

**Web Push** (`server/agent-push.mjs`):
- Vorbereitet und **aus**: aktiv nur mit `PUSH_AKTIV=1` und VAPID-Schlüsseln (Secret). Beides ist nicht gesetzt.
- Ohne Inhalt (leere Nutzlast, allgemeiner Text im Service Worker).
- Nur Apple-, Google- und Mozilla-Push-Dienste.
- Höchstens 3 pro Tag, 2 h Abstand, Ruhezeit 22–7 Uhr außer bei schwerer Störung, nie bei Not-Aus; abgelaufene Abonnements werden gelöscht.
- Anlässe: neue Entscheidungsvorlage, geprüftes Claude-Ergebnis, schwere Störung, wichtige Frist in ≤ 2 Tagen.

### KI-Worker: geschützter Bereitstellungsablauf (ab 2.41)
- Workflow `.github/workflows/ki-bereitstellung.yml`:
  - nur manueller Start, nur `main`
  - Environment `ki-bereitstellung` mit persönlicher Freigabe des Gründers
  - Token `CLOUDFLARE_KI_API_TOKEN` nur als Environment-Secret
- Ablauf (`scripts/ki-bereitstellung.mjs`):
  1. Konfiguration und Token-Rechte prüfen (nur `vivalink-ki`)
  2. aktive Version als Rückkehrpunkt merken
  3. hochladen, aktivieren
  4. Gesundheit und Version prüfen
  5. bei Fehler automatisch zurück auf die vorherige Version
- Modus „probe“ macht nur eine Trockenprüfung ohne Änderung.
- Bindungen und Secrets bleiben erhalten; keine vertraulichen Werte im Protokoll.
- Korrekturen nach Lauf #1 (11.12.2026, Browser fehlten):
  - Der Ablauf installiert Chromium mit Systembibliotheken selbst (mit Zeitgrenze und Wiederholungen).
  - wrangler bekommt die Kontokennung als `CLOUDFLARE_ACCOUNT_ID`; ohne sie scheitert die Kontosuche mit einem auf einen Worker beschränkten Token.
  - Der Rückkehrpunkt ist die jüngste Bereitstellung nach Zeitpunkt, unabhängig von der Sortierung der API.
  - Neuer Schritt in Probe und Bereitstellung: Die Bindungen und Variablen der aktiven Version werden nur lesend mit `ki-wrangler.toml` verglichen.
    - Würde etwas verloren gehen, abweichen oder ist es nicht ablesbar, wird nichts hochgeladen.
    - Secrets bleiben ohnehin erhalten.
    - Mit echten Daten des Agenten geprüft.
- Ich stelle den KI-Worker **nicht** selbst bereit. Du startest den Workflow und gibst ihn im Environment frei.

## 8c. Ab Agent 1.8.0: KI-Fehlerklassen, Prüfaufruf, gemeinsames Wissen, Wirkungsbewertung, Konfliktschutz

> **1.8.1:** Die Route `/v1/agent/claude/ki-probe` ist jetzt auch in der Torprüfung von `agent-worker.js` freigegeben (in 1.8.0 fehlte sie dort → „forbidden“). Ein Test gleicht die Routenlisten von Kern und Worker ab.

- **KI-Fehlerklassen** (`KI_FEHLER`, `kiFehlerKlasse`): `nicht_erreichbar`, `rueckfrage_fehlt` (der KI-Worker erreicht
  den Agenten nicht, z. B. Cloudflare 1042), `authentifizierung`, `agent_modus_aus`, `kontingent`, `modell`,
  `tagesgrenze`. Gespeichert in `ki:letzter` mit Schritt, Status, Cloudflare-Code und ob die Rückfrage ankam.
  Wiederholung mit Wartezeit je Klasse (3 h bzw. 12 h), höchstens 3 gezählte Versuche, dann kontrolliertes Ende.
- **Prüfaufruf** `POST /v1/agent/claude/ki-probe` (Claude-Sitzung, höchstens 3 je Tag): ein echter, kurzer
  KI-Aufruf mit Rückfrage; Antwort oder Fehlerklasse. Skript: `node scripts/ki-aufgabe.mjs agent-ki-probe`.
- **Netz:** `compatibility_flags = ["global_fetch_strictly_public"]` in `agent-wrangler.toml` und `ki-wrangler.toml`
  (Aufrufe zwischen Workern derselben Zone gehen über das öffentliche Netz statt an Fehler 1042 zu scheitern).
- **Gemeinsames Wissen** (`WISSEN`: frisch 30 Tage, Aufbewahrung 120 Tage, höchstens 30): Meta `wissen:<art>:<region>`
  mit Zusammenfassung, Befunden, Vorschlägen und Quellen (extern gekennzeichnet). Vor jeder Delegation an Claude:
  frisches Wissen wiederverwenden, sonst an einen laufenden gleichen Auftrag anhängen. Einmaliges Nachtragen aus
  früheren erfolgreichen Claude-Aufträgen (`wissen:nachgetragen`).
- **Entscheidungsvorlage** (höchstens 3000 Zeichen): Ausgangslage, Einordnung, Ursache, vorhandene/fehlende
  Informationen, Recherche, Optionen (Vorteil, Nachteil/Risiko, Aufwand, Kosten 0 € oder unbekannt), Risiken,
  Empfehlung, nächster Schritt, Erfolgskontrolle. Veraltete unentschiedene Vorlage wird ersetzt; Claude-Ergebnisse des
  Auftrags werden an die Vorlage angehängt. „Freigeben“ einer Vorlage = „Empfehlung angenommen“ (Protokoll).
- **Wirkung** (`wirkungBewerten`): nicht umgesetzt / offen (< 14 Tage nach Annahme) / zu wenig Daten / wirksam /
  unwirksam. Ohne angenommene Entscheidung nie „unwirksam“; Altbewertungen werden korrigiert (`korrigiert: true`).
- **Übersprungen ≠ Erfolg:** eine wegen der Stundensperre nicht ausgeführte Prüfung hat den Schrittstatus
  `uebersprungen`, keinen Nachweis und eine eigene Zählung. Besteht ein Auftrag nur aus übersprungenen Schritten,
  endet er als „nicht mehr erforderlich“.
- **Zusammenfassung:** eine ältere (`erstellt` kleiner als gespeichert) wird abgelehnt – neuere Daten bleiben.

## 8d. Ab Agent 1.9.0: Integrationstest je KI-Version, überholte Tests

- **Kennung je KI-Version** (`testKennung`): Der Integrationstest heißt `<Agent-Version>+ki<KI-Version>` (z. B.
  `1.9.0+ki1.1.1`). Die KI-Version liest der Agent höchstens alle 6 Stunden aus `KI_URL/v1/ki/status` (Meta
  `ki:versionStand`, auch beim täglichen Gesundheitscheck); bei Fehlern bleibt die letzte bekannte Version. Wird ein
  neuer KI-Worker bereitgestellt, entsteht dadurch automatisch genau ein neuer Integrationstest (keine Duplikate:
  Meta `integrationstest:<Kennung>`).
- **Überholte Tests** (`testsUeberholen`): Ältere, noch offene Integrationstests und ihre Teilschritte enden beim Anlegen
  eines neueren mit `nicht_mehr_noetig` (bzw. `abgebrochen`, wenn nur dieser Übergang erlaubt ist) und der Prüfung
  `{ ok: false, art: "ueberholt" }` – nie als Erfolg. Bereits ausgeführte oder geprüfte Tests bleiben unverändert;
  der Verlauf bleibt erhalten. Zählung `test_veraltet` (Autonomiekennzahlen „davon überholt“), getrennt von
  Geschäftsarbeit. Die App zeigt solche Aufträge mit dem Kennzeichen „überholt“.
- Keine neuen Rechte, Routen oder Bindungen; Not-Aus, Rückgängig und Widerruf unverändert.

## 9. Bereitstellung (nur nach Freigabe)

### Agent 1.4.0 (vorbereitet, nicht bereitgestellt)
- Erst nach dem Langzeit-Stabilitätstest der Google-Verbindung und nach Freigabe. Ablauf wie 1.3.3 (`versions upload`, Vorher/Nachher, `versions deploy`), keine neuen Bindungen, Variablen oder Secrets.
- E-Mail-Teil unverändert; Rückkehr auf 1.3.3 `c72bf2e9` (1.3.3 ignoriert die Einstellung `webseite`; wird darunter eine Einstellung gespeichert, muss die Adresse später neu eingetragen werden).

**Stand 07.12.2026, 12:20 UTC:** Agent 1.3.0 ist bereitgestellt (Version `a6cf03b9`, aus `main` caccb05). Rückkehrpunkt 1.2.0: `701b2ca7` (davor 1.1.0: `aa787c1d`). Supabase-Prüfung und App-Store-Abfrage sind nicht eingerichtet (leere Variablen). Ablauf und Ergebnisse stehen in `docs/ENTWICKLUNGSSTAND.md`. Gerätetest des Not-Aus am 07.12.2026 bestanden; der Nachweis erfolgt über das geschützte Protokoll in der App.

### Agent 1.3.3 (bereitgestellt 08.12.2026, PR #49, Version `c72bf2e9`)
- Bereitstellung nach grüner CI (Chromium und WebKit, 2329 bestanden) und Freigabe des Gründers. Bindungen, Variablen und Secret-Namen sind identisch mit der Vorversion. Rückkehrpunkt: `9297bb02-d889-4081-8a23-bcda6f58f226` (Code 1.3.2 mit dem aktuellen Client-Secret).
- Entzug bei Google: Meldet Google beim Erneuern des Zugangs `invalid_grant`, gilt der Zugang als widerrufen oder abgelaufen. Der Agent löscht dann den ungültigen Schlüssel und speichert `google:zugang = { widerrufen }`. Danach ruft er Google nicht mehr auf, bis der Gründer neu verbindet; es gibt keine automatische Wiederverbindung. Andere Fehler zählen als vorübergehend.
- `email:stand.at` ist nur noch der letzte **erfolgreiche** Abruf; Fehlversuche stehen in `fehlerAt`/`fehler`. Ältere Stände ohne `fehlerAt` werden als Fehlversuch gelesen.
- Status `email`: `verbunden`, `widerrufen`, `letzterAbruf`, `letzterFehlversuch`, `fehler`.
- Rückkehr auf 1.3.2: Ein als widerrufen markierter Zugang führt dort zu keinem Aufruf bei Google und lässt sich trennen (getestet).
- Diagnose des Code-Austauschs: Bei einer Ablehnung durch Google stehen in der Ergebnisseite und im Protokoll nur der HTTP-Status und Googles standardisierter Fehlercode aus einer festen Liste (`invalid_client`, `invalid_grant`, `redirect_uri_mismatch`, `invalid_request`, `unauthorized_client`, `unsupported_grant_type`, `invalid_scope`, `access_denied`, `admin_policy_enforced`, `org_internal`). Alles andere erscheint als `sonstiger`, `unlesbar`, `ohne_code` oder `netz`. Nie protokolliert werden Code, Zugangsdaten, Tokens, `error_description` oder anderer Antworttext.
- Rückkehr: auf 1.3.2 `630b2dbe` (gleiche Daten).

### Agent 1.3.2 (bereitgestellt 07.12.2026, PR #48, Version `630b2dbe`)
- Bereitstellung nach grüner CI und Freigabe des Gründers. Der Upload übernahm die zuletzt vom Gründer gespeicherten Secrets (Version `093c7423`, 07.12.2026). Vorher-/Nachher-Vergleich: App, Synchronisierung und KI unverändert; Agent meldet 1.3.2, kein Not-Aus, `AGENT_MAX_STUFE` 2; Secret-Namen unverändert (`AGENT_OWNER`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_KEY`); Endpunkte ohne Anmeldung 403.
- Anlass: `invalid_client` beim ersten Verbinden. Bereinigt Client-ID/Secret (Leerzeichen, Zeilenumbrüche, unsichtbare Zeichen, Anführungszeichen am Rand) und prüft das Format der Client-ID vor dem Aufruf bei Google; Diagnose `email.konfig` nur als Ja/Nein.
- Rückkehr: auf die aktive Version vor der Bereitstellung (Code 1.3.1, gleiche Secrets).

### Agent 1.3.1 (bereitgestellt 07.12.2026, 17:25 UTC, Freigabe des Gründers)
- Ergebnis: Token-Prüfung bestanden, Bereitstellungssperre OK. Hochgeladen aus `main` 09df3d2 (Version `33f92ebd`) mit unveränderten Bindungen, `EIGENE_DOMAINS = "vivalink.me"`. Vorher-/Nachher-Vergleich: App, Synchronisierung und KI unverändert, Agent 1.3.1 gesund, ohne Not-Aus.
- Danach `GOOGLE_KEY` gesetzt (Zufallswert aus `openssl rand`, direkt an `wrangler secret put` übergeben, nie angezeigt oder gespeichert). Cloudflare erzeugt dafür eine neue Version: **aktiv `006030bc-1dbf-4f9e-bdc9-816504764694`** (gleicher Code 1.3.1). Ohne `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` bleibt die E-Mail-Anbindung aus.
- Hinweis zur Rückkehr: Ältere Versionen tragen ihren eigenen Stand der Secrets. Eine Rückkehr auf 1.3.0 (`a6cf03b9`) hätte keinen `GOOGLE_KEY` und damit keine E-Mail-Anbindung; gespeicherte Google-Zugänge wären bis zur Rückkehr auf eine Version mit Schlüssel nicht lesbar (kein Datenverlust).
- Nur zusätzliche Sperren: `email.loeschen` und `email.aendern` sind verboten (wie `email.senden`), die Musterprüfung erkennt verwandte Schreibweisen. `EIGENE_DOMAINS = "vivalink.me"`.
- Ohne Google-Secrets bleibt der E-Mail-Teil still. `GOOGLE_KEY` setzt Claude als Worker-Secret (Zufallswert, nie angezeigt); `GOOGLE_CLIENT_ID` und `GOOGLE_CLIENT_SECRET` trägt der Gründer selbst im Cloudflare-Dashboard ein. `GOOGLE_REDIRECT` steht in `agent-wrangler.toml`.
- Rückkehr: auf 1.3.0 `a6cf03b9-e2fe-4595-8b26-43644fddf83b` (gleiche Daten, siehe Update-Tests).

### Agent 1.3.0 (bereitgestellt 07.12.2026, Freigabe des Gründers)
- Neu: Supabase-Verfügbarkeit (6a), iOS-App im App Store und E-Mails von Apple/Google Play (6c). Alle drei sind ohne Einträge (`SUPABASE_PRUEFADRESSE`, `APPSTORE_IOS`, Google-Verbindung) still: kein Abruf, kein Protokolleintrag.
- Update- und Rückkehrtest gegen den unveränderten Code von 1.2.0 (`tests/fixtures/agent-v120/`, Stand 486d872) auf derselben Datenbank: `tests/agent-update-130.spec.mjs`.
- **Zusammenführen und Bereitstellen gehören zusammen:** Die Live-Prüfung vergleicht die bereitgestellte Version mit dem Programmstand in `main`. Ablauf wie bei 1.2.0: Freigabe → `wrangler deploy` → Vorher-/Nachher-Prüfung → Zusammenführen. Rückkehrpunkt ist dann 1.2.0 (`701b2ca7`).
- Die Einträge `SUPABASE_PRUEFADRESSE` und `APPSTORE_IOS` sind getrennte Aktivierungen mit eigener Freigabe.
- Ergebnis: Token-Prüfung bestanden (nur `vivalink-agent` erreichbar). Hochgeladen mit unveränderten Bindungen und Variablen, `SUPABASE_PRUEFADRESSE` und `APPSTORE_IOS` leer. Vorher-/Nachher-Prüfung: App, Synchronisierung und KI unverändert, Agent 1.3.0 gesund, ohne Not-Aus. Live-Prüfungen danach siehe `docs/ENTWICKLUNGSSTAND.md`.
- Rückkehr: `npx -y wrangler@4.168.0 versions deploy 701b2ca7-d1a8-41a5-a501-84092b2b5fff@100% -c agent-wrangler.toml -y`.

### Agent 1.2.0 (bereitgestellt 07.12.2026, Ablauf als Vorlage)
**Was sich mit der Bereitstellung allein ändert:**
- Neu sind die Stau-Ursachen in der Selbstprüfung und die Felder `ueberwachung` und `email` im Status.
- Überwachung und E-Mail bleiben **aus**: `UEBERWACHUNG = ""`, ohne Google-Secrets, ohne Verbindung. Es gibt keine neuen Abrufe, Rechte oder Kosten. Die Autonomie-Obergrenze bleibt `AGENT_MAX_STUFE = "2"`.
- Die Datenbank bleibt dieselbe; die Tabellen sind unverändert, also ist keine Migration nötig. Das D1-Recht ist nicht erforderlich.

**Vorab geprüft (ohne Konto):**
- `tests/agent-update.spec.mjs` mit dem unveränderten Code von 1.1.0 (`tests/fixtures/agent-v110/`) auf derselben Datenbank:
  - Vorgänge, Freigaben, Einstellungen und Protokoll bleiben erhalten.
  - Die unter 1.1.0 freigegebene Aktion wird unter 1.2.0 genau einmal ausgeführt.
  - Es entstehen keine Doppelungen.
  - Die Rückkehr zu 1.1.0 funktioniert, auch mit Daten der Überwachung.
- Echter Worker (`tests/agent-worker.spec.mjs`, wrangler dev).
- Bündel per `wrangler deploy --dry-run`: 65 KiB, Bindungen und Variablen wie oben.
- Bereitstellungssperre (`npm run check:deploy`).

**Ablauf (Claude, nach „Token ist bereit“ und der Freigabe):**
1. Token-Prüfung, nur lesend: `CF_ACCOUNT_ID=… node scripts/pruefe-token.mjs`. Sie muss bestanden sein; sonst Abbruch.
2. Vorher-Stand, öffentlich und nur lesend: `node scripts/systemstand.mjs > vorher.json`. Dazu `wrangler versions list -c agent-wrangler.toml`, um die aktive Version (`aa787c1d`) als Rückkehrpunkt zu notieren.
3. `npm run check:deploy`, dann `cd server && npx -y wrangler@4.168.0 versions upload -c agent-wrangler.toml`. Das lädt nur hoch; die neue Version ist noch nicht aktiv.
4. `npx -y wrangler@4.168.0 versions deploy <neue-id>@100% -c agent-wrangler.toml -y` schaltet um.
5. Nachher-Prüfung:
   - `node scripts/systemstand.mjs --vergleich vorher.json --agent 1.2.0`: App, Synchronisierung und KI unverändert; Agent 1.2.0 gesund, ohne Not-Aus.
   - Nach dem nächsten Zeitplan-Lauf (höchstens 15 Min.) die Live-Prüfung „Agent“ in GitHub Actions; ab dann sind die Live-Prüfung und die Selbstdiagnose wieder grün.
   - In der App: Status, Eingang und Protokoll ohne Fehler; der Gründer prüft Not-Aus ein und aus auf dem iPhone.
6. **Rückkehr bei jeder Abweichung:** `npx -y wrangler@4.168.0 versions deploy aa787c1d@100% -c agent-wrangler.toml -y`. Die Daten bleiben; die Rückkehr ist getestet.
7. Danach kann das Token sofort gelöscht werden. Der Gründer kann es auch selbst widerrufen.

**Grenzen der Nachher-Prüfung:** Synchronisierung und KI-Gegenstelle melden öffentlich keine Programmversion. Geprüft werden Erreichbarkeit, Dienst und Zustand. Dass ihr Code unverändert bleibt, sichern das Token, das nur `vivalink-agent` erreicht (in Schritt 1 geprüft), und die Bereitstellungssperre.

**Rückbau allgemein:** In der App den Not-Aus betätigen, auf dem Server `AGENT_AUS = "1"` setzen oder zur Vorversion zurückkehren. Daten und Synchronisierung bleiben unberührt.

## 10. Grenzen und Restrisiken
- **Gesundheitscheck mit Lücken:** Er prüft nur die Erreichbarkeit und die Version, nicht jede Funktion. Tiefere Prüfungen bleiben bei der wöchentlichen Wartung und dem Kontrollabruf.
- **Zeitplan nicht garantiert:** Cloudflare kann Zeitpläne in seltenen Fällen auslassen. Der Wächter und der Befund in der App melden das.
- **Kein Ende-zu-Ende-Schutz für Konnektor-Daten:** Inhalte späterer Anbindungen (z. B. E-Mails) verarbeitet der Agent serverseitig. Sie liegen in der EU-Datenbank, nicht Ende-zu-Ende verschlüsselt wie der Tresor. Das gehört in die Datenschutzerklärung; das ist eine Entscheidung des Gründers.
- **Kein Ersatz für echte Geräte:** Die automatischen Tests garantieren das Verhalten auf echten Geräten nicht.

## 8e. Ab Agent 1.10.0: ehrliche Wirkungsbewertung, E-Mail-Einordnung technischer Meldungen

- **Wirkung:** „Unwirksam“ gilt nur, wenn die Umsetzung belegt ist (angenommene Entscheidung bzw. eine Maßnahme, die
  keine Umsetzung braucht) und die Wirkung nach der Wartezeit ausbleibt.
  - Reine Hinweise wie `webseite_sicherheit` (der Agent ändert die Webseite nie) ohne belegte Umsetzung gelten als
    „nicht umgesetzt“.
  - Strategische Befunde ohne Datengrundlage (0 Anmeldungen) gelten als „keine Datengrundlage“.
- **Korrektur der Geschichte:** Bewertungen, die bis 1.9.0 fälschlich „unwirksam“ waren, werden einmalig auf „nicht
  umgesetzt“ gesetzt, mit `korrigiert`, `vorher: "unwirksam"` und Grund.
  - Die Kurzfassung nennt die Zahl der Korrekturen.
  - Beobachtet war „6 geprüft: 0 wirksam, 6 unwirksam“ für sechs Sicherheitshinweise.
- **E-Mail-Einordnung (`connectors.mjs`, nur Einordnung):**
  - Betreffzeilen wie `[owner/repo] … run failed`, Testläufe, Builds und Dependabot sind Technik.
  - Rechnungen, Quittungen und Zahlungen technischer Anbieter (GitHub, Rork …) bleiben Belege.
  - Allgemeine Kontowarnungen werden wie bisher eingeordnet.
  - Abruf, Bereiche, Adressen und `agent-email.mjs` sind unverändert; ein Bytevergleichstest prüft das.
- Tests: `tests/agent-1800.spec.mjs` (1.10.0), `tests/agent-daten-150.spec.mjs`, `tests/agent-update-140.spec.mjs`.

## 8f. Ab Agent 1.11.0: Lernstand sofort neu bewertet, KI-Zähler, Alter der App-Aufträge

- **Lernstand:** Bisher wurde `lernen:stand` nur montags neu berechnet. Deshalb zeigte der Agent nach der Regeländerung in
  1.10.0 noch „6 unwirksam“, während die App 0 zählte. Ab 1.11.0 gilt `LERN_REGEL = 2`: Ein mit älterer Regel
  gespeicherter Stand wird beim nächsten Kreislauf sofort neu bewertet und mit `neuBewertet { at, grund, vorher }`
  vermerkt. Weitere Läufe rechnen nicht erneut. Die App erklärt den Unterschied zwischen Agent- und lokalen Zahlen
  (`#agLernHinweis`).
- **„KI-Gegenstelle heute 2/6“:** Gemeint sind 2 von höchstens 6 Anfragen des Agenten an den eigenen KI-Worker
  (eigenes Tageslimit `GRENZEN.kiJeTag`, kein bezahltes Kontingent). Fehlversuche zählen mit. Neu ist der
  Erfolgszähler `ki:agentOk:<tag>`; die App zeigt beides (`#agKiHeute`).
- **App-Aufträge:** `app_holen` liefert zusätzlich `created`. Die App führt Aufträge, die älter als 7 Tage sind, nicht
  blind aus (siehe `docs/FEHLERKREISLAUF.md` §3).

## 8g. Ab Agent 1.12.0 (App 2.47.0): eigener KI-Worker zuerst, Claude-Anbindung abschaltbar

- **KI zuerst (`kiZuerst`):** Für die Analysearten `KI_ANALYSE_ARTEN` (Marketingkonzept, Maßnahmen-Review,
  Nutzergewinnung, Besucher-, Conversion-, Störungsanalyse, Wiederkehrendes) fragt der Agent zuerst den eigenen
  KI-Worker. Reihenfolge je Schritt:
  1. frisches Wissen wiederverwenden
  2. KI-Worker
  3. laufenden Claude-Auftrag mitnutzen
  4. neuer Claude-Auftrag
- **Prüfung der KI-Antwort:** Die Antwort muss JSON sein und dieselbe Prüfung wie ein Claude-Ergebnis bestehen
  (`claudeErgebnisPruefen`). Quellen werden immer verworfen, weil das Modell keinen Internetzugang hat.
- **Ablage:** Eingang „KI-Analyse: …“ (`auftrag:k:<art>:<schlüssel>`), Wissen mit `quelle: "ki"`. Die
  Entscheidungsvorlage kennzeichnet sie als „Analyse des eigenen KI-Workers“.
- **Bleibt bei Claude** (`NUR_MIT_QUELLEN`): Recherchen mit belegten Quellen (Startregion, Meetup-Ort, Wettbewerb),
  dazu Integrationstest und Agent-Verbesserung.
- **Claude-Anbindung abschalten:** Einstellung `claudeAus` (von der App übertragen) oder Variable `CLAUDE_AUS=1`.
  - Keine neuen Claude-Aufträge; Routen `/v1/agent/claude/*` antworten 423 (nach dem Not-Aus-Check).
  - Ein Schritt, der nur mit Claude geht, endet als „nicht ausführbar ohne Claude: <Grund>“ (Zähler
    `ohneClaudeNichtMoeglich`).
  - Kopplung, Status, Eingang und alle anderen Aufgaben laufen weiter.
  - Abschalten schränkt nur ein; das Feld wird nur gespeichert, wenn es an ist (Rückweg 1.11.0 unverändert).
- **Grenzen:**
  - `GRENZEN.kiJeTag` 6 → 12. Die harte Grenze bleibt das Teilbudget des KI-Workers (429 „budget“, kostenlos).
  - KI-Worker 1.2.0 hebt das Teilbudget auf 4.000 Neurons; Bereitstellung nur über den geschützten Ablauf durch den
    Gründer.
- **Zähler:** `kiStattClaude`, `kiGenutzt`, `ohneClaudeNichtMoeglich`.
- **Tests:** `tests/agent-1120.spec.mjs` (isolierter Unabhängigkeitstest).
- **Rückweg:** Version 1.11.0 (`b1bf70be`). Die neuen Wissenseinträge mit `quelle: "ki"` liest 1.11.0 als gewöhnliches
  Wissen. Das Feld `claudeAus` ignoriert 1.11.0.

## 8h. Ab Agent 1.13.0 (App 2.48.0, vorbereitet)

- **Einstellungen:** `korrekturAktiv` und `rechercheAktiv` (nur Gründer). Sie werden nur gespeichert, wenn sie eingeschaltet sind; so bleibt die Rückkehr zu 1.12.0 möglich.
- **Technik-Warteschlange** (`server/agent-technik.mjs`):
  - Geräte melden über `technik/melden` (423, wenn aus).
  - Der Workflow nutzt `technik/auftrag` und `technik/ergebnis`, nur mit GitHub-OIDC (Zielgruppe `vivalink-agent`, Workflow `ki-korrektur.yml@main`, Kennung einmal verwendbar).
  - Not-Aus führt zu 423.
- **Wartung** (`server/agent-wartung.mjs`, höchstens stündlich):
  - Pausierte Abrufe mit vorübergehender Fehlerart werden einmal je 24 h fortgesetzt; danach wird die Wirkung geprüft.
  - Claude-Aufträge, die nach 72 h nicht angenommen wurden, werden beendet.
  - Erinnerung an das KI-Token ab 30 Tagen vor `KI_TOKEN_ABLAUF`.
- **Recherche** (`server/recherche.mjs`): Wikidata, Eurostat, EZB, Overpass; nur für `meetup_ort` und `startregion_markteinfuehrung`.
  - Übertragen werden nur Ortsname, daraus abgeleitete Koordinaten/NUTS-Kennung und feste Kennzahlen-Abfragen; keine Kunden-, Geschäfts- oder Zugangsdaten.
  - Quellenqualität (Live-Probe 16.12.2026, `.github/workflows/recherche-probe.yml`):

    | Quelle | Inhalt | Aktualität | Lizenz / Nutzung | Ergebnis |
    | --- | --- | --- | --- | --- |
    | Wikidata | Einwohner, Fläche, Koordinaten, NUTS | Stichtag je Wert (Referenzort 2025-12-31) | CC0; Absender mit Kontaktadresse | zuverlässig, < 2 s |
    | Eurostat | Bevölkerung NUTS 3; Inflation (HVPI, ECOICOP 2) | 2025 bzw. 2026-11 | CC BY 4.0 | zuverlässig, < 1 s |
    | EZB | Einlagezins | tagesaktuell | frei mit Quellenangabe | zuverlässig; HVPI dort seit 2025-12 nicht fortgeschrieben |
    | Overpass (OSM) | Zählungen im Umkreis | Live-Kartendaten, Vollständigkeit unbekannt → Annahme | ODbL; faire Nutzung (wenige Abrufe) | 16.12.2026 überlastet (502/Zeitgrenze) |

  - Grenzen: 40 Abrufe/Tag, 15 je Quelle, 12 s (Overpass 30 s), 400 kB je Antwort. Werte älter als ~3 Monate (Monats-/Tagesreihen) gelten als „veraltet, nicht überprüfbar“.
- **Messung** (`server/agent-messung.mjs`): 7 Tage, echt/Routine/Simulation getrennt; Feld `messung` in der Auftragsübersicht.
- **Tests:** `tests/agent-1130.spec.mjs`, `tests/recherche.spec.mjs`, `tests/ki-code.spec.mjs`, `tests/ki-ablauf.spec.mjs`.

## 8i. Übernahme der Agent-Ergebnisse (1.18.0) in der App 2.56 – was läuft im Cron-Pfad wirklich?

Geprüft am Code (`server/agent-core.mjs` `runCron` → `kreislauf` in `server/agent-auftrag.mjs` → `server/agent-vorbericht.mjs`). Der Cron-Pfad läuft bei ausgeschalteten Geräten, aber nur mit Auftragswarteschlange (`c.auftraege`), ohne Not-Aus und ohne `AUFTRAEGE_AUS`. Alles, was Unternehmensinhalte betrifft, braucht eine **aktuelle** freigegebene Zusammenfassung der App (`st.zf`, nicht veraltet); ohne sie entsteht nichts (ehrlich „keine aktuelle Zusammenfassung“).

| Funktion | Im Cron-Pfad ausgeführt? | Wie oft | Wo in der App 2.56 (ohne Doppelung) |
|---|---|---|---|
| Wochen-Vorbericht | ja (`vorberichtLauf`) | höchstens einmal je Kalenderwoche | Abschnitt „Wochen-Vorbericht des Agenten“ im Paket-Fenster; Punkte mit fertigem Ergebnis nur als Verweis |
| Fristenwächter | ja (`waechterLauf`) | jeder Lauf, idempotent (`wache:frist:<kat>:<datum>`) | Eingang; im Ergebnis „Aufgabenorganisation“ als „vom Agenten … vorbereitet am …“ mit Titeln ergänzt |
| Marketing-Lücken | ja (`waechterLauf`, entfällt bei Befund „marketing_stillstand“) | jeder Lauf, idempotent | Marketingplan-Entwurf; Raster wird übernommen, wenn es vom selben Tag ist |
| Meetup-Vorbereitung | **nur vorbereitet** (`arbeitsgerueste().meetupVorlauf`): wöchentlich als Teil des Vorberichts gespeichert, tagesaktuell nur beim Abruf der Übersicht durch die App | wöchentlich bzw. beim Abruf | Ergebnis „Meetup-Vorbereitung“ übernimmt den Zeitplan bei gleichem Datum |
| Maßnahmen-Rückblick | ja, im Vorbericht (Zähler wirksam/unwirksam/offen) | wöchentlich | Ergebnis „Erfolgskontrolle der Maßnahmen“ (Titel ergänzt die App) |
| Veraltete Kennzahlen | ja (`waechterLauf`, plus `aktualitaet` im Vorbericht) | jeder Lauf bzw. wöchentlich | Datenqualitätsbericht („derselbe Befund, nicht doppelt“) |
| Technische Überwachung | ja (JOBS: Gesundheit, Selbstprüfung, Erreichbarkeit, Web-/App-Store-/E-Mail-/Stripe-/Webstatistik-Prüfung; `wartung` stündlich) | jeder Lauf | Mehr › Hintergrund-Agent – im Paket-Fenster nicht wiederholt |
| Verbesserungspotenziale | ja, im Vorbericht (`agentVerbesserungen` aus der Messung, `potenzialStand` über Wochen) | wöchentlich | Abschnitt „Verbesserungspotenziale“; im Vorbericht nur Verweis (`#vbTechnikVerweis`) |
| Arbeitsgerüste | **teilweise**: wöchentlich im Vorbericht gespeichert; tagesaktuell nur auf Abruf (`uebersicht`) | wöchentlich bzw. beim Abruf | Prüftermine in den Paketen; im Vorbericht nur abweichende (`#vbGerDoppelt`) |
| Entlastungsmessung | **Zählung** ja (`messungStarten`, `messen()` während der Arbeit); **Auswertung** nur beim Lesen (`messungLesen` im Vorbericht und in der Übersicht) | laufend bzw. beim Lesen | Verweis „Messung Echtbetrieb“ (Mehr › Hintergrund-Agent › Aufträge) |

Grenzen: Der Agent sieht wegen der Verschlüsselung keine Titel, Texte oder Beträge; Titel ergänzt die App auf dem Gerät. „Ausgeführt“ heißt hier: im Code des Cron-Pfads aufgerufen und durch Tests abgedeckt – der Nachweis im Betrieb hängt an der Bereitstellung von Agent 1.18.0/1.19.0 und einer aktuellen Zusammenfassung. In der App 2.56 sind die Übernahmen **entwickelt und getestet** (`tests/ergebnisse-256.spec.mjs`), nicht veröffentlicht; Server-Code wurde dafür nicht geändert.
