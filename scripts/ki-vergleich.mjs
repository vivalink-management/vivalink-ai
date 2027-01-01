// ab 2.67: Modellvergleich mit möglichst wenigen Aufrufen (Auftrag des Gründers 31.12.2026, §6).
// Deterministisch: aus den bisherigen Formatproben ergibt sich, ob und welche nächste Probe nötig ist – nie eine Probe,
// deren Ergebnis die Entscheidung nicht mehr ändern kann. Ruft selbst keine KI auf (die Proben laufen über den
// bestehenden Ablauf ki-korrektur, Modus „formatprobe“, im kostenlosen Kontingent). Erst nach der Blindrunde 2.61.
//
// Stufen (höchstens 3 Aufrufe je Stufe = Grenze der Formatprobe):
//  1. umfang-1 (großer Kontext): gpt-oss, gpt-oss:niedrig, gemma – zugleich Funktionsprüfung des KI-Workers 1.7.0
//     (wird „niedrig“ angenommen? weniger Denk-Token? leere Antwort?) und Vergleich mit logik-1 (gleicher Fehler, kleiner
//     Kontext) → Wirkung der Kontextgröße.
//  2. nur wenn in Stufe 1 KEIN Modell Format und Inhalt richtig hat: qwen, mistral, llama.
//  3. nur wenn der Sieger den niedrigen Denkaufwand braucht oder nutzen soll: logik-2 (Sonderfall-Logik) mit und ohne
//     „:niedrig“ – sinkt die Qualität?
import { readFileSync } from "node:fs";
import { PROBE_MODELLE } from "./ki-formatprobe.mjs";

export const KURZ = Object.freeze({
  "gpt-oss": "@cf/openai/gpt-oss-120b",
  gemma: "@cf/google/gemma-4-26b-a4b-it",
  qwen: "@cf/qwen/qwen2.5-coder-32b-instruct",
  mistral: "@cf/mistralai/mistral-small-3.1-24b-instruct",
  llama: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
});
const STUFE1 = ["gpt-oss", "gpt-oss:niedrig", "gemma"];
const STUFE2 = ["qwen", "mistral", "llama"];
const lang = (e) => { const [k, a] = String(e).split(":"); return (KURZ[k] || k) + (a ? ":" + a : ""); };
const schluessel = (r) => r.modell + (r.aufwand ? ":" + r.aufwand : "");
/* Gilt eine Probe als bestanden? Format lesbar UND Inhalt richtig (nicht leer, nicht abgeschnitten) */
export const bestanden = (r) => !!(r && r.ok && r.format && r.inhalt === "richtig" && !r.leer);

/* E: { "umfang-1": [ergebnisse...], "logik-2": [...] } (Ergebnisse wie probeAusfuehren sie liefert) */
export function naechsterSchritt(E = {}) {
  const u = E["umfang-1"] || [];
  const hat = (L, k) => L.some((r) => schluessel(r) === lang(k));
  const fehlt1 = STUFE1.filter((k) => !hat(u, k));
  if (fehlt1.length) return { stufe: 1, aufgabe: "umfang-1", modelle: fehlt1.map(lang), warum: "Großer Kontext: bleibt gpt-oss leer, hilft „niedrig“, ist gemma eine Ausweichlösung? Zugleich Funktionsprüfung KI-Worker 1.7.0." };
  const gut1 = u.filter(bestanden);
  if (!gut1.length) {
    const fehlt2 = STUFE2.filter((k) => !hat(u, k));
    if (fehlt2.length) return { stufe: 2, aufgabe: "umfang-1", modelle: fehlt2.map(lang), warum: "Kein Modell aus Stufe 1 hat den großen Kontext richtig gelöst – die übrigen kostenlosen Modelle prüfen." };
  }
  const sieger = auswahl(u);
  if (!sieger) return { fertig: true, ergebnis: auswerten(E), warum: "Kein kostenloses Modell löst die Aufgabe mit großem Kontext – Kontext verkleinern statt Modell wechseln." };
  const l2 = E["logik-2"] || [];
  const brauchtNiedrig = sieger.aufwand === "niedrig" || u.some((r) => r.modell === sieger.modell && !r.aufwand && !bestanden(r));
  if (brauchtNiedrig) {
    const plan = [sieger.modell, sieger.modell + ":niedrig"].filter((k) => !l2.some((r) => schluessel(r) === k));
    if (plan.length) return { stufe: 3, aufgabe: "logik-2", modelle: plan, warum: "Sieger nutzt den niedrigen Denkaufwand – prüfen, ob die Qualität bei Sonderfall-Logik sinkt." };
  }
  return { fertig: true, ergebnis: auswerten(E), warum: brauchtNiedrig ? "alle nötigen Stufen gemessen" : "Sieger braucht keinen niedrigen Denkaufwand – Stufe 3 entfällt (spart 2 Aufrufe)." };
}
/* Sieger: bestanden, dann wenigste Ausgabe-Token, dann kürzeste Dauer; normaler Denkaufwand vor „niedrig“ bei Gleichstand */
function auswahl(L) {
  const B = L.filter(bestanden).sort((a, b) => (a.tokenAus ?? 1e9) - (b.tokenAus ?? 1e9) || (a.dauerMs ?? 1e9) - (b.dauerMs ?? 1e9) || (a.aufwand ? 1 : 0) - (b.aufwand ? 1 : 0));
  return B[0] || null;
}
/* Auswertung: Funktionsprüfung KI-Worker 1.7.0, Empfehlung je Arbeitsschritt, Aufrufe und Neurons (Kontingent) */
export function auswerten(E = {}) {
  const alle = Object.values(E).flat();
  const u = E["umfang-1"] || [];
  const n = u.find((r) => r.modell === KURZ["gpt-oss"] && r.aufwand === "niedrig");
  const m = u.find((r) => r.modell === KURZ["gpt-oss"] && !r.aufwand);
  const worker = !n
    ? { stand: "nicht geprüft" }
    : !n.ok
      ? { stand: "Fehler", text: "Aufruf mit „niedrig“ fehlgeschlagen: " + (n.fehler || "ohne Meldung") }
      : n.aufwandGemeldet === "niedrig"
        ? { stand: "angenommen", text: "Denkaufwand „niedrig“ angenommen" + (m && m.denken != null && n.denken != null ? "; Denk-Token " + m.denken + " → " + n.denken : "; Denk-Token nicht gemeldet") + (n.leer ? "; Antwort trotzdem leer" : "") }
        : n.aufwandGemeldet === "nicht_unterstuetzt"
          ? { stand: "nicht unterstützt", text: "Parameter abgelehnt, Rückfall ohne Parameter hat funktioniert – keine Wirkung auf den Denkaufwand" }
          : { stand: "unklar", text: "Worker meldet keinen Denkaufwand (vor 1.7.0?)" };
  const sieger = auswahl(u);
  const zweiter = auswahl(u.filter((r) => sieger && r.modell !== sieger.modell));
  const l2 = E["logik-2"] || [];
  const l2n = l2.find((r) => r.aufwand === "niedrig"),
    l2m = l2.find((r) => !r.aufwand);
  return {
    aufrufe: alle.length,
    neurons: alle.reduce((s, r) => s + (Number(r.neurons) || 0), 0),
    leer: alle.filter((r) => r.leer).length,
    worker,
    korrektur: sieger ? schluessel(sieger) : null,
    ersatz: zweiter ? schluessel(zweiter) : null,
    niedrigQualitaet: l2n && l2m ? (bestanden(l2n) === bestanden(l2m) ? "gleich" : bestanden(l2n) ? "besser" : "schlechter") : "nicht gemessen",
    // Diagnose und Korrektur bleiben beim selben Modell, solange die Diagnose nicht der Engpass ist (2.60: Datei 6/6)
    diagnose: "gpt-oss-120b (unverändert; Engpass war die Korrektur, nicht die Diagnose)",
  };
}

if (process.argv[1] && process.argv[1].endsWith("ki-vergleich.mjs")) {
  const datei = process.argv[2];
  const E = datei ? JSON.parse(readFileSync(datei, "utf8")) : {};
  const s = naechsterSchritt(E);
  // Ausgabe für probe_modelle (Kurzform „modell[:niedrig]“) – höchstens 3, nur bekannte kostenlose Modelle
  if (s.modelle) s.modelle = s.modelle.filter((k) => PROBE_MODELLE.includes(k.split(":")[0])).slice(0, 3);
  console.log(JSON.stringify(s, null, 2));
}
