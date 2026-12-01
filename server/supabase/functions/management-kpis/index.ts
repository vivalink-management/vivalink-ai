// Supabase Edge Function „management-kpis“ – NICHT BEREITGESTELLT.
// Bereitstellung nur nach gesonderter Freigabe des Gründers, zuerst in einer getrennten Supabase-Testumgebung.
// Bereitstellungsordner erzeugen (kopiert kpi-core.mjs, kpi-pg.mjs und mapping.json dazu):
//   node scripts/verwaltung.mjs bundle <mapping.json> <zielordner>
// Wichtig: ohne JWT-Prüfung des Gateways bereitstellen (verify_jwt = false), denn die Management AI meldet sich
// mit ihrem widerrufbaren Gerätezugang an, nicht mit einem Supabase-Konto.
// Datenbankzugang: SUPABASE_DB_URL stellt Supabase der Funktion automatisch bereit (serverseitig, nie im Browser).
// Jede Abfrage läuft in der eingeschränkten Rolle management_ai (siehe Migration und kpi-pg.mjs).
import postgres from "npm:postgres@3.4.9";
import { handleKpi, KPI_KEYS } from "./kpi-core.mjs";
import { pgRepo } from "./kpi-pg.mjs";
import mapping from "./mapping.json" with { type: "json" };

// fetch_types: false – keine automatische Katalogabfrage beim Verbindungsaufbau (sonst liefe sie außerhalb der eingeschränkten Rolle)
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, fetch_types: false, max: 2, idle_timeout: 20, connect_timeout: 5, onnotice: () => {} });
const ORIGIN = Deno.env.get("VL_ALLOWED_ORIGIN") ?? "https://vivalink-management.github.io";
// Versionskennung (beim Erzeugen der Einzeldatei eingesetzt); GET …/version zeigt sie an. Nur ein Hinweis auf die Fassung,
// KEIN kryptografischer Nachweis über den bereitgestellten Code: Die Kennung steht fest im Code und bliebe bei einer
// veränderten Datei gleich. Maßgeblich ist die SHA-256-Prüfsumme der vollständigen Datei vor dem Einfügen (ANLEITUNG.md).
const BUILD = "entwicklung";
// Fehler einzelner Auswertungen nur als Schlüssel protokollieren (keine Datenbankmeldungen mit Inhalten)
const repo = pgRepo(sql, mapping, KPI_KEYS, { onError: (key: string) => console.warn("Auswertung nicht lesbar:", key) });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const cors: Record<string, string> = { "access-control-allow-origin": ORIGIN, "access-control-allow-headers": "authorization, content-type, accept", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-max-age": "600", vary: "origin" };
  if (origin && origin !== ORIGIN) return new Response('{"error":"forbidden"}', { status: 403, headers: { "content-type": "application/json" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  // Nur zur Kontrolle nach der Bereitstellung: welche Fassung läuft (keine Daten, keine Datenbankabfrage)
  if (req.method === "GET" && new URL(req.url).pathname.replace(/\/+$/, "").endsWith("/version"))
    return new Response(JSON.stringify({ format: "vivalink-kpis-version", build: BUILD }), { status: 200, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
  const body = req.method === "POST" ? (await req.text()).slice(0, 2000) : null;
  // query/accept: nur für die Wahl des Formats (v2 auf Anforderung; ohne Anforderung unverändert v1)
  const u = new URL(req.url);
  const r = await handleKpi({ method: req.method, path: u.pathname, query: u.search.slice(0, 200), accept: (req.headers.get("accept") ?? "").slice(0, 200), auth: req.headers.get("authorization") ?? "", body }, repo);
  return new Response(r.body, { status: r.status, headers: { ...r.headers, ...cors, "x-content-type-options": "nosniff" } });
});
