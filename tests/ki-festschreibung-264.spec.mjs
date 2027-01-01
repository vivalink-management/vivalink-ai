// 2.64: Blindtestrunden auf festgeschriebenem Stand (scripts/ki-festschreibung.mjs, Schritt „stand“ im Korrekturablauf).
// Prüft: ohne Festschreibung unverändert main; jede Abweichung (Modell, Verfahren, Ablauf, Stand kein Vorgänger, keine
// grünen Tests, KI-Worker-Version, abgelaufen, fremde Felder) beendet den Lauf – nie stiller Rückfall auf main;
// der Ablauf bekommt keine zusätzlichen Rechte, Testaufträge klonen genau den geprüften Stand.
import { test, expect } from "@playwright/test";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { festFormPruefen, festPruefen, standPruefen, kiVersionPruefen, festEntwurf, ablaufHash, ABLAUF_DATEI, FEST_DATEI } from "../scripts/ki-festschreibung.mjs";
import { standBestimmen } from "../scripts/ki-korrektur-ablauf.mjs";

const WF = readFileSync(new URL("../.github/workflows/ki-korrektur.yml", import.meta.url), "utf8");
const STAND = "a".repeat(40);
const HEAD = "b".repeat(40);
const basis = () => festEntwurf({ runde: "r264", stand: STAND, uebungen: ["fehler-18", "verbesserung-4"], modell: "@cf/openai/gpt-oss-120b", verfahren: "bloecke", kiVersion: "1.6.0", bis: "2027-02-01", ablaufText: "ABLAUF" }).fest;
const lokal = (o = {}) => festPruefen({ fest: basis(), uebung: "fehler-18", heute: "2027-01-10", ablaufText: "ABLAUF", modell: "@cf/openai/gpt-oss-120b", verfahren: "bloecke", ...o });

function api(antw) {
  const aufrufe = [];
  return {
    aufrufe,
    fetchFn: async (url, o = {}) => {
      aufrufe.push({ url: String(url), m: o.method || "GET" });
      const k = Object.keys(antw).find((p) => String(url).includes(p));
      const a = k ? antw[k] : { status: 404, j: {} };
      return { ok: a.status < 300, status: a.status, json: async () => a.j };
    },
  };
}
// ab 2.65: der Vergleich der GitHub-API liefert den gemeinsamen Vorgänger mit Datum (Altersgrenze des Standes)
const MB = { merge_base_commit: { sha: STAND, commit: { committer: { date: new Date(Date.now() - 3 * 864e5).toISOString() } } } };
const gruen = { workflow_runs: [{ name: "Tests", head_branch: "main", conclusion: "success", head_sha: STAND }] };

test("Formprüfung: alles Pflicht, unbekannte Felder und Kurzkennungen abgelehnt", () => {
  expect(festFormPruefen(basis()).ok).toBe(true);
  expect(festFormPruefen({ ...basis(), stand: "abc1234" }).ok).toBe(false);
  expect(festFormPruefen({ ...basis(), loesung: "x" }).grund).toMatch(/unbekannte Felder/);
  expect(festFormPruefen({ ...basis(), uebungen: ["../geheim"] }).ok).toBe(false);
  expect(festFormPruefen({ ...basis(), verfahren: "egal" }).ok).toBe(false);
  expect(festFormPruefen({ ...basis(), kiVersion: "" }).ok).toBe(false);
});

test("Lokale Prüfung: fremde Übung → wie bisher main; jede Abweichung beendet den Lauf", () => {
  expect(festPruefen({ fest: null, uebung: "fehler-18" })).toEqual({ fest: false });
  expect(lokal({ uebung: "fehler-3" })).toEqual({ fest: false });
  expect(lokal()).toEqual({ fest: true, ok: true, stand: STAND });
  expect(lokal({ modell: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" })).toMatchObject({ ok: false, grund: expect.stringMatching(/Modell/) });
  expect(lokal({ modell: "" })).toMatchObject({ ok: false });
  expect(lokal({ verfahren: "gezielt" })).toMatchObject({ ok: false, grund: expect.stringMatching(/Verfahren/) });
  expect(lokal({ ablaufText: "ABLAUF geändert" })).toMatchObject({ ok: false, grund: expect.stringMatching(/Ablauf/) });
  expect(lokal({ heute: "2027-02-02" })).toMatchObject({ ok: false, grund: expect.stringMatching(/abgelaufen/) });
  expect(festPruefen({ fest: { kaputt: true }, uebung: "fehler-18" })).toMatchObject({ fest: true, ok: false });
  expect(festPruefen({ fest: { ...basis(), extra: 1 }, uebung: "fehler-18" })).toMatchObject({ fest: true, ok: false });
});

test("Netzprüfung: nur Vorgänger von main mit grünem Testlauf; Version des KI-Workers gleich", async () => {
  const gut = api({ "/compare/": { status: 200, j: { status: "ahead", ...MB } }, "/actions/runs": { status: 200, j: gruen } });
  const A = (a) => async (m, p) => {
    const r = await a.fetchFn("https://api.github.com/repos/x/y" + p, { method: m });
    return { status: r.status, j: await r.json() };
  };
  expect(await standPruefen({ fest: basis(), head: HEAD, api: A(gut) })).toEqual({ ok: true });
  expect(gut.aufrufe.every((x) => x.m === "GET")).toBe(true); // nur lesen
  for (const [antw, re] of [
    [{ "/compare/": { status: 200, j: { status: "diverged" } } }, /kein Vorgänger/],
    [{ "/compare/": { status: 200, j: { status: "behind" } } }, /kein Vorgänger/],
    [{ "/compare/": { status: 404, j: {} } }, /Vergleich/],
    [{ "/compare/": { status: 200, j: { status: "ahead", ...MB } }, "/actions/runs": { status: 200, j: { workflow_runs: [{ ...gruen.workflow_runs[0], conclusion: "failure" }] } } }, /kein erfolgreicher Testlauf/],
    [{ "/compare/": { status: 200, j: { status: "ahead", ...MB } }, "/actions/runs": { status: 200, j: { workflow_runs: [{ ...gruen.workflow_runs[0], head_branch: "ki/korrektur-x" }] } } }, /kein erfolgreicher Testlauf/],
  ])
    expect((await standPruefen({ fest: basis(), head: HEAD, api: A(api(antw)) })).grund).toMatch(re);
  // Auftrag ohne actions:read prüft nur die Abstammung
  expect(await standPruefen({ fest: basis(), head: HEAD, api: A(api({ "/compare/": { status: 200, j: { status: "identical", ...MB } } })), testsPruefen: false })).toEqual({ ok: true });
  expect((await kiVersionPruefen({ fest: basis(), url: "https://ki/status", fetchFn: api({ status: { status: 200, j: { version: "1.6.0" } } }).fetchFn })).ok).toBe(true);
  expect((await kiVersionPruefen({ fest: basis(), url: "https://ki/status", fetchFn: api({ status: { status: 200, j: { version: "1.7.0" } } }).fetchFn })).grund).toMatch(/1\.7\.0/);
  expect((await kiVersionPruefen({ fest: basis(), url: "https://ki/status", fetchFn: async () => { throw new Error("netz"); } })).ok).toBe(false);
});

test("Schritt „stand“: ohne Datei = main; mit Datei geprüft; Abweichung vom ersten Auftrag = Ende", async () => {
  const root = mkdtempSync(join(tmpdir(), "fest-"));
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  mkdirSync(join(root, "scripts/ki-uebung"), { recursive: true });
  writeFileSync(join(root, ABLAUF_DATEI), "ABLAUF");
  const env = { GITHUB_SHA: HEAD, GITHUB_REPOSITORY: "x/y", GITHUB_TOKEN: "t", KK_UEBUNG: "fehler-18", KI_MODELL: "@cf/openai/gpt-oss-120b", KK_VERFAHREN: "bloecke", KI_STATUS_URL: "https://ki/v1/ki/status" };
  const netz = api({ "/compare/": { status: 200, j: { status: "ahead", ...MB } }, "/actions/runs": { status: 200, j: gruen }, "/v1/ki/status": { status: 200, j: { version: "1.6.0" } } });
  expect(await standBestimmen({ env, root, fetchFn: netz.fetchFn, heute: "2027-01-10" })).toEqual({ ok: true, fest: false, stand: HEAD });
  writeFileSync(join(root, FEST_DATEI), JSON.stringify(basis()));
  expect(await standBestimmen({ env, root, fetchFn: netz.fetchFn, heute: "2027-01-10" })).toMatchObject({ ok: true, fest: true, stand: STAND, runde: "r264" });
  expect(await standBestimmen({ env: { ...env, KK_STAND_ERWARTET: HEAD }, root, fetchFn: netz.fetchFn, heute: "2027-01-10" })).toMatchObject({ ok: false, grund: expect.stringMatching(/ersten Auftrag/) });
  expect(await standBestimmen({ env: { ...env, KK_UEBUNG: "keine" }, root, fetchFn: netz.fetchFn, heute: "2027-01-10" })).toMatchObject({ ok: true, fest: false, stand: HEAD });
  const alt = api({ "/compare/": { status: 200, j: { status: "ahead", ...MB } }, "/actions/runs": { status: 200, j: gruen }, "/v1/ki/status": { status: 200, j: { version: "1.7.0" } } });
  expect(await standBestimmen({ env, root, fetchFn: alt.fetchFn, heute: "2027-01-10" })).toMatchObject({ ok: false, grund: expect.stringMatching(/KI-Worker/) });
});

test("Ablauf: keine zusätzlichen Rechte, Prüfung vor jedem Codezugriff, Testaufträge klonen genau den geprüften Stand", () => {
  expect(WF.match(/ki-korrektur-ablauf\.mjs stand/g)).toHaveLength(3); // vorschlag1, vorschlag2, abgeben
  // Rechte der Aufträge unverändert (Ausschnitte wie bis 2.63)
  expect(WF).toMatch(/vorschlag1:[\s\S]*?permissions:\n\s+contents: read\n\s+actions: read[^\n]*\n\s+id-token: write[^\n]*\n\s+outputs:/);
  expect(WF).toMatch(/vorschlag2:[\s\S]*?permissions:\n\s+contents: read\n\s+id-token: write\n\s+outputs:/);
  expect(WF).toMatch(/test1:[\s\S]*?permissions: \{\}/);
  expect(WF).toMatch(/test2:[\s\S]*?permissions: \{\}/);
  // Stand-Schritt steht vor dem Einspielen der Übung (also bevor Übungsdateien des Standes gelesen werden)
  for (const job of ["vorschlag1", "vorschlag2"]) {
    const t = WF.slice(WF.indexOf("  " + job + ":"));
    expect(t.indexOf("ki-korrektur-ablauf.mjs stand")).toBeLessThan(t.indexOf("ki-korrektur-ablauf.mjs uebung"));
  }
  expect(WF).toContain("SHA: ${{ needs.vorschlag1.outputs.stand }}");
  expect(WF).toContain("SHA: ${{ needs.vorschlag2.outputs.stand }}");
  expect(WF).not.toMatch(/test[12]:[\s\S]*?SHA: \$\{\{ github\.sha \}\}\n[\s\S]*?Übungsfehler/);
  // OIDC-Bindung an main bleibt: nur Läufe von main
  expect(WF).toMatch(/vorschlag1:\n\s+if: >-\n\s+github\.ref == 'refs\/heads\/main'/);
});

test("Prüfsumme: genau der Inhalt der Ablaufdatei", () => {
  expect(ablaufHash("x")).toBe(ablaufHash("x"));
  expect(ablaufHash("x")).not.toBe(ablaufHash("x "));
  expect(ablaufHash(WF)).toMatch(/^[0-9a-f]{64}$/);
});
