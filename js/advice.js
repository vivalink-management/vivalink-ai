/* Empfehlungen und Maßnahmenkontrolle
   Jeder Befund des Regelmotors wird um Bedeutung, mögliche Ursachen (immer als Annahme) und priorisierte
   Maßnahmen ergänzt. Eine freigegebene Maßnahme merkt sich den Ausgangswert der betroffenen Kennzahl und
   wird zum Prüftermin ausgewertet – ausdrücklich ohne Ursache-Wirkungs-Behauptung. */

const LV = ["", "niedrig", "mittel", "hoch"];
const mScore = (m) => m.n * 2 + m.d * 2 - m.a; // Nutzen und Dringlichkeit zählen doppelt, Aufwand mindert
const mPrio = (m) => (mScore(m) >= 10 ? "hoch" : mScore(m) >= 7 ? "mittel" : "niedrig");

/* Wissen je Befund (Schlüssel = Befund-ID oder Präfix vor dem Bindestrich-Teil der Kennzahl) */
const EXPLAIN = {
  "t-od": { mean: "Überfällige Aufgaben verlieren an Wirkung und binden Aufmerksamkeit.", causes: ["Frist war zu knapp geplant", "Aufgabe ist nicht mehr relevant", "Zu viele Aufgaben gleichzeitig"], measures: [{ t: "Fristen realistisch neu setzen", n: 2, d: 3, a: 1 }, { t: "Nicht mehr relevante Aufgaben als erledigt markieren", n: 2, d: 2, a: 1 }] },
  "t-focus": { mean: "Wenn alles wichtig ist, ist nichts wichtig – Fortschritt verteilt sich auf zu viele Baustellen.", causes: ["Prioritäten nicht regelmäßig überprüft"], measures: [{ t: "Höchstens 3 Aufgaben mit hoher Priorität behalten", n: 2, d: 2, a: 1 }] },
  "t-hn": { mean: "Wichtige Aufgaben ohne Frist werden leicht verschoben.", causes: ["Beim Anlegen keine Frist gesetzt"], measures: [{ t: "Fristen für wichtige Aufgaben festlegen", n: 2, d: 2, a: 1 }] },
  "t-st": { mean: "Lange offene Aufgaben deuten auf Blockaden oder fehlende Relevanz hin.", causes: ["Aufgabe zu groß formuliert", "Abhängigkeit von anderen"], measures: [{ t: "In kleinere Schritte teilen oder streichen", n: 2, d: 1, a: 1 }] },
  "t-wk": { mean: "Ohne Plan für die nächsten Tage gehen Routineaufgaben unter.", causes: [], measures: [{ t: "Mindestens eine Aufgabe für diese Woche einplanen", n: 1, d: 2, a: 1 }] },
  "g-gap": { mean: "Fehlendes Grundwissen macht Empfehlungen und Instagram-Beiträge ungenauer.", causes: [], measures: [{ t: "Wichtigste Grundlagen im Gedächtnis eintragen", n: 3, d: 1, a: 2 }] },
  "g-un": { mean: "Unklare Angaben können zu falschen Empfehlungen führen.", causes: [], measures: [{ t: "Status klären (bestätigt oder Einschätzung)", n: 2, d: 1, a: 1 }] },
  "g-nr": { mean: "Ohne festgehaltenes Ergebnis kann die App aus Entscheidungen nicht lernen.", causes: [], measures: [{ t: "Ergebnis der Entscheidung eintragen", n: 2, d: 2, a: 1 }] },
  "g-eo": { mean: "Alte Einschätzungen können überholt sein.", causes: [], measures: [{ t: "Einschätzungen prüfen und bestätigen oder ändern", n: 1, d: 1, a: 1 }] },
  "m-trend": {
    mean: "Die Kennzahl entwickelt sich ungünstig. Bleibt das so, wirkt es sich auf Wachstum und Meetups aus.",
    // ab 2.52: Ursachen und Maßnahmen kommen aus der Ursachenanalyse (js/analyse.js); dies ist nur der Rückfall ohne Daten
    causes: [],
    measures: [{ t: "Ursachen per Tiefenanalyse untersuchen", n: 2, d: 2, a: 2 }, { t: "Kennzahl in 14 Tagen erneut prüfen", n: 1, d: 1, a: 1 }],
  },
  "m-go": { mean: "Die Kennzahl liegt unter deinem Ziel.", causes: [], measures: [{ t: "Ursachen per Tiefenanalyse untersuchen", n: 2, d: 2, a: 2 }, { t: "Ziel überprüfen (Geschäftsentscheidung)", n: 1, d: 1, a: 1 }] },
  "m-stale": { mean: "Veraltete Zahlen führen zu ungenauen Empfehlungen.", causes: ["Noch keine automatische Übernahme aus der Verwaltung"], measures: [{ t: "Wert aktualisieren", n: 2, d: 1, a: 1 }] },
  "mt-pace": {
    mean: "Bei zu wenigen Anmeldungen kurz vor dem Treffen kann das Meetup klein ausfallen oder muss abgesagt werden.",
    causes: ["Ankündigung zu spät oder zu selten", "Termin oder Uhrzeit ungünstig", "Die Zielgruppe erreicht die Information nicht"],
    measures: [{ t: "Instagram-Story als Meetup-Erinnerung", n: 3, d: 3, a: 1, studio: "story" }, { t: "Zusätzlichen Feed-Beitrag zum Meetup", n: 2, d: 3, a: 1, studio: "post" }, { t: "Persönliche Einladung über die Vivalink-App an Interessierte", n: 3, d: 3, a: 2 }],
    metric: "signups",
  },
  "mt-nd": { mean: "Ohne aktuellen Anmeldestand lässt sich nicht beurteilen, ob das Meetup gut gefüllt ist.", causes: [], measures: [{ t: "Anmeldestand eintragen", n: 2, d: 3, a: 1 }], metric: "signups" },
  "mt-ms": { mean: "Unvollständige Meetup-Angaben verhindern Ankündigungen und Auswertungen.", causes: [], measures: [{ t: "Datum, Ort und Ziel ergänzen", n: 2, d: 2, a: 1 }] },
  "mt-no": { mean: "Ohne geplantes Meetup kann die App keine Ankündigungen vorbereiten.", causes: [], measures: [{ t: "Nächstes Meetup anlegen", n: 2, d: 1, a: 1 }] },
  "ig-wait": { mean: "Ohne Freigabe werden geplante Beiträge nicht veröffentlicht – der Rhythmus bricht ab.", causes: [], measures: [{ t: "Woche in Insta prüfen und freigeben", n: 2, d: 3, a: 1 }] },
  "ig-due": { mean: "Freigegebene Beiträge sind fällig – Verzögerung kostet Reichweite.", causes: [], measures: [{ t: "Beitrag teilen und als veröffentlicht markieren", n: 2, d: 3, a: 1 }] },
  "ig-plan": { mean: "Ohne Plan für den nächsten Monat fehlen ab dessen Beginn Beiträge.", causes: [], measures: [{ t: "Monatsplan in Insta erstellen", n: 2, d: 2, a: 1 }] },
  "ig-none": { mean: "Regelmäßige Beiträge halten Vivalink sichtbar.", causes: [], measures: [{ t: "Beiträge für diese Woche erstellen", n: 2, d: 2, a: 1 }] },
  "ig-rate": { mean: "Ohne Ergebnisse kann die Planung nicht lernen, was funktioniert.", causes: [], measures: [{ t: "Reichweite und Interaktionen eintragen", n: 2, d: 1, a: 1 }] },
  "sys-cf": { mean: "Bis zur Entscheidung gilt die neuere Version; die andere bleibt erhalten.", causes: ["Dieselben Daten wurden auf zwei Geräten unterschiedlich geändert"], measures: [{ t: "Konflikte unter „Mehr“ entscheiden", n: 2, d: 3, a: 1 }] },
  "sys-err": { mean: "Technische Fehler können einzelne Funktionen beeinträchtigen.", causes: [], measures: [{ t: "Diagnosebericht kopieren und als Reparaturauftrag übergeben", n: 2, d: 2, a: 1 }] },
  "q-noshow": { mean: "Viele Absagen bedeuten leere Plätze und schwer planbare Gruppen.", causes: ["Anmeldung zu früh ohne Erinnerung", "Termin oder Ort unpassend", "geringe Verbindlichkeit"], measures: [{ t: "Bestätigung 48 Stunden vorher und Erinnerung am Vortag", n: 3, d: 2, a: 1 }, { t: "Absagegründe beim nächsten Meetup erfragen", n: 2, d: 1, a: 1 }], metric: "noshow" },
  "q-refund": { mean: "Hohe Erstattungen schmälern die Einnahmen und deuten auf Unzufriedenheit oder unklare Bedingungen.", causes: ["Absagen durch Vivalink", "unklare Stornobedingungen", "kurzfristige Absagen der Teilnehmer"], measures: [{ t: "Erstattungsgründe der letzten 30 Tage durchsehen", n: 2, d: 1, a: 1 }], metric: "refunds" },
  "q-active": { mean: "Registrierte, die nicht aktiv sind, kommen nicht zu Meetups – Wachstum entsteht dann nur auf dem Papier.", causes: ["keine passenden Termine", "fehlende Erinnerung", "Onboarding nicht abgeschlossen"], measures: [{ t: "Reaktivierungs-Beitrag im Instagram-Studio planen", n: 2, d: 2, a: 1 }, { t: "Einladungsrunde an inaktive Mitglieder", n: 3, d: 3, a: 2 }], metric: "active_users" },
  "q-invite": { mean: "Eine niedrige Annahmequote verschenkt Reichweite der Einladungen.", causes: ["Zeitpunkt der Einladung", "Text wenig konkret", "Zielgruppe passt nicht"], measures: [{ t: "Einladungstext in zwei Varianten testen", n: 2, d: 2, a: 1 }], metric: "invite_rate" },
  "mt-verw": { mean: "Mit zwei verschiedenen Terminen planen Erinnerungen, Beiträge und Auswertungen womöglich für das falsche Datum.", causes: ["Termin in der Verwaltung verschoben", "Datum in der App von Hand anders eingetragen"], measures: [{ t: "Richtiges Datum in der Meetup-Karte eintragen", n: 2, d: 1, a: 1 }] },
  "sys-sync": { mean: "Ohne funktionierende Synchronisierung arbeiten iPhone und iPad mit unterschiedlichen Ständen; Änderungen fehlen auf dem anderen Gerät.", causes: ["keine Internetverbindung über längere Zeit", "Schlüssel auf einem anderen Gerät erneuert", "zweites Gerät mit eigener Synchronisierung"], measures: [{ t: "Unter „Mehr › Synchronisierung“ Status prüfen und ggf. neu koppeln oder zusammenführen", n: 2, d: 1, a: 1 }] },
  "sys-agent": { mean: "Der Hintergrund-Agent arbeitet rund um die Uhr: Er prüft die Technik, legt Vorgänge zur Entscheidung vor und führt nur aus, was du freigegeben oder per Regel erlaubt hast.", causes: ["neue Vorgänge im Eingang", "Not-Aus aktiv", "Agent oder Cloudflare gestört"], measures: [{ t: "Unter „Mehr › Hintergrund-Agent“ den Eingang ansehen und entscheiden", n: 1, d: 1, a: 1 }] },
  "sys-sync-chat": { mean: "Ältere Nachrichten langer Chats bleiben vollständig auf diesem Gerät gespeichert, werden aber nicht auf das andere Gerät übertragen. Gelöscht wird nichts.", causes: ["mehr als 80 Nachrichten in einem Chat (es werden die neuesten übertragen)", "Speichergrenze der Synchronisierung erreicht"], measures: [{ t: "Ältere Nachrichten bei Bedarf auf diesem Gerät nachlesen; wichtige Inhalte über „Merken …“ ins Gedächtnis übernehmen (wird vollständig synchronisiert)", n: 1, d: 1, a: 1 }] },
  "sys-sync-trend": { mean: "Die synchronisierten Daten wachsen so, dass die Warnschwelle absehbar erreicht wird. Noch funktioniert alles.", causes: ["viele lange Chats", "wachsender Kennzahl-Verlauf"], measures: [{ t: "Nichts tun – Claude wird automatisch informiert und bereitet eine kostenlose Lösung zur Freigabe vor", n: 1, d: 1, a: 1 }] },
  "sys-ci": { mean: "Ein automatischer Prüflauf (Tests oder Live-Prüfung) ist fehlgeschlagen. Produktionsfehler betreffen die echten Systeme, Testfehler zuerst nur die Absicherung.", causes: ["Programmfehler", "unzuverlässiger Test oder Zeitabhängigkeit", "Infrastruktur des Anbieters"], measures: [{ t: "Unter „Mehr › Diagnose“ Einordnung ansehen; Korrektur wird auf einem eigenen Zweig vorbereitet, du gibst nur frei", n: 2, d: 1, a: 1 }] },
  "sys-kpi": { mean: "Ohne aktuelle Kennzahlen aus der Verwaltung beruhen Wochenbericht, Trends und Empfehlungen auf veralteten Werten.", causes: ["Zugang in der Verwaltung widerrufen", "Verwaltung oder Internet vorübergehend nicht erreichbar", "Änderung an der Gegenstelle"], measures: [{ t: "Unter „Mehr › Verwaltung“ Status prüfen und ggf. neu koppeln", n: 2, d: 1, a: 1 }] },
  "sys-auto": { mean: "Ohne regelmäßige Läufe fehlen Wochenentwürfe, Analysen oder technische Prüfungen.", causes: ["Kontingent des Claude-Pro-Abos erschöpft", "Geplante Aufgabe pausiert oder geändert", "Postfach-Schlüssel ersetzt"], measures: [{ t: "Status unter „Mehr › Autonomie“ prüfen und Claude Bescheid geben", n: 2, d: 2, a: 1 }] },
  "sys-snap": { mean: "Ohne automatische Sicherung wären Daten bei einem Fehler schwerer wiederherzustellen.", causes: ["Speicher des Geräts voll oder gesperrt"], measures: [{ t: "Diagnose öffnen und Speichertest prüfen", n: 3, d: 3, a: 1 }] },
};
function explainKey(id) {
  if (EXPLAIN[id]) return id;
  if (/^m-(tr|7)-/.test(id)) return "m-trend";
  if (/^m-go-/.test(id)) return "m-go";
  if (/^m-(st-|old|nv)/.test(id)) return "m-stale";
  if (/^ms-/.test(id)) return null;
  if (/^sys-auto-/.test(id)) return "sys-auto";
  return null;
}
function enrich(f) {
  const k = explainKey(f.id),
    e = k ? EXPLAIN[k] : null;
  const metric = (e && e.metric) || (/^m-(tr|7|go)-/.test(f.id) ? f.id.replace(/^m-(tr|7|go)-/, "") : null);
  // ab 2.52: Kennzahl-Befunde nutzen die Ursachenanalyse – Maßnahmen folgen den durch Daten gestützten Erklärungen,
  // Ursachen sind gekennzeichnete Erklärungen mit Urteil (gestützt / widerlegt / offen) statt eines festen Katalogs
  const U = metric && /^m-(tr|7|go)-/.test(f.id) && typeof ursachenAnalyse === "function" ? ursachenAnalyse(metric) : null;
  const AM = U && typeof anMassnahmen === "function" ? anMassnahmen(metric) : null;
  const basis = AM ? [...AM, ...(e ? e.measures.filter((m) => !AM.some((a) => a.t === m.t)) : [])] : e ? e.measures : [{ t: f.action, n: 2, d: Math.max(1, f.sev), a: 1 }];
  const measures = basis.map((m) => ({ ...m, prio: mPrio(m), score: mScore(m) })).sort((a, b) => b.score - a.score);
  const causes = U && U.hypothesen.length ? U.hypothesen.slice(0, 4).map((h) => h.t + " (" + h.urteil + ")") : (e && e.causes) || [];
  return { ...f, mean: e && e.mean, causes, measures, metric, ...(U ? { analyse: U } : {}) };
}

/* ---------- Darstellung eines Befunds ---------- */
/* ab 2.36: Hauptaktion klar getrennt von den übrigen Optionen; keine doppelte Aufgabe zu bestehenden Aufgaben */
function recTask(f) {
  if (typeof similarTitle !== "function") return null;
  // ab 2.37.0: je Darstellung einmal je Empfehlung (Lösungsweg und Aktionen fragen beide)
  if (FIND_MEMO) {
    const M = FIND_MEMO.rt || (FIND_MEMO.rt = new Map()),
      k = f.title + "\n" + f.action;
    if (!M.has(k)) M.set(k, recTaskCalc(f));
    return M.get(k);
  }
  return recTaskCalc(f);
}
function recTaskCalc(f) {
  return S.tasks.find((x) => !x.done && (similarTitle(x.title, f.title) || similarTitle(x.title, f.title + ": " + f.action))) || null;
}
function recActions(f) {
  const id = esc(f.id),
    ms = /^ms-/.test(f.id),
    ex = !ms && f.g !== "task" ? recTask(f) : null,
    // ab 2.37: Ist eine Lösung vorbereitet, führt die Hauptaktion direkt dorthin (statt eine weitere Aufgabe anzulegen)
    vb = f.vb !== undefined ? f.vb : typeof lsgVorbereitet === "function" ? lsgVorbereitet(f) : null;
  let main = "",
    tabSec = !!f.tab,
    pre = "";
  if (vb && vb.apply && !ms) {
    main = `<button class="s p" data-a="lsgApply" data-id="${id}">${esc(vb.label)}</button>`;
    if (f.g === "task") pre = `<button class="s" data-a="tab" data-id="tasks">Aufgaben öffnen</button>`;
    else if (ex) pre = `<button class="s" data-a="editTask" data-id="${esc(ex.id)}" title="${esc(ex.title)}">Vorhandene Aufgabe öffnen</button>`;
    if (f.tab === "tasks") tabSec = false;
  } else if (ms) main = "";
  else if (f.g === "task") {
    // Befund über bestehende Aufgaben: keine Aufgabe über Aufgaben anlegen, sondern die Aufgaben öffnen
    main = `<button class="s p" data-a="tab" data-id="tasks">Aufgaben öffnen</button>`;
    if (f.tab === "tasks") tabSec = false;
  } else if (ex) main = `<button class="s p" data-a="editTask" data-id="${esc(ex.id)}" title="${esc(ex.title)}">Vorhandene Aufgabe öffnen</button>`;
  else if (f.wait) main = ""; // ab 2.38: wartet auf eine Voraussetzung – keine Aufgabe dafür anlegen lassen
  else main = `<button class="s p" data-a="mk" data-id="${id}">Als Aufgabe anlegen</button>`;
  const sec =
    pre +
    (tabSec ? `<button class="s" data-a="tab" data-id="${esc(f.tab)}">${f.tab === "ai" ? "Tiefenanalyse" : "Öffnen"}</button>` : "") +
    (typeof KI_ON !== "undefined" && KI_ON ? `<button class="s" data-a="chatBefund" data-id="${id}">Lösung mit KI</button>` : "") +
    `<button class="s" data-a="later" data-id="${id}">Später</button><button class="s" data-a="nope" data-id="${id}">Nicht relevant</button>`;
  return (main ? `<div class="row recmain">${main}</div>` : "") + `<div class="row recsec">${sec}</div>`;
}
const fCard = (f0) => {
  const f = enrich(f0),
    P = typeof lsgPlan === "function" ? lsgPlan(f) : null;
  if (P) f.vb = P.vb;
  // ab 2.38: Farbe folgt der Dringlichkeitsklasse (kein rotes „Langfristig“, zurückgestellt nie rot)
  const col = f.wait || f.klasse === "langfristig" ? "" : f.klasse === "dringend" ? (f.sev >= 3 ? "bad" : "warn") : f.sev >= 2 ? "warn" : "";
  return `<div class="card rec ${col}" data-fid="${esc(f.id)}"><div class="row sp"><b>${esc(f.title)}</b><span class="rchips"><span class="chip">${f.art && f.art !== "annahme" ? REC_ART[f.art] + " · " : ""}${f.kind === "fakt" ? "Fakt" : "Annahme"}</span>${f.klasse === "dringend" && f.sev < 3 ? '<span class="chip kl kl-d">Dringend</span>' : f.klasse === "langfristig" ? '<span class="chip kl">Langfristig</span>' : ""}</span></div><div>${esc(f.action)}</div>${P ? lsgKopf(f, P) : ""}${f.wait ? `<div class="mut rwait">⏸ Zurückgestellt: ${esc(f.wait)}</div>` : ""}${f.lern ? `<div class="mut lsg-l"><b>Gelernt:</b> ${esc(f.lern.text)}</div>` : ""}${f.stale ? `<div class="mut">Seit ${f.stale} Tagen unverändert – erledigen, als Aufgabe planen oder „Nicht relevant“ wählen.</div>` : ""}${f.merged ? `<div class="mut">Zusammengefasst mit: ${f.merged.map(esc).join(" · ")}</div>` : ""}
<details><summary class="mut">Lösungsweg und Details</summary>${P ? lsgDetail(f, P) : ""}
<div class="mut" style="margin-top:6px"><b>Fakten</b></div>${f.why.map((w) => `<div class="mut">• ${esc(w)}</div>`).join("")}
${f.mean ? `<div class="mut" style="margin-top:6px"><b>Bedeutung</b></div><div class="mut">${esc(f.mean)}</div>` : ""}
${f.causes.length ? `<div class="mut" style="margin-top:6px"><b>Mögliche Ursachen</b> <span class="chip">Annahme</span></div>${f.causes.map((c) => `<div class="mut">• ${esc(c)}</div>`).join("")}` : ""}
<div class="mut" style="margin-top:6px"><b>Empfohlene Maßnahmen</b></div>${f.measures
    .map(
      (m, i) =>
        `<div class="card" style="margin:6px 0;padding:8px 10px"><div><b>${i + 1}.</b> ${esc(m.t)}</div><div class="mut">Priorität ${m.prio} · Nutzen ${LV[m.n]} · Dringlichkeit ${LV[m.d]} · Aufwand ${LV[m.a]}${m.studio ? " · bereitet einen Instagram-Entwurf vor" : ""}</div><div class="mut">Risiko: ${esc(measureRisk(m))}</div><button class="s" data-a="msr" data-id="${esc(f.id)}" data-v="${i}" style="margin-top:4px">Maßnahme freigeben</button></div>`,
    )
    .join("")}
</details>${/^ms-/.test(f.id) ? `<div class="row" style="margin-top:6px"><span class="mut">Hat es gewirkt?</span>${[["wirksam", "Ja"], ["unklar", "Unklar"], ["nicht-wirksam", "Nein"]].map(([v, l]) => `<button class="s" data-a="msrOut" data-id="${esc(f.id.slice(3))}" data-v="${v}">${l}</button>`).join("")}</div>` : ""}${recActions(f)}</div>`;
};

/* ---------- Maßnahme freigeben ---------- */
function metricNow(key, T = S) {
  const m = key && T.metrics.find((x) => x.key === key);
  const c = m && cur(m);
  return c ? { value: c.value, date: c.date } : null;
}
function startMeasure(fid, idx, T = S) {
  const f0 = findings().find((x) => x.id === fid);
  if (!f0) return null;
  const f = enrich(f0),
    m = f.measures[idx];
  if (!m) return null;
  const u = T.meetup;
  const checkAt = f.metric === "signups" && u && u.date && u.date >= today() ? u.date : addDays(today(), 14);
  const x = {
    id: uid(),
    title: m.t,
    prio: m.prio,
    area: f.g === "studio" ? "Instagram" : f.g === "meetup" ? "Meetup" : f.g === "metric" ? "Marketing" : "Ziele",
    due: m.d >= 3 ? addDays(today(), 2) : m.d === 2 ? addDays(today(), 7) : addDays(today(), 14),
    done: false,
    dev: T.dev,
    fid: f.id,
    src: "massnahme",
    measure: { finding: f.title, metric: f.metric || null, baseline: metricNow(f.metric, T), start: today(), checkAt, outcome: null },
  };
  touch(x);
  T.tasks.push(x);
  // Instagram-Maßnahme: passenden Entwurf nur aus bestätigten Fakten vorbereiten (zur Freigabe im Studio)
  if (m.studio && T.studio) {
    const b = T.studio.brand,
      has = u && u.date && u.place && u.date >= today();
    const cta = signupOk(b) ? b.signup : "Mehr auf " + b.website;
    const p = makePost(
      has
        ? {
            date: today(),
            pillar: "meetup",
            type: m.studio === "story" ? "story" : "einzelbild",
            title: (m.studio === "story" ? "Story-Erinnerung " : "Zusatzbeitrag ") + fmt(u.date),
            hook: "Noch Plätze frei?",
            slides: [{ template: "ankuendigung", title: "Sei dabei", text: "Neue Menschen kennenlernen – entspannt und in kleiner Runde.", details: `${fmtLong(u.date)}\n${u.place}` }],
            caption: `Lust, neue Leute kennenzulernen?\n\nUnser nächstes Meetup: ${fmtLong(u.date)} – ${u.place}.\n\n${cta}`,
            hashtags: ["#Vivalink", "#Meetup", "#NeueLeuteKennenlernen"],
            meetupDate: u.date,
          }
        : { date: addDays(today(), 2), pillar: "tipps", type: "einzelbild", title: "Zusatzbeitrag: " + f.title.slice(0, 60), slides: [{ template: "cover", title: "", text: "" }], caption: "" },
      "massnahme",
      T,
    );
    p.measureTask = x.id;
    T.studio.posts.push(p);
    x.measure.postId = p.id;
  }
  return x;
}

/* ---------- Erfolgskontrolle ---------- */
function measureState(x, T = S) {
  const m = x.measure,
    now = metricNow(m.metric, T);
  const delta = m.baseline && now && now.date !== m.baseline.date ? now.value - m.baseline.value : null;
  return { now, delta };
}
function measureLine(x, T = S) {
  const m = x.measure;
  if (!m.metric) return "Ohne Kennzahl – Ergebnis bitte selbst einschätzen.";
  const mm = T.metrics.find((y) => y.key === m.metric),
    name = mm ? mm.name : m.metric;
  const { now, delta } = measureState(x, T);
  // Vergleich mit dem gleich langen Zeitraum vor der Maßnahme: zeigt, ob sich nur ein bestehender Trend fortsetzt
  let prior = "";
  if (delta != null && m.baseline && mm) {
    const span = Math.round((new Date(now.date + "T12:00") - new Date(m.baseline.date + "T12:00")) / 864e5);
    const before = valid(mm).filter((e) => e.date <= addDays(m.baseline.date, -span)).pop();
    if (span > 0 && before) {
      const pd = m.baseline.value - before.value;
      prior = ` · im gleichen Zeitraum davor ${pd > 0 ? "+" : ""}${num(pd)}`;
    }
  }
  return `${name}: vorher ${m.baseline ? num(m.baseline.value) + " (" + fmt(m.baseline.date) + ")" : "kein Wert"} · jetzt ${now ? num(now.value) + " (" + fmt(now.date) + ")" : "kein Wert"}${delta != null ? ` · Veränderung ${delta > 0 ? "+" : ""}${num(delta)}` : ""}${prior}`;
}
/* ab 2.65: Vorbewertung der Erfolgskontrolle aus den echten Messwerten (nur Vorschlag – festgehalten wird erst nach
   deiner Bestätigung). Regeln, deterministisch und ohne erfundene Werte:
   - ohne Kennzahl, ohne Richtung oder ohne neuen Messwert seit Beginn → „unklar“ (mit Grund);
   - Kennzahl unverändert oder in die falsche Richtung → „nicht wirksam“;
   - besser, aber höchstens so stark wie im gleich langen Zeitraum davor → „unklar“ (bestehender Trend setzt sich fort);
   - besser und stärker als davor (oder kein Vergleichszeitraum) → „wirksam“ – zeitlicher Zusammenhang, kein Beweis.
   sicher = es gibt einen Vergleichszeitraum und mindestens zwei Messwerte nach dem Start. */
function measureVorbewertung(x, T = S) {
  const m = x && x.measure;
  if (!m) return null;
  const R = (v, grund, sicher = false) => ({ v, grund, sicher });
  if (!m.metric) return R("unklar", "Ohne Kennzahl kann die App nichts messen – nur du kannst die Wirkung einschätzen.");
  const mm = T.metrics.find((y) => y.key === m.metric);
  if (!mm || !mm.dir || mm.dir === "neutral") return R("unklar", "Für diese Kennzahl ist nicht festgelegt, ob mehr oder weniger besser ist.");
  const { now, delta } = measureState(x, T);
  if (delta == null) return R("unklar", "Seit dem Start gibt es keinen neuen Messwert – trage einen aktuellen Wert ein.");
  const gut = mm.dir === "down" ? -delta : delta;
  const nachher = valid(mm).filter((e) => e.date > m.baseline.date && e.date <= now.date).length;
  const span = Math.round((new Date(now.date + "T12:00") - new Date(m.baseline.date + "T12:00")) / 864e5);
  const before = span > 0 ? valid(mm).filter((e) => e.date <= addDays(m.baseline.date, -span)).pop() : null;
  const gutVor = before ? (mm.dir === "down" ? -(m.baseline.value - before.value) : m.baseline.value - before.value) : null;
  const sicher = gutVor != null && nachher >= 2;
  const veraend = (delta > 0 ? "+" : "") + num(delta);
  if (gut <= 0) return R("nicht-wirksam", (delta === 0 ? "Unverändert" : "In die falsche Richtung (" + veraend + ")") + " seit dem Start.", sicher);
  if (gutVor != null && gutVor >= gut) return R("unklar", "Besser (" + veraend + "), aber im gleich langen Zeitraum davor ähnlich oder stärker – vermutlich setzt sich nur ein bestehender Trend fort.", sicher);
  return R("wirksam", "Besser (" + veraend + ")" + (gutVor != null ? " und stärker als im gleich langen Zeitraum davor" : ", ohne Vergleichszeitraum davor") + " – zeitlicher Zusammenhang, kein Beweis.", sicher);
}
const MV_NAME = { wirksam: "Ja", unklar: "Unklar", "nicht-wirksam": "Nein" };
function measureFindings(add, t) {
  for (const x of S.tasks.filter((y) => y.measure && !y.deleted && !y.measure.outcome && y.measure.checkAt <= t)) {
    const late = ago(x.measure.checkAt) >= 7; // eine Woche nach dem Prüftermin noch offen → dringlicher
    // ab 2.17: ohne Kennzahl kann die App nichts messen → ausdrückliche Erinnerung, selbst einzuschätzen
    if (!x.measure.metric) add("ms-" + x.id, "task", 2, "fakt", "Maßnahme selbst einschätzen: " + x.title, "Ohne Kennzahl kann die App die Wirkung nicht messen. Wie ist es aus deiner Sicht gelaufen? (Ja / Unklar / Nein)", ["Prüftermin " + fmt(x.measure.checkAt) + (late ? " – seit " + ago(x.measure.checkAt) + " Tagen offen" : ""), "Dein Ergebnis fließt als Erfahrung in künftige Empfehlungen ein."], "tasks");
    else add("ms-" + x.id, "task", late ? 2 : 1, "fakt", "Maßnahme auswerten: " + x.title, "Prüfe die Entwicklung und halte fest, ob die Maßnahme aus deiner Sicht gewirkt hat.", [measureLine(x), ((v) => "Vorbewertung der App: " + MV_NAME[v.v] + " – " + v.grund + (v.sicher ? "" : " (wenige Daten)"))(measureVorbewertung(x)), "Ein zeitlicher Zusammenhang ist kein Beweis für die Ursache."], "tasks");
  }
}
function finishMeasure(id, outcome, T = S) {
  const x = T.tasks.find((y) => y.id === id);
  if (!x || !x.measure) return false;
  const { now } = measureState(x, T);
  x.measure.outcome = outcome;
  x.measure.after = now;
  x.measure.evaluatedAt = today();
  x.done = true;
  x.doneAt = x.doneAt || Date.now();
  touch(x);
  const label = { wirksam: "wirksam (Einschätzung)", unklar: "unklar", "nicht-wirksam": "nicht wirksam (Einschätzung)" }[outcome] || outcome;
  // ab 2.17 als Erfahrung (nicht als Entscheidung des Gründers), verknüpft mit der Maßnahme (keine Dublette im Monatsrückblick)
  const n = { id: uid(), art: "erfahrung", measureId: x.id, cat: CATS.includes(x.area) ? x.area : "Ziele", title: ({ wirksam: "Hat gewirkt: ", "nicht-wirksam": "Hat nicht gewirkt: " }[outcome] || "Wirkung unklar: ") + x.title, text: `Anlass: ${x.measure.finding}. ${measureLine(x, T)}`, status: "estimate", date: today(), reason: "Maßnahmenkontrolle", result: "Ergebnis: " + label + ". Zeitlicher Zusammenhang, keine bewiesene Ursache.", private: false, active: true, createdAt: Date.now(), dev: T.dev };
  touch(n);
  T.memory.push(n);
  logEvent("info", "measure.done", outcome);
  return true;
}

/* ---------- Bausteine der Management-Übersicht ---------- */
function goalsHtml(inline = false) {
  const L = S.metrics.filter((m) => m.goal !== "" && m.goal != null && Number(m.goal) > 0 && cur(m));
  if (!L.length) return "";
  return `${inline ? '<h3 class="sec">Ziele</h3>' : "<h2>Ziele</h2>"}${L.map((m) => {
    const c = cur(m),
      g = Number(m.goal),
      pct = Math.max(0, Math.min(100, Math.round((c.value / g) * 100)));
    return `<div class="card" data-a="met" data-id="${esc(m.id)}"><div class="row sp"><b>${esc(m.name)}</b><span>${num(c.value)} / ${num(g)}</span></div><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div></div>`;
  }).join("")}`;
}
/* „Auf einen Blick“: eine Zeile kurzer Kennzahlen (ab 2.36 zusammengeführt; vorher zwei Reihen mit Überschneidungen) */
function statusHtml(openN, over, act) {
  const t = today();
  if (openN == null) {
    const o = liveTasks().filter((x) => !x.done);
    openN = o.length;
    over = o.filter((x) => x.due && x.due < t).length;
    act = S.memory.filter((m) => m.active);
  }
  const appr = S.studio ? livePosts().filter((p) => p.status === "entwurf" && p.date && p.date >= t && p.date <= addDays(t, 14)).length : 0;
  const tech = openConflicts().length + LOG.filter((e) => e.level === "error" && Date.now() - e.at < 7 * 864e5).length;
  const cell = (n, l, a, id, bad) => `<button class="stat" data-a="${a}" data-id="${id}"><b ${bad ? 'style="color:var(--bad)"' : ""}>${n}</b><span>${l}</span></button>`;
  return `<h2>Auf einen Blick</h2><div class="stats stats6">${cell(openN, "offen", "tab", "tasks")}${cell(over, "überfällig", "tab", "tasks", over > 0)}${cell(act.filter((m) => m.cat === "Entscheidung").length, "Entscheidungen", "tab", "memory")}${cell(appr, "Freigaben", "tab", "studio")}${cell(tech ? tech : "OK", "Technik", tech && openConflicts().length ? "konflikte" : "tab", "more", tech > 0)}${cell(act.length, "Wissen", "tab", "memory")}</div>`;
}
