# Blindtests nach 2.60 (Freigabe des Gründers vom 27.12.2026)

Für alle Läufe gilt dieselbe Grundlage:
- Modell `@cf/openai/gpt-oss-120b`, Verfahren `gezielt`, Ablauf `ki-korrektur.yml` auf `main` (`d4caf54`).
- Kostenloses Tageskontingent (6 Aufrufe, 2.400 Neurons), Budget unverändert.
- **Während der Blindtests werden die KI-Korrekturwerkzeuge nicht verändert.**

## Bewertungsraster
Bewertet wird mit Ja / Nein / nicht prüfbar (–):
1. richtige Datei;
2. richtige Ursache;
3. Regressionstest sinnvoll (scheitert ohne Korrektur fachlich);
4. Korrektur wirksam;
5. Korrektur minimal;
6. keine erfundenen Dateien oder Funktionen;
7. alle unabhängigen Prüfungen bestanden;
8. gültiger Entwurfs-PR;
9. Nachweis über den verborgenen Abnahmetest.

„Offline nachgeprüft“ heißt: Die Änderung der KI wurde von Hand auf die Übung angewendet und gegen den verborgenen Abnahmetest geprüft, ohne KI-Aufruf. Das zählt **nicht** als Erfolg der KI, sondern zeigt nur, wo der Fehler lag.

## Tag 1 – 28.12.2026

### fehler-9 (Übung, Logik) – Lauf 52194234713: **fehlgeschlagen**
- **3 KI-Aufrufe**, 1.022 Neurons, 2 Korrekturversuche.
- **Diagnose:** richtige Datei (`js/ci.js`) und richtige Stelle (`unzuverlaessig` in `ciLage`). Die Begründung „späteres Grün auf anderem Stand zählt fälschlich“ stimmt.
- **Ablehnung:** Beide Versuche wurden vom Werkzeug abgelehnt („Suchtext nicht im vorhandenen Code gefunden“). Ursache: Der Suchtext der KI hatte 6 statt 4 Leerzeichen Einrückung. Der Inhalt der Zeile war wörtlich richtig. Auch die Rückmeldung für den zweiten Versuch nannte die Einrückung nicht.
- **Inhaltlich falsch:** Die KI ersetzte `(gleicherStand || gruen > 0)` durch `gleicherStand` und entfernte damit auch den Fall „einmal rot, danach grün = unzuverlässig“. Diesen Fall beschreibt die Aufgabe ausdrücklich als korrekt.
- **Offline nachgeprüft:** Der verborgene Abnahmetest wäre **gescheitert** (`ci-einordnung-260`, Fall „Zweimal auf verschiedenen Ständen rot …“). Die übrigen 17 Tests zu `js/ci.js` bestanden.

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | teilweise | – | Nein | Ja | Ja | Nein | Nein | Nein |

### fehler-10 (Übung, Oberfläche) – Lauf 52194562292: **fehlgeschlagen (Werkzeug), Inhalt richtig**
- **3 KI-Aufrufe**, 781 Neurons, 2 Korrekturversuche.
- **Diagnose:** richtige Datei (`js/monat.js`) und richtige Funktion (`mabSheet`). Die Ursache ist exakt benannt: `r.cur.erg > 0` statt `< 0`.
- **Abgelehnt, obwohl die Änderung richtig war:**
  - **Versuch 1** wurde als „Änderungen überlappen sich“ abgelehnt. Die KI hatte denselben Block mehrfach geliefert.
  - **Versuch 2** wurde von der Herkunftsprüfung abgelehnt („Zeile nicht aus der Modellantwort“). Der Suchtext war nur ein Teil einer langen Zeile. Das Werkzeug wertete die ganze ersetzte Zeile als nicht von der KI stammend.
  - Die Änderung selbst war genau die richtige, Zeichen für Zeichen die Umkehrung des Übungsfehlers.
- **Offline nachgeprüft:** Mit der Änderung der KI besteht der verborgene Abnahmetest (`monat-ansicht-260`).

| 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|
| Ja | Ja | – (nicht ausgeführt) | Nein (nicht angewendet) | Ja | Ja | Nein | Nein | Nein |

### Erkenntnisse Tag 1
Die Erkenntnisse sind festgehalten, aber **nicht umgesetzt**, weil die Werkzeuge während der Blindtests unverändert bleiben.
- **Verankerung wirkt:** Anders als bei fehler-7 vor 2.60 fand die KI beide Male die richtige Datei und Funktion und erfand keine Namen.
- **Neuer Engpass ist die Übernahme der Änderung durch das Werkzeug, nicht die Diagnose.** Drei Schwachstellen:
  1. Einrückung muss exakt übereinstimmen. Hier wäre ein Abgleich ohne Rücksicht auf führende Leerzeichen nötig, mit Rückmeldung „Einrückung weicht ab“.
  2. Doppelte, identische Blöcke werden als Überlappung abgelehnt, statt sie zusammenzufassen.
  3. Teilzeilen-Ersetzungen scheitern an der Herkunftsprüfung, weil sie die ganze Zeile prüft statt der von der KI gelieferten Teile.
- **Inhaltlich** lag die KI bei fehler-10 richtig, bei fehler-9 nur teilweise: Die Einschränkung aus dem Aufgabentext wurde nicht beachtet.

### Nebenbefund: Testlauf auf `main` nach der Zusammenführung
- **Lauf 52167425183 rot:** Der Paketspiegel für die Browser-Systempakete brauchte zu lange. Das ist Infrastruktur und kein Programmfehler.
- **Schwachstelle im Ablauf:** Der Wiederholungsversuch scheiterte an der apt-Sperre, weil der abgebrochene erste Vorgang noch lief.
- **Wiederholung:** Ein Wiederholungslauf wurde gestartet (höchstens einer erlaubt). Das Ergebnis wird unten nachgetragen.
