/* ab 2.50: Geschäftliche Selbstständigkeit (docs/GESCHAEFT-PLAN.md, P1–P7)
   P1 Wochenbericht mit acht festen Abschnitten (Lage, Probleme, Fortschritte, Risiken, Entscheidungen, selbst erledigt,
      nächste Schritte, fehlende Informationen) – nur aus vorhandenen Daten, keine KI, keine Ursachenbehauptung.
   P2 Arbeitspakete: je Befund EIN fertig vorbereitetes Paket (Ursache, Belege, Recherchebedarf, Optionen, begründete
      Empfehlung, Entwürfe, Umsetzungsschritte, Prüfkriterium). Übernommen wird es mit EINER Bestätigung des Gründers
      (Handlung „paket.uebernehmen“, Stufe 2, Rückgängig-Punkt). Das Paket bündelt nur Schritte, die der Gründer auch
      einzeln selbst auslösen dürfte (Maßnahme starten, Entscheidungsvorlage anlegen) – keine neue Berechtigung, nichts
      mit Außenwirkung (Veröffentlichen, Senden, Zahlen bleiben Stufe 3 bzw. beim Gründer). Nie automatisch: Für
      „paket.uebernehmen“ gibt es keine Kategorie-Freigabe.
   P3 Recherchebedarf je Paket (vorhandenes gemeinsames Wissen zuerst, ehrlich „fehlt“ statt erfundener Fakten).
   P4 Marketing-Woche: Stand der nächsten 7 Tage im Studio und die konkreten Schritte dafür.
   P5 Entscheidungen mit Frist in 7 Tagen ohne Vorlage → Vorlage wird im Paket vorbereitet.
   P6 Wirkung: Maßnahmen der letzten 30 Tage mit Ergebnis und Kennzahlenveränderung (zeitlicher Zusammenhang). */

const AP_FRIST_TAGE = 7;
const AP_PRUEF_TAGE = 14;
const AP_MAX = 5;
const AP_KRIT = [
  ["Wirkung auf Registrierungen und Meetup-Anmeldungen", 5],
  ["Aufwand (Zeit)", 3],
  ["Risiko", 4],
  ["Umkehrbarkeit", 3],
];

/* Befund → Art des gemeinsamen Wissens (js/auftraege.js WISSEN_ARTEN); null = keine externe Recherche nötig */
function apRechercheArt(f) {
  const t = (f.title + " " + (f.action || "")).toLowerCase();
  if (f.g === "meetup" && /\bort\b|location|raum/.test(t)) return "ort";
  // Anmeldezahlen, fehlende Angaben usw. kennt nur der Gründer – dafür keine externe Recherche
  if (f.metric === "reg_total" || f.metric === "reg_week" || /nutzergewinn|neue nutzer|markteinf|startregion/.test(t)) return "nutzer";
  return null;
}
function apRecherche(f) {
  const art = apRechercheArt(f);
  if (!art) return { noetig: false, text: "Keine externe Recherche nötig – das Paket beruht auf deinen eigenen Daten." };
  const W = typeof wissenFuer === "function" ? wissenFuer(art) : { ergebnisse: [], laufend: [] };
  const frisch = W.ergebnisse.find((e) => e.frisch);
  if (frisch) return { noetig: false, art, vorhanden: frisch, text: (typeof wissenHerkunft === "function" ? wissenHerkunft(frisch) : "Recherche") + " vom " + new Date(frisch.at).toLocaleDateString("de-DE") + " liegt vor (extern, ungeprüft)" + (typeof wissenLueckeText === "function" && wissenLueckeText(frisch) ? " – " + wissenLueckeText(frisch) : "") + "." };
  if (W.laufend.length) return { noetig: false, art, laufend: W.laufend[0], text: "Recherche läuft bereits (Auftrag " + W.laufend[0].id + ") – kein neuer Auftrag nötig." };
  return { noetig: true, art, text: "Recherche nötig: " + (art === "ort" ? "geeignete Meetup-Orte" : "Nutzergewinnung in der Startregion") + ". Vorhandene Recherche fehlt oder ist älter als 30 Tage.", auftrag: typeof spRecherche === "function" ? spRecherche(art) : "" };
}
/* P5: Entscheidungsaufgaben mit Frist in 7 Tagen, für die keine Vorlage existiert */
function apEntscheidungFristen(T = S, t = today()) {
  const D = typeof decLive === "function" ? decLive(T) : [];
  return liveTasks(T).filter((x) => x.decision && !x.done && x.due && x.due <= addDays(t, AP_FRIST_TAGE) && !D.some((d) => d.status === "offen" && (similarTitle(d.titel, x.title) || similarTitle(d.titel.replace(/^Entscheidung vorbereiten: /, ""), x.title))));
}
function apVorlage(titel, frage, M) {
  return {
    titel,
    frage,
    kriterien: AP_KRIT.map(([n, g]) => ({ n, g })),
    optionen: M.slice(0, 3).map((m) => ({ n: m.t, risiko: typeof measureRisk === "function" ? measureRisk(m) : "" })),
    empfehlung: M[0] ? M[0].t + " (höchste Priorität nach Nutzen, Dringlichkeit und Aufwand – Einschätzung)" : "",
  };
}

/* P2: Arbeitspakete aus den aktuellen Befunden */
function arbeitspakete(T = S, t = today()) {
  const F = (typeof findings === "function" ? findings() : []).filter((f) => f.sev >= 1 && f.g !== "task" && !/^(ms-|sys-|rv-)/.test(f.id) && !f.wait);
  const P = [];
  for (const f0 of F) {
    const f = enrich(f0);
    if (!f.measures.length) continue;
    const L = typeof lsgPlan === "function" ? lsgPlan(f, T) : { ursache: null, wissen: [], vorhanden: null, optionen: [], entscheidung: "" };
    const lauf = liveTasks(T).find((x) => x.fid === f.id && x.src === "massnahme" && !x.done);
    const vorhanden = lauf || L.vorhanden || null;
    const m0 = f.measures[0];
    const rech = apRecherche(f);
    const aussen = f.g === "studio" || /instagram|e-mail|veröffentlich|preis|werbung/i.test(f.action || "");
    const mitVorlage = f.measures.length >= 2 && (aussen || f.sev >= 2);
    const vorlageTitel = "Weg wählen: " + f.title.slice(0, 80);
    const vorlageDa = typeof spDecOffen === "function" && spDecOffen(vorlageTitel, T);
    const mm = f.metric && T.metrics.find((x) => x.key === f.metric);
    const pruefAm = addDays(t, AP_PRUEF_TAGE);
    P.push({
      id: "ap-" + f.id,
      fid: f.id,
      titel: f.title,
      sev: f.sev,
      status: lauf ? "uebernommen" : vorhanden ? "vorhanden" : "offen",
      vorhanden: vorhanden ? { id: vorhanden.id, title: vorhanden.title } : null,
      ursache: L.ursache ? L.ursache + " (Annahme)" : "Nicht belegt – mögliche Ursachen siehe Optionen; erst nach Prüfung bekannt.",
      belege: (f.why || []).slice(0, 4),
      wissen: L.wissen || [],
      recherche: rech,
      optionen: f.measures.slice(0, 3).map((m) => ({ t: m.t, prio: m.prio, nutzen: LV[m.n], aufwand: LV[m.a], risiko: typeof measureRisk === "function" ? measureRisk(m) : "" })),
      empfehlung: { t: m0.t, warum: "Höchste Priorität (" + m0.prio + "): Nutzen " + LV[m0.n] + ", Dringlichkeit " + LV[m0.d] + ", Aufwand " + LV[m0.a] + "." + (rech.noetig ? " Vorher Recherche erledigen." : "") },
      entwuerfe: [
        "Maßnahme „" + m0.t + "“ mit Frist und Erfolgskontrolle",
        ...(m0.studio ? ["Instagram-Entwurf (bleibt Entwurf – freigeben und veröffentlichen nur durch dich)"] : []),
        ...(mitVorlage && !vorlageDa ? ["Entscheidungsvorlage „" + vorlageTitel + "“ mit " + Math.min(3, f.measures.length) + " Optionen"] : []),
        ...(rech.noetig && rech.auftrag ? ["Rechercheauftrag (Text zum Kopieren, nur mit Quellen)"] : []),
      ],
      schritte: [
        ...(rech.noetig ? ["Recherche durchführen lassen und Ergebnis prüfen"] : []),
        "Paket übernehmen (ein Tipp, mit Rückgängig-Punkt)",
        m0.t,
        ...(aussen ? ["Außenwirkung (Beitrag, E-Mail) gibst nur du frei"] : []),
        "Ergebnis am " + fmt(pruefAm) + " prüfen",
      ],
      pruef: mm ? { kennzahl: mm.name, bis: pruefAm, text: "„" + mm.name + "“ am " + fmt(pruefAm) + " höher als heute" + (typeof metricNow === "function" && metricNow(f.metric, T) ? " (Ausgangswert " + num(metricNow(f.metric, T).value) + ")" : " (noch kein Ausgangswert)") + " – zeitlicher Zusammenhang, kein Ursachenbeweis" } : { kennzahl: null, bis: pruefAm, text: "Der Hinweis „" + f.title.slice(0, 60) + "“ ist am " + fmt(pruefAm) + " verschwunden" },
      vorlage: mitVorlage && !vorlageDa ? apVorlage(vorlageTitel, "Welcher Weg löst „" + f.title.slice(0, 80) + "“ am besten?", f.measures) : null,
    });
  }
  // P5: Entscheidungen mit naher Frist ohne Vorlage
  for (const x of apEntscheidungFristen(T, t)) {
    const titel = "Entscheidung vorbereiten: " + x.title.slice(0, 80);
    if (typeof spDecOffen === "function" && spDecOffen(titel, T)) continue;
    P.push({
      id: "ap-dec-" + x.id,
      task: x.id,
      titel: x.title,
      sev: x.due < t ? 3 : 2,
      status: "offen",
      vorhanden: null,
      ursache: "Entscheidung mit Frist " + fmt(x.due) + " – bisher ohne Entscheidungsvorlage.",
      belege: [x.why || "Als geschäftliche Entscheidung markierte Aufgabe"],
      wissen: [],
      recherche: { noetig: false, text: "Angaben für die Optionen ergänzt du in der Vorlage; die AI erfindet keine Zahlen." },
      optionen: [],
      empfehlung: { t: "Vorlage anlegen und vor dem " + fmt(x.due) + " entscheiden", warum: "Ohne Vorlage fehlen Kriterien und Vergleich – die Frist ist nah." },
      entwuerfe: ["Entscheidungsvorlage „" + titel + "“ mit Kriterien (Optionen trägst du ein)"],
      schritte: ["Paket übernehmen (legt die Vorlage an)", "Optionen und Bewertung ergänzen", "Bis " + fmt(x.due) + " entscheiden"],
      pruef: { kennzahl: null, bis: x.due, text: "Entscheidung bis " + fmt(x.due) + " festgehalten" },
      vorlage: { titel, frage: x.title, kriterien: AP_KRIT.map(([n, g]) => ({ n, g })), optionen: [], empfehlung: "noch offen – Optionen fehlen, die AI erfindet keine" },
    });
  }
  return P.sort((a, b) => (a.status === "offen" ? 0 : 1) - (b.status === "offen" ? 0 : 1) || b.sev - a.sev).slice(0, AP_MAX);
}

/* Bündelfreigabe: EIN Tipp des Gründers übernimmt das ganze Paket (Rückgängig-Punkt; Ergebnis im Aktionsprotokoll) */
async function paketUebernehmen(id) {
  const p = arbeitspakete().find((x) => x.id === id);
  if (!p) return { ok: false, error: "Paket nicht mehr aktuell – der Befund hat sich erledigt." };
  if (p.status !== "offen") return { ok: false, error: p.status === "uebernommen" ? "Bereits übernommen." : "Dafür gibt es schon eine Aufgabe: „" + p.vorhanden.title + "“." };
  return act("paket.uebernehmen", "gruender", async () => {
    if (!(await makeUndoPoint("Vor Arbeitspaket"))) return { ok: false, error: "Rückgängig-Punkt nicht möglich – nichts verändert" };
    const teile = [];
    if (p.fid) {
      const x = startMeasure(p.fid, 0, S);
      if (x) {
        x.measure.checkAt = x.measure.checkAt > p.pruef.bis ? p.pruef.bis : x.measure.checkAt;
        teile.push("Maßnahme");
        if (x.measure.postId) teile.push("Instagram-Entwurf");
      }
    }
    if (p.vorlage && typeof spDecAusVorlage === "function" && !(typeof spDecOffen === "function" && spDecOffen(p.vorlage.titel, S))) {
      const d = spDecAusVorlage(p.vorlage);
      (S.dec = Array.isArray(S.dec) ? S.dec : []).push(d);
      teile.push("Entscheidungsvorlage");
    }
    if (!teile.length) return { ok: false, error: "Nichts zu übernehmen." };
    if (typeof FIND_MEMO !== "undefined") FIND_MEMO = null;
    await save();
    return { ok: true, teile, detail: p.titel.slice(0, 60) + ": " + teile.join(", ") };
  });
}

/* P4: Marketing-Woche (nur Studio-Daten; Veröffentlichen bleibt beim Gründer) */
function marketingWoche(T = S, t = today()) {
  if (!T.studio) return null;
  const P = livePosts(T).filter((p) => !p.demo);
  const in7 = P.filter((p) => p.date && p.date >= t && p.date <= addDays(t, 6) && p.status !== "abgelehnt");
  const frei = in7.filter((p) => p.status === "freigegeben").length;
  const entwurf = in7.filter((p) => p.status === "entwurf").length;
  const ziel = Math.max(1, Number(T.studio.settings && T.studio.settings.perWeek) || 3);
  const ohneErgebnis = P.filter((p) => p.status === "veroeffentlicht" && !p.metrics && p.date && p.date >= addDays(t, -14)).length;
  const anlass = typeof autoDrafts === "function" ? autoDrafts(T).length : 0;
  const S7 = [];
  if (entwurf) S7.push(pl(entwurf, "Entwurf", "Entwürfe") + " prüfen und freigeben");
  if (frei) S7.push(pl(frei, "freigegebenen Beitrag", "freigegebene Beiträge") + " selbst in Instagram veröffentlichen und hier vermerken");
  if (in7.length < ziel) S7.push((ziel - in7.length) + " weitere Beiträge planen (Ziel " + ziel + " je Woche)" + (anlass ? " – " + pl(anlass, "Entwurf", "Entwürfe") + " aus bestätigten Meetup-Daten bereitet die AI selbst vor" : ""));
  if (ohneErgebnis) S7.push("Ergebnisse für " + pl(ohneErgebnis, "veröffentlichten Beitrag", "veröffentlichte Beiträge") + " eintragen (sonst keine Wirkungsprüfung)");
  return { geplant: in7.length, frei, entwurf, ziel, ohneErgebnis, schritte: S7 };
}

/* P6: Wirkung der Maßnahmen (30 Tage) – nur zeitlicher Zusammenhang */
function wirkung(T = S, t = today()) {
  const M = liveTasks(T).filter((x) => x.measure && x.measure.start && x.measure.start >= addDays(t, -30));
  const z = (o) => M.filter((x) => x.measure.outcome === o).length;
  const mitDelta = M.map((x) => ({ x, d: typeof measureState === "function" ? measureState(x, T).delta : null })).filter((y) => y.d != null);
  // Messung P7 (Annahmequote): übernommene Arbeitspakete der letzten 30 Tage laut Aktionsprotokoll dieses Geräts
  const A = T === S && typeof ACTIONS !== "undefined" && Array.isArray(ACTIONS) ? ACTIONS : [];
  const pakete30 = A.filter((a) => a.name === "paket.uebernehmen" && a.ok && a.at >= Date.now() - 30 * 864e5).length;
  return { pakete30, n: M.length, wirksam: z("wirksam"), unklar: z("unklar"), nicht: z("nicht-wirksam"), offen: M.filter((x) => !x.measure.outcome).length, faellig: M.filter((x) => !x.measure.outcome && x.measure.checkAt <= t).length, mitDelta };
}

/* P1: acht Abschnitte für den Wochenbericht */
function wbAbschnitte(T = S, end = today()) {
  const start = addDays(end, -6);
  const dayOf = (ms) => (ms ? new Date(ms).toLocaleDateString("sv-SE") : "");
  const L = liveTasks(T);
  const offen = L.filter((x) => !x.done);
  const over = offen.filter((x) => x.due && x.due < end);
  const F = (typeof findings === "function" ? findings() : []).filter((f) => f.sev >= 1);
  const ph = typeof kxPhase === "function" ? (() => { try { return kxPhase(T); } catch (e) { return null; } })() : null;
  const K = typeof keyDevelopments === "function" ? keyDevelopments(T, end) : [];
  const lage = [
    ph ? (/unbekannt/i.test(ph.name) ? "Phase: unbekannt (fehlende Belege unter Punkt 8)" : "Phase: " + ph.name) + (ph.region && ph.region.ort ? " · Startregion bestätigt" : "") : null,
    "Aufgaben: " + offen.length + " offen, davon " + over.length + " überfällig",
    "Hinweise der AI: " + F.length + (F.some((f) => f.sev >= 3) ? " (davon " + F.filter((f) => f.sev >= 3).length + " dringend)" : ""),
  ].filter(Boolean);
  const probleme = F.filter((f) => f.sev >= 2).slice(0, 4).map((f) => f.title);
  if (over.length && !F.some((f) => f.id === "t-od")) probleme.push(pl(over.length, "überfällige Aufgabe", "überfällige Aufgaben"));
  const done = L.filter((x) => x.done && dayOf(x.doneAt) >= start && dayOf(x.doneAt) <= end);
  const W = wirkung(T, end);
  const mk = marketingWoche(T, end);
  const pub = T.studio ? livePosts(T).filter((p) => p.status === "veroeffentlicht" && (p.date || dayOf(p.publishedAt)) >= start && (p.date || dayOf(p.publishedAt)) <= end).length : 0;
  const fortschritte = [
    done.length ? pl(done.length, "Aufgabe", "Aufgaben") + " erledigt" + (done.length <= 3 ? ": " + done.map((x) => x.title).join(", ") : "") : null,
    pub ? pl(pub, "Beitrag", "Beiträge") + " veröffentlicht" : null,
    W.wirksam ? pl(W.wirksam, "Maßnahme", "Maßnahmen") + " aus deiner Sicht wirksam (30 Tage)" : null,
    ...K.filter((k) => !k.bad).slice(0, 2).map((k) => k.text),
  ].filter(Boolean);
  const dec = typeof decisionsList === "function" ? decisionsList(T) : [];
  const fristDec = apEntscheidungFristen(T, end);
  const risiken = [
    ...F.filter((f) => f.sev >= 3 && !probleme.includes(f.title)).slice(0, 3).map((f) => f.title),
    ...K.filter((k) => k.bad).slice(0, 2).map((k) => k.text),
    ...fristDec.map((x) => "Entscheidung „" + x.title.slice(0, 60) + "“ fällig " + fmt(x.due) + " – ohne Vorlage"),
    W.faellig ? pl(W.faellig, "Maßnahme", "Maßnahmen") + " ohne Auswertung trotz Prüftermin – Wirkung unbekannt" : null,
  ].filter(Boolean);
  const entscheidungen = dec.slice(0, 5).map((d) => d.title);
  // selbst erledigt: nur echte, erfolgreiche Handlungen der App in dieser Woche (Aktionsprotokoll, ohne Routine)
  const A = T === S && typeof ACTIONS !== "undefined" && Array.isArray(ACTIONS) ? ACTIONS : [];
  const von = new Date(start + "T00:00").getTime();
  const sel = {};
  for (const a of A) if (a.ok && a.by === "auto" && a.at >= von && !/^(snapshot|sync|kpi\.fetch|task\.fetch|agent\.zf_senden|agent\.auftrag_app|lauf\.run)/.test(a.name)) sel[a.name] = (sel[a.name] || 0) + 1;
  const selbst = Object.entries(sel).map(([k, n]) => (POLICY[k] ? POLICY[k].n : k) + " (" + n + "×)");
  const AP = arbeitspakete(T, end).filter((p) => p.status === "offen");
  const naechste = [...AP.slice(0, 3).map((p) => p.empfehlung.t + " – Paket „" + p.titel.slice(0, 50) + "“ ist vorbereitet"), ...(mk ? mk.schritte.slice(0, 2) : [])];
  const fehlend = [...(ph && ph.unbekannt ? ph.unbekannt.slice(0, 4) : []), ...AP.filter((p) => p.recherche.noetig).slice(0, 2).map((p) => p.recherche.text)];
  if (W.mitDelta.length === 0 && W.n) fehlend.push("Kennzahlenwerte nach Start der Maßnahmen (ohne sie keine Wirkungsprüfung)");
  return { lage, probleme, fortschritte, risiken, entscheidungen, selbst, naechste, fehlend, pakete: AP.length, marketing: mk, wirkung: W };
}
const WB_TITEL = [
  ["lage", "Aktuelle Lage", "keine Angaben"],
  ["probleme", "Konkrete Probleme", "keine erkannt"],
  ["fortschritte", "Fortschritte", "keine belegten Fortschritte in dieser Woche"],
  ["risiken", "Risiken", "keine erkannt"],
  ["entscheidungen", "Notwendige Entscheidungen", "keine offen"],
  ["selbst", "Selbstständig erledigt (Aktionsprotokoll dieses Geräts)", "nichts – die App hat in dieser Woche keine eigenen Arbeiten ausgeführt"],
  ["naechste", "Sinnvolle nächste Schritte", "keine – nichts Dringendes"],
  ["fehlend", "Fehlende Informationen", "keine"],
];
function wbZeilen(T = S, end = today()) {
  const A = wbAbschnitte(T, end);
  const out = ["ZUSAMMENFASSUNG (8 Punkte, aus deinen Daten)"];
  WB_TITEL.forEach(([k, n, leer], i) => {
    out.push(i + 1 + ". " + n + ":");
    out.push(...(A[k].length ? A[k].map((x) => "   - " + x) : ["   - " + leer]));
  });
  if (A.pakete) out.push("→ " + pl(A.pakete, "Arbeitspaket", "Arbeitspakete") + " fertig vorbereitet (Startseite › Arbeitspakete) – je Paket genügt eine Bestätigung.");
  return out;
}

/* ---------- Darstellung ---------- */
function paketeKarteHtml(T = S) {
  let P = [];
  try {
    P = arbeitspakete(T).filter((p) => p.status === "offen");
  } catch (e) {
    return "";
  }
  if (!P.length) return "";
  return `<div class="card rec" id="pakete"><div class="row sp todo" data-a="pakete" data-id="" role="button" tabindex="0" style="flex-wrap:nowrap"><div style="min-width:0"><div><b>📦 ${esc(pl(P.length, "Arbeitspaket", "Arbeitspakete"))} vorbereitet</b></div><div class="mut">Ursache, Optionen, Empfehlung, Entwürfe und Prüfkriterium – je Paket eine Bestätigung.</div></div><span class="chev">${ic("chevron")}</span></div></div>`;
}
function paketHtml(p) {
  const z = (k, v) => (v ? `<div class="ap-z" data-ap="${k}"><b>${esc(AP_NAME[k])}:</b> ${v}</div>` : "");
  const li = (L) => `<ul>${L.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
  const stat = p.status === "offen" ? "" : p.status === "uebernommen" ? '<span class="chip">übernommen</span>' : '<span class="chip">schon als Aufgabe</span>';
  return `<details class="card ap" data-id="${esc(p.id)}"><summary><b>${esc(p.titel)}</b> ${stat}<div class="mut">Empfehlung: ${esc(p.empfehlung.t)}</div></summary>
${z("ursache", esc(p.ursache))}${p.belege.length ? z("belege", li(p.belege)) : ""}${p.wissen.length ? z("wissen", esc(p.wissen.join(" · "))) : ""}${z("recherche", esc(p.recherche.text) + (p.recherche.noetig && p.recherche.auftrag ? `<textarea readonly class="ap-auftrag" rows="4">${esc(p.recherche.auftrag)}</textarea>` : ""))}${p.optionen.length ? z("optionen", li(p.optionen.map((o) => o.t + " (Priorität " + o.prio + ", Aufwand " + o.aufwand + ", Risiko: " + o.risiko + ")"))) : ""}${z("empfehlung", esc(p.empfehlung.t + " – " + p.empfehlung.warum))}${z("entwuerfe", li(p.entwuerfe))}${z("schritte", li(p.schritte))}${z("pruef", esc(p.pruef.text))}
${p.status === "offen" ? `<div class="row"><button class="s p" data-a="paketOk" data-id="${esc(p.id)}">Paket übernehmen</button></div><div class="mut">Legt nur interne Entwürfe an (Rückgängig möglich). Veröffentlichen, Senden und Bezahlen bleiben bei dir.</div>` : p.vorhanden ? `<div class="row"><button class="s" data-a="editTask" data-id="${esc(p.vorhanden.id)}">Aufgabe öffnen</button></div>` : ""}</details>`;
}
const AP_NAME = { ursache: "Ursache", belege: "Vorhandene Informationen", wissen: "Bezug im Gedächtnis", recherche: "Erforderliche Recherche", optionen: "Lösungsoptionen", empfehlung: "Empfehlung", entwuerfe: "Fertige Entwürfe beim Übernehmen", schritte: "Umsetzungsschritte", pruef: "Prüfkriterium" };
function arbeitSheet() {
  const P = arbeitspakete();
  const mk = marketingWoche();
  const W = wirkung();
  sheet(`<h1>Arbeitspakete</h1><p class="mut">Vorbereitet aus deinen Daten (keine KI). Ein Paket bündelt zusammengehörende Schritte; „Paket übernehmen“ ist eine einzige Bestätigung mit Rückgängig-Punkt.</p><div id="apListe">${P.length ? P.map(paketHtml).join("") : '<p class="mut">Zurzeit kein Paket nötig.</p>'}</div>${
    mk ? `<h3>Marketing-Woche</h3><div class="card" id="apMarketing"><div class="mut">Nächste 7 Tage: ${mk.geplant} geplant (Ziel ${mk.ziel}), ${mk.frei} freigegeben, ${mk.entwurf} Entwürfe</div>${mk.schritte.length ? `<ul>${mk.schritte.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : '<div class="mut">Alles im Plan.</div>'}</div>` : ""
  }<h3>Wirkung (30 Tage)</h3><div class="card" id="apWirkung"><div class="mut">${W.n ? `${pl(W.n, "Maßnahme", "Maßnahmen")}: ${W.wirksam} wirksam, ${W.unklar} unklar, ${W.nicht} nicht wirksam, ${W.offen} offen${W.faellig ? " – " + W.faellig + " zur Auswertung fällig" : ""}. Zeitlicher Zusammenhang, kein Ursachenbeweis.` : "Noch keine Maßnahmen in den letzten 30 Tagen."}</div><div class="mut">Übernommene Arbeitspakete (30 Tage, dieses Gerät): ${W.pakete30}</div></div><div class="row"><button data-a="close">Schließen</button></div>`);
}
