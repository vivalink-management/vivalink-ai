# Selbstständige Fehlerbehebung: was die Management AI heute wirklich behebt und was sie nur erkennt

Stand 03.12.2026 (App 2.25.0 veröffentlicht, 2.26.0 in Vorbereitung; Agent live 1.0.0). Grundlage: Quelltext und Tests, nicht Absicht oder Planung.
Regeln: `docs/RICHTLINIE-AUTONOMIE.md` Abschnitt 4. Selbstständig nur risikoarme **interne** Korrekturen, jede mit Test, Risikobewertung, Protokoll und Rückweg.

## A. Behebt selbstständig, ohne Ihre Mitwirkung (live, getestet)
| Problem | Was passiert | Wo | Rückweg / Schutz |
|---|---|---|---|
| Verwaiste Verweise (Aufgabe zeigt auf gelöschte Aufgabe, Maßnahme auf gelöschten Beitrag und umgekehrt) | Verweis wird entfernt | App, Autonomie-Zyklus (`autoRepair`, `js/manage.js`) | Rückgängig-Punkt vor jeder Reparatur; Aktionsprotokoll |
| Ungültige Fristen | Frist wird geleert | ebenda | wie oben |
| Exakt doppelte Kennzahl-Einträge | Der jüngere wird als gelöscht markiert (bleibt erhalten) | ebenda | wie oben |
| Offene Konflikte zu gelöschten Einträgen | Konflikt wird geschlossen | ebenda | wie oben |
| Beschädigte Einträge beim Laden (kein Objekt, keine Kennung) | Unbrauchbare Einträge werden aussortiert; bei unbrauchbarem Gesamtstand gilt der letzte intakte Sicherungspunkt | App-Start (`repairState`, `js/data.js`, `js/app.js`) | Tägliche Sicherungspunkte (7 Tage), Sicherheitskopie vor jedem Datenformat-Update |
| Gleichzeitige Änderungen auf iPhone und iPad | Automatisch zusammengeführt; Chat-Konflikte werden verlustfrei aufgelöst; bei Schreibkollision wird erneut geholt und zusammengeführt | Synchronisierung (`js/sync.js`) | Nichts wird gelöscht; andere Konflikte bleiben zur Entscheidung sichtbar |
| Synchronisierte Daten nahe an der Speichergrenze | Komprimierung; ältere Chat-Nachrichten bleiben nur noch auf dem Gerät (nie gelöscht) | Synchronisierung | Meldung ab 75 % |
| Vorübergehende Störung der Synchronisierung | Wiederholt automatisch; Daten bleiben auf dem Gerät | Synchronisierung | Hinweis nach 24 h |
| KI-Modell außer Betrieb oder überlastet | Ausweichen auf das zweite Modell, sonst auf den lokalen Assistenten; Zeitgrenzen verhindern Hängen | KI-Worker, App | – |
| Neuer Service Worker hängt beim Aktivieren (Safari/WebKit) | Aktivierung endet nach höchstens 3 s; alte Offline-Speicher werden danach bzw. bei der nächsten Anfrage aufgeräumt | `sw.js` (ab 2.25.0) | `tests/sw-aktivierung.spec.mjs` |
| Hängende Verbindung der Synchronisierung (Funkloch, iOS im Hintergrund) | Anfrage endet nach 45 s; gilt als vorübergehend; nächster Durchgang wiederholt | `js/sync.js` (ab 2.26.0) | `tests/selbstreparatur.spec.mjs` |
| Hängengebliebener Synchronisierungs-Durchgang | Nach 8 Min. zurückgesetzt und neu gestartet; protokolliert („repair.technik“); alter Durchgang kann nichts mehr überschreiben | `js/sync.js` (ab 2.26.0) | Schreiben nur mit erwarteter Version; ebenda getestet |
| Veraltete eigene Offline-Speicher nach Updates; langsamer Start | Speicher älterer Versionen entfernt (während eines Updates bleibt einer als Rückfall); Startdauer über 10 s protokolliert | `updateSelfCheck` (`js/diag.js`, ab 2.26.0) | Service Worker legt Speicher neu an; ebenda getestet |
| Technische Störungsmeldungen, deren Ursache verschwunden ist | Nach 24 h ohne erneutes Auftreten als behoben markiert, nach weiteren 7 Tagen entfernt | `js/incident.js` (seit 2.16) | – |
| Hintergrund-Agent: abgebrochener Lauf hinterlässt Sperre | Sperre läuft nach 10 Min. ab; der nächste Lauf arbeitet normal | Agent (`lockMs`) | – |
| Hintergrund-Agent: abgelaufene Vorgänge und Vermerke | Werden bei jedem Lauf bereinigt | Agent (`sweep`) | – |
| Hintergrund-Agent: Problem ist von selbst verschwunden | Zugehörige Meldung wird automatisch geschlossen | Agent (`resolveIdem`) | Protokoll |
| Hintergrund-Agent: nahe am kostenlosen Kontingent | Hält nicht notwendige Arbeit selbst an | Agent | Meldung im Eingang |
| Doppelte Ausführung (z. B. nach Abbruch) | Wird verhindert | Agent (Ausführungsvermerk) | Protokoll |

## B. Erkennt und analysiert nur (keine Behebung ohne Sie bzw. ohne Pull Request)
| Problem | Was passiert | Warum keine Selbstbehebung |
|---|---|---|
| App nicht erreichbar oder Versionen uneinheitlich | Gesundheitscheck des Agenten legt Hinweis an | Veröffentlichung braucht Ihre Freigabe |
| Synchronisierungs- oder KI-Worker nicht erreichbar | Hinweis im Eingang des Agenten | Worker-Änderungen sind produktiv (Freigabe) |
| Hintergrund-Agent nicht auf dem Programmstand | Tägliche Selbstdiagnose in GitHub Actions; GitHub meldet per E-Mail | Bereitstellung braucht Token und Freigabe |
| Dauerhafte technische Störungen in der App (Speicher, Synchronisierung, Laufzeitfehler) | Meldung über das Aufgaben-Postfach an Claude, höchstens 3 pro Woche; Ursachenkatalog mit Ursachen, Prüfung, Vorschlag, Risiko, Rückweg | Programmkorrektur → eigener Zweig, Tests, Pull Request; Veröffentlichung nur mit Freigabe |
| Datenkonflikte außerhalb des Chats | Anzeige unter „Mehr › Datenkonflikte“; vorläufig gilt die neuere Fassung | Inhaltliche Entscheidung, nur durch Sie |
| Kennzahlen ungeprüft, veraltet oder widersprüchlich | Hinweis, keine strategische Empfehlung daraus | Fachliche Prüfung |
| Freigegebene Vorgänge werden nicht ausgeführt (Stau) | Hinweis im Eingang | Ursache unklar → nicht selbst ändern |
| Speicher des Geräts voll oder durch iOS gelöscht | Diagnose und Hinweis; das andere Gerät synchronisiert zurück | Gerät, nicht Programm |

**Noch nicht vorhanden:** die Überwachung der Erreichbarkeit von Webseite und Kunden-App (geplant: Gesundheitscheck des Agenten, nur öffentliche Abrufe, siehe unten).

## C. Nie selbstständig
- Veröffentlichung einer App-Version, Worker-Bereitstellungen, Datenbanken, Schlüssel, Tokens, externe Konten.
- Löschen von Inhalten. Reparaturen markieren nur oder entfernen Verweise, mit Rückgängig-Punkt.
- Alles, was die Richtlinie dauerhaft untersagt.

## D. Geplanter Ausbau (risikoarm, intern; jeweils mit Test, Protokoll und Rückweg)
| Nr. | Ausbau | Heute | Danach | Risiko |
|---|---|---|---|---|
| 1 | Erreichbarkeit von Webseite und Kunden-App im Gesundheitscheck (nur öffentlicher Abruf, ohne Zugang) | keine Prüfung | erkennen und melden; meldet sich selbst ab, wenn wieder erreichbar | niedrig (nur lesen); nimmt an der Bereitstellung von Agent 1.1.x teil, also mit Freigabe |
| 2 | Hängende Synchronisierung in der App | ✅ umgesetzt in 2.26.0 (Ursache gefunden: Anfragen hatten keine Zeitgrenze) | – | niedrig; keine Daten betroffen |
| 3 | Veraltete Störungsmeldungen in der App | ✅ war bereits vorhanden (Prüfung im Quelltext: nach 24 h ohne Auftreten „behoben“) – Bestandsaufnahme berichtigt | – | – |
| 4 | Selbstprüfung nach Updates | ✅ umgesetzt in 2.26.0 | – | niedrig |
| 5 | Stau freigegebener interner Vorgänge im Agenten | nur Hinweis | einmalige Wiederholung nur für interne Aktionen (`technik.reparatur`), sonst weiterhin Hinweis | niedrig; erst mit Agent 1.1.x (Freigabe) |

2 und 4 sind in 2.26.0 umgesetzt, 3 bestand bereits. 1 und 5 brauchen eine neue Agent-Bereitstellung, die Sie separat freigeben.
