# Prüfung nach Veröffentlichung 2.51.0 (17.12.2026)

Ergebnis einer praktischen Prüfung, ohne neue Entwicklung. Alle Szenariodaten sind künstlich und mit „TESTSZENARIO“
gekennzeichnet; geprüft wurde lokal mit allen fremden Adressen blockiert. Das Prüfskript liegt nicht im Repository.

## 1. Geschäftsfunktionen mit einem realistischen Testszenario

**Szenario:**
- Meetup-Community; die Registrierungen pro Woche sinken seit sechs Wochen (14 → 7, Ziel 20).
- Die Instagram-Follower stagnieren.
- Das nächste Meetup ist in 6 Tagen, ohne Ort.
- Fünf offene Aufgaben, darunter eine überfällige und eine Preisentscheidung mit Frist in 4 Tagen.
- Zweiter Durchlauf zusätzlich mit einer früher als „nicht wirksam“ bewerteten Maßnahme.

| Funktion | Brauchbar | Schwach oder fehlerhaft |
| --- | --- | --- |
| Wochenbericht | Tempo-Einschätzung (4 fällig, 2 erledigt → etwa 2 bleiben liegen), Entscheidung ohne Vorlage als Risiko, Fristenliste, Trend mit Ausgangswert | Lagebild meldet „Kennzahlen: in Ordnung“, obwohl die Registrierungen 65 % unter dem Ziel liegen und fallen (bewertet nur die Aktualität). Recherchezeile doppelt. „sinkt seit 3 Messungen“, obwohl es 6 sind. Großteil ist Neudarstellung vorhandener Zahlen. |
| Arbeitspakete | Prüfkriterium mit Ausgangswert, ehrliche Vollständigkeit, Zuständigkeit je Schritt, Entscheidungsvorlage mit Kriterien | Zwei Pakete für dasselbe Problem (Ziel verfehlt / Trend fallend) mit fast gleicher Empfehlung. Die Preisentscheidung mit Frist in 4 Tagen fällt aus den 5 Paketen heraus, das niedrig priorisierte „Gedächtnis fehlt Wissen“ bleibt drin. Ursachen „Saisonale Schwankung“ / „Ziel ambitioniert“ sind als Annahme gekennzeichnet, aber nicht aus den Daten abgeleitet. Meetup-Paket ignoriert die vorhandene Aufgabe „Ort bestätigen“. Prüfkriterium „Meetup-Anmeldungen am 31.12. höher“ liegt nach dem Meetup (23.12.). |
| Empfehlungen | konkret und mit Risiko | Fast immer „zusätzlicher Instagram-Beitrag“ – auch bei sechs Wochen Rückgang; kein Bezug zwischen stagnierenden Followern und sinkenden Registrierungen. |
| Lernen (unwirksame Maßnahmen) | **funktioniert**: die früher unwirksame Maßnahme wird gemieden, Begründung sichtbar | Ersatz ist teils schwächer (z. B. „Ziel überprüfen“) – ohne Hinweis, dass keine starke Alternative vorliegt. |
| Wirkungsprüfung | Belege mit Kennzahl, Ausgangswert und Veränderung | Ohne gestartete Maßnahmen leer (erwartbar). |
| Marketing | Wochenziel und fehlende Beiträge erkannt | Keine Inhalte ohne Studio-Daten (richtig: nichts erfunden). |
| Recherchebedarf | erkennt fehlende Recherche je Art, liefert Auftragstext | Recherche wird für dasselbe Problem zweimal angezeigt. |
| Lokaler Chat (ohne KI) | Kennzahlen mit 7- und 30-Tage-Veränderung | **Fehler:** „diese Woche fällig“ ist immer leer (`js/assistant.js`, Vergleich von Datumstexten mit `Math.max` ergibt `NaN`, seit 2.13). „Warum sinken …?“ liefert nur Zahlen, keine Hypothesen. Preisfrage: ehrlich „kann ich lokal nicht“. |
| KI-Einschätzung | nicht prüfbar ohne KI-Aufruf (lokal kein Modell) | – |

**Gesamturteil:** Die Funktionen sind zuverlässig, ehrlich gekennzeichnet und erfinden nichts. Echte Arbeitsergebnisse sind:
- Fristen- und Tempo-Einschätzung
- Entscheidungsvorlagen-Gerüst
- Prüfkriterien mit Ausgangswert
- gelernte Vermeidung unwirksamer Maßnahmen

Der größere Teil stellt aber vorhandene Informationen neu dar. Ursachenanalyse und Problemverknüpfung sind regelbasiert und schwach; Empfehlungen sind generisch.

Die gemessene Entlastung ist gering: Jedes Paket braucht weiterhin die Bestätigung des Gründers. Selbstständig erledigt wurde im Szenario nichts, weil im Testszenario keine Kategorie-Freigabe gesetzt war.

## 2. Hintergrund-Agent bei ausgeschalteten Geräten

**Heute möglich** (Agent 1.15.0, nur mit der freigegebenen Zusammenfassung v2: Kategorien, Zahlen, Daten – keine Texte):
- **Täglich:** Lagebild, Gesundheitscheck, Erreichbarkeit, Webseiten-Prüfung, Besucherzahlen.
- **Laufend:** E-Mail-Kopfzeilen einordnen, Stripe-Summen nur lesend abrufen.
- **Problemaufträge mit Optionen** (feste, allgemeine Vorgehensweisen ohne erfundene Fakten): Meetup ohne Ort, Fristen-Ballung, überfällige Kategorie, Marketing-Stillstand, unwirksame Maßnahmen.
- Entscheidungsvorlagen und Hinweise im Eingang.
- Ergebnisprüfung von Aufträgen, Lernstand und interne Selbstreparatur.
- Recherche und Analyse laufen über das KI-zuerst-Routing (KI-Worker, Agent-Modus, höchstens 2 von 6 Aufrufen am Tag), sonst über Claude als geplante Aufgabe.

**Grenzen:**
- Ohne Gerät gibt es keine Titel, Gedächtnisinhalte oder Beträge – jede inhaltliche Ausführung landet als „in der App übernehmen“.
- Aktionen mit Außenwirkung sind dauerhaft gesperrt (Liste `VERBOTEN`).

**Plan zur Erweiterung** (nur mit vorhandenen Feldern; keine neue Datenkategorie, kein Server-Schlüssel):
1. **Wochen-Vorbericht serverseitig** aus `fristen`, `aufgaben`, `zaehler`, `kennzahlen.trend` und `massnahmen`. Er enthält Tempo-Einschätzung, Fristen-Ballung, Trendwarnung und Stand der Maßnahmen. Die App ergänzt die Titel lokal. Umsetzbar im Agenten; Tests mit künstlicher Zusammenfassung.
2. **Fristenwächter:** Erinnerung 2 Tage vor Fristen der Priorität „hoch“ als Eingangshinweis (Kategorie und Datum, ohne Titel). Benachrichtigung nur, wenn der Gründer Web Push später freigibt – aktuell aus.
3. **Maßnahmen-Rückblick:** Bei `massnahmen.unwirksam ≥ 2` bereitet der Agent über den KI-Worker (Agent-Modus, Tagesgrenze) eine gekennzeichnete Einschätzung vor. Claude dient nur als Rückfall.
4. **Meetup-Vorlauf:** Bei `meetup.ortFest = false` und Meetup in ≤ 14 Tagen bereitet der Agent den Rechercheauftrag „Ort“ vor, über die vorhandene Recherche-Grundlage (Quellenkatalog, Kennzeichnung) statt über Claude.
5. **Marketing-Lücke:** `marketing.entwuerfe14 = 0` bei Ziel „anmeldungen“ → Hinweis mit Optionen. Die Entwürfe selbst entstehen weiter in der App.

Ausgeschlossen bleiben Aufgabentitel, Beträge und Gedächtnistexte auf dem Server. Dafür wäre eine neue Datenkategorie nötig, also eine Entscheidung des Gründers.

## 3. Verbleibende Claude-Abhängigkeiten

| Bereich | Ohne Claude | Claude nur Rückfall | Claude zwingend |
| --- | --- | --- | --- |
| Betrieb der App, Synchronisierung, Offline | ✓ | | |
| Agent-Zeitplan, Überwachung, Wächter, Selbstdiagnose, Live-Prüfungen (GitHub Actions) | ✓ | | |
| Wochenbericht, Pakete, Wirkungsprüfung, Vorlagen, KI-Chat (Workers AI) | ✓ | | |
| Veröffentlichung nach Merge (Pages automatisch) | ✓ (Merge durch den Gründer) | | |
| KI-Worker bereitstellen | ✓ (geschützter Workflow, Gründer) | | |
| Recherche und Analyse im Agenten | | ✓ (KI zuerst, 2/6 je Tag) | |
| Technische Ursachenanalyse von Störungen | | ✓ (Regeln und KI zuerst) | |
| Kleine Codekorrekturen | | (Ziel – noch nicht nachgewiesen) | ✓ derzeit |
| Neue Funktionen, Releases (Version, Tests, PR), CI-Reparaturen | | | ✓ |
| Agent bereitstellen (Token liegt in der Claude-Umgebung) | | | ✓ |
| VL Test aktualisieren | | | ✓ |

**Mit vorhandener Infrastruktur beseitigbar:**
- **Agent-Bereitstellung:** über einen geschützten Workflow wie beim KI-Worker. Das braucht ein Environment-Secret für das Agent-Token – das ist eine Berechtigungsänderung, also Freigabe des Gründers.
- **Versionserhöhung:** als Skript (deterministisch).
- **Recherche:** über die Recherche-Grundlage statt über Claude.

**VL Test** bräuchte einen Schreibzugang des Workflows auf `vivalink-ai-test` – eine neue Berechtigung, also Ihre Entscheidung.

**Mit kostenlosen Modellen voraussichtlich nicht zuverlässig:**
- Änderungen über mehrere Dateien
- unzuverlässige Tests (WebKit-Zeitverhalten)
- Sicherheitsbewertung
- Release-Vorbereitung

Bisher gibt es **keinen** erfolgreichen KI-Korrekturversuch, auch nicht an einem Einzeilenfehler.
