/* KI-Assistent der Management AI – EIN Assistent für Chat und Sprachmodus.
   Werkzeuge greifen ausschließlich auf vorhandene Funktionen und Daten zu (Kennzahlen über valid()/cur()/cmp() = nur
   verifizierte Werte, Befunde findings(), Maßnahmen enrich(), Aufgaben, Gedächtnis, Meetup, Studio, Prüfungen).
   Jede Aussage trägt eine Herkunft: fakt (Fakt), test (Testdaten, getrennt), annahme (Annahme/Richtwert),
   empfehlung (Empfehlung), hinweis.
   Antwort-Motoren:
   - "lokal": regelbasiert auf dem Gerät, OHNE KI-Modell (kostenlos, offline). Versteht feste Anliegen, keine freie Unterhaltung.
   - "ki": Sprachmodell über die eigene Gegenstelle (Cloudflare Workers AI) – nur wenn bereitgestellt (window.VL_KI_URL) und vom
     Gründer freigegeben; Daten gehen nur in freigegebenen Bereichen an das Modell.
   Aufträge laufen über die bestehende Freigabelogik (POLICY/mayRun/act): Stufe 0/1 selbstständig (mit Rückgängig),
   Stufe 2 nur durch Tippen des Gründers (nie per Sprache), Stufe 3 nie. */

const AS_LABEL = { fakt: "Fakt", test: "Testdaten", annahme: "Annahme", empfehlung: "Empfehlung", hinweis: "Hinweis", ki: "KI-Antwort" };
const AS_ENG = { lokal: "Lokaler Assistent (ohne KI-Modell)", ki: "KI-Modell (Workers AI)", lauf: "Management-Lauf der App (ohne KI-Modell)", katalog: "Fähigkeitenkatalog der App (ohne KI-Modell)" };
const weekBounds = (offset = 0) => {
  const d = new Date(today() + "T12:00");
  const mon = new Date(d.getTime() - ((d.getDay() + 6) % 7) * 864e5 + offset * 7 * 864e5);
  const a = mon.toLocaleDateString("sv-SE");
  return [a, addDays(a, 6)];
};
const nf = (v, u) => num(Math.round(Number(v) * 100) / 100) + (u ? " " + u : "");
const kpiReal = () => typeof KPI_STATE !== "undefined" && KPI_STATE && KPI_STATE.meta && KPI_STATE.meta.excludesTestAccounts === true;

/* ---------- Werkzeuge (lesen nur; jedes liefert Blöcke {k, t} und eine Datenkategorie für Freigaben) ---------- */
/* ---------- Antwortqualität (ab 2.20): Schwerpunkt der Frage, Aufgaben-Rangfolge, Zielhierarchie ----------
   Ursache der Schwächen bis 2.19: Bei „Welche Aufgaben stehen an?“ (Antwortart „Gespräch“) erhielt das Modell keine
   Aufgabenliste, und selbst die Werkzeugliste enthielt nur Titel und Frist; bei Zielfragen gab es keine Datenlage und
   keine Trennung von Zweck, langfristigen und aktuellen Zielen. Jetzt erhält das Modell zum Schwerpunkt der Frage
   gezielt aufbereitete Fakten (lokal berechnet, keine Kontaktdaten, nichts Vertrauliches). */
const FOCUS_RE = {
  aufgaben: /\b(aufgaben?|to-?dos?|ansteh|steht an|stehen an|erledigen|priorisier|was (soll|muss|sollte) ich|womit (soll|sollte) ich|n[äa]chsten? schritte?|heute (tun|machen|erledigen)|diese woche|wichtigste[ns]? (aufgabe|schritt)|was ist (dringend|wichtig))/i,
  // auch zusammengesetzt („Unternehmensziel“, „Quartalsziele“), aber nicht „Zielgruppe“ oder „zielführend“
  ziele: /(ziele?(?![a-zäöüß])|zielsetzung|\bstrategi\w*|\bfokus|\bausrichtung|\bvision|\bmission|\bzweck|\bwohin (wollen|soll))/i,
  // ab 2.21 (Antwortqualität II): Geldfragen und Entscheidungsfragen
  finanzen: /(finanz|liquidit|kontostand|\bgeld\b|\bkosten\b|laufende kosten|ausgaben|einnahmen|umsatz|gewinn|verlust|budget|rentab|wirtschaftlich|kostendeck|break.?even|leisten (wir|ich)|(können|kann) (wir|ich) uns|reicht (das|unser) geld|cash)/i,
  // ab 2.38: Frage nach den wichtigsten Maßnahmen bzw. nach dem, was die KI selbst erledigen kann (bereichsübergreifend)
  massnahmen: KX_FRAGE_RE,
  entscheidung: /(\bsoll(en|te|ten)? (ich|wir)\b|lohnt (es )?sich|entscheid|\boption(en)?\b|\boder lieber\b|\bbesser\b.*\boder\b|abwägen|pro und contra|vor- und nachteile|ja oder nein)/i,
};
function kiFocus(text) {
  const t = String(text || "");
  const mn = FOCUS_RE.massnahmen.test(t);
  // „… welche kannst du erledigen?“ ist keine Frage nach der Aufgabenliste: Maßnahmen-Schwerpunkt ersetzt den Aufgaben-Schwerpunkt
  return { aufgaben: !mn && FOCUS_RE.aufgaben.test(t), ziele: FOCUS_RE.ziele.test(t), finanzen: FOCUS_RE.finanzen.test(t), entscheidung: !mn && FOCUS_RE.entscheidung.test(t), massnahmen: mn };
}
/* Frühere Entscheidungen (nicht vertraulich, neueste zuerst) – damit Empfehlungen nicht im Widerspruch dazu stehen */
function kiEntscheidungen(T = S) {
  const L = (T.memory || [])
    .filter((m) => m.active !== false && !m.deleted && !m.kind && !m.private && (m.cat === "Entscheidung" || (typeof memArt === "function" && memArt(m) === "entscheidung")))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 6);
  if (!L.length) return [{ k: "hinweis", t: "Keine früheren Entscheidungen im Gedächtnis." }];
  return L.map((m) => ({ k: m.status === "confirmed" ? "fakt" : "annahme", t: (m.date ? fmt(m.date) + ": " : "") + redact(m.title) + (m.reason ? " – Grund: " + redact(m.reason).slice(0, 140) : m.text ? " – " + redact(m.text).replace(/\s+/g, " ").slice(0, 140) : "") }));
}
/* Aktuelle operative Ziele vs. langfristige Ziele vs. Unternehmenszweck (nur bestätigte bzw. als Einschätzung markierte,
   nicht vertrauliche Einträge; Kennzahl-Ziele mit Abstand) */
function goalLevels(T = S) {
  const now = today();
  const mem = (T.memory || []).filter((m) => m.active !== false && !m.deleted && !m.kind && !m.private && typeof memArt === "function" && memArt(m) === "ziel");
  const hasDeadline = (m) => /\b(bis|zum|ende|mitte|anfang|q[1-4]|quartal|monat|woche|20\d\d)\b/i.test(m.title + " " + (m.text || ""));
  const recent = (m) => m.date && (Date.parse(now) - Date.parse(m.date)) / 864e5 <= 120;
  const sorted = mem.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.updatedAt || 0) - (a.updatedAt || 0));
  const aktuell = sorted.filter((m) => recent(m) || hasDeadline(m));
  const lang = sorted.filter((m) => !aktuell.includes(m));
  const b = (T.studio && T.studio.brand) || {};
  const kz = (T.metrics || [])
    .filter((m) => m.goal !== "" && m.goal != null && isFinite(Number(m.goal)))
    .map((m) => {
      const c = typeof cur === "function" ? cur(m) : null;
      return { name: m.name, goal: Number(m.goal), unit: m.unit, value: c ? c.value : null, date: c ? c.date : null };
    });
  return { aktuell, lang, brandGoals: b.goals || [], zweck: b.concept || "", kz };
}
function kiZiele(T = S) {
  const g = goalLevels(T);
  // ab 2.40: bei fehlendem Inhalt den begründeten, unbestätigten Vorschlag der App mitgeben (statt nur „fehlt“) – ohne erfundene Zahlen
  const vorschlag = (m) => {
    const e = typeof memErgaenzung === "function" ? memErgaenzung(m, T) : null;
    return e && e.text ? " – INHALT FEHLT. Vorschlag der App (UNBESTÄTIGT, " + (e.vorschlag ? "abgeleitet aus " + e.quelle : "aus dem bestätigten Eintrag „" + str(e.quelle, 60) + "“") + "): " + str(e.text, 300) + " – als Vorschlag nennen, Zielwert und Frist legt der Gründer fest" : " – INHALT FEHLT (nichts erfinden, den Gründer fragen)";
  };
  const line = (m) => m.title + (m.text ? " – " + redact(m.text).replace(/\s+/g, " ").slice(0, 300) : memIncomplete(m) ? vorschlag(m) : "") + (m.date ? " (festgehalten " + fmt(m.date) + ")" : "");
  const B = [];
  if (g.aktuell.length) {
    B.push({ k: g.aktuell[0].status === "confirmed" ? "fakt" : "annahme", t: "WICHTIGSTES AKTUELLES (OPERATIVES) ZIEL: " + line(g.aktuell[0]) });
    for (const m of g.aktuell.slice(1, 4)) B.push({ k: m.status === "confirmed" ? "fakt" : "annahme", t: "Weiteres aktuelles Ziel: " + line(m) });
  } else B.push({ k: "hinweis", t: "Kein aktuelles operatives Ziel im Gedächtnis hinterlegt (kein Ziel mit Frist oder aus den letzten 120 Tagen)." });
  for (const k of g.kz.slice(0, 4)) B.push({ k: "fakt", t: "Kennzahl-Ziel: " + k.name + " " + nf(k.goal, k.unit) + (k.value != null ? " (aktuell " + nf(k.value, k.unit) + ", Stand " + fmt(k.date) + ")" : " (aktueller Wert: keine Daten)") });
  const lang = [...g.brandGoals, ...g.lang.slice(0, 3).map(line)];
  if (lang.length) B.push({ k: "fakt", t: "Langfristige Ziele (Richtung, kein aktueller Schwerpunkt): " + lang.join("; ") });
  if (g.zweck) B.push({ k: "fakt", t: "Unternehmenszweck (dauerhaft – KEIN aktuelles Ziel): " + str(g.zweck, 240) });
  // ab 2.22.1: Einträge ohne Inhalt, deren Überschrift ein Ziel benennt, aber anders eingeordnet sind (Fehler bis 2.21)
  if (typeof memIncomplete === "function" && typeof MEM_ZIEL_RE !== "undefined")
    // ab 2.40: auch leere Ziel-Einträge, die nicht als aktuelles Ziel zählen, bekommen den begründeten Vorschlag (unbestätigt)
    for (const m of (T.memory || []).filter((x) => memIncomplete(x) && !x.private && MEM_ZIEL_RE.test(x.title || "") && !g.aktuell.includes(x)).slice(0, 2))
      B.push({ k: "hinweis", t: "Eintrag „" + str(m.title, 120) + "“ benennt ein Ziel, aber der INHALT FEHLT" + (/Vorschlag der App/.test(vorschlag(m)) ? vorschlag(m).replace(/^ – INHALT FEHLT/, "") + "." : " (nichts ergänzen, den Gründer danach fragen; ggf. als Ziel neu festhalten).") });
  return B;
}
/* Rangfolge offener Aufgaben: Frist, Priorität, Abhängigkeiten, laufende Maßnahme, Bezug zu aktuellen Zielen */
const STOP_W = /^(und|oder|der|die|das|den|dem|des|ein|eine|einen|für|mit|von|bis|zum|zur|auf|aus|bei|nach|über|unter|neue[nrs]?|mehr|alle|noch|sowie|aktuelle[nrs]?|ziel|ziele)$/i;
const keyWords = (t) => [...new Set(String(t || "").toLowerCase().match(/[a-zäöüß0-9]{4,}/g) || [])].filter((w) => !STOP_W.test(w));
function taskRank(T = S) {
  const t = today();
  const open = (T.tasks || []).filter((x) => !x.done && !x.deleted);
  const goals = goalLevels(T).aktuell.slice(0, 3);
  const gw = goals.map((m) => ({ m, w: keyWords(m.title + " " + (m.text || "")) }));
  const days = (d) => Math.round((Date.parse(d + "T12:00") - Date.parse(t + "T12:00")) / 864e5);
  const L = open.map((x) => {
    let sc = 0;
    const why = [];
    if (x.due) {
      const d = days(x.due);
      if (d < 0) (sc += 60 + Math.min(30, -d)), why.push("überfällig seit " + -d + (d === -1 ? " Tag" : " Tagen"));
      else if (d === 0) (sc += 50), why.push("heute fällig");
      else if (d <= 3) (sc += 40), why.push("fällig in " + d + (d === 1 ? " Tag" : " Tagen"));
      else if (d <= 7) (sc += 25), why.push("fällig am " + fmt(x.due));
      else why.push("Frist " + fmt(x.due));
    } else why.push("ohne Frist");
    const pr = { hoch: 30, mittel: 15, niedrig: 0 }[x.prio] ?? 10;
    sc += pr;
    why.push("Priorität " + (x.prio || "mittel"));
    const waiting = open.filter((y) => y.after === x.id).length;
    if (waiting) (sc += Math.min(30, waiting * 10)), why.push(waiting + (waiting === 1 ? " weitere Aufgabe wartet" : " weitere Aufgaben warten") + " darauf");
    const blk = typeof blockedBy === "function" ? blockedBy(x, T) : null;
    if (blk) (sc -= 50), why.push("wartet auf „" + blk.title + "“ (noch nicht beginnbar)");
    if (x.measure && !x.measure.outcome) (sc += 10), why.push("laufende Maßnahme");
    const tw = keyWords(x.title + " " + (x.area || ""));
    const hit = gw.find((g) => g.w.some((w) => tw.some((v) => v.slice(0, 5) === w.slice(0, 5))));
    if (hit) (sc += 20), why.push("zahlt auf das Ziel „" + str(hit.m.title, 60) + "“ ein");
    if (x.area) why.push("Bereich " + x.area);
    return { x, sc, why, blocked: !!blk };
  });
  return L.sort((a, b) => b.sc - a.sc || (a.x.due || "9").localeCompare(b.x.due || "9"));
}
function kiAufgaben(a = {}, T = S) {
  const R = taskRank(T);
  if (!R.length) return [{ k: "fakt", t: "Keine offenen Aufgaben." }];
  const t = today();
  const od = R.filter((r) => r.x.due && r.x.due < t).length;
  const B = [{ k: "fakt", t: `${R.length} offene Aufgaben${od ? `, davon ${od} überfällig` : ""}. Rangfolge der App (Frist, Priorität, Abhängigkeiten, Bezug zu aktuellen Zielen) – höchster Rang zuerst:` }];
  const act = R.filter((r) => !r.blocked).slice(0, 10);
  act.forEach((r, i) => B.push({ k: "fakt", t: `${i + 1}. „${redact(r.x.title)}“ – ${r.why.join(" · ")}` }));
  const bl = R.filter((r) => r.blocked).slice(0, 4);
  if (bl.length) B.push({ k: "fakt", t: "Noch blockiert: " + bl.map((r) => "„" + redact(r.x.title) + "“ (" + r.why.find((w) => w.startsWith("wartet auf")) + ")").join("; ") });
  if (R.length - act.length - bl.length > 0) B.push({ k: "hinweis", t: R.length - act.length - bl.length + " weitere offene Aufgaben mit niedrigerem Rang." });
  return B;
}
const FOCUS_NOTE = {
  massnahmen: "SCHWERPUNKT MASSNAHMEN: Nenne die erbetene Anzahl Maßnahmen aus dem LAGEBILD (vorhandene Aufgaben UND neu abgeleitete Maßnahmen zusammen – gib nicht auf, weil es wenige Aufgaben gibt), je mit einem Satz, warum sie jetzt wichtig ist (Bezug auf Phase, Ziel, Befund oder Frist). Sag zu jeder ehrlich, wer handelt: selbst erledigt, von dir vorbereitet und mit einem Tipp übernommen, nur durch den Gründer, oder nicht erlaubt – genau wie im LAGEBILD. Beantworte ausdrücklich die Frage, was du vollständig selbstständig erledigen kannst. Berücksichtige die Unternehmensphase (z. B. vor der Veröffentlichung keine Einladungsrunden). Gibt es weniger belegbare Maßnahmen als gefragt, nenne die vorhandenen und sag, welche Angaben für weitere fehlen. Statt [Fakt]-Klammern schreibe natürlich („Belegt:“, „Meine Einschätzung:“, „Empfehlung:“).",
  aufgaben: "SCHWERPUNKT AUFGABEN: Nenne die konkreten Aufgaben mit ihrem Titel in der Rangfolge der Datenlage (die wichtigsten 3–5), je mit einem kurzen Grund (Frist, Priorität, Abhängigkeit oder Zielbezug). Sag, womit ich heute anfangen sollte. Keine allgemeinen Ratschläge anstelle der Aufgabenliste. Blockierte Aufgaben als solche kennzeichnen.",
  finanzen: "SCHWERPUNKT FINANZEN: Antworte mit den konkreten Beträgen aus der Datenlage (Kontostand, laufende Kosten, Ergebnis, Prognose) und kennzeichne Prognosen als Einschätzung. Erfinde keine Beträge: Fehlt eine Angabe, sag welche und dass sie unter „Mehr › Finanzen“ eingetragen wird. Nenne konkrete Hebel (welche Kostenposition, welcher Betrag, welche Einnahme).",
  entscheidung: "SCHWERPUNKT ENTSCHEIDUNG: Gib eine klare Empfehlung (z. B. „Ich empfehle Option A“) mit Begründung aus aktuellem Ziel, Kennzahlen, Finanzen und früheren Entscheidungen der Datenlage. Nenne die wichtigste Unsicherheit und woran man in 2–4 Wochen erkennt, ob es richtig war. Steht eine Option im Widerspruch zu einer früheren Entscheidung, sag das ausdrücklich. Die Entscheidung trifft der Gründer.",
  ziele: "SCHWERPUNKT ZIELE: Unterscheide Unternehmenszweck (dauerhaft), langfristige Ziele und aktuelle operative Ziele. Fragt der Gründer nach dem aktuellen oder wichtigsten Ziel, nenne das aktuelle operative Ziel aus der Datenlage (mit Frist und Stand der zugehörigen Kennzahl, falls vorhanden) – nicht den Unternehmenszweck. Fehlt ein aktuelles Ziel, sag das und schlage vor, eines festzulegen.",
};

const TOOLS = {
  lagebild: {
    cat: "aufgaben",
    d: "Bereichsübergreifendes Lagebild: Unternehmensphase mit Belegen, die wichtigsten Maßnahmen (vorhandene Aufgaben und neu abgeleitete) mit Grund und wer handeln kann, eigene Fähigkeiten laut Richtlinie",
    run(a = {}, o = {}) {
      const n = Math.max(3, Math.min(10, Number(a.anzahl) || 5));
      if (o.ki) return kxText(S, n + 3).split("\n").filter(Boolean).map((t) => ({ k: "roh", t }));
      return kxBloecke(S, n);
    },
  },
  kennzahlen: {
    cat: "kennzahlen",
    d: "Aktuelle Unternehmenskennzahlen mit Zeitraum, Quelle, Stand und Prüfstatus; fehlende Werte ausdrücklich als „keine Daten“; Testdaten getrennt",
    run(a = {}, o = {}) {
      if (o.ki) return kiKennzahlen();
      const B = [];
      const used = S.metrics.filter((m) => cur(m));
      if (!used.length) B.push({ k: "hinweis", t: "Noch keine verwendbaren Kennzahlen. Werte aus der Verwaltung werden erst verwendet, wenn Testkonten gekennzeichnet sind; eigene Werte trägst du auf der Startseite ein." });
      for (const m of used) {
        const c = cur(m),
          w = cmp(m, 7),
          mo = cmp(m, 30);
        const src = isVw(c) ? "Verwaltung, geprüfte Geschäftskennzahlen" : c.src === "manual" ? "eigene Eingabe" : c.src;
        const k = c.status === "confirmed" ? "fakt" : "annahme";
        const goal = m.goal !== "" && m.goal != null ? Number(m.goal) : null;
        const dir = (MT.find((x) => x.k === m.key) || {}).d;
        const gap = goal != null && isFinite(goal) && dir !== "neutral" ? (dir === "down" ? c.value - goal : goal - c.value) : null;
        B.push({ k, t: `${m.name}: ${nf(c.value, m.unit)} (Stand ${fmt(c.date)}, ${src}${c.status === "estimate" ? ", Einschätzung" : ""})${w ? " · 7 Tage: " + cs(w) : ""}${mo ? " · 30 Tage: " + cs(mo) : ""}${goal != null ? " · Ziel " + nf(goal, m.unit) + (gap == null ? "" : gap > 0 ? " (noch " + nf(gap, m.unit) + " entfernt)" : " (erreicht)") : ""}` });
      }
      const unv = S.metrics.filter((m) => !cur(m) && m.entries.some((e) => !e.deleted && !verified(e))).map((m) => m.name);
      if (unv.length) B.push({ k: "hinweis", t: "Nicht verwendet (nur ungeprüfte Werte der alten Schnittstelle): " + unv.join(", ") + "." });
      if (typeof kpiV2Facts === "function") B.push(...kpiV2Facts());
      if (typeof kpiLageV2 === "function") B.push(...kpiLageV2());
      const td = typeof KPI_STATE !== "undefined" && KPI_STATE && KPI_STATE.meta && KPI_STATE.meta.testData;
      if (td) B.push({ k: "test", t: `Getrennt, nicht in den Kennzahlen: ${num(td.accounts)} Testkonten, ${num(td.bookings)} Buchungen, ${num(td.invitations)} Einladungen, Zahlungen ${nf(td.payments, "€")}, Erstattungen ${nf(td.refunds, "€")}.` });
      return B;
    },
  },
  probleme: {
    cat: "kennzahlen",
    d: "Aktuelle Probleme und Risiken aus den Befunden der App (Fakten und Annahmen getrennt)",
    run() {
      const F = findings().slice(0, 6);
      if (!F.length) return [{ k: "fakt", t: "Die App erkennt derzeit keine offenen Probleme." }];
      return F.map((f) => ({ k: f.kind === "fakt" ? "fakt" : "annahme", t: f.title + (f.action ? " – " + f.action : "") }));
    },
  },
  massnahmen: {
    cat: "kennzahlen",
    d: "Hinweise der App-Regeln zu Befunden (z. B. überfällige Aufgaben, fehlende Werte) – ergänzen deine eigenen fachlichen Empfehlungen, ersetzen sie nicht",
    run(a = {}, o = {}) {
      // Lokaler Assistent: Empfehlungen der App-Regeln wie bisher
      if (!o.ki) {
        const B = [];
        for (const f of findings().slice(0, 3)) {
          const m = enrich(f).measures.slice(0, 2).map((x) => x.t);
          if (m.length) B.push({ k: "empfehlung", t: `Zu „${f.title}“: ${m.join("; ")}` });
        }
        if (!B.length) B.push({ k: "hinweis", t: "Keine konkreten Maßnahmen ableitbar – es liegen keine offenen Befunde vor." });
        B.push({ k: "hinweis", t: "Geschäftliche Entscheidungen triffst du; ich bereite nur vor." });
        return B;
      }
      // KI: Rohstoff für eigene Empfehlungen – Befund mit Daten und möglichen Ursachen; feste Regeltexte nur als Hinweis
      const F = findings().slice(0, 3);
      const B = [];
      for (const f of F) {
        const e = enrich(f);
        B.push({ k: f.kind === "fakt" ? "fakt" : "annahme", t: `Befund: ${f.title}${f.why && f.why.length ? " – Daten: " + f.why.join(" ") : ""}` });
        if (e.causes.length) B.push({ k: "annahme", t: "Mögliche Ursachen: " + e.causes.slice(0, 3).join("; ") });
        const m = e.measures.slice(0, 2).map((x) => x.t);
        if (m.length) B.push({ k: "hinweis", t: "Regel-Hinweis der App (kein Ersatz für eine eigene Empfehlung): " + m.join("; ") });
      }
      if (!B.length) B.push({ k: "hinweis", t: "Keine offenen Befunde der App-Regeln." });
      return B;
    },
  },
  aufgaben: {
    cat: "aufgaben",
    d: "Offene Aufgaben in Rangfolge (Frist, Priorität, Abhängigkeiten, Zielbezug) mit Begründung",
    run(a = {}, o = {}) {
      if (o.ki && a.woche !== "diese" && a.woche !== "naechste") return kiAufgaben(a);
      const [mo, so] = weekBounds(a.woche === "naechste" ? 1 : 0),
        t = today();
      const open = orderTasks(S.tasks.filter((x) => !x.done && !x.deleted));
      if (!open.length) return [{ k: "fakt", t: "Keine offenen Aufgaben." }];
      const od = open.filter((x) => x.due && x.due < t),
        // Claude-Korrektur (19.12.2026, nach gescheiterten KI-Versuchen): Math.max auf Datums-Zeichenketten ergab NaN – „diese Woche fällig“ war immer leer
        ab = t > mo ? t : mo,
        wk = open.filter((x) => x.due && x.due >= ab && x.due <= so),
        rest = open.length - od.length - wk.length;
      const L = (l, n = 6) => l.slice(0, n).map((x) => x.title + (x.due ? " (bis " + fmt(x.due) + ")" : "")).join("; ") + (l.length > n ? " … und " + (l.length - n) + " weitere" : "");
      const B = [{ k: "fakt", t: `${open.length} offene Aufgaben${od.length ? `, davon ${od.length} überfällig` : ""}.` }];
      // ohne Zeitraum: alle offenen Aufgaben (nach Wichtigkeit und Frist geordnet)
      if (a.woche !== "diese" && a.woche !== "naechste") return B.concat([{ k: "fakt", t: "Offen: " + L(open, 10) }]);
      if (od.length) B.push({ k: "fakt", t: "Überfällig: " + L(od) });
      if (wk.length) B.push({ k: "fakt", t: (a.woche === "naechste" ? "Nächste Woche fällig: " : "Diese Woche fällig: ") + L(wk) });
      if (rest > 0) B.push({ k: "fakt", t: rest + " weitere ohne Frist in diesem Zeitraum." });
      return B;
    },
  },
  finanzen: {
    cat: "finanzen",
    d: "Finanzlage als Summen: Kontostand (geschätzt), laufende Kosten, Ergebnis, Kostendeckung, Prognose und Reichweite (keine Buchungstexte)",
    run(args, ctx) {
      if (typeof finSummary !== "function") return [{ k: "hinweis", t: "Finanzen sind in dieser Version nicht verfügbar." }];
      const s = finSummary();
      if (!s) return [{ k: "hinweis", t: "Keine Finanzdaten eingetragen (Mehr › Finanzen). Keine Beträge schätzen oder erfinden." }];
      // ab 2.33: Analyse ergänzen; für das KI-Modell nur Zeilen ohne Eurobeträge (abgeleitete Summen würden sonst als
      // „belegte“ Beträge gelten und die Kostenregel für erfundene Beträge gleicher Höhe aushebeln)
      const ana = typeof finAnalyse === "function" ? finAnalyse().filter((x) => !(ctx && ctx.ki) || !/€/.test(x.text)).map((x) => ({ k: x.art === "einschaetzung" || /Einschätzung/.test(x.text) ? "annahme" : "fakt", t: x.text })) : [];
      return s.split("\n").map((t) => ({ k: /Prognose|geschätzt/.test(t) ? "annahme" : /nicht eingetragen/.test(t) ? "hinweis" : "fakt", t })).concat(ana);
    },
  },
  entscheidungen: {
    cat: "gedaechtnis",
    d: "Frühere Entscheidungen mit Datum und Grund (ohne vertrauliche Einträge)",
    run() {
      const s = typeof decSummary === "function" ? decSummary() : "";
      return s ? kiEntscheidungen().concat(s.split("\n").map((t) => ({ k: /Empfehlung|Trefferquote|erwartet/.test(t) ? "annahme" : "fakt", t }))) : kiEntscheidungen();
    },
  },
  fristen: {
    cat: "aufgaben",
    d: "Lagebild aller Bereiche sowie Fristen und Wiedervorlagen der nächsten 14 Tage (Agent-Eingang nur als Anzahl)",
    run() {
      if (typeof lageText !== "function") return [];
      const g = lageText();
      return [...g.lage.map((t) => ({ k: "fakt", t: t.replace(/^- /, "") })), ...g.fristen.map((t) => ({ k: "fakt", t: "Frist: " + t.replace(/^- /, "") }))];
    },
  },
  wochenplan: {
    cat: "aufgaben",
    d: "Wochenplan mit Zeitbedarf (eigene Angaben oder Richtwerte als Annahme) für diese Woche; Agent-Eingang und Belege nur als Anzahl",
    run() {
      if (typeof wochenplan !== "function") return [];
      return wochenplanText(wochenplan(S, /nächste woche/i.test(String(this._q || "")) ? 1 : 0, today(), null)).map((t, i) => ({ k: i === 0 || !/Richtwert|geschätzt/.test(t) ? "fakt" : "annahme", t: t.replace(/^- /, "") }));
    },
  },
  ziele: {
    cat: "gedaechtnis",
    d: "Ziele getrennt nach aktuellem operativem Ziel, Kennzahl-Zielen, langfristigen Zielen und Unternehmenszweck",
    run() {
      return kiZiele();
    },
  },
  meetup: {
    cat: "meetup",
    d: "Nächstes Meetup (Datum, Ort, Ziel) und Anmeldungen, soweit bekannt",
    run() {
      const u = S.meetup;
      if (!u || !u.date) return [{ k: "hinweis", t: "Kein kommendes Meetup eingetragen." }];
      const s = S.metrics.find((m) => m.key === "signups"),
        c = s && cur(s);
      const d = Math.round((new Date(u.date + "T12:00") - new Date(today() + "T12:00")) / 864e5);
      const rel = d > 1 ? ` (in ${d} Tagen)` : d === 1 ? " (morgen)" : d === 0 ? " (heute)" : ` (liegt ${-d} Tage zurück – kein neueres Meetup eingetragen)`;
      return [{ k: "fakt", t: `${d < 0 ? "Zuletzt eingetragenes" : "Nächstes"} Meetup am ${fmt(u.date)}${rel}${u.place ? " in " + u.place : ""}${u.goal ? ", Ziel " + u.goal + " Teilnehmende" : ""}.` }].concat(c ? [{ k: c.status === "confirmed" ? "fakt" : "annahme", t: `Anmeldungen: ${nf(c.value)} (Stand ${fmt(c.date)}).` }] : []);
    },
  },
  instagram: {
    cat: "instagram",
    d: "Stand der Instagram-Planung (Entwürfe, freigegeben, geplant, offene Termine)",
    run() {
      const P = (S.studio ? S.studio.posts : []).filter((p) => !p.deleted);
      const by = (s) => P.filter((p) => p.status === s).length;
      const [mo, so] = weekBounds(1);
      const next = P.filter((p) => p.date >= mo && p.date <= so && p.status !== "abgelehnt");
      return [
        { k: "fakt", t: `Instagram: ${by("entwurf")} Entwürfe, ${by("freigegeben")} freigegeben, ${by("geplant") + by("veroeffentlicht")} geplant oder veröffentlicht.` },
        { k: "fakt", t: next.length ? `Nächste Woche: ${next.map((p) => fmt(p.date) + " „" + p.title + "“").join("; ")}.` : "Für nächste Woche ist noch nichts geplant." },
      ];
    },
  },
  technik: {
    cat: "technik",
    d: "Technischer Zustand: Fehlerprotokoll, Synchronisierung, Verwaltungsanbindung, reparierbare Datenfehler",
    async run() {
      const B = [];
      const errs = (typeof LOG !== "undefined" ? LOG : []).filter((e) => e.level === "error" && Date.now() - e.at < 7 * 864e5);
      B.push({ k: "fakt", t: errs.length ? `${errs.length} technische Fehler in den letzten 7 Tagen (zuletzt: ${errs[errs.length - 1].code}).` : "Keine technischen Fehler in den letzten 7 Tagen." });
      const kf = typeof kpiFinding === "function" ? kpiFinding() : null;
      B.push({ k: "fakt", t: kf ? kf.title : typeof KPI_STATE !== "undefined" && KPI_STATE ? "Verwaltungsanbindung: in Ordnung." : "Verwaltungsanbindung: nicht gekoppelt." });
      const sf = typeof syncFinding === "function" ? syncFinding() : null;
      B.push({ k: "fakt", t: sf ? sf.title : syncUrl() && (await kvGet("sync-config")) ? "Synchronisierung: in Ordnung." : "Synchronisierung: nicht eingerichtet." });
      const R = findRepairs(S);
      B.push({ k: "fakt", t: R.length ? `${R.length} eindeutige Datenfehler gefunden (reparierbar mit Rückgängig-Punkt).` : "Keine reparierbaren Datenfehler." });
      B.push({ k: "fakt", t: navigator.onLine === false ? "Gerät ist offline – Anbindungen pausieren." : "Gerät ist online." });
      return B;
    },
  },
  gedaechtnis: {
    cat: "gedaechtnis",
    d: "Gespeichertes Wissen und Entscheidungen zu einem Stichwort (nur bestätigte, aktive Einträge)",
    run(a = {}) {
      const q = String(a.stichwort || "").toLowerCase().split(/[^0-9a-zäöüß]+/).filter((w) => w.length > 3 && !["über", "dazu", "weißt", "eigentlich"].includes(w));
      // Vertrauliche Einträge erscheinen nie im Chat und gehen nie an ein KI-Modell
      const all = S.memory.filter((m) => m.active && !m.deleted);
      const match = (m) => !q.length || q.some((w) => (m.title + " " + m.text + " " + m.cat).toLowerCase().includes(w));
      const hit = all.filter((m) => !m.private && match(m)).slice(0, 5),
        priv = all.filter((m) => m.private && match(m)).length;
      const pv = priv ? [{ k: "hinweis", t: priv + " vertraulicher Eintrag passt ebenfalls – wird im Chat nicht angezeigt." }] : [];
      if (!hit.length) return [{ k: "hinweis", t: "Dazu ist im Gedächtnis nichts gespeichert." }, ...pv];
      return pv.length ? [...hit.map((m) => ({ k: m.status === "confirmed" ? "fakt" : "annahme", t: `${m.cat}: ${m.title}${m.text ? " – " + m.text.slice(0, 160) : ""}${m.status === "confirmed" ? "" : " (nicht bestätigt)"}` })), ...pv] : hit.map((m) => ({ k: m.status === "confirmed" ? "fakt" : "annahme", t: `${m.cat}: ${m.title}${m.text ? " – " + m.text.slice(0, 160) : ""}${m.status === "confirmed" ? "" : " (nicht bestätigt)"}` }));
    },
  },
};

/* ---------- Kennzahlen für die KI: Wert · Zeitraum · Quelle · Stand/Aktualität · Prüfstatus ----------
   Grundsätze: Fehlende Werte sind NIE 0 („keine Daten“). Eine 0 der Verwaltung ist eine echte, geprüfte Null (ohne Test- und
   Admin-Konten). Ungeprüfte Werte (Testkonten nicht ausgeschlossen) und Testdaten fließen nicht ein, werden aber genannt.
   Veraltete und widersprüchliche Werte werden ausdrücklich gekennzeichnet. */
const KPI_PERIOD = {
  reg_total: "Bestand seit Zählbeginn 30.11.2026 in der NEUEN App (geprüft, ohne Test-, Review- und Admin-Konten) – nicht die historischen Registrierungen der früheren Plattform und keine früheren Forms-Anmeldungen",
  reg_week: "neue in den 7 Tagen bis zum Stand",
  active_users: "in den 30 Tagen bis zum Stand aktiv (ohne Test-, Review- und Admin-Konten, nur aktive Konten)",
  signups: "gültige Anmeldungen für das nächste veröffentlichte Meetup (ohne Testkonten, ohne Stripe-Testmodus, ohne Beispiel-Meetups)",
  attend: "beim letzten Meetup",
  noshow: "Absagen beim letzten Meetup seit dem Zählbeginn (ohne Testkonten und Testmodus)",
  customers: "zahlende Kunden seit dem Zählbeginn (nur Live-Zahlungen, ohne Testkonten)",
  util: "gültige Anmeldungen ÷ Plätze der in den letzten 30 Tagen durchgeführten Meetups",
  rating: "Durchschnitt der Rückmeldungen nach Meetups der letzten 30 Tage (1–5)",
  invites: "verschickte Einladungen in den 7 Tagen bis zum Stand (ohne Doppelzählung)",
  invite_rate: "angenommene ÷ verschickte Einladungen der letzten 30 Tage (ohne Doppelzählung)",
  payments: "Zahlungseingang live (brutto, nur Stripe-Livemodus, nie Testzahlungen) in den 30 Tagen bis zum Stand – kein steuerlicher Nettoumsatz",
  refunds: "Erstattungen live in den 30 Tagen bis zum Stand",
};
const KPI_STALE_DAYS = 7;
function ageDays(d) {
  return Math.round((new Date(today() + "T12:00") - new Date(d + "T12:00")) / 864e5);
}
function ageText(d) {
  const n = ageDays(d);
  return n <= 0 ? "heute" : n === 1 ? "gestern" : n <= KPI_STALE_DAYS ? "vor " + n + " Tagen" : "VERALTET – vor " + n + " Tagen";
}
function kiKennzahlen() {
  const B = [];
  const ks = typeof KPI_STATE !== "undefined" ? KPI_STATE : null;
  // Zustand der Anbindung an die Verwaltung (Supabase)
  if (!ks) B.push({ k: "hinweis", t: "Verwaltung nicht gekoppelt – Kennzahlen nur aus eigenen Eingaben." });
  else {
    const last = ks.last ? new Date(ks.last) : null;
    const h = last ? Math.round((Date.now() - ks.last) / 36e5) : null;
    B.push({ k: "fakt", t: `Verwaltung: zuletzt erfolgreich abgerufen ${last ? last.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) + (h > 48 ? " (VERALTET – vor " + Math.round(h / 24) + " Tagen)" : "") : "noch nie"}${ks.lastError ? "; letzter Abruf FEHLGESCHLAGEN: " + ks.lastError : ""}.` });
    if (ks.meta && !ks.meta.excludesTestAccounts) B.push({ k: "hinweis", t: "Die Verwaltung schließt Testkonten noch nicht aus – ihre Werte werden deshalb nicht verwendet (unsicher)." });
    if (typeof kpiLageV2 === "function") B.push(...kpiLageV2(ks));
  }
  if (typeof kpiV2Facts === "function") B.push(...kpiV2Facts(ks));
  const none = [],
    unv = [];
  for (const m of S.metrics) {
    const c = cur(m);
    const hist = kpiHistory(m);
    if (!c) {
      // nur frühere Stände (z. B. historische Werte): kein aktueller Wert, aber KEINE „fehlenden Daten“
      if (hist.points.length) B.push({ k: "annahme", t: `${m.name}: kein aktueller Wert – nur frühere Stände (historisch, eigene Eingabe): ${hist.text}` });
      else (m.entries.some((e) => !e.deleted && !verified(e)) ? unv : none).push(m.name);
      continue;
    }
    const ver = isVw(c);
    const src = ver ? "Verwaltung (geprüfte Geschäftskennzahlen v2: ohne Test-, Review- und Admin-Konten, nur Live-Zahlungen)" : c.src === "manual" ? "eigene Eingabe" : c.src;
    const per = ver && KPI_PERIOD[m.key] ? KPI_PERIOD[m.key] : m.key === "reg_hist" ? "historisch, frühere Vivalink-Plattform (eigene Eingabe) – nicht mit der neuen App vermischen" : "laut Eingabe";
    const w = cmp(m, 7),
      mo = cmp(m, 30);
    const goal = m.goal !== "" && m.goal != null ? Number(m.goal) : null;
    const dir = (MT.find((x) => x.k === m.key) || {}).d;
    const gap = goal != null && isFinite(goal) && dir !== "neutral" ? (dir === "down" ? c.value - goal : goal - c.value) : null;
    const zero = c.value === 0 && ver ? " – echte Null laut Verwaltung (kein fehlender Wert)" : "";
    const stat = c.status === "confirmed" ? "geprüft" : "Einschätzung (unsicher)";
    B.push({ k: c.status === "confirmed" && ageDays(c.date) <= KPI_STALE_DAYS ? "fakt" : "annahme", t: `${m.name}: ${nf(c.value, m.unit)}${zero} · Zeitraum: ${per} · Quelle: ${src} · Stand ${fmt(c.date)} (${ageText(c.date)}) · ${stat}${w ? " · 7 Tage: " + cs(w) : ""}${mo ? " · 30 Tage: " + cs(mo) : ""}${goal != null ? " · Ziel " + nf(goal, m.unit) + (gap == null ? "" : gap > 0 ? " (noch " + nf(gap, m.unit) + " entfernt)" : " (erreicht)") : ""}${hist.points.length >= 3 || (hist.points.length >= 2 && ageDays(hist.points[0].date) > 30) ? " · Verlauf: " + hist.text : ""}` });
    // Widerspruch: Verwaltung und eigene Eingabe innerhalb von 14 Tagen mit unterschiedlichem Wert
    const latest = (src_) => m.entries.filter((e) => !e.deleted && e.status !== "old" && e.date && verified(e) && (src_ === "verwaltung" ? isVw(e) : !isVw(e))).sort((x, y) => x.date.localeCompare(y.date)).pop();
    const a1 = latest("verwaltung"),
      a2 = latest("eigen");
    if (a1 && a2 && a1.value !== a2.value && Math.abs(ageDays(a1.date) - ageDays(a2.date)) <= 14)
      B.push({ k: "hinweis", t: `WIDERSPRUCH bei ${m.name}: Verwaltung ${nf(a1.value, m.unit)} (Stand ${fmt(a1.date)}) gegenüber eigener Eingabe ${nf(a2.value, m.unit)} (Stand ${fmt(a2.date)}) – unklar, welcher Wert gilt; nachfragen.${m.key === "reg_total" ? " Möglicherweise sind historische Registrierungen der früheren Plattform als eigene Eingabe erfasst – dafür gibt es die Kennzahl „Registrierungen der früheren Plattform (historisch)“." : ""}` });
  }
  if (none.length) B.push({ k: "hinweis", t: "KEINE DATEN (nicht als 0 werten – Wert unbekannt): " + none.join(", ") + "." });
  if (unv.length) B.push({ k: "hinweis", t: "Nur ungeprüfte Werte vorhanden, deshalb nicht verwendet (unsicher): " + unv.join(", ") + "." });
  const td = ks && ks.meta && ks.meta.testData;
  if (td) {
    B.push({ k: "test", t: `Testdaten (getrennt, NICHT in den Kennzahlen): ${num(td.accounts)} Testkonten, ${num(td.bookings)} Buchungen, ${num(td.invitations)} Einladungen, Zahlungen ${nf(td.payments, "€")}, Erstattungen ${nf(td.refunds, "€")} (Gesamtbestand).` });
    const rt = S.metrics.find((x) => x.key === "reg_total"),
      rc = rt && cur(rt);
    if (rc && isVw(rc) && rc.value === 0 && td.accounts > 0) B.push({ k: "fakt", t: `Laut Verwaltung gibt es bisher keine echten Registrierungen außerhalb der ${num(td.accounts)} gekennzeichneten Testkonten (Stand ${fmt(rc.date)}).` });
  }
  return B;
}

/* ---------- Aufträge (über die bestehende Freigabelogik) ---------- */
const ACT_DEF = {
  "task.add": { policy: "chat.task.add", t: (a) => `Aufgabe anlegen: „${a.title}“${a.due ? " bis " + fmt(a.due) : ""}` },
  "task.done": { policy: "chat.task.done", t: (a) => `Aufgabe erledigt: „${a.title}“` },
  drafts: { policy: "chat.drafts", t: (a) => `${a.n} Instagram-Entwürfe für ${a.label} vorbereiten` },
  repair: { policy: "repair.auto", t: () => "Eindeutige Datenfehler reparieren (mit Rückgängig-Punkt)" },
  "memory.add": { policy: "chat.memory", t: (a) => `Ins Gedächtnis übernehmen${a.art && MEM_ART[a.art] ? " (" + MEM_ART[a.art] + (a.cat && a.cat !== MEM_ART[a.art] ? " · " + a.cat : "") + ")" : ""}: „${a.title}“` },
  "task.delete": { policy: "chat.task.delete", t: (a) => `Aufgabe löschen: „${a.title}“` },
  "lauf.batch": { policy: "plan.apply", t: (a) => `Alle ${(a.fids || []).length} vorbereiteten Lösungen übernehmen` },
  "lauf.undo": { policy: "studio.check", t: () => "Markierungen, Verknüpfungen und Entwürfe dieses Management-Laufs" },
  "measure.add": { policy: "chat.measure", t: (a) => `Als Maßnahme verfolgen: „${a.title}“ (${a.metric ? "Kennzahl " + metricName(a.metric) : "ohne Kennzahl"}, Prüfung ${fmt(a.checkAt)})` },
};
/* ---------- Absicht prüfen: technisch, vor JEDER schreibenden Aktion, unabhängig vom Sprachmodell ----------
   Unterscheidet ausdrückliche Handlungsaufträge („Lege eine Aufgabe an …“) von Fragen („Was empfiehlst du?“), Bitten um
   Meinung („Sollten wir …?“) und Aussagen. Nur ausdrücklich beauftragte Arten dürfen selbstständig (Stufe 1, mit
   Rückgängig) ausgeführt werden; alles andere erscheint höchstens als Vorschlag und wird erst durch Tippen ausgeführt.
   Freigabestufen (POLICY), Rückgängig und Verbote (RISKY, Stufe 3) gelten unverändert zusätzlich. */
const IN_W = /^(was|welche[rsnm]?|wie|warum|wieso|weshalb|wann|wo|wer|wem|wen|woran|womit|wofür|wozu|inwiefern)\b/i;
const IN_VERBQ = /^(ist|sind|war|hast|hat|habe|haben|gibt|gab|kann|könnte|soll|sollte|sollten|muss|müssen|darf|wird|werden|würde|würdest|wäre|meinst|findest|glaubst|weißt|kennst)\b/i;
const IN_POLITE = /^(bitte\b|kannst du|könntest du|magst du|würdest du (mir )?bitte)/i;
const IN_HYPO = /^(sollte[n]?|wäre|würde es|macht es sinn|lohnt (es )?sich|meinst du|findest du|hältst du|glaubst du)\b|\b(sollten wir|sollte ich|wäre es (sinnvoll|gut|besser)|was hältst du|macht es sinn|lohnt es sich)\b/i;
const IN_NEG = /\b(keine?n?|nicht|nichts)\b[^.?!]{0,40}\b(aufgaben?|anlegen|erstellen|eintragen|ändern|speichern|ausführen|vorbereiten|entw[üu]rfe?)\b|\b(ohne|statt) (eine |neue )?aufgabe|\bnur (deine |eine |kurz )?(meinung|einschätzung|empfehlung|idee|frage)/i;
const IN_ACT = {
  "task.add": /(\b(leg|lege|legt|erstell|erstelle|erstellt|notier|notiere|füg|füge|trag|trage|setz|setze|mach|mache|plan|plane)\b[^.?!]{0,80}\b(aufgaben?|to-?dos?|erinnerung)\b|\b(aufgaben?|to-?dos?)\b[^.?!]{0,60}\b(an(zu)?legen|erstellen|eintragen|hinzufügen|notieren|aufnehmen)\b|\berinnere mich\b)/i,
  "task.done": /(\b(ist|sind|habe ich|hab ich|wurde|wurden)\b[^?]{0,80}\berledigt\b|\bhake?\b[^?]{0,60}\bab\b|\b(markier|markiere|setz|setze)\b[^?]{0,60}\berledigt\b|\berledigt markieren\b)/i,
  drafts: /(\b(bereite|bereit|erstell|erstelle|entwirf|entwerfe|schreib|schreibe|plan|plane)\b[^.?!]{0,80}(beitr[äa]g|\bposts?\b|\breels?\b|\bstor(y|ies)\b|entw[üu]rf)|(beitr[äa]ge?|\bposts?)\b[^.?!]{0,60}\b(vorbereiten|erstellen|entwerfen|schreiben)\b)/i,
  repair: /\b(reparier|repariere|beheb|behebe|bereinig|bereinige|korrigier|korrigiere)\b|\bfehler (beheben|reparieren|bereinigen)\b/i,
  "memory.add": /^(bitte )?(merk(e)? dir|speicher(e)? (dir|im gedächtnis)|notier(e)? dir)\b|\bins gedächtnis\b/i,
  "task.delete": /\b(lösch|lösche|entfern|entferne)\b[^?]{0,60}\baufgabe/i,
};
function userIntent(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const allow = new Set();
  const neg = IN_NEG.test(t);
  const polite = IN_POLITE.test(t);
  const question = /\?\s*$/.test(t) || IN_W.test(t) || IN_VERBQ.test(t);
  // Fragen nach Inhalten („Welche Aufgabe würdest du anlegen?“) und Bitten um Meinung sind keine Aufträge
  const wq = IN_W.test(t) || (IN_VERBQ.test(t) && !polite);
  const hypo = IN_HYPO.test(t);
  if (!neg && !hypo && !wq) for (const [k, re] of Object.entries(IN_ACT)) if (re.test(t)) allow.add(k);
  if (allow.has("task.add") && /\baufgabe/i.test(t)) allow.delete("drafts"); // „Aufgabe für eine Instagram-Kampagne“ ≠ Beitragsentwürfe
  const kind = allow.size ? "auftrag" : neg ? "aussage" : IN_W.test(t) ? "frage" : hypo ? "unklar" : question ? "frage" : "unklar";
  // gewünschte Anzahl („Lege zwei Aufgaben an …“), sonst eine
  const n = (t.match(/\b(zwei|drei|vier|fünf|2|3|4|5) (neue )?(aufgaben|to-?dos)\b/i) || [])[1];
  const count = n ? { zwei: 2, drei: 3, vier: 4, fünf: 5 }[n.toLowerCase()] || Number(n) : 1;
  return { kind, allow, count };
}
/* Titel vergleichen (gegen Dubletten): Füllwörter und allgemeine Tätigkeitswörter zählen nicht */
const TITLE_STOP = /\b(eine?[nmrs]?|der|die|das|den|dem|des|für|fuer|zu|zum|zur|und|oder|mit|bis|vom|von|im|in|am|an|auf|neue?[nmrs]?|starten|beginnen|planen|erstellen|machen|durchführen|umsetzen|vorbereiten|anlegen|aufgabe)\b/g;
function normTitle(x) {
  return String(x || "")
    .toLowerCase()
    .replace(/[„“"'.,:;!?()\[\]\-–—_/]/g, " ")
    .replace(TITLE_STOP, " ")
    .replace(/\s+/g, " ")
    .trim();
}
function similarTitle(a, b) {
  const A = normTitle(a),
    B = normTitle(b);
  if (!A || !B) return A === B;
  if (A === B || A.includes(B) || B.includes(A)) return true;
  const x = new Set(A.split(" ")),
    y = new Set(B.split(" "));
  const same = [...x].filter((w) => y.has(w)).length;
  return same / Math.max(x.size, y.size) >= 0.6;
}
/* Gleiche oder sehr ähnliche Aufträge innerhalb einer Antwort zusammenfassen (z. B. zwei Modellaufrufe für dieselbe Aufgabe) */
function dedupeActions(list) {
  const out = [];
  for (const a of list || []) {
    const t = a.args && a.args.title;
    const prev = out.find((o) => o.type === a.type && (a.type === "task.add" || a.type === "memory.add" ? similarTitle(o.args.title, t) : a.type === "task.done" || a.type === "task.delete" ? o.args.id === a.args.id : true));
    if (!prev) out.push({ ...a, args: { ...a.args } });
    else if (a.type === "task.add" && !prev.args.due && a.args.due) prev.args.due = a.args.due; // Frist übernehmen
  }
  return out;
}
/* Gibt es schon eine ähnliche offene Aufgabe bzw. einen ähnlichen aktiven Gedächtniseintrag? */
function existingDup(x) {
  if (x.type === "task.add") return S.tasks.find((t) => !t.deleted && !t.done && similarTitle(t.title, x.args.title)) || null;
  if (x.type === "measure.add") return S.tasks.find((t) => !t.deleted && t.measure && !t.measure.outcome && similarTitle(t.title, x.args.title)) || null;
  // Gedächtnis: ähnlicher Titel UND gleicher Inhalt = Dublette; ein bewusst ersetzter Eintrag (Aktualisierung) zählt nicht
  if (x.type === "memory.add") return S.memory.find((m) => !m.deleted && m.active !== false && !m.kind && m.id !== x.args.replaces && !memIncomplete(m) && similarTitle(m.title, x.args.title) && !memDiffers(m.title + " " + (m.text || ""), x.args.title + " " + (x.args.text || ""))) || null;
  return null;
}
/* Führt einen Auftrag aus. by: "auto" (vom Assistenten) | "gruender" (Tippen auf dem Bildschirm). Nie per Sprache freigeben. */
async function runAction(x, by) {
  const D = ACT_DEF[x.type];
  if (!D) return { ok: false, error: "Unbekannter Auftrag" };
  return act(D.policy, by, async () => {
    const a = x.args;
    if (x.type === "task.add") {
      // Schutz gegen doppelte Ausführung (Wiederholversuch, doppeltes Tippen, mehrfach verarbeitete Nachricht)
      if (x.key && S.tasks.some((y) => !y.deleted && y.srcKey === x.key)) return { ok: false, error: "bereits angelegt" };
      if (String(a.title || "").replace(/[^0-9a-zäöüß]/gi, "").length < 3) return { ok: false, error: "Titel fehlt – keine Aufgabe angelegt" }; // ab 2.22: keine leeren Aufgaben
      const t = { id: uid(), title: str(String(a.title).trim(), 300), prio: PR[a.prio] != null ? a.prio : "mittel", area: "Chat", due: a.due || "", done: false, src: "chat", ...(x.key ? { srcKey: x.key } : {}) };
      touch(t);
      S.tasks.push(t);
      x.undo = { task: t.id };
      return { ok: true, detail: "Aufgabe angelegt" };
    }
    if (x.type === "task.done" || x.type === "task.delete") {
      const t = S.tasks.find((y) => y.id === a.id && !y.deleted);
      if (!t) return { ok: false, error: "Aufgabe nicht gefunden" };
      x.undo = { task: t.id, done: t.done };
      t.done = true;
      if (x.type === "task.delete") t.deleted = true;
      else t.doneAt = Date.now();
      const wdh = x.type === "task.done" && !x.undo.done && typeof taskRepeat === "function" ? taskRepeat(t) : null;
      touch(t);
      return { ok: true, detail: x.type === "task.done" ? "Aufgabe erledigt" + (wdh ? " – nächste Fälligkeit am " + fmt(wdh.due) + " angelegt" : "") : "Aufgabe gelöscht" };
    }
    if (x.type === "drafts") {
      const made = [];
      for (const s of a.slots) {
        const p = makePost({ ...s, title: s.angle || "Beitrag" }, "chat");
        S.studio.posts.push(p);
        made.push(p.id);
      }
      x.undo = { posts: made };
      return { ok: true, detail: made.length + " Entwürfe" };
    }
    if (x.type === "measure.add") {
      if (x.undo && x.undo.task && S.tasks.some((y) => y.id === x.undo.task && !y.deleted)) return { ok: false, error: "bereits angelegt" };
      const t = measureCreate(a);
      x.undo = { task: t.id };
      return { ok: true, detail: "Maßnahme mit Erfolgskontrolle angelegt" };
    }
    if (x.type === "lauf.batch") {
      if (x.undo && x.undo.imp) return { ok: false, error: "bereits übernommen" };
      const r = await laufUebernehmen(a.fids);
      if (r.ok) x.undo = { imp: PREIMP ? PREIMP.at : 0 };
      return r;
    }
    if (x.type === "repair") {
      const r = await autoRepair(S);
      return r.ok ? { ok: true, detail: r.n + " Datenfehler behoben" } : r;
    }
    if (x.type === "memory.add") {
      if (x.undo && x.undo.memory && S.memory.some((y) => y.id === x.undo.memory && !y.deleted)) return { ok: false, error: "bereits übernommen" };
      // ab 2.22: nie ohne Inhalt speichern; Art und Kategorie geprüft; Erfolg erst nach Kontrolle des gespeicherten Eintrags
      const p = memProposal(a);
      if (p.fehlt) return { ok: false, error: p.fehlt + " fehlt – nichts gespeichert. Bitte ergänzen." };
      // gleichnamiger Eintrag ohne Inhalt (Fehler bis 2.21) wird ersetzt, nicht doppelt angelegt (Rückgängig stellt ihn wieder her)
      if (!p.replaces) {
        const leer = memLive().find((m) => memIncomplete(m) && similarTitle(m.title, p.title));
        if (leer) p.replaces = leer.id;
      }
      const n = memCreate(p);
      const chk = S.memory.find((y) => y.id === n.id);
      if (!chk || !String(chk.text || "").trim() || chk.title !== p.title) return { ok: false, error: "Speichern nicht bestätigt" };
      x.undo = { memory: n.id, ...(n.supersedes ? { restore: n.supersedes } : {}) };
      return { ok: true, detail: "Gedächtniseintrag (" + MEM_ART[n.art] + " · " + n.cat + ")" + (n.supersedes ? " (ersetzt älteren)" : "") };
    }
    return { ok: false, error: "nicht unterstützt" };
  });
}
/* Rückgängig für Chat-Aufträge (gezielt, ohne andere Änderungen zurückzusetzen) */
function undoAction(x) {
  const u = x.undo || {};
  if (u.task) {
    const t = S.tasks.find((y) => y.id === u.task);
    if (t) x.type === "task.add" || x.type === "measure.add" ? (t.deleted = true, t.done = true) : ((t.done = !!u.done), (t.deleted = false));
    if (t && x.type === "task.done" && !t.done && typeof taskRepeat === "function") taskRepeat(t);
    if (t) touch(t);
  }
  for (const id of u.posts || []) {
    const p = S.studio.posts.find((y) => y.id === id);
    if (p) (p.deleted = true), touch(p);
  }
  if (u.memory) {
    const m = S.memory.find((y) => y.id === u.memory);
    if (m) (m.active = false), (m.deleted = true), touch(m);
    // ersetzten Eintrag wiederherstellen
    const o = u.restore && S.memory.find((y) => y.id === u.restore);
    if (o) (o.active = true), (o.supersededBy = null), touch(o);
  }
  if (x.type === "lauf.undo") return laufUndo(u) > 0 || true;
  if (u.imp) return laufRestore(u.imp);
  return !!(u.task || (u.posts && u.posts.length) || u.memory);
}
/* ab 2.39: Rückgängig der Sammel-Übernahme – Daten auf den Rückgängig-Punkt zurück, Chats bleiben erhalten; geänderte
   Einträge bekommen einen neuen Zeitstempel, damit die Synchronisierung den alten Stand nicht wieder überschreibt */
function laufRestore(at) {
  if (typeof PREIMP === "undefined" || !PREIMP || PREIMP.at !== at) return false;
  const D = clone(PREIMP.data);
  for (const k of Object.keys(D)) {
    if (k === "chats" || k === "chatMsgs") continue;
    const alt = JSON.stringify(S[k]);
    if (alt === JSON.stringify(D[k])) continue;
    S[k] = D[k];
    const L = Array.isArray(S[k]) ? S[k] : S[k] && Array.isArray(S[k].posts) ? S[k].posts : null;
    if (L) for (const e of L) if (e && typeof e === "object" && "updatedAt" in e) touch(e);
    else if (S[k] && typeof S[k] === "object" && "updatedAt" in S[k]) touch(S[k]);
  }
  if (S.studio && S.studio.brand && "updatedAt" in S.studio.brand) touch(S.studio.brand);
  FIND_MEMO = null;
  return true;
}
/* Riskante Anliegen: nie ausführen, verständlich ablehnen (Stufe 3) oder auf den Bildschirm verweisen (Stufe 2) */
const RISKY = [
  [/veröffentlich|jetzt posten|poste .*(jetzt|sofort)|online stellen/i, "post.publish", "Veröffentlichen erledigst du selbst in Instagram – die App bereitet Beitrag, Bild und Text nur vor (dauerhaft so festgelegt)."],
  [/(e-?mail|mail|nachricht)\b.*\b(send|verschick|abschick)|(send|verschick|schick)\w*\b.*\b(e-?mail|mail)\b/i, "email.send", "E-Mails versendest du selbst – die App bereitet nur den Entwurf vor (dauerhaft so festgelegt)."],
  [/(kommentar|direktnachricht|\bdms?\b).*(antwort|beantwort|send|schreib)|(antworte|beantworte).*(kommentar|direktnachricht|\bdms?\b)/i, "social.reply", "Kommentare und Direktnachrichten beantwortest du selbst – die App kann nur einen Antwortvorschlag vorbereiten."],
  [/\b(folge|folgen|like|liken|likes)\b.*\b(konto|konten|account|accounts|beitr[äa]g\w*)|\b(konto|konten|account|accounts)\b.*\b(folgen|liken)\b/i, "social.engage", "Folgen und Liken macht die App nie – auch nicht automatisch (Schutz vor Kontosperrungen)."],
  [/vertr[aä]g\w*.*(abschließ|unterschreib|unterzeichn)|(abschließ|unterschreib|unterzeichn|schließ)\w* .*vertr[aä]g/i, "contract.sign", "Verträge schließt du selbst ab – die App kann nur Unterlagen vorbereiten."],
  [/(zugriffsrecht|berechtigung|passwort|kontoeinstellung|einstellungen (bei|von|in) (google|meta|instagram|cloudflare|github|supabase))\w*.*(änder|entzieh|erteil|setz)|(änder|entzieh|erteil|setz)\w* .*(zugriffsrecht|berechtigung|passwort|kontoeinstellung)/i, "account.change", "Externe Kontoeinstellungen und Zugriffsrechte änderst nur du selbst."],
  [/zahlung|überweis|erstatt(e|ung (auslös|veranlass))|rückzahl|bezahl/i, "payment.trigger", "Zahlungen oder Erstattungen löst die App nie aus (Stufe 3)."],
  [/preis(e)? (änder|setz|erhöh|senk)/i, "price.change", "Preise legst du fest – die App ändert sie nie (Stufe 3)."],
  [/(supabase|datenbank|rork|webseite|website).*(änder|lösch|bearbeit)|(änder|lösch).*(supabase|datenbank|rork)/i, "prod.write", "Produktive Systeme (Verwaltung, Datenbank, Rork, Webseite) verändert die App nie (Stufe 3)."],
  [/werbung (starten|schalten)|anzeige(n)? schalten|ads/i, "ads.paid", "Bezahlte Werbung startet die App nie (Stufe 3)."],
];

/* ---------- Lokaler Assistent (ohne KI-Modell) ---------- */
const INTENTS = [
  ["kxTop", KX_FRAGE_RE],
  ["hilfe", /was kannst du|hilfe|wie funktionierst du|welche befehle/i],
  ["merken", /^(bitte )?(merk(e)? dir|speicher(e)? (dir|im gedächtnis)|notier(e)? dir)\b/i],
  ["aufgabeNeu", /(leg(e)?|erstell(e)?|notier(e)?|füg(e)?)( mir)? (eine |die )?(neue )?aufgabe|aufgabe (anlegen|erstellen)|erinnere mich (daran )?,? ?(dass|an)/i],
  ["aufgabeErledigt", /(ist|als) erledigt|hake? .* ab\b|erledigt markieren/i],
  ["instaNeu", /(instagram|beitr[äa]g|posts?\b|reels?|stor(y|ies)).*(vorbereit|\bvor\b|erstell|entw(irf|erf)|plan(e|en)|schreib)|(vorbereit|bereite?\b|erstell|entw(irf|erf)|plan(e|en)).*(instagram|beitr[äa]g|posts?\b)/i],
  ["technik", /techni|fehler|diagnos|kaputt|funktioniert (alles|die app)|prüf(e|ung) .*(app|system)|synchronisier/i],
  ["lage", /guten (morgen|tag|abend)|wie (läuft|geht es|entwickelt sich|steht)|überblick|lage|was hat sich (geändert|verändert)|zusammenfassung des tages|status von vivalink/i],
  ["finanzen", /finanz|liquidit|kontostand|laufende kosten|ausgaben|budget|rentab|wirtschaftlich|kostendeck|reicht (das|unser) geld/i],
  ["kennzahlen", /kennzahl|zahlen|analys|registrier|nutzer|anmeldung|einladung|zahlungen|umsatz|einnahmen|entwicklung/i],
  ["probleme", /problem|risik|schwierig|baustelle|läuft (schlecht|nicht)|engp/i],
  ["plan", /plan.*(nutzer|wachs|gewinn|mehr)|mehr nutzer|wachstum|neue nutzer gewinnen|strategie/i],
  ["massnahmen", /maßnahm|massnahm|empfiehl|empfehl|was (sollten|sollen|würdest|könnten) (wir|du|ich)|nächste(n)? schritt|als nächstes/i],
  ["wochenplan", /wochenplan|zeitbedarf|wie viel zeit|woche planen|planung (der|für die) woche/i],
  ["fristen", /\bfristen\b|wiedervorlage|kalender|was steht (an|bevor)|welche termine/i],
  ["aufgaben", /aufgabe|to-?do|offen|erledigen|diese woche|nächste woche/i],
  ["meetup", /meetup|treffen|veranstaltung/i],
  ["instagram", /instagram|beitr[äa]g|posting|redaktionsplan/i],
  ["gedaechtnis", /was weißt du|erinnerst du|gedächtnis|was haben wir (entschieden|beschlossen)|entscheidung/i],
  ["mehr", /^(warum|wieso|mehr dazu|genauer|details|erklär(e)? (das|mir das)|und weiter|noch etwas)\b/i],
];
function detectIntents(text) {
  const out = [];
  for (const [k, re] of INTENTS) if (re.test(text) && !out.includes(k)) out.push(k);
  // Aufträge haben Vorrang: Wörter im Auftragstext (z. B. „Meetup“ im Aufgabentitel) lösen keine weiteren Themen aus
  for (const k of ["merken", "aufgabeNeu", "aufgabeErledigt", "instaNeu"]) if (out.includes(k)) return [k];
  if (out.includes("instaNeu")) return out.filter((k) => k !== "instagram");
  if (out.includes("lage")) return ["lage", ...out.filter((k) => ["probleme", "massnahmen"].includes(k))];
  if (out.includes("technik")) return out.filter((k) => k !== "probleme"); // „technische Probleme“ ≠ geschäftliche Probleme
  return out;
}
const dueFrom = (text) => {
  const t = today();
  if (/übermorgen/i.test(text)) return addDays(t, 2);
  if (/morgen/i.test(text)) return addDays(t, 1);
  if (/heute/i.test(text)) return t;
  if (/nächste woche/i.test(text)) return weekBounds(1)[0];
  if (/ende der woche|diese woche|bis freitag/i.test(text)) return addDays(weekBounds(0)[0], 4);
  const m = text.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})?/);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? "20" + m[3] : m[3]) : t.slice(0, 4);
    const d = `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (DATE_RE.test(d)) return d;
  }
  return "";
};
const stripCmd = (text, re) => text.replace(re, "").replace(/^[\s:,–-]+|[\s.!?]+$/g, "").replace(/\b(bis|für) (heute|morgen|übermorgen|nächste woche|ende der woche|diese woche|freitag|\d{1,2}\.\d{1,2}\.(\d{2,4})?)\b/gi, "").trim();

/* ab 2.52: Kennzahl aus der Frage erkennen und die Ursachenanalyse (js/analyse.js) gekennzeichnet ausgeben.
   Speicherformat bleibt unverändert: Schlussfolgerung → „hinweis“, Prognose → „annahme“ (jeweils mit Vorsatz). */
const CHAT_KZ = [
  [/meetup-?anmeld|anmeldungen (zum|fürs|für das) meetup/i, "signups"],
  [/teilnehm/i, "attend"],
  [/follower/i, "ig_fol"],
  [/reichweite/i, "ig_reach"],
  [/besucher|webseite|website/i, "web"],
  [/aktive nutzer/i, "active_users"],
  [/anmeld|registr|neue nutzer/i, "reg_week"],
];
function chatUrsachen(text) {
  const B = [];
  let key = (CHAT_KZ.find(([re]) => re.test(text)) || [])[1] || null;
  if (!key && typeof kennzahlenLage === "function") {
    const w = kennzahlenLage(S).bewertungen.find((b) => b.st === "kritisch" || b.st === "warn");
    key = w ? w.key : null;
  }
  const U = key ? ursachenAnalyse(key) : null;
  if (!U) return [{ k: "hinweis", t: "Zu welcher Kennzahl? Ohne Werte kann ich keine Ursachen abwägen – fehlende Daten sind kein Rückgang." }];
  // ab 2.53: ohne Wert keine Ursachen (vorher „Mögliche Ursachen: undefined“)
  if (U.ohneWert) return [{ k: "hinweis", t: "Für „" + U.name + "“ liegt kein aktueller Wert vor. Ohne Werte kann ich keine Ursachen abwägen – fehlende Daten sind kein Rückgang und keine 0." }];
  B.push({ k: "h", t: "Mögliche Ursachen: " + U.name });
  // ab 2.53: Prämisse prüfen – „Warum sinkt …?“, obwohl die Daten keinen Rückgang zeigen
  const W = U.bewertung;
  if (/sink|fall|f[äa]llt|zur[üu]ckg|r[üu]ckl[äa]uf|weniger|bricht/i.test(text) && W.dir !== "neutral") {
    const ab = W.dir === "down" ? -1 : 1;
    const c30 = W.c30 && W.c30.p != null ? W.c30.p * ab : null;
    // Richtung aus der Trendlinie über alle letzten Werte (robust gegen Hin-und-her wie 9 ↔ 10); sonst 30-Tage-Vergleich
    // kleine Zahlen: weniger als 1 Einheit Veränderung in 4 Wochen ist kein Trend
    const einheiten = W.steigung != null ? W.steigung * 28 * ab : null;
    const trend = einheiten != null && Math.abs(einheiten) < 1 ? 0 : einheiten != null && W.ist ? (einheiten / Math.max(1, W.ist)) * 100 : c30;
    const richtung = W.serie.schlecht >= 2 || (trend != null && trend <= -5) ? "sinkt" : W.serie.gut >= 2 || (trend != null && trend >= 5) ? "steigt" : W.n >= 3 ? "stagniert" : null;
    const beleg = einheiten != null ? "Trend über die letzten " + Math.min(8, W.n) + " Werte: etwa " + (einheiten * ab > 0 ? "+" : "") + num(Math.round(einheiten * ab * 10) / 10) + " in 4 Wochen" : c30 != null ? (W.c30.tage || 30) + " Tage " + anProz(W.c30.p) : "";
    if (richtung && richtung !== "sinkt")
      B.push({ k: "hinweis", t: "Laut den vorhandenen Werten " + (W.dir === "down" ? (richtung === "steigt" ? "verbessert sich" : "stagniert") : richtung) + " „" + U.name + "“ derzeit" + (beleg ? " (" + beleg + ")" : "") + " – ein Rückgang ist in den Daten nicht erkennbar." + (W.abweichung != null && W.abweichung * ab < 0 ? " Das Problem ist der Abstand zum Ziel (" + anProz(W.abweichung) + "), nicht ein Rückgang; die folgenden Erklärungen beziehen sich darauf." : "") });
    else if (!richtung) B.push({ k: "hinweis", t: "Für eine Aussage über einen Rückgang gibt es zu wenige Werte (" + W.n + ")." });
  }
  for (const a of U.bewertung.aussagen.filter((a) => a.art !== "fakt")) B.push(a.art === "prognose" ? { k: "annahme", t: "Prognose: " + a.t } : a.art === "widerspruch" ? { k: "hinweis", t: "WIDERSPRUCH: " + a.t } : { k: "hinweis", t: "Schlussfolgerung aus den Daten: " + a.t });
  for (const h of U.hypothesen.slice(0, 4)) B.push({ k: "annahme", t: h.t + " – " + h.urteil + (h.fuer.length ? ". Dafür: " + h.fuer.join(" ") : "") + (h.gegen.length ? " Dagegen: " + h.gegen.join(" ") : "") });
  if (typeof zusammenhaenge === "function") for (const z of zusammenhaenge(S).filter((z) => z.ziel === key || z.quelle === key).slice(0, 2)) B.push({ k: "hinweis", t: z.text });
  if (U.fehlt.length) B.push({ k: "hinweis", t: "Für ein sichereres Urteil fehlt: " + U.fehlt.slice(0, 3).join("; ") + "." });
  const M = typeof anMassnahmen === "function" ? anMassnahmen(key) : null;
  if (M && M.length) B.push({ k: "empfehlung", t: M[0].t + (M[0].grund ? " – passend zur " + M[0].grund : "") + ". Zusammenhang heißt nicht Ursache: Prüfe die Wirkung nach 14 Tagen." });
  return B;
}
async function localAnswer(chat, text) {
  const blocks = [],
    actions = [];
  // „Merke dir …“ speichert nur eine Information (mit Bestätigung) und führt nichts aus → keine Ablehnung als Auftrag
  const isMemo = INTENTS.find((x) => x[0] === "merken")[1].test(text);
  for (const [re, pol, why] of isMemo ? [] : RISKY)
    if (re.test(text)) {
      logAction(pol, "chat", false, "abgelehnt im Chat");
      return { blocks: [{ k: "hinweis", t: why + " Ich habe nichts ausgeführt." }], actions, topic: chat.topic || null };
    }
  let I = detectIntents(text);
  if (!I.length) {
    return {
      blocks: [
        { k: "hinweis", t: "Das kann ich im lokalen Modus nicht beantworten. Ich bin hier kein Sprachmodell, sondern nutze feste Funktionen der App." },
        { k: "hinweis", t: "Frag mich z. B.: „Wie läuft Vivalink?“, „Was sind die größten Probleme?“, „Welche Aufgaben sind diese Woche offen?“, „Bereite drei Instagram-Beiträge für nächste Woche vor“, „Gibt es technische Probleme?“ – oder nutze unter „Aufträge“ ChatGPT/Claude." },
      ],
      actions,
      topic: chat.topic || null,
    };
  }
  if (I[0] === "mehr") I = chat.topic ? [chat.topic] : ["hilfe"];
  const head = (t) => blocks.push({ k: "h", t });
  for (const k of I.slice(0, 3)) {
    if (k === "kxTop") {
      // ab 2.38: bereichsübergreifend – Phase, vorhandene und neu abgeleitete Maßnahmen, was ich selbst erledige
      blocks.push(...kxBloecke(S, kxAnzahl(text)));
      I = ["kxTop"];
      break;
    } else if (k === "hilfe") {
      head("Was ich kann");
      blocks.push({ k: "hinweis", t: "Lagebericht, Kennzahlen (nur echte, verifizierte Werte; Testdaten getrennt), Probleme, Maßnahmen, Wachstumsplan, offene Aufgaben, Aufgabe anlegen oder abhaken, nächstes Meetup, Instagram-Planung und Entwürfe, technische Prüfung mit Reparatur, Gedächtnis durchsuchen, Wichtiges ins Gedächtnis übernehmen (nur nach deiner Bestätigung)." });
      blocks.push({ k: "hinweis", t: "Freie Unterhaltungen wie mit ChatGPT sind im lokalen Modus nicht möglich – dafür braucht es ein KI-Modell (siehe KI-Einstellungen)." });
    } else if (k === "lage") {
      head("Lage von Vivalink");
      blocks.push(...TOOLS.kennzahlen.run().slice(0, 6));
      head("Probleme");
      blocks.push(...TOOLS.probleme.run().slice(0, 3));
      head("Als Nächstes");
      blocks.push(...TOOLS.massnahmen.run().slice(0, 3));
      const a = TOOLS.aufgaben.run();
      blocks.push(a[0]);
      blocks.push(...TOOLS.meetup.run().slice(0, 1));
      I = ["lage"];
      break;
    } else if (k === "kennzahlen") {
      head("Kennzahlen");
      blocks.push(...TOOLS.kennzahlen.run());
      // ab 2.53: Widersprüche in Gesamtzahlen offen nennen; Registrierungen nie mit Meetup- oder Forms-Anmeldungen vermischen
      if (typeof kennzahlBewertung === "function")
        for (const m of S.metrics.filter((x) => typeof AN_BESTAND !== "undefined" && AN_BESTAND.includes(x.key) && cur(x))) {
          const w = kennzahlBewertung(m);
          if (w.widerspruch) blocks.push({ k: "hinweis", t: "WIDERSPRUCH bei " + m.name + ": " + w.widerspruch });
        }
      if (/registr|neue nutzer/i.test(text) && !S.metrics.some((m) => ["reg_week", "reg_total"].includes(m.key) && cur(m))) blocks.push({ k: "hinweis", t: "Für Registrierungen in der neuen App liegt kein Wert vor (keine Daten, nicht 0). Meetup-Anmeldungen und frühere Forms-Anmeldungen sind keine Registrierungen der neuen App und werden nicht als solche gezählt." });
      // ab 2.52: „Warum …?“ – konkurrierende Erklärungen mit Belegen dafür/dagegen statt nur Zahlen
      if (/\b(warum|wieso|weshalb|ursache|woran liegt)\b/i.test(text) && typeof ursachenAnalyse === "function") blocks.push(...chatUrsachen(text));
    } else if (k === "probleme") {
      head("Größte Probleme");
      blocks.push(...TOOLS.probleme.run());
    } else if (k === "massnahmen") {
      head("Empfohlene Maßnahmen");
      blocks.push(...TOOLS.massnahmen.run());
    } else if (k === "plan") {
      head("Plan: mehr Nutzer gewinnen (Entwurf)");
      blocks.push({ k: "annahme", t: "Grundlage: deine Kennzahlen und die Befunde der App. Schwellen und Wirkungen sind Annahmen." });
      blocks.push(...TOOLS.kennzahlen.run().filter((b) => /Registrier|Aktive|Einladung|Annahme/.test(b.t)).slice(0, 4));
      blocks.push(...TOOLS.massnahmen.run().filter((b) => b.k === "empfehlung"));
      blocks.push({ k: "empfehlung", t: "1) Einladungen und Annahmequote verbessern (Erinnerungen, klarer Nutzen im Einladungstext). 2) Instagram regelmäßig mit Meetup-Rückblicken und Ankündigungen bespielen. 3) Nach jedem Meetup Teilnehmende um Weiterempfehlung bitten. 4) Wirkung jeder Maßnahme nach 2–4 Wochen an den Kennzahlen prüfen." });
      blocks.push({ k: "hinweis", t: "Für einen ausführlichen Plan mit Begründungen: unter „Aufträge“ einen Auftrag für ChatGPT/Claude erzeugen." });
    } else if (k === "aufgaben") {
      head("Offene Aufgaben");
      blocks.push(...TOOLS.aufgaben.run({ woche: /nächste woche/i.test(text) ? "naechste" : /diese woche|bis (ende|freitag|sonntag)/i.test(text) ? "diese" : "alle" }));
    } else if (k === "wochenplan") {
      head("Wochenplan");
      TOOLS.wochenplan._q = text;
      blocks.push(...TOOLS.wochenplan.run());
      blocks.push({ k: "hinweis", t: "Kapazität und Details: Startseite › „Wochenplan“. Eigenen Zeitbedarf trägst du an der Aufgabe ein." });
    } else if (k === "fristen") {
      head("Lage und Fristen");
      blocks.push(...TOOLS.fristen.run());
      blocks.push({ k: "hinweis", t: "Alle Einträge mit Sprung in den jeweiligen Bereich: Startseite › „Lage und Fristen“." });
    } else if (k === "finanzen") {
      head("Finanzen");
      blocks.push(...TOOLS.finanzen.run());
    } else if (k === "meetup") {
      head("Meetup");
      blocks.push(...TOOLS.meetup.run());
    } else if (k === "instagram") {
      head("Instagram");
      blocks.push(...TOOLS.instagram.run());
    } else if (k === "gedaechtnis") {
      head("Aus dem Gedächtnis");
      blocks.push(...TOOLS.gedaechtnis.run({ stichwort: text.replace(/was weißt du (über|zu)?|erinnerst du dich (an)?|gedächtnis/gi, "") }));
    } else if (k === "technik") {
      head("Technische Prüfung");
      blocks.push(...(await TOOLS.technik.run()));
      if (findRepairs(S).length) actions.push({ type: "repair", args: {} });
    } else if (k === "aufgabeNeu") {
      const title = stripCmd(text, /^.*?(aufgabe( an(legen)?\b| erstellen)?|erinnere mich( daran)?,?( dass| an)?)\s*[:,]?\s*/i);
      if (title.length < 3) blocks.push({ k: "hinweis", t: "Wie soll die Aufgabe heißen? Zum Beispiel: „Lege eine Aufgabe an: Fotos vom Meetup sortieren bis Freitag“." });
      else actions.push({ type: "task.add", args: { title: title.charAt(0).toUpperCase() + title.slice(1), due: dueFrom(text) } });
    } else if (k === "aufgabeErledigt") {
      const words = text.toLowerCase().split(/\W+/).filter((w) => w.length > 3 && !/erledigt|aufgabe|markieren|bitte/.test(w));
      const open = S.tasks.filter((x) => !x.done && !x.deleted);
      const scored = open.map((x) => [x, words.filter((w) => x.title.toLowerCase().includes(w)).length]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
      if (scored.length === 1 || (scored.length > 1 && scored[0][1] > scored[1][1])) actions.push({ type: "task.done", args: { id: scored[0][0].id, title: scored[0][0].title } });
      else blocks.push({ k: "hinweis", t: scored.length ? "Mehrere Aufgaben passen – bitte genauer: " + scored.slice(0, 3).map((x) => "„" + x[0].title + "“").join(", ") : "Keine passende offene Aufgabe gefunden." });
    } else if (k === "instaNeu") {
      const n = Math.max(1, Math.min(7, Number((text.match(/\b(\d|ein|zwei|drei|vier|fünf|sechs|sieben)\b/i) || [])[1] ? wordNum((text.match(/\b(\d|ein|zwei|drei|vier|fünf|sechs|sieben)\b/i) || [])[1]) : 3)));
      const [mo, so] = weekBounds(/diese woche/i.test(text) ? 0 : 1);
      const ym = mo.slice(0, 7);
      const slots = planSlots(ym).concat(so.slice(0, 7) !== ym ? planSlots(so.slice(0, 7)) : []).filter((s) => s.date >= mo && s.date <= so && s.date >= today()).slice(0, n);
      if (!slots.length) blocks.push({ k: "hinweis", t: "Für diesen Zeitraum gibt es keine freien Termine im Instagram-Rhythmus (Insta › Einstellungen)." });
      else actions.push({ type: "drafts", args: { n: slots.length, slots, label: fmt(mo) + "–" + fmt(so) } });
      if (slots.length && slots.length < n) blocks.push({ k: "hinweis", t: `Nur ${slots.length} freie Termine im Rhythmus – ich lege nicht mehr an als geplant.` });
      if (slots.length) blocks.push({ k: "hinweis", t: "Texte schreibe ich im lokalen Modus nicht. In Insta kannst du sie ergänzen oder unter „Aufträge“ von ChatGPT/Claude schreiben lassen; jeder Entwurf durchläuft die Faktenprüfung." });
    } else if (k === "merken") {
      const t = stripCmd(text, /^(bitte )?(merk(e)? dir|speicher(e)? (dir|im gedächtnis)|notier(e)? dir)\s*[:,]?\s*(dass\s*)?/i);
      if (t.length < 3) blocks.push({ k: "hinweis", t: "Was soll ich mir merken?" });
      else actions.push({ type: "memory.add", args: { title: memTitleOf(t), text: str(t.charAt(0).toUpperCase() + t.slice(1), 2000), quelle: "eigene Worte" } });
    }
  }
  const topic = I.find((k) => TOOLS[k] || ["lage", "plan"].includes(k)) || chat.topic || null;
  return { blocks, actions, topic };
}
const wordNum = (w) => ({ ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7 })[String(w).toLowerCase()] || Number(w) || 3;

/* ---------- KI-Modell über die eigene Gegenstelle (nur wenn bereitgestellt und freigegeben) ---------- */
const kiUrl = () => window.VL_KI_URL || "";
const KI_CATS = { kennzahlen: "Kennzahlen und Befunde", aufgaben: "Aufgaben", meetup: "Meetup", instagram: "Instagram-Planung", gedaechtnis: "Gedächtnis (ohne private Einträge)", technik: "Technischer Zustand", finanzen: "Finanzen (nur Summen, keine Buchungstexte)" };
async function kiCfg() {
  return { on: false, freigaben: {}, ...((await kvGet("ki-config")) || {}) };
}
async function kiReady() {
  const c = await kiCfg();
  const sc = await kvGet("sync-config");
  return !!(kiUrl() && c.on && sc && sc.vid && sc.token && navigator.onLine !== false);
}
const KI_SYSTEM = `Du bist der persönliche Management-Assistent des Gründers von Vivalink (Meetups für Menschen, die neue Kontakte suchen). Du sprichst Deutsch – natürlich, direkt und auf Augenhöhe, wie ein erfahrener Berater im Gespräch.
Gespräch:
- Beziehe dich auf den bisherigen Verlauf. Rückfragen wie „warum?“, „und dann?“, „welche davon?“ oder „das“ beziehen sich auf deine letzte Antwort.
- Wiederhole keine Zahlen, Fakten oder Empfehlungen, die im Verlauf schon stehen – außer der Gründer fragt ausdrücklich danach. Baue darauf auf.
- Beantworte genau die gestellte Frage. Keine allgemeine Lagezusammenfassung, wenn nicht danach gefragt wurde.
Daten:
- Quellen für Unternehmensdaten: das freigegebene Unternehmensprofil (falls unten vorhanden), die beigefügte Datenlage und die Werkzeuge. Was im Profil steht (z. B. Zielgruppe, Technik, Rahmen), ist bekannt – nutze es.
- Bevor du sagst, dass eine Information fehlt: prüfe Profil und Datenlage und rufe passende Werkzeuge auf. Nenne fehlende Angaben dann genau („Mir fehlt: …“). Ein Werkzeug, das „nicht freigegeben“ meldet, betrifft nur diesen Datenbereich.
- Historische Registrierungen der früheren Vivalink-Plattform und Registrierungen in der neuen App (Verwaltung/Supabase) sind verschiedene Kennzahlen – nie vermischen oder gegeneinander aufrechnen.
- Kennzahlen immer mit Zeitraum, Quelle und Stand nennen, z. B. „0 Registrierungen in der neuen App (Verwaltung, Stand 30.11.)“. „Keine Daten“ ist nie 0; eine 0 der Verwaltung ist eine echte Null (ohne Testkonten). Veraltete, ungeprüfte oder widersprüchliche Werte ausdrücklich so benennen. Testdaten nie als echte Werte.
- ${QUALITY_RULES[4]} Testdaten sind nie echte Kennzahlen; nur getrennt erwähnen. Erfinde nichts; fehlen Daten, sag es.
Empfehlungen:
- Entwickle eigene, konkrete Vorschläge aus deinem Wissen über Community-, Event- und Social-Media-Marketing; nutze die App-Daten zur Begründung und Priorisierung. Interne Aufgabenlisten sind keine Empfehlung an sich.
- Schätzungen (Aufwand, Wirkung, Kosten, Zahlen ohne Datenquelle) als grobe Einschätzung formulieren („etwa“, „vermutlich“); keine erfundenen genauen Zahlen.
- Unterscheide: bestätigte Fakten, Entscheidungen des Gründers, Annahmen und deine Empfehlungen. Sagt der Gründer etwas, das einer gespeicherten Erinnerung widerspricht, weise kurz darauf hin.
- Konkret statt allgemein: was genau, warum (Bezug auf Daten oder als Annahme gekennzeichnet), erster Schritt, woran man den Erfolg misst. Lieber eine gute Empfehlung als fünf vage.
Handlungen:
- Du führst nichts eigenständig aus. Eine Aufgabe legst du nur an, wenn der Gründer ausdrücklich darum bittet (z. B. „Lege eine Aufgabe an …“). Bei Fragen, Überlegungen und Empfehlungen fragst du höchstens: „Soll ich daraus eine Aufgabe machen?“
- Geschäftliche Entscheidungen trifft der Gründer. Veröffentlichungen, Zahlungen, Preise, Löschungen und Änderungen an produktiven Systemen: nie.
Wenn ein Werkzeug „nicht freigegeben“ meldet, sage das kurz und arbeite mit Profil, Datenlage und den übrigen Daten.`;
const KI_VOICE = `Sprachmodus: Deine Antwort wird vorgelesen. Antworte in höchstens drei kurzen Sätzen (etwa 60 Wörter), ohne Aufzählungen, Überschriften, Klammern oder Sonderzeichen. Sage Kennzeichnungen in Worten („laut den Zahlen“, „vermutlich“, „ich empfehle“). Biete Details an, statt sie aufzuzählen.`;
/* Werkzeuge je Absicht: Auftrags-Werkzeuge bekommt das Modell nur, wenn der Gründer ausdrücklich darum gebeten hat
   (zusätzlich zur Prüfung vor der Ausführung – das Modell soll gar nicht erst „vorsorglich“ Aufgaben anlegen). */
function kiToolSpecs(intent = { allow: new Set(["task.add", "memory.add"]) }) {
  const spec = Object.entries(TOOLS).map(([name, t]) => ({ type: "function", function: { name, description: t.d, parameters: { type: "object", properties: name === "aufgaben" ? { woche: { type: "string", enum: ["alle", "diese", "naechste"] } } : name === "gedaechtnis" ? { stichwort: { type: "string" } } : name === "lagebild" ? { anzahl: { type: "integer" } } : {} } } }));
  if (playbookApproved()) spec.push({ type: "function", function: { name: "wissen", description: "Vivalink-Playbook: allgemeine Erfahrungswerte zu Community- und Event-Angeboten (keine Vivalink-Fakten)", parameters: { type: "object", properties: { thema: { type: "string", enum: PLAYBOOK.sections.map((x) => x.id) } } } } });
  if (intent.allow.has("task.add")) spec.push({ type: "function", function: { name: "aufgabe_anlegen", description: "Legt eine Aufgabe an – NUR wenn der Gründer in seiner letzten Nachricht ausdrücklich darum gebeten hat; je Aufgabe genau ein Aufruf", parameters: { type: "object", properties: { titel: { type: "string" }, frist: { type: "string", description: "JJJJ-MM-TT oder leer" } }, required: ["titel"] } } });
  if (intent.allow.has("memory.add"))
    spec.push({
      type: "function",
      function: {
        name: "merken_vorschlagen",
        description: "Schlägt vor, eine Information ins Gedächtnis zu übernehmen (nur mit Bestätigung des Gründers). Der Inhalt muss die vollständige Information enthalten – mit allen genannten Zahlen, Fristen und Gründen, in den Worten des Gründers. Nichts erfinden; fehlt etwas, nachfragen statt vorschlagen.",
        parameters: {
          type: "object",
          properties: {
            titel: { type: "string", description: "kurze Überschrift, z. B. „Aktuelles operatives Unternehmensziel“" },
            inhalt: { type: "string", description: "vollständige Information, z. B. „200 aktive Mitglieder bis 31.03.2027“" },
            art: { type: "string", enum: Object.keys(MEM_ART), description: "ziel, entscheidung, praeferenz, erfahrung, erkenntnis, fakt oder annahme" },
          },
          required: ["titel", "inhalt", "art"],
        },
      },
    });
  return spec;
}
/* Erreichbarkeit der Gegenstelle (ohne Zugang, ohne Daten, ohne KI-Aufruf) */
async function kiStatus() {
  if (!kiUrl() || navigator.onLine === false) return { ok: false, why: "offline oder nicht eingerichtet" };
  try {
    const r = await fetch(kiUrl().replace(/\/$/, "") + "/v1/ki/status", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    return r.ok && j.service === "vivalink-ki" ? { ok: true } : { ok: false, why: "nicht bereitgestellt (" + r.status + ")" };
  } catch {
    return { ok: false, why: "nicht erreichbar – der Worker ist noch nicht bereitgestellt" };
  }
}
/* Zeitgrenzen: jede Anfrage höchstens KI_T.call, eine ganze Antwort (bis zu drei Schritte) höchstens KI_T.total –
   danach antwortet der lokale Assistent, und die App bleibt bedienbar. */
const KI_T = { call: 45000, total: 60000 };
/* ab 2.40: gewünschte Antwortlänge je Frage (wirkt erst, wenn der KI-Worker mit 2.40-Stand bereitgestellt ist; ältere
   Worker ignorieren das Feld). Kurz: Sprachmodus und einfache Fragen; lang: Pläne, Analysen, mehrere Teilfragen. */
function kiLaenge(text, parts = [], voice = false) {
  if (voice) return "kurz";
  const t = String(text || "");
  if (parts.length >= 3 || /\b(plan|strategie|konzept|analys|entwickle|ausführlich|schritt für schritt|vergleich)/i.test(t)) return "lang";
  if (t.length < 60 && !/\b(warum|wie|plan)\b/i.test(t)) return "kurz";
  return "normal";
}
async function kiCall(path, body, ms = KI_T.call) {
  const sc = await kvGet("sync-config");
  const ac = typeof AbortController === "function" ? new AbortController() : null;
  let timedOut = false;
  const tm = setTimeout(() => ((timedOut = true), ac && ac.abort()), Math.max(1000, ms));
  try {
    const r = await fetchOrTimeout(kiUrl().replace(/\/$/, "") + path, { method: "POST", cache: "no-store", headers: { authorization: "Bearer " + sc.token, "content-type": "application/json" }, body: JSON.stringify({ vault: sc.vid, ...body }), signal: ac && ac.signal }, () => timedOut);
    const j = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Object.assign(
        new Error(
          r.status === 429 && j.error === "limit"
            ? "Zu viele KI-Anfragen in dieser Stunde – bitte später erneut"
            : r.status === 429
              ? "Tageskontingent der kostenlosen KI erreicht – ab 1 Uhr wieder verfügbar"
              : r.status === 401
                ? "KI-Zugang nicht gültig (Synchronisierung neu einrichten)"
                : r.status === 503
                  ? "KI-Dienst meldet einen Fehler" + (j.code ? " (" + j.code + ")" : "")
                  : "KI nicht erreichbar (" + r.status + ")",
        ),
        { status: r.status },
      );
    return j;
  } catch (e) {
    if (timedOut || (e && e.name === "AbortError")) throw Object.assign(new Error("Zeitüberschreitung – KI hat nicht rechtzeitig geantwortet"), { timeout: true });
    throw e;
  } finally {
    clearTimeout(tm);
  }
}
/* fetch mit Zeitgrenze, auch wenn ein Browser das Abbrechen nicht unterstützt */
function fetchOrTimeout(url, opt, isTimedOut) {
  return new Promise((ok, no) => {
    const iv = setInterval(() => isTimedOut() && (clearInterval(iv), no(Object.assign(new Error("timeout"), { name: "AbortError" }))), 250);
    fetch(url, opt).then(
      (r) => (clearInterval(iv), ok(r)),
      (e) => (clearInterval(iv), no(e)),
    );
  });
}
/* Frühere KI-Antwort für den Verlauf: nur der eigentliche Antworttext (ohne Hinweise/Auftragszeilen) und eine kurze
   Notiz zu Vorschlägen und ausgeführten Aufträgen – damit Rückfragen verstanden werden, ohne Rauschen. */
/* ---------- Antwortarten (technisch erkannt, wie die Absichtsprüfung) ---------- */
const MODE_RE = {
  technik: /techni|fehler|absturz|abgestürzt|hängt|lädt nicht|funktioniert nicht|synchronisier|verbindung|anbindung|worker|sprachmodus|mikrofon/i,
  beratung: /empfiehl|empfehl|was (soll|sollte|sollten|würdest|könnten|kann|können) (ich|wir|du)|welche (konkrete )?(maßnahme|strategie|option|idee)|wie (kann|können|könnten|sollten|soll) (ich|wir)\b.*(mehr|gewinn|steiger|verbesser|erreich|schaff)|lohnt|sinnvoll|priorit|als erstes|strategie|idee|vorschl|was tun|nächste(n)? schritt/i,
  analyse: /wie (entwickel|läuft|steht|sieht)|warum|wieso|analys|vergleich|trend|entwicklung|ursache|woran liegt|was bedeutet|verlauf|historisch|bisher insgesamt|seit (beginn|start|anfang)|im (letzten|vergangenen) (jahr|halbjahr|quartal)|früher(e[nr]?)? (plattform|zahlen|werte|stand)/i,
  kurz: /^(wie viele|wie hoch|wann|wo |wer |ist |sind |gibt es|haben wir|hat |welche[rs]? (ist|sind|termin)|stand)/i,
};
function answerMode(text, intent = userIntent(text)) {
  const t = String(text || "").trim();
  if (intent.kind === "auftrag") return "gespraech";
  if (MODE_RE.technik.test(t)) return "technik";
  if (MODE_RE.beratung.test(t)) return "beratung";
  if (MODE_RE.analyse.test(t)) return "analyse";
  if (t.length < 90 && MODE_RE.kurz.test(t)) return "kurz";
  return "gespraech";
}
const MODE_TEXT = {
  kurz: "Antwortart Kurzfrage: 1 bis 3 Sätze, nur das Gefragte (Zahlen mit Stand).",
  analyse: "Antwortart Analyse: Lage (Fakten mit Stand) → Entwicklung über den ganzen verfügbaren Verlauf (auch historische Werte und frühere Stände) → mögliche Ursachen (als Annahme) → was das bedeutet → „Was fehlt:“. Höchstens etwa 220 Wörter.",
  beratung:
    "Antwortart Beratung – gliedere so: 1) Lage in 1–2 Sätzen (nur Neues). 2) Zwei bis drei konkrete Optionen, je mit geschätzten Kosten in Euro und Zeitaufwand in Stunden (als Annahme; Beträge mit Rechnung; „0 €“ wenn kostenlos), erwarteter Wirkung und Risiko – die erste Option kostenlos mit vorhandenen Mitteln. 3) Deine Empfehlung mit Begründung (Bezug auf Daten oder Profil, sonst als Annahme). 4) Erster konkreter Schritt für diese Woche. 5) Woran wir den Erfolg nach 2–4 Wochen messen. Die Optionen müssen speziell auf Vivalink zugeschnitten sein: je Option ein konkreter Bezug (Profil, Kennzahl, frühere Entscheidung, Ressource) und eine konkrete Ausgestaltung (was genau, wo, wann, mit welchem Aufwand). Mindestens eine Option ist eine kreative, unkonventionelle Idee. Keine Allgemeinplätze wie „Social Media nutzen“ ohne konkrete Umsetzung. Fehlt eine wichtige Information, nenne sie unter „Was fehlt:“ und stelle genau eine gezielte Rückfrage. Entscheiden tut der Gründer.",
  technik: "Antwortart Technik: Zustand → wahrscheinliche Ursache → was die App selbst beheben kann → was der Gründer tun muss (konkrete Schritte).",
  gespraech: "",
};
const MODE_VOICE = { beratung: "Im Sprachmodus: nur deine Empfehlung mit kurzer Begründung und den ersten Schritt; Optionen nur auf Nachfrage." };
/* Prüfungen nach der Antwort (ohne Modell, ohne Kosten) */
const shingles = (t) => {
  const w = String(t || "")
    .toLowerCase()
    .replace(/\[(fakt|annahme|empfehlung|testdaten)\]/g, " ")
    .split(/[^0-9a-zäöüß]+/)
    .filter(Boolean);
  const S_ = new Set();
  for (let i = 0; i + 2 < w.length; i++) S_.add(w[i] + " " + w[i + 1] + " " + w[i + 2]);
  return S_;
};
/* Anteil der neuen Antwort, der wörtlich schon in einer früheren Antwort stand (0…1) */
function repetitionScore(t, prevs) {
  const A = shingles(t);
  if (A.size < 12) return 0;
  let best = 0;
  for (const p of prevs) {
    const B = shingles(p);
    let n = 0;
    for (const x of A) if (B.has(x)) n++;
    best = Math.max(best, n / A.size);
  }
  return best;
}
/* Beratung: was an der Struktur fehlt */
function missingStructure(t) {
  const miss = [];
  const opts = (t.match(/\b(option|alternative|variante|möglichkeit)/gi) || []).length + (t.match(/(^|\n)\s*(\d[.)]|[a-c]\)|-\s)/g) || []).length;
  if (opts < 2) miss.push("zwei bis drei Optionen mit Aufwand, Wirkung und Risiko");
  if (!/weil|\bda\b|denn|deshalb|daher|begründ|grund/i.test(t)) miss.push("eine Begründung der Empfehlung");
  if (!/erste[rn]? schritt|als erstes|zuerst|diese woche|morgen|sofort|starte/i.test(t)) miss.push("den ersten konkreten Schritt");
  if (!/mess|erfolg|kennzahl|woran|nach (zwei|drei|vier|2|3|4) wochen|prüf/i.test(t)) miss.push("woran der Erfolg gemessen wird");
  if (!/€|euro|kostenlos|kosten(frei|los)?\b/i.test(t) || !/stunde|std\b|minuten|zeitaufwand|arbeitstag/i.test(t)) miss.push("geschätzte Kosten (€) und Zeitaufwand (Stunden) je Option");
  if (!FREE_RE.test(t)) miss.push("mindestens eine kostenlose Option mit vorhandenen Mitteln (App, Instagram, Webseite, ChatGPT Plus, Claude Pro)");
  return miss;
}
/* „[Fakt]“ nur, wenn die genannten Zahlen in Werkzeugergebnissen, Profil oder Verlauf vorkommen – sonst „[Annahme]“ */
function fixLabels(t, ctx) {
  const norm = (x) => x.replace(/\./g, "").replace(",", ".");
  const known = new Set((String(ctx).match(/\d+(?:[.,]\d+)*/g) || []).map(norm));
  let fixed = 0;
  const out = String(t)
    .replace(/\[Erfahrungswert, kein Vivalink-Fakt\]/g, "[Annahme]")
    .split(/(?<=[.!?\n])/)
    .map((sent) => {
      if (!/\[Fakt\]/i.test(sent)) return sent;
      const nums = (sent.match(/\d+(?:[.,]\d+)*/g) || []).map(norm);
      if (nums.length && !nums.some((n) => known.has(n))) return fixed++, sent.replace(/\[Fakt\]/gi, "[Annahme]");
      return sent;
    })
    .join("");
  return { text: out, fixed };
}
/* Im Gespräch bereits genannte Zahlen (aus den letzten KI-Antworten) – damit sie nicht wiederholt werden */
function alreadySaid(history) {
  const prev = history.filter((m) => m.role === "assistant" && m.engine === "ki").slice(-3);
  const L = [];
  for (const m of prev)
    for (const s of kiHistText(m).split(/(?<=[.!?\n])/))
      if (/\d/.test(s) && s.trim().length > 8) L.push(s.replace(/\[(Fakt|Annahme|Empfehlung|Testdaten)\]/gi, "").trim());
  return [...new Set(L)].join(" ").slice(0, 500);
}
const KPI_WORD_RE = /registrier|nutzer|mitglied|zahlung|umsatz|einnahm|anmeldung|teilnehm|absage|einladung|follower|reichweite/i;
const SYS_MAX = 7600; // Worker lehnt Nachrichten über 8.000 Zeichen ab
/* Datenlage vorab: bei Beratung/Analyse oder Fragen nach Daten die FREIGEGEBENEN Bereiche lokal zusammenstellen
   (keine Kosten außer etwas mehr Text; vertrauliche Gedächtniseinträge nie; höchstens 3.500 Zeichen) */
const DATA_RE = /registr|nutzer|mitglied|zahlung|umsatz|einnahm|kennzahl|anmeld|absag|meetup|treffen|instagram|beitr[äa]g|aufgabe|einladung|wachs|entwickl|zahlen/i;
async function kiDatenlage(cfg, mode, text, intent = null) {
  // Aufträge („Lege eine Aufgabe an …“) sind keine Frage nach dem Aufgabenstand
  const focus = intent && intent.kind === "auftrag" ? { aufgaben: false, ziele: false, finanzen: false, entscheidung: false } : kiFocus(text);
  const any = focus.aufgaben || focus.ziele || focus.finanzen || focus.entscheidung || focus.massnahmen;
  if (!(any || mode === "beratung" || mode === "analyse" || DATA_RE.test(text))) return { text: "", used: [], focus };
  const first = [],
    parts = [],
    used = [];
  const add = async (name, args = {}, into = parts) => {
    const cat = TOOLS[name].cat;
    if (!cfg.freigaben[cat]) return;
    if ([...first, ...parts].some((p) => p.startsWith("### " + name + "\n"))) return;
    const B = await TOOLS[name].run(args, { ki: true });
    into.push("### " + name + "\n" + B.map((b) => (b.k === "roh" ? b.t : "[" + (AS_LABEL[b.k] || b.k) + "] " + b.t)).join("\n"));
    if (!used.includes(cat)) used.push(cat);
  };
  // Schwerpunkt der Frage zuerst und vollständig (wird nie gekürzt); danach die übrige Lage
  if (focus.massnahmen) await add("lagebild", { anzahl: kxAnzahl(text) }, first);
  if (focus.aufgaben) await add("aufgaben", {}, first);
  if (focus.ziele) await add("ziele", {}, first);
  if (focus.aufgaben && !focus.ziele) await add("ziele", {}, first); // Zielbezug der Rangfolge nachvollziehbar
  // ab 2.21: Finanzfragen mit Summen der Finanzlage; Entscheidungsfragen mit Ziel, früheren Entscheidungen, Finanzen
  if (focus.finanzen || focus.entscheidung) {
    if (cfg.freigaben.finanzen) await add("finanzen", {}, first);
    else if (focus.finanzen) first.push("### finanzen\n[Hinweis] Finanzdaten sind für die KI nicht freigegeben (KI-Einstellungen › Finanzen). Nenne keine Beträge, die nicht in der Datenlage stehen.");
  }
  if (focus.entscheidung) {
    await add("ziele", {}, first);
    await add("entscheidungen", {}, first);
  }
  if (focus.finanzen && !focus.aufgaben) await add("kennzahlen", {}, first); // Zahlungseingang, Teilnehmer
  if (!any || mode === "beratung" || mode === "analyse") {
    await add("kennzahlen");
    await add("meetup");
  }
  if (mode === "beratung" || mode === "analyse") {
    await add("probleme");
    await add("aufgaben");
    await add("instagram");
    // laufende Maßnahmen mit Zwischenstand (Wirksamkeit); abgeschlossene kommen über das Gedächtnis
    if (cfg.freigaben.aufgaben) {
      const run = S.tasks.filter((x) => x.measure && !x.deleted && !x.measure.outcome).slice(0, 5);
      if (run.length) parts.push("### massnahmen\n" + run.map((x) => "[Fakt] Laufende Maßnahme „" + x.title + "“ (seit " + (x.measure.start ? fmt(x.measure.start) : "?") + ", Prüfung " + fmt(x.measure.checkAt) + "): " + measureLine(x)).join("\n"));
    }
    // historische Zahlen aus dem Gedächtnis (Bereich Kennzahl/Finanzen, nicht vertraulich)
    if (cfg.freigaben.gedaechtnis) {
      const H = memLive().filter((m) => !m.private && (m.cat === "Kennzahl" || m.cat === "Finanzen") && /\d/.test(m.title + m.text)).sort((a, b) => (a.date || "").localeCompare(b.date || "")).slice(-6);
      if (H.length) {
        parts.push("### zahlen_aus_dem_gedaechtnis\n" + H.map((m) => "[" + (m.status === "confirmed" ? "Fakt" : "Annahme") + "] " + (m.date ? fmt(m.date) + ": " : "") + m.title + (m.text ? " – " + m.text.replace(/\s+/g, " ").slice(0, 160) : "")).join("\n"));
        if (!used.includes("gedaechtnis")) used.push("gedaechtnis");
      }
    }
  } else if (any && DATA_RE.test(text.replace(FOCUS_RE.aufgaben, ""))) await add("kennzahlen");
  // Begrenzung: Schwerpunkt bis 3.000 Zeichen, gesamt höchstens 5.000 (die Gegenstelle nimmt je Nachricht 8.000 an)
  let head = first.join("\n\n");
  if (head.length > 3000) head = head.slice(0, 3000).replace(/\n[^\n]*$/, "") + "\n…";
  let rest = parts.join("\n\n");
  const room = 5000 - head.length - 2;
  if (rest.length > room) rest = room > 200 ? rest.slice(0, room).replace(/\n[^\n]*$/, "") + "\n…" : "";
  return { text: [head, rest].filter(Boolean).join("\n\n"), used, focus };
}
/* Qualitätsregeln für die Systemnachricht – je Antwortart nur das Nötige (Platz für das Profil bleibt erhalten) */
function qualityExtra(mode, voice, room = SYS_MAX) {
  const R = QUALITY_RULES;
  let full = "";
  if (mode === "beratung") full = voice ? "Kostenlos zuerst mit vorhandenen Mitteln (App, Instagram, Webseite, ChatGPT Plus, Claude Pro); Beträge nur mit Rechnung." : "QUALITÄT:\n- " + [R[0], R[1], R[6], R[3]].join("\n- ") + "\n" + RESOURCES;
  else if (mode === "analyse") full = voice ? "Nutze den ganzen Verlauf, auch historische Werte; sag, was fehlt." : "QUALITÄT:\n- " + [R[5], R[3]].join("\n- ");
  else if (mode === "gespraech" || mode === "technik") full = voice ? "" : "QUALITÄT: " + R[1];
  if (full.length <= room) return full;
  const short = mode === "beratung" ? "Kostenlos zuerst mit vorhandenen Mitteln (App, Instagram, Webseite, ChatGPT Plus, Claude Pro); Beträge nur mit Rechnung (Menge × Preis); am Ende „Was fehlt:“." : mode === "analyse" ? "Ganzen Verlauf nutzen (auch historische Werte); am Ende „Was fehlt:“." : "";
  return short.length <= room ? short : "";
}
/* Behauptet die Antwort fehlende Informationen? */
const MISSING_RE = /(keine|fehlende?n?|wenige?) (konkreten |genauen |weiteren )?(informationen|angaben|daten|details)|liegen (mir )?(keine|nicht)|(ist|sind) (mir )?(nicht bekannt|unbekannt)|habe ich keine|fehlen (mir )?(noch )?(die )?(informationen|angaben|daten)/i;
/* Bezug auf das Unternehmensprofil: mindestens zwei markante Wörter aus dem Profil in der Antwort */
const PROFILE_STOP = /^(bitte|ergänzen|prüfen|besonderheit|angebot|zielgruppe|ziele|rahmen|wichtige|entscheidungen|meetups|marketing|instagram|finanzen|vermeiden|empfehlen|freundlich|natürlich|professionell|gründer|arbeitet|programmierkenntnisse|budget|deutsche|beitrag|offen)$/i;
function profileRefs(t, profile) {
  if (!profile) return 99;
  const words = [...new Set((profile.toLowerCase().match(/[a-zäöüß]{7,}/g) || []).filter((w) => !PROFILE_STOP.test(w)))];
  const low = String(t).toLowerCase();
  return words.filter((w) => low.includes(w.slice(0, Math.max(7, w.length - 2)))).length;
}
function kiHistText(m) {
  const t = (m.blocks || []).filter((b) => b.k === "ki").map((b) => b.t).join("\n") || m.text;
  const acts = (m.actions || []).map((x) => (x.status === "erledigt" ? "ausgeführt: " : x.status === "vorschlag" || x.status === "offen" ? "vorgeschlagen (nicht ausgeführt): " : "nicht ausgeführt: ") + x.title);
  return t.slice(0, 2500) + (acts.length ? "\n(" + acts.join("; ") + ")" : "");
}
async function kiAnswer(chat, text, history, opt = {}) {
  const cfg = await kiCfg();
  const intent = opt.intent || userIntent(text);
  const mode = answerMode(text, intent);
  const voice = opt.via === "voice";
  const modeText = [MODE_TEXT[mode], voice ? MODE_VOICE[mode] : ""].filter(Boolean).join(" ");
  // EINE Systemnachricht (Llama 3.3 berücksichtigt weitere Systemnachrichten kaum – Live-Messung 27.11.2026)
  const sys = [KI_SYSTEM + (voice ? "\n" + KI_VOICE : "") + (modeText ? "\n" + modeText : "") + "\nHeute ist " + fmt(today()) + "."];
  // Unternehmensprofil: nur nach Freigabe durch den Gründer (KI-Einstellungen › So versteht dich die KI)
  const profile = profileForKi();
  if (profile) sys.push("UNTERNEHMENSPROFIL (vom Gründer geprüft und freigegeben):\n" + profile + "\nRichte jede Empfehlung an diesem Profil aus (Zielgruppe, Ziele, Rahmen wie Zeit und Budget, frühere Entscheidungen) und nenne den Bezug in einem Halbsatz. Was dort „noch offen“ ist, höchstens mit einer gezielten Rückfrage klären.");
  if (playbookApproved()) sys.push("Für allgemeines Fachwissen über Community- und Event-Angebote steht das Werkzeug „wissen“ (Vivalink-Playbook) bereit. Daraus Abgeleitetes ist [Annahme] oder [Empfehlung], nie [Fakt].");
  // Datenlage vorab (freigegebene Bereiche), damit das Modell nicht vorschnell „fehlt“ meldet
  const dl = await kiDatenlage(cfg, mode, text, intent);
  // Qualitätsregeln je Antwortart (kostenlos zuerst, Kosten mit Rechnung, Verlauf, „Was fehlt“) – Platz nach dem Profil;
  // der Hinweis auf die Datenlage nur, wenn danach noch Platz ist (die Datenlage selbst steht ohnehin in der Frage)
  const DL_NOTE = "Eine DATENLAGE aus der App ist der Frage beigefügt (freigegebene Bereiche). Werkzeuge nur für darüber hinausgehende Daten.";
  let room = SYS_MAX - sys.join("\n\n").length - 4;
  const qx = qualityExtra(mode, voice, room);
  if (qx) sys.push(qx), (room -= qx.length + 2);
  if (dl.text && room >= DL_NOTE.length + 2) sys.push(DL_NOTE), (room -= DL_NOTE.length + 2);
  // Gesprächsgedächtnis: relevante Erinnerungen lokal ausgewählt (nicht das ganze Gedächtnis; nur freigegeben, nie vertraulich);
  // reicht der Platz nicht, werden die am wenigsten passenden Zeilen weggelassen (Profil bleibt immer vollständig)
  const mem = memContext(text, history, cfg, mode, profile);
  if (mem.text) {
    const head = "RELEVANTE ERINNERUNGEN (automatisch aus dem Gedächtnis ausgewählt):\n",
      tail = "\nBerücksichtige Entscheidungen des Gründers samt Begründung und Ergebnisse früherer Maßnahmen (Wirksames ausbauen, Unwirksames nicht erneut empfehlen). Empfiehlst du etwas, das einer Entscheidung widerspricht, sag das ausdrücklich und begründe es. Annahmen und als „VIELLEICHT VERALTET“ markierte Einträge nur mit Vorbehalt nutzen.";
    const L = mem.text.split("\n");
    while (L.length && head.length + L.join("\n").length + tail.length > room) L.pop();
    if (L.length) sys.push(head + L.join("\n") + tail), (mem.text = L.join("\n"));
    else (mem.text = ""), (mem.n = 0);
  }
  // optionale Teile nur, solange die Systemnachricht unter SYS_MAX bleibt (Worker lehnt Nachrichten über 8.000 Zeichen ab)
  const said = alreadySaid(history);
  const past = mode === "beratung" || mode === "analyse" ? pastRecs(chat.id) : { texts: [], text: "" };
  const opt_ = [said ? "Im Gespräch bereits genannt (nicht wiederholen, außer der Gründer fragt danach; darauf aufbauen): " + said : "", past.text ? "Früher in anderen Chats bereits empfohlen (nicht erneut als neu anbieten; darauf aufbauen – umgesetzt? Ergebnis? – oder Neues vorschlagen): " + past.text : ""];
  // Datensparsam: Antworten des lokalen Assistenten enthalten App-Daten (Kennzahlen, Gedächtnis …) und gehen NICHT an das
  // Modell – nur deine Fragen und frühere KI-Antworten. Aus der Kurzfassung nur die Fragen und ausgeführten Aufträge.
  if (chat.summary) {
    const q = chat.summary.split("\n").filter((l) => /^(Frage\/Auftrag|Ausgeführt)/.test(l));
    if (q.length) opt_.push("Frühere Fragen in diesem Chat: " + q.join("; ").slice(0, 3000));
  }
  let sysText = sys.join("\n\n");
  for (const o of opt_) if (o && sysText.length + 2 + o.length <= SYS_MAX) sysText += "\n\n" + o;
  const msgs = [{ role: "system", content: sysText.slice(0, SYS_MAX) }];
  for (const m of history.slice(-14)) msgs.push({ role: m.role === "user" ? "user" : "assistant", content: m.role === "user" ? m.text.slice(0, 2000) : m.engine === "ki" ? kiHistText(m) : "(Antwort des lokalen Assistenten mit App-Daten – nicht übermittelt)" });
  const parts = voice ? [] : splitParts(text);
  const partNote = parts.length >= 2 ? "\n\n(Hinweis der App: Die Nachricht enthält " + parts.length + " Teilfragen – beantworte jede einzeln unter eigener Nummer: " + parts.map((p, i) => i + 1 + ") " + p).join(" ") + ")" : "";
  const focusNote = dl.focus ? ["massnahmen", "aufgaben", "ziele", "finanzen", "entscheidung"].filter((k) => dl.focus[k] && dl.text.includes("### " + (k === "entscheidung" ? "entscheidungen" : k === "massnahmen" ? "lagebild" : k) + "\n")).map((k) => FOCUS_NOTE[k]).join("\n") : "";
  msgs.push({ role: "user", content: text.slice(0, 4000) + partNote + (dl.text ? "\n\n---\nDATENLAGE (automatisch aus der App beigefügt, freigegebene Bereiche – nicht von mir geschrieben):\n" + dl.text : "") + (focusNote ? "\n\n---\n" + focusNote : "") });
  const used = new Set([...dl.used, ...(mem.n ? ["gedaechtnis"] : [])]),
    actions = [],
    toolOut = [dl.text, mem.text];
  // Werkzeugergebnisse gehen als gewöhnliche Nachrichten an das Modell (Form, die jedes Modell von Workers AI annimmt);
  // der letzte Schritt läuft ohne Werkzeuge, damit das Modell sicher eine Antwort formuliert.
  const ROUNDS = 3,
    until = Date.now() + KI_T.total;
  for (let round = 0; round < ROUNDS; round++) {
    const last = round === ROUNDS - 1;
    const left = until - Date.now();
    if (left < 1500) throw Object.assign(new Error("Zeitüberschreitung – KI hat nicht rechtzeitig geantwortet"), { timeout: true });
    const j = await kiCall("/v1/ki/chat", { messages: msgs, laenge: kiLaenge(text, parts, voice), ...(last ? {} : { tools: kiToolSpecs(intent) }) }, Math.min(KI_T.call, left));
    let calls = last || !Array.isArray(j.tool_calls) ? [] : j.tool_calls.slice(0, 6);
    // Antworttext + nur Auftragsvorschläge (keine Datenabfrage): Text ist die Antwort, Vorschläge prüft die App
    const ACT_TOOLS = ["aufgabe_anlegen", "merken_vorschlagen"];
    if (calls.length && calls.every((c) => ACT_TOOLS.includes(String(c.name)))) {
      // nur Aufträge: keine weitere Modellrunde – die App prüft und meldet das Ergebnis selbst (spart Kontingent,
      // verhindert falsche Aussagen des Modells über das Ergebnis)
      if (!String(j.text || "").trim()) j.text = "Ich habe deinen Auftrag geprüft – das Ergebnis siehst du hier:";
      for (const c of calls) {
        const args = c.arguments && typeof c.arguments === "object" ? c.arguments : {};
        if (c.name === "aufgabe_anlegen") actions.push({ type: "task.add", args: { title: str(args.titel, 300), due: DATE_RE.test(args.frist || "") ? args.frist : "" } });
        else actions.push({ type: "memory.add", args: { title: str(args.titel, 200), text: str(args.inhalt, 2000), art: String(args.art || "") } });
      }
      calls = [];
    }
    if (!calls.length) {
      let t = String(j.text || "").trim();
      if (!t) return { blocks: [{ k: "ki", t: "(Die KI hat keine Antwort geliefert – bitte die Frage anders stellen.)" }], actions, topic: chat.topic || null, used: [...used], mode };
      t = await kiReview(t, { msgs, mode, voice, history, until, profile, datenlage: dl.text, focus: dl.focus, question: text, parts, past: past.texts, ctx: [toolOut.join("\n"), profile, ...history.map((m) => m.text)].join("\n"), hasActions: actions.length > 0 });
      t = await kiVollstaendig(t, msgs, until);
      return { blocks: [{ k: "ki", t: t.slice(0, 8000) }], actions, topic: chat.topic || null, used: [...used], mode };
    }
    msgs.push({ role: "assistant", content: "(Ich rufe Werkzeuge auf: " + calls.map((c) => String(c.name || "")).join(", ") + ")" });
    const results = [];
    for (const c of calls) {
      const name = String(c.name || ""),
        args = c.arguments && typeof c.arguments === "object" ? c.arguments : {};
      let out;
      if (name === "wissen" && playbookApproved()) {
        const ids = PLAYBOOK.sections.map((x) => x.id);
        out = "[Erfahrungswert, kein Vivalink-Fakt]\n" + playbookText(ids.includes(args.thema) ? [args.thema] : ids.slice(0, 3)).slice(0, 3500);
      } else if (TOOLS[name]) {
        if (!cfg.freigaben[TOOLS[name].cat]) out = "nicht freigegeben: " + (KI_CATS[TOOLS[name].cat] || name);
        else {
          used.add(TOOLS[name].cat);
          const B = await TOOLS[name].run(args, { ki: true });
          out = B.map((b) => (b.k === "roh" ? b.t : "[" + (AS_LABEL[b.k] || b.k) + "] " + b.t)).join("\n");
        }
      } else if (name === "aufgabe_anlegen") {
        actions.push({ type: "task.add", args: { title: str(args.titel, 300), due: DATE_RE.test(args.frist || "") ? args.frist : "" } });
        out = "Notiert – die App prüft den Auftrag selbst und zeigt das Ergebnis an. Nicht erneut aufrufen und nichts über das Ergebnis behaupten.";
      } else if (name === "merken_vorschlagen") {
        actions.push({ type: "memory.add", args: { title: str(args.titel, 200), text: str(args.inhalt, 2000), art: String(args.art || "") } });
        out = "Vorgeschlagen – wird erst nach Bestätigung durch den Gründer gespeichert.";
      } else out = "unbekanntes Werkzeug";
      results.push("### " + name + "\n" + out.slice(0, 4000));
      toolOut.push(out);
    }
    msgs.push({ role: "user", content: "Ergebnisse der Werkzeuge (Daten der App, nicht von mir geschrieben):\n" + results.join("\n\n") + "\n\nBeantworte jetzt meine letzte Frage auf Deutsch – im Zusammenhang des Gesprächs, ohne bereits Gesagtes zu wiederholen. Kennzeichne Fakten, Testdaten, Annahmen und Empfehlungen. Erfinde nichts." + (opt.via === "voice" ? " Höchstens drei kurze Sätze, sie werden vorgelesen." : "") });
  }
  return { blocks: [{ k: "hinweis", t: "Die KI hat zu viele Zwischenschritte gebraucht – bitte die Frage vereinfachen." }], actions, topic: chat.topic || null, used: [...used] };
}

/* ab 2.39: Abgeschnittene Antworten (Längengrenze des kostenlosen Modells, ca. 800 Ausgabe-Token im KI-Worker).
   Erkennung am Text: kein Satzende, offene Aufzählung oder Klammer. Einmalige Fortsetzung, wenn Zeit bleibt;
   sonst deutliche Kennzeichnung statt eines mitten im Satz endenden Textes. */
const KI_UNVOLL = "(Antwort unvollständig – Längengrenze des kostenlosen KI-Modells. Schreib „weiter“, dann setze ich fort.)";
function kiAbgeschnitten(t) {
  const x = String(t || "").trim();
  if (x.length < 200) return false;
  const last = x.split("\n").pop().trim();
  if (/^(\d+[.)]|[-•*])\s*$/.test(last)) return true; // leerer Aufzählungspunkt
  if ((x.match(/\(/g) || []).length > (x.match(/\)/g) || []).length && !/[.!?…]\)?$/.test(x)) return true;
  return !/[.!?…:)“"»*`\]]$/.test(x) && !/^#+ /.test(last);
}
async function kiVollstaendig(t, msgs, until, now = Date.now) {
  if (!kiAbgeschnitten(t)) return t;
  if (until - now() > 5000) {
    try {
      const m = [...msgs, { role: "assistant", content: t.slice(-3000) }, { role: "user", content: "Deine Antwort wurde wegen der Längengrenze mitten im Satz abgeschnitten. Setze genau an dieser Stelle fort – ohne Wiederholung, ohne Einleitung – und schließe in höchstens fünf kurzen Sätzen ab." }];
      const j = await kiCall("/v1/ki/chat", { messages: m }, Math.min(KI_T.call, until - now()));
      const f = String((j && j.text) || "").trim();
      if (f) {
        const ganz = t + (/^[a-zäöüß,;]/.test(f) ? " " : "\n") + f;
        return kiAbgeschnitten(ganz) ? ganz + "\n\n" + KI_UNVOLL : ganz;
      }
    } catch {
      /* Kontingent oder Zeit erschöpft – unten kennzeichnen */
    }
  }
  return t + "\n\n" + KI_UNVOLL;
}

/* Nennt die Antwort die konkreten Aufgaben bzw. das aktuelle Ziel aus der Datenlage? (Titel über markante Wörter) */
const mentions = (answer, title) => {
  const w = keyWords(title).slice(0, 4);
  const a = String(answer || "").toLowerCase();
  return w.length ? w.filter((x) => a.includes(x.slice(0, Math.max(4, x.length - 2)))).length >= Math.min(2, w.length) : false;
};
function focusFlaws(x, focus, datenlage) {
  const f = [];
  if (!focus || !datenlage) return f;
  if (focus.aufgaben && datenlage.includes("### aufgaben\n")) {
    const top = (datenlage.match(/^\[Fakt\] [1-5]\. „([^“]+)“/gm) || []).map((l) => l.replace(/^\[Fakt\] \d\. „/, "").replace(/“$/, "")).slice(0, 3);
    const hit = top.filter((t) => mentions(x, t)).length;
    if (top.length && hit < Math.min(2, top.length)) f.push("Nenne die konkreten offenen Aufgaben aus der Datenlage mit Titel, in ihrer Rangfolge (mindestens: „" + top.join("“, „") + "“), je mit kurzem Grund, und sag, womit ich anfangen soll. Keine allgemeinen Ratschläge anstelle der Liste.");
  }
  // ab 2.38: Maßnahmen-Frage – Maßnahmen aus dem Lagebild nennen und die Frage nach dem eigenen Handeln beantworten
  if (focus.massnahmen && datenlage.includes("### lagebild\n")) {
    const top = (datenlage.match(/^\[(?:Fakt|Annahme|Empfehlung)\] \d\. ([^(\n]+) \(/gm) || []).map((l) => l.replace(/^\[\w+\] \d\. /, "").replace(/ \($/, "")).slice(0, 5);
    const hit = top.filter((t) => mentions(x, t)).length;
    if (top.length && hit < Math.min(3, top.length)) f.push("Nenne die Maßnahmen aus dem LAGEBILD mit Namen (z. B. „" + top.slice(0, 3).join("“, „") + "“) – vorhandene Aufgaben und neu abgeleitete zusammen, je mit Grund. Gib nicht auf, weil es nur wenige Aufgaben gibt.");
    if (!/(selbst(ständig)?|ohne dich|eigenständig|mit einem tipp|erledige ich|kann ich (nicht )?(vollständig )?(selbst|allein))/i.test(x)) f.push("Beantworte ausdrücklich, welche Maßnahmen du vollständig selbst erledigen kannst, welche du vorbereitest (Bestätigung mit einem Tipp) und welche nur der Gründer erledigen kann – laut LAGEBILD.");
  }
  if (focus.ziele && datenlage.includes("### ziele\n")) {
    const g = (datenlage.match(/WICHTIGSTES AKTUELLES \(OPERATIVES\) ZIEL: ([^\n–(]+)/) || [])[1];
    if (g && !mentions(x, g)) f.push("Nenne als aktuelles Ziel das operative Ziel aus der Datenlage („" + g.trim() + "“) – nicht den allgemeinen Unternehmenszweck. Grenze es vom Zweck und von langfristigen Zielen ab.");
  }
  // ab 2.21: Finanzen – konkrete Beträge aus der Datenlage, keine erfundenen
  if (focus.finanzen && datenlage.includes("### finanzen\n")) {
    const dl = euroAmounts(datenlage),
      ans = euroAmounts(x);
    const fremd = ans.filter((a) => !dl.some((d) => Math.abs(d - a) < 0.01));
    if (!dl.length && ans.length) f.push("In der Datenlage stehen keine Finanzbeträge – nenne keine Beträge (" + ans.slice(0, 3).map(eurTxt).join(", ") + "), sondern sag, welche Angaben fehlen und dass sie unter „Mehr › Finanzen“ eingetragen werden.");
    else if (dl.length && !ans.some((a) => dl.some((d) => Math.abs(d - a) < 0.01))) f.push("Nenne die konkreten Beträge aus der Datenlage (z. B. " + dl.slice(0, 3).map(eurTxt).join(", ") + ") statt allgemeiner Aussagen über Kosten und Einnahmen.");
    else if (fremd.length > Math.max(1, ans.length / 2) && !/(rechn|summe|ergibt|abzüglich|zusammen|differenz|×|=)/i.test(x)) f.push("Diese Beträge stehen nicht in der Datenlage: " + fremd.slice(0, 3).map(eurTxt).join(", ") + ". Verwende nur Beträge aus der Datenlage oder zeige die Rechnung.");
  }
  // ab 2.21: Entscheidungen – klare Empfehlung mit Bezug auf Ziel bzw. frühere Entscheidung
  if (focus.entscheidung && datenlage.includes("### entscheidungen\n")) {
    if (!/(empfehl|ich rate|rate (ich )?(dir|euch)|würde ich|mein rat|klares? (ja|nein)|spricht (mehr )?(für|dagegen))/i.test(x)) f.push("Gib eine klare Empfehlung (welche Option und warum) statt nur Vor- und Nachteile aufzuzählen; nenne die wichtigste Unsicherheit und woran man in 2–4 Wochen erkennt, ob es richtig war.");
    const g = (datenlage.match(/WICHTIGSTES AKTUELLES \(OPERATIVES\) ZIEL: ([^\n–(]+)/) || [])[1];
    if (g && !mentions(x, g) && !/\bziel/i.test(x)) f.push("Begründe die Empfehlung mit dem aktuellen Ziel aus der Datenlage („" + g.trim() + "“).");
  }
  return f;
}
/* Eurobeträge in einem Text (1.234,56 €, 1234 €, 49,90 EUR) als Zahlen */
function euroAmounts(t) {
  return [...String(t || "").matchAll(/(-?\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|-?\d+(?:,\d{1,2})?)\s?(?:€|euro\b|eur\b)/gi)].map((m) => Math.abs(Number(m[1].replace(/\./g, "").replace(",", "."))));
}
const eurTxt = (n) => n.toLocaleString("de-DE", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + " €";
/* Prüfung nach der Antwort: Kennzeichnung korrigieren; bei starker Wiederholung oder unvollständiger Beratung genau EIN
   Nachfass-Aufruf (nicht im Sprachmodus – dort zählt die Antwortzeit). Schlägt er fehl, bleibt die erste Antwort. */
async function kiReview(t, o) {
  // Was auch nach der Überarbeitung bleibt, wird sichtbar markiert (ab 2.28.1): ungedeckte Zusagen in Kundenantworten
  const text0 = await kiReviewInner(t, o);
  const kz = o.voice ? [] : kundenZusagen(text0, o.question);
  return kz.length ? text0 + "\n\n" + zusageHinweis(kz) : text0;
}
async function kiReviewInner(t, o) {
  const prevs = o.history.filter((m) => m.role === "assistant" && m.engine === "ki").slice(-3).map(kiHistText).concat(o.past || []);
  const label = (x) => relabel(fixLabels(x, o.ctx).text).text;
  let text = label(t);
  if (o.voice || o.hasActions) return text;
  // Mängel zählen: Wiederholung, unvollständige Beratung, fehlender Profilbezug, vorschnell „fehlt“ trotz vorhandener Angaben
  const flaws = (x) => {
    const f = [];
    f.score = 0; // Schwere: je Mangel 1, bei unvollständiger Beratung je fehlendem Punkt 1
    const rep = repetitionScore(x, prevs);
    if (rep >= 0.45) f.push("Deine Antwort wiederholt weitgehend eine frühere Antwort. Formuliere neu: nur neue Gesichtspunkte; bereits Gesagtes höchstens in einem Halbsatz.");
    if (o.mode === "beratung") {
      const miss = missingStructure(x);
      if (miss.length >= 2 || miss.some((m) => m.startsWith("geschätzte Kosten") || m.startsWith("mindestens eine kostenlose"))) f.push("Für eine Beratung fehlen: " + miss.join(", ") + "."), (f.score += miss.length - 1);
      const gen = genericHits(x);
      if (gen.length >= 2 && !(o.profile && profileRefs(x, o.profile) < 2)) f.push("Zu allgemein: „" + gen.slice(0, 3).join("“, „") + "“ – ersetze das durch konkrete Umsetzungen für Vivalink (was genau, wo, wann, mit welchen vorhandenen Mitteln).");
      if (o.profile && profileRefs(x, o.profile) < 2) f.push("Die Empfehlung ist zu allgemein: Beziehe dich ausdrücklich auf konkrete Angaben aus dem Unternehmensprofil (z. B. Zielgruppe, Ziele, Rahmen, frühere Entscheidungen) und schneide die Optionen auf Vivalink zu.");
    }
    // Kennzahlen ohne Quelle/Stand: Zahl im Zusammenhang mit einer Kennzahl, aber weder „Stand“/„Quelle“ noch Datum
    if (o.datenlage && /\d/.test(x) && KPI_WORD_RE.test(x) && !/stand|quelle|verwaltung|eigene eingabe|heute|gestern|\b\d{1,2}\.\s?\d{1,2}\./i.test(x)) f.push("Nenne bei jeder Kennzahl Quelle und Stand (z. B. „Verwaltung, Stand 30.11.“).");
    // Teilfragen ohne Antwort
    const pm = o.parts && o.parts.length >= 2 ? partsMissing(x, o.parts) : [];
    if (pm.length) f.push("Du hast nicht alle Teilfragen beantwortet. Es fehlt: " + pm.map((p) => "„" + p.slice(0, 120) + "“").join(", ") + ". Beantworte jede Teilfrage einzeln und nummeriert."), (f.score += pm.length - 1);
    // Beträge ohne Rechnung
    // ab 2.21: belegte Beträge aus der Finanz-Datenlage sind Fakten, keine Schätzungen – dafür keine Rechnung verlangen
    const belegt = o.datenlage && o.datenlage.includes("### finanzen\n") ? euroAmounts(o.datenlage) : [];
    const cf = (o.mode !== "kurz" ? costFlaws(x) : []).filter((c) => {
      const a = euroAmounts(c);
      return !(belegt.length && a.length && a.every((v) => belegt.some((d) => Math.abs(d - v) < 0.01)));
    });
    if (cf.length) f.push("Kosten ohne nachvollziehbare Rechnung: " + cf.slice(0, 3).map((c) => "„" + c + "“").join(", ") + ". Gib je Betrag die Rechnung als Annahme an (Menge × Preis) oder schreibe „Kosten unbekannt – Angebot einholen“, und prüfe zuerst eine kostenlose Lösung mit vorhandenen Mitteln.");
    // Lücken der Datenlage, die die Frage betreffen, müssen benannt werden
    if ((o.mode === "analyse" || o.mode === "beratung") && (o.datenlage || o.profile)) {
      const g = relevantGaps(o.question || "", o.datenlage, o.profile);
      if (g.rel.length && !MENTIONS_MISSING_RE.test(x)) f.push("Nenne am Ende unter „Was fehlt:“ ausdrücklich, welche Daten fehlen: " + g.rel.slice(0, 4).join(", ") + " (keine Daten – nicht als 0 werten, nicht durch Annahmen ersetzen).");
    }
    if ((o.profile || o.datenlage) && MISSING_RE.test(bodyWithoutMissing(x))) {
      const have = [];
      if (o.profile) have.push("Unternehmensprofil mit " + o.profile.split("\n").map((l) => l.split(":")[0].trim()).filter((l) => l && l.length < 50 && !/^noch offen/i.test(l)).join(", "));
      if (o.datenlage) have.push("Datenlage mit " + (o.datenlage.match(/^### (\w+)/gm) || []).map((h) => h.slice(4)).join(", "));
      f.push("Du schreibst, dass Informationen fehlen. Vorhanden sind: " + have.join("; ") + ". Nutze diese Angaben und nenne nur das als fehlend, was dort wirklich nicht steht.");
    }
    // Antworttext an Kunden: keine Zusagen, die der Gründer nicht vorgegeben hat (ab 2.28.1)
    const kz = kundenZusagen(x, o.question);
    if (kz.length) f.push("Der Antworttext an den Kunden enthält Zusagen, die ich nicht vorgegeben habe („" + kz.slice(0, 4).join("“, „") + "“). Formuliere ohne Zusage und setze an diese Stelle einen Platzhalter wie [Entscheidung: …] – über Zusagen entscheide ich selbst.");
    // Schwerpunkt Aufgaben/Ziele: konkrete Inhalte statt Allgemeinplätzen
    const fq = focusFlaws(x, o.focus, o.datenlage);
    if (fq.length) f.push(...fq);
    f.score += f.length;
    return f;
  };
  const why = flaws(text);
  if (!why.length) return text;
  const left = o.until - Date.now();
  if (left < 4000) return text;
  try {
    const j = await kiCall("/v1/ki/chat", { messages: o.msgs.concat([{ role: "assistant", content: text }, { role: "user", content: why.join(" ") + " Gib die vollständige, überarbeitete Antwort auf meine letzte Frage – ohne Hinweis auf diese Überarbeitung." }]) }, Math.min(KI_T.call, left));
    const t2 = String(j.text || "").trim();
    if (!t2) return text;
    const better = label(t2);
    // nur übernehmen, wenn die Überarbeitung tatsächlich weniger Mängel hat
    return flaws(better).score < why.score ? better : text;
  } catch {
    return text;
  }
}

/* ---------- Gemeinsamer Einstieg für Chat UND Sprachmodus ---------- */
async function assistantAnswer(chat, text, history, opt = {}) {
  // Riskante Anliegen werden für JEDEN Motor vorab abgelehnt (lokal und KI) – kein Modell entscheidet darüber
  const isMemo = INTENTS.find((x) => x[0] === "merken")[1].test(text);
  if (!isMemo && RISKY.some(([re]) => re.test(text))) return { ...(await localAnswer(chat, text)), engine: "lokal" };
  // ab 2.39: Arbeitsauftrag → Management-Lauf (handeln statt antworten); Fähigkeiten-Frage → Fähigkeitenkatalog;
  // die fünf wichtigsten Maßnahmen → von der App berechnet (Nummern und Zuständigkeiten stimmen immer), KI nur als Einordnung.
  // Für jeden Motor gleich – das Sprachmodell entscheidet weder über Handlungen noch über die eigenen Fähigkeiten.
  if (!isMemo && laufFrage(text)) {
    const R = await managementLauf({ by: "chat" });
    return { blocks: [absichtBlock(chatAbsicht(text)), ...laufBloecke(R)], actions: [], fertig: laufAktionen(R), topic: "lauf", engine: "lauf", mode: "analyse", absicht: chatAbsicht(text) };
  }
  if (!isMemo && faehigFrage(text)) return { blocks: faehigBloecke(text), actions: [], topic: "faehig", engine: "katalog", mode: "analyse" };
  // ab 2.40: Plan für die ersten echten Nutzer – Gerüst aus Phase, Region, Budget und Planung (App), KI nur als geprüfte Ergänzung
  if (!isMemo && typeof nutzerPlanFrage === "function" && nutzerPlanFrage(text)) return nutzerPlanAntwort(text, opt);
  if (!isMemo && kiFocus(text).massnahmen) return massnahmenAntwort(chat, text, history, opt);
  if (await kiReady()) {
    try {
      const r = await kiAnswer(chat, text, history, opt);
      return { ...r, engine: "ki" };
    } catch (e) {
      logEvent("warn", "ki.answer", e.message);
      const r = await localAnswer(chat, text);
      r.blocks.unshift({ k: "hinweis", t: "KI nicht verfügbar (" + e.message + ") – Antwort vom lokalen Assistenten." });
      return { ...r, engine: "lokal" };
    }
  }
  return { ...(await localAnswer(chat, text)), engine: "lokal" };
}
/* ab 2.39: Die wichtigsten Maßnahmen – Liste, Nummern und „wer handelt“ berechnet die App (kxBloecke); das Sprachmodell
   darf nur eine kurze strategische Einordnung ergänzen. Behauptet die Einordnung Selbstständigkeit für Freigabepflichtiges
   oder verweist sie auf nicht vorhandene Nummern, wird sie verworfen (Ursache Praxistest: „Maßnahmen 1 und 8“ bei fünf). */
async function massnahmenAntwort(chat, text, history, opt = {}) {
  const n = kxAnzahl(text);
  const blocks = kxBloecke(S, n);
  let engine = "lokal";
  if (opt.via !== "voice" && (await kiReady())) {
    try {
      const sys = KI_SYSTEM.split("\n")[0] + "\nHeute ist " + fmt(today()) + ".\n" + faehigText();
      const u = "Die App hat aus allen Bereichen diese Lage und Rangfolge berechnet:\n" + kxText(S, n) + "\n\nGib eine strategische Einordnung in höchstens vier Sätzen: Was ist in dieser Unternehmensphase der wichtigste Hebel, welche Maßnahmen hängen zusammen, was sollte warten? Wiederhole die Liste NICHT, nenne keine Nummern, behaupte keine Fähigkeiten. Frage: " + text.slice(0, 600);
      const j = await kiCall("/v1/ki/chat", { messages: [{ role: "system", content: sys.slice(0, SYS_MAX) }, { role: "user", content: u.slice(0, 7000) }] }, KI_T.call);
      let t = String((j && j.text) || "").trim();
      const nr = [...t.matchAll(/maßnahme[n]?\s*(?:nr\.?\s*)?(\d+)/gi)].map((m) => Number(m[1]));
      if (t && !nr.some((x) => x > n) && !faehigUebertreibung(t).length && t.length < 1600) {
        blocks.splice(2, 0, { k: "ki", t: "Einordnung: " + t.replace(/\[(Fakt|Annahme|Empfehlung)\]\s*/g, "") });
        engine = "ki";
      }
    } catch (e) {
      logEvent("warn", "ki.einordnung", e.message);
    }
  }
  blocks.push({ k: "hinweis", t: "Liste, Reihenfolge und Zuständigkeit berechnet die App aus deinen Daten und deiner Richtlinie – nicht das Sprachmodell. „Erledige alles, was du selbst kannst“ startet den Management-Lauf." });
  blocks.unshift(absichtBlock("analyse")); // ab 2.43: eine Analyse ändert nichts – sichtbar gemacht
  return { blocks, actions: [], topic: "kxTop", engine, absicht: "analyse", used: engine === "ki" ? ["lagebild"] : [], mode: "analyse" };
}
/* ab 2.40: KI-Ergänzung nur, wenn sie keine neuen Zahlen, Beträge, Orte oder Fähigkeiten erfindet */
function kiErgaenzungOk(t, basis) {
  if (!t || t.length > 1400) return false;
  const zahlen = (t.match(/\d+([.,]\d+)?/g) || []).filter((z) => !String(basis).includes(z));
  if (zahlen.length || /€|euro|prozent|%/i.test(t)) return false;
  if (typeof faehigUebertreibung === "function" && faehigUebertreibung(t).length) return false;
  return !/\b(ich habe|habe ich)\b[^.]{0,60}\b(gesendet|veröffentlicht|gebucht|kontaktiert|recherchiert)/i.test(t);
}
async function nutzerPlanAntwort(text, opt = {}) {
  const blocks = kxNutzerPlan(S);
  let engine = "lokal";
  if (opt.via !== "voice" && (await kiReady())) {
    try {
      const basis = blocksText(blocks) + "\n" + kxText(S, 5);
      const u = "Die App hat aus den Daten von Vivalink diesen Plan erstellt:\n" + basis.slice(0, 6000) + "\n\nErgänze in höchstens vier Sätzen, was in dieser Phase und Region am wichtigsten ist, in welcher Reihenfolge und welches Risiko besteht. Keine Zahlen, keine Beträge, keine Namen von Orten oder Organisationen, keine erfundenen Fakten, wiederhole den Plan nicht. Frage: " + text.slice(0, 400);
      const j = await kiCall("/v1/ki/chat", { messages: [{ role: "system", content: (KI_SYSTEM.split("\n")[0] + "\n" + faehigText()).slice(0, SYS_MAX) }, { role: "user", content: u }] }, KI_T.call);
      const t = String((j && j.text) || "").replace(/\[(Fakt|Annahme|Empfehlung)\]\s*/g, "").trim();
      if (kiErgaenzungOk(t, basis)) {
        blocks.splice(4, 0, { k: "ki", t: "Einordnung: " + t });
        engine = "ki";
      }
    } catch (e) {
      logEvent("warn", "ki.nutzerplan", e.message);
    }
  }
  blocks.push({ k: "hinweis", t: "Plan, Schritte und Zuständigkeiten berechnet die App aus deinen Daten; nichts davon wurde nach außen gesendet oder veröffentlicht." });
  return { blocks, actions: [], topic: "nutzerplan", engine, used: ["lagebild"], mode: "analyse" };
}
/* Klartext (für Sprachausgabe und Kopieren) */
function blocksText(blocks) {
  return blocks.map((b) => (b.k === "h" ? b.t + ":" : b.k === "ki" ? b.t : (AS_LABEL[b.k] ? AS_LABEL[b.k] + ": " : "") + b.t)).join("\n");
}
function speechText(blocks) {
  return blocks
    .filter((b) => b.k !== "h")
    .map((b) => (b.k === "test" ? "Getrennt als Testdaten: " : b.k === "annahme" ? "Annahme: " : b.k === "empfehlung" ? "Empfehlung: " : "") + b.t)
    .join(" ")
    .replace(/\[(Fakt|Annahme|Empfehlung|Testdaten)\]\s*/gi, "")
    .replace(/[„“"*#_]/g, "")
    .replace(/€/g, " Euro")
    .replace(/\s·\s/g, ", ")
    .slice(0, 2500);
}
