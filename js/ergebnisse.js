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

const ER_NAME = { marketingplan: "Marketingplan-Entwurf", meetup: "Meetup-Vorbereitung", zielgruppe: "Zielgruppen- und Standortanalyse", datenqualitaet: "Datenqualitätsbericht" };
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
  const Z = [];
  Z.push("MARKETINGPLAN-ENTWURF – 2 Wochen ab " + fmt(t) + " (Entwurf aus deinen Daten; nichts davon ist veröffentlicht oder geplant)");
  Z.push("Ziele (Markenprofil): " + ((b.goals || []).length ? b.goals.join("; ") : ER_FEHLT("Ziel")));
  Z.push("Zielgruppe: " + (b.audience || ER_FEHLT("Zielgruppe")) + " · Region: " + (region || ER_FEHLT("Region")));
  Z.push("Kanäle (nur vorhandene):");
  Z.push("- Instagram" + (b.handle ? " (@" + String(b.handle).replace(/^@/, "") + ")" : " " + ER_FEHLT("Kontoname")) + " – " + (st.perWeek || tage.length) + " Beiträge je Woche laut deiner Studio-Einstellung");
  if (b.website) Z.push("- Webseite " + b.website + " – Verweis in jedem Beitrag" + (anmeldung ? "" : " (Anmeldeweg für die neue App noch offen)"));
  if (u.date && u.date >= t) Z.push("- Meetup am " + fmt(u.date) + " – Anlass für Ankündigung, Erinnerung und Rückblick");
  // Wochenplan: Studio-Tage der nächsten 14 Tage; belegte Termine bleiben, freie bekommen ein Thema aus vorhandenen Daten
  const konzept = String(b.concept || "").split(/;\s*/).filter(Boolean);
  const themen = [...konzept.map((k) => "Was Vivalink besonders macht: " + k), ...(b.audience ? ["Für wen Vivalink ist: " + b.audience] : []), ...(b.goals || []).map((g) => "Ziel „" + g + "“ unterstützen (Aufruf am Ende)")];
  let ti = 0;
  const plan = [];
  const mtBenutzt = new Set(); // Ankündigung, Erinnerung, Rückblick je höchstens einmal
  for (let i = 0; i < 14; i++) {
    const d = addDays(t, i);
    const wd = new Date(d + "T12:00").getDay();
    const vorhanden = bed.posts.filter((p) => p.date === d);
    if (vorhanden.length) {
      for (const p of vorhanden) plan.push({ d, t: "geplant (" + (p.status === "freigegeben" ? "freigegeben" : "Entwurf") + "): " + str(p.title, 70), frei: false });
      continue;
    }
    if (!tage.includes(wd)) continue;
    let thema = null;
    if (u.date) {
      const bis = erTage(d, u.date);
      const mt = bis >= 5 && bis <= 9 ? "ank" : bis >= 1 && bis <= 3 ? "eri" : bis <= -1 && bis >= -3 ? "rue" : null;
      if (mt && !mtBenutzt.has(mt)) {
        mtBenutzt.add(mt);
        thema = mt === "ank" ? "Meetup-Ankündigung für den " + fmt(u.date) + (u.place ? "" : " – Ort fehlt noch") : mt === "eri" ? "Erinnerung an das Meetup am " + fmt(u.date) : "Rückblick auf das Meetup am " + fmt(u.date) + " (nur mit echten Eindrücken)";
      }
    }
    if (!thema) thema = themen.length ? themen[ti++ % themen.length] : "Thema " + ER_FEHLT("Markenprofil");
    plan.push({ d, t: "frei – Vorschlag: " + thema, frei: true });
  }
  Z.push("Wochenplan:");
  for (const x of plan) Z.push("- " + erWochentag(x.d).slice(0, 2) + " " + fmt(x.d) + ": " + x.t);
  Z.push("Inhalte: Entwürfe zu den freien Terminen erstellt die App im Studio nur aus bestätigten Fakten; freigeben und veröffentlichen nur du.");
  const M = ["ig_reach", "ig_fol", "reg_week", "signups"].map((k) => erKennzahl(k, T));
  Z.push("Messgrößen (Ausgangswerte):");
  for (const z of M) Z.push("- " + erKzText(z));
  Z.push("Prüfung am " + fmt(addDays(t, 14)) + ": Reichweite und Registrierungen gegenüber den Ausgangswerten – zeitlicher Zusammenhang, kein Ursachenbeweis.");
  const G = erGerueste();
  const agent = G && G.marketingRaster ? G.marketingRaster : null;
  if (agent) Z.push("Abgleich: Der Hintergrund-Agent hat am " + fmt(G.tag) + " bei ausgeschalteten Geräten dasselbe Raster vorbereitet (" + agent.termine.length + " Termine) – hier übernommen, nicht doppelt.");
  if (fehlt.length) Z.push("Fehlende Angaben: " + fehlt.join(", ") + ".");
  return { id: "er-marketingplan", art: "marketingplan", titel: ER_NAME.marketingplan, text: Z.join("\n"), fehlt, frei: plan.filter((x) => x.frei).length, plan, agent: !!agent, rueck: fehlt.filter((f) => f !== "Zielgruppe").map((f) => ["marke", f]) };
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
  const ank = T.studio ? livePosts(T).filter((p) => !p.demo && p.status !== "abgelehnt" && /meetup|treffen/i.test(p.title || "") && p.date && p.date >= addDays(t, -14) && p.date <= u.date) : [];
  const Z = [];
  Z.push("MEETUP-VORBEREITUNG – Meetup am " + erWochentag(u.date) + ", " + fmt(u.date) + " (in " + pl(tage, "Tag", "Tagen") + ")");
  Z.push("Checkliste:");
  Z.push("- [" + "x" + "] Datum: " + fmt(u.date));
  Z.push("- [" + (u.place ? "x" : " ") + "] Ort: " + (u.place || ER_FEHLT("Ort")));
  Z.push("- [" + (ziel ? "x" : " ") + "] Teilnehmerziel: " + (ziel ? num(ziel) : ER_FEHLT("Ziel")));
  Z.push("- [" + (su.wert != null ? "x" : " ") + "] Anmeldungen erfasst: " + (su.wert == null ? "kein Wert (unbekannt, nicht 0)" : num(su.wert) + " (Stand " + fmt(su.stand) + ")" + (ziel ? " von " + num(ziel) : "")));
  Z.push("- [" + (ank.length ? "x" : " ") + "] Ankündigung im Studio: " + (ank.length ? ank.map((p) => fmt(p.date) + " " + str(p.title, 50) + " (" + p.status + ")").join("; ") : "noch keine"));
  Z.push("- [ ] Einladung verschickt (in der App nicht erfasst – Entwurf unten)");
  Z.push("Zeitplan (rückwärts vom " + fmt(u.date) + "):");
  const plan = ER_MEETUP_SCHRITTE.map(([d, k, s]) => {
    const am = addDays(u.date, d);
    const erledigt = (k === "ort" && !!u.place) || (k === "ankuendigung" && ank.length > 0);
    const bekannt = k === "ort" || k === "ankuendigung"; // nur diese beiden sind in der App erfasst
    const status = erledigt ? "erledigt" : am < t ? (bekannt ? "überfällig – heute nachholen" : "Termin vorbei – in der App nicht erfasst; falls offen, heute nachholen") : am === t ? "heute" : "geplant";
    return { k, am, s, status };
  });
  for (const x of plan) Z.push("- " + fmt(x.am) + ": " + x.s + " – " + x.status);
  Z.push("Einladungstext (Entwurf, Du-Ansprache, nichts versendet):");
  Z.push("„Hallo! Am " + erWochentag(u.date) + ", " + fmt(u.date) + " treffen wir uns " + (u.place ? "in/bei " + u.place : ER_FEHLT("Ort")) + " – " + ER_FEHLT("Uhrzeit") + ".");
  if (b.concept) Z.push("Bei " + (b.name || "Vivalink") + " geht es um " + String(b.concept).split(/;\s*/).slice(0, 3).join(", ").replace(/^./, (c) => c.toLowerCase()) + ".");
  Z.push("Anmeldung: " + (anmeldung || ER_FEHLT("Anmeldeweg")) + ". Wir freuen uns auf dich!“");
  const G = erGerueste();
  if (G && G.meetupVorlauf && G.meetupVorlauf.datum === u.date) Z.push("Abgleich: Der Hintergrund-Agent hat diesen Zeitplan am " + fmt(G.tag) + " auch bei ausgeschalteten Geräten vorbereitet – hier übernommen und mit deinen Angaben ergänzt, nicht doppelt.");
  else if (G && G.meetupVorlauf) Z.push("Hinweis: Der Agent kennt ein anderes Meetup-Datum (" + fmt(G.meetupVorlauf.datum) + ") – die Zusammenfassung wird beim nächsten Abgleich aktualisiert.");
  if (fehlt.length) Z.push("Fehlende Angaben: " + fehlt.join(", ") + ".");
  return { id: "er-meetup", art: "meetup", titel: ER_NAME.meetup, text: Z.join("\n"), fehlt, plan, agent: !!(G && G.meetupVorlauf && G.meetupVorlauf.datum === u.date), rueck: fehlt.map((f) => (f === "Anmeldeweg" ? ["marke", "bestätigter Anmeldeweg für die neue App"] : ["meetup", f])) };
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
  Z.push("Folge: Analysen und Prüfkriterien, die auf diesen Werten beruhen, sind bis zur Klärung unsicher.");
  const kz = [...new Set(B.filter((x) => x.art !== "fehlt" && ER_KZ[x.k]).map((x) => ER_KZ[x.k]))];
  return { id: "er-datenqualitaet", art: "datenqualitaet", titel: ER_NAME.datenqualitaet, text: Z.join("\n"), befunde: B, fehlt: [], rueck: kz.map((k) => ["kennzahlen", k]) };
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
  for (const f of [erMarketingplan, erMeetup, erDatenqualitaet, erZielgruppe]) {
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
  for (const p of P) p.mensch = erSchritteMensch(p, Q);
  return Q;
}

/* ---------- Darstellung (im bestehenden Paket-Fenster, kein neuer Menüpunkt) ---------- */
function erErgebnisHtml(r) {
  return `<div class="er-erg" data-er="${esc(r.art)}"><b>${esc(r.titel)}</b>${r.agent ? ' <span class="chip">mit Gerüst des Agenten</span>' : ""}<textarea readonly class="ap-ergebnis" rows="8" data-id="${esc(r.id)}">${esc(r.text)}</textarea><div class="row"><button class="s" data-a="erKopie" data-id="${esc(r.id)}">${esc(r.titel)} kopieren</button></div></div>`;
}
function erAufbauHtml(a) {
  if (!a) return "";
  // bewusst kein eigenes <details> (ein Paket hat genau eine Zusammenfassungszeile)
  return `<div class="ap-z er-aufbau" data-ap="aufbau"><b>Paket vollständig: ${a.n} von ${a.von} Bestandteilen</b>${a.fehlt.length ? " – fehlt: " + esc(a.fehlt.join(", ")) : ""}<ul class="mut" style="font-size:13px">${ER_TEILE.map(([k, n]) => `<li data-teil="${k}"${a.teile[k] ? "" : ' data-fehlt="1"'}><b>${esc(n)}:</b> ${a.teile[k] ? esc(str(a.teile[k], 300)) : "<i>fehlt</i>"}</li>`).join("")}</ul></div>`;
}
function erPaketHtml(p) {
  return `${(p.ergebnisse || []).map(erErgebnisHtml).join("")}${p.mensch ? `<div class="ap-z" data-ap="mensch"><b>Verbleibende Schritte für dich: ${p.mensch.n}</b><ul>${p.mensch.liste.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}${erAufbauHtml(p.aufbau)}`;
}
function erFensterHtml(P, T = S, t = today()) {
  const frei = P.erFrei || [];
  const Q = erRueckfragen(P, T, t);
  const G = erSchritteGesamt(P);
  return `${P.length ? `<div class="card" id="apSchritte"><b>Verbleibende Schritte für dich insgesamt: ${G.n}</b><div class="mut">über alle Pakete, gebündelte Rückfragen nur einmal gezählt; alles andere ist vorbereitet.</div></div>` : ""}${frei.length ? `<h3>Fertige Arbeitsergebnisse</h3><div class="card" id="apErgebnisse"><div class="mut">Aus deinen Daten erstellt (keine KI, nichts erfunden) – Entwürfe, nichts gesendet oder veröffentlicht. Fehlendes ist als „[… fehlt]“ markiert.</div>${frei.map(erErgebnisHtml).join("")}</div>` : ""}${Q.length ? `<h3>Rückfragen (gebündelt)</h3><div class="card" id="apRueckfragen"><div class="mut">Je Sachverhalt eine Frage – verschiedene Entscheidungen bleiben getrennt.</div><ul class="vb-liste">${Q.map((q) => `<li data-rf="${esc(q.k)}"><b>${esc(q.t)}</b>: ${esc(q.angaben.join(", "))}<div class="mut">für: ${esc(q.fuer.join(" · "))}</div></li>`).join("")}</ul></div>` : ""}`;
}
