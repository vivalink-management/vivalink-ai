/* Management-Übersicht: „Heute zu tun“ (geordnet, mit Begründung), „Entscheidungen für dich“, Entwicklungen,
   Aufgaben-Abhängigkeiten und Risiken je Maßnahme. Feste Regeln, keine KI. */

/* ---------- Aufgaben-Abhängigkeiten ---------- */
const liveTasks = (T = S) => T.tasks.filter((x) => !x.deleted);
/* Offene Aufgabe, auf die x wartet (oder null) */
function blockedBy(x, T = S) {
  if (!x.after) return null;
  const y = T.tasks.find((z) => z.id === x.after && !z.deleted);
  return y && !y.done ? y : null;
}
/* Reihenfolge: Priorität und Frist; abhängige Aufgaben direkt nach ihrer Voraussetzung (Schutz vor Kreisen) */
function orderTasks(list, T = S) {
  const base = [...list].sort((a, b) => PR[a.prio] - PR[b.prio] || (a.due || "9").localeCompare(b.due || "9"));
  const ids = new Set(base.map((x) => x.id)),
    out = [],
    seen = new Set();
  const visit = (x, depth = 0) => {
    if (seen.has(x.id) || depth > 20) return;
    const pre = x.after && ids.has(x.after) ? base.find((y) => y.id === x.after) : null;
    if (pre && !seen.has(pre.id)) visit(pre, depth + 1);
    if (seen.has(x.id)) return;
    seen.add(x.id);
    out.push(x);
  };
  for (const x of base) visit(x);
  return out;
}
/* Würde x → after einen Kreis erzeugen? */
function makesCycle(id, after, T = S) {
  let cur = after,
    n = 0;
  while (cur && n++ < 50) {
    if (cur === id) return true;
    const y = T.tasks.find((z) => z.id === cur);
    cur = y && y.after;
  }
  return false;
}

/* ---------- Risiken je Maßnahme (Einschätzung) ---------- */
function measureRisk(m) {
  if (m.r) return m.r;
  const t = m.t.toLowerCase();
  if (m.studio) return "Zu viele Beiträge in kurzer Zeit können aufdringlich wirken";
  if (t.includes("einladung")) return "Nur Personen anschreiben, die dem zugestimmt haben (Datenschutz)";
  if (t.includes("ziel")) return "Geschäftsentscheidung – nur durch dich";
  if (t.includes("tiefenanalyse")) return "Zeitaufwand; Ergebnis bleibt eine Annahme";
  if (t.includes("frist")) return "Zu knappe Fristen führen erneut zu Überfälligkeit";
  if (t.includes("streichen") || t.includes("erledigt")) return "Wichtiges könnte versehentlich wegfallen";
  return "gering";
}

/* ---------- Wiederkehrende Aufgaben (ab 2.32) ---------- */
/* Nächste Frist: vom bisherigen Termin aus so lange weiterschieben, bis sie nach heute liegt (verspätet erledigt →
   keine Kette überfälliger Kopien). Monatsende wird begrenzt (31.01. → 28./29.02.). */
function repNextDue(due, rep, t = today()) {
  const step = (d) => {
    if (rep === "woche") return addDays(d, 7);
    const n = rep === "quartal" ? 3 : 1;
    const [y, m, dd] = d.split("-").map(Number);
    const z = new Date(Date.UTC(y, m - 1 + n, 1));
    const last = new Date(Date.UTC(z.getUTCFullYear(), z.getUTCMonth() + 1, 0)).getUTCDate();
    return z.toISOString().slice(0, 8) + String(Math.min(dd, last)).padStart(2, "0");
  };
  let d = step(due || t);
  for (let i = 0; d <= t && i < 400; i++) d = step(d);
  return d;
}
/* Beim Abhaken: Folgeaufgabe anlegen (einmal; Verweis in wdhNext). Beim Wiederöffnen: unveränderte Folgeaufgabe
   entfernen (als gelöscht markiert); wurde sie inzwischen bearbeitet, bleibt sie bestehen. */
function taskRepeat(x, T = S, t = today()) {
  if (!x || !x.rep) return null;
  if (x.done) {
    const ex = x.wdhNext && T.tasks.find((y) => y.id === x.wdhNext && !y.deleted);
    if (ex) return null;
    const n = { id: uid(), title: x.title, prio: x.prio, area: x.area, due: repNextDue(x.due, x.rep, t), after: "", done: false, rep: x.rep, dev: x.dev };
    if (x.why) n.why = x.why;
    if (x.decision) n.decision = true;
    touch(n);
    T.tasks.push(n);
    x.wdhNext = n.id;
    return n;
  }
  const n = x.wdhNext && T.tasks.find((y) => y.id === x.wdhNext);
  if (n && !n.deleted && !n.done && !(n.revs && n.revs.length)) {
    n.deleted = true;
    touch(n);
    delete x.wdhNext;
    return n;
  }
  return null;
}
/* ---------- Heute zu tun ---------- */
function todayList(T = S) {
  const t = today(),
    L = [];
  const add = (rank, title, why, a, id, extra = {}) => L.push({ rank, title, why, a, id, ...extra });
  const cf = typeof openConflicts === "function" ? openConflicts().length : 0;
  if (cf) add(100, pl(cf, "Datenkonflikt", "Datenkonflikte") + " lösen", "Bis zur Entscheidung gilt die neuere Version – die andere bleibt erhalten.", "konflikte", "");
  if (T.studio) {
    const P = livePosts(T);
    for (const p of P.filter((x) => x.status === "freigegeben" && x.date && x.date <= t && !x.demo).slice(0, 3))
      add(90, "Veröffentlichen: " + p.title, p.date < t ? `Seit ${fmt(p.date)} fällig – Verzögerung kostet Reichweite.` : `Heute geplant (${p.time} Uhr).`, "stOpenNext", p.id);
    const soon = P.filter((x) => x.status === "entwurf" && x.date && x.date >= t && x.date <= addDays(t, 3));
    if (soon.length > 2) add(80, soon.length + " Beiträge bis " + fmt(addDays(t, 3)) + " freigeben", "Ohne Freigabe wird nichts veröffentlicht; der Rhythmus bricht sonst ab.", "tab", "studio");
    else for (const p of soon) add(80 - (p.date > t ? 1 : 0), "Prüfen und freigeben: " + p.title, `Geplant für ${WD[new Date(p.date + "T12:00").getDay()]} ${fmt(p.date)}${p.warnings && p.warnings.length ? " · " + pl(p.warnings.length, "Prüfhinweis", "Prüfhinweise") : ""}.`, "stOpenNext", p.id);
  }
  const open = orderTasks(liveTasks(T).filter((x) => !x.done && !blockedBy(x, T)), T);
  const due = open.filter((x) => x.due && x.due <= t);
  for (const x of due.slice(0, 4))
    add(x.due < t ? 70 : 60, x.title, (x.due < t ? `Frist ${fmt(x.due)} überschritten` : "Frist heute") + ` · Priorität ${x.prio}${T.tasks.some((y) => y.after === x.id && !y.done) ? " · andere Aufgaben warten darauf" : ""}.`, "editTask", x.id, { src: "task", over: x.due < t });
  // ab 2.37: Lösung für Überfälliges direkt hier (ein Tipp, mit Rückgängig) statt als zusätzliche Empfehlung weiter unten
  if (T === S && due.some((x) => x.due < t) && typeof lsgVorbereitet === "function") {
    const f = findings().find((y) => y.id === "t-od"),
      vb = f && lsgVorbereitet(f);
    if (vb && vb.apply) add(71, "Lösung vorbereitet: " + vb.label, (vb.kurz || vb.t) + ". Ein Tipp übernimmt – rückgängig möglich.", "lsgApply", "t-od", { src: "lsg" });
  }
  // ab 2.36: weitere fällige Aufgaben nur als Zusammenfassung (keine lange Liste auf der Startseite)
  if (due.length > 4) add(59, "Weitere " + pl(due.length - 4, "fällige Aufgabe", "fällige Aufgaben"), "In der Aufgabenliste nach Dringlichkeit geordnet.", "tab", "tasks", { src: "task", over: due.slice(4).some((x) => x.due < t) });
  for (const x of liveTasks(T).filter((y) => y.measure && !y.measure.outcome && y.measure.checkAt <= t).slice(0, 2)) add(50, "Maßnahme auswerten: " + x.title, "Prüftermin erreicht – kurz festhalten, ob es aus deiner Sicht gewirkt hat.", "tab", "tasks");
  // ab 2.32: Zahlungen der nächsten 3 Tage und Fristen im Agent-Eingang (nur Anzahl – Inhalte stehen im Eingang)
  if (typeof lageItems === "function") {
    const I = lageItems(T, t, 3);
    for (const x of I.filter((y) => y.src === "fin" && y.title !== "Kontostand abgleichen").slice(0, 2)) add(x.d <= t ? 58 : 45, x.title, (x.d === t ? "Heute fällig" : "Fällig am " + fmt(x.d)) + " · " + x.detail + ".", "fin", "");
    const ag = I.filter((y) => y.src === "agent" && y.d <= t);
    if (ag.length) add(ag.some((y) => y.d < t) ? 75 : 65, "Agent-Eingang: " + pl(ag.length, "Frist", "Fristen") + " " + (ag.some((y) => y.d < t) ? "überfällig" : "heute"), "Kundenanfragen und Hinweise mit Antwortfrist – Details im Eingang.", "agent", "");
  }
  if (L.length < 3)
    for (const x of open.filter((y) => !y.due || y.due > t).slice(0, 3 - L.length)) add(20, x.title, `Nächste offene Aufgabe (Priorität ${x.prio}${x.due ? ", Frist " + fmt(x.due) : ""}).`, "editTask", x.id, { src: "task" });
  return L.sort((a, b) => b.rank - a.rank).slice(0, 6);
}
/* ---------- Entscheidungen, die nur der Gründer trifft ---------- */
function decisionsList(T = S) {
  const L = [];
  const add = (title, why, a, id) => L.push({ title, why, a, id });
  if (T.studio)
    for (const p of livePosts(T).filter((x) => x.status === "entwurf" && x.date && x.date >= today() && x.warnings && x.warnings.length).slice(0, 3))
      add("Beitrag mit Prüfhinweis: " + p.title, p.warnings[0], "stOpenNext", p.id);
  for (const m of T.memory.filter((x) => x.active && x.cat === "Entscheidung" && x.status === "unknown").slice(0, 3)) add("Offene Entscheidung: " + m.title, "Im Gedächtnis als „unbekannt“ markiert.", "tab", "memory");
  // ab 2.43: EINE Karte für alle Wochenanalysen (vorher je Analyse eine Karte mit sich wiederholenden Punkten)
  const pm = typeof proposalsMerged === "function" ? proposalsMerged() : null;
  // ab 2.45: nur, was wirklich neu zu entscheiden ist; Zugeordnetes, Archiviertes und Erledigtes nur als Zahl
  const pn = pm ? pm.aktiv.length + pm.weitere.length : 0;
  if (pm && pn) add("KI-Vorschläge prüfen: " + pl(pn, "Aufgabe", "Aufgaben"), (pm.quellen.length > 1 ? pm.quellen.length + " Wochenanalysen (" + pm.quellen.map((t) => new Date(t).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })).join(", ") + ") zusammengeführt: " : "Aus der Wochenanalyse vom " + new Date(pm.at).toLocaleDateString("de-DE") + ": ") + [pm.aktiv.length && pm.aktiv.length + " wichtigste vorn", pm.zugeordnet.length && pm.zugeordnet.length + " vorhandenen Aufgaben zugeordnet", pm.archiviert.length && pm.archiviert.length + " nicht mehr vorgeschlagen (archiviert)", pm.erledigt.length && pm.erledigt.length + " schon erledigt"].filter(Boolean).join(", ") + " – du wählst aus.", "propOpen", pm.id);
  for (const x of liveTasks(T).filter((y) => y.decision && !y.done).slice(0, 3)) add(x.title, x.why || "Geschäftliche Entscheidung – nur durch dich.", "tab", "tasks");
  if (typeof decLive === "function")
    for (const d of decLive(T).filter((y) => y.status === "offen").slice(0, 3)) {
      const e = decAnalyse(d, T).empf;
      add("Entscheidung: " + d.titel, e && e.n ? "Vorlage fertig – Empfehlung (Einschätzung): " + e.n + "." : "Vorlage unvollständig – Angaben ergänzen.", "decOpen", d.id);
    }
  if (typeof pendingGrants === "function") for (const g of pendingGrants(T)) add("Berechtigung: " + g.title, g.why, "tab", "more");
  // ab 2.46: genau EINE Rückfrage zum Anmeldeweg der neuen Kunden-App (die AI legt ihn nie selbst fest)
  const b = T.studio && T.studio.brand;
  if (b && b.signup && typeof signupOk === "function" && !signupOk(b) && b.signupStatus !== "historisch") add("Rückfrage: Gilt „" + str(b.signup, 60) + "“ auch für die neue Kunden-App?", "Gespeichert, aber nicht bestätigt. Bis zu deiner Antwort nennen Entwürfe keinen Anmelde- oder Downloadweg. Antwort im Markenprofil: „Bestätigt“ oder „Nur historisch“.", "stBrand", "signup");
  return L;
}
/* ---------- Entwicklungen (Vergleich 7 bzw. 30 Tage, ohne Ursachenbehauptung) ---------- */
function developments(T = S) {
  const out = [];
  for (const m of T.metrics) {
    const c = cur(m);
    if (!c) continue;
    const w = cmp(m, 7) || cmp(m, 30);
    if (!w || !w.d) continue;
    const span = cmp(m, 7) ? "7" : "30";
    const def = MT.find((x) => x.k === m.key);
    const dir = def ? def.d : "neutral";
    const good = dir === "neutral" ? null : (w.d > 0) === (dir === "up");
    out.push({ name: m.name, now: num(c.value) + (m.unit ? " " + m.unit : ""), d: w.d, p: w.p, span, good, w: Math.abs(w.p == null ? 100 : w.p) });
  }
  return out.sort((a, b) => b.w - a.w).slice(0, 4);
}
/* Startseite: zuerst Entscheidungen, dann „Heute zu tun“ (nach Dringlichkeit; Konflikte und überfällige Fristen oben),
   Entwicklungen gehören zu den Kennzahlen. Werkzeuge (Lage, Wochenplan, Berichte) stehen unter „Mehr“ (ab 2.36). */
function manageHtml(L = todayList()) {
  const D = decisionsList();
  const item = (x) =>
    `<div class="row sp todo${x.rank >= 70 ? " todo-dr" : ""}" data-a="${esc(x.a)}" data-id="${esc(x.id)}" role="button" tabindex="0" style="flex-wrap:nowrap"><div style="min-width:0"><div>${esc(x.title)}</div><div class="mut">${esc(x.why)}</div></div><span class="chev">${ic("chevron")}</span></div>`;
  // ab 2.46: Art jeder Entscheidung sichtbar (strategisch / Freigabe / nur du weißt es); Technisches erledigt die AI selbst
  const art = (x) => (typeof entscheidungArt === "function" ? entscheidungArt(x) : "strategisch");
  const reihe = typeof ENTSCH_REIHE !== "undefined" ? ENTSCH_REIHE : ["strategisch"];
  const DS = D.map((x, i) => ({ x, i, r: reihe.indexOf(art(x)) })).sort((p, q) => p.r - q.r || p.i - q.i).map((p) => p.x);
  const dItem = (x) =>
    `<div class="row sp todo" data-a="${esc(x.a)}" data-id="${esc(x.id)}" data-art="${esc(art(x))}" role="button" tabindex="0" style="flex-wrap:nowrap"><div style="min-width:0"><div class="mut dec-art">${esc(typeof ENTSCH_ART !== "undefined" ? ENTSCH_ART[art(x)] : "")}</div><div>${esc(x.title)}</div><div class="mut">${esc(x.why)}</div></div><span class="chev">${ic("chevron")}</span></div>`;
  return `${D.length ? `<h2>Entscheidungen für dich</h2><div class="card" id="decide">${DS.map(dItem).join("")}</div>` : ""}${typeof paketeKarteHtml === "function" ? paketeKarteHtml() : ""}${typeof vorberichtKarteHtml === "function" ? vorberichtKarteHtml() : ""}<h2>Heute zu tun</h2><div class="card" id="today">${L.length ? L.map(item).join("") : '<div class="mut">Für heute ist nichts Dringendes offen.</div>'}</div>
`;
}

/* Entwicklungen gehören zu „Alle Kennzahlen“ (ab 2.36.1 nicht mehr dauerhaft auf der Startseite) */
function devsHtml() {
  const E = developments();
  return `${E.length ? `<h3 class="sec">Entwicklungen</h3><div class="card" id="devs">${E.map((x) => `<div class="row sp" style="padding:3px 0"><span>${esc(x.name)}</span><span><b>${esc(x.now)}</b> <span style="color:${x.good == null ? "var(--mut)" : x.good ? "var(--ok)" : "var(--bad)"}">${x.d > 0 ? "▲" : "▼"} ${x.p != null ? (x.p > 0 ? "+" : "") + x.p + " %" : (x.d > 0 ? "+" : "") + num(x.d)}</span> <span class="mut">${x.span} T.</span></span></div>`).join("")}<div class="mut" style="font-size:12px;margin-top:4px">Veränderung gegenüber dem Wert vor ${E[0].span} bzw. 30 Tagen. Zeigt Entwicklungen, keine Ursachen.</div></div>` : ""}`;
}

/* ---------- KI-Antwort → Aufgaben (Vorschläge, nur nach Bestätigung angelegt) ---------- */
const ACT_FORMAT = "vivalink-actions";
/* Geschäftliche Entscheidungen (Preise, Zahlungen, bezahlte Werbung, Verträge) werden nie als normale Aufgabe angelegt,
   sondern als „Entscheidung nötig“ markiert. */
const DECISION_RE = /preis|zahlung|erstattung|bezahlte?n? (werbung|anzeigen?)|\bads?\b|\bbudget|\bvertr[aä]g|\bkündig|investier|\bkosten(pflichtig)?\b|\babo(nnement)?\b|\bkredit/i;
function parseActions(text, T = S) {
  const t = String(text || "");
  const i = t.indexOf(ACT_FORMAT);
  if (i < 0) return { ok: false, error: "Kein Aufgabenblock in der Antwort gefunden (Format „" + ACT_FORMAT + "“)" };
  const a = t.lastIndexOf("{", i),
    b = t.indexOf("```", i);
  const end = b > 0 ? t.lastIndexOf("}", b) : t.lastIndexOf("}");
  let j;
  try {
    j = JSON.parse(t.slice(a, end + 1));
  } catch (e) {
    return { ok: false, error: "Der Aufgabenblock ist unvollständig (JSON). Bitte die komplette Antwort einfügen." };
  }
  if (!j || j.format !== ACT_FORMAT || !Array.isArray(j.tasks)) return { ok: false, error: "Der Aufgabenblock enthält keine Aufgaben" };
  const open = liveTasks(T).filter((x) => !x.done);
  const items = j.tasks
    .filter((x) => x && typeof x === "object" && String(x.title || "").trim())
    .slice(0, 8)
    .map((x, n) => {
      const title = String(x.title).trim().slice(0, 200);
      const days = Math.max(0, Math.min(90, Math.round(Number(x.dueDays)) || 0));
      const dup = open.find((y) => similar(y.title, title) >= 0.8);
      return {
        n: n + 1,
        title,
        prio: PR[x.prio] != null ? x.prio : "mittel",
        area: CATS.includes(x.area) ? x.area : "Ziele",
        due: days ? addDays(today(), days) : "",
        why: String(x.why || "").slice(0, 300),
        after: Number.isInteger(x.after) && x.after >= 1 && x.after <= j.tasks.length && x.after !== n + 1 ? x.after : null,
        decision: DECISION_RE.test(title + " " + (x.why || "")),
        dup: dup ? dup.title : null,
      };
    });
  return { ok: true, items };
}
function applyActions(items, chosen, T = S) {
  const ids = {},
    made = [];
  for (const it of items) {
    if (!chosen.includes(it.n)) continue;
    const x = { id: uid(), title: (it.decision ? "Entscheidung: " : "") + it.title, prio: it.prio, area: it.decision ? "Entscheidung" : it.area, due: it.due, done: false, dev: T.dev, src: "ki", why: it.why, decision: it.decision || undefined };
    touch(x);
    T.tasks.push(x);
    ids[it.n] = x.id;
    made.push(x);
  }
  for (const it of items) if (ids[it.n] && it.after && ids[it.after]) T.tasks.find((x) => x.id === ids[it.n]).after = ids[it.after];
  return made;
}
/* Ergänzt Arbeitsaufträge um den maschinenlesbaren Aufgabenblock */
const ACT_INSTRUCTION = `\n5. Ganz am Ende genau ein Block \`\`\`json mit höchstens 5 konkreten Aufgaben aus deinen Empfehlungen:\n{"format":"${ACT_FORMAT}","version":1,"tasks":[{"title":"konkrete Aufgabe (max. 12 Wörter)","prio":"hoch|mittel|niedrig","area":"${CATS.join("|")}","dueDays":7,"why":"kurze Begründung","after":null}]}\n„after“ = Nummer einer Aufgabe dieser Liste, die vorher erledigt sein muss (oder null). Preise, Zahlungen, bezahlte Werbung und Verträge nur als Entscheidungsvorschlag an mich formulieren.`;

/* ---------- Wochenbericht (feste Regeln, keine KI) ----------
   Vergleich mit der Vorwoche, 4-Wochen-Trend je Kennzahl, automatisch erkannte wichtige Entwicklungen,
   priorisierte Empfehlungen und Erfolgskontrolle. Trends beschreiben Veränderungen, keine Ursachen. */
const dayMs = (d) => new Date(d + "T12:00").getTime();
/* Trend einer Kennzahl über „days“ Tage: Steigung je Woche (lineare Regression), relativ zum Mittelwert */
function metricTrend(m, end = today(), days = 28) {
  const from = addDays(end, -days);
  const pts = valid(m).filter((e) => e.date > from && e.date <= end);
  if (pts.length < 3) return null;
  const xs = pts.map((e) => dayMs(e.date) / (7 * 864e5)),
    ys = pts.map((e) => e.value);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length,
    my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (!den) return null;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / den; // je Woche
  const rel = my ? slope / Math.abs(my) : 0;
  const dir = Math.abs(rel) < 0.05 ? "stabil" : slope > 0 ? "steigend" : "fallend";
  return { n: pts.length, slope, rel, dir, first: pts[0], last: pts[pts.length - 1] };
}
/* Wert zu einem Stichtag (letzter gültiger Wert bis dahin) */
const valueAt = (m, d) => valid(m).filter((e) => e.date <= d).pop() || null;
/* Wichtige Entwicklungen automatisch erkennen und nach Bedeutung ordnen */
function keyDevelopments(T = S, end = today()) {
  const out = [];
  for (const m of T.metrics) {
    const def = MT.find((x) => x.k === m.key),
      dir = def ? def.d : "neutral";
    const tr = metricTrend(m, end);
    const now = valueAt(m, end),
      prev = valueAt(m, addDays(end, -7));
    const goal = m.goal !== "" && m.goal != null && Number(m.goal) > 0 ? Number(m.goal) : null;
    if (tr && tr.dir !== "stabil" && dir !== "neutral") {
      const bad = (tr.dir === "fallend") === (dir === "up");
      out.push({ key: m.key, w: Math.abs(tr.rel) * (bad ? 2 : 1), bad, text: `${m.name}: ${tr.dir} über 4 Wochen (${tr.slope > 0 ? "+" : ""}${num(Math.round(tr.slope * 10) / 10)} je Woche, ${tr.n} Werte)` });
    }
    if (goal && now && dir === "up" && now.value < goal * 0.8) out.push({ key: m.key, w: 1 - now.value / goal, bad: true, text: `${m.name}: ${num(now.value)} von Ziel ${num(goal)} (${Math.round((now.value / goal) * 100)} %)` });
    if (now && prev && prev.value && now.date !== prev.date && dir !== "neutral") {
      const p = (now.value - prev.value) / Math.abs(prev.value);
      if (Math.abs(p) >= 0.2) out.push({ key: m.key, w: Math.abs(p), bad: (p < 0) === (dir === "up"), text: `${m.name}: ${p > 0 ? "+" : ""}${Math.round(p * 100)} % gegenüber der Vorwoche` });
    }
  }
  return out.sort((a, b) => b.w - a.w).slice(0, 5);
}
/* Gewicht je Kennzahl nach der Zielrangfolge des Gründers */
const GOAL_WEIGHT = { reg_total: 3, reg_week: 3, active_users: 2, signups: 2, attend: 2, noshow: 1, invites: 1, invite_rate: 1, ig_fol: 1, ig_reach: 1, web: 1 };
const metricOf = (f) => (f.id.startsWith("mt-") ? "signups" : (f.id.match(/^m-(?:go|tr|7|st)-(.+)$/) || [])[1] || null);
const goalPriority = (f) => f.score + (GOAL_WEIGHT[metricOf(f)] || 0) * 6;
function weeklyReport(T = S, end = today()) {
  const start = addDays(end, -6),
    pStart = addDays(end, -13),
    pEnd = addDays(end, -7);
  const inR = (d, a = start, b = end) => d && d >= a && d <= b;
  const dayOf = (ms) => (ms ? new Date(ms).toLocaleDateString("sv-SE") : "");
  const L = liveTasks(T);
  const done = L.filter((x) => x.done && inR(dayOf(x.doneAt)));
  const doneP = L.filter((x) => x.done && inR(dayOf(x.doneAt), pStart, pEnd));
  const overdue = L.filter((x) => !x.done && x.due && x.due < end);
  const P = T.studio ? livePosts(T) : [];
  const pubOf = (a, b) => P.filter((p) => p.status === "veroeffentlicht" && inR(p.date || dayOf(p.publishedAt), a, b));
  const pub = pubOf(start, end),
    pubP = pubOf(pStart, pEnd);
  const next = P.filter((p) => p.date && p.date > end && p.date <= addDays(end, 7) && p.status !== "abgelehnt");
  const ms = L.filter((x) => x.measure);
  const vs = (a, b) => `${a} (Vorwoche ${b}${a === b ? ", gleich" : a > b ? ", mehr" : ", weniger"})`;
  const trends = T.metrics.map((m) => ({ m, t: metricTrend(m, end) })).filter((x) => x.t);
  const K = keyDevelopments(T, end);
  // Reihenfolge nach Bedeutung für die Ziele (Registrierungen vor Meetup-Anmeldungen vor Bekanntheit), je Kennzahl nur ein Eintrag
  const seenM = new Set();
  const F = findings()
    .filter((f) => f.sev >= 1)
    .map((f) => ({ f, w: goalPriority(f) }))
    .sort((a, b) => b.w - a.w)
    .filter(({ f }) => {
      const k = metricOf(f);
      if (!k) return true;
      if (seenM.has(k)) return false;
      seenM.add(k);
      return true;
    })
    .slice(0, 3)
    .map(({ f }) => enrich(f));
  const u = T.meetup;
  const lines = [
    `Wochenbericht ${fmt(start)} – ${fmt(end)}`,
    "",
    // ab 2.50 (P1): acht feste Punkte vorn – Details folgen in den bisherigen Abschnitten
    ...(typeof wbZeilen === "function" ? (() => { try { return [...wbZeilen(T, end), ""]; } catch (e) { return []; } })() : []),
    "WICHTIGE ENTWICKLUNGEN (automatisch erkannt, keine Ursachen)",
    K.length ? K.map((k) => `- ${k.bad ? "⚠ " : ""}${k.text}`).join("\n") : "- keine auffälligen Veränderungen (zu wenige oder stabile Werte)",
    "",
    "ERLEDIGT",
    `- Aufgaben erledigt: ${vs(done.length, doneP.length)}`,
    done.length ? done.map((x) => "  · " + x.title).join("\n") : null,
    "",
    "INSTAGRAM",
    `- veröffentlicht: ${vs(pub.length, pubP.length)}${pub.length ? " – " + pub.map((p) => p.title).join(", ") : ""}`,
    `- nächste 7 Tage geplant: ${next.length} (davon freigegeben: ${next.filter((p) => p.status === "freigegeben").length})`,
    pub.filter((p) => !p.metrics).length ? `- ohne eingetragene Ergebnisse: ${pub.filter((p) => !p.metrics).length}` : null,
    "",
    "KENNZAHLEN – TREND ÜBER 4 WOCHEN",
    trends.length ? trends.map((x) => `- ${x.m.name}: ${x.t.dir} (${num(x.t.first.value)} → ${num(x.t.last.value)}, ${x.t.n} Werte)`).join("\n") : "- zu wenige Werte für einen Trend (mindestens 3 in 4 Wochen)",
    typeof KPI_STATE !== "undefined" && KPI_STATE && KPI_STATE.meta && !KPI_STATE.meta.excludesTestAccounts ? "- Hinweis: Werte aus der Verwaltung werden nicht verwendet, solange Testkonten nicht gekennzeichnet sind – Trends und Empfehlungen beruhen nur auf eigenen Eingaben." : null,
    ...(typeof kpiLageV2 === "function" ? kpiLageV2().map((b) => "- " + b.t) : []),
    typeof KPI_STATE !== "undefined" && KPI_STATE && KPI_STATE.meta && KPI_STATE.meta.excludesTestAccounts && KPI_STATE.meta.testData ? `- Datenbasis: echte Kennzahlen ohne Testkonten. Testdaten getrennt (nicht enthalten): ${num(KPI_STATE.meta.testData.accounts)} Testkonten, ${num(KPI_STATE.meta.testData.bookings)} Buchungen.` : null,
    "",
    // ab 2.52: Analyse der auffälligen Kennzahlen – Fakten, Schlussfolgerungen, Annahmen und Prognosen gekennzeichnet
    ...(typeof kennzahlenLage === "function" && typeof ursachenAnalyse === "function"
      ? (() => {
          const KL = kennzahlenLage(T, end).bewertungen.filter((b) => b.st === "kritisch" || b.st === "warn").slice(0, 2);
          if (!KL.length) return [];
          const Z = ["ANALYSE DER KENNZAHLEN (Zusammenhang heißt nicht Ursache)"];
          for (const b of KL) {
            Z.push("- " + b.name + ":");
            for (const a of b.aussagen) Z.push("  [" + anArt[a.art] + "] " + a.t);
            const U = T === S ? ursachenAnalyse(b.key) : ursachenCalc(b.key, T, end);
            for (const x of ursachenText(U).slice(0, 3)) Z.push("  [Annahme] " + x);
            for (const z of zusammenhaenge(T).filter((z) => z.ziel === b.key)) Z.push("  [Schlussfolgerung aus den Daten] " + z.text);
          }
          return [...Z, ""];
        })()
      : []),
    "PRIORISIERTE EMPFEHLUNGEN",
    F.length ? F.map((f, i) => `${i + 1}. ${f.title} → ${f.measures[0] ? f.measures[0].t + " (Priorität " + f.measures[0].prio + ", Risiko: " + measureRisk(f.measures[0]) + ")" : f.action}`).join("\n") : "- kein dringender Handlungsbedarf erkannt",
    "",
    "ERFOLGSKONTROLLE MASSNAHMEN (zeitlicher Zusammenhang, kein Ursachenbeweis)",
    ms.length ? ms.slice(0, 5).map((x) => `- ${x.title}: ${x.measure.outcome ? "Ergebnis " + x.measure.outcome : "läuft, Prüfung " + fmt(x.measure.checkAt)} · ${measureLine(x, T)}`).join("\n") : "- keine Maßnahmen gestartet",
    "",
    ...(typeof lageText === "function" ? (() => { const g = lageText(T, end, 14); return ["LAGEBILD (alle Bereiche)", ...g.lage, "", "FRISTEN UND WIEDERVORLAGEN (14 TAGE)", ...g.fristen, ""]; })() : []),
    ...(typeof wochenplan === "function" ? ["WOCHENPLAN (ZEITBEDARF)", ...wochenplanText(wochenplan(T, 0, end)).map((l) => (l.startsWith("- ") ? l : "- " + l)), ""] : []),
    ...(typeof datenBerichtZeilen === "function" && datenBerichtZeilen(T, end).length ? ["WEBSEITE UND STRIPE (automatisch, nur lesend)", ...datenBerichtZeilen(T, end), ""] : []),
    ...(typeof finAnalyse === "function" && typeof finLive === "function" && finLive(T).length ? ["FINANZANALYSE (Einschätzung, aus deinen Einträgen)", ...finAnalyse(T, end).map((x) => "- " + x.text), ""] : []),
    "OFFEN",
    `- überfällige Aufgaben: ${overdue.length}`,
    `- Entscheidungen für dich: ${decisionsList(T).length}`,
    u && u.date && u.date >= end ? `- nächstes Meetup: ${fmt(u.date)}` : null,
  ].filter((x) => x != null);
  return { start, end, text: lines.join("\n"), n: { done: done.length, doneP: doneP.length, pub: pub.length, pubP: pubP.length, next: next.length, overdue: overdue.length }, key: K, trends: trends.length };
}
/* ab 2.17: Wochenbericht einmal je Woche automatisch oben auf der Startseite (beim ersten Öffnen ab Montag), je Gerät
   vermerkt (verändert die Unternehmensdaten nicht). Kein Fenster, das andere Abläufe (Sprachmodus, Teilen) blockiert. */
let WR_NEW = null;
async function weeklyAutoDue(T = S, t = today()) {
  const wk = "wr-" + weekKey(t);
  if (liveTasks(T).length + T.metrics.reduce((n, m) => n + m.entries.length, 0) === 0) return null; // noch keine Daten
  return (await kvGet("report-seen")) === wk ? null : wk;
}
async function weeklyAutoMark() {
  const wk = await weeklyAutoDue();
  if (!wk) return false;
  await kvPut("report-seen", wk);
  WR_NEW = wk;
  return true;
}
function weeklyCardHtml() {
  if (!WR_NEW) return "";
  // ab 2.36.1 kompakt: nur die wichtigsten Entwicklungen (höchstens 3 Zeilen); der ganze Bericht bleibt einen Tipp entfernt
  const all = weeklyReport().text.split("\n"),
    i = all.findIndex((l) => l.startsWith("WICHTIGE ENTWICKLUNGEN"));
  const lines = [];
  for (let k = i + 1; i >= 0 && k < all.length && all[k].trim() && lines.length < 3; k++) lines.push(all[k].replace(/^- /, ""));
  return `<div class="card rec" id="wrNew"><b>📊 Dein Wochenbericht</b><div class="mut">${esc(all[0].replace(/^Wochenbericht /, ""))} · erscheint einmal je Woche</div>${lines.map((l) => `<div class="wrl">${esc(l)}</div>`).join("")}<div class="row"><button class="s p" data-a="report">Ganzen Bericht ansehen</button><button class="s" data-a="wrHide">Ausblenden</button></div></div>`;
}
async function reportSheet() {
  const r = weeklyReport();
  sheet(`<h1>Wochenbericht</h1><p class="mut">Automatisch aus deinen Daten erstellt (keine KI, keine Ursachenbehauptungen).</p><textarea id="wr" readonly style="min-height:320px">${esc(r.text)}</textarea><div class="row"><button class="p" data-a="wrCopy">Kopieren</button><button data-a="wrSave">Im Gedächtnis ablegen</button><button data-a="close">Schließen</button></div>`);
}

/* ---------- Selbstreparatur Stufe 1 (mit Rückgängig-Punkt und Protokoll) ---------- */
/* Nur eindeutige, verlustfreie Korrekturen: verwaiste Verweise, ungültige Fristen, exakt doppelte Kennzahl-Einträge
   (als gelöscht markiert, nicht entfernt) und Konflikte zu gelöschten Einträgen. */
function findRepairs(T = S) {
  const R = [];
  const tid = new Set(T.tasks.filter((x) => !x.deleted).map((x) => x.id));
  const pid = new Set(T.studio ? T.studio.posts.filter((p) => !p.deleted).map((p) => p.id) : []);
  for (const x of T.tasks) {
    if (x.after && !tid.has(x.after)) R.push({ msg: "Aufgabe „" + x.title.slice(0, 40) + "“: Verweis auf gelöschte Aufgabe entfernt", fix: () => ((x.after = ""), touch(x)) });
    if (x.due && !DATE_RE.test(x.due)) R.push({ msg: "Aufgabe „" + x.title.slice(0, 40) + "“: ungültige Frist entfernt", fix: () => ((x.due = ""), touch(x)) });
    if (x.measure && x.measure.postId && !pid.has(x.measure.postId)) R.push({ msg: "Maßnahme: Verweis auf gelöschten Beitrag entfernt", fix: () => ((x.measure.postId = null), touch(x)) });
  }
  if (T.studio) for (const p of T.studio.posts) if (p.measureTask && !tid.has(p.measureTask)) R.push({ msg: "Beitrag: Verweis auf gelöschte Maßnahme entfernt", fix: () => ((p.measureTask = null), touch(p)) });
  // Exakt doppelte Kennzahl-Einträge (gleiches Datum, Quelle, Wert, Status): der jüngere wird als gelöscht markiert (bleibt erhalten)
  for (const m of T.metrics) {
    const seen = new Map();
    for (const e of m.entries.filter((x) => !x.deleted && x.date).sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0) || String(a.id).localeCompare(String(b.id)))) {
      const k = [e.date, e.src, e.value, e.status].join("|");
      if (seen.has(k)) R.push({ msg: m.name + ": doppelter Eintrag vom " + fmt(e.date) + " zusammengeführt", fix: () => ((e.deleted = true), touch(e)) });
      else seen.set(k, e);
    }
  }
  // Konflikte, deren Eintrag es nicht mehr gibt (z. B. gelöscht): als erledigt markieren
  const exists = (c) => {
    if (c.kind === "fork") return T.memory.some((m) => m.id === c.ref);
    if (c.coll === "tasks") return T.tasks.some((x) => x.id === c.ref && !x.deleted);
    if (c.coll === "posts") return !T.studio || T.studio.posts.some((x) => x.id === c.ref && !x.deleted);
    if (c.coll === "memory") return T.memory.some((x) => x.id === c.ref);
    return true;
  };
  for (const c of T.conflicts || []) if (!c.resolved && c.ref && !exists(c)) R.push({ msg: "Konflikt zu einem gelöschten Eintrag geschlossen", fix: () => ((c.resolved = true), (c.resolvedAt = Date.now()), (c.auto = "Eintrag gelöscht")) });
  return R;
}
async function autoRepair(T = S) {
  const R = findRepairs(T);
  if (!R.length) return { ok: true, n: 0 };
  return act("repair.auto", "auto", async () => {
    if (!(await makeUndoPoint("Automatische Reparatur"))) return { ok: false, error: "Rückgängig-Punkt nicht möglich – nichts verändert" };
    for (const r of R) r.fix();
    logEvent("info", "repair.auto", R.length + " Datenfehler behoben");
    return { ok: true, n: R.length, detail: R.map((r) => r.msg).join("; ").slice(0, 150) };
  });
}
