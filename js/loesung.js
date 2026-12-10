/* ab 2.37: Problemlösung je Hinweis (feste Regeln, keine zusätzliche KI-Anfrage, nichts verlässt das Gerät).
   Ablauf: erkennen (Regelmotor) → Ursache → Wissen aus dem Gedächtnis → vorhandene Aufgaben und Entscheidungen →
   Voraussetzungen → Lösungswege vergleichen → konkrete Lösung vorbereiten → übernehmen → Ergebnis festhalten.
   Autonomie unverändert: Die App ändert Daten nur in den bestehenden automatischen Stufen (Sicherungspunkt, eindeutige
   Datenfehler). Vorbereitete Lösungen übernimmt nur der Gründer mit einem Tipp (Stufe 2, mit Rückgängig-Punkt und
   Aktionsprotokoll). Außenwirkung (E-Mail, Instagram, Zahlungen, Verträge, externe Konten) bleibt ausgeschlossen. */

/* ---------- Dringlichkeitsklassen ---------- */
const LSG_KLASSE = { dringend: "Dringend", normal: "Offen", langfristig: "Langfristig" };
/* Langfristig: Verbesserungen ohne Termin; dringend: hohe Schwere oder Termin in ≤ 2 Tagen */
const LSG_LANG = /^(m-nv|g-gap|g-un|g-eo|ig-rate|ig-brand|t-st|lt-|m-st-|sys-err)/;
function lsgKlasse(f) {
  if (f.wait) return "langfristig";
  if (f.sev >= 3 || (f.frist != null && f.frist <= 2) || f.unlocks) return "dringend";
  if (f.sev <= 0 || (f.stale && f.sev < 3) || (f.sev <= 1 && LSG_LANG.test(f.id))) return "langfristig";
  return "normal";
}

/* ---------- Datenlage einer Kennzahl: fehlend, bestätigt 0, Wert ---------- */
function datenlage(m) {
  const c = m && cur(m);
  if (!c) return { art: "fehlt", text: "Kein aktueller Wert – fehlende Daten sind kein Rückgang." };
  if (Number(c.value) === 0)
    return c.status === "confirmed" || isVw(c)
      ? { art: "null", text: "Bestätigter Wert 0 (" + fmt(c.date) + ") – kein Datenfehler." }
      : { art: "null?", text: "Wert 0 ist nicht bestätigt – prüfen, ob die Erfassung fehlt oder es wirklich 0 war." };
  return { art: "wert", text: "" };
}

/* ---------- Ursachen (Annahmen) je Hinweis ohne erklärten Hintergrund ---------- */
const LSG_URSACHE = {
  "t-od": "Fristen waren zu knapp geplant oder andere Arbeit hatte Vorrang.",
  "t-focus": "Neue Aufgaben werden standardmäßig hoch eingestuft, ältere nicht herabgestuft.",
  "t-hn": "Beim Anlegen wurde keine Frist vergeben.",
  "t-wk": "Die Wochenplanung fehlt – Aufgaben ohne nahe Frist geraten aus dem Blick.",
  "t-st": "Die Aufgabe ist zu groß, unklar oder nicht mehr wichtig.",
  "g-leer": "Beim Speichern wurde nur die Überschrift übernommen.",
  "g-wid": "Eine Angabe hat sich geändert, der ältere Eintrag wurde nicht ersetzt.",
  "ig-wait": "Entwürfe werden vorbereitet, die Freigabe steht noch aus.",
  "sys-cf": "Derselbe Eintrag wurde auf zwei Geräten unterschiedlich geändert.",
};

/* ---------- Vorbereitete Lösungen (nur Vorschlag; übernommen wird nur durch Tippen) ---------- */
const LSG_PRIO = { hoch: 0, mittel: 1, niedrig: 2 };
const lsgOpen = (T = S) => (T.tasks || []).filter((x) => !x.done && !x.deleted);
/* Neue Fristen verteilen: höchstens 2 Aufgaben je Werktag, wichtige zuerst, ab morgen; Wochenenden ausgelassen.
   Abhängigkeiten („erst nach“) bleiben gewahrt: eine Aufgabe liegt immer mindestens einen Werktag nach ihrer Vorgängerin. */
function lsgFristen(L, start = 1) {
  const out = [],
    perDay = {},
    at = new Map(),
    ids = new Set(L.map((x) => x.id)),
    t0 = today(),
    tage = [],
    tag = (d) => {
      if (!tage[d]) {
        const due = addDays(t0, d),
          wd = new Date(due + "T12:00").getDay();
        tage[d] = [due, wd !== 0 && wd !== 6];
      }
      return tage[d];
    },
    rest = [...L].sort((a, b) => (LSG_PRIO[a.prio] ?? 1) - (LSG_PRIO[b.prio] ?? 1) || String(a.due || "").localeCompare(String(b.due || "")));
  while (rest.length) {
    let i = rest.findIndex((x) => !x.after || !ids.has(x.after) || at.has(x.after));
    if (i < 0) i = 0; // Kreis (sollte es nicht geben): nicht hängen bleiben
    const x = rest.splice(i, 1)[0];
    let d = Math.max(start, at.has(x.after) ? at.get(x.after) + 1 : start),
      due;
    // ab 2.37.0: Datum und Wochentag je Tag nur einmal berechnen (vorher je Versuch – spürbar bei vielen Aufgaben)
    for (;;) {
      const t = tag(d);
      due = t[0];
      if (t[1] && (perDay[due] || 0) < 2) break;
      d++;
    }
    perDay[due] = (perDay[due] || 0) + 1;
    at.set(x.id, d);
    out.push({ id: x.id, title: x.title, alt: x.due || "", neu: due });
  }
  return out;
}
const lsgListe = (P) => P.slice(0, 3).map((p) => `„${p.title.slice(0, 40)}“ → ${fmt(p.neu)}`).join(", ") + (P.length > 3 ? ` und ${P.length - 3} weitere` : "");

/* Ergänzung für einen Gedächtniseintrag ohne Inhalt: nur aus bestätigtem, nicht vertraulichem Wissen;
   sonst wird genau benannt, was fehlt. Nichts wird erfunden. */
const LSG_MEM_FEHLT = {
  ziel: "Zielwert, Frist und woran du den Erfolg misst",
  entscheidung: "Was entschieden wurde, wann und warum",
  praeferenz: "Was du bevorzugst und in welchen Fällen",
  erfahrung: "Was passiert ist und was du daraus gelernt hast",
  fakt: "Die Aussage selbst (z. B. Wert, Ort, Zeitpunkt) und woher sie stammt",
};
function memErgaenzung(m, T = S) {
  const w = memWords(m.title);
  let best = null,
    bs = 0;
  if (w.length)
    for (const x of memLive(T)) {
      if (x === m || x.private || x.status !== "confirmed" || !String(x.text || "").trim()) continue;
      const hay = memWords(x.title + " " + x.text);
      const hit = w.filter((y) => hay.includes(y)).length;
      // mindestens die Hälfte der Wörter der Überschrift muss im bestätigten Eintrag vorkommen
      if (hit / w.length >= 0.5 && hit > bs) (best = x), (bs = hit);
    }
  if (best) return { text: String(best.text).trim().slice(0, 600), quelle: best.title, id: best.id };
  return { fehlt: LSG_MEM_FEHLT[memArt(m)] || LSG_MEM_FEHLT.fakt };
}

/* Je Hinweis: vorbereitete Lösung { t, label, apply(T) → Zahl der Änderungen } oder fehlende Angabe { fehlt } */
function lsgVorbereitet(f, T = S) {
  const t = today(),
    open = lsgOpen(T);
  if (f.id === "t-od") {
    const P = lsgFristen(open.filter((x) => x.due && x.due < t));
    if (!P.length) return null;
    const von = P.reduce((a, p) => (p.neu < a ? p.neu : a), P[0].neu),
      bis = P.reduce((a, p) => (p.neu > a ? p.neu : a), P[0].neu);
    return {
      kurz: "Neue Fristen für " + pl(P.length, "überfällige Aufgabe", "überfällige Aufgaben") + " zwischen " + fmt(von) + " und " + fmt(bis) + " (höchstens 2 je Werktag, Abhängigkeiten beachtet)",
      t: "Neue Fristen für " + pl(P.length, "überfällige Aufgabe", "überfällige Aufgaben") + ", höchstens 2 je Werktag: " + lsgListe(P),
      label: "Neue Fristen übernehmen",
      apply: (T2) => P.reduce((n, p) => n + lsgSet(T2, p.id, { due: p.neu }), 0),
    };
  }
  if (f.id === "t-hn") {
    const P = lsgFristen(open.filter((x) => x.prio === "hoch" && !x.due), 2);
    if (!P.length) return null;
    return { t: "Fristen für " + pl(P.length, "wichtige Aufgabe", "wichtige Aufgaben") + ": " + lsgListe(P), label: "Fristen übernehmen", apply: (T2) => P.reduce((n, p) => n + lsgSet(T2, p.id, { due: p.neu }), 0) };
  }
  if (f.id === "t-focus") {
    const hi = open.filter((x) => x.prio === "hoch").sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
    const keep = hi.slice(0, 3),
      down = hi.slice(3);
    if (!down.length) return null;
    return {
      t: "Hoch bleiben die 3 mit der nächsten Frist (" + keep.map((x) => "„" + x.title.slice(0, 30) + "“").join(", ") + "); " + pl(down.length, "Aufgabe wird", "Aufgaben werden") + " auf „mittel“ gesetzt.",
      label: "Prioritäten übernehmen",
      apply: (T2) => down.reduce((n, x) => n + lsgSet(T2, x.id, { prio: "mittel" }), 0),
    };
  }
  if (f.id === "t-wk") {
    const x = [...open].sort((a, b) => (LSG_PRIO[a.prio] ?? 1) - (LSG_PRIO[b.prio] ?? 1) || String(a.due || "9999").localeCompare(String(b.due || "9999")))[0];
    if (!x) return null;
    const P = lsgFristen([x], 2);
    return { t: "Die wichtigste offene Aufgabe „" + x.title.slice(0, 50) + "“ bekommt die Frist " + fmt(P[0].neu) + ".", label: "Frist übernehmen", apply: (T2) => lsgSet(T2, x.id, { due: P[0].neu }) };
  }
  if (f.id === "g-leer") {
    const L = memLive(T).filter(memIncomplete);
    const E = L.map((m) => ({ m, e: memErgaenzung(m, T) }));
    const ok = E.filter((x) => x.e.text);
    const teile = E.slice(0, 3).map((x) => (x.e.text ? `„${x.m.title}“: Inhalt aus dem bestätigten Eintrag „${x.e.quelle}“` : `„${x.m.title}“ – es fehlt: ${x.e.fehlt}`));
    if (!ok.length) return { fehlt: teile.join(" · ") };
    return {
      t: teile.join(" · ") + ". Übernommene Texte gelten als Einschätzung, bis du sie bestätigst.",
      label: "Ergänzungen übernehmen",
      apply: (T2) =>
        ok.reduce((n, x) => {
          const m = (T2.memory || []).find((y) => y.id === x.m.id);
          if (!m || !memIncomplete(m)) return n;
          m.text = x.e.text;
          m.status = "estimate";
          m.changeReason = "Ergänzt aus dem bestätigten Eintrag „" + x.e.quelle + "“ (vorbereitet von der App, übernommen durch dich)";
          touch(m);
          return n + 1;
        }, 0),
    };
  }
  if (f.id === "g-wid") {
    const W = memWidersprueche(T).map(([a, b]) => memNeuer(a, b));
    if (!W.length) return null;
    return {
      t: W.slice(0, 3).map(([n, o]) => `„${n.title}“ (${fmt(n.date)}) gilt, „${o.title}“ (${fmt(o.date)}) wird als ersetzt markiert`).join(" · ") + ". Der ältere Eintrag bleibt im Verlauf erhalten.",
      label: "Neuere Angabe übernehmen",
      apply: (T2) =>
        W.reduce((k, [n, o]) => {
          const N = (T2.memory || []).find((y) => y.id === n.id),
            O = (T2.memory || []).find((y) => y.id === o.id);
          if (!N || !O || O.active === false || N.active === false) return k;
          O.active = false;
          O.supersededBy = N.id;
          N.supersedes = N.supersedes || O.id;
          N.changeReason = N.changeReason || "Ersetzt „" + O.title + "“ (Widerspruch, von dir bestätigt)";
          touch(O);
          touch(N);
          return k + 1;
        }, 0),
    };
  }
  if (f.id === "mt-ms") return { fehlt: f.why[0].replace(/^Fehlt: /, "") + " des nächsten Meetups – nur du kennst diese Angaben." };
  return null;
}
function lsgSet(T, id, patch) {
  const x = (T.tasks || []).find((y) => y.id === id && !y.deleted);
  if (!x) return 0;
  Object.assign(x, patch);
  touch(x);
  return 1;
}

/* ---------- Gesamter Lösungsweg eines Hinweises ---------- */
/* ab 2.37.0: Kandidaten für „vorhandenes Wissen“ je Darstellung nur einmal bestimmen (nicht je Karte) */
function lsgWissenBasis(T) {
  const calc = () => memLive(T).filter((m) => !m.private && !memIncomplete(m));
  if (T !== S || !FIND_MEMO) return calc();
  return FIND_MEMO.wb || (FIND_MEMO.wb = calc());
}
function lsgPlan(f0, T = S) {
  const f = f0.measures ? f0 : enrich(f0);
  const ursache = LSG_URSACHE[f.id] || (f.causes && f.causes[0]) || null;
  // Bezug im Gedächtnis: bis zu 2 Einträge (Entscheidungen und Ziele bevorzugt), keine vertraulichen
  const w = memWords(f.title + " " + f.action);
  const wissen = w.length
    ? lsgWissenBasis(T)
        .map((m) => [m, memScore(m, w)])
        .filter(([, s]) => s >= 3)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([m]) => MEM_ART[memArt(m)] + ": " + m.title)
    : [];
  const vorhanden = f.g !== "task" && !/^ms-/.test(f.id) && typeof recTask === "function" ? recTask(f) : null;
  const vb = lsgVorbereitet(f, T);
  const optionen = (f.measures || []).slice(0, 2).map((m) => m.t + " (Aufwand " + LV[m.a] + ")");
  const aussen = f.g === "studio" || /instagram|e-mail|veröffentlich/i.test(f.action);
  const entscheidung = vb && vb.apply ? "Nur deine Bestätigung – interne Änderung, mit Rückgängig-Punkt" : vb && vb.fehlt ? "Nur die fehlende Angabe" : aussen ? "Ja – Außenwirkung, nur durch dich" : f.sev >= 2 ? "Ja – Weg wählen oder als Aufgabe planen" : "Nein – kann warten";
  return { ursache, wissen, vorhanden, voraussetzung: f.wait || null, optionen, vb, entscheidung };
}

/* Darstellung (in fCard): sichtbar nur „Vorbereitet“ bzw. „Es fehlt“, der Rest eingeklappt im Detailbereich */
function lsgKopf(f, P) {
  if (!P.vb) return "";
  if (P.vb.fehlt) return `<div class="lsg lsg-f"><b>Es fehlt:</b> ${esc(P.vb.fehlt)}</div>`;
  return `<div class="lsg"><b>Lösung vorbereitet:</b> ${esc(P.vb.t)}</div>`;
}
function lsgDetail(f, P) {
  const z = (k, v) => (v ? `<div class="mut"><b>${k}:</b> ${esc(v)}</div>` : "");
  return (
    `<div class="mut" style="margin-top:6px"><b>Lösungsweg</b> <span class="chip">${LSG_KLASSE[f.klasse || "normal"]}</span></div>` +
    z("Ursache (Annahme)", P.ursache) +
    z("Bezug im Gedächtnis", P.wissen.join(" · ")) +
    z("Bereits als Aufgabe", P.vorhanden && P.vorhanden.title) +
    z("Voraussetzung", P.voraussetzung) +
    z("Wege", P.optionen.join(" · ")) +
    z("Entscheidung nötig", P.entscheidung)
  );
}

let LSG_LAST = null; // zuletzt übernommene Lösung (nur Arbeitsspeicher) – für „Rückgängig“ direkt auf der Startseite
function lsgUndoHtml(now = Date.now()) {
  if (!LSG_LAST || now - LSG_LAST.at > 10 * 60e3 || typeof PREIMP === "undefined" || !PREIMP || PREIMP.at > LSG_LAST.at + 5e3 || PREIMP.at < LSG_LAST.at - 60e3) return "";
  return `<div class="card rec ok lsgu"><div>✓ ${esc(LSG_LAST.text)}</div><div class="row"><button class="s" data-a="undoImp">Rückgängig machen</button></div></div>`;
}
/* Vorbereitete Lösung übernehmen (nur durch den Gründer; Rückgängig-Punkt, Aktionsprotokoll, Ergebnis wird geprüft) */
async function lsgApply(fid) {
  const f = findings().find((x) => x.id === fid);
  const vb = f && lsgVorbereitet(f);
  if (!vb || !vb.apply) return { ok: false, error: "Nichts mehr zu übernehmen – der Hinweis hat sich erledigt." };
  return act("plan.apply", "gruender", async () => {
    if (!(await makeUndoPoint("Vor vorbereiteter Lösung"))) return { ok: false, error: "Rückgängig-Punkt nicht möglich – nichts verändert" };
    const n = vb.apply(S);
    FIND_MEMO = null;
    const weg = !findingsCalc().some((x) => x.id === fid); // Ergebnis prüfen: Ist der Hinweis verschwunden?
    // im Aktionsprotokoll (Gerät) festgehalten – kein neues Datenfeld, das Datenformat bleibt unverändert
    return { ok: true, n, weg, detail: (weg ? "erledigt: " : "teilweise: ") + f.title + " (" + n + " geändert)" };
  });
}

/* ---------- Lernstand: Was ist aus Empfehlungen geworden? (nur belegte Zählungen, keine Ursachenbehauptung) ---------- */
function lernstand(T = S, now = Date.now()) {
  const t = today(),
    sg = T.suggest || {},
    tasks = (T.tasks || []).filter((x) => !x.deleted && (x.fid || x.src === "regelmotor" || x.src === "massnahme")),
    neunzig = now - 90 * 864e5;
  const umgesetzt = tasks.filter((x) => x.done && (x.doneAt || 0) >= neunzig).length;
  const offen = tasks.filter((x) => !x.done).length;
  const spaeter = Object.values(sg).filter((s) => s && s.mode === "later" && s.until > t).length;
  const nicht = Object.values(sg).filter((s) => s && s.mode === "nope").length;
  const ms = (T.tasks || []).filter((x) => !x.deleted && x.measure && x.measure.outcome);
  const mz = (o) => ms.filter((x) => x.measure.outcome === o).length;
  const F = typeof findings === "function" ? findings() : [];
  const bleibt = F.filter((f) => f.stale).length;
  const loesungen = (typeof ACTIONS !== "undefined" ? ACTIONS : []).filter((a) => a.name === "plan.apply" && a.ok && a.at >= neunzig);
  const entsch = memLive(T).filter((m) => memArt(m) === "entscheidung");
  return {
    umgesetzt,
    offen,
    spaeter,
    nicht,
    bleibt,
    wirksam: mz("wirksam"),
    unklar: mz("unklar"),
    unwirksam: mz("nicht-wirksam"),
    massnahmen: ms.length,
    loesungen: loesungen.length,
    geloest: loesungen.filter((a) => /^erledigt: /.test(a.detail || "")).length,
    entscheidungen: entsch.length,
    mitErgebnis: entsch.filter((m) => String(m.result || "").trim()).length,
  };
}
const LERN_MIN = 3; // darunter keine Aussage über Wirksamkeit
function lernstandHtml(T = S) {
  const L = lernstand(T);
  const z = (n, l) => `<div class="row sp lsz"><span>${l}</span><b>${n}</b></div>`;
  const wirk = L.massnahmen < LERN_MIN ? `Zu wenig Daten für eine Aussage zur Wirksamkeit (${pl(L.massnahmen, "ausgewertete Maßnahme", "ausgewertete Maßnahmen")}, nötig sind mindestens ${LERN_MIN}).` : `${L.wirksam} von ${L.massnahmen} ausgewerteten Maßnahmen haben nach deiner Einschätzung gewirkt, ${L.unwirksam} nicht, ${L.unklar} unklar. Zeitlicher Zusammenhang, keine bewiesene Ursache.`;
  return `<div class="card" id="lernstand"><b>Lernstand der Empfehlungen</b><div class="mut">Was aus Hinweisen und Maßnahmen geworden ist (letzte 90 Tage, nur auf diesem Datenstand gezählt).</div>
${z(L.umgesetzt, "Umgesetzt (als Aufgabe erledigt)")}${z(L.loesungen, "Vorbereitete Lösungen übernommen" + (L.loesungen ? " – davon " + L.geloest + " sofort erledigt" : ""))}${z(L.offen, "Noch offen als Aufgabe")}${z(L.spaeter, "Zurückgestellt („Später“)")}${z(L.nicht, "Nicht relevant")}${z(L.bleibt, "Bestehen seit über 21 Tagen")}${z(L.entscheidungen, "Festgehaltene Entscheidungen" + (L.entscheidungen ? " – " + L.mitErgebnis + " mit Ergebnis" : ""))}
<div class="mut" style="margin-top:6px">${esc(wirk)}</div></div>`;
}
