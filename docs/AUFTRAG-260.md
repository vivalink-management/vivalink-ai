# Entwicklungsauftrag 2.60.0 – Eigenständige Programmierung, Unternehmensarbeit, Unabhängigkeit (27.12.2026)

Stand: entwickelt und getestet auf `claude/vivalink-ai-audit-5jsxqp`, **nicht zusammengeführt, nicht veröffentlicht**.
Agent (1.21.0) und KI-Worker (1.6.0) sind **unverändert**: Es ist keine Bereitstellung nötig, und es gibt keine neuen Rechte oder Kosten.
Feste Zielbewertung und Abhängigkeitsliste: `docs/ZIELBEWERTUNG.md`.

## 1. Programmierfähigkeit (§1)

### Analyse der fehler-7-Fehlschläge (24.12. Lauf 51470528563, 27.12. Lauf 52105704662)
- **Kontext war eine Hauptursache (korrigiert am 27.12.; die erste Fassung dieses Berichts war hier falsch).** Messung ohne KI auf dem Stand vor 2.60 (`main` 7994a13): `js/insights.js` stand nur auf Platz 5 der Kandidaten, **kein** Ausschnitt dieser Datei lag im Kontext, die Funktion `externalSuggestions` (Zeilen 55–79) also nicht. Der echte Lauf vom 27.12. bestätigt das: Die KI änderte `server/agent-auftrag.mjs`. Mit 2.60 liegen die Zeilen 55–79 im Kontext (Abdeckung der Fehlerübungen 7/12 → 11/12). Ob das allein reicht, zeigt erst ein neuer KI-Lauf.
- **Zweite Ursache: erfundene Namen** (Folge des fehlenden Kontexts). Das Modell erfand `js/memory.mjs`, `parseExternalSuggestion` und einen `memCreate`-Import. Außerdem schrieb es in die Top-Datei `server/agent-auftrag.mjs`, weil dort das Wort „claude“ vorkommt.
- **Schwache Rückmeldung.** Beim zweiten Versuch hieß sie nur „Suchtext nicht gefunden“. Das half nicht weiter.

### Umgesetzt
- **`scripts/ki-verankerung.mjs` (neu):**
  - Funktionsverzeichnis der Kandidatendateien („nur diese Namen gibt es dort“) für die Anfrage;
  - ähnliche Funktionen statt erfundener Namen (z. B. `parseExternalSuggestion` → `externalSuggestions`);
  - Ortung des Suchtexts in der richtigen Datei mit Zeile;
  - ähnliche Dateien zu erfundenen Dateien;
  - Prüfung, ob neue Tests nur vorhandene Funktionen aufrufen (0 Fehlalarme über 170 bestehende Tests).
- **Rückmeldung an den nächsten Versuch:** Befunde des Werkzeugs gehen an den nächsten Versuch. Darin steht, wo der Suchtext wirklich steht und welche Funktionen es in der Datei gibt. Bisher kam nur „nicht gefunden“ an.
- **Kontextauswahl:**
  - Zitierte Texte aus der Störung werden im ganzen freigegebenen Code gesucht (Repository-Suche vor der Korrektur).
  - Funktionen, deren Namensteile zur Störung passen, kommen als eigenes Fenster hinzu, aber nur im Zusatzbudget.
  - Kontextabdeckung der Zielstelle über alle 12 Fehlerübungen: vorher 7/12, jetzt 11/12. Nur der zurückgehaltene Fall fehler-8 fehlt noch; an ihm wurde nichts nachgestellt.
- **Methoden geprüft:**
  - *Test zuerst* ist schon erzwungen (der Gegentest muss ohne Korrektur scheitern).
  - *Echte Testausgabe an den nächsten Versuch* gibt es schon seit 2.53.
  - *Dynamische Ausgabegrenzen:* Die Grenze steht im KI-Worker fest. Eine Änderung brächte keinen belegten Nutzen und keine freien Reserven, daher unverändert.
  - *Denkstufe (reasoning):* Für gpt-oss-120b nennt die Cloudflare-Dokumentation kein Anfragefeld. Sie ist daher nicht einstellbar und nicht messbar.
  - *Modellvergleich:* DeepSeek ist ausgeschlossen. Ein neuer Vergleich wäre erst nach der Zusammenführung möglich.
  - Budgets sind nicht erhöht.

## 2. Blindübungen (§2)

| Übung | Art | Status | Was wird geprüft | Abnahme |
|---|---|---|---|---|
| fehler-9 | Logik (Prüflauf-Einordnung) | Übung | Ursache in `js/ci.js` | `ci-einordnung-260` Test 1 |
| fehler-10 | Oberfläche (Monatsabschluss) | Übung | Verlust nicht rot | `monat-ansicht-260` |
| fehler-11 | Hintergrund-Agent (Messung) | zurückgehalten | `server/agent-messung.mjs` | `agent-1130` (Messung) |
| fehler-12 | Mehrdatei (Symptom Startseite, Ursache `js/ci.js`) | zurückgehalten | Befund fehlt | `ci-einordnung-260` Test 2 |
| verbesserung-2 | kleine Funktionsverbesserung (Monatsabschluss-Text) | zurückgehalten | verborgene Abnahme | `verbesserung-2.abnahme` |

- Jede Übung ist durch eine Mutationsprüfung abgesichert: Jeder eingebaute Fehler wird von seinem Abnahmetest erkannt. Bei zwei Übungen fehlte dieser Test zuvor und wurde neu geschrieben.
- Die KI bekommt keine Lösungen. Die Übungsdateien liegen außerhalb des KI-Kontexts.
- **Ergebnis der 9 Kriterien: noch keine Läufe.**
  - Der Ablauf `ki-korrektur` läuft nur auf `main`. Die neuen Werkzeuge und Übungen sind dort erst nach deiner Freigabe der Zusammenführung.
  - Ein Lauf mit dem alten Stand würde die neue Verankerung nicht prüfen.
  - Ich habe deshalb nichts als Erfolg gewertet. Nach der Freigabe sind vorgesehen (je höchstens 6 kostenlose Aufrufe am Tag):
    - Tag 1: fehler-9, dann fehler-10;
    - Tag 2: fehler-11 und fehler-12;
    - Tag 3: verbesserung-2, danach fehler-7 erneut.

## 3. Fehlerkette (§3) – `js/ci.js` `ciVorpruefung`/`ciKette`
- Neun Stufen:
  1. erkannt
  2. eingeordnet
  3. Ursache (nur Beobachtung)
  4. priorisiert
  5. KI-Auftrag
  6. Lösung
  7. unabhängige Prüfung
  8. Entwurfs-PR
  9. Wirkungsnachweis (nur nach Zusammenführung **und** 5× grün)
- **Kein KI-Auftrag** bei:
  - Infrastruktur;
  - beabsichtigter Sicherheitssperre (z. B. Prüfung auf vertrauliche Inhalte);
  - fehlender Fundstelle;
  - bereits behobenen Fehlern;
  - „seitdem grün“ (nicht reproduzierbar);
  - unzuverlässigen Tests;
  - doppelter Fundstelle;
  - vorhandenem Entwurfs-PR;
  - erfolglosem Versuch auf demselben Stand (Sperre 3 Tage);
  - zweimal erfolglosen Versuchen (dann geht der Fehler an Claude oder dich).
- Die Selbstdiagnose meldet nur Kandidaten, die die Vorprüfung bestehen, und nennt sonst den Grund.
- `KI_KORREKTUR_AUTO` bleibt aus. Es gibt keine automatische Zusammenführung.

## 4./5. Geschäftsarbeit und Instagram (§4, §5) – `js/insta-woche.js`
- **Wochenarbeit der eigenen KI im Bereich „Insta“:**
  - Bewertung offener Entwürfe (Faktenprüfung und Wiederholung gegenüber den letzten 60 Tagen);
  - freigabebereite Entwürfe zuerst;
  - Veröffentlichungsplan der nächsten 7 Tage mit freien Terminen;
  - Prioritäten, z. B. fehlende Meetup-Ankündigung oder -Erinnerung;
  - Ergebnisse erst ab 3 ausgewerteten Beiträgen, sonst ausdrücklich „Daten unzureichend“;
  - abgeleitete Verbesserungen;
  - kopierbarer Text.
- **Vergleich mit Claude ohne Doppelarbeit:** Entwürfe der Claude-Aufgabe (`ki-aufgabe`) und eigene Entwürfe (`regel`) werden über 8 Wochen verglichen. Gemessen werden: ohne Prüfhinweis, angenommen, abgelehnt, Wiederholung und Interaktion. Unter 4 Entwürfen je Seite gibt es „keine belastbare Aussage“.
- **Grenzen:** Nichts wird veröffentlicht, es gibt keine Werbeausgaben, und kein Status wird verändert.
- **Ein gemeinsames Instagram-Konto für mehrere Städte: nur Plan, nicht umgesetzt.**
  - Vorschlag: je Beitrag ein Feld „Stadt“, Meetup-Abdeckung je Stadt, ein gemeinsamer Plan mit höchstens einem Stadtbeitrag pro Tag und Ortsangabe im ersten Satz.
  - Voraussetzung: deine Entscheidung zum Kontokonzept und eine Datenformat-Änderung (SCHEMA) mit Migration.
- Die Claude-Aufgabe „Instagram-Entwürfe und Wochenanalyse“ bleibt aktiv. Abschalten erst, wenn der Vergleich über mehrere Wochen gleichwertig ist und du zustimmst.

## 6. Recherche (§6)
Unverändert und vorbereitet (Quellenkatalog, Kennzeichnung, Injektionsschutz). Der Abruf ist aus. Es gibt keine neuen externen Datenempfänger. In der Abhängigkeitsliste ist die Recherche als C eingestuft (teilweise übernommen).

## 7. Lernen (§7)
- Neu gilt: Wirkung nur mit Beleg. Das zeigen der Wirkungsnachweis der Fehlerkette, „Daten unzureichend“ in der Instagram-Auswertung und die Messkategorie „nachgewiesene Ergebnisse“.
- Eine erledigte Aufgabe gilt nicht als Wirkung.

## 8. Messung (§8)
- **Ursache 87 Vorgänge / 55 technische Hinweise:** Die App fasste nur interne Hinweise mit exakt gleichem Titel und Text zusammen.
  - Technische E-Mails (z. B. GitHub „Run failed …“ mit wechselnder Laufnummer) sind extern und wurden nie zusammengefasst: jede Meldung ein Vorgang.
  - Hinweise mit Aktion „hinweis“ wurden ebenfalls nie zusammengefasst.
  - Hinweise mit wechselnden Zahlen auch nicht.
  - Behoben in `js/agent.js` (`agGruppenSchluessel`). Im Test ergeben 36 solcher Vorgänge jetzt 8.
  - Kundennachrichten, Belege und Vorgänge mit Aktion bleiben einzeln. Die Einzelmeldungen bleiben in der Gruppe erreichbar.
  - Die echten Zahlen auf deinem Gerät kann ich nicht prüfen; sie zeigen sich erst nach der Veröffentlichung.
- **Alte fehlerhafte Meetup-Aufträge:** Ohne Zugriff auf den Agent-Speicher (nur auf deinem Gerät mit Geräteschlüssel lesbar) nicht nachprüfbar. Sie stehen als Prüfpunkt in den nächsten Schritten.
- **Kopierbarer Messbericht** in „Messung Echtbetrieb“: Er enthält nur Zählerwerte und feste Kategorien, getrennt nach:
  - Routine;
  - künstlichen Tests;
  - Analysen;
  - vorbereiteten Arbeiten;
  - Geschäftsaufgaben (ehrlich „nicht getrennt erfasst“);
  - gelösten Problemen;
  - Ergebnissen;
  - Eingriffen;
  - Claude-Rückgriffen.

  Zeitersparnis steht als „nicht gemessen“.
- **Befund der 7-Tage-Messung bleibt gültig:**
  - nur 1 eigenständige nicht-technische Arbeit;
  - keine belegte Geschäftswirkung;
  - keine gemessene Zeitersparnis;
  - starke Abhängigkeit von Claude.

## 9. Claude-Abhängigkeiten (§9)
- Die vollständige Liste A–D mit 22 Aufgaben steht in `docs/ZIELBEWERTUNG.md`: 3 × A, 7 × B, 8 × C, 4 × D.
- Keine Claude-Aufgabe wurde abgeschaltet: Für keine Aufgabe ist die Übernahme über einen längeren Zeitraum belegt.

## 10. Ressourcen (§10)
- **CPU (Hauptrisiko):** Cloudflare nennt für Workers Free **10 ms CPU je Cron-Aufruf** (Limits-Seite, Stand 22.12.2026).
  - Bei dauerhafter Überschreitung bricht Cloudflare ab (Fehler 1102, `exceededCpu`). Eine Toleranz für seltene Überschreitungen ist genannt, aber nicht beziffert.
  - Der Agent lag im Median bei 56 ms. Bisher gab es keine Abbrüche.
  - Ich kann die Werte nicht selbst ablesen: Der Cloudflare-Zugang ist bewusst entfernt und wird nicht wiederhergestellt.
- **D1 (Free):** 5 Mio. gelesene und 100.000 geschriebene Zeilen pro Tag. Der Kontrollabruf braucht nach früherer Messung 3 Lesezugriffe pro Tag in Supabase.
- **Diese Version:** keine zusätzlichen Anfragen, Schreibvorgänge oder KI-Aufrufe im Agenten. Die neuen App-Funktionen rechnen nur lokal.

## 11. Kontrollabruf (§11)
- Verlängert bis 31.01.2027 im privaten Repository. Die Kosten sind geprüft: ≤ 93 Läufe im Januar, je ≤ 1 abgerechnete Minute, innerhalb der freien Minuten.
- Die Kostenbremse (100 Läufe pro Monat) bleibt. Die Abweichung von 39,95 € bleibt sichtbar.
- Keine Änderung an Kontoeinstufungen oder Produktionsdaten, keine Rückerstattungen.

## 12. Zielbewertung (§12)
- Siehe `docs/ZIELBEWERTUNG.md`. Feste Regel: 0,2·entwickelt + 0,3·aktiviert + 0,5·bestätigt; Ziel 3 aus der Abhängigkeitsliste.
- **Ziel 1: 71 %.** Entwickelt 100 %, bestätigt 42 %.
- **Ziel 2: 77 %.** Entwickelt 100 %, bestätigt 58 %.
- **Ziel 3: 34 %.** Nachgewiesen übernommen: 14 %.
- Die Abweichung 93/74/32 ↔ 90/59/„niedrig“ war ein Fehler in meiner Berichterstattung (zwei Schätzreihen ohne Rechenregel) und ist dort erklärt.

## Sicherheit und Datenschutz
- `npm run check:sensitive`: keine vertraulichen Inhalte.
- Keine neuen Rechte, Geheimnisse oder Kosten. Keine Änderungen an Rork, Supabase, der Kunden-App oder dem VL-Test-Symbol.
- Der Messbericht und die Instagram-Wochenarbeit enthalten keine Adressen oder Kontakte (geprüft).
- `KI_KORREKTUR_AUTO` ist aus. Not-Aus, `main-schutz` und Verschlüsselung sind unverändert.
