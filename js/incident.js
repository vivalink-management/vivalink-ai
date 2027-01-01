/* Phase 3, Schritt 5 (ab 2.16): Schwere technische Störungen früh erkennen und an Claude weitergeben – kostenlos, über das
   vorhandene Aufgaben-Postfach (Worker unverändert). Eine geplante Claude-Aufgabe prüft (ab 2.44 viermal täglich), ob eine Meldung
   vorliegt, analysiert sie, behebt sie auf einem eigenen Zweig mit Tests und meldet zurück („stoerung“). Nie Merge, nie
   Veröffentlichung, keine Änderungen an produktiven Systemen.
   Schutz vor Wiederholung, Schleifen und Verbrauch:
   - nur dauerhafte Störungen (zweimal gesehen, mindestens 30 Minuten auseinander) bzw. gehäufte Laufzeitfehler (≥ 3 in 24 h)
   - je Störung höchstens eine Meldung in 7 Tagen; nach Rückmeldung von Claude erst wieder, wenn sie danach erneut auftritt
     (frühestens nach 24 h)
   - insgesamt höchstens 3 Meldungen je 7 Tage und eine je 6 Stunden
   - ab 2.47: vorher eigene Reparaturverfahren und KI-Analyse (eigener Worker, kostenloses Kontingent, höchstens 3 je Tag);
     Claude nur, wenn beides nicht reicht, und nie, wenn der Gründer die Claude-Anbindung abgeschaltet hat
   - Meldungen enthalten nur technische Angaben (Fehlercode, gekürzte Meldung, Version),
     keine Unternehmensdaten; Fehlermeldungen sind bereits beim Protokollieren bereinigt (redact). */
const INC_LIM = { persistMs: 30 * 60e3, repeatMs: 7 * 864e5, afterAckMs: 864e5, maxWeek: 3, gapMs: 6 * 3600e3, ruheMs: 30 * 60e3, unbestaetigtMs: 30 * 864e5 };
const INC_CRIT = /^(storage\.(save|load|corrupt|probe)|migration\.safety|sync\.(merge|intern|selbsttest|groesse)|render|undo\.snapshot|repair\.fehlschlag|lauf\.fehler)$/;
const INC_BURST = /^(js\.(error|promise)|cycle|csp|kpi\.reject|aktion\.fehler)$/;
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
  for (const e of L) {
    // ab 2.47: Einträge vor einer durch Funktionsprüfung bestätigten internen Reparatur zählen nicht mehr (sonst gälte der
    // behobene Fehler noch 24 Stunden lang als „anhaltend“); tritt er danach erneut auf, wird er wieder erkannt
    const rep = INC && INC.items["err:" + e.code] && INC.items["err:" + e.code].repariertAt;
    if (rep && e.at <= rep) continue;
    (by[e.code] = by[e.code] || { n: 0, msg: e.msg }), (by[e.code].n += e.n || 1), (by[e.code].msg = e.msg);
  }
  for (const [code, x] of Object.entries(by)) {
    if (code === "repair.fehlschlag") out.push({ key: "err:" + code, burst: true, title: "Automatische Reparatur mehrfach erfolglos", detail: str(x.msg, 200) });
    else if (INC_CRIT.test(code)) out.push({ key: "err:" + code, burst: x.n >= 2, title: "Fehler „" + code + "“", detail: str(x.msg, 200) + (x.n > 1 ? " (" + x.n + "× in 24 h)" : "") });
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
    if (!it) it = st.items[f.key] = { key: f.key, first: now, seen: 0, sentAt: 0, ackAt: 0, ack: null, id: incId(f.key, now), version: APP_VERSION, versuche: [] };
    if (!it.seen) it.first = now;
    // ab 2.46: wiederkehrend = erneut aufgetreten, nachdem eine Korrektur gemeldet oder die Behebung bestätigt war
    if (!it.seen && (it.resolvedAt || (it.ack && it.ack.stufe === "korrektur" && it.versionGemeldet && it.versionGemeldet !== APP_VERSION && it.last && now - it.last >= INC_LIM.ruheMs))) {
      it.wiederkehrend = (it.wiederkehrend || 0) + 1;
      if (it.resolvedAt) (it.versuche = it.versuche || []).push({ id: it.id, at: it.resolvedAt, stufe: "behoben, aber erneut aufgetreten", text: it.bestaetigt || "" });
    }
    if (!it.intern && INC_INTERN[f.key]) it.intern = INC_INTERN[f.key];
    it.last = now;
    it.seen++;
    it.title = f.title;
    it.detail = f.detail;
    delete it.resolvedAt;
    const persistent = f.burst || (it.seen >= 2 && now - it.first >= INC_LIM.persistMs);
    // ab 2.46: unvollständige Rückmeldung → gezielter Folgeauftrag schon nach 6 Std. (wenn der Fehler weiter besteht)
    const folge = it.ack && it.ack.stufe === "unvollstaendig" && it.last > it.ackAt && now - it.ackAt >= INC_LIM.gapMs;
    const fresh = !it.sentAt || folge || (it.ackAt ? now - it.ackAt >= INC_LIM.afterAckMs && it.last > it.ackAt && now - it.sentAt >= INC_LIM.afterAckMs : now - it.sentAt >= INC_LIM.repeatMs);
    if (persistent && fresh) due.push(it);
  }
  // nicht mehr gesehen: Zählung beginnt neu (nur aufeinanderfolgende Beobachtungen gelten als anhaltend).
  // Ab 2.27 (Vorgabe des Gründers): als behoben gilt eine Störung NUR, wenn eine Funktionsprüfung es bestätigt – das bloße
  // Alter genügt nicht. Ohne passende Prüfung bleibt sie „nicht mehr beobachtet, Behebung unbestätigt“ und verschwindet
  // erst nach 30 Tagen ohne erneutes Auftreten aus der Liste (protokolliert, ausdrücklich ohne Behebungsvermerk).
  for (const it of Object.values(st.items)) {
    const da = found.some((f) => f.key === it.key);
    if (!da) it.seen = 0;
    if (!da && !it.resolvedAt && now - (it.last || 0) >= INC_LIM.ruheMs) {
      const wie = await incidentPruefung(it, now).catch(() => null);
      if (wie) {
        it.resolvedAt = now;
        it.bestaetigt = wie;
        logEvent("info", "incident.behoben", it.key + ": " + wie);
      }
    }
    if (it.resolvedAt && now - it.resolvedAt > 7 * 864e5) delete st.items[it.key];
    else if (!it.resolvedAt && !da && now - (it.last || 0) > INC_LIM.unbestaetigtMs) {
      logEvent("info", "incident.abgelaufen", it.key + ": 30 Tage nicht aufgetreten, Behebung nie bestätigt – aus der Liste entfernt");
      delete st.items[it.key];
    }
  }
  // ab 2.47: zuerst selbst reparieren (sichere Verfahren, Wirkung per Funktionsprüfung bestätigt, Schleifenschutz),
  // dann der eigene KI-Worker (Analyse, nur technische Angaben) – Claude erst, wenn beides nachweislich nicht reicht
  const repariert = [];
  for (const f of found) {
    const it = st.items[f.key];
    if (!it || it.resolvedAt || !(f.burst || it.seen >= 2 || due.includes(it))) continue;
    const r = await incidentReparieren(it, now).catch((e) => ({ ok: false, wie: "Verfahren abgebrochen: " + str(e && e.message, 80) }));
    if (r && r.ok) repariert.push(it);
  }
  for (let i = due.length - 1; i >= 0; i--) if (due[i].resolvedAt || incidentReparaturOffen(due[i], now)) due.splice(i, 1);
  const claudeAus = await claudeAbgeschaltet();
  for (const it of due) await incidentKiAnalyse(it, now).catch(() => null);
  // ab 2.48: zusätzlich an den eigenen Korrekturablauf (GitHub Actions) melden – nur wenn der Gründer ihn freigegeben hat
  for (const it of due) await incidentTechnikMelden(it, now).catch(() => null);
  st.sent = (st.sent || []).filter((t) => now - t < 7 * 864e5);
  const room = Math.max(0, INC_LIM.maxWeek - st.sent.length);
  const gapOk = !st.sent.length || now - st.sent.reduce((a, b) => Math.max(a, b), 0) >= INC_LIM.gapMs;
  const go = gapOk && !claudeAus ? due.slice(0, Math.min(1, room)) : [];
  for (const it of go) {
    // ab 2.46: bisherigen Versuch festhalten (Folgeauftrag nennt ihn; derselbe Auftrag wird nie einfach wiederholt)
    if (it.sentAt) (it.versuche = it.versuche || []).push({ id: it.id, at: it.sentAt, stufe: it.ack ? it.ack.stufe || (it.ack.ok ? "korrektur" : "extern") : "ohne Rückmeldung", text: it.ack ? str(it.ack.text, 200) : "" });
    it.versuche = (it.versuche || []).slice(-5);
    it.sentAt = now;
    it.ack = null;
    it.ackAt = 0;
    // ab 2.46.1: Folgeauftrag am selben Tag bekam sonst dieselbe Kennung wie der erste (Kennung nur aus Tag + Fehlercode) –
    // Claude hätte ihn am vorhandenen Zweig für „bereits in Bearbeitung“ gehalten. Jeder Auftrag erhält eine eigene Kennung.
    const frueher = new Set((it.versuche || []).map((v) => v.id));
    let nid = incId(it.key, now);
    for (let n = 2; frueher.has(nid); n++) nid = incId(it.key, now) + "f" + n;
    it.id = nid;
    st.sent.push(now);
  }
  await incSave();
  return { found, sent: go, held: due.length - go.length, repariert, claudeAus };
}
/* Funktionsprüfung je Störungsart (ab 2.27). Liefert, WIE die Behebung bestätigt wurde, oder null, wenn sie nicht
   bestätigt werden kann (dann gilt die Störung nicht als behoben). Nur lesende bzw. ungefährliche Prüfungen; ändert keine
   Unternehmensdaten. */
async function incidentPruefung(it, now = Date.now()) {
  const k = it.key,
    seit = it.last || 0;
  if (k === "sync" || /^err:sync\./.test(k)) {
    const c = typeof SYNC_STATE !== "undefined" ? SYNC_STATE : null;
    return c && c.last > seit && !c.error ? "Synchronisierung danach erfolgreich" : null;
  }
  if (/^err:(storage\.|migration\.safety|undo\.snapshot)/.test(k)) {
    const p = { t: now, r: Math.random() };
    const w = await kvPut("probe-stoerung", p),
      r = await kvGet("probe-stoerung");
    return w && r && r.t === p.t && r.r === p.r ? "Schreib- und Lesetest des Gerätespeichers bestanden" : null;
  }
  if (k === "err:render") {
    // Alle Hauptansichten probeweise erzeugen (ohne Anzeige, ohne Änderung)
    for (const f of [vHome, vTasks, vMem, vStudio, vKi, vMore]) f(); // Fehler → Prüfung nicht bestanden
    return "Alle Hauptansichten probeweise fehlerfrei erzeugt";
  }
  if (k === "agent") {
    const st = typeof AGENT !== "undefined" && AGENT.status;
    return st && st.letzterLauf > seit && now - st.letzterLauf < 2 * 3600e3 ? "Hintergrund-Agent hat danach gearbeitet" : null;
  }
  if (k === "kpi") {
    const c = typeof KPI_STATE !== "undefined" ? KPI_STATE : null;
    return c && c.last > seit && !c.fails ? "Kennzahlen danach erfolgreich abgerufen" : null;
  }
  if (k === "err:lauf.fehler") {
    const l = await kvGet("lauf-last").catch(() => null);
    return l && l.at > seit && !(l.fehler > 0) ? "Management-Lauf danach ohne technischen Fehler abgeschlossen (" + (LAUF_ART[l.art] || l.art || "Ergebnis") + ")" : null;
  }
  if (k === "sync-prognose") return typeof syncTrendFinding === "function" && SYNC_STATE && !syncTrendFinding() ? "Speichergrenze nach neuer Prognose nicht mehr absehbar" : null;
  if (k === "err:repair.fehlschlag") {
    const r = typeof REPAIR !== "undefined" && REPAIR.ok;
    return r && r > seit ? "Selbstreparatur danach erfolgreich" : null;
  }
  return null; // z. B. gehäufte Laufzeitfehler: keine eindeutige Funktionsprüfung → nicht automatisch „behoben“
}
/* Datenschutz für Störungsmeldungen (ab 2.27.1, Vorgabe des Gründers): Meldungen an Claude enthalten nur technische
   Angaben. Zusätzlich zur Bereinigung beim Protokollieren (redact) werden hier entfernt: zitierte Inhalte (z. B. Ausschnitte,
   die Browser in Fehlermeldungen übernehmen), Links, IBAN, lange Kennungen/Schlüssel/Tokens und alles nach „Bearer“.
   Übrig bleiben Fehlerart, Fehlercode, gekürzte Meldung ohne Inhalte, Version und Zeitpunkte. */
const incSafe = (t, max = 200) =>
  redact(
    String(t == null ? "" : t)
      .replace(/Bearer\s+\S+/gi, "Bearer [entfernt]")
      .replace(/https?:\/\/\S+/gi, "[Link]")
      .replace(/"[^"]*"|'[^']*'|„[^“"]*[“"]|“[^”"]*[”"]|«[^»]*»|`[^`]*`/g, "[Inhalt entfernt]")
      .replace(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g, "[IBAN]")
      .replace(/[A-Za-z0-9_\-+/=]{20,}/g, "[Kennung]"),
  ).slice(0, max);
/* Offene Meldungen für das Postfach (an Claude gesendet, noch ohne Rückmeldung, höchstens 7 Tage alt) */
async function incidentAlarms(now = Date.now()) {
  const st = await incState();
  if (await claudeAbgeschaltet()) return []; // ab 2.47: Claude-Anbindung abgeschaltet → keine Meldungen an Claude
  return Object.values(st.items)
    .filter((it) => it.sentAt && !it.ackAt && now - it.sentAt < 7 * 864e5)
    .map((it) => ({ id: it.id, art: it.key.split(":")[0], titel: redact(it.title).slice(0, 120) /* von der App aus dem Fehlercode erzeugt */, details: incSafe(it.detail), seit: new Date(it.first).toISOString(), gemeldet: new Date(it.sentAt).toISOString(), version: APP_VERSION, analyse: incidentAnalyse(it), auftrag: incidentAuftrag(it) }));
}
/* ab 2.46: vollständiger, reproduzierbarer Reparaturauftrag (§7) – ausschließlich technische Angaben.
   Keine Bildschirmfotos, Chats, Unternehmens- oder Personendaten: Texte stammen aus Fehlercodes und dem Katalog und laufen
   zusätzlich durch incSafe (entfernt zitierte Inhalte, Links, Kennungen). */
const INC_KOMP = { storage: "Gerätespeicher (js/core.js)", migration: "Datenmigration (js/app.js)", sync: "Synchronisierung (js/sync.js)", render: "Anzeige (js/render.js, js/views.js)", undo: "Rückgängig-Punkte (js/diag.js)", repair: "Selbstreparatur (js/diag.js)", lauf: "Management-Lauf (js/lauf.js)", aktion: "Interne Aktionen (js/actions.js)", js: "Laufzeit (Programmfehler)", cycle: "Zyklus (js/autonomy.js)", csp: "Sicherheitsrichtlinie (index.html)", kpi: "Kennzahlen-Abruf (js/kpi.js)", agent: "Hintergrund-Agent (server/)" };
function incidentAuftrag(it) {
  const code = it.key.replace(/^err:/, ""),
    a = incidentAnalyse(it) || {};
  const komp = INC_KOMP[code.split(".")[0]] || INC_KOMP[it.key] || "unbekannt";
  const andere = INC ? Object.values(INC.items).filter((x) => x !== it && !x.resolvedAt && x.last && Math.abs(x.last - (it.last || 0)) < 864e5).map((x) => x.key) : [];
  return {
    fehlerkennung: it.key,
    version: it.version || APP_VERSION,
    versionAktuell: APP_VERSION,
    komponente: komp,
    zeitpunkt: { erstmals: new Date(it.first).toISOString(), zuletzt: new Date(it.last || it.first).toISOString() },
    diagnose: incSafe(it.detail, 300),
    erwartet: code === "lauf.fehler" ? "Lauf endet mit einer der acht Ergebnisarten; jeder Schritt läuft ohne Ausnahme." : "Funktion arbeitet ohne Fehlermeldung „" + code + "“.",
    tatsaechlich: redact(it.title).slice(0, 160) /* von der App aus dem Fehlercode erzeugt */,
    zusammenhang: [a.hinweis || "", andere.length ? "Zeitgleich offen: " + andere.join(", ") : "", it.intern ? "Interne Reparatur bereits versucht: " + it.intern : "", (it.reparaturen || []).length ? "Ausgeführte Reparaturverfahren: " + it.reparaturen.map((v) => (v.ok ? "wirksam" : "ohne Wirkung") + " (" + str(v.wie, 80) + ")").join("; ") : "", it.ki && it.ki.text ? "Analyse des eigenen KI-Workers (ohne Code-Zugriff): " + incSafe(it.ki.text, 400) : ""].filter(Boolean),
    bisherigeVersuche: (it.versuche || []).map((v) => ({ auftrag: v.id, ergebnis: v.stufe, rueckmeldung: incSafe(v.text, 200) })),
    wiederkehrend: !!it.wiederkehrend,
    prioritaet: INC_CRIT.test(code) ? "hoch" : "mittel",
    anforderungen: [it.wiederkehrend ? "Zuerst klären, warum die vorherige Korrektur nicht dauerhaft gewirkt hat; nicht dieselbe Korrektur wiederholen; gemeinsame Ursache auch in anderen Bereichen prüfen." : "Ursache im Code finden und beheben.", "Fehler zuerst mit einem Test nachstellen (schlägt vor der Korrektur fehl).", "Erneute Ausführung darf bereits Erledigtes nicht doppelt ausführen."],
    grenzen: "Nur eigener Zweig claude/stoerung-<id>; nie mergen oder veröffentlichen; keine Worker-Bereitstellung; keine Änderungen an Rork, Kundendatenbank, Webseite, DNS; keine kostenpflichtigen Dienste; keine Unternehmensdaten.",
    regressionstests: ["neuer Test für genau diesen Fehler (Chromium und WebKit, iPhone- und iPad-Größe)", "npm run test:local", "node scripts/check-sensitive.mjs"],
    abschluss: "Rückmeldung „<id>: Ursache …; Zweig claude/stoerung-<id>; Tests: <N> bestanden, 0 fehlgeschlagen; Regressionstest: <Datei>“. Als behoben gilt der Fehler erst, wenn die App nach der Veröffentlichung den ursprünglichen Fehler nicht mehr feststellt (Funktionsprüfung).",
  };
}
/* ab 2.46: Rückmeldung von Claude prüfen (§8) – eine Rückmeldung allein ist kein Beweis für eine Reparatur */
function incidentAckBewerten(text, id, ok) {
  const t = String(text || "");
  const zweig = new RegExp("claude/stoerung-" + id).test(t);
  const tests = /(\d+)\s*(tests?\s*)?bestanden/i.exec(t);
  const rot = /([1-9]\d*)\s*(tests?\s*)?fehlgeschlagen/i.test(t);
  const schonBehoben = /bereits (in main )?behoben|in main bereits behoben|bereits in bearbeitung/i.test(t);
  if (!ok) return { stufe: "extern", fehlt: [] };
  if (schonBehoben) return { stufe: "korrektur", fehlt: [] };
  const fehlt = [!zweig && "Zweig claude/stoerung-" + id, !tests && "Testergebnis (Anzahl bestanden)", rot && "fehlgeschlagene Tests"].filter(Boolean);
  return { stufe: fehlt.length ? "unvollstaendig" : "korrektur", fehlt };
}
/* ab 2.46: Stand im 14-Schritte-Kreislauf (verständlich, ehrlich: „behoben“ nur nach Funktionsprüfung) */
function incidentStufe(it, now = Date.now()) {
  if (it.resolvedAt) return { k: "behoben", t: "✅ Behoben – durch Funktionsprüfung bestätigt" + (it.bestaetigt ? ": " + it.bestaetigt : "") };
  const a = it.ack;
  if (a && a.stufe === "unvollstaendig") return { k: "unvollstaendig", t: "⚠️ Rückmeldung von Claude unvollständig (es fehlt: " + (a.fehlt || []).join(", ") + ") – gezielter Folgeauftrag, falls der Fehler weiter besteht" };
  if (a && a.stufe === "extern") return { k: "extern", t: "🧭 Laut Claude nicht im Code behebbar: " + str(a.text, 160) };
  if (a && a.stufe === "korrektur") return { k: "pruefen", t: APP_VERSION !== (it.versionGemeldet || it.version) ? "🔎 Korrektur veröffentlicht (" + APP_VERSION + ") – Wirkung wird geprüft; behoben erst nach bestandener Funktionsprüfung" : "🔧 Korrektur vorbereitet (Zweig claude/stoerung-" + it.id + ") – wartet auf deine Freigabe der nächsten Version, danach Wirkungsprüfung" };
  if (!a && !it.seen && now - (it.last || 0) >= INC_LIM.ruheMs) return { k: "ruhig", t: "⏸️ seit " + new Date(it.last).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) + " nicht mehr beobachtet – Behebung noch nicht durch eine Funktionsprüfung bestätigt" + (it.sentAt ? " (an Claude gemeldet)" : "") };
  if (it.sentAt && !it.ackAt && CLAUDE_AUS_CACHE) return { k: "claude_aus", t: "⏸️ An Claude gemeldet, Claude-Anbindung inzwischen abgeschaltet – Analyse durch den eigenen KI-Worker" + (it.ki ? " liegt vor" : " folgt, sobald er erreichbar ist") };
  if (it.sentAt) return { k: "claude", t: "📨 Reparaturauftrag an Claude übergeben am " + new Date(it.sentAt).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) + (it.wiederkehrend ? " (wiederkehrend – Folgeauftrag mit bisherigen Versuchen)" : "") };
  const rv = it.reparaturen || [];
  if (rv.length && incidentReparaturOffen(it, now)) return { k: "reparatur", t: "🛠️ Reparaturverfahren „" + INC_REPARATUR[incReparaturKey(it.key)].text + "“ " + rv.length + "× ausgeführt, Wirkung noch nicht bestätigt – nächster Versuch automatisch (höchstens " + INC_REP.max + " in 24 Stunden)" };
  if (rv.length && incReparaturKey(it.key) && !incidentReparaturOffen(it, now) && !it.sentAt) return { k: CLAUDE_AUS_CACHE ? "claude_aus" : "eskalation", t: (CLAUDE_AUS_CACHE ? "🧭 Reparaturverfahren ohne Wirkung, Claude-Anbindung abgeschaltet – " : "🧭 Reparaturverfahren ohne Wirkung – ") + (it.ki ? "Analyse des eigenen KI-Workers liegt vor; " : "") + (CLAUDE_AUS_CACHE ? "eine Korrektur im Code braucht einen Entwickler oder die wieder eingeschaltete Claude-Anbindung" : "Auftrag an Claude, sobald die Meldegrenze es erlaubt") };
  if (it.intern) return { k: "intern", t: "🛠️ Interne Reparatur: " + it.intern };
  return { k: "beobachtet", t: "👀 Erkannt – wird beobachtet (Auftrag nur, wenn der Fehler anhält)" };
}
/* ab 2.46: sichere interne Reparaturen (Schritt 7) – nur, was ohnehin erlaubt ist; sonst Auftrag an Claude */
const INC_INTERN = {
  "err:lauf.fehler": "Der nächste Lauf setzt nur die fehlende Arbeit fort (Wiederholungssperre nach Fehler aufgehoben, Erledigtes wird nicht doppelt ausgeführt).",
  sync: "Synchronisierung wird automatisch erneut versucht (mit Wartezeit).",
  "err:repair.fehlschlag": "Selbstreparatur wird beim nächsten Start erneut versucht.",
};
/* ab 2.46: Kennzahlen des Fehlerkreislaufs (für Diagnosebericht und Claude-Abhängigkeit) */
function incidentZahlen(st = INC) {
  const L = st ? Object.values(st.items) : [];
  const auftraege = L.reduce((n, it) => n + (it.versuche || []).length + (it.sentAt ? 1 : 0), 0);
  return {
    offen: L.filter((it) => !it.resolvedAt).length,
    behoben: L.filter((it) => it.resolvedAt).length,
    internBehoben: L.filter((it) => it.resolvedAt && !it.sentAt).length,
    auftraege,
    geprueft: L.filter((it) => it.ack && it.ack.stufe).length,
    unvollstaendig: L.filter((it) => it.ack && it.ack.stufe === "unvollstaendig").length,
    wiederkehrend: L.filter((it) => it.wiederkehrend).length,
    extern: L.filter((it) => it.ack && it.ack.stufe === "extern").length,
    reparaturen: L.reduce((n, it) => n + (it.reparaturen || []).length, 0),
    reparaturenWirksam: L.reduce((n, it) => n + (it.reparaturen || []).filter((v) => v.ok).length, 0),
    kiAnalysen: L.filter((it) => it.ki && it.ki.text).length,
  };
}
/* Baustein B (ab 2.21): Ursachenanalyse aus dem Katalog (js/ursachen.js) – wahrscheinliche Ursachen, Prüfung,
   Lösungsvorschlag, Risikostufe und Rückweg. Nur technische Angaben; Grundlage für Claudes Korrekturvorschlag. */
function incidentAnalyse(it) {
  if (typeof ursacheFuer !== "function") return null;
  const u = ursacheFuer(it.key);
  const h = typeof ursacheHinweis === "function" ? ursacheHinweis(it.detail) : "";
  return { katalog: u.id, ursache: u.titel, moeglich: u.ursachen.slice(0, 4), pruefung: u.pruefung, vorschlag: u.vorschlag, risiko: u.risiko, freigabe: u.risiko !== "niedrig", rueckweg: u.rueckweg, ...(h ? { hinweis: incSafe(h) } : {}) };
}
/* Rückmeldung der Claude-Aufgabe („stoerung“): Kennung im Text → als bearbeitet vermerken */
async function incidentAck(hb, now = Date.now()) {
  const st = await incState();
  let n = 0;
  for (const it of Object.values(st.items))
    if (it.id && String(hb.summary || "").includes(it.id)) {
      it.ackAt = now;
      it.ack = { ok: hb.ok === true, text: redact(String(hb.summary || "")).slice(0, 300), ...incidentAckBewerten(hb.summary, it.id, hb.ok === true) };
      it.versionGemeldet = APP_VERSION;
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
function incidentHtml(st = INC, now = Date.now()) {
  const L = st ? Object.values(st.items).filter((it) => it.sentAt || it.seen >= 2) : [];
  if (!L.length) return '<p class="mut" id="incList">Keine schweren technischen Störungen erkannt.</p>';
  return '<div id="incList">' + L.sort((a, b) => b.last - a.last).map((it) => `<div class="card"><b>${esc(it.title)}</b><div class="mut">${esc(it.detail || "")}</div>${incidentAnalyseHtml(it)}${it.ki && it.ki.text ? `<div class="mut inc-ki">Analyse des eigenen KI-Workers: ${esc(it.ki.text)}</div>` : ""}<div class="mut inc-stufe">${esc(incidentStufe(it, now).t)}${(it.versuche || []).length ? " · bisherige Versuche: " + it.versuche.length : ""}</div></div>`).join("") + "</div>";
}
function incidentAnalyseHtml(it) {
  const a = incidentAnalyse(it);
  if (!a) return "";
  return `<div class="mut inc-ana">Vermutete Ursache: ${esc(a.moeglich[0])}${a.hinweis ? " · " + esc(a.hinweis) : ""}<br>Vorschlag: ${esc(a.vorschlag)}<br>Risiko: ${esc(a.risiko)}${a.freigabe ? " – Korrektur nur nach deiner Freigabe" : ""} · Rückweg: ${esc(a.rueckweg)}</div>`;
}
function incidentFinding(add) {
  if (!INC) return;
  const open = Object.values(INC.items).filter((it) => it.sentAt && !it.resolvedAt && (!it.ackAt || (it.ack && !it.ack.ok)));
  if (open.length && !CLAUDE_AUS_CACHE) add("sys-inc", "system", 1, "fakt", "Technische Störung an Claude gemeldet", "Du musst nichts tun – Claude analysiert und bereitet eine Korrektur zur Freigabe vor.", open.map((it) => it.title + (it.ackAt ? " – " + (it.ack ? it.ack.text : "") : "")), "more");
}
/* ---------- ab 2.47: Unabhängigkeit von Claude ----------
   Reparaturverfahren: nur sichere, ohnehin erlaubte Schritte (erneut versuchen, erneut speichern, Status neu abrufen) –
   nie Unternehmensdaten ändern, nichts löschen, keine externen Aktionen. Nach jedem Verfahren prüft die bestehende
   Funktionsprüfung (incidentPruefung), ob die Ursache tatsächlich weg ist; nur dann gilt die Störung als behoben.
   Schleifenschutz: höchstens 2 Versuche je Störung in 24 Stunden, mindestens 30 Minuten Abstand; wiederkehrende
   Störungen (2× nach bestätigter Behebung erneut aufgetreten) werden nicht weiter repariert, sondern analysiert und
   gemeldet – dieselbe unwirksame Reparatur wird nie endlos wiederholt. */
const INC_REP = { max: 2, fensterMs: 864e5, abstandMs: 30 * 60e3, wiederkehrendMax: 2 };
const INC_REPARATUR = {
  sync: { text: "Synchronisierung sofort erneut ausführen", netz: true, run: async () => (typeof syncOnce === "function" && typeof syncCfg === "function" && (await syncCfg()) ? syncOnce() : null) },
  storage: { text: "Daten erneut speichern und Gerätespeicher prüfen", run: async () => (typeof save === "function" ? save() : null) },
  kpi: { text: "Kennzahlen sofort erneut abrufen", netz: true, run: async () => (typeof kpiSync === "function" && typeof kpiCfg === "function" && (await kpiCfg()) ? kpiSync() : null) },
  agent: { text: "Status des Hintergrund-Agenten neu abrufen", netz: true, run: async () => (typeof agentRefresh === "function" ? agentRefresh() : null) },
};
function incReparaturKey(key) {
  if (key === "sync" || /^err:sync\.(merge|selbsttest)$/.test(key)) return "sync";
  if (/^err:storage\.(save|probe)$/.test(key)) return "storage";
  if (key === "kpi") return "kpi";
  if (key === "agent") return "agent";
  return null;
}
const incRepVersuche = (it, now) => (it.reparaturen || []).filter((v) => now - v.at < INC_REP.fensterMs);
/* Noch ein Reparaturversuch möglich? (dann wird Claude noch nicht beauftragt) */
function incidentReparaturOffen(it, now = Date.now()) {
  if (!incReparaturKey(it.key) || (it.wiederkehrend || 0) >= INC_REP.wiederkehrendMax) return false;
  if (it.repNichtAnwendbar && now - it.repNichtAnwendbar < INC_REP.fensterMs) return false; // z. B. Synchronisierung nicht eingerichtet
  return incRepVersuche(it, now).filter((v) => !v.ok).length < INC_REP.max;
}
async function incidentReparieren(it, now = Date.now()) {
  const k = incReparaturKey(it.key);
  if (!k || !incidentReparaturOffen(it, now)) return null;
  const V = incRepVersuche(it, now);
  if (V.length && now - V[V.length - 1].at < INC_REP.abstandMs) return null;
  const P = INC_REPARATUR[k];
  if (P.netz && navigator.onLine === false) return null;
  let r = null,
    fehler = null;
  try {
    r = await P.run();
  } catch (e) {
    fehler = str((e && e.message) || "Fehler", 80);
  }
  // Verfahren hier nicht anwendbar (z. B. Synchronisierung oder Agent nicht eingerichtet): kein Versuch, keine Wartezeit
  if (r === null && !fehler) {
    it.repNichtAnwendbar = now;
    return null;
  }
  // Wirkung prüfen: dieselbe Funktionsprüfung wie für „behoben“ (nicht das bloße Ausbleiben eines Fehlers)
  const wie = fehler ? null : await incidentPruefung({ ...it, last: Math.min(it.last || now, now) - 1 }, now).catch(() => null);
  const ok = !!wie && !(r && r.ok === false);
  const v = { at: now, ok, wie: ok ? wie : fehler || (r && r.error ? str(r.error, 80) : "Funktionsprüfung danach nicht bestanden") };
  it.reparaturen = (it.reparaturen || []).concat([v]).slice(-6);
  if (ok) {
    it.resolvedAt = now;
    it.repariertAt = now;
    it.seen = 0;
    it.bestaetigt = "Interne Reparatur „" + P.text + "“ – " + wie;
    logEvent("info", "incident.behoben", it.key + ": " + it.bestaetigt);
  } else logEvent("warn", "incident.reparatur", it.key + ": " + P.text + " – ohne Wirkung (" + v.wie + ")");
  if (typeof logAction === "function") logAction("incident.reparatur", "auto", ok, P.text + ": " + v.wie);
  return v;
}
/* KI-Analyse vor jeder Meldung an Claude: nur technische Angaben (incSafe), höchstens 3 je Tag, je Störung einmal je
   Version und Tag; das Ergebnis ist eine Einschätzung (kein Code-Zugriff) und fließt in Anzeige und Reparaturauftrag ein */
const INC_KI = { maxTag: 3 };
async function incidentKiAnalyse(it, now = Date.now()) {
  if (it.ki && it.ki.version === APP_VERSION && now - it.ki.at < 864e5) return it.ki;
  if (typeof kiReady !== "function" || typeof kiCall !== "function" || !(await kiReady())) return null;
  const st = await incState();
  const tag = new Date(now).toISOString().slice(0, 10);
  if (!st.kiTag || st.kiTag.tag !== tag) st.kiTag = { tag, n: 0 };
  if (st.kiTag.n >= INC_KI.maxTag) return null;
  st.kiTag.n++;
  const a = incidentAnalyse(it) || {};
  const u = [
    "Technische Störung in einer Web-App (PWA, nur auf dem Gerät gespeicherte, verschlüsselt synchronisierte Daten).",
    "Fehlerkennung: " + it.key,
    "Meldung: " + incSafe(it.title, 160),
    "Details: " + incSafe(it.detail, 240),
    "Katalog: " + (a.ursache || "unbekannt") + (a.moeglich ? " – mögliche Ursachen: " + a.moeglich.join("; ") : ""),
    (it.reparaturen || []).length ? "Bereits ausgeführte Reparaturverfahren: " + it.reparaturen.map((v) => (v.ok ? "wirksam" : "ohne Wirkung") + " – " + incSafe(v.wie, 80)).join("; ") : "",
    it.wiederkehrend ? "Wiederkehrend: " + it.wiederkehrend + "× nach Behebung erneut aufgetreten" : "",
    "Gib in höchstens 4 kurzen Sätzen: wahrscheinlichste Ursache, einen sicheren Prüfschritt, ob der Gründer selbst etwas tun kann, und ob eine Code-Korrektur nötig ist. Keine Vermutungen als Fakten, keine Befehle, die Daten löschen.",
  ].filter(Boolean).join("\n");
  try {
    const j = await kiCall("/v1/ki/chat", { messages: [{ role: "system", content: "Du bist der Technik-Analyst der Vivalink Management AI. Du hast keinen Zugriff auf den Code. Antworte auf Deutsch, knapp, ohne Markdown." }, { role: "user", content: u }], laenge: "kurz" }, 20000);
    const t = str(String((j && j.text) || "").replace(/\s+/g, " ").trim(), 600);
    if (!t) return null;
    it.ki = { at: now, version: APP_VERSION, text: t };
    logAction("incident.ki", "auto", true, it.key);
    return it.ki;
  } catch (e) {
    logEvent("warn", "incident.ki", (e && e.message) || "KI nicht erreichbar");
    return null;
  }
}
/* Claude-Anbindung abschalten (Gründer): keine Meldungen und keine Aufträge mehr an Claude; die App und der
   Hintergrund-Agent arbeiten mit eigenen Mitteln weiter. Schränkt nur ein – nie eine neue Berechtigung. */
let CLAUDE_AUS_CACHE = false;
async function claudeAbgeschaltet() {
  const c = (await kvGet("claude-schalter").catch(() => null)) || {};
  CLAUDE_AUS_CACHE = c.aus === true;
  return CLAUDE_AUS_CACHE;
}
async function claudeSchalten(aus) {
  await kvPut("claude-schalter", { aus: !!aus, at: Date.now() });
  CLAUDE_AUS_CACHE = !!aus;
  // Hintergrund-Agent (ab 1.12.0) übernimmt den Schalter; ältere Agenten ignorieren das Feld
  let agent = "nicht eingerichtet";
  if (typeof agentUrl === "function" && agentUrl() && typeof agentCall === "function") {
    try {
      const cur = await agentCall("einstellungen");
      const n = await agentCall("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, claudeAus: !!aus } });
      agent = !!(n && n.einstellungen && n.einstellungen.claudeAus) === !!aus ? "übernommen" : "Agent-Version unterstützt den Schalter noch nicht (ab 1.12.0)";
    } catch (e) {
      agent = "nicht erreichbar – wird beim nächsten Umschalten erneut übertragen";
    }
  }
  logAction("claude.schalter", "gruender", true, (aus ? "Claude-Anbindung abgeschaltet" : "Claude-Anbindung eingeschaltet") + " · Agent: " + agent);
  return { ok: true, aus: !!aus, agent };
}
/* ab 2.48.0: eigener Korrekturablauf und eigene Internetrecherche – Schalter im Hintergrund-Agenten (ab 1.13.0).
   Beide standardmäßig aus; nur der Gründer schaltet (Richtlinienstufe 2). Einschalten erteilt keine GitHub- oder
   Cloudflare-Rechte: Der Korrekturablauf wirkt erst, wenn zusätzlich die Repository-Variable und der Schalter im
   KI-Worker gesetzt sind; er legt höchstens einen Entwurfs-Pull-Request an, nie einen Merge. */
const SELBST = { geladen: false, agent: false, korrekturAktiv: false, rechercheAktiv: false, fehler: "" };
async function selbstLaden() {
  if (typeof agentUrl !== "function" || !agentUrl() || typeof agentCall !== "function") return Object.assign(SELBST, { geladen: true, agent: false, korrekturAktiv: false, rechercheAktiv: false, fehler: "" });
  try {
    const cur = await agentCall("einstellungen");
    const e = (cur && cur.einstellungen) || {};
    Object.assign(SELBST, { geladen: true, agent: true, korrekturAktiv: e.korrekturAktiv === true, rechercheAktiv: e.rechercheAktiv === true, fehler: "" });
  } catch (e) {
    Object.assign(SELBST, { geladen: true, agent: false, fehler: "Hintergrund-Agent nicht erreichbar" });
  }
  return SELBST;
}
async function selbstSchalten(feld, an) {
  if (!["korrekturAktiv", "rechercheAktiv"].includes(feld)) return { ok: false, error: "unbekannter Schalter" };
  if (typeof agentUrl !== "function" || !agentUrl()) return { ok: false, error: "Hintergrund-Agent ist nicht eingerichtet" };
  const cur = await agentCall("einstellungen");
  const n = await agentCall("einstellungen", { ver: cur.ver, neu: { ...cur.einstellungen, [feld]: !!an } });
  const ist = !!(n && n.einstellungen && n.einstellungen[feld]);
  if (ist !== !!an) return { ok: false, error: "Agent-Version unterstützt den Schalter noch nicht (ab 1.13.0)" };
  SELBST[feld] = ist;
  const name = feld === "korrekturAktiv" ? "Eigener Korrekturablauf" : "Eigene Internetrecherche";
  logAction("selbst.schalter", "gruender", true, name + (an ? " eingeschaltet" : " ausgeschaltet"));
  return { ok: true, an: ist, name };
}
/* Störung an die Warteschlange des Korrekturablaufs melden: nur technische, geschwärzte Angaben, je Störung und Version einmal */
async function incidentTechnikMelden(it, now = Date.now()) {
  if (!SELBST.korrekturAktiv || it.technik === APP_VERSION) return null;
  if (typeof agentUrl !== "function" || !agentUrl() || typeof agentCall !== "function") return null;
  const id = String(it.key).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "stoerung";
  const r = await agentCall("technik/melden", { id: id.length < 3 ? "st-" + id : id, fehlerkennung: String(it.key).replace(/[^\w:.\-/]/g, "-").slice(0, 80), komponente: "app", version: APP_VERSION, titel: incSafe(it.title, 160), beschreibung: incSafe(it.detail, 600), tatsaechlich: incSafe(it.title, 300) });
  if (r && r.ok) {
    it.technik = APP_VERSION;
    logAction("incident.technik", "auto", true, it.key + (r.doppelt ? " (bereits vorgemerkt)" : " – für den eigenen Korrekturablauf vorgemerkt"));
  }
  return r;
}
function selbstSchalterHtml() {
  if (!SELBST.agent) return `<div class="card" id="selbstSchalter"><b>Eigene Weiterentwicklung</b><div class="mut">${SELBST.fehler ? esc(SELBST.fehler) + " – " : ""}Korrekturablauf und Internetrecherche brauchen den Hintergrund-Agenten (ab 1.13.0).</div></div>`;
  const z = (feld, an, titel, text) => `<div class="row sp" style="flex-wrap:nowrap;margin:8px 0 0"><b>${titel}: ${an ? "an" : "aus"}</b><button class="s" data-a="auSelbst" data-id="${feld}:${an ? "aus" : "an"}">${an ? "Ausschalten" : "Einschalten"}</button></div><div class="mut">${text}</div>`;
  return `<div class="card" id="selbstSchalter"><b>Eigene Weiterentwicklung (ohne Claude)</b>${z("korrekturAktiv", SELBST.korrekturAktiv, "Korrekturablauf", "Störungen werden für einen geschützten GitHub-Ablauf vorgemerkt: Der eigene KI-Worker analysiert, entwickelt eine Korrektur, testet sie isoliert und legt höchstens einen Entwurfs-Pull-Request an – nie ein Merge, nie eine Veröffentlichung. Wirkt erst, wenn zusätzlich die Repository-Variable und der Schalter im KI-Worker gesetzt sind (deine Freigabe).")}${z("rechercheAktiv", SELBST.rechercheAktiv, "Internetrecherche", "Für Orts- und Marktfragen ruft der Agent kostenlose amtliche bzw. offene Quellen ab (Wikidata, Eurostat, EZB, OpenStreetMap). Übermittelt wird nur der öffentliche Ortsname bzw. die Koordinaten der Abfrage, keine Personen- oder Unternehmensdaten. Jede Aussage ist als Fakt, Annahme, Prognose oder nicht überprüfbar gekennzeichnet.")}</div>${rechercheFunktionspruefungHtml()}`;
}
/* ab 2.64 (§7): Funktionsprüfung der eigenen Internetrecherche nach der Bereitstellung – Schritt für Schritt, nur aus
   vorhandenen Daten (Agent-Einstellung, gemeinsames Wissen, eigene Entscheidungen); ruft nichts ab und erfindet nichts.
   Status je Schritt: ok | offen (noch nicht eingetreten) | fehler (eingetreten, aber falsch). */
const RF_NUTZUNG = Object.freeze({ wirtschaftslage: "finanz", meetup_ort: "ort", startregion_markteinfuehrung: "nutzer" });
function rechercheFunktionspruefung(T = S, now = Date.now()) {
  const P = [];
  const add = (k, status, t) => P.push({ k, status, t });
  if (typeof SELBST === "undefined" || !SELBST.geladen) return { gesamt: "offen", schritte: [{ k: "agent", status: "offen", t: "Agent-Stand noch nicht geladen" }] };
  add("agent", SELBST.agent ? "ok" : "fehler", SELBST.agent ? "Hintergrund-Agent erreichbar" : "Hintergrund-Agent nicht erreichbar" + (SELBST.fehler ? " (" + SELBST.fehler + ")" : ""));
  add("schalter", SELBST.rechercheAktiv ? "ok" : "offen", SELBST.rechercheAktiv ? "Internetrecherche eingeschaltet" : "Internetrecherche ausgeschaltet – Einschalten ist deine Entscheidung");
  const W = (typeof AUF_WISSEN !== "undefined" && AUF_WISSEN && AUF_WISSEN.liste) || [];
  const R = W.filter((w) => w.quelle === "recherche");
  if (!R.length) {
    add("ergebnis", "offen", "Noch kein Ergebnis der eigenen Recherche – es entsteht nur bei konkretem Bedarf (Finanzziel oder -frist, Meetup ohne Ort, Markteinführung) beim nächsten Lauf des Agenten.");
  } else {
    add("ergebnis", "ok", R.length + " Ergebnis(se) der eigenen Recherche: " + [...new Set(R.map((w) => (typeof WISSEN_NAME !== "undefined" && WISSEN_NAME[w.art]) || w.art))].join(", "));
    const ohne = R.filter((w) => !(w.quellen || []).some((q) => /^https:\/\//.test(q)) || !(w.befunde || []).length || !(w.befunde || []).every((b) => /\{[^}]*·[^}]*\}|\[[^\]]*·[^\]]*\]/.test(b)));
    add("kennzeichnung", ohne.length ? "fehler" : "ok", ohne.length ? ohne.length + " Ergebnis(se) ohne vollständige Kennzeichnung (Quelle, Sicherheit, Stand) – nicht als Beleg verwenden" : "Jede Angabe mit Quelle, Sicherheit und Stand gekennzeichnet");
    const alt = R.filter((w) => now - (Number(w.at) || 0) > (typeof WISSEN_FRISCH_MS !== "undefined" ? WISSEN_FRISCH_MS : 30 * 864e5));
    const luecke = R.filter((w) => (w.unvollstaendig || []).length || (w.dauerhaftOhne || []).length);
    add("aktuell", alt.length || luecke.length ? "offen" : "ok", alt.length || luecke.length ? [alt.length ? alt.length + " älter als 30 Tage" : "", luecke.length ? luecke.length + " unvollständig (Quelle vorübergehend nicht erreichbar, wird nachgeholt)" : ""].filter(Boolean).join("; ") : "Aktuell und vollständig");
    const D = typeof decLive === "function" ? decLive(T) : [];
    const nutz = R.map((w) => {
      const art = RF_NUTZUNG[w.art];
      const n = art && typeof decWissenArt === "function" ? D.filter((d) => d.status === "offen" && decWissenArt(d) === art).length : 0;
      const orte = [w.art === "wirtschaftslage" ? "Finanzen" : "", n ? n + " offene Entscheidung(en)" : "", art ? "Arbeitspakete" : ""].filter(Boolean);
      return { name: (typeof WISSEN_NAME !== "undefined" && WISSEN_NAME[w.art]) || w.art, orte };
    });
    const ungenutzt = nutz.filter((x) => !x.orte.length);
    add("nutzung", ungenutzt.length ? "fehler" : "ok", ungenutzt.length ? "Ohne Verwendung: " + ungenutzt.map((x) => x.name).join(", ") : "Verwendet in: " + nutz.map((x) => x.name + " → " + x.orte.join(", ")).join("; "));
  }
  const gesamt = P.some((x) => x.status === "fehler") ? "fehler" : P.every((x) => x.status === "ok") ? "bestanden" : "offen";
  return { gesamt, schritte: P };
}
function rechercheFunktionspruefungHtml() {
  const F = rechercheFunktionspruefung();
  const sym = { ok: "✓", offen: "○", fehler: "✗" };
  const titel = { bestanden: "bestanden", offen: "noch nicht vollständig", fehler: "Fehler gefunden" }[F.gesamt];
  return `<details class="card" id="rechercheCheck"><summary><b>Funktionsprüfung Internetrecherche: ${titel}</b></summary><ul class="rf-liste" style="list-style:none;padding-left:0;margin:6px 0 0">${F.schritte.map((x) => `<li data-rf="${x.k}" data-st="${x.status}">${sym[x.status]} ${esc(x.t)}</li>`).join("")}</ul><div class="mut">Nur Anzeige aus vorhandenen Daten – ruft keine Quelle ab. Übermittelt werden ausschließlich öffentliche Suchbegriffe an Wikidata, Eurostat, EZB und OpenStreetMap.</div></details>`;
}
/* Ehrlicher Stand der geplanten Claude-Aufgabe: ohne GitHub-Schreibzugang kann sie Korrekturen nur lokal vorbereiten */
const CLAUDE_ROUTINE_SCHREIBZUGANG = false;
function claudeSchalterHtml() {
  return `<div class="card" id="claudeSchalter"><div class="row sp" style="flex-wrap:nowrap;margin:0"><b>Claude-Anbindung: ${CLAUDE_AUS_CACHE ? "abgeschaltet" : "an (Übergangslösung)"}</b><button class="s" data-a="auClaude" data-id="${CLAUDE_AUS_CACHE ? "an" : "aus"}">${CLAUDE_AUS_CACHE ? "Einschalten" : "Abschalten"}</button></div><div class="mut">${CLAUDE_AUS_CACHE ? "Keine Meldungen und keine Aufträge an Claude. Störungen repariert die App selbst, soweit sicher möglich; unbekannte Fehler analysiert der eigene KI-Worker. Eine Korrektur im Programmcode ist ohne Claude nicht automatisch möglich." : "Claude wird nur noch genutzt, wenn eigene Reparaturverfahren und der eigene KI-Worker nachweislich nicht reichen. Abschalten ist jederzeit möglich und rückgängig zu machen."}</div>${CLAUDE_ROUTINE_SCHREIBZUGANG ? "" : `<div class="mut" id="claudeRoutineStand"><b>Eingeschränkt:</b> Die geplante Claude-Aufgabe hat zurzeit keinen GitHub-Schreibzugang. Sie kann Störungen prüfen und eine Korrektur nur lokal vorbereiten, aber weder einen Zweig übertragen noch einen Pull Request anlegen.</div>`}</div>`;
}
incState().catch(() => {});
claudeAbgeschaltet().catch(() => {});
