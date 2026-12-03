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
| 1 | **Neues Cloudflare-Token** | etwa 5 Min. | Jede Worker-Bereitstellung (u. a. der gehärtete Agent nach der Richtlinie, E-Mail-Rückruf) | Sie sagen Bescheid; Claude öffnet das sichere Formular für `api.cloudflare.com`. Danach prüft Claude nur lesend, dass das Token funktioniert und **keine** Zonen- bzw. Domain-Rechte hat. |
| 2 | **Google Teil A** | etwa 10 Min. | E-Mail-Baustein: nur Kopfzeilen lesen und einordnen; Antwortentwürfe entstehen in der App | Nichts, bis Sie den E-Mail-Baustein freigeben. Dann übernimmt Claude Client-ID und Secret über das sichere Formular. |
| 3 | ~~Meta-Entwickler-App~~ | – | **Entfällt (Entscheidung 03.12.2026).** Keine Instagram-Anbindung; Statistiken tragen Sie selbst ein. | – |
| 4 | ~~Angaben zur neuen Webseite~~ | – | **Entfällt.** Die Webseite wird nur von außen auf Erreichbarkeit geprüft; dafür ist kein Zugang nötig. Eine Formular-Weiterleitung ist nicht geplant. | – |

## 1. Cloudflare-Token (ersetzt das am 02.12.2026 abgelaufene)
1. dash.cloudflare.com → Profil (oben rechts) → **API Tokens** → **Create Token** → **Custom token**.
2. Name: „vivalink-claude-2026-12“.
3. Rechte, genau diese drei:
   - Account · Workers Scripts · Edit
   - Account · D1 · Edit
   - Account · Account Settings · Read
4. **Keine** Zone-Rechte (keine Domains, kein DNS, keine Routen). Domain und DNS von vivalink.me bleiben damit unerreichbar.
   - **Ehrlicher Hinweis:** Das Recht „Workers Scripts · Edit“ erlaubt technisch das Ändern **aller** Worker des Kontos, auch des Webseiten-Workers. Cloudflare bietet keine Einschränkung auf einzelne Worker.
   - Claude stellt nur `vivalink-sync`, `vivalink-agent` und `vivalink-ki` bereit. Vor und nach jeder Bereitstellung prüft Claude, dass der Webseiten-Worker unverändert ist (Änderungsdatum, Prüfwert, Einstellungen).
5. Account Resources: nur Ihr eigenes Konto. **TTL kurz halten:** nur für das anstehende Bereitstellungsfenster (Empfehlung 7 Tage), danach löschen und bei Bedarf neu anlegen. Was Cloudflare begrenzt, was unsere Software zusätzlich begrenzt und wie Schäden klein bleiben: `docs/CLOUDFLARE-SICHERHEIT.md`.
6. Token erstellen und den angezeigten Wert **nur** in das sichere Formular eingeben. Claude öffnet es auf Ihr Zeichen hin („Token ist bereit“).

## 2. Google Teil A (Gmail, nur Kopfzeilen)
Genaue Anleitung: `docs/EMAIL-DATENSPARSAM.md`, Abschnitt „Teil A“. In Kürze:
1. console.cloud.google.com → neues Projekt „vivalink-management-ai“ in Ihrer Workspace-Organisation. **Kein Rechnungskonto verknüpfen.**
2. Gmail API aktivieren.
3. Google Auth Platform einrichten:
   - Nutzertyp **Intern**;
   - einziger Bereich `https://www.googleapis.com/auth/gmail.metadata`.
   - **Nicht** hinzufügen: `gmail.send`, `gmail.compose`, `gmail.modify`, `gmail.readonly`. Ein Zugang mit weiteren Rechten wird vom Agenten automatisch abgelehnt.
4. Client vom Typ **Webanwendung** erstellen, mit der Weiterleitungs-URI `https://vivalink-agent.hidden-art-0326.workers.dev/v1/agent/google/rueckruf`.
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
