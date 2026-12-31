// ab 2.64: Folgeänderungen eines KI-Vorschlags über mehrere Dateien erkennen (feste Regeln, keine KI).
// Anlass: Die App besteht aus vielen Skripten im gemeinsamen Gültigkeitsbereich (index.html lädt sie nacheinander), der
// Agent aus ES-Modulen. Ändert ein Vorschlag den Namen oder die Pflichtparameter einer Funktion, brechen Aufrufer in
// ANDEREN Dateien – das sah bisher erst ein später, teurer Testlauf (oder gar keiner, wenn die Tests den Aufrufer nicht
// abdecken). Diese Prüfung kostet keinen KI-Aufruf und nennt der KI genau die Stellen, die sie mitändern muss.
// Grundsätze:
//   - blockierend nur, was sicher bricht: Funktion entfernt/umbenannt, aber an unveränderten Stellen weiter aufgerufen;
//   - mehr Pflichtparameter als Aufrufer übergeben → Hinweis mit Fundstellen (Aufrufe können absichtlich weniger übergeben);
//   - Testdateien und Übungsdateien werden nie durchsucht (Abnahmetests bleiben unsichtbar), nur js/ und server/.
// ab 2.65: Der Vorschlag wird im Speicher angewendet und der Stand NACH der Änderung ganzheitlich geprüft (nicht nur die
// Zeilen des Vorschlags). Dadurch auch erkannt: mehrzeilige Parameterlisten und Aufrufe, geänderte Parameterzeilen ohne
// Kopfzeile im Vorschlag, entfernte Exporte eines Moduls, die andere Module importieren (bricht beim Laden), entfernte
// globale Werte der App, Aufrufe über Import-Aliase und Namensräume. Gültigkeitsbereiche: nicht exportierte Funktionen
// eines Moduls nur im Modul selbst; Dateien mit eigener Definition gleichen Namens zählen nicht als Aufrufer.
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
  // ab 2.65: ganzheitlich; nur wenn der Vorschlag sich im Speicher nicht anwenden lässt, die zeilenbasierte Prüfung
  const g = folgeaenderungenGanz(cwd, diffText, { max });
  if (!g.unklar.length) return g;
  const z = folgeaenderungenZeilen(cwd, diffText, { max });
  return { ok: g.ok && z.ok, block: [...g.block, ...z.block], hinweise: [...g.hinweise, ...z.hinweise], stellen: [...g.stellen, ...z.stellen], aenderungen: [...g.aenderungen, ...z.aenderungen], unklar: g.unklar };
}
/* bis 2.64: zeilenbasierte Prüfung (Rückfall) */
export function folgeaenderungenZeilen(cwd, diffText, { max = 8 } = {}) {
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


/* ===================== ab 2.65: ganzheitliche Prüfung des Stands nach dem Vorschlag ===================== */

/* Kommentare durch Leerzeichen ersetzen (Zeilenumbrüche bleiben, Positionen bleiben gleich); Zeichenketten bleiben
   erhalten, weil die App Funktionen auch aus HTML-Zeichenketten aufruft (onclick="…"). */
export function ohneKommentare(t) {
  let o = "",
    str = null;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (str) {
      o += c;
      if (c === "\\") {
        o += t[++i] || "";
        continue;
      }
      if (c === str) str = null;
      continue;
    }
    if (c === "/" && t[i + 1] === "/") {
      while (i < t.length && t[i] !== "\n") (o += " "), i++;
      o += t[i] || "";
      continue;
    }
    if (c === "/" && t[i + 1] === "*") {
      const e = t.indexOf("*/", i + 2);
      const ende = e < 0 ? t.length : e + 2;
      o += t.slice(i, ende).replace(/[^\n]/g, " ");
      i = ende - 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") str = c;
    o += c;
  }
  return o;
}
/* Inhalt einer Klammer ab Position i (t[i] === "("), auch über Zeilen; null, wenn sie nicht schließt */
export function klammerInhalt(t, i) {
  let tiefe = 0,
    str = null;
  for (let j = i; j < t.length; j++) {
    const c = t[j];
    if (str) {
      if (c === "\\") j++;
      else if (c === str) str = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") str = c;
    else if ("([{".includes(c)) tiefe++;
    else if (")]}".includes(c) && --tiefe === 0) return { inhalt: t.slice(i + 1, j), ende: j };
  }
  return null;
}
const zeileVon = (t, i) => t.slice(0, i).split("\n").length;
const esc = (n) => n.replace(/\$/g, "\\$");

/* Funktionen und oberste Werte einer Datei. art: "funktion" | "wert"; oben: ohne Einrückung (Datei-Ebene) */
export function definitionenIn(text) {
  const t = ohneKommentare(String(text || ""));
  const D = new Map();
  const setze = (name, d) => D.has(name) || D.set(name, d);
  let m;
  const fn = /(^|\n)([ \t]*)(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/g;
  while ((m = fn.exec(t))) {
    const k = klammerInhalt(t, fn.lastIndex - 1);
    if (k) setze(m[3], { art: "funktion", pflicht: pflichtParameter(k.inhalt.replace(/\s+/g, " ")), zeile: zeileVon(t, m.index + m[1].length), oben: !m[2] });
  }
  const pf = /(^|\n)([ \t]*)(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(async\s+)?(?:function\s*\*?\s*[\w$]*\s*)?\(/g;
  while ((m = pf.exec(t))) {
    const k = klammerInhalt(t, pf.lastIndex - 1);
    if (!k) continue;
    const istFn = /function/.test(m[0]) || /^\s*=>/.test(t.slice(k.ende + 1));
    if (istFn) setze(m[3], { art: "funktion", pflicht: pflichtParameter(k.inhalt.replace(/\s+/g, " ")), zeile: zeileVon(t, m.index + m[1].length), oben: !m[2] });
  }
  const ein = /(^|\n)([ \t]*)(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?[A-Za-z_$][\w$]*\s*=>/g;
  while ((m = ein.exec(t))) setze(m[3], { art: "funktion", pflicht: 1, zeile: zeileVon(t, m.index + m[1].length), oben: !m[2] });
  const wert = /(^|\n)(?:export\s+)?(?:const|let|var|class)\s+([A-Za-z_$][\w$]*)/g;
  while ((m = wert.exec(t))) setze(m[2], { art: "wert", zeile: zeileVon(t, m.index + m[1].length), oben: true });
  return D;
}
/* Exportierte Namen eines Moduls (export function/const/let/var/class, export { a, b as c }) */
export function exporteIn(text) {
  const t = ohneKommentare(String(text || ""));
  const E = new Set();
  let m;
  const re = /(^|\n)\s*export\s+(?:async\s+)?(?:function\s*\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g;
  while ((m = re.exec(t))) E.add(m[2]);
  const li = /(^|\n)\s*export\s*\{([^}]*)\}/g;
  while ((m = li.exec(t))) for (const x of m[2].split(",")) {
    const n = x.trim().split(/\s+as\s+/).pop().trim();
    if (n) E.add(n);
  }
  return E;
}
/* Importe eines Moduls: [{ quelle, name, lokal, zeile, ns }] */
export function importeIn(text) {
  const t = ohneKommentare(String(text || ""));
  const I = [];
  let m;
  const re = /(^|\n)\s*import\s+(?:([A-Za-z_$][\w$]*)\s*,?\s*)?(?:\{([^}]*)\}|\*\s+as\s+([A-Za-z_$][\w$]*))?\s*from\s*["']([^"']+)["']/g;
  while ((m = re.exec(t))) {
    const zeile = zeileVon(t, m.index + m[1].length);
    if (m[3])
      for (const x of m[3].split(",")) {
        const [name, lokal] = x.trim().split(/\s+as\s+/).map((y) => y && y.trim());
        if (name) I.push({ quelle: m[5], name, lokal: lokal || name, zeile });
      }
    if (m[4]) I.push({ quelle: m[5], name: "*", lokal: m[4], zeile, ns: true });
  }
  return I;
}
/* Relativen Import auflösen: von server/a.mjs "./b.mjs" → server/b.mjs; "../js/x.js" → js/x.js */
function aufloesen(von, quelle) {
  if (!quelle.startsWith(".")) return null;
  const teile = von.split("/").slice(0, -1);
  for (const s of quelle.split("/")) {
    if (s === "." || s === "") continue;
    if (s === "..") teile.pop();
    else teile.push(s);
  }
  return teile.join("/");
}
/* Vorschlag im Speicher auf einen Dateitext anwenden; null, wenn der Kontext nicht passt (dann alte Prüfung) */
export function inSpeicherAnwenden(alt, hunks) {
  const A = alt === null ? [] : String(alt).split("\n");
  const N = [];
  let pos = 0;
  for (const h of hunks) {
    const start = Math.max(0, h.a - (h.a > 0 ? 1 : 0));
    if (start < pos) return null;
    while (pos < start) N.push(A[pos++]);
    for (const z of h.zeilen) {
      if (z.startsWith("\\")) continue;
      const inh = z.slice(1);
      if (z.startsWith("+")) N.push(inh);
      else {
        if (A[pos] !== inh) return null;
        if (z.startsWith(" ")) N.push(inh);
        pos++;
      }
    }
  }
  while (pos < A.length) N.push(A[pos++]);
  return N.join("\n");
}
/* Aufrufe von name im Text: [{ zeile, n }] (n = Argumente, null = unbekannt, z. B. Spread); Definitionen und
   Methodendefinitionen zählen nicht */
export function aufrufeIn(text, name, { ns = null } = {}) {
  const t = ohneKommentare(String(text || ""));
  const re = new RegExp((ns ? "(?<![\\w$.])" + esc(ns) + "\\s*\\.\\s*" : "(?<![\\w$.])") + esc(name) + "\\s*\\(", "g");
  const R = [];
  let m;
  while ((m = re.exec(t))) {
    const vor = t.slice(Math.max(0, m.index - 40), m.index);
    if (!ns && /(function\s*\*?\s*|\b(?:get|set|static|async)\s+)$/.test(vor)) continue;
    const k = klammerInhalt(t, re.lastIndex - 1);
    if (k && /^\s*\{/.test(t.slice(k.ende + 1)) && /(^|[\n;{}]\s*)$/.test(vor)) continue; // Methodendefinition name(a) {
    let n = null;
    if (k) {
      const innen = k.inhalt.trim();
      n = /\.\.\./.test(innen) ? null : innen ? teilen(innen.replace(/\s+/g, " ")).length : 0;
    }
    R.push({ zeile: zeileVon(t, m.index), n });
  }
  return R;
}

/* Stand vor und nach dem Vorschlag für alle Programmdateien (nur js/ und server/) */
export function staende(cwd, diffText) {
  const vor = new Map(),
    nach = new Map(),
    unklar = [];
  for (const f of codeDateien(cwd)) {
    const t = readFileSync(join(cwd, f), "utf8");
    vor.set(f, t);
    nach.set(f, t);
  }
  // mehrere Abschnitte derselben Datei (auch in getrennten „diff --git“-Blöcken) gemeinsam auf den Ausgangsstand anwenden
  const je = new Map();
  for (const d of vorschlagLesen(diffText)) {
    if (!CODE_RE.test(d.datei)) continue;
    const x = je.get(d.datei) || { loeschen: false, hunks: [] };
    if (d.art === "loeschen") x.loeschen = true;
    x.hunks.push(...d.hunks);
    je.set(d.datei, x);
  }
  for (const [f, x] of je) {
    if (x.loeschen) {
      nach.delete(f);
      continue;
    }
    const neu = inSpeicherAnwenden(vor.has(f) ? vor.get(f) : null, [...x.hunks].sort((a, b) => a.a - b.a));
    if (neu === null) unklar.push(f);
    else nach.set(f, neu);
  }
  return { vor, nach, unklar };
}

/* Hauptprüfung ab 2.65 */
export function folgeaenderungenGanz(cwd, diffText, { max = 8 } = {}) {
  const { vor, nach, unklar } = staende(cwd, diffText);
  const geaendert = [...new Set(vorschlagLesen(diffText).map((d) => d.datei).filter((f) => CODE_RE.test(f)))].filter((f) => !unklar.includes(f));
  // Module: .mjs, alles unter server/ (auch der Einstieg agent-worker.js) und jede Datei mit eigenem import/export;
  // App-Skripte unter js/ teilen sich den globalen Gültigkeitsbereich (index.html)
  const istModul = (f) => f.endsWith(".mjs") || f.startsWith("server/") || /(^|\n)\s*(import\s[^(]|export\s)/.test(vor.get(f) || nach.get(f) || "");
  const defsNach = new Map([...nach].map(([f, t]) => [f, definitionenIn(t)]));
  const exNach = new Map([...nach].filter(([f]) => istModul(f)).map(([f, t]) => [f, exporteIn(t)]));
  const globalNach = new Set();
  for (const [f, D] of defsNach) if (!istModul(f)) for (const [n, d] of D) if (d.oben) globalNach.add(n);
  const A = [],
    block = [],
    hinweise = [],
    stellen = [];
  const melde = (a, alle) => {
    // je Zeile eine Fundstelle (zwei Aufrufe in einer Zeile sind eine Stelle zum Mitändern)
    const offen = alle.filter((o, i) => alle.findIndex((x) => x.datei === o.datei && x.zeile === o.zeile) === i);
    if (!offen.length) return;
    const orte = offen.slice(0, max).map((o) => o.datei + ":" + o.zeile + (o.n !== undefined && o.n !== null ? " (" + o.n + " Argument" + (o.n === 1 ? "" : "e") + ")" : "")).join(", ") + (offen.length > max ? " und " + (offen.length - max) + " weitere" : "");
    stellen.push(...offen.map((o) => ({ ...o, name: a.name, art: a.art })));
    if (a.art === "entfernt") block.push("Funktion „" + a.name + "“ entfernt oder umbenannt, wird aber weiter aufgerufen: " + orte + " – diese Stellen mitändern oder den Namen behalten");
    else if (a.art === "import") block.push("Export „" + a.name + "“ aus " + a.datei + " entfernt, wird aber importiert: " + orte + " – das Modul lädt sonst nicht; Import mitändern oder Export behalten");
    else if (a.art === "wert") block.push("Globaler Wert „" + a.name + "“ entfernt, wird aber weiter verwendet: " + orte + " – mitändern oder behalten");
    else hinweise.push("„" + a.name + "“ verlangt jetzt " + a.neu + " statt " + a.alt + " Pflichtparameter; Aufrufe mit weniger Argumenten: " + orte + " – mitändern oder Vorgabewert setzen");
  };
  for (const f of geaendert) {
    const alt = definitionenIn(vor.get(f) || ""),
      neu = defsNach.get(f) || new Map();
    const modul = istModul(f);
    const exAlt = modul ? exporteIn(vor.get(f) || "") : null,
      exNeu = modul ? exNach.get(f) || new Set() : null;
    // Aufrufer bestimmen: Modul → eigene Datei + Importeure (mit Alias/Namensraum); App-Skript → alle Programmdateien
    const importeure = [];
    if (modul) for (const [g, t] of nach) if (g !== f && istModul(g)) for (const i of importeIn(t)) if (aufloesen(g, i.quelle) === f) importeure.push({ datei: g, ...i });
    for (const [name, a] of alt) {
      const n = neu.get(name);
      if (a.art === "wert") {
        // entfernter oberster Wert: nur App-Skripte im gemeinsamen Gültigkeitsbereich (Module: über Export geprüft)
        if (n || modul || globalNach.has(name) || name.length < 4) continue;
        const re = new RegExp("(?<![\\w$.'\"])" + esc(name) + "(?![\\w$]|\\s*:)", "g");
        const offen = [];
        for (const [g, t] of nach) {
          if (istModul(g) || (defsNach.get(g) || new Map()).has(name)) continue;
          const tt = ohneKommentare(t);
          let m;
          while ((m = re.exec(tt))) offen.push({ datei: g, zeile: zeileVon(tt, m.index) });
        }
        if (offen.length) A.push({ name, art: "wert", datei: f });
        melde({ name, art: "wert", datei: f }, offen);
        continue;
      }
      if (n && n.art === "funktion" && n.pflicht <= a.pflicht) continue;
      const art = !n || n.art !== "funktion" ? "entfernt" : "parameter";
      if (art === "entfernt" && !modul && globalNach.has(name)) continue; // anderswo global definiert (verschoben)
      const aenderung = { name, art, datei: f, ...(art === "parameter" ? { alt: a.pflicht, neu: n.pflicht } : {}) };
      A.push(aenderung);
      const offen = [];
      const pruefe = (g, t, opt = {}) => {
        for (const r of aufrufeIn(t, opt.lokal || name, opt)) {
          if (art === "parameter" && (r.n === null || r.n >= n.pflicht)) continue;
          offen.push({ datei: g, zeile: r.zeile, ...(art === "parameter" ? { n: r.n } : {}) });
        }
      };
      if (modul) {
        if (!n || art === "parameter") pruefe(f, nach.get(f) || "");
        for (const i of importeure) {
          if (i.ns) pruefe(i.datei, nach.get(i.datei), { ns: i.lokal });
          else if (i.name === name) pruefe(i.datei, nach.get(i.datei), { lokal: i.lokal });
        }
      } else for (const [g, t] of nach) if (g === f || !(defsNach.get(g) || new Map()).has(name)) pruefe(g, t);
      melde(aenderung, offen);
    }
    // entfernte Exporte, die andere Module importieren (bricht beim Laden des Moduls – auch ohne Aufruf)
    if (modul)
      for (const e of exAlt) {
        if (exNeu.has(e)) continue;
        const offen = importeure.filter((i) => i.name === e).map((i) => ({ datei: i.datei, zeile: i.zeile }));
        if (!offen.length) continue;
        A.push({ name: e, art: "import", datei: f });
        melde({ name: e, art: "import", datei: f }, offen);
      }
  }
  // Doppelte Meldung vermeiden: Funktion entfernt UND Import bricht → beide Fundstellenarten behalten, Texte getrennt
  return { ok: !block.length, block, hinweise, stellen, aenderungen: A, unklar };
}
