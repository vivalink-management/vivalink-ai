# Domainwechsel www.vivalink.me: Squarespace → Cloudflare (Plan, nichts ausgeführt)

Stand: 07.12.2026 (Angaben des Gründers zu Domain und Abo eingearbeitet). **Zielzeitraum Anfang Januar 2027, kein verbindlicher Termin;** später im Januar oder im Februar ist ausdrücklich in Ordnung. Qualität, Sicherheit und Zuverlässigkeit gehen vor. Eigenständiges Vorhaben; es verzögert die Management AI nicht.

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
| Versand über Brevo | DKIM- und Bestätigungseinträge | **unverändert** |
| Registrierung | Squarespace (früher Google Domains), Verlängerung über Google Workspace, nächste 27.04.2027, automatisch | **unverändert** (nur die Nameserver ändern sich) |
| DNS (Nameserver) | `ns-cloud-c1…c4.googledomains.com` (DNS bei Squarespace) | Cloudflare (kostenloser Tarif) |

**Oberstes Ziel:** Die E-Mail (Google Workspace und Brevo) bleibt während und nach dem Wechsel ohne Unterbrechung erreichbar.

**Angaben des Gründers (07.12.2026):** Domainsperre aktiviert (betrifft nur Übertragungen zu einem anderen Registrar, nicht den Nameserver-Wechsel; bleibt an). DNSSEC deaktiviert (damit entfällt das größte Ausfallrisiko des Nameserver-Wechsels; die Prüfung „DNS-Stand“ bestätigt es unabhängig). WHOIS-Datenschutz deaktiviert (siehe Abschnitt 6). Squarespace-Webseitenabo monatlich, nächste Verlängerung 11.12.2026 (wird bezahlt), danach voraussichtlich 11.01.2027.

**Warum die Nameserver wechseln müssen:** Eine eigene Adresse für einen Cloudflare Worker („Custom Domain“) setzt voraus, dass die Domain als Zone bei Cloudflare verwaltet wird. Die Registrierung bleibt bei Squarespace; nur die DNS-Verwaltung zieht um. Kosten: keine (kostenloser Tarif, Custom Domain für Worker kostenlos).

## 2. Was für die E-Mail unverändert bleiben muss

Diese Einträge werden beim Wechsel **nur übernommen, nie neu ausgedacht oder „modernisiert“**:

| Eintrag | Name | Zweck |
|---|---|---|
| MX | `@` | Zustellung an Google. Google sagt ausdrücklich: Funktionierende MX-Einträge nicht ändern, das kann eingehende E-Mails zurückweisen. Das gilt auch für die alte Variante mit 5 Einträgen (`ASPMX.L.GOOGLE.COM` usw.). Sie bleibt unverändert. |
| TXT (SPF) | `@` | `v=spf1 … include:_spf.google.com …`. Es darf **genau einen** SPF-Eintrag geben. |
| TXT (DKIM) | `google._domainkey` | Signatur von Google Workspace |
| TXT (DMARC) | `_dmarc` | Richtlinie für Fälschungen |
| TXT | `@` | `google-site-verification=…` (Bestätigung der Domain bei Google) |
| CNAME | `brevo1._domainkey`, `brevo2._domainkey` (Namen laut Brevo-Standard; der Gründer gleicht sie mit seiner Liste ab) | DKIM von Brevo. Bei Cloudflare **unbedingt „Nur DNS“ (graue Wolke)**: über den Proxy geleitet antwortet DNS mit Cloudflare-Adressen statt mit dem CNAME, und Brevo-E-Mails verlieren die Signatur. |
| TXT | `@` | `brevo-code:…` (Bestätigung bei Brevo). Falls der SPF-Eintrag `include:spf.brevo.com` enthält, bleibt er genau so. |
| weitere | – | Alle übrigen vorhandenen Einträge (z. B. Bestätigungen anderer Dienste). Sie werden vollständig übernommen. |

Die Prüfung `scripts/dns-stand.mjs` (GitHub-Ablauf „DNS-Stand“, nur auf Anforderung, nur lesend) vergleicht genau diese Einträge vorher und nachher:

- Sie gibt nur Prüfsummen und Ja/Nein-Merkmale aus, keine Einträge im Klartext.
- Weicht ein E-Mail-Eintrag ab, schlägt sie fehl. Seit 07.12.2026 auch für Brevo (beide DKIM-Einträge, Bestätigung) und mit dem Merkmal „DNSSEC aus“ (kein DS-Eintrag).

## 3. Ablauf (Gründer; Claude prüft nur)

### A. Vorbereitung (Tage vorher, ohne Wirkung)

1. **Registrar:** Squarespace (geklärt 07.12.2026). Nameserver werden dort unter „Domains → vivalink.me → DNS → Nameserver“ (Bezeichnung kann abweichen) auf „eigene Nameserver“ umgestellt.
2. **Vorher-Stand festhalten:** Claude startet den Ablauf „DNS-Stand“ (nur lesend). Die Ausgabe ist der Vergleichsmaßstab.
3. **Alle DNS-Einträge sichern:**
   - Der Gründer exportiert oder fotografiert die vollständige DNS-Liste beim heutigen Anbieter.
   - Das ist kein Daten-Backup, sondern die Vorlage für Schritt B3.
   - Ablage nur im privaten Repository (`vivalink-verwaltung-intern/domain/DNS-VORHER.md`), nicht im öffentlichen.
   - Dabei auch Einträge notieren, die Squarespace selbst anlegt (z. B. „Squarespace Defaults“); sie entfallen beim Wechsel bewusst, nur `www` und `@` (Webseite) werden ersetzt.
4. **Squarespace-Webseite nicht kündigen**, bevor der Wechsel bestätigt funktioniert. Sie ist der Rückweg.
5. **Domain in Cloudflare vorab anlegen (ohne Wirkung):** Eine neu hinzugefügte Zone bleibt „ausstehend“, solange die Nameserver nicht umgestellt sind – nichts ändert sich. So lassen sich alle Einträge in Ruhe übernehmen und mit A3 abgleichen, Tage vor dem eigentlichen Wechsel. Das ist eine Kontoeinstellung bei Cloudflare und wird vom Gründer nach Freigabe ausgeführt (das Agent-Token hat bewusst keine Rechte an Zonen).
6. **Neue Webseite fertig und geprüft** unter der Vorschau-Adresse:
   - Die Überwachung führt sie getrennt als „Neue Webseite“.
   - Sie unterscheidet sie per Kopfzeile `server` von Squarespace.

### B. Wechsel (ruhiger Zeitpunkt, z. B. Wochenende früh)

1. **DNSSEC:** beim Gründer laut Squarespace deaktiviert. Unmittelbar vorher bestätigt „DNS-Stand“ das (Merkmal „DNSSEC aus“). Wäre doch ein DS-Eintrag vorhanden: abbrechen, erst ausschalten und die angegebene Zeit abwarten – sonst „SERVFAIL“, die Domain wäre insgesamt nicht auflösbar, **auch die E-Mail**.
2. **Domain in Cloudflare** (falls nicht schon in A5 angelegt; kostenloser Tarif, „Full setup“).
   - Cloudflare liest vorhandene Einträge ein, **erkennt aber nicht zwingend alle**.
3. **Einträge abgleichen:** Jeden Eintrag aus A3 mit der Liste in Cloudflare vergleichen, besonders alle Einträge aus Abschnitt 2.
   - MX- und TXT-Einträge **nicht über Cloudflare leiten** (sie haben ohnehin keinen Proxy).
   - Alle CNAME-Einträge außer der Webseite (insbesondere Brevo) auf **„Nur DNS“** stellen; Cloudflare schlägt beim Einlesen teils „Proxied“ vor.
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
| Webseite fehlerhaft, E-Mail ok | Custom Domain im Worker entfernen und den `www`-Eintrag (und `@`) wieder auf die alten Squarespace-Werte setzen (aus A3). Wirkt in Minuten, weil die Nameserver bei Cloudflare bleiben. Squarespace ist noch nicht gekündigt. **Das ist der bevorzugte Rückweg.** |
| E-Mail gestört | Einträge aus A3 in Cloudflare exakt wiederherstellen (wirkt schnell). Notfalls die Nameserver beim Registrar auf `ns-cloud-c1…c4.googledomains.com` zurückstellen – dort bleiben die bisherigen Einträge erhalten; das wirkt aber erst nach bis zu 48 Stunden. |
| Domain gar nicht auflösbar (SERVFAIL) | DNSSEC/DS-Eintrag beim Registrar prüfen und entfernen (siehe B1). |

Die Ausbreitung von DNS-Änderungen kann bis zu 48 Stunden dauern, bei MX laut Google bis zu 72 Stunden.

## 5a. Zeitplan (Zielzeitraum, nicht verbindlich)

Ziel: Wechsel vor der Abo-Verlängerung am 11.01.2027 abschließen und prüfen, damit der Gründer das Squarespace-Abo vorher selbst beenden kann. Gelingt das nicht sicher, wird ein weiterer Monat bezahlt und der Wechsel später im Januar oder im Februar durchgeführt.

| Wann | Was | Wer |
|---|---|---|
| bis Mitte Dezember | Vollständige DNS-Liste sichern (A3); „DNS-Stand“ als Vorher-Stand (Claude, lesend) | Gründer / Claude |
| Dezember | Neue Webseite inhaltlich fertigstellen und unter der Vorschau-Adresse prüfen (Inhalte, Impressum, Datenschutzerklärung, Links, Formulare, Darstellung auf iPhone/iPad) | Gründer (Inhalte), Claude (lesende Prüfung) |
| Ende Dezember | Zone in Cloudflare vorab anlegen und Einträge abgleichen (A5, ohne Wirkung); Freigabe des Wechseltermins | Gründer |
| Wochenende Anfang Januar (z. B. 02.–04.01.2027) | Nameserver-Wechsel (B1–B5), danach Custom Domain (B6–B7) | Gründer, Claude prüft lesend |
| 1–3 Tage danach | Prüfung (C): DNS-Stand, Überwachung, Test-E-Mails über Google und Brevo, Webseite auf Geräten | Gründer / Claude |
| vor dem 11.01.2027 | **erst nach vollständig bestandener Prüfung:** Squarespace-Webseitenabo beenden | nur Gründer |

**Abbruchkriterien** (dann zurück und neuer Termin): eine E-Mail-Prüfung in „DNS-Stand“ schlägt fehl; Test-E-Mail kommt nicht an; Webseite unter `www.vivalink.me` nach 24 Stunden nicht stabil per HTTPS erreichbar.

## 5b. Vor dem Beenden des Squarespace-Abos klären (Gründer)

- Bestätigung bei Squarespace (Hilfe-Seite oder Support), dass das Beenden des **Webseiten**abos die **Domain** nicht berührt. Die Domain wird getrennt über Google Workspace verlängert; das spricht dafür, ist aber vorher zu bestätigen.
- Inhalte, die nur auf Squarespace liegen (Texte, Bilder, Formularantworten, Newsletter-Listen, Bestellungen), vorher exportieren; nach dem Ende des Abos sind sie nicht mehr sicher verfügbar.
- Ob ein Squarespace-Formular oder eine Squarespace-E-Mail-Kampagne aktiv genutzt wird, die die neue Webseite ersetzen muss.

## 6. Hinweis WHOIS-Datenschutz

Derzeit deaktiviert: Je nach Registrierungsstelle können Name, Anschrift, E-Mail oder Telefonnummer des Inhabers öffentlich abrufbar sein. Für den Wechsel ist das unerheblich. Ob der kostenlose Datenschutz bei Squarespace aktiviert wird, entscheidet der Gründer (Kontoeinstellung; Claude ändert nichts).

## 7. Quellen und Grenzen der Prüfung

Die offiziellen Hilfeseiten von Google und Cloudflare konnte Claude **nicht direkt abrufen**, weil die Netzwerkregeln der Arbeitsumgebung das verhindern. Die Aussagen oben beruhen auf Suchergebnissen, die diese Seiten zusammenfassen:

- Google: „Set up MX records for Google Workspace“ (support.google.com/a/answer/61158)
- Cloudflare: „Disable DNSSEC“ (developers.cloudflare.com/learning-paths/get-started/add-domain-to-cf/disable-dnssec)
- Cloudflare: „Custom Domains“ für Workers (developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- Cloudflare: „Full setup“ (developers.cloudflare.com/dns/zone-setups/full-setup/setup/)

Vor dem Wechsel liest der Gründer die genannten Seiten selbst oder gibt die Abrufbarkeit frei. Abweichungen gehen vor diesem Plan.
