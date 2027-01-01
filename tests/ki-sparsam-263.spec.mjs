// 2.63: Verfahren „sparsam“ = „gezielt“ ohne KI-Analyseschritt, wenn die feste Analyse eindeutig ist (eine Kandidatin klar
// vorn UND die Störung nennt wörtlich eine dort definierte Funktion). Spart einen von drei KI-Aufrufen je Auftrag; sonst
// unverändert „gezielt“. Standard bleibt „bloecke“. Nur künstliche Störungen, keine Übungsfälle. Nur Node.
import { test, expect } from "@playwright/test";
import { VERFAHREN, ENDE_ZEILE } from "../scripts/ki-antwort.mjs";
import { analysieren, eindeutigeAnalyse, komponentenKarte } from "../scripts/ki-analyse.mjs";
import { vorschlagen, GRENZEN } from "../scripts/ki-reparatur.mjs";

const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const EIN = { id: "sparsam-1", fehlerkennung: "abl.laeufe", komponente: "app", version: "2.63.0", titel: "Prüfläufe doppelt gezählt", beschreibung: "ablLaeufeMerken zählt denselben Lauf zweimal, wenn er erneut abgerufen wird." };
const UNKLAR = { id: "sparsam-2", fehlerkennung: "allgemein", komponente: "app", version: "2.63.0", titel: "Anzeige falsch", beschreibung: "Irgendetwas stimmt in der Übersicht nicht." };
const KOPF = ["URSACHE: Kennung nicht beachtet", "WAHRSCHEINLICHKEIT: 0.7", "RISIKO: gering", "BEGRUENDUNG: kurz", "TESTS:"];
const TEST = ["<<<<<<< NEUE_DATEI tests/ki-x.spec.mjs", 'import { test, expect } from "@playwright/test";', 'test("probe x", () => expect(1).toBe(1));', ">>>>>>> ENDE"];

test("Eindeutig nur mit klarer Kandidatin und wörtlich genannter, dort definierter Funktion; sonst null", () => {
  expect(VERFAHREN).toContain("sparsam");
  const e = eindeutigeAnalyse(analysieren(root, EIN));
  expect(e).toMatchObject({ ok: true, datei: "js/abloesung.js", funktion: "ablLaeufeMerken", werkzeug: true, ursache: "" });
  expect(e.grund).toMatch(/feste Analyse eindeutig/);
  expect(eindeutigeAnalyse(analysieren(root, UNKLAR))).toBeNull(); // keine Funktion genannt
  const a = analysieren(root, EIN);
  const zweite = { ...a, kandidaten: [a.kandidaten[0], { ...a.kandidaten[0], datei: "js/app.js", punkte: a.kandidaten[0].punkte - 1 }] };
  expect(eindeutigeAnalyse(zweite)).toBeNull(); // zwei fast gleichauf
  expect(eindeutigeAnalyse({ ok: false })).toBeNull();
  // Teilwort zählt nicht: „ablLaeufe“ ist nicht „ablLaeufeMerken“
  expect(eindeutigeAnalyse(analysieren(root, { ...EIN, id: "sparsam-3", beschreibung: "ablLaeufeMerkenX zählt doppelt" }))).toBeNull();
});

test("Ablauf sparsam: eindeutig → erster KI-Aufruf ist schon die Korrektur (1 statt 2), Fundstellen aus der festen Analyse, gezählt als gespart", async () => {
  const K = komponentenKarte(root);
  const zeile = K.inhalt["js/abloesung.js"].split("\n").find((z) => /^function ablLaeufeMerken\(/.test(z));
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: [...KOPF, "<<<<<<< ERSETZEN js/abloesung.js", zeile, "=======", zeile + " // geprüft", ">>>>>>> ENDE", ...TEST, ENDE_ZEILE].join("\n"), neurons: 10, abbruch: "stop" });
  const Z = await vorschlagen({ root, stoerung: EIN, ki, verfahren: "sparsam" });
  expect(gesendet.length).toBe(1);
  expect(JSON.stringify(gesendet[0])).not.toContain("SUCHE:");
  expect(JSON.stringify(gesendet[0])).toContain("ablLaeufeMerken");
  expect(Z.kiAufrufe).toBe(1);
  expect(Z.gespart).toBe(1);
  expect(Z.analyseKi).toMatchObject({ ok: true, werkzeug: true, datei: "js/abloesung.js", funktion: "ablLaeufeMerken" });
  expect(Z.analyseKi.nachgefordert.some((t) => t.datei === "js/abloesung.js")).toBe(true);
  expect(Z.diagnose[0]).toMatchObject({ stufe: "analyse", validierung: "Werkzeug (kein KI-Aufruf)" });
  expect(Z.offen, JSON.stringify(Z.versuche)).toBeTruthy();
  expect(Z.offen.diff).toContain("+" + zeile + " // geprüft");
});

test("Ablauf sparsam: nicht eindeutig → wie „gezielt“ (KI-Analyse zuerst), nie mehr als 3 Aufrufe, nichts gespart", async () => {
  const gesendet = [];
  const ki = async (m) => (gesendet.push(m), { ok: true, text: "kein Format", neurons: 5, abbruch: "stop" });
  const Z = await vorschlagen({ root, stoerung: UNKLAR, ki, verfahren: "sparsam" });
  expect(JSON.stringify(gesendet[0])).toContain("SUCHE:");
  expect(Z.kiAufrufe).toBeLessThanOrEqual(GRENZEN.kiAufrufe);
  expect(Z.gespart).toBeUndefined();
  expect(Z.verfahren).toBe("sparsam");
});
