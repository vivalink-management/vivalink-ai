# Domainwechsel www.vivalink.me: Squarespace → Cloudflare (Plan, nichts ausgeführt)

Stand: 07.12.2026.

**Wichtig:** Dies ist ein Plan.

- Claude ändert keine Domain, keine DNS-Einträge, keine Webseite und keinen Worker.
- Jeder Schritt in Abschnitt 3 wird **nur vom Gründer** und **erst nach seiner Freigabe** ausgeführt.
- Claude prüft vorher und nachher ausschließlich lesend.

## 1. Ziel und Ausgangslage

| | Heute | Nach dem Wechsel |
|---|---|---|
| Adresse | https://www.vivalink.me | https://www.vivalink.me (bleibt) |
| Webseite | Squarespace | Cloudflare Worker `vivalink-webseite` (heute zur Vorschau unter `vivalink-webseite.hidden-art-0326.workers.dev`) |
| E-Mail | Google Workspace | Google Workspace (**unverändert**) |

**Oberstes Ziel:** Die E-Mail bleibt während und nach dem Wechsel ohne Unterbrechung erreichbar.

## 2. Was für die E-Mail unverändert bleiben muss

Diese Einträge werden beim Wechsel **nur übernommen, nie neu ausgedacht oder „modernisiert“**:

| Eintrag | Name | Zweck |
|---|---|---|
| MX | `@` | Zustellung an Google. Google sagt ausdrücklich: Funktionierende MX-Einträge nicht ändern, das kann eingehende E-Mails zurückweisen. Das gilt auch für die alte Variante mit 5 Einträgen (`ASPMX.L.GOOGLE.COM` usw.). Sie bleibt unverändert. |
| TXT (SPF) | `@` | `v=spf1 … include:_spf.google.com …`. Es darf **genau einen** SPF-Eintrag geben. |
| TXT (DKIM) | `google._domainkey` | Signatur von Google Workspace |
| TXT (DMARC) | `_dmarc` | Richtlinie für Fälschungen |
| TXT | `@` | `google-site-verification=…` (Bestätigung der Domain bei Google) |
| weitere | – | Alle übrigen vorhandenen Einträge (z. B. Bestätigungen anderer Dienste). Sie werden vollständig übernommen. |

Die Prüfung `scripts/dns-stand.mjs` (GitHub-Ablauf „DNS-Stand“, nur auf Anforderung, nur lesend) vergleicht genau diese Einträge vorher und nachher:

- Sie gibt nur Prüfsummen und Ja/Nein-Merkmale aus, keine Einträge im Klartext.
- Weicht ein E-Mail-Eintrag ab, schlägt sie fehl.

## 3. Ablauf (Gründer; Claude prüft nur)

### A. Vorbereitung (Tage vorher, ohne Wirkung)

1. **Wo ist die Domain registriert?** Squarespace Domains oder ein anderer Anbieter? *Offene Frage an den Gründer.* Davon hängen die genauen Menüpunkte ab.
2. **Vorher-Stand festhalten:** Claude startet den Ablauf „DNS-Stand“ (nur lesend). Die Ausgabe ist der Vergleichsmaßstab.
3. **Alle DNS-Einträge sichern:**
   - Der Gründer exportiert oder fotografiert die vollständige DNS-Liste beim heutigen Anbieter.
   - Das ist kein Daten-Backup, sondern die Vorlage für Schritt B3.
4. **Squarespace-Webseite nicht kündigen**, bevor der Wechsel bestätigt funktioniert. Sie ist der Rückweg.
5. **Neue Webseite fertig und geprüft** unter der Vorschau-Adresse:
   - Die Überwachung führt sie getrennt als „Neue Webseite“.
   - Sie unterscheidet sie per Kopfzeile `server` von Squarespace.

### B. Wechsel (ruhiger Zeitpunkt, z. B. Wochenende früh)

1. **DNSSEC beim Registrar ausschalten**, falls aktiv. Danach die Zeit abwarten, die beim Registrar angegeben ist (TTL des DS-Eintrags).
   - Laut Cloudflare führt ein Nameserver-Wechsel mit aktivem DNSSEC zu „SERVFAIL“. Die Domain wäre dann insgesamt nicht auflösbar, **auch die E-Mail**.
2. **Domain in Cloudflare hinzufügen** (kostenloser Tarif reicht, „Full setup“).
   - Cloudflare liest vorhandene Einträge ein, **erkennt aber nicht zwingend alle**.
3. **Einträge abgleichen:** Jeden Eintrag aus A3 mit der Liste in Cloudflare vergleichen, besonders alle Einträge aus Abschnitt 2.
   - MX- und TXT-Einträge **nicht über Cloudflare leiten** (sie haben ohnehin keinen Proxy).
4. **Nameserver beim Registrar auf die zwei Cloudflare-Nameserver umstellen.**
   - Die Webseite zeigt in dieser Phase weiterhin auf Squarespace, weil die Einträge übernommen wurden.
   - Die E-Mail läuft unverändert.
5. **Nach Aktivierung der Zone:** Claude startet „DNS-Stand“ mit dem Vorher-Stand.
   - Erwartung: Alle E-Mail-Prüfungen sind ✓, „Nameserver bei Cloudflare“ ist ✓.
6. **Erst dann** `www.vivalink.me` dem Worker als „Custom Domain“ zuweisen.
   - Laut Cloudflare ist dafür eine aktive Zone nötig. Cloudflare stellt das Zertifikat automatisch aus.
   - Den bisherigen `www`-Eintrag, der auf Squarespace zeigt, ersetzt Cloudflare dabei bzw. er wird entfernt.
7. **Ohne „www“** (`vivalink.me`): Weiterleitung auf `https://www.vivalink.me` einrichten. Der genaue Weg wird mit dem Gründer abgestimmt.
8. **DNSSEC in Cloudflare wieder einschalten** und den angezeigten DS-Eintrag beim Registrar eintragen (von Cloudflare empfohlen).

### C. Nach dem Wechsel (Claude, nur lesend)

- **„DNS-Stand“ erneut:** E-Mail-Einträge unverändert, „www geändert“ ✓.
- **Überwachung im Agenten:**
  - Zeigt bei „Webseite“ den Anbieter **Cloudflare**.
  - Meldet einmalig den Hinweis „Anbieterwechsel erkannt“. Das ist erwartet und keine Störung.
  - HTTPS- oder Zertifikatsprobleme in den ersten Stunden werden als solche erkannt und gemeldet.
- **Test-E-Mail:** Der Gründer schickt eine E-Mail von einem fremden Konto an die eigene Adresse und antwortet darauf.
  - Das ist der einzige wirklich beweisende Test für die Zustellung. Claude sendet keine E-Mails.
- **Danach:** Die Adresse „Neue Webseite“ (workers.dev) in der Überwachung entfernen oder als Rückfallprüfung behalten.

## 4. Rückweg

| Problem | Rückweg |
|---|---|
| Webseite fehlerhaft, E-Mail ok | Custom Domain im Worker entfernen und den `www`-Eintrag wieder auf den alten Squarespace-Wert setzen (aus A3). Squarespace ist noch nicht gekündigt. |
| E-Mail gestört | Einträge aus A3 in Cloudflare exakt wiederherstellen. Notfalls die Nameserver beim Registrar auf die alten zurückstellen (vorher notieren!). |
| Domain gar nicht auflösbar (SERVFAIL) | DNSSEC/DS-Eintrag beim Registrar prüfen und entfernen (siehe B1). |

Die Ausbreitung von DNS-Änderungen kann bis zu 48 Stunden dauern, bei MX laut Google bis zu 72 Stunden.

## 5. Quellen und Grenzen der Prüfung

Die offiziellen Hilfeseiten von Google und Cloudflare konnte Claude **nicht direkt abrufen**, weil die Netzwerkregeln der Arbeitsumgebung das verhindern. Die Aussagen oben beruhen auf Suchergebnissen, die diese Seiten zusammenfassen:

- Google: „Set up MX records for Google Workspace“ (support.google.com/a/answer/61158)
- Cloudflare: „Disable DNSSEC“ (developers.cloudflare.com/learning-paths/get-started/add-domain-to-cf/disable-dnssec)
- Cloudflare: „Custom Domains“ für Workers (developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- Cloudflare: „Full setup“ (developers.cloudflare.com/dns/zone-setups/full-setup/setup/)

Vor dem Wechsel liest der Gründer die genannten Seiten selbst oder gibt die Abrufbarkeit frei. Abweichungen gehen vor diesem Plan.
