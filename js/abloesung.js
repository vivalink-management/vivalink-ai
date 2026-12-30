/* ab 2.62: Ablösungsnachweis der geplanten Claude-Aufgaben. Je Claude-Aufgabe werden ihre Pflichten (aus dem
   Auftragstext der geplanten Aufgabe) einzeln gegen den eigenen Ersatz geprüft – ausschließlich mit Belegen, die die App
   selbst hat: Prüfläufe der öffentlichen GitHub-Schnittstelle (js/ci.js), eigene Entwürfe und Qualitätswerte
   (js/insta-ki.js), Wochenbericht, Schalter des Hintergrund-Agenten. Keine KI, keine neuen Zugriffe, nichts wird
   abgeschaltet: Claude-Aufgaben schaltet nur der Gründer ab, und das erst, wenn ABL_WOCHEN Wochen in Folge alle Pflichten
   gleichwertig belegt sind. „Kein Anlass“ (z. B. keine Störung in der Woche) zählt als belegt, aber getrennt ausgewiesen.
   Stufen je Pflicht: ok (belegt), anlass (kein Anlass, nichts zu tun), nein (nicht ersetzt), unbelegt (Daten fehlen). */
const ABL_WOCHEN = 4;
const ABL_MAX = 12; // gespeicherte Wochen
const ABL_KAT = {
  nachgewiesen: "vollständig ersetzt und im Betrieb nachgewiesen",
  technisch: "technisch ersetzt, aber noch nicht ausreichend getestet",
  teilweise: "teilweise ersetzt",
  nicht: "noch nicht ersetzt",
};
const ablOffen = (B) => ((B.ci && B.ci.fehler) || []).filter((f) => f.status === "offen" && f.prio <= 2 && ["test", "produktion"].includes(f.art));
const ablLauf = (B, name) => (B.ci && B.ci.erfolg && B.ci.erfolg[name]) || { ok: 0, fehl: 0 };
const ABL_AUFGABEN = [
  {
    id: "wartung",
    name: "Technische Wartung (Claude, montags)",
    pflichten: [
      { id: "tests", n: "Volle Tests auf main", ersatz: "nächtlicher Prüflauf „Tests“ (Chromium und WebKit)", pruef: (B) => (!B.ci ? "unbelegt" : ablLauf(B, "Tests").ok ? "ok" : "nein") },
      { id: "version", n: "Veröffentlichte Version, Agent und Synchronisierung prüfen", ersatz: "Selbstdiagnose (zweimal täglich)", pruef: (B) => (!B.ci ? "unbelegt" : ablLauf(B, "Selbstdiagnose").ok ? "ok" : "nein") },
      { id: "beheben", n: "Fehler finden und auf eigenem Zweig beheben", ersatz: "KI-Korrektur der eigenen KI (selbstständiger Start aus)", pruef: (B) => (!B.ci ? "unbelegt" : ablOffen(B).length ? "nein" : "anlass") },
    ],
  },
  {
    id: "inhalte",
    name: "Instagram-Entwürfe und Wochenanalyse (Claude, montags)",
    pflichten: [
      { id: "entwuerfe", n: "Entwürfe für freie Termine", ersatz: "eigene KI schreibt selbstständig (2.62)", pruef: (B) => (B.insta.aus ? "nein" : B.insta.eigeneNeu ? "ok" : B.insta.bedarf === 0 ? "anlass" : "nein") },
      { id: "qualitaet", n: "Qualität mindestens wie Claude", ersatz: "feste Prüfregeln und Blindvergleich", pruef: (B) => B.insta.qualitaet },
      { id: "analyse", n: "Wochenanalyse und Aufgabenvorschläge", ersatz: "Wochenbericht und Wochenarbeit der App", pruef: (B) => (B.wochenbericht ? "ok" : "unbelegt") },
    ],
  },
  {
    id: "stoerung",
    name: "Störungsprüfung und Agent-Aufträge (Claude, viermal täglich)",
    pflichten: [
      { id: "erkennen", n: "Schwere Störungen erkennen", ersatz: "Agent-Wächter, Selbstdiagnose, Fehlerkreislauf der App", pruef: (B) => (!B.ci ? "unbelegt" : ablLauf(B, "Wächter Hintergrund-Agent").ok && ablLauf(B, "Selbstdiagnose").ok ? "ok" : "nein") },
      { id: "korrektur", n: "Korrektur vorbereiten", ersatz: "KI-Korrektur der eigenen KI (selbstständiger Start aus)", pruef: (B) => (!B.ci ? "unbelegt" : ablOffen(B).length ? "nein" : "anlass") },
      { id: "auftraege", n: "Agent-Aufträge (Recherche, Analysen)", ersatz: "eigene Recherche im Agenten (Schalter „Internetrecherche“)", pruef: (B) => (B.recherche == null ? "unbelegt" : B.recherche ? "ok" : "nein") },
    ],
  },
];
/* Qualität: belastbar erst mit je 4 Entwürfen (feste Regeln) oder 3 Urteilen im Blindvergleich */
function ablQualitaet(Q, vs) {
  if (vs && vs.bewertet >= 3) return vs.eigen + vs.gleich >= vs.claude ? "ok" : "nein";
  if (Q && Q.ki.n >= 4 && Q.claude.n >= 4) return Q.ki.punkte >= Q.claude.punkte - 5 ? "ok" : "nein";
  return "unbelegt";
}
/* Belege der laufenden Woche sammeln (nur vorhandene Daten der App) */
async function ablBelege(T = S, heute = today()) {
  const st = typeof instaKiLaden === "function" ? await instaKiLaden().catch(() => null) : null;
  const Q = st && typeof instaQualitaetVergleich === "function" ? instaQualitaetVergleich(T, st.orig || {}, heute) : null;
  const vs = st && typeof instaVergleichStand === "function" ? instaVergleichStand(st.vergleich) : null;
  const seit = new Date(addDays(heute, -7) + "T00:00").getTime();
  const eigeneNeu = livePosts(T).filter((p) => ["eigene-ki", "regel"].includes(p.source) && (p.createdAt || 0) >= seit).length;
  const reps = (await kvGet("reports")) || [];
  const ci = typeof CI_LAGE !== "undefined" && CI_LAGE && CI_LAGE.erfolg ? CI_LAGE : (await kvGet("ci-lage")) || null;
  return {
    ci: ci && ci.erfolg ? ci : null,
    insta: { aus: !!(st && st.auto && st.auto.aus), eigeneNeu, bedarf: typeof instaKiBedarf === "function" ? instaKiBedarf(T, heute).length : null, qualitaet: ablQualitaet(Q, vs) },
    wochenbericht: reps.some((r) => r.wk === weekKey(heute)),
    recherche: typeof SELBST !== "undefined" && SELBST.geladen && SELBST.agent ? SELBST.rechercheAktiv === true : null,
  };
}
function ablBewerten(B) {
  const out = {};
  for (const a of ABL_AUFGABEN) {
    const P = {};
    for (const p of a.pflichten) P[p.id] = p.pruef(B);
    const v = Object.values(P);
    out[a.id] = { pflichten: P, stand: v.every((x) => x === "ok" || x === "anlass") ? "gleichwertig" : v.includes("nein") ? "nicht_gleichwertig" : "unbelegt" };
  }
  return out;
}
/* Einmal je Start/Zyklus: laufende Woche neu bewerten (überschreibt nur die eigene Woche), höchstens ABL_MAX Wochen */
async function ablAktualisieren(T = S, heute = today()) {
  const A = (await kvGet("abloesung")) || { wochen: {} };
  A.wochen[weekKey(heute)] = { at: Date.now(), ...ablBewerten(await ablBelege(T, heute)) };
  for (const k of Object.keys(A.wochen).sort().slice(0, -ABL_MAX)) delete A.wochen[k];
  await kvPut("abloesung", A);
  return A;
}
/* Zusammenfassung je Aufgabe: Wochen in Folge gleichwertig (lückenlos bis zur laufenden Woche) und Kategorie */
function ablStand(A, heute = today()) {
  const W = (A && A.wochen) || {};
  return ABL_AUFGABEN.map((a) => {
    let folge = 0;
    for (let i = 0; i < ABL_MAX; i++) {
      const w = W[weekKey(addDays(heute, -7 * i))];
      if (!w || !w[a.id] || w[a.id].stand !== "gleichwertig") break;
      folge++;
    }
    const jetzt = (W[weekKey(heute)] || {})[a.id] || { pflichten: {}, stand: "unbelegt" };
    const n = Object.values(jetzt.pflichten);
    const belegt = n.filter((x) => x === "ok" || x === "anlass").length;
    const kat = folge >= ABL_WOCHEN ? "nachgewiesen" : jetzt.stand === "gleichwertig" ? "technisch" : belegt ? "teilweise" : "nicht";
    return { ...a, folge, jetzt, kat, belegt, gesamt: a.pflichten.length };
  });
}
const ABL_TXT = { ok: "belegt", anlass: "kein Anlass in dieser Woche", nein: "nicht ersetzt", unbelegt: "keine Daten" };
function ablHtml(A) {
  const L = ablStand(A);
  return `<h2>Ablösung der Claude-Aufgaben</h2><p class="mut">Je Pflicht der geplanten Claude-Aufgabe: Was der eigene Ersatz in dieser Woche belegt hat. Abschalten erst nach ${ABL_WOCHEN} gleichwertigen Wochen in Folge – und nur durch dich.</p>${L.map(
    (a) => `<div class="card" data-abl="${esc(a.id)}"><b>${esc(a.name)}</b><div class="mut">${esc(ABL_KAT[a.kat])} · ${a.belegt} von ${a.gesamt} Pflichten belegt · ${a.folge} von ${ABL_WOCHEN} Wochen in Folge gleichwertig</div><ul class="austl">${a.pflichten
      .map((p) => `<li><b>${esc(p.n)}</b>: ${esc(ABL_TXT[a.jetzt.pflichten[p.id]] || "keine Daten")} <span class="mut">· Ersatz: ${esc(p.ersatz)}</span></li>`)
      .join("")}</ul>${a.kat === "nachgewiesen" ? '<div class="rec ok">Ablösung nachgewiesen – Abschalten möglich (deine Entscheidung).</div>' : ""}</div>`,
  ).join("")}`;
}
if (typeof module !== "undefined") module.exports = { ABL_AUFGABEN, ABL_WOCHEN, ABL_KAT, ablQualitaet, ablBewerten, ablStand, ablAktualisieren, ablBelege, ablHtml };
