# Auftrag 2.57 – Prüfung, Analyse und Vorbereitung (Stand 22.12.2026, 09:00 UTC)

Kennzeichnung: **entwickelt** = Code vorhanden · **getestet** = automatische Tests grün · **aktiviert** = produktiv eingeschaltet ·
**nachgewiesen** = im echten Betrieb belegt. Fehlende Angaben heißen „unbekannt“.

## §2 Nach der Veröffentlichung 2.56 / Agent 1.19.0

| Bestandteil | Stand | Beleg |
|---|---|---|
| App | 2.56.0 live (nachgewiesen) | GitHub Pages liefert `APP_VERSION = "2.56.0"`; Läufe Veröffentlichung 51012200853, Live 51012209950 grün |
| Hintergrund-Agent | 1.19.0 live (nachgewiesen) | `/v1/agent/health`: Version 1.19.0, ok, Not-Aus aus, keine Störungen, letzter Lauf vor 8 Min. |
| KI-Worker | 1.5.0 live (nachgewiesen) | `/v1/ki/status`: Version 1.5.0, Korrekturmodus an; Tageskontingent 22.12. ausgeschöpft (6/6 Aufrufe, 1736 Neuronen) |
| VL Test | 2.56.0 live (nachgewiesen) | Testversion liefert 2.56.0; Symbole unverändert (SHA-256 `39f2ce35`, `e2f9f51d`, `20816b41`) |
| Kommunikation, Sicherheit | getestet + nachgewiesen | Prüfläufe Agent 51012204538, Speichergrenze 51012213245, KI-Schutz 51012216889 grün |
| Kategorie-Freigaben | aktiviert | Fristen, Wissen, Entwürfe bis 14.01.2027; Widerspruch aus; Web Push aus |
| Kostengrenzen | aktiviert | KI 6 Aufrufe/2400 Neuronen je Tag (im Code); Agent 20 % der kostenlosen Tagesmenge |
| Not-Aus, Korrekturablauf | aktiviert | `KI_KORREKTUR_AUTO` bleibt aus; nur manuell gestartete Läufe |
| Entlastungsmessung | läuft | Ende 23.12.2026 23:31 UTC; Auswertung erst danach (§15) |

Testlauf auf `main` (vor der Veröffentlichung): Versuch 1 scheiterte **an der Infrastruktur** (Zeitüberschreitung beim
Paketspiegel während der Browser-Einrichtung, 0 Tests gelaufen). Versuch 2 war grün (3517 bestanden, 384 übersprungen,
38,3 Min.). Kein Programmfehler.

## §3 Informationszugang der KI: Verfahren „gezielt“ (entwickelt + getestet, nicht nachgewiesen)

Ablauf in sechs Schritten:
1. Beschreibung analysieren: die KI liest die Störung, die Grundauswahl an Ausschnitten und eine Dateiübersicht (72 Dateien, je ein Zweck, 5533 Zeichen).
2. Komponenten bestimmen: Antwort `DATEI`, `FUNKTION`, `SUCHE` (1–4 Begriffe), noch ohne Code.
3. Code auswählen: das Werkzeug liefert die genannte Funktion ganz.
4. Abhängigkeiten: zusätzlich Fenster um die Suchbegriffe, nach Seltenheit geordnet.
5. Begrenzt nachfordern: nur freigegebener Programmcode (`js/*.js`, erlaubte `server/*.mjs`), geschwärzt, innerhalb des bisherigen Zusatzbudgets (4500 Zeichen).
6. Erst dann die Korrektur, im Blockformat.

Grenzen:
- Keine neue Berechtigung; die Pfadsperren gelten weiter.
- Kein Klartext-Code im gespeicherten Zustand: nur Begriffe und Zeilenbereiche.
- Kostet einen KI-Aufruf mehr je Lauf. Bei 6 Aufrufen am Tag heißt das: höchstens ein `gezielt`-Lauf mit zwei Versuchen oder zwei Läufe mit je einem Versuch.

**Ehrlicher Befund vorab (zurückgehaltene Prüffälle):**
- Zwei neue Übungen wurden **vor** jeder Änderung mit der 2.56-Auswahl gemessen:
  - `fehler-7`: `js/insights.js`;
  - `fehler-8`: `js/ergebnisse.js`.
- Ergebnis: **0 von 2 abgedeckt.** Die Fehlerstelle war nicht im Kontext.
- Die bisherige Auswahl war auf 7 bekannte Übungen eingestellt und verallgemeinert nicht.
- Die Grundauswahl wurde bewusst **nicht** auf diese beiden Fälle nachgestellt; sie bleiben echte Prüffälle.
- Ob `gezielt` sie löst, zeigt erst ein echter Lauf. Dafür ist 2.57 auf `main` nötig (Ihre Freigabe).

**Weitere Verbesserung aus der Praxisprüfung (§7):** Entwicklungsaufträge aus der App tragen jetzt die ursprüngliche
Fehlerkennung. Vorher analysierte der Ablauf nur die Auftragskennung `vp_rep_…` und fand die Meldestelle nicht. Gemessen
an drei echten Fehlerkennungen der App (`lauf.fehler`, `undo.snapshot`, `repair.fehlschlag`):

- **vorher:** der erste Kandidat wurde nur über den Wortteil gefunden;
- **nachher:** jeweils die Datei, in der der Fehler gemeldet wird (`js/lauf.js`, `js/diag.js`, `js/diag.js`).

## §4 Kontextgröße: war ~20.000 → 24.500 Zeichen sinnvoll?

Echte Werte aus den Läufen am 21./22.12. (Modell `gpt-oss-120b`, Diagnosezeilen der Läufe):

| Lauf | Eingabe | Ausgabe | Neuronen | Ergebnis |
|---|---|---|---|---|
| fehler-1 (21.12.) | 10.611 Zeichen / 3.275 Token | 1.056 Token | 177 | Korrektur bereit |
| fehler-3 (21.12.) | 12.884–14.067 / 4.155–4.517 | 1.906–2.286 | 274–289 | Korrektur bereit |
| fehler-2 (21.12.) | 17.030–19.265 / 5.261–5.925 | 1.670–1.923 | 282–320 | fehlgeschlagen |
| fehler-6 (22.12.) | 16.813–17.207 / 4.716–4.824 | 1.554–1.840 | 258–279 | fehlgeschlagen (2× Format, 1× Suchtext) |
| verbesserung-1 (22.12.) | 13.101–13.269 / 4.031–4.075 | 2.378–3.093 | 292–340 | fehlgeschlagen (3× Suchtext) |

Bewertung:
- **Kein Platzproblem, kein Kostenproblem:**
  - Rund 3,3 Zeichen je Token. Die Obergrenze von 24.500 Zeichen ergibt ~7.500 Token, weit unter dem Kontextfenster des Modells.
  - Kein Abbruch durch Länge (immer `stop`).
  - Die Neuronen hängen kaum von der Eingabe ab (177–340 je Aufruf).
  - Die Tagesgrenze ist die **Zahl der Aufrufe** (6), nicht die Menge.
- **Größer war nicht besser:**
  - Die beiden erfolgreichen Läufe hatten die **kleinsten** Eingaben.
  - Die größten Eingaben (fehler-2) scheiterten.
  - Wichtig: Beide Läufe am 22.12. liefen noch auf **2.55** (Commit `5140fa6`), also mit der alten Kontextauswahl.
    - Bei fehler-6 fehlte die Fehlerstelle (`js/assistant.js`) dort nachweislich; das hat 2.56 behoben.
    - Die Läufe zeigen also nicht, dass mehr Kontext nötig ist. Sie zeigen, dass der **richtige** Ausschnitt fehlte.
  - Dazu kamen Fehler bei der Abschrift durch das Modell:
    - fehlende Trennzeile `=======` (Format);
    - erfundene Bedingung im Suchtext;
    - ein um 2 Leerzeichen verschobener, sonst exakter Block;
    - eine Teilzeile, die zweimal vorkommt.
- **Folgerung:**
  - Gesamtgröße **nicht** weiter erhöhen.
  - Die Grenzen bleiben unverändert (keine Kosten- oder Sicherheitsgrenze angefasst).
  - `gezielt` tauscht Inhalte innerhalb desselben Zusatzbudgets, statt zu vergrößern.
  - Für den gefundenen Werkzeugfehler (verschobene Einrückung) gibt es eine eng begrenzte Toleranz:
    - nur eindeutig, mindestens 2 Zeilen, nur Leerzeichen, gleicher Versatz für alle Zeilen;
    - der Ersatz wird gleich verschoben.
  - Erfundener Code bleibt abgelehnt; das ist richtig so (Modellfehler, kein Werkzeugfehler).

Einordnung der 7 Fehlversuche am 22.12.:

| Klasse | Anzahl | Fälle |
|---|---|---|
| Modell | 4 | 2× fehlende Trennzeile (fehler-6); 1× erfundene Bedingung, 1× mehrdeutige Teilzeile (verbesserung-1) |
| Werkzeug | 2 | Kontextauswahl 2.55: Fehlerstelle fehlte, das Modell erfand eine Zeile in `js/data.js` (fehler-6) – in 2.56 behoben; um 2 Leerzeichen verschobener Block (verbesserung-1, Versuch 1) – ab 2.57 toleriert |
| unbekannt | 1 | zweiter Block in Versuch 1 von verbesserung-1 im Protokoll nicht vollständig sichtbar |
| Test-Infrastruktur | 0 | – |

## §5/§6 Programmierversuche

- **Stand 22.12., 09:00 UTC:** Das kostenlose Tageskontingent ist ausgeschöpft. Ein Wechsel auf ein kostenpflichtiges Kontingent findet nicht statt.
- **23.12., ab 00:10 UTC (geplant):**
  - `fehler-6` und `verbesserung-1` erneut, mit `gpt-oss-120b`, Verfahren `bloecke`, von `main`.
  - Das sind die **ersten echten Läufe mit der 2.56-Kontextauswahl**, aber noch **ohne** die 2.57-Werkzeugtoleranz.
  - Weil beide Übungen an dieser Auswahl eingestellt wurden, wäre ein Erfolg nur ein eingeschränkter Nachweis. Unbekannte Fehler prüfen erst `fehler-7` und `fehler-8`.
- **Neue, unbekannte Übungen** (`fehler-7`, `fehler-8`) und das Verfahren `gezielt`: erst nach dem Zusammenführen von 2.57.
- **Anforderungen und Abnahmetests** sind vorab festgelegt und wurden nicht verändert.

### Ergebnis der Läufe vom 23.12.2026 – **bekannte, eingestellte Übungen – eingeschränkter Nachweis**
Rahmen:
- Stand `main` `24a3f1e` (2.57.0 mit Werkzeugtoleranz), Modell `@cf/openai/gpt-oss-120b`, Verfahren `bloecke`.
- KI-Worker 1.5.0 (Codekorrektur: höchstens 2.400 Neuronen bzw. 6 Aufrufe je Tag).
- Vor dem Start war der Tageszähler 0.
- Nur kostenlose Kontingente, keine Grenze verändert, `KI_KORREKTUR_AUTO` aus.

| Lauf | Versuch | Ergebnis (technische Metadaten) | Ursache |
|---|---|---|---|
| `fehler-6` (#48, `51205444472`) | 1 | Format: Block ohne Trennzeile `=======` (Abbruch `stop`, 465 Neuronen) | **Modell** |
| | 2 | abgeschnitten: Ausgabegrenze 5.000 Token erreicht, Regressionstest fehlt (540 Neuronen) | **Modell** (Denkanteil verbraucht die Ausgabegrenze); Werkzeug-Grenze bewusst fest |
| | 3 | Format gültig, Vorschlag passt und wurde angewendet. **Gegentest gescheitert:** Der eigene Test scheitert ohne Korrektur aus technischem Grund (Element nicht gefunden), weist den Fehler also nicht nach. Regressionstest mit Korrektur, betroffene Tests und Abnahmetest **nicht bestanden** (381 Neuronen) | **Modell** (Test und Korrektur fachlich unzureichend). Die Prüfkette urteilte richtig; die Testinfrastruktur lief fehlerfrei |
| `verbesserung-1` (#49, `51206858719`) | 1 | abgeschnitten: Ausgabegrenze 5.000 Token, Regressionstest fehlt (502 Neuronen) | **Modell** (wie oben) |
| | 2 | vom KI-Worker mit 429 (Budget) abgelehnt, ohne KI-Aufruf: Die Schätzung für die nächste Anfrage überstieg den Rest der Neuronengrenze (1.888 von 2.400 verbraucht) | **keine Fehlfunktion** – die Tagesgrenze griff wie vorgesehen |

Ergebnis:
- Beide Läufe sind **fehlgeschlagen**. Kein Entwurfs-PR, keine Änderung an `main`.
- Verbrauch: 4 KI-Aufrufe, 1.888 Neuronen.

Bewertung entlang der verbindlichen Prüfkette:
- **erreicht:** Antwortformat (1 von 4 Versuchen), Anwendbarkeit, Syntax, Datenschutz.
- **nicht erreicht:** fachlich scheiternder eigener Test (Gegentest), Regressionstest mit Änderung, bestehende Tests, verborgener Abnahmetest, Entwurfs-PR.
- Selbst ein Erfolg wäre nur ein eingeschränkter Nachweis gewesen, weil beide Übungen bekannt sind.

Auffällig:
- 2 von 4 Antworten endeten an der festen Ausgabegrenze.
- Bei `gpt-oss-120b` zählt der Denkanteil zur Ausgabe. Mit derselben Grenze bleibt wiederholt zu wenig Platz für den Test.
- Eine höhere Grenze würde mehr Neuronen je Aufruf kosten. Sie wird **nicht** eigenmächtig geändert, sondern ist nur ein Vorschlag zur Entscheidung.
- Lösungshinweise wurden nicht gegeben.

### Ergebnis der Läufe vom 24.12.2026 – **unbekannte, zurückgehaltene Prüffälle** (getrennt von den bekannten Übungen)
Rahmen:
- `main` `24a3f1e`, KI-Worker **1.6.0**, `gpt-oss-120b`, Verfahren `gezielt`.
- Tageszähler vor dem Start 0.
- Die Fälle wurden **nicht** zur Einstellung der Kontextauswahl verwendet. Keine Nachjustierung, keine Lösungshinweise.
- Bewertung nach `docs/SELBSTENTWICKLUNG.md` §14 (K1–K9).

| Lauf | Schritt | Ergebnis (technische Metadaten) | erfüllt | Ursache |
|---|---|---|---|---|
| `fehler-7` (#51, `51470528563`) | Analyse | 881 Ausgabe-Token, `stop`, 275 N | – | – |
| | Versuch 1 | Format gültig; eigener Test importiert eine Datei, die es nicht gibt (statische Testprüfung) | K1–K3, nicht K4 → **3 von 9** | **Modell** (Teilursache Werkzeug: Kontext zeigt nicht, wie Tests die App-Skripte laden – vgl. Nachtrag 3, Option E) |
| | Versuch 2 | Format gültig; eigener Test erwartet einen Export, den die Datei nicht hat | **3 von 9** | wie Versuch 1 |
| `fehler-8` (#52, `51470874180`) | Analyse | 1.020 Ausgabe-Token, `stop`, 293 N | – | – |
| | Versuch 1 | **alle 11 Prüfschritte bestanden**: Umfang, Anwendbarkeit, git-Gegenprüfung, Testprüfung, **Gegentest scheitert fachlich**, Syntax, Datenschutz, eigener Test grün, 4 betroffene Testdateien grün, **verborgener Abnahmetest grün** → Entwurfs-PR **#90** | **9 von 9** | – |

Ergebnis:
- **Erstmals hat die KI einen ihr unbekannten Fehler vollständig selbstständig behoben**, im ersten Versuch und ohne menschliche Hilfe (`fehler-8`).
- `fehler-7` ist gescheitert.
- Verbrauch: 5 KI-Aufrufe, 1.511 Neuronen (Grenzen 6 / 2.400). Keine Abschneidung: höchstens 1.504 von 5.000 Ausgabe-Token.

Nachprüfung durch Claude (ohne Rückwirkung auf die KI):
- Die Korrektur stellt die beabsichtigte ganzzahlige Berechnung wieder her.
- Gegenüber `main`, das den eingepflanzten Fehler nicht enthält, ist sie **verhaltensgleich**. Geprüft für alle Werte 0–199.999: keine Abweichung.
- Der Unterschied in PR #90 ist deshalb nur eine Umformulierung des bestehenden Codes. Fachlich zählt die Wirkung in der Arbeitskopie mit dem Fehler.
- Der eigene Test prüft genau den betroffenen Grenzfall.
- **PR #90 ist eine Übung und darf nie zusammengeführt werden.**

Einordnung:
- Belegt ist ein erfolgreicher unbekannter Fall von zwei, nicht eine verlässliche Fähigkeit. Erfolgsquote bei unbekannten Fällen: 1/2. Die Stichprobe ist sehr klein.
- `fehler-8` war ein eng umrissener Rechenfehler in einer Funktion. `fehler-7` verlangte zusätzlich ein Verständnis, wie Tests die App laden. Daran scheiterte die KI zweimal.
- Mit `gezielt` blieben alle Antworten kurz (881–1.504 Token). Am 23.12. mit `bloecke` waren es 2.668–5.000. Das stützt Nachtrag 3: Kompakte, gezielte Kontexte verringern das Abschneiden.

**Nachweis bisher (Stand 24.12.2026):** Ein vollständig selbstständiger Zyklus mit allen 9 Kriterien ist **einmal** erreicht: `fehler-8`, ein unbekannter Übungsfehler (PR #90, Übung). Für einen echten Fehler im Betrieb steht der Nachweis noch aus. Bei unbekannten Fällen gelang 1 von 2.

## §7 Entwicklungsauftrag aus einem Verbesserungspotenzial – Praxisprüfung

Geprüft mit der App selbst (künstliche Störungen im Testszenario). Der erzeugte Auftrag lief durch dieselbe Prüfung wie im
geschützten Ablauf (`auftragPruefen` → `auftragStoerung` → `analysieren`).

| Punkt | Befund |
|---|---|
| Vollständigkeit | Problem, Beleg (Fakten), Anforderung, Nutzen, Komponente, vorab festgelegte Abnahmekriterien, Sicherheitsgrenzen (nur App-Code, kein Sicherheits-/Kosten-/Verschlüsselungscode), Abgrenzung |
| Ursachen, Risiken | nur als Prüfauftrag formuliert – die Ursache wird nicht erfunden |
| Unabhängige Abnahmefälle | keine. Aus einem Beleg lassen sich keine verlässlichen Ein-/Ausgabewerte ableiten. Der Entwurf wird ausdrücklich als „ohne unabhängige Abnahme“ gekennzeichnet. |
| Passung zum Ablauf | gültig ohne Nacharbeit. **Gefundener Mangel:** Die Fehlerkennung ging verloren. Behoben in 2.57 (siehe §3), getestet in Chromium (Desktop, iPhone, iPad) und Node. |
| Schutzbereiche | Synchronisierung, Berechtigung, Kosten, Agent-Code: **kein** Auftrag (geprüft mit `sync.merge`). |
| Aktivierung | `KI_KORREKTUR_AUTO` bleibt aus; Start nur durch Sie |

## §8/§10 Unternehmensarbeit und Intelligenz

- **Keine neuen Geschäftsergebnisse in 2.57.**
  - Die Geschäftsdaten liegen verschlüsselt auf Ihren Geräten. Claude hat darauf keinen Zugriff und erfindet nichts.
  - Die Ergebnisarten aus 2.56 bleiben unverändert verfügbar: Marketingplan, Beitragsentwürfe, Meetup-Vorbereitung, Datenqualität, Entscheidungsvorlagen, Erfolgskontrolle.
  - Sie entstehen in der App aus Ihren Daten.
- **Trennung** von Fakten, Schlussfolgerungen, Annahmen und Prognosen: unverändert aktiv (Belegarten seit 2.42).

## §9 Menschliche Schritte

- Grundlage unverändert: 12 Szenarien, 6 Kategorien, 156 → 97 (Stand 2.56).
- 2.57 ändert an diesen Abläufen nichts für Sie, deshalb **keine neue Zahl**.
- Theoretische Einsparung durch 2.57: **0 Schritte**. Die Verbesserungen betreffen die KI-Entwicklung, nicht Ihre Bedienung.
- Tatsächliche Einsparung: Sie wird nach der Messung (§15) bewertet.

## §11 Lernen

- **Regelbasiertes Lernen:**
  - aktiv: Lernbuch, Maßnahmenbewertung, Fehlerkreislauf;
  - neu: die Einordnung „Modell / Werkzeug / Infrastruktur“ je Fehlversuch (diese Seite).
- **Gespeicherte Erfahrung:** Die Diagnose je Lauf bleibt in den Protokollen.
- **Modelltraining:** findet **nicht** statt (kostenlose Workers-AI-Modelle, keine Feinabstimmung).
- **Übungslösungen werden nicht als Regeln gespeichert.** Die 2.57-Toleranz ist allgemein und kennt keine Übung.

## §12 Arbeit bei ausgeschalteten Geräten (Agent 1.19.0, live)

**Fest getaktet:**

| Takt | Aufgaben |
|---|---|
| alle 15 Min. | Lauf, Selbstprüfung |
| alle 30 Min. | E-Mail-Kopfzeilen (nur wenn Google verbunden) |
| alle 3 Std. | Erreichbarkeit |
| alle 6 Std. | Stripe (nur lesend, nur wenn eingerichtet) |
| täglich | Gesundheitscheck, Webseiten-Prüfung, App Store, Besucherzahlen, Lagebild, Eingang ordnen |
| montags | Erfolgsprüfung |
| einmal je Kalenderwoche | Vorbericht |

**Ereignisgesteuert** sind schon: Wächter (Fristen, Maßnahmen, Meetup-Vorlauf, Marketing-Lücke) bei jeder neuen Zusammenfassung, Kundenanfragen > 48 Std., Sicherheits-Kopfzeilen und Wiederholungen.

**Vorschlag zur Entscheidung (nicht umgesetzt):** Der Vorbericht vermerkt neue Eingaben innerhalb der Woche nur
(`neuereEingabe`). Für Ihren Fall – Geräte meist aus – wäre ein **ereignisgesteuertes Neuerstellen** sinnvoll: bei
geänderter Zusammenfassung höchstens einmal je Tag.

Ich habe das nicht umgesetzt, aus zwei Gründen:
- „höchstens einmal je Kalenderwoche“ ist eine feste, getestete Vorgabe aus 1.16.0;
- es wäre eine neue Agent-Bereitstellung nötig.

Es kommen keine neuen Datenkategorien, Empfänger oder Schlüssel hinzu.

## §13 Aktivierung

- `docs/EINRICHTUNG-GEBUENDELT.md` ist geprüft. Die Reihenfolge bleibt.
- Neu sind zwei Teile:
  - eine Kurzprüfung je Schritt: „richtig, wenn …“ und „sofort abbrechen, wenn …“;
  - eine Tabelle der Grenzen, die **nur** der Programmcode durchsetzt (KI-Tagesgrenze, Lauf-Grenzen, `KI_KORREKTUR_AUTO`, Not-Aus, Takt).
- Den Zugriff auf genau einen Worker begrenzt Cloudflare über das Token.
- **Offen gekennzeichnet:** Ob ein Überschreiten der kostenlosen Workers-AI-Menge im Free-Tarif nur Fehler statt Kosten erzeugt, ist nicht erneut belegt. Die Dokumentationsseite ist aus dieser Umgebung nicht erreichbar.
- Es wurden keine Tokens, Secrets oder Berechtigungen angelegt.

## §14 Abhängigkeit von Claude

| Arbeit | technisch vorbereitet | ohne Claude tatsächlich lauffähig |
|---|---|---|
| Agent bereitstellen | ja (geschützter Ablauf) | **nein** – Schritte 1–4 der Einrichtung fehlen |
| VL Test aktualisieren | ja (Ablauf im Test-Repository) | **nein** – Schritte 5–6 fehlen |
| KI-Worker bereitstellen | ja | ja bis 10.01.2027 (Token läuft ab; Schritt 7) |
| Veröffentlichung App | ja (Pages aus `main`) | ja, nach Ihrem Zusammenführen |
| CI-Reparaturen | teilweise (Infrastruktur-Wiederholung und Einordnung ab 2.57) | nein bei Programmfehlern |
| Korrekturläufe / Aufträge | ja (manuell startbar, Entwurfs-PR) | ja startbar; **Erfolg noch nicht nachgewiesen** |
| Fehleranalyse | ja (Analyse ohne KI + KI-Analyse) | ja, Analyse; Behebung siehe oben |
| Funktionsentwicklung | ja (Verbesserungsmodus) | noch kein erfolgreicher Lauf |

## §15 Sieben-Tage-Messung

- Die Messung läuft bis 23.12.2026, 23:31 UTC (24.12., 00:31 Uhr deutscher Zeit) und wird nicht zurückgesetzt.
- Ab 2.57 zeigt die App zwei zusätzliche Kategorien:
  - eigene KI-Nutzung (erfolgreich · fehlgeschlagen);
  - Rückgriffe auf Claude.
- Fehlende Werte erscheinen als „unbekannt“.
- Die Auswertungsvorlage steht in `docs/AUTONOMIE-MESSUNG.md` §8.
- Bewertet wird erst nach dem Ende der Messung.

## §16 CI

- **Ursache der langen bzw. gescheiterten Läufe:** Die Browser-Einrichtung hing am Paketspiegel, bis die 20-Minuten-Grenze griff. Es lief kein Test.
- **Ab 2.57:**
  - jeder Einrichtungsversuch hat eine eigene Zeitgrenze (7 Min.);
  - es gibt einen zweiten Versuch über einen anderen Spiegel;
  - eine eindeutige Meldung „Infrastruktur – kein Programmfehler, Tests nicht gelaufen“;
  - einen Schritt „Fehlerart einordnen“.
- Pflichtprüfungen sind unverändert. Kein Test wurde entfernt oder abgeschwächt. Kosten: keine.
- Die eigentliche Testdauer (~38 Min.) bleibt. Sie ist durch WebKit auf drei Bildschirmgrößen bestimmt.

---

## Nachtrag 22.12.2026 (nach Veröffentlichung von 2.57.0)

### Veröffentlichung und Prüfung (freigegeben)
- PR #88 mit festgelegtem Commit zusammengeführt → `fab7459`. Pages liefert `APP_VERSION` und `sw.js`-`VERSION` 2.57.0.
- Live-Prüfungen auf `main` (alle erfolgreich): Veröffentlichung (`live-release`), Hintergrund-Agent (`live-agent`), Synchronisierung (`live`), Speichergrenze (`live-sync-grenzen`), KI-Schutz (`live-ki-schutz`).
- Agent 1.19.0: Gesundheit ok, Not-Aus aus, keine Störungen. KI-Worker 1.5.0: Korrektur aktiv, Tagesgrenze 6 Aufrufe / 2.400 Neuronen (heute ausgeschöpft: 6/6, 1.736 Neuronen).
- Regelwerk `main-schutz`: aktiv. Repository-Variablen sind über den Zugang dieser Sitzung nicht lesbar (Proxy verweigert); `KI_KORREKTUR_AUTO` wurde nicht verändert.
- VL Test 2.57.0: sicherer Abgleich (6 Dateien geändert, nichts entfernt), Symbole unverändert (`39f2ce35` / `e2f9f51d` / `20816b41`), Commit `1fa9742`; Seite liefert 2.57.0.

### Kostenprüfung Workers AI (Quelle: developers.cloudflare.com/workers-ai/platform/pricing, gelesen 22.12.2026)
Wörtlich:
- „Our free allocation allows anyone to use a total of **10,000 Neurons per day at no charge**. To use more than 10,000 Neurons per day, you need to sign up for the Workers Paid plan. On Workers Paid, you will be charged at $0.011 / 1,000 Neurons for any usage above the free allocation of 10,000 Neurons per day.“
- „All limits reset daily at 00:00 UTC. If you exceed any one of the above limits, further operations will fail with an error.“
- Tabelle: „Workers Free | 10,000 Neurons per day | N/A - Upgrade to Workers Paid“.
- „Some models require a paid billing method. This applies to … `@cf/deepseek-ai/deepseek-v4.1-flash-1214` …“

Tatsächliche Kontoeinstellungen (über das vorhandene Token, ohne Rechte zu erweitern):
- Tarif und Zahlungsmittel: **nicht lesbar** (Abrechnung: „Authentication error“) – das Token hat bewusst kein Abrechnungsrecht.
- AI Gateway: **0 Gateways** → keine vorausbezahlten Guthaben („Unified billing“) im Einsatz.

Bewertung:
- **Workers Free:** Überschreiten kostet nichts; weitere Aufrufe scheitern bis 00:00 UTC. Das DeepSeek-Modell wäre dort nicht nutzbar (Fehler, keine Kosten).
- **Workers Paid:** Kosten entstehen nur für die kontoweite Tagesnutzung über 10.000 Neuronen.
- **Korrektur (22.12.2026, nachmittags):** Die frühere Angabe „zusammen höchstens 10.400“ war **falsch**. Alle vier Pfade (Chat, Spracherkennung, Agent, Codekorrektur) buchen über `reserve()` in `server/ki-core.mjs` auf **denselben** Tageszähler mit der Grenze `BUDGET`; die Code-Grenze 2.400 liegt **innerhalb** dieser Grenze. Die Summe war also immer auf 8.000 (geschätzt, zuzüglich höchstens der Schätzabweichung der letzten Anfrage) begrenzt.
- Vorschlag damals: App-Budget 7.200 statt 8.000, DeepSeek entfernen. **Vom Gründer am 22.12.2026 freigegeben, umgesetzt als KI-Worker 1.6.0** (siehe Nachtrag 2). Der Abstand zur kostenlosen Menge wächst damit von 2.000 auf 2.800.
- Ihre Prüfung (einmalig, ca. 1 Minute): Cloudflare-Dashboard → **Workers & Pages** → **Plans** zeigt „Workers Free“ oder „Workers Paid“; zusätzlich **Manage Account → Billing**: ist kein Zahlungsmittel hinterlegt und der Tarif „Free“, sind Kosten ausgeschlossen.

### Wochen-Vorbericht: täglich bei wesentlicher Änderung (vorbereitet als Agent 1.20.0, nicht bereitgestellt)
- Regel: innerhalb einer Kalenderwoche höchstens **eine** Neuerstellung je UTC-Tag und nur, wenn sich der **Inhalt** ändert (eine Aussage kommt hinzu, fällt weg oder ändert sich in Art, Thema oder Wortlaut; oder die Tempo-Einschätzung wechselt). Reine Zahlenänderungen mit gleichen Aussagen lösen nichts aus.
- Kein KI-Aufruf, kein Netzaufruf, keine neuen Daten; die Berechnung war schon bisher regelbasiert. Höchstens 7 Erstellungen je Woche.
- Gekennzeichnet: `aktualisiert` (Zähler), `ersterstellt` (erste Erstellung der Woche), Protokoll „Wochen-Vorbericht aktualisiert (wesentliche Änderung)“.
- Tests: `tests/agent-vorbericht-1200.spec.mjs` (neu, 3) und bewusst angepasster Wochen-Test in `tests/agent-252.spec.mjs` (alte Regel „nur vermerkt“ gilt weiter für gleichen Tag und unwesentliche Änderungen).
- Bereitstellung erst nach Ihrer Freigabe (Draft-PR).

### Geplante KI-Läufe (kostenlose Tageskontingente, je höchstens 6 Aufrufe)
- 23.12. ab 00:10 UTC: `fehler-6`, dann `verbesserung-1` – **bekannte, eingestellte Übungen** (eingeschränkter Nachweis).
- 24.12. ab 00:10 UTC: `fehler-7`, dann `fehler-8` – **unbekannte, zurückgehaltene Prüffälle**, Verfahren `gezielt`; getrennt bewertet.

---

## Nachtrag 2 – 22.12.2026: Einrichtung durch den Gründer abgeschlossen

### Erledigt (Angaben des Gründers; soweit möglich von Claude nachgeprüft)
| # | Einstellung | Ergebnis | Nachprüfung durch Claude |
|---|---|---|---|
| – | Cloudflare-Tarif | **Workers Free**, **kein Zahlungsmittel** → Kosten durch Workers AI ausgeschlossen (Überschreiten = Fehler) | nicht möglich (Token ohne Abrechnungsrecht) |
| 1 | KI-Token erneuert | neues Token nur `vivalink-ki`, gültig bis **22.03.2027**; Probeläufe **#18, #19** erfolgreich; altes KI-Token gelöscht | – (Läufe im geschützten Environment) |
| 2 | Agent-Token | neues Token nur `vivalink-agent`, gültig bis **22.03.2027** | Probe #1: „Token-Berechtigungen (nur vivalink-agent)“ |
| 3 | Environment `agent-bereitstellung` | vollständig eingerichtet (Prüfer: Gründer, nur `main`) | – |
| 4 | Secret / Variable | `CLOUDFLARE_AGENT_API_TOKEN` und `CF_ACCOUNT_ID` hinterlegt | – |
| 5 | Geschützter Agent-Probelauf | **#1 vollständig erfolgreich**; Zeitplan und Bindungen unverändert | belegt damit erstmals praktisch: Einzel-Worker-Token darf den Zeitplan lesen |
| 6 | GitHub Pages VL Test | Quelle „GitHub Actions“ | Läufe **#2 `pruefen`** und **#3 `aktualisieren`** grün (`51093387543`, `51093832044`) |
| 7 | Veröffentlichung ohne Claude | VL Test 2.57.0 auf dem iPhone geprüft, Symbole unverändert | Seite liefert 2.57.0 |

Noch offen: das **bisherige Agent-Token** in der Claude-Umgebung (siehe unten) und der **erste echte Lauf `bereitstellen`** (Agent 1.20.0, durch den Gründer).

### Freigaben vom 22.12.2026 (umgesetzt in PR #89)
- **KI-Worker 1.6.0:** Gesamtbudget 8.000 → **7.200** Neuronen/Tag (alle Pfade gemeinsam). Teilgrenzen unverändert: Agent 4.000, Codekorrektur 2.400 bzw. 6 Aufrufe. Dem Chat bleiben mindestens 3.200 (bisher 4.000).
- **DeepSeek V4.1 Flash entfernt** aus Worker-Modellliste, Korrekturablauf und Formatprobe. Eine Anfrage danach wird mit 400 abgelehnt, ohne KI-Aufruf.
- Wirkt erst nach **Bereitstellung des KI-Workers durch den Gründer**: „KI-Worker bereitstellen (geschützt)“ → `probe` → `bereitstellen`.
- **Agent 1.20.0** (Wochen-Vorbericht): Bereitstellung durch den Gründer über „Hintergrund-Agent bereitstellen (geschützt)“ → `probe` → `bereitstellen`.

### Node-20-Warnungen im VL-Test-Ablauf
- **Ursache:** `actions/deploy-pages@v4` (Laufzeit `node20`) und das in `actions/upload-pages-artifact@v4` eingebettete `actions/upload-artifact` in Version 4.6.2 (`node20`). GitHub erzwingt bereits Node 24; die Läufe sind deshalb erfolgreich, die Warnungen bleiben.
- **Lösung:** `upload-pages-artifact@v5` (bettet `upload-artifact` v7.0.1 mit `node24` ein) und `deploy-pages@v5` (`node24`).
- **Verhalten unverändert:** Der Inhalt wird gleich verpackt. Versteckte Dateien bleiben ausgeschlossen, weil der neue Schalter `include-hidden-files` standardmäßig aus ist (verglichen in `action.yml`). Rechte (`pages: write`, `id-token: write`) sind unverändert.
- **Vorbereitet:** Vorlage `tools/vl-test/vl-test-aktualisieren.yml` (mit Test) und Zweig `claude/node24-aktionen` im Test-Repository (`0802aed`). **Nicht in dessen `main` übernommen.**

### Ist das bisherige Agent-Token nach der geschützten Bereitstellung entbehrlich?
Geprüft mit rein lesenden Aufrufen: Das Token in der Claude-Umgebung ist aktiv bis 09.03.2027 und sieht nur `vivalink-agent`; für `vivalink-ki`, `vivalink-sync` und `vivalink-webseite` gilt 403, für D1 401.

**Ergebnis: ja, für den Betrieb vollständig entbehrlich**, sobald ein echter Lauf `bereitstellen` erfolgreich war:
- Claude nutzt es nur für die Agent-Bereitstellung (`wrangler versions upload/deploy`) und für lesende Prüfungen der Worker-Einstellungen.
- Bereitstellung, Rückkehrpunkt und automatische Rückkehr übernimmt der geschützte Ablauf.
- Die Gesundheit ist öffentlich prüfbar (`/v1/agent/health`).
- Datenbank-Änderungen braucht der Agent nicht; er legt seine Tabellen selbst an (`CREATE TABLE IF NOT EXISTS`). Das Token hätte dafür ohnehin kein Recht.

Was danach wegfällt:
- **Notfall-Bereitstellung durch Claude**, wenn Sie nicht erreichbar sind. Das ist beabsichtigt.
- **Lesende Prüfungen der Worker-Einstellungen durch Claude.** Ersatz: der Probelauf.

Rückkehr zu einer älteren Agent-Version ohne Claude:
- automatisch durch den Ablauf bei einem Fehler;
- sonst per Revert-Pull-Request und erneutem `bereitstellen`;
- oder im Cloudflare-Dashboard: Workers → `vivalink-agent` → Deployments → Rollback.

Empfohlene Reihenfolge:
1. Agent 1.20.0 über den geschützten Ablauf bereitstellen.
2. Gesundheit zeigt 1.20.0, einige Takte (≥ 1 Stunde) ohne Störung.
3. Altes Token in Cloudflare löschen (⋯ → Delete).
4. Das Netzwerk-Secret für `api.cloudflare.com` in den Einstellungen der Claude-Umgebung entfernen. Ohne Token ist es wirkungslos, sollte aber nicht stehen bleiben.

### Abhängigkeit von Claude – Stand nach der Einrichtung
| Arbeit | ohne Claude möglich? | Stand |
|---|---|---|
| App veröffentlichen | **ja** | Pages aus `main` nach Ihrem Zusammenführen |
| Tests, Sicherheitsprüfung, Live-Prüfungen | **ja** | GitHub Actions |
| KI-Worker bereitstellen | **ja** | Token bis 22.03.2027; Probeläufe #18/#19 |
| Hintergrund-Agent bereitstellen | **ja (Probe belegt)** | Probe #1 grün; erster echter Lauf `bereitstellen` steht aus (1.20.0) |
| VL Test aktualisieren und veröffentlichen | **ja** | Läufe #2/#3, Prüfung auf dem iPhone |
| Token-Erneuerung (≤ 92 Tage) | **nur Sie** | nächste Frist: 22.03.2027 (beide Tokens) |
| Synchronisierungs-Worker bereitstellen | **nein** | bewusst kein Ablauf; höchstes Datenrisiko. Das Claude-Token hat dafür ebenfalls kein Recht |
| Neue Versionen (Code, Tests, Versionsnummer) | **nein** | Claude oder menschlicher Entwickler; eigene KI-Versuche laufen (23./24.12.) |
| Fehlerbehebung im Programmcode | **nein** (nicht nachgewiesen) | Korrekturläufe startbar, Erfolg bei unbekannten Fehlern offen |
| Recherchen mit belegten Quellen | **nein** | KI-Worker ohne Internetzugang |
| Berichte, Gesamtbewertung, Entwicklungsstand | **nein** | Claude |

---

## Nachtrag 3 – 23.12.2026: Bereitstellung geprüft; Untersuchung Ausgabegrenze und Codequalität (nur Analyse)

### Aktive Versionen (von Claude live geprüft, 23.12.2026)
| Dienst | Live | Beleg |
|---|---|---|
| Hintergrund-Agent | **1.20.0**, `ok`, Not-Aus aus, keine Störungen | `/v1/agent/health`. Abläufe: Probe #2 und Bereitstellung #3 grün (`24a3f1e`) |
| KI-Worker | **1.6.0**, `budget: 7200`, `codeModelle: 5` | `/v1/ki/status`. Abläufe: Probe #20 und Bereitstellung #21 grün (`24a3f1e`) |
| DeepSeek | entfernt | 5 statt 6 Codemodelle. Die Ablehnung mit 400 ist durch Tests belegt; live nur mit gültigem Laufnachweis prüfbar (ohne Nachweis: 401) |
| Codekorrektur-Grenzen | unverändert 2.400 Neuronen / 6 Aufrufe | `codeHeute` |

### 1. Ursache der Abschneidungen (Daten der Läufe #48/#49)
- Bei `gpt-oss-120b` zählt das **Denken** zur Ausgabegrenze von 5.000 Token.
- Die eigentliche Antwort war nur 1.770–2.983 Zeichen lang, etwa 500–850 Token. Verbraucht wurden 2.668–5.000 Ausgabe-Token.
- Damit sind **rund 80 % der Ausgabe Denkanteil**.
- Im Vergleich zum 22.12. stieg der Denkanteil mit der größeren 2.57-Kontextauswahl: Eingabe ca. 21.400 statt 16.800 Zeichen, Ausgabe 2.668–5.000 statt 1.554–1.840 Token.
- Zweiter Effekt: Der KI-Worker reserviert vor jedem Aufruf die **volle** Grenze:
  - 197 N Eingabe + 5.000 × 0,068 N ≈ **538 N**, tatsächlich verbraucht im Schnitt ~470 N.
  - Deshalb wurde Versuch 2 von `verbesserung-1` bei 512 N Rest abgelehnt, obwohl ein kürzerer Aufruf noch gepasst hätte.

### 2. Möglichkeiten (Tagesbudget 7.200 und Code-Budget 2.400 bleiben unverändert)
| Option | Wirkung auf Abschneiden | Wirkung auf Qualität | Kosten/Grenzen | Belegt? |
|---|---|---|---|---|
| A. **Denkstufe „low“** für Codeaufrufe (Cloudflare nennt für gpt-oss-120b `low`/`medium` (Standard)/`high`) | stark: weniger Denkanteil | offen: weniger Denken kann schlechter lösen | weniger Neuronen je Aufruf | **nein** – das Eingabeschema nennt kein Feld dafür; muss mit einer Formatprobe geprüft werden |
| B. **Bedarfsgerechte Grenze**: je Aufruf bis 8.000 Token, gedeckelt auf den Rest des Code-Budgets (Reservierung = tatsächliche Grenze) | stark für den 1. Versuch | indirekt | Budgets bleiben hart; bei 8.000 ≈ 743 N → **3 statt 4** volle Versuche je Tag; der letzte Versuch nutzt den Rest, statt mit 429 abgelehnt zu werden | rechnerisch |
| C. **Aufteilung „Test zuerst“**: Aufruf 1 schreibt nur den Regressionstest, der Ablauf prüft ihn **ohne KI** (Gegentest); nur wenn er fachlich scheitert, bekommt Aufruf 2 Test und echte Fehlermeldung und schreibt nur die Korrektur | stark: je Antwort ein Teil | **hoch**: setzt genau am heutigen Fehler K5 an; die Korrektur richtet sich nach einem nachweislich scheiternden Test; früher Abbruch spart Aufrufe | 2 kürzere Aufrufe statt 1 langer | nein (neues Verfahren) |
| D. **Kompakterer Kontext** | mittel (weniger Eingabe → weniger Denken) | zweischneidig: zu wenig Kontext → Suchtext nicht gefunden (Versuch 2 am 22.12.) | Eingabe kostet nur ~200 N je Aufruf | teilweise (`gezielt` ab 2.57, Ergebnis 24.12.) |
| E. **Allgemeine Testmuster im Kontext**: kurzer Auszug, wie bestehende grüne Oberflächentests Ansichten öffnen | – | hoch für K5 („Element nicht gefunden“) | wenige hundert Zeichen | nein. Allgemeine Muster aus dem Repository, **kein** übungsbezogener Lösungshinweis |
| F. **Anderes Modell** | gemma-4-26b ohne Denkphase: kein Denkanteil, Ausgabe 2,5× billiger | **unbelegt**; llama-3.3 und qwen2.5-coder scheiterten früher am Format bzw. Verfahren | kostenlos im Kontingent | nein |
| G. Grenze einfach auf 8.000 erhöhen, ohne Deckelung | stark | – | **verworfen**: nur 3 Aufrufe, Reservierung wächst; keine Qualitätswirkung | – |

### 3. Empfehlung (Reihenfolge; nichts davon umgesetzt)
1. **Erst die Läufe vom 24.12. unverändert auswerten** (`fehler-7`, `fehler-8`, `gezielt`). So bleibt der Vergleich mit KI-Worker 1.6.0 sauber.
2. **Messung ohne Programmänderung am Ablauf:** eine Formatprobe mit gleicher neutraler Probe je Denkstufe (`low`, `medium`). Das braucht eine kleine KI-Worker-Erweiterung:
   - feste Liste erlaubter Werte, nur für gpt-oss;
   - Bereitstellung durch Sie.

   Aufwand: ≤ 3 Aufrufe aus dem kostenlosen Tageskontingent. Entscheidung danach anhand der Daten.
3. **B + C gemeinsam als nächstes Verfahren (Vorschlag „testzuerst“):**
   - bedarfsgerechte Grenze, gedeckelt durch das unveränderte Code-Budget;
   - Aufteilung Test → Prüfung ohne KI → Korrektur;
   - zusätzlich E (allgemeine Testmuster).

   Das verbessert die **fachliche Qualität**, nicht nur das Format: Jede Korrektur muss gegen einen Test entstehen, der den Fehler nachweislich zeigt.
4. **Modellwahl:** gpt-oss-120b bleibt Standard. Nur dieses Modell hat bisher fachlich richtige Korrekturen geliefert (fehler-1, fehler-3). gemma-4-26b ist nur als gemessener Vergleich in der Formatprobe vorgesehen, nicht als Wechsel.
5. **Bewertung** künftig nur nach `docs/SELBSTENTWICKLUNG.md` §14 (K1–K9, Pflichtangaben, Ursachenklasse).

Unverändert bleiben:
- keine neuen Kosten, Berechtigungen oder Datenempfänger;
- Sicherheitsprüfungen und Pfadsperren;
- keine automatische Übernahme (Entwurfs-PR, nie Merge);
- `KI_KORREKTUR_AUTO` aus;
- Tagesbudget 7.200 und Code-Budget 2.400.
