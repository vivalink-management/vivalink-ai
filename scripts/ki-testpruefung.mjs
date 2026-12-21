#!/usr/bin/env node
/* Prüfung KI-erzeugter Tests (ab 2.54). Anlass: Übungs-PR #82 (19.12.2026) – die Codekorrektur war richtig, der eigene
   Regressionstest aber kaputt (las ein nicht vorhandenes Feld, TypeError). Der Gegentest der Fassung 2.52 zählte das
   Scheitern OHNE Korrektur als Nachweis, ohne den Grund anzusehen; MIT Korrektur lief der neue Test gar nicht.
   2.53 ließ neue Tests auch mit Korrektur laufen. 2.54 ergänzt:
   1. statische Prüfung neuer Tests VOR jeder Ausführung (Dateiname, Importe, benannte Exporte, Testblöcke mit
      Erwartungen, Titelkollisionen, Selektoren auf unbekannte Aktionen) – kostet keinen Testlauf;
   2. Grund des Scheiterns im Gegentest: nur eine fachliche Erwartungsabweichung (expect … Expected/Received) zählt.
      Syntaxfehler, fehlende Datei, falscher Import, TypeError/ReferenceError im Test, nicht gefundenes Element,
      Zeitüberschreitung oder „keine Tests gefunden“ zählen NIE als erfolgreicher Gegentest;
   3. nachvollziehbare Diagnose je gescheitertem Schritt (Kategorie + allgemeiner Hinweis, nie eine Lösung) für die
      gezielte Überarbeitung und für das Erfahrungswissen (scripts/ki-erfahrung.mjs).
   Führt nichts aus und ändert nichts. Die Kriterien liegen unter scripts/ – für KI-Vorschläge gesperrt. */
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname, normalize } from "node:path";
import { execFileSync } from "node:child_process";

/* ---------- 1. Grund des Scheiterns ---------- */
// Technische (falsche) Gründe: der Test erreicht die fachliche Prüfung gar nicht
const TECHNISCH = [
  [/SyntaxError/, "syntax", "Syntaxfehler im Test oder Code"],
  [/Cannot find module|ERR_MODULE_NOT_FOUND|Failed to load url|Cannot find package/, "import", "Datei oder Modul nicht gefunden"],
  [/does not provide an export named|is not exported/, "import", "importierter Name existiert nicht"],
  [/ReferenceError|is not defined\b/, "referenz", "nicht definierter Name im Test"],
  [/TypeError/, "typfehler", "TypeError – der Test greift auf ein nicht vorhandenes Feld oder eine nicht vorhandene Funktion zu"],
  [/No tests found|no tests found/i, "kein_test", "Test nicht gefunden"],
  [/Test timeout of \d+ms exceeded/, "zeitgrenze", "Zeitüberschreitung des Tests"],
  [/element\(s\) not found/, "element", "Element nicht gefunden – der Test erreicht die Funktion in der Oberfläche nicht"],
  [/(?:locator|page)\.\w+: (?:Timeout|Target (?:page|closed)|net::)/, "element", "Seitenaktion gescheitert (Element, Navigation oder Seite)"],
];
const FACHLICH = /expect\((?:received|locator|page)\)\.(?:not\.)?\w+/;
export function fehlschlagGrund(out) {
  // Farbcodes entfernen (Playwright färbt „received“/„expected“ im Erwartungskopf)
  const t = String(out || "").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
  const tech = TECHNISCH.filter(([re]) => re.test(t)).map(([, art, text]) => ({ art, text }));
  const fachlich = FACHLICH.test(t) && /Expected|Received/.test(t);
  if (tech.length) return { fachlich: false, art: tech[0].art, grund: tech.map((x) => x.text).filter((x, i, a) => a.indexOf(x) === i).join("; ") };
  if (fachlich) return { fachlich: true, art: "erwartung", grund: "fachliche Erwartung nicht erfüllt" };
  return { fachlich: false, art: "unklar", grund: "Grund des Scheiterns nicht als fachliche Erwartungsabweichung erkennbar" };
}

/* ab 2.54: Titel der fehlgeschlagenen Tests aus der Playwright-Ausgabe (Zeilenformat „  1) [projekt] › datei:zeile:spalte › titel“).
   Nur Datei und Titel – keine Testinhalte, keine Daten. Für Diagnose und Laufbericht (vorher nur die Dateinamen). */
export function fehlgeschlageneTests(out, max = 5) {
  const t = String(out || "").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
  const r = [];
  // Pfad je nach Testverzeichnis der Konfiguration mit oder ohne „tests/“ – einheitlich mit „tests/“ ausgeben
  for (const m of t.matchAll(/^\s*\d+\) \[[^\]]+\] › ((?:tests\/)?[^\s:›]+\.spec\.mjs):\d+:\d+ › (.+?)\s*─*\s*$/gm)) {
    const e = (m[1].startsWith("tests/") ? m[1] : "tests/" + m[1]) + " › " + m[2].replace(/\s+(?:─+|=+)$/, "").slice(0, 120);
    if (!r.includes(e)) r.push(e);
  }
  return r.slice(0, max);
}

/* ---------- 2. Statische Prüfung neuer Tests ---------- */
const TEST_DATEI = /^tests\/[A-Za-z0-9][A-Za-z0-9._-]*\.spec\.mjs$/;
export const DATEINAME_HINWEIS = "nur Buchstaben a–z/A–Z, Ziffern, Punkt, Bindestrich, Unterstrich; keine Umlaute, kein ß, keine Leerzeichen; Endung .spec.mjs";
// Teile eines unified diff je Datei: hinzugefügte Zeilen und Art (neu/ändern)
export function diffTeile(diff) {
  const T = [];
  let cur = null;
  for (const z of String(diff || "").split("\n")) {
    if (z.startsWith("--- ")) {
      cur = { alt: z.slice(4).trim(), datei: null, neu: [], art: /\/dev\/null$/.test(z) ? "neu" : "aendern" };
      continue;
    }
    const m = /^\+\+\+ (?:b\/)?(.+)$/.exec(z);
    if (m && cur && !cur.datei) {
      cur.datei = m[1].trim();
      T.push(cur);
      continue;
    }
    if (cur && cur.datei && z.startsWith("+") && !z.startsWith("+++")) cur.neu.push(z.slice(1));
  }
  return T;
}
const exportiert = (text, name) => new RegExp("export\\s+(?:async\\s+)?(?:function\\*?|const|let|var|class)\\s+" + name + "\\b|export\\s*\\{[^}]*\\b" + name + "\\b[^}]*\\}").test(text);
const appDateien = (root) => {
  try {
    return [...readdirSync(join(root, "js")).filter((f) => f.endsWith(".js")).map((f) => join(root, "js", f)), join(root, "index.html")].filter((f) => existsSync(f));
  } catch {
    return [];
  }
};
export function testDateienPruefen(root, diff, { kopfInhalt = null } = {}) {
  const F = [];
  const H = [];
  const teile = diffTeile(diff).filter((d) => /^tests\//.test(d.datei));
  let app = null;
  const appText = () => (app ??= appDateien(root).map((f) => readFileSync(f, "utf8")).join("\n"));
  for (const d of teile) {
    if (!TEST_DATEI.test(d.datei)) {
      F.push({ kategorie: "dateiname", text: d.datei + ": ungültiger Dateiname (" + DATEINAME_HINWEIS + ")" });
      continue;
    }
    const code = d.neu.join("\n");
    // Importe (nur statische; dynamisches import() ist ohnehin verboten)
    for (const m of code.matchAll(/^\s*import\s+(?:([\s\S]*?)\s+from\s+)?["']([^"']+)["']/gm)) {
      const quelle = m[2];
      const namen = /\{([^}]*)\}/.exec(m[1] || "");
      if (quelle === "@playwright/test") {
        if (namen) for (const n of namen[1].split(",").map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!["test", "expect", "devices"].includes(n)) F.push({ kategorie: "import", text: d.datei + ": „" + n + "“ wird von @playwright/test nicht bereitgestellt" });
        continue;
      }
      if (!/^\.\.?\//.test(quelle)) {
        F.push({ kategorie: "import", text: d.datei + ": unbekanntes Paket „" + quelle.slice(0, 60) + "“ (erlaubt: @playwright/test und vorhandene Dateien im Repository)" });
        continue;
      }
      const ziel = normalize(join(dirname(d.datei), quelle));
      if (ziel.startsWith("..") || !existsSync(join(root, ziel))) {
        F.push({ kategorie: "pfad", text: d.datei + ": importierte Datei „" + quelle.slice(0, 80) + "“ existiert nicht" });
        continue;
      }
      if (namen) {
        const t = readFileSync(join(root, ziel), "utf8");
        for (const n of namen[1].split(",").map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!exportiert(t, n)) F.push({ kategorie: "import", text: d.datei + ": „" + n + "“ wird von " + ziel + " nicht exportiert" });
      }
    }
    // Testblöcke mit Erwartungen
    const titel = [...code.matchAll(/^\s*test\s*\(\s*(["'`])((?:(?!\1).){3,160})\1/gm)].map((m) => m[2]);
    if (!titel.length) F.push({ kategorie: "testdatei", text: d.datei + ": kein Testblock test(\"…\", …) gefunden" });
    else if (!/\bexpect\s*\(/.test(code)) F.push({ kategorie: "testdatei", text: d.datei + ": Test ohne Erwartung (expect) – er kann nichts nachweisen" });
    if (d.art === "neu" && !/from\s+["']@playwright\/test["']/.test(code)) F.push({ kategorie: "import", text: d.datei + ": test und expect werden nicht aus @playwright/test importiert" });
    if (new Set(titel).size !== titel.length) F.push({ kategorie: "testdatei", text: d.datei + ": doppelter Testtitel" });
    // Titelkollision mit bestehenden Tests derselben Datei (sonst prüft der Gegentest per Titel auch alte Tests)
    if (d.art === "aendern" && titel.length) {
      let alt = kopfInhalt ? kopfInhalt(d.datei) : null;
      if (alt == null)
        try {
          alt = execFileSync("git", ["show", "HEAD:" + d.datei], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
        } catch {
          alt = "";
        }
      for (const t of titel) if (alt.includes(t)) F.push({ kategorie: "testdatei", text: d.datei + ": Testtitel „" + t.slice(0, 60) + "“ gibt es dort bereits" });
    }
    // Oberflächen-Aktionen, die es in der App nicht gibt (data-a="…")
    for (const m of code.matchAll(/data-a=\\?["']([\w-]{2,40})\\?["']/g)) if (!new RegExp("[\"'`]" + m[1] + "[\"'`]").test(appText())) F.push({ kategorie: "pfad", text: d.datei + ": Aktion data-a=\"" + m[1] + "\" gibt es in der App nicht" });
    // Hinweis (kein Ausschluss): nennt der Test eine geänderte Funktion?
    H.push({ datei: d.datei, titel });
  }
  return { ok: !F.length, fehler: F, tests: H };
}

/* Geänderte Funktionen eines Vorschlags (nur Programmcode) – Grundlage der Bezugsprüfung */
export function geaenderteFunktionen(root, diff) {
  const N = new Set();
  let datei = null;
  let zeilen = null;
  for (const z of String(diff || "").split("\n")) {
    const m = /^\+\+\+ (?:b\/)?(.+)$/.exec(z);
    if (m) {
      datei = /^(js|server)\//.test(m[1].trim()) ? m[1].trim() : null;
      zeilen = null;
      if (datei && existsSync(join(root, datei))) zeilen = readFileSync(join(root, datei), "utf8").split("\n");
      continue;
    }
    const h = /^@@ -(\d+)/.exec(z);
    if (h && zeilen) {
      for (let i = Math.min(Number(h[1]) + 2, zeilen.length - 1); i >= 0; i--) {
        const f = /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|^\s*(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>/.exec(zeilen[i]);
        if (f) {
          N.add(f[1] || f[2]);
          break;
        }
      }
    }
  }
  return [...N];
}
export function bezugPruefen(root, diff) {
  const fn = geaenderteFunktionen(root, diff);
  const tests = diffTeile(diff).filter((d) => /^tests\//.test(d.datei));
  const text = tests.map((d) => d.neu.join("\n")).join("\n");
  const genannt = fn.filter((f) => new RegExp("\\b" + f.replace(/\$/g, "\\$") + "\\b").test(text));
  return { funktionen: fn, genannt, direkt: genannt.length > 0 };
}

/* ---------- 3. Diagnose je gescheitertem Schritt ---------- */
// Allgemeine Hinweise je Kategorie – bewusst ohne Bezug zu einer bestimmten Übung (keine Lösungen)
export const DIAGNOSE = Object.freeze({
  antwortformat: "Antwortformat genau einhalten (Blöcke, Ende-Zeile); kürzer antworten.",
  dateiname: "Dateinamen nur aus ASCII-Zeichen bilden (" + DATEINAME_HINWEIS + ").",
  pfad: "Nur vorhandene Dateien und in der App vorhandene Aktionen verwenden; Pfade relativ zu tests/ prüfen.",
  import: "Nur test/expect aus @playwright/test und tatsächlich exportierte Namen vorhandener Hilfsdateien importieren.",
  testdatei: "Jeder neue Test braucht einen eindeutigen Titel und mindestens eine Erwartung (expect).",
  test_falscher_grund: "Der neue Test scheiterte ohne Korrektur aus technischem Grund (z. B. TypeError, fehlendes Element) statt an einer fachlichen Erwartung. Nur Felder und Funktionen verwenden, die es im gezeigten Code wirklich gibt; das Ergebnis der betroffenen Funktion direkt prüfen.",
  test_erkennt_fehler_nicht: "Der neue Test besteht auch ohne Korrektur – er prüft das beschriebene Fehlverhalten nicht. Genau das erwartete Verhalten aus der Störungsmeldung prüfen.",
  test_mit_korrektur: "Der neue Test scheitert auch mit der Korrektur – entweder ist der Test falsch aufgebaut oder die Korrektur unvollständig.",
  bestehende_funktion: "Bestehende Tests scheitern – die Änderung beschädigt vorhandenes Verhalten. Minimaler ändern.",
  fachlich: "Die unabhängige fachliche Abnahme scheitert – das erwartete Verhalten ist nicht hergestellt. Ursache erneut prüfen, Grenzfälle beachten.",
  syntax: "Syntaxfehler – vollständige, gültige Anweisungen liefern.",
  sicherheit: "Gesperrter Bereich oder verbotener Inhalt – nur erlaubte Dateien ändern.",
  kontext: "Suchtext muss exakt aus dem gezeigten Code stammen.",
  nicht_ausfuehrbar: "Tests konnten nicht laufen (Umgebung) – kein Urteil über den Vorschlag.",
});
export function diagnoseFuer(schritt) {
  const [name = "", , detail = ""] = Array.isArray(schritt) ? schritt : [];
  const n = String(name),
    d = String(detail);
  let k = "fachlich";
  if (/Port belegt/.test(d)) k = "nicht_ausfuehrbar";
  else if (/^Neue Tests geprüft/.test(n)) k = /Dateiname/.test(d) ? "dateiname" : /nicht exportiert|Paket|importiert nicht|@playwright\/test/.test(d) ? "import" : /existiert nicht|gibt es in der App nicht/.test(d) ? "pfad" : "testdatei";
  else if (/^Gegentest/.test(n)) k = /besteht auch ohne Korrektur/.test(d) ? "test_erkennt_fehler_nicht" : /falschen Grund|technisch/.test(d) ? "test_falscher_grund" : /nicht gefunden|kein neuer/.test(d) ? "testdatei" : "test_falscher_grund";
  else if (/^Neue Regressionstests/.test(n)) k = "test_mit_korrektur";
  else if (/^Bestehende Tests|^Tests /.test(n)) k = "bestehende_funktion";
  else if (/^Fachliche Ergebnisprüfung/.test(n)) k = "fachlich";
  else if (/^Syntax/.test(n)) k = "syntax";
  else if (/^Datenschutz|^Umfang und Inhalt|Gegenprüfung durch git/.test(n)) k = /ungültiger Pfad|Dateiname/.test(d) ? "dateiname" : "sicherheit";
  else if (/git apply --check|passt/.test(n)) k = "kontext";
  return { kategorie: k, hinweis: DIAGNOSE[k] };
}
