/* 7-Tage-Messung im Echtbetrieb (ab Agent 1.13.0 / App 2.48.0).

   Getrennt nach Art – nichts wird vermischt oder aufgebläht:
     echt       – produktive Arbeit (Aufträge, KI-Analysen für Aufträge, Reparaturen, Korrekturen)
     routine    – Routineprüfungen (Prüfaufrufe, Gesundheitschecks) – zählen NIE als Leistung
     simuliert  – Integrations- und Testläufe – zählen NIE als Leistung
   Vorbereitete, aber nicht ausgeführte Maßnahmen werden nicht gezählt. Wiederholungen derselben Sache zählen einmal
   (Aufrufer übergeben dafür eine Kennung; siehe einmalig()).
   Ablage: messung:<Tag> = { echt:{…}, routine:{…}, simuliert:{…} } (60 Tage), Beginn: messung:start (einmalig gesetzt). */

const tag = (now) => new Date(now).toISOString().slice(0, 10);
export const MESSUNG = Object.freeze({ tage: 7, aufbewahrungTage: 60 });
export const ARTEN = Object.freeze(["echt", "routine", "simuliert"]);

/* Beginn festhalten (erster Lauf nach der Bereitstellung von 1.13.0); nie überschreiben */
export async function messungStarten(c) {
  const v = await c.store.getMeta("messung:start", c.now);
  if (v && v.v) return v.v;
  const s = { at: c.now, tag: tag(c.now) };
  if (c.store.casMeta) await c.store.casMeta("messung:start", s, 0, c.now + 400 * 864e5, c.now);
  else await c.store.putMeta("messung:start", s, c.now + 400 * 864e5);
  return s;
}

/* Zähler erhöhen; art aus dem Aufrufkontext (c.messArt) oder ausdrücklich */
export async function messen(c, feld, n = 1, art = null) {
  if (!feld || !Number.isFinite(n) || n <= 0) return;
  const a = ARTEN.includes(art) ? art : ARTEN.includes(c.messArt) ? c.messArt : "echt";
  const k = "messung:" + tag(c.now);
  const m = ((await c.store.getMeta(k, c.now)) || {}).v || {};
  m[a] = m[a] || {};
  m[a][feld] = Math.round(((m[a][feld] || 0) + n) * 100) / 100;
  await c.store.putMeta(k, m, c.now + MESSUNG.aufbewahrungTage * 864e5);
}

/* Dieselbe Sache nur einmal zählen (z. B. dieselbe Reparatur an mehreren Läufen) */
export async function einmalig(c, schluessel, tageGueltig = 30) {
  const k = "messung:einmal:" + String(schluessel).slice(0, 120);
  if ((await c.store.getMeta(k, c.now)) != null) return false;
  await c.store.putMeta(k, 1, c.now + tageGueltig * 864e5);
  return true;
}

/* Grund einer Übergabe an Claude in feste Kategorien einordnen */
export function claudeGrund(why) {
  const w = String(why || "");
  if (/belegten Quellen|Internetzugang|Recherche/i.test(w)) return "quellen_noetig";
  if (/Testkanal|Repository/i.test(w)) return "repository_oder_test";
  if (/nicht für den KI-Worker vorgesehen/i.test(w)) return "art_nicht_vorgesehen";
  if (/nicht eingebunden/i.test(w)) return "ki_nicht_eingebunden";
  if (/unbrauchbar/i.test(w)) return "ki_antwort_unbrauchbar";
  if (/KI-Worker/i.test(w)) return "ki_nicht_verfuegbar";
  return "sonstiges";
}

/* Auswertung für die App: die letzten bis zu 7 Tage ab Messbeginn, getrennt nach Art */
export async function messungLesen(c) {
  const start = ((await c.store.getMeta("messung:start", c.now)) || {}).v || null;
  if (!start) return { laeuft: false, hinweis: "Messung beginnt mit dem ersten Lauf von Agent 1.13.0" };
  const tageSeit = Math.floor((c.now - start.at) / 864e5) + 1;
  const n = Math.min(MESSUNG.tage, tageSeit);
  const summe = { echt: {}, routine: {}, simuliert: {} };
  const jeTag = [];
  for (let i = n - 1; i >= 0; i--) {
    const t = tag(c.now - i * 864e5);
    if (t < start.tag) continue;
    const m = ((await c.store.getMeta("messung:" + t, c.now)) || {}).v || {};
    jeTag.push({ tag: t, echt: m.echt || {} });
    for (const a of ARTEN) for (const [k, v] of Object.entries(m[a] || {})) summe[a][k] = Math.round(((summe[a][k] || 0) + v) * 100) / 100;
  }
  const e = summe.echt,
    g = (k) => e[k] || 0;
  const gruende = Object.fromEntries(Object.entries(e).filter(([k]) => k.startsWith("claudeGrund_")).map(([k, v]) => [k.slice(12), v]));
  const kiKlassen = Object.fromEntries(Object.entries(e).filter(([k]) => k.startsWith("kiFehl_")).map(([k, v]) => [k.slice(7), v]));
  return {
    laeuft: true,
    beginn: start.tag,
    tag: Math.min(tageSeit, MESSUNG.tage),
    abgeschlossen: tageSeit > MESSUNG.tage,
    echt: {
      selbstErledigt: g("selbstErledigt"),
      kiAnalysenOk: g("kiOk"),
      kiAnalysenFehl: g("kiFehl"),
      kiFehlerKlassen: kiKlassen,
      claudeRueckgriffe: g("claudeRueckgriff"),
      claudeGruende: gruende,
      stoerungenSelbstBehoben: g("serverReparaturWirksam"), // nur mit belegter Wirkung; vorbereitete Korrekturen zählen erst nach Übernahme durch den Gründer (nicht automatisch erkennbar)
      serverReparaturen: g("serverReparatur"),
      serverReparaturenWirksam: g("serverReparaturWirksam"),
      korrekturenVorbereitet: g("korrekturBereit"),
      korrekturenFehlgeschlagen: g("korrekturFehl"),
      wirkungBelegt: g("wirkungBelegt"),
      eingriffe: g("eingriff"),
      kiNeurons: Math.round(g("kiNeurons")),
      actionsMinuten: Math.round(g("actionsSek") / 60),
    },
    routine: summe.routine,
    simuliert: summe.simuliert,
    jeTag,
  };
}
