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
  if (alt) {
    p.mIdx = alt.i;
    p.empfehlung = { t: alt.o.t, warum: "Seit " + n + " Wochen offen ohne Umsetzung: „" + vorher + "“ wird nicht noch einmal empfohlen. Nächste Option (Priorität " + alt.o.prio + ", Aufwand " + alt.o.aufwand + ")." };
    p.entwuerfe = p.entwuerfe.map((e) => (e.indexOf("„" + vorher + "“") >= 0 ? e.replace("„" + vorher + "“", "„" + alt.o.t + "“") : e));
    p.schritte = p.schritte.map((s) => (s === vorher ? alt.o.t : s));
  } else {
    p.empfehlung = { t: "Hindernis klären oder bewusst zurückstellen", warum: "Seit " + n + " Wochen offen ohne Umsetzung; weitere Optionen gibt es nicht (oder sie waren unwirksam). Statt „" + vorher + "“ erneut zu empfehlen: Was hindert die Umsetzung? Zurückstellen ist eine gültige Entscheidung – nur du triffst sie." };
  }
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
  }${F.length ? `<details class="agd"><summary class="mut">Fakten aus der Zusammenfassung (${F.length})</summary><ul class="mut" style="font-size:13px">${F.map((a) => `<li>${esc(a.t)}</li>`).join("")}</ul></details>` : ""}<div class="mut" style="font-size:13px">Agent-Aussagen sind gekennzeichnet: Fakt (Zusammenfassung), Schluss (feste Regel), Prognose (unsichere Fortschreibung). Der Vorbericht ist vorbereitete Arbeit, keine erledigte.</div></div>`;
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
  for (const p of P) pbWeiterbearbeiten(p, T);
}
