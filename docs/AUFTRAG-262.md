# Auftrag 30.12.2026 – Freigabe 2.61.0 und beschleunigte Weiterentwicklung (2.62.0)

Grundlage: Auftrag des Gründers vom 30.12.2026, „Freigabe und beschleunigte Weiterentwicklung der Vivalink Management AI“.
In diesem Dokument stehen:
- was erledigt ist;
- was nur vorbereitet ist;
- was nur du entscheiden kannst;
- der Plan bis 14.01.2027.

Es gilt die Wertung: **Erledigt** heißt im Betrieb wirksam. **Vorbereitet** heißt Code und Tests sind vorhanden, aber nicht veröffentlicht oder nicht belegt.

## 1. Freigabe 2.61.0 – Durchführung

| Schritt | Ergebnis |
|---|---|
| PR #97 zusammengeführt | `07c27bd` auf `main` |
| Pages | `vivalink-management.github.io/vivalink-ai` liefert 2.61.0 (`sw.js` und `js/core.js` geprüft) |
| VL Test | Prüflauf: 1 neu, 7 geändert, 0 entfernt, 66 unverändert; **Symbole unverändert**, geschützte Dateien unberührt. Aktualisierung erfolgreich. |
| Live-Prüfung, Agent, KI-Schutz, Speichergrenze, Verwaltung | grün |
| Live-Prüfung Veröffentlichung | **rot**, siehe unten |
| Übungs-PRs, `KI_KORREKTUR_AUTO` | unverändert; nichts zusammengeführt, Schalter aus |

**Ursache für Rot bei „Live-Prüfung Veröffentlichung“:**
- Die Prüfung meldet jede fremde Adresse als Fehler.
- Seit 2.61 ruft die veröffentlichte App die **öffentliche GitHub-Schnittstelle** auf: nur lesend, nur die Prüfläufe dieses Repositorys, gedrosselt. Damit erkennt sie Fehler in Prüfläufen.
- Das ist so beabsichtigt: dokumentiert in `CHANGELOG.md` 2.61 und in der CSP erlaubt (`api.github.com`).
- Die Prüfung wurde in 2.61 nicht angepasst. Das war mein Versäumnis.
- Es ist kein Fehler der App und es wurden keine Daten übertragen. Die Abrufe enthalten keine Nutzerdaten.

**Korrektur in 2.62** (`tests/live-release.spec.mjs`):
- Erlaubt sind genau diese Abrufe: GET und die drei Pfadmuster der Prüfläufe.
- Jede andere fremde Adresse oder Methode bleibt ein Fehler.
- Neu ist eine Obergrenze für die Zahl der Abrufe.

`main` bleibt bis zum Ende der Blindtests unverändert. Die Korrektur wirkt deshalb erst mit 2.62.

## 2. Blindtests 2.61 (fester Stand `07c27bd`)
- **Plan** (`docs/BLINDTESTS-261.md`):

| Tag | Datum | Läufe |
|---|---|---|
| 1 | 31.12. | fehler-13, fehler-15 |
| 2 | 01.01. | fehler-14, fehler-16 |
| 3 | 02.01. | fehler-17, verbesserung-3 |
| 4 | 03.01. | Wiederholungen fehler-10, fehler-12 |
| 5 | 04.01. | Wiederholung fehler-7 |

- Die Wiederholungen werden getrennt bewertet, weil die KI diese Fälle schon kannte.
- **Grund für zwei Läufe je Tag:** das Tageskontingent von 6 Codeaufrufen. Am 30.12. war es bereits verbraucht.
- **Trennung:**
  - Die Läufe nutzen den Workflow auf `main`.
  - Die Entwicklung von 2.62 läuft ausschließlich auf `claude/vivalink-ai-audit-5jsxqp`.
  - Kein Merge vor dem Ende der Runde. Dadurch gibt es keine Port- oder Merge-Konflikte: die Läufe laufen in GitHub Actions, die Entwicklung lokal.
- Nichts an den laufenden Übungen wird nachträglich verändert. Die KI bekommt keine Lösungs- oder Abnahmeinformationen.

### Nachtrag: Können die Blindtests auf `07c27bd` festgeschrieben werden?
- **Nein, nicht ohne Änderung der Testbedingungen.**
  - `ki-korrektur.yml` läuft nur bei `github.ref == refs/heads/main` und checkt `github.sha` aus, also den jeweils neuesten Stand von `main`. Es gibt keinen Eingang für einen festen Commit.
  - Der kurzlebige Nachweis für den KI-Worker ist an den Zweig `main` und genau diese Workflow-Datei gebunden.
  - Ein Lauf auf einem anderen Zweig oder Tag wäre deshalb nur mit Änderungen am Workflow oder an der Vertrauensregel des KI-Workers möglich. Das wäre eine Veränderung der Bedingungen.
- **Folge:** 2.62 ändert `scripts/ki-korrektur.mjs`, also das Werkzeug der Blindtests. Eine Zusammenführung vor dem 04.01. würde die Runde verfälschen. **2.62 wird deshalb erst nach dem letzten Blindlauf zusammengeführt.**
- **Agent-Bereitstellung:** Auch sie läuft nur von `main` aus (`agent-bereitstellung.yml`). Das berichtigte Token-Datum wird deshalb unmittelbar nach der Zusammenführung von 2.62 bereitgestellt.
  - Seit der letzten Bereitstellung (`ab020dd`) ist der Agentencode auf `main` unverändert, Version 1.21.0.
  - Es ändert sich also nur das Datum.

## 3. Entwicklungsplan bis 14.01.2027

**Ziel:** Eine eigene KI, die Geschäftsarbeit und technische Wartung weitgehend selbst übernimmt und Claude-Aufgaben **ersetzt**. Nicht gemeint ist eine KI, die nur Claude beauftragt.

**Aufteilung:**
- 40 % eigene Programmierung und Selbstentwicklung
- 30 % geschäftliche Selbstständigkeit
- 20 % Ablösung von Claude
- 10 % Sicherheit und Zuverlässigkeit

| Zeitraum | Programmierung (40 %) | Geschäft (30 %) | Ablösung Claude (20 %) | Sicherheit (10 %) |
|---|---|---|---|---|
| 30.12.–04.01. | Blindtests auf 2.61; Selbstprüfung des Vorschlags und betroffene Tests (2.62, fertig) | Instagram: Bedarf selbst erkennen, eigene Entwürfe im Hintergrund, Qualitätsbewertung, Blindvergleich (2.62, fertig) | Ablösungsnachweis je Pflicht, 4 Wochen in Folge (2.62, fertig) | Live-Prüfung berichtigt; Token-Datum vorbereitet |
| 05.01.–07.01. | Auswertung der Blindtests; je wiederkehrendem Misserfolg eine Werkzeugverbesserung mit Negativtest | erste Blindurteile (deine 2–3 Bewertungen genügen); Wochenarbeit auf eigene Entwürfe umstellen, wenn die Qualität ausreicht | Wartung: „Fehler beheben“ über die eigene KI für echte Prüflauf-Fehler im Entwurfsmodus | Prüfung der Kontingente und Ressourcen |
| 08.01.–11.01. | Mehrdateien-Änderungen (fehler-7-Typ) mit Verankerung und betroffenen Tests; kleine Funktionen aus „Verbesserungspotenzial“ | Entscheidungsvorlagen und Wirkungsprüfung erledigter Maßnahmen | Inhalte: Ablösung der Claude-Wochenaufgabe vorbereiten, Abschalten nur nach 4 Wochen Nachweis und deiner Zustimmung | Sicherheitsprüfung aller neuen Pfade |
| 12.01.–14.01. | zweite Blindrunde mit neuen, zurückgehaltenen Fällen | Rückblick Geschäftsarbeit (erledigt / vorbereitet / vorgeschlagen getrennt) | Gesamtübersicht der Abhängigkeiten aktualisieren | Abschlussprüfung, Bericht |

**Ehrliche Erwartung bis 14.01.2027:**
- Eine **vollständig nachgewiesene** Ablösung einer Claude-Aufgabe ist bis dahin **nicht möglich**. Der Nachweis verlangt 4 Wochen in Folge, und das ist frühestens Ende Januar erreichbar.
- Erreichbar ist bis 14.01.:
  - „technisch ersetzt“ für Wartung (Tests, Version, Störung erkennen) und Inhalte (Entwürfe, Qualität);
  - messbare Blindtest-Ergebnisse.

## 4. Claude-Abhängigkeiten in vier Kategorien (30.12.2026)

Kategorien nach deiner Vorgabe:
- **Nachgewiesen:** vollständig ersetzt und im Betrieb nachgewiesen.
- **Technisch:** technisch ersetzt, aber noch nicht ausreichend getestet.
- **Teilweise:** teilweise ersetzt.
- **Nicht:** noch nicht ersetzt.

Die App zeigt den Stand der drei geplanten Claude-Aufgaben ab 2.62 laufend unter „Mehr › Autonomie › Ablösung der Claude-Aufgaben“ (`js/abloesung.js`).

### Die drei geplanten Claude-Aufgaben (bleiben alle eingeschaltet)

| Claude-Aufgabe | Pflicht | Ersatz durch | Kategorie | Was fehlt |
|---|---|---|---|---|
| Wartung (Mo) | volle Tests | GitHub Actions `tests.yml` (jede Änderung und nachts) | Technisch | Nachweis 4 Wochen in Folge (Zählung beginnt mit 2.62) |
| Wartung (Mo) | Versions- und Gesundheitsprüfung | Selbstdiagnose (2× täglich), Agent-Wächter (alle 3 h) | Technisch | wie oben |
| Wartung (Mo) | Fehler beheben (Korrekturzweig) | KI-Korrektur (Entwurfs-PR, nie Merge) | Teilweise | Blindtests: vollständig erfolgreich 2/6 in 2.60; automatischer Start (`KI_KORREKTUR_AUTO`) aus |
| Inhalte (Mo) | Instagram-Entwürfe | eigene KI im Hintergrund (2.62), Regel-Entwürfe | Technisch (2.62) | Veröffentlichung 2.62; Qualitätsvergleich und Blindurteile |
| Inhalte (Mo) | Wochenanalyse | Wochenbericht der App, Vorbericht des Agenten | Technisch | Nachweis 4 Wochen |
| Inhalte (Mo) | Aufgaben über das Postfach | Management-Lauf der App, Agent-Eingang | Teilweise | strategische Kampagnenideen weiterhin von Claude |
| Störung (4× täglich) | Störung erkennen | Agent-Gesundheitsprüfung, Selbstdiagnose | Nachgewiesen (Erkennung) | Abschalten der Claude-Aufgabe nur mit deiner Zustimmung |
| Störung (4× täglich) | Code-Korrektur bei Störung | KI-Korrektur | Teilweise | wie „Fehler beheben“ |
| Störung (4× täglich) | Agent-Aufträge (Recherche) | Recherche der eigenen KI | Nicht | Recherche ist aus (Abschnitt 6); ohne deine Zustimmung kein Ersatz |

### Weitere Abhängigkeiten (aus der festen Liste in `docs/ZIELBEWERTUNG.md`, 22 Aufgaben)

- **Nachgewiesen:**
  - Störungsprüfung
  - Überwachung von Webseite und App
  - Fristen
- **Technisch (nicht ausreichend getestet):**
  - Prüflauf-Fehler erkennen und einordnen (seit 2.61 veröffentlicht, Beobachtung läuft)
  - Instagram-Wochenanalyse
  - Lagebild
  - Finanzübersicht
  - Risiken
  - Berichte an den Gründer
- **Teilweise:**
  - Wartung
  - kleine Codefehler
  - Tests schreiben
  - Instagram-Entwürfe (2.62 hebt sie nach Veröffentlichung auf „Technisch“)
  - Marketingplanung
  - Entscheidungsvorlagen
  - Recherche
  - Kontrollabruf
- **Nicht:**
  - Fehler über mehrere Dateien
  - neue Funktionen
  - Entwicklungsplanung
  - Veröffentlichen (bewusst bei dir)

**Abgeschaltet wurde nichts.** Bisher hat keine Claude-Aufgabe den 4-Wochen-Nachweis.

## 5. Inhalt von 2.62.0 (Entwicklungszweig, nicht zusammengeführt)

### Instagram-Selbstständigkeit (§6)
- **Bedarf selbst erkennen** (`instaKiBedarf`): freie Planplätze der nächsten 10 Tage.
- **Entwürfe im Hintergrund** (`instaKiAuto`):
  - höchstens 1 Lauf je Tag;
  - nur mit vollständigem Markenprofil und eingeschalteter eigener KI;
  - nur Entwürfe, nie Veröffentlichung;
  - abschaltbar im Studio.
- **Qualitätsbewertung** (`instaQualitaet`, fest, ohne KI):
  - prüft Fakten, Platzhalter, Stil, Wiederholung (Ähnlichkeit ≥ 0,6 zu den Beiträgen der letzten 60 Tage) und Format;
  - weist den nötigen Nachbearbeitungsumfang aus (Wortänderungen gegenüber dem Original).
- **Vergleich je Herkunft** (eigene KI / Regeln / Claude) über 8 Wochen. Unter 4 Beiträgen je Herkunft steht ausdrücklich „nicht belastbar“.
- **Direkter Blindvergleich ohne Wartezeit** (`instaVergleichProbe`):
  - höchstens 1 Aufruf je 7 Tage;
  - schreibt zu einem Claude-Beitrag eine eigene Fassung;
  - zeigt beide Fassungen zufällig als A und B;
  - du urteilst A, B oder gleich;
  - die Fassungen werden nicht als Beiträge gespeichert.

### Ablösungsnachweis (§4)
- Je Claude-Aufgabe und Pflicht wird wöchentlich ein Beleg aus echten Daten erhoben: Prüfläufe, Selbstdiagnose, Entwürfe, Qualität, Wochenbericht.
- „Nachgewiesen“ gilt erst nach 4 Wochen in Folge ohne Lücke.
- Die App schaltet nie selbst ab. Sie zeigt nur „Abschalten möglich (deine Entscheidung)“.

### Programmierung (§8)
- **Selbstprüfung jedes KI-Vorschlags vor dem Testlauf** (`scripts/ki-selbstpruefung.mjs`, feste Regeln, keine KI):
  - Blockiert:
    - Debug-Ausgaben;
    - `debugger`;
    - `.only`, `skip` oder `fixme`;
    - entfernte Prüfungen und Tests;
    - Auslassungen wie „… unverändert“.
  - Nur ein Hinweis:
    - TODO;
    - Änderungen außerhalb der diagnostizierten Dateien;
    - Umfang über 160 Zeilen.
  - Wirkung: spart Testläufe und gibt der KI eine präzise, lösungsfreie Rückmeldung.
- **Betroffene Tests:**
  - Ermittelt die Funktionen, die der Vorschlag ändert, und führt zusätzlich die Testdateien aus, die sie aufrufen (höchstens 4, Node + iPhone).
  - Abnahmetests der Übung werden nie gewählt. Ihre Ausgabe gelangt nie zur KI.
  - Anlass: Blindtests 2.60. Vorschläge scheiterten erst spät oder brachen Aufrufer, die die gewählten Tests nicht abdeckten.

### Weitere Änderungen
- **Prüflauf-Erfolg je Workflow** (`ciLage().erfolg`). Grundlage für den Ablösungsnachweis.
- **Live-Prüfung berichtigt** (Abschnitt 1).
- **`KI_TOKEN_ABLAUF` vorbereitet** (Abschnitt 6).

## 6. Offene technische Punkte (§7, §11)

### Ablaufdatum des KI-Tokens
- Nach den vorhandenen Unterlagen ist der Fall geklärt:
  - Das **neue** KI-Token ist gültig bis **22.03.2027** (`docs/AUFTRAG-257.md`, Nachtrag 2: Probeläufe #18/#19 grün, altes Token gelöscht).
  - Der Wert `2027-01-10` in `server/agent-wrangler.toml` stammt vom gelöschten alten Token. Er erzeugt seit dem 11.12. eine **falsche** Ablauf-Erinnerung im Eingang.
- Im Repository ist das Datum auf `2027-03-22` berichtigt.
- **Wirksam erst mit einer Agent-Bereitstellung. Die nehme ich ohne deine Freigabe nicht vor.**
- Am Token selbst ändert sich nichts.

### Kontrollabruf bis 31.01.2027
- **Berichtigung (30.12.2026, abends):** Laut `docs/AUFTRAG-260.md` Abschnitt 11 ist der Kontrollabruf **bereits bis 31.01.2027 verlängert**. Die Kostenbremse von 100 Läufen pro Monat bleibt. Meine frühere Aussage „endet sonst am 31.12.“ war falsch.
- Prüfen kann ich das hier nicht: Der Ablauf liegt im privaten Repository, auf das diese Sitzung bewusst keinen Zugriff hat.
- Nachprüfen kann es eine Sitzung mit diesem Repository: Workflow des Kontrollabrufs öffnen, Enddatum (31.01.2027) und Kostenbremse ablesen, letzte Läufe ansehen.

### Internet-Recherche ist aus
- **Ursache:** Der Schalter `rechercheAktiv` ist bewusst aus.
- Einschalten würde eine **neue Datenübermittlung** an Wikidata, Eurostat, EZB und OpenStreetMap bedeuten. Übermittelt würden die Suchbegriffe, keine personenbezogenen Daten.
- Das darf nur mit deiner Zustimmung geschehen.
- Technisch vorhanden sind:
  - Quellenkatalog;
  - Zeitgrenzen;
  - Wiederholungen;
  - Zwischenspeicher;
  - Kennzeichnung als Daten;
  - Erkennung des eigenen Bedarfs.
- Ohne die Zustimmung ist keine Verbesserung der Zuverlässigkeit im Betrieb messbar. Die Tests laufen nur mit Attrappen.

## 7. Fortschrittsbewertung (§10)

### Woher die beiden Zahlenreihen kommen
- **93 / 74 / 32 %:** frühere Orientierungswerte ohne feste Rechenregel.
  - Ziel 1 enthielt dort implizit Programmier- und Entwicklungsfortschritt.
  - Jede neue Funktion hob deshalb Ziel 1, auch ohne belegte Nutzung.
- **71 / 77 / 34 %:** feste Rechenregel seit 2.60 (`docs/ZIELBEWERTUNG.md`):
  - Formel: 0,2·entwickelt + 0,3·aktiviert + 0,5·bestätigt.
  - Ziel 1 hat sechs Geschäftskriterien **ohne Programmierkriterium**.
  - Ziel 3 ist der Anteil der 22 Abhängigkeiten.
- **Warum Ziel 1 gesunken ist:** Weil Belege im Betrieb jetzt die Hälfte zählen, fällt es von 93 auf 71 %. Planung und Entscheidungen sind entwickelt, ihre regelmäßige Nutzung ist aber nicht belegt.
- **Warum Ziel 2 gestiegen ist:** Agent, Überwachung und Arbeit ohne eingeschaltete Geräte sind im Betrieb belegt. Deshalb steigt es von 74 auf 77 %.

### Objektiv und subjektiv getrennt
- **Objektiv** sind die Spalten E (Code und Tests vorhanden) und A (veröffentlicht oder eingeschaltet). Sie sind prüfbar.
- **Subjektiv** ist B, wo es auf einer Beobachtung beruht. Dafür sind zwei Fälle gekennzeichnet: „Nutzung durch den Gründer“ und „Wirkung“.
- Ab 2.62 liefert der Ablösungsnachweis für die Claude-Aufgaben **objektive** B-Belege (wöchentlich aus Prüfläufen und Daten).

### Stand 30.12.2026
- Die Werte bleiben **71 / 77 / 34 %**.
- 2.61 ist zwar veröffentlicht, aber noch keine Pflicht hat einen Beleg im Betrieb.
- 2.62 ist nicht veröffentlicht.
- Keine Schönrechnung.

## 8. Gebündelte Entscheidungen für dich
1. **Freigabe 2.62.0:** Merge und Veröffentlichung, frühestens nach dem Ende der Blindtests (04.01.).
2. **Agent-Bereitstellung** nur zur Berichtigung von `KI_TOKEN_ABLAUF`: beendet die falsche Erinnerung. Ohne Bereitstellung kommt die Erinnerung weiter, ist aber harmlos.
3. **Kontrollabruf:** laut 2.60-Bericht bereits bis 31.01.2027 verlängert; nur noch Nachprüfung in einer Sitzung mit dem privaten Repository.
4. **Recherche einschalten** (neue Datenübermittlung an vier öffentliche Quellen): ja oder nein.
5. **Blindurteile Instagram:** nach Veröffentlichung von 2.62 im Studio 2–3 Vergleiche bewerten. Das ist die einzige Grundlage für „gleichwertig zu Claude“.
6. **Stadtfeld und Nachfrage je Stadt** (Datenformat- bzw. Supabase-Änderung): weiterhin als eigene Aufträge.

## 9. Grenzen und Risiken
- **Echte Geräte:** Bestandene automatische Tests sind keine Garantie für echte Geräte. Der Hintergrundlauf der Instagram-Entwürfe ist in Chromium (Desktop und iPhone-Größe) getestet. Auf echtem iOS kann Safari Hintergrund-Timer drosseln. Dann läuft der Entwurf erst beim nächsten Öffnen. Das ist unkritisch, weil höchstens 1 Lauf je Tag stattfindet.
- **Qualitätsbewertung:** Sie ist regelbasiert und misst nur Formales und Wiederholung. Ob ein Text überzeugt, entscheidet erst dein Blindurteil.
- **Betroffene Tests:** Sie finden Aufrufer nur über den Funktionsnamen. Dynamische Aufrufe werden nicht erkannt. Die gewählten und die Abnahmetests laufen weiter wie bisher.
- **KI-Programmierung:** Sie bleibt der größte Engpass. 2.62 verbessert die Prüfung und Rückmeldung, nicht das Modell. Ob das reicht, zeigt erst die nächste Blindrunde.
