/* ab 2.52: Kennzahlen-Analyse (docs/PRUEFUNG-2.51.md, Schwächen 1–4)
   - kennzahlBewertung: Ist, Ziel, Abweichung, Entwicklung (Serie ungünstiger Schritte, 7/30 Tage, Steigung),
     Datenqualität und Dringlichkeit. Fehlende Werte oder fehlende Ziele sind NIE 0, sondern „unbekannt“ bzw. „ohne Ziel“.
   - Jede Aussage ist gekennzeichnet: fakt (gemessen), schluss (aus den Daten abgeleitet), annahme (nicht belegt),
     prognose (Fortschreibung, unsicher).
   - zusammenhaenge: Kennzahlen mit plausibler Wirkkette (AN_KETTE) werden wochenweise verglichen – nur als
     statistischer Zusammenhang, ausdrücklich kein Ursachenbeweis.
   - ursachenAnalyse: konkurrierende Erklärungen mit Belegen dafür/dagegen, fehlenden Informationen und Gewicht.
     Maßnahmen folgen der Erklärung (keine pauschale „mehr Instagram“-Empfehlung ohne Beleg).
   Alles lokal, regelbasiert, ohne KI und ohne Netz. */

const AN_TAG = 864e5;
const anTage = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / AN_TAG);
const anArt = { fakt: "Fakt", schluss: "Schlussfolgerung aus den Daten", annahme: "Annahme", prognose: "Prognose" };
const anProz = (x) => (x > 0 ? "+" : "") + x + " %";

/* Wirkketten (Annahmen über die Reihenfolge im Geschäft – geprüft wird nur, ob die Daten dazu passen) */
const AN_KETTE = [
  ["ig_reach", "ig_fol"],
  ["ig_reach", "reg_week"],
  ["ig_fol", "reg_week"],
  ["web", "reg_week"],
  ["reg_week", "signups"],
  ["invites", "signups"],
  ["signups", "attend"],
];

function anGuenstig(m, step) {
  return m.dir === "down" ? step < 0 : step > 0;
}
/* Serie: wie viele Schritte in Folge (vom neuesten Wert rückwärts) ungünstig bzw. günstig waren */
function anSerie(m, v) {
  let schlecht = 0,
    gut = 0;
  for (let i = v.length - 1; i > 0; i--) {
    const s = v[i].value - v[i - 1].value;
    if (s === 0) break;
    const g = anGuenstig(m, s);
    if (g && !schlecht) gut++;
    else if (!g && !gut) schlecht++;
    else break;
  }
  return { schlecht, gut };
}
/* Steigung je Tag (kleinste Quadrate) über die letzten bis zu 8 Werte; null bei < 3 Werten oder einem Tag */
function anSteigung(v) {
  const L = v.slice(-8);
  if (L.length < 3) return null;
  const x0 = L[0].date,
    X = L.map((e) => anTage(x0, e.date)),
    Y = L.map((e) => Number(e.value));
  const n = L.length,
    mx = X.reduce((a, b) => a + b, 0) / n,
    my = Y.reduce((a, b) => a + b, 0) / n;
  let sxx = 0,
    sxy = 0;
  for (let i = 0; i < n; i++) (sxx += (X[i] - mx) ** 2), (sxy += (X[i] - mx) * (Y[i] - my));
  return sxx ? sxy / sxx : null;
}

function kennzahlBewertung(m, T = S, t = today()) {
  const v = m ? valid(m) : [];
  const c = v.length ? v[v.length - 1] : null;
  const zielRoh = m && m.goal !== "" && m.goal != null ? Number(m.goal) : NaN;
  const ziel = isFinite(zielRoh) && zielRoh > 0 ? zielRoh : null;
  const B = { key: m && m.key, name: m ? m.name : "", dir: m ? m.dir : "neutral", ziel, ist: null, stand: null, abweichung: null, serie: { schlecht: 0, gut: 0 }, c7: null, c30: null, steigung: null, prognose: null, datenqualitaet: "keine", dringlichkeit: 0, st: "unbekannt", aussagen: [], n: v.length };
  const A = (art, text) => B.aussagen.push({ art, t: text });
  if (!c) {
    A("fakt", "Kein gültiger Wert vorhanden – fehlende Daten werden nicht als 0 und nicht als Rückgang gewertet.");
    if (!ziel) A("fakt", "Kein Ziel festgelegt.");
    return B;
  }
  B.ist = Number(c.value);
  B.stand = c.date;
  const alter = anTage(c.date, t);
  A("fakt", "Aktuell " + num(B.ist) + " (Stand " + fmt(c.date) + (alter > 0 ? ", vor " + alter + " Tagen" : "") + ").");
  if (ziel) {
    B.abweichung = Math.round((B.ist / ziel - 1) * 100);
    A("fakt", "Ziel " + num(ziel) + ": " + (B.abweichung === 0 ? "erreicht" : anProz(B.abweichung) + " gegenüber dem Ziel") + ".");
  } else A("fakt", "Ohne Ziel – die Bewertung stützt sich nur auf die Entwicklung.");
  B.serie = anSerie(m, v);
  B.c7 = cmp(m, 7);
  B.c30 = cmp(m, 30);
  // Veränderung über den gesamten vorhandenen Zeitraum (ab 14 Tagen), wenn für 30 Tage noch kein Vergleichswert da ist
  if (!B.c30 && v.length >= 2 && anTage(v[0].date, c.date) >= 14 && Number(v[0].value)) B.c30 = { d: B.ist - Number(v[0].value), p: Math.round(((B.ist - Number(v[0].value)) / Number(v[0].value)) * 100), tage: anTage(v[0].date, c.date) };
  B.steigung = anSteigung(v);
  if (B.serie.schlecht >= 2) A("fakt", (m.dir === "down" ? "Steigt" : "Sinkt") + " " + B.serie.schlecht + "× in Folge (über " + (B.serie.schlecht + 1) + " Messungen): " + v.slice(-(B.serie.schlecht + 1)).map((e) => num(e.value)).join(" → ") + ".");
  else if (B.serie.gut >= 2) A("fakt", (m.dir === "down" ? "Sinkt" : "Steigt") + " " + B.serie.gut + "× in Folge.");
  if (B.c30 && B.c30.p != null) A("fakt", (B.c30.tage ? B.c30.tage + " Tage" : "30 Tage") + ": " + anProz(B.c30.p) + ".");
  // ab 2.53: Widerspruch in den Daten – eine Gesamtzahl (Bestand) sinkt nur durch Löschung oder Korrektur
  if (AN_BESTAND.includes(m.key)) {
    const r = v.slice(-8).findIndex((e, i, L) => i > 0 && Number(e.value) < Number(L[i - 1].value));
    if (r > 0) {
      const L = v.slice(-8);
      B.widerspruch = "Die Gesamtzahl sinkt (" + num(L[r - 1].value) + " am " + fmt(L[r - 1].date) + " → " + num(L[r].value) + " am " + fmt(L[r].date) + "), obwohl ein Bestand nur durch Löschungen oder Korrekturen kleiner wird – Werte und Quelle prüfen, bevor daraus Schlüsse gezogen werden.";
      A("widerspruch", B.widerspruch);
    }
  }
  // Datenqualität: Anzahl, Aktualität, Schätzungen
  const schaetz = v.slice(-6).filter((e) => e.status === "estimate").length;
  B.datenqualitaet = v.length >= 4 && alter <= 10 && !schaetz && !B.widerspruch ? "gut" : v.length >= 2 && alter <= 21 ? "mittel" : "schwach";
  if (B.datenqualitaet !== "gut") A("fakt", "Datenqualität " + B.datenqualitaet + ": " + pl(v.length, "Wert", "Werte") + (alter > 10 ? ", letzter vor " + alter + " Tagen" : "") + (schaetz ? ", " + pl(schaetz, "Schätzung", "Schätzungen") : "") + ".");
  // Prognose: lineare Fortschreibung bis zur nächsten Prüfung (14 Tage) – nur bei brauchbarer Datenlage
  if (B.steigung != null && v.length >= 4 && B.datenqualitaet !== "schwach") {
    const p14 = Math.max(0, Math.round(B.ist + B.steigung * (14 + alter)));
    B.prognose = { tage: 14, wert: p14 };
    A("prognose", "Setzt sich die Entwicklung der letzten " + Math.min(8, v.length) + " Werte fort, läge der Wert in 14 Tagen bei etwa " + num(p14) + (ziel ? " (Ziel " + num(ziel) + ")" : "") + " – Fortschreibung, keine Vorhersage.");
  }
  // Bewertung
  const ung = (x) => (m.dir === "down" ? x > 0 : x < 0);
  const zielLuecke = ziel != null && B.abweichung != null ? (m.dir === "down" ? B.abweichung : -B.abweichung) : null; // > 0 = schlechter als Ziel
  // ab 2.53: bei kleinen Zahlen ist eine Einheit Rauschen (9 ↔ 10) – „deutlich“ nur bei neuem Tief-/Höchststand der
  // letzten Messungen oder mindestens 3 Einheiten Veränderung
  const vorher = v.slice(-5, -1).map((e) => Number(e.value));
  const neuerTiefstand = vorher.length ? (m.dir === "down" ? B.ist > Math.max(...vorher) : B.ist < Math.min(...vorher)) : true;
  const fallend7 = !!(B.c7 && B.c7.p != null && (m.dir === "down" ? B.c7.p >= 20 : B.c7.p <= -10) && (neuerTiefstand || Math.abs(B.c7.d) >= 3));
  let d = 0;
  if (zielLuecke != null) d += zielLuecke >= 50 ? 3 : zielLuecke >= 25 ? 2 : zielLuecke > 0 ? 1 : 0;
  d += B.serie.schlecht >= 3 ? 2 : B.serie.schlecht === 2 ? 1 : 0;
  if (fallend7) d += 1;
  if (B.prognose && ziel && ung(B.prognose.wert - B.ist) && zielLuecke > 0) d += 1;
  if (m.dir === "neutral") d = 0;
  B.dringlichkeit = Math.min(5, d);
  B.st = m.dir === "neutral" ? "neutral" : d >= 4 ? "kritisch" : d >= 2 ? "warn" : "ok";
  if (B.st === "kritisch") A("schluss", "Kritisch: deutlich vom Ziel entfernt" + (B.serie.schlecht >= 2 ? " und die Entwicklung geht weiter in die falsche Richtung" : "") + ".");
  else if (B.st === "warn") A("schluss", "Beobachten: " + [zielLuecke > 0 && "unter dem Ziel", B.serie.schlecht >= 2 && "mehrfach in Folge ungünstig", fallend7 && "deutliche Veränderung in 7 Tagen"].filter(Boolean).join(", ") + ".");
  else if (m.dir !== "neutral") A("schluss", "Im Rahmen" + (ziel ? "" : " (ohne Ziel nur nach Entwicklung beurteilt)") + ".");
  if (alter > 14) B.st = B.st === "ok" ? "veraltet" : B.st;
  return B;
}
const AN_ST = { kritisch: 0, warn: 1, veraltet: 2, ok: 3, neutral: 4, unbekannt: 5 };

/* Gesamtbild für das Lagebild: wichtigste Kennzahlen mit Ziel oder Verlauf */
function kennzahlenLage(T = S, t = today()) {
  const B = (T.metrics || [])
    .filter((m) => m.dir !== "neutral" && m.key !== "reg_hist")
    .map((m) => kennzahlBewertung(m, T, t))
    .filter((b) => b.ist != null && (b.ziel != null || b.n >= 3))
    .sort((a, b) => AN_ST[a.st] - AN_ST[b.st] || b.dringlichkeit - a.dringlichkeit);
  const schlecht = B.filter((b) => b.st === "kritisch" || b.st === "warn");
  const kurz = (b) => b.name + (b.abweichung != null ? " " + anProz(b.abweichung) + " zum Ziel" : "") + (b.serie.schlecht >= 2 ? ", " + b.serie.schlecht + "× in Folge " + (b.dir === "down" ? "gestiegen" : "gesunken") : "");
  return {
    bewertungen: B,
    st: B.some((b) => b.st === "kritisch") ? "bad" : schlecht.length ? "warn" : B.length ? "ok" : "leer",
    text: schlecht.length ? schlecht.slice(0, 2).map(kurz).join("; ") : B.length ? pl(B.length, "Kennzahl", "Kennzahlen") + " im Rahmen" : "",
  };
}

/* ---------- Zusammenhänge zwischen Kennzahlen (wochenweise) ---------- */
function anWoche(d) {
  const x = new Date(d + "T12:00");
  const wd = (x.getDay() + 6) % 7;
  return new Date(x - wd * AN_TAG).toLocaleDateString("sv-SE");
}
function anWochenreihe(m) {
  const W = new Map();
  for (const e of valid(m)) W.set(anWoche(e.date), Number(e.value)); // letzter Wert der Woche
  return W;
}
function anPearson(a, b) {
  const n = a.length;
  if (n < 3) return null;
  const ma = a.reduce((x, y) => x + y, 0) / n,
    mb = b.reduce((x, y) => x + y, 0) / n;
  let sab = 0,
    saa = 0,
    sbb = 0;
  for (let i = 0; i < n; i++) (sab += (a[i] - ma) * (b[i] - mb)), (saa += (a[i] - ma) ** 2), (sbb += (b[i] - mb) ** 2);
  return saa && sbb ? sab / Math.sqrt(saa * sbb) : null;
}
function zusammenhaenge(T = S) {
  const R = [];
  for (const [qk, zk] of AN_KETTE) {
    const q = T.metrics.find((x) => x.key === qk),
      z = T.metrics.find((x) => x.key === zk);
    if (!q || !z) continue;
    const Q = anWochenreihe(q),
      Z = anWochenreihe(z);
    const wochen = [...Z.keys()].filter((w) => Q.has(w)).sort();
    if (wochen.length < 5) continue;
    // Veränderungen von Woche zu Woche (Niveaus würden bei gemeinsamem Trend einen Schein-Zusammenhang zeigen)
    const dq = [],
      dz = [];
    for (let i = 1; i < wochen.length; i++) dq.push(Q.get(wochen[i]) - Q.get(wochen[i - 1])), dz.push(Z.get(wochen[i]) - Z.get(wochen[i - 1]));
    const r = anPearson(dq, dz);
    if (r == null) continue;
    const gleich = dq.filter((x, i) => Math.sign(x) === Math.sign(dz[i]) && x !== 0).length;
    R.push({
      quelle: qk,
      ziel: zk,
      qn: q.name,
      zn: z.name,
      r: Math.round(r * 100) / 100,
      wochen: wochen.length,
      staerke: Math.abs(r) >= 0.7 ? "stark" : Math.abs(r) >= 0.4 ? "mittel" : "schwach",
      text: q.name + " und " + z.name + ": " + (Math.abs(r) < 0.4 ? "kein deutlicher Zusammenhang" : (r > 0 ? "verändern sich meist gleichgerichtet" : "verändern sich meist gegenläufig")) + " (" + gleich + " von " + dq.length + " Wochen gleichgerichtet, r = " + String(Math.round(r * 100) / 100).replace(".", ",") + ", " + wochen.length + " Wochen) – statistischer Zusammenhang, kein Ursachenbeweis.",
    });
  }
  return R;
}

/* ---------- Ursachenanalyse: konkurrierende Erklärungen ---------- */
const AN_BESTAND = ["reg_total", "reg_hist"];
const AN_ZIELE = ["reg_week", "reg_total", "signups", "attend", "ig_fol", "ig_reach", "active_users", "web"];
function anPosts(T, von, bis) {
  if (!T.studio || typeof livePosts !== "function") return null;
  return livePosts(T).filter((p) => !p.demo && p.status === "veroeffentlicht" && p.date && p.date >= von && p.date <= bis).length;
}
function ursachenAnalyse(key, T = S, t = today()) {
  if (typeof FIND_MEMO !== "undefined" && FIND_MEMO && T === S) {
    const M = FIND_MEMO.ua || (FIND_MEMO.ua = new Map());
    if (!M.has(key)) M.set(key, ursachenCalc(key, T, t));
    return M.get(key);
  }
  return ursachenCalc(key, T, t);
}
function ursachenCalc(key, T = S, t = today()) {
  const m = T.metrics.find((x) => x.key === key);
  if (!m || !AN_ZIELE.includes(key)) return null;
  const B = kennzahlBewertung(m, T, t);
  if (B.ist == null) return { key, name: m.name, ohneWert: true, bewertung: B, hypothesen: [], fehlt: ["aktueller Wert von „" + m.name + "“"] };
  const bw = (k) => {
    const x = T.metrics.find((y) => y.key === k);
    return x ? kennzahlBewertung(x, T, t) : null;
  };
  const H = [];
  const neu = (id, titel) => {
    const h = { id, t: titel, art: "annahme", fuer: [], gegen: [], fehlt: [], gewicht: 0, massnahmen: [] };
    H.push(h);
    return h;
  };
  const vorgelagert = AN_KETTE.filter(([, z]) => z === key).map(([q]) => q);
  const Z = zusammenhaenge(T).filter((z) => z.ziel === key);
  // 1. Reichweite / vorgelagerte Kennzahl
  if (vorgelagert.length) {
    const h = neu("reichweite", "Weniger Menschen erreichen das Angebot (vorgelagerte Kennzahl schwächer)");
    for (const q of vorgelagert) {
      const b = bw(q);
      if (!b || b.ist == null) {
        h.fehlt.push("Werte für „" + (b ? b.name : q) + "“");
        continue;
      }
      if (b.serie.schlecht >= 2 || (b.c30 && b.c30.p != null && b.c30.p <= -5)) h.fuer.push(b.name + " ebenfalls rückläufig" + (b.c30 && b.c30.p != null ? " (" + (b.c30.tage || 30) + " Tage " + anProz(b.c30.p) + ")" : "") + ".");
      else if (b.c30 && b.c30.p != null && Math.abs(b.c30.p) < 5) h.fuer.push(b.name + " stagniert (" + (b.c30.tage || 30) + " Tage " + anProz(b.c30.p) + ") – kein Wachstum, das nachrücken könnte.");
      else if (b.serie.gut >= 2 || (b.c30 && b.c30.p != null && b.c30.p >= 5)) h.gegen.push(b.name + " wächst – mangelnde Reichweite erklärt den Rückgang dann kaum.");
      const z = Z.find((x) => x.quelle === q);
      if (z && z.staerke !== "schwach" && z.r > 0) h.fuer.push(z.text);
      else if (z && z.staerke === "schwach") h.gegen.push(z.text);
    }
    h.massnahmen.push({ t: "Herkunft der Anmeldungen der letzten 4 Wochen prüfen (Instagram, Webseite, Empfehlung) – zeigt, welcher Kanal nachgelassen hat", n: 3, d: 2, a: 1 });
    if (vorgelagert.some((q) => /^ig_/.test(q))) h.massnahmen.push({ t: "Beiträge der letzten 30 Tage nach Reichweite sortieren und das stärkste Format gezielt wiederholen", n: 2, d: 2, a: 1, studio: "post" });
  }
  // 2. Marketing-Pause: weniger veröffentlichte Beiträge als im Zeitraum davor
  const p14 = anPosts(T, addDays(t, -13), t),
    p28 = anPosts(T, addDays(t, -27), addDays(t, -14));
  if (p14 != null && /^(reg_|signups|ig_)/.test(key)) {
    const h = neu("marketing_pause", "Weniger Sichtbarkeit durch weniger Beiträge");
    if (p14 + p28 === 0) h.fehlt.push("veröffentlichte Beiträge im Studio vermerken (sonst ist die Beitragsfrequenz unbekannt)");
    else if (p14 < p28) h.fuer.push("Letzte 14 Tage " + p14 + " veröffentlichte Beiträge, davor " + p28 + ".");
    else h.gegen.push("Beitragsfrequenz nicht gesunken (" + p14 + " zu " + p28 + " in je 14 Tagen).");
    h.massnahmen.push({ t: "Feste Beitragsfrequenz für die nächsten 2 Wochen planen (Termine im Studio anlegen)", n: 2, d: 2, a: 1, studio: "post" });
  }
  // 3. Meetup-Angebot: kein nächstes Treffen oder Angaben fehlen
  if (/^(reg_|signups|attend)/.test(key)) {
    const u = T.meetup || {};
    const h = neu("meetup_angebot", "Kein klares nächstes Meetup, für das sich eine Anmeldung lohnt");
    if (!u.date) h.fuer.push("Kein Datum für das nächste Meetup eingetragen.");
    else if (u.date < t) h.fuer.push("Das eingetragene Meetup liegt in der Vergangenheit.");
    else {
      const dy = anTage(t, u.date);
      if (!u.place) h.fuer.push("Nächstes Meetup in " + dy + " Tagen ohne Ort – Einladungen wirken ohne Ort schwächer.");
      else h.gegen.push("Nächstes Meetup steht fest (" + fmt(u.date) + ", Ort eingetragen).");
    }
    // Gibt es dafür schon eine offene Aufgabe, wird sie genannt statt erneut vorgeschlagen
    const ortAufgabe = (T.tasks || []).find((x) => !x.done && !x.deleted && /\bort\b|location|raum|lokal/i.test(x.title));
    h.massnahmen.push(ortAufgabe && !u.place ? { t: "Vorhandene Aufgabe „" + ortAufgabe.title.slice(0, 60) + "“ erledigen, danach gezielt einladen", n: 3, d: 3, a: 1, aufgabe: ortAufgabe.id } : { t: "Nächstes Meetup vollständig festlegen (Datum, Ort, Ziel) und dann gezielt einladen", n: 3, d: 3, a: 2 });
  }
  // 4. Anmeldeweg: Besucher stabil/steigend, Registrierungen fallen → Hürde im Anmeldeweg
  if (/^reg_/.test(key)) {
    const h = neu("anmeldeweg", "Interessierte kommen an, brechen aber bei der Anmeldung ab");
    const w = bw("web");
    if (!w || w.ist == null) h.fehlt.push("Website-Besucher (zeigt, ob das Interesse oder die Umwandlung nachlässt)");
    else if (w.c30 && w.c30.p != null && w.c30.p >= -5 && B.c30 && B.c30.p != null && B.c30.p <= -15) h.fuer.push("Website-Besucher 30 Tage " + anProz(w.c30.p) + ", Registrierungen " + anProz(B.c30.p) + " – das Interesse bleibt, die Umwandlung sinkt.");
    else if (w.c30 && w.c30.p != null && w.c30.p <= -15) h.gegen.push("Auch die Website-Besucher sinken (" + anProz(w.c30.p) + ") – eher weniger Interesse als ein Problem im Anmeldeweg.");
    const app = typeof kundenAppLive === "function" ? kundenAppLive() : null;
    if (app === false) h.fuer.push("Die Kunden-App ist noch nicht veröffentlicht – der Anmeldeweg ist eingeschränkt.");
    h.massnahmen.push({ t: "Anmeldeweg selbst durchspielen (vom Instagram-Link bis zur Bestätigung) und jede Hürde notieren", n: 3, d: 2, a: 1 });
  }
  // 5. Saison: nur mit Vorjahreswerten belegbar
  {
    const h = neu("saison", "Saisonale Schwankung");
    const v = valid(m);
    const vj = v.filter((e) => e.date >= addDays(t, -400) && e.date <= addDays(t, -330));
    if (vj.length) {
      const avgVj = vj.reduce((a, e) => a + Number(e.value), 0) / vj.length;
      const vorher = v.filter((e) => e.date >= addDays(t, -460) && e.date < addDays(t, -400));
      const avgVor = vorher.length ? vorher.reduce((a, e) => a + Number(e.value), 0) / vorher.length : null;
      if (avgVor != null && avgVj < avgVor * 0.85) h.fuer.push("Im gleichen Zeitraum des Vorjahres lag der Wert ebenfalls niedriger (" + num(Math.round(avgVj)) + " gegenüber " + num(Math.round(avgVor)) + ").");
      else if (avgVor != null) h.gegen.push("Im Vorjahr gab es zur gleichen Zeit keinen vergleichbaren Rückgang.");
      else h.fehlt.push("Werte aus den Wochen vor dem Vorjahreszeitraum");
    } else h.fehlt.push("Werte aus dem gleichen Zeitraum des Vorjahres – ohne sie bleibt „Saison“ eine reine Annahme");
    h.massnahmen.push({ t: "Kennzahl weiter wöchentlich erfassen, damit Saisoneffekte im nächsten Jahr erkennbar sind", n: 1, d: 1, a: 1 });
  }
  // 6. Ziel zu hoch: Ziel weit über dem besten bisher erreichten Wert
  if (B.ziel != null && m.dir === "up") {
    const h = neu("ziel_zu_hoch", "Das Ziel liegt über dem, was bisher je erreicht wurde");
    const best = Math.max(...valid(m).map((e) => Number(e.value)));
    if (best < B.ziel * 0.8) h.fuer.push("Bester bisheriger Wert " + num(best) + ", Ziel " + num(B.ziel) + " – das Ziel wurde noch nie annähernd erreicht.");
    else if (best >= B.ziel * 0.9) h.gegen.push("Das Ziel wurde schon fast oder ganz erreicht (bester Wert " + num(best) + ") – es ist erreichbar.");
    h.massnahmen.push({ t: "Ziel überprüfen: Zwischenziel festlegen (deine Entscheidung)", n: 1, d: 1, a: 1, gruender: true });
  }
  // 7. Erfassung: Lücken oder Schätzungen
  if (B.datenqualitaet !== "gut") {
    const h = neu("messung", "Die Zahlen sind unvollständig erfasst, der Rückgang ist teilweise eine Messlücke");
    h.fuer.push("Datenqualität " + B.datenqualitaet + " (" + pl(B.n, "Wert", "Werte") + ").");
    h.massnahmen.push({ t: "Fehlende Werte nachtragen bzw. automatische Übernahme aus der Verwaltung nutzen", n: 2, d: 1, a: 1 });
  }
  // Gewicht: Belege dafür zählen, Belege dagegen mindern, fehlende Information hält die Erklärung offen
  for (const h of H) {
    h.gewicht = h.fuer.length * 2 - h.gegen.length * 2 - (h.fuer.length ? 0 : 1);
    h.urteil = h.fuer.length && !h.gegen.length ? "durch Daten gestützt" : h.fuer.length && h.gegen.length ? "teils gestützt, teils widerlegt" : h.gegen.length ? "durch Daten eher widerlegt" : "offen – Daten fehlen";
  }
  H.sort((a, b) => b.gewicht - a.gewicht);
  const fehlt = [...new Set(H.flatMap((h) => h.fehlt))];
  return { key, name: m.name, bewertung: B, hypothesen: H, fehlt, wahrscheinlichste: H[0] && H[0].fuer.length ? H[0] : null };
}

/* Maßnahmen für einen Kennzahl-Befund aus den gestützten Erklärungen (ersetzt den allgemeinen Katalog, wenn möglich) */
function anMassnahmen(key, T = S) {
  const U = ursachenAnalyse(key, T);
  if (!U || !U.hypothesen.length) return null;
  const M = [],
    seen = new Set();
  const add = (m, h) => {
    if (seen.has(m.t)) return;
    seen.add(m.t);
    M.push({ ...m, grund: h ? "Erklärung „" + h.t + "“ (" + h.urteil + ")" : "" });
  };
  for (const h of U.hypothesen.filter((h) => h.fuer.length)) for (const m of h.massnahmen) add(m, h);
  // Fehlt die Datengrundlage, ist das Klären der wichtigste Schritt
  if (U.fehlt.length) add({ t: "Fehlende Angaben ergänzen: " + U.fehlt.slice(0, 2).join("; "), n: 2, d: 2, a: 1 }, null);
  for (const h of U.hypothesen.filter((h) => !h.fuer.length && !h.gegen.length)) for (const m of h.massnahmen) if (!m.studio) add(m, h);
  return M.length ? M : null;
}

/* Kurzfassung für Pakete, Wochenbericht und Chat (gekennzeichnet) */
function ursachenText(U) {
  if (!U) return [];
  const L = [];
  for (const h of U.hypothesen.slice(0, 4)) {
    L.push(h.t + " – " + h.urteil + (h.fuer.length ? ". Dafür: " + h.fuer.join(" ") : "") + (h.gegen.length ? " Dagegen: " + h.gegen.join(" ") : "") + (h.fehlt.length ? " Fehlt: " + h.fehlt.join("; ") + "." : ""));
  }
  return L;
}
