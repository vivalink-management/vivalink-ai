/* Baustein B (ab 2.21): Ursachenkatalog für technische Störungen – gemeinsam genutzt von der App (Meldungen an Claude,
   Anzeige unter „Mehr › Autonomie“) und der Selbstdiagnose in GitHub Actions (scripts/selbstdiagnose.mjs).
   Jede Störung bekommt: wahrscheinliche Ursachen (nach Wahrscheinlichkeit), wie man sie prüft, einen konkreten
   Lösungsvorschlag, eine Risikostufe und den Rückweg. Risikostufen:
   - niedrig: nur Tests, Dokumentation oder Hinweise; keine Wirkung auf Daten oder Nutzer
   - mittel: Programmkorrektur der App (eigener Zweig, vollständige Tests; Veröffentlichung nur mit Freigabe)
   - hoch: Daten, Synchronisierung, Worker, Datenbanken oder Bereitstellungen – immer Freigabe des Gründers vorher
   Der Katalog enthält keine Unternehmensdaten und löst selbst nichts aus. */
const URSACHEN = [
  {
    id: "speicher",
    match: /^err:storage\.(save|load|probe)$/,
    titel: "Gerätespeicher nicht nutzbar",
    ursachen: ["Speicher des Geräts fast voll", "Privater Modus in Safari (kein dauerhafter Speicher)", "iOS hat Website-Daten gelöscht (lange nicht geöffnet)"],
    pruefung: "Speicherschätzung des Browsers und Diagnose ansehen; tritt der Fehler auf iPhone und iPad auf?",
    vorschlag: "Kein Programmfehler wahrscheinlich: Speicher freigeben bzw. App vom Home-Bildschirm öffnen. Falls nur ein Gerät betroffen ist, synchronisiert das andere den Stand zurück.",
    risiko: "niedrig",
    rueckweg: "Automatische Sicherungspunkte auf dem Gerät und verschlüsselter Stand im Gerätespeicher bleiben erhalten.",
  },
  {
    id: "beschaedigt",
    match: /^err:storage\.corrupt$/,
    titel: "Gespeicherte Daten beschädigt",
    ursachen: ["Abbruch beim Schreiben (App im Hintergrund beendet)", "Fehler einer Migration bei einem Update"],
    pruefung: "Original wird aufbewahrt; Diagnose zeigt den verwendeten Sicherungspunkt. Mit dem Original einen Test nachstellen.",
    vorschlag: "Reparaturregel für genau diesen Schaden ergänzen (Test mit dem nachgestellten Zustand), keine Daten verwerfen.",
    risiko: "hoch",
    rueckweg: "Sicherungspunkt wiederherstellen; das Original bleibt unverändert aufbewahrt.",
  },
  {
    id: "migration",
    match: /^err:migration\.safety$/,
    titel: "Sicherheitskopie vor einem Update nicht bestätigt",
    ursachen: ["Gerätespeicher voll", "Schreibfehler des Browsers"],
    pruefung: "Speicherschätzung; ist die Kopie „safety-v…“ vorhanden und vollständig?",
    vorschlag: "Speicher freigeben; die App wiederholt die Kopie beim nächsten Start. Kein Update-Rückbau ohne bestätigte Kopie.",
    risiko: "hoch",
    rueckweg: "Vorherige App-Version bleibt nutzbar (Datenformat additiv).",
  },
  {
    id: "sync-programm",
    match: /^err:sync\.(merge|intern|selbsttest)$/,
    titel: "Programmfehler in der Synchronisierung",
    ursachen: ["Unerwartete Datenform beim Zusammenführen", "Fehler nach einer Änderung am Datenformat"],
    pruefung: "Selbsttest der Synchronisierung; Fehlermeldung mit Datei und Zeile; Zustand mit künstlichen Daten nachstellen.",
    vorschlag: "Korrektur mit Regressionstest (beide Geräte, verlustfreies Zusammenführen); Veröffentlichung nur nach Freigabe.",
    risiko: "hoch",
    rueckweg: "Rückgängig-Punkt vor jeder Synchronisierung; vorherige App-Version (Zusammenführen ist rückwärtsverträglich).",
  },
  {
    id: "sync-groesse",
    match: /^err:sync\.groesse$|^sync-prognose$/,
    titel: "Datenmenge der Synchronisierung an der Grenze",
    ursachen: ["Viele oder lange Chat-Nachrichten", "Große Einträge (Texte, Listen)"],
    pruefung: "Größe und Wachstum unter „Mehr › Synchronisierung“; Anteil je Bereich.",
    vorschlag: "Kostenlose Lösung: stärkere Kürzung älterer Chat-Nachrichten in der Übertragung (bleiben auf dem Gerät) oder Aufteilung in mehrere Einträge.",
    risiko: "mittel",
    rueckweg: "Nichts wird gelöscht; Übertragung kann auf die vorherige Stufe zurückgestellt werden.",
  },
  {
    id: "sync-netz",
    match: /^sync$/,
    titel: "Synchronisierung gestört",
    ursachen: ["Keine Internetverbindung", "Synchronisierungs-Server nicht erreichbar oder Tageskontingent erreicht", "Zugang widerrufen bzw. Schlüssel erneuert"],
    pruefung: "Öffentliche Statusabfrage des Servers (/v1/health); Gesundheitscheck des Hintergrund-Agenten (sync_down).",
    vorschlag: "Bei Server-Störung: Cloudflare-Status prüfen; bei widerrufenem Zugang neu koppeln. Daten bleiben auf beiden Geräten.",
    risiko: "mittel",
    rueckweg: "Geräte arbeiten unabhängig weiter und gleichen später verlustfrei ab.",
  },
  {
    id: "agent",
    match: /^agent$|^live:agent_(down|stale)$/,
    titel: "Hintergrund-Agent arbeitet nicht",
    ursachen: ["Zeitplan (Cron) des Workers läuft nicht", "Not-Aus aktiv", "Kontingent oder Datenbank-Grenze erreicht", "Fehler nach einer Bereitstellung"],
    pruefung: "Öffentliche Statusabfrage (/v1/agent/health: letzterLaufMin, notaus, stoerungen, version); Wächter-Lauf in GitHub Actions.",
    vorschlag: "Ist der Not-Aus an: nichts tun (gewollt). Sonst Fehler im Worker-Protokoll suchen und Korrektur mit Tests gegen wrangler dev vorbereiten; Neu-Bereitstellung nur nach Freigabe.",
    risiko: "hoch",
    rueckweg: "Not-Aus in der App; frühere Worker-Version mit „wrangler rollback“.",
  },
  {
    id: "kpi",
    match: /^kpi$/,
    titel: "Kennzahlen aus der Verwaltung nicht abrufbar",
    ursachen: ["Zugang widerrufen oder abgelaufen", "Supabase-Projekt im kostenlosen Tarif pausiert (lange inaktiv)", "Schnittstelle (Edge Function) geändert"],
    pruefung: "Fehlercode des letzten Abrufs; Kontrollabruf im privaten Repository; Status des Supabase-Projekts.",
    vorschlag: "Nur lesend analysieren. Änderungen an Supabase oder der Verwaltung ausschließlich nach gesonderter Freigabe.",
    risiko: "hoch",
    rueckweg: "Zuletzt geprüfte Kennzahlen bleiben gespeichert; keine automatische Änderung an der Verwaltung.",
  },
  {
    id: "programm",
    match: /^err:(js\.(error|promise)|render|cycle|undo\.snapshot)$/,
    titel: "Programmfehler in der App",
    ursachen: ["Fehler in einer Ansicht oder im Autonomie-Zyklus nach einer Änderung", "Unerwartete Daten (z. B. ältere oder unvollständige Einträge)"],
    pruefung: "Datei und Zeile aus der Fehlermeldung; Fehler mit künstlichen Daten im Test nachstellen (Chromium und WebKit).",
    vorschlag: "Korrektur auf eigenem Zweig mit Regressionstest, vollständige Testreihe; Veröffentlichung nach Freigabe.",
    risiko: "mittel",
    rueckweg: "Vorherige App-Version (Zusammenführung rückgängig machen); Daten bleiben unverändert.",
  },
  {
    id: "csp",
    match: /^err:csp$/,
    titel: "Sicherheitsrichtlinie blockiert eine Adresse",
    ursachen: ["Neue Adresse nicht in der Content-Security-Policy", "Fremdes Skript (z. B. Browser-Erweiterung)"],
    pruefung: "Blockierte Adresse in der Meldung mit der Liste in index.html vergleichen.",
    vorschlag: "Nur eigene, freigegebene Adressen aufnehmen; fremde Adressen bleiben blockiert.",
    risiko: "mittel",
    rueckweg: "Vorherige index.html.",
  },
  {
    id: "kennzahl-abgelehnt",
    match: /^err:kpi\.reject$/,
    titel: "Kennzahl von der Prüfung abgelehnt",
    ursachen: ["Widersprüchliche Werte aus der Verwaltung (Prüfregel verletzt)"],
    pruefung: "Welche Prüfregel? Kontrollabruf vergleichen.",
    vorschlag: "Kein Programmfehler der App: Ursache in der Verwaltung klären (nur lesend); bis dahin bleibt der Wert ausgeschlossen.",
    risiko: "niedrig",
    rueckweg: "Nicht nötig – abgelehnte Werte fließen nirgends ein.",
  },
  {
    id: "pages",
    match: /^live:(pages_drift|pages_down|version_mismatch)$/,
    titel: "Veröffentlichte App weicht vom freigegebenen Stand ab",
    ursachen: ["GitHub Pages hat die Bereitstellung noch nicht abgeschlossen oder ist fehlgeschlagen", "Zwischenspeicher (CDN) liefert alte Dateien", "Versionsnummern nicht gemeinsam erhöht"],
    pruefung: "Dateien der Webseite mit dem Stand von main vergleichen (Prüfsummen); Status der Pages-Bereitstellung.",
    vorschlag: "Nach 30 Minuten erneut prüfen; bleibt die Abweichung, Pages-Bereitstellung neu auslösen (Freigabe). Bei falschen Versionsnummern Korrektur mit Test.",
    risiko: "mittel",
    rueckweg: "Zusammenführung rückgängig machen (git revert) – Pages liefert dann den vorherigen Stand.",
  },
  {
    id: "worker-stand",
    match: /^live:worker_drift$/,
    titel: "Bereitgestellter Worker entspricht nicht dem Programmstand",
    ursachen: ["Änderung am Worker zusammengeführt, aber (noch) nicht bereitgestellt", "Bereitstellung zurückgerollt"],
    pruefung: "Version aus der Statusabfrage mit AGENT_VERSION in server/agent-core.mjs vergleichen.",
    vorschlag: "Bereitstellung mit wrangler deploy vorbereiten; ausführen nur nach Freigabe.",
    risiko: "hoch",
    rueckweg: "wrangler rollback auf die vorherige Version.",
  },
  {
    id: "tests-main",
    match: /^live:ci_failed$/,
    titel: "Automatische Tests auf main fehlgeschlagen",
    ursachen: ["Uhrzeit- oder datumsabhängiger Test", "Unzuverlässiger Test (Wettlauf, feste Ports)", "Echte Regression durch eine Änderung"],
    pruefung: "Fehlgeschlagene Tests und Laufzeit ansehen; lokal zur selben Uhrzeit bzw. mit vorgegebener Uhrzeit nachstellen; früheren Stand prüfen.",
    vorschlag: "Ursache reproduzieren, dann Test oder Code korrigieren (Tests nie abschwächen oder überspringen); eigener Zweig, Pull Request zur Freigabe.",
    risiko: "mittel",
    rueckweg: "Zusammenführung rückgängig machen, falls die App betroffen ist.",
  },
  {
    id: "gegenstelle",
    match: /^live:(ki_down|sync_down|app_offline)$/,
    titel: "Gegenstelle laut Gesundheitscheck gestört",
    ursachen: ["Cloudflare- oder GitHub-Störung", "Tageskontingent erreicht", "Fehler nach einer Bereitstellung"],
    pruefung: "Statusseiten der Anbieter; Gesundheitscheck des Agenten am Folgetag; Worker-Protokoll.",
    vorschlag: "Vorübergehende Störungen abwarten (App arbeitet offline weiter); bei Fehler nach Bereitstellung Rückweg vorschlagen (Freigabe).",
    risiko: "hoch",
    rueckweg: "wrangler rollback bzw. git revert.",
  },
];
/* Passenden Katalogeintrag zu einer Störung finden (Schlüssel wie in js/incident.js bzw. „live:<code>“) */
function ursacheFuer(key) {
  const k = String(key || "");
  return URSACHEN.find((u) => u.match.test(k)) || { id: "unbekannt", titel: "Unbekannte Störung", ursachen: ["Noch nicht im Katalog"], pruefung: "Fehlermeldung und Diagnose ansehen, Fehler mit künstlichen Daten nachstellen.", vorschlag: "Analyse durch Claude; Katalog anschließend ergänzen.", risiko: "mittel", rueckweg: "Vorherige Version." };
}
/* Zusätzliche Hinweise aus der Fehlermeldung (z. B. Datei und Zeile) */
function ursacheHinweis(detail) {
  const m = String(detail || "").match(/@ ([\w.-]+\.js):(\d+)/);
  return m ? "Fundstelle: " + m[1] + ", Zeile " + m[2] : "";
}
if (typeof module !== "undefined") module.exports = { URSACHEN, ursacheFuer, ursacheHinweis };
