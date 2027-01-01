// 2.51: alternative Korrekturverfahren (ganze Funktion, Einzelzeilen, zweistufig), Herkunftsprüfung (das Werkzeug darf
// Form anpassen, aber nie eigenen Inhalt einbringen) und neutrale Formatprobe für den Modellvergleich. Nur Node.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { antwortZerlegen, aenderungenZuDiff, herkunftPruefen, funktionFinden, zeileFinden, formatFuer, FORMAT_TEXT, FORMAT_FUNKTION, FORMAT_ZEILEN, VERFAHREN, ENDE_ZEILE } from "../scripts/ki-antwort.mjs";
import { kiAnfrage, kiAntwortLesen, kiAnalyseLesen } from "../scripts/ki-analyse.mjs";
import { vorschlagen } from "../scripts/ki-reparatur.mjs";
import { AUFGABEN, probeAnfrage, probeBewerten, probePlan, probeAusfuehren, probeText, PROBE_MODELLE, PROBE_GRENZE } from "../scripts/ki-formatprobe.mjs";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const KOPF = ["URSACHE: Vergleich vertauscht", "WAHRSCHEINLICHKEIT: 0.8", "RISIKO: gering", "BEGRUENDUNG: kurz", "TESTS:"];
const TEST = ["<<<<<<< NEUE_DATEI tests/ki-x.spec.mjs", 'import { test, expect } from "@playwright/test";', 'test("probe x", () => expect(1).toBe(1));', ">>>>>>> ENDE"]; // Testtitel ab 2.54 mindestens 3 Zeichen (statische Testprüfung)
const RECHNER = ["// Rechner", "function summe(a, b) {", "  const x = a;", "  return x - b;", "}", "", "function rest(a) {", "  return a;", "}", ""].join("\n");
const les = (p) => (p === "js/rechner.js" ? RECHNER : null);

test("2.51 Verfahren funktion: ganze Funktion wird ersetzt, Nachbarn bleiben unberührt; falscher Name/fehlende Funktion → abgelehnt", () => {
  const t = [...KOPF, "<<<<<<< FUNKTION js/rechner.js summe", "function summe(a, b) {", "  const x = a;", "  return x + b;", "}", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n");
  const z = antwortZerlegen(t);
  expect(z.ok, z.fehler.join()).toBe(true);
  expect(z.aenderungen[0]).toMatchObject({ art: "funktion", datei: "js/rechner.js", name: "summe" });
  const d = aenderungenZuDiff(".", z.aenderungen, { erlaubteDateien: ["js/rechner.js"], lesen: les });
  expect(d.ok, (d.fehler || []).join()).toBe(true);
  expect(d.diff).toMatch(/^-  return x - b;$/m);
  expect(d.diff).toMatch(/^\+  return x \+ b;$/m);
  expect(d.diff).not.toMatch(/^[-+].*rest/m);
  expect(herkunftPruefen(d.diff, t).ok).toBe(true);
  // andere Funktion deklariert / nicht vorhanden / mehrfach
  const T = new Set();
  expect(funktionFinden(RECHNER, { name: "summe", neu: ["function anders(a) {", "}"] }, T)).toMatchObject({ ok: false, klasse: "format" });
  expect(funktionFinden(RECHNER, { name: "fehlt", neu: ["function fehlt() {}"] }, T)).toMatchObject({ ok: false });
  expect(funktionFinden(RECHNER + "function summe() {\n}\n", { name: "summe", neu: ["function summe() {}"] }, T).grund).toMatch(/2-mal/);
  // ungültiger Name im Kopf
  expect(antwortZerlegen([...KOPF, "<<<<<<< FUNKTION js/rechner.js summe();x", "x", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n")).ok).toBe(false);
});

test("2.51 Verfahren zeilen: ALT wird gegen die Datei geprüft; Nummer nur bei eindeutigem Treffer in der Nähe korrigiert; Einrückung übernommen (vermerkt)", () => {
  const blk = (nr, alt, ...neu) => [...KOPF, "<<<<<<< ZEILE js/rechner.js " + nr, "ALT: " + alt, ...neu.map((x) => "NEU: " + x), ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n");
  const t = blk(4, "return x - b;", "return x + b;");
  const z = antwortZerlegen(t);
  expect(z.ok, z.fehler.join()).toBe(true);
  const d = aenderungenZuDiff(".", z.aenderungen, { erlaubteDateien: ["js/rechner.js"], lesen: les });
  expect(d.ok, (d.fehler || []).join()).toBe(true);
  expect(d.diff).toMatch(/^\+  return x \+ b;$/m);
  expect(d.toleranzen).toContain("Einrückung der Zeile übernommen");
  // Nummer daneben, ALT eindeutig → korrigiert und vermerkt
  const d2 = aenderungenZuDiff(".", antwortZerlegen(blk(6, "return x - b;", "return x + b;")).aenderungen, { erlaubteDateien: ["js/rechner.js"], lesen: les });
  expect(d2.ok).toBe(true);
  expect(d2.toleranzen).toContain("Zeilennummer korrigiert (ALT eindeutig in der Nähe)");
  // ALT passt nicht → Kontextfehler, nichts geraten
  const d3 = aenderungenZuDiff(".", antwortZerlegen(blk(4, "return x * b;", "return x + b;")).aenderungen, { erlaubteDateien: ["js/rechner.js"], lesen: les });
  expect(d3).toMatchObject({ ok: false, klasse: "kontext" });
  // mehrdeutig („return a;“ nur einmal; „}“ mehrfach) → abgelehnt
  expect(zeileFinden(RECHNER, { zeile: 1, alt: "}", neu: ["};"] }, new Set()).ok).toBe(false);
  // Block ohne ALT oder mit fremden Zeilen → Formatfehler
  expect(antwortZerlegen([...KOPF, "<<<<<<< ZEILE js/rechner.js 4", "NEU: x", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n")).klasse).toBe("format");
  expect(antwortZerlegen([...KOPF, "<<<<<<< ZEILE js/rechner.js 4", "ALT: a", "irgendwas", "NEU: x", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n")).klasse).toBe("format");
  expect(antwortZerlegen([...KOPF, "<<<<<<< ZEILE js/rechner.js vier", "ALT: a", "NEU: x", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n")).ok).toBe(false);
});

test("2.51 Herkunftsprüfung: jede hinzugefügte Zeile stammt aus der Modellantwort – das Werkzeug ergänzt nie selbst Inhalt", () => {
  const diff = ["--- a/js/rechner.js", "+++ b/js/rechner.js", "@@ -1,3 +1,3 @@", "-  return x - b;", "+  return x + b;"].join("\n");
  expect(herkunftPruefen(diff, "NEU: return x + b;").ok).toBe(true);
  expect(herkunftPruefen(diff, "    return x + b;   ").ok).toBe(true); // nur Rand-Leerzeichen
  const h = herkunftPruefen(diff, "URSACHE: Plus statt Minus – return x + b wäre richtig");
  expect(h.ok).toBe(false);
  expect(h.fremd).toEqual(["return x + b;"]);
  // kiAntwortLesen wendet sie für alle Verfahren an (gültige Antwort → bestanden)
  const t = [...KOPF, "<<<<<<< ZEILE js/finance.js 1", "ALT: " + readFileSync(root + "/js/finance.js", "utf8").split("\n")[0].trim(), "NEU: // geändert", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n");
  const a = kiAntwortLesen(t, { erlaubteDateien: ["js/finance.js"], root });
  expect(a.ok, (a.fehler || []).join()).toBe(true);
});

test("2.51 Anfrage je Verfahren: eigenes Format, nummerierte Ausschnitte nur bei zeilen, Fokus ersetzt die Ausschnitte; keine Lösungshinweise", () => {
  expect(VERFAHREN).toEqual(["bloecke", "funktion", "zeilen", "zweistufig", "gezielt", "sparsam"]); // ab 2.63 „sparsam“
  expect(formatFuer("sparsam")).toBe(FORMAT_TEXT); // Korrektur in Blöcken wie „gezielt“
  expect(formatFuer("bloecke")).toBe(FORMAT_TEXT);
  expect(formatFuer("funktion")).toBe(FORMAT_FUNKTION);
  expect(formatFuer("zweistufig")).toBe(FORMAT_FUNKTION);
  expect(formatFuer("zeilen")).toBe(FORMAT_ZEILEN);
  expect(formatFuer("unbekannt")).toBe(FORMAT_TEXT);
  for (const f of [FORMAT_FUNKTION, FORMAT_ZEILEN]) expect(f).toMatch(/erfundene Datei/);
  const st = { fehlerkennung: "x", komponente: "Test", titel: "T", beschreibung: "", erwartet: "", tatsaechlich: "" };
  const aus = { teile: [{ datei: "js/rechner.js", von: 10, bis: 12, text: "a\nb\nc" }] };
  const kand = [{ datei: "js/rechner.js", gruende: ["Test"] }];
  const z = JSON.stringify(kiAnfrage(st, kand, aus, [], null, null, { verfahren: "zeilen" }));
  expect(z).toContain("10| a\\n11| b\\n12| c");
  expect(JSON.stringify(kiAnfrage(st, kand, aus, [], null))).not.toContain("10| a");
  const f = JSON.stringify(kiAnfrage(st, kand, aus, [], null, null, { verfahren: "zweistufig", fokus: { datei: "js/rechner.js", von: 2, bis: 5, text: "function summe" } }));
  expect(f).toContain("function summe");
  expect(f).not.toContain("a\\nb\\nc");
});

test("2.51 zweistufig: Analyse (ohne Code) → Fokus auf die genannte Funktion aus der Datei → Funktionsvorschlag; Analyse zählt als KI-Aufruf, nicht als Versuch", async () => {
  const U = JSON.parse(readFileSync(root + "/scripts/ki-uebung/fehler-1.json", "utf8"));
  const L = readFileSync(root + "/js/finance.js", "utf8").split("\n");
  const s0 = L.findIndex((z) => /^function finParseCsv\(/.test(z));
  let e0 = s0;
  while (L[e0] !== "}") e0++;
  const fn = L.slice(s0, e0 + 1);
  const neu = fn.map((z, i) => (i === 1 ? z + " // geprüft" : z));
  const antworten = [
    ["URSACHE: Vorzeichen", "WAHRSCHEINLICHKEIT: 0.7", "DATEI: js/finance.js", "FUNKTION: finParseCsv", "BEGRUENDUNG: kurz", ENDE_ZEILE].join("\n"),
    [...KOPF, "<<<<<<< FUNKTION js/finance.js finParseCsv", ...neu, ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n"),
  ];
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: antworten[gesendet.length - 1], neurons: 10, abbruch: "stop" });
  const Z = await vorschlagen({ root, stoerung: { id: "zweistufig-test", ...U }, ki, verfahren: "zweistufig" });
  expect(gesendet.length).toBe(2);
  expect(JSON.stringify(gesendet[0])).toContain("noch KEIN Code");
  expect(JSON.stringify(gesendet[1])).toContain("FUNKTION <pfad/zur/datei> <funktionsname>");
  expect(Z.analyseKi).toMatchObject({ ok: true, datei: "js/finance.js", funktion: "finParseCsv" });
  expect(Z.kiAufrufe).toBe(2);
  expect(Z.versuche.length).toBe(0);
  expect(Z.offen, JSON.stringify(Z.versuche)).toBeTruthy();
  expect(Z.offen.diff).toMatch(/\/\/ geprüft/);
  expect(Z.diagnose[0].stufe).toBe("analyse");
  // Analyse nennt eine Datei außerhalb der Kandidaten → abgelehnt (kein Fokus)
  expect(kiAnalyseLesen(antworten[0].replace("js/finance.js", "server/agent-core.mjs"), { erlaubteDateien: ["js/finance.js"], root }).ok).toBe(false);
  expect(kiAnalyseLesen(antworten[0].replace("finParseCsv", "gibtEsNicht"), { erlaubteDateien: ["js/finance.js"], root })).toMatchObject({ ok: false, klasse: "kontext" });
  // unbekanntes Verfahren → Standard
  const Z2 = await vorschlagen({ root, stoerung: { id: "v-test", ...U }, ki: async () => ({ ok: false, status: 429, fehler: "x" }), verfahren: "unsinn" });
  expect(Z2.verfahren).toBe("bloecke");
});

test("2.51 Formatprobe: neutrale erfundene Aufgaben, Bewertung ohne Ausführung, höchstens 3 Aufrufe, nur Modelle der festen Liste", async () => {
  expect(Object.keys(AUFGABEN)).toEqual(["form-1", "logik-1", "logik-2", "umfang-1"]); // umfang-1 ab 2.66 (Kontextprobe)
  for (const [k, A] of Object.entries(AUFGABEN)) {
    expect(A.datei, k).toMatch(/^js\/probe\//);
    expect(A.inhalt, k).toMatch(/erfundene Datei ohne Bezug/);
    // keine Lösung in der Anfrage
    const m = JSON.stringify(probeAnfrage(k, "bloecke"));
    for (const l of A.loesungen) if (n(l) !== n(A.inhalt)) expect(k === "form-1" || !m.includes(l.split("\n").find((z) => !A.inhalt.includes(z)) || "§"), k).toBe(true);
  }
  expect(probePlan("@cf/openai/gpt-oss-120b,@cf/fremd/x,@cf/qwen/qwen2.5-coder-32b-instruct", "bloecke,zweistufig,funktion")).toEqual([
    { modell: "@cf/openai/gpt-oss-120b", verfahren: "bloecke" },
    { modell: "@cf/openai/gpt-oss-120b", verfahren: "funktion" },
    { modell: "@cf/qwen/qwen2.5-coder-32b-instruct", verfahren: "bloecke" },
  ]);
  expect(probePlan("", "").length).toBe(1);
  expect(PROBE_GRENZE.aufrufe).toBe(3);
  expect(PROBE_MODELLE.length).toBe(5); // ab KI-Worker 1.6.0 ohne DeepSeek (nur mit bezahltem Zahlungsmittel nutzbar)
  const E = ENDE_ZEILE;
  const r1 = probeBewerten("logik-1", `URSACHE: a\nWAHRSCHEINLICHKEIT: 0.9\n<<<<<<< ZEILE js/probe/summe.js 4\nALT: for (let i = 1; i < liste.length; i++) s += liste[i];\nNEU: for (let i = 0; i < liste.length; i++) s += liste[i];\n>>>>>>> ENDE\n${E}`);
  expect(r1).toMatchObject({ format: true, syntax: true, inhalt: "richtig", herkunft: true });
  // bekannte Fehlform und unbekannte Lösung: nie geraten
  expect(probeBewerten("logik-1", `URSACHE: a\nWAHRSCHEINLICHKEIT: 0.9\n<<<<<<< ZEILE js/probe/summe.js 4\nALT: for (let i = 1; i < liste.length; i++) s += liste[i];\nNEU: for (let i = 1; i <= liste.length; i++) s += liste[i];\n>>>>>>> ENDE\n${E}`).inhalt).toBe("falsch");
  expect(probeBewerten("logik-2", `URSACHE: a\nWAHRSCHEINLICHKEIT: 0.9\n<<<<<<< FUNKTION js/probe/kalender.js istSchaltjahr\nfunction istSchaltjahr(j) {\n  if (j % 400 === 0) return true;\n  return j % 4 === 0 && j % 100 !== 0;\n}\n>>>>>>> ENDE\n${E}`).inhalt).toBe("unklar");
  // Syntaxfehler → falsch (nur node --check, nichts ausgeführt)
  expect(probeBewerten("form-1", `URSACHE: a\nWAHRSCHEINLICHKEIT: 1\n<<<<<<< ERSETZEN js/probe/grenze.js\nconst GRENZE = 10;\n=======\nconst GRENZE = 20 +;\n>>>>>>> ENDE\n${E}`)).toMatchObject({ format: true, syntax: false, inhalt: "falsch" });
  // Formfehler wie im Übungslauf (Block ohne Trennzeile) wird als Format erkannt
  expect(probeBewerten("form-1", `URSACHE: a\nWAHRSCHEINLICHKEIT: 1\n<<<<<<< ERSETZEN js/probe/grenze.js\nconst GRENZE = 20;\n>>>>>>> ENDE\n${E}`)).toMatchObject({ format: false, klasse: "format" });
  // andere Datei → abgelehnt
  expect(probeBewerten("form-1", `URSACHE: a\nWAHRSCHEINLICHKEIT: 1\n<<<<<<< ERSETZEN js/finance.js\na\n=======\nb\n>>>>>>> ENDE\n${E}`).format).toBe(false);
  // Ablauf mit Attrappe: Kontingent erschöpft → sofort Ende
  const calls = [];
  const P = await probeAusfuehren({ aufgabe: "form-1", plan: probePlan(PROBE_MODELLE.slice(0, 3).join(","), "bloecke"), ki: async (m, modell) => (calls.push(modell), calls.length === 1 ? { ok: true, text: `URSACHE: a\nWAHRSCHEINLICHKEIT: 1\n<<<<<<< ERSETZEN js/probe/grenze.js\nconst GRENZE = 10;\n=======\nconst GRENZE = 20;\n>>>>>>> ENDE\n${E}`, abbruch: "stop", dauerMs: 1200, neurons: 40 } : { ok: false, status: 429, fehler: "KI-Worker 429" }) });
  expect(calls.length).toBe(2);
  expect(P.ergebnisse[0]).toMatchObject({ format: true, inhalt: "richtig" });
  expect(probeText(P)).toMatch(/\| `llama-3\.3-70b-instruct-fp8-fast` \| bloecke \| ok \| ok \| richtig \| 1\.2 s \| 40 \| stop \|/);
});
const n = (t) => String(t).replace(/\s+/g, " ").trim();

test("2.51 KI-Worker 1.5.0: Status nennt echte Codeaufrufe und Neurons des Tages (nur Zähler), Grenzen unverändert", async () => {
  const { handleKi, CODE, KI_VERSION } = await import("../server/ki-core.mjs");
  expect(KI_VERSION).toBe("1.7.0");
  expect(CODE).toMatchObject({ budget: 2400, aufrufeJeTag: 6 });
  const now = Date.parse("2026-12-18T10:00:00Z");
  const m = new Map([["ki:code:2026-12-18", { neurons: 812.4, aufrufe: 3 }]]);
  const store = { get: async (k) => m.get(k) ?? null, put: async (k, v) => m.set(k, v) };
  const st = JSON.parse((await handleKi({ method: "GET", path: "/v1/ki/status", now }, { ai: {}, store, korrekturAktiv: true })).body);
  expect(st.codeHeute).toEqual({ aufrufe: 3, neurons: 812, grenzeAufrufe: 6, grenzeNeurons: 2400 });
  // ohne Korrekturablauf: keine Angabe
  expect(JSON.parse((await handleKi({ method: "GET", path: "/v1/ki/status", now }, { ai: {}, store })).body).codeHeute).toBeUndefined();
});
