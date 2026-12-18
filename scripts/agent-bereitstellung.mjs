#!/usr/bin/env node
// Geschützte Bereitstellung des Hintergrund-Agenten „vivalink-agent“ (ab Agent 1.16.0) – VORBEREITET, NICHT AKTIVIERT.
// Läuft NUR im GitHub-Ablauf .github/workflows/agent-bereitstellung.yml (Environment „agent-bereitstellung“ mit
// persönlicher Freigabe des Gründers, nur Zweig main). Solange der Gründer Environment und Secret nicht anlegt, kann der
// Ablauf nichts bereitstellen (ohne Token bricht dieses Skript vor jedem Cloudflare-Aufruf ab).
// Das Token kommt ausschließlich als Umgebungsvariable CLOUDFLARE_API_TOKEN aus dem Environment-Secret
// CLOUDFLARE_AGENT_API_TOKEN; es wird nie ausgegeben, gespeichert oder an einen anderen Host als api.cloudflare.com gesendet
// (eigene Prüfung vor jedem Aufruf, siehe cfGet). wrangler erhält es nur als Umgebungsvariable.
//
// Token-Rechte (Anleitung: docs/AGENT-BEREITSTELLUNG.md):
//   - Kontoeigenes Token (Account API Token), befristet (höchstens 92 Tage, wie beim KI-Worker).
//   - Nötig ist nur das Recht, Worker-Skripte zu bearbeiten: Account › Workers Scripts › Edit – NICHT D1, NICHT
//     Abrechnung, NICHT Tokens/Mitglieder, NICHT Zonen/DNS/Routen/Pages. Die D1-Bindungen werden nur aus der Konfiguration
//     übernommen; dafür braucht wrangler kein D1-Recht.
//   - Ehrlich: Das klassische Recht „Workers Scripts · Edit“ gilt für ALLE Worker des Kontos – es lässt sich nicht auf ein
//     einzelnes Skript beschränken. Cloudflare bietet seit 09/2026 zusätzlich granulare Worker-Rechte (Rolle „Editor“ für
//     namentlich ausgewählte Worker, docs/CLOUDFLARE-KONTENTRENNUNG.md, so beim KI-Token umgesetzt). Ob diese Auswahl im
//     Dashboard angeboten wird, prüft der Gründer beim Anlegen; die Token-Prüfung unten (scripts/pruefe-token.mjs) LEHNT
//     ein Token ab, das andere eigene Worker oder weitere Worker sieht – ein kontoweites Token besteht sie nicht.
//   - Zusätzliche Schutzmaßnahme in dieser Software, unabhängig vom Token: Der Worker-Name „vivalink-agent“ ist fest
//     verdrahtet; vor JEDEM Cloudflare-Aufruf und JEDEM wrangler-Befehl wird geprüft, dass ausschließlich dieser Name und
//     die Konfiguration agent-wrangler.toml betroffen sind (nurAgent). Andere Namen → Abbruch ohne Aufruf.
//
// Ablauf (jeder Schritt bricht bei einem Fehler ab):
//   1. Konfiguration prüfen (scripts/check-deploy.mjs + Name = vivalink-agent)
//   2. Token prüfen (gültig, kontoeigen, befristet, NUR vivalink-agent, D1/Zonen/Pages/Abrechnung/Mitglieder/Tokens gesperrt;
//      dabei liest die Prüfung bewusst auch die Einstellungen der anderen eigenen Worker, um zu belegen, dass das Token sie
//      NICHT erreicht – ausschließlich GET, ausschließlich an api.cloudflare.com)
//   3. Vorherige aktive Version festhalten (Rückkehrpunkt)
//   4. Bindungen/Variablen (inkl. D1 AGENT und DB) und Zeitplan mit der aktiven Version abgleichen – nichts darf verloren
//      gehen oder abweichen (versions upload übernimmt Secrets, ersetzt aber Variablen und Bindungen; den Zeitplan ändert es
//      nicht – eine Zeitplanänderung braucht deshalb eine eigene Freigabe)
//   5. Neue Version HOCHLADEN, noch nicht aktiv (wrangler versions upload)
//   6. Neue Version aktivieren (wrangler versions deploy <id>@100%)
//   7. Gesundheitsprüfung: GET /v1/agent/health liefert service „vivalink-agent“ und die erwartete Version (AGENT_VERSION)
//   8. Bei jedem Fehler nach Schritt 6: automatische Rückkehr zur vorherigen Version und erneute Prüfung
// Trockenlauf (--probe): nur 1–4 und ein Bündel-Test (wrangler deploy --dry-run) – lädt NIE hoch, aktiviert nie.
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pruefeToken } from "./pruefe-token.mjs";
import { pruefeKonfiguration, leseToml } from "./check-deploy.mjs";
import { AGENT_VERSION } from "../server/agent-core.mjs";

export const WRANGLER = "wrangler@4.168.0";
export const WORKER = "vivalink-agent"; // fest verdrahtet – dieses Skript bearbeitet keinen anderen Worker
export const KONFIG = "agent-wrangler.toml";
export const GESUNDHEIT_URL = "https://vivalink-agent.hidden-art-0326.workers.dev/v1/agent/health"; // öffentlicher Gesundheitsendpunkt (wie GOOGLE_REDIRECT in agent-wrangler.toml)
export const ORIGIN = "https://vivalink-management.github.io";
export const API_HOST = "api.cloudflare.com";
const API = "https://" + API_HOST + "/client/v4";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/* Schutz vor Programmierfehlern: jeder Pfad, der einen Worker nennt, muss genau vivalink-agent nennen; jeder
   wrangler-Befehl nur mit agent-wrangler.toml und ohne fremden Namen (--name). */
export class NurAgentFehler extends Error {}
export function nurAgent({ pfad = null, args = null } = {}) {
  if (pfad != null) {
    const m = String(pfad).match(/\/workers\/scripts\/([^/?]+)/);
    if (m && m[1] !== WORKER) throw new NurAgentFehler("Worker „" + m[1] + "“ ist für diesen Ablauf nicht freigegeben (nur " + WORKER + ")");
  }
  if (args != null) {
    const a = args.map(String);
    const c = a.indexOf("-c");
    if (c < 0 || a[c + 1] !== KONFIG) throw new NurAgentFehler("wrangler nur mit -c " + KONFIG);
    if (a.some((x) => x === "--name" || x.startsWith("--name=") || x === "--config" || x.startsWith("--config="))) throw new NurAgentFehler("wrangler ohne abweichenden Namen oder Konfiguration");
    if (a[0] === "deploy" && !a.includes("--dry-run")) throw new NurAgentFehler("„deploy“ nur als Trockenlauf – bereitgestellt wird über versions upload/deploy mit Rückkehrpunkt");
    if (a.some((x) => /^(delete|secret|d1|kv|r2|queues|pages|route|routes|domains|triggers)$/.test(x))) throw new NurAgentFehler("wrangler-Befehl „" + a[0] + "“ ist nicht vorgesehen");
  }
  return true;
}

/* Nur GET an die Cloudflare-API; das Token geht ausschließlich an api.cloudflare.com (Prüfung vor dem Aufruf). */
export function cfGetFuer(fetchFn, token) {
  return async (pfad) => {
    nurAgent({ pfad });
    const url = API + pfad;
    if (new URL(url).hostname !== API_HOST) throw new NurAgentFehler("Token nur an " + API_HOST);
    const r = await fetchFn(url, { method: "GET", headers: { authorization: "Bearer " + token } });
    let j = null;
    try {
      j = await r.json();
    } catch {
      j = null;
    }
    return { ok: r.ok && j && j.success !== false, status: r.status, j };
  };
}
/* Für die Token-Prüfung: dieselbe Hostprüfung, ohne Token für fremde Hosts */
const nurCloudflare = (fetchFn) => async (url, init) => {
  if (new URL(url).hostname !== API_HOST) throw new NurAgentFehler("Token nur an " + API_HOST);
  return fetchFn(url, init);
};

export async function kontoErmitteln(get, vorgabe) {
  if (/^[0-9a-f]{32}$/.test(String(vorgabe || ""))) return vorgabe;
  const r = await get("/accounts?per_page=5");
  const L = r.ok && Array.isArray(r.j.result) ? r.j.result : [];
  return L.length === 1 && /^[0-9a-f]{32}$/.test(L[0].id) ? L[0].id : null;
}
export async function aktiveVersion(get, accountId) {
  const r = await get("/accounts/" + accountId + "/workers/scripts/" + WORKER + "/deployments");
  const L = r.ok && r.j.result && Array.isArray(r.j.result.deployments) ? r.j.result.deployments.slice() : [];
  L.sort((a, b) => (Date.parse(b && b.created_on) || 0) - (Date.parse(a && a.created_on) || 0)); // jüngste zuerst
  const d = L[0] || null;
  const v = d && Array.isArray(d.versions) ? d.versions.find((x) => x.percentage === 100) || d.versions[0] : null;
  return v && UUID.test(v.version_id) ? v.version_id : null;
}
export function versionAusAusgabe(text) {
  const m = String(text || "").match(/Worker Version ID:\s*([0-9a-f-]{36})/i) || String(text || "").match(/"version_id"\s*:\s*"([0-9a-f-]{36})"/i);
  return m && UUID.test(m[1]) ? m[1] : null;
}
/* Bindungen der aktiven Version mit der Konfiguration vergleichen (nur lesend). Secrets (AGENT_OWNER, UEBERWACHUNG,
   Stripe-, Google-Schlüssel …) bleiben bei „versions upload“ erhalten. Was live vorhanden ist und in der Konfiguration
   fehlt oder abweicht (z. B. andere D1-Datenbank), ginge verloren → keine Bereitstellung. Nicht ablesbar → sperren. */
export async function bindungenAbgleichen(get, accountId, tomlText) {
  const r = await get("/accounts/" + accountId + "/workers/scripts/" + WORKER + "/settings");
  const live = r.ok && r.j.result && Array.isArray(r.j.result.bindings) ? r.j.result.bindings : null;
  if (!live) return { ok: false, detail: "Bindungen der aktiven Version nicht ablesbar (Status " + r.status + ")" };
  const t = leseToml(tomlText);
  const neu = new Map();
  for (const k of Object.keys(t.vars || {})) neu.set(k, { type: "plain_text" });
  for (const d of t.d1_databases || []) neu.set(d.binding, { type: "d1", id: d.database_id });
  const fehlt = [],
    abweichend = [];
  for (const b of live) {
    if (!b || !b.name || ["secret_text", "secret_key"].includes(b.type)) continue;
    const n = neu.get(b.name);
    if (!n) fehlt.push(b.name);
    else if (b.type === "d1" && n.type === "d1" && b.id && b.id !== n.id) abweichend.push(b.name + " (andere Datenbank)");
    else if (n.type !== (b.type === "plain_text" || b.type === "json" ? "plain_text" : b.type)) abweichend.push(b.name + " (anderer Typ)");
  }
  // jede D1-Bindung der Konfiguration muss live schon bestehen (keine neue Datenbank über diesen Weg)
  for (const d of t.d1_databases || []) if (!live.some((b) => b && b.type === "d1" && b.name === d.binding)) abweichend.push(d.binding + " (D1-Bindung live nicht vorhanden)");
  const zusatz = [...neu.keys()].filter((k) => !live.some((b) => b && b.name === k));
  const ok = !fehlt.length && !abweichend.length;
  return { ok, fehlt, abweichend, zusatz, detail: ok ? "unverändert" + (zusatz.length ? ", neu: " + zusatz.join(", ") : "") : [fehlt.length ? "würden fehlen: " + fehlt.join(", ") : "", abweichend.join(", ")].filter(Boolean).join("; ") };
}
/* Zeitplan (alle 15 Minuten) mit der Konfiguration vergleichen – versions upload/deploy ändern ihn nicht */
export async function zeitplanAbgleichen(get, accountId, tomlText) {
  const r = await get("/accounts/" + accountId + "/workers/scripts/" + WORKER + "/schedules");
  const live = r.ok && r.j.result && Array.isArray(r.j.result.schedules) ? r.j.result.schedules.map((s) => s && s.cron).filter(Boolean).sort() : null;
  if (!live) return { ok: false, detail: "Zeitplan der aktiven Version nicht ablesbar (Status " + r.status + ")" };
  const soll = [...(((leseToml(tomlText).triggers || {}).crons) || [])].sort();
  const ok = JSON.stringify(live) === JSON.stringify(soll);
  return { ok, detail: ok ? soll.join(", ") : "live " + (live.join(", ") || "keiner") + " statt " + (soll.join(", ") || "keiner") + " – Zeitplanänderung braucht eine eigene Freigabe" };
}
/* Gesundheit: Dienst vivalink-agent mit erwarteter Version; mehrere Versuche (Verteilung im Netz dauert Sekunden).
   „ok“ des Endpunkts heißt „letzter Zeitplan-Lauf jünger als 2 Stunden“ – das wird gemeldet, entscheidet aber nicht:
   eine Korrektur eines gestörten Agenten soll nicht an seinem eigenen alten Zustand scheitern. Ohne Token. */
export async function gesundheit(fetchFn, erwartet, { versuche = 6, warten = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let letzter = "";
  for (let i = 0; i < versuche; i++) {
    try {
      const r = await fetchFn(GESUNDHEIT_URL, { method: "GET", headers: { origin: ORIGIN } });
      const j = r.ok ? await r.json() : {};
      letzter = "HTTP " + r.status + " Version " + (j.version || "–");
      if (r.ok && j.service === WORKER && (!erwartet || j.version === erwartet)) return { ok: true, version: j.version || null, laufOk: j.ok === true, notaus: j.notaus === true, letzterLaufMin: j.letzterLaufMin ?? null };
    } catch {
      letzter = "nicht erreichbar";
    }
    if (i < versuche - 1) await warten(10000);
  }
  return { ok: false, detail: letzter };
}

/* wrangler ausführen (Kontokennung als CLOUDFLARE_ACCOUNT_ID; Token nur aus der Umgebung) */
export function wranglerLauf(args, { accountId } = {}) {
  nurAgent({ args });
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false", ...(accountId ? { CLOUDFLARE_ACCOUNT_ID: accountId } : {}) };
  const r = spawnSync("npx", ["-y", WRANGLER, ...args], { cwd: fileURLToPath(new URL("../server/", import.meta.url)), encoding: "utf8", env, timeout: 300000 });
  return { code: r.status, text: (r.stdout || "") + "\n" + (r.stderr || "") };
}

export async function bereitstellen({ fetchFn = fetch, token, accountId: vorgabe, run = wranglerLauf, log = console.log, probe = false, warten, tomlText: tomlVorgabe = null } = {}) {
  const schritte = [];
  const s = (name, ok, detail = "") => (schritte.push({ name, ok: !!ok, detail: String(detail).slice(0, 200) }), log((ok ? "✓ " : "✗ ") + name + (detail ? " – " + String(detail).slice(0, 200) : "")), ok);
  const ende = (ok, extra = {}) => ({ ok, schritte, ...extra });
  // ohne Token: nichts tun (auch keine Probe) – das Secret legt nur der Gründer an
  if (!token) return (s("Token vorhanden", false, "CLOUDFLARE_API_TOKEN fehlt (nur im Environment „agent-bereitstellung“)"), ende(false));
  const runA = (args, opt) => (nurAgent({ args }), run(args, opt)); // Prüfung auch bei eingesetzter Attrappe
  try {
    // 1. Konfiguration
    const tomlText = tomlVorgabe != null ? tomlVorgabe : await readFile(new URL("../server/" + KONFIG, import.meta.url), "utf8");
    const k0 = pruefeKonfiguration(tomlText, KONFIG);
    const k = k0.ok && k0.name !== WORKER ? { ok: false, fehler: ["Name ist nicht " + WORKER] } : k0;
    if (!s("Konfiguration (nur " + WORKER + ", keine Routen, Domains, fremden Datenbanken, Stufe ≤ 2)", k.ok, k.ok ? "" : k.fehler.join("; "))) return ende(false);
    // 2. Token
    const get = cfGetFuer(fetchFn, token);
    const accountId = await kontoErmitteln(get, vorgabe);
    if (!s("Konto ermittelt", !!accountId, accountId ? "" : "Kontokennung nicht ermittelbar – Variable CF_ACCOUNT_ID im Environment setzen")) return ende(false);
    const t = await pruefeToken({ fetchFn: nurCloudflare(fetchFn), token, accountId, erlaubt: [WORKER] });
    for (const e of t.ergebnisse) log("   " + (e.bestanden ? "✓" : "✗") + " " + e.name + " (" + e.detail + ")");
    if (!s("Token-Berechtigungen (nur " + WORKER + ", alles andere gesperrt)", t.bestanden)) return ende(false);
    // 3. Rückkehrpunkt
    const vorher = await aktiveVersion(get, accountId);
    if (!s("Vorherige Version festgehalten", !!vorher, vorher || "keine aktive Version gefunden – ohne Rückkehrpunkt keine Bereitstellung")) return ende(false);
    // 4. Bindungen (inkl. D1) und Zeitplan
    const b = await bindungenAbgleichen(get, accountId, tomlText);
    if (!s("Bindungen und Variablen (D1 AGENT und DB, nichts geht verloren)", b.ok, b.detail)) return ende(false, { vorher });
    const z = await zeitplanAbgleichen(get, accountId, tomlText);
    if (!s("Zeitplan unverändert", z.ok, z.detail)) return ende(false, { vorher });
    const opt = { accountId };
    if (probe) {
      const d = runA(["deploy", "-c", KONFIG, "--dry-run", "--outdir", "/tmp/agent-probe"], opt);
      s("Trockenlauf: Bündel gebaut (nichts hochgeladen)", d.code === 0, d.code === 0 ? "" : "wrangler Exit " + d.code);
      return ende(d.code === 0, { vorher, probe: true });
    }
    // 5. Hochladen (noch nicht aktiv)
    const up = runA(["versions", "upload", "-c", KONFIG, "--message", "Agent " + AGENT_VERSION + " (geschützter Ablauf)"], opt);
    const neu = versionAusAusgabe(up.text);
    if (!s("Neue Version hochgeladen (noch nicht aktiv)", up.code === 0 && !!neu, neu || "wrangler Exit " + up.code)) return ende(false, { vorher });
    // 6. Aktivieren
    const dep = runA(["versions", "deploy", neu + "@100%", "-y", "-c", KONFIG, "--message", "Agent " + AGENT_VERSION], opt);
    let fehler = dep.code === 0 ? null : "Aktivierung fehlgeschlagen (wrangler Exit " + dep.code + ")";
    s("Neue Version aktiviert", !fehler, fehler || neu);
    // 7. Gesundheit
    if (!fehler) {
      const g = await gesundheit(fetchFn, AGENT_VERSION, { warten });
      if (!s("Gesundheitsprüfung (Dienst " + WORKER + ", Version " + AGENT_VERSION + ")", g.ok, g.ok ? "letzter Lauf " + (g.letzterLaufMin ?? "?") + " Min., Not-Aus " + (g.notaus ? "an" : "aus") : g.detail)) fehler = "Gesundheitsprüfung fehlgeschlagen";
      else return ende(true, { vorher, neu, laufOk: g.laufOk });
    }
    // 8. Automatische Rückkehr
    const rb = runA(["versions", "deploy", vorher + "@100%", "-y", "-c", KONFIG, "--message", "Rückkehr nach Fehler"], opt);
    s("Rückkehr zur vorherigen Version", rb.code === 0, vorher);
    const g2 = await gesundheit(fetchFn, null, { warten });
    s("Gesundheit nach Rückkehr", g2.ok, g2.ok ? "Version " + (g2.version || "ohne Kennung") : g2.detail);
    return ende(false, { vorher, neu, rueckkehr: rb.code === 0, fehler });
  } catch (e) {
    if (e instanceof NurAgentFehler) return (s("Schutz: nur " + WORKER, false, e.message), ende(false, { schutz: true }));
    throw e;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const probe = process.argv.includes("--probe");
  const r = await bereitstellen({ token: process.env.CLOUDFLARE_API_TOKEN, accountId: process.env.CF_ACCOUNT_ID, probe });
  console.log(r.ok ? (probe ? "Probe bestanden (nichts hochgeladen)." : "Bereitstellung erfolgreich.") : "NICHT erfolgreich – siehe Schritte oben.");
  process.exit(r.ok ? 0 : 1);
}
