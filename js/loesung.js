/* ab 2.37: Problemlösung je Hinweis (feste Regeln, keine zusätzliche KI-Anfrage, nichts verlässt das Gerät).
   Ablauf: erkennen (Regelmotor) → Ursache → Wissen aus dem Gedächtnis → vorhandene Aufgaben und Entscheidungen →
   Voraussetzungen → Lösungswege vergleichen → konkrete Lösung vorbereiten → übernehmen → Ergebnis festhalten.
   Autonomie unverändert: Die App ändert Daten nur in den bestehenden automatischen Stufen (Sicherungspunkt, eindeutige
   Datenfehler). Vorbereitete Lösungen übernimmt nur der Gründer mit einem Tipp (Stufe 2, mit Rückgängig-Punkt und
   Aktionsprotokoll). Außenwirkung (E-Mail, Instagram, Zahlungen, Verträge, externe Konten) bleibt ausgeschlossen. */

/* ---------- Dringlichkeitsklassen ---------- */
const LSG_KLASSE = { dringend: "Dringend", normal: "Offen", langfristig: "Langfristig" };
/* Langfristig: Verbesserungen ohne Termin; dringend: hohe Schwere oder Termin in ≤ 2 Tagen */
const LSG_LANG = /^(m-nv|g-gap|g-un|g-eo|ig-rate|ig-brand|t-st|lt-|m-st-|sys-err)/;
function lsgKlasse(f) {
  if (f.wait) return "langfristig";
  // ab 2.38: mehrfach zurückgestellt → nicht mehr „dringend“, solange keine nahe Frist besteht (bleibt sichtbar)
  if (f.zurueck && f.sev < 3 && !(f.frist != null && f.frist <= 2)) return f.sev <= 1 ? "langfristig" : "normal";
  if (f.sev >= 3 || (f.frist != null && f.frist <= 2) || f.unlocks) return "dringend";
  if (f.sev <= 0 || (f.stale && f.sev < 3) || (f.sev <= 1 && LSG_LANG.test(f.id))) return "langfristig";
  return "normal";
}

/* ---------- Datenlage einer Kennzahl: fehlend, bestätigt 0, Wert ---------- */
function datenlage(m) {
  const c = m && cur(m);
  if (!c) return { art: "fehlt", text: "Kein aktueller Wert – fehlende Daten sind kein Rückgang." };
  if (Number(c.value) === 0)
    return c.status === "confirmed" || isVw(c)
      ? { art: "null", text: "Bestätigter Wert 0 (" + fmt(c.date) + ") – kein Datenfehler." }
      : { art: "null?", text: "Wert 0 ist nicht bestätigt – prüfen, ob die Erfassung fehlt oder es wirklich 0 war." };
  return { art: "wert", text: "" };
}

/* ---------- Ursachen (Annahmen) je Hinweis ohne erklärten Hintergrund ---------- */
const LSG_URSACHE = {
  "t-od": "Fristen waren zu knapp geplant oder andere Arbeit hatte Vorrang.",
  "t-focus": "Neue Aufgaben werden standardmäßig hoch eingestuft, ältere nicht herabgestuft.",
  "t-hn": "Beim Anlegen wurde keine Frist vergeben.",
  "t-wk": "Die Wochenplanung fehlt – Aufgaben ohne nahe Frist geraten aus dem Blick.",
  "t-st": "Die Aufgabe ist zu groß, unklar oder nicht mehr wichtig.",
  "g-leer": "Beim Speichern wurde nur die Überschrift übernommen.",
  "g-wid": "Eine Angabe hat sich geändert, der ältere Eintrag wurde nicht ersetzt.",
  "ig-wait": "Entwürfe werden vorbereitet, die Freigabe steht noch aus.",
  "sys-cf": "Derselbe Eintrag wurde auf zwei Geräten unterschiedlich geändert.",
};

/* ---------- Vorbereitete Lösungen (nur Vorschlag; übernommen wird nur durch Tippen) ---------- */
const LSG_PRIO = { hoch: 0, mittel: 1, niedrig: 2 };
const lsgOpen = (T = S) => (T.tasks || []).filter((x) => !x.done && !x.deleted);
/* Neue Fristen verteilen: höchstens 2 Aufgaben je Werktag, wichtige zuerst, ab morgen; Wochenenden ausgelassen.
   Abhängigkeiten („erst nach“) bleiben gewahrt: eine Aufgabe liegt immer mindestens einen Werktag nach ihrer Vorgängerin. */
function lsgFristen(L, start = 1) {
  const out = [],
    perDay = {},
    at = new Map(),
    ids = new Set(L.map((x) => x.id)),
    t0 = today(),
    tage = [],
    tag = (d) => {
      if (!tage[d]) {
        const due = addDays(t0, d),
          wd = new Date(due + "T12:00").getDay();
        tage[d] = [due, wd !== 0 && wd !== 6];
      }
      return tage[d];
    },
    rest = [...L].sort((a, b) => (LSG_PRIO[a.prio] ?? 1) - (LSG_PRIO[b.prio] ?? 1) || String(a.due || "").localeCompare(String(b.due || "")));
  while (rest.length) {
    let i = rest.findIndex((x) => !x.after || !ids.has(x.after) || at.has(x.after));
    if (i < 0) i = 0; // Kreis (sollte es nicht geben): nicht hängen bleiben
    const x = rest.splice(i, 1)[0];
    let d = Math.max(start, at.has(x.after) ? at.get(x.after) + 1 : start),
      due;
    // ab 2.37.0: Datum und Wochentag je Tag nur einmal berechnen (vorher je Versuch – spürbar bei vielen Aufgaben)
    for (;;) {
      const t = tag(d);
      due = t[0];
      if (t[1] && (perDay[due] || 0) < 2) break;
      d++;
    }
    perDay[due] = (perDay[due] || 0) + 1;
    at.set(x.id, d);
    out.push({ id: x.id, title: x.title, alt: x.due || "", neu: due });
  }
  return out;
}
const lsgListe = (P) => P.slice(0, 3).map((p) => `„${p.title.slice(0, 40)}“ → ${fmt(p.neu)}`).join(", ") + (P.length > 3 ? ` und ${P.length - 3} weitere` : "");

/* Ergänzung für einen Gedächtniseintrag ohne Inhalt: nur aus bestätigtem, nicht vertraulichem Wissen;
   sonst wird genau benannt, was fehlt. Nichts wird erfunden. */
const LSG_MEM_FEHLT = {
  ziel: "Zielwert, Frist und woran du den Erfolg misst",
  entscheidung: "Was entschieden wurde, wann und warum",
  praeferenz: "Was du bevorzugst und in welchen Fällen",
  erfahrung: "Was passiert ist und was du daraus gelernt hast",
  fakt: "Die Aussage selbst (z. B. Wert, Ort, Zeitpunkt) und woher sie stammt",
};
/* ab 2.39: begründeter Zielvorschlag aus Phase und bestätigter Region – ohne erfundene Zahlen oder Termine.
   Er wird nur als Einschätzung (nicht „bestätigt“) übernommen; Zielwert und Frist legt der Gründer fest. */
const LSG_ZIEL = {
  unbekannt: (o) => "Stand der Kunden-App klären und die Markteinführung " + o + " vorbereiten",
  store: (o) => "Öffentliche Markteinführung " + o + " vorbereiten und durchführen; danach die ersten echten Registrierungen gewinnen",
  wachstum: (o) => "Erfolg " + o + " absichern, bevor weitere Städte folgen",
  vor_start: (o) => "Kunden-App veröffentlichen und " + o + " das erste Meetup mit Nutzern der neuen App durchführen",
  start: (o) => o + " die ersten Registrierungen der neuen App gewinnen und das erste Meetup mit App-Nutzern durchführen",
  kunden: (o) => "Neue Nutzer " + o + " zur ersten Meetup-Teilnahme führen",
  meetups: (o) => "Regelmäßige Meetups " + o + " mit wiederkehrenden Teilnehmenden",
  umsatz: () => "Erste regelmäßige Einnahmen aus bestätigten Zahlungen",
};
function lsgZielVorschlag(T = S) {
  const ph = typeof kxPhase === "function" ? kxPhase(T) : null;
  if (!ph || !LSG_ZIEL[ph.id]) return null;
  // Phase unbekannt und keine bestätigte Startregion: zu wenig bestätigtes Wissen für einen begründeten Vorschlag
  if (ph.id === "unbekannt" && !ph.region) return null;
  const o = ph.region ? "in " + ph.region.ort : "in der Startregion";
  return {
    text: "Vorschlag: " + LSG_ZIEL[ph.id](o) + ". Zielwert und Frist legst du fest. Begründung: Phase „" + ph.name + "“" + (ph.region ? ", Startregion " + ph.region.ort + " (" + ph.region.quellen[0] + ")" : "") + ".",
    quelle: "Phase" + (ph.region ? " und Startregion" : ""),
  };
}
function memErgaenzung(m, T = S) {
  const w = memWords(m.title);
  let best = null,
    bs = 0;
  if (w.length)
    for (const x of memLive(T)) {
      if (x === m || x.private || x.status !== "confirmed" || !String(x.text || "").trim()) continue;
      const hay = memWords(x.title + " " + x.text);
      const hit = w.filter((y) => hay.includes(y)).length;
      // mindestens die Hälfte der Wörter der Überschrift muss im bestätigten Eintrag vorkommen
      if (hit / w.length >= 0.5 && hit > bs) (best = x), (bs = hit);
    }
  if (best) return { text: String(best.text).trim().slice(0, 600), quelle: best.title, id: best.id };
  if (memArt(m) === "ziel" || (typeof MEM_ZIEL_RE !== "undefined" && MEM_ZIEL_RE.test(m.title || ""))) {
    const z = lsgZielVorschlag(T);
    if (z) return { text: z.text, quelle: z.quelle, vorschlag: true };
  }
  return { fehlt: LSG_MEM_FEHLT[memArt(m)] || LSG_MEM_FEHLT.fakt };
}

/* Je Hinweis: vorbereitete Lösung { t, label, apply(T) → Zahl der Änderungen } oder fehlende Angabe { fehlt } */
function lsgVorbereitet(f, T = S) {
  const t = today(),
    open = lsgOpen(T);
  if (f.id === "t-od") {
    // ab 2.38: erst prüfen, dann verschieben – möglicherweise erledigt, nicht mehr relevant, doppelt oder blockiert
    const Tr = lsgTriage(open.filter((x) => x.due && x.due < t), T);
    const P = lsgFristen(Tr.neu);
    if (!P.length) return Tr.pruefen.length ? { fehlt: lsgTriageText(Tr) } : null;
    const von = P.reduce((a, p) => (p.neu < a ? p.neu : a), P[0].neu),
      bis = P.reduce((a, p) => (p.neu > a ? p.neu : a), P[0].neu);
    const zusatz = Tr.pruefen.length ? " · Nicht verschoben, bitte prüfen: " + lsgTriageText(Tr) : "";
    return {
      kurz: "Neue Fristen für " + pl(P.length, "überfällige Aufgabe", "überfällige Aufgaben") + " zwischen " + fmt(von) + " und " + fmt(bis) + " (höchstens 2 je Werktag, Abhängigkeiten beachtet)" + (Tr.pruefen.length ? "; " + Tr.pruefen.length + " zuerst prüfen" : ""),
      t: "Neue Fristen für " + pl(P.length, "überfällige Aufgabe", "überfällige Aufgaben") + ", höchstens 2 je Werktag: " + lsgListe(P) + zusatz,
      label: "Neue Fristen übernehmen",
      // ab 2.45: Zähler „verschoben“ – beim dritten Mal wird nicht mehr verschoben, sondern die Ursache untersucht
      apply: (T2) => P.reduce((n, p) => n + lsgSet(T2, p.id, { due: p.neu, verschoben: lsgVerschoben((T2.tasks || []).find((y) => y.id === p.id) || {}) + 1 }), 0),
    };
  }
  if (f.id === "t-hn") {
    const P = lsgFristen(open.filter((x) => x.prio === "hoch" && !x.due), 2);
    if (!P.length) return null;
    return { t: "Fristen für " + pl(P.length, "wichtige Aufgabe", "wichtige Aufgaben") + ": " + lsgListe(P), label: "Fristen übernehmen", apply: (T2) => P.reduce((n, p) => n + lsgSet(T2, p.id, { due: p.neu }), 0) };
  }
  if (f.id === "t-focus") {
    const hi = open.filter((x) => x.prio === "hoch").sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
    const keep = hi.slice(0, 3),
      down = hi.slice(3);
    if (!down.length) return null;
    return {
      t: "Hoch bleiben die 3 mit der nächsten Frist (" + keep.map((x) => "„" + x.title.slice(0, 30) + "“").join(", ") + "); " + pl(down.length, "Aufgabe wird", "Aufgaben werden") + " auf „mittel“ gesetzt.",
      label: "Prioritäten übernehmen",
      apply: (T2) => down.reduce((n, x) => n + lsgSet(T2, x.id, { prio: "mittel" }), 0),
    };
  }
  if (f.id === "t-wk") {
    const x = [...open].sort((a, b) => (LSG_PRIO[a.prio] ?? 1) - (LSG_PRIO[b.prio] ?? 1) || String(a.due || "9999").localeCompare(String(b.due || "9999")))[0];
    if (!x) return null;
    const P = lsgFristen([x], 2);
    return { t: "Die wichtigste offene Aufgabe „" + x.title.slice(0, 50) + "“ bekommt die Frist " + fmt(P[0].neu) + ".", label: "Frist übernehmen", apply: (T2) => lsgSet(T2, x.id, { due: P[0].neu }) };
  }
  if (f.id === "g-leer") {
    const L = memLive(T).filter(memIncomplete);
    const E = L.map((m) => ({ m, e: memErgaenzung(m, T) }));
    const ok = E.filter((x) => x.e.text);
    const teile = E.slice(0, 3).map((x) => (x.e.vorschlag ? `„${x.m.title}“: ${x.e.text}` : x.e.text ? `„${x.m.title}“: Inhalt aus dem bestätigten Eintrag „${x.e.quelle}“` : `„${x.m.title}“ – es fehlt: ${x.e.fehlt}`));
    if (!ok.length) return { fehlt: teile.join(" · ") };
    const fuelle = (L2) => (T2) =>
        L2.reduce((n, x) => {
          const m = (T2.memory || []).find((y) => y.id === x.m.id);
          if (!m || !memIncomplete(m)) return n;
          m.text = x.e.text;
          m.status = "estimate";
          m.changeReason = x.e.vorschlag ? "Zielvorschlag der App aus " + x.e.quelle + " (übernommen durch dich, noch nicht bestätigt)" : "Ergänzt aus dem bestätigten Eintrag „" + x.e.quelle + "“ (vorbereitet von der App, übernommen " + (x.kat ? "mit deiner Kategorie-Freigabe" : "durch dich") + ")";
          touch(m);
          return n + 1;
        }, 0);
    const best = ok.filter((x) => !x.e.vorschlag).map((x) => ({ ...x, kat: true }));
    return {
      t: teile.join(" · ").replace(/\.$/, "") + ". Übernommene Texte gelten als Einschätzung, bis du sie bestätigst.",
      label: "Ergänzungen übernehmen",
      apply: fuelle(ok),
      // ab 2.44: unter einer Kategorie-Freigabe nur Inhalte aus bestätigten Einträgen – nie Zielvorschläge der App
      applyKat: best.length ? fuelle(best) : null,
    };
  }
  if (f.id === "g-wid") {
    const A = memWidersprueche(T);
    // ab 2.38: Widersprüche bei unterschiedlichen Überschriften löst nur der Gründer (welche Angabe gilt, ist nicht eindeutig)
    const W = A.filter((p) => !p.quer).map(([a, b]) => memNeuer(a, b));
    if (!W.length) return A.length ? { fehlt: "Welche Angabe gilt: " + A.slice(0, 2).map((p) => "„" + p[0].title + "“ oder „" + p[1].title + "“ (" + p.quer + ")").join(" · ") + " – ändere den nicht mehr gültigen Eintrag." } : null;
    return {
      t: W.slice(0, 3).map(([n, o]) => `„${n.title}“ (${fmt(n.date)}) gilt, „${o.title}“ (${fmt(o.date)}) wird als ersetzt markiert`).join(" · ") + ". Der ältere Eintrag bleibt im Verlauf erhalten.",
      label: "Neuere Angabe übernehmen",
      apply: (T2) =>
        W.reduce((k, [n, o]) => {
          const N = (T2.memory || []).find((y) => y.id === n.id),
            O = (T2.memory || []).find((y) => y.id === o.id);
          if (!N || !O || O.active === false || N.active === false) return k;
          O.active = false;
          O.supersededBy = N.id;
          N.supersedes = N.supersedes || O.id;
          N.changeReason = N.changeReason || "Ersetzt „" + O.title + "“ (Widerspruch, von dir bestätigt)";
          touch(O);
          touch(N);
          return k + 1;
        }, 0),
    };
  }
  if (f.id === "g-dup" && typeof memZusammenfuehren === "function") {
    // ab 2.54: Dubletten zusammenführen – vollständig vorbereitet, keine Kategorie-Freigabe (immer ein Tipp des Gründers)
    const D = memZusammenfuehren(T);
    const B = D.filter((d) => d.bereit);
    if (!B.length) return D.length ? { fehlt: D.slice(0, 2).map((d) => d.grund).join(" · ") } : null;
    return {
      t: B.slice(0, 3).map((d) => `„${d.bleibt.title}“ bleibt${d.neu.length ? " und übernimmt " + pl(d.neu.length, "Satz", "Sätze") : ""}, „${d.weg.title}“ wird als ersetzt markiert`).join(" · ") + ". Nichts wird gelöscht; der ersetzte Eintrag bleibt im Verlauf.",
      label: "Dubletten zusammenführen",
      apply: (T2) =>
        B.reduce((k, d) => {
          const N = (T2.memory || []).find((y) => y.id === d.bleibt.id),
            O = (T2.memory || []).find((y) => y.id === d.weg.id);
          if (!N || !O || O.active === false || N.active === false || O.deleted || N.deleted) return k;
          if (d.neu.length) N.text = d.text;
          O.active = false;
          O.supersededBy = N.id;
          N.supersedes = N.supersedes || O.id;
          N.changeReason = "Zusammengeführt mit „" + O.title + "“ (Dublette, von dir übernommen)";
          touch(O);
          touch(N);
          return k + 1;
        }, 0),
    };
  }
  if (/^kx-/.test(f.id) && typeof kxVorbereitet === "function") return kxVorbereitet(f, T);
  if (f.id === "ig-alt" && T.studio) {
    const A = T.studio.posts.filter((p) => !p.deleted && !p.demo && p.status === "entwurf" && p.date && p.date < t);
    const zeit = (p) => p.pillar === "meetup" || p.pillar === "rueckblick" || !!p.meetupDate || /ankuendigung|erinnerung|rueckblick/.test(String(p.kind || "") + String(p.auto || ""));
    // ab 2.45: die automatische Markierung „Termin … ist vorbei“ (Lauf, Stufe 1) ist kein inhaltlicher Prüfgrund – vorher
    // blockierte sie das Neu-Einplanen zeitloser Entwürfe dauerhaft (8 Entwürfe mit vergangenem Datum blieben liegen)
    // auch die bis 2.44 daraus verschachtelte Markierung („Vor neuem Termin überarbeiten: unbestätigt: Termin … ist vorbei …“)
    const nurTermin = (p) => /^(Vor neuem Termin überarbeiten: (unbestätigt: )?)?Termin [^:]* ist vorbei, der Entwurf wurde nie freigegeben\.+$/.test(String(p.pruefen || ""));
    const arch = A.filter(zeit),
      alle = A.filter((p) => !zeit(p) && (!p.pruefen || nurTermin(p)));
    // ab 2.40: vor dem Neu-Einplanen den Inhalt prüfen (Relevanz, Phase, Belege, Individualität, Wiederholung, Ziel)
    const PR = alle.map((p) => ({ p, g: lsgPostPruefung(p, T) }));
    const dop = PR.filter((x) => x.g.dop),
      pruef = PR.filter((x) => !x.g.dop && x.g.L.length),
      neu = PR.filter((x) => !x.g.L.length).map((x) => x.p);
    const frei = lsgPostTage(T, neu.length);
    const plan = neu.slice(0, frei.length).map((p, i) => ({ p, d: frei[i] }));
    if (!arch.length && !plan.length && !dop.length && !pruef.length) return null;
    return {
      t: [arch.length ? pl(arch.length, "zeitgebundener Entwurf wird", "zeitgebundene Entwürfe werden") + " archiviert (Status „abgelehnt“, Inhalt bleibt erhalten)" : "",
        dop.length ? pl(dop.length, "Entwurf wiederholt", "Entwürfe wiederholen") + " einen vorhandenen Beitrag und wird archiviert: " + dop.slice(0, 2).map((x) => "„" + str(x.p.title, 30) + "“ (" + x.g.dop + ")").join(", ") : "",
        pruef.length ? pl(pruef.length, "Entwurf wird", "Entwürfe werden") + " nicht verschoben, sondern zur Überarbeitung markiert: " + pruef.slice(0, 2).map((x) => "„" + str(x.p.title, 30) + "“ – " + x.g.L.slice(0, 2).join("; ") + (x.g.alt ? " → Vorschlag: " + x.g.alt : "")).join(" · ") : "", plan.length ? pl(plan.length, "zeitloser Entwurf kommt", "zeitlose Entwürfe kommen") + " auf freie Termine: " + plan.slice(0, 3).map((x) => "„" + str(x.p.title, 30) + "“ → " + fmt(x.d)).join(", ") + " (weiterhin nur Entwurf, Freigabe durch dich)" : "", neu.length > plan.length ? neu.length - plan.length + " ohne freien Termin in 60 Tagen – bleiben unverändert" : ""].filter(Boolean).join(" · "),
      label: "Entwürfe aufräumen",
      apply: (T2) => {
        let n = 0;
        for (const p of arch) {
          const q = T2.studio.posts.find((y) => y.id === p.id);
          if (q && q.status === "entwurf") (q.status = "abgelehnt"), (q.archiv = "Termin " + fmt(p.date) + " vorbei – archiviert"), touch(q), n++;
        }
        for (const x of dop) {
          const q = T2.studio.posts.find((y) => y.id === x.p.id);
          if (q && q.status === "entwurf") (q.status = "abgelehnt"), (q.archiv = "Wiederholt „" + str(x.g.dop, 60) + "“ – archiviert"), touch(q), n++;
        }
        for (const x of pruef) {
          const q = T2.studio.posts.find((y) => y.id === x.p.id);
          if (q && q.status === "entwurf") (q.pruefen = str("Vor neuem Termin überarbeiten: " + x.g.L.join("; ") + (x.g.alt ? ". Vorschlag: " + x.g.alt : "") + ".", 400)), touch(q), n++;
        }
        for (const x of plan) {
          const q = T2.studio.posts.find((y) => y.id === x.p.id);
          if (q && q.status === "entwurf") (q.date = x.d), nurTermin(q) && (q.pruefen = ""), touch(q), n++;
        }
        return n;
      },
    };
  }
  if (f.id === "mt-konflikt" && typeof meetupKonflikt === "function") {
    const mk = meetupKonflikt(T);
    if (mk) return { fehlt: "Welches Meetup-Datum gilt: " + mk.G.map((g) => fmt(g.d)).join(", ") + "? Zuletzt geändert: " + mk.neu.quelle + " (" + fmt(mk.neu.datum) + "). Trage das gültige Datum in der Meetup-Karte ein und ändere die anderen Angaben – ich überschreibe nichts selbst." };
  }
  if (f.id === "mt-past" && T.meetup && T.meetup.date) return { fehlt: "Hat das Meetup am " + fmt(T.meetup.date) + " stattgefunden? Wenn ja: Teilnehmerzahl unter Kennzahlen; wenn nein: kurz im Gedächtnis „abgesagt“ vermerken – danach Datum und Ort des nächsten Meetups." };
  // ab 2.40: fehlender Ort → Entscheidungsvorlage (Kriterien, Optionen, Empfehlung, Rechercheauftrag) statt nur „fehlt“
  if (f.id === "mt-ms" && /Ort/.test(f.title) && typeof spVorlageOrt === "function" && spOrtFehlt(T)) {
    const v = spVorlageOrt(T);
    if (!spDecOffen(v.titel, T))
      return {
        t: "Entscheidungsvorlage „" + v.titel + "“ anlegen: " + v.kriterien.length + " Kriterien, " + v.optionen.length + " Optionen" + (v.bekannt.length ? " (davon " + v.bekannt.length + " aus deinem Gedächtnis)" : "") + ", Risiken und Empfehlung; " + (v.claude ? "Grundlage ist die vorhandene Claude-Recherche vom " + new Date(v.claude.at).toLocaleDateString("de-DE") + " (" + v.claude.quellen + " Quellen, extern, ungeprüft) – keine neue Recherche nötig." : v.laufend ? "Claude recherchiert bereits (Auftrag " + v.laufend.id + ") – kein neuer Auftrag nötig." : "Rechercheauftrag für Claude/ChatGPT liegt bei.") + " Den Ort wählst du.",
        label: "Vorlage anlegen",
        apply: (T2) => {
          if (spDecOffen(v.titel, T2)) return 0;
          (T2.dec = Array.isArray(T2.dec) ? T2.dec : []).push(spDecAusVorlage(v));
          return 1;
        },
      };
    return { fehlt: "Ort des Meetups – die Entscheidungsvorlage „" + v.titel + "“ liegt unter „Mehr › Entscheidungen“ bereit" + (v.claude ? "; die Claude-Recherche vom " + new Date(v.claude.at).toLocaleDateString("de-DE") + " ist dort eingeblendet" : "") };
  }
  if (f.id === "mt-ms") return { fehlt: f.why[0].replace(/^Fehlt: /, "").replace(/\.\s*$/, "") + " des nächsten Meetups – nur du kennst diese Angaben." };
  return null;
}
/* ab 2.38: Überfällige Aufgaben vor dem Verschieben prüfen (nichts wird gelöscht oder abgehakt – das entscheidest du) */
function lsgTriage(L, T = S) {
  const t = today(),
    done = (T.tasks || []).filter((x) => x.done && !x.deleted && (x.doneAt || 0) > Date.now() - 45 * 864e5);
  const pruefen = [],
    neu = [],
    gesehen = [];
  for (const x of L) {
    const tage = Math.round((new Date(t + "T12:00") - new Date(x.due + "T12:00")) / 864e5);
    const erl = typeof similarTitle === "function" ? done.find((d) => similarTitle(d.title, x.title)) : null;
    const dop = typeof similarTitle === "function" ? gesehen.find((g) => similarTitle(g.title, x.title)) : null;
    const vs = lsgVerschoben(x);
    if (LSG_VERBINDLICH.test(x.title + " " + (x.area || "")) || x.fest) pruefen.push({ x, verbindlich: true, grund: "verbindliche oder externe Frist (z. B. Behörde, Vertrag, Zahlung) – wird nie automatisch verschoben" });
    else if (vs >= 2) pruefen.push({ x, wiederholt: vs, grund: "schon " + vs + "× verschoben – Verschieben löst nichts. " + lsgUrsacheVerschoben(x, T) });
    else if (erl) pruefen.push({ x, grund: "möglicherweise schon erledigt (ähnlich: „" + str(erl.title, 40) + "“, abgehakt)" });
    else if (dop) pruefen.push({ x, grund: "doppelt mit „" + str(dop.title, 40) + "“ – zusammenfassen?" });
    else if (tage > 30 && x.prio === "niedrig") pruefen.push({ x, grund: "seit " + tage + " Tagen überfällig bei niedriger Priorität – noch relevant?" });
    else neu.push(x);
    gesehen.push(x);
  }
  return { neu, pruefen };
}
/* ab 2.45: Fristen, die nie automatisch verschoben werden (gesetzlich, vertraglich, extern verbindlich) */
const LSG_VERBINDLICH = /\b(finanzamt|steuer\w*|umsatzsteuer|ust-?voranmeldung|gewerbe\w*|behörde\w*|gericht\w*|gesetzlich\w*|vertrag\w*|kündigung\w*|kündigungsfrist|widerspruchsfrist|zahlungsfrist|mahnung\w*|bußgeld\w*|abgabefrist|einspruch\w*|versicherung\w*|krankenkasse|handelsregister|datenschutzbehörde|frist(ablauf)? (des|der|beim)|deadline)\b/i;
/* Wie oft wurde die Frist von der App schon verschoben? (Zähler ab 2.45; der Änderungsverlauf enthält nur Zeitpunkte) */
const lsgVerschoben = (x) => Math.max(0, Number(x && x.verschoben) || 0);
/* Ursachenvermutung für eine immer wieder verschobene Aufgabe – nur aus vorhandenen Daten, mit konkretem Lösungsansatz */
function lsgUrsacheVerschoben(x, T = S) {
  const vor = x.after ? (T.tasks || []).find((y) => y.id === x.after && !y.deleted) : null;
  if (vor && !vor.done) return "Ursache: wartet auf „" + str(vor.title, 40) + "“ (noch offen) → erst diese Aufgabe lösen; die Frist folgt danach.";
  if (/\b(und|sowie|inkl\.?|komplett|gesamte?n?|alle[sn]?)\b/i.test(x.title) || String(x.title).length > 70) return "Vermutete Ursache: zu groß für einen Schritt → in 2–3 Teilschritte zerlegen, der erste mit Frist in dieser Woche.";
  if (/\b(klären|entscheiden|überlegen|prüfen ob|abstimmen)\b/i.test(x.title)) return "Vermutete Ursache: offene Entscheidung → Entscheidungsvorlage nutzen statt neue Frist.";
  if (x.prio !== "hoch") return "Vermutete Ursache: geringe Priorität → noch relevant? Sonst erledigt markieren oder ohne Frist führen.";
  return "Vermutete Ursache: unklarer nächster Schritt → konkreten ersten Schritt (≤ 30 Min.) als eigene Aufgabe anlegen.";
}
const lsgTriageText = (Tr) => Tr.pruefen.slice(0, 3).map((p) => "„" + str(p.x.title, 40) + "“ " + p.grund).join(" · ") + (Tr.pruefen.length > 3 ? " und " + (Tr.pruefen.length - 3) + " weitere" : "");
/* Nächste freie Veröffentlichungstage laut Studio-Rhythmus (ohne vorhandene Beiträge), höchstens 60 Tage voraus */
/* ab 2.40: Inhaltsprüfung eines zeitlosen Entwurfs vor dem Neu-Einplanen.
   Liefert { L: Gründe gegen ein Verschieben, dop: Titel eines nahezu gleichen Beitrags, alt: begründeter Alternativvorschlag }.
   Nur regelbasiert aus vorhandenen Daten – es wird nichts erfunden und nichts veröffentlicht. */
function lsgPostPruefung(p, T = S) {
  const L = [];
  let alt = "";
  const txt = [p.title, p.hook, p.caption, ...(p.slides || []).flatMap((s) => [s.title, s.text])].filter(Boolean).join(" ");
  const live = T.studio.posts.filter((q) => q.id !== p.id && !q.deleted && q.status !== "abgelehnt");
  const d = live.find((q) => similar(q.hook, p.hook) >= 0.8 || similar(q.title, p.title) >= 0.9 || (txt.length > 80 && similar([q.title, q.hook, q.caption].join(" "), txt) >= 0.75));
  // Belege und Behauptungen: vorhandene Faktenprüfung wiederverwenden (ohne den Dublettenhinweis, der hier eigens geprüft wird)
  // ab 2.45: die gespeicherte Prüfmarkierung (p.pruefen) ist kein Inhaltsbefund – vorher kam die automatische Markierung
  // „Termin … ist vorbei“ als „unbestätigt“ zurück und verschachtelte sich bei jedem Lauf („Vor neuem Termin überarbeiten: unbestätigt: …“)
  const eigen = String(p.pruefen || "").slice(0, 160);
  const fc = typeof factCheck === "function" ? factCheck(p, T).filter((w) => !/^Ähnlich wie/.test(w) && w !== eigen) : [];
  for (const w of fc.slice(0, 2)) L.push("unbestätigt: " + w.replace(/\s*\(.*$/, ""));
  // Phase: vor der bestätigten Markteinführung keine App-Werbung als Hauptbotschaft
  const ph = typeof kxPhase === "function" ? kxPhase(T) : null;
  if (ph && typeof kxVorMarkt === "function" && kxVorMarkt(ph) && /\bapp\b|herunterladen|download|registrier/i.test(txt) && !L.some((x) => /App-Download/.test(x))) {
    L.push("passt nicht zur Phase „" + str(ph.name, 60) + "“ (wirbt für die App, Markteinführung nicht bestätigt)");
    alt = "Botschaft auf lokale Begegnung und das nächste Treffen statt App-Download umstellen";
  }
  // Individualität: zu wenig eigener Inhalt
  const cap = String(p.caption || "").trim();
  if (cap.length < 60 && !(p.slides || []).some((s) => String(s.text || "").length > 40)) {
    L.push("zu wenig eigener Inhalt (Text unter 60 Zeichen)");
    alt = alt || "konkreten lokalen Bezug ergänzen (Ort, Anlass, Frage an die Community)";
  }
  // Relevanz: sehr alter Entwurf
  const alter = p.date ? Math.round((new Date(today() + "T12:00") - new Date(p.date + "T12:00")) / 864e5) : 0;
  if (alter > 90) L.push("seit " + alter + " Tagen liegen geblieben – noch relevant?");
  // Zielbezug und Wiederholung derselben Rubrik in den nächsten 14 Tagen
  const bald = live.filter((q) => q.date && q.date >= today() && q.date <= addDays(today(), 14) && q.pillar === p.pillar).length;
  if (bald >= 2) {
    L.push(bald + " Beiträge derselben Rubrik in den nächsten 14 Tagen – Wiederholung");
    alt = alt || "Rubrik wechseln, z. B. eine Frage an die Community oder ein Ort vor Ort";
  }
  return { L, dop: d ? d.title || "Beitrag" : "", alt };
}
function lsgPostTage(T, n) {
  const st = T.studio,
    days = (st.settings && st.settings.days) || [];
  const taken = new Set(st.posts.filter((p) => !p.deleted && p.status !== "abgelehnt" && p.date).map((p) => p.date));
  const out = [];
  for (let d = 1; d <= 60 && out.length < n; d++) {
    const x = addDays(today(), d);
    if (days.includes(new Date(x + "T12:00").getDay()) && !taken.has(x)) out.push(x);
  }
  return out;
}
function lsgSet(T, id, patch) {
  const x = (T.tasks || []).find((y) => y.id === id && !y.deleted);
  if (!x) return 0;
  Object.assign(x, patch);
  touch(x);
  return 1;
}

/* ---------- Gesamter Lösungsweg eines Hinweises ---------- */
/* ab 2.37.0: Kandidaten für „vorhandenes Wissen“ je Darstellung nur einmal bestimmen (nicht je Karte) */
function lsgWissenBasis(T) {
  const calc = () => memLive(T).filter((m) => !m.private && !memIncomplete(m));
  if (T !== S || !FIND_MEMO) return calc();
  return FIND_MEMO.wb || (FIND_MEMO.wb = calc());
}
function lsgPlan(f0, T = S) {
  const f = f0.measures ? f0 : enrich(f0);
  const ursache = LSG_URSACHE[f.id] || (f.causes && f.causes[0]) || null;
  // Bezug im Gedächtnis: bis zu 2 Einträge (Entscheidungen und Ziele bevorzugt), keine vertraulichen
  const w = memWords(f.title + " " + f.action);
  const wissen = w.length
    ? lsgWissenBasis(T)
        .map((m) => [m, memScore(m, w)])
        .filter(([, s]) => s >= 3)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([m]) => MEM_ART[memArt(m)] + ": " + m.title)
    : [];
  const vorhanden = f.g !== "task" && !/^ms-/.test(f.id) && typeof recTask === "function" ? recTask(f) : null;
  const vb = lsgVorbereitet(f, T);
  const optionen = (f.measures || []).slice(0, 2).map((m) => m.t + " (Aufwand " + LV[m.a] + ")");
  const aussen = f.g === "studio" || /instagram|e-mail|veröffentlich/i.test(f.action);
  const entscheidung = vb && vb.apply ? "Nur deine Bestätigung – interne Änderung, mit Rückgängig-Punkt" : vb && vb.fehlt ? "Nur die fehlende Angabe" : aussen ? "Ja – Außenwirkung, nur durch dich" : f.sev >= 2 ? "Ja – Weg wählen oder als Aufgabe planen" : "Nein – kann warten";
  return { ursache, wissen, vorhanden, voraussetzung: f.wait || null, optionen, vb, entscheidung };
}

/* Darstellung (in fCard): sichtbar nur „Vorbereitet“ bzw. „Es fehlt“, der Rest eingeklappt im Detailbereich */
function lsgKopf(f, P) {
  if (!P.vb) return "";
  if (P.vb.fehlt) return `<div class="lsg lsg-f"><b>Es fehlt:</b> ${esc(P.vb.fehlt)}</div>`;
  return `<div class="lsg"><b>Lösung vorbereitet:</b> ${esc(P.vb.t)}</div>`;
}
function lsgDetail(f, P) {
  const z = (k, v) => (v ? `<div class="mut"><b>${k}:</b> ${esc(v)}</div>` : "");
  return (
    `<div class="mut" style="margin-top:6px"><b>Lösungsweg</b> <span class="chip">${LSG_KLASSE[f.klasse || "normal"]}</span></div>` +
    z("Ursache (Annahme)", P.ursache) +
    z("Bezug im Gedächtnis", P.wissen.join(" · ")) +
    z("Bereits als Aufgabe", P.vorhanden && P.vorhanden.title) +
    z("Voraussetzung", P.voraussetzung) +
    z("Wege", P.optionen.join(" · ")) +
    z("Entscheidung nötig", P.entscheidung)
  );
}

let LSG_LAST = null; // zuletzt übernommene Lösung (nur Arbeitsspeicher) – für „Rückgängig“ direkt auf der Startseite
function lsgUndoHtml(now = Date.now()) {
  if (!LSG_LAST || now - LSG_LAST.at > 10 * 60e3 || typeof PREIMP === "undefined" || !PREIMP || PREIMP.at > LSG_LAST.at + 5e3 || PREIMP.at < LSG_LAST.at - 60e3) return "";
  return `<div class="card rec ok lsgu"><div>✓ ${esc(LSG_LAST.text)}</div><div class="row"><button class="s" data-a="undoImp">Rückgängig machen</button></div></div>`;
}
/* Vorbereitete Lösung übernehmen (nur durch den Gründer; Rückgängig-Punkt, Aktionsprotokoll, Ergebnis wird geprüft) */
async function lsgApply(fid) {
  const f = findings().find((x) => x.id === fid);
  const vb = f && lsgVorbereitet(f);
  if (!vb || !vb.apply) return { ok: false, error: "Nichts mehr zu übernehmen – der Hinweis hat sich erledigt." };
  return act("plan.apply", "gruender", async () => {
    if (!(await makeUndoPoint("Vor vorbereiteter Lösung"))) return { ok: false, error: "Rückgängig-Punkt nicht möglich – nichts verändert" };
    const n = vb.apply(S);
    FIND_MEMO = null;
    const weg = !findingsCalc().some((x) => x.id === fid); // Ergebnis prüfen: Ist der Hinweis verschwunden?
    lernNotiz(fid, weg ? 2 : 1);
    // im Aktionsprotokoll (Gerät) festgehalten – kein neues Datenfeld, das Datenformat bleibt unverändert
    return { ok: true, n, weg, detail: (weg ? "erledigt: " : "teilweise: ") + f.title + " (" + n + " geändert)" };
  });
}

/* ---------- Lernstand: Was ist aus Empfehlungen geworden? (nur belegte Zählungen, keine Ursachenbehauptung) ---------- */
function lernstand(T = S, now = Date.now()) {
  const t = today(),
    sg = T.suggest || {},
    tasks = (T.tasks || []).filter((x) => !x.deleted && (x.fid || x.src === "regelmotor" || x.src === "massnahme")),
    neunzig = now - 90 * 864e5;
  const umgesetzt = tasks.filter((x) => x.done && (x.doneAt || 0) >= neunzig).length;
  const offen = tasks.filter((x) => !x.done).length;
  // ab 2.54: nur Rückmeldungen des Gründers – interne Merker (lrn_ Lernnotiz, pb_ Bearbeitungsstand) sind keine Rückmeldung
  const R0 = Object.entries(sg).filter(([k, s]) => s && !lernInternerMerker(k)).map(([, s]) => s);
  const spaeter = R0.filter((s) => s.mode === "later" && s.until > t).length;
  const nicht = R0.filter((s) => s.mode === "nope").length;
  const ms = (T.tasks || []).filter((x) => !x.deleted && x.measure && x.measure.outcome);
  const mz = (o) => ms.filter((x) => x.measure.outcome === o).length;
  const F = typeof findings === "function" ? findings() : [];
  const bleibt = F.filter((f) => f.stale).length;
  const loesungen = (typeof ACTIONS !== "undefined" ? ACTIONS : []).filter((a) => a.name === "plan.apply" && a.ok && a.at >= neunzig);
  const entsch = memLive(T).filter((m) => memArt(m) === "entscheidung");
  return {
    umgesetzt,
    offen,
    spaeter,
    nicht,
    bleibt,
    wirksam: mz("wirksam"),
    unklar: mz("unklar"),
    unwirksam: mz("nicht-wirksam"),
    massnahmen: ms.length,
    loesungen: loesungen.length,
    geloest: loesungen.filter((a) => /^erledigt: /.test(a.detail || "")).length,
    entscheidungen: entsch.length,
    mitErgebnis: entsch.filter((m) => String(m.result || "").trim()).length,
  };
}
const LERN_MIN = 3; // darunter keine Aussage über Wirksamkeit
function lernstandHtml(T = S) {
  const L = lernstand(T),
    B = lernBilanz(T);
  const z = (n, l) => `<div class="lsz"><span>${l}</span><b>${n}</b></div>`;
  const h = (t) => `<div class="lsh">${t}</div>`;
  const wirk = L.massnahmen < LERN_MIN ? `Zu wenig Daten für eine Aussage zur Wirksamkeit (${pl(L.massnahmen, "ausgewertete Maßnahme", "ausgewertete Maßnahmen")}, nötig sind mindestens ${LERN_MIN}).` : `${L.wirksam} von ${L.massnahmen} ausgewerteten Maßnahmen haben nach deiner Einschätzung gewirkt, ${L.unwirksam} nicht, ${L.unklar} unklar. Zeitlicher Zusammenhang, keine bewiesene Ursache.`;
  return `<div class="card" id="lernstand"><b>Lernstand der Empfehlungen</b><div class="mut">Ausführung, Ergebnis und Wirksamkeit getrennt (letzte 90 Tage; Übernahmen werden zwischen deinen Geräten abgeglichen).</div>
${h("Ausführung")}${z(B.uebernommen, "Vorbereitete Lösungen übernommen")}${z(L.umgesetzt, "Hinweise als Aufgabe erledigt")}
${h("Ergebnis")}${z(B.erledigt, "Hinweis danach verschwunden")}${z(B.teilweise, "Nur teilweise gelöst")}
${h("Wirksamkeit")}${z(B.dauerhaft, "Seit über 7 Tagen nicht wieder aufgetreten")}${z(B.rueckfall, "Nach der Lösung erneut aufgetreten")}${z(L.wirksam + " / " + L.massnahmen, "Maßnahmen mit Wirkung (deine Auswertung)")}
${h("Deine Rückmeldungen")}${z(L.spaeter, "Zurückgestellt („Später“)")}${z(B.wiederholtZurueck, "Mehrfach zurückgestellt")}${z(L.nicht, "Nicht relevant")}${z(L.bleibt, "Bestehen seit über 21 Tagen")}${z(L.mitErgebnis + " / " + L.entscheidungen, "Entscheidungen mit festgehaltenem Ergebnis")}
<div class="mut" style="margin-top:6px">${esc(wirk)}</div>
${(() => {
    const E = lernErkenntnisse(T);
    return h("Erkenntnisse") + (E.length ? `<ul class="austl">${E.map((e) => `<li>${esc(e.t)}</li>`).join("")}</ul>` : '<div class="mut">Noch keine belastbaren Erkenntnisse – sie entstehen aus deinen Rückmeldungen und den Ergebnissen übernommener Lösungen.</div>');
  })()}
${typeof lernBuchHtml === "function" ? lernBuchHtml(T) : ""}
<div class="mut" style="margin-top:6px">Kein Modelltraining: Das kostenlose Sprachmodell bleibt unverändert. Gelernt wird über gespeicherte Rückmeldungen, Ergebnisse und Rangfolge – nachvollziehbar und synchronisiert.</div>
<div class="mut" style="margin-top:6px"><b>So wirkt das Gelernte:</b> Mehrfach Zurückgestelltes rückt nach hinten und gilt nicht mehr als dringend; Abgelehntes kommt nur zurück, wenn es dringender wird; was nach einer Lösung wiederkommt, rückt nach vorn (Ursache tiefer); frühere Wirkung ähnlicher Maßnahmen verschiebt den Rang leicht – bei Einzelfällen nur als Hinweis. Jede Empfehlung zeigt unter „Gelernt“, was davon zutrifft.</div></div>`;
}

/* ---------- ab 2.38: Lernmechanismus (nachvollziehbar, synchronisiert, vorsichtig bei kleinen Zahlen) ----------
   Gespeichert in S.suggest unter „lrn_<Hinweis>“ (bestehendes, Ende-zu-Ende-verschlüsselt synchronisiertes Feld, je Eintrag
   der neuere Stand gewinnt – kein neues Datenformat, ältere Versionen ignorieren diese Schlüssel):
     sev = Ergebnis der Übernahme (1 teilweise, 2 erledigt), n = Zahl der Übernahmen (bis 4), at = Zeitpunkt.
   Unterschieden werden Ausführung (übernommen), Ergebnis (Hinweis verschwunden) und Wirksamkeit (Hinweis bleibt weg;
   tritt er nach über einem Tag erneut auf, gilt die Lösung als nicht dauerhaft wirksam). Abgelehnt heißt nicht „falsch“:
   Ein abgelehnter Hinweis kommt nur zurück, wenn er dringender wird, und wird dann ausdrücklich so gekennzeichnet. */
/* ab 2.54: interne Merker der App in S.suggest (keine Rückmeldung des Gründers): Lernnotiz und Bearbeitungsstand */
const lernInternerMerker = (k) => /^(lrn_|pb_|vp_)/.test(String(k)); // ab 2.55: vp_ = Bearbeitungsstand der Verbesserungspotenziale
const LERN_KEY = (fid) => "lrn_" + String(fid).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 70);
function lernNotiz(fid, sev, T = S) {
  T.suggest = T.suggest || {};
  const k = LERN_KEY(fid),
    prev = T.suggest[k];
  T.suggest[k] = { until: "", mode: "later", at: Date.now(), sev, n: Math.min(4, ((prev && prev.n) || 0) + 1) };
}
function lernAnwenden(F, T = S, now = Date.now()) {
  const sg = T.suggest || {},
    t = today();
  const ms = (T.tasks || []).filter((x) => !x.deleted && x.measure && x.measure.outcome);
  for (const f of F) {
    const L = [];
    let delta = 0;
    const r = sg[LERN_KEY(f.id)];
    if (r && r.sev === 2 && now - (r.at || 0) > 864e5) {
      // nach erfolgreicher Übernahme wieder da: Ausführung ja, dauerhafte Wirkung nein
      (delta += 6), L.push("Trat nach der übernommenen Lösung vom " + fmt(new Date(r.at).toLocaleDateString("sv-SE")) + " erneut auf – die Ursache liegt vermutlich tiefer" + (r.n >= 2 ? " (bereits " + r.n + "× übernommen)" : ""));
      f.rueckfall = true;
    }
    const s = sg[f.id];
    if (s && s.mode === "later" && (s.n || 1) >= 2 && !(s.until > t)) {
      (delta -= 8), L.push("Von dir " + s.n + "× zurückgestellt – Priorität gesenkt, der Hinweis bleibt sichtbar");
      f.zurueck = true;
    } else if (s && s.mode === "nope") {
      (delta -= 4), L.push("Früher als „nicht relevant“ markiert – erscheint wieder, weil es dringender geworden ist");
    }
    // frühere Wirkung ähnlicher Maßnahmen (gleiche Themen); erst ab 2 Fällen als Tendenz, sonst nur Hinweis
    if (f.themen && f.themen.size) {
      const gl = ms.filter((x) => recThemen(x.title).size && [...recThemen(x.title)].some((th) => f.themen.has(th)));
      const gut = gl.filter((x) => x.measure.outcome === "wirksam").length,
        schlecht = gl.filter((x) => x.measure.outcome === "nicht-wirksam").length;
      if (gut + schlecht) {
        const klein = gut + schlecht < 2 ? " (Einzelfall – keine sichere Aussage)" : "";
        if (gut > schlecht) (delta += klein ? 1 : 3), L.push("Ähnliche Maßnahme hat früher nach deiner Einschätzung gewirkt" + klein);
        else if (schlecht > gut) (delta -= klein ? 1 : 3), L.push("Ähnliche Maßnahme hat früher nicht gewirkt – anderen Weg prüfen" + klein);
      }
    }
    if (L.length) {
      f.lern = { delta, text: L.join(" · ") };
      f.score += delta;
    }
  }
}
/* ab 2.39: Erkenntnisse in Worten – nur aus gespeicherten Rückmeldungen und Ergebnissen, nie erfunden. Kein Modelltraining:
   Das kostenlose Sprachmodell ist fest; „gelernt“ heißt hier: Rangfolge und Regeln der App ändern sich nachvollziehbar. */
function lernErkenntnisse(T = S, now = Date.now()) {
  const sg = T.suggest || {},
    F = typeof findings === "function" && T === S ? findings() : [];
  const name = (id) => {
    const f = F.find((x) => x.id === id || LERN_KEY(x.id) === id);
    return f ? "„" + str(f.title, 50) + "“" : null;
  };
  const E = [];
  const R = Object.entries(sg).filter(([k, v]) => /^lrn_/.test(k) && v);
  const dauer = R.filter(([k, v]) => v.sev === 2 && now - (v.at || 0) > 7 * 864e5 && !F.some((f) => LERN_KEY(f.id) === k)).length;
  if (dauer) E.push({ k: "hilfreich", t: pl(dauer, "vorbereitete Lösung hat", "vorbereitete Lösungen haben") + " dauerhaft gewirkt (über 7 Tage nicht wieder aufgetreten) – solche Lösungen bereitet die App weiter vor." });
  const rf = F.filter((f) => f.rueckfall);
  if (rf.length) E.push({ k: "wiederkehrend", t: "Wiederkehrend trotz Lösung: " + rf.slice(0, 3).map((f) => "„" + str(f.title, 50) + "“").join(", ") + " – die Ursache liegt tiefer; diese Hinweise rücken nach vorn." });
  const nope = Object.entries(sg).filter(([k, v]) => !lernInternerMerker(k) && v && v.mode === "nope");
  if (nope.length) E.push({ k: "unnoetig", t: pl(nope.length, "Hinweis hast du", "Hinweise hast du") + " als „nicht relevant“ markiert" + (nope.map(([k]) => name(k)).filter(Boolean).length ? " (z. B. " + nope.map(([k]) => name(k)).filter(Boolean).slice(0, 2).join(", ") + ")" : "") + " – sie erscheinen nur wieder, wenn sie dringender werden." });
  // ab 2.54: „Wochen ohne Fortschritt“ (pb_) ist kein Zurückstellen durch den Gründer – vorher fälschlich mitgezählt
  const zur = Object.entries(sg).filter(([k, v]) => !lernInternerMerker(k) && v && v.mode === "later" && (v.n || 1) >= 2);
  if (zur.length) E.push({ k: "prioritaet", t: pl(zur.length, "Hinweis wurde", "Hinweise wurden") + " mehrfach zurückgestellt – ihre Priorität ist gesenkt (die App hatte sie zu hoch eingeschätzt)." });
  const ms = (T.tasks || []).filter((x) => !x.deleted && x.measure && x.measure.outcome);
  const nw = ms.filter((x) => x.measure.outcome === "nicht-wirksam");
  if (nw.length) E.push({ k: "annahme", t: "Falsche Annahme erkannt: " + nw.slice(0, 2).map((x) => "„" + str(x.title, 50) + "“").join(", ") + " hat nach deiner Auswertung nicht gewirkt – ähnliche Maßnahmen werden nicht erneut als vielversprechend empfohlen." });
  // ab 2.40: bestätigte Annahmen und bewährte Ansätze (nur aus deiner Auswertung „wirksam“)
  const wk = ms.filter((x) => x.measure.outcome === "wirksam");
  if (wk.length) E.push({ k: "bewaehrt", t: "Bewährt (deine Auswertung): " + wk.slice(0, 2).map((x) => "„" + str(x.title, 50) + "“").join(", ") + " – ähnliche Maßnahmen im selben Bereich werden höher eingestuft (gespeicherte Erfahrung, kein Modelltraining)." });
  // ab 2.40: wiederkehrende Probleme nach Bereich bündeln – Ursache statt Einzelhinweis
  if (typeof spThema === "function") {
    const th = {};
    for (const f of F.filter((f) => f.rueckfall || (f.stale && f.sev >= 2))) {
      const g = spThema({ titel: f.title || "", warum: f.text || "" }, f);
      if (g) (th[g] = th[g] || []).push(f);
    }
    const top = Object.entries(th).filter(([, L]) => L.length >= 2).sort((a, b) => b[1].length - a[1].length)[0];
    if (top) E.push({ k: "ursache", t: "Wiederkehrend im Bereich „" + ({ start: "Start und Veröffentlichung", meetup: "Meetups", nutzer: "Nutzergewinnung und Instagram", grundlagen: "Ziele und Grundlagen", technik: "Technik", finanzen: "Finanzen", aufgaben: "Aufgaben" }[top[0]] || top[0]) + "“: " + top[1].slice(0, 3).map((f) => "„" + str(f.title, 40) + "“").join(", ") + " – gemeinsame Ursache vermutet; der Bereich wird als Handlungsschwerpunkt gebündelt." });
  }
  // ab 2.40: lange liegengebliebene Aufgaben (Verschiebungen selbst werden nicht gespeichert – daher nur die Überfälligkeit)
  const lt = addDays(today(), -21);
  const oft = (T.tasks || []).filter((x) => !x.deleted && !x.done && x.due && x.due < lt);
  if (oft.length) E.push({ k: "liegen", t: pl(oft.length, "Aufgabe ist", "Aufgaben sind") + " seit über 21 Tagen überfällig (z. B. „" + str(oft[0].title, 50) + "“) – zu groß, blockiert oder nicht wichtig? Aufteilen oder bewusst streichen." });
  const ersetzt = memLive(T).filter((m) => m.supersedes && /widerspruch|ersetzt/i.test(m.changeReason || "")).length;
  if (ersetzt) E.push({ k: "annahme", t: pl(ersetzt, "Widerspruch im Gedächtnis wurde", "Widersprüche im Gedächtnis wurden") + " geklärt – die neuere Angabe gilt, die ältere bleibt im Verlauf." });
  const spaet = F.filter((f) => f.stale && f.sev >= 2).length;
  if (spaet) E.push({ k: "spaet", t: pl(spaet, "wichtiger Hinweis besteht", "wichtige Hinweise bestehen") + " seit über 21 Tagen – hier kam die Lösung zu spät oder fehlt eine Angabe." });
  return E;
}
/* Rückfälle und Bilanz für den Lernstand */
function lernBilanz(T = S, now = Date.now()) {
  const sg = T.suggest || {};
  const R = Object.entries(sg).filter(([k, v]) => /^lrn_/.test(k) && v);
  const F = typeof findings === "function" && T === S ? findings() : [];
  const rueck = F.filter((f) => f.rueckfall).length;
  return { uebernommen: R.reduce((n, [, v]) => n + (v.n || 1), 0), erledigt: R.filter(([, v]) => v.sev === 2).length, teilweise: R.filter(([, v]) => v.sev === 1).length, rueckfall: rueck, dauerhaft: R.filter(([k, v]) => v.sev === 2 && now - (v.at || 0) > 7 * 864e5 && !F.some((f) => LERN_KEY(f.id) === k)).length, wiederholtZurueck: Object.entries(sg).filter(([k, v]) => !lernInternerMerker(k) && v && v.mode === "later" && (v.n || 1) >= 2).length };
}
