# Gebündelte Einrichtung durch den Gründer (Stand 2.56, 21.12.2026)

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

## Technische Begrenzung – was wirklich durchgesetzt wird

| Grenze | durchgesetzt von | geprüft |
|---|---|---|
| Token gilt nur für einen Worker; kein Löschen, keine Datenbank, keine Domains, keine Abrechnung | **Cloudflare** (Rolle Editor, Bereich „Specified Workers“) | Cloudflare-Dokumentation (erneut nachgesehen am 21.12.2026); in der Praxis belegt mit früheren Einzel-Worker-Tokens (seit Agent 1.1.0 und `ki-bereitstellung`, Läufe #10/#11 und #16/#17) |
| Kein Token ohne Ablaufdatum oder mit mehr als 92 Tagen; im Konto ist nur dieser eine Worker sichtbar | **Software** (`scripts/pruefe-token.mjs`, Abbruch vor jedem Hochladen) | `tests/token-pruefung.spec.mjs`, `tests/agent-bereitstellung.spec.mjs` |
| Lauf nur von `main`, nur nach Ihrer persönlichen Freigabe | **GitHub** (Environment-Schutzregeln aus Schritt 2) | erst nach Schritt 2 wirksam; Nachweis: Lauf wartet auf „Review deployments“ |
| Zeitplan unverändert, Gesundheitsprüfung, automatische Rückkehr zur Vorversion | **Software** (Ablauf `agent-bereitstellung.yml`) | Tests mit nachgebildeter Cloudflare-API. **Der echte Nachweis ist der erste `probe`-Lauf (Schritt 4).** |
| VL Test schreibt nur ins Test-Repository; Symbole unverändert, sonst Abbruch | **GitHub** (`GITHUB_TOKEN` gilt nur dort) und **Software** (Symbolvergleich) | Prüflauf 50760411991 grün; Veröffentlichung erst mit Schritt 6 |

**Noch nicht praktisch belegt:**
- Ob das Einzel-Worker-Token den Zeitplan des Agenten lesen darf. Laut Dokumentation gehört das zu Editor. Schritt 4 belegt es.
- Ob die Pages-Veröffentlichung über GitHub Actions gelingt. Schritt 6 belegt es.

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
