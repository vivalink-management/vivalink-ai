// 2.65 (§9): Festschreibung einer Blindtestrunde VOR der regulären Nutzung zuverlässig prüfen. Angriffsfälle in einem
// echten, eigenen git-Repository (kein Netz, keine Rechte): Seitenzweig-/Fremd-Commit, Kurzkennung, geänderter Ablauf
// nach dem Stand, falsche Prüfsumme, fehlende Übung, Modell nicht in der festen Liste, falsche KI-Worker-Version, zu
// alter Stand, zu lange oder abgelaufene Runde. Netzprüfung: Altersgrenze aus dem Vergleich, fehlendes Datum = ungültig.
// Nachweis je Auftrag (Runde, Übung, Stand, Modell, Verfahren, KI-Worker) für die eindeutige Zuordnung der Ergebnisse.
// Gegen die echte Datei des Repositorys läuft dieselbe Vorabprüfung (Pull Request mit voller Historie).
import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { festVorabPruefen, festEntwurf, festLaden, standPruefen, festNachweis, ablaufHash, ABLAUF_DATEI, MAX_ALTER_TAGE, MAX_RUNDE_TAGE } from "../scripts/ki-festschreibung.mjs";

const HEUTE = "2027-01-10";
function repo() {
  const d = mkdtempSync(join(tmpdir(), "fest265-"));
  const g = (a, env = {}) => execFileSync("git", a, { cwd: d, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  const schreiben = (p, t) => (mkdirSync(join(d, p, ".."), { recursive: true }), writeFileSync(join(d, p), t));
  const commit = (m, datum = "2027-01-05T10:00:00Z") => (g(["add", "-A"]), g(["commit", "-q", "-m", m], { GIT_COMMITTER_DATE: datum, GIT_AUTHOR_DATE: datum }), g(["rev-parse", "HEAD"]).trim());
  g(["init", "-q", "-b", "main"]);
  return { d, g, schreiben, commit };
}
const CORE = 'export const KI_VERSION = "1.6.0";\nexport const CODE_MODELLE = Object.freeze({\n  "@cf/openai/gpt-oss-120b": { n: 1 },\n  "@cf/qwen/qwen2.5-coder-32b-instruct": { n: 2 },\n});\n';
function aufbau({ datum } = {}) {
  const R = repo();
  R.schreiben(ABLAUF_DATEI, "ABLAUF v1\n");
  R.schreiben("server/ki-core.mjs", CORE);
  R.schreiben("scripts/ki-uebung/fehler-18.json", "{}");
  R.schreiben("scripts/ki-uebung/fehler-18.patch", "x");
  const stand = R.commit("stand", datum);
  R.schreiben("js/app.js", "// später\n");
  R.commit("später");
  return { ...R, stand };
}
const fest = (stand, o = {}) => festEntwurf({ runde: "r265", stand, uebungen: ["fehler-18"], modell: "@cf/openai/gpt-oss-120b", verfahren: "bloecke", kiVersion: "1.6.0", bis: "2027-01-31", ablaufText: "ABLAUF v1\n", ...o }).fest;
const pruefe = (R, f, heute = HEUTE) => festVorabPruefen({ fest: f, git: R.g, heute });

test("Gültige Festschreibung: Vorgänger, Prüfsumme an Stand und HEAD, Übung, Modell, Version, Alter → in Ordnung", () => {
  const R = aufbau();
  expect(pruefe(R, fest(R.stand))).toEqual({ ok: true, fehler: [] });
});

test("Angriffsfälle: Seitenzweig/fremder Commit, unbekannte Kennung, Kurzkennung → nie gültig", () => {
  const R = aufbau();
  R.g(["checkout", "-q", "-b", "fremd", R.stand]);
  R.schreiben("js/boese.js", "// beliebiger Code\n");
  const fremd = R.commit("fremd");
  R.g(["checkout", "-q", "main"]);
  expect(pruefe(R, fest(fremd)).fehler.join()).toMatch(/kein Vorgänger von HEAD/);
  expect(pruefe(R, fest("f".repeat(40))).fehler.join()).toMatch(/nicht vorhanden oder kein Vorgänger/);
  const kurz = { ...fest(R.stand), stand: R.stand.slice(0, 7) };
  expect(pruefe(R, kurz)).toMatchObject({ ok: false, fehler: [expect.stringMatching(/vollständige Commit-Kennung/)] });
});

test("Ablauf nach dem Stand geändert oder Prüfsumme falsch → ungültig (Rechte könnten sich geändert haben)", () => {
  const R = aufbau();
  R.schreiben(ABLAUF_DATEI, "ABLAUF v2 mit anderen Rechten\n");
  R.commit("ablauf geändert");
  expect(pruefe(R, fest(R.stand)).fehler.join()).toMatch(/an HEAD weicht vom Stand ab/);
  const R2 = aufbau();
  expect(pruefe(R2, fest(R2.stand, { ablaufText: "anders" })).fehler.join()).toMatch(/Prüfsumme passt nicht/);
});

test("Werkzeuge und Bedingungen passen nicht: fehlende Übung, fremdes Modell, andere KI-Worker-Version → ungültig", () => {
  const R = aufbau();
  expect(pruefe(R, fest(R.stand, { uebungen: ["fehler-18", "fehler-19"] })).fehler.join()).toMatch(/Übung fehler-19 fehlt/);
  expect(pruefe(R, fest(R.stand, { modell: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" })).fehler.join()).toMatch(/nicht in der Modellliste/);
  expect(pruefe(R, fest(R.stand, { kiVersion: "1.7.0" })).fehler.join()).toMatch(/1\.6\.0 ≠ festgeschrieben 1\.7\.0/);
});

test("Zeitgrenzen: zu alter Stand, zu lange und abgelaufene Runde → ungültig", () => {
  const alt = aufbau({ datum: "2026-10-01T10:00:00Z" });
  expect(pruefe(alt, fest(alt.stand)).fehler.join()).toMatch(new RegExp("Tage alt \\(höchstens " + MAX_ALTER_TAGE + "\\)"));
  const R = aufbau();
  expect(pruefe(R, fest(R.stand, { bis: "2027-06-01" })).fehler.join()).toMatch(new RegExp("höchstens " + MAX_RUNDE_TAGE));
  expect(pruefe(R, fest(R.stand), "2027-02-05").fehler.join()).toMatch(/bereits abgelaufen/);
});

test("Netzprüfung: Datum des Standes aus dem Vergleich; zu alt, fehlend oder fremder gemeinsamer Vorgänger → ungültig", async () => {
  const S = "a".repeat(40);
  const f = fest(S);
  const api = (j) => async (m, p) => (p.startsWith("/compare/") ? { status: 200, j } : { status: 200, j: { workflow_runs: [] } });
  const mb = (sha, date) => ({ merge_base_commit: { sha, commit: { committer: { date } } } });
  expect(await standPruefen({ fest: f, head: "b".repeat(40), api: api({ status: "ahead", ...mb(S, "2027-01-05T00:00:00Z") }), testsPruefen: false, heute: HEUTE })).toEqual({ ok: true });
  expect(await standPruefen({ fest: f, head: "b".repeat(40), api: api({ status: "ahead", ...mb(S, "2026-09-01T00:00:00Z") }), testsPruefen: false, heute: HEUTE })).toMatchObject({ ok: false, grund: expect.stringMatching(/Tage alt/) });
  expect(await standPruefen({ fest: f, head: "b".repeat(40), api: api({ status: "ahead" }), testsPruefen: false, heute: HEUTE })).toMatchObject({ ok: false, grund: expect.stringMatching(/nicht prüfbar/) });
  expect(await standPruefen({ fest: f, head: "b".repeat(40), api: api({ status: "ahead", ...mb("c".repeat(40), "2027-01-05T00:00:00Z") }), testsPruefen: false, heute: HEUTE })).toMatchObject({ ok: false, grund: expect.stringMatching(/nicht prüfbar/) });
});

test("Nachweis je Auftrag: Runde, Übung, Stand, main, Modell, Verfahren, KI-Worker – nur technische Angaben", () => {
  const f = fest("a".repeat(40));
  const n = festNachweis(f, { uebung: "fehler-18", head: "b".repeat(40) });
  expect(n).toEqual({ runde: "r265", uebung: "fehler-18", stand: "a".repeat(40), main: "b".repeat(40), modell: "@cf/openai/gpt-oss-120b", verfahren: "bloecke", kiVersion: "1.6.0", ablaufHash: ablaufHash("ABLAUF v1\n").slice(0, 12) });
});

test("Echtes Repository: vorhandene Festschreibung besteht die Vorabprüfung (sonst kein Zusammenführen)", () => {
  const f = festLaden();
  if (!f) return expect(f).toBeNull(); // ohne Festschreibung gibt es nichts festzuhalten (Ablauf wie bisher auf main)
  const r = festVorabPruefen({ fest: f, git: (a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }) });
  expect(r.fehler).toEqual([]);
});
