# Auftrag 2.63.0 – Unabhängigkeit von Claude Code (Entwicklungszweig `claude/vivalink-ai-2-63`)

Stand 30.12.2026. Nicht zusammengeführt, nicht veröffentlicht, Agent 1.22.0 nicht bereitgestellt – alles wartet auf die Freigabe des Gründers.
2.62.0 (PR #98) bleibt unberührt; die Blindtests laufen unverändert bis 04.01.2027 auf `main`.

## 1. Ablösung der Claude-Aufgaben (§6): risikobasiert statt pauschal 4 Wochen

Jede Pflicht einer Claude-Aufgabe hat eigene Kriterien nach Risiko. Gezählt wird nur, was belegt ist (Prüfläufe auf `main`, Nachweis der KI-Korrektur, Instagram-Messung, Recherche-Ergebnisse). Fehlende Daten ergeben „unbelegt“, nie „ok“.

| Pflicht | Risiko | Kriterien (alle nötig) |
|---|---|---|
| Wartung › Tests | niedrig | ≥ 7 erfolgreiche Läufe, ≥ 7 Beobachtungstage, Fehlerquote ohne Infrastruktur ≤ 25 %, keine offene Produktionsstörung |
| Wartung › Version/Selbstdiagnose | niedrig | ≥ 10 Läufe, ≥ 5 Tage, ≤ 10 % Fehler des Ablaufs selbst |
| Wartung › Fehler beheben | hoch | ≥ 3 angenommene KI-Korrekturen, Blindtest-Quote ≥ 67 %, keine Sicherheitsverstöße |
| Inhalte › Entwürfe | mittel | ≥ 3 Lauftage, ≥ 3 Formate, ≥ 90 % ohne Faktenfehler, ≤ 30 % nachbearbeitet (ab 3 Messungen), richtiges Verhalten bei fehlendem Markenprofil |
| Inhalte › Qualität, Analyse | mittel | Qualitätsvergleich, ≥ 2 Wochenberichte |
| Störung › Erkennen | mittel | Wächter ≥ 20 Läufe über 7 Tage, Selbstdiagnose belegt |
| Störung › Korrektur | hoch | wie „Fehler beheben“ |
| Störung › Rechercheaufträge | mittel | Recherche an, ≥ 3 Ergebnisse, ≥ 2 Arten, ≤ 1/3 Lücken |

Lange Beobachtung bleibt dort, wo sie nötig ist (Korrektur: Blindtests; Inhalte: echte Nachbearbeitung). Bei niedrigem Risiko reichen eine Woche und eine niedrige Fehlerquote.

Befund 30.12.: Die roten Läufe der Selbstdiagnose waren größtenteils **richtige Meldungen** roter Tests auf `main`. Ein Fehlschlag zählt deshalb als Befund, wenn innerhalb von 36 Stunden davor ein Testlauf belegt fehlschlug.

### Stand aus den echten Läufen (GitHub, 02.–30.12.2026, nur `main`)
- Tests: 80 erfolgreich, 13 fehlgeschlagen, 29 Tage → Kriterien erfüllt (Fehlerquote ≤ 14 % vor Abzug der Infrastruktur).
- Selbstdiagnose: 41 erfolgreich, 21 Befunde, 7 Fehlschläge ohne belegten Anlass (06.–08.12. und 22.–23.12.) → Quote 10 %, genau an der Grenze.
- Wächter Hintergrund-Agent: 191 erfolgreich, 0 Fehler, 29 Tage → erfüllt.
- KI-Korrektur: Blindtests laufen bis 04.01. → **unbelegt**.
- Instagram und Recherche: nur in der App messbar; Recherche ist aus → **unbelegt**.

Die endgültige Bewertung zeigt die App unter Mehr › Autonomie. Diese Zahlen sind eine Nachrechnung mit derselben Regel.

## 2. Internetrecherche (§4): Bedarf, Datensparsamkeit, Kennzeichnung (Agent 1.22.0)
- Bedarf wird selbst erkannt:
  - Meetup ohne Ort → Ort prüfen;
  - Markteinführung oder keine Nutzer nach dem Start → Startregion;
  - Finanzziele oder -fristen → Wirtschaftslage (EZB/Eurostat, höchstens einmal täglich, ohne KI-Aufruf).
- Übermittelt wird nur ein geprüfter, öffentlicher Orts- oder Regionsname.
  - Abgelehnt werden: Ziffern, Sonderzeichen, Adressen (Straße/Gasse/Weg), Personenanreden, interne Begriffe (Kunde, Umsatz, Rechnung, IBAN, Passwort, intern, vertraulich, Vivalink, Test …) und mehr als 4 Wörter.
  - Ein abgelehnter Begriff wird als „gesperrt“ angezeigt, nicht gesendet.
- Quellen ausschließlich Wikidata, Eurostat, EZB, OpenStreetMap; jedes Ergebnis trägt „Quelle · Sicherheit · Stand · abgerufen“ und „nicht bestätigt“, wo zutreffend.
- Wirksam erst, wenn (a) 2.63/Agent 1.22.0 freigegeben und bereitgestellt ist und (b) der Gründer den Schalter „Internetrecherche“ in der App einschaltet. Kosten: keine (öffentliche, kostenlose Schnittstellen; Cloudflare-Free-Kontingent).

## 3. Programmierung (§8): KI-Aufrufe je Auftrag
- Neues Verfahren „sparsam“: Der Analyseaufruf entfällt nur, wenn die Fundstelle eindeutig ist. Dafür muss die beste Datei mindestens doppelt so viele Punkte haben wie die zweite, und die Fehlermeldung muss eine dort definierte Funktion nennen.
- Messung über die abgeschlossenen Übungen fehler-1 bis fehler-12: Die Regel greift nur bei **1 von 12** Aufträgen, dort aber richtig. Die Ersparnis ist also klein.
- Eine gelockerte Regel (ohne Funktionsnamen) hätte in 5 weiteren Fällen auch richtig gelegen. Sie wird aber erst nach den Blindtests an neuen Fällen gemessen, nicht an bekannten Lösungen.
- Standard bleibt „bloecke“; kein Eingriff in die laufenden Blindtests.

## 4. Instagram (§9)
- Alle offenen Vergleichsproben stehen auf einmal zur Bewertung.
- Eine neue Probe entsteht, sobald alle bewertet sind (statt wöchentlich), höchstens einmal täglich; nach 6 Urteilen ist der Vergleich abgeschlossen.
- Startet nach Veröffentlichung von 2.62 (die Hintergrunderzeugung ist Teil von 2.62); keine Veröffentlichung von Beiträgen.

## 5. Prüfungen
- `npm run test:local`: 2476 bestanden; 3 Fehlschläge waren eine veraltete Versionsangabe (Agent 1.21.0) in `agent-bereitstellung.spec.mjs`, angepasst und erneut 21/21 bestanden. `check:sensitive` und `check-syntax` sauber.
- Neue Tests:
  - `abloesung-263`, `agent-recherche-263`, `ki-sparsam-263`;
  - Bündeltest in `insta-ki-262`;
  - Layout „Autonomie/Ablösung“.
- WebKit läuft in GitHub Actions.
- Restrisiken:
  - Die Ablösungskriterien sind nur so gut wie die erfassten Läufe. Die App sieht nur, was die GitHub-Schnittstelle liefert (höchstens 120 Läufe).
  - Der Recherchefilter kann seltene öffentliche Ortsnamen mit Ziffern oder Sonderzeichen ablehnen. Das ist sicher, aber eine Lücke.
