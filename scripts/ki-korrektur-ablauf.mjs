#!/usr/bin/env node
/* Steuerung des geschützten Korrekturablaufs (ab 2.48) – aufgerufen NUR aus .github/workflows/ki-korrektur.yml.

   Schritte (alle mit geringsten Rechten, alle begrenzt):
   1. tageslimit  – zählt die Läufe dieses Ablaufs heute (GitHub-API, nur lesen); mehr als GRENZEN.laeufeJeTag → Ende.
   2. stoerung    – Eingabe (manueller Start) oder nächste technische Störung vom Agenten (GitHub-OIDC, kein Schlüssel).
   3. (Kreislauf: scripts/ki-reparatur.mjs vorschlagen/testen – getrennte Aufträge, siehe dort)
   4. abgeben     – letzten Stand auswerten (abschluss), den Diff aus dem VORSCHLAGSAUFTRAG erneut vollständig prüfen
                    und nur mit git apply einspielen (nichts ausführen), Zweig ki/korrektur-<id> übertragen (NIE main),
                    Entwurfs-Pull-Request anlegen, Tests auf dem Zweig
                    starten (workflow_dispatch – Pull Requests des Ablaufs lösen sonst keine Prüfungen aus), Ergebnis an
                    den Agenten melden. Kein Zusammenführen, keine Genehmigung, keine Veröffentlichung.
   Zugang: GITHUB_TOKEN des Ablaufs (contents/pull-requests/actions: write, nur dieses Repository, endet mit dem Lauf),
   GitHub-OIDC für KI-Worker und Agent. Es gibt keine gespeicherten Zugangsdaten. */
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { GRENZEN, githubOidc, abschluss } from "./ki-reparatur.mjs";
import { schwaerzen } from "./ki-analyse.mjs";
import { sh, vorschlagEinspielen } from "./ki-korrektur.mjs";

export const ZWEIG_RE = /^ki\/korrektur-[a-z0-9-]{3,40}$/;
export const AGENT_AUD = "vivalink-agent";
const API = "https://api.github.com";

function gh(env, fetchFn) {
  const repo = env.GITHUB_REPOSITORY;
  return async (method, pfad, body) => {
    const r = await fetchFn(API + "/repos/" + repo + pfad, {
      method,
      headers: { authorization: "Bearer " + env.GITHUB_TOKEN, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    let j = null;
    try {
      j = await r.json();
    } catch {
      j = null;
    }
    return { ok: r.ok, status: r.status, j };
  };
}

/* 1. Läufe heute (UTC) – der laufende zählt mit */
export async function tageslimit({ env = process.env, fetchFn = fetch, jetzt = Date.now(), grenze = GRENZEN.laeufeJeTag } = {}) {
  const tag = new Date(jetzt).toISOString().slice(0, 10);
  const r = await gh(env, fetchFn)("GET", "/actions/workflows/ki-korrektur.yml/runs?per_page=50&created=%3E%3D" + tag);
  if (!r.ok) return { ok: false, grund: "Läufe nicht lesbar (" + r.status + ")" };
  const n = (r.j.workflow_runs || []).filter((x) => x.event !== "pull_request" && String(x.run_started_at || x.created_at || "").startsWith(tag)).length;
  return n > grenze ? { ok: false, grund: "Tagesgrenze erreicht (" + n + "/" + grenze + ")", n } : { ok: true, n };
}

/* 2. Störung bestimmen */
export async function stoerungHolen({ env = process.env, fetchFn = fetch, oidc = githubOidc(AGENT_AUD, { env, fetchFn }) } = {}) {
  if (env.KK_QUELLE !== "agent") {
    const id = String(env.KK_FEHLERKENNUNG || "").toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
    return { ok: true, quelle: "eingabe", stoerung: { id: (id || "eingabe") + "-" + String(env.GITHUB_RUN_ID || "0").slice(-8), fehlerkennung: env.KK_FEHLERKENNUNG || "", beschreibung: env.KK_BESCHREIBUNG || "", komponente: "manuell" } };
  }
  const url = env.AGENT_URL;
  if (!/^https:\/\/vivalink-agent\.[a-z0-9-]+\.workers\.dev$/.test(String(url || ""))) return { ok: false, grund: "Agent-Adresse fehlt" };
  const tok = await oidc();
  if (!tok) return { ok: false, grund: "kein GitHub-Nachweis" };
  const r = await fetchFn(url + "/v1/agent/technik/auftrag", { method: "POST", headers: { authorization: "Bearer " + tok, "content-type": "application/json" }, body: "{}" });
  let j = null;
  try {
    j = await r.json();
  } catch {
    j = null;
  }
  if (!r.ok) return { ok: false, grund: "Agent " + r.status + (j && j.error ? " (" + String(j.error).slice(0, 60) + ")" : "") };
  if (!j || !j.stoerung) return { ok: true, quelle: "agent", keine: true };
  return { ok: true, quelle: "agent", stoerung: j.stoerung, auftrag: j.id || null };
}

/* 4. Abgeben: Zweig, Entwurfs-PR, Tests, Meldung.
   Der Diff kommt aus dem vertrauenswürdigen Vorschlagsauftrag (dort lief kein vorgeschlagener Code), NIE aus dem
   Testauftrag. Er wird hier unabhängig erneut geprüft (gesperrte Bereiche, Inhalte, Gegenprüfung durch git) und nur mit
   git apply eingespielt. Eingespielt und übertragen werden genau die geprüften Dateien. */
export async function abgeben({ bericht, env = process.env, fetchFn = fetch, git = (a) => sh("git", a), cwd = process.cwd(), oidc = githubOidc(AGENT_AUD, { env, fetchFn }), auftrag = null } = {}) {
  const A = { zweig: null, pr: null, vergleich: null, tests: null, gemeldet: false, schritte: [] };
  const api = gh(env, fetchFn);
  if (bericht.ergebnis === "korrektur_bereit") {
    const z = String(bericht.zweig || "");
    // harte Sperre: nur ki/korrektur-*, nie main oder andere Zweige
    if (!ZWEIG_RE.test(z) || z === "main") {
      A.schritte.push(["Zweigname", false]);
      return A;
    }
    if (typeof bericht.diff !== "string" || !bericht.diff) {
      A.schritte.push(["Vorschlag vorhanden", false]);
      return A;
    }
    const sauber = git(["status", "--porcelain"]);
    if (!sauber.ok || sauber.out.trim()) {
      A.schritte.push(["Arbeitsverzeichnis sauber", false]);
      return A;
    }
    const b = git(["checkout", "-q", "-b", z]);
    if (!b.ok) {
      A.schritte.push(["Zweig angelegt", false]);
      return A;
    }
    const e = vorschlagEinspielen(cwd, bericht.diff);
    A.schritte.push(["Vorschlag erneut geprüft und eingespielt (ohne Ausführung)", e.ok, e.ok ? "" : (e.schritte.find((x) => !x[1]) || ["", false, ""]).slice(0, 3).join(": ").slice(0, 300)]);
    if (!e.ok) return A;
    const dateien = e.pruefung.dateien.map((d) => d.datei);
    git(["add", "--", ...dateien]);
    const st = git(["status", "--porcelain"]);
    const geaendert = st.ok ? st.out.split("\n").filter((x) => x.trim()).map((x) => x.slice(3).trim()) : null;
    const genau = !!geaendert && geaendert.length === dateien.length && geaendert.every((d) => dateien.includes(d));
    A.schritte.push(["genau die geprüften Dateien geändert", genau]);
    if (!genau) return A;
    const msg = String(bericht.commitNachricht || "KI-Korrektur").slice(0, 2000);
    const c = git(["-c", "user.name=vivalink-ki-korrektur", "-c", "user.email=ki-korrektur@users.noreply.github.com", "commit", "-q", "-m", msg]);
    A.schritte.push(["Commit", c.ok]);
    if (!c.ok) return A;
    const p = git(["push", "origin", "refs/heads/" + z + ":refs/heads/" + z]);
    A.schritte.push(["Zweig übertragen", p.ok]);
    if (!p.ok) return A;
    A.zweig = z;
    A.vergleich = "https://github.com/" + env.GITHUB_REPOSITORY + "/compare/main..." + z;
    const titel = "KI-Korrektur (Entwurf): " + schwaerzen(String(bericht.ursache || bericht.stoerung.fehlerkennung)).text.slice(0, 70);
    const pr = await api("POST", "/pulls", { title: titel, head: z, base: "main", draft: true, maintainer_can_modify: true, body: bericht.prText + "\n\n---\nAblauf: " + env.GITHUB_SERVER_URL + "/" + env.GITHUB_REPOSITORY + "/actions/runs/" + env.GITHUB_RUN_ID });
    // Ohne die Repository-Einstellung „Allow GitHub Actions to create … pull requests“ → 403; dann bleibt der Vergleichslink
    A.schritte.push(["Entwurfs-Pull-Request", pr.ok, pr.ok ? "" : "HTTP " + pr.status + (pr.status === 403 ? " – Einstellung „Actions dürfen Pull Requests anlegen“ ist aus; Vergleichslink nutzen" : "")]);
    if (pr.ok) A.pr = { nummer: pr.j.number, url: pr.j.html_url };
    const t = await api("POST", "/actions/workflows/tests.yml/dispatches", { ref: z });
    A.schritte.push(["Tests auf dem Zweig gestartet", t.ok, t.ok ? "" : "HTTP " + t.status]);
    A.tests = t.ok ? "gestartet" : null;
  }
  // Meldung an den Agenten (Zählung, Anzeige in der App); nur Ergebnis und Verweise, keine Ausschnitte
  if (env.AGENT_URL && /^https:\/\/vivalink-agent\.[a-z0-9-]+\.workers\.dev$/.test(env.AGENT_URL)) {
    const tok = await oidc();
    if (tok) {
      try {
        const r = await fetchFn(env.AGENT_URL + "/v1/agent/technik/ergebnis", {
          method: "POST",
          headers: { authorization: "Bearer " + tok, "content-type": "application/json" },
          body: JSON.stringify({
            id: auftrag,
            stoerung: bericht.stoerung ? bericht.stoerung.id : null,
            ergebnis: bericht.ergebnis,
            kiAufrufe: bericht.kiAufrufe || 0,
            neurons: bericht.neurons || 0,
            dauerSek: bericht.dauerSek || 0,
            pr: A.pr ? A.pr.url : null,
            vergleich: A.vergleich,
            lauf: env.GITHUB_SERVER_URL + "/" + env.GITHUB_REPOSITORY + "/actions/runs/" + env.GITHUB_RUN_ID,
          }),
        });
        A.gemeldet = r.ok;
      } catch {
        A.gemeldet = false;
      }
    }
    A.schritte.push(["an den Agenten gemeldet", A.gemeldet]);
  }
  return A;
}

export function zusammenfassung(bericht, A) {
  const z = ["## KI-Korrektur – Ergebnis: `" + bericht.ergebnis + "`", ""];
  if (bericht.stoerung) z.push("Störung: `" + bericht.stoerung.fehlerkennung + "` (" + bericht.stoerung.id + ")");
  z.push("KI-Aufrufe: " + (bericht.kiAufrufe || 0) + " · Neurons: " + (bericht.neurons || 0) + " · Dauer: " + (bericht.dauerSek || 0) + " s");
  for (const v of bericht.versuche || []) z.push("- Versuch " + v.nr + ": " + (v.ok ? "bestanden" : "gescheitert – " + schwaerzen(String(v.grund || "")).text));
  if (A) for (const [n, ok, h] of A.schritte) z.push("- " + (ok ? "✓ " : "✗ ") + n + (h ? " – " + h : ""));
  if (A && A.pr) z.push("", "Entwurfs-Pull-Request: " + A.pr.url + " (nur Entwurf; Zusammenführen ausschließlich durch den Gründer)");
  else if (A && A.vergleich) z.push("", "Vergleich: " + A.vergleich);
  return z.join("\n");
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  const schritt = process.argv[2];
  const out = (k, v) => env.GITHUB_OUTPUT && appendFileSync(env.GITHUB_OUTPUT, k + "=" + v + "\n");
  const env = process.env;
  if (schritt === "tageslimit") {
    const r = await tageslimit();
    console.log(JSON.stringify(r));
    process.exit(r.ok ? 0 : 1);
  } else if (schritt === "stoerung") {
    const r = await stoerungHolen();
    if (!r.ok) {
      console.error("Störung nicht bestimmbar: " + r.grund);
      process.exit(1);
    }
    if (r.keine) {
      console.log("Keine offene technische Störung – nichts zu tun.");
      out("weiter", "0");
      process.exit(0);
    }
    writeFileSync("ki-stoerung.json", JSON.stringify(r.stoerung));
    out("weiter", "1");
    out("auftrag", String(r.auftrag || "").replace(/[^\w-]/g, "").slice(0, 60));
    console.log("Störung: " + JSON.stringify({ id: r.stoerung.id, fehlerkennung: r.stoerung.fehlerkennung, quelle: r.quelle }));
  } else if (schritt === "zustand") {
    // Zustand des Vorschlagsauftrags als Ausgabe: base64, höchstens 300 kB; dazu Steuerwerte für die nächsten Aufträge
    const Z = JSON.parse(readFileSync(process.argv[3], "utf8"));
    if (Z.analyse) delete Z.analyse.abhaengigkeiten; // bleibt im Protokoll dieses Auftrags
    const t = Buffer.from(JSON.stringify(Z)).toString("base64");
    if (t.length > 300000) {
      console.error("Zustand zu groß");
      process.exit(1);
    }
    out("zustand", t);
    out("testen", Z.offen && !Z.ende ? "1" : "0");
    out("ende", Z.ende ? "1" : "0");
  } else if (schritt === "eingabe") {
    // base64-Eingabe (Umgebungsvariable) → Datei; leere Eingabe → keine Datei
    const v = env[process.argv[3]] || "";
    if (v) writeFileSync(process.argv[4], Buffer.from(v, "base64").toString("utf8"));
  } else if (schritt === "abgeben") {
    // Letzter Zustand: aus dem 2. Vorschlagsauftrag, sonst aus dem 1.; dazu das Testergebnis des zugehörigen Testauftrags
    const b64 = (k) => (env[k] ? Buffer.from(env[k], "base64").toString("utf8") : "");
    const json = (t) => {
      try {
        return t ? JSON.parse(t) : null;
      } catch {
        return null;
      }
    };
    const z2 = json(b64("KK_Z2")),
      z1 = json(b64("KK_Z1"));
    const Z = z2 || z1;
    if (!Z) {
      console.error("kein Zustand aus dem Vorschlagsauftrag");
      process.exit(1);
    }
    const bericht = abschluss(Z, json(b64(z2 ? "KK_T2" : "KK_T1")));
    delete bericht.analyse;
    const A = await abgeben({ bericht, auftrag: env.KK_AUFTRAG || null });
    const s = zusammenfassung(bericht, A);
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, s + "\n");
    console.log(s);
  } else {
    console.log("Aufruf: node scripts/ki-korrektur-ablauf.mjs tageslimit|stoerung|zustand <datei>|eingabe <VAR> <datei>|abgeben");
    process.exit(2);
  }
}
