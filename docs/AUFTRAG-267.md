# Auftrag 2.67.0 – Bericht (31.12.2026)

Zweig `claude/vivalink-ai-2-67`, baut auf 2.66 (#102) auf. Entwurfs-PR, **nicht zusammengeführt**; er wartet auf deine ausdrückliche Freigabe.
- Die Blindrunde 2.61 läuft unverändert auf `main` 07c27bd.
- `KI_KORREKTUR_AUTO` bleibt aus.
- Keine neuen Berechtigungen, keine Kosten.

## 1. Freigaben 2.66.0 und KI-Worker 1.7.0 – Stand

**Bedingungen** (31.12., ca. 08:30 UTC):
- Blindrunde: Tag 1 erledigt, Tag 2–5 am 01.–04.01.
- 2.62–2.65: Entwurfs-PRs #98–#101, Prüfung „test“ am jeweiligen Kopf **grün**, ohne Konflikte.
- 2.66 (#102): Prüfung läuft.

**KI-Worker 1.7.0** stelle ich erst nach der Blindrunde bereit, nur über den geschützten Ablauf „KI-Worker bereitstellen“. Danach prüfe ich:

| Prüfung | Wie |
|---|---|
| Funktion | Live-Prüfung „KI-Schutz“ (Zugriffsschutz, Antwort) |
| Kompatibilität mit App und Agent | Live-Prüfung „KI-Schutz“ und „Agent“ (Chat-Modus und Agent-Modus unverändert) |
| leere und abgeschnittene Antworten | Formatprobe `umfang-1` (Stufe 1 des Vergleichs) |
| Wirkung des niedrigen Denkaufwands | dieselbe Probe: Denk-Token mit und ohne „niedrig“, Rückmeldung angenommen / nicht unterstützt (`scripts/ki-vergleich.mjs`) |
| Kontingent | Neurons je Probe in der Auswertung; Tagesgrenzen unverändert (KI 7.200 Neurons, Code 6 Aufrufe) |
| Sicherheit und Datenschutz | Live-Prüfung „KI-Schutz“; der Worker schickt nur an Workers AI (keine neue Stelle) |

**Rückweg bei Fehlern:** erneute Bereitstellung von 1.6.0 über denselben geschützten Ablauf.

## 2. Veröffentlichungsablauf (§9) – so wenig Wartezeit wie möglich

**Befund:** Die Regel `main-schutz` verlangt nur, dass die Prüfung „test“ am PR-Kopf grün ist. Ein Nachziehen auf den neuesten `main` ist **nicht** nötig. Die Prüfung dauert etwa 60 Minuten. Größter Zeitgewinn: Die PR-Köpfe bleiben bis zum 04.01. **unverändert**, also schon grün.

- **Bis zum 04.01.:**
  - Keine Commits mehr auf #98–#101.
  - Die Auswertung der Blindrunde (Tag 2–5) kommt **nicht** auf #98, sondern auf den 2.67-Zweig. Sonst müsste #98 erneut 60 Minuten geprüft werden.
- **Am 04.01. nach dem letzten Blindlauf, je Version nacheinander:**
  1. **#98 (2.62):**
     - zusammenführen;
     - Pages-Version prüfen;
     - Live-Prüfungen: Veröffentlichung, Agent, KI-Schutz, Speichergrenze, Verwaltung;
     - VL Test 2.62 (Symbol unverändert).
  2. **#99 (2.63):**
     - zusammenführen, prüfen wie oben;
     - Agent 1.22.0 über den geschützten Ablauf bereitstellen (er enthält auch das Token-Datum aus 2.62);
     - Live-Prüfung Agent;
     - **Recherche-Probe** (Funktionsprüfung der Internetrecherche, Bedingung für V4);
     - VL Test.
  3. **#100 (2.64), dann #101 (2.65):** je zusammenführen, prüfen, VL Test.
  4. **#102 (2.66):**
     - zusammenführen, prüfen, VL Test;
     - danach KI-Worker 1.7.0 (Abschnitt 1) und Stufe 1 des Modellvergleichs.
  5. 2.67 erst nach deiner Freigabe.
- **Zeitbedarf:** Wartezeit entsteht nur noch durch die Live-Prüfungen (je wenige Minuten), nicht durch neue 60-Minuten-Prüfungen.
- **Ausnahme:** Fällt eine Live-Prüfung rot aus, halte ich an und behebe die Ursache vor der nächsten Version.
- **Was ich nicht mache:**
  - keine Prüfung überspringen;
  - nicht mehrere Versionen auf einmal zusammenführen (jede wird einzeln veröffentlicht und geprüft, wie freigegeben).

## 3. Arbeitspakete ohne Außenwirkung (§3, §5) – umgesetzt

**Was die KI damit selbstständig tut** (nach dem Einschalten durch dich), je Paket:

| Schritt | Umsetzung |
|---|---|
| 1. Handlungsbedarf erkennen | Befunde des Regelmotors (Kennzahlen, Meetup, Aufgaben, Entscheidungen mit Frist) |
| 2. Vorhandenes berücksichtigen | gemeinsames Wissen, vorhandene Aufgaben (keine Dublette), als unwirksam bewertete Maßnahmen (nie erneut) |
| 3. Paket erstellen | Ursache, Belege, Optionen, Empfehlung, Prüfkriterium (seit 2.50) |
| 4. Interne Schritte ausführen | Rückgängig-Punkt, Maßnahme mit Frist und Erfolgskontrolle, Entscheidungsvorlage |
| 5. Konkretes Ergebnis | Arbeitsergebnis (Analyse mit Maßnahmenplan, Umsetzungsplan oder Briefing), dauerhaft an der Maßnahme gespeichert |
| 6. Ergebnis überprüfen | am Datenstand: Maßnahme, Erfolgskontrolle, Ergebnis und Vorlage wirklich gespeichert |
| 7. Entscheidungen gebündelt | wartende Pakete im Management-Lauf, je mit Grund, Optionen und Empfehlung |
| 8. Aus Ergebnissen lernen | Erfolgskontrolle am Prüftermin; „nicht wirksam“ verhindert die erneute Übernahme |

**Grenzen** (fest im Code, auch gegen eine veränderte Berechtigung):
- standardmäßig aus;
- höchstens 2 je Woche, höchstens 30 Tage, widerrufbar;
- Not-Aus stoppt sofort.

**Nie selbst:**
- Außenwirkung;
- Finanzbezug (Ausgaben, Beiträge, Preise, Buchungen);
- Pakete mit offener Recherche;
- bereits unwirksame Maßnahmen.

**Protokoll:** Jeder Schritt steht im Aktionsprotokoll (übernommen, bearbeitet, fertig, wartet).

**Tests:** `tests/pakete-auto-267.spec.mjs`, 6 Tests auf Desktop, iPhone und iPad. Gegenprobe: Mit einer Wochengrenze von 3 statt 2 werden 3 Tests rot.

**Ehrlich:**
- Das Ergebnis ist so gut wie die vorhandenen Daten. Ohne Kennzahlen entsteht ein Umsetzungsplan, keine Analyse.
- Nichts davon ist im Betrieb erprobt.

## 4. Leistungsfähigkeit der eigenen KI (§6)

- **Modellvergleich in Stufen** (`scripts/ki-vergleich.mjs`, `docs/KI-MODELLWAHL.md` §7): 3–8 statt 9 Aufrufe.
  - Stufe 2 und 3 laufen nur, wenn ihr Ergebnis die Entscheidung noch ändern kann.
  - Stufe 1 ist zugleich die Funktionsprüfung des KI-Workers 1.7.0.
  - Die Wirkung der Kontextgröße ergibt sich ohne zusätzlichen Aufruf aus dem Vergleich `umfang-1` gegen `logik-1`: derselbe Fehler, großer gegen kleinen Kontext.
- **Kürzere Aufträge, weniger unnötiges Nachdenken, Wiederverwendung:**
  - seit 2.66 kürzerer Kontext und niedriger Denkaufwand nach einer leeren Antwort, keine identische Wiederholung;
  - seit 2.65 keine Wiederholung erfolgloser Vorschläge;
  - das Diagnosebuch (2.61) nutzt vorhandene Analysen wieder.
  - Den kürzeren Kontext schon **vor** einer leeren Antwort zu nutzen, habe ich **nicht** eingeführt: Ob er die Qualität senkt, ist unbelegt. Der Vergleich beantwortet das.
- **Verschiedene Modelle je Arbeitsschritt:** geprüft, nicht eingeführt.
  - Die Diagnose war nicht der Engpass (Datei 6/6).
  - Ein zweites Modell kostet Aufrufe, ohne einen belegten Fehler zu beheben.

## 5. Programmierung (§7)

**Seit 2.60 vorhanden** (alles mit Tests):
- Aufgabenzerlegung (2.64);
- Folgeänderungen über Dateigrenzen (2.64/2.65);
- Selbstprüfung vor dem Testlauf (2.62);
- Prüfung eigener Tests (2.61);
- Lernen aus Fehlversuchen (2.65/2.66);
- Ursachenklassen (2.66).

**Kann die KI größere Aufgaben in kleine, prüfbare Schritte zerlegen, ohne den Zusammenhang zu verlieren?**
- Das Werkzeug zerlegt deterministisch (betroffene Dateien, Aufrufstellen, Reihenfolge).
- Den Gesamtzusammenhang hält die Folgeänderungsprüfung: Sie prüft jede Teiländerung gegen alle Aufrufer.
- Belegt ist das nur für kleine Aufgaben (verbesserung-2, Übung).
- Für größere neue Funktionen gibt es **keinen** echten Lauf. Die Blindrunde (verbesserung-3 an Tag 3) liefert den ersten.

In 2.67 habe ich **keine** neue Programmier-Infrastruktur gebaut:
- Seit Tag 1 der Blindrunde gibt es keine neuen echten Fehlversuche.
- Die beiden bekannten Ursachen sind in 2.66 behoben bzw. vorbereitet.
- Weitere Werkzeuge ohne Messdaten wären Vermutung.

**Unterscheidung bei der Auswertung** (seit 2.66): Modellfehler (leer, abgeschnitten, Format), Werkzeugfehler, fachlich falsche Lösung.

## 6. Ablösung von Claude (§8)

| Claude-Pflicht | übernehmbar durch (noch nicht veröffentlicht) | Funktionsprüfung | ab |
|---|---|---|---|
| Entwürfe für freie Termine (Instagram) | eigene KI schreibt Entwürfe im Hintergrund (2.62) | nach Veröffentlichung 1 Woche: Entwürfe pro Bedarf, Qualitätsbewertung; 2–3 Blindurteile von dir | 2.62 |
| Agent-Rechercheaufträge (V4) | eigene Recherche (Agent 1.22.0, 2.63) | Recherche-Probe nach Bereitstellung; danach Einschalten durch dich | 2.63 |
| Wochenanalyse und Aufgabenvorschläge | Wochenbericht (veröffentlicht) + Arbeitspakete selbst bearbeiten (2.67) | nach Einschalten 2 Wochen: bearbeitete Pakete, Ergebnisse, Wirkung am Prüftermin | 2.67 |
| Korrektur vorbereiten / Fehler beheben | KI-Korrektur mit 2.66 (Format, leere Antworten) und Worker 1.7.0 | Blindrunde 2.61 (Stand 2.61) und ein echter Fall nach 2.66 | 2.66 |

**V1/V2:**
- Selbstdiagnose und Wächter laufen weiter grün.
- Der nächtliche Testlauf startet bei GitHub 6–7 Stunden verspätet; die Selbstdiagnose fängt das ab.
- Erster Wartungslauf nach der Umstellung: 04.01.; Nachweis nach zwei Wochen.

V3 bleibt unverändert. V4 erst nach Recherche-Probe und Einschalten. Ich schalte nichts ab.

## 7. Zielbewertung (feste Methode, `docs/ZIELBEWERTUNG.md`)

**Unverändert 71 / 77 / 34 %.** Alles Neue ist entwickelt (E), nicht veröffentlicht und nicht im Betrieb belegt.

| Ziel | Wert | Begründung |
|---|---|---|
| 1. Nützlicher Management-Assistent | 71 % | Die selbstständige Paketbearbeitung zählt erst nach Veröffentlichung, Einschalten und belegten Ergebnissen. |
| 2. Weitgehend autonome Management-KI | 77 % | Die Kategorie erweitert den autonomen Bereich, ist aber aus und unerprobt. |
| 3. Nahezu vollständig autonomes KI-Management | 34 % | Keine Claude-Pflicht nachweislich abgegeben. |

## 8. Noch nicht im Betrieb erprobt

- Alles aus 2.62–2.67: Instagram-Entwürfe der eigenen KI, eigene Recherche, Festschreibung, Folgeänderungsprüfung, Formatnormalisierung, Umgang mit leeren Antworten, Arbeitspakete ohne Außenwirkung, Modellvergleich.
- KI-Worker 1.7.0 und Agent 1.22.0: nicht bereitgestellt.

## 9. Grenzen

- **Modell:**
  - Denkphase von gpt-oss (Wirkung von „niedrig“ unbelegt);
  - kein belegtes Ersatzmodell;
  - je Aufgabenart 1–6 echte Fälle.
- **Technik:**
  - Was verschlüsselte Einträge ändert (Pakete, Aufgaben), läuft nur beim Öffnen der App. Der Schlüssel liegt nur auf deinen Geräten.
  - WebKit läuft nur in GitHub Actions.
  - Bestandene Tests sind keine Garantie für echte Geräte.

## 10. Größte Hebel

1. Veröffentlichung 2.62–2.66 am 04.01. nach dem Ablauf in Abschnitt 2, mit Agent 1.22.0, Recherche-Probe und KI-Worker 1.7.0. Damit wird fast alles Entwickelte wirksam.
2. Einschalten der Internetrecherche und der Kategorie „Arbeitspakete ohne Außenwirkung“ durch dich, danach zwei Wochen Betrieb als Nachweis.
3. Stufe 1 des Modellvergleichs (3 Aufrufe): Sie entscheidet, ob die leeren Antworten behoben sind.

## 11. Prüfungen

- Vollständiger lokaler Lauf `npm run test:local` (31.12.): 2599 bestanden, 3 fehlgeschlagen, 236 übersprungen.
  - Übersprungen sind die Tests gegen den echten Worker (laufen in GitHub Actions) und die Deno-Tests (Download in dieser Umgebung gesperrt).
  - Die 3 Fehlschläge waren ein und derselbe Test in `tests/richtlinie.spec.mjs` auf Desktop, iPhone und iPad. Er legt die Liste der erteilbaren Kategorien fest.
  - Die neue Kategorie habe ich dort ergänzt. Die eigentliche Prüfung ist unverändert: Veröffentlichen bleibt nicht erteilbar.
  - Danach lief die Datei mit 16 bestanden, 0 fehlgeschlagen.
- Ebenso ergänzt: die Kategorie-Listen in `tests/kategorie-2440.spec.mjs` und `tests/autonomy.spec.mjs`. Kein Test wurde abgeschwächt oder übersprungen.
- `check:sensitive` sauber, `check:syntax` mit Version 2.67.0 einheitlich.
- Neue Tests:
  - `pakete-auto-267` (6 Tests × 3 Bildschirmgrößen), mit Gegenprobe;
  - `ki-vergleich-267` (5).
- Bildschirmfoto der neuen Karte auf iPhone und iPad selbst angesehen: lesbar, kein waagerechtes Überlaufen.
- WebKit läuft nur in GitHub Actions.
