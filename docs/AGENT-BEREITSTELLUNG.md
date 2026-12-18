# Hintergrund-Agent ohne Claude bereitstellen (Entwurf, ab Agent 1.16.0)

Stand 18.12.2026. **Vorbereitet, nicht aktiviert.** Der Ablauf `.github/workflows/agent-bereitstellung.yml` liegt im Repository. Er kann erst etwas bereitstellen, wenn Sie Environment und Secret anlegen. Bis dahin bricht `scripts/agent-bereitstellung.mjs` ohne Token vor jedem Cloudflare-Aufruf ab. Claude legt weder Environment noch Secret noch Token an.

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

## Einrichtung durch Sie (einmalig, ca. 10 Minuten)
1. **Environment anlegen:** GitHub → Repository `vivalink-ai` → Settings → Environments → „New environment“ → Name `agent-bereitstellung`.
   - „Required reviewers“: Sie selbst (Pflicht-Freigabe vor jedem Lauf).
   - „Deployment branches and tags“: nur `main`.
2. **Token anlegen** (Cloudflare → Konto → API-Tokens → kontoeigenes Token, „Account API Token“):
   - **Recht:** nur Worker-Skripte bearbeiten, und zwar **nur für den Worker `vivalink-agent`**. Das entspricht der granularen Worker-Auswahl, Rolle „Editor“, wie beim KI-Token (siehe `docs/CLOUDFLARE-KONTENTRENNUNG.md`).
   - **Keine weiteren Rechte:** keine D1-, Abrechnungs-, Token-, Mitglieder-, Zonen-/DNS-, Routen- oder Pages-Rechte.
   - **Ablaufdatum:** höchstens 92 Tage.
   - **Ehrlicher Hinweis:** Das klassische Recht „Account › Workers Scripts › Edit“ gilt für **alle** Worker des Kontos und lässt sich nicht auf ein Skript beschränken.
     - Ein solches Token besteht die Token-Prüfung in Schritt 3 **nicht**, weil es auch andere Worker sieht. Der Ablauf bricht dann ab.
     - Bietet das Dashboard die Auswahl einzelner Worker nicht an, bitte nicht ausweichen. Melden Sie sich: Ob ein kontoweites Token zulässig ist, entscheiden nur Sie. Dafür müsste die Prüfung bewusst geändert werden.
3. **Secret hinterlegen:** im Environment `agent-bereitstellung` → „Add environment secret“ → Name `CLOUDFLARE_AGENT_API_TOKEN` → Token einfügen.
   - Die Kontokennung kommt aus der vorhandenen Variable `CF_ACCOUNT_ID`, wie beim KI-Ablauf.
4. **Erster Lauf:** GitHub → Actions → „Hintergrund-Agent bereitstellen (geschützt)“ → „Run workflow“ → Zweig `main`, Modus **`probe`** → Freigabe im Environment bestätigen.
   - Erwartet: alle Schritte grün, „Probe bestanden (nichts hochgeladen)“.
5. **Erst danach**, und nur mit Ihrer Freigabe der jeweiligen Agent-Version: derselbe Ablauf im Modus `bereitstellen`.

**Widerruf jederzeit:** Secret im Environment löschen oder Token in Cloudflare widerrufen. Danach kann der Ablauf nichts mehr bereitstellen. Der Not-Aus des Agenten (App, `AGENT_AUS`) bleibt unabhängig davon erhalten.

## Grenzen
- **Zeitplan:** Eine Änderung des Zeitplans (`[triggers]`) übernimmt dieser Weg nicht. Der Ablauf bricht bei einer Abweichung ab. Eine Zeitplanänderung braucht eine eigene Freigabe.
- **Neue D1-Datenbank oder Bindung:** Eine neue Datenbank oder eine neue D1-Bindung kann nicht über diesen Weg angelegt werden.
- **Gesundheitsprüfung:** Sie bestätigt Dienst und Version. Ob der nächste Zeitplan-Lauf fehlerfrei arbeitet, zeigt sich erst nach höchstens 15 Minuten. Das Feld `ok` des Endpunkts wird gemeldet, entscheidet aber nicht über die Rückkehr.
- **Tests:** Automatische Tests mit nachgebildeter Cloudflare-API (`tests/agent-bereitstellung.spec.mjs`) sind keine Garantie für den echten Lauf. Der erste `probe`-Lauf ist der eigentliche Nachweis.

## VL Test ohne Claude (nur Konzept – kein Ablauf, kein Secret angelegt)
**Ziel:** Die Testversion „VL Test“ (Repository `vivalink-ai-test`) wird nach jeder Änderung auf `main` ohne Claude aktualisiert.

**Ablauf** `test-version.yml`, später, nach Ihrer Freigabe:
- **Auslöser:** `workflow_dispatch` und optional `push` auf `main`.
- **Rechte im eigenen Repository:** `permissions: contents: read`.
- **Schritte:**
  1. `npm ci --ignore-scripts`
  2. `npm run check:sensitive`
  3. `node scripts/build-test.mjs` → Inhalt von `dist-test/`
  4. Prüfen, dass `dist-test/` nur Demodaten enthält. Das VL-Test-Symbol bleibt unverändert.
  5. Übertragen in `vivalink-ai-test`:
     - per **Deploy-Key**: ein SSH-Schlüssel nur für dieses eine Repository, mit Schreibrecht;
     - der private Teil liegt als Secret, z. B. `VL_TEST_DEPLOY_KEY`, in einem eigenen Environment `vl-test`;
     - der öffentliche Teil liegt im Repository `vivalink-ai-test` unter Settings → Deploy keys („Allow write access“).
- **Warum ein Deploy-Key:**
  - Er gilt nur für `vivalink-ai-test` und erreicht weder `vivalink-ai` noch andere Repositories.
  - Er läuft nicht über ein persönliches Token mit weiten Rechten.
- **Schutz:**
  - Übertragen wird nur der Inhalt von `dist-test/`, als neuer Commit und ohne Force-Push.
  - Es gibt keinen Zugriff auf produktive Dienste. Die Testversion nutzt keine echten Daten.
- **Benötigt von Ihnen:**
  - Schlüsselpaar erzeugen oder erzeugen lassen;
  - Deploy-Key in `vivalink-ai-test` eintragen;
  - Secret im Environment hinterlegen.

  Bis dahin aktualisiert Claude die Testversion wie bisher.
