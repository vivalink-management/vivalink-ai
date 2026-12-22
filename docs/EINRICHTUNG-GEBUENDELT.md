# Gebündelte Einrichtung durch den Gründer (Stand 2.57, 22.12.2026 – geprüft, Reihenfolge unverändert)

> **✅ Alle sieben Schritte am 22.12.2026 erledigt** (Angaben des Gründers):
> - Tarif: Workers Free, ohne Zahlungsmittel.
> - Tokens: KI- und Agent-Token bis 22.03.2027; KI-Probeläufe #18/#19 grün, altes KI-Token gelöscht.
> - Agent: Environment `agent-bereitstellung` mit Secret und Variable eingerichtet, Probe #1 grün.
> - VL Test: Pages-Quelle „GitHub Actions“, Läufe #2/#3 grün, auf dem iPhone geprüft.
>
> Offen sind nur noch:
> - der erste echte Lauf `bereitstellen` (Agent 1.20.0);
> - danach das Löschen des bisherigen Agent-Tokens aus der Claude-Umgebung.
>
> Einzelheiten: `docs/AUFTRAG-257.md`, Nachtrag 2. **Nächste Token-Erneuerung: vor dem 22.03.2027.**

**Zweck:** Alle sieben noch offenen Einstellungen auf einer Seite, damit Sie sie in einer Sitzung am Computer erledigen können (ca. 35–45 Minuten).

**Was Claude und die Management AI dabei nicht tun:**
- keine Tokens, Secrets oder Berechtigungen anlegen, erneuern oder erweitern;
- keine Einstellungen umstellen.

**Für jeden Schritt gilt:**
- Jeder Schritt ist einzeln widerrufbar.
- Erscheint etwas anders als beschrieben: nichts erweitern, den Schritt abbrechen und Claude die Schrittliste des Laufs nennen. Sie enthält keine Geheimnisse.

Ausführliche Fassungen:
- `docs/AGENT-BEREITSTELLUNG.md` (Schritte 1–4 und 7)
- `docs/VL-TEST-OHNE-CLAUDE.md` (Schritte 5 und 6)

## Reihenfolge

| # | Wo | Was | Dauer | Ergebnis |
|---|---|---|---|---|
| 1 | Cloudflare | Kontoeigenes Token nur für den Worker `vivalink-agent`, Rolle **Editor**, Ablauf ≤ 92 Tage | 5 min | Token-Wert (nur einmal sichtbar) |
| 2 | GitHub `vivalink-ai` | Environment `agent-bereitstellung`: Sie selbst als Prüfer, nur Zweig `main` | 3 min | geschützte Umgebung |
| 3 | GitHub `vivalink-ai` | Secret `CLOUDFLARE_AGENT_API_TOKEN` im Environment; `CF_ACCOUNT_ID` prüfen | 3 min | Secret hinterlegt |
| 4 | GitHub Actions | „Hintergrund-Agent bereitstellen (geschützt)“ → Modus **`probe`** → Freigabe | 5 min | Probe grün, nichts hochgeladen |
| 5 | GitHub `vivalink-ai-test` | Settings → Pages → Source **„GitHub Actions“** | 1 min | Quelle umgestellt |
| 6 | GitHub Actions (Test-Repository) | „VL Test aktualisieren“ → **`pruefen`**, danach **`aktualisieren`** | 5 min | Testversion ohne Claude veröffentlicht, Symbole unverändert |
| 7 | Cloudflare + GitHub | KI-Token **vor dem 10.01.2027** erneuern: nur `vivalink-ki`, Editor; Secret `CLOUDFLARE_KI_API_TOKEN` überschreiben; Probe; altes Token löschen | 10 min | KI-Bereitstellung bleibt ohne Claude möglich |

**Schritt 1 und 7 lassen sich in einem Durchgang erledigen.** Sie legen zwei getrennte Tokens im selben Menü an (Manage Account → Account API Tokens → Create Token → Custom token). Jedes Token enthält genau eine Zeile: Workers → einzelne Worker („Specified Workers“) → ein Worker → Editor.

Bitte die beiden Tokens nie zusammenlegen. Ein gemeinsames Token wäre breiter, als nötig ist.

## Kurzprüfung je Schritt (ab 2.57): woran Sie erkennen, dass es stimmt

| # | Richtig, wenn … | Sofort abbrechen, wenn … |
|---|---|---|
| 1 | Die Token-Übersicht zeigt **eine** Zeile „Workers Scripts“ (oder „Workers“) mit genau `vivalink-agent` und ein Ablaufdatum ≤ 92 Tage. | Cloudflare bietet für die Rolle nur „All Workers“ oder „All accounts“ an – dann **kein** breiteres Token anlegen, sondern Claude Bescheid geben. |
| 2 | Unter Settings → Environments → `agent-bereitstellung` stehen „Required reviewers: Sie“ und „Deployment branches: main“. | Ein zweiter Prüfer oder „All branches“ ist eingetragen. |
| 3 | Das Secret erscheint **nur** im Environment, nicht unter „Repository secrets“. | Sie haben es versehentlich als Repository-Secret angelegt → dort löschen, im Environment neu anlegen. |
| 4 | Der Lauf wartet zuerst auf „Review deployments“; nach Ihrer Freigabe endet `probe` grün mit „nichts hochgeladen“. | Der Lauf startet ohne Ihre Freigabe – dann ist Schritt 2 unvollständig. |
| 5 | Settings → Pages zeigt „Source: GitHub Actions“. | – (rein umstellbar, jederzeit zurück) |
| 6 | `pruefen` meldet „Symbole unverändert“ und nur geänderte Dateien; danach zeigt die Testversion die aktuelle Versionsnummer. | `pruefen` meldet gelöschte Dateien oder geänderte Symbole – dann **nicht** `aktualisieren` starten. |
| 7 | Probe mit dem neuen KI-Token grün; danach das alte Token in Cloudflare löschen. | Die Probe scheitert – altes Token noch nicht löschen (es gilt bis 10.01.2027). |

## Technische Begrenzung – was wirklich durchgesetzt wird

| Grenze | durchgesetzt von | geprüft |
|---|---|---|
| Token gilt nur für einen Worker; kein Löschen, keine Datenbank, keine Domains, keine Abrechnung | **Cloudflare** (Rolle Editor, Bereich „Specified Workers“) | Cloudflare-Dokumentation (erneut nachgesehen am 21.12.2026); in der Praxis belegt mit früheren Einzel-Worker-Tokens (seit Agent 1.1.0 und `ki-bereitstellung`, Läufe #10/#11 und #16/#17) |
| Kein Token ohne Ablaufdatum oder mit mehr als 92 Tagen; im Konto ist nur dieser eine Worker sichtbar | **Software** (`scripts/pruefe-token.mjs`, Abbruch vor jedem Hochladen) | `tests/token-pruefung.spec.mjs`, `tests/agent-bereitstellung.spec.mjs` |
| Lauf nur von `main`, nur nach Ihrer persönlichen Freigabe | **GitHub** (Environment-Schutzregeln aus Schritt 2) | erst nach Schritt 2 wirksam; Nachweis: Lauf wartet auf „Review deployments“ |
| Zeitplan unverändert, Gesundheitsprüfung, automatische Rückkehr zur Vorversion | **Software** (Ablauf `agent-bereitstellung.yml`) | Tests mit nachgebildeter Cloudflare-API. **Der echte Nachweis ist der erste `probe`-Lauf (Schritt 4).** |
| VL Test schreibt nur ins Test-Repository; Symbole unverändert, sonst Abbruch | **GitHub** (`GITHUB_TOKEN` gilt nur dort) und **Software** (Symbolvergleich) | Prüflauf 50760411991 grün; Veröffentlichung erst mit Schritt 6 |

**Grenzen, die kein Token durchsetzt, sondern nur der Programmcode** (ab 2.57 ausdrücklich aufgeführt; jede ist getestet, aber ein Token mit denselben Rechten könnte sie technisch umgehen, wenn jemand anderer Code bereitstellt – deshalb bleibt die Bereitstellung an Ihre Freigabe gebunden):

| Grenze | Stelle im Code |
|---|---|
| KI: höchstens 6 Aufrufe und 2400 Neuronen je UTC-Tag (unter der kostenlosen Workers-AI-Tagesmenge) | `server/ki-core.mjs` (`CODE.budget`, `aufrufeJeTag`) |
| Korrekturlauf: höchstens 2 Versuche und 3 KI-Aufrufe je Lauf, nur Entwurfs-PR, nie Zusammenführen | `scripts/ki-reparatur.mjs` (`GRENZEN`), Ablauf `ki-korrektur.yml` |
| Kein automatischer täglicher Korrekturlauf, solange `KI_KORREKTUR_AUTO` nicht `1` ist | `ki-korrektur.yml` (Bedingung am Zeitplan) |
| Not-Aus, Kategorie-Freigaben und ihr Ablauf (14.01.2027) | Agent (`server/agent-*.mjs`), App |
| Agent-Takt alle 15 Minuten | `server/agent-wrangler.toml` – die Probe prüft, dass er unverändert bleibt |

Was Cloudflare selbst begrenzt: mit den Tokens aus Schritt 1/7 den Zugriff auf genau einen Worker. Die kostenlose Workers-AI-Menge (rund 10.000 Neuronen je Tag) setzt Cloudflare kontoweit; laut Cloudflare-Dokumentation (gelesen 22.12.2026) schlagen im Tarif **Workers Free** weitere Aufrufe nach Überschreiten mit einem Fehler fehl, kosten also nichts; im Tarif **Workers Paid** wird jede Nutzung über 10.000 Neuronen je Tag mit 0,011 US-$ je 1.000 Neuronen berechnet. Im Konto gilt laut Gründer (22.12.2026) **Workers Free ohne Zahlungsmittel** – Kosten durch Workers AI sind damit ausgeschlossen. Code-Grenzen: Gesamtbudget aller Pfade 8.000, ab KI-Worker 1.6.0 **7.200**; darin Korrektur 2.400.

**Noch nicht praktisch belegt:**
- ~~Ob das Einzel-Worker-Token den Zeitplan des Agenten lesen darf.~~ Belegt durch Probe #1 (22.12.2026).
- ~~Ob die Pages-Veröffentlichung über GitHub Actions gelingt.~~ Belegt durch Lauf #3 (22.12.2026).
- Ob Hochladen und Aktivieren mit dem Einzel-Worker-Token gelingen. Das belegt erst der erste Lauf `bereitstellen`.

## Rückweg (jederzeit)
- **Agent-Token:** Cloudflare → Account API Tokens → ⋯ → **Delete**. Damit endet jede Bereitstellung ohne Claude sofort. Der laufende Agent arbeitet unverändert weiter.
- **Environment:** das Secret löschen.
- **VL Test:** Pages-Quelle zurück auf „Deploy from a branch“ (`main` / root).
- **Not-Aus des Agenten** (App) und die Widerrufsmöglichkeiten der Kategorie-Freigaben bleiben unabhängig davon erhalten.

## Was sich danach für Sie ändert
- **Agent-Versionen:** Claude muss sie nicht mehr selbst bereitstellen. Sie geben eine Version frei und starten den Lauf `bereitstellen`. Rückkehr bei Fehlern erfolgt automatisch.
- **VL Test:** aktualisiert sich ohne Claude aus `main`.
- **KI-Worker:** bleibt über den 10.01.2027 hinaus ohne Claude bereitstellbar.
- **Weiterhin nur bei Ihnen:**
  - das Zusammenführen nach `main` (Regelwerk main-schutz);
  - jede Freigabe einer Veröffentlichung;
  - das Erneuern von Tokens alle ≤ 92 Tage.
