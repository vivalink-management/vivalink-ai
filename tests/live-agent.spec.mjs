// LIVE-Prüfung des bereitgestellten Hintergrund-Agenten „vivalink-agent“ (nur Statusabfragen und Zugriffsschutz).
// Sicher: keine Unternehmensdaten; ein neuer Zufalls-Tresor auf dem Synchronisierungs-Server prüft, dass ein fremder
// (gültiger) Tresor abgewiesen wird, und wird danach gesperrt. Läuft nur mit LIVE=1 (Ablauf „Live-Prüfung Agent“).
import { test, expect } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { AGENT_VERSION } from "../server/agent-core.mjs";

const AG = process.env.LIVE_AGENT || "https://vivalink-agent.hidden-art-0326.workers.dev";
const SY = "https://vivalink-sync.hidden-art-0326.workers.dev";
const APP = "https://vivalink-management.github.io";
test.skip(!process.env.LIVE, "nur mit LIVE=1");
test.setTimeout(25 * 60e3);
const hex = (n) => randomBytes(n).toString("hex");

test("Live: Agent arbeitet im Hintergrund (Zeitplan), Gesundheitscheck, Zugriffsschutz, Herkunftsprüfung", async () => {
  // Hintergrundarbeit: spätestens nach einem Zeitplan-Intervall (15 Minuten) ist ein Lauf vermerkt
  let h;
  await expect
    .poll(async () => ((h = await (await fetch(AG + "/v1/agent/health")).json()), h.letzterLaufMin), { timeout: 20 * 60e3, intervals: [30e3] })
    .not.toBeNull();
  console.log("ERGEBNIS health " + JSON.stringify(h));
  expect(h).toMatchObject({ service: "vivalink-agent", version: process.env.LIVE_AGENT_VERSION || AGENT_VERSION, ok: true, notaus: false }); // bereitgestellt = Programmstand
  // keine Unternehmensdaten; ab 1.2.1 zusätzlich die Not-Aus-Wechsel (nur ein/aus und Alter in Minuten)
  const mitWechsel = !["1.0.0", "1.1.0", "1.2.0"].includes(h.version);
  expect(Object.keys(h).sort()).toEqual(["letzterLaufMin", "notaus", ...(mitWechsel ? ["notausWechsel"] : []), "ok", "service", "stoerungen", "version"]);
  if (mitWechsel) for (const w of h.notausWechsel) expect(Object.keys(w).sort()).toEqual(["an", "vorMin"]);
  // Herkunft: fremde Webseite und Aufrufe ohne Herkunft (außer Status) → 403
  const post = (path, body, { origin = APP, token } = {}) => fetch(AG + path, { method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}), ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) });
  expect((await post("/v1/agent/status", {}, { origin: "https://example.com" })).status).toBe(403);
  expect((await post("/v1/agent/status", {}, { origin: null })).status).toBe(403);
  // ohne bzw. mit falschem Zugang → 401
  const r401 = await post("/v1/agent/status", { vault: hex(16) }, { token: hex(32) });
  expect(r401.status).toBe(401);
  expect(r401.headers.get("access-control-allow-origin")).toBe(APP);
  // gültiger, aber fremder Tresor (jeder kann einen anlegen) → 403, keine Daten
  const v = hex(16),
    t = hex(32);
  expect((await fetch(SY + "/v1/vault/" + v, { method: "PUT", headers: { "content-type": "application/json", authorization: "Bearer " + t }, body: JSON.stringify({ blob: '{"v":2,"iv":"x","ct":"y"}', expected: 0 }) })).status).toBe(200);
  for (const p of ["status", "eingang", "einstellungen", "protokoll", "ausfuehren", "entscheiden"]) {
    const r = await post("/v1/agent/" + p, { vault: v, job: "gesundheit", neu: { notaus: true }, ver: 1 }, { token: t });
    expect(r.status, p).toBe(403);
    const j = await r.json();
    expect(Object.keys(j)).toEqual(["error"]);
  }
  // Test-Tresor sperren
  expect((await fetch(SY + "/v1/vault/" + v, { method: "DELETE", headers: { authorization: "Bearer " + t } })).status).toBe(200);
});
