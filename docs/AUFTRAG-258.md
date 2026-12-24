# Entwicklungsauftrag 2.58.0 – Echte Autonomie und Unabhängigkeit (24.12.2026)

Stand: App **2.58.0**, Agent **1.21.0** auf dem Entwicklungszweig `claude/vivalink-ai-audit-5jsxqp`. **Nichts davon ist bereitgestellt.** Produktiv laufen weiterhin App 2.57.0, Agent 1.20.0 und KI-Worker 1.6.0.

Kennzeichnung in diesem Bericht:
- **[geprüft]**: selbst nachgeprüft, im Code, über öffentliche Adressen oder durch einen Test.
- **[Angabe Gründer]**: vom Gründer übermittelter Stand.
- **[Code-Analyse]**: aus dem Programmcode abgeleitet. Die Produktionsdaten sind auf dem Gerät verschlüsselt und für Claude nicht lesbar.
- **[geschätzt]**: subjektive Einschätzung.

## 1. Ausgangslage [Angabe Gründer]

**Agent und Anbindungen**
- Agent 1.20.0 ist aktiv: 51 Läufe am Tag, 0 ausgeführte Aktionen. Der Gesundheitscheck ist in Ordnung.
- KI 1.6.0 ist angebunden. Das Claude-Postfach ist gekoppelt.

**Eingang, Warteschlange, Übersicht**
- 0 Aufträge in der Warteschlange, aber 87 Vorgänge im Eingang:
  - 4 Entscheidungen
  - 3 externe Nachrichten
  - 25 Belege
  - 54 technische Hinweise
  - 1 Recherche-Ergebnis
- 30 vorbereitete Arbeiten. Die Übersicht meldet 2 nötige Entscheidungen.

**Feste 7-Tage-Messung (16.12. 23:30 bis 23.12. 23:30 UTC)**
- 1 selbst abgeschlossene Arbeit.
- 7 KI-Analysen erfolgreich, 0 fehlgeschlagen.
- 0 Claude-Rückgriffe, 2 gescheiterte Codekorrekturen, 0 nachgewiesene Wirkungen.

**Gleitende Sicht (7 Tage)**
- 23 selbst erkannte Probleme.
- Geschätzte Zeitersparnis 5,6 h.
- 76 Routinen, 101 Tests.

**Zugänge**
- Den Cloudflare-Zugang für Claude hat der Gründer am 24.12. um 13:26 entfernt. Er bleibt entfernt.

## 2. Ursachen

### 2.1 Eingang wächst, obwohl die Warteschlange leer ist [Code-Analyse, geprüft durch Test]

**Unterschiedliche Dinge werden gezählt.**
- Die *Warteschlange* enthält Aufträge, die der Agent selbst noch bearbeitet.
- Der *Eingang* enthält offene Vorgänge für den Gründer. Sie verfallen nach 14 Tagen ohne Entscheidung (`LIMITS.itemTtlDays`).
- 0 Aufträge heißt also nur: Der Agent hat alles bearbeitet. Die Ergebnisse liegen im Eingang.

**Fehlende Zusammenführung (Hauptursache der 54 technischen Hinweise).**
- Doppelte Vorgänge erkennt der Agent nur über einen gleichen Schlüssel (`idem`), solange der Vorgang offen ist.
- Mehrere technische Meldungen enthalten im Schlüssel einen wechselnden Teil:
  - `appstore:bewertung:<Tag>`
  - `appstore:version:<Version>`
  - `web_anbieter:<Ziel>:<Anbieter>`
  - `web_domain:<Ziel>:<Host>`
  - `technik:auftrag:<Kennung>:<Lauf>`
  - `technik:<Eintrag>:<Ergebnis>`
  - `wartung:ki_token:<Datum>`
- Dadurch war jeder neue Stand ein neuer Vorgang, und die älteren blieben bis zum Verfall offen.
- Zusammengeführt wurden bisher nur eigene Auftragshinweise mit gleichem Titel (Klasse „eigen“). Meldungen der Überwachung (Klasse „sonstiges“) wurden nie zusammengeführt.

**Belege werden doppelt angezeigt.**
- Die 25 Rechnungs- und Beleg-E-Mails bleiben im Agent-Eingang offen.
- Gleichzeitig legt die App sie im Monatsabschluss als Entwürfe an.
- Sie erscheinen deshalb sowohl im Eingang (25) als auch unter „Vorbereitet, wartet auf dich“.

### 2.2 Die 30 wartenden Arbeiten [Code-Analyse]

- „Vorbereitet, wartet auf dich“ ist die Summe aus zwei Teilen (`persUebersicht`):
  - fertig geprüfte Beiträge
  - offene Beleg-Vorgänge im Monatsabschluss. Ein Paar aus Rechnung und Zahlungsbestätigung zählt als **ein** Vorgang, damit nichts doppelt gebucht wird.
- Beide Arten darf die AI nach den Regeln **nicht** selbst abschließen:
  - Buchen ist eine finanzielle Entscheidung.
  - Veröffentlichen ist eine externe Veröffentlichung.
- Bei den Belegen fehlen meist Betrag, Rechnungsnummer, Zahlungsstatus und Frist. Diese Angaben stehen nur in der E-Mail bzw. im Beleg selbst. Der Agent sieht von E-Mails nur die Kopfzeilen.

Einordnung nach den Klassen des Auftrags:

| Klasse | Anteil |
|---|---|
| persönliche Entscheidung (Buchen) | Belege |
| externe Veröffentlichung | Beiträge |
| fehlende Angaben | Belege, Angaben nur im Original |
| Sicherheitsfreigabe, technische Grenze | 0 |
| unnötig wartend | **nicht feststellbar**, da die Produktionsdaten nicht lesbar sind |

### 2.3 Abweichende Zahlen [Code-Analyse]

| Beobachtung | Ursache |
|---|---|
| 4 Entscheidungen im Eingang, 2 in der Übersicht | Der Eingang zählt Entscheidungsvorlagen des Agenten. „Entscheidung nötig“ zählt Entscheidungen der App (`decisionsList`). Die Quellen sind verschieden, kein Fehler. |
| 23 erkannt (gleitend), „unbekannt“ in der Messung | Der Agent zählt erkannte Probleme nicht. Die gleitende Sicht kommt aus Agent-Aufträgen und App-Aktionen. |
| 76 Routinen und 101 Tests gegenüber 15 und 28 | Andere Zeiträume (gleitend bis jetzt bzw. fester Zeitraum) und andere Quellen (nur Agent-Zähler bzw. Agent und Gerät). |
| 5,6 h gegenüber „unbekannt“ | 5,6 h ist eine Schätzung aus festen Minutenwerten je erledigter Art. Gemessen wird die Zeitersparnis nicht. |
| Erledigter Meetup-Befund mit Titel „… ohne Ort“ | **Fehler.** Der Titel blieb trotz Status „erledigt“ unverändert (`vorberichtVerbinden`). Außerdem galt der Befund schon als erledigt, wenn irgendein späteres Meetup einen Ort hatte. |

### 2.4 Überwachung der Webseite [geprüft am 24.12., nur lesend]

- `vivalink.me` und die technische Cloudflare-Adresse liefern **denselben Inhalt**. Die Prüfsumme der Startseite ist identisch.
- Auf **beiden** fehlen alle vier Header: nosniff, Schutz vor Einbettung (Framing), Referrer-Policy und CSP. Auch HSTS fehlt.
- Die Befunde gelten also auch für die Hauptadresse und haben eine gemeinsame Ursache. Es ist kein doppeltes Problem.
- Die Webseite gehört nicht zu den Workern dieses Repositorys (Bereitstellungssperre: nur agent, ki und sync). Sie wurde **nicht** verändert.

Vorschläge, nur der Gründer entscheidet:
1. Die überwachte Adresse in der App auf `https://vivalink.me/` umstellen. Der Agent schlägt das bereits als Vorgang „Hauptadresse der Webseite“ vor. Verlauf und Messwerte bleiben unter dem festen Schlüssel „webseite“ erhalten.
2. Header setzen, entweder im Worker der Webseite oder kostenlos über Cloudflare „Transform Rules → Response Header“:
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `X-Frame-Options: DENY` bzw. `frame-ancestors 'none'`
   - eine CSP, zunächst als `Content-Security-Policy-Report-Only`, damit eingebundene Inhalte nicht brechen.
3. Priorität: mittel. Es gibt kein Formular und keine Anmeldung auf der Webseite, das Risiko ist gering. Die Maßnahme ist aber kostenlos und schnell.

Die Supabase-Anzeige war missverständlich. Sie hieß „Supabase (Server der Apps)“, geprüft wird aber nur, ob eine Edge Function antwortet. Sie heißt jetzt „Supabase-Funktion (nur Erreichbarkeit)“.

## 3. Umgesetzt (Code und Tests, nicht bereitgestellt)

**Agent 1.21.0: Familien im Eingang** (`server/agent-auftrag.mjs`, `eingangFamilie`)
- Technische Meldungen mit wechselndem Schlüsselteil bilden eine Familie. Der neueste Stand bleibt offen.
- Ältere Stände werden als „durch neueren Stand ersetzt: …“ mit Verweis erledigt.
- Nichts wird gelöscht. Erledigte Vorgänge bleiben 90 Tage nachlesbar, und jeder Statuswechsel wird protokolliert.
- **Nie** zusammengeführt werden:
  - externe Nachrichten, E-Mails und Belege
  - Entscheidungsvorlagen
  - Vorgänge mit Aktion
  - Claude-Ergebnisse
- Die Grenze je Lauf (10) bleibt.
- Neu sind der Zähler „ersetzt“ und der erklärende Text „Eingang ↔ Warteschlange“.

**Agent 1.21.0: fortlaufende Messung** (`messungFortlaufend`)
- Wochen zu je 7 Kalendertagen ab dem Tag nach dem festen Zeitraum, mit denselben Zählregeln.
- Angezeigt werden höchstens die letzten 4 Wochen. Die laufende Woche gilt nicht als Endwert.
- Tage ohne Aufzeichnung gelten als unbekannt, nicht als 0.
- Der feste Zeitraum, sein Beginn und seine Bewertung bleiben **unverändert**. Ein Test prüft das ausdrücklich.

**Agent 1.21.0: Supabase-Bezeichnung**
- Neue Bezeichnung wie in 2.4 beschrieben. Schlüssel und Verlauf bleiben unverändert.

**App 2.58.0: Zusammensetzung der wartenden Arbeiten**
- Der Überblick zeigt je Art Anzahl, Grund, Berechtigungsgrenze und die häufigsten fehlenden Angaben.
- Die Zahl selbst bleibt unverändert.
- Neu ist auch die Abgrenzung „Entscheidung nötig“ gegenüber den Entscheidungsvorlagen im Eingang.

**App 2.58.0: Messung**
- Fortlaufende Wochen werden angezeigt.
- Neuer Abschnitt „Warum die Zahlen an verschiedenen Stellen abweichen“ mit sechs Definitionen.

**App 2.58.0: Eingang geordnet**
- Zeigt die Zahl der ersetzten technischen Stände und den Unterschied zwischen Eingang und Warteschlange.

**App 2.58.0: Meetup-Befund (Fehlerbehebung)**
- „Erledigt“ gilt nur noch für dasselbe Meetup, also das gleiche Datum, und trägt dann das Ergebnis im Titel: „Ort eingetragen (im Vorbericht noch ohne Ort)“.
- Ist inzwischen ein anderes Meetup eingetragen, gilt der Befund nicht als erledigt.

**Eigene Codekorrektur: Testregeln aus dem Repository** (`testRegeln` in `scripts/ki-analyse.mjs`)
- Ursache des Scheiterns von fehler-7 am 24.12.: Der eigene Test importierte eine Datei aus `js/`, die es nicht gibt. App-Dateien unter `js/` sind keine Module.
- Jede Korrekturanfrage enthält jetzt:
  - die erlaubten Importe
  - die tatsächlich vorhandenen Hilfsfunktionen aus `tests/helpers.mjs`
  - den Weg über `page.evaluate`
- Die Regeln sind für jede Aufgabe gleich und enthalten **keine** Lösung. Ein Test prüft gegen die Patches und Abnahmetests der Übungen 1, 7 und 8, dass nichts davon in den Regeln steht.

## 4. Nicht erreicht oder nicht umgesetzt (mit Ursache und nächstem Schritt)

| Ziel | Ursache | Bisher erreicht | Bester nächster Schritt |
|---|---|---|---|
| CPU des Agenten unter die Free-Grenze von 10 ms | Messung nur über Cloudflare. Den Zugang hat Claude nicht mehr und darf ihn nicht zurückbekommen. | Risiko benannt (p50 56 ms, gemessen am 23.12.) | Nach der Bereitstellung von 1.21.0 die CPU-Werte im Cloudflare-Dashboard ansehen (Gründer); danach gezielt kürzen |
| Blindtests mit neuen unbekannten Fehlern | Übungen und Pipeline laufen nur von `main` aus (`ki-korrektur.yml`, `github.ref == refs/heads/main`). Neue Übungen und Testregeln wirken erst nach dem Zusammenführen. | Testregeln gegen fehler-7 vorbereitet | Nach Freigabe und Zusammenführen: fehler-7 erneut prüfen und neue Übungen fehler-9 bis fehler-12 anlegen. Claude schreibt sie ohne Lösungshinweise für die KI. |
| Dynamische Ausgabegrenze und Denkstufe (KI-Worker 1.7.0) | Nicht begonnen, weil vorher P1 (Eingang) Vorrang hatte. Eine Bereitstellung bräuchte ohnehin eine Freigabe. | – | Eigener Schritt mit Formatprobe |
| Instagram- und Wochenanalyse durch die eigene KI statt durch Claude | Nicht begonnen | – | Zwei Wochen Parallelbetrieb (Vorschlag 2.58, Punkt 13) |
| 11-Schritte-Ablauf für Geschäftsarbeit | Die Bausteine sind seit 2.41 bis 2.57 vorhanden (Kreislauf, Lösungsweg, Wirkungsprüfung). Engpass sind nicht fehlende Schritte, sondern fehlende **Berechtigungen und Daten**, siehe 2.2. | Ursache belegt | Kategoriefreigabe „Belege mit eindeutigen Angaben vorbereiten“ prüfen (Gründer) – **keine** eigenmächtige Erweiterung |
| „Unnötig wartende“ Arbeiten ausführen | Die Produktionsdaten sind nicht lesbar. Alle erkennbaren Arten brauchen den Gründer. | Gründe sichtbar gemacht | Nach der Bereitstellung den Überblick in der App ansehen |

## 5. Abhängigkeit von Claude (vier Klassen) [Code-Analyse + Angabe Gründer]

| Klasse | Bereiche |
|---|---|
| vollständig unabhängig | Lauf des Agenten (alle 15 Min.), Gesundheitscheck, Webüberwachung, E-Mail-Kopfzeilen, Eingang ordnen (ab 1.21.0 auch technische Familien), KI-Analysen (7 von 7 im Messzeitraum), Messung |
| vorbereitet, nicht nachgewiesen | eigene Codekorrektur (fehler-8 9/9 als Übung, fehler-7 3/9; kein echter Produktionsfehler behoben), Testregeln (2.58), fortlaufende Messung |
| gelegentlich | Recherche über das Claude-Postfach (1 Ergebnis im Eingang), Entwicklungsaufträge |
| zwingend | Weiterentwicklung der App und des Agenten (Claude Code), Instagram-Entwürfe und Wochenanalyse (geplante Aufgabe montags), Wartungslauf montags, Störungsprüfung 4× täglich (ohne GitHub-Zugriff, nur Bericht) |

Keine notwendige Verbindung wurde entfernt. Der Cloudflare-Zugang wurde nicht wiederhergestellt.

## 6. Tests

- **Lokal:** `npm run test:local` (node, chromium-desktop, iPhone, iPad). Ergebnis siehe Abschlussbericht.
- **Neu:**
  - `tests/agent-1210.spec.mjs` (4)
  - `tests/ki-regeln-258.spec.mjs` (3)
  - `tests/ui-258.spec.mjs` (3 × iPhone/iPad)
  - Layoutprüfung für fortlaufende Messung, Abgrenzung und Eingang
- **Angepasst, nur Bezeichnungen und Versionen:**
  - Versionserwartung 1.21.0 in 10 Agent-Tests
  - Supabase-Bezeichnung in `tests/ueberwachung-probe.spec.mjs`
- **WebKit** läuft nur in GitHub Actions.
- Bestandene Tests sind **keine Garantie** für echte Geräte und echte Produktionsdaten. Wie sehr die Familien den echten Eingang verkleinern, ist erst nach der Bereitstellung messbar. Erwartet: deutlich weniger technische Hinweise. Eine Zahl wird hier bewusst nicht genannt.

## 7. Bewertung (0–100 %, alle Werte [geschätzt])

Grundsatz: Ohne Bereitstellung steigt keine Bewertung. Vorbereitete Fähigkeiten zählen erst, wenn ihre Wirkung im Betrieb belegt ist.

| Bereich | vorher | nachher | Begründung |
|---|---|---|---|
| Persönliche Management-Assistenz | 90 | 90 | Erklärungen verbessert, im Betrieb nicht nachgewiesen |
| Technische Überwachung | 85 | 85 | Supabase-Bezeichnung und Header-Befund geklärt; Header selbst fehlen weiter |
| Selbstständige Problemerkennung | 75 | 75 | unverändert |
| Geschäftliche Selbstständigkeit | 30 | 30 | 1 selbst abgeschlossene Arbeit in 7 Tagen; Engpass sind Berechtigungen und Daten |
| Weitgehend autonome Unternehmensassistenz | 55 | 55 | unverändert |
| Eigenständige Internetrecherche | 35 | 35 | unverändert, gelegentlich über Claude |
| Eigenständige Fehlerbehebung | 25 | 25 | kein Produktionsfehler durch die eigene KI behoben |
| Eigenständige Softwareweiterentwicklung | 20 | 20 | Übung fehler-8 erfolgreich, Testregeln vorbereitet, Blindtest offen |
| Unabhängigkeit von Claude Code | 30 | 30 | Entwicklung weiterhin zwingend über Claude |
| Nahezu vollständige Autonomie | 20 | 20 | unverändert |

Drei Ziele des Gründers (getrennt bewertet, Orientierungswerte):
- Ziel 1: **93 %**, unverändert.
- Ziel 2: **73 %**, unverändert. Nach der Bereitstellung von 1.21.0 und dem Nachweis eines kleineren Eingangs sind etwa +2 möglich.
- Ziel 3: **32 %**, unverändert.

## 8. Was der Gründer tun muss

1. Pull Request prüfen und das Zusammenführen freigeben. Danach Agent 1.21.0 über den geschützten Ablauf bereitstellen.
2. Optional: In der App die überwachte Webseite auf `https://vivalink.me/` umstellen.
3. Optional: Die Header der Webseite setzen (Abschnitt 2.4).
4. Nach der Bereitstellung die Eingangszahl einen Tag später ansehen und die CPU-Werte des Agenten im Cloudflare-Dashboard prüfen.
