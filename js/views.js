/* Ansichten */
let showAllMet = false;
/* Tagesfortschritt aus echten Daten: heute erledigte Aufgaben gegenüber den heute fälligen bzw. überfälligen */
function dayProgress(t = today()) {
  const L = liveTasks();
  const dayStart = new Date(t + "T00:00").getTime();
  const doneToday = L.filter((x) => x.done && x.doneAt && x.doneAt >= dayStart).length;
  const dueOpen = L.filter((x) => !x.done && x.due && x.due <= t).length;
  const total = doneToday + dueOpen;
  return { done: doneToday, due: dueOpen, total, pct: total ? Math.round((doneToday / total) * 100) : null, open: L.filter((x) => !x.done).length };
}
const ringSvg = (pct) => {
  const r = 32,
    c = 2 * Math.PI * r,
    f = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  return `<div class="ring" role="img" aria-label="${pct == null ? "Heute nichts fällig" : pct + " Prozent erledigt"}"><svg viewBox="0 0 76 76" aria-hidden="true"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5fd3bc"/><stop offset="1" style="stop-color:var(--ac)"/></linearGradient></defs><circle class="rb" cx="38" cy="38" r="${r}"/>${f ? `<circle class="rf" cx="38" cy="38" r="${r}" stroke-dasharray="${((c * f) / 100).toFixed(1)} ${c.toFixed(1)}"/>` : ""}</svg><span>${pct == null ? "–" : pct + " %"}</span></div>`;
};
const greeting = (h = new Date().getHours()) => (h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 18 ? "Guten Tag" : "Guten Abend");
const HERO_DEKO = `<svg class="deko" viewBox="0 0 220 120" aria-hidden="true"><circle cx="160" cy="40" r="22" fill="#ffe7a3" opacity=".9"/><path d="M0 120V86c30-14 58-18 88-8s52 6 78-6 40-10 54-4v52Z" fill="#9edccc" opacity=".55"/><path d="M0 120V100c34-12 66-12 100-2s64 6 120-12v34Z" fill="#6cc9b2" opacity=".55"/></svg>`;
function finTile() {
  if (typeof finLive !== "function" || !finLive().length) return "Noch keine Einträge";
  try {
    const c = finCalc();
    return c.stand != null ? "Stand " + eur(c.stand) + " (geschätzt)" : (c.fixN ? "Laufende Kosten " + eur(c.fixAus) + " im Monat" : "Laufende Kosten nicht erfasst");
  } catch (e) {
    return "Einnahmen und Kosten";
  }
}
function agentTile() {
  if (typeof agentUrl !== "function" || !agentUrl()) return "Nicht eingerichtet";
  const st = AGENT.status;
  if (!st) return AGENT.error ? "Gerade nicht erreichbar" : "Status wird geladen";
  if (st.abgeschaltet || (st.einstellungen && st.einstellungen.notaus)) return "Angehalten (Not-Aus)";
  const open = AGENT.items.filter((i) => i.status === "offen").length;
  const aktiv = st.letzterLauf && Date.now() - st.letzterLauf <= 2 * 3600e3;
  return (aktiv ? "Aktiv" : "Keine Rückmeldung") + (open ? " · " + open + " im Eingang" : "");
}
/* Startseite als Management-Übersicht (ab 2.36): keine Navigationskacheln mehr (Aufgaben, Gedächtnis und KI-Chat sind
   in der unteren Leiste, Finanzen und Agent unter „Mehr“). Reihenfolge: Dringendes und Entscheidungen, heute zu tun,
   Kennzahlen, Status der Systeme, nächstes Meetup, wichtigste Empfehlungen. Jede Sache erscheint nur einmal ausführlich. */
function vHome() {
  const open = liveTasks().filter((x) => !x.done),
    act = S.memory.filter((m) => m.active),
    t = today(),
    dp = dayProgress(t);
  const anyVal = S.metrics.some((m) => cur(m) || oldE(m));
  const over = open.filter((x) => x.due && x.due < t).length;
  const progText = dp.total ? `${dp.done} von ${dp.total} heute fälligen Aufgaben erledigt` : dp.open ? `Heute ist nichts fällig · ${dp.open} offen insgesamt` : "Keine offenen Aufgaben";
  const L = todayList();
  // Was „Heute zu tun“ schon ausführlich zeigt, erscheint nicht noch einmal als Empfehlung
  const skip = new Set();
  if (L.some((x) => x.a === "konflikte")) skip.add("sys-cf");
  // ab 2.37: die vorbereitete Lösung (neue Fristen) steht ebenfalls unter „Heute zu tun“ – nicht als weitere Empfehlung
  if (L.some((x) => x.src === "task" && x.over)) skip.add("t-od");
  return (
    `<header class="hdr"><img src="icon-180.png" alt="" width="40" height="40"><div><h1>Vivalink Management AI</h1><div class="mut">${new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</div></div></header>
<section class="hero"><h2>${greeting()}!</h2><p>Hier ist dein Überblick für heute.</p>${HERO_DEKO}</section>
<button class="prog" data-a="tab" data-id="tasks" id="dayProg">${ringSvg(dp.pct)}<div><b>Tagesfortschritt</b><span class="mut">${progText}</span></div><span class="chev">${ic("chevron")}</span></button>
${weeklyCardHtml()}${statusHtml(open.length, over, act)}${typeof lsgUndoHtml === "function" ? lsgUndoHtml() : ""}${manageHtml(L)}
<h2>Kennzahlen</h2>${kpiGridHtml()}${anyVal ? "" : '<p class="mut">Noch keine Werte. Sie kommen automatisch aus der Verwaltung, sobald sie gekoppelt ist (Mehr › Kennzahlen aus der Verwaltung), oder du trägst sie ein.</p>'}${showAllMet ? goalsHtml(true) + devsHtml() + '<h3 class="sec">Alle Kennzahlen</h3>' + S.metrics.map(mCardHtml).join("") : ""}<div class="row"><button class="s" data-a="allMet" aria-expanded="${showAllMet}">${showAllMet ? "Weniger anzeigen" : "Alle Kennzahlen (" + S.metrics.length + ")"}</button></div>
${systemWarnHtml()}${meetupHtml()}${studioHomeCard()}<h2>Empfehlungen</h2>` + topHtml(skip)
  );
}
/* ab 2.44 (Auftrag des Gründers): kein Abschnitt „Systeme“ mehr auf der Startseite – Hintergrund-Agent, Synchronisierung
   und Finanzen gibt es nur unter „Mehr“. Hier erscheint nur eine Warnung mit Verweis, wenn etwas deine Aufmerksamkeit braucht. */
function systemWarnHtml() {
  const W = [];
  const ag = agentTile();
  if (/Not-Aus|nicht erreichbar|Keine Rückmeldung/.test(ag)) W.push(["agent", "Hintergrund-Agent: " + ag]);
  const st = typeof SYNC_STATE !== "undefined" ? SYNC_STATE : null;
  if (syncUrl() && st && st.revoked) W.push(["sync", "Synchronisierung: dieses Gerät ist abgemeldet"]);
  if (!W.length) return "";
  return `<div class="card rec warn" id="sysWarn">${W.map(([a, t]) => `<button class="lrow" data-a="${a}"><div><b>${esc(t)}</b><span class="mut">Details unter Mehr</span></div><span class="chev">${ic("chevron")}</span></button>`).join("")}</div>`;
}
function studioHomeCard() {
  if (!S.studio) return "";
  const t = today(),
    wk = livePosts().filter((p) => p.date && p.date >= t && p.date <= addDays(t, 7) && p.status !== "abgelehnt");
  return `<h2>Instagram</h2><div class="card" data-a="tab" data-id="studio"><div class="row sp"><b>Nächste 7 Tage</b><b>${wk.length} Beiträge</b></div><div class="mut">${wk.filter((p) => p.status === "freigegeben").length} freigegeben · ${wk.filter((p) => p.status === "entwurf").length} Entwürfe · ${wk.filter((p) => p.status === "veroeffentlicht").length} veröffentlicht</div></div>`;
}

function vTasks() {
  const o = orderTasks(liveTasks().filter((x) => !x.done)),
    d = liveTasks().filter((x) => x.done).sort((a, b) => b.doneAt - a.doneAt);
  const msr = (x) =>
    x.measure
      ? `<div class="mut">Maßnahme · Prüfung ${fmt(x.measure.checkAt)} · ${esc(measureLine(x))}</div>${
          x.measure.outcome
            ? `<div class="mut">Ergebnis: ${esc(x.measure.outcome)} (Einschätzung)</div>`
            : x.measure.checkAt <= today() || x.done
              ? `<div class="row" style="margin-top:4px"><span class="mut">Hat es gewirkt?</span><button class="s" data-a="msrOut" data-id="${esc(x.id)}" data-v="wirksam">Ja</button><button class="s" data-a="msrOut" data-id="${esc(x.id)}" data-v="unklar">Unklar</button><button class="s" data-a="msrOut" data-id="${esc(x.id)}" data-v="nicht-wirksam">Nein</button></div>${((v) => (v ? `<div class="mut mv" style="font-size:13px">Vorbewertung der App: <b>${MV_NAME[v.v]}</b> – ${esc(v.grund)}${v.sicher ? "" : " (wenige Daten)"} Du entscheidest.</div>` : ""))(measureVorbewertung(x))}<div class="mut" style="font-size:12px">Zeitlicher Zusammenhang – keine bewiesene Ursache.</div>`
              : ""
        }`
      : "";
  const t0 = today(); // einmal je Liste statt je Karte
  const card = (x) => {
    const blk = !x.done && blockedBy(x),
      pre = x.after && S.tasks.find((y) => y.id === x.after);
    // ab 2.36: kompakte Karte – Priorität als Farbe/Chip, Überfällig-Kennzeichen, Abhängigkeit, kleinerer Erledigt-Knopf
    const od = x.due && !x.done && x.due < t0,
      pr = ["hoch", "mittel", "niedrig"].includes(x.prio) ? x.prio : "mittel";
    return `<div class="card tcard tp-${pr}${od ? " tod" : ""}${blk ? " tblk" : ""}"><div class="tmain" data-a="editTask" data-id="${esc(x.id)}"><div class="ttl${x.done ? " done" : ""}">${esc(x.title)}</div><div class="tmeta"><span class="chip tpr">${esc(x.prio)}</span>${od ? `<span class="chip tbad">überfällig · ${fmt(x.due)}</span>` : x.due ? `<span class="mut">Frist ${fmt(x.due)}</span>` : ""}<span class="mut">${esc(x.area)}${x.rep ? " · " + TASK_REP[x.rep] : ""}${x.min ? " · " + wpStd(x.min) : ""}</span></div>${blk ? `<div class="mut">wartet auf: ${esc(blk.title)}</div>` : pre && !x.done ? `<div class="mut">nach: ${esc(pre.title)} ✓</div>` : ""}${msr(x)}</div><button class="s tdone" data-a="toggle" data-id="${esc(x.id)}">${x.done ? "Wieder öffnen" : "✓ Erledigt"}</button></div>`;
  };
  return (
    `<div class="pghead"><h1>Aufgaben</h1><button class="p" data-a="newTask">${ic("plus")}Neu</button></div>` +
    taskGoalCard() +
    (o.length ? o.slice(0, taskLimit).map(card).join("") : '<p class="mut">Keine offenen Aufgaben. Lege die erste an.</p>') +
    (o.length > taskLimit ? `<div class="row"><button class="s" data-a="taskMore">Weitere ${Math.min(o.length - taskLimit, 40)} von ${o.length - taskLimit} Aufgaben anzeigen</button></div>` : "") +
    `<h2><span data-a="doneToggle">Erledigt (${d.length}) ${showDone ? "▾" : "▸"}</span></h2>` +
    (showDone ? d.slice(0, taskLimit).map(card).join("") + (d.length > taskLimit ? `<div class="row"><button class="s" data-a="taskMore">Weitere erledigte Aufgaben anzeigen (${d.length - taskLimit})</button></div>` : "") : "")
  );
}

/* Tagesziel (wie im Entwurf): Fortschrittsbalken aus echten Daten */
function taskGoalCard() {
  const dp = dayProgress();
  if (!dp.total) return "";
  return `<div class="tgoal" id="taskGoal"><div class="row sp"><b>Tagesziel</b><span class="mut">${dp.done} von ${dp.total} erledigt</span></div><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${dp.pct}"><span style="width:${dp.pct}%"></span></div></div>`;
}
function chain(id) {
  let m = S.memory.find((x) => x.id === id);
  while (m && m.supersedes) {
    const p = S.memory.find((x) => x.id === m.supersedes);
    if (!p) break;
    m = p;
  }
  const out = [];
  while (m) {
    out.push(m);
    m = S.memory.find((x) => x.id === m.supersededBy);
  }
  return out;
}
let MEM_VIEW = null; // ab 2.37: verwandte Einträge und mögliche Widersprüche (einmal je Liste berechnet)
function memRel(m) {
  if (!MEM_VIEW || !m.active || m.kind) return "";
  const w = MEM_VIEW.wid.get(m.id),
    r = (MEM_VIEW.links.get(m.id) || []).filter((o) => !w || !w.includes(o));
  return (w ? `<div class="mut mem-wid">⚠️ Möglicher Widerspruch zu ${w.slice(0, 2).map((o) => "„" + esc(o.title) + "“").join(", ")}${w.length > 2 ? " und " + (w.length - 2) + " weiteren" : ""}</div>` : "") + (r.length ? `<div class="mut mem-rel">Verwandt: ${r.map((o) => "„" + esc(o.title) + "“").join(" · ")}</div>` : "");
}
function mCard(m) {
  const v = m.supersedes || m.supersededBy;
  const chk = m.active && !m.kind ? memCheck(m) : [];
  return `<div class="card ${m.active ? "" : "old"}" data-mid="${esc(m.id)}"><div class="row sp"><b>${esc(m.title)}</b><span class="chip">${esc(m.kind ? "KI" : MEM_ART[memArt(m)] + " · " + m.cat)}</span></div>
<div class="mut">${stl(m.status)} · ${fmt(m.date)}${m.active ? "" : " · ersetzt"}${m.private ? " · 🔒 vertraulich" : ""}${chk.length ? ` · <span class="mem-chk">⚠️ ${esc(chk.join(", "))}</span>` : ""}</div>${m.text ? `<p>${esc(m.text)}</p>` : memIncomplete(m) ? `<p class="mem-leer warn-t">⚠️ Inhalt fehlt – bitte unter „Ändern“ ergänzen oder löschen. Die KI kennt sonst nur die Überschrift.</p>` : ""}
${memRel(m)}${m.reason ? `<div><span class="mut">Begründung:</span> ${esc(m.reason)}</div>` : ""}${m.result ? `<div><span class="mut">Ergebnis:</span> ${esc(m.result)}</div>` : ""}
${m.changeReason ? `<div><span class="mut">Grund der Änderung:</span> ${esc(m.changeReason)}</div>` : ""}
<div class="row" style="margin-top:8px">${m.active && !m.kind ? `<button class="s" data-a="editMem" data-id="${esc(m.id)}">Ändern</button>` : ""}${m.active && !m.kind && m.status !== "confirmed" ? `<button class="s" data-a="memOk" data-id="${esc(m.id)}">Bestätigen</button>` : ""}${v ? `<button class="s" data-a="hist" data-id="${esc(m.id)}">Verlauf</button>` : ""}${!m.kind ? `<button class="s" data-a="memDel" data-id="${esc(m.id)}">Löschen</button>` : ""}</div></div>`;
}
function memList() {
  const q = mf.q.toLowerCase();
  const dup = mf.chk ? new Set(memDupes().flat()) : null; // einmal berechnen (nicht je Eintrag)
  const l = S.memory
    .filter(
      (m) =>
        !m.deleted &&
        (mf.hist || m.active) &&
        (!mf.chk || (m.active && !m.kind && (memCheck(m).length || dup.has(m)))) &&
        (!mf.cat || m.cat === mf.cat) &&
        (!q || (m.title + " " + m.text + " " + m.reason + " " + m.result).toLowerCase().includes(q)),
    )
    .sort((a, b) => b.createdAt - a.createdAt);
  const wid = new Map();
  for (const [x, y] of memWidersprueche()) (wid.get(x.id) || wid.set(x.id, []).get(x.id)).push(y), (wid.get(y.id) || wid.set(y.id, []).get(y.id)).push(x);
  MEM_VIEW = { links: memLinks(), wid };
  return l.length
    ? l.map(mCard).join("")
    : '<p class="mut">Keine Einträge gefunden. Trage Wissen über Vivalink ein, damit die KI später darauf aufbauen kann.</p>';
}
function vMem() {
  // ab 2.44: Gedächtnis liegt unter „Mehr“ – Rückweg oben links
  return `<button class="s back" data-a="tab" data-id="more">‹ Mehr</button><div class="pghead"><h1>Gedächtnis</h1><button class="p" data-a="newMem">${ic("plus")}Neu</button></div>
<input id="q" placeholder="Suchen" value="${esc(mf.q)}">
<div class="chips"><button class="${mf.cat ? "" : "on"}" data-a="cat" data-id="">Alle</button>${CATS.map((c) => `<button class="${mf.cat === c ? "on" : ""}" data-a="cat" data-id="${esc(c)}">${c}</button>`).join("")}</div>
${memCareCard()}<label><input type="checkbox" id="hist" ${mf.hist ? "checked" : ""} style="width:auto;margin-right:6px">Auch ersetzte Einträge zeigen</label><div id="list">${memList()}</div>`;
}
/* Gedächtnis-Pflege: veraltete, ungeprüfte und doppelte Einträge auf einen Blick */
function memCareCard() {
  const L = memLive();
  const old = L.filter((m) => memCheck(m).includes("veraltet?")).length,
    unc = L.filter((m) => m.status !== "confirmed").length,
    wid = memWidersprueche().length,
    dup = memDupes().length - wid;
  if (!old && !unc && !dup && !wid) return "";
  return `<div class="card rec" id="memCare"><b>Gedächtnis pflegen</b><div class="mut">${[old ? old + " vielleicht veraltet" : "", unc ? unc + " ungeprüft" : "", wid ? pl(wid, "möglicher Widerspruch", "mögliche Widersprüche") : "", dup ? pl(dup, "mögliche Dublette", "mögliche Dubletten") : ""].filter(Boolean).join(" · ")} – bitte bestätigen, ändern oder löschen. Veraltetes nutzt die KI nur mit Vorbehalt.</div><button class="s" data-a="memChk">${mf.chk ? "Alle Einträge zeigen" : "Nur diese zeigen"}</button></div>`;
}

/* „Mehr“: kompakt gegliedert. Häufige Werkzeuge und Technik als Listenzeilen; selten Benötigtes eingeklappt.
   Der Auf-/Zu-Zustand der Gruppen bleibt beim Neuaufbau der Ansicht erhalten (nur im Arbeitsspeicher). */
const MORE_OPEN = new Set();
const lrow = (a, icon, ton, title, sub, extra = "") => `<button class="lrow" data-a="${a}"${extra}>${icBox(icon, ton)}<div><b>${title}</b><span class="mut">${sub}</span></div><span class="chev">${ic("chevron")}</span></button>`;
const mgrp = (id, icon, ton, title, sub, body) => `<details class="mgrp" id="mg-${id}"${MORE_OPEN.has(id) ? " open" : ""}><summary>${icBox(icon, ton)}<span>${title}<span class="mut">${sub}</span></span></summary>${body}</details>`;
function syncLine() {
  if (!syncUrl()) return "Vorbereitet, noch nicht freigegeben";
  const st = typeof SYNC_STATE !== "undefined" ? SYNC_STATE : null;
  if (!st) return "Ende-zu-Ende verschlüsselt · noch nicht gekoppelt";
  if (st.revoked) return "Dieses Gerät ist abgemeldet";
  return "Ende-zu-Ende verschlüsselt · " + (st.last ? "zuletzt " + new Date(st.last).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "noch kein Abgleich");
}
function vMore() {
  // aktueller Auf-/Zu-Zustand aus der Anzeige (das „toggle“-Ereignis kommt erst nach dem Neuaufbau an)
  for (const d of document.querySelectorAll("details.mgrp")) d.open ? MORE_OPEN.add(d.id.slice(3)) : MORE_OPEN.delete(d.id.slice(3));
  const gpu = "gpu" in navigator,
    oc = openConflicts(),
    th = themeGet();
  return `<h1>Mehr</h1><p class="mut" style="margin:0 2px 4px">Werkzeuge, Geräte und Einstellungen.</p>
${IS_TEST && typeof demoCard === "function" ? demoCard() : ""}<div class="sec">Wissen</div><div class="lgrp">${lrow("tab", "memory", "violett", "Gedächtnis", pl(S.memory.filter((m) => m.active).length, "aktiver Eintrag", "aktive Einträge") + " · Fakten, Entscheidungen, Ziele, Erkenntnisse", ' data-id="memory"')}</div>
<div class="sec">Werkzeuge</div><div class="lgrp">${lrow("fin", "finance", "gold", "Finanzen", "Einnahmen, laufende Kosten, Liquidität und Prognose – nur auf deinen Geräten")}${lrow("dat", "stripe", "blau", "Stripe und Besucherzahlen", "Monatssummen aus Stripe und Besuche der Webseite, nur lesend abgerufen")}${lrow("lage", "compass", "tuerkis", "Lage und Fristen", "Alle Bereiche und Fristen der nächsten 30 Tage")}${lrow("wp", "calendar", "mint", "Wochenplan", "Aufgaben und Zeitbedarf der Woche planen")}${lrow("dec", "decide", "violett", "Entscheidungen", "Optionen bewerten, Szenarien, Prüftermin – du entscheidest")}${lrow("lern", "bulb", "gold", "Lernstand der Empfehlungen", "Was umgesetzt, zurückgestellt oder wirksam war")}${lrow("report", "chart", "mint", "Wochenbericht", "Automatisch aus deinen Daten – ohne KI")}${lrow("monthRv", "calendar", "gold", "Monatsrückblick", "Monatsabschluss und Rückblick")}${lrow("kpi", "chart", "orange", "Kennzahlen aus der Verwaltung", "Zusammengefasste Kennzahlen automatisch übernehmen")}${lrow("mail", "mail", "rosa", "E-Mail-Antwort entwerfen", "Text einfügen, Entwurf kopieren, selbst in Gmail senden")}</div>
<div class="sec">Automatik und Geräte</div><div class="lgrp">${lrow("agent", "agent", "tuerkis", "Hintergrund-Agent", agentUrl() ? esc(agentTile()) + " · Eingang, Not-Aus, Protokoll" : "Vorbereitet, noch nicht freigegeben")}${lrow("sync", "sync", "blau", "Synchronisierung iPhone ↔ iPad", esc(syncLine()))}${lrow("auto", "shield", "mint", "Autonomie und Berechtigungen", "Ablauf, Stufen und widerrufbare Berechtigungen")}${lrow("snaps", "backup", "grau", "Automatische Sicherung", "Täglicher Sicherungspunkt der letzten 7 Tage – manuelle Backups sind nicht nötig")}</div>
${oc.length ? `<h2 id="konflikte">Datenkonflikte (${oc.length})</h2><p class="mut">Derselbe Eintrag wurde auf zwei Geräten unterschiedlich geändert. Bis zu deiner Entscheidung gilt die neuere Version. Nichts wurde gelöscht.</p>` + oc.map(conflictHtml).join("") : ""}
<div class="sec">Technik</div><div class="lgrp">${lrow("diag", "pulse", "rosa", "Diagnose", "Zustand, Speichertest, Integritätsprüfung, Fehlerprotokoll – ohne Inhalte")}${lrow("aiTest", "cpu", "violett", "KI-Test auf diesem Gerät", "WebGPU: " + (gpu ? "verfügbar" : "nicht verfügbar") + " · lokales Modell testen, Daten bleiben unverändert")}${oc.length ? "" : `<div class="lrow">${icBox("conflict", "grau")}<div><b>Datenkonflikte</b><span class="mut">Keine offenen Konflikte.</span></div></div>`}</div>
<div class="sec">Darstellung</div><div class="card"><label>Erscheinungsbild</label><div class="seg" role="group" aria-label="Erscheinungsbild">${Object.entries(THEMES)
    .map(([k, n]) => `<button class="${th === k ? "on" : ""}" data-a="theme" data-id="${k}"${th === k ? ' aria-pressed="true"' : ' aria-pressed="false"'}>${n}</button>`)
    .join("")}</div><label for="ac">Akzentfarbe der App</label><input type="color" id="ac" value="${esc(S.accent || "#0f766e")}" style="height:48px;padding:4px"></div>
<div class="sec">Selten benötigt</div>${mgrp(
    "daten",
    "transfer",
    "grau",
    "Daten übertragen (optional)",
    "Backup kopieren, als Datei sichern oder einfügen",
    `<p class="mut">Deine Geräte gleicht die Synchronisierung automatisch ab. Ein Backup brauchst du nur, um Daten ohne Synchronisierung auf ein anderes Gerät zu übertragen. Es enthält auch vertrauliche Einträge – nur in einer <b>gesperrten Notiz</b> oder als Datei aufbewahren.</p>
<div class="row"><button class="p" data-a="exp">Backup kopieren</button><button data-a="expFile">Als Datei sichern</button></div>
<label style="display:block;margin-top:12px" for="imp">Backup einfügen, prüfen und zusammenführen</label><textarea id="imp" placeholder="Backup-Text hier einfügen"></textarea><div class="row"><button data-a="chkImp">Backup prüfen</button><button data-a="imp">Zusammenführen</button></div><div id="impRes"></div>
${PREIMP ? `<p class="mut">Rückgängig-Punkt vom ${new Date(PREIMP.at).toLocaleString("de-DE")} (${esc(PREIMP.label || "Import")}).</p><button data-a="undoImp">Letzten Import rückgängig machen</button>` : ""}`,
  )}${mgrp(
    "kopie",
    "lock",
    "grau",
    "Sicherheitskopie vor dem Update",
    SAFE ? "Vorhanden vom " + new Date(SAFE.at).toLocaleDateString("de-DE") : "Keine vorhanden",
    `<p class="mut">${SAFE ? "Automatische Kopie vom Stand vor dem Update auf Datenversion " + esc(SAFE.to || 2) + " vom " + new Date(SAFE.at).toLocaleDateString("de-DE") + ". Beim Wiederherstellen gehen später eingetragene Daten verloren (vorher wird ein Rückgängig-Punkt angelegt)." : "Keine automatische Sicherheitskopie vorhanden."}</p>${SAFE ? '<button data-a="restore">Stand vor dem Update wiederherstellen</button>' : ""}`,
  )}${mgrp("schutz", "shield", "grau", "Datenschutz", "Welche Daten wohin gehen", privacyHtml())}<p class="mut" style="text-align:center;margin-top:18px">Version ${APP_VERSION} · Datenversion ${SCHEMA}</p>`;
}
document.addEventListener(
  "toggle",
  (e) => {
    const d = e.target;
    if (!d || !d.matches || !d.matches("details.mgrp")) return;
    const id = d.id.slice(3);
    if (d.open) MORE_OPEN.add(id);
    else MORE_OPEN.delete(id);
  },
  true,
);

let LAST_ACC = null;
function render() {
  FIND_MEMO = {};
  let v;
  try {
    v = { home: vHome, tasks: vTasks, memory: vMem, studio: vStudio, ai: vKi, more: vMore }[tab]();
  } finally {
    FIND_MEMO = null;
  }
  $("#app").innerHTML = (IS_TEST ? '<div class="testbar">TESTVERSION · nur künstliche Testdaten · getrennt von deiner Vivalink AI</div>' : "") + v;
  const acc = S.accent || "#0f766e";
  if (acc !== LAST_ACC) {
    document.documentElement.style.setProperty("--ac", acc);
    LAST_ACC = acc;
  }
  const navEl = $("#nav");
  if (navEl.dataset.tab !== tab || !navEl.firstChild) {
    navEl.dataset.tab = tab;
    navEl.innerHTML = [
      ["home", "Start", "home"],
      ["tasks", "Aufgaben", "tasks"],
      ["studio", "Insta", "studio"],
      ["ai", "KI-Chat", "chat"],
      ["more", "Mehr", "more"],
    ]
      // ab 2.44: Gedächtnis liegt unter „Mehr“ – dort bleibt „Mehr“ markiert
      .map((x) => {
        const on = tab === x[0] || (x[0] === "more" && tab === "memory");
        return `<button class="${on ? "on" : ""}" data-a="tab" data-id="${esc(x[0])}"${on ? ' aria-current="page"' : ""}>${ic(x[2])}<span>${x[1]}</span></button>`;
      })
      .join("");
  }
  if (tab === "studio") paintThumbs();
}
/* ab 2.36.1: lange oder aufklappbare Fenster bekommen oben eine mitlaufende „Schließen“-Leiste (gleiche Wirkung wie der
   Knopf unten). Nur bei Fenstern mit normalem Schließen-Knopf – Editoren mit eigener Sicherheitsabfrage bleiben unverändert. */
const SHEET_BAR = '<div class="shbar"><button class="s" data-a="close">Schließen</button></div>';
const sheet = (h) => {
  const s = $("#sheet");
  s.className = "sheet";
  s.innerHTML = "<div>" + h + "</div>";
  s.hidden = false;
  sheetSnapWatch(s);
  // ab 2.38: auch lange Fenster ohne eigenen „Schließen“-Knopf (z. B. mit „Zurück“) bekommen die Leiste; Editoren nicht
  if (h.includes('class="ed')) return;
  const d = s.firstChild;
  if (h.includes("<details") || d.scrollHeight > d.clientHeight + 40) d.insertAdjacentHTML("afterbegin", SHEET_BAR);
  sheetSnap();
};
/* ab 2.38: Unschärfe in WebKit. Das Fenster ist unten verankert; hat es eine Höhe mit Nachkommastellen (z. B. 92 % von
   844 px = 776,48 px), liegt die eigene Scroll-Ebene auf einer halben Pixelposition und Safari zeichnet alle Texte darin
   weich. Die Höhe wird deshalb auf ganze Pixel gerundet – bei jeder Inhaltsänderung und Größenänderung. */
let SHEET_OBS = null;
function sheetSnap() {
  const s = $("#sheet"),
    d = s && !s.hidden && s.firstChild;
  if (!d || !d.style) return;
  d.style.height = "";
  const h = d.getBoundingClientRect().height;
  if (!(h % 1)) return;
  const max = parseFloat(getComputedStyle(d).maxHeight);
  d.style.height = (max && h >= max - 1 ? Math.floor(h) : Math.ceil(h)) + "px"; // an der Höchstgrenze abrunden
}
function sheetSnapWatch(s) {
  if (SHEET_OBS || typeof MutationObserver === "undefined") return;
  let t = 0;
  const later = () => (t ? 0 : (t = requestAnimationFrame(() => ((t = 0), sheetSnap()))));
  SHEET_OBS = new MutationObserver(later);
  SHEET_OBS.observe(s, { childList: true, subtree: true, attributes: true, attributeFilter: ["open", "hidden", "class"] });
  s.addEventListener("toggle", later, true);
  window.addEventListener("resize", later);
}
const close = () => {
  $("#sheet").hidden = true;
};
const opts = (l, s) => l.map((x) => `<option ${x === s ? "selected" : ""}>${x}</option>`).join("");

let taskEdit = null;
function taskForm(x) {
  taskEdit = x ? x.id : null;
  x = x || { prio: "mittel", area: "App", due: "", after: "" };
  const pre = liveTasks()
    .filter((y) => !y.done && y.id !== taskEdit && !(taskEdit && makesCycle(taskEdit, y.id)))
    .map((y) => `<option value="${esc(y.id)}" ${y.id === x.after ? "selected" : ""}>${esc(y.title.slice(0, 60))}</option>`)
    .join("");
  sheet(
    `<h1>${taskEdit ? "Aufgabe bearbeiten" : "Neue Aufgabe"}</h1><label>Was ist zu tun?</label><input id="t-t" value="${esc(x.title || "")}">${taskEdit && typeof aufgabeEinordnen === "function" ? ((k) => `<div class="mut aufg-art" id="t-art" data-art="${k.art}">Einordnung: ${esc(AUFG_ART[k.art])} – ${esc(k.grund)}${k.geschuetzt ? " · geschützte Frist" : ""}</div>`)(aufgabeEinordnen(x)) : ""}<label>Priorität</label><select id="t-p">${opts(["hoch", "mittel", "niedrig"], x.prio)}</select><label>Bereich</label><select id="t-a">${opts(CATS, CATS.includes(x.area) ? x.area : "App")}</select><label>Frist (optional)</label><input type="date" id="t-d" value="${esc(x.due || "")}"><label for="t-min">Zeitbedarf in Minuten (optional)</label><input id="t-min" type="number" inputmode="numeric" min="5" max="2400" step="5" placeholder="Richtwert 30" value="${x.min ? esc(String(x.min)) : ""}"><label for="t-rep">Wiederholen</label><select id="t-rep"><option value="">nicht wiederholen</option>${Object.entries(TASK_REP).map(([k, n]) => `<option value="${k}"${x.rep === k ? " selected" : ""}>${n}</option>`).join("")}</select><label>Erst nach dieser Aufgabe (optional)</label><select id="t-after"><option value="">– keine –</option>${pre}</select><div class="row"><button class="p" data-a="saveTask">Speichern</button><button data-a="close">Abbrechen</button>${taskEdit ? '<button data-a="delTask">Löschen</button>' : ""}</div>`,
  );
}
function memForm(o) {
  editId = o ? o.id : null;
  o = o || { cat: "Ziele", status: "confirmed", date: today() };
  sheet(`<h1>${editId ? "Eintrag ändern" : "Neuer Eintrag"}</h1>${editId ? `<div class="card rec warn">Der alte Eintrag bleibt als Vorgänger erhalten. Du siehst später, was sich wann und warum geändert hat.</div>` : ""}
<label>Art</label><select id="f-art">${Object.entries(MEM_ART)
    .map(([k, n]) => `<option value="${k}" ${k === memArt(o) ? "selected" : ""}>${n}</option>`)
    .join("")}</select><label>Kategorie</label><select id="f-cat">${opts(CATS, CATS.includes(o.cat) ? o.cat : "Ziele")}</select><label>Titel</label><input id="f-title" value="${esc(o.title)}"><label>Inhalt</label><textarea id="f-text">${esc(o.text)}</textarea>
<label>Wie sicher ist das?</label><select id="f-st">${Object.keys(STL)
    .map((k) => `<option value="${k}" ${k === o.status ? "selected" : ""}>${STL[k]}</option>`)
    .join("")}</select>
<label>Datum</label><input type="date" id="f-date" value="${esc(o.date)}"><label>Begründung (warum?)</label><textarea id="f-re">${esc(o.reason)}</textarea><label>Ergebnis (was kam heraus?)</label><textarea id="f-res">${esc(o.result)}</textarea><label><input type="checkbox" id="f-pv" ${o.private ? "checked" : ""} style="width:auto;margin-right:6px">Vertraulich oder personenbezogen (wird nie in Arbeitsaufträge übernommen)</label>
${editId ? `<label>Warum änderst du das? (Pflicht)</label><textarea id="f-cr"></textarea>` : ""}<div class="row"><button class="p" data-a="saveMem">Speichern</button><button data-a="close">Abbrechen</button></div>`);
}
function histView(id) {
  const c = chain(id).reverse();
  sheet(
    `<h1>Verlauf</h1><div class="tl">${c.map((m, i) => `<div class="card ${m.active ? "" : "old"}"><b>${m.active ? "Aktuell" : "Früher"}: ${esc(m.title)}</b><div class="mut">${fmt(m.date)} · ${stl(m.status)}</div>${m.text ? `<p>${esc(m.text)}</p>` : ""}${memRel(m)}${m.reason ? `<div><span class="mut">Begründung:</span> ${esc(m.reason)}</div>` : ""}${m.result ? `<div><span class="mut">Ergebnis:</span> ${esc(m.result)}</div>` : ""}${m.changeReason ? `<div><span class="mut">Warum geändert:</span> ${esc(m.changeReason)}</div>` : ""}</div>`).join("")}</div><button data-a="close">Schließen</button>`,
  );
}

/* Datenschutzhinweis entsprechend der tatsächlichen Datenverarbeitung (je nach eingerichteten Diensten) */
function privacyHtml() {
  const on = (x) => (x ? "eingerichtet" : "nicht eingerichtet");
  const sync = !!(typeof syncUrl === "function" && syncUrl() && typeof SYNC_STATE !== "undefined" && SYNC_STATE);
  const kpi = !!(typeof KPI_STATE !== "undefined" && KPI_STATE);
  return `<div class="card" id="privacy"><p class="mut"><b>Auf diesem Gerät</b> liegen alle Daten (Aufgaben, Gedächtnis, Kennzahlen, Chats, Einstellungen). Das technische Protokoll und das Sprachmodus-Protokoll enthalten keine Inhalte und bleiben auf dem Gerät.</p>
<p class="mut"><b>Gerätesynchronisierung</b> (${on(sync)}): Ende-zu-Ende-verschlüsselt über deinen Cloudflare-Worker „vivalink-sync“. Der Server speichert nur verschlüsselte Daten, die er nicht lesen kann.</p>
<p class="mut"><b>Verwaltungsanbindung</b> (${kpi ? "gekoppelt" : "nicht gekoppelt"}): Die App ruft nur zusammengefasste Kennzahlen aus der Verwaltung (Supabase) ab – ohne Namen oder Kontaktdaten – und schreibt nichts dorthin.</p>
<p class="mut"><b>KI-Modell</b> (${KI_ON ? "eingeschaltet" : "ausgeschaltet"}): Nur wenn eingeschaltet, gehen deine Fragen, der Verlauf des aktuellen Chats, das freigegebene Unternehmensprofil und Daten der in den KI-Einstellungen freigegebenen Bereiche (inkl. ausgewählter Gedächtniseinträge) über deinen Worker „vivalink-ki“ an Cloudflare Workers AI (Llama 3.3 70B); im Sprachmodus zusätzlich die Aufnahme zur Spracherkennung (Whisper). Der Worker speichert keine Inhalte; laut Cloudflare werden sie nicht zum Training verwendet. Vertrauliche Gedächtniseinträge werden nie übermittelt.</p>
<p class="mut"><b>Geplante Claude-Aufgaben</b> (Aufgaben-Postfach, falls eingerichtet): Wochenanalyse und Instagram-Entwürfe mit zusammengefassten Kennzahlen, Aufgaben und Befunden – ohne vertrauliche Einträge und ohne Personendaten.</p>
<p class="mut">Instagram-Beiträge werden nicht automatisch veröffentlicht. Es werden keine Daten an Werbe- oder Analysedienste gesendet.</p></div>`;
}
