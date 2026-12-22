# Hintergrund-Agent ohne Claude bereitstellen (Entwurf, ab Agent 1.16.0)

**Stand 22.12.2026: eingerichtet.** Environment, Secret und Variable sind angelegt; Probe #1 war vollständig grün (nur `vivalink-agent`, Zeitplan und Bindungen unverändert); das Token gilt bis 22.03.2027. Der erste Lauf `bereitstellen` steht aus (Agent 1.20.0). Das bisherige Claude-Token wird danach entbehrlich (`docs/AUFTRAG-257.md`, Nachtrag 2).

Früherer Stand 21.12.2026 (Token-Rechte geprüft 18.12. für 2.53; Erneuerung des KI-Tokens ergänzt in 2.54): **Vorbereitet, nicht aktiviert.** Der Ablauf `.github/workflows/agent-bereitstellung.yml` liegt im Repository. Er kann erst etwas bereitstellen, wenn Sie Environment und Secret anlegen. Bis dahin bricht `scripts/agent-bereitstellung.mjs` ohne Token vor jedem Cloudflare-Aufruf ab. Claude legt weder Environment noch Secret noch Token an.

Vorbild ist der geschützte Ablauf des KI-Workers (`ki-bereitstellung.yml`), der seit den Läufen #16 und #17 funktioniert.

## Was der Ablauf macht
1. Konfiguration prüfen: nur `vivalink-agent`, keine Routen, Domains oder fremden Datenbanken, Autonomiestufe höchstens 2 (`npm run check:deploy`).
2. Tests des Agenten und des Ablaufs selbst (ohne Zugang).
3. Token prüfen, nur lesend:
   - gültig, kontoeigen und befristet (höchstens 92 Tage);
   - erreicht **nur** `vivalink-agent`;
   - D1, Zonen/DNS, Pages, Abrechnung, Mitglieder und Tokens sind gesperrt.
4. Vorherige aktive Version festhalten (Rückkehrpunkt).
5. Mit der aktiven Version abgleichen:
   - Variablen und D1-Bindungen (`AGENT`, `DB`) – nichts darf verloren gehen oder auf eine andere Datenbank zeigen;
   - Zeitplan (alle 15 Minuten).

   Secrets wie `AGENT_OWNER` bleiben unberührt.
6. Neue Version hochladen (noch nicht aktiv), dann aktivieren.
7. Gesundheitsprüfung über `GET /v1/agent/health`: Dienst `vivalink-agent` mit der erwarteten Version.
8. Bei jedem Fehler nach dem Aktivieren: automatische Rückkehr zur festgehaltenen Version und erneute Prüfung.

**Modus `probe`** führt nur die Schritte 1–5 und einen Bündel-Test aus. Er lädt **nie** etwas hoch.

**Zusätzlicher Schutz in der Software:** Der Name `vivalink-agent` ist fest verdrahtet. Vor jedem Cloudflare-Aufruf und jedem `wrangler`-Befehl wird geprüft:
- dass nur dieser Worker und `agent-wrangler.toml` betroffen sind;
- dass kein ungeprüftes `deploy`, kein `delete`, `secret`, `d1` oder `triggers` vorkommt.

Das Token geht nur an `api.cloudflare.com`.

## Token nur für diesen einen Worker: geht das? (geprüft 18.12.2026)
**Antwort: Ja.** Cloudflare kann ein kontoeigenes Token technisch auf den einzelnen Worker `vivalink-agent` begrenzen. Ein kontoweites Token ist dafür **nicht** nötig. Die Token-Prüfung bleibt unverändert streng.

**Belegt aus offiziellen Quellen** (Cloudflare-Dokumentation „Workers roles and permissions“, `developers.cloudflare.com/workers/authorization/workers/`, und Changelog vom 15.09.2026 „Grant teammates and agents access to specific Workers“):
- Worker-Rollen gibt es in zwei Bereichen: für das ganze Workers-Produkt (alle Worker) **oder für einzelne, namentlich ausgewählte Worker**.
- Rollen: „Metadata Read-Only“, „Content Read-Only“, **„Editor“**, „Admin“.
- **Editor** darf bestehende Worker lesen, ändern, bereitstellen und umbenennen, einschließlich Programm, Einstellungen, **Zeitplänen, Versionen, Bereitstellungen** und Beobachtungsdaten.
- `wrangler versions upload` und `wrangler versions deploy` brauchen **Editor für diesen Worker**.
- Neue Worker anlegen oder Worker löschen braucht „Admin“ für das ganze Produkt. Das bekommt dieses Token nicht.
- Einzelne Worker lassen sich nur in **kontoeigenen Tokens** (Account API Tokens) auswählen, und nur Worker, die schon bestehen. wrangler nutzt die granularen Rechte nur mit einem kontoeigenen Token.

**Einschränkung der Quellenlage:** Die Seiten von `developers.cloudflare.com` waren aus der Claude-Umgebung nicht direkt abrufbar (Netzwerk gesperrt). Die Angaben stammen aus den Auszügen der Websuche vom 18.12.2026. Die genaue Beschriftung im Dashboard kann abweichen, etwa „Individual Workers“ oder „Specified Workers“.

**Nachprüfung 21.12.2026 (2.55, erneut über die Websuche; Seiten weiterhin nicht direkt abrufbar):** Die Aussagen gelten unverändert. Neu ausdrücklich dokumentiert:
- Kontoeigenes Token mit Bereich **„Specified Workers“** und Rolle: Manage Account → Account API Tokens. So heißt die Auswahl derzeit im Dashboard.
- **Editor** darf aktualisieren und bereitstellen, aber **nicht löschen**. Löschen braucht Admin.
- Eine Bereitstellung mit **D1-, KV- oder R2-Bindungen** braucht nur Editor für den Worker. Rechte an der Datenbank selbst sind nur für direkten Zugriff nötig; das Token erhält sie nicht, die Datenbank bleibt also gesperrt.
- **Routen und eigene Domains** zu ändern, bräuchte zusätzlich „Workers Routes Write“ für die Zone. Das erhält das Token nicht. Der Agent nutzt nur `workers.dev` (`workers_dev = true`), keine Route.
- wrangler nutzt die granularen Rechte nur mit einem kontoeigenen Token, nicht mit der OAuth-Anmeldung.

**Kurz-Prüfliste vor dem Anlegen (alle Punkte müssen zutreffen):**
1. nur ein Worker (`vivalink-agent`), Rolle Editor;
2. keine anderen Worker, keine Datenbank, keine Abrechnung, keine Domains/Zonen, keine Token-Verwaltung, kein Mitglieder-Recht;
3. Ablauf ≤ 92 Tage;
4. Secret nur im geschützten Environment `agent-bereitstellung`, mit persönlicher Freigabe je Lauf und nur `main`;
5. erster Lauf `probe`;
6. jede Bereitstellung mit Gesundheitsprüfung und automatischer Rückkehr.

Welche dieser Grenzen Cloudflare durchsetzt und welche nur die Software, steht in der Tabelle „Ausgeschlossen“ unten.

**Belegt aus diesem Repository (Praxis):**
- Das Token „twilight-paper-5357“ (04.12.2026) war kontoeigen und nur auf `vivalink-agent` begrenzt. Die Token-Prüfung hat es bestanden: In der Worker-Liste war nur dieser Worker sichtbar, alles andere war gesperrt.
- Mit solchen Einzel-Worker-Tokens hat Claude seit Agent 1.1.0 jede Agent-Version bereitgestellt. Verwendet wurden dieselben Befehle (`versions upload`, `versions deploy`, `-c agent-wrangler.toml`), ohne D1-Recht und ohne Ablehnung wegen fehlender Rechte.
- Der KI-Ablauf `ki-bereitstellung.yml` nutzt ein Token nur für `vivalink-ki`. Er bestand dieselbe Token-Prüfung (`scripts/pruefe-token.mjs`) und hat mit `wrangler@4.168.0` bereitgestellt: Läufe #10/#11 (16.12.2026) und #16/#17 (18.12.2026).

**Noch nicht praktisch belegt:** Das Lesen des Zeitplans (`…/schedules`) mit einem Einzel-Worker-Token.
- Laut Dokumentation gehört es zu „Editor“. Der KI-Ablauf liest aber keinen Zeitplan, deshalb lief dieser Aufruf noch nie mit einem solchen Token.
- Der erste Lauf im Modus `probe` belegt es.
- Scheitert er genau dort, bricht der Ablauf ab, bevor etwas hochgeladen wird. Dann bitte **kein** weiteres Recht hinzufügen, sondern Claude Bescheid geben.

## Benötigte Rechte: jeder Aufruf und sein Recht
Das Token bekommt **genau ein Recht:** Workers, Bereich **einzelner Worker `vivalink-agent`**, Rolle **Editor**. Kein zweites Recht, auch kein „Metadata Read-Only“ für das ganze Produkt.

Cloudflare schlägt in Beispielen vor, für das ganze Produkt zusätzlich „Metadata Read-Only“ zu vergeben. Das ist hier **ausdrücklich nicht** gewünscht: Dann wären die Namen und Einstellungen aller Worker sichtbar, auch die der Webseite. Die Token-Prüfung lehnt ein solches Token deshalb ab.

Alle Aufrufe von `scripts/agent-bereitstellung.mjs` und `scripts/pruefe-token.mjs`. Die Liste ist automatisch mit dem Programm abgeglichen (`tests/agent-bereitstellung.spec.mjs`): Ein neuer Aufruf ohne Eintrag hier lässt den Test scheitern.

| Schritt | Aufruf (nur GET an `api.cloudflare.com`, außer wrangler) | Recht | Erwartet mit dem Einzel-Worker-Token |
|---|---|---|---|
| Token gültig, befristet | `GET /accounts/{konto}/tokens/verify` | keines (jedes Token darf sich selbst prüfen) | erfolgreich, `active`, Ablaufdatum ≤ 92 Tage |
| nur falls die Kontoprüfung scheitert | `GET /user/tokens/verify` | keines | wird bei einem kontoeigenen Token nicht gebraucht; Erfolg hier heißt „benutzereigen“ und damit **abgelehnt** |
| Konto ermitteln, nur ohne `CF_ACCOUNT_ID` | `GET /accounts?per_page=5` | keines | wird nicht gebraucht: Die Variable `CF_ACCOUNT_ID` ist gesetzt |
| eigener Worker erreichbar; Bindungen und Variablen abgleichen | `GET /accounts/{konto}/workers/scripts/vivalink-agent/settings` | Editor (vivalink-agent) | erfolgreich |
| Rückkehrpunkt festhalten | `GET /accounts/{konto}/workers/scripts/vivalink-agent/deployments` | Editor (vivalink-agent) | erfolgreich |
| Zeitplan abgleichen | `GET /accounts/{konto}/workers/scripts/vivalink-agent/schedules` | Editor (vivalink-agent) | erfolgreich (laut Dokumentation; erster `probe`-Lauf ist der Nachweis) |
| fremde eigene Worker gesperrt | `GET /accounts/{konto}/workers/scripts/vivalink-sync/settings`, `GET /accounts/{konto}/workers/scripts/vivalink-ki/settings` | – | 401/403/404 |
| keine anderen Worker sichtbar | `GET /accounts/{konto}/workers/scripts` | – | nur `vivalink-agent` oder gesperrt |
| D1 gesperrt | `GET /accounts/{konto}/d1/database` | – | gesperrt oder leer |
| Zonen/DNS gesperrt | `GET /zones?per_page=5` | – | gesperrt oder leer |
| Pages gesperrt | `GET /accounts/{konto}/pages/projects` | – | gesperrt oder leer |
| Abrechnung gesperrt | `GET /accounts/{konto}/subscriptions` | – | gesperrt oder leer |
| Mitglieder gesperrt | `GET /accounts/{konto}/members` | – | gesperrt oder leer |
| Token-Verwaltung gesperrt | `GET /accounts/{konto}/tokens` | – | gesperrt oder leer |
| Worker-Domains gesperrt | `GET /accounts/{konto}/workers/domains` | – | gesperrt oder leer |
| Probe: Bündel bauen | `wrangler deploy -c agent-wrangler.toml --dry-run` | keines (baut nur lokal, kein Hochladen) | erfolgreich |
| neue Version hochladen (inaktiv) | `wrangler versions upload -c agent-wrangler.toml` | Editor (vivalink-agent) | erfolgreich |
| aktivieren | `wrangler versions deploy <neu>@100% -c agent-wrangler.toml` | Editor (vivalink-agent) | erfolgreich |
| Gesundheitsprüfung | `GET https://vivalink-agent.…workers.dev/v1/agent/health` | **kein Token** (öffentlich) | Dienst `vivalink-agent`, erwartete Version |
| automatische Rückkehr | `wrangler versions deploy <vorher>@100% -c agent-wrangler.toml` | Editor (vivalink-agent) | erfolgreich |

**wrangler im Einzelnen:**
- wrangler erhält die Kontokennung immer als `CLOUDFLARE_ACCOUNT_ID`. Ohne sie würde wrangler versuchen, das Konto über die Mitgliedschaften des Benutzers zu ermitteln. Das ist ein Benutzerrecht, das ein kontoeigenes Token nicht hat.
  - Einordnung: Das ist mein Kenntnisstand über wrangler, nicht offiziell nachgelesen.
  - Praktisch belegt ist nur: Mit gesetzter Kennung brauchten dieselben Befehle mit `wrangler@4.168.0` im KI-Ablauf und bei Claudes Agent-Bereitstellungen kein weiteres Recht.
- Welche Unteraufrufe wrangler bei `versions upload` und `versions deploy` intern macht, ist nicht Punkt für Punkt geprüft; der Quellcode von wrangler wurde nicht durchgesehen.
  - Laut Dokumentation genügt Editor für den Worker.
  - Praktisch belegt durch die bisherigen Bereitstellungen, siehe oben.
- **D1-Bindungen** (`AGENT`, `DB`) werden beim Hochladen nur aus der Konfiguration übernommen. Dafür war bisher kein D1-Recht nötig (Agent 1.2.0 und alle späteren Versionen).

**Gesundheitsprüfung und Rückkehr mit diesem Recht:**
- Die Gesundheitsprüfung ist öffentlich und braucht kein Token.
- Die automatische Rückkehr ist ein weiteres `versions deploy` auf die festgehaltene Version. Dafür genügt dasselbe Editor-Recht.
- Der Rückkehrpunkt wird über `…/deployments` gelesen, ebenfalls Editor.
- Fallen Token oder Cloudflare-API aus, bleiben zwei Wege: Rückkehr im Cloudflare-Dashboard (Worker › Deployments) oder Not-Aus in der App.

**Ausgeschlossen, und wo das durchgesetzt wird:**

| Bereich | Durch Cloudflare (Token ohne dieses Recht) | Zusätzlich durch diese Software |
|---|---|---|
| D1-Datenbanken (Inhalte, Abfragen, Export) | ja | Token-Prüfung verlangt „D1 gesperrt“; `nurAgent` verbietet `wrangler d1`; `check:deploy` verbietet fremde Datenbanken |
| andere Worker (`vivalink-sync`, `vivalink-ki`, Webseite) | ja (nur `vivalink-agent` ausgewählt) | Token-Prüfung verlangt „nicht erreichbar“ und „keine anderen Worker sichtbar“; `nurAgent` lässt nur Pfade mit `vivalink-agent` und nur `-c agent-wrangler.toml` zu (kein `--name`, kein `--config`) |
| Worker anlegen oder löschen | ja (dafür wäre Admin nötig) | `nurAgent` verbietet `delete`; ein ungeprüftes `deploy` ist nur als Trockenlauf erlaubt |
| Domains, Zonen, DNS, Routen | ja | Token-Prüfung (Zonen, Worker-Domains gesperrt); `nurAgent` verbietet `route`, `routes`, `domains`; `check:deploy` verbietet Routen und eigene Domains in der Konfiguration |
| Pages (Webseiten) | ja | Token-Prüfung; `nurAgent` verbietet `pages` |
| Abrechnung, Mitglieder, Token-Verwaltung | ja | Token-Prüfung verlangt „gesperrt“ |
| Worker-Secrets ändern | nein: Editor darf Einstellungen ändern | `nurAgent` verbietet `wrangler secret`; der Ablauf ruft nur GET auf. Das bleibt eine Schutzmaßnahme der Software, nicht von Cloudflare. |
| Zeitplan ändern | nein: Editor darf Zeitpläne ändern | `nurAgent` verbietet `triggers`; bei abweichendem Zeitplan wird abgebrochen |
| Token an andere Hosts | – | `cfGetFuer` und `nurCloudflare` senden das Token nur an `api.cloudflare.com` |

## Einrichtung durch Sie (einmalig, ca. 10–15 Minuten)
**Schritt 1: Environment anlegen** (GitHub, am Computer):
1. GitHub → Repository `vivalink-ai` → **Settings** → **Environments** → **New environment**.
2. Name: `agent-bereitstellung` → **Configure environment**.
3. **Required reviewers** anhaken → sich selbst eintragen → **Save protection rules**.
4. **Deployment branches and tags** → **Selected branches and tags** → **Add deployment branch or tag rule** → `main`.

**Schritt 2: Token anlegen** (Cloudflare, am Computer):
1. dash.cloudflare.com → Konto wählen → **Manage Account** → **Account API Tokens** → **Create Token** → **Custom token** („Get started“).
   - Wichtig: Es muss ein **kontoeigenes** Token sein (Account API Token), nicht ein Token unter „My Profile › API Tokens“.
2. **Token name:** `vivalink-agent-ablauf`.
3. **Permissions:** genau **eine** Zeile.
   - Bereich **Workers**, Auswahl **einzelne Worker** („Individual Workers“ bzw. „Specified Workers“, je nach Beschriftung) → nur **`vivalink-agent`** → Rolle **Editor**.
   - Keine weitere Zeile, auch nicht „Account Settings · Read“ oder „Metadata Read-Only“ für alle Worker.
4. **Client IP Address Filtering:** leer lassen.
   - Die Läufe von GitHub Actions haben wechselnde Adressen.
5. **TTL:** Enddatum höchstens **92 Tage** ab heute.
   - Die Token-Prüfung lehnt ein Token ohne Ablaufdatum oder mit längerer Laufzeit ab.
6. **Continue to summary** → prüfen, dass genau „vivalink-agent – Editor“ dasteht → **Create Token** → Wert kopieren.
   - Er wird nur einmal angezeigt.
   - Nicht in Chat, E-Mail oder Dateien einfügen.
7. **Falls die Auswahl einzelner Worker fehlt** oder Cloudflare ein zusätzliches Recht verlangt: **kein Token anlegen**, nichts erweitern, Claude Bescheid geben.

**Schritt 3: Secret hinterlegen** (GitHub):
- Environment `agent-bereitstellung` → **Environment secrets** → **Add environment secret**.
- Name `CLOUDFLARE_AGENT_API_TOKEN`, Wert einfügen, speichern.
- Die Kontokennung kommt aus der Variable `CF_ACCOUNT_ID`, wie beim KI-Ablauf. Sie ist kein Geheimnis.
- Ob sie für das ganze Repository oder nur im Environment `ki-bereitstellung` angelegt ist, ist von hier aus nicht sichtbar. Prüfen: Settings → Secrets and variables → Actions → Reiter **Variables**.
- Steht sie dort nicht unter „Repository variables“: im Environment `agent-bereitstellung` → **Add environment variable** → Name `CF_ACCOUNT_ID`, Wert = Account ID (rechts auf der Kontoübersicht in Cloudflare).
- Fehlt sie, bricht der Ablauf beim Schritt „Konto ermittelt“ ab. Dabei wird nichts verändert.

**Schritt 4: Erster Lauf immer `probe`:**
1. GitHub → **Actions** → „Hintergrund-Agent bereitstellen (geschützt)“ → **Run workflow**.
2. Zweig `main`, Modus **`probe`** → **Run workflow** → im Lauf **Review deployments** → `agent-bereitstellung` anhaken → **Approve and deploy**.
3. Erwartet: alle Schritte grün, darunter „Token-Berechtigungen (nur vivalink-agent …)“ und „Zeitplan unverändert“, am Ende „Probe bestanden (nichts hochgeladen)“.
4. Scheitert die Token-Prüfung oder der Zeitplan-Schritt: nichts ändern, Claude die Schrittliste nennen. Sie enthält keine Geheimnisse.

**Schritt 5:** Erst danach, und nur mit Ihrer Freigabe der jeweiligen Agent-Version: derselbe Ablauf im Modus `bereitstellen`.

**Widerruf und Erneuerung:**
- **Sofort sperren:** Cloudflare → Manage Account → Account API Tokens → beim Token **⋯** → **Delete** (Roll erzeugt nur einen neuen Wert).
  - Zusätzlich oder alternativ: GitHub → Environment `agent-bereitstellung` → Secret löschen.
  - Danach kann der Ablauf nichts mehr bereitstellen. Er bricht vor jedem Cloudflare-Aufruf ab.
- **Vor Ablauf (≤ 92 Tage):** ein neues Token nach Schritt 2 anlegen und das Secret überschreiben, dann wieder zuerst `probe`.
- Der Not-Aus des Agenten (App, `AGENT_AUS`) bleibt unabhängig davon erhalten.

## KI-Token vor dem 10.01.2027 erneuern (ab 2.54, nur durch Sie)
Das Token des KI-Ablaufs (`ki-bereitstellung.yml`, Secret `CLOUDFLARE_KI_API_TOKEN` im Environment `ki-bereitstellung`) läuft am **10.01.2027** ab. Danach kann der KI-Worker nicht mehr ohne Claude bereitgestellt werden; der **laufende** KI-Worker arbeitet weiter (das Token wird nur zum Bereitstellen gebraucht). Empfohlener Zeitpunkt: zwischen 27.12.2026 und 08.01.2027, ca. 10 Minuten.
1. Cloudflare → Manage Account → **Account API Tokens** → **Create Token** → **Custom token**.
2. Name z. B. `vivalink-ki-ablauf-2027`. **Permissions:** genau eine Zeile – Workers, **einzelne Worker** → nur **`vivalink-ki`** → Rolle **Editor**. Keine weitere Zeile.
3. **TTL:** Enddatum höchstens 92 Tage ab heute (die Token-Prüfung lehnt längere Laufzeiten ab). **IP-Filter:** leer.
4. **Create Token** → Wert kopieren (nur einmal sichtbar; nicht in Chat, E-Mail oder Dateien).
5. GitHub → Settings → Environments → `ki-bereitstellung` → Environment secrets → `CLOUDFLARE_KI_API_TOKEN` → **Update** → neuen Wert einfügen.
6. GitHub → Actions → „KI-Worker bereitstellen“ → **Run workflow** → Modus **`probe`** → Freigabe im Environment erteilen. Erwartet: alle Schritte grün, Token-Prüfung „nur vivalink-ki“, Ablaufdatum neu. Es wird nichts hochgeladen.
7. Erst nach grüner Probe: altes Token in Cloudflare löschen (⋯ → **Delete**).
8. Scheitert die Probe: nichts erweitern, altes Token noch nicht löschen, Claude die Schrittliste nennen (enthält keine Geheimnisse).

Was Claude und die Management AI dabei **nicht** tun: kein Token anlegen, erneuern oder erweitern, kein Secret setzen. Die App erinnert 30 Tage vor dem Ablauf im Eingang (seit 2.48).

## Grenzen
- **Zeitplan:** Eine Änderung des Zeitplans (`[triggers]`) übernimmt dieser Weg nicht. Der Ablauf bricht bei einer Abweichung ab. Eine Zeitplanänderung braucht eine eigene Freigabe.
- **Neue D1-Datenbank oder Bindung:** Eine neue Datenbank oder eine neue D1-Bindung kann nicht über diesen Weg angelegt werden.
- **Gesundheitsprüfung:** Sie bestätigt Dienst und Version. Ob der nächste Zeitplan-Lauf fehlerfrei arbeitet, zeigt sich erst nach höchstens 15 Minuten. Das Feld `ok` des Endpunkts wird gemeldet, entscheidet aber nicht über die Rückkehr.
- **Tests:** Automatische Tests mit nachgebildeter Cloudflare-API (`tests/agent-bereitstellung.spec.mjs`) sind keine Garantie für den echten Lauf. Der erste `probe`-Lauf ist der eigentliche Nachweis.

## VL Test ohne Claude
Das frühere Konzept mit Deploy-Key und Secret ist ersetzt. Der neue Weg braucht **kein Secret**: Das Test-Repository holt sich den öffentlichen Stand von `main` selbst. Anleitung: `docs/VL-TEST-OHNE-CLAUDE.md`.
