# VL Test ohne Claude aktualisieren – und was bei Veröffentlichungen noch an Claude hängt

**Stand 22.12.2026: aktiv.** Pages-Quelle „GitHub Actions“; Läufe #2 (`pruefen`) und #3 (`aktualisieren`) grün; VL Test 2.57.0 auf dem iPhone geprüft, Symbole unverändert. Node-24-Aktualisierung der Aktionen vorbereitet (Zweig `claude/node24-aktionen`).

Früherer Stand 21.12.2026 (2.54): **Ablauf installiert und im Modus `pruefen` erfolgreich gelaufen; `aktualisieren` noch nicht aktiv** (wartet auf die Umstellung der Pages-Quelle durch Sie, Schritt 2 in Abschnitt 4). Bisher aktualisiert Claude die Testversion „VL Test“ (Repository `vivalink-management/vivalink-ai-test`, nur künstliche Daten) von Hand. Dieser Weg macht das ohne Claude möglich, **ohne neues Secret und ohne Zugang über Repository-Grenzen hinweg**.

## 1. Prinzip: Das Test-Repository holt sich den Stand selbst
- `vivalink-ai` ist öffentlich. Jeder GitHub-Ablauf darf es deshalb **ohne Zugangsdaten lesen**.
- Der Ablauf liegt **im Test-Repository**. Er liest `main` von `vivalink-ai`, baut daraus die Testversion (`scripts/build-test.mjs`) und gleicht sie mit dem eigenen Inhalt ab (`scripts/vl-test-sync.mjs`).
- Geschrieben wird **nur ins eigene Repository**, mit dem automatischen, kurzlebigen `GITHUB_TOKEN` des Laufs. Dieses Token gilt nur für das Repository, in dem der Ablauf läuft, und nur für die Dauer des Laufs.
- **Kein Secret, kein persönliches Token, kein Deploy-Key.** Das frühere Konzept mit Deploy-Key entfällt.
- `vivalink-ai` bekommt dadurch keinerlei neue Rechte. Der Ablauf im Test-Repository kann `vivalink-ai` nicht verändern.

Vorlage des Ablaufs: `tools/vl-test/vl-test-aktualisieren.yml`. Sie ist in `vivalink-ai` bewusst **nicht** aktiv, weil sie unter `tools/` liegt und nicht unter `.github/workflows/`.

## 2. Was der Ablauf macht
**Start:** nur von Hand (`workflow_dispatch`), mit zwei Eingaben:
- `modus`: `pruefen` (Standard) oder `aktualisieren`;
- `quelle_ref`: `main` (Standard) oder eine vollständige Commit-Kennung. Sie wird nur angenommen, wenn sie **in `main` enthalten** ist; Entwicklungs- und Übungszweige sind damit ausgeschlossen.

**Job 1 „abgleich“** (Recht: nur `contents: write` auf das Test-Repository):
1. Eingaben prüfen.
2. Test-Repository und `vivalink-ai` auschecken, beide **ohne gespeicherte Zugangsdaten**.
3. Prüfen, dass der Stand in `main` von `vivalink-ai` liegt.
4. `npm ci --ignore-scripts`: Abhängigkeiten ohne Installationsskripte.
5. `npm run check:sensitive` (keine Geheimnisse, keine Unternehmenswerte), dann `node scripts/build-test.mjs`.
6. `scripts/vl-test-sync.mjs` mit dem gewählten Modus, siehe Abschnitt 3.
7. Nur bei `aktualisieren`:
   - Commit „VL Test x.y.z (künstliche Daten; Symbole unverändert; Quelle vivalink-ai@…)“;
   - Push auf `main`, **nie erzwungen**. Das Token wird nur für diesen einen Befehl übergeben.
8. Nur bei `aktualisieren`: Inhalt für GitHub Pages vorbereiten, ohne `.git` und `.github`.

**Job 2 „veroeffentlichen“** (nur bei `aktualisieren`; Rechte: `pages: write`, `id-token: write`): veröffentlicht den vorbereiteten Inhalt auf GitHub Pages. Dieser Job führt **keinen Code aus `vivalink-ai`** aus. Er erhält nur den fertigen Inhalt.

**Warum ein eigener Veröffentlichungsjob:**
- Laut GitHub-Dokumentation („About the GITHUB_TOKEN“, abgerufen über die Websuche am 18.12.2026) lösen Commits, die ein Ablauf mit dem `GITHUB_TOKEN` pusht, **keinen GitHub-Pages-Build** aus.
- Bei „Deploy from a branch“ würde die Seite deshalb nicht aktualisiert. Der Ablauf veröffentlicht darum selbst.
- Voraussetzung: einmalig die Pages-Quelle auf „GitHub Actions“ umstellen, siehe Abschnitt 4.
- Dass die Rechte `pages: write` und `id-token: write` dafür nötig sind, ist Stand der offiziellen Aktion `actions/deploy-pages`. Die Seiten von `docs.github.com` waren aus der Claude-Umgebung nicht direkt abrufbar.

## 3. Was der Abgleich darf und was nicht (`scripts/vl-test-sync.mjs`)
| Regel | Umsetzung |
|---|---|
| richtiges Ziel | `origin` muss genau `vivalink-management/vivalink-ai-test` sein; Zweig `main`; oberste Ebene der Arbeitskopie; keine offenen Änderungen. Sonst Abbruch (Code 3). |
| richtige Quelle | Der Build muss die Testversion sein: `VL_CHANNEL "test"` und Titel „Vivalink TEST“. Er muss vollständig sein und darf keine symbolischen Links enthalten. Sonst Abbruch (Code 2). |
| **Symbol bleibt unverändert** | Jede Symbol-Datei (`icon-*`, `favicon*`, `apple-touch*`, auch `brand/…icon…`) darf weder neu sein noch sich ändern oder fehlen. Dazu bleiben die Symbol-Angaben in `manifest.webmanifest` und die Symbol-Verweise in `index.html` gleich. Sonst Abbruch (Code 4). |
| geschützte Dateien | `.github/` (auch dieser Ablauf selbst), `CNAME`, `LICENSE`, `.gitignore`, `.gitattributes` werden nie verändert oder entfernt. Erzeugt der Build eine solche Datei, wird abgebrochen (Code 4). |
| README | Wird vom Build erzeugt (mit Quellstand) und normal aktualisiert, nicht geschützt. |
| Entfernen | Entfernt wird nur, was im Test-Repository in Git erfasst ist, vom Build nicht mehr erzeugt wird und nicht geschützt ist. Jede Datei einzeln, danach nur leer gewordene Verzeichnisse einzeln. **Kein rekursives Löschen.** |
| Umfang | Höchstens 200 Änderungen und 30 Entfernungen je Lauf. Sonst Abbruch (Code 5), damit ein fehlerhafter Build nicht fast alles entfernt. |
| erst planen, dann handeln | Der vollständige Plan wird **vor** jeder Änderung geprüft. Bei einem Abbruch ist nichts verändert. |
| `pruefen` | Zeigt nur den Plan (neu, geändert, entfernt, unverändert); ändert nichts. |
| `aktualisieren` | Kopiert, entfernt und merkt in Git vor; prüft danach, dass genau der Plan vorgemerkt ist. Commit und Push macht der Ablauf. |

Rückgabewerte: 0 in Ordnung (auch „nichts zu tun“), 1 unerwarteter Fehler, 2 Aufruf oder Quelle ungültig, 3 falsches Ziel, 4 Symbol- oder Schutzverletzung, 5 Obergrenze überschritten.

**Geprüft:**
- 7 automatische Tests mit temporären Git-Repositorys (`tests/vl-test-sync.spec.mjs`):
  - Plan ändert nichts;
  - genaue Kopier- und Entfernliste;
  - Symboländerungen in sechs Varianten abgelehnt;
  - falsches Ziel in neun Varianten abgelehnt;
  - verschachtelte Verzeichnisse ohne rekursives Löschen;
  - zweiter Lauf ohne Änderung;
  - Obergrenzen;
  - Prüfung der Ablaufvorlage.
- Probe gegen eine nur lesende Kopie des echten Test-Repositorys (18.12.2026, nichts übertragen): nur `README.md` (Quellstand) wäre geändert worden, 68 Dateien unverändert, Symbole identisch.

## Kurzanleitung Umstellung (Stand 2.55, vorbereitet – nicht umgestellt)
Die Umstellung nehmen nur Sie vor, ca. 5 Minuten. Claude stellt nicht um.

1. `vivalink-ai-test` → Settings → Pages → Source: **„GitHub Actions“**.
2. Actions → „VL Test aktualisieren …“ → Run workflow → **`pruefen`**.
   - Erwartet: „Nur geprüft – nichts verändert“ und „Symbole … unverändert“.
3. Gleicher Ablauf mit **`aktualisieren`**.
   - Erwartet: Job „veroeffentlichen“ grün.
   - Die Testadresse zeigt die neue Version.
   - Das Symbol ist unverändert.

Was dabei abgesichert ist:

| Punkt | Wie | Nachweis |
|---|---|---|
| richtige Veröffentlichung | Build aus `main`; Kanal „test“ und Titel „Vivalink TEST“ sind Pflicht | Prüflauf 50760411991 grün; die Veröffentlichung selbst erst beim ersten `aktualisieren` |
| Symbole unverändert | Symbol-Dateien, Manifest-Symbole und Verweise in `index.html` werden verglichen; bei Abweichung Abbruch (Code 4) | 6 Testvarianten; echter Prüflauf |
| keine Wirkung auf Produktion | schreibt nur ins Test-Repository (`GITHUB_TOKEN` gilt nur dort). `vivalink-ai`, die Kunden-App (Rork) und vivalink.me werden nicht berührt. | Aufbau des Ablaufs; Vorlagenprüfung in `tests/vl-test-sync.spec.mjs` |
| keine Produktivdaten | die Testversion enthält nur künstliche Daten; `check:sensitive` läuft vor dem Build | Build-Prüfung |
| keine Kosten | Actions und Pages sind für öffentliche Repositorys kostenlos; kein Secret, kein neuer Dienst | – |
| sicherer Rückweg | Pages-Quelle zurück auf „Deploy from a branch“, `main` / `(root)`. Der zuletzt veröffentlichte Stand bleibt bis dahin sichtbar. | einstellbar ohne Codeänderung |

Nicht automatisch prüfbar: die echte Pages-Veröffentlichung und dass iOS das Home-Bildschirm-Symbol beibehält. Beides belegt erst der erste Lauf `aktualisieren` mit anschließendem Blick aufs Gerät.

## 4. Einmalige Einrichtung im Test-Repository
Das ist eine einmalige Handlung. Claude kann sie mit Ihrer Zustimmung auch übernehmen, weil Änderungen am Test-Repository erlaubt sind. Die Umstellung der Pages-Quelle (Schritt 2) ist eine Einstellung und bleibt bei Ihnen.

**Stand 21.12.2026:** Schritt 1 und Schritt 4 sind erledigt (von Claude, Änderung nur im Test-Repository):
- Ablauf abgelegt: `vivalink-ai-test` Commit `8937652`.
- Lauf `pruefen` 50760411991 (21.12.2026): grün. Build aus `main` (`89e8dfe`), Abgleich „0 neu, 1 geändert, 0 entfernt, 69 unverändert“, „Nur geprüft – nichts verändert“, „Symbole der Testversion unverändert; geschützte Dateien (.github/, CNAME, LICENSE) unberührt“.
- **Offen (nur Sie):** Schritt 2 (Pages-Quelle „GitHub Actions“) und danach Schritt 5 (erster Lauf `aktualisieren`). Bis dahin aktualisiert Claude VL Test weiter wie bisher.

1. **Ablauf ablegen:** Inhalt von `tools/vl-test/vl-test-aktualisieren.yml` (aus `vivalink-ai`, Zweig `main`) im Repository `vivalink-ai-test` als `.github/workflows/vl-test-aktualisieren.yml` anlegen.
   - Im Browser: **Add file → Create new file**, Pfad eintippen, Inhalt einfügen, **Commit changes** auf `main`.
2. **Pages-Quelle umstellen:** `vivalink-ai-test` → **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.
   - Die Seite bleibt bis zum ersten Lauf auf dem letzten Stand.
   - GitHub legt dabei das Environment `github-pages` an. Es erlaubt nur `main`.
3. **Actions-Rechte prüfen:** **Settings → Actions → General → Workflow permissions**.
   - Die Voreinstellung „Read repository contents“ genügt: Der Ablauf fordert seine Rechte je Job selbst an.
   - Nicht nötig: „Allow GitHub Actions to create and approve pull requests“.
4. **Erster Lauf:** **Actions → „VL Test aktualisieren (aus vivalink-ai, ohne Secret)“ → Run workflow → Modus `pruefen`**.
   - Erwartet: Plan mit wenigen Änderungen und „Nur geprüft – nichts verändert“.
5. Danach **Modus `aktualisieren`**.
   - Erwartet: Commit im Test-Repository, Job „veroeffentlichen“ grün, die Testadresse zeigt die neue Version.
   - Das Symbol „VL Test“ bleibt unverändert.

**Rückweg:**
- Pages-Quelle wieder auf „Deploy from a branch“, `main` / `(root)` stellen. Dann gilt wieder der Weg über Claude.
- Ablaufdatei im Test-Repository löschen.
- Nichts davon berührt `vivalink-ai`.

**Wichtig nach der Umstellung:** Pushes ins Test-Repository allein veröffentlichen dann nichts mehr. Auch Claude aktualisiert VL Test danach über diesen Ablauf, nicht mehr durch direktes Hochladen.

## 5. Grenzen und Risiken
- **Verfügbarkeit:** Läuft nur, wenn GitHub Actions verfügbar ist. Für öffentliche Repositorys ist das kostenlos; es entstehen keine Kosten.
- **Inhalt aus `main`:** Was in `main` von `vivalink-ai` steht, wird zur Testversion. Schutz dagegen:
  - `main`-Schutz und Ihre Freigabe vor jedem Merge;
  - `check:sensitive` im Ablauf;
  - Übungs- und KI-Zweige sind ausgeschlossen (nur Stände aus `main`).
- **Ausgeführter Code:** Der Abgleich-Job führt Code aus `vivalink-ai` (`main`) aus. Er hat dabei Schreibrecht auf das Test-Repository, aber kein gespeichertes Token in der Arbeitskopie und kein Pages-Recht.
- **Symbole:** Ändert sich in `vivalink-ai` versehentlich ein Testsymbol, bricht der Ablauf ab. Das ist gewollt; ein neues Symbol bräuchte Ihre ausdrückliche Entscheidung.
- **Nicht geprüft:** Ein echter Lauf im Test-Repository hat noch nicht stattgefunden. Die Veröffentlichung über `deploy-pages` ist nur aus der Dokumentation bekannt; der erste Lauf `aktualisieren` ist der Nachweis.
- **Kein automatischer Start:** Der Ablauf startet nie von selbst. Ein späterer Zeitplan wäre möglich, bräuchte aber Ihre Freigabe.

## 6. Veröffentlichung und technische Aktualisierung: was hängt noch an Claude?
Stand 22.12.2026 (aktualisiert nach der Einrichtung durch den Gründer). „Ohne Claude möglich“ heißt: Sie oder ein Ablauf können es ohne Claude-Sitzung erledigen.

| Schritt | Heute | Ohne Claude möglich? | Was nötig ist | Risiko (ehrlich) |
|---|---|---|---|---|
| Versionsnummer erhöhen (`APP_VERSION`, `sw.js`, `package.json`, `?v=`) | Claude | **nein** | Codeänderung mit Tests; das gehört zur Entwicklung | Versionsabgleich wird automatisch geprüft (Tests); ohne Entwickler entsteht keine neue Version |
| Änderungsprotokoll (`CHANGELOG.md`) | Claude | **nein** | Text zur Änderung | gering; reine Dokumentation |
| Tests vor dem Merge (Chromium, WebKit, echter Worker) | GitHub Actions, automatisch | **ja** | nichts | Tests sind keine Garantie für echte Geräte |
| Merge in `main` | Claude nach Ihrer Freigabe | **ja**: Sie können den Pull Request selbst zusammenführen | Ihre Freigabe; `main`-Schutz bleibt | ohne Claude fehlt die Zusammenfassung der Prüfergebnisse; die Checks im Pull Request zeigen sie aber |
| App veröffentlichen (GitHub Pages, `vivalink-ai`) | automatisch nach dem Merge | **ja** | nichts | Pages-Störungen bei GitHub; Rückweg: vorherigen Stand zurückführen (Revert-Pull-Request) |
| Live-Prüfungen nach der Veröffentlichung (`live*.yml`) | automatisch beim Push auf `main`, sonst von Hand | **ja** | nichts | prüfen mit künstlichen Daten, nicht mit Ihrem Tresor |
| KI-Worker bereitstellen | Sie, über `ki-bereitstellung.yml` | **ja** (Probeläufe #18/#19 am 22.12.2026) | Ihre Freigabe im Environment; Token nur für `vivalink-ki`, gültig bis 22.03.2027 | Token-Erneuerung nur durch Sie |
| Hintergrund-Agent bereitstellen | Sie, über `agent-bereitstellung.yml` | **ja** (Probe #1 grün am 22.12.2026; erster Lauf `bereitstellen` steht aus) | Ihre Freigabe je Lauf; Token nur für `vivalink-agent`, gültig bis 22.03.2027 | bisheriges Claude-Token danach entbehrlich |
| VL Test aktualisieren | Sie, über den Ablauf im Test-Repository | **ja** (Läufe #2/#3 am 22.12.2026) | nichts; kein Secret | Symbol-Erhalt auf dem iPhone geprüft |
| Synchronisierungs-Worker (`vivalink-sync`) bereitstellen | Claude, selten | **nein** | eigenes Token und eigener Ablauf wären nötig; bewusst nicht vorbereitet | höchstes Datenrisiko; bleibt ein begleiteter Schritt |
| Datenbank-Änderungen (D1-Tabellen, Bindungen, Zeitplan) | Claude mit Freigabe | **nein** | gesonderte Freigabe; die Bereitstellungsabläufe verweigern das absichtlich | – |
| Abschlussprüfung (`scripts/systemstand.mjs`, Selbstdiagnose, Wächter) | teils automatisch (Selbstdiagnose 2× täglich, Wächter alle 3 Stunden) | **teilweise** | nichts | die vergleichende Gesamtbewertung und der Bericht kommen heute von Claude |
| Entwicklungsstand und Bericht (`docs/ENTWICKLUNGSSTAND.md`) | Claude | **nein** | – | reine Dokumentation |

**Kurz:**
- Ohne Claude laufen seit 22.12.2026: Tests, Merge (durch Sie), App-Veröffentlichung, Live-Prüfungen, KI-Worker-Bereitstellung, Agent-Bereitstellung (Probe belegt) und VL Test.
- Bei Claude bleiben neue Versionen selbst (Code, Tests, Versionsnummer, Änderungsprotokoll), Bereitstellungen mit Daten- oder Zeitplanänderung und die Berichte.
