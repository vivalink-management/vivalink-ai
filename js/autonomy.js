/* Autonomie: Zyklus (erfassen → analysieren → Aufgaben → Maßnahmen → Entwürfe → Freigaben → ausführen → prüfen),
   widerrufbare Berechtigungen und der Aufgaben-Kanal für geplante KI-Aufgaben.
   Grundsätze: Stufe 3 nie automatisch. Stufe 2 automatisch nur mit einer aktiven, befristeten, begrenzten Berechtigung,
   die der Gründer erteilt und jederzeit widerrufen kann. Jede Handlung steht im Aktionsprotokoll. */

/* ---------- Berechtigungen ---------- */
/* Entscheidung des Gründers (03.12.2026): Freigaben erfolgen ausschließlich durch ihn persönlich. Es gibt derzeit keine
   Handlung, die automatisch erlaubt werden kann; „Beiträge automatisch freigeben“ ist entfernt. Ältere Berechtigungen
   bleiben sichtbar und widerrufbar, wirken aber nie (grantAllows). Eine neue erteilbare Handlung braucht eine Entscheidung
   des Gründers, eine neue Version und Tests. */
/* ab 2.44 (Auftrag des Gründers 14.12.2026): Kategorie-Freigaben. Jede Kategorie deckt genau benannte, vorbereitete
   interne Lösungen ab (fids = Hinweis-Kennungen aus lsgVorbereitet) – nie Veröffentlichen, Senden, Zahlen, Verträge oder
   Strategie. Alle sind aus, bis der Gründer sie einzeln einschaltet; befristet (höchstens 3 Monate), begrenzt, widerrufbar.
   Eine Kategorie schließt keine weitere ein: der Management-Lauf prüft je Hinweis genau die passende Kategorie. */
const GRANTABLE = Object.freeze({
  "kat.fristen": Object.freeze({
    n: "Fristen und Prioritäten ordnen",
    fids: Object.freeze(["t-od", "t-hn", "t-focus", "t-wk"]),
    tut: "Neue Fristen für überfällige Aufgaben und für wichtige Aufgaben ohne Frist (höchstens 2 je Werktag, Abhängigkeiten beachtet); bei mehr als 3 hohen Aufgaben werden die übrigen auf „mittel“ gesetzt.",
    spart: "Das Umplanen überfälliger Aufgaben und das Bestätigen jeder Fristen-Lösung im Management-Lauf.",
    risiko: "Eine neue Frist passt nicht zu deinem Kalender. Möglicherweise erledigte, doppelte oder blockierte Aufgaben werden nicht verschoben, sondern dir zur Prüfung genannt.",
    rueck: "Rückgängig-Punkt vor jeder Übernahme; Fristen und Prioritäten bleiben jederzeit änderbar.",
    nie: "Keine Aufgabe wird gelöscht, als erledigt markiert oder neu angelegt; nichts mit Außenwirkung.",
  }),
  "kat.wissen": Object.freeze({
    n: "Gedächtnis und Markenprofil aus bestätigten Einträgen ergänzen",
    fids: Object.freeze(["g-leer", "kx-region"]),
    tut: "Leere Gedächtniseinträge bekommen den Inhalt eines passenden bestätigten Eintrags (Status danach „Einschätzung“); eine fehlende Region im Markenprofil wird aus bestätigten Angaben eingetragen.",
    spart: "Das Abschreiben bereits bestätigter Angaben in leere Einträge.",
    risiko: "Der übernommene Eintrag passt nur teilweise. Er bleibt deshalb „Einschätzung“, bis du ihn bestätigst.",
    rueck: "Rückgängig-Punkt vor jeder Übernahme; der Eintrag ist jederzeit änderbar.",
    nie: "Keine Bestätigung in deinem Namen. Zielvorschläge der App ohne bestätigte Grundlage übernimmt sie nie selbst.",
  }),
  "kat.widerspruch": Object.freeze({
    n: "Veraltete Gedächtnis-Dubletten ersetzen",
    fids: Object.freeze(["g-wid"]),
    tut: "Bei zwei Einträgen mit gleicher Überschrift und widersprüchlichem Inhalt gilt der neuere; der ältere wird als ersetzt markiert.",
    spart: "Das Aufräumen doppelter, überholter Gedächtniseinträge.",
    risiko: "Der neuere Eintrag ist nicht der richtige. Widersprüche bei unterschiedlichen Überschriften löst weiterhin nur du.",
    rueck: "Der ältere Eintrag bleibt im Verlauf erhalten; Rückgängig-Punkt vor jeder Übernahme.",
    nie: "Nichts wird gelöscht; keine Entscheidung, welche von zwei verschiedenen Angaben gilt.",
  }),
  "kat.entwuerfe": Object.freeze({
    n: "Unveröffentlichte Instagram-Entwürfe aufräumen",
    fids: Object.freeze(["ig-alt", "kx-rb"]),
    tut: "Abgelaufene zeitgebundene, doppelte und unbelegte Entwürfe archivieren (Inhalt bleibt erhalten), überarbeitungsbedürftige markieren, zeitlose auf freie Termine legen.",
    spart: "Das Aufräumen veralteter Entwürfe im Insta-Bereich.",
    risiko: "Ein archivierter Entwurf wäre noch nützlich gewesen – er bleibt erhalten und lässt sich wiederherstellen.",
    rueck: "Rückgängig-Punkt vor jeder Übernahme; archivierte Entwürfe bleiben gespeichert.",
    nie: "Kein Freigeben, kein Veröffentlichen, kein Senden – Freigaben bleiben ausschließlich bei dir.",
  }),
  /* ab 2.67 (Freigabe des Gründers 31.12.2026): Arbeitspakete ohne Außenwirkung vollständig selbst bearbeiten. Feste Grenzen
     (nur mit seiner Zustimmung erweiterbar): höchstens 2 je Woche, höchstens 30 Tage gültig, standardmäßig aus. Übernimmt nur
     Pakete ohne Außenwirkung, ohne Finanzbezug, ohne offene Recherche und ohne bereits unwirksame Maßnahme (js/arbeit.js
     apAutoPruefung); sonst wartet sie und bereitet die Entscheidung vor. Keine Hinweis-Kennungen (fids): der Lauf ruft
     paketeAuto direkt auf. */
  "kat.pakete": Object.freeze({
    n: "Arbeitspakete ohne Außenwirkung übernehmen",
    fids: Object.freeze([]),
    maxAnzahl: 2,
    maxTage: 30,
    tut: "Bearbeitet ein fertig vorbereitetes Arbeitspaket vollständig: legt die empfohlene Maßnahme mit Frist und Erfolgskontrolle an, speichert das Arbeitsergebnis (Analyse, Plan oder Briefing) an der Maßnahme, legt die Entscheidungsvorlage an und prüft danach, ob alles gespeichert ist. Jeder Schritt steht im Aktionsprotokoll.",
    spart: "Das Anstoßen jedes einzelnen Arbeitspakets – du prüfst nur noch das Ergebnis und entscheidest.",
    risiko: "Eine Maßnahme ist falsch priorisiert und füllt deine Aufgabenliste. Sie bleibt eine interne Aufgabe und lässt sich rückgängig machen.",
    rueck: "Rückgängig-Punkt vor jedem Paket; angelegte Maßnahmen und Vorlagen sind jederzeit änderbar oder löschbar.",
    nie: "Keine Außenwirkung (Beiträge, E-Mails, Veröffentlichung), keine Ausgaben, Finanzbuchungen oder Verträge, keine Pakete mit offener Recherche oder bereits unwirksamer Maßnahme, keine neuen Berechtigungen. Höchstens 2 je Woche, höchstens 30 Tage.",
  }),
});
/* Was ohne Freigabe schon automatisch läuft (nur zur Anzeige – keine Berechtigung) und was nie freigebbar ist */
const KAT_SCHON_AUTO = ["Eindeutige Datenfehler beheben (mit Rückgängig-Punkt)", "Interne Analysen, Lagebild und Lösungsvorbereitung", "Rechercheaufträge an Claude über das Aufgaben-Postfach (ohne Doppelaufträge)", "Hinweise mit vorhandenen Aufgaben verknüpfen"];
const KAT_NIE = "Veröffentlichen, E-Mails, Direktnachrichten, Zahlungen, Erstattungen, Verträge, strategische Entscheidungen, Änderungen an Kunden-App, Kundendatenbank, Webseite oder Rork – dafür gibt es keine Kategorie.";
/* Kategorie, die genau diesen Hinweis abdeckt (oder null) */
const katFuer = (fid) => Object.keys(GRANTABLE).find((k) => GRANTABLE[k].fids.includes(fid)) || null;
/* Berechtigungen aus älteren Versionen (z. B. „automatisch veröffentlichen“) bleiben sichtbar und widerrufbar, wirken aber nie (mayRun) */
const grantName = (a) => (GRANTABLE[a] ? GRANTABLE[a].n : "Nicht mehr zulässig: " + (POLICY[a] ? POLICY[a].n : a));
const liveGrants = (T = S) => (T.grants || []).filter((g) => !g.revokedAt && (!g.until || g.until >= today()));
const activeGrant = (name, T = S) => liveGrants(T).find((g) => g.action === name) || null;
function grantUsed(g) {
  const since = g.per === "tag" ? new Date(today() + "T00:00").getTime() : Date.now() - 7 * 864e5;
  return ACTIONS.filter((a) => a.ok && a.by === "auto" && a.at >= since && a.grant === g.id).length + (GRANT_PENDING[g.id] || 0);
}
/* Wird von mayRun für Stufe-2-Handlungen ohne Gründer aufgerufen */
function grantAllows(name) {
  if (!GRANTABLE[name]) return { ok: false, why: "Stufe 2: nur durch dich – automatische Berechtigungen sind abgeschaltet" };
  const g = activeGrant(name);
  if (!g) return { ok: false, why: "Stufe 2: braucht deine Freigabe (keine aktive Berechtigung)" };
  // ab 2.67: feste Grenzen je Kategorie gelten auch für eine (z. B. per Synchronisierung) veränderte Berechtigung
  const K = GRANTABLE[name];
  const max = K.maxAnzahl ? Math.min(g.max, K.maxAnzahl) : g.max;
  if (K.maxTage && g.until > addDays(new Date(g.createdAt || Date.now()).toISOString().slice(0, 10), K.maxTage)) return { ok: false, why: "Berechtigung länger als " + K.maxTage + " Tage gültig – bitte neu erteilen" };
  if (K.maxAnzahl && g.per !== "woche") return { ok: false, why: "Diese Kategorie gilt nur pro Woche – bitte neu erteilen" };
  if (grantUsed(g) >= max) return { ok: false, why: `Berechtigung ausgeschöpft (${max} pro ${g.per === "tag" ? "Tag" : "Woche"})` };
  return { ok: true, g };
}
function addGrant(action, until, max, per = "woche", T = S) {
  if (!GRANTABLE[action]) return { ok: false, error: "Diese Handlung kann nicht automatisch erlaubt werden" };
  if (!DATE_RE.test(until || "") || until < today()) return { ok: false, error: "Bitte ein Ablaufdatum in der Zukunft wählen" };
  if (until > addDays(today(), 92)) return { ok: false, error: "Höchstens 3 Monate – danach bewusst verlängern" };
  const K = GRANTABLE[action];
  if (K.maxTage && until > addDays(today(), K.maxTage)) return { ok: false, error: "Höchstens " + K.maxTage + " Tage – danach bewusst verlängern" };
  if (K.maxAnzahl) (max = Math.min(Number(max) || 1, K.maxAnzahl)), (per = "woche");
  for (const g of liveGrants(T).filter((x) => x.action === action)) (g.revokedAt = Date.now()), touch(g); // ersetzt eine bestehende
  const g = { id: uid(), action, until, max: Math.max(1, Math.min(50, Math.round(Number(max) || 1))), per: per === "tag" ? "tag" : "woche", note: "", createdAt: Date.now(), revokedAt: null };
  touch(g);
  T.grants.push(g);
  return { ok: true, g, detail: `${GRANTABLE[action].n} bis ${fmt(until)}, max. ${g.max}/${g.per}` };
}
function revokeGrant(id, T = S) {
  const g = (T.grants || []).find((x) => x.id === id);
  if (!g || g.revokedAt) return { ok: false, error: "Nicht aktiv" };
  g.revokedAt = Date.now();
  touch(g);
  return { ok: true, detail: "Widerrufen: " + grantName(g.action) };
}
/* Vorschlag an den Gründer (unter „Entscheidungen für dich“), wenn er oft dasselbe manuell freigibt */
function pendingGrants() {
  return []; // keine Vorschläge für automatische Freigaben (Entscheidung des Gründers 03.12.2026)
}

/* ---------- Zyklus ---------- */
const CYCLE = [
  ["erfassen", "Daten erfassen"],
  ["analysieren", "Analysieren"],
  ["aufgaben", "Aufgaben erkennen"],
  ["massnahmen", "Maßnahmen entwickeln"],
  ["entwuerfe", "Entwürfe erstellen"],
  ["freigaben", "Freigaben einholen"],
  ["ausfuehren", "Freigegebene Instagram-Beiträge (veröffentlichst du)"],
  ["pruefen", "Maßnahmen zur Auswertung fällig"],
  ["lauf", "Management-Lauf: erledigen, vorbereiten, Ergebnis prüfen"],
];
let CYCLE_BUSY = null;
/* Nie zwei Durchläufe gleichzeitig (z. B. Start und Wiederöffnen): der zweite wartet auf den ersten */
async function runCycle(reason = "start", T = S) {
  while (CYCLE_BUSY) await CYCLE_BUSY.catch(() => {});
  CYCLE_BUSY = cycleOnce(reason, T);
  try {
    return await CYCLE_BUSY;
  } finally {
    CYCLE_BUSY = null;
  }
}
async function cycleOnce(reason, T) {
  const rep = { at: Date.now(), reason, steps: [] };
  const step = (k, n, note) => rep.steps.push({ k, n, note });
  const t = today();
  // 1. Daten: lokal, optional Synchronisierung und Verwaltung (je nach Anbindung)
  // Eindeutige Datenfehler selbst beheben (Stufe 1: mit Rückgängig-Punkt und Protokoll)
  const rp = await autoRepair(T);
  const tk = await taskAuto();
  await loadAutoState();
  const kp = typeof kpiAuto === "function" ? await kpiAuto() : null;
  step("erfassen", rp.n || null, [syncUrl() ? "Synchronisierung angebunden" : "Synchronisierung nicht angebunden", KPI_ON() ? "Verwaltung angebunden" : "Kennzahlen manuell", rp.n ? rp.n + " Datenfehler behoben" : null, tk, kp].filter(Boolean).join(" · "));
  // 2. Analyse (Regelmotor)
  const F = findings();
  step("analysieren", F.length, F.filter((f) => f.sev >= 2).length + " davon dringend");
  // 3. Aufgaben
  const td = todayList(T);
  step("aufgaben", td.length, td.length ? "unter „Heute zu tun“" : "nichts Dringendes");
  // 4. Maßnahmen (nur Vorschläge – Start bleibt Stufe 2)
  const ms = F.filter((f) => f.sev >= 1).reduce((n, f) => n + enrich(f).measures.length, 0);
  step("massnahmen", ms, "vorgeschlagen – Start nur nach deiner Freigabe");
  // 5. Entwürfe aus bestätigten Fakten (Stufe 0)
  // nur protokollieren, wenn tatsächlich ein Anlass besteht (kein Protokoll-Rauschen bei jedem Start)
  const d = autoDrafts(T).length
    ? await act("studio.autoDraft", "auto", () => {
        const made = runAutomations(T);
        return { ok: true, made, detail: pl(made.length, "Entwurf", "Entwürfe") };
      })
    : { made: [] };
  // ab 2.62: freie Veröffentlichungstage der nächsten 10 Tage – die eigene KI schreibt dafür nach dem Start im Hintergrund
  const ikB = typeof instaKiBedarf === "function" ? instaKiBedarf(T).length : 0;
  step("entwuerfe", (d.made || []).length, [(d.made || []).map((p) => p.title).join(", ") || "keine neuen Anlässe", ikB ? pl(ikB, "freier Termin", "freie Termine") + " in 10 Tagen – eigene KI schreibt höchstens einmal täglich Entwürfe (falls eingeschaltet)" : null].filter(Boolean).join(" · "));
  // 6. Freigaben: ausschließlich durch dich (keine automatische Freigabe, auch nicht mit älterer Berechtigung)
  const waiting = livePosts(T).filter((p) => p.status === "entwurf" && p.date && p.date >= t).length;
  step("freigaben", 0, waiting + " warten auf deine Freigabe");
  // 7. Ausführen: Veröffentlichen machst du selbst in Instagram → als fällig melden
  const due = livePosts(T).filter((p) => p.status === "freigegeben" && p.date && p.date <= t).length;
  step("ausfuehren", due, due ? "fällig – bitte selbst in Instagram veröffentlichen und hier vermerken" : "nichts fällig");
  // 8. Prüfen: Maßnahmen mit erreichtem Prüftermin
  const rev = T.tasks.filter((x) => x.measure && !x.deleted && !x.measure.outcome && x.measure.checkAt <= t).length;
  step("pruefen", rev, rev ? "Maßnahmen auswerten" : "nichts offen");
  // Wochenbericht einmal je Woche ablegen (die letzten 8)
  const wk = weekKey(t);
  const reps = (await kvGet("reports")) || [];
  if (!reps.some((r) => r.wk === wk)) {
    const w = weeklyReport(T);
    await kvPut("reports", [{ wk, at: Date.now(), text: w.text }, ...reps].slice(0, 8));
  }
  // 9. ab 2.39: Management-Lauf beim Öffnen (höchstens alle 6 Stunden; Not-Aus und Wiederholungsschutz im Lauf selbst)
  if (T === S && typeof laufBeimStart === "function") {
    // ab 2.45: manuell („Jetzt durchlaufen“) und nach neuer Freigabe ohne 6-Stunden-Sperre; Ergebnisart immer sichtbar
    // ab 2.46: Ausnahme unter eigenem Namen – bis 2.45 hieß sie „fehler“, und die (meist leere) Fehlerliste jedes
    // erfolgreichen Laufs landete deshalb im Fehlerzweig: Anzeige „Technisch fehlgeschlagen:“ ohne Text (Praxisfehler 15.12.)
    const L = await laufBeimStart(reason).catch((e) => {
      logEvent("error", "lauf.fehler", "Lauf abgebrochen: " + fehlerText(e));
      return { ausnahme: e || new Error("") };
    });
    const uhr = (ms) => new Date(ms).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    if (L && L.gesperrt) step("lauf", null, LAUF_ART.zeitsperre + ": automatischer Lauf zuletzt um " + uhr(L.last.at) + " (" + (L.last.art ? LAUF_ART[L.last.art] || L.last.art : "ohne Angabe") + "), nächster frühestens " + uhr(L.bis) + " – „Jetzt durchlaufen“ läuft sofort");
    else step("lauf", !L || L.ausnahme || L.wiederholt ? null : L.erledigt.length, laufZeile(L));
  }
  await kvPut("cycle-last", rep);
  return rep;
}

/* ---------- Aufgaben-Postfach für geplante Claude-Aufgaben ----------
   Die App legt einen Auftrag im Postfach „out“ ab:
   - Instagram: freie Termine der nächsten 14 Tage, Regeln, nur öffentliche Fakten
   - Wochenanalyse: Wochenbericht, zusammengefasste Kennzahlen, Aufgaben, Befunde (ohne vertrauliche Einträge, ohne Personendaten)
   Die geplante Claude-Aufgabe holt ihn (scripts/ki-aufgabe.mjs), schreibt Entwürfe, Analyse und Aufgabenvorschläge und
   legt das Ergebnis im Postfach „in“ ab. Die App übernimmt Beiträge nur als Entwürfe, die Analyse als Einschätzung und
   Aufgaben nur als Vorschläge, die du bestätigst.
   Zugang: zufälliges Token (256 Bit). In der App gespeichert; in der Claude-Umgebung als geschützter Netzwerkschlüssel,
   den der Proxy einsetzt – die Claude-Sitzung sieht es nie. Das Token öffnet nur diese beiden Postfächer, nie den Daten-Tresor. */
const TASK_FORMAT = "vivalink-task",
  TASK_RESULT = "vivalink-task-result";
const taskCfg = async () => {
  const c = await kvGet("task-config");
  return c && /^[0-9a-f]{64}$/.test(c.token || "") ? c : null; // ältere Entwurfs-Konfiguration ohne Token wird ignoriert
};
function taskHttp(base, token) {
  const u = (box) => base.replace(/\/$/, "") + "/v1/task/" + box;
  const h = (x) => ({ "x-vl-task-token": token, ...(x || {}) });
  return {
    async get(box) {
      const r = await fetch(u(box), { headers: h(), cache: "no-store" });
      if (r.status === 404) return null;
      if (!r.ok) throw Object.assign(new Error("Server " + r.status), { status: r.status });
      return r.json();
    },
    async put(box, body, expected) {
      const r = await fetch(u(box), { method: "PUT", headers: h({ "content-type": "application/json" }), body: JSON.stringify({ body, expected }) });
      if (r.status === 409) return { conflict: true, ...(await r.json()) };
      if (!r.ok) throw Object.assign(new Error("Server " + r.status), { status: r.status });
      return r.json();
    },
    async del(box) {
      await fetch(u(box), { method: "DELETE", headers: h() });
    },
  };
}
async function taskSetup() {
  const token = hexOfBytes(rnd(32));
  await kvPut("task-config", { token, since: Date.now(), lastOut: 0, lastIn: 0, done: [] });
  return { ok: true, token, detail: "Aufgaben-Postfach eingerichtet" };
}
/* Wochenanalyse-Auftrag aus dem vorhandenen Arbeitsauftrag „Wochenplan“ (ohne vertrauliche Einträge) */
function analysisPrompt() {
  const keep = ai;
  ai = { k: "week", extra: "", compact: false, tasks: true, priv: false, cats: [...TC.week] };
  try {
    return buildPrompt();
  } finally {
    ai = keep;
  }
}
/* Zusatzanleitung für die geplante Wochenanalyse: Vergleich, Trends, Prioritäten, Erfolgskontrolle */
const ANALYSIS_GUIDE = `

ZUSATZ FÜR DIE WÖCHENTLICHE ANALYSE
- Nutze den beigefügten Wochenbericht (analyse.report) und vergleiche mit den früheren Wochenberichten (analyse.previous): Was hat sich verändert, was wiederholt sich?
- Ordne deine Empfehlungen nach Wirkung auf die Ziele (Registrierungen vor Meetup-Anmeldungen vor Bekanntheit) und Aufwand; nenne bei jeder Empfehlung, woran man in 1–2 Wochen den Erfolg erkennt (Kennzahl, Zielwert oder Beobachtung).
- Bewerte laufende Maßnahmen anhand der Erfolgskontrolle nur als zeitlichen Zusammenhang – keine Ursachenbehauptungen.
- Wenn Daten fehlen oder zu wenige Werte vorliegen, sag das ausdrücklich und schlage vor, welche Angabe der Gründer erfassen sollte.`;
function taskPackage(T = S) {
  const pub = { ...T, memory: T.memory.filter((m) => m.cat !== "Geschäftsmodell") };
  const ym = today().slice(0, 7);
  const lim = addDays(today(), 14);
  const used = {}; // Blickwinkel über den Monatswechsel hinweg nicht wiederholen
  const slots = planSlots(ym, pub, used)
    .concat(planSlots(nextMonth(ym), pub, used))
    .filter((s) => s.date <= lim);
  return {
    format: TASK_FORMAT,
    version: 2,
    id: uid(),
    createdAt: new Date().toISOString(),
    studio: { slots, prompt: slots.length ? studioPrompt(ym, pub, slots) : "", answerFormat: PLAN_FORMAT },
    analyse: { report: weeklyReport(T).text, prompt: analysisPrompt() + ANALYSIS_GUIDE, answerFormat: ACT_FORMAT, previous: [] },
  };
}
async function taskPublish(api = null) {
  // ab 2.47: Claude-Anbindung abgeschaltet → keine Aufträge an Claude (Ergebnisse früherer Aufträge können weiter abgeholt werden)
  if (typeof claudeAbgeschaltet === "function" && (await claudeAbgeschaltet())) return { ok: false, error: "Claude-Anbindung abgeschaltet – kein Auftrag an Claude" };
  const c = await taskCfg();
  if (!c) return { ok: false, error: "Aufgaben-Postfach nicht eingerichtet" };
  const A = api || taskHttp(syncUrl(), c.token);
  const pkg = taskPackage();
  pkg.analyse.previous = ((await kvGet("reports")) || []).slice(0, 4).map((r) => r.text);
  pkg.alarme = typeof incidentAlarms === "function" ? await incidentAlarms() : []; // offene Störungsmeldungen (nur technisch)
  // Zuordnung des Hintergrund-Agenten: nur die Prüfsumme des eigenen Tresors (keine Schlüssel, keine Daten)
  const sc = typeof syncCfg === "function" ? await syncCfg() : null;
  if (sc && sc.vid && typeof hexOf === "function") pkg.agentOwner = await hexOf("agent:" + sc.vid);
  for (let i = 0; i < 3; i++) {
    const cur = await A.get("out");
    const r = await A.put("out", JSON.stringify(pkg), cur ? cur.version : 0);
    if (r.conflict) continue;
    c.lastOut = Date.now();
    await kvPut("task-config", c);
    return { ok: true, n: pkg.studio.slots.length, id: pkg.id, detail: "Auftrag bereitgestellt (" + pkg.studio.slots.length + " Termine, Wochenanalyse)" };
  }
  return { ok: false, error: "Postfach belegt – später erneut" };
}
let PROPOSALS = [];
const loadProposals = async () => (PROPOSALS = (await kvGet("proposals")) || []);
/* Ergebnis-Postfach „in“: Liste von Einträgen (Inhalte der Wochenaufgabe, Rückmeldungen der Wartung).
   Jeder Eintrag wird genau einmal verarbeitet; geleert wird atomar (nur wenn seitdem nichts Neues hinzukam). */
const resultEntries = (o) => (o && Array.isArray(o.entries) ? o.entries : o ? [o] : []);
async function recordRun(h) {
  const L = (await kvGet("task-history")) || [];
  if (L.some((x) => x.id === h.id)) return;
  L.unshift(h);
  await kvPut("task-history", L.slice(0, 40));
}
async function taskFetch(api = null) {
  const c = await taskCfg();
  if (!c) return { ok: false, error: "Aufgaben-Postfach nicht eingerichtet" };
  const A = api || taskHttp(syncUrl(), c.token);
  const cur = await A.get("in");
  c.lastCheck = Date.now(); // belegt: Abholung versucht (für die Erkennung ausgebliebener Läufe)
  if (!cur) {
    await kvPut("task-config", c);
    return { ok: true, added: 0, detail: "keine Ergebnisse" };
  }
  let o;
  try {
    o = JSON.parse(cur.body);
  } catch (e) {
    await kvPut("task-config", c);
    return { ok: false, error: "Ergebnis nicht lesbar – nichts übernommen" };
  }
  if (!o || o.format !== TASK_RESULT) return { ok: false, error: "Unbekanntes Ergebnisformat – nichts übernommen" };
  const rep = { added: 0, warned: 0, analysis: false, proposals: 0, heartbeats: 0, entries: 0, acked: 0 };
  for (const e of resultEntries(o)) {
    if (!e || !isId(e.id) || (c.done || []).includes(e.id)) continue;
    rep.entries++;
    const at = Date.parse(e.at) || Date.now();
    if (e.heartbeat && typeof e.heartbeat === "object" && e.heartbeat.kind === "agent") {
      // ab 2.41: Einmal-Kennung der Claude-Aufgabe für den Hintergrund-Agenten (Anmeldung im Claude-Kanal) – kein Lauf,
      // keine Rückmeldung, kein Inhalt; nur als erledigt vermerken
    } else if (e.heartbeat && typeof e.heartbeat === "object") {
      // Rückmeldung einer geplanten Aufgabe (z. B. Wartung): nur Art, Erfolg und kurze Zusammenfassung ohne Unternehmensdaten
      const hb = e.heartbeat;
      if (hb.kind === "stoerung" && typeof incidentAck === "function") rep.acked += await incidentAck(hb);
      await recordRun({ id: e.id, kind: AUTOMATIONS.some((a) => a.id === hb.kind) ? hb.kind : hb.kind === "stoerung" ? "stoerung" : "sonstige", at, received: Date.now(), ok: hb.ok === true, summary: redact(String(hb.summary || "")).slice(0, 300) });
      rep.heartbeats++;
    } else {
      const r1 = { added: 0, warned: 0, analysis: false, proposals: 0 };
      if (e.posts) {
        const r = importPlan(typeof e.posts === "string" ? e.posts : JSON.stringify(e.posts), S, "ki-aufgabe");
        if (r.ok) (r1.added = r.added.length), (r1.warned = r.warned);
        if (r.ok && typeof instaOriginalMerken === "function") await instaOriginalMerken(r.added).catch(() => {}); // ab 2.62: Nachbearbeitung messen
      }
      const an = e.analysis && typeof e.analysis === "object" ? e.analysis : null;
      if (an && typeof an.text === "string" && an.text.trim()) {
        const title = "KI-Wochenanalyse " + fmt(new Date(at).toLocaleDateString("sv-SE"));
        if (!S.memory.some((m) => m.active && m.title === title)) {
          const n = { id: uid(), cat: "Ziele", title, text: an.text.trim().slice(0, 8000), status: "estimate", date: today(), reason: "Geplante Claude-Aufgabe – Einschätzung, bitte prüfen", result: "", private: false, active: true, createdAt: Date.now(), dev: S.dev, src: "ki-aufgabe" };
          touch(n);
          S.memory.push(n);
          r1.analysis = true;
        }
      }
      if (an && an.actions) {
        const pa = parseActions(typeof an.actions === "string" ? an.actions : JSON.stringify(an.actions));
        if (pa.ok && pa.items.length) {
          PROPOSALS = [{ id: e.id, at: Date.now(), items: pa.items }, ...PROPOSALS.filter((p) => p.id !== e.id)].slice(0, 5);
          await kvPut("proposals", PROPOSALS);
          r1.proposals = pa.items.length;
        }
      }
      // Nur belegte Ergebnisse zählen: ein Lauf ohne verwertbaren Inhalt gilt als Problem
      const useful = r1.added || r1.analysis || r1.proposals;
      await recordRun({ id: e.id, kind: "inhalte", at, received: Date.now(), ok: !!useful, summary: useful ? `${r1.added} Entwürfe${r1.warned ? " (" + r1.warned + " mit Prüfhinweis)" : ""}${r1.analysis ? ", Wochenanalyse" : ""}${r1.proposals ? ", " + r1.proposals + " Aufgabenvorschläge" : ""}` : "Ergebnis ohne verwertbaren Inhalt", posts: r1.added, warned: r1.warned, analysis: r1.analysis, proposals: r1.proposals });
      rep.added += r1.added;
      rep.warned += r1.warned;
      rep.analysis = rep.analysis || r1.analysis;
      rep.proposals += r1.proposals;
    }
    c.done = [...(c.done || []), e.id].slice(-80);
  }
  c.lastIn = rep.entries ? Date.now() : c.lastIn;
  await kvPut("task-config", c);
  await save();
  // Atomar leeren: nur wenn das Postfach seit dem Lesen unverändert ist (sonst beim nächsten Mal weiter)
  await A.put("in", JSON.stringify({ format: TASK_RESULT, version: 3, entries: [] }), cur.version).catch(() => {});
  const parts = [];
  if (rep.added || rep.entries) parts.push(rep.added + " Entwürfe");
  if (rep.analysis) parts.push("Wochenanalyse");
  if (rep.proposals) parts.push(rep.proposals + " Aufgabenvorschläge");
  if (rep.heartbeats) parts.push(pl(rep.heartbeats, "Rückmeldung", "Rückmeldungen"));
  return { ok: true, ...rep, detail: rep.entries ? parts.join(", ") + " übernommen" : "keine neuen Ergebnisse" };
}

/* ---------- Überwachung der geplanten Aufgaben (nur belegte Ergebnisse zählen) ---------- */
const AUTOMATIONS = [
  { id: "wartung", name: "Technische Wartung", day: 1, time: "04:43", what: "Tests, Abgleich der veröffentlichten Version, Fehlerbehebung auf eigenem Zweig" },
  { id: "inhalte", name: "Instagram-Entwürfe und Wochenanalyse", day: 1, time: "05:17", what: "Entwürfe für 14 Tage, Wochenanalyse, Aufgabenvorschläge" },
];
/* Letzter planmäßiger Zeitpunkt vor „now“ (Ortszeit des Geräts) */
function lastScheduled(a, now = Date.now()) {
  const [h, m] = a.time.split(":").map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  const back = (d.getDay() - a.day + 7) % 7;
  d.setDate(d.getDate() - back);
  if (d.getTime() > now) d.setDate(d.getDate() - 7);
  return d.getTime();
}
async function automationStatus(now = Date.now()) {
  const c = await taskCfg();
  const H = (await kvGet("task-history")) || [];
  return AUTOMATIONS.map((a) => {
    const runs = H.filter((x) => x.kind === a.id).sort((x, y) => y.at - x.at);
    const last = runs[0] || null,
      lastOk = runs.find((x) => x.ok) || null;
    const due = lastScheduled(a, now),
      next = due + 7 * 864e5;
    const base = { ...a, last, lastOk, runs: runs.slice(0, 5), next };
    if (!c) return { ...base, state: "aus", label: "nicht eingerichtet" };
    if (a.id === "wartung" && !runs.length) return { ...base, state: "unbelegt", label: "keine Rückmeldung bisher (meldet sich ab Version 2.6)" };
    if (due < (c.since || 0)) return { ...base, state: "wartet", label: "erste Ausführung am " + new Date(next).toLocaleDateString("de-DE") };
    if (last && last.at >= due - 3600e3) return last.ok ? { ...base, state: "ok", label: "erfolgreich am " + new Date(last.at).toLocaleDateString("de-DE") } : { ...base, state: "fehler", label: "Problem gemeldet: " + zahlLesbar(last.summary) };
    // Kein Ergebnis zum letzten Termin: erst als ausgeblieben werten, wenn die App danach mit Abstand nachgesehen hat
    if ((c.lastCheck || 0) > due + 2 * 3600e3) return { ...base, state: "ausgeblieben", label: "Ausführung vom " + new Date(due).toLocaleDateString("de-DE") + " ohne Ergebnis" };
    return { ...base, state: "offen", label: "Ergebnis vom " + new Date(due).toLocaleDateString("de-DE") + " noch nicht abgeholt" };
  });
}
let AUTO_STATE = [];
const loadAutoState = async () => (AUTO_STATE = await automationStatus());
function automationsHtml(L) {
  const col = { ok: "var(--ok)", fehler: "var(--bad)", ausgeblieben: "var(--bad)", offen: "var(--mut)", wartet: "var(--mut)", unbelegt: "var(--warn)", aus: "var(--mut)" };
  return L.map(
    (a) => `<div class="card auto" data-auto="${esc(a.id)}"><div class="row sp" style="flex-wrap:nowrap"><b>${esc(a.name)}</b><span class="chip" style="color:${col[a.state]};border-color:${col[a.state]}">${esc(a.state === "ok" ? "OK" : a.state === "fehler" || a.state === "ausgeblieben" ? "Problem" : a.state === "unbelegt" ? "unbelegt" : "wartet")}</span></div>
<div class="mut">${esc(a.what)} · wöchentlich, ${["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][a.day]} ${esc(a.time)} Uhr</div><div>${esc(a.label)}</div>${a.lastOk ? `<div class="mut">Zuletzt belegt erfolgreich: ${new Date(a.lastOk.at).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })} – ${esc(zahlLesbar(a.lastOk.summary))}</div>` : ""}${a.state !== "aus" ? `<div class="mut">Nächster Termin: ${new Date(a.next).toLocaleDateString("de-DE")}</div>` : ""}</div>`,
  ).join("");
}

/* Im Zyklus: Ergebnisse abholen (Stufe 0), Auftrag höchstens alle 20 Stunden erneuern (Stufe 1) */
async function taskAuto() {
  const c = await taskCfg();
  if (!c || !syncUrl() || navigator.onLine === false) return null;
  const out = [];
  try {
    const f = await act("task.fetch", "auto", () => taskFetch());
    if (f.ok && (f.added || f.analysis || f.proposals)) out.push(f.detail);
    // schwere technische Störung: Auftrag sofort erneuern (mit Meldung), nicht bis zur Wartung warten
    const aus = typeof claudeAbgeschaltet === "function" && (await claudeAbgeschaltet());
    const inc = typeof incidentAuto === "function" ? await incidentAuto(() => act("task.publish", "auto", () => taskPublish())) : null;
    if (inc) out.push(inc);
    // Rückmeldung von Claude erhalten: Meldung sofort aus dem Auftrag nehmen (keine erneute Bearbeitung)
    else if (aus) {
      // Claude abgeschaltet: kein Auftrag erneuern (kein abgelehnter Versuch im Protokoll)
    } else if (f.ok && f.acked) {
      const p = await act("task.publish", "auto", () => taskPublish());
      if (p.ok) out.push("Störungsmeldung von Claude beantwortet");
    }
    else if (Date.now() - (c.lastOut || 0) > 20 * 3600e3) {
      const p = await act("task.publish", "auto", () => taskPublish());
      if (p.ok) out.push("Auftrag erneuert");
    }
  } catch (e) {
    logEvent("warn", "task.auto", e.message);
  }
  return out.join(" · ") || null;
}

/* ---------- Oberfläche („Mehr › Autonomie“) ---------- */
/* ab 2.44: Kategorie-Freigaben – je Kategorie: was sie tut, welche Arbeit sie dir abnimmt, Risiken, Rückgängig, Ausschlüsse */
function katHtml(T = S) {
  const z = (k, v) => `<div class="mut"><b>${k}:</b> ${esc(v)}</div>`;
  const karten = Object.keys(GRANTABLE)
    .map((k) => {
      const K = GRANTABLE[k],
        g = activeGrant(k, T);
      const genutzt = g ? ACTIONS.filter((a) => a.ok && a.by === "auto" && a.grant === g.id).length : 0;
      const kopf = g ? `<span class="chip ok">aktiv bis ${fmt(g.until)}</span>` : '<span class="chip">aus</span>';
      const knopf = g
        ? `<button class="s" data-a="auRevoke" data-id="${esc(g.id)}">Widerrufen</button>`
        : `<div class="row" style="margin-top:6px"><select id="kat-d-${esc(k.replace(".", "-"))}" aria-label="Dauer"><option value="7">7 Tage</option><option value="30" selected>30 Tage</option>${K.maxTage && K.maxTage < 92 ? "" : '<option value="92">3 Monate</option>'}</select><button class="s" data-a="auKat" data-id="${esc(k)}">Einschalten</button></div>`;
      return `<details class="kat" data-kat="${esc(k)}"><summary><b>${esc(K.n)}</b> ${kopf}</summary>${z("Darf", K.tut)}${z("Nimmt dir ab", K.spart)}${z("Risiko", K.risiko)}${z("Rückgängig", K.rueck)}${z("Ausgeschlossen", K.nie)}${g ? `<div class="mut">höchstens ${K.maxAnzahl ? Math.min(g.max, K.maxAnzahl) : g.max} pro ${g.per === "tag" ? "Tag" : "Woche"} · bisher ${genutzt}× selbst übernommen</div>` : K.maxAnzahl ? `<div class="mut">Feste Grenze: höchstens ${K.maxAnzahl} pro Woche, höchstens ${K.maxTage} Tage.</div>` : ""}${knopf}</details>`;
    })
    .join("");
  return `<div class="card" id="auKat"><p class="mut">Jede Kategorie ist einzeln ein- und ausschaltbar, befristet und schließt keine andere ein. Neue Kategorien sind immer aus, bis du sie einschaltest. Vor jeder Übernahme legt die App einen Rückgängig-Punkt an und prüft danach das Ergebnis.</p>${karten}<details class="kat"><summary><b>Läuft schon ohne Freigabe</b></summary><ul class="austl">${KAT_SCHON_AUTO.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></details><div class="mut" style="margin-top:6px"><b>Nie freigebbar:</b> ${esc(KAT_NIE)}</div></div>`;
}
async function autonomySheet(extra = "") {
  const last = await kvGet("cycle-last"),
    tc = await taskCfg();
  const G = liveGrants().filter((g) => !/^kat\./.test(g.action)); // Kategorie-Freigaben stehen in ihrem eigenen Abschnitt
  const lvl = (k) => (POLICY[k] ? POLICY[k].lvl : 3);
  sheet(`<h1>Autonomie</h1><p class="mut">Die App arbeitet in einem festen Ablauf. Was sie selbst darf, regeln Stufen und deine Berechtigungen. Geschäftliche und strategische Entscheidungen bleiben immer bei dir.</p>${extra}
<h2>Ablauf</h2><div class="card" id="cycle">${
    last
      ? CYCLE.map(([k, n], i) => {
          const s = last.steps.find((x) => x.k === k) || {};
          return `<div class="row sp" style="padding:3px 0;flex-wrap:nowrap"><span>${i + 1}. ${n}</span><span class="mut" style="text-align:right">${s.n != null ? "<b>" + esc(s.n) + "</b> · " : ""}${esc(s.note || "")}</span></div>`;
        }).join("") + `<div class="mut" style="margin-top:4px">Zuletzt: ${new Date(last.at).toLocaleString("de-DE")}</div>`
      : '<div class="mut">Noch nicht gelaufen.</div>'
  }<button class="s" data-a="auCycle" style="margin-top:6px">Jetzt durchlaufen</button></div>
<h2>Fähigkeiten</h2>${typeof faehigHtml === "function" ? faehigHtml() : ""}
<h2>Berechtigungen</h2><div class="card">${
    G.length
      ? G.map((g) => `<div class="row sp" style="flex-wrap:nowrap"><div><b>${esc(grantName(g.action))}</b>${GRANTABLE[g.action] ? "" : `<div class="mut">${POLICY[g.action] && POLICY[g.action].never ? "Dauerhaft untersagt (Richtlinie)" : "Abgeschaltet – nur du gibst frei"} – wirkt nicht mehr; bitte widerrufen.</div>`}<div class="mut">bis ${fmt(g.until)} · höchstens ${g.max} pro ${g.per === "tag" ? "Tag" : "Woche"} · bisher ${grantUsed(g)} genutzt</div></div><button class="s" data-a="auRevoke" data-id="${esc(g.id)}">Widerrufen</button></div>`).join("")
      : '<div class="mut">Keine aktiven Berechtigungen. Alles mit Stufe 2 wartet auf deine Freigabe.</div>'
  }<p class="mut" id="auNoGrant" style="margin-top:8px">Freigaben und Veröffentlichungen erfolgen ausschließlich durch dich. Die App bereitet Ideen, Texte, Bilder und Pläne vor. Selbst übernehmen darf sie nur, was eine von dir eingeschaltete Kategorie unten genau abdeckt.</p></div>
<h2>Kategorie-Freigaben</h2>${katHtml()}
<h2>Stufen</h2><div class="card" id="auStufen">${[0, 1, 2, 3]
    .map((L) => {
      // ab 2.38 kompakt: nach Stufe gruppiert und aufklappbar statt einer langen Liste mit umbrechenden Chips
      const K = Object.keys(POLICY).filter((k) => lvl(k) === L);
      return K.length ? `<details class="austufe"><summary><b>${esc(LVL[L][0].toUpperCase() + LVL[L].slice(1))}</b> <span class="mut">(${K.length})</span></summary><ul class="austl">${K.map((k) => `<li>${esc(POLICY[k].n)}${activeGrant(k) ? ' <span class="chip">Berechtigung aktiv</span>' : ""}</li>`).join("")}</ul></details>` : "";
    })
    .join("")}</div>
<h2>Störungen</h2>${typeof claudeSchalterHtml === "function" ? (await claudeAbgeschaltet(), claudeSchalterHtml()) : ""}${typeof selbstSchalterHtml === "function" ? (await selbstLaden(), selbstSchalterHtml()) : ""}<p class="mut">Ab 2.47 repariert die App anhaltende Störungen zuerst selbst (sichere Verfahren, Wirkung durch Funktionsprüfung bestätigt, höchstens 2 Versuche je Störung in 24 Stunden) und lässt unbekannte Fehler vom eigenen KI-Worker analysieren. Erst wenn das nachweislich nicht reicht, meldet sie die Störung über das Aufgaben-Postfach an Claude. Eine geplante Claude-Aufgabe (im bestehenden Pro-Abo, kein direkter Aufruf) prüft viermal täglich (7:37, 11:37, 19:37, 22:37 Uhr) und analysiert; eine Korrektur kann sie ohne GitHub-Schreibzugang nur lokal vorbereiten (nie veröffentlichen ohne deine Freigabe). Ab 2.48 gibt es dafür einen eigenen, geschützten Korrekturablauf ohne Claude (siehe oben, standardmäßig aus). Höchstens 3 Meldungen pro Woche.</p>${typeof incidentHtml === "function" ? (await incState(), incidentHtml()) : ""}
<h2>Geplante KI-Aufgaben</h2>${tc && syncUrl() ? automationsHtml(await automationStatus()) : ""}${typeof ablHtml === "function" ? ablHtml(await ablAktualisieren().catch(() => null)) : ""}<div class="card">${
    !syncUrl()
      ? '<div class="mut">Vorbereitet. Braucht den Synchronisierungs-Server (Entscheidung offen). Bis dahin: Monatsplan in Insta per „Auftrag kopieren“.</div>'
      : tc
        ? `<div class="mut">Eingerichtet seit ${new Date(tc.since).toLocaleDateString("de-DE")} · Auftrag zuletzt bereitgestellt: ${tc.lastOut ? new Date(tc.lastOut).toLocaleString("de-DE") : "nie"} · Ergebnisse zuletzt übernommen: ${tc.lastIn ? new Date(tc.lastIn).toLocaleString("de-DE") : "nie"}</div><div class="row" style="margin-top:6px"><button class="s" data-a="auTaskOut">Auftrag bereitstellen</button><button class="s" data-a="auTaskIn">Ergebnisse abholen</button></div>`
        : '<div class="mut">Wöchentlich: Instagram-Entwürfe, Wochenanalyse und Aufgabenvorschläge durch eine geplante Claude-Aufgabe (im Pro-Abo). Ein eigener Schlüssel öffnet nur das Auftrags-Postfach, nie deine Daten. Ergebnisse kommen nur als Entwürfe und Vorschläge.</div><button class="s" data-a="auTaskSetup" style="margin-top:6px">Einrichten</button>'
  }</div><button data-a="close">Schließen</button>`);
}
async function autonomyAction(a, id) {
  if (a === "auto") return autonomySheet();
  if (a === "auCycle") {
    await runCycle("manuell");
    await save();
    render();
    return autonomySheet();
  }
  if (a === "auGrant") {
    const r = await act("grant.manage", "gruender", () => addGrant(val("au-act"), val("au-until"), val("au-max"), val("au-per")));
    if (!r.ok) return toast(r.error);
    await save();
    toast("Berechtigung erteilt – jederzeit widerrufbar");
    return autonomySheet();
  }
  if (a === "auKat") {
    if (!GRANTABLE[id]) return toast("Unbekannte Kategorie");
    const sel = document.getElementById("kat-d-" + id.replace(".", "-"));
    const tage = Math.min(GRANTABLE[id].maxTage || 92, Math.max(1, Number(sel && sel.value) || 30));
    const r = await act("grant.manage", "gruender", () => addGrant(id, addDays(today(), tage), 20, "woche"));
    if (!r.ok) return toast(r.error);
    await save();
    // ab 2.45: gezielte Prüfung der jetzt erlaubten Arbeit sofort (nicht erst beim nächsten Öffnen nach 6 Stunden)
    const L = typeof laufNachFreigabe === "function" ? await laufNachFreigabe().catch(() => null) : null;
    const k = L ? L.erledigt.filter((x) => x.kat === id).length : 0;
    if (L) await save();
    render();
    toast("Kategorie eingeschaltet – " + (L ? (k ? k + " vorbereitete Arbeit(en) sofort selbst übernommen" : "geprüft: zurzeit nichts in dieser Kategorie zu erledigen") : "Prüfung beim nächsten Lauf") + " · jederzeit widerrufbar");
    return autonomySheet();
  }
  if (a === "auRevoke") {
    const r = await act("grant.manage", "gruender", () => revokeGrant(id));
    if (!r.ok) return toast(r.error);
    await save();
    toast("Berechtigung widerrufen");
    return autonomySheet();
  }
  if (a === "auTaskSetup") {
    const r = await act("task.setup", "gruender", () => taskSetup());
    await act("task.publish", "auto", () => taskPublish()).catch(() => null);
    return autonomySheet(`<div class="card rec warn"><b>Aufgaben-Schlüssel</b><p>Nur jetzt sichtbar. Kopiere ihn und füge ihn in Claude in das sichere Formular „Netzwerkschlüssel“ ein, wenn Claude danach fragt. Nicht in den Chat einfügen. Er öffnet nur das Auftrags-Postfach.</p><textarea readonly id="auTk" rows="2" style="font-family:ui-monospace,monospace;font-size:15px;min-height:0;resize:none">${esc(r.token)}</textarea><button class="s" data-a="auTkCopy">Kopieren</button></div>`);
  }
  if (a === "auTkCopy") {
    try {
      await navigator.clipboard.writeText(val("auTk"));
      return toast("Kopiert – jetzt in das sichere Formular einfügen");
    } catch (e) {
      $("#auTk").select();
      return toast("Markiert. Bitte manuell kopieren.");
    }
  }
  if (a === "auClaude") {
    const aus = id === "aus";
    const r = await act("claude.schalter", "gruender", () => claudeSchalten(aus));
    if (!r || !r.ok) return toast((r && r.error) || "Nicht umgeschaltet");
    toast((aus ? "Claude-Anbindung abgeschaltet" : "Claude-Anbindung eingeschaltet") + " · Hintergrund-Agent: " + r.agent);
    return autonomySheet();
  }
  if (a === "auSelbst") {
    const [feld, wert] = String(id).split(":");
    const r = await act("selbst.schalter", "gruender", () => selbstSchalten(feld, wert === "an"));
    if (!r || !r.ok) return toast((r && r.error) || "Nicht umgeschaltet");
    toast(r.name + (r.an ? " eingeschaltet" : " ausgeschaltet"));
    return autonomySheet();
  }
  if (a === "auTaskOut") {
    const r = await act("task.publish", "auto", () => taskPublish());
    toast(r.ok ? r.detail : r.error);
    return autonomySheet();
  }
  if (a === "auTaskIn") {
    const r = await act("task.fetch", "auto", () => taskFetch());
    toast(r.ok ? r.detail + (r.warned ? ` · ${r.warned} mit Prüfhinweis` : "") : r.error);
    render();
    return autonomySheet();
  }
}
document.addEventListener("change", (e) => {
  if (e.target && e.target.id === "au-act" && $("#au-cond") && GRANTABLE[e.target.value]) $("#au-cond").textContent = GRANTABLE[e.target.value].cond || "";
});
