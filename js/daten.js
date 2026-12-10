/* Daten aus Stripe und der Besucherstatistik der Webseite (ab 2.34, über den Hintergrund-Agenten ab 1.5.0).
   Der Agent fragt nur lesend ab und liefert nur Summen (POST /v1/agent/daten). Die App
   - zeigt Stripe-Monatssummen im Monatsabschluss als ABGLEICH (fließen nie automatisch in Finanzsummen ein –
     Schutz vor doppelter Erfassung); Übernahme nur auf Wunsch, einmalig je Monat (feste Kennung „fi-stripe-<Monat>-…“),
     nur für abgeschlossene, vollständige Monate und nie aus dem Testmodus;
   - trennt fachlich: Umsätze (brutto), Gebühren, Erstattungen, Netto, Auszahlungen (Umbuchung aufs Bankkonto, kein
     Ertrag), Guthaben verfügbar und ausstehend;
   - übernimmt Besuche je abgeschlossener Woche (Mo–So, alle 7 Tage vorhanden) in die Kennzahl „Website-Besucher“;
   - kennzeichnet fehlende, unvollständige und veraltete Daten und erkennt Auffälligkeiten (ohne Ursachen zu erfinden).
   Abruf höchstens alle 30 Minuten (und nur, wenn der Agent 1.5.0 oder neuer ist); offline gilt der letzte Stand. */
const AGD_ABSTAND = 30 * 60e3;
const STRIPE_VERALTET_MS = 26 * 3600e3; // Agent ruft alle 6 Std. ab; mehr als 26 Std. ohne Abruf = veraltet
const WEB_VERALTET_TAGE = 3; // letzter vollständiger Tag älter als 3 Tage = veraltet
const WEB_SRC = "cloudflare-web-analytics";
let AGD = { d: null, at: 0, error: null };

const agdUnterstuetzt = (v) => {
  const [a, b] = String(v || "0.0").split(".").map(Number);
  return a > 1 || (a === 1 && b >= 5);
};
async function agentDatenCache() {
  if (AGD.d) return AGD.d;
  const c = await kvGet("agent-daten").catch(() => null);
  if (c && c.d) AGD = { ...AGD, d: c.d, at: c.at || 0 };
  return AGD.d;
}
async function agentDatenLaden(force = false, now = Date.now()) {
  await agentDatenCache();
  if (typeof agentUrl !== "function" || !agentUrl() || !AGENT.status || !agdUnterstuetzt(AGENT.status.version)) return AGD.d;
  if (!force && AGD.at && now - AGD.at < AGD_ABSTAND) return AGD.d; // keine unnötigen Abrufe
  try {
    const d = await agentCall("daten");
    AGD = { d, at: now, error: null };
    await kvPut("agent-daten", { d, at: now }).catch(() => {});
    const n = webKpiUebernehmen(d);
    if (n) await save();
  } catch (e) {
    AGD.error = e.message;
  }
  return AGD.d;
}

/* ---------- Stripe ---------- */
function stripeMonatInfo(m, d = AGD.d, now = Date.now()) {
  const s = d && d.stripe;
  if (!s) return null;
  const finde = (mm) => (s.monate || []).find((x) => x.monat === mm);
  const x = finde(m),
    p = finde(ymAdd(m, -1));
  const e = (o) => (o && o.summen && o.summen.eur ? o.summen.eur : null);
  // ab 2.36: erfolgreicher, vollständiger Abruf ohne jede Buchung = bestätigt 0 € (Stripe liefert dann keine Summen);
  // Monate außerhalb des abgefragten Zeitraums oder noch nicht abgerufene Monate gelten NICHT als 0 €.
  const leer = !!(x && x.vollstaendig !== false && (!x.summen || !Object.keys(x.summen).length));
  const ab = (s.monate || []).map((y) => y.monat).sort();
  return {
    monat: m,
    vorhanden: !!x,
    leer,
    ausserhalb: !x && !!ab.length && m < ab[0],
    test: !!(x ? x.test : s.test),
    final: !!(x && x.final),
    vollstaendig: x ? x.vollstaendig !== false : null,
    at: x ? x.at : null,
    veraltet: !!(x && !x.final && now - x.at > STRIPE_VERALTET_MS),
    eur: leer ? { eingaenge: 0, gebuehren: 0, erstattungen: 0, auszahlungen: 0, sonstiges: 0, netto: 0, anzahl: 0 } : e(x),
    prev: e(p),
    andere: x && x.summen ? Object.keys(x.summen).filter((c) => c !== "eur") : [],
    guthaben: s.guthaben || null,
    fehler: s.fehler || null,
    fehlerArt: s.fehlerArt || null,
    gesperrt: !!s.gesperrt,
    wartet: s.aktiv === false, // ab 2.34: Schlüssel hinterlegt, Abruf erst nach Berechtigungsprüfung und Aktivierung
    ersterAbruf: s.aktiv === true && !(s.monate || []).length && !s.fehler && !s.gesperrt, // ab 2.34.1: aktiviert, erster Abruf steht aus
    pruefung: s.pruefung || null,
  };
}
const stripeIdPrefix = (m) => "fi-stripe-" + m + "-";
const stripeImportiert = (m, T = S) => finLive(T).some((r) => String(r.id).startsWith(stripeIdPrefix(m)));
/* Bereits von Hand erfasste Einnahmen im Monat (ohne Stripe-Übernahme) – Hinweis auf mögliche Doppelerfassung */
function einnahmenErfasst(m, T = S) {
  const von = m + "-01",
    bis = monatsEnde(m);
  let s = 0;
  for (const r of finLive(T)) if (r.art === "einnahme" && !r.plan && !String(r.id).startsWith("fi-stripe-")) s += finDates(r, von, bis).length * r.betrag;
  return Math.round(s * 100) / 100;
}
function stripeImportPruefung(m, T = S, d = AGD.d) {
  const i = stripeMonatInfo(m, d);
  if (!i || !i.vorhanden || !i.eur) return { ok: false, why: "Keine Stripe-Daten für diesen Monat" };
  if (i.leer) return { ok: false, why: "Keine Buchungen in diesem Monat – nichts zu übernehmen" };
  if (i.test) return { ok: false, why: "Testmodus – keine echten Umsätze, Übernahme nicht möglich" };
  if (!i.final) return { ok: false, why: "Monat noch nicht abgeschlossen" };
  if (!i.vollstaendig) return { ok: false, why: "Daten unvollständig (zu viele Buchungen für einen Abruf)" };
  if (stripeImportiert(m, T)) return { ok: false, why: "Bereits übernommen" };
  return { ok: true, info: i };
}
function stripeImportPosten(m, i) {
  const datum = monatsEnde(m),
    n = ymName(m);
  const p = [];
  if (i.eur.eingaenge > 0) p.push({ id: stripeIdPrefix(m) + "ein", art: "einnahme", betrag: i.eur.eingaenge, datum, kat: "Sonstige Einnahmen", text: "Stripe-Umsätze " + n + " (brutto, Summe)" });
  if (i.eur.gebuehren > 0) p.push({ id: stripeIdPrefix(m) + "geb", art: "ausgabe", betrag: i.eur.gebuehren, datum, kat: "Zahlungsgebühren", text: "Stripe-Gebühren " + n + " (Summe)" });
  if (i.eur.erstattungen > 0) p.push({ id: stripeIdPrefix(m) + "ers", art: "ausgabe", betrag: i.eur.erstattungen, datum, kat: "Sonstige Ausgaben", text: "Stripe-Erstattungen " + n + " (Summe)" });
  return p.map((x) => cleanFin({ ...x, quelle: "stripe", updatedAt: Date.now() })).filter(Boolean);
}
const agdPct = (a, b) => (b ? Math.round(((a - b) / Math.abs(b)) * 100) : null);
const agdPctTxt = (p) => (p == null ? "" : " (" + (p > 0 ? "+" : "") + p + " %)");
function stripeMabHtml(m) {
  const i = stripeMonatInfo(m);
  if (!i) return "";
  const z = (x) => (x == null ? "–" : eur(x));
  const st = i.at ? new Date(i.at).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
  const kopf = `<h2>Stripe (nur lesend)</h2>`;
  if (!i.vorhanden || !i.eur)
    return kopf + `<div class="card" id="mabStripe"><p class="mut" id="stripeHinweis">${i.gesperrt ? "Abruf gesperrt: " + esc(i.fehler || "Zugangsdaten prüfen") + "." : i.fehler ? "Letzter Abruf gestört: " + esc(i.fehler) + "." : i.wartet ? (i.pruefung && i.pruefung.ok ? "Schlüssel hinterlegt und geprüft: Leserecht vorhanden" + (i.pruefung.test ? " (Testmodus)" : "") + ". Buchungen werden erst nach der Aktivierung abgerufen." : "Schlüssel hinterlegt – die Berechtigungsprüfung folgt mit dem nächsten Lauf des Agenten (höchstens 15 Minuten).") : i.ersterAbruf ? "Abruf aktiviert – die ersten Monatssummen folgen mit dem nächsten Lauf des Agenten (höchstens 15 Minuten). Übernahme in die Finanzen nur auf deinen Knopfdruck." : i.vorhanden && i.andere.length ? "Abgerufen" + (st ? " am " + esc(st) : "") + ": keine Buchungen in Euro, nur in " + esc(i.andere.join(", ").toUpperCase()) + " (nicht umgerechnet)." : i.ausserhalb ? "Dieser Monat liegt außerhalb des abgefragten Zeitraums (aktueller Monat und 3 Vormonate) – keine Aussage über Umsätze." : "Für diesen Monat wurde noch nichts abgerufen – kein bestätigter Wert (auch nicht 0 €). Der Agent ruft alle 6 Stunden ab."}</p></div>`;
  const e = i.eur,
    p = i.prev;
  const zeile = (n, k, neg) => `<div class="row sp" style="flex-wrap:nowrap"><span>${n}</span><b class="${neg ? "neg" : ""}" style="white-space:nowrap">${z(e[k])}</b></div>${p ? `<div class="mut">Vormonat ${z(p[k])}${agdPctTxt(agdPct(e[k], p[k]))}</div>` : ""}`;
  const g = i.guthaben && i.guthaben.verfuegbar ? i.guthaben : null;
  const chk = stripeImportPruefung(m);
  const erf = einnahmenErfasst(m);
  return (
    kopf +
    `<div class="card" id="mabStripe">${i.test ? '<p class="rec warn" id="stripeTest"><b>Testmodus</b> – Testdaten, keine echten Umsätze.</p>' : ""}${i.veraltet ? '<p class="rec warn">Stand veraltet (' + esc(st) + ") – der Agent ruft normalerweise alle 6 Stunden ab.</p>" : ""}${!i.vollstaendig ? '<p class="rec warn">Unvollständig: mehr Buchungen als ein Abruf erfasst.</p>' : ""}${i.leer ? `<p class="rec" id="stripeLeer"><b>Keine Buchungen</b> – Die Stripe-Daten für ${esc(ymLang(m))} wurden vollständig abgerufen (${esc(st || "–")}); Stripe meldet keine Buchung. Die Summen sind deshalb bestätigt 0 €.</p>` : ""}${i.final ? "" : '<p class="mut">Monat noch nicht abgeschlossen – Werte ändern sich noch.</p>'}
${zeile("Umsätze (brutto)", "eingaenge")}${zeile("Gebühren", "gebuehren", true)}${zeile("Erstattungen", "erstattungen", true)}${zeile("Netto", "netto")}<div class="mut">Netto = Umsätze − Gebühren − Erstattungen</div>
<div class="row sp" style="flex-wrap:nowrap"><span>Auszahlungen aufs Bankkonto</span><b>${z(e.auszahlungen)}</b></div><div class="mut">Umbuchung, kein zusätzlicher Ertrag · ${pl(e.anzahl, "Buchung", "Buchungen")}</div>
${g ? `<div class="row sp" style="flex-wrap:nowrap"><span>Guthaben verfügbar</span><b>${z(g.verfuegbar.eur)}</b></div><div class="row sp" style="flex-wrap:nowrap"><span>Guthaben ausstehend</span><b>${z(g.ausstehend && g.ausstehend.eur)}</b></div><div class="mut">Guthaben: Stand ${esc(new Date(g.at).toLocaleString("de-DE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }))} (aktuell, nicht monatsbezogen)</div>` : ""}
${i.andere.length ? `<p class="mut">Weitere Währungen (nicht umgerechnet): ${esc(i.andere.join(", ").toUpperCase())}</p>` : ""}
<p class="mut">Stand ${esc(st || "–")}. Diese Werte fließen nicht automatisch in deine Finanzen ein (Schutz vor Doppelerfassung).${erf ? " Bereits erfasste Einnahmen im Monat: " + eur(erf) + " – sind Stripe-Umsätze darin enthalten, nicht übernehmen." : ""}</p>
${chk.ok ? `<button data-a="datStripeImport" data-id="${esc(m)}">Als Finanzposten übernehmen (einmalig)</button>` : `<p class="mut" id="stripeImportStatus">Übernahme: ${esc(chk.why)}</p>`}</div>`
  );
}
/* Punkt der Monatsabschluss-Checkliste (nur mit echten, abgeschlossenen Stripe-Daten) */
function stripeCheck(m, T = S) {
  const i = stripeMonatInfo(m);
  if (!i || !i.vorhanden || !i.eur || i.test || !i.final) return null;
  if (i.leer) return { k: "stripe", ok: true, t: "Stripe-Daten vollständig abgerufen: keine Buchungen im Monat" };
  const erf = einnahmenErfasst(m, T);
  const ok = stripeImportiert(m, T) || erf >= i.eur.eingaenge - i.eur.erstattungen - 0.005;
  return { k: "stripe", ok, t: stripeImportiert(m, T) ? "Stripe-Summen übernommen" : ok ? "Stripe-Umsätze durch erfasste Einnahmen abgedeckt (" + eur(erf) + ")" : "Stripe-Umsätze " + eur(i.eur.eingaenge) + " mit erfassten Einnahmen (" + eur(erf) + ") abgleichen" };
}
/* Zeilen für die Finanzanalyse (Fakten aus Stripe; im Testmodus keine) */
function stripeAnalyse(m) {
  const i = stripeMonatInfo(m);
  if (!i || !i.eur || i.test) return [];
  const e = i.eur;
  const q = e.eingaenge > 0 ? Math.round((e.gebuehren / e.eingaenge) * 1000) / 10 : null;
  if (i.leer) return [{ k: "stripe", art: "fakt", text: "Stripe-Daten für " + ymLang(m) + " vollständig abgerufen" + (i.final ? "" : " (Monat läuft noch)") + ": keine Buchungen." }];
  const out = [{ k: "stripe", art: "fakt", text: "Stripe im " + ymName(m) + (i.final ? "" : " (bisher)") + ": Umsätze " + eur(e.eingaenge) + ", Gebühren " + eur(e.gebuehren) + (q != null ? " (" + String(q).replace(".", ",") + " %)" : "") + ", Erstattungen " + eur(e.erstattungen) + ", netto " + eur(e.netto) + "." }];
  if (i.prev && i.final) out.push({ k: "stripe-vm", art: "fakt", text: "Stripe netto gegenüber Vormonat: " + eur(e.netto) + " zu " + eur(i.prev.netto) + agdPctTxt(agdPct(e.netto, i.prev.netto)) + "." });
  if (e.eingaenge > 0 && e.erstattungen / e.eingaenge >= 0.1) out.push({ k: "stripe-ers", art: "fakt", text: "Erstattungsquote Stripe im " + ymName(m) + ": " + Math.round((e.erstattungen / e.eingaenge) * 100) + " % der Umsätze." });
  return out;
}

/* ---------- Besucherstatistik ---------- */
function webAuswertung(d = AGD.d, t = today()) {
  const w = d && d.web;
  if (!w) return null;
  const tage = w.tage || [];
  const map = Object.fromEntries(tage.map((x) => [x.datum, x]));
  const bis = w.bis || (tage.length ? tage[tage.length - 1].datum : null);
  // Kein einziger Tag mit Messwert (z. B. Messskript fehlt oder Seitenkennung falsch): nicht als „0 Besuche“ werten
  const ohneMessung = tage.length > 0 && tage.every((x) => x.leer);
  const out = { eingerichtet: true, bis, abgerufen: w.abgerufen || null, fehler: w.fehler || null, gesperrt: !!w.gesperrt, leer: !tage.length || ohneMessung, ohneMessung, ohneMessungTage: ohneMessung ? tage.length : 0, veraltet: !bis || bis < addDays(t, -WEB_VERALTET_TAGE), tage, anomalien: [] };
  if (!bis) return out;
  const sum = (a, b) => {
    const o = { besuche: 0, aufrufe: 0, tage: 0, soll: 0 };
    for (let x = a; x <= b; x = addDays(x, 1)) {
      o.soll++;
      if (map[x]) (o.besuche += map[x].besuche), (o.aufrufe += map[x].aufrufe), o.tage++;
    }
    return o;
  };
  out.tag = map[bis] || null;
  out.woche = sum(addDays(bis, -6), bis);
  out.vorwoche = sum(addDays(bis, -13), addDays(bis, -7));
  out.monat = sum(addDays(bis, -29), bis);
  out.vormonat = sum(addDays(bis, -59), addDays(bis, -30));
  for (const k of ["woche", "vorwoche", "monat", "vormonat"]) out[k].unvollstaendig = out[k].tage < out[k].soll;
  // Auffälligkeiten: Tag weit außerhalb der letzten 28 Tage (mind. 14 Tage Daten, Ø ≥ 5), Woche ±50 % (Vorwoche ≥ 20)
  for (const x of tage.slice(-7)) {
    const vor = tage.filter((y) => y.datum < x.datum && y.datum >= addDays(x.datum, -28));
    if (vor.length < 14) continue;
    const m = vor.reduce((s, y) => s + y.besuche, 0) / vor.length;
    const sd = Math.sqrt(vor.reduce((s, y) => s + (y.besuche - m) ** 2, 0) / vor.length);
    if (m < 5) continue;
    if (x.besuche > m + Math.max(3 * sd, m)) out.anomalien.push({ datum: x.datum, art: "hoch", wert: x.besuche, schnitt: Math.round(m) });
    else if (x.besuche < Math.max(0, m - Math.max(3 * sd, m * 0.75))) out.anomalien.push({ datum: x.datum, art: "niedrig", wert: x.besuche, schnitt: Math.round(m) });
  }
  if (!out.woche.unvollstaendig && !out.vorwoche.unvollstaendig && out.vorwoche.besuche >= 20) {
    const p = agdPct(out.woche.besuche, out.vorwoche.besuche);
    if (Math.abs(p) >= 50) out.anomalien.push({ art: p > 0 ? "woche-hoch" : "woche-niedrig", wert: out.woche.besuche, vor: out.vorwoche.besuche, p });
  }
  return out;
}
/* Abgeschlossene Wochen (Mo–So, alle 7 Tage vorhanden) → Kennzahl „Website-Besucher“ (Besuche je Woche, Datum = Montag) */
function webWochen(tage) {
  const map = Object.fromEntries(tage.map((x) => [x.datum, x]));
  const wochen = {};
  for (const x of tage) {
    const d = new Date(x.datum + "T12:00:00Z");
    const mo = addDays(x.datum, -((d.getUTCDay() + 6) % 7));
    wochen[mo] = 1;
  }
  return Object.keys(wochen)
    .sort()
    .map((mo) => {
      let s = 0;
      for (let i = 0; i < 7; i++) {
        const x = map[addDays(mo, i)];
        if (!x) return null;
        s += x.besuche;
      }
      return { date: mo, value: s };
    })
    .filter(Boolean);
}
function webKpiUebernehmen(d = AGD.d, T = S) {
  const w = d && d.web;
  const m = T.metrics && T.metrics.find((x) => x.key === "web");
  if (!w || !m || !w.tage || !w.tage.length || w.tage.every((x) => x.leer)) return 0; // ohne Messwerte keine „0 Besuche“ übernehmen
  let n = 0;
  for (const x of webWochen(w.tage)) if (addVal(m.id, { date: x.date, value: x.value, status: "confirmed", src: WEB_SRC }, T)) n++;
  return n;
}
const webTagTxt = (d) => fmt(d);
function webAnomalieText(a) {
  if (a.art === "hoch") return "Ungewöhnlich viele Besuche am " + webTagTxt(a.datum) + ": " + num(a.wert) + " (Ø der 4 Wochen davor " + num(a.schnitt) + ")";
  if (a.art === "niedrig") return "Ungewöhnlich wenige Besuche am " + webTagTxt(a.datum) + ": " + num(a.wert) + " (Ø der 4 Wochen davor " + num(a.schnitt) + ")";
  return "Besuche der letzten 7 Tage " + (a.p > 0 ? "+" : "") + a.p + " % gegenüber der Vorwoche (" + num(a.wert) + " zu " + num(a.vor) + ")";
}

/* ---------- Bericht, Befunde ---------- */
function datenBerichtZeilen(T = S, end = today()) {
  const L = [];
  const w = webAuswertung(AGD.d, end);
  if (w && !w.leer) {
    L.push("- Webseite: " + num(w.woche.besuche) + " Besuche in 7 Tagen bis " + fmt(w.bis) + agdPctTxt(w.vorwoche.tage ? agdPct(w.woche.besuche, w.vorwoche.besuche) : null) + " gegenüber Vorwoche" + (w.woche.unvollstaendig ? " (unvollständig)" : "") + (w.veraltet ? " – Stand veraltet" : ""));
    for (const a of w.anomalien) L.push("- Auffällig: " + webAnomalieText(a) + " (Ursache unbekannt)");
  } else if (w) L.push("- Webseite: noch keine Besucherdaten" + (w.fehler ? " (Abruf gestört)" : w.ohneMessung ? " (Cloudflare meldet keine Messwerte – Einrichtung prüfen)" : ""));
  const m = ym(end);
  const i = stripeMonatInfo(m);
  if (i && i.leer && !i.test) L.push("- Stripe-Daten für " + ymLang(m) + " vollständig abgerufen: bisher keine Buchungen");
  else if (i && i.eur && !i.test) L.push("- Stripe " + ymName(m) + " bisher: Umsätze " + eur(i.eur.eingaenge) + ", netto " + eur(i.eur.netto) + (i.veraltet ? " – Stand veraltet" : ""));
  else if (i && i.test) L.push("- Stripe: Testmodus (keine echten Umsätze)");
  return L;
}
function datenMonatZeilen(m) {
  const L = stripeAnalyse(m).map((x) => x.text);
  const w = AGD.d && AGD.d.web;
  if (w && w.tage && w.tage.length && !w.tage.every((x) => x.leer)) {
    const im = w.tage.filter((x) => x.datum.slice(0, 7) === m),
      vm = w.tage.filter((x) => x.datum.slice(0, 7) === ymAdd(m, -1));
    if (im.length) {
      const s = im.reduce((a, x) => a + x.besuche, 0),
        v = vm.reduce((a, x) => a + x.besuche, 0);
      L.push("Webseite im " + ymName(m) + ": " + num(s) + " Besuche an " + im.length + " Tagen" + (vm.length ? " (Vormonat " + num(v) + agdPctTxt(agdPct(s, v)) + ")" : ""));
    }
  }
  return L;
}
function datenFindings(add, now = Date.now()) {
  const d = AGD.d;
  if (!d) return;
  const i = stripeMonatInfo(ym(today()), d, now);
  if (i && i.vorhanden && i.veraltet && !i.gesperrt) add("dat-stripe-alt", "fin", 1, "fakt", "Stripe-Daten veraltet", "Hintergrund-Agent prüfen (Mehr › Hintergrund-Agent); bis dahin gelten die letzten Werte.", ["Letzter Abruf " + new Date(i.at).toLocaleString("de-DE")], "more");
  const w = webAuswertung(d);
  if (w && !w.leer && w.veraltet && !w.gesperrt) add("dat-web-alt", "system", 1, "fakt", "Besucherzahlen der Webseite veraltet", "Hintergrund-Agent prüfen; die Kennzahl „Website-Besucher“ wird bis dahin nicht fortgeschrieben.", ["Letzter vollständiger Tag " + fmt(w.bis)], "more");
  if (w && w.ohneMessung && w.ohneMessungTage >= 3 && !w.fehler) add("dat-web-ohne", "system", 1, "fakt", "Besucherstatistik ohne Messwerte", "Cloudflare meldet seit " + w.ohneMessungTage + " Tagen keinen einzigen Seitenaufruf. Messskript der Webseite und Seitenkennung (siteTag) prüfen; die App wertet das nicht als 0 Besuche.", ["Quelle: Besucherstatistik der Webseite (Cloudflare Web Analytics)"], "more");
  if (w && w.anomalien.length) add("dat-web-anom", "system", 1, "fakt", webAnomalieText(w.anomalien[w.anomalien.length - 1]), "Prüfen, ob es einen bekannten Anlass gab (z. B. Beitrag, Meetup); die App kennt die Ursache nicht.", ["Quelle: Besucherstatistik der Webseite (Cloudflare Web Analytics)"], null);
}

/* ---------- Ansicht ---------- */
function datenSheet() {
  const w = webAuswertung();
  const i = stripeMonatInfo(ym(today()));
  const z = (o) => (o ? num(o.besuche) + (o.unvollstaendig ? " (unvollständig: " + o.tage + "/" + o.soll + " Tage)" : "") : "–");
  const webHtml = !w
    ? '<p class="mut">Nicht eingerichtet. Nach der Einrichtung im Hintergrund-Agenten (Cloudflare Web Analytics, nur Leserecht) erscheinen hier Besucherzahlen je Tag, Woche und Monat.</p>'
    : w.leer
      ? `<p class="mut">${w.gesperrt ? "Abruf gesperrt: " + esc(w.fehler || "Zugangsdaten prüfen") : w.fehler ? "Abruf gestört: " + esc(w.fehler) : w.ohneMessung ? "Cloudflare meldet für " + w.ohneMessungTage + " Tage keinen einzigen Seitenaufruf – das ist keine Aussage „0 Besuche“. Messskript der Webseite und Seitenkennung (siteTag) prüfen." : "Noch keine Daten – der erste Abruf erfolgt mit dem nächsten Lauf des Agenten."}</p>`
      : `${w.veraltet ? '<p class="rec warn">Stand veraltet – letzter vollständiger Tag ' + esc(fmt(w.bis)) + ".</p>" : ""}<div class="row sp" style="flex-wrap:nowrap"><span>Gestern (${esc(fmt(w.bis))})</span><b>${w.tag ? num(w.tag.besuche) : "–"}</b></div>
<div class="row sp" style="flex-wrap:nowrap"><span>Letzte 7 Tage</span><b>${z(w.woche)}</b></div><div class="mut">Vorwoche ${z(w.vorwoche)}${agdPctTxt(w.vorwoche.tage ? agdPct(w.woche.besuche, w.vorwoche.besuche) : null)}</div>
<div class="row sp" style="flex-wrap:nowrap"><span>Letzte 30 Tage</span><b>${z(w.monat)}</b></div><div class="mut">30 Tage davor ${z(w.vormonat)}${agdPctTxt(w.vormonat.tage ? agdPct(w.monat.besuche, w.vormonat.besuche) : null)}</div>
${w.anomalien.length ? w.anomalien.map((a) => `<p class="rec warn webanom">${esc(webAnomalieText(a))}. Ursache unbekannt.</p>`).join("") : '<p class="mut">Keine Auffälligkeiten.</p>'}
<p class="mut">Besuche (Cloudflare Web Analytics, ohne Cookies, ohne Einzelbesuche; Besuche sind keine eindeutigen Personen, Werte können von Cloudflare aus Stichproben hochgerechnet sein; Tage nach UTC). Abgeschlossene Wochen fließen in die Kennzahl „Website-Besucher“.</p>`;
  const stripeHtml = !i ? '<p class="mut">Nicht eingerichtet. Nach Hinterlegung eines eingeschränkten Stripe-Schlüssels (nur Leserecht) im Hintergrund-Agenten erscheinen hier Monatssummen.</p>' : stripeMabHtml(ym(today())).replace("<h2>Stripe (nur lesend)</h2>", "");
  sheet(`<h1>Stripe und Besucherzahlen</h1><p class="mut">Vom Hintergrund-Agenten nur lesend abgerufen; ausschließlich Summen. ${AGD.at ? "Zuletzt geladen " + esc(new Date(AGD.at).toLocaleString("de-DE")) + "." : ""}${AGD.error ? " Laden zuletzt fehlgeschlagen: " + esc(AGD.error) + "." : ""}</p>
<h2>Webseite</h2><div class="card" id="datWeb">${webHtml}</div><h2>Stripe – ${esc(ymName(ym(today())))}</h2>${stripeHtml.startsWith('<div class="card"') ? stripeHtml : `<div class="card" id="datStripe">${stripeHtml}</div>`}
<div class="row"><button data-a="datLaden">Aktualisieren</button><button data-a="mab">Monatsabschluss</button><button data-a="close">Schließen</button></div>`);
}
async function datenAction(a, id) {
  if (a === "dat") return await agentDatenCache(), datenSheet();
  if (a === "datLaden") {
    await agentDatenLaden(true);
    toast(AGD.error ? "Nicht geladen: " + AGD.error : "Aktualisiert");
    return datenSheet();
  }
  if (a === "datStripeImport") {
    const chk = stripeImportPruefung(id);
    if (!chk.ok) return toast(chk.why);
    const posten = stripeImportPosten(id, chk.info);
    const r = await act("fin.edit", "gruender", () => {
      if (stripeImportiert(id)) return { ok: false, detail: "bereits übernommen" };
      if (!Array.isArray(S.fin)) S.fin = [];
      for (const p of posten) {
        touch(p);
        const k = S.fin.findIndex((x) => x.id === p.id); // gelöschte frühere Übernahme wird ersetzt, nie verdoppelt
        k < 0 ? S.fin.push(p) : (S.fin[k] = p);
      }
      return { ok: true, detail: "Stripe-Summen " + id + " übernommen (" + posten.length + " Posten)" };
    });
    if (r && r.ok !== false) await save(), render(), toast("Stripe-Summen übernommen");
    else toast("Nicht übernommen");
    return typeof mabSheet === "function" ? mabSheet(id) : datenSheet();
  }
}
