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
  // „unbrauchbar“ muss vor dem allgemeinen KI‑Worker‑Check geprüft werden,
  // sonst wird bei Texten wie „Antwort des KI-Workers unbrauchbar …“ fälschlich
  // die Klasse „ki_nicht_verfuegbar“ zurückgegeben.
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
  const abgeschlossen = tageSeit > MESSUNG.tage;
  return {
    laeuft: true,
    beginn: start.tag,
    beginnAt: new Date(start.at).toISOString(), // ab 1.18.0: exakter Zeitpunkt des ersten Laufs (nie verändert)
    tag: Math.min(tageSeit, MESSUNG.tage),
    abgeschlossen,
    echt: echtFelder(summe.echt),
    routine: summe.routine,
    simuliert: summe.simuliert,
    jeTag,
    // ab 2.54 (Agent-Code, Bereitstellung nur nach Freigabe): feste Auswertung des Messzeitraums – vor dem Ende nur das
    // Enddatum, danach die Bewertung (die laufende Anzeige ist nach Ablauf ein gleitendes Fenster, nicht der Messzeitraum)
    auswertung: await messungAuswertung(c),
    fortlaufend: await messungFortlaufend(c, start),
  };
}

/* Felder der echten Arbeit aus den Rohzählern (gemeinsam für laufende Anzeige und feste Auswertung) */
function echtFelder(e) {
  const g = (k) => e[k] || 0;
  const gruende = Object.fromEntries(Object.entries(e).filter(([k]) => k.startsWith("claudeGrund_")).map(([k, v]) => [k.slice(12), v]));
  const kiKlassen = Object.fromEntries(Object.entries(e).filter(([k]) => k.startsWith("kiFehl_")).map(([k, v]) => [k.slice(7), v]));
  return {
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
  };
}

/* ab 2.54: Auswertung des FESTEN Messzeitraums (Beginn + 7 Kalendertage, z. B. 16.12.–22.12.), nur lesend.
   - Der Beginn (messung:start) wird nie verändert oder neu gesetzt – die laufende Messung wird nicht zurückgesetzt.
   - Vor dem Ende: { fertig: false, endetAm } – keine vorgezogene Bewertung.
   - Tage ohne jede Aufzeichnung heißen „ohne Daten“ und werden nicht als 0 Leistung gedeutet.
   - Nur „echt“ fließt in die Bewertung; Routine und Simulation stehen getrennt daneben.
   - Bewertungen sind feste Regeln (keine KI), jede mit Grundlage; ohne ausreichende Daten „keine Aussage“. */
/* ab 1.18.0 (2.55): zwei Sichten auf denselben Messzeitraum, beide aus dem unveränderten Beginn (messung:start):
   - kalender:     7 Kalendertage (UTC) ab dem Tag des Beginns, z. B. 16.–22.12.; fertig am Ende des 7. Tages (00:00 UTC)
   - vollstaendig: 7 vollständige 24-Stunden-Abschnitte ab dem exakten Beginn, z. B. 16.12. 23:30 UTC → 23.12. 23:30 UTC;
                   MASSGEBLICH, sobald fertig. Gespeichert wird tagesgenau (messung:<Tag>, UTC) – darum umfasst diese Sicht
                   die Tage vom Beginn bis zum Tag des Endes; am Endtag können Ereignisse nach der Endzeit (bis 24:00 UTC)
                   enthalten sein (höchstens der Rest dieses Tages; das wird ausdrücklich genannt). Am Beginntag gibt es vor
                   dem Beginn keine Aufzeichnung der Messung. */
async function sichtSumme(c, tage) {
  const summe = { echt: {}, routine: {}, simuliert: {} };
  const jeTag = [];
  let ohneDaten = 0;
  for (const t of tage) {
    const roh = (await c.store.getMeta("messung:" + t, c.now)) || null;
    const m = (roh && roh.v) || null;
    if (!m) {
      ohneDaten++;
      jeTag.push({ tag: t, ohneDaten: true });
      continue;
    }
    jeTag.push({ tag: t, echt: m.echt || {} });
    for (const a of ARTEN) for (const [k, v] of Object.entries(m[a] || {})) summe[a][k] = Math.round(((summe[a][k] || 0) + v) * 100) / 100;
  }
  const summeArt = (o) => Math.round(Object.values(o).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0) * 100) / 100;
  return { tageMitDaten: tage.length - ohneDaten, tageOhneDaten: ohneDaten, echt: echtFelder(summe.echt), routineGesamt: summeArt(summe.routine), simuliertGesamt: summeArt(summe.simuliert), jeTag };
}
export async function messungSichten(c, start) {
  if (!start) return null;
  const tagMs = (t) => Date.parse(t + "T00:00:00Z");
  const von = start.tag;
  const kalTage = Array.from({ length: MESSUNG.tage }, (_, i) => tag(tagMs(von) + i * 864e5 + 12 * 36e5));
  const kalEnde = tagMs(kalTage[kalTage.length - 1]) + 864e5;
  const vollEnde = start.at + MESSUNG.tage * 864e5;
  const endTag = tag(vollEnde);
  const vollTage = [];
  for (let t = von; t <= endTag; t = tag(tagMs(t) + 36 * 36e5)) vollTage.push(t);
  const restMin = Math.max(0, Math.round((tagMs(endTag) + 864e5 - vollEnde) / 60e3));
  const kalender = { von, bis: kalTage[kalTage.length - 1], endetAm: new Date(kalEnde).toISOString(), fertig: c.now >= kalEnde, tage: kalTage, text: "7 Kalendertage (UTC) " + von + " bis " + kalTage[kalTage.length - 1] };
  const vollstaendig = { beginnAt: new Date(start.at).toISOString(), endetAm: new Date(vollEnde).toISOString(), fertig: c.now >= vollEnde, tage: vollTage, text: "7 vollständige 24-Stunden-Abschnitte ab dem ersten Lauf", rand: "Tagesgenau gespeichert: der Endtag " + endTag + " zählt ganz; höchstens die letzten " + restMin + " Minuten dieses Tages (nach dem Ende) können enthalten sein." };
  if (kalender.fertig) Object.assign(kalender, await sichtSumme(c, kalTage));
  if (vollstaendig.fertig) Object.assign(vollstaendig, await sichtSumme(c, vollTage));
  return { massgeblich: "vollstaendig", kalender, vollstaendig };
}

/* ab 1.21.0 (2.58): fortlaufende, vergleichbare Auswertung NACH dem festen Messzeitraum. Der feste Zeitraum (Beginn,
   Kalender- und 24-h-Sicht, Bewertung) bleibt unverändert; hier kommen nur weitere Wochen hinzu – mit denselben
   Zählregeln (echtFelder, Routine und Simulation getrennt) und denselben Grenzen (UTC-Kalendertage, 7 Tage je Woche).
   Woche 1 beginnt am Tag nach dem Ende der Kalendersicht. Höchstens die letzten 4 Wochen (Aufbewahrung 60 Tage);
   die laufende Woche heißt „läuft“ und ist kein Endwert. Tage ohne Aufzeichnung sind unbekannt, nicht 0. */
export const FORTLAUFEND = Object.freeze({ wochen: 4 });
export async function messungFortlaufend(c, start) {
  if (!start) return [];
  const tagMs = (t) => Date.parse(t + "T00:00:00Z");
  const ab = tagMs(start.tag) + MESSUNG.tage * 864e5; // erster Tag nach dem festen Kalenderzeitraum
  if (c.now < ab) return [];
  const nWochen = Math.floor((c.now - ab) / (7 * 864e5)) + 1;
  const W = [];
  for (let w = Math.max(1, nWochen - FORTLAUFEND.wochen + 1); w <= nWochen; w++) {
    const von = ab + (w - 1) * 7 * 864e5;
    const tage = [];
    for (let i = 0; i < 7; i++) {
      const t = von + i * 864e5;
      if (t > c.now) break;
      tage.push(tag(t + 12 * 36e5));
    }
    const fertig = c.now >= von + 7 * 864e5;
    W.push({ woche: w, von: tage[0], bis: tag(von + 6 * 864e5 + 12 * 36e5), fertig, ...(await sichtSumme(c, tage)) });
  }
  return W;
}

export async function messungAuswertung(c) {
  const start = ((await c.store.getMeta("messung:start", c.now)) || {}).v || null;
  if (!start) return { fertig: false, grund: "Messung nicht gestartet" };
  const endeMs = start.at + MESSUNG.tage * 864e5;
  const von = start.tag,
    bis = tag(Date.parse(start.tag + "T12:00:00Z") + (MESSUNG.tage - 1) * 864e5);
  const sichten = await messungSichten(c, start);
  if (c.now < endeMs) return { fertig: false, von, bis, endetAm: new Date(endeMs).toISOString(), beginnAt: new Date(start.at).toISOString(), sichten, grund: "Messzeitraum läuft noch" };
  const summe = { echt: {}, routine: {}, simuliert: {} };
  const jeTag = [];
  let ohneDaten = 0;
  for (let i = 0; i < MESSUNG.tage; i++) {
    const t = tag(Date.parse(von + "T12:00:00Z") + i * 864e5);
    const roh = (await c.store.getMeta("messung:" + t, c.now)) || null;
    const m = (roh && roh.v) || null;
    if (!m) {
      ohneDaten++;
      jeTag.push({ tag: t, ohneDaten: true });
      continue;
    }
    jeTag.push({ tag: t, echt: m.echt || {} });
    for (const a of ARTEN) for (const [k, v] of Object.entries(m[a] || {})) summe[a][k] = Math.round(((summe[a][k] || 0) + v) * 100) / 100;
  }
  const e = echtFelder(summe.echt);
  const tageMitDaten = MESSUNG.tage - ohneDaten;
  const B = [];
  const sag = (art, t, grundlage) => B.push({ art, t, grundlage });
  if (!tageMitDaten) sag("keine_aussage", "Für den gesamten Messzeitraum liegen keine Aufzeichnungen vor (Aufbewahrung 60 Tage oder Agent lief nicht).", "0 von 7 Tagen mit Daten");
  else {
    if (ohneDaten) sag("hinweis", ohneDaten + " von " + MESSUNG.tage + " Tagen ohne Aufzeichnung – dort ist die Leistung unbekannt, nicht 0.", "Tage ohne Eintrag messung:<Tag>");
    sag("fakt", e.selbstErledigt + " selbstständig erledigte Vorgänge (ohne Routine) an " + tageMitDaten + " Tagen mit Daten.", "Zähler selbstErledigt");
    const ki = e.kiAnalysenOk + e.kiAnalysenFehl;
    if (ki >= 3) sag("schluss", "KI-Analysen: " + e.kiAnalysenOk + " von " + ki + " erfolgreich (" + Math.round((e.kiAnalysenOk / ki) * 100) + " %).", "Zähler kiOk/kiFehl");
    else sag("keine_aussage", "Zu wenige KI-Analysen (" + ki + ") für eine Erfolgsquote – mindestens 3 nötig.", "Zähler kiOk/kiFehl");
    if (e.claudeRueckgriffe) sag("schluss", e.claudeRueckgriffe + " Rückgriff(e) auf Claude – Gründe: " + (Object.entries(e.claudeGruende).map(([k, v]) => k.replace(/_/g, " ") + " " + v).join(", ") || "nicht erfasst") + ".", "Zähler claudeRueckgriff");
    else sag("fakt", "Kein Rückgriff auf Claude im Messzeitraum.", "Zähler claudeRueckgriff");
    if (e.korrekturenVorbereitet || e.korrekturenFehlgeschlagen) sag("fakt", "Codekorrekturen: " + e.korrekturenVorbereitet + " vorbereitet, " + e.korrekturenFehlgeschlagen + " gescheitert (vorbereitet heißt nicht übernommen).", "Zähler korrekturBereit/korrekturFehl");
    if (e.serverReparaturen) sag("fakt", "Serverseitige Reparaturen: " + e.serverReparaturen + ", davon mit belegter Wirkung " + e.stoerungenSelbstBehoben + ".", "Zähler serverReparatur/serverReparaturWirksam");
    sag("fakt", "Deine Eingriffe: " + e.eingriffe + "; Maßnahmen mit belegter Wirkung: " + e.wirkungBelegt + ".", "Zähler eingriff/wirkungBelegt");
    sag("fakt", "Verbrauch: " + e.kiNeurons + " Neuronen (kostenloses Kontingent), " + e.actionsMinuten + " GitHub-Actions-Minuten.", "Zähler kiNeurons/actionsSek");
  }
  const summeArt = (o) => Object.values(o).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0);
  return {
    fertig: true,
    von,
    bis,
    tageMitDaten,
    tageOhneDaten: ohneDaten,
    echt: e,
    routineGesamt: Math.round(summeArt(summe.routine) * 100) / 100,
    simuliertGesamt: Math.round(summeArt(summe.simuliert) * 100) / 100,
    jeTag,
    bewertung: B,
    beginnAt: new Date(start.at).toISOString(),
    endetAm: new Date(endeMs).toISOString(),
    sichten,
    hinweis: "Fester Zeitraum ab Messbeginn; nur echte Arbeit bewertet; Routine und Simulation getrennt; keine Hochrechnung, geschätzte Zeiten sind keine Messung. Die Bewertung oben fasst die 7 Kalendertage zusammen; maßgeblich sind die 7 vollständigen 24-Stunden-Abschnitte (sichten.vollstaendig).",
  };
}
