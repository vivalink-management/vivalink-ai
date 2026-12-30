/* Monatsabschluss, Finanzanalysen und Finanz-Entwürfe aus Belegen (ab 2.33, Datenversion 8).
   Grundsätze:
   - Alles nachvollziehbar aus den Einträgen unter „Mehr › Finanzen“; Bewertungen sind als Einschätzung gekennzeichnet.
   - Finanz-Entwürfe aus E-Mail-Kopfzeilen (Absender-Domain, Betreff, Datum) entstehen nur als Entwurf. Betrag,
     Rechnungsnummer, Zahlungsstatus, Frist und Art sind dort UNBEKANNT (null) – nichts wird aus dem Betreff geraten.
     Erst der Gründer ergänzt die Angaben und übernimmt den Entwurf als Finanzeintrag.
   - Entwürfe (Betreff, Absender) gehen nie an ein KI-Modell und nie in Texte für Bericht/KI – dort nur als Anzahl. */
const BELEG_MAX = 500;
const BELEG_KAT = { rechnung: "Rechnung oder Beleg", mahnung: "Zahlungserinnerung oder Mahnung", beleg: "Beleg (manuell)" };
const BELEG_STATUS = { offen: "offen", bezahlt: "bezahlt" };
const UNBEKANNT = "unbekannt";

/* ---------- Finanz-Entwürfe ---------- */
function cleanBeleg(r) {
  if (!r || typeof r !== "object" || !isId(r.id)) return null;
  const b = r.betrag == null || r.betrag === "" ? null : Number(r.betrag);
  return {
    id: r.id,
    quelle: r.quelle === "email" ? "email" : "manuell",
    ref: str(r.ref, 80),
    titel: finClean(r.titel) || "Beleg",
    von: str(r.von, 80).replace(/[^a-z0-9.\- äöüß]/gi, ""),
    kategorie: BELEG_KAT[r.kategorie] ? r.kategorie : "beleg",
    datum: optDate(r.datum),
    // unbekannte Angaben bleiben null (nie geraten)
    art: r.art === "ausgabe" || r.art === "einnahme" ? r.art : null,
    betrag: b != null && isFinite(b) && b > 0 && b <= 1e9 ? Math.round(b * 100) / 100 : null,
    nummer: r.nummer == null || String(r.nummer).trim() === "" ? null : str(String(r.nummer).replace(CTRL_STRIP, "").trim(), 40),
    status: BELEG_STATUS[r.status] ? r.status : null,
    frist: optDate(r.frist) || null,
    zustand: ["entwurf", "uebernommen", "verworfen"].includes(r.zustand) ? r.zustand : "entwurf",
    finId: isId(r.finId) ? r.finId : "",
    erstellt: optNum(r.erstellt) || 0,
    deleted: !!r.deleted,
    updatedAt: optNum(r.updatedAt) || 0,
    revs: revList(r.revs),
  };
}
const CTRL_STRIP = /[\u0000-\u001f\u007f]/g;
const belegLive = (T = S) => (Array.isArray(T.belege) ? T.belege : []).filter((x) => !x.deleted);
const belegOffen = (T = S) => belegLive(T).filter((x) => x.zustand === "entwurf");
/* fehlende Angaben eines Entwurfs (ausdrücklich als unbekannt ausgewiesen) */
function belegFehlt(e) {
  const f = [];
  if (!e.art) f.push("Art (Ausgabe/Einnahme)");
  if (e.betrag == null) f.push("Betrag");
  if (!e.nummer) f.push("Rechnungsnummer");
  if (!e.status) f.push("Zahlungsstatus");
  if (!e.frist) f.push("Zahlungsfrist");
  return f;
}
/* Vorgänge des Hintergrund-Agenten (nur Kopfzeilen) → Entwürfe. Erkennung ausschließlich über die vom Agenten vergebene
   Kategorie im Titel; der Betreff wird nur als Bezeichnung übernommen (bereits vom Agenten bereinigt, hier erneut). */
const BELEG_PREFIX = { rechnung: "Rechnung oder Beleg: ", mahnung: "Zahlungserinnerung oder Mahnung: ", zahlung: "Zahlungsbestätigung: " };
// ab 2.45: Zahlungsbestätigungen (Agent ab 1.10) bleiben im bisherigen Datenformat ein Beleg der Kategorie „rechnung“;
// ihre Art (Zahlung) ergibt sich aus dem Betreff – so lesen auch ältere App-Versionen die Daten unverändert
const BELEG_KAT_AUS = { rechnung: "rechnung", mahnung: "mahnung", zahlung: "rechnung" };
/* ab 2.45: Art einer Nachricht aus Absender-Herkunft, Betreffstruktur und ganzen Wörtern – nie aus einem Wortstück allein.
   Ursache des Praxisfehlers: „[vivalink-management/vivalink-ai] PR run failed: Tests – Version 2.40.0 …“ wurde zur
   „Rechnung oder Beleg“, weil der Agent jedes Wortstück „beleg“ im Betreff (hier aus dem PR-Titel „… Belege …“) als
   Rechnung wertete und die App jede so eingeordnete E-Mail zum Finanz-Entwurf machte. Jetzt gilt: technische Absender
   und Meldungen (GitHub, CI, Tests, Veröffentlichungen, Sicherheit) sind nie Belege; Zahlungsbestätigungen sind keine
   neuen Rechnungen; ohne eindeutiges Merkmal entsteht kein Finanz-Entwurf. */
const BELEG_TECH_DOMAIN = /(^|\.)(github\.com|githubusercontent\.com|gitlab\.com|bitbucket\.org|circleci\.com|travis-ci\.com|vercel\.com|netlify\.com|sentry\.io|npmjs\.com|dependabot\.com|statuspage\.io)$/i;
const BELEG_TECH_BETREFF = /^\s*\[[\w.-]+\/[\w.-]+\]|\b(run (failed|succeeded|cancell?ed)|workflow|pipeline|build (failed|passed|succeeded)|deploy(ment|ed)?\b|checks? (failed|passed)|tests? (failed|passed)|test(s|lauf)? fehlgeschlagen|pull request|merged|release|dependabot|vulnerab\w*|security (alert|advisory)|sicherheitswarnung|secret scanning|commit)\b/i;
const BELEG_RECHNUNG_STARK = /\b(rechnung|rechnungen|rechnungsnummer|invoice|gutschrift|beleg)\b/i;
function belegArt(titel, von, k) {
  const t = String(titel || "");
  // technische Herkunft: Betreffstruktur (z. B. „[owner/repo] …“, Testlauf) immer; nur die Absender-Domain (z. B. GitHub) aber nicht,
  // wenn der Betreff eindeutig eine Rechnung oder Zahlung nennt (echte Abrechnungen technischer Anbieter bleiben Belege)
  const finanz = BELEG_RECHNUNG_STARK.test(t) || BELEG_ZAHLUNG_RE.test(t) || /\b(payment|zahlung)\b/i.test(t);
  if (BELEG_TECH_BETREFF.test(t) || (BELEG_TECH_DOMAIN.test(String(von || "")) && !finanz)) return /\b(vulnerab\w*|security|sicherheit\w*|secret|dependabot)\b/i.test(t) ? "sicherheit" : /\b(fail\w*|fehlgeschlagen|error|cancell?ed)\b/i.test(t) ? "technik_fehler" : "technik";
  if (k === "mahnung") return "mahnung";
  if (BELEG_ZAHLUNG_RE.test(t)) return "zahlung";
  if (BELEG_RECHNUNG_STARK.test(t)) return "rechnung";
  return "unklar";
}
const BELEG_ART_DE = { technik: "technische Statusmeldung", technik_fehler: "technische Meldung (Test oder Lauf fehlgeschlagen)", sicherheit: "Sicherheitsmeldung", mahnung: "Mahnung", zahlung: "Zahlungsbestätigung", rechnung: "Rechnung", unklar: "nicht eindeutig zuzuordnen" };
const belegKeinBeleg = (a) => a === "technik" || a === "technik_fehler" || a === "sicherheit" || a === "unklar";
function belegAusVorgang(it, now = Date.now()) {
  if (!it || !it.id || it.quelle !== "email" || !it.extern) return null;
  const k = Object.keys(BELEG_PREFIX).find((x) => String(it.titel || "").startsWith(BELEG_PREFIX[x]));
  if (!k) return null;
  const betreff = String(it.titel)
    .slice(BELEG_PREFIX[k].length)
    .replace(/^„|“$/g, "");
  const von = (String(it.detail || "").match(/^E-Mail von ([a-z0-9.-]+\.[a-z]{2,})/i) || [])[1] || "";
  if (belegKeinBeleg(belegArt(k === "zahlung" ? "Zahlungsbestätigung " + betreff : betreff, von, k))) return null; // technische Meldung oder unklar → kein Finanz-Entwurf
  return cleanBeleg({ id: "be-" + uid(), quelle: "email", ref: String(it.id), titel: (k === "zahlung" && !BELEG_ZAHLUNG_RE.test(betreff) ? "Zahlungsbestätigung: " : "") + (betreff || BELEG_KAT[BELEG_KAT_AUS[k]]), von, kategorie: BELEG_KAT_AUS[k], datum: new Date(it.created || now).toLocaleDateString("sv-SE"), erstellt: now, zustand: "entwurf" });
}
function belegeNeu(T = S, items = [], now = Date.now()) {
  const bekannt = new Set((Array.isArray(T.belege) ? T.belege : []).map((x) => x.ref).filter(Boolean));
  const neu = [];
  for (const it of items) {
    if (bekannt.has(String(it && it.id))) continue;
    const e = belegAusVorgang(it, now);
    if (e) neu.push(e), bekannt.add(e.ref);
  }
  return neu;
}
/* automatisch nach jedem Abruf des Agent-Eingangs (Stufe 0: nur Entwurf, nichts Finanzielles ändert sich) */
/* ab 2.45: früher fälschlich angelegte, nie bearbeitete Entwürfe aus technischen Meldungen nachvollziehbar verwerfen.
   Nur unberührte Entwürfe (keine Angaben ergänzt, nie übernommen) – gebuchte Finanzeinträge werden nie angefasst.
   Der Grund wird aus denselben Regeln angezeigt (belegFalschGrund) und im Protokoll festgehalten. */
const belegUnberuehrt = (e) => e && e.quelle === "email" && e.zustand === "entwurf" && !e.finId && !e.art && e.betrag == null && !e.nummer && !e.status && !e.frist;
function belegFalschGrund(e) {
  if (!e || e.quelle !== "email") return "";
  const a = belegArt(e.titel, e.von, e.kategorie);
  return a === "technik" || a === "technik_fehler" || a === "sicherheit" ? "kein Beleg: " + BELEG_ART_DE[a] + " (Absender bzw. Betreff technisch)" : "";
}
async function belegeKorrigieren(T = S) {
  const F = belegLive(T).filter((e) => belegUnberuehrt(e) && belegFalschGrund(e));
  if (!F.length) return 0;
  const r = await act("fin.entwurf", "auto", () => {
    for (const e of F) (e.zustand = "verworfen"), touch(e);
    return { ok: true, detail: pl(F.length, "falsch angelegter Finanz-Entwurf", "falsch angelegte Finanz-Entwürfe") + " verworfen (technische Meldungen, nie bearbeitet, nichts gebucht): " + F.map((e) => "„" + str(e.titel, 50) + "“").join(", ") };
  });
  return r && r.ok !== false ? F.length : 0;
}
async function belegeAuto() {
  if (typeof AGENT === "undefined" || !Array.isArray(AGENT.items) || !AGENT.items.length) return 0;
  if ((await belegeKorrigieren().catch(() => 0)) > 0) await save();
  const neu = belegeNeu(S, AGENT.items);
  if (!neu.length) return 0;
  const r = await act("fin.entwurf", "auto", () => {
    if (!Array.isArray(S.belege)) S.belege = [];
    if (belegLive().length + neu.length > BELEG_MAX) return { ok: false, error: "Höchstzahl an Entwürfen erreicht" };
    for (const e of neu) touch(e), S.belege.push(e);
    return { ok: true, detail: pl(neu.length, "Finanz-Entwurf", "Finanz-Entwürfe") + " aus E-Mail-Kopfzeilen (Angaben unbekannt)" };
  });
  if (r && r.ok !== false) await save();
  return r && r.ok !== false ? neu.length : 0;
}
/* Hinweise zu Entwürfen (ab 2.38, nur berechnet, nie gespeichert und nie an eine KI): mögliche Rechnungsnummer laut
   Betreff (UNBESTÄTIGT, wird nie automatisch eingetragen), mögliche Doppelungen, zusammengehörige Rechnung und Mahnung,
   wiederkehrender Absender. Alles sind Hinweise zur Prüfung – keine Fakten. */
const BELEG_NR_RE = /\b(?:rechnung(?:snummer|s-?nr\.?)?|invoice|receipt|quittung|beleg|re\.?|nr\.?|no\.?|#)\s*[:#]?\s*(?:nr\.?\s*)?([A-Z]{0,4}[-/]?\d[\dA-Z\-\/]{2,24})/i;
function belegNummerHinweis(e) {
  if (!e || e.nummer || e.quelle !== "email") return null;
  const m = String(e.titel || "").match(BELEG_NR_RE);
  if (!m) return null;
  const n = m[1].replace(/[-/]+$/, "");
  return n.replace(/\D/g, "").length >= 3 && !/^(19|20)\d\d$/.test(n) ? n : null;
}
const belegNorm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/(rechnung|invoice|ihre|your|zahlungserinnerung|mahnung|reminder|beleg|nr\.?|no\.?|#|:)/g, " ")
    .replace(/[^a-z0-9äöüß]+/g, " ")
    .trim();
const BELEG_ZAHLUNG_RE = /zahlungsbest[äa]tigung|zahlung (erhalten|eingegangen|bestätigt)|payment (received|confirmation|successful)|quittung|receipt|erfolgreich bezahlt/i;
function belegHinweise(e, T = S) {
  const H = [];
  const nr = belegNummerHinweis(e);
  if (nr) H.push({ k: "nr", text: "Mögliche Rechnungsnummer laut Betreff: " + nr + " (unbestätigt – bitte in der E-Mail prüfen)", nr });
  const andere = belegLive(T).filter((x) => x.id !== e.id && x.zustand !== "verworfen");
  const tage = (a, b) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 864e5 : 999);
  const eNr = e.nummer || nr;
  const dup = andere.find((x) => (e.ref && x.ref === e.ref) || (eNr && (x.nummer || belegNummerHinweis(x)) === eNr && (!e.von || x.von === e.von)) || (e.von && x.von === e.von && x.kategorie === e.kategorie && belegNorm(x.titel) === belegNorm(e.titel) && belegNorm(e.titel) && tage(x.datum, e.datum) <= 14));
  if (dup) H.push({ k: "dup", id: dup.id, text: "Möglicherweise doppelt: „" + dup.titel + "“ vom " + (dup.datum ? fmt(dup.datum) : UNBEKANNT) + (dup.zustand === "uebernommen" ? " (bereits übernommen)" : "") });
  if (e.von && e.kategorie === "mahnung") {
    const re = andere.filter((x) => x.von === e.von && x.kategorie === "rechnung" && (!x.datum || !e.datum || x.datum <= e.datum)).sort((a, b) => String(b.datum).localeCompare(String(a.datum)))[0];
    if (re) H.push({ k: "bezug", id: re.id, text: "Gehört vermutlich zur Rechnung vom " + (re.datum ? fmt(re.datum) : UNBEKANNT) + " (" + (re.zustand === "uebernommen" ? "übernommen" : "Entwurf") + ") – gleicher Absender, Bezug unbestätigt" });
  }
  // ab 2.39: Zahlungsbestätigung ↔ Rechnung (gleicher Absender) – keine zweite Ausgabe
  if (BELEG_ZAHLUNG_RE.test(e.titel || "")) {
    const re = andere.filter((x) => (!e.von || x.von === e.von) && !BELEG_ZAHLUNG_RE.test(x.titel || "") && x.kategorie !== "mahnung" && (!x.datum || !e.datum || x.datum <= e.datum)).sort((a, b) => String(b.datum).localeCompare(String(a.datum)))[0];
    H.push({ k: "zahlung", id: re ? re.id : null, text: "Sieht nach einer Zahlungsbestätigung aus" + (re ? " – gehört vermutlich zur Rechnung vom " + (re.datum ? fmt(re.datum) : UNBEKANNT) + " (gleicher Absender, Bezug unbestätigt)" : "") + ". Nicht als zweite Ausgabe erfassen; bei der Rechnung den Status „bezahlt“ setzen." });
  }
  // ab 2.39: Empfangsdatum der E-Mail ist keine Zahlungsfrist
  if (e.frist && e.datum && e.frist === e.datum && e.quelle === "email") H.push({ k: "frist", text: "Zahlungsfrist ist gleich dem Eingangsdatum der E-Mail – vermutlich nicht die echte Frist; bitte im Beleg prüfen." });
  if (e.von && e.kategorie !== "mahnung") {
    const mon = new Set(belegLive(T).filter((x) => x.von === e.von && x.kategorie === "rechnung" && x.datum).map((x) => x.datum.slice(0, 7)));
    const fix = finLive(T).some((f) => f.rhythmus && f.art === "ausgabe" && String(f.text || "").toLowerCase().includes(e.von.split(".").slice(-2, -1)[0] || "§"));
    if (mon.size >= 3 && !fix) H.push({ k: "wdh", text: "Rechnungen dieses Absenders in " + mon.size + " verschiedenen Monaten – vermutlich laufende Kosten (unbestätigt); beim Übernehmen als wiederkehrend erfassen?" });
  }
  return H;
}
/* Zusammenfassung für Wochenplan und Postfach: nur Anzahlen, keine Betreffzeilen */
function belegLage(T = S) {
  const O = belegOffen(T);
  let dup = 0,
    mahn = 0,
    frist = 0;
  const t = today();
  for (const e of O) {
    if (belegHinweise(e, T).some((h) => h.k === "dup")) dup++;
    if (e.kategorie === "mahnung") mahn++;
    if (e.frist && e.frist <= addDays(t, 7)) frist++;
  }
  return { offen: O.length, dup, mahn, frist };
}
/* Entwurf übernehmen: nur mit Art, Betrag und Datum. „bezahlt“ → gebuchter Posten am Datum; „offen“/unbekannt →
   geplanter Posten zur Frist (oder zum Datum), damit er in Liquidität und Prognose erscheint, aber nicht als gebucht. */
/* ab 2.45: Zuordnung Rechnung ↔ Zahlungsbestätigung. Gleicher Absender oder zeitliche Nähe allein sind nie eine endgültige
   Zuordnung – „zusammengehörig“ nur bei übereinstimmender Rechnungs- bzw. Zahlungsnummer; sonst „möglich“ oder „unklar“. */
const BELEG_ZUORD = {
  neu: "Neue Rechnung",
  moeglich: "Mögliche Zahlungsbestätigung zu einer Rechnung",
  bestaetigt: "Zahlungsbestätigung – Rechnung eindeutig (gleiche Nummer)",
  erfasst: "Möglicherweise bereits erfasste Ausgabe",
  zusammen: "Eindeutig zusammengehörige Dokumente",
  unklar: "Unklare Zuordnung – gemeinsam prüfen",
  mahnung: "Mahnung",
};
function belegZuordnung(e, T = S) {
  const art = belegArt(e.titel, e.von, e.kategorie);
  if (art === "mahnung") return { k: "mahnung", art };
  const nr = e.nummer || belegNummerHinweis(e);
  const tage = (a, b) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 864e5 : 999);
  const andere = belegLive(T).filter((x) => x.id !== e.id && x.zustand !== "verworfen" && x.von && x.von === e.von);
  const nrVon = (x) => x.nummer || belegNummerHinweis(x);
  if (art === "zahlung") {
    const R = andere.filter((x) => belegArt(x.titel, x.von, x.kategorie) === "rechnung");
    const gleich = nr && R.find((x) => nrVon(x) === nr);
    if (gleich) return { k: "bestaetigt", art, bezug: gleich };
    const nah = R.filter((x) => tage(x.datum, e.datum) <= 10);
    return nah.length === 1 ? { k: "moeglich", art, bezug: nah[0] } : { k: "unklar", art, kandidaten: nah };
  }
  if (art === "rechnung") {
    const Z = andere.filter((x) => belegArt(x.titel, x.von, x.kategorie) === "zahlung");
    const gleich = nr && Z.find((x) => nrVon(x) === nr);
    if (gleich) return { k: "zusammen", art, bezug: gleich };
    const stamm = (e.von || "").split(".").slice(-2, -1)[0] || "§";
    const fin = typeof finLive === "function" ? finLive(T).find((f) => f.art === "ausgabe" && !f.plan && tage(f.datum, e.datum) <= 10 && String(f.text || "").toLowerCase().includes(stamm)) : null;
    if (fin) return { k: "erfasst", art, fin };
    return { k: "neu", art };
  }
  return { k: "unklar", art };
}
function belegZuFin(e, angaben) {
  const a = { ...e, ...angaben };
  if (!a.art || !(Number(a.betrag) > 0) || !DATE_RE.test(a.datum || "")) return { ok: false, error: "Für die Übernahme fehlen Art, Betrag oder Datum" };
  // ab 2.45: Zahlungsbestätigung zu einer bereits übernommenen Rechnung → keine zweite Ausgabe (Doppelbuchung verhindern)
  if (a.art === "ausgabe" && e && e.id && typeof S !== "undefined") {
    const z = belegZuordnung(e, S);
    if ((z.k === "bestaetigt" || z.k === "moeglich") && z.bezug && z.bezug.zustand === "uebernommen")
      return { ok: false, error: "Diese Zahlungsbestätigung gehört " + (z.k === "bestaetigt" ? "" : "vermutlich ") + "zur bereits übernommenen Rechnung „" + z.bezug.titel + "“. Keine zweite Ausgabe: dort den Status „bezahlt“ setzen und diesen Entwurf verwerfen." };
  }
  const bezahlt = a.status === "bezahlt";
  const fin = cleanFin({
    id: "fi-" + uid(),
    art: a.art,
    betrag: Number(a.betrag),
    datum: bezahlt ? a.datum : a.frist || a.datum,
    kat: a.kat,
    text: a.titel + (a.nummer ? " (Nr. " + a.nummer + ")" : ""),
    plan: !bezahlt,
    quelle: "manuell",
  });
  return fin ? { ok: true, fin } : { ok: false, error: "Ungültiger Eintrag" };
}

/* ---------- Monatsabschluss ---------- */
const mabKey = (m) => "mab-" + m;
const monatsEnde = (m) => {
  const [y, mo] = m.split("-").map(Number);
  return m + "-" + String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0");
};
function monthClose(T = S, m, t = today()) {
  m = m || ymAdd(ym(t), -1);
  const von = m + "-01",
    bis = monatsEnde(m);
  const L = finLive(T),
    B = L.filter((r) => r.art !== "stand");
  const sum = (mm) => {
    const a = mm + "-01",
      b = monatsEnde(mm);
    const o = { ein: 0, aus: 0, fix: 0, var: 0, kat: {} };
    for (const r of B) {
      if (r.plan) continue;
      for (const d of finDates(r, a, b)) {
        if (r.art === "einnahme") o.ein += r.betrag;
        else o.aus += r.betrag;
        if (r.art === "ausgabe") o[r.rhythmus ? "fix" : "var"] += r.betrag;
        const k = r.art + ":" + r.kat;
        o.kat[k] = (o.kat[k] || 0) + r.betrag;
      }
    }
    for (const k of ["ein", "aus", "fix", "var"]) o[k] = Math.round(o[k] * 100) / 100;
    o.erg = Math.round((o.ein - o.aus) * 100) / 100;
    return o;
  };
  const cur = sum(m),
    prev = sum(ymAdd(m, -1));
  const vor3 = [1, 2, 3].map((i) => sum(ymAdd(m, -i))).filter((x) => x.ein || x.aus);
  const avg = (k) => (vor3.length ? Math.round((vor3.reduce((s, x) => s + x[k], 0) / vor3.length) * 100) / 100 : null);
  const kat = Object.entries(cur.kat)
    .map(([k, v]) => ({ art: k.split(":")[0], kat: k.slice(k.indexOf(":") + 1), betrag: Math.round(v * 100) / 100 }))
    .sort((a, b) => b.betrag - a.betrag);
  const geplant = B.filter((r) => r.plan && finDates(r, von, bis).length).map((r) => ({ art: r.art, kat: r.kat, betrag: r.betrag, datum: finDates(r, von, bis)[0], text: r.text }));
  const standEnde = L.some((r) => r.art === "stand" && r.datum <= bis) ? finCalc(T, bis).stand : null;
  // Checkliste (nur überprüfbare Punkte)
  const abgleich = L.filter((r) => r.art === "stand" && r.datum >= addDays(bis, -3) && r.datum <= addDays(bis, 10));
  const entw = belegOffen(T).filter((e) => !e.datum || (e.datum >= von && e.datum <= bis));
  const sonst = B.filter((r) => !r.plan && /^Sonstige/.test(r.kat) && finDates(r, von, bis).length);
  const check = [
    { k: "stand", ok: abgleich.length > 0, t: abgleich.length ? "Kontostand zum Monatsende abgeglichen (" + fmt(abgleich[abgleich.length - 1].datum) + ")" : "Kontostand zum Monatsende eintragen (zwischen " + fmt(addDays(bis, -3)) + " und " + fmt(addDays(bis, 10)) + ")" },
    { k: "entwurf", ok: !entw.length, t: entw.length ? pl(entw.length, "Finanz-Entwurf", "Finanz-Entwürfe") + " aus Belegen prüfen und übernehmen oder verwerfen" : "Keine offenen Finanz-Entwürfe für den Monat" },
    { k: "sonst", ok: sonst.length <= 2, t: sonst.length ? sonst.length + " Posten unter „Sonstige“ – genauer zuordnen, falls möglich" : "Alle Posten einer Kategorie zugeordnet" },
    { k: "geplant", ok: !geplant.length, t: geplant.length ? (geplant.length === 1 ? "1 geplanter Posten" : geplant.length + " geplante Posten") + " im Monat – eingetreten? Dann als gebucht erfassen, sonst Datum anpassen" : "Keine offenen geplanten Posten im Monat" },
  ];
  const sc = typeof stripeCheck === "function" ? stripeCheck(m, T) : null; // ab 2.34: Abgleich mit Stripe (nur mit echten Daten)
  if (sc) check.push(sc);
  const laufend = m >= ym(t);
  return { m, von, bis, laufend, cur, prev, avg: { ein: avg("ein"), aus: avg("aus"), erg: avg("erg") }, kat, geplant, standEnde, check, offen: check.filter((c) => !c.ok).length, erledigt: !!(T.suggest && T.suggest[mabKey(m)]), leer: !cur.ein && !cur.aus && !geplant.length };
}

/* ---------- Finanzanalysen (Einschätzungen, nachvollziehbar) ---------- */
function finAnalyse(T = S, t = today()) {
  const c = finCalc(T, t);
  const m = monthClose(T, ymAdd(ym(t), -1), t);
  const A = [];
  const add = (k, art, text) => A.push({ k, art, text });
  if (c.aus3 != null && c.aus3 > 0) {
    add("deckung", "fakt", "Kostendeckung (Ø 3 abgeschlossene Monate): " + c.kostendeckung + " % – Einnahmen " + eur(c.ein3) + " zu Ausgaben " + eur(c.aus3) + " je Monat.");
    if (c.ergebnis3 < 0) add("luecke", "fakt", "Zur Deckung fehlen im Schnitt " + eur(-c.ergebnis3) + " je Monat.");
    const fixQ = c.fixAus > 0 ? Math.round((c.fixAus / c.aus3) * 100) : 0;
    if (!c.fixN) add("fix", "annahme", "Laufende (feste) Kosten: nicht erfasst – Fixkostenanteil unbekannt.");
    else add("fix", "fakt", "Laufende (feste) Kosten: " + eur(c.fixAus) + " je Monat = etwa " + Math.min(100, fixQ) + " % der Ausgaben." + (fixQ >= 70 ? " Hoher Fixkostenanteil: Einsparungen wirken dauerhaft, Spielraum kurzfristig gering (Einschätzung)." : ""));
  }
  const tickets = m.kat.find((x) => x.art === "einnahme" && x.kat === "Meetup-Tickets"),
    raum = m.kat.find((x) => x.art === "ausgabe" && x.kat === "Location und Raummiete");
  if (tickets || raum) add("meetup", "fakt", "Meetup im " + ymName(m.m) + ": Tickets " + eur(tickets ? tickets.betrag : 0) + ", Raumkosten " + eur(raum ? raum.betrag : 0) + (tickets && raum ? " → Deckung " + Math.round((tickets.betrag / raum.betrag) * 100) + " %." : "."));
  const top = m.kat.filter((x) => x.art === "ausgabe").slice(0, 3);
  if (top.length && m.cur.aus > 0) add("top", "fakt", "Größte Ausgaben im " + ymName(m.m) + ": " + top.map((x) => x.kat + " " + Math.round((x.betrag / m.cur.aus) * 100) + " %").join(", ") + ".");
  if (m.avg.aus != null && m.cur.aus > 0) {
    const d = Math.round(((m.cur.aus - m.avg.aus) / (m.avg.aus || 1)) * 100);
    if (Math.abs(d) >= 20 && Math.abs(m.cur.aus - m.avg.aus) >= 50) add("abw", "fakt", "Ausgaben im " + ymName(m.m) + " " + (d > 0 ? "+" : "") + d + " % gegenüber dem Durchschnitt der Vormonate (" + eur(m.avg.aus) + ").");
  }
  if (typeof stripeAnalyse === "function") for (const x of stripeAnalyse(m.m)) add(x.k, x.art, x.text); // ab 2.34
  if (c.reichweite != null) add("reich", "einschaetzung", "Reichweite der Liquidität ca. " + c.reichweite.toFixed(1).replace(".", ",") + " Monate bei gleichbleibendem Verlauf (Einschätzung).");
  return A;
}

/* Befund: Monatsabschluss bereit (ab dem 1. des Folgemonats, bis festgehalten) */
function mabFindings(add, T = S, t = today()) {
  if (!finLive(T).length) return;
  const m = ymAdd(ym(t), -1),
    r = monthClose(T, m, t);
  if (r.leer || r.erledigt) return;
  add("fin-mab", "fin", 1, "fakt", "Monatsabschluss " + ymName(m) + " bereit", "Unter „Mehr › Finanzen › Monatsabschluss“ prüfen und festhalten.", [r.offen ? pl(r.offen, "Punkt", "Punkte") + " der Checkliste offen" : "Checkliste vollständig", "Ergebnis " + eur(r.cur.erg)], "more");
  const n = belegOffen(T).length;
  if (n) add("fin-belege", "fin", 1, "fakt", pl(n, "Finanz-Entwurf", "Finanz-Entwürfe") + " aus Belegen offen", "Betrag, Art und Status ergänzen und übernehmen oder verwerfen (Mehr › Finanzen › Belege).", ["Angaben aus E-Mail-Kopfzeilen sind unbekannt, bis du sie ergänzt."], "more");
}

/* Text (Monatsabschluss kopieren/ablegen) – ohne Entwurfsinhalte, ohne Buchungstexte */
function monthCloseText(r) {
  const z = (x) => (x == null ? "–" : eur(x));
  return [
    "Monatsabschluss " + ymName(r.m) + (r.laufend ? " (Monat läuft noch)" : ""),
    "",
    "Einnahmen: " + z(r.cur.ein) + " (Vormonat " + z(r.prev.ein) + ", Ø 3 Monate " + z(r.avg.ein) + ")",
    "Ausgaben: " + z(r.cur.aus) + " (Vormonat " + z(r.prev.aus) + ", Ø 3 Monate " + z(r.avg.aus) + ")",
    "  davon laufend " + z(r.cur.fix) + ", einmalig " + z(r.cur.var),
    "Ergebnis: " + z(r.cur.erg) + " (Vormonat " + z(r.prev.erg) + ", Ø 3 Monate " + z(r.avg.erg) + ")",
    "Kontostand Monatsende (berechnet): " + z(r.standEnde),
    "",
    "NACH KATEGORIEN",
    ...(r.kat.length ? r.kat.map((x) => "- " + (x.art === "einnahme" ? "+" : "−") + " " + x.kat + ": " + eur(x.betrag)) : ["- keine gebuchten Posten"]),
    "",
    "CHECKLISTE",
    ...r.check.map((c) => (c.ok ? "✓ " : "○ ") + c.t),
    ...(typeof stripeAnalyse === "function" && stripeAnalyse(r.m).length ? ["", "STRIPE (nur lesend, Summen)", ...stripeAnalyse(r.m).map((x) => "- " + x.text)] : []),
  ].join("\n");
}

/* ---------- Ansichten ---------- */
let MAB_M = null,
  BELEG_EDIT = null;
function mabSheet(m) {
  MAB_M = m || MAB_M || ymAdd(ym(today()), -1);
  const r = monthClose(S, MAB_M);
  const A = finAnalyse();
  const z = (x) => (x == null ? "–" : eur(x));
  const zeile = (n, a, b, c, neg) => `<div class="mabzeile"><div class="row sp" style="flex-wrap:nowrap"><span>${n}</span><b class="${neg ? "neg" : ""}">${a}</b></div><div class="mut">Vormonat ${b} · Ø 3 Monate ${c}</div></div>`;
  sheet(`<h1>Monatsabschluss</h1><p class="mut">Aus deinen Einträgen unter „Finanzen“ berechnet. Bewertungen sind Einschätzungen. Nur auf deinen Geräten.</p>
<div class="row"><button class="s" data-a="mabPrev">‹ Vormonat</button><b style="flex:1;text-align:center" id="mabMonat">${esc(ymName(r.m))}${r.laufend ? " (läuft)" : ""}</b><button class="s" data-a="mabNext"${r.m >= ym(today()) ? " disabled" : ""}>Nächster ›</button></div>
<div class="card" id="mabZahlen">${zeile("Einnahmen", z(r.cur.ein), z(r.prev.ein), z(r.avg.ein))}${zeile("Ausgaben", z(r.cur.aus), z(r.prev.aus), z(r.avg.aus))}${zeile("Ergebnis", z(r.cur.erg), z(r.prev.erg), z(r.avg.erg), r.cur.erg < 0)}
<p class="mut">Davon laufende Kosten ${z(r.cur.fix)}, einmalige ${z(r.cur.var)} · Kontostand Monatsende (berechnet): ${z(r.standEnde)}</p></div>
<h2>Nach Kategorien</h2><div class="card" id="mabKat">${r.kat.length ? r.kat.map((x) => `<div class="row sp mabkat" style="flex-wrap:nowrap"><span>${x.art === "einnahme" ? "+" : "−"} ${esc(x.kat)}</span><b class="${x.art === "ausgabe" ? "neg" : ""}">${eur(x.betrag)}</b></div>`).join("") : '<p class="mut">Keine gebuchten Posten in diesem Monat.</p>'}</div>
${typeof stripeMabHtml === "function" ? stripeMabHtml(r.m) : ""}
<h2>Checkliste</h2><div class="card" id="mabCheck">${r.check.map((c) => `<div class="mabcheck">${c.ok ? "✅" : "○"} ${esc(c.t)}</div>`).join("")}</div>
${A.length ? `<h2>Analyse</h2><div class="card" id="finAnalyse">${A.map((x) => `<p class="mabana">${esc(x.text)}</p>`).join("")}</div>` : ""}
<div class="row">${r.laufend ? "" : r.erledigt ? '<span class="mut" id="mabDone">✅ Festgehalten</span>' : '<button class="p" data-a="mabDone">Abschluss festhalten</button>'}<button data-a="mabCopy">Als Text kopieren</button><button data-a="belege">Belege (${belegOffen().length})</button><button data-a="fin">Zurück</button></div>`);
}
function belegSheet() {
  const L = belegLive()
    .slice()
    .sort((a, b) => (a.zustand === "entwurf" ? 0 : 1) - (b.zustand === "entwurf" ? 0 : 1) || String(b.datum).localeCompare(String(a.datum)));
  const item = (e) => {
    const f = belegFehlt(e);
    return `<div class="card belegitem${e.zustand === "entwurf" ? "" : " mut"}"><div><b>${esc(e.titel)}</b><div class="mut">${esc(BELEG_KAT[e.kategorie])} · ${e.datum ? fmt(e.datum) : "Datum " + UNBEKANNT}${e.von ? " · " + esc(e.von) : ""} · ${e.zustand === "entwurf" ? "Entwurf" : e.zustand === "uebernommen" ? "übernommen" : "verworfen" + (belegFalschGrund(e) ? " – automatisch, " + esc(belegFalschGrund(e)) : "")}</div>${e.zustand === "entwurf" ? `<div class="mut belegzu">Einordnung: ${esc(BELEG_ZUORD[belegZuordnung(e).k])}</div><div class="mut belegfehlt">Unbekannt: ${esc(f.join(", ") || "–")}</div>${belegHinweise(e)
          .map((h) => `<div class="mut beleghinweis" data-k="${h.k}">ⓘ ${esc(h.text)}</div>`)
          .join("")}` : ""}</div>${e.zustand === "entwurf" ? `<button data-a="belEdit" data-id="${esc(e.id)}">Prüfen</button>` : ""}</div>`;
  };
  sheet(`<h1>Belege und Finanz-Entwürfe</h1><p class="mut">Entwürfe entstehen automatisch aus den Kopfzeilen von E-Mails, die der Hintergrund-Agent als Rechnung oder Mahnung erkennt. Betrag, Rechnungsnummer, Zahlungsstatus und Frist sind dort <b>unbekannt</b> – die App rät nichts. Ein Finanzeintrag entsteht erst, wenn du die Angaben ergänzt und übernimmst.</p>
<div class="row"><button data-a="belNeu">+ Beleg manuell</button></div>
${typeof belegBuendelHtml === "function" ? belegBuendelHtml() : ""}${L.length ? L.map(item).join("") : '<p class="mut" id="belegLeer">Noch keine Entwürfe.</p>'}<div class="row"><button data-a="fin">Zurück zu Finanzen</button></div>`);
}
function belegForm(e) {
  BELEG_EDIT = e.id;
  const u = (x) => (x == null || x === "" ? "" : esc(String(x)));
  const art = e.art || "ausgabe";
  sheet(`<h1>Beleg prüfen</h1><div class="card belegkopf"><b>${esc(e.titel)}</b><div class="mut">${esc(BELEG_KAT[e.kategorie])}${e.von ? " · Absender-Domain " + esc(e.von) : ""}${e.quelle === "email" ? " · aus E-Mail-Kopfzeilen" : ""}</div>${e.kategorie === "mahnung" ? '<p class="mut">Hinweis: Eine Mahnung deutet auf eine offene Zahlung hin – bitte in der E-Mail selbst prüfen.</p>' : ""}</div>
${(() => {
    const H = belegHinweise(e);
    return H.length ? `<div class="card" id="belHinweise">${H.map((h) => `<p class="mut beleghinweis" data-k="${h.k}">ⓘ ${esc(h.text)}</p>`).join("")}${H.some((h) => h.k === "nr") ? `<button class="s" data-a="belNrEinsetzen">Nummer aus Betreff einsetzen (prüfen!)</button>` : ""}</div>` : "";
  })()}
<p class="mut">Leere Felder bleiben <b>unbekannt</b>. Für die Übernahme sind Art, Betrag und Datum nötig.</p>
<label for="belArt">Art</label><select id="belArt"><option value=""${e.art ? "" : " selected"}>unbekannt</option><option value="ausgabe"${e.art === "ausgabe" ? " selected" : ""}>Ausgabe</option><option value="einnahme"${e.art === "einnahme" ? " selected" : ""}>Einnahme</option></select>
<label for="belBetrag">Betrag in €</label><input id="belBetrag" inputmode="decimal" placeholder="unbekannt" value="${e.betrag == null ? "" : String(e.betrag).replace(".", ",")}">
<label for="belDatum">Belegdatum</label><input id="belDatum" type="date" value="${u(e.datum)}">
<label for="belNummer">Rechnungsnummer</label><input id="belNummer" placeholder="unbekannt" value="${u(e.nummer)}">
<label for="belStatus">Zahlungsstatus</label><select id="belStatus"><option value=""${e.status ? "" : " selected"}>unbekannt</option><option value="offen"${e.status === "offen" ? " selected" : ""}>offen</option><option value="bezahlt"${e.status === "bezahlt" ? " selected" : ""}>bezahlt</option></select>
<label for="belFrist">Zahlungsfrist</label><input id="belFrist" type="date" value="${u(e.frist)}">
<label for="belKat">Kategorie (für die Übernahme)</label><select id="belKat">${FIN_KAT[art].map((k) => `<option>${esc(k)}</option>`).join("")}</select>
<div class="row"><button class="p" data-a="belUebernehmen">Übernehmen</button><button data-a="belSpeichern">Als Entwurf speichern</button><button data-a="belVerwerfen">Verwerfen</button><button data-a="belege">Zurück</button></div>`);
}
const belegFromForm = () => ({ art: val("belArt") || null, betrag: val("belBetrag").trim() ? finNum(val("belBetrag")) : null, datum: val("belDatum") || "", nummer: val("belNummer").trim() || null, status: val("belStatus") || null, frist: val("belFrist") || null, kat: val("belKat") });

async function monatAction(a, id) {
  if (a === "mab") return (MAB_M = null), mabSheet();
  if (a === "mabPrev" || a === "mabNext") return mabSheet(ymAdd(MAB_M, a === "mabPrev" ? -1 : 1));
  if (a === "mabCopy") {
    try {
      await navigator.clipboard.writeText(monthCloseText(monthClose(S, MAB_M)));
      toast("Monatsabschluss kopiert");
    } catch {
      toast("Kopieren nicht möglich");
    }
    return;
  }
  if (a === "mabDone") {
    const r = await act("fin.edit", "gruender", () => {
      S.suggest = S.suggest || {};
      S.suggest[mabKey(MAB_M)] = { until: addDays(today(), 400), mode: "nope", at: Date.now(), sev: 1, n: 1 };
      return { ok: true, detail: "Monatsabschluss " + MAB_M + " festgehalten" };
    });
    if (r && r.ok !== false) await save(), render();
    return mabSheet();
  }
  if (a === "belege") return belegSheet();
  if (a === "belNrEinsetzen") {
    // setzt nur das Eingabefeld – gespeichert wird erst mit „Als Entwurf speichern“ oder „Übernehmen“
    const e = belegLive().find((x) => x.id === BELEG_EDIT);
    const nr = e && belegNummerHinweis(e);
    const el = document.getElementById("belNummer");
    if (nr && el && !el.value.trim()) el.value = nr;
    return;
  }
  if (a === "belNeu") {
    const e = cleanBeleg({ id: "be-" + uid(), quelle: "manuell", titel: "Beleg", kategorie: "beleg", datum: today(), erstellt: Date.now() });
    return belegForm(e);
  }
  if (a === "belEdit") {
    const e = belegLive().find((x) => x.id === id);
    return e ? belegForm(e) : belegSheet();
  }
  if (a === "belSpeichern" || a === "belUebernehmen" || a === "belVerwerfen") {
    const alt = belegLive().find((x) => x.id === BELEG_EDIT);
    const f = belegFromForm();
    if (f.betrag != null && !(f.betrag > 0)) return toast("Bitte einen gültigen Betrag eingeben oder das Feld leer lassen");
    const basis = alt || cleanBeleg({ id: BELEG_EDIT, quelle: "manuell", titel: "Beleg", kategorie: "beleg", erstellt: Date.now() });
    let fin = null;
    if (a === "belUebernehmen") {
      const z = belegZuFin(basis, f);
      if (!z.ok) return toast(z.error);
      fin = z.fin;
    }
    const r = await act("fin.edit", "gruender", () => {
      const e = cleanBeleg({ ...basis, ...f, zustand: a === "belUebernehmen" ? "uebernommen" : a === "belVerwerfen" ? "verworfen" : "entwurf", finId: fin ? fin.id : basis.finId });
      if (!Array.isArray(S.belege)) S.belege = [];
      touch(e);
      const i = S.belege.findIndex((x) => x.id === e.id);
      i < 0 ? S.belege.push(e) : (S.belege[i] = e);
      if (fin) {
        if (!Array.isArray(S.fin)) S.fin = [];
        touch(fin);
        S.fin.push(fin);
      }
      return { ok: true, detail: a === "belUebernehmen" ? "Finanz-Entwurf übernommen (" + (fin.plan ? "geplant" : "gebucht") + ")" : a === "belVerwerfen" ? "Finanz-Entwurf verworfen" : "Finanz-Entwurf gespeichert" };
    });
    if (r && r.ok !== false) await save(), render();
    toast(a === "belUebernehmen" ? (fin.plan ? "Als geplanter Posten übernommen" : "Als gebuchter Posten übernommen") : a === "belVerwerfen" ? "Verworfen" : "Entwurf gespeichert");
    return belegSheet();
  }
}
