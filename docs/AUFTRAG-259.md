# Entwicklungsauftrag 2.59.0 (27.12.2026) – Fehlerursachen, automatische Fehlerlage, Bericht

Stand: 27.12.2026 · Entwicklungszweig `claude/vivalink-ai-audit-5jsxqp` (enthält 6832230) · **nicht veröffentlicht** (Merge nur nach Freigabe).
Kennzeichnung: **[belegt]** = durch Lauf, Test oder Protokoll nachgewiesen · **[Code]** = aus dem Programmcode abgeleitet · **[Annahme]**.

## 1. Gefundene Ursachen und Behebungen

### 1.1 Tests #666 (27.12., WebKit-iPhone, „Service Worker nach 30 s nicht bereit“, Zustand installing)
- **Ursache [belegt]:** `reloadReady()` in `tests/helpers.mjs` lud die Seite neu, während der erste Service Worker noch installierte. WebKit bricht diese Installation dabei nicht sauber ab: Der Worker bleibt dauerhaft in „installing“, unabhängig von der Wartezeit.
- **Wiederkehrend:** Gleicher Fehler in #586 (16.12.). Die damalige Korrektur e4bf3e8 betraf nur einen Test, die gemeinsame Hilfsfunktion blieb fehlerhaft.
- **Behebung:**
  - `reloadReady()` wartet zuerst das Ende der Installation ab (`swInstallAbwarten`), dann wird neu geladen.
  - Hängt die Installation **ohne** Neuladen 30 s, meldet der Test das als echten Installationsfehler. Das ist kein Testablauf-Problem.
  - **Keine** Zeitgrenze erhöht, kein Test übersprungen.
- **Nachweis:**
  - Chromium iPhone/iPad lokal grün (44 Tests rund um Update, Sync und PWA).
  - **WebKit ist nur in GitHub Actions prüfbar.** Weil der Fehler gelegentlich auftritt, ist ein einzelner grüner Lauf kein Beweis. Die neue Fehlerlage (2.2) wertet ihn erst nach 5 grünen Folgeläufen ohne Rückfall als „bestätigt behoben“.

### 1.2 Tests #663 (Synchronisierungs-Größentest)
- **Ursache [belegt]:** Der Vergleich des Serverstands lief gleichzeitig mit dem regulären automatischen Sync von Gerät c (`syncSoon`).
- **Behebung:**
  - Die Geräte a–c werden vor der Momentaufnahme ruhiggestellt (Zeitgeber löschen, letzter Sync, Zeitgeber löschen).
  - Neu wird zusätzlich geprüft, dass Gerät d **nichts schreibt**. Die Prüfung ist also strenger geworden.

### 1.3 „Parallelbetrieb Kontrollabruf“ (privates Repository, Fehler-E-Mails seit 17.12.)
- **Kein technischer Fehler [belegt]:** Der Abgleich meldet seit 17.12. dieselbe **echte, beabsichtigte** Abweichung:
  - `zahlungen_30_tage_eur`: alte Sicht 15,98 €, neue Sicht 39,95 €;
  - das sind echtes Stripe-Live-Geld von Konten, die als **Testkonto** eingestuft sind (alle 11 Konten).
- **Erster Lösungsansatz verworfen:** Eine neue Ursachenklasse sollte die Abweichung „erklären“. Die Gegenprobe `tests/abgleich-zufall.sql` schlug fehl, weil dieser Alarm **absichtlich** so gebaut ist. Der Ansatz wurde vollständig zurückgenommen, die SQL ist unverändert.
- **Stattdessen:**
  - Gleiche, unveränderte Abweichung → Warnung statt Fehlschlag (Ausgang 3), also **keine tägliche Fehler-E-Mail mehr**.
  - Jede neue oder geänderte Abweichung schlägt weiter fehl, ebenso eine wöchentliche Erinnerung.
  - Bedeutung in einfacher Sprache, auch in der App: „echtes Geld von einem Testkonto – Einstufung prüfen oder ggf. erstatten“.
  - Tests: 8 neue Fälle (node:test) einschließlich des echten Verlaufs. Die SQL-Prüfsuiten auf PG17 sind unverändert grün.
- **Stand:** Zweig `claude/vivalink-ai-audit-5jsxqp` im privaten Repository (c0fa768), **nicht zusammengeführt**.
- **Grenze:** Am 01.01.2027 beendet die Kostenbremse den Parallelbetrieb planmäßig (Ende 31.12.). Das erzeugt **eine** letzte Meldung.

### 1.4 Node.js-20-Warnung
- `actions/cache@v4` → `@v5` in `tests.yml` (Node 24, gleiche Eingaben geprüft).
- VL Test: `upload-pages-artifact`/`deploy-pages` → v5 wie die Vorlage `tools/vl-test/`. Direkt im Test-Repository (ec96d9a), das ist ohne Freigabe erlaubt.
- Privates Repository: checkout/setup-node → v5 (auf dem Zweig).

### 1.5 Fehlgeschlagene Selbstdiagnose-Läufe (22.–24.12.)
- **Alle berechtigt [belegt, Protokolle]:**
  - Tests auf main rot;
  - Agent noch nicht auf dem Programmstand, in der Zeit zwischen Zusammenführung 2.58 und der Bereitstellung 1.21.0 durch den Gründer;
  - veröffentlichte App kurz abweichend.
- Seitdem grün. Keine Korrektur nötig.

### 1.6 Warum seit 23.12. kein Bericht kam
- **Ursache [belegt]:** Es gibt keinen wiederkehrenden Berichtsweg.
  - Entwicklungsberichte entstehen nur in Claude-Sitzungen. Sie wurden ausdrücklich angehalten („noch nicht mit 2.59 beginnen“).
  - Die geplanten KI-Aufgaben waren einmalig; die letzte lief am 24.12.
  - Die Selbstdiagnose prüfte nur den **letzten** Testlauf und schrieb nur in GitHub, nicht in die App.
- **Behebung:** 2.2, Fehlerlage direkt in der App.

## 2. Neue Fähigkeiten

### 2.1 Gemeinsame Einordnung der Prüfläufe (`js/ci.js`) – App und Selbstdiagnose nutzen dieselbe Logik
| Fähigkeit | Umsetzung |
|---|---|
| Erkennen und erfassen | Alle Abläufe auf main der letzten 7 Tage. Fehlgeschlagene Jobs und Schritte sowie Testanmerkungen (Datei, Zeile, Meldung, Geräteprofil) über die **öffentliche, nur lesende** GitHub-Schnittstelle |
| Unterscheiden | `produktion` (Live-Prüfung, Selbstdiagnose, Wächter) · `test` · `infrastruktur` (Einrichtung/Netz, keine Tests gelaufen) · `werkzeug` (KI-Korrektur) · `bereitstellung` |
| Unzuverlässig vs. Programmfehler | Ist derselbe Programmstand auch grün → „unzuverlässiger Test oder Zeitabhängigkeit, Gegenbeweis nötig“ |
| Zusammenfassen | Signatur aus Fundstelle und Meldung ohne Zahlen: Die beiden SW-Fehlschläge (iPhone/iPad, 30 s/31 s) ergeben **einen** Fehler. In der Selbstdiagnose wird der Verlauf an die bestehende Störung angehängt statt doppelt gemeldet |
| Priorisieren | 1 = planmäßige Produktionsprüfung offen; 2 = wiederkehrender oder offener Testfehler; 3 = einzelne Infrastruktur. Von Hand gestartete, nie wiederholte Läufe sind kein Alarm |
| Wirkung prüfen | Status `offen` / `beobachten` (seitdem grün) / `bestaetigt_behoben` (≥ 5 Folgeläufe ohne Rückfall). **Grün allein ≠ behoben** |
| Übergabe vorbereiten | `ciAuftrag()`: nur Beobachtung (Ort, Meldung, Häufigkeit, Verlauf). Keine Lösung; ein Test prüft das. Infrastruktur wird nicht übergeben |

- **Anzeige:**
  - Startseite: Befund `sys-ci` nur bei Stufe 1–2.
  - „Mehr › Diagnose › Automatische Prüfläufe“: alle Einträge mit Einordnung.
  - Abruf höchstens alle 2 h mit ≤ 19 Anfragen. Bei Fehlern (offline, Abfragegrenze) bleibt die alte Lage, gekennzeichnet als veraltet.
- **Nur die veröffentlichte App fragt ab.** VL Test und Tests fragen nicht ab; der Test-Build entfernt den Eintrag aus der Sicherheitsrichtlinie.
- **Sicherheitsrichtlinie:** `connect-src` um `https://api.github.com` erweitert. Nur lesend, ohne Zugangsdaten, keine Unternehmensdaten.
- **Playwright:** Der Reporter `github` schreibt jeden fehlgeschlagenen Test als öffentliche Anmerkung. Erst damit kennt die Fehlerlage Datei und Zeile.
- **Selbstdiagnose:** wertet zusätzlich den 7-Tage-Verlauf aus. Neuer Katalogeintrag `tests-verlauf`, Feld `ciVerlauf` im JSON mit Korrektur-Kandidaten.
- **Echter Lauf gegen die heutigen Daten [belegt]:**
  - 60 Läufe, 5 fehlgeschlagen.
  - Erkannt wurde: SW-Fehler als „unzuverlässig, offen“ (2×); veraltete „Live-Prüfung KI“ vom 21.12. (siehe 4.); Selbstdiagnose „seitdem grün“.
  - Die Fundstelle fehlt dabei noch, weil die Anmerkungen erst ab diesem Stand geschrieben werden.

### 2.2 Tests
- `tests/ci-lage-259.spec.mjs` (Chromium/WebKit, iPhone/iPad): Einordnung, Zusammenfassung, Wirkung, Übergabe ohne Lösung, Abruf mit Abstand, Fehler beim Abruf, Anzeige, keine Abfrage ohne Adresse.
- `selbstdiagnose.spec.mjs`: Verlauf, Zusammenführen, Leserecht.
- `layout.spec.mjs`: Diagnose mit langen Meldungen.
- `kpi-v2.spec.mjs`: Bedeutung bei Geld-Abweichung.
- `verwaltung-live-adresse.spec.mjs`: exakte Sicherheitsrichtlinie.

## 3. KI-Korrektur

### 3.1 Übungen
| Übung | Lauf | Ergebnis |
|---|---|---|
| fehler-8 (24.12., #52) | Verfahren gezielt | 9/9 – erste vollständig selbstständige Lösung eines unbekannten Falls |
| fehler-7 (24.12., #51) | 2 Versuche | 3/9: eigener Test lud die App falsch |
| **fehler-7 erneut (27.12., #58, mit Testregeln aus 2.58)** | gezielt, 3 KI-Aufrufe | **gescheitert, anderer Grund [belegt]:** falsche Datei gewählt, danach Formatfehler. Die Tests wurden nicht erreicht. Die Testregeln haben den ursprünglichen Fehler nicht widerlegt, aber auch nicht helfen können: **Der Engpass liegt jetzt bei der Fundstellen-Suche.** |

- **Kein weiterer Versuch**, um Schleifen und Verschwendung zu vermeiden.
- Bilanz bei unbekannten Fällen: 1 von 2 gelöst. Für einen echten Betriebsfehler steht der Nachweis weiter aus.
- **Nächster sinnvoller Schritt [Annahme]:** Die Dateiauswahl im Verfahren `gezielt` sollte die Fundstelle aus der Fehlermeldung bzw. der CI-Anmerkung (2.1) stärker gewichten. Das ist ein allgemeiner Hinweis ohne Bezug zur Übungslösung.

### 3.2 Der SW-Fehler als realer Fall?
Bewusst **nicht** an die KI gegeben:
- Er tritt nur gelegentlich auf (WebKit unter Last). Das Kriterium „Regressionstest schlägt vor der Korrektur fehl“ lässt sich deshalb nicht erfüllen; ein „grüner“ Lauf wäre kein Beweis.
- Er war bereits behoben (1.1). Die KI hätte nur noch einen Fall mit bekannter Lösung bearbeitet, was die Regel ausdrücklich ausschließt.

### 3.3 Können fehlgeschlagene GitHub-Tests automatisch an die KI gehen?
- **Technisch vorbereitet:** Fehlerlage, Signatur, Wirkungsprüfung und `ciAuftrag` (Symptom ohne Lösung).
- **Nicht verbunden:** Der geplante Start nimmt nur Agent-Störungen und läuft nur mit `KI_KORREKTUR_AUTO=1`. Dieser Schalter bleibt **aus**.

### 3.4 Voraussetzungen für `KI_KORREKTUR_AUTO` (Vorschlag, Entscheidung nur durch den Gründer)
1. Quelle „ci“ in `ki-korrektur.yml`, nur für Fehler mit Fundstelle, die **deterministisch reproduzierbar** sind; der Regressionstest muss vor der Korrektur rot sein.
2. Mindestens 2 weitere unbekannte Übungen mit 9/9, davon eine mit Fundstelle außerhalb einer einzelnen Funktion.
3. Wirkungsprüfung über ≥ 5 Folgeläufe (vorhanden) als Abschlusskriterium im Korrekturbericht.
4. Doppelstart-Schutz je Signatur (vorhanden über die Signatur, aber im Ablauf noch nicht genutzt).
5. Unverändert: nur Entwurfs-PR, kein Merge, main-schutz, Not-Aus, Tagesgrenze.

## 4. Offen und Entscheidungen für den Gründer
1. **Geld-Abweichung:** 39,95 € Live-Geld auf Testkonten seit 17.12. Prüfen, ob ein echter Kunde als Testkonto eingestuft ist (Einstufung korrigieren) oder ob es ein eigener Test mit echter Karte war (ggf. erstatten).
2. **Zweig im privaten Repository** (`vivalink-verwaltung-intern`, c0fa768) zusammenführen? Ohne die Zusammenführung kommen bis 31.12. weiter tägliche Fehler-E-Mails.
3. **„Live-Prüfung KI“** (`live-ki.yml`) ist seit 02.12. veraltet: absichtlicher 403 „fremder Speicher“, die Prüfung „KI-Schutz“ deckt den Fall ab. Weiter behalten (wird nur von Hand gestartet) oder entfernen? Bis dahin zeigt die App sie als Stufe 2.
4. **Veröffentlichung 2.59.0** (Merge PR).

## 5. Grenzen und verbleibende Risiken
- Grüne automatische Tests sind **keine Garantie** für echte Geräte. WebKit läuft nur in GitHub Actions.
- Der SW-Fehler gilt erst nach 5 grünen Folgeläufen als bestätigt behoben.
- Die Fehlerlage nutzt die anonyme GitHub-Grenze von 60 Anfragen/Stunde je Netzadresse. Bei mehreren Geräten im selben Netz kann ein Abruf ausfallen; die alte Lage bleibt dann gekennzeichnet stehen.
- Manuelle Gerätetests: nicht nötig. Die neue Anzeige ist ein normaler Bereich ohne iOS-Sonderfunktion.
- Geschäftliche Selbstständigkeit (Punkt 5 des Auftrags): in diesem Auftrag nur die verständliche Bedeutung der Geld-Abweichung. Historische Forms-Anmeldungen bleiben strikt getrennt; daran wurde nichts geändert. Weitere Geschäftsarbeit wurde zugunsten der Fehlerursachen zurückgestellt.

## 6. Abhängigkeit von Claude
- **Neu ohne Claude:**
  - Fehler der Prüfläufe erkennen, einordnen, zusammenfassen, priorisieren und ihre Wirkung prüfen;
  - Anzeige in der App;
  - keine Fehler-E-Mail-Flut beim Kontrollabruf.
- **Weiter Claude:**
  - Ursachen nicht-deterministischer Fehler finden und beheben (1.1, 1.2);
  - Abgrenzung beabsichtigter Alarme (1.3);
  - Programmierung außerhalb eng umrissener Logikfehler (fehler-7).

## 7. Nachtrag 27.12.2026 (nach den Freigaben des Gründers)
### 7.1 „Live-Prüfung KI“ entfernt – Nachweis der Gleichwertigkeit
Jede Sicherheitsprüfung der alten Prüfung liegt jetzt in `tests/live-ki-schutz.spec.mjs` (Ablauf „Live-Prüfung KI-Schutz“). Gegen den echten KI-Worker 1.6.0 geprüft: 1 bestanden (27.12., ohne KI-Aufruf, ohne Verbrauch).

| Prüfung (alt) | Quelle alt | in KI-Schutz |
|---|---|---|
| Status 200, `service: vivalink-ki` | live-ki.spec | schon vorher |
| Tagesgrenze `budget < 10000` | live-ki.spec | **übernommen** |
| CORS-Antwort nur für die App-Adresse | live-ki.spec | **übernommen** |
| Status von fremder Webseite → 403 | live-ki.spec | **übernommen** |
| Chat von fremder Webseite → 403 | – | schon vorher |
| ohne Zugang / Zufallszugang / ungültige Tresor-Kennung → 401 `{"error":"unauthorized"}` | live-ki.spec | **übernommen** (vorher nur Zufallszugang, ohne Fehlerform) |
| GET auf Chat → 404 | live-ki.spec | **übernommen** |
| gelöschter Test-Zugang → 401 | live-ki-funktion.spec | **übernommen** |
| fremder, gültiger Tresor: Chat und Spracherkennung → 403 ohne Modellaufruf | – | schon vorher |

Nicht übernommen, weil keine Sicherheitsprüfung: echte KI-Antwort, Werkzeugaufruf, Nachrichtenformen, Spracherkennung, Gesprächsqualität, Qualitäts-Testset. Diese Prüfungen brauchen einen künstlichen Test-Tresor. Den weist der Worker seit 02.12. absichtlich ab, deshalb sind sie nicht mehr ausführbar. Die Dateien bleiben mit Hinweis erhalten (Grundlage für eine spätere Qualitätsprüfung mit dem Tresor des Gründers). Entfernt: `.github/workflows/live-ki.yml` und `tests/live-ki.spec.mjs` (vollständig übertragen).

### 7.2 Privates Repository
- Zweig nach `main` zusammengeführt (Freigabe), danach meldeart-Tests 8/8.
- Am echten Protokoll (80 Einträge) ergibt die Einordnung „bekannt seit 17.12., 31 Läufe“. Damit kommt:
  - bei jedem Lauf ein sichtbarer Hinweis;
  - **einmal pro Woche eine Fehler-E-Mail als Erinnerung**;
  - **sofort eine Fehler-E-Mail** bei neuer oder veränderter Abweichung.
- Neu im privaten Repository: eine nur lesende Abfrage zur Aufschlüsselung der Abweichung.
  - Eine Zeile je Zahlung: Zeitpunkt, Betrag, Kontokürzel, Einstufung, Stripe-Modus, Gründe.
  - Ohne Personendaten; Summen auf künstlichen Daten gegen den Abgleich geprüft.
- Beträge und Zeitpunkte stehen nur dort, nicht in diesem öffentlichen Repository.

### 7.3 Geplante Claude-Aufgaben
- Sie laufen: Die Störungsprüfung startet viermal täglich, zuletzt 27.12. 11:37 Uhr (Berlin), mit dem Ergebnis „Keine offene Störungsmeldung, kein Agent-Auftrag“ nach 15 s.
- Ohne Befund gibt es bewusst keine Push-Nachricht.
- Die Wochenaufgaben laufen montags (zuletzt 21.12., nächster Lauf 28.12.).
- Am 24.12. endeten nur die einmaligen KI-Übungsläufe.
- Kein Fehler, keine Änderung nötig.
