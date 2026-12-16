#!/usr/bin/env node
/* Steuerung des geschützten Korrekturablaufs (ab 2.48) – aufgerufen NUR aus .github/workflows/ki-korrektur.yml.

   Schritte (alle mit geringsten Rechten, alle begrenzt):
   1. tageslimit  – zählt die Läufe dieses Ablaufs heute (GitHub-API, nur lesen); mehr als GRENZEN.laeufeJeTag → Ende.
   2. stoerung    – Eingabe (manueller Start) oder nächste technische Störung vom Agenten (GitHub-OIDC, kein Schlüssel).
   3. (Kreislauf: scripts/ki-reparatur.mjs)
   4. abgeben     – Zweig ki/korrektur-<id> übertragen (NIE main), Entwurfs-Pull-Request anlegen, Tests auf dem Zweig
                    starten (workflow_dispatch – Pull Requests des Ablaufs lösen sonst keine Prüfungen aus), Ergebnis an
                    den Agenten melden. Kein Zusammenführen, keine Genehmigung, keine Veröffentlichung.
   Zugang: GITHUB_TOKEN des Ablaufs (contents/pull-requests/actions: write, nur dieses Repository, endet mit dem Lauf),
   GitHub-OIDC für KI-Worker und Agent. Es gibt keine gespeicherten Zugangsdaten. */
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { GRENZEN, githubOidc } from "./ki-reparatur.mjs";
import { schwaerzen } from "./ki-analyse.mjs";
import { sh } from "./ki-korrektur.mjs";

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

/* 4. Abgeben: Zweig, Entwurfs-PR, Tests, Meldung */
function patchDatei(text) {
  const f = join(mkdtempSync(join(tmpdir(), "ki-patch-")), "korrektur.patch");
  writeFileSync(f, text);
  return f;
}
export async function abgeben({ bericht, env = process.env, fetchFn = fetch, git = (a) => sh("git", a), oidc = githubOidc(AGENT_AUD, { env, fetchFn }), auftrag = null } = {}) {
  const A = { zweig: null, pr: null, vergleich: null, tests: null, gemeldet: false, schritte: [] };
  const api = gh(env, fetchFn);
  if (bericht.ergebnis === "korrektur_bereit") {
    const z = String(bericht.zweig || "");
    // harte Sperre: nur ki/korrektur-*, nie main oder andere Zweige
    if (!ZWEIG_RE.test(z) || z === "main") {
      A.schritte.push(["Zweigname", false]);
      return A;
    }
    // Der Patch stammt aus dem Auftrag ohne Schreibrecht; hier wird er nur angewendet, nie ausgeführt.
    if (typeof bericht.patch !== "string" || !bericht.patch.startsWith("From ")) {
      A.schritte.push(["Patch vorhanden", false]);
      return A;
    }
    const pf = patchDatei(bericht.patch);
    const b = git(["checkout", "-q", "-b", z]);
    const am = b.ok && git(["-c", "user.name=vivalink-ki-korrektur", "-c", "user.email=ki-korrektur@users.noreply.github.com", "am", "-q", "--keep-cr", pf]);
    A.schritte.push(["Patch auf neuem Zweig angewendet", !!(am && am.ok)]);
    if (!am || !am.ok) return A;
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
  } else if (schritt === "uebergabe") {
    // Ausgabe des lesenden Auftrags: Bericht (mit Patch) als base64 für den schreibenden Auftrag; höchstens 600 kB
    let b = null;
    try {
      b = JSON.parse(readFileSync("ki-korrektur-bericht.json", "utf8"));
    } catch {
      b = null;
    }
    if (b) {
      delete b.analyse; // Ausschnittsangaben bleiben im Protokoll des lesenden Auftrags
      const t = Buffer.from(JSON.stringify(b)).toString("base64");
      if (t.length < 600000) out("bericht", t);
      else out("bericht", Buffer.from(JSON.stringify({ ergebnis: "abgebrochen", fehler: ["Bericht zu groß"], stoerung: b.stoerung, versuche: [] })).toString("base64"));
    }
  } else if (schritt === "abgeben") {
    const bericht = env.KK_BERICHT ? JSON.parse(Buffer.from(env.KK_BERICHT, "base64").toString("utf8")) : JSON.parse(readFileSync("ki-korrektur-bericht.json", "utf8"));
    const A = await abgeben({ bericht, auftrag: env.KK_AUFTRAG || null });
    const s = zusammenfassung(bericht, A);
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, s + "\n");
    console.log(s);
  } else {
    console.log("Aufruf: node scripts/ki-korrektur-ablauf.mjs tageslimit|stoerung|uebergabe|abgeben");
    process.exit(2);
  }
}
