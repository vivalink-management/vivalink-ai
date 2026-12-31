# Veröffentlichung 2.62–2.70 nach der Blindrunde – Ablauf und Kurzanleitung

Alle Freigaben liegen vor:
- App 2.62–2.70 (#98–#106);
- Agent 1.23.0;
- KI-Worker 1.7.0;
- Recherche mit den vier freigegebenen Quellen.

Sie gelten erst, wenn die Blindrunde 2.61 vollständig beendet ist (Tag 5 am 04.01.2027) und ihre Auswertung vorliegt.

Unverändert gilt:
- Keine Übungs-PRs zusammenführen (#82, #83, #84, #90, #95, #96).
- `KI_KORREKTUR_AUTO` bleibt aus.
- Das Symbol von VL Test bleibt, wie es ist.
- Keine Claude-Aufgabe wird abgeschaltet.

## Kurzanleitung für dich

Du musst nichts tun, bis ich „Blindrunde beendet, Veröffentlichung beginnt“ melde. Danach:

1. **GitHub, zweimal je Bereitstellung (insgesamt 4×):** Bei den Abläufen „Hintergrund-Agent bereitstellen“ und
   „KI-Worker bereitstellen“ erscheint „Review deployments“. Dort **Approve and deploy** wählen.
   - Je Bereitstellung kommt zuerst die Probe (nur Prüfung, nichts wird hochgeladen), dann die Bereitstellung.
   - Ich melde jeweils, wann es so weit ist.
2. **App einmal öffnen**, wenn ich „2.70 veröffentlicht“ melde. Sie lädt die neue Version selbst.
3. **Mehr → „Autonomie und Berechtigungen“ → Karte „Eigene Weiterentwicklung“:** Internetrecherche **ein**.
4. **Optional, gleiche Seite → „Kategorie-Freigaben“:** „Arbeitspakete ohne Außenwirkung übernehmen“ **ein** (30 Tage,
   jederzeit widerrufbar). Ohne diese Freigabe gibt es keine eigenständigen Arbeitspakete und damit auch keinen Nachweis
   ihres Nutzens.
5. **Nach etwa einer Woche, im Studio:** 2–3 Instagram-Entwürfe bewerten (gut / brauchbar / unbrauchbar).

Mehr ist nicht nötig: keine Sicherungen, keine Bildschirmfotos, keine weiteren Einstellungen.

## Was ich in welcher Reihenfolge erledige

| Schritt | Inhalt | Prüfung danach | Bei Abweichung |
|---|---|---|---|
| 1 | Blindrunde auswerten (7 Fehlerarten, siehe unten) | Bericht | – |
| 2 | #98 → #106 nacheinander zusammenführen | je Schritt: Pflichtprüfungen auf dem zusammengeführten Stand, Seite (Version, Service Worker) | anhalten, Ursache beheben, erst dann weiter |
| 3 | VL Test auf 2.70 (`node scripts/build-test.mjs`), Symbol unverändert | Version und Symbol der Testversion | Testversion zurücksetzen |
| 4 | Agent 1.23.0: Probe, dann Bereitstellung (eine Bereitstellung statt 1.22 und 1.23) | Gesundheit, Version, Planungslücke, nur freigegebene Daten, Verträglichkeit mit der App (`docs/AUFTRAG-269.md` Abschnitt 1) | automatische Rückkehr auf 1.21.0 |
| 5 | KI-Worker 1.7.0: Probe, dann Bereitstellung | Antworten nicht leer oder abgeschnitten, niedriger Denkaufwand angenommen, freie Kontingente, Zugriffsschutz, Not-Aus | Rückkehr auf die Vorversion |
| 6 | Recherche-Probe (`recherche-probe.yml`) | nur Wikidata, Eurostat, EZB, OpenStreetMap; nur öffentliche Suchbegriffe; Ergebnis mit Quelle | Recherche bleibt aus |
| 7 | Modellvergleich Stufe 1 (3 Aufrufe), ggf. Stufe 2 oder 3 | `scripts/ki-vergleich.mjs` entscheidet, ob eine weitere Stufe nötig ist | – |
| 8 | Folgetag: Versuch „neue Funktion“ (`docs/VERSUCH-NEUE-FUNKTION.md`, ≤ 3 Aufrufe) | verborgene Abnahme; Ergebnis nie zusammenführen ohne deine Freigabe | – |
| 9 | 2 Wochen Betrieb beobachten: Arbeitspakete, Planungslücken, Instagram-Entwürfe, Störungsprüfung V1/V2 | `docs/AUFTRAG-270.md` Abschnitte 5 und 6 | – |

- Schritte 2–6 brauchen keine Modellaufrufe der Programmierung.
- Die Schritte 7 und 8 liegen auf zwei Tagen, damit das Tageskontingent (6 Aufrufe) nicht überschritten wird.

## Auswertung der Blindrunde

Jeder Lauf wird einer der folgenden Arten zugeordnet. Mehrfachnennung ist möglich, die Hauptursache steht zuerst.

| Art | Bedeutung |
|---|---|
| Fachlich richtige Lösung | Diagnose und Änderung inhaltlich richtig, unabhängig davon, ob der Ablauf sie angenommen hat |
| Vollständig erfolgreich | alle Prüfungen, verborgene Abnahme und gültiger Entwurfs-PR |
| Modellfehler | leere, abgeschnittene oder inhaltlich falsche Antwort des Modells |
| Werkzeugfehler | eine richtige Antwort wurde vom Werkzeug abgelehnt oder falsch übernommen (z. B. Format) |
| Fehlerhafte Kontextauswahl | die nötige Stelle lag nicht im Kontext und wurde nicht nachgefordert |
| Unzureichende Tests | eigener Test der KI unbrauchbar oder nicht aussagekräftig |
| Ressourcenbedingt | Tageskontingent, Zeitgrenze oder Ausfall des Dienstes |

Die Läufe selbst werden nicht nachträglich angepasst.

## Kostenlose Ressourcen (nach der Runde)

- Ich untersuche anhand der tatsächlichen Verbrauchsdaten aller Läufe, ob die interne Grenze von 6 Aufrufen je Tag
  effizienter genutzt werden kann (Aufrufe je Lauf, Neurons je Aufruf, verlorene Aufrufe).
- Daraus wird höchstens ein **Vorschlag**. Grenzen und Kostenbremsen ändern sich nur mit deiner ausdrücklichen Zustimmung.
