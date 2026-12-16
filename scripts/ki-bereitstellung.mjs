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
import { pruefeKonfiguration, leseToml } from "./check-deploy.mjs";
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
  // jüngste Bereitstellung nach Zeitpunkt (nicht auf die Sortierung der API verlassen)
  const L = r.ok && r.j.result && Array.isArray(r.j.result.deployments) ? r.j.result.deployments.slice() : [];
  L.sort((a, b) => (Date.parse(b && b.created_on) || 0) - (Date.parse(a && a.created_on) || 0));
  const d = L[0] || null;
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
/* Bindungen der aktiven Version mit der neuen Konfiguration vergleichen (nur lesend). „versions upload“ übernimmt
   Secrets, ersetzt aber Variablen und Bindungen durch die Konfiguration: Was live vorhanden ist und in der Konfiguration
   fehlt, ginge verloren – dann keine Bereitstellung. Nicht ablesbar → im Zweifel sperren. */
export async function bindungenAbgleichen(fetchFn, token, accountId, tomlText) {
  const r = await cfGet(fetchFn, token, "/accounts/" + accountId + "/workers/scripts/" + WORKER + "/settings");
  const live = r.ok && r.j.result && Array.isArray(r.j.result.bindings) ? r.j.result.bindings : null;
  if (!live) return { ok: false, detail: "Bindungen der aktiven Version nicht ablesbar (Status " + r.status + ")" };
  const t = leseToml(tomlText);
  const neu = new Map();
  for (const k of Object.keys(t.vars || {})) neu.set(k, { type: "plain_text" });
  if (t.ai && t.ai.binding) neu.set(t.ai.binding, { type: "ai" });
  for (const d of t.d1_databases || []) neu.set(d.binding, { type: "d1", id: d.database_id });
  const fehlt = [],
    abweichend = [];
  for (const b of live) {
    if (!b || !b.name || ["secret_text", "secret_key"].includes(b.type)) continue; // Secrets bleiben erhalten
    const n = neu.get(b.name);
    if (!n) fehlt.push(b.name);
    else if (b.type === "d1" && n.type === "d1" && b.id && b.id !== n.id) abweichend.push(b.name + " (andere Datenbank)");
    else if (n.type !== (b.type === "plain_text" || b.type === "json" ? "plain_text" : b.type)) abweichend.push(b.name + " (anderer Typ)");
  }
  const zusatz = [...neu.keys()].filter((k) => !live.some((b) => b && b.name === k));
  const ok = !fehlt.length && !abweichend.length;
  return { ok, fehlt, abweichend, zusatz, detail: ok ? "unverändert" + (zusatz.length ? ", neu: " + zusatz.join(", ") : "") : [fehlt.length ? "würden fehlen: " + fehlt.join(", ") : "", abweichend.join(", ")].filter(Boolean).join("; ") };
}

/* wrangler ausführen; die Ausgabe wird nur nach Versionskennungen durchsucht und gekürzt protokolliert.
   Die Kontokennung geht als CLOUDFLARE_ACCOUNT_ID mit (sonst sucht wrangler das Konto selbst – mit einem auf einen
   Worker beschränkten Token scheitert das). */
export function wranglerLauf(args, { accountId } = {}) {
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false", ...(accountId ? { CLOUDFLARE_ACCOUNT_ID: accountId } : {}) };
  const r = spawnSync("npx", ["-y", WRANGLER, ...args], { cwd: fileURLToPath(new URL("../server/", import.meta.url)), encoding: "utf8", env, timeout: 300000 });
  return { code: r.status, text: (r.stdout || "") + "\n" + (r.stderr || "") };
}

export const TOKEN_WARNUNG_TAGE = 30;
export function tokenErinnerung(restTage, ablauf) {
  if (!Number.isFinite(restTage) || restTage > TOKEN_WARNUNG_TAGE) return null;
  return "Das Cloudflare-Token für vivalink-ki läuft am " + ablauf + " ab (noch " + restTage + " Tage). Erneuern kann nur der Gründer (Cloudflare → API-Token, gleiche eingeschränkte Rechte, Environment-Secret CLOUDFLARE_KI_API_TOKEN ersetzen).";
}
export async function bereitstellen({ fetchFn = fetch, token, accountId: vorgabe, run = wranglerLauf, log = console.log, probe = false, warten } = {}) {
  const schritte = [];
  const s = (name, ok, detail = "") => (schritte.push({ name, ok: !!ok, detail: String(detail).slice(0, 200) }), log((ok ? "✓ " : "✗ ") + name + (detail ? " – " + String(detail).slice(0, 200) : "")), ok);
  let tokenHinweis = null;
  const ende = (ok, extra = {}) => ({ ok, schritte, ...(tokenHinweis ? { tokenHinweis } : {}), ...extra });
  if (!token) return (s("Token vorhanden", false, "CLOUDFLARE_API_TOKEN fehlt (nur im Environment „ki-bereitstellung“)"), ende(false));
  // 1. Konfiguration
  const tomlText = await readFile(new URL("../server/ki-wrangler.toml", import.meta.url), "utf8");
  const k0 = pruefeKonfiguration(tomlText, "ki-wrangler.toml");
  const k = k0.ok && k0.name !== WORKER ? { ok: false, fehler: ["Name ist nicht " + WORKER] } : k0;
  if (!s("Konfiguration (nur vivalink-ki, keine Routen, Domains, fremden Datenbanken)", k.ok, k.ok ? "" : k.fehler.join("; "))) return ende(false);
  // 2. Token
  const accountId = await kontoErmitteln(fetchFn, token, vorgabe);
  if (!s("Konto ermittelt", !!accountId, accountId ? "" : "Kontokennung nicht ermittelbar – Variable CF_ACCOUNT_ID im Environment setzen")) return ende(false);
  const t = await pruefeToken({ fetchFn, token, accountId, erlaubt: [WORKER] });
  for (const e of t.ergebnisse) log("   " + (e.bestanden ? "✓" : "✗") + " " + e.name + " (" + e.detail + ")");
  if (!s("Token-Berechtigungen (nur " + WORKER + ", alles andere gesperrt)", t.bestanden)) return ende(false);
  // ab 2.48: Erinnerung, wenn das Token bald abläuft (blockiert nichts; Erneuerung nur durch den Gründer)
  tokenHinweis = tokenErinnerung(t.restTage, t.ablauf);
  if (tokenHinweis) log("::warning::" + tokenHinweis);
  // 3. Rückkehrpunkt
  const vorher = await aktiveVersion(fetchFn, token, accountId);
  if (!s("Vorherige Version festgehalten", !!vorher, vorher || "keine aktive Version gefunden – ohne Rückkehrpunkt keine Bereitstellung")) return ende(false);
  const b = await bindungenAbgleichen(fetchFn, token, accountId, tomlText);
  if (!s("Bindungen und Variablen (nichts geht verloren)", b.ok, b.detail)) return ende(false, { vorher });
  const opt = { accountId };
  if (probe) {
    const d = run(["deploy", "-c", "ki-wrangler.toml", "--dry-run", "--outdir", "/tmp/ki-probe"], opt);
    s("Trockenlauf: Bündel gebaut (nichts hochgeladen)", d.code === 0, d.code === 0 ? "" : "wrangler Exit " + d.code);
    return ende(d.code === 0, { vorher, probe: true });
  }
  // 4. Hochladen (noch nicht aktiv)
  const up = run(["versions", "upload", "-c", "ki-wrangler.toml", "--message", "KI " + KI_VERSION + " (geschützter Ablauf)"], opt);
  const neu = versionAusAusgabe(up.text);
  if (!s("Neue Version hochgeladen (noch nicht aktiv)", up.code === 0 && !!neu, neu || "wrangler Exit " + up.code)) return ende(false, { vorher });
  // 5. Aktivieren
  const dep = run(["versions", "deploy", neu + "@100%", "-y", "-c", "ki-wrangler.toml", "--message", "KI " + KI_VERSION], opt);
  let fehler = dep.code === 0 ? null : "Aktivierung fehlgeschlagen (wrangler Exit " + dep.code + ")";
  s("Neue Version aktiviert", !fehler, fehler || neu);
  // 6. Gesundheit
  if (!fehler) {
    const g = await gesundheit(fetchFn, KI_VERSION, { warten });
    if (!s("Gesundheitsprüfung (ok, Version " + KI_VERSION + ")", g.ok, g.ok ? "Agent-Modus " + (g.agentModus ? "an" : "aus") : g.detail)) fehler = "Gesundheitsprüfung fehlgeschlagen";
    else return ende(true, { vorher, neu, agentModus: g.agentModus });
  }
  // 7. Automatische Rückkehr
  const rb = run(["versions", "deploy", vorher + "@100%", "-y", "-c", "ki-wrangler.toml", "--message", "Rückkehr nach Fehler"], opt);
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
