# Vorschlag: Zusammenführen in `main` technisch nur durch den Gründer (Stand 2.49.0, 17.12.2026)

**Nur Vorschlag – nichts davon ist gesetzt.** Neue Berechtigungen und Änderungen am Regelwerk erfolgen ausschließlich
nach Zustimmung des Gründers. Kosten: 0 € (alle Schritte sind in GitHub Free für öffentliche Repositories enthalten).

## 1. Befund (geprüft am 17.12.2026, nur lesend)

| Punkt | Stand |
| --- | --- |
| Regelwerk `main-schutz` | aktiv; kein Löschen, kein Force-Push, Pull Request Pflicht, Pflichtprüfung `test` |
| erforderliche Genehmigungen | **0** – jeder mit Schreibrecht kann nach grüner Prüfung zusammenführen |
| Ausnahmen (`bypass_actors`) | keine |
| CODEOWNERS | nicht vorhanden |
| Identität von Claude Code | **das Gründerkonto `vivalink-management`**: PR #73 und #74 wurden unter diesem Konto erstellt **und** zusammengeführt |
| KI-Korrekturablauf | erstellt Entwurfs-PRs als `github-actions[bot]`; die Einstellung „Actions dürfen PRs erstellen und genehmigen“ ist an |

**Kern des Problems:** Solange Claude Code mit der Kennung des Gründers arbeitet, kann GitHub Gründer und Claude nicht
unterscheiden. Jede Regel („nur der Gründer darf …“) gilt dann auch für Claude. Die Grenze „kein Merge ohne Freigabe“
ist heute eine Verhaltensregel (CLAUDE.md, Arbeitsweise), keine technische Sperre.

## 2. Vorschlag mit den geringsten Rechten (empfohlen)

1. **Eigene Kennung für Claude Code** (kostenlos):
   - Entweder die Claude-GitHub-App (Kennung `claude[bot]`) mit Zugriff nur auf `vivalink-ai` und `vivalink-ai-test`.
   - Oder ein eigenes, kostenloses Maschinenkonto mit Rolle **Write** (nicht Maintain/Admin) nur für diese Repositories.
   - Danach die Verbindung von Claude zum Gründerkonto trennen.
2. **CODEOWNERS** mit genau einer Zeile: `* @vivalink-management` (Datei `.github/CODEOWNERS`).
3. **Regelwerk `main-schutz` ergänzen:**
   - `required_approving_review_count: 1`
   - `require_code_owner_review: true` – nur die Genehmigung des Gründers zählt
   - `require_last_push_approval: true` – nach jeder neuen Änderung erneut genehmigen
   - `dismiss_stale_reviews_on_push` bleibt an
   - keine Ausnahmen (`bypass_actors` leer lassen)
4. **Actions-Einstellung:** „Allow GitHub Actions to create and approve pull requests“ → nur **erstellen** erlauben.
   - Falls GitHub das nur gemeinsam schaltet: eingeschaltet lassen.
   - Eine Genehmigung durch `github-actions[bot]` zählt durch Schritt 3 ohnehin nicht, weil sie keine Code-Owner-Genehmigung ist.

**Wirkung:** Claude (oder der KI-Korrekturablauf) kann Zweige pushen und Pull Requests öffnen, aber nichts nach `main`
bringen, solange der Gründer nicht selbst genehmigt. Not-Aus, Widerruf und alle übrigen Sperren bleiben unverändert.
**Folge für den Gründer:** Jeder Pull Request braucht einen Klick „Approve“ – bei Doku-Änderungen ebenso.

## 3. Alternativen (schwächer)

- **Nur Schritt 2+3 ohne eigene Kennung:** wirkungslos. Der Gründer kann eigene Pull Requests nicht genehmigen, und
  Claude handelt als Gründer. Das würde den Gründer selbst blockieren.
- **Nur eigene Kennung (Schritt 1) ohne Regelwerk:** Merge bliebe mit Schreibrecht möglich, wäre aber im Protokoll
  eindeutig Claude zuzuordnen (Nachvollziehbarkeit, keine Sperre).

## 4. Prüfung nach dem Umstellen (Vorschlag, durch Claude ausführbar, nur lesend)

- `GET /repos/…/rulesets/29691340` zeigt `required_approving_review_count: 1` und `require_code_owner_review: true`.
- Ein Test-Pull-Request von Claude zeigt „Review required“; der Merge-Versuch mit Claudes Kennung scheitert mit 405.
