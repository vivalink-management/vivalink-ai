// 2.48: Geschützter Korrekturablauf (.github/workflows/ki-korrektur.yml + scripts/ki-korrektur-ablauf.mjs).
// Prüft geringste Rechte, Schalter, Trennung „Code ausführen“ (nur lesen) ↔ „schreiben“ (kein fremder Code), dass nie auf
// main geschrieben, nichts zusammengeführt oder genehmigt wird – mit nachgebildeter GitHub-API, ohne Netz.
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { tageslimit, stoerungHolen, abgeben, zusammenfassung, ZWEIG_RE } from "../scripts/ki-korrektur-ablauf.mjs";
import { umgebungOhneZugang, OHNE_ZUGANG } from "../scripts/ki-korrektur.mjs";
import { githubOidc } from "../scripts/ki-reparatur.mjs";

const wf = readFileSync(new URL("../.github/workflows/ki-korrektur.yml", import.meta.url), "utf8");
const ENV = { GITHUB_REPOSITORY: "vivalink-management/vivalink-ai", GITHUB_TOKEN: "x", GITHUB_RUN_ID: "77", GITHUB_SERVER_URL: "https://github.com", AGENT_URL: "https://vivalink-agent.beispiel-1.workers.dev" };

function api(antworten = {}) {
  const aufrufe = [];
  return {
    aufrufe,
    fetchFn: async (url, o = {}) => {
      const m = o.method || "GET";
      aufrufe.push({ m, url: String(url), body: o.body ? JSON.parse(o.body) : null, auth: o.headers && o.headers.authorization });
      const k = Object.keys(antworten).find((p) => (m + " " + url).includes(p));
      const a = k ? antworten[k] : { status: 200, j: {} };
      return { ok: a.status < 300, status: a.status, json: async () => a.j };
    },
  };
}

test("Ablauf: oben keine Rechte; Probe nur lesen; Code-Auftrag nur lesen + Nachweis; Schreib-Auftrag führt keinen vorgeschlagenen Code aus", () => {
  expect(wf).toMatch(/^permissions: \{\}$/m);
  const job = (n) => wf.slice(wf.indexOf("\n  " + n + ":\n"), wf.indexOf("\n  " + ({ probe: "korrektur", korrektur: "abgeben", abgeben: "§§" }[n]) + ":\n") > 0 ? wf.indexOf("\n  " + ({ probe: "korrektur", korrektur: "abgeben" }[n]) + ":\n", wf.indexOf("\n  " + n + ":\n") + 3) : undefined);
  const probe = job("probe"),
    korr = job("korrektur"),
    ab = job("abgeben");
  expect(probe).toMatch(/permissions:\n\s+contents: read\n/);
  expect(probe).not.toMatch(/id-token|write/);
  expect(probe).toMatch(/persist-credentials: false/);
  // Auftrag 1: führt vorgeschlagenen Code aus → kein Schreibrecht, keine gespeicherte Git-Anmeldung
  expect(korr).toMatch(/contents: read/);
  expect(korr).not.toMatch(/contents: write|pull-requests: write|actions: write/);
  expect(korr).toMatch(/persist-credentials: false/);
  expect(korr).toMatch(/vars\.KI_KORREKTUR == '1'/);
  expect(korr).toMatch(/github\.ref == 'refs\/heads\/main'/);
  expect(korr).toMatch(/schedule' && vars\.KI_KORREKTUR_AUTO == '1'/);
  // Auftrag 2: schreibt, ruft aber nur das Abgabe-Skript auf (kein npm ci, keine Tests, kein Playwright)
  expect(ab).toMatch(/contents: write/);
  expect(ab).not.toMatch(/npm ci|playwright|ki-reparatur|npm test|npx /);
  expect(ab).toMatch(/run: node scripts\/ki-korrektur-ablauf\.mjs abgeben\s*$/);
  // keine Geheimnisse, kein Environment-Zugang, keine Ausdrücke aus Eingaben direkt in Befehlen (Skriptinjektion)
  expect(wf).not.toMatch(/secrets\./);
  expect(wf).not.toMatch(/environment:/);
  // Befehlszeilen (run: … und eingerückte Fortsetzungen von „run: |“) – Eingaben dürfen nur über env hinein
  const befehle = [];
  let block = -1;
  for (const l of wf.split("\n")) {
    const ein = l.length - l.trimStart().length;
    if (block >= 0 && (ein > block || !l.trim())) befehle.push(l);
    else block = -1;
    const m = l.match(/^(\s*)(- )?run:(.*)$/);
    if (m) {
      befehle.push(l);
      if (/\|\s*$/.test(m[3])) block = m[1].length + (m[2] ? 2 : 0);
    }
  }
  expect(befehle.length).toBeGreaterThan(8);
  for (const z of befehle) expect(z).not.toMatch(/\$\{\{\s*(inputs|github\.event|needs|steps)/);
  // nie zusammenführen, genehmigen, auf main schieben, Regeln ändern
  expect(wf + readFileSync(new URL("../scripts/ki-korrektur-ablauf.mjs", import.meta.url), "utf8")).not.toMatch(/\/merge\b|\/reviews|APPROVE|push origin main|:refs\/heads\/main|branches\/main\/protection|\/rulesets/);
  expect(wf).toMatch(/cancel-in-progress: false/);
  expect(wf).toMatch(/timeout-minutes: 40/);
});

test("Wartung: alle Abläufe nutzen aktuelle Bausteine (Node 24) – checkout@v5, setup-node@v5, upload-artifact@v6", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  for (const f of readdirSync(dir)) {
    const t = readFileSync(new URL(f, dir), "utf8");
    expect({ f, alt: t.match(/actions\/(checkout|setup-node|upload-artifact|download-artifact)@v[1-4]\b/g) }).toEqual({ f, alt: null });
  }
});

test("Tagesgrenze: höchstens 3 Läufe je Tag (der laufende zählt mit)", async () => {
  const jetzt = Date.parse("2026-12-16T12:00:00Z");
  const lauf = (t) => ({ event: "workflow_dispatch", run_started_at: t });
  let a = api({ "GET https://api.github.com/repos/vivalink-management/vivalink-ai/actions/workflows/ki-korrektur.yml/runs": { status: 200, j: { workflow_runs: [lauf("2026-12-16T01:00:00Z"), lauf("2026-12-16T11:00:00Z"), lauf("2026-12-16T11:59:00Z")] } } });
  expect(await tageslimit({ env: ENV, fetchFn: a.fetchFn, jetzt })).toEqual({ ok: true, n: 3 });
  a = api({ "ki-korrektur.yml/runs": { status: 200, j: { workflow_runs: [1, 2, 3, 4].map(() => lauf("2026-12-16T05:00:00Z")) } } });
  expect((await tageslimit({ env: ENV, fetchFn: a.fetchFn, jetzt })).ok).toBe(false);
  a = api({ "ki-korrektur.yml/runs": { status: 403, j: {} } });
  expect((await tageslimit({ env: ENV, fetchFn: a.fetchFn, jetzt })).ok).toBe(false); // im Zweifel nicht laufen
});

test("Störung: Eingabe wird bereinigt; vom Agenten nur mit frischem Nachweis; keine Störung → nichts zu tun", async () => {
  const e = await stoerungHolen({ env: { ...ENV, KK_QUELLE: "eingabe", KK_FEHLERKENNUNG: "sync_konflikt; rm -rf /", KK_BESCHREIBUNG: "x" } });
  expect(e.stoerung.id).toMatch(/^[a-z0-9-]+$/);
  let a = api({ "/v1/agent/technik/auftrag": { status: 200, j: { id: "t1", stoerung: { id: "s-1", fehlerkennung: "sync_konflikt" } } } });
  const r = await stoerungHolen({ env: { ...ENV, KK_QUELLE: "agent" }, fetchFn: a.fetchFn, oidc: async () => "nachweis-1" });
  expect(r).toMatchObject({ ok: true, auftrag: "t1", stoerung: { id: "s-1" } });
  expect(a.aufrufe[0].auth).toBe("Bearer nachweis-1");
  a = api({ "/v1/agent/technik/auftrag": { status: 200, j: { keine: true } } });
  expect((await stoerungHolen({ env: { ...ENV, KK_QUELLE: "agent" }, fetchFn: a.fetchFn, oidc: async () => "n" })).keine).toBe(true);
  expect((await stoerungHolen({ env: { ...ENV, KK_QUELLE: "agent" }, fetchFn: a.fetchFn, oidc: async () => null })).ok).toBe(false);
  expect((await stoerungHolen({ env: { ...ENV, KK_QUELLE: "agent", AGENT_URL: "https://boese.example" }, fetchFn: a.fetchFn, oidc: async () => "n" })).ok).toBe(false);
});

test("OIDC-Abruf im Ablauf: Empfänger wird mitgegeben; ohne id-token-Recht kein Nachweis", async () => {
  const a = api({ "token?x=1&audience=vivalink-ki": { status: 200, j: { value: "jwt" } } });
  expect(await githubOidc("vivalink-ki", { env: { ACTIONS_ID_TOKEN_REQUEST_URL: "https://token?x=1", ACTIONS_ID_TOKEN_REQUEST_TOKEN: "t" }, fetchFn: a.fetchFn })()).toBe("jwt");
  expect(await githubOidc("vivalink-ki", { env: {}, fetchFn: a.fetchFn })()).toBe(null);
});

test("Abgeben: Patch auf neuem Zweig ki/korrektur-*, Entwurfs-PR gegen main, Tests per workflow_dispatch, Meldung – nie main", async () => {
  // echtes Git in einem leeren Übungs-Repository (kein Netz): „origin“ ist ein lokales Bare-Repository
  const d = mkdtempSync(join(tmpdir(), "ki-ablauf-"));
  const g = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "init.defaultBranch=main", ...a], { cwd, encoding: "utf8" });
  g(d, "init", "-q", "--bare", "origin.git");
  g(d, "init", "-q", "w");
  const w = join(d, "w");
  writeFileSync(join(w, "a.js"), "let a = 1;\n");
  g(w, "add", "-A");
  g(w, "commit", "-q", "-m", "basis");
  g(w, "remote", "add", "origin", join(d, "origin.git"));
  g(w, "push", "-q", "origin", "main");
  g(w, "checkout", "-q", "-b", "tmp");
  writeFileSync(join(w, "a.js"), "let a = 2;\n");
  g(w, "commit", "-q", "-am", "KI-Korrektur s-1");
  const patch = g(w, "format-patch", "-1", "--stdout", "HEAD");
  g(w, "checkout", "-q", "main");
  g(w, "branch", "-q", "-D", "tmp");
  const git = (args) => {
    try {
      return { ok: true, out: g(w, ...args) };
    } catch (e) {
      return { ok: false, out: String(e.stderr || e) };
    }
  };
  const a = api({ "POST https://api.github.com/repos/vivalink-management/vivalink-ai/pulls": { status: 201, j: { number: 99, html_url: "https://github.com/x/pull/99" } }, "/actions/workflows/tests.yml/dispatches": { status: 204, j: null }, "/technik/ergebnis": { status: 200, j: { ok: true } } });
  const bericht = { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-s-1", ursache: "Zahl falsch", prText: "## Vorschlag", patch, stoerung: { id: "s-1", fehlerkennung: "x" }, kiAufrufe: 2, neurons: 900, versuche: [{ nr: 1, ok: true }] };
  const A = await abgeben({ bericht, env: ENV, fetchFn: a.fetchFn, git, oidc: async () => "n", auftrag: "t1" });
  expect(A.schritte.every((s) => s[1])).toBe(true);
  expect(A.pr).toEqual({ nummer: 99, url: "https://github.com/x/pull/99" });
  // Zweig liegt im „origin“, main unverändert
  expect(g(d + "/origin.git", "show", "ki/korrektur-s-1:a.js")).toBe("let a = 2;\n");
  expect(g(d + "/origin.git", "show", "main:a.js")).toBe("let a = 1;\n");
  const pr = a.aufrufe.find((x) => x.url.endsWith("/pulls"));
  expect(pr.body).toMatchObject({ head: "ki/korrektur-s-1", base: "main", draft: true });
  expect(a.aufrufe.find((x) => x.url.includes("dispatches")).body).toEqual({ ref: "ki/korrektur-s-1" });
  const m = a.aufrufe.find((x) => x.url.includes("technik/ergebnis"));
  expect(m.body).toMatchObject({ id: "t1", ergebnis: "korrektur_bereit", pr: "https://github.com/x/pull/99", kiAufrufe: 2, neurons: 900 });
  expect(JSON.stringify(m.body)).not.toContain("let a"); // keine Codeausschnitte an den Agenten
  expect(a.aufrufe.some((x) => /merge|reviews/.test(x.url))).toBe(false);
  expect(zusammenfassung(bericht, A)).toContain("nur Entwurf");
  rmSync(d, { recursive: true, force: true });
});

test("Abgeben: falscher Zweigname oder fehlender Patch → nichts übertragen; PR-Recht fehlt → Vergleichslink; Fehlschlag wird nur gemeldet", async () => {
  for (const z of ["main", "ki/korrektur-../main", "feature/x", "ki/korrektur-A"]) {
    const a = api();
    const pushes = [];
    const A = await abgeben({ bericht: { ergebnis: "korrektur_bereit", zweig: z, patch: "From x", stoerung: { id: "s" } }, env: { ...ENV, AGENT_URL: "" }, fetchFn: a.fetchFn, git: (x) => (pushes.push(x), { ok: true }) });
    expect(pushes).toEqual([]);
    expect(A.zweig).toBe(null);
    expect(ZWEIG_RE.test(z)).toBe(false);
  }
  let a = api();
  let A = await abgeben({ bericht: { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-s-2", stoerung: { id: "s" } }, env: { ...ENV, AGENT_URL: "" }, fetchFn: a.fetchFn, git: () => ({ ok: true }) });
  expect(A.schritte).toEqual([["Patch vorhanden", false]]);
  a = api({ "/pulls": { status: 403, j: { message: "GitHub Actions is not permitted to create or approve pull requests." } }, dispatches: { status: 204, j: null } });
  A = await abgeben({ bericht: { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-s-3", patch: "From abc\n", prText: "x", stoerung: { id: "s", fehlerkennung: "x" } }, env: { ...ENV, AGENT_URL: "" }, fetchFn: a.fetchFn, git: () => ({ ok: true }) });
  expect(A.pr).toBe(null);
  expect(A.vergleich).toBe("https://github.com/vivalink-management/vivalink-ai/compare/main...ki/korrektur-s-3");
  expect(A.schritte.find((s) => s[0] === "Entwurfs-Pull-Request")[2]).toMatch(/Einstellung/);
  // fehlgeschlagen: kein Git, keine PR, nur Meldung
  a = api({ "/technik/ergebnis": { status: 200, j: { ok: true } } });
  const gits = [];
  A = await abgeben({ bericht: { ergebnis: "fehlgeschlagen", stoerung: { id: "s" }, versuche: [] }, env: ENV, fetchFn: a.fetchFn, git: (x) => (gits.push(x), { ok: true }), oidc: async () => "n" });
  expect(gits).toEqual([]);
  expect(a.aufrufe.map((x) => x.url)).toEqual([ENV.AGENT_URL + "/v1/agent/technik/ergebnis"]);
  expect(A.gemeldet).toBe(true);
});

test("Vorgeschlagener Code läuft ohne Zugänge des Ablaufs (Token, OIDC-Abruf, Laufzeit-Token entfernt)", () => {
  const e = umgebungOhneZugang({ PATH: "/bin", GITHUB_TOKEN: "a", ACTIONS_ID_TOKEN_REQUEST_URL: "b", ACTIONS_ID_TOKEN_REQUEST_TOKEN: "c", ACTIONS_RUNTIME_TOKEN: "d", CI: "true" });
  expect(e).toEqual({ PATH: "/bin", CI: "true" });
  for (const k of ["GITHUB_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_URL", "ACTIONS_ID_TOKEN_REQUEST_TOKEN", "ACTIONS_RUNTIME_TOKEN"]) expect(OHNE_ZUGANG).toContain(k);
  const k = readFileSync(new URL("../scripts/ki-korrektur.mjs", import.meta.url), "utf8");
  expect(k).toMatch(/"--reporter=line"\], \{ cwd, env: \{ \.\.\.env, PW_EIGENER_SERVER: "1" \}, timeout: testZeitMs \}/);
});

test("Wartung: Erinnerung, wenn das KI-Bereitstellungstoken in ≤ 30 Tagen abläuft – ohne etwas zu verlängern", async () => {
  const { tokenErinnerung } = await import("../scripts/ki-bereitstellung.mjs");
  expect(tokenErinnerung(31, "2027-01-10")).toBe(null);
  expect(tokenErinnerung(25, "2027-01-10")).toMatch(/läuft am 2027-01-10 ab \(noch 25 Tage\).*nur der Gründer/);
  expect(tokenErinnerung(null, null)).toBe(null);
  const { pruefeToken } = await import("../scripts/pruefe-token.mjs");
  const r = await pruefeToken({ accountId: "0".repeat(32), erlaubt: ["vivalink-ki"], jetzt: Date.parse("2026-12-16T00:00:00Z"), fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ success: true, result: { status: "active", expires_on: "2027-01-10T00:00:00Z" } }) }) });
  expect(r).toMatchObject({ ablauf: "2027-01-10", restTage: 25 });
});
