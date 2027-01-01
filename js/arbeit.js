/* ab 2.50: Geschäftliche Selbstständigkeit (docs/GESCHAEFT-PLAN.md, P1–P7)
   P1 Wochenbericht mit acht festen Abschnitten (Lage, Probleme, Fortschritte, Risiken, Entscheidungen, selbst erledigt,
      nächste Schritte, fehlende Informationen) – nur aus vorhandenen Daten, keine KI, keine Ursachenbehauptung.
   P2 Arbeitspakete: je Befund EIN fertig vorbereitetes Paket (Ursache, Belege, Recherchebedarf, Optionen, begründete
      Empfehlung, Entwürfe, Umsetzungsschritte, Prüfkriterium). Übernommen wird es mit EINER Bestätigung des Gründers
      (Handlung „paket.uebernehmen“, Stufe 2, Rückgängig-Punkt). Das Paket bündelt nur Schritte, die der Gründer auch
      einzeln selbst auslösen dürfte (Maßnahme starten, Entscheidungsvorlage anlegen) – keine neue Berechtigung, nichts
      mit Außenwirkung (Veröffentlichen, Senden, Zahlen bleiben Stufe 3 bzw. beim Gründer). Für „paket.uebernehmen“
      gibt es keine Kategorie-Freigabe; ab 2.67 bearbeitet die eigene Kategorie „kat.pakete“ (Freigabe des Gründers
      31.12.2026, standardmäßig aus, höchstens 2/Woche, 30 Tage) Pakete ohne Außenwirkung selbst – siehe paketeAuto.
   P3 Recherchebedarf je Paket (vorhandenes gemeinsames Wissen zuerst, ehrlich „fehlt“ statt erfundener Fakten).
   P4 Marketing-Woche: Stand der nächsten 7 Tage im Studio und die konkreten Schritte dafür.
   P5 Entscheidungen mit Frist in 7 Tagen ohne Vorlage → Vorlage wird im Paket vorbereitet.
   P6 Wirkung: Maßnahmen der letzten 30 Tage mit Ergebnis und Kennzahlenveränderung (zeitlicher Zusammenhang).
   ab 2.51 (Prüfung auf echten Nutzen):
   - Wochenbericht: „Einordnung“ statt nur Zählern – Schwerpunkt der Probleme, Tempo gegenüber den fälligen Aufgaben,
     unwirksame Maßnahmen, Reife der Pakete (alles regelbasiert, als Einschätzung gekennzeichnet).
   - Pakete: Vollständigkeit (bereit/fehlt), Führungskreislauf (Lage → … → Lernen) mit nächster Stufe, je Schritt wer
     handelt (selbstständig / bestehende Kategorie-Freigabe / vorbereitet / Gründer / technisch blockiert) und
     Vermeidung bereits unwirksamer Maßnahmen.
   - Wirkung: Belege je Maßnahme (Kennzahl vorher/nachher), nicht nur Anzahlen. */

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
  // ab 2.64: Finanzpakete → Wirtschaftslage (nur öffentlicher Rahmen: Inflation, Leitzins; keine Unternehmenszahlen)
  if (f.g === "fin" || /liquidit|reichweite|kostendeckung|preis/.test(t)) return "finanz";
  return null;
}
function apRecherche(f) {
  const art = apRechercheArt(f);
  if (!art) return { noetig: false, text: "Keine externe Recherche nötig – das Paket beruht auf deinen eigenen Daten." };
  const W = typeof wissenFuer === "function" ? wissenFuer(art) : { ergebnisse: [], laufend: [] };
  const frisch = W.ergebnisse.find((e) => e.frisch);
  if (frisch) return { noetig: false, art, vorhanden: frisch, text: (typeof wissenHerkunft === "function" ? wissenHerkunft(frisch) : "Recherche") + " vom " + new Date(frisch.at).toLocaleDateString("de-DE") + " liegt vor (extern, ungeprüft)" + (typeof wissenLueckeText === "function" && wissenLueckeText(frisch) ? " – " + wissenLueckeText(frisch) : "") + "." };
  if (W.laufend.length) return { noetig: false, art, laufend: W.laufend[0], text: "Recherche läuft bereits (Auftrag " + W.laufend[0].id + ") – kein neuer Auftrag nötig." };
  // Wirtschaftslage kommt nur aus der eigenen Datenrecherche des Agenten – nie ein Kopierauftrag an Claude
  // ab 2.66: Meetup-Ort recherchiert der Hintergrund-Agent selbst (Agent ab 1.22.0: erkennt den Bedarf in der freigegebenen
  // Zusammenfassung, nur öffentliche Quellen Wikidata/OpenStreetMap, Suchbegriff nur die bestätigte Startregion). Wenn alle
  // Voraussetzungen erfüllt sind, entfällt der Kopierauftrag an Claude – der Gründer muss nichts tun. Fehlt eine, bleibt
  // es ehrlich beim bisherigen Weg. Nutzergewinnung (Gruppen, Vereine) deckt die eigene Recherche NICHT ab.
  if (art === "ort" && apEigeneOrtsrecherche()) return { noetig: false, art, selbst: true, text: "Recherche geeigneter Meetup-Orte übernimmt der Hintergrund-Agent selbst (eigene Datenrecherche, nur öffentliche Quellen, Suchbegriff nur die Startregion) – kein Auftrag an Claude nötig. Das Ergebnis erscheint hier, sobald es vorliegt." };
  if (art === "finanz") return { noetig: false, art, text: "Wirtschaftslage (Inflation, Leitzins) liegt nicht vor – die eigene Datenrecherche des Agenten liefert sie bei Finanzplanung automatisch, sobald die Internetrecherche eingeschaltet ist (nur Eurostat und EZB, keine Unternehmenszahlen)." };
  return { noetig: true, art, text: "Recherche nötig: " + (art === "ort" ? "geeignete Meetup-Orte" : "Nutzergewinnung in der Startregion") + ". Vorhandene Recherche fehlt oder ist älter als 30 Tage.", auftrag: typeof spRecherche === "function" ? spRecherche(art) : "" };
}
/* Voraussetzungen der eigenen Ortsrecherche: Agent erreichbar, Internetrecherche vom Gründer eingeschaltet, Zusammenfassung
   freigegeben, Startregion bestätigt (ohne Region sendet der Agent keinen Suchbegriff und recherchiert nicht). */
function apEigeneOrtsrecherche(T = S) {
  const sel = typeof SELBST !== "undefined" ? SELBST : null;
  const zf = typeof AUF !== "undefined" && AUF ? AUF.zf : null;
  const region = typeof kxPhase === "function" ? kxPhase(T).region : null;
  return !!(sel && sel.geladen && sel.agent && sel.rechercheAktiv && zf && zf.aktiv && zf.an && region && region.ort);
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

/* ab 2.51: Maßnahmen, die der Gründer schon einmal als „nicht wirksam“ bewertet hat (gelernt, nicht wiederholen) */
function apUnwirksam(T = S) {
  return liveTasks(T).filter((x) => x.measure && x.measure.outcome === "nicht-wirksam").map((x) => ({ t: x.title, am: x.measure.checkAt || "" }));
}
/* Wer handelt? Nur Anzeige – vergibt keine Berechtigung (mayRun/POLICY entscheiden weiterhin). */
const AP_WER = { autonom: "selbstständig", freigabe: "bestehende Kategorie-Freigabe", vorbereitet: "vorbereitet – wartet auf dich", gruender: "deine Entscheidung", blockiert: "technisch blockiert" };
function apWer(p, T = S) {
  const W = [];
  const kat = p.fid && typeof katFuer === "function" ? katFuer(p.fid) : null;
  const katAn = kat && typeof liveGrants === "function" && liveGrants(T).some((g) => g.action === kat);
  if (katAn) W.push({ s: "Lösung über die Kategorie-Freigabe „" + (GRANTABLE[kat] ? GRANTABLE[kat].n : kat) + "“", art: "freigabe" });
  if (p.recherche.noetig) W.push({ s: "Recherche", art: p.recherche.auftrag ? "vorbereitet" : "blockiert", warum: p.recherche.auftrag ? "Auftragstext liegt bereit" : "kein Rechercheweg für diese Art" });
  if (p.recherche.laufend) W.push({ s: "Recherche läuft", art: "autonom" });
  if (p.recherche.selbst) W.push({ s: "Recherche (eigene Datenrecherche des Agenten)", art: "autonom", warum: "Internetrecherche eingeschaltet, Zusammenfassung freigegeben" });
  const selbst = p.status === "offen" && typeof activeGrant === "function" && activeGrant("kat.pakete", T) && apAutoPruefung(p).ok;
  if (selbst) W.push({ s: "Paket vollständig bearbeiten (Kategorie-Freigabe „Arbeitspakete ohne Außenwirkung“)", art: "freigabe" });
  else if (p.status === "offen") W.push({ s: "Paket übernehmen (eine Bestätigung)", art: "gruender" });
  if (p.task) W.push({ s: "Optionen eintragen und entscheiden", art: "gruender" });
  else if (p.empfehlung) W.push({ s: p.empfehlung.t, art: "gruender" });
  if (p.aussen) W.push({ s: "Außenwirkung freigeben", art: "gruender" });
  W.push({ s: "Ergebnis am " + fmt(p.pruef.bis) + " vergleichen und erinnern", art: "autonom" });
  return W;
}
/* Führungskreislauf je Paket: welche Stufe ist erreicht, welche als Nächstes */
const AP_STUFEN = ["Lage", "Problem", "Ursache", "Wissen", "Recherche", "Lösung", "Ausführung", "Prüfung", "Lernen"];
function apKreislauf(p, T = S) {
  const lauf = p.fid ? liveTasks(T).find((x) => x.fid === p.fid && x.measure) : null;
  const st = {
    Lage: true,
    Problem: true,
    Ursache: !/^Nicht belegt/.test(p.ursache) && !p.task,
    Wissen: p.wissen.length > 0 || !!p.recherche.vorhanden,
    Recherche: !p.recherche.noetig,
    Lösung: p.optionen.length > 0 || !!p.task,
    Ausführung: p.status !== "offen",
    Prüfung: !!(lauf && lauf.measure.outcome),
    Lernen: !!(lauf && lauf.measure.outcome && lauf.measure.outcome !== "unklar"),
  };
  // „Ursache“ und „Wissen“ sind nicht zwingend (ehrlich offen), blockieren den Kreislauf aber nicht
  const naechste = ["Recherche", "Lösung", "Ausführung", "Prüfung", "Lernen"].find((k) => !st[k]) || null;
  return { st, naechste };
}
/* Vollständigkeit: was ist fertig, was fehlt noch (ehrlich) */
function apVollstaendig(p) {
  const bereit = [],
    fehlt = [];
  (p.optionen.length >= 2 ? bereit : fehlt).push(p.optionen.length >= 2 ? p.optionen.length + " Optionen" : p.task ? "Optionen (trägst du ein)" : "Alternativen zur Empfehlung");
  (/^Nicht belegt/.test(p.ursache) ? fehlt : bereit).push(/^Nicht belegt/.test(p.ursache) ? "belegte Ursache" : "Ursache (Annahme)");
  (p.recherche.noetig ? fehlt : bereit).push(p.recherche.noetig ? "Recherche" : p.recherche.vorhanden ? "Recherche" : "keine Recherche nötig");
  if (p.pruef.kennzahl) (/noch kein Ausgangswert/.test(p.pruef.text) ? fehlt : bereit).push(/noch kein Ausgangswert/.test(p.pruef.text) ? "Ausgangswert der Kennzahl" : "Prüfkriterium mit Ausgangswert");
  else bereit.push("Prüfkriterium");
  if (p.entwuerfe.length) bereit.push(pl(p.entwuerfe.length, "Entwurf", "Entwürfe"));
  return { bereit, fehlt, komplett: !fehlt.length };
}

/* P2: Arbeitspakete aus den aktuellen Befunden */
function arbeitspakete(T = S, t = today()) {
  const F0 = (typeof findings === "function" ? findings() : []).filter((f) => f.sev >= 1 && f.g !== "task" && !/^(ms-|sys-|rv-|g-dup$)/.test(f.id) && !f.wait); // ab 2.54: g-dup hat eine fertige Lösung (ein Tipp), kein Paket
  // ab 2.52: Dubletten zusammenführen – Befunde zur selben Kennzahl (Ziel verfehlt, Trend, 7 Tage) und vom Regelmotor als
  // gleichbedeutend erkannte Befunde ergeben EIN Paket; Titel und Belege der anderen bleiben erhalten
  const E = F0.map(enrich);
  const gruppen = new Map();
  for (const f of E) {
    const k = f.metric ? "m:" + f.metric : f.dupOf && E.some((g) => g.id === f.dupOf) ? "f:" + f.dupOf : "f:" + f.id;
    (gruppen.get(k) || gruppen.set(k, []).get(k)).push(f);
  }
  const F = [...gruppen.values()].map((G) => {
    G.sort((a, b) => b.sev - a.sev || (b.score || 0) - (a.score || 0));
    return G.length > 1 ? { ...G[0], zusammen: G.slice(1) } : G[0];
  });
  const P = [];
  for (const f of F) {
    if (!f.measures.length) continue;
    const L = typeof lsgPlan === "function" ? lsgPlan(f, T) : { ursache: null, wissen: [], vorhanden: null, optionen: [], entscheidung: "" };
    // ab 2.53: auch über die Kennzahl erkennen (zusammengeführte Befunde: die Maßnahme kann an einem anderen Befund derselben Kennzahl hängen)
    const lauf = liveTasks(T).find((x) => x.src === "massnahme" && !x.done && (x.fid === f.id || (f.metric && x.measure && x.measure.metric === f.metric) || (f.zusammen || []).some((g) => g.id === x.fid)));
    const vorhanden = lauf || L.vorhanden || null;
    // ab 2.51: bereits als „nicht wirksam“ bewertete Maßnahmen nicht erneut empfehlen (gelernt)
    const U = apUnwirksam(T);
    const warUnwirksam = (m) => U.find((u) => similarTitle(u.t, m.t));
    const m0 = f.measures.find((m) => !warUnwirksam(m)) || f.measures[0];
    const gemieden = f.measures.filter((m) => m !== m0 && warUnwirksam(m) && f.measures.indexOf(m) < f.measures.indexOf(m0));
    const alleUnwirksam = !!warUnwirksam(m0);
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
      ursache: f.analyse && f.analyse.wahrscheinlichste ? f.analyse.wahrscheinlichste.t + " – " + f.analyse.wahrscheinlichste.urteil + " (Annahme; Dafür: " + f.analyse.wahrscheinlichste.fuer[0] + ")" : L.ursache ? L.ursache + " (Annahme)" : "Nicht belegt – mögliche Ursachen siehe Optionen; erst nach Prüfung bekannt.",
      belege: [...new Set([...(f.why || []), ...(f.zusammen || []).flatMap((g) => [g.title, ...(g.why || [])])].filter(Boolean))].slice(0, 6),
      zusammengefasst: (f.zusammen || []).map((g) => g.title),
      metric: f.metric || null,
      dringlichkeit: f.analyse ? f.analyse.bewertung.dringlichkeit : 0,
      fehlt: f.analyse ? (f.analyse.fehlt || []).slice(0, 4) : [],
      unlocks: !!f.unlocks,
      wissen: L.wissen || [],
      recherche: rech,
      optionen: f.measures.slice(0, 3).map((m) => ({ t: m.t, prio: m.prio, nutzen: LV[m.n], aufwand: LV[m.a], risiko: typeof measureRisk === "function" ? measureRisk(m) : "" })),
      empfehlung: { t: m0.t, warum: (gemieden.length ? "„" + gemieden[0].t + "“ hast du schon einmal als nicht wirksam bewertet – darum diese Option. " : "") + (alleUnwirksam ? "Achtung: auch diese Maßnahme war schon einmal nicht wirksam – vor dem Übernehmen prüfen, was diesmal anders ist. " : "") + "Priorität " + m0.prio + ": Nutzen " + LV[m0.n] + ", Dringlichkeit " + LV[m0.d] + ", Aufwand " + LV[m0.a] + "." + (rech.noetig ? " Vorher Recherche erledigen." : "") },
      gemieden: gemieden.map((m) => m.t),
      mIdx: f.measures.indexOf(m0),
      aussen,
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
  apNachbearbeiten(P, T, t);
  if (typeof pbAnwenden === "function") pbAnwenden(P, T, t); // ab 2.53: Agent-Hinweise verknüpfen, Weiterbearbeitung
  for (const p of P) {
    p.vollstaendig = apVollstaendig(p);
    p.kreislauf = apKreislauf(p, T);
    p.wer = apWer(p, T);
    if (p.weiter) p.wer.push({ s: "Hindernis benennen oder Problem bewusst zurückstellen", art: "gruender" });
    if (typeof pbStand === "function") p.stand = pbStand(p, T, t); // ab 2.53: Bearbeitungsstand je Problem
  }
  const out = P.slice(0, AP_MAX);
  // ab 2.55: fertige Arbeitsergebnisse (Marketingplan, Meetup-Vorbereitung, Zielgruppe, Datenqualität) je Paket, vollständiger
  // Paketaufbau (11 Bestandteile), gebündelte Rückfragen und verbleibende Schritte für den Gründer (js/ergebnisse.js)
  if (typeof erAnwenden === "function") {
    erAnwenden(out, T, t);
    erSchritteAnwenden(out, T, t);
  }
  return out;
}

/* ab 2.52: Priorität (Wirkung, Abhängigkeiten, Kosten des Abwartens), Prüfzeitpunkte, Verknüpfung mit vorhandenen
   Aufgaben, eine Recherche je Art und ein fertiges Arbeitsergebnis je Paket */
const apTage = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
const apMeetupBezug = (p) => /^(mt-|ap-mt)/.test(p.fid || "") || p.metric === "signups" || p.metric === "attend";
function apNachbearbeiten(P, T = S, t = today()) {
  const u = T.meetup || {};
  const mtTage = u.date && u.date >= t ? apTage(t, u.date) : null;
  for (const p of P) {
    const G = [];
    let s = p.sev * 10;
    if (p.task) {
      const x = liveTasks(T).find((y) => y.id === p.task);
      const d = x && x.due ? apTage(t, x.due) : null;
      if (d != null && d <= 3) (s += 15), G.push(d < 0 ? "Entscheidung überfällig" : "Entscheidung fällig in " + pl(d, "Tag", "Tagen") + " – Abwarten verschiebt alles, was davon abhängt");
      else if (d != null && d <= 7) (s += 8), G.push("Entscheidung fällig in " + d + " Tagen");
    }
    if (apMeetupBezug(p) && mtTage != null && mtTage <= 7) (s += 6), G.push("Meetup in " + pl(mtTage, "Tag", "Tagen"));
    if (p.unlocks) (s += 4), G.push("Voraussetzung für andere Schritte");
    if (p.dringlichkeit) (s += p.dringlichkeit * 2), G.push("Kennzahl-Dringlichkeit " + p.dringlichkeit + "/5");
    if (p.fid === "g-gap") (s -= 5), G.push("Grundwissen – wichtig, aber nicht zeitkritisch");
    p.prio = s;
    p.prioGrund = G.length ? G.join(" · ") : "nach Schwere des Befunds";
    // Vorhandene Aufgabe zum Ort: kein zweiter Vorschlag, sondern Verweis auf die Aufgabe
    if (/^mt-(ms|no)$/.test(p.fid || "") && (p.fid === "mt-no" || /Ort/.test(p.titel))) {
      const x = liveTasks(T).find((y) => !y.done && /\bort\b|location|raum|lokal/i.test(y.title));
      if (x) {
        p.verknuepft = { id: x.id, title: x.title, due: x.due || "" };
        if (p.status === "offen") (p.status = "vorhanden"), (p.vorhanden = { id: x.id, title: x.title });
        p.empfehlung = { t: "Vorhandene Aufgabe „" + x.title.slice(0, 60) + "“ erledigen" + (x.due ? " (Frist " + fmt(x.due) + ")" : ""), warum: "Die Aufgabe deckt das Problem schon ab – kein zweiter Vorschlag." + (mtTage != null ? " Das Meetup ist in " + pl(mtTage, "Tag", "Tagen") + "; ohne Ort wirken Einladungen kaum." : "") };
      }
    }
    // Prüfzeitpunkte: Vorabprüfung VOR dem Meetup, Wirkungsprüfung danach bzw. nach 14 Tagen
    if (apMeetupBezug(p) && mtTage != null) {
      const am = mtTage <= 2 ? t : addDays(u.date, -2) < addDays(t, 7) ? addDays(u.date, -2) : addDays(t, 7);
      const g = Number(u.goal);
      p.pruef.vorab = {
        am,
        text: "Vorabprüfung am " + fmt(am) + " (vor dem Meetup am " + fmt(u.date) + "): " + (p.metric === "signups" && g > 0 ? "mindestens " + num(Math.ceil(g * (mtTage <= 7 ? 0.9 : 0.75))) + " Anmeldungen (Richtwert, Annahme)" : u.place ? "Einladung verschickt, Anmeldungen steigen" : "Ort steht fest, Einladung kann raus"),
      };
      if (p.metric === "signups" || p.metric === "attend") {
        p.pruef.bis = addDays(u.date, 1);
        p.pruef.text = "Wirkungsprüfung am " + fmt(p.pruef.bis) + ": „" + p.pruef.kennzahl + "“ beim Meetup gegenüber dem Ausgangswert" + (typeof metricNow === "function" && p.metric && metricNow(p.metric, T) ? " (" + num(metricNow(p.metric, T).value) + ")" : "") + " – zeitlicher Zusammenhang, kein Ursachenbeweis";
      }
      p.schritte = p.schritte.map((x) => (/^Ergebnis am .* prüfen$/.test(x) ? "Vorabprüfung am " + fmt(am) + ", Wirkungsprüfung am " + fmt(p.pruef.bis) : x));
    }
  }
  // Bereits übernommene Pakete rücken nach hinten; ein Paket mit vorhandener, verknüpfter Aufgabe bleibt sichtbar
  const rang = (p) => p.prio - (p.status === "uebernommen" ? 20 : p.status === "vorhanden" && !p.verknuepft ? 8 : 0);
  P.sort((a, b) => rang(b) - rang(a));
  // Recherche je Art nur einmal (im wichtigsten Paket), die anderen verweisen darauf
  const rech = new Map();
  for (const p of P) {
    const r = p.recherche;
    if (!r || !r.art || !(r.noetig || r.laufend)) continue;
    const erst = rech.get(r.art);
    if (!erst) rech.set(r.art, p);
    else {
      p.recherche = { noetig: false, art: r.art, verweis: erst.id, text: "Dieselbe Recherche gehört zum Paket „" + erst.titel.slice(0, 60) + "“ – kein zweiter Auftrag." };
      p.entwuerfe = p.entwuerfe.filter((x) => !/^Rechercheauftrag/.test(x));
      p.schritte = p.schritte.filter((x) => !/^Recherche durchführen/.test(x));
    }
  }
  for (const p of P) p.ergebnis = apErgebnis(p, T, t);
}

/* Fertiges Arbeitsergebnis zum Kopieren: Analyse mit Maßnahmenplan, Entscheidungsvorlage oder Recherche-Briefing.
   Jede Aussage gekennzeichnet; nichts erfunden – fehlende Angaben stehen als „fehlt“ darin. */
function apErgebnis(p, T = S, t = today()) {
  const Z = [];
  const k = (a, x) => Z.push("[" + (typeof anArt !== "undefined" ? anArt[a] : a) + "] " + x);
  const u = T.meetup || {};
  const plan = (L) => L.map((o, i) => (i + 1) + ". " + o.t + (o.frist ? " – bis " + fmt(o.frist) : "") + (o.grund ? " (" + o.grund + ")" : ""));
  if (p.metric && typeof ursachenAnalyse === "function") {
    const U = ursachenAnalyse(p.metric, T, t);
    if (U && U.bewertung.ist != null) {
      Z.push("Analyse: " + U.name + " (Stand " + fmt(U.bewertung.stand) + ")");
      for (const a of U.bewertung.aussagen) k(a.art, a.t);
      const zh = typeof zusammenhaenge === "function" ? zusammenhaenge(T).filter((z) => z.ziel === p.metric || z.quelle === p.metric) : [];
      for (const z of zh) k("schluss", z.text);
      if (U.hypothesen.length) {
        Z.push("Mögliche Erklärungen (nach Gewicht der Belege):");
        for (const x of ursachenText(U)) k("annahme", x);
      }
      if (U.fehlt.length) Z.push("Fehlende Informationen: " + U.fehlt.join("; ") + ".");
      const M = (typeof anMassnahmen === "function" ? anMassnahmen(p.metric, T) : null) || [];
      if (M.length) {
        Z.push("Maßnahmenplan:");
        Z.push(...plan(M.slice(0, 3).map((m) => ({ ...m, frist: m.d >= 3 ? addDays(t, 2) : m.d === 2 ? addDays(t, 7) : addDays(t, 14) }))));
      }
      if (p.pruef.vorab) Z.push(p.pruef.vorab.text);
      Z.push("Prüfung: " + p.pruef.text);
      return { art: "analyse", titel: "Analyse und Maßnahmenplan", text: Z.join("\n") };
    }
  }
  if (p.vorlage) {
    const x = p.task ? liveTasks(T).find((y) => y.id === p.task) : null;
    Z.push("Entscheidungsvorlage: " + p.vorlage.frage);
    if (x && x.due) Z.push("Frist: " + fmt(x.due) + " (" + (apTage(t, x.due) < 0 ? "überfällig" : "noch " + pl(apTage(t, x.due), "Tag", "Tagen")) + ")");
    Z.push("Kriterien (Gewicht 1–5): " + p.vorlage.kriterien.map((c) => c.n + " " + c.g).join(", "));
    if (p.vorlage.optionen.length) Z.push("Optionen:", ...p.vorlage.optionen.map((o, i) => String.fromCharCode(65 + i) + ") " + o.n + (o.risiko ? " – Risiko: " + o.risiko : "")));
    else Z.push("Optionen: A) …  B) …  (trägst du ein; die AI erfindet keine Zahlen)");
    // ab 2.55: die Option „nicht entscheiden“ ist immer vollständig vorbereitet – Folgen nur aus vorhandenen Daten
    const abh = x ? liveTasks(T).filter((y) => !y.done && y.after === x.id) : [];
    Z.push(String.fromCharCode(65 + Math.max(2, p.vorlage.optionen.length)) + ") Nicht entscheiden / verschieben – Folgen: " + (x && x.due ? "Frist " + fmt(x.due) + " verstreicht" : "keine Frist betroffen") + "; " + (abh.length ? pl(abh.length, "abhängige Aufgabe wartet", "abhängige Aufgaben warten") + " (" + abh.slice(0, 3).map((y) => "„" + str(y.title, 40) + "“").join(", ") + ")" : "keine abhängigen Aufgaben") + ".");
    Z.push("Empfehlung: " + (p.vorlage.empfehlung || "offen"));
    Z.push("Was fehlt für die Entscheidung: Kosten und erwartete Wirkung je Option (deine Angaben).");
    return { art: "vorlage", titel: "Entscheidungsvorlage", text: Z.join("\n") };
  }
  if (/^mt-/.test(p.fid || "") && (p.recherche.art === "ort" || /Ort/.test(p.titel))) {
    const g = Number(u.goal),
      su = T.metrics.find((x) => x.key === "signups"),
      sc = su && cur(su);
    Z.push("Recherche-Briefing: Ort für das Meetup" + (u.date ? " am " + fmt(u.date) : ""));
    k("fakt", "Datum: " + (u.date ? fmt(u.date) : "fehlt") + "; Ziel: " + (g > 0 ? num(g) + " Teilnehmende" : "fehlt") + "; aktuelle Anmeldungen: " + (sc ? num(sc.value) + " (" + fmt(sc.date) + ")" : "unbekannt") + ".");
    Z.push("Anforderungen (aus deinen Daten abgeleitet): Platz für mindestens " + (g > 0 ? num(Math.ceil(g * 1.2)) + " Personen (Ziel + 20 % Puffer)" : "… Personen (Ziel fehlt)") + "; am " + (u.date ? fmt(u.date) : "Termin") + " verfügbar; gut erreichbar; Kosten im Rahmen deines Budgets; passt zum Format.");
    if (p.verknuepft) Z.push("Vorhandene Aufgabe: „" + p.verknuepft.title + "“" + (p.verknuepft.due ? " (Frist " + fmt(p.verknuepft.due) + ")" : ""));
    if (p.recherche.vorhanden) Z.push("Vorhandene Recherche: " + p.recherche.text);
    else if (p.recherche.auftrag) Z.push("Rechercheauftrag (nur mit Quellen):", p.recherche.auftrag);
    Z.push("Entscheidung: Ort wählen – deine Entscheidung" + (u.date ? "; spätestens " + fmt(addDays(u.date, -5) < t ? t : addDays(u.date, -5)) + ", damit die Einladung rechtzeitig rausgeht" : "") + ".");
    if (p.pruef.vorab) Z.push(p.pruef.vorab.text);
    return { art: "briefing", titel: "Recherche-Briefing", text: Z.join("\n") };
  }
  Z.push("Plan: " + p.titel);
  Z.push(...plan([{ t: p.empfehlung.t, frist: p.pruef.vorab && p.pruef.vorab.am < addDays(t, 7) ? p.pruef.vorab.am : addDays(t, 7) }, ...p.optionen.filter((o) => o.t !== p.empfehlung.t).slice(0, 2).map((o) => ({ t: "Alternative: " + o.t }))]));
  if (p.pruef.vorab) Z.push(p.pruef.vorab.text);
  Z.push("Prüfung: " + p.pruef.text);
  return { art: "plan", titel: "Umsetzungsplan", text: Z.join("\n") };
}

/* ab 2.68 (Auftrag 2.68 §5): Arbeitsergebnis eines Pakets = eigenes Ergebnis (apErgebnis) + die fachlich passenden fertigen
   Arbeitsergebnisse aus js/ergebnisse.js (Meetup-Vorbereitung, Marketingplan, Zielgruppe, Datenqualität), auch wenn die
   Ansicht sie einem anderen Paket zeigt. Nur vorhandene Funktionen, nichts erfunden. */
function apErgebnisVoll(p, T = S, t = today()) {
  const E = [];
  if (p.ergebnis && p.ergebnis.text) E.push(p.ergebnis);
  if (typeof fertigeErgebnisse === "function" && typeof erPasst !== "undefined")
    for (const r of fertigeErgebnisse(T, t)) if (erPasst[r.art] && erPasst[r.art](p) && !E.some((e) => e.titel === r.titel)) E.push(r);
  if (!E.length) return null;
  const fehlt = [];
  for (const e of E) for (const f of e.fehlt || []) if (!fehlt.includes(f)) fehlt.push(f);
  return { art: E[0].art, titel: E.map((e) => e.titel).join(" + ").slice(0, 120), text: str(E.map((e) => e.text).join("\n\n"), 4000), fehlt };
}
/* Qualität: Was ist NEU gegenüber Titel, Empfehlung, Optionen und Prüfkriterium, was ist KONKRET (Datum oder Zahl, kein
   Platzhalter), was FEHLT. Stufen: „ergebnis“ (eigenständig nutzbar), „geruest“ (Aufbau steht, Wesentliches fehlt),
   „wiederholung“ (nur die vorhandene Empfehlung). Feste Regel, kein KI-Aufruf. Die Anzahl der Zeilen allein reicht nie:
   Platzhalter zählen gegen das Ergebnis. */
const AP_PLATZ = /…|\[[^\]]*fehlt\]|\bfehl(t|en)\b|trägst du ein|unbekannt|noch offen/i;
const apNorm = (x) => String(x || "").toLowerCase().replace(/^[\s\d.)\-–•[\]x]+/, "").replace(/\s+/g, " ").trim();
/* Fachliche Prüfung (Auftrag 2.69 §6): nicht nur zählen, was neu ist, sondern prüfen gegen vorhandene Unternehmensangaben,
   bestätigte Ziele, Belege, Aktualität, Umsetzbarkeit und Erfolgskennzahl. Feste Regeln, kein KI-Aufruf. „hart“ = Widerspruch
   oder veralteter Schritt – dann ist das Ergebnis nicht eigenständig nutzbar. Nicht prüfbare Punkte heißen „unbekannt“,
   nie „erfüllt“. */
const AP_ANNAHME = /\b(voraussichtlich|geschätzt|vermutlich|wahrscheinlich|ungefähr|rund|ca\.|etwa|dürfte|sollte(n)? reichen)\b/i;
const AP_ANNAHME_MARKE = /\b(annahme|nicht geprüft|ungeprüft|schätzung)\b/i;
const AP_BELEG = /\b(quelle|laut|recherche|kennzahl|verwaltung|kunden-app|markenprofil|gedächtnis|eurostat|wikidata|ezb|openstreetmap|erfasst|stand)\b/i;
const AP_MESSBAR = /\b(anmeldung(en)?|teilnehm\w*|follower|reichweite|umsatz|kosten|registrierung(en)?|aufrufe|quote|erfolgskontrolle|prüfkriterium|ziel:)\b|\d+\s*%/i;
const AP_ERLEDIGT = /\b(überfällig|vorbei|nachholen|erledigt|war am|stattgefunden|rückblick|bisher|seit)\b/i;
const AP_MEETUP_AM = /\b(?:meetup|meet-up|treffen|stammtisch)\b[^.\n\d]{0,18}?(\d{1,2}\.\d{1,2}\.(?:\d{2,4})?)/gi;
function apFachpruefung(p, E, T = S, t = today()) {
  const text = String((E && E.text) || "");
  const Z = text.split("\n").filter((l) => l.trim().length > 8);
  const P = [];
  const punkt = (k, stand, d) => P.push({ k, stand, d });
  // 1. vorhandene Unternehmensangaben: Meetup-Datum im Ergebnis gegen die Meetup-Karte; 2. Widerspruchsfreiheit im Text
  const karte = T.meetup && T.meetup.date && T.meetup.date >= t ? T.meetup.date : null;
  const genannt = [];
  for (const m of text.matchAll(AP_MEETUP_AM)) for (const d of mtDaten(m[1], t)) if (d >= t && !genannt.includes(d)) genannt.push(d);
  if (karte && genannt.some((d) => d !== karte)) punkt("unternehmen", "widerspruch", "Meetup " + genannt.filter((d) => d !== karte).map(fmt).join(", ") + " ≠ Meetup-Karte " + fmt(karte));
  else if (!karte && genannt.length > 1) punkt("unternehmen", "widerspruch", "mehrere künftige Meetup-Daten im Ergebnis: " + genannt.map(fmt).join(", "));
  else punkt("unternehmen", genannt.length || karte ? "ok" : "unbekannt", genannt.length ? "Meetup-Datum stimmt mit der Meetup-Karte überein" : "keine prüfbare Unternehmensangabe im Ergebnis");
  // 3. Aktualität: Schritte mit Termin in der Vergangenheit, die nicht als überfällig/erledigt gekennzeichnet sind
  // (Zeilen mit Platzhalter zählen schon als Lücke; ein Termin, der an anderer Stelle als überfällig benannt ist, ist gekennzeichnet)
  const benannt = new Set(Z.filter((l) => AP_ERLEDIGT.test(l)).flatMap((l) => mtDaten(l, t)));
  const alt = Z.filter((l) => /\b(bis|am|termin|frist|spätestens)\b/i.test(l) && !AP_ERLEDIGT.test(l) && !AP_PLATZ.test(l) && mtDaten(l, t).some((d) => d < t && !benannt.has(d)) && !mtDaten(l, t).some((d) => d >= t));
  punkt("aktualitaet", alt.length ? "veraltet" : "ok", alt.length ? "vergangener Termin: „" + str(alt[0].trim(), 40) + "“" + (alt.length > 1 ? " (+" + (alt.length - 1) + ")" : "") : "keine veralteten Termine");
  // 4. bestätigte Ziele (Markenprofil): Bezug über gemeinsame Wortstämme
  const ziele = ((T.brand && T.brand.goals) || []).filter(Boolean);
  const stamm = (w) => w.toLowerCase().slice(0, 6);
  const W = new Set((text + " " + (p.titel || "")).split(/[^a-zäöüß]+/i).filter((w) => w.length >= 5).map(stamm));
  const zielTreffer = ziele.filter((g) => String(g).split(/[^a-zäöüß]+/i).filter((w) => w.length >= 5).some((w) => W.has(stamm(w))));
  punkt("ziel", !ziele.length ? "unbekannt" : zielTreffer.length ? "ok" : "fehlt", !ziele.length ? "keine bestätigten Ziele im Markenprofil" : zielTreffer.length ? "Bezug zu „" + str(zielTreffer[0], 50) + "“" : "kein erkennbarer Bezug zu einem bestätigten Ziel");
  // 5. Belege
  const belegt = Z.filter((l) => AP_BELEG.test(l)).length;
  punkt("belege", belegt ? "ok" : "fehlt", belegt ? pl(belegt, "Angabe", "Angaben") + " mit Herkunft" : "keine Angabe mit Herkunft (Kennzahl, Verwaltung, Recherche, Gedächtnis)");
  // 6. Annahmen ausdrücklich gekennzeichnet
  const offen = Z.filter((l) => AP_ANNAHME.test(l) && !AP_ANNAHME_MARKE.test(l));
  punkt("annahmen", offen.length ? "unmarkiert" : "ok", offen.length ? pl(offen.length, "Annahme", "Annahmen") + " ohne Kennzeichnung („" + str(offen[0].trim(), 60) + "“)" : "keine ungekennzeichneten Annahmen");
  // 7. Umsetzbarkeit: mindestens ein künftiger Termin oder ein heutiger nächster Schritt
  const umsetzbar = Z.some((l) => mtDaten(l, t).some((d) => d >= t) || /\b(heute|nächster schritt|als nächstes)\b/i.test(l));
  punkt("umsetzbar", umsetzbar ? "ok" : "fehlt", umsetzbar ? "konkreter nächster Schritt mit Termin" : "kein künftiger Termin und kein nächster Schritt");
  // 8. Erfolgskennzahl
  const messbar = !!(p.pruef && p.pruef.text) || AP_MESSBAR.test(text);
  punkt("kennzahl", messbar ? "ok" : "fehlt", messbar ? "Erfolg messbar" : "keine Erfolgskennzahl");
  const hart = P.filter((x) => x.stand === "widerspruch" || x.stand === "veraltet");
  const schwach = P.filter((x) => x.stand === "fehlt" || x.stand === "unmarkiert");
  return { punkte: P, hart: hart.length, schwach: schwach.length, gruende: [...hart, ...schwach].map((x) => x.d) };
}
function apQualitaet(p, E, T = S, t = today()) {
  const alt = [p.titel, p.empfehlung && p.empfehlung.t, ...(p.optionen || []).map((o) => o.t), p.pruef && p.pruef.text, p.pruef && p.pruef.vorab && p.pruef.vorab.text].filter(Boolean).map(apNorm).filter((a) => a.length > 5);
  const Z = String((E && E.text) || "").split("\n").map(apNorm).filter((l) => l.length > 8);
  const neu = Z.filter((l) => !alt.some((a) => l.includes(a) || a.includes(l)));
  const platz = neu.filter((l) => AP_PLATZ.test(l));
  const konkret = neu.filter((l) => /\d/.test(l) && !AP_PLATZ.test(l));
  const fehlt = ((E && E.fehlt) || []).slice(0, 5).map((f) => str(f, 60));
  let stufe = konkret.length >= 4 && neu.length >= 6 && platz.length < konkret.length ? "ergebnis" : neu.length - platz.length >= 2 ? "geruest" : "wiederholung";
  // ab 2.69: Widerspruch zu Unternehmensangaben oder veraltete Schritte → kein eigenständig nutzbares Ergebnis
  const fach = apFachpruefung(p, E, T, t);
  if (stufe === "ergebnis" && fach.hart) {
    stufe = "geruest";
    for (const x of fach.punkte.filter((y) => y.stand === "widerspruch" || y.stand === "veraltet")) if (fehlt.length < 5) fehlt.push(str(x.d, 60));
  }
  return { stufe, neu: neu.length, konkret: konkret.length, platz: platz.length, fehlt, fach };
}
const AP_Q_NAME = { ergebnis: "eigenständiges Arbeitsergebnis", geruest: "nur Gerüst – Wesentliches fehlt", wiederholung: "nur die vorhandene Empfehlung" };
/* Stufen eines Pakets (Auftrag 2.68 §5): erkannt → übernommen → vorbereitet → Ergebnis erstellt → überprüft → abgeschlossen →
   Wirkung nachgewiesen. Gespeicherte Maßnahme allein = „vorbereitet“, nie „abgeschlossen“. */
const AP_STUFE = ["erkannt", "uebernommen", "vorbereitet", "ergebnis", "geprueft", "abgeschlossen", "wirkung"];
const AP_STUFE_NAME = { erkannt: "Aufgabe erkannt", uebernommen: "übernommen", vorbereitet: "vorbereitet", ergebnis: "Arbeitsergebnis erstellt", geprueft: "Ergebnis überprüft", abgeschlossen: "vollständig abgeschlossen", wirkung: "Wirkung nachgewiesen" };
function paketStufe(x) {
  if (!x || !x.paket) return x && x.measure ? "vorbereitet" : "erkannt";
  if (x.measure && x.measure.outcome === "wirksam" && x.paket.q === "ergebnis") return "wirkung";
  if (x.paket.stufe === "abgeschlossen") return "abgeschlossen";
  return x.paket.q === "ergebnis" ? "geprueft" : "vorbereitet";
}
function paketStufen(T = S) {
  const Z = Object.fromEntries(AP_STUFE.map((k) => [k, 0]));
  let offen = 0;
  try {
    offen = arbeitspakete(T).filter((p) => p.status === "offen").length;
  } catch (e) {
    /* Zählung bleibt möglich */
  }
  const M = liveTasks(T).filter((y) => y.src === "massnahme" && y.paket);
  Z.erkannt = offen + M.length;
  for (const x of M) {
    const i = AP_STUFE.indexOf(paketStufe(x));
    for (let j = 1; j <= i; j++) Z[AP_STUFE[j]]++;
  }
  return Z;
}

/* Übernahme eines Pakets: Maßnahme mit Erfolgskontrolle (Arbeitsergebnis daran gespeichert), Entscheidungsvorlage.
   Gemeinsam für den Tipp des Gründers und die Kategorie-Freigabe „kat.pakete“ (ab 2.67). Ohne Rückgängig-Punkt: nichts. */
async function apUebernehmenKern(p, durch, T = S) {
  if (!(await makeUndoPoint("Vor Arbeitspaket"))) return { ok: false, error: "Rückgängig-Punkt nicht möglich – nichts verändert" };
  const teile = [];
  let x = null,
    d = null;
  if (p.fid) {
    x = startMeasure(p.fid, p.mIdx || 0, T);
    if (x) {
      x.measure.checkAt = x.measure.checkAt > p.pruef.bis ? p.pruef.bis : x.measure.checkAt;
      // ab 2.67: das fertige Arbeitsergebnis bleibt an der Maßnahme (nicht nur in der Ansicht).
      // ab 2.68: zusammen mit den passenden fertigen Arbeitsergebnissen (js/ergebnisse.js) und der Qualitätsprüfung
      const E = apErgebnisVoll(p, T);
      if (E) {
        const q = apQualitaet(p, E, T);
        x.paket = { id: p.id, art: E.art, titel: E.titel, text: E.text, am: today(), durch, q: q.stufe, neu: q.neu, konkret: q.konkret, fehlt: q.fehlt, fach: q.fach.punkte.filter((y) => y.stand !== "ok").map((y) => y.k + ": " + y.d).slice(0, 6), stufe: q.stufe === "ergebnis" && !q.fehlt.length ? "abgeschlossen" : "vorbereitet" };
        touch(x);
      }
      teile.push("Maßnahme");
      if (x.measure.postId) teile.push("Instagram-Entwurf");
      if (x.paket) teile.push(x.paket.titel);
    }
  }
  if (p.vorlage && typeof spDecAusVorlage === "function" && !(typeof spDecOffen === "function" && spDecOffen(p.vorlage.titel, T))) {
    d = spDecAusVorlage(p.vorlage);
    (T.dec = Array.isArray(T.dec) ? T.dec : []).push(d);
    teile.push("Entscheidungsvorlage");
  }
  if (!teile.length) return { ok: false, error: "Nichts zu übernehmen." };
  if (typeof FIND_MEMO !== "undefined") FIND_MEMO = null;
  await save();
  return { ok: true, teile, x, d, detail: p.titel.slice(0, 60) + ": " + teile.join(", ") };
}
/* Bündelfreigabe: EIN Tipp des Gründers übernimmt das ganze Paket (Rückgängig-Punkt; Ergebnis im Aktionsprotokoll) */
async function paketUebernehmen(id) {
  const p = arbeitspakete().find((x) => x.id === id);
  if (!p) return { ok: false, error: "Paket nicht mehr aktuell – der Befund hat sich erledigt." };
  if (p.status !== "offen") return { ok: false, error: p.status === "uebernommen" ? "Bereits übernommen." : "Dafür gibt es schon eine Aufgabe: „" + p.vorhanden.title + "“." };
  return act("paket.uebernehmen", "gruender", () => apUebernehmenKern(p, "gruender", S));
}

/* ab 2.67: Kategorie „Arbeitspakete ohne Außenwirkung übernehmen“ (kat.pakete).
   Erlaubt nur, was sicher, intern und umkehrbar ist. Alles andere wartet – mit einer konkret vorbereiteten Entscheidung. */
const AP_AUTO_FIN = /finanz|zahlung|bezahl|rechnung|ausgabe|kosten|preis|beitrag|gebühr|honorar|budget|liquidit|umsatz|einnahme|erstatt|vertrag|buchung|geld|€/i;
function apAutoPruefung(p) {
  const warte = (grund) => ({ ok: false, grund, entscheidung: "Paket „" + str(p.titel, 70) + "“: " + grund + " Optionen: A) selbst übernehmen unter „Arbeit“ (ein Tipp), B) zurückstellen. Empfehlung der AI: " + str(p.empfehlung ? p.empfehlung.t : "offen", 80) + "." });
  if (p.status !== "offen") return { ok: false, still: true, grund: "bereits übernommen oder Aufgabe vorhanden" };
  if (p.aussen) return warte("Außenwirkung (Beitrag, E-Mail oder Veröffentlichung) – das gibst nur du frei.");
  if (AP_AUTO_FIN.test([p.titel, p.empfehlung && p.empfehlung.t, p.metric, ...(p.optionen || []).map((o) => o.t)].filter(Boolean).join(" "))) return warte("Finanzbezug – Ausgaben und Buchungen sind von der Freigabe ausgeschlossen.");
  if (p.recherche && p.recherche.noetig) return warte("Es fehlt noch eine Recherche – ohne sie wäre das Ergebnis unsicher.");
  if (p.empfehlung && /auch diese Maßnahme war schon einmal nicht wirksam/.test(p.empfehlung.warum || "")) return warte("Die empfohlene Maßnahme war schon einmal nicht wirksam – was diesmal anders sein soll, entscheidest du.");
  if (!p.fid && !p.vorlage) return { ok: false, still: true, grund: "nichts Übernehmbares" };
  return { ok: true };
}
const apSchritt = (detail) => typeof logAction === "function" && logAction("paket.schritt", "auto", true, detail);
async function paketeAuto(T = S, opt = {}) {
  const R = { fertig: [], wartet: [], blockiert: [] };
  if (typeof activeGrant !== "function" || !activeGrant("kat.pakete", T)) return R;
  for (const p of arbeitspakete(T)) {
    if (opt.abbruch && opt.abbruch()) {
      R.blockiert.push({ t: p.titel, d: "Not-Aus während des Laufs – nicht bearbeitet" });
      break;
    }
    const c = apAutoPruefung(p);
    if (!c.ok) {
      if (!c.still) R.wartet.push({ t: p.titel, d: c.entscheidung }), apSchritt("wartet: " + str(p.titel, 60) + " – " + c.grund);
      continue;
    }
    if (!activeGrant("kat.pakete", T)) {
      R.blockiert.push({ t: p.titel, d: "Kategorie-Freigabe während des Laufs widerrufen – nicht bearbeitet" });
      break;
    }
    // ab 2.68: nur Pakete, aus denen ein eigenständiges Arbeitsergebnis entsteht. Gerüst oder bloße Wiederholung der
    // Empfehlung: kein Verbrauch der Wochengrenze, sondern Warten mit den konkret fehlenden Angaben.
    const E = apErgebnisVoll(p, T);
    const q = E ? apQualitaet(p, E, T) : { stufe: p.fid ? "wiederholung" : "geruest", fehlt: [] };
    if (q.stufe !== "ergebnis" && p.fid) {
      const was = q.fehlt.length ? "es fehlen: " + q.fehlt.join(", ") : q.stufe === "wiederholung" ? "aus den vorhandenen Daten entstünde nur die bekannte Empfehlung" : "die entscheidenden Angaben fehlen";
      R.wartet.push({ t: p.titel, d: "Paket „" + str(p.titel, 70) + "“: kein eigenständiges Arbeitsergebnis möglich (" + was + "). Optionen: A) Angaben ergänzen – danach bearbeitet die AI das Paket vollständig, B) selbst übernehmen unter „Arbeit“, C) zurückstellen. Empfehlung der AI: A." });
      apSchritt("wartet: " + str(p.titel, 60) + " – " + AP_Q_NAME[q.stufe] + (q.fehlt.length ? " (fehlt: " + q.fehlt.join(", ") + ")" : ""));
      continue;
    }
    if (!p.fid && p.vorlage && !(p.vorlage.optionen || []).length) {
      R.wartet.push({ t: p.titel, d: "Entscheidung „" + str(p.titel, 70) + "“: Es gibt noch keine Optionen – die AI erfindet keine. Optionen: A) zwei bis drei Möglichkeiten nennen, dann bereitet die AI den Vergleich vor, B) selbst übernehmen, C) zurückstellen. Empfehlung der AI: A." });
      apSchritt("wartet: " + str(p.titel, 60) + " – Entscheidung ohne Optionen (nur Gerüst)");
      continue;
    }
    // Grenze vorab prüfen: kein abgelehnter Versuch je Lauf im Protokoll, nichts wird überschritten
    const frei = grantAllows("kat.pakete");
    if (!frei.ok) {
      R.wartet.push({ t: p.titel, d: "Wochengrenze der Kategorie-Freigabe erreicht (" + frei.why + ") – Paket wartet auf die nächste Woche oder deinen Tipp unter „Arbeit“." });
      continue;
    }
    const r = await act("kat.pakete", "auto", async () => {
      apSchritt("übernommen: " + str(p.titel, 80));
      const k = await apUebernehmenKern(p, "auto", T);
      if (k.ok) apSchritt("bearbeitet: " + str(p.titel, 50) + " – " + k.teile.join(", "));
      return k;
    });
    if (r && r.refused) {
      // Grenze erreicht (höchstens 2 je Woche) oder abgelaufen: der Rest wartet, nichts wird überschritten
      R.wartet.push({ t: p.titel, d: "Wochengrenze der Kategorie-Freigabe erreicht (" + r.error + ") – Paket wartet auf die nächste Woche oder deinen Tipp." });
      continue;
    }
    if (!r || !r.ok) {
      R.blockiert.push({ t: p.titel, d: (r && r.error) || "nicht übernommen" });
      continue;
    }
    // Ergebnis am Datenstand prüfen, nicht an der Behauptung
    const ok = [];
    if (r.x) ok.push(T.tasks.some((y) => y.id === r.x.id && !y.deleted && y.measure && y.measure.checkAt) ? "Maßnahme mit Erfolgskontrolle am " + fmt(r.x.measure.checkAt) : "Maßnahme fehlt");
    if (r.x && r.x.paket) ok.push("Arbeitsergebnis „" + r.x.paket.titel + "“ gespeichert (" + AP_Q_NAME[r.x.paket.q] + ", " + r.x.paket.konkret + " konkrete Angaben" + (r.x.paket.fehlt.length ? "; offen: " + r.x.paket.fehlt.join(", ") : "") + ")" + ((r.x.paket.fach || []).length ? " – Fachprüfung: " + r.x.paket.fach.slice(0, 3).join("; ") : ""));
    if (r.x && r.x.paket && r.x.paket.q !== "ergebnis") ok.push("Ergebnisqualität fehlt");
    if (r.d) ok.push((T.dec || []).some((y) => y.id === r.d.id) ? "Entscheidungsvorlage angelegt" : "Vorlage fehlt");
    const gut = !ok.some((z) => /fehlt$/.test(z));
    apSchritt((gut ? "fertig: " : "unvollständig: ") + str(p.titel, 50) + " – " + ok.join("; "));
    R.fertig.push({ t: p.titel, d: ok.join("; ") + (r.d ? " – die Entscheidung triffst du." : "") + " Rückgängig über „Mehr › Daten › Rückgängig“.", gut, pruefAm: r.x ? r.x.measure.checkAt : null, stufe: r.x ? paketStufe(r.x) : "vorbereitet" });
  }
  return R;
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
  // ab 2.51: Belege je Maßnahme (Kennzahl, Ausgangswert, Veränderung, Bewertung) statt nur Anzahlen
  const belege = mitDelta.slice(0, 6).map(({ x, d }) => {
    const mm = T.metrics.find((y) => y.key === x.measure.metric);
    return { t: x.title, kennzahl: mm ? mm.name : x.measure.metric, vorher: x.measure.baseline ? x.measure.baseline.value : null, delta: d, outcome: x.measure.outcome || null };
  });
  return { pakete30, n: M.length, wirksam: z("wirksam"), unklar: z("unklar"), nicht: z("nicht-wirksam"), offen: M.filter((x) => !x.measure.outcome).length, faellig: M.filter((x) => !x.measure.outcome && x.measure.checkAt <= t).length, mitDelta, belege };
}

/* ab 2.52: Entlastung messbar und ohne Doppelzählung – getrennt nach erkannt, vorgeschlagen, vorbereitet, erledigt,
   technische Routine, Tests, Eingriffe des Gründers und nachgewiesene Wirkung. Zeit nur aus „erledigt“ (je Vorgang
   einmal, Mehrfachausführung am selben Tag zählt einfach). Die 7-Tage-Messung des Agenten bleibt unverändert. */
const ENTL_MIN = { geschaeft: 4, intern: 3, agent: 5 };
function entlastungGeschaeft(T = S, tage = 7, now = Date.now(), au = null) {
  const seit = now - tage * 864e5,
    t = today();
  const A = (T === S && typeof ACTIONS !== "undefined" && Array.isArray(ACTIONS) ? ACTIONS : []).filter((a) => a.at >= seit);
  const tag = (ms) => new Date(ms).toLocaleDateString("sv-SE");
  const einmal = new Set();
  const Z = { erkannt: 0, vorgeschlagen: 0, vorbereitet: 0, erledigt: 0, technisch: 0, tests: 0, eingriffe: 0, wirkung: 0 };
  let min = 0;
  for (const a of A) {
    if (!a.ok) continue;
    const routine = /^(snapshot|sync|kpi|task\.fetch|repair\.technik|agent\.zf_senden|agent\.auftrag_app|lauf\.run)/.test(a.name);
    if (routine) {
      Z.technisch++;
      continue;
    }
    if (a.by === "gruender") {
      Z.eingriffe++;
      continue;
    }
    if (a.by !== "auto") continue;
    const k = a.name + "|" + (a.detail || "") + "|" + tag(a.at);
    if (einmal.has(k)) continue;
    einmal.add(k);
    if (a.name === "chat.drafts" || a.name === "studio.check") Z.vorbereitet++;
    else {
      Z.erledigt++;
      min += a.name === "kat.fristen" || a.name === "fin.entwurf" || a.name === "repair.auto" ? ENTL_MIN.intern : ENTL_MIN.geschaeft;
    }
  }
  // Agent (Gerät aus): selbst erledigt zählt als erledigt, Routine als technisch, Tests getrennt – keine Doppelung mit der App
  const a7 = au && au.tage7;
  if (a7) {
    Z.erledigt += a7.selbstErledigt || 0;
    min += (a7.selbstErledigt || 0) * ENTL_MIN.agent;
    Z.technisch += a7.routineErledigt || 0;
    Z.tests += Object.values(a7.test || {}).reduce((x, y) => x + (Number(y) || 0), 0);
  }
  // Aktueller Stand (keine Protokollsumme): erkannte Probleme je Kennzahl einmal, offene Vorschläge, fertige Ergebnisse
  const F = (typeof findings === "function" ? findings() : []).filter((f) => f.sev >= 2);
  Z.erkannt = new Set(F.map((f) => (/^m-(tr|7|go)-/.test(f.id) ? "m:" + f.id.replace(/^m-(tr|7|go)-/, "") : f.dupOf || f.id))).size;
  const P = arbeitspakete(T, t);
  Z.vorgeschlagen = P.filter((p) => p.status === "offen").length;
  Z.vorbereitet += P.filter((p) => p.ergebnis).length;
  // ab 2.53: Wochen-Vorbericht des Agenten (höchstens einer je Woche, nur wenn in diesen Tagen erstellt) = vorbereitet, nie erledigt
  if (typeof VB !== "undefined" && VB.v && VB.v.erstellt && now - VB.v.erstellt <= tage * 864e5) Z.vorbereitet++;
  Z.wirkung = liveTasks(T).filter((x) => x.measure && x.measure.outcome === "wirksam" && x.measure.checkAt && x.measure.checkAt >= tag(seit)).length;
  // ab 2.54: Zeit ist nur geschätzt (Anzahl × typische Minuten); eine gemessene Zeit gibt es nicht – nie als gemessen ausgeben
  return { Z, min, tage, minArt: "geschaetzt", gemessenMin: null };
}
const ENTL_G_NAME = { erkannt: "Probleme erkannt (aktuell, je Kennzahl einmal)", vorgeschlagen: "Pakete vorgeschlagen (offen)", vorbereitet: "Ergebnisse vorbereitet (Analysen, Vorlagen, Entwürfe)", erledigt: "Selbst erledigt (ohne Routine, je Vorgang einmal)", technisch: "Technische Routine", tests: "Tests (kein Geschäftsnutzen)", eingriffe: "Deine Eingriffe (Bestätigungen, Änderungen)", wirkung: "Nachgewiesene Wirkung (deine Bewertung „wirksam“)" };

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
  const probleme = [];
  const probKz = new Set();
  for (const f of F.filter((f) => f.sev >= 2)) {
    const mk = /^m-(tr|7|go)-/.test(f.id) ? f.id.replace(/^m-(tr|7|go)-/, "") : null;
    if (mk && probKz.has(mk)) continue; // ab 2.52: dieselbe Kennzahl nur einmal
    if (mk) probKz.add(mk);
    if (probleme.length < 4) probleme.push(f.title);
  }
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
    ...K.filter((k) => k.bad && !(k.key && probKz.has(k.key))).slice(0, 2).map((k) => k.text), // ab 2.52: Kennzahl schon unter „Probleme“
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
  // ab 2.52: jede fehlende Information nur einmal; dazu, was die Ursachenanalyse für die wichtigsten Kennzahlen vermisst
  const KL = typeof kennzahlenLage === "function" ? kennzahlenLage(T, end) : null;
  const anFehlt = KL && typeof ursachenAnalyse === "function" ? KL.bewertungen.filter((b) => b.st === "kritisch" || b.st === "warn").slice(0, 2).flatMap((b) => (ursachenAnalyse(b.key, T, end) || { fehlt: [] }).fehlt.slice(0, 2)) : [];
  const fehlend = [...new Set([...(ph && ph.unbekannt ? ph.unbekannt.slice(0, 4) : []), ...AP.filter((p) => p.recherche.noetig).slice(0, 2).map((p) => p.recherche.text), ...anFehlt])];
  if (KL && KL.text && KL.st !== "ok") lage.splice(1, 0, "Kennzahlen: " + KL.text);
  if (W.mitDelta.length === 0 && W.n) fehlend.push("Kennzahlenwerte nach Start der Maßnahmen (ohne sie keine Wirkungsprüfung)");
  // ab 2.51: Einordnung (Erkenntnisse statt Zähler) – regelbasiert, Prognosen als Einschätzung gekennzeichnet
  const einordnung = wbEinordnung(T, end, { F, offen, done, W, AP });
  lage.push(...einordnung.map((x) => "Einordnung: " + x));
  return { lage, probleme, fortschritte, risiken, entscheidungen, selbst, naechste, fehlend, pakete: AP.length, marketing: mk, wirkung: W, einordnung };
}
const AP_BEREICH = { meetup: "Meetups", studio: "Instagram", kpi: "Kennzahlen", fin: "Finanzen", g: "Gedächtnis", kx: "Strategie", tech: "Technik", web: "Webseite" };
function wbEinordnung(T, end, { F, offen, done, W, AP }) {
  const E = [];
  // Schwerpunkt: Bereich mit den meisten (gewichteten) Hinweisen – nur wenn er deutlich vorne liegt
  const G = {};
  for (const f of F) G[f.g] = (G[f.g] || 0) + f.sev;
  const R = Object.entries(G).sort((a, b) => b[1] - a[1]);
  const summe = R.reduce((n, [, v]) => n + v, 0);
  if (R.length && R[0][1] >= 3 && R[0][1] / summe >= 0.5) E.push("Schwerpunkt der Probleme liegt bei " + (AP_BEREICH[R[0][0]] || R[0][0]) + " (" + Math.round((R[0][1] / summe) * 100) + " % der Gewichtung) – dort zuerst ansetzen");
  // Tempo: fällige Aufgaben der nächsten 7 Tage gegenüber den in den letzten 7 Tagen erledigten
  const bald = offen.filter((x) => x.due && x.due >= end && x.due <= addDays(end, 6)).length;
  const ueber = offen.filter((x) => x.due && x.due < end).length;
  if (bald + ueber > done.length && bald + ueber >= 3) E.push("In den nächsten 7 Tagen werden " + (bald + ueber) + " Aufgaben fällig (inkl. überfälliger), erledigt wurden zuletzt " + done.length + " – bei gleichem Tempo bleiben etwa " + (bald + ueber - done.length) + " liegen (Einschätzung). Fristen oder Umfang anpassen");
  // Lernen: unwirksame Maßnahmen
  const U = apUnwirksam(T);
  if (U.length) E.push(pl(U.length, "Maßnahme wurde", "Maßnahmen wurden") + " als nicht wirksam bewertet – die Pakete schlagen sie nicht erneut vor");
  if (W.faellig) E.push("Ohne Auswertung der " + pl(W.faellig, "fälligen Maßnahme", "fälligen Maßnahmen") + " lernt die App nicht, was wirkt");
  // Reife der vorbereiteten Arbeit
  const k = AP.filter((p) => p.vollstaendig && p.vollstaendig.komplett).length;
  if (AP.length) E.push(k + " von " + pl(AP.length, "vorbereitetem Paket", "vorbereiteten Paketen") + " vollständig" + (AP.length - k ? "; bei den übrigen fehlt v. a. " + [...new Set(AP.flatMap((p) => (p.vollstaendig ? p.vollstaendig.fehlt : [])))].slice(0, 2).join(" und ") : ""));
  return E.slice(0, 4);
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
${p.stand ? z("stand", esc(pbStandText(p.stand))) : ""}${p.weiter ? z("weiter", esc("Seit " + p.weiter.wochen + " Wochen offen – bisherige Empfehlung „" + p.weiter.vorher + "“ wird nicht wiederholt.")) : ""}${p.agent && p.agent.length ? z("agent", esc(p.agent.map((a) => a.titel).join(" · ") + " – derselbe Vorgang, nicht doppelt")) : ""}${p.lernen && typeof lernBegruendungText === "function" ? z("lernen", li(p.lernen.map((r) => (typeof lernZeile === "function" ? lernZeile(r) : r.t))) + '<div class="mut">Regelbasiertes Lernen und gespeichertes Erfahrungswissen – kein Modelltraining.</div>') : ""}${p.prioGrund ? z("prio", esc(p.prioGrund)) : ""}${p.zusammengefasst && p.zusammengefasst.length ? z("zusammen", esc(p.zusammengefasst.join(" · "))) : ""}${z("ursache", esc(p.ursache))}${p.belege.length ? z("belege", li(p.belege)) : ""}${p.wissen.length ? z("wissen", esc(p.wissen.join(" · "))) : ""}${z("recherche", esc(p.recherche.text) + (p.recherche.noetig && p.recherche.auftrag ? `<textarea readonly class="ap-auftrag" rows="4">${esc(p.recherche.auftrag)}</textarea>` : ""))}${p.optionen.length ? z("optionen", li(p.optionen.map((o) => o.t + " (Priorität " + o.prio + ", Aufwand " + o.aufwand + ", Risiko: " + o.risiko + ")"))) : ""}${z("empfehlung", esc(p.empfehlung.t + " – " + p.empfehlung.warum))}${z("entwuerfe", li(p.entwuerfe))}${z("schritte", li(p.schritte))}${p.pruef.vorab ? z("vorab", esc(p.pruef.vorab.text)) : ""}${z("pruef", esc(p.pruef.text))}${p.ergebnis ? z("ergebnis", `<textarea readonly class="ap-ergebnis" rows="8" data-id="${esc(p.id)}">${esc(p.ergebnis.text)}</textarea><div class="row"><button class="s" data-a="apKopie" data-id="${esc(p.id)}">${esc(p.ergebnis.titel)} kopieren</button></div>`) : ""}${typeof erPaketHtml === "function" ? erPaketHtml(p) : ""}${p.vollstaendig ? z("vollstaendig", esc("bereit: " + (p.vollstaendig.bereit.join(", ") || "–") + (p.vollstaendig.fehlt.length ? " · fehlt: " + p.vollstaendig.fehlt.join(", ") : " · vollständig"))) : ""}${p.kreislauf ? z("kreislauf", esc(AP_STUFEN.map((k) => k + (p.kreislauf.st[k] ? " ✓" : " ·")).join(" → ") + (p.kreislauf.naechste ? " | nächste Stufe: " + p.kreislauf.naechste : ""))) : ""}${p.wer ? z("wer", li(p.wer.map((w) => w.s + " – " + AP_WER[w.art] + (w.warum ? " (" + w.warum + ")" : "")))) : ""}
${p.status === "offen" ? `<div class="row"><button class="s p" data-a="paketOk" data-id="${esc(p.id)}">Paket übernehmen</button></div><div class="mut">Legt nur interne Entwürfe an (Rückgängig möglich). Veröffentlichen, Senden und Bezahlen bleiben bei dir.</div>` : p.vorhanden ? `<div class="row"><button class="s" data-a="editTask" data-id="${esc(p.vorhanden.id)}">Aufgabe öffnen</button></div>` : ""}</details>`;
}
const AP_NAME = { lernen: "Warum dieser Ansatz (gelernt)", stand: "Bearbeitungsstand", weiter: "Weiterbearbeitung", agent: "Auch vom Hintergrund-Agenten erkannt", prio: "Warum diese Rangfolge", zusammen: "Zusammengefasst", vorab: "Vorabprüfung", ergebnis: "Fertiges Arbeitsergebnis", ursache: "Ursache", belege: "Vorhandene Informationen", wissen: "Bezug im Gedächtnis", recherche: "Erforderliche Recherche", optionen: "Lösungsoptionen", empfehlung: "Empfehlung", entwuerfe: "Fertige Entwürfe beim Übernehmen", schritte: "Umsetzungsschritte", pruef: "Prüfkriterium", vollstaendig: "Vollständigkeit", kreislauf: "Führungskreislauf", wer: "Wer handelt" };
function arbeitSheet() {
  let P = arbeitspakete();
  // ab 2.53: Wochen ohne Fortschritt je Problem fortschreiben (höchstens +1 je Woche); danach neu berechnen
  if (typeof pbMerken === "function" && pbMerken(P, S)) {
    save().catch(() => {});
    P = arbeitspakete();
  }
  // ab 2.55: Bearbeitungsstand der Verbesserungspotenziale fortschreiben (gleiche Ursache = derselbe Eintrag)
  try {
    if (typeof vpMerken === "function" && vpMerken(verbesserungspotenziale(S, today(), { P }), S)) save().catch(() => {});
  } catch (e) {
    /* Anzeige bleibt möglich */
  }
  const mk = marketingWoche();
  const W = wirkung();
  sheet(`<h1>Arbeitspakete</h1><p class="mut">Vorbereitet aus deinen Daten (keine KI). Ein Paket bündelt zusammengehörende Schritte; „Paket übernehmen“ ist eine einzige Bestätigung mit Rückgängig-Punkt.</p><div id="apListe">${P.length ? P.map(paketHtml).join("") : '<p class="mut">Zurzeit kein Paket nötig.</p>'}</div>${typeof erFensterHtml === "function" ? erFensterHtml(P) : ""}${
    mk ? `<h3>Marketing-Woche</h3><div class="card" id="apMarketing"><div class="mut">Nächste 7 Tage: ${mk.geplant} geplant (Ziel ${mk.ziel}), ${mk.frei} freigegeben, ${mk.entwurf} Entwürfe</div>${mk.schritte.length ? `<ul>${mk.schritte.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : '<div class="mut">Alles im Plan.</div>'}</div>` : ""
  }${typeof VB !== "undefined" && (VB.v || (typeof erGerueste === "function" && erGerueste()) || (typeof AUF !== "undefined" && AUF && AUF.daten)) ? `<h3>Wochen-Vorbericht des Agenten</h3><div class="card" id="apVorbericht">${vorberichtHtml(S, today(), { imFenster: true, P })}</div>` : ""}${typeof abschlussHtml === "function" ? abschlussHtml(S, P) : ""}${typeof verbesserungHtml === "function" ? verbesserungHtml(S, P) : ""}<h3>Wirkung (30 Tage)</h3><div class="card" id="apWirkung"><div class="mut">${W.n ? `${pl(W.n, "Maßnahme", "Maßnahmen")}: ${W.wirksam} wirksam, ${W.unklar} unklar, ${W.nicht} nicht wirksam, ${W.offen} offen${W.faellig ? " – " + W.faellig + " zur Auswertung fällig" : ""}. Zeitlicher Zusammenhang, kein Ursachenbeweis.` : "Noch keine Maßnahmen in den letzten 30 Tagen."}</div>${W.belege.length ? `<ul class="ap-belege">${W.belege.map((b) => `<li>${esc(b.t.slice(0, 70) + ": " + b.kennzahl + " " + (b.vorher != null ? num(b.vorher) + " → " + num(b.vorher + b.delta) : "") + " (" + (b.delta > 0 ? "+" : "") + num(b.delta) + ")" + (b.outcome ? " – deine Bewertung: " + b.outcome : " – noch nicht bewertet"))}</li>`).join("")}</ul>` : ""}<div class="mut">Übernommene Arbeitspakete (30 Tage, dieses Gerät): ${W.pakete30}</div></div>${(() => {
    const E = entlastungGeschaeft(S, 7, Date.now(), typeof AUF !== "undefined" && AUF.daten ? AUF.daten.autonomie : null);
    return `<h3>Entlastung (7 Tage)</h3><div class="card" id="apEntlastung">${Object.keys(ENTL_G_NAME).map((k) => `<div class="kv" data-entl-g="${k}"><span class="lbl">${ENTL_G_NAME[k]}</span><b class="zahl">${E.Z[k]}</b></div>`).join("")}<div class="mut">Zeitersparnis nur aus „selbst erledigt“: ${E.min ? "geschätzt ~" + E.min + " Min." : "noch keine"} (Schätzung je Vorgang). Gemessene Zeit: ${E.gemessenMin == null ? "keine Messung vorhanden – die Zahl oben ist nur geschätzt" : E.gemessenMin + " Min."}. Vorbereitet heißt nicht erledigt, eine Empfehlung ist keine erledigte Arbeit.</div><div class="mut">Die Zeilen sind getrennte Sichten und werden nicht addiert: ein vorgeschlagenes Paket mit fertigem Ergebnis erscheint als Vorschlag und als vorbereitetes Ergebnis.</div>${typeof MESS_ORT !== "undefined" ? `<div class="mut" id="apMessOrt">7-Tage-Messung des Agenten (zwei Sichten, nie zurückgesetzt)${typeof AUF !== "undefined" && AUF && AUF.daten && AUF.daten.messung && AUF.daten.messung.laeuft ? " – läuft, vom Agenten auch bei ausgeschalteten Geräten erfasst" + (AUF.daten.messung.beginn ? " seit " + esc(fmt(AUF.daten.messung.beginn)) : "") : ""}: ${esc(MESS_ORT)}.</div>` : ""}</div>`;
  })()}<div class="card" id="apKi"><div class="mut">KI-Einschätzung: Zusammenhänge, wiederkehrende Ursachen, Prioritäten, Optionenvergleich und Risiken. Nutzt nur die in den KI-Einstellungen freigegebenen Bereiche; das Ergebnis ist als KI-Schlussfolgerung gekennzeichnet.</div><div class="row"><button class="s" data-a="kiEinschaetzung">KI-Einschätzung im Chat</button></div></div><div class="row"><button data-a="close">Schließen</button></div>`);
}
