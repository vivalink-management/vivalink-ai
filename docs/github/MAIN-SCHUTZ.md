# Regelwerk „main-schutz“ (vom Gründer am 16.12.2026 freigegeben)

Schützt `main` des öffentlichen Repositorys. Kostenlos (Regelwerke sind für öffentliche Repositories im kostenlosen GitHub-Tarif enthalten).

| Regel | Wirkung |
|---|---|
| Löschen verboten (`deletion`) | `main` kann nicht gelöscht werden |
| Kein Force-Push (`non_fast_forward`) | Verlauf von `main` kann nicht überschrieben werden |
| Nur über Pull Request (`pull_request`) | Kein direkter Push auf `main`, für niemanden |
| Pflichtprüfung `test` (GitHub Actions) | Zusammenführen erst, wenn die vollständige Testsuite (Sensible-Daten-Prüfung, Syntax, Bereitstellungssperre, Chromium/WebKit, echter Worker) grün ist |
| Keine Ausnahmen (`bypass_actors: []`) | Auch das Gründer-Konto und alles, was in seinem Namen handelt (Claude-Sitzungen, geplante Aufgaben), kann die Regeln nicht umgehen |

Bestehende Prüfungen bleiben unverändert; sie werden für `main` lediglich verbindlich.
Die Entscheidung bleibt beim Gründer: Zusammenführen ist weiterhin seine Handlung (Knopf „Merge“ im Pull Request), und nur er kann als Administrator das Regelwerk ändern oder abschalten.

## Einrichtung (einmalig, durch den Gründer)
Die Claude-Umgebung darf Repository-Einstellungen bewusst nicht schreiben (der Netzwerk-Proxy verweigert es). Deshalb:
1. Datei `docs/github/main-schutz.json` herunterladen (im Repository öffnen → „Download raw file“).
2. GitHub → Repository `vivalink-ai` → **Settings → Rules → Rulesets → New ruleset → Import a ruleset** → Datei wählen.
3. Prüfen, dass oben „Enforcement status: Active“ steht und unter „Bypass list“ niemand eingetragen ist → **Create**.

Danach prüft Claude lesend (`GET /repos/…/rules/branches/main`), ob die vier Regeln wirksam sind.

## Grenze, ehrlich benannt
Claude-Sitzungen handeln gegenüber GitHub mit dem Gründer-Konto. GitHub kann sie deshalb nicht vom Gründer unterscheiden. Das Regelwerk verhindert direkte Pushes, Force-Push, Löschen und Zusammenführen ohne grüne Tests – auch für Claude. Ein Zusammenführen eines **grünen** Pull Requests könnte technisch auch eine Claude-Sitzung auslösen; das verbieten die Anweisungen der geplanten Aufgabe („nie mergen“). Eine harte technische Trennung erfordert ein eigenes GitHub-Konto bzw. eine eigene GitHub-App nur für Automatik (Schreibrecht nur auf `claude/*`-Zweige) – siehe `docs/ENTWICKLUNGSSTAND.md`, Abschnitt Unabhängigkeit.
