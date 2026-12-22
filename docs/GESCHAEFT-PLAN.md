# Geschäftliche Selbstständigkeit – Bestandsaufnahme und priorisierter Entwicklungsplan (Stand 17.12.2026, App 2.49.0)

Auftrag des Gründers vom 17.12.2026: Das eigentliche Ziel ist eine weitgehend eigenständig arbeitende Management AI und
nicht nur ein System, das seinen Programmcode reparieren kann. Dieses Dokument zeigt, welche **fertigen geschäftlichen
Arbeitsergebnisse** die AI schon heute durch Kombination vorhandener Fähigkeiten erstellen kann, wo sie nur Empfehlungen
liefert und was in welcher Reihenfolge fehlt. Grundlage ist der Code, kein Wunschbild.

Feste Grenzen (unverändert):
- Geschäftliche und strategische Entscheidungen trifft nur der Gründer. Die AI bereitet vor, beschließt nie.
- Historische Forms-Anmeldungen bleiben strikt von der neuen Kunden-App getrennt. Sie zählen nie als Interessenten,
  Registrierungen oder Kunden (geprüft in `tests/praxis-daten.spec.mjs` und `tests/agent-auftrag.spec.mjs`).
- Keine Kosten, keine neuen Datenempfänger, kein Versand, keine Veröffentlichung ohne Freigabe.
- Private Unternehmensdaten liegen Ende-zu-Ende-verschlüsselt. Der Hintergrund-Agent kann sie nicht lesen, daher
  entstehen Ergebnisse aus privaten Daten nur bei geöffneter App (oder aus der freigegebenen Kurzfassung).

## 1. Bestandsaufnahme: Was entsteht heute schon als fertiges Ergebnis?

| Bereich | Fertiges Arbeitsergebnis heute | Wo | Ohne Geräte? | Lücke |
|---|---|---|---|---|
| Unternehmensanalyse | Lagebild mit Phase, Engpass, 5 wichtigsten Maßnahmen; Monatsabschluss mit Finanzanalyse | `kontext.js`, `strategie.js`, `monat.js` | nein | kein regelmäßiger, gespeicherter **Bericht** mit Vergleich zur Vorperiode |
| Probleme erkennen | Regelmotor (Fakt/Annahme), Kennzahlen-Wächter, Webseiten-/App-Überwachung, Fristen | `rules.js`, `lage.js`, Agent | teils (Agent) | Probleme werden gemeldet, aber selten mit **fertig ausgearbeiteter Lösung** bis zum Entwurf |
| Recherche | Ortsprofil und Wirtschaftslage aus Wikidata, Eurostat, EZB, OSM (gekennzeichnet, mit Quelle) | `server/recherche.mjs` | ja | nur für 2 Auftragsarten (`meetup_ort`, `startregion_markteinfuehrung`); Bedarf entsteht nur aus App-Aufträgen |
| Marketing | Instagram-Beiträge als fertige Bilder + Text, Qualitätsprüfung; Marketingkonzept per KI-Analyse | `studio.js`, `render.js`, Agent | Konzept ja, Bilder nein | kein **Wochenpaket** (Plan + fertige Entwürfe) |
| Wissen nutzen | Gedächtnis, gemeinsames Wissen mit Frische (`wissenFrisch`), Playbook | `memory.js`, Agent `WISSEN` | Wissen ja | Wissen wird beim Erstellen neuer Ergebnisse noch nicht systematisch **zitiert** |
| Entscheidungen vorbereiten | Entscheidungsvorlage mit Optionen, Amortisation, Lösungsvergleich | `decide.js`, Agent `OPTIONEN` | teils | Vorlagen entstehen meist erst auf Anfrage |
| Vollständige Ergebnisse | Antwort-Entwürfe für E-Mails, Finanz-Entwürfe aus Belegen, Beitragsentwürfe | `maildraft.js`, `monat.js`, `studio.js` | nein | Bündelung zu einem **Arbeitspaket** pro Problem fehlt |
| Erledigtes prüfen | Wirkungsprüfung nach 14 Tagen, Lernregel, Maßnahmenkontrolle | Agent `WIRKUNG_FRIST_MS`, `advice.js` | ja (Agent-Aufträge) | Prüfung ist technisch stark, geschäftlich (z. B. „hat der Beitrag Anmeldungen gebracht?“) schwach |
| Eingriffe senken | Management-Lauf „erledige alles“, Kategorie-Freigaben (Fristen, Wissen, Entwürfe), Dublettenschutz | `lauf.js`, `faehig.js` | nein | Freigaben noch einzeln je Ergebnis statt gebündelt je Woche |

Kurz: Die AI **erkennt** viel und **bereitet einzelne Bausteine** vor. Was fehlt, ist das Zusammenfügen zu einem
**vollständigen, geprüften Arbeitspaket**, das der Gründer mit einem Tipp annimmt oder ablehnt.

## 2. Priorisierter Plan (Nutzen für Ziel 3 je Aufwand; alles kostenlos)

### P1 Wochenbericht als fertiges Arbeitsergebnis (höchster Nutzen, geringer Aufwand)
- Inhalt: Veränderung der Kennzahlen zur Vorwoche (nur echte App-Daten, Forms getrennt), Besucher, Stripe-Summen,
  erledigte und offene Maßnahmen mit Wirkung, neue Probleme, 3 vorbereitete Arbeitspakete, offene Entscheidungen.
- Entsteht beim ersten Öffnen der App pro Woche aus vorhandenen Bausteinen (`kontext`, `uebersicht`, `monat`, `advice`,
  Agent-Wirkungsprüfung) und wird lokal gespeichert (verschlüsselt synchronisiert). Kein KI-Aufruf nötig; optional
  sprachliche Zusammenfassung über den eigenen KI-Worker im Tageslimit.
- Prüfung: Jede Zahl mit Quelle und Stand; fehlende Daten als „fehlt“ statt geschätzt.
- Messbar: Anteil der Wochen mit Bericht ohne Eingriff (7-Tage-Messung).

### P2 Arbeitspaket je erkanntem Problem (vollständige Ergebnisse statt Empfehlungen)
- Für jedes Problem aus `rules`/`strategie` mit Stufe „hoch“: Ursache (Belege) → 2–3 Optionen mit Aufwand/Wirkung →
  fertige Entwürfe (Aufgabenliste mit Fristen, Text- oder Beitragsentwurf, ggf. E-Mail-Entwurf) → Prüfkriterium für die
  Wirkungsprüfung.
- Eine Freigabe übernimmt das ganze Paket (mit Rückgängig-Punkt). Nichts wird versendet oder veröffentlicht.
- Dublettenschutz: dasselbe Problem ohne neue Daten erzeugt kein zweites Paket (vorhandene Prüfsumme).

### P3 Recherchebedarf selbst erkennen
- Der Agent leitet Recherchebedarf aus Lücken ab (z. B. geplanter Meetup-Ort ohne Ortsprofil, Startregion ohne
  Wirtschaftslage, Wissen älter als Frischegrenze) statt nur aus App-Aufträgen.
- Nur bestehende Quellen (Wikidata, Eurostat, EZB, OSM) und bestehende Tageslimits; Ergebnisse gehen ins gemeinsame
  Wissen mit Quelle und Stand. Keine neuen Empfänger.
- Die Startregion wird nie ins Repository geschrieben (nur aus den Daten des Gründers zur Laufzeit).

### P4 Marketing-Wochenpaket
- Aus Wochenbericht + Playbook + Meetup-Terminen: Themenplan für 1 Woche und 2–3 fertige Instagram-Entwürfe
  (Bild + Text + Qualitätsprüfung). Veröffentlichung bleibt ausgeschlossen; Gründer gibt frei oder verwirft.
- Lernen: verworfene Entwürfe senken die Gewichtung des Themas (vorhandene Lernregel).

### P5 Entscheidungsvorlagen automatisch, wenn eine Frist naht
- Läuft eine Frist mit offener Entscheidung in ≤ 7 Tagen ab, entsteht die Vorlage (Optionen, Zahlen, Risiken,
  Empfehlung als „Vorschlag“) ohne Anfrage. Beschluss bleibt beim Gründer.

### P6 Geschäftliche Wirkungsprüfung
- Nach 14 Tagen: Hat die Maßnahme die Kennzahl bewegt, die im Paket als Prüfkriterium stand? Ergebnis ehrlich als
  „gewirkt / nicht gewirkt / nicht messbar“; fließt in Lernstand und nächsten Wochenbericht.

### P7 Eingriffe senken (erst nach P1–P6 und belegter Qualität)
- Wöchentliche Sammelfreigabe für Arbeitspakete einer Kategorie, die über 4 Wochen ohne Ablehnung angenommen wurden.
  Nur als Vorschlag an den Gründer; keine eigenmächtige Erweiterung von Freigaben.

## 3. Messung (ohne Erhöhung von Zielbewertungen allein durch Code)
- Zahl der vollständigen Arbeitspakete je Woche, Annahmequote, Ablehnungsgründe.
- Zahl der Gründer-Eingriffe je Woche (vorhandene 7-Tage-Messung, echt/Routine/Simulation getrennt).
- Anteil der Wirkungsprüfungen mit Ergebnis „gewirkt“.

Zielbewertungen steigen erst, wenn diese Zahlen im Echtbetrieb vorliegen.

## 4. Vorgeschlagene Reihenfolge der nächsten Aufträge
1. 2.50: P1 Wochenbericht + P2 Arbeitspaket (gemeinsames Datenmodell „Paket“, `SCHEMA` 9 mit Migration und Rückbau-Test).
2. 2.51: P3 Recherchebedarf (Agent 1.15) + P4 Marketing-Wochenpaket.
3. 2.52: P5 + P6; danach Auswertung über 4 Wochen, erst dann P7 als Vorschlag.

## 5. Umsetzungsstand 2.50.0 (17.12.2026; entwickelt und getestet, nicht veröffentlicht)

| Punkt | Stand | Wo | Ehrliche Grenze |
| --- | --- | --- | --- |
| P1 Wochenbericht | entwickelt, getestet | `js/arbeit.js` `wbAbschnitte`, vorn im Wochenbericht | „Selbst erledigt“ nur aus dem Aktionsprotokoll des Geräts; ohne echte Daten bleibt vieles „fehlt“ |
| P2 Arbeitspakete | entwickelt, getestet | `arbeitspakete`, `paketUebernehmen`, Karte auf der Startseite | Kein eigenes Datenmodell (aus Befunden abgeleitet, `SCHEMA` bleibt 8); Ursachen nur als Annahme |
| P3 Recherchebedarf | App: entwickelt, getestet; Agent: Nachholen bei Quellenausfall (1.15.0) | `apRecherche`, `wissenVervollstaendigen` | Der Agent leitet noch keinen *neuen* Recherchebedarf aus Lücken ab (nur bekannte Arten) |
| P4 Marketing-Woche | entwickelt, getestet | `marketingWoche` im Paketfenster und Bericht | Neue Entwürfe nur aus bestätigten Meetup-Daten (vorhandene Automatik), keine KI-Texte |
| P5 Vorlagen vor Fristen | entwickelt, getestet | Paket „Entscheidung vorbereiten“ | Optionen trägt der Gründer ein – die AI erfindet keine |
| P6 Wirkung | entwickelt, getestet | `wirkung` | Nur zeitlicher Zusammenhang; Bewertung durch den Gründer |
| P7 Eingriffe senken | nur Messung vorbereitet | übernommene Pakete (30 Tage) | Sammelfreigabe frühestens nach 4 Wochen Echtbetrieb – nur als Vorschlag |

**Bündelung ohne neue Rechte:** „Paket übernehmen“ (`paket.uebernehmen`, Stufe 2) fasst nur Schritte zusammen, die der Gründer
schon einzeln auslösen durfte (`measure.start`, `dec.edit`). Für diese Handlung gibt es keine Kategorie-Freigabe, also läuft
sie nie automatisch. Außenwirkung (Veröffentlichen, Senden, Zahlen) bleibt Stufe 3 bzw. beim Gründer.

**Im Betrieb nachgewiesen:** noch nichts – Nachweis erst nach Veröffentlichung und Nutzung mit echten Daten.

## 6. Prüfung von P1–P7 auf echten Nutzen (2.51.0, entwickelt und getestet, nicht veröffentlicht)

| Teil | Schwäche in 2.50 | Änderung in 2.51 |
|---|---|---|
| P1 Wochenbericht | wiederholte überwiegend Zähler | „Einordnung“: Schwerpunkt, Tempo gegenüber Fälligkeiten (Einschätzung), unwirksame Maßnahmen, Paketreife |
| P2 Pakete | unklar, was fertig ist und wer handelt | Vollständigkeit (bereit/fehlt), Führungskreislauf mit nächster Stufe, „wer handelt“ in 5 Arten |
| P3 Recherche | unverändert zweckgebunden (je Paket) | blockiert/vorbereitet sichtbar |
| P4 Marketing | Schritte statt Entwürfe | unverändert: Entwürfe aus bestätigten Meetup-Daten (autoDrafts); KI-Texte nur im Studio auf Tippen |
| P5 Entscheidungen | Optionen fehlen ehrlich | unverändert (keine erfundenen Optionen) |
| P6 Wirkung | nur Anzahlen | Belege je Maßnahme (vorher → nachher, Bewertung); gelernte Vermeidung unwirksamer Maßnahmen |
| P7 Messung | – | Annahmequote und Vollständigkeit über 4 Wochen messen |

**Einordnung „wer handelt“** (nur Anzeige, keine Berechtigung):
- **selbstständig:** erinnern und vergleichen, laufende Recherche
- **bestehende Kategorie-Freigabe:** `kat.fristen`, `kat.wissen`, `kat.entwuerfe`
- **vorbereitet:** Rechercheauftrag, Vorlage
- **Gründer:** Paket übernehmen, Außenwirkung, Entscheidung
- **technisch blockiert:** kein Rechercheweg

**KI-Einschätzung:** Nur auf Tippen und nur mit KI-Freigabe. Die Daten kommen über die bestehenden Werkzeuge mit Freigabeprüfung.
Schlussfolgerungen sind als „KI-Einschätzung“ gekennzeichnet; die regelbasierten Fakten bleiben die Grundlage.

## 7. Verbleibende Schritte des Gründers: sechs Gruppen, vorher/nachher (2.56, entwickelt und getestet, nicht veröffentlicht)

Jeder verbleibende Schritt gehört genau einer Gruppe an (`js/ergebnisse.js`, `erSchritteNeu`). Gezählt („für dich“) werden nur die ersten vier; „intern“ und „vermeidbar“ werden angezeigt („Entfällt für dich“), aber nicht gezählt.

| Gruppe | Beispiele |
|---|---|
| unvermeidbare persönliche Entscheidung | „Entscheiden“ je Entscheidung; vorhandene, als Entscheidung markierte Aufgabe (dieselbe Entscheidung zählt über alle Pakete einmal) |
| notwendige Freigabe | „Gebündelte Freigabe: Paket übernehmen“ (ersetzt „Paket übernehmen“ **und** „Ergebnis bewerten“); Außenwirkung „Beiträge bzw. Einladung freigeben und selbst veröffentlichen/versenden“ (eigene Entscheidung, nie gebündelt) |
| fehlende persönliche Information | gebündelte Rückfragen (Markenprofil, Meetup-Angaben, Kennzahlen) mit „Warum gefragt“; Ausgangswert, wenn ohne ihn keine Prüfung möglich ist |
| technisch blockierte Arbeit | Rechercheauftrag weitergeben, solange kein Hintergrund-Agent mit Auftragswarteschlange verbunden ist; vorhandene Aufgabe außerhalb der App (z. B. Ort anfragen) |
| bereits selbstständig ausführbare interne Arbeit | Ergebnisprüfung am Prüftermin (Kennzahl gegen Ausgangswert bzw. „Hinweis verschwunden“); Recherche über den bestehenden Agent-Ablauf |
| vermeidbarer manueller Arbeitsschritt | „Ort“ erneut erfragen, obwohl eine vorhandene Aufgabe ihn abdeckt; Ausgangswert erfragen, der schon in der Kennzahl-Rückfrage steht |

Keine neue Berechtigung: `GRANTABLE`/`POLICY` unverändert; „Paket übernehmen“ bleibt Stufe 2 ohne Kategorie-Freigabe. Die Bewertung durch den Gründer bleibt möglich (fließt ins Lernen ein), ist aber kein Pflichtschritt mehr.

**Messung** (`tests/schritte-256.spec.mjs`, dieselben gekennzeichneten TESTSZENARIO-Szenarien wie `tests/szenarien-255.spec.mjs`, Gesamtzahl über alle Pakete, gleiche Schritte einmal; „vorher“ = unveränderte Zählweise 2.55):

| Szenario | vorher (2.55) | nachher (2.56) | Entscheidung | Freigabe | Information | blockiert | intern (entfällt) | vermeidbar (entfällt) |
|---|---|---|---|---|---|---|---|---|
| Null Registrierungen | 13 | 8 | 0 | 6 | 1 | 1 | 5 | 0 |
| Keine Kundenaktivität | 13 | 8 | 0 | 6 | 1 | 1 | 5 | 0 |
| Keine Meetup-Anmeldungen | 12 | 7 | 0 | 6 | 1 | 0 | 5 | 0 |
| Stagnierende Reichweite | 13 | 8 | 0 | 6 | 1 | 1 | 5 | 0 |
| Wirkungsloses Marketing | 13 | 8 | 0 | 6 | 1 | 1 | 5 | 0 |
| Fehlende Informationen | 13 | 8 | 0 | 6 | 1 | 1 | 5 | 0 |
| Widersprüchliche Informationen | 13 | 8 | 0 | 6 | 1 | 1 | 5 | 0 |
| Veraltete Annahmen | 13 | 8 | 0 | 5 | 2 | 1 | 5 | 0 |
| Mehrere gleichzeitige Probleme | 14 | 10 | 1 | 6 | 2 | 1 | 4 | 0 |
| Kurz vor einer Entscheidung | 13 | 8 | 1 | 5 | 1 | 1 | 4 | 0 |
| Bereits abgeschlossene Probleme | 13 | 8 | 0 | 6 | 1 | 1 | 5 | 0 |
| Frühere Forms-Anmeldungen | 13 | 8 | 0 | 6 | 1 | 1 | 5 | 0 |
| **Summe 12 Szenarien** | **156** | **97** (−59, −38 %) | 2 | 70 | 14 | 11 | 58 | 0 |
| Zusatz: Meetup ohne Ort, Ort-Aufgabe vorhanden | 15 | 9 | 0 | 5 | 2 | 2 | 4 | 2 |

Einordnung (ehrlich):
- Der größte Teil der Einsparung ist die gebündelte Freigabe: Die Prüfung am Prüftermin rechnet die App selbst. Das ist **getestet**, aber nicht im Betrieb nachgewiesen – ob der Gründer die freiwillige Bewertung trotzdem vornimmt, zeigt erst die Nutzung.
- „Kurz vor einer Entscheidung“: 2.55 zählte die vorhandene Entscheidungs-Aufgabe in einem anderen Paket zusätzlich zur Entscheidung – jetzt zählt dieselbe Entscheidung einmal. Verschiedene Entscheidungen bleiben getrennt (Test mit zwei Entscheidungen).
- „technisch blockiert“ (Recherche) entfällt nur, wenn ein Hintergrund-Agent mit Auftragswarteschlange verbunden ist (dann „intern“); in den Szenarien ist keiner verbunden.
- Die Zahlen sind Testszenarien mit künstlichen Daten, keine gemessene Arbeitsentlastung im Betrieb.
