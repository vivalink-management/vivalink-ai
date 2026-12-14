#!/usr/bin/env node
// Bereitstellungssperre (eigene Software, zusätzlich zu den Cloudflare-Rechten des Tokens).
// Das Cloudflare-Recht „Workers Scripts · Edit“ gilt technisch für ALLE Worker des Kontos – auch für einen Worker der
// Webseite. Diese Prüfung läuft vor jeder Bereitstellung (`node scripts/check-deploy.mjs server/<datei>.toml`) und in
// jedem Testlauf (alle Konfigurationen) und bricht ab, wenn eine Konfiguration
//   - einen anderen Worker als vivalink-sync, vivalink-agent oder vivalink-ki bereitstellen würde,
//   - Routen, eigene Domains oder Zonen enthält (Webseite und Domain bleiben unerreichbar),
//   - fremde Datenbanken oder unerwartete Bindungen nutzt,
//   - den Agenten über Stufe 2 hinaus freischaltet (AGENT_MAX_STUFE) oder
//   - Geheimnisse im Klartext enthält.
// Sie ersetzt nicht die Prüfung nach der Bereitstellung (unveränderte fremde Worker), siehe docs/CLOUDFLARE-SICHERHEIT.md.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

export const ERLAUBT = Object.freeze({
  "vivalink-sync": { main: "sync-worker.js", d1: ["vivalink-sync"], ai: false },
  "vivalink-agent": { main: "agent-worker.js", d1: ["vivalink-agent", "vivalink-sync"], ai: false },
  "vivalink-ki": { main: "ki-worker.js", d1: ["vivalink-sync"], ai: true },
});
const VERBOTENE_SCHLUESSEL = /^\s*(route|routes|zone_id|zone_name|custom_domain|account_id)\s*=|^\s*\[\[?(routes|route)\]\]?|^\s*\[\[?(queues|r2_buckets|kv_namespaces|services|durable_objects|vectorize|hyperdrive|mtls_certificates|dispatch_namespaces|browser|email|send_email)/im;
const GEHEIM = /(api[_-]?token|secret|password|passwort|client_secret|refresh_token)\s*=\s*"[^"]+"|ya29\.|EAA[A-Za-z0-9]{20,}|[A-Za-z0-9_-]{40,}\.[A-Za-z0-9_-]{20,}/i;

/* Minimaler TOML-Leser für die hier verwendete Form (Schlüssel = Wert, [abschnitt], [[liste]]) */
export function leseToml(text) {
  const out = { _tabellen: [] };
  let ziel = out;
  for (const roh of text.split("\n")) {
    const z = roh.replace(/\s+#.*$/, "").trim();
    if (!z || z.startsWith("#")) continue;
    let m;
    if ((m = z.match(/^\[\[([^\]]+)\]\]$/))) {
      (out[m[1]] = out[m[1]] || []).push((ziel = {}));
      out._tabellen.push(m[1]);
    } else if ((m = z.match(/^\[([^\]]+)\]$/))) {
      ziel = out[m[1]] = out[m[1]] || {};
      out._tabellen.push(m[1]);
    } else if ((m = z.match(/^([A-Za-z0-9_]+)\s*=\s*(.+)$/))) {
      let v = m[2].trim();
      if (/^".*"$/.test(v)) v = v.slice(1, -1);
      else if (v === "true" || v === "false") v = v === "true";
      else if (/^\[.*\]$/.test(v)) {
        try {
          v = JSON.parse(v);
        } catch {
          v = { unlesbar: v }; // unbekannte Schreibweise → bleibt als Rohwert und wird unten abgelehnt
        }
      }
      ziel[m[1]] = v;
    }
  }
  return out;
}

export function pruefeKonfiguration(text, datei = "wrangler.toml") {
  try {
    return pruefe(String(text), datei);
  } catch (e) {
    return { ok: false, fehler: [basename(datei) + ": nicht lesbar – Bereitstellung gesperrt (" + (e && e.message) + ")"] }; // im Zweifel sperren
  }
}
function pruefe(text, datei) {
  const fehler = [];
  if (VERBOTENE_SCHLUESSEL.test(text)) fehler.push("Routen, Domains, Zonen oder nicht vorgesehene Bindungen sind nicht erlaubt");
  if (GEHEIM.test(text)) fehler.push("mögliches Geheimnis im Klartext");
  const t = leseToml(text);
  const def = ERLAUBT[t.name];
  if (!def) return { ok: false, fehler: [...fehler, `Worker „${t.name || "?"}“ ist nicht freigegeben (nur ${Object.keys(ERLAUBT).join(", ")})`] };
  if (t.main !== def.main) fehler.push(`Einstiegsdatei ${t.main} statt ${def.main}`);
  if (t.workers_dev !== true) fehler.push("workers_dev muss true sein (keine eigene Domain)");
  if (t.preview_urls !== false) fehler.push("preview_urls muss false sein");
  const d1 = (t.d1_databases || []).map((d) => d.database_name);
  for (const n of d1) if (!def.d1.includes(n)) fehler.push(`Datenbank ${n} ist für ${t.name} nicht vorgesehen`);
  if (!!t.ai !== def.ai) fehler.push(def.ai ? "KI-Bindung fehlt" : "KI-Bindung ist für diesen Worker nicht vorgesehen");
  const vars = t.vars || {};
  if (vars.ALLOWED_ORIGIN !== "https://vivalink-management.github.io") fehler.push("ALLOWED_ORIGIN muss die App-Adresse sein");
  // ab KI 1.1.0: Rückfrage an den Agenten (Einmal-Kennung) – nur die eigene Agent-Adresse auf workers.dev
  if (t.name === "vivalink-ki" && vars.AGENT_URL != null && !/^https:\/\/vivalink-agent\.[a-z0-9-]+\.workers\.dev$/.test(String(vars.AGENT_URL))) fehler.push("AGENT_URL muss die workers.dev-Adresse von vivalink-agent sein");
  if (t.name === "vivalink-agent" && !(Number(vars.AGENT_MAX_STUFE) >= 0 && Number(vars.AGENT_MAX_STUFE) <= 2)) fehler.push("AGENT_MAX_STUFE muss 0–2 sein (höher nur mit ausdrücklicher Freigabe des Gründers und Änderung dieser Prüfung)");
  // ab 2.43: nur ausdrücklich vorgesehene Kompatibilitätsschalter (öffentlicher Abrufweg zwischen den eigenen Workern)
  const flags = (String(text).match(/^\s*compatibility_flags\s*=\s*\[([^\]]*)\]/m) || [])[1];
  if (flags != null) for (const f of flags.split(",").map((x) => x.trim().replace(/^"|"$/g, "")).filter(Boolean)) if (!["global_fetch_strictly_public"].includes(f)) fehler.push("Kompatibilitätsschalter " + f + " ist nicht vorgesehen");
  const unbekannt = t._tabellen.filter((x) => !["vars", "d1_databases", "ai", "triggers", "observability"].includes(x));
  if (unbekannt.length) fehler.push("unbekannte Abschnitte: " + unbekannt.join(", "));
  return { ok: fehler.length === 0, name: t.name, fehler: fehler.map((f) => basename(datei) + ": " + f) };
}

const hier = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dateien = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(join(hier, "../server")).filter((f) => f.endsWith(".toml")).map((f) => join(hier, "../server", f));
  let ok = true;
  const namen = new Set();
  for (const f of dateien) {
    const r = pruefeKonfiguration(readFileSync(f, "utf8"), f);
    if (r.name) {
      if (namen.has(r.name)) (ok = false), console.error(`${basename(f)}: Worker ${r.name} doppelt konfiguriert`);
      namen.add(r.name);
    }
    if (!r.ok) (ok = false), r.fehler.forEach((x) => console.error("✗ " + x));
  }
  if (!ok) {
    console.error("Bereitstellung gesperrt.");
    process.exit(1);
  }
  console.log(`Bereitstellungssperre OK: ${dateien.length} Konfiguration(en), nur ${[...namen].join(", ")}; keine Routen, Domains oder fremden Datenbanken.`);
}
