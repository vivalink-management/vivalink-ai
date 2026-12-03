# Beschleunigter Entwicklungsplan: autonomes KI-Management bis 31.12.2026

Stand: 02.12.2026 · Grundlage: tatsächlicher Stand nach 2.18.2 (`docs/ENTWICKLUNGSSTAND.md`). Nichts hier ist umgesetzt; jede produktive Änderung braucht die Freigabe des Gründers. Keine Kosten.

## 1. Ausgangslage (belegt)

**Läuft bereits produktiv:**
- **App 2.18.2** auf iPhone und iPad, Synchronisierung Ende-zu-Ende verschlüsselt und komprimiert (41 KB, 2 % der Grenze).
- **Geprüfte Geschäftskennzahlen (v2)** aus der Verwaltung; der Parallelbetrieb läuft (Tag 2/7, Ende frühestens 07.12.).
- **KI-Chat und Sprachmodus** mit Llama 3.3 70B (Workers AI, kostenlos, Tagesbudget) und lokalem Assistenten.
  - Gedächtnis nur nach Bestätigung.
  - Lernen aus Maßnahmen (Phase 3).
- **Autonomie-Zyklus in der App:** Befunde, „Heute zu tun“, Entwürfe, Selbstreparatur eindeutiger Datenfehler. Er läuft nur, wenn die App geöffnet ist.
- **Geplante Claude-Aufgaben:** technische Wartung (wöchentlich), Instagram-Entwürfe und Wochenanalyse (wöchentlich), Störungsprüfung (zweimal täglich).
  - Störungsmeldungen der App gelangen über das Postfach zu Claude.
  - Korrekturen entstehen auf Zweigen, gemergt wird nur durch den Gründer.
- **Kontrollabruf** (GitHub Actions, dreimal täglich) im privaten Repository.

**Nicht vorhanden:**
- Arbeit im Hintergrund, während die App geschlossen ist (außer den Claude-Aufgaben).
- Anbindung von E-Mail, Webseite, Instagram (Veröffentlichung, Statistiken, Nachrichten), Kundenservice und Finanzen.

## 2. Ziel bis 31.12.2026 – was „nahezu vollständig autonom“ konkret heißen soll

| Bereich | Selbstständig (ohne Rückfrage) | Mit Freigabe per Fingertipp |
|---|---|---|
| Technik | Überwachen, Fehler erkennen, Ursache finden, Korrektur mit Tests als Pull Request, Live-Gesundheitsprüfung täglich | Merge, Veröffentlichung, Worker-Bereitstellung |
| E-Mail | Eingang lesen, einordnen (Kunde, Anfrage, Rechnung, Werbung), Zusammenfassung, Antwortentwurf, Wiedervorlage | Senden (später: Standardantworten nach Regel automatisch, Stufe wählbar) |
| Kundenservice | Anfragen aus E-Mail, Webseite und Instagram in einem Eingangskorb, Antwortvorschläge aus Playbook und FAQ, Fristen | Antworten an Kunden, Erstattungen, Zusagen |
| Instagram | Entwürfe, Zeitplan, Statistiken holen, aus Ergebnissen lernen | Veröffentlichen (nur freigegebene, unveränderte Beiträge – bereits gebaut) |
| Webseite | Besucherzahlen und Anfragen auswerten, Verbesserungsvorschläge | jede Änderung an der Webseite |
| Finanzen | Einnahmen (Stripe, geprüft), Ausgaben aus Belegen, Liquidität, Auffälligkeiten, Fristen | jede Zahlung oder Buchung nach außen; keine Steuerberatung |
| Management | Wochenplan, Prioritäten, Wirkungskontrolle, Trefferquote der eigenen Prognosen | strategische Entscheidungen |

Grundsatz bleibt: Alles mit Außenwirkung geschieht nur mit Freigabe oder nach einer Regel, die der Gründer ausdrücklich eingeschaltet hat. So steht es auch heute in POLICY (Stufen 0–3).

## 3. Architektur (wesentliche Änderung – braucht Freigabe)

- **Neuer Hintergrund-Worker `vivalink-agent`** im bestehenden Cloudflare-Konto (kostenloser Tarif):
  - eigene D1-Datenbank;
  - Zeitplan, zum Beispiel alle 15 Minuten;
  - unabhängig von `vivalink-sync` und der Webseite.
- **Aufgaben des Workers:**
  - Konnektoren abrufen: E-Mail, Instagram, Webseiten-Anfragen, Stripe lesend.
  - Ereignisse einordnen; Entwürfe mit Workers AI im vorhandenen Tagesbudget.
  - Alles in eine **Freigabe-Warteschlange** legen, die die App anzeigt und abarbeitet.
- **Datenschutz:**
  - Der verschlüsselte Tresor bleibt unlesbar für den Server.
  - Der Agent sieht nur die Daten der angebundenen Kanäle (E-Mails, Nachrichten).
  - Zugangsschlüssel liegen als Worker-Secrets vor, nie im Repository.
- **Schwere Analysen** übernehmen weiterhin die geplanten Claude-Aufgaben über das vorhandene Postfach (Claude Pro, keine API-Kosten).
- **Not-Aus:** ein Schalter in der App. Dazu Tageskontingente je Kanal und ein lückenloses Protokoll jeder Aktion.

## 4. Zeitplan (4 Wochen)

| Woche | Arbeit | Produktiv nötig (Freigabe/Gründer) |
|---|---|---|
| **03.–07.12.** (Parallelbetrieb läuft, nur Entwicklungszweige) | **A** Hintergrund-Rahmen `vivalink-agent` mit Warteschlange, Stufen, Protokoll, Kontingenten, Not-Aus – lokal mit `wrangler dev` und Attrappen getestet · **B** Selbstständige Fehlerbehebung ausbauen: täglicher Live-Gesundheitscheck (App, Worker, Verwaltung) in GitHub Actions; Störung → Zweig → Tests → Pull Request automatisch; Ergebnis zurück in die App · **C** Phase-4-Bausteine 1, 2, 4 (Erfahrungsregeln, Trefferquote, lokale Analysen) | nichts |
| **08.–14.12.** | Abschluss Parallelbetrieb (07.12.) · Freigabe für A + B (Bereitstellung) · **D** E-Mail: lesen, einordnen, Entwürfe · **E** Instagram: Veröffentlichung freigegebener Beiträge, Statistiken | E-Mail-Zugang (Anbieter), Meta-App und Business-Login, **neues Cloudflare-Token** |
| **15.–21.12.** | **F** Kundenservice-Eingangskorb (E-Mail, Instagram-Nachrichten, Webseiten-Formular), Antwortvorschläge, Fristen · **G** Webseite: Besucherzahlen (Cloudflare Web Analytics, kostenlos) und Anfragen | Zugriff auf die neue Webseite bzw. ihr Formular, Instagram-Nachrichten-Recht |
| **22.–31.12.** | **H** Finanzen: Stripe nur lesend, Ausgaben aus Belegen (Foto/CSV), Liquidität, Fristen · **I** Gesamttest, Autonomiestufen je Bereich, Dokumentation, Übergabe | Stripe-Schlüssel mit nur Leserechten (optional) |

Freigabe 4 (Admin-Webseite) und 5 (Stufe D) bleiben unberührt und sind nicht Voraussetzung.

## 5. Was schon während des Parallelbetriebs auf eigenen Zweigen möglich ist

- **A, B, C vollständig:** Code, Tests, lokaler Worker, keine Bereitstellung.
- **Konnektor-Code für D–H mit Attrappen:** IMAP oder Gmail/Graph, Instagram Graph API, Stripe, Formular-Webhook. Danach muss nur noch der echte Zugang eingetragen werden.
- **Keine Berührung des Parallelbetriebs:** kein Zugriff auf die Kennzahl-Schnittstelle, keine Änderung an `vivalink-sync`, der Verwaltung oder dem privaten Kontrollabruf.

## 6. Entscheidungen und Handlungen des Gründers

1. **Architekturfreigabe** für den Hintergrund-Worker `vivalink-agent` (Abschnitt 3).
2. **E-Mail-Anbieter** des Geschäftskontos (zum Beispiel Google Workspace, Microsoft 365, IONOS oder Strato). Davon hängt der Zugangsweg ab:
   - Google mit nicht geprüfter App: Die Zugänge laufen im Testmodus nach 7 Tagen ab. Mit Workspace-intern geht es dauerhaft.
   - Microsoft: Graph.
   - Sonst IMAP mit App-Passwort.
3. **Neue Webseite:** Wo läuft sie (Cloudflare, Wix, WordPress …)? Gibt es ein Kontaktformular?
4. **Instagram:** Meta-Entwickler-App anlegen. Sie ist kostenlos; die Anleitung steht in `INSTAGRAM-AUTOMATIK.md`.
5. **Cloudflare-Token:** Das bisherige Token gilt nur bis **02.12.2026**. Für jede weitere Worker-Bereitstellung wird ein neues gebraucht (Anleitung in `SYNCHRONISIERUNG.md`).
6. **Autonomiestufe je Bereich**, etwa ob Standardantworten an Kunden später ohne Rückfrage gehen dürfen. Vorschlag: zunächst alles mit Freigabe, nach zwei Wochen fehlerfreier Entwürfe stufenweise lockern.

## 7. Kosten und Grenzen (alles kostenlos)

| Dienst | Tarif |
|---|---|
| Cloudflare Workers | 100.000 Anfragen pro Tag |
| Cloudflare D1 | 5 GB |
| Workers AI | rund 10.000 Neurons pro Tag; die App deckelt auf 8.000 |
| GitHub Actions | im öffentlichen Repository unbegrenzt, im privaten 2.000 Minuten im Monat |
| Claude-Aufgaben | über das bestehende Abo, mit dessen Nutzungsgrenzen |
| Meta, Google/Microsoft, Stripe | Zugänge (APIs) kostenlos |

Es gibt keine bezahlten Dienste. Echtzeit-KI mit einem stärkeren Modell wäre kostenpflichtig und ist deshalb nicht geplant.

## 8. Realistische Einschätzung und Risiken

- Vier Wochen sind knapp. Erreichbar ist, dass Routinearbeit selbstständig läuft und Außenwirkung per Fingertipp freigegeben wird. „Vollständig ohne Freigabe“ ist für Kundenkommunikation und Geld weder sinnvoll noch geplant.
- **Externe Abhängigkeiten:**
  - Meta-App und Rechte.
  - Zugangsweg des E-Mail-Anbieters (Ablauf der Zugänge bei Google ohne Workspace).
  - Das Cloudflare-Token.
- **Qualität der Entwürfe:** Llama 3.3 70B ist gut für Einordnen und Entwürfe, aber nicht fehlerfrei. Deshalb bleibt die Freigabe, und ein Qualitätstest misst laufend.
- **Datenschutz:** Kunden-E-Mails werden im Worker verarbeitet (Cloudflare EU, Datenbank in der EU). Das sollte in die Datenschutzerklärung der Webseite aufgenommen werden; das ist eine Entscheidung des Gründers.
- **Weihnachtszeit:** Antworten von Meta, Google oder Microsoft können sich verzögern.

## 9. Empfohlener nächster Auftrag

**Baustein A – Hintergrund-Rahmen `vivalink-agent`** auf einem eigenen Entwicklungszweig, ohne Bereitstellung:
- Worker mit Zeitplan, Freigabe-Warteschlange, Autonomiestufen, Aktionsprotokoll, Tageskontingenten und Not-Aus.
- Anzeige und Abarbeitung in der App („Eingang“).
- Ein erster ungefährlicher Kanal zum Testen: der tägliche technische Gesundheitscheck. Er bildet zugleich den ersten Teil von Baustein B.
- Tests mit `wrangler dev`, Attrappen, WebKit sowie iPhone- und iPad-Größen.
- Danach: Vorlage der Architektur zur Freigabe.


## 10. Überarbeitung vom 03.12.2026: Stand, parallele Arbeitsstränge, frühere Fertigstellung

**Erledigt seit dem Plan:**
- Baustein A (Hintergrund-Agent) ist in Betrieb.
- Der KI-Worker ist abgesichert.
- Version 2.20.0 bringt die Antwortqualität für Aufgaben und Ziele.

**Unabhängige Stränge.** Sie können parallel entwickelt werden, jeweils auf einem eigenen Zweig und mit Attrappen getestet:

| Strang | Inhalt | Abhängig von | frühestens produktiv |
|---|---|---|---|
| 1 Antwortqualität II | Kennzahlen- und Entscheidungsbezug in Beratung; Prognose-Trefferquote; lokale Analysen (Phase-4-Bausteine 1, 2, 4) | nichts | laufend |
| 2 E-Mail (Metadaten) | Konnektor im Agenten, Eingangskorb in der App, „Google verbinden“ | Ihre Google-Einrichtung (Teil A, etwa 10 Min.) und Freigabe | wenige Tage nach der Einrichtung |
| 3 Instagram | Veröffentlichung freigegebener Beiträge, Statistiken | Meta-App (Ihr Schritt) und Freigabe | nach der Meta-Einrichtung |
| 4 Selbstständige Fehlerbehebung (Baustein B) | Live-Gesundheitscheck mit automatischem Pull Request und Ergebnis zurück in die App | nichts | sofort |
| 5 Finanzen | Einnahmen aus geprüften Kennzahlen, Belege per Foto oder CSV auf dem Gerät, Liquidität | nichts (nur lokal) | sofort |
| 6 Webseite | Besucherzahlen und Anfragen | Angaben zur neuen Webseite (Plattform, Formular) | nach Ihrer Angabe |
| 7 Kundenservice | gemeinsamer Eingang aus E-Mail, Instagram und Formular | Stränge 2, 3 und 6 | danach |

**Feste Reihenfolge nur dort, wo nötig:**
- Strang 7 braucht 2, 3 und 6.
- Freigabe 4/5 hängt am Ende des Parallelbetriebs (frühestens 07.12.).

**Vorschlag zur Beschleunigung:**
- Die Stränge 1, 4 und 5 sofort gemeinsam umsetzen; sie brauchen keine Zugänge.
- Parallel bereiten Sie die Google-Einrichtung (Teil A) und die Meta-App vor.
- Damit wäre eine weitgehend vollständige Version realistisch **um den 20.12.2026**, sofern die Zugänge rechtzeitig vorliegen.

**Ihre Schritte, gebündelt (einmalig, zusammen etwa 30 Minuten):**
1. Google-Einrichtung Teil A (`docs/EMAIL-DATENSPARSAM.md`).
2. Meta-Entwickler-App (`docs/INSTAGRAM-AUTOMATIK.md`).
3. Angaben zur neuen Webseite (Plattform, Kontaktformular).
4. Ein neues Cloudflare-Token vor dem 09.12., wenn bis dahin Worker-Änderungen anstehen.

## 11. Stand 03.12.2026 (abends): Beschleunigung, frühester Abschluss, Einrichtungsschritte

**Erledigt:**
- 2.21.0 ist veröffentlicht und live geprüft (Stränge 1, 4 und 5: Antwortqualität II, Fehlererkennung, Finanzen lokal).
- Konnektoren für die Stränge 2, 3, 6 und 7 sind vorbereitet, aber nicht angebunden.
- 2.22.0 (Fehler im Gedächtnis: leerer Inhalt) ist umgesetzt und wartet auf die Freigabe zur Veröffentlichung.

**Was während des Parallelbetriebs (bis frühestens 07.12.) sicher möglich ist.** Nichts davon berührt die Verwaltung, Supabase, Rork oder die geprüften Kennzahlen:

| Arbeit | sicher während des Parallelbetriebs? | Grund |
|---|---|---|
| App-Versionen ohne Änderung an Kennzahlen-Abruf und Kopplung (z. B. 2.22.0) | ja | Der Kontrollabruf und die Edge Function bleiben unberührt; die Live-Prüfung zeigt das je Version. |
| Konnektoren und Eingangskorb auf eigenen Zweigen mit Attrappen | ja | Kein externer Zugang, keine Bereitstellung. |
| Worker-Bereitstellungen (Agent, KI) | nur mit Freigabe, technisch unabhängig | Andere Worker; die Verwaltungsanbindung ist nicht betroffen. Dafür braucht es ein gültiges Cloudflare-Token. |
| Freigabe 4 (Admin-Website) und 5 (Stufe D) | nein | Erst nach dem Abschlussbericht des Parallelbetriebs. |

**Frühester realistischer Abschluss.** Voraussetzung ist, dass die Zugänge unten bis etwa 08.12. vorliegen:

| Strang | frühestens produktiv |
|---|---|
| 2 E-Mail (Metadaten) | etwa 3 Arbeitstage nach Google Teil A und neuem Cloudflare-Token |
| 3 Instagram | etwa 3 Arbeitstage nach der Meta-App |
| 6 Webseite | etwa 2 Arbeitstage nach den Angaben zur Webseite |
| 7 Kundenservice (gemeinsamer Eingang) | etwa 3 Arbeitstage nach den Strängen 2, 3 und 6 |

- Daraus ergibt sich als frühester Abschluss **etwa der 16.–18.12.2026**, statt bisher um den 20.12.
- Jede Veröffentlichung und jeder neue externe Zugang braucht weiterhin Ihre Freigabe; Wartezeiten darauf verschieben das Datum entsprechend.
- Ohne die Zugänge bleiben die Stränge 2, 3, 6 und 7 vorbereitet, aber inaktiv. Alles Übrige läuft weiter.

**Ihre Einrichtungsschritte, jetzt schon möglich.** Sie verursachen keine Kosten und aktivieren noch nichts:
1. **Neues Cloudflare-Token.** Es ist für jede Worker-Bereitstellung nötig, also für jede Anbindung eines Konnektors. Die Rechte sind dieselben wie beim bisherigen Token.
2. **Google Teil A** (`docs/EMAIL-DATENSPARSAM.md`), etwa 10 Minuten.
3. **Meta-Entwickler-App** (`docs/INSTAGRAM-AUTOMATIK.md`).
4. **Angaben zur neuen Webseite:** Plattform und Art des Kontaktformulars.

**Parallel weitergeführt, ohne neue Zugriffsrechte:**
- Google-Rückrufpunkt des Agenten (nur Code und Tests mit Attrappe).
- Eingangskorb-Ansicht in der App, gefüllt aus Attrappen.
- Laufende Selbstdiagnose und nächtliche Testreihe.

## 12. Anpassung an die Sicherheits- und Autonomierichtlinie (03.12.2026)

Verbindlich: `docs/RICHTLINIE-AUTONOMIE.md`. Sie **ersetzt** in den Abschnitten oben alle Stellen zu Veröffentlichung, Versand, Antworten an Kunden, Instagram-Nachrichten und Webseiten-Formular.

**Was wegfällt:**
- Instagram-Veröffentlichung (Strang 3) → nur noch **Statistiken lesen**, optional; Sie veröffentlichen selbst.
- Gmail-Entwürfe (`gmail.compose`) und Senden → Entwürfe nur in der App zum Kopieren.
- Instagram-Kommentare und -Nachrichten im Kundenservice → nicht gelesen, nicht beantwortet.
- Webseiten-Formular-Weiterleitung (Strang 6) → entfällt; nur Erreichbarkeit von außen, ohne Zugang.

**Angepasste Stränge:**

| Strang | Inhalt neu | Rechte | Zugang nötig |
|---|---|---|---|
| 2 E-Mail | Kopfzeilen lesen, einordnen, priorisieren; Antwortentwürfe in der App | `gmail.metadata` | Google Teil A, Cloudflare-Token |
| 3 Instagram (optional) | Statistiken lesen | `instagram_business_basic`, `instagram_business_manage_insights` | Meta-App; verzichtbar, wenn Sie Statistiken von Hand eintragen |
| 6 Webseite / Kunden-App | technische Überwachung (Erreichbarkeit, Version) | keine | keiner |
| 7 Kundenservice | Eingangskorb aus E-Mail-Kopfzeilen, Fristen, Antwortentwürfe | keine eigenen | keiner (nutzt Strang 2) |

**Auswirkung auf den Abschluss:** Weniger Abhängigkeiten (keine Webseiten-Angaben, kein Instagram-Nachrichtenrecht, keine Veröffentlichungslogik). Frühester Abschluss voraussichtlich **etwa 12.–15.12.2026** (Schätzung) statt 16.–18.12., sofern Cloudflare-Token und Google Teil A bis etwa 08.12. vorliegen und die Freigaben zeitnah erfolgen.

**Technische Durchsetzung:** App-Version 2.23.0 und Agent 1.1.0 (beide brauchen Ihre Freigabe; der Agent zusätzlich das neue Cloudflare-Token). Bis dahin gilt: Der Agent ist live auf höchstens Stufe 2 begrenzt (`AGENT_MAX_STUFE = 2`) und hat keine Konnektoren; er kann heute nichts senden oder veröffentlichen.

## 13. Stand 03.12.2026 (nach 2.23.0): Entscheidungen des Gründers und verbleibende Arbeiten

**Entscheidungen:**
- **Instagram:** keine Meta-Anbindung, weder Einrichtung noch Weiterentwicklung. Statistiken trägt der Gründer selbst ein. Ideen, Texte, Bilder, Pläne und Empfehlungen bereitet die App weiter ohne Kontozugriff vor.
- **Freigaben:** keine automatische Freigabe mehr (2.24.0); Freigabe und Veröffentlichung nur durch den Gründer.
- **Google:** nur `gmail.metadata`; keine Versand-, Lösch-, Änderungs- oder Entwurfsrechte. Antwortentwürfe über Kopfzeilen-Vorschlag und eingefügten Text (`docs/EMAIL-DATENSPARSAM.md`, Abschnitt 1a).
- **Cloudflare:** Der Gründer legt das Token an (kurze Gültigkeit empfohlen). Grenzen und Schadensbegrenzung: `docs/CLOUDFLARE-SICHERHEIT.md`. Bereitstellung des Agenten 1.1.0 nur mit separater Freigabe.
- **Selbstständige Fehlerbehebung:** nur nachweislich risikoarm und intern. Bei möglichen Nachteilen für Unternehmen, Konten, Daten oder produktive Systeme hält die Management AI an und holt die Zustimmung ein.

**Erledigt und in Betrieb:**
- App 2.23.0 mit technisch durchgesetzter Richtlinie.
- Synchronisierung, KI-Gegenstelle, Hintergrund-Agent 1.0 (Stufe 2, ohne Konnektoren).
- Fehlererkennung und Selbstdiagnose, Finanzen lokal, Antwortqualität II.

**Verbleibende Arbeiten bis zum vollständigen, getesteten Stand:**

| # | Arbeit | braucht | Aufwand (Schätzung) |
|---|---|---|---|
| 1 | **2.24.0** veröffentlichen: keine automatische Freigabe, Bereitstellungssperre, Doku | Ihre Freigabe | fertig, Tests grün |
| 2 | **Agent 1.1.0** bereitstellen. Dabei Prüfung vor und nach der Bereitstellung, dass fremde Worker unverändert sind. Beendet die Meldung der Selbstdiagnose. | Token, Ihre Freigabe | 0,5 Tage |
| 3 | **E-Mail-Baustein:** Google-Rückruf im Agenten (Code-Tausch, verschlüsselte Ablage des Erneuerungsschlüssels), „Google verbinden“ in der App, Eingangskorb, Entwurf aus Kopfzeilen und eingefügtem Text | Code und Tests jetzt; Google Teil A (Ihr Schritt, etwa 10 Min.), Bereitstellung mit Freigabe, Zustimmung Teil B | 3–4 Arbeitstage, davon die meisten jetzt schon möglich |
| 4 | **Kundenservice:** Eingangskorb aus E-Mail-Kopfzeilen, Fristen, Reihenfolge, Antwortgerüste | baut auf 3 auf | 1–2 Arbeitstage |
| 5 | **Webseite und Kunden-App überwachen:** öffentliche Erreichbarkeit und Version im täglichen Gesundheitscheck des Agenten, ohne Zugang und mit sehr wenigen Abrufen | Code und Tests jetzt; Bereitstellung mit Freigabe | 1 Arbeitstag |
| 6 | **Selbstständige Fehlerbehebung ausbauen:** Katalog risikoarmer interner Reparaturen. Jede mit Test, Risikobewertung, Protokoll und Rückweg. Alles mit möglichem Nachteil wird als „Entscheidung nötig“ vorgelegt, statt es auszuführen. | Code und Tests jetzt; Bereitstellung mit Freigabe | 2 Arbeitstage |
| 7 | Freigaben 4 und 5 (Admin-Website, Stufe D) | Ende des Parallelbetriebs und Ihre Entscheidung | **nicht vorzeitig** |
| 8 | Optional: eigenes Cloudflare-Konto für die Management AI (stärkste Begrenzung) | Ihre Entscheidung | 1 Arbeitstag mit Neukopplung |

**Parallel ab sofort, ohne neue Rechte und ohne Bereitstellung:** Arbeiten 3 (Code, Tests mit Attrappen), 4, 5 und 6.

**Voraussichtlicher Abschluss (Schätzung):** **etwa 12.–15.12.2026**. Voraussetzung: Token und Google Teil A bis etwa 08.12. und zeitnahe Freigaben. Wartezeiten auf Freigaben verschieben das Datum entsprechend. Der Verzicht auf Instagram verkürzt nichts weiter, weil die Anbindung schon optional war; er senkt aber Aufwand und Risiko.
