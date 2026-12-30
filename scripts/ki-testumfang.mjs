/* Sichtbarkeitsprüfung KI-erzeugter Tests (ab 2.61)

   Anlass: Blindtest fehler-12 (29.12.2026). Die Programmkorrektur war richtig (verborgener Abnahmetest bestanden), der
   eigene Regressionstest benutzte aber ciLage, lauf, det, a und NOW, ohne sie zu definieren oder zu importieren. Diese
   Namen gibt es – als App-Funktion in js/ci.js bzw. als lokale Hilfen in ANDEREN Testdateien. Die Prüfung von 2.60
   (testBezeichnerPruefen) fragte nur „gibt es den Namen irgendwo?“, nicht „ist er in diesem Test sichtbar?“. Folge:
   ReferenceError mit und ohne Korrektur, zweimal derselbe Fehler, kein Entwurfs-PR.

   Diese Prüfung trennt zwei Bereiche einer neuen Testdatei:
   - Node-Bereich (der Test selbst): sichtbar ist nur, was die Datei definiert, importiert oder was Node/Playwright
     bereitstellt. App-Funktionen aus js/ (keine Module) sind hier NICHT vorhanden.
   - Browser-Bereich (Funktionen in page.evaluate/waitForFunction/addInitScript): sichtbar sind App-Funktionen und
     Browser-Globale, aber NICHT die Konstanten und Hilfen des Node-Bereichs (nur als Argument übergeben).
   Für jeden nicht sichtbaren Namen nennt der Befund, wo es ihn gibt und wie er erreichbar wird (Fakten, nie eine Lösung).
   Führt nichts aus, ändert nichts. Gilt ohne Fehlalarm für alle vorhandenen Tests (Testfall in tests/ki-werkzeug-261). */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const SCHLUESSEL = new Set(
  "if for while switch catch function return typeof await async new of in do else try finally throw delete void yield super this import export class extends const let var case default break continue instanceof static get set from as with debugger true false null undefined NaN Infinity arguments".split(" "),
);
// Node-/Playwright-Bereitstellungen, die in Tests ohne Import sichtbar sind
const NODE_GLOBAL = new Set("test expect describe process Buffer URL URLSearchParams console globalThis setTimeout setInterval clearTimeout clearInterval queueMicrotask structuredClone fetch Response Request Headers AbortController TextEncoder TextDecoder crypto performance atob btoa".split(" "));
// Browser-Globale (zusätzlich zu allem, was in globalThis von Node ebenfalls existiert)
const BROWSER_GLOBAL = new Set("window document localStorage sessionStorage navigator location history indexedDB caches alert confirm prompt getComputedStyle matchMedia requestAnimationFrame cancelAnimationFrame requestIdleCallback scrollTo scrollBy getSelection CustomEvent Event KeyboardEvent MouseEvent HTMLElement Element Node Blob File FileReader Image Notification ServiceWorker MutationObserver IntersectionObserver ResizeObserver DOMParser XMLSerializer CSS".split(" "));
const IN_NODE = (n) => n in globalThis;

/* Kommentare, Zeichenketten und reguläre Ausdrücke entfernen; Code in ${…} von Vorlagen bleibt erhalten.
   (Eigener kleiner Zerleger: ohne Regex-Literale würden Inhalte wie /TOKEN/ als Namen gelten.) */
export function nurCode(src) {
  let o = "",
    i = 0;
  const n = src.length;
  const tiefe = [];
  const vorRegex = () => {
    const t = o.replace(/\s+$/, "");
    if (!t) return true;
    const c = t[t.length - 1];
    if ("(,=:[!&|?{};+-*%<>~^".includes(c)) return true;
    return /(?:^|[^\w$])(?:return|typeof|case|do|else|in|of|void|yield|await|throw|delete|new)$/.test(t);
  };
  while (i < n) {
    const c = src[i],
      d = src[i + 1];
    if (tiefe.length && tiefe[tiefe.length - 1] === "tpl") {
      if (c === "\\") i += 2;
      else if (c === "`") (tiefe.pop(), (o += '""'), i++);
      else if (c === "$" && d === "{") (tiefe.push("code"), (o += " "), (i += 2));
      else i++;
      continue;
    }
    if (c === "/" && d === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && d === "*") {
      const e = src.indexOf("*/", i + 2);
      i = e < 0 ? n : e + 2;
      continue;
    }
    if (c === "/" && vorRegex()) {
      let k = i + 1,
        klasse = false;
      while (k < n && src[k] !== "\n") {
        if (src[k] === "\\") k += 2;
        else if (src[k] === "[") (klasse = true), k++;
        else if (src[k] === "]") (klasse = false), k++;
        else if (src[k] === "/" && !klasse) break;
        else k++;
      }
      if (src[k] === "/") {
        k++;
        while (k < n && /[a-z]/.test(src[k])) k++;
        o += '""';
        i = k;
        continue;
      }
    }
    if (c === '"' || c === "'") {
      i++;
      while (i < n && src[i] !== c && src[i] !== "\n") i += src[i] === "\\" ? 2 : 1;
      i++;
      o += '""';
      continue;
    }
    if (c === "`") {
      tiefe.push("tpl");
      i++;
      continue;
    }
    if (tiefe.length && c === "{") tiefe.push("block");
    if (tiefe.length && c === "}") {
      const t = tiefe.pop();
      if (t === "code") {
        i++;
        continue;
      }
    }
    o += c;
    i++;
  }
  return o;
}

/* Namen, die die App im Browser global bereitstellt: oberste Deklarationen aller Dateien unter js/ (function, const,
   let, var, class) – unabhängig von der Namenslänge (die Karte erfasst nur Namen ab 4 Zeichen). */
const appCache = new Map();
export function appGlobale(root) {
  if (appCache.has(root)) return appCache.get(root);
  const G = new Set();
  const p = join(root, "js");
  if (existsSync(p))
    for (const f of readdirSync(p)) {
      if (!/\.js$/.test(f)) continue;
      const t = readFileSync(join(p, f), "utf8");
      for (const m of t.matchAll(/^(?:async\s+)?(?:function\s*\*?\s*|const\s+|let\s+|var\s+|class\s+)([A-Za-z_$][\w$]*)/gm)) G.add(m[1]);
      for (const m of t.matchAll(/^(?:const|let|var)\s*\{([^}]*)\}/gm)) for (const x of m[1].split(",")) G.add(x.split(":").pop().trim());
      for (const m of t.matchAll(/\bwindow\.([A-Za-z_$][\w$]*)\s*=/g)) G.add(m[1]);
    }
  appCache.set(root, G);
  return G;
}

/* Browser-Bereiche ausschneiden (Klammern nach .evaluate( usw., Zeichenketten sind schon entfernt) */
const BROWSER_RE = /\.\s*(?:evaluate|evaluateHandle|waitForFunction|addInitScript|\$eval|\$\$eval)\s*\(/g;
export function bereicheTrennen(code) {
  const browser = [];
  let node = "",
    p = 0;
  for (const m of code.matchAll(BROWSER_RE)) {
    const start = m.index + m[0].length;
    if (start < p) continue;
    let tiefe = 1,
      i = start;
    while (i < code.length && tiefe) {
      if (code[i] === "(") tiefe++;
      else if (code[i] === ")") tiefe--;
      i++;
    }
    // nur das ERSTE Argument (die Funktion) läuft im Browser; weitere Argumente werden im Node-Teil ausgewertet
    const innen = code.slice(start, i - 1);
    let t2 = 0,
      k = 0;
    for (; k < innen.length; k++) {
      const ch = innen[k];
      if ("([{".includes(ch)) t2++;
      else if (")]}".includes(ch)) t2--;
      else if (ch === "," && !t2) break;
    }
    // „new Function(text)“ / Zeichenkette: das Argument wird im Node-Teil ausgewertet, im Browser läuft nur der erzeugte Text
    const erstes = innen.slice(0, k);
    if (/^\s*new\s+Function\s*\(/.test(erstes)) node += code.slice(p, start) + " " + innen + " ";
    else (node += code.slice(p, start) + " " + innen.slice(k + 1) + " "), browser.push(erstes);
    p = i - 1;
  }
  node += code.slice(p);
  return { node, browser };
}

/* Im Code deklarierte Namen (Variablen, Funktionen, Parameter, Importe, Destrukturierung, catch, Klassen) */
export function deklariert(code) {
  const D = new Set();
  for (const m of code.matchAll(/(?:function\s*\*?\s*|(?:const|let|var|class)\s+|\bas\s+)([A-Za-z_$][\w$]*)/g)) D.add(m[1]);
  for (const m of code.matchAll(/(?:const|let|var)\s*[{[]([^}\]]*)[}\]]/g)) for (const n of m[1].split(",")) D.add(n.split(":").pop().split("=")[0].replace(/\.\.\./, "").trim());
  // mehrere Namen in einer Deklaration: let a, b = 1, c;
  for (const m of code.matchAll(/(?:^|[^\w$.])(?:let|var|const)\s+([^;\n]*)/g)) {
    let t = 0,
      teil = "";
    for (const ch of m[1] + ",") {
      if ("([{".includes(ch)) t++;
      else if (")]}".includes(ch)) t--;
      if (ch === "," && t <= 0) {
        const n = /^\s*([A-Za-z_$][\w$]*)/.exec(teil);
        if (n) D.add(n[1]);
        teil = "";
      } else if (t <= 0) teil += ch;
    }
  }
  // Zuweisungen und Vorgabewerte (mehrzeilige let-Listen, Parameter { a = 1 }): „name =“, nicht „==“/„=>“, keine Eigenschaft
  for (const m of code.matchAll(/(^|[^\w$.])([A-Za-z_$][\w$]*)\s*=(?![=>])/g)) D.add(m[2]);
  for (const m of code.matchAll(/import\s+([A-Za-z_$][\w$]*)\s*(?:,|from)/g)) D.add(m[1]);
  for (const m of code.matchAll(/import\s*\*\s*as\s+([A-Za-z_$][\w$]*)/g)) D.add(m[1]);
  for (const m of code.matchAll(/import\s*\{([^}]*)\}/g)) for (const n of m[1].split(",")) D.add(n.trim().split(/\s+as\s+/).pop());
  for (const m of code.matchAll(/catch\s*\(\s*([A-Za-z_$][\w$]*)/g)) D.add(m[1]);
  // Parameter: function f(a, b = 1, { c }) / (a, { b }) => / a =>
  for (const m of code.matchAll(/function\s*\*?\s*[\w$]*\s*\(([^)]*)\)/g)) for (const n of m[1].split(/[,\s{}=[\]:.]+/)) if (n) D.add(n);
  for (const m of code.matchAll(/\(([^()]*)\)\s*=>|([A-Za-z_$][\w$]*)\s*=>/g)) for (const n of String(m[1] || m[2] || "").split(/[,\s{}=[\]:.]+/)) if (n) D.add(n);
  // Methoden-Kurzschreibweise in Attrappen: „createAnalyser() {“
  for (const m of code.matchAll(/(?:^|[{,])\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm)) D.add(m[1]);
  return D;
}

/* Benutzte freie Namen: Aufrufe name( und Konstanten in Großbuchstaben (keine Eigenschaften x.y, keine Objektschlüssel) */
export function benutzt(code) {
  const U = new Set();
  // Rückschau statt verbrauchtem Vorzeichen: „expect(f(x))“ liefert expect UND f
  for (const m of code.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)) if (!SCHLUESSEL.has(m[1])) U.add(m[1]);
  for (const m of code.matchAll(/(?<![\w$.])([A-Z][A-Z0-9_]{1,})\b(?!\s*:(?!:))/g)) if (!SCHLUESSEL.has(m[1])) U.add(m[1]);
  // Methoden-Kurzschreibweise ist eine Deklaration, kein Aufruf
  for (const m of code.matchAll(/(?:^|[{,])\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm)) U.delete(m[1]);
  return U;
}

/* Wo gibt es einen Namen im Repository? (Fakten für den Befund) */
function orteVon(root, karte, n, eigeneDatei) {
  const o = { app: null, server: null, helpers: false, testLokal: [] };
  const d = karte && karte.ort ? karte.ort[n] : null;
  if (d && /^js\//.test(d)) o.app = d;
  if (d && /^server\//.test(d) && new RegExp("^export\\s+(?:async\\s+)?(?:function|const|let)\\s+" + n.replace(/\$/g, "\\$") + "\\b", "m").test(karte.inhalt[d] || "")) o.server = d;
  const h = join(root, "tests/helpers.mjs");
  if (existsSync(h) && new RegExp("^export\\s+(?:async\\s+)?(?:function|const|let)\\s+" + n.replace(/\$/g, "\\$") + "\\b", "m").test(readFileSync(h, "utf8"))) o.helpers = true;
  const t = join(root, "tests");
  if (existsSync(t)) {
    const re = new RegExp("^(?:const|let|function)\\s+" + n.replace(/\$/g, "\\$") + "\\b", "m");
    for (const f of readdirSync(t).sort()) {
      if (!/\.spec\.mjs$/.test(f) || "tests/" + f === eigeneDatei) continue;
      if (re.test(readFileSync(join(t, f), "utf8"))) o.testLokal.push("tests/" + f);
      if (o.testLokal.length >= 2) break;
    }
  }
  return o;
}

/* Hauptprüfung für einen Dateiinhalt. Ergebnis: Befunde [{name, bereich, text}] */
export function testUmfangText(root, karte, datei, src) {
  const code = nurCode(String(src || ""));
  const APP = appGlobale(root);
  const { node, browser } = bereicheTrennen(code);
  const dNode = deklariert(node);
  const F = [];
  const melde = (n, bereich, text) => F.length < 6 && !F.some((x) => x.name === n) && F.push({ kategorie: "sichtbarkeit", name: n, bereich, text: datei + ": " + text });
  // Funktionen, die per Namen an den Browser übergeben werden (page.evaluate(fn), addInitScript(FAKES)), laufen dort –
  // ihr Rumpf steht im Node-Teil. In solchen Dateien werden App-Namen im Node-Teil nicht gemeldet (keine Fehlalarme).
  const indirekt = browser.some((b) => /^\s*[A-Za-z_$][\w$]*\s*$/.test(b));
  for (const n of benutzt(node)) {
    if (dNode.has(n) || NODE_GLOBAL.has(n) || IN_NODE(n)) continue;
    const o = orteVon(root, karte, n, datei);
    if (!o.app && APP.has(n)) o.app = "js/";
    if (o.app && indirekt) continue;
    if (o.app) melde(n, "node", "„" + n + "“ ist eine App-Funktion aus " + o.app + " und im Node-Teil des Tests nicht vorhanden (js/ ist kein Modul) – nur innerhalb page.evaluate(() => …) nach dem Laden der Seite aufrufen");
    else if (o.server) melde(n, "node", "„" + n + "“ wird nicht importiert – vorhanden als Export von " + o.server + " (import { " + n + " } from \"../" + o.server + "\")");
    else if (o.helpers) melde(n, "node", "„" + n + "“ wird nicht importiert – vorhanden in ./helpers.mjs");
    else if (o.testLokal.length) melde(n, "node", "„" + n + "“ ist nicht definiert – es gibt den Namen nur als lokale Hilfe in " + o.testLokal.join(", ") + "; Testdateien teilen keine Hilfen, in der eigenen Datei definieren");
    else melde(n, "node", "„" + n + "“ ist im Test weder definiert noch importiert");
  }
  for (const b of browser) {
    if (/^\s*[A-Za-z_$][\w$]*\s*$/.test(b)) continue;
    const dB = deklariert(b);
    for (const n of benutzt(b)) {
      if (dB.has(n) || BROWSER_GLOBAL.has(n) || NODE_GLOBAL.has(n) || IN_NODE(n)) continue;
      if (APP.has(n)) continue;
      const o = orteVon(root, karte, n, datei);
      if (o.app) continue;
      if (dNode.has(n)) melde(n, "browser", "„" + n + "“ ist im Node-Teil des Tests definiert, im Browser (page.evaluate) aber nicht sichtbar – als Argument übergeben: page.evaluate((x) => …, wert)");
      else if (karte && karte.ort && karte.ort[n]) melde(n, "browser", "„" + n + "“ gibt es nur in " + karte.ort[n] + " (Server-Modul), nicht in der App im Browser");
    }
  }
  return F;
}

/* Für einen Vorschlag (unified diff): nur NEUE Testdateien (vollständiger Inhalt im Diff) */
export function testUmfangPruefen(root, karte, diff) {
  const F = [];
  let cur = null;
  const teile = [];
  for (const z of String(diff || "").split("\n")) {
    if (z.startsWith("--- ")) {
      cur = { neu: z === "--- /dev/null", datei: null, zeilen: [] };
      teile.push(cur);
      continue;
    }
    const m = /^\+\+\+ (?:b\/)?(.+)$/.exec(z);
    if (m && cur) {
      cur.datei = m[1].trim();
      continue;
    }
    if (cur && z.startsWith("+")) cur.zeilen.push(z.slice(1));
  }
  for (const t of teile) if (t.neu && t.datei && /^tests\/.+\.spec\.mjs$/.test(t.datei)) F.push(...testUmfangText(root, karte, t.datei, t.zeilen.join("\n")));
  return { ok: !F.length, fehler: F };
}

/* Laufzeitfehler eines eigenen Tests deuten (Ausgabe des Testlaufs): Name aus „X is not defined“ und ob der Fehler im
   Test selbst entstand. Grundlage der Unterscheidung „Test fehlerhaft“ / „Korrektur fehlerhaft“. */
export function testFehlerDeuten(out, testDateien = []) {
  const t = String(out || "").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
  const ref = [...new Set([...t.matchAll(/ReferenceError: ([A-Za-z_$][\w$]*) is not defined/g)].map((m) => m[1]))].slice(0, 4);
  const importF = /does not provide an export named|Cannot find module|ERR_MODULE_NOT_FOUND/.test(t);
  const syntax = /SyntaxError/.test(t);
  const typ = [...t.matchAll(/TypeError: ([^\n]{0,120})/g)].map((m) => m[1]).slice(0, 2);
  const imTest = (testDateien || []).some((d) => t.includes(d.replace(/^tests\//, "")));
  const technisch = ref.length > 0 || importF || syntax || typ.length > 0;
  return { technisch, imTest, ref, importF, syntax, typ };
}
