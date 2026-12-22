// 2.57: mehrstufige, begrenzte Informationsbeschaffung (Verfahren „gezielt“). Schritt 1: Analyse mit Dateiübersicht,
// das Modell nennt Suchbegriffe; das Werkzeug liefert begrenzte, geschwärzte Fundstellen NUR aus freigegebenem
// Programmcode; Schritt 2: Korrektur mit diesen Fundstellen. Höchstens 3 KI-Aufrufe, Gesamtgröße wie bisher. Nur Node.
// Die Beispiele verwenden bewusst keine Übungsfälle und keine Begriffe aus zurückgehaltenen Prüffällen.
import { test, expect } from "@playwright/test";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { suchbegriffe, ENDE_ZEILE, FORMAT_GEZIELT, VERFAHREN } from "../scripts/ki-antwort.mjs";
import { KONTEXT, analysieren, komponentenKarte, quellDateien, dateiUebersicht, nachfordern, ausschnitteMitNachforderung, kiGezieltAnfrage, kiGezieltLesen, kiAnfrage } from "../scripts/ki-analyse.mjs";
import { vorschlagen, GRENZEN } from "../scripts/ki-reparatur.mjs";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const U = JSON.parse(readFileSync(root + "/scripts/ki-uebung/fehler-1.json", "utf8"));
const KOPF = ["URSACHE: Vergleich vertauscht", "WAHRSCHEINLICHKEIT: 0.8", "RISIKO: gering", "BEGRUENDUNG: kurz", "TESTS:"];
const TEST = ["<<<<<<< NEUE_DATEI tests/ki-x.spec.mjs", 'import { test, expect } from "@playwright/test";', 'test("probe x", () => expect(1).toBe(1));', ">>>>>>> ENDE"];
const groesse = (m) => m.reduce((n, x) => n + x.content.length, 0);

test("Suchbegriffe: nur wörtlich, 3–60 Zeichen, höchstens 4, keine Steuerzeichen oder Klammern; „;“ trennt, Komma im Zitat bleibt", () => {
  expect(suchbegriffe("kiZiele; „Teilnehmer, bitte“; ab; <script>; {x}; a\\b")).toEqual(["kiZiele", "Teilnehmer, bitte"]);
  expect(suchbegriffe("eins, zwei, drei, vier, fünf")).toEqual(["eins", "zwei", "drei", "vier"]);
  expect(suchbegriffe("orderTasks(); ORDERTASKS")).toEqual(["orderTasks"]);
  expect(suchbegriffe("x".repeat(61))).toEqual([]);
  expect(suchbegriffe("")).toEqual([]);
  expect(VERFAHREN).toContain("gezielt");
  expect(FORMAT_GEZIELT).toMatch(/^SUCHE: /m);
  expect(FORMAT_GEZIELT).toMatch(/noch KEIN Code/);
});

test("Dateiübersicht: genau die freigegebenen Programmdateien (vollständig), keine Tests/Abläufe/Skripte/Doku, innerhalb der Grenze", () => {
  const u = dateiUebersicht(root);
  const Z = u.split("\n");
  expect(u.length).toBeLessThanOrEqual(KONTEXT.uebersichtZeichen);
  expect(Z.map((z) => z.split(" – ")[0])).toEqual(quellDateien(root));
  for (const z of Z) expect(z).toMatch(/^(js|server)\//);
  for (const z of Z) expect(z.split(" – ")[0]).not.toMatch(/\.github|scripts\/|tests\/|docs\//);
});

test("Nachforderung: Fundstellen nur aus freigegebenem Code, Rangfolge nach Begriffen, Budget, keine Überlappung, deterministisch", () => {
  const K = komponentenKarte(root);
  // Funktion benannt → vollständig; Suchbegriffe → Fenster
  const n = nachfordern(root, { funktion: "orderTasks", suche: ["orderTasks", "Abhängigkeiten"] }, { karte: K });
  expect(n.teile[0]).toMatchObject({ datei: K.ort.orderTasks, nachgefordert: "Funktion orderTasks" });
  expect(n.teile[0].text).toMatch(/^function orderTasks\(/);
  expect(n.zeichen).toBeLessThanOrEqual(KONTEXT.beschreibungZeichen);
  expect(n.teile.length).toBeLessThanOrEqual(1 + KONTEXT.suchMaxFenster);
  for (const t of n.teile) expect(quellDateien(root)).toContain(t.datei);
  for (let i = 0; i < n.teile.length; i++) for (let j = i + 1; j < n.teile.length; j++) if (n.teile[i].datei === n.teile[j].datei) expect(n.teile[i].bis < n.teile[j].von || n.teile[j].bis < n.teile[i].von).toBe(true);
  expect(nachfordern(root, { funktion: "orderTasks", suche: ["orderTasks", "Abhängigkeiten"] }, { karte: K })).toEqual(n);
  // Begriff, der nur außerhalb des freigegebenen Codes steht (Ablauf-Datei) → nichts
  const nur = "KK_VERFAHREN";
  expect(readFileSync(root + "/.github/workflows/ki-korrektur.yml", "utf8")).toContain(nur);
  expect(nachfordern(root, { suche: [nur] }, { karte: K }).teile).toEqual([]);
  // unbekannte Funktion → nur Suchbegriffe; kleineres Budget wird eingehalten
  const k2 = nachfordern(root, { funktion: "gibtEsNicht", suche: ["orderTasks"] }, { karte: K, budget: 900 });
  expect(k2.zeichen).toBeLessThanOrEqual(900);
  expect(k2.teile.every((t) => /^Suche/.test(t.nachgefordert))).toBe(true);
});

test("Nachforderung schwärzt vertrauliche Inhalte und liest keine Dateien außerhalb js/ und server/", () => {
  const d = mkdtempSync(join(tmpdir(), "gezielt-"));
  try {
    mkdirSync(join(d, "js"));
    mkdirSync(join(d, "docs"));
    const MAIL = ["kontakt", "beispiel-firma.de"].join("@");
    writeFileSync(join(d, "js", "probe.js"), "/* Probe */\nfunction probeSenden(x) {\n  const an = \"" + MAIL + "\";\n  return x + an;\n}\n");
    writeFileSync(join(d, "docs", "geheim.md"), "probeSenden steht auch hier\n");
    const n = nachfordern(d, { funktion: "probeSenden", suche: ["probeSenden"] });
    expect(n.teile.map((t) => t.datei)).toEqual(["js/probe.js"]);
    expect(JSON.stringify(n.teile)).not.toContain(MAIL);
    expect(n.geschwaerzt).toBeGreaterThan(0);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test("Antwort von Schritt 1: Datei außerhalb des freigegebenen Codes abgelehnt; ohne Suchbegriff und ohne vorhandene Funktion abgelehnt", () => {
  const K = komponentenKarte(root);
  const gut = ["URSACHE: x", "WAHRSCHEINLICHKEIT: 0.5", "DATEI: js/assistant.js", "FUNKTION: orderTasks", "SUCHE: orderTasks; Frist", "BEGRUENDUNG: kurz", ENDE_ZEILE].join("\n");
  expect(kiGezieltLesen(gut, { root, karte: K })).toMatchObject({ ok: true, datei: "js/assistant.js", funktion: "orderTasks", suche: ["orderTasks", "Frist"] });
  expect(kiGezieltLesen(gut.replace("js/assistant.js", ".github/workflows/ki-korrektur.yml"), { root, karte: K }).ok).toBe(false);
  expect(kiGezieltLesen(gut.replace("js/assistant.js", "../../etc/passwd"), { root, karte: K }).ok).toBe(false);
  const ohne = gut.replace("SUCHE: orderTasks; Frist", "SUCHE:").replace("FUNKTION: orderTasks", "FUNKTION: gibtEsNicht");
  expect(kiGezieltLesen(ohne, { root, karte: K })).toMatchObject({ ok: false });
  expect(kiGezieltLesen(ohne.replace("FUNKTION: gibtEsNicht", "FUNKTION: orderTasks"), { root, karte: K }).ok).toBe(true);
});

test("Größen: Schritt 1 und Schritt 2 innerhalb fester Grenzen; Zusatz der Korrekturanfrage nie über beschreibungZeichen", () => {
  const a = analysieren(root, { id: "g-1", ...U });
  const m1 = kiGezieltAnfrage(a.stoerung, a.kandidaten, a.ausschnitte, dateiUebersicht(root, a._karte));
  expect(groesse(m1)).toBeLessThanOrEqual(KONTEXT.maxZeichen + KONTEXT.beschreibungZeichen + KONTEXT.uebersichtZeichen + 5000);
  expect(JSON.stringify(m1)).toContain("Dateiübersicht");
  const nf = nachfordern(root, { funktion: "orderTasks", suche: ["orderTasks", "Frist", "Abhängigkeit"] }, { karte: a._karte });
  const aus = ausschnitteMitNachforderung(a.ausschnitte, nf);
  expect(aus.zeichen).toBe(a.ausschnitte.zeichen); // Grundauswahl unverändert
  expect(aus.zusatz).toBeLessThanOrEqual(KONTEXT.beschreibungZeichen);
  expect(aus.teile.filter((t) => t.nachgefordert).length).toBeGreaterThan(0);
  const m2 = kiAnfrage(a.stoerung, a.kandidaten, aus, a.tests, null, a.muster, { verfahren: "bloecke" });
  expect(groesse(m2)).toBeLessThanOrEqual(KONTEXT.maxZeichen + KONTEXT.beschreibungZeichen + KONTEXT.testMusterZeichen + 6000);
});

test("Ablauf gezielt: Analyse → Fundstellen außerhalb der Vorauswahl → Korrektur dort erlaubt; zählt als KI-Aufruf, nicht als Versuch", async () => {
  const K = komponentenKarte(root);
  const datei = K.ort.orderTasks;
  const a0 = analysieren(root, { id: "g-2", ...U });
  expect(a0.kandidaten.map((k) => k.datei)).not.toContain(datei); // liegt außerhalb der Vorauswahl
  const zeile = K.inhalt[datei].split("\n").find((z) => /^function orderTasks\(/.test(z));
  const antworten = [
    ["URSACHE: Reihenfolge", "WAHRSCHEINLICHKEIT: 0.6", "DATEI: " + datei, "FUNKTION: orderTasks", "SUCHE: orderTasks", "BEGRUENDUNG: kurz", ENDE_ZEILE].join("\n"),
    [...KOPF, "<<<<<<< ERSETZEN " + datei, zeile, "=======", zeile + " // geprüft", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n"),
  ];
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: antworten[gesendet.length - 1], neurons: 10, abbruch: "stop" });
  const Z = await vorschlagen({ root, stoerung: { id: "gezielt-test", ...U }, ki, verfahren: "gezielt" });
  expect(gesendet.length).toBe(2);
  expect(JSON.stringify(gesendet[0])).toContain("SUCHE:");
  expect(JSON.stringify(gesendet[1])).toContain(zeile.replace(/"/g, '\\"'));
  expect(Z.analyseKi).toMatchObject({ ok: true, verfahren: "gezielt", funktion: "orderTasks", suche: ["orderTasks"] });
  expect(Z.analyseKi.nachgefordert[0]).toMatchObject({ datei });
  expect(JSON.stringify(Z)).not.toContain("function orderTasks(T"); // im Zustand nur Begriffe und Zeilenbereiche, kein Code
  expect(Z.kiAufrufe).toBe(2);
  expect(Z.versuche.length).toBe(0);
  expect(Z.offen, JSON.stringify(Z.versuche)).toBeTruthy();
  expect(Z.offen.diff).toContain("+" + zeile + " // geprüft");
  expect(Z.diagnose[0].stufe).toBe("analyse");
});

test("Ablauf gezielt: unbrauchbare Analyse → Korrektur mit der Grundauswahl; Kontingent erschöpft → Abbruch; nie mehr als 3 Aufrufe", async () => {
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: "kein Format", neurons: 5, abbruch: "stop" });
  const Z = await vorschlagen({ root, stoerung: { id: "gezielt-2", ...U }, ki, verfahren: "gezielt" });
  expect(Z.analyseKi).toMatchObject({ ok: false, verfahren: "gezielt" });
  expect(gesendet.length).toBeLessThanOrEqual(GRENZEN.kiAufrufe);
  expect(Z.kiAufrufe).toBeLessThanOrEqual(GRENZEN.kiAufrufe);
  expect(Z.ende).toBe("fehlgeschlagen");
  expect(JSON.stringify(gesendet[1])).not.toContain("Dateiübersicht");
  const Z2 = await vorschlagen({ root, stoerung: { id: "gezielt-3", ...U }, ki: async () => ({ ok: false, status: 429, fehler: "Kontingent" }), verfahren: "gezielt" });
  expect(Z2.versuche[0]).toMatchObject({ klasse: "kontingent" });
  expect(Z2.kiAufrufe).toBe(1);
});
