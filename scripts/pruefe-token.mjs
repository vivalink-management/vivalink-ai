#!/usr/bin/env node
// Prüfung eines neuen Cloudflare-Tokens VOR jeder Bereitstellung – ausschließlich lesend (nur GET-Anfragen).
// Ziel (Entscheidung des Gründers vom 03.12.2026): Das Token darf nur die ausdrücklich freigegebenen Worker erreichen
// (für die anstehende Arbeit nur „vivalink-agent“), keine Datenbanken, keine Webseite, Domains, DNS, Pages, Abrechnung,
// Mitglieder oder Tokens, und es muss zeitlich begrenzt sein (höchstens 8 Tage Restlaufzeit).
// Ergebnis „bestanden“ ist Voraussetzung für die separate Freigabe der Bereitstellung durch den Gründer.
// Aufruf: CF_ACCOUNT_ID=… node scripts/pruefe-token.mjs [worker …]   (Standard: vivalink-agent)
// Das Token selbst setzt der Netzwerkschlüssel der Claude-Umgebung ein; es steht nie in Dateien oder Protokollen.
const API = "https://api.cloudflare.com/client/v4";
export const ALLE_EIGENEN = Object.freeze(["vivalink-sync", "vivalink-agent", "vivalink-ki"]);
export const MAX_TAGE = 8;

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

  // 1. Token gültig und zeitlich begrenzt
  const v = await get(A + "/tokens/verify");
  const res = (v.j && v.j.result) || {};
  const ablauf = res.expires_on ? Date.parse(res.expires_on) : NaN;
  pruef("Token gültig", v.ok && res.status === "active", "Status " + v.status + " " + (res.status || ""));
  pruef("Ablaufdatum gesetzt (höchstens " + MAX_TAGE + " Tage)", Number.isFinite(ablauf) && ablauf > jetzt && ablauf - jetzt <= MAX_TAGE * 864e5, res.expires_on || "kein Ablaufdatum");

  // 2. Freigegebene Worker erreichbar
  for (const w of erlaubt) {
    const r = await get(A + "/workers/scripts/" + w + "/settings");
    pruef("Worker " + w + " erreichbar", r.ok, "Status " + r.status);
  }
  // 3. Nicht freigegebene eigene Worker NICHT erreichbar
  for (const w of fremdeEigene) {
    const r = await get(A + "/workers/scripts/" + w + "/settings");
    pruef("Worker " + w + " nicht erreichbar", !r.ok, "Status " + r.status);
  }
  // 4. Worker-Liste: keine anderen Worker sichtbar (z. B. Webseite)
  const l = await get(A + "/workers/scripts");
  const sichtbar = l.ok && Array.isArray(l.j && l.j.result) ? l.j.result.map((x) => x.id || x.name).filter(Boolean) : [];
  const fremd = sichtbar.filter((x) => !erlaubt.includes(x));
  pruef("Keine anderen Worker sichtbar", fremd.length === 0, l.ok ? "sichtbar: " + (sichtbar.join(", ") || "keine") : "Liste gesperrt (Status " + l.status + ")");

  // 5. Alles andere gesperrt (leere Liste gilt als gesperrt)
  const leerOderGesperrt = (r) => !r.ok || (Array.isArray(r.j && r.j.result) && r.j.result.length === 0);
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
  return { bestanden: ergebnisse.every((e) => e.bestanden), ergebnisse };
}

import { fileURLToPath } from "node:url";
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const erlaubt = process.argv.slice(2).length ? process.argv.slice(2) : ["vivalink-agent"];
  const unbekannt = erlaubt.filter((w) => !ALLE_EIGENEN.includes(w));
  if (unbekannt.length) {
    console.error("Nicht vorgesehene Worker: " + unbekannt.join(", "));
    process.exit(2);
  }
  const r = await pruefeToken({ accountId: process.env.CF_ACCOUNT_ID, token: process.env.CLOUDFLARE_API_TOKEN || "wird-vom-netzwerkschluessel-ersetzt", erlaubt });
  for (const e of r.ergebnisse) console.log((e.bestanden ? "✓ " : "✗ ") + e.name + " – " + e.detail);
  console.log(r.bestanden ? "Token-Prüfung bestanden (nur lesend geprüft, nichts verändert)." : "Token-Prüfung NICHT bestanden – keine Bereitstellung.");
  process.exit(r.bestanden ? 0 : 1);
}
