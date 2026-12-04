#!/usr/bin/env node
// Öffentlicher Systemstand vor und nach einer Bereitstellung – ausschließlich lesend (GET), ohne Token und ohne Zugang.
// Zweck: belegen, dass bei der Bereitstellung des Agenten alle anderen Systeme unverändert bleiben (Version vorher = nachher).
// Aufruf:
//   node scripts/systemstand.mjs > vorher.json
//   … Bereitstellung (nur nach Freigabe des Gründers) …
//   node scripts/systemstand.mjs --vergleich vorher.json --agent 1.2.0
// Ergebnis „unverändert“ heißt: App, Synchronisierung und KI-Gegenstelle melden dasselbe wie vorher; der Agent meldet die
// erwartete Version, ist gesund, ohne Not-Aus. Es werden keine Inhalte gespeichert, nur Versionen und Statusangaben.
import { readFileSync } from "node:fs";

export const ZIELE = Object.freeze({
  app: "https://vivalink-management.github.io/vivalink-ai/",
  sync: "https://vivalink-sync.hidden-art-0326.workers.dev",
  ki: "https://vivalink-ki.hidden-art-0326.workers.dev",
  agent: "https://vivalink-agent.hidden-art-0326.workers.dev",
});
const HERKUNFT = "https://vivalink-management.github.io";

export async function erfasse({ fetchFn = fetch, ziele = ZIELE } = {}) {
  const get = async (url, herkunft = false) => {
    try {
      const r = await fetchFn(url, { method: "GET", headers: herkunft ? { origin: HERKUNFT } : {}, cache: "no-store" });
      return { status: r.status, text: await r.text() };
    } catch (e) {
      return { status: 0, text: "", fehler: String((e && e.message) || e).slice(0, 120) };
    }
  };
  const json = (t) => {
    try {
      return JSON.parse(t);
    } catch {
      return null;
    }
  };
  const nimm = (o, keys) => (o ? Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]])) : null);
  const core = await get(ziele.app + "js/core.js?nc=" + Date.now());
  const sw = await get(ziele.app + "sw.js?nc=" + Date.now());
  const sync = await get(ziele.sync + "/v1/health");
  const ki = await get(ziele.ki + "/v1/ki/status", true);
  const ag = await get(ziele.agent + "/v1/agent/health");
  return {
    app: { status: core.status, version: (core.text.match(/APP_VERSION\s*=\s*"([^"]+)"/) || [])[1] || null, sw: (sw.text.match(/VERSION\s*=\s*"([^"]+)"/) || [])[1] || null },
    sync: { status: sync.status, ...nimm(json(sync.text), ["ok", "service", "version"]) },
    ki: { status: ki.status, ...nimm(json(ki.text), ["ok", "service", "version"]) },
    agent: { status: ag.status, ...nimm(json(ag.text), ["ok", "service", "version", "notaus"]), stoerungen: ((json(ag.text) || {}).stoerungen || []).length },
  };
}

export function vergleiche(vorher, nachher, { agent }) {
  const befunde = [];
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const k of ["app", "sync", "ki"]) befunde.push({ name: k + " unverändert", bestanden: gleich(vorher[k], nachher[k]), detail: gleich(vorher[k], nachher[k]) ? "" : JSON.stringify(vorher[k]) + " → " + JSON.stringify(nachher[k]) });
  const a = nachher.agent || {};
  befunde.push({ name: "Agent meldet Version " + agent, bestanden: a.version === agent, detail: "gemeldet: " + a.version });
  befunde.push({ name: "Agent erreichbar, gleicher Dienst", bestanden: a.status === 200 && a.service === "vivalink-agent", detail: "Status " + a.status });
  befunde.push({ name: "Agent ohne Not-Aus", bestanden: a.notaus === false, detail: "" });
  // „ok“ wird erst nach dem ersten Lauf der neuen Version wahr (Zeitplan alle 15 Min.) – Hinweis, kein Abbruch
  befunde.push({ name: "Agent hat gearbeitet (Zeitplan)", bestanden: a.ok === true, detail: a.ok === true ? "" : "erneut prüfen nach dem nächsten Lauf (höchstens 15 Min.)", hinweis: true });
  return { unveraendert: befunde.filter((b) => !b.hinweis).every((b) => b.bestanden), befunde };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const arg = (n) => {
    const i = process.argv.indexOf(n);
    return i > 0 ? process.argv[i + 1] : null;
  };
  const jetzt = await erfasse();
  const datei = arg("--vergleich");
  if (!datei) {
    console.log(JSON.stringify(jetzt, null, 2));
  } else {
    const r = vergleiche(JSON.parse(readFileSync(datei, "utf8")), jetzt, { agent: arg("--agent") || "" });
    for (const b of r.befunde) console.log((b.bestanden ? "✓ " : b.hinweis ? "… " : "✗ ") + b.name + (b.detail ? " – " + b.detail : ""));
    console.log(r.unveraendert ? "Ergebnis: alle anderen Systeme unverändert, Agent wie erwartet." : "Ergebnis: ABWEICHUNG – Rückkehr zur Vorversion prüfen (docs/AGENT.md, Abschnitt 9).");
    process.exit(r.unveraendert ? 0 : 1);
  }
}
