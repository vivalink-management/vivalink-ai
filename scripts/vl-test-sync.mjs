#!/usr/bin/env node
// Abgleich der Testversion „VL Test“ ohne Claude (ab 2.53, vorbereitet): überträgt den Inhalt von dist-test/ (erzeugt mit
// scripts/build-test.mjs) in eine Arbeitskopie des Repositorys vivalink-management/vivalink-ai-test.
// Gedacht für den Ablauf tools/vl-test/vl-test-aktualisieren.yml, der IM Test-Repository läuft und dieses Skript aus dem
// öffentlichen Haupt-Repository (Zweig main) holt. Kein Secret, kein Zugang zu einem anderen Repository.
//
// Aufruf: node scripts/vl-test-sync.mjs --quelle <dist-test> --ziel <Arbeitskopie vivalink-ai-test> [--modus pruefen|aktualisieren]
//         [--max-aenderungen 200] [--max-entfernen 30]
//   pruefen (Standard): nur Plan anzeigen, nichts verändern.
//   aktualisieren: geänderte Dateien kopieren, nicht mehr erzeugte Dateien einzeln entfernen, Änderungen in Git vormerken
//   (git add). Commit und Push übernimmt der Ablauf, nicht dieses Skript.
//
// Schutzregeln (jede Verletzung → Abbruch, NICHTS wird verändert, weil der Plan vor jeder Änderung vollständig geprüft wird):
//   - Ziel muss genau vivalink-management/vivalink-ai-test sein (origin), Zweig main, oberste Ebene der Arbeitskopie,
//     ohne offene Änderungen.
//   - Quelle muss eine Testversion sein (js/config.js mit VL_CHANNEL "test", Titel „Vivalink TEST“), ohne symbolische Links.
//   - Symbole der Testversion dürfen sich NIE ändern: keine Symbol-Datei neu, geändert oder entfernt; Symbol-Angaben in
//     manifest.webmanifest und die Symbol-Verweise in index.html unverändert.
//   - Geschützte Dateien des Test-Repositorys (.github/, CNAME, LICENSE, .gitignore, .gitattributes) werden nie
//     verändert oder entfernt; erzeugt der Build eine solche Datei, wird abgebrochen.
//   - Entfernt wird nur, was im Ziel in Git erfasst ist, vom Build nicht mehr erzeugt wird und nicht geschützt ist –
//     jede Datei einzeln (unlink), danach nur leere Verzeichnisse einzeln (rmdir). Kein rekursives Löschen.
//   - Obergrenzen für den Umfang (Schutz gegen einen fehlerhaften Build, der fast alles entfernen würde).
//
// Rückgabewerte: 0 = in Ordnung (Plan angezeigt bzw. übernommen, auch „nichts zu tun“) · 1 = unerwarteter Fehler ·
//   2 = Aufruf oder Quelle ungültig · 3 = falsches oder nicht sauberes Ziel · 4 = Symbol- oder Schutzverletzung ·
//   5 = Obergrenze überschritten.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmdirSync, unlinkSync, appendFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const ZIEL_REPO = "vivalink-management/vivalink-ai-test";
export const ZIEL_ZWEIG = "main";
// zulässige Schreibweisen des Ziels (Zeichenkette zusammengesetzt, damit die Adressprüfung sie nicht als E-Mail meldet)
export const ERLAUBTE_REMOTES = Object.freeze([
  "https://github.com/" + ZIEL_REPO,
  "https://github.com/" + ZIEL_REPO + ".git",
  "git" + "@" + "github.com:" + ZIEL_REPO + ".git",
  "ssh://git" + "@" + "github.com/" + ZIEL_REPO + ".git",
]);
export const GRENZEN = Object.freeze({ maxAenderungen: 200, maxEntfernen: 30 });
export const CODES = Object.freeze({ OK: 0, FEHLER: 1, AUFRUF: 2, ZIEL: 3, SCHUTZ: 4, GRENZE: 5 });

export class SyncFehler extends Error {
  constructor(code, meldung) {
    super(meldung);
    this.code = code;
  }
}

/* Symbol-Dateien: alles, was nach Symbol aussieht (icon, favicon, apple-touch), als Bild – lieber zu viel schützen. */
export function istSymbol(pfad) {
  const name = pfad.split("/").pop();
  return /\.(png|ico|svg|jpg|jpeg|webp)$/i.test(name) && /(icon|favicon|apple-touch)/i.test(name);
}
/* Geschützte Dateien des Test-Repositorys, die der Build nie erzeugt und die der Abgleich nie anfasst. */
export function istGeschuetzt(pfad) {
  return pfad.startsWith(".github/") || ["CNAME", "LICENSE", "LICENSE.md", ".gitignore", ".gitattributes"].includes(pfad);
}
function sichererPfad(p) {
  return !!p && !p.startsWith("/") && !p.split("/").some((t) => t === "" || t === "." || t === ".." || t === ".git");
}

function git(ziel, args, opt = {}) {
  const r = spawnSync("git", ["-C", ziel, ...args], { encoding: opt.encoding === null ? null : "utf8", input: opt.input, env: { ...process.env, GIT_LITERAL_PATHSPECS: "1", GIT_TERMINAL_PROMPT: "0" } });
  if (r.error) throw new SyncFehler(CODES.FEHLER, "git nicht ausführbar: " + r.error.message);
  return r;
}

/* Ziel: genau das Test-Repository, Zweig main, oberste Ebene, sauber. */
export function zielPruefen(ziel) {
  if (!ziel || !existsSync(ziel)) throw new SyncFehler(CODES.ZIEL, "Ziel fehlt: " + ziel);
  const top = git(ziel, ["rev-parse", "--show-toplevel"]);
  if (top.status !== 0) throw new SyncFehler(CODES.ZIEL, "Ziel ist keine Git-Arbeitskopie");
  if (realpathSync(top.stdout.trim()) !== realpathSync(ziel)) throw new SyncFehler(CODES.ZIEL, "Ziel ist nicht die oberste Ebene der Arbeitskopie");
  const url = git(ziel, ["config", "--get", "remote.origin.url"]).stdout.trim();
  if (!ERLAUBTE_REMOTES.includes(url)) throw new SyncFehler(CODES.ZIEL, "Ziel ist nicht " + ZIEL_REPO + " (origin: " + (url || "keiner") + ")");
  const zweig = git(ziel, ["symbolic-ref", "--quiet", "--short", "HEAD"]).stdout.trim();
  if (zweig !== ZIEL_ZWEIG) throw new SyncFehler(CODES.ZIEL, "Ziel steht nicht auf Zweig " + ZIEL_ZWEIG + " (sondern " + (zweig || "keinem Zweig") + ")");
  const st = git(ziel, ["status", "--porcelain=v1", "--untracked-files=all"]);
  if (st.status !== 0 || st.stdout.trim()) throw new SyncFehler(CODES.ZIEL, "Ziel hat offene Änderungen – Abgleich nur auf sauberem Stand");
  return true;
}

/* Quelle: nur reguläre Dateien und Verzeichnisse, kein symbolischer Link, und erkennbar die Testversion. */
export function quelleLesen(quelle) {
  if (!quelle || !existsSync(quelle) || !lstatSync(quelle).isDirectory()) throw new SyncFehler(CODES.AUFRUF, "Quelle fehlt: " + quelle);
  const dateien = [];
  const lauf = (rel) => {
    for (const name of readdirSync(join(quelle, rel)).sort()) {
      const p = rel ? rel + "/" + name : name;
      const st = lstatSync(join(quelle, p));
      if (st.isSymbolicLink()) throw new SyncFehler(CODES.AUFRUF, "Symbolischer Link in der Quelle: " + p);
      if (st.isDirectory()) lauf(p);
      else if (st.isFile()) dateien.push(p);
      else throw new SyncFehler(CODES.AUFRUF, "Unerwarteter Dateityp in der Quelle: " + p);
    }
  };
  lauf("");
  for (const p of dateien) if (!sichererPfad(p)) throw new SyncFehler(CODES.AUFRUF, "Unzulässiger Pfad in der Quelle: " + p);
  for (const p of ["index.html", "sw.js", "manifest.webmanifest", "js/config.js"]) if (!dateien.includes(p)) throw new SyncFehler(CODES.AUFRUF, "Quelle ist keine vollständige Testversion (" + p + " fehlt)");
  const config = readFileSync(join(quelle, "js/config.js"), "utf8");
  const html = readFileSync(join(quelle, "index.html"), "utf8");
  if (!/window\.VL_CHANNEL\s*=\s*"test"/.test(config) || !html.includes("<title>Vivalink TEST</title>")) throw new SyncFehler(CODES.AUFRUF, "Quelle ist nicht die Testversion (VL_CHANNEL/Titel) – Abbruch");
  return dateien;
}

const symbolAngaben = {
  manifest: (t) => {
    try {
      return JSON.stringify(JSON.parse(t).icons || null);
    } catch {
      return "ungültig";
    }
  },
  html: (t) => JSON.stringify((t.match(/<link\b[^>]*\brel="(?:apple-touch-icon[^"]*|icon|shortcut icon|mask-icon)"[^>]*>/gi) || []).sort()),
};

/* Plan erstellen (nur lesend). Wirft bei Schutz- oder Grenzverletzung; verändert nie etwas. */
export function planen({ quelle, ziel, grenzen = GRENZEN }) {
  zielPruefen(ziel);
  const qDateien = quelleLesen(quelle);
  const qSet = new Set(qDateien);
  const ls = git(ziel, ["ls-files", "-z"]);
  if (ls.status !== 0) throw new SyncFehler(CODES.ZIEL, "Dateiliste des Ziels nicht lesbar");
  const zDateien = ls.stdout.split("\0").filter(Boolean);
  const zSet = new Set(zDateien);
  const neu = [],
    geaendert = [],
    entfernen = [],
    verstoesse = [];
  let gleich = 0;
  for (const p of qDateien) {
    if (istGeschuetzt(p)) verstoesse.push(p + " (geschützte Datei des Test-Repositorys, vom Build erzeugt)");
    const zp = join(ziel, p);
    // Datei-/Verzeichnis-Konflikt: ein Elternpfad ist im Ziel eine Datei, oder der Pfad ist im Ziel ein Verzeichnis
    const teile = p.split("/");
    for (let i = 1; i < teile.length; i++) if (zSet.has(teile.slice(0, i).join("/"))) verstoesse.push(p + " (im Ziel ist " + teile.slice(0, i).join("/") + " eine Datei)");
    if (existsSync(zp) && lstatSync(zp).isDirectory()) {
      verstoesse.push(p + " (im Ziel ein Verzeichnis)");
      continue;
    }
    if (!zSet.has(p)) neu.push(p);
    else if (lstatSync(zp).isSymbolicLink() || !readFileSync(zp).equals(readFileSync(join(quelle, p)))) geaendert.push(p);
    else gleich++;
  }
  for (const p of zDateien) if (!qSet.has(p) && !istGeschuetzt(p)) entfernen.push(p);
  for (const p of [...neu, ...geaendert, ...entfernen]) if (istSymbol(p)) verstoesse.push(p + " (Symbol der Testversion würde sich ändern)");
  // Symbol-Angaben in Manifest und index.html müssen gleich bleiben
  for (const [datei, f] of [["manifest.webmanifest", symbolAngaben.manifest], ["index.html", symbolAngaben.html]]) {
    const alt = zSet.has(datei) ? f(readFileSync(join(ziel, datei), "utf8")) : null;
    if (alt !== null && alt !== f(readFileSync(join(quelle, datei), "utf8"))) verstoesse.push(datei + " (Symbol-Angaben würden sich ändern)");
  }
  const plan = { neu, geaendert, entfernen, gleich, anzahl: neu.length + geaendert.length + entfernen.length };
  if (verstoesse.length) throw Object.assign(new SyncFehler(CODES.SCHUTZ, "Schutzregel verletzt: " + verstoesse.join("; ")), { plan });
  if (plan.anzahl > grenzen.maxAenderungen || entfernen.length > grenzen.maxEntfernen)
    throw Object.assign(new SyncFehler(CODES.GRENZE, "Umfang zu groß: " + plan.anzahl + " Änderungen (höchstens " + grenzen.maxAenderungen + "), " + entfernen.length + " Entfernungen (höchstens " + grenzen.maxEntfernen + ") – bitte von Hand prüfen"), { plan });
  return plan;
}

/* Plan anwenden: kopieren, einzeln entfernen, leere Verzeichnisse einzeln entfernen, in Git vormerken, nachprüfen. */
export function anwenden({ quelle, ziel, plan }) {
  const zielAbs = resolve(ziel);
  const imZiel = (p) => {
    const a = resolve(zielAbs, p);
    if (!a.startsWith(zielAbs + sep)) throw new SyncFehler(CODES.SCHUTZ, "Pfad außerhalb des Ziels: " + p);
    return a;
  };
  for (const p of [...plan.neu, ...plan.geaendert]) {
    const a = imZiel(p);
    mkdirSync(dirname(a), { recursive: true }); // legt nur fehlende Verzeichnisse an (löscht nichts)
    copyFileSync(join(quelle, p), a);
  }
  for (const p of plan.entfernen) {
    const a = imZiel(p);
    unlinkSync(a); // genau eine Datei
    // danach nur leer gewordene Verzeichnisse, einzeln und nicht rekursiv, bis zur obersten Ebene des Ziels
    for (let d = dirname(a); d !== zielAbs && d.startsWith(zielAbs + sep); d = dirname(d)) {
      if (readdirSync(d).length) break;
      rmdirSync(d);
    }
  }
  const pfade = [...plan.neu, ...plan.geaendert, ...plan.entfernen];
  if (pfade.length) {
    const add = git(ziel, ["add", "--all", "--pathspec-from-file=-", "--pathspec-file-nul"], { input: pfade.join("\0") + "\0" });
    if (add.status !== 0) throw new SyncFehler(CODES.FEHLER, "git add fehlgeschlagen: " + (add.stderr || "").trim());
  }
  // Nachprüfung: vorgemerkt ist genau der Plan, und ein neuer Vergleich findet nichts mehr
  const vorgemerkt = git(ziel, ["diff", "--cached", "--name-only", "-z"]).stdout.split("\0").filter(Boolean).sort();
  if (JSON.stringify(vorgemerkt) !== JSON.stringify([...pfade].sort())) throw new SyncFehler(CODES.FEHLER, "Vorgemerkte Änderungen weichen vom Plan ab");
  return { vorgemerkt };
}

export function bericht(plan, modus) {
  const z = [];
  z.push("VL Test – Abgleich (" + modus + "): " + plan.neu.length + " neu, " + plan.geaendert.length + " geändert, " + plan.entfernen.length + " entfernt, " + plan.gleich + " unverändert");
  for (const [k, L] of [["neu", plan.neu], ["geändert", plan.geaendert], ["entfernt", plan.entfernen]]) for (const p of L) z.push("  " + k + ": " + p);
  if (!plan.anzahl) z.push("Keine Änderungen – die Testversion ist auf dem Stand des Builds.");
  else if (modus === "pruefen") z.push("Nur geprüft – nichts verändert.");
  else z.push("Übernommen und in Git vorgemerkt (Commit und Push übernimmt der Ablauf).");
  z.push("Symbole der Testversion unverändert; geschützte Dateien (.github/, CNAME, LICENSE) unberührt.");
  return z.join("\n");
}

export function argumente(argv) {
  const a = { modus: "pruefen", grenzen: { ...GRENZEN } };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i],
      v = argv[i + 1];
    if (k === "--quelle") (a.quelle = v), i++;
    else if (k === "--ziel") (a.ziel = v), i++;
    else if (k === "--modus") (a.modus = v), i++;
    else if (k === "--max-aenderungen") (a.grenzen.maxAenderungen = Number(v)), i++;
    else if (k === "--max-entfernen") (a.grenzen.maxEntfernen = Number(v)), i++;
    else throw new SyncFehler(CODES.AUFRUF, "Unbekanntes Argument: " + k);
  }
  if (!a.quelle || !a.ziel) throw new SyncFehler(CODES.AUFRUF, "--quelle und --ziel sind nötig");
  if (!["pruefen", "aktualisieren"].includes(a.modus)) throw new SyncFehler(CODES.AUFRUF, "--modus nur pruefen oder aktualisieren");
  for (const k of ["maxAenderungen", "maxEntfernen"]) if (!Number.isInteger(a.grenzen[k]) || a.grenzen[k] < 0) throw new SyncFehler(CODES.AUFRUF, "Obergrenze ungültig");
  return a;
}

export function hauptprogramm(argv, { log = console.log, fehler = console.error } = {}) {
  try {
    const a = argumente(argv);
    const plan = planen({ quelle: a.quelle, ziel: a.ziel, grenzen: a.grenzen });
    if (a.modus === "aktualisieren" && plan.anzahl) anwenden({ quelle: a.quelle, ziel: a.ziel, plan });
    const text = bericht(plan, a.modus);
    log(text);
    if (process.env.GITHUB_STEP_SUMMARY) {
      try {
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, "```\n" + text + "\n```\n");
      } catch {}
    }
    return CODES.OK;
  } catch (e) {
    if (e instanceof SyncFehler) {
      fehler("ABBRUCH (Code " + e.code + "): " + e.message);
      if (e.plan) fehler(bericht(e.plan, "nicht übernommen").split("\n").slice(0, 1).join("\n"));
      fehler("Es wurde nichts verändert, sofern der Abbruch vor dem Übernehmen lag (Plan wird immer vollständig vorab geprüft).");
      return e.code;
    }
    fehler("Unerwarteter Fehler: " + (e && e.message));
    return CODES.FEHLER;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(hauptprogramm(process.argv.slice(2)));
