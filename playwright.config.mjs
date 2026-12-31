import { defineConfig, devices } from "@playwright/test";

// Lokal: Chromium (auch mit iPhone-/iPad-Bildschirm). In GitHub Actions zusätzlich WebKit (Safari-Technik).
const webkit = !!process.env.CI || !!process.env.PW_WEBKIT;
// ab 2.42.0 (Testeffizienz): reine Server-/Node-Tests (kein Browser, keine Seite) laufen einmal im Projekt „node“ statt in
// jedem Browser-Projekt (vorher bis zu 5× dieselbe Prüfung). Kein Test entfällt; WebKit ist für diese Dateien bedeutungslos,
// weil sie keinen Browser öffnen. Live- und Bereitstellungstests bleiben, wie von ihren Abläufen aufgerufen, in chromium-desktop.
const NUR_NODE = ["ki-160", "ki-versuch-270", "ki-vorlage-269", "agent-1230", "zielbewertung-268", "ki-vergleich-267", "ki-ursache-266", "ki-leer-266", "ki-format-266", "ki-festschreibung-265", "ki-wiederholung-265", "ki-folgen-265", "selbstdiagnose-265", "tests-auswahl-264", "ki-festschreibung-264", "ki-folgen-264", "ki-sparsam-263", "agent-recherche-263", "ki-selbstpruefung-262", "ci-261", "ki-werkzeug-261", "ci-kette-261", "agent-1210", "ki-regeln-258", "agent-vorbericht-1200", "ki-kontext-256", "ki-gezielt-257", "ki-verankerung-260", "ci-einordnung-260", "ci-kette-260", "ki-auftrag-257", "ki-einrueckung-257", "ki-auftrag-256", "agent-255", "ki-verbesserung-255", "ci-254", "ci-257", "ki-qualitaet-254", "agent-254", "ki-abnahme-253", "agent-252", "agent-1700", "agent-1800", "agent-1120", "ki-korrektur", "ki-reparatur", "ki-code", "ki-ablauf", "ki-antwort-249", "ki-250", "ki-251", "ci-249", "recherche", "agent-1130", "agent-appstore", "agent-auftrag", "agent-core", "agent-daten-150", "agent-email", "agent-ueberwachung", "agent-update-130", "agent-update-133", "agent-update-140", "agent-update", "agent-web", "anbindungen-233", "dns-stand", "systemstand", "testports", "token-pruefung", "ueberwachung-probe", "vl-test-sync"].map((n) => new RegExp("[\\/]" + n + "\\.spec\\.mjs$"));
// ab 2.53: PW_PORT trennt parallele Arbeitsverzeichnisse (eigener Testserver je Verzeichnis, nie ein fremder). Standard 4173.
// Browser-Tests erlauben nur 4173 (tests/helpers.mjs); ein anderer Port ist nur für die Node-Tests gedacht.
const PORT = Number(process.env.PW_PORT || 4173);
const iphone = devices["iPhone 15"],
  ipad = devices["iPad (gen 7)"];

export default defineConfig({
  testDir: "tests",
  timeout: process.env.CI ? 60_000 : 30_000, // GitHub Actions ist langsamer (zusätzlich WebKit und echter Worker)
  // Gesamtzeitgrenze in GitHub Actions: endet die Suite nicht (Lauf auf main am 04.12.2026 nach 62 Min. von GitHub ohne
  // Protokoll abgebrochen), beendet Playwright sie selbst mit Fehler, Protokoll und Bericht der unfertigen Tests –
  // rechtzeitig vor der Zeitgrenze des Ablaufs. Kein Test wird dadurch übersprungen oder abgeschwächt.
  // 2.40 (10.12.2026): 40 → 52 Min. Suite ~32–34 Min. (2.39), aber am 10.12. lief derselbe Stand auf GitHub-Rechnern
  // gleichmäßig 15–36 % langsamer (alle Tests, lokal gemessen kein Unterschied 2.39/2.40) → Grenze nach 40 Min. erreicht.
  // 2.55 (21.12.2026): 52 → 66 Min. Die Suite ist auf ~3.900 Läufe gewachsen (2 Worker auf dem GitHub-Rechner) und braucht
  // dort 50–53 Min.; der Lauf auf PR #86 erreichte die alte Grenze nach 3.503 bestandenen Tests ohne einen echten Fehler
  // (die zwei als fehlgeschlagen gemeldeten Sprachtests wurden von der Zeitgrenze abgebrochen, 14 liefen nicht mehr).
  globalTimeout: process.env.CI ? 66 * 60_000 : 0,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // ab 2.59: „github“ schreibt jeden fehlgeschlagenen Test als öffentliche Anmerkung (Datei, Zeile, Meldung) – Grundlage der
  // Fehlerlage in der App und der Selbstdiagnose (js/ci.js), ohne Protokolle mit Zugangsdaten lesen zu müssen
  reporter: process.env.CI ? [["list"], ["github"], ["html", { open: "never" }]] : [["list"]],
  use: { baseURL: "http://127.0.0.1:" + PORT, trace: "off", serviceWorkers: "block" },
  webServer: { command: "node tests/server.mjs", env: { PORT: String(PORT) }, url: "http://127.0.0.1:" + PORT + "/index.html", reuseExistingServer: !process.env.CI && !process.env.PW_EIGENER_SERVER }, // PW_EIGENER_SERVER: nie einen fremden Server mitbenutzen (isolierte Korrekturtests, scripts/ki-korrektur.mjs)
  projects: [
    { name: "node", testMatch: NUR_NODE, use: { browserName: "chromium" } },
    { name: "chromium-desktop", testIgnore: NUR_NODE, use: { browserName: "chromium" } },
    { name: "chromium-iphone", testIgnore: NUR_NODE, use: { ...iphone, browserName: "chromium", defaultBrowserType: undefined } },
    { name: "chromium-ipad", testIgnore: NUR_NODE, use: { ...ipad, browserName: "chromium", defaultBrowserType: undefined } },
    ...(webkit
      ? [
          { name: "webkit-iphone", testIgnore: NUR_NODE, use: { ...iphone } },
          { name: "webkit-ipad", testIgnore: NUR_NODE, use: { ...ipad } },
        ]
      : []),
  ],
});
