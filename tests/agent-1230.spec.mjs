// Agent 1.23.0 / App 2.68 (Auftrag 2.68 §4): strategische Planung bei geschlossener App aus den genehmigten Feldern der
// Zusammenfassung (Handlungsschwerpunkte, Aufgaben je Kategorie). Keine Titel, keine neuen Felder, keine neuen Berechtigungen.
import { test, expect } from "@playwright/test";
import { handleAgent, runCron, sha256hex, AGENT_VERSION } from "../server/agent-core.mjs";
import { agentStore, readOnlyVault } from "../server/agent-store.mjs";
import { auftragStore, readOnlyPostfach } from "../server/agent-auftrag-store.mjs";
import { OPTIONEN, ebeneVon } from "../server/agent-auftrag.mjs";
import * as ZF from "../server/zusammenfassung.mjs";
import { d1Store } from "../server/d1-store.mjs";
import { sqliteD1 } from "./sqlite-d1.mjs";


test.describe.configure({ mode: "parallel" });
const VID = "c".repeat(32),
  TOK = "d".repeat(64);
const T0 = Date.UTC(2026, 11, 3, 5, 0, 0); // Donnerstag 03.12.2026 05:00 UTC
const H = 3600e3;
const ENV = { APP_URL: "https://app.test/", SYNC_URL: "https://sync.test", KI_URL: "https://ki.test", ALLOWED_ORIGIN: "https://vivalink-management.github.io" };

function fakeNet(z = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url, body: init.body || null });
    const pages = {
      "https://app.test/js/core.js": () => [200, 'const APP_VERSION = "2.42.0";'],
      "https://app.test/sw.js": () => [200, 'const VERSION = "2.42.0";'],
      "https://app.test/index.html": () => [200, '<script src="js/app.js?v=2.42.0"></script>'],
      "https://sync.test/v1/health": () => [200, '{"ok":true,"service":"vivalink-sync"}'],
      "https://ki.test/v1/ki/status": () => [200, JSON.stringify({ ok: true, ...(z.kiAgent ? { agentModus: true, version: "1.1.0" } : {}) })],
      "https://ki.test/v1/ki/agent": () => [200, JSON.stringify({ text: "OK", model: "test" })],
    };
    if (url.startsWith("https://web.push.apple.com/")) return new Response("", { status: z.pushStatus || 201 });
    const p = pages[url];
    const [status, body] = p ? p() : [404, ""];
    return new Response(body, { status });
  };
  f.calls = calls;
  return f;
}
async function setup(z = {}, env0 = { ...ENV, INTEGRATIONSTEST_AUS: "1" }) {
  const env = { AGENT_OWNER: await sha256hex("agent:" + VID), ...env0 };
  const syncDb = sqliteD1();
  const vs = d1Store(syncDb);
  await vs.put("v:" + VID, { th: await sha256hex(TOK), version: 1, blob: "{}" });
  const agentDb = sqliteD1();
  const net = fakeNet(z);
  const deps = { store: agentStore(agentDb), vaultStore: readOnlyVault(syncDb), auftraege: auftragStore(agentDb), postfach: readOnlyPostfach(syncDb), env, fetch: net, connectors: {} };
  const call = (what, body = {}, { now = T0 } = {}) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: "Bearer " + TOK, body: JSON.stringify({ vault: VID, ...body }), client: "1.2.3.4", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const offen = (what, body = {}, { now = T0 } = {}) => handleAgent({ method: "POST", path: "/v1/agent/" + what, auth: null, body: JSON.stringify(body), client: "5.6.7.8", now }, deps).then((r) => ({ status: r.status, j: JSON.parse(r.body) }));
  const alle = () => deps.auftraege.liste({ limit: 300 });
  const POST_TOKEN = "e".repeat(64);
  const k40 = (await sha256hex("vivalink-task:" + POST_TOKEN)).slice(0, 40);
  const sitzung = async (now) => {
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
    await vs.put("t:" + k40 + ":in", { version: 3, body: JSON.stringify({ format: "vivalink-task-result", version: 3, entries: [{ id: "r1", at: new Date(now).toISOString(), heartbeat: { kind: "agent", ok: true, summary: "nonce:" + nonce } }] }), updatedAt: now });
    const r = await offen("claude/sitzung", { nonce }, { now });
    expect(r.status).toBe(200);
    return r.j.sitzung;
  };
  // Claude-Rolle wie die geplante Aufgabe: abholen, annehmen, Ergebnis abgeben
  const claudeBearbeiten = async (now, ergebnisFn) => {
    const s = await sitzung(now);
    const L = await offen("claude/auftraege", { sitzung: s }, { now });
    const R = [];
    for (const x of L.j.auftraege) {
      const an = await offen("claude/annehmen", { sitzung: s, id: x.id, ver: x.ver }, { now: now + 1000 });
      expect(an.status).toBe(200);
      const g = await offen("claude/ergebnis", { sitzung: s, id: x.id, ver: an.j.ver, ergebnis: ergebnisFn(x) }, { now: now + 2000 });
      expect(g.status).toBe(200);
      R.push(x);
    }
    return R;
  };
  return { deps, call, offen, alle, net, k40, claudeBearbeiten };
}
const zfBasis = (over = {}) => ({ v: 2, epoche: 0, phase: "store", ziele: ["app_start", "nutzergewinnung"], schwerpunkte: [{ thema: "start", rang: 1, selbst: false }], aufgaben: [{ kategorie: "app", offen: 2, ueberfaellig: 0, naechsteFrist: "2026-12-10" }], fristen: [], zaehler: { aufgabenOffen: 2, aufgabenUeberfaellig: 0, entwuerfeOffen: 0, entscheidungenOffen: 0 }, kennzahlen: { registrierungenEcht: 0, aktiveNutzer: 0, meetupAnmeldungen: 0, stand: "2026-12-03", trend: "unbekannt" }, marketing: { ziel: "anmeldungen", entwuerfeGeplant14: 1, veroeffentlicht30: 1 }, massnahmen: { wirksam: 0, unwirksam: 0, offen: 0, ohneBewertung: 0 }, region: { name: "Musterstadt", bestaetigt: true }, aktualitaet: { kennzahlen: "2026-12-03", aufgaben: "2026-12-03" }, ...over });
async function zfSetzen(S, z, t) {
  await ZF.zfFreigeben(S.deps.store, "test", t - 2000, true);
  const r = await ZF.zfSpeichern(S.deps.store, { ...z, erstellt: t - 1000 }, t, true);
  expect(r.ok).toBe(true);
  return r;
}
const oberste = async (S, typ) => (await S.alle()).filter((a) => a.typ === typ && a.ausfuehrer === "agent" && !a.eltern);

const luecke = (over = {}) => zfBasis({ phase: "vor_start", schwerpunkte: [{ thema: "meetup", rang: 1, selbst: true }, { thema: "start", rang: 2, selbst: false }], aufgaben: [{ kategorie: "app", offen: 2, ueberfaellig: 0, naechsteFrist: "2026-12-10" }], ...over });

test("1.23.0: Version", () => {
  expect(AGENT_VERSION).toBe("1.23.0");
});

test("Planungslücke: wichtigster Schwerpunkt ohne offene Aufgabe in der passenden Kategorie – höchstens eine je Lauf, nur Kategorie und Rang", () => {
  const z = luecke();
  const B = ZF.zfBefunde(z, "2026-12-03").filter((b) => b.art === "planungsluecke");
  expect(B).toHaveLength(1);
  expect(B[0]).toMatchObject({ ebene: "strategisch", kategorie: "meetup", rang: 1, selbst: true });
  expect(B[0].t).toMatch(/Handlungsschwerpunkt „meetup“ \(Rang 1\).*keine offene Aufgabe/);
  // Aufgabe in der passenden Kategorie vorhanden → keine Lücke; dann zählt Rang 2 („start“ → app hat 2 offene) → auch keine
  const ok = ZF.zfBefunde(luecke({ aufgaben: [{ kategorie: "meetup", offen: 1, ueberfaellig: 0, naechsteFrist: null }, { kategorie: "app", offen: 2, ueberfaellig: 0, naechsteFrist: null }] }), "2026-12-03");
  expect(ok.map((b) => b.art)).not.toContain("planungsluecke");
  // Rang 3 und schlechter zählen nicht; ohne Aufgabenangaben keine Aussage (unbekannt ≠ keine Aufgabe)
  expect(ZF.zfBefunde(luecke({ schwerpunkte: [{ thema: "meetup", rang: 3, selbst: false }] }), "2026-12-03").map((b) => b.art)).not.toContain("planungsluecke");
  expect(ZF.zfBefunde(luecke({ aufgaben: [] }), "2026-12-03").map((b) => b.art)).not.toContain("planungsluecke");
  // Schwerpunkt „aufgaben“ hat keine eigene Kategorie → nie eine Lücke
  expect(ZF.zfBefunde(luecke({ schwerpunkte: [{ thema: "aufgaben", rang: 1, selbst: true }] }), "2026-12-03").map((b) => b.art)).not.toContain("planungsluecke");
  // nur Kennungen aus den festen Kategorien – kein freier Text aus der App
  expect(Object.keys(ZF.ZF_THEMA_AUFGABE).sort()).toEqual([...ZF.ZF_KAT.thema].sort());
  for (const K of Object.values(ZF.ZF_THEMA_AUFGABE)) for (const k of K) expect(ZF.ZF_KAT.aufgabe).toContain(k);
});

test("Geschlossene App: Agent erkennt die Lücke, entwickelt den Lösungsweg mit Optionen und legt die Ausarbeitung der App vor – ohne Claude, ohne Außenwirkung", async () => {
  const S = await setup();
  await zfSetzen(S, luecke(), T0);
  await runCron(S.deps, { now: T0 });
  const A = (await oberste(S, "zf_befund")).filter((a) => a.ausloeser.befund === "planungsluecke");
  expect(A).toHaveLength(1);
  expect(ebeneVon(A[0])).toBe("strategisch");
  expect(A[0].plan.map((x) => x.werkzeug)).toEqual(["loesung.entwickeln", "app.uebernehmen"]);
  expect(A[0].plan.map((x) => x.werkzeug)).not.toContain("claude.analyse");
  expect(A[0].plan[0]).toMatchObject({ status: "erledigt", nachweis: "Lösungsweg erstellt (Regeln)" });
  // Übergabe an die App in einem der folgenden Läufe (bestehende Grenze je Lauf), Kontext nur Kategorien
  let app = null,
    B = null;
  for (let i = 1; i <= 6 && !app; i++) {
    await runCron(S.deps, { now: T0 + i * 3600e3 });
    B = (await oberste(S, "zf_befund")).filter((a) => a.ausloeser.befund === "planungsluecke");
    app = (await S.alle()).find((x) => x.eltern === B[0].id && x.ausfuehrer === "app");
  }
  expect(B).toHaveLength(1);
  expect(app).toBeTruthy();
  expect(JSON.stringify(app)).toMatch(/planungsluecke/);
  expect(B[0].plan[1].kontext).toEqual({ befund: "planungsluecke", kategorie: "meetup", region: "Musterstadt", phase: "vor_start" });
  // Optionen ohne Kosten und ohne erfundene Fakten
  expect(OPTIONEN.planungsluecke).toHaveLength(3);
  for (const o of OPTIONEN.planungsluecke) expect(o.kosten).toBe("0 €");
  // weiterer Lauf: kein zweiter Auftrag für dieselbe Lücke
  await runCron(S.deps, { now: T0 + 8 * 3600e3 });
  expect((await oberste(S, "zf_befund")).filter((a) => a.ausloeser.befund === "planungsluecke")).toHaveLength(1);
});
