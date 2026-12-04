// Ende-zu-Ende gegen den ECHTEN Hintergrund-Agenten (server/agent-worker.js) in der Cloudflare-Laufzeit (wrangler dev,
// lokaler D1-Speicher, gemeinsam mit dem Synchronisierungs-Worker). Läuft nur, wenn AGENT_URL und WORKER_URL gesetzt sind
// (GitHub Actions automatisch; lokal siehe docs/AGENT.md). Zeitgesteuerte Läufe über /__scheduled (--test-scheduled).
// Nur künstliche Daten; Gesundheitscheck gegen den lokalen Test-Server.
import { test, expect } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";

const A = process.env.AGENT_URL,
  W = process.env.WORKER_URL;
const ORIGIN = "http://127.0.0.1:4173";
test.skip(!A || !W, "AGENT_URL/WORKER_URL nicht gesetzt (echte Worker laufen nicht)");
// prüft nur den Server (kein Browser): einmal je Lauf, damit sich parallele Projekte nicht gegenseitig den gemeinsamen
// Not-Aus und die Stundengrenze für manuelle Läufe verstellen
test.beforeEach(({}, info) => test.skip(info.project.name !== "chromium-desktop", "nur einmal (Server-Test)"));
test.describe.configure({ mode: "serial" });

const hex = (n) => randomBytes(n).toString("hex");
const post = (path, body, token, origin = ORIGIN) => fetch(A + path, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token, ...(origin ? { origin } : {}) }, body: JSON.stringify(body) });

test("Echter Agent: Zugang über den Tresor der Synchronisierung, zeitgesteuerter Lauf, Gesundheitscheck, Freigabe, Protokoll, Not-Aus, Herkunftsprüfung", async () => {
  // Tresor anlegen wie ein gekoppeltes Gerät (Synchronisierungs-Worker, gleiche lokale Datenbank)
  // feste Test-Tresor-Kennung: ihre Prüfsumme ist beim Start des Test-Workers als AGENT_OWNER gesetzt (wie im Betrieb)
  const vault = "0e2e0e2e0e2e0e2e0e2e0e2e0e2e0e2e",
    token = "7e57".repeat(16); // nur lokaler Test-Worker
  const put = await fetch(W + "/v1/vault/" + vault, { method: "PUT", headers: { "content-type": "application/json", authorization: "Bearer " + token, origin: ORIGIN }, body: JSON.stringify({ blob: '{"v":2,"iv":"x","ct":"y"}', expected: 0 }) });
  expect([200, 409]).toContain(put.status); // 409: aus einem früheren Lauf derselben lokalen Datenbank vorhanden
  // Herkunft: fremde Webseite 403, ohne Herkunft nur die öffentliche Statusabfrage
  expect((await post("/v1/agent/status", { vault }, token, "https://example.com")).status).toBe(403);
  expect((await post("/v1/agent/status", { vault }, token, null)).status).toBe(403);
  expect((await fetch(A + "/v1/agent/health")).status).toBe(200);
  // Rückruf der Google-Zustimmung: ohne Herkunft erreichbar (Weiterleitung von Google), ohne gültigen Zustand abgewiesen;
  // andere Pfade per GET und fremde Herkunft bleiben gesperrt
  const rr = await fetch(A + "/v1/agent/google/rueckruf?state=" + hex(16) + "&code=x");
  expect(rr.status).toBe(400);
  expect(rr.headers.get("content-type")).toContain("text/html");
  expect(rr.headers.get("content-security-policy")).toContain("default-src 'none'");
  expect((await fetch(A + "/v1/agent/google/rueckruf?state=x", { headers: { origin: "https://example.com" } })).status).toBe(403);
  expect((await fetch(A + "/v1/agent/status")).status).toBe(403);
  expect((await post("/v1/agent/google/start", { vault }, token, null)).status).toBe(403);
  // Zugang
  expect((await post("/v1/agent/status", { vault }, hex(32))).status).toBe(401);
  // anderer, gültiger Tresor (jeder kann einen anlegen) → 403
  const v2 = hex(16),
    t2 = hex(32);
  expect((await fetch(W + "/v1/vault/" + v2, { method: "PUT", headers: { "content-type": "application/json", authorization: "Bearer " + t2, origin: ORIGIN }, body: JSON.stringify({ blob: "{}", expected: 0 }) })).status).toBe(200);
  expect((await post("/v1/agent/status", { vault: v2 }, t2)).status).toBe(403);
  const st = await post("/v1/agent/status", { vault }, token);
  expect(st.status).toBe(200);
  expect(st.headers.get("access-control-allow-origin")).toBe(ORIGIN);
  expect((await st.json()).einstellungen.levels).toMatchObject({ technik: 2, finanzen: 1 });
  // zeitgesteuerter Lauf (Cloudflare-Zeitplan) → Gesundheitscheck gegen den lokalen Test-Server
  const sch = await fetch(A + "/__scheduled?cron=" + encodeURIComponent("*/15 * * * *"));
  expect(sch.status).toBe(200);
  await expect.poll(async () => (await (await post("/v1/agent/status", { vault }, token)).json()).letzterLauf, { timeout: 15_000 }).not.toBeNull();
  // manuell erneut (gleiche Logik; unabhängig davon, ob der Tagescheck schon lief)
  // läuft der zeitgesteuerte Lauf noch, lehnt die Sperre ab (409 „läuft bereits“) – dann kurz warten und erneut
  let man;
  await expect.poll(async () => (man = await post("/v1/agent/ausfuehren", { vault, job: "gesundheit" }, token)).status, { timeout: 30_000 }).not.toBe(409);
  expect(man.status).toBe(200);
  const s2 = await (await post("/v1/agent/status", { vault }, token)).json();
  expect(s2.aufgaben.gesundheit.lastDay).toBe(new Date().toISOString().slice(0, 10));
  const codes = Object.fromEntries(s2.gesundheit.checks.map((c) => [c.code, c.ok]));
  expect(codes, JSON.stringify(s2.gesundheit)).toMatchObject({ app_offline: true, app_version: true, sync_down: true, ki_down: false }); // KI-Adresse im Test absichtlich nicht vorhanden
  // Vorgang „KI-Gegenstelle gestört“ in der Warteschlange; zur Kenntnis nehmen
  const e = await (await post("/v1/agent/eingang", { vault }, token)).json();
  const ki = e.items.find((i) => i.titel === "KI-Gegenstelle gestört");
  expect(ki).toBeTruthy();
  expect((await post("/v1/agent/entscheiden", { vault, id: ki.id, entscheidung: "freigeben", hash: ki.hash }, token)).status).toBe(200);
  // öffentliche Statusabfrage: lebt, keine Unternehmensdaten
  const h = await (await fetch(A + "/v1/agent/health")).json();
  expect(h).toMatchObject({ ok: true, service: "vivalink-agent" });
  // Not-Aus
  const cur = await (await post("/v1/agent/einstellungen", { vault }, token)).json();
  expect((await post("/v1/agent/einstellungen", { vault, ver: cur.ver, neu: { ...cur.einstellungen, notaus: true } }, token)).status).toBe(200);
  expect((await post("/v1/agent/ausfuehren", { vault, job: "gesundheit" }, token)).status).toBe(423);
  expect((await (await fetch(A + "/v1/agent/health")).json()).notaus).toBe(true);
  const c2 = await (await post("/v1/agent/einstellungen", { vault }, token)).json();
  expect((await post("/v1/agent/einstellungen", { vault, ver: c2.ver, neu: { ...c2.einstellungen, notaus: false } }, token)).status).toBe(200);
  // Protokoll vollständig
  const log = (await (await post("/v1/agent/protokoll", { vault, seit: 0 }, token)).json()).eintraege;
  for (const art of ["aufgabe", "vorgang", "entscheidung", "einstellung"]) expect(log.some((x) => x.art === art), art).toBe(true);
  expect(JSON.stringify(log)).not.toContain(token);
  // Der Agent schreibt nie in die Datenbank der Synchronisierung: Tresor unverändert
  const g = await (await fetch(W + "/v1/vault/" + vault, { headers: { authorization: "Bearer " + token, origin: ORIGIN } })).json();
  expect(g).toMatchObject({ blob: '{"v":2,"iv":"x","ct":"y"}' });
  void createHash;
});
