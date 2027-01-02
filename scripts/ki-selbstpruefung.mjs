// ab 2.62: Selbstprüfung eines KI-Vorschlags vor jedem Testlauf (feste Regeln, keine KI) und Auswahl der betroffenen
// Tests. Anlass: Blindtests 2.60/2.61 – Vorschläge scheiterten erst spät in teuren Testläufen an Dingen, die ein
// Prüfer sofort sieht (Debug-Ausgaben, entfernte Prüfungen, Auslassungen „… unverändert“, Änderungen außerhalb der
// Diagnose), und die gewählten Tests deckten Aufrufer der geänderten Funktion nicht ab.
// Grundsätze:
//   - blockierend nur bei eindeutigen Mängeln, die nie zu einer guten Korrektur gehören; alles andere ist ein Hinweis;
//   - die Rückmeldung an die KI nennt nur Mängel ihres eigenen Vorschlags – nie Abnahmetests oder deren Erwartungen;
//   - Abnahmetests einer Übung (sichtbare bestehende Dateien) werden NIE als „betroffene Tests“ ausgewählt, damit ihre
//     Ausgabe nicht über die Rückmeldung zur KI gelangt.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { vorschlagLesen } from "./ki-korrektur.mjs";

export const SP_MAX_ZEILEN = 160; // geänderte Zeilen ab hier: Hinweis „großer Umfang“
const zaehl = (L, re) => L.filter((z) => re.test(z)).length;
const vorkommen = (L, re) => L.reduce((n, z) => n + (z.match(new RegExp(re.source, "g")) || []).length, 0); // je Zeile mehrfach möglich
const plusZ = (d) => d.hunks.flatMap((h) => h.zeilen.filter((z) => z.startsWith("+")).map((z) => z.slice(1)));
const minusZ = (d) => d.hunks.flatMap((h) => h.zeilen.filter((z) => z.startsWith("-")).map((z) => z.slice(1)));

export function selbstpruefung(diffText, { diagnose = [], maxZeilen = SP_MAX_ZEILEN } = {}) {
  const D = vorschlagLesen(diffText);
  const block = [],
    hinweise = [];
  let umfang = 0;
  for (const d of D) {
    const P = plusZ(d),
      M = minusZ(d);
    umfang += P.length + M.length;
    const code = /^(js|server)\/.*\.m?js$/.test(d.datei);
    const test = /^tests\/.*\.spec\.mjs$/.test(d.datei);
    if (code && zaehl(P, /\bconsole\.(log|debug)\(/)) block.push(d.datei + ": Debug-Ausgabe (console.log/debug) hinzugefügt");
    if ((code || test) && zaehl(P, /^\s*debugger\s*;?\s*$/)) block.push(d.datei + ": „debugger“ hinzugefügt");
    if (test && zaehl(P, /\b(test|it|describe)\.only\(/)) block.push(d.datei + ": „.only“ hinzugefügt – würde alle anderen Tests der Datei auslassen");
    if (test && zaehl(P, /\b(test|it|describe)\.(skip|fixme)\(/)) block.push(d.datei + ": Test übersprungen (skip/fixme) – Tests dürfen nie abgeschwächt werden");
    if (test && vorkommen(M, /\bexpect\(/) > vorkommen(P, /\bexpect\(/)) block.push(d.datei + ": Prüfungen (expect) entfernt – bestehende Tests dürfen nur ergänzt werden");
    if (test && vorkommen(M, /^\s*test\(/) > vorkommen(P, /^\s*test\(/)) block.push(d.datei + ": Test entfernt");
    if ((code || test) && zaehl(P, /^\s*(\/\/|\/\*|\*)\s*(\.\.\.|…)|\b(rest|übrige[rn]?|remaining)\b.{0,20}\b(unverändert|unchanged|wie bisher)\b/i))
      block.push(d.datei + ": Auslassung statt Code („… unverändert“) – der Vorschlag muss vollständig sein");
    if ((code || test) && zaehl(P, /\b(TODO|FIXME|XXX)\b/)) hinweise.push(d.datei + ": TODO/FIXME im neuen Code");
    if (diagnose.length && code && !diagnose.includes(d.datei)) hinweise.push(d.datei + ": Änderung außerhalb der diagnostizierten Dateien");
  }
  if (umfang > maxZeilen) hinweise.push("großer Umfang: " + umfang + " geänderte Zeilen (über " + maxZeilen + ") – kleinere Korrektur prüfen");
  return { ok: !block.length, block, hinweise, umfang };
}

/* Name der umgebenden Funktion bzw. Konstante einer Zeile (1-basiert) im Ausgangsstand */
const DEF_RE = /^(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/;
function umgebend(zeilen, nr) {
  for (let i = Math.min(nr, zeilen.length) - 1; i >= 0; i--) {
    const m = DEF_RE.exec(zeilen[i]);
    if (m) return m[1] || m[2];
  }
  return null;
}
/* Geänderte Funktionen (Ausgangsstand) eines Vorschlags: je Abschnitt die Zeilen mit „-“ bzw. die Einfügestelle von „+“ */
export function geaenderteFunktionen(cwd, diffText) {
  const N = new Set();
  for (const d of vorschlagLesen(diffText)) {
    if (!/^(js|server)\/.*\.m?js$/.test(d.datei) || d.art === "neu" || !existsSync(join(cwd, d.datei))) continue;
    const Z = readFileSync(join(cwd, d.datei), "utf8").split("\n");
    for (const h of d.hunks) {
      let alt = h.a;
      for (const z of h.zeilen) {
        if (z.startsWith("+")) {
          const n = umgebend(Z, Math.max(1, alt - 1));
          if (n) N.add(n);
          continue;
        }
        if (z.startsWith("-")) {
          const n = umgebend(Z, alt);
          if (n) N.add(n);
        }
        alt++;
      }
    }
  }
  return [...N].filter((n) => n.length >= 4); // sehr kurze Namen (i, e, r …) treffen zufällig
}
/* Testdateien, die eine geänderte Funktion beim Namen aufrufen – ohne Abnahmetests, ohne bereits gewählte; die meisten Treffer zuerst */
export function betroffeneTests(cwd, diffText, { ausschliessen = [], vorhanden = [], max = 4 } = {}) {
  const namen = geaenderteFunktionen(cwd, diffText);
  if (!namen.length || !existsSync(join(cwd, "tests"))) return { namen, tests: [] };
  const raus = new Set([...ausschliessen, ...vorhanden]);
  const re = new RegExp("\\b(" + namen.map((n) => n.replace(/\$/g, "\\$")).join("|") + ")\\b", "g");
  const T = [];
  for (const f of readdirSync(join(cwd, "tests"))) {
    const datei = "tests/" + f;
    if (!/\.spec\.mjs$/.test(f) || /^ki-abnahme-/.test(f) || raus.has(datei)) continue;
    const n = (readFileSync(join(cwd, datei), "utf8").match(re) || []).length;
    if (n) T.push({ datei, n });
  }
  T.sort((a, b) => b.n - a.n || a.datei.localeCompare(b.datei));
  return { namen, tests: T.slice(0, max).map((x) => x.datei) };
}
