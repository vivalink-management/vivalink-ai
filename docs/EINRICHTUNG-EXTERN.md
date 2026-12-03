# Einrichtung der externen Anbindungen: was Sie jetzt schon tun können

Stand 03.12.2026. Diese Schritte **verursachen keine Kosten und aktivieren noch nichts.**
- Ein Baustein geht erst nach Ihrer gesonderten Freigabe in Betrieb (Bereitstellung, App-Version, neue Zugänge).
- Die Autonomiestufen bleiben unverändert.
- Freigabe 4 und 5 sind davon nicht berührt.

**Grundregel für Zugangsdaten:**
- Niemals in den Chat, in E-Mails oder in Dateien einfügen.
- Claude öffnet dafür ein sicheres Formular. Die Werte landen nur als geschützter Schlüssel der Claude-Umgebung oder als Worker-Secret, nie im Repository.

## Reihenfolge (empfohlen)

| # | Schritt | Dauer | Wofür | Was dann passiert |
|---|---|---|---|---|
| 1 | **Neues Cloudflare-Token** | etwa 5 Min. | Jede Worker-Bereitstellung (E-Mail-Rückruf, Instagram, Webseiten-Formular) | Sie sagen Bescheid; Claude öffnet das sichere Formular für `api.cloudflare.com`. Danach prüft Claude nur lesend, dass das Token funktioniert und **keine** Zonen- bzw. Domain-Rechte hat. |
| 2 | **Google Teil A** | etwa 10 Min. | E-Mail-Baustein (nur Kopfzeilen, kein Nachrichtentext) | Nichts, bis Sie den E-Mail-Baustein freigeben. Dann übernimmt Claude Client-ID und Secret über das sichere Formular. |
| 3 | **Meta-Entwickler-App** | etwa 15 Min. | Instagram-Statistiken, später Veröffentlichung | Nichts, bis Sie den Instagram-Baustein freigeben. |
| 4 | **Angaben zur neuen Webseite** | 2 Min. | Anfragen aus dem Kontaktformular | Claude bereitet die passende Weiterleitung vor (Code und Tests); die Webseite ändert sich nicht. |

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
5. Account Resources: nur Ihr eigenes Konto. TTL: bis 31.01.2027.
6. Token erstellen und den angezeigten Wert **nur** in das sichere Formular eingeben. Claude öffnet es auf Ihr Zeichen hin („Token ist bereit“).

## 2. Google Teil A (Gmail, nur Kopfzeilen)
Genaue Anleitung: `docs/EMAIL-DATENSPARSAM.md`, Abschnitt „Teil A“. In Kürze:
1. console.cloud.google.com → neues Projekt „vivalink-management-ai“ in Ihrer Workspace-Organisation. **Kein Rechnungskonto verknüpfen.**
2. Gmail API aktivieren.
3. Google Auth Platform einrichten:
   - Nutzertyp **Intern**;
   - einziger Bereich `https://www.googleapis.com/auth/gmail.metadata`.
4. Client vom Typ **Webanwendung** erstellen, mit der Weiterleitungs-URI `https://vivalink-agent.hidden-art-0326.workers.dev/v1/agent/google/rueckruf`.
   - Die Adresse ist vorbereitet, aber noch nicht in Betrieb. Google prüft sie beim Anlegen nicht; das ist unkritisch.
5. Client-ID und Secret **nicht kopieren**. Sie bleiben in der Google-Konsole, bis Sie den E-Mail-Baustein freigeben.

Teil B (Zustimmung in der App) und Teil C (optional, Admin-Konsole) folgen erst mit dem E-Mail-Baustein.

## 3. Meta-Entwickler-App (Instagram)
Hintergrund: `docs/INSTAGRAM-AUTOMATIK.md`.
1. Instagram-Konto in der Instagram-App auf **Business** stellen (Einstellungen › Kontotyp), falls noch nicht geschehen.
2. developers.facebook.com → mit Ihrem Konto anmelden → **Meine Apps › App erstellen**.
   - Anwendungsfall „Instagram verwalten“, Anmeldeweg **Instagram Login**, ohne Facebook-Seite.
3. App-Name „Vivalink Management AI“. Die App bleibt im **Entwicklungsmodus**; eine App-Prüfung durch Meta ist für das eigene Konto nicht nötig.
4. Unter „Rollen“ Ihr Instagram-Business-Konto als **Tester** hinzufügen und die Einladung in der Instagram-App annehmen.
5. Noch **kein** Zugangs-Token erzeugen. Das geschieht erst mit der Freigabe des Instagram-Bausteins, zuerst nur für Statistiken.

## 4. Angaben zur neuen Webseite
Bitte kurz im Chat beantworten (keine Zugangsdaten):
- Auf welcher Plattform läuft die neue Webseite (z. B. Cloudflare Worker wie bisher, WordPress, Wix, Webflow)?
- Gibt es ein Kontaktformular, und wohin gehen dessen Anfragen heute (E-Mail, Dienst)?

## Was ausdrücklich **nicht** passiert
- Keine Zahlungen, keine Bankzugänge, kein Rechnungskonto bei Google oder Meta.
- Kein Lesen von E-Mail-Inhalten. Kein Veröffentlichen auf Instagram ohne Ihre gesonderte Freigabe.
- Keine Änderung an der Webseite, an Rork, an Supabase oder an der Verwaltung.
- Keine Erhöhung der Autonomiestufen; der Not-Aus des Agenten bleibt jederzeit wirksam.
