/* ab 2.59: Technische Fehlerlage aus den automatischen Prüfläufen (GitHub Actions) – erkennt, ordnet ein, fasst zusammen,
   priorisiert und prüft, ob eine Korrektur dauerhaft wirkt. Gemeinsam genutzt von der App (Mehr › Diagnose, Startseite)
   und der Selbstdiagnose (scripts/selbstdiagnose.mjs).
   Anlass: Der Gründer erhielt 27.12.2026 wiederholt Fehler-E-Mails von GitHub, während die App „keine Störung“ zeigte –
   die Selbstdiagnose sah nur den jeweils letzten Testlauf, die App gar keinen.
   Datenquelle: öffentliche, nur lesende GitHub-Schnittstelle des öffentlichen Repositorys (Läufe, Jobs, Anmerkungen) –
   keine Zugangsdaten, keine Unternehmensdaten, nichts wird geschrieben. Höchstens alle 2 Stunden ein Abruf.
   Fehlerarten: produktion (Live-Prüfung, Selbstdiagnose, Agent-Wächter: echte Systeme betroffen) · test (Prüflauf mit
   fehlgeschlagenem Test: Programm- ODER Testfehler, Einordnung über den Verlauf) · infrastruktur (Einrichtung, Netz,
   Paketspiegel – keine Tests gelaufen) · werkzeug (KI-Korrekturablauf) · bereitstellung · unbekannt.
   „Grün“ allein gilt nicht als behoben: bestätigt behoben erst nach CI_BESTAETIGT erfolgreichen Folgeläufen ohne Rückfall. */
const CI_BESTAETIGT = 5;
const CI_TAGE = 7;
const CI_ABSTAND_MS = 2 * 3600e3;

function ciArt(run) {
  const n = String(run.name || "");
  if (/^Live-Prüfung|^Selbstdiagnose|^Wächter/.test(n)) return "produktion";
  if (/^KI-Korrektur/.test(n)) return "werkzeug";
  if (/bereitstellen|Bereitstellung|aktualisieren|pages build/i.test(n)) return "bereitstellung";
  if (/^Tests$/.test(n)) return "test";
  return "unbekannt";
}
/* Kennung eines Fehlers, damit Wiederholungen zusammengefasst werden: Fundstelle + Meldung ohne Zahlen */
function ciNorm(s) {
  return String(s || "").split("\n").map((x) => x.trim()).filter(Boolean)[0] || "";
}
function ciSignatur(run, a, step) {
  if (a && a.path && /\.(m?js|ya?ml)$/.test(a.path) && !/^\.github$/.test(a.path))
    return a.path + ":" + (a.start_line || 0) + " " + ciNorm(a.message).replace(/\d+([.,]\d+)?/g, "#").slice(0, 120);
  return (run.name || "Ablauf") + " · " + (step || "unbekannter Schritt");
}
/* daten = { runs: [workflow_run …], details: { [runId]: { jobs: [{ id, name, conclusion, steps }], ann: [annotation …] } } } */
function ciLage(daten, now = Date.now()) {
  const runs = ((daten && daten.runs) || []).filter((r) => r && r.status === "completed" && Date.parse(r.created_at) > now - CI_TAGE * 864e5);
  const det = (daten && daten.details) || {};
  const F = new Map();
  const nachName = {};
  for (const r of runs) (nachName[r.name] = nachName[r.name] || []).push(r);
  for (const r of runs) {
    if (r.conclusion !== "failure") continue;
    const d = det[r.id] || { jobs: [], ann: [] };
    const job = (d.jobs || []).find((j) => j.conclusion === "failure");
    const step = job && (job.steps || []).find((s) => s.conclusion === "failure");
    const ann = (d.ann || []).filter((a) => a.annotation_level === "failure");
    const infra = (d.ann || []).some((a) => /Infrastruktur/.test(a.title || "") && a.annotation_level === "failure") || (!ann.some((a) => /\.m?js$/.test(a.path || "")) && step && /^(Set up job|Run actions\/|Browser|Systempakete|Abhängigkeiten|npm ci)/.test(step.name));
    let art = infra ? "infrastruktur" : ciArt(r);
    const tests = ann.filter((a) => /\.m?js$/.test(a.path || ""));
    const quellen = tests.length ? tests : [null];
    for (const a of quellen) {
      const sig = ciSignatur(r, a, step && step.name);
      const f = F.get(sig) || { sig, art, workflow: r.name, erstmals: r.created_at, zuletzt: r.created_at, anzahl: 0, laeufe: [], projekte: [], ort: a ? a.path + ":" + a.start_line : "", meldung: a ? ciNorm(a.message).slice(0, 200) : step ? "Schritt „" + step.name + "“ fehlgeschlagen" : "fehlgeschlagen" };
      f.anzahl++;
      if (r.created_at < f.erstmals) f.erstmals = r.created_at;
      if (r.created_at > f.zuletzt) f.zuletzt = r.created_at;
      f.laeufe.push({ nr: r.run_number, url: r.html_url, at: r.created_at, sha: r.head_sha, event: r.event });
      const pj = a && (String(a.title || "").match(/\[([\w-]+)\]/) || [])[1];
      if (pj && !f.projekte.includes(pj)) f.projekte.push(pj);
      F.set(sig, f);
    }
  }
  const fehler = [...F.values()].map((f) => {
    const spaeter = (nachName[f.workflow] || []).filter((r) => r.created_at > f.zuletzt);
    const gruen = spaeter.filter((r) => r.conclusion === "success").length;
    const gleicherStand = (nachName[f.workflow] || []).some((r) => r.conclusion === "success" && f.laeufe.some((l) => l.sha === r.head_sha));
    // Verlauf: auf demselben Programmstand auch bestanden → unzuverlässig (Test- oder Zeitproblem), nicht reproduzierbar
    const unzuverlaessig = f.art === "test" && (gleicherStand || (f.anzahl === 1 && gruen > 0));
    const status = !spaeter.length ? "offen" : gruen >= CI_BESTAETIGT && spaeter.slice(0, CI_BESTAETIGT).every((r) => r.conclusion === "success") ? "bestaetigt_behoben" : gruen ? "beobachten" : "offen";
    // Nur planmäßige Überwachung (Zeitplan, neuer Stand) ist dringend; ein einmal von Hand gestarteter Lauf ohne Wiederholung
    // (z. B. veraltete „Live-Prüfung KI“, 21.12.) bleibt sichtbar, ist aber kein Alarm
    const manuell = f.laeufe.every((l) => l.event === "workflow_dispatch");
    const prio = f.art === "produktion" && status === "offen" && !manuell ? 1 : f.art === "produktion" && status === "offen" ? 2 : f.art === "test" && (f.anzahl >= 2 || status === "offen") ? 2 : f.art === "infrastruktur" ? (f.anzahl >= 3 ? 2 : 3) : f.art === "werkzeug" || f.art === "bereitstellung" ? (status === "offen" ? 2 : 3) : 3;
    // Für die KI-Korrektur geeignet: fehlgeschlagener Test mit Fundstelle im Repository, keine Infrastruktur.
    // Übergeben wird NUR die Beobachtung (Ort, Meldung, Verlauf) – nie eine Lösung.
    const geeignet = (f.art === "test" || f.art === "produktion") && !!f.ort && status !== "bestaetigt_behoben";
    return { ...f, status, manuell, gruenDanach: gruen, unzuverlaessig, prio, korrekturGeeignet: geeignet, einordnung: ciEinordnung({ ...f, status, unzuverlaessig, manuell }) };
  });
  fehler.sort((a, b) => a.prio - b.prio || b.zuletzt.localeCompare(a.zuletzt));
  const z = (s) => fehler.filter((f) => f.status !== "bestaetigt_behoben" && f.art === s).length;
  return { stand: new Date(now).toISOString(), laeufe: runs.length, fehlgeschlagen: runs.filter((r) => r.conclusion === "failure").length, fehler, zaehler: { produktion: z("produktion"), test: z("test"), infrastruktur: z("infrastruktur"), werkzeug: z("werkzeug"), bereitstellung: z("bereitstellung") }, dringend: fehler.filter((f) => f.prio === 1).length };
}
function ciEinordnung(f) {
  if (f.art === "infrastruktur") return "Infrastruktur (Einrichtung/Netz) – keine Tests gelaufen, kein Programmfehler; Wiederholung ohne Codeänderung sinnvoll.";
  if (f.art === "produktion") return "Produktion: eine Prüfung der Live-Systeme schlug fehl – " + (f.status === "offen" ? (f.manuell ? "von Hand gestartet und seitdem nicht wiederholt; Prüfung selbst kann veraltet sein." : "aktuell offen.") : "seitdem wieder bestanden.");
  if (f.art === "werkzeug") return "KI-Korrekturablauf – betrifft nicht die App.";
  if (f.art === "bereitstellung") return "Bereitstellungsablauf – Live-Stand prüfen.";
  if (f.art === "test")
    return f.unzuverlaessig ? "Unzuverlässiger Test oder Zeitabhängigkeit: auf demselben Programmstand auch bestanden – Ursache meist im Testablauf, nicht in der App (Gegenbeweis nötig)." : "Fehlgeschlagener Test, auf späteren Ständen " + (f.status === "offen" ? "weiter rot – möglicher Programmfehler." : "wieder grün – beobachten, ob er wiederkehrt.");
  return "Nicht eingeordnet.";
}
/* Beobachtung für die KI-Korrektur – nur Symptom und Verlauf, keine Lösung (Regel: „keine Lösungshinweise“) */
function ciAuftrag(f) {
  if (!f || !f.korrekturGeeignet) return null;
  return {
    fehlerkennung: "ci:" + String(f.ort).replace(/[^\w.:/-]/g, "").slice(0, 80),
    beschreibung: ("Automatischer Prüflauf „" + f.workflow + "“: " + f.meldung + " (" + f.ort + (f.projekte.length ? ", " + f.projekte.join("/") : "") + "). " + f.anzahl + "× in " + CI_TAGE + " Tagen, zuletzt " + f.zuletzt.slice(0, 10) + "; " + (f.unzuverlaessig ? "auf demselben Programmstand auch bestanden" : "auf späteren Ständen " + (f.status === "offen" ? "weiter rot" : "wieder grün")) + ".").slice(0, 600),
  };
}

/* ---------- App: Abruf (nur auf der veröffentlichten App), Zwischenspeicher, Anzeige ---------- */
let CI_LAGE = null;
async function ciAbrufen(base, f = fetch) {
  const j = async (u) => {
    const r = await f(base + u, { headers: { accept: "application/vnd.github+json" } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  };
  const runs = (await j("/actions/runs?branch=main&per_page=100&exclude_pull_requests=true")).workflow_runs || [];
  const details = {};
  for (const r of runs.filter((x) => x.conclusion === "failure").slice(0, 6)) {
    const jobs = ((await j("/actions/runs/" + r.id + "/jobs?filter=latest")).jobs || []).map((x) => ({ id: x.id, name: x.name, conclusion: x.conclusion, steps: (x.steps || []).map((s) => ({ name: s.name, conclusion: s.conclusion })) }));
    const ann = [];
    for (const jb of jobs.filter((x) => x.conclusion === "failure").slice(0, 2)) ann.push(...(await j("/check-runs/" + jb.id + "/annotations")).map((a) => ({ path: a.path, start_line: a.start_line, annotation_level: a.annotation_level, title: a.title, message: String(a.message || "").slice(0, 400) })));
    details[r.id] = { jobs, ann };
  }
  return { runs: runs.map((r) => ({ id: r.id, name: r.name, run_number: r.run_number, event: r.event, status: r.status, conclusion: r.conclusion, created_at: r.created_at, head_sha: r.head_sha, html_url: r.html_url })), details };
}
async function ciAktualisieren(force = false) {
  const base = typeof window !== "undefined" ? window.VL_CI_URL || "" : "";
  if (!CI_LAGE && typeof kvGet === "function") CI_LAGE = (await kvGet("ci-lage").catch(() => null)) || null;
  if (!base || (!force && CI_LAGE && Date.now() - (CI_LAGE.abgerufen || 0) < CI_ABSTAND_MS)) return CI_LAGE;
  try {
    const lage = ciLage(await ciAbrufen(base));
    CI_LAGE = { ...lage, abgerufen: Date.now() };
    if (typeof kvPut === "function") await kvPut("ci-lage", CI_LAGE);
  } catch (e) {
    // Abruf gescheitert (offline, Abfragegrenze): alte Lage bleibt, als veraltet gekennzeichnet; nächster Versuch später
    if (CI_LAGE) CI_LAGE.abrufFehler = String((e && e.message) || e).slice(0, 80);
    else CI_LAGE = { abgerufen: Date.now(), abrufFehler: String((e && e.message) || e).slice(0, 80), fehler: [], zaehler: {}, dringend: 0 };
    if (typeof log === "function") log("warn", "ci_abruf", CI_LAGE.abrufFehler);
  }
  return CI_LAGE;
}
const CI_ART = { produktion: "Produktion", test: "Test/Programm", infrastruktur: "Infrastruktur", werkzeug: "KI-Werkzeug", bereitstellung: "Bereitstellung", unbekannt: "unbekannt" };
const CI_STATUS = { offen: "offen", beobachten: "seitdem grün – beobachten", bestaetigt_behoben: "bestätigt behoben" };
/* Befund für die Startseite: nur, was wirklich Aufmerksamkeit braucht (Produktion offen oder wiederkehrender Test) */
function ciBefund(l = CI_LAGE) {
  if (!l || !Array.isArray(l.fehler)) return null;
  const w = l.fehler.filter((f) => f.status !== "bestaetigt_behoben" && f.prio <= 2);
  if (!w.length) return null;
  const top = w[0];
  return {
    sev: top.prio === 1 ? 3 : 2,
    title: top.prio === 1 ? "Live-Prüfung fehlgeschlagen: " + top.workflow : w.length + (w.length === 1 ? " technischer Fehler" : " technische Fehler") + " in den automatischen Prüfläufen",
    detail: top.einordnung + " Zuletzt: " + top.meldung.slice(0, 120) + (top.ort ? " (" + top.ort + ")" : "") + ". Die Korrektur bereitet die KI bzw. Claude auf einem eigenen Zweig vor; du entscheidest nur über die Freigabe.",
  };
}
function ciHtml(l = CI_LAGE) {
  if (!l) return "";
  const e = (s) => (typeof esc === "function" ? esc(s) : String(s));
  const kopf = l.stand ? `Stand ${new Date(l.stand).toLocaleString("de-DE")} · ${l.laeufe} Läufe in ${CI_TAGE} Tagen, ${l.fehlgeschlagen} fehlgeschlagen` + (l.abrufFehler ? ` · letzter Abruf gescheitert (${e(l.abrufFehler)})` : "") : "Noch kein Abruf" + (l.abrufFehler ? ` (${e(l.abrufFehler)})` : "");
  const liste = (l.fehler || []).slice(0, 8).map((f) => `<div class="card rec ${f.status === "bestaetigt_behoben" ? "ok" : f.prio === 1 ? "bad" : "warn"}" data-ci="${e(f.status)}"><div class="row sp"><b>${e(CI_ART[f.art] || f.art)} · ${e(f.workflow)}</b><span class="mut">${f.anzahl}× · ${e(CI_STATUS[f.status] || f.status)}</span></div><div class="mut">${e(f.meldung)}${f.ort ? " – " + e(f.ort) : ""}${f.projekte.length ? " [" + e(f.projekte.join(", ")) + "]" : ""}</div><div class="mut">${e(f.einordnung)}</div></div>`).join("");
  return `<h2>Automatische Prüfläufe</h2><p class="mut">${kopf}</p>${liste || '<div class="card rec ok" data-ci="keine">Keine Fehlschläge.</div>'}`;
}
if (typeof module !== "undefined") module.exports = { ciLage, ciAuftrag, ciBefund, ciSignatur, ciAbrufen, CI_BESTAETIGT, CI_TAGE };
