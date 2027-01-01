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
export const META = Object.freeze({ URSACHE: "ursache", WAHRSCHEINLICHKEIT: "wahrscheinlichkeit", RISIKO: "risiko", BEGRUENDUNG: "begruendung", "BEGRÜNDUNG": "begruendung", TESTS: "tests", DATEI: "datei", FUNKTION: "funktion", SUCHE: "suche", VERGLEICH: "vergleich" });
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
/* ab 2.51: alternative Verfahren (gleiche Meta-Zeilen, gleiche Ende-Zeile, gleiche strenge Prüfung danach).
   funktion – das Modell gibt die VOLLSTÄNDIGE neue Fassung genau einer vorhandenen Funktion; das Werkzeug ersetzt die
              Funktion als Ganzes (kein Suchtext, keine Trennzeile). Für Modelle, die Suchen/Ersetzen nicht sauber treffen.
   zeilen   – strukturierte Einzeländerungen über Zeilennummern der (nummerierten) Ausschnitte: ALT (vorhandene Zeile)
              und NEU (Ersatz). Das Werkzeug prüft ALT gegen die Datei. Für kleine, genau lokalisierte Fehler.
   In allen Verfahren gilt die Herkunftsprüfung (herkunftPruefen): Jede hinzugefügte Zeile muss wörtlich (bis auf
   Leerzeichen am Rand) in der Modellantwort stehen. Das Werkzeug kann so Form anpassen, aber nie eigenen Inhalt ergänzen. */
export const VERFAHREN = Object.freeze(["bloecke", "funktion", "zeilen", "zweistufig", "gezielt", "sparsam"]); // sparsam (ab 2.63): wie gezielt, ohne KI-Analyse bei eindeutiger fester Analyse
/* ab 2.57: gezielt = mehrstufige, begrenzte Informationsbeschaffung. Schritt 1: Analyse mit Dateiübersicht; das Modell nennt
   Suchbegriffe (Bezeichner oder sichtbare Texte), das Werkzeug liefert begrenzte Fundstellen NUR aus freigegebenem
   Programmcode. Schritt 2: Korrektur im Blockformat mit diesen Fundstellen. Keine zusätzlichen KI-Aufrufe (Grenze 3). */
const FORMAT_KOPF = FORMAT_TEXT.split("\n").slice(0, 7).join("\n");
const FORMAT_FUSS = ["", "Für den Regressionstest eine NEUE Testdatei (vollständiger Inhalt):", "<<<<<<< NEUE_DATEI tests/<kurzer-name>.spec.mjs", "<Inhalt>", ">>>>>>> ENDE", "", "Als allerletzte Zeile genau:", ENDE_ZEILE].join("\n");
export const FORMAT_FUNKTION = [
  FORMAT_KOPF,
  "Danach für jede zu ändernde Funktion GENAU EINEN Block mit der vollständigen neuen Fassung der Funktion (von „function“ bis zur schließenden Klammer):",
  "<<<<<<< FUNKTION <pfad/zur/datei> <funktionsname>",
  "<vollständige Funktion mit Korrektur>",
  ">>>>>>> ENDE",
  FORMAT_FUSS,
  "",
  "Beispiel nur zur Form (erfundene Datei):",
  "<<<<<<< FUNKTION js/beispiel.js verdoppeln",
  "function verdoppeln(x) {",
  "  return x * 2;",
  "}",
  ">>>>>>> ENDE",
].join("\n");
export const FORMAT_ZEILEN = [
  FORMAT_KOPF,
  "Die Codeausschnitte sind mit Zeilennummern versehen („123| code“). Danach je geänderter Zeile ein Block:",
  "<<<<<<< ZEILE <pfad/zur/datei> <zeilennummer>",
  "ALT: <die vorhandene Zeile ohne Nummer, genau wie im Ausschnitt>",
  "NEU: <die neue Zeile> (mehrere NEU-Zeilen erlaubt; eine einzelne leere „NEU:“-Zeile löscht die Zeile)",
  ">>>>>>> ENDE",
  FORMAT_FUSS,
  "",
  "Beispiel nur zur Form (erfundene Datei):",
  "<<<<<<< ZEILE js/beispiel.js 12",
  "ALT: const grenze = 10;",
  "NEU: const grenze = 20;",
  ">>>>>>> ENDE",
].join("\n");
export const FORMAT_ANALYSE = [
  "Antworte AUSSCHLIESSLICH mit diesen Zeilen (noch KEIN Code, keine Codezäune):",
  "URSACHE: <ein Satz>",
  "WAHRSCHEINLICHKEIT: <Zahl zwischen 0 und 1>",
  "DATEI: <pfad der Datei mit dem Fehler>",
  "FUNKTION: <name der Funktion mit dem Fehler>",
  "BEGRUENDUNG: <höchstens drei Sätze in einer Zeile>",
  ENDE_ZEILE,
].join("\n");
export const FORMAT_GEZIELT = [
  "Antworte AUSSCHLIESSLICH mit diesen Zeilen (noch KEIN Code, keine Codezäune):",
  "URSACHE: <ein Satz – vermutete Ursache, auch wenn die Stelle noch nicht sichtbar ist>",
  "WAHRSCHEINLICHKEIT: <Zahl zwischen 0 und 1>",
  "DATEI: <pfad der vermutlich betroffenen Datei aus der Dateiübersicht oder leer>",
  "FUNKTION: <name der vermutlich betroffenen Funktion oder leer>",
  "SUCHE: <1 bis 4 Suchbegriffe, durch ; getrennt – Funktionsnamen, Bezeichner oder wörtliche Texte, die im gesuchten Code stehen müssten>",
  "BEGRUENDUNG: <höchstens drei Sätze in einer Zeile>",
  ENDE_ZEILE,
].join("\n");
export const formatFuer = (v) => (v === "funktion" || v === "zweistufig" ? FORMAT_FUNKTION : v === "zeilen" ? FORMAT_ZEILEN : FORMAT_TEXT);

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
  // ab 2.66: einzelner Zaun nur am Anfang oder nur am Ende des Blocks (eine Zeile „```“ ist nie gültiger Code)
  if (zeilen.length && /^\s*```[\w-]*\s*$/.test(zeilen[0])) return T.add("einzelner Codezaun im Block entfernt"), zeilen.slice(1);
  if (zeilen.length && /^\s*```\s*$/.test(zeilen[zeilen.length - 1])) return T.add("einzelner Codezaun im Block entfernt"), zeilen.slice(0, -1);
  return zeilen;
}

/* ab 2.66: −/+-Zeilen eines Blocks ohne Trennzeile. Eindeutig nur, wenn JEDE nicht leere Zeile mit „-“, „+“ oder (als
   unveränderter Kontext) genau einem Leerzeichen beginnt, mindestens eine Zeile entfernt oder ergänzt wird und der
   Suchtext (Kontext + entfernte Zeilen) nicht leer ist. Abschnittsköpfe „@@ … @@“ werden übergangen. */
export function plusMinusLesen(zeilen) {
  const suchen = [],
    ersetzen = [];
  let pm = 0;
  for (const z of zeilen) {
    if (/^@@.*@@\s*.*$/.test(z) && /^@@/.test(z)) continue;
    if (/^-{3}\s|^\+{3}\s/.test(z)) return { ok: false, grund: "Dateikopf im Block" };
    if (z === "" || /^\s*$/.test(z)) {
      suchen.push("");
      ersetzen.push("");
      continue;
    }
    // eine Zeile nur aus Strichen/Gleichheitszeichen ist eine missratene Trennzeile, keine Codezeile → nicht eindeutig
    if (/^[-+=]{3,}\s*$/.test(z)) return { ok: false, grund: "Zeile „" + z.trim().slice(0, 12) + "“ wie eine Trennzeile: nicht eindeutig" };
    if (z[0] === "-") suchen.push(z.slice(1)), pm++;
    else if (z[0] === "+") ersetzen.push(z.slice(1)), pm++;
    else if (z[0] === " ") suchen.push(z.slice(1)), ersetzen.push(z.slice(1));
    else return { ok: false, grund: "Zeile ohne −/+-Markierung: nicht eindeutig" };
  }
  while (suchen.length && suchen[0] === "" && ersetzen[0] === "") suchen.shift(), ersetzen.shift();
  while (suchen.length && suchen[suchen.length - 1] === "" && ersetzen[ersetzen.length - 1] === "") suchen.pop(), ersetzen.pop();
  if (!pm) return { ok: false, grund: "" };
  if (!suchen.join("").trim()) return { ok: false, grund: "nur ergänzte Zeilen ohne Bezugszeile: Stelle nicht eindeutig" };
  return { ok: true, suchen, ersetzen };
}
/* ab 2.66: Teil, dessen nicht leere Zeilen ALLE mit dem Zeichen beginnen → ohne dieses Zeichen; sonst null */
function markierungOhne(zeilen, zeichen) {
  const voll = zeilen.filter((z) => z.trim());
  if (!voll.length || !voll.every((z) => z[0] === zeichen && z[1] !== zeichen)) return null;
  return zeilen.map((z) => (z.trim() ? z.slice(1) : z));
}
/* ab 2.66: einheitliches Diff außerhalb der Blöcke. Strenge Regeln:
   - Kopf „--- a/<pfad>“ direkt gefolgt von „+++ b/<pfad>“; beide Pfade gleich (keine Umbenennung), „/dev/null“ nur links
     (neue Datei); Löschen einer Datei (rechts /dev/null) wird abgelehnt.
   - Abschnitte beginnen mit „@@ … @@“. Zeilen: „ “ Kontext, „-“ entfernt, „+“ ergänzt, leer = leere Kontextzeile.
   - Ein Abschnitt endet nur an einer klaren Grenze (nächster Abschnitt/Kopf, Block, Ende-Zeile, Codezaun, Textende, Leerzeile
     vor Nicht-Diff-Text). Eine unmarkierte Zeile mitten in Diff-Zeilen macht den Abschnitt unbrauchbar (Ablehnung) – sonst
     könnte eine nur teilweise gelesene Änderung angewendet werden.
   - Zeilenzahlen im Abschnittskopf sind nicht maßgeblich (gesucht wird nach Inhalt); Abweichungen werden vermerkt. */
export function diffLesen(Z, START) {
  const aenderungen = [],
    fehler = [],
    toleranzen = new Set();
  let imBlock = false;
  const istDiffZeile = (z) => z === "" || z[0] === " " || z[0] === "-" || z[0] === "+" || z[0] === "\\";
  for (let k = 0; k < Z.length; k++) {
    const z = Z[k];
    if (START && START.test(z)) imBlock = true;
    else if (imBlock && /^\s*[*`_]*\s*>{7}/.test(z)) imBlock = false;
    if (imBlock) continue;
    const m1 = /^---\s+(\S+)\s*$/.exec(z);
    const m2 = m1 && k + 1 < Z.length ? /^\+\+\+\s+(\S+)\s*$/.exec(Z[k + 1]) : null;
    if (!m1 || !m2) continue;
    const p = (x) => x.replace(/^[`"']+|[`"']+$/g, "").replace(/^[ab]\//, "");
    const links = p(m1[1]),
      rechts = p(m2[1]);
    k += 2;
    const abschnitte = [];
    let gestoert = false;
    while (k < Z.length && /^@@/.test(Z[k])) {
      const kopf = /^@@\s*-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s*@@/.exec(Z[k]);
      k++;
      const zeilen = [];
      for (; k < Z.length; k++) {
        const y = Z[k];
        if (/^@@/.test(y) || (/^---\s/.test(y) && /^\+\+\+\s/.test(Z[k + 1] || "")) || (START && START.test(y)) || y.trim() === ENDE_ZEILE || /^\s*```/.test(y)) break;
        if (y === "") {
          // Leerzeile: Kontext nur, wenn danach noch Diff-Zeilen dieses Abschnitts folgen
          let n = k + 1;
          while (n < Z.length && Z[n] === "") n++;
          if (n < Z.length && /^[ +-]/.test(Z[n]) && !/^---\s|^\+\+\+\s/.test(Z[n])) {
            zeilen.push(" ");
            continue;
          }
          break;
        }
        if (!istDiffZeile(y)) {
          // unmarkierte Zeile: wenn danach noch Diff-Zeilen kommen, ist der Abschnitt nicht eindeutig
          let n = k + 1;
          while (n < Z.length && Z[n].trim() && !/^@@/.test(Z[n]) && Z[n].trim() !== ENDE_ZEILE) {
            if (/^[+-]/.test(Z[n]) && !/^---\s|^\+\+\+\s/.test(Z[n])) gestoert = true;
            n++;
          }
          break;
        }
        if (y[0] === "\\") continue; // „\ No newline at end of file“
        zeilen.push(y);
      }
      abschnitte.push({ kopf, zeilen });
      if (gestoert) break;
    }
    k--;
    const name = rechts === "/dev/null" ? links : rechts;
    if (gestoert) {
      fehler.push(name + ": Diff-Abschnitt enthält unmarkierte Zeilen zwischen Änderungszeilen (nicht eindeutig)");
      continue;
    }
    if (!abschnitte.length) {
      fehler.push(name + ": Diff ohne Abschnitt „@@ … @@“");
      continue;
    }
    if (rechts === "/dev/null") {
      fehler.push(links + ": Löschen einer Datei ist nicht erlaubt");
      continue;
    }
    if (links !== "/dev/null" && links !== rechts) {
      fehler.push(links + " → " + rechts + ": abweichende Pfade im Diff-Kopf (Umbenennen nicht erlaubt)");
      continue;
    }
    if (links === "/dev/null") {
      const inhalt = [];
      let sauber = abschnitte.length === 1;
      for (const y of abschnitte[0].zeilen) {
        if (y[0] === "+") inhalt.push(y.slice(1));
        else if (y.trim()) sauber = false;
      }
      if (!sauber) fehler.push(rechts + ": neue Datei im Diff enthält nicht nur ergänzte Zeilen");
      else aenderungen.push({ art: "neu", datei: rechts, suchen: [], ersetzen: inhalt });
      continue;
    }
    for (const a of abschnitte) {
      const pm = plusMinusLesen(a.zeilen);
      if (!pm.ok) {
        fehler.push(rechts + ": Diff-Abschnitt nicht verwendbar" + (pm.grund ? " (" + pm.grund + ")" : " (keine Änderung)"));
        continue;
      }
      if (a.kopf) {
        const b = a.kopf[2] == null ? 1 : Number(a.kopf[2]),
          d = a.kopf[4] == null ? 1 : Number(a.kopf[4]);
        if (b !== pm.suchen.length || d !== pm.ersetzen.length) toleranzen.add("Zeilenzahlen im Diff-Abschnittskopf ungenau (Inhalt maßgeblich)");
      }
      aenderungen.push({ art: "ersetzen", datei: rechts, suchen: pm.suchen, ersetzen: pm.ersetzen });
    }
  }
  return { aenderungen, fehler, toleranzen: [...toleranzen] };
}

/* Rohtext → Struktur. Liest nur; prüft noch nicht gegen Dateien (das macht aenderungenZuDiff). */
export function antwortZerlegen(text, { abbruch = null, testPflicht = true } = {}) {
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
  // ab 2.66: Markierungszeilen dürfen Markdown-Zierrat (**, `) und einen Doppelpunkt nach dem Schlüsselwort tragen (reine Form)
  const START = /^\s*[*`_]*\s*<{7}\s+(ERSETZEN|NEUE_DATEI|NEU|FUNKTION|ZEILE):?\s+(\S+?)(?:\s+(\S+?))?\s*[*`_]*\s*$/i;
  const ENDE_RE = /^\s*[*`_]*\s*>{7}\s*(ENDE)?\s*[*`_]*\s*$/i;
  for (; i < Z.length; i++) {
    const z = Z[i];
    if (offen) {
      if (ENDE_RE.test(z)) {
        if (!/^\s*>{7}\s*(ENDE)?\s*$/i.test(z)) T.add("Markdown-Zierrat um Markierungszeile");
        if (offen.art === "funktion" || offen.art === "zeile") {
          const b = offen;
          offen = null;
          if (b.art === "funktion") {
            b.neu = zaunEntfernen(b._e, T);
            if (!b.neu.join("").trim()) F.push(b.datei + ": leere Funktion");
          } else {
            const fremd = b._e.filter((x) => x.trim() && !/^\s*(ALT|NEU)\s*:/i.test(x));
            const alt = b._e.filter((x) => /^\s*ALT\s*:/i.test(x)).map((x) => x.replace(/^\s*ALT\s*:\s?/i, ""));
            b.neu = b._e.filter((x) => /^\s*NEU\s*:/i.test(x)).map((x) => x.replace(/^\s*NEU\s*:\s?/i, ""));
            if (fremd.length || alt.length !== 1 || !b.neu.length) F.push(b.datei + " Zeile " + b.zeile + ": Block braucht genau eine ALT- und mindestens eine NEU-Zeile");
            b.alt = alt[0] || "";
          }
          delete b._s;
          delete b._e;
          aenderungen.push(b);
          continue;
        }
        if (offen.art === "ersetzen" && teil !== "ersetzen") {
          // ab 2.66 (Blindtest fehler-13): Block ohne Trennzeile, aber vollständig als −/+-Zeilen geschrieben → eindeutig
          // rekonstruierbar. Alles andere (gemischte, unmarkierte oder nur hinzugefügte Zeilen) bleibt abgelehnt.
          const pm = plusMinusLesen(zaunEntfernen(offen._s, T));
          if (!pm.ok) {
            F.push(offen.datei + ": Block ohne Trennzeile „=======“" + (pm.grund ? " (" + pm.grund + ")" : ""));
            offen = null;
            continue;
          }
          T.add("Änderung als −/+-Zeilen ohne Trennzeile gelesen");
          offen.suchen = pm.suchen;
          offen.ersetzen = pm.ersetzen;
          delete offen._s;
          delete offen._e;
          aenderungen.push(offen);
          offen = null;
          continue;
        }
        offen.suchen = zaunEntfernen(offen._s, T);
        offen.ersetzen = zaunEntfernen(offen._e, T);
        // ab 2.66: beide Teile vollständig mit „-“ bzw. „+“ markiert → Alternative ohne Markierung. Verwendet wird sie nur,
        // wenn der Suchtext wörtlich NICHT gefunden wird (aenderungenZuDiff), damit gültiger Code nie umgedeutet wird.
        const alt = markierungOhne(offen.suchen, "-"), neuA = markierungOhne(offen.ersetzen, "+");
        if (alt && neuA) offen.alternativ = { suchen: alt, ersetzen: neuA };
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
      (offen.art !== "ersetzen" || teil === "ersetzen" ? offen._e : offen._s).push(z);
      continue;
    }
    let m;
    if ((m = START.exec(z))) {
      const w = m[1].toUpperCase();
      const art = w === "ERSETZEN" ? "ersetzen" : w === "FUNKTION" ? "funktion" : w === "ZEILE" ? "zeile" : "neu";
      offen = { art, datei: pfadSaeubern(m[2], T), _s: [], _e: [] };
      teil = art === "ersetzen" ? "suchen" : "inhalt";
      if (art === "funktion") {
        offen.name = String(m[3] || "").replace(/[()`"']/g, "");
        if (!/^[A-Za-z_$][\w$]{0,60}$/.test(offen.name)) F.push(offen.datei + ": Funktionsname fehlt oder ungültig");
      } else if (art === "zeile") {
        offen.zeile = /^\d{1,6}$/.test(String(m[3] || "")) ? Number(m[3]) : 0;
        if (!offen.zeile) F.push(offen.datei + ": Zeilennummer fehlt oder ungültig");
      } else if (m[3]) F.push(offen.datei + ": unerwartete Angabe nach dem Pfad");
      continue;
    }
    if (z.trim() === ENDE_ZEILE || /^\W*=== ?ANTWORT ENDE ?===\W*$/.test(z.trim())) {
      if (z.trim() !== ENDE_ZEILE) T.add("Ende-Zeile mit Zierrat");
      ende = true;
      break;
    }
    // ab 2.66: Diff-Zeilen („+…“, „-  name: …“ mit kleingeschriebenem Schlüssel) sind keine Metadaten
    if ((m = /^\s*[-*#>\s]*\**\s*([A-Za-zÄÖÜäöü]{4,20})\s*\**\s*:\s*\**\s*(.*)$/.exec(z)) && META[m[1].toUpperCase()] && z[0] !== "+" && !(z[0] === "-" && m[1] !== m[1].toUpperCase())) {
      if (/^\s*[-*#>]|\*\*/.test(z)) T.add("Markdown-Zierrat um Schlüssel");
      meta[META[m[1].toUpperCase()]] = m[2].replace(/\*+\s*$/, "").trim();
      continue;
    }
    if (/^\s*```[\w-]*\s*$/.test(z)) {
      T.add("Codezaun außerhalb der Blöcke ignoriert");
      continue;
    }
  }
  // ab 2.66: Einheitliches Diff-Format („--- a/…“, „+++ b/…“, „@@ … @@“) außerhalb der Blöcke – jeder Abschnitt wird zu
  // einem Suchen/Ersetzen-Block. Gelesen wird nur, was eindeutig ist; danach gelten dieselben Prüfungen wie für Blöcke.
  const df = diffLesen(Z.slice(0, ende ? i : Z.length), START);
  if (df.aenderungen.length || df.fehler.length) {
    for (const f of df.fehler) F.push(f);
    for (const a of df.aenderungen) aenderungen.push(a);
    if (df.aenderungen.length) T.add("Einheitliches Diff-Format gelesen (" + df.aenderungen.length + " Abschnitt(e))");
    for (const t of df.toleranzen) T.add(t);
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
    // ab 2.61: optional – Begründung mit Beleg, warum eine frühere Diagnose verworfen wird (scripts/ki-diagnosebuch.mjs)
    vergleich: kurz(meta.vergleich, 600),
    datei: kurz(meta.datei, 120).replace(/^[`"']+|[`"']+$/g, ""),
    funktion: kurz(meta.funktion, 80).replace(/[()`"']/g, "").trim(),
    tests: String(meta.tests || "")
      .split(/[,;\s]+/)
      .map((x) => x.replace(/^[`"']+|[`"']+$/g, ""))
      .filter((x) => TEST_RE.test(x))
      .slice(0, 6),
    suche: suchbegriffe(meta.suche),
  };
  if (!r.ursache) fehlend.push("URSACHE");
  if (r.wahrscheinlichkeit == null || r.wahrscheinlichkeit < 0 || r.wahrscheinlichkeit > 1) fehlend.push("WAHRSCHEINLICHKEIT");
  if (!aenderungen.length) fehlend.push("Änderungsblock");
  for (const a of aenderungen) {
    if (!PFAD_RE.test(a.datei) || /(^|\/)\.\.(\/|$)/.test(a.datei)) F.push(a.datei + ": ungültiger Pfad" + (/[^\x00-\x7f]|\s/.test(a.datei) ? " (ungültiger Dateiname: nur ASCII-Buchstaben, Ziffern, Punkt, Bindestrich, Unterstrich; keine Umlaute)" : ""));
    if (a.art === "ersetzen" && !a.suchen.join("\n").trim()) F.push(a.datei + ": leerer Suchtext");
    if (a.art === "neu" && !TEST_RE.test(a.datei)) F.push(a.datei + ": neue Dateien nur als Test (tests/*.spec.mjs)");
  }
  const code = aenderungen.some((a) => /^(js|server)\//.test(a.datei));
  if (testPflicht && code && !aenderungen.some((a) => TEST_RE.test(a.datei))) fehlend.push("Regressionstest");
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
  return { ok: !klasse, klasse, fehler: F, fehlend, toleranzen: [...T], formatart: df.aenderungen.length && df.aenderungen.length === aenderungen.length ? "diff" : aenderungen.length || Object.keys(meta).length ? "bloecke" : "unbekannt", abgeschnitten, ende, meta: r, aenderungen };
}

/* ab 2.57: Suchbegriffe des Modells – nur wörtliche Suche (kein regulärer Ausdruck), kurze druckbare Begriffe, höchstens 4 */
export function suchbegriffe(t) {
  const out = [];
  const roh = String(t || "");
  // Trennung mit „;“ (so verlangt); nur wenn keines vorkommt, gilt „, “ als Trenner
  for (let x of roh.split(/[;\n]/).length > 1 ? roh.split(/[;\n]/) : roh.split(/,(?=\s)/)) {
    x = x.replace(/^[\s`"'„“»«*]+|[\s`"'„“»«*.]+$/g, "").replace(/\(\)$/, "");
    if (x.length < 3 || x.length > 60 || /[<>{}\\]/.test(x) || !/^[\p{L}\p{N}_$ .,:%/-]+$/u.test(x)) continue;
    if (!out.some((o) => o.toLowerCase() === x.toLowerCase())) out.push(x);
    if (out.length >= 4) break;
  }
  return out;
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
  if (treffer.length > 1) return { ok: false, grund: "Suchtext kommt " + treffer.length + "-mal vor (nicht eindeutig)" };
  if (!treffer.length) return einrueckungFinden(L, S, T);
  T.add("Leerzeichen am Zeilenende des Suchtexts ignoriert");
  let von = 0;
  for (let k = 0; k < treffer[0]; k++) von += L[k].length + 1;
  let bis = von;
  for (let k = treffer[0]; k < treffer[0] + S.length; k++) bis += L[k].length + (k < treffer[0] + S.length - 1 ? 1 : 0);
  return { ok: true, von, bis };
}

/* ab 2.57: zweite Toleranz – alle Suchzeilen um DIESELBE Anzahl Leerzeichen verschoben (Lauf 22.12.2026, verbesserung-1:
   inhaltlich exakter Block, aber 2 Leerzeichen zu tief eingerückt). Nur bei genau einem Treffer, mindestens 2 nicht leeren
   Zeilen und nur Leerzeichen; der Ersatz wird um denselben Betrag verschoben. Inhalt muss sonst Zeichen für Zeichen passen. */
const einr = (z) => z.length - z.replace(/^ +/, "").length;
export const EINRUECKUNG_EINZEL_MIN = 25;
function einrueckungFinden(L, S, T) {
  const nichtLeer = S.filter((z) => z.trim());
  const nein = { ok: false, grund: "Suchtext nicht im vorhandenen Code gefunden" };
  // ab 2.61 (Blindtest fehler-9, 28.12.2026): auch EINE Zeile, wenn sie markant ist (mindestens EINRUECKUNG_EINZEL_MIN
  // Zeichen ohne Einrückung, enthält Buchstaben, keine reine Klammer). Eindeutigkeit wird unten wie bisher verlangt.
  const einzelnOk = nichtLeer.length === 1 && nichtLeer[0].trim().length >= EINRUECKUNG_EINZEL_MIN && /[A-Za-z]{3}/.test(nichtLeer[0]);
  if ((nichtLeer.length < 2 && !einzelnOk) || S.some((z) => /^\s*\t/.test(z))) return nein;
  const treffer = [];
  for (let i = 0; i + S.length <= L.length; i++) {
    let d = null,
      ok = true;
    for (let j = 0; j < S.length && ok; j++) {
      const a = L[i + j].replace(/\s+$/, ""),
        b = S[j];
      if (!b.trim()) ok = !a.trim();
      else if (a.trim() !== b.trim() || /^\s*\t/.test(a)) ok = false;
      else {
        const dd = einr(a) - einr(b);
        if (d === null) d = dd;
        else ok = dd === d;
      }
    }
    if (ok && d) treffer.push({ i, d });
  }
  if (treffer.length > 1) return { ok: false, grund: "Suchtext kommt " + treffer.length + "-mal vor (nicht eindeutig, Einrückung abweichend)" };
  if (!treffer.length) {
    // ab 2.61: konkrete Rückmeldung – Inhalt passt Zeile für Zeile, nur die Einrückung nicht (uneinheitlich)
    const T0 = S.map((z) => z.trim());
    for (let i = 0; i + S.length <= L.length; i++) if (T0.every((t, j) => L[i + j].trim() === t)) return { ok: false, grund: "Suchtext nicht im vorhandenen Code gefunden (Inhalt ab Zeile " + (i + 1) + " gleich, aber Einrückung abweichend – Einrückung exakt übernehmen)" };
    return nein;
  }
  const { i, d } = treffer[0];
  T.add("Einrückung des Suchtexts einheitlich um " + d + " Leerzeichen angepasst");
  const r = bereich(L, i, i + S.length - 1);
  return { ok: true, ...r, verschiebung: d };
}
const verschieben = (zeilen, d) => (!d ? zeilen : zeilen.map((z) => (!z.trim() ? z : d > 0 ? " ".repeat(d) + z : z.slice(Math.min(-d, einr(z))))));

/* ab 2.51: Zeilenbereich [a, b] (0-basiert, einschließlich) → Zeichenbereich im Text */
function bereich(L, a, b) {
  let von = 0;
  for (let k = 0; k < a; k++) von += L[k].length + 1;
  let bis = von;
  for (let k = a; k <= b; k++) bis += L[k].length + (k < b ? 1 : 0);
  return { von, bis };
}
/* Funktion als Ganzes: Deklaration genau einmal in der Datei; Ende = erste folgende Zeile mit derselben Einrückung, die
   mit „}“ beginnt (Quelltext ist einheitlich formatiert). Die neue Fassung muss dieselbe Funktion deklarieren. */
export function funktionFinden(alt, a, T) {
  const L = alt.split("\n");
  const esc = String(a.name || "").replace(/[$]/g, "\\$");
  const re = new RegExp("^(\\s*)(?:export\\s+)?(?:async\\s+)?function\\s*\\*?\\s*" + esc + "\\s*\\(");
  const treffer = [];
  L.forEach((z, i) => re.test(z) && treffer.push(i));
  if (treffer.length !== 1) return { ok: false, grund: "Funktion „" + a.name + "“ " + (treffer.length ? treffer.length + "-mal deklariert" : "nicht gefunden") };
  const s0 = treffer[0];
  const einr = re.exec(L[s0])[1];
  let e0 = -1;
  if (/\}\s*;?\s*$/.test(L[s0]) && /\{/.test(L[s0])) e0 = s0;
  else for (let i = s0 + 1; i < L.length; i++) if (L[i].startsWith(einr + "}") && !/^\s/.test(L[i].slice(einr.length))) {
    e0 = i;
    break;
  }
  if (e0 < 0) return { ok: false, grund: "Ende der Funktion „" + a.name + "“ nicht bestimmbar" };
  const neu = a.neu.slice();
  while (neu.length && !neu[0].trim()) neu.shift();
  while (neu.length && !neu[neu.length - 1].trim()) neu.pop();
  if (!neu.length || !re.test(neu[0].replace(/^\s*/, einr))) return { ok: false, klasse: "format", grund: "neue Fassung deklariert nicht die Funktion „" + a.name + "“" };
  // Einrückung der ersten Zeile an die Datei anpassen (reine Form); der Rest bleibt wie vom Modell geliefert
  if (!neu[0].startsWith(einr) || /^\s/.test(neu[0].slice(einr.length))) {
    const vorher = (neu[0].match(/^\s*/) || [""])[0];
    if (vorher !== einr) {
      T.add("Einrückung der Funktion an die Datei angepasst");
      for (let k = 0; k < neu.length; k++) if (neu[k].startsWith(vorher)) neu[k] = einr + neu[k].slice(vorher.length);
    }
  }
  return { ok: true, ...bereich(L, s0, e0), neu: neu.join("\n") };
}
/* Einzelzeile: ALT muss (bis auf Leerzeichen am Rand) der Zeile entsprechen. Weicht nur die Nummer ab und steht ALT
   im Umkreis von ±10 Zeilen genau einmal, wird diese Zeile genommen (vermerkt). NEU ohne Einrückung erhält die der
   ersetzten Zeile (reine Form). */
export function zeileFinden(alt, a, T) {
  const L = alt.split("\n");
  const soll = String(a.alt || "").trim();
  if (!soll) return { ok: false, klasse: "format", grund: "Zeile " + a.zeile + ": ALT ist leer" };
  let i = a.zeile - 1;
  if (!(i >= 0 && i < L.length && L[i].trim() === soll)) {
    const kand = [];
    for (let k = Math.max(0, a.zeile - 11); k < Math.min(L.length, a.zeile + 10); k++) if (L[k].trim() === soll) kand.push(k);
    if (kand.length !== 1) return { ok: false, grund: "Zeile " + a.zeile + ": ALT passt nicht zur Datei" + (kand.length > 1 ? " (mehrdeutig)" : "") };
    i = kand[0];
    T.add("Zeilennummer korrigiert (ALT eindeutig in der Nähe)");
  }
  const einr = (L[i].match(/^\s*/) || [""])[0];
  const neu = a.neu.length === 1 && !a.neu[0].trim() ? null : a.neu.map((x) => (einr && x.trim() && !/^\s/.test(x) ? (T.add("Einrückung der Zeile übernommen"), einr + x) : x));
  if (neu === null) {
    // Zeile löschen (inklusive Zeilenumbruch)
    const b = bereich(L, i, i);
    return { von: b.von, bis: Math.min(alt.length, b.bis + 1), neu: "", ok: true };
  }
  return { ok: true, ...bereich(L, i, i), neu: neu.join("\n") };
}
/* Herkunftsprüfung: jede hinzugefügte, nicht leere Zeile des Diffs steht (bis auf Rand-Leerzeichen) in der Modellantwort.
   Sichert zu, dass das Werkzeug nur die Form verändert und keinen eigenen Inhalt einbringt. */
export function herkunftPruefen(diff, text, teilzeilen = []) {
  const Z = new Set();
  // ab 2.61: aus Dateitext und KI-Ersatz zusammengesetzte Teilzeilen (von aenderungenZuDiff bestimmt, nie vom Modell)
  for (const z of Array.isArray(teilzeilen) ? teilzeilen : []) if (typeof z === "string") Z.add(z.trim());
  for (const z of String(text || "").replace(/\r\n?/g, "\n").split("\n")) {
    Z.add(z.trim());
    Z.add(z.replace(/^\s*(NEU|ALT)\s*:\s?/i, "").trim());
    // ab 2.66: ergänzte Zeile im −/+- oder Diff-Format („+code“): belegt ist der Text nach dem einen Pluszeichen
    if (/^\+(?!\+\+)/.test(z)) Z.add(z.slice(1).trim());
  }
  const fremd = [];
  for (const z of String(diff || "").split("\n")) {
    if (!z.startsWith("+") || z.startsWith("+++")) continue;
    const t = z.slice(1).trim();
    if (t && !Z.has(t)) fremd.push(t.slice(0, 80));
  }
  return { ok: !fremd.length, fremd: fremd.slice(0, 5) };
}

function git(args, cwd) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 8 << 20 });
  return { status: r.status, out: (r.stdout || "") + (r.stderr || "") };
}

/* root: Arbeitskopie (gleicher Stand wie für die Tests). lesen(datei) → Inhalt oder null. Ergebnis: diff oder Fehler mit Klasse. */
export const TEILZEILE_MIN = 8;
export function aenderungenZuDiff(root, aenderungen, { erlaubteDateien = [], lesen } = {}) {
  const T = new Set();
  const F = [];
  const lies = lesen || ((d) => (existsSync(join(root, d)) ? readFileSync(join(root, d), "utf8") : null));
  const frei = new Set(erlaubteDateien);
  const jeDatei = new Map();
  // ab 2.61 (Blindtest fehler-10): Zeichen für Zeichen identische Blöcke (gleiche Datei, Art, Suchtext, Ersatz) werden zu
  // einem zusammengefasst und vermerkt. Blöcke mit gleichem Suchtext, aber anderem Ersatz bleiben widersprüchlich → Ablehnung.
  const gesehen = new Set();
  let doppelt = 0;
  const eindeutig = [];
  for (const a of aenderungen) {
    const k = JSON.stringify([a.datei, a.art, a.suchen, a.ersetzen, a.name, a.zeile, a.alt, a.neu]);
    if (gesehen.has(k)) {
      doppelt++;
      continue;
    }
    gesehen.add(k);
    eindeutig.push(a);
  }
  if (doppelt) T.add(doppelt + " identische(r) doppelte(r) Änderungsblock/-blöcke zusammengefasst");
  aenderungen = eindeutig;
  const zusatz = new Set();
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
        if (a.art === "funktion" || a.art === "zeile") {
          const f = a.art === "funktion" ? funktionFinden(alt, a, T) : zeileFinden(alt, a, T);
          if (!f.ok) fehler(f.klasse || "kontext", datei + ": " + f.grund);
          else B.push(f);
          continue;
        }
        let f = finden(alt, a.suchen, T),
          q = a;
        if (!f.ok && a.alternativ) {
          // ab 2.66: Suchtext wörtlich nicht gefunden, aber beide Teile vollständig −/+-markiert → ohne Markierung versuchen
          const T2 = new Set();
          const f2 = finden(alt, a.alternativ.suchen, T2);
          if (f2.ok) (f = f2), (q = a.alternativ), T.add("−/+-Markierungen in einem Block mit Trennzeile entfernt"), T2.forEach((x) => T.add(x));
        }
        if (!f.ok) {
          fehler("kontext", datei + ": " + f.grund);
          continue;
        }
        B.push({ von: f.von, bis: f.bis, neu: verschieben(q.ersetzen, f.verschiebung).join("\n"), suchen: q.suchen.join("\n") });
      }
      if (B.length !== liste.length) continue;
      B.sort((x, y) => x.von - y.von);
      if (B.some((b, k) => k && b.von < B[k - 1].bis)) {
        const gleich = B.some((b, k) => k && b.von === B[k - 1].von && b.bis === B[k - 1].bis);
        fehler("format", datei + ": " + (gleich ? "widersprüchliche Änderungsblöcke für dieselbe Stelle (gleicher Suchtext, unterschiedlicher Ersatz)" : "Änderungen überlappen sich"));
        continue;
      }
      // ab 2.61 (Blindtest fehler-10): Herkunft bei Teilzeilen. Trifft ein Suchtext nur einen Teil einer Zeile, entsteht die
      // neue Zeile aus unverändertem Dateitext links/rechts und dem Ersatz der KI. Genau diese zusammengesetzten Zeilen
      // (und nur sie) gelten als belegt; jedes vom Werkzeug ergänzte Zeichen wäre weiterhin ein Herkunftsfehler.
      for (const b of B) {
        const ls = alt.lastIndexOf("\n", b.von - 1) + 1;
        let le = alt.indexOf("\n", b.bis);
        if (le < 0) le = alt.length;
        if (ls === b.von && le === b.bis) continue;
        if (b.suchen && b.suchen.trim().length < TEILZEILE_MIN) continue;
        for (const z of (alt.slice(ls, b.von) + b.neu + alt.slice(b.bis, le)).split("\n")) if (z.trim()) zusatz.add(z.trim());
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
  return { ok: true, diff: teile.join("\n") + "\n", dateien: [...jeDatei.keys()], toleranzen: [...T], herkunftTeilzeilen: [...zusatz] };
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
