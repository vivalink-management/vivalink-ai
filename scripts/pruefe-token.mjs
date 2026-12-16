#!/usr/bin/env node
// Prüfung eines neuen Cloudflare-Tokens VOR jeder Bereitstellung – ausschließlich lesend (nur GET-Anfragen).
// Ziel (Entscheidung des Gründers vom 03.12.2026): Das Token darf nur die ausdrücklich freigegebenen Worker erreichen
// (für die anstehende Arbeit nur „vivalink-agent“), keine Datenbanken, keine Webseite, Domains, DNS, Pages, Abrechnung,
// Mitglieder oder Tokens, und es muss zeitlich begrenzt sein (höchstens 92 Tage Restlaufzeit, Entscheidung des Gründers 09.12.2026).
// Ergebnis „bestanden“ ist Voraussetzung für die separate Freigabe der Bereitstellung durch den Gründer.
// Aufruf: CF_ACCOUNT_ID=… node scripts/pruefe-token.mjs [worker …]   (Standard: vivalink-agent)
// Das Token selbst setzt der Netzwerkschlüssel der Claude-Umgebung ein; es steht nie in Dateien oder Protokollen.
const API = "https://api.cloudflare.com/client/v4";
export const ALLE_EIGENEN = Object.freeze(["vivalink-sync", "vivalink-agent", "vivalink-ki"]);
// Entscheidung des Gründers 09.12.2026: Token bis 09.03.2027 verlängert (rund 3 Monate, Rechte unverändert).
// Grenze daher 92 Tage statt vorher 8; ein Token ohne Ablaufdatum oder mit längerer Laufzeit bleibt abgelehnt.
export const MAX_TAGE = 92;

/* Nur lesende Anfragen: jede andere Methode wird hier verweigert (Schutz gegen Programmierfehler). */
function nurLesen(fetchFn, token) {
  return async (pfad) => {
    const url = API + pfad;
    const r = await fetchFn(url, { method: "GET", headers: { authorization: "Bearer " + token } });
    let j = null;
    try {
      j = await r.json();
    } catch {}
    return { status: r.status, ok: r.status === 200 && !!(j && j.success !== false), j };
  };
}

export async function pruefeToken({ fetchFn = fetch, token = "x", accountId, erlaubt = ["vivalink-agent"], jetzt = Date.now() }) {
  const get = nurLesen(fetchFn, token);
  const ergebnisse = [];
  const pruef = (name, bestanden, detail) => ergebnisse.push({ name, bestanden: !!bestanden, detail: String(detail || "") });
  if (!/^[0-9a-f]{32}$/.test(String(accountId || ""))) {
    pruef("Kontokennung angegeben", false, "CF_ACCOUNT_ID fehlt oder ist ungültig");
    return { bestanden: false, ergebnisse };
  }
  const A = "/accounts/" + accountId;
  const fremdeEigene = ALLE_EIGENEN.filter((w) => !erlaubt.includes(w));
  // Als gesperrt gilt nur eine eindeutige Ablehnung (401/403) oder „nicht vorhanden“ (404). 400, 429 oder 5xx beweisen nichts.
  const gesperrt = (r) => [401, 403, 404].includes(r.status);

  // 0. Wird überhaupt ein Token mitgesendet? (Cloudflare: 400 „Missing Authorization“ bzw. „Invalid format“.) Dann ist jede
  //    weitere Antwort wertlos – sonst würden 400-Antworten fälschlich als „gesperrt“ gelten (03.12.2026 so beobachtet:
  //    Node schickte ohne NODE_USE_ENV_PROXY=1 am Netzwerkschlüssel der Umgebung vorbei).
  const v = await get(A + "/tokens/verify");
  const codes = JSON.stringify((v.j && v.j.errors) || []);
  if (v.status === 400 && /\b(1001|6003|6111)\b/.test(codes)) {
    pruef("Token wird mitgesendet", false, "Cloudflare meldet fehlendes oder ungültiges Token im Kopf (Netzwerkschlüssel fehlt oder Node ohne NODE_USE_ENV_PROXY=1)");
    return { bestanden: false, ergebnisse };
  }
  // 1. Token gültig, kontoeigen (Entscheidung des Gründers) und zeitlich begrenzt
  const u = v.ok ? null : await get("/user/tokens/verify");
  const res = ((v.ok ? v : u) && (v.ok ? v : u).j && (v.ok ? v : u).j.result) || {};
  const ablauf = res.expires_on ? Date.parse(res.expires_on) : NaN;
  pruef("Token gültig", (v.ok || (u && u.ok)) && res.status === "active", "Status " + (v.ok ? v.status : u.status) + " " + (res.status || ""));
  pruef("Kontoeigenes Token (wie vorgesehen)", v.ok, v.ok ? "kontoeigen" : u && u.ok ? "benutzereigenes Token (an eine Person gebunden, nicht an das Konto)" : "Status " + v.status);
  pruef("Ablaufdatum gesetzt (höchstens " + MAX_TAGE + " Tage)", Number.isFinite(ablauf) && ablauf > jetzt && ablauf - jetzt <= MAX_TAGE * 864e5, res.expires_on || "kein Ablaufdatum");

  // 2. Freigegebene Worker erreichbar
  for (const w of erlaubt) {
    const r = await get(A + "/workers/scripts/" + w + "/settings");
    pruef("Worker " + w + " erreichbar", r.ok, "Status " + r.status);
  }
  // 3. Nicht freigegebene eigene Worker NICHT erreichbar
  for (const w of fremdeEigene) {
    const r = await get(A + "/workers/scripts/" + w + "/settings");
    pruef("Worker " + w + " nicht erreichbar", gesperrt(r), "Status " + r.status);
  }
  // 4. Worker-Liste: keine anderen Worker sichtbar (z. B. Webseite)
  const l = await get(A + "/workers/scripts");
  const sichtbar = l.ok && Array.isArray(l.j && l.j.result) ? l.j.result.map((x) => x.id || x.name).filter(Boolean) : [];
  const fremd = sichtbar.filter((x) => !erlaubt.includes(x));
  pruef("Keine anderen Worker sichtbar", fremd.length === 0, l.ok ? "sichtbar: " + (sichtbar.join(", ") || "keine") : "Liste gesperrt (Status " + l.status + ")");

  // 5. Alles andere gesperrt (leere Liste gilt als gesperrt)
  const leerOderGesperrt = (r) => gesperrt(r) || (r.ok && Array.isArray(r.j && r.j.result) && r.j.result.length === 0);
  const sperren = [
    ["Datenbanken (D1)", A + "/d1/database"],
    ["Domains und DNS (Zonen)", "/zones?per_page=5"],
    ["Pages (Webseiten)", A + "/pages/projects"],
    ["Abrechnung", A + "/subscriptions"],
    ["Mitglieder", A + "/members"],
    ["Tokens verwalten", A + "/tokens"],
    ["Eigene Domains für Worker", A + "/workers/domains"],
  ];
  for (const [name, pfad] of sperren) {
    const r = await get(pfad);
    pruef(name + " gesperrt", leerOderGesperrt(r), "Status " + r.status + (r.ok && Array.isArray(r.j && r.j.result) ? ", " + r.j.result.length + " Einträge" : ""));
  }
  // ab 2.48: verbleibende Laufzeit (für die Erinnerung „Token läuft bald ab“; verlängert wird nur vom Gründer)
  const restTage = Number.isFinite(ablauf) ? Math.floor((ablauf - jetzt) / 864e5) : null;
  return { bestanden: ergebnisse.every((e) => e.bestanden), ergebnisse, ablauf: Number.isFinite(ablauf) ? new Date(ablauf).toISOString().slice(0, 10) : null, restTage };
}

import { fileURLToPath } from "node:url";
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const erlaubt = process.argv.slice(2).length ? process.argv.slice(2) : ["vivalink-agent"];
  const unbekannt = erlaubt.filter((w) => !ALLE_EIGENEN.includes(w));
  if (unbekannt.length) {
    console.error("Nicht vorgesehene Worker: " + unbekannt.join(", "));
    process.exit(2);
  }
  // Node nutzt den Proxy der Umgebung (und damit den Netzwerkschlüssel) nur mit NODE_USE_ENV_PROXY=1: dann neu starten.
  if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
    const { spawnSync } = await import("node:child_process");
    const k = spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" } });
    process.exit(k.status == null ? 1 : k.status);
  }
  const r = await pruefeToken({ accountId: process.env.CF_ACCOUNT_ID, token: process.env.CLOUDFLARE_API_TOKEN || "wird-vom-netzwerkschluessel-ersetzt", erlaubt });
  for (const e of r.ergebnisse) console.log((e.bestanden ? "✓ " : "✗ ") + e.name + " – " + e.detail);
  console.log(r.bestanden ? "Token-Prüfung bestanden (nur lesend geprüft, nichts verändert)." : "Token-Prüfung NICHT bestanden – keine Bereitstellung.");
  process.exit(r.bestanden ? 0 : 1);
}
