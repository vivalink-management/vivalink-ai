/* Wochenplan mit Zeitbedarf (ab 2.33). Nur Anzeige und Planungshilfe: verändert keine Daten.
   Grundlage: alle Fristen und Wiedervorlagen aus „Lage und Fristen“ (lageItems) plus offene Aufgaben ohne Frist.
   Zeitbedarf: eigene Angabe an der Aufgabe (Minuten) – sonst ein ausdrücklich als Annahme gekennzeichneter Richtwert.
   Kapazität (Stunden pro Woche) legt der Gründer selbst fest (nur auf diesem Gerät); ohne Angabe keine Bewertung. */
const WP_RICHTWERT = { aufgabe: 30, massnahme: 15, fin: 15, dec: 30, post: 15, agent: 10, beleg: 10, mab: 45 };
const WP_RICHTWERT_TXT = "Richtwerte (Annahme, ohne eigene Angabe): Aufgabe 30 Min., Entscheidung 30, Monatsabschluss 45, Finanzposten/Maßnahme/Beitrag 15, Agent-Eingang/Beleg 10.";
const WP_TAG_WARN = 240; // mehr als 4 Std. an einem Tag: Hinweis „Tag voll“ (Annahme)
const wpMontag = (t) => addDays(t, -((new Date(t + "T12:00").getDay() + 6) % 7));

function wochenplan(T = S, woche = 0, t = today(), kapStd = null) {
  const mo = addDays(wpMontag(t), 7 * woche),
    so = addDays(mo, 6),
    start = woche === 0 ? t : mo; // diese Woche: Vergangenes und Überfälliges auf heute
  const tage = Array.from({ length: 7 }, (_, i) => ({ d: addDays(mo, i), L: [], min: 0, termine: [] })).filter((x) => x.d >= start);
  const I = typeof lageItems === "function" ? lageItems(T, t, 6 + 7 * woche + 7) : [];
  const tasks = new Map(liveTasks(T).map((x) => [x.id, x]));
  const eintrag = (x) => {
    const task = x.src === "aufgabe" && tasks.get(x.id);
    const eigen = task && task.min ? task.min : null;
    const src = x.title === "Kontostand abgleichen" ? "fin" : /^Monatsabschluss/.test(x.title) ? "mab" : x.src;
    return { title: x.title, src: x.src, a: x.a, id: x.id, d: x.d, min: eigen || WP_RICHTWERT[src] || 0, geschaetzt: !eigen, privat: x.src === "agent" || x.src === "beleg" };
  };
  for (const x of I) {
    if (x.src === "meetup") {
      // Termin, kein Arbeitspaket mit bekanntem Aufwand – aber der Tag ist dann nicht „frei“ (Fehler bis 2.37)
      const tg = tage.find((y) => y.d === x.d);
      if (tg) tg.termine.push({ title: x.title });
      continue;
    }
    if (x.d > so) continue;
    // überfällige Aufgaben (Datum vor heute) sollen heute angezeigt werden
    if (woche === 0 && x.d < start) {
      const heuteTag = tage.find((y) => y.d === t);
      if (heuteTag) heuteTag.L.push(eintrag(x));
      continue;
    }
    if (woche > 0 && x.d < mo) continue; // Überfälliges steht in dieser Woche
    const tag = tage.find((y) => y.d === x.d);
    if (tag) tag.L.push(eintrag(x));
  }
  for (const g of tage) g.min = g.L.reduce((s, x) => s + x.min, 0);
  const geplant = tage.reduce((s, g) => s + g.min, 0);
  // offene Aufgaben ohne Frist (nach Reihenfolge/Priorität) – nur als Vorschlag, solange Kapazität frei ist
  const kapMin = kapStd > 0 ? Math.round(kapStd * 60) : null;
  const frei = kapMin != null ? kapMin - geplant : null;
  const ohne = [];
  let rest = frei == null ? 0 : frei;
  for (const x of orderTasks(liveTasks(T).filter((y) => !y.done && !y.due && !blockedBy(y, T)), T)) {
    const m = x.min || WP_RICHTWERT.aufgabe;
    if (frei == null ? ohne.length >= 3 : m > rest) break;
    ohne.push({ title: x.title, src: "aufgabe", a: "editTask", id: x.id, min: m, geschaetzt: !x.min, prio: x.prio });
    rest -= m;
  }
  const alle = tage.flatMap((g) => g.L);
  const termine = I.filter((x) => x.src === "meetup" && x.d >= mo && x.d <= so).map((x) => ({ d: x.d, title: x.title }));
  return {
    woche,
    mo,
    so,
    tage,
    ohne,
    termine,
    geplant,
    geschaetzt: alle.filter((x) => x.geschaetzt).reduce((s, x) => s + x.min, 0),
    kapMin,
    ueber: kapMin != null && geplant > kapMin ? geplant - kapMin : 0,
    volleTage: tage.filter((g) => g.min > WP_TAG_WARN).map((g) => g.d),
  };
}
const wpStd = (min) => (min >= 60 ? (Math.round((min / 60) * 10) / 10).toString().replace(".", ",") + " Std." : min + " Min.");

/* Text für Wochenbericht und Assistent: eigene Titel; Agent-Eingang und Belege nur als Anzahl */
function wochenplanText(p) {
  const L = [`Wochenplan ${fmt(p.mo)} – ${fmt(p.so)}: ${wpStd(p.geplant)} eingeplant${p.geschaetzt ? " (davon " + wpStd(p.geschaetzt) + " nach Richtwerten geschätzt)" : ""}${p.kapMin != null ? ", Kapazität " + wpStd(p.kapMin) + (p.ueber ? " – " + wpStd(p.ueber) + " zu viel" : "") : ", Kapazität nicht festgelegt"}`];
  for (const g of p.tage.filter((x) => !x.L.length && x.termine && x.termine.length)) L.push(`- ${WD[new Date(g.d + "T12:00").getDay()]} ${fmt(g.d)}: Termin ${g.termine.map((x) => x.title).join("; ")}`);
  for (const g of p.tage.filter((x) => x.L.length)) {
    const eig = g.L.filter((x) => !x.privat),
      priv = g.L.length - eig.length;
    L.push(`- ${WD[new Date(g.d + "T12:00").getDay()]} ${fmt(g.d)} (${wpStd(g.min)}): ${eig.map((x) => x.title).join("; ")}${priv ? (eig.length ? "; " : "") + pl(priv, "Eintrag", "Einträge") + " aus Agent-Eingang/Belegen" : ""}`);
  }
  if (p.ohne.length) L.push("- ohne Frist, Vorschlag: " + p.ohne.map((x) => x.title).join("; "));
  if (p.volleTage.length) L.push("- volle Tage (über " + wpStd(WP_TAG_WARN) + "): " + p.volleTage.map(fmt).join(", "));
  return L;
}

let WP_UI = { woche: 0, kap: null };
async function wpLadeKap() {
  const c = await kvGet("wochenplan").catch(() => null);
  WP_UI.kap = c && c.kapStd > 0 ? c.kapStd : null;
}
async function wpSheet() {
  await wpLadeKap();
  const p = wochenplan(S, WP_UI.woche, today(), WP_UI.kap);
  const t = today();
  const eintrag = (x) =>
    `<div class="row sp wpitem" data-a="lageGo" data-id="${esc(x.a + (x.id ? ":" + x.id : ""))}" style="flex-wrap:nowrap;padding:5px 0;border-bottom:1px solid var(--bd)"><div><div>${esc(x.title)}</div><div class="mut">${esc(LAGE_SRC[x.src] || "Aufgabe")} · ${wpStd(x.min)}${x.geschaetzt ? " (Richtwert)" : ""}</div></div><span class="mut">›</span></div>`;
  const kopf = p.kapMin != null ? `${wpStd(p.geplant)} von ${wpStd(p.kapMin)} verplant${p.ueber ? ` – <b class="neg">${wpStd(p.ueber)} zu viel</b>` : ""}` : `${wpStd(p.geplant)} eingeplant · Kapazität nicht festgelegt`;
  sheet(`<h1>Wochenplan</h1><p class="mut">Fristen und Wiedervorlagen aller Bereiche mit Zeitbedarf. Eigene Angaben zum Zeitbedarf trägst du an der Aufgabe ein; sonst gelten Richtwerte (Annahme). Nur Planungshilfe – hier wird nichts verändert.</p>
<div class="row"><button class="s${p.woche === 0 ? " p" : ""}" data-a="wpWoche" data-id="0">Diese Woche</button><button class="s${p.woche === 1 ? " p" : ""}" data-a="wpWoche" data-id="1">Nächste Woche</button></div>
<div class="card ${p.ueber || p.volleTage.length ? "rec warn" : ""}" id="wpKopf"><b>${fmt(p.mo)} – ${fmt(p.so)}</b><div class="mut">${kopf}${p.geschaetzt ? " · davon " + wpStd(p.geschaetzt) + " geschätzt" : ""}</div>${p.volleTage.length ? `<div class="mut">Volle Tage (über ${wpStd(WP_TAG_WARN)}): ${p.volleTage.map((d) => WD[new Date(d + "T12:00").getDay()] + " " + fmt(d)).join(", ")}</div>` : ""}${p.termine.length ? `<div class="mut">Termine: ${p.termine.map((x) => esc(x.title) + " " + fmt(x.d)).join(", ")}</div>` : ""}</div>
${p.tage.map((g) => `<div class="card" id="wp-${g.d}"><b>${g.d === t ? "Heute" : WD[new Date(g.d + "T12:00").getDay()] + " " + fmt(g.d)}</b> <span class="mut">${g.L.length ? wpStd(g.min) + (g.termine.length ? " · Termin" : "") : g.termine.length ? "Termin" : "frei"}</span>${g.termine.map((x) => `<div class="wpitem" style="padding:5px 0;border-bottom:1px solid var(--bd)">📍 ${esc(x.title)} <span class="mut">(Termin, Zeitbedarf nicht eingeplant)</span></div>`).join("")}${g.L.map(eintrag).join("")}</div>`).join("")}
${p.ohne.length ? `<h2>Ohne Frist (Vorschlag)</h2><div class="card" id="wpOhne">${p.ohne.map(eintrag).join("")}</div>` : ""}
<h2>Kapazität</h2><div class="card"><label for="wpKap">Stunden pro Woche für Vivalink (nur auf diesem Gerät)</label><div class="row"><input id="wpKap" inputmode="decimal" placeholder="nicht festgelegt" value="${p.kapMin != null ? String(p.kapMin / 60).replace(".", ",") : ""}" style="flex:1"><button data-a="wpKapSave">Speichern</button></div><p class="mut">${esc(WP_RICHTWERT_TXT)}</p></div>
<div class="row"><button data-a="lage">Lage und Fristen</button><button data-a="close">Schließen</button></div>`);
}
async function wpAction(a, id) {
  if (a === "wp") return (WP_UI.woche = 0), wpSheet();
  if (a === "wpWoche") return (WP_UI.woche = id === "1" ? 1 : 0), wpSheet();
  if (a === "wpKapSave") {
    const v = val("wpKap").trim();
    const n = v ? Number(v.replace(",", ".")) : null;
    if (v && !(n > 0 && n <= 100)) return toast("Bitte Stunden zwischen 0,5 und 100 eingeben oder leer lassen");
    await kvPut("wochenplan", { kapStd: n }).catch(() => {});
    toast(n ? "Kapazität gespeichert" : "Kapazität entfernt");
    return wpSheet();
  }
}
