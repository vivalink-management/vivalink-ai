// Baustein B (ab 2.21): Selbstdiagnose der Live-Systeme – NUR LESEND, kostenlos (GitHub Actions im öffentlichen
// Repository, .github/workflows/selbstdiagnose.yml). Prüft:
//   1. Ist die veröffentlichte App identisch mit main (Prüfsummen aller Offline-Dateien) und sind die Versionen einheitlich?
//   2. Antworten Synchronisierung und Hintergrund-Agent (öffentliche Statusabfragen, keine Unternehmensdaten)?
//      Arbeitet der Agent, entspricht seine Version dem Programmstand, meldet sein Gesundheitscheck Störungen?
//   3. Ist der letzte Testlauf auf main erfolgreich und aktuell (ab 2.65: fehlend/veraltet = Störung)?
// Jeder Befund bekommt die Ursachenanalyse aus js/ursachen.js (Ursachen, Prüfung, Vorschlag, Risiko, Rückweg).
// Es wird nichts geändert, nichts bereitgestellt und nichts zusammengeführt; Korrekturen bereitet Claude auf eigenen
// Zweigen vor, riskante Änderungen und Bereitstellungen nur nach Freigabe des Gründers.
// Aufruf: node scripts/selbstdiagnose.mjs [--json datei] [--md datei] [--nie-fehlschlagen]
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT));
const sha = (b) => createHash("sha256").update(b).digest("hex");

export function katalog() {
  const ctx = { module: { exports: {} } };
  vm.runInNewContext(read("js/ursachen.js").toString("utf8"), ctx);
  return ctx.module.exports;
}
/* Dateien, die die App offline vorhält (Liste aus sw.js) */
/* ab 2.59: gemeinsame Einordnung der Prüfläufe (js/ci.js) – dieselbe Logik wie in der App */
export function ciModul() {
  const ctx = { module: { exports: {} } };
  vm.runInNewContext(read("js/ci.js").toString("utf8"), ctx);
  return ctx.module.exports;
}
const { ciAuftrag, ciVorpruefung } = ciModul();
export async function ciLageLaden({ fetchFn = fetch, repo = process.env.GITHUB_REPOSITORY, tok = process.env.GITHUB_TOKEN } = {}) {
  if (!repo) return null;
  const m = ciModul();
  const f = (u, o) => fetchFn(u, { ...o, headers: { ...o.headers, ...(tok ? { authorization: "Bearer " + tok } : {}) } });
  return m.ciLage(await m.ciAbrufen("https://api.github.com/repos/" + repo, f));
}
export function appFiles() {
  const sw = read("sw.js").toString("utf8");
  const list = [...sw.slice(sw.indexOf("const F = ["), sw.indexOf("];", sw.indexOf("const F = ["))).matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((f) => f !== "./");
  return ["sw.js", ...list];
}
export function liveTargets() {
  const cfg = read("js/config.js").toString("utf8");
  return {
    pages: process.env.PAGES_URL || "https://vivalink-management.github.io/vivalink-ai/",
    sync: process.env.SYNC_URL || (cfg.match(/https:\/\/vivalink-sync[a-z0-9.-]*/) || [])[0] || "",
    agent: process.env.AGENT_URL || (cfg.match(/https:\/\/vivalink-agent[a-z0-9.-]*/) || [])[0] || "",
  };
}

/* Hauptprüfung. deps: { fetch, now, targets, files, local(file) → Buffer, agentVersion, ci: async () => {conclusion, at, url, failed[]} | null, mainAgeMin } */
export async function diagnose(deps = {}) {
  const f = deps.fetch || fetch;
  const now = deps.now || Date.now();
  const T = deps.targets || liveTargets();
  const { ursacheFuer } = deps.katalog || katalog();
  const B = [];
  let liveVersion = null;
  const add = (key, sev, titel, detail, extra = {}) => {
    const u = ursacheFuer(key);
    B.push({ key, sev, titel, detail, analyse: { katalog: u.id, moeglich: u.ursachen, pruefung: u.pruefung, vorschlag: u.vorschlag, risiko: u.risiko, freigabe: u.risiko !== "niedrig", rueckweg: u.rueckweg }, ...extra });
  };
  const get = async (url, ms = 15000) => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await f(url, { signal: ac.signal, headers: { "cache-control": "no-cache", "user-agent": "vivalink-selbstdiagnose" } });
      const buf = Buffer.from(await r.arrayBuffer());
      return { ok: r.ok, status: r.status, buf, text: buf.toString("utf8") };
    } catch (e) {
      return { ok: false, status: 0, error: (e && e.message) || "Netzfehler", buf: Buffer.alloc(0), text: "" };
    } finally {
      clearTimeout(t);
    }
  };
  const local = deps.local || ((p) => read(p));
  // 1. veröffentlichte App
  const files = deps.files || appFiles();
  const live = {};
  for (const p of files) live[p] = await get(T.pages + p + "?selbstdiagnose=" + now);
  const idx = await get(T.pages + "index.html?selbstdiagnose=" + now);
  if (!idx.ok) add("live:pages_down", 3, "Veröffentlichte App nicht erreichbar", "index.html: HTTP " + (idx.status || idx.error));
  else {
    const diff = files.filter((p) => !live[p].ok || sha(live[p].buf) !== sha(local(p)));
    const frisch = deps.mainAgeMin != null && deps.mainAgeMin < 20;
    if (diff.length) add("live:pages_drift", frisch ? 1 : 2, frisch ? "Bereitstellung läuft noch (main vor " + deps.mainAgeMin + " Minuten geändert)" : "Veröffentlichte App weicht von main ab", diff.length + " von " + files.length + " Dateien abweichend: " + diff.slice(0, 8).join(", "));
    const core = live["js/core.js"],
      sw = live["sw.js"];
    const v = core && (core.text.match(/APP_VERSION = "([\d.]+)"/) || [])[1];
    const vs = sw && (sw.text.match(/VERSION = "([\d.]+)"/) || [])[1];
    if (v && (v !== vs || !idx.text.includes("?v=" + v))) add("live:version_mismatch", 2, "Versionsnummern der veröffentlichten App uneinheitlich", "core " + v + " · sw " + vs);
    liveVersion = v || null;
  }
  // 2. Gegenstellen (nur öffentliche Statusabfragen)
  if (T.sync) {
    const s = await get(T.sync + "/v1/health");
    if (!s.ok || !/"ok":true/.test(s.text)) add("live:sync_down", 3, "Synchronisierungs-Server antwortet nicht", "HTTP " + (s.status || s.error));
  }
  if (T.agent) {
    const a = await get(T.agent + "/v1/agent/health");
    let j = null;
    try {
      j = JSON.parse(a.text);
    } catch (e) {}
    if (!a.ok || !j) add("live:agent_down", 3, "Hintergrund-Agent nicht erreichbar", "HTTP " + (a.status || a.error));
    else {
      if (j.notaus) add("hinweis:notaus", 1, "Not-Aus des Hintergrund-Agenten ist aktiv", "Gewollt, solange du ihn eingeschaltet hast.");
      else if (!j.ok) add("live:agent_stale", 3, "Hintergrund-Agent arbeitet nicht", "Letzter Lauf vor " + j.letzterLaufMin + " Minuten (erwartet alle 15 Minuten)");
      // ab 2.65 (V2): widersprüchliche oder unvollständige Statusabfrage – „ok“, aber der letzte Lauf ist zu alt bzw. fehlt
      else if (!(Number(j.letzterLaufMin) >= 0) || j.letzterLaufMin > 45) add("live:agent_widerspruch", 2, "Statusabfrage des Agenten widersprüchlich", "Meldet ok, letzter Lauf " + (Number(j.letzterLaufMin) >= 0 ? "vor " + j.letzterLaufMin + " Minuten" : "unbekannt") + " (erwartet alle 15 Minuten)");
      if (!j.version) add("live:agent_version_fehlt", 2, "Statusabfrage des Agenten ohne Version", "Der Programmstand des Agenten lässt sich nicht abgleichen.");
      const want = deps.agentVersion || (read("server/agent-core.mjs").toString("utf8").match(/AGENT_VERSION = "([^"]+)"/) || [])[1];
      if (want && j.version && j.version !== want) add("live:worker_drift", 2, "Hintergrund-Agent nicht auf dem Programmstand", "bereitgestellt " + j.version + " · Programmstand " + want);
      for (const code of Array.isArray(j.stoerungen) ? j.stoerungen : []) add("live:" + String(code).replace(/[^a-z0-9_]/gi, "").slice(0, 40), 2, "Gesundheitscheck des Agenten meldet: " + code, "aus dem täglichen Gesundheitscheck");
    }
  }
  // 3. letzter Testlauf auf main
  const ci = deps.ci ? await deps.ci().catch(() => null) : null;
  if (ci && ci.conclusion && ci.conclusion !== "success") {
    const h = ci.at ? new Date(ci.at).getUTCHours() : null;
    const zeit = h != null && h < 4 ? " Der Lauf startete um " + h + " Uhr UTC – uhrzeitabhängige Tests zuerst prüfen (z. B. Tagesgrenzen, Gesundheitscheck ab 4 Uhr UTC)." : "";
    const neuer = ci.neuer ? " Ein neuerer Lauf ist " + (ci.neuer.status === "completed" ? "abgeschlossen (" + ci.neuer.conclusion + ")." : "noch nicht fertig.") : "";
    if (ci.conclusion === "cancelled" && ci.grund === "zeitgrenze") add("live:ci_timeout", 2, "Tests auf main: Zeitgrenze überschritten", "Der Lauf wurde nach Erreichen der Zeitgrenze abgebrochen; Testergebnisse fehlen deshalb." + neuer, { url: ci.url });
    else if (ci.conclusion === "cancelled" && ci.grund === "abgeloest") add("hinweis:ci_abgeloest", 1, "Testlauf auf main durch einen neueren Lauf ersetzt", "Planmäßig abgebrochen, kein Fehler." + neuer, { url: ci.url });
    else add("live:ci_failed", 2, "Tests auf main fehlgeschlagen", (ci.failed && ci.failed.length ? "Fehlgeschlagen: " + ci.failed.slice(0, 5).join("; ") + ". " : "") + "Ergebnis: " + ci.conclusion + "." + zeit + neuer, { url: ci.url });
  }
  // ab 2.65 (V1): fehlendes oder veraltetes Testergebnis – der tägliche Lauf auf main (tests.yml, 2:17 UTC) ersetzt die
  // vollständigen Tests der wöchentlichen Claude-Wartung und erkennt zeitabhängige Fehler ohne neue Programmänderung.
  // GitHub lässt geplante Läufe gelegentlich aus: ein ausgelassener Lauf ist ein Hinweis, zwei in Folge eine Störung.
  if (deps.ci) {
    const alterH = ci && ci.at ? (now - Date.parse(ci.at)) / 3600e3 : null;
    if (!ci) add("live:ci_fehlt", 2, "Kein Testergebnis auf main", "Der letzte abgeschlossene Testlauf auf main ließ sich nicht abrufen.");
    else if (alterH > 54) add("live:ci_veraltet", 2, "Testergebnis auf main veraltet", "Letzter abgeschlossener Lauf vor " + Math.round(alterH) + " Stunden (erwartet täglich um 2:17 Uhr UTC).", { url: ci.url });
    else if (alterH > 30) add("hinweis:ci_ausgelassen", 1, "Täglicher Testlauf ausgelassen", "Letzter abgeschlossener Lauf vor " + Math.round(alterH) + " Stunden; GitHub lässt geplante Läufe gelegentlich aus.", { url: ci.url });
  }
  // ab 2.65 (V2): gegenseitige Überwachung – der Wächter (alle 3 Stunden) prüft, ob die Selbstdiagnose läuft, und die
  // Selbstdiagnose prüft, ob der Wächter läuft. So fällt auch ein stehengebliebener Prüfablauf auf.
  if (deps.waechter) {
    const w = await deps.waechter().catch(() => null);
    const alterH = w && w.at ? (now - Date.parse(w.at)) / 3600e3 : null;
    if (!w) add("live:waechter_fehlt", 2, "Kein Ergebnis des Wächters", "Der letzte Lauf des Wächters ließ sich nicht abrufen.");
    else if (alterH > 14) add("live:waechter_veraltet", 2, "Wächter läuft nicht mehr", "Letzter Lauf vor " + Math.round(alterH) + " Stunden (geplant alle 3 Stunden; GitHub verzögert gemessen bis 11 Stunden).", { url: w.url });
    else if (w.conclusion && w.conclusion !== "success") add("live:waechter_rot", 2, "Wächter meldet eine Störung", "Letzter Lauf: " + w.conclusion + ".", { url: w.url });
  }
  // 4. ab 2.59: Verlauf der letzten 7 Tage (alle Abläufe auf main) – wiederkehrende und unzuverlässige Fehler, auch wenn der
  // letzte Lauf grün ist; nur Hinweise (Stufe 1), die Störung selbst meldet Abschnitt 3 bzw. der jeweilige Ablauf
  const lage = deps.ciLage ? await deps.ciLage().catch(() => null) : null;
  const ciVerlauf = [];
  for (const f of (lage && lage.fehler) || []) {
    if (f.status === "bestaetigt_behoben" || f.prio > 2) continue;
    // ab 2.60: Vorprüfung der Fehlerkette – nur reale, reproduzierbare, offene, nicht doppelte Fehler werden Kandidat
    const vp = ciVorpruefung(f, { lage, now });
    const k = vp.ok ? ciAuftrag(f) : null;
    // Zusammenführen statt doppelt melden: im letzten Testlauf noch offen → Verlauf an die bestehende Störung anhängen
    const offen = f.workflow === "Tests" && f.status === "offen" && B.find((b) => b.key === "live:ci_failed");
    if (offen) {
      offen.detail += " Verlauf: " + f.anzahl + "× in 7 Tagen" + (f.ort ? " (" + f.ort + ")" : "") + (f.unzuverlaessig ? ", auf demselben Programmstand auch bestanden" : "") + ".";
      ciVerlauf.push({ sig: f.sig, art: f.art, status: f.status, anzahl: f.anzahl, prio: f.prio, unzuverlaessig: f.unzuverlaessig, kandidat: k, zusammengefuehrt: "live:ci_failed" });
      continue;
    }
    add("hinweis:ci_verlauf:" + (f.ort || f.sig).replace(/[^\w.:/-]/g, "").slice(0, 80), 1, f.workflow + ": " + f.anzahl + "× in 7 Tagen – " + (f.status === "offen" ? "offen" : "seitdem grün, beobachten"), f.einordnung + " " + f.meldung + (f.ort ? " (" + f.ort + ")" : "") + (k ? " – Korrektur-Kandidat; nicht automatisch übergeben (KI_KORREKTUR_AUTO aus)." : " – kein KI-Auftrag: " + vp.grund + "."), { url: (f.laeufe[0] || {}).url });
    ciVerlauf.push({ sig: f.sig, art: f.art, status: f.status, anzahl: f.anzahl, prio: f.prio, unzuverlaessig: f.unzuverlaessig, kandidat: k, vorpruefung: vp.grund });
  }
  const sev = B.reduce((m, b) => Math.max(m, b.sev), 0);
  return { ciVerlauf, at: new Date(now).toISOString(), version: liveVersion, ok: sev < 2, sev, befunde: B };
}

export function markdown(r) {
  const L = ["# Selbstdiagnose " + r.at.slice(0, 16).replace("T", " ") + " UTC", "", r.ok ? "✅ Keine Störung gefunden" + (r.version ? " (veröffentlichte Version " + r.version + ")." : ".") : "⚠️ " + r.befunde.filter((b) => b.sev >= 2).length + " Störung(en) gefunden.", ""];
  for (const b of r.befunde.sort((x, y) => y.sev - x.sev)) {
    L.push("## " + (b.sev >= 3 ? "🔴 " : b.sev === 2 ? "🟠 " : "ℹ️ ") + b.titel, "", b.detail, "");
    L.push("- **Mögliche Ursachen:** " + b.analyse.moeglich.join("; "), "- **Prüfung:** " + b.analyse.pruefung, "- **Vorschlag:** " + b.analyse.vorschlag, "- **Risiko:** " + b.analyse.risiko + (b.analyse.freigabe ? " – Umsetzung nur nach Freigabe des Gründers" : ""), "- **Rückweg:** " + b.analyse.rueckweg);
    if (b.url) L.push("- **Lauf:** " + b.url);
    L.push("");
  }
  L.push("_Nur lesend: Es wurde nichts geändert, bereitgestellt oder zusammengeführt._");
  return L.join("\n");
}

/* Letzter abgeschlossener Testlauf auf main (GitHub-API, nur Lesen; in Actions mit dem Lese-Token des Laufs).
   Bei „cancelled“ wird unterschieden: Zeitgrenze überschritten (Anmerkung von GitHub am Prüflauf) oder durch einen neueren
   Lauf planmäßig ersetzt (Gruppe mit cancel-in-progress) – nur Ersteres ist eine Störung. */
export async function ciLatest({ fetchFn = fetch, repo = process.env.GITHUB_REPOSITORY, tok = process.env.GITHUB_TOKEN } = {}) {
  if (!repo) return null;
  const h = { accept: "application/vnd.github+json", ...(tok ? { authorization: "Bearer " + tok } : {}) };
  const get = async (url) => (await fetchFn(url, { headers: h })).json();
  const r = await get(`https://api.github.com/repos/${repo}/actions/workflows/tests.yml/runs?branch=main&per_page=10`);
  const runs = (r && r.workflow_runs) || [];
  const run = runs.find((x) => x.status === "completed");
  if (!run) return null;
  const n = runs.find((x) => x !== run && Date.parse(x.created_at) > Date.parse(run.created_at));
  let failed = [],
    grund = null;
  if (run.conclusion !== "success") {
    const jobs = (await get(run.jobs_url)).jobs || [];
    failed = jobs.flatMap((j) => (j.steps || []).filter((s) => s.conclusion === "failure").map((s) => j.name + " › " + s.name));
    if (run.conclusion === "cancelled") {
      let zeit = false;
      for (const j of jobs) {
        if (!j.check_run_url) continue;
        const an = await get(j.check_run_url + "/annotations").catch(() => []);
        if ((Array.isArray(an) ? an : []).some((a) => /maximum execution time/i.test(String(a.message || "")))) zeit = true;
      }
      grund = zeit ? "zeitgrenze" : n ? "abgeloest" : "abgebrochen";
    }
  }
  return { conclusion: run.conclusion, at: run.run_started_at || run.created_at, url: run.html_url, failed, grund, neuer: n ? { status: n.status, conclusion: n.conclusion } : null };
}

/* ab 2.65: letzter abgeschlossener Lauf eines Ablaufs auf main (nur lesend) */
export async function laufLatest(datei, { fetchFn = fetch, repo = process.env.GITHUB_REPOSITORY, tok = process.env.GITHUB_TOKEN } = {}) {
  if (!repo) return null;
  const h = { accept: "application/vnd.github+json", ...(tok ? { authorization: "Bearer " + tok } : {}) };
  const r = await (await fetchFn(`https://api.github.com/repos/${repo}/actions/workflows/${datei}/runs?branch=main&status=completed&per_page=1`, { headers: h })).json();
  const run = ((r && r.workflow_runs) || [])[0];
  return run ? { conclusion: run.conclusion, at: run.run_started_at || run.created_at, url: run.html_url } : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => {
    const i = process.argv.indexOf(k);
    return i > 0 ? process.argv[i + 1] : null;
  };
  const mainAgeMin = process.env.MAIN_COMMIT_AT ? Math.round((Date.now() - Date.parse(process.env.MAIN_COMMIT_AT)) / 60e3) : null;
  const r = await diagnose({ ci: ciLatest, ciLage: ciLageLaden, waechter: () => laufLatest("agent-waechter.yml"), mainAgeMin });
  const md = markdown(r);
  console.log(md);
  if (arg("--json")) writeFileSync(arg("--json"), JSON.stringify(r, null, 2));
  if (arg("--md")) writeFileSync(arg("--md"), md);
  if (!r.ok && !process.argv.includes("--nie-fehlschlagen")) process.exit(1);
}
