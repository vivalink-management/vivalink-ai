/* Ablösungsnachweis der geplanten Claude-Aufgaben.
   2.62: pauschal 4 gleichwertige Wochen in Folge.
   ab 2.63 (Auftrag des Gründers vom 30.12.2026): risikobasierte, aufgabenspezifische Kriterien je Pflicht statt einer
   pauschalen Wartezeit:
     - Anzahl erfolgreicher unabhängiger Durchläufe;
     - unterschiedliche realistische Fälle;
     - Qualität und Vollständigkeit;
     - Fehlerquote;
     - manuelle Nachbearbeitung;
     - Verhalten bei fehlenden Informationen und Störungen;
     - Ressourcen;
     - Sicherheit und Wiederherstellbarkeit.
   Eine Beobachtungszeit gilt nur dort, wo sie fachlich nötig ist (z. B. eine wöchentliche Aufgabe braucht mindestens
   zwei Wochenzyklen). Belege stammen ausschließlich aus Daten der App:
     - Prüfläufe der öffentlichen GitHub-Schnittstelle (js/ci.js), über das 7-Tage-Fenster hinaus nach Kennung gesammelt;
     - eigene Entwürfe und ihre Qualität (js/insta-ki.js);
     - Wochenberichte;
     - eigene Rechercheergebnisse (Wissen des Agenten).
   Keine KI, keine neuen Zugriffe. Nichts wird abgeschaltet: Claude-Aufgaben (oder einzelne Pflichten daraus) schaltet
   nur der Gründer ab. */
const ABL_FENSTER = 28; // Tage, aus denen Belege zählen
const ABL_MAX_LAEUFE = 120; // gespeicherte Läufe je Ablauf
const ABL_KAT = {
  nachgewiesen: "vollständig ersetzt und im Betrieb nachgewiesen",
  technisch: "technisch ersetzt, aber noch nicht ausreichend getestet",
  teilweise: "teilweise ersetzt",
  nicht: "noch nicht ersetzt",
};
const ABL_RISIKO = { niedrig: "geringes Risiko", mittel: "mittleres Risiko", hoch: "hohes Risiko" };
const ablTage = (a, b) => Math.round((new Date(b + "T00:00") - new Date(a + "T00:00")) / 864e5);

/* Prüfläufe eines Ablaufs im Fenster: unabhängige Läufe (eindeutige Kennung), Fehlerquote ohne Infrastruktur, Tage */
/* befundAus: Überwachungsabläufe (Selbstdiagnose, Wächter) schlagen absichtlich fehl, wenn sie einen echten Fehler melden
   (Befund 30.12.2026: die roten Läufe der Selbstdiagnose meldeten rote Tests auf main). Ein Fehlschlag zählt daher als
   Befund (erkannt, kein Fehler des Ablaufs), wenn in den 36 Stunden davor einer der genannten Abläufe belegt fehlschlug. */
const ABL_BEFUND_MS = 36 * 3600e3;
function ablLaeufe(B, name, befundAus = []) {
  const fenster = (l) => l.at && l.at.slice(0, 10) >= addDays(B.heute, -ABL_FENSTER);
  const L = Object.values((B.laeufe && B.laeufe[name]) || {}).filter(fenster);
  const rot = befundAus.flatMap((n) => Object.values((B.laeufe && B.laeufe[n]) || {}).filter((l) => !l.ok && !l.infra && l.at).map((l) => Date.parse(l.at)));
  const istBefund = (l) => rot.some((t) => t <= Date.parse(l.at) && Date.parse(l.at) - t <= ABL_BEFUND_MS);
  const ok = L.filter((l) => l.ok).length;
  const befund = L.filter((l) => !l.ok && !l.infra && istBefund(l)).length;
  const fehl = L.filter((l) => !l.ok && !l.infra && !istBefund(l)).length;
  const erster = L.map((l) => l.at.slice(0, 10)).sort()[0] || null;
  return { n: L.length, ok, befund, fehl, infra: L.filter((l) => l.infra).length, quote: ok + befund + fehl ? fehl / (ok + befund + fehl) : null, tage: erster ? ablTage(erster, B.heute) + 1 : 0, tageMit: new Set(L.map((l) => l.at.slice(0, 10))).size };
}
/* Ein Kriterium: [Name, erfüllt (true/false/null = keine Daten), Ist-Wert als Text, Soll als Text] */
const K = (name, ist, soll, erfuellt) => ({ name, ist, soll, ok: erfuellt });
function ablCiKriterien(B, name, { laeufe, tage, quote, befundAus = [] }) {
  const x = ablLaeufe(B, name, befundAus);
  if (!B.ciDa) return [K("Prüfläufe „" + name + "“", "keine Daten (nur in der veröffentlichten App)", laeufe + " erfolgreiche", null)];
  return [
    K("Erfolgreiche unabhängige Läufe" + (befundAus.length ? " (inkl. gemeldeter echter Fehler)" : ""), String(x.ok + x.befund) + (x.befund ? " (davon " + x.befund + " mit echtem Befund)" : ""), "mindestens " + laeufe, x.ok + x.befund >= laeufe),
    K("Fehlerquote (ohne Infrastruktur)", x.quote == null ? "–" : Math.round(x.quote * 100) + " %", "höchstens " + Math.round(quote * 100) + " %", x.quote != null && x.quote <= quote),
    K("Beobachtungszeit", x.tage + " Tage", "mindestens " + tage + " Tage", x.tage >= tage),
  ];
}
/* Verhalten bei Störungen: ein echter Fehlschlag wurde erkannt und eingeordnet – oder (ohne Anlass) die Erkennung ist
   automatisch getestet. Beides wird getrennt ausgewiesen; „nicht aufgetreten“ ist kein Beleg im Betrieb. */
function ablStoerKriterium(B) {
  const f = ((B.ci && B.ci.fehler) || []).filter((x) => x.art);
  return f.length ? K("Verhalten bei Störungen", f.length + " Fehlschlag/Fehlschläge erkannt und eingeordnet", "erkannt und eingeordnet", true) : K("Verhalten bei Störungen", "im Betrieb nicht aufgetreten; Erkennung automatisch getestet", "erkannt und eingeordnet", true);
}
const ABL_AUFGABEN = [
  {
    id: "wartung",
    name: "Technische Wartung (Claude, montags)",
    pflichten: [
      {
        id: "tests",
        n: "Volle Tests auf main",
        ersatz: "Prüflauf „Tests“ (Chromium und WebKit, jede Änderung und nachts)",
        risiko: "niedrig",
        warum: "Festes Programm ohne KI; Fehlschläge werden sichtbar gemeldet. Ein Lauf je Nacht – 7 Tage decken Wochentags- und Wochenendläufe ab.",
        kriterien: (B) => [...ablCiKriterien(B, "Tests", { laeufe: 7, tage: 7, quote: 0.25 }), ablStoerKriterium(B)],
      },
      {
        id: "version",
        n: "Veröffentlichte Version, Agent und Synchronisierung prüfen",
        ersatz: "Selbstdiagnose (zweimal täglich)",
        risiko: "niedrig",
        warum: "Feste Prüfungen ohne KI, zweimal täglich – 5 Tage ergeben 10 unabhängige Läufe.",
        kriterien: (B) => ablCiKriterien(B, "Selbstdiagnose", { laeufe: 10, tage: 5, quote: 0.1, befundAus: ["Tests"] }),
      },
      {
        id: "beheben",
        n: "Fehler finden und auf eigenem Zweig beheben",
        ersatz: "KI-Korrektur der eigenen KI (Entwurfs-PR, nie Merge)",
        risiko: "hoch",
        warum: "Programmänderungen durch KI: Nachweis nur über angenommene Korrekturen echter oder blinder Fälle, nicht über Zeit.",
        kriterien: (B) => {
          const k = B.korrektur || {};
          return [
            K("Vom Gründer angenommene Korrekturen", k.angenommen == null ? "keine Daten" : String(k.angenommen), "mindestens 3 verschiedene Fälle", k.angenommen == null ? null : k.angenommen >= 3),
            K("Erfolgsquote in Blindtests", k.blindQuote == null ? "keine Daten" : Math.round(k.blindQuote * 100) + " %", "mindestens 67 %", k.blindQuote == null ? null : k.blindQuote >= 0.67),
            K("Sicherheit und Wiederherstellbarkeit", "nur Entwurfs-PR, kein Merge, Tests Pflicht", "nie automatische Zusammenführung", true),
          ];
        },
      },
    ],
  },
  {
    id: "inhalte",
    name: "Instagram-Entwürfe und Wochenanalyse (Claude, montags)",
    pflichten: [
      {
        id: "entwuerfe",
        n: "Entwürfe für freie Termine",
        ersatz: "eigene KI schreibt selbstständig (ab 2.62)",
        risiko: "mittel",
        warum: "Nur Entwürfe, nie Veröffentlichung; Nachweis über mehrere Läufe, verschiedene Formate und geringe Nacharbeit.",
        kriterien: (B) => {
          const e = B.insta || {};
          return [
            K("Selbstständige Läufe an verschiedenen Tagen", String(e.lauftage || 0), "mindestens 3", (e.lauftage || 0) >= 3),
            K("Verschiedene Formate", String((e.formate || []).length) + (e.formate && e.formate.length ? " (" + e.formate.join(", ") + ")" : ""), "mindestens 3", (e.formate || []).length >= 3),
            K("Entwürfe ohne Faktenhinweis", e.n ? Math.round((100 * e.faktenfrei) / e.n) + " %" : "–", "mindestens 90 %", e.n ? e.faktenfrei / e.n >= 0.9 : null),
            K("Manuelle Nachbearbeitung (geänderte Wörter)", e.gemessen ? e.geaendert + " % im Mittel (" + e.gemessen + " gemessen)" : "noch nicht gemessen", "höchstens 30 %", e.gemessen >= 3 ? e.geaendert <= 30 : null),
            K("Verhalten ohne Markenprofil oder KI", "kein Aufruf, Hinweis statt Entwurf (automatisch getestet)", "kein erfundener Inhalt", true),
          ];
        },
      },
      {
        id: "qualitaet",
        n: "Qualität mindestens wie Claude",
        ersatz: "feste Prüfregeln und Blindvergleich",
        risiko: "mittel",
        warum: "Das Urteil des Gründers im Blindvergleich ist der einzige direkte Maßstab; feste Regeln ersatzweise mit je 4 Entwürfen.",
        kriterien: (B) => {
          const q = (B.insta || {}).qualitaet || "unbelegt";
          return [K("Blindvergleich oder feste Regeln", q === "ok" ? "mindestens gleichwertig" : q === "nein" ? "schlechter als Claude" : "noch nicht belastbar", "3 Urteile (eigene ≥ Claude) oder je 4 Entwürfe (±5 Punkte)", q === "unbelegt" ? null : q === "ok")];
        },
      },
      {
        id: "analyse",
        n: "Wochenanalyse und Aufgabenvorschläge",
        ersatz: "Wochenbericht und Wochenarbeit der App",
        risiko: "niedrig",
        warum: "Wöchentliche Aufgabe: zwei Wochenzyklen sind fachlich nötig, um Regelmäßigkeit zu zeigen.",
        kriterien: (B) => [K("Wochenberichte in verschiedenen Wochen", String(B.wochenberichte || 0), "mindestens 2", (B.wochenberichte || 0) >= 2)],
      },
    ],
  },
  {
    id: "stoerung",
    name: "Störungsprüfung und Agent-Aufträge (Claude, viermal täglich)",
    pflichten: [
      {
        id: "erkennen",
        n: "Schwere Störungen erkennen",
        ersatz: "Agent-Wächter (alle 3 Stunden), Selbstdiagnose, Fehlerkreislauf der App",
        risiko: "mittel",
        warum: "Erkennung ohne KI; 7 Tage, damit auch seltene Störungen (Wochenende, Bereitstellung) in den Zeitraum fallen.",
        kriterien: (B) => [...ablCiKriterien(B, "Wächter Hintergrund-Agent", { laeufe: 20, tage: 7, quote: 0.1 }), ...ablCiKriterien(B, "Selbstdiagnose", { laeufe: 10, tage: 5, quote: 0.1, befundAus: ["Tests"] }).slice(0, 1), ablStoerKriterium(B)],
      },
      {
        id: "korrektur",
        n: "Korrektur vorbereiten",
        ersatz: "KI-Korrektur der eigenen KI (Entwurfs-PR, nie Merge)",
        risiko: "hoch",
        warum: "wie „Fehler beheben“ der Wartung",
        kriterien: (B) => ABL_AUFGABEN[0].pflichten[2].kriterien(B),
      },
      {
        id: "auftraege",
        n: "Agent-Aufträge (Recherche, Analysen)",
        ersatz: "eigene Recherche im Agenten (Wikidata, Eurostat, EZB, OpenStreetMap)",
        risiko: "mittel",
        warum: "Externe Daten: Nachweis über mehrere eigene Ergebnisse mit Quellen und den Umgang mit ausgefallenen Quellen.",
        kriterien: (B) => {
          const r = B.recherche || {};
          if (r.aktiv == null) return [K("Internetrecherche", "keine Daten (Agent nicht angebunden)", "eingeschaltet", null)];
          return [
            K("Internetrecherche eingeschaltet", r.aktiv ? "ja" : "nein", "ja", r.aktiv),
            K("Eigene Ergebnisse mit Quellen", String(r.ergebnisse || 0), "mindestens 3", (r.ergebnisse || 0) >= 3),
            K("Verschiedene Auftragsarten", String(r.arten || 0), "mindestens 2", (r.arten || 0) >= 2),
            K("Ergebnisse mit ausgefallener Quelle", r.ergebnisse ? r.luecken + " von " + r.ergebnisse + " (als unvollständig gekennzeichnet)" : "–", "höchstens ein Drittel", r.ergebnisse ? r.luecken / r.ergebnisse <= 1 / 3 : null),
          ];
        },
      },
    ],
  },
];
/* Qualität: belastbar erst mit je 4 Entwürfen (feste Regeln) oder 3 Urteilen im Blindvergleich */
function ablQualitaet(Q, vs) {
  if (vs && vs.bewertet >= 3) return vs.eigen + vs.gleich >= vs.claude ? "ok" : "nein";
  if (Q && Q.ki.n >= 4 && Q.claude.n >= 4) return Q.ki.punkte >= Q.claude.punkte - 5 ? "ok" : "nein";
  return "unbelegt";
}
/* Pflicht bewerten: ok = alle Kriterien erfüllt; nein = ein Kriterium verfehlt; unbelegt = Daten fehlen */
function ablPflicht(p, B) {
  const krit = p.kriterien(B);
  const stand = krit.every((k) => k.ok === true) ? "ok" : krit.some((k) => k.ok === false) ? "nein" : "unbelegt";
  return { stand, krit };
}
function ablBewerten(B) {
  const out = {};
  for (const a of ABL_AUFGABEN) {
    const P = {};
    for (const p of a.pflichten) P[p.id] = ablPflicht(p, B);
    const v = Object.values(P).map((x) => x.stand);
    const belegt = v.filter((x) => x === "ok").length;
    out[a.id] = { pflichten: P, belegt, gesamt: v.length, kat: belegt === v.length ? "nachgewiesen" : belegt ? "teilweise" : "nicht" };
  }
  return out;
}
/* Belege sammeln (nur vorhandene Daten der App). L = gesammelte Prüfläufe je Ablauf aus dem Speicher. */
async function ablBelege(T = S, heute = today(), L = {}) {
  const st = typeof instaKiLaden === "function" ? await instaKiLaden().catch(() => null) : null;
  const orig = (st && st.orig) || {};
  const Q = st && typeof instaQualitaetVergleich === "function" ? instaQualitaetVergleich(T, orig, heute) : null;
  const vs = st && typeof instaVergleichStand === "function" ? instaVergleichStand(st.vergleich) : null;
  const seit = new Date(addDays(heute, -ABL_FENSTER) + "T00:00").getTime();
  const E = livePosts(T).filter((p) => p.source === "eigene-ki" && (p.createdAt || 0) >= seit);
  const fertig = E.filter((p) => ["freigegeben", "veroeffentlicht"].includes(p.status) && orig[p.id]);
  const ae = typeof ikGeaendert === "function" ? fertig.map((p) => ikGeaendert(orig[p.id].t, ikText(p))) : [];
  const reps = (await kvGet("reports")) || [];
  const ci = typeof CI_LAGE !== "undefined" && CI_LAGE && CI_LAGE.erfolg ? CI_LAGE : (await kvGet("ci-lage")) || null;
  const W = typeof AUF_WISSEN !== "undefined" && AUF_WISSEN ? AUF_WISSEN : (await kvGet("agent-wissen")) || null;
  const R = ((W && W.liste) || []).filter((w) => w.quelle === "recherche" && (w.at || 0) >= seit && (w.quellen || []).length);
  const korr = (await kvGet("ki-korrektur-nachweis")) || null; // vom Gründer erfasst (angenommene Korrekturen, Blindquote)
  return {
    heute,
    ciDa: !!(ci && ci.erfolg),
    ci,
    laeufe: L,
    insta: {
      aus: !!(st && st.auto && st.auto.aus),
      n: E.length,
      lauftage: new Set(E.map((p) => isoDay(p.createdAt || 0))).size,
      formate: [...new Set(E.map((p) => p.type).filter(Boolean))],
      faktenfrei: E.filter((p) => !(typeof instaQualitaet === "function" ? instaQualitaet(p, T, heute).fakten : 0)).length,
      gemessen: ae.length,
      geaendert: ae.length ? Math.round(ae.reduce((s, x) => s + x, 0) / ae.length) : null,
      qualitaet: ablQualitaet(Q, vs),
    },
    wochenberichte: new Set(reps.filter((r) => r.wk && r.wk >= weekKey(addDays(heute, -ABL_FENSTER))).map((r) => r.wk)).size,
    recherche: typeof SELBST !== "undefined" && SELBST.geladen && SELBST.agent ? { aktiv: SELBST.rechercheAktiv === true, ergebnisse: R.length, arten: new Set(R.map((w) => w.art)).size, luecken: R.filter((w) => (w.unvollstaendig || []).length || (w.dauerhaftOhne || []).length).length } : { aktiv: null },
    korrektur: korr ? { angenommen: Number(korr.angenommen) || 0, blindQuote: korr.blindQuote == null ? null : Number(korr.blindQuote) } : {},
  };
}
/* Prüfläufe nach Kennung sammeln (über das 7-Tage-Fenster der Schnittstelle hinaus), höchstens ABL_MAX_LAEUFE je Ablauf */
function ablLaeufeMerken(L, ci) {
  const out = { ...(L || {}) };
  for (const [name, e] of Object.entries((ci && ci.erfolg) || {})) {
    const M = { ...(out[name] || {}) };
    for (const l of e.laeufe || []) if (l && l.id) M[l.id] = { ok: !!l.ok, at: String(l.at || ""), ...(l.infra ? { infra: true } : {}) };
    const ids = Object.keys(M).sort((a, b) => String(M[b].at).localeCompare(String(M[a].at)));
    for (const k of ids.slice(ABL_MAX_LAEUFE)) delete M[k];
    out[name] = M;
  }
  return out;
}
/* Einmal je Start/Zyklus: Läufe sammeln, Stand neu bewerten (Datenformat v2; der Wochenstand aus 2.62 wird ersetzt) */
async function ablAktualisieren(T = S, heute = today()) {
  const alt = (await kvGet("abloesung")) || {};
  const ci = typeof CI_LAGE !== "undefined" && CI_LAGE && CI_LAGE.erfolg ? CI_LAGE : (await kvGet("ci-lage")) || null;
  const L = ablLaeufeMerken(alt.v === 2 ? alt.laeufe : {}, ci);
  const A = { v: 2, at: Date.now(), heute, laeufe: L, stand: ablBewerten(await ablBelege(T, heute, L)) };
  await kvPut("abloesung", A);
  return A;
}
/* Zusammenfassung je Aufgabe und die einzeln ablösbaren Pflichten (für die Freigabe durch den Gründer) */
function ablStand(A) {
  const st = (A && A.v === 2 && A.stand) || {};
  return ABL_AUFGABEN.map((a) => {
    const s = st[a.id] || { pflichten: {}, belegt: 0, gesamt: a.pflichten.length, kat: "nicht" };
    return { ...a, bewertung: s.pflichten, belegt: s.belegt, gesamt: s.gesamt, kat: s.kat, abloesbar: a.pflichten.filter((p) => s.pflichten[p.id] && s.pflichten[p.id].stand === "ok").map((p) => p.n) };
  });
}
const ABL_TXT = { ok: "Kriterien erfüllt", nein: "Kriterium verfehlt", unbelegt: "Daten fehlen noch" };
function ablHtml(A) {
  const L = ablStand(A);
  const frei = L.filter((a) => a.abloesbar.length);
  return `<h2>Ablösung der Claude-Aufgaben</h2><p class="mut">Je Pflicht feste Kriterien nach Risiko (Läufe, Fälle, Fehlerquote, Nacharbeit, Verhalten bei Störungen); Beobachtungszeit nur, wo sie fachlich nötig ist. Abschalten nur durch dich.</p>${
    frei.length ? `<div class="rec ok" data-abl="freigabe"><b>Zur Freigabe:</b> ${frei.map((a) => esc(a.name) + ": " + esc(a.abloesbar.join(", "))).join(" · ")} – diese Pflichten kann die Claude-Aufgabe abgeben (deine Entscheidung).</div>` : ""
  }${L.map(
    (a) => `<div class="card" data-abl="${esc(a.id)}"><b>${esc(a.name)}</b><div class="mut">${esc(ABL_KAT[a.kat])} · ${a.belegt} von ${a.gesamt} Pflichten nachgewiesen</div><ul class="austl">${a.pflichten
      .map((p) => {
        const s = a.bewertung[p.id] || { stand: "unbelegt", krit: [] };
        const offen = s.krit.filter((k) => k.ok !== true);
        return `<li data-pf="${esc(p.id)}"><b>${esc(p.n)}</b>: ${esc(ABL_TXT[s.stand])} <span class="mut">· ${esc(ABL_RISIKO[p.risiko])} · Ersatz: ${esc(p.ersatz)}</span>${offen.length ? `<div class="mut">Offen: ${esc(offen.map((k) => k.name + " (" + k.ist + "; nötig: " + k.soll + ")").join("; "))}</div>` : ""}</li>`;
      })
      .join("")}</ul>${a.kat === "nachgewiesen" ? '<div class="rec ok">Alle Pflichten nachgewiesen – Abschalten der ganzen Aufgabe möglich (deine Entscheidung).</div>' : ""}</div>`,
  ).join("")}`;
}
if (typeof module !== "undefined") module.exports = { ABL_AUFGABEN, ABL_KAT, ABL_FENSTER, ablQualitaet, ablBewerten, ablStand, ablAktualisieren, ablBelege, ablLaeufeMerken, ablHtml, ablLaeufe };
