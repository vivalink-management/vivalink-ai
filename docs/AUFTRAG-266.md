# Auftrag 2.66.0 – Bericht (31.12.2026)

Zweig `claude/vivalink-ai-2-66`. Baut auf 2.65 auf und enthält die späten Commits von #98: Blindtest-Doku Tag 1 und Korrektur zum Monatsende. Entwurfs-PR, **nicht zusammengeführt**. Er wartet auf deine ausdrückliche Freigabe.
Der KI-Worker 1.7.0 ist **nicht bereitgestellt**. Die Bereitstellung braucht eine eigene Freigabe und kommt erst nach der Blindrunde. `KI_KORREKTUR_AUTO` bleibt aus. Die Blindrunde 2.61 läuft unverändert auf `main` 07c27bd.

## 1. Freigabe 2.65.0 (§1) und Veröffentlichungsplan 2.62–2.65 (§10)

**Stand der Bedingungen (31.12., 07:30 UTC)**

| Bedingung | Stand |
|---|---|
| 2.62, 2.63, 2.64 ordnungsgemäß veröffentlicht | noch nicht (warten auf das Ende der Blindrunde, 04.01.) |
| Blindrunde abgeschlossen | Tag 1 erledigt; Tag 2–5 am 01.–04.01. |
| Prüfungen der Entwurfs-PRs | #98 grün (nach Korrektur zum Monatsende), #100 und #101 grün; #99 wird vor dem Zusammenführen neu geprüft |
| Keine relevanten Sicherheits- oder Funktionsfehler | keine offenen bekannt; Live-Prüfung „Veröffentlichung“ nach 2.61 rot, die Ursache ist in 2.62 behoben |

**Ablauf ohne unnötiges Warten.** Kein Pflichtschritt wird übersprungen; die Blindrunde bleibt unberührt.
1. **Vorbereitung jetzt (nur Entwicklungszweige):** Die Kette wird vorab zusammengeführt (#98 → 2-63 → 2-64 → 2-65 → 2-66). So enthält jeder Zweig schon seinen Vorgänger. Die Simulation `main ← #98 ← #99 ← #100 ← #101` lief konfliktfrei. Das Ergebnis ist gleich 2.65 plus Blindtest-Doku.
2. **Nach dem letzten Blindlauf (04.01.):**
   - Der Doku-Commit von Tag 5 kommt auf #98.
   - Danach wird die Kette einmal neu zusammengeführt. Die vier CI-Läufe laufen **parallel** statt nacheinander.
3. **Je Version nacheinander:**
   - Zusammenführen.
   - Pages-Version prüfen.
   - Live-Prüfungen ausführen: Veröffentlichung, Agent, KI-Schutz, Speichergrenze, Verwaltung.
   - VL Test aktualisieren (Symbol unverändert).
4. **Agent-Bereitstellung nur einmal, bei 2.63:**
   - Agent 1.22.0 enthält auch das berichtigte Token-Datum aus 2.62. Eine eigene Bereitstellung für 2.62 entfällt.
   - Danach läuft die Recherche-Probe als Funktionsprüfung der Webrecherche, die Bedingung für V4.
5. **2.64 und 2.65** wie Schritt 3, ohne Agent-Änderung.
6. **2.66** erst nach deiner ausdrücklichen Freigabe. Den KI-Worker 1.7.0 stelle ich nur nach eigener Freigabe bereit, danach folgt eine Prüfprobe.

## 2. Antwortformate (§3)

Neu ist eine **deterministische Normalisierung** in `scripts/ki-antwort.mjs`. Sie arbeitet ohne zusätzlichen KI-Aufruf.

**Was gelesen wird**

| Format | Behandlung |
|---|---|
| bestehendes Blockformat | unverändert |
| Unified Diff, auch im ```diff-Zaun | gelesen, wenn die Kopfzeilen `--- a/p` / `+++ b/p` gleich sind und ein `@@`-Abschnitt vorhanden ist |
| −/+-Zeilen ohne Trennzeile „=======“ | gelesen, wenn jede Zeile eindeutig markiert ist |
| −/+-Präfixe mit Trennzeile | wörtlicher Treffer zuerst; sonst ohne Präfixe |
| einzelner Codezaun im Block, Markdown-Zierrat, „:“ nach dem Schlüsselwort | entfernt bzw. toleriert |
| verschobene Einrückung | wie bisher |

**Was weiter abgelehnt wird**
- unmarkierte Zeilen zwischen Änderungen;
- nur ergänzte Zeilen ohne Bezugszeile;
- mehrdeutige Stellen;
- Umbenennen und Löschen;
- `../`- und `.github`-Pfade, neue Programmdateien außerhalb der Regeln;
- Abschnitte ohne `@@`;
- Widerspruch zwischen Block und Diff;
- abgeschnittene Blöcke;
- als Minuszeile getarnte Trennzeilen.

Jede Normalisierung wird als Toleranz ausgewiesen. Danach laufen **dieselben** Herkunfts-, Eindeutigkeits-, Sperr- und Testprüfungen.

**Belege**
- `tests/ki-format-266.spec.mjs`: 26 Tests, davon 17 Ablehnungs- und Manipulationsfälle.
- Die echte, abgelehnte Antwort aus Blindtest fehler-13 wird **offline** gelesen. Die Herkunftsprüfung besteht, und der Diff ist fachlich gleich der richtigen Korrektur.
- Die Antwort steht nicht im Repository, damit keine Übungslösung offengelegt wird.

## 3. Leere und abgeschnittene Antworten (§4, fehler-15)

| Untersucht | Befund |
|---|---|
| Denk- gegenüber sichtbaren Token | beide Versuche 5.000/5.000 Token, 0 Zeichen Antwort: Die Denkphase (gpt-oss, Standard „medium“) hat die Ausgabegrenze verbraucht |
| Kontextlänge | ca. 6.600 Token bei 128.000 Token Fenster – **nicht** die Ursache |
| Wiederholung | zweiter Versuch unter fast gleichen Bedingungen (22.107 gegenüber 22.266 Zeichen) |
| Modellparameter | laut Cloudflare-Beschreibung Denkaufwand low/medium/high, abschalten nicht möglich; der Parameter steht dort nur in der Responses-Form – ob die messages-Form ihn annimmt, ist **unbelegt** |

**Umsetzung**
- **Keine identische Wiederholung:** Ein Fingerabdruck aus Inhalt und Bedingungen sperrt das erneute Senden einer Anfrage, die schon leer zurückkam.
- **Bedingungswechsel beim nächsten Versuch:**
  - Ausschnitte nur aus der Analyse-Datei, höchstens 6.000 Zeichen;
  - ohne Muster, Erfahrungsliste und Diagnosebuch;
  - Bitte um eine direkte Antwort;
  - Denkaufwand „niedrig“.
- Nach **zweimal leer** wird abgebrochen. Der dritte Aufruf wird nicht verschwendet.
- Ein Ersatzmodell ist vorbereitet, aber standardmäßig aus. Die Bedingungen der Blindrunde bleiben so unverändert.
- **KI-Worker 1.7.0:**
  - Denkaufwand nur für gpt-oss und nur auf Anfrage;
  - bei Eingabefehler einmal ohne den Parameter, gekennzeichnet „nicht_unterstuetzt“;
  - Denk-Token in `usage`.
- Belege: `tests/ki-leer-266.spec.mjs` mit 8 Tests und Gegenprobe; ohne die Sperre wird der Test rot.
- **Wirkung am echten Modell unbelegt:** Erst die Probe `umfang-1` nach der Blindrunde zeigt, ob „niedrig“ die leeren Antworten verhindert.

## 4. Modellwahl (§5) – `docs/KI-MODELLWAHL.md` §6

| Aufgabe | Erste Wahl | Datenlage |
|---|---|---|
| Diagnose | gpt-oss-120b | Datei 6/6, Ursache 4/6 ganz (2.60), fehler-13 richtig – kein Vergleichsmodell |
| Korrektur, Mehrdateiänderung, Tests, neue Funktionen | gpt-oss-120b | einziges Modell mit fachlich richtigen Korrekturen; je 1–4 Fälle |
| Strategie, Marketingtexte, Recherche-Auswertung | llama-3.3 (Chat, unverändert) | **kein Vergleich** |

- Eine belastbare Rangfolge der kostenlosen Modelle gibt es **nicht**. Seit dem 19.12. hat kein anderes Modell an einem Programmierfall gearbeitet.
- Der Vergleich ist für die Zeit nach der Blindrunde vorbereitet:
  - Formatprobe `umfang-1` mit großem Kontext;
  - Planeintrag `<modell>:niedrig`;
  - 3 Tage im kostenlosen Kontingent;
  - nur erfundene Aufgaben, keine Überanpassung an Übungen.

## 5. Programmierfähigkeit und Selbstverbesserung (§6, §7)

**Ursache je Fehlversuch** (`ursacheArt`), unterschieden in:
- **Modell:** leer, abgeschnitten, Format, verbotener Pfad;
- **Werkzeug:** Umgebung, oder eine damals abgelehnte Antwort, die das **heutige** Werkzeug liest;
- **fachlich:** Tests rot, eigener Test defekt, Folgeänderung fehlt, Diagnose ohne Beleg gewechselt, Wiederholung;
- **Steuerung:** bewusst nicht gesendet, wird nicht gezählt.

Tag 1 eingeordnet: fehler-13 war ein **Werkzeug**fehler (jetzt behoben), fehler-15 eine **Modellgrenze** (Bedingungswechsel vorbereitet).

**Verbesserungsaufträge** (`verbesserungsAuftraege`)
- Sie entstehen nur bei Häufung (≥ 2), dedupliziert, und offene Aufträge werden nicht doppelt angelegt.
- Eine erledigte Maßnahme, deren Ursache danach erneut ≥ 2× auftritt, wird als „ohne Wirkung“ an dich gemeldet. So entsteht keine wiederkehrende Aufgabe ohne Fortschritt.
- Die beiden Maßnahmen von 2.66 sind in `scripts/ki-erfahrung.json` als erledigt vermerkt.
- Tests: `tests/ki-ursache-266.spec.mjs`.

## 6. Geschäftliche Selbstständigkeit (§8)

**Warum Arbeitspakete beim Gründer landen**

| Art | Schritt | Stand |
|---|---|---|
| intern erlaubt, schon automatisch | Erfolgskontrolle erinnern, Vorbewertung, Recherche läuft, Fristen/Wissen über Kategorie-Freigaben | ✓ |
| technisch möglich, bisher nicht automatisch | Recherche „Meetup-Ort“ zeigte einen Kopierauftrag an Claude, obwohl der Agent sie selbst kann | **2.66 umgesetzt** (unten) |
| braucht wirklich eine Freigabe | Paket übernehmen (Stufe 2, absichtlich ohne Kategorie-Freigabe), Entscheidung zwischen Optionen | unverändert |
| Außenwirkung | Veröffentlichen, Senden, Zahlen, Verträge | bleibt ausgeschlossen |

**Umgesetzt:** Paket und Chat „Meetup-Ort“ zeigen keinen Kopierauftrag mehr, wenn alle Voraussetzungen erfüllt sind:
- Internetrecherche eingeschaltet;
- Zusammenfassung freigegeben;
- Startregion bestätigt.

„Wer handelt“ zeigt dann „selbstständig“. Fehlt eine Voraussetzung, bleibt der bisherige Weg. Nutzergewinnung (Gruppen, Vereine) deckt die eigene Recherche nicht ab, dort ändert sich nichts. Es gibt keine neue Berechtigung. Test: `tests/paket-recherche-266.spec.mjs` (Desktop, iPhone, iPad) mit Gegenprobe.

**Vorschlag zur Entscheidung (nicht umgesetzt):** eine Kategorie-Freigabe „Arbeitspakete ohne Außenwirkung übernehmen“.

| | |
|---|---|
| Umfang | höchstens 2 je Woche, 30 Tage befristet, widerrufbar |
| Ausgeschlossen | Finanzen, Außenwirkung, Ansätze, die früher nicht gewirkt haben |
| Wirkung | nur Maßnahme mit Erfolgskontrolle plus Entwurf einer Entscheidungsvorlage; Rückgängig-Punkt |
| Nutzen | Der Gründer prüft Ergebnisse, statt jedes Paket anzustoßen |
| Risiko | interne Aufgabenliste füllt sich mit falsch priorisierten Maßnahmen (umkehrbar) |

**Nicht gemacht, weil es Scheinaktivität wäre:** Marketing- oder Finanzauswertungen ohne Daten, Meetup-Vorbereitungen ohne Termin.

## 7. Claude-Ablösung (§9)

**V1/V2-Überwachung (echte Läufe)**
- Der nächtliche Testlauf (Plan 02:17 UTC) startet bei GitHub seit dem 25.12. regelmäßig **6–7 Stunden später** (08:42–09:52 UTC).
- Die Grenze der Selbstdiagnose (30 h) fängt das ab. Eine Fehlmeldung entsteht dadurch nicht.
- Die Selbstdiagnose lief zweimal täglich grün, der Wächter alle Läufe grün.
- Der erste Wartungslauf nach V1/V2 ist am 04.01. Der Nachweis gilt erst nach zwei Wochen.

**Echte Ablösung in 2.66:** Die Recherche zum Meetup-Ort braucht keinen Kopierauftrag an Claude mehr. Wirksam wird das nach der Bereitstellung von Agent 1.22.0 (mit 2.63) und dem Einschalten durch dich.

V3 bleibt unverändert. V4 bleibt an die Bereitstellung und die Funktionsprüfung gebunden.

## 8. Zielbewertung (feste Methode, `docs/ZIELBEWERTUNG.md`)

**Unverändert 71 / 77 / 34 %.** Alles Neue ist entwickelt (E), aber nicht veröffentlicht und nicht im Betrieb belegt.
- **Ziel 1 – Nützlicher Management-Assistent:** 71 %. Die Ortsrecherche ohne Kopierauftrag hilft erst nach Veröffentlichung, Agent-Bereitstellung und Schalter.
- **Ziel 2 – Weitgehend autonome Management-KI:** 77 %. Formatnormalisierung und Umgang mit leeren Antworten beheben die zwei Ursachen von Tag 1. Belegt ist das erst durch echte Läufe nach der Veröffentlichung.
- **Ziel 3 – Nahezu vollständig autonomes KI-Management:** 34 %. Kein zusätzlicher Bereich wird bestätigt selbstständig.

## 9. Größte Hebel

1. Veröffentlichung 2.62–2.65 und die Agent-Bereitstellung 1.22.0, danach das Einschalten der Recherche. Damit werden mehrere entwickelte Fähigkeiten wirksam.
2. 2.66 mit KI-Worker 1.7.0: Die beiden Ursachen der gescheiterten Blindläufe sind im Werkzeug behoben bzw. vorbereitet.
3. Vergleich der Modelle mit `umfang-1`: Erst danach lässt sich ein Ersatzmodell begründet einsetzen.
4. Entscheidung über die Kategorie-Freigabe für Arbeitspakete (Abschnitt 6).

## 10. Verbleibende Grenzen

- Ob gpt-oss den Denkaufwand „niedrig“ in der messages-Form annimmt, ist unbelegt. Der Rückfall ist abgesichert, und die Wirkung ist offen.
- Die Normalisierung macht nur **eindeutige** Antworten lesbar. Fachlich falsche oder mehrdeutige bleiben abgelehnt; das ist gewollt.
- Für keinen Modellvergleich gibt es genug Fälle (je Aufgabe 1–6).
- Bestandene automatische Tests sind keine Garantie für echte Geräte. WebKit läuft nur in GitHub Actions.

## 11. Prüfungen

- Vollständiger lokaler Lauf `npm run test:local` am 31.12.: **2579 bestanden, 0 fehlgeschlagen**, 236 übersprungen. Übersprungen sind die Tests gegen den echten Worker (laufen in GitHub Actions) und die Deno-Tests (Download in dieser Umgebung gesperrt).
- Darin enthalten: `check:sensitive` sauber, `check:syntax` mit Version 2.66.0 einheitlich, `check:deploy`.
- Neue Tests:
  - `ki-format-266` (26);
  - `ki-leer-266` (8);
  - `ki-ursache-266` (2);
  - `paket-recherche-266` (Desktop, iPhone, iPad).
- Bei den Tests von Sperre und Paketweg habe ich eine Gegenprobe gemacht: Ohne die jeweilige Änderung werden sie rot.
- Angepasste Erwartungen, ohne einen Test abzuschwächen:
  - KI-Version 1.7.0 in `ki-160`, `ki-251`, `ki-code`, `ki-antwort-249`;
  - neues Feld `denken` in `antwortLesen`;
  - Aufgabenliste der Formatprobe um `umfang-1` ergänzt (die Prüfungen je Aufgabe gelten auch für sie).
- WebKit läuft nur in GitHub Actions.
