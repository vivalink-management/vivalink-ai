#!/usr/bin/env node
/* ab 2.69.0 (Auftrag 2.69 §4): Erweiterungsstellen für neue Funktionen – vorhandene Funktionen als Vorlage.

   Problem (belegt, nicht vermutet): Eine neue Funktion dieses Projekts ist fast immer ein weiterer Eintrag einer
   vorhandenen „Familie“ – eine neue Befundart, Kategorie, Ergebnisart oder Auftragsart. Sie muss an jeder Stelle
   eingetragen werden, an der die Geschwister geführt werden: Tabellen im Server, Listen in der App, festgeschriebene
   Listen in bestehenden Tests. Die Komponentenkarte (ki-analyse) verbindet App und Server bewusst nicht, und Tests liest
   sie nicht. Beleg: in 2.67 fehlte die neue Kategorie in einer festen Liste von tests/richtlinie.spec.mjs, in 2.68 die
   neue Agent-Version in zwei Versionslisten (Fehler erst im Gesamttestlauf).

   Verfahren (deterministisch, ohne KI-Aufruf, ohne Netz):
   1. Tabellen: Deklarationen `const X = { … }` / `[ … ]` / `Object.freeze(…)` mit ihren Schlüsseln (Objektschlüssel der
      obersten Ebene, Zeichenketten der ersten zwei Ebenen) und einzelne Zeilen mit mindestens drei Kennungen (Listen in
      Tests).
   2. Ausgangstabelle: die Tabelle, deren Name, Kommentar und Schlüssel am besten zu den Wörtern des Auftrags passen
      (Kandidatendateien bevorzugt).
   3. Familie: die Schlüssel der Ausgangstabelle. Erweiterungsstellen sind alle Tabellen und Zeilen, die mindestens zwei
      Schlüssel der Familie führen – in App, Server und Tests – sowie Verzweigungen auf einen Familienschlüssel
      (`=== "x"`, `case "x"`, `art: "x"`).
   Ergebnis sind Fakten aus dem Code (wo es Geschwister gibt), nie eine Lösung oder eine Abnahme. */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const VORLAGE = Object.freeze({ maxStellen: 14, maxZeichen: 1400, minGemeinsam: 2, maxBlockZeilen: 400, maxVerbreitung: 12, vollAnteil: 0.8 });
const ORDNER = [
  ["js", /^[\w.-]+\.js$/],
  ["server", /\.(mjs|js)$/],
  ["tests", /\.spec\.mjs$/],
];
export function dateienLesen(root) {
  const inhalt = {};
  for (const [o, re] of ORDNER) {
    const p = join(root, o);
    if (!existsSync(p)) continue;
    for (const f of readdirSync(p).sort()) if (re.test(f)) inhalt[o + "/" + f] = readFileSync(join(p, f), "utf8");
  }
  return inhalt;
}

const KENNUNG = /^[A-Za-z][\w.:-]{2,40}$/;
const START = /^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:Object\.freeze\(\s*)?([[{])/;

/* Schlüssel eines Blocks ab Zeichen i (öffnende Klammer):
   Objekt `{ … }`: nur Schlüssel der obersten Ebene (Bezeichner oder Zeichenkette vor „:“), Werte zählen nicht;
   Liste `[ … ]`: Zeichenketten der ersten zwei Ebenen (auch `{ id: "x" }`-Einträge). */
export function blockLesen(text, i) {
  const keys = new Set();
  const liste = text[i] === "[";
  let tiefe = 0,
    j = i;
  for (; j < text.length; j++) {
    const c = text[j];
    if (c === "/" && text[j + 1] === "/") {
      j = text.indexOf("\n", j);
      if (j < 0) break;
      continue;
    }
    if (c === "/" && text[j + 1] === "*") {
      j = text.indexOf("*/", j + 2);
      if (j < 0) break;
      j++;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      let k = j + 1;
      while (k < text.length && text[k] !== c) k += text[k] === "\\" ? 2 : 1;
      const s = text.slice(j + 1, k);
      const istSchluessel = /^\s*:(?!:)/.test(text.slice(k + 1, k + 4));
      if (KENNUNG.test(s) && ((liste && (tiefe === 1 || tiefe === 2)) || (!liste && tiefe === 1 && istSchluessel))) keys.add(s);
      j = k;
      continue;
    }
    if (c === "{" || c === "[" || c === "(") tiefe++;
    else if (c === "}" || c === "]" || c === ")") {
      tiefe--;
      if (tiefe === 0) break;
    } else if (!liste && tiefe === 1 && /[A-Za-z_]/.test(c) && /[\s{,]/.test(text[j - 1] || " ")) {
      const m = /^([A-Za-z_][\w]*)\s*:(?!:)/.exec(text.slice(j, j + 60));
      if (m && KENNUNG.test(m[1])) keys.add(m[1]);
      if (m) j += m[1].length - 1;
    }
  }
  return { keys, ende: j };
}

/* zusammenhängender Kommentar direkt über einer Deklaration (// … oder /* … *\/, höchstens 8 Zeilen) */
export function kommentarDarueber(zeilen, n) {
  const out = [];
  let k = n - 1,
    imBlock = false;
  while (k >= 0 && out.length < 8) {
    const z = zeilen[k].trim();
    if (imBlock) {
      out.unshift(z);
      if (z.startsWith("/*")) imBlock = false;
    } else if (z.startsWith("//")) out.unshift(z);
    else if (z.endsWith("*/")) {
      out.unshift(z);
      imBlock = !z.startsWith("/*");
    } else break;
    k--;
  }
  return out.join(" ");
}

export function tabellen(inhalt) {
  const T = [];
  for (const [datei, text] of Object.entries(inhalt)) {
    const zeilen = text.split("\n");
    const offs = [];
    let o = 0;
    for (const z of zeilen) {
      offs.push(o);
      o += z.length + 1;
    }
    const belegt = new Set();
    zeilen.forEach((z, n) => {
      const m = START.exec(z);
      if (!m) return;
      const i = offs[n] + z.indexOf(m[2], z.indexOf("="));
      const b = blockLesen(text, i);
      const bis = text.slice(0, b.ende).split("\n").length;
      if (bis - n > VORLAGE.maxBlockZeilen || b.keys.size < 2) return;
      for (let k = n; k < bis; k++) belegt.add(k);
      const kommentar = kommentarDarueber(zeilen, n);
      T.push({ datei, zeile: n + 1, bis, name: m[1], art: "tabelle", keys: b.keys, kommentar });
    });
    // einzelne Zeilen mit mindestens drei Kennungen (z. B. festgeschriebene Listen in Tests), außerhalb von Tabellen
    zeilen.forEach((z, n) => {
      if (belegt.has(n)) return;
      const ks = new Set([...z.matchAll(/["'`]([A-Za-z][\w.:-]{2,40})["'`]/g)].map((x) => x[1]));
      if (ks.size >= 3) T.push({ datei, zeile: n + 1, bis: n + 1, name: null, art: "liste", keys: ks, kommentar: "" });
    });
  }
  return T;
}


/* Seltenheit: in wie vielen Tabellen/Listen kommt ein Schlüssel vor? Häufige Wörter („intern“, „entwurf“) verbinden
   beliebige Tabellen und bilden keine Familie. */
export function haeufigkeit(T) {
  const df = new Map();
  for (const t of T) for (const k of t.keys) df.set(k, (df.get(k) || 0) + 1);
  return df;
}
const distinktiv = (k, df) => (df.get(k) || 0) <= VORLAGE.maxVerbreitung && (/[._:-]/.test(k) || k.length >= 8);

/* Vollständige Geschwisterliste: eine Stelle, die mindestens VORLAGE.vollAnteil der unterscheidbaren Schlüssel einer
   Familie führt. Dort gehört ein neuer Eintrag derselben Art hin (z. B. Einordnung, Ziel, Plan, Optionen je Befundart);
   Stellen, die nur einen Teil führen (z. B. Symptom → Ursachen), sind keine Pflicht. */
export function geschwisterStellen(T, F, { ohne = null } = {}) {
  const S = [];
  for (const t of T) {
    if (ohne && t.datei === ohne.datei && t.zeile === ohne.zeile) continue;
    const g = [...t.keys].filter((k) => F.has(k)).length;
    if (F.size >= 3 && g >= Math.max(VORLAGE.minGemeinsam, Math.ceil(F.size * VORLAGE.vollAnteil))) S.push({ datei: t.datei, zeile: t.zeile, name: t.name, art: t.art, gemeinsam: g, keys: t.keys });
  }
  return S;
}

/* Nach einem Vorschlag: neue Einträge in vorhandenen Tabellen, die in vollständigen Geschwisterlisten fehlen.
   vor/nach: Map Datei → Text der Programmdateien; rest: übrige Dateien (Tests), unverändert. */
export function eintraegeFehlen(vor, nach, rest = {}, { max = 8 } = {}) {
  const geaendert = [...nach.keys()].filter((f) => vor.get(f) !== nach.get(f));
  if (!geaendert.length) return { ok: true, block: [], hinweise: [], stellen: [] };
  const Tv = tabellen({ ...rest, ...Object.fromEntries(vor) }),
    Tn = tabellen({ ...rest, ...Object.fromEntries(nach) });
  const df = haeufigkeit(Tv);
  const bekannt = new Set(Tv.flatMap((t) => [...t.keys]));
  const block = [],
    hinweise = [],
    stellen = [];
  for (const tn of Tn.filter((t) => t.art === "tabelle" && geaendert.includes(t.datei))) {
    const tv = Tv.find((t) => t.art === "tabelle" && t.datei === tn.datei && t.name === tn.name);
    if (!tv) continue;
    const K = [...tn.keys].filter((k) => !tv.keys.has(k) && !bekannt.has(k) && (/[._:-]/.test(k) || k.length >= 6));
    if (!K.length) continue;
    const F = new Set([...tv.keys].filter((k) => distinktiv(k, df)));
    for (const g of geschwisterStellen(Tn, F, { ohne: tn })) {
      const fehlt = K.filter((k) => !g.keys.has(k));
      if (!fehlt.length || stellen.some((s) => s.datei === g.datei && s.zeile === g.zeile)) continue;
      const ort = g.datei + ":" + g.zeile + (g.name ? " " + g.name : "");
      stellen.push({ datei: g.datei, zeile: g.zeile, name: g.name || "Liste", art: g.art, fehlt });
      if (g.datei.startsWith("tests/")) hinweise.push("Neuer Eintrag „" + fehlt.join(", ") + "“ (" + tn.name + ") fehlt in der festgeschriebenen Liste " + ort + " eines bestehenden Tests – dieser Test schlägt dann fehl; im Vorschlag begründen");
      else block.push("Neuer Eintrag „" + fehlt.join(", ") + "“ in " + tn.datei + " " + tn.name + " fehlt in " + ort + ", wo alle " + g.gemeinsam + " vergleichbaren Einträge geführt werden – dort ergänzen oder begründen, warum nicht");
    }
  }
  return { ok: !block.length, block: block.slice(0, max), hinweise: hinweise.slice(0, max), stellen: stellen.slice(0, max) };
}

/* Messung ohne KI (Auslassprobe): Jeder unterscheidbare Schlüssel K einer Tabelle gilt als „neu“; vorhergesagt werden die
   vollständigen Geschwisterlisten der übrigen Familie. Treffer = die Stelle führt K tatsächlich. Genauigkeit = Treffer /
   Vorhersagen; Vollständigkeit = Treffer / alle Stellen, die K und mindestens zwei Familienschlüssel führen. */
export function auslassProbe(inhalt, { T = tabellen(inhalt) } = {}) {
  const df = haeufigkeit(T);
  let vorhergesagt = 0,
    treffer = 0,
    tatsaechlich = 0,
    proben = 0;
  for (const t of T.filter((x) => x.art === "tabelle" && !x.datei.startsWith("tests/"))) {
    const D = [...t.keys].filter((k) => distinktiv(k, df));
    if (D.length < 4) continue;
    for (const K of D) {
      const F = new Set(D.filter((k) => k !== K));
      const P = geschwisterStellen(T, F, { ohne: t });
      const W = T.filter((x) => !(x.datei === t.datei && x.zeile === t.zeile) && x.keys.has(K) && [...x.keys].filter((k) => F.has(k)).length >= 2);
      proben++;
      vorhergesagt += P.length;
      treffer += P.filter((p) => p.keys.has(K)).length;
      tatsaechlich += W.length;
    }
  }
  const q = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
  return { proben, vorhergesagt, treffer, tatsaechlich, genauigkeit: q(treffer, vorhergesagt), vollstaendigkeit: q(treffer, tatsaechlich) };
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  const r = auslassProbe(dateienLesen(process.cwd()));
  console.log("Auslassprobe: " + r.proben + " Proben, " + r.vorhergesagt + " vorhergesagte Stellen, " + r.treffer + " Treffer – Genauigkeit " + r.genauigkeit + " %, Vollständigkeit " + r.vollstaendigkeit + " %");
}
