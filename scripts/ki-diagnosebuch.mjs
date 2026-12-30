/* Diagnosebuch der KI-Korrektur (ab 2.61)

   Anlass: Blindtest fehler-7 (30.12.2026). Die Analyse (Schritt 1) benannte die richtige Ursache mit konkreten
   Codebezügen. Der Korrekturschritt wechselte ohne jeden Beleg zu einer anderen Stelle (einem Zeilenfilter), beide
   Versuche änderten diese falsche Stelle, die richtige Erstdiagnose ging verloren.

   Verfahren:
   1. Jede Diagnose wird festgehalten (Stufe, Datei, Funktion, Ursache, Codebezüge, später das Ergebnis).
   2. Eine neue Änderung wird mit der jüngsten NICHT widerlegten Diagnose verglichen: betrifft sie deren Funktion und
      mindestens einen ihrer Codebezüge (z. B. „body.length“, „f.prio“)?
   3. Weicht sie ab, muss die Antwort unter VERGLEICH: begründen, warum die frühere Diagnose falsch ist – mit einem
      Beleg aus dem Code (Zeilennummer, Bezeichner oder zitierter Code). Ohne Beleg wird die Antwort nicht getestet;
      die KI erhält beide Hypothesen nebeneinander und entscheidet erneut.
   4. Eine Diagnose gilt als widerlegt, wenn ihre Umsetzung fachlich gescheitert ist (nicht bei einem fehlerhaften
      eigenen Test). Dann ist ein Wechsel ohne weitere Begründung zulässig.
   Die Erstdiagnose wird NICHT als richtig vorausgesetzt: Sie kann mit Beleg verworfen werden, und eine widerlegte
   Diagnose bindet nicht mehr. Allgemein gehalten: kein Wissen über einzelne Übungen. */

const kurz = (s, n) => String(s || "").slice(0, n);

/* Codebezüge aus einer Ursachenbeschreibung: Ausdrücke mit Punkt (r.cur.erg), Unterstrich (ki_nicht_verfuegbar),
   Binnengroßbuchstaben (monthCloseText) und Inhalte in Backticks. Dateipfade und reine Wörter zählen nicht. */
export function codeBezuege(text) {
  const t = String(text || "");
  const B = new Set();
  for (const m of t.matchAll(/`([^`]{2,60})`/g)) B.add(m[1].trim());
  for (const m of t.matchAll(/(?<![\w$/.])([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+)(?![\w$])/g)) if (!/\.(js|mjs|css|html|json|md)$/.test(m[1])) B.add(m[1]);
  for (const m of t.matchAll(/(?<![\w$])([a-z][a-z0-9]*_[a-z0-9_]+)(?![\w$])/g)) B.add(m[1]);
  for (const m of t.matchAll(/(?<![\w$.])([a-z][a-z0-9]*[A-Z][\w$]*)(?![\w$.])/g)) B.add(m[1]);
  return [...B].filter((x) => x.length >= 3).slice(0, 8);
}

export function diagnoseEintragen(Z, d) {
  Z.diagnosen = Array.isArray(Z.diagnosen) ? Z.diagnosen : [];
  const e = {
    stufe: kurz(d.stufe, 20),
    datei: d.datei ? kurz(d.datei, 120) : null,
    funktion: d.funktion ? kurz(d.funktion, 120) : null,
    ursache: kurz(d.ursache, 300),
    bezuege: codeBezuege(d.ursache),
    wahrscheinlichkeit: typeof d.wahrscheinlichkeit === "number" ? d.wahrscheinlichkeit : null,
    vergleich: d.vergleich ? kurz(d.vergleich, 300) : null,
    abweichung: !!d.abweichung,
    unbelegt: !!d.unbelegt,
    ergebnis: "offen",
  };
  Z.diagnosen.push(e);
  if (Z.diagnosen.length > 6) Z.diagnosen = Z.diagnosen.slice(-6);
  return e;
}

/* Ergebnis der jüngsten Versuchsdiagnose nachtragen (nach dem Testlauf oder einer Ablehnung) */
export function diagnoseErgebnis(Z, ergebnis, { widerlegt = false } = {}) {
  const D = Array.isArray(Z.diagnosen) ? Z.diagnosen : [];
  for (let i = D.length - 1; i >= 0; i--)
    if (/^versuch/.test(D[i].stufe)) {
      D[i].ergebnis = kurz(ergebnis, 160);
      if (widerlegt) {
        D[i].widerlegt = true;
        // dieselbe Hypothese aus einer früheren Stufe (gleiche Funktion, gemeinsamer Bezug) gilt ebenfalls als widerlegt
        for (let k = 0; k < i; k++) if (!D[k].widerlegt && passt(D[k], D[i].funktion ? D[i].funktion.split(", ") : [], D[i].bezuege.join(" "))) D[k].widerlegt = true;
      }
      return;
    }
}

function passt(d, funktionen, aenderungsText) {
  const fnOk = !d.funktion || !funktionen.length || funktionen.some((f) => d.funktion.split(/[,\s]+/).includes(f));
  const eigene = d.bezuege.filter((b) => b !== d.funktion && !(d.funktion || "").split(/[,\s]+/).includes(b));
  const bezugOk = !eigene.length || eigene.some((b) => aenderungsText.includes(b));
  return fnOk && bezugOk;
}

/* Vergleich einer neuen Änderung mit der jüngsten nicht widerlegten Diagnose.
   funktionen: von der Änderung betroffene Funktionen; aenderung: geänderte Zeilen (+/-) als Text; vergleich: Angabe
   VERGLEICH der Antwort. Ergebnis: { abweichung, begruendet, text } */
export function abweichungPruefen(Z, { funktionen = [], aenderung = "", vergleich = "" } = {}) {
  const D = (Array.isArray(Z.diagnosen) ? Z.diagnosen : []).filter((d) => !d.widerlegt && !d.unbelegt);
  const bezug = D.length ? D[D.length - 1] : null;
  if (!bezug) return { abweichung: false, begruendet: true, text: "" };
  if (passt(bezug, funktionen, aenderung)) return { abweichung: false, begruendet: true, text: "", bezug };
  const v = String(vergleich || "");
  // Beleg: Zeilennummer, zitierter Code oder ein Bezeichner aus dem Code – nicht nur eine Behauptung
  const beleg = v.length >= 30 && (/\bZeile\s*\d+|\bZ\.\s*\d+|`[^`]{3,}`|[A-Za-z_$][\w$]*\.[A-Za-z_$]|[a-z][a-z0-9]*[A-Z]\w*\s*\(/.test(v));
  const text =
    "Deine Änderung betrifft " + (funktionen.length ? funktionen.join(", ") : "eine andere Stelle") + ", die frühere Diagnose (" + bezug.stufe + ") nannte " + (bezug.funktion || "eine andere Stelle") +
    (bezug.bezuege.length ? " mit den Codebezügen " + bezug.bezuege.join(", ") : "") + ": „" + kurz(bezug.ursache, 200) + "“. Sie ist nicht widerlegt. " +
    "Prüfe beide Hypothesen am Code: Setze die frühere um, oder begründe unter VERGLEICH: mit einem Beleg (Zeile, zitierter Code), warum sie falsch ist.";
  return { abweichung: true, begruendet: beleg, text, bezug };
}

/* Für die Anfrage: kurzes, nachvollziehbares Diagnosebuch (nur Hypothesen und Ergebnisse, nie eine Lösung) */
export function diagnoseBuch(Z) {
  const D = Array.isArray(Z.diagnosen) ? Z.diagnosen : [];
  if (!D.length) return [];
  return D.slice(-4).map((d) => ({
    stufe: d.stufe,
    stelle: [d.datei, d.funktion].filter(Boolean).join(" · ") || "–",
    ursache: d.ursache,
    bezuege: d.bezuege,
    ergebnis: d.widerlegt ? "widerlegt (" + d.ergebnis + ")" : d.unbelegt ? "verworfen ohne Beleg – nicht getestet" : d.ergebnis,
  }));
}
