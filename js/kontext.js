/* ab 2.38.0: Gemeinsames Lagebild für alle KI-Funktionen (Chat, Startseite, Arbeitsaufträge)
   Warum: Bis 2.37 bekam der KI-Chat zu einer Frage wie „Was sind die fünf wichtigsten Maßnahmen und welche kannst du selbst
   erledigen?“ nur die Aufgabenliste mit der Anweisung, Aufgaben zu nennen – bei drei offenen Aufgaben gab er auf.
   Jetzt entsteht EIN bereichsübergreifendes Lagebild, lokal und ohne KI-Anfrage berechnet:
   - Unternehmensphase aus bestätigten Angaben (Kunden-App, echte Registrierungen, belegte Meetups, Einnahmen); Unbekanntes
     bleibt ausdrücklich unbekannt.
   - Maßnahmen aus allen Bereichen: vorhandene Aufgaben UND neu abgeleitete Maßnahmen (Befunde, Gedächtnis, Markenprofil,
     Instagram, Agent-Eingang, Finanzen, Phase). Je Maßnahme: Grundlage (Fakt/Annahme/Empfehlung) und wer handeln kann
     (selbst / vorbereitet mit einem Tipp / nur du / nicht erlaubt).
   - Eigene Fähigkeiten aus der Richtlinie (POLICY) – nie mehr, als die Richtlinie erlaubt.
   Nichts wird erfunden: Jede Aussage nennt ihre Quelle; fehlt etwas, steht es als „fehlt“ da. Vertrauliche Gedächtnis-
   einträge und Inhalte aus E-Mail-Kopfzeilen gehen nie in den Text für das Modell (nur Anzahlen). */

const KX_PHASEN = {
  unbekannt: { n: "Phase unbekannt", rang: 0 },
  vor_start: { n: "Kunden-App vor der Veröffentlichung (Neustart)", rang: 1 },
  start: { n: "Kunden-App veröffentlicht – lokale Markteinführung in der Startregion", rang: 2 },
  kunden: { n: "Erste echte Nutzer – Kundengewinnung", rang: 3 },
  meetups: { n: "Lokale Community im Aufbau (regelmäßige Meetups)", rang: 4 },
  umsatz: { n: "Monetarisierung (erste Einnahmen)", rang: 5 },
  // ab 2.40: technische Veröffentlichung ≠ Markteinführung; Wachstum erst nach belegter Community
  store: { n: "Kunden-App technisch im Store – öffentliche Markteinführung nicht bestätigt", rang: 1.5 },
  wachstum: { n: "Wachstum und Expansion", rang: 6 },
};
/* Was in der jeweiligen Phase gilt (Regeln für Schlussfolgerungen; sie verhindern Fehlschlüsse wie „keine Registrierungen
   = schlechtes Marketing“ vor dem Start) */
const KX_PHASE_REGELN = {
  unbekannt: ["Ob die Kunden-App veröffentlicht ist, ist nicht bestätigt – Schlussfolgerungen zu Registrierungen und Einladungen sind deshalb vorläufig."],
  vor_start: [
    "Fehlende Registrierungen sind vor der Veröffentlichung kein Hinweis auf schwaches Marketing.",
    "Einladungsrunden in die App warten, bis die App veröffentlicht ist.",
    "Entwicklungs- und Startvorbereitung hat Vorrang vor laufendem Kundenmarketing.",
    "Historische Formularanmeldungen gehören zum früheren Angebot – keine Registrierungen oder Interessenten der neuen App.",
  ],
  store: [
    "Dass die App im Store auffindbar ist, belegt nur die technische Veröffentlichung – nicht die öffentliche Markteinführung und keine echten Nutzer.",
    "Den Zeitpunkt der Markteinführung entscheidet nur der Gründer; bis dahin: Markteinführung in der Startregion vorbereiten.",
    "Historische Formularanmeldungen zählen nicht als Registrierungen, Interessenten oder Kundenbasis der neuen App; Testkonten zählen nicht als Nutzer.",
  ],
  wachstum: ["Expansion nur auf Grundlage belegter Erfolge in der Startregion; ein einzelnes erfolgreiches Meetup ist kein Nachweis der Expansionsreife."],
  start: ["Erste Registrierungen in der Startregion sind das wichtigste Signal; Expansion in andere Städte erst nach Erfolg in der Startregion.", "Historische Formularanmeldungen zählen nicht als Registrierungen der neuen App."],
  kunden: ["Aktivierung und erstes Meetup-Erlebnis der neuen Nutzer stehen vor Reichweite.", "Expansion erst nach Erfolg in der Startregion."],
  meetups: ["Ein einzelnes erfolgreiches Meetup ist noch kein Nachweis für Expansionsreife.", "Regelmäßigkeit und Wiederkommen der Teilnehmenden sind wichtiger als einzelne große Termine."],
  umsatz: ["Einnahmen nur aus bestätigten Zahlungen (Stripe nur lesend) bewerten; Preise entscheidet nur der Gründer."],
};
const kxMemOk = (m) => m && m.active !== false && !m.deleted && !m.kind && !m.private && m.status === "confirmed";

/* Regionale Ausgangsbasis aus bestätigten Quellen (freigegebenes Unternehmensprofil, bestätigte nicht vertrauliche Einträge).
   Nur ein Ortsname, der dort ausdrücklich genannt ist – nie geraten. */
const KX_ORT_STOP = /^(Deutschland|Zukunft|Phase|Region|Stadt|App|Instagram|Vivalink|Meetup|Meetups|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Umgebung|Nähe|Kürze|Planung|Entwicklung|Zusammenarbeit|Kunden|Kundenapp|Gründer)$/;
function kxRegion(T = S) {
  const Q = [];
  const p = typeof profileForKi === "function" ? profileForKi(T) : "";
  if (p) Q.push({ text: p, quelle: "Unternehmensprofil (freigegeben)" });
  for (const m of T.memory || []) if (kxMemOk(m)) Q.push({ text: m.title + " " + (m.text || ""), quelle: "Gedächtnis: „" + str(m.title, 60) + "“" });
  const hit = {};
  const re = /(?:Schwerpunkt|Region|Raum|Stadt|Standort|Sitz|in|aus|für|ab)\s+(?:der\s+Stadt\s+|der\s+Region\s+)?([A-ZÄÖÜ][a-zäöüß]{3,}(?:-[A-ZÄÖÜ][a-zäöüß]+)?)/g;
  for (const q of Q)
    for (const m of q.text.matchAll(re)) {
      const o = m[1];
      if (KX_ORT_STOP.test(o) || !/(Schwerpunkt|Region|Raum|Stadt|Umgebung|lokal|vor Ort|Ausgangs|Start|Standort|Sitz|beginn|zuerst)/i.test(q.text)) continue;
      (hit[o] = hit[o] || { ort: o, quellen: [] }).quellen.push(q.quelle);
    }
  const L = Object.values(hit).sort((a, b) => b.quellen.length - a.quellen.length);
  // eindeutig: genau ein Ort oder einer klar häufiger genannt
  if (!L.length || (L[1] && L[1].quellen.length === L[0].quellen.length)) return null;
  return { ort: L[0].ort, quellen: [...new Set(L[0].quellen)].slice(0, 2) };
}

/* ab 2.39: Prüfliste zur Veröffentlichungsreife – nur aus bestätigten Einträgen und dem Agenten; Unbekanntes bleibt offen */
function kxStartreife(T = S) {
  const M = (T.memory || []).filter(kxMemOk).map((m) => (m.title + " " + (m.text || "")).toLowerCase());
  const hat = (re) => M.some((x) => re.test(x));
  const st = typeof AGENT !== "undefined" && AGENT && AGENT.status ? AGENT.status : null;
  const P = [
    ["Starttermin", /starttermin|veröffentlich\w* (am|im|ab)|start (am|im|ab) \d|launch/],
    ["App-Store-Freigabe", /app ?store.{0,30}(freigegeben|eingereicht|prüfung|genehmigt)|testflight/],
    ["Anmeldeweg der neuen App", /anmeldeweg|registrierung (über|per|in der app)|einladungscode/],
    ["Startregion", null],
    ["erstes Meetup mit App-Nutzern", /erstes? meetup.{0,40}(app|start)|start-?meetup/],
  ];
  const belegt = [],
    offen = [];
  for (const [n, re] of P) {
    const ok = n === "Startregion" ? !!kxRegion(T) : n === "App-Store-Freigabe" && st && st.appstore && st.appstore.gefunden ? true : hat(re);
    (ok ? belegt : offen).push(n === "Startregion" && ok ? "Startregion " + kxRegion(T).ort : n);
  }
  return { belegt, offen };
}

/* Unternehmensphase aus Belegen. Jede Stufe braucht einen bestätigten Beleg; ohne Beleg bleibt sie unbekannt. */
/* ab 2.40: Stand der Kunden-App mit konkreten Belegen statt „Agent-Überwachung oder bestätigtes Gedächtnis“.
   Je Beleg: Quelle, Zeitpunkt, Plattform und genaue Bedeutung. Stufen: Entwicklung → interner Test → externer Test →
   im Store (technisch veröffentlicht) → öffentliche Markteinführung. Widersprüche werden ausgewiesen, nicht aufgelöst. */
const KX_APP_STUFEN = {
  unbekannt: { r: 0, n: "Stand unbekannt" },
  entwicklung: { r: 1, n: "in Entwicklung" },
  test_intern: { r: 2, n: "interne Testphase" },
  test_extern: { r: 3, n: "externe Testphase" },
  store: { r: 4, n: "im Store veröffentlicht (technisch)" },
  markt: { r: 5, n: "öffentliche Markteinführung erfolgt" },
};
const KX_APP_BEZUG = /kunden-?app|neue(n|r)? app|vivalink-?app|\bapp\b.{0,20}(store|test|veröffentlich|start|launch)|app ?store|testflight|google play|play ?store/i;
const KX_APP_REGELN = [
  ["markt", /markteinführung[^.;]{0,60}\b(erfolgt|abgeschlossen|durchgeführt|gestartet|vollzogen)|offizielle?r? (start|launch)[^.;]{0,20}\b(erfolgt|war|am)|offiziell (gestartet|gelauncht)|öffentlich gestartet|gelauncht|launch (ist )?erfolgt/, /(noch )?(nicht|kein(e|en)?)\s+(\w+\s+)?(markteinführung|gestartet|gelauncht|launch|start)|markteinführung[^.;]{0,30}\b(noch )?(nicht|aus|offen|geplant|steht)\b|vor der markteinführung/],
  ["store", /(im|in den|im apple)\s+(app ?store|play ?store|google play)\b.{0,40}(veröffentlicht|verfügbar|erhältlich|live|freigegeben)|(veröffentlicht|verfügbar|erhältlich|live) im (app ?store|play ?store)|app ?store.{0,20}freigegeben|ist live|veröffentlicht/, /(noch )?nicht (mehr )?(veröffentlicht|live|im app ?store|freigegeben|verfügbar)|unveröffentlicht|in (der )?(app-?store-?)?prüfung|ready for review|eingereicht/],
  ["test_extern", /testflight|externe?[nr]? (test|beta)|beta-?test|öffentliche beta/, null],
  ["test_intern", /interne?[nr]? test|testphase intern|intern getestet/, null],
  ["entwicklung", /in entwicklung|wird (noch )?entwickelt|entwicklung der (kunden-)?app|noch nicht veröffentlicht|unveröffentlicht/, null],
];
function kxPlattform(tx) {
  const ios = /ios|iphone|app ?store|apple|testflight/i.test(tx),
    and = /android|google play|play ?store/i.test(tx);
  return ios && and ? "iOS und Android" : ios ? "iOS" : and ? "Android" : "Plattform nicht genannt";
}
function kxAppStand(T = S) {
  const B = [],
    W = [];
  const st = typeof AGENT !== "undefined" && AGENT && AGENT.status ? AGENT.status : null;
  const a = st && st.appstore;
  const zeit = (ms) => (ms ? new Date(ms).toLocaleDateString("de-DE") : "Zeitpunkt unbekannt");
  if (a && a.abfrage === "ok" && a.at) {
    if (a.gefunden) B.push({ stufe: "store", quelle: "Hintergrund-Agent: öffentliche App-Store-Abfrage (Apple, Land DE)", zeit: zeit(a.at), at: a.at, plattform: "iOS", bedeutung: "Die iOS-App ist im App Store öffentlich auffindbar" + (a.version ? " (Version " + a.version + (a.versionDatum ? " vom " + fmt(String(a.versionDatum).slice(0, 10)) : "") + ")" : "") + ". Das belegt die technische Veröffentlichung – nicht die öffentliche Markteinführung und keine echten Nutzer." });
    else B.push({ stufe: "nicht_store", quelle: "Hintergrund-Agent: öffentliche App-Store-Abfrage (Apple, Land DE)", zeit: zeit(a.at), at: a.at, plattform: "iOS", bedeutung: "Die iOS-App ist im App Store nicht auffindbar" + (a.jeGefunden ? " (früher schon einmal gefunden)" : "") + ". Belegt nicht, dass sie nicht in Prüfung oder im Test ist." });
  }
  const ziele = st && st.ueberwachung && Array.isArray(st.ueberwachung.ziele) ? st.ueberwachung.ziele : [];
  for (const z of ziele.filter((z) => /app ?store|play ?store|google play/i.test(z.name || "") && z.ok === true && !(a && a.abfrage === "ok")))
    B.push({ stufe: "store", quelle: "Hintergrund-Agent: Überwachung der Store-Seite „" + str(z.name, 40) + "“", zeit: zeit(st.ueberwachung.at), at: st.ueberwachung.at || 0, plattform: kxPlattform(z.name), bedeutung: "Die Store-Seite ist erreichbar – technische Veröffentlichung; nicht die Markteinführung und keine Nutzer." });
  if (a && a.abfrage && a.abfrage !== "ok") W.push("App-Store-Abfrage des Agenten zuletzt nicht möglich (" + a.abfrage + ") – kein aktueller Beleg aus dem Store.");
  for (const m of T.memory || []) {
    if (!kxMemOk(m)) continue;
    const tx = (m.title + " " + (m.text || "")).toLowerCase();
    if (!KX_APP_BEZUG.test(tx)) continue;
    const q = "Gedächtnis: „" + str(m.title, 60) + "“ (bestätigt" + (m.date ? ", Stand " + fmt(m.date) : "") + ")";
    const at = m.date ? new Date(m.date + "T12:00").getTime() : m.updatedAt || 0;
    for (const [k, pos, neg] of KX_APP_REGELN) {
      if (neg && neg.test(tx)) {
        B.push({ stufe: "nicht_" + k, quelle: q, zeit: m.date ? fmt(m.date) : zeit(m.updatedAt), at, plattform: kxPlattform(tx), bedeutung: k === "markt" ? "Markteinführung laut Eintrag noch nicht erfolgt." : k === "store" ? "Laut Eintrag noch nicht im Store veröffentlicht." : "verneinend" });
        continue;
      }
      if (pos.test(tx)) {
        B.push({ stufe: k, quelle: q, zeit: m.date ? fmt(m.date) : zeit(m.updatedAt), at, plattform: kxPlattform(tx), bedeutung: { markt: "Öffentliche Markteinführung laut bestätigtem Eintrag erfolgt.", store: "Laut Eintrag im Store veröffentlicht (technische Veröffentlichung; sagt nichts über Markteinführung oder Nutzer).", test_extern: "Externe Testphase laut Eintrag.", test_intern: "Interne Testphase laut Eintrag.", entwicklung: "Laut Eintrag noch in Entwicklung." }[k] });
      }
    }
  }
  // Höchste belegte Stufe; ein neuerer verneinender Beleg derselben Stufe hebt einen älteren positiven auf
  const rang = (k) => (KX_APP_STUFEN[k] ? KX_APP_STUFEN[k].r : 0);
  let stufe = "unbekannt";
  for (const b of B) {
    if (b.stufe.startsWith("nicht_")) continue;
    const neg = B.find((x) => x.stufe === "nicht_" + b.stufe && x.at > b.at && !/Agent/.test(b.quelle));
    if (neg) {
      W.push(b.quelle + " sagt „" + KX_APP_STUFEN[b.stufe].n + "“, der neuere Beleg " + neg.quelle + " widerspricht.");
      continue;
    }
    if (rang(b.stufe) > rang(stufe)) stufe = b.stufe;
  }
  // Agent findet die App, ein bestätigter Eintrag sagt „nicht veröffentlicht“ → Widerspruch ausweisen (Agent ist aktueller Messwert)
  const agentStore = B.find((b) => b.stufe === "store" && /Agent/.test(b.quelle)),
    memNein = B.find((b) => b.stufe === "nicht_store" && !/Agent/.test(b.quelle));
  if (agentStore && memNein) W.push("Der Agent findet die App im App Store (" + agentStore.zeit + "), der Eintrag " + memNein.quelle + " sagt „nicht veröffentlicht“ – der Eintrag ist vermutlich veraltet. Bitte aktualisieren.");
  if (stufe === "unbekannt" && B.some((b) => b.stufe === "nicht_store")) stufe = "entwicklung";
  const fehlt = [];
  if (rang(stufe) < 5) fehlt.push(rang(stufe) >= 4 ? "ob und wann die öffentliche Markteinführung erfolgt (nur du)" : "Stand der Kunden-App (Entwicklung, Test, Store, Markteinführung)");
  if (!B.some((b) => /Android/.test(b.plattform)) && rang(stufe) >= 4) fehlt.push("Stand der Android-Version (Google Play) – nicht geprüft");
  return { stufe, name: KX_APP_STUFEN[stufe].n, belege: B, widerspruch: W, fehlt };
}
const kxBelegText = (b) => b.quelle + ", " + b.zeit + ", " + b.plattform + ": " + b.bedeutung;
function kxPhase(T = S) {
  const belege = [],
    unbekannt = [];
  const A = kxAppStand(T);
  // nur Belege, die zur ermittelten Stufe beitragen oder sie begrenzen (keine Rauschliste)
  // gleiche Quelle nur einmal nennen, Bedeutungen zusammenfassen (ab 2.40)
  const nachQuelle = new Map();
  for (const b of A.belege.filter((b) => b.stufe === A.stufe || b.stufe === "nicht_markt" || (b.stufe === "nicht_store" && A.stufe !== "store"))) {
    const k = b.quelle + "|" + b.zeit + "|" + b.plattform;
    if (nachQuelle.has(k)) nachQuelle.get(k).bedeutung += " " + b.bedeutung;
    else nachQuelle.set(k, { ...b });
  }
  for (const b of nachQuelle.values()) belege.push(kxBelegText(b).replace(/\.$/, ""));
  if (A.stufe === "unbekannt") unbekannt.push("Stand der Kunden-App (Entwicklung, Test, Store, Markteinführung)");
  else if (KX_APP_STUFEN[A.stufe].r === 4) unbekannt.push("ob die öffentliche Markteinführung erfolgt ist");
  const app = KX_APP_STUFEN[A.stufe].r >= 4 ? true : A.stufe === "unbekannt" ? null : false;
  const metric = (k) => (T.metrics || []).find((m) => m.key === k);
  const val = (k) => {
    const m = metric(k),
      c = m && typeof cur === "function" ? cur(m) : null;
    return c && c.status === "confirmed" ? c : null;
  };
  // Nur echte Registrierungen der NEUEN App (Kennzahl, bestätigt) – keine Formularanmeldungen, keine Testkonten
  const reg = val("reg_total") || val("reg_week");
  if (reg) belege.push("Registrierungen der neuen App (Kennzahl, bestätigt): " + num(reg.value) + " (Stand " + fmt(reg.date) + ")");
  else unbekannt.push("bestätigte Registrierungen der neuen App");
  // Meetup gilt nur als durchgeführt, wenn das belegt ist (Teilnehmerzahl oder bestätigter Eintrag) – ein Datum genügt nicht
  const att = val("attend");
  const gehalten = (T.memory || []).filter((m) => kxMemOk(m) && /meetup|treffen/i.test(m.title + " " + m.text) && /(fand statt|stattgefunden|durchgeführt|teilgenommen|teilnehmer(innen)?:? \d)/i.test(m.title + " " + m.text)).length;
  const meetups = (att && att.value > 0 ? 1 : 0) + gehalten;
  if (meetups) belege.push(pl(meetups, "belegtes Meetup", "belegte Meetups") + " (Teilnehmerzahl oder bestätigter Eintrag)");
  const ein = val("inc");
  const umsatz = (ein && ein.value > 0) || (typeof finLive === "function" && finLive(T).some((f) => f.art === "einnahme" && !f.plan && Number(f.betrag) > 0));
  if (umsatz) belege.push("bestätigte Einnahmen vorhanden");
  const expansion = (T.memory || []).some((m) => kxMemOk(m) && /expansion (läuft|gestartet|begonnen)|(zweite|weitere) stadt (gestartet|aktiv)|in weiteren städten (gestartet|aktiv)/i.test(m.title + " " + m.text));
  let id = "unbekannt";
  if (A.stufe === "store") id = "store";
  else if (app === false) id = "vor_start";
  else if (A.stufe === "markt") id = expansion && meetups >= 2 ? "wachstum" : umsatz && meetups >= 2 ? "umsatz" : meetups >= 2 ? "meetups" : reg && reg.value > 0 ? "kunden" : "start";
  const name = id === "vor_start" ? KX_PHASEN.vor_start.n + " – " + A.name : KX_PHASEN[id].n;
  const region = kxRegion(T);
  return { id, name, belege, unbekannt, regeln: KX_PHASE_REGELN[id], region, app, appStand: A, widerspruch: A.widerspruch, meetupsBelegt: meetups, reg: reg ? reg.value : null };
}
/* Vor der Markteinführung (inkl. technisch im Store): Startvorbereitung hat Vorrang */
const kxVorMarkt = (ph) => ph.id === "vor_start" || ph.id === "store" || ph.id === "unbekannt";

/* Wer kann handeln? Aus der Richtlinie, nie großzügiger */
const KX_WER = { selbst: "erledige ich selbst", auftrag: "erledige ich auf deinen Auftrag im Chat (nur Entwürfe, mit Rückgängig) – nicht ohne dich", tipp: "bereite ich vollständig vor – du bestätigst mit einem Tipp", du: "nur du (Außenwirkung oder Geschäftsentscheidung)", fehlt: "braucht zuerst eine Angabe von dir", nie: "nicht erlaubt (Richtlinie)" };
/* ab 2.39: Datenlücke = es fehlt eine Angabe des Gründers (kein Berechtigungsproblem) */
const KX_LUECKE = /fehlt|ohne (wert|inhalt|beleg)|kein(e|en)? (nächste|aktuelle)|unvollständig|leer\b|unbekannt|in der vergangenheit/i;
/* ab 2.39: Meetup-Bezug zum Bündeln mehrerer Aufgaben zu einer Maßnahme */
const KX_MEETUP_RE = /meetup|treffen|spieleabend|spielabend|raum|location|veranstaltung/i;
function kxFaehigkeiten() {
  const P = typeof POLICY !== "undefined" ? POLICY : {};
  const pick = (f) =>
    Object.entries(P)
      .filter(([, p]) => f(p))
      .map(([, p]) => p.n);
  return {
    selbst: pick((p) => p.lvl <= 1 && !p.never),
    tipp: pick((p) => p.lvl === 2),
    nie: pick((p) => p.lvl >= 3 || p.never),
  };
}

/* Maßnahmen aus allen Bereichen. Rückgabe sortiert, höchstens n (Standard 8). */
function kxMassnahmen(T = S, n = 8) {
  const t = today();
  const M = [];
  const add = (m) => {
    if (!m.titel) return;
    // gleiche Absicht nur einmal (vorhandene Aufgabe gewinnt, damit nichts doppelt entsteht)
    const d = M.find((x) => typeof sameIntent === "function" && sameIntent(x.titel, m.titel));
    if (d) {
      if (m.art === "vorhanden" && d.art !== "vorhanden") Object.assign(d, { art: "vorhanden", aufgabe: m.aufgabe });
      d.score = Math.max(d.score, m.score);
      return;
    }
    M.push(m);
  };
  const ph = kxPhase(T);
  // 1. Befunde der App (inkl. vorbereiteter Lösungen aus 2.37)
  const F = T === S && typeof findings === "function" ? findings() : [];
  for (const f of F.slice(0, 14)) {
    if (f.dupOf) continue;
    const P = typeof lsgPlan === "function" ? lsgPlan(f, T) : null;
    const vb = P && P.vb;
    const aussen = f.g === "studio" || /instagram|e-mail|veröffentlich|webseite|squarespace/i.test(f.action);
      // ab 2.40: „tipp“ nur mit tatsächlich vorbereiteter Lösung; sonst entscheidest du (vorher stand hier „tipp“ ohne Vorbereitung)
    const wer = vb && vb.apply ? "tipp" : vb && vb.fehlt ? "fehlt" : f.wait ? "fehlt" : KX_LUECKE.test(f.title) ? "fehlt" : "du";
    // ab 2.39: strategische Gewichtung nach Phase (vor dem Start: Startvorbereitung vor Reichweite)
    const mk = /instagram|beitr|reichweite|follower|registrier|einladung|marketing/i.test(f.title + " " + f.action);
    const phw = ph.id === "vor_start" ? (mk ? -12 : /app|start|veröffentlich/i.test(f.title) ? 10 : 0) : ph.id === "store" ? (/app|start|markteinführung|veröffentlich/i.test(f.title) ? 10 : 0) : 0;
    add({
      titel: f.title,
      warum: (f.why && f.why[0]) || f.action,
      basis: f.kind === "fakt" ? "Fakt" : "Annahme",
      art: f.g === "task" ? "vorhanden" : "neu",
      quelle: "Befund der App",
      wer,
      ki: vb && vb.apply ? vb.t : vb && vb.fehlt ? "Lösungsweg vorbereitet; es fehlt: " + vb.fehlt : f.wait ? "wartet: " + f.wait : "Lösungsweg und Optionen unter „Empfehlungen“",
      fid: f.id,
      score: 40 + phw + f.sev * 12 + (f.unlocks ? 8 : 0) + (f.klasse === "dringend" ? 10 : f.klasse === "langfristig" ? -10 : 0) + (f.lern ? f.lern.delta : 0),
    });
  }
  // 2. Vorhandene Aufgaben in Rangfolge (Frist, Priorität, Abhängigkeit, Zielbezug)
  // ab 2.39: mehrere Meetup-Aufgaben = eine Maßnahme (gemeinsames Ziel: das nächste Meetup), Einzelaufgaben bleiben erhalten
  const TR = typeof taskRank === "function" ? taskRank(T) : [];
  const mt = TR.filter((r) => KX_MEETUP_RE.test(r.x.title + " " + (r.x.area || "")));
  if (mt.length >= 2) {
    const ziel = T.meetup && T.meetup.date && T.meetup.date >= t ? "Meetup am " + fmt(T.meetup.date) + (T.meetup.place ? " in " + T.meetup.place : "") : "nächstes Meetup";
    add({ titel: ziel.charAt(0).toUpperCase() + ziel.slice(1) + " vorbereiten (" + mt.length + " Aufgaben gebündelt)", warum: "Zusammengehörig: " + mt.slice(0, 4).map((r) => "„" + str(r.x.title, 40) + "“").join(", ") + (mt.length > 4 ? " und " + (mt.length - 4) + " weitere" : "") + ". Wichtigste zuerst: " + mt[0].why.slice(0, 2).join(", ") + ".", basis: "Fakt", art: "vorhanden", quelle: "Aufgaben (gebündelt)", wer: "du", ki: "Reihenfolge und Fristen plane ich; Ankündigungs-Entwürfe lege ich an, sobald Datum und Ort bestätigt sind", aufgabe: mt[0].x.id, aufgaben: mt.map((r) => r.x.id), score: 20 + Math.min(60, Math.max(...mt.map((r) => r.sc)) / 2) + 6 });
  }
  const gebuendelt = mt.length >= 2 ? new Set(mt.map((r) => r.x.id)) : new Set();
  // ab 2.39: Aufgaben, die ein Aufgaben-Hinweis schon nennt (überfällig, wichtig ohne Frist), nicht ein zweites Mal aufführen
  const fids = new Set(M.map((m) => m.fid));
  for (const x of lsgOpen(T)) if ((fids.has("t-od") && x.due && x.due < t) || (fids.has("t-hn") && x.prio === "hoch" && !x.due)) gebuendelt.add(x.id);
  for (const r of TR.filter((r) => !gebuendelt.has(r.x.id)).slice(0, 6))
      add({ titel: r.x.title, warum: r.why.slice(0, 3).join(", "), basis: "Fakt", art: "vorhanden", quelle: "Aufgabe", wer: r.blocked ? "fehlt" : "du", ki: r.blocked ? "wartet auf eine vorherige Aufgabe" : "Frist und Reihenfolge plane ich; die Aufgabe selbst erledigst du", aufgabe: r.x.id, score: 20 + Math.min(60, r.sc / 2) });
  // 3. Neu abgeleitet aus dem Zusammenhang (nur mit Beleg)
  if (ph.id === "vor_start") {
    const posts = T.studio && typeof livePosts === "function" ? livePosts(T).filter((p) => !p.demo && p.date && p.date >= t && p.date <= addDays(t, 21)) : [];
    if (!posts.length)
      add({ titel: "Startkommunikation für die Kunden-App vorbereiten (Instagram-Entwürfe)", warum: "Phase: " + ph.name + ". In den nächsten 3 Wochen ist nichts geplant; Entwürfe vorab sparen Zeit zum Start. Kein Starttermin wird erfunden – die Entwürfe nennen keinen Termin.", basis: "Empfehlung", art: "neu", quelle: "Phase + Instagram-Planung", wer: "auftrag", ki: "Entwürfe lege ich auf deinen Auftrag im Chat an (nur Entwürfe, Freigabe und Veröffentlichung nur durch dich)", score: 46 });
    add({ titel: "Startvorbereitung vor Marketing priorisieren", warum: "Vor der Veröffentlichung sind fehlende Registrierungen kein Marketingproblem; Einladungsrunden warten auf den Start.", basis: "Empfehlung", art: "neu", quelle: "Phasenlogik", wer: "selbst", ki: "Empfehlungen zu Einladungsrunden stelle ich bis zum Start automatisch zurück", score: 30 });
  }
  // ab 2.39: Veröffentlichungsreife der neuen Kunden-App ist vor dem Start die strategisch wichtigste Frage
  if (ph.id === "store") {
    const R = kxStartreife(T),
      ort = ph.region ? ph.region.ort : "der Startregion";
    add({ titel: "Öffentliche Markteinführung in " + ort + " vorbereiten", warum: "Die App ist technisch im Store, die Markteinführung ist nicht bestätigt. Ohne sie gibt es keine echten Nutzer, Einladungen und Meetups mit App-Nutzern. " + (R.offen.length ? "Offen: " + R.offen.join(", ") + "." : "") + (R.belegt.length ? " Bestätigt: " + R.belegt.join(", ") + "." : ""), basis: "Fakt", art: "neu", quelle: "Phase (App-Stand mit Belegen) + Gedächtnis", wer: "fehlt", ki: "Prüfliste, Startkommunikation und Plan für die ersten Nutzer bereite ich vor; den Termin entscheidest nur du", score: 84 });
  }
  if (ph.id === "vor_start" || ph.id === "unbekannt") {
    const R = kxStartreife(T);
    add({ titel: "Veröffentlichungsreife der Kunden-App klären", warum: "Vor dem Start hängt alles Weitere (Einladungen, Marketing, Meetups mit App-Nutzern) an der Veröffentlichung. " + (R.offen.length ? "Offen: " + R.offen.join(", ") + "." : "Alle bekannten Punkte sind bestätigt.") + (R.belegt.length ? " Bestätigt: " + R.belegt.join(", ") + "." : ""), basis: R.belegt.length ? "Fakt" : "Annahme", art: "neu", quelle: "Phase + Gedächtnis + Agent", wer: R.offen.length ? "fehlt" : "du", ki: "Prüfliste vorbereitet; Starttermin, App-Store-Freigabe und Anmeldeweg entscheidest bzw. kennst nur du – nichts davon wird erfunden", score: ph.id === "vor_start" ? 82 : 50 });
  }
  if (ph.id === "unbekannt") add({ titel: "Stand der Kunden-App bestätigen (veröffentlicht oder nicht)", warum: "Ohne diese Angabe kann ich Registrierungen, Einladungen und Marketing nicht richtig einordnen.", basis: "Fakt", art: "neu", quelle: "Phasenlogik", wer: "fehlt", ki: "Danach ordne ich alle Empfehlungen der Phase zu", score: 55 });
  // Meetup mit Datum, aber ohne belegte Durchführung bzw. Ort: nicht als stattfindend behandeln
  const u = T.meetup || {};
  if (u.date && u.date < t && !ph.meetupsBelegt && !M.some((m) => m.fid === "mt-past")) add({ titel: "Meetup vom " + fmt(u.date) + ": Durchführung bestätigen oder austragen", warum: "Ein eingetragenes Datum belegt nicht, dass das Meetup stattgefunden hat. Ohne Beleg bereite ich keinen Rückblick vor.", basis: "Fakt", art: "neu", quelle: "Meetup-Karte", wer: "fehlt", ki: "Rückblick-Entwürfe erst nach deiner Bestätigung", score: 44 });
  // Agent-Eingang: nur Anzahl und Art, keine Inhalte
  const AI = typeof AGENT !== "undefined" && AGENT && Array.isArray(AGENT.items) ? AGENT.items.filter((i) => i.status === "offen") : [];
  const web = AI.filter((i) => /^Sicherheit der Webseite/.test(i.titel || ""));
  if (web.length) add({ titel: "Sicherheitseinstellungen der Webseite umsetzen", warum: pl(web.length, "Hinweis", "Hinweise") + " des Hintergrund-Agenten zur Webseite.", basis: "Fakt", art: "neu", quelle: "Agent-Eingang", wer: "du", ki: "Lösung je nach Anbieter vorbereitet (Agent-Eingang); Änderungen an der Webseite machst nur du", score: 34 });
  const fe = typeof belegOffen === "function" ? belegOffen(T).length : 0;
  if (fe) add({ titel: pl(fe, "Finanz-Entwurf", "Finanz-Entwürfe") + " vervollständigen", warum: "Betrag, Datum und Status stehen nur im Beleg; ohne sie fehlen Ausgaben in der Finanzübersicht.", basis: "Fakt", art: "neu", quelle: "Belege aus E-Mail-Kopfzeilen", wer: "fehlt", ki: "Zusammengehörige Belege und mögliche Doppelungen markiere ich", score: 30 + Math.min(10, fe * 2) });
  // ab 2.39: gleiche Ursache = eine Maßnahme. Unbelegtes vergangenes Meetup (Ursache) und Rückblick-Entwurf ohne Beleg (Folge)
  const mp = M.find((m) => m.fid === "mt-past"),
    rb = M.find((m) => m.fid === "kx-rb");
  if (mp && u.date && !ph.meetupsBelegt) {
    mp.titel = "Meetup vom " + fmt(u.date) + ": Durchführung bestätigen oder austragen";
    mp.warum = "Ein eingetragenes Datum belegt nicht, dass das Meetup stattgefunden hat. Ohne Beleg bereite ich keinen Rückblick vor.";
  }
  if (mp && rb) {
    mp.titel = "Meetup vom " + fmt(u.date) + ": Durchführung bestätigen oder austragen";
    mp.warum = "Ursache: Ein eingetragenes Datum belegt nicht, dass das Meetup stattgefunden hat. Folge: Der Rückblick-Entwurf darf ohne Beleg nicht erscheinen – archivieren ist vorbereitet.";
    mp.score = Math.max(mp.score, rb.score) + 4;
    mp.ki = "Rückblick-Entwurf ist markiert und das Archivieren vorbereitet; Durchführung kennst nur du";
    M.splice(M.indexOf(rb), 1);
  }
  // 4. Lernen: abgelehnte bzw. mehrfach zurückgestellte Maßnahmen nach hinten (nicht verwerfen)
  return M.sort((a, c) => c.score - a.score).slice(0, n);
}

/* Text für das Modell (Datenlage). Grundlage in Worten statt [Fakt]-Klammern; die App kennzeichnet beim Anzeigen. */
function kxText(T = S, n = 8) {
  const ph = kxPhase(T);
  const L = ["UNTERNEHMENSPHASE: " + ph.name + (ph.belege.length ? " – belegt durch: " + ph.belege.join("; ") : "") + (ph.unbekannt.length ? ". Unbekannt: " + ph.unbekannt.join(", ") : "") + "." + ((ph.widerspruch || []).length ? " Widersprüche: " + ph.widerspruch.join(" ") : "")];
  if (ph.region) L.push("[Fakt] Ausgangsregion: " + ph.region.ort + " (Quelle: " + ph.region.quellen.join(", ") + "). Erst dort erfolgreich werden, dann weitere Städte.");
  for (const r of ph.regeln || []) L.push("[Hinweis] " + r);
  const ms = kxMeetupStatus(T);
  L.push("[Fakt] Meetup-Status: " + ms.n + (ms.date ? " (Termin " + fmt(ms.date) + (ms.place ? ", " + ms.place : "") + ")" : "") + ". Das Datum eines Instagram-Beitrags ist nicht der Meetup-Termin; ein Entwurf über ein Treffen belegt nicht, dass es stattgefunden hat.");
  const mk = typeof meetupKonflikt === "function" ? meetupKonflikt(T) : null;
  if (mk) L.push("[Hinweis] " + mk.title + " (" + mk.detail + ") Den Termin NICHT als feststehend darstellen; welche Angabe gilt, entscheidet der Gründer.");
  L.push("", "MASSNAHMEN (bereichsübergreifend, Rangfolge der App; „vorhanden“ = bestehende Aufgabe, „neu“ = aus dem Zusammenhang abgeleitet):");
  kxMassnahmen(T, n).forEach((m, i) => L.push("[" + (m.basis === "Fakt" ? "Fakt" : m.basis === "Annahme" ? "Annahme" : "Empfehlung") + "] " + (i + 1) + ". " + m.titel + " (" + m.art + "; Quelle: " + m.quelle + ") – Warum: " + m.warum + " – Wer: " + KX_WER[m.wer] + ". Was ich tue: " + m.ki));
  if (typeof kxSchwerpunkte === "function") {
    L.push("", "HANDLUNGSSCHWERPUNKTE (die App bündelt zusammengehörige Punkte; Rangfolge nach Phase, Dringlichkeit, Abhängigkeiten, Umfang, Erfahrung):");
    kxSchwerpunkte(T, 5).liste.forEach((h, i) => L.push(i + 1 + ". " + h.titel + " – " + h.gruende.slice(0, 3).join("; ") + " – umfasst " + h.teile.map((p) => str(p.m.titel, 50)).slice(0, 4).join(" | ")));
  }
  const Fa = kxFaehigkeiten();
  L.push("", "EIGENE FÄHIGKEITEN (aus der Richtlinie des Gründers):", "[Fakt] Selbstständig (ohne Rückfrage, mit Rückgängig-Punkt): " + Fa.selbst.slice(0, 8).join("; ") + ".", "[Fakt] Vorbereitet, mit einem Tipp von dir: " + Fa.tipp.filter((x) => /Lösung|Aufgaben|Maßnahme|Gedächtnis|Entwürfe|freigeben/i.test(x)).slice(0, 6).join("; ") + ".", "[Fakt] Nie (dauerhaft untersagt): " + Fa.nie.slice(0, 8).join("; ") + ".");
  return L.join("\n");
}

/* Blöcke für den lokalen Assistenten (ohne Sprachmodell) und für die Startseite */
function kxBloecke(T = S, n = 5) {
  // ab 2.40: Handlungsschwerpunkte statt Einzelbefunde (js/strategie.js)
  if (typeof spBloecke === "function") return spBloecke(T, n);
  const ph = kxPhase(T);
  const B = [{ k: "h", t: "Lage: " + ph.name }];
  B.push({ k: ph.id === "unbekannt" ? "hinweis" : "fakt", t: ph.belege.length ? "Belegt: " + ph.belege.join("; ").replace(/\.?$/, ".") : "Keine bestätigten Angaben zur Phase." });
  if (ph.unbekannt.length) B.push({ k: "hinweis", t: "Unbekannt: " + ph.unbekannt.join(", ") + "." });
  for (const w of ph.widerspruch || []) B.push({ k: "hinweis", t: "Widerspruch: " + w });
  B.push({ k: "h", t: "Die " + n + " wichtigsten Maßnahmen" });
  const M = kxMassnahmen(T, n);
  M.forEach((m, i) => B.push({ k: m.basis === "Fakt" ? "fakt" : m.basis === "Annahme" ? "annahme" : "empfehlung", t: i + 1 + ". " + m.titel + " – " + m.warum + " (" + (m.art === "vorhanden" ? "vorhandene Aufgabe" : "neu abgeleitet") + "; " + KX_WER[m.wer] + ")" }));
  if (M.length < n) B.push({ k: "hinweis", t: "Mehr belegbare Maßnahmen gibt es derzeit nicht – ich erfinde keine. Je mehr bestätigte Angaben (Ziele, Kennzahlen, Planung), desto genauer die Ableitung." });
  B.push({ k: "h", t: "Was ich selbst erledigen kann" });
  const selbst = M.filter((m) => m.wer === "selbst"),
    tipp = M.filter((m) => m.wer === "tipp");
  B.push({ k: "fakt", t: selbst.length ? "Vollständig selbst: " + selbst.map((m) => "„" + m.titel + "“").join(", ") + "." : "Keine der Maßnahmen kann ich vollständig ohne dich erledigen." });
  const auf = M.filter((m) => m.wer === "auftrag");
  if (auf.length) B.push({ k: "fakt", t: "Auf deinen Auftrag im Chat (nicht ohne dich): " + auf.map((m) => "„" + m.titel + "“").join(", ") + "." });
  if (tipp.length) B.push({ k: "fakt", t: "Vollständig vorbereitet, du bestätigst mit einem Tipp: " + tipp.map((m) => "„" + m.titel + "“").join(", ") + "." });
  B.push({ k: "hinweis", t: "Nie selbst: E-Mails senden, Instagram veröffentlichen, Zahlungen, Verträge, externe Konten oder Webseite ändern." });
  return B;
}

/* Erkennung der Frage („die fünf wichtigsten Maßnahmen“, „was kannst du selbst erledigen“) und gewünschte Anzahl */
const KX_FRAGE_RE = /((wichtigst|größt|dringendst|top)\w*\s+(\d+|zwei|drei|vier|fünf|sechs|sieben|acht|zehn)?\s*(maßnahm|massnahm|hebel|prioritä|baustell|handlungsfeld|handlungsschwerpunkt|schwerpunkt|schritte\b|themen\b)|(welche|was)\b.{0,50}\b(kannst|könntest|wirst) du\b.{0,40}\b(selbst|alleine?|eigenständig|selbstständig|ohne mich|für mich erledigen|übernehmen))/i;
const KX_ZAHL = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, zehn: 10 };
function kxAnzahl(text) {
  const m = String(text || "").match(/\b(\d{1,2}|zwei|drei|vier|fünf|sechs|sieben|acht|zehn)\s+(wichtigst|größt|dringendst|top|maßnahm|massnahm)/i) || String(text || "").match(/(wichtigst|größt|top)\w*\s+(\d{1,2}|zwei|drei|vier|fünf|sechs|sieben|acht|zehn)/i);
  const w = m ? (/^\d/.test(m[1]) ? m[1] : /^\d/.test(m[2] || "") ? m[2] : KX_ZAHL[(m[1] || "").toLowerCase()] || KX_ZAHL[(m[2] || "").toLowerCase()]) : 5;
  return Math.max(3, Math.min(10, Number(w) || 5));
}

/* Bereichsübergreifende Hinweise mit vorbereiteter Lösung (Markenprofil ↔ Unternehmensprofil, Anmeldeweg ↔ Phase) */
function kxFindings(add, T = S) {
  const b = T.studio && T.studio.brand;
  if (!b) return;
  // ab 2.39: Rückblick-Entwürfe ohne Beleg der Durchführung
  const rb = typeof laufRueckblickUnbelegt === "function" ? (T.studio.posts || []).filter(laufRueckblickUnbelegt) : [];
  if (rb.length) {
    const ms = kxMeetupStatus(T);
    add("kx-rb", "studio", 2, "fakt", pl(rb.length, "Rückblick-Entwurf ohne Beleg", "Rückblick-Entwürfe ohne Beleg"), "Archivieren oder erst nach bestätigter Durchführung freigeben." + (ms.id === "geplant" ? " Für das Meetup am " + fmt(ms.date) + " ist eine Ankündigung sinnvoller." : ""), ["Entwurf: " + rb.slice(0, 2).map((p) => "„" + str(p.title, 40) + "“").join(", ") + ".", "Meetup-Status: " + ms.n + ".", "Ein Entwurf über ein Treffen ist kein Beleg, dass es stattgefunden hat."], "studio");
  }
  if (!String(b.region || "").trim()) {
    const r = kxRegion(T);
    if (r) add("kx-region", "studio", 1, "fakt", "Region im Instagram-Markenprofil fehlt", "Ergänze „" + r.ort + "“ als Region – so steht es in deinem bestätigten Wissen.", ["Markenprofil: keine Region eingetragen.", "Quelle für „" + r.ort + "“: " + r.quellen.join(", ") + "."], "studio");
  }
  const app = typeof kundenAppLive === "function" ? kundenAppLive() : null;
  // ab 2.46: die Rückfrage zum Anmeldeweg steht genau einmal unter „Entscheidungen für dich“ (decisionsList) – hier kein zweiter Hinweis
  if (false)
    add("kx-signup", "studio", 1, "annahme", "Anmeldeweg im Markenprofil prüfen", "Lege fest, welcher Anmeldeweg ab der Veröffentlichung der Kunden-App gilt.", ["Markenprofil: „" + str(b.signup, 80) + "“.", "Die Kunden-App ist laut bestätigtem Gedächtnis noch nicht veröffentlicht.", "Bis dahin fordern Entwürfe nicht zur Registrierung auf."], "studio");
}
/* Vorbereitete Lösungen für diese Hinweise (aufgerufen aus lsgVorbereitet) */
function kxVorbereitet(f, T = S) {
  if (f.id === "kx-region") {
    const r = kxRegion(T);
    if (!r) return null;
    return { t: "Region „" + r.ort + "“ im Markenprofil eintragen (Quelle: " + r.quellen[0] + ").", label: "Region übernehmen", apply: (T2) => (T2.studio && T2.studio.brand && !String(T2.studio.brand.region || "").trim() ? ((T2.studio.brand.region = r.ort), touch(T2.studio.brand), 1) : 0) };
  }
  if (f.id === "kx-rb") {
    const ids = (T.studio.posts || []).filter((p) => typeof laufRueckblickUnbelegt === "function" && laufRueckblickUnbelegt(p) && p.status === "entwurf").map((p) => p.id);
    if (!ids.length) return { fehlt: "Ob das Meetup stattgefunden hat (Teilnehmerzahl oder kurze Bestätigung im Gedächtnis) – dann bleibt der Rückblick gültig." };
    const ms = kxMeetupStatus(T);
    return {
      t: pl(ids.length, "unbelegter Rückblick-Entwurf wird", "unbelegte Rückblick-Entwürfe werden") + " archiviert (Status „abgelehnt“, Inhalt bleibt erhalten)." + (ms.id === "geplant" ? " Die Ankündigung für das Meetup am " + fmt(ms.date) + " legt die App automatisch als Entwurf an." : " Sobald du die Durchführung bestätigst, kannst du ihn wiederherstellen."),
      label: "Unbelegte Rückblicke archivieren",
      apply: (T2) =>
        ids.reduce((n, id) => {
          const q = (T2.studio.posts || []).find((y) => y.id === id);
          if (!q || q.status !== "entwurf") return n;
          q.status = "abgelehnt";
          q.archiv = "Rückblick ohne Beleg der Durchführung – archiviert (wiederherstellbar)";
          touch(q);
          return n + 1;
        }, 0),
    };
  }
  if (f.id === "kx-signup") return { fehlt: "Der gültige Anmeldeweg der neuen Kunden-App ab ihrer Veröffentlichung – nur du kennst ihn." };
  return null;
}

/* ab 2.38: Strukturierter Arbeitsauftrag für Claude oder ChatGPT (Lage, Problem, Ziel, Fakten, bereits Geprüftes, Fehlendes,
   gewünschtes Ergebnis, Sicherheits- und Kostengrenzen). Es gibt KEINE automatische Verbindung zu Claude oder ChatGPT:
   Der Auftrag wird kopiert und von dir eingefügt; die Antwort fügst du wieder ein. Nur bestätigte, nicht vertrauliche
   Einträge, keine E-Mail-Inhalte, keine Personendaten (Warnung bei E-Mail-Adressen/Telefonnummern bleibt). */
function kxAuftrag(thema = "", T = S) {
  const ph = kxPhase(T);
  const M = kxMassnahmen(T, 8);
  const q = String(thema || "").trim();
  const w = q
    .toLowerCase()
    .split(/[^a-zäöüß0-9]+/)
    .filter((x) => x.length > 3);
  const passt = (s) => !w.length || w.some((x) => String(s || "").toLowerCase().includes(x));
  const bez = M.filter((m) => passt(m.titel + " " + m.warum));
  const haupt = bez[0] || M[0] || null;
  const fakten = (T.memory || []).filter((m) => kxMemOk(m) && passt(m.title + " " + m.text)).slice(0, 8);
  const F = T === S && typeof findings === "function" ? findings().filter((f) => passt(f.title + " " + f.action + " " + (f.why || []).join(" "))) : [];
  const L = [];
  L.push("Du hilfst mir als Berater für mein Unternehmen „Vivalink“. Ich bin Gründer, arbeite allein, habe keine Programmierkenntnisse und ein kleines Budget.");
  L.push("Hinweis: Diesen Auftrag habe ich aus meiner Management-App kopiert. Es gibt keine automatische Verbindung – deine Antwort füge ich selbst wieder ein.");
  L.push("\n1. AUSGANGSLAGE\n- Phase: " + ph.name + (ph.belege.length ? " (Belege: " + ph.belege.join("; ") + ")" : "") + (ph.region ? "\n- Region: " + ph.region.ort : "") + "\n- Regeln dieser Phase: " + ph.regeln);
  L.push("\n2. PROBLEM ODER FRAGE\n- " + (q || (haupt ? haupt.titel : "Was sind die wichtigsten nächsten Schritte?")) + (haupt && (!q || bez.length) ? "\n- Warum wichtig: " + haupt.warum : ""));
  L.push("\n3. ZIEL\n- Eine umsetzbare Lösung, die ich allein und ohne zusätzliche Kosten (oder mit klar begründeten Kosten) umsetzen kann.");
  const fk = fakten.map((m) => "- " + m.title + ": " + String(m.text || "").slice(0, 300));
  const fb = F.filter((f) => f.kind === "fakt").slice(0, 4).map((f) => "- " + f.title + (f.why && f.why[0] ? " (" + f.why[0] + ")" : ""));
  L.push("\n4. BEKANNTE FAKTEN (von mir bestätigt oder aus Daten belegt)\n" + ([...fk, ...fb].join("\n") || "- keine bestätigten Fakten zu diesem Thema"));
  const gp = F.slice(0, 5).map((f) => "- " + f.title + ": " + (f.lsg ? f.lsg.label || "" : "") + (typeof lsgPlan === "function" && lsgPlan(f, T) && lsgPlan(f, T).vb && lsgPlan(f, T).vb.t ? " – vorbereitet: " + lsgPlan(f, T).vb.t : " – von der App geprüft"));
  L.push("\n5. BEREITS GEPRÜFT ODER VORBEREITET (durch die App)\n" + (gp.join("\n") || "- Regelprüfung der App ohne Befund zu diesem Thema"));
  const fe = [...ph.unbekannt.map((x) => "- unbekannt: " + x), ...M.filter((m) => m.wer === "fehlt" && passt(m.titel + " " + m.warum)).slice(0, 4).map((m) => "- " + m.titel + (m.ki ? " (" + m.ki + ")" : ""))];
  L.push("\n6. FEHLENDE INFORMATIONEN (nicht raten – als offen kennzeichnen oder bei mir nachfragen)\n" + (fe.join("\n") || "- keine bekannt"));
  L.push("\n7. GEWÜNSCHTES ERGEBNIS\n1. Kurzfazit (höchstens 3 Sätze)\n2. Lösungsweg in Schritten, je Schritt: wer (ich oder Werkzeug), Aufwand, Kosten\n3. Mindestens zwei Varianten mit Vor- und Nachteilen und deine Empfehlung\n4. Was du annimmst und was ich prüfen muss\n5. Rückfragen an mich");
  L.push("\n8. SICHERHEITS- UND KOSTENGRENZEN\n- Keine kostenpflichtigen Dienste ohne ausdrücklichen Hinweis auf Kosten und kostenlose Alternativen (vorhanden: ChatGPT Plus, Claude Pro, Cloudflare kostenlos, Instagram, Webseite).\n- Keine Zahlungen, keine Bankverbindung, keine automatischen Veröffentlichungen oder E-Mails.\n- Keine Änderungen an Kunden-App, Datenbank, Webseite, Domain oder DNS ohne meine Entscheidung.\n- Keine erfundenen Zahlen, Termine, Kundenstimmen oder Fakten; Annahmen als Annahme kennzeichnen.\n- Historische Formular-Anmeldungen sind keine Nutzer der neuen App.\n- Keine personenbezogenen Daten verarbeiten.");
  L.push("\n(Stand " + fmt(today()) + ")");
  return L.join("\n");
}

/* ab 2.38: Ist ein bestimmtes Meetup als durchgeführt belegt? Nur durch eine bestätigte Teilnehmerzahl ab dem Datum oder
   einen bestätigten Gedächtniseintrag („fand statt“, „Teilnehmer: 12“ …). Ein eingetragenes Datum genügt nie. */
function kxMeetupBelegt(datum, T = S) {
  if (!datum) return false;
  const m = (T.metrics || []).find((x) => x.key === "attend");
  const ok = m && (m.entries || []).some((e) => e && !e.deleted && e.status === "confirmed" && e.date >= datum && Number(e.value) > 0);
  if (ok) return true;
  const d1 = datum,
    d2 = typeof fmt === "function" ? fmt(datum) : datum;
  return (T.memory || []).some((x) => kxMemOk(x) && /(fand statt|stattgefunden|durchgeführt|teilgenommen|teilnehmer(innen)?:? \d)/i.test(x.title + " " + x.text) && ((x.date && x.date >= d1) || String(x.title + " " + x.text).includes(d2)));
}
/* ab 2.39: Meetup-Status – Beitragsdatum ≠ Meetup-Termin; ein Datum allein belegt keine Durchführung.
   geplant (Datum in der Zukunft mit Ort) · unvollstaendig (Zukunft ohne Ort) · abgesagt (bestätigter Eintrag) ·
   durchgefuehrt (Teilnehmerzahl oder bestätigter Eintrag) · unbelegt (Datum vorbei, ohne Beleg) · keins */
const KX_MT_STATUS = { geplant: "geplant", unvollstaendig: "geplant, Ort fehlt", abgesagt: "abgesagt", durchgefuehrt: "durchgeführt (belegt)", unbelegt: "Datum vorbei, Durchführung nicht belegt", keins: "kein Meetup eingetragen" };
function kxMeetupStatus(T = S) {
  const u = T.meetup || {},
    t = today();
  if (!u.date) return { id: "keins", n: KX_MT_STATUS.keins };
  const d2 = typeof fmt === "function" ? fmt(u.date) : u.date;
  const abg = (T.memory || []).some((x) => kxMemOk(x) && /(abgesagt|ausgefallen|verschoben)/i.test(x.title + " " + x.text) && /meetup|treffen|spieleabend/i.test(x.title + " " + x.text) && (String(x.title + " " + x.text).includes(d2) || (x.date && x.date >= u.date)));
  const id = abg ? "abgesagt" : u.date >= t ? (u.place ? "geplant" : "unvollstaendig") : kxMeetupBelegt(u.date, T) ? "durchgefuehrt" : "unbelegt";
  return { id, n: KX_MT_STATUS[id], date: u.date, place: u.place || "" };
}

/* ab 2.38: Handlungsaufforderung passend zur Phase – vor der Veröffentlichung der Kunden-App kein Registrierungs- oder
   Download-Aufruf über einen unbestätigten Weg, sondern der Hinweis auf die Webseite. */
const KX_CTA_APP_RE = /registrier|app ?store|download|herunterlad|in der app/i;
function kxCtaWeg(b) {
  const way = (b && signupOk(b) && b.signup) || "";
  const live = typeof kundenAppLive === "function" ? kundenAppLive() : null;
  if (way && (live === true || !KX_CTA_APP_RE.test(way))) return way;
  return b && b.website ? "Mehr Infos auf " + b.website : "";
}
