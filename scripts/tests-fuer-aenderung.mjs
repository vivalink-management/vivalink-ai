#!/usr/bin/env node
/* Gezielte Testauswahl für eine Änderung (ab 2.64, §9 Ressourcen): schnelle Rückmeldung während der Arbeit, ohne jedes
   Mal alle ~2500 Tests laufen zu lassen. Ersetzt NICHT die Pflichtprüfung: vor jedem Commit für einen Pull Request läuft
   weiterhin `npm run test:local`, in GitHub Actions zusätzlich WebKit. Bei Kerndateien (Synchronisierung, Tresor,
   Speicher, Service Worker, Versionsstellen, Testkonfiguration, Abläufe) wird die vollständige Prüfung verlangt.

   Vorgehen (deterministisch, ohne KI, ohne Netz):
   1. Geänderte Dateien und – je Programmdatei – die Funktionen, deren Rumpf in geänderten Zeilen liegt.
   2. Tests, die die Datei nennen oder eine dieser Funktionen (bzw. die Datei als Modul) verwenden.
   3. Tests, die selbst geändert wurden. Darstellung (CSS, Ansichten mit HTML) → zusätzlich die Layoutprüfung.
   Ausgabe: Projekte (node bzw. Browser) und der fertige Befehl.

   Aufruf: node scripts/tests-fuer-aenderung.mjs [basis]   (Standard: Vergleich mit origin/main, inkl. Arbeitskopie) */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DEF_RE = /^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]{3,})\s*\(|^(?:export\s+)?const\s+([A-Za-z_$][\w$]{3,})\s*=/;
/* Änderungen hier betreffen alles: dafür ist die vollständige Prüfung Pflicht */
export const VOLL_RE = /^(js\/(sync|vault|crypto|storage|core|migrat)[\w-]*\.js|server\/(sync|vault)-core\.mjs|server\/d1-store\.mjs|sw\.js|index\.html|manifest[\w.-]*|package(-lock)?\.json|playwright\.config\.mjs|tests\/helpers\.mjs|\.github\/workflows\/[\w.-]+)$/;
const PROG_RE = /^(js\/[\w.-]+\.js|server\/[\w.-]+\.mjs|scripts\/[\w.-]+\.mjs)$/;
const NUR_DOKU_RE = /^(docs\/|CHANGELOG|README|CLAUDE\.md|[\w.-]+\.md$)/;

export function geaenderteDateien(root, basis = "origin/main") {
  const g = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" });
  const mb = g("merge-base", basis, "HEAD").trim();
  const namen = new Set([...g("diff", "--name-only", mb).split("\n"), ...g("ls-files", "--others", "--exclude-standard").split("\n")].map((x) => x.trim()).filter(Boolean));
  return { basis: mb, dateien: [...namen].sort(), diff: g("diff", "-U0", mb) };
}

/* geänderte Zeilennummern (neue Fassung) je Datei aus einem Diff mit -U0 */
export function geaenderteZeilen(diffText) {
  const Z = {};
  let f = null;
  for (const z of String(diffText).split("\n")) {
    const m = /^\+\+\+ b\/(.+)$/.exec(z);
    if (m) {
      f = m[1];
      Z[f] = Z[f] || [];
      continue;
    }
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(z);
    if (h && f) {
      const a = Number(h[1]),
        n = h[2] == null ? 1 : Number(h[2]);
      for (let i = 0; i < Math.max(1, n); i++) Z[f].push(a + i);
    }
  }
  return Z;
}

/* Funktion (bzw. Konstante), in deren Bereich eine Zeile liegt: nächste Definition oberhalb (oberste Ebene) */
export function betroffeneNamen(text, zeilen) {
  const L = String(text).split("\n");
  const defs = [];
  L.forEach((z, i) => {
    const m = DEF_RE.exec(z);
    if (m) defs.push({ name: m[1] || m[2], zeile: i + 1 });
  });
  const N = new Set();
  for (const nr of zeilen) {
    let d = null;
    for (const x of defs) if (x.zeile <= nr) d = x;
    if (d) N.add(d.name);
  }
  return [...N];
}

export function testsFuerAenderung(root, dateien, zeilen = {}) {
  const tests = readdirSync(join(root, "tests")).filter((x) => /\.spec\.mjs$/.test(x));
  const T = Object.fromEntries(tests.map((f) => [f, readFileSync(join(root, "tests", f), "utf8")]));
  const voll = dateien.filter((f) => VOLL_RE.test(f));
  const gruende = {};
  const add = (t, g) => ((gruende["tests/" + t] = gruende["tests/" + t] || new Set()).add(g));
  let layout = false;
  for (const f of dateien) {
    if (/^tests\/[\w.-]+\.spec\.mjs$/.test(f) && existsSync(join(root, f))) add(f.slice(6), "Test geändert");
    if (/\.css$/.test(f)) layout = true;
    if (!PROG_RE.test(f) || !existsSync(join(root, f))) continue;
    const text = readFileSync(join(root, f), "utf8");
    const namen = betroffeneNamen(text, zeilen[f] || []).filter((n) => n.length >= 5);
    const modul = f.split("/").pop();
    // geänderte Zeilen mit HTML-Bausteinen in App-Dateien → Darstellung betroffen
    const L = text.split("\n");
    if (/^js\//.test(f) && (zeilen[f] || []).some((nr) => /<(div|p|details|summary|button|h\d|span|ul|li|table|tr|td)\b/.test(L[nr - 1] || ""))) layout = true;
    // alle Namen des Moduls: ein Test, der mindestens zwei davon verwendet, prüft dieses Modul (auch über die Oberfläche)
    const alle = [...new Set(L.map((z) => DEF_RE.exec(z)).filter(Boolean).map((m) => m[1] || m[2]))].filter((n) => n.length >= 6);
    for (const [t, inhalt] of Object.entries(T)) {
      if (inhalt.includes(f) || (/^(server|scripts)\//.test(f) && inhalt.includes(modul))) add(t, "nennt " + f);
      const mod = alle.filter((x) => inhalt.includes(x));
      if (mod.length >= 2) add(t, "prüft Modul " + modul + " (" + mod.slice(0, 2).join(", ") + ")");
      const n = namen.filter((x) => new RegExp("\\b" + x.replace(/\$/g, "\\$") + "\\b").test(inhalt));
      if (n.length) add(t, "nutzt " + n.slice(0, 3).join(", "));
    }
  }
  if (layout && T["layout.spec.mjs"]) add("layout.spec.mjs", "Darstellung geändert");
  const nurDoku = dateien.length > 0 && dateien.every((f) => NUR_DOKU_RE.test(f));
  return { voll, nurDoku, tests: Object.keys(gruende).sort(), gruende: Object.fromEntries(Object.entries(gruende).map(([k, v]) => [k, [...v]])) };
}

/* Projekte je Test: Node-Tests laut playwright.config.mjs (NUR_NODE), sonst iPhone und iPad (Desktop läuft in der Pflichtprüfung) */
export function befehl(root, auswahl) {
  const cfg = readFileSync(join(root, "playwright.config.mjs"), "utf8");
  const m = /const NUR_NODE = \[([^\]]*)\]/.exec(cfg);
  const nur = new Set(m ? [...m[1].matchAll(/"([\w-]+)"/g)].map((x) => x[1]) : []);
  const node = auswahl.tests.filter((t) => nur.has(t.replace(/^tests\//, "").replace(/\.spec\.mjs$/, "")));
  const browser = auswahl.tests.filter((t) => !node.includes(t));
  const B = [];
  if (node.length) B.push("npx playwright test " + node.join(" ") + " --project=node");
  if (browser.length) B.push("npx playwright test " + browser.join(" ") + " --project=chromium-iphone --project=chromium-ipad");
  return { node, browser, befehle: B };
}

if (import.meta.url === "file://" + process.argv[1]) {
  const root = process.cwd();
  const { basis, dateien, diff } = geaenderteDateien(root, process.argv[2] || "origin/main");
  const A = testsFuerAenderung(root, dateien, geaenderteZeilen(diff));
  const B = befehl(root, A);
  console.log("Basis " + basis.slice(0, 7) + ", " + dateien.length + " geänderte Datei(en).");
  if (A.nurDoku) console.log("Nur Dokumentation geändert – keine Programmtests nötig (check:sensitive bleibt Pflicht).");
  for (const t of A.tests) console.log("  " + t + " – " + A.gruende[t].join("; "));
  if (A.voll.length) console.log("\nVOLLSTÄNDIGE PRÜFUNG NÖTIG (Kerndateien: " + A.voll.join(", ") + "): npm run test:local");
  console.log("\n" + (B.befehle.join("\n") || "(keine gezielten Tests gefunden – vollständige Prüfung laufen lassen)"));
  console.log("\nVor dem Pull Request bleibt `npm run test:local` Pflicht; diese Auswahl ist nur die schnelle Zwischenprüfung.");
}
