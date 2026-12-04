# Selbstständige Fehlerbehandlung: Erkennung, Analyse, Lösungsvorschlag und ausgeführte Selbstreparatur

Stand 03.12.2026. App 2.27.0 ist veröffentlicht, 2.27.1 in Vorbereitung. Der Agent läuft live in Version 1.0.0.

Grundlage sind Quelltext und Tests, nicht Absichten oder Planungen. Regeln: `docs/RICHTLINIE-AUTONOMIE.md`, Abschnitt 4.

## Die vier Stufen
Die vier Stufen werden streng getrennt:

| Stufe | Bedeutung | Wer handelt |
|---|---|---|
| **1. Erkennung** | Ein Problem wird selbstständig bemerkt (Messung, Prüfung, Fehlerprotokoll). | App oder Agent, automatisch |
| **2. Analyse** | Wahrscheinliche Ursachen, Prüfschritte und Risiko werden bestimmt (Ursachenkatalog `js/ursachen.js`). | App, automatisch; Claude vertieft |
| **3. Lösungsvorschlag** | Eine konkrete Korrektur wird vorgeschlagen, bei Programmfehlern als Zweig mit Tests und Pull Request. | Claude; ausgeführt wird erst nach Ihrer Freigabe |
| **4. Ausgeführte Selbstreparatur** | Die Korrektur wird tatsächlich und ohne Ihre Mitwirkung durchgeführt. | App oder Agent, nur bei den unten aufgeführten risikoarmen, internen Fällen |

## Verbindliche Regeln für Stufe 4
Vorgaben des Gründers vom 03.12.2026, im Programm durchgesetzt und getestet:

1. **Begrenzte Versuche.**
   - Je Reparaturart höchstens 3 automatische Versuche in 24 Stunden (`REPAIR_MAX`).
   - Die Grenze bleibt über App-Neustarts gespeichert. Es gibt keine Endlosschleifen.
   - Nur ein erfolgreicher Durchgang setzt die Zählung zurück.
2. **Wiederholt erfolglos → verständliche Störungsmeldung.**
   - Ist die Grenze erreicht, wird die Reparatur ausgesetzt. Es entsteht die Meldung „Automatische Reparatur mehrfach erfolglos“ in Klartext.
   - Sie wird sofort an Claude gemeldet und unter „Mehr › Autonomie“ angezeigt.
3. **Behoben nur nach bestandener Funktionsprüfung.**
   - Eine Störungsmeldung gilt nur dann als behoben, wenn eine passende Funktionsprüfung bestanden ist (Tabelle unten). Das Alter einer Meldung genügt nie.
   - Ohne passende Prüfung lautet der Status „nicht mehr beobachtet – Behebung noch nicht bestätigt“.
   - Solche Meldungen verschwinden nach 30 Tagen ohne erneutes Auftreten aus der Liste. Das wird protokolliert, ausdrücklich ohne Behebungsvermerk.
4. **Protokoll.**
   - Jede ausgeführte Reparatur und jeder ausgesetzte Versuch steht im Aktionsprotokoll (`repair.technik` bzw. `repair.auto`) und im technischen Protokoll.
   - Bestätigte Behebungen stehen im technischen Protokoll (`incident.behoben`), aus der Liste entfernte unbestätigte Meldungen ebenfalls (`incident.abgelaufen`).
5. **Keine Unternehmensdaten löschen oder überschreiben.**
   - Technische Reparaturen berühren keine Inhalte.
   - Datenreparaturen entfernen nur Verweise oder markieren Einträge, mit Rückgängig-Punkt.
   - Die Synchronisierung schreibt nur mit erwarteter Version; ein abgelöster Durchgang schreibt und führt nichts mehr zusammen.
6. **Unklare Risiken oder externe Konten: anhalten und Ihre Zustimmung einholen.**
   - Keine Selbstreparatur berührt externe Konten, Worker, Datenbanken, Schlüssel oder Veröffentlichungen. Das ist dauerhaft ausgeschlossen (Abschnitt C).

## Datenschutz und Kosten der Störungsmeldungen an Claude (ab 2.27.1)
- **Übertragen werden nur:** Fehlerart, Fehlercode, die gekürzte Meldung ohne Inhalte, Fundstelle, Version, Zeitpunkte und die Analyse aus dem Ursachenkatalog.
- **Vorher entfernt werden:**
  - E-Mail-Adressen, Telefonnummern und Zahlen ab 4 Stellen;
  - zitierte Inhalte;
  - Links;
  - IBAN;
  - Tokens, Schlüssel und lange Kennungen.
- **Keine Kosten:** kein KI-Aufruf; Übertragung nur über das vorhandene kostenlose Aufgaben-Postfach; höchstens 3 Meldungen je Woche.
- Test: `tests/stoerung-datenschutz.spec.mjs`.

## A. Ausgeführte Selbstreparaturen (Stufe 4, live bzw. mit der nächsten Version, getestet)
| Problem | Was ausgeführt wird | Grenze / Schutz | Wo | Test |
|---|---|---|---|---|
| Verwaiste Verweise, ungültige Fristen, exakt doppelte Kennzahl-Einträge, Konflikte zu gelöschten Einträgen | Verweis entfernt, Frist geleert, Duplikat als gelöscht markiert (bleibt erhalten), Konflikt geschlossen | Rückgängig-Punkt vor jeder Reparatur; nur eindeutige Fälle | `autoRepair` (`js/manage.js`) | `autonomy2`, `assist` |
| Beschädigte Einträge beim Laden | Unbrauchbare Einträge aussortiert; bei unbrauchbarem Gesamtstand gilt der letzte intakte Sicherungspunkt | Tägliche Sicherungspunkte (7 Tage), Sicherheitskopie vor Datenformat-Updates | `repairState` (`js/data.js`) | `robust`, `migration` |
| Gleichzeitige Änderungen auf iPhone und iPad | Verlustfrei zusammengeführt; Chat-Konflikte aufgelöst; bei Schreibkollision erneut geholt | Nichts wird gelöscht; andere Konflikte bleiben zur Entscheidung sichtbar | `js/sync.js` | `sync*`, `conflicts` |
| Daten nahe an der Speichergrenze | Komprimierung; ältere Chat-Nachrichten nur noch auf dem Gerät (nie gelöscht) | Meldung ab 75 % | `js/sync.js` | `sync-groesse` |
| Hängende Verbindung der Synchronisierung | Anfrage endet nach 45 s; der nächste Durchgang wiederholt | Gilt als vorübergehender Netzfehler | `js/sync.js` (ab 2.26.0) | `selbstreparatur` |
| Hängengebliebener Synchronisierungs-Durchgang | Nach 8 Min. zurückgesetzt und neu gestartet | **Höchstens 3× in 24 h**, danach Störungsmeldung (ab 2.27.0). Der abgelöste Durchgang holt, führt zusammen und schreibt nichts mehr (ab 2.27.0); eine bereits laufende Schreibanfrage weist der Server über die Versionsprüfung ab | `js/sync.js` | `selbstreparatur` |
| Veraltete eigene Offline-Speicher nach Updates | Entfernt; während eines Updates bleibt einer als Rückfall erhalten | **Höchstens 3× in 24 h** bei Misserfolg, danach Störungsmeldung (ab 2.27.0); Testversion, fremde und neuere Speicher unberührt | `updateSelfCheck` (`js/diag.js`) | `selbstreparatur` |
| KI-Modell außer Betrieb oder überlastet | Ausweichen auf das zweite Modell, sonst auf den lokalen Assistenten | Zeitgrenzen | KI-Worker, App | `ki` |
| Service Worker hängt beim Aktivieren (WebKit) | Aktivierung endet nach höchstens 3 s; Aufräumen wird nachgeholt | – | `sw.js` (ab 2.25.0) | `sw-aktivierung` |
| Agent: abgebrochener Lauf, abgelaufene Vorgänge, doppelte Ausführung, nahe am Kontingent | Sperre läuft ab; Bereinigung; Doppelausführung verhindert; nicht notwendige Arbeit angehalten | Protokoll, Meldung im Eingang | Agent | `agent-core` |
| Agent: Ursache einer Meldung verschwunden | Meldung geschlossen, **nur wenn die erneute Prüfung bestanden ist** (`resolveIdem`) | Protokoll | Agent | `agent-core` |

## B. Erkennung, Analyse und Lösungsvorschlag ohne Selbstreparatur (Stufen 1–3)
| Problem | 1. Erkennung | 2. Analyse | 3. Lösungsvorschlag | Warum keine Selbstreparatur |
|---|---|---|---|---|
| Dauerhafte technische Störung in der App (Speicher, Synchronisierung, Laufzeitfehler) | App (Fehlerprotokoll, nur anhaltende bzw. gehäufte Fehler) | Ursachenkatalog: Ursachen, Prüfung, Risiko, Rückweg | Claude: Zweig mit Tests und Pull Request | Programmänderung braucht Ihre Freigabe |
| Automatische Reparatur mehrfach erfolglos (ab 2.27.0) | App (Grenze erreicht) | Ursachenkatalog | Claude | Wiederholter Misserfolg zeigt eine unbekannte Ursache |
| App nicht erreichbar oder Versionen uneinheitlich | Agent (Gesundheitscheck) | Hinweis mit Befund | Claude | Veröffentlichung braucht Ihre Freigabe |
| Sync- oder KI-Worker nicht erreichbar | Agent | Hinweis | Claude | Worker-Änderungen sind produktiv |
| Agent nicht auf dem Programmstand | Tägliche Selbstdiagnose (GitHub Actions) | Befund | Bereitstellung vorbereitet | Bereitstellung braucht Token und Freigabe |
| Datenkonflikte außerhalb des Chats | App | Anzeige beider Fassungen | vorläufig gilt die neuere | Inhaltliche Entscheidung, nur durch Sie |
| Kennzahlen ungeprüft, veraltet oder widersprüchlich | App | Hinweis | keine strategische Empfehlung daraus | Fachliche Prüfung |
| Stau freigegebener Vorgänge im Agenten | Agent | Ursache je Vorgang (ab Agent 1.2.0): Stufe nachträglich gesenkt, Not-Aus, Tagesgrenze, letzter Fehler | Stufe bzw. Not-Aus prüfen oder ablehnen | Wiederholung läuft ohnehin bis zur Versuchsgrenze; die Ursachen sind Entscheidungen des Gründers |
| Gerätespeicher voll oder durch iOS gelöscht | App (Diagnose) | Hinweis | das andere Gerät synchronisiert zurück | Gerät, nicht Programm |
| Webseite und Kunden-App nicht erreichbar | Agent 1.2.0 (alle 3 Std., nur öffentlicher Abruf; aktiv erst nach Freigabe und Eintrag der Adressen) | Statuscode, Antwortzeit, 2 Fehlschläge in Folge | Hinweis an den Gründer; „behoben“ nur nach erfolgreichem Abruf | Webseite und App liegen bei externen Anbietern |

### Funktionsprüfungen für „behoben“ (ab 2.27.0)
| Störung | Bestätigt durch | Ohne bestandene Prüfung |
|---|---|---|
| Synchronisierung (Fehler, Programmfehler, Größe) | erfolgreiche Synchronisierung nach dem letzten Auftreten | bleibt offen |
| Gerätespeicher, Sicherheitskopie, Rückgängig-Punkt | Schreib- und Lesetest des Gerätespeichers | bleibt offen |
| Anzeige (render) | alle Hauptansichten probeweise fehlerfrei erzeugt (ohne Anzeige, ohne Änderung) | bleibt offen |
| Hintergrund-Agent arbeitet nicht | Agent hat nach dem letzten Auftreten gearbeitet (Lauf jünger als 2 h) | bleibt offen |
| Kennzahlen nicht abrufbar | Abruf danach erfolgreich | bleibt offen |
| Prognose Speichergrenze | neue Prognose ohne absehbare Grenze | bleibt offen |
| Reparatur mehrfach erfolglos | dieselbe Reparatur danach erfolgreich | bleibt offen |
| Gehäufte Laufzeitfehler | **keine eindeutige Funktionsprüfung** | nie automatisch „behoben“; nach 30 Tagen ohne Auftreten aus der Liste (ohne Behebungsvermerk) |

## C. Nie selbstständig
- Veröffentlichung einer App-Version, Worker-Bereitstellungen, Datenbanken, Schlüssel, Tokens, externe Konten.
- Löschen oder Überschreiben von Unternehmensdaten.
- Alles, was die Richtlinie dauerhaft untersagt.

## D. Geplanter Ausbau (risikoarm, intern; jeweils mit Grenze, Funktionsprüfung, Protokoll, Test und Rückweg)
| Nr. | Ausbau | Stufe danach | Voraussetzung |
|---|---|---|---|
| 1 | ✅ Erreichbarkeit von Webseite und Kunden-App (Agent 1.2.0, PR #40) | 1–2 (Erkennung, Analyse); „behoben“ nur nach erfolgreichem Abruf | Bereitstellung und Adressen: Ihre gesonderte Freigabe |
| 2 | ~~Einmalige Wiederholung bei Stau~~ – nach Prüfung (04.12.2026) nicht nötig: freigegebene Vorgänge werden ohnehin in jedem Lauf bis zur Versuchsgrenze (3) wiederholt; ein Stau entsteht nur durch Stufe, Not-Aus oder Tagesgrenze. Stattdessen nennt die Meldung jetzt die Ursache (Agent 1.2.0). | – | – |

Bereits umgesetzt sind: Hänger der Synchronisierung (2.26.0), Selbstprüfung nach Updates (2.26.0) sowie begrenzte Versuche, Störungsmeldung bei Misserfolg und Behebung nur nach Funktionsprüfung (2.27.0).
