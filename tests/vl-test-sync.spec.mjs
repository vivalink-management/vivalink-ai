// ab 2.53 (vorbereitet): Abgleich der Testversion „VL Test“ ohne Claude (scripts/vl-test-sync.mjs) und der Ablauf für das
// Test-Repository (tools/vl-test/vl-test-aktualisieren.yml). Nur mit temporären lokalen Git-Repositorys – kein Netzaufruf,
// kein Push, kein echtes Test-Repository. Aufräumen nur des eigenen temporären Verzeichnisses dieses Tests.
import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { hauptprogramm, istSymbol, istGeschuetzt, ERLAUBTE_REMOTES, CODES, ZIEL_REPO } from "../scripts/vl-test-sync.mjs";

const SKRIPT = fileURLToPath(new URL("../scripts/vl-test-sync.mjs", import.meta.url));
const REMOTE = "https://github.com/" + ZIEL_REPO;
const leise = { log: () => {}, fehler: () => {} };

function g(dir, ...args) {
  const r = spawnSync("git", ["-C", dir, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("git " + args.join(" ") + ": " + r.stderr);
  return r.stdout;
}
function schreiben(basis, dateien) {
  for (const [p, inhalt] of Object.entries(dateien)) {
    mkdirSync(dirname(join(basis, p)), { recursive: true });
    writeFileSync(join(basis, p), inhalt);
  }
}
const MANIFEST = JSON.stringify({ name: "Vivalink AI TEST", short_name: "VL Test", icons: [{ src: "icon-180.png", sizes: "180x180", type: "image/png" }] });
const HTML = (titel = "Vivalink TEST", extra = "") => `<!doctype html><title>${titel}</title><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><link rel="icon" type="image/png" href="favicon.png">${extra}`;
// künstliche Testversion (Stand „alt“ im Ziel, Stand „neu“ als Build)
const BASIS = {
  "index.html": HTML(),
  "sw.js": "// sw alt",
  "manifest.webmanifest": MANIFEST,
  "js/config.js": 'window.VL_CHANNEL = "test";\n',
  "js/app.js": "// app alt",
  "js/core.js": "// core",
  "icon-180.png": "SYMBOL-180",
  "favicon.png": "SYMBOL-FAV",
  "brand/vivalink-app-icon.png": "MARKE",
  "README.md": "# Testversion alt",
  ".nojekyll": "",
};
function umgebung({ remote = REMOTE, zielExtra = {}, quelleAenderung = {}, quelleOhne = [] } = {}) {
  const d = mkdtempSync(join(tmpdir(), "vl-test-sync-"));
  const ziel = join(d, "ziel"),
    quelle = join(d, "dist-test");
  mkdirSync(ziel);
  spawnSync("git", ["init", "-q", "-b", "main", ziel]);
  schreiben(ziel, { ...BASIS, ".github/workflows/vl-test-aktualisieren.yml": "name: x\n", CNAME: "", "js/alt/tief/weg.js": "// entfällt", "js/alt/tief/auch-weg.js": "// entfällt", "js/veraltet.js": "// entfällt", ...zielExtra });
  g(ziel, "add", "-A");
  g(ziel, "commit", "-q", "-m", "Stand alt");
  g(ziel, "remote", "add", "origin", remote);
  const q = { ...BASIS, "sw.js": "// sw neu", "js/app.js": "// app neu", "js/neu/modul.js": "// neu", "README.md": "# Testversion neu", ...quelleAenderung };
  for (const p of quelleOhne) delete q[p];
  mkdirSync(quelle);
  schreiben(quelle, q);
  return { d, ziel, quelle, fertig: () => rmSync(d, { recursive: true, force: true }) };
}
const status = (ziel) => g(ziel, "status", "--porcelain=v1", "--untracked-files=all");
const commit = (ziel) => g(ziel, "rev-parse", "HEAD").trim();
const lauf = (u, modus, extra = []) => hauptprogramm(["--quelle", u.quelle, "--ziel", u.ziel, "--modus", modus, ...extra], leise);

test("VL-Test-Abgleich: „pruefen“ zeigt den Plan und verändert nichts; Rückgabe 0", async () => {
  const u = umgebung();
  const vorher = commit(u.ziel);
  const ausgabe = [];
  const r = hauptprogramm(["--quelle", u.quelle, "--ziel", u.ziel], { log: (t) => ausgabe.push(t), fehler: () => {} }); // Standard = pruefen
  expect(r).toBe(0);
  const t = ausgabe.join("\n");
  expect(t).toContain("1 neu, 3 geändert, 3 entfernt");
  expect(t).toContain("neu: js/neu/modul.js");
  expect(t).toContain("entfernt: js/alt/tief/weg.js");
  expect(t).toContain("Nur geprüft – nichts verändert.");
  expect(status(u.ziel)).toBe("");
  expect(commit(u.ziel)).toBe(vorher);
  expect(readFileSync(join(u.ziel, "js/app.js"), "utf8")).toBe("// app alt");
  expect(existsSync(join(u.ziel, "js/neu"))).toBe(false);
  // auch als Befehl (Rückgabewert des Prozesses)
  const p = spawnSync(process.execPath, [SKRIPT, "--quelle", u.quelle, "--ziel", u.ziel, "--modus", "pruefen"], { encoding: "utf8" });
  expect(p.status).toBe(0);
  expect(status(u.ziel)).toBe("");
  u.fertig();
});

test("VL-Test-Abgleich: „aktualisieren“ kopiert und entfernt genau die erwarteten Dateien, merkt sie vor, schützt .github/CNAME; zweiter Lauf ohne Änderung", async () => {
  const u = umgebung();
  const vorher = commit(u.ziel);
  expect(lauf(u, "aktualisieren")).toBe(0);
  // vorgemerkt ist genau der Plan
  const vorgemerkt = g(u.ziel, "diff", "--cached", "--name-status").trim().split("\n").sort();
  expect(vorgemerkt).toEqual(["A\tjs/neu/modul.js", "D\tjs/alt/tief/auch-weg.js", "D\tjs/alt/tief/weg.js", "D\tjs/veraltet.js", "M\tREADME.md", "M\tjs/app.js", "M\tsw.js"].sort());
  expect(readFileSync(join(u.ziel, "js/app.js"), "utf8")).toBe("// app neu");
  expect(readFileSync(join(u.ziel, "js/neu/modul.js"), "utf8")).toBe("// neu");
  // verschachtelte Verzeichnisse: Dateien einzeln entfernt, leer gewordene Verzeichnisse einzeln entfernt
  expect(existsSync(join(u.ziel, "js/alt"))).toBe(false);
  expect(existsSync(join(u.ziel, "js"))).toBe(true);
  // geschützt und unverändert: Ablauf, CNAME, Symbole
  expect(readFileSync(join(u.ziel, ".github/workflows/vl-test-aktualisieren.yml"), "utf8")).toBe("name: x\n");
  expect(existsSync(join(u.ziel, "CNAME"))).toBe(true);
  expect(readFileSync(join(u.ziel, "icon-180.png"), "utf8")).toBe("SYMBOL-180");
  // kein Commit durch das Skript (übernimmt der Ablauf)
  expect(commit(u.ziel)).toBe(vorher);
  g(u.ziel, "commit", "-q", "-m", "VL Test neu");
  // zweiter Lauf: nichts mehr zu tun (idempotent), Ziel bleibt sauber
  const ausgabe = [];
  expect(hauptprogramm(["--quelle", u.quelle, "--ziel", u.ziel, "--modus", "aktualisieren"], { log: (t) => ausgabe.push(t), fehler: () => {} })).toBe(0);
  expect(ausgabe.join("\n")).toContain("0 neu, 0 geändert, 0 entfernt");
  expect(ausgabe.join("\n")).toContain("Keine Änderungen");
  expect(status(u.ziel)).toBe("");
  u.fertig();
});

test("VL-Test-Abgleich: Verzeichnis mit verbleibender Datei bleibt erhalten; kein rekursives Löschen im Skript", async () => {
  const u = umgebung({ zielExtra: { "brand/alt-weg.txt": "x", "docs/a/b/c.txt": "x" } });
  expect(lauf(u, "aktualisieren")).toBe(0);
  expect(existsSync(join(u.ziel, "brand/alt-weg.txt"))).toBe(false);
  expect(readdirSync(join(u.ziel, "brand"))).toEqual(["vivalink-app-icon.png"]); // Verzeichnis bleibt, weil nicht leer
  expect(existsSync(join(u.ziel, "docs"))).toBe(false); // docs/a/b nacheinander leer → einzeln entfernt
  u.fertig();
  // Quelltext: Entfernen nur mit unlinkSync/rmdirSync, nie rmSync, rm -r oder recursive beim Löschen
  const src = readFileSync(SKRIPT, "utf8");
  expect(src).not.toMatch(/\brmSync\b|rm -r|rimraf|recursive:\s*true\s*,\s*force/);
  expect(src.match(/recursive: true/g) || []).toHaveLength(1); // nur mkdirSync (Anlegen)
  expect(src).toMatch(/mkdirSync\(dirname\(a\), \{ recursive: true \}\)/);
});

test("VL-Test-Abgleich: jede Symboländerung wird abgelehnt (Datei geändert, entfernt, neu, Manifest, index.html) – nichts verändert", async () => {
  const faelle = {
    "Symbol geändert": { quelleAenderung: { "icon-180.png": "ANDERES-SYMBOL" } },
    "Symbol fehlt im Build": { quelleOhne: ["favicon.png"] },
    "neues Symbol": { quelleAenderung: { "icon-512.png": "NEU" } },
    "Markensymbol geändert": { quelleAenderung: { "brand/vivalink-app-icon.png": "ANDERS" } },
    "Manifest-Symbole geändert": { quelleAenderung: { "manifest.webmanifest": JSON.stringify({ name: "Vivalink AI TEST", icons: [{ src: "icon-x.png" }] }) } },
    "index.html-Symbolverweis geändert": { quelleAenderung: { "index.html": HTML("Vivalink TEST").replace('href="favicon.png"', 'href="anders.png"') } },
  };
  for (const [name, opt] of Object.entries(faelle)) {
    for (const modus of ["pruefen", "aktualisieren"]) {
      const u = umgebung(opt);
      const vorher = commit(u.ziel);
      expect(lauf(u, modus), name).toBe(CODES.SCHUTZ);
      expect(status(u.ziel), name).toBe("");
      expect(commit(u.ziel), name).toBe(vorher);
      expect(readFileSync(join(u.ziel, "js/app.js"), "utf8"), name).toBe("// app alt");
      u.fertig();
    }
  }
  // geschützte Dateien des Test-Repositorys dürfen nicht vom Build kommen
  const u = umgebung({ quelleAenderung: { ".github/workflows/fremd.yml": "x" } });
  expect(lauf(u, "aktualisieren")).toBe(CODES.SCHUTZ);
  expect(status(u.ziel)).toBe("");
  u.fertig();
  expect(istSymbol("icon-180.png") && istSymbol("favicon.png") && istSymbol("brand/vivalink-app-icon.png") && istSymbol("apple-touch-icon.png")).toBe(true);
  expect(istSymbol("js/icons.js") || istSymbol("brand/vivalink-logo.png")).toBe(false);
  expect(istGeschuetzt(".github/workflows/a.yml") && istGeschuetzt("CNAME")).toBe(true);
  expect(istGeschuetzt("README.md")).toBe(false); // README wird vom Build erzeugt (mit Quellstand) und normal aktualisiert
});

test("VL-Test-Abgleich: falsches Ziel (fremdes Repository, falscher Zweig, offene Änderungen, Unterverzeichnis) → Rückgabe 3, nichts verändert", async () => {
  for (const remote of ["https://github.com/vivalink-management/vivalink-ai", "https://github.com/vivalink-management/vivalink-ai-test-kopie", "https://github.com/andere/vivalink-ai-test", "https://example.invalid/vivalink-management/vivalink-ai-test", ""]) {
    const u = umgebung({ remote: remote || "https://github.com/x/y" });
    if (!remote) g(u.ziel, "remote", "remove", "origin");
    const vorher = commit(u.ziel);
    expect(lauf(u, "aktualisieren"), remote).toBe(CODES.ZIEL);
    expect(status(u.ziel), remote).toBe("");
    expect(commit(u.ziel), remote).toBe(vorher);
    u.fertig();
  }
  // alle zulässigen Schreibweisen bezeichnen genau dieses eine Repository
  for (const r of ERLAUBTE_REMOTES) expect(r.replace(/\.git$/, "").endsWith(ZIEL_REPO)).toBe(true);
  // falscher Zweig
  let u = umgebung();
  g(u.ziel, "checkout", "-q", "-b", "anderer");
  expect(lauf(u, "aktualisieren")).toBe(CODES.ZIEL);
  expect(readFileSync(join(u.ziel, "js/app.js"), "utf8")).toBe("// app alt");
  u.fertig();
  // offene Änderung bzw. unerfasste Datei im Ziel
  for (const vorbereiten of [(z) => writeFileSync(join(z, "js/app.js"), "// lokal geändert"), (z) => writeFileSync(join(z, "unerfasst.txt"), "x")]) {
    u = umgebung();
    vorbereiten(u.ziel);
    const st = status(u.ziel);
    expect(lauf(u, "aktualisieren")).toBe(CODES.ZIEL);
    expect(status(u.ziel)).toBe(st);
    u.fertig();
  }
  // Ziel ist nur ein Unterverzeichnis der Arbeitskopie
  u = umgebung();
  expect(hauptprogramm(["--quelle", u.quelle, "--ziel", join(u.ziel, "js"), "--modus", "aktualisieren"], leise)).toBe(CODES.ZIEL);
  expect(status(u.ziel)).toBe("");
  u.fertig();
});

test("VL-Test-Abgleich: ungültige Quelle oder Aufruf → 2, zu großer Umfang → 5; jeweils nichts verändert", async () => {
  // keine Testversion (echte App: anderer Kanal bzw. Titel)
  for (const q of [{ "js/config.js": 'window.VL_CHANNEL = "live";\n' }, { "index.html": HTML("Vivalink Management AI") }]) {
    const u = umgebung({ quelleAenderung: q });
    expect(lauf(u, "aktualisieren")).toBe(CODES.AUFRUF);
    expect(status(u.ziel)).toBe("");
    u.fertig();
  }
  // unvollständiger Build, symbolischer Link, unbekannter Modus, fehlende Quelle
  let u = umgebung({ quelleOhne: ["sw.js"] });
  expect(lauf(u, "aktualisieren")).toBe(CODES.AUFRUF);
  u.fertig();
  u = umgebung();
  symlinkSync("/etc/hostname", join(u.quelle, "js/link.js"));
  expect(lauf(u, "aktualisieren")).toBe(CODES.AUFRUF);
  expect(status(u.ziel)).toBe("");
  u.fertig();
  u = umgebung();
  expect(lauf(u, "alles")).toBe(CODES.AUFRUF);
  expect(hauptprogramm(["--ziel", u.ziel], leise)).toBe(CODES.AUFRUF);
  // Obergrenzen: zu viele Änderungen bzw. Entfernungen
  expect(lauf(u, "aktualisieren", ["--max-aenderungen", "3"])).toBe(CODES.GRENZE);
  expect(lauf(u, "aktualisieren", ["--max-entfernen", "2"])).toBe(CODES.GRENZE);
  expect(status(u.ziel)).toBe("");
  // ein Build, der fast alles entfernen würde, scheitert schon an der Standardgrenze
  const viele = {};
  for (let i = 0; i < 40; i++) viele["js/alt" + i + ".js"] = "x";
  u.fertig();
  u = umgebung({ zielExtra: viele });
  expect(lauf(u, "aktualisieren")).toBe(CODES.GRENZE);
  expect(status(u.ziel)).toBe("");
  u.fertig();
});

test("Ablauf für das Test-Repository: nur manuell, Standard „pruefen“, kein Secret, nur main der öffentlichen Quelle, getrennte Rechte", () => {
  const y = readFileSync(new URL("../tools/vl-test/vl-test-aktualisieren.yml", import.meta.url), "utf8");
  // NICHT in diesem Repository aktiv
  expect(existsSync(new URL("../.github/workflows/vl-test-aktualisieren.yml", import.meta.url))).toBe(false);
  expect(y).toMatch(/^on:\n  workflow_dispatch:/m);
  expect(y).not.toMatch(/^\s+(push|pull_request|pull_request_target|schedule|workflow_run|repository_dispatch):/m);
  expect(y).toMatch(/default: "pruefen"/);
  expect(y).toMatch(/options: \[pruefen, aktualisieren\]/);
  expect(y).not.toMatch(/secrets\./);
  expect(y).toMatch(/^permissions: \{\}$/m); // oberste Ebene: keine Rechte
  expect(y).toMatch(/github\.repository == 'vivalink-management\/vivalink-ai-test'/);
  expect(y).toMatch(/github\.ref == 'refs\/heads\/main'/);
  // Quelle nur das öffentliche Haupt-Repository, ohne Zugangsdaten, nur Stände von main
  expect(y).toMatch(/repository: vivalink-management\/vivalink-ai\n/);
  expect((y.match(/persist-credentials: false/g) || []).length).toBe(2);
  expect(y).toMatch(/merge-base --is-ancestor/);
  // Eingaben nie direkt in Befehlszeilen (nur über Umgebungsvariablen)
  for (const block of y.split(/\n\s+run: \|/).slice(1)) expect(block.split(/\n\s+- /)[0]).not.toMatch(/\$\{\{\s*(inputs|github\.event)/);
  // Reihenfolge: Installation ohne Skripte → Sicherheitsprüfung → Build → Abgleich
  const i = (s) => y.indexOf(s);
  expect(i("npm ci --ignore-scripts")).toBeGreaterThan(0);
  expect(i("npm ci --ignore-scripts")).toBeLessThan(i("npm run check:sensitive"));
  expect(i("npm run check:sensitive")).toBeLessThan(i("node scripts/build-test.mjs"));
  expect(i("node scripts/build-test.mjs")).toBeLessThan(i("node quelle/scripts/vl-test-sync.mjs --quelle quelle/dist-test --ziel ziel"));
  expect(i("node quelle/scripts/vl-test-sync.mjs")).toBeLessThan(i("git push origin HEAD:main"));
  // Push nur im Modus aktualisieren, nie erzwungen; Veröffentlichung als eigener Job mit Pages-Rechten, ohne Code aus vivalink-ai
  expect(y).not.toMatch(/--force|-f origin|push -f|\+HEAD/);
  expect(y).toMatch(/git push origin HEAD:main/);
  const jobs = y.split(/\n  (?=[a-z-]+:\n    )/);
  const abgleich = jobs.find((j) => j.startsWith("abgleich:")),
    pages = jobs.find((j) => j.startsWith("veroeffentlichen:"));
  expect(abgleich).toMatch(/permissions:\n      contents: write\n/);
  expect(abgleich).not.toMatch(/pages: write|id-token: write/);
  expect(pages).toMatch(/permissions:\n      pages: write\n      id-token: write\n/);
  expect(pages).not.toMatch(/contents: write|vivalink-ai\b|npm |node /);
  // ab 22.12.2026: nur Aktionen mit Node-24-Laufzeit (keine Node-20-Warnungen); versteckte Dateien bleiben ausgeschlossen
  expect(y).toMatch(/uses: actions\/upload-pages-artifact@v5\b/);
  expect(y).toMatch(/uses: actions\/deploy-pages@v5\b/);
  expect(y).not.toMatch(/(upload-pages-artifact|deploy-pages|checkout|setup-node)@v[1-4]\b/);
  expect(y).not.toMatch(/include-hidden-files/);
  expect(pages).toMatch(/if: inputs\.modus == 'aktualisieren'/);
});
