/* Phase 3 (ab 2.16): Lernen aus Daten und Erfahrungen – alles auf dem Gerät, ohne KI-Aufrufe, ohne Kosten.
   1. KI-Empfehlung → messbare Maßnahme (Kennzahl, Ausgangswert, Prüftermin); Ausführen nur durch Tippen
   2. Antworten von Claude/ChatGPT einlesen → Vorschläge fürs Gedächtnis (nur Angekreuztes, als Einschätzung)
   3. Monatsrückblick „Was hat gewirkt?“ aus Maßnahmen, Kennzahlen-Verläufen und Entscheidungen
   4. Trend-Befunde über 60–120 Tage (schleichende Entwicklungen, die 7/30-Tage-Vergleiche nicht zeigen)
   Historische Registrierungen (reg_hist) sind nie Teil von Trends oder Maßnahmen-Kennzahlen. */

/* ---------- 1. Empfehlung → Maßnahme ---------- */
/* Kennzahl aus dem Text erraten (nur Kennzahlen der neuen App bzw. eigene, nie historische) */
const MEASURE_METRIC = [
  [/absag|nichterschein|no.?show|kurzfristig abgesprungen/i, "noshow"],
  [/anmeld|platz|plätze|auslastung|teilnehm/i, "signups"],
  [/einladung/i, "invites"],
  [/follower|instagram|reichweite|story|stories|beitr[äa]g|reel/i, "ig_fol"],
  [/aktive? nutzer|wiederkehr|wiederkomm|stammgäst/i, "active_users"],
  [/registrier|neue (mitglieder|nutzer)|mitglieder gewinn|anmeldung in der app/i, "reg_week"],
];
function guessMetric(t) {
  for (const [re, k] of MEASURE_METRIC) if (re.test(t) && S.metrics.some((m) => m.key === k)) return k;
  return null;
}
/* Die empfohlene Option aus einer Beratungsantwort (Text der Option, auf die „ich empfehle“ verweist) */
function recommendedOption(ans) {
  const t = String(ans || "").replace(/\*\*/g, "").replace(/\[(fakt|annahme|empfehlung|testdaten)\]\s*/gi, "");
  const rec = t.match(/(?:ich empfehle|meine empfehlung:|empfehlung:)\s*(?:dir\s*)?(?:die\s*)?(?:option\s*)?([A-C1-3])?\b[^.\n]*/i);
  if (!rec) return null;
  let title = "";
  if (rec[1]) {
    const opt = t.match(new RegExp("option\\s*" + rec[1] + "\\s*[:)\\-–]\\s*([^\\n.(]{8,160})", "i"));
    if (opt) title = opt[1];
  }
  if (!title) title = rec[0].replace(/^(?:ich empfehle|meine empfehlung:|empfehlung:)\s*(?:dir\s*)?/i, "").replace(/,?\s*weil.*$/i, "");
  title = title.replace(/\[(fakt|annahme|empfehlung)\]/gi, "").replace(/\s+/g, " ").trim().replace(/[,:;–-]+$/, "");
  return title.length >= 8 ? title.slice(0, 140) : null;
}
function measureFromAnswer(ans) {
  const title = recommendedOption(ans);
  if (!title) return null;
  const succ = (String(ans).match(/(erfolg|woran|messen)[^\n]{0,200}/i) || [""])[0];
  const metric = guessMetric(title + " " + succ);
  const wk = (succ.match(/(\d)\s*wochen/i) || [])[1];
  return { title, metric, checkAt: addDays(today(), (Number(wk) || 4) * 7) };
}
function measureCreate(a) {
  const metric = a.metric && a.metric !== "reg_hist" && S.metrics.some((m) => m.key === a.metric) ? a.metric : null;
  const x = { id: uid(), title: str(a.title, 300), prio: "mittel", area: "Maßnahme", due: addDays(today(), 7), done: false, dev: S.dev, src: "massnahme", measure: { finding: "Empfehlung aus dem KI-Chat", metric, baseline: metricNow(metric), start: today(), checkAt: DATE_RE.test(a.checkAt || "") ? a.checkAt : addDays(today(), 28), outcome: null } };
  touch(x);
  S.tasks.push(x);
  return x;
}
const metricName = (k) => (S.metrics.find((m) => m.key === k) || {}).name || "ohne Kennzahl";

/* ---------- 2. Antworten von Claude/ChatGPT einlesen ---------- */
/* Empfehlungen, Erkenntnisse und Annahmen aus einer eingefügten Antwort (höchstens 6, ohne Dubletten) */
function externalSuggestions(text, src) {
  const out = [];
  const lines = String(text || "")
    .replace(/\r/g, "")
    .split(/\n+|(?<=[.!?])\s+(?=\[)/)
    .map((l) => l.replace(/^\s*(\d+[.)]|[-•*]|#+)\s*/, "").replace(/\*\*/g, "").trim())
    .filter((l) => l.length >= 20 && l.length <= 400);
  for (const l of lines) {
    let art = null;
    if (/^\[?empfehlung\]?|^ich empfehle|^empfohlen/i.test(l)) art = "empfehlung";
    else if (/^\[?annahme\]?|vermutlich|wahrscheinlich/i.test(l)) art = "annahme";
    else if (/^\[?(fakt|erkenntnis)\]?|^erkenntnis|^fazit|^kurzfazit/i.test(l)) art = "erkenntnis";
    if (!art) continue;
    const body = l.replace(/^\[?(empfehlung|annahme|fakt|erkenntnis)\]?:?\s*|^(ich empfehle|empfohlen|erkenntnis|fazit|kurzfazit):?\s*/i, "").trim();
    if (body.length < 15) continue;
    const title = body.split(/(?<=[.!?])\s/)[0].slice(0, 160);
    const c = { title, text: body.slice(0, 600), /* ab 2.22: immer der vollständige Inhalt, nie leer */ art, cat: MEM_ART_CAT[art] || "Ziele", reason: "aus einer Antwort von " + src + " (Einschätzung, bitte prüfen)", status: "estimate" };
    const mm = memMatch(c);
    if (mm.dup || out.some((o) => similarTitle(o.title, title))) continue;
    if (mm.conflict) Object.assign(c, { replaces: mm.conflict.id, conflictTitle: mm.conflict.title });
    out.push(c);
    if (out.length >= 6) break;
  }
  return out;
}

/* ---------- 3. Monatsrückblick ---------- */
function monthReview(ym = addDays(today().slice(0, 7) + "-01", -1).slice(0, 7), T = S) {
  const inM = (d) => (d || "").slice(0, 7) === ym;
  const L = { ym, wirksam: [], unwirksam: [], unklar: [], laufend: [], trends: [], entscheidungen: [], vorschlaege: [] };
  for (const x of T.tasks.filter((y) => y.measure && !y.deleted)) {
    const m = x.measure;
    if (m.outcome && inM(m.evaluatedAt || m.checkAt)) (m.outcome === "wirksam" ? L.wirksam : m.outcome === "nicht-wirksam" ? L.unwirksam : L.unklar).push(x.title + " – " + measureLine(x, T));
    else if (!m.outcome) L.laufend.push(x.title + " (Prüfung " + fmt(m.checkAt) + ")");
  }
  const end = ym + "-31",
    start = ym + "-01";
  for (const m of T.metrics) {
    if (m.key === "reg_hist") continue; // historisch, nicht Teil der Monatsentwicklung
    const v = valid(m);
    const a = [...v].reverse().find((e) => e.date < start),
      b = [...v].reverse().find((e) => e.date <= end && e.date >= start);
    if (a && b && a.value !== b.value) L.trends.push(`${m.name}: ${nf(a.value, m.unit)} (${fmt(a.date)}) → ${nf(b.value, m.unit)} (${fmt(b.date)})`);
  }
  for (const m of memLive(T)) if (["entscheidung", "ziel"].includes(memArt(m)) && inM(m.date) && !m.private) L.entscheidungen.push(m.title);
  // Vorschläge fürs Gedächtnis: belegte Erfahrungen aus ausgewerteten Maßnahmen
  const known = (x) => (T.memory || []).some((m) => !m.deleted && (m.measureId === x.id || m.title === "Maßnahme: " + x.title));
  for (const x of T.tasks.filter((y) => y.measure && y.measure.outcome && !y.deleted && inM(y.measure.evaluatedAt || y.measure.checkAt) && !known(y))) {
    const ok = x.measure.outcome === "wirksam";
    const c = { title: (ok ? "Hat gewirkt: " : x.measure.outcome === "nicht-wirksam" ? "Hat nicht gewirkt: " : "Wirkung unklar: ") + x.title, text: measureLine(x, T) + " (zeitlicher Zusammenhang, kein Beweis der Ursache)", art: "erfahrung", cat: "Ziele", reason: "Monatsrückblick " + ym };
    if (!memMatch(c).dup) L.vorschlaege.push(c);
  }
  L.daten = typeof datenMonatZeilen === "function" ? datenMonatZeilen(ym) : []; // ab 2.34: Stripe und Webseite
  L.leer = !L.wirksam.length && !L.unwirksam.length && !L.unklar.length && !L.trends.length && !L.entscheidungen.length && !L.daten.length;
  return L;
}
function monthReviewSheet(ym) {
  const R = monthReview(ym);
  const [y, mo] = R.ym.split("-");
  const sec = (h, l) => (l.length ? `<h3>${h}</h3>` + l.map((x) => `<div class="mut">• ${esc(x)}</div>`).join("") : "");
  MEM_EXTRACT = R.vorschlaege;
  sheet(`<h1>Monatsrückblick ${mo}/${y}</h1><p class="mut">Aus deinen Daten auf dem Gerät erstellt (ohne KI). Wirkungen sind zeitliche Zusammenhänge, keine Beweise.</p>
${R.leer ? '<div class="card">Für diesen Monat liegen noch keine ausgewerteten Maßnahmen, Kennzahlen-Veränderungen oder Entscheidungen vor.</div>' : ""}
${sec("✅ Hat gewirkt", R.wirksam)}${sec("❌ Hat nicht gewirkt", R.unwirksam)}${sec("❔ Wirkung unklar", R.unklar)}${sec("📈 Kennzahlen im Monat", R.trends)}${sec("🌐 Webseite und Stripe", R.daten || [])}${sec("🧭 Entscheidungen und Ziele", R.entscheidungen)}${sec("⏳ Laufende Maßnahmen", R.laufend)}
${R.vorschlaege.length ? `<h3>Fürs Gedächtnis (Erfahrungen)</h3>` + R.vorschlaege.map((c, i) => `<label class="card" style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" class="mx" data-i="${i}" checked style="width:auto;margin-top:4px"><span><b>${esc(c.title)}</b><span class="mut" style="display:block">${esc(c.text)}</span></span></label>`).join("") + '<div class="row"><button class="p" data-a="chatMemXSave">Angekreuzte übernehmen</button></div>' : ""}
<div class="row"><button data-a="monthPrev" data-id="${esc(R.ym)}">Vormonat</button><button data-a="close">Schließen</button></div>`);
}
/* Hinweis am Monatsanfang (einmal je Monat, nur wenn es etwas auszuwerten gibt) */
function monthReviewFinding(add) {
  const d = Number(today().slice(8, 10));
  if (d > 7) return;
  const R = monthReview();
  if (R.leer || (S.suggest && S.suggest.monthSeen === R.ym)) return;
  add("rv-" + R.ym, "task", 1, "fakt", "Monatsrückblick " + R.ym.split("-").reverse().join("/") + " bereit", "Sieh dir an, was gewirkt hat, und übernimm die Erfahrungen ins Gedächtnis.", [R.wirksam.length + " wirksam, " + R.unwirksam.length + " nicht wirksam, " + R.trends.length + " Kennzahlen verändert"], null);
}

/* ---------- 4. Trend-Befunde über 60–120 Tage ---------- */
function longTrendFindings(add, F = []) {
  const t = today();
  for (const m of S.metrics) {
    if (m.key === "reg_hist" || F.some((f) => f.id === "m-tr-" + m.key || f.id === "m-7-" + m.key)) continue;
    const dir = m.dir || (MT.find((x) => x.k === m.key) || {}).d;
    if (dir !== "up" && dir !== "down") continue;
    const v = valid(m);
    const L = v[v.length - 1];
    if (!L || ago(L.date) > 30) continue; // nur mit aktuellem Wert
    const P = [...v].reverse().find((e) => ageDays(e.date) >= 60 && ageDays(e.date) <= 120);
    if (!P || P.value === 0) continue;
    const pct = Math.round(((L.value - P.value) / Math.abs(P.value)) * 100);
    const worse = dir === "up" ? pct <= -20 : pct >= 20;
    if (!worse || Math.abs(L.value - P.value) < 2) continue;
    const pts = v.filter((e) => e.date >= P.date);
    add("m-lt-" + m.key, "metric", 2, "fakt", `${m.name}: ${pct > 0 ? "+" : ""}${pct} % seit ${fmt(P.date)}`, "Schleichende Entwicklung über mehrere Monate – prüfe, was sich seitdem verändert hat, und plane eine Maßnahme mit Erfolgskontrolle.", [`${nf(P.value, m.unit)} am ${fmt(P.date)} → ${nf(L.value, m.unit)} am ${fmt(L.date)} (${pts.length} Werte).`, "Das Muster ist belegt, der Grund ist unbekannt."], "ai");
  }
}
