// ab 2.64: Folgeänderungen eines KI-Vorschlags über mehrere Dateien erkennen (feste Regeln, keine KI).
// Anlass: Die App besteht aus vielen Skripten im gemeinsamen Gültigkeitsbereich (index.html lädt sie nacheinander), der
// Agent aus ES-Modulen. Ändert ein Vorschlag den Namen oder die Pflichtparameter einer Funktion, brechen Aufrufer in
// ANDEREN Dateien – das sah bisher erst ein später, teurer Testlauf (oder gar keiner, wenn die Tests den Aufrufer nicht
// abdecken). Diese Prüfung kostet keinen KI-Aufruf und nennt der KI genau die Stellen, die sie mitändern muss.
// Grundsätze:
//   - blockierend nur, was sicher bricht: Funktion entfernt/umbenannt, aber an unveränderten Stellen weiter aufgerufen;
//   - mehr Pflichtparameter als Aufrufer übergeben → Hinweis mit Fundstellen (Aufrufe können absichtlich weniger übergeben);
//   - Testdateien und Übungsdateien werden nie durchsucht (Abnahmetests bleiben unsichtbar), nur js/ und server/.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { vorschlagLesen } from "./ki-korrektur.mjs";

const CODE_RE = /^(js|server)\/[\w.-]+\.m?js$/;
const DEF_RES = [
  /^\s*(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?\(([^)]*)\)\s*=>/,
  /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?function\s*\*?\s*\w*\s*\(([^)]*)\)/,
];
export function definition(zeile) {
  for (const re of DEF_RES) {
    const m = re.exec(zeile);
    if (m) return { name: m[1], pflicht: pflichtParameter(m[2]) };
  }
  return null;
}
/* Pflichtparameter: ohne Vorgabewert, kein Rest-Parameter, kein Objekt-/Feldmuster mit Vorgabe */
export function pflichtParameter(liste) {
  const P = teilen(liste);
  let n = 0;
  for (const p of P) {
    if (!p || p.startsWith("...") || /=/.test(p)) break;
    n++;
  }
  return n;
}
/* Kommagetrennte Liste auf oberster Klammerebene teilen */
function teilen(s) {
  const out = [];
  let tiefe = 0,
    akt = "",
    str = null;
  for (const c of String(s)) {
    if (str) {
      akt += c;
      if (c === str) str = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") str = c;
    if ("([{".includes(c)) tiefe++;
    if (")]}".includes(c)) tiefe--;
    if (c === "," && tiefe === 0) {
      out.push(akt.trim());
      akt = "";
    } else akt += c;
  }
  if (akt.trim()) out.push(akt.trim());
  return out;
}
/* Anzahl der Argumente eines Aufrufs name( … ) in einer Zeile (null, wenn die Klammer nicht in derselben Zeile schließt) */
export function argumente(zeile, name) {
  const i = zeile.search(new RegExp("(?<![\\w$.])" + name.replace(/\$/g, "\\$") + "\\s*\\("));
  if (i < 0) return null;
  const start = zeile.indexOf("(", i) + 1;
  let tiefe = 1,
    j = start;
  for (; j < zeile.length && tiefe; j++) {
    if (zeile[j] === "(") tiefe++;
    if (zeile[j] === ")") tiefe--;
  }
  if (tiefe) return null;
  const innen = zeile.slice(start, j - 1).trim();
  if (/\.\.\./.test(innen)) return null; // Spread: Anzahl unbekannt
  return innen ? teilen(innen).length : 0;
}

function codeDateien(cwd) {
  const L = [];
  for (const d of ["js", "server"]) {
    if (!existsSync(join(cwd, d))) continue;
    for (const f of readdirSync(join(cwd, d))) if (/\.m?js$/.test(f)) L.push(d + "/" + f);
  }
  return L;
}

/* Änderungen an Definitionen im Vorschlag: entfernt/umbenannt oder mehr Pflichtparameter */
export function definitionsAenderungen(diffText) {
  const alt = new Map(),
    neu = new Map();
  for (const d of vorschlagLesen(diffText)) {
    if (!CODE_RE.test(d.datei)) continue;
    for (const h of d.hunks)
      for (const z of h.zeilen) {
        const def = definition(z.slice(1));
        if (!def) continue;
        if (z.startsWith("-")) alt.set(def.name, { ...def, datei: d.datei });
        if (z.startsWith("+")) neu.set(def.name, { ...def, datei: d.datei });
      }
  }
  const A = [];
  for (const [name, a] of alt) {
    const n = neu.get(name);
    if (!n) A.push({ name, art: "entfernt", datei: a.datei });
    else if (n.pflicht > a.pflicht) A.push({ name, art: "parameter", datei: a.datei, alt: a.pflicht, neu: n.pflicht });
  }
  return A;
}

/* Zeilen (1-basiert) einer Datei, die der Vorschlag ändert oder entfernt */
function geaenderteZeilen(diffText) {
  const M = new Map();
  for (const d of vorschlagLesen(diffText)) {
    const S = M.get(d.datei) || new Set();
    for (const h of d.hunks) {
      let alt = h.a;
      for (const z of h.zeilen) {
        if (z.startsWith("+")) continue;
        if (z.startsWith("-")) S.add(alt);
        alt++;
      }
    }
    M.set(d.datei, S);
  }
  return M;
}

export function folgeaenderungen(cwd, diffText, { max = 8 } = {}) {
  const A = definitionsAenderungen(diffText);
  const block = [],
    hinweise = [],
    stellen = [];
  if (!A.length) return { ok: true, block, hinweise, stellen, aenderungen: A };
  const G = geaenderteZeilen(diffText);
  // im Vorschlag neu hinzugefügte Definitionen gleichen Namens (z. B. verschoben in andere Datei) heben „entfernt“ auf
  const neuDef = new Set();
  for (const d of vorschlagLesen(diffText)) for (const h of d.hunks) for (const z of h.zeilen) if (z.startsWith("+")) (definition(z.slice(1)) || {}).name && neuDef.add(definition(z.slice(1)).name);
  for (const a of A) {
    if (a.art === "entfernt" && neuDef.has(a.name)) continue;
    const re = new RegExp("(?<![\\w$.])" + a.name.replace(/\$/g, "\\$") + "\\s*\\(");
    const offen = [];
    for (const f of codeDateien(cwd)) {
      const Z = readFileSync(join(cwd, f), "utf8").split("\n");
      const S = G.get(f) || new Set();
      Z.forEach((z, i) => {
        if (!re.test(z) || definition(z) || S.has(i + 1) || /^\s*(\/\/|\*)/.test(z)) return;
        if (a.art === "parameter") {
          const n = argumente(z, a.name);
          if (n === null || n >= a.neu) return;
          offen.push({ datei: f, zeile: i + 1, n });
        } else offen.push({ datei: f, zeile: i + 1 });
      });
    }
    if (!offen.length) continue;
    const orte = offen.slice(0, max).map((o) => o.datei + ":" + o.zeile + (o.n !== undefined ? " (" + o.n + " Argument" + (o.n === 1 ? "" : "e") + ")" : "")).join(", ") + (offen.length > max ? " und " + (offen.length - max) + " weitere" : "");
    stellen.push(...offen.map((o) => ({ ...o, name: a.name, art: a.art })));
    if (a.art === "entfernt") block.push("Funktion „" + a.name + "“ entfernt oder umbenannt, wird aber weiter aufgerufen: " + orte + " – diese Stellen mitändern oder den Namen behalten");
    else hinweise.push("„" + a.name + "“ verlangt jetzt " + a.neu + " statt " + a.alt + " Pflichtparameter; Aufrufe mit weniger Argumenten: " + orte + " – mitändern oder Vorgabewert setzen");
  }
  return { ok: !block.length, block, hinweise, stellen, aenderungen: A };
}
