#!/usr/bin/env node
// Vorprüfung der Überwachung von Webseite und Kunden-App – ausschließlich lesend, nur auf Anforderung.
// Führt den UNVERÄNDERTEN Prüfcode des Hintergrund-Agenten (server/agent-core.mjs, Aufgabe „erreichbarkeit“) mehrmals
// gegen die angegebenen Adressen aus, mit einer Datenbank nur im Arbeitsspeicher. Zweck: vor dem Eintragen der Adressen in
// die Worker-Variable UEBERWACHUNG belegen, dass sie erreichbar sind und der Agent keine Fehlalarme erzeugen würde
// (z. B. wenn ein Anbieter automatische Abrufe abweist).
// Je Adresse nur GET, wie im Agenten. Ausgabe ohne Seiteninhalte: Status, Antwortzeit, Art einer Störung, Anbieter,
// Weiterleitung, und welche Meldungen der Agent angelegt hätte. Ändert nichts am Agenten, an Workern oder Webseiten.
// Aufruf: UEBERWACHUNG="Webseite=https://www.vivalink.me/" node scripts/ueberwachung-probe.mjs [--runden 3] [--abstand 20]
// Grenze: Der Agent ruft aus dem Cloudflare-Netz ab, diese Prüfung von dort, wo sie läuft (z. B. GitHub). Ein Anbieter
// kann beide unterschiedlich behandeln.
import { runCron, alleZiele, sha256hex } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { sqliteD1 } from "../tests/sqlite-d1.mjs";

export async function probeLauf({ ueberwachung, supabase = "", runden = 3, abstandMs = 20e3, fetchFn = fetch, jetzt = () => Date.now(), warte = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const env = { UEBERWACHUNG: ueberwachung, SUPABASE_PRUEFADRESSE: supabase, AGENT_OWNER: await sha256hex("vorpruefung") };
  const ziele = alleZiele(env);
  if (!ziele.length) return { ok: false, fehler: "keine gültige Adresse (Format: Name=https://…, nur HTTPS, ohne Zugangsdaten)", ziele: [], runden: [], meldungen: [] };
  const store = agentStore(sqliteD1());
  const deps = { store, vaultStore: readOnlyVault(sqliteD1()), env, fetch: fetchFn, connectors: {} };
  const out = [];
  for (let i = 0; i < runden; i++) {
    if (i) await warte(abstandMs);
    const r = await runCron(deps, { now: jetzt(), manual: "erreichbarkeit" });
    if (!r.ok) return { ok: false, fehler: "Agent-Lauf nicht ausgeführt: " + (r.why || "unbekannt"), ziele: ziele.map((z) => z.name), runden: out, meldungen: [] };
    const letzter = ((await store.getMeta("web:letzter")) || { v: { ziele: [] } }).v.ziele;
    out.push(letzter.map((z) => ({ name: z.name, ok: z.ok, status: z.status, ms: z.ms, art: z.art, anbieter: z.anbieter, langsam: z.langsam, umgeleitet: z.umgeleitet })));
  }
  const meldungen = (await store.listItems({ statuses: ["offen"], limit: 100 })).map((i) => i.titel);
  const ok = out.at(-1).every((z) => z.ok) && meldungen.length === 0;
  // nur Namen, keine Adressen: die Ausgabe landet in öffentlichen Protokollen (GitHub), Adressen können intern sein
  return { ok, ziele: ziele.map((z) => z.name), runden: out, meldungen };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n, d) => {
    const i = process.argv.indexOf("--" + n);
    return i > 0 ? Number(process.argv[i + 1]) : d;
  };
  const runden = Math.min(5, Math.max(1, arg("runden", 3)));
  const abstandMs = Math.min(120, Math.max(0, arg("abstand", 20))) * 1e3;
  const e = await probeLauf({ ueberwachung: process.env.UEBERWACHUNG || "", supabase: process.env.SUPABASE_PRUEFADRESSE || "", runden, abstandMs });
  console.log(JSON.stringify(e, null, 2));
  if (!e.ok) process.exitCode = 1;
}
