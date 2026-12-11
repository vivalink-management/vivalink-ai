#!/usr/bin/env node
// Geschützte Bereitstellung des KI-Workers „vivalink-ki“ (ab App 2.41 / KI 1.1.0).
// Läuft NUR im GitHub-Ablauf .github/workflows/ki-bereitstellung.yml (Environment „ki-bereitstellung“, persönliche
// Freigabe des Gründers, nur Zweig main). Das Token kommt ausschließlich als Umgebungsvariable CLOUDFLARE_API_TOKEN aus
// dem Environment-Secret CLOUDFLARE_KI_API_TOKEN; es wird nie ausgegeben, gespeichert oder an andere Hosts gesendet.
//
// Ablauf (jeder Schritt bricht bei einem Fehler ab):
//   1. Konfiguration prüfen (scripts/check-deploy.mjs: nur vivalink-ki, keine Routen/Domains/fremden Datenbanken)
//   2. Token prüfen (scripts/pruefe-token.mjs: gültig, kontoeigen, befristet, NUR vivalink-ki, alles andere gesperrt)
//   3. Vorherige aktive Version festhalten (Rückkehrpunkt)
//   4. Neue Version HOCHLADEN, noch nicht aktiv (wrangler versions upload; vorhandene Secrets wie KI_OWNER bleiben)
//   5. Neue Version aktivieren (wrangler versions deploy <id>@100%)
//   6. Gesundheitsprüfung: /v1/ki/status liefert ok und die erwartete Version (KI_VERSION)
//   7. Bei jedem Fehler nach Schritt 5: automatische Rückkehr zur vorherigen Version und erneute Prüfung
// Trockenlauf (--probe): nur 1–3 und ein Bündel-Test ohne Hochladen (wrangler deploy --dry-run).
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pruefeToken } from "./pruefe-token.mjs";
import { pruefeKonfiguration } from "./check-deploy.mjs";
import { KI_VERSION } from "../server/ki-core.mjs";

export const WRANGLER = "wrangler@4.168.0";
export const WORKER = "vivalink-ki";
export const STATUS_URL = "https://vivalink-ki.hidden-art-0326.workers.dev/v1/ki/status";
export const ORIGIN = "https://vivalink-management.github.io";
const API = "https://api.cloudflare.com/client/v4";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* Nur GET an die Cloudflare-API (Ablesen der aktiven Version) – das Token geht nur an api.cloudflare.com */
async function cfGet(fetchFn, token, pfad) {
  const r = await fetchFn(API + pfad, { headers: { authorization: "Bearer " + token } });
  let j = null;
  try {
    j = await r.json();
  } catch {
    j = null;
  }
  return { ok: r.ok && j && j.success !== false, status: r.status, j };
}
export async function kontoErmitteln(fetchFn, token, vorgabe) {
  if (/^[0-9a-f]{32}$/.test(String(vorgabe || ""))) return vorgabe;
  const r = await cfGet(fetchFn, token, "/accounts?per_page=5");
  const L = r.ok && Array.isArray(r.j.result) ? r.j.result : [];
  return L.length === 1 && /^[0-9a-f]{32}$/.test(L[0].id) ? L[0].id : null;
}
export async function aktiveVersion(fetchFn, token, accountId) {
  const r = await cfGet(fetchFn, token, "/accounts/" + accountId + "/workers/scripts/" + WORKER + "/deployments");
  const d = r.ok && r.j.result && Array.isArray(r.j.result.deployments) ? r.j.result.deployments[0] : null;
  const v = d && Array.isArray(d.versions) ? d.versions.find((x) => x.percentage === 100) || d.versions[0] : null;
  return v && UUID.test(v.version_id) ? v.version_id : null;
}
export function versionAusAusgabe(text) {
  const m = String(text || "").match(/Worker Version ID:\s*([0-9a-f-]{36})/i) || String(text || "").match(/"version_id"\s*:\s*"([0-9a-f-]{36})"/i);
  return m && UUID.test(m[1]) ? m[1] : null;
}
/* Gesundheit: ok und erwartete Version; mehrere Versuche (Verteilung im Netz dauert einige Sekunden) */
export async function gesundheit(fetchFn, erwartet, { versuche = 6, warten = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let letzter = "";
  for (let i = 0; i < versuche; i++) {
    try {
      const r = await fetchFn(STATUS_URL, { headers: { origin: ORIGIN } });
      const j = r.ok ? await r.json() : {};
      letzter = "HTTP " + r.status + " Version " + (j.version || "–");
      if (r.ok && j.ok === true && j.service === "vivalink-ki" && (!erwartet || j.version === erwartet)) return { ok: true, version: j.version || null, agentModus: j.agentModus === true };
    } catch (e) {
      letzter = "nicht erreichbar";
    }
    if (i < versuche - 1) await warten(10000);
  }
  return { ok: false, detail: letzter };
}
/* wrangler ausführen; die Ausgabe wird nur nach Versionskennungen durchsucht und gekürzt protokolliert */
export function wranglerLauf(args) {
  const r = spawnSync("npx", ["-y", WRANGLER, ...args], { cwd: fileURLToPath(new URL("../server/", import.meta.url)), encoding: "utf8", env: process.env, timeout: 300000 });
  return { code: r.status, text: (r.stdout || "") + "\n" + (r.stderr || "") };
}

export async function bereitstellen({ fetchFn = fetch, token, accountId: vorgabe, run = wranglerLauf, log = console.log, probe = false, warten } = {}) {
  const schritte = [];
  const s = (name, ok, detail = "") => (schritte.push({ name, ok: !!ok, detail: String(detail).slice(0, 200) }), log((ok ? "✓ " : "✗ ") + name + (detail ? " – " + String(detail).slice(0, 200) : "")), ok);
  const ende = (ok, extra = {}) => ({ ok, schritte, ...extra });
  if (!token) return (s("Token vorhanden", false, "CLOUDFLARE_API_TOKEN fehlt (nur im Environment „ki-bereitstellung“)"), ende(false));
  // 1. Konfiguration
  const k0 = pruefeKonfiguration(await readFile(new URL("../server/ki-wrangler.toml", import.meta.url), "utf8"), "ki-wrangler.toml");
  const k = k0.ok && k0.name !== WORKER ? { ok: false, fehler: ["Name ist nicht " + WORKER] } : k0;
  if (!s("Konfiguration (nur vivalink-ki, keine Routen, Domains, fremden Datenbanken)", k.ok, k.ok ? "" : k.fehler.join("; "))) return ende(false);
  // 2. Token
  const accountId = await kontoErmitteln(fetchFn, token, vorgabe);
  if (!s("Konto ermittelt", !!accountId, accountId ? "" : "Kontokennung nicht ermittelbar – Variable CF_ACCOUNT_ID im Environment setzen")) return ende(false);
  const t = await pruefeToken({ fetchFn, token, accountId, erlaubt: [WORKER] });
  for (const e of t.ergebnisse) log("   " + (e.bestanden ? "✓" : "✗") + " " + e.name + " (" + e.detail + ")");
  if (!s("Token-Berechtigungen (nur " + WORKER + ", alles andere gesperrt)", t.bestanden)) return ende(false);
  // 3. Rückkehrpunkt
  const vorher = await aktiveVersion(fetchFn, token, accountId);
  if (!s("Vorherige Version festgehalten", !!vorher, vorher || "keine aktive Version gefunden – ohne Rückkehrpunkt keine Bereitstellung")) return ende(false);
  if (probe) {
    const d = run(["deploy", "-c", "ki-wrangler.toml", "--dry-run", "--outdir", "/tmp/ki-probe"]);
    s("Trockenlauf: Bündel gebaut (nichts hochgeladen)", d.code === 0, d.code === 0 ? "" : "wrangler Exit " + d.code);
    return ende(d.code === 0, { vorher, probe: true });
  }
  // 4. Hochladen (noch nicht aktiv)
  const up = run(["versions", "upload", "-c", "ki-wrangler.toml", "--message", "KI " + KI_VERSION + " (geschützter Ablauf)"]);
  const neu = versionAusAusgabe(up.text);
  if (!s("Neue Version hochgeladen (noch nicht aktiv)", up.code === 0 && !!neu, neu || "wrangler Exit " + up.code)) return ende(false, { vorher });
  // 5. Aktivieren
  const dep = run(["versions", "deploy", neu + "@100%", "-y", "-c", "ki-wrangler.toml", "--message", "KI " + KI_VERSION]);
  let fehler = dep.code === 0 ? null : "Aktivierung fehlgeschlagen (wrangler Exit " + dep.code + ")";
  s("Neue Version aktiviert", !fehler, fehler || neu);
  // 6. Gesundheit
  if (!fehler) {
    const g = await gesundheit(fetchFn, KI_VERSION, { warten });
    if (!s("Gesundheitsprüfung (ok, Version " + KI_VERSION + ")", g.ok, g.ok ? "Agent-Modus " + (g.agentModus ? "an" : "aus") : g.detail)) fehler = "Gesundheitsprüfung fehlgeschlagen";
    else return ende(true, { vorher, neu, agentModus: g.agentModus });
  }
  // 7. Automatische Rückkehr
  const rb = run(["versions", "deploy", vorher + "@100%", "-y", "-c", "ki-wrangler.toml", "--message", "Rückkehr nach Fehler"]);
  s("Rückkehr zur vorherigen Version", rb.code === 0, vorher);
  const g2 = await gesundheit(fetchFn, null, { warten });
  s("Gesundheit nach Rückkehr", g2.ok, g2.ok ? "Version " + (g2.version || "ohne Kennung") : g2.detail);
  return ende(false, { vorher, neu, rueckkehr: rb.code === 0, fehler });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const probe = process.argv.includes("--probe");
  const r = await bereitstellen({ token: process.env.CLOUDFLARE_API_TOKEN, accountId: process.env.CF_ACCOUNT_ID, probe });
  console.log(r.ok ? "Bereitstellung erfolgreich." : "Bereitstellung NICHT erfolgreich – siehe Schritte oben.");
  process.exit(r.ok ? 0 : 1);
}
