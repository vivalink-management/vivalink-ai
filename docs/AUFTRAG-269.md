# Entwicklungsauftrag 2.69.0 – Bericht

Zweig `claude/vivalink-ai-2-69` (baut auf 2.68 auf), Entwurfs-PR, **nicht zusammengeführt, nicht veröffentlicht**.
Keine neuen Berechtigungen, keine Kosten, kein zusätzlicher Modellaufruf, die Blindrunde ist unverändert. Agent und KI-Worker bleiben unverändert (Agent 1.23.0, KI-Worker 1.7.0).

## 1. Freigaben 2.68.0 und Agent 1.23.0 (§1, §2) – Ablauf

Die Freigaben gelten erst nach dem Ende der Blindrunde am 04.01. Bis dahin bleiben die PR-Köpfe #98–#104 unverändert. Stand 31.12.:
- #102 und #103: alle Pflichtprüfungen grün, ohne Konflikt;
- #104: Sicherheitsprüfung grün, Testlauf läuft.

Reihenfolge nach der Blindrunde (Ablauf aus `docs/AUFTRAG-267.md` Abschnitt 2, unverändert):
1. 2.62 → 2.68 nacheinander zusammenführen. Nach jedem Schritt:
   - Pflichtprüfungen auf dem zusammengeführten Stand;
   - Prüfung der Seite (Version, Service Worker);
   - VL Test aktualisieren, Symbol unverändert.
2. **Agent einmal bereitstellen, direkt mit 1.23.0** (statt 1.22.0 und danach 1.23.0).
   - 1.23.0 enthält alles aus 1.22.0. Eine doppelte Bereitstellung entfällt.
   - Die Funktionsprüfungen werden dadurch nicht schwächer: Nach der einen Bereitstellung laufen die Prüfungen für beide Versionen vollständig (Tabelle unten).
   - Bis dahin arbeiten 2.63–2.67 mit Agent 1.21.0. Das ist verträglich, weil die App die Agent-Version liest; die Recherche bleibt aus, bis der neue Agent läuft.
   - **Rückweg:** erneute Bereitstellung von 1.21.0 über denselben geschützten Ablauf.
3. KI-Worker 1.7.0, danach die Recherche-Probe.
4. 2.69 erst nach eigener Freigabe.

Prüfungen nach der Bereitstellung von Agent 1.23.0 (§2):

| Prüfung | Wie | Erwartung |
|---|---|---|
| Strategische Planung bei geschlossener App | nächster stündlicher Lauf mit freigegebener Zusammenfassung | Planungslücke (Rang 1–2 ohne passende offene Aufgabe) → genau ein App-Auftrag, keine Dublette |
| Planungslücken erkennen | `tests/agent-1230.spec.mjs` auf dem zusammengeführten Stand; im Betrieb der erste Lauf | Gegenfälle ohne Befund |
| Nur freigegebene Daten | `LIVE=1` live-agent; Zusammenfassung enthält nur Kategorien | keine neuen Felder, keine Freitexte |
| Übergabe an die App | App öffnen → Auftrag „Planungslücke“ in den Agent-Aufträgen | App zählt, ändert nichts selbst |
| Recherche (1.22.0) | Recherche-Probe: nur Wikidata, Eurostat, EZB, OpenStreetMap, nur öffentliche Suchbegriffe | Ergebnis mit Quelle; ohne Schalter kein Abruf |
| Verträglichkeit App / KI-Worker | Versionsanzeige, Agent-Modus des KI-Workers, Not-Aus, Zugriffsschutz | grün |
| Ressourcen, Kosten | Cloudflare-Übersicht (CPU je Lauf, Anfragen, D1) | im kostenlosen Rahmen |

## 2. Fortschritt nach Methode A (§3)

Methode, Liste, Stufen und Gewichte sind unverändert. Fortgeschrieben wird nur der Vergleichsstand („vorher“ = Stand 2.68).

| Ziel | technisch vorher (2.68) | technisch jetzt (2.69) | Veränderung | Echtbetrieb vorher | Echtbetrieb jetzt |
|---|---|---|---|---|---|
| 1. Nützlicher Management-Assistent | 83,1 % | 83,1 % | +0 Prozentpunkte | 71 % | 71 % |
| 2. Weitgehend autonome Management-KI | 79,4 % | 79,4 % | +0 Prozentpunkte | 77 % | 77 % |
| 3. Nahezu vollständig autonomes KI-Management | 67,6 % | 67,6 % | +0 Prozentpunkte | 34 % | 34 % |

**Gründe:**
- Keine Fähigkeit der festen Liste hat eine neue Stufe erreicht.
- Die Neuerungen in 2.69 sind Erweiterungen:
  - Prüfung fehlender Einträge: zu „Codefehler über mehrere Dateien“ (3) und „Neue Funktionen entwickeln“ (1);
  - fachliche Prüfung: zu „Arbeitspakete mit geprüftem Ergebnis“ (3).
- „Neue Funktionen entwickeln“ bleibt auf Stufe 1, solange kein Versuch der eigenen KI gelungen ist.
- Echtbetrieb unverändert, weil nichts veröffentlicht wurde.

**Wichtigste Hindernisse:**
- Ziel 1: Nutzung im Alltag nicht belegt; Recherche nicht bereitgestellt.
- Ziel 2: 2.62–2.68 nicht veröffentlicht; Pakete und Recherche noch nicht eingeschaltet.
- Ziel 3:
  - neue Funktionen und Entwicklungsplanung nur teilweise;
  - Mehrdateien-Korrekturen nicht im Betrieb erprobt;
  - Veröffentlichen bleibt bewusst beim Gründer.

## 3. Neue Funktionen eigenständig entwickeln (§4)

### Untersuchung des bestehenden Ablaufs

| Fähigkeit | vorhanden | Lücke |
|---|---|---|
| Komplexe Anforderungen verstehen | Störung oder Verbesserungsauftrag, zweistufige Analyse (`kiAnalyseAnfrage`), Zerlegung in Teilschritte (2.64) | – |
| Bestehende Programmstruktur analysieren | Komponentenkarte (`ki-analyse.mjs`), Kandidaten, Ausschnitte, passende Funktionen | Die Karte trennt App (`js/`) und Agent (`server/`) und liest keine Tests. Verbindungen über gemeinsame Kennungen (z. B. eine Befundart, die im Agenten entsteht und in der App eine Auftragsart ist) sieht sie nicht. |
| Relevante Dateien auswählen | Kandidaten, Nachforderung (`nachfordern`), Aufrufstellen bei Folgeänderungen (2.64) | wie oben |
| Umsetzungsplan, prüfbare Schritte | Zerlegung (2.64) | ausreichend; eine zusätzliche KI-Planungsstufe kostet Kontingent (Entscheidung 2.64) |
| Änderungen über mehrere Dateien | Folgeänderungen: geänderte Funktionen → Aufrufer (2.64/2.65) | **Neue Einträge einer vorhandenen Familie** (Befundart, Kategorie, Ergebnisart, Auftragsart) müssen an allen Geschwisterlisten stehen. Das prüfte nichts. |
| Neue Funktionen nach Vorlagen | Testmuster, passende Funktionen als Vorlage | Die Vorlage für einen neuen Familieneintrag ist die Familie selbst. Wo ihre Einträge überall stehen, war nicht ermittelbar. |
| Geeignete Tests | Gegentest erzwungen, Testregeln | Festgeschriebene Listen in bestehenden Tests werden beim neuen Eintrag rot |
| Fachliche Auswirkungen prüfen | Selbstprüfung, betroffene Tests | – |
| Fehlgeschlagene Lösungen verbessern | Rückmeldung je Klasse, Erfahrung ohne Lösungen, Ursachen je Fehlversuch (2.66) | – |

**Beleg für die Lücke:** Der Fehler ist mir selbst zweimal unterlaufen.
- 2.67: Die neue Kategorie fehlte in der festgeschriebenen Liste von `tests/richtlinie.spec.mjs`.
- 2.68: Die neue Agent-Version fehlte in zwei Versionslisten.

Beide Male fiel es erst im vollständigen Testlauf auf. Die eigene KI hätte dafür einen ganzen Testlauf und einen KI-Aufruf verbraucht – oder den Fehler gar nicht erkannt.

### Umsetzung: Prüfung fehlender Einträge (`scripts/ki-vorlage.mjs`)

Vorbild ist die Folgeänderungsprüfung aus 2.64: ohne Modellaufruf und ohne Testlauf, nur mechanisch.

1. Der KI-Vorschlag wird im Speicher angewandt.
2. Neu ist ein Schlüssel, der in einer vorhandenen Tabelle hinzukommt und vorher nirgends vorkam.
3. Die Familie sind die unterscheidbaren Schlüssel dieser Tabelle vor der Änderung.
4. Gesucht werden alle anderen Tabellen und Listen in App, Agent und Tests, die mindestens 80 % dieser Familie führen, aber den neuen Schlüssel nicht.
   - Programmstelle → Vorschlag zurück an die KI, ohne Testlauf. Die Stellen kommen in den Kontext und gelten als erlaubte Dateien. Der Ablauf ist derselbe wie bei Folgeänderungen (Kategorie `eintrag_fehlt`, Ursache „fachlich“).
   - Stelle in einem bestehenden Test → Hinweis, kein Abbruch. Ob eine festgeschriebene Liste erweitert werden darf, entscheidet ein Mensch (Regel: Tests nie abschwächen).
5. Teilfamilien (z. B. Symptom → Ursachen, nur zwei von sieben Befundarten) sind keine Pflicht. Verbreitete Wörter wie „intern“ oder „entwurf“ bilden keine Familie.

Bewusst **nicht** umgesetzt: die Suche nach Vorlagen aus der Beschreibung im Freitext. Ein Versuch ergab unzuverlässige Ausgangstabellen. Beispiel: Bei „Befundart … Management-Kreislauf“ lagen die falschen Tabellen vorn. Ein Werkzeug, das die KI auf falsche Stellen lenkt, schadet mehr als es nützt.

### Nachweise (deterministisch, ohne KI)

**Nachstellung der eigenen Fehler** (Stand vor der jeweiligen Änderung aus der Git-Geschichte):
- **2.67, Kategorie „kat.pakete“ nur in `GRANTABLE` eingetragen** → gemeldet:
  - `js/actions.js` POLICY;
  - `js/faehig.js` FAEHIG;
  - `tests/autonomy.spec.mjs`, `tests/kategorie-2440.spec.mjs`, `tests/richtlinie.spec.mjs`.

  Das sind alle 5 echten Stellen, auch die damals übersehene Testliste.
- **2.68, Befundart „Planungslücke“ nur in `ZF_EBENE` eingetragen** → gemeldet: `ZF_ZIEL`, `ZF_PLAN`. Das sind die beiden Tabellen, die alle Befundarten führen.
  - `OPTIONEN` und `ZF_LOESUNG` führen nur einen Teil und werden richtigerweise nicht verlangt.
  - Die Auftragsart der App (`AUF_APP_ARTEN`) heißt anders als die Befundart. Diese Verbindung erkennt das Werkzeug nicht (Grenze).

**Auslassprobe über den ganzen Code** (`node scripts/ki-vorlage.mjs`):
- Jeder unterscheidbare Schlüssel jeder Tabelle gilt einmal als „neu“: 1028 Proben.
- **Genauigkeit 93,6 %:** Gemeldete Stellen enthalten den Schlüssel tatsächlich.
- **Vollständigkeit 46,9 %:** Viele Stellen führen nur einen Teil der Familie. Das ist gewollt, weil nur vollständige Geschwisterlisten verlangt werden. Fehlmeldungen sind teurer als fehlende Meldungen, denn sie lenken die KI.

**Tests:** `tests/ki-vorlage-269.spec.mjs`, 6 Node-Tests.
- Abgedeckt sind Schlüssellesung, Familie, Gegenfälle, der echte Stand und die Einhängung im Korrekturablauf.
- Gegenprobe: Wird die 80-%-Regel außer Kraft gesetzt, schlagen 4 der 6 Tests fehl.
- Alle 229 Tests der KI-Werkzeuge bleiben grün.

**Grenze:**
- Nachgewiesen ist die Wirkung am eigenen Code, nicht an einem Versuch der eigenen KI.
- Ob die KI mit dem Hinweis eine größere Funktion vollständig umsetzt, zeigt erst ein echter Verbesserungsauftrag nach der Blindrunde. Er kostet Kontingent, also nicht vor dem 04.01.
- Weitere Werkzeuge für neue Funktionen ohne einen solchen Versuch wären Vorrat ohne Beleg. Darauf verzichte ich ausdrücklich.

## 4. Eigenständige technische Weiterentwicklung (§5)

| Schritt | vorhandener Baustein | Stand |
|---|---|---|
| 1 Problem oder Potenzial erkennen | Störungen, Fehlerkette 1–9, Verbesserungspotenzial | veröffentlicht (2.61) bzw. vorbereitet |
| 2 Nutzen beurteilen | Priorität und Häufung je Befund | vorbereitet |
| 3 Ursachen untersuchen | KI-Diagnose, zweistufige Analyse, Diagnosebuch | in Übungen wirksam |
| 4 Lösung entwickeln | Korrekturvorschlag mit Zerlegung | in Übungen wechselhaft |
| 5 Umsetzung vorbereiten | Kontextwahl, Folgeänderungen, **fehlende Einträge (2.69)** | getestet |
| 6 Codeänderung erstellen | `ki-reparatur.mjs` | Übungen |
| 7 Unabhängige Tests | geschützter Workflow `ki-korrektur`, Gegentest | veröffentlicht |
| 8 Ergebnis bewerten | Testprüfung, Ursachen je Fehlversuch | vorbereitet |
| 9 Prüfbarer Änderungsvorschlag | Pull Request ohne Zusammenführung | veröffentlicht |
| 10 Lernen | Erfahrung (ohne Lösungen), Verbesserungsaufträge bei Häufung | vorbereitet |

**Lücke ohne neue Modellversuche nicht schließbar:**
- Für Schritt 10 fehlen erfolgreiche Lösungen aus dem echten Betrieb, aus denen gelernt werden könnte.
- Übungslösungen dürfen der KI nicht gegeben werden.

Eine künstliche Entwicklungsaufgabe nur zum Messen lege ich nicht an.

## 5. Fachliche Qualität der Arbeitsergebnisse (§6)

Bis 2.68 prüfte `apQualitaet` nur, ob ein Ergebnis neue, konkrete Angaben enthält. Neu ist **`apFachpruefung`** (`js/arbeit.js`, feste Regeln, kein KI-Aufruf).

| Punkt | Prüfung | Stand |
|---|---|---|
| Unternehmensangaben | Meetup-Datum im Ergebnis gegen die Meetup-Karte | ok / **Widerspruch** / unbekannt |
| Widerspruchsfreiheit | mehrere künftige Meetup-Daten im selben Ergebnis | **Widerspruch** |
| Aktualität | Schritt mit vergangenem Termin, nicht als überfällig oder erledigt gekennzeichnet | **veraltet** |
| Bestätigte Ziele | Bezug zu einem Ziel im Markenprofil | ok / fehlt / unbekannt (keine Ziele) |
| Belege | Angabe mit Herkunft (Kennzahl, Verwaltung, Recherche, Gedächtnis, Meetup-Karte) | ok / fehlt |
| Annahmen | Schätzwörter („voraussichtlich“, „rund“, „dürfte“) ohne „Annahme“ oder „nicht geprüft“ | ok / unmarkiert |
| Umsetzbarkeit | künftiger Termin oder nächster Schritt | ok / fehlt |
| Erfolgskennzahl | Prüfkriterium oder messbare Größe | ok / fehlt |

Wirkung:
- Ein Widerspruch oder ein veralteter Schritt macht aus „eigenständiges Arbeitsergebnis“ ein Gerüst, mit dem Grund unter „fehlt“.
- Das Paket wird dann nicht als erstellt gezählt und verbraucht die Wochengrenze nicht.
- Schwächere Punkte (fehlender Beleg, ungekennzeichnete Annahme …) bleiben am gespeicherten Paket sichtbar, auch im Bericht des Laufs („Fachprüfung: …“).

Grenzen:
- „Unbekannt“ gilt nie als erfüllt.
- Die Freigabegrenzen der Pakete sind unverändert.

Prüfung am echten Meetup-Ergebnis (`erMeetup`):
- Eine Zeile mit Platzhalter und vergangenem Termin („Ort: [Ort fehlt] (Termin 27.12.)“) gilt nicht als veraltet. Sie ist schon als Lücke gezählt, und derselbe Termin steht im Zeitplan als „überfällig – heute nachholen“.
- Ohne diese Unterscheidung wäre das beste vorhandene Ergebnis fälschlich abgewertet worden.

Tests:
- `tests/fachpruefung-269.spec.mjs`, 4 Tests in Desktop, iPhone und iPad.
- Gegenprobe: Ohne die Abwertung schlägt der Widerspruchstest fehl.
- `tests/pakete-qualitaet-268.spec.mjs` prüft jetzt an einem festen Tag. Seine Termine liegen im Januar 2027; ohne festen Tag wäre der Test ab dem 3.1. rot geworden.

## 6. Claude-Pflichten ersetzen (§7)

Ganze Abläufe, nach Wirkung geordnet. V1/V2 bleiben beobachtet, V3 unverändert, V4 erst nach der Recherche-Probe. Keine Claude-Aufgabe wird abgeschaltet.

| Ablauf | Einordnung | Was fehlt | Funktionsprüfung |
|---|---|---|---|
| Störungsprüfung | vollständig ersetzbar | 14 Tage lückenlos belegt, dann deine Zustimmung | Selbstdiagnose-Läufe zählen |
| Überwachung Webseite und Kunden-App, Fristen | vollständig ersetzbar | – | läuft |
| Wochenanalyse, Aufgabenvorschläge, Planung bei geschlossener App | technisch vorbereitet, nicht im Betrieb nachgewiesen | Veröffentlichung 2.62–2.69, Agent 1.23.0, `kat.pakete` | 2 Wochen: Pakete ab Stufe „Arbeitsergebnis“, Fachprüfung ohne Widerspruch, Wirkung am Prüftermin |
| Recherche (öffentliche Quellen) | technisch vorbereitet, nicht nachgewiesen | Agent 1.23.0 bereitstellen, Recherche-Probe | Probe mit den vier Quellen |
| Instagram-Wochenanalyse | technisch vorbereitet, nicht nachgewiesen | Veröffentlichung, Vergleich mit der Claude-Aufgabe | 8-Wochen-Vergleich (2.60) |
| Fehler in Prüfläufen erkennen und einordnen | teilweise ersetzbar | Betrieb mit echten Fehlern | nächster echter Fehler in Actions |
| Kleine Codefehler beheben | teilweise ersetzbar | ein echter Fall | KI-Korrektur am nächsten echten Fehler (≤ 3 Läufe/Tag) |
| Codefehler über mehrere Dateien | momentan nicht zuverlässig ersetzbar | erprobte Mehrdateien-Lösung (Folgeänderungen und fehlende Einträge sind getestet, nicht erprobt) | Übung nach der Blindrunde |
| Neue Funktionen, Entwicklungsplanung | momentan nicht zuverlässig ersetzbar | gelungener Versuch der eigenen KI | ein Verbesserungsauftrag nach der Blindrunde |
| Technische Wartung (Abhängigkeiten) | teilweise ersetzbar | Abhängigkeitspflege | – |
| Veröffentlichen | bewusst beim Gründer | – | – |

## 7. Arbeit bei geschlossener App (§8)

Mit den bereits freigegebenen Kategorien der Zusammenfassung arbeitet der Agent ab 1.23.0:
- Fristen und Wiedervorlagen;
- Risiken;
- Vorbericht;
- Marketing-Lücke;
- Meetup-Vorlauf;
- Planungslücke.

Weitere Aufgaben, die ohne neue Daten möglich wären, habe ich geprüft. Sie bräuchten Inhalte, die die Zusammenfassung bewusst nicht enthält. Die übertragenen Daten bleiben daher unverändert, und die Verschlüsselung bleibt unberührt.

**Vorschlag (nicht umgesetzt, nur zur Entscheidung):**
- **Welche Information:** je offenem Arbeitspaket nur Kennung, Kategorie, Fälligkeitstag und Prüfstufe (z. B. „ergebnis“, „geruest“). Kein Titel, kein Text, keine Personen.
- **Warum:** Der Agent sähe, welche Pakete bei geschlossener App ohne Ergebnis veralten. Er könnte dann rechtzeitig einen App-Auftrag stellen, statt erst beim nächsten Öffnen zu zählen.
- **Zusätzliche Selbstständigkeit:** Erinnerung und Vorbereitung ohne geöffnete App; ausführen kann der Agent die Pakete weiterhin nicht.
- **Datenschutzrisiken:** gering, aber neu. Häufigkeit und Art der Arbeit werden auf dem Server sichtbar (Metadaten im Klartext neben der verschlüsselten Datenablage).
- **Sparsamere Alternative:** nur eine Zahl je Prüfstufe (z. B. „3 Gerüste, davon 1 überfällig“) statt einzelner Kennungen. Das genügt für eine Erinnerung.

Umgesetzt wird nichts davon ohne deine ausdrückliche Zustimmung.

## 8. Geschwindigkeit und Ressourcen (§9)

- Kein zusätzlicher Modellaufruf; alle Neuerungen sind feste Regeln.
- Keine neue Übersicht, kein neues Kontrollsystem. Die Bewertung wurde nur fortgeschrieben.
- Die Wartezeit auf die Blindrunde wurde für die Entwicklung genutzt. Nach dem 04.01. haben Veröffentlichung und Funktionsprüfung Vorrang (Abschnitt 1).

## 9. Prüfungen dieses Standes

- `npm run check:syntax` und `npm run check:sensitive` (862 Dateien): sauber.
- Neue Tests:
  - `tests/ki-vorlage-269.spec.mjs` (Node);
  - `tests/fachpruefung-269.spec.mjs` (Desktop, iPhone, iPad; WebKit in GitHub Actions).
- Vollständiger Lauf `npm run test:local`: 2645 bestanden, 0 fehlgeschlagen, 236 übersprungen.

Bestandene automatische Tests sind keine Garantie für echte Geräte. Die Fachprüfung arbeitet mit Wortregeln. Ungewöhnliche Formulierungen können durchrutschen oder fälschlich angemerkt werden; „unbekannt“ wird nie als erfüllt gezählt.
