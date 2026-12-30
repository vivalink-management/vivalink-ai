/* ab 2.60: Instagram- und Marketing-Wochenarbeit der eigenen KI (bisher Claude-Aufgabe „Instagram-Entwürfe und
   Wochenanalyse“). Arbeitet ausschließlich mit den Daten der App: Entwürfe, Freigaben, eingetragene Ergebnisse,
   Markenprofil, nächstes Meetup. Veröffentlicht nichts, plant keine Werbeausgaben, sendet nichts nach außen.
   Ergebnis: Bewertung der Entwürfe (Prüfhinweise, Wiederholung), Veröffentlichungsplan der nächsten 7 Tage mit Lücken,
   Prioritäten, Ergebnisauswertung (nur mit genügend Daten), abgeleitete Verbesserungen und ein Vergleich eigener
   Entwürfe (Regeln der App) mit Entwürfen der Claude-Aufgabe – aus vorhandenen Ergebnissen, ohne doppelte Arbeit. */
const IW_WIEDERHOLUNG = 0.6; // Wortüberschneidung mit einem Beitrag der letzten 60 Tage ab hier = Wiederholung
const IW_MIN_ERGEBNISSE = 3; // weniger ausgewertete Beiträge: keine Aussage über Wirkung
const IW_QUELLE = { regel: "eigene KI (Regeln der App)", "eigene-ki": "eigene KI (KI-Worker)", "ki-aufgabe": "Claude-Aufgabe", ki: "eingefügte KI-Antwort", manuell: "von Hand" };
const iwN = (n, eins, mehr) => n + " " + (n === 1 ? eins : mehr);
const iwGruppe = (p) => (p.source === "regel" || p.source === "eigene-ki" ? "eigen" : p.source === "ki-aufgabe" ? "claude" : "andere");

function iwText(p) {
  return [p.title, p.hook, p.caption, ...(p.slides || []).map((s) => (typeof s === "string" ? s : [s.title, s.text].join(" ")))].join(" ");
}
/* höchste Ähnlichkeit zu einem anderen Beitrag (veröffentlicht, freigegeben oder Entwurf) der letzten 60 Tage */
function iwWiederholung(p, alle) {
  let best = { wert: 0, mit: null };
  const t = iwText(p);
  for (const q of alle) {
    if (q === p || q.id === p.id || q.status === "abgelehnt") continue;
    const w = similar(t, iwText(q));
    if (w > best.wert) best = { wert: w, mit: q };
  }
  return best;
}
function instaWoche(T = S, heute = today()) {
  const alle = livePosts(T).filter((p) => !p.date || p.date >= addDays(heute, -60));
  const bis = addDays(heute, 7);
  const offen = alle.filter((p) => p.status === "entwurf" && (!p.date || (p.date >= heute && p.date <= addDays(heute, 21))));
  const bewertung = offen.map((p) => {
    if (!p.warnings) checkPost(p, T);
    const w = iwWiederholung(p, alle);
    const wiederholt = w.wert >= IW_WIEDERHOLUNG;
    const probleme = [...(p.warnings || []).map((x) => "Fakt: " + x), ...(wiederholt ? ["Wiederholung: ähnelt „" + (w.mit.title || "Beitrag") + "“"] : [])];
    return { id: p.id, titel: p.title, datum: p.date || "", quelle: iwGruppe(p), prio: postPrio(p), freigabebereit: !probleme.length, probleme, hinweise: (p.hints || []).slice(0, 3), wiederholung: Math.round(w.wert * 100) };
  });
  bewertung.sort((a, b) => Number(b.freigabebereit) - Number(a.freigabebereit) || b.prio - a.prio || (a.datum || "9").localeCompare(b.datum || "9"));
  // Veröffentlichungsplan: belegte Tage der nächsten 7 Tage und freie Termine laut Einstellungen
  const geplant = alle.filter((p) => p.date && p.date >= heute && p.date <= bis && p.status !== "abgelehnt").sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
  const tage = T.studio.settings.days || [];
  const frei = [];
  for (let i = 0; i <= 7; i++) {
    const d = addDays(heute, i);
    if (tage.includes(new Date(d + "T12:00").getDay()) && !geplant.some((p) => p.date === d)) frei.push(d);
  }
  const mc = meetupCoverage(T);
  const prioritaeten = [];
  if (T.meetup && T.meetup.date && T.meetup.date >= heute) {
    if (!mc.announce) prioritaeten.push("Meetup am " + T.meetup.date + ": Ankündigung fehlt");
    else if (!mc.remind && T.meetup.date <= addDays(heute, 7)) prioritaeten.push("Meetup am " + T.meetup.date + ": Erinnerung (bis 3 Tage vorher) fehlt");
  }
  const bereit = bewertung.filter((b) => b.freigabebereit);
  if (bereit.length) prioritaeten.push(iwN(bereit.length, "Entwurf", "Entwürfe") + " ohne Hinweis – Freigabe durch dich möglich");
  const fakt = bewertung.filter((b) => b.probleme.some((x) => x.startsWith("Fakt:"))).length;
  const nurWdh = bewertung.filter((b) => b.probleme.length && b.probleme.every((x) => x.startsWith("Wiederholung:"))).length;
  if (fakt) prioritaeten.push(iwN(fakt, "Entwurf", "Entwürfe") + " mit Prüfhinweis (Fakten) überarbeiten");
  // Wiederholung prüft nur die Wochenarbeit; die Beitragskarte kann trotzdem „Freigabebereit“ zeigen
  if (nurWdh) prioritaeten.push(iwN(nurWdh, "Entwurf ähnelt", "Entwürfe ähneln") + " einem bestehenden Beitrag stark – vor der Freigabe prüfen");
  if (frei.length) prioritaeten.push(iwN(frei.length, "freier Termin", "freie Termine") + " in den nächsten 7 Tagen");
  // Ergebnisse: nur mit genügend eingetragenen Werten eine Aussage; sonst ausdrücklich „Daten unzureichend“
  const L = learn(T);
  const ohneWerte = livePosts(T).filter((p) => p.status === "veroeffentlicht" && !p.metrics).length;
  const ergebnisse = L.n >= IW_MIN_ERGEBNISSE ? { stand: "auswertbar", text: L.summary, n: L.n } : { stand: "daten_unzureichend", text: "Zu wenige ausgewertete Beiträge (" + L.n + " von mindestens " + IW_MIN_ERGEBNISSE + ") – keine Aussage über Wirkung.", n: L.n };
  const verbesserungen = [];
  const wdh = bewertung.filter((b) => b.wiederholung >= IW_WIEDERHOLUNG * 100);
  if (wdh.length) verbesserungen.push("Wiederholungen vermeiden: " + iwN(wdh.length, "Entwurf ähnelt", "Entwürfe ähneln") + " bestehenden Beiträgen stark – anderen Blickwinkel wählen.");
  const ohneCta = offen.filter((p) => (p.hints || []).some((h) => /Handlungsaufforderung|Aufforderung/i.test(h))).length;
  if (ohneCta) verbesserungen.push(iwN(ohneCta, "Entwurf", "Entwürfe") + " ohne klare Handlungsaufforderung.");
  if (ohneWerte) verbesserungen.push(iwN(ohneWerte, "veröffentlichter Beitrag", "veröffentlichte Beiträge") + " ohne eingetragene Ergebnisse – ohne Werte lernt die Planung nicht.");
  if (L.n >= IW_MIN_ERGEBNISSE && L.order && L.order.length) verbesserungen.push("Bewährter Bereich laut Ergebnissen: " + L.order[0] + " (Annahme, " + L.n + " Beiträge).");
  return { woche: weekKey(heute), heute, bewertung, plan: { geplant: geplant.map((p) => ({ datum: p.date, titel: p.title, status: p.status })), frei }, prioritaeten, ergebnisse, verbesserungen, vergleich: instaVergleich(T, heute) };
}
/* Vergleich eigene KI ↔ Claude-Aufgabe über die letzten 8 Wochen aus vorhandenen Entwürfen (keine Doppelarbeit):
   Anteil ohne Prüfhinweis, freigegeben/veröffentlicht, von dir abgelehnt, Wiederholungen, Interaktionsrate */
function instaVergleich(T = S, heute = today()) {
  const seit = addDays(heute, -56);
  const P = livePosts(T).filter((p) => (p.date || isoDay(p.createdAt || 0)) >= seit);
  const out = {};
  for (const g of ["eigen", "claude"]) {
    const Q = P.filter((p) => iwGruppe(p) === g);
    const n = Q.length;
    const pct = (k) => (n ? Math.round((100 * k) / n) : null);
    const E = Q.map((p) => engagement(p.metrics)).filter((x) => x != null);
    out[g] = { n, ohneHinweis: pct(Q.filter((p) => !(p.warnings || []).length).length), angenommen: pct(Q.filter((p) => ["freigegeben", "veroeffentlicht"].includes(p.status)).length), abgelehnt: pct(Q.filter(postVomGruenderAbgelehnt).length), wiederholung: pct(Q.filter((p) => iwWiederholung(p, P).wert >= IW_WIEDERHOLUNG).length), interaktion: E.length >= IW_MIN_ERGEBNISSE ? E.reduce((a, b) => a + b, 0) / E.length : null };
  }
  out.aussage = !out.eigen.n || !out.claude.n ? "Noch kein Vergleich möglich (" + out.eigen.n + " eigene, " + out.claude.n + " Claude-Entwürfe in 8 Wochen)." : out.eigen.n < 4 || out.claude.n < 4 ? "Zu wenige Entwürfe für einen belastbaren Vergleich (mindestens je 4)." : "Vergleich über " + (out.eigen.n + out.claude.n) + " Entwürfe – Annahme, kein Beweis.";
  return out;
}
function instaWocheText(r = instaWoche()) {
  const v = r.vergleich;
  const z = (g) => (v[g].n ? `${v[g].n} Entwürfe, ohne Prüfhinweis ${v[g].ohneHinweis} %, angenommen ${v[g].angenommen} %, abgelehnt ${v[g].abgelehnt} %, Wiederholung ${v[g].wiederholung} %` : "keine Entwürfe");
  return [
    "Instagram-Wochenarbeit " + r.woche + " (eigene KI, Stand " + r.heute + ")",
    "",
    "Prioritäten:",
    ...(r.prioritaeten.length ? r.prioritaeten.map((x) => "- " + x) : ["- keine offenen Punkte"]),
    "",
    "Entwürfe (" + r.bewertung.length + "):",
    ...r.bewertung.map((b) => "- " + (b.datum || "ohne Termin") + " " + b.titel + " [" + (IW_QUELLE[{ eigen: "regel", claude: "ki-aufgabe" }[b.quelle]] || "andere") + "] – " + (b.freigabebereit ? "freigabebereit" : b.probleme.join("; "))),
    "",
    "Veröffentlichungsplan nächste 7 Tage: " + (r.plan.geplant.length ? r.plan.geplant.map((p) => p.datum + " " + p.titel + " (" + (PSTATUS[p.status] || p.status) + ")").join("; ") : "nichts geplant") + (r.plan.frei.length ? ". Frei: " + r.plan.frei.join(", ") : ""),
    "",
    "Ergebnisse: " + r.ergebnisse.text,
    "",
    "Verbesserungen:",
    ...(r.verbesserungen.length ? r.verbesserungen.map((x) => "- " + x) : ["- keine abgeleitet"]),
    "",
    "Vergleich 8 Wochen – eigene KI: " + z("eigen") + " · Claude-Aufgabe: " + z("claude") + ". " + v.aussage,
    "",
    "Nichts veröffentlicht, keine Werbeausgaben, nichts gesendet. Freigaben triffst nur du.",
  ].join("\n");
}
function instaWocheHtml() {
  let r;
  try {
    r = instaWoche();
  } catch (e) {
    return "";
  }
  const v = r.vergleich;
  return `<h2>Wochenarbeit der KI</h2><div class="card" data-iw="woche"><div class="mut">${esc(r.woche)} · ${iwN(r.bewertung.length, "offener Entwurf", "offene Entwürfe")} · ${iwN(r.plan.frei.length, "freier Termin", "freie Termine")} (7 Tage)</div>${r.prioritaeten.length ? `<ul class="iwliste">${r.prioritaeten.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : '<div class="mut">Keine offenen Punkte.</div>'}<div class="mut">Ergebnisse: ${esc(r.ergebnisse.text)}</div>${r.verbesserungen.length ? `<div class="mut">Verbesserungen: ${esc(r.verbesserungen.join(" "))}</div>` : ""}<div class="mut">Vergleich mit Claude (8 Wochen): ${esc(v.aussage)}</div><div class="row" style="margin-top:6px"><button class="s" data-a="iwKopieren">Wochenarbeit kopieren</button></div></div>`;
}
if (typeof module !== "undefined") module.exports = { instaWoche, instaVergleich, instaWocheText, IW_WIEDERHOLUNG, IW_MIN_ERGEBNISSE };
