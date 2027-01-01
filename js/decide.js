/* Strategische Entscheidungen (ab 2.31, Datenversion 7) – nur auf deinen Geräten (Synchronisierung Ende-zu-Ende verschlüsselt).
   Strukturierte Entscheidungsvorlage: Optionen × gewichtete Kriterien, Szenarien (vorsichtig/erwartet/gut) mit Finanzwirkung
   aus deinen Finanzdaten, Umkehrbarkeit, Risiken, Prüftermin und Trefferquote der eigenen Prognosen.
   Die App rechnet und empfiehlt; ENTSCHEIDEN tust nur du (Stufe 2 „dec.edit“). Keine Außenwirkung, keine KI-Pflicht,
   keine erfundenen Zahlen: Jede Zahl stammt aus deinen Eingaben oder aus „Mehr › Finanzen“. */
const DEC_MAX = 200;
const DEC_KRIT = 5,
  DEC_OPT = 4;
const DEC_STATUS = { offen: "offen", entschieden: "entschieden", verworfen: "verworfen" };
const DEC_UMKEHR = { 1: "leicht umkehrbar", 2: "mit Aufwand umkehrbar", 3: "kaum umkehrbar" };
const DEC_SZ = { v: "vorsichtig", e: "erwartet", g: "gut" };
const DEC_ERGEBNIS = { ja: "eingetreten", teilweise: "teilweise eingetreten", nein: "nicht eingetreten" };
const DEC_TOLERANZ = 0.15; // Prognose gilt als getroffen, wenn der Ist-Wert höchstens 15 % vom erwarteten Wert abweicht
let DEC_UI = { edit: null };

const decTxt = (x, n) =>
  String(x == null ? "" : x)
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[E-Mail entfernt]")
    .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b/g, "[IBAN entfernt]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
const decEuro = (x) => {
  const n = Number(x);
  return isFinite(n) && Math.abs(n) <= 1e8 ? Math.round(n * 100) / 100 : 0;
};
const decPkt = (x) => {
  const n = Math.round(Number(x));
  return n >= 1 && n <= 5 ? n : 3;
};

/* Eingangsprüfung (Backup, Synchronisierung, Formular) */
function cleanDec(r) {
  if (!r || typeof r !== "object" || !isId(r.id)) return null;
  const titel = decTxt(r.titel, 120);
  if (!titel) return null;
  const kriterien = (Array.isArray(r.kriterien) ? r.kriterien : [])
    .map((k) => ({ n: decTxt(k && k.n, 60), g: decPkt(k && k.g) }))
    .filter((k) => k.n)
    .slice(0, DEC_KRIT);
  const optionen = (Array.isArray(r.optionen) ? r.optionen : [])
    .filter((o) => o && decTxt(o.n, 80))
    .slice(0, DEC_OPT)
    .map((o) => ({
      n: decTxt(o.n, 80),
      p: kriterien.map((_, i) => decPkt(Array.isArray(o.p) ? o.p[i] : 3)),
      einmalig: Math.max(0, decEuro(o.einmalig)),
      monatlich: Math.max(0, decEuro(o.monatlich)),
      ertrag: { v: decEuro(o.ertrag && o.ertrag.v), e: decEuro(o.ertrag && o.ertrag.e), g: decEuro(o.ertrag && o.ertrag.g) },
      umkehr: DEC_UMKEHR[o.umkehr] ? Number(o.umkehr) : 2,
      risiko: decTxt(o.risiko, 200),
    }));
  const pr = r.prognose && typeof r.prognose === "object" ? r.prognose : {};
  const erw = Number(pr.erwartet);
  const prognose = { text: decTxt(pr.text, 200), kennzahl: typeof pr.kennzahl === "string" && /^[a-z0-9_]{1,40}$/.test(pr.kennzahl) ? pr.kennzahl : "", erwartet: pr.erwartet !== "" && pr.erwartet != null && isFinite(erw) ? erw : null, bis: optDate(pr.bis) };
  const er = r.ergebnis && typeof r.ergebnis === "object" && DEC_ERGEBNIS[r.ergebnis.wert] ? { wert: r.ergebnis.wert, notiz: decTxt(r.ergebnis.notiz, 300), at: optDate(r.ergebnis.at) } : null;
  const gewaehlt = Number.isInteger(r.gewaehlt) && r.gewaehlt >= 0 && r.gewaehlt < optionen.length ? r.gewaehlt : null;
  return {
    id: r.id,
    titel,
    frage: decTxt(r.frage, 300),
    status: DEC_STATUS[r.status] && !(r.status === "entschieden" && gewaehlt == null) ? r.status : "offen",
    kriterien,
    optionen,
    gewaehlt: r.status === "entschieden" ? gewaehlt : null,
    begruendung: decTxt(r.begruendung, 400),
    prognose,
    pruefAm: optDate(r.pruefAm),
    ergebnis: er,
    erstellt: optDate(r.erstellt) || today(),
    entschiedenAm: optDate(r.entschiedenAm),
    deleted: !!r.deleted,
    updatedAt: optNum(r.updatedAt) || 0,
    revs: revList(r.revs),
  };
}
const decLive = (T = S) => (Array.isArray(T.dec) ? T.dec : []).filter((d) => !d.deleted);

/* Finanzbasis aus „Mehr › Finanzen“ (nur wenn vorhanden) */
function decFinBasis(T = S, t = today()) {
  if (typeof finLive !== "function" || !finLive(T).length) return null;
  const c = finCalc(T, t);
  if (c.stand == null) return { stand: null, burn: null, ergebnis: c.ergebnis3 };
  return { stand: c.stand, burn: c.burn, ergebnis: c.ergebnis3 };
}

/* Auswertung einer Option: gewichtete Punktzahl (0–100) und Szenarien mit Finanzwirkung */
function decOption(d, o, fin) {
  const gw = d.kriterien.reduce((s, k) => s + k.g, 0);
  const score = gw ? Math.round((d.kriterien.reduce((s, k, i) => s + k.g * o.p[i], 0) / (gw * 5)) * 100) : null;
  const sz = {};
  for (const k of Object.keys(DEC_SZ)) {
    const delta = Math.round((o.ertrag[k] - o.monatlich) * 100) / 100; // Veränderung des Monatsergebnisses
    const jahr = Math.round((12 * delta - o.einmalig) * 100) / 100;
    const amort = o.einmalig > 0 ? (delta > 0 ? Math.round((o.einmalig / delta) * 10) / 10 : null) : 0;
    let reich = null;
    if (fin && fin.stand != null) {
      // fin.burn ist das durchschnittliche Monatsergebnis aus „Finanzen“ (negativ = Abfluss), wie bei der dortigen Reichweite
      const netto = (fin.burn || 0) + delta;
      const rest = fin.stand - o.einmalig;
      reich = rest < 0 ? 0 : netto < 0 ? Math.round((rest / -netto) * 10) / 10 : Infinity;
    }
    sz[k] = { delta, jahr, amort, reich };
  }
  const warn = [];
  if (fin && fin.stand != null && o.einmalig > fin.stand) warn.push("Einmalige Kosten übersteigen den Kontostand");
  else if (sz.v.reich != null && sz.v.reich < 3) warn.push("Im vorsichtigen Szenario reicht die Liquidität nur noch etwa " + (sz.v.reich === 0 ? "0" : String(sz.v.reich).replace(".", ",")) + " Monate");
  if (o.umkehr === 3 && (sz.v.jahr < 0 || (sz.v.reich != null && sz.v.reich < 6))) warn.push("Kaum umkehrbar bei negativem oder knappem vorsichtigen Szenario – erst klein testen");
  if (sz.v.delta < 0 && sz.e.delta <= 0) warn.push("Auch im erwarteten Szenario keine Verbesserung des Monatsergebnisses");
  return { score, sz, warn, hart: warn.length > 0 && (warn[0].startsWith("Einmalige") || warn[0].startsWith("Im vorsichtigen")) };
}

/* Empfehlung (Einschätzung, nie Entscheidung): beste Punktzahl unter Optionen ohne harte Warnung; bei Gleichstand die besser umkehrbare */
function decAnalyse(d, T = S, t = today()) {
  const fin = decFinBasis(T, t);
  const A = d.optionen.map((o, i) => ({ i, o, ...decOption(d, o, fin) }));
  const fehlt = [];
  if (d.optionen.length < 2) fehlt.push("mindestens zwei Optionen (auch „nichts ändern“ ist eine Option)");
  if (!d.kriterien.length) fehlt.push("mindestens ein Kriterium mit Gewicht");
  if (!fin) fehlt.push("Finanzdaten (Mehr › Finanzen) – ohne sie keine Aussage zur Liquidität");
  else if (fin.stand == null) fehlt.push("Kontostand in „Mehr › Finanzen“ – ohne ihn keine Reichweite");
  if (!d.pruefAm) fehlt.push("Prüftermin für die Wirkungskontrolle");
  // ab 2.46 (§17): vollständige Vorlage = Optionen, Risiken, Quellen mit Aktualität, Empfehlung, fehlende Angaben
  if (d.optionen.length >= 2 && !d.optionen.some((o) => o.risiko)) fehlt.push("Risiko je Option (mindestens bei einer Option angeben)");
  const q = decQuelle(d);
  if (q && !q.frisch) fehlt.push("aktuelle Quelle – die vorhandene Recherche ist älter als 30 Tage (Stand " + new Date(q.at).toLocaleDateString("de-DE") + ")");
  let empf = null;
  if (d.optionen.length >= 2 && d.kriterien.length) {
    const kand = A.filter((a) => !a.hart);
    const pool = kand.length ? kand : [];
    pool.sort((a, b) => b.score - a.score || a.o.umkehr - b.o.umkehr || b.sz.e.jahr - a.sz.e.jahr);
    if (pool.length) {
      const best = pool[0],
        zweit = pool[1];
      const knapp = zweit && best.score - zweit.score < 5;
      const gruende = [`höchste gewichtete Bewertung (${best.score} von 100)`];
      if (knapp) gruende.push(`nur knapp vor „${zweit.o.n}“ (${zweit.score}) – hier entscheidet dein Urteil`);
      gruende.push(`erwartet ${best.sz.e.delta >= 0 ? "+" : ""}${eur(best.sz.e.delta)} je Monat, im ersten Jahr ${eur(best.sz.e.jahr)}`);
      gruende.push(DEC_UMKEHR[best.o.umkehr]);
      empf = { i: best.i, n: best.o.n, knapp: !!knapp, gruende, ausgeschlossen: A.filter((a) => a.hart).map((a) => a.o.n) };
    } else empf = { i: null, n: null, knapp: false, gruende: ["Jede Option verletzt die Liquiditätsgrenze im vorsichtigen Szenario – Optionen verkleinern oder Finanzierung klären"], ausgeschlossen: A.map((a) => a.o.n) };
  }
  return { fin, optionen: A, empf, fehlt };
}

/* Prognose prüfen: Kennzahlwert zum Stichtag (erster bestätigter Wert ab „bis“) gegen erwarteten Wert */
function decPrognoseIst(d, T = S, t = today()) {
  const p = d.prognose;
  if (!p || !p.kennzahl || p.erwartet == null || !p.bis || p.bis > t) return null;
  const m = (T.metrics || []).find((x) => x.key === p.kennzahl);
  if (!m) return null;
  const e = (m.entries || []).filter((x) => !x.deleted && x.status !== "old" && x.status !== "estimate" && x.date && x.date >= p.bis && (typeof verified !== "function" || verified(x))).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!e) return { offen: true };
  const ist = Number(e.value),
    tol = Math.max(1, Math.abs(p.erwartet) * DEC_TOLERANZ);
  return { ist, datum: e.date, treffer: Math.abs(ist - p.erwartet) <= tol };
}

/* Trefferquote eigener Prognosen: messbare Prognosen (Kennzahl) und vom Gründer bewertete Ergebnisse */
function decTrefferquote(T = S, t = today()) {
  let n = 0,
    pkt = 0;
  const L = [];
  for (const d of decLive(T).filter((x) => x.status === "entschieden")) {
    const ist = decPrognoseIst(d, T, t);
    if (ist && !ist.offen) {
      n++;
      pkt += ist.treffer ? 1 : 0;
      L.push({ id: d.id, titel: d.titel, art: "kennzahl", treffer: ist.treffer });
    } else if (d.ergebnis) {
      n++;
      pkt += d.ergebnis.wert === "ja" ? 1 : d.ergebnis.wert === "teilweise" ? 0.5 : 0;
      L.push({ id: d.id, titel: d.titel, art: "bewertung", treffer: d.ergebnis.wert });
    }
  }
  return { n, quote: n ? Math.round((pkt / n) * 100) : null, L };
}

/* Befunde für Startseite und „Heute zu tun“ */
function decFindings(add, T = S, t = today()) {
  const L = decLive(T);
  if (!L.length) return;
  const gemessen = (d) => {
    const x = decPrognoseIst(d, T, t);
    return !!(x && !x.offen);
  };
  const faellig = L.filter((d) => d.status === "entschieden" && d.pruefAm && d.pruefAm <= t && !d.ergebnis && !gemessen(d));
  if (faellig.length) add("dec-pruef", "dec", 2, "fakt", pl(faellig.length, "Entscheidung", "Entscheidungen") + " auswerten", "Prüftermin erreicht: festhalten, ob die Erwartung eingetreten ist (Mehr › Entscheidungen).", faellig.slice(0, 3).map((d) => d.titel + ": Prüftermin " + fmt(d.pruefAm)), "more");
  const alt = L.filter((d) => d.status === "offen" && ago(d.erstellt) > 14);
  if (alt.length) add("dec-offen", "dec", 1, "fakt", pl(alt.length, "Entscheidung", "Entscheidungen") + " seit über 2 Wochen offen", "Entscheiden, verwerfen oder fehlende Angaben ergänzen (Mehr › Entscheidungen).", alt.slice(0, 3).map((d) => d.titel + " (seit " + fmt(d.erstellt) + ")"), "more");
  const q = decTrefferquote(T, t);
  if (q.n >= 3 && q.quote < 50) add("dec-quote", "dec", 2, "einschaetzung", "Trefferquote deiner Prognosen: " + q.quote + " %", "Erwartungen vorsichtiger ansetzen oder kleiner testen, bevor du dich festlegst.", [q.n + " ausgewertete Entscheidungen."], "more");
}

/* Zusammenfassung für die KI: Titel, Status, Punkte und Szenario-Summen – keine Notizen, keine Begründungstexte */
function decSummary(T = S, t = today()) {
  const L = decLive(T).filter((d) => d.status === "offen").slice(0, 5);
  if (!L.length) return "";
  const out = ["Offene Entscheidungen (Bewertung durch die App, Entscheidung beim Gründer):"];
  for (const d of L) {
    const a = decAnalyse(d, T, t);
    const rd = (x) => (typeof redact === "function" ? redact(x) : x);
    out.push("- " + rd(d.titel) + ": " + a.optionen.map((x) => `${rd(x.o.n)} ${x.score ?? "–"}/100, erwartet ${eur(x.sz.e.delta)}/Monat${x.warn.length ? " (Warnung)" : ""}`).join("; ") + (a.empf && a.empf.n ? " → Empfehlung " + rd(a.empf.n) : ""));
  }
  const q = decTrefferquote(T, t);
  if (q.n) out.push("Trefferquote eigener Prognosen: " + q.quote + " % (" + q.n + " ausgewertet)");
  return out.join("\n");
}

/* ---------- Oberfläche ---------- */
const decReich = (r) => (r == null ? "–" : r === Infinity ? "kein Abfluss" : String(r).replace(".", ",") + " Mon.");
function decSheet() {
  const L = decLive()
    .slice()
    .sort((a, b) => (a.status === "offen" ? 0 : 1) - (b.status === "offen" ? 0 : 1) || b.updatedAt - a.updatedAt);
  const q = decTrefferquote();
  const item = (d) => {
    const a = decAnalyse(d);
    const st = d.status === "entschieden" ? "✅ entschieden: " + esc(d.optionen[d.gewaehlt] ? d.optionen[d.gewaehlt].n : "") : d.status === "verworfen" ? "verworfen" : a.empf && a.empf.n ? "offen · Empfehlung: " + esc(a.empf.n) : "offen";
    return `<div class="card decitem" data-dec="${esc(d.id)}"><div><b>${esc(d.titel)}</b><div class="mut">${st}${d.pruefAm ? " · Prüftermin " + fmt(d.pruefAm) : ""}${d.ergebnis ? " · " + DEC_ERGEBNIS[d.ergebnis.wert] : ""}</div></div><button data-a="decOpen" data-id="${esc(d.id)}">Öffnen</button></div>`;
  };
  sheet(`<h1>Entscheidungen</h1><p class="mut">Strukturierte Vorlage: Optionen nach deinen Kriterien bewerten, Szenarien mit Finanzwirkung, Umkehrbarkeit und Prüftermin. Die App empfiehlt – entscheiden tust du. Nur auf deinen Geräten.</p>
<div class="row"><button class="p" data-a="decNew">+ Neue Entscheidung</button></div>
<div class="card" id="decQuote"><b>Trefferquote deiner Prognosen</b><div class="mut">${q.n ? q.quote + " % aus " + q.n + " ausgewerteten Entscheidungen" : "Noch keine ausgewertete Entscheidung – sie entsteht mit dem ersten Prüftermin."}</div></div>
${L.length ? L.map(item).join("") : '<p class="mut" id="decEmpty">Noch keine Entscheidung erfasst. Beispiel: „Zweites Meetup-Format starten?“ mit den Optionen „ja, ab Februar“ und „nein, erst Auslastung steigern“.</p>'}
<div class="row"><button data-a="close">Schließen</button></div>`);
}
/* ab 2.45: passende Claude-Recherche fließt sichtbar in die Vorlage ein (nur Anzeige – die Vorlage selbst änderst nur du) */
/* ab 2.46: Quelle zur Vorlage (Claude-Recherche) mit Aktualität – oder null, wenn es keine gibt */
/* ab 2.64: auch Preis-, Kosten- und Finanzentscheidungen → Wirtschaftslage (eigene Datenrecherche: Eurostat, EZB) */
function decWissenArt(d) {
  const t = (d.titel || "") + " " + (d.frage || "");
  if (/^Ort für das Meetup/i.test(d.titel || "")) return "ort";
  if (/nutzer|markteinf|startregion|registrier/i.test(t)) return "nutzer";
  if (/preis|kosten|budget|finanz|ticket|geb[üu]hr|miete|zins|kredit|investition|ausgabe/i.test(t)) return "finanz";
  return null;
}
function decQuelle(d) {
  if (typeof wissenFuer !== "function") return null;
  const art = decWissenArt(d);
  return art ? wissenFuer(art).ergebnisse[0] || null : null;
}
function decWissenHtml(d) {
  if (typeof wissenFuer !== "function" || typeof wissenInhalt !== "function") return "";
  const art = decWissenArt(d);
  const e = art ? wissenFuer(art).ergebnisse[0] : null;
  return e ? `<details class="card" id="decWissen" open><summary><b>${typeof wissenHerkunft === "function" ? wissenHerkunft(e) : "Recherche"}: ${esc(WISSEN_NAME[e.art] || e.art)}${e.region ? " · " + esc(e.region) : ""}</b></summary>${wissenInhalt(e)}</details>` : "";
}
function decDetail(d) {
  DEC_UI.edit = d.id;
  const a = decAnalyse(d);
  const fin = a.fin;
  const opt = a.optionen
    .map(
      (x) => `<div class="card decopt ${a.empf && a.empf.i === x.i ? "rec" : ""}" id="decOpt${x.i}"><div class="row sp"><b>${esc(x.o.n)}</b><span>${x.score == null ? "–" : x.score + "/100"}</span></div>
<div class="tblwrap"><table class="fintbl"><tr><th>Szenario</th><th>Monat</th><th>1. Jahr</th><th>Reichweite</th></tr>${Object.entries(DEC_SZ)
        .map(([k, n]) => `<tr><td>${n}</td><td class="${x.sz[k].delta < 0 ? "neg" : ""}">${eur(x.sz[k].delta)}</td><td class="${x.sz[k].jahr < 0 ? "neg" : ""}">${eur(x.sz[k].jahr)}</td><td>${decReich(x.sz[k].reich)}</td></tr>`)
        .join("")}</table></div>
<div class="mut">Einmalig ${eur(x.o.einmalig)} · laufend ${eur(x.o.monatlich)}/Monat${x.sz.e.amort ? " · amortisiert nach etwa " + String(x.sz.e.amort).replace(".", ",") + " Monaten (erwartet)" : ""} · ${DEC_UMKEHR[x.o.umkehr]}${x.o.risiko ? " · Risiko: " + esc(x.o.risiko) : ""}</div>
${x.warn.map((w) => `<div class="rec warn">⚠️ ${esc(w)}</div>`).join("")}</div>`,
    )
    .join("");
  const empf = a.empf ? `<div class="card" id="decEmpf"><b>${a.empf.n ? "Empfehlung (Einschätzung): " + esc(a.empf.n) : "Keine Empfehlung möglich"}</b>${a.empf.gruende.map((g) => `<div class="mut">• ${esc(g)}</div>`).join("")}${a.empf.ausgeschlossen.length && a.empf.n ? `<div class="mut">Ausgeschlossen wegen Liquidität: ${a.empf.ausgeschlossen.map(esc).join(", ")}</div>` : ""}<div class="mut">Die Bewertung folgt deinen Kriterien und Zahlen; die Entscheidung triffst du.</div></div>` : "";
  const fehlt = a.fehlt.length ? `<div class="card rec warn" id="decFehlt"><b>Für eine belastbare Vorlage fehlt noch</b>${a.fehlt.map((f) => `<div class="mut">• ${esc(f)}</div>`).join("")}</div>` : "";
  const ist = decPrognoseIst(d);
  const prog = d.prognose.text || d.prognose.kennzahl ? `<div class="mut" id="decProg">Prognose: ${esc(d.prognose.text)}${d.prognose.kennzahl ? ` · ${esc(((S.metrics || []).find((m) => m.key === d.prognose.kennzahl) || {}).name || d.prognose.kennzahl)} erwartet ${d.prognose.erwartet ?? "–"} bis ${d.prognose.bis ? fmt(d.prognose.bis) : "–"}` : ""}${ist && !ist.offen ? ` · Ist ${ist.ist} (${fmt(ist.datum)}): ${ist.treffer ? "✅ getroffen" : "❌ verfehlt"}` : ""}</div>` : "";
  const finInfo = fin && fin.stand != null ? `Basis: Kontostand ${eur(fin.stand)}, Monatsergebnis Ø ${eur(fin.burn)} (aus Mehr › Finanzen).` : "Ohne Kontostand keine Reichweite.";
  const aktion =
    d.status === "offen"
      ? `<label>Gewählte Option<select id="decWahl">${d.optionen.map((o, i) => `<option value="${i}" ${a.empf && a.empf.i === i ? "selected" : ""}>${esc(o.n)}</option>`).join("")}</select></label><label>Begründung (optional)<input id="decBegr" maxlength="400"></label><div class="row"><button class="p" data-a="decEntscheid" ${d.optionen.length ? "" : "disabled"}>Entscheidung festhalten</button><button data-a="decVerwerfen">Verwerfen</button></div>`
      : d.status === "entschieden" && !d.ergebnis
        ? `<label>Wirkung zum Prüftermin<select id="decErg">${Object.entries(DEC_ERGEBNIS)
            .map(([k, v]) => `<option value="${k}">${v}</option>`)
            .join("")}</select></label><label>Notiz (optional)<input id="decErgNotiz" maxlength="300"></label><div class="row"><button class="p" data-a="decAuswerten">Auswertung speichern</button></div>`
        : "";
  sheet(`<h1>${esc(d.titel)}</h1>${d.frage ? `<p>${esc(d.frage)}</p>` : ""}<p class="mut">Kriterien: ${d.kriterien.map((k) => esc(k.n) + " (Gewicht " + k.g + ")").join(", ") || "–"} · ${finInfo}</p>
${fehlt}${empf}${decWissenHtml(d)}${opt}${prog}${d.begruendung ? `<p class="mut">Begründung: ${esc(d.begruendung)}</p>` : ""}${aktion}
<div class="row"><button data-a="decEdit" data-id="${esc(d.id)}">Bearbeiten</button><button data-a="decDel">Löschen</button><button data-a="decBack">Zurück</button></div>`);
}
function decForm(d) {
  DEC_UI.edit = d.id || null;
  const K = Array.from({ length: DEC_KRIT }, (_, i) => d.kriterien[i] || { n: "", g: 3 });
  const O = Array.from({ length: DEC_OPT }, (_, i) => d.optionen[i] || { n: "", p: [], einmalig: 0, monatlich: 0, ertrag: { v: 0, e: 0, g: 0 }, umkehr: 2, risiko: "" });
  const sel = (id, v, lab) => `<select id="${id}" aria-label="${esc(lab)}">${[1, 2, 3, 4, 5].map((n) => `<option ${n === v ? "selected" : ""}>${n}</option>`).join("")}</select>`;
  const num = (id, v, lab) => `<label>${lab}<input id="${id}" inputmode="decimal" autocomplete="off" value="${v ? String(v).replace(".", ",") : ""}"></label>`;
  const metr = (S.metrics || []).map((m) => `<option value="${esc(m.key)}" ${m.key === d.prognose.kennzahl ? "selected" : ""}>${esc(m.name)}</option>`).join("");
  sheet(`<h1>${d.id ? "Entscheidung bearbeiten" : "Neue Entscheidung"}</h1>
<label>Titel<input id="decTitel" maxlength="120" value="${esc(d.titel || "")}"></label>
<label>Frage oder Ziel (optional)<input id="decFrage" maxlength="300" value="${esc(d.frage || "")}"></label>
<h2>Kriterien und Gewicht (1 = unwichtig, 5 = sehr wichtig)</h2>${K.map((k, i) => `<div class="row deckrit"><input id="decK${i}" maxlength="60" placeholder="Kriterium ${i + 1}" aria-label="Kriterium ${i + 1}" value="${esc(k.n)}">${sel("decKG" + i, k.g, "Gewicht " + (i + 1))}</div>`).join("")}
${O.map(
  (o, j) => `<h2>Option ${j + 1}${j > 1 ? " (optional)" : ""}</h2><label>Name<input id="decO${j}" maxlength="80" value="${esc(o.n)}"></label>
<div class="mut">Bewertung je Kriterium (1 schlecht – 5 sehr gut)</div><div class="row decpkt">${K.map((k, i) => `<label>${esc(k.n || "Kriterium " + (i + 1))}${sel(`decP${j}_${i}`, o.p[i] || 3, "Bewertung")}</label>`).join("")}</div>
${num(`decE${j}`, o.einmalig, "Einmalige Kosten in €")}${num(`decM${j}`, o.monatlich, "Laufende Kosten in € je Monat")}
<div class="mut">Mehr-Einnahmen in € je Monat</div><div class="row decsz">${num(`decRv${j}`, o.ertrag.v, "vorsichtig")}${num(`decRe${j}`, o.ertrag.e, "erwartet")}${num(`decRg${j}`, o.ertrag.g, "gut")}</div>
<label>Umkehrbarkeit<select id="decU${j}">${Object.entries(DEC_UMKEHR)
    .map(([k, v]) => `<option value="${k}" ${Number(k) === o.umkehr ? "selected" : ""}>${v}</option>`)
    .join("")}</select></label><label>Größtes Risiko (optional)<input id="decR${j}" maxlength="200" value="${esc(o.risiko)}"></label>`,
).join("")}
<h2>Prognose und Prüftermin</h2><label>Was erwartest du? (optional)<input id="decPT" maxlength="200" value="${esc(d.prognose.text || "")}"></label>
<label>Messbar an Kennzahl (optional)<select id="decPK"><option value="">– keine –</option>${metr}</select></label>
<div class="row decsz">${num("decPE", d.prognose.erwartet, "Erwarteter Wert")}<label>bis<input id="decPB" type="date" value="${esc(d.prognose.bis || "")}"></label></div>
<label>Prüftermin<input id="decPA" type="date" value="${esc(d.pruefAm || "")}"></label>
<div class="row"><button class="p" data-a="decSave">Speichern</button><button data-a="decBack">Abbrechen</button></div>`);
}
function decFromForm(old) {
  const n = (id) => {
    const v = typeof finNum === "function" ? finNum(val(id)) : Number(val(id));
    return isFinite(v) ? v : 0;
  };
  const kriterien = [],
    idx = [];
  for (let i = 0; i < DEC_KRIT; i++) {
    const k = val("decK" + i).trim();
    if (k) kriterien.push({ n: k, g: Number(val("decKG" + i)) }), idx.push(i);
  }
  const optionen = [];
  for (let j = 0; j < DEC_OPT; j++) {
    const name = val("decO" + j).trim();
    if (!name) continue;
    optionen.push({ n: name, p: idx.map((i) => Number(val(`decP${j}_${i}`))), einmalig: n("decE" + j), monatlich: n("decM" + j), ertrag: { v: n("decRv" + j), e: n("decRe" + j), g: n("decRg" + j) }, umkehr: Number(val("decU" + j)), risiko: val("decR" + j) });
  }
  const pe = val("decPE").trim();
  return { ...(old || {}), titel: val("decTitel"), frage: val("decFrage"), kriterien, optionen, prognose: { text: val("decPT"), kennzahl: val("decPK"), erwartet: pe === "" ? null : n("decPE"), bis: val("decPB") }, pruefAm: val("decPA") };
}
async function decAction(a, id, b) {
  const cur = () => decLive().find((x) => x.id === DEC_UI.edit);
  if (a === "dec" || a === "decBack") return (DEC_UI = { edit: null }), decSheet();
  if (a === "decNew") return decForm({ kriterien: [], optionen: [], prognose: {} });
  if (a === "decOpen") {
    const d = decLive().find((x) => x.id === id);
    return d ? decDetail(d) : decSheet();
  }
  if (a === "decEdit") {
    const d = decLive().find((x) => x.id === id);
    return d ? decForm(d) : decSheet();
  }
  const speichern = async (fn, detail) => {
    const r = await act("dec.edit", "gruender", () => {
      if (!Array.isArray(S.dec)) S.dec = [];
      const res = fn();
      return res && res.ok === false ? res : { ok: true, detail };
    });
    if (!r || r.ok === false) return toast((r && r.error) || "Nicht gespeichert"), false;
    await save();
    render();
    return true;
  };
  if (a === "decSave") {
    const old = cur();
    if (!val("decTitel").trim()) return toast("Bitte einen Titel eingeben");
    if (!old && decLive().length >= DEC_MAX) return toast("Höchstens " + DEC_MAX + " Entscheidungen – bitte ältere löschen");
    let neu = null;
    const ok = await speichern(() => {
      const o = cleanDec({ ...decFromForm(old), id: (old && old.id) || "de-" + uid(), erstellt: (old && old.erstellt) || today() });
      if (!o) return { ok: false, error: "Ungültige Angaben" };
      touch(o);
      if (old) Object.assign(old, o);
      else S.dec.push(o);
      neu = o;
    }, old ? "Entscheidung geändert" : "Entscheidung angelegt");
    if (ok) toast("Gespeichert"), decDetail(old || neu);
    return;
  }
  const d = cur();
  if (!d) return decSheet();
  if (a === "decEntscheid") {
    const i = Number(val("decWahl"));
    if (!(i >= 0 && i < d.optionen.length)) return toast("Bitte eine Option wählen");
    const ok = await speichern(() => {
      Object.assign(d, cleanDec({ ...d, status: "entschieden", gewaehlt: i, begruendung: val("decBegr"), entschiedenAm: today() }));
      touch(d);
    }, "Entscheidung festgehalten: " + d.optionen[i].n);
    if (ok)
      toast("Entscheidung festgehalten" + (d.pruefAm ? " – Prüftermin " + fmt(d.pruefAm) : "")), decDetail(d);
    return;
  }
  if (a === "decVerwerfen") {
    if (await speichern(() => (Object.assign(d, cleanDec({ ...d, status: "verworfen" })), touch(d)), "Entscheidung verworfen")) decDetail(d);
    return;
  }
  if (a === "decAuswerten") {
    if (await speichern(() => (Object.assign(d, cleanDec({ ...d, ergebnis: { wert: val("decErg"), notiz: val("decErgNotiz"), at: today() } })), touch(d)), "Entscheidung ausgewertet")) toast("Auswertung gespeichert"), decDetail(d);
    return;
  }
  if (a === "decDel") {
    if (await speichern(() => ((d.deleted = true), touch(d)), "Entscheidung gelöscht")) toast("Gelöscht");
    return decSheet();
  }
}
