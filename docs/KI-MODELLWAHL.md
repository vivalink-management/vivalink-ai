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
