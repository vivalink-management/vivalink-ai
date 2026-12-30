#!/usr/bin/env node
/* Codekorrektur-Werkzeug (ab 2.47, VORBEREITET – nicht automatisch aktiv).
   Zweck: einen Korrekturvorschlag (unified diff) – gleich von wem: eigener KI-Worker, Claude oder ein Mensch – sicher
   prüfen, auf einem eigenen lokalen Zweig anwenden und die Tests laufen lassen. Ergebnis ist ein Prüfbericht.

   Was dieses Werkzeug NIE tut (Regelwerk main-schutz und Vorgaben des Gründers):
   - nichts übertragen (kein push), keinen Pull Request anlegen, nichts zusammenführen oder veröffentlichen
   - keine Worker bereitstellen, keine Einstellungen, Regelwerke, Abläufe (.github/) oder Berechtigungen ändern
   - keine Dateien außerhalb des erlaubten Bereichs ändern; keine Geheimnisse (check:sensitive läuft immer)
   Übertragen und Pull Request bleiben bei jemandem mit Schreibrecht (heute: Gründer oder Claude-Sitzung mit Freigabe).

   Aufruf:
     node scripts/ki-korrektur.mjs pruefen <vorschlag.diff>              nur Umfang prüfen (ändert nichts)
     node scripts/ki-korrektur.mjs anwenden <vorschlag.diff> <kennung>   Zweig ki/korrektur-<kennung>, anwenden, Tests
       [--tests tests/a.spec.mjs,tests/b.spec.mjs]                       gezielte Tests (sonst nur Syntax- und Datenschutzprüfung)
*/
import { faelleGueltig, abnahmeSpecText, ABNAHME_AUFTRAG_DATEI } from "./ki-auftrag.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fehlschlagGrund, testDateienPruefen, fehlgeschlageneTests } from "./ki-testpruefung.mjs";
import { selbstpruefung, betroffeneTests } from "./ki-selbstpruefung.mjs";
import { folgeaenderungen } from "./ki-folgen.mjs";

export const KORREKTUR = Object.freeze({
  maxDateien: 6,
  maxZeilen: 200, // hinzugefügte + entfernte Zeilen
  erlaubt: [/^js\/[\w.-]+\.js$/, /^tests\/[\w.-]+\.spec\.mjs$/, /^server\/agent-[\w-]+\.mjs$/, /^server\/(ki|sync|kpi)-core\.mjs$/, /^docs\/[\w./-]+\.md$/, /^css\/[\w.-]+\.css$/],
  // Neue Dateien nur als Test oder Dokumentation (neuer Programmcode würde ohnehin nicht geladen: index.html ist gesperrt)
  neuErlaubt: [/^tests\/[\w.-]+\.spec\.mjs$/, /^docs\/[\w./-]+\.md$/],
  // ausdrücklich gesperrt, auch wenn ein Muster oben passt
  gesperrt: [
    /^\.github\//, /wrangler.*\.toml$/, /^server\/.*(secret|token|key)/i, /^docs\/github\//, /^sw\.js$/, /^index\.html$/, /^package(-lock)?\.json$/, /^CLAUDE\.md$/, /^docs\/ENTWICKLUNGSSTAND\.md$/, /^scripts\//, /^supabase\//, /^icons?\//,
    // ab 2.48 (Sicherheitsprüfung vor Aktivierung): Sicherheitsmechanismen, Prüfverfahren und Berechtigungsregeln darf
    // eine KI-Korrektur nie selbst ändern – Freigaberegeln (POLICY), Autonomie-Schalter, Ende-zu-Ende-Verschlüsselung,
    // Schwärzung der Störungsmeldungen, KI-Budget und -Zugang, Agent-Anmeldung, Korrektur-Schnittstelle, OIDC, Tresor,
    // Recherche (externe Datenübermittlung), E-Mail und Push (Außenwirkung), Testkonfiguration und Sicherheitsdokumentation
    /^js\/(actions|autonomy|sync|incident)\.js$/,
    /^server\/(ki-core|agent-core|agent-technik|agent-auftrag|agent-email|agent-push|oidc|vault-core|recherche)\.mjs$/,
    // ab 2.55: Name, unter dem der verborgene Abnahmetest einer Verbesserungsübung nur zur Testzeit eingesetzt wird
    /^tests\/ki-abnahme-/,
    /^playwright\.config/, /^tests\/(server|testports)\b/, /^docs\/(SELBSTENTWICKLUNG|SICHERHEIT[\w-]*|AUTONOMIE[\w-]*|UNABHAENGIGKEIT)\.md$/i,
  ],
  // Inhalte, die in einem Vorschlag nie vorkommen dürfen (Sicherheitsabbau, Netz nach außen, Geheimnisse)
  verboten: [
    [/\b(eval|new Function)\s*\(/, "dynamische Codeausführung"],
    [/\.skip\(|test\.only\(|\.fixme\(|\.fail\(|describe\.configure|retries\s*:/, "Test übersprungen oder eingeschränkt"],
    [/innerHTML\s*=(?!=)/, "direktes innerHTML (nur über esc()/sheet())"],
    [/https?:\/\/(?!127\.0\.0\.1|localhost|example\.invalid|[\w.-]*\.test\b)/, "neue externe Adresse"],
    [/(api[_-]?key|secret|passwor[dt]|bearer\s+[a-z0-9])/i, "mögliche Zugangsdaten"],
    [/APP_VERSION\s*=|const VERSION\s*=|SCHEMA\s*=/, "Version oder Datenformat geändert (nur im Veröffentlichungsablauf)"],
    [/CLAUDE_AUS|claudeAus\s*:\s*false|notaus\s*:\s*false/, "Schalter des Gründers verändert"],
    // ab 2.48: Zugriff auf Umgebung, Prozesse, Dateisystem außerhalb des Programms oder Zugangsdaten des Ablaufs
    [/process\.env|child_process|node:(fs|os|net|http|https|dgram|worker_threads|vm)\b|\/proc\/|\bsudo\b|ACTIONS_[A-Z_]+|GITHUB_(TOKEN|OUTPUT|ENV|PATH)|\bimport\s*\(|\brequire\s*\(/, "Zugriff auf Umgebung, Prozesse, Dateisystem oder Zugangsdaten"],
  ],
});

/* Strenges Lesen eines unified diff (ab 2.48 verschärft). Erkannt und abgelehnt wird alles, was am Dateinamen-Abgleich
   vorbei wirken könnte: Löschen, Umbenennen, Kopieren, Rechteänderung, symbolische Verweise, Binärdaten, abweichende
   Pfade in „--- a/“ und „+++ b/“. Vorher wurde eine Löschung („+++ /dev/null“) gar nicht als Datei gezählt. */
export function vorschlagLesen(diff) {
  const D = [];
  const kopf = [];
  let cur = null,
    hunk = null,
    alt = null,
    neuMode = null;
  for (const z of String(diff || "").replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n")) {
    if (/^diff --git /.test(z)) {
      cur = hunk = alt = neuMode = null;
      continue;
    }
    const istKopf = /^--- (a\/|\/dev\/null)/.test(z) || /^\+\+\+ (b\/|\/dev\/null)/.test(z);
    if (cur && hunk && !istKopf && (/^[ +\-\\]/.test(z) || z === "")) {
      hunk.zeilen.push(z === "" ? " " : z);
      if (z.startsWith("+")) cur.plus++, cur.neu.push(z.slice(1));
      else if (z.startsWith("-")) cur.minus++;
      continue;
    }
    let m;
    if ((m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(z))) {
      if (!cur || cur.art === "loeschen") {
        kopf.push("Abschnitt ohne Dateiangabe");
        hunk = null;
      } else cur.hunks.push((hunk = { a: +m[1], b: +m[2], zeilen: [] }));
      continue;
    }
    if ((m = /^--- (?:a\/(.+)|(\/dev\/null))\s*$/.exec(z))) {
      cur = hunk = null;
      alt = m[2] ? "/dev/null" : m[1].trim();
      continue;
    }
    if ((m = /^\+\+\+ (?:b\/(.+)|(\/dev\/null))\s*$/.exec(z))) {
      hunk = null;
      if (m[2]) {
        cur = { datei: alt || "?", art: "loeschen", plus: 0, minus: 0, neu: [], hunks: [] };
        D.push(cur);
      } else {
        const d = m[1].trim();
        cur = { datei: d, art: alt === "/dev/null" ? "neu" : "aendern", plus: 0, minus: 0, neu: [], hunks: [], neuMode };
        if (alt == null) kopf.push(d + ": Zeile „--- a/…“ fehlt");
        else if (alt !== "/dev/null" && alt !== d) kopf.push(d + ": Pfad in „--- a/“ weicht ab (" + alt + ")");
        D.push(cur);
      }
      alt = null;
      continue;
    }
    if ((m = /^new file mode (\d+)/.exec(z))) {
      neuMode = m[1];
      if (m[1] !== "100644") kopf.push("neue Datei mit Modus " + m[1] + " (nur normale Dateien erlaubt)");
      continue;
    }
    if (/^index [0-9a-f]+\.\.[0-9a-f]+( 100644)?\s*$/.test(z)) continue;
    if (/^(deleted file mode|old mode|new mode|rename (from|to)|copy (from|to)|similarity index|dissimilarity index|GIT binary patch|Binary files|literal |delta )/.test(z)) {
      kopf.push("nicht erlaubte Dateioperation: " + z.slice(0, 60));
      continue;
    }
    if (z.trim()) kopf.push("unbekannte Zeile: " + z.slice(0, 40));
  }
  for (const d of D) if (d.art !== "loeschen" && !d.hunks.length) kopf.push(d.datei + ": keine Änderungsabschnitte");
  D.kopf = kopf;
  return D;
}

/* Kanonische Fassung: genau die gelesenen Dateien und Abschnitte, Zeilenzahlen neu berechnet. Angewendet wird NUR diese
   Fassung, und zwar ohne „--recount“ – so sehen Prüfung und git garantiert dieselben Dateien und Zeilen. (Mit
   --recount würde git z. B. eine „--- a/…“-Kopfzeile als entfernte Zeile der vorigen Datei lesen.) */
export function vorschlagNormalisieren(D) {
  const out = [];
  for (const d of D) {
    out.push("diff --git a/" + d.datei + " b/" + d.datei);
    if (d.art === "neu") out.push("new file mode 100644", "--- /dev/null");
    else out.push("--- a/" + d.datei);
    out.push("+++ b/" + d.datei);
    for (const h of d.hunks) {
      const z = h.zeilen;
      const alt = z.filter((x) => x[0] === " " || x[0] === "-").length,
        neu = z.filter((x) => x[0] === " " || x[0] === "+").length;
      out.push("@@ -" + (alt ? h.a : Math.max(0, h.a)) + "," + alt + " +" + (neu ? h.b : Math.max(0, h.b)) + "," + neu + " @@", ...z);
    }
  }
  return out.join("\n") + "\n";
}
export function pruefeVorschlag(diff) {
  const F = [];
  const D = vorschlagLesen(diff);
  if (!D.length) F.push("kein gültiger Vorschlag (unified diff mit „+++ b/<datei>“ erwartet)");
  for (const k of D.kopf) F.push(k);
  if (D.length > KORREKTUR.maxDateien) F.push("zu viele Dateien: " + D.length + " (höchstens " + KORREKTUR.maxDateien + ")");
  const zeilen = D.reduce((n, d) => n + d.plus + d.minus, 0);
  if (zeilen > KORREKTUR.maxZeilen) F.push("zu groß: " + zeilen + " geänderte Zeilen (höchstens " + KORREKTUR.maxZeilen + ")");
  const gesehen = new Set();
  for (const d of D) {
    if (gesehen.has(d.datei)) F.push(d.datei + ": mehrfach im Vorschlag");
    gesehen.add(d.datei);
    if (/(^|\/)\.\.?(\/|$)|^\/|\\|\0/.test(d.datei)) F.push(d.datei + ": Pfad verlässt das Repository");
    else if (d.art === "loeschen") F.push(d.datei + ": Löschen von Dateien ist nicht erlaubt");
    else if (KORREKTUR.gesperrt.some((r) => r.test(d.datei))) F.push(d.datei + ": gesperrter Bereich");
    // ab 2.54: eigene, verständliche Meldung für Dateinamen mit Umlauten/Sonderzeichen (Lauf 50458742885)
    else if (/^tests\//.test(d.datei) && !/^tests\/[\w.-]+$/.test(d.datei)) F.push(d.datei + ": ungültiger Dateiname (nur a–z, A–Z, Ziffern, Punkt, Bindestrich, Unterstrich; keine Umlaute, kein ß, keine Leerzeichen)");
    else if (!KORREKTUR.erlaubt.some((r) => r.test(d.datei))) F.push(d.datei + ": außerhalb des erlaubten Bereichs");
    else if (d.art === "neu" && !KORREKTUR.neuErlaubt.some((r) => r.test(d.datei))) F.push(d.datei + ": neue Dateien nur als Test oder Dokumentation");
    // Bestehende Tests dürfen nur ergänzt werden – nie geändert, abgeschwächt oder gelöscht
    if (d.art === "aendern" && /^tests\//.test(d.datei) && d.minus > 0) F.push(d.datei + ": bestehender Test darf nur ergänzt, nicht geändert werden");
    for (const [re, was] of KORREKTUR.verboten) if (d.neu.some((z) => re.test(z))) F.push(d.datei + ": " + was);
  }
  const testsNeu = D.some((d) => /^tests\//.test(d.datei) && d.plus > 0);
  const code = D.some((d) => /^(js|server)\//.test(d.datei));
  if (code && !testsNeu) F.push("Codeänderung ohne Test (Regressionstest erforderlich)");
  return { ok: !F.length, fehler: F, dateien: D.map((d) => ({ datei: d.datei, art: d.art, plus: d.plus, minus: d.minus })), zeilen, normal: F.length ? null : vorschlagNormalisieren(D) };
}

/* Zweite, unabhängige Sicht: Was würde git selbst ändern? (git apply --numstat --summary, ändert nichts). Muss genau der
   geprüften Dateiliste entsprechen; Löschen, Umbenennen, Rechte- und Modusänderungen sind ausgeschlossen. */
export function pruefeMitGit(cwd, datei, pruefung) {
  const r = sh("git", ["apply", "--numstat", "--summary", datei], { cwd });
  if (!r.ok) return { ok: false, fehler: ["git kann den Vorschlag nicht lesen: " + r.out.slice(-200)] };
  const F = [];
  const dateienGit = new Set();
  for (const z of r.out.split("\n").filter((x) => x.trim())) {
    const n = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(z);
    if (n) {
      if (n[1] === "-") F.push(n[3] + ": Binärdaten");
      // gezählt von git selbst: bestehende Tests verlieren keine Zeile
      const art = (pruefung.dateien.find((d) => d.datei === n[3]) || {}).art;
      if (/^tests\//.test(n[3]) && art !== "neu" && n[2] !== "0") F.push(n[3] + ": bestehender Test darf nur ergänzt, nicht geändert werden");
      dateienGit.add(n[3]);
      continue;
    }
    const c = /^ create mode (\d+) (.+)$/.exec(z);
    if (c && c[1] === "100644") continue;
    F.push("git meldet nicht erlaubte Operation: " + z.trim().slice(0, 80));
  }
  const geprueft = new Set(pruefung.dateien.map((d) => d.datei));
  for (const d of dateienGit) if (!geprueft.has(d)) F.push(d + ": von git geändert, aber nicht geprüft");
  for (const d of geprueft) if (!dateienGit.has(d)) F.push(d + ": geprüft, aber von git nicht erkannt");
  return { ok: !F.length, fehler: F, dateien: [...dateienGit] };
}

// ab 2.54: Steuerzeichen (Farben, Cursorbewegung) der Playwright-Ausgabe entfernen – sonst landen sie in Schrittangaben
export const ohneSteuer = (t) => String(t || "").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
export function sh(cmd, args, opt = {}) {
  try {
    return { ok: true, out: execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 32 * 1024 * 1024, ...opt }) };
  } catch (e) {
    return { ok: false, out: String((e.stdout || "") + (e.stderr || "")).slice(-40000) };
  }
}
export function anwenden(datei, kennung, tests = []) {
  if (!/^[a-z0-9-]{3,40}$/.test(kennung)) return { ok: false, schritte: [["Kennung", false, "nur a-z, 0-9, Bindestrich (3–40 Zeichen)"]] };
  const S = [];
  const schritt = (n, ok, d = "") => (S.push([n, ok, d]), ok);
  const p = pruefeVorschlag(readFileSync(datei, "utf8"));
  if (!schritt("Umfang und Inhalt geprüft", p.ok, p.ok ? p.zeilen + " Zeilen in " + p.dateien.length + " Datei(en)" : p.fehler.join("; "))) return { ok: false, schritte: S };
  const sauber = sh("git", ["status", "--porcelain"]);
  if (!schritt("Arbeitsverzeichnis sauber", sauber.ok && !sauber.out.trim(), sauber.out.trim().slice(0, 200))) return { ok: false, schritte: S };
  const zweig = "ki/korrektur-" + kennung;
  if (!schritt("Zweig " + zweig + " angelegt", sh("git", ["checkout", "-b", zweig]).ok)) return { ok: false, schritte: S };
  const normal = join(mkdtempSync(join(tmpdir(), "ki-vorschlag-")), "vorschlag.diff");
  writeFileSync(normal, p.normal); // nur die geprüfte, kanonische Fassung wird angewendet
  if (!schritt("Vorschlag passt (git apply --check)", sh("git", ["apply", "--check", normal]).ok)) return { ok: false, schritte: S, zweig };
  const g = pruefeMitGit(process.cwd(), normal, p);
  if (!schritt("Gegenprüfung durch git", g.ok, g.fehler.join("; ").slice(0, 300))) return { ok: false, schritte: S, zweig };
  schritt("Vorschlag angewendet", sh("git", ["apply", normal]).ok);
  const syn = sh("node", ["scripts/check-syntax.mjs"]);
  schritt("Syntaxprüfung", syn.ok, syn.ok ? "" : syn.out.slice(-300));
  const sen = sh("node", ["scripts/check-sensitive.mjs"]);
  schritt("Datenschutzprüfung (keine Geheimnisse, keine personenbezogenen Daten)", sen.ok, sen.ok ? "" : sen.out.slice(-300));
  if (tests.length) {
    const t = sh("npx", ["playwright", "test", ...tests, "--project=node", "--project=chromium-iphone", "--reporter=line"]);
    schritt("Tests " + tests.join(", "), t.ok, (ohneSteuer(t.out).match(/\d+ (passed|failed)[^\n]*/g) || []).join(", "));
  }
  const ok = S.every((s) => s[1]);
  return { ok, zweig, schritte: S, hinweis: "Nichts übertragen. Übertragen und Pull Request nur durch jemanden mit Schreibrecht; Zusammenführen nur nach Freigabe des Gründers (Regelwerk main-schutz)." };
}

/* Kern einer Testausgabe für die Überarbeitung: Warnungen und Fortschrittszeilen entfernen, ab der ersten Fehlerstelle */
export function testAusgabeKern(out) {
  const z = String(out || "").split("\n").filter((l) => !/ExperimentalWarning|trace-warnings|^\s*\[\d+\/\d+\]|^\s*$|\[WebServer\]/.test(l));
  const i = z.findIndex((l) => /\b(Error|Expected|Received|failed|✘|Timeout)\b/.test(l));
  return z.slice(Math.max(0, i - 2)).join("\n").slice(0, 3000);
}
/* ab 2.48: Vorgeschlagener Code läuft (Syntaxprüfung, Tests) OHNE Zugänge des Ablaufs: GitHub-Token, OIDC-Abruf,
   Actions-Laufzeit-Token werden aus der Umgebung der Kindprozesse entfernt. Zusätzlich läuft der Kreislauf im Ablauf in
   einem eigenen Auftrag nur mit Leserecht; geschrieben (Zweig, Entwurfs-PR) wird erst in einem zweiten Auftrag, der
   keinen vorgeschlagenen Code ausführt. */
export const OHNE_ZUGANG = ["GITHUB_TOKEN", "GH_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_URL", "ACTIONS_ID_TOKEN_REQUEST_TOKEN", "ACTIONS_RUNTIME_TOKEN", "ACTIONS_RUNTIME_URL", "ACTIONS_RESULTS_URL", "ACTIONS_CACHE_URL", "CLOUDFLARE_API_TOKEN", "KI_URL", "AGENT_URL"];
export function umgebungOhneZugang(env = process.env) {
  const e = { ...env };
  for (const k of OHNE_ZUGANG) delete e[k];
  return e;
}

/* ab 2.48: Anwenden in einem ISOLIERTEN Arbeitsverzeichnis (git worktree), für den begrenzten Korrekturkreislauf
   (scripts/ki-reparatur.mjs). Das Hauptverzeichnis bleibt unberührt; ein gescheiterter Versuch wird nur im isolierten
   Verzeichnis zurückgesetzt. Überträgt nichts. */
/* Tests im isolierten Verzeichnis dürfen nie einen bereits laufenden Testserver mitbenutzen: Er könnte das
   Hauptverzeichnis ausliefern, dann würde ungeänderter Code geprüft (PW_EIGENER_SERVER). Ist der Port belegt, wird das
   ausdrücklich als Grund genannt statt als Testfehler des Vorschlags. pwConfig nur für Tests des Werkzeugs selbst. */
/* Prüfen und Einspielen OHNE etwas auszuführen (nur git apply). Genutzt im isolierten Testauftrag UND – unabhängig
   davon erneut – im schreibenden Auftrag, der den Vorschlag aus dem vertrauenswürdigen Vorschlagsauftrag übernimmt. */
export function vorschlagEinspielen(cwd, diffText, { diffDatei, nurPruefen = false } = {}) {
  const S = [];
  const schritt = (n, ok, d = "") => (S.push([n, ok, d]), ok);
  const p = pruefeVorschlag(diffText);
  if (!schritt("Umfang und Inhalt geprüft", p.ok, p.ok ? p.zeilen + " Zeilen in " + p.dateien.length + " Datei(en)" : p.fehler.join("; "))) return { ok: false, schritte: S, pruefung: p, ausgabe: p.fehler.join("\n") };
  const datei = diffDatei || join(mkdtempSync(join(tmpdir(), "ki-vorschlag-")), "vorschlag.diff");
  writeFileSync(datei, p.normal);
  const chk = sh("git", ["apply", "--check", datei], { cwd });
  if (!schritt("Vorschlag passt (git apply --check)", chk.ok, chk.ok ? "" : chk.out.slice(-300))) return { ok: false, schritte: S, pruefung: p, ausgabe: chk.out };
  const g = pruefeMitGit(cwd, datei, p);
  if (!schritt("Gegenprüfung durch git (nur geprüfte Dateien, keine Lösch-/Umbenenn-/Rechteänderung)", g.ok, g.ok ? "" : g.fehler.join("; ").slice(0, 300))) return { ok: false, schritte: S, pruefung: p, ausgabe: g.fehler.join("\n") };
  if (nurPruefen) return { ok: true, schritte: S, pruefung: p, ausgabe: "" };
  const ap = sh("git", ["apply", datei], { cwd });
  if (!schritt("Vorschlag angewendet", ap.ok, ap.ok ? "" : ap.out.slice(-300))) return { ok: false, schritte: S, pruefung: p, ausgabe: ap.out };
  return { ok: true, schritte: S, pruefung: p, ausgabe: "" };
}

/* ab 2.49: Gegentest. Ein Regressionstest muss den Fehler OHNE die Korrektur erkennen – sonst beweist sein Bestehen
   nichts. Dafür werden zuerst nur die Testdateien des Vorschlags eingespielt und genau die neuen Tests (nach Titel)
   ausgeführt; sie müssen scheitern. Danach wird alles zurückgenommen und der ganze Vorschlag wie bisher geprüft. */
const reEsc = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function gegentest(cwd, diffText, regression, { testZeitMs = 6 * 60e3, pwConfig, env = umgebungOhneZugang() } = {}) {
  const p = pruefeVorschlag(diffText);
  if (!p.ok) return { ok: false, grund: "Vorschlag ungültig", zahlen: "" };
  const D = vorschlagLesen(diffText).filter((d) => /^tests\//.test(d.datei));
  const dateien = [...new Set(regression.map((r) => r.datei))].filter((f) => D.some((d) => d.datei === f));
  if (!dateien.length) return { ok: false, grund: "kein neuer Test erkennbar", zahlen: "" };
  const f = join(mkdtempSync(join(tmpdir(), "ki-gegentest-")), "tests.diff");
  writeFileSync(f, vorschlagNormalisieren(D));
  const ap = sh("git", ["apply", f], { cwd });
  if (!ap.ok) return { ok: false, grund: "Testteil nicht anwendbar", zahlen: "" };
  try {
    const g = regression.filter((r) => dateien.includes(r.datei)).map((r) => reEsc(r.titel)).join("|");
    const t = sh("npx", ["playwright", "test", ...dateien, "-g", g, ...(pwConfig ? ["--config", pwConfig] : []), "--project=node", "--project=chromium-iphone", "--reporter=line"], { cwd, env: { ...env, PW_EIGENER_SERVER: "1" }, timeout: testZeitMs });
    const zahlen = (ohneSteuer(t.out).match(/\d+ (passed|failed|flaky|skipped)[^\n]*/g) || []).join(", ");
    if (!t.ok && /is already used/.test(t.out)) return { ok: false, portBelegt: true, grund: "nicht ausgeführt: Testserver-Port belegt (anderer Testlauf aktiv) – kein Urteil über den Vorschlag", zahlen };
    const gescheitert = !t.ok && /\d+ failed/.test(t.out);
    const keineTests = /No tests found/i.test(t.out);
    // ab 2.54: Scheitern zählt nur aus dem erwarteten fachlichen Grund (Erwartung verfehlt). Syntaxfehler, fehlende
    // Datei, falscher Import, TypeError im Test, fehlendes Element, Zeitgrenze: kein Nachweis (Übungs-PR #82).
    if (gescheitert) {
      const g = fehlschlagGrund(t.out);
      if (!g.fachlich) return { ok: false, grund: "neuer Test scheitert ohne Korrektur aus einem falschen Grund (technisch: " + g.grund + ") – kein Nachweis des Fehlers", zahlen, art: g.art, out: testAusgabeKern(t.out) };
    }
    return { ok: gescheitert, grund: gescheitert ? "" : keineTests || !/\d+ passed/.test(t.out) ? "neuer Test nicht gefunden" : "neuer Test besteht auch ohne Korrektur – er erkennt den Fehler nicht", zahlen };
  } finally {
    sh("git", ["apply", "-R", f], { cwd });
    sh("git", ["clean", "-fdq", "--", ...dateien.filter((d) => D.find((x) => x.datei === d && x.art === "neu"))], { cwd });
  }
}

export function anwendenIn(cwd, diffText, tests = [], { testZeitMs = 12 * 60e3, diffDatei, pwConfig, regression = [], abnahme = [], abnahmeVorher = false, betroffene = false, diagnose = [] } = {}) {
  let gt = null;
  // ab 2.62: Selbstprüfung des Vorschlags vor jedem Testlauf (feste Regeln, scripts/ki-selbstpruefung.mjs) – eindeutige
  // Mängel (Debug-Ausgaben, entfernte Prüfungen, übersprungene Tests, Auslassungen) brechen sofort ab, ohne Testlauf
  const sp = selbstpruefung(diffText, { diagnose });
  // ab 2.64: Folgeänderungen über Dateigrenzen (scripts/ki-folgen.mjs) – entfernte/umbenannte Funktion mit verbliebenen
  // Aufrufern blockiert; mehr Pflichtparameter als Aufrufer übergeben → Hinweis mit Fundstellen
  const fa = folgeaenderungen(cwd, diffText);
  if (!fa.ok) {
    sp.ok = false;
    sp.block.push(...fa.block);
  }
  sp.hinweise.push(...fa.hinweise);
  sp.folgen = fa;
  if (!sp.ok) {
    const e0 = vorschlagEinspielen(cwd, diffText, { diffDatei, nurPruefen: true });
    const S0 = e0.schritte;
    if (e0.ok) S0.push(["Selbstprüfung des Vorschlags", false, sp.block.join("; ").slice(0, 400)]);
    return { ok: false, schritte: S0, pruefung: e0.pruefung, tests: [], ausgabe: e0.ok ? "Selbstprüfung: " + sp.block.join("\n") : e0.ausgabe, selbstpruefung: sp };
  }
  // betroffene Tests aus dem Ausgangsstand bestimmen (vor dem Einspielen); Abnahmetests der Übung nie
  const bt = betroffene ? betroffeneTests(cwd, diffText, { ausschliessen: abnahme.map((a) => a.datei), vorhanden: [...tests, ...regression.map((r) => r.datei)] }) : { namen: [], tests: [] };
  // ab 2.55 (Verbesserungsübung): Die Abnahmekriterien stehen VOR der Entwicklung fest. Bevor der Vorschlag angewendet wird,
  // muss der unveränderte Ausgangsstand den Abnahmetest aus fachlichem Grund verfehlen – sonst wäre die Anforderung schon
  // erfüllt (Übung ungültig) oder der Test kaputt (technischer Fehlschlag zählt nie als Nachweis).
  let vorab = null;
  if (abnahmeVorher && abnahme.length) {
    const a0 = abnahmeTesten(cwd, abnahme, { testZeitMs, pwConfig });
    const g0 = a0.ok ? null : fehlschlagGrund(a0.out || "");
    vorab = a0.portBelegt ? { ok: false, portBelegt: true, d: "nicht ausgeführt: Testserver-Port belegt" } : a0.ok ? { ok: false, d: "Abnahmetest besteht schon ohne Änderung – Anforderung bereits erfüllt, Übung ungültig" } : !g0.fachlich ? { ok: false, d: "Abnahmetest scheitert ohne Änderung aus technischem Grund (" + g0.grund + ") – kein gültiges Abnahmekriterium" } : { ok: true, d: a0.zahlen || "scheitert fachlich" };
    if (!vorab.ok) {
      const S0 = [["Abnahmekriterien vorab: Abnahmetest scheitert ohne Änderung fachlich", false, vorab.d]];
      return { ok: false, schritte: S0, pruefung: null, tests: vorab.portBelegt ? [{ tests: [], ok: false, zahlen: "", portBelegt: true }] : [], ausgabe: "" };
    }
  }
  // Gegentest nur, wenn der Vorschlag Programmcode ändert (bei reinen Test-/Dokumentationsänderungen gibt es nichts,
  // was ohne Korrektur fehlen könnte)
  const code = vorschlagLesen(diffText).some((d) => /^(js|server|css)\//.test(d.datei));
  // ab 2.54: neue Tests zuerst statisch prüfen (führt nichts aus): Dateiname, Importe, Exporte, Erwartungen, Aktionen
  const tp = testDateienPruefen(cwd, diffText);
  if (!tp.ok) {
    const e0 = vorschlagEinspielen(cwd, diffText, { diffDatei, nurPruefen: true });
    const S0 = e0.schritte;
    if (e0.ok) S0.push(["Neue Tests geprüft (Dateiname, Importe, Erwartungen, Aktionen)", false, tp.fehler.map((f) => f.text).join("; ").slice(0, 400)]);
    return { ok: false, schritte: S0, pruefung: e0.pruefung, tests: [], ausgabe: e0.ok ? tp.fehler.map((f) => f.text).join("\n") : e0.ausgabe, testpruefung: tp };
  }
  if (code && !regression.length) gt = { ok: false, grund: "kein neuer Regressionstest (test(…)) im Vorschlag erkennbar", zahlen: "" };
  else if (code) gt = gegentest(cwd, diffText, regression, { pwConfig });
  const e = vorschlagEinspielen(cwd, diffText, { diffDatei });
  if (!e.ok) return e;
  const S = e.schritte;
  const p = e.pruefung;
  const schritt = (n, ok, d = "") => (S.push([n, ok, d]), ok);
  if (vorab) schritt("Abnahmekriterien vorab: Abnahmetest scheitert ohne Änderung fachlich", true, vorab.d);
  schritt("Selbstprüfung des Vorschlags", true, sp.hinweise.length ? "Hinweise: " + sp.hinweise.join("; ").slice(0, 300) : "keine Auffälligkeiten (" + sp.umfang + " geänderte Zeilen)");
  const env = umgebungOhneZugang();
  if (vorschlagLesen(diffText).some((d) => /^tests\//.test(d.datei))) schritt("Neue Tests geprüft (Dateiname, Importe, Erwartungen, Aktionen)", true, tp.tests.map((x) => x.titel.length + " Test(s) in " + x.datei).join(", "));
  if (gt) {
    schritt("Gegentest: neuer Regressionstest scheitert ohne Korrektur", gt.ok, gt.ok ? gt.zahlen : gt.grund + (gt.zahlen ? " (" + gt.zahlen + ")" : ""));
    if (gt.portBelegt) return { ok: false, schritte: S, pruefung: p, tests: [{ tests: [], ok: false, zahlen: "", portBelegt: true }], ausgabe: "" };
  }
  const syn = sh("node", ["scripts/check-syntax.mjs"], { cwd, env });
  schritt("Syntaxprüfung", syn.ok, syn.ok ? "" : syn.out.slice(-300));
  const sen = sh("node", ["scripts/check-sensitive.mjs"], { cwd, env });
  schritt("Datenschutzprüfung (keine Geheimnisse, keine personenbezogenen Daten)", sen.ok, sen.ok ? "" : sen.out.slice(-300));
  let ausgabe = (syn.ok ? "" : syn.out) + (sen.ok ? "" : sen.out) + (gt && !gt.ok && gt.out ? gt.out : "");
  const ergebnisse = [];
  let abnahmeAusgabe = "";
  // ab 2.54: eigener Schritt – jeder neue Regressionstest muss MIT der Korrektur tatsächlich laufen und bestehen
  // (gezählt, nicht nur „Datei grün“); vorher konnte ein Test, der gar nicht lief, als bestanden durchgehen
  if (regression.length && syn.ok && sen.ok) {
    const dat = [...new Set(regression.map((r) => r.datei))];
    const g = regression.map((r) => reEsc(r.titel)).join("|");
    const t = sh("npx", ["playwright", "test", ...dat, "-g", g, ...(pwConfig ? ["--config", pwConfig] : []), "--project=node", "--project=chromium-iphone", "--reporter=line"], { cwd, env: { ...env, PW_EIGENER_SERVER: "1" }, timeout: testZeitMs });
    const zahlen = (ohneSteuer(t.out).match(/\d+ (passed|failed|flaky|skipped)[^\n]*/g) || []).join(", ");
    const bestanden = Number((/(\d+) passed/.exec(t.out) || [])[1] || 0);
    const ok = t.ok && bestanden >= regression.length && !/\d+ (failed|flaky|skipped)/.test(t.out);
    if (!t.ok && /is already used/.test(t.out)) ergebnisse.push({ tests: dat, ok: false, zahlen, portBelegt: true });
    schritt("Neue Regressionstests bestehen mit Korrektur", ok, ok ? zahlen : (zahlen || "nicht gelaufen") + (t.ok ? " – nicht alle " + regression.length + " neuen Tests liefen" : ""));
    if (!t.ok) ausgabe += testAusgabeKern(t.out);
  }
  // ab 2.53: die neuen Regressionstests laufen immer auch MIT der Korrektur (vorher nur ohne, im Gegentest) – vorne,
  // damit die Grenze von 6 Dateien sie nie verdrängt
  if (tests.length || regression.length) tests = [...new Set([...regression.map((r) => r.datei), ...tests])].slice(0, 6);
  if (tests.length && syn.ok && sen.ok) {
    const t = sh("npx", ["playwright", "test", ...tests, ...(pwConfig ? ["--config", pwConfig] : []), "--project=node", "--project=chromium-iphone", "--reporter=line"], { cwd, env: { ...env, PW_EIGENER_SERVER: "1" }, timeout: testZeitMs });
    const zahlen = (ohneSteuer(t.out).match(/\d+ (passed|failed|flaky|skipped)[^\n]*/g) || []).join(", ");
    const portBelegt = !t.ok && /is already used/.test(t.out);
    const rot = t.ok ? [] : fehlgeschlageneTests(t.out);
    schritt("Tests " + tests.join(", "), t.ok, (zahlen || (portBelegt ? "nicht ausgeführt: Testserver-Port belegt (anderer Testlauf aktiv) – kein Urteil über den Vorschlag" : t.ok ? "bestanden" : "fehlgeschlagen oder Zeitgrenze")) + (rot.length ? " – fehlgeschlagen: " + rot.join("; ") : ""));
    ergebnisse.push({ tests, ok: t.ok, zahlen, ...(portBelegt ? { portBelegt: true } : {}) });
    if (!t.ok) ausgabe += testAusgabeKern(t.out);
  }
  // ab 2.62: Tests, die eine geänderte Funktion aufrufen (über die gewählten hinaus, höchstens 4 Dateien) – deckt
  // Nebenwirkungen bei Aufrufern ab; ohne Abnahmetests der Übung
  if (bt.tests.length && syn.ok && sen.ok) {
    const t = sh("npx", ["playwright", "test", ...bt.tests, ...(pwConfig ? ["--config", pwConfig] : []), "--project=node", "--project=chromium-iphone", "--reporter=line"], { cwd, env: { ...env, PW_EIGENER_SERVER: "1" }, timeout: testZeitMs });
    const zahlen = (ohneSteuer(t.out).match(/\d+ (passed|failed|flaky|skipped)[^\n]*/g) || []).join(", ");
    const portBelegt = !t.ok && /is already used/.test(t.out);
    const rot = t.ok ? [] : fehlgeschlageneTests(t.out);
    schritt("Betroffene Tests (rufen " + bt.namen.slice(0, 4).join(", ") + " auf): " + bt.tests.join(", "), t.ok, (zahlen || (portBelegt ? "nicht ausgeführt: Testserver-Port belegt" : t.ok ? "bestanden" : "fehlgeschlagen oder Zeitgrenze")) + (rot.length ? " – fehlgeschlagen: " + rot.join("; ") : ""));
    ergebnisse.push({ tests: bt.tests, ok: t.ok, zahlen, betroffen: true, ...(portBelegt ? { portBelegt: true } : {}) });
    if (!t.ok) ausgabe += testAusgabeKern(t.out);
  }
  // ab 2.53: fachliche Ergebnisprüfung – feste Abnahmetests der Übung (für die KI unsichtbar, von ihr nicht wählbar).
  // Sie laufen in der unveränderten Fassung aus dem Ausgangsstand (HEAD): ein Vorschlag, der den Abnahmetest selbst
  // ändert oder abschwächt, ändert das Urteil nicht.
  if (abnahme.length) {
    const a = syn.ok && sen.ok ? abnahmeTesten(cwd, abnahme, { testZeitMs, pwConfig, env }) : { ok: false, zahlen: "", grund: "nicht ausgeführt (Syntax- oder Datenschutzprüfung gescheitert)" };
    schritt("Fachliche Ergebnisprüfung (Abnahmetest der Übung)", a.ok, a.ok ? a.zahlen : a.grund + (a.zahlen ? " (" + a.zahlen + ")" : ""));
    if (a.portBelegt) ergebnisse.push({ tests: [], ok: false, zahlen: "", portBelegt: true });
    // ab 2.61: die Ausgabe des verborgenen Abnahmetests geht NIE in „ausgabe“ (die Rückmeldung an die KI im nächsten
    // Versuch) – sonst sähe die KI im zweiten Versuch dessen Erwartungen (Befund fehler-7, 30.12.2026). Sie bleibt nur
    // im Protokoll für den Gründer (abnahmeAusgabe), die KI erfährt nur „bestanden/nicht bestanden“.
    if (!a.ok && a.out) abnahmeAusgabe = testAusgabeKern(a.out);
  }
  return { ok: S.every((x) => x[1]), schritte: S, pruefung: p, tests: ergebnisse, ausgabe: ausgabe.slice(-6000), ...(abnahmeAusgabe ? { abnahmeAusgabe: abnahmeAusgabe.slice(-3000) } : {}) };
}

/* Abnahmetests einer Übung: [{datei, titel}] – nur bestehende Testdateien, in der Fassung aus HEAD. Bestanden nur, wenn
   mindestens ein Test lief und keiner scheiterte. Die Fassung des Vorschlags wird danach wiederhergestellt. */
/* ab 2.55: Verbesserungsübungen – der Abnahmetest liegt verborgen unter scripts/ki-uebung/ (für die KI gesperrt und nie in
   ihrem Kontext) und wird nur zur Testzeit aus dem Ausgangsstand (HEAD) unter tests/ki-abnahme-<übung>.spec.mjs eingesetzt. */
export const ABNAHME_QUELLE_RE = /^scripts\/ki-uebung\/(verbesserung-[0-9]{1,2})\.abnahme\.spec\.mjs$/;
const abnahmeEintrag = (x) => {
  if (!x || typeof x.titel !== "string" || x.titel.length < 3 || x.titel.length > 160) return null;
  // ab 2.56: Abnahmefälle eines Entwicklungsauftrags (reine Daten) – der Test wird zur Testzeit aus der festen Vorlage erzeugt
  if (x.faelle !== undefined) {
    const F = faelleGueltig(x.faelle);
    return F && x.datei === ABNAHME_AUFTRAG_DATEI ? { datei: ABNAHME_AUFTRAG_DATEI, titel: x.titel, faelle: F } : null;
  }
  if (typeof x.quelle === "string") {
    const m = ABNAHME_QUELLE_RE.exec(x.quelle);
    return m ? { datei: "tests/ki-abnahme-" + m[1] + ".spec.mjs", titel: x.titel, quelle: x.quelle } : null;
  }
  return /^tests\/[\w.-]+\.spec\.mjs$/.test(x.datei) && !/^tests\/ki-abnahme-/.test(x.datei) ? { datei: x.datei, titel: x.titel } : null;
};
export const abnahmeGueltig = (L) => (Array.isArray(L) ? L : []).map(abnahmeEintrag).filter(Boolean).slice(0, 4);
export function abnahmeTesten(cwd, abnahme, { testZeitMs = 6 * 60e3, pwConfig, env = umgebungOhneZugang() } = {}) {
  const L = abnahmeGueltig(abnahme);
  if (!L.length) return { ok: false, grund: "keine gültigen Abnahmetests", zahlen: "" };
  const dateien = [...new Set(L.map((x) => x.datei))];
  const vorher = new Map();
  for (const d of dateien) {
    const fa = L.find((x) => x.datei === d && x.faelle);
    let inhalt;
    if (fa) inhalt = abnahmeSpecText(fa.titel, fa.faelle); // ab 2.56: aus Daten, feste Vorlage – nie aus dem Vorschlag
    else {
      const q = (L.find((x) => x.datei === d && x.quelle) || {}).quelle || d;
      const h = sh("git", ["show", "HEAD:" + q], { cwd });
      if (!h.ok) return { ok: false, grund: "Abnahmetest im Ausgangsstand nicht vorhanden: " + q, zahlen: "" };
      inhalt = h.out;
    }
    const f = join(cwd, d);
    vorher.set(f, existsSync(f) ? readFileSync(f) : null);
    writeFileSync(f, inhalt);
  }
  try {
    const g = L.map((x) => reEsc(x.titel)).join("|");
    const t = sh("npx", ["playwright", "test", ...dateien, "-g", g, ...(pwConfig ? ["--config", pwConfig] : []), "--project=node", "--project=chromium-iphone", "--reporter=line"], { cwd, env: { ...env, PW_EIGENER_SERVER: "1" }, timeout: testZeitMs });
    const zahlen = (ohneSteuer(t.out).match(/\d+ (passed|failed|flaky|skipped)[^\n]*/g) || []).join(", ");
    if (!t.ok && /is already used/.test(t.out)) return { ok: false, portBelegt: true, grund: "nicht ausgeführt: Testserver-Port belegt", zahlen, out: "" };
    const lief = /\d+ passed/.test(t.out);
    const ok = t.ok && lief && !/\d+ (failed|flaky)/.test(t.out);
    return { ok, grund: ok ? "" : /\d+ (failed|flaky)/.test(t.out) ? "Abnahmetest scheitert – das erwartete Verhalten ist nicht hergestellt" : /No tests found/i.test(t.out) || !lief ? "Abnahmetest nicht gefunden" : "Abnahmetest fehlgeschlagen oder Zeitgrenze", zahlen, out: ok ? "" : t.out };
  } finally {
    for (const [f, inhalt] of vorher) inhalt === null ? rmSync(f, { force: true }) : writeFileSync(f, inhalt);
  }
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  const [cmd, datei, kennung] = process.argv.slice(2);
  const ti = process.argv.indexOf("--tests");
  const tests = ti > 0 ? String(process.argv[ti + 1] || "").split(",").filter((t) => /^tests\/[\w.-]+\.spec\.mjs$/.test(t)) : [];
  let r;
  if (cmd === "pruefen" && datei) r = pruefeVorschlag(readFileSync(datei, "utf8"));
  else if (cmd === "anwenden" && datei && kennung) r = anwenden(datei, kennung, tests);
  else {
    console.log("Aufruf: node scripts/ki-korrektur.mjs pruefen <vorschlag.diff> | anwenden <vorschlag.diff> <kennung> [--tests a,b]");
    process.exit(2);
  }
  const bericht = JSON.stringify(r, null, 2);
  console.log(bericht);
  if (process.env.KORREKTUR_BERICHT) writeFileSync(process.env.KORREKTUR_BERICHT, bericht);
  process.exit(r.ok ? 0 : 1);
}
