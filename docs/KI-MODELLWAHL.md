# Modellwahl je Aufgabenart (ab 2.53.0, ergänzt 2.54.0)

Stand: 21.12.2026. Gilt nur für kostenlose Workers-AI-Modelle im Tageskontingent (10.000 Neurons/Tag, Cloudflare).
Keine kostenpflichtigen Kontingente, keine neuen externen Datenempfänger.

## 1. Gemessene Grundlage (nur echte Läufe)

| Lauf | Aufgabe | Modell | Ergebnis | Dauer / Neurons |
|---|---|---|---|---|
| 50079453482 (17.12.) | Korrektur fehler-1 | llama-3.3-70b | 3× Formfehler (Suchen/Ersetzen nicht eingehalten), keine prüfbare Korrektur | – |
| 50259203667 (18.12.) | Formatprobe form-1, `bloecke` | llama-3.3-70b | Format ✓, Syntax ✓, Inhalt ✓ | 6,3 s / 47 N |
| 50259203667 (18.12.) | Formatprobe form-1, `bloecke` | gpt-oss-120b | Format ✓, Syntax ✓, Inhalt ✓ | 8,7 s / 40 N |
| 50259203667 (18.12.) | Formatprobe form-1, `bloecke` | qwen2.5-coder-32b | Format ✓, Syntax ✓, Inhalt ✓ | 7,0 s / 49 N |
| 50259356434 (18.12.) | Korrektur fehler-1 | gpt-oss-120b | In beiden Versuchen fachlich richtige eigene Korrektur; abgelehnt nur wegen eines Fehlers der Testinfrastruktur (in 2.52 behoben) | – |

| 50458359279 (19.12.) | Korrektur fehler-1 (Übung) | gpt-oss-120b | Entwurfs-PR #82 (Übung, nicht zusammenführen). Codekorrektur fachlich richtig, Abnahmetest besteht; der eigene Regressionstest ist aber defekt (liest ein nicht vorhandenes Feld) und lief im Ablauf von 2.52 nicht mit der Korrektur – ab 2.53 würde das abgelehnt. **Teilerfolg** | 1 Aufruf / 195 N |
| 50458742885 (19.12.) | echter Chat-Fehler „diese Woche fällig“ (nur Symptom) | gpt-oss-120b | Versuch 1: bestehende Chat-Tests rot; Versuch 2: neuer Testdateiname mit Umlaut (Pfadregel) – abgelehnt | 2 Aufrufe / 647 N |
| 50459158462 (19.12.) | echter Chat-Fehler (nur Symptom) | qwen2.5-coder-32b, `funktion` | 2× Formfehler (Funktion nicht deklariert), 1× bestehende Tests rot – abgelehnt | 3 Aufrufe / 1.388 N |

| 50758511180 (21.12.) | Korrektur fehler-1 (Übung), Ablauf 2.53 | gpt-oss-120b | Entwurfs-PR #83 (Übung, nicht zusammenführen). Korrektur richtig, eigener Oberflächentest gültig; mit den 2.54-Prüfungen nachgeprüft: Testprüfung ✓, Gegentest scheitert **fachlich** ✓, Regressionstest besteht mit Korrektur ✓, Tests ✓, Abnahme ✓. **Erfolg** | 1 Aufruf / 177 N |
| 50759503511 (21.12.) | Korrektur fehler-3 (Übung), Ablauf 2.53 | gpt-oss-120b | Versuch 1: bestehende Tests rot; Versuch 2 bestanden → Entwurfs-PR #84 (Übung, nicht zusammenführen). Nachprüfung mit 2.54: siehe ENTWICKLUNGSSTAND | 2 Aufrufe / 563 N |
| 50761495797 (21.12.) | Korrektur fehler-2 (Übung), Ablauf 2.53 | gpt-oss-120b | Abnahmetest in beiden Versuchen ✓, aber bestehende Kennzahlen-Tests rot → abgelehnt, **kein** PR (richtig). Der Laufbericht nannte nur die Testdateien – ab 2.54 nennt er die Titel der fehlgeschlagenen Tests | 2 Aufrufe / 602 N |

Ergebnis 21.12.: gpt-oss-120b löst eng umrissene Übungen (fehler-1, fehler-3) mit gültigem eigenen Test; bei fehler-2
(Datumslogik über mehrere Funktionen) erfüllt es die Abnahme, beschädigt aber bestehendes Verhalten. Die Ablehnung war
richtig – genau dafür laufen die bestehenden Tests mit. Ein zweites Modell wurde an diesen Fällen **nicht** verglichen
(Kontingent: 3 Läufe/Tag; Regel 2 unten).

Ergebnis 19.12.: Die KI hat den echten Chat-Fehler **nicht** behoben. Claude hat ihn behoben (gekennzeichnete Claude-Korrektur, `tests/chat-woche-253.spec.mjs`).
Erkenntnis: gpt-oss-120b ist bei einer Übung mit eng umrissenem Fehler brauchbar, bei einem echten Fehler ohne Hinweis noch nicht.
qwen2.5-coder hält das Verfahren `funktion` nicht zuverlässig ein und ist als zweite Wahl damit **nicht belegt**.

Für den Chat (Unternehmensfragen) liegen Messungen aus den Live-Prüfungen seit 2.13 vor: llama-3.3 mit Werkzeugen,
ca. 40–65 Neurons je Aufruf, Ausweichmodell gemma-4-26b (`docs/ENTWICKLUNGSPLAN-KI.md`).

**Datenlage ehrlich:** Eine Formatprobe und ein echter Korrekturfall sind **keine belastbare Statistik**. Für
qwen2.5-coder, mistral-small und deepseek gibt es **keinen** echten Korrekturfall. Für Rechercheauswertung,
Textentwürfe und Entscheidungsvorbereitung gibt es **keinen Modellvergleich** – dort gilt das bisherige Chatmodell.

## 2. Festlegung je Aufgabenart

| Aufgabenart | Erste Wahl | Zweite Wahl | Begründung | Datenlage |
|---|---|---|---|---|
| Programmierung (Korrekturvorschlag) | gpt-oss-120b | offen (qwen2.5-coder 19.12. gescheitert) | Einziges Modell mit richtiger eigener Codekorrektur (fehler-1 3×, fehler-3 1×); fehler-2 und echter Fehler ohne Hinweis gescheitert | gering (6 Fälle, ein Modell) |
| Fehleranalyse (Ursache aus Symptom) | gpt-oss-120b | llama-3.3 | Analyse ist Teil des Korrekturlaufs; gpt-oss erkannte die Ursache von fehler-1 | gering (1 Fall) |
| Unternehmensanalyse (Chat mit Werkzeugen) | llama-3.3 (unverändert) | gemma-4-26b | Werkzeugaufrufe auf Deutsch seit 2.13 geprüft; Kennzahlen, Ursachen und Widersprüche rechnet die App **ohne Modell** | ausreichend für den Betrieb, kein Vergleich |
| Rechercheauswertung | llama-3.3 (unverändert) | – | kein Vergleich vorhanden | **unzureichend** |
| Textentwürfe | llama-3.3 (unverändert) | – | kein Vergleich vorhanden | **unzureichend** |
| Entscheidungsvorbereitung | App-Regeln ohne Modell (Rechenwege, Bewertung) + llama-3.3 für Formulierung | – | Rechnung und Bewertung sind geprüft (Tests), das Modell formuliert nur | Rechenteil getestet, Modellteil **unzureichend** |

Der Server-Agent (Vorbericht, Fristen, Messung) nutzt **kein** Sprachmodell; er arbeitet regelbasiert und kostet keine Neurons.

## 3. Umsetzung in 2.53.0

- `ki-korrektur.yml`: geplante Läufe und die Voreinstellung beim manuellen Start verwenden `@cf/openai/gpt-oss-120b`.
  „standard“ nutzt weiter die Voreinstellung des KI-Workers (llama-3.3). Der KI-Worker selbst bleibt unverändert (1.5.0);
  er nimmt nur Modelle aus seiner festen Liste `CODE_MODELLE` an.
- Chatmodell unverändert – kein Wechsel ohne Vergleich mit eigenem Testset.

## 4. Kontingentregeln (gegen doppelte Anfragen)

1. Höchstens 6 Code-Aufrufe und 2.400 Neurons je Tag, 3 Korrekturläufe je Tag (Grenze im KI-Worker, nicht abschaltbar über den Workflow).
2. Ein Fall wird pro Tag höchstens mit **einem** Modell bearbeitet. Ein zweites Modell kommt nur nach einem Formfehler oder einer fachlichen Ablehnung zum Einsatz – nie für denselben, bereits erfolgreichen Fall.
3. Keine Wiederholung eines Laufs, der an einer Grenze oder an der Testinfrastruktur scheiterte, bevor die Ursache behoben ist.
4. Formatproben nur, wenn sich das Antwortformat ändert.

## 5. Nächste Messungen (innerhalb des kostenlosen Kontingents)

- erledigt 21.12.: gpt-oss-120b mit fachlicher Ergebnisprüfung an fehler-1 (Erfolg), fehler-3 (PR), fehler-2 (abgelehnt).
- gpt-oss-120b mit den 2.54-Prüfungen (statische Testprüfung, Grund des Scheiterns, Regressionstest mit Korrektur)
  im echten Ablauf – erst nach Zusammenführung von 2.54 möglich (der Ablauf läuft nur von main).
- isolierte Übung zum Chatfehler „diese Woche fällig“ (nur Symptombeschreibung, ohne Lösung) – nach 2.54.
- qwen2.5-coder-32b an einem zweiten echten Fall (fehler-3), um die zweite Wahl zu belegen.
- Erst nach mindestens 3 echten Fällen je Modell wird die Festlegung als „belegt“ bezeichnet.

## 6. Stand 2.66.0 (31.12.2026): Eignung je Aufgabenart, gemessen statt vermutet

### 6.1 Datengrundlage seit 2.54 (nur echte Läufe; alle mit gpt-oss-120b)

| Runde | Fälle | vollständig abgegeben | Korrektur fachlich richtig | Formfehler | leere Antworten |
|---|---|---|---|---|---|
| 2.60 (Blindübungen fehler-9 bis -12, verbesserung-2, fehler-7 Wdh.) | 6 | 2 (fehler-11, verbesserung-2) | 4 (zusätzlich fehler-10 offline bestätigt, fehler-12 Abnahme ✓) | einzelne, ohne Abbruch des Laufs | 0 |
| 2.61 Tag 1 (fehler-13, fehler-15) | 2 | 0 | fehler-13: ja (in ±-Zeilen statt Block – vom Werkzeug abgelehnt); fehler-15: nicht beurteilbar | fehler-13: 2× | fehler-15: 2× (je 5.000/5.000 Token, Denkphase) |

Ein Lauf eines anderen Modells an einem Programmierfall liegt seit dem 19.12. **nicht** vor. Für llama-3.3, qwen2.5-coder,
mistral-small und gemma-4 gibt es also weiter nur die Formatprobe (18.12.) bzw. gescheiterte Einzelfälle. Eine belastbare
Rangfolge der kostenlosen Modelle für Programmierung ist damit **nicht** möglich – das wird hier nicht beschönigt.

### 6.2 Ursachen der Fehlschläge von Tag 1 und was 2.66 daran ändert

| Fall | Ursache | Art | Änderung in 2.66 | Nachweis |
|---|---|---|---|---|
| fehler-13 | eindeutige Änderung als −/+-Zeilen ohne Trennzeile „=======“ | **Werkzeug** (zu strenges Lesen), nicht Modell | deterministische Normalisierung (Diff, ±-Zeilen, Codezäune, Zierrat, Einrückung) – danach dieselben Herkunfts-, Eindeutigkeits-, Sperr- und Testprüfungen | 26 Tests inkl. Manipulationen (`tests/ki-format-266.spec.mjs`); die echte Antwort aus Lauf 52868895333 wird offline gelesen, Herkunft ✓, Diff fachlich gleich der richtigen Korrektur – **nur offline**, kein neuer Lauf |
| fehler-15 | Denkphase von gpt-oss (Standard „medium“) verbraucht die gesamte Ausgabegrenze; zweiter Versuch unter fast gleichen Bedingungen | **Modellgrenze** + Werkzeug (identische Wiederholung) | keine identische Wiederholung (Fingerabdruck); nächster Versuch mit kürzerem Kontext, ohne Muster/Erfahrung/Diagnosen, direkte Antwort, Denkaufwand „niedrig“ (KI-Worker 1.7.0); zweimal leer → Abbruch statt drittem Aufruf | 7 Tests mit Attrappen (`tests/ki-leer-266.spec.mjs`); **Wirkung am echten Modell unbelegt** bis zur Probe nach der Blindrunde |

Eingabelänge war **nicht** die Ursache: ca. 6.600 Token bei 128.000 Token Kontextfenster. Die Analyse im selben Lauf
(kleinere Antwort) lieferte 580 Token sinnvollen Text.

### 6.3 Eignung je Aufgabenart (Stand jetzt)

| Aufgabe | Erste Wahl | Begründung / Datenlage | Zweite Wahl |
|---|---|---|---|
| Diagnose (Ursache aus Symptom) | gpt-oss-120b | 2.60: Datei 6/6, Ursache 4/6 ganz, 2/6 teilweise; 2.61: fehler-13 Ursache richtig, fehler-15 ohne Korrektur nicht bewertbar – **für eine Festlegung ausreichend, für einen Vergleich nicht** (nur ein Modell) | offen |
| Korrekturen (eine Datei) | gpt-oss-120b | einziges Modell mit fachlich richtigen Korrekturen; Engpass waren Format (behoben) und Denkbudget (vorbereitet) | gemma-4-26b ohne Denkphase **zu messen** (umfang-1) |
| Mehrdateiänderungen | gpt-oss-120b | fehler-12/fehler-10: Folgeänderungen teils richtig; Werkzeug prüft seit 2.63/2.65 Folgen deterministisch | – (keine Daten) |
| Tests schreiben | gpt-oss-120b | eigene Tests gültig in fehler-1, -11, verbesserung-2; defekt in fehler-12 – Prüfung bleibt beim Werkzeug | – |
| Neue Funktionen | gpt-oss-120b | verbesserung-2 vollständig (PR #96, Übung) – **1 Fall** | – |
| Strategie, Marketingtexte, Rechercheauswertung | llama-3.3 (unverändert, Chat) | **kein Vergleich**; Rechnen, Bewerten und Quellenprüfung macht die App ohne Modell | gemma-4-26b (Ausweichmodell) |

### 6.4 Vergleichsmessung nach der Blindrunde (nicht vorher – Bedingungen der Runde 2.61 bleiben unverändert)

Voraussetzungen: Blindrunde abgeschlossen (04.01.), KI-Worker 1.7.0 nach Freigabe bereitgestellt. Kosten: im
kostenlosen Tageskontingent, je Probe höchstens 3 Aufrufe, Formatproben eigene Tagesgrenze 2.

| Tag | Probe | Planeinträge (`probe_modelle`) | Frage |
|---|---|---|---|
| 1 | `umfang-1` | `gpt-oss-120b`, `gpt-oss-120b:niedrig`, `gemma-4-26b-a4b-it` | Bleibt gpt-oss bei großem Kontext leer? Hilft der niedrige Denkaufwand? Ist gemma ohne Denkphase eine Ausweichlösung? |
| 2 | `umfang-1` | `qwen2.5-coder-32b-instruct`, `mistral-small-3.1-24b-instruct`, `llama-3.3-70b-instruct-fp8-fast` | Format und Inhalt der übrigen kostenlosen Modelle bei großem Kontext |
| 3 | `logik-2` | Sieger von Tag 1/2 mit und ohne `:niedrig` | Sinkt die Qualität bei geringem Denkaufwand (Sonderfall-Logik)? |

Nur Proben mit erfundenen Aufgaben – keine bekannte Übungslösung, kein Bezug zu laufenden Blindübungen (keine
Überanpassung). Eine Festlegung „Ersatzmodell“ im Korrekturablauf folgt erst aus diesen Messungen und wird dem Gründer
vorgelegt; bis dahin ist `ersatzModell` im Werkzeug aus.

## 7. Stand 2.67.0 (31.12.2026): Vergleich mit möglichst wenigen Aufrufen

`scripts/ki-vergleich.mjs` legt aus den bisherigen Proben **deterministisch** fest, ob noch eine Probe nötig ist und welche
(`node scripts/ki-vergleich.mjs ergebnisse.json` → Eintrag für `probe_modelle`). Es ruft selbst keine KI auf. Erst nach
der Blindrunde 2.61 und nach der Bereitstellung des KI-Workers 1.7.0.

| Stufe | Probe | Modelle | Wann | Aufrufe |
|---|---|---|---|---|
| 1 | `umfang-1` (großer Kontext) | gpt-oss, gpt-oss:niedrig, gemma | immer – zugleich **Funktionsprüfung KI-Worker 1.7.0** | 3 |
| 2 | `umfang-1` | qwen, mistral, llama | **nur** wenn in Stufe 1 kein Modell Format und Inhalt richtig hat | 0 oder 3 |
| 3 | `logik-2` (Sonderfall-Logik) | Sieger mit und ohne `:niedrig` | **nur** wenn der Sieger den niedrigen Denkaufwand braucht | 0 oder 2 |

Damit 3 bis 8 Aufrufe statt fest 9. „Bestanden“ heißt: Format lesbar **und** Inhalt richtig, nie eine leere Antwort.
Sieger: bestanden, dann weniger Ausgabe-Token, dann kürzere Dauer.

**Zusätzlich beantwortet ohne eigenen Aufruf:** Wirkung der Kontextgröße. `umfang-1` enthält denselben Fehler wie `logik-1`
(kleiner Kontext, am 18.12. gemessen). Löst gpt-oss `logik-1`, aber nicht `umfang-1`, ist die Kontextgröße der Engpass.
Dann heißt die Maßnahme „Kontext verkleinern“ und nicht „Modell wechseln“.

**Funktionsprüfung KI-Worker 1.7.0** (aus Stufe 1):

| Ergebnis | Bedeutung |
|---|---|
| angenommen | Der Worker meldet „niedrig“. Die Denk-Token mit und ohne werden gegenübergestellt; das ist die tatsächliche Wirkung. |
| nicht unterstützt | Cloudflare lehnt den Parameter ab, der Rückfall ohne Parameter funktioniert. Keine Wirkung, aber auch kein Schaden. |
| Fehler | Der Aufruf mit „niedrig“ scheitert. Dann den Rückweg auf 1.6.0 prüfen. |

Danach laufen die Live-Prüfungen „KI-Schutz“ und „Agent“: App-Chat und Agent-Modus müssen unverändert funktionieren.
Neurons je Probe stehen in der Auswertung; das Tageskontingent bleibt bei 7.200, Proben höchstens 3 Aufrufe.

**Verschiedene Modelle je Arbeitsschritt.** Geprüft, aber nicht eingeführt.
- Die Diagnose war nicht der Engpass: In 2.60 war die Datei 6/6-mal richtig.
- Die Korrektur scheiterte am Format (in 2.66 behoben) und am Denkbudget (1.7.0).
- Ein zweites Modell für die Diagnose würde Aufrufe kosten, ohne einen belegten Fehler zu beheben.
- Ändert sich das nach den Messungen, wird es mit Daten vorgeschlagen.
