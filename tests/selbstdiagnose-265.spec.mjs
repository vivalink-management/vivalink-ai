// ab 2.65 (V1/V2): Die Selbstdiagnose übernimmt Versions- und Gesundheitsabgleich der wöchentlichen Claude-Wartung und
// erkennt fehlende, veraltete und widersprüchliche Ergebnisse: Testlauf auf main fehlt/ist veraltet, Agent meldet „ok“
// mit veraltetem Lauf oder ohne Version, Wächter läuft nicht. Grenzwerte aus gemessenen Verzögerungen von GitHub
// (Tests bis 28,6 h, Wächter bis 10,8 h zwischen zwei Läufen). Nur künstliche Daten, keine echten Server.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { diagnose, appFiles, laufLatest } from "../scripts/selbstdiagnose.mjs";

const P = "https://pages.test/app/",
  SY = "https://sync.test",
  AG = "https://agent.test";
const local = (p) => readFileSync(new URL("../" + p, import.meta.url));
const AGENT_V = readFileSync(new URL("../server/agent-core.mjs", import.meta.url), "utf8").match(/AGENT_VERSION = "([^"]+)"/)[1];
const NOW = Date.UTC(2026, 11, 3, 6);
const h = (n) => new Date(NOW - n * 3600e3).toISOString();
function fake(health) {
  return async (url) => {
    const u = url.split("?")[0];
    if (u.startsWith(P)) return new Response(local(u.slice(P.length) || "index.html"));
    if (u === SY + "/v1/health") return new Response('{"ok":true}');
    if (u === AG + "/v1/agent/health") return new Response(JSON.stringify({ ok: true, version: AGENT_V, letzterLaufMin: 4, notaus: false, stoerungen: [], ...health }));
    return new Response("", { status: 404 });
  };
}
const run = (extra = {}, health = {}) => diagnose({ fetch: fake(health), targets: { pages: P, sync: SY, agent: AG }, now: NOW, files: appFiles().slice(0, 3), ...extra });
const keys = (r) => r.befunde.map((b) => b.key);

test("Testergebnis: frisch ok, ein ausgelassener Lauf Hinweis, zwei ausgelassene oder fehlendes Ergebnis Störung", async () => {
  expect((await run({ ci: async () => ({ conclusion: "success", at: h(20) }) })).ok).toBe(true);
  const r1 = await run({ ci: async () => ({ conclusion: "success", at: h(40) }) });
  expect(r1.ok).toBe(true);
  expect(keys(r1)).toEqual(["hinweis:ci_ausgelassen"]);
  const r2 = await run({ ci: async () => ({ conclusion: "success", at: h(60), url: "u" }) });
  expect(r2.ok).toBe(false);
  expect(r2.befunde[0]).toMatchObject({ key: "live:ci_veraltet", sev: 2, analyse: { katalog: "tests-veraltet" } });
  expect(r2.befunde[0].detail).toContain("60 Stunden");
  const r3 = await run({ ci: async () => null });
  expect(keys(r3)).toEqual(["live:ci_fehlt"]);
  const r4 = await run({ ci: async () => { throw new Error("netz"); } });
  expect(keys(r4)).toEqual(["live:ci_fehlt"]);
  // ohne Abfrage (z. B. lokaler Aufruf ohne Repository-Angabe) keine Behauptung
  expect((await run({})).ok).toBe(true);
});

test("Agent: „ok“ mit veraltetem oder fehlendem Lauf und fehlende Version sind widersprüchlich", async () => {
  const r1 = await run({}, { letzterLaufMin: 90 });
  expect(r1.befunde[0]).toMatchObject({ key: "live:agent_widerspruch", sev: 2, analyse: { katalog: "agent-status-widerspruch" } });
  expect(keys(await run({}, { letzterLaufMin: undefined }))).toContain("live:agent_widerspruch");
  const r3 = await run({}, { version: undefined });
  expect(keys(r3)).toEqual(["live:agent_version_fehlt"]);
  expect(r3.ok).toBe(false);
  // echtes Stehen bleibt die schwerere Störung, kein doppelter Befund
  const r4 = await run({}, { ok: false, letzterLaufMin: 300 });
  expect(keys(r4)).toEqual(["live:agent_stale"]);
});

test("Gegenseitige Überwachung: Wächter fehlt, veraltet oder rot", async () => {
  expect((await run({ waechter: async () => ({ conclusion: "success", at: h(10) }) })).ok).toBe(true);
  expect(keys(await run({ waechter: async () => ({ conclusion: "success", at: h(20) }) }))).toEqual(["live:waechter_veraltet"]);
  expect(keys(await run({ waechter: async () => ({ conclusion: "failure", at: h(1) }) }))).toEqual(["live:waechter_rot"]);
  expect(keys(await run({ waechter: async () => null }))).toEqual(["live:waechter_fehlt"]);
  for (const r of [await run({ waechter: async () => null })]) expect(r.befunde[0].analyse.katalog).toBe("waechter");
});

test("laufLatest: nur lesend, letzter abgeschlossener Lauf auf main", async () => {
  const calls = [];
  const f = async (url, init) => {
    calls.push({ url, method: (init && init.method) || "GET" });
    return new Response(JSON.stringify({ workflow_runs: [{ conclusion: "success", run_started_at: "2026-12-03T05:00:00Z", html_url: "u" }] }));
  };
  expect(await laufLatest("agent-waechter.yml", { fetchFn: f, repo: "o/r" })).toEqual({ conclusion: "success", at: "2026-12-03T05:00:00Z", url: "u" });
  expect(calls[0].url).toContain("/actions/workflows/agent-waechter.yml/runs?branch=main&status=completed");
  expect(calls.every((c) => c.method === "GET")).toBe(true);
  expect(await laufLatest("x.yml", { fetchFn: f, repo: "" })).toBe(null);
});

test("Wächter-Ablauf prüft die Selbstdiagnose ohne zusätzliche Berechtigung", async () => {
  const y = readFileSync(new URL("../.github/workflows/agent-waechter.yml", import.meta.url), "utf8");
  expect(y).toMatch(/permissions:\n  contents: read\n\n/);
  expect(y).toContain("selbstdiagnose.yml/runs?branch=main&status=completed");
  expect(y).toContain('[ "$ALTER" -le 30 ]');
  const sd = readFileSync(new URL("../.github/workflows/selbstdiagnose.yml", import.meta.url), "utf8");
  expect(sd).toMatch(/permissions:\n  contents: read\n  actions: read\n\n/);
});
