# Einrichtung der externen Anbindungen: was Sie jetzt schon tun können

Stand 03.12.2026, angepasst an die **Sicherheits- und Autonomierichtlinie** (`docs/RICHTLINIE-AUTONOMIE.md`).
Diese Schritte **verursachen keine Kosten und aktivieren noch nichts.**
- **Es werden nur Leserechte eingerichtet.** Kein Sende-, Entwurfs-, Veröffentlichungs-, Kommentar- oder Nachrichtenrecht. E-Mails versenden und auf Instagram veröffentlichen Sie immer selbst.
- Vor jeder Anbindung prüft Claude die **aktuellen Nutzungsbedingungen und technischen Anforderungen** des Anbieters und hält das Ergebnis mit Datum fest. Bei unklarer Lage oder Sperrrisiko bleibt die Anbindung aus.
- Ein Baustein geht erst nach Ihrer gesonderten Freigabe in Betrieb (Bereitstellung, App-Version, neue Zugänge).
- Die Autonomiestufen bleiben unverändert.
- Freigabe 4 und 5 sind davon nicht berührt.

**Grundregel für Zugangsdaten:**
- Niemals in den Chat, in E-Mails oder in Dateien einfügen.
- Claude öffnet dafür ein sicheres Formular. Die Werte landen nur als geschützter Schlüssel der Claude-Umgebung oder als Worker-Secret, nie im Repository.

## Reihenfolge (empfohlen)

| # | Schritt | Dauer | Wofür | Was dann passiert |
|---|---|---|---|---|
| 1 | **Neues Cloudflare-Token** | etwa 5 Min. | Bereitstellung von Agent 1.1.0 (nur Worker `vivalink-agent`) | Sie sagen Bescheid; Claude öffnet das sichere Formular für `api.cloudflare.com`. Danach prüft Claude nur lesend mit `scripts/pruefe-token.mjs`, dass das Token nur den Agenten erreicht und sonst nichts. |
| 2 | **Google Teil A** | etwa 10 Min. | E-Mail-Baustein: nur Kopfzeilen lesen und einordnen; Antwortentwürfe entstehen in der App | Nichts, bis Sie den E-Mail-Baustein freigeben. Dann übernimmt Claude Client-ID und Secret über das sichere Formular. |
| 3 | ~~Meta-Entwickler-App~~ | – | **Entfällt (Entscheidung 03.12.2026).** Keine Instagram-Anbindung; Statistiken tragen Sie selbst ein. | – |
| 4 | ~~Angaben zur neuen Webseite~~ | – | **Entfällt.** Die Webseite wird nur von außen auf Erreichbarkeit geprüft; dafür ist kein Zugang nötig. Eine Formular-Weiterleitung ist nicht geplant. | – |

## 1. Cloudflare-Token (ersetzt das am 02.12.2026 abgelaufene)
Entscheidung des Gründers vom 03.12.2026: **Token technisch auf einzelne Worker beschränkt**, kein Umzug in ein eigenes Konto (`docs/CLOUDFLARE-KONTENTRENNUNG.md`).

**Benötigt wird zunächst nur der Hintergrund-Agent.** Die unmittelbar anstehende Arbeit ist die Bereitstellung von Agent 1.2.0 (separate Freigabe; Ablauf in `docs/AGENT.md`, Abschnitt 9). Agent 1.1.0 wurde am 04.12.2026 mit einem solchen Token bereitgestellt; dieses Token ist widerrufen. Synchronisierung und KI-Worker bleiben unverändert und werden nicht freigegeben. Für weitere Worker gibt es später, nur bei Bedarf, ein eigenes kurzlebiges Token.

| Recht | Nötig? | Begründung |
|---|---|---|
| Workers · **nur `vivalink-agent`** · Rolle **Editor** | ja | Programm des Agenten aktualisieren; der Zeitplan (alle 15 Min.) gehört zum Worker |
| Neue Worker anlegen (Rolle Admin) | **nein** | Der Agent existiert bereits |
| D1 (Datenbanken) | **nein** | Der Agent legt seine Tabellen selbst an (1.2.0 ohne neue Tabellen); Datenbank-Verknüpfungen werden ohne D1-Recht übernommen |
| Geheimnisse des Workers | **nein** | `AGENT_OWNER` ist bereits gesetzt und bleibt |
| Zonen, DNS, Domains, Routen, Pages, Abrechnung, Mitglieder, Tokens, Kontoeinstellungen | **nein** | Webseite und Konto bleiben unerreichbar |

**Schritte:**
1. dash.cloudflare.com → **Manage Account** → **Account API Tokens** → **Create Token** → **Custom token**.
2. Name: „vivalink-agent-1.2.0“.
3. Rechte: **Workers**, Bereich **Specified Workers**, nur **`vivalink-agent`**, Rolle **Editor**. Nichts weiter hinzufügen.
   - Verlangt Cloudflare zwingend ein weiteres Recht (z. B. „Account Settings · Read“), bitte **nicht** hinzufügen, sondern mir den Hinweis nennen; ich prüfe es und Sie entscheiden.
4. **TTL:** 7 Tage. Nach der Bereitstellung kann das Token sofort gelöscht werden.
5. Kontokennung (Account ID) notieren. Sie steht rechts auf der Übersichtsseite des Kontos und ist kein Geheimnis; sie kommt aber nicht ins Repository.
6. Token erstellen und den Wert **nur** in das sichere Formular eingeben. Claude öffnet es auf Ihr Zeichen hin („Token ist bereit“).
7. **Wird die Auswahl „Specified Workers“ nicht angeboten** (z. B. im kostenlosen Tarif): **kein Token anlegen.** Sie entscheiden dann neu.

**Prüfung vor jeder Bereitstellung (nur lesend, verändert nichts):** `CF_ACCOUNT_ID=… node scripts/pruefe-token.mjs` prüft über die Cloudflare-Schnittstelle:
- Token gültig und höchstens 8 Tage gültig.
- `vivalink-agent` erreichbar; `vivalink-sync`, `vivalink-ki` und jeder andere Worker (z. B. der Webseite) **nicht**.
- D1, Zonen/DNS, Pages, Abrechnung, Mitglieder, Tokens und Worker-Domains **gesperrt**.

Nur wenn alles bestanden ist, lege ich Ihnen das Ergebnis vor. Die Bereitstellung von Agent 1.2.0 erfolgt erst nach Ihrer separaten Freigabe. Zusätzlich gilt weiter die Bereitstellungssperre (`scripts/check-deploy.mjs`). Getestet: `tests/token-pruefung.spec.mjs`.

## 2. Google Teil A (Gmail, nur Kopfzeilen)
Genaue Anleitung: `docs/EMAIL-DATENSPARSAM.md`, Abschnitt „Teil A“. In Kürze:
1. console.cloud.google.com → neues Projekt „vivalink-management-ai“ in Ihrer Workspace-Organisation. **Kein Rechnungskonto verknüpfen.**
   - **Empfehlung (07.12.2026): eigenes Projekt, nicht das bestehende Projekt „Vivalink“.** Gründe: Das Projekt enthält dann nur diesen einen Zugang (geringste Rechte, keine Vermischung mit möglichen anderen Anmeldungen oder Diensten), lässt sich getrennt prüfen, widerrufen oder löschen, und der Nutzertyp „Intern“ ist sicher wählbar. Kosten: keine. Mehraufwand: etwa 5 Minuten.
   - Im bestehenden Projekt „Vivalink“: Wurde die Gmail API dort nur für diesen Zweck aktiviert und kein Client erstellt, die Gmail API dort wieder deaktivieren und die vorbereitete OAuth-Konfiguration nicht weiter verwenden (Ihre Entscheidung; es entstehen keine Kosten, wenn Sie es lassen).
2. Gmail API aktivieren.
3. Google Auth Platform einrichten:
   - Nutzertyp **Intern**;
   - einziger Bereich `https://www.googleapis.com/auth/gmail.metadata`.
   - **Nicht** hinzufügen: `gmail.send`, `gmail.compose`, `gmail.modify`, `gmail.readonly`. Ein Zugang mit weiteren Rechten wird vom Agenten automatisch abgelehnt.
4. Client vom Typ **Webanwendung** erstellen, mit der Weiterleitungs-URI `https://vivalink-agent.hidden-art-0326.workers.dev/v1/agent/google/rueckruf`.
   - Keine „Autorisierten JavaScript-Quellen“ (die Anmeldung läuft auf dem Server).
   - Die Option **„Diesen Client für einen KI-basierten Agenten verwenden“ nicht aktivieren.** Sie ist für Googles eigene MCP-Werkzeuge gedacht; der Agent nutzt die normale Gmail-Schnittstelle mit ausschließlich `gmail.metadata`. (Angabe aus Sekundärquellen; bitte den Hilfetext in der Konsole kurz gegenlesen.)
   - Die Adresse ist vorbereitet, aber noch nicht in Betrieb. Google prüft sie beim Anlegen nicht; das ist unkritisch.
5. Client-ID und Secret **nicht kopieren**. Sie bleiben in der Google-Konsole, bis Sie den E-Mail-Baustein freigeben.

Teil B (Zustimmung in der App) und Teil C (optional, Admin-Konsole) folgen erst mit dem E-Mail-Baustein.

## 3. Meta-Entwickler-App: entfällt
Auf Ihre Entscheidung vom 03.12.2026 wird **keine** Meta-App angelegt und keine Instagram-Anbindung eingerichtet. Die Management AI bereitet Ideen, Texte, Bilder und Pläne ohne Zugriff auf Ihr Konto vor. Die Möglichkeit einer späteren, ausschließlich lesenden Statistikanbindung ist in `docs/INSTAGRAM-AUTOMATIK.md` dokumentiert.

## 4. Webseite und Kunden-App
Keine Einrichtung nötig. Claude überwacht nur die öffentliche Erreichbarkeit (wie ein normaler Besucher, im Rahmen des täglichen Gesundheitschecks). Kein Zugang zur Webseite, zu Rork oder zur Datenbank.

## Was ausdrücklich **nicht** passiert
- Keine Zahlungen, keine Bankzugänge, kein Rechnungskonto bei Google oder Meta.
- Kein Lesen von E-Mail-Inhalten (nur Kopfzeilen).
- **Dauerhaft und auf keiner Stufe:** E-Mails senden, auf Instagram veröffentlichen (Beiträge, Reels, Storys), Kommentare oder Direktnachrichten beantworten, folgen, liken, Verträge, kostenpflichtige Dienste, Änderungen an externen Konten oder Zugriffsrechten.
- Keine Browser-Automatisierung, kein Scraping, keine Simulation menschlicher Aktivität; nur offizielle Schnittstellen.
- Keine Änderung an der Webseite, an Rork, an Supabase oder an der Verwaltung.
- Keine Erhöhung der Autonomiestufen; der Not-Aus des Agenten bleibt jederzeit wirksam.
