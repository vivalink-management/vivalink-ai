// ab Agent 1.16.0: geschützter Bereitstellungsablauf des Hintergrund-Agenten (vorbereitet, nicht aktiviert) – nur mit
// Attrappen der Cloudflare-API und von wrangler (kein echter Cloudflare-Zugang, kein Token, kein Netzaufruf).
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { bereitstellen, nurAgent, NurAgentFehler, cfGetFuer, gesundheit, versionAusAusgabe, GESUNDHEIT_URL, WORKER, KONFIG } from "../scripts/agent-bereitstellung.mjs";
import { AGENT_VERSION } from "../server/agent-core.mjs";

const KONTO = "f".repeat(32);
const VORHER = "11111111-1111-4111-8111-111111111111",
  NEU = "22222222-2222-4222-8222-222222222222";
const TOML = readFileSync(new URL("../server/agent-wrangler.toml", import.meta.url), "utf8");
// Live-Bindungen wie in agent-wrangler.toml (Variablen, D1 AGENT und DB) plus Secrets, die nie in der Konfiguration stehen
const LIVE_BINDUNGEN = [
  ...[...TOML.matchAll(/^([A-Z_]+)\s*=\s*"/gm)].map((m) => ({ type: "plain_text", name: m[1] })),
  { type: "d1", name: "AGENT", id: "61332aff-5e31-44d4-9dac-a1c1c3261c63" },
  { type: "d1", name: "DB", id: "e7fe02bf-a75d-4b6a-b641-28ae887b75ff" },
  { type: "secret_text", name: "AGENT_OWNER" },
  { type: "secret_text", name: "UEBERWACHUNG" },
];

/* Attrappe der Cloudflare-API (nur GET) und von wrangler */
function cloudflare({ tokenOk = true, gesundNach = AGENT_VERSION, deployFehler = false, uploadFehler = false, bindungen = LIVE_BINDUNGEN, zeitplan = ["*/15 * * * *"], vorher = VORHER, fremdeSichtbar = false } = {}) {
  const aufrufe = [],
    befehle = [];
  let aktiv = "alt";
  const fetchFn = async (url, init = {}) => {
    aufrufe.push({ url, auth: (init.headers || {}).authorization || null, origin: (init.headers || {}).origin || null, method: init.method || "GET" });
    const ok = (result) => new Response(JSON.stringify({ success: true, result }), { status: 200 });
    const no = (s) => new Response(JSON.stringify({ success: false, errors: [{ code: 10000 }] }), { status: s });
    if (url === GESUNDHEIT_URL) return new Response(JSON.stringify({ ok: true, service: "vivalink-agent", version: aktiv === "neu" ? gesundNach : "1.17.0", notaus: false, letzterLaufMin: 3 }), { status: 200 });
    const p = url.replace("https://api.cloudflare.com/client/v4", "");
    if (p.startsWith("/accounts?")) return ok([{ id: KONTO }]);
    if (p.endsWith("/tokens/verify")) return tokenOk ? ok({ status: "active", expires_on: new Date(Date.now() + 30 * 864e5).toISOString() }) : no(401);
    if (p.endsWith("/workers/scripts/vivalink-agent/settings")) return ok(bindungen ? { bindings: bindungen } : {});
    if (p.endsWith("/workers/scripts/vivalink-agent/schedules")) return zeitplan ? ok({ schedules: zeitplan.map((cron) => ({ cron })) }) : no(403);
    if (p.endsWith("/workers/scripts/vivalink-agent/deployments")) return ok({ deployments: [{ created_on: "2026-12-01T10:00:00Z", versions: [{ version_id: vorher, percentage: 100 }] }] });
    if (/\/workers\/scripts\/vivalink-(sync|ki)\/settings$/.test(p)) return fremdeSichtbar ? ok({ bindings: [] }) : no(403);
    if (p.endsWith("/workers/scripts")) return ok(fremdeSichtbar ? [{ id: "vivalink-agent" }, { id: "vivalink-website" }] : [{ id: "vivalink-agent" }]);
    return no(403);
  };
  const run = (args) => {
    befehle.push(args.join(" "));
    if (args[0] === "versions" && args[1] === "upload") return uploadFehler ? { code: 1, text: "Fehler" } : { code: 0, text: "Uploaded vivalink-agent\nWorker Version ID: " + NEU };
    if (args[0] === "versions" && args[1] === "deploy") {
      if (args[2].startsWith(NEU) && deployFehler) return { code: 1, text: "Fehler" };
      aktiv = args[2].startsWith(NEU) ? "neu" : "alt";
      return { code: 0, text: "ok" };
    }
    return { code: 0, text: "" };
  };
  return { fetchFn, run, aufrufe, befehle, aktiv: () => aktiv };
}
const leise = () => {};
const sofort = async () => {};
const ATTRAPPE = ["agent", "test", "wert"].join("-"); // künstlicher Wert (kein echter Zugang)

test("Agent-Bereitstellung: Prüfung → Rückkehrpunkt → Bindungen/Zeitplan → Hochladen → Aktivieren → Gesundheit 1.18.0; Token nur an api.cloudflare.com", async () => {
  expect(AGENT_VERSION).toBe("1.18.0");
  const cf = cloudflare();
  const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: ATTRAPPE, log: leise, warten: sofort });
  expect(r.ok).toBe(true);
  expect(r).toMatchObject({ vorher: VORHER, neu: NEU, laufOk: true });
  expect(r.schritte.map((s) => s.name)).toEqual([
    "Konfiguration (nur vivalink-agent, keine Routen, Domains, fremden Datenbanken, Stufe ≤ 2)",
    "Konto ermittelt",
    "Token-Berechtigungen (nur vivalink-agent, alles andere gesperrt)",
    "Vorherige Version festgehalten",
    "Bindungen und Variablen (D1 AGENT und DB, nichts geht verloren)",
    "Zeitplan unverändert",
    "Neue Version hochgeladen (noch nicht aktiv)",
    "Neue Version aktiviert",
    "Gesundheitsprüfung (Dienst vivalink-agent, Version 1.18.0)",
  ]);
  expect(cf.befehle).toEqual([`versions upload -c agent-wrangler.toml --message Agent ${AGENT_VERSION} (geschützter Ablauf)`, `versions deploy ${NEU}@100% -y -c agent-wrangler.toml --message Agent ${AGENT_VERSION}`]);
  // Token nur an die Cloudflare-API, nur lesend; Gesundheitsabfrage ohne Token mit App-Herkunft
  for (const a of cf.aufrufe) {
    expect(a.method).toBe("GET");
    if (a.auth) expect(new URL(a.url).hostname).toBe("api.cloudflare.com");
  }
  expect(cf.aufrufe.filter((a) => a.url === GESUNDHEIT_URL).every((a) => !a.auth && a.origin === "https://vivalink-management.github.io")).toBe(true);
  expect(GESUNDHEIT_URL).toMatch(/^https:\/\/vivalink-agent\.[a-z0-9-]+\.workers\.dev\/v1\/agent\/health$/);
  // nur der eigene Worker wird über die API bearbeitet/abgelesen (die Token-Prüfung liest fremde nur, um ihre Sperre zu belegen)
  const workerPfade = cf.aufrufe.map((a) => (a.url.match(/\/workers\/scripts\/([^/?]+)\/(deployments|schedules)/) || [])[1]).filter(Boolean);
  expect(new Set(workerPfade)).toEqual(new Set(["vivalink-agent"]));
});

test("Agent-Bereitstellung: Fehler bei Gesundheitsprüfung oder Aktivierung → automatische Rückkehr zur festgehaltenen Version", async () => {
  const cf = cloudflare({ gesundNach: "1.17.0" }); // neue Version meldet die alte Versionsnummer
  const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, warten: sofort });
  expect(r).toMatchObject({ ok: false, rueckkehr: true, fehler: "Gesundheitsprüfung fehlgeschlagen" });
  expect(cf.befehle.at(-1)).toBe(`versions deploy ${VORHER}@100% -y -c agent-wrangler.toml --message Rückkehr nach Fehler`);
  expect(cf.aktiv()).toBe("alt");
  const cf2 = cloudflare({ deployFehler: true });
  const r2 = await bereitstellen({ fetchFn: cf2.fetchFn, run: cf2.run, token: "t", log: leise, warten: sofort });
  expect(r2).toMatchObject({ ok: false, rueckkehr: true });
  expect(cf2.aktiv()).toBe("alt");
  // Hochladen gescheitert → nichts aktiviert, keine Rückkehr nötig
  const cf3 = cloudflare({ uploadFehler: true });
  const r3 = await bereitstellen({ fetchFn: cf3.fetchFn, run: cf3.run, token: "t", log: leise, warten: sofort });
  expect(r3.ok).toBe(false);
  expect(cf3.befehle.filter((b) => b.startsWith("versions deploy"))).toEqual([]);
});

test("Agent-Bereitstellung: ohne Token kein einziger Aufruf; ungültiges oder zu weites Token, fehlender Rückkehrpunkt, D1-/Zeitplanabweichung → nichts hochgeladen; Probe lädt nie hoch", async () => {
  // ohne Token: weder API noch wrangler (auch keine Probe)
  for (const probe of [false, true]) {
    const cf = cloudflare();
    const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "", log: leise, probe, warten: sofort });
    expect(r.ok).toBe(false);
    expect(cf.aufrufe).toEqual([]);
    expect(cf.befehle).toEqual([]);
  }
  const faelle = {
    "Token ungültig": { tokenOk: false },
    "Token sieht weitere Worker (kontoweites Recht)": { fremdeSichtbar: true },
    "kein Rückkehrpunkt": { vorher: "kaputt" },
    "Variable ginge verloren": { bindungen: [...LIVE_BINDUNGEN, { type: "plain_text", name: "NUR_LIVE" }] },
    "andere D1-Datenbank": { bindungen: LIVE_BINDUNGEN.map((b) => (b.name === "AGENT" ? { ...b, id: "00000000-0000-4000-8000-000000000000" } : b)) },
    "D1-Bindung fehlt live": { bindungen: LIVE_BINDUNGEN.filter((b) => b.name !== "DB") },
    "Bindungen nicht ablesbar": { bindungen: null },
    "Zeitplan weicht ab": { zeitplan: ["0 * * * *"] },
    "Zeitplan nicht ablesbar": { zeitplan: null },
  };
  for (const [name, opt] of Object.entries(faelle)) {
    for (const probe of [false, true]) {
      const cf = cloudflare(opt);
      const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, probe, warten: sofort });
      expect(r.ok, name).toBe(false);
      expect(cf.befehle, name).toEqual([]);
    }
  }
  // Probe: nur Prüfungen und ein Trockenlauf
  const cf = cloudflare();
  const p = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, probe: true, warten: sofort });
  expect(p).toMatchObject({ ok: true, probe: true, vorher: VORHER });
  expect(cf.befehle).toEqual(["deploy -c agent-wrangler.toml --dry-run --outdir /tmp/agent-probe"]);
  expect(cf.aufrufe.some((a) => a.url === GESUNDHEIT_URL)).toBe(false);
  expect(versionAusAusgabe("Worker Version ID: " + NEU)).toBe(NEU);
  expect(versionAusAusgabe("nichts")).toBeNull();
  expect((await gesundheit(async () => new Response("x", { status: 503 }), "1.17.0", { versuche: 2, warten: sofort })).ok).toBe(false);
  // fremder Dienst unter der Adresse → keine Gesundheit
  expect((await gesundheit(async () => new Response(JSON.stringify({ ok: true, service: "vivalink-ki", version: "1.17.0" })), "1.17.0", { versuche: 1, warten: sofort })).ok).toBe(false);
});

test("Agent-Bereitstellung: nur Worker vivalink-agent – fest verdrahtet, vor jedem Aufruf und jedem wrangler-Befehl geprüft", async () => {
  expect(WORKER).toBe("vivalink-agent");
  expect(KONFIG).toBe("agent-wrangler.toml");
  // Pfade anderer Worker und abweichende wrangler-Befehle werden abgewiesen
  expect(() => nurAgent({ pfad: "/accounts/x/workers/scripts/vivalink-website/settings" })).toThrow(NurAgentFehler);
  expect(() => nurAgent({ pfad: "/accounts/x/workers/scripts/vivalink-ki/deployments" })).toThrow(NurAgentFehler);
  expect(nurAgent({ pfad: "/accounts/x/workers/scripts/vivalink-agent/deployments" })).toBe(true);
  for (const args of [
    ["versions", "upload", "-c", "ki-wrangler.toml"],
    ["versions", "upload", "-c", "agent-wrangler.toml", "--name", "vivalink-website"],
    ["versions", "upload", "-c", "agent-wrangler.toml", "--config=wrangler.toml"],
    ["deploy", "-c", "agent-wrangler.toml"], // ungeprüftes deploy ohne Rückkehrpunkt
    ["delete", "-c", "agent-wrangler.toml"],
    ["secret", "put", "X", "-c", "agent-wrangler.toml"],
    ["d1", "execute", "vivalink-agent", "-c", "agent-wrangler.toml"],
    ["triggers", "deploy", "-c", "agent-wrangler.toml"],
    ["versions", "upload"],
  ])
    expect(() => nurAgent({ args }), args.join(" ")).toThrow(NurAgentFehler);
  expect(nurAgent({ args: ["deploy", "-c", "agent-wrangler.toml", "--dry-run", "--outdir", "/tmp/agent-probe"] })).toBe(true);
  // die API-Hilfe verweigert fremde Worker, bevor ein Aufruf entsteht
  const aufrufe = [];
  const get = cfGetFuer(async (u) => (aufrufe.push(u), new Response("{}")), "t");
  await expect(get("/accounts/x/workers/scripts/vivalink-sync/settings")).rejects.toThrow(NurAgentFehler);
  expect(aufrufe).toEqual([]);
  // eine Konfiguration mit anderem Namen wird vor jedem Cloudflare-Aufruf abgelehnt
  const cf = cloudflare();
  const r = await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, warten: sofort, tomlText: TOML.replace('name = "vivalink-agent"', 'name = "vivalink-ki"') });
  expect(r.ok).toBe(false);
  expect(cf.aufrufe).toEqual([]);
  expect(cf.befehle).toEqual([]);
});

test("Geschützter Ablauf agent-bereitstellung.yml: nur manuell, nur main, Environment agent-bereitstellung, ein Secret CLOUDFLARE_AGENT_API_TOKEN, nur Lesen", () => {
  const y = readFileSync(new URL("../.github/workflows/agent-bereitstellung.yml", import.meta.url), "utf8");
  expect(y).toMatch(/^on:\n  workflow_dispatch:/m);
  expect(y).not.toMatch(/^\s+(push|pull_request|pull_request_target|schedule|workflow_run|repository_dispatch):/m);
  expect(y).toMatch(/if: github\.ref == 'refs\/heads\/main'/);
  expect(y).toMatch(/environment: agent-bereitstellung/);
  expect(y).toMatch(/CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_AGENT_API_TOKEN \}\}/);
  expect((y.match(/secrets\./g) || []).length).toBe(1);
  expect(y).toMatch(/permissions:\n  contents: read/);
  expect(y).not.toMatch(/echo .*TOKEN|set -x|wrangler@?[0-9.]* deploy\b/);
  expect(y).toMatch(/default: "probe"/);
  // Tests vor der Bereitstellung, Browser vor den Tests
  const inst = y.indexOf("npx playwright install --with-deps chromium");
  expect(inst).toBeGreaterThan(0);
  expect(inst).toBeLessThan(y.indexOf("npx playwright test"));
  expect(y.indexOf("npm run check:deploy")).toBeLessThan(y.indexOf("node scripts/agent-bereitstellung.mjs"));
  expect(y.indexOf("tests/agent-bereitstellung.spec.mjs")).toBeLessThan(y.indexOf("node scripts/agent-bereitstellung.mjs"));
});

test("Alle Abläufe mit Cloudflare-Zugang: nur manuell, nur main, eigenes Environment, ein einziges Secret, nur Leserecht am Repository", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  const mitCf = readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .map((f) => [f, readFileSync(new URL(f, dir), "utf8")])
    .filter(([, t]) => /secrets\.CLOUDFLARE/.test(t));
  expect(mitCf.map(([f]) => f).sort()).toEqual(["agent-bereitstellung.yml", "ki-bereitstellung.yml"]);
  for (const [f, y] of mitCf) {
    expect(y, f).toMatch(/^on:\n  workflow_dispatch:/m);
    expect(y, f).not.toMatch(/^\s+(push|pull_request|pull_request_target|schedule|workflow_run|repository_dispatch):/m);
    expect(y, f).toMatch(/if: github\.ref == 'refs\/heads\/main'/);
    expect(y, f).toMatch(/^\s+environment: [a-z-]+-bereitstellung$/m);
    expect((y.match(/secrets\./g) || []).length, f).toBe(1);
    expect(y, f).toMatch(/permissions:\n  contents: read\n/);
    expect(y, f).not.toMatch(/contents: write|id-token: write|pull-requests: write|actions: write/);
    expect(y, f).not.toMatch(/set -x/);
  }
  // die Environments sind getrennt: KI-Token und Agent-Token nie im selben Ablauf
  const env = mitCf.map(([, y]) => y.match(/environment: ([a-z-]+)/)[1]);
  expect(new Set(env).size).toBe(env.length);
});

test("Rechte-Zuordnung: jeder Cloudflare-Aufruf und jeder wrangler-Befehl des Ablaufs steht mit seinem Recht in docs/AGENT-BEREITSTELLUNG.md", async () => {
  // ab 2.53: Ein neuer API-Aufruf ohne dokumentiertes Recht würde unbemerkt ein weiteres Token-Recht verlangen – das soll
  // auffallen, bevor jemand das Token erweitert. Erfasst werden alle Pfade über alle Verzweigungen (Erfolg, Rückkehr, Probe,
  // ungültiges Token mit Rückfall auf /user/tokens/verify, Konto ohne CF_ACCOUNT_ID).
  const doku = readFileSync(new URL("../docs/AGENT-BEREITSTELLUNG.md", import.meta.url), "utf8");
  const pfade = new Set(),
    befehle = new Set();
  const varianten = [[{}, {}], [{ gesundNach: "1.17.0" }, {}], [{}, { probe: true }], [{ tokenOk: false }, {}], [{}, { accountId: KONTO }]];
  for (const [opt, zusatz] of varianten) {
    const cf = cloudflare(opt);
    await bereitstellen({ fetchFn: cf.fetchFn, run: cf.run, token: "t", log: leise, warten: sofort, ...zusatz });
    for (const a of cf.aufrufe) if (a.url !== GESUNDHEIT_URL) pfade.add(a.url.replace("https://api.cloudflare.com/client/v4", "").replace(/\/accounts\/[0-9a-f]{32}/, "/accounts/{konto}"));
    for (const b of cf.befehle) befehle.add(b.split(" ").slice(0, 2).join(" "));
  }
  expect(pfade.size).toBeGreaterThan(15);
  for (const p of pfade) expect(doku, p).toContain("`GET " + p + "`");
  for (const b of befehle) expect(doku, b).toContain("`wrangler " + b);
  expect([...befehle].sort()).toEqual(["deploy -c", "versions deploy", "versions upload"]);
  // die Gesundheitsprüfung ist ohne Token dokumentiert, das Token-Recht ist genau eines
  expect(doku).toMatch(/\/v1\/agent\/health`[^\n]*\*\*kein Token\*\*/);
  expect(doku).toMatch(/genau ein Recht:\*\* Workers, Bereich \*\*einzelner Worker `vivalink-agent`\*\*, Rolle \*\*Editor\*\*/);
});
