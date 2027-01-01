/* Finanzen (ab 2.21, Datenversion 6): Einnahmen, Ausgaben, laufende Kosten, Kontostand, Liquidität, Wirtschaftlichkeit
   und Prognose – ausschließlich auf deinen Geräten (Synchronisierung Ende-zu-Ende verschlüsselt).
   Es gibt KEINE Bankverbindung und KEINE Zahlungen: Die App liest nur, was du einträgst oder als CSV-Datei auf dem Gerät
   einliest. „Zahlungen auslösen“ und „Bankzugang einrichten“ sind Stufe 3 (nie automatisch, technisch abgelehnt).
   Für die KI gehen nur zusammengefasste Werte (Summen je Monat und Kategorie), nie einzelne Buchungstexte. */
const FIN_ART = { einnahme: "Einnahme", ausgabe: "Ausgabe", stand: "Kontostand" };
const FIN_KAT = {
  einnahme: ["Meetup-Tickets", "Kooperationen", "Förderung", "Sonstige Einnahmen"],
  ausgabe: ["Location und Raummiete", "Marketing", "Software und IT", "Zahlungsgebühren", "Versicherung", "Steuern und Abgaben", "Honorare und Personal", "Material und Verpflegung", "Sonstige Ausgaben"],
  stand: ["Geschäftskonto"],
};
const FIN_RHY = { "": "einmalig", monat: "monatlich", quartal: "vierteljährlich", jahr: "jährlich" };
const FIN_STEP = { monat: 1, quartal: 3, jahr: 12 };
const FIN_MAX = 5000;
const eur = (x) => (x == null || !isFinite(x) ? "–" : Number(x).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €");
const ym = (d) => String(d).slice(0, 7);
const ymAdd = (m, n) => {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};
/* ab 2.36.1: ausgeschriebener Monat („Dezember“, aus einem anderen Jahr „Dezember 2025“) für Fließtext */
const ymLang = (m) => new Date(m + "-15T12:00").toLocaleDateString("de-DE", m.slice(0, 4) === today().slice(0, 4) ? { month: "long" } : { month: "long", year: "numeric" });
const ymName = (m) => new Date(m + "-15T12:00").toLocaleDateString("de-DE", { month: "short", year: "2-digit" });
/* IBAN, Kartennummern und lange Ziffernfolgen nie speichern (Buchungstexte aus Bankexporten) */
const finClean = (t) =>
  String(t == null ? "" : t)
    .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b/g, "[IBAN entfernt]")
    .replace(/\b\d{8,}\b/g, "[Nummer entfernt]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[E-Mail entfernt]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

/* Eingangsprüfung (Backup, Synchronisierung) */
function cleanFin(r) {
  if (!r || typeof r !== "object" || !isId(r.id) || !FIN_ART[r.art]) return null;
  const b = Number(r.betrag);
  if (!isFinite(b) || Math.abs(b) > 1e9 || (r.art !== "stand" && b < 0)) return null;
  if (!DATE_RE.test(r.datum || "")) return null;
  return {
    id: r.id,
    art: r.art,
    betrag: Math.round(b * 100) / 100,
    datum: r.datum,
    kat: FIN_KAT[r.art].includes(r.kat) ? r.kat : FIN_KAT[r.art][FIN_KAT[r.art].length - 1],
    text: finClean(r.text),
    rhythmus: r.art !== "stand" && FIN_STEP[r.rhythmus] ? r.rhythmus : "",
    bis: optDate(r.bis),
    plan: r.art !== "stand" && r.plan === true,
    quelle: r.quelle === "csv" || r.quelle === "stripe" ? r.quelle : "manuell", // ab 2.34: „stripe“ (Übernahme der Monatssummen); ältere Versionen zeigen „manuell“
    deleted: !!r.deleted,
    updatedAt: optNum(r.updatedAt) || 0,
    revs: revList(r.revs),
  };
}
const finLive = (T = S) => (Array.isArray(T.fin) ? T.fin : []).filter((r) => !r.deleted);

/* Alle Buchungstage eines Eintrags zwischen from und to (einschließlich; wiederkehrende Posten je Rhythmus) */
function finDates(r, from, to) {
  if (!r.rhythmus) return r.datum >= from && r.datum <= to ? [r.datum] : [];
  const out = [],
    day = Number(r.datum.slice(8, 10));
  for (let i = 0, m = ym(r.datum); i < 600; i++, m = ymAdd(m, FIN_STEP[r.rhythmus])) {
    const last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate();
    const d = m + "-" + String(Math.min(day, last)).padStart(2, "0");
    if (d > to || (r.bis && d > r.bis)) break;
    if (d >= from) out.push(d);
  }
  return out;
}
const sign = (r) => (r.art === "einnahme" ? 1 : -1);

/* Zentrale Auswertung. Alles nachvollziehbar aus den Einträgen; Prognosen sind Einschätzungen. */
function finCalc(T = S, t = today()) {
  const L = finLive(T),
    B = L.filter((r) => r.art !== "stand");
  const curM = ym(t);
  const months = Array.from({ length: 12 }, (_, i) => ymAdd(curM, i - 11));
  const per = Object.fromEntries(months.map((m) => [m, { ein: 0, aus: 0, var: 0, fix: 0 }]));
  const kat90 = {},
    from90 = new Date(new Date(t + "T12:00") - 90 * 864e5).toLocaleDateString("sv-SE");
  let ein90 = 0,
    aus90 = 0;
  for (const r of B) {
    if (r.plan) continue;
    for (const d of finDates(r, months[0] + "-01", t)) {
      const p = per[ym(d)];
      if (!p) continue;
      if (r.art === "einnahme") p.ein += r.betrag;
      else p.aus += r.betrag;
      p[r.rhythmus ? "fix" : "var"] += sign(r) * r.betrag;
      if (d >= from90) {
        if (r.art === "einnahme") ein90 += r.betrag;
        else (aus90 += r.betrag), (kat90[r.kat] = (kat90[r.kat] || 0) + r.betrag);
      }
    }
  }
  // laufende Kosten und Einnahmen je Monat (wiederkehrend, noch aktiv)
  const aktiv = B.filter((r) => r.rhythmus && !r.plan && (!r.bis || r.bis >= t));
  const proMonat = (art) => aktiv.filter((r) => r.art === art).reduce((s, r) => s + r.betrag / FIN_STEP[r.rhythmus], 0);
  const fixAus = proMonat("ausgabe"),
    fixEin = proMonat("einnahme");
  // Anzahl erfasster wiederkehrender Posten: ohne Einträge ist „0 €“ keine Aussage, sondern unbekannt
  const fixN = aktiv.filter((r) => r.art === "ausgabe").length;
  // Kontostand: letzter eingetragener Stand + alle gebuchten Bewegungen danach (bis heute)
  const st = L.filter((r) => r.art === "stand" && r.datum <= t).sort((a, b) => a.datum.localeCompare(b.datum) || a.updatedAt - b.updatedAt).pop() || null;
  let stand = null;
  if (st) {
    stand = st.betrag;
    const nach = new Date(new Date(st.datum + "T12:00").getTime() + 864e5).toLocaleDateString("sv-SE");
    for (const r of B) if (!r.plan) for (const d of finDates(r, nach, t)) stand += sign(r) * r.betrag;
    stand = Math.round(stand * 100) / 100;
  }
  // abgeschlossene Monate (ohne den laufenden): Ergebnis, Kostendeckung, variable Posten
  const done = months.slice(-4, -1).filter((m) => B.some((r) => !r.plan && r.datum.slice(0, 7) <= m));
  const avg = (f) => (done.length ? done.reduce((s, m) => s + f(per[m]), 0) / done.length : null);
  const ergebnis3 = avg((p) => p.ein - p.aus),
    ein3 = avg((p) => p.ein),
    aus3 = avg((p) => p.aus),
    var3 = avg((p) => p.var);
  // Prognose: 6 Monate ab dem laufenden; konservativ = nur feste und geplante Posten; erwartet = zusätzlich der
  // Durchschnitt der variablen Posten der letzten abgeschlossenen Monate
  const morgen = new Date(new Date(t + "T12:00").getTime() + 864e5).toLocaleDateString("sv-SE");
  const prog = [];
  let k = stand,
    e = stand;
  for (let i = 0; i < 6; i++) {
    const m = ymAdd(curM, i),
      von = i === 0 ? morgen : m + "-01",
      bis = m + "-31";
    let net = 0;
    for (const r of B) {
      if (!r.rhythmus && !r.plan) continue; // einmalige gebuchte Posten liegen in der Vergangenheit
      for (const d of finDates(r, von, bis)) if (d >= morgen) net += sign(r) * r.betrag;
    }
    const v = var3 == null ? 0 : i === 0 ? var3 * Math.max(0, 1 - Number(t.slice(8, 10)) / 30) : var3;
    if (k != null) (k += net), (e += net + v);
    prog.push({ m, net: Math.round(net * 100) / 100, var: Math.round(v * 100) / 100, konservativ: k == null ? null : Math.round(k * 100) / 100, erwartet: e == null ? null : Math.round(e * 100) / 100 });
  }
  const burn = fixEin - fixAus + (var3 || 0);
  const reichweite = stand != null && burn < 0 ? Math.max(0, stand / -burn) : null;
  const negativ = prog.find((p) => p.erwartet != null && p.erwartet < 0) || null;
  // Wirtschaftlichkeit je Teilnehmer (nur geprüfte Kennzahlen, 90 Tage)
  let teiln = null;
  const am = (T.metrics || []).find((x) => x.key === "attend");
  if (am && typeof valid === "function") {
    const v = valid(am).filter((x) => x.date >= from90 && x.date <= t);
    if (v.length) teiln = v.reduce((s, x) => s + (Number(x.value) || 0), 0);
  }
  // Abgleich mit der Verwaltung (geprüfter Zahlungseingang 30 Tage) – nur Vergleich, nie doppelt gezählt
  let vw = null;
  const pm = (T.metrics || []).find((x) => x.key === "payments");
  if (pm && typeof cur === "function") {
    const c = cur(pm);
    if (c && c.src === "verwaltung-v2") {
      const from30 = new Date(new Date(t + "T12:00") - 30 * 864e5).toLocaleDateString("sv-SE");
      let tickets = 0;
      for (const r of B) if (!r.plan && r.art === "einnahme" && r.kat === "Meetup-Tickets") for (const d of finDates(r, from30, t)) tickets += r.betrag;
      vw = { verwaltung: Number(c.value) || 0, eingetragen: Math.round(tickets * 100) / 100, date: c.date };
    }
  }
  // Ausgabensprung: Vormonat gegen den Schnitt der drei Monate davor (nur Monate mit Buchungen)
  const lastAus = per[months[10]].aus;
  const basis = months.slice(7, 10).filter((m) => per[m].aus > 0);
  const vorher3 = basis.length >= 2 ? basis.reduce((s, m) => s + per[m].aus, 0) / basis.length : null;
  return {
    n: L.length,
    per,
    months,
    stand,
    standDatum: st ? st.datum : null,
    fixAus: Math.round(fixAus * 100) / 100,
    fixN,
    fixEin: Math.round(fixEin * 100) / 100,
    ergebnis3,
    ein3,
    aus3,
    var3,
    kostendeckung: ein3 != null && aus3 > 0 ? Math.round((ein3 / aus3) * 100) : null,
    breakEven: aus3 != null ? Math.round(Math.max(fixAus, aus3) * 100) / 100 : null,
    prog,
    burn: Math.round(burn * 100) / 100,
    reichweite,
    negativ,
    kat90: Object.entries(kat90).sort((a, b) => b[1] - a[1]),
    ein90,
    aus90,
    teiln,
    proTeiln: teiln ? { kosten: Math.round((aus90 / teiln) * 100) / 100, einnahmen: Math.round((ein90 / teiln) * 100) / 100 } : null,
    vw,
    sprung: vorher3 != null && lastAus > 1.3 * vorher3 && lastAus - vorher3 > 50 ? { m: months[10], aus: lastAus, avg: vorher3 } : null,
  };
}

/* Befunde für Startseite und „Heute zu tun“ (nur bei vorhandenen Finanzdaten) */
function finFindings(add, T = S, t = today()) {
  if (!finLive(T).length) return;
  const c = finCalc(T, t);
  const why = (x) => x.filter(Boolean);
  if (c.stand == null) add("fin-stand", "fin", 1, "fakt", "Kontostand fehlt für die Liquiditätsübersicht", "Trage unter „Mehr › Finanzen“ den aktuellen Kontostand ein (nur auf deinen Geräten).", ["Ohne Kontostand sind Liquidität, Reichweite und Prognose nicht berechenbar."], "more");
  else if (ago(c.standDatum) > 45) add("fin-alt", "fin", 1, "fakt", "Kontostand seit " + ago(c.standDatum) + " Tagen nicht abgeglichen", "Kontostand neu eintragen, damit Liquidität und Prognose stimmen.", ["Letzter Stand vom " + fmt(c.standDatum) + "."], "more");
  if (c.negativ) add("fin-neg", "fin", 3, "einschaetzung", "Prognose: Konto im " + ymName(c.negativ.m) + " im Minus", "Ausgaben prüfen oder Einnahmen vorziehen; Details unter „Mehr › Finanzen“.", why(["Erwarteter Stand Ende " + ymName(c.negativ.m) + ": " + eur(c.negativ.erwartet) + " (Einschätzung aus festen, geplanten und durchschnittlichen variablen Posten)."]), "more");
  else if (c.reichweite != null && c.reichweite < 6) add("fin-reich", "fin", c.reichweite < 3 ? 3 : 2, "einschaetzung", "Liquidität reicht etwa " + c.reichweite.toFixed(1).replace(".", ",") + " Monate", "Laufende Kosten senken oder Einnahmen erhöhen.", ["Stand " + eur(c.stand) + ", monatlich im Schnitt " + eur(c.burn) + "."], "more");
  if (c.sprung) add("fin-sprung", "fin", 2, "fakt", "Ausgaben im " + ymName(c.sprung.m) + " deutlich gestiegen", "Prüfe die größten Posten unter „Mehr › Finanzen“.", [eur(c.sprung.aus) + " statt im Schnitt " + eur(c.sprung.avg) + "."], "more");
}

/* Zusammenfassung für die KI: nur Summen, keine Buchungstexte, keine einzelnen Posten */
function finSummary(T = S, t = today()) {
  if (!finLive(T).length) return "";
  const c = finCalc(T, t);
  const L = [];
  if (c.stand != null) L.push("Kontostand (geschätzt, Stand " + fmt(t) + "): " + eur(c.stand) + (ago(c.standDatum) > 45 ? " – zuletzt abgeglichen am " + fmt(c.standDatum) : ""));
  else L.push("Kontostand: nicht eingetragen (Liquidität nicht berechenbar)");
  L.push((c.fixN ? "Laufende Kosten: " + eur(c.fixAus) + " je Monat (" + c.fixN + (c.fixN === 1 ? " wiederkehrender Posten" : " wiederkehrende Posten") + " erfasst)" : "Laufende Kosten: unbekannt – keine wiederkehrenden Ausgaben erfasst (nicht als 0 € werten)") + "; laufende Einnahmen: " + eur(c.fixEin) + " je Monat");
  if (c.ein3 != null) L.push("Durchschnitt der letzten abgeschlossenen Monate: Einnahmen " + eur(c.ein3) + ", Ausgaben " + eur(c.aus3) + ", Ergebnis " + eur(c.ergebnis3) + (c.kostendeckung != null ? ", Kostendeckung " + c.kostendeckung + " %" : ""));
  if (c.kat90.length) L.push("Größte Ausgaben (90 Tage): " + c.kat90.slice(0, 4).map(([k, v]) => k + " " + eur(v)).join(", "));
  if (c.proTeiln) L.push("Je Meetup-Teilnehmer (90 Tage): Kosten " + eur(c.proTeiln.kosten) + ", Einnahmen " + eur(c.proTeiln.einnahmen));
  if (c.stand != null) L.push("Prognose (Einschätzung) Ende " + ymName(c.prog[5].m) + ": " + eur(c.prog[5].erwartet) + (c.negativ ? "; im Minus ab " + ymName(c.negativ.m) : "") + (c.reichweite != null ? "; Reichweite etwa " + c.reichweite.toFixed(1).replace(".", ",") + " Monate" : ""));
  if (c.vw) L.push("Abgleich: Zahlungseingang laut Verwaltung (30 Tage, geprüft) " + eur(c.vw.verwaltung) + ", eingetragene Ticket-Einnahmen " + eur(c.vw.eingetragen) + " (Vergleich, nicht addieren)");
  return L.join("\n");
}

/* ---------- CSV-Kontoauszug (nur auf dem Gerät gelesen; keine Bankverbindung) ---------- */
const finNum = (s) => {
  let x = String(s == null ? "" : s).replace(/[€\s]/g, "");
  if (!x) return NaN;
  if (/,\d{1,2}$/.test(x)) x = x.replace(/\./g, "").replace(",", ".");
  else x = x.replace(/,/g, "");
  return Number(x);
};
const finDate = (s) => {
  const x = String(s || "").trim();
  let m = x.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (m) return (m[3].length === 2 ? "20" + m[3] : m[3]) + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  m = x.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + "-" + m[2] + "-" + m[3] : "";
};
function finSplit(line, d) {
  const out = [];
  let cur = "",
    q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') (cur += '"'), i++;
      else q = !q;
    } else if (ch === d && !q) out.push(cur), (cur = "");
    else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}
const FIN_GUESS = [
  [/miete|raum|location|caf[eé]|restaurant|bar\b/i, "Location und Raummiete"],
  [/instagram|meta|facebook|google ads|werbung|flyer|druck/i, "Marketing"],
  [/stripe|paypal|sumup|geb[uü]hr|entgelt/i, "Zahlungsgebühren"],
  [/supabase|cloudflare|github|apple|domain|hosting|software|lizenz|rork/i, "Software und IT"],
  [/versicherung/i, "Versicherung"],
  [/finanzamt|steuer|ihk|abgabe/i, "Steuern und Abgaben"],
  [/honorar|gehalt|lohn/i, "Honorare und Personal"],
];
function finParseCsv(text) {
  const lines = String(text || "")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (lines.length < 2) return { ok: false, error: "Keine Zeilen gefunden" };
  let hi = lines.findIndex((l) => /(datum|buchungstag|valuta|date)/i.test(l) && /(betrag|amount|umsatz)/i.test(l));
  if (hi < 0) return { ok: false, error: "Spalten „Datum“ und „Betrag“ nicht gefunden" };
  const head = lines[hi];
  const d = [";", "\t", ","].map((x) => [x, finSplit(head, x).length]).sort((a, b) => b[1] - a[1])[0][0];
  const H = finSplit(head, d).map((h) => h.toLowerCase());
  const col = (re) => H.findIndex((h) => re.test(h));
  const cD = col(/buchungstag|^datum|date|valuta/),
    cB = col(/betrag|amount|umsatz/),
    cT = col(/verwendungszweck|beschreibung|text|zweck|purpose/),
    cN = col(/empf[aä]nger|auftraggeber|beg[uü]nstigt|name|payee|zahlungspflichtig/),
    cS = col(/^soll\/haben$|^s\/h$/);
  if (cD < 0 || cB < 0) return { ok: false, error: "Spalten „Datum“ und „Betrag“ nicht gefunden" };
  const rows = [];
  let skipped = 0;
  for (const l of lines.slice(hi + 1, hi + 1 + 2000)) {
    const c = finSplit(l, d);
    const datum = finDate(c[cD]);
    let b = finNum(c[cB]);
    if (!datum || !isFinite(b) || b === 0) {
      skipped++;
      continue;
    }
    if (cS >= 0 && /^s/i.test(c[cS] || "")) b = -Math.abs(b);
    const text = finClean([cN >= 0 ? c[cN] : "", cT >= 0 ? c[cT] : ""].filter(Boolean).join(" – "));
    const art = b > 0 ? "einnahme" : "ausgabe";
    const g = art === "ausgabe" ? (FIN_GUESS.find(([re]) => re.test(text)) || [0, "Sonstige Ausgaben"])[1] : /ticket|meetup|stripe|paypal/i.test(text) ? "Meetup-Tickets" : "Sonstige Einnahmen";
    rows.push({ art, betrag: Math.round(Math.abs(b) * 100) / 100, datum, kat: g, text });
  }
  if (lines.length - hi - 1 > 2000) skipped += lines.length - hi - 1 - 2000;
  return { ok: true, rows, skipped };
}
const finKey = (r) => [r.art, r.datum, Number(r.betrag).toFixed(2), String(r.text || "").toLowerCase().replace(/\W+/g, "").slice(0, 40)].join("|");
/* Neue Zeilen ohne Dubletten (gleicher Tag, Betrag, Art und Text) */
function finImportPlan(rows, T = S) {
  const have = new Set(finLive(T).map(finKey));
  const neu = [],
    dup = [];
  for (const r of rows) (have.has(finKey(r)) ? dup : neu).push(r), have.add(finKey(r));
  return { neu, dup };
}
function finImport(rows, T = S) {
  if (!Array.isArray(T.fin)) T.fin = [];
  const room = FIN_MAX - T.fin.length;
  const add = rows.slice(0, Math.max(0, room));
  for (const r of add) {
    const o = cleanFin({ ...r, id: "fi-" + uid(), quelle: "csv", updatedAt: Date.now() });
    if (o) T.fin.push(o);
  }
  return { added: add.length, cut: rows.length - add.length };
}

/* ---------- Oberfläche: „Mehr › Finanzen“ ---------- */
let FIN_UI = { edit: null, csv: null, all: false };
function finBar(v, max) {
  const w = max > 0 ? Math.round((Math.abs(v) / max) * 100) : 0;
  return `<span class="finbar" style="width:${w}%;background:${v < 0 ? "var(--bad)" : "var(--ok, #2e7d32)"}"></span>`;
}
function finSheet() {
  const c = finCalc();
  const L = finLive()
    .slice()
    .sort((a, b) => b.datum.localeCompare(a.datum) || b.updatedAt - a.updatedAt);
  const shown = FIN_UI.all ? L : L.slice(0, 15);
  const max = Math.max(1, ...c.months.map((m) => Math.max(c.per[m].ein, c.per[m].aus)));
  const reich = c.reichweite != null ? c.reichweite.toFixed(1).replace(".", ",") + " Monate" : c.stand != null ? "kein Abfluss" : "–";
  const over = `<div class="card" id="finOver"><div class="fingrid">
<div><span class="mut">Kontostand (geschätzt)</span><b>${eur(c.stand)}</b></div>
<div><span class="mut">Laufende Kosten / Monat</span><b id="finFix">${c.fixN ? eur(c.fixAus) : "nicht erfasst"}</b></div>
<div><span class="mut">Ergebnis / Monat (Ø)</span><b class="${c.ergebnis3 < 0 ? "neg" : ""}">${c.ergebnis3 == null ? "–" : eur(c.ergebnis3)}</b></div>
<div><span class="mut">Reichweite</span><b>${reich}</b></div></div>
${c.stand == null ? '<p class="mut">Trage einen Kontostand ein – dann berechnet die App Liquidität, Reichweite und Prognose.</p>' : `<p class="mut">Letzter abgeglichener Kontostand: ${fmt(c.standDatum)}; danach eingetragene Buchungen eingerechnet.</p>`}</div>`;
  const prog =
    c.stand == null
      ? ""
      : `<h2>Prognose (Einschätzung)</h2><div class="card" id="finProg"><div class="tblwrap"><table class="fintbl"><tr><th>Monatsende</th><th>vorsichtig</th><th>erwartet</th></tr>${c.prog.map((p) => `<tr><td>${ymName(p.m)}</td><td class="${p.konservativ < 0 ? "neg" : ""}">${eur(p.konservativ)}</td><td class="${p.erwartet < 0 ? "neg" : ""}">${eur(p.erwartet)}</td></tr>`).join("")}</table></div><p class="mut">Vorsichtig: nur wiederkehrende und geplante Posten. Erwartet: zusätzlich der Durchschnitt der einmaligen Einnahmen und Ausgaben der letzten abgeschlossenen Monate${c.var3 == null ? " (noch keine abgeschlossenen Monate)" : " (" + eur(c.var3) + " je Monat)"}.</p></div>`;
  const wirt = `<h2>Wirtschaftlichkeit</h2><div class="card" id="finWirt">${
    c.ein3 == null
      ? '<p class="mut">Noch kein abgeschlossener Monat mit Buchungen.</p>'
      : `<p>Ø je Monat: Einnahmen <b>${eur(c.ein3)}</b>, Ausgaben <b>${eur(c.aus3)}</b>, Ergebnis <b class="${c.ergebnis3 < 0 ? "neg" : ""}">${eur(c.ergebnis3)}</b>${c.kostendeckung != null ? ` · Kostendeckung <b>${c.kostendeckung} %</b>` : ""}</p><p class="mut">Kostendeckend ab etwa ${eur(c.breakEven)} Einnahmen je Monat.</p>`
  }${c.proTeiln ? `<p>Je Meetup-Teilnehmer (90 Tage, ${c.teiln} Teilnahmen): Kosten <b>${eur(c.proTeiln.kosten)}</b>, Einnahmen <b>${eur(c.proTeiln.einnahmen)}</b></p>` : ""}${c.kat90.length ? `<p class="mut">Größte Ausgaben (90 Tage): ${c.kat90.slice(0, 4).map(([k, v]) => esc(k) + " " + eur(v)).join(" · ")}</p>` : ""}${c.vw ? `<p class="mut" id="finVw">Abgleich: Zahlungseingang laut Verwaltung (30 Tage, geprüft) ${eur(c.vw.verwaltung)} · eingetragene Ticket-Einnahmen ${eur(c.vw.eingetragen)}. Nur Vergleich – wird nicht addiert.</p>` : ""}</div>`;
  // ab 2.64: öffentlicher Rahmen aus der eigenen Datenrecherche (nur Anzeige, keine Prognose deiner Zahlen)
  const wl = typeof wissenFuer === "function" && typeof wissenInhalt === "function" ? wissenFuer("finanz").ergebnisse[0] : null;
  const rahmen = wl ? `<details class="card" id="finRahmen"><summary><b>Rahmen: ${esc(WISSEN_NAME[wl.art] || wl.art)}</b><span class="mut"> · ${new Date(wl.at).toLocaleDateString("de-DE")}${wl.frisch ? "" : " · älter als 30 Tage"}</span></summary><p class="mut">Öffentliche Werte als Rahmen für Preis- und Kostenplanung – sie verändern deine Zahlen und die Prognose nicht.</p>${wissenInhalt(wl)}</details>` : "";
  const chart = `<h2>Letzte 12 Monate</h2><div class="card" id="finMonths">${c.months
    .map((m) => `<div class="finrow"><span>${ymName(m)}</span><span class="finbars">${finBar(c.per[m].ein, max)}${finBar(-c.per[m].aus, max)}</span><span class="mut">${eur(c.per[m].ein - c.per[m].aus)}</span></div>`)
    .join("")}<p class="mut">Grün Einnahmen, rot Ausgaben (gebuchte Posten einschließlich laufender Kosten).${c.fixN ? "" : " Laufende Kosten sind noch nicht erfasst – Monate ohne Einträge bedeuten nicht, dass keine Kosten angefallen sind."}</p></div>`;
  const list = `<h2>Einträge (${L.length})</h2>${
    shown.length
      ? shown
          .map(
            (r) =>
              `<div class="card finitem" data-fin="${esc(r.id)}"><div><b>${r.art === "stand" ? "Kontostand" : esc(r.kat)}</b> <span class="${r.art === "ausgabe" ? "neg" : ""}">${r.art === "ausgabe" ? "−" : ""}${eur(r.betrag)}</span><div class="mut">${fmt(r.datum)}${r.rhythmus ? " · " + FIN_RHY[r.rhythmus] + (r.bis ? " bis " + fmt(r.bis) : "") : ""}${r.plan ? " · geplant" : ""}${r.quelle === "csv" ? " · aus CSV" : r.quelle === "stripe" ? " · aus Stripe" : ""}${r.text ? " · " + esc(r.text) : ""}</div></div><button data-a="finEdit" data-id="${esc(r.id)}">Ändern</button></div>`,
          )
          .join("")
      : '<p class="mut" id="finEmpty">Noch keine Einträge. Beginne mit dem Kontostand und den laufenden Kosten (z. B. Software, Versicherung).</p>'
  }${L.length > 15 ? `<button data-a="finAll">${FIN_UI.all ? "Weniger anzeigen" : "Alle " + L.length + " anzeigen"}</button>` : ""}`;
  sheet(`<h1>Finanzen</h1><p class="mut">Nur auf deinen Geräten (Synchronisierung Ende-zu-Ende verschlüsselt). Keine Bankverbindung, keine Zahlungen – die App rechnet nur mit deinen Einträgen.</p>
<div class="row"><button class="p" data-a="finNew" data-v="ausgabe">+ Ausgabe</button><button class="p" data-a="finNew" data-v="einnahme">+ Einnahme</button><button data-a="finNew" data-v="stand">Kontostand</button><button data-a="finCsv">CSV einlesen</button><button data-a="mab">Monatsabschluss</button><button data-a="belege">Belege${typeof belegOffen === "function" && belegOffen().length ? " (" + belegOffen().length + ")" : ""}</button></div>
${over}${prog}${wirt}${rahmen}${chart}${list}<div class="row"><button data-a="close">Schließen</button></div>`);
}
function finForm(r) {
  FIN_UI.edit = r.id || null;
  const art = r.art;
  const kat = FIN_KAT[art]
    .map((k) => `<option ${k === r.kat ? "selected" : ""}>${esc(k)}</option>`)
    .join("");
  sheet(`<h1>${r.id ? "Eintrag ändern" : art === "stand" ? "Kontostand eintragen" : FIN_ART[art] + " erfassen"}</h1>
<label>Betrag in €${art === "stand" ? " (Minus bei Überziehung)" : ""}<input id="finBetrag" inputmode="decimal" autocomplete="off" value="${r.betrag != null ? String(r.betrag).replace(".", ",") : ""}"></label>
<label>${art === "stand" ? "Stand am" : r.rhythmus ? "Erste Buchung am" : "Datum"}<input id="finDatum" type="date" value="${esc(r.datum || today())}"></label>
${
  art === "stand"
    ? ""
    : `<label>Kategorie<select id="finKat">${kat}</select></label>
<label>Wiederholung<select id="finRhy">${Object.entries(FIN_RHY)
        .map(([k, v]) => `<option value="${k}" ${k === (r.rhythmus || "") ? "selected" : ""}>${v}</option>`)
        .join("")}</select></label>
<label>Endet am (optional)<input id="finBis" type="date" value="${esc(r.bis || "")}"></label>
<label class="chk"><input type="checkbox" id="finPlan" ${r.plan ? "checked" : ""}> Geplant (noch nicht gebucht)</label>`
}
<label>Notiz (optional, keine Kontonummern)<input id="finText" maxlength="120" value="${esc(r.text || "")}"></label>
<div class="row"><button class="p" data-a="finSave" data-v="${art}">Speichern</button>${r.id ? '<button data-a="finDel">Löschen</button>' : ""}<button data-a="finBack">Abbrechen</button></div>`);
}
function finCsvSheet() {
  const p = FIN_UI.csv;
  sheet(`<h1>Kontoauszug als CSV einlesen</h1><p class="mut">Die Datei wird nur auf diesem Gerät gelesen; es gibt keine Verbindung zur Bank. Kontonummern (IBAN) und lange Nummern werden entfernt. Doppelte Buchungen werden übersprungen.</p>
<label>CSV-Datei aus dem Online-Banking<input type="file" id="finFile" accept=".csv,text/csv,text/plain"></label>
<label>oder Inhalt einfügen<textarea id="finCsvText" rows="4" placeholder="Buchungstag;Betrag;Verwendungszweck"></textarea></label>
<div class="row"><button data-a="finCsvCheck">Prüfen</button><button data-a="finBack">Zurück</button></div>
${
  p
    ? p.error
      ? `<div class="card rec bad" id="finCsvRes">${esc(p.error)}</div>`
      : `<div class="card" id="finCsvRes"><b>${p.neu.length} neue Buchungen</b><div class="mut">Einnahmen ${eur(p.neu.filter((r) => r.art === "einnahme").reduce((s, r) => s + r.betrag, 0))} · Ausgaben ${eur(p.neu.filter((r) => r.art === "ausgabe").reduce((s, r) => s + r.betrag, 0))}${p.dup.length ? " · " + p.dup.length + " doppelte übersprungen" : ""}${p.skipped ? " · " + p.skipped + " Zeilen ohne Datum/Betrag" : ""}</div>${p.neu
          .slice(0, 5)
          .map((r) => `<div class="mut">${fmt(r.datum)} · ${r.art === "ausgabe" ? "−" : ""}${eur(r.betrag)} · ${esc(r.kat)}${r.text ? " · " + esc(r.text) : ""}</div>`)
          .join("")}${p.neu.length ? `<div class="row"><button class="p" data-a="finCsvDo">${p.neu.length} übernehmen</button></div>` : ""}</div>`
    : ""
}`);
}
async function finAction(a, id, b) {
  if (a === "fin") {
    FIN_UI = { edit: null, csv: null, all: false };
    return finSheet();
  }
  if (a === "finAll") return (FIN_UI.all = !FIN_UI.all), finSheet();
  if (a === "finBack") return finSheet();
  if (a === "finNew") {
    const art = b.dataset.v;
    return finForm({ art, kat: FIN_KAT[art][0], datum: today() });
  }
  if (a === "finEdit") {
    const r = finLive().find((x) => x.id === id);
    return r ? finForm(r) : finSheet();
  }
  if (a === "finSave") {
    const art = b.dataset.v;
    let betrag = finNum(val("finBetrag"));
    if (!isFinite(betrag) || (art !== "stand" && betrag <= 0)) return toast("Bitte einen gültigen Betrag eingeben");
    const neu = {
      art,
      betrag: art === "stand" ? betrag : Math.abs(betrag),
      datum: val("finDatum"),
      kat: art === "stand" ? FIN_KAT.stand[0] : val("finKat"),
      rhythmus: art === "stand" ? "" : val("finRhy"),
      bis: art === "stand" ? "" : val("finBis"),
      plan: art === "stand" ? false : $("#finPlan").checked,
      text: val("finText"),
    };
    if (!DATE_RE.test(neu.datum)) return toast("Bitte ein Datum wählen");
    if (neu.bis && neu.bis < neu.datum) return toast("Das Ende liegt vor dem Beginn");
    if (!Array.isArray(S.fin)) S.fin = [];
    if (!FIN_UI.edit && finLive().length >= FIN_MAX) return toast("Höchstens " + FIN_MAX + " Einträge – bitte ältere zusammenfassen");
    const r = await act("fin.edit", "gruender", () => {
      const old = FIN_UI.edit && S.fin.find((x) => x.id === FIN_UI.edit);
      const o = cleanFin({ ...(old || {}), ...neu, id: (old && old.id) || "fi-" + uid(), quelle: (old && old.quelle) || "manuell" });
      if (!o) return { ok: false, error: "Ungültiger Eintrag" };
      touch(o);
      if (old) Object.assign(old, o);
      else S.fin.push(o);
      return { ok: true, detail: FIN_ART[art] + (old ? " geändert" : " erfasst") };
    });
    if (!r || r.ok === false) return toast((r && r.error) || "Nicht gespeichert");
    await save();
    finSheet();
    render();
    return toast("Gespeichert");
  }
  if (a === "finDel") {
    const r = await act("fin.edit", "gruender", () => {
      const x = (S.fin || []).find((y) => y.id === FIN_UI.edit);
      if (!x) return { ok: false };
      x.deleted = true;
      touch(x);
      return { ok: true, detail: "Finanzeintrag gelöscht" };
    });
    if (r && r.ok !== false) await save(), render();
    finSheet();
    return toast("Gelöscht");
  }
  if (a === "finCsv") return (FIN_UI.csv = null), finCsvSheet();
  if (a === "finCsvCheck") {
    const f = $("#finFile") && $("#finFile").files && $("#finFile").files[0];
    let text = val("finCsvText");
    if (f) {
      if (f.size > 3e6) return (FIN_UI.csv = { error: "Datei zu groß (höchstens 3 MB)" }), finCsvSheet();
      text = await f.text();
    }
    const p = finParseCsv(text);
    FIN_UI.csv = p.ok ? { ...finImportPlan(p.rows), skipped: p.skipped } : { error: p.error };
    return finCsvSheet();
  }
  if (a === "finCsvDo") {
    const p = FIN_UI.csv;
    if (!p || !p.neu || !p.neu.length) return finCsvSheet();
    const r = await act("fin.import", "gruender", () => {
      const x = finImport(p.neu);
      return { ok: true, ...x, detail: x.added + " Buchungen aus CSV" };
    });
    await save();
    FIN_UI.csv = null;
    finSheet();
    render();
    return toast(r.added + " Buchungen übernommen" + (r.cut ? " (" + r.cut + " über der Höchstzahl nicht übernommen)" : ""));
  }
}
