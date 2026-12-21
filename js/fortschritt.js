/* ab 2.53: Bearbeitungsstand je Problem, Weiterbearbeitung wiederkehrender Probleme und Verbindung mit der Arbeit des
   Hintergrund-Agenten (Wochen-Vorbericht und Wächter-Hinweise ab Agent 1.16.0).

   Grundsätze
   - Keine neuen Datenkategorien: Der Agent kennt nur die freigegebene Zusammenfassung (Kategorien, Zahlen, Daten). Titel
     ergänzt ausschließlich die App lokal; nichts davon verlässt das Gerät. Kein Schlüssel auf dem Server.
   - Keine Doppelungen: Was der Agent meldet und die App bereits als Arbeitspaket oder Aufgabe kennt, wird verknüpft statt
     ein zweites Mal angezeigt. Was sich seit dem Vorbericht erledigt hat, wird als erledigt gezeigt.
   - Wiederkehrende Probleme: Eine Empfehlung, die seit Wochen unverändert offen ist, wird nicht wiederholt. Stattdessen
     nächste Option oder (ohne weitere Option) die Frage nach dem Hindernis – entscheiden bleibt beim Gründer.
   - Gespeichert wird nur ein kleiner Merker je Problem im bestehenden, verschlüsselt synchronisierten Feld S.suggest
     („pb_<Problem>“: Woche der letzten Zählung und Anzahl Wochen ohne Fortschritt, höchstens 4). Kein neues Datenformat. */

const PB_PREFIX = "pb_";
const PB_WIEDER_AB = 2; // ab so vielen Wochen unverändert offen: Weiterbearbeitung statt Wiederholung
const PB_STUFE = { neu: "neu erkannt", arbeit: "in Bearbeitung", wartet: "wartet auf deine Entscheidung", pruefung: "Prüfung fällig", wieder: "wiederkehrend – Weiterbearbeitung", erledigt: "erledigt" };

const pbSchluessel = (p) => PB_PREFIX + (p.metric ? "m-" + p.metric : String(p.fid || p.id || "").replace(/[^\w-]/g, "_")).slice(0, 60);
/* Montag der Woche eines Datums JJJJ-MM-TT (lokale Woche, wie die übrigen Wochenangaben der App) */
function pbWoche(t = today()) {
  const d = new Date(t + "T12:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/* Bearbeitungsstand eines Pakets: was ist erledigt, was fehlt, was ist noch nötig, wer handelt, was war unwirksam, wann
   wird erneut geprüft. Reine Berechnung aus vorhandenen Daten. */
function pbStand(p, T = S, t = today()) {
  const L = liveTasks(T);
  const bezug = (x) => (p.fid && x.fid === p.fid) || (p.metric && x.measure && x.measure.metric === p.metric) || (p.task && x.id === p.task) || (p.vorhanden && x.id === p.vorhanden.id);
  const B = L.filter(bezug);
  const erledigt = B.filter((x) => x.done).map((x) => x.title);
  const laufend = B.filter((x) => !x.done).map((x) => x.title);
  const unwirksam = B.filter((x) => x.measure && x.measure.outcome === "nicht-wirksam").map((x) => x.title);
  const wirksam = B.filter((x) => x.measure && x.measure.outcome === "wirksam").map((x) => x.title);
  const pruefFaellig = B.filter((x) => !x.done && x.measure && !x.measure.outcome && x.measure.checkAt && x.measure.checkAt <= t);
  const wer = p.wer || [];
  const selbst = wer.filter((w) => w.art === "autonom" || w.art === "freigabe").map((w) => w.s);
  const entscheidung = wer.filter((w) => w.art === "gruender" || w.art === "vorbereitet").map((w) => w.s);
  const fehlt = [...new Set([...(p.fehlt || []), ...((p.vollstaendig && p.vollstaendig.fehlt) || [])])];
  const naechste = p.pruef && p.pruef.vorab ? p.pruef.vorab.am : p.pruef ? p.pruef.bis : null;
  const merk = (T.suggest || {})[pbSchluessel(p)];
  const wochen = merk && merk.mode === "later" ? merk.n || 1 : 0;
  const stufe = pruefFaellig.length ? "pruefung" : p.weiter ? "wieder" : laufend.length || p.status === "uebernommen" ? "arbeit" : p.status === "offen" && wochen <= 1 ? "neu" : "wartet";
  return { stufe, text: PB_STUFE[stufe], erledigt, laufend, unwirksam, wirksam, pruefFaellig: pruefFaellig.map((x) => x.title), selbst, entscheidung, fehlt, naechste, wochen };
}

function pbStandText(st) {
  const T = [st.text];
  if (st.erledigt.length) T.push("erledigt: " + st.erledigt.slice(0, 3).join(", "));
  if (st.laufend.length) T.push("läuft: " + st.laufend.slice(0, 3).join(", "));
  if (st.unwirksam.length) T.push("unwirksam war: " + st.unwirksam.slice(0, 2).join(", "));
  if (st.fehlt.length) T.push("fehlt: " + st.fehlt.slice(0, 3).join(", "));
  if (st.selbst.length) T.push("übernimmt die AI: " + st.selbst.slice(0, 2).join(", "));
  if (st.entscheidung.length) T.push("braucht dich: " + st.entscheidung.slice(0, 2).join(", "));
  if (st.naechste) T.push("nächste Prüfung " + fmt(st.naechste));
  return T.join(" · ");
}

/* Wiederkehrende Probleme: seit PB_WIEDER_AB Wochen unverändert offen → nicht dieselbe Empfehlung erneut */
function pbWeiterbearbeiten(p, T = S) {
  if (p.status !== "offen" || p.task) return;
  const merk = (T.suggest || {})[pbSchluessel(p)];
  const n = merk && merk.mode === "later" ? merk.n || 1 : 0;
  if (n < PB_WIEDER_AB) return;
  const vorher = p.empfehlung.t;
  const U = typeof apUnwirksam === "function" ? apUnwirksam(T) : [];
  const alt = (p.optionen || []).map((o, i) => ({ o, i })).find(({ o, i }) => i !== p.mIdx && o.t !== vorher && !(p.gemieden || []).includes(o.t) && !U.some((u) => similarTitle(u.t, o.t)));
  p.weiter = { wochen: n, vorher };
  if (alt) pbOptionWechseln(p, alt, "Seit " + n + " Wochen offen ohne Umsetzung: „" + vorher + "“ wird nicht noch einmal empfohlen. Nächste Option (Priorität " + alt.o.prio + ", Aufwand " + alt.o.aufwand + ").");
  else {
    p.empfehlung = { t: "Hindernis klären oder bewusst zurückstellen", warum: "Seit " + n + " Wochen offen ohne Umsetzung; weitere Optionen gibt es nicht (oder sie waren unwirksam). Statt „" + vorher + "“ erneut zu empfehlen: Was hindert die Umsetzung? Zurückstellen ist eine gültige Entscheidung – nur du triffst sie." };
  }
}

/* Empfehlung eines Pakets auf eine andere Option umstellen (Entwürfe und Schritte folgen; Übernehmen nutzt p.mIdx) */
function pbOptionWechseln(p, alt, warum) {
  const vorher = p.empfehlung.t;
  p.mIdx = alt.i;
  p.empfehlung = { t: alt.o.t, warum };
  p.entwuerfe = p.entwuerfe.map((e) => (e.indexOf("„" + vorher + "“") >= 0 ? e.replace("„" + vorher + "“", "„" + alt.o.t + "“") : e));
  p.schritte = p.schritte.map((s) => (s === vorher ? alt.o.t : s));
}

/* Merker fortschreiben (nur beim Ansehen der Pakete, nicht beim bloßen Berechnen): je Kalenderwoche höchstens +1.
   Übernommene oder erledigte Probleme verlieren ihren Merker (Fortschritt). Gibt true zurück, wenn sich etwas änderte. */
function pbMerken(P, T = S, t = today()) {
  T.suggest = T.suggest || {};
  const w = pbWoche(t);
  let ch = false;
  const aktiv = new Set();
  for (const p of P) {
    const k = pbSchluessel(p);
    aktiv.add(k);
    const m = T.suggest[k];
    if (p.status !== "offen") {
      if (m) (delete T.suggest[k]), (ch = true);
      continue;
    }
    if (!m) (T.suggest[k] = { until: w, mode: "later", at: Date.now(), sev: Math.min(3, p.sev || 1), n: 1 }), (ch = true);
    else if ((m.until || "") < w) (T.suggest[k] = { ...m, until: w, at: Date.now(), n: Math.min(4, (m.n || 1) + 1) }), (ch = true);
  }
  // Probleme, die seit 60 Tagen nicht mehr auftreten: Merker entfernen
  for (const k of Object.keys(T.suggest)) if (k.startsWith(PB_PREFIX) && !aktiv.has(k) && (T.suggest[k].until || "") < addDays(t, -60)) (delete T.suggest[k]), (ch = true);
  return ch;
}

/* ---------- Agent-Vorbericht und Wächter-Hinweise ---------- */
let VB = { v: null, at: 0 };
const VB_ABRUF_MS = 30 * 60e3;
const vbGeladen = typeof kvGet === "function" ? kvGet("agent-vorbericht").then((c) => c && !VB.v && (VB = { v: c.v || null, at: c.at || 0 })).catch(() => null) : Promise.resolve();

/* Beim Start und alle 5 Minuten (agentRefresh): höchstens alle 30 Minuten abholen; nutzt eine frische Auftragsübersicht mit */
async function vorberichtLaden(now = Date.now()) {
  if (typeof agentUrl !== "function" || !agentUrl()) return null;
  const st = typeof AGENT !== "undefined" && AGENT.status;
  if (!st || !st.auftraege) return VB.v;
  if (VB.at && now - VB.at < VB_ABRUF_MS) return VB.v;
  let d = typeof AUF !== "undefined" && AUF.daten && now - (AUF.at || 0) < VB_ABRUF_MS ? AUF.daten : null;
  if (!d) {
    d = await agentCall("auftraege", { aktion: "liste" });
    if (typeof AUF !== "undefined") AUF = { ...AUF, daten: d, at: now, fehler: null };
  }
  VB = { v: (d && d.vorbericht) || null, at: now };
  await kvPut("agent-vorbericht", VB).catch(() => {});
  return VB.v;
}

const vbTage = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
/* Vorbericht ist aktuell, wenn er höchstens 8 Tage alt ist (wöchentlich neu) */
const vbAktuell = (V, t = today()) => !!(V && V.tag && vbTage(V.tag, t) <= 8 && vbTage(V.tag, t) >= 0);

/* Jede Schlussfolgerung des Agenten mit dem heutigen Stand der App verbinden: neu / schon im Arbeitspaket / inzwischen
   erledigt / Hinweis. Titel nur lokal. */
function vorberichtVerbinden(V, T = S, t = today(), P = null) {
  if (!V) return [];
  if (!P) {
    try {
      P = arbeitspakete(T, t);
    } catch (e) {
      P = [];
    }
  }
  const offen = liveTasks(T).filter((x) => !x.done);
  const R = [];
  const paket = (pred) => P.find(pred);
  const add = (thema, agent, stand, lokal, paketTitel) => R.push({ thema, agent, stand, lokal: lokal || "", paket: paketTitel || "" });

  // Tempo: Stand der Zusammenfassung gegen jetzt
  if (V.tempo) {
    const ueber = offen.filter((x) => x.due && x.due < t).length;
    const in7 = offen.filter((x) => x.due && x.due >= t && x.due <= addDays(t, 7)).length;
    const schl = (V.aussagen || []).find((a) => a.thema === "tempo" && a.art === "schluss");
    add("tempo", schl ? schl.t : "Tempo laut Agent: " + V.tempo.einschaetzung, ueber < V.tempo.ueberfaellig ? "besser" : ueber > V.tempo.ueberfaellig ? "schlechter" : "gleich", "Jetzt in der App: " + ueber + " überfällig, " + in7 + " in 7 Tagen fällig (Agent: " + V.tempo.ueberfaellig + " überfällig, " + V.tempo.faellig7 + " Fristen)");
  }
  // Fristen-Ballung: lokale Titel zum Datum
  for (const b of (V.fristen && V.fristen.ballung) || []) {
    const am = offen.filter((x) => x.due === b.datum);
    add("fristen", b.n + " Fristen am " + fmt(b.datum) + (b.hoch ? " (" + b.hoch + "× hoch)" : ""), am.length ? (am.length >= 2 ? "offen" : "teils erledigt") : "erledigt", am.length ? "Offen an diesem Tag: " + am.map((x) => x.title).slice(0, 4).join(" · ") : "An diesem Tag ist nichts mehr offen");
  }
  // Trendwarnungen → Arbeitspaket zur Kennzahl?
  if (V.trend && V.trend.richtung === "fallend") {
    const kp = paket((p) => p.metric);
    add("trend", "Kennzahlen im fallenden Trend (" + (V.trend.warnungen || []).length + " Warnung(en))", kp ? "im Paket" : "neu", kp ? "Ursachenanalyse und Maßnahmenplan liegen im Arbeitspaket" : "Kein Arbeitspaket zu einer Kennzahl – Werte in der App prüfen", kp && kp.titel);
  }
  // Maßnahmen überprüfen / ohne Bewertung
  if (V.massnahmen && (V.massnahmen.ueberpruefen || V.massnahmen.ohneBewertung)) {
    const faellig = offen.filter((x) => x.measure && !x.measure.outcome && x.measure.checkAt && x.measure.checkAt <= t).length;
    add("massnahmen", V.massnahmen.ueberpruefen ? "Mehr unwirksame als wirksame Maßnahmen" : V.massnahmen.ohneBewertung + " Maßnahme(n) ohne Bewertung", faellig ? "offen" : "erledigt", faellig ? faellig + " Maßnahme(n) jetzt zur Bewertung fällig (Arbeitspakete › Wirkung)" : "Zurzeit keine Bewertung fällig");
  }
  // Marketing-Lücke → Studio jetzt?
  if (V.marketing && V.marketing.luecke) {
    const mk = typeof marketingWoche === "function" ? marketingWoche(T, t) : null;
    const geplant = T.studio ? livePosts(T).filter((p) => !p.demo && p.date && p.date >= t && p.date <= addDays(t, 13) && p.status !== "abgelehnt").length : 0;
    add("marketing", "Keine geplanten Beiträge für 14 Tage (Ziel " + V.marketing.ziel + ")", geplant ? "erledigt" : "offen", geplant ? geplant + " Beitrag/Beiträge inzwischen geplant" : mk && mk.schritte.length ? "Nächster Schritt: " + mk.schritte[0] : "Im Studio Beiträge planen");
  }
  // Meetup ohne Ort
  if (V.meetup && V.meetup.ohneOrt) {
    const ort = String((T.meetup && T.meetup.place) || "").trim();
    const mp = paket((p) => /^mt-(ms|no)/.test(p.fid || ""));
    add("meetup", "Meetup am " + fmt(V.meetup.datum) + " ohne Ort", ort ? "erledigt" : mp ? "im Paket" : "offen", ort ? "Ort inzwischen eingetragen" : mp && mp.verknuepft ? "Vorhandene Aufgabe: " + mp.vorhanden.title : "Ort klären oder Termin verschieben", mp && mp.titel);
  }
  // Datenaktualität
  if (V.aktualitaet && (V.aktualitaet.veraltet || []).length) {
    const alt = T.metrics.filter((m) => {
      const c = cur(m);
      return c && c.date && vbTage(c.date, t) > 14;
    }).length;
    add("aktualitaet", "Veraltet laut Agent: " + V.aktualitaet.veraltet.join(", "), alt ? "offen" : "erledigt", alt ? alt + " Kennzahl(en) älter als 14 Tage" : "Kennzahlen in der App inzwischen aktuell");
  }
  return R;
}
const VB_STAND = { neu: "neu", offen: "offen", "im Paket": "schon im Arbeitspaket", erledigt: "inzwischen erledigt", "teils erledigt": "teils erledigt", besser: "besser als im Vorbericht", schlechter: "schlechter als im Vorbericht", gleich: "unverändert" };

/* Startseite: eine kompakte Karte, solange der Vorbericht dieser Woche ungelesen ist; danach nur im Paket-Fenster */
function vorberichtKarteHtml(T = S, t = today()) {
  const V = VB.v;
  if (!vbAktuell(V, t)) return "";
  if (VB.gelesen === V.zustand) return "";
  const R = vorberichtVerbinden(V, T, t);
  if (!R.length) return "";
  const n = (s) => R.filter((r) => s.includes(r.stand)).length;
  const zus = [n(["neu", "offen", "schlechter", "teils erledigt"]) && n(["neu", "offen", "schlechter", "teils erledigt"]) + " offen", n(["im Paket"]) && n(["im Paket"]) + " schon in Arbeitspaketen", n(["erledigt", "besser"]) && n(["erledigt", "besser"]) + " inzwischen erledigt"].filter(Boolean).join(" · ");
  return `<div class="card rec" id="vorbericht"><div class="row sp todo" data-a="vorbericht" data-id="" role="button" tabindex="0" style="flex-wrap:nowrap"><div style="min-width:0"><div><b>🗓️ Wochen-Vorbericht des Agenten</b></div><div class="mut">${esc(V.woche || "")} · vorbereitet am ${esc(fmt(V.tag))}, auch bei ausgeschalteten Geräten · ${esc(zus)}</div></div><span class="chev">${ic("chevron")}</span></div></div>`;
}
function vorberichtHtml(T = S, t = today()) {
  const V = VB.v;
  if (!V) return `<p class="mut" id="vbLeer">Noch kein Vorbericht des Hintergrund-Agenten (er entsteht wöchentlich aus der freigegebenen Zusammenfassung).</p>`;
  const R = vorberichtVerbinden(V, T, t);
  const F = (V.aussagen || []).filter((a) => a.art === "fakt");
  return `<div id="vbInhalt"><div class="mut">${esc(V.woche || "")} · erstellt ${esc(fmt(V.tag))}${vbAktuell(V, t) ? "" : " – älter als eine Woche"} · nur Kategorien, Zahlen und Daten; Titel ergänzt die App auf diesem Gerät</div>${
    R.length ? `<ul class="vb-liste">${R.map((r) => `<li data-vb="${esc(r.thema)}" data-stand="${esc(r.stand)}"><b>${esc(r.agent)}</b> <span class="chip">${esc(VB_STAND[r.stand] || r.stand)}</span>${r.lokal ? `<div class="mut">${esc(r.lokal)}</div>` : ""}${r.paket ? `<div class="mut">Arbeitspaket: ${esc(r.paket)}</div>` : ""}</li>`).join("")}</ul>` : '<p class="mut">Keine Auffälligkeiten im Vorbericht.</p>'
  }${V.vorwocheGleich ? '<div class="mut" id="vbGleich">Gleiche Eingabe wie in der Vorwoche – keine neue Information, nur fortgeschrieben.</div>' : ""}${
    V.technik && (V.technik.verbesserungen || []).length ? `<details class="agd" id="vbTechnik"><summary class="mut">Technische Verbesserungspotenziale des Agenten (${V.technik.verbesserungen.length})</summary><ul class="mut" style="font-size:13px">${V.technik.verbesserungen.map((v) => `<li>${esc(v.t)} – ${esc(v.beleg)}</li>`).join("")}</ul></details>` : ""
  }${(V.grenzen || []).length ? `<details class="agd" id="vbGrenzen"><summary class="mut">Was der Agent bei ausgeschalteten Geräten nicht kann (Verschlüsselung)</summary><ul class="mut" style="font-size:13px">${V.grenzen.map((g) => `<li>${esc(g)}</li>`).join("")}</ul></details>` : ""}${F.length ? `<details class="agd"><summary class="mut">Fakten aus der Zusammenfassung (${F.length})</summary><ul class="mut" style="font-size:13px">${F.map((a) => `<li>${esc(a.t)}</li>`).join("")}</ul></details>` : ""}<div class="mut" style="font-size:13px">Agent-Aussagen sind gekennzeichnet: Fakt (Zusammenfassung), Schluss (feste Regel), Prognose (unsichere Fortschreibung). Der Vorbericht ist vorbereitete Arbeit, keine erledigte.</div></div>`;
}
async function vorberichtSheet() {
  const V = VB.v;
  sheet(`<h1>Wochen-Vorbericht</h1>${vorberichtHtml()}<div class="row"><button data-a="pakete">Arbeitspakete öffnen</button><button data-a="close">Schließen</button></div>`);
  if (V && V.zustand && VB.gelesen !== V.zustand) {
    VB.gelesen = V.zustand;
    await kvPut("agent-vorbericht", VB).catch(() => {});
  }
}

/* Wächter-Hinweise des Agenten (Eingang, idem „wache:…“) den Paketen zuordnen: derselbe Vorgang, nicht doppelt */
function pbAgentHinweise(P, items = typeof AGENT !== "undefined" && Array.isArray(AGENT.items) ? AGENT.items : []) {
  const W = items.filter((i) => i.status === "offen" && /^wache:/.test(i.idem || ""));
  const genutzt = new Set();
  for (const it of W) {
    const id = it.idem;
    let p = null;
    if (id === "wache:marketing_luecke") p = P.find((x) => /^(mk|st|ig)-/.test(x.fid || "") || /^ig_/.test(x.metric || ""));
    else if (id === "wache:kennzahlen_veraltet") p = P.find((x) => x.metric);
    else if (id.startsWith("wache:frist:")) {
      const datum = id.split(":")[3];
      p = P.find((x) => x.task && x.pruef && x.pruef.bis === datum);
    }
    if (!p) continue;
    (p.agent = p.agent || []).push({ id: it.id, titel: it.titel, at: it.at || it.created || 0 });
    genutzt.add(it.id);
  }
  return genutzt;
}

/* In arbeitspakete() nach der Nachbearbeitung: Agent-Hinweise verknüpfen, Weiterbearbeitung, Bearbeitungsstand */
function pbAnwenden(P, T = S, t = today()) {
  pbAgentHinweise(P);
  const B = lernBuch(T, t);
  for (const p of P) {
    pbGelernt(p, T, B);
    pbWeiterbearbeiten(p, T);
    p.lernen = lernBegruendung(p, T, B); // ab 2.54: warum dieser Ansatz (wiederverwendet / gewechselt / ohne Daten)
  }
}

/* ======================================================================================================================
   ab 2.54: Lernbuch (C), Abschluss und Doppelungen (D), Verbesserungspotenziale (A).
   Alles reine Berechnung aus vorhandenen lokalen Daten (Aufgaben/Maßnahmen, S.suggest, Aktionsprotokoll, Störungszustand,
   Auftragsübersicht und Vorbericht des Agenten). Kein neues Datenfeld, kein neues Datenformat (SCHEMA unverändert), keine
   neue Berechtigung, kein Netzaufruf. Angezeigt nur in bestehenden Ansichten (Arbeitspakete, Lernstand) – kein Menüpunkt.
   ==================================================================================================================== */

/* ---------- C) Lernbuch: Ergebnis jeder Maßnahme, abgelehnte Empfehlungen, Korrekturen des Gründers ----------
   Grundsatz: „keine Ergebnisdaten“ ist NICHT „unwirksam“. Unwirksam ist nur, was der Gründer so bewertet hat. */
const LB_ART = {
  wirksam: "wirksam (deine Bewertung)",
  unwirksam: "nicht wirksam (deine Bewertung)",
  unklar: "unklar (deine Bewertung)",
  faellig: "Bewertung fällig – Daten liegen vor",
  ohneDaten: "keine Ergebnisdaten – nicht als unwirksam gewertet",
  laufend: "läuft noch",
  abgelehnt: "Empfehlung von dir abgelehnt",
  korrigiert: "von dir korrigiert (gelöscht bzw. rückgängig gemacht)",
};
function lernBuch(T = S, t = today(), now = Date.now()) {
  const seit = addDays(t, -90);
  const E = [];
  for (const x of (T.tasks || []).filter((y) => y.measure && (y.measure.start || y.measure.checkAt || "") >= seit)) {
    const m = x.measure;
    let art;
    // gelöscht vor einer Bewertung: Korrektur des Gründers an einem Vorschlag der App (bewertete Maßnahmen bleiben bewertet)
    if (x.deleted && !m.outcome) art = "korrigiert";
    else if (m.outcome === "wirksam") art = "wirksam";
    else if (m.outcome === "nicht-wirksam") art = "unwirksam";
    else if (m.outcome === "unklar") art = "unklar";
    else if (!m.checkAt || m.checkAt > t) art = "laufend";
    else art = m.metric && typeof measureState === "function" && measureState(x, T).delta != null ? "faellig" : "ohneDaten";
    E.push({ art, t: x.title, metric: m.metric || null, am: m.evaluatedAt || m.checkAt || m.start || "", id: x.id });
  }
  const F = typeof findings === "function" && T === S ? findings() : [];
  for (const [k, v] of Object.entries(T.suggest || {})) {
    if (!v || v.mode !== "nope" || (typeof lernInternerMerker === "function" && lernInternerMerker(k))) continue;
    const f = F.find((y) => y.id === k);
    E.push({ art: "abgelehnt", t: f ? f.title : "Hinweis „" + k + "“", fid: k, am: v.at ? new Date(v.at).toLocaleDateString("sv-SE") : "" });
  }
  // Rückgängig gemacht (Protokoll dieses Geräts): Korrektur eines übernommenen Ergebnisses
  const L = T === S && typeof LOG !== "undefined" && Array.isArray(LOG) ? LOG : [];
  for (const e of L.filter((e) => e.code === "undo.import" && e.at >= now - 90 * 864e5)) E.push({ art: "korrigiert", t: "Übernahme rückgängig gemacht", am: new Date(e.at).toLocaleDateString("sv-SE") });
  return E;
}
function lernBuchZahlen(B) {
  const Z = Object.fromEntries(Object.keys(LB_ART).map((k) => [k, 0]));
  for (const e of B) Z[e.art]++;
  return Z;
}

/* Gelernt aus Korrekturen: Hat der Gründer eine von der App angelegte Maßnahme mit gleichem Inhalt gelöscht, wird sie
   nicht noch einmal als Erstes empfohlen (nächste Option). Ohne Alternative bleibt die Empfehlung, mit Hinweis. */
function pbGelernt(p, T = S, B = lernBuch(T)) {
  if (p.status !== "offen" || p.task || !p.empfehlung || typeof similarTitle !== "function") return;
  const k = B.find((e) => e.art === "korrigiert" && e.id && similarTitle(e.t, p.empfehlung.t));
  if (!k) return;
  const U = typeof apUnwirksam === "function" ? apUnwirksam(T) : [];
  const weg = (t) => B.some((e) => e.art === "korrigiert" && e.id && similarTitle(e.t, t)) || U.some((u) => similarTitle(u.t, t));
  const alt = (p.optionen || []).map((o, i) => ({ o, i })).find(({ o, i }) => i !== p.mIdx && !weg(o.t));
  p.korrigiert = p.empfehlung.t;
  if (alt) pbOptionWechseln(p, alt, "„" + p.korrigiert + "“ hattest du als Maßnahme gelöscht – darum diese Option (Priorität " + alt.o.prio + ", Aufwand " + alt.o.aufwand + ").");
}

/* Warum dieser Ansatz? Wiederverwendet, gewechselt, ohne Daten offen – nur aus gespeicherten Ergebnissen, nie erfunden */
function lernBegruendung(p, T = S, B = lernBuch(T)) {
  const R = [];
  const aehnlich = (a, b) => typeof similarTitle === "function" && similarTitle(a, b);
  const rel = B.filter((e) => e.art !== "abgelehnt" && e.art !== "korrigiert" && ((p.metric && e.metric === p.metric) || aehnlich(e.t, p.empfehlung.t)));
  if (p.gemieden && p.gemieden.length) R.push({ k: "gewechselt", t: "Gewechselt: „" + p.gemieden[0] + "“ war nach deiner Bewertung nicht wirksam." });
  if (p.korrigiert) R.push({ k: "gewechselt", t: (p.empfehlung.t !== p.korrigiert ? "Gewechselt: " : "Achtung: ") + "„" + p.korrigiert + "“ hattest du gelöscht" + (p.empfehlung.t !== p.korrigiert ? "." : " – es gibt keine andere Option; vor dem Übernehmen prüfen.") });
  if (p.weiter) R.push({ k: "gewechselt", t: "Geändert, weil die bisherige Empfehlung seit " + p.weiter.wochen + " Wochen nicht umgesetzt wurde." });
  const w = rel.find((e) => e.art === "wirksam");
  if (w) R.push(aehnlich(w.t, p.empfehlung.t) ? { k: "wiederverwendet", t: "Wiederverwendet: „" + w.t + "“ hat nach deiner Bewertung gewirkt – derselbe Ansatz wird wieder empfohlen." } : { k: "erfahrung", t: "Erfahrung zur selben Kennzahl: „" + w.t + "“ hat nach deiner Bewertung gewirkt – als Alternative prüfen." });
  const u = rel.find((e) => e.art === "unwirksam" && !aehnlich(e.t, p.empfehlung.t) && !(p.gemieden || []).some((g) => aehnlich(g, e.t)));
  if (u) R.push({ k: "gewechselt", t: "Bei dieser Kennzahl war „" + u.t + "“ nicht wirksam – darum ein anderer Ansatz." });
  const od = rel.find((e) => e.art === "ohneDaten");
  if (od) R.push({ k: "ohneDaten", t: "„" + od.t + "“: keine Ergebnisdaten – zählt nicht als unwirksam. Ergebnis nachtragen, dann kann die App daraus lernen." });
  const uk = rel.find((e) => e.art === "unklar");
  if (uk) R.push({ k: "unklar", t: "„" + uk.t + "“ war unklar – keine Aussage über die Wirkung; der Ansatz bleibt möglich." });
  const ab = p.fid && B.find((e) => e.art === "abgelehnt" && e.fid === p.fid);
  if (ab) R.push({ k: "abgelehnt", t: "Du hattest diesen Hinweis als „nicht relevant“ markiert – er erscheint nur, weil er dringender wurde." });
  if (!R.length) R.push({ k: "neu", t: "Keine früheren Ergebnisse zu diesem Ansatz – erste Anwendung; das Ergebnis wird nach der Prüfung festgehalten." });
  return R;
}
const lernBegruendungText = (R) => (R || []).map((r) => r.t).join(" ");

/* ---------- D) Abschluss: Wann ist ein Problem wirklich erledigt? ----------
   abgeschlossen  = Maßnahme von dir als wirksam bewertet UND das Problem ist nicht mehr unter den Paketen
   wiederOffen    = wirksam bewertet, aber das Problem besteht weiterhin (nicht abgeschlossen)
   unbestaetigt   = Problem verschwunden, Wirkung aber nicht bewertet (nicht als gelöst gezählt) */
function pbAbschluss(T = S, t = today(), P = null) {
  if (!P) {
    try {
      P = arbeitspakete(T, t);
    } catch (e) {
      P = [];
    }
  }
  const offenBei = (x) => P.some((p) => (x.measure.metric && p.metric === x.measure.metric) || (p.fid && x.fid === p.fid) || (typeof similarTitle === "function" && similarTitle(p.titel, x.measure.finding || "")));
  const R = [];
  for (const x of liveTasks(T).filter((y) => y.measure && y.done && (y.measure.evaluatedAt || y.measure.checkAt || "") >= addDays(t, -60))) {
    const o = x.measure.outcome;
    const noch = offenBei(x);
    if (o === "wirksam") R.push({ art: noch ? "wiederOffen" : "abgeschlossen", t: x.title, am: x.measure.evaluatedAt || "" });
    else if (!o && !noch) R.push({ art: "unbestaetigt", t: x.title, am: x.doneAt ? new Date(x.doneAt).toLocaleDateString("sv-SE") : "" });
  }
  return R;
}
const PB_ABSCHLUSS = { abgeschlossen: "abgeschlossen – Wirkung bestätigt, Problem nicht mehr offen", wiederOffen: "nicht abgeschlossen – trotz wirksamer Maßnahme weiter offen", unbestaetigt: "Problem verschwunden, Wirkung nicht bewertet – nicht als gelöst gezählt" };

/* ---------- D) Doppelungen: doppelte Aufgaben, Vorlagen und Maßnahmen (nur erkennen, nichts ändern) ---------- */
function pbDoppelungen(T = S) {
  const D = [];
  if (typeof similarTitle !== "function") return D;
  const offen = liveTasks(T).filter((x) => !x.done);
  const gesehen = [];
  for (const x of offen) {
    const d = gesehen.find((g) => similarTitle(g.title, x.title));
    if (!d) {
      gesehen.push(x);
      continue;
    }
    // vorbereiteter Vorschlag: die Aufgabe mit Frist bzw. höherer Priorität bleibt, die andere ist entbehrlich (entscheidest du)
    const rang = (y) => (y.due ? 2 : 0) + (y.prio === "hoch" ? 1 : 0);
    const [bleibt, weg] = rang(x) > rang(d) ? [x, d] : [d, x];
    D.push({ id: "dop:aufgabe:" + [d.id, x.id].sort().join("|"), art: "aufgabe", t: "Doppelte Aufgabe: „" + str(bleibt.title, 60) + "“", vorschlag: "„" + str(bleibt.title, 60) + "“ behalten" + (bleibt.due ? " (Frist " + fmt(bleibt.due) + ")" : "") + ", „" + str(weg.title, 60) + "“ als erledigt markieren oder löschen – entscheidest du." });
  }
  const proK = {};
  for (const x of offen.filter((y) => y.measure && !y.measure.outcome && y.measure.metric)) (proK[x.measure.metric] = proK[x.measure.metric] || []).push(x);
  for (const [k, L] of Object.entries(proK))
    if (L.length >= 2) {
      const mm = (T.metrics || []).find((m) => m.key === k);
      D.push({ id: "dop:massnahme:" + k, art: "massnahme", t: L.length + " laufende Maßnahmen zur Kennzahl „" + (mm ? mm.name : k) + "“", vorschlag: "Die Wirkung ist nicht trennbar – eine Maßnahme zuerst auswerten, bevor eine weitere startet." });
    }
  const V = (typeof decLive === "function" ? decLive(T) : []).filter((d) => d.status === "offen");
  for (let i = 0; i < V.length; i++)
    for (let j = i + 1; j < V.length; j++)
      if (similarTitle(V[i].titel, V[j].titel)) D.push({ id: "dop:vorlage:" + [V[i].id, V[j].id].sort().join("|"), art: "vorlage", t: "Doppelte Entscheidungsvorlage: „" + str(V[i].titel, 60) + "“", vorschlag: "Eine Vorlage weiterführen, die andere schließen – nur eine Entscheidung nötig." });
  return D;
}

/* ---------- A) Verbesserungspotenziale (Selbstverbesserung) ----------
   Quellen: wiederholt erfolglose Reparaturen (Fehlerkreislauf), Empfehlungen ohne Umsetzung oder ohne Wirkung, unnötige
   Wiederholungen und Fehlschläge im Aktionsprotokoll, fehlende Fähigkeiten (Übergaben an Claude, blockierte Recherche),
   Ressourcenverbrauch (KI-Kontingent) und vermeidbare Eingriffe des Gründers, Doppelungen.
   Rang = 2·Nutzen + 2·Dringlichkeit + Umsetzbarkeit − Aufwand − Risiko (je 1–5). Je Ursache ein Eintrag (Kennung),
   keine künstliche Vervielfachung. Erkennen ist nicht beheben: jeder Eintrag nennt, wer handelt. */
const VP_UMSETZ = { app: [5, "die App selbst"], kategorie: [4, "bestehende Kategorie-Freigabe"], tipp: [3, "ein Tipp von dir (vorbereitet)"], gruender: [2, "deine Entscheidung"], korrektur: [1, "Korrekturablauf (KI-Worker bzw. Claude) – nie automatisch übernommen"] };
const VP_ART = { reparatur: "Reparatur ohne Wirkung", empfehlung: "Empfehlung ohne Wirkung", wiederholung: "unnötige Wiederholung", faehigkeit: "fehlende Fähigkeit", ressource: "Ressourcenverbrauch", eingriff: "vermeidbarer Eingriff", doppelt: "Doppelung" };
const VP_ROUTINE = /^(snapshot|sync|kpi|task\.fetch|repair\.technik|agent\.zf_senden|agent\.auftrag_app|lauf\.run|incident\.)/;
function verbesserungspotenziale(T = S, t = today(), ctx = {}) {
  const now = ctx.now || Date.now();
  const A = ctx.actions || (T === S && typeof ACTIONS !== "undefined" && Array.isArray(ACTIONS) ? ACTIONS : []);
  const inc = ctx.inc !== undefined ? ctx.inc : typeof INC !== "undefined" ? INC : null;
  const au = ctx.au !== undefined ? ctx.au : typeof AUF !== "undefined" && AUF.daten ? AUF.daten : null;
  const vb = ctx.vb !== undefined ? ctx.vb : typeof VB !== "undefined" ? VB.v : null;
  let P = ctx.P;
  if (!P) {
    try {
      P = arbeitspakete(T, t);
    } catch (e) {
      P = [];
    }
  }
  const M = new Map();
  const add = (v) => {
    if (M.has(v.id)) return; // je Ursache einmal
    const [u, wer] = VP_UMSETZ[v.umsetzbar];
    M.set(v.id, { ...v, wer, score: 2 * v.nutzen + 2 * v.dringlichkeit + u - v.aufwand - v.risiko });
  };

  // 1) Wiederholt erfolglose Reparaturen – im Fehlerkreislauf (js/incident.js)
  for (const it of Object.values((inc && inc.items) || {})) {
    const fehl = (it.reparaturen || []).filter((v) => !v.ok).length,
      vers = (it.versuche || []).length;
    if (fehl < 2 && !it.wiederkehrend && !(vers >= 2 && !it.resolvedAt)) continue;
    add({ id: "rep:" + it.key, art: "reparatur", titel: "Wiederholt erfolglose Reparatur: " + str(it.title, 80), beleg: [fehl && fehl + " Reparaturverfahren ohne Wirkung", vers && vers + " Korrekturaufträge", it.wiederkehrend && it.wiederkehrend + "× nach Behebung wieder aufgetreten"].filter(Boolean).join(" · "), nutzen: 4, dringlichkeit: it.resolvedAt ? 2 : 4, aufwand: 3, risiko: 2, umsetzbar: "korrektur", kreislauf: "Fehlerkreislauf (Mehr › Autonomie): " + (it.resolvedAt ? "zuletzt als behoben bestätigt" : "offen"), naechster: "Ursache tiefer analysieren statt dasselbe Verfahren erneut auszuführen" });
  }
  // 2) Empfehlungen ohne Umsetzung (Bearbeitungsstand) und wiederholt unwirksame Maßnahmen je Kennzahl
  for (const p of P.filter((p) => p.weiter)) add({ id: "emp:" + (p.metric || p.fid || p.id), art: "empfehlung", titel: "Empfehlung seit " + p.weiter.wochen + " Wochen ohne Umsetzung: " + str(p.titel, 70), beleg: "Bisher: „" + str(p.weiter.vorher, 70) + "“ – wird nicht wiederholt", nutzen: 3, dringlichkeit: Math.min(5, 1 + p.weiter.wochen), aufwand: 1, risiko: 1, umsetzbar: "gruender", kreislauf: "Bearbeitungsstand: wiederkehrend – Weiterbearbeitung", naechster: "Hindernis benennen oder bewusst zurückstellen" });
  const B = lernBuch(T, t, now);
  const unw = {};
  for (const e of B.filter((e) => e.art === "unwirksam" && e.metric)) (unw[e.metric] = unw[e.metric] || []).push(e);
  for (const [k, L] of Object.entries(unw))
    if (L.length >= 2) {
      const mm = (T.metrics || []).find((m) => m.key === k);
      add({ id: "unw:" + k, art: "empfehlung", titel: L.length + " Maßnahmen zu „" + (mm ? mm.name : k) + "“ ohne Wirkung", beleg: L.slice(0, 3).map((e) => "„" + str(e.t, 50) + "“").join(", ") + " (deine Bewertung)", nutzen: 4, dringlichkeit: 3, aufwand: 2, risiko: 1, umsetzbar: "gruender", kreislauf: "Lernbuch: ähnliche Maßnahmen werden nicht erneut empfohlen", naechster: "Annahme hinter den Maßnahmen prüfen (Ursachenanalyse im Paket)" });
    }
  // 3) Aktionsprotokoll (7 Tage): wiederholte Fehlschläge, wiederholt dieselbe Arbeit, Freigabe fehlt, gleiche Übernahme
  const A7 = A.filter((a) => a.at >= now - 7 * 864e5);
  const gruppe = (L, key) => L.reduce((g, a) => ((g[key(a)] = g[key(a)] || []).push(a), g), {});
  const fehl = gruppe(A7.filter((a) => !a.ok && !/^abgelehnt/.test(a.detail || "")), (a) => a.name);
  for (const [n, L] of Object.entries(fehl)) if (L.length >= 3) add({ id: "fehl:" + n, art: "wiederholung", titel: "Wiederholt fehlgeschlagen: " + ((typeof POLICY !== "undefined" && POLICY[n] && POLICY[n].n) || n), beleg: L.length + "× in 7 Tagen; zuletzt: " + str(L[L.length - 1].detail || "ohne Meldung", 80), nutzen: 3, dringlichkeit: 3, aufwand: 2, risiko: 1, umsetzbar: "korrektur", kreislauf: "Fehlerkreislauf: Fehlerkennung „aktion.fehler“", naechster: "Ursache beheben statt erneut versuchen" });
  const abg = gruppe(A7.filter((a) => !a.ok && /^abgelehnt: .*(Freigabe|Berechtigung)/.test(a.detail || "")), (a) => a.name);
  for (const [n, L] of Object.entries(abg))
    if (L.length >= 2) {
      const kat = typeof GRANTABLE !== "undefined" && GRANTABLE[n] ? GRANTABLE[n].n : null;
      add({ id: "frei:" + n, art: "eingriff", titel: "Vorbereitete Arbeit wartet wiederholt auf dich: " + (kat || (typeof POLICY !== "undefined" && POLICY[n] && POLICY[n].n) || n), beleg: L.length + "× ohne passende Freigabe angehalten (7 Tage)", nutzen: 3, dringlichkeit: 2, aufwand: 1, risiko: kat ? 2 : 3, umsetzbar: "gruender", kreislauf: "Kategorie-Freigaben (Mehr › Autonomie)", naechster: kat ? "Entscheiden: Kategorie „" + kat + "“ freigeben oder bewusst bei dir lassen – nur du entscheidest" : "Bleibt bei dir (nicht freigebbar)" });
    }
  const A30 = A.filter((a) => a.at >= now - 30 * 864e5);
  const ueb = gruppe(A30.filter((a) => a.ok && a.by === "gruender" && a.name === "plan.apply"), (a) => String(a.detail || "").replace(/^(erledigt|teilweise): /, "").replace(/\s*\(\d+ geändert\)$/, ""));
  for (const [d, L] of Object.entries(ueb)) if (d && L.length >= 2) add({ id: "gleich:" + d.slice(0, 60), art: "eingriff", titel: "Gleiche Lösung " + L.length + "× von dir übernommen: " + str(d, 60), beleg: "Aktionsprotokoll, 30 Tage", nutzen: 3, dringlichkeit: 2, aufwand: 2, risiko: 2, umsetzbar: "gruender", kreislauf: "Lernstand: kehrt nach der Lösung wieder", naechster: "Ursache des Wiederauftretens klären; ggf. Kategorie-Freigabe prüfen (deine Entscheidung)" });
  const tage = (L) => new Set(L.map((a) => new Date(a.at).toLocaleDateString("sv-SE"))).size;
  const wdh = gruppe(A7.filter((a) => a.ok && a.by === "auto" && !VP_ROUTINE.test(a.name)), (a) => a.name + "|" + (a.detail || ""));
  for (const [k, L] of Object.entries(wdh)) if (tage(L) >= 3) add({ id: "wdh:" + k.slice(0, 80), art: "wiederholung", titel: "Dieselbe Arbeit an " + tage(L) + " Tagen erneut erledigt: " + str(k.replace("|", " – "), 80), beleg: "Das Ergebnis hält nicht – Scheinaktivität vermeiden", nutzen: 3, dringlichkeit: 2, aufwand: 2, risiko: 1, umsetzbar: "app", kreislauf: "Management-Lauf", naechster: "Warum kehrt der Zustand zurück? Ursache statt Wiederholung" });
  // 4) Fehlende Fähigkeiten: blockierte Recherche in Paketen; Übergaben an Claude (Messung des Agenten)
  for (const p of P) {
    const b = (p.wer || []).find((w) => w.art === "blockiert");
    if (b) add({ id: "fae:recherche:" + (p.recherche.art || p.id), art: "faehigkeit", titel: "Fehlende Fähigkeit: " + b.s + " für „" + str(p.titel, 60) + "“", beleg: b.warum || "technisch blockiert", nutzen: 3, dringlichkeit: 2, aufwand: 4, risiko: 1, umsetzbar: "korrektur", kreislauf: "Arbeitspaket › Wer handelt", naechster: "Rechercheweg ergänzen (Entwicklung) oder Angaben selbst eintragen" });
  }
  const e = au && au.messung && au.messung.laeuft ? au.messung.echt || {} : null;
  if (e) {
    for (const [g, n] of Object.entries(e.claudeGruende || {})) if (n >= 2) add({ id: "agent:claude_" + g, art: "faehigkeit", titel: "Fehlende eigene Fähigkeit: wiederholt an Claude übergeben (" + g.replace(/_/g, " ") + ")", beleg: n + "× in der 7-Tage-Messung", nutzen: 4, dringlichkeit: 2, aufwand: 3, risiko: 1, umsetzbar: "korrektur", kreislauf: "7-Tage-Messung › Rückgriffe auf Claude", naechster: "Eigenes Verfahren für diesen Fall entwickeln" });
    const ki = (e.kiAnalysenOk || 0) + (e.kiAnalysenFehl || 0);
    if (ki >= 3 && e.kiAnalysenFehl > e.kiAnalysenOk) add({ id: "agent:ki_fehlerquote", art: "ressource", titel: "KI-Analysen scheitern überwiegend – Kontingent ohne Ergebnis verbraucht", beleg: e.kiAnalysenFehl + " von " + ki + " fehlgeschlagen" + (e.kiNeurons ? ", " + e.kiNeurons + " Neuronen" : ""), nutzen: 4, dringlichkeit: 3, aufwand: 2, risiko: 1, umsetzbar: "korrektur", kreislauf: "7-Tage-Messung › KI-Fehler", naechster: "Fehlerklassen auswerten (Format, Zeit, Modell) statt erneut anzufragen" });
  }
  for (const v of (vb && vb.technik && vb.technik.verbesserungen) || []) add({ id: "agent:" + v.id, art: /^claude_/.test(v.id) ? "faehigkeit" : /^ki_/.test(v.id) ? "ressource" : /eingriffe/.test(v.id) ? "eingriff" : "reparatur", titel: v.t, beleg: v.beleg + " (Hintergrund-Agent, Vorbericht)", nutzen: v.nutzen || 3, dringlichkeit: 2, aufwand: v.aufwand || 3, risiko: 1, umsetzbar: "korrektur", kreislauf: "Wochen-Vorbericht › Technik", naechster: "Im nächsten Entwicklungsschritt prüfen" });
  const z = au && au.zusammenarbeit && au.zusammenarbeit.ki;
  if (z && z.heute != null && Number(z.heute) >= (z.maxJeTag || 6)) add({ id: "res:ki_tageslimit", art: "ressource", titel: "KI-Tageslimit des Agenten heute ausgeschöpft", beleg: z.heute + " von " + (z.maxJeTag || 6) + " Anfragen" + (z.heuteOk != null ? ", davon erfolgreich " + z.heuteOk : ""), nutzen: 2, dringlichkeit: z.heuteOk != null && z.heuteOk < z.heute / 2 ? 3 : 1, aufwand: 2, risiko: 1, umsetzbar: "korrektur", kreislauf: "Hintergrund-Agent › Kontingente", naechster: "Wiederholte Anfragen ohne Ergebnis vermeiden (Grenze bleibt unverändert)" });
  // 5) Doppelungen
  for (const d of pbDoppelungen(T)) add({ id: d.id, art: "doppelt", titel: d.t, beleg: d.vorschlag, nutzen: 2, dringlichkeit: 2, aufwand: 1, risiko: 1, umsetzbar: d.art === "massnahme" ? "gruender" : "tipp", kreislauf: "Aufgaben bzw. Entscheidungen", naechster: d.vorschlag });
  const L = [...M.values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return L;
}
function verbesserungHtml(T = S, P = null) {
  let V = [];
  try {
    V = verbesserungspotenziale(T, today(), P ? { P } : {});
  } catch (e) {
    return "";
  }
  const kopf = `<div class="mut">Aus deinen Daten erkannt (keine KI), nach Nutzen, Dringlichkeit, Aufwand, Risiko und Umsetzbarkeit geordnet. Erkannt heißt nicht behoben.</div>`;
  if (!V.length) return `<h3>Verbesserungspotenziale</h3><div class="card" id="apVerbesserung">${kopf}<p class="mut">Zurzeit nichts erkannt.</p></div>`;
  const li = (v) => `<li data-vp="${esc(v.id)}"><b>${esc(v.titel)}</b> <span class="chip">${esc(VP_ART[v.art])}</span><div class="mut">${esc(v.beleg)}</div><div class="mut">Nutzen ${v.nutzen}/5 · Dringlichkeit ${v.dringlichkeit}/5 · Aufwand ${v.aufwand}/5 · Risiko ${v.risiko}/5 · Wer: ${esc(v.wer)}</div><div class="mut">${esc(v.kreislauf)} → ${esc(v.naechster)}</div></li>`;
  return `<h3>Verbesserungspotenziale</h3><div class="card" id="apVerbesserung">${kopf}<ul class="vb-liste">${V.slice(0, 6).map(li).join("")}</ul>${V.length > 6 ? `<details class="agd"><summary class="mut">${V.length - 6} weitere</summary><ul class="vb-liste">${V.slice(6).map(li).join("")}</ul></details>` : ""}</div>`;
}
function abschlussHtml(T = S, P = null) {
  const R = pbAbschluss(T, today(), P);
  if (!R.length) return "";
  return `<h3>Abgeschlossen oder nicht? (60 Tage)</h3><div class="card" id="apAbschluss"><ul class="vb-liste">${R.slice(0, 6).map((r) => `<li data-abschluss="${r.art}"><b>${esc(str(r.t, 80))}</b><div class="mut">${esc(PB_ABSCHLUSS[r.art])}</div></li>`).join("")}</ul></div>`;
}
function lernBuchHtml(T = S) {
  const B = lernBuch(T);
  const Z = lernBuchZahlen(B);
  const z = Object.keys(LB_ART).filter((k) => Z[k]);
  return `<div id="lernBuch"><div class="lsh">Ergebnisbuch (90 Tage)</div>${z.length ? z.map((k) => `<div class="lsz" data-lb="${k}"><span>${esc(LB_ART[k])}</span><b>${Z[k]}</b></div>`).join("") : '<div class="mut">Noch keine Maßnahmen oder Rückmeldungen.</div>'}<div class="mut" style="margin-top:6px">Fehlende Ergebnisdaten zählen nie als „unwirksam“ – unwirksam ist nur, was du so bewertet hast. Abgelehnte Empfehlungen und deine Korrekturen ändern die nächste Empfehlung (siehe „Warum dieser Ansatz“ im Arbeitspaket).</div></div>`;
}
