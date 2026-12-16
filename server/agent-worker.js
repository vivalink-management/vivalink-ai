// Cloudflare Worker „vivalink-agent“ (Hintergrund-Agent, Baustein A) – VORBEREITET, NICHT BEREITGESTELLT.
// Zeitplan alle 15 Minuten (kostenlos), arbeitet auch bei ausgeschalteten Geräten. Logik: server/agent-core.mjs.
// Bindungen: AGENT (eigene D1-Datenbank des Agenten) · DB (D1 der Synchronisierung, NUR zum Prüfen des Gerätezugangs).
// Keine Geheimnisse im Code; spätere Zugänge (E-Mail, Instagram …) nur als Worker-Secrets.
import { handleAgent, runCron } from "./agent-core.mjs";
import { agentStore, readOnlyVault } from "./agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "./agent-auftrag-store.mjs";

// ab 1.6.0: auftraege = gemeinsame Auftragswarteschlange (D1 des Agenten); postfach = NUR LESEND das Ergebnisfach des
// gekoppelten Claude-Postfachs (Nachweis der Einmal-Kennung), kein Schreiben in die Synchronisierung
const deps = (env) => ({ store: agentStore(env.AGENT), vaultStore: readOnlyVault(env.DB), auftraege: auftragStore(env.AGENT), postfach: readOnlyPostfach(env.DB), env, connectors: {} });

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || "";
    const reqOrigin = request.headers.get("origin");
    const cors = { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "authorization, content-type", "access-control-max-age": "86400", vary: "origin" };
    const url = new URL(request.url);
    // Browser: nur die eigene App. Ohne Herkunft (Wächter in GitHub Actions) nur die öffentliche Statusabfrage.
    // Ausnahme: Rückruf der Google-Zustimmung (Weiterleitung von Google, geschützt durch einen einmaligen Zustand)
    // ab 1.6.0: Claude-Kanal und KI-Nachweis (Server-zu-Server, eigene Prüfung über Einmal-Kennung bzw. Sitzung); ab 1.8.1 auch der Prüfaufruf
    const offen = (request.method === "GET" && (url.pathname === "/v1/agent/health" || url.pathname === "/v1/agent/google/rueckruf")) || (request.method === "POST" && /^\/v1\/agent\/(claude\/(sitzung|auftraege|annehmen|ergebnis|abbrechen|ki-probe)|ki-nachweis)$/.test(url.pathname)) || (request.method === "POST" && /^\/v1\/agent\/technik\/(auftrag|ergebnis)$/.test(url.pathname)); // ab 1.13.0: Korrekturablauf (GitHub-OIDC, eigene Prüfung im Kern)
    if (reqOrigin ? reqOrigin !== origin : !offen) return new Response("forbidden", { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    try {
      const r = await handleAgent(
        { method: request.method, path: url.pathname, auth: request.headers.get("authorization"), body: request.method === "POST" ? await request.text() : null, client: request.headers.get("cf-connecting-ip") || "", query: url.search },
        deps(env),
      );
      return new Response(r.body, { status: r.status, headers: { ...r.headers, ...cors } });
    } catch (e) {
      return new Response(JSON.stringify({ error: "server" }), { status: 500, headers: { "content-type": "application/json", ...cors } });
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCron(deps(env)));
  },
};
