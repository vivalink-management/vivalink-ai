#!/usr/bin/env node
/* Erfahrungswissen des Korrekturkreislaufs (ab 2.54).
   Drei Dinge werden ausdrücklich unterschieden:
   1. Gespeichertes Erfahrungswissen – scripts/ki-erfahrung.json: allgemeine Regeln mit Belegen (Lauf-Nummern) und eine
      Liste der Modell-Verfahren-Ergebnisse. Wird jeder Korrekturanfrage als „Allgemeine Erfahrungen“ beigelegt.
   2. Regelbasiertes Lernen – dieses Skript: wertet Laufberichte aus (Fehlerkategorien aus scripts/ki-testpruefung.mjs),
      zählt Häufungen und schlägt neue allgemeine Regeln bzw. eine Modellwahl vor. Es schreibt NICHTS in main; neue Regeln
      kommen nur per Pull Request mit Freigabe des Gründers hinein (Sicherheits- und Abnahmekriterien ändert die KI nie).
   3. Modelltraining – findet NICHT statt. Die Modelle von Workers AI werden nicht nachtrainiert; „Lernen“ heißt hier
      nur: bessere Anweisungen und Auswahl auf Grundlage gemessener Läufe.
   Schutz gegen künstlich erleichterte Prüfungen: Eine Regel darf keine Lösung einer Übung enthalten – geprüft gegen die
   Bezeichner und Zeilen aller Übungs-Patches (scripts/ki-uebung/*.patch) und gegen Code-Bruchstücke. */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const HIER = new URL(".", import.meta.url).pathname;
export const KATEGORIEN = ["antwortformat", "dateiname", "pfad", "import", "testdatei", "test_falscher_grund", "test_erkennt_fehler_nicht", "test_mit_korrektur", "bestehende_funktion", "fachlich", "syntax", "sicherheit", "kontext", "nicht_ausfuehrbar"];

/* Bezeichner aus allen Übungs-Patches (geänderte Zeilen): Funktionsnamen, Variablen, Zeichenketten */
export function uebungsMerkmale(dir = join(HIER, "ki-uebung")) {
  const M = new Set();
  if (!existsSync(dir)) return M;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".patch"))) {
    // ab 2.60: Zeichenketten, die in der alten UND der neuen Fassung derselben Datei vorkommen (z. B. „test“ als
    // unveränderter Vergleichswert in einer geänderten Zeile), sind Kontext und kein Merkmal der Lösung
    const P = readFileSync(join(dir, f), "utf8").split("\n");
    const lit = (c) => new Set(P.filter((z) => z.startsWith(c) && !z.startsWith(c + c)).flatMap((z) => [...z.matchAll(/(["'`])([^"'`]{3,40})\1/g)].map((m) => m[2].trim())));
    const beide = ((a, b) => new Set([...a].filter((x) => b.has(x))))(lit("-"), lit("+"));
    for (const z of P) {
      const h = /^@@[^@]*@@\s*(?:.*?\bfunction\s+)?([A-Za-z_$][\w$]{3,})/.exec(z);
      if (h) M.add(h[1]);
      if (!/^[+-](?![+-])/.test(z)) continue;
      for (const m of z.matchAll(/[A-Za-z_$][\w$]{4,}/g)) if (/[a-z][A-Z]|_|\$|^[a-z]+[A-Z]/.test(m[0]) || /^[A-Z]{3,}$/.test(m[0])) M.add(m[0]);
      for (const m of z.matchAll(/(["'`])([^"'`]{3,40})\1/g)) if (/[A-Za-zÄÖÜäöü]{3}/.test(m[2]) && !beide.has(m[2].trim())) M.add(m[2].trim());
    }
  }
  return M;
}
const CODE_RE = /=>|[{}]|\b(return|const|let|function)\b|\?\s*["'\w]|[<>]=?\s*\d|==|\bjs\/|\.js\b|\.mjs\b|\(\)/;
export function erfahrungPruefen(E, { merkmale = uebungsMerkmale() } = {}) {
  const F = [];
  const R = (E && Array.isArray(E.regeln) ? E.regeln : []);
  if (!R.length) F.push("keine Regeln");
  const ids = new Set();
  for (const r of R) {
    const t = String((r && r.regel) || "");
    if (!r || !/^[a-z0-9-]{3,40}$/.test(r.id || "")) F.push("ungültige id");
    else if (ids.has(r.id)) F.push(r.id + ": doppelt");
    ids.add(r && r.id);
    if (!KATEGORIEN.includes(r && r.kategorie)) F.push((r && r.id) + ": unbekannte Kategorie");
    if (t.length < 20 || t.length > 220) F.push((r && r.id) + ": Länge");
    if (CODE_RE.test(t)) F.push((r && r.id) + ": enthält Code oder Dateibezug (nur allgemeine Regeln erlaubt)");
    for (const m of merkmale) if (m.length >= 4 && t.toLowerCase().includes(m.toLowerCase())) F.push((r && r.id) + ": enthält Merkmal einer Übungslösung („" + m.slice(0, 30) + "“)");
    if (!Array.isArray(r && r.belege) || !r.belege.length || !r.belege.every((b) => /^\d{6,14}$/.test(String(b)))) F.push((r && r.id) + ": ohne Beleg (Lauf-Nummer)");
  }
  return { ok: !F.length, fehler: F };
}
export function erfahrungLaden(datei = join(HIER, "ki-erfahrung.json")) {
  try {
    const E = JSON.parse(readFileSync(datei, "utf8"));
    const p = erfahrungPruefen(E);
    // Ungültiges Erfahrungswissen wird nie verwendet (lieber ohne Erfahrung als mit einer verdeckten Lösung)
    return p.ok ? { ok: true, regeln: E.regeln.map((r) => r.regel), modellVerfahren: E.modellVerfahren || [] } : { ok: false, regeln: [], fehler: p.fehler, modellVerfahren: [] };
  } catch (e) {
    return { ok: false, regeln: [], fehler: [String(e.message || e).slice(0, 120)], modellVerfahren: [] };
  }
}

/* Regelbasiertes Lernen: Laufberichte (Ausgabe von ki-reparatur abschluss) → Häufigkeiten je Kategorie + Vorschläge */
export function laeufeAuswerten(berichte, E = { regeln: [], modellVerfahren: [] }) {
  const K = {};
  const MV = {};
  for (const b of berichte || []) {
    for (const v of (b && b.versuche) || []) {
      const k = v.kategorie || (v.klasse === "format" || v.klasse === "abgeschnitten" ? "antwortformat" : v.klasse === "testdatei" ? "testdatei" : v.ok ? null : "fachlich");
      if (k) K[k] = (K[k] || 0) + 1;
    }
    const m = (b && b.modell) || ((b && b.diagnose) || []).map((d) => d.modell).find(Boolean) || "?";
    const key = m + " · " + ((b && b.verfahren) || "bloecke");
    MV[key] ??= { laeufe: 0, erfolg: 0, aufrufe: 0, neurons: 0 };
    MV[key].laeufe++;
    if (b && b.ergebnis === "korrektur_bereit") MV[key].erfolg++;
    MV[key].aufrufe += Number(b && b.kiAufrufe) || 0;
    MV[key].neurons += Number(b && b.neurons) || 0;
  }
  const abgedeckt = new Set((E.regeln || []).map((r) => r.kategorie));
  // Vorschlag nur bei Häufung (≥ 2) und noch ohne Regel – keine künstliche Vermehrung
  const vorschlaege = Object.entries(K).filter(([k, n]) => n >= 2 && !abgedeckt.has(k)).map(([k, n]) => ({ kategorie: k, anzahl: n, art: "neue allgemeine Regel prüfen" }));
  return { kategorien: K, modellVerfahren: MV, vorschlaege };
}

/* ab 2.66 (Auftrag §6/§7): Ursache eines gescheiterten Versuchs einordnen –
   modell     = Modellgrenze (leer, abgeschnitten, Format nicht eingehalten, verbotener Pfad, erfundener Suchtext)
   werkzeug   = Werkzeug/Umgebung (Tests nicht ausführbar, oder eine damals abgelehnte Antwort wird vom HEUTIGEN Werkzeug
                gelesen – dann war die Ablehnung ein Werkzeugfehler, der inzwischen behoben ist)
   fachlich   = Lösung inhaltlich falsch (Tests rot, eigener Test fehlerhaft, Folgeänderung fehlt, Diagnose ohne Beleg
                gewechselt, gleicher gescheiterter Ansatz)
   steuerung  = vom Werkzeug bewusst nicht gesendet (Schutz vor identischer Wiederholung) – kein Fehler, nicht gezählt
   nachpruefen(text) → true, wenn das heutige Werkzeug die Antwort liest (optional; nur mit gespeichertem Auszug). */
const MODELL_KAT = new Set(["denkbudget", "antwortformat", "sicherheit", "kontext"]);
const FACH_KAT = new Set(["fachlich", "test_falscher_grund", "test_erkennt_fehler_nicht", "test_mit_korrektur", "test_fehlerhaft", "bestehende_funktion", "eintrag_fehlt", "folgeaenderung_fehlt", "diagnose_ohne_beleg", "wiederholung", "syntax", "import", "pfad", "dateiname", "testdatei"]);
export function ursacheArt(v, { nachpruefen = null, auszug = null } = {}) {
  if (!v || v.ok) return null;
  if (v.kategorie === "wiederholung_anfrage") return "steuerung";
  if (v.kategorie === "nicht_ausfuehrbar" || v.klasse === "infrastruktur" || v.klasse === "werkzeug") return "werkzeug";
  const formfehler = v.klasse === "format" || v.klasse === "abgeschnitten" || v.kategorie === "antwortformat";
  if (formfehler && auszug && typeof nachpruefen === "function" && nachpruefen(auszug)) return "werkzeug";
  if (v.ursacheArt) return v.ursacheArt;
  if (formfehler || v.klasse === "modell" || v.klasse === "sicherheit" || v.klasse === "kontext" || MODELL_KAT.has(v.kategorie)) return "modell";
  if (FACH_KAT.has(v.kategorie) || ["fachlich", "testdatei", "folgen", "abweichung", "wiederholung"].includes(v.klasse)) return "fachlich";
  return "fachlich";
}

/* ab 2.66: Verbesserungsaufträge aus echten Fehlversuchen – dedupliziert, nur bei Häufung (≥ 2), ohne Endlosschleife:
   Ein Auftrag mit gleichem Schlüssel, der schon als erledigt gilt („bekannt“ mit erledigtAm), wird NICHT neu erzeugt.
   Tritt die Ursache danach erneut ≥ 2× auf, lautet das Ergebnis „ohne_wirkung“ (an den Gründer, keine neue Schleife). */
const MASSNAHME = {
  modell: "Bedingungen ändern oder anderes freigegebenes Modell messen (Formatprobe) – nicht dieselbe Anfrage wiederholen",
  werkzeug: "Werkzeug deterministisch korrigieren und mit der gespeicherten Antwort als Testfall absichern",
  fachlich: "Kontext/Hinweise für die KI verbessern (Dateiauswahl, Folgen, Diagnose) – keine Lösung vorgeben",
};
export function verbesserungsAuftraege(berichte, { bekannte = [], nachpruefen = null } = {}) {
  const G = {};
  for (const b of berichte || []) {
    const datum = String((b && (b.datum || b.zeit)) || "").slice(0, 10) || null;
    const diag = (b && b.diagnose) || [];
    for (const v of (b && b.versuche) || []) {
      const auszug = (diag.find((d) => d && d.versuch === v.nr) || {}).auszug || null;
      const art = ursacheArt(v, { nachpruefen, auszug });
      if (!art || art === "steuerung") continue;
      const kat = v.kategorie || v.klasse || "unbekannt";
      const key = art + ":" + kat;
      G[key] ??= { schluessel: key, art, kategorie: kat, anzahl: 0, daten: [], beispiele: [] };
      G[key].anzahl++;
      if (datum) G[key].daten.push(datum);
      if (v.grund && G[key].beispiele.length < 2) G[key].beispiele.push(String(v.grund).slice(0, 140));
    }
  }
  const B = new Map((bekannte || []).map((k) => [k.schluessel, k]));
  const auftraege = [],
    ohneWirkung = [],
    zuSelten = [];
  for (const g of Object.values(G)) {
    const k = B.get(g.schluessel);
    if (k && k.erledigtAm) {
      const danach = g.daten.filter((d) => d > k.erledigtAm).length;
      if (danach >= 2) ohneWirkung.push({ ...g, erledigtAm: k.erledigtAm, danach, massnahme: "Ursache trotz Maßnahme erneut – dem Gründer melden, keine neue Wiederholungsaufgabe" });
      continue;
    }
    if (k) continue; // schon offen – nicht doppelt
    if (g.anzahl < 2) {
      zuSelten.push(g);
      continue;
    }
    auftraege.push({ ...g, massnahme: MASSNAHME[g.art] });
  }
  const anteil = {};
  for (const g of Object.values(G)) anteil[g.art] = (anteil[g.art] || 0) + g.anzahl;
  return { auftraege, ohneWirkung, zuSelten, anteil };
}

/* Modell-Verfahren-Wahl aus gemessenen Läufen: bevorzugt Erfolge/Teilerfolge, dann wenige Aufrufe; ohne Daten „offen“ */
export function modellEmpfehlung(liste, { art = null } = {}) {
  const S = {};
  for (const l of liste || []) {
    if (art && l.art !== art) continue;
    const k = l.modell + " · " + l.verfahren;
    S[k] ??= { modell: l.modell, verfahren: l.verfahren, laeufe: 0, punkte: 0 };
    S[k].laeufe++;
    S[k].punkte += l.ergebnis === "erfolg" ? 3 : l.ergebnis === "teilerfolg" ? 2 : l.ergebnis === "infrastruktur" ? 1 : 0;
  }
  const L = Object.values(S).sort((a, b) => b.punkte / b.laeufe - a.punkte / a.laeufe || b.laeufe - a.laeufe);
  if (!L.length) return { empfehlung: null, begruendung: "keine Vergleichsdaten" };
  const b = L[0];
  return { empfehlung: b, begruendung: b.laeufe < 3 ? "vorläufig – weniger als 3 gemessene Läufe (Datenlage unzureichend)" : "belegt durch " + b.laeufe + " Läufe", rangfolge: L };
}

const istCli = process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href;
if (istCli) {
  const [cmd, ...dateien] = process.argv.slice(2);
  if (cmd === "pruefen") {
    const r = erfahrungPruefen(JSON.parse(readFileSync(join(HIER, "ki-erfahrung.json"), "utf8")));
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  } else if (cmd === "auswerten" && dateien.length) {
    const E = JSON.parse(readFileSync(join(HIER, "ki-erfahrung.json"), "utf8"));
    const berichte = dateien.map((f) => JSON.parse(readFileSync(f, "utf8")));
    // ab 2.66: Ursachenart je Fehlversuch (mit Nachprüfung durch das heutige Werkzeug) und abgeleitete Verbesserungsaufträge
    const { antwortZerlegen } = await import("./ki-antwort.mjs");
    const nachpruefen = (t) => antwortZerlegen(t, { testPflicht: false }).ok;
    console.log(JSON.stringify({ ...laeufeAuswerten(berichte, E), modell: modellEmpfehlung(E.modellVerfahren), verbesserung: verbesserungsAuftraege(berichte, { bekannte: E.verbesserungen || [], nachpruefen }) }, null, 2));
  } else {
    console.log("Aufruf: node scripts/ki-erfahrung.mjs pruefen | auswerten <bericht.json> …");
    process.exit(2);
  }
}
