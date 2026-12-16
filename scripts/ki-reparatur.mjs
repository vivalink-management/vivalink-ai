#!/usr/bin/env node
/* Begrenzter Korrekturkreislauf ohne Claude (ab 2.48) – läuft im geschützten Ablauf .github/workflows/ki-korrektur.yml.

   Ablauf je Störung (nur technische Angaben):
   1. Analyse ohne KI (scripts/ki-analyse.mjs): betroffene Dateien, Abhängigkeiten, geschwärzte Ausschnitte, Tests.
   2. Der eigene KI-Worker (Workers AI, kostenloses Kontingent) bekommt NUR diese Ausschnitte und schlägt Ursache und
      Korrektur (unified diff, mit Regressionstest) vor.
   3. Der Vorschlag wird geprüft (Umfang, gesperrte Bereiche, verbotene Inhalte; scripts/ki-korrektur.mjs) und in einem
      ISOLIERTEN Arbeitsverzeichnis (git worktree, Zweig ki/korrektur-<id>) angewendet; Syntax-, Datenschutz- und
      ausgewählte Tests laufen.
   4. Scheitert er, bekommt die KI die (geschwärzte) Testausgabe und darf GENAU EINMAL überarbeiten.
   5. Erfolg → Commit auf dem Zweig (nicht übertragen; das macht der Ablauf als Entwurfs-Pull-Request).
   Harte Grenzen (GRENZEN): Versuche, KI-Aufrufe, Laufzeit, Testzeit, Läufe je Tag. Keine Schleife ohne Ende.

   NIE: auf main schreiben, zusammenführen, genehmigen, veröffentlichen, Abläufe/Regeln/Berechtigungen ändern.

   Aufruf (im Ablauf):
     node scripts/ki-reparatur.mjs --stoerung <datei.json> --bericht <bericht.json> [--probe]
       --probe   nur Analyse (kein KI-Aufruf, kein Zweig) – zeigt, was an den KI-Worker ginge
   KI-Zugang: KI_URL (https://vivalink-ki…/v1/ki/code) und ein kurzlebiger GitHub-OIDC-Nachweis (per Aufruf aus ACTIONS_ID_TOKEN_REQUEST_URL) – kein Schlüssel.
*/
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { analysieren, kiAnfrage, kiAntwortLesen, risikoBewerten, schwaerzen } from "./ki-analyse.mjs";
import { anwendenIn, sh } from "./ki-korrektur.mjs";

export const GRENZEN = Object.freeze({
  versuche: 2, // erster Vorschlag + genau eine Überarbeitung
  kiAufrufe: 2,
  laufzeitMs: 25 * 60e3, // gesamter Kreislauf (der Ablauf hat zusätzlich timeout-minutes)
  testZeitMs: 10 * 60e3, // je Testlauf
  kiZeitMs: 120e3, // je KI-Anfrage
  laeufeJeTag: 3, // geprüft im Ablauf (GitHub-API) und im KI-Worker (Tagesgrenze)
  mindestWahrscheinlichkeit: 0.3, // darunter wird kein Zweig angelegt – Ergebnis „unsicher“ an den Gründer
});

/* KI-Worker-Aufruf mit kurzlebigem OIDC-Nachweis (kein dauerhafter Schlüssel) */
/* GitHub-OIDC-Nachweis im Ablauf holen (nur mit „permissions: id-token: write“ vorhanden). Der Nachweis wird nie
   ausgegeben oder gespeichert; er gilt wenige Minuten und beim KI-Worker bzw. Agenten nur einmal. */
export function githubOidc(aud, { env = process.env, fetchFn = fetch } = {}) {
  return async () => {
    const u = env.ACTIONS_ID_TOKEN_REQUEST_URL,
      t = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
    if (!u || !t) return null;
    const r = await fetchFn(u + (u.includes("?") ? "&" : "?") + "audience=" + encodeURIComponent(aud), { headers: { authorization: "Bearer " + t, accept: "application/json" } });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j.value === "string" ? j.value : null;
  };
}

/* oidc: async () → frischer GitHub-OIDC-Nachweis. Jeder Nachweis gilt beim KI-Worker nur EINMAL – daher je Aufruf neu. */
export function kiCodeClient({ url, oidc, fetchFn = fetch, zeitMs = GRENZEN.kiZeitMs }) {
  return async (messages) => {
    let tok = null;
    try {
      tok = typeof oidc === "function" ? await oidc() : null;
    } catch {
      tok = null;
    }
    if (!tok || typeof tok !== "string") return { ok: false, fehler: "kein GitHub-Nachweis erhältlich" };
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), zeitMs);
    try {
      const r = await fetchFn(url, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + tok }, body: JSON.stringify({ zweck: "code", messages }), signal: ctl.signal });
      const tx = await r.text();
      let j = null;
      try {
        j = JSON.parse(tx);
      } catch {
        j = null;
      }
      if (!r.ok) return { ok: false, fehler: "KI-Worker " + r.status + (j && j.error ? " (" + String(j.error).slice(0, 80) + ")" : "") };
      return { ok: true, text: String((j && j.text) || ""), neurons: (j && j.usage && j.usage.neurons) || null, modell: (j && j.model) || null };
    } catch (e) {
      return { ok: false, fehler: "KI-Worker nicht erreichbar (" + String((e && e.name) || e).slice(0, 40) + ")" };
    } finally {
      clearTimeout(t);
    }
  };
}

function arbeitsverzeichnis(root, zweig) {
  const dir = mkdtempSync(join(tmpdir(), "ki-korrektur-"));
  rmSync(dir, { recursive: true, force: true });
  const r = sh("git", ["worktree", "add", "-b", zweig, dir, "HEAD"], { cwd: root });
  if (!r.ok) return { ok: false, fehler: r.out };
  if (existsSync(join(root, "node_modules")) && !existsSync(join(dir, "node_modules"))) symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "dir");
  return { ok: true, dir };
}
function zuruecksetzen(dir) {
  sh("git", ["checkout", "--", "."], { cwd: dir });
  sh("git", ["clean", "-fdq", "-e", "node_modules"], { cwd: dir });
}
export function aufraeumen(root, dir, zweig, { zweigBehalten = false } = {}) {
  if (dir) sh("git", ["worktree", "remove", "--force", dir], { cwd: root });
  if (zweig && !zweigBehalten) sh("git", ["branch", "-D", zweig], { cwd: root });
}

/* Der Kreislauf. ki: async (messages) => {ok, text, neurons}; uhr für Tests ersetzbar. */
export async function reparieren({ root, stoerung, ki, probe = false, uhr = () => Date.now(), testsAusfuehren = true, grenzen = GRENZEN, pwConfig }) {
  const t0 = uhr();
  const B = { version: 1, start: new Date(t0).toISOString(), ergebnis: null, versuche: [], kiAufrufe: 0, neurons: 0, grenzen };
  const fertig = (ergebnis, extra = {}) => Object.assign(B, { ergebnis, dauerSek: Math.round((uhr() - t0) / 1000) }, extra);
  const a = analysieren(root, stoerung);
  if (!a.stoerung) return fertig("ungueltig", { fehler: a.fehler });
  B.stoerung = a.stoerung;
  B.analyse = { karte: a.karte, kandidaten: a.kandidaten, abhaengigkeiten: a.abhaengigkeiten, tests: a.tests, ausschnitte: { zeichen: a.ausschnitte.zeichen, geschwaerzt: a.geschwaerzt, teile: a.ausschnitte.teile.map((t) => ({ datei: t.datei, von: t.von, bis: t.bis, zeichen: t.text.length })) } };
  if (!a.ok) return fertig("keine_kandidaten", { fehler: a.fehler });
  if (probe) return fertig("probe", { hinweis: "nur Analyse – kein KI-Aufruf, kein Zweig" });
  const zweig = "ki/korrektur-" + a.stoerung.id;
  B.zweig = zweig;
  const wt = arbeitsverzeichnis(root, zweig);
  if (!wt.ok) return fertig("abgebrochen", { fehler: ["isoliertes Arbeitsverzeichnis nicht anlegbar: " + String(wt.fehler).slice(0, 200)] });
  const erlaubt = a.kandidaten.map((k) => k.datei);
  let vorher = null,
    erfolg = null;
  try {
    for (let v = 1; v <= grenzen.versuche; v++) {
      if (uhr() - t0 > grenzen.laufzeitMs) {
        B.versuche.push({ nr: v, ok: false, grund: "Laufzeitgrenze erreicht" });
        break;
      }
      if (B.kiAufrufe >= grenzen.kiAufrufe) break;
      const nachricht = kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests, vorher);
      // letzte Prüfung direkt vor dem Senden: darf nichts Vertrauliches mehr enthalten (alles ist bereits geschwärzt)
      const rest = nachricht.reduce((n, m) => n + schwaerzen(m.content).geschwaerzt, 0);
      if (rest) {
        B.versuche.push({ nr: v, ok: false, grund: "Ausgangsprüfung: " + rest + " vertrauliche Stelle(n) – nichts gesendet" });
        break;
      }
      B.kiAufrufe++;
      const k = await ki(nachricht);
      if (k && k.neurons) B.neurons += k.neurons;
      if (!k || !k.ok) {
        B.versuche.push({ nr: v, ok: false, grund: (k && k.fehler) || "keine Antwort" });
        break; // KI nicht verfügbar: nicht wiederholen (Kontingent schonen)
      }
      const ant = kiAntwortLesen(k.text, { erlaubteDateien: erlaubt });
      if (!ant.ok) {
        B.versuche.push({ nr: v, ok: false, grund: "Antwort unbrauchbar: " + ant.fehler.join(", ") });
        vorher = { grund: "Antwort unbrauchbar (" + ant.fehler.join(", ") + ")", ausgabe: "" };
        continue;
      }
      if (ant.wahrscheinlichkeit < grenzen.mindestWahrscheinlichkeit) {
        B.versuche.push({ nr: v, ok: false, grund: "KI selbst unsicher (Wahrscheinlichkeit " + ant.wahrscheinlichkeit + ")", ursache: ant.ursache });
        B.unsicher = { ursache: ant.ursache, begruendung: ant.begruendung };
        break;
      }
      const tests = [...new Set([...ant.tests, ...a.tests])].filter((t) => existsSync(join(wt.dir, t)) || /^tests\//.test(t)).slice(0, 5);
      const r = anwendenIn(wt.dir, ant.diff, testsAusfuehren ? tests : [], { testZeitMs: grenzen.testZeitMs, diffDatei: join(tmpdir(), "ki-vorschlag-" + a.stoerung.id + "-" + v + ".diff"), pwConfig });
      const risiko = r.pruefung && r.pruefung.ok ? risikoBewerten(r.pruefung, a._karte) : null;
      B.versuche.push({ nr: v, ok: r.ok, ursache: ant.ursache, wahrscheinlichkeit: ant.wahrscheinlichkeit, schritte: r.schritte, tests: r.tests, risiko, grund: r.ok ? null : (r.schritte.find((s) => !s[1]) || ["?"])[0] });
      if (r.ok) {
        erfolg = { ant, r, risiko, tests };
        break;
      }
      // Tests konnten gar nicht laufen (Testserver-Port belegt): kein Urteil über den Vorschlag, keine weiteren KI-Aufrufe
      if ((r.tests || []).some((t) => t.portBelegt)) {
        B.testsNichtAusfuehrbar = true;
        break;
      }
      vorher = { grund: (r.schritte.find((s) => !s[1]) || ["unbekannt", false, ""]).slice(0, 3).join(": "), ausgabe: r.ausgabe };
      zuruecksetzen(wt.dir);
    }
    if (!erfolg) {
      aufraeumen(root, wt.dir, zweig);
      return fertig(B.testsNichtAusfuehrbar ? "tests_nicht_ausfuehrbar" : B.unsicher ? "unsicher" : "fehlgeschlagen", { zweig: null });
    }
    // Commit auf dem Zweig (nur im isolierten Verzeichnis; übertragen wird im Ablauf als Entwurfs-Pull-Request)
    sh("git", ["add", "-A"], { cwd: wt.dir });
    const msg = "KI-Korrektur " + a.stoerung.id + ": " + erfolg.ant.ursache.slice(0, 60) + "\n\nVorbereitet vom eigenen KI-Worker im geschützten Ablauf (ohne Claude). Nur zur Prüfung durch den Gründer.";
    const c = sh("git", ["-c", "user.name=vivalink-ki-korrektur", "-c", "user.email=ki-korrektur@users.noreply.github.com", "commit", "-q", "-m", msg], { cwd: wt.dir });
    if (!c.ok) {
      aufraeumen(root, wt.dir, zweig);
      return fertig("abgebrochen", { fehler: ["Commit nicht möglich: " + c.out.slice(0, 200)] });
    }
    // Übergabe an den schreibenden Auftrag des Ablaufs als Patch (dort läuft kein vorgeschlagener Code)
    const fp = sh("git", ["format-patch", "-1", "--stdout", "HEAD"], { cwd: wt.dir });
    aufraeumen(root, wt.dir, zweig, { zweigBehalten: true });
    if (!fp.ok || fp.out.length > 200000) return fertig("abgebrochen", { fehler: ["Patch nicht erzeugbar"] });
    B.patch = fp.out;
    return fertig("korrektur_bereit", { ursache: erfolg.ant.ursache, wahrscheinlichkeit: erfolg.ant.wahrscheinlichkeit, begruendung: erfolg.ant.begruendung, risiko: erfolg.risiko, tests: erfolg.tests, prText: prText(B, erfolg) });
  } catch (e) {
    aufraeumen(root, wt.dir, zweig);
    return fertig("abgebrochen", { fehler: [String((e && e.message) || e).slice(0, 300)] });
  }
}

export function prText(B, e) {
  const s = (t) => schwaerzen(t).text;
  const v = B.versuche.map((x) => "- Versuch " + x.nr + ": " + (x.ok ? "bestanden" : "gescheitert – " + s(x.grund || "")) + (x.tests && x.tests.length ? " (" + x.tests.map((t) => t.zahlen || (t.ok ? "ok" : "fehlgeschlagen")).join("; ") + ")" : "")).join("\n");
  return [
    "## Korrekturvorschlag des eigenen KI-Workers (ohne Claude)",
    "",
    "**Störung:** `" + B.stoerung.fehlerkennung + "` (" + s(B.stoerung.titel || B.stoerung.komponente || "") + ", Version " + (B.stoerung.version || "?") + ")",
    "",
    "**Wahrscheinlichste Ursache** (Einschätzung der KI, Wahrscheinlichkeit " + Math.round(e.ant.wahrscheinlichkeit * 100) + " %): " + s(e.ant.ursache),
    "",
    "**Begründung:** " + s(e.ant.begruendung || "–"),
    "",
    "**Betroffene Dateien (Analyse):** " + B.analyse.kandidaten.map((k) => "`" + k.datei + "`").join(", "),
    "",
    "**Risiko:** " + (e.risiko ? e.risiko.stufe + " – " + (e.risiko.gruende.join("; ") || "nur Tests/Dokumentation") + ". " + e.risiko.hinweis : "unbekannt"),
    "",
    "**Tests im isolierten Verzeichnis:**",
    v,
    "",
    "Die vollständige Testsuite (Chromium und WebKit) läuft zusätzlich als Pflichtprüfung `test` dieses Pull Requests.",
    "",
    "**Grenzen:** " + B.kiAufrufe + " von " + B.grenzen.kiAufrufe + " KI-Aufrufen, " + B.versuche.length + " von " + B.grenzen.versuche + " Versuchen. Nichts wurde zusammengeführt oder veröffentlicht. Entwurf – erst nach Prüfung durch den Gründer als bereit markieren.",
  ].join("\n");
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  const arg = (n) => {
    const i = process.argv.indexOf(n);
    return i > 0 ? process.argv[i + 1] : null;
  };
  const sf = arg("--stoerung"),
    bf = arg("--bericht") || "ki-korrektur-bericht.json";
  if (!sf) {
    console.log("Aufruf: node scripts/ki-reparatur.mjs --stoerung <datei.json> --bericht <bericht.json> [--probe]");
    process.exit(2);
  }
  const probe = process.argv.includes("--probe");
  const url = process.env.KI_URL,
    oidc = githubOidc("vivalink-ki");
  if (!probe && !(url && process.env.ACTIONS_ID_TOKEN_REQUEST_URL)) {
    console.error("KI_URL oder GitHub-Nachweis (id-token) fehlt – nur --probe möglich.");
    process.exit(2);
  }
  const B = await reparieren({ root: process.cwd(), stoerung: JSON.parse(readFileSync(sf, "utf8")), probe, ki: probe ? null : kiCodeClient({ url, oidc }) });
  delete B._karte;
  writeFileSync(bf, JSON.stringify(B, null, 2));
  console.log(JSON.stringify({ ergebnis: B.ergebnis, zweig: B.zweig || null, versuche: B.versuche.length, kiAufrufe: B.kiAufrufe, dauerSek: B.dauerSek }));
  process.exit(["korrektur_bereit", "probe"].includes(B.ergebnis) ? 0 : 1);
}
