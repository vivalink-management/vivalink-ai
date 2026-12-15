/* ab 2.40.0: Strategische Handlungsschwerpunkte, eigenständige Lösungsentwicklung und Plan für die ersten Nutzer
   Warum: Im Praxistest von 2.39 lauteten die „fünf wichtigsten Maßnahmen“: Datenkonflikt, fehlender Meetup-Ort,
   Instagram-Freigaben, abweichendes Meetup-Datum, zu wenige Anmeldungen – fünf einzelne Befunde, drei davon zum selben
   Vorhaben (das Meetup). Ursache: Die Rangfolge sortierte Einzelpunkte nach Schwere; ein technischer Hinweis mit
   Schwere 3 stand vor der Gewinnung der ersten Kunden. Jetzt:
   1. Jeder Punkt (Befund, Aufgabe, abgeleitete Maßnahme) wird einem Handlungsschwerpunkt zugeordnet und in seiner Rolle
      eingeordnet (fehlende Angabe, Arbeitsschritt, Symptom, technisches Problem, Verwaltung, Maßnahme).
   2. Schwerpunkte werden nach nachvollziehbaren Kriterien bewertet: Unternehmensphase, Bedeutung für Nutzergewinnung und
      Kundennutzen, Dringlichkeit (Fristen, Termin), Abhängigkeiten, Umfang, Risiko (Datenverlust, Liquidität) und
      bisherige Erfahrungen. Keine feste Reihenfolge: Die Phase setzt nur den Ausgangswert, die Lage entscheidet.
   3. Je Schwerpunkt: was ich selbst erledige, was vorbereitet ist, was nur du entscheidest – nie großzügiger als die
      Richtlinie. „Vollständig selbstständig“ nur, wenn ALLE Teile ohne dich gehen.
   Lösungsentwicklung statt „es fehlt“: Für fehlende Angaben (z. B. Meetup-Ort) entsteht eine Entscheidungsvorlage mit
   Kriterien, Optionen aus bestätigtem Wissen, Risiken, Empfehlung und einem fertigen Rechercheauftrag für Claude oder
   ChatGPT. Die App hat keinen Internetzugang zur Recherche – sie erfindet daher keine Orte, Preise oder Öffnungszeiten. */

const SP_ZIEL = { start: "Termin der Markteinführung festgelegt und Weg von der Webseite in die App geprüft", meetup: "Meetup mit bestätigtem Ort, Datum und Anmeldungen – oder bewusst verschoben statt kurzfristig abgesagt", nutzer: "erste bestätigte echte Registrierungen in der neuen App (Zielwert legst du fest)", grundlagen: "bestätigte Ziele und Angaben, auf die sich jede Empfehlung stützt", technik: "keine offene technische Störung, Daten gesichert", finanzen: "vollständige, geprüfte Ausgaben und Einnahmen", aufgaben: "überfällige Aufgaben erledigt oder bewusst neu terminiert" };
const SP_ARTEN = { strategisch: "strategischer Schwerpunkt", operativ: "operative Maßnahme", technisch: "technisches Thema", verwaltung: "Verwaltung", info: "fehlende Grundlagen" };
const SP_RE = {
  start: /kunden-?app|veröffentlich\w* der (kunden-)?app|app ?store|startreife|veröffentlichungsreife|markteinführung|testflight|anmeldeweg|stand der kunden-app/i,
  meetup: /meetup|treffen|spieleabend|spielabend|location|veranstaltung|teilnehm|anmeldung(en)? zum|rückblick/i,
  finanzen: /finanz|beleg|rechnung|zahlung|kosten|ausgabe|einnahme|liquid|budget|stripe/i,
  technik: /synchron|zusammenführ|datenkonflikt|technisch|webseite|https|sicherheit der|agent|sicherungspunkt|speicher|datenfehler|diagnose/i,
  nutzer: /instagram|beitr|story|reel|marketing|reichweite|follower|registrier|einladung|nutzer|community|flyer|startkommunikation|marke|bekanntheit|werbung/i,
  grundlagen: /ziel|gedächtnis|eintrag|profil|playbook|entscheidung|region|phase/i,
};
const SP_G = { meetup: "meetup", system: "technik", fin: "finanzen", studio: "nutzer", metric: "nutzer", memory: "grundlagen", dec: "grundlagen" };
/* Ausgangswert je Phase (Gruppe) und Schwerpunkt – nur der Startpunkt der Bewertung */
const SP_PHASE_W = {
  vor: { start: 40, meetup: 22, nutzer: 16, grundlagen: 18, technik: 14, finanzen: 12, aufgaben: 8 },
  store: { start: 40, nutzer: 32, meetup: 26, grundlagen: 16, technik: 14, finanzen: 12, aufgaben: 8 },
  markt: { nutzer: 40, meetup: 34, start: 14, grundlagen: 14, technik: 14, finanzen: 14, aufgaben: 8 },
  community: { meetup: 38, nutzer: 32, finanzen: 22, grundlagen: 14, technik: 14, start: 10, aufgaben: 8 },
};
const SP_PHASE_GRUND = {
  start: { vor: "vor dem Start hängt alles Weitere an der Veröffentlichung", store: "ohne Markteinführung keine echten Nutzer", markt: "App läuft – Betrieb sichern", community: "App läuft – Betrieb sichern" },
  meetup: { vor: "Meetups sind das Kernerlebnis von Vivalink", store: "das erste Meetup ist das wichtigste Erlebnis für die ersten Nutzer", markt: "Meetups machen aus Registrierungen echte Teilnehmende", community: "Regelmäßigkeit und Wiederkommen tragen die Community" },
  nutzer: { vor: "Vertrauen und lokale Bekanntheit vor dem Start aufbauen", store: "die ersten echten Nutzer entscheiden über den Start", markt: "die ersten echten Nutzer entscheiden über den Erfolg", community: "Wachstum der lokalen Community" },
  grundlagen: { vor: "klare Ziele steuern die Priorisierung", store: "klare Ziele steuern die Priorisierung", markt: "klare Ziele steuern die Priorisierung", community: "klare Ziele steuern die Priorisierung" },
  technik: { vor: "stabile Technik schützt Daten und Arbeitszeit", store: "stabile Technik schützt Daten und Arbeitszeit", markt: "stabile Technik schützt Daten und Arbeitszeit", community: "stabile Technik schützt Daten und Arbeitszeit" },
  finanzen: { vor: "vollständige Ausgaben für ein realistisches Budget", store: "vollständige Ausgaben für ein realistisches Budget", markt: "Kosten im Blick bei begrenztem Budget", community: "Kostendeckung der Meetups und erste Einnahmen" },
  aufgaben: { vor: "laufende Arbeit", store: "laufende Arbeit", markt: "laufende Arbeit", community: "laufende Arbeit" },
};
const spGruppe = (ph) => (ph.id === "vor_start" || ph.id === "unbekannt" ? "vor" : ph.id === "store" ? "store" : ph.id === "start" || ph.id === "kunden" ? "markt" : "community");

function spThema(m, f) {
  const tx = m.titel + " " + (m.warum || "");
  if (SP_RE.start.test(m.titel)) return "start";
  if ((f && f.g === "meetup") || SP_RE.meetup.test(m.titel) || (m.aufgaben && m.aufgaben.length)) return "meetup";
  if ((f && f.g === "fin") || SP_RE.finanzen.test(m.titel)) return "finanzen";
  if ((f && f.g === "system") || SP_RE.technik.test(m.titel)) return "technik";
  if (f && /^(m-|g-)/.test(f.id)) return "grundlagen";
  if (f && SP_G[f.g]) return SP_G[f.g];
  if (SP_RE.nutzer.test(tx)) return "nutzer";
  if (SP_RE.grundlagen.test(m.titel)) return "grundlagen";
  return "aufgaben";
}
function spRolle(m, f) {
  if (m.wer === "fehlt" || KX_LUECKE.test(m.titel) || /angaben? fehl|fehlende angabe/i.test(m.titel)) return "fehlende Angabe";
  if (/^Aufgabe/.test(m.quelle || "")) return "Arbeitsschritt";
  if (f && f.g === "system") return "technisches Problem";
  if (f && f.g === "fin") return "Verwaltung";
  if (/zu wenig|niedrig|gesunken|nur \d+|wenige|warten auf|keine (neuen )?(anmeld|registr)/i.test(m.titel)) return "Symptom";
  if (m.art === "neu" && !f) return "Maßnahme";
  return "Befund";
}
function spTitel(k, ph, T) {
  const ort = ph.region ? ph.region.ort : "der Startregion";
  const u = T.meetup || {},
    t = today();
  const termin = u.date && u.date >= t ? " (" + fmt(u.date) + ")" : "";
  const vor = spGruppe(ph) === "vor" || spGruppe(ph) === "store";
  return {
    start: ph.id === "store" ? "Öffentliche Markteinführung in " + ort + " vorbereiten" : ph.id === "unbekannt" ? "Stand der Kunden-App klären und den Start vorbereiten" : vor ? "Veröffentlichung der Kunden-App vorbereiten" : "Kunden-App stabil betreiben",
    meetup: (ph.meetupsBelegt ? "Nächstes Meetup vorbereiten und durchführen" : "Erstes Meetup" + (vor ? "" : " mit App-Nutzern") + " erfolgreich vorbereiten und durchführen") + termin,
    nutzer: vor && ph.id !== "store" ? "Vertrauen und lokale Bekanntheit in " + ort + " aufbauen (Startkommunikation)" : !ph.reg ? "Erste echte Nutzer in " + ort + " gewinnen" : "Neue Nutzer in " + ort + " aktivieren und zum Meetup führen",
    technik: "Technische Stabilität sichern",
    finanzen: "Finanzen und Belege vollständig halten",
    grundlagen: "Ziele und Entscheidungsgrundlagen festlegen",
    aufgaben: "Weitere laufende Aufgaben",
  }[k];
}
const SP_ART = { start: "strategisch", meetup: "operativ", nutzer: "strategisch", technik: "technisch", finanzen: "verwaltung", grundlagen: "info", aufgaben: "operativ" };

/* Handlungsschwerpunkte: höchstens n, jeweils unterschiedliche Vorhaben */
function kxSchwerpunkte(T = S, n = 5) {
  const ph = kxPhase(T),
    gr = spGruppe(ph),
    t = today();
  const M = kxMassnahmen(T, 40);
  const F = T === S && typeof findings === "function" ? findings() : [];
  const fm = new Map(F.map((f) => [f.id, f]));
  const H = {};
  for (const m of M) {
    const f = m.fid ? fm.get(m.fid) : null;
    const k = spThema(m, f);
    const h = (H[k] = H[k] || { k, teile: [], gruende: [], score: 0 });
    h.teile.push({ m, f, rolle: spRolle(m, f) });
  }
  const L = Object.values(H);
  const hat = (k) => !!H[k];
  for (const h of L) {
    const G = [];
    let sc = SP_PHASE_W[gr][h.k] || 8;
    G.push("Phase „" + ph.name + "“: " + SP_PHASE_GRUND[h.k][gr]);
    // Dringlichkeit: Fristen, Termin, Schwere – technische Punkte nur bei echtem Risiko (Datenverlust)
    let dr = 0,
      drG = "";
    for (const { m, f } of h.teile) {
      const x = m.aufgabe ? (T.tasks || []).find((y) => y.id === m.aufgabe) : null;
      if (x && x.due && x.due < t && dr < 10) (dr = 10), (drG = "überfällige Aufgabe „" + str(x.title, 40) + "“");
      else if (x && x.due && x.due <= addDays(t, 7) && dr < 6) (dr = 6), (drG = "Frist bis " + fmt(x.due));
      if (f && f.sev >= 3) {
        const risiko = h.k !== "technik" || /^(sys-snap|sys-sync)$/.test(f.id) || /verlust|nicht gesichert|voll/i.test(f.title + " " + (f.why || []).join(" "));
        if (risiko && dr < 12) (dr = 12), (drG = "„" + str(f.title, 50) + "“ ist dringend" + (h.k === "technik" ? " (Risiko für Daten)" : ""));
        else if (!risiko && dr < 3) (dr = 3), (drG = "„" + str(f.title, 50) + "“: kein Datenverlust – Entscheidung ohne Zeitdruck");
      } else if (f && f.sev === 2 && dr < 6) (dr = 6), (drG = "„" + str(f.title, 50) + "“ bald fällig");
    }
    const u = T.meetup || {};
    if (h.k === "meetup" && u.date && u.date >= t) {
      const tage = Math.round((new Date(u.date) - new Date(t)) / 864e5);
      if (tage <= 14 && dr < 12) (dr = 12), (drG = "Meetup in " + pl(tage, "Tag", "Tagen"));
    }
    if (dr) (sc += dr), G.push("Dringlichkeit: " + drG);
    // Abhängigkeiten
    if (h.k === "start" && (gr === "vor" || gr === "store") && (hat("nutzer") || hat("meetup"))) (sc += 8), G.push("Voraussetzung für Nutzergewinnung und Meetups mit App-Nutzern");
    const blockiert = h.teile.filter((p) => p.f && p.f.wait).length;
    if (h.k === "meetup" && h.teile.some((p) => p.rolle === "fehlende Angabe")) (sc += 4), G.push("fehlende Angaben blockieren Einladungen und Ankündigungen");
    if (blockiert && h.k !== "meetup") G.push(pl(blockiert, "Punkt wartet", "Punkte warten") + " auf eine Voraussetzung");
    // Nutzen für Nutzergewinnung und Kundennutzen
    if ((h.k === "nutzer" || h.k === "meetup") && gr !== "vor") (sc += 6), G.push("direkter Beitrag zu echten Nutzern");
    // Wirtschaftlichkeit / Risiko
    if (h.k === "finanzen" && h.teile.some((p) => p.f && /^fin-(neg|reich)$/.test(p.f.id))) (sc += 12), G.push("Liquidität gefährdet");
    // Umfang: zusammenhängende Punkte wiegen zusammen mehr als ein einzelner
    if (h.teile.length > 1) (sc += Math.min(8, (h.teile.length - 1) * 2)), G.push(pl(h.teile.length, "zusammenhängender Punkt", "zusammenhängende Punkte"));
    // Erfahrung (Lernen aus Rückmeldungen und ausgewerteten Maßnahmen)
    const ld = h.teile.reduce((s, p) => s + (p.f && p.f.lern ? p.f.lern.delta : 0), 0);
    if (ld) (sc += Math.max(-8, Math.min(8, ld))), G.push("Erfahrung: " + (ld < 0 ? "ähnliche Hinweise wurden zurückgestellt oder abgelehnt" : "ähnliche Lösungen haben gewirkt"));
    const E = spErfahrung(h.k, T);
    if (E) (sc += E.delta), G.push(E.t);
    h.score = sc;
    h.gruende = G;
    h.titel = spTitel(h.k, ph, T);
    h.art = SP_ART[h.k];
    // Selbstständigkeit: nie großzügiger als die einzelnen Teile
    const w = (x) => h.teile.filter((p) => p.m.wer === x);
    h.selbst = w("selbst").length === h.teile.length;
    h.anteile = { selbst: w("selbst"), tipp: w("tipp"), auftrag: w("auftrag"), du: w("du"), fehlt: w("fehlt") };
    h.vorarbeit = spVorarbeit(h, ph, T);
  }
  // Bis zu n unterschiedliche Vorhaben; „Weitere Aufgaben“ nur, wenn sonst nichts belegt ist
  const R = L.filter((h) => h.k !== "aufgaben").sort((a, b) => b.score - a.score);
  if (R.length < n && H.aufgaben) R.push(H.aufgaben);
  return { phase: ph, liste: R.slice(0, n), alle: R };
}

/* Erfahrung aus ausgewerteten Maßnahmen desselben Themas (nur echte Auswertungen, nichts erfunden) */
function spErfahrung(k, T = S) {
  const ms = (T.tasks || []).filter((x) => !x.deleted && x.measure && x.measure.outcome && spThema({ titel: x.title, warum: "" }, null) === k);
  if (!ms.length) return null;
  const gut = ms.filter((x) => x.measure.outcome === "wirksam").length,
    nein = ms.filter((x) => x.measure.outcome === "nicht-wirksam").length;
  if (nein > gut) return { delta: -4, t: "Erfahrung: " + pl(nein, "ähnliche Maßnahme hat", "ähnliche Maßnahmen haben") + " nicht gewirkt – anderen Ansatz wählen" };
  if (gut) return { delta: 4, t: "Erfahrung: " + pl(gut, "ähnliche Maßnahme hat", "ähnliche Maßnahmen haben") + " gewirkt" };
  return null;
}

/* Was ich für den Schwerpunkt schon selbst entwickelt bzw. vorbereitet habe */
function spVorarbeit(h, ph, T) {
  const V = [];
  if (h.k === "meetup" && spOrtFehlt(T)) V.push("Entscheidungsvorlage „Meetup-Ort“ mit Kriterien, Optionen und Rechercheauftrag");
  if (h.k === "meetup" && h.teile.some((p) => p.rolle === "Symptom") && h.teile.some((p) => p.rolle === "fehlende Angabe")) V.push("Zusammenhang: Solange Ort oder Datum fehlen, wirken Einladungen nicht – zu wenige Anmeldungen sind vermutlich die Folge (Annahme)");
  if (h.k === "start") V.push((ph.id === "store" ? "Prüfliste zur Markteinführung" : "Prüfliste zur Veröffentlichungsreife") + " (" + kxStartreife(T).offen.length + " Punkte offen: " + kxStartreife(T).offen.join(", ") + ")");
  if (h.k === "nutzer" && spGruppe(ph) !== "vor") V.push("Plan für die ersten Nutzer (frage: „Wie gewinnen wir die ersten Nutzer?“)");
  if (h.k === "grundlagen" && typeof lsgZielVorschlag === "function" && lsgZielVorschlag(T)) V.push("begründeter Zielvorschlag (unbestätigt)");
  for (const p of h.anteile.tipp) if (!(p.m.fid === "mt-ms" && V.length && /Meetup-Ort/.test(V[0]))) V.push("Lösung für „" + str(p.m.titel, 50) + "“ vorbereitet (ein Tipp)");
  return V;
}

/* ---------- Lösungsentwicklung: Entscheidungsvorlage „Meetup-Ort“ ---------- */
const spOrtFehlt = (T = S) => {
  const u = T.meetup || {};
  return !u.place && (!u.date || u.date >= today());
};
const SP_ORT_KRIT = [
  ["Erreichbarkeit (ÖPNV, Parken)", 5],
  ["Kosten (Miete, Mindestverzehr)", 4],
  ["Gesprächsatmosphäre (Lautstärke, eigener Bereich)", 4],
  ["Platz für die erwartete Gruppengröße", 4],
  ["Wiederholbarkeit (regelmäßig verfügbar)", 3],
];
const SP_ORT_ARTEN = ["Café oder Bar mit reservierbarem Bereich", "Spielecafé oder Spieleladen mit Spielfläche", "Gemeinschafts- oder Vereinsraum", "Raum an Hochschule oder im Coworking"];
function spBekannteOrte(T = S) {
  const O = new Map();
  const u = T.meetup || {};
  for (const m of T.memory || []) {
    if (!kxMemOk(m)) continue;
    const tx = m.title + " " + (m.text || "");
    if (!/meetup|treffen|location|veranstaltungsort|treffpunkt/i.test(tx)) continue;
    for (const x of tx.matchAll(/(?:im|in der|in dem|Ort:|Location:|Treffpunkt:)\s+„?([A-ZÄÖÜ][\wäöüß'&-]+(?:\s+[A-ZÄÖÜ][\wäöüß'&-]+){0,3})/g)) {
      const o = x[1].trim();
      if (KX_ORT_STOP.test(o) || (typeof kxRegion === "function" && kxRegion(T) && kxRegion(T).ort === o)) continue;
      if (!O.has(o)) O.set(o, "Gedächtnis: „" + str(m.title, 50) + "“");
    }
  }
  if (u.lastPlace && !O.has(u.lastPlace)) O.set(u.lastPlace, "früheres Meetup");
  return [...O.entries()].map(([n, q]) => ({ n, q }));
}
function spVorlageOrt(T = S) {
  const ph = kxPhase(T),
    u = T.meetup || {};
  const ort = ph.region ? ph.region.ort : null;
  const bekannt = spBekannteOrte(T);
  const optionen = [...bekannt.slice(0, 2).map((b) => ({ n: b.n, risiko: "Bekannt aus " + b.q + " – Verfügbarkeit am Termin prüfen", q: b.q })), ...SP_ORT_ARTEN.slice(0, 4 - Math.min(2, bekannt.length)).map((a) => ({ n: a + (ort ? " in " + ort : ""), risiko: "Konkreten Ort per Recherche finden; Kosten und Verfügbarkeit unbekannt", q: "Ortsart (keine Recherche – kein konkreter Ort erfunden)" }))];
  const empfehlung = bekannt.length ? "„" + bekannt[0].n + "“ zuerst prüfen: bereits bekannt (" + bekannt[0].q + "), dadurch geringeres Risiko. Alternativ eine der Ortsarten über den Rechercheauftrag." : "Für ein erstes Meetup mit kleiner Gruppe eignet sich meist ein Ort ohne Miete mit ruhigem, reservierbarem Bereich; konkrete Orte bitte über den Rechercheauftrag finden – ich erfinde keine. (Empfehlung, keine Recherche)";
  // ab 2.43: frische Recherche von Claude (über den Agenten) fließt direkt in die Vorlage ein – extern, ungeprüft
  const WF = typeof wissenFuer === "function" ? wissenFuer("ort") : { ergebnisse: [], laufend: [] };
  const cw = WF.ergebnisse.find((e) => e.frisch) || null;
  // ab 2.45: vorhandene Recherche liefert die Optionen (statt allgemeiner Ortsarten) – kein neuer Rechercheauftrag
  if (cw && (cw.vorschlaege || []).length) {
    const vonClaude = cw.vorschlaege.filter((v) => v && v.titel && !optionen.some((o) => o.n === v.titel)).slice(0, 3).map((v) => ({ n: str(v.titel, 80), risiko: "Aus der Claude-Recherche vom " + new Date(cw.at).toLocaleDateString("de-DE") + " (extern, ungeprüft) – Verfügbarkeit und Kosten bestätigen", q: "Claude-Recherche" }));
    const neu = [...optionen.slice(0, Math.min(2, bekannt.length)), ...vonClaude];
    if (neu.length < 2) neu.push(...SP_ORT_ARTEN.slice(0, 2 - neu.length).map((a) => ({ n: a + (ort ? " in " + ort : ""), risiko: "Ortsart – kein konkreter Ort", q: "Ortsart" })));
    optionen.splice(0, optionen.length, ...neu);
  }
  return {
    claude: cw ? { at: cw.at, text: cw.zusammenfassung.slice(0, 400), quellen: cw.quellen.length, optionen: (cw.vorschlaege || []).length } : null,
    laufend: !cw && WF.laufend.length ? WF.laufend[0] : null,
    titel: "Ort für das Meetup" + (u.date ? " am " + fmt(u.date) : "") + (ort ? " in " + ort : ""),
    frage: "Welcher Ort passt am besten für das Meetup" + (u.date ? " am " + fmt(u.date) : "") + "?",
    kriterien: SP_ORT_KRIT.map(([n, g]) => ({ n, g })),
    optionen,
    risiken: ["Ohne festen Ort wirken Einladungen und Ankündigungen nicht.", "Lauter Ort erschwert das Kennenlernen.", "Kosten pro Person (Mindestverzehr) können Teilnehmende abschrecken."],
    empfehlung: cw ? "Recherche von Claude vom " + new Date(cw.at).toLocaleDateString("de-DE") + " (extern, ungeprüft, " + cw.quellen.length + " Quelle(n)): " + cw.zusammenfassung.slice(0, 300) + " – " + empfehlung : empfehlung,
    recherche: cw || WF.laufend.length ? null : spRecherche("ort", T), // vorhandenes oder laufendes Ergebnis → kein Kopierauftrag
    bekannt,
  };
}
/* Rechercheauftrag zum Kopieren (Claude oder ChatGPT) – ohne private Daten, nur Rahmenbedingungen */
function spRecherche(art, T = S) {
  const ph = kxPhase(T),
    u = T.meetup || {};
  const ort = ph.region ? ph.region.ort : "[Stadt eintragen]";
  if (art === "ort")
    return [
      "Recherche-Auftrag für Vivalink (lokale Meetups für neue Kontakte):",
      "Finde 5 konkrete Orte in " + ort + " für ein Meetup" + (u.date ? " am " + fmt(u.date) : "") + (u.time ? " um " + u.time + " Uhr" : "") + " mit " + (u.goal ? "etwa " + u.goal : "[Anzahl]") + " Personen.",
      "Kriterien: gute Erreichbarkeit mit ÖPNV, ruhiger reservierbarer Bereich, keine oder geringe Raummiete, Mindestverzehr pro Person, regelmäßig verfügbar.",
      "Bitte je Ort: Name, Adresse, Quelle (Link), Öffnungszeiten laut Quelle, Reservierungsweg, Kostenhinweise laut Quelle, Vor- und Nachteile.",
      "Nur Angaben mit Quelle; Unbekanntes als „unbekannt“ kennzeichnen, nichts schätzen.",
    ].join("\n");
  if (art === "nutzer")
    return [
      "Recherche-Auftrag für Vivalink (App für lokale Meetups, Neustart in " + ort + "):",
      "Finde kostenlose oder sehr günstige Wege, in " + ort + " die ersten Nutzer zu erreichen: lokale Gruppen, Vereine, Hochschulgruppen, Veranstaltungskalender, Aushangflächen, lokale Medien.",
      "Bitte je Möglichkeit: Name, Link, Zielgruppe, Kosten laut Quelle, Ansprechweg, Aufwand.",
      "Nur Angaben mit Quelle; nichts erfinden; keine Kontaktdaten von Privatpersonen.",
    ].join("\n");
  return "";
}
/* Entscheidungsvorlage als Datensatz für „Mehr › Entscheidungen“ (anlegen nur durch dich: dec.edit Stufe 2) */
function spDecAusVorlage(v) {
  return {
    id: uid(),
    titel: v.titel,
    frage: v.frage,
    status: "offen",
    kriterien: v.kriterien,
    // Bewertung bleibt neutral (3), bis du nach der Recherche bewertest – keine erfundenen Punkte
    optionen: v.optionen.map((o) => ({ n: o.n, p: v.kriterien.map(() => 3), einmalig: 0, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 1, risiko: o.risiko })),
    begruendung: "Vorbereitet von der Management AI: " + v.empfehlung,
    prognose: { text: "", kennzahl: "", erwartet: null, bis: null },
    erstellt: today(),
    updatedAt: Date.now(),
    revs: [],
  };
}
const spDecOffen = (titel, T = S) => (Array.isArray(T.dec) ? T.dec : []).some((d) => !d.deleted && d.status === "offen" && d.titel === titel);

/* ---------- Antwort „die n wichtigsten Maßnahmen“ als Handlungsschwerpunkte ---------- */
function spBloecke(T = S, n = 5) {
  const P = kxSchwerpunkte(T, n);
  const ph = P.phase;
  const B = [{ k: "h", t: "Lage: " + ph.name }];
  B.push({ k: ph.id === "unbekannt" ? "hinweis" : "fakt", t: ph.belege.length ? "Belegt: " + ph.belege.join("; ").replace(/\.?$/, ".") : "Keine bestätigten Angaben zur Phase." });
  if (ph.region) B.push({ k: "fakt", t: "Bestätigt: Startregion " + ph.region.ort + " (Quelle: " + ph.region.quellen.join(", ") + ")." });
  if (ph.unbekannt.length) B.push({ k: "hinweis", t: "Unbekannt: " + ph.unbekannt.join(", ") + "." });
  for (const w of ph.widerspruch || []) B.push({ k: "hinweis", t: "Widerspruch: " + w });
  B.push({ k: "h", t: "Die " + (P.liste.length < n ? P.liste.length + " (von " + n + " gefragten)" : n) + " wichtigsten Handlungsschwerpunkte" });
  // ab 2.43: jede Maßnahme mit Warum, Zielergebnis, was ich selbst erledige, was ich nur vorbereite, was dich braucht;
  // Einzelheiten (Umfang, Vorarbeit) aufklappbar
  const namen = (L) => L.slice(0, 3).map((p) => "„" + str(p.m.titel, 60) + "“").join(", ") + (L.length > 3 ? " und " + (L.length - 3) + " weitere" : "");
  P.liste.forEach((h, i) => {
    const T5 = h.teile.filter((p) => p.m.titel !== h.titel);
    const teile = T5.slice(0, 5).map((p) => p.rolle + ": " + str(p.m.titel, 70)).join("; ") + (T5.length > 5 ? "; … " + (T5.length - 5) + " weitere" : "");
    const anteil = h.selbst
      ? "vollständig selbstständig (alle Teile ohne dich)"
      : "nicht vollständig selbstständig – " +
        [h.anteile.selbst.length && h.anteile.selbst.length + " erledige ich selbst", h.anteile.tipp.length && h.anteile.tipp.length + " vorbereitet (ein Tipp von dir)", h.anteile.auftrag.length && h.anteile.auftrag.length + " auf deinen Auftrag", h.anteile.fehlt.length && h.anteile.fehlt.length + " brauchen eine Angabe von dir", h.anteile.du.length && h.anteile.du.length + " nur durch dich"].filter(Boolean).join(", ");
    B.push({ k: h.teile.some((p) => p.m.basis === "Fakt") ? "fakt" : "empfehlung", t: i + 1 + ". " + h.titel + " (" + SP_ARTEN[h.art] + ") – Warum: " + h.gruende.slice(0, 4).join("; ") + "." });
    B.push({ k: "fakt", t: "Zielergebnis: " + (SP_ZIEL[h.k] || "Punkte erledigt und Ergebnis geprüft") + "." });
    const selbst = [...h.anteile.selbst.map((p) => p.m.titel), ...h.vorarbeit];
    B.push({ k: "fakt", t: "Erledige ich selbst: " + (h.anteile.selbst.length ? namen(h.anteile.selbst) : "keinen Teil vollständig") + (h.vorarbeit.length ? "; bereits erarbeitet: " + h.vorarbeit.slice(0, 3).join("; ") : "") + "." });
    const vor = [...h.anteile.tipp, ...h.anteile.auftrag];
    B.push({ k: "fakt", t: "Bereite ich nur vor: " + (vor.length ? namen(vor) + " (du übernimmst mit einem Tipp oder Auftrag)" : "nichts") + "." });
    const du = [...h.anteile.fehlt, ...h.anteile.du];
    B.push({ k: "fakt", t: "Braucht dich: " + (du.length ? namen(du) : "nichts – " + (selbst.length ? "läuft ohne dich" : "keine Entscheidung offen")) + "." });
    B.push({ k: "hinweis", d: 1, t: (anteil[0].toUpperCase() + anteil.slice(1)) + "." + (teile ? " Umfasst: " + teile + "." : "") });
  });
  if (P.liste.length < n) B.push({ k: "hinweis", t: "Mehr belegbare Schwerpunkte gibt es derzeit nicht – ich erfinde keine. Weitere Einzelpunkte gehören zu den genannten Schwerpunkten." });
  B.push({ k: "h", t: "Was ich vollständig selbstständig erledigen kann" });
  const voll = P.liste.filter((h) => h.selbst);
  B.push({ k: "fakt", t: voll.length ? voll.map((h) => "„" + h.titel + "“").join(", ") + "." : "Keinen der Schwerpunkte vollständig – jeder enthält Entscheidungen, Angaben oder Außenwirkung, die bei dir liegen. Innerhalb der Schwerpunkte erledige ich die Vorarbeit selbst (siehe „Bereits von mir erarbeitet“); „Erledige alles, was du selbst kannst“ startet den Management-Lauf." });
  return B;
}

/* ---------- Plan für die ersten echten Nutzer (Frage T5) ---------- */
const NUTZER_PLAN_RE = /(erste[nr]?|neue[nr]?|mehr)\s+((echte|richtige|reale)[nr]?\s+)?(nutzer|kunden|mitglieder|teilnehm\w*|registrierungen|user)\b[^?]{0,60}\b(gewinn|bekomm|erreich|finden|holen)|\b(nutzer|kunden)gewinnung\b|\bwie\b[^?]{0,60}\b(gewinn|bekomm|erreich)\w*\b[^?]{0,70}\b(nutzer|kunden|mitglieder|registrierungen)/i;
// Nur ausdrückliche Planfragen (Plan/Konzept/Schritte oder „erste Nutzer“, „von null“) – allgemeine Beratungsfragen wie
// „Was würdest du tun, um mehr Mitglieder zu gewinnen?“ bleiben beim Sprachmodell (Beratung mit Optionen).
const NUTZER_PLAN_ART = /\b(plan|konzept|vorgehen|fahrplan|schritte|schritt für schritt)\b|\berste[nr]?\s+((echte|richtige|reale)[nr]?\s+)?(nutzer|kunden|mitglieder|user)\b|\b(null|0)\s+(echte[nr]?\s+)?(registrierungen|nutzer)/i;
const nutzerPlanFrage = (text) => NUTZER_PLAN_RE.test(String(text || "")) && NUTZER_PLAN_ART.test(String(text || "")) && !(typeof laufFrage === "function" && laufFrage(text));
function spBudget(T = S) {
  const m = (T.memory || []).find((x) => kxMemOk(x) && /budget/i.test(x.title + " " + x.text) && /\d/.test(x.text || ""));
  return m ? { text: str(m.text, 120), quelle: "Gedächtnis: „" + str(m.title, 50) + "“" } : null;
}
function kxNutzerPlan(T = S) {
  const ph = kxPhase(T),
    gr = spGruppe(ph);
  const ort = ph.region ? ph.region.ort : "der Startregion";
  const b = spBudget(T);
  const u = T.meetup || {},
    t = today();
  const posts = T.studio && typeof livePosts === "function" ? livePosts(T).filter((p) => !p.demo && p.status !== "abgelehnt") : [];
  const B = [{ k: "h", t: "Plan: die ersten echten Nutzer in " + ort }];
  B.push({ k: "fakt", t: "Ausgangslage: " + ph.name + "." + (ph.reg != null ? " Registrierungen der neuen App: " + num(ph.reg) + " (bestätigte Kennzahl)." : " Bestätigte Registrierungen der neuen App: keine Angabe.") + (ph.region ? " Startregion " + ph.region.ort + " (" + ph.region.quellen[0] + ")." : " Startregion nicht bestätigt.") });
  B.push({ k: "hinweis", t: "Nicht als Kundenbasis verwendet: frühere kostenlose Formularanmeldungen (früheres Angebot, nicht die neue App) und Testkonten. Der Plan beginnt bewusst bei null." });
  B.push({ k: b ? "fakt" : "hinweis", t: b ? "Budget laut " + b.quelle + ": " + b.text : "Budget: nicht bestätigt – der Plan setzt nur auf kostenlose Wege; bezahlte Werbung erst nach deiner Entscheidung." });
  const S1 = [];
  if (gr === "vor") S1.push("Voraussetzung: Kunden-App veröffentlichen und Markteinführung in " + ort + " festlegen (nur du) – vorher keine Einladungen in die App.");
  if (ph.id === "store") S1.push("Voraussetzung: Termin der öffentlichen Markteinführung in " + ort + " festlegen (nur du). Die App ist technisch im Store; die Ankündigung bereite ich vor.");
  B.push({ k: "h", t: "Schritt 1 – Grundlage (Woche 1)" });
  for (const x of S1) B.push({ k: "fakt", t: x });
  B.push({ k: "empfehlung", t: "Erstes Meetup als Startpunkt: Ein konkreter Termin mit Ort ist das stärkste Angebot für neue Nutzer – " + (u.date && u.date >= t ? "Termin " + fmt(u.date) + (u.place ? " in " + u.place : ", Ort fehlt noch (Entscheidungsvorlage ist vorbereitet)") : "noch kein Termin eingetragen") + ". Ich: Ankündigungs-Entwürfe, sobald Datum und Ort bestätigt sind. Du: Termin und Ort festlegen." });
  B.push({ k: "h", t: "Schritt 2 – Vertrauen und lokale Bekanntheit (Woche 1–3)" });
  B.push({ k: "empfehlung", t: "Instagram mit Bezug zu " + ort + ": wer hinter Vivalink steht, wie ein Meetup abläuft, Ankündigung des Termins. " + (posts.length ? pl(posts.length, "vorhandener Entwurf bzw. Beitrag", "vorhandene Entwürfe bzw. Beiträge") + " prüfe ich auf Phase und Wiederholungen." : "Noch keine Beiträge geplant.") + " Ich: Entwürfe ohne unbestätigte Behauptungen. Du: Freigabe und Veröffentlichung. Kosten: 0 €." });
  B.push({ k: "empfehlung", t: "Persönliche Kontakte und lokale Gruppen: Ankündigung im eigenen Umfeld und in passenden lokalen Gruppen (Vereine, Hochschulgruppen, Veranstaltungskalender). Ich: Recherche konkreter Stellen (Ergebnis von Claude bzw. Auftrag unten), Textvorlage auf Wunsch. Du: Kontakt aufnehmen. Kosten: 0 €." });
  B.push({ k: "h", t: "Schritt 3 – Erstes Meetup durchführen und lernen (Woche 3–6)" });
  B.push({ k: "empfehlung", t: "Nach dem Meetup: Teilnehmerzahl als Kennzahl eintragen, Teilnehmende um Registrierung in der App bitten, nächsten Termin direkt ankündigen. Ich: Rückblick-Entwurf erst nach deiner Bestätigung, Auswertung der Anmeldewege." });
  B.push({ k: "h", t: "Erfolg messen (Zielwerte legst du fest)" });
  B.push({ k: "fakt", t: "Kennzahlen: echte Registrierungen der neuen App (ohne Testkonten), Meetup-Anmeldungen, tatsächliche Teilnahme, Wiederkommen. Ich vergleiche sie nach jedem Schritt und schlage Anpassungen vor; ich erfinde keine Prognosen." });
  // ab 2.43: vorhandene Recherche von Claude nutzen; Kopierauftrag nur, wenn nichts vorliegt oder läuft
  if (typeof rechercheOderWissen === "function") B.push(...rechercheOderWissen("nutzer", T));
  else B.push({ k: "h", t: "Rechercheauftrag (zum Kopieren)" }, { k: "vorlage", t: spRecherche("nutzer", T) });
  return B;
}

/* ---------- ab 2.41 (vorbereitet, AUS): Zusammenfassung v2 für den Hintergrund-Agenten – NUR Kategorien ----------
   Wird nur gebaut und als Vorschau angezeigt, NICHT übertragen. Eine Übertragung braucht die ausdrückliche Freigabe des
   Gründers und eine Bereitstellung des Agenten (server/zusammenfassung.mjs, ZF_AKTIV = false).
   Grundsatz: kein freier Text. Aufgabentitel, Gedächtnis, Chats, Namen, Kundendaten, Beträge, Zugangsdaten passen in kein
   Feld; der Agent lehnt jede Zusammenfassung mit unbekanntem Feld oder Wert vollständig ab. Einzige Ausnahme: der Name der
   bestätigten Startregion (nur Buchstaben). Feldliste: ZF_FELDER in server/zusammenfassung.mjs. */
const ZF_VERSION = 2;
// Aufgabenbereiche der App (CATS) → feste Kategorien; unbekannte Bereiche → „sonstiges“
const ZF_AUFGABE = { Ziele: "organisation", Geschäftsmodell: "organisation", Entscheidung: "organisation", Meetup: "meetup", Marketing: "marketing", Instagram: "marketing", App: "app", Webseite: "technik", Finanzen: "finanzen", Kennzahl: "sonstiges", Problem: "sonstiges" };
const ZF_THEMA = ["start", "meetup", "nutzer", "grundlagen", "technik", "finanzen", "aufgaben"];
const ZF_PHASE = ["unbekannt", "vor_start", "store", "start", "kunden", "meetups", "umsatz", "wachstum"];
// Ziele nur aus Zielwerten, die der Gründer bei Kennzahlen eingetragen hat (keine abgeleiteten Ziele, nichts erfunden)
const ZF_ZIEL_KPI = { reg_total: "nutzergewinnung", reg_week: "nutzergewinnung", active_users: "nutzergewinnung", invites: "nutzergewinnung", signups: "meetup", attend: "meetup", inc: "finanzen", followers: "marketing" };
const zfRegionOk = (o) => typeof o === "string" && /^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß -]{1,39}$/.test(o);
function zfBauen(T = S, now = Date.now(), epoche = 0) {
  const t = today();
  const sp = kxSchwerpunkte(T, 5);
  const ph = sp.phase;
  const offen = (T.tasks || []).filter((x) => !x.deleted && !x.done);
  const kat = (x) => ZF_AUFGABE[x.area] || "sonstiges";
  const A = {};
  for (const x of offen) {
    const a = (A[kat(x)] = A[kat(x)] || { kategorie: kat(x), offen: 0, ueberfaellig: 0, naechsteFrist: null });
    a.offen++;
    if (x.due && x.due < t) a.ueberfaellig++;
    if (x.due && x.due >= t && (!a.naechsteFrist || x.due < a.naechsteFrist)) a.naechsteFrist = x.due;
  }
  const M = (k) => (T.metrics || []).find((m) => m.key === k);
  const best = (k) => {
    const m = M(k),
      c = m && typeof cur === "function" ? cur(m) : null;
    return c && c.status === "confirmed" && Number.isInteger(Number(c.value)) && Number(c.value) >= 0 ? { v: Number(c.value), d: c.date } : null;
  };
  const reg = best("reg_total");
  let trend = "unbekannt";
  const rm = M("reg_total");
  if (rm && typeof valid === "function") {
    const v = valid(rm).filter((e) => e.status === "confirmed");
    if (v.length >= 2) {
      const a = Number(v[v.length - 2].value),
        b = Number(v[v.length - 1].value);
      trend = b > a ? "steigend" : b < a ? "fallend" : "gleich";
    }
  }
  const ziele = [];
  for (const m of T.metrics || []) if (m.goal !== "" && m.goal != null && Number(m.goal) > 0 && ZF_ZIEL_KPI[m.key] && !ziele.includes(ZF_ZIEL_KPI[m.key])) ziele.push(ZF_ZIEL_KPI[m.key]);
  const posts = T.studio ? T.studio.posts.filter((p) => !p.deleted && !p.demo) : [];
  const ms = (T.tasks || []).filter((x) => !x.deleted && x.measure);
  const stK = [reg, best("active_users"), best("signups")].filter(Boolean).map((x) => x.d).sort().pop() || null;
  const region = ph.region && zfRegionOk(ph.region.ort) ? { name: ph.region.ort, bestaetigt: true } : undefined;
  const z = {
    v: ZF_VERSION,
    erstellt: now,
    epoche,
    phase: ZF_PHASE.includes(ph.id) ? ph.id : "unbekannt",
    ziele: ziele.slice(0, 5),
    schwerpunkte: sp.liste.filter((h) => ZF_THEMA.includes(h.k)).map((h, i) => ({ thema: h.k, rang: i + 1, selbst: !!h.selbst })),
    aufgaben: Object.values(A)
      .sort((a, b) => b.offen - a.offen)
      .slice(0, 10),
    fristen: offen
      .filter((x) => x.due && x.due >= t && x.due <= addDays(t, 14))
      .sort((a, b) => (a.due < b.due ? -1 : 1))
      .slice(0, 10)
      .map((x) => ({ kategorie: kat(x), datum: x.due, prioritaet: ["hoch", "mittel", "niedrig"].includes(x.prio) ? x.prio : "mittel" })),
    zaehler: {
      aufgabenOffen: offen.length,
      aufgabenUeberfaellig: offen.filter((x) => x.due && x.due < t).length,
      entwuerfeOffen: posts.filter((p) => p.status === "entwurf").length,
      entscheidungenOffen: (T.dec || []).filter((d) => !d.deleted && d.status === "offen").length,
    },
    // nur bestätigte Zahlen (keine Einschätzungen, keine Formularanmeldungen, keine Testkonten – diese stehen nicht in reg_total)
    kennzahlen: { registrierungenEcht: reg ? reg.v : null, aktiveNutzer: best("active_users") ? best("active_users").v : null, meetupAnmeldungen: best("signups") ? best("signups").v : null, stand: stK, trend },
    marketing: {
      ziel: "unbekannt",
      entwuerfeGeplant14: posts.filter((p) => p.status !== "veroeffentlicht" && p.status !== "abgelehnt" && p.date && p.date >= t && p.date <= addDays(t, 14)).length,
      veroeffentlicht30: posts.filter((p) => p.status === "veroeffentlicht" && p.date && p.date >= addDays(t, -30) && p.date <= t).length,
    },
    massnahmen: { wirksam: ms.filter((x) => x.measure.outcome === "wirksam").length, unwirksam: ms.filter((x) => x.measure.outcome === "nicht-wirksam").length, offen: ms.filter((x) => !x.measure.outcome && !x.done).length, ohneBewertung: ms.filter((x) => x.measure.outcome === "unklar" || (!x.measure.outcome && x.done)).length },
    aktualitaet: { kennzahlen: stK, aufgaben: t },
  };
  if (region) z.region = region;
  // ab 2.43: bei widersprüchlichem Meetup-Datum keinen Termin übertragen – der Agent soll auf kein unklares Datum hin planen
  if (T.meetup && T.meetup.date && /^\d{4}-\d{2}-\d{2}$/.test(T.meetup.date) && !(typeof meetupKonflikt === "function" && meetupKonflikt(T))) z.meetup = { datum: T.meetup.date, ortBekannt: !!String(T.meetup.place || "").trim() };
  return z;
}
/* Lesbare Vorschau (genau das, was übertragen würde – nur Kategorien und Zahlen) */
function zfVorschau(z) {
  const L = [];
  L.push("Phase: " + z.phase);
  if (z.region) L.push("Startregion (bestätigt): " + z.region.name);
  L.push("Ziele: " + (z.ziele.join(", ") || "–"));
  L.push("Schwerpunkte: " + (z.schwerpunkte.map((s) => s.rang + ". " + s.thema + (s.selbst ? " (selbstständig)" : "")).join(", ") || "–"));
  L.push("Aufgaben: " + (z.aufgaben.map((a) => a.kategorie + " " + a.offen + (a.ueberfaellig ? " (" + a.ueberfaellig + " überfällig)" : "")).join(", ") || "keine"));
  L.push("Fristen 14 Tage: " + (z.fristen.map((f) => f.kategorie + " " + f.datum).join(", ") || "keine"));
  const k = z.kennzahlen;
  L.push("Kennzahlen (bestätigt): Registrierungen " + (k.registrierungenEcht ?? "–") + ", aktive Nutzer " + (k.aktiveNutzer ?? "–") + ", Meetup-Anmeldungen " + (k.meetupAnmeldungen ?? "–") + ", Trend " + k.trend);
  L.push("Marketing: " + z.marketing.entwuerfeGeplant14 + " geplant (14 Tage), " + z.marketing.veroeffentlicht30 + " veröffentlicht (30 Tage)");
  L.push("Maßnahmen: " + z.massnahmen.wirksam + " wirksam, " + z.massnahmen.unwirksam + " unwirksam, " + z.massnahmen.offen + " offen");
  if (z.meetup) L.push("Nächstes Meetup: " + z.meetup.datum + (z.meetup.ortBekannt ? ", Ort steht fest" : ", Ort offen"));
  return L;
}
