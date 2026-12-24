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
    // ab 2.58: „erledigt“ nur, wenn dasselbe Meetup (gleiches Datum) jetzt einen Ort hat – und dann mit einem Titel, der das
    // Ergebnis nennt (vorher: erledigt, aber Titel „… ohne Ort“). Ein inzwischen anderes Meetup erledigt den Befund nicht.
    const ort = String((T.meetup && T.meetup.place) || "").trim();
    const gleich = !V.meetup.datum || !(T.meetup && T.meetup.date) || T.meetup.date === V.meetup.datum;
    const mp = paket((p) => /^mt-(ms|no)/.test(p.fid || ""));
    const fertig = ort && gleich;
    add(
      "meetup",
      "Meetup am " + fmt(V.meetup.datum) + (fertig ? ": Ort eingetragen (im Vorbericht noch ohne Ort)" : " ohne Ort"),
      fertig ? "erledigt" : mp ? "im Paket" : "offen",
      fertig ? "Ort inzwischen eingetragen" : !gleich ? "Eingetragen ist jetzt das Meetup am " + fmt(T.meetup.date) + " – der Befund betrifft das frühere Datum" : mp && mp.verknuepft ? "Vorhandene Aufgabe: " + mp.vorhanden.title : "Ort klären oder Termin verschieben",
      mp && mp.titel,
    );
  }
  // Datenaktualität
  if (V.aktualitaet && (V.aktualitaet.veraltet || []).length) {
    const alt = T.metrics.filter((m) => {
      const c = cur(m);
      return c && c.date && vbTage(c.date, t) > 14;
    }).length;
    add("aktualitaet", "Veraltet laut Agent: " + V.aktualitaet.veraltet.join(", "), alt ? "offen" : "erledigt", alt ? alt + " Kennzahl(en) älter als 14 Tage" : "Kennzahlen in der App inzwischen aktuell");
  }
  // ab 2.56: Punkte, die ein fertiges Arbeitsergebnis bereits enthält, verweisen dorthin (Anzeige im Paket-Fenster nur einmal)
  try {
    const E = typeof fertigeErgebnisse === "function" ? fertigeErgebnisse(T, t) : [];
    const Z = { massnahmen: "erfolg", aktualitaet: "datenqualitaet", marketing: "marketingplan", meetup: "meetup" };
    for (const r of R) {
      const e = Z[r.thema] && E.find((x) => x.art === Z[r.thema]);
      if (e && r.stand !== "erledigt") r.ergebnis = e.titel;
    }
  } catch (e) {
    /* Verweise sind nur eine Hilfe */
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
/* ab 2.56: opt.imFenster (Paket-Fenster): was dort schon als Paket, Ergebnis oder Verbesserungspotenzial steht, erscheint im
   Vorbericht nur als Verweis – keine doppelte Anzeige. Das eigene Vorbericht-Fenster zeigt weiterhin alles. */
function vorberichtHtml(T = S, t = today(), opt = {}) {
  const V = VB.v;
  const fenster = !!opt.imFenster;
  if (!V) return `<p class="mut" id="vbLeer">Noch kein Vorbericht des Hintergrund-Agenten (er entsteht wöchentlich aus der freigegebenen Zusammenfassung).</p>${fenster && typeof agUebernahmeHtml === "function" ? agUebernahmeHtml(T, t) : ""}`;
  const R = vorberichtVerbinden(V, T, t, opt.P || null);
  const F = (V.aussagen || []).filter((a) => a.art === "fakt");
  const nPot = V.technik && (V.technik.verbesserungen || []).length ? V.technik.verbesserungen.length : 0;
  return `<div id="vbInhalt"><div class="mut">${esc(V.woche || "")} · ${esc(typeof erAgentLabel === "function" ? erAgentLabel(V.tag) : "erstellt " + fmt(V.tag))}${vbAktuell(V, t) ? "" : " – älter als eine Woche"} · nur Kategorien, Zahlen und Daten; Titel ergänzt die App auf diesem Gerät</div>${
    R.length ? `<ul class="vb-liste">${R.map((r) => `<li data-vb="${esc(r.thema)}" data-stand="${esc(r.stand)}"><b>${esc(r.agent)}</b> <span class="chip">${esc(VB_STAND[r.stand] || r.stand)}</span>${fenster && r.ergebnis ? `<div class="mut vb-verweis">Übernommen in das Ergebnis „${esc(r.ergebnis)}“ – dort mit Einzelheiten, hier nicht wiederholt</div>` : r.lokal ? `<div class="mut">${esc(r.lokal)}</div>` : ""}${r.paket ? `<div class="mut">Arbeitspaket: ${esc(r.paket)}</div>` : ""}</li>`).join("")}</ul>` : '<p class="mut">Keine Auffälligkeiten im Vorbericht.</p>'
  }${V.vorwocheGleich ? '<div class="mut" id="vbGleich">Gleiche Eingabe wie in der Vorwoche – keine neue Information, nur fortgeschrieben.</div>' : ""}${
    nPot && fenster ? `<div class="mut" id="vbTechnikVerweis">Technische Verbesserungspotenziale des Agenten (${nPot}): übernommen in „Verbesserungspotenziale“ – dort mit Stand, hier nicht wiederholt.</div>` : nPot ? `<details class="agd" id="vbTechnik"><summary class="mut">Technische Verbesserungspotenziale des Agenten (${nPot})</summary><ul class="mut" style="font-size:13px">${V.technik.verbesserungen.map((v) => `<li data-vbp="${esc(v.id || "")}">${esc(v.t)} – ${esc(v.beleg)}${vbPotenzialStand(V, v)}</li>`).join("")}</ul></details>` : ""
  }${vbGeruesteHtml(V, fenster ? opt.P || null : null)}${(V.grenzen || []).length ? `<details class="agd" id="vbGrenzen"><summary class="mut">Was der Agent bei ausgeschalteten Geräten nicht kann (Verschlüsselung)</summary><ul class="mut" style="font-size:13px">${V.grenzen.map((g) => `<li>${esc(g)}</li>`).join("")}</ul></details>` : ""}${F.length ? `<details class="agd"><summary class="mut">Fakten aus der Zusammenfassung (${F.length})</summary><ul class="mut" style="font-size:13px">${F.map((a) => `<li>${esc(a.t)}</li>`).join("")}</ul></details>` : ""}<div class="mut" style="font-size:13px">Agent-Aussagen sind gekennzeichnet: Fakt (Zusammenfassung), Schluss (feste Regel), Prognose (unsichere Fortschreibung). Der Vorbericht ist vorbereitete Arbeit, keine erledigte.</div>${fenster && typeof agUebernahmeHtml === "function" ? agUebernahmeHtml(T, t) : ""}</div>`;
}
/* ab 2.55 (Agent 1.18): Bearbeitungsstand je technischem Potenzial (seit wann, erneut aufgetreten) – nie doppelt erzeugt */
const VB_POT_STUFE = { erkannt: "neu erkannt", weiterhin: "weiterhin offen", nicht_mehr: "nicht mehr aufgetreten" };
function vbPotenzialStand(V, v) {
  const st = V.technik && V.technik.stand && v.id ? V.technik.stand[v.id] : null;
  if (!st) return "";
  return ` <span class="chip vb-pstand" data-pstufe="${esc(st.stufe)}">${esc(VB_POT_STUFE[st.stufe] || st.stufe)}${st.wochen > 1 ? " · seit " + esc(String(st.wochen)) + " Wochen" : ""}${st.wieder ? " · erneut" : ""}</span>`;
}
/* Arbeitsgerüste des Agenten: die Termine stecken bereits in den fertigen Ergebnissen (Meetup-Vorbereitung, Marketingplan) –
   hier nur die Prüftermine, damit nichts doppelt erscheint */
function vbGeruesteHtml(V, Pakete = null) {
  const G = V.gerueste;
  if (!G) return "";
  // ab 2.56: Prüftermine, die ein Arbeitspaket schon am selben Tag enthält, nicht ein zweites Mal zeigen
  const imPaket = (x) => !!Pakete && Pakete.some((p) => p.pruef && ((x.art === "vorab" && p.pruef.vorab && p.pruef.vorab.am === x.am) || (x.art === "wirkung" && p.pruef.bis === x.am)));
  const alle = G.pruefTermine || [];
  const P = alle.filter((x) => !imPaket(x)).slice(0, 8);
  const doppelt = alle.length - alle.filter((x) => !imPaket(x)).length;
  const teile = [G.meetupVorlauf ? "Meetup-Zeitplan → im Ergebnis „Meetup-Vorbereitung“" : "", G.marketingRaster ? "Beitragsraster → im Ergebnis „Marketingplan-Entwurf“" : ""].filter(Boolean);
  return `<details class="agd" id="vbGerueste"><summary class="mut">Vom Agenten vorbereitet (bei ausgeschalteten Geräten)${P.length ? " · " + P.length + " Prüftermine" : ""}</summary>${teile.length ? `<div class="mut" style="font-size:13px">Übernommen, nicht doppelt: ${esc(teile.join(" · "))}</div>` : ""}${doppelt ? `<div class="mut" style="font-size:13px" id="vbGerDoppelt">${doppelt} Prüftermin(e) stehen schon im Arbeitspaket – hier nicht wiederholt.</div>` : ""}${P.length ? `<ul class="mut" style="font-size:13px">${P.map((x) => `<li>${esc(fmt(x.am))}: ${esc(x.was)}</li>`).join("")}</ul>` : ""}</details>`;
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
  // ab 2.55: Entwürfe und Recherchen als Erfahrungswissen
  entwurfHilfreich: "Entwurf der App von dir freigegeben bzw. veröffentlicht",
  entwurfAbgelehnt: "Entwurf der App von dir abgelehnt bzw. gelöscht",
  rechercheOk: "Recherche mit Quellen (verwendbar)",
  rechercheOhne: "Recherche ohne Quellen bzw. mit Lücken",
  // ab 2.56: Korrekturen des Gründers an Vorschlägen der App und unnötige manuelle Eingriffe
  vorlageBearbeitet: "Entscheidungsvorlage der App von dir überarbeitet",
  vorlageVerworfen: "Entscheidungsvorlage der App von dir verworfen",
  aufgabeGeloescht: "von der App vorgeschlagene Aufgabe von dir gelöscht",
  eingriffVermeidbar: "von dir mehrfach von Hand übernommen – eine bestehende Kategorie hätte es übernommen",
};
/* ab 2.56: Konkrete Lösungen aus KI-Übungen (fehler-N, verbesserung-N, Übungs-PRs) werden NIE als Erfahrung oder Regel
   gespeichert oder übertragen – sonst bekäme die KI die bekannte Lösung über das Lernen zurück. */
const LERN_UEBUNG_RE = /\b(fehler|verbesserung)-\d+\b|übungs?-?(fall|lauf|pr|aufgabe)|ki-übung/i;
const LERN_APP_SRC = ["ki", "ki-aufgabe", "agent", "regelmotor"];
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
  // ab 2.55: Entwürfe der App (Studio, Regel-Entwürfe) – freigegeben/veröffentlicht = hilfreich, abgelehnt/gelöscht = nicht hilfreich
  if (T.studio && Array.isArray(T.studio.posts))
    for (const x of T.studio.posts.filter((y) => y.auto && !y.demo && (y.date || "") >= seit)) {
      const art = x.deleted || x.status === "abgelehnt" ? "entwurfAbgelehnt" : x.status === "freigegeben" || x.status === "veroeffentlicht" ? "entwurfHilfreich" : null;
      if (art) E.push({ art, t: x.title || "Entwurf", thema: "marketing", kind: x.kind || x.pillar || "", am: x.date || "" });
    }
  // ab 2.56: Korrekturen an Entscheidungsvorlagen der App (verworfen bzw. nach dem Anlegen von dir geändert)
  for (const d of (typeof decLive === "function" ? decLive(T) : []).filter((y) => /^Vorbereitet von der Management AI/.test(y.begruendung || "") && (y.erstellt || "") >= seit)) {
    if (d.status === "verworfen") E.push({ art: "vorlageVerworfen", t: d.titel, am: d.entschiedenAm || d.erstellt || "", quelle: "Entscheidungsvorlage" });
    else if (d.status === "offen" && (d.revs || []).length) E.push({ art: "vorlageBearbeitet", t: d.titel, am: new Date(d.updatedAt || Date.now()).toLocaleDateString("sv-SE"), quelle: "Entscheidungsvorlage" });
  }
  // ab 2.56: von der App vorgeschlagene Aufgaben (ohne Maßnahme), die du gelöscht hast
  for (const x of (T.tasks || []).filter((y) => y.deleted && !y.measure && LERN_APP_SRC.includes(y.src) && (y.updatedAt || 0) >= now - 90 * 864e5)) E.push({ art: "aufgabeGeloescht", t: x.title || "Aufgabe", am: new Date(x.updatedAt).toLocaleDateString("sv-SE"), id: x.id, quelle: "Aufgabe" });
  // ab 2.56: unnötige manuelle Eingriffe – vorbereitete Lösung mehrfach von Hand übernommen, obwohl eine bestehende
  // Kategorie-Freigabe genau diesen Hinweis abdeckt (die Freigabe selbst bleibt deine Entscheidung; nichts wird erweitert)
  if (typeof GRANTABLE !== "undefined" && typeof LERN_KEY === "function") {
    const an = typeof liveGrants === "function" ? liveGrants(T).map((g) => g.action) : [];
    for (const [kat, K] of Object.entries(GRANTABLE))
      for (const fid of K.fids) {
        const v = (T.suggest || {})[LERN_KEY(fid)];
        if (v && (v.n || 1) >= 2 && !an.includes(kat) && (v.at || 0) >= now - 90 * 864e5) E.push({ art: "eingriffVermeidbar", t: "„" + K.n + "“ (" + v.n + "× von Hand)", kat, fid, am: new Date(v.at).toLocaleDateString("sv-SE"), quelle: "Lernnotiz" });
      }
  }
  // ab 2.55: Recherchen (gemeinsames Wissen des Agenten) – mit Quellen verwendbar, ohne Quellen nur Hinweis
  const W = T === S && typeof AUF_WISSEN !== "undefined" && AUF_WISSEN && Array.isArray(AUF_WISSEN.liste) ? AUF_WISSEN.liste : [];
  for (const w of W.filter((y) => y && y.at >= now - 90 * 864e5)) {
    const q = (w.quellen || []).filter((u) => /^https:\/\//.test(u)).length;
    E.push({ art: q && !(w.unvollstaendig || []).length ? "rechercheOk" : "rechercheOhne", t: "Recherche „" + ((typeof WISSEN_NAME !== "undefined" && WISSEN_NAME[w.art]) || w.art || "?") + "“" + (q ? " (" + q + " Quellen)" : ""), recherche: w.art || "", am: new Date(w.at).toLocaleDateString("sv-SE") });
  }
  return E.filter((e) => !LERN_UEBUNG_RE.test(String(e.t || "")));
}
/* ab 2.55: Übertragung auf NEUE, ähnliche Aufgaben – über das Thema (Kennzahl oder Wörter in Titel/Maßnahme). Regelbasiert,
   nachvollziehbar; kein Modelltraining. */
const LERN_THEMEN = [
  ["marketing", "Marketing/Instagram", /instagram|beitr|reichweite|follower|marketing|studio|kampagne|werbung|story|reel/i, ["ig_fol", "ig_reach", "web", "mkt"]],
  ["meetup", "Meetups", /meetup|treffen|einladung|anmeld|teilnehm|\bort\b|location|erinnerung/i, ["signups", "attend", "noshow", "util", "rating"]],
  ["nutzer", "Nutzergewinnung", /registr|nutzer|kunden|zielgruppe|startregion|app-store|weiterempf/i, ["reg_week", "reg_total", "active_users", "customers", "invites", "invite_rate"]],
  ["finanzen", "Finanzen", /preis|kosten|einnahm|ausgab|zahlung|budget|beitrag zahlen/i, ["inc", "exp", "payments", "refunds"]],
];
function lernThema(text, metric) {
  if (metric) {
    const m = LERN_THEMEN.find((x) => x[3].includes(metric));
    if (m) return m[0];
  }
  const t = String(text || "");
  const h = LERN_THEMEN.find((x) => x[2].test(t));
  return h ? h[0] : null;
}
const lernThemaName = (k) => (LERN_THEMEN.find((x) => x[0] === k) || [0, k])[1];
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
  // ab 2.55: Übertragung aus ÄHNLICHEN Aufgaben (gleiches Thema, andere Kennzahl bzw. anderer Hinweis) – nur wenn es zu
  // diesem Paket keine direkte Erfahrung gibt; jede Übertragung nennt ihre Quelle
  const th = lernThema(p.titel + " " + (p.empfehlung ? p.empfehlung.t : ""), p.metric);
  if (th) {
    const fremd = B.filter((e) => !rel.includes(e) && !(p.metric && e.metric === p.metric) && (e.thema || lernThema(e.t, e.metric)) === th);
    const von = (e) => "„" + str(e.t, 60) + "“" + (e.am ? " (" + LB_ART[e.art] + ", " + fmt(e.am) + ")" : " (" + LB_ART[e.art] + ")");
    const uw = fremd.find((e) => e.art === "wirksam");
    if (uw && !w) R.push({ k: "uebertragen", t: "Übertragen aus einer ähnlichen Aufgabe (Thema " + lernThemaName(th) + "): „" + uw.t + "“ hat nach deiner Bewertung gewirkt – ein ähnlicher Ansatz ist hier eine Option.", von: von(uw) });
    const uu = fremd.find((e) => e.art === "unwirksam" && !(u && u.t === e.t));
    if (uu) R.push({ k: "uebertragen", t: "Übertragen (Thema " + lernThemaName(th) + "): „" + uu.t + "“ war nach deiner Bewertung nicht wirksam – ähnliche Maßnahmen werden hier nicht bevorzugt.", von: von(uu) });
    const kk = fremd.filter((e) => e.art === "korrigiert" || e.art === "abgelehnt" || e.art === "aufgabeGeloescht");
    if (kk.length >= 2) R.push({ k: "uebertragen", t: "Bei ähnlichen Vorschlägen (Thema " + lernThemaName(th) + ") hast du " + kk.length + "× abgelehnt oder korrigiert – diese Empfehlung bitte besonders kritisch prüfen.", von: kk.slice(0, 2).map(von).join(", ") });
    const eh = fremd.filter((e) => e.art === "entwurfHilfreich"),
      ea = fremd.filter((e) => e.art === "entwurfAbgelehnt");
    if (th === "marketing" && eh.length + ea.length >= 2) R.push({ k: "uebertragen", t: "Entwürfe der App: " + eh.length + " von dir freigegeben, " + ea.length + " abgelehnt – " + (eh.length >= ea.length ? "Entwürfe als Hilfe einplanen." : "Entwürfe waren selten hilfreich; eigene Texte einplanen."), von: [...ea, ...eh].slice(0, 2).map(von).join(", ") });
  }
  // ab 2.56: Korrekturen an Entscheidungsvorlagen der App auf neue Entscheidungen übertragen
  if (p.task) {
    const vk = B.filter((e) => e.art === "vorlageBearbeitet" || e.art === "vorlageVerworfen");
    if (vk.length) R.push({ k: "uebertragen", t: "Du hast " + pl(vk.length, "Entscheidungsvorlage", "Entscheidungsvorlagen") + " der App überarbeitet oder verworfen – die vorbereiteten Optionen dieser Vorlage darum besonders kritisch prüfen und selbst ergänzen.", von: vk.slice(0, 2).map((e) => "„" + str(e.t, 60) + "“ (" + LB_ART[e.art] + (e.am ? ", " + fmt(e.am) : "") + ")").join(", ") });
  }
  // ab 2.56: unnötige Eingriffe – nur Hinweis auf die bestehende Kategorie; freigeben bleibt deine Entscheidung
  const ev = p.fid && B.find((e) => e.art === "eingriffVermeidbar" && e.fid === p.fid);
  if (ev) R.push({ k: "eingriff", t: "Diese Art Lösung hast du schon mehrfach von Hand übernommen – die bestehende Kategorie " + ev.t.replace(/ \(.*$/, "") + " würde das übernehmen, wenn du sie freigibst (nur du entscheidest).", von: ev.t + ", zuletzt " + fmt(ev.am) });
  if (p.recherche && p.recherche.art) {
    const RA = typeof WISSEN_ARTEN !== "undefined" ? WISSEN_ARTEN[p.recherche.art] || [p.recherche.art] : [p.recherche.art];
    const rr = B.filter((e) => (e.art === "rechercheOk" || e.art === "rechercheOhne") && RA.includes(e.recherche));
    if (rr.length) R.push({ k: "recherche", t: rr[0].art === "rechercheOk" ? "Recherche dieser Art war zuletzt erfolgreich (" + rr[0].t + ", " + fmt(rr[0].am) + ") – wird wiederverwendet statt neu beauftragt." : "Recherche dieser Art brachte zuletzt keine belegten Quellen (" + fmt(rr[0].am) + ") – zuerst eigene Angaben nutzen; ein neuer Auftrag lohnt nur mit anderer Frage." });
  }
  if (!R.length) R.push({ k: "neu", t: "Keine früheren Ergebnisse zu diesem Ansatz – erste Anwendung; das Ergebnis wird nach der Prüfung festgehalten." });
  return R;
}
/* Woher das Gelernte stammt (sichtbar unterschieden): feste Regel, gespeichertes Erfahrungswissen, Übertragung – nie Training */
const LERN_QUELLE = { gewechselt: "Regel + deine Bewertung", wiederverwendet: "Erfahrung", erfahrung: "Erfahrung", ohneDaten: "Regel", unklar: "Erfahrung", abgelehnt: "Erfahrung", uebertragen: "Übertragung aus ähnlicher Aufgabe", recherche: "Erfahrung (Recherche)", eingriff: "Erfahrung (deine Eingriffe)", neu: "–" };
/* ab 2.56: jede Lernaussage eindeutig eingeordnet – regelbasiertes Lernen oder gespeichertes Erfahrungswissen; nie Training */
const LERN_ART_TEXT = { regel: "regelbasiertes Lernen", erfahrung: "gespeichertes Erfahrungswissen" };
const lernArtVon = (k) => (k === "ohneDaten" || k === "neu" || k === "gewechselt" ? "regel" : "erfahrung");
function lernZeile(r) {
  const q = typeof LERN_QUELLE !== "undefined" && LERN_QUELLE[r.k] && LERN_QUELLE[r.k] !== "–" ? LERN_QUELLE[r.k] : "";
  return "[" + LERN_ART_TEXT[lernArtVon(r.k)] + (q ? " · " + q : "") + "] " + r.t + (r.von ? " – übertragen von " + r.von : "");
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
    // ab 2.55: Ressourcenverbrauch (1–5) fließt ein – KI-Kontingent und Korrekturläufe kosten Kontingent bzw. Actions-Minuten
    const ressource = v.ressource || (/^(res:|agent:ki_)/.test(v.id) ? 3 : v.umsetzbar === "korrektur" ? 2 : 1);
    M.set(v.id, { ...v, wer, ressource, score: 2 * v.nutzen + 2 * v.dringlichkeit + u - v.aufwand - v.risiko - ressource });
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
  for (const v of (vb && vb.technik && vb.technik.verbesserungen) || []) add({ id: "agent:" + v.id, art: /^claude_/.test(v.id) ? "faehigkeit" : /^ki_/.test(v.id) ? "ressource" : /eingriffe/.test(v.id) ? "eingriff" : "reparatur", titel: v.t, beleg: v.beleg + " (Hintergrund-Agent, Vorbericht" + (vb.technik.stand && vb.technik.stand[v.id] && vb.technik.stand[v.id].wochen > 1 ? ", seit " + vb.technik.stand[v.id].wochen + " Wochen" : "") + ")", nutzen: v.nutzen || 3, dringlichkeit: 2, aufwand: v.aufwand || 3, risiko: 1, umsetzbar: "korrektur", kreislauf: "Wochen-Vorbericht › Technik", naechster: "Im nächsten Entwicklungsschritt prüfen" });
  const z = au && au.zusammenarbeit && au.zusammenarbeit.ki;
  if (z && z.heute != null && Number(z.heute) >= (z.maxJeTag || 6)) add({ id: "res:ki_tageslimit", art: "ressource", titel: "KI-Tageslimit des Agenten heute ausgeschöpft", beleg: z.heute + " von " + (z.maxJeTag || 6) + " Anfragen" + (z.heuteOk != null ? ", davon erfolgreich " + z.heuteOk : ""), nutzen: 2, dringlichkeit: z.heuteOk != null && z.heuteOk < z.heute / 2 ? 3 : 1, aufwand: 2, risiko: 1, umsetzbar: "korrektur", kreislauf: "Hintergrund-Agent › Kontingente", naechster: "Wiederholte Anfragen ohne Ergebnis vermeiden (Grenze bleibt unverändert)" });
  // 5) Doppelungen
  for (const d of pbDoppelungen(T)) add({ id: d.id, art: "doppelt", titel: d.t, beleg: d.vorschlag, nutzen: 2, dringlichkeit: 2, aufwand: 1, risiko: 1, umsetzbar: d.art === "massnahme" ? "gruender" : "tipp", kreislauf: "Aufgaben bzw. Entscheidungen", naechster: d.vorschlag });
  const L = [...M.values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return L;
}
/* ---------- ab 2.55: Bearbeitungsstand je Verbesserungspotenzial (A) ----------
   Zehn Stufen. Je Ursache EIN Eintrag (Kennung wie in verbesserungspotenziale()); bekannte Potenziale werden fortgeschrieben,
   nie neu vorgeschlagen. Gespeichert im bestehenden, Ende-zu-Ende-verschlüsselt synchronisierten Feld S.suggest unter
   „vp_<Kennung>“ – nur in den Feldern, die die Synchronisierung kennt (kein neues Datenformat, SCHEMA unverändert):
     until = Tag der ersten Erkennung, at = letzte Änderung, sev/n = Stufe (Index = sev·4 + n − 1).
   Nichts wird automatisch umgesetzt: „selbstständig lösbar“ bekommt einen vorbereiteten Entwicklungsauftrag, der NIE von
   selbst startet (KI_KORREKTUR_AUTO bleibt aus) – Stand dann „Freigabe erforderlich“. Sicherheits-, Berechtigungs-, Kosten-,
   Verschlüsselungs- und Not-Aus-Bereiche sind nie selbstständig lösbar. */
const VP_STUFEN = [
  ["erkannt", "erkannt"],
  ["untersucht", "untersucht"],
  ["priorisiert", "priorisiert"],
  ["loesbar", "selbstständig lösbar"],
  ["vorbereitet", "Lösung vorbereitet"],
  ["getestet", "getestet"],
  ["freigabe", "Freigabe erforderlich"],
  ["abgeschlossen", "abgeschlossen"],
  ["blockiert", "technisch blockiert"],
  ["zurueck", "zurückgestellt"],
];
const VP_STUFE_NAME = Object.fromEntries(VP_STUFEN);
const VP_ZURUECK_AB = 5; // Punktzahl bis einschließlich 5: geringer Nutzen gegenüber Aufwand, Risiko und Ressourcen
const VP_SCHUTZ_RE = /(sync|crypt|verschl|schlüssel|schluessel|token|notaus|not-aus|grant|berecht|freigabe|kosten|limit|kontingent|auth|passw|policy|richtlinie)/i;
function vpHash(x) {
  let h = 5381;
  for (const c of String(x)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
const vpSchluessel = (id) => "vp_" + String(id).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 50) + "_" + vpHash(id);
const vpKodieren = (i) => ({ sev: Math.floor(i / 4), n: (i % 4) + 1 });
const vpDekodieren = (m) => (m && m.sev != null ? m.sev * 4 + (m.n || 1) - 1 : -1);
/* Klasse: code (selbstständig lösbar – nur App-Code), daten (Lösung vorbereitet, ein Tipp), schutz (geschützter Bereich),
   gruender (geschäftliche Entscheidung), server (Agent-Code: Bereitstellung nur mit Freigabe), blockiert (technisch) */
function vpKlasse(v) {
  const id = v.id;
  if (/^dop:(aufgabe|vorlage)/.test(id)) return "daten";
  if (/^(frei:|res:|agent:ki_)/.test(id) || VP_SCHUTZ_RE.test(id + " " + v.titel)) return "schutz";
  if (/^fae:recherche/.test(id) || /^agent:claude_quellen/.test(id)) return "blockiert";
  if (/^agent:/.test(id)) return "server";
  if (/^(rep:|fehl:|wdh:)/.test(id)) return "code";
  return "gruender";
}
const VP_KLASSE_TEXT = { code: "nur App-Code – selbstständig lösbar", daten: "Daten – Lösung vorbereitet, ein Tipp von dir", schutz: "geschützter Bereich (Sicherheit, Berechtigung, Kosten, Verschlüsselung, Not-Aus) – nie selbstständig", gruender: "geschäftliche Entscheidung – nur du", server: "Agent-Code – Bereitstellung nur mit deiner Freigabe", blockiert: "technisch blockiert" };
const vpAbgrenzung = (v) => (/^(rep:|fehl:)/.test(v.id) || v.art === "reparatur" ? "Fehlerbehebung" : /^(emp:|unw:|gleich:|frei:)/.test(v.id) ? "strategische Weiterentwicklung" : "funktionale Verbesserung");
/* Vorbereiteter Entwicklungsauftrag (nur für „code“): Anforderung, Nutzen, VORAB festgelegte Abnahmekriterien, Abgrenzung */
function vpEntwicklungsauftrag(v) {
  if (vpKlasse(v) !== "code") return null;
  const abg = vpAbgrenzung(v);
  const anforderung = /^rep:/.test(v.id) ? "Ursache der wiederkehrenden Störung beheben, sodass keine Reparatur mehr nötig ist: " + v.titel.replace(/^Wiederholt erfolglose Reparatur: /, "") : /^fehl:/.test(v.id) ? "Die wiederholt fehlschlagende Aktion zuverlässig machen: " + v.titel.replace(/^Wiederholt fehlgeschlagen: /, "") : "Das Ergebnis soll halten, statt täglich erneut erledigt zu werden: " + v.titel.replace(/^Dieselbe Arbeit an \d+ Tagen erneut erledigt: /, "");
  const abnahme = [
    "Ein neuer Regressionstest stellt die Bedingungen aus dem Beleg nach („" + str(v.beleg, 120) + "“) und scheitert ohne die Änderung aus fachlichem Grund (Erwartung nicht erfüllt – kein Syntax-, Import- oder Zeitfehler).",
    "Derselbe Test besteht mit der Änderung; alle bestehenden Tests bleiben grün (keiner abgeschwächt, übersprungen oder gelöscht).",
    "Geändert wird nur App-Code; keine Änderung an Sicherheits-, Berechtigungs-, Kosten-, Verschlüsselungs-, Not-Aus- oder Freigabecode, an Abläufen, Regelwerken oder Versionsnummern.",
    "Nach der Übernahme tritt der Beleg in 7 Tagen nicht erneut auf (Prüfung durch die App).",
  ];
  const text = ["ENTWICKLUNGSAUFTRAG (vorbereitet, nicht gestartet)", "Art: " + abg, "Anforderung: " + anforderung, "Nutzen: " + v.nutzen + "/5 – " + v.beleg, "Abnahmekriterien (vorab festgelegt, von der programmierenden KI nicht änderbar):", ...abnahme.map((a, i) => i + 1 + ". " + a), "Bereich: nur App-Code. Start nur durch dich (KI_KORREKTUR_AUTO bleibt aus); Ergebnis höchstens als Entwurfs-Pull-Request, nie automatisch zusammengeführt."].join("\n");
  // ab 2.56: derselbe Auftrag maschinenlesbar für den geschützten Korrekturablauf (Eingabe „auftrag“, quelle=auftrag).
  // Ohne Abnahmefälle: Aus einem Beleg lassen sich keine verlässlichen Ein-/Ausgabewerte ableiten – nichts wird erfunden.
  // Der Ablauf kennzeichnet den Entwurf dann ausdrücklich als „ohne unabhängige Abnahme“.
  // ab 2.57: ursprüngliche Fehlerkennung mitgeben (Praxisprüfung 22.12.2026: ohne sie analysierte der Ablauf nur die
  // Auftragskennung „vp_rep_…“ und verlor den stärksten Hinweis – die Stelle, an der der Fehler gemeldet wird)
  const fk = /^rep:/.test(v.id) ? v.id.slice(4) : /^fehl:/.test(v.id) ? "aktion:" + v.id.slice(5) : "";
  const auftrag = { art: abg === "Fehlerbehebung" ? "fehlerbehebung" : "verbesserung", kennung: vpSchluessel(v.id), ...(/^[\w:.\-/]{2,80}$/.test(fk) ? { fehlerkennung: fk } : {}), titel: str(v.titel, 150), komponente: "App", anforderung, nutzen: str(v.nutzen + "/5 – " + v.beleg, 500), bisher: str(v.beleg, 500), abnahmekriterien: abnahme, herkunft: "app" };
  return { abgrenzung: abg, anforderung, nutzen: v.nutzen, abnahme, text, auftrag, json: JSON.stringify(auftrag) };
}
/* Trockenlauf für vorbereitete Datenlösungen (nur doppelte Aufgaben): auf einer Kopie anwenden, Ergebnis prüfen – nichts ändern */
function vpTrockenlauf(v, T = S) {
  if (!/^dop:aufgabe:/.test(v.id) || typeof clone !== "function") return null;
  try {
    const ids = v.id.slice("dop:aufgabe:".length).split("|");
    const K = clone(T);
    const L = K.tasks.filter((x) => ids.includes(x.id));
    if (L.length !== 2) return null;
    const rang = (y) => (y.due ? 2 : 0) + (y.prio === "hoch" ? 1 : 0);
    const weg = rang(L[0]) > rang(L[1]) ? L[1] : rang(L[1]) > rang(L[0]) ? L[0] : L[1];
    weg.done = true;
    const ok = !pbDoppelungen(K).some((d) => d.id === v.id) && K.tasks.filter((x) => !x.deleted && !x.done).length === T.tasks.filter((x) => !x.deleted && !x.done).length - 1;
    return { ok, text: ok ? "Trockenlauf auf einer Kopie: Doppelung verschwindet, sonst keine Änderung" : "Trockenlauf ohne eindeutiges Ergebnis" };
  } catch (e) {
    return null;
  }
}
/* Zielstufe nach festen Regeln (nichts erfunden) */
function vpZielstufe(v, T = S) {
  const k = vpKlasse(v);
  if (k === "blockiert") return { stufe: "blockiert", grund: "Dafür fehlt eine technische Fähigkeit (z. B. Internetquellen ohne Claude)" };
  if (v.score <= VP_ZURUECK_AB && v.dringlichkeit <= 2) return { stufe: "zurueck", grund: "Geringer Nutzen im Verhältnis zu Aufwand, Risiko und Ressourcen (Punktzahl " + v.score + ") – wird bei Veränderung neu bewertet" };
  if (k === "daten") {
    const tl = vpTrockenlauf(v, T);
    return tl && tl.ok ? { stufe: "freigabe", grund: tl.text + " – übernehmen nur mit deinem Tipp", getestet: true } : { stufe: "vorbereitet", grund: "Vorschlag liegt bereit: " + v.beleg };
  }
  if (k === "code") return { stufe: "freigabe", grund: "Entwicklungsauftrag vorbereitet – startet nie von selbst", loesbar: true };
  return { stufe: "freigabe", grund: VP_KLASSE_TEXT[k] };
}
/* ab 2.56: Ergebnis eines Korrekturlaufs zu einem Entwicklungsauftrag übernehmen. Der Agent meldet es als Hinweis mit der
   Kennung in eckigen Klammern (server/agent-technik.mjs); jüngstes Ergebnis zählt. Übernommen wird nur der Stand – der
   Entwurfs-PR wird nie automatisch zusammengeführt. */
function vpAblaufErgebnis(key, items = typeof AGENT !== "undefined" && AGENT ? [...(AGENT.items || []), ...(AGENT.recent || [])] : []) {
  const L = (items || []).filter((x) => x && typeof x.titel === "string" && x.titel.includes("[" + key + "]")).sort((a, b) => (b.at || 0) - (a.at || 0));
  if (!L.length) return null;
  const bereit = /^Entwicklungsauftrag umgesetzt/.test(L[0].titel);
  const link = (String(L[0].detail || "").match(/https:\/\/github\.com\/[\w./#-]+/) || [""])[0].replace(/[.#/-]+$/, ""); // Satzzeichen am Ende gehören nicht zum Link
  return { art: bereit ? "bereit" : "ohne", link, at: L[0].at || 0, versuche: L.length, text: bereit ? "Entwurfs-Pull-Request des eigenen KI-Workers hat alle verbindlichen Prüfungen bestanden" + (link ? " (" + link + ")" : "") + " – zusammenführen nur du" : "Lauf ohne sichere Lösung" + (L.length > 1 ? " (" + L.length + " Läufe)" : "") + " – wird weiterbearbeitet: Ursache tiefer analysieren statt denselben Auftrag zu wiederholen" };
}
/* Liste mit Stand: aktuelle Potenziale + gespeicherte, die nicht mehr auftreten (abgeschlossen) */
function vpStandListe(V, T = S, t = today(), items) {
  const sg = T.suggest || {};
  const R = V.map((v) => {
    let z = vpZielstufe(v, T);
    const erg = vpKlasse(v) === "code" ? vpAblaufErgebnis(vpSchluessel(v.id), items) : null;
    if (erg && erg.art === "bereit") z = { stufe: "freigabe", grund: "Getestet vom Korrekturablauf: " + erg.text, getestet: true, loesbar: true };
    else if (erg) z = { ...z, grund: erg.text };
    const m = sg[vpSchluessel(v.id)];
    const alt = vpDekodieren(m);
    const wieder = alt === 7; // war abgeschlossen und tritt wieder auf: derselbe Eintrag, weiterbearbeitet
    return { ...v, klasse: vpKlasse(v), abgrenzung: vpAbgrenzung(v), stufe: z.stufe, grund: z.grund, getestet: !!z.getestet, loesbar: !!z.loesbar, auftrag: vpEntwicklungsauftrag(v), ergebnis: erg, seit: (m && m.until) || t, bekannt: !!m, wieder, vorher: alt >= 0 ? VP_STUFEN[alt][0] : null };
  });
  const aktiv = new Set(V.map((v) => vpSchluessel(v.id)));
  const fertig = Object.entries(sg)
    .filter(([k, m]) => k.startsWith("vp_") && !aktiv.has(k) && m)
    .map(([k, m]) => ({ key: k, stufe: "abgeschlossen", seit: m.until || "", at: m.at || 0, vorher: VP_STUFEN[vpDekodieren(m)] ? VP_STUFEN[vpDekodieren(m)][0] : null }));
  return { aktuell: R, abgeschlossen: fertig };
}
/* Stand fortschreiben (beim Ansehen des Paket-Fensters): neue Stufe speichern, nicht mehr auftretende → abgeschlossen,
   nach 60 Tagen „abgeschlossen“ entfernen. Gibt true zurück, wenn sich etwas änderte. */
function vpMerken(V, T = S, t = today(), now = Date.now()) {
  T.suggest = T.suggest || {};
  const L = vpStandListe(V, T, t);
  let ch = false;
  for (const v of L.aktuell) {
    const k = vpSchluessel(v.id);
    const i = VP_STUFEN.findIndex(([s]) => s === v.stufe);
    const m = T.suggest[k];
    if (vpDekodieren(m) === i) continue;
    T.suggest[k] = { until: (m && m.until) || t, mode: "later", at: now, ...vpKodieren(i) };
    ch = true;
  }
  for (const a of L.abgeschlossen) {
    const m = T.suggest[a.key];
    if (vpDekodieren(m) !== 7) (T.suggest[a.key] = { until: m.until || t, mode: "later", at: now, ...vpKodieren(7) }), (ch = true);
    else if ((m.at || 0) < now - 60 * 864e5) (delete T.suggest[a.key]), (ch = true);
  }
  return ch;
}
const vpPfad = (stufe, v) => {
  const weg = stufe === "blockiert" ? ["erkannt", "untersucht", "blockiert"] : stufe === "zurueck" ? ["erkannt", "untersucht", "priorisiert", "zurueck"] : v && v.klasse === "daten" ? ["erkannt", "untersucht", "priorisiert", "vorbereitet", "getestet", "freigabe", "abgeschlossen"] : v && v.klasse === "code" ? ["erkannt", "untersucht", "priorisiert", "loesbar", ...(v.getestet ? ["getestet"] : []), "freigabe", "abgeschlossen"] : ["erkannt", "untersucht", "priorisiert", "freigabe", "abgeschlossen"];
  const bis = stufe === "freigabe" && v && v.klasse === "daten" && !v.getestet ? weg.indexOf("vorbereitet") : weg.indexOf(stufe);
  return weg.map((s, i) => VP_STUFE_NAME[s] + (i <= bis ? " ✓" : " (offen)")).join(" → ");
};
function verbesserungHtml(T = S, P = null) {
  let V = [];
  try {
    V = verbesserungspotenziale(T, today(), P ? { P } : {});
  } catch (e) {
    return "";
  }
  const L = vpStandListe(V, T);
  const kopf = `<div class="mut">Aus deinen Daten erkannt (keine KI), nach Nutzen, Dringlichkeit, Aufwand, Risiko, Ressourcenverbrauch und vorhandenen Berechtigungen geordnet. Erkannt heißt nicht behoben; bekannte Potenziale werden weiterbearbeitet, nie neu vorgeschlagen.</div>`;
  const fertig = L.abgeschlossen.length ? `<details class="agd" id="vpFertig"><summary class="mut">Abgeschlossen – nicht mehr aufgetreten (${L.abgeschlossen.length})</summary><ul class="mut" style="font-size:13px">${L.abgeschlossen.map((a) => `<li data-vpk="${esc(a.key)}">erkannt seit ${esc(fmt(a.seit))}${a.vorher && a.vorher !== "abgeschlossen" ? " · zuletzt: " + esc(VP_STUFE_NAME[a.vorher]) : ""}</li>`).join("")}</ul></details>` : "";
  if (!V.length) return `<h3>Verbesserungspotenziale</h3><div class="card" id="apVerbesserung">${kopf}<p class="mut">Zurzeit nichts erkannt.</p>${fertig}</div>`;
  const li = (v) => `<li data-vp="${esc(v.id)}" data-stufe="${esc(v.stufe)}"><b>${esc(v.titel)}</b> <span class="chip">${esc(VP_ART[v.art])}</span> <span class="chip vp-stufe">${esc(VP_STUFE_NAME[v.stufe])}</span><div class="mut">${esc(v.beleg)}</div><div class="mut">Nutzen ${v.nutzen}/5 · Dringlichkeit ${v.dringlichkeit}/5 · Aufwand ${v.aufwand}/5 · Risiko ${v.risiko}/5 · Ressourcen ${v.ressource}/5 · Wer: ${esc(v.wer)}</div><div class="mut">${esc(v.kreislauf)} → ${esc(v.naechster)}</div><div class="mut vp-stand">Stand: ${esc(vpPfad(v.stufe, v))} · ${esc(v.grund)} · ${v.bekannt ? "bekannt seit " + esc(fmt(v.seit)) + (v.wieder ? " – wieder aufgetreten, derselbe Eintrag" : " – weiterbearbeitet") : "neu erkannt"} · ${esc(v.abgrenzung)}</div>${v.auftrag ? `<textarea readonly class="ap-ergebnis vp-auftrag" rows="6" data-id="vp-${esc(vpSchluessel(v.id))}">${esc(v.auftrag.text)}</textarea><div class="row"><button class="s" data-a="erKopie" data-id="vp-${esc(vpSchluessel(v.id))}">Entwicklungsauftrag kopieren</button></div><details class="agd vp-ablauf"><summary class="mut">Für den Korrekturablauf (ohne Claude)</summary><div class="mut">Im Ablauf „KI-Korrektur (geschützt)“ modus=korrektur, quelle=auftrag wählen und diesen Text unverändert in „auftrag“ einfügen. Ergebnis höchstens ein Entwurfs-Pull-Request; zusammenführen nur du.</div><textarea readonly class="ap-ergebnis vp-json" rows="3" data-id="vpj-${esc(vpSchluessel(v.id))}">${esc(v.auftrag.json)}</textarea><div class="row"><button class="s" data-a="vpKopie" data-id="vpj-${esc(vpSchluessel(v.id))}">Auftrag für den Ablauf kopieren</button></div></details>${v.ergebnis ? `<div class="mut vp-ergebnis" data-vperg="${esc(v.ergebnis.art)}">Ergebnis des Korrekturablaufs: ${esc(v.ergebnis.text)}</div>` : ""}` : ""}</li>`;
  const A = L.aktuell;
  return `<h3>Verbesserungspotenziale</h3><div class="card" id="apVerbesserung">${kopf}<ul class="vb-liste">${A.slice(0, 6).map(li).join("")}</ul>${A.length > 6 ? `<details class="agd"><summary class="mut">${A.length - 6} weitere</summary><ul class="vb-liste">${A.slice(6).map(li).join("")}</ul></details>` : ""}${fertig}</div>`;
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
  return `<div id="lernBuch"><div class="lsh">Ergebnisbuch (90 Tage)</div>${z.length ? z.map((k) => `<div class="lsz" data-lb="${k}"><span>${esc(LB_ART[k])}</span><b>${Z[k]}</b></div>`).join("") : '<div class="mut">Noch keine Maßnahmen oder Rückmeldungen.</div>'}<div class="mut" style="margin-top:6px">Fehlende Ergebnisdaten zählen nie als „unwirksam“ – unwirksam ist nur, was du so bewertet hast. Abgelehnte Empfehlungen und deine Korrekturen ändern die nächste Empfehlung (siehe „Warum dieser Ansatz“ im Arbeitspaket).</div>${lernArtenHtml(B)}</div>`;
}
/* ab 2.55: drei Arten von „Lernen“ sichtbar getrennt */
function lernArten(B) {
  const erfahrung = B.length;
  const themen = [...new Set(B.map((e) => e.thema || lernThema(e.t, e.metric)).filter(Boolean))];
  return [
    { k: "regel", n: "Regelbasiertes Lernen", t: "Feste, nachvollziehbare Regeln im Code: unwirksam Bewertetes nicht wiederholen, nach 2 Wochen ohne Umsetzung die nächste Option, Abgelehntes nur bei höherer Dringlichkeit, fehlende Daten ≠ unwirksam.", aktiv: true },
    { k: "erfahrung", n: "Gespeichertes Erfahrungswissen", t: erfahrung ? erfahrung + " Einträge (deine Bewertungen, Ablehnungen, Korrekturen, Entwürfe, Recherchen)" + (themen.length ? "; übertragbar auf ähnliche Aufgaben in: " + themen.map(lernThemaName).join(", ") : "") + "." : "Noch keine Einträge – es gibt nichts zu übertragen (das ist kein Mangel an Wirkung).", aktiv: erfahrung > 0 },
    { k: "training", n: "Modelltraining", t: "Nicht vorhanden. Das Sprachmodell lernt nicht dazu; „gelernt“ heißt hier nur: Regeln und gespeicherte Ergebnisse ändern Rangfolge und Empfehlungen.", aktiv: false },
  ];
}
function lernArtenHtml(B) {
  return `<div id="lernArten" style="margin-top:6px">${lernArten(B).map((a) => `<div class="mut" data-lernart="${a.k}"><b>${esc(a.n)}${a.k === "training" ? "" : a.aktiv ? " – aktiv" : " – noch leer"}:</b> ${esc(a.t)}</div>`).join("")}</div>`;
}
