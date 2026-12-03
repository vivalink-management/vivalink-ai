/* Phase 3, Schritt 5 (ab 2.16): Schwere technische Störungen früh erkennen und an Claude weitergeben – kostenlos, über das
   vorhandene Aufgaben-Postfach (Worker unverändert). Eine geplante Claude-Aufgabe prüft zweimal täglich, ob eine Meldung
   vorliegt, analysiert sie, behebt sie auf einem eigenen Zweig mit Tests und meldet zurück („stoerung“). Nie Merge, nie
   Veröffentlichung, keine Änderungen an produktiven Systemen.
   Schutz vor Wiederholung, Schleifen und Verbrauch:
   - nur dauerhafte Störungen (zweimal gesehen, mindestens 30 Minuten auseinander) bzw. gehäufte Laufzeitfehler (≥ 3 in 24 h)
   - je Störung höchstens eine Meldung in 7 Tagen; nach Rückmeldung von Claude erst wieder, wenn sie danach erneut auftritt
     (frühestens nach 24 h)
   - insgesamt höchstens 3 Meldungen je 7 Tage und eine je 6 Stunden
   - keine KI-Aufrufe der App; Meldungen enthalten nur technische Angaben (Fehlercode, gekürzte Meldung, Version),
     keine Unternehmensdaten; Fehlermeldungen sind bereits beim Protokollieren bereinigt (redact). */
const INC_LIM = { persistMs: 30 * 60e3, repeatMs: 7 * 864e5, afterAckMs: 864e5, maxWeek: 3, gapMs: 6 * 3600e3, staleMs: 864e5 };
const INC_CRIT = /^(storage\.(save|load|corrupt|probe)|migration\.safety|sync\.(merge|intern|selbsttest|groesse)|render|undo\.snapshot)$/;
const INC_BURST = /^(js\.(error|promise)|cycle|csp|kpi\.reject)$/;
let INC = null;
async function incState() {
  if (!INC) INC = (await kvGet("incident-state")) || { items: {}, sent: [] };
  return INC;
}
async function incSave() {
  // Speicher voll/defekt: Zustand bleibt im Arbeitsspeicher, die Meldung geht trotzdem hinaus
  try {
    await kvPut("incident-state", INC);
  } catch (e) {
    logEvent("warn", "incident.save", (e && e.message) || "nicht gespeichert");
  }
}
/* Was ist gerade technisch schwer gestört? (nur Zustände dieses Geräts) */
function incidentScan(now = Date.now()) {
  const out = [];
  const L = (typeof LOG !== "undefined" ? LOG : []).filter((e) => e.level === "error" && now - e.at < 864e5);
  const by = {};
  for (const e of L) (by[e.code] = by[e.code] || { n: 0, msg: e.msg }), (by[e.code].n += e.n || 1), (by[e.code].msg = e.msg);
  for (const [code, x] of Object.entries(by)) {
    if (INC_CRIT.test(code)) out.push({ key: "err:" + code, burst: x.n >= 2, title: "Fehler „" + code + "“", detail: str(x.msg, 200) + (x.n > 1 ? " (" + x.n + "× in 24 h)" : "") });
    else if (INC_BURST.test(code) && x.n >= 3) out.push({ key: "err:" + code, burst: true, title: "Gehäufte Fehler „" + code + "“", detail: x.n + "× in 24 h; zuletzt: " + str(x.msg, 160) });
  }
  const sf = typeof syncFinding === "function" ? syncFinding(now) : null;
  // Programmfehler bzw. zu große Datenmenge sind schon als „sync.intern“/„sync.groesse“ erfasst – nicht doppelt melden
  if (sf && sf.sev >= 2 && !/gesperrt/.test(sf.title) && !by["sync.intern"] && !by["sync.groesse"]) out.push({ key: "sync", burst: false, title: sf.title, detail: str(sf.detail, 200) });
  // Hintergrund-Agent arbeitet nicht (ohne Lauf seit 2 Stunden) → Claude analysiert
  const agf = typeof agentFinding === "function" ? agentFinding(now) : null;
  if (agf && agf.sev >= 2 && /arbeitet nicht/.test(agf.title) && navigator.onLine !== false) out.push({ key: "agent", burst: false, title: agf.title, detail: str(agf.detail, 200) });
  // Prognose: Speichergrenze absehbar (unter 120 Tagen) → Claude bereitet rechtzeitig eine kostenlose Lösung vor
  const tf = typeof syncTrendFinding === "function" ? syncTrendFinding() : null;
  if (tf) out.push({ key: "sync-prognose", burst: false, title: tf.title, detail: str(tf.detail, 200) });
  const kf = typeof kpiFinding === "function" ? kpiFinding() : null;
  if (kf && /nicht abrufbar/i.test(kf.title) && navigator.onLine !== false) out.push({ key: "kpi", burst: false, title: kf.title, detail: str(kf.detail, 200) });
  return out;
}
/* Kennung je Störung und Tag: stabil, auch wenn der Zustand nicht gespeichert werden konnte (Speicher voll) – Claude
   erkennt so am vorhandenen Zweig claude/stoerung-<Kennung>, dass die Meldung schon bearbeitet wird */
const incId = (key, t) => "a" + Math.floor((t || 0) / 864e5).toString(36) + key.replace(/[^a-z0-9]/gi, "").slice(0, 12).toLowerCase();
/* Zustand fortschreiben; liefert die Meldungen, die jetzt (neu) an Claude gehen dürfen */
async function incidentUpdate(now = Date.now()) {
  const st = await incState();
  const found = incidentScan(now);
  const due = [];
  for (const f of found) {
    let it = st.items[f.key];
    // neu oder nach Unterbrechung wieder aufgetreten: neue Beobachtungsreihe; Meldezeitpunkt bleibt (7-Tage-Grenze)
    if (!it) it = st.items[f.key] = { key: f.key, first: now, seen: 0, sentAt: 0, ackAt: 0, ack: null, id: incId(f.key, now) };
    if (!it.seen) it.first = now;
    it.last = now;
    it.seen++;
    it.title = f.title;
    it.detail = f.detail;
    delete it.resolvedAt;
    const persistent = f.burst || (it.seen >= 2 && now - it.first >= INC_LIM.persistMs);
    const fresh = !it.sentAt || (it.ackAt ? now - it.ackAt >= INC_LIM.afterAckMs && it.last > it.ackAt && now - it.sentAt >= INC_LIM.afterAckMs : now - it.sentAt >= INC_LIM.repeatMs);
    if (persistent && fresh) due.push(it);
  }
  // nicht mehr gesehen: Zählung beginnt neu (nur aufeinanderfolgende Beobachtungen gelten als anhaltend);
  // nach 24 h als behoben markieren (bleibt zur Anzeige 7 Tage)
  for (const it of Object.values(st.items)) {
    if (!found.some((f) => f.key === it.key)) it.seen = 0;
    if (!found.some((f) => f.key === it.key) && now - (it.last || 0) > INC_LIM.staleMs && !it.resolvedAt) it.resolvedAt = now;
    if (it.resolvedAt && now - it.resolvedAt > 7 * 864e5) delete st.items[it.key];
  }
  st.sent = (st.sent || []).filter((t) => now - t < 7 * 864e5);
  const room = Math.max(0, INC_LIM.maxWeek - st.sent.length);
  const gapOk = !st.sent.length || now - st.sent.reduce((a, b) => Math.max(a, b), 0) >= INC_LIM.gapMs;
  const go = gapOk ? due.slice(0, Math.min(1, room)) : [];
  for (const it of go) {
    it.sentAt = now;
    it.ack = null;
    it.ackAt = 0;
    it.id = incId(it.key, now);
    st.sent.push(now);
  }
  await incSave();
  return { found, sent: go, held: due.length - go.length };
}
/* Offene Meldungen für das Postfach (an Claude gesendet, noch ohne Rückmeldung, höchstens 7 Tage alt) */
async function incidentAlarms(now = Date.now()) {
  const st = await incState();
  return Object.values(st.items)
    .filter((it) => it.sentAt && !it.ackAt && now - it.sentAt < 7 * 864e5)
    .map((it) => ({ id: it.id, art: it.key.split(":")[0], titel: it.title, details: it.detail, seit: new Date(it.first).toISOString(), gemeldet: new Date(it.sentAt).toISOString(), version: APP_VERSION, analyse: incidentAnalyse(it) }));
}
/* Baustein B (ab 2.21): Ursachenanalyse aus dem Katalog (js/ursachen.js) – wahrscheinliche Ursachen, Prüfung,
   Lösungsvorschlag, Risikostufe und Rückweg. Nur technische Angaben; Grundlage für Claudes Korrekturvorschlag. */
function incidentAnalyse(it) {
  if (typeof ursacheFuer !== "function") return null;
  const u = ursacheFuer(it.key);
  const h = typeof ursacheHinweis === "function" ? ursacheHinweis(it.detail) : "";
  return { katalog: u.id, ursache: u.titel, moeglich: u.ursachen.slice(0, 4), pruefung: u.pruefung, vorschlag: u.vorschlag, risiko: u.risiko, freigabe: u.risiko !== "niedrig", rueckweg: u.rueckweg, ...(h ? { hinweis: h } : {}) };
}
/* Rückmeldung der Claude-Aufgabe („stoerung“): Kennung im Text → als bearbeitet vermerken */
async function incidentAck(hb, now = Date.now()) {
  const st = await incState();
  let n = 0;
  for (const it of Object.values(st.items))
    if (it.id && String(hb.summary || "").includes(it.id)) {
      it.ackAt = now;
      it.ack = { ok: hb.ok === true, text: redact(String(hb.summary || "")).slice(0, 300) };
      n++;
    }
  if (n) await incSave();
  return n;
}
/* Im Zyklus: prüfen und bei neuer Meldung den Auftrag im Postfach sofort erneuern */
async function incidentAuto(publish) {
  const r = await incidentUpdate();
  if (!r.sent.length) return null;
  const c = typeof taskCfg === "function" ? await taskCfg() : null;
  if (!c || !syncUrl() || navigator.onLine === false) {
    logEvent("warn", "incident", "Störung erkannt, Aufgaben-Postfach nicht verfügbar");
    return null;
  }
  const p = await publish();
  logAction("incident.report", "auto", !!(p && p.ok), r.sent.map((x) => x.title).join("; "));
  return p && p.ok ? "Störung an Claude gemeldet: " + r.sent.map((x) => x.title).join("; ") : null;
}
/* Anzeige (Mehr › Autonomie) und Befund */
function incidentHtml(st = INC) {
  const L = st ? Object.values(st.items).filter((it) => it.sentAt || it.seen >= 2) : [];
  if (!L.length) return '<p class="mut" id="incList">Keine schweren technischen Störungen erkannt.</p>';
  return '<div id="incList">' + L.sort((a, b) => b.last - a.last).map((it) => `<div class="card"><b>${esc(it.title)}</b><div class="mut">${esc(it.detail || "")}</div>${incidentAnalyseHtml(it)}<div class="mut">${it.resolvedAt ? "✅ seit " + new Date(it.resolvedAt).toLocaleDateString("de-DE") + " nicht mehr aufgetreten" : it.ackAt ? (it.ack && it.ack.ok ? "🔧 von Claude bearbeitet: " : "⚠️ Claude: ") + esc(it.ack ? it.ack.text : "") : it.sentAt ? "📨 an Claude gemeldet am " + new Date(it.sentAt).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) + " (Prüfung zweimal täglich)" : "👀 wird beobachtet (gemeldet wird nur, wenn sie anhält)"}</div></div>`).join("") + "</div>";
}
function incidentAnalyseHtml(it) {
  const a = incidentAnalyse(it);
  if (!a) return "";
  return `<div class="mut inc-ana">Vermutete Ursache: ${esc(a.moeglich[0])}${a.hinweis ? " · " + esc(a.hinweis) : ""}<br>Vorschlag: ${esc(a.vorschlag)}<br>Risiko: ${esc(a.risiko)}${a.freigabe ? " – Korrektur nur nach deiner Freigabe" : ""} · Rückweg: ${esc(a.rueckweg)}</div>`;
}
function incidentFinding(add) {
  if (!INC) return;
  const open = Object.values(INC.items).filter((it) => it.sentAt && !it.resolvedAt && (!it.ackAt || (it.ack && !it.ack.ok)));
  if (open.length) add("sys-inc", "system", 1, "fakt", "Technische Störung an Claude gemeldet", "Du musst nichts tun – Claude analysiert und bereitet eine Korrektur zur Freigabe vor.", open.map((it) => it.title + (it.ackAt ? " – " + (it.ack ? it.ack.text : "") : "")), "more");
}
incState().catch(() => {});
