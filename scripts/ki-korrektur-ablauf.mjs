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
import { readFileSync, writeFileSync, appendFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { GRENZEN, githubOidc, abschluss } from "./ki-reparatur.mjs";
import { schwaerzen } from "./ki-analyse.mjs";
import { diagnoseText } from "./ki-antwort.mjs";
import { sh, vorschlagEinspielen, vorschlagLesen, KORREKTUR } from "./ki-korrektur.mjs";
import { auftragPruefen, auftragStoerung, auftragAbnahme } from "./ki-auftrag.mjs";

export const ZWEIG_RE = /^ki\/korrektur-[a-z0-9-]{3,40}$/;
export const AGENT_AUD = "vivalink-agent";
const API = "https://api.github.com";

/* Übungsmodus (erster eigener Korrekturversuch, Freigabe 16.12.2026): Ein fester, künstlicher Fehler aus
   scripts/ki-uebung/<name>.patch wird NUR in die Arbeitskopie dieses Laufs eingespielt (nie in main). Die KI sieht nur
   die Störungsmeldung (Symptom) und die Codeausschnitte – scripts/ liegt außerhalb ihres Kontexts, die Patch-Datei
   (und damit die Lösung) bekommt sie nie. Der Entwurfs-PR enthält Übungsfehler + KI-Korrektur als zwei Commits und
   ist als Übung gekennzeichnet; er wird nicht zusammengeführt und nicht als echte Korrektur gezählt. */
export const UEBUNG_RE = /^(fehler|verbesserung)-[0-9]{1,2}$/;
/* ab 2.55: Verbesserungsübung (verbesserung-N): KEIN künstlicher Fehler, sondern eine kleine funktionale Verbesserung am
   unveränderten Stand von main. scripts/ki-uebung/verbesserung-N.json enthält Anforderung, Nutzen, die vorab festgelegten
   Abnahmekriterien (Text, für die KI sichtbar) und den Verweis auf den verborgenen Abnahmetest
   scripts/ki-uebung/verbesserung-N.abnahme.spec.mjs (für die KI unsichtbar und gesperrt; die KI kann ihn weder lesen noch
   abschwächen). Eine Patch-Datei darf es dafür nicht geben. */
const UEBUNG_DIR = join(dirname(fileURLToPath(import.meta.url)), "ki-uebung");
export function uebungLaden(name, { dir = UEBUNG_DIR } = {}) {
  const n = String(name || "");
  if (!n || n === "keine") return { ok: true, keine: true };
  if (!UEBUNG_RE.test(n)) return { ok: false, grund: "Übungsname ungültig" };
  if (n.startsWith("verbesserung-")) return verbesserungLaden(n, dir);
  const pf = join(dir, n + ".patch"),
    jf = join(dir, n + ".json");
  if (!existsSync(pf) || !existsSync(jf)) return { ok: false, grund: "Übung nicht vorhanden" };
  const patch = readFileSync(pf, "utf8");
  let st;
  try {
    st = JSON.parse(readFileSync(jf, "utf8"));
  } catch {
    return { ok: false, grund: "Übungsbeschreibung unlesbar" };
  }
  const D = vorschlagLesen(patch);
  // Der Übungsfehler selbst muss eine kleine Änderung an einer KI-änderbaren Programmdatei sein (keine Abläufe, Tests, Skripte)
  const d = D[0];
  // ab 2.60: auch Programmcode des Hintergrund-Agenten (server/…, außerhalb der gesperrten Dateien) – Übungen zum Agenten
  const ok = !D.kopf.length && D.length === 1 && d.art === "aendern" && (/^js\/[\w.-]+\.js$/.test(d.datei) || /^server\/[\w.-]+\.mjs$/.test(d.datei)) && !KORREKTUR.gesperrt.some((r) => r.test(d.datei)) && d.plus <= 5 && d.minus <= 5;
  if (!ok) return { ok: false, grund: "Übungsfehler außerhalb der Grenzen" };
  return { ok: true, name: n, patch, datei: d.datei, stoerung: { titel: st.titel, fehlerkennung: st.fehlerkennung, komponente: st.komponente, beschreibung: st.beschreibung, erwartet: st.erwartet, tatsaechlich: st.tatsaechlich } };
}
function verbesserungLaden(n, dir) {
  const jf = join(dir, n + ".json"),
    af = join(dir, n + ".abnahme.spec.mjs");
  if (existsSync(join(dir, n + ".patch"))) return { ok: false, grund: "Verbesserungsübung darf keinen Patch enthalten" };
  if (!existsSync(jf) || !existsSync(af)) return { ok: false, grund: "Übung nicht vorhanden" };
  let st;
  try {
    st = JSON.parse(readFileSync(jf, "utf8"));
  } catch {
    return { ok: false, grund: "Übungsbeschreibung unlesbar" };
  }
  const L = Array.isArray(st.abnahme) ? st.abnahme : [];
  const kriterien = Array.isArray(st.abnahmekriterien) ? st.abnahmekriterien.filter((x) => typeof x === "string" && x.trim()) : [];
  const ok = st.art === "verbesserung" && typeof st.anforderung === "string" && st.anforderung.length >= 20 && kriterien.length >= 1 && L.length >= 1 && L.every((x) => x && x.quelle === "scripts/ki-uebung/" + n + ".abnahme.spec.mjs" && typeof x.titel === "string");
  if (!ok) return { ok: false, grund: "Verbesserungsübung unvollständig (Anforderung, Abnahmekriterien, verborgener Abnahmetest)" };
  return {
    ok: true,
    name: n,
    art: "verbesserung",
    patch: null,
    datei: null,
    stoerung: { art: "verbesserung", titel: st.titel, fehlerkennung: st.kennung, komponente: st.komponente, beschreibung: st.anforderung, nutzen: st.nutzen || "", erwartet: kriterien.map((k, i) => i + 1 + ") " + k).join(" "), tatsaechlich: st.bisher || "" },
  };
}
/* Übungsfehler in die Arbeitskopie einspielen (nur git apply, genau die eine Datei). Verbesserungsübung: nichts einzuspielen,
   die Arbeitskopie muss unverändert sein. */
export function uebungEinspielen(cwd, U, git = (a) => sh("git", a, { cwd })) {
  if (!U || U.keine) return { ok: true, keine: true };
  if (U.art === "verbesserung") {
    const st = git(["status", "--porcelain"]);
    return st.ok && !st.out.trim() ? { ok: true, nichts: true } : { ok: false, grund: "Arbeitskopie nicht unverändert" };
  }
  const f = join(cwd, ".ki-uebung.patch");
  writeFileSync(f, U.patch);
  const c = git(["apply", "--check", f]);
  const a = c.ok ? git(["apply", f]) : c;
  rmSync(f, { force: true });
  if (!a.ok) return { ok: false, grund: "Übungsfehler lässt sich nicht einspielen" };
  const st = git(["status", "--porcelain"]);
  const geaendert = st.ok ? st.out.split("\n").filter((x) => x.trim()).map((x) => x.slice(3).trim()) : [];
  return geaendert.length === 1 && geaendert[0] === U.datei ? { ok: true } : { ok: false, grund: "unerwartete Änderungen nach dem Einspielen" };
}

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

/* 1. Läufe heute (UTC) – der laufende zählt mit.
   ab 2.51: Nur Läufe, die wirklich eine KI-Korrektur versuchen, zählen auf die Grenze von 3 Korrekturläufen. Ursache der
   Sperre vom 17.12.2026 („Tagesgrenze erreicht (4/3)“ ohne einen einzigen echten dritten Versuch): gezählt wurde jeder
   Lauf außer Pull-Request-Läufen – auch der täglich ÜBERSPRUNGENE Zeitplanlauf (KI_KORREKTUR_AUTO aus) und manuelle
   Sicherheitsprüfungen bzw. Proben, die weder die KI aufrufen noch etwas schreiben.
   Der Laufname (run-name im Ablauf) trägt die Art: „KI-Korrektur · <modus|ereignis> · …“. Unbekannte Namen (ältere Läufe)
   zählen weiter als Korrekturlauf – im Zweifel strenger. Die Formatprobe hat eine eigene Grenze (sie ruft die KI auf);
   die echten KI-Grenzen (6 Aufrufe, 2.400 Neurons je Tag) prüft unverändert der KI-Worker. */
export const LAUF_ARTEN = Object.freeze(["korrektur", "formatprobe", "zweitvergleich", "probe", "sicherheitspruefung", "uebersprungen", "pull_request", "unbekannt"]);
export function laufArt(r) {
  if (!r || typeof r !== "object") return "unbekannt";
  if (r.event === "pull_request") return "pull_request";
  if (r.conclusion === "skipped") return "uebersprungen";
  const m = /^KI-Korrektur · ([a-z_]+)\b/.exec(String(r.display_title || ""));
  if (!m) return "unbekannt";
  if (m[1] === "schedule") return "korrektur";
  return ["korrektur", "formatprobe", "zweitvergleich", "probe", "sicherheitspruefung"].includes(m[1]) ? m[1] : "unbekannt";
}
export function laufStatistik(runs, tag) {
  const S = Object.fromEntries(LAUF_ARTEN.map((a) => [a, 0]));
  for (const r of runs || []) if (String(r.run_started_at || r.created_at || "").startsWith(tag)) S[laufArt(r)]++;
  return S;
}
export const FORMATPROBE_JE_TAG = 2;
export const ZWEITVERGLEICH_JE_TAG = 1; // ab 2.56: isolierter Vergleich der Zweitbewertung (eigene Grenze, ruft die KI auf)
export async function tageslimit({ env = process.env, fetchFn = fetch, jetzt = Date.now(), grenze = GRENZEN.laeufeJeTag, art = "korrektur" } = {}) {
  const tag = new Date(jetzt).toISOString().slice(0, 10);
  const r = await gh(env, fetchFn)("GET", "/actions/workflows/ki-korrektur.yml/runs?per_page=100&created=%3E%3D" + tag);
  if (!r.ok) return { ok: false, grund: "Läufe nicht lesbar (" + r.status + ")" };
  const statistik = laufStatistik(r.j.workflow_runs || [], tag);
  const n = art === "formatprobe" ? statistik.formatprobe : art === "zweitvergleich" ? statistik.zweitvergleich : statistik.korrektur + statistik.unbekannt;
  const g = art === "formatprobe" ? FORMATPROBE_JE_TAG : art === "zweitvergleich" ? ZWEITVERGLEICH_JE_TAG : grenze;
  return n > g ? { ok: false, grund: "Tagesgrenze erreicht (" + n + "/" + g + ")", n, statistik } : { ok: true, n, statistik };
}

/* 2. Störung bestimmen */
export async function stoerungHolen({ env = process.env, fetchFn = fetch, oidc = githubOidc(AGENT_AUD, { env, fetchFn }) } = {}) {
  if (env.KK_UEBUNG && env.KK_UEBUNG !== "keine") {
    if (env.KK_QUELLE === "agent" || env.KK_QUELLE === "auftrag") return { ok: false, grund: "Übung nur mit quelle=eingabe" };
    const U = uebungLaden(env.KK_UEBUNG);
    if (!U.ok) return { ok: false, grund: U.grund };
    return { ok: true, quelle: "uebung", uebung: U.name, stoerung: { id: "uebung-" + U.name + "-" + String(env.GITHUB_RUN_ID || "0").slice(-8), ...U.stoerung } };
  }
  // ab 2.56: Entwicklungsauftrag aus der App (Text unverändert in die Eingabe „auftrag“ kopiert) – gestartet nur von Hand
  if (env.KK_QUELLE === "auftrag") {
    const P = auftragPruefen(env.KK_AUFTRAG || "");
    if (!P.ok) return { ok: false, grund: P.grund };
    return { ok: true, quelle: "auftrag", auftragDaten: P.auftrag, abnahme: auftragAbnahme(P.auftrag), stoerung: auftragStoerung(P.auftrag, env.GITHUB_RUN_ID || "0") };
  }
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
export async function abgeben({ bericht, env = process.env, fetchFn = fetch, git = (a) => sh("git", a), cwd = process.cwd(), oidc = githubOidc(AGENT_AUD, { env, fetchFn }), auftrag = null, uebung = null } = {}) {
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
    const wer = ["-c", "user.name=vivalink-ki-korrektur", "-c", "user.email=ki-korrektur@users.noreply.github.com"];
    if (uebung && !uebung.keine && uebung.art !== "verbesserung") {
      // Übung: zuerst der künstliche Fehler als eigener Commit (vertrauenswürdig, aus main), dann die KI-Korrektur
      const u = uebungEinspielen(cwd, uebung, git);
      const uc = u.ok ? git([...wer, "commit", "-q", "-a", "-m", "ÜBUNG " + uebung.name + ": künstlicher Fehler (nicht zusammenführen)"]) : { ok: false };
      A.schritte.push(["Übungsfehler als eigener Commit", !!uc.ok, u.ok ? "" : u.grund]);
      if (!uc.ok) return A;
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
    const c = git([...wer, "commit", "-q", "-m", msg]);
    A.schritte.push(["Commit", c.ok]);
    if (!c.ok) return A;
    const p = git(["push", "origin", "refs/heads/" + z + ":refs/heads/" + z]);
    A.schritte.push(["Zweig übertragen", p.ok]);
    if (!p.ok) return A;
    A.zweig = z;
    A.vergleich = "https://github.com/" + env.GITHUB_REPOSITORY + "/compare/main..." + z;
    const ueb = uebung && !uebung.keine;
    const verb = ueb && uebung.art === "verbesserung";
    const auf = !ueb && bericht.stoerung && /^auftrag-/.test(String(bericht.stoerung.id || ""));
    const titel = (ueb ? "ÜBUNG – NICHT ZUSAMMENFÜHREN – " : "") + (verb || (auf && bericht.stoerung.art === "verbesserung") ? "KI-Verbesserung (Entwurf): " : auf ? "KI-Entwicklungsauftrag (Entwurf): " : "KI-Korrektur (Entwurf): ") + schwaerzen(String(bericht.ursache || bericht.stoerung.fehlerkennung)).text.slice(0, 70);
    const ohneAbnahme = auf && !(bericht.abnahme || []).length;
    const vorspann = auf
      ? "> **Entwicklungsauftrag aus der App (" + String(bericht.stoerung.kennung || bericht.stoerung.fehlerkennung).slice(0, 60) + "):** Anforderung und Abnahmekriterien standen vor der Entwicklung fest; die Änderung stammt vom eigenen KI-Worker. " + (ohneAbnahme ? "**Ohne unabhängige Abnahmefälle – geprüft nur mit dem eigenen Regressionstest der KI und allen bestehenden Tests; kein vollständiger Nachweis.** " : "Die unabhängigen Abnahmefälle waren für die KI unsichtbar und unveränderbar. ") + "Zusammenführen nur durch den Gründer.\n\n"
      : verb
      ? "> **Übung (" + uebung.name + ", funktionale Verbesserung):** Einziger Commit ist die Änderung des eigenen KI-Workers am unveränderten Stand von main – ohne Vorgabe der Lösung. Anforderung und unabhängiger Abnahmetest standen vor der Entwicklung fest; der Abnahmetest war für die KI unsichtbar und unveränderbar. Dieser Pull Request dient nur der Auswertung und wird **nicht zusammengeführt**.\n\n"
      : ueb
        ? "> **Übung (" + uebung.name + "):** Der erste Commit spielt einen künstlichen Fehler ein, der zweite ist die Korrektur des eigenen KI-Workers – ohne Vorgabe der Lösung. Dieser Pull Request dient nur der Auswertung und wird **nicht zusammengeführt**.\n\n"
        : "";
    const pr = await api("POST", "/pulls", { title: titel, head: z, base: "main", draft: true, maintainer_can_modify: true, body: vorspann + bericht.prText + "\n\n---\nAblauf: " + env.GITHUB_SERVER_URL + "/" + env.GITHUB_REPOSITORY + "/actions/runs/" + env.GITHUB_RUN_ID });
    // Ohne die Repository-Einstellung „Allow GitHub Actions to create … pull requests“ → 403; dann bleibt der Vergleichslink
    A.schritte.push(["Entwurfs-Pull-Request", pr.ok, pr.ok ? "" : "HTTP " + pr.status + (pr.status === 403 ? " – Einstellung „Actions dürfen Pull Requests anlegen“ ist aus; Vergleichslink nutzen" : "")]);
    if (pr.ok) A.pr = { nummer: pr.j.number, url: pr.j.html_url };
    const t = await api("POST", "/actions/workflows/tests.yml/dispatches", { ref: z });
    A.schritte.push(["Tests auf dem Zweig gestartet", t.ok, t.ok ? "" : "HTTP " + t.status]);
    A.tests = t.ok ? "gestartet" : null;
  }
  // Meldung an den Agenten (Zählung, Anzeige in der App); nur Ergebnis und Verweise, keine Ausschnitte.
  // Übungen werden nicht gemeldet: Sie zählen nicht als echte Korrektur (Messung trennt echt/Routine/Simulation).
  if (uebung && !uebung.keine) A.schritte.push(["an den Agenten gemeldet", true, "Übung – bewusst nicht gemeldet (keine echte Korrektur)"]);
  else if (env.AGENT_URL && /^https:\/\/vivalink-agent\.[a-z0-9-]+\.workers\.dev$/.test(env.AGENT_URL)) {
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
            // ab 2.56: Kennung des Entwicklungsauftrags (Verbesserungspotenzial der App) – nur bei quelle=auftrag
            kennung: bericht.stoerung && /^auftrag-/.test(String(bericht.stoerung.id || "")) ? String(bericht.stoerung.kennung || bericht.stoerung.fehlerkennung || "").slice(0, 80) : null,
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
  const modelle = [...new Set((bericht.diagnose || []).map((d) => d.modell).filter(Boolean))];
  if (modelle.length) z.push("Modell: " + modelle.map((m) => "`" + m + "`").join(", "));
  for (const v of bericht.versuche || []) z.push("- Versuch " + v.nr + ": " + (v.ok ? "bestanden" : "gescheitert" + (v.klasse ? " [" + v.klasse + "]" : "") + " – " + schwaerzen(String(v.grund || "")).text));
  // ab 2.49: Diagnose je KI-Antwort (nur technische Metadaten; Auszüge stehen – nur bei Übungen – im Vorschlagsauftrag)
  if ((bericht.diagnose || []).length) z.push("", "**Diagnose der KI-Antworten**", "", ...bericht.diagnose.map((d) => diagnoseText({ ...d, auszug: null })), "");
  if (A) for (const [n, ok, h] of A.schritte) z.push("- " + (ok ? "✓ " : "✗ ") + n + (h ? " – " + h : ""));
  if (A && A.pr) z.push("", "Entwurfs-Pull-Request: " + A.pr.url + " (nur Entwurf; Zusammenführen ausschließlich durch den Gründer)");
  else if (A && A.vergleich) z.push("", "Vergleich: " + A.vergleich);
  return z.join("\n");
}

/* ab 2.64: festgeschriebener Stand einer Blindtestrunde (scripts/ki-festschreibung.mjs). Läuft in jedem Auftrag ZUERST,
   mit dem Programm des aktuellen main. Ergebnis { ok, stand, fest, grund }; stand ist die Commit-Kennung, auf der dieser
   Auftrag arbeiten muss (ohne Festschreibung: head). erwartet = Stand aus dem ersten Vorschlagsauftrag (muss gleich sein). */
export async function standBestimmen({ env = process.env, fetchFn = fetch, root = process.cwd(), heute = new Date().toISOString().slice(0, 10), testsPruefen = true } = {}) {
  const { festLaden, festPruefen, standPruefen, kiVersionPruefen, festNachweis, ABLAUF_DATEI } = await import("./ki-festschreibung.mjs");
  const head = env.GITHUB_SHA || "";
  const uebung = env.KK_UEBUNG || "keine";
  const L = festPruefen({ fest: festLaden(root), uebung, heute, ablaufText: existsSync(join(root, ABLAUF_DATEI)) ? readFileSync(join(root, ABLAUF_DATEI), "utf8") : "", modell: env.KI_MODELL || "", verfahren: env.KK_VERFAHREN || "bloecke" });
  let r;
  if (!L.fest) r = { ok: true, fest: false, stand: head };
  else if (!L.ok) r = { ok: false, fest: true, grund: L.grund };
  else {
    const fest = festLaden(root);
    const S = await standPruefen({ fest, head, api: gh(env, fetchFn), testsPruefen, heute });
    const V = S.ok && env.KI_STATUS_URL ? await kiVersionPruefen({ fest, url: env.KI_STATUS_URL, fetchFn }) : { ok: S.ok };
    r = !S.ok ? { ok: false, fest: true, grund: S.grund } : !V.ok ? { ok: false, fest: true, grund: V.grund } : { ok: true, fest: true, stand: fest.stand, runde: fest.runde, nachweis: festNachweis(fest, { uebung, head }) };
  }
  if (r.ok && env.KK_STAND_ERWARTET && env.KK_STAND_ERWARTET !== r.stand) r = { ok: false, fest: r.fest, grund: "Stand weicht vom ersten Auftrag ab" };
  return r;
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  const schritt = process.argv[2];
  const out = (k, v) => env.GITHUB_OUTPUT && appendFileSync(env.GITHUB_OUTPUT, k + "=" + v + "\n");
  const env = process.env;
  if (schritt === "tageslimit") {
    const r = await tageslimit({ art: ["formatprobe", "zweitvergleich"].includes(process.argv[3]) ? process.argv[3] : "korrektur" });
    console.log(JSON.stringify(r));
    if (r.statistik && env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, "### Läufe heute (UTC) nach Art\n\n" + Object.entries(r.statistik).map(([k, v]) => "- " + k + ": " + v).join("\n") + "\n\nNur Korrekturläufe (und unbekannte) zählen auf die Grenze von " + GRENZEN.laeufeJeTag + "; Formatproben eigene Grenze " + FORMATPROBE_JE_TAG + ". KI-Aufrufe und Neurons begrenzt der KI-Worker.\n");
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
    // ab 2.56: Abnahmefälle eines Auftrags (nur Daten) – nie Teil der KI-Anfrage; leer = keine unabhängige Abnahme
    if (r.quelle === "auftrag") {
      writeFileSync("ki-abnahme.json", JSON.stringify(r.abnahme));
      console.log("Entwicklungsauftrag " + r.auftragDaten.kennung + " (" + r.auftragDaten.art + "): " + (r.abnahme.length ? r.auftragDaten.faelle.length + " Abnahmefälle (unabhängig, für die KI unsichtbar)" : "OHNE unabhängige Abnahmefälle – kein vollständiger Nachweis möglich"));
    }
    out("weiter", "1");
    out("auftrag", String(r.auftrag || "").replace(/[^\w-]/g, "").slice(0, 60));
    console.log("Störung: " + JSON.stringify({ id: r.stoerung.id, fehlerkennung: r.stoerung.fehlerkennung, quelle: r.quelle }));
  } else if (schritt === "stand") {
    // ab 2.64: festgeschriebener Stand (Blindtestrunde) – prüfen, dann Arbeitskopie umstellen; nie Rückfall auf main
    const r = await standBestimmen({ testsPruefen: process.argv[3] !== "ohne-testlaeufe" });
    if (!r.ok) {
      console.error("Festgeschriebener Stand ungültig – Lauf endet ohne KI-Aufruf: " + r.grund);
      if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, "\n### Runde ungültig\n" + r.grund + "\n");
      process.exit(1);
    }
    if (r.fest && r.stand !== env.GITHUB_SHA) {
      sh("git", ["-c", "credential.helper=", "fetch", "-q", "--depth", "1", "origin", r.stand]);
      sh("git", ["checkout", "-q", "FETCH_HEAD"]);
      console.log("Blindtestrunde " + r.runde + ": Arbeitskopie auf festgeschriebenen Stand " + r.stand.slice(0, 7) + " umgestellt (geprüft: Vorgänger von main, Tests erfolgreich, Ablauf unverändert).");
    } else console.log(r.fest ? "Blindtestrunde " + r.runde + ": festgeschriebener Stand = main." : "Keine Festschreibung für diese Übung – Stand von main.");
    // ab 2.65: Nachweis (Runde, Übung, Stand, Modell, Verfahren, KI-Worker) im Protokoll und in der Zusammenfassung jedes Auftrags
    if (r.nachweis) {
      console.log("Nachweis Festschreibung: " + JSON.stringify(r.nachweis));
      if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, "\n### Blindtestrunde " + r.nachweis.runde + "\n" + Object.entries(r.nachweis).map(([k, v]) => "- " + k + ": `" + v + "`").join("\n") + "\n");
    }
    out("stand", r.stand);
  } else if (schritt === "uebung") {
    // Übungsfehler in die Arbeitskopie dieses Auftrags einspielen (ohne Übung: nichts tun)
    const U = uebungLaden(env.KK_UEBUNG);
    if (!U.ok) {
      console.error("Übung: " + U.grund);
      process.exit(1);
    }
    if (U.keine) process.exit(0);
    const r = uebungEinspielen(process.cwd(), U);
    console.log(r.ok ? (r.nichts ? "Verbesserungsübung " + U.name + ": nichts einzuspielen (unveränderter Stand von main)" : "Übungsfehler " + U.name + " eingespielt (" + U.datei + ", nur in dieser Arbeitskopie)") : "Übung: " + r.grund);
    process.exit(r.ok ? 0 : 1);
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
  } else if (schritt === "zweitvergleich") {
    // ab 2.56: isolierter Vergleich der beratenden Zweitbewertung an bekannten Pull Requests (liest nur, schreibt nichts)
    const { zweitVergleich, zweitVergleichAuswerten, zweitVergleichText } = await import("./ki-zweitbewertung.mjs");
    const { kiCodeClient } = await import("./ki-reparatur.mjs");
    const F = JSON.parse(readFileSync(join(UEBUNG_DIR, "zweitvergleich.json"), "utf8")).faelle.filter((f) => Number.isInteger(f.pr) && ["passt", "bedenken"].includes(f.erwartet)).slice(0, 3);
    let status = null;
    try {
      const r = await fetch(env.KI_STATUS_URL, { headers: { origin: "https://vivalink-management.github.io" } });
      const j = await r.json();
      if (j && j.codeHeute) status = { aufrufe: Number(j.codeHeute.aufrufe), grenze: Number(j.codeHeute.grenzeAufrufe) };
    } catch {
      status = null; // unbekannt → es läuft nichts
    }
    const modell = /^@cf\/[\w.-]+\/[\w.-]+$/.test(env.KI_MODELL || "") ? env.KI_MODELL : "@cf/openai/gpt-oss-120b";
    const R = await zweitVergleich({ faelle: F, ki: kiCodeClient({ url: env.KI_URL, oidc: githubOidc("vivalink-ki"), modell }), api: gh(env, fetch), status });
    const A = zweitVergleichAuswerten(R);
    const s = zweitVergleichText(R, A) + "\n\nModell: `" + modell + "` · KI-Aufrufe: " + R.filter((f) => f.ergebnis).length + " · Neurons: " + R.reduce((a, f) => a + (f.neurons || 0), 0);
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, s + "\n");
    console.log(s);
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
    const U = uebungLaden(env.KK_UEBUNG);
    if (!U.ok) {
      console.error("Übung: " + U.grund);
      process.exit(1);
    }
    const A = await abgeben({ bericht, auftrag: env.KK_AUFTRAG || null, uebung: U });
    const s = zusammenfassung(bericht, A);
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, s + "\n");
    console.log(s);
  } else {
    console.log("Aufruf: node scripts/ki-korrektur-ablauf.mjs tageslimit|stoerung|uebung|zustand <datei>|eingabe <VAR> <datei>|abgeben");
    process.exit(2);
  }
}
