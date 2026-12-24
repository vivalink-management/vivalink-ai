/* ab 2.55: Vollständige Arbeitspakete und FERTIGE Arbeitsergebnisse aus vorhandenen Daten (Auftrag 2.55, Abschnitte 6, 7, 10).

   Grundsätze
   - Nur aus vorhandenen Daten (Markenprofil im Studio, bestätigtes Gedächtnis, Kennzahlen, Meetup-Karte, Aufgaben, Studio-
     Plan, Arbeitsgerüste des Hintergrund-Agenten). Nichts wird erfunden: Fehlendes steht als „[… fehlt]“ im Ergebnis und in
     der Liste „Fehlende Angaben“. Historische Zahlen der früheren Plattform (reg_hist, frühere Forms-Anmeldungen) bleiben
     strikt getrennt und zählen nie als Registrierungen, Interessenten oder Kunden der neuen App.
   - Entwürfe sind Entwürfe: Es wird nichts gespeichert, gesendet, veröffentlicht oder geändert (keine Fristen, Fakten,
     Finanzdaten oder Entscheidungen). Reine Berechnung beim Anzeigen – kein neues Datenfeld, SCHEMA unverändert.
   - Keine Dubletten: Ein Ergebnis gehört zu höchstens einem Arbeitspaket; was keinem Paket zugeordnet ist, steht einmal im
     Abschnitt „Fertige Arbeitsergebnisse“ des Paket-Fensters. Gerüste des Agenten werden übernommen, nicht doppelt gezeigt.
   - Rückfragen werden je Sachverhalt gebündelt (eine Frage je Sachverhalt, nie dieselbe Angabe zweimal); verschiedene
     Entscheidungen werden nie vermischt – jede bleibt einzeln.
   - „Verbleibende Schritte für dich“ zählt je Paket, was ein Mensch noch tun muss (Übernehmen, Angaben, Entscheidung,
     Außenwirkung, Bewertung) – die Zahl misst, wie fertig die vorbereitete Arbeit ist. */

const ER_NAME = { marketingplan: "Marketingplan-Entwurf", meetup: "Meetup-Vorbereitung", zielgruppe: "Zielgruppen- und Standortanalyse", datenqualitaet: "Datenqualitätsbericht", entscheidung: "Entscheidungsvorlage", erfolg: "Erfolgskontrolle der Maßnahmen", wissen: "Wissensorganisation", aufgaben: "Aufgabenorganisation", recherche: "Rechercheauswertung" };
const ER_FEHLT = (x) => "[" + x + " fehlt]";
const ER_KZ = { reg_week: "Neue Registrierungen pro Woche (neue App)", reg_total: "Registrierungen gesamt (neue App)", signups: "Meetup-Anmeldungen", attend: "Meetup-Teilnahme", ig_fol: "Instagram-Follower", ig_reach: "Instagram-Reichweite", web: "Website-Besucher", active_users: "Aktive Nutzer (30 Tage)", customers: "Kunden (zahlend)" };
const erWochentag = (d) => new Date(d + "T12:00").toLocaleDateString("de-DE", { weekday: "long" });
const erTage = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / 864e5);
function erMarke(T = S) {
  const b = (T.studio && T.studio.brand) || (typeof BRAND_DEFAULT !== "undefined" ? BRAND_DEFAULT : {});
  const reg = b.region || (typeof kxRegion === "function" ? (kxRegion(T) || {}).ort || "" : "");
  return { b, region: reg, anmeldung: b.signup && b.signupStatus !== "offen" ? b.signup : "" };
}
function erKennzahl(k, T = S) {
  const m = (T.metrics || []).find((x) => x.key === k);
  const c = m && cur(m);
  return { k, name: ER_KZ[k] || (m && m.name) || k, wert: c ? c.value : null, stand: c ? c.date : null, ziel: m && m.goal !== "" && m.goal != null && Number(m.goal) > 0 ? Number(m.goal) : null, schaetzung: !!(c && c.status === "estimate") };
}
const erKzText = (z) => z.name + ": " + (z.wert == null ? "kein Wert (unbekannt, nicht 0)" : num(z.wert) + " (Stand " + fmt(z.stand) + (z.schaetzung ? ", Schätzung" : "") + ")") + (z.ziel ? " · Ziel " + num(z.ziel) : " · Ziel fehlt");
/* Agent-Gerüste (Agent 1.18.0): aus der Auftragsübersicht (tagesaktuell) oder dem Vorbericht */
function erGerueste() {
  const a = typeof AUF !== "undefined" && AUF.daten && AUF.daten.gerueste;
  if (a) return { ...a, quelle: "Auftragsübersicht" };
  const v = typeof VB !== "undefined" && VB.v && VB.v.gerueste;
  return v ? { ...v, quelle: "Wochen-Vorbericht" } : null;
}

/* ---------- Marketingplan-Entwurf (Kanäle, Wochenplan, Inhalte, Messgrößen) ---------- */
function erMarketingBedarf(T = S, t = today()) {
  if (!T.studio) return null;
  const P = livePosts(T).filter((p) => !p.demo && p.date && p.date >= t && p.date <= addDays(t, 13) && p.status !== "abgelehnt");
  const ziel = Math.max(1, Number(T.studio.settings && T.studio.settings.perWeek) || 3);
  return P.length < 2 * ziel ? { geplant: P.length, ziel2: 2 * ziel, posts: P } : null;
}
/* ab 2.56: Prüfkriterium aus dem Ausgangswert (relativ, Richtwert) – nie aus erfundenen Zahlen */
const ER_PRUEF_PROZENT = 10;
function erSchwelle(z) {
  if (z.wert == null) return null;
  // Berechne die Schwelle exakt als ganzzahligen Wert, um Rundungsfehler zu vermeiden
  const prozent = 100 + ER_PRUEF_PROZENT;
  const schwelleProzent = Math.ceil((z.wert * prozent) / 100);
  return Math.max(z.wert + 1, schwelleProzent);
}
/* ab 2.56: Text-Entwurf je freiem Termin – nur aus bestätigten Angaben des Markenprofils und der Meetup-Karte */
function erBeitragsText(x, b, u, anmeldung) {
  const name = b.name || "Vivalink";
  const teile = String(b.concept || "").split(/;\s*/).filter(Boolean);
  const ort = u.place ? "in/bei " + u.place : ER_FEHLT("Ort");
  const zeit = u.time ? u.time + " Uhr" : ER_FEHLT("Uhrzeit");
  let kern;
  if (x.art === "ank") kern = "Am " + erWochentag(u.date) + ", " + fmt(u.date) + " treffen wir uns " + ort + " – " + zeit + "." + (teile.length ? " " + teile.slice(0, 2).join(", ") + "." : "");
  else if (x.art === "eri") kern = "Bald ist es so weit: unser Meetup am " + erWochentag(u.date) + ", " + fmt(u.date) + " " + ort + "." + (teile[0] ? " " + teile[0] + "." : "");
  else if (x.art === "rue") kern = "Danke an alle, die am " + fmt(u.date) + " dabei waren! " + ER_FEHLT("ein Satz zum Abend – nur echte Eindrücke");
  else if (x.art === "konzept") kern = name + ": " + x.wert + ".";
  else if (x.art === "zielgruppe") kern = name + " ist für " + x.wert.replace(/^./, (c) => c.toLowerCase()) + "." + (teile[0] ? " " + teile[0] + "." : "");
  else kern = name + (teile.length ? ": " + teile.slice(0, 2).join(", ") + "." : " " + ER_FEHLT("Aussage aus dem Markenprofil"));
  const cta = anmeldung ? "Jetzt anmelden: " + anmeldung : ER_FEHLT("Anmeldeweg");
  return "„" + kern + " " + cta + (b.website ? " · Mehr auf " + b.website : "") + "“";
}
function erMarketingplan(T = S, t = today()) {
  const bed = erMarketingBedarf(T, t);
  if (!bed) return null;
  const { b, region, anmeldung } = erMarke(T);
  const u = T.meetup || {};
  const st = T.studio.settings || {};
  const tage = Array.isArray(st.days) && st.days.length ? st.days : [1, 3, 5];
  const fehlt = [];
  if (!b.handle) fehlt.push("Instagram-Kontoname");
  if (!region) fehlt.push("Region bzw. Stadt");
  if (!anmeldung) fehlt.push("bestätigter Anmeldeweg für die neue App");
  if (!b.audience) fehlt.push("Zielgruppe");
  if (!st.time) fehlt.push("Uhrzeit für Beiträge");
  const Z = [];
  Z.push("MARKETINGPLAN-ENTWURF – 2 Wochen ab " + fmt(t) + " (Entwurf aus deinen Daten; nichts davon ist veröffentlicht oder geplant)");
  Z.push("Ziele (Markenprofil): " + ((b.goals || []).length ? b.goals.join("; ") : ER_FEHLT("Ziel")));
  Z.push("Zielgruppe: " + (b.audience || ER_FEHLT("Zielgruppe")) + " · Region: " + (region || ER_FEHLT("Region")));
  Z.push("Kanäle (nur vorhandene):");
  Z.push("- Instagram" + (b.handle ? " (@" + String(b.handle).replace(/^@/, "") + ")" : " " + ER_FEHLT("Kontoname")) + " – " + (st.perWeek || tage.length) + " Beiträge je Woche laut deiner Studio-Einstellung");
  if (b.website) Z.push("- Webseite " + b.website + " – Verweis in jedem Beitrag" + (anmeldung ? "" : " (Anmeldeweg für die neue App noch offen)"));
  if (u.date && u.date >= t) Z.push("- Meetup am " + fmt(u.date) + " – Anlass für Ankündigung, Erinnerung und Rückblick");
  // Wochenplan: Studio-Tage der nächsten 14 Tage; belegte Termine bleiben, freie bekommen ein Thema aus vorhandenen Daten.
  // ab 2.56: Hat der Hintergrund-Agent HEUTE (bei ausgeschalteten Geräten) ein Raster vorbereitet, übernimmt die App dessen
  // Termine, statt sie neu zu berechnen; ein älteres Raster gilt als veraltet und wird nicht übernommen.
  const G = erGerueste();
  const raster = G && G.marketingRaster && G.tag === t ? G.marketingRaster : null;
  const konzept = String(b.concept || "").split(/;\s*/).filter(Boolean);
  const themen = [...konzept.map((k) => ({ t: "Was Vivalink besonders macht: " + k, art: "konzept", wert: k })), ...(b.audience ? [{ t: "Für wen Vivalink ist: " + b.audience, art: "zielgruppe", wert: b.audience }] : []), ...(b.goals || []).map((g) => ({ t: "Ziel „" + g + "“ unterstützen (Aufruf am Ende)", art: "ziel", wert: g }))];
  let ti = 0;
  const plan = [];
  const mtBenutzt = new Set(); // Ankündigung, Erinnerung, Rückblick je höchstens einmal
  const tageListe = raster ? raster.termine.map((x) => x.datum).filter((d) => d >= t && d <= addDays(t, 14)) : Array.from({ length: 14 }, (_, i) => addDays(t, i));
  for (const d of tageListe) {
    const wd = new Date(d + "T12:00").getDay();
    const vorhanden = bed.posts.filter((p) => p.date === d);
    if (vorhanden.length) {
      for (const p of vorhanden) plan.push({ d, t: "geplant (" + (p.status === "freigegeben" ? "freigegeben" : "Entwurf") + "): " + str(p.title, 70), frei: false });
      continue;
    }
    if (!raster && !tage.includes(wd)) continue;
    let thema = null,
      art = null,
      wert = "";
    if (u.date) {
      const bis = erTage(d, u.date);
      const mt = bis >= 5 && bis <= 9 ? "ank" : bis >= 1 && bis <= 3 ? "eri" : bis <= -1 && bis >= -3 ? "rue" : null;
      if (mt && !mtBenutzt.has(mt)) {
        mtBenutzt.add(mt);
        art = mt;
        thema = mt === "ank" ? "Meetup-Ankündigung für den " + fmt(u.date) + (u.place ? "" : " – Ort fehlt noch") : mt === "eri" ? "Erinnerung an das Meetup am " + fmt(u.date) : "Rückblick auf das Meetup am " + fmt(u.date) + " (nur mit echten Eindrücken)";
      }
    }
    if (!thema) {
      const th = themen.length ? themen[ti++ % themen.length] : null;
      thema = th ? th.t : "Thema " + ER_FEHLT("Markenprofil");
      art = th ? th.art : "leer";
      wert = th ? th.wert : "";
    }
    plan.push({ d, t: "frei – Vorschlag: " + thema, frei: true, art, wert, thema });
  }
  Z.push("Wochenplan:");
  for (const x of plan) Z.push("- " + erWochentag(x.d).slice(0, 2) + " " + fmt(x.d) + ": " + x.t);
  if (raster) Z.push("Termine: " + erAgentLabel(G.tag) + " (Raster „" + raster.regel + "“) – übernommen, nicht neu berechnet.");
  else if (G && G.marketingRaster) Z.push("Hinweis: Das Raster des Agenten vom " + fmt(G.tag) + " ist nicht von heute und wurde deshalb nicht übernommen (Termine aus deiner Studio-Einstellung).");
  // ab 2.56: fertiger Text-Entwurf je freiem Termin (Caption aus bestätigten Markenfakten, Aufruf, Zeitpunkt)
  const frei = plan.filter((x) => x.frei);
  if (frei.length) {
    Z.push("Beitragsentwürfe je freiem Termin (nur Entwürfe – freigeben und veröffentlichen nur du):");
    frei.forEach((x, i) => {
      Z.push(i + 1 + ". " + erWochentag(x.d) + ", " + fmt(x.d) + ", " + (st.time ? st.time + " Uhr (Studio-Einstellung)" : ER_FEHLT("Uhrzeit")) + " – " + x.thema);
      Z.push("   Text: " + erBeitragsText(x, b, u, anmeldung));
    });
  }
  Z.push("Inhalte: Entwürfe zu den freien Terminen erstellt die App im Studio nur aus bestätigten Fakten; freigeben und veröffentlichen nur du.");
  const M = ["ig_reach", "ig_fol", "reg_week", "signups"].map((k) => erKennzahl(k, T));
  Z.push("Messgrößen (Ausgangswerte):");
  for (const z of M) Z.push("- " + erKzText(z));
  Z.push("Prüfung am " + fmt(addDays(t, 14)) + ": Reichweite und Registrierungen gegenüber den Ausgangswerten – zeitlicher Zusammenhang, kein Ursachenbeweis.");
  Z.push("Prüfkriterien am " + fmt(addDays(t, 14)) + " (Prüfkriterium, kein Ursachenbeweis; Schwelle = Richtwert +" + ER_PRUEF_PROZENT + " % gegenüber dem Ausgangswert, Annahme):");
  for (const z of M) {
    const s = erSchwelle(z);
    Z.push("- " + z.name + ": " + (s == null ? ER_FEHLT("Ausgangswert") + " – Prüfung erst nach dem ersten eingetragenen Wert möglich" : "mindestens " + num(s) + " (Ausgangswert " + num(z.wert) + " vom " + fmt(z.stand) + ")"));
  }
  if (G && G.marketingRaster && raster) Z.push("Abgleich: Der Hintergrund-Agent hat am " + fmt(G.tag) + " bei ausgeschalteten Geräten dasselbe Raster vorbereitet (" + G.marketingRaster.termine.length + " Termine) – hier übernommen, nicht doppelt.");
  const erf = erErfahrungFuer("marketing", T);
  if (erf) Z.push(erf);
  if (fehlt.length) Z.push("Fehlende Angaben: " + fehlt.join(", ") + ".");
  return { id: "er-marketingplan", art: "marketingplan", titel: ER_NAME.marketingplan, text: Z.join("\n"), fehlt, frei: frei.length, plan, agent: !!raster, agentAm: raster ? G.tag : null, rueck: fehlt.filter((f) => f !== "Zielgruppe" && f !== "Uhrzeit für Beiträge").map((f) => ["marke", f]) };
}

/* ---------- Meetup-Vorbereitung (Checkliste, Einladungstext-Entwurf, Zeitplan rückwärts vom Datum) ---------- */
const ER_MEETUP_SCHRITTE = [
  [-14, "ort", "Ort festlegen"],
  [-10, "einladung", "Einladung verschicken (Entwurf unten)"],
  [-7, "ankuendigung", "Ankündigung im Studio einplanen"],
  [-2, "erinnerung", "Erinnerung an die Angemeldeten"],
  [-1, "liste", "Anmeldungen prüfen, Ablauf festlegen"],
  [1, "nachbereitung", "Teilnahme und Ergebnis eintragen, Rückblick-Entwurf"],
];
function erMeetup(T = S, t = today()) {
  const u = T.meetup || {};
  if (!u.date || u.date < t) return null;
  const { b, anmeldung } = erMarke(T);
  const su = erKennzahl("signups", T);
  const ziel = Number(u.goal) > 0 ? Number(u.goal) : null;
  const tage = erTage(t, u.date);
  const fehlt = [];
  if (!u.place) fehlt.push("Ort");
  if (!ziel) fehlt.push("Teilnehmerziel");
  if (!anmeldung) fehlt.push("Anmeldeweg");
  if (!u.time) fehlt.push("Uhrzeit");
  const ank = T.studio ? livePosts(T).filter((p) => !p.demo && p.status !== "abgelehnt" && /meetup|treffen/i.test(p.title || "") && p.date && p.date >= addDays(t, -14) && p.date <= u.date) : [];
  // ab 2.56: Zeitplan des Agenten (bei ausgeschalteten Geräten vorbereitet) übernehmen, wenn er dasselbe Meetup betrifft –
  // die Termine werden dann nicht neu berechnet; den Status ergänzt die App (nur sie kennt Ort und Studio-Beiträge)
  const G = erGerueste();
  const vomAgent = !!(G && G.meetupVorlauf && G.meetupVorlauf.datum === u.date && Array.isArray(G.meetupVorlauf.schritte) && G.meetupVorlauf.schritte.length);
  const eigeneText = Object.fromEntries(ER_MEETUP_SCHRITTE.map(([, k, s]) => [k, s]));
  const quelle = vomAgent ? G.meetupVorlauf.schritte.map((x) => ({ k: x.k, am: x.am, s: eigeneText[x.k] || x.t })) : ER_MEETUP_SCHRITTE.map(([d, k, s]) => ({ k, am: addDays(u.date, d), s }));
  const plan = quelle.map(({ k, am, s }) => {
    const erledigt = (k === "ort" && !!u.place) || (k === "ankuendigung" && ank.length > 0);
    const bekannt = k === "ort" || k === "ankuendigung"; // nur diese beiden sind in der App erfasst
    const status = erledigt ? "erledigt" : am < t ? (bekannt ? "überfällig – heute nachholen" : "Termin vorbei – in der App nicht erfasst; falls offen, heute nachholen") : am === t ? "heute" : "geplant";
    return { k, am, s, status };
  });
  const bisWann = (k) => {
    const x = plan.find((y) => y.k === k);
    return x ? " (Termin " + fmt(x.am) + ")" : "";
  };
  const Z = [];
  Z.push("MEETUP-VORBEREITUNG – Meetup am " + erWochentag(u.date) + ", " + fmt(u.date) + " (in " + pl(tage, "Tag", "Tagen") + ")");
  Z.push("Checkliste:");
  Z.push("- [" + "x" + "] Datum: " + fmt(u.date));
  Z.push("- [" + (u.place ? "x" : " ") + "] Ort: " + (u.place || ER_FEHLT("Ort")) + bisWann("ort"));
  Z.push("- [" + (ziel ? "x" : " ") + "] Teilnehmerziel: " + (ziel ? num(ziel) : ER_FEHLT("Ziel")));
  Z.push("- [" + (su.wert != null ? "x" : " ") + "] Anmeldungen erfasst: " + (su.wert == null ? "kein Wert (unbekannt, nicht 0)" : num(su.wert) + " (Stand " + fmt(su.stand) + ")" + (ziel ? " von " + num(ziel) : "")));
  Z.push("- [" + (ank.length ? "x" : " ") + "] Ankündigung im Studio: " + (ank.length ? ank.map((p) => fmt(p.date) + " " + str(p.title, 50) + " (" + p.status + ")").join("; ") : "noch keine") + bisWann("ankuendigung"));
  Z.push("- [ ] Einladung verschickt (in der App nicht erfasst – Entwurf unten)" + bisWann("einladung"));
  Z.push("- [ ] Erinnerung an die Angemeldeten (Entwurf unten)" + bisWann("erinnerung"));
  Z.push("- [ ] Rückblick und Teilnahme eintragen (Entwurf unten)" + bisWann("nachbereitung"));
  Z.push("Zeitplan (rückwärts vom " + fmt(u.date) + "):");
  for (const x of plan) Z.push("- " + fmt(x.am) + ": " + x.s + " – " + x.status);
  if (vomAgent) Z.push("Termine: " + erAgentLabel(G.tag) + " – übernommen, nicht neu berechnet; Status aus deinen Daten ergänzt.");
  const ort = u.place ? "in/bei " + u.place : ER_FEHLT("Ort");
  const zeit = u.time ? u.time + " Uhr" : ER_FEHLT("Uhrzeit");
  Z.push("Einladungstext (Entwurf, Du-Ansprache, nichts versendet):");
  Z.push("„Hallo! Am " + erWochentag(u.date) + ", " + fmt(u.date) + " treffen wir uns " + ort + " – " + zeit + ".");
  if (b.concept) Z.push("Bei " + (b.name || "Vivalink") + " geht es um " + String(b.concept).split(/;\s*/).slice(0, 3).join(", ").replace(/^./, (c) => c.toLowerCase()) + ".");
  Z.push("Anmeldung: " + (anmeldung || ER_FEHLT("Anmeldeweg")) + ". Wir freuen uns auf dich!“");
  // ab 2.56: Erinnerung und Rückblick als fertige Entwürfe (nichts versendet; Rückblick nur mit echten Angaben)
  Z.push("Erinnerungstext (Entwurf, " + (plan.find((x) => x.k === "erinnerung") ? "am " + fmt(plan.find((x) => x.k === "erinnerung").am) : "kurz vorher") + ", nichts versendet):");
  Z.push("„Kurze Erinnerung: Am " + erWochentag(u.date) + ", " + fmt(u.date) + " ist unser Meetup " + ort + " – " + zeit + ". Falls du doch nicht kannst, sag bitte kurz Bescheid. Bis bald!“");
  const at = (T.metrics || []).find((m) => m.key === "attend");
  const ac = at ? valid(at).filter((e) => e.date >= u.date).pop() : null;
  Z.push("Rückblick-Entwurf (nach dem Meetup, nur mit echten Eindrücken):");
  Z.push("„Danke an alle, die am " + fmt(u.date) + " dabei waren" + (ac ? " – " + pl(ac.value, "Person", "Personen") : " – " + ER_FEHLT("Teilnehmerzahl, nach dem Meetup eintragen")) + ". " + ER_FEHLT("ein Satz zum Abend") + " Nächstes Meetup: " + ER_FEHLT("Datum") + ". Anmeldung: " + (anmeldung || ER_FEHLT("Anmeldeweg")) + "“");
  // ab 2.56: Erfolgskontrolle – nur eingetragene Werte, nichts geschätzt
  Z.push("Erfolgskontrolle (Prüfkriterium, kein Ursachenbeweis):");
  Z.push("- Anmeldungen gegenüber Ziel: " + (su.wert != null && ziel ? num(su.wert) + " von " + num(ziel) + " (" + Math.round((su.wert / ziel) * 100) + " %, Stand " + fmt(su.stand) + ")" : su.wert == null ? ER_FEHLT("Anmeldezahl") : ER_FEHLT("Teilnehmerziel")));
  Z.push("- Teilnahmequote: " + (ac && su.wert ? num(ac.value) + " von " + num(su.wert) + " Angemeldeten (" + Math.round((ac.value / su.wert) * 100) + " %)" : ac && su.wert === 0 ? "keine Quote berechenbar (0 Anmeldungen eingetragen)" : ac ? ER_FEHLT("Anmeldezahl") : ER_FEHLT("Teilnahme – nach dem Meetup eintragen")));
  Z.push("- Prüftermine: Vorabprüfung am " + fmt(tage <= 2 ? t : addDays(u.date, -2)) + ", Wirkungsprüfung am " + fmt(addDays(u.date, 1)) + " – die App vergleicht die eingetragenen Werte selbst.");
  if (G && G.meetupVorlauf && G.meetupVorlauf.datum === u.date) Z.push("Abgleich: Der Hintergrund-Agent hat diesen Zeitplan am " + fmt(G.tag) + " auch bei ausgeschalteten Geräten vorbereitet – hier übernommen und mit deinen Angaben ergänzt, nicht doppelt.");
  else if (G && G.meetupVorlauf) Z.push("Hinweis: Der Agent kennt ein anderes Meetup-Datum (" + fmt(G.meetupVorlauf.datum) + ") – die Zusammenfassung wird beim nächsten Abgleich aktualisiert.");
  const erf = erErfahrungFuer("meetup", T);
  if (erf) Z.push(erf);
  if (fehlt.length) Z.push("Fehlende Angaben: " + fehlt.join(", ") + ".");
  return { id: "er-meetup", art: "meetup", titel: ER_NAME.meetup, text: Z.join("\n"), fehlt, plan, agent: vomAgent, agentAm: vomAgent ? G.tag : null, rueck: fehlt.filter((f) => f !== "Uhrzeit").map((f) => (f === "Anmeldeweg" ? ["marke", "bestätigter Anmeldeweg für die neue App"] : ["meetup", f])), rueckNeu: fehlt.includes("Uhrzeit") ? [["meetup", "Uhrzeit"]] : [] };
}

/* ---------- Zielgruppen- und Standortanalyse (nur vorhandene Daten, fehlende gekennzeichnet) ---------- */
const ER_ZG_RE = /(zielgruppe|alter|altersgruppe|region|stadt|standort|wohnort|kunden|nutzer|teilnehmer|community|interessen)/i;
function erZielgruppe(T = S, t = today()) {
  const { b, region } = erMarke(T);
  const mem = (typeof memLive === "function" ? memLive(T) : []).filter((m) => m.status === "confirmed" && !m.private && ER_ZG_RE.test((m.title || "") + " " + (m.text || ""))).slice(0, 4);
  const Z = [];
  const fehlt = [];
  Z.push("ZIELGRUPPEN- UND STANDORTANALYSE (nur aus vorhandenen Daten, Stand " + fmt(t) + ")");
  Z.push("Bestätigt bzw. von dir angegeben:");
  Z.push("- Zielgruppe (Markenprofil): " + (b.audience || ER_FEHLT("Zielgruppe")));
  Z.push("- Region: " + (region || ER_FEHLT("Region")) + (b.region ? " (Markenprofil)" : region ? " (aus bestätigtem Wissen abgeleitet)" : ""));
  if (b.concept) Z.push("- Angebot: " + b.concept);
  for (const m of mem) Z.push("- Gedächtnis (bestätigt): " + str(m.title, 80) + (m.text ? ": " + str(m.text.replace(/\s+/g, " "), 120) : ""));
  if (!b.audience) fehlt.push("Zielgruppe");
  if (!region) fehlt.push("Region bzw. Stadt");
  Z.push("Kennzahlen der neuen App:");
  for (const k of ["reg_total", "reg_week", "active_users", "customers", "signups", "attend"]) Z.push("- " + erKzText(erKennzahl(k, T)));
  const hist = (T.metrics || []).find((m) => m.key === "reg_hist");
  if (hist && cur(hist)) Z.push("Getrennt geführt: Zahlen der früheren Plattform und frühere Forms-Anmeldungen (historisch) – sie zählen nie als Registrierungen, Interessenten oder Kunden der neuen App und stehen darum nicht in dieser Analyse.");
  const W = typeof wissenFuer === "function" ? wissenFuer("nutzer") : { ergebnisse: [] };
  if (W.ergebnisse.length) Z.push("Recherche (extern, ungeprüft): " + W.ergebnisse.length + " Ergebnis(se), zuletzt " + new Date(W.ergebnisse[0].at).toLocaleDateString("de-DE") + (W.ergebnisse[0].frisch ? "" : " – älter als 30 Tage"));
  else Z.push("Recherche: keine vorhandene Recherche zur Nutzergewinnung.");
  Z.push("Nicht vorhanden (keine Daten – nicht geschätzt): Altersstruktur, Wohnorte der Nutzer, Herkunft der Registrierungen (Kanal), Interessen der Teilnehmenden.");
  Z.push("Schlussfolgerung: " + (b.audience && region ? "Zielgruppe und Region sind benannt; ob sie zu den tatsächlichen Nutzern passen, lässt sich ohne Nutzerdaten nicht prüfen." : "Ohne " + fehlt.join(" und ") + " ist keine Standortanalyse möglich – zuerst ergänzen."));
  return { id: "er-zielgruppe", art: "zielgruppe", titel: ER_NAME.zielgruppe, text: Z.join("\n"), fehlt, rueck: fehlt.map((f) => ["marke", f]) };
}

/* ---------- Datenqualitätsbericht (Widersprüche, veraltete Kennzahlen, unbestätigte Werte, fehlende Ziele) ---------- */
const ER_MONOTON = ["reg_total", "customers"];
function erDatenqualitaetBefunde(T = S, t = today()) {
  const B = [];
  for (const m of T.metrics || []) {
    if (m.key === "reg_hist") continue;
    const v = valid(m);
    if (!v.length) continue;
    const c = v[v.length - 1];
    const alt = erTage(c.date, t);
    if (alt > 14) B.push({ art: "veraltet", k: m.key, t: (ER_KZ[m.key] || m.name) + ": letzter Wert vom " + fmt(c.date) + " (vor " + alt + " Tagen)", vorschlag: "Aktuellen Wert eintragen" });
    if (c.status === "estimate") B.push({ art: "unbestaetigt", k: m.key, t: (ER_KZ[m.key] || m.name) + ": aktueller Wert ist eine Schätzung", vorschlag: "Wert bestätigen oder ersetzen" });
    if (ER_MONOTON.includes(m.key) && v.length >= 2 && c.value < v[v.length - 2].value) B.push({ art: "widerspruch", k: m.key, t: (ER_KZ[m.key] || m.name) + " sinkt von " + num(v[v.length - 2].value) + " auf " + num(c.value) + " – eine Gesamtzahl kann nicht sinken", vorschlag: "Einen der beiden Werte prüfen (Tippfehler, andere Zählweise?)" });
    if (["reg_week", "signups"].includes(m.key) && !(Number(m.goal) > 0)) B.push({ art: "fehlt", k: m.key, t: (ER_KZ[m.key] || m.name) + ": Werte vorhanden, aber kein Ziel", vorschlag: "Ziel festlegen (deine Entscheidung)" });
  }
  const su = (T.metrics || []).find((m) => m.key === "signups"),
    at = (T.metrics || []).find((m) => m.key === "attend");
  const sc = su && cur(su),
    ac = at && cur(at);
  if (sc && ac && ac.date === sc.date && ac.value > sc.value) B.push({ art: "widerspruch", k: "attend", t: "Mehr Teilnehmende (" + num(ac.value) + ") als Anmeldungen (" + num(sc.value) + ") am " + fmt(ac.date), vorschlag: "Prüfen, ob Spontangäste mitgezählt wurden" });
  const u = T.meetup || {};
  if (u.date && u.date < t && !(ac && ac.date >= u.date)) B.push({ art: "fehlt", k: "attend", t: "Meetup am " + fmt(u.date) + " vorbei, Teilnahme nicht eingetragen", vorschlag: "Teilnahme eintragen und nächstes Meetup anlegen" });
  const mem = typeof memLive === "function" ? memLive(T) : [];
  const alt = typeof memTermineVorbei === "function" ? mem.filter((m) => memTermineVorbei(m, t)) : [];
  if (alt.length) B.push({ art: "veraltet", k: "gedaechtnis", t: pl(alt.length, "Gedächtniseintrag kündigt", "Gedächtniseinträge kündigen") + " Termine an, die vorbei sind: " + alt.slice(0, 3).map((m) => "„" + str(m.title, 40) + "“").join(", "), vorschlag: "Prüfen, ob die Angaben noch gelten (nur du entscheidest)" });
  const wid = typeof memWidersprueche === "function" ? memWidersprueche(T) : [];
  if (wid.length) B.push({ art: "widerspruch", k: "gedaechtnis", t: pl(wid.length, "Widerspruch", "Widersprüche") + " im Gedächtnis", vorschlag: "In „Gedächtnis › Pflege“ entscheiden – Widersprüche werden nie automatisch zusammengeführt" });
  return B;
}
const ER_DQ_ART = { widerspruch: "Widerspruch", veraltet: "veraltet", unbestaetigt: "unbestätigt", fehlt: "fehlt" };
function erDatenqualitaet(T = S, t = today()) {
  const B = erDatenqualitaetBefunde(T, t);
  if (!B.length) return null;
  const Z = ["DATENQUALITÄTSBERICHT (" + fmt(t) + ") – " + pl(B.length, "Befund", "Befunde") + ", nichts wurde geändert"];
  for (const a of ["widerspruch", "veraltet", "unbestaetigt", "fehlt"]) {
    const L = B.filter((x) => x.art === a);
    if (!L.length) continue;
    Z.push(ER_DQ_ART[a] + ":");
    for (const x of L) Z.push("- " + x.t + " → " + x.vorschlag);
  }
  // ab 2.56: denselben Befund hat der Hintergrund-Agent bei ausgeschalteten Geräten gemeldet → hier übernommen, nicht doppelt
  const ag = erAgentKennzahlenVeraltet();
  const agentAm = ag && B.some((x) => x.art === "veraltet" && ER_KZ[x.k]) ? ag.am : null;
  if (agentAm) Z.push("Veraltete Kennzahlen: " + erAgentLabel(agentAm) + " (Hinweis „Kennzahlen veraltet“) – derselbe Befund, hier mit Namen ergänzt, nicht doppelt.");
  Z.push("Folge: Analysen und Prüfkriterien, die auf diesen Werten beruhen, sind bis zur Klärung unsicher.");
  const kz = [...new Set(B.filter((x) => x.art !== "fehlt" && ER_KZ[x.k]).map((x) => ER_KZ[x.k]))];
  return { id: "er-datenqualitaet", art: "datenqualitaet", titel: ER_NAME.datenqualitaet, text: Z.join("\n"), befunde: B, fehlt: [], agent: !!agentAm, agentAm, rueck: kz.map((k) => ["kennzahlen", k]) };
}

/* ======================================================================================================================
   ab 2.56 (Auftrag 2.56, Abschnitt 7): weitere fertige Arbeitsergebnisse – nur aus vorhandenen Daten, keine KI, nichts
   gespeichert oder geändert. Jedes Ergebnis erscheint genau einmal (im Abschnitt „Fertige Arbeitsergebnisse“), hat einen
   Kopieren-Knopf und nennt fehlende Angaben einmal am Ende. Vor jeder Rückfrage nutzt die App vorhandenes Wissen
   (Gedächtnis, Recherche, Kennzahlen) und sagt, warum eine Angabe trotzdem nur der Gründer liefern kann.
   ==================================================================================================================== */
const erAgentLabel = (am) => "vom Agenten bei ausgeschalteten Geräten vorbereitet am " + fmt(am);

/* ---------- Entscheidungsvorlage (offene Vorlagen aus „Entscheidungen“) ---------- */
function erEntscheidungsvorlage(T = S, t = today()) {
  const D = (typeof decLive === "function" ? decLive(T) : []).filter((d) => d.status === "offen");
  if (!D.length) return null;
  const Z = ["ENTSCHEIDUNGSVORLAGE – " + pl(D.length, "offene Entscheidung", "offene Entscheidungen") + " (Stand " + fmt(t) + "; die App empfiehlt nur – entscheiden tust du)"];
  const fehlt = [];
  for (const d of D.slice(0, 3)) {
    const A = typeof decAnalyse === "function" ? decAnalyse(d, T, t) : { optionen: [], empf: null, fehlt: [] };
    Z.push("");
    Z.push("Frage: " + (d.frage || d.titel));
    if (d.pruefAm) Z.push("Prüftermin: " + fmt(d.pruefAm));
    const neutral = d.optionen.length && d.optionen.every((o) => (o.p || []).every((x) => x === 3));
    if (!d.optionen.length) Z.push("Optionen: " + ER_FEHLT("Optionen") + " – die App erfindet keine.");
    d.optionen.forEach((o, i) => {
      const a = A.optionen.find((x) => x.i === i);
      const pro = d.kriterien.filter((k, j) => (o.p || [])[j] >= 4).map((k) => k.n);
      const contra = d.kriterien.filter((k, j) => (o.p || [])[j] <= 2).map((k) => k.n);
      const kosten = o.einmalig > 0 || o.monatlich > 0 ? [o.einmalig > 0 ? "einmalig " + eur(o.einmalig) : "", o.monatlich > 0 ? "monatlich " + eur(o.monatlich) : ""].filter(Boolean).join(", ") + " (deine Angabe)" : ER_FEHLT("Kosten – nicht eingetragen");
      Z.push(String.fromCharCode(65 + i) + ") " + o.n);
      Z.push("   Vorteile: " + (pro.length ? pro.join(", ") : neutral ? ER_FEHLT("Bewertung") : "keine Stärke über 3 bewertet"));
      Z.push("   Nachteile: " + (contra.length ? contra.join(", ") : neutral ? ER_FEHLT("Bewertung") : "keine Schwäche unter 3 bewertet") + (o.risiko ? "; Risiko: " + o.risiko : ""));
      Z.push("   Kosten: " + kosten + " · " + (typeof DEC_UMKEHR !== "undefined" ? DEC_UMKEHR[o.umkehr] || "" : ""));
      if (a && a.warn.length) Z.push("   Warnung: " + a.warn.join("; "));
    });
    if (neutral) Z.push("Empfehlung: " + ER_FEHLT("Bewertung je Kriterium") + " – alle Optionen sind neutral (3) bewertet, darum keine Empfehlung.");
    else if (A.empf && A.empf.n) Z.push("Empfehlung (Einschätzung der App, keine Entscheidung): „" + A.empf.n + "“ – " + A.empf.gruende.join("; ") + ".");
    else if (A.empf) Z.push("Empfehlung (Einschätzung der App): " + A.empf.gruende.join("; ") + ".");
    else Z.push("Empfehlung: " + ER_FEHLT("mindestens zwei Optionen mit Bewertung"));
    for (const f of A.fehlt || []) if (!fehlt.includes(f)) fehlt.push(f);
    Z.push("Entscheidung: bleibt bei dir (Entscheidungen › „" + str(d.titel, 60) + "“).");
  }
  if (D.length > 3) Z.push("", (D.length - 3) + " weitere offene Vorlage(n) unter „Entscheidungen“.");
  if (fehlt.length) Z.push("", "Fehlende Angaben: " + fehlt.join("; ") + ".");
  return { id: "er-entscheidung", art: "entscheidung", titel: ER_NAME.entscheidung, text: Z.join("\n"), fehlt, rueck: [] };
}

/* ---------- Erfolgskontrolle der Maßnahmen (Lernbuch, Wirkung, Maßnahmen-Rückblick des Agenten) ---------- */
function erErfolgskontrolle(T = S, t = today()) {
  const B = typeof lernBuch === "function" ? lernBuch(T, t) : [];
  const M = B.filter((e) => e.id && ["wirksam", "unwirksam", "unklar", "faellig", "ohneDaten", "laufend"].includes(e.art));
  const V = typeof VB !== "undefined" && VB.v && VB.v.massnahmen ? VB.v : null;
  if (!M.length && !V) return null;
  const Z = ["ERFOLGSKONTROLLE DER MASSNAHMEN (90 Tage, Stand " + fmt(t) + ") – Zahlenvergleich der App, zeitlicher Zusammenhang, kein Ursachenbeweis"];
  const liste = (art, kopf) => {
    const L = M.filter((e) => e.art === art);
    if (!L.length) return;
    Z.push(kopf + ":");
    for (const e of L.slice(0, 6)) {
      const x = liveTasks(T).find((y) => y.id === e.id) || (T.tasks || []).find((y) => y.id === e.id);
      const z = erMassnahmeZeile(x, T);
      Z.push("- " + str(e.t, 80) + " – " + z + (x && x.measure && x.measure.checkAt ? " · Prüftermin " + fmt(x.measure.checkAt) : ""));
    }
  };
  liste("faellig", "Prüfung fällig – Ergebnis von der App berechnet (deine Bewertung ist freiwillig und fließt ins Lernen ein)");
  liste("laufend", "Läuft noch (die App prüft am Prüftermin selbst)");
  liste("wirksam", "Wirksam (deine Bewertung)");
  liste("unwirksam", "Nicht wirksam (deine Bewertung) – ähnliche Maßnahmen werden nicht erneut empfohlen");
  liste("unklar", "Unklar (deine Bewertung)");
  liste("ohneDaten", "Keine Ergebnisdaten – zählt nicht als unwirksam");
  if (!M.length) Z.push("In der App sind keine Maßnahmen der letzten 90 Tage erfasst.");
  if (V) {
    const m = V.massnahmen;
    Z.push("Maßnahmen-Rückblick: " + erAgentLabel(V.tag) + " – " + m.wirksam + " wirksam, " + m.unwirksam + " nicht wirksam, " + m.offen + " offen, " + m.ohneBewertung + " ohne Bewertung. Oben mit Titeln aus der App ergänzt, nicht doppelt gezählt.");
  }
  const fehlt = M.filter((e) => e.art === "ohneDaten").length ? ["Ergebniswerte der Kennzahlen für Maßnahmen ohne Daten"] : [];
  if (fehlt.length) Z.push("Fehlende Angaben: " + fehlt.join(", ") + ".");
  return { id: "er-erfolg", art: "erfolg", titel: ER_NAME.erfolg, text: Z.join("\n"), fehlt, agent: !!V, agentAm: V ? V.tag : null, rueck: [] };
}

/* Zeile je Maßnahme: Ausgangswert → jetzt (nur eingetragene Werte); unvollständige Angaben ehrlich als fehlend */
function erMassnahmeZeile(x, T = S) {
  const m = x && x.measure;
  if (!m || !m.metric) return "ohne Kennzahl – Ergebnis nicht messbar";
  const mm = (T.metrics || []).find((y) => y.key === m.metric);
  const name = ER_KZ[m.metric] || (mm && mm.name) || m.metric;
  const b = m.baseline && typeof m.baseline === "object" && m.baseline.value != null ? m.baseline : null;
  const jetzt = typeof metricNow === "function" ? metricNow(m.metric, T) : null;
  const d = b && jetzt && jetzt.date !== b.date ? jetzt.value - b.value : null;
  return name + ": vorher " + (b ? num(b.value) + " (" + fmt(b.date) + ")" : ER_FEHLT("Ausgangswert")) + " · jetzt " + (jetzt ? num(jetzt.value) + " (" + fmt(jetzt.date) + ")" : ER_FEHLT("aktueller Wert")) + (d != null ? " · Veränderung " + (d > 0 ? "+" : "") + num(d) : "");
}

/* ---------- Wissensorganisation (Gedächtnis-Doppelungen mit vorbereiteter Zusammenführung) ---------- */
function erWissensorganisation(T = S, t = today()) {
  const D = typeof memDupes === "function" ? memDupes(T) : [];
  if (!D.length) return null;
  const Z = ["WISSENSORGANISATION (Stand " + fmt(t) + ") – nichts wurde geändert"];
  const Zf = typeof memZusammenfuehren === "function" ? memZusammenfuehren(T) : [];
  const bereit = Zf.filter((z) => z.bereit);
  Z.push(pl(D.length, "Paar ähnlicher Einträge", "Paare ähnlicher Einträge") + " gefunden; " + pl(bereit.length, "Zusammenführung ist", "Zusammenführungen sind") + " vorbereitet.");
  for (const z of Zf.slice(0, 5)) {
    Z.push("- „" + str(z.bleibt.title, 50) + "“ und „" + str(z.weg.title, 50) + "“ → bleibt „" + str(z.bleibt.title, 50) + "“" + (z.neu.length ? ", ergänzt um " + pl(z.neu.length, "Satz", "Sätze") : ", nichts zu ergänzen") + (z.bereit ? " (vorbereitet)" : " – nicht vorbereitet: " + z.grund));
  }
  const rest = D.length - Zf.length;
  if (rest > 0) Z.push("- " + pl(rest, "weiteres Paar", "weitere Paare") + " mit abweichenden Zahlen, Tagen oder Verneinung – möglicher Widerspruch, welche Angabe gilt, entscheidest nur du.");
  if (bereit.length) Z.push("Übernehmen: vorbereitete Lösung „Doppelte Gedächtniseinträge zusammenführen“ (ein Tipp, mit Rückgängig-Punkt) – nie automatisch.");
  Z.push("Veraltete Einträge und Widersprüche stehen im Datenqualitätsbericht (nicht doppelt).");
  return { id: "er-wissen", art: "wissen", titel: ER_NAME.wissen, text: Z.join("\n"), fehlt: [], rueck: [] };
}

/* ---------- Aufgabenorganisation (überfällig, doppelt, ohne Frist bzw. Bereich) mit Umordnungsvorschlag ---------- */
function erAufgabenorganisation(T = S, t = today()) {
  const offen = liveTasks(T).filter((x) => !x.done);
  const ueber = offen.filter((x) => x.due && x.due < t);
  const dop = typeof pbDoppelungen === "function" ? pbDoppelungen(T).filter((d) => d.art === "aufgabe") : [];
  const ohneFrist = offen.filter((x) => !x.due && x.prio === "hoch" && !x.decision);
  const ohneBereich = offen.filter((x) => !String(x.area || "").trim());
  if (!ueber.length && !dop.length && !ohneFrist.length && !ohneBereich.length) return null;
  const Z = ["AUFGABENORGANISATION (Stand " + fmt(t) + ") – Vorschlag, nichts wurde geändert"];
  if (ueber.length) {
    Z.push("Überfällig (" + ueber.length + "):");
    for (const x of ueber.slice(0, 8)) Z.push("- „" + str(x.title, 60) + "“ seit " + fmt(x.due) + (x.decision ? " (Entscheidung – die App verschiebt keine Entscheidungen)" : ""));
  }
  const neu = typeof lsgFristen === "function" ? lsgFristen([...ueber.filter((x) => !x.decision), ...ohneFrist]) : [];
  if (neu.length) {
    Z.push("Umordnungsvorschlag (höchstens 2 je Werktag, Priorität und Abhängigkeiten beachtet):");
    for (const n of neu.slice(0, 8)) Z.push("- „" + str(n.title, 60) + "“: " + (n.alt ? fmt(n.alt) : "ohne Frist") + " → " + fmt(n.neu));
  }
  if (dop.length) {
    Z.push("Doppelt (" + dop.length + "):");
    for (const d of dop.slice(0, 5)) Z.push("- " + d.t + " → " + d.vorschlag);
  }
  if (ohneBereich.length) Z.push("Ohne Bereich (" + ohneBereich.length + "): " + ohneBereich.slice(0, 4).map((x) => "„" + str(x.title, 40) + "“").join(", ") + " – Bereich ergänzen, dann ordnet die App sie richtig ein.");
  const kat = typeof liveGrants === "function" && liveGrants(T).some((g) => g.action === "kat.fristen");
  Z.push(kat ? "Die Kategorie-Freigabe „Fristen und Prioritäten ordnen“ ist aktiv – der Management-Lauf übernimmt neue Fristen selbst (mit Rückgängig-Punkt)." : "Übernehmen: vorbereitete Lösung unter „Hinweise“ (ein Tipp, mit Rückgängig-Punkt). Mit der Kategorie-Freigabe „Fristen und Prioritäten ordnen“ würde die App das selbst erledigen – freigeben nur du.");
  const W = erAgentFristen();
  if (W.length) Z.push("Fristenwächter: " + W.map((w) => erAgentLabel(w.am) + " (Frist " + fmt(w.datum) + ")").join("; ") + " – dieselben Fristen, hier mit Titeln ergänzt, nicht doppelt.");
  return { id: "er-aufgaben", art: "aufgaben", titel: ER_NAME.aufgaben, text: Z.join("\n"), fehlt: [], agent: W.length > 0, agentAm: W.length ? W[0].am : null, rueck: [] };
}

/* ---------- Rechercheauswertung (gemeinsames Wissen; extern, ungeprüft) ---------- */
function erRechercheauswertung(T = S, t = today(), now = Date.now()) {
  const W = typeof AUF_WISSEN !== "undefined" && AUF_WISSEN && Array.isArray(AUF_WISSEN.liste) ? AUF_WISSEN.liste : [];
  if (!W.length) return null;
  const Z = ["RECHERCHEAUSWERTUNG (Stand " + fmt(t) + ") – externe Recherche, ungeprüft, keine bestätigten Fakten"];
  for (const w of W.slice(0, 4)) {
    const name = (typeof WISSEN_NAME !== "undefined" && WISSEN_NAME[w.art]) || w.art || "Recherche";
    const frisch = now - (w.at || 0) <= 30 * 864e5;
    const q = (w.quellen || []).filter((u) => /^https:\/\//.test(u));
    Z.push("");
    Z.push(name + (w.region ? " (" + w.region + ")" : "") + " – " + (typeof wissenHerkunft === "function" ? wissenHerkunft(w) : "Recherche") + " vom " + new Date(w.at).toLocaleDateString("de-DE") + (frisch ? "" : " (älter als 30 Tage, ggf. veraltet)"));
    if (w.zusammenfassung) Z.push("Zusammenfassung (extern, ungeprüft): " + str(String(w.zusammenfassung).replace(/\s+/g, " "), 400));
    for (const b of (w.befunde || []).slice(0, 4)) Z.push("- Befund (extern, ungeprüft): " + str(b, 160));
    for (const v of (w.vorschlaege || []).slice(0, 3)) Z.push("- Vorschlag (keine Aktion): " + str(v.titel, 100) + (v.begruendung ? " – " + str(v.begruendung, 120) : ""));
    Z.push("Quellen: " + (q.length ? q.length + " (" + q.slice(0, 3).join(", ") + ")" : "keine – nur als Hinweis verwendbar"));
    const L = typeof wissenLueckeText === "function" ? wissenLueckeText(w) : "";
    if (L) Z.push("Lücke: " + L);
    Z.push("Verwendbar: " + (q.length && !(w.unvollstaendig || []).length ? "ja, mit Quellen (vor einer Entscheidung selbst prüfen)" : "nur als Hinweis – ohne vollständige Quellen"));
  }
  return { id: "er-recherche", art: "recherche", titel: ER_NAME.recherche, text: Z.join("\n"), fehlt: [], rueck: [] };
}

/* ---------- Agent-Ergebnisse (für Kennzeichnung und Übernahme ohne Doppelung) ---------- */
function erAgentItems(re) {
  const I = typeof AGENT !== "undefined" && AGENT && Array.isArray(AGENT.items) ? AGENT.items : [];
  return I.filter((i) => i.status === "offen" && re.test(i.idem || ""));
}
const erAgentTag = (i) => new Date(i.at || i.created || Date.now()).toLocaleDateString("sv-SE");
function erAgentKennzahlenVeraltet() {
  const i = erAgentItems(/^wache:kennzahlen_veraltet$/)[0];
  if (i) return { am: erAgentTag(i), quelle: "Eingang" };
  const V = typeof VB !== "undefined" ? VB.v : null;
  return V && V.aktualitaet && (V.aktualitaet.veraltet || []).includes("kennzahlen") ? { am: V.tag, quelle: "Wochen-Vorbericht" } : null;
}
function erAgentFristen() {
  return erAgentItems(/^wache:frist:/).map((i) => ({ am: erAgentTag(i), datum: String(i.idem).split(":")[3] || "", id: i.id }));
}

/* Erfahrungswissen zu einem Thema (Kurzfassung für Ergebnisse) – Quelle immer genannt, kein Modelltraining */
function erErfahrungFuer(thema, T = S) {
  if (typeof lernBuch !== "function" || typeof lernThema !== "function") return "";
  const B = lernBuch(T).filter((e) => (e.thema || lernThema(e.t, e.metric)) === thema);
  const w = B.find((e) => e.art === "wirksam"),
    u = B.find((e) => e.art === "unwirksam"),
    ea = B.filter((e) => e.art === "entwurfAbgelehnt").length,
    eh = B.filter((e) => e.art === "entwurfHilfreich").length;
  const T2 = [];
  if (w) T2.push("„" + str(w.t, 50) + "“ hat nach deiner Bewertung gewirkt");
  if (u) T2.push("„" + str(u.t, 50) + "“ war nicht wirksam (wird nicht wiederholt)");
  if (eh + ea >= 2) T2.push("Entwürfe der App: " + eh + " freigegeben, " + ea + " abgelehnt");
  return T2.length ? "Erfahrungswissen (gespeichert, kein Modelltraining): " + T2.join("; ") + "." : "";
}

/* ---------- Zuordnung zu Paketen, Paketaufbau, Rückfragen, verbleibende Schritte ---------- */
const erPasst = {
  marketingplan: (p) => /^(ig-|st-|mk-)/.test(p.fid || "") || /^ig_/.test(p.metric || "") || /marketing|instagram|beitr/i.test(p.titel || ""),
  meetup: (p) => /^mt-/.test(p.fid || "") || p.metric === "signups" || p.metric === "attend",
  zielgruppe: (p) => p.metric === "reg_week" || p.metric === "reg_total" || p.metric === "active_users" || (p.recherche && p.recherche.art === "nutzer"),
  datenqualitaet: (p) => /^m-st-/.test(p.fid || "") || p.fid === "m-nv" || p.fid === "m-old" || /^g-(eo|un)/.test(p.fid || ""),
};
function fertigeErgebnisse(T = S, t = today()) {
  const R = [];
  for (const f of [erMarketingplan, erMeetup, erDatenqualitaet, erZielgruppe, erEntscheidungsvorlage, erErfolgskontrolle, erWissensorganisation, erAufgabenorganisation, erRechercheauswertung]) {
    try {
      const r = f(T, t);
      if (r) R.push(r);
    } catch (e) {
      /* ein fehlerhaftes Ergebnis verhindert nie die übrigen */
    }
  }
  return R;
}
/* In arbeitspakete(): Ergebnisse den Paketen zuordnen (je Ergebnis höchstens ein Paket – das wichtigste passende) */
function erAnwenden(P, T = S, t = today()) {
  const R = fertigeErgebnisse(T, t);
  const frei = [];
  for (const r of R) {
    const p = P.find((x) => erPasst[r.art] && erPasst[r.art](x));
    if (p) (p.ergebnisse = p.ergebnisse || []).push(r);
    else frei.push(r);
  }
  P.erFrei = frei;
  for (const p of P) p.aufbau = erAufbau(p, T, t);
  return R;
}

/* Vollständiges Paket: 11 Bestandteile – was fehlt, steht ehrlich als fehlend da */
const ER_TEILE = [
  ["problem", "Problemstellung"],
  ["fakten", "Bestätigte Fakten"],
  ["wissen", "Vorhandenes Wissen"],
  ["ursache", "Ursachenanalyse"],
  ["recherche", "Recherche-Bezug"],
  ["optionen", "Lösungsoptionen"],
  ["empfehlung", "Begründete Empfehlung"],
  ["ergebnisse", "Fertige Arbeitsergebnisse"],
  ["ausgefuehrt", "Bereits ausgeführt"],
  ["entscheidung", "Noch nötige Entscheidung"],
  ["pruefung", "Prüfkriterien"],
];
function erAufbau(p, T = S, t = today()) {
  const A = {};
  A.problem = p.titel + (p.metric && p.belege && p.belege[0] ? " – " + p.belege[0] : "");
  A.fakten = (p.belege || []).slice(0, 4).join(" · ");
  A.wissen = [...(p.wissen || []), ...(p.recherche && p.recherche.vorhanden ? ["Recherche vom " + new Date(p.recherche.vorhanden.at).toLocaleDateString("de-DE") + " (extern, ungeprüft)"] : [])].join(" · ") || "kein Eintrag im Gedächtnis zu diesem Thema";
  A.ursache = /^Nicht belegt/.test(p.ursache || "") ? "" : p.ursache;
  A.recherche = p.recherche ? p.recherche.text : "";
  A.optionen = (p.optionen || []).length ? p.optionen.map((o) => o.t).join(" · ") : p.task ? "" : "";
  A.empfehlung = p.empfehlung ? p.empfehlung.t + " – " + p.empfehlung.warum : "";
  const E = [...(p.ergebnis ? [p.ergebnis.titel] : []), ...(p.ergebnisse || []).map((r) => r.titel)];
  A.ergebnisse = E.join(" · ");
  const aus = [];
  if (p.stand && p.stand.erledigt.length) aus.push("erledigt: " + p.stand.erledigt.slice(0, 2).join(", "));
  if (p.recherche && (p.recherche.vorhanden || p.recherche.laufend)) aus.push(p.recherche.vorhanden ? "Recherche liegt vor" : "Recherche läuft");
  if (p.agent && p.agent.length) aus.push("vom Hintergrund-Agenten gemeldet und hier zusammengeführt");
  if ((p.ergebnisse || []).some((r) => r.agent)) aus.push("Gerüst des Agenten übernommen");
  aus.push("Analyse, Optionen und " + pl(E.length, "Arbeitsergebnis", "Arbeitsergebnisse") + " ohne dein Zutun vorbereitet");
  A.ausgefuehrt = aus.join(" · ");
  const x = p.task ? liveTasks(T).find((y) => y.id === p.task) : null;
  A.entscheidung = x ? "„" + x.title + "“ bis " + fmt(x.due) : p.status === "offen" ? "Übernehmen: „" + (p.empfehlung ? p.empfehlung.t : p.titel) + "“ (ein Tipp)" : p.vorhanden ? "keine neue – vorhandene Aufgabe „" + p.vorhanden.title + "“ erledigen" : "keine – übernommen";
  A.pruefung = [p.pruef && p.pruef.vorab ? p.pruef.vorab.text : "", p.pruef ? p.pruef.text : ""].filter(Boolean).join(" · ");
  const fehlt = ER_TEILE.filter(([k]) => !A[k]).map(([, n]) => n);
  return { teile: A, n: ER_TEILE.length - fehlt.length, von: ER_TEILE.length, fehlt };
}

/* Rückfragen bündeln: je Sachverhalt EINE Frage (alle dazugehörigen Angaben zusammen); Entscheidungen einzeln */
const ER_RUECK = { meetup: "Meetup-Angaben ergänzen", marke: "Markenprofil ergänzen (Studio › Marke)", kennzahlen: "Kennzahlen prüfen bzw. eintragen", bewertung: "Maßnahmen bewerten" };
function erRueckfragen(P, T = S, t = today(), R = null) {
  const G = new Map();
  const add = (k, angabe, quelle) => {
    const g = G.get(k) || G.set(k, { k, t: ER_RUECK[k], angaben: [], fuer: [] }).get(k);
    if (angabe && !g.angaben.includes(angabe)) g.angaben.push(angabe);
    if (quelle && !g.fuer.includes(quelle)) g.fuer.push(quelle);
  };
  const alle = R || [...P.flatMap((p) => p.ergebnisse || []), ...(P.erFrei || [])];
  for (const r of alle) for (const [k, a] of r.rueck || []) add(k, a, r.titel);
  for (const p of P) {
    if (/^mt-(ms|nd)$/.test(p.fid || "")) for (const b of p.belege || []) for (const m of String(b).matchAll(/Fehlt: ([^.]+)/g)) m[1].split(/,\s*/).forEach((a) => add("meetup", a === "Ziel" ? "Teilnehmerziel" : a, p.titel));
    if (p.fid === "mt-nd") add("kennzahlen", ER_KZ.signups, p.titel);
  }
  const W = typeof wirkung === "function" ? wirkung(T, t) : { faellig: 0 };
  if (W.faellig) add("bewertung", pl(W.faellig, "fällige Maßnahme", "fällige Maßnahmen"), "Wirkung (30 Tage)");
  const E = P.filter((p) => p.task).map((p) => {
    const x = liveTasks(T).find((y) => y.id === p.task);
    return { k: "entscheidung:" + p.task, t: "Entscheidung: " + p.titel, angaben: [x && x.due ? "bis " + fmt(x.due) : "ohne Frist"], fuer: [p.titel], entscheidung: true };
  });
  return [...[...G.values()].filter((g) => g.angaben.length), ...E];
}

/* Verbleibende Schritte für dich – je Paket (Zahl + Liste). Was die App selbst erledigt hat, zählt nicht. */
function erSchritteMensch(p, Q = []) {
  const L = [];
  if (p.status === "offen") L.push("Paket übernehmen (ein Tipp)");
  else if (p.vorhanden) L.push("Vorhandene Aufgabe „" + str(p.vorhanden.title, 50) + "“ erledigen");
  if (p.task) L.push("Entscheiden" + (p.vorlage && !p.vorlage.optionen.length ? " (vorher Optionen und Kosten eintragen)" : ""));
  const eigene = new Set([p.titel, ...(p.ergebnisse || []).map((r) => r.titel), ...(p.ergebnis ? [p.ergebnis.titel] : [])]);
  for (const q of Q.filter((q) => !q.entscheidung && q.fuer.some((f) => eigene.has(f)))) L.push(q.t + ": " + q.angaben.join(", "));
  if (p.recherche && p.recherche.noetig) L.push(p.recherche.auftrag ? "Rechercheauftrag weitergeben und Ergebnis prüfen" : "Angaben selbst recherchieren");
  if (p.aussen || (p.ergebnisse || []).some((r) => r.art === "marketingplan" || r.art === "meetup")) L.push("Beiträge bzw. Einladung freigeben und selbst veröffentlichen/versenden");
  if (!p.task) L.push("Ergebnis am " + fmt(p.pruef.vorab ? p.pruef.vorab.am : p.pruef.bis) + " bewerten"); // bei Entscheidungen ist die Entscheidung das Ergebnis
  return { n: L.length, liste: L };
}
/* Alle Schritte des Gründers über alle Pakete – dieselbe gebündelte Rückfrage zählt nur einmal */
function erSchritteGesamt(P) {
  const U = new Set();
  for (const p of P) for (const x of (p.mensch && p.mensch.liste) || []) U.add(/^(Paket übernehmen|Ergebnis am)/.test(x) ? p.id + ":" + x : x);
  return { n: U.size, liste: [...U].map((x) => x.replace(/^ap-[^:]+:/, "")) };
}
function erSchritteAnwenden(P, T = S, t = today()) {
  const Q = erRueckfragen(P, T, t);
  for (const p of P) {
    p.mensch = erSchritteMensch(p, Q); // Zählweise 2.55 (Vergleichswert)
    p.verbleibend = erSchritteNeu(p, Q, T, t); // ab 2.56: sechs Gruppen, nur Unvermeidbares zählt
  }
  return Q;
}

/* ======================================================================================================================
   ab 2.56 (Auftrag 2.56, Abschnitt 8): verbleibende Schritte in SECHS Gruppen; interne und vermeidbare Schritte entfallen.
   - Jeder Schritt gehört genau einer Gruppe an. Gezählt („für dich“) werden nur Entscheidung, Freigabe, Information und
     technisch blockierte Arbeit. „Intern ausführbar“ erledigt die App selbst (ohne neue Berechtigung: Prüfungen und
     Vergleiche, die sie ohnehin rechnet; Recherche nur über den bestehenden Ablauf des Hintergrund-Agenten); „vermeidbar“
     sind doppelte Fragen bzw. Schritte, die ein anderer Schritt schon abdeckt.
   - Gebündelte Freigabe: „Paket übernehmen“ und „Ergebnis bewerten“ werden EIN Schritt – die Prüfung am Prüftermin rechnet
     die App selbst (Kennzahl gegen Ausgangswert bzw. Hinweis verschwunden); deine Bewertung bleibt möglich, ist aber kein
     Pflichtschritt mehr. Verschiedene Entscheidungen werden nie zusammengelegt (Außenwirkung, Entscheidung, Übernehmen
     bleiben getrennt).
   - Die Zählweise von 2.55 bleibt als Vergleich erhalten (p.mensch, erSchritteMensch, erSchritteGesamt). */
const ER_GRUPPEN = [
  ["entscheidung", "unvermeidbare persönliche Entscheidung"],
  ["freigabe", "notwendige Freigabe"],
  ["info", "fehlende persönliche Information"],
  ["blockiert", "technisch blockierte Arbeit"],
  ["intern", "bereits selbstständig ausführbare interne Arbeit"],
  ["vermeidbar", "vermeidbarer manueller Arbeitsschritt"],
];
const ER_GRUPPE_NAME = Object.fromEntries(ER_GRUPPEN);
const erZaehlt = (g) => g !== "intern" && g !== "vermeidbar";
const erGruppenZaehlen = (L) => Object.fromEntries(ER_GRUPPEN.map(([g]) => [g, L.filter((x) => x.g === g).length]));
/* Recherche über den bestehenden Ablauf: nur wenn der Hintergrund-Agent verbunden ist und Aufträge führt */
const erRechercheweg = () => !!(typeof agentUrl === "function" && agentUrl() && typeof AGENT !== "undefined" && AGENT && AGENT.status && AGENT.status.auftraege);
/* Kann die App die Ergebnisprüfung selbst rechnen? Mit Kennzahl nur, wenn ein Ausgangswert existiert. */
function erPruefungApp(p, T = S) {
  const am = p.pruef && p.pruef.vorab ? p.pruef.vorab.am : p.pruef ? p.pruef.bis : today();
  if (p.metric) {
    const da = typeof metricNow === "function" && metricNow(p.metric, T);
    const name = ER_KZ[p.metric] || (p.pruef && p.pruef.kennzahl) || p.metric;
    return da ? { kann: true, am, name, text: "die App vergleicht „" + name + "“ selbst mit dem Ausgangswert" } : { kann: false, am, name };
  }
  return { kann: true, am, text: "die App prüft selbst, ob der Hinweis verschwunden ist" };
}
/* Warum fragt die App überhaupt? Erst vorhandenes Wissen prüfen (Gedächtnis, Recherche, Kennzahlen). */
const ER_WISSEN_RE = { "Region bzw. Stadt": /\b(region|stadt|startregion|standort)\b/i, Zielgruppe: /zielgruppe/i, "Instagram-Kontoname": /instagram|@[a-z0-9_.]{3,}/i, "bestätigter Anmeldeweg für die neue App": /anmeld|registrier/i, Ort: /\bort\b|location|treffpunkt|lokal/i, Teilnehmerziel: /teilnehmer(ziel|zahl)|personen/i, Uhrzeit: /\b\d{1,2}[:.]\d{2}\b|uhrzeit/i };
function erWarumFragen(k, angaben, T = S) {
  if (k === "kennzahlen") return "Kennzahlwerte stammen nur aus deinen Einträgen bzw. dem Abruf aus der Verwaltung – die App schätzt keine Werte.";
  const mem = typeof memLive === "function" ? memLive(T).filter((m) => m.status === "confirmed" && !m.private) : [];
  const T2 = [];
  for (const a of angaben) {
    const re = ER_WISSEN_RE[a];
    const h = re ? mem.find((m) => re.test((m.title || "") + " " + (m.text || ""))) : null;
    if (h) T2.push(a + ": im Gedächtnis steht „" + str(h.title, 40) + "“ – bitte nur bestätigen, ob das gilt (die App überträgt nichts ungefragt)");
    else if (a === "Ort" && typeof wissenFuer === "function" && wissenFuer("ort").ergebnisse.length) T2.push("Ort: eine Recherche liegt vor (extern, ungeprüft) – die Wahl bleibt deine Entscheidung");
  }
  return T2.length ? T2.join("; ") + "." : "Geprüft: bestätigtes Gedächtnis, Recherchen und Kennzahlen enthalten diese Angabe nicht – nur du kennst sie.";
}
function erSchritteNeu(p, Q = [], T = S, t = today()) {
  const L = [];
  const add = (s, g, warum = "", key = null) => L.push({ s, g, warum, key: key || s });
  const pr = erPruefungApp(p, T);
  const auf = p.vorhanden ? liveTasks(T).find((y) => y.id === p.vorhanden.id) : null;
  if (p.status === "offen") add("Gebündelte Freigabe: Paket übernehmen" + (p.task ? " (legt die Entscheidungsvorlage an)" : pr.kann ? " – die Prüfung am " + fmt(pr.am) + " übernimmt die App selbst" : ""), "freigabe", "Ein Tipp für alle internen Entwürfe des Pakets (Rückgängig-Punkt). Für „Paket übernehmen“ gibt es keine Kategorie-Freigabe – es bleibt deine Freigabe.", p.id + ":freigabe");
  else if (p.vorhanden) {
    const ent = !!(auf && auf.decision);
    add("Vorhandene Aufgabe „" + str(p.vorhanden.title, 50) + "“ erledigen", ent ? "entscheidung" : "blockiert", ent ? "Als geschäftliche Entscheidung markiert – nur du; über alle Pakete zählt dieselbe Entscheidung einmal." : "Arbeit außerhalb der App (z. B. Ort anfragen, Gespräche) – die App kann sie technisch nicht selbst ausführen.", (ent ? "entscheidung:" : "aufgabe:") + p.vorhanden.id);
  }
  if (p.task) add("Entscheiden" + (p.vorlage && !p.vorlage.optionen.length ? " (Optionen und Kosten trägst du in der Vorlage ein)" : ""), "entscheidung", "Geschäftliche Entscheidung – die App bereitet vor und empfiehlt, entscheidet aber nie.", "entscheidung:" + p.task);
  const eigene = new Set([p.titel, ...(p.ergebnisse || []).map((r) => r.titel), ...(p.ergebnis ? [p.ergebnis.titel] : [])]);
  for (const q of Q.filter((q) => !q.entscheidung && q.fuer.some((f) => eigene.has(f)))) {
    let angaben = q.angaben;
    // derselbe Sachverhalt ist schon als Aufgabe erfasst (z. B. Ort) – nicht noch einmal fragen
    if (q.k === "meetup" && p.verknuepft && angaben.includes("Ort")) {
      add("„Ort“ nicht gesondert erfragt – die Aufgabe „" + str(p.verknuepft.title, 50) + "“ deckt ihn ab", "vermeidbar", "Dieselbe Angabe wäre doppelt erfragt worden.", p.id + ":ort");
      angaben = angaben.filter((a) => a !== "Ort");
    }
    if (angaben.length) add(q.t + ": " + angaben.join(", "), "info", erWarumFragen(q.k, angaben, T));
  }
  if (p.recherche && p.recherche.noetig) {
    if (erRechercheweg()) add("Recherche: der Hintergrund-Agent vergibt sie selbst (Ergebnis extern, ungeprüft)", "intern", "Bestehender Ablauf ohne neue Berechtigung: Rechercheaufträge über das Aufgaben-Postfach, ohne Doppelaufträge.", p.id + ":recherche");
    else add(p.recherche.auftrag ? "Rechercheauftrag weitergeben und Ergebnis prüfen" : "Angaben selbst recherchieren", "blockiert", p.recherche.auftrag ? "Kein Hintergrund-Agent mit Auftragswarteschlange verbunden – der Auftragstext liegt bereit." : "Für diese Art gibt es keinen Rechercheweg.");
  }
  if (p.aussen || (p.ergebnisse || []).some((r) => r.art === "marketingplan" || r.art === "meetup")) add("Beiträge bzw. Einladung freigeben und selbst veröffentlichen/versenden", "freigabe", "Außenwirkung: Veröffentlichen und Senden sind dauerhaft dir vorbehalten – eine eigene Entscheidung, nicht mit dem Übernehmen gebündelt.");
  if (!p.task) {
    if (pr.kann) add("Ergebnisprüfung am " + fmt(pr.am) + ": " + pr.text, "intern", "Die App rechnet den Vergleich selbst und erinnert nur bei einer Abweichung; deine Bewertung ist freiwillig.", p.id + ":pruefung");
    else {
      const doppelt = Q.some((q) => q.k === "kennzahlen" && q.angaben.includes(pr.name));
      add("Ausgangswert für „" + pr.name + "“ eintragen – sonst ist die Prüfung am " + fmt(pr.am) + " nicht möglich", doppelt ? "vermeidbar" : "info", doppelt ? "Wird schon in der Rückfrage „Kennzahlen“ erfragt." : erWarumFragen("kennzahlen", [], T), p.id + ":ausgangswert");
    }
  }
  const z = L.filter((x) => erZaehlt(x.g));
  return { n: z.length, liste: z.map((x) => x.s), schritte: L, gruppen: erGruppenZaehlen(L) };
}
/* Alle Pakete: gleiche Schritte (gleicher Schlüssel) zählen einmal */
function erSchritteGesamtNeu(P) {
  const U = new Map();
  for (const p of P) for (const x of (p.verbleibend && p.verbleibend.schritte) || []) if (!U.has(x.key)) U.set(x.key, x);
  const alle = [...U.values()];
  const z = alle.filter((x) => erZaehlt(x.g));
  return { n: z.length, liste: z.map((x) => x.s), alle, gruppen: erGruppenZaehlen(alle), gruppenZaehlt: erGruppenZaehlen(z) };
}
/* Vorher/nachher je Paketliste (für Anzeige und Messung): 2.55-Zählweise gegen 2.56 */
function erSchritteVergleich(P) {
  const alt = erSchritteGesamt(P),
    neu = erSchritteGesamtNeu(P);
  return { vorher: alt.n, nachher: neu.n, gruppen: neu.gruppen, gruppenZaehlt: neu.gruppenZaehlt, jePaket: P.map((p) => ({ id: p.id, vorher: p.mensch ? p.mensch.n : null, nachher: p.verbleibend ? p.verbleibend.n : null })) };
}
/* Rückfragen für die Anzeige: wie 2.55 gebündelt, zusätzlich die Begründung, warum gefragt wird; doppelt Erfragtes entfällt */
function erRueckfragenNeu(P, T = S, t = today()) {
  const Q = erRueckfragen(P, T, t).map((q) => ({ ...q, angaben: [...q.angaben] }));
  const alle = [...P.flatMap((p) => p.ergebnisse || []), ...(P.erFrei || [])];
  for (const r of alle)
    for (const [k, a] of r.rueckNeu || []) {
      let q = Q.find((x) => x.k === k);
      if (!q) Q.unshift((q = { k, t: ER_RUECK[k], angaben: [], fuer: [] }));
      if (!q.angaben.includes(a)) q.angaben.push(a);
      if (!q.fuer.includes(r.titel)) q.fuer.push(r.titel);
    }
  const ortAufgabe = P.some((p) => p.verknuepft && /^mt-/.test(p.fid || ""));
  for (const q of Q) {
    if (q.k === "meetup" && ortAufgabe) q.angaben = q.angaben.filter((a) => a !== "Ort");
    if (q.k === "bewertung") {
      const W = typeof wirkung === "function" ? wirkung(T, t) : null;
      const mess = W ? liveTasks(T).filter((x) => x.measure && !x.measure.outcome && x.measure.checkAt <= t && typeof measureState === "function" && x.measure.baseline && typeof x.measure.baseline === "object" && measureState(x, T).delta != null).length : 0;
      q.intern = mess;
      q.angaben = W && W.faellig - mess > 0 ? [pl(W.faellig - mess, "fällige Maßnahme ohne Messwert", "fällige Maßnahmen ohne Messwert")] : [];
      q.warum = mess ? pl(mess, "Maßnahme rechnet", "Maßnahmen rechnet") + " die App selbst aus (Ergebnis in „Erfolgskontrolle der Maßnahmen“)." : "";
    } else if (!q.entscheidung) q.warum = erWarumFragen(q.k, q.angaben, T);
  }
  return Q.filter((q) => q.angaben.length);
}

/* ======================================================================================================================
   ab 2.56 (Auftrag 2.56, Abschnitt 11): Ergebnisse des Hintergrund-Agenten (1.18.0) übernehmen – ohne doppelte Arbeit und
   ohne doppelte Anzeige. Je Funktion: liegt ein Ergebnis des Agenten vor (Datum), und wo steht es in der App? Hat der Agent
   ein gleichwertiges Ergebnis für denselben Tag bzw. denselben Gegenstand, nutzt die App es (gekennzeichnet „vom Agenten
   bei ausgeschalteten Geräten vorbereitet am …“) und rechnet bzw. zeigt es nicht ein zweites Mal.
   ==================================================================================================================== */
const AG_FUNKTIONEN = [
  ["vorbericht", "Wochen-Vorbericht"],
  ["fristen", "Fristenwächter"],
  ["marketing", "Marketing-Lücken"],
  ["meetup", "Meetup-Vorbereitung"],
  ["massnahmen", "Maßnahmen-Rückblick"],
  ["kennzahlen", "Veraltete Kennzahlen"],
  ["technik", "Technische Überwachung"],
  ["potenziale", "Verbesserungspotenziale"],
  ["gerueste", "Arbeitsgerüste"],
  ["messung", "Entlastungsmessung"],
];
function agentUebernahme(T = S, t = today(), R = null) {
  const V = typeof VB !== "undefined" ? VB.v : null;
  const A = typeof AUF !== "undefined" && AUF && AUF.daten ? AUF.daten : null;
  const G = erGerueste();
  const E = R || fertigeErgebnisse(T, t);
  const erg = (art) => E.find((r) => r.art === art);
  const st = typeof AGENT !== "undefined" && AGENT ? AGENT.status : null;
  const mk = erAgentItems(/^wache:marketing_luecke$/)[0];
  const fr = erAgentFristen();
  const kz = erAgentKennzahlenVeraltet();
  const vbPot = V && V.technik && (V.technik.verbesserungen || []).length ? V.technik.verbesserungen.length : 0;
  const L = {
    vorbericht: V ? { am: V.tag, wo: "Abschnitt „Wochen-Vorbericht des Agenten“ (einmal; Punkte, die schon in Paketen oder Ergebnissen stehen, nur als Verweis)" } : null,
    fristen: fr.length ? { am: fr[0].am, wo: erg("aufgaben") ? "Ergebnis „Aufgabenorganisation“ bzw. Arbeitspaket der Entscheidung" : "Arbeitspaket der Entscheidung (derselbe Vorgang)" } : null,
    marketing: (G && G.marketingRaster) || mk || (V && V.marketing && V.marketing.luecke) ? { am: G && G.marketingRaster ? G.tag : mk ? erAgentTag(mk) : V.tag, wo: erg("marketingplan") ? "Ergebnis „Marketingplan-Entwurf“" + (erg("marketingplan").agent ? " (Termine übernommen)" : " (Raster nicht von heute – Termine aus deiner Studio-Einstellung)") : "Marketing-Woche" } : null,
    meetup: G && G.meetupVorlauf ? { am: G.tag, wo: erg("meetup") && erg("meetup").agent ? "Ergebnis „Meetup-Vorbereitung“ (Zeitplan übernommen)" : "anderes Meetup-Datum – wird beim nächsten Abgleich aktualisiert" } : null,
    massnahmen: V && V.massnahmen ? { am: V.tag, wo: erg("erfolg") ? "Ergebnis „Erfolgskontrolle der Maßnahmen“ (mit Titeln ergänzt)" : "Abschnitt „Wirkung (30 Tage)“" } : null,
    kennzahlen: kz ? { am: kz.am, wo: erg("datenqualitaet") ? "Ergebnis „Datenqualitätsbericht“" : "Abschnitt „Wochen-Vorbericht“" } : null,
    technik: st && (st.version || st.ueberwachung) ? { am: null, wo: "Mehr › Hintergrund-Agent (Gesundheit, Erreichbarkeit) – hier nicht wiederholt" } : null,
    potenziale: vbPot ? { am: V.tag, wo: "Abschnitt „Verbesserungspotenziale“ (" + vbPot + " übernommen)" } : null,
    gerueste: G ? { am: G.tag, wo: "Prüftermine in den Arbeitspaketen und Ergebnissen (nur abweichende Termine stehen im Vorbericht)" } : null,
    messung: A && A.messung && A.messung.laeuft ? { am: A.messung.beginn || null, wo: typeof MESS_ORT !== "undefined" ? MESS_ORT : "Mehr › Hintergrund-Agent" } : null,
  };
  return AG_FUNKTIONEN.map(([k, n]) => ({ k, n, da: !!L[k], am: L[k] ? L[k].am : null, wo: L[k] ? L[k].wo : "" }));
}
function agUebernahmeHtml(T = S, t = today(), R = null) {
  let U = [];
  try {
    U = agentUebernahme(T, t, R);
  } catch (e) {
    return "";
  }
  const n = U.filter((u) => u.da).length;
  return `<details class="agd" id="agUebernahme"><summary class="mut">Vom Agenten übernommen: ${n} von ${U.length} Funktionen mit Ergebnis</summary><ul class="mut" style="font-size:13px">${U.map((u) => `<li data-agf="${u.k}" data-da="${u.da ? 1 : 0}"><b>${esc(u.n)}:</b> ${u.da ? (u.am ? esc(u.k === "messung" ? "vom Agenten bei ausgeschalteten Geräten erfasst seit " + fmt(u.am) : erAgentLabel(u.am)) + " → " : "") + esc(u.wo) : "kein Ergebnis des Agenten (nicht verbunden oder nichts zu melden)"}</li>`).join("")}</ul></details>`;
}

/* ---------- Darstellung (im bestehenden Paket-Fenster, kein neuer Menüpunkt) ---------- */
function erErgebnisHtml(r) {
  return `<div class="er-erg" data-er="${esc(r.art)}"><b>${esc(r.titel)}</b>${r.agent ? ` <span class="chip er-agent">${esc(r.agentAm ? erAgentLabel(r.agentAm) : "mit Gerüst des Agenten")}</span>` : ""}<textarea readonly class="ap-ergebnis" rows="8" data-id="${esc(r.id)}">${esc(r.text)}</textarea><div class="row"><button class="s" data-a="erKopie" data-id="${esc(r.id)}">${esc(r.titel)} kopieren</button></div></div>`;
}
function erAufbauHtml(a) {
  if (!a) return "";
  // bewusst kein eigenes <details> (ein Paket hat genau eine Zusammenfassungszeile)
  return `<div class="ap-z er-aufbau" data-ap="aufbau"><b>Paket vollständig: ${a.n} von ${a.von} Bestandteilen</b>${a.fehlt.length ? " – fehlt: " + esc(a.fehlt.join(", ")) : ""}<ul class="mut" style="font-size:13px">${ER_TEILE.map(([k, n]) => `<li data-teil="${k}"${a.teile[k] ? "" : ' data-fehlt="1"'}><b>${esc(n)}:</b> ${a.teile[k] ? esc(str(a.teile[k], 300)) : "<i>fehlt</i>"}</li>`).join("")}</ul></div>`;
}
function erSchritteHtml(p) {
  const V = p.verbleibend;
  if (!V) return p.mensch ? `<div class="ap-z" data-ap="mensch"><b>Verbleibende Schritte für dich: ${p.mensch.n}</b><ul>${p.mensch.liste.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
  const zaehlt = V.schritte.filter((x) => erZaehlt(x.g)),
    weg = V.schritte.filter((x) => !erZaehlt(x.g));
  const li = (x) => `<li data-gruppe="${x.g}">${esc(x.s)} <span class="chip er-gruppe">${esc(ER_GRUPPE_NAME[x.g])}</span>${x.warum ? `<div class="mut" style="font-size:13px">${esc(x.warum)}</div>` : ""}</li>`;
  return `<div class="ap-z" data-ap="mensch"><b>Verbleibende Schritte für dich: ${V.n}</b>${p.mensch && p.mensch.n !== V.n ? ` <span class="mut">(Zählweise 2.55: ${p.mensch.n})</span>` : ""}<ul>${zaehlt.map(li).join("")}</ul>${weg.length ? `<div class="mut">Entfällt für dich (erledigt die App bzw. doppelt):</div><ul class="mut">${weg.map(li).join("")}</ul>` : ""}</div>`;
}
function erPaketHtml(p) {
  return `${(p.ergebnisse || []).map(erErgebnisHtml).join("")}${erSchritteHtml(p)}${erAufbauHtml(p.aufbau)}`;
}
function erFensterHtml(P, T = S, t = today()) {
  const frei = P.erFrei || [];
  const Q = erRueckfragenNeu(P, T, t);
  const G = erSchritteGesamtNeu(P);
  const alt = erSchritteGesamt(P);
  const gruppen = ER_GRUPPEN.map(([g, n]) => `<div class="kv" data-er-gruppe="${g}"><span class="lbl">${esc(n)}${erZaehlt(g) ? "" : " – entfällt für dich"}</span><b class="zahl">${G.gruppen[g]}</b></div>`).join("");
  return `${P.length ? `<div class="card" id="apSchritte"><b>Verbleibende Schritte für dich insgesamt: ${G.n}</b><div class="mut">über alle Pakete, gleiche Schritte und gebündelte Rückfragen nur einmal gezählt. Vorher (Zählweise 2.55): ${alt.n}.</div>${gruppen}<div class="mut">Gezählt werden nur Entscheidungen, Freigaben, fehlende Angaben und technisch blockierte Arbeit; was die App selbst erledigt oder was doppelt wäre, entfällt.</div></div>` : ""}${frei.length ? `<h3>Fertige Arbeitsergebnisse</h3><div class="card" id="apErgebnisse"><div class="mut">Aus deinen Daten erstellt (keine KI, nichts erfunden) – Entwürfe, nichts gesendet oder veröffentlicht. Fehlendes ist als „[… fehlt]“ markiert.</div>${frei.map(erErgebnisHtml).join("")}</div>` : ""}${Q.length ? `<h3>Rückfragen (gebündelt)</h3><div class="card" id="apRueckfragen"><div class="mut">Je Sachverhalt eine Frage – verschiedene Entscheidungen bleiben getrennt. Vorher geprüft: Gedächtnis, Recherchen, Kennzahlen.</div><ul class="vb-liste">${Q.map((q) => `<li data-rf="${esc(q.k)}"><b>${esc(q.t)}</b>: ${esc(q.angaben.join(", "))}<div class="mut">für: ${esc(q.fuer.join(" · "))}</div>${q.warum ? `<div class="mut er-warum">Warum gefragt: ${esc(q.warum)}</div>` : ""}</li>`).join("")}</ul></div>` : ""}`;
}
