// Cloudflare Worker „vivalink-ki“ – VORBEREITET, NICHT BEREITGESTELLT (Freigabe des Gründers nötig).
// KI-Chat und Spracherkennung über Workers AI (Bindung „AI“, kein API-Schlüssel), Zugang nur für gekoppelte Geräte
// (Tresor-Zugang der Synchronisierung aus derselben D1-Datenbank, nur lesend; zusätzlich Tageszähler „ki:…“).
// Konfiguration: server/ki-wrangler.toml · Logik und Grenzen: server/ki-core.mjs
import { handleKi, parseOwners } from "./ki-core.mjs";
import { d1Store } from "./d1-store.mjs";

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || "";
    const reqOrigin = request.headers.get("origin");
    const cors = { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "authorization, content-type", "access-control-max-age": "86400", vary: "origin" };
    // nur die eigene App (Browser schicken immer einen Origin); andere Aufrufer ohne gültigen Zugang erhalten 401
    // ab 1.3.0: Ausnahme nur für den Korrekturablauf (GitHub Actions, kein Browser): POST /v1/ki/code ohne Origin,
    // Zugang ausschließlich mit GitHub-OIDC-Nachweis und nur bei KORREKTUR_AKTIV="1" (sonst 404)
    const url = new URL(request.url);
    const code = request.method === "POST" && url.pathname === "/v1/ki/code" && !reqOrigin;
    if (reqOrigin !== origin && !code) return new Response("forbidden", { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const models = String(env.KI_MODELS || "").split(",").map((x) => x.trim()).filter((x) => /^@cf\/[\w.\/-]+$/.test(x));
    const r = await handleKi(
      { method: request.method, path: url.pathname, auth: request.headers.get("authorization"), body: request.method === "POST" ? await request.text() : null, client: request.headers.get("cf-connecting-ip") || "" },
      // Eigentümer: Worker-Secret KI_OWNER (immer übergeben – ohne Eintrag wird jede Anfrage abgelehnt)
      // ab 1.1.0: Agent-Modus nur mit eingetragener Agent-Adresse (Rückfrage über Einmal-Kennung)
      { ai: env.AI, store: d1Store(env.DB), owners: parseOwners(env.KI_OWNER), ...(models.length ? { models } : {}), agentUrl: env.AGENT_URL || null, fetchFn: (...a) => fetch(...a), korrekturAktiv: env.KORREKTUR_AKTIV === "1", codeModell: env.CODE_MODELL || null },
    );
    return new Response(r.body, { status: r.status, headers: { ...r.headers, ...cors } });
  },
};
