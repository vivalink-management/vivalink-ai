# Cloudflare: eigenes Konto für die Management AI? Analyse und Empfehlung

Stand 03.12.2026. Nur Bericht: **kein Umzug, keine Änderung an Workern, Datenbanken oder Einstellungen.** Die Entscheidung trifft der Gründer.

**Quellen.** Geprüft am 03.12.2026 über die Websuche, mit Snippets aus der Cloudflare-Dokumentation und dem Changelog. Die Seiten `developers.cloudflare.com` und `blog.cloudflare.com` sind aus der Claude-Umgebung nicht direkt abrufbar. Alle mit „(prüfen)“ markierten Punkte prüfe ich deshalb beim Anlegen des Tokens im Dashboard noch einmal.

## 0. Kurzfassung
**Neu seit September 2026:** Cloudflare bietet „granulare Worker-Rechte“. Ein **kontoeigenes Token** (Account API Token) lässt sich auf **namentlich ausgewählte Worker** beschränken, mit der Rolle „Editor“.
- **Editor darf** ausgewählte Worker ändern und bereitstellen.
- **Editor darf nicht** neue Worker anlegen oder Worker löschen.
- **Für die Bereitstellung** braucht ein solches Token keine Datenbankrechte.

Damit gibt es eine dritte Lösung, die es bei der Beschreibung in `docs/CLOUDFLARE-SICHERHEIT.md` noch nicht gab:

| Lösung | Webseite für das Token technisch unerreichbar? | Umzug nötig? | Kosten | Aufwand für Sie |
|---|---|---|---|---|
| **A: altes Token-Modell** („Workers Scripts · Edit“ + „D1 · Edit“ für das Konto) | **Nein.** Nur unsere Software und die Abläufe schützen die Webseite. | nein | 0 € | 5 Min. |
| **B: Token nur für die drei Management-Worker** (neu, empfohlen) | **Ja, durch Cloudflare durchgesetzt**, für Worker. Ohne Zonen-, Pages- und D1-Rechte | nein | 0 € | 5–10 Min. |
| **C: eigenes Cloudflare-Konto** (Kontentrennung) | **Ja, vollständig**: auch für alle anderen Dienste und künftige Fehler bei der Rechtevergabe | ja (Abschnitt 4) | 0 € | 20–30 Min. |

**Empfehlung:** Lösung **B** beim ohnehin fälligen neuen Token.
- Sie erreicht das Ziel „Token kann die Webseite nicht erreichen“ ohne Umzug, ohne Risiko für Synchronisierung und Daten und ohne Aufwand auf iPhone und iPad.
- **Lösung C nur, wenn** sich einer dieser Fälle im Dashboard zeigt:
  - die Worker-Auswahl wird im kostenlosen Tarif nicht angeboten,
  - `wrangler deploy` funktioniert mit dem beschränkten Token nicht,
  - Sie wollen eine vollständige Trennung aller Dienste, auch gegen künftige Fehlbedienung.
- **Reihenfolge, falls C:** **vor** der Google-Einrichtung umziehen, weil die Google-Rückrufadresse die Agent-Adresse enthält.

## 1. Vorteile gegenüber der heutigen Aufteilung
Heute liegen `vivalink-sync`, `vivalink-agent` und `vivalink-ki` im bestehenden Konto (`hidden-art-0326.workers.dev`).
- **Was heute schon gilt:** Ein Konto-Token mit „Workers Scripts · Edit“ könnte jeden Worker des Kontos ändern.
- **Was noch unbekannt ist:** Ob die Webseite `vivalink.me` überhaupt in diesem Konto als Worker oder Pages-Projekt läuft, kann ich von hier aus nicht prüfen; DNS-Abfragen sind gesperrt.

| Vorteil | B: beschränktes Token | C: eigenes Konto |
|---|---|---|
| Webseiten-Worker für das Token unerreichbar | ja (Cloudflare) | ja (Cloudflare) |
| Domain, DNS, Zonen, Pages unerreichbar | ja (Rechte nicht erteilt) | ja (anderes Konto) |
| Datenbanken der Webseite (falls vorhanden) unerreichbar | ja (kein D1-Recht im Token) | ja |
| Schutz auch, wenn später jemand versehentlich ein zu weites Token anlegt | nein | **ja**: ein Token des neuen Kontos sieht das alte nie |
| Getrennte Tageskontingente (Anfragen, KI) | nein | ja |
| Getrennte Audit-Protokolle | nein | ja |

## 2. Antworten auf Ihre Fragen

### 2.1 Risiken eines Umzugs (nur Lösung C)
1. **Neue Adressen.** Die neuen Worker laufen unter einer anderen `….workers.dev`-Adresse. App, Agent-Konfiguration und Live-Prüfungen brauchen sie.
   - Betroffen: `js/config.js`, `server/agent-wrangler.toml`, 15 Live-Testdateien.
   - Dazu kommt eine App-Version.
2. **Übergangsphase mit zwei Geräten.**
   - Das Risiko: Ein Gerät hat die neue App-Version, das andere noch nicht. Dann schreiben beide kurz auf verschiedene Server.
   - Kein Datenverlust: Beide Geräte behalten ihren vollständigen Stand. Die vorhandene, getestete Zusammenführung zweier Tresore gleicht nach dem Update verlustfrei ab.
   - Trotzdem ist das der heikelste Punkt. Deshalb gibt es einen eigenen Test (Abschnitt 4, Schritt 3).
3. **Daten kopieren.**
   - `vivalink-sync` enthält nur Prüfsummen und verschlüsselte Inhalte.
   - `vivalink-agent` enthält Aufgaben-Metadaten und Protokolle.
   - Die Kopie geht über `wrangler d1 export` und anschließenden Import. Unvollständig kopierte Daten fallen beim Abgleich mit dem alten Bestand auf.
4. **Geheimnisse neu setzen.** `AGENT_OWNER` und `KI_OWNER` sind nur Prüfsummen und lassen sich aus Ihrem Tresor neu ableiten. Sie müssen dafür nichts eingeben.
5. **Parallelbetrieb.** Bis etwa 07.12. sollte er nicht gestört werden. Ein Umzug danach ist sicherer.
6. **Neues Konto, frische Grenzen.**
   - Ein neues Konto beginnt ohne Vorgeschichte. Cloudflare nennt für das Anlegen weiterer kostenloser Konten bis zu 5 Konten (Changelog 08/2026).
   - Ihr Benutzerkonto erfüllt die Mindestdauer von 7 Tagen (prüfen).

### 2.2 Einmaliger Aufwand
| | B | C |
|---|---|---|
| Sie | Token anlegen und Worker auswählen: 5–10 Min. | Konto anlegen, Token anlegen, zwei Freigaben: 20–30 Min. |
| Claude | Anleitung anpassen (erledigt), nach der Bereitstellung prüfen | etwa 1 Arbeitstag: Adressen umstellen, Kopier- und Prüfskript, Tests, neue App-Version, Live-Prüfungen |
| iPhone / iPad | nichts | App-Update öffnen; **kein** neues Koppeln, wenn die Daten kopiert werden |

### 2.3 Bleiben Daten, Schlüssel, Einstellungen und Funktionen erhalten?
- **Schlüssel:** ja. Die Ende-zu-Ende-Schlüssel liegen nur auf Ihren Geräten und verlassen sie nie. Ein Umzug berührt sie nicht.
- **Synchronisierungsdaten:** ja, per Export und Import. Die Kopplung bleibt gültig, weil die Prüfsummen der Zugänge mitkopiert werden.
  - Fällt die Kopie aus, laden die Geräte ihren vollständigen Stand erneut hoch.
- **Agent-Aufgaben, Protokoll, Einstellungen:** ja, per Export und Import der Datenbank `vivalink-agent`. Die Einstellungen der App liegen ohnehin im Tresor.
- **KI-Funktionen:** ja. Die Modelle `llama-3.3-70b-instruct-fp8-fast` und `gemma-4-26b-a4b-it` gehören nicht zu den im Juli 2026 auf den Bezahltarif verschobenen Modellen. Die heutige Live-Prüfung KI-Schutz ist bestanden.
  - Im neuen Konto vor der Umstellung erneut prüfen.
- **Nicht übernommen wird** die Zeitreise-Wiederherstellung der alten Datenbanken (7 Tage im kostenlosen Tarif). Die alten Datenbanken bleiben aber unverändert bestehen.

### 2.4 Bleibt alles kostenlos?
- **Ja.** Zusätzliche kostenlose Konten sind ein offizielles Angebot von Cloudflare (Changelog 08/2026 und 09/2026). Die Grenzen gelten **je Konto**:
  - 100.000 Worker-Anfragen pro Tag,
  - 10.000 KI-Neuronen pro Tag,
  - D1-Kontingente.
- **Beim Überschreiten** antwortet der kostenlose Tarif mit Fehlern, nicht mit Kosten.
- **Ohne Zahlungsmittel** sind keine Kosten möglich.
- **Gilt für B und C.**

### 2.5 Auswirkung auf die Synchronisierung von iPhone und iPad
- **B:** keine.
- **C:**
  - Nach dem App-Update verbinden sich die Geräte mit dem neuen Server.
  - Nötig ist nur, die App auf beiden Geräten einmal zu öffnen.
  - Während der Umstellung kann die Synchronisierung kurz „nicht erreichbar“ melden. Die Daten bleiben lokal erhalten.

### 2.6 Auswirkung auf Agent und KI-Worker
- **B:** keine. Agent 1.1.0 wird wie geplant (nach Ihrer separaten Freigabe) in denselben Worker bereitgestellt.
  - Seine Tabellen legt er selbst an. Ein Datenbankrecht ist deshalb nicht nötig.
- **C:** Agent und KI ziehen gemeinsam mit der Synchronisierung um. Es ändert sich:
  - Die Adressen in der Agent-Konfiguration ändern sich (`SYNC_URL`, `KI_URL`).
  - Der Zeitplan alle 15 Minuten läuft im neuen Konto weiter.
  - Die Google-Rückrufadresse ändert sich. Deshalb gilt: **erst umziehen, dann Google einrichten.**

### 2.7 Stufenweiser Umzug mit sicherem Rückweg?
Ja, siehe Abschnitt 4. Die alten Worker und Datenbanken bleiben **unverändert** bestehen, bis Sie das Löschen ausdrücklich freigeben (frühestens 14 Tage nach der Umstellung). Der Rückweg heißt: vorherige App-Version wieder veröffentlichen. Die Geräte gleichen ihren Stand dann wieder mit dem alten Server ab.

### 2.8 Kann technisch ausgeschlossen werden, dass ein Token der Management AI die Webseite erreicht?
- **A (heutiges Modell):** nein.
- **B:** für Worker **ja, durch Cloudflare**. Die Webseite ist nur dann erreichbar, wenn sie selbst einer der drei ausgewählten Worker wäre; das ist sie nicht. Zonen, DNS, Domains, Pages und D1 sind ebenfalls ausgeschlossen, weil diese Rechte nicht erteilt werden. Prüfen beim Anlegen:
  - Gibt es die Auswahl „Specified Workers“ für kontoeigene Tokens im kostenlosen Tarif?
  - Funktioniert `wrangler deploy` damit?

  Falls eins davon nicht zutrifft, lege ich kein weiteres Token an, sondern melde mich bei Ihnen.
- **C:** **ja, vollständig**, wenn das Token im neuen Konto als kontoeigenes Token angelegt wird. Ein kontoeigenes Token gehört genau zu einem Konto.
  - Nicht verwenden: ein persönliches Token mit „alle Konten“. Damit würde die Trennung aufgehoben.
- **In jedem Fall gilt:** Claude erhält nie Ihr Cloudflare-Passwort und nie ein Token des Webseiten-Kontos. Gegen menschliche Fehlbedienung im Dashboard schützt keine technische Lösung.

### 2.9 Vereinbarkeit mit den Nutzungsbedingungen (zwei kostenlose Konten)
- **Erlaubt:** Cloudflare bietet das Anlegen weiterer kostenloser Konten seit August/September 2026 selbst im Dashboard an.
- **Verboten:** Die Self-Serve Subscription Agreement untersagt, Konten zu nutzen, um **Nutzungsgrenzen zu umgehen**. Ebenso untersagt ist das automatisierte Anlegen vieler Konten.
- **Bewertung:**
  - Ein zweites Konto **zur Sicherheitstrennung**, mit der Management AI vollständig in einem Konto, ist nach meinem Verständnis zulässig.
  - Das Aufteilen einer Anwendung auf mehrere Konten, um mehr kostenlose Kontingente zu erhalten, wäre unzulässig. Das ist hier **nicht** der Fall und nicht nötig: Unser Verbrauch liegt weit unter den Grenzen eines Kontos.
  - Eine verbindliche Rechtsauskunft ist das nicht.
- **Lösung B** wirft diese Frage gar nicht auf.

## 3. Empfehlung
1. **Jetzt: Lösung B.** Beim Anlegen des neuen Tokens statt „Workers Scripts · Edit“ für das ganze Konto die drei Worker namentlich auswählen. Rolle „Editor“, keine Datenbank-, Zonen-, Pages- oder Abrechnungsrechte, kurze Gültigkeit. Die Anleitung steht in `docs/EINRICHTUNG-EXTERN.md`, Abschnitt 1.
2. **Wenn B im Dashboard nicht angeboten wird oder nicht funktioniert:** Lösung C nach dem Plan unten, nach dem Parallelbetrieb und **vor** der Google-Einrichtung, nur mit Ihrer Freigabe.
3. Die Bereitstellungssperre (`scripts/check-deploy.mjs`) und die Prüfung vor und nach jeder Bereitstellung bleiben in jedem Fall bestehen.

## 4. Sicherer Umzugsplan (nur falls Lösung C gewählt wird; jeder Schritt einzeln freizugeben)
| Schritt | Wer | Was | Rückweg |
|---|---|---|---|
| 0 | Claude | Vorbereitung im Repository: Adressen zentral austauschbar, Kopier- und Vergleichsskript, Tests für die Übergangsphase (zwei Server, zwei Geräte, Zusammenführung). Keine Wirkung auf den Betrieb. | Zweig verwerfen |
| 1 | Sie | Neues kostenloses Konto anlegen (ohne Zahlungsmittel), kontoeigenes Token nur für dieses Konto (Workers Admin zum Anlegen, D1 Edit; keine Zonen), 7 Tage gültig. | Konto löschen |
| 2 | Claude, nach Freigabe | Im neuen Konto: zwei leere Datenbanken, drei Worker bereitstellen (Bereitstellungssperre angepasst auf das neue Konto), Prüfsummen-Geheimnisse setzen. **Altes Konto unverändert.** | neue Worker löschen |
| 3 | Claude | Daten kopieren (Export alt → Import neu); Vergleich von Anzahl und Prüfsummen; Live-Prüfungen gegen die neuen Adressen; Übergangstest mit zwei Geräten. | neue Daten verwerfen |
| 4 | Sie geben frei | App-Version mit neuen Adressen veröffentlichen; Geräte öffnen die App. Kurz vor der Umstellung erneut kopieren. | vorherige App-Version veröffentlichen |
| 5 | Claude | 14 Tage überwachen (Selbstdiagnose, Live-Prüfungen). Alte Worker bleiben lesbar als Rückweg. | wie 4 |
| 6 | Sie geben frei | Erst danach: altes Token löschen; alte Worker und Datenbanken löschen (Ihre Entscheidung, auch Weiterbestehen ist möglich). | – (endgültig) |
