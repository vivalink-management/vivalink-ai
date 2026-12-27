// LIVE-Prüfung der Absicherung des KI-Workers (ab 02.12.2026): Nur der Tresor des Gründers darf die KI nutzen.
// Sicher und ohne Verbrauch: Ein neuer Zufalls-Tresor auf dem Synchronisierungs-Server (danach gesperrt) muss bei
// Chat und Spracherkennung mit 403 abgewiesen werden – bevor ein Modell aufgerufen wird. Keine Unternehmensdaten.
// Läuft nur mit LIVE=1 (Ablauf „Live-Prüfung KI-Schutz“).
import { test, expect } from "@playwright/test";
import { randomBytes } from "node:crypto";

const KI = "https://vivalink-ki.hidden-art-0326.workers.dev";
const SY = "https://vivalink-sync.hidden-art-0326.workers.dev";
const APP = "https://vivalink-management.github.io";
test.skip(!process.env.LIVE, "nur mit LIVE=1");
const hex = (n) => randomBytes(n).toString("hex");

test("Live: KI-Worker nimmt nur den Tresor des Gründers an; Status, Herkunft und Zugang wie bisher", async () => {
  const st = await fetch(KI + "/v1/ki/status", { headers: { origin: APP } });
  expect(st.status).toBe(200);
  const sj = await st.json();
  console.log("ERGEBNIS status " + JSON.stringify(sj));
  expect(sj).toMatchObject({ ok: true, service: "vivalink-ki" });
  // übernommen aus der früheren „Live-Prüfung KI“ (tests/live-ki.spec.mjs, 27.12.2026 entfernt): Tagesgrenze, CORS, Fehlerform
  expect(sj.budget).toBeLessThan(10000);
  expect(st.headers.get("access-control-allow-origin")).toBe(APP);
  expect((await fetch(KI + "/v1/ki/status", { headers: { origin: "https://example.com" } })).status).toBe(403);
  expect((await fetch(KI + "/v1/ki/chat", { method: "GET", headers: { origin: APP } })).status).toBe(404);
  const post = (path, body, token, origin = APP) => fetch(KI + path, { method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}), ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) });
  expect((await post("/v1/ki/chat", { vault: hex(16), messages: [{ role: "user", content: "x" }] }, hex(32), "https://example.com")).status).toBe(403);
  for (const [name, token, vault] of [
    ["ohne Zugang", "", hex(16)],
    ["zufälliger Zugang", hex(32), hex(16)],
    ["ungültige Tresor-Kennung", hex(32), "x"],
  ]) {
    const r = await post("/v1/ki/chat", { vault, messages: [{ role: "user", content: "x" }] }, token);
    expect(r.status, name).toBe(401);
    expect(await r.text(), name).toBe('{"error":"unauthorized"}');
  }
  // gültiger, aber fremder Tresor (jeder kann einen anlegen) → 403 ohne Modellaufruf
  const v = hex(16),
    t = hex(32);
  expect((await fetch(SY + "/v1/vault/" + v, { method: "PUT", headers: { "content-type": "application/json", authorization: "Bearer " + t }, body: JSON.stringify({ blob: '{"v":2,"iv":"x","ct":"y"}', expected: 0 }) })).status).toBe(200);
  const c = await post("/v1/ki/chat", { vault: v, messages: [{ role: "user", content: "Hallo" }] }, t);
  const s = await post("/v1/ki/stt", { vault: v, audio: Buffer.from("x".repeat(3000)).toString("base64"), type: "audio/mp4" }, t);
  console.log("ERGEBNIS fremder Tresor chat=" + c.status + " stt=" + s.status);
  expect(c.status).toBe(403);
  expect(s.status).toBe(403);
  expect(Object.keys(await c.json())).toEqual(["error"]);
  expect((await fetch(SY + "/v1/vault/" + v, { method: "DELETE", headers: { authorization: "Bearer " + t } })).status).toBe(200);
  // gesperrter Test-Zugang darf danach nicht mehr angenommen werden (übernommen aus tests/live-ki-funktion.spec.mjs)
  const nach = await post("/v1/ki/chat", { vault: v, messages: [{ role: "user", content: "x" }] }, t);
  expect(nach.status).toBe(401);
});
