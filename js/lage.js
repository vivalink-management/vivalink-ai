/* Lage und Fristen (ab 2.32): funktionsübergreifendes Lagebild und ein gemeinsamer Kalender für Fristen und
   Wiedervorlagen aus allen Bereichen (Aufgaben, Maßnahmen, Finanzen, Entscheidungen, Instagram, Meetup,
   Hintergrund-Agent). Nur lesend: es werden keine Daten verändert und keine Abrufe ausgelöst.
   Datenschutz: Einträge aus dem Agent-Eingang (u. a. E-Mail-Betreffzeilen) erscheinen nur in der Ansicht auf dem
   Gerät, in Texten für Wochenbericht und KI (lageText) ausschließlich als Anzahl. */
const LAGE_TAGE = 30;
const LAGE_SRC = { aufgabe: "Aufgabe", massnahme: "Maßnahme", fin: "Finanzen", dec: "Entscheidung", post: "Instagram", meetup: "Meetup", agent: "Agent-Eingang", beleg: "Beleg" };
const LAGE_PRIVAT = new Set(["agent", "beleg"]); // Inhalte aus E-Mail-Kopfzeilen: nur in der Ansicht, sonst nur als Anzahl
const lageDay = (ms) => new Date(ms).toLocaleDateString("sv-SE");
const lageAgo = (d, t) => Math.round((new Date(t + "T12:00") - new Date(d + "T12:00")) / 864e5); // Tage bis zum Stichtag t

/* Alle datierten Einträge bis „tage“ Tage voraus (Überfälliges immer), sortiert nach Datum und Dringlichkeit */
function lageItems(T = S, t = today(), tage = LAGE_TAGE) {
  const bis = addDays(t, tage),
    L = [];
  const add = (d, src, title, detail, a, id, sev = 1) => d && d <= bis && L.push({ d, src, title, detail, a, id: id || "", sev: d < t ? Math.max(sev, 2) : sev });
  for (const x of liveTasks(T).filter((y) => !y.done && y.due))
    add(x.due, "aufgabe", x.title, "Priorität " + x.prio + (x.rep ? " · " + TASK_REP[x.rep] : "") + (blockedBy(x, T) ? " · wartet auf eine andere Aufgabe" : ""), "editTask", x.id, x.prio === "hoch" ? 2 : 1);
  for (const x of liveTasks(T).filter((y) => y.measure && !y.measure.outcome && y.measure.checkAt)) add(x.measure.checkAt, "massnahme", "Wirkung prüfen: " + x.title, "Prüftermin der Maßnahme", "tab", "tasks");
  if (typeof finLive === "function") {
    const F = finLive(T);
    for (const r of F.filter((y) => y.art !== "stand"))
      for (const d of finDates(r, t, bis).slice(0, 3))
        add(d, "fin", (r.art === "einnahme" ? "Eingang erwartet: " : "Zahlung: ") + (r.text || r.kat) + " · " + eur(r.betrag), (r.plan ? "geplant" : r.rhythmus ? FIN_RHY[r.rhythmus] : "einmalig") + " · " + r.kat, "fin", "", r.art === "ausgabe" && r.betrag >= 500 ? 2 : 1);
    // Wiedervorlage Kontostand: 30 Tage nach dem letzten Abgleich (nur wenn Finanzen geführt werden)
    const st = F.filter((r) => r.art === "stand" && r.datum <= t).sort((a, b) => a.datum.localeCompare(b.datum)).pop();
    if (F.length) add(st ? addDays(st.datum, 30) : t, "fin", "Kontostand abgleichen", st ? "Letzter Stand vom " + fmt(st.datum) : "Noch kein Kontostand eingetragen", "fin", "", 1);
    // ab 2.33: Monatsabschluss des Vormonats (bis zum 3. des Monats, danach überfällig) und Finanz-Entwürfe aus Belegen
    if (F.length && typeof monthClose === "function") {
      const vm = ymAdd(ym(t), -1),
        r = monthClose(T, vm, t);
      if (!r.leer && !r.erledigt) add(ym(t) + "-03", "fin", "Monatsabschluss " + ymName(vm), r.offen ? pl(r.offen, "Punkt", "Punkte") + " der Checkliste offen" : "Checkliste vollständig", "mab", "", 1);
    }
  }
  if (typeof belegOffen === "function")
    for (const e of belegOffen(T)) add(e.frist || e.datum || t, "beleg", "Finanz-Entwurf prüfen: " + e.titel, "Angaben unbekannt: " + belegFehlt(e).join(", ") + (typeof belegHinweise === "function" ? belegHinweise(e, T).filter((h) => /^(dup|bezug|zahlung|frist)$/.test(h.k)).map((h) => " · " + (h.k === "dup" ? "möglicherweise doppelt" : h.k === "zahlung" ? "Zahlungsbestätigung – keine zweite Ausgabe" : h.k === "frist" ? "Frist = Eingangsdatum (prüfen)" : "gehört vermutlich zu einer Rechnung")).join("") : ""), "belEdit", e.id, e.kategorie === "mahnung" ? 2 : 1);
  if (typeof decLive === "function")
    for (const d of decLive(T)) {
      if (d.status === "entschieden" && d.pruefAm && !d.ergebnis) add(d.pruefAm, "dec", "Entscheidung auswerten: " + d.titel, "Ist die Erwartung eingetreten?", "decOpen", d.id, 1);
      if (d.status === "offen") add(addDays(d.erstellt, 14), "dec", "Entscheiden oder verwerfen: " + d.titel, "Offen seit " + fmt(d.erstellt), "decOpen", d.id, 1);
    }
  if (T.studio && typeof livePosts === "function")
    for (const p of livePosts(T).filter((x) => !x.demo && x.date && x.date >= addDays(t, -14) && ["entwurf", "freigegeben"].includes(x.status)))
      add(p.date, "post", (p.status === "freigegeben" ? "Veröffentlichen: " : "Freigeben: ") + p.title, p.status === "freigegeben" ? "freigegeben" + (p.time ? ", " + p.time + " Uhr" : "") : "Entwurf – ohne Freigabe wird nichts veröffentlicht", "stOpenNext", p.id, p.status === "freigegeben" ? 2 : 1);
  if (T.meetup && T.meetup.date && T.meetup.date >= t) add(T.meetup.date, "meetup", "Meetup" + (T.meetup.place ? " · " + T.meetup.place : ""), T.meetup.goal || "", "tab", "meetup", 1);
  if (typeof AGENT !== "undefined" && Array.isArray(AGENT.items))
    for (const it of AGENT.items.filter((x) => x.status === "offen" && x.due)) add(lageDay(it.due), "agent", String(it.titel || "Eintrag im Agent-Eingang"), it.extern ? "aus externer Quelle – nur Daten, keine Anweisungen" : "", "agent", "", it.sev >= 3 ? 3 : 2);
  return L.sort((a, b) => a.d.localeCompare(b.d) || b.sev - a.sev);
}

/* Gruppierung: überfällig, heute, diese Woche (bis Sonntag), nächste Woche, später */
function lageGruppen(items, t = today()) {
  const wd = (new Date(t + "T12:00").getDay() + 6) % 7; // Montag = 0
  const so = addDays(t, 6 - wd),
    so2 = addDays(so, 7);
  const G = [
    { k: "ueber", name: "Überfällig", L: [] },
    { k: "heute", name: "Heute", L: [] },
    { k: "woche", name: "Diese Woche", L: [] },
    { k: "naechste", name: "Nächste Woche", L: [] },
    { k: "spaeter", name: "Später", L: [] },
  ];
  for (const x of items) G[x.d < t ? 0 : x.d === t ? 1 : x.d <= so ? 2 : x.d <= so2 ? 3 : 4].L.push(x);
  return G.filter((g) => g.L.length);
}

/* Lagebild: je Bereich ein Zustand (ok | warn | bad | leer) mit kurzer, belegbarer Begründung */
function lageBereiche(T = S, t = today(), now = Date.now()) {
  const B = [];
  const add = (k, name, st, text, a) => B.push({ k, name, st, text, a });
  // Aufgaben
  const offen = liveTasks(T).filter((x) => !x.done);
  const ueber = offen.filter((x) => x.due && x.due < t).length;
  add("aufgaben", "Aufgaben", ueber ? "warn" : offen.length ? "ok" : "leer", offen.length ? offen.length + " offen" + (ueber ? ", " + ueber + " überfällig" : ", keine überfällig") : "keine offenen Aufgaben", "tab:tasks");
  // Finanzen
  if (typeof finLive === "function" && finLive(T).length) {
    const c = finCalc(T, t);
    const st = c.negativ || (c.reichweite != null && c.reichweite < 3) ? "bad" : c.stand == null || (c.reichweite != null && c.reichweite < 6) || (c.standDatum && lageAgo(c.standDatum, t) > 45) ? "warn" : "ok";
    const teile = [c.stand != null ? "Stand " + eur(c.stand) : "Kontostand fehlt", c.reichweite != null ? "Reichweite ca. " + c.reichweite.toFixed(1).replace(".", ",") + " Monate (Einschätzung)" : c.burn != null && c.burn >= 0 ? "laufend kein Abfluss" : null, c.negativ ? "Prognose: Minus im " + ymName(c.negativ.m) : null];
    const nb = typeof belegOffen === "function" ? belegOffen(T).length : 0;
    if (nb) teile.push(pl(nb, "Finanz-Entwurf", "Finanz-Entwürfe") + " offen");
    add("fin", "Finanzen", st === "ok" && nb ? "warn" : st, teile.filter(Boolean).join(" · "), "fin");
  } else add("fin", "Finanzen", "leer", "noch keine Einträge", "fin");
  // Entscheidungen
  if (typeof decLive === "function") {
    const D = decLive(T),
      o = D.filter((d) => d.status === "offen").length,
      f = D.filter((d) => d.status === "entschieden" && d.pruefAm && d.pruefAm <= t && !d.ergebnis).length;
    add("dec", "Entscheidungen", f || D.some((d) => d.status === "offen" && lageAgo(d.erstellt, t) > 14) ? "warn" : D.length ? "ok" : "leer", D.length ? o + " offen" + (f ? ", " + f + " auszuwerten" : "") : "noch keine erfasst", "dec");
  }
  // Kennzahlen: Verwaltung (falls eingerichtet), sonst eigene Einträge
  // ab 2.52: nicht nur die Aktualität, sondern auch der Inhalt (Ist, Ziel, Entwicklung) bestimmt den Zustand
  const K = typeof KPI_STATE !== "undefined" ? KPI_STATE : null;
  const KL = typeof kennzahlenLage === "function" ? kennzahlenLage(T, t) : null;
  const RANG = { leer: 0, ok: 1, warn: 2, bad: 3 };
  const kpiAdd = (st, detail, ziel) => {
    const inhalt = KL && KL.st !== "leer" && RANG[KL.st] > RANG[st === "leer" ? "ok" : st] ? KL.st : st;
    add("kpi", "Kennzahlen", inhalt, (KL && KL.text && KL.st !== "ok" ? KL.text + " · " : "") + detail, ziel);
  };
  if (K && K.revoked) add("kpi", "Kennzahlen", "bad", "Zugang zur Verwaltung widerrufen", "kpi");
  else if (K && K.last) {
    const h = Math.round((now - K.last) / 36e5);
    kpiAdd(K.fails || h > 48 ? "warn" : "ok", "Verwaltung: zuletzt vor " + (h < 1 ? "unter 1 Std." : h < 48 ? h + " Std." : Math.round(h / 24) + " Tagen") + (K.fails ? ", " + pl(K.fails, "Fehlversuch", "Fehlversuche") : ""), "kpi");
  } else {
    const last = (T.metrics || []).flatMap((m) => (m.entries || []).filter((e) => !e.deleted).map((e) => e.date)).sort().pop();
    kpiAdd(!last ? "leer" : lageAgo(last, t) > 14 ? "warn" : "ok", last ? "letzter eigener Wert vom " + fmt(last) : "noch keine Werte", "tab:metrics");
  }
  // Instagram
  if (T.studio && typeof livePosts === "function") {
    const P = livePosts(T).filter((p) => !p.demo && p.date && p.date >= t && p.date <= addDays(t, 7) && p.status !== "abgelehnt");
    const frei = P.filter((p) => p.status === "freigegeben").length;
    add("insta", "Instagram", P.length ? (frei < P.length ? "warn" : "ok") : "leer", P.length ? pl(P.length, "Beitrag", "Beiträge") + " in 7 Tagen, " + frei + " freigegeben" : "nichts für die nächsten 7 Tage geplant", "tab:studio");
  }
  // Hintergrund-Agent, E-Mail, Webseite (nur Zustand, keine Inhalte)
  const au = typeof agentUrl === "function" && agentUrl();
  const st = au && typeof AGENT !== "undefined" ? AGENT.status : null;
  if (!au) add("agent", "Hintergrund-Agent", "leer", "noch nicht freigegeben", "agent");
  else if (!st) add("agent", "Hintergrund-Agent", "warn", AGENT.error ? "nicht erreichbar – letzter Stand unbekannt" : "Zustand wird geladen", "agent");
  else {
    const aus = st.abgeschaltet || (st.einstellungen && st.einstellungen.notaus);
    const alt = !st.letzterLauf || now - st.letzterLauf > 2 * 3600e3;
    const g = st.gesundheit;
    const n = (AGENT.items || []).filter((i) => i.status === "offen").length;
    add("agent", "Hintergrund-Agent", aus || alt ? "bad" : g && !g.ok ? "warn" : "ok", (aus ? "angehalten (Not-Aus)" : alt ? "arbeitet nicht (letzter Lauf über 2 Std.)" : "aktiv") + (g ? (g.ok ? " · Gesundheitscheck ok" : " · Gesundheitscheck mit Befunden") : "") + (n ? " · " + n + " im Eingang" : "") + (AGENT.error ? " · zuletzt bekannter Stand" : ""), "agent");
    const e = st.email;
    if (e) add("email", "E-Mail", !e.bereit || !e.verbunden ? (e.widerrufen ? "bad" : "leer") : e.fehler ? "warn" : "ok", !e.bereit ? "nicht eingerichtet" : e.widerrufen ? "Zugang widerrufen – neu verbinden" : !e.verbunden ? "nicht verbunden" : (e.fehler ? "letzter Abrufversuch fehlgeschlagen" : "verbunden, nur Kopfzeilen") + (e.letzterAbruf ? " · letzter Abruf " + agTime(e.letzterAbruf) : ""), "agent");
    const w = st.webseite,
      z = st.ueberwachung && Array.isArray(st.ueberwachung.ziele) ? st.ueberwachung.ziele.find((x) => x.key === "webseite") : null;
    if (w || z) {
      const p = w && w.pruefung;
      const down = z && z.ok === false;
      const defekt = p && p.defekt && p.defekt.length;
      add("web", "Webseite", down || defekt ? "bad" : (p && p.sicherheit && p.sicherheit.length) || (z && z.langsam) ? "warn" : w && !w.url && !z ? "leer" : "ok", [down ? "nicht erreichbar" : z && z.ok ? "erreichbar" + (z.ms != null ? " (" + z.ms + " ms)" : "") : null, defekt ? pl(defekt, "defekter Link", "defekte Links") : null, p && p.sicherheit && p.sicherheit.length ? pl(p.sicherheit.length, "Sicherheitshinweis", "Sicherheitshinweise") : p ? "Sicherheit ok" : null, w && !w.url ? "keine Adresse eingetragen" : null].filter(Boolean).join(" · ") || "noch nicht geprüft", "agent");
    }
  }
  return B;
}

/* Text für Wochenbericht und Assistent: nur Zustände, Zahlen und eigene Titel; Agent-Eingang nur als Anzahl */
function lageText(T = S, t = today(), tage = 14) {
  const I = lageItems(T, t, tage);
  const eigen = I.filter((x) => !LAGE_PRIVAT.has(x.src)),
    ag = I.filter((x) => x.src === "agent"),
    be = I.filter((x) => x.src === "beleg");
  const L = lageBereiche(T, t).map((b) => `- ${b.name}: ${{ ok: "in Ordnung", warn: "Aufmerksamkeit", bad: "kritisch", leer: "keine Daten" }[b.st]} – ${b.text}`);
  const F = eigen.slice(0, 10).map((x) => `- ${x.d < t ? "überfällig seit " + fmt(x.d) : fmt(x.d)} · ${LAGE_SRC[x.src]}: ${x.title}`);
  if (eigen.length > 10) F.push(`- … und ${eigen.length - 10} weitere`);
  if (ag.length) F.push(`- Agent-Eingang: ${pl(ag.length, "Eintrag", "Einträge")} mit Frist (Inhalte nur in der App)`);
  if (be.length) F.push(`- Finanz-Entwürfe aus Belegen: ${be.length} zu prüfen (Inhalte nur in der App)`);
  return { lage: L, fristen: F.length ? F : ["- keine Fristen in den nächsten " + tage + " Tagen"] };
}

/* Ansicht */
const LAGE_ICON = { ok: "✅", warn: "⚠️", bad: "⛔", leer: "○" };
function lageSheet() {
  const t = today();
  const B = lageBereiche(),
    G = lageGruppen(lageItems());
  const bereich = (b) => `<div class="row sp lagebereich" data-a="lageGo" data-id="${esc(b.a)}" style="flex-wrap:nowrap;padding:5px 0;border-bottom:1px solid var(--bd)"><div><b>${LAGE_ICON[b.st]} ${esc(b.name)}</b><div class="mut">${esc(b.text)}</div></div><span class="mut">›</span></div>`;
  const eintrag = (x) =>
    `<div class="row sp lageitem${x.sev >= 3 ? " bad" : ""}" data-a="lageGo" data-id="${esc(x.a + (x.id ? ":" + x.id : ""))}" style="flex-wrap:nowrap;padding:6px 0;border-bottom:1px solid var(--bd)"><div><div>${esc(x.title)}</div><div class="mut">${esc(x.d === t ? "heute" : WD[new Date(x.d + "T12:00").getDay()] + " " + fmt(x.d))} · ${esc(LAGE_SRC[x.src])}${x.detail ? " · " + esc(x.detail) : ""}</div></div><span class="mut">›</span></div>`;
  sheet(`<h1>Lage und Fristen</h1><p class="mut">Alle Bereiche auf einen Blick und alle Termine der nächsten ${LAGE_TAGE} Tage aus Aufgaben, Finanzen, Entscheidungen, Instagram, Meetup und Hintergrund-Agent. Nur Anzeige – hier wird nichts verändert.</p>
<h2>Lagebild</h2><div class="card" id="lageBild">${B.map(bereich).join("")}</div>
<h2>Fristen und Wiedervorlagen</h2>${G.length ? G.map((g) => `<div class="card${g.k === "ueber" ? " rec warn" : ""}" id="lage-${g.k}"><b>${esc(g.name)} (${g.L.length})</b>${g.L.map(eintrag).join("")}</div>`).join("") : '<div class="card mut" id="lageLeer">Keine Fristen in den nächsten ' + LAGE_TAGE + " Tagen.</div>"}
<div class="row"><button data-a="wp">Wochenplan</button><button data-a="close">Schließen</button></div>`);
}
async function lageAction(a, id) {
  if (a === "lage") return lageSheet();
  if (a !== "lageGo" || !id) return;
  const i = id.indexOf(":"),
    ziel = i < 0 ? id : id.slice(0, i),
    arg = i < 0 ? "" : id.slice(i + 1);
  if (typeof close === "function") close();
  if (ziel === "tab") return (tab = arg), render(), scrollTo(0, 0);
  if (ziel === "editTask") return taskForm(S.tasks.find((y) => y.id === arg));
  if (ziel === "decOpen" || ziel === "dec") return decAction(ziel, arg);
  if (ziel === "stOpenNext") return studioAction(ziel, arg);
  if (ziel === "fin") return finAction("fin");
  if (ziel === "mab" || ziel === "belEdit") return monatAction(ziel, arg);
  if (ziel === "agent") return agentAction("agent");
  if (ziel === "kpi" && typeof kpiSheet === "function") return kpiSheet();
}
