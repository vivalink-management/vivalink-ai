// Vorher-/Nachher-Erfassung für Bereitstellungen (scripts/systemstand.mjs): nur GET, keine Zugangsdaten; erkennt
// Änderungen an App, Synchronisierung und KI-Gegenstelle sowie eine falsche oder gestörte Agent-Version.
import { test, expect } from "@playwright/test";
import { erfasse, vergleiche, ZIELE } from "../scripts/systemstand.mjs";

function netz(o = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, method: init.method, headers: init.headers });
    if (o.offline && url.startsWith(o.offline)) throw new Error("offline");
    const u = url.split("?")[0];
    const map = {
      [ZIELE.app + "js/core.js"]: [200, `const APP_VERSION = "${o.app || "2.28.0"}";`],
      [ZIELE.app + "sw.js"]: [200, `const VERSION = "${o.app || "2.28.0"}";`],
      [ZIELE.sync + "/v1/health"]: o.syncDown ? [503, "{}"] : [200, '{"ok":true,"service":"vivalink-sync","geheim":"nie übernehmen"}'],
      [ZIELE.ki + "/v1/ki/status"]: [200, '{"ok":true,"service":"vivalink-ki"}'],
      [ZIELE.agent + "/v1/agent/health"]: [200, JSON.stringify({ ok: o.agentOk ?? true, service: "vivalink-agent", version: o.agent || "1.1.0", letzterLaufMin: 3, notaus: !!o.notaus, stoerungen: [] })],
    };
    const [s, b] = map[u] || [404, ""];
    return new Response(b, { status: s });
  };
  f.calls = calls;
  return f;
}

test("Nur lesend, ohne Zugangsdaten; nur bekannte Felder übernommen", async () => {
  const n = netz();
  const s = await erfasse({ fetchFn: n });
  expect(n.calls.every((c) => c.method === "GET" && !JSON.stringify(c.headers || {}).toLowerCase().includes("authorization"))).toBe(true);
  expect(s).toEqual({
    app: { status: 200, version: "2.28.0", sw: "2.28.0" },
    sync: { status: 200, ok: true, service: "vivalink-sync" },
    ki: { status: 200, ok: true, service: "vivalink-ki" },
    agent: { status: 200, ok: true, service: "vivalink-agent", version: "1.1.0", notaus: false, stoerungen: 0 },
  });
});

test("Bereitstellung nur des Agenten: unverändert; jede andere Änderung, falsche Version oder Not-Aus fällt auf", async () => {
  const vorher = await erfasse({ fetchFn: netz() });
  expect(vergleiche(vorher, await erfasse({ fetchFn: netz({ agent: "1.2.0" }) }), { agent: "1.2.0" }).unveraendert).toBe(true);
  // noch kein Lauf der neuen Version: nur Hinweis, kein Abbruch
  const ersterLauf = vergleiche(vorher, await erfasse({ fetchFn: netz({ agent: "1.2.0", agentOk: false }) }), { agent: "1.2.0" });
  expect(ersterLauf.unveraendert).toBe(true);
  expect(ersterLauf.befunde.find((b) => b.hinweis).bestanden).toBe(false);
  for (const [o, name] of [
    [{ agent: "1.2.0", app: "2.27.1" }, "app unverändert"],
    [{ agent: "1.2.0", syncDown: true }, "sync unverändert"],
    [{ agent: "1.2.0", offline: ZIELE.ki }, "ki unverändert"],
    [{ agent: "1.1.0" }, "Agent meldet Version 1.2.0"],
    [{ agent: "1.2.0", notaus: true }, "Agent ohne Not-Aus"],
    [{ agent: "1.2.0", offline: ZIELE.agent }, "Agent erreichbar, gleicher Dienst"],
  ]) {
    const r = vergleiche(vorher, await erfasse({ fetchFn: netz(o) }), { agent: "1.2.0" });
    expect(r.unveraendert, name).toBe(false);
    expect(r.befunde.find((b) => b.name === name).bestanden, name).toBe(false);
  }
});
