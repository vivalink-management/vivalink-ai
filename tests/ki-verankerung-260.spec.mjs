// 2.60: Verankerung von KI-Angaben im tatsächlichen Programmcode (scripts/ki-verankerung.mjs). Befund fehler-7 (24./27.12.):
// Die richtige Stelle lag im Kontext, das Modell erfand aber Dateien, Funktionen und Suchtexte; das Werkzeug meldete
// nur „nicht gefunden“. Jetzt: ähnliche vorhandene Funktionen, wirklicher Ort eines Suchtexts, Funktionsverzeichnis,
// Aufrufe nicht vorhandener Funktionen in neuen Tests – als Befunde (Fakten, keine Lösung) für den nächsten Versuch.
// Beispiele bewusst ohne Übungsfälle (Ausnahme: fehler-1 als Störungsrahmen wie in ki-gezielt-257). Nur Node.
import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { ENDE_ZEILE } from "../scripts/ki-antwort.mjs";
import { analysieren, komponentenKarte, kiGezieltAnfrage, kiGezieltLesen, nachfordern, kiAnfrage, dateiUebersicht, KONTEXT } from "../scripts/ki-analyse.mjs";
import { namensTeile, bezeichnerAus, aehnlicheFunktionen, suchtextOrten, funktionsVerzeichnis, aehnlicheDateien, testBezeichnerPruefen, befundeZuAblehnung, ohneTexte } from "../scripts/ki-verankerung.mjs";
import { vorschlagen, GRENZEN } from "../scripts/ki-reparatur.mjs";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const U = JSON.parse(readFileSync(root + "/scripts/ki-uebung/fehler-1.json", "utf8"));
const K = komponentenKarte(root);
const KOPF = ["URSACHE: Reihenfolge falsch", "WAHRSCHEINLICHKEIT: 0.7", "RISIKO: gering", "BEGRUENDUNG: kurz", "TESTS:"];
const TEST = ["<<<<<<< NEUE_DATEI tests/ki-v.spec.mjs", 'import { test, expect } from "@playwright/test";', 'test("probe v", () => expect(1).toBe(1));', ">>>>>>> ENDE"];
const neuerTest = (code) => "--- /dev/null\n+++ b/tests/ki-neu.spec.mjs\n@@ -0,0 +1 @@\n" + code.split("\n").map((z) => "+" + z).join("\n") + "\n";

test("Namensteile und Bezeichner: Binnengroßbuchstaben, Unterstriche, Füllwörter der Modellangabe entfallen", () => {
  expect(namensTeile("parseTaskOrder")).toEqual(["parse", "task", "order"]);
  expect(namensTeile("MAX_BLOB_SIZE")).toEqual(["blob", "size"]);
  expect(bezeichnerAus("sortTasksByDue / orderTaskList (oder ähnlich)")).toEqual(["sortTasksByDue", "orderTaskList"]);
});

test("Erfundener Funktionsname → ähnlichste vorhandene Funktionen (seltene Namensteile zählen mehr); vorhandener Name → genau dieser", () => {
  expect(K.ort.orderTasks).toBeTruthy();
  const a = aehnlicheFunktionen(K, "orderTasksByDeadline (oder ähnlich)");
  expect(a.length).toBeGreaterThan(0);
  expect(a.map((x) => x.name)).toContain("orderTasks");
  for (const x of a) expect(K.ort[x.name]).toBe(x.datei); // nur vorhandene Funktionen
  expect(aehnlicheFunktionen(K, "orderTasks")).toEqual([expect.objectContaining({ name: "orderTasks", exakt: true })]);
  expect(aehnlicheFunktionen(K, "qqqZzzXyw")).toEqual([]);
});

test("Suchtext orten: wirklicher Ort eines kopierten Blocks; erfundener Text kommt nirgends vor", () => {
  const datei = K.ort.orderTasks;
  const L = K.inhalt[datei].split("\n");
  const i = L.findIndex((z) => /^function orderTasks\(/.test(z));
  const o = suchtextOrten(K, L.slice(i, i + 4));
  expect(o.orte[0]).toMatchObject({ datei, zeile: i + 1 });
  expect(suchtextOrten(K, ["const ganzErfundeneZeile = gibtEsNicht(42);"]).orte).toEqual([]);
  // Befund für die nächste Antwort: anderer Ort bzw. nicht vorhanden (mit den Funktionen der gewählten Datei)
  const fremd = K.dateien.find((f) => f !== datei && /^js\//.test(f));
  expect(befundeZuAblehnung(K, [{ art: "ersetzen", datei: fremd, suchen: L.slice(i, i + 4) }], [fremd + ": Suchtext nicht im vorhandenen Code gefunden"])[0]).toContain("sondern in " + datei);
  const b = befundeZuAblehnung(K, [{ art: "ersetzen", datei: fremd, suchen: ["const ganzErfundeneZeile = gibtEsNicht(42);"] }], [fremd + ": Suchtext nicht im vorhandenen Code gefunden"]);
  expect(b[0]).toMatch(/kommt in keiner freigegebenen Datei vor/);
  expect(b[0]).toContain(K.definiert[fremd][0].name);
  // nicht vorhandene Datei → ähnliche vorhandene Pfade
  expect(aehnlicheDateien(K, "js/woche.mjs")).toContain("js/woche.js");
  expect(befundeZuAblehnung(K, [{ art: "ersetzen", datei: "js/woche.mjs", suchen: ["x"] }], ["js/woche.mjs: Datei nicht vorhanden"])[0]).toContain("js/woche.js");
  // ohne passenden Fehler: kein Befund (nichts erfinden)
  expect(befundeZuAblehnung(K, [{ art: "ersetzen", datei: fremd, suchen: L.slice(i, i + 4) }], [fremd + ": Änderungen überlappen sich"])).toEqual([]);
});

test("Funktionsverzeichnis: nur Namen@Zeile vorhandener Funktionen, begrenzt; kein Code", () => {
  const d = [K.ort.orderTasks];
  const v = funktionsVerzeichnis(K, d);
  expect(v).toContain("orderTasks@");
  expect(v).not.toMatch(/function |=>|\{/);
  expect(funktionsVerzeichnis(K, K.dateien).length).toBeLessThanOrEqual(2500);
});

test("Neue Tests: Aufruf einer nicht vorhandenen App-Funktion wird erkannt (mit ähnlichen Namen); kein Fehlalarm bei allen vorhandenen Tests", () => {
  const r = testBezeichnerPruefen(K, neuerTest('import { test, expect } from "@playwright/test";\ntest("x", async ({ page }) => {\n  const n = await page.evaluate(() => orderTaskList([]).length);\n  expect(n).toBe(0);\n});'));
  expect(r.ok).toBe(false);
  expect(r.fehler[0].text).toContain("„orderTaskList“");
  expect(r.fehler[0].text).toContain("orderTasks");
  // im Vorschlag selbst hinzugefügte Funktion, lokale Hilfsfunktion, Methode, Browserfunktion, Text in Zeichenketten → kein Befund
  const ok = testBezeichnerPruefen(
    K,
    "--- a/js/woche.js\n+++ b/js/woche.js\n@@ -1 +1,2 @@\n+function neuHilfeXy() { return 1; }\n" +
      neuerTest('import { test, expect } from "@playwright/test";\nasync function warteKurz(p) { return p; }\nconst fake = { machWas() { return 1; } };\ntest("y", async ({ page }) => {\n  // gibtEsNichtImKommentar()\n  await warteKurz(page);\n  const s = "nurImText() https://beispiel.invalid";\n  const v = await page.evaluate(() => (scrollTo(0, 0), neuHilfeXy(), document.querySelector("body").getAttribute("x")));\n  expect(fake.machWas() + s.length + (v ? 1 : 0)).toBeGreaterThan(0);\n});'),
  );
  expect(ok.fehler).toEqual([]);
  let fehlalarm = [];
  for (const f of readdirSync(root + "/tests").filter((x) => x.endsWith(".spec.mjs"))) {
    const t = readFileSync(root + "/tests/" + f, "utf8");
    const r2 = testBezeichnerPruefen(K, "--- /dev/null\n+++ b/tests/" + f + "\n" + t.split("\n").map((z) => "+" + z).join("\n"));
    if (!r2.ok) fehlalarm.push(...r2.fehler.map((x) => x.text));
  }
  expect(fehlalarm).toEqual([]);
});

test("Zerleger: Kommentare und Zeichenketten entfernt, Code in ${…} bleibt; Apostroph im Kommentar verschluckt nichts", () => {
  expect(ohneTexte("a(); // it's x\nb('c()'); `t ${d()} u`; /* e() */ f();")).toBe('a(); \nb("");  d()"";  f();');
  expect(ohneTexte('x = "https://a.b"; y();')).toBe('x = ""; y();');
});

test("Schritt 1 (gezielt): Funktionsverzeichnis der Vorauswahl in der Anfrage; erfundene FUNKTION → ähnliche werden nachgefordert und als Befund gemeldet", () => {
  const a = analysieren(root, { id: "v-1", ...U });
  const m1 = kiGezieltAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, dateiUebersicht(root, a._karte), a._karte);
  const t1 = JSON.stringify(m1);
  expect(t1).toContain("Vorhandene Funktionen dieser Dateien");
  expect(t1).toContain(K.definiert[a.kandidaten[0].datei][0].name + "@");
  expect(m1.reduce((n, x) => n + x.content.length, 0)).toBeLessThanOrEqual(KONTEXT.maxZeichen + KONTEXT.beschreibungZeichen + KONTEXT.uebersichtZeichen + 5000 + 2600);
  const an = kiGezieltLesen(["URSACHE: Reihenfolge", "WAHRSCHEINLICHKEIT: 0.5", "DATEI: js/gibt-es-nicht.js", "FUNKTION: orderTasksByDeadline", "SUCHE: Frist", "BEGRUENDUNG: kurz", ENDE_ZEILE].join("\n"), { root, karte: K });
  expect(an.ok).toBe(true);
  expect(an.funktion).toBe("");
  expect(an.funktionen).toContain("orderTasks");
  expect(an.befunde.join(" ")).toMatch(/gibt es nicht/);
  const nf = nachfordern(root, an, { karte: K });
  expect(nf.teile.some((t) => t.nachgefordert === "Funktion orderTasks")).toBe(true);
  // Befunde erreichen die Korrekturanfrage, geschwärzt und begrenzt
  const m2 = kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests, null, a.muster, { befunde: an.befunde });
  expect(JSON.stringify(m2)).toContain("Befunde des Werkzeugs");
  expect(JSON.stringify(kiAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, a.tests, null, a.muster))).not.toContain("Befunde des Werkzeugs");
});

test("Ablauf: erfundener Suchtext → zweiter Versuch erhält den Ort bzw. „nicht vorhanden“ als Befund; höchstens 3 KI-Aufrufe", async () => {
  const datei = K.ort.orderTasks;
  const zeile = K.inhalt[datei].split("\n").find((z) => /^function orderTasks\(/.test(z));
  const a0 = analysieren(root, { id: "v-2", ...U });
  const ziel = a0.kandidaten[0].datei;
  const antworten = [
    [...KOPF, "<<<<<<< ERSETZEN " + ziel, "const ganzErfundeneZeile = gibtEsNicht(42);", "=======", "const ganzErfundeneZeile = 1;", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n"),
    [...KOPF, "<<<<<<< ERSETZEN " + ziel, zeile, "=======", zeile + " // x", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n"),
    "kein Format",
  ];
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: antworten[gesendet.length - 1], neurons: 5, abbruch: "stop" });
  const Z = await vorschlagen({ root, stoerung: { id: "verankerung-1", ...U }, ki });
  expect(gesendet.length).toBeLessThanOrEqual(GRENZEN.kiAufrufe);
  expect(Z.versuche[0].klasse).toBe("kontext");
  expect(Z.versuche[0].befunde[0]).toMatch(/kommt in keiner freigegebenen Datei vor/);
  expect(JSON.stringify(gesendet[1])).toContain("kommt in keiner freigegebenen Datei vor");
  if (ziel !== datei) {
    expect(Z.versuche[1].befunde[0]).toContain("sondern in " + datei);
    expect(JSON.stringify(gesendet[2])).toContain("sondern in " + datei);
  }
});
