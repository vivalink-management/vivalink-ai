// Baustein B (ab 2.21): Fehlererkennung, Ursachenanalyse und Lösungsvorschläge.
// - Selbstdiagnose (scripts/selbstdiagnose.mjs) gegen nachgestellte Live-Systeme: veröffentlichte App abweichend,
//   Versionen uneinheitlich, Agent steht/Not-Aus/alter Stand, Gegenstellen gestört, Tests auf main fehlgeschlagen.
// - Jeder Befund hat Ursachen, Prüfung, Vorschlag, Risiko (Freigabe) und Rückweg; das Skript ändert nichts.
// - Störungsmeldungen der App an Claude enthalten die Analyse (nur technische Angaben).
// Nur künstliche Daten; keine Anfragen an echte Server.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { diagnose, markdown, appFiles, katalog, ciLatest, ciLageLaden } from "../scripts/selbstdiagnose.mjs";
import { open } from "./helpers.mjs";

const P = "https://pages.test/app/",
  SY = "https://sync.test",
  AG = "https://agent.test";
const T = { pages: P, sync: SY, agent: AG };
const local = (p) => readFileSync(new URL("../" + p, import.meta.url));
const AGENT_V = readFileSync(new URL("../server/agent-core.mjs", import.meta.url), "utf8").match(/AGENT_VERSION = "([^"]+)"/)[1];
/* nachgestellte Live-Systeme: standardmäßig identisch mit dem Programmstand und gesund */
function fake(over = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET" });
    const u = url.split("?")[0];
    if (over[u] !== undefined) {
      const o = over[u];
      if (o === "netz") throw new Error("fetch failed");
      return new Response(o.body, { status: o.status || 200 });
    }
    if (u.startsWith(P)) return new Response(local(u.slice(P.length) || "index.html"));
    if (u === SY + "/v1/health") return new Response('{"ok":true,"service":"vivalink-sync"}');
    if (u === AG + "/v1/agent/health") return new Response(JSON.stringify({ ok: true, service: "vivalink-agent", version: AGENT_V, letzterLaufMin: 4, notaus: false, stoerungen: [] }));
    return new Response("nicht gefunden", { status: 404 });
  };
  return { f, calls };
}
const run = (over, extra = {}) => {
  const x = fake(over);
  return diagnose({ fetch: x.f, targets: T, now: Date.UTC(2026, 11, 3, 6), ...extra }).then((r) => ({ ...r, calls: x.calls }));
};
test.beforeEach(({}, info) => test.skip(info.project.name !== "chromium-desktop" && !/App/.test(info.title), "Server-Skript: einmal je Lauf"));

test("Alles in Ordnung: keine Störung, nur lesende Abfragen", async () => {
  const r = await run({});
  expect(r.ok).toBe(true);
  expect(r.befunde).toEqual([]);
  expect(r.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(r.calls.every((c) => c.method === "GET")).toBe(true);
  expect(r.calls.length).toBe(appFiles().length + 3);
});

test("Veröffentlichte App weicht ab: Befund mit Ursache, Vorschlag, Risiko und Rückweg; kurz nach Änderung nur Hinweis", async () => {
  const r = await run({ [P + "js/chat.js"]: { body: "// alter Stand" } });
  const b = r.befunde.find((x) => x.key === "live:pages_drift");
  expect(r.ok).toBe(false);
  expect(b.sev).toBe(2);
  expect(b.detail).toContain("js/chat.js");
  expect(b.analyse).toMatchObject({ katalog: "pages", risiko: "mittel", freigabe: true });
  expect(b.analyse.rueckweg).toContain("git revert");
  const frisch = await run({ [P + "js/chat.js"]: { body: "// alter Stand" } }, { mainAgeMin: 5 });
  expect(frisch.ok).toBe(true);
  expect(frisch.befunde[0]).toMatchObject({ key: "live:pages_drift", sev: 1 });
  expect(frisch.befunde[0].titel).toContain("Bereitstellung läuft");
});

test("Versionen uneinheitlich und App nicht erreichbar", async () => {
  const sw = local("sw.js").toString().replace(/VERSION = "[\d.]+"/, 'VERSION = "0.0.1"');
  const r = await run({ [P + "sw.js"]: { body: sw } });
  expect(r.befunde.map((b) => b.key)).toEqual(expect.arrayContaining(["live:version_mismatch", "live:pages_drift"]));
  const d = await run({ [P + "index.html"]: { status: 503, body: "" } });
  expect(d.befunde.find((b) => b.key === "live:pages_down")).toMatchObject({ sev: 3 });
});

test("Hintergrund-Agent: steht, Not-Aus (nur Hinweis), alter Stand, gemeldete Störungen; Gegenstellen nicht erreichbar", async () => {
  const h = (o) => ({ [AG + "/v1/agent/health"]: { body: JSON.stringify({ ok: true, service: "vivalink-agent", version: AGENT_V, letzterLaufMin: 3, notaus: false, stoerungen: [], ...o }) } });
  const steht = await run(h({ ok: false, letzterLaufMin: 190 }));
  expect(steht.befunde.find((b) => b.key === "live:agent_stale")).toMatchObject({ sev: 3, analyse: { katalog: "agent", risiko: "hoch", freigabe: true } });
  expect(steht.befunde[0].analyse.rueckweg).toContain("wrangler rollback");
  const aus = await run(h({ ok: false, notaus: true }));
  expect(aus.ok).toBe(true);
  expect(aus.befunde.map((b) => b.key)).toEqual(["hinweis:notaus"]);
  const alt = await run(h({ version: "0.9.0" }));
  expect(alt.befunde.find((b) => b.key === "live:worker_drift").detail).toContain("0.9.0");
  const ki = await run(h({ stoerungen: ["ki_down"] }));
  expect(ki.befunde.find((b) => b.key === "live:ki_down").analyse.katalog).toBe("gegenstelle");
  const weg = await run({ [AG + "/v1/agent/health"]: "netz", [SY + "/v1/health"]: { status: 500, body: "" } });
  expect(weg.befunde.map((b) => b.key)).toEqual(expect.arrayContaining(["live:agent_down", "live:sync_down"]));
  expect(weg.sev).toBe(3);
});

test("Tests auf main fehlgeschlagen: Hinweis auf uhrzeitabhängige Tests bei Lauf zwischen 0 und 4 Uhr UTC", async () => {
  const ci = async () => ({ conclusion: "failure", at: "2026-12-03T00:00:12Z", url: "https://github.test/run/1", failed: ["test › Tests"] });
  const r = await run({}, { ci });
  const b = r.befunde.find((x) => x.key === "live:ci_failed");
  expect(b.detail).toContain("uhrzeitabhängige Tests");
  expect(b.analyse.vorschlag).toContain("Tests nie abschwächen");
  const tag = await run({}, { ci: async () => ({ conclusion: "failure", at: "2026-12-03T12:00:00Z", failed: [] }) });
  expect(tag.befunde[0].detail).not.toContain("uhrzeitabhängig");
  expect((await run({}, { ci: async () => ({ conclusion: "success" }) })).ok).toBe(true);
});

test("Abgebrochener Testlauf: Zeitgrenze ist eine Störung, planmäßig ersetzter Lauf nur ein Hinweis (GitHub nur lesend)", async () => {
  const GH = "https://api.github.com/repos/o/r";
  const lauf = (id, status, conclusion, min) => ({ id, status, conclusion, created_at: new Date(Date.UTC(2026, 11, 4, 11, min)).toISOString(), run_started_at: new Date(Date.UTC(2026, 11, 4, 11, min)).toISOString(), html_url: "https://github.test/run/" + id, jobs_url: GH + "/actions/runs/" + id + "/jobs" });
  const gh = (runs, annot = {}) => {
    const calls = [];
    const f = async (url, init = {}) => {
      calls.push({ url, method: init.method || "GET" });
      if (url.includes("/workflows/tests.yml/runs")) return new Response(JSON.stringify({ workflow_runs: runs }));
      const m = url.match(/runs\/(\d+)\/jobs$/);
      if (m) return new Response(JSON.stringify({ jobs: [{ name: "test", check_run_url: GH + "/check-runs/" + m[1], steps: [{ name: "Tests", conclusion: null }] }] }));
      const a = url.match(/check-runs\/(\d+)\/annotations$/);
      if (a) return new Response(JSON.stringify(annot[a[1]] ? [{ annotation_level: "failure", message: annot[a[1]] }] : []));
      return new Response("{}", { status: 404 });
    };
    f.calls = calls;
    return f;
  };
  // 04.12.2026 nachgestellt: Lauf nach 62 Min. abgebrochen (Zeitgrenze), neuerer Lauf noch nicht fertig
  let f = gh([lauf(2, "in_progress", null, 46), lauf(1, "completed", "cancelled", 35)], { 1: "The job has exceeded the maximum execution time of 1h2m0s" });
  let ci = await ciLatest({ fetchFn: f, repo: "o/r" });
  expect(ci).toMatchObject({ conclusion: "cancelled", grund: "zeitgrenze", neuer: { status: "in_progress" } });
  expect(f.calls.every((c) => c.method === "GET")).toBe(true);
  let r = await run({}, { ci: async () => ci });
  let b = r.befunde.find((x) => x.key === "live:ci_timeout");
  expect(b).toMatchObject({ sev: 2, titel: "Tests auf main: Zeitgrenze überschritten" });
  expect(b.detail).toContain("noch nicht fertig");
  expect(b.analyse.katalog).toBe("tests-zeitgrenze");
  expect(b.analyse.vorschlag).toContain("nie überspringen");
  expect(r.ok).toBe(false);
  // planmäßig durch neueren Lauf ersetzt (keine Zeitgrenze): nur Hinweis, keine Störung
  f = gh([lauf(3, "completed", "success", 50), lauf(2, "completed", "cancelled", 40)]);
  // der neueste abgeschlossene Lauf ist erfolgreich → nichts zu melden
  expect((await run({}, { ci: () => ciLatest({ fetchFn: f, repo: "o/r" }) })).ok).toBe(true);
  f = gh([lauf(3, "queued", null, 50), lauf(2, "completed", "cancelled", 40)]);
  ci = await ciLatest({ fetchFn: f, repo: "o/r" });
  expect(ci.grund).toBe("abgeloest");
  r = await run({}, { ci: async () => ci });
  expect(r.ok).toBe(true);
  b = r.befunde.find((x) => x.key === "hinweis:ci_abgeloest");
  expect(b).toMatchObject({ sev: 1 });
  expect(b.analyse).toMatchObject({ katalog: "tests-abgeloest", risiko: "niedrig", freigabe: false });
  // abgebrochen ohne neueren Lauf und ohne Zeitgrenze (z. B. von Hand): weiterhin als Störung gemeldet
  ci = await ciLatest({ fetchFn: gh([lauf(2, "completed", "cancelled", 40)]), repo: "o/r" });
  expect(ci.grund).toBe("abgebrochen");
  expect((await run({}, { ci: async () => ci })).befunde.find((x) => x.key === "live:ci_failed")).toBeTruthy();
  // ohne Repository (lokal): keine Abfrage
  expect(await ciLatest({ fetchFn: gh([]), repo: "" })).toBeNull();
});

test("ab 2.59: 7-Tage-Verlauf aller Abläufe – wiederkehrender Fehler als Hinweis mit Katalog und Korrektur-Kandidat, auch wenn der letzte Lauf grün ist", async () => {
  const t = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const runs = [
    { id: 3, name: "Tests", run_number: 3, event: "push", status: "completed", conclusion: "success", created_at: t(1), head_sha: "b" },
    { id: 2, name: "Tests", run_number: 2, event: "push", status: "completed", conclusion: "failure", created_at: t(5), head_sha: "b" },
    { id: 1, name: "Tests", run_number: 1, event: "push", status: "completed", conclusion: "failure", created_at: t(50), head_sha: "a" },
  ];
  const ann = [{ path: "tests/x.spec.mjs", start_line: 7, annotation_level: "failure", title: "[webkit-iphone] › x", message: "Error: Zeitüberschreitung 30000 ms" }];
  const urls = [];
  const fetchFn = async (u, o) => {
    urls.push([u, o.headers.authorization || ""]);
    const body = /actions\/runs\?/.test(u) ? { workflow_runs: runs } : /\/jobs/.test(u) ? { jobs: [{ id: 9, conclusion: "failure", steps: [{ name: "Tests", conclusion: "failure" }] }] } : ann;
    return { ok: true, json: async () => body };
  };
  const lage = await ciLageLaden({ fetchFn, repo: "o/r", tok: "nur-lesen" });
  expect(urls.every(([u, a]) => u.startsWith("https://api.github.com/repos/o/r/") && a === "Bearer nur-lesen")).toBe(true);
  const r = await run({}, { ciLage: async () => lage });
  const b = r.befunde.find((x) => x.key === "hinweis:ci_verlauf:tests/x.spec.mjs:7");
  expect(b).toMatchObject({ sev: 1 });
  expect(b.analyse.katalog).toBe("tests-verlauf");
  // ab 2.60 (Auftrag 2.60 §3, „keine Versuche bei nicht reproduzierbaren Fehlern“): seitdem grün → beobachten, KEIN
  // Korrektur-Kandidat; der Grund steht im Hinweis. Den Fall „offen und reproduzierbar → Kandidat“ prüft ci-kette-260.
  expect(b.detail).toContain("kein KI-Auftrag: seitdem grün – nicht reproduzierbar, beobachten");
  expect(b.detail).not.toContain("Korrektur-Kandidat");
  expect(r.ok).toBe(true); // Hinweis, keine Störung: die Störung meldet der Ablauf selbst
  expect(r.ciVerlauf[0]).toMatchObject({ anzahl: 2, status: "beobachten", kandidat: null, vorpruefung: expect.stringMatching(/nicht reproduzierbar/) });
  // offen und auf späteren Ständen weiter rot (kein Gegenbeweis) → Kandidat mit Beobachtung, ohne Lösung
  const offen = await ciLageLaden({ fetchFn, repo: "o/r" });
  offen.fehler[0] = { ...offen.fehler[0], status: "offen", unzuverlaessig: false };
  const r3 = await run({}, { ciLage: async () => offen });
  expect(r3.ciVerlauf[0].kandidat).toMatchObject({ fehlerkennung: "ci:tests/x.spec.mjs:7" });
  expect(r3.ciVerlauf[0].kandidat.beschreibung).toContain("Zeitüberschreitung");
  expect(r3.befunde.find((x) => x.key === "hinweis:ci_verlauf:tests/x.spec.mjs:7").detail).toContain("Korrektur-Kandidat; nicht automatisch übergeben");
  // letzter Testlauf rot und derselbe Fehler offen: eine Störung mit Verlauf, kein zusätzlicher Hinweis (zusammengeführt)
  const rot = await ciLageLaden({ fetchFn, repo: "o/r" });
  rot.fehler[0].status = "offen";
  const r2 = await run({}, { ciLage: async () => rot, ci: async () => ({ conclusion: "failure", at: t(1), url: "u", failed: ["test › Tests"] }) });
  expect(r2.befunde.filter((x) => x.key.startsWith("hinweis:ci_verlauf"))).toEqual([]);
  expect(r2.befunde.find((x) => x.key === "live:ci_failed").detail).toContain("Verlauf: 2× in 7 Tagen (tests/x.spec.mjs:7)");
  expect(r2.ciVerlauf[0].zusammengefuehrt).toBe("live:ci_failed");
  expect(await ciLageLaden({ fetchFn, repo: "" })).toBeNull();
});

test("Bericht verständlich und ehrlich; Skript ohne schreibende Zugriffe", async () => {
  const r = await run({ [P + "js/chat.js"]: { body: "x" } });
  const md = markdown(r);
  for (const t of ["Mögliche Ursachen", "Prüfung", "Vorschlag", "Risiko", "Rückweg", "Nur lesend"]) expect(md).toContain(t);
  const src = readFileSync(new URL("../scripts/selbstdiagnose.mjs", import.meta.url), "utf8");
  expect(src).not.toMatch(/method:\s*"(POST|PUT|PATCH|DELETE)"/);
  const wf = readFileSync(new URL("../.github/workflows/selbstdiagnose.yml", import.meta.url), "utf8");
  expect(wf).toMatch(/permissions:\s*\n\s*contents: read\s*\n\s*actions: read/);
  expect(wf).not.toMatch(/write|secrets\./);
  // jeder Katalogeintrag ist vollständig
  for (const u of katalog().URSACHEN) for (const k of ["titel", "ursachen", "pruefung", "vorschlag", "risiko", "rueckweg"]) expect(u[k], u.id + "." + k).toBeTruthy();
});

test("Jede Störung, die der Gesundheitscheck des Agenten melden kann, hat einen Katalogeintrag (nicht „Noch nicht im Katalog“)", async () => {
  const { URSACHEN } = katalog();
  const src = ["agent-core", "agent-email", "agent-web", "agent-daten"].map((f) => readFileSync(new URL("../server/" + f + ".mjs", import.meta.url), "utf8")).join("\n");
  const codes = new Set();
  for (const m of src.matchAll(/"gesundheit:([a-z_]+)(:?)"/g)) codes.add(m[1] + (m[2] ? "webseite" : ""));
  const hc = src.match(/HEALTH_CODES = \{([\s\S]*?)\n\};/);
  for (const m of hc[1].matchAll(/^  ([a-z_]+):/gm)) codes.add(m[1]);
  for (const x of ["web_down", "web_links", "email_zugang", "agent_job", "appstore_fehlt", "stripe_zugang", "stripe_abruf", "webstatistik_zugang", "webstatistik_abruf"]) expect([...codes].some((c) => c.startsWith(x)), x).toBe(true);
  for (const c of codes) {
    const key = "live:" + c.replace(/[^a-z0-9_]/gi, "").slice(0, 40);
    if (c === "letzter") continue; // „gesundheit:letzter“ ist der gespeicherte Stand, kein Störungscode
    expect(URSACHEN.some((u) => u.match.test(key)), key).toBe(true);
  }
});

test("App: Störungsmeldung an Claude enthält Ursachenanalyse, Fundstelle und Risikostufe; Anzeige als Text", async ({ page }) => {
  await open(page);
  const r = await page.evaluate(async () => {
    const now = Date.now();
    LOG.push({ at: now - 1000, level: "error", code: "js.error", msg: "x is undefined @ views.js:42:7", n: 3 });
    LOG.push({ at: now - 1000, level: "error", code: "storage.save", msg: "QuotaExceeded <b>x</b>", n: 2 });
    const st = await incState();
    for (const f of incidentScan(now)) st.items[f.key] = { key: f.key, first: now - 3600e3, last: now, seen: 3, sentAt: now - 60e3, ackAt: 0, ack: null, id: "a1", title: f.title, detail: f.detail };
    const A = await incidentAlarms(now);
    return { A, html: incidentHtml(st) };
  });
  const js = r.A.find((a) => a.titel.includes("js.error"));
  expect(js.analyse).toMatchObject({ katalog: "programm", risiko: "mittel", freigabe: true, hinweis: "Fundstelle: views.js, Zeile 42" });
  const sp = r.A.find((a) => a.titel.includes("storage.save"));
  expect(sp.analyse).toMatchObject({ katalog: "speicher", risiko: "niedrig", freigabe: false });
  expect(r.html).toContain("Vermutete Ursache");
  expect(r.html).toContain("&lt;b&gt;");
  expect(JSON.stringify(r.A)).not.toMatch(/token|vault|mk/i);
});
