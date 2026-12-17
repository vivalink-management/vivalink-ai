#!/usr/bin/env node
/* Antwortformat zwischen eigenem KI-Worker und Korrekturwerkzeug (ab 2.49).

   Warum (erster eigener Korrekturversuch 17.12.2026, Übung fehler-1): Beide KI-Antworten wurden als „keine gültige
   JSON-Antwort“ verworfen. Das alte Format verlangte einen mehrzeiligen unified diff INNERHALB einer JSON-Zeichenkette –
   dafür müsste das Modell jeden Zeilenumbruch und jedes Anführungszeichen maskieren und zusätzlich korrekte
   Abschnittsköpfe (@@ -a,b +c,d @@) berechnen. Beides gelingt Sprachmodellen erfahrungsgemäß schlecht.

   Neues Format (Blöcke, zeilenbasiert):
   - Metadaten als einzelne Zeilen „SCHLÜSSEL: Wert“ (kein JSON, nichts zu maskieren),
   - Programmcode NUR in eindeutig begrenzten Blöcken (Suchen/Ersetzen bzw. neue Testdatei); der unified diff wird vom
     Werkzeug selbst erzeugt (git diff --no-index) und danach unverändert von der bestehenden strengen Prüfung
     (scripts/ki-korrektur.mjs) gelesen,
   - eine Ende-Zeile erkennt abgeschnittene Antworten.

   Grundsätze:
   - Formatkorrekturen verändern NIE den Inhalt einer Änderung. Toleriert (und im Ergebnis vermerkt) werden nur:
     Windows-Zeilenenden, Markdown-Zierrat um Schlüssel, Codezäune (```) um ganze Blöcke oder die ganze Antwort,
     Anführungszeichen/Präfixe um Pfade, abweichende Leerzeichen am ZEILENENDE des Suchtexts (nur bei eindeutigem Treffer;
     ersetzt wird dann der Originaltext der Datei).
   - Alles andere (Suchtext nicht oder mehrfach gefunden, überlappende Änderungen, Pfad außerhalb, offener Block, fehlende
     Ende-Zeile, fehlende Pflichtangaben) wird abgelehnt – mit einer Fehlerklasse:
       modell        – keine oder leere Antwort, Modellfehler
       abgeschnitten – Antwort endet vor der Ende-Zeile oder mitten in einem Block (bzw. Abbruch wegen Längengrenze)
       format        – Struktur nicht lesbar oder Pflichtangaben fehlen
       kontext       – Änderung passt nicht zum vorhandenen Code (Suchtext fehlt/mehrdeutig, Datei unbekannt)
       sicherheit    – Änderung an einem Ort, den eine KI nie ändern darf (die eigentliche Sperrliste prüft danach
                       zusätzlich scripts/ki-korrektur.mjs)
       fachlich      – Vorschlag technisch gültig, aber Tests scheitern bzw. Regressionstest erkennt den Fehler nicht
   - Die Diagnose (diagnose()) enthält nur technische Metadaten. Ein Antwortauszug erscheint nur, wenn ausschließlich
     öffentliche Eingaben verwendet wurden (Übung), er geschwärzt und begrenzt ist und keine Workflow-Befehle enthält.
*/
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

export const ENDE_ZEILE = "=== ANTWORT ENDE ===";
export const KLASSEN = Object.freeze(["modell", "abgeschnitten", "format", "kontext", "sicherheit", "fachlich"]);
export const META = Object.freeze({ URSACHE: "ursache", WAHRSCHEINLICHKEIT: "wahrscheinlichkeit", RISIKO: "risiko", BEGRUENDUNG: "begruendung", "BEGRÜNDUNG": "begruendung", TESTS: "tests" });
const PFAD_RE = /^(js|server|tests|css|docs)\/[\w./-]+$/;
const TEST_RE = /^tests\/[\w.-]+\.spec\.mjs$/;

export const FORMAT_TEXT = [
  "Antworte AUSSCHLIESSLICH in diesem Format (kein JSON, keine Codezäune, kein Text außerhalb der Struktur):",
  "URSACHE: <ein Satz>",
  "WAHRSCHEINLICHKEIT: <Zahl zwischen 0 und 1>",
  "RISIKO: <ein Satz>",
  "BEGRUENDUNG: <höchstens drei Sätze in einer Zeile>",
  "TESTS: <vorhandene Testdateien unter tests/, die zusätzlich laufen sollen, durch Komma getrennt>",
  "",
  "Danach ein oder mehrere Änderungsblöcke. Für eine Änderung an einer vorhandenen Datei:",
  "<<<<<<< ERSETZEN <pfad/zur/datei>",
  "<vorhandene Zeilen, Zeichen für Zeichen aus den Codeausschnitten kopiert – so wenige wie möglich, aber eindeutig>",
  "=======",
  "<dieselben Zeilen mit der Korrektur>",
  ">>>>>>> ENDE",
  "",
  "Für den Regressionstest eine NEUE Testdatei (vollständiger Inhalt):",
  "<<<<<<< NEUE_DATEI tests/<kurzer-name>.spec.mjs",
  "<Inhalt>",
  ">>>>>>> ENDE",
  "",
  "Als allerletzte Zeile genau:",
  ENDE_ZEILE,
  "",
  "Die drei Markierungszeilen eines ERSETZEN-Blocks stehen jeweils allein in einer eigenen Zeile: Anfang, Trennzeile, Ende.",
  "Beispiel nur zur Form (erfundene Datei, hat nichts mit der Aufgabe zu tun):",
  "<<<<<<< ERSETZEN js/beispiel.js",
  "const grenze = 10;",
  "=======",
  "const grenze = 20;",
  ">>>>>>> ENDE",
].join("\n");
/* ab 2.50: Rückmeldung bei einem Formatfehler – nur die Form, nie Inhalt oder Lösung */
export const FORMAT_ERINNERUNG = "Form eines ERSETZEN-Blocks (jede Markierung allein in einer Zeile): „<<<<<<< ERSETZEN <pfad>“, dann die vorhandenen Zeilen, dann genau „=======“, dann die geänderten Zeilen, dann „>>>>>>> ENDE“.";

const kurz = (v, n) => String(v == null ? "" : v).slice(0, n);
function pfadSaeubern(p, T) {
  let x = String(p || "").trim();
  const vor = x;
  x = x.replace(/^[`"'*]+|[`"'*:]+$/g, "").replace(/^\.\//, "").replace(/^[ab]\//, "");
  if (x !== vor) T.add("Pfadangabe bereinigt");
  return x;
}
function zaunEntfernen(zeilen, T) {
  if (zeilen.length >= 2 && /^```[\w-]*\s*$/.test(zeilen[0]) && /^```\s*$/.test(zeilen[zeilen.length - 1])) {
    T.add("Codezaun im Block entfernt");
    return zeilen.slice(1, -1);
  }
  return zeilen;
}

/* Rohtext → Struktur. Liest nur; prüft noch nicht gegen Dateien (das macht aenderungenZuDiff). */
export function antwortZerlegen(text, { abbruch = null } = {}) {
  const T = new Set();
  const F = [];
  const fehlend = [];
  let roh = String(text == null ? "" : text);
  if (!roh.trim()) return { ok: false, klasse: "modell", fehler: ["leere Antwort"], fehlend: [], toleranzen: [], formatart: "leer", abgeschnitten: false, meta: {}, aenderungen: [] };
  if (/\r\n/.test(roh)) T.add("Windows-Zeilenenden");
  roh = roh.replace(/\r\n?/g, "\n");
  // Denkprozess mancher Modelle (<think>…</think>) gehört nicht zur Antwort
  if (/<think>[\s\S]*?<\/think>/.test(roh)) (roh = roh.replace(/<think>[\s\S]*?<\/think>/g, "")), T.add("Denkabschnitt entfernt");
  const Z = roh.split("\n");
  const meta = {};
  const aenderungen = [];
  let ende = false,
    offen = null,
    teil = null,
    i = 0;
  const START = /^\s*<{7}\s+(ERSETZEN|NEUE_DATEI|NEU)\s+(\S+)\s*$/i;
  for (; i < Z.length; i++) {
    const z = Z[i];
    if (offen) {
      if (/^\s*>{7}\s*(ENDE)?\s*$/i.test(z)) {
        if (offen.art === "ersetzen" && teil !== "ersetzen") {
          F.push(offen.datei + ": Block ohne Trennzeile „=======“");
          offen = null;
          continue;
        }
        offen.suchen = zaunEntfernen(offen._s, T);
        offen.ersetzen = zaunEntfernen(offen._e, T);
        delete offen._s;
        delete offen._e;
        aenderungen.push(offen);
        offen = null;
        continue;
      }
      if (offen.art === "ersetzen" && teil === "suchen" && /^\s*={7}\s*$/.test(z)) {
        teil = "ersetzen";
        continue;
      }
      // ab 2.50: Trennzeile mit 5–12 statt genau 7 Gleichheitszeichen (reine Form; eine Zeile nur aus „=“ ist in
      // JavaScript kein gültiger Code und kann darum nicht Teil des Suchtextes sein). Wird vermerkt.
      if (offen.art === "ersetzen" && teil === "suchen" && /^\s*={5,12}\s*$/.test(z)) {
        T.add("Trennzeile mit abweichender Zahl „=“");
        teil = "ersetzen";
        continue;
      }
      if (START.test(z) || z.trim() === ENDE_ZEILE) {
        F.push(offen.datei + ": Block nicht abgeschlossen");
        offen = null;
        i--;
        continue;
      }
      (offen.art === "neu" || teil === "ersetzen" ? offen._e : offen._s).push(z);
      continue;
    }
    let m;
    if ((m = START.exec(z))) {
      const art = /^ERSETZEN$/i.test(m[1]) ? "ersetzen" : "neu";
      offen = { art, datei: pfadSaeubern(m[2], T), _s: [], _e: [] };
      teil = art === "ersetzen" ? "suchen" : "inhalt";
      continue;
    }
    if (z.trim() === ENDE_ZEILE || /^\W*=== ?ANTWORT ENDE ?===\W*$/.test(z.trim())) {
      if (z.trim() !== ENDE_ZEILE) T.add("Ende-Zeile mit Zierrat");
      ende = true;
      break;
    }
    if ((m = /^\s*[-*#>\s]*\**\s*([A-Za-zÄÖÜäöü]{4,20})\s*\**\s*:\s*\**\s*(.*)$/.exec(z)) && META[m[1].toUpperCase()]) {
      if (/^\s*[-*#>]|\*\*/.test(z)) T.add("Markdown-Zierrat um Schlüssel");
      meta[META[m[1].toUpperCase()]] = m[2].replace(/\*+\s*$/, "").trim();
      continue;
    }
    if (/^\s*```[\w-]*\s*$/.test(z)) {
      T.add("Codezaun außerhalb der Blöcke ignoriert");
      continue;
    }
  }
  const nachEnde = ende ? Z.slice(i + 1).join("\n").trim() : "";
  let abgeschnitten = false;
  if (offen) (abgeschnitten = true), F.push(offen.datei + ": Antwort endet mitten im Block");
  else if (!ende) {
    // Ohne Ende-Zeile ist eine vollständige Antwort nur belegt, wenn der KI-Worker einen regulären Abschluss meldet
    if (abbruch === "stop" && aenderungen.length) T.add("Ende-Zeile fehlt (Modell meldet regulären Abschluss)");
    else (abgeschnitten = !!aenderungen.length || abbruch === "laenge"), F.push("Ende-Zeile fehlt");
  }
  if (abbruch === "laenge") abgeschnitten = true;
  if (nachEnde) T.add("Text nach der Ende-Zeile ignoriert");
  // Pflichtangaben
  const r = {
    ursache: kurz(meta.ursache, 600),
    wahrscheinlichkeit: (() => {
      const n = Number(String(meta.wahrscheinlichkeit || "").replace(",", ".").replace(/%$/, ""));
      if (!Number.isFinite(n)) return null;
      return n > 1 && n <= 100 && /%$/.test(String(meta.wahrscheinlichkeit)) ? n / 100 : n;
    })(),
    risiko: kurz(meta.risiko, 400),
    begruendung: kurz(meta.begruendung, 1500),
    tests: String(meta.tests || "")
      .split(/[,;\s]+/)
      .map((x) => x.replace(/^[`"']+|[`"']+$/g, ""))
      .filter((x) => TEST_RE.test(x))
      .slice(0, 6),
  };
  if (!r.ursache) fehlend.push("URSACHE");
  if (r.wahrscheinlichkeit == null || r.wahrscheinlichkeit < 0 || r.wahrscheinlichkeit > 1) fehlend.push("WAHRSCHEINLICHKEIT");
  if (!aenderungen.length) fehlend.push("Änderungsblock");
  for (const a of aenderungen) {
    if (!PFAD_RE.test(a.datei) || /(^|\/)\.\.(\/|$)/.test(a.datei)) F.push(a.datei + ": ungültiger Pfad");
    if (a.art === "ersetzen" && !a.suchen.join("\n").trim()) F.push(a.datei + ": leerer Suchtext");
    if (a.art === "neu" && !TEST_RE.test(a.datei)) F.push(a.datei + ": neue Dateien nur als Test (tests/*.spec.mjs)");
  }
  const code = aenderungen.some((a) => /^(js|server)\//.test(a.datei));
  if (code && !aenderungen.some((a) => TEST_RE.test(a.datei))) fehlend.push("Regressionstest");
  let klasse = null;
  if (abgeschnitten) klasse = "abgeschnitten";
  else if (F.some((f) => /neue Dateien nur als Test/.test(f))) klasse = "sicherheit";
  else if (F.length || fehlend.length) klasse = "format";
  // Altes JSON-Format (bis 2.48) weiterhin lesbar – nur wenn KEINE Blöcke vorhanden sind
  if (!aenderungen.length) {
    const alt = altesJsonLesen(roh);
    if (alt) return { ...alt, toleranzen: [...T, "altes JSON-Format"], formatart: "json", abgeschnitten: false };
  }
  for (const f of fehlend) F.push(f + " fehlt");
  return { ok: !klasse, klasse, fehler: F, fehlend, toleranzen: [...T], formatart: aenderungen.length || Object.keys(meta).length ? "bloecke" : "unbekannt", abgeschnitten, ende, meta: r, aenderungen };
}

function altesJsonLesen(t0) {
  let t = t0.trim();
  const m = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) t = m[1].trim();
  const a = t.indexOf("{"),
    e = t.lastIndexOf("}");
  let o = null;
  try {
    o = a >= 0 && e > a ? JSON.parse(t.slice(a, e + 1)) : null;
  } catch {
    o = null;
  }
  if (!o || typeof o !== "object" || typeof o.diff !== "string" || !/^\+\+\+ b\//m.test(o.diff)) return null;
  // wie bis 2.48: fehlende Wahrscheinlichkeit zählt als 0 (→ „unsicher“, kein Zweig)
  const w = Number(o.wahrscheinlichkeit);
  const meta = { ursache: kurz(o.ursache, 600), wahrscheinlichkeit: Number.isFinite(w) ? Math.max(0, Math.min(1, w)) : 0, risiko: kurz(o.risiko, 400), begruendung: kurz(o.begruendung, 1500), tests: (Array.isArray(o.tests) ? o.tests : []).map((x) => kurz(x, 120)).filter((x) => TEST_RE.test(x)).slice(0, 6) };
  const fehlend = [];
  if (!meta.ursache) fehlend.push("URSACHE");
  return { ok: !fehlend.length, klasse: fehlend.length ? "format" : null, fehler: fehlend.map((f) => f + " fehlt"), fehlend, meta, aenderungen: [], diff: kurz(o.diff, 30000), dateien: (Array.isArray(o.dateien) ? o.dateien : []).slice(0, 8).map((x) => kurz(x, 120)) };
}

/* ---------- Änderungen gegen die vorhandenen Dateien prüfen und in einen unified diff umwandeln ---------- */
function finden(inhalt, suchZeilen, T) {
  const s = suchZeilen.join("\n");
  const n1 = inhalt.split(s).length - 1;
  if (n1 === 1) {
    const i = inhalt.indexOf(s);
    return { ok: true, von: i, bis: i + s.length };
  }
  if (n1 > 1) return { ok: false, grund: "Suchtext kommt " + n1 + "-mal vor (nicht eindeutig)" };
  // Toleranz: nur Leerzeichen am Zeilenende dürfen abweichen; Zeilen müssen sonst exakt (inkl. Einrückung) passen
  const L = inhalt.split("\n");
  const S = suchZeilen.map((z) => z.replace(/\s+$/, ""));
  const treffer = [];
  for (let i = 0; i + S.length <= L.length; i++) {
    let ok = true;
    for (let j = 0; j < S.length && ok; j++) ok = L[i + j].replace(/\s+$/, "") === S[j];
    if (ok) treffer.push(i);
  }
  if (treffer.length !== 1) return { ok: false, grund: treffer.length ? "Suchtext kommt " + treffer.length + "-mal vor (nicht eindeutig)" : "Suchtext nicht im vorhandenen Code gefunden" };
  T.add("Leerzeichen am Zeilenende des Suchtexts ignoriert");
  let von = 0;
  for (let k = 0; k < treffer[0]; k++) von += L[k].length + 1;
  let bis = von;
  for (let k = treffer[0]; k < treffer[0] + S.length; k++) bis += L[k].length + (k < treffer[0] + S.length - 1 ? 1 : 0);
  return { ok: true, von, bis };
}

function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 8 << 20 });
  return { status: r.status, out: (r.stdout || "") + (r.stderr || "") };
}

/* root: Arbeitskopie (gleicher Stand wie für die Tests). lesen(datei) → Inhalt oder null. Ergebnis: diff oder Fehler mit Klasse. */
export function aenderungenZuDiff(root, aenderungen, { erlaubteDateien = [], lesen } = {}) {
  const T = new Set();
  const F = [];
  const lies = lesen || ((d) => (existsSync(join(root, d)) ? readFileSync(join(root, d), "utf8") : null));
  const frei = new Set(erlaubteDateien);
  const jeDatei = new Map();
  for (const a of aenderungen) {
    if (!jeDatei.has(a.datei)) jeDatei.set(a.datei, []);
    jeDatei.get(a.datei).push(a);
  }
  const tmp = mkdtempSync(join(tmpdir(), "ki-antwort-"));
  const teile = [];
  let klasse = null;
  const fehler = (k, f) => (F.push(f), (klasse = klasse || k));
  try {
    for (const [datei, liste] of jeDatei) {
      const alt = lies(datei);
      if (liste.some((a) => a.art === "neu")) {
        if (liste.length > 1) fehler("format", datei + ": neue Datei mehrfach oder zusätzlich geändert");
        else if (alt != null) fehler("kontext", datei + ": Datei existiert bereits (vorhandene Tests nur mit ERSETZEN ergänzen)");
        else {
          const z = liste[0].ersetzen;
          if (!z.join("").trim()) fehler("format", datei + ": neue Datei ist leer");
          else teile.push(["--- /dev/null", "+++ b/" + datei, "@@ -0,0 +1," + z.length + " @@", ...z.map((x) => "+" + x)].join("\n"));
        }
        continue;
      }
      if (alt == null) {
        fehler("kontext", datei + ": Datei nicht vorhanden");
        continue;
      }
      if (!/^tests\//.test(datei) && frei.size && !frei.has(datei)) {
        fehler("kontext", datei + ": nicht unter den analysierten Dateien");
        continue;
      }
      const B = [];
      for (const a of liste) {
        const f = finden(alt, a.suchen, T);
        if (!f.ok) {
          fehler("kontext", datei + ": " + f.grund);
          continue;
        }
        B.push({ ...f, neu: a.ersetzen.join("\n") });
      }
      if (B.length !== liste.length) continue;
      B.sort((x, y) => x.von - y.von);
      if (B.some((b, k) => k && b.von < B[k - 1].bis)) {
        fehler("format", datei + ": Änderungen überlappen sich");
        continue;
      }
      let neu = "",
        p = 0;
      for (const b of B) (neu += alt.slice(p, b.von) + b.neu), (p = b.bis);
      neu += alt.slice(p);
      if (neu === alt) {
        fehler("format", datei + ": Änderung ändert nichts");
        continue;
      }
      mkdirSync(dirname(join(tmp, "a", datei)), { recursive: true });
      mkdirSync(dirname(join(tmp, "b", datei)), { recursive: true });
      writeFileSync(join(tmp, "a", datei), alt);
      writeFileSync(join(tmp, "b", datei), neu);
      const r = git(["-c", "core.quotepath=off", "diff", "--no-index", "--no-color", "--no-prefix", "-U3", "a/" + datei, "b/" + datei], tmp);
      if (r.status !== 1) {
        fehler("modell", datei + ": Diff nicht erzeugbar");
        continue;
      }
      // Kopf vereinheitlichen: nur ---/+++ und Abschnitte (diff --git/index-Zeilen entfallen)
      const z = r.out.split("\n").filter((x) => !/^(diff --git |index )/.test(x));
      const out = z.join("\n").replace(/\n+$/, "");
      teile.push(out);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  if (F.length) return { ok: false, klasse, fehler: F, toleranzen: [...T] };
  return { ok: true, diff: teile.join("\n") + "\n", dateien: [...jeDatei.keys()], toleranzen: [...T] };
}

/* Titel neuer Tests aus dem Diff (für den Gegentest ohne Korrektur) */
export function neueTestTitel(diff) {
  const T = [];
  let datei = null;
  for (const z of String(diff || "").split("\n")) {
    const m = /^\+\+\+ b\/(.+)$/.exec(z);
    if (m) {
      datei = m[1].trim();
      continue;
    }
    if (!datei || !TEST_RE.test(datei) || !z.startsWith("+")) continue;
    const t = /^\+\s*test\s*\(\s*(["'`])((?:(?!\1).){3,160})\1/.exec(z);
    if (t) T.push({ datei, titel: t[2] });
  }
  return T;
}

/* ---------- Diagnose (nur technische Metadaten; Auszug nur, wenn sicher) ---------- */
// Zeilen, die GitHub Actions als Befehl deuten könnte, werden unschädlich gemacht (::set-output, ::add-mask, ::stop-commands …)
export function protokollSicher(t) {
  return String(t || "")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/^(\s*)::/gm, "$1: :")
    .replace(/^(\s*)##\[/gm, "$1# #[")
    .replace(/`{3,}/g, "ʼʼʼ");
}
export function diagnose({ text = "", zerlegung = null, umwandlung = null, ki = {}, eingabeZeichen = 0, versuch = 0, auszugErlaubt = false, schwaerzen = null, auszugMax = 1200 } = {}) {
  const t = String(text || "");
  const D = {
    versuch,
    modell: kurz(ki.modell || "?", 80),
    eingabeZeichen,
    eingabeToken: Number.isFinite(ki.tokenEin) ? ki.tokenEin : null,
    ausgabeZeichen: t.length,
    ausgabeToken: Number.isFinite(ki.tokenAus) ? ki.tokenAus : null,
    maxToken: Number.isFinite(ki.maxToken) ? ki.maxToken : null,
    abbruch: kurz(ki.abbruch || "unbekannt", 20),
    dauerMs: Number.isFinite(ki.dauerMs) ? ki.dauerMs : null,
    neurons: Number.isFinite(ki.neurons) ? ki.neurons : null,
    formatart: zerlegung ? zerlegung.formatart : "keine",
    endeZeile: !!(zerlegung && zerlegung.ende),
    bloecke: zerlegung ? (zerlegung.aenderungen || []).length : 0,
    toleranzen: [...new Set([...((zerlegung && zerlegung.toleranzen) || []), ...((umwandlung && umwandlung.toleranzen) || [])])],
    fehlend: (zerlegung && zerlegung.fehlend) || [],
    klasse: (zerlegung && zerlegung.klasse) || (umwandlung && !umwandlung.ok && umwandlung.klasse) || null,
    validierung: zerlegung && zerlegung.ok && (!umwandlung || umwandlung.ok) ? "gültig" : "abgelehnt",
    fehler: [...((zerlegung && zerlegung.fehler) || []), ...((umwandlung && !umwandlung.ok && umwandlung.fehler) || [])].map((f) => kurz(f, 160)).slice(0, 8),
    struktur: { zeilen: t ? t.split("\n").length : 0, beginntMitKlammer: /^\s*[{[]/.test(t), codezaeune: (t.match(/```/g) || []).length, blockStarts: (t.match(/^\s*<{7}/gm) || []).length },
  };
  // Auszug: nur bei rein öffentlichen Eingaben (Übung), geschwärzt, begrenzt, ohne Workflow-Befehle. Sonst keiner.
  if (auszugErlaubt && typeof schwaerzen === "function" && t) {
    const s = schwaerzen(t.slice(0, auszugMax * 2));
    D.auszug = protokollSicher(s.text).slice(0, auszugMax);
    D.auszugGeschwaerzt = s.geschwaerzt;
  } else D.auszug = null;
  return D;
}
export function diagnoseText(D) {
  const z = [];
  z.push(
    "Versuch " + D.versuch + ": Modell `" + D.modell + "` · Eingabe " + D.eingabeZeichen + " Zeichen" + (D.eingabeToken != null ? " / " + D.eingabeToken + " Token" : "") + " · Ausgabe " + D.ausgabeZeichen + " Zeichen" + (D.ausgabeToken != null ? " / " + D.ausgabeToken + " Token" : "") + (D.maxToken ? " (Grenze " + D.maxToken + ")" : "") + " · Abbruchgrund " + D.abbruch + (D.dauerMs != null ? " · " + Math.round(D.dauerMs / 100) / 10 + " s" : "") + (D.neurons != null ? " · " + D.neurons + " Neurons" : ""),
  );
  z.push("  Format " + D.formatart + " · Ende-Zeile " + (D.endeZeile ? "ja" : "nein") + " · Blöcke " + D.bloecke + " · Validierung " + D.validierung + (D.klasse ? " (Klasse: " + D.klasse + ")" : ""));
  if (D.fehlend.length) z.push("  fehlend: " + D.fehlend.join(", "));
  if (D.fehler.length) z.push("  Gründe: " + D.fehler.join("; "));
  if (D.toleranzen.length) z.push("  tolerierte Formabweichungen (Inhalt unverändert): " + D.toleranzen.join(", "));
  z.push("  Struktur: " + D.struktur.zeilen + " Zeilen, " + D.struktur.codezaeune + " Codezäune, " + D.struktur.blockStarts + " Blockanfänge" + (D.struktur.beginntMitKlammer ? ", beginnt mit Klammer" : ""));
  return protokollSicher(z.join("\n"));
}
