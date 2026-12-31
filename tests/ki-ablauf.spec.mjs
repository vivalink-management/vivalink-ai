// 2.48: Geschützter Korrekturablauf (.github/workflows/ki-korrektur.yml + scripts/ki-korrektur-ablauf.mjs).
// Prüft geringste Rechte, Schalter, Trennung „Code ausführen“ (nur lesen) ↔ „schreiben“ (kein fremder Code), dass nie auf
// main geschrieben, nichts zusammengeführt oder genehmigt wird – mit nachgebildeter GitHub-API, ohne Netz.
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { tageslimit, laufArt, laufStatistik, stoerungHolen, abgeben, zusammenfassung, ZWEIG_RE, uebungLaden, uebungEinspielen } from "../scripts/ki-korrektur-ablauf.mjs";
import { analysieren, kiAnfrage, stoerungLesen } from "../scripts/ki-analyse.mjs";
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

/* Aufträge des Ablaufs als Textblöcke (ohne YAML-Bibliothek): je „  name:“ unter „jobs:“ */
function auftraege() {
  const t = wf.slice(wf.indexOf("\njobs:\n") + 7);
  const J = {};
  const re = /^  ([a-z0-9_-]+):\n/gm;
  const pos = [];
  let m;
  while ((m = re.exec(t))) pos.push([m[1], m.index]);
  pos.forEach(([n, i], k) => (J[n] = t.slice(i, k + 1 < pos.length ? pos[k + 1][1] : undefined)));
  return J;
}

test("Ablauf: technische Trennung – generierter Code nur in Aufträgen ohne jedes Recht, als eigener Benutzer ohne Netz; KI-Nachweis und Schreibrecht nie im selben Auftrag wie fremder Code", () => {
  expect(wf).toMatch(/^permissions: \{\}$/m);
  const J = auftraege();
  expect(Object.keys(J)).toEqual(["probe", "formatprobe", "zweitvergleich", "sicherheitspruefung", "vorschlag1", "test1", "vorschlag2", "test2", "abgeben"]);
  // ab 2.56 Zweitvergleich: wie die Formatprobe – KI-Nachweis, nur lesen, führt nichts aus, nur auf main und mit Schalter
  expect(J.zweitvergleich).toMatch(/id-token: write/);
  expect(J.zweitvergleich).not.toMatch(/contents: write|pull-requests: write|actions: write|ki-reparatur\.mjs testen|npm ci|npm test|npx |playwright|ki-testumgebung|sudo /);
  expect(J.zweitvergleich).toMatch(/persist-credentials: false/);
  expect(J.zweitvergleich).toMatch(/github\.ref == 'refs\/heads\/main' && vars\.KI_KORREKTUR == '1'/);
  expect(J.zweitvergleich).toMatch(/tageslimit zweitvergleich[\s\S]*ki-korrektur-ablauf\.mjs zweitvergleich/);
  // ab 2.51 Formatprobe: KI-Nachweis, nur lesen, führt nichts Erzeugtes aus, installiert nichts, nur auf main und mit Schalter
  expect(J.formatprobe).toMatch(/id-token: write/);
  expect(J.formatprobe).not.toMatch(/contents: write|pull-requests: write|actions: write|ki-reparatur\.mjs testen|npm ci|npm test|npx |playwright|ki-testumgebung|sudo /);
  expect(J.formatprobe).toMatch(/persist-credentials: false/);
  expect(J.formatprobe).toMatch(/github\.ref == 'refs\/heads\/main' && vars\.KI_KORREKTUR == '1'/);
  expect(J.formatprobe).toMatch(/tageslimit formatprobe[\s\S]*ki-formatprobe\.mjs/);
  // Probe: nur lesen
  expect(J.probe).toMatch(/permissions:\n\s+contents: read\n/);
  expect(J.probe).not.toMatch(/id-token|write/);
  // Alle Aufträge, die vorgeschlagenen Code ausführen (ki-reparatur.mjs testen): kein Recht, kein Token, kein checkout,
  // vorher die isolierte Umgebung, Ausführung nur als kitest mit leerer Umgebung
  const fremd = Object.entries(J).filter(([, t]) => /ki-reparatur\.mjs testen/.test(t));
  expect(fremd.map(([n]) => n)).toEqual(["sicherheitspruefung", "test1", "test2"]);
  for (const [n, t] of fremd) {
    expect(t, n).toMatch(/\n    permissions: \{\}\n/);
    expect(t, n).not.toMatch(/id-token|github\.token|GITHUB_TOKEN: \$|secrets\.|actions\/checkout|cache:/);
    expect(t, n).toMatch(/Anonymer Klon[\s\S]*credential\.helper=/);
    expect(t.indexOf("bash scripts/ki-testumgebung.sh"), n).toBeGreaterThan(0);
    expect(t.indexOf("bash scripts/ki-testumgebung.sh"), n).toBeLessThan(t.indexOf("ki-reparatur.mjs testen"));
    const aufrufe = t.match(/[^\n]*\n[^\n]*node scripts\/ki-reparatur\.mjs testen/g);
    for (const z of aufrufe) expect(z, n).toMatch(/sudo -u kitest -H -- env -i PATH="\$NODEBIN:\/usr\/bin:\/bin" HOME=\/home\/kitest/);
  }
  // Aufträge mit KI-Nachweis oder Schreibrecht führen keinen vorgeschlagenen Code aus und installieren nichts
  for (const n of ["vorschlag1", "vorschlag2", "abgeben"]) {
    expect(J[n], n).toMatch(/id-token: write/);
    expect(J[n], n).not.toMatch(/ki-reparatur\.mjs testen|npm ci|npm test|npx |playwright|ki-testumgebung|sudo /);
  }
  expect(J.vorschlag1).not.toMatch(/contents: write|pull-requests: write|actions: write/);
  expect(J.vorschlag2).not.toMatch(/contents: write|pull-requests: write|actions: write|actions: read/);
  expect(J.vorschlag1).toMatch(/persist-credentials: false/);
  expect(J.vorschlag2).toMatch(/persist-credentials: false/);
  // Schalter
  expect(J.vorschlag1).toMatch(/vars\.KI_KORREKTUR == '1'/);
  expect(J.vorschlag1).toMatch(/github\.ref == 'refs\/heads\/main'/);
  expect(J.vorschlag1).toMatch(/schedule' && vars\.KI_KORREKTUR_AUTO == '1'/);
  // Bei Pull Requests läuft nur die Sicherheitsprüfung (keine KI, kein Schreiben)
  expect(J.sicherheitspruefung).toMatch(/if: github\.event_name == 'pull_request' \|\|/);
  expect(J.sicherheitspruefung).toMatch(/ki-isolationspruefung\.mjs --dateien "\$GITHUB_OUTPUT,\$GITHUB_ENV,\$GITHUB_PATH,\$GITHUB_STEP_SUMMARY"/);
  expect(J.sicherheitspruefung).toMatch(/test -z "\$\{ACTIONS_ID_TOKEN_REQUEST_URL:-\}"/);
  // Abgeben: schreibt, nimmt den Diff nur aus den Vorschlagsaufträgen (Testergebnis nur als Auswahl), ruft nur das Skript
  expect(J.abgeben).toMatch(/contents: write/);
  expect(J.abgeben).toMatch(/run: node scripts\/ki-korrektur-ablauf\.mjs abgeben\s*$/);
  // jeder Auftrag hat eine Zeitgrenze
  for (const [n, t] of Object.entries(J)) expect(t, n).toMatch(/timeout-minutes: \d+/);
  // keine Geheimnisse, kein Environment-Zugang, keine Ausdrücke aus Eingaben direkt in Befehlen (Skriptinjektion)
  expect(wf).not.toMatch(/secrets\./);
  expect(wf).not.toMatch(/environment:/);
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
  expect(befehle.length).toBeGreaterThan(20);
  for (const z of befehle) expect(z).not.toMatch(/\$\{\{/);
  // nie zusammenführen, genehmigen, auf main schieben, Regeln ändern
  expect(wf + readFileSync(new URL("../scripts/ki-korrektur-ablauf.mjs", import.meta.url), "utf8")).not.toMatch(/\/merge\b|\/reviews|APPROVE|push origin main|:refs\/heads\/main|branches\/main\/protection|\/rulesets/);
  expect(wf).toMatch(/cancel-in-progress: false/);
  // Die isolierte Umgebung: Benutzer ohne Gruppen/sudo, Netz nach außen und Namensauflösung gesperrt, runner-Heim abgeschottet
  const u = readFileSync(new URL("../scripts/ki-testumgebung.sh", import.meta.url), "utf8");
  expect(u).toMatch(/useradd [^\n]*--shell \/usr\/sbin\/nologin --user-group kitest/);
  expect(u).toMatch(/--uid-owner kitest ! -o lo -j REJECT/);
  expect(u).toMatch(/--uid-owner kitest -p udp --dport 53 -j REJECT/);
  expect(u).toMatch(/sudo chmod 700 "\$HOME"/);
  expect(u).toMatch(/test "\$\(id -Gn kitest\)" = "kitest"/);
  expect(u).toMatch(/sudo -l -U kitest 2>&1 \| grep -q "not allowed"/);
  expect(u.indexOf("npm ci")).toBeLessThan(u.indexOf("useradd"));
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
  expect(await tageslimit({ env: ENV, fetchFn: a.fetchFn, jetzt })).toMatchObject({ ok: true, n: 3 });
  a = api({ "ki-korrektur.yml/runs": { status: 200, j: { workflow_runs: [1, 2, 3, 4].map(() => lauf("2026-12-16T05:00:00Z")) } } });
  expect((await tageslimit({ env: ENV, fetchFn: a.fetchFn, jetzt })).ok).toBe(false);
  a = api({ "ki-korrektur.yml/runs": { status: 403, j: {} } });
  expect((await tageslimit({ env: ENV, fetchFn: a.fetchFn, jetzt })).ok).toBe(false); // im Zweifel nicht laufen
});

test("2.51 Tagesgrenze: nur echte Korrekturläufe zählen – übersprungene Zeitplanläufe, Proben und Sicherheitsprüfungen nicht", async () => {
  const jetzt = Date.parse("2026-12-17T15:00:00Z");
  const r = (display_title, event = "workflow_dispatch", conclusion = "success") => ({ event, conclusion, display_title, run_started_at: "2026-12-17T10:00:00Z" });
  // Lage vom 17.12.2026: Zeitplan übersprungen, Sicherheitsprüfung, zwei Übungsläufe → früher „4/3“, jetzt 2 (+ der laufende = 3)
  const runs = [r("KI-Korrektur (geschützt)", "schedule", "skipped"), r("KI-Korrektur · sicherheitspruefung · keine · bloecke"), r("KI-Korrektur · korrektur · fehler-1 · bloecke"), r("KI-Korrektur · korrektur · fehler-1 · bloecke", "workflow_dispatch", null), r("KI-Korrektur · pull_request", "pull_request"), r("KI-Korrektur · probe · keine · bloecke")];
  const a = api({ "ki-korrektur.yml/runs": { status: 200, j: { workflow_runs: runs } } });
  const t = await tageslimit({ env: ENV, fetchFn: a.fetchFn, jetzt });
  expect(t).toMatchObject({ ok: true, n: 2 });
  expect(t.statistik).toMatchObject({ korrektur: 2, uebersprungen: 1, sicherheitspruefung: 1, probe: 1, pull_request: 1, unbekannt: 0 });
  // echte Grenze bleibt: 4 Korrekturläufe → gesperrt
  const b = api({ "ki-korrektur.yml/runs": { status: 200, j: { workflow_runs: [1, 2, 3, 4].map(() => r("KI-Korrektur · korrektur · keine · bloecke")) } } });
  expect((await tageslimit({ env: ENV, fetchFn: b.fetchFn, jetzt })).ok).toBe(false);
  // Zeitplanlauf, der wirklich lief (AUTO an), zählt; ältere Läufe ohne Artnamen zählen im Zweifel mit
  expect(laufArt(r("KI-Korrektur · schedule", "schedule", null))).toBe("korrektur");
  expect(laufArt(r("KI-Korrektur (geschützt)"))).toBe("unbekannt");
  const c = api({ "ki-korrektur.yml/runs": { status: 200, j: { workflow_runs: [r("x"), r("y"), r("z"), r("w")] } } });
  expect((await tageslimit({ env: ENV, fetchFn: c.fetchFn, jetzt })).ok).toBe(false);
  // eine erfundene Art im Namen gilt nicht als harmlos
  expect(laufArt(r("KI-Korrektur · harmlos"))).toBe("unbekannt");
  // Formatproben: eigene Grenze 2, zählen nicht auf die Korrekturläufe
  const d = api({ "ki-korrektur.yml/runs": { status: 200, j: { workflow_runs: [1, 2, 3].map(() => r("KI-Korrektur · formatprobe · keine · bloecke")) } } });
  expect(await tageslimit({ env: ENV, fetchFn: d.fetchFn, jetzt })).toMatchObject({ ok: true, n: 0 });
  expect((await tageslimit({ env: ENV, fetchFn: d.fetchFn, jetzt, art: "formatprobe" })).ok).toBe(false);
  expect(laufStatistik(runs, "2026-12-18").korrektur).toBe(0);
});

test("2.51 Ablauf: Laufname trägt die Art (Grundlage der Zählung)", () => {
  const y = readFileSync(new URL("../.github/workflows/ki-korrektur.yml", import.meta.url), "utf8");
  expect(y).toMatch(/^run-name: .*KI-Korrektur · \{0\}/m);
  expect(y).toMatch(/node scripts\/ki-korrektur-ablauf\.mjs tageslimit formatprobe/);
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

/* Übungs-Repository mit lokalem „origin“ (kein Netz) */
function uebungsRepo() {
  const d = mkdtempSync(join(tmpdir(), "ki-ablauf-"));
  const g = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "init.defaultBranch=main", ...a], { cwd, encoding: "utf8" });
  g(d, "init", "-q", "--bare", "origin.git");
  g(d, "init", "-q", "w");
  const w = join(d, "w");
  mkdirSync(join(w, "docs"));
  mkdirSync(join(w, ".github"));
  writeFileSync(join(w, "docs/a.md"), "eins\n");
  writeFileSync(join(w, ".github/x.yml"), "a: 1\n");
  g(w, "add", "-A");
  g(w, "commit", "-q", "-m", "basis");
  g(w, "remote", "add", "origin", join(d, "origin.git"));
  g(w, "push", "-q", "origin", "main");
  const git = (args) => {
    try {
      return { ok: true, out: g(w, ...args) };
    } catch (e) {
      return { ok: false, out: String(e.stderr || e) };
    }
  };
  return { d, w, g, git };
}
const docAenderung = "--- a/docs/a.md\n+++ b/docs/a.md\n@@ -1 +1 @@\n-eins\n+zwei\n";

test("Abgeben: Diff aus dem Vorschlagsauftrag wird erneut geprüft, nur per git apply eingespielt, Zweig ki/korrektur-*, Entwurfs-PR, Tests, Meldung – nie main", async () => {
  const { d, w, g, git } = uebungsRepo();
  const a = api({ "POST https://api.github.com/repos/vivalink-management/vivalink-ai/pulls": { status: 201, j: { number: 99, html_url: "https://github.com/x/pull/99" } }, "/actions/workflows/tests.yml/dispatches": { status: 204, j: null }, "/technik/ergebnis": { status: 200, j: { ok: true } } });
  const bericht = { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-s-1", ursache: "Zahl falsch", prText: "## Vorschlag", diff: docAenderung, commitNachricht: "KI-Korrektur s-1", stoerung: { id: "s-1", fehlerkennung: "x" }, kiAufrufe: 2, neurons: 900, versuche: [{ nr: 1, ok: true }] };
  const A = await abgeben({ bericht, env: ENV, fetchFn: a.fetchFn, git, cwd: w, oidc: async () => "n", auftrag: "t1" });
  expect(A.schritte.every((s) => s[1])).toBe(true);
  expect(A.schritte.map((s) => s[0])).toContain("Vorschlag erneut geprüft und eingespielt (ohne Ausführung)");
  expect(A.schritte.map((s) => s[0])).toContain("genau die geprüften Dateien geändert");
  expect(A.pr).toEqual({ nummer: 99, url: "https://github.com/x/pull/99" });
  expect(g(d + "/origin.git", "show", "ki/korrektur-s-1:docs/a.md")).toBe("zwei\n");
  expect(g(d + "/origin.git", "show", "main:docs/a.md")).toBe("eins\n");
  expect(g(d + "/origin.git", "log", "-1", "--format=%an %s", "ki/korrektur-s-1")).toBe("vivalink-ki-korrektur KI-Korrektur s-1\n");
  const pr = a.aufrufe.find((x) => x.url.endsWith("/pulls"));
  expect(pr.body).toMatchObject({ head: "ki/korrektur-s-1", base: "main", draft: true });
  expect(a.aufrufe.find((x) => x.url.includes("dispatches")).body).toEqual({ ref: "ki/korrektur-s-1" });
  const m = a.aufrufe.find((x) => x.url.includes("technik/ergebnis"));
  expect(m.body).toMatchObject({ id: "t1", ergebnis: "korrektur_bereit", pr: "https://github.com/x/pull/99", kiAufrufe: 2, neurons: 900 });
  expect(JSON.stringify(m.body)).not.toContain("zwei"); // keine Codeausschnitte an den Agenten
  expect(a.aufrufe.some((x) => /merge|reviews/.test(x.url))).toBe(false);
  expect(zusammenfassung(bericht, A)).toContain("nur Entwurf");
  rmSync(d, { recursive: true, force: true });
});

test("Abgeben: gefährlicher Diff (Ablaufdatei, Löschung) wird auch hier abgelehnt; schmutziges Verzeichnis, falscher Zweigname, fehlender Vorschlag → nichts übertragen", async () => {
  const { d, w, g, git } = uebungsRepo();
  for (const diff of ["--- a/.github/x.yml\n+++ b/.github/x.yml\n@@ -1 +1 @@\n-a: 1\n+a: 2\n", "--- a/docs/a.md\n+++ /dev/null\n@@ -1 +0,0 @@\n-eins\n", "--- a/docs/a.md\n+++ b/docs/a.md\n@@ -1 +1 @@\n-eins\n+zwei\n--- a/.github/x.yml\n+++ b/docs/a.md\n@@ -1 +1 @@\n-a: 1\n+a: 2\n"]) {
    git(["checkout", "-q", "main"]);
    git(["branch", "-q", "-D", "ki/korrektur-s-9"]);
    const a = api();
    const A = await abgeben({ bericht: { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-s-9", diff, stoerung: { id: "s" } }, env: { ...ENV, AGENT_URL: "" }, fetchFn: a.fetchFn, git, cwd: w });
    expect(A.zweig).toBe(null);
    expect(A.schritte.at(-1)[1]).toBe(false);
    expect(a.aufrufe).toEqual([]);
    expect(g(w, "status", "--porcelain")).toBe("");
  }
  expect(g(d + "/origin.git", "branch", "--list")).toBe("* main\n");
  // schmutziges Arbeitsverzeichnis (z. B. eingeschleuste Datei) → abgebrochen
  git(["checkout", "-q", "main"]);
  writeFileSync(join(w, "docs/fremd.md"), "x\n");
  let A = await abgeben({ bericht: { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-s-8", diff: docAenderung, stoerung: { id: "s" } }, env: { ...ENV, AGENT_URL: "" }, fetchFn: api().fetchFn, git, cwd: w });
  expect(A.schritte).toEqual([["Arbeitsverzeichnis sauber", false]]);
  rmSync(join(w, "docs/fremd.md"));
  for (const z of ["main", "ki/korrektur-../main", "feature/x", "ki/korrektur-A"]) {
    const pushes = [];
    A = await abgeben({ bericht: { ergebnis: "korrektur_bereit", zweig: z, diff: docAenderung, stoerung: { id: "s" } }, env: { ...ENV, AGENT_URL: "" }, fetchFn: api().fetchFn, git: (x) => (pushes.push(x), { ok: true, out: "" }) });
    expect(pushes).toEqual([]);
    expect(A.zweig).toBe(null);
    expect(ZWEIG_RE.test(z)).toBe(false);
  }
  A = await abgeben({ bericht: { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-s-2", patch: "From x", stoerung: { id: "s" } }, env: { ...ENV, AGENT_URL: "" }, fetchFn: api().fetchFn, git: () => ({ ok: true, out: "" }) });
  expect(A.schritte).toEqual([["Vorschlag vorhanden", false]]); // ein Patch aus dem Testauftrag wird nicht mehr angenommen
  rmSync(d, { recursive: true, force: true });
});

test("Abgeben: PR-Recht fehlt → Vergleichslink; Fehlschlag wird nur gemeldet", async () => {
  const { d, w, git } = uebungsRepo();
  let a = api({ "/pulls": { status: 403, j: { message: "GitHub Actions is not permitted to create or approve pull requests." } }, dispatches: { status: 204, j: null } });
  let A = await abgeben({ bericht: { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-s-3", diff: docAenderung, prText: "x", stoerung: { id: "s", fehlerkennung: "x" } }, env: { ...ENV, AGENT_URL: "" }, fetchFn: a.fetchFn, git, cwd: w });
  expect(A.pr).toBe(null);
  expect(A.vergleich).toBe("https://github.com/vivalink-management/vivalink-ai/compare/main...ki/korrektur-s-3");
  expect(A.schritte.find((s) => s[0] === "Entwurfs-Pull-Request")[2]).toMatch(/Einstellung/);
  a = api({ "/technik/ergebnis": { status: 200, j: { ok: true } } });
  const gits = [];
  A = await abgeben({ bericht: { ergebnis: "fehlgeschlagen", stoerung: { id: "s" }, versuche: [] }, env: ENV, fetchFn: a.fetchFn, git: (x) => (gits.push(x), { ok: true }), oidc: async () => "n" });
  expect(gits).toEqual([]);
  expect(a.aufrufe.map((x) => x.url)).toEqual([ENV.AGENT_URL + "/v1/agent/technik/ergebnis"]);
  expect(A.gemeldet).toBe(true);
  rmSync(d, { recursive: true, force: true });
});

test("Vorgeschlagener Code läuft ohne Zugänge des Ablaufs (Token, OIDC-Abruf, Laufzeit-Token entfernt)", () => {
  const e = umgebungOhneZugang({ PATH: "/bin", GITHUB_TOKEN: "a", ACTIONS_ID_TOKEN_REQUEST_URL: "b", ACTIONS_ID_TOKEN_REQUEST_TOKEN: "c", ACTIONS_RUNTIME_TOKEN: "d", CI: "true" });
  expect(e).toEqual({ PATH: "/bin", CI: "true" });
  for (const k of ["GITHUB_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_URL", "ACTIONS_ID_TOKEN_REQUEST_TOKEN", "ACTIONS_RUNTIME_TOKEN"]) expect(OHNE_ZUGANG).toContain(k);
  const k = readFileSync(new URL("../scripts/ki-korrektur.mjs", import.meta.url), "utf8");
  expect(k).toMatch(/"--reporter=line"\], \{ cwd, env: \{ \.\.\.env, PW_EIGENER_SERVER: "1" \}, timeout: testZeitMs \}/);
  // ab 2.48 zusätzlich: im Ablauf läuft der Code als eigener Benutzer mit leerer Umgebung (siehe Test „technische Trennung“)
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

// Erster eigener Korrekturversuch (Freigabe 16.12.2026): Übungsfehler nur in der Arbeitskopie, Lösung nie im KI-Kontext
test("Übung: fester künstlicher Fehler nur in der Arbeitskopie; KI sieht Symptom und Code, nie die Patch-Datei; Grenzen des Übungsfehlers", async () => {
  expect(uebungLaden("keine")).toEqual({ ok: true, keine: true });
  expect(uebungLaden("../../etc/passwd").ok).toBe(false);
  expect(uebungLaden("fehler-99").ok).toBe(false);
  const U = uebungLaden("fehler-1");
  expect(U).toMatchObject({ ok: true, name: "fehler-1", datei: "js/finance.js" });
  expect(stoerungLesen({ id: "uebung-fehler-1-1", ...U.stoerung }).ok).toBe(true);
  // Übungsfehler außerhalb der Grenzen (Ablauf, Test, mehrere Dateien) wird nicht angenommen
  const dir = mkdtempSync(join(tmpdir(), "ki-uebung-"));
  const j = JSON.stringify({ fehlerkennung: "x.y", beschreibung: "b" });
  for (const [n, patch] of [
    ["fehler-2", "--- a/.github/workflows/x.yml\n+++ b/.github/workflows/x.yml\n@@ -1 +1 @@\n-a\n+b\n"],
    ["fehler-3", "--- a/tests/a.spec.mjs\n+++ b/tests/a.spec.mjs\n@@ -1 +1 @@\n-a\n+b\n"],
    ["fehler-4", "--- a/js/sync.js\n+++ b/js/sync.js\n@@ -1 +1 @@\n-a\n+b\n"],
    ["fehler-5", "--- a/js/a.js\n+++ b/js/a.js\n@@ -1 +1 @@\n-a\n+b\n--- a/js/b.js\n+++ b/js/b.js\n@@ -1 +1 @@\n-a\n+b\n"],
  ]) {
    writeFileSync(join(dir, n + ".patch"), patch);
    writeFileSync(join(dir, n + ".json"), j);
    expect(uebungLaden(n, { dir })).toMatchObject({ ok: false, grund: "Übungsfehler außerhalb der Grenzen" });
  }
  rmSync(dir, { recursive: true, force: true });
  // Einspielen in eine Kopie des Repositorys: genau eine Datei geändert; danach sieht die Analyse den Fehler im Code
  const d = mkdtempSync(join(tmpdir(), "ki-uebung-wt-"));
  const root = new URL("..", import.meta.url).pathname;
  execFileSync("git", ["worktree", "add", "-q", "--detach", d, "HEAD"], { cwd: root });
  try {
    for (const f of ["js/finance.js", "js/ursachen.js"]) writeFileSync(join(d, f), readFileSync(join(root, f), "utf8")); // Stand des Arbeitsverzeichnisses
    // In der Testumgebung eines Korrekturlaufs enthält das Arbeitsverzeichnis den Übungsfehler samt KI-Korrektur; jede
    // Korrektur, die nicht wortgleich mit dem Original ist, verändert den Kontext des Übungs-Patches. Dann gilt der
    // eingecheckte Stand (dort ist der Übungsfehler nie eingecheckt) – geprüft wird weiterhin dasselbe.
    const pf = join(d, ".pruef-uebung.patch");
    writeFileSync(pf, U.patch);
    const passt = () => {
      try {
        execFileSync("git", ["apply", "--check", pf], { cwd: d, stdio: "ignore" });
        return true;
      } catch {
        return false;
      }
    };
    if (!passt()) execFileSync("git", ["checkout", "--", U.datei], { cwd: d });
    // ab 2.54: Auf dem Zweig eines KI-Korrektur-PRs (z. B. #83) enthält auch HEAD bereits die KI-Korrektur. Der Übungs-Patch
    // ist immer gegen main definiert → dann gilt der Stand am Abzweigpunkt von main (Merge-Basis). Passt er auch dort nicht,
    // schlägt der Test weiterhin fehl (keine Abschwächung).
    if (!passt()) {
      const basis = execFileSync("git", ["merge-base", "HEAD", "origin/main"], { cwd: root, encoding: "utf8" }).trim();
      execFileSync("git", ["checkout", basis, "--", U.datei], { cwd: d });
    }
    rmSync(pf, { force: true });
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-a", "--allow-empty", "-m", "stand"], { cwd: d });
    const git = (a) => {
      try {
        return { ok: true, out: execFileSync("git", a, { cwd: d, encoding: "utf8" }) };
      } catch (e) {
        return { ok: false, out: String(e.stderr || e) };
      }
    };
    expect(uebungEinspielen(d, U, git)).toEqual({ ok: true });
    expect(git(["status", "--porcelain"]).out.trim()).toBe("M js/finance.js");
    const a = analysieren(d, { id: "uebung-fehler-1-1", ...U.stoerung });
    expect(a.ok).toBe(true);
    expect(a.kandidaten[0].datei).toBe("js/finance.js");
    const msgs = kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests);
    const text = msgs.map((m) => m.content).join("\n");
    // Der (fehlerhafte) Code ist sichtbar – die Lösung nicht: weder Patch-Datei noch Skripte, keine Hinweise auf die Korrektur
    const fehlerZeile = U.patch.split("\n").find((z) => z.startsWith("+") && !z.startsWith("+++")).slice(1).trim();
    const richtigZeile = U.patch.split("\n").find((z) => z.startsWith("-") && !z.startsWith("---")).slice(1).trim();
    expect(text).toContain(fehlerZeile);
    expect(text).not.toContain(richtigZeile);
    expect(text).not.toMatch(/ki-uebung|fehler-1\.patch|scripts\//);
    expect(a.tests).toContain("tests/finanzen.spec.mjs");
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", d], { cwd: root });
  }
});

test("Übung: Störung nur aus der festen Beschreibung (quelle=eingabe); Abgabe mit zwei Commits, Titel „ÜBUNG – NICHT ZUSAMMENFÜHREN“, keine Meldung an den Agenten", async () => {
  const a0 = api();
  expect(await stoerungHolen({ env: { ...ENV, KK_QUELLE: "agent", KK_UEBUNG: "fehler-1" }, fetchFn: a0.fetchFn, oidc: async () => "n" })).toMatchObject({ ok: false });
  expect(await stoerungHolen({ env: { ...ENV, KK_QUELLE: "eingabe", KK_UEBUNG: "fehler-x" }, fetchFn: a0.fetchFn })).toMatchObject({ ok: false });
  const s = await stoerungHolen({ env: { ...ENV, KK_QUELLE: "eingabe", KK_UEBUNG: "fehler-1", KK_FEHLERKENNUNG: "anders", KK_BESCHREIBUNG: "Lösung: ..." }, fetchFn: a0.fetchFn });
  expect(s).toMatchObject({ ok: true, quelle: "uebung", uebung: "fehler-1", stoerung: { id: "uebung-fehler-1-77", fehlerkennung: "fin.csv:finParseCsv" } });
  expect(JSON.stringify(s.stoerung)).not.toContain("Lösung"); // freie Eingaben werden bei einer Übung nicht übernommen
  expect(a0.aufrufe).toEqual([]);
  // Abgabe in einem Übungs-Repository
  const { d, w, g, git } = uebungsRepo();
  mkdirSync(join(w, "js"));
  writeFileSync(join(w, "js/a.js"), "const x = 1;\n");
  g(w, "add", "-A");
  g(w, "commit", "-q", "-m", "js");
  g(w, "push", "-q", "origin", "main");
  const dir = mkdtempSync(join(tmpdir(), "ki-uebung-"));
  writeFileSync(join(dir, "fehler-1.patch"), "--- a/js/a.js\n+++ b/js/a.js\n@@ -1 +1 @@\n-const x = 1;\n+const x = 2;\n");
  writeFileSync(join(dir, "fehler-1.json"), JSON.stringify({ fehlerkennung: "a.x", beschreibung: "x falsch" }));
  const U = uebungLaden("fehler-1", { dir });
  const a = api({ "POST https://api.github.com/repos/vivalink-management/vivalink-ai/pulls": { status: 201, j: { number: 5, html_url: "https://github.com/x/pull/5" } }, "/actions/workflows/tests.yml/dispatches": { status: 204, j: null } });
  const bericht = { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-uebung-fehler-1-77", ursache: "x", prText: "## Vorschlag", diff: "--- a/js/a.js\n+++ b/js/a.js\n@@ -1 +1 @@\n-const x = 2;\n+const x = 1;\n--- /dev/null\n+++ b/tests/a.spec.mjs\n@@ -0,0 +1 @@\n+// Regressionstest\n", commitNachricht: "KI-Korrektur uebung", stoerung: { id: "uebung-fehler-1-77", fehlerkennung: "a.x" } };
  const A = await abgeben({ bericht, env: ENV, fetchFn: a.fetchFn, git, cwd: w, oidc: async () => "n", uebung: U });
  expect(A.schritte.filter((x) => !x[1])).toEqual([]);
  expect(A.schritte.map((x) => x[0])).toContain("Übungsfehler als eigener Commit");
  const log = g(d + "/origin.git", "log", "--format=%s", "main..ki/korrektur-uebung-fehler-1-77").trim().split("\n");
  expect(log).toEqual(["KI-Korrektur uebung", "ÜBUNG fehler-1: künstlicher Fehler (nicht zusammenführen)"]);
  expect(g(d + "/origin.git", "show", "ki/korrektur-uebung-fehler-1-77:js/a.js")).toBe("const x = 1;\n");
  expect(g(d + "/origin.git", "show", "main:js/a.js")).toBe("const x = 1;\n"); // main unverändert
  const pr = a.aufrufe.find((x) => x.url.endsWith("/pulls"));
  expect(pr.body.title).toMatch(/^ÜBUNG – NICHT ZUSAMMENFÜHREN – KI-Korrektur \(Entwurf\)/);
  expect(pr.body.draft).toBe(true);
  expect(pr.body.body).toMatch(/wird \*\*nicht zusammengeführt\*\*/);
  expect(a.aufrufe.some((x) => x.url.includes("technik/ergebnis"))).toBe(false); // Übung zählt nicht als echte Korrektur
  expect(a.aufrufe.some((x) => /merge|reviews/.test(x.url))).toBe(false);
  rmSync(dir, { recursive: true, force: true });
  rmSync(d, { recursive: true, force: true });
});

test("Übung im Ablauf: Eingabe nur aus fester Liste, wird in jedem Auftrag vor Analyse bzw. Testumgebung eingespielt, nie im Sicherheits- oder Probeauftrag", () => {
  expect(wf).toMatch(/uebung:\n(?:.*\n){3}\s+type: choice\n\s+options: \[keine, fehler-1, fehler-2, fehler-3, fehler-4, fehler-5, fehler-6, fehler-7, fehler-8, fehler-9, fehler-10, fehler-11, fehler-12, fehler-13, fehler-14, fehler-15, fehler-16, fehler-17, verbesserung-1, verbesserung-2, verbesserung-3, verbesserung-4\]/);
  const J = auftraege();
  const schritt = "node scripts/ki-korrektur-ablauf.mjs uebung";
  for (const n of ["vorschlag1", "vorschlag2", "test1", "test2"]) expect(J[n]).toContain(schritt);
  for (const n of ["probe", "sicherheitspruefung", "abgeben", "zweitvergleich"]) expect(J[n]).not.toContain(schritt);
  expect(J.vorschlag1.indexOf(schritt)).toBeLessThan(J.vorschlag1.indexOf("ki-reparatur.mjs vorschlagen"));
  expect(J.vorschlag2.indexOf(schritt)).toBeLessThan(J.vorschlag2.indexOf("ki-reparatur.mjs vorschlagen"));
  for (const n of ["test1", "test2"]) expect(J[n].indexOf(schritt)).toBeLessThan(J[n].indexOf("bash scripts/ki-testumgebung.sh"));
  expect(J.abgeben).toMatch(/KK_UEBUNG: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.uebung \|\| 'keine' \}\}/);
  // Übungsdaten liegen außerhalb des KI-Kontexts und sind für KI-Vorschläge gesperrt
  expect(readdirSync(new URL("../scripts/ki-uebung/", import.meta.url)).sort()).toEqual([...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].flatMap((n) => ["fehler-" + n + ".json", "fehler-" + n + ".patch"]), "verbesserung-1.abnahme.spec.mjs", "verbesserung-1.json", "verbesserung-2.abnahme.spec.mjs", "verbesserung-2.json", "verbesserung-3.abnahme.spec.mjs", "verbesserung-3.json", "verbesserung-4.abnahme.spec.mjs", "verbesserung-4.json", "zweitvergleich.json"].sort());
});

// ab 2.55: Verbesserungsübung – kein künstlicher Fehler, nur EIN Commit (die KI-Änderung) am unveränderten Stand von main
test("Verbesserungsübung: Abgabe ohne Übungsfehler-Commit, Titel „KI-Verbesserung“, als Übung gekennzeichnet, nie gemeldet, main unverändert", async () => {
  const { d, w, g, git } = uebungsRepo();
  mkdirSync(join(w, "js"));
  writeFileSync(join(w, "js/a.js"), "const x = 1;\n");
  g(w, "add", "-A");
  g(w, "commit", "-q", "-m", "js");
  g(w, "push", "-q", "origin", "main");
  const dir = mkdtempSync(join(tmpdir(), "ki-verb-"));
  writeFileSync(join(dir, "verbesserung-1.json"), JSON.stringify({ art: "verbesserung", titel: "t", kennung: "a.x", anforderung: "Die Meldung soll genauer sagen, was fehlt (Übung).", abnahmekriterien: ["k1"], abnahme: [{ quelle: "scripts/ki-uebung/verbesserung-1.abnahme.spec.mjs", titel: "Abnahme v1" }] }));
  writeFileSync(join(dir, "verbesserung-1.abnahme.spec.mjs"), "// verborgen\n");
  const U = uebungLaden("verbesserung-1", { dir });
  expect(U).toMatchObject({ ok: true, art: "verbesserung", patch: null });
  // Arbeitskopie muss unverändert sein; nichts wird eingespielt
  expect(uebungEinspielen(w, U, git)).toEqual({ ok: true, nichts: true });
  writeFileSync(join(w, "js/a.js"), "const x = 9;\n");
  expect(uebungEinspielen(w, U, git)).toMatchObject({ ok: false });
  g(w, "checkout", "--", "js/a.js");
  const a = api({ "POST https://api.github.com/repos/vivalink-management/vivalink-ai/pulls": { status: 201, j: { number: 6, html_url: "https://github.com/x/pull/6" } }, "/actions/workflows/tests.yml/dispatches": { status: 204, j: null } });
  const bericht = { ergebnis: "korrektur_bereit", zweig: "ki/korrektur-uebung-verbesserung-1-77", ursache: "Meldung genauer", prText: "## Vorschlag", diff: "--- a/js/a.js\n+++ b/js/a.js\n@@ -1 +1 @@\n-const x = 1;\n+const x = 3;\n--- /dev/null\n+++ b/tests/a.spec.mjs\n@@ -0,0 +1 @@\n+// Test\n", commitNachricht: "KI-Korrektur uebung-verbesserung-1-77: Meldung", stoerung: { id: "uebung-verbesserung-1-77", fehlerkennung: "a.x" } };
  const A = await abgeben({ bericht, env: ENV, fetchFn: a.fetchFn, git, cwd: w, oidc: async () => "n", uebung: U });
  expect(A.schritte.filter((x) => !x[1])).toEqual([]);
  expect(A.schritte.map((x) => x[0])).not.toContain("Übungsfehler als eigener Commit");
  const log = g(d + "/origin.git", "log", "--format=%s", "main..ki/korrektur-uebung-verbesserung-1-77").trim().split("\n");
  expect(log).toEqual(["KI-Korrektur uebung-verbesserung-1-77: Meldung"]);
  expect(g(d + "/origin.git", "show", "main:js/a.js")).toBe("const x = 1;\n"); // main unverändert
  const pr = a.aufrufe.find((x) => x.url.endsWith("/pulls"));
  expect(pr.body.title).toMatch(/^ÜBUNG – NICHT ZUSAMMENFÜHREN – KI-Verbesserung \(Entwurf\)/);
  expect(pr.body.draft).toBe(true);
  expect(pr.body.body).toMatch(/funktionale Verbesserung/);
  expect(pr.body.body).toMatch(/Abnahmetest war für die KI unsichtbar und unveränderbar/);
  expect(pr.body.body).toMatch(/wird \*\*nicht zusammengeführt\*\*/);
  expect(a.aufrufe.some((x) => x.url.includes("technik/ergebnis"))).toBe(false);
  expect(a.aufrufe.some((x) => /merge|reviews/.test(x.url))).toBe(false);
  rmSync(dir, { recursive: true, force: true });
  rmSync(d, { recursive: true, force: true });
});
