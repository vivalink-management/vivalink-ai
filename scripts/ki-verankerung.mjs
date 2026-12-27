/* Verankerung von KI-Angaben im tatsächlichen Programmcode (ab 2.60)

   Befund aus den Läufen zu fehler-7 (24.12. und 27.12.2026): Die richtige Stelle lag beide Male in den Codeausschnitten
   (Messung ohne KI: Zielstelle in 8 von 8 Übungen im Kontext). Gescheitert ist das Modell an ERFUNDENEN Angaben:
   eine Datei „js/memory.mjs“, Funktionen „parseExternalSuggestion“, „parseExternAntwort“, ein Suchtext, der in der
   gewählten Datei nicht vorkommt. Das Werkzeug meldete nur „Suchtext nicht gefunden“ – ohne zu sagen, wo es den Text
   gibt oder welche Funktionen tatsächlich existieren. Die nächste Antwort wiederholte deshalb denselben Fehler.

   Dieses Modul gleicht Angaben des Modells mit dem Code ab und liefert überprüfbare Befunde (Fakten aus dem Code, nie
   eine Lösung): ähnliche vorhandene Funktionen zu einem erfundenen Namen, der wirkliche Ort eines Suchtexts, ein
   Funktionsverzeichnis der Kandidatendateien, Aufrufe nicht vorhandener Funktionen in neuen Tests.
   Allgemein gehalten: kein Wissen über einzelne Übungen, keine Fachbegriffe, nur Namen, Pfade und Zeilen. */

const TEIL_MIN = 4;
// Teile eines Bezeichners: „parseExternalSuggestion“ → parse, external, suggestion; „mem_create“ → mem, create
export function namensTeile(name) {
  return String(name || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .map((t) => t.toLowerCase())
    .filter((t) => t.length >= TEIL_MIN);
}
// zwei Teile passen, wenn sie gleich sind oder einen gemeinsamen Anfang von mindestens 5 Zeichen haben
// (suggestion/suggestions, extern/external) – keine Übersetzung, kein Fachwörterbuch
export function teilPasst(a, b) {
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  if (n < 5) return false;
  let k = 0;
  while (k < n && a[k] === b[k]) k++;
  return k >= 5 && k >= n - 1;
}
// Bezeichner aus einer Modellangabe wie „parseExternalAnswer / createProposalFromExternal (oder ähnlich)“
export function bezeichnerAus(angabe) {
  return [...new Set((String(angabe || "").match(/(?<![\wÀ-ž$])[A-Za-z_$][\w$]{3,60}(?![\wÀ-ž$])/g) || []).filter((w) => /[a-z][A-Z]|_|^[a-z]+[A-Z]?\w*$/.test(w) && !/^(oder|aehnlich|ähnlich|und|bzw|etwa|vermutlich|function|funktion)$/i.test(w)))].slice(0, 6);
}

/* Ähnliche vorhandene Funktionen zu einer (möglicherweise erfundenen) Angabe. Gewicht je Teil = Seltenheit unter allen
   Funktionsnamen (Teile wie „render“ oder „create“ zählen wenig). Ergebnis nur mit mindestens einem passenden Teil. */
export function aehnlicheFunktionen(karte, angabe, { anzahl = 3, dateien = null } = {}) {
  const namen = Object.keys(karte.ort || {});
  const exakt = bezeichnerAus(angabe).filter((n) => karte.ort[n]);
  if (exakt.length) return exakt.slice(0, anzahl).map((n) => ({ name: n, datei: karte.ort[n], zeile: zeileVon(karte, n), punkte: 99, exakt: true }));
  const P = [...new Set(bezeichnerAus(angabe).flatMap(namensTeile))];
  if (!P.length) return [];
  const teileVon = new Map(namen.map((n) => [n, namensTeile(n)]));
  const df = {};
  for (const p of P) df[p] = namen.filter((n) => teileVon.get(n).some((q) => teilPasst(p, q))).length;
  const out = [];
  for (const n of namen) {
    if (dateien && !dateien.includes(karte.ort[n])) continue;
    const Q = teileVon.get(n);
    const treffer = P.filter((p) => Q.some((q) => teilPasst(p, q)));
    if (!treffer.length) continue;
    const punkte = treffer.reduce((s, p) => s + Math.log2((namen.length + 1) / Math.max(1, df[p])), 0);
    out.push({ name: n, datei: karte.ort[n], zeile: zeileVon(karte, n), punkte: Math.round(punkte * 10) / 10, teile: treffer });
  }
  out.sort((a, b) => b.punkte - a.punkte || a.name.length - b.name.length || a.name.localeCompare(b.name));
  return out.slice(0, anzahl);
}
function zeileVon(karte, n) {
  const d = ((karte.definiert || {})[karte.ort[n]] || []).find((x) => x.name === n);
  return d ? d.zeile : null;
}

/* Wo steht ein Suchtext wirklich? Geprüft werden die markantesten Zeilen (lang, nicht nur Klammern); gezählt wird je
   Datei, wie viele davon dort wörtlich (ohne Einrückung) vorkommen. */
export function suchtextOrten(karte, suchZeilen) {
  const markant = [...new Set((suchZeilen || []).map((z) => String(z).trim()).filter((z) => z.length >= 12 && /[A-Za-z]{3}/.test(z)))].sort((a, b) => b.length - a.length).slice(0, 4);
  if (!markant.length) return { geprueft: 0, orte: [] };
  const orte = [];
  for (const f of karte.dateien) {
    const L = karte.inhalt[f].split("\n").map((z) => z.trim());
    let n = 0,
      erste = null;
    for (const m of markant) {
      const i = L.indexOf(m);
      if (i >= 0) {
        n++;
        if (erste == null || i < erste) erste = i + 1;
      }
    }
    if (n) orte.push({ datei: f, zeile: erste, zeilen: n });
  }
  orte.sort((a, b) => b.zeilen - a.zeilen || a.datei.localeCompare(b.datei));
  return { geprueft: markant.length, orte: orte.slice(0, 3) };
}

/* Funktionsverzeichnis (nur Namen und Zeilen, kein Code) für die Kandidatendateien – damit das Modell vorhandene Namen
   wählt, statt sie zu erfinden. Grenze je Datei und insgesamt. */
export function funktionsVerzeichnis(karte, dateien, { maxJeDatei = 40, maxZeichen = 2500 } = {}) {
  const Z = [];
  let n = 0;
  for (const f of dateien) {
    const d = (karte.definiert || {})[f] || [];
    if (!d.length) continue;
    const z = f + ": " + d.slice(0, maxJeDatei).map((x) => x.name + "@" + x.zeile).join(", ") + (d.length > maxJeDatei ? ", … (" + (d.length - maxJeDatei) + " weitere)" : "");
    if (n + z.length + 1 > maxZeichen) break;
    Z.push(z);
    n += z.length + 1;
  }
  return Z.join("\n");
}

/* Ähnliche vorhandene Dateien zu einem nicht vorhandenen Pfad (gleicher Ordner, ähnlicher Name) */
export function aehnlicheDateien(karte, pfad, anzahl = 3) {
  const p = String(pfad || "");
  const ordner = p.split("/")[0];
  const teile = namensTeile(p.replace(/^.*\//, "").replace(/\.\w+$/, ""));
  return karte.dateien
    .map((f) => {
      const t = namensTeile(f.replace(/^.*\//, "").replace(/\.\w+$/, ""));
      const n = teile.filter((a) => t.some((b) => teilPasst(a, b) || b.startsWith(a) || a.startsWith(b))).length;
      return { f, n: n * 2 + (f.split("/")[0] === ordner ? 1 : 0) };
    })
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n || a.f.localeCompare(b.f))
    .slice(0, anzahl)
    .map((x) => x.f);
}

/* Aufrufe nicht vorhandener Funktionen in neuen Testdateien. Gezählt werden nur freie Aufrufe von Namen in
   Kleinschreibung mit Binnengroßbuchstaben (App-Stil, z. B. memCreate) – keine Methoden (x.y()), keine im Test selbst
   definierten oder importierten Namen, keine Namen, die der Vorschlag selbst im Programmcode hinzufügt, keine
   Sprach- und Browserfunktionen. So bleibt die Prüfung ohne Fehlalarm bei allen vorhandenen Tests (Testfall). */
const GLOBAL = new Set("scrollTo scrollBy getSelection requestIdleCallback cancelIdleCallback postMessage createImageBitmap setTimeout setInterval clearTimeout clearInterval requestAnimationFrame cancelAnimationFrame getComputedStyle matchMedia structuredClone queueMicrotask encodeURIComponent decodeURIComponent encodeURI decodeURI parseInt parseFloat isNaN isFinite readFileSync writeFileSync existsSync mkdirSync readdirSync mkdtempSync rmSync execFileSync execSync spawnSync fileURLToPath createServer createHash randomUUID getRandomValues importKey exportKey deriveKey deriveBits setItem getItem removeItem addEventListener removeEventListener dispatchEvent querySelector querySelectorAll getElementById waitForFunction waitForSelector waitForTimeout toBeVisible toHaveText toContain toBe toEqual beforeEach afterEach beforeAll afterAll".split(" "));
export function testBezeichnerPruefen(karte, diff) {
  const teile = [];
  let cur = null;
  for (const z of String(diff || "").split("\n")) {
    const m = /^\+\+\+ (?:b\/)?(.+)$/.exec(z);
    if (m) {
      cur = { datei: m[1].trim(), neu: [] };
      teile.push(cur);
      continue;
    }
    if (cur && z.startsWith("+") && !z.startsWith("+++")) cur.neu.push(z.slice(1));
  }
  const codeNeu = teile.filter((t) => !/^tests\//.test(t.datei)).map((t) => t.neu.join("\n")).join("\n");
  const imVorschlag = new Set([...codeNeu.matchAll(/(?:function\s+|(?:const|let|var)\s+)([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
  const F = [];
  for (const t of teile.filter((x) => /^tests\/.+\.spec\.mjs$/.test(x.datei))) {
    const code = ohneTexte(t.neu.join("\n"));
    const lokal = new Set([...code.matchAll(/(?:function\s*\*?\s*|(?:const|let|var)\s+|\bas\s+)([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
    // Methoden-Kurzschreibweise in Attrappen: „createAnalyser() {“
    for (const m of code.matchAll(/(?:^|[{,])\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/gm)) lokal.add(m[1]);
    for (const m of code.matchAll(/(?:const|let|var)\s*\{([^}]*)\}/g)) for (const n of m[1].split(",")) lokal.add(n.split(":").pop().trim());
    for (const m of code.matchAll(/import\s*\{([^}]*)\}/g)) for (const n of m[1].split(",")) lokal.add(n.trim().split(/\s+as\s+/).pop());
    for (const m of code.matchAll(/\(([^()]*)\)\s*=>|([A-Za-z_$][\w$]*)\s*=>/g)) for (const n of String(m[1] || m[2] || "").split(/[,\s{}=[\]]+/)) if (n) lokal.add(n);
    const fehlt = new Set();
    for (const m of code.matchAll(/(^|[^\w$.])([a-z][a-z0-9]*[A-Z][\w$]*)\s*\(/g)) {
      const n = m[2];
      if (karte.ort[n] || lokal.has(n) || imVorschlag.has(n) || GLOBAL.has(n) || n in globalThis) continue;
      fehlt.add(n);
    }
    for (const n of [...fehlt].slice(0, 3)) {
      const a = aehnlicheFunktionen(karte, n, { anzahl: 3 });
      F.push({ kategorie: "bezeichner", text: t.datei + ": ruft „" + n + "“ auf – diese Funktion gibt es im Programmcode nicht" + (a.length ? " (vorhandene ähnliche: " + a.map((x) => x.name + " in " + x.datei).join(", ") + ")" : "") });
    }
  }
  return { ok: !F.length, fehler: F };
}

/* Befunde zu einer abgelehnten Antwort (für den nächsten Versuch): nur Fakten aus dem Code. */
export function befundeZuAblehnung(karte, aenderungen, fehler) {
  const B = [];
  const text = (fehler || []).join(" | ");
  for (const a of aenderungen || []) {
    if (B.length >= 4) break;
    const datei = a.datei;
    if (!datei || /^tests\//.test(datei)) continue;
    if (karte.inhalt[datei] == null && new RegExp(esc(datei) + ": Datei nicht vorhanden").test(text)) {
      const s = aehnlicheDateien(karte, datei);
      B.push("Die Datei " + datei + " gibt es nicht." + (s.length ? " Vorhandene ähnliche Dateien: " + s.join(", ") + "." : ""));
      continue;
    }
    if (a.art !== "ersetzen" && a.art !== undefined) continue;
    if (!new RegExp(esc(datei) + ": Suchtext nicht").test(text)) continue;
    const o = suchtextOrten(karte, a.suchen || []);
    const anderswo = o.orte.filter((x) => x.datei !== datei);
    if (anderswo.length) B.push("Der Suchtext für " + datei + " steht nicht in dieser Datei, sondern in " + anderswo.map((x) => x.datei + " (ab Zeile " + x.zeile + ")").join(", ") + ".");
    else if (o.geprueft) B.push("Der Suchtext für " + datei + " kommt in keiner freigegebenen Datei vor – er wurde nicht aus einem Ausschnitt kopiert. Funktionen in " + datei + ": " + ((karte.definiert[datei] || []).slice(0, 12).map((x) => x.name).join(", ") || "keine") + ".");
  }
  return B;
}
/* Kommentare und Zeichenketten entfernen (kleiner Zerleger statt regulärer Ausdrücke: „https://“ in Zeichenketten und
   Apostrophe in Kommentaren dürfen nichts verschlucken). Code in ${…} von Vorlagen bleibt erhalten. */
export function ohneTexte(src) {
  let o = "",
    i = 0;
  const n = src.length;
  const tiefe = [];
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
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
