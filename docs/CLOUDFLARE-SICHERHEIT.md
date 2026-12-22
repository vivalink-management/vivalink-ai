# Cloudflare-Token: was Cloudflare begrenzt, was unsere Software begrenzt, wie wir Schäden klein halten

Stand 03.12.2026. Ergänzt `docs/EINRICHTUNG-EXTERN.md` (Abschnitt 1) und `docs/RICHTLINIE-AUTONOMIE.md`.
Angaben zu Cloudflare beruhen auf der Dokumentation nach unserem Stand. **Vor dem Anlegen des Tokens prüfe ich sie erneut gegen die aktuelle Cloudflare-Dokumentation.**

## 1. Technisch durch Cloudflare begrenzt (gilt auch, wenn unsere Software fehlerhaft wäre)
| Grenze | Wirkung |
|---|---|
| Nur die nötigen Rechte: Workers (nur die drei ausgewählten Worker, Editor), ggf. Account Settings · Read; kein D1 | Kein Zugriff auf DNS, Domains, Zonen, Routen, Zertifikate, Firewall, Abrechnung, Mitglieder, andere Tokens. |
| **Keine** Zonen-Rechte | Domain `vivalink.me`, DNS-Einträge und die Zuordnung von Adressen zu Workern bleiben unveränderbar. |
| Nur Ihr eigenes Konto (Account Resources) | Andere Konten sind nicht erreichbar. |
| Ablaufdatum (TTL) | Das Token wird nach Ablauf wertlos. |
| Kein Abrechnungsrecht | Kein Tarifwechsel, keine Zahlungsmittel, keine kostenpflichtigen Zusatzdienste über das Token. |
| Widerruf jederzeit | Im Dashboard unter „API Tokens“ sofort wirksam. |

**Neu seit 09/2026 (empfohlen, siehe `docs/CLOUDFLARE-KONTENTRENNUNG.md`):** kontoeigene Tokens lassen sich auf namentlich ausgewählte Worker beschränken (Rolle „Editor“, kann keine neuen Worker anlegen). Dann gilt die folgende Einschränkung **nicht** mehr, und D1 wird gar nicht freigegeben.

**Was Cloudflare beim alten Token-Modell NICHT begrenzen kann:**
- „Workers Scripts · Edit“ gilt für **alle Worker des Kontos**. Läuft die Webseite als Worker im selben Konto, könnte ein fehlerhafter oder missbrauchter Einsatz des Tokens deren **Programm** überschreiben. Ihre Domain und DNS-Zuordnung bleiben unberührt.
- „D1 · Edit“ gilt für **alle D1-Datenbanken des Kontos**.

## 2. Zusätzlich durch unsere Software und Abläufe begrenzt
Diese Grenzen gelten nur, solange unsere Software und die Abläufe eingehalten werden. Sie sind keine Cloudflare-Grenze.
| Begrenzung | Wo | geprüft durch |
|---|---|---|
| Nur `vivalink-sync`, `vivalink-agent`, `vivalink-ki` dürfen bereitgestellt werden; keine Routen, Domains, Zonen, fremden Datenbanken oder Bindungen; Agent höchstens Stufe 2; keine Geheimnisse im Klartext | `scripts/check-deploy.mjs` (Bereitstellungssperre) | `tests/deploy-sperre.spec.mjs`, jeder Testlauf und GitHub Actions |
| Bereitstellung nur nach Ihrer ausdrücklichen Freigabe | Arbeitsregel (`CLAUDE.md`) | – |
| Untersagte Handlungen (Senden, Veröffentlichen, Zahlungen …) technisch gesperrt | Agent, Konnektoren, App | `tests/richtlinie.spec.mjs` |
| Token nur als geschützter Netzwerkschlüssel der Claude-Umgebung, nie im Repository, Chat oder Protokoll | Arbeitsregel, `npm run check:sensitive` | jeder Testlauf |
| Vor und nach jeder Bereitstellung: Liste aller Worker und deren Versionen lesen; fremde Worker müssen unverändert sein | Ablauf unten | Protokoll im Bericht |

## 3. Schäden möglichst klein halten
**Vorbeugen**
1. **Kurze Gültigkeit:** Token nur für ein Bereitstellungsfenster (z. B. 7 Tage) statt bis 31.01.2027; danach löschen und bei Bedarf neu anlegen. Das kostet Sie jeweils etwa 5 Minuten.
2. **Bereitstellungssperre** vor jedem `wrangler deploy` (siehe oben).
3. **Prüfung vor und nach jeder Bereitstellung:** Worker-Liste, Versionen und Änderungszeit aller Worker lesen. Weicht ein fremder Worker ab, sofort anhalten und Sie informieren.
4. **Daten bleiben geschützt:**
   - Die Inhalte der Synchronisierung sind Ende-zu-Ende verschlüsselt. Mit dem Token sind nur verschlüsselte Daten lesbar.
   - Die Agent-Datenbank enthält nur Metadaten, keine E-Mail-Texte.
5. **Stärkste Option (empfohlen zu prüfen, Ihre Entscheidung):** ein **eigenes, kostenloses Cloudflare-Konto nur für die Management AI**.
   - Dann erreicht das Token den Webseiten-Worker technisch gar nicht mehr; das wäre eine echte Cloudflare-Grenze statt einer Software-Grenze.
   - Aufwand: die drei Worker und zwei Datenbanken umziehen, neue Adressen in der App, iPhone und iPad neu koppeln.
   - Das ist eine produktive Änderung und bräuchte Ihre gesonderte Freigabe. Ich bereite sie auf Wunsch mit Tests und Rückweg vor.

**Bei Verdacht auf Fehler oder Missbrauch**
1. Token im Dashboard **sofort löschen**. Danach ist es wirkungslos.
2. Im **Audit-Protokoll** des Kontos nachsehen, welche Änderungen über das Token liefen.
3. Betroffene Worker über ihre Versionsliste auf die letzte gute Version **zurücksetzen** (Cloudflare bewahrt frühere Versionen auf).
4. Ob D1-Daten betroffen sind, über die Zeitreise-Wiederherstellung von D1 prüfen.
5. Neues Token erst nach Klärung anlegen.

**Kosten:** Das Konto bleibt im kostenlosen Tarif. Über das Token lassen sich keine kostenpflichtigen Dienste buchen. Stand 22.12.2026 (Cloudflare-Dokumentation „Workers AI – Pricing“): Im Tarif Workers Free schlagen Aufrufe über der Tagesmenge mit einem Fehler fehl (keine Kosten); im Tarif Workers Paid wird die Nutzung über 10.000 Neuronen je Tag berechnet. Der tatsächliche Tarif des Kontos ist über das Token nicht lesbar und muss im Dashboard geprüft werden (`docs/AUFTRAG-257.md`, Nachtrag). Ob ein Überschreiten der kostenlosen Grenzen im Free-Tarif nur zu Fehlern statt zu Kosten führt, prüfe ich bei der Einrichtung erneut gegen die aktuelle Cloudflare-Dokumentation.
