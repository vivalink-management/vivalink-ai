# Autonomiemessung, Freigaben und Testeffizienz (ab 2.42.0 / Agent 1.7.0)

## 1. Objektive Autonomiekennzahlen
Der Agent zählt jeden Tag (`auftrag:metrik:<Tag>`, 60 Tage aufbewahrt). Die Übersicht zeigt 7 und 30 Tage (App: Hintergrund-Agent › Aufträge › Selbstständigkeit).

| Kennzahl | Bedeutung |
|---|---|
| selbst erkannt | Aufträge, die der Agent ohne Anstoß angelegt hat |
| selbst erledigt (ohne Routine) | erfolgreich abgeschlossene Aufträge des Agenten, ohne Lagebild, Erfolgsprüfung und Eingangsordnung |
| Routine | Lagebild, Erfolgsprüfung, Eingang ordnen; gewichtet nur ¼ |
| an Claude verteilt / erfolgreich | Unteraufträge an Claude; erfolgreich erst nach strenger Prüfung |
| App erfolgreich | App-Unteraufträge mit Rückmeldung |
| bei geschlossener App | Agent-Schritte, während die App seit über 60 Min. nicht abgerufen hat |
| Doppelungen vermieden | zusammengeführte Vorgänge und Bezüge auf vorhandene Vorgänge |
| deine Eingriffe | Entscheidungen und Abbrüche durch dich |
| fehlgeschlagen / abgebrochen | Aufträge ohne Erfolg |
| Stufen | Analyse (lesen) · Vorbereitung · Ausführung (erfolgreich) · belegte Wirkung (Wirkungsprüfung bestanden) |

- **Testaufträge** (Integrationstest) werden unter `test_…` getrennt gezählt und nie mit echter Arbeit vermischt.
- **Geschäftserfolg** steht getrennt und kommt nur aus bestätigten Zahlen der freigegebenen Zusammenfassung, etwa echte Registrierungen. Ohne Zusammenfassung lautet er „unbekannt“.
- **Technische Autonomie ist kein Geschäftserfolg.**

## 2. Warum so oft deine Freigabe nötig ist (Analyse §12)

Gründe, warum Vorgänge bei dir landen, nach Art:

| Art | Beispiel | Wer entscheidet | Bewertung |
|---|---|---|---|
| geringes Risiko, intern | Hinweis des Agenten „zur Kenntnis“ | Agent darf eigene Hinweise schließen, sobald die Ursache behoben ist (seit 1.6.1); doppelte Hinweise werden zusammengeführt (seit 1.7.0) | bereits genutzt |
| umkehrbar, intern | Claude-Ergebnis als Einschätzung in das Gedächtnis übernehmen | heute du (Tipp „zur Kenntnis“) | Kandidat für eine Kategorie-Freigabe (s. u.) |
| geschäftliche Entscheidung | Markteinführung, Meetup-Ort, Ziel festlegen | **nur du** | bleibt so |
| externe Handlung | E-Mail-Antwort, Instagram-Beitrag | **nur du** | bleibt so |
| unumkehrbar / finanziell | Zahlungen, Verträge, Erstattungen | **nur du** | bleibt so |

**Ab 2.44.0: Kategorie-Freigaben in der App (Mehr › Autonomie › Kategorie-Freigaben) – alle AUS, bis du sie einzeln
einschaltest.** Jede Kategorie deckt genau benannte vorbereitete interne Lösungen ab, ist befristet (7 Tage, 30 Tage oder
3 Monate), begrenzt (höchstens 20 je Woche), jederzeit widerrufbar und schließt keine andere ein. Der Management-Lauf
übernimmt nur Lösungen einer eingeschalteten Kategorie – mit Rückgängig-Punkt, Aktionsprotokoll (mit Kennung der
Freigabe) und Ergebnisprüfung; bei Not-Aus nichts.

| Kategorie | Hinweise | Darf | Ausgeschlossen |
|---|---|---|---|
| Fristen und Prioritäten ordnen (`kat.fristen`) | `t-od`, `t-hn`, `t-focus`, `t-wk` | neue Fristen, Prioritäten bei mehr als 3 hohen | löschen, erledigen, neu anlegen, Außenwirkung |
| Gedächtnis und Markenprofil aus bestätigten Einträgen ergänzen (`kat.wissen`) | `g-leer`, `kx-region` | leere Einträge aus bestätigten Einträgen füllen (Status „Einschätzung“), Region im Markenprofil | Bestätigung in deinem Namen, Zielvorschläge der App |
| Veraltete Gedächtnis-Dubletten ersetzen (`kat.widerspruch`) | `g-wid` | bei gleicher Überschrift gilt der neuere Eintrag | Löschen; Widersprüche bei verschiedenen Überschriften |
| Unveröffentlichte Instagram-Entwürfe aufräumen (`kat.entwuerfe`) | `ig-alt`, `kx-rb` | archivieren (Inhalt bleibt), markieren, zeitlose auf freie Termine | Freigeben, Veröffentlichen, Senden |

Nie freigebbar: Veröffentlichen, E-Mails, Direktnachrichten, Zahlungen, Erstattungen, Verträge, Strategie, Kunden-App,
Kundendatenbank, Webseite, Rork. Ältere Versionen der App erkennen diese Freigaben nicht und führen sie nie aus.

**Weitere vorbereitete Kategorien (Agent-Seite) – NICHT umgesetzt.** Nur nach deiner ausdrücklichen Zustimmung:

1. **Kenntnisnahme-Hinweise nach 7 Tagen archivieren.** Betrifft nur eigene Hinweise des Agenten ohne Aktion, nicht Entscheidungen oder E-Mails.
   - Nutzen: weniger offene Vorgänge.
   - Risiko: Ein übersehener Hinweis verschwindet aus der Liste, bleibt aber im Protokoll.
   - Umkehrbar.
2. **Claude-Ergebnisse automatisch als Einschätzung ins Gedächtnis übernehmen.** Status „Einschätzung“, nie „bestätigt“.
   - Nutzen: Recherchen fließen ohne Tipp in Empfehlungen ein.
   - Risiko: Ungeprüfte externe Inhalte wirken auf Vorschläge (gekennzeichnet).
   - Umkehrbar.
3. **Gleiche Entscheidungsvorlagen zusammenführen.** Heute werden nur eigene Hinweise zusammengeführt.
   - Nutzen: keine doppelten Entscheidungen.
   - Risiko: gering, weil dieselbe Ursache vorliegt.
   - Umkehrbar.

Nicht vorgeschlagen werden Kategorie-Freigaben für externe Handlungen, Veröffentlichungen, Zahlungen oder Verträge.

## 3. Testeffizienz (§16)
- 18 reine Server-Testdateien (Agent, Zusammenfassung, Token-Prüfung, Überwachung) öffnen keinen Browser. Sie liefen bisher in jedem Browser-Projekt: lokal 3×, in GitHub Actions 5×.
  - Ab 2.42.0 laufen sie einmal im Projekt `node` (`playwright.config.mjs`, Liste `NUR_NODE`).
  - Kein Test entfällt, keiner wird abgeschwächt.
  - Live- und Bereitstellungstests bleiben, wie ihre Abläufe sie aufrufen, in `chromium-desktop`.
- Gezielt während der Entwicklung: `npm run test:node` (≈ 15 s) bzw. einzelne Dateien.
- Vor jeder Veröffentlichung läuft weiterhin die vollständige Suite: lokal `npm run test:local`, in CI zusätzlich WebKit und der echte Worker.

## 4. Fähigkeiten (17/7/12/5/13) und Richtlinie (13/9/34/13) – warum die Zahlen verschieden sind (2.45, §7)

Die beiden Übersichten zählen verschiedene Dinge. Beide wurden am 15.12.2026 im Code nachgezählt.

| Übersicht | zählt | Einteilung | Summe |
|---|---|---|---|
| Fähigkeiten (Mehr › Autonomie › Fähigkeiten) | sichtbare Fähigkeiten, wie du sie verstehst (z. B. „Fristen ordnen“, „Instagram-Entwürfe aufräumen“) | selbstständig 17 · mit Rückgängig 7 · nur nach Freigabe 12 · technisch nicht möglich 5 · bewusst ausgeschlossen 13 | 54 |
| Richtlinie (`POLICY`) | einzelne technische Aktionen, die der Code prüft (z. B. `task.write`, `fin.entwurf`, `kat.fristen`) | Stufe 0: 13 · Stufe 1: 9 · Stufe 2 (du oder aktive Kategorie-Freigabe): 34 · verboten: 13 | 69 |

Warum die Zahlen abweichen:
- **Mehrere Fähigkeiten nutzen dieselbe Aktion.** 37 verschiedene Richtlinien-Einträge werden von Fähigkeiten benutzt.
- **15 Fähigkeiten brauchen keinen Richtlinien-Eintrag**, weil sie nur lesen oder analysieren. Sie sind ausdrücklich
  eingeordnet, technisch Unmögliches als „technisch“.
- **32 Richtlinien-Einträge haben keine eigene Fähigkeit.** Das sind Einstellungen und Technik, z. B. Sync-Kopplung
  oder Agent-Not-Aus.
- **Stufe 2 umfasst zwei Fälle.** Ein Teil davon ist laut Fähigkeitenliste „selbstständig“, aber nur über eine aktive
  Kategorie-Freigabe. Der Katalog kann Stufen nur strenger machen, nie lockerer.
- „Bewusst ausgeschlossen“ (13) und „verboten“ (13) stimmen überein. Beispiele: veröffentlichen, E-Mails senden,
  Zahlungen, Verträge, Strategie.

Wo eine Fähigkeit ausgeführt wird:

| App | Agent | Claude-Aufgabe | keiner (nur Analyse oder ausgeschlossen) | du |
|---|---|---|---|---|
| 25 | 8 | 3 | 6 | 12 |

Ausgelöst wird sie vom Management-Lauf, vom Zyklus, vom Agenten oder von dir. Ab 2.45 wird das Ergebnis jedes Laufs
geprüft und als Art angezeigt. Neue Rechte entstehen durch diese Erklärung nicht.

## 5. „Dir abgenommen“ und Kennzahlenarten (2.45, §21/§22)

Die Agent-Ansicht trennt folgende Arten:
- Routine
- Prüfung ohne Änderung
- selbst erkannte und ausgeführte Geschäftsarbeit
- interne Änderung
- Entwurf
- Recherche
- Entscheidungsvorbereitung
- an Claude verteilt
- Test
- fehlgeschlagen
- übersprungen
- überholt
- belegte Wirkung

Für die beobachteten Werte (19 angelegt, 16 erfolgreich, 1 Routine, 1 selbst erledigt, 1 Claude, 9 Tests, 0 Wirkung)
heißt das: Die meisten Erfolge sind Tests und Routine, und die eigentliche Geschäftsarbeit ist klein. **0 Kunden heißt
nicht 0 Selbstständigkeit**, aber Tests sind auch kein Geschäftserfolg.

„Dir abgenommen (7 Tage)“ ist eine Schätzung: Anzahl × typische Minuten je Vorgang, beide sichtbar. Routine, Tests und
Synchronisierung zählen nicht als Zeitersparnis.

## 6. Zehn getrennte Kennzahlen und Abhängigkeit von Claude Code (2.46, §32–§34)

Angezeigt unter „Mehr › Hintergrund-Agent › Aufträge“ (`#kz10`), berechnet in `js/uebersicht.js` (`kennzahlen10`).

| Kategorie | Quelle |
| --- | --- |
| Technische Routine | lokales Protokoll (Sicherung, Abgleich, Abrufe, Lauf) + Agent-Routine |
| Technische Tests | Agent (Testaufträge); ohne Agent-Daten „unbekannt“ |
| Behobene Fehler | Fehlerkreislauf, nur nach Funktionsprüfung |
| Interne Organisation | Belege, Einordnung, **Fristen neu ordnen** (ab 2.46 nicht mehr als Geschäftsarbeit gezählt) |
| Selbst ausgeführte Geschäftsarbeit | Kategorie-Aktionen außer Fristen (z. B. Entwürfe aufräumen, Wissen ergänzen) |
| Vorbereitet | Entwürfe und Entscheidungsvorlagen |
| An Claude delegiert / durch Claude abgeschlossen | Agent |
| Nachweislich wirksam | Agent (belegte Wirkung) |
| Persönliche Eingriffe | Aktionen des Gründers auf diesem Gerät + Agent |

Jede Handlung zählt in genau einer Kategorie. Lokale und Agent-Zahlen überschneiden sich nicht. Die App zählt ihre
Aktionen, der Agent seine Aufträge.

**Zwei Zählfehler behoben (2.46):**

- Kategorie-Aktionen ohne Änderung (`n = 0`) wurden als `ok:false` protokolliert und in „Dir abgenommen“ als
  „fehlgeschlagen“ gezählt.
- Das Neuordnen von Fristen galt als „Geschäftsarbeit“. Verschieben ist aber kein Erledigen (§13).

**„Dir abgenommen“ (2,8 Std.):** bleibt eine Schätzung (Anzahl × typische Minuten). Durch die Korrektur sinken die
Geschäftsarbeit-Minuten (4 → 3 Min. je neu geordneter Frist). Die Anzeige sagt ausdrücklich „geschätzt“.

**Abhängigkeit von Claude Code (§34):**

- Gezählt wird, wie viele Fehler ohne Claude behoben wurden und wie viele über die geplante Claude-Aufgabe.
- Wie oft der Gründer Claude Code selbst öffnen musste, sieht die App nicht. Das ist ausdrücklich als „nicht messbar“
  ausgewiesen.

## 7. 7-Tage-Messung im Echtbetrieb (ab 2.48.0 / Agent 1.13.0)

- Beginnt mit dem ersten Lauf von Agent 1.13.0 (`messung:start`). Zählt je Tag getrennt nach **echt**, **Routine** und **Simulation** (Testaufträge, Prüfaufrufe).
- Nur „echt“ erscheint oben in der App (Hintergrund-Agent › Aufträge › „Messung Echtbetrieb“). Routine und Simulation stehen getrennt darunter und werden nirgends mitgezählt.
- „Störungen selbst behoben“ zählt nur Reparaturen mit belegter Wirkung. Vorbereitete Codekorrekturen gelten erst nach Übernahme durch den Gründer als behoben.
- Erfasst werden auch KI-Verbrauch (Neuronen) und Actions-Minuten, damit die Kostenfreiheit belegt bleibt.

## 8. Vorlage Abschlussauswertung (vorbereitet in 2.56; auszufüllen erst nach 23.12.2026 23:31 UTC)

Messzeitraum fest: **16.12.2026 23:31 UTC bis 23.12.2026 23:31 UTC** (in Deutschland 24.12. 00:31). Der Beginn (`messung:start`) wird nie zurückgesetzt. Vor Ablauf wird **keine** Auswertung veröffentlicht.

Regeln:

- Quelle der Werte: nur die Sicht **echt** der Agent-Messung (`server/agent-messung.mjs`) und belegte Ereignisse (Läufe, PRs, Protokoll). Routine und Simulation erscheinen getrennt und werden nicht addiert.
- **Fehlende Daten = „unbekannt“**, nie 0.
- Jede Zeile trägt eine Belegart: **gemessen** (Zähler), **gezählt aus Protokoll**, **geschätzt (Formel nennen)** oder **unbekannt**.
- Keine Unternehmenskennzahlen in dieses öffentliche Repository. Geschäftliche Werte stehen nur in der App (verschlüsselt). Hier nur Anzahl und Art.

| Nr. | Kategorie | Quelle (tatsächlich vorhandene Zähler) | Wert | Belegart |
|---|---|---|---|---|
| 1 | erkannte Probleme | kein eigener Zähler; aus Agent-Ereignissen (Störungen, Fristenwächter, Marketing-Lücke) zählen | | gezählt aus Protokoll |
| 2 | vorgeschlagene Maßnahmen | kein eigener Zähler; Vorbericht und Verbesserungspotenziale | | gezählt aus Protokoll |
| 3 | vorbereitete Ergebnisse (Entwürfe, Gerüste, Korrekturentwürfe) | Ereignisse; Zähler `korrekturBereit` | | |
| 4 | abgeschlossene Unternehmensarbeiten | `selbstErledigt` (nur Hauptaufträge), `wirkungBelegt` | | gemessen |
| 5 | technische Routinen | `routineErledigt`, `korrekturProbe`, `serverReparatur`, `serverReparaturWirksam` (getrennt ausweisen) | | gemessen |
| 6 | Tests (CI-Läufe, KI-Abnahmen) | GitHub-Läufe im Zeitraum; `korrekturFehl` | | gezählt |
| 7 | menschliche Eingriffe | `eingriff`; Einstellungen außerhalb der App: **nicht messbar** | | |
| 8 | KI-Worker-Nutzung | `kiOk`, `kiFehl`, `kiNeurons`, `actionsSek` | | gemessen |
| 9 | Claude-Rückgriffe | `claudeRueckgriff` (mit `claudeGrund_*`), `claudeNichtAngenommen`; Claude-Code-Sitzungen des Gründers: **nicht messbar** | | |
| 10 | geschätzte Zeitersparnis | Anzahl × typische Minuten (Tabelle §6) | | geschätzt |
| 11 | gemessene Zeitersparnis | kein Messverfahren vorhanden | unbekannt | unbekannt |
| 12 | nachgewiesene geschäftliche Wirkung | nur mit Vorher/Nachher-Kennzahl in der App | | |

Abschlussaussage nach Ablauf: getrennt **entwickelt / getestet / aktiviert / im Betrieb nachgewiesen**; Zeilen ohne Beleg ausdrücklich „nicht nachgewiesen“.
