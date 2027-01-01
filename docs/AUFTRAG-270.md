# Entwicklungsauftrag 2.70.0 (31.12.2026) – Bericht

Zweig `claude/vivalink-ai-2-70` auf `claude/vivalink-ai-2-69`, Entwurfs-PR, **nicht zusammengeführt**. Die laufende
Blindrunde 2.61 (fester Stand `07c27bd`) bleibt unberührt: kein Modellaufruf, keine Änderung an `main`, keine Änderung an
den Übungen der Runde.

Kurzfassung:
- 2.70 enthält **keine neue App-Funktion**. Neu sind:
  - ein vorbereiteter Versuch „neue Funktion“ (verbesserung-4) mit verborgener, unabhängig geprüfter Abnahme;
  - eine Dauerprüfung seines Rahmens;
  - die Analysen zu §4–§8.
- Die meisten Fortschritte sind erst nach der Blindrunde und nach der Veröffentlichung messbar (§9). Das ist hier jeweils
  ausdrücklich benannt.

## 1. Freigabe 2.69.0 (§1) und Ablauf nach der Blindrunde

Die Freigabe von 2.69 (#105) gilt nach dem Ende der Blindrunde, unter denselben Bedingungen wie 2.62–2.68.

Reihenfolge, unverändert aus `docs/AUFTRAG-269.md` Abschnitt 1, ergänzt um 2.69:
1. 2.62 → 2.69 nacheinander zusammenführen (#98 … #105). Nach jedem Schritt:
   - Pflichtprüfungen auf dem zusammengeführten Stand;
   - Seite prüfen (Version, Service Worker);
   - VL Test aktualisieren, Symbol unverändert.
2. Agent einmal bereitstellen, direkt mit 1.23.0, über den bestehenden geschützten Ablauf.
3. KI-Worker 1.7.0 bereitstellen, danach die Recherche-Probe.
4. 2.70 nur nach eigener Freigabe.

Weiterhin gilt:
- Keine Übungs-PRs zusammenführen (#82, #83, #84, #90, #95, #96).
- `KI_KORREKTUR_AUTO` bleibt aus.
- `kat.pakete` ist bis zum Einschalten durch dich aus.

**Prüfung der Zusammenführung (31.12., §8):**
- `main` steht unverändert auf `07c27bd`.
- Der ganze Stapel 2.62–2.70 ist ein reiner Vorlauf von `main` (`git merge-base --is-ancestor`): bis 2.69 42 Commits, kein
  Konflikt (`git merge-tree`).
- Der Kopf dieses Zweigs ist daher genau der zusammengeführte Stand 2.62–2.70. `npm run test:local` lief auf diesem
  Stand (Abschnitt 9).
- Der Kopf von #105 bleibt unverändert. Neue Änderungen liegen nur auf diesem Zweig.

## 2. Datenfreigabe abgelehnt (§2)

- Beide Varianten aus `docs/AUFTRAG-269.md` Abschnitt 7 sind abgelehnt und **nicht umgesetzt**: Kennung, Kategorie und
  Prüfstufe je Paket ebenso wie Zahlen je Prüfstufe.
- Die Zusammenfassung für den Agenten bleibt bei den bereits genehmigten Kategorien.
- Nach der Veröffentlichung wird zuerst der tatsächliche Nutzen der Arbeitspakete geprüft (Abschnitt 6).

## 3. Was die eigene KI an einer neuen Funktion hindert (§4)

Grundlage:
- echte Läufe 2.54–2.61 (`docs/BLINDTESTS-260.md`, `docs/BLINDTESTS-261.md`);
- Nachspielen der eigenen Funktionsänderungen 2.67 und 2.68 (`docs/AUFTRAG-269.md` Abschnitt 3);
- neu: eine Messung ohne Modellaufruf an verbesserung-4.

| Schritt | Stand (Beleg) | Hindernis |
|---|---|---|
| Aufgabe verstehen | 2.60: Datei 6 von 6 richtig, Korrektur inhaltlich 4 von 6 richtig | Text wird gekürzt: Anforderung und Kriterien höchstens je 600 Zeichen, Komponente höchstens 60. Bei verbesserung-3 (laufende Runde) fehlen dadurch 3 Zeichen der Kriterien und das Ende der Komponente. Inhaltlich unbedeutend, nur festgehalten |
| Programmstruktur verstehen | Komponentenkarte (Funktionen, Nutzung) und Dateiübersicht vorhanden | – |
| Relevante Dateien wählen | Für Fehler gut, weil Fehlerkennung und Fundstelle die Stelle nennen | **Hauptgrenze für neue Funktionen:** Die Auswahl folgt Wörtern der Beschreibung. Bei verbesserung-4 geht das Budget an Belegfunktionen, weil „Monatsabschluss“ nur als Vergleich in der Anforderung steht. Die entscheidenden Stellen sind nur als Zeilenbereich aufgeführt (0 Zeichen); die bestehenden Kopierfunktionen fehlen ganz. Die KI muss die Stellen im Verfahren „gezielt“ selbst nachfordern |
| Umsetzungsplan, Zerlegung | Zerlegung in Teilaufgaben (2.64) vorhanden, mit KI nie erprobt | Erprobung fehlt |
| Bestehende Strukturen wiederverwenden | Prüfung fehlender Einträge (2.69) findet vergessene Registrierungen | Gleichnamige Verbindungen findet sie nicht (bekannte Grenze 2.69) |
| Änderungen über mehrere Dateien | Folgeänderungen (2.64/2.65) und fehlende Einträge (2.69) sind getestet | Mit der KI nie erprobt |
| Geeignete Tests | Testmuster, Bezeichner- und Sichtbarkeitsprüfung | Fehlschlag in 2.60 (fehler-12) wegen undefinierter Hilfsfunktionen, inzwischen geprüft |
| Fachliche Prüfung | verborgener Abnahmetest, Gegentest | – |
| Fehlgeschlagene Zwischenschritte korrigieren | Rückmeldung an Versuch 2, Bedingungswechsel bei leerer Antwort (2.66) | Erst nach der Runde messbar |
| Neue Programmdatei | nicht möglich: `index.html` und `sw.js` sind gesperrt | bewusste Sicherheitsgrenze; die Funktion muss bestehende Dateien erweitern |

**Bewusst nicht geändert:**
- Die Kontextauswahl wird **nicht** an verbesserung-4 eingestellt, sonst wäre der Versuch wertlos.
- Eine Verbesserung für neue Funktionen ist erst sinnvoll, wenn der Versuch zeigt, ob die Nachforderung die Lücke schließt.
  Dann wird sie an anderen Fällen entwickelt (frühere echte Funktionsänderungen aus der Versionsgeschichte).
- Vorher wäre das Werkzeugbau ohne Nachweis (§9).

**Versuch (vorbereitet, nach der Blindrunde):** `docs/VERSUCH-NEUE-FUNKTION.md`.
- Aufgabe: verbesserung-4, Entscheidungsvorlage als Text zum Weitergeben. Nützlich, über mehrere Stellen, ohne Lösung.
- Verborgener Abnahmetest:
  - scheitert heute 2 von 2 aus dem fachlichen Grund;
  - besteht mit einer Referenzlösung, die nur in einer getrennten Arbeitskopie existierte und nicht im Repository liegt;
  - zwei falsche Lösungen scheitern.
- Die Erwartung ist vorab festgehalten. Die Bewertungsstufen sind fest.
- Eine gelungene Lösung wird nicht zusammengeführt, sondern getrennt geprüft und dir vorgelegt.
- Dauerprüfung des Rahmens in `tests/ki-versuch-270.spec.mjs`:
  - Aufgabe vollständig;
  - Abnahme unsichtbar und gesperrt;
  - Zielbereiche erlaubt.

## 4. Effizienz des Programmierablaufs (§5)

Grundlage sind die vorhandenen Messdaten, ohne neue Aufrufe. Preise des Modells (`server/ki-core.mjs`): rund 0,032 Neurons je
Eingabe-Token und 0,068 je Ausgabe-Token.

| Befund | Beleg | Bewertung |
|---|---|---|
| **Engpass sind die Aufrufe, nicht die Neurons** | 2.60: 6/6 Aufrufe bei 1.961 von 2.400 Neurons. Tag 1 der Runde: 6/6 bei 2.242 | Je Lauf 2–4 Aufrufe (Erstanalyse und bis zu 2 Versuche), also höchstens 2 Läufe je Tag. Jeder gesparte Aufruf zählt mehr als gesparte Token |
| **Leere Antworten** verbrauchen am meisten | fehler-15: 2 × 5.000 Ausgabe-Token ohne Text, je etwa 340 Neurons nur für die Ausgabe. Zusammen rund 70 % der 1.394 Neurons und 2 der 3 Aufrufe | 2.66 wechselt danach die Bedingung (niedriger Denkaufwand) statt identisch zu wiederholen. Wirkung erst nach der Runde messbar (Stufe 1 des Vergleichs) |
| **Formatablehnung** | fehler-13: Diagnose richtig, Korrektur wegen ± im Ersetzen-Block abgelehnt; fehler-10 (2.60): Einrückung, Doppelblöcke | Seit 2.61/2.66 normalisiert. Ein Aufruf mit richtigem Inhalt wurde verworfen, ohne dass das Modell schuld war |
| Kontextgröße | Ausschnitte höchstens 12.000 Zeichen (rund 3.500 Token, etwa 110 Neurons) | Nicht überdimensioniert. Bei neuen Funktionen eher falsch gefüllt als zu groß (Abschnitt 3) |
| Wiederholte Analysen | Versuch 2 erhält die Erstdiagnose (2.61) statt neu zu analysieren | bereits wiederverwendet |
| Unnötige Wiederholungen | Bedingungswechsel statt identischer Wiederholung (2.66). Die Vorab-Buchung nimmt die volle Ausgabegrenze an, war aber nie der Grund einer Ablehnung | keine weitere Änderung nötig |

**Ergebnis:**
- Keine weitere Änderung mit nachvollziehbarem Nutzen vor der Runde.
- Die beiden größten Verluste (leere Antworten, Formatablehnung) sind seit 2.66 behandelt, aber noch nicht im Lauf
  nachgewiesen.
- Weitere Eingriffe ohne neue Messung wären Vermutung.

**Modellvergleich vorbereitet** (`scripts/ki-vergleich.mjs`, `docs/KI-MODELLWAHL.md` §7, unverändert). Zeitplan nach der
Runde, je Tag höchstens 6 Code-Aufrufe:

| Tag | Inhalt | Aufrufe |
|---|---|---|
| 1 nach der Bereitstellung von KI-Worker 1.7.0 | Stufe 1 (umfang-1: gpt-oss, gpt-oss:niedrig, gemma). Zugleich Funktionsprüfung des KI-Workers: leer, abgeschnitten, wird „niedrig“ angenommen? | 3 |
| derselbe Tag | Stufe 2 oder 3, nur wenn `naechsterSchritt` sie verlangt | ≤ 3 |
| folgender Tag | Versuch verbesserung-4 mit dem ermittelten Modell und Aufwand | ≤ 3 |

- Damit steht die Modellentscheidung nach **einem** Tag fest, spätestens nach zwei.
- Die Proben laufen über den bestehenden Ablauf im kostenlosen Kontingent.
- Vor dem Ende der Runde wird kein Aufruf gemacht.

## 5. Ergebnisse, die die Management-KI nach der Veröffentlichung selbst liefern kann (§6)

Getrennt nach „liefert nach der Veröffentlichung selbst“ und „vorbereitet, Nachweis fehlt“. Keine künstlichen Aufgaben.

| Bereich | Konkretes Ergebnis | Stand |
|---|---|---|
| Marketing und Instagram | Instagram-Wochenarbeit als kopierbarer Text (2.60); Marketing-Lücke im Agenten | Veröffentlichung 2.62; ob die Entwürfe brauchbar sind, zeigt erst der 8-Wochen-Vergleich |
| Strategische Planung | Planungslücke bei geschlossener App (Agent 1.23.0): genau ein App-Auftrag je Lücke | nach der Bereitstellung, erste Läufe |
| Meetup-Vorbereitung | Meetup-Vorlauf mit Zeitplan, Lücken und Checkliste; Fachprüfung gegen die Meetup-Karte (2.69) | veröffentlicht bzw. nach 2.69; hängt an echten Meetup-Angaben (Ort fehlt derzeit) |
| Risiken und Gegenmaßnahmen | Risiken im Agenten, Fristenwächter | läuft |
| Entscheidungsvorbereitung | Vorlage mit Szenarien, Liquiditätsgrenze, Empfehlung, Prüftermin | veröffentlicht; keine echte Entscheidung erfasst |
| Recherche und Bewertung | nur Wikidata, Eurostat, EZB, OpenStreetMap, öffentliche Suchbegriffe | nach Agent 1.23.0 und der Recherche-Probe |
| Erfolgskontrolle | Prüftermine, Trefferquote eigener Prognosen, Wirkungsstufen der Pakete | wird erst mit echten Prüfterminen aussagekräftig |
| Lernen aus echten Ergebnissen | Lernbewertungen, Fehlversuche als Erfahrung | Mechanik vorhanden; echte Ergebnisse fehlen |

**Funktionsprüfung des Nutzens der Arbeitspakete nach der Veröffentlichung:**
- **Zeitraum:** 2 Wochen; in dieser Zeit nichts nachbessern.
- **Gezählt wird:**
  - Pakete mit Stufe „Arbeitsergebnis“;
  - Pakete, die die Fachprüfung bestehen;
  - Pakete, die du übernommen oder genutzt hast.
- **Zählt nicht als Nutzen:** eine Wiederholung bereits bekannter Empfehlungen.
- Die Freigabegrenzen bleiben unverändert.

## 6. Claude-Abläufe ersetzen (§7)

Die Einordnung aus `docs/AUFTRAG-269.md` Abschnitt 6 gilt weiter. Vorhandene Infrastruktur ist kein Nachweis einer
Fähigkeit.

- V1/V2: weiter beobachtet.
- V3: unverändert.
- V4: erst nach Bereitstellung und Funktionsprüfung der eigenen Recherche.
- Keine Claude-Aufgabe wird abgeschaltet.

Funktionsprüfungen nach der Veröffentlichung, sparsam, weil sie vorhandene Läufe nutzen:

| Ablauf | Prüfung | Zusätzlicher Aufwand |
|---|---|---|
| Störungsprüfung (V1/V2) | 14 Tage lückenlose Selbstdiagnose-Läufe | keiner (läuft ohnehin) |
| Recherche (V4) | eine Recherche-Probe je Quelle | 4 Abrufe, kostenlos |
| Wochenanalyse und Planung | erste 2 Wochen Planungslücken und Pakete auswerten | keiner |
| Codefehler über mehrere Dateien und neue Funktionen | Versuch verbesserung-4 (Abschnitt 3); danach ein echter Fehler | 3 Aufrufe |

## 7. Grenzen ohne Modellversuche oder Veröffentlichung (§9)

Folgende Bereiche lassen sich ohne Modellaufrufe oder Veröffentlichung nicht sinnvoll weiterbringen:
- **Programmierfähigkeit:** Jede weitere Werkzeugänderung vor dem Versuch wäre ungeprüft.
- **Geschäftlicher Nutzen der Pakete:** braucht den Betrieb.
- **Recherche:** braucht die Bereitstellung.

Deshalb gibt es in 2.70 keine neue App-Funktion und kein neues Werkzeug.

## 8. Gebündelte Schritte für dich (§8)

**Nach dem Ende der Blindrunde (04.01.):**
1. PRs #98 → #105 nacheinander zusammenführen. Ich führe die Prüfungen nach jedem Schritt aus und melde Abweichungen.
2. Agent 1.23.0 bereitstellen: Ablauf „agent-bereitstellen“ einmal starten.
3. KI-Worker 1.7.0 bereitstellen (bestehender Ablauf).
4. Optional: Kategorie „Arbeitspakete ohne Außenwirkung“ einschalten (Mehr › Freigaben). Ohne sie bleibt die
   Paketprüfung (Abschnitt 5) leer.
5. 2.70 freigeben oder ablehnen (diese PR).

Alles Weitere erledige ich ohne dich:
- Prüfungen;
- VL Test;
- Recherche-Probe;
- Modellvergleich;
- Versuch.

## 9. Fortschritt nach Methode A (§10, unverändert)

Werte aus `scripts/zielbewertung-technik.mjs`; vorher = 2.69.

| Ziel | Technisch vorher | jetzt | Veränderung | Echtbetrieb vorher | jetzt |
|---|---|---|---|---|---|
| 1 Nützlicher Management-Assistent | 83,1 % | 83,1 % | +0 | 71 % | 71 % |
| 2 Weitgehend autonome Management-KI | 79,4 % | 79,4 % | +0 | 77 % | 77 % |
| 3 Nahezu vollständig autonomes KI-Management | 67,6 % | 67,6 % | +0 | 34 % | 34 % |

- **Gründe:** Keine Fähigkeit hat eine Stufe gewechselt.
- Ein vorbereiteter Versuch ist kein Nachweis.
- Nichts ist veröffentlicht, deshalb bleibt auch der Echtbetrieb unverändert.

| Ziel | Verbleibende Hindernisse | Fehlender Nachweis für die nächste Stufe |
|---|---|---|
| 1 | regelmäßige Nutzung nicht belegt; keine echte Entscheidung erfasst | Veröffentlichung 2.62–2.69 (Stufe 3 → 4 bei den getesteten Fähigkeiten); eine echte Entscheidung mit Prüftermin (Betrieb) |
| 2 | Recherche, Instagram-Entwürfe, Pakete und Planungslücke sind getestet, aber nicht im Betrieb | Bereitstellung Agent 1.23.0 und Recherche-Probe; 2 Wochen Pakete ab Stufe „Arbeitsergebnis“ mit Fachprüfung |
| 3 | neue Funktionen, Entwicklungsplanung und Mehrdateien-Korrekturen nie mit der KI gelungen | Versuch verbesserung-4 bestanden (z3-09: Stufe 1 → 2 nur, wenn die Funktion vollständig gelingt); eine gelungene Mehrdateien-Korrektur im Lauf (z3-08: 3 → 4 erst nach Veröffentlichung) |

## 10. Prüfungen dieses Standes

- `npm run check:syntax`, `npm run check:sensitive`: ohne Befund.
- `npm run test:local` auf dem Kopf dieses Zweigs (= zusammengeführter Stand 2.62–2.70): 2649 bestanden, 0 fehlgeschlagen, 236 übersprungen (WebKit nur in Actions, Live- und Deno-Tests), 24 Minuten.
- Neu: `tests/ki-versuch-270.spec.mjs` (4 Node-Tests).
  - Gegenprobe: Ein zu langes Kriterium lässt den Vollständigkeitstest scheitern.
- WebKit läuft nur in GitHub Actions.
- **Ehrlich:** Bestandene automatische Tests garantieren nichts für echte Geräte. Und dieser Stand beweist keine
  Programmierfähigkeit; er bereitet ihren Nachweis vor.
