/* Ausgabekanal: "prod" = deine Vivalink AI, "test" = getrennte Testversion.
   Der Test-Build (scripts/build-test.mjs) ersetzt diese Datei. */
window.VL_CHANNEL = "prod";
/* Synchronisierungs-Server (eigener Cloudflare Worker, kostenlos; getrennt von der Webseite vivalink.me).
   Aktiv erst, wenn auf dem Gerät eine Synchronisierung eingerichtet wird. Tests können die Adresse vorher setzen. */
window.VL_SYNC_URL = window.VL_SYNC_URL ?? "https://vivalink-sync.hidden-art-0326.workers.dev";
/* Verwaltungsanbindung (Supabase Edge Function „management-kpis“, Free-Tarif): nur zusammengefasste Kennzahlen.
   Aktiv erst, wenn das Gerät mit einem Einmalcode aus der Verwaltung gekoppelt wurde; vorher wird nichts gesendet. */
window.VL_KPI_URL = window.VL_KPI_URL ?? "https://frzeeylzbhpyimqoggzj.supabase.co/functions/v1/management-kpis";
/* KI-Gegenstelle (Cloudflare Workers AI, kostenloses Kontingent) – Worker „vivalink-ki“, wird erst nach Freigabe bereitgestellt.
   Ohne Wirkung, bis du in „KI-Chat › KI-Einstellungen“ das KI-Modell einschaltest (nur möglich, wenn erreichbar). */
window.VL_KI_URL = window.VL_KI_URL ?? "https://vivalink-ki.hidden-art-0326.workers.dev";
/* Hintergrund-Agent (Cloudflare Worker „vivalink-agent“, kostenlos; bereitgestellt nach Freigabe am 02.12.2026).
   Bedienbar nur mit dem eigenen Gerätespeicher (Tresor); die Zuordnung geschieht automatisch über das Aufgaben-Postfach. */
/* Der Agent prüft den Gerätezugang am produktiven Synchronisierungs-Server und nimmt nur Anfragen der veröffentlichten
   App-Adresse an – von anderen Adressen (Tests, Testversion) oder mit einem anderen Server bleibt er aus. */
/* ab 2.59: öffentliche, nur lesende GitHub-Schnittstelle für die Fehlerlage der automatischen Prüfläufe (ohne Zugangsdaten).
   Nur in der veröffentlichten App; Tests und Testversion fragen nichts ab. */
window.VL_CI_URL = window.VL_CI_URL ?? (location.origin === "https://vivalink-management.github.io" && location.pathname.startsWith("/vivalink-ai/") && window.VL_CHANNEL === "prod" ? "https://api.github.com/repos/vivalink-management/vivalink-ai" : "");
window.VL_AGENT_URL =
  window.VL_AGENT_URL ??
  (location.origin === "https://vivalink-management.github.io" && window.VL_SYNC_URL === "https://vivalink-sync.hidden-art-0326.workers.dev" ? "https://vivalink-agent.hidden-art-0326.workers.dev" : "");
